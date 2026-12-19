'use strict';

// =====================================================================
//  La copia del modo construcción (tecla G): lo que se hace con ella antes de pegarla.
//  - Vista previa: la copia entera, medio transparente, donde quedará (update, build). Se dibuja con el mismo código que
//    los trozos del mundo (meshChunk), así que sale tal como quedará: vallas unidas, cúpulas, pintura...
//  - Girar y voltear en espejo (rotateClip, flipClip; el reflejo de cada bloque, en mirror.js).
//  - Fijarla y moverla bloque a bloque con las flechas (modo 'pin' de BuildTools), y lo mismo con la selección ('adjust').
//  - Repetirla en fila (repeat): al pegar salen todas, en un solo deshacer.
// =====================================================================

const COPY12 = {
  buildMs: 7,            // vista previa: milisegundos por fotograma para dibujarla
  maxVerts: 2000000,     // vista previa: vértices como mucho (lo que pase de ahí se queda en el recuadro)
  maxMeshes: 400,        // y mallas (trozos x copias en fila)
  maxCopies: 64,
};

// ---------- Girar y voltear una copia ----------

// Giro horario visto desde arriba: (x, z) -> (sz - 1 - z, x).
function rotateClip(cb) {
  const r = { sx: cb.sz, sy: cb.sy, sz: cb.sx, data: new Uint16Array(cb.data.length) };
  for (let y = 0; y < cb.sy; y++) for (let z = 0; z < cb.sz; z++) for (let x = 0; x < cb.sx; x++)
    r.data[(y * r.sz + x) * r.sx + cb.sz - 1 - z] = rotateBlock(cb.data[(y * cb.sz + z) * cb.sx + x]);
  const turn = (i) => { const x = i % cb.sx, z = Math.floor(i / cb.sx) % cb.sz, y = Math.floor(i / (cb.sx * cb.sz)); return (y * r.sz + x) * r.sx + (cb.sz - 1 - z); };
  r.signs = (cb.signs || []).map(([i, t]) => [turn(i), t]);
  r.wet = (cb.wet || []).map(([i, l]) => [turn(i), l]);
  // (En lo que no es una pieza de cúpula, la «forma» es otra cosa: el radio de un explosivo, el ajuste de un automatismo.)
  r.shape = (cb.shape || []).map(([i, c]) => [turn(i), BLOCKS[cb.data[i]].shapeCarrier ? SHAPES.rot(c) : c]);
  // Las caras de los lados giran con la copia (+x -> +z -> -x -> -z); arriba y abajo se quedan (y gira el dibujo). En lo que
  // se pinta por partes (esculturas, balcones), el número no es una cara: no cambia.
  r.paint = (cb.paint || []).map(([i, f, p]) => (BLOCKS[cb.data[i]].partPaint ? [turn(i), f, p]
    : f === 2 || f === 3 ? [turn(i), f, PV.make(PV.id(p), PV.rot(p) + (f === 2 ? 1 : 3), PV.decal(p))] : [turn(i), [4, 5, 2, 3, 1, 0][f], p]));
  return r;
}

// Un mundo en pequeño con solo la copia (y un bloque de aire alrededor), para las formas que dependen de lo de al lado.
function clipWorld(cb) {
  const w = Object.create(World.prototype), sx = cb.sx + 2, sy = cb.sy + 2, sz = cb.sz + 2, n = sx * sy * sz;
  Object.assign(w, { sx, sy, sz, ox: 0, oy: 0, oz: 0, data: new Uint16Array(n), light: new Uint8Array(n), tint: new Uint8Array(n), heightMap: new Int16Array(sx * sz).fill(-1) });
  for (let y = 0; y < cb.sy; y++) for (let z = 0; z < cb.sz; z++) {
    const o = (y * cb.sz + z) * cb.sx, to = ((y + 1) * sz + z + 1) * sx + 1;
    for (let x = 0; x < cb.sx; x++) w.data[to + x] = cb.data[o + x];
  }
  const at = (i) => { const x = i % cb.sx, z = Math.floor(i / cb.sx) % cb.sz, y = Math.floor(i / (cb.sx * cb.sz)); return ((y + 1) * sz + z + 1) * sx + x + 1; };
  w.wet = new Map((cb.wet || []).map(([i, l]) => [at(i), l]));
  w.shape = new Map((cb.shape || []).map(([i, c]) => [at(i), c]));
  w.paint = new Map((cb.paint || []).map(([i, f, p]) => [at(i) * 6 + f, p]));
  w.getFn = (a, b, c) => w.get(a, b, c);
  w.getFn.world = w;
  return w;
}

