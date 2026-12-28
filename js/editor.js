'use strict';

// =====================================================================
//  Pantallas de creación (versión 9):
//   - Editor de elementos: un taller 3D para montar piezas y guardarlas con nombre,
//     categoría y foto, y luego reutilizarlas como plantilla.
//   - Editor de bloques: pintar las caras de un bloque nuevo.
//   - Personaje: el aspecto con el que te ven los demás en multijugador.
// =====================================================================

const WORKSHOP = 32;
const ELEMENT_PREFIX = 'elemento-';

// Campo de categoría con las que ya existen (editor de elementos y editor de bloques). Se escribe libre (lo nuevo se crea
// al guardar); debajo salen las que hay, filtradas por lo escrito y con cuántos tiene cada una (clic para elegirla; ▾
// para verlas todas), y un aviso de si es una que ya existe o una nueva. Si lo escrito es una que ya existe con otras
// mayúsculas o tildes («muros» y «Muros»), se guarda en la que existe: así no salen dos casi iguales.
function categoryField(parent, placeholder, noun) {
  const norm = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const wrap = parent.appendChild(el('div', 'edCat'));
  const row = wrap.appendChild(el('div', 'edCatRow'));
  const input = row.appendChild(el('input', 'mc-input'));
  input.placeholder = placeholder; input.maxLength = 30;
  const btn = row.appendChild(el('button', 'mc-btn small edCatBtn', '▾'));
  btn.title = 'Ver las categorías que ya hay';
  const list = wrap.appendChild(el('div', 'edCatList hidden'));
  const hint = wrap.appendChild(el('div', 'edCatHint'));
  let cats = new Map();
  const match = () => { const v = norm(input.value); if (!v) return null; for (const c of cats.keys()) if (norm(c) === v) return c; return null; };
  const update = () => {
    const v = input.value.trim(), m = match();
    hint.className = 'edCatHint' + (m ? ' old' : v ? ' new' : '');
    hint.textContent = !v ? 'Sin categoría: irá a General'
      : m ? 'Categoría existente (' + cats.get(m) + ' ' + noun + ')' + (m !== v ? ': se guardará en «' + m + '»' : '')
        : 'Categoría nueva: se creará al guardar';
    list.innerHTML = '';
    const q = norm(input.value);
    const shown = [...cats.entries()].filter(([c]) => !q || m || norm(c).includes(q)).sort((a, b) => a[0].localeCompare(b[0], 'es'));
    if (!shown.length) list.appendChild(el('div', 'edCatEmpty', cats.size ? 'Ninguna empieza así: será nueva' : 'Aún no hay categorías'));
    for (const [c, n] of shown) {
      const b = list.appendChild(el('button', 'edCatItem' + (c === m ? ' edOn' : '')));
      b.appendChild(el('span', '', c));
      b.appendChild(el('span', 'edCatN', String(n)));
      b.onmousedown = (e) => { e.preventDefault(); input.value = c; update(); list.classList.add('hidden'); };
    }
  };
  const open = (on) => { if (on) update(); list.classList.toggle('hidden', !on); };
  input.addEventListener('input', () => open(true));
  input.addEventListener('focus', () => open(true));
  input.addEventListener('blur', () => setTimeout(() => open(false), 150));
  input.addEventListener('keydown', (e) => { if (e.code === 'Escape' || e.code === 'Enter') { list.classList.add('hidden'); if (e.code === 'Enter') input.blur(); } });
  btn.onmousedown = (e) => e.preventDefault();          // (sin quitarle el foco al campo)
  btn.onclick = () => { const on = list.classList.contains('hidden'); open(on); if (on) input.focus(); };
  update();
  return {
    input,
    // cats: categoría -> cuántos tiene.
    setCats(m) { cats = m; update(); },
    // Lo que se guarda: la que ya existe si es la misma (sin mirar mayúsculas ni tildes), o lo escrito, o General.
    value() { return match() || input.value.trim() || 'General'; },
    set(v) { input.value = v || ''; update(); },
  };
}
const countCats = (items) => { const m = new Map(); for (const b of items) { const c = b.category || 'General'; m.set(c, (m.get(c) || 0) + 1); } return m; };

function editorRoot() {
  const r = $('editor');
  $('menu').classList.add('hidden');
  document.body.classList.add('editing');
  r.innerHTML = '';
  r.classList.remove('hidden');
  return r;
}

// ---------- Editor de elementos ----------
class ElementEditor {
  constructor(game, after) {
    this.g = game; this.after = after;
    this.block = B.STONE_BRICK; this.tool = 'put';
    this.undoStack = []; this.redoStack = []; this.dirty = false; this.current = null;
    this.yaw = 0.7; this.pitch = 0.55; this.dist = 44; this.center = new THREE.Vector3(WORKSHOP / 2, 6, WORKSHOP / 2);
    this.buildScene();
    this.buildUI();
    this.refreshCatalog();
    this.onKey = (e) => this.key(e);
    window.addEventListener('keydown', this.onKey, true);
    this.g.editor = this;
    this.savedSky = this.g.lightUniforms.uSkyLight.value.clone();
    this.g.lightUniforms.uSkyLight.value.setRGB(1, 1, 1);
    Seasons.updateRain(null);   // (los techos del mundo no cuentan en el taller)
  }

