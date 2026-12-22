'use strict';

// =====================================================================
//  Catenaria: el cable de los tranvías. Se ponen solo los postes (blocks-v12.js: CAT12), al lado de la vía; el brazo y el
//  cable se dibujan aquí. Cada poste mira en sus cuatro lados, hasta 3 bloques, y echa un brazo a cada vía que pasa por
//  delante (entre dos vías, a las dos). De brazo a brazo, el cable sigue la vía (hasta CATENARY.span bloques), también en
//  curva, en cuesta y por los dos ramales de un desvío. No se guarda nada: sale de los bloques. Cada jugador dibuja el suyo.
// =====================================================================

const CATENARY = {
  span: 28,       // bloques de vía, como mucho, entre un poste y el siguiente
  height: 4.72,   // del raíl al cable: donde llega el trole (trains.js: TrainModels.trole)
  reach: 3,       // bloques del poste a la vía
};

class Catenary {
  constructor(game) { this.g = game; this.posts = new Set(); this.meshes = []; this.wait = 0; this.lightT = 0; }

  clear() { for (const m of this.meshes) { this.g.scene.remove(m); m.geometry.dispose(); m.material.dispose(); } this.meshes = []; }

  // Mundo nuevo: los postes que tiene (su pieza de arriba).
  reset() {
    this.clear(); this.posts.clear(); this.wait = 0; this.wires = 0;
    const D = this.g.world.data;
    for (let i = D.indexOf(CAT12.top); i >= 0; i = D.indexOf(CAT12.top, i + 1)) this.posts.add(i);
    if (this.posts.size) this.wait = 0.01;
  }

  // Ha cambiado la celda i (de old a id): se rehace un momento después (para no rehacerlo a cada bloque).
  touch(i, old, id) {
    if (old === CAT12.top) this.posts.delete(i);
    if (id === CAT12.top) this.posts.add(i);
    if (old === CAT12.top || id === CAT12.top || (this.posts.size && (TRACK12.isTrack(old) || TRACK12.isTrack(id)) && itemOf(old) !== itemOf(id))) this.wait = 0.3;
  }

  // Los brazos del poste i: [{ i, pc, s, p }] (p: el punto de la vía que tiene enfrente).
  arms(i) {
    const w = this.g.world, C = this.g.carts, x = i % w.sx, z = Math.floor(i / w.sx) % w.sz, y = Math.floor(i / (w.sx * w.sz)) - CAT12.tall + 1, out = [];
    for (const [dx, dz] of DIR_XZ) {
      let found = false;
      for (let n = 1; n <= CATENARY.reach && !found; n++) for (const dy of [0, 1, -1]) {
        const pc = C.pieceAt(x + dx * n, y + dy, z + dz * n);
        if (!pc) continue;
        for (const q of [pc, C.otherWay(pc)]) {
          if (!q) continue;
          const r = C.nearest(q, x + dx * n + 0.5, y + dy, z + dz * n + 0.5), f = C.sample(q, r.s);
          if (r.d > 0.75 || Math.abs(f.t[0] * dx + f.t[2] * dz) > 0.75) continue;   // (una vía que viene de frente al poste, no)
          out.push({ i, pc: q, s: r.s, p: f.p }); found = true;
        }
        if (found) break;
      }
    }
    return out;
  }