// La copia vista en un espejo. axis: 'x' (cambia este por oeste) o 'z' (norte por sur). poor (Set, opcional): se le añaden los
// nombres de las piezas que no tienen reflejo.
function flipClip(cb, axis, poor) {
  if (axis === 'z') return rotateClip(rotateClip(flipClip(cb, 'x', poor)));
  const { sx, sy, sz } = cb, r = { sx, sy, sz, data: new Uint16Array(cb.data.length) };
  const flip = (i) => i - (i % sx) + sx - 1 - (i % sx), stairs = [], sculpts = new Map();
  for (let i = 0; i < cb.data.length; i++) {
    const id = cb.data[i];
    if (id === B.AIR) continue;
    const d = BLOCKS[id];
    if (d.sculpt) {
      // Esculturas: no tienen reflejo. La misma, entera, mirando al lado contrario y en el sitio reflejado.
      const s = d.sculpt, x = i % sx - s.cx, z = Math.floor(i / sx) % sz - s.cz, y = Math.floor(i / (sx * sz)) - s.cy;
      sculpts.set([x, y, z, s.item, s.r].join(), [x, y, z, d.sculptRots, s.r]);
      continue;
    }
    const m = MirrorBlocks.of(id);
    if (poor && MirrorBlocks.poor(id)) poor.add(BLOCKS[itemOf(id)].name);
    r.data[flip(i)] = m;
    if (d.stairRailing) stairs.push(i);
  }
  for (const [x, y, z, rots, k] of sculpts.values()) {
    const R = rots[mirDir(k)], x0 = sx - x - rots[k].W;
    for (const [cx, cy, cz, id] of R.cells) {
      const a = x0 + cx, b = y + cy, c = z + cz;
      if (a < 0 || b < 0 || c < 0 || a >= sx || b >= sy || c >= sz) continue;
      const i = (b * sz + c) * sx + a;
      if (r.data[i] === B.AIR) r.data[i] = id;
    }
  }
  r.wet = (cb.wet || []).map(([i, l]) => [flip(i), l]).filter(([i]) => WETTABLE[r.data[i]]);
  r.shape = (cb.shape || []).map(([i, c]) => [flip(i), BLOCKS[cb.data[i]].shapeCarrier ? MirrorBlocks.shape(c) : c]);
  r.paint = (cb.paint || []).map(([i, f, p]) => (BLOCKS[cb.data[i]].partPaint ? [flip(i), f, p] : [flip(i), f < 2 ? 1 - f : f, MirrorBlocks.paint(p)]));
  // Carteles: el texto sigue derecho. En los que se unen en fila va en el primero por la izquierda, que ahora es el otro extremo.
  const texts = new Set((cb.signs || []).map(([i]) => i));
  r.signs = (cb.signs || []).map(([i, t]) => {
    const id = cb.data[i], d = BLOCKS[id];
    if (d.sign && signStyle(d).merge) {
      const [rx, rz] = signReadDir(d.sign.front);
      for (let x = i % sx + rx, z = Math.floor(i / sx) % sz + rz, j = i + rx + rz * sx; x >= 0 && x < sx && z >= 0 && z < sz && cb.data[j] === id && !texts.has(j); x += rx, z += rz, j += rx + rz * sx) i = j;
    }
    return [flip(i), t];
  });
  // Barandillas de escalera: el lado por el que van depende de lo que tienen a los lados, y además se puede cambiar (+4). El
  // que deje la barandilla en el lado reflejado.
  if (stairs.length) {
    const a = clipWorld(cb), b = clipWorld(r), V = (w, x, y, z, id) => BLOCKS[id].shapeFn(w.getFn, x, y, z, id, false);
    for (const i of stairs) {
      const j = flip(i), id = r.data[j], it = BLOCKS[id].item, x = i % sx, z = Math.floor(i / sx) % sz, y = Math.floor(i / (sx * sz));
      const want = MirrorBlocks.voxels(V(a, x + 1, y + 1, z + 1, cb.data[i]), true);
      const like = [id, it + ((id - it) ^ 4)].map((n) => MirrorBlocks.likeness(want, MirrorBlocks.voxels(V(b, sx - x, y + 1, z + 1, n), false)));
      if (like[1] > like[0]) r.data[j] = it + ((id - it) ^ 4);
    }
  }
  return r;
}