  buildScene() {
    const g = this.g;
    this.world = new World(WORKSHOP, WORKSHOP, WORKSHOP, 1, 0);
    this.world.heightMap.fill(-1);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x4a5568);
    this.scene.fog = new THREE.Fog(0x4a5568, 1000, 2000); // los materiales de los bloques cuentan con que haya niebla
    this.cm = new ChunkManager(this.scene, this.world, g.materials);
    for (const c of this.cm.chunks) c.built = true;
    this.cam = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 500);
    this.grid = new THREE.GridHelper(WORKSHOP, WORKSHOP, 0xd0d8e8, 0x8090a0);
    this.grid.position.set(WORKSHOP / 2, 0.01, WORKSHOP / 2);
    this.scene.add(this.grid);
    // Suelo para ver dónde acaba el taller.
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(WORKSHOP, WORKSHOP), new THREE.MeshBasicMaterial({ color: 0x5c6b7c }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(WORKSHOP / 2, -0.01, WORKSHOP / 2);
    this.floor = floor; this.scene.add(floor);
    this.cursor = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.01, 1.01, 1.01)), new THREE.LineBasicMaterial({ color: 0xffff60 }));
    this.cursor.visible = false;
    this.scene.add(this.cursor);
  }

  buildUI() {
    const r = editorRoot();
    r.className = 'edElements';
    // Paleta.
    const left = r.appendChild(el('div', 'edPanel'));
    left.appendChild(el('div', 'edTitle', 'Bloques'));
    this.search = left.appendChild(el('input', 'mc-input'));
    this.search.placeholder = 'Buscar bloque…';
    this.search.oninput = () => this.drawPalette();
    this.tabSel = left.appendChild(el('select', 'mc-input'));
    INVENTORY_TABS.forEach((t, i) => { this.tabSel.appendChild(el('option', '', t.name)).value = i; });
    this.tabSel.onchange = () => { this.fillSubs(); this.drawPalette(); };
    this.subSel = left.appendChild(el('select', 'mc-input'));
    this.subSel.onchange = () => this.drawPalette();
    this.grid2 = left.appendChild(el('div', 'edGrid'));
    this.fillSubs(); this.drawPalette();
    // Zona central: recibe el ratón.
    const stage = r.appendChild(el('div', 'edStage'));
    this.stage = stage;
    this.help = stage.appendChild(el('div', 'edHelp', 'Clic: usar herramienta · Botón derecho: girar la vista · Rueda: acercar · Botón central: mover · R: girar pieza · Ctrl+Z: deshacer'));
    stage.addEventListener('contextmenu', (e) => e.preventDefault());
    stage.addEventListener('mousedown', (e) => this.mouseDown(e));
    stage.addEventListener('mousemove', (e) => this.mouseMove(e));
    window.addEventListener('mouseup', this.onUp = () => { this.drag = null; });
    stage.addEventListener('wheel', (e) => { e.preventDefault(); this.dist = Math.min(120, Math.max(6, this.dist * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: false });
    // Herramientas y catálogo.
    const right = r.appendChild(el('div', 'edPanel'));
    right.appendChild(el('div', 'edTitle', 'Editor de elementos'));
    this.handName = right.appendChild(el('div', 'edHand'));
    const tools = right.appendChild(el('div', 'edTools'));
    this.toolBtns = {};
    for (const [id, label, help] of [['put', 'Poner', 'Pone el bloque elegido'], ['del', 'Quitar', 'Quita el bloque'], ['pick', 'Cuentagotas', 'Coge el bloque al que apuntas'], ['paint', 'Pintar', 'Cambia un bloque por el elegido, sin mover nada']]) {
      const b = tools.appendChild(el('button', 'mc-btn small', label));
      b.title = help; b.onclick = () => this.setTool(id);
      this.toolBtns[id] = b;
    }
    const acts = right.appendChild(el('div', 'edTools'));
    acts.appendChild(el('button', 'mc-btn small', 'Deshacer')).onclick = () => this.undo();
    acts.appendChild(el('button', 'mc-btn small', 'Rehacer')).onclick = () => this.redo();
    acts.appendChild(el('button', 'mc-btn small', 'Vaciar')).onclick = () => this.clear();
    const fromClip = acts.appendChild(el('button', 'mc-btn small', 'Traer lo copiado'));
    fromClip.title = 'Trae lo último que copiaste en el mundo con la herramienta C';
    fromClip.onclick = () => this.loadClipboard();
    right.appendChild(el('div', 'edTitle', 'Guardar'));
    this.nameI = right.appendChild(el('input', 'mc-input'));
    this.nameI.placeholder = 'Nombre (p. ej. Ventana gótica)'; this.nameI.maxLength = 40;
    this.cat = categoryField(right, 'Categoría (p. ej. Ventanas)', 'elementos');
    this.catI = this.cat.input;
    const sv = right.appendChild(el('div', 'edTools'));
    sv.appendChild(el('button', 'mc-btn small', 'Guardar elemento')).onclick = () => this.save();
    sv.appendChild(el('button', 'mc-btn small', 'Nuevo')).onclick = () => { this.clear(); this.current = null; this.nameI.value = ''; };
    sv.appendChild(el('button', 'mc-btn small', 'Salir')).onclick = () => this.tryClose();
    right.appendChild(el('div', 'edTitle', 'Mis elementos'));
    this.catFilter = right.appendChild(el('select', 'mc-input'));
    this.catFilter.onchange = () => this.drawCatalog();
    this.catalog = right.appendChild(el('div', 'edCatalog'));
    this.setTool('put'); this.setBlock(this.block);
  }

  fillSubs() {
    const t = INVENTORY_TABS[+this.tabSel.value];
    this.subSel.innerHTML = '';
    this.subSel.appendChild(el('option', '', 'Todo')).value = -1;
    t.groups.forEach((g, i) => { this.subSel.appendChild(el('option', '', g.name)).value = i; });
    this.subSel.style.display = t.groups.length > 1 ? '' : 'none';
  }

  drawPalette() {
    const norm = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const q = norm(this.search.value.trim());
    let items;
    if (q) {
      const words = q.split(/\s+/);
      items = [...new Set(INVENTORY_TABS.flatMap((t) => t.items))].filter((id) => { const n = norm(BLOCKS[id].name); return words.every((w) => n.includes(w)); }).slice(0, 200);
    } else {
      const t = INVENTORY_TABS[+this.tabSel.value], s = +this.subSel.value;
      items = s >= 0 ? t.groups[s].items : t.items;
    }
    this.grid2.innerHTML = '';
    for (const id of items) {
      const b = this.grid2.appendChild(el('button', 'invCell'));
      b.title = BLOCKS[id].name;
      b.appendChild(el('img')).src = Textures.icon(id);
      b.onclick = () => { this.setBlock(id); this.setTool('put'); };
    }
  }

  setBlock(id) {
    this.block = id;
    this.handName.textContent = '';
    this.handName.appendChild(el('img')).src = Textures.icon(id);
    this.handName.appendChild(el('span', '', BLOCKS[id].name));
  }

  setTool(t) {
    this.tool = t;
    for (const [k, b] of Object.entries(this.toolBtns)) b.classList.toggle('edOn', k === t);
  }

  // ----- Vista
  updateCamera() {
    const c = this.cam, cp = Math.cos(this.pitch), d = this.dist;
    c.position.set(this.center.x + Math.sin(this.yaw) * cp * d, this.center.y + Math.sin(this.pitch) * d, this.center.z + Math.cos(this.yaw) * cp * d);
    c.lookAt(this.center);
    c.aspect = window.innerWidth / window.innerHeight;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }

  frame() {
    const g = this.g;
    this.updateCamera();
    this.cm.update(this.cam.position, 30);
    g.renderer.clear();
    g.renderer.render(this.scene, this.cam);
  }

  // Lo que hay bajo el ratón: bloque (hit) o suelo del taller.
  pick(e) {
    const q = new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    this.updateCamera();
    const ray = new THREE.Raycaster(); ray.setFromCamera(q, this.cam);
    const o = ray.ray.origin, d = ray.ray.direction;
    // Se avanza hasta entrar en el taller (el mundo de fuera cuenta como vacío).
    const hit = raycast(this.world, o, d, 300);
    if (hit) return hit;
    if (d.y < 0) {
      const t = -o.y / d.y, x = Math.floor(o.x + d.x * t), z = Math.floor(o.z + d.z * t);
      if (x >= 0 && z >= 0 && x < WORKSHOP && z < WORKSHOP) return { x, y: -1, z, n: [0, 1, 0], id: 0, ground: true };
    }
    return null;
  }

  mouseMove(e) {
    if (this.drag) {
      const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
      this.drag.x = e.clientX; this.drag.y = e.clientY;
      if (this.drag.kind === 'orbit') {
        this.yaw -= dx * 0.008;
        this.pitch = Math.min(1.5, Math.max(-0.4, this.pitch + dy * 0.008));
      } else {
        const k = this.dist * 0.0016, s = Math.sin(this.yaw), c = Math.cos(this.yaw);
        this.center.x = Math.min(WORKSHOP, Math.max(0, this.center.x - (dx * c - dy * s * 0) * k));
        this.center.z = Math.min(WORKSHOP, Math.max(0, this.center.z + dx * s * k));
        this.center.y = Math.min(WORKSHOP, Math.max(0, this.center.y + dy * k));
      }
      return;
    }
    const h = this.pick(e);
    this.hover = h;
    this.cursor.visible = !!h;
    if (h) {
      const put = this.tool === 'put';
      const [x, y, z] = put || h.ground ? [h.x + h.n[0], h.y + h.n[1], h.z + h.n[2]] : [h.x, h.y, h.z];
      this.cursor.position.set(x + 0.5, y + 0.5, z + 0.5);
    }
  }

  mouseDown(e) {
    if (e.button === 2) { this.drag = { kind: 'orbit', x: e.clientX, y: e.clientY }; return; }
    if (e.button === 1) { e.preventDefault(); this.drag = { kind: 'pan', x: e.clientX, y: e.clientY }; return; }
    const h = this.pick(e);
    if (!h) return;
    if (this.tool === 'pick') { if (!h.ground) { this.setBlock(itemOf(h.id)); this.setTool('put'); } return; }
    if (this.tool === 'del') { if (!h.ground) this.apply([[h.x, h.y, h.z, B.AIR]]); return; }
    if (this.tool === 'paint') { if (!h.ground) this.apply([[h.x, h.y, h.z, this.placedId({ n: h.n })]]); return; }
    this.place(h);
  }

  // El identificador real de la pieza según hacia dónde se mira (escaleras, muebles...).
  placedId(c) {
    const d = BLOCKS[this.block];
    const v = new THREE.Vector3(); this.cam.getWorldDirection(v);
    const id = d.place ? d.place({ n: c.n, look: { x: v.x, y: v.y, z: v.z }, upper: false }) : this.block;
    return id === null || id === undefined ? null : id;
  }

  place(h) {
    const d = BLOCKS[this.block], x = h.x + h.n[0], y = h.y + h.n[1], z = h.z + h.n[2];
    const v = new THREE.Vector3(); this.cam.getWorldDirection(v);
    const f = dirFromLook(v.x, v.z);
    if (d.bigItem) {
      const spec = d.bigItem, [rx, rz] = DIR_XZ[(f + 1) % 4], list = [];
      for (let side = 0; side < spec.sides; side++) {
        const hx = side ? x + rx * (spec.W - 1) : x, hz = side ? z + rz * (spec.W - 1) : z;
        for (const [a, b, c, id] of bigCells(spec, hx, y, hz, f, side, false)) list.push([a, b, c, id]);
      }
      this.apply(list);
      return;
    }
    if (d.door) { const base = d.door.base + f; this.apply([[x, y, z, base], [x, y + 1, z, base + 8]]); return; }
    if (d.siege) { this.apply(siegeCells(d.siege.base + f, x, y, z)); return; }
    const id = this.placedId({ n: h.n });
    if (d.weapon || d.tool) { this.g.toast((d.tool ? 'Las herramientas' : 'Las armas') + ' no se colocan'); return; }
    if (id === null) { this.g.toast('Esa pieza va pegada a una pared'); return; }
    this.apply([[x, y, z, id]]);
  }

  // Cambia celdas y lo anota para deshacer. list: [x, y, z, id].
  apply(list, noUndo) {
    const w = this.world, ch = [];
    let light = false;
    for (const [x, y, z, id] of list) {
      if (!w.inBounds(x, y, z)) continue;
      const old = w.get(x, y, z);
      if (old === id) continue;
      w.set(x, y, z, id);
      ch.push([x, y, z, old, id]);
      this.cm.markBlock(x, y, z);
      if (LIGHT_EMIT[old] || LIGHT_EMIT[id]) light = true;
    }
    if (!ch.length) return;
    if (light) { w.computeBlockLight(); this.cm.markRange(0, 0, 0, WORKSHOP - 1, WORKSHOP - 1, WORKSHOP - 1); }
    this.dirty = true;
    if (!noUndo) { this.undoStack.push(ch); this.redoStack.length = 0; if (this.undoStack.length > 200) this.undoStack.shift(); }
  }

  undo() { const c = this.undoStack.pop(); if (!c) return; this.apply(c.map(([x, y, z, o]) => [x, y, z, o]).reverse(), true); this.redoStack.push(c); }
  redo() { const c = this.redoStack.pop(); if (!c) return; this.apply(c.map(([x, y, z, , n]) => [x, y, z, n]), true); this.undoStack.push(c); }

  clear() {
    const list = [], w = this.world;
    for (let y = 0; y < WORKSHOP; y++) for (let z = 0; z < WORKSHOP; z++) for (let x = 0; x < WORKSHOP; x++) if (w.get(x, y, z)) list.push([x, y, z, B.AIR]);
    this.apply(list);
  }

  key(e) {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement && document.activeElement.tagName)) {
      if (e.key === 'Escape') document.activeElement.blur();
      e.stopPropagation();
      return;
    }
    e.stopPropagation();
    if (e.ctrlKey && e.code === 'KeyZ') { e.preventDefault(); this.undo(); }
    else if (e.ctrlKey && e.code === 'KeyY') { e.preventDefault(); this.redo(); }
    else if (e.code === 'KeyR' && this.hover && !this.hover.ground) {
      const h = this.hover, id = this.world.get(h.x, h.y, h.z), d = BLOCKS[id];
      if (d.rotate) this.apply([[h.x, h.y, h.z, d.rotate(id)]]);
    } else if (e.code === 'Escape') this.tryClose();
  }

  // ----- Guardar y catálogo
  bounds() {
    const w = this.world;
    let a = [99, 99, 99], b = [-1, -1, -1];
    for (let y = 0; y < WORKSHOP; y++) for (let z = 0; z < WORKSHOP; z++) for (let x = 0; x < WORKSHOP; x++) {
      if (!w.get(x, y, z)) continue;
      a = [Math.min(a[0], x), Math.min(a[1], y), Math.min(a[2], z)]; b = [Math.max(b[0], x), Math.max(b[1], y), Math.max(b[2], z)];
    }
    return b[0] < 0 ? null : { x0: a[0], y0: a[1], z0: a[2], x1: b[0], y1: b[1], z1: b[2] };
  }

  // Foto del elemento para el catálogo.
  thumbnail(s) {
    const g = this.g, cs = new THREE.Vector3((s.x0 + s.x1 + 1) / 2, (s.y0 + s.y1 + 1) / 2, (s.z0 + s.z1 + 1) / 2);
    const r = Math.hypot(s.x1 - s.x0 + 1, s.y1 - s.y0 + 1, s.z1 - s.z0 + 1) / 2;
    const cam = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 500);
    cam.position.set(cs.x + r * 1.9, cs.y + r * 1.5, cs.z + r * 2.4);
    cam.lookAt(cs); cam.updateMatrixWorld();
    this.grid.visible = this.floor.visible = this.cursor.visible = false;
    this.cm.update(cam.position, 500);
    g.renderer.clear(); g.renderer.render(this.scene, cam);
    const size = 96, c = document.createElement('canvas'); c.width = c.height = size;
    const src = g.canvas, m = Math.min(src.width, src.height);
    c.getContext('2d').drawImage(src, (src.width - m) / 2, (src.height - m) / 2, m, m, 0, 0, size, size);
    this.grid.visible = this.floor.visible = true;
    return c.toDataURL('image/jpeg', 0.8);
  }

  async save() {
    const nm = this.nameI.value.trim(), w = this.world, s = this.bounds();
    if (!nm) { this.nameI.focus(); this.g.toast('Ponle un nombre'); return; }
    if (!s) { this.g.toast('El taller está vacío'); return; }
    const id = ELEMENT_PREFIX + slugify(nm), sx = s.x1 - s.x0 + 1, sy = s.y1 - s.y0 + 1, sz = s.z1 - s.z0 + 1;
    const data = new Uint16Array(sx * sy * sz);
    for (let y = 0; y < sy; y++) for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) data[(y * sz + z) * sx + x] = w.get(x + s.x0, y + s.y0, z + s.z0);
    try {
      const list = await this.g.buildStore.list();
      if (list.some((b) => b.id === id) && this.current !== id && !window.confirm(`Ya existe "${nm}". ¿Sustituirlo?`)) return;
      await this.g.buildStore.write(id, await encodeSave({ name: nm, sx, sy, sz, savedAt: Date.now(), build: true, element: true, category: this.cat.value(), thumb: this.thumbnail(s), signs: [], wet: [] }, data));
      this.current = id; this.dirty = false;
      this.g.toast(`Elemento "${nm}" guardado`);
      this.refreshCatalog();
    } catch (err) { this.g.toast('Error al guardar: ' + err.message); }
  }

  async refreshCatalog() {
    try { this.items = (await this.g.buildStore.list()).filter((b) => b.element); } catch (e) { this.items = []; }
    const cats = [...new Set(this.items.map((b) => b.category || 'General'))].sort();
    const keep = this.catFilter.value;
    this.catFilter.innerHTML = '';
    this.catFilter.appendChild(el('option', '', 'Todas las categorías')).value = '';
    for (const c of cats) this.catFilter.appendChild(el('option', '', c)).value = c;
    this.catFilter.value = cats.includes(keep) ? keep : '';
    this.cat.setCats(countCats(this.items));
    this.drawCatalog();
  }

  drawCatalog() {
    const f = this.catFilter.value;
    this.catalog.innerHTML = '';
    const list = this.items.filter((b) => !f || (b.category || 'General') === f);
    if (!list.length) this.catalog.appendChild(el('div', 'saveEmpty', 'Todavía no hay elementos guardados.'));
    for (const b of list) {
      const row = this.catalog.appendChild(el('div', 'edItem'));
      if (b.thumb) row.appendChild(el('img')).src = b.thumb;
      const info = row.appendChild(el('div', 'edItemInfo'));
      info.appendChild(el('div', 'saveName', b.name));
      info.appendChild(el('div', 'saveMeta', `${b.category || 'General'} · ${b.sx}×${b.sy}×${b.sz}`));
      const acts = info.appendChild(el('div', 'edTools'));
      acts.appendChild(el('button', 'mc-btn small', 'Usar')).onclick = () => this.use(b);
      acts.appendChild(el('button', 'mc-btn small', 'Editar')).onclick = () => this.edit(b);
      acts.appendChild(el('button', 'mc-btn small danger', 'Borrar')).onclick = async () => {
        if (!window.confirm(`¿Borrar el elemento "${b.name}"?`)) return;
        try { await this.g.buildStore.remove(b.id); } catch (e) { this.g.toast('Error al borrar: ' + e.message); }
        this.refreshCatalog();
      };
    }
  }

  // Pone en el taller una pieza de datos (centrada y sobre el suelo).
  loadData(sx, sy, sz, data) {
    if (sx > WORKSHOP || sy > WORKSHOP || sz > WORKSHOP) { this.g.toast('No cabe en el taller (máximo 32 x 32 x 32)'); return false; }
    this.clear();
    const ox = (WORKSHOP - sx) >> 1, oz = (WORKSHOP - sz) >> 1, list = [];
    for (let y = 0; y < sy; y++) for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
      const id = data[(y * sz + z) * sx + x];
      if (id && BLOCKS[id]) list.push([x + ox, y, z + oz, id]);
    }
    this.apply(list);
    this.undoStack.length = 0; this.dirty = false;
    return true;
  }

  async edit(b) {
    if (this.dirty && !window.confirm('Hay cambios sin guardar. ¿Cargar de todos modos?')) return;
    try {
      const { meta, data } = await decodeSave(await this.g.buildStore.read(b.id));
      if (this.loadData(meta.sx, meta.sy, meta.sz, data)) { this.current = b.id; this.nameI.value = b.name; this.cat.set(b.category || ''); }
    } catch (err) { this.g.toast('Error al cargar: ' + err.message); }
  }

  loadClipboard() {
    const c = this.g.clipboard;
    if (!c) { this.g.toast('Aún no has copiado nada (Z, X y C en modo construcción)'); return; }
    this.loadData(c.sx, c.sy, c.sz, c.data);
    this.dirty = true;
  }

  async use(b) {
    const g = this.g;
    if (!g.world) { g.toast('Entra en un mundo para usarlo'); return; }
    try {
      const { meta, data } = await decodeSave(await g.buildStore.read(b.id));
      g.clipboard = { sx: meta.sx, sy: meta.sy, sz: meta.sz, data: data.map((id) => (BLOCKS[id] ? id : B.AIR)), signs: [], wet: [] };
      g.stamp = { name: b.name };
      this.close(true);
      g.lock();
      g.toast(`"${b.name}": clic derecho para colocarlo · O girar · Retroceso salir`);
    } catch (err) { g.toast('Error al cargar: ' + err.message); }
  }

  tryClose() { if (!this.dirty || window.confirm('Hay cambios sin guardar. ¿Salir?')) this.close(); }

  close(noMenu) {
    const g = this.g;
    window.removeEventListener('keydown', this.onKey, true);
    window.removeEventListener('mouseup', this.onUp);
    this.cm.dispose();
    this.grid.geometry.dispose(); this.floor.geometry.dispose(); this.cursor.geometry.dispose();
    g.lightUniforms.uSkyLight.value.copy(this.savedSky);
    g.editor = null;
    document.body.classList.remove('editing');
    $('editor').classList.add('hidden');
    if (!noMenu) g.showMenu();
  }
}

