'use strict';

// =====================================================================
//  Modo de decoración Halloween (se apunta en DECOR_MODES, de decor.js): calabazas encendidas junto a las puertas, guirnaldas
//  naranjas y moradas, telarañas, fantasmas en los árboles, lápidas, sombrero de bruja y una bruja que cruza el cielo.
// =====================================================================

const HALLOWEEN = {
  colors: [[1, 0.42, 0.04], [0.62, 0.16, 1]],   // (solo naranja y morado)
  dark: [0.07, 0.06, 0.09], black: [0.09, 0.08, 0.12], orange: [0.92, 0.42, 0.07], rib: [0.78, 0.32, 0.04], fire: [1, 0.78, 0.2], stem: [0.25, 0.36, 0.12],
  white: [0.93, 0.93, 0.96], stone: [0.5, 0.51, 0.54], web: [0.82, 0.82, 0.86], purple: [0.4, 0.14, 0.55],
  eaves: XMAS.eaves,   // (la misma guirnalda, con estos colores)

  *tile(D, P, cx, cz) {
    const w = D.g.world, x1 = Math.min(w.sx, cx + DECOR_CFG.tile), z1 = Math.min(w.sz, cz + DECOR_CFG.tile);
    for (let z = cz; z < z1; z++, yield) for (let x = cx; x < x1; x++) {
      const y = D.top(x, z);
      if (y < 1) continue;
      const kind = D.kinds[w.get(x, y, z)];
      if (kind === DK.BUILT) { this.eaves(D, P, x, y, z); this.cobweb(D, P, x, y, z); this.roof(D, P, x, y, z); if (this.inside(D, P, x, y, z)) yield; }
      else if (kind === DK.EVERGREEN || kind === DK.LEAF) this.ghost(D, P, x, y, z, kind);
      else if (kind === DK.GROUND) this.yard(D, P, x, y, z);
      for (let q = y; q > 0; q--) if (D.kinds[w.get(x, q, z)] === DK.DOOR) this.door(D, P, x, q, z);
    }
  },

  // Una calabaza con cara, de lado 2s, apoyada en el origen y mirando hacia f (0 a 3, DIR_XZ).
  pumpkin(P, s, f, phase) {
    const m = P.facing(f), b = (q, c, lit = 0) => P.box(q.map((v) => v * s), c, lit, m);
    b([-0.92, 0.06, -0.92, 0.92, 1.45, 0.92], this.orange);
    for (const k of [-0.62, 0, 0.62]) { b([k - 0.2, 0, -1, k + 0.2, 1.52, 1], this.rib); b([-1, 0, k - 0.2, 1, 1.52, k + 0.2], this.rib); }
    b([-0.13, 1.5, -0.13, 0.13, 1.95, 0.13], this.stem);
    const k = 1 + Math.min(0.99, Math.max(0.01, phase));   // (la vela, temblando)
    for (const q of [-1, 1]) { b([q * 0.45 - 0.2, 0.85, 0.99, q * 0.45 + 0.2, 1.05, 1.03], this.fire, k); b([q * 0.45 - 0.1, 1.05, 0.99, q * 0.45 + 0.1, 1.22, 1.03], this.fire, k); }
    b([-0.62, 0.38, 0.99, 0.62, 0.56, 1.03], this.fire, k);
    for (const q of [-0.5, 0, 0.5]) b([q - 0.12, 0.26, 0.99, q + 0.12, 0.38, 1.03], this.fire, k);
    const [fx, fz] = DIR_XZ[f];
    P.gp.push(P.o[0] + fx * s * 1.15, P.o[1] + s * 0.75, P.o[2] + fz * s * 1.15); P.gc.push(1, 0.5, 0.1, k);
  },

  // Puertas de la calle: una calabaza a cada lado, donde quepa, y un murciélago en la hoja.
  door(D, P, x, y, z) {
    const w = D.g.world, s = D.doorSpot(x, y, z);
    if (!s) return;
    const { f, dx, dz, off } = s;
    D.light(P, x + dx, y, z + dz); P.at(x + 0.5 + dx * off, y + 0.45, z + 0.5 + dz * off);
    this.bat(P, P.facing(f), 0.42, 0.04);
    for (const k of [-1, 1]) {
      const X = x + dx + dz * k, Z = z + dz + dx * k;
      if (w.get(X, y - 1, Z) !== B.AIR || !BLOCKS[w.get(X, y - 2, Z)].opaque) continue;
      D.light(P, X, y - 1, Z); P.at(X + 0.5, y - 1, Z + 0.5);
      const big = 0.32 + 0.07 * D.hash(X, 21, Z);
      this.pumpkin(P, big, f, D.hash(X, 22, Z)); P.at(X + 0.5, y - 1 + big * 1.52, Z + 0.5); this.pumpkin(P, big * 0.6, f, D.hash(X, 20, Z));   // (y otra encima)
    }
  },

  // Un murciélago de frente, con las alas abiertas. m: hacia dónde mira; s: media envergadura; o: a qué distancia.
  bat(P, m, s, o = 0, lit = 0, c = this.black) {
    const b = (u0, v0, u1, v1) => P.box([u0 * s, v0 * s, o, u1 * s, v1 * s, o + 0.05 * Math.max(1, s)], c, lit, m);
    b(-0.16, -0.3, 0.16, 0.25); b(-0.16, 0.25, -0.06, 0.4); b(0.06, 0.25, 0.16, 0.4);
    for (const k of [-1, 1]) for (const [u, v, h] of [[0.16, 0.02, 0.24], [0.44, 0.1, 0.2], [0.72, 0.2, 0.14]]) b(Math.min(k * u, k * (u + 0.28)), v - h, Math.max(k * u, k * (u + 0.28)), v + h * 0.6);
  },

  // Telarañas en algunas esquinas, bajo el borde del tejado.
  cobweb(D, P, x, y, z) {
    for (let d = 0; d < 4; d++) {
      if (D.hash(x * 4 + d, 23, z) > 0.14 || !D.edge(x, z, d, y) || !D.profile(x, y, z, d)) continue;
      const [dx, dz] = DIR_XZ[d], R = [];
      D.light(P, x + dx, y, z + dz); P.at(x, y, z);
      const at = (u, v) => [dx ? (dx > 0 ? 1.05 : -0.05) : u, v, dz ? (dz > 0 ? 1.05 : -0.05) : u];
      const h = D.profile(x, y, z, d)(0.05);
      for (let i = 0; i <= 3; i++) { const a = i / 3 * Math.PI / 2; R.push([Math.cos(a), Math.sin(a)]); P.bar(at(0.03, h), at(0.03 + 0.75 * R[i][0], h - 0.75 * R[i][1]), 0.008, this.web, 0, 0b110000); }
      if (D.hash(x * 4 + d, 31, z) < 0.6) {   // (su araña, colgada de un hilo)
        const l = 0.7 + 0.9 * D.hash(x, 32, z), c = at(0.5, h - l); P.bar(at(0.5, h), c, 0.008, this.web, 0, 0b110000); P.at(x + c[0] + dx * 0.15, y + c[1], z + c[2] + dz * 0.15); this.spider(P, P.facing(d), 0.32, true); P.at(x, y, z);
      }
      for (const r of [0.25, 0.45, 0.65]) for (let i = 0; i < 3; i++) P.bar(at(0.03 + r * R[i][0], h - r * R[i][1]), at(0.03 + r * R[i + 1][0], h - r * R[i + 1][1]), 0.007, this.web, 0, 0b110000);
    }
  },

  // Dentro de los edificios: luces donde la pared llega al techo, telarañas en los rincones, arañas, murciélagos y fantasmas
  // colgados, murciélagos y ojos en las paredes, calabazas por el suelo y, en algún rincón, un monstruo.
  inside(D, P, x, top, z) {
    return D.rooms(P, x, top, z, (y, R) => {
      const h = D.hash(x * 3, y, z * 3), h2 = D.hash(x, y * 5, z), into = R.walls.length ? (R.walls[0] + 2) % 4 : h2 * 4 | 0;
      for (const d of R.walls) {
        const at = R.at(d), [dx, dz] = DIR_XZ[d], r = D.hash(x * 4 + d, y, z), m = P.facing((d + 2) % 4);
        P.at(x, y, z);
        if (R.ceil) {
          const v = (u) => 0.92 - 0.16 * Math.sin(u * Math.PI);
          for (let i = 0; i < 3; i++) { const u = (i + 0.5) / 3, n = (dx ? z : x) * 3 + i; P.bar(at(i / 3, v(i / 3)), at((i + 1) / 3, v((i + 1) / 3)), 0.012, this.dark, 0, 0b110000); P.bulb(at(u, v(u) - 0.06, 0.07), this.colors[((n % 2) + 2) % 2], (((n * 0.37) % 1) + 1) % 1, 0.09); }
          for (const [e, u0, k] of [[(d + 1) % 4], [(d + 3) % 4]].map(([e]) => { const s = DIR_XZ[e][0] + DIR_XZ[e][1]; return [e, s > 0 ? 0.97 : 0.03, -s]; })) if (R.walls.includes(e) && h2 < 0.75) {   // (telaraña en el rincón)
            const A = [0, 1, 2, 3].map((i) => i / 3 * Math.PI / 2), q = (a, l) => at(u0 + k * l * Math.cos(a), 0.97 - l * Math.sin(a), 0.03 + l * 0.12);
            for (const a of A) P.bar(q(a, 0), q(a, 0.8), 0.008, this.web, 0, 0b110000);
            for (const l of [0.25, 0.48, 0.7]) for (let i = 0; i < 3; i++) P.bar(q(A[i], l), q(A[i + 1], l), 0.007, this.web, 0, 0b110000);
          }
        }
        if (R.eye && r < 0.16) { P.at(x + 0.5 + dx * 0.5, y + 0.5, z + 0.5 + dz * 0.5); this.bat(P, m, 0.3 + r, 0.02); }
        else if (R.eye && r < 0.24) { P.at(x + 0.5 + dx * 0.5, y + 0.45, z + 0.5 + dz * 0.5); P.box([-0.26, -0.13, 0.005, 0.26, 0.15, 0.02], this.black, 0, m); for (const k of [-1, 1]) { P.box([k * 0.12 - 0.07, -0.06, 0.02, k * 0.12 + 0.07, 0.07, 0.035], this.fire, 1.4 + r, m); P.box([k * 0.12 - 0.02, -0.06, 0.035, k * 0.12 + 0.02, 0.07, 0.045], this.black, 0, m); } }   // (unos ojos)
        else if (r > 0.96) { P.at(x + 0.5 + dx * 0.42, y + 0.5, z + 0.5 + dz * 0.42); this.spider(P, m, 0.24, true); }
      }
      if (R.ceil && !R.walls.length && h < 0.13) {
        P.at(x + 0.5, y, z + 0.5);
        const l = 0.25 + 3 * h, m = P.facing(h2 * 4 | 0);
        P.bar([0, 1 - l, 0], [0, 1, 0], 0.008, this.web);
        P.at(x + 0.5, y + 1 - l, z + 0.5);
        if (h < 0.05) this.spider(P, m, 0.26, true); else if (h < 0.1) this.bat(P, m, 0.34);
        else { P.box([-0.12, -0.24, -0.12, 0.12, 0, 0.12], this.white, 0, m); P.box([-0.17, -0.52, -0.15, 0.17, -0.24, 0.15], this.white, 0, m); for (const k of [-1, 1]) P.box([k * 0.055 - 0.025, -0.16, 0.115, k * 0.055 + 0.025, -0.08, 0.13], this.black, 0, m); }
      }
      if (!R.floor || R.door) return;
      P.at(x + 0.5, y, z + 0.5);
      if (R.corner && R.tall && h < 0.25) this.monsters[h2 * this.monsters.length | 0].call(this, P, P.facing(into), into);
      else if (R.walls.length ? h < 0.45 : h < 0.02) this.pumpkin(P, 0.17 + 0.2 * h2, into, (h * 7) % 1);
      else if (h > 0.985) this.spider(P, P.facing(h2 * 4 | 0), 0.3, false);
    });
  },

  // Una araña de cuerpo s, con las patas dobladas. hang: colgada (el origen, su lomo) o en el suelo (el origen, entre las patas).
  spider(P, m, s, hang) {
    const y = hang ? -0.4 : 0.75, at = (a, b, c) => [0, 1, 2].map((e) => (m.x[e] * a + m.y[e] * (b + y) + m.z[e] * c) * s), b = (q, c, lit = 0) => P.box(q.map((v, i) => (v + (i % 3 === 1 ? y : 0)) * s), c, lit, m);
    b([-0.42, -0.3, -0.95, 0.42, 0.42, -0.1], this.black); b([-0.27, -0.22, -0.1, 0.27, 0.24, 0.42], [0.15, 0.13, 0.19]); b([-0.14, 0.42, -0.7, 0.14, 0.45, -0.3], this.orange);
    for (const k of [-1, 1]) {
      for (const [u, v] of [[0.08, 0.08], [0.19, 0.14]]) b([k * u - 0.04, v - 0.04, 0.42, k * u + 0.04, v + 0.04, 0.45], [1, 0.25, 0.1], 1);
      for (let i = 0; i < 4; i++) { const z = 0.3 - i * 0.16, o = 0.75 - i * 0.5; P.bar(at(k * 0.25, 0, z), at(k * 0.85, 0.5, z + o * 0.5), 0.05 * s, this.black); P.bar(at(k * 0.85, 0.5, z + o * 0.5), at(k * 1.3, -0.75, z + o), 0.04 * s, this.black); }
    }
  },

  // Calabazas en los tejados y muros, de cuando en cuando.
  roof(D, P, x, y, z) {
    const w = D.g.world;
    if (D.hash(x, 33, z) > 0.035 || !BLOCKS[w.get(x, y, z)].opaque || w.get(x, y + 1, z) !== B.AIR) return;
    D.light(P, x, y + 1, z); P.at(x + 0.5, y + 1, z + 0.5);
    this.pumpkin(P, 0.28 + 0.14 * D.hash(x, 34, z), D.hash(x, 35, z) * 4 | 0, D.hash(x, 36, z));
  },

  // Fantasmas de sábana colgados de las hojas más bajas de los árboles que hay junto a las casas.
  ghost(D, P, x, y, z, leaf) {
    const w = D.g.world;
    if (D.hash(x, 24, z) > 0.09 || !D.nearBuilt(x, z, DECOR_CFG.village)) return;
    let b = y;
    while (b > 1 && D.kinds[w.get(x, b - 1, z)] === leaf) b--;
    for (let q = 1; q <= 3; q++) if (w.get(x, b - q, z) !== B.AIR) return;
    D.light(P, x, b - 1, z); P.at(x + 0.5, b, z + 0.5);
    const m = P.facing(D.hash(x, 25, z) * 4 | 0), g = (q, c, lit = 0) => P.box(q, c, lit, m);
    P.bar([0, -0.45, 0], [0, 0, 0], 0.012, this.dark);
    g([-0.17, -0.82, -0.17, 0.17, -0.45, 0.17], this.white); g([-0.24, -1.2, -0.2, 0.24, -0.82, 0.2], this.white);
    for (let i = 0; i < 4; i++) g([-0.24 + i * 0.12, -1.32 - 0.16 * ((i + (x & 1)) % 2), -0.18, -0.13 + i * 0.12, -1.2, 0.18], this.white);
    for (const k of [-1, 1]) g([k * 0.08 - 0.035, -0.68, 0.165, k * 0.08 + 0.035, -0.58, 0.18], this.black);
    g([-0.03, -0.78, 0.165, 0.03, -0.72, 0.18], this.black);
  },

  // En el césped, cerca de las casas: calabazas, lápidas (de alguna sale una mano), arañas grandes y monstruos.
  yard(D, P, x, y, z) {
    const w = D.g.world, r = D.hash(x, 26, z);
    if (r > 0.034 || w.get(x, y + 1, z) !== B.AIR || w.get(x, y + 2, z) !== B.AIR || !BLOCKS[w.get(x, y, z)].opaque || !D.nearBuilt(x, z, 16)) return;
    D.light(P, x, y + 1, z); P.at(x + 0.5, y + 1, z + 0.5);
    const f = D.hash(x, 27, z) * 4 | 0;
    if (r < 0.018) { this.pumpkin(P, 0.2 + 0.26 * D.hash(x, 28, z), f, D.hash(x, 29, z)); return; }
    const m = P.facing(f);
    if (r < 0.022) { this.spider(P, m, 0.45 + 0.2 * D.hash(x, 37, z), false); return; }
    if (r < 0.027) { this.monsters[D.hash(x, 38, z) * this.monsters.length | 0].call(this, P, m, f); return; }
    if (D.hash(x, 39, z) < 0.5) {   // (la mano, verde, delante de la lápida)
      const g = (q) => P.box(q, [0.42, 0.55, 0.32], 0, m);
      g([-0.06, 0, 0.24, 0.06, 0.32, 0.34]); g([-0.12, 0.32, 0.23, 0.12, 0.44, 0.35]); for (let i = 0; i < 4; i++) g([-0.12 + i * 0.065, 0.44, 0.26, -0.075 + i * 0.065, 0.56 + (i % 2) * 0.05, 0.32]); g([0.12, 0.34, 0.26, 0.2, 0.4, 0.32]);
    }
    const t = (D.hash(x, 30, z) - 0.5) * 0.3, C = Math.cos(t), S = Math.sin(t), g = (q, c) => P.box(q, c, 0, lean);
    const lean = { x: m.x.map((v, i) => v * C + (i === 1 ? S : 0)), y: m.x.map((v, i) => -v * S + (i === 1 ? C : 0)), z: m.z, c: [0, -0.06, 0] };
    g([-0.3, 0, -0.08, 0.3, 0.7, 0.08], this.stone); g([-0.22, 0.7, -0.08, 0.22, 0.82, 0.08], this.stone);
    g([-0.035, 0.32, 0.08, 0.035, 0.7, 0.1], this.black); g([-0.13, 0.52, 0.08, 0.13, 0.59, 0.1], this.black);
    P.box([-0.36, 0, 0.12, 0.36, 0.09, 0.45], [0.3, 0.21, 0.14], 0, m);
  },

  // Monstruos, quietos en el césped: espantapájaros con cabeza de calabaza, esqueleto, momia y un bicho peludo de un solo ojo.
  monsters: [
    function (P, m, f) {
      const g = (q, c) => P.box(q, c, 0, m), cloth = [0.36, 0.2, 0.42], straw = [0.8, 0.62, 0.26], [X, Y, Z] = P.o;
      g([-0.05, 0, -0.05, 0.05, 1.3, 0.05], [0.36, 0.23, 0.13]); g([-0.75, 1, -0.05, 0.75, 1.1, 0.05], [0.36, 0.23, 0.13]);
      g([-0.24, 0.55, -0.13, 0.24, 1.2, 0.13], cloth); for (const k of [-1, 1]) { g([Math.min(k * 0.24, k * 0.64), 0.95, -0.1, Math.max(k * 0.24, k * 0.64), 1.16, 0.1], cloth); g([k * 0.72 - 0.08, 0.92, -0.07, k * 0.72 + 0.08, 1.18, 0.07], straw); }
      g([-0.2, 0.42, -0.1, 0.2, 0.55, 0.1], straw); g([-0.12, 0.75, 0.13, 0.02, 0.9, 0.14], this.orange);
      P.at(X, Y + 1.25, Z); this.pumpkin(P, 0.27, f, 0.6); P.at(X, Y, Z);
    },
    function (P, m) {
      const c = [0.86, 0.85, 0.78], g = (q, k = c, lit = 0) => P.box(q, k, lit, m);
      for (const k of [-1, 1]) { g([k * 0.12 - 0.045, 0, -0.045, k * 0.12 + 0.045, 0.72, 0.045]); g([k * 0.12 - 0.05, 0, -0.05, k * 0.12 + 0.05, 0.07, 0.16]); g([k * 0.3 - 0.04, 0.95, -0.04, k * 0.3 + 0.04, 1.32, 0.04]); g([k * 0.3 - 0.035, 0.95, 0, k * 0.3 + 0.035, 1.02, 0.42]); }
      g([-0.18, 0.7, -0.07, 0.18, 0.8, 0.07]); g([-0.04, 0.8, -0.04, 0.04, 1.4, 0.04]); for (let i = 0; i < 4; i++) g([-0.2 + i * 0.01, 0.94 + i * 0.11, -0.09, 0.2 - i * 0.01, 1 + i * 0.11, 0.09]); g([-0.32, 1.32, -0.05, 0.32, 1.39, 0.05]);
      g([-0.19, 1.45, -0.19, 0.19, 1.83, 0.19]); g([-0.12, 1.39, -0.1, 0.12, 1.46, 0.18]);
      for (const k of [-1, 1]) { g([k * 0.09 - 0.05, 1.6, 0.185, k * 0.09 + 0.05, 1.7, 0.2], this.black); g([k * 0.09 - 0.018, 1.63, 0.195, k * 0.09 + 0.018, 1.67, 0.21], this.colors[0], 1); } g([-0.025, 1.52, 0.185, 0.025, 1.57, 0.2], this.black);
    },
    function (P, m) {
      const a = [0.82, 0.77, 0.63], b = [0.63, 0.57, 0.44], g = (q, k, lit = 0) => P.box(q, k, lit, m);
      const wrap = (x0, x1, y0, y1, z0, z1, n) => { for (let i = 0; i < n; i++) { const e = i % 2 * 0.02, h = (y1 - y0) / n; g([x0 - e, y0 + i * h, z0 - e, x1 + e, y0 + (i + 1) * h, z1 + e], i % 2 ? a : b); } };
      for (const k of [-1, 1]) { wrap(k * 0.13 - 0.1, k * 0.13 + 0.1, 0, 0.7, -0.1, 0.1, 6); wrap(k * 0.33 - 0.07, k * 0.33 + 0.07, 1.08, 1.24, 0, 0.62, 2); g([k * 0.33 - 0.03, 0.8, 0.5, k * 0.33 + 0.03, 1.08, 0.54], a); }
      wrap(-0.25, 0.25, 0.7, 1.32, -0.14, 0.14, 5); wrap(-0.2, 0.2, 1.34, 1.76, -0.2, 0.2, 5); g([-0.17, 1.52, 0.2, 0.17, 1.62, 0.225], this.black);
      for (const k of [-1, 1]) g([k * 0.08 - 0.03, 1.545, 0.22, k * 0.08 + 0.03, 1.6, 0.235], [0.75, 0.3, 1], 1);
    },
    function (P, m) {
      const c = [0.38, 0.18, 0.52], d = [0.28, 0.12, 0.4], g = (q, k, lit = 0) => P.box(q, k, lit, m);
      g([-0.5, 0.15, -0.4, 0.5, 1.05, 0.4], c); g([-0.4, 1.05, -0.32, 0.4, 1.3, 0.32], c); for (let i = 0; i < 6; i++) g([-0.52 + i * 0.18, 0.02 + (i % 2) * 0.07, -0.42, -0.39 + i * 0.18, 0.4, 0.42], d);
      for (const k of [-1, 1]) { g([k * 0.3 - 0.13, 0, -0.1, k * 0.3 + 0.13, 0.15, 0.5], this.orange); g([k * 0.3 - 0.07, 1.3, -0.07, k * 0.3 + 0.07, 1.45, 0.07], this.white); g([k * 0.36 - 0.045, 1.45, -0.045, k * 0.36 + 0.045, 1.62, 0.045], this.white); g([k * 0.58 - 0.09, 0.35, -0.12, k * 0.58 + 0.09, 0.85, 0.14], d); }
      g([-0.2, 0.75, 0.4, 0.2, 1.12, 0.44], this.white); g([-0.09, 0.84, 0.44, 0.09, 1.03, 0.46], this.orange, 1); g([-0.04, 0.86, 0.46, 0.04, 1.01, 0.47], this.black);
      g([-0.33, 0.42, 0.4, 0.33, 0.62, 0.42], this.black); for (let i = 0; i < 4; i++) g([-0.28 + i * 0.16, i % 2 ? 0.42 : 0.52, 0.42, -0.2 + i * 0.16, i % 2 ? 0.52 : 0.62, 0.44], this.white);
    },
  ],

  // Murciélagos que revolotean alrededor del jugador (solo a cielo abierto), con dos posturas de alas que se turnan.
  flock: 14,
  tick(D, dt) {
    const g = D.g, w = g.world, p = g.player.pos;
    if (!this.bats) {
      const c = [0.27, 0.18, 0.35], pose = (h) => {
        const P = new DecorPad();
        P.box([-0.09, -0.08, -0.16, 0.09, 0.09, 0.14], c, 1); P.box([-0.08, -0.03, -0.3, 0.08, 0.12, -0.14], c, 1);
        for (const k of [-1, 1]) { P.box([k * 0.055 - 0.025, 0.12, -0.24, k * 0.055 + 0.025, 0.2, -0.2], c, 1); P.cube([k * 0.045, 0.06, -0.305], 0.03, this.colors[0], 1); for (const z of [-0.1, 0, 0.1]) { P.bar([k * 0.08, 0.02, z], [k * 0.36, h, z * 0.9], 0.035, c, 1); if (z < 0.1) P.bar([k * 0.36, h, z * 0.9], [k * 0.66, h * 0.35, z + 0.08], 0.03, c, 1); } }
        return P.mesh(D);
      };
      const up = pose(0.24), down = pose(-0.2);
      this.bats = Array.from({ length: this.flock }, (_, i) => { const o = new THREE.Group(), r = (n) => D.hash(i, n, 7); o.add(up.clone(), down.clone()); g.scene.add(o); return { o, a: r(1) * 6.28, r: 5 + 13 * r(2), h: 3 + 7 * r(3), s: (r(4) < 0.5 ? -1 : 1) * (0.35 + 0.4 * r(5)), f: 7 + 5 * r(6), t: r(8) * 9 }; });
      this.nest = [p.x, p.y, p.z];
    }
    const N = this.nest, far = Math.hypot(p.x - N[0], p.z - N[2]) > 60;
    [p.x, p.y, p.z].forEach((v, i) => { N[i] += (v - N[i]) * (far ? 1 : Math.min(1, dt * 0.8)); });   // (te siguen, con retraso)
    for (const b of this.bats) {
      b.t += dt; b.a += b.s * dt;
      const r = b.r + Math.sin(b.t * 0.9) * 2, x = N[0] + Math.cos(b.a) * r, y = N[1] + b.h + Math.sin(b.t * 1.7) * 1.3, z = N[2] + Math.sin(b.a) * r, X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
      b.o.position.set(x, y, z); b.o.rotation.set(0, Math.atan2(Math.sin(b.a) * b.s, -Math.cos(b.a) * b.s), b.s * 0.2);
      b.o.visible = w.inBounds(X, Y, Z) ? w.get(X, Y, Z) === B.AIR && w.isLit(X, Y, Z) : Y > 0;
      const u = Math.sin(b.t * b.f * 2) > 0; b.o.children[0].visible = u; b.o.children[1].visible = !u;
    }
  },
  stop(D) { if (!this.bats) return; for (const b of this.bats) D.g.scene.remove(b.o); for (const q of this.bats[0].o.children) D.free(q); this.bats = null; },

  // Sombrero de bruja, con la punta caída.
  hat(P) {
    P.box([-0.42, -0.03, -0.42, 0.42, 0.03, 0.42], this.black); P.box([-0.24, 0.03, -0.24, 0.24, 0.2, 0.24], this.black);
    P.box([-0.25, 0.04, -0.25, 0.25, 0.11, 0.25], this.purple); P.box([-0.07, 0.03, -0.27, 0.07, 0.13, -0.24], this.orange);
    P.box([-0.17, 0.2, -0.16, 0.17, 0.37, 0.18], this.black); P.box([-0.09, 0.37, -0.06, 0.12, 0.52, 0.17], this.black); P.box([-0.02, 0.5, 0.06, 0.12, 0.6, 0.26], this.black);
  },

  // Trenes: bombillas naranjas y moradas bajo el techo de los coches y una calabaza en el morro.
  train(P, S, kind, front) {
    if (/^(tranvia|automotor|coche|cerrado)$/.test(kind)) XMAS.train.call(this, P, { ...S, force: 0 }, kind, front);
    if (!S.force) return;
    const y = kind === 'vapor' ? 1.7 : 1.25;
    for (const k of S.both ? [1, -1] : [1]) { P.at(0, y, k * (front(y) + 0.2)); this.pumpkin(P, 0.3, DIR_XZ.findIndex(([a, b]) => !a && b === k), 0.4); }
    P.at(0, 0, 0);
  },

  // De noche, una bruja en su escoba (hacia -z) y su bandada de murciélagos.
  sky: { every: 120, first: 20, time: 30, sound: 'bats', beat: 0.9, scale: 3, build: (P) => HALLOWEEN.witch(P) },
  witch(P) {
    const b = (q, c) => P.box(q, c, 1), skin = [0.42, 0.6, 0.3], robe = [0.24, 0.1, 0.34], wood = [0.45, 0.28, 0.14], hat = [0.36, 0.2, 0.48];   // (más claros que el cielo, para que se vean)
    P.bar([0, 0, -2.4], [0, 0, 2], 0.07, wood, 1); b([-0.24, -0.24, 2, 0.24, 0.24, 2.4], wood); b([-0.36, -0.36, 2.4, 0.36, 0.36, 3.5], [0.7, 0.5, 0.2]);
    b([-0.34, 0.05, -0.1, 0.34, 0.6, 0.8], robe); b([-0.28, 0.6, -0.2, 0.28, 1.35, 0.4], robe); b([-0.32, 0.5, 0.4, 0.32, 1.2, 1.5], this.purple);
    for (const k of [-1, 1]) { P.bar([k * 0.3, 1.15, 0], [k * 0.08, 0.1, -1], 0.09, robe, 1); P.bar([k * 0.25, 0.2, 0.4], [k * 0.28, -0.7, 0.9], 0.1, hat, 1); }
    b([-0.22, 1.35, -0.3, 0.22, 1.8, 0.2], skin); b([-0.05, 1.5, -0.5, 0.05, 1.6, -0.3], skin); b([-0.27, 1.2, 0.1, 0.27, 1.8, 0.35], [0.75, 0.35, 0.1]);
    b([-0.55, 1.8, -0.55, 0.55, 1.88, 0.55], hat); b([-0.27, 1.88, -0.27, 0.27, 2.2, 0.27], hat); b([-0.17, 2.2, -0.1, 0.17, 2.6, 0.3], hat); b([-0.08, 2.6, 0.1, 0.08, 2.85, 0.5], hat);
    P.bulb([0, 0, -2.5], this.fire, 0.3, 0.25);
    for (let i = 0; i < 14; i++) { P.at(Math.sin(i * 2.4) * (3 + i * 0.35), Math.cos(i * 1.9) * 3 + 0.5, 3 + i * 1.1); this.bat(P, P.facing(i % 2 ? 1 : 3), 0.9 + 0.4 * ((i * 0.37) % 1), 0, 1, hat); }
    P.at(0, 0, 0);
  },

  // El aire: de noche, el cielo morado y algo de neblina; de día, el de siempre.
  air(st) {
    const k = Math.max(0, Math.min(1, 1.3 - st.daylight * 1.5));
    st.skyColor.lerp(HALLOWEEN.night, k * 0.65); st.light.lerp(HALLOWEEN.glow.clone().multiplyScalar(st.daylight), k * 0.6);
    if (k > 0) st.fogFar = 130 / k;
  },
  night: new THREE.Color(0.17, 0.07, 0.22), glow: new THREE.Color(0.95, 0.74, 1),
};

DECOR_MODES.halloween = {
  name: 'Halloween', icon: '🎃', season: 'otono',
  about: 'Calabazas encendidas por todas partes, luces naranjas y moradas, murciélagos que revolotean, arañas, monstruos, fantasmas, lápidas, sombreros de bruja y, de noche, una bruja que cruza el cielo morado. Siempre en otoño.',
  tile: (D, P, x, z) => HALLOWEEN.tile(D, P, x, z), hat: (P) => HALLOWEEN.hat(P), train: (P, S, k, f) => HALLOWEEN.train(P, S, k, f), sky: HALLOWEEN.sky, air: HALLOWEEN.air, tick: (D, dt) => HALLOWEEN.tick(D, dt), stop: (D) => HALLOWEEN.stop(D),
};