  // Del brazo a, por la vía hacia un lado, hasta el siguiente de otro poste. Devuelve los caminos: [{ to, pts }].
  follow(a, byPiece) {
    const C = this.g.carts, out = [];
    for (const e0 of [0, 1]) {
      const todo = [{ pc: a.pc, s: a.s, e: e0, len: 0, pts: [] }];
      for (let guard = 0; todo.length && guard < 200; guard++) {
        const { pc, s, e, len, pts } = todo.pop(), sg = e ? 1 : -1;
        const hit = (byPiece.get(pc.key) || []).filter((b) => b.i !== a.i && (b.s - s) * sg > -1e-6).sort((p, q) => (p.s - q.s) * sg)[0];
        const end = hit ? hit.s : e ? pc.len : 0, L = Math.abs(end - s), n = Math.max(1, Math.ceil(L / (pc.rho < Infinity ? 0.7 : 2)));
        const more = pts.slice();
        for (let k = pts.length ? 1 : 0; k <= n; k++) more.push(C.sample(pc, s + (end - s) * k / n).p);
        if (hit) { out.push({ to: hit, pts: more }); continue; }
        if (len + L > CATENARY.span) continue;
        for (const nx of C.nextAll(pc, e)) todo.push({ pc: nx.piece, s: nx.end ? nx.piece.len : 0, e: 1 - nx.end, len: len + L, pts: more });
      }
    }
    return out;
  }

  // Una barra de a a b, de grueso r.
  bar(M, a, b, r, t) {
    const v = TRACK12.v, d = v.sub(b, a), L = v.len3(d);
    if (L < 1e-3) return;
    const z = v.mul(d, 1 / L), x = v.norm(Math.abs(z[1]) > 0.95 ? v.cross([1, 0, 0], z) : v.cross([0, 1, 0], z)), y = v.cross(z, x);
    M.box([-r, -r, 0, r, r, L], t, { m: [x[0], y[0], z[0], a[0], x[1], y[1], z[1], a[1], x[2], y[2], z[2], a[2]] });
  }

  rebuild() {
    this.clear();
    const g = this.g, w = g.world, T = TRAIN12.tiles, H = CATENARY.height, byPiece = new Map(), all = new Map();
    this.wires = 0;
    for (const i of this.posts) {
      const arms = this.arms(i);
      all.set(i, arms);
      for (const a of arms) { if (!byPiece.has(a.pc.key)) byPiece.set(a.pc.key, []); byPiece.get(a.pc.key).push(a); }
    }
    for (const [i, arms] of all) {
      if (!arms.length) continue;
      const x = i % w.sx + 0.5, z = Math.floor(i / w.sx) % w.sz + 0.5, y = Math.floor(i / (w.sx * w.sz)), M = new TrainModel(), o = [x, y, z];
      const at = (p, up = 0) => [p[0] - x, p[1] + H + up - y, p[2] - z];
      for (const a of arms) {
        const tip = at(a.p, 0.22);
        this.bar(M, [0, tip[1], 0], tip, 0.035, T.black);                                         // brazo
        this.bar(M, [0, tip[1] - 0.55, 0], [tip[0] * 0.45, tip[1], tip[2] * 0.45], 0.025, T.black);   // tornapunta
        this.bar(M, tip, at(a.p), 0.03, T.brass);                                                 // aislador
        for (const { to, pts } of this.follow(a, byPiece)) {
          if (to.i < i) continue;   // (cada tramo, una vez: lo dibuja el poste de número más bajo)
          this.wires++;
          for (let k = 1; k < pts.length; k++) this.bar(M, at(pts[k - 1]), at(pts[k]), 0.014, T.black);
        }
      }
      const m = new THREE.Mesh(M.geometry(), g.movers.mat.clone());
      m.position.set(...o);
      g.scene.add(m); this.meshes.push(m);
    }
    this.lightT = 0;
  }

  update(dt) {
    if (this.wait > 0 && (this.wait -= dt) <= 0) { this.wait = 0; this.rebuild(); }
    if (!this.meshes.length || (this.lightT -= dt) > 0) return;
    this.lightT = 0.5;
    const g = this.g, P = g.player.pos, R = g.carts.viewRange();
    for (const m of this.meshes) {
      const p = m.position;
      m.visible = Math.hypot(p.x - P.x, p.z - P.z) < R;
      if (m.visible) m.material.color.setScalar(Math.max(0.2, g.brightnessAt(Math.floor(p.x), Math.floor(p.y) + 1, Math.floor(p.z))));
    }
  }
}