// ---------- Editor de bloques ----------
const BLOCK_PALETTE = ['#ffffff', '#c8c8c8', '#8c8c8c', '#505050', '#202020', '#000000', '#7a4a24', '#a8743c', '#d2a868', '#f0dca8', '#b02020', '#e04020', '#f08020', '#f0c020', '#f0f060', '#40a040', '#208020', '#104820', '#208080', '#40c0e0', '#2060c0', '#203080', '#8040c0', '#e060a0'];
const FACE_MODES = { uno: 'Todas las caras iguales', tres: 'Arriba, lados y abajo', seis: 'Cada cara distinta' };
const FACE_NAMES = ['Derecha', 'Izquierda', 'Arriba', 'Abajo', 'Frente', 'Detrás'];
// Qué cara se edita de verdad según el modo (índice en el orden del mallador).
const FACE_GROUPS = { uno: [[0, 1, 2, 3, 4, 5]], tres: [[2], [0, 1, 4, 5], [3]], seis: [[2], [4], [0], [1], [5], [3]] };
const FACE_GROUP_NAMES = { uno: ['Todas'], tres: ['Arriba', 'Lados', 'Abajo'], seis: ['Arriba', 'Frente', 'Derecha', 'Izquierda', 'Detrás', 'Abajo'] };

