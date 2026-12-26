'use strict';

// =====================================================================
//  Modo Bajo el mar (se apunta en DECOR_MODES, de decor.js): el mundo, hundido. Agua azul con rayos de sol, algas que se
//  mecen, corales en los tejados, bancos de peces, medusas, burbujas, una ballena que pasa por encima y un submarino que se
//  conduce (sleigh.js, con lo que cambia en SUBMARINE).
// =====================================================================

const MAR = {
  weed: [[0.1, 0.42, 0.2], [0.2, 0.5, 0.16], [0.08, 0.34, 0.28], [0.42, 0.42, 0.12]],
  coral: [[1, 0.36, 0.38], [1, 0.55, 0.2], [0.95, 0.35, 0.75], [0.62, 0.4, 0.95], [1, 0.82, 0.3]],
  colors: [[0.3, 1, 0.9], [0.4, 0.7, 1], [1, 0.5, 0.75]], dark: [0.08, 0.2, 0.22],
  brass: [0.86, 0.62, 0.24], steel: [0.35, 0.42, 0.46], wood: [0.46, 0.29, 0.15], sand: [0.9, 0.8, 0.58], pearl: [0.95, 0.95, 1], black: [0.05, 0.06, 0.09], glow: [0.35, 1, 0.9],
  deep: new THREE.Color(0.03, 0.3, 0.46), light: new THREE.Color(0.78, 0.9, 1),

  *tile(D, P, cx, cz) {
    const w = D.g.world, x1 = Math.min(w.sx, cx + DECOR_CFG.tile), z1 = Math.min(w.sz, cz + DECOR_CFG.tile);
    for (let z = cz; z < z1; z++, yield) for (let x = cx; x < x1; x++) {
      const y = D.top(x, z);
      if (y < 1) continue;
      const kind = D.kinds[w.get(x, y, z)];
      if (kind === DK.BUILT) { this.roof(D, P, x, y, z); if (this.inside(D, P, x, y, z)) yield; }
      else if (kind === DK.EVERGREEN || kind === DK.LEAF) this.tree(D, P, x, y, z);
      else if (kind === DK.GROUND) this.bed(D, P, x, y, z);
      for (let q = y; q > 0; q--) if (D.kinds[w.get(x, q, z)] === DK.DOOR) this.helmDoor(D, P, x, q, z);
    }
  },

  // ---------- Algas ----------
  // Una cinta que sube desde p, de alto len, y se mece (más, cuanto más arriba): tallo y hojas a los lados.
  kelp(P, p, len, r, wide = 0.05) {
    const c = this.weed[(r * 40 | 0) % 4], c2 = c.map((v) => v * 1.35), a = r * 50, N = Math.max(2, Math.ceil(len * 1.5));
    const at = (i) => { const k = i / N; return [p[0] + Math.sin(k * 3 + a) * 0.12 * k * Math.min(3, len), p[1] + k * len, p[2] + Math.cos(k * 2.6 + a) * 0.12 * k * Math.min(3, len)]; };
    P.sway = 0.07; P.swayY = P.o[1] + p[1];
    for (let i = 0; i < N; i++) {
      const s = at(i), e = at(i + 1); P.bar(s, e, wide * (1 - 0.6 * i / N), c, 0, 0b110000);
      if (len > 1.2 && i) { const b = a + i * 2.4, l = 0.32 * (1 - 0.4 * i / N); P.bar(s, [s[0] + Math.cos(b) * l, s[1] + 0.26, s[2] + Math.sin(b) * l], wide * 0.8, c2, 0, 0b010000); }
    }
    P.sway = 0;
  },
  // Algas que cuelgan de p hacia abajo (len), hacia fuera de una pared; las puntas se mecen.
  hang(P, p, len, r) {
    const c = this.weed[(r * 40 | 0) % 4], N = Math.max(2, Math.ceil(len * 2)), at = (i) => [p[0] + Math.sin(i * 0.9 + r * 30) * 0.06, p[1] - i / N * len, p[2] + Math.cos(i * 0.9 + r * 30) * 0.06];
    P.sway = 0.06; P.swayY = P.o[1] + p[1];
    for (let i = 0; i < N; i++) P.bar(at(i), at(i + 1), 0.05 - 0.03 * i / N, c, 0, 0b110000);
    P.sway = 0;
  },
  // Celdas libres por encima de (x, y, z), hasta max.
  room(D, x, y, z, max) { const w = D.g.world; let n = 0; while (n < max && (w.get(x, y + 1 + n, z) === B.AIR || BLOCKS[w.get(x, y + 1 + n, z)].plant)) n++; return n; },

  // ---------- Corales, estrellas y conchas (en p, sobre el suelo) ----------
  branch(P, p, r, s = 1) {
    const c = this.coral[(r * 50 | 0) % 5], n = 4 + (r * 90 | 0) % 3;
    P.bar(p, [p[0], p[1] + 0.3 * s, p[2]], 0.07 * s, c);
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + r * 20, h = (0.5 + 0.45 * ((i * 0.37 + r * 7) % 1)) * s, e = [p[0] + Math.cos(a) * 0.3 * s, p[1] + h, p[2] + Math.sin(a) * 0.3 * s];
      P.bar([p[0], p[1] + 0.15 * s, p[2]], e, 0.05 * s, c); P.bar(e, [e[0] + Math.cos(a) * 0.05 * s, e[1] + 0.25 * s, e[2] + Math.sin(a) * 0.05 * s], 0.04 * s, c.map((v) => Math.min(1, v * 1.25)));
    }
  },
  brain(P, p, r, s = 1) {
    const c = this.coral[(r * 50 | 0) % 5], b = (h, y0, y1, k) => P.box([p[0] - h * s, p[1] + y0 * s, p[2] - h * s, p[0] + h * s, p[1] + y1 * s, p[2] + h * s], c.map((v) => v * k));
    b(0.34, 0, 0.26, 0.8); b(0.26, 0.26, 0.4, 0.95); b(0.14, 0.4, 0.47, 1.1);
  },
  anemone(P, p, r, s = 1) {
    const c = this.coral[(r * 50 | 0) % 5];
    P.box([p[0] - 0.13 * s, p[1], p[2] - 0.13 * s, p[0] + 0.13 * s, p[1] + 0.18 * s, p[2] + 0.13 * s], c.map((v) => v * 0.6));
    P.sway = 0.12; P.swayY = P.o[1] + p[1] + 0.1;
    for (let i = 0; i < 9; i++) { const a = i * 2.4 + r * 9, q = 0.03 + 0.03 * (i % 4), e = [p[0] + Math.cos(a) * (q + 0.16) * s, p[1] + (0.42 + 0.04 * (i % 3)) * s, p[2] + Math.sin(a) * (q + 0.16) * s]; P.bar([p[0] + Math.cos(a) * q * s, p[1] + 0.17 * s, p[2] + Math.sin(a) * q * s], e, 0.025 * s, c); P.cube(e, 0.065 * s, this.pearl, 0.9); }
    P.sway = 0;
  },
  // Una estrella de mar en el plano de los ejes u y v (centro p).
  star(P, p, u, v, r, s = 0.24) {
    const c = this.coral[(r * 70 | 0) % 5], at = (a, l) => [0, 1, 2].map((e) => p[e] + (Math.cos(a) * u[e] + Math.sin(a) * v[e]) * l);
    for (let i = 0; i < 5; i++) { const a = r * 9 + i * 1.2566; P.bar(p, at(a, s), 0.04, c); P.cube(at(a, s * 0.45), 0.095, c.map((q) => q * 0.85)); }
  },
  // Una almeja abierta, con su perla que brilla.
  clam(P, p, r) {
    const c = [0.8, 0.62, 0.78], f = P.facing((r * 400 | 0) % 4), m = { ...f, c: p };
    P.box([-0.3, 0, -0.24, 0.3, 0.1, 0.24], c, 0, m); P.box([-0.24, 0.1, -0.18, 0.24, 0.13, 0.2], [1, 0.85, 0.9], 0, m);
    P.box([-0.3, 0.08, -0.3, 0.3, 0.46, -0.2], c, 0, m); P.box([-0.22, 0.13, -0.2, 0.22, 0.4, -0.18], [1, 0.85, 0.9], 0, m);
    P.bulb([p[0], p[1] + 0.2, p[2]], this.pearl, r * 50 % 1, 0.13);
  },
  // Un cofre entreabierto, con su oro.
  chest(P, p, r) {
    const m = { ...P.facing((r * 9000 | 0) % 4), c: p }, b = (q, c, l) => P.box(q, c, l, m);
    b([-0.42, 0, -0.28, 0.42, 0.4, 0.28], this.wood); b([-0.36, 0.4, -0.22, 0.36, 0.46, 0.22], [1, 0.8, 0.25], 0.9); b([-0.42, 0.42, -0.4, 0.42, 0.82, -0.24], this.wood);
    for (const k of [-0.3, 0.3]) { b([k - 0.05, -0.01, -0.3, k + 0.05, 0.41, 0.3], this.brass); b([k - 0.05, 0.42, -0.42, k + 0.05, 0.84, -0.22], this.brass); }
    b([-0.07, 0.22, 0.28, 0.07, 0.38, 0.32], this.brass);
    for (let i = 0; i < 5; i++) b([-0.3 + i * 0.13, 0, 0.36 + 0.1 * (i % 2), -0.22 + i * 0.13, 0.04, 0.44 + 0.1 * (i % 2)], [1, 0.8, 0.25], 0.9);
    P.gp.push(P.o[0] + p[0], P.o[1] + p[1] + 0.5, P.o[2] + p[2]); P.gc.push(1, 0.75, 0.2, 1.4);
  },
  anchor(P, p, r) {
    const a = r * 3000, u = [Math.cos(a), Math.sin(a)], at = (s, y) => [p[0] + u[0] * s, p[1] + y, p[2] + u[1] * s], c = this.steel;
    P.bar(at(0.3, 0), at(-0.25, 1.9), 0.08, c); P.bar(at(-0.65, 1.45), at(0.35, 1.72), 0.06, this.wood); P.bar(at(0.3, 0.05), at(-0.45, 0.2), 0.08, c); P.bar(at(-0.45, 0.2), at(-0.6, 0.62), 0.07, c); P.bar(at(0.3, 0.05), at(0.95, 0.5), 0.08, c); P.bar(at(0.95, 0.5), at(0.95, 0.9), 0.07, c); P.cube(at(-0.29, 2.02), 0.2, c);
  },

  // ---------- Dónde va cada cosa ----------
  // El fondo: praderas y bosques de algas (por zonas), corales, conchas y, muy de cuando en cuando, un ancla o un cofre.
  bed(D, P, x, y, z) {
    const free = this.room(D, x, y, z, 10), r = D.hash(x, 71, z), q = D.hash(x, 72, z);
    if (!free) return;
    const zone = Math.sin(x * 0.11 + 2) + Math.sin(z * 0.13) + Math.sin((x + z) * 0.07), at = [0.25 + 0.5 * q, 1, 0.25 + 0.5 * D.hash(x, 73, z)];   // (de -3 a 3: lo tupido que está)
    D.light(P, x, y + 1, z); P.at(x, y, z);
    if (r < 0.022 + Math.max(0, zone) * 0.035) { if (free > 1) this.kelp(P, at, Math.min(free - 0.3, 2 + 7 * q), q, 0.06); return; }
    if (r < 0.2) { for (let i = 0; i < 3; i++) this.kelp(P, [0.2 + 0.3 * i, 1, (0.2 + q * 3 + i * 0.37) % 0.8 + 0.1], 0.35 + 0.5 * ((q * 9 + i * 0.4) % 1), (q + i * 0.13) % 1, 0.03); return; }
    if (r < 0.212) this.branch(P, at, q, 0.9 + q);
    else if (r < 0.22) this.brain(P, at, q, 0.7 + q);
    else if (r < 0.228) this.anemone(P, at, q, 1.2);
    else if (r < 0.234) this.star(P, [at[0], 1.04, at[2]], [1, 0, 0], [0, 0, 1], q);
    else if (r < 0.2375) this.clam(P, at, q);
    else if (r < 0.2385 && free > 2) this.anchor(P, at, q);
    else if (r < 0.2393) this.chest(P, [0.5, 1, 0.5], q);
  },

  // Tejados y calles: por arriba, corales sueltos; en los bordes, corales y algas que cuelgan.
  roof(D, P, x, y, z) {
    const w = D.g.world, r = D.hash(x, 74, z), q = D.hash(x, 75, z);
    if (r < 0.05 && BLOCKS[w.get(x, y, z)].opaque && w.get(x, y + 1, z) === B.AIR) {
      D.light(P, x, y + 1, z); P.at(x, y, z);
      const p = [0.5, 1, 0.5]; if (r < 0.015) this.star(P, [0.5, 1.04, 0.5], [1, 0, 0], [0, 0, 1], q); else if (r < 0.028) this.anemone(P, p, q); else if (r < 0.04) this.kelp(P, p, 0.6 + q, q, 0.04); else this.brain(P, p, q, 0.7);
    }
    for (let d = 0; d < 4; d++) {
      const s = D.hash(x * 4 + d, 76, z), h = s < 0.55 && D.edge(x, z, d, y) && D.profile(x, y, z, d);
      if (!h) continue;
      const [dx, dz] = DIR_XZ[d], X = x + dx, Z = z + dz;
      D.light(P, X, y, Z); P.at(x, y, z);
      const out = (u, v, o) => [dx ? (dx > 0 ? 1 + o : -o) : u, v, dz ? (dz > 0 ? 1 + o : -o) : u];
      let fall = 0; while (fall < 4 && w.get(X, y - fall, Z) === B.AIR) fall++;
      if (s < 0.36 && fall) for (let i = 0; i < 2; i++) { const u = 0.25 + 0.5 * i; this.hang(P, out(u, h(u) - 0.02, 0.06), Math.min(fall - 0.2, 0.7 + 7 * ((s * 5 + i * 0.4) % 0.45)), (s * 2 + i * 0.3) % 1); }
      const p = out(0.5, h(0.5), -0.18);
      if (s > 0.4) { if (s < 0.47) this.branch(P, p, q, 0.8 + 0.5 * q); else this.anemone(P, p, q); }
    }
  },

  // Árboles: algas que suben desde la copa y pólipos que brillan.
  tree(D, P, x, y, z) {
    const r = D.hash(x, 77, z), q = D.hash(x, 78, z);
    if (r > 0.5) return;
    D.light(P, x, y + 1, z); P.at(x, y, z);
    if (r < 0.26) this.kelp(P, [0.5, 0.95, 0.5], 0.8 + 2.4 * q, q);
    else if (r < 0.36) this.branch(P, [0.5, 1, 0.5], q, 0.9);
    else P.bulb([0.3 + 0.4 * q, 1.03, 0.4], this.colors[(q * 30 | 0) % 3], q, 0.12);
  },

  // Dentro de los edificios: medusas que alumbran colgadas del techo, redes con flotadores, algas que trepan por las paredes,
  // ojos de buey, estrellas y conchas por el suelo.
  inside(D, P, x, top, z) {
    return D.rooms(P, x, top, z, (y, R) => {
      const h = D.hash(x * 3, y, z * 3);
      for (const d of R.walls) {
        const at = R.at(d), [dx, dz] = DIR_XZ[d], r = D.hash(x * 4 + d, 79, z), s = D.hash(x * 4 + d, y, z), u = [dz, 0, -dx];
        if (r < 0.3) {
          // (Sigue de un bloque al de encima sin cortarse: sale de la altura.)
          const c = this.weed[(r * 100 | 0) % 4], U = (v) => 0.5 + 0.26 * Math.sin((y + v) * 1.4 + r * 60);
          for (let i = 0; i < 3; i++) { P.bar(at(U(i / 3), i / 3), at(U((i + 1) / 3), (i + 1) / 3), 0.045, c, 0, 0b110000); const k = i % 2 ? 1 : -1, a = U((i + 0.5) / 3); P.bar(at(a, (i + 0.5) / 3), at(a + k * 0.2, (i + 0.5) / 3 + 0.16, 0.08), 0.04, c.map((v) => v * 1.3)); }
        } else if (R.eye && s < 0.12) this.porthole(P, at, d, s * 8);
        else if (s > 0.9) this.star(P, at(0.5, 0.5, 0.05), u, [0, 1, 0], (s - 0.9) * 10);
        if (R.ceil) for (let i = 0; i < 3; i++) { const v = (k) => 0.92 - 0.16 * Math.sin(k * Math.PI), a = i / 3, b = (i + 1) / 3; P.bar(at(a, v(a), 0.07), at(b, v(b), 0.07), 0.018, this.sand, 0, 0b110000); if (i === 1) P.bulb(at(0.5, 0.7, 0.1), this.colors[(((dx ? z : x) % 3) + 3) % 3], s, 0.1); }
      }
      if (R.ceil && !R.walls.length && h < 0.07) this.jelly(P, [0.5, 0.62, 0.5], this.colors[(h * 900 | 0) % 3], 0.6);
      if (!R.floor || R.door) return;
      const p = [0.5, 0, 0.5];
      if (R.corner && h < 0.5) { if (h < 0.1) this.chest(P, p, h); else if (h < 0.3) this.branch(P, p, h * 3, 0.9); else this.anemone(P, p, h, 1.1); }
      else if (h > 0.96) this.star(P, [0.5, 0.04, 0.5], [1, 0, 0], [0, 0, 1], (h - 0.96) * 25);
      else if (h > 0.945) this.clam(P, p, (h - 0.945) * 60);
      else if (h > 0.9) this.kelp(P, p, 0.4 + (h - 0.9) * 9, (h - 0.9) * 22, 0.035);
    });
  },
  // Un ojo de buey en la pared: aro de latón, agua que brilla y un pez.
  porthole(P, at, d, r) {
    const c = this.coral[(r * 50 | 0) % 5], B4 = (u0, v0, u1, v1, o, k, l) => { const a = at(u0, v0, 0), b = at(u1, v1, o); P.box([0, 1, 2].map((e) => Math.min(a[e], b[e])).concat([0, 1, 2].map((e) => Math.max(a[e], b[e]))), k, l); };
    B4(0.24, 0.24, 0.76, 0.76, 0.03, [0.06, 0.4, 0.6], 0.9);
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; const p = at(0.5 + Math.cos(a) * 0.33, 0.5 + Math.sin(a) * 0.33, 0.04); P.cube(p, 0.17, this.brass); }
    B4(0.4, 0.44, 0.62, 0.58, 0.05, c, 1); B4(0.32, 0.41, 0.4, 0.61, 0.045, c, 1); B4(0.55, 0.52, 0.58, 0.55, 0.06, this.black, 1);
  },
  // Una medusa: campana y tentáculos.
  jelly(P, p, c, s) {
    const b = (h, y0, y1, k) => P.box([p[0] - h * s, p[1] + y0 * s, p[2] - h * s, p[0] + h * s, p[1] + y1 * s, p[2] + h * s], c.map((v) => v * k), 1);
    b(0.4, 0, 0.2, 0.6); b(0.32, 0.2, 0.36, 0.72); b(0.18, 0.36, 0.44, 0.85);
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, l = 0.7 + 0.4 * (i % 3), q = (k, t) => [p[0] + Math.cos(a + t) * k * s, p[1] - t * l * s, p[2] + Math.sin(a + t) * k * s]; P.bar(q(0.3, 0), q(0.24, 0.5), 0.028 * s, c.map((v) => v * 0.75), 1); P.bar(q(0.24, 0.5), q(0.3, 1), 0.02 * s, c.map((v) => v * 0.55), 1); }
    P.gp.push(P.o[0] + p[0], P.o[1] + p[1] + 0.1 * s, P.o[2] + p[2]); P.gc.push(...c, 1.3);
  },

  // Puertas de la calle: un timón de barco.
  helmDoor(D, P, x, y, z) {
    const s = D.doorSpot(x, y, z);
    if (!s) return;
    D.light(P, x + s.dx, y, z + s.dz); P.at(x + 0.5 + s.dx * s.off, y, z + 0.5 + s.dz * s.off);
    this.helm(P, (u, v, o) => [s.dz * u + s.dx * o, 0.42 + v, -s.dx * u + s.dz * o], 1);
  },
  helm(P, at, s) {
    const N = 8, p = (i, r, o = 0.07) => { const a = i / N * 6.283; return at(Math.cos(a) * r * s, Math.sin(a) * r * s, o); };
    for (let i = 0; i < N; i++) { P.bar(p(i, 0.25), p(i + 1, 0.25), 0.035 * s, this.wood); P.bar(p(i, 0), p(i, 0.36), 0.02 * s, this.wood.map((v) => v * 1.3)); P.cube(p(i, 0.38), 0.065 * s, this.brass); }
    P.cube(at(0, 0, 0.09), 0.13 * s, this.brass);
  },

  // Escafandra de buzo.
  hat(P) {
    const c = this.brass, k = c.map((v) => v * 0.75);
    P.box([-0.34, 0.04, -0.34, 0.34, 0.13, 0.34], c); P.box([-0.22, 0.13, -0.22, 0.22, 0.2, 0.22], c); P.box([-0.07, 0.2, -0.07, 0.07, 0.28, 0.07], k);
    P.box([-0.34, -0.46, 0.27, 0.34, 0.04, 0.34], c);
    for (const s of [-1, 1]) { const b = (a, d, e, f, g, h, q) => P.box([Math.min(s * a, s * e), d, g, Math.max(s * a, s * e), f, h], q); b(0.27, -0.46, 0.34, 0.04, -0.34, 0.27, c); b(0.34, -0.32, 0.39, -0.08, -0.13, 0.13, k); b(0.2, -0.46, 0.34, 0.04, -0.38, -0.32, c); }
    P.box([-0.2, -0.08, -0.38, 0.2, 0.04, -0.32], c); P.box([-0.4, -0.56, -0.4, 0.4, -0.46, 0.4], k); P.box([-0.015, -0.46, -0.37, 0.015, -0.08, -0.34], k);
  },

  // Tranvía y trenes: bombillas de agua, y un timón con corales en el morro.
  train(P, S, kind, front) {
    if (/^(tranvia|automotor|coche|cerrado)$/.test(kind)) XMAS.train.call(this, P, { ...S, force: 0 }, kind, front);
    if (!S.force) return;
    const y = kind === 'vapor' ? 1.95 : 1.4;
    for (const k of S.both ? [1, -1] : [1]) { this.helm(P, (u, v, o) => [u * k, y + v, k * (front(y) + o)], 1.2); for (const s of [-1, 1]) this.star(P, [s * 0.62, y - 0.35, k * (front(y - 0.35) + 0.05)], [1, 0, 0], [0, 1, 0], 0.3 + s * 0.2, 0.2); }
  },

  // ---------- El agua ----------
  // El aire: azul y corto de vista; de noche, casi negro. La luz tiembla un poco, como bajo las olas.
  air(st) {
    const k = 0.22 + 0.78 * Math.min(1, st.daylight), t = performance.now() / 1000, wave = 1 + 0.05 * Math.sin(t * 1.1) + 0.03 * Math.sin(t * 2.7 + 1);
    st.skyColor.copy(MAR.deep).multiplyScalar(k); st.light.copy(MAR.light).multiplyScalar(Math.max(0.3, k) * wave);
    st.starAlpha = 0; st.fog = Math.max(st.fog, 0.65); st.fogFar = 80;
    MAR.day = Math.min(1, st.daylight);
  },

  // La ballena (hacia -z), con su cría.
  sky: { every: 80, first: 12, time: 44, sound: 'whale', beat: 9, scale: 2.1, day: true, build: (P) => { MAR.whale(P, 1); P.at(6, -2.5, 5); MAR.whale(P, 0.42); P.at(0, 0, 0); } },
  whale(P, s) {
    const top = [0.24, 0.36, 0.5], belly = [0.78, 0.85, 0.9], b = (q, c) => P.box(q.map((v) => v * s), c), dk = top.map((v) => v * 0.8);
    b([-1.5, -0.6, -5, 1.5, 1.4, 1], top); b([-1.3, -1.1, -4.8, 1.3, -0.6, 0.6], belly); b([-1.2, -0.4, -6, 1.2, 1, -5], top); b([-1.1, -0.95, -5.9, 1.1, -0.4, -4.8], belly);
    b([-1.2, -0.4, 1, 1.2, 1.25, 3], top); b([-1, -0.8, 0.6, 1, -0.4, 2.8], belly); b([-0.8, -0.1, 3, 0.8, 1.05, 5], top); b([-0.45, 0.15, 5, 0.45, 0.85, 6.8], top);
    for (const k of [-1, 1]) {
      P.bar([k * 0.2 * s, 0.5 * s, 6.6 * s], [k * 2.1 * s, 0.75 * s, 8 * s], 0.28 * s, dk); P.bar([k * 1.3 * s, -0.5 * s, -2.8 * s], [k * 3.4 * s, -1.4 * s, -1.2 * s], 0.24 * s, dk);
      P.cube([k * 1.5 * s, 0.05 * s, -4.3 * s], 0.24 * s, this.black); P.cube([k * 1.58 * s, 0.12 * s, -4.34 * s], 0.1 * s, this.pearl);
      for (let i = 0; i < 4; i++) b([Math.min(k * 0.9, k * 1.12), -0.9, -5.7 + i * 0.3, Math.max(k * 0.9, k * 1.12), -0.4, -5.6 + i * 0.3], dk);
    }
    b([-0.15, 1.2, 3.2, 0.15, 1.7, 4], dk);
    for (let i = 0; i < 4; i++) b([-0.9 + i * 0.55, -1.14, -5, -0.75 + i * 0.55, -1.09, 0.4], [0.55, 0.64, 0.72]);
  },

  // Los modelos de lo que nada: dos posturas de cada pez (la cola a un lado y a otro). Miran hacia -z.
  fish(P, c, c2, flip, s) {
    const b = (q, k) => P.box(q.map((v) => v * s), k), x = flip * 0.13;
    b([-0.09, -0.16, -0.3, 0.09, 0.16, 0.2], c); b([-0.07, -0.1, -0.42, 0.07, 0.1, -0.3], c); b([-0.095, -0.165, -0.12, 0.095, 0.165, 0], c2); b([-0.05, -0.09, 0.2, 0.05, 0.09, 0.32], c);
    P.bar([0, 0, 0.3 * s], [x * s, 0.14 * s, 0.52 * s], 0.05 * s, c2); P.bar([0, 0, 0.3 * s], [x * s, -0.14 * s, 0.52 * s], 0.05 * s, c2); b([-0.02, 0.16, -0.12, 0.02, 0.27, 0.12], c2);
    for (const k of [-1, 1]) P.cube([k * 0.075 * s, 0.04 * s, -0.34 * s], 0.06 * s, this.black);
  },
  manta(P, flip) {
    const c = [0.2, 0.26, 0.38], h = flip * 0.35;
    P.box([-0.5, -0.12, -0.9, 0.5, 0.14, 0.7], c); P.box([-0.45, -0.16, -0.8, 0.45, -0.12, 0.6], this.pearl);
    for (const k of [-1, 1]) { for (let i = 0; i < 4; i++) P.bar([k * 0.45, 0, -0.65 + i * 0.35], [k * 1.2, h * 0.5, -0.35 + i * 0.22], 0.13, c); for (let i = 0; i < 2; i++) P.bar([k * 1.15, h * 0.5, -0.25 + i * 0.3], [k * 1.9, h * 1.4, 0.2 + i * 0.1], 0.09, c); P.bar([k * 0.35, 0, -0.85], [k * 0.3, -0.05, -1.3], 0.07, c); }
    P.bar([0, 0, 0.7], [0, 0.05, 2.2], 0.035, c);
  },

  // Bancos de peces, medusas y mantas alrededor del jugador, y los rayos de sol. Los torpedos (SUBMARINE) espantan a los peces.
  schools: 5, perSchool: 8,
  build(D) {
    const g = D.g, r = (i, n) => D.hash(i, n, 17), pair = (make) => [1, -1].map((f) => { const P = new DecorPad(); make(P, f); return P.mesh(D); });
    const kinds = [[[1, 0.45, 0.1], this.pearl], [[1, 0.85, 0.2], [0.15, 0.3, 0.8]], [[0.25, 0.6, 1], [1, 0.9, 0.3]], [[0.75, 0.82, 0.9], [0.45, 0.55, 0.7]], [[0.95, 0.35, 0.6], [0.5, 0.15, 0.5]]].map(([a, b], i) => pair((P, f) => this.fish(P, a, b, f, i === 3 ? 0.8 : 1.25)));
    const manta = pair((P, f) => this.manta(P, f)), jelly = this.colors.map((c) => { const P = new DecorPad(); this.jelly(P, [0, 0, 0], c, 1.1); return P.mesh(D); });
    this.models = [...kinds.flat(), ...manta, ...jelly]; this.life = [];
    const add = (list, o) => { const q = Object.assign(o, { o: new THREE.Group(), t: r(this.life.length, 1) * 20, scare: 0 }); q.o.rotation.order = 'YXZ'; q.o.add(...list.map((m) => m.clone())); g.scene.add(q.o); this.life.push(q); };
    for (let s = 0; s < this.schools; s++) for (let i = 0; i < this.perSchool; i++) { const n = s * 20 + i; add(kinds[s % kinds.length], { a: r(s, 2) * 6.283 - (i / this.perSchool) * 0.55 * (r(s, 5) < 0.5 ? -1 : 1), r: 6 + 13 * r(s, 3) + 2.2 * r(n, 9), h: 1.5 + 8 * r(s, 4) + 1.6 * r(n, 10), s: (r(s, 5) < 0.5 ? -1 : 1) * (1.6 + r(s, 6)), f: 9 + 4 * r(n, 11), school: s }); }
    for (let i = 0; i < 2; i++) add(manta, { a: i * 3, r: 17 + 6 * i, h: 9 + 4 * i, s: i ? -2.2 : 2.2, f: 2.2 });
    for (let i = 0; i < 7; i++) add([jelly[i % 3]], { a: i * 0.9, r: 7 + 15 * r(i, 12), h: 4 + 9 * r(i, 13), s: 0.25, f: 0, jelly: true });
    const p = g.player.pos; this.nest = [p.x, p.y, p.z];
    // Los rayos: láminas largas e inclinadas que se suman a lo que hay detrás y se apagan hacia los dos extremos.
    const G = new THREE.BufferGeometry(), v = [], c = [], N = 14;
    for (let i = 0; i < N; i++) {
      const a = r(i, 14) * 6.283, d = 6 + 26 * r(i, 15), w = 0.7 + 1.6 * r(i, 16), t = r(i, 18) * 6.283, x = Math.cos(a) * d, z = Math.sin(a) * d, ux = Math.cos(t) * w, uz = Math.sin(t) * w, top = 62, mid = 24, bot = -8;
      const q = (s, y, l) => { const k = (top - y) * 0.21; v.push(x + ux * s + k, y, z + uz * s + k * 0.4); c.push(l * 0.6, l * 0.9, l); };
      for (const [s0, l0, s1, l1] of [[-1, 0, 0, 1], [0, 1, 1, 0]]) { q(s0, top, 0); q(s1, top, 0); q(s1, mid, l1); q(s0, top, 0); q(s1, mid, l1); q(s0, mid, l0); q(s0, mid, l0); q(s1, mid, l1); q(s1, bot, 0); q(s0, mid, l0); q(s1, bot, 0); q(s0, bot, 0); }
    }
    G.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    this.rays = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.rays.frustumCulled = false; this.rays.renderOrder = 4; g.scene.add(this.rays);
  },
  tick(D, dt) {
    const g = D.g, w = g.world, p = g.player.pos;
    if (!this.life) this.build(D);
    const N = this.nest, far = Math.hypot(p.x - N[0], p.z - N[2]) > 50;
    [p.x, p.y, p.z].forEach((v, i) => { N[i] += (v - N[i]) * (far ? 1 : Math.min(1, dt * 0.5)); });   // (te siguen, con retraso)
    const floor = Math.max(N[1], 1);
    for (const b of this.life) {
      b.t += dt; b.scare = Math.max(0, b.scare - dt * 0.4);
      const v = b.s * (1 + 3 * b.scare); b.a += v / b.r * dt;
      const r = b.r + Math.sin(b.a * 2 + (b.school || 0)) * 2 + b.scare * 7, x = N[0] + Math.cos(b.a) * r, y = floor + b.h + Math.sin(b.t * (b.jelly ? 0.5 : 0.8)) * (b.jelly ? 1.2 : 0.35) + b.scare * 1.5, z = N[2] + Math.sin(b.a) * r;
      b.o.position.set(x, y, z);
      if (b.jelly) { const k = Math.sin(b.t * 2.4); b.o.scale.set(1 + 0.12 * k, 1 - 0.14 * k, 1 + 0.12 * k); b.o.rotation.y = b.t * 0.2; }
      else { b.o.rotation.set(0, Math.atan2(Math.sin(b.a) * v, -Math.cos(b.a) * v), 0); const u = Math.sin(b.t * b.f * (1 + b.scare)) > 0; b.o.children[0].visible = u; b.o.children[1].visible = !u; }
      const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
      b.o.visible = w.inBounds(X, Y, Z) ? !BLOCKS[w.get(X, Y, Z)].solid && w.isLit(X, Y, Z) : Y > 0;
    }
    const out = w.isLit(Math.floor(p.x), Math.floor(p.y + 1), Math.floor(p.z)), t = (this.time = (this.time || 0) + dt), R = this.rays;
    this.beam = (this.beam || 0) + ((out ? 1 : 0) - (this.beam || 0)) * Math.min(1, dt * 2);
    R.material.opacity = 0.3 * this.beam * Math.max(0, (this.day || 0) - 0.25) * (0.8 + 0.2 * Math.sin(t * 0.7)); R.visible = R.material.opacity > 0.005;
    R.position.set(N[0], N[1], N[2]); R.rotation.set(Math.sin(t * 0.21) * 0.05, t * 0.012, Math.sin(t * 0.17) * 0.06);
  },
  // Algo ha estallado en p: los peces de cerca huyen.
  scare(p) { if (this.life) for (const b of this.life) if (!b.jelly && Math.hypot(b.o.position.x - p[0], b.o.position.y - p[1], b.o.position.z - p[2]) < 14) b.scare = 1; },
  stop(D) {
    if (!this.life) return;
    for (const b of this.life) D.g.scene.remove(b.o);
    for (const m of this.models) D.free(m);
    D.g.scene.remove(this.rays); this.rays.geometry.dispose(); this.rays.material.dispose();
    this.life = this.models = this.rays = this.nest = null; this.beam = 0;
  },

  // Burbujas que suben, por todas partes, y motas de plancton que flotan; también bajo techo.
  drift(D, dt) {
    const g = D.g, p = g.player.pos, w = g.world, R = Math.random, l = 0.45 + 0.55 * g.lightUniforms.uSkyLight.value.b;
    this.dr = Math.min(0.5, (this.dr || 0) + dt);
    for (; this.dr > 0.02; this.dr -= 0.02) {
      const x = p.x + (R() - 0.5) * 24, y = p.y + (R() - 0.3) * 9, z = p.z + (R() - 0.5) * 24, X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
      if (!w.inBounds(X, Y, Z) || w.get(X, Y, Z) !== B.AIR) continue;
      if (R() < 0.6) g.particles.spawn({ x, y, z, vx: 0.2 + (R() - 0.5) * 0.2, vy: (R() - 0.5) * 0.15, vz: (R() - 0.5) * 0.3, life: 4 + R() * 3, size: 0.025 + R() * 0.03, uv: Particles.tileBit(BLOCKS[B.SNOW].tex[2]), r: l * 0.7, g: l, b: l, kind: 2 });
      else { const n = R() < 0.2 ? 5 : 1; for (let i = 0; i < n; i++) this.bubble(g, x + (R() - 0.5) * 0.3, y + i * 0.15, z + (R() - 0.5) * 0.3, l); }
    }
  },
  bubble(g, x, y, z, l = 1, v = [0, 0, 0]) { const R = Math.random; g.particles.spawn({ x, y, z, vx: v[0] + (R() - 0.5) * 0.25, vy: v[1] + 0.8 + R() * 0.9, vz: v[2] + (R() - 0.5) * 0.25, life: 3 + R() * 3, size: 0.06 + R() * 0.12, uv: Particles.wholeTile(BUBBLE_TILE), r: l * 0.85, g: l, b: l, kind: 2 }); },
};

