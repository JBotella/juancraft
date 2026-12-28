'use strict';

// =====================================================================
//  Caminos: por dónde puede ir andando un ser de hasta dos bloques de alto (los aldeanos: villagers.js; más adelante, lo que haga
//  falta). Busca (A*) por las celdas donde se cabe de pie: sube un bloque, baja hasta dos, usa losas y escaleras, abre puertas
//  (si doors), prefiere las calles a la hierba y no pisa agua, fuego ni cactus.
//  Las búsquedas se piden con find y se hacen poco a poco: update gasta como mucho unos milisegundos por fotograma.
// =====================================================================

const PATH_CFG = {
  budget: 1.5,     // milisegundos por fotograma, entre todas las búsquedas
  nodes: 7000,     // celdas que mira una búsqueda antes de rendirse
  grass: 0.4,      // cuánto más cuesta cada paso por la hierba (así van por las calles)
};
const PATH_HAZARD = new Uint8Array(MAX_BLOCK_IDS), PATH_SOFT = new Uint8Array(MAX_BLOCK_IDS);
BLOCKS.forEach((d, i) => {
  if (!d) return;
  if (d.liquidKind === 'lava' || /^(Fuego$|Hoguera|Cactus|Magma|Mina\b|Brasero|Pira )/.test(d.name || '')) PATH_HAZARD[i] = 1;
  if (d.grassLike || i === B.GRASS || i === B.DIRT || d.rail) PATH_SOFT[i] = 1;
});

class PathFinder {
  constructor(world) { this.w = world; this.queue = []; }

  // ¿Se cabe de pie en la celda (x, y, z)? { h: a qué altura de la celda quedan los pies, door, cost } o null.
  stand(x, y, z) {
    const w = this.w;
    if (x < 1 || z < 1 || x >= w.sx - 1 || z >= w.sz - 1 || y < 1 || y >= w.sy - 3) return null;
    const id = w.get(x, y, z), d = BLOCKS[id], below = w.get(x, y - 1, z), top = (l) => { let m = 0; for (const { b } of l) m = Math.max(m, b[4]); return m; };
    if (d.liquid || PATH_HAZARD[id] || w.wetAt(x, y, z)) return null;
    const door = PathFinder.isDoor(d);
    let h = 0;
    if (door) { if (d.door.upper) return null; } else { const l = w.collisionBoxes(x, y, z); if (l && (h = top(l)) > 0.63) return null; }
    if (h < 0.02) {   // (apoyado en lo de abajo, que tiene que llegar justo hasta aquí: una valla sobresale)
      if (PATH_HAZARD[below]) return null;
      const l = w.collisionBoxes(x, y - 1, z), t = l ? top(l) : 0;
      if (t < 0.9 || t > 1.02) return null;
    }
    const up = BLOCKS[w.get(x, y + 1, z)];
    if (up.liquid || (!PathFinder.isDoor(up) && w.collisionBoxes(x, y + 1, z))) return null;
    if (h > 0.1) { const l = w.collisionBoxes(x, y + 2, z); if (l && l.some(({ b }) => b[1] < h - 0.09)) return null; }
    return { h, door, cost: door ? 1.5 : PATH_SOFT[below] || PATH_SOFT[id] ? PATH_CFG.grass : 0 };
  }
  // Una puerta que se abre a mano (las de hierro no).
  static isDoor(d) { return !!d.door && d.interact === 'door' && !d.door.iron; }

  // La celda donde está de pie algo con los pies en p (o la más cercana de alrededor), o null.
  cellOf(p) {
    const x = Math.floor(p.x), y = Math.floor(p.y + 0.06), z = Math.floor(p.z);
    for (const [dx, dy, dz] of [[0, 0, 0], [0, -1, 0], [0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, -2, 0]]) if (this.stand(x + dx, y + dy, z + dz)) return { x: x + dx, y: y + dy, z: z + dz };
    return null;
  }

  // Pide un camino desde los pies (from) hasta goal: una celda { x, y, z } o una función (x, y, z) => ¿vale? (la más cercana que
  // valga). done(camino) recibe [{ x, y, z, h, door }, ...] o null. o: { doors: false (no abre puertas), nodes, accept(x, y, z) }.
  find(from, goal, done, o = {}) { const s = { goal, done, o, from }; this.queue.push(s); return s; }
  cancel(s) { const i = this.queue.indexOf(s); if (i >= 0) this.queue.splice(i, 1); }

