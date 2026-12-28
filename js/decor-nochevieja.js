'use strict';

// =====================================================================
//  Modo de decoración Año Nuevo (se apunta en DECOR_MODES, de decor.js): luces doradas y plateadas, relojes a punto de dar las
//  doce, globos, mesas con uvas y champán, gorros de cucurucho y fuegos artificiales de noche. A medianoche (la del juego y también
//  la de verdad, la del 31 de diciembre), las doce campanadas y una traca con el año en el cielo.
// =====================================================================

const NEWYEAR = {
  colors: [[1, 0.78, 0.25], [0.85, 0.9, 1], [1, 0.95, 0.8], [1, 0.6, 0.5], [1, 0.9, 0.5]],
  warm: [1, 0.85, 0.5], red: [0.72, 0.1, 0.2], white: [0.95, 0.95, 0.97], gold: [0.95, 0.72, 0.2], silver: [0.78, 0.8, 0.86], green: [0.1, 0.36, 0.14], dark: [0.07, 0.08, 0.12], black: [0.1, 0.1, 0.14], brown: [0.36, 0.23, 0.13], grape: [0.5, 0.68, 0.24],
  eaves: XMAS.eaves, tree: XMAS.tree, wreathDoor: XMAS.wreathDoor,   // (con estos colores; la corona es un reloj)
  glow: null, wait: 3, last: null, year: null, party: null, next: null,

  *tile(D, P, cx, cz) {
    const w = D.g.world, x1 = Math.min(w.sx, cx + DECOR_CFG.tile), z1 = Math.min(w.sz, cz + DECOR_CFG.tile);
    for (let z = cz; z < z1; z++, yield) for (let x = cx; x < x1; x++) {
      const y = D.top(x, z);
      if (y < 1) continue;
      const kind = D.kinds[w.get(x, y, z)];
      if (kind === DK.BUILT) { this.eaves(D, P, x, y, z); if (this.inside(D, P, x, y, z)) yield; }
      else if (kind === DK.EVERGREEN || kind === DK.LEAF) { if (this.tree(D, P, x, y, z)) yield; }
      else if (kind === DK.GROUND) this.yard(D, P, x, y, z);
      for (let q = y; q > 0; q--) if (D.kinds[w.get(x, q, z)] === DK.DOOR) this.wreathDoor(D, P, x, q, z);
    }
  },
  gifts() {},   // (los regalos ya se abrieron)

  // Un reloj redondo de cerco dorado, casi en las doce. c: su centro; out: hacia dónde mira.
  wreath(P, c, right, out, s = 1) {
    const m = { x: [out[2], 0, -out[0]], y: [0, 1, 0], z: out, c }, b = (q, k, lit = 0) => P.box(q.map((v) => v * s), k, lit, m), face = [1, 0.95, 0.78];
    for (const [u, v] of [[0.33, 0.14], [0.14, 0.33], [0.26, 0.26]]) b([-u, -v, 0.01, u, v, 0.06], face, 1);
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, u = Math.cos(a) * 0.35, v = Math.sin(a) * 0.35; b([u - 0.075, v - 0.075, 0, u + 0.075, v + 0.075, 0.1], this.gold); }
    for (let i = 0; i < 12; i++) { const a = i / 6 * Math.PI, e = i % 3 ? 0.012 : 0.024, u = Math.cos(a) * 0.24, v = Math.sin(a) * 0.24; b([u - e, v - e, 0.06, u + e, v + e, 0.07], this.dark); }
    b([-0.02, 0, 0.065, 0.02, 0.15, 0.08], this.dark); for (let i = 0; i < 4; i++) b([-0.026 - i * 0.011, i * 0.055, 0.068, 0.004 - i * 0.011, 0.055 + i * 0.055, 0.085], this.red);
    b([-0.03, -0.03, 0.06, 0.03, 0.03, 0.095], this.gold);
  },

  // Un globo con su cuerda: el globo, en p; la cuerda, hasta q.
  balloon(P, p, q, c, s = 0.2) {
    const b = (u, v, w) => P.box([p[0] - u * s, p[1] - v * s, p[2] - w * s, p[0] + u * s, p[1] + v * s, p[2] + w * s], c);
    b(0.8, 1.2, 0.8); b(1, 0.85, 0.65); b(0.65, 0.85, 1);
    P.cube([p[0], p[1] - 1.3 * s, p[2]], 0.3 * s, c); P.cube([p[0] + 0.5 * s, p[1] + 0.75 * s, p[2] + 0.82 * s], 0.25 * s, [1, 1, 1]);
    P.bar([p[0], p[1] - 1.4 * s, p[2]], q, 0.007, this.silver);
  },
  // Un ramo de globos atado a una pesa, en el suelo.
  bunch(P, h) {
    const c = [this.gold, this.silver, this.black, [0.92, 0.55, 0.5]], n = 4 + (h * 97 | 0) % 3;
    P.box([-0.11, 0, -0.11, 0.11, 0.16, 0.11], this.gold);
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + h * 9, r = i ? 0.33 : 0.05; this.balloon(P, [Math.cos(a) * r, 1.5 + (i % 3) * 0.3 + (i ? 0 : 0.45), Math.sin(a) * r], [0, 0.16, 0], c[(i + (h * 31 | 0)) % 4], 0.24); }
  },

  // Una mesa alta con mantel: champán en su cubo, copas y un racimo de uvas.
  table(P) {
    P.box([-0.3, 0, -0.3, 0.3, 0.05, 0.3], this.black); P.box([-0.05, 0.05, -0.05, 0.05, 0.86, 0.05], this.black);
    P.box([-0.42, 0.86, -0.42, 0.42, 0.92, 0.42], this.white); P.box([-0.43, 0.68, -0.43, 0.43, 0.87, 0.43], this.white, 0, null, 0b1100); P.box([-0.435, 0.68, -0.435, 0.435, 0.71, 0.435], this.gold, 0, null, 0b1100);
    P.box([-0.27, 0.92, -0.27, -0.03, 1.08, -0.03], this.silver); P.box([-0.2, 1, -0.2, -0.1, 1.24, -0.1], this.green); P.box([-0.175, 1.24, -0.175, -0.125, 1.4, -0.125], this.gold);
    for (const [x, z] of [[0.2, -0.22], [0.3, -0.02], [-0.25, 0.22]]) { P.cube([x, 0.93, z], 0.07, this.silver); P.box([x - 0.008, 0.93, z - 0.008, x + 0.008, 1.03, z + 0.008], this.silver); P.box([x - 0.03, 1.03, z - 0.03, x + 0.03, 1.17, z + 0.03], [1, 0.85, 0.45], 1); }
    for (let i = 0; i < 12; i++) P.cube([0.1 + (i % 3) * 0.06, 0.95 + (i / 6 | 0) * 0.05, 0.14 + (i % 6 / 3 | 0) * 0.07], 0.062, this.grape);
  },

  // En el césped, cerca de las casas: globos, mesas y cajas de cohetes.
  yard(D, P, x, y, z) {
    const w = D.g.world, r = D.hash(x, 51, z);
    if (r > 0.016 || w.get(x, y + 1, z) !== B.AIR || w.get(x, y + 2, z) !== B.AIR || !BLOCKS[w.get(x, y, z)].opaque || !D.nearBuilt(x, z, 14)) return;
    for (let c = z - 2; c <= z + 2; c++) for (let a = x - 2; a <= x + 2; a++) if (BLOCKS[w.get(a, y + 1, c)].rail) return;   // (que no lo atraviese un tranvía)
    D.light(P, x, y + 1, z); P.at(x + 0.5, y + 1, z + 0.5);
    if (r < 0.009) return this.bunch(P, D.hash(x, 52, z));
    if (r < 0.012) return this.table(P);
    P.box([-0.35, 0, -0.25, 0.35, 0.35, 0.25], this.red); P.box([-0.36, 0.12, -0.26, 0.36, 0.2, 0.26], this.gold);
    for (let i = 0; i < 6; i++) { const a = -0.23 + (i % 3) * 0.23, b = i < 3 ? -0.11 : 0.11, t = 0.55 + 0.12 * (i % 2); P.box([a - 0.05, 0.35, b - 0.05, a + 0.05, t, b + 0.05], this.colors[i % 4]); P.box([a - 0.025, t, b - 0.025, a + 0.025, t + 0.08, b + 0.025], this.red); }
  },

  // Dentro de los edificios: guirnaldas de papel dorado y plateado con luces, relojes, globos en el techo, bolas de espejos,
  // mesas en los rincones y confeti por el suelo.
  inside(D, P, x, top, z) {
    return D.rooms(P, x, top, z, (y, R) => {
      const h = D.hash(x * 3, y + 50, z * 3);
      for (const d of R.walls) {
        const at = R.at(d), [dx, dz] = DIR_XZ[d], v = (u) => 0.92 - 0.24 * Math.sin(u * Math.PI);
        P.at(x, y, z);
        if (R.ceil) {
          for (let i = 0; i < 6; i++) P.bar(at(i / 6, v(i / 6), 0.06), at((i + 1) / 6, v((i + 1) / 6), 0.06), 0.035, i % 2 ? this.gold : this.silver, 0, 0b110000);
          for (let i = 0; i < 2; i++) { const u = 0.25 + i * 0.5; P.bulb(at(u, v(u) - 0.07, 0.12), this.colors[(i + (dx ? z : x)) & 3], D.hash(x + i, y, z + d), 0.07); }
        }
        if (R.eye && D.hash(x * 4 + d, y + 50, z) < 0.08) this.wreath(P, at(0.5, 0.45, 0), null, [-dx, 0, -dz]);
      }
      P.at(x + 0.5, y, z + 0.5);
      if (R.ceil && !R.walls.length && h < 0.2) {
        if (h < 0.03) {   // (bola de espejos)
          P.bar([0, 0.72, 0], [0, 1, 0], 0.01, this.silver);
          for (const q of [[0.24, 0.13, 0.13], [0.13, 0.24, 0.13], [0.13, 0.13, 0.24], [0.19, 0.19, 0.19]]) P.box([-q[0], 0.5 - q[1], -q[2], q[0], 0.5 + q[1], q[2]], this.silver);
          for (let i = 0; i < 14; i++) { const a = i * 2.4, e = (i / 13 - 0.5) * 2.2, r = Math.cos(e) * 0.27; P.bulb([Math.cos(a) * r, 0.5 + Math.sin(e) * 0.27, Math.sin(a) * r], this.colors[i & 3], (i * 0.37) % 1, 0.045); }
        } else this.balloon(P, [0, 0.72, 0], [0.05, 0.05 - 0.4 * h, 0.03], [this.gold, this.silver, this.black, [0.92, 0.55, 0.5]][(h * 700 | 0) % 4], 0.21);
      }
      if (!R.floor || R.door) return;
      if (R.corner && R.tall && h < 0.35) this.table(P);
      else if (h < 0.4) for (let i = 0; i < 6; i++) { const a = D.hash(x * 7 + i, y, z) - 0.5, c = D.hash(x, y, z * 7 + i) - 0.5; P.box([a * 0.9 - 0.03, 0.004, c * 0.9 - 0.02, a * 0.9 + 0.03, 0.012, c * 0.9 + 0.02], this.colors[i & 3], 0, null, 0b1000); }
    });
  },

  // Gorro de cucurucho, a rayas y con pompón.
  hat(P) {
    for (let i = 0; i < 7; i++) { const r = 0.21 - i * 0.028; P.box([-r, i * 0.08, -r, r, (i + 1) * 0.08, r], i % 2 ? this.gold : [0.15, 0.2, 0.5]); }
    P.cube([0, 0.6, 0], 0.12, this.silver);
  },
  train(P, S, kind, front) { XMAS.train.call(this, P, S, kind, front); },

  // El aire: los fuegos alumbran un momento, con su color.
  air(st) {
    const G = NEWYEAR.glow;
    if (!G || G.k <= 0) return;
    const c = new THREE.Color(...G.c);
    st.light.add(c.clone().multiplyScalar(0.28 * G.k)); st.skyColor.add(c.multiplyScalar(0.07 * G.k));
  },

  // ---------- Los fuegos artificiales ----------
  // Un cohete a la vista, a unas decenas de bloques (big: más grande). Son de cada jugador: no van por la red.
  launch(D, big = 1.6) {
    const g = D.g, R = Math.random, p = g.player.pos, w = g.world, v = g.camera.getWorldDirection(new THREE.Vector3()), d = 38 + R() * 45;
    const a = R() < 0.75 ? Math.atan2(v.z, v.x) + (R() - 0.5) * 1.7 : R() * Math.PI * 2, x = Math.floor(p.x + Math.cos(a) * d), z = Math.floor(p.z + Math.sin(a) * d);
    const y = x >= 0 && z >= 0 && x < w.sx && z < w.sz ? Math.max(w.heightMap[z * w.sx + x], w.rainTop(x, z)) + 1 : w.waterLevel;
    const r = g.fireworkFx(x, y, z, ['sphere', 'willow', 'ring', 'crackle', 'sphere'][R() * 5 | 0], 1 + (R() * 1e6 | 0), Math.max(0, p.y - y) + 30 + R() * 18, big);
    r.done = () => this.light(r.burst === 'willow' ? [1, 0.8, 0.35] : r.c1);
  },
  light(c, k = 1) { this.glow = { c, k }; },

  // El año, escrito en el cielo con chispas que se abren desde el centro, delante del jugador.
  ROWS: ['75557', '26227', '71747', '71717', '55711', '74717', '74757', '71111', '75757', '75717'],
  sign(D, year) {
    const g = D.g, p = g.player.pos, v = g.camera.getWorldDirection(new THREE.Vector3()), l = Math.hypot(v.x, v.z) || 1, f = [v.x / l, v.z / l], S = 3, drag = 1.6, txt = String(year);
    this.light([1, 0.85, 0.45], 1.3); Sound.explosion(60, 4);
    if (!CONFIG.graphics.particles) return;
    const c = [p.x + f[0] * 78, p.y + 40, p.z + f[1] * 78], uv = Particles.tileBit(BLOCKS[B.SNOW].tex[2], 2);
    [...txt].forEach((n, i) => [...this.ROWS[n]].forEach((row, j) => { for (let b = 0; b < 3; b++) if (+row >> (2 - b) & 1) for (let q = 0; q < 4; q++) {
      const u = ((i - (txt.length - 1) / 2) * 4 + b - 1 + (q & 1) * 0.5 - 0.25) * S, h = (2 - j + (q >> 1) * 0.5 - 0.25) * S, k = this.colors[i & 1 ? 1 : 0];
      g.particles.spawn({ x: c[0], y: c[1], z: c[2], vx: -f[1] * u * drag, vy: h * drag, vz: f[0] * u * drag, life: 6 + Math.random() * 1.2, size: 0.8, grav: 0.25, drag, uv, r: k[0], g: k[1], b: k[2], kind: 2 });
    } }));
  },

  // Empieza la fiesta: las doce campanadas y la traca.
  start(year) { const d = new Date(); this.party = { t: 0, n: 0, shot: 0, year: year || d.getFullYear() + (d.getMonth() >= 6 ? 1 : 0) }; },
  tick(D, dt) {
    const g = D.g, R = Math.random, fixed = g.time.mode in FIXED_HOURS, t = fixed ? FIXED_HOURS[g.time.mode] : g.time.t, night = Math.sin(t * Math.PI * 2) < -0.12, y = new Date().getFullYear();
    if (this.glow && (this.glow.k -= dt * 1.4) <= 0) this.glow = null;
    // La medianoche del juego; con la hora fija en la noche, cada cuatro minutos; y la del año de verdad.
    if (this.year !== null && y > this.year) this.start(y);
    else if (!this.party && !fixed && this.last !== null && this.last < 0.75 && t >= 0.75 && t - this.last < 0.05) this.start();
    else if (!this.party && fixed && night) { this.next = (this.next === null ? 25 : this.next) - dt; if (this.next <= 0) { this.next = 240; this.start(); } }
    this.year = y; this.last = t;
    const F = this.party;
    if (F) {
      F.t += dt;
      if (F.n < 12) { if (F.t >= F.n * 1.6) { F.n++; Sound.bell(true, 0.8); g.toast(F.n < 12 ? 'Campanada ' + F.n + ' 🍇' : '¡Feliz ' + F.year + '! 🎆'); if (F.n === 12) { F.t = 100; this.sign(D, F.year); } } return; }
      if ((F.shot -= dt) <= 0) { F.shot = 0.35 + R() * 0.45; this.launch(D, 1.5 + R() * 0.7); }
      if (F.t > 135) { this.party = null; this.wait = 8; }
      return;
    }
    if (!night || (this.wait -= dt) > 0) return;
    this.wait = 3 + R() * 6;
    for (let i = R() < 0.3 ? 2 : 1; i > 0; i--) this.launch(D);
  },
  stop() { this.glow = this.party = this.last = this.next = this.year = null; this.wait = 3; },

  // Confeti que cae a tu alrededor a cielo abierto: poco; tras las campanadas, mucho.
  drift(D, dt) {
    const g = D.g, p = g.player.pos, w = g.world, R = Math.random, F = this.party, gap = F && F.t >= 100 ? 0.02 : 0.3;
    this.conf = Math.min(0.5, (this.conf || 0) + dt);
    for (; this.conf > gap; this.conf -= gap) {
      const x = p.x + (R() - 0.5) * 22, y = p.y + 3 + R() * 7, z = p.z + (R() - 0.5) * 22;
      if (!w.isLit(Math.floor(x), Math.floor(y), Math.floor(z)) || w.get(Math.floor(x), Math.floor(y), Math.floor(z)) !== B.AIR) continue;
      const c = [...this.colors, [0.4, 0.6, 1], [1, 0.35, 0.5]][R() * 7 | 0], l = 0.45 + 0.55 * Math.min(1, g.lightUniforms.uSkyLight.value.g);
      g.particles.spawn({ x, y, z, life: 9 + R() * 4, size: 0.08 + R() * 0.05, uv: Particles.tileBit(BLOCKS[B.SNOW].tex[2]), r: c[0] * l, g: c[1] * l, b: c[2] * l, kind: 5 });
    }
  },
};

DECOR_MODES.nochevieja = {
  name: 'Año Nuevo', icon: '🎆', season: 'invierno', leaves: 1,
  about: 'Fuegos artificiales toda la noche, luces doradas y plateadas, relojes a punto de dar las doce, globos, mesas con uvas y champán, y gorros de fiesta. A medianoche, las doce campanadas, confeti y el año escrito en el cielo. Con nieve de invierno.',
  tile: (D, P, x, z) => NEWYEAR.tile(D, P, x, z), hat: (P) => NEWYEAR.hat(P), train: (P, S, k, f) => NEWYEAR.train(P, S, k, f), air: NEWYEAR.air, drift: (D, dt) => NEWYEAR.drift(D, dt), tick: (D, dt) => NEWYEAR.tick(D, dt), stop: () => NEWYEAR.stop(),
};