// ---------- El submarino: lo que cambia del trineo (sleigh.js, M.craft) ----------
const SUBMARINE = {
  cfg: { ...SLEIGH, speed: 13, fast: 23, back: 5, climb: 8, turn: 1.4, drag: 1.3, half: 0.95, tall: 2.8, seat: 0.55, pivot: [0, 1.1, 0], view: 9, lift: 2.2, every: 0.45, max: 40, life: 4 },
  name: 'submarino', lamp: 13,
  help: 'En el submarino: W y S avanzar y frenar, A y D girar, Espacio y Mayús subir y bajar. Clic: torpedo de burbujas. ',
  count: (n) => 'Torpedos: ' + n + ' (clic: lanzar)',

  models(D) {
    const lit = (P) => { P.sky = 1; P.block = 0.45; return P; };
    const sled = [0, 1].map((flip) => { const P = lit(new DecorPad()).at(0, -1.1, 0); this.hull(P, flip); return P.mesh(D); });
    const T = lit(new DecorPad()); T.box([-0.11, -0.11, -0.4, 0.11, 0.11, 0.3], [0.9, 0.25, 0.2]); T.box([-0.07, -0.07, -0.52, 0.07, 0.07, -0.4], MAR.pearl); T.box([-0.2, -0.02, 0.2, 0.2, 0.02, 0.4], MAR.brass); T.box([-0.02, -0.2, 0.2, 0.02, 0.2, 0.4], MAR.brass); T.gp.push(0, 0, 0.4); T.gc.push(...MAR.glow, 1);
    return { sled, gift: [T.mesh(D)] };
  },
  // Amarillo, con el asiento bajo una cúpula de aros de latón. Mira hacia -z.
  hull(P, flip) {
    const y = [0.98, 0.76, 0.12], y2 = [0.86, 0.6, 0.08], c = MAR.brass, b = (q, k, l) => P.box(q, k, l);
    b([-0.75, 0.1, -1.3, 0.75, 0.55, 1.5], y2); b([-0.95, 0.35, -1.2, -0.6, 1.2, 1.4], y); b([0.6, 0.35, -1.2, 0.95, 1.2, 1.4], y);   // (quilla y costados)
    b([-0.8, 0.25, -1.9, 0.8, 1.15, -0.95], y); b([-0.58, 0.35, -2.25, 0.58, 1, -1.9], y); b([-0.8, 0.3, 0.75, 0.8, 1.35, 2], y); b([-0.55, 0.4, 2, 0.55, 1.15, 2.6], y); b([-0.3, 0.55, 2.6, 0.3, 0.98, 3], y2);
    b([-0.97, 0.7, -1.25, -0.93, 0.8, 1.45], [0.9, 0.25, 0.2]); b([0.93, 0.7, -1.25, 0.97, 0.8, 1.45], [0.9, 0.25, 0.2]);
    for (const s of [-1, 1]) for (const z of [-0.8, 0, 0.8]) { b([Math.min(s * 0.95, s * 1), 0.78, z - 0.2, Math.max(s * 0.95, s * 1), 1.14, z + 0.2], c); b([Math.min(s * 0.95, s * 1.02), 0.84, z - 0.13, Math.max(s * 0.95, s * 1.02), 1.08, z + 0.13], [0.5, 0.95, 1], 0.9); }
    // La cúpula: cuatro costillas y dos aros, abierta para ver al que conduce.
    const dome = [[0.88, 1.2], [0.88, 2], [0.6, 2.62], [0, 2.82]];
    for (let i = 0; i < 3; i++) for (const [a, q] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) P.bar([a * dome[i][0] * 0.95, dome[i][1], q * dome[i][0] * 0.95], [a * dome[i + 1][0] * 0.95, dome[i + 1][1], q * dome[i + 1][0] * 0.95], 0.025, c);
    for (const i of [0, 2]) { const r = dome[i][0] * 0.95, h = dome[i][1]; for (const s of [-1, 1]) { P.bar([-r, h, s * r], [r, h, s * r], 0.03, c); P.bar([s * r, h, -r], [s * r, h, r], 0.03, c); } }
    // Timones, periscopio, faros y hélice (dos posturas).
    b([-0.06, 1.1, 1.9, 0.06, 1.9, 2.7], [0.9, 0.25, 0.2]); b([-0.06, -0.05, 1.9, 0.06, 0.45, 2.7], [0.9, 0.25, 0.2]); for (const s of [-1, 1]) { b([Math.min(s * 0.5, s * 1.25), 0.7, 2, Math.max(s * 0.5, s * 1.25), 0.8, 2.6], [0.9, 0.25, 0.2]); P.bulb([s * 0.4, 0.68, -2.28], [1, 0.95, 0.7], 0.01, 0.24); b([s * 0.4 - 0.17, 0.51, -2.27, s * 0.4 + 0.17, 0.85, -2.2], c); }
    P.bar([0.35, 1.3, 1.2], [0.35, 3.05, 1.2], 0.05, MAR.steel); b([0.27, 3, 0.95, 0.43, 3.18, 1.26], MAR.steel); b([0.3, 3.03, 0.93, 0.4, 3.15, 0.95], [0.5, 0.95, 1], 0.9);
    b([-0.09, 0.67, 3, 0.09, 0.85, 3.25], c);
    for (let i = 0; i < 4; i++) { const a = i * 1.5708 + flip * 0.785; P.bar([0, 0.76, 3.13], [Math.cos(a) * 0.55, 0.76 + Math.sin(a) * 0.55, 3.13], 0.075, c); }
  },

  // La hélice: burbujas y runrún, según la marcha.
  run(S, s, dt, v) {
    const g = S.g;
    s.gait += dt * (v > 0.4 ? Math.min(14, 4 + v * 0.6) : 1.2);
    const k = Math.floor(s.gait) % 2; s.f[0].visible = !k; s.f[1].visible = !!k;
    if ((s.bell -= dt) > 0 || v < 0.6) return;
    s.bell = 0.09; s.beat = ((s.beat || 0) + 1) % 4;
    const m = s.mesh, q = new THREE.Vector3(0, -0.35, 3.3).applyEuler(m.rotation).add(m.position), d = s === S.on ? 0.5 : Math.max(0, 1 - m.position.distanceTo(g.player.pos) / 50);
    if (CONFIG.graphics.particles) for (let i = 0; i < 1 + (v > 12 ? 2 : 0); i++) MAR.bubble(g, q.x, q.y, q.z, 0.9);
    if (d > 0 && !s.beat) Sound.propeller(d * Math.min(1, 0.4 + v / 20));
  },

  // Un torpedo desde el morro, hacia donde se mira.
  shoot(S) {
    const a = S.on, d = S.g.lastDir || { x: 0, y: 0, z: -1 }, r = (v) => +v.toFixed(2), v = 24;
    // (Sale desde el casco, ya fuera de él; si ahí hay algo, desde el centro.)
    const c = [a.x, a.y + 1, a.z], n = [c[0] + d.x * 1.8, c[1] + d.y * 1.8, c[2] + d.z * 1.8], at = S.solid(...n) ? c : n;
    return { t: 'gf', x: r(at[0]), y: r(at[1]), z: r(at[2]), vx: r(d.x * v), vy: r(d.y * v), vz: r(d.z * v), k: 0 };
  },
  add(S, ev) {
    const mesh = S.models.gift[0].clone(), lim = (v) => Math.max(-40, Math.min(40, v)), v = [lim(ev.vx), lim(ev.vy), lim(ev.vz)];
    mesh.rotation.order = 'YXZ'; mesh.rotation.set(Math.atan2(v[1], Math.hypot(v[0], v[2])), Math.atan2(-v[0], -v[2]), 0);
    mesh.position.set(ev.x, ev.y, ev.z); S.g.scene.add(mesh); S.gifts.push({ mesh, p: [ev.x, ev.y, ev.z], v, t: 0, puff: 0 });
    Sound.torpedo(Math.max(0, 1 - S.g.player.pos.distanceTo(mesh.position) / 50));
  },
  // Recto, hasta que da con algo o se cansa: entonces, un estallido de burbujas. No rompe nada.
  step(S, q, dt) {
    const g = S.g, n = Math.max(1, Math.ceil(Math.hypot(...q.v) * dt / 0.25)), t = dt / n;
    q.t += dt;
    let hit = q.t > SUBMARINE.cfg.life;
    for (let i = 0; i < n && !hit; i++) { const p = q.p.map((v, e) => v + q.v[e] * t); if (S.solid(...p)) hit = true; else q.p = p; }
    q.mesh.position.set(...q.p); q.mesh.rotation.z += dt * 6;
    const fx = CONFIG.graphics.particles && g.particles;
    if (fx && (q.puff -= dt) <= 0) { q.puff = 0.03; MAR.bubble(g, ...q.p); }
    if (!hit) return;
    if (fx) for (let i = 0; i < 45; i++) { const a = Math.random() * 6.283, b = Math.random() * 2 - 1, s = 1 + Math.random() * 3, h = Math.sqrt(1 - b * b); MAR.bubble(g, ...q.p, 1, [Math.cos(a) * h * s, b * s, Math.sin(a) * h * s]); }
    Sound.bubbleBurst(Math.max(0, 1 - g.player.pos.distanceTo(q.mesh.position) / 60)); MAR.scare(q.p); S.remove(q);
  },
};

DECOR_MODES.mar = {
  name: 'Bajo el mar', icon: '🐠', season: 'verano', dry: true,
  about: 'Tu mundo, hundido: agua azul con rayos de sol, algas que se mecen, corales en los tejados, bancos de peces, medusas, burbujas, cofres, escafandras y una ballena con su cría que pasa por encima. Con un submarino que puedes pilotar, con faros y torpedos de burbujas. Sin lluvia, claro.',
  tile: (D, P, x, z) => MAR.tile(D, P, x, z), hat: (P) => MAR.hat(P), train: (P, S, k, f) => MAR.train(P, S, k, f), sky: MAR.sky, air: MAR.air, drift: (D, dt) => MAR.drift(D, dt), tick: (D, dt) => MAR.tick(D, dt), stop: (D) => MAR.stop(D), ride: 'Submarino', craft: SUBMARINE,
};
