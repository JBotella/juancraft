'use strict';

// =====================================================================
//  Los pueblos: hasta dónde llega cada uno, quién vive en él y de qué época viste su gente.
//  - Un pueblo es una o varias campanas con el mismo nombre (w.villages: { x, z, bell, name, r, era }): cada una abarca r bloques a
//    la redonda, y juntas hacen la forma que se quiera. Los generados que aún no tienen campana cuentan cada uno por su lado.
//  - Donde se pisan dos pueblos, cada sitio es del que tenga la campana más cerca.
//  - Es de un pueblo el aldeano que vive dentro (m.home), lo haya traído quien lo haya traído.
// =====================================================================

const TOWN_ERAS = [['medieval', 'Medieval'], ['antigua', 'Pueblo antiguo'], ['1900', 'Años 1900'], ['actual', 'Actual']];
const TOWN_SIZES = [[40, 'Aldea'], [80, 'Pueblo'], [150, 'Ciudad']];
const TOWN_COLORS = [[255, 206, 84], [92, 190, 255], [255, 122, 112], [128, 226, 120], [214, 142, 255], [255, 160, 60]];

const Towns = {
  R: 40, MIN: 15, MAX: 300, STEP: 2,   // radio de una campana si no se ha elegido otro; tope; y cuántos bloques mide un cuadrito de la frontera
  radius(v) { return Math.max(this.MIN, Math.min(this.MAX, +v.r || this.R)); },
  // Lo que tienen en común las campanas de un mismo pueblo.
  key(v) { return v.name ? v.name.trim().toLowerCase() : '#' + v.x + ',' + v.z; },
  group(list, key) { return (list || []).filter((v) => this.key(v) === key); },
  // La campana que manda en (x, z), o null si es campo.
  at(list, x, z) {
    let best = null, bd = Infinity;
    for (const v of list || []) { const d = Math.hypot(v.x - x, v.z - z); if (d <= this.radius(v) && d < bd) { bd = d; best = v; } }
    return best;
  },
  people(mobs, list, key) { return mobs.filter((m) => { if (m.type !== 'villager') return false; const h = m.home || m.pos, v = this.at(list, h.x, h.z); return !!v && this.key(v) === key; }); },
  color(key) { let h = 0; for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0; return TOWN_COLORS[h % TOWN_COLORS.length]; },

  // De quién es cada cuadrito del mundo: { nx, nz, own (0 = campo; n = keys[n - 1]), keys }. Se recuerda mientras no cambien los pueblos.
  areas(w, list) {
    const sig = w.sx + 'x' + w.sz + '|' + (list || []).map((v) => [v.x, v.z, this.radius(v), this.key(v)].join()).join('|');
    if (this.last && this.last.sig === sig) return this.last;
    const S = this.STEP, nx = Math.ceil(w.sx / S), nz = Math.ceil(w.sz / S), own = new Uint16Array(nx * nz), dist = new Float32Array(nx * nz).fill(Infinity), keys = [];
    for (const v of list || []) {
      const k = this.key(v), r = this.radius(v);
      let n = keys.indexOf(k) + 1;
      if (!n) n = keys.push(k);
      for (let j = Math.max(0, Math.floor((v.z - r) / S)); j <= Math.min(nz - 1, (v.z + r) / S); j++) for (let i = Math.max(0, Math.floor((v.x - r) / S)); i <= Math.min(nx - 1, (v.x + r) / S); i++) {
        const d = Math.hypot((i + 0.5) * S - v.x, (j + 0.5) * S - v.z), q = j * nx + i;
        if (d <= r && d < dist[q]) { dist[q] = d; own[q] = n; }
      }
    }
    return (this.last = { sig, nx, nz, own, keys });
  },
  // Para el mapa: un lienzo con cada pueblo teñido y su frontera marcada.
  layer(w, list) {
    const A = this.areas(w, list);
    if (A.canvas) return A.canvas;
    const c = (A.canvas = document.createElement('canvas')); c.width = A.nx; c.height = A.nz;
    const g = c.getContext('2d'), img = g.createImageData(A.nx, A.nz), col = A.keys.map((k) => this.color(k));
    for (let j = 0, q = 0; j < A.nz; j++) for (let i = 0; i < A.nx; i++, q++) {
      const n = A.own[q];
      if (!n) continue;
      const edge = !i || !j || i === A.nx - 1 || j === A.nz - 1 || A.own[q - 1] !== n || A.own[q + 1] !== n || A.own[q - A.nx] !== n || A.own[q + A.nx] !== n;
      img.data.set([...col[n - 1], edge ? 235 : 38], q * 4);
    }
    g.putImageData(img, 0, 0);
    return c;
  },

  // La frontera sobre el terreno: una cinta de luz que sigue el suelo, unos segundos (s). list: los pueblos tal como quedarían.
  show(g, list, key, s = 12) {
    this.hide(g);
    const w = g.world, A = this.areas(w, list), n = A.keys.indexOf(key) + 1, S = this.STEP, pos = [], ix = [];
    if (!n) return;
    const y = (x, z) => w.heightMap[Math.max(0, Math.min(w.sz - 1, z)) * w.sx + Math.max(0, Math.min(w.sx - 1, x))] + 1.05;
    const strip = (x0, z0, x1, z1) => { const k = pos.length / 3, a = y(x0, z0), b = y(x1, z1); pos.push(x0, a, z0, x1, b, z1, x1, b + 2.2, z1, x0, a + 2.2, z0); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    const is = (i, j) => i >= 0 && j >= 0 && i < A.nx && j < A.nz && A.own[j * A.nx + i] === n;
    for (let j = 0; j < A.nz; j++) for (let i = 0; i < A.nx; i++) {
      if (!is(i, j)) continue;
      const x = i * S, z = j * S;
      if (!is(i - 1, j)) strip(x, z, x, z + S); if (!is(i + 1, j)) strip(x + S, z, x + S, z + S);
      if (!is(i, j - 1)) strip(x, z, x + S, z); if (!is(i, j + 1)) strip(x, z + S, x + S, z + S);
    }
    const geo = new THREE.BufferGeometry(), c = this.color(key);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(ix);
    this.ribbon = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(c[0] / 255, c[1] / 255, c[2] / 255), transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
    this.ribbon.renderOrder = 5; this.left = s; this.world = w; g.scene.add(this.ribbon);
  },
  // Una columna de luz en un sitio (la casa de alguien), unos segundos.
  beam(g, p, s = 15) {
    this.hide(g);
    this.ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.5, 90, 0.5), new THREE.MeshBasicMaterial({ color: 0xffd860, transparent: true, opacity: 0.55, depthWrite: false, depthTest: false }));
    this.ribbon.position.set(p.x + 0.5, p.y + 45, p.z + 0.5); this.ribbon.renderOrder = 5; this.left = s; this.world = g.world; g.scene.add(this.ribbon);
  },
  hide(g) { if (!this.ribbon) return; g.scene.remove(this.ribbon); this.ribbon.geometry.dispose(); this.ribbon.material.dispose(); this.ribbon = null; },

  // La época de un aldeano: la de su pueblo; si no vive en ninguno (o su pueblo no la ha elegido), la de Opciones.
  eraOf(list, m) { const h = m.home || m.pos, v = this.at(list, h.x, h.z), e = v && v.era; return TOWN_ERAS.some((q) => q[0] === e) ? e : CONFIG.mobs.era; },
  // En cada fotograma: la cinta se apaga, y cada medio segundo se mira si alguien tiene que cambiarse de ropa (lo decide el anfitrión).
  update(g, dt) {
    if (this.ribbon) { this.left -= dt; this.ribbon.material.opacity = 0.55 * Math.min(1, Math.max(0, this.left / 2)); if (this.left <= 0 || g.world !== this.world) this.hide(g); }
    this.world = g.world;
    if (g.net.isClient || (this.wait = (this.wait || 0) - dt) > 0) return;
    this.wait = 0.5;
    for (const m of g.mobs.list) if (m.type === 'villager') g.mobs.wear(m, this.eraOf(g.world.villages, m), m.job);
  },
  // Los pueblos han cambiado: que lo sepan los invitados.
  version: 0,
  changed(g) { this.wait = 0; this.version++; if (g.net.isHost) g.net.queue({ t: 'vil', l: g.world.villages }); },
};