  update(budget = PATH_CFG.budget) {
    const end = performance.now() + budget;
    while (this.queue.length) {
      const s = this.queue[0];
      if (!s.open) this.start(s);
      const r = this.step(s, end);
      if (r === undefined) return;
      const i = this.queue.indexOf(s);
      if (i >= 0) { this.queue.splice(i, 1); s.done(r); }
      if (performance.now() >= end) return;
    }
  }

  start(s) {
    s.open = []; s.at = new Map(); s.memo = new Map(); s.n = 0;
    const c = this.cellOf(s.from);
    if (c) this.push(s, c.x, c.y, c.z, this.stand(c.x, c.y, c.z), 0, null);
  }
  push(s, x, y, z, st, g, from) {
    const w = this.w, k = (y * w.sz + z) * w.sx + x, old = s.at.get(k);
    if (old && old.g <= g + 1e-6) return;
    let h = 0;
    if (typeof s.goal !== 'function') { const a = Math.abs(s.goal.x - x), b = Math.abs(s.goal.z - z); h = Math.max(a, b) + 0.41 * Math.min(a, b) + 0.3 * Math.abs(s.goal.y - y); }
    const n = { x, y, z, st, g, f: g + h, from, done: false }, q = s.open;
    s.at.set(k, n);
    let i = q.push(n) - 1;   // (montículo binario)
    while (i) { const p = (i - 1) >> 1; if (q[p].f <= n.f) break; q[i] = q[p]; q[p] = n; i = p; }
  }
  pop(q) {
    const r = q[0], l = q.pop();
    if (q.length) { let i = 0; q[0] = l; for (;;) { let c = i * 2 + 1; if (c >= q.length) break; if (c + 1 < q.length && q[c + 1].f < q[c].f) c++; if (q[c].f >= l.f) break; q[i] = q[c]; q[c] = l; i = c; } }
    return r;
  }

  // Sigue una búsqueda hasta la hora end: undefined si no ha acabado; si no, el camino o null.
  step(s, end) {
    const w = this.w, G = s.goal, max = s.o.nodes || PATH_CFG.nodes;
    const stand = (x, y, z) => { const k = (y * w.sz + z) * w.sx + x; let v = s.memo.get(k); if (v === undefined) { v = this.stand(x, y, z); if (v && v.door && s.o.doors === false) v = null; if (v && s.o.accept && !s.o.accept(x, y, z)) v = null; s.memo.set(k, v); } return v; };
    const clear = (x, y, z) => { const d = BLOCKS[w.get(x, y, z)]; return !d.liquid && !w.collisionBoxes(x, y, z); };
    for (let i = 0; s.open.length; i++) {
      if ((i & 31) === 31 && performance.now() >= end) return undefined;
      const n = this.pop(s.open), { x, y, z } = n;
      if (n.done) continue;
      n.done = true;
      if (typeof G === 'function' ? G(x, y, z, n) : x === G.x && y === G.y && z === G.z) { const out = []; for (let q = n; q; q = q.from) out.push({ x: q.x, y: q.y, z: q.z, h: q.st.h, door: q.st.door }); return out.reverse(); }
      if (++s.n > max) return null;
      for (const [dx, dz] of DIR_XZ) for (let dy = 1; dy >= -2; dy--) {
        const X = x + dx, Y = y + dy, Z = z + dz, st = stand(X, Y, Z);
        if (!st) continue;
        const rise = Y + st.h - y - n.st.h;
        if (rise > 1.06 || rise < -2.3) continue;
        if (dy > 0 && !clear(x, y + 2, z)) continue;
        if (dy < 0) { let ok = true; for (let q = Y + 2; q <= y + 1 && ok; q++) ok = clear(X, q, Z); if (!ok) continue; }
        this.push(s, X, Y, Z, st, n.g + 1 + st.cost + (rise > 0.6 ? 0.6 : rise < -0.6 ? 0.3 : 0), n);
        break;
      }
      // En diagonal, solo por lo llano y sin rozar esquinas ni puertas.
      if (!n.st.door) for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
        const st = stand(x + dx, y, z + dz), a = st && !st.door && stand(x + dx, y, z), b = a && !a.door && stand(x, y, z + dz);
        if (b && !b.door && Math.abs(st.h - n.st.h) < 0.6 && Math.abs(a.h - n.st.h) < 0.6 && Math.abs(b.h - n.st.h) < 0.6) this.push(s, x + dx, y, z + dz, st, n.g + 1.41 * (1 + st.cost), n);
      }
    }
    return null;
  }
}