class BlockEditor {
  constructor(game) {
    this.g = game;
    this.color = [160, 120, 80, 255]; this.tool = 'pen'; this.mode = 'uno'; this.face = 0; this.undoStack = [];
    this.list = [];
    this.blank();
    this.ui();
    this.g.editor = this;
    this.onKey = (e) => { if (e.code === 'Escape' && !['INPUT', 'SELECT'].includes(document.activeElement.tagName)) this.close(); e.stopPropagation(); };
    window.addEventListener('keydown', this.onKey, true);
    this.load();
  }

  frame() {}

  blank() {
    this.b = { slot: -1, name: '', category: '', sound: 'stone', light: 0, lightColor: 0, stairs: false, slab: false, wall: false, paintKind: '' };
    const p = new Uint8ClampedArray(1024);
    for (let i = 0; i < 1024; i += 4) { p[i] = 170; p[i + 1] = 170; p[i + 2] = 170; p[i + 3] = 255; }
    this.faces = [0, 1, 2, 3, 4, 5].map(() => p.slice());
  }

  async load() {
    if (this.g.saveStore.kind === 'server') {
      try { const r = await fetch('api/bloques'); if (r.ok) this.list = await r.json(); } catch (e) { this.list = []; }
    } else {
      try { this.list = JSON.parse(localStorage.getItem(USER_BLOCKS_STORE)) || []; } catch (e) { this.list = []; }
    }
    this.drawList();
  }

