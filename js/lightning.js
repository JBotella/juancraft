'use strict';

// =====================================================================
//  Rayos con consecuencias (Opciones > Reglas del mundo; weather.lightningHits, apagado de serie). En las tormentas de lluvia, un
//  rayo que cae cerca de una punta de remate (blocks-v11.js) se va a ella, el pararrayos, y no pasa nada; si no, busca el árbol
//  más alto de alrededor y a veces lo prende. Lo decide el anfitrión; a los invitados les llega dónde ha caído (net.js: 'ry').
// =====================================================================

const LIGHTNING = {
  rod: 24,       // a cuántos bloques protege una punta de remate
  tree: 6,       // hasta dónde busca un árbol
  fire: 0.35,    // qué parte de los que dan en un árbol lo prenden
  rods: null,

  get on() { return !!CONFIG.weather.lightningHits; },

  // Lo más alto de la columna, con lo que haya puesto encima (barandillas, remates...).
  top(w, x, z) {
    let y = Math.max(w.heightMap[z * w.sx + x], w.rainTop(x, z));
    for (let n = 0; n < 8 && y + 1 < w.sy && w.get(x, y + 1, z) !== B.AIR; n++) y++;
    return y;
  },

  // Dónde cae de verdad el rayo que iba a (x, z): { x, y, z (la celda de encima), rod o tree }, o null si no hay nada que lo atraiga.
  aim(g, x, z) {
    const w = g.world, X = Math.floor(x), Z = Math.floor(z), K = g.decor.kinds;
    if (!this.rods) this.rods = new Set(BLOCKS.map((d, i) => (d && /^Punta de remate /.test(d.name) ? i : -1)).filter((i) => i >= 0));
    let rod = null, tree = null;
    for (let c = Math.max(0, Z - this.rod); c <= Math.min(w.sz - 1, Z + this.rod); c++) for (let a = Math.max(0, X - this.rod); a <= Math.min(w.sx - 1, X + this.rod); a++) {
      const d = Math.hypot(a - X, c - Z);
      if (d > this.rod) continue;
      const y = this.top(w, a, c), id = y < 0 ? B.AIR : w.get(a, y, c);
      if (this.rods.has(id)) { if (!rod || y > rod.y - 1) rod = { x: a, y: y + 1, z: c, rod: true }; }
      else if (d <= this.tree && (K[id] === DK.LEAF || K[id] === DK.EVERGREEN || K[id] === DK.LOG) && (!tree || y > tree.y - 1)) tree = { x: a, y: y + 1, z: c, tree: true };
    }
    return rod || tree;
  },

  // Lo que hace al caer: chispas en el pararrayos; en un árbol, unas llamas en la copa (con el fuego que se propaga).
  land(g, hit, force) {
    this.sparks(g, hit);
    if (!hit.tree || !CONFIG.physics.fireSpreads || (!force && Math.random() > this.fire)) return 0;
    const w = g.world, F = BLOCKS[B.FIRE];
    let n = 0;
    for (const [dx, dy, dz] of [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [1, -1, 0], [-1, -1, 0], [0, -1, 1], [0, -1, -1]]) {
      const x = hit.x + dx, y = hit.y + dy, z = hit.z + dz;
      if (n < 5 && w.inBounds(x, y, z) && w.get(x, y, z) === B.AIR && F.canStay(w.getFn, x, y, z)) { g.setBlock(x, y, z, B.FIRE); n++; }
    }
    return n;
  },
  sparks(g, hit) {
    g.survival.bolt(hit.x, hit.y, hit.z);
    if (!CONFIG.graphics.particles) return;
    const R = Math.random, uv = Particles.wholeTile(T_SPARK);
    for (let i = 0; i < 45; i++) { const a = R() * Math.PI * 2, s = 2 + R() * 5; g.particles.spawn({ x: hit.x + 0.5, y: hit.y + 0.05, z: hit.z + 0.5, vx: Math.cos(a) * s, vy: 1 + R() * 6, vz: Math.sin(a) * s, life: 0.5 + R() * 0.9, size: 0.12 + R() * 0.12, grav: 12, uv, r: 0.85, g: 0.92, b: 1, kind: 2 }); }
  },
};