class CopyTools {
  constructor(game) {
    this.g = game;
    this.repeat = null;      // repetir en fila: { n, gap, dir: [dx, dy, dz], cb: la copia para la que se eligió }
    this.hiddenFor = null;    // la copia a la que se le ha quitado la vista previa (Retroceso); vuelve al girar, fijar, copiar otra...
    this.pin = null;         // copia fijada: [x, y, z] de su esquina
    this.ghost = null;       // { cb, world, todo, meshes, verts, group }
    const common = { map: Textures.texture, alphaTest: 0.3, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
    // Dos pasadas: la primera solo apunta a qué distancia está lo más cercano; así no se transparenta lo de dentro.
    this.depthMat = new THREE.MeshBasicMaterial(Object.assign({ colorWrite: false }, common));
    this.mat = new THREE.MeshBasicMaterial(Object.assign({ vertexColors: true, opacity: 0.72, depthWrite: false }, common));
    this.glassMat = new THREE.MeshBasicMaterial({ map: Textures.texture, vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false });
  }

  // ---------- Repetir en fila ----------

  // Las esquinas donde va la copia puesta en (x, y, z): una, o todas las de la fila.
  origins([x, y, z]) {
    const R = this.repeat, cb = this.g.clipboard;
    if (!R || R.cb !== cb) return [[x, y, z]];
    const step = this.step(cb, R);
    return Array.from({ length: R.n }, (_, k) => [x + R.dir[0] * step * k, y + R.dir[1] * step * k, z + R.dir[2] * step * k]);
  }
  step(cb, R) { return (R.dir[0] ? cb.sx : R.dir[1] ? cb.sy : cb.sz) + R.gap; }
  setRepeat(n, gap, dir) {
    const g = this.g, cb = g.clipboard;
    n = Math.max(1, Math.min(COPY12.maxCopies, Math.floor(n) || 1)); gap = Math.max(0, Math.min(256, Math.floor(gap) || 0));
    if (n > 1 && n * cb.data.length > CONFIG.building.toolMaxBlocks) { g.toast(`Demasiado grande: ${n} copias son ${n * cb.data.length} bloques`); return false; }
    this.repeat = n > 1 ? { n, gap, dir, cb } : null;
    this.hiddenFor = null;
    g.toast(this.repeat ? `Fila de ${n} copias, una cada ${this.step(cb, this.repeat)} bloques: apunta y pulsa ${Keys.name('paste')}` : 'Repetir en fila: quitado');
    g.updateBuildPanel();
    return true;
  }

  openRepeat() {
    const g = this.g;
    if (!g.clipboard && g.selBounds()) g.buildKey('KeyC');   // (con algo marcado y sin copiar: se copia)
    const cb = g.clipboard;
    if (!cb) { g.toast('No hay nada copiado (C)'); return; }
    const look = this.look(), on = this.repeat && this.repeat.cb === cb ? this.repeat : null;
    document.exitPointerLock();
    const body = g.openDialog('Repetir en fila');
    body.appendChild(el('p', 'dlgText', `La copia (${cb.sx} x ${cb.sy} x ${cb.sz}) varias veces seguidas: columnas, ventanas, farolas, plantas de una torre...`));
    const row = (label, e) => { const r = body.appendChild(el('label', 'optRow')); r.appendChild(el('span', '', label)); r.appendChild(e); return e; };
    const num = (label, v, min, max) => { const i = row(label, el('input', 'mc-input')); i.type = 'number'; i.min = min; i.max = max; i.value = v; i.style.width = '110px'; i.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') ok.click(); }; return i; };
    const D = (k) => [DIR_XZ[(look + k) % 4][0], 0, DIR_XZ[(look + k) % 4][1]];
    const dirs = [['Hacia delante', D(0)], ['Hacia la derecha', D(1)], ['Hacia la izquierda', D(3)], ['Hacia atrás', D(2)], ['Hacia arriba', [0, 1, 0]], ['Hacia abajo', [0, -1, 0]]];
    const ok = el('button', 'mc-btn', 'Aceptar');
    const n = num('Cuántas (con la primera)', on ? on.n : this.lastN || 5, 1, COPY12.maxCopies);
    const gap = num('Bloques libres entre una y otra', on ? on.gap : this.lastGap || 0, 0, 256);
    const dir = row('Hacia dónde (según miras ahora)', el('select', 'mc-input'));
    dirs.forEach(([t], i) => { dir.appendChild(el('option', '', t)).value = String(i); });
    dir.value = String(Math.max(0, on ? dirs.findIndex(([, v]) => v.join() === on.dir.join()) : this.lastDir || 0));
    const note = body.appendChild(el('p', 'dlgNote', ''));
    const info = () => {
      const v = dirs[+dir.value][1], s = this.step(cb, { dir: v, gap: Math.max(0, +gap.value | 0) }), k = Math.max(1, +n.value | 0);
      note.textContent = `Una cada ${s} bloques; la fila ocupa ${s * k - Math.max(0, +gap.value | 0)} de largo. Se ve antes de pegarla, y Ctrl+Z las quita todas.`;
    };
    n.oninput = gap.oninput = dir.onchange = info; info();
    const btns = body.appendChild(el('div', 'row')), back = () => { g.closeDialog(); g.lock(); };
    btns.appendChild(ok).onclick = () => { this.lastN = +n.value; this.lastGap = +gap.value; this.lastDir = +dir.value; back(); this.setRepeat(+n.value, +gap.value, dirs[+dir.value][1]); };
    if (on) btns.appendChild(el('button', 'mc-btn', 'Quitar')).onclick = () => { back(); this.setRepeat(1, 0, [1, 0, 0]); };
    btns.appendChild(el('button', 'mc-btn', 'Cancelar')).onclick = back;
    n.focus(); n.select();
  }

  // ---------- Girar, voltear ----------

  // Cambia la copia por otra hecha con ella (girada o volteada): la fila sigue, y fijada, se queda sobre su centro.
  swap(cb) {
    const g = this.g, old = g.clipboard;
    if (this.repeat && this.repeat.cb === old) this.repeat.cb = cb;
    if (this.pin) { this.pin[0] += Math.floor((old.sx - cb.sx) / 2); this.pin[2] += Math.floor((old.sz - cb.sz) / 2); }
    g.clipboard = cb;
    this.hiddenFor = null;
  }
  rotate() {
    const g = this.g;
    if (!g.clipboard) { g.toast('No hay nada copiado (C)'); return; }
    this.swap(rotateClip(g.clipboard));
    g.toast('Copia girada 90°');
  }
  // Voltea la copia: izquierda por derecha, según miras.
  flip() {
    const g = this.g, poor = new Set();
    if (!g.clipboard) { g.toast('No hay nada copiado (C)'); return; }
    this.swap(flipClip(g.clipboard, this.look() % 2 ? 'z' : 'x', poor));
    const l = [...poor];
    g.toast('Copia volteada (izquierda por derecha)' + (l.length ? ` · sin reflejo exacto: ${l.slice(0, 3).join(', ')}${l.length > 3 ? ` y ${l.length - 3} más` : ''}` : ''));
  }

  // ---------- Ajustar con las flechas: la copia fijada ('pin') y la selección ('adjust') ----------

  look() { const a = this.g.player.yaw; return dirFromLook(-Math.sin(a), -Math.cos(a)); }
  // Hacia dónde miras, también arriba y abajo.
  lookDir() {
    const p = this.g.player.pitch;
    if (Math.abs(p) > 0.9) return [0, Math.sign(p), 0];
    const [dx, dz] = DIR_XZ[this.look()];
    return [dx, 0, dz];
  }

  togglePin() {
    const g = this.g;
    if (this.pin) { g.tools.exit(); return; }
    if (!g.clipboard) { g.toast('No hay nada copiado (C)'); return; }
    const at = g.pasteOrigin(), stamp = g.stamp;
    g.tools.setMode('pin');
    this.pin = at; this.stamp = stamp; this.hiddenFor = null;
    g.toast('Copia fijada: muévela con las flechas y Re Pág / Av Pág');
  }
  toggleAdjust() {
    const g = this.g;
    if (g.tools.mode === 'adjust') { g.tools.exit(); return; }
    if (!g.selBounds()) { g.toast('Marca antes las dos esquinas (Z y X)'); return; }
    g.tools.setMode('adjust');
  }
  // Al salir de un modo (BuildTools.setMode).
  leave(mode) { if (mode === 'pin') { this.pin = null; if (this.stamp) this.g.stamp = this.stamp; this.stamp = null; } }

  // Flechas, Re Pág y Av Pág: mueven un bloque lo que se esté ajustando. true si la usa.
  key(code) {
    const m = this.g.tools.mode;
    if (m !== 'pin' && m !== 'adjust') return false;
    const k = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].indexOf(code);
    if (k >= 0) { const [dx, dz] = DIR_XZ[(this.look() + k) % 4]; this.move([dx, 0, dz]); return true; }
    if (code === 'PageUp' || code === 'PageDown') { this.move([0, code === 'PageUp' ? 1 : -1, 0]); return true; }
    return false;
  }
  move(d) {
    const g = this.g, w = g.world;
    if (this.pin) {
      const cb = g.clipboard, S = [w.sx, w.sy, w.sz], C = [cb.sx, cb.sy, cb.sz];
      // (Puede salirse del mundo, pero no del todo.)
      this.pin = this.pin.map((v, i) => Math.max(1 - C[i], Math.min(S[i] - 1, v + d[i])));
      return;
    }
    const s = g.selBounds();
    if (!s) return;
    if (!w.inBounds(s.x0 + d[0], s.y0 + d[1], s.z0 + d[2]) || !w.inBounds(s.x1 + d[0], s.y1 + d[1], s.z1 + d[2])) return;
    this.setSel(s.x0 + d[0], s.y0 + d[1], s.z0 + d[2], s.x1 + d[0], s.y1 + d[1], s.z1 + d[2]);
  }
  setSel(x0, y0, z0, x1, y1, z1) { const g = this.g; g.sel.a = [x0, y0, z0]; g.sel.b = [x1, y1, z1]; g.updateBuildPanel(); }

  // Rueda: aleja o acerca la copia fijada; en la selección, saca o mete la cara del lado hacia el que miras. true si la usa.
  wheel(up) {
    const g = this.g, m = g.tools.mode;
    if (m !== 'pin' && m !== 'adjust') return false;
    const d = this.lookDir(), k = up ? 1 : -1;
    if (m === 'pin') { this.move(d.map((v) => v * k)); return true; }
    const s = g.selBounds();
    if (!s) return true;
    const lo = [s.x0, s.y0, s.z0], hi = [s.x1, s.y1, s.z1], a = d.findIndex((v) => v), S = [g.world.sx, g.world.sy, g.world.sz][a];
    if (d[a] > 0) hi[a] = Math.max(lo[a], Math.min(S - 1, hi[a] + k)); else lo[a] = Math.min(hi[a], Math.max(0, lo[a] - k));
    this.setSel(...lo, ...hi);
    return true;
  }

  info() {
    const g = this.g;
    if (g.tools.mode === 'pin' && this.pin) return `Copia fijada en ${this.pin.join(', ')}   (flechas y Re Pág / Av Pág: mover · rueda: alejar o acercar · ${Keys.name('turn')} girar · ${Keys.name('flip')} voltear · clic derecho o ${Keys.name('paste')}: pegar · Retroceso soltar)`;
    const s = g.selBounds();
    if (g.tools.mode !== 'adjust' || !s) return '';
    return `Selección: ${s.x1 - s.x0 + 1} × ${s.y1 - s.y0 + 1} × ${s.z1 - s.z0 + 1}   (flechas y Re Pág / Av Pág: moverla · rueda: agrandar o encoger por el lado hacia el que miras · Retroceso acabar)`;
  }

  // ---------- Vista previa ----------

  // Cada fotograma (Game.updateBuildVisuals). at: la esquina donde iría la copia ahora, o null.
  update(at) {
    const g = this.g, cb = g.clipboard;
    if (!cb || !at || this.hiddenFor === cb) { if (this.ghost) this.ghost.group.visible = false; if (!cb) this.drop(); g.pasteBox.visible = false; return; }
    if (!this.ghost || this.ghost.cb !== cb) this.start(cb);
    const G = this.ghost, O = this.origins(at);
    if (G.todo.length) this.build(G);
    G.group.visible = true;
    // Una malla por trozo y por copia (todas las copias comparten la geometría).
    const show = Math.max(1, Math.min(O.length, Math.floor(COPY12.maxMeshes / Math.max(1, G.parts.length))));
    while (G.copies.length > show) G.group.remove(G.copies.pop());
    while (G.copies.length < show) { const c = new THREE.Group(); c.userData.n = 0; G.copies.push(c); G.group.add(c); }
    G.copies.forEach((c, k) => {
      for (; c.userData.n < G.parts.length; c.userData.n++) {
        const { geo, glass } = G.parts[c.userData.n];
        for (const [mat, order] of glass ? [[this.glassMat, 6]] : [[this.depthMat, 4], [this.mat, 5]]) { const m = new THREE.Mesh(geo, mat); m.renderOrder = order; c.add(m); }
      }
      c.position.set(O[k][0] - 1, O[k][1] - 1, O[k][2] - 1);   // (el bloque de aire de clipWorld)
    });
    // El recuadro, alrededor de todas.
    const E = O[O.length - 1], lo = [0, 1, 2].map((i) => Math.min(O[0][i], E[i])), hi = [cb.sx, cb.sy, cb.sz].map((s, i) => Math.max(O[0][i], E[i]) + s);
    g.pasteBox.visible = true;
    g.pasteBox.position.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
    g.pasteBox.scale.set(hi[0] - lo[0] + 0.02, hi[1] - lo[1] + 0.02, hi[2] - lo[2] + 0.02);
  }

  start(cb) {
    this.drop();
    const world = clipWorld(cb), todo = [], N = (s) => Math.ceil(s / CHUNK);
    for (let y = N(world.sy) - 1; y >= 0; y--) for (let z = N(world.sz) - 1; z >= 0; z--) for (let x = N(world.sx) - 1; x >= 0; x--) todo.push([x, y, z]);
    this.ghost = { cb, world, todo, parts: [], copies: [], verts: 0, group: new THREE.Group() };
    this.g.scene.add(this.ghost.group);
  }
  // Unos cuantos trozos por fotograma (las copias grandes aparecen por partes, sin parón).
  build(G) {
    const t0 = performance.now();
    do {
      const r = meshChunk(G.world, ...G.todo.pop());
      for (const k of ['solid', 'mirror', 'glass', 'water']) {
        if (!r[k].count) continue;
        const b = r[k].toBuffers();
        // Color de los vértices: solo la sombra de cada cara (en el mundo, además, la luz de antorchas y lo que se mueve).
        for (let i = 0; i < b.col.length; i += 3) b.col[i + 1] = b.col[i + 2] = b.col[i] = Math.max(b.col[i], b.col[i + 1]);
        G.verts += b.count;
        const geo = geometryFromBuffers(b, false);
        geo.deleteAttribute('lightTint');
        G.parts.push({ geo, glass: k === 'glass' || k === 'water' });
      }
      if (G.verts > COPY12.maxVerts || G.parts.length >= COPY12.maxMeshes) G.todo.length = 0;
    } while (G.todo.length && performance.now() - t0 < COPY12.buildMs);
    if (!G.todo.length) G.world = null;
  }
  // Deja de enseñar la copia (sigue copiada: P la pega). true si se estaba viendo.
  hide() { const g = this.g; if (!g.buildMode || !g.clipboard || this.hiddenFor === g.clipboard) return false; this.hiddenFor = g.clipboard; return true; }
  drop() {
    const G = this.ghost;
    if (!G) return;
    this.g.scene.remove(G.group);
    for (const p of G.parts) p.geo.dispose();
    this.ghost = null;
  }
}