  ui() {
    const r = editorRoot();
    r.className = 'edBlocks';
    const left = r.appendChild(el('div', 'edPanel'));
    left.appendChild(el('div', 'edTitle', 'Mis bloques'));
    this.listBox = left.appendChild(el('div', 'edCatalog'));
    left.appendChild(el('button', 'mc-btn small', 'Bloque nuevo')).onclick = () => { this.blank(); this.face = 0; this.undoStack = []; this.syncForm(); this.draw(); };
    left.appendChild(el('div', 'edTitle', 'Empezar desde otro bloque'));
    this.fromI = left.appendChild(el('input', 'mc-input'));
    this.fromI.placeholder = 'Buscar bloque…';
    this.fromI.oninput = () => this.drawFrom();
    this.fromBox = left.appendChild(el('div', 'edGrid'));
    this.drawFrom();

    const mid = r.appendChild(el('div', 'edPaint'));
    mid.appendChild(el('div', 'edTitle', 'Editor de bloques'));
    const modeS = mid.appendChild(el('select', 'mc-input'));
    for (const [k, v] of Object.entries(FACE_MODES)) modeS.appendChild(el('option', '', v)).value = k;
    this.modeS = modeS;
    modeS.onchange = () => { this.mode = modeS.value; this.face = 0; this.drawFaceTabs(); this.draw(); };
    this.faceTabs = mid.appendChild(el('div', 'edTools'));
    this.cv = mid.appendChild(el('canvas', 'edCanvas'));
    this.cv.width = this.cv.height = 400;
    const paintAt = (e) => {
      const q = this.cv.getBoundingClientRect(), x = Math.floor((e.clientX - q.left) / q.width * 16), y = Math.floor((e.clientY - q.top) / q.height * 16);
      if (x >= 0 && y >= 0 && x < 16 && y < 16) this.paint(x, y);
    };
    this.cv.addEventListener('mousedown', (e) => { this.pushUndo(); this.painting = true; paintAt(e); });
    this.cv.addEventListener('mousemove', (e) => { if (this.painting) paintAt(e); });
    window.addEventListener('mouseup', this.onUp = () => { this.painting = false; });
    const tools = mid.appendChild(el('div', 'edTools'));
    this.toolBtns = {};
    for (const [id, label] of [['pen', 'Lápiz'], ['erase', 'Borrar'], ['fill', 'Cubo'], ['pick', 'Cuentagotas'], ['shade', 'Sombrear']]) {
      const b = tools.appendChild(el('button', 'mc-btn small', label));
      b.onclick = () => this.setTool(id);
      this.toolBtns[id] = b;
    }
    const acts = mid.appendChild(el('div', 'edTools'));
    acts.appendChild(el('button', 'mc-btn small', 'Deshacer')).onclick = () => this.undo();
    acts.appendChild(el('button', 'mc-btn small', 'Ruido')).onclick = () => this.noise();
    acts.appendChild(el('button', 'mc-btn small', 'Espejo')).onclick = () => this.flip();
    acts.appendChild(el('button', 'mc-btn small', 'Girar')).onclick = () => this.turn();
    acts.appendChild(el('button', 'mc-btn small', 'A todas las caras')).onclick = () => this.copyAll();

    const right = r.appendChild(el('div', 'edPanel'));
    right.appendChild(el('div', 'edTitle', 'Color'));
    const pal = right.appendChild(el('div', 'edPalette'));
    this.swatches = [];
    for (const c of BLOCK_PALETTE) {
      const s = pal.appendChild(el('button', 'edSwatch')); s.style.background = c; this.swatches.push(s);
      s.onclick = () => { this.setColor(c); if (this.tool === 'erase' || this.tool === 'pick') this.setTool('pen'); };
    }
    this.colorI = right.appendChild(el('input')); this.colorI.type = 'color'; this.colorI.className = 'edColor';
    this.colorI.oninput = () => this.setColor(this.colorI.value);
    const al = right.appendChild(el('label', 'optRow')); al.appendChild(el('span', '', 'Opacidad'));
    this.alphaI = al.appendChild(el('input')); this.alphaI.type = 'range'; this.alphaI.min = 20; this.alphaI.max = 255; this.alphaI.value = 255;
    this.alphaI.oninput = () => { this.color[3] = +this.alphaI.value; };
    right.appendChild(el('div', 'edTitle', 'Vista previa'));
    this.prev = right.appendChild(el('canvas', 'edPreview')); this.prev.width = 180; this.prev.height = 170;
    right.appendChild(el('div', 'edTitle', 'Datos del bloque'));
    this.nameI = right.appendChild(el('input', 'mc-input')); this.nameI.placeholder = 'Nombre del bloque'; this.nameI.maxLength = 40;
    this.cat = categoryField(right, 'Categoría (p. ej. Muros)', 'bloques');
    this.catI = this.cat.input;
    const row = (label) => { const l = right.appendChild(el('label', 'optRow')); l.appendChild(el('span', '', label)); return l; };
    // Tipo: un bloque, o una pintura (de pared o techo, o de suelo) que se pone sobre la cara de un bloque como las de
    // la pestaña Pinturas (blocks-v11.js; se carga en blocks-user.js).
    this.kindS = row('Tipo').appendChild(el('select', 'mc-input'));
    for (const [v, t] of [['', 'Bloque'], ['wall', 'Pintura de pared o techo'], ['floor', 'Suelo'], ['decal', 'Capa de desgaste (encima)']]) this.kindS.appendChild(el('option', '', t)).value = v;
    this.kindS.onchange = () => this.applyKind();
    this.kindNote = right.appendChild(el('p', 'dlgNote', 'Se pone sobre la cara de un bloque, una escalera, una losa, un tejado, una columna, un muro... como las de la pestaña Pinturas: no ocupa sitio. Se dibuja una sola cara. Las de pared y techo se quitan con la rasqueta; los suelos, con la palanqueta. La capa de desgaste va encima de lo que haya (lo borrado se ve transparente) y se quita con el cepillo.'));
    this.soundS = row('Sonido').appendChild(el('select', 'mc-input'));
    for (const [v, t] of [['stone', 'Piedra'], ['wood', 'Madera'], ['metal', 'Metal'], ['glass', 'Cristal'], ['cloth', 'Tela'], ['sand', 'Arena'], ['gravel', 'Grava'], ['grass', 'Hierba']]) this.soundS.appendChild(el('option', '', t)).value = v;
    this.lightI = row('Luz que da').appendChild(el('input')); this.lightI.type = 'range'; this.lightI.min = 0; this.lightI.max = 15; this.lightI.value = 0;
    this.tintS = row('Color de la luz').appendChild(el('select', 'mc-input'));
    for (const [v, t] of [[0, 'Cálida'], [1, 'Roja'], [2, 'Azul'], [3, 'Dorada'], [4, 'Naranja']]) this.tintS.appendChild(el('option', '', t)).value = v;
    const chk = (label) => { const c = row(label).appendChild(el('input')); c.type = 'checkbox'; return c; };
    this.stairsC = chk('Crear también escaleras'); this.slabC = chk('Crear también losa'); this.wallC = chk('Crear también muro');
    const end = right.appendChild(el('div', 'edTools'));
    end.appendChild(el('button', 'mc-btn small', 'Guardar bloque')).onclick = () => this.save();
    end.appendChild(el('button', 'mc-btn small', 'Salir')).onclick = () => this.close();
    this.setTool('pen'); this.setColor('#a8743c');
    this.drawFaceTabs(); this.syncForm(); this.draw();
  }

