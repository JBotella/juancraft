'use strict';

// =====================================================================
//  Modo de decoración Carnaval (se apunta en DECOR_MODES, de decor.js): banderines y bombillas de colores, máscaras venecianas en
//  las puertas, serpentinas en los árboles, cabezudos, tambores, gorros de arlequín, confeti y una sardina gigante que cruza el
//  cielo a ritmo de tambores, camino de su entierro.
// =====================================================================

const CARNIVAL = {
  colors: [[0.62, 0.18, 0.95], [1, 0.78, 0.12], [0.1, 0.85, 0.4], [1, 0.25, 0.55], [0.1, 0.75, 0.95]],
  warm: [1, 0.8, 0.45], gold: [0.95, 0.72, 0.2], silver: [0.78, 0.8, 0.86], white: [0.95, 0.95, 0.97], dark: [0.1, 0.07, 0.14], black: [0.08, 0.07, 0.1], purple: [0.45, 0.12, 0.62], green: [0.08, 0.55, 0.3], pink: [0.9, 0.2, 0.48], blue: [0.12, 0.45, 0.8], skin: [0.92, 0.7, 0.55],
  wreathDoor: XMAS.wreathDoor, balloon: NEWYEAR.balloon, lights: XMAS.eaves,   // (con estos colores; la corona es una máscara)
  get cloth() { return [this.purple, this.gold, this.green, this.pink, this.blue]; },

  *tile(D, P, cx, cz) {
    const w = D.g.world, x1 = Math.min(w.sx, cx + DECOR_CFG.tile), z1 = Math.min(w.sz, cz + DECOR_CFG.tile);
    for (let z = cz; z < z1; z++, yield) for (let x = cx; x < x1; x++) {
      const y = D.top(x, z);
      if (y < 1) continue;
      const kind = D.kinds[w.get(x, y, z)];
      if (kind === DK.BUILT) { this.lights(D, P, x, y, z); this.pennants(D, P, x, y, z); if (this.inside(D, P, x, y, z)) yield; }
      else if (kind === DK.EVERGREEN || kind === DK.LEAF) this.streamers(D, P, x, y, z, kind);
      else if (kind === DK.GROUND) this.yard(D, P, x, y, z);
      for (let q = y; q > 0; q--) if (D.kinds[w.get(x, q, z)] === DK.DOOR) this.wreathDoor(D, P, x, q, z);
    }
  },

  // Un banderín: un triángulo que cuelga de at(u, v), de cuatro tiras cada vez más cortas.
  flag(P, at, u, v, c, s = 1) { for (let i = 0; i < 4; i++) { const h = (0.13 - i * 0.03) * s, y = v - i * 0.075 * s; P.bar(at(u - h, y - 0.037 * s), at(u + h, y - 0.037 * s), 0.036 * s, c); } },

  // Banderines en los bordes de los tejados, por debajo de las bombillas.
  pennants(D, P, x, y, z) {
    for (let d = 0; d < 4; d++) {
      const [dx, dz] = DIR_XZ[d], h = D.edge(x, z, d, y) && D.profile(x, y, z, d);
      if (!h) continue;
      D.light(P, x + dx, y, z + dz); P.at(x, y, z);
      const at = (u, v) => [dx ? (dx > 0 ? 1.075 : -0.075) : u, v, dz ? (dz > 0 ? 1.075 : -0.075) : u], n = dx ? z : x;
      for (let i = 0; i < 2; i++) { const u = 0.25 + i * 0.5; this.flag(P, at, u, h(u) - 0.16, this.cloth[(n * 2 + i) % 5]); }
    }
  },

  // Una máscara veneciana, con plumas. c: su centro; out: hacia dónde mira.
  wreath(P, c, right, out, s = 1) {
    const m = { x: [out[2], 0, -out[0]], y: [0, 1, 0], z: out, c }, b = (q, k, lit = 0) => P.box(q.map((v) => v * s), k, lit, m);
    const put = (u, v, o) => [0, 1, 2].map((e) => c[e] + (m.x[e] * u + m.y[e] * v + m.z[e] * o) * s);
    for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.3, r = 0.52 - Math.abs(i - 3) * 0.035; P.bar(put(Math.sin(a) * 0.12, 0.12, 0.05), put(Math.sin(a) * r, 0.08 + Math.cos(a) * r, 0.03), 0.045 * s, this.cloth[i % 5]); P.cube(put(Math.sin(a) * r, 0.08 + Math.cos(a) * r, 0.03), 0.12 * s, this.cloth[(i + 1) % 5]); }
    b([-0.3, -0.06, 0.02, 0.3, 0.16, 0.08], this.white); b([-0.36, 0.02, 0.02, 0.36, 0.2, 0.075], this.gold); b([-0.24, -0.13, 0.02, -0.06, -0.06, 0.08], this.white); b([0.06, -0.13, 0.02, 0.24, -0.06, 0.08], this.white);
    b([0, -0.13, 0.021, 0.3, 0.17, 0.084], this.purple); b([-0.05, -0.1, 0.05, 0.05, 0.06, 0.15], this.gold);   // (media cara de cada color)
    for (const k of [-1, 1]) { b([k * 0.16 - 0.075, -0.015, 0.08, k * 0.16 + 0.075, 0.065, 0.09], this.black); P.bulb(put(k * 0.34, 0.12, 0.1), this.colors[k > 0 ? 1 : 3], 0.4 + k * 0.2, 0.06 * s); }
    P.cube(put(0, 0.16, 0.1), 0.09 * s, this.pink);
  },

  // Serpentinas que cuelgan de las hojas de los árboles cercanos a las casas, y alguna lucecita.
  streamers(D, P, x, y, z, leaf) {
    const w = D.g.world, r = D.hash(x, 61, z);
    if (r > 0.3 || !D.nearBuilt(x, z, DECOR_CFG.village)) return;
    let b = y;
    while (b > 1 && D.kinds[w.get(x, b - 1, z)] === leaf) b--;
    if (w.get(x, b - 1, z) !== B.AIR) return;
    D.light(P, x, b - 1, z); P.at(x + 0.5, b, z + 0.5);
    this.curl(P, D.hash(x, 62, z), 0.7 + 3 * r);
    if (r < 0.1) P.bulb([0.25, -0.06, 0.2], this.colors[r * 50 | 0], r * 9 % 1, 0.1);
  },
  // Una serpentina en espiral, de largo l, desde el origen hacia abajo.
  curl(P, h, l) { const c = this.cloth[h * 5 | 0], N = Math.ceil(l * 9), p = (i) => [Math.cos(i * 0.9 + h * 9) * 0.09, -i / N * l, Math.sin(i * 0.9 + h * 9) * 0.09]; for (let i = 0; i < N; i++) P.bar(p(i), p(i + 1), 0.022, c, 0, 0b110000); },

  // En el césped, cerca de las casas: cabezudos, tambores, globos y postes con banderines.
  yard(D, P, x, y, z) {
    const w = D.g.world, r = D.hash(x, 63, z);
    if (r > 0.017 || w.get(x, y + 1, z) !== B.AIR || w.get(x, y + 2, z) !== B.AIR || !BLOCKS[w.get(x, y, z)].opaque || !D.nearBuilt(x, z, 14)) return;
    for (let c = z - 2; c <= z + 2; c++) for (let a = x - 2; a <= x + 2; a++) if (BLOCKS[w.get(a, y + 1, c)].rail) return;
    D.light(P, x, y + 1, z); P.at(x + 0.5, y + 1, z + 0.5);
    const h = D.hash(x, 64, z), m = P.facing(D.hash(x, 65, z) * 4 | 0);
    if (r < 0.006) this.bighead(P, m, h); else if (r < 0.01) this.drum(P, h);
    else if (r < 0.0135) { P.box([-0.11, 0, -0.11, 0.11, 0.16, 0.11], this.purple); for (let i = 0; i < 5; i++) { const a = i * 1.257 + h * 9, q = i ? 0.33 : 0.05; this.balloon(P, [Math.cos(a) * q, 1.5 + (i % 3) * 0.3 + (i ? 0 : 0.45), Math.sin(a) * q], [0, 0.16, 0], this.cloth[i], 0.24); } }
    else {   // (poste a rayas, con cintas alrededor, como un palo de cintas)
      for (let i = 0; i < 9; i++) P.box([-0.05, i * 0.3, -0.05, 0.05, i * 0.3 + 0.3, 0.05], i % 2 ? this.white : this.pink);
      P.cube([0, 2.78, 0], 0.2, this.gold);
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, p = (t) => [Math.cos(a) * t * 0.95, 2.66 - 2.5 * t + 0.9 * t * (1 - t) * -1, Math.sin(a) * t * 0.95]; for (let k = 0; k < 5; k++) P.bar(p(k / 5), p((k + 1) / 5), 0.025, this.cloth[i % 5], 0, 0b110000); }
    }
  },

  // Un cabezudo: cuerpo pequeño y una cabeza enorme, con sombrero.
  bighead(P, m, h) {
    const g = (q, c) => P.box(q, c, 0, m), a = this.cloth[h * 5 | 0], b = this.cloth[((h * 5 | 0) + 2) % 5], hair = [[0.2, 0.12, 0.08], [0.75, 0.35, 0.1], [0.9, 0.8, 0.4]][h * 30 % 3 | 0];
    for (const k of [-1, 1]) { g([k * 0.13 - 0.09, 0, -0.1, k * 0.13 + 0.09, 0.5, 0.1], b); g([k * 0.13 - 0.1, 0, -0.1, k * 0.13 + 0.1, 0.1, 0.2], this.black); g([k * 0.33 - 0.08, 0.5, -0.08, k * 0.33 + 0.08, 0.95, 0.08], a); g([k * 0.33 - 0.07, 0.4, -0.07, k * 0.33 + 0.07, 0.5, 0.07], this.skin); }
    g([-0.25, 0.48, -0.15, 0.25, 1, 0.15], a); for (let i = 0; i < 3; i++) g([-0.035, 0.58 + i * 0.13, 0.15, 0.035, 0.65 + i * 0.13, 0.17], this.gold); g([-0.32, 0.96, -0.24, 0.32, 1.03, 0.24], this.white);
    g([-0.45, 1.02, -0.4, 0.45, 1.85, 0.4], this.skin); g([-0.48, 1.35, -0.43, 0.48, 1.88, 0.1], hair);
    for (const k of [-1, 1]) { g([k * 0.2 - 0.1, 1.48, 0.4, k * 0.2 + 0.1, 1.68, 0.42], this.white); g([k * 0.2 - 0.045, 1.5, 0.42, k * 0.2 + 0.045, 1.6, 0.435], this.black); g([k * 0.2 - 0.12, 1.72, 0.4, k * 0.2 + 0.12, 1.77, 0.43], hair); g([k * 0.32 - 0.08, 1.28, 0.4, k * 0.32 + 0.08, 1.4, 0.415], [0.95, 0.45, 0.4]); }
    g([-0.09, 1.35, 0.4, 0.09, 1.52, 0.56], [0.9, 0.55, 0.42]); g([-0.24, 1.14, 0.4, 0.24, 1.25, 0.42], [0.7, 0.1, 0.12]); g([-0.19, 1.19, 0.42, 0.19, 1.24, 0.43], this.white);
    g([-0.56, 1.86, -0.5, 0.56, 1.93, 0.5], b); g([-0.3, 1.93, -0.28, 0.3, 2.3, 0.28], b); g([-0.31, 1.95, -0.29, 0.31, 2.04, 0.29], this.gold);
  },
  // Un tambor con sus baquetas y confeti alrededor.
  drum(P, h) {
    const c = this.cloth[h * 5 | 0];
    for (const [a, b] of [[0.34, 0.16], [0.16, 0.34], [0.27, 0.27]]) { P.box([-a, 0.06, -b, a, 0.56, b], c); P.box([-a - 0.02, 0, -b - 0.02, a + 0.02, 0.08, b + 0.02], this.gold); P.box([-a - 0.02, 0.5, -b - 0.02, a + 0.02, 0.59, b + 0.02], this.gold); P.box([-a + 0.03, 0.58, -b + 0.03, a - 0.03, 0.605, b - 0.03], this.white); }
    P.bar([-0.25, 0.63, 0.1], [0.2, 0.63, -0.12], 0.02, [0.6, 0.4, 0.2]); P.bar([-0.2, 0.63, -0.15], [0.25, 0.65, 0.12], 0.02, [0.6, 0.4, 0.2]); P.cube([0.2, 0.63, -0.12], 0.07, this.white); P.cube([0.25, 0.65, 0.12], 0.07, this.white);
  },

  // Dentro de los edificios: banderines y luces junto al techo, máscaras, serpentinas y globos que cuelgan, tambores y confeti.
  inside(D, P, x, top, z) {
    return D.rooms(P, x, top, z, (y, R) => {
      const h = D.hash(x * 3, y + 70, z * 3);
      for (const d of R.walls) {
        const at = R.at(d), [dx, dz] = DIR_XZ[d], n = dx ? z : x;
        P.at(x, y, z);
        if (R.ceil) {
          const p = (u, v) => at(u, v, 0.06);
          P.bar(p(0, 0.9), p(1, 0.9), 0.012, this.white, 0, 0b110000);
          for (let i = 0; i < 3; i++) this.flag(P, p, (i + 0.5) / 3, 0.88, this.cloth[(n * 3 + i) % 5], 0.95);
          P.bulb(at(0.02, 0.86, 0.1), this.colors[n % 5], D.hash(x, y, z + d), 0.08);
        }
        if (R.eye && D.hash(x * 4 + d, y + 70, z) < 0.09) this.wreath(P, at(0.5, 0.35, 0), null, [-dx, 0, -dz], 0.9);
      }
      P.at(x + 0.5, y, z + 0.5);
      if (R.ceil && !R.walls.length && h < 0.24) {
        if (h < 0.16) { P.at(x + 0.5, y + 1, z + 0.5); this.curl(P, (h * 41) % 1, 0.4 + 3 * h); P.at(x + 0.5, y, z + 0.5); }
        else this.balloon(P, [0, 0.72, 0], [0.05, -0.05, 0.03], this.cloth[(h * 700 | 0) % 5], 0.21);
      }
      if (!R.floor || R.door) return;
      if (R.corner && R.tall && h < 0.4) { if (h < 0.18) this.bighead(P, P.facing((R.walls[0] + 2) % 4), h * 5); else this.drum(P, h * 2); }
      else if (h < 0.4) for (let i = 0; i < 7; i++) { const a = D.hash(x * 7 + i, y, z) - 0.5, c = D.hash(x, y, z * 7 + i) - 0.5; P.box([a * 0.9 - 0.03, 0.004, c * 0.9 - 0.02, a * 0.9 + 0.03, 0.012, c * 0.9 + 0.02], this.cloth[i % 5], 0, null, 0b1000); }
    });
  },

  // Gorro de arlequín: tres picos de colores que se doblan, con cascabeles.
  hat(P) {
    P.box([-0.24, -0.03, -0.24, 0.24, 0.09, 0.24], this.gold); P.box([-0.21, 0.09, -0.21, 0, 0.24, 0.21], this.purple); P.box([0, 0.09, -0.21, 0.21, 0.24, 0.21], this.green);
    for (const [x, z, c] of [[-1, 0, this.purple], [1, 0, this.green], [0, 1, this.pink]]) { const p = (o, y) => [x * o, y, z * o]; P.bar(p(0.08, 0.2), p(0.28, 0.4), 0.085, c); P.bar(p(0.26, 0.39), p(0.42, 0.33), 0.06, c); P.bar(p(0.41, 0.35), p(0.46, 0.18), 0.04, c); P.cube(p(0.46, 0.13), 0.1, this.gold); }
  },
  train(P, S, kind, front) { XMAS.train.call(this, P, S, kind, front); },

  // La sardina, por el cielo: escamas de colores, ojos, corona y farolillos. Va hacia -z.
  sky: { every: 110, first: 15, time: 36, day: true, sound: 'samba', beat: 0.17, scale: 1.7, build: (P) => CARNIVAL.sardine(P) },
  sardine(P) {
    const N = 15, r = (i) => Math.sin(Math.PI * (0.13 + 0.8 * i / N)), blue = [0.25, 0.5, 0.75], b = (q, c) => P.box(q, c, 1);
    for (let i = 0; i < N; i++) { const z = -5 + i * 0.62, H = 1.35 * r(i), W = 0.75 * r(i); b([-W, 0, z, W, H, z + 0.62], blue.map((v) => v * (i % 2 ? 1 : 0.8))); b([-W * 0.95, -H * 0.9, z, W * 0.95, 0, z + 0.62], i % 2 ? this.silver : [0.62, 0.68, 0.78]); if (i > 3) for (const s of [-1, 1]) for (const [k, y] of [[0, 0.35], [1, -0.25]]) b([Math.min(s * W, s * (W + 0.05)), y * H, z + 0.1, Math.max(s * W, s * (W + 0.05)), y * H + 0.36, z + 0.48], this.cloth[(i + k) % 5]); }
    for (const s of [-1, 1]) { b([Math.min(s * 0.45, s * 0.62), 0.15, -4.3, Math.max(s * 0.45, s * 0.62), 0.65, -3.8], this.white); b([Math.min(s * 0.6, s * 0.66), 0.27, -4.2, Math.max(s * 0.6, s * 0.66), 0.52, -3.95], this.black); P.bar([s * 0.6, -0.2, -2], [s * 1.7, -0.7, -0.9], 0.16, this.pink, 1); }
    b([-0.4, -0.35, -5.15, 0.4, -0.15, -4.7], this.pink);
    for (const s of [-1, 1]) P.bar([0, 0, 4.1], [0, s * 1.7, 5.8], 0.3, this.purple, 1); P.bar([0, 1.2, -1.5], [0, 2.2, 0.6], 0.2, this.purple, 1); P.bar([0, 2.1, 0.6], [0, 1.2, 1.4], 0.16, this.purple, 1);
    b([-0.5, 1.1, -3.5, 0.5, 1.4, -2.6], this.gold); for (const [x, z] of [[-0.4, -3.4], [0.4, -3.4], [-0.4, -2.7], [0.4, -2.7], [0, -3.4]]) { b([x - 0.1, 1.4, z - 0.1, x + 0.1, 1.8, z + 0.1], this.gold); P.bulb([x, 1.9, z], this.colors[3], 0.5, 0.2); }
    for (let i = 0; i < 26; i++) P.bulb([Math.sin(i * 0.7) * 0.7, Math.cos(i * 0.9) * 0.7, 6 + i * 0.6], this.colors[i % 5], (i * 0.31) % 1, 0.16);   // (y su cola de farolillos)
  },

  // Confeti y alguna serpentina que caen a tu alrededor a cielo abierto.
  drift(D, dt) {
    const g = D.g, p = g.player.pos, w = g.world, R = Math.random;
    this.conf = Math.min(0.5, (this.conf || 0) + dt);
    for (; this.conf > 0.09; this.conf -= 0.09) {
      const x = p.x + (R() - 0.5) * 24, y = p.y + 3 + R() * 7, z = p.z + (R() - 0.5) * 24, X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
      if (!w.isLit(X, Y, Z) || w.get(X, Y, Z) !== B.AIR) continue;
      const c = this.colors[R() * 5 | 0], l = 0.4 + 0.6 * Math.min(1, g.lightUniforms.uSkyLight.value.g);
      g.particles.spawn({ x, y, z, life: 9 + R() * 4, size: 0.07 + R() * 0.06, uv: Particles.tileBit(BLOCKS[B.SNOW].tex[2]), r: c[0] * l, g: c[1] * l, b: c[2] * l, kind: 5 });
    }
  },
};

DECOR_MODES.carnaval = {
  name: 'Carnaval', icon: '🎭', season: 'primavera',
  about: 'Banderines y bombillas de colores, máscaras venecianas en las puertas, serpentinas en los árboles, cabezudos, tambores, globos, confeti y gorros de arlequín. De día y de noche, una sardina gigante cruza el cielo a ritmo de tambores. Siempre en primavera.',
  tile: (D, P, x, z) => CARNIVAL.tile(D, P, x, z), hat: (P) => CARNIVAL.hat(P), train: (P, S, k, f) => CARNIVAL.train(P, S, k, f), sky: CARNIVAL.sky, drift: (D, dt) => CARNIVAL.drift(D, dt),
};