  setTool(t) { this.tool = t; for (const [k, b] of Object.entries(this.toolBtns)) b.classList.toggle('edOn', k === t); }
  setColor(hex) {
    const n = parseInt(hex.slice(1), 16);
    this.color = [n >> 16, (n >> 8) & 255, n & 255, this.color[3]];
    this.colorI.value = hex;
  }

  syncForm() {
    const b = this.b;
    this.nameI.value = b.name; this.cat.set(b.category); this.soundS.value = b.sound; this.lightI.value = b.light; this.tintS.value = b.lightColor;
    this.stairsC.checked = !!b.stairs; this.slabC.checked = !!b.slab; this.wallC.checked = !!b.wall;
    this.kindS.value = b.paintKind || '';
    this.applyKind();
  }

  // Pintura o suelo: una sola cara (todas iguales) y sin escaleras, losa, muro ni luz.
  applyKind() {
    const paint = !!this.kindS.value;
    this.kindNote.classList.toggle('hidden', !paint);
    for (const c of [this.stairsC, this.slabC, this.wallC, this.lightI, this.tintS]) c.disabled = paint;
    this.modeS.disabled = paint;
    if (paint && this.mode !== 'uno') { this.mode = 'uno'; this.modeS.value = 'uno'; this.face = 0; this.drawFaceTabs(); this.draw(); }
  }

  drawFaceTabs() {
    this.faceTabs.innerHTML = '';
    FACE_GROUP_NAMES[this.mode].forEach((n, i) => {
      const b = this.faceTabs.appendChild(el('button', 'mc-btn small', n));
      b.classList.toggle('edOn', i === this.face);
      b.onclick = () => { this.face = i; this.drawFaceTabs(); this.draw(); };
    });
  }

  group() { return FACE_GROUPS[this.mode][this.face]; }
  px() { return this.faces[this.group()[0]]; }
  // Lo pintado va a todas las caras del grupo.
  commit() { const g = this.group(), p = this.px(); for (let i = 1; i < g.length; i++) this.faces[g[i]].set(p); this.draw(); }
  pushUndo() { this.undoStack.push(this.faces.map((f) => f.slice())); if (this.undoStack.length > 50) this.undoStack.shift(); }
  undo() { const u = this.undoStack.pop(); if (u) { this.faces = u; this.draw(); } }

  paint(x, y) {
    const p = this.px(), i = (y * 16 + x) * 4, c = this.color;
    if (this.tool === 'pick') { this.setColor('#' + [p[i], p[i + 1], p[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('')); this.setTool('pen'); return; }
    if (this.tool === 'pen') { p[i] = c[0]; p[i + 1] = c[1]; p[i + 2] = c[2]; p[i + 3] = c[3]; }
    else if (this.tool === 'erase') p[i + 3] = 0;
    else if (this.tool === 'shade') { for (let k = 0; k < 3; k++) p[i + k] *= 0.9; }
    else if (this.tool === 'fill') {
      const from = [p[i], p[i + 1], p[i + 2], p[i + 3]], same = (j) => p[j] === from[0] && p[j + 1] === from[1] && p[j + 2] === from[2] && p[j + 3] === from[3];
      if (from.every((v, k) => v === c[k])) return;
      const st = [[x, y]];
      while (st.length) {
        const [a, b] = st.pop();
        if (a < 0 || b < 0 || a > 15 || b > 15) continue;
        const j = (b * 16 + a) * 4;
        if (!same(j)) continue;
        p[j] = c[0]; p[j + 1] = c[1]; p[j + 2] = c[2]; p[j + 3] = c[3];
        st.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]);
      }
    }
    this.commit();
  }

  noise() { this.pushUndo(); const p = this.px(); for (let i = 0; i < 1024; i += 4) { const k = 0.92 + Math.random() * 0.16; for (let c = 0; c < 3; c++) p[i + c] *= k; } this.commit(); }
  flip() { this.pushUndo(); const p = this.px(), q = p.slice(); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) for (let c = 0; c < 4; c++) p[(y * 16 + x) * 4 + c] = q[(y * 16 + 15 - x) * 4 + c]; this.commit(); }
  turn() { this.pushUndo(); const p = this.px(), q = p.slice(); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) for (let c = 0; c < 4; c++) p[(x * 16 + 15 - y) * 4 + c] = q[(y * 16 + x) * 4 + c]; this.commit(); }
  copyAll() { this.pushUndo(); const p = this.px(); for (const f of this.faces) if (f !== p) f.set(p); this.draw(); }

  faceCanvas(i) {
    const c = document.createElement('canvas'); c.width = c.height = 16;
    c.getContext('2d').putImageData(new ImageData(this.faces[i], 16, 16), 0, 0);
    return c;
  }

  draw() {
    const g = this.cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, 400, 400);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { g.fillStyle = (x + y) & 1 ? '#555' : '#777'; g.fillRect(x * 25, y * 25, 25, 25); } // cuadros: se ve lo transparente
    g.drawImage(this.faceCanvas(this.group()[0]), 0, 0, 400, 400);
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.beginPath();
    for (let i = 1; i < 16; i++) { g.moveTo(i * 25, 0); g.lineTo(i * 25, 400); g.moveTo(0, i * 25); g.lineTo(400, i * 25); }
    g.stroke();
    // Vista previa: cubo en perspectiva isométrica.
    const v = this.prev.getContext('2d');
    v.imageSmoothingEnabled = false;
    v.setTransform(1, 0, 0, 1, 0, 0); v.clearRect(0, 0, 180, 170);
    const s = 5, cx = 90, cy = 85;
    const face = (i, a, b, c2, d, e, f, dark) => {
      v.setTransform(a, b, c2, d, e, f);
      v.drawImage(this.faceCanvas(i), 0, 0);
      if (dark) { v.fillStyle = `rgba(0,0,0,${dark})`; v.fillRect(0, 0, 16, 16); }
    };
    face(2, s * 0.866, s * 0.5, -s * 0.866, s * 0.5, cx, cy - 16 * s, 0); // arriba
    face(4, s * 0.866, -s * 0.5 * -1, 0, s, cx - 16 * s * 0.866, cy - 8 * s, 0.2); // frente izquierda
    face(0, s * 0.866, -s * 0.5, 0, s, cx, cy, 0.4); // derecha
    v.setTransform(1, 0, 0, 1, 0, 0);
  }

  drawFrom() {
    const norm = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const q = norm(this.fromI.value.trim());
    this.fromBox.innerHTML = '';
    const all = [...new Set(INVENTORY_TABS.flatMap((t) => t.items))].filter((id) => BLOCKS[id].shape === 'cube' && (!q || norm(BLOCKS[id].name).includes(q))).slice(0, 45);
    for (const id of all) {
      const b = this.fromBox.appendChild(el('button', 'invCell'));
      b.title = BLOCKS[id].name;
      b.appendChild(el('img')).src = Textures.icon(id);
      b.onclick = () => this.copyFrom(id);
    }
  }

  // Copia las texturas de un bloque que ya existe, para partir de él.
  copyFrom(id) {
    this.pushUndo();
    this.faces = BLOCKS[id].tex.map((t) => {
      const c = Textures.tileCanvas(t);
      return new Uint8ClampedArray(c.getContext('2d').getImageData(0, 0, 16, 16).data);
    });
    this.mode = new Set(BLOCKS[id].tex).size === 1 ? 'uno' : 'seis';
    this.modeS.value = this.mode; this.face = 0; this.drawFaceTabs(); this.draw();
    // Empezando desde una pintura o un suelo, lo nuevo es del mismo tipo.
    if (BLOCKS[id].paint) { this.kindS.value = BLOCKS[id].paint.kind; this.applyKind(); }
  }

  drawList() {
    this.listBox.innerHTML = '';
    const live = this.list.filter((b) => !b.deleted);
    this.cat.setCats(countCats(live));
    if (!live.length) this.listBox.appendChild(el('div', 'saveEmpty', 'Aún no has creado bloques.'));
    for (const b of live) {
      const row = this.listBox.appendChild(el('div', 'edItem'));
      const info = row.appendChild(el('div', 'edItemInfo'));
      info.appendChild(el('div', 'saveName', b.name + (b.paintKind === 'floor' ? ' · suelo' : b.paintKind === 'wall' ? ' · pintura' : b.paintKind === 'decal' ? ' · capa' : '')));
      const acts = info.appendChild(el('div', 'edTools'));
      acts.appendChild(el('button', 'mc-btn small', 'Editar')).onclick = () => this.edit(b);
      acts.appendChild(el('button', 'mc-btn small danger', 'Borrar')).onclick = () => this.remove(b);
    }
  }

  edit(b) {
    this.b = Object.assign({}, b);
    this.faces = b.faces.map((s) => { const r = atob(s), p = new Uint8ClampedArray(1024); for (let i = 0; i < 1024; i++) p[i] = r.charCodeAt(i); return p; });
    this.mode = new Set(b.faces).size === 1 ? 'uno' : 'seis';
    this.modeS.value = this.mode; this.face = 0; this.undoStack = [];
    this.drawFaceTabs(); this.syncForm(); this.draw();
  }

  async store() {
    const g = this.g;
    if (g.saveStore.kind === 'server') {
      const r = await fetch('api/bloques', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(this.list) });
      if (!r.ok) throw new Error(await r.text());
    } else localStorage.setItem(USER_BLOCKS_STORE, JSON.stringify(this.list));
  }

  async remove(b) {
    if (!window.confirm(`¿Borrar el bloque "${b.name}"? Si está puesto en algún mundo se verá como un cubo marcado.`)) return;
    b.deleted = true; b.faces = [];
    try { await this.store(); } catch (e) { this.g.toast('Error: ' + e.message); }
    this.drawList(); this.askReload();
  }

  async save() {
    const nm = this.nameI.value.trim(), g = this.g;
    if (!nm) { this.nameI.focus(); g.toast('Ponle un nombre al bloque'); return; }
    if (g.net && g.net.isClient) { g.toast('Los bloques se crean en el PC del anfitrión'); return; }
    const toB64 = (p) => { let s = ''; for (let i = 0; i < p.length; i++) s += String.fromCharCode(p[i]); return btoa(s); };
    let slot = this.b.slot;
    if (slot < 0) {
      const used = new Set(this.list.map((b) => b.slot));
      slot = 0; while (used.has(slot)) slot++;
      if (slot >= CUSTOM_MAX) { g.toast('Has llegado al máximo de bloques propios'); return; }
    }
    const kind = this.kindS.value, paint = !!kind;
    const data = { slot, name: nm, category: this.cat.value(), faces: this.faces.map(toB64), sound: this.soundS.value, light: paint ? 0 : +this.lightI.value, lightColor: +this.tintS.value,
      stairs: !paint && this.stairsC.checked, slab: !paint && this.slabC.checked, wall: !paint && this.wallC.checked };
    if (paint) data.paintKind = kind;
    const i = this.list.findIndex((b) => b.slot === slot);
    if (i >= 0) this.list[i] = data; else this.list.push(data);
    this.b = Object.assign({}, data);
    try { await this.store(); } catch (e) { g.toast('Error al guardar: ' + e.message); return; }
    this.drawList(); this.askReload();
  }

  // Los bloques se leen al arrancar el juego: hace falta recargar para verlos.
  askReload() {
    const g = this.g;
    if (window.confirm('Guardado. Para usar los cambios hay que recargar el juego. ¿Guardar la partida y recargar ahora?')) {
      (async () => { try { if (g.world && g.saveId) await g.autosave(); } catch (e) { /* se recarga igual */ } location.reload(); })();
    }
  }

  close() {
    window.removeEventListener('keydown', this.onKey, true);
    window.removeEventListener('mouseup', this.onUp);
    this.g.editor = null;
    document.body.classList.remove('editing');
    $('editor').classList.add('hidden');
    this.g.showMenu();
  }
}

// ---------- Personaje ----------
function openCharacterDialog(g) {
  const name = (g.net && g.net.myName) || 'Jugador';
  const look = loadLook(name), body = g.openDialog('Tu personaje');
  body.appendChild(el('p', 'dlgText', 'Así te verán los demás en las partidas en red.'));
  const wrap = body.appendChild(el('div', 'chrWrap'));
  const cv = wrap.appendChild(el('canvas')); cv.width = 220; cv.height = 300;
  const form = wrap.appendChild(el('div', 'chrForm'));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 220 / 300, 0.1, 20);
  cam.position.set(0, 1.25, 4.6); cam.lookAt(0, 1.05, 0);
  const rd = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  const av = new Avatar(scene, name, look);
  av.group.visible = true; av.label.visible = false; av.group.rotation.y = Math.PI; // de frente
  let alive = true;
  const spin = () => { if (!alive) return; if ($('dialog').classList.contains('hidden')) { stop(); return; } av.group.rotation.y += 0.012; rd.render(scene, cam); requestAnimationFrame(spin); };
  // (forceContextLoss: suelta de verdad su WebGL. Solo con dispose seguía vivo, y abriendo esta ventana muchas veces se
  // pasaba del máximo del navegador, que entonces mata el más antiguo: el del juego.)
  const stop = () => { alive = false; av.dispose(scene); rd.dispose(); rd.forceContextLoss(); };
  const changed = () => {
    av.setLook(look);
    try { localStorage.setItem(LOOK_STORE, JSON.stringify(look)); } catch (e) { /* sin almacenamiento */ }
    if (g.net) g.net.sendLook();
    if (g.selfAvatar) g.selfAvatar.setLook(look);
  };
  const pick = (key, label) => {
    const row = form.appendChild(el('label', 'optRow')); row.appendChild(el('span', '', label));
    const s = row.appendChild(el('select', 'mc-input'));
    for (const [v, t] of LOOK_OPTIONS[key]) s.appendChild(el('option', '', t)).value = v;
    s.value = look[key]; s.onchange = () => { look[key] = s.value; changed(); };
  };
  const color = (key, label) => {
    const row = form.appendChild(el('label', 'optRow')); row.appendChild(el('span', '', label));
    const c = row.appendChild(el('input')); c.type = 'color'; c.value = look[key];
    c.oninput = () => { look[key] = c.value; changed(); };
  };
  pick('build', 'Complexión'); color('skin', 'Piel'); pick('hair', 'Pelo'); color('hairColor', 'Color del pelo'); pick('beard', 'Barba');
  pick('body', 'Ropa'); color('shirt', 'Color de la ropa'); color('pants', 'Pantalón'); color('shoes', 'Zapatos');
  pick('hat', 'Sombrero'); color('hatColor', 'Color del sombrero'); pick('cape', 'Capa'); color('capeColor', 'Color de la capa');
  const row = body.appendChild(el('div', 'row'));
  row.appendChild(el('button', 'mc-btn', 'Hecho')).onclick = () => { stop(); g.closeDialog(); };
  spin();
}
