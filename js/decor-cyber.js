'use strict';

// =====================================================================
//  Modo Cyberpunk (se apunta en DECOR_MODES, de decor.js): tu mundo, convertido en una ciudad del futuro donde nunca deja de llover.
//  Neones en los tejados, letreros que salen de las fachadas (español y japonés), máquinas expendedoras, charcos que reflejan
//  las luces, rejillas que echan vapor, paraguas con el mango encendido, tráfico de coches voladores, peces holograma y un
//  dirigible con anuncios. De día, un humo anaranjado; de noche, casi negro. La lluvia es solo el dibujo (wet: ni apaga fuegos
//  ni mete a los aldeanos en casa). Se conduce un coche volador (SPINNER), con lo del trineo (sleigh.js).
// =====================================================================

const CYBER = {
  neon: [[1, 0.12, 0.6], [0.08, 0.92, 1], [1, 0.42, 0.08], [0.62, 0.25, 1], [0.55, 1, 0.2]],
  dark: [0.07, 0.08, 0.11], steel: [0.27, 0.3, 0.36], wet: [0.12, 0.13, 0.22], white: [0.9, 0.97, 1], red: [1, 0.1, 0.08],
  smog: new THREE.Color(0.5, 0.25, 0.11), night: new THREE.Color(0.085, 0.05, 0.17), warm: new THREE.Color(0.85, 0.6, 0.46), cold: new THREE.Color(0.5, 0.52, 0.86),
  // Letras de 5 x 7 (cada número, una fila: el bit de más valor, a la izquierda).
  font: {
    A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14], E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16], H: [17, 17, 17, 31, 17, 17, 17], I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12],
    L: [16, 16, 16, 16, 16, 16, 31], M: [17, 27, 21, 21, 17, 17, 17], N: [17, 25, 21, 19, 17, 17, 17], O: [14, 17, 17, 17, 17, 17, 14], R: [30, 17, 17, 30, 20, 18, 17], S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4], U: [17, 17, 17, 17, 17, 17, 14], '2': [14, 17, 1, 6, 8, 16, 31], '4': [2, 6, 10, 18, 31, 2, 2],
    ラ: [14, 0, 31, 1, 1, 2, 12], ー: [4, 4, 4, 4, 4, 4, 4], メ: [1, 1, 10, 4, 10, 16, 0], ン: [0, 16, 9, 1, 2, 4, 24], ホ: [4, 31, 4, 21, 21, 21, 4], テ: [14, 0, 31, 4, 4, 8, 0], ル: [10, 10, 10, 10, 10, 11, 18], ネ: [4, 31, 2, 4, 14, 21, 4], オ: [2, 31, 2, 6, 10, 18, 6], ス: [31, 1, 1, 2, 4, 10, 17], シ: [16, 9, 17, 1, 2, 4, 24], バ: [5, 0, 10, 10, 10, 17, 17],
  },
  words: ['BAR', 'スシ', 'バー', '24H', 'ホテル', 'ネオン', 'CINE', 'HOTEL', 'RAMEN', 'ラーメン', 'CLUB', 'NEON', 'ROBOTS', 'FUTURO', 'TALLER'],
  mod: (a, m) => ((a % m) + m) % m,

  // Una palabra: la primera letra, centrada en (u, v) del plano m, con letras de alto h; down: hacia abajo (si no, hacia la derecha).
  text(P, word, m, u, v, h, c, blink, down = true) {
    const s = h / 7, step = down ? h * 1.16 : s * 6;
    [...word].forEach((ch, i) => {
      const G = ch === 'ー' && !down ? [0, 0, 0, 31, 0, 0, 0] : this.font[ch]; if (!G) return;
      const U = u - s * 2.5 + (down ? 0 : (i - (word.length - 1) / 2) * step), V = v + h / 2 - (down ? i * step : 0);
      G.forEach((row, r) => { for (let a = 0; a < 5; a++) { if (!(row >> (4 - a) & 1)) continue; let b = a; while (b < 4 && row >> (3 - b) & 1) b++; P.box([U + a * s, V - (r + 1) * s, 0, U + (b + 1) * s, V - r * s, 0.012], c, blink, m, 0b101111); a = b; } });
    });
  },

  // ---------- Los adornos de un cuadro ----------
  *tile(D, P, cx, cz) {
    const w = D.g.world, x1 = Math.min(w.sx, cx + DECOR_CFG.tile), z1 = Math.min(w.sz, cz + DECOR_CFG.tile);
    for (let z = cz; z < z1; z++, yield) for (let x = cx; x < x1; x++) {
      const y = D.top(x, z);
      if (y < 1) continue;
      const kind = D.kinds[w.get(x, y, z)];
      if (kind === DK.BUILT) { this.eaves(D, P, x, y, z); this.roof(D, P, x, y, z); this.walls(D, P, x, y, z); if (this.inside(D, P, x, y, z)) yield; }
      else if (kind === DK.EVERGREEN || kind === DK.LEAF) this.tree(D, P, x, y, z);
      this.street(D, P, x, z);
      for (let q = y; q > 0; q--) if (D.kinds[w.get(x, q, z)] === DK.DOOR) this.door(D, P, x, q, z);
    }
  },
  color(D, x, z) { return this.neon[D.hash(Math.floor(x / 11), 71, Math.floor(z / 11)) * 5 | 0]; },

  // Dos tubos de neón por el borde de los tejados.
  eaves(D, P, x, y, z) {
    const w = D.g.world;
    for (let d = 0; d < 4; d++) {
      const [dx, dz] = DIR_XZ[d];
      if (!D.edge(x, z, d, y)) continue;
      const near = [1, -1].some((s) => { const X = x + dz * s, Z = z + dx * s; for (let q = y + 1; q >= y - 1; q--) if (D.kinds[w.get(X, q, Z)] === DK.BUILT && D.top(X, Z) === q) return D.edge(X, Z, d, q); return false; }), h = near && D.profile(x, y, z, d);
      if (!h) continue;
      const c = this.color(D, x, z), c2 = this.neon[(this.neon.indexOf(c) + 1) % 5], broken = D.hash(x * 4 + d, 72, z) < 0.05, k = broken ? 1.4 : 1;
      const at = (u, v) => [dx ? (dx > 0 ? 1.05 : -0.05) : u, v, dz ? (dz > 0 ? 1.05 : -0.05) : u], H = (u) => Math.max(0.12, h(u) - 0.06), us = [0, 0.5, 1].map((u) => [u, H(Math.min(0.999, Math.max(0.001, u)))]);
      P.at(x, y, z);
      for (let i = 0; i < 2; i++) { P.bar(at(...us[i]), at(...us[i + 1]), 0.035, c, k, 0b110000); if (h(0.5) > 0.6) P.bar(at(us[i][0], us[i][1] - 0.22), at(us[i + 1][0], us[i + 1][1] - 0.22), 0.018, c2, 1, 0b110000); }
      for (const u of [0.17, 0.5, 0.83]) { P.gp.push(...at(u, us[1][1]).map((v, i) => v + P.o[i])); P.gc.push(...c, k); }
    }
  },

  // En las azoteas: antenas con su luz roja, parabólicas y aparatos de aire con el ventilador iluminado.
  roof(D, P, x, y, z) {
    const w = D.g.world, r = D.hash(x, 73, z);
    if (r > 0.022 || !BLOCKS[w.get(x, y, z)].opaque || !DIR_XZ.every(([a, b]) => D.top(x + a, z + b) === y)) return;
    D.light(P, x, y + 1, z); P.at(x + 0.5, y + 1, z + 0.5);
    if (r < 0.008) { const h = 2.5 + 300 * r; P.box([-0.05, 0, -0.05, 0.05, h, 0.05], this.steel); for (let i = 1; i < 4; i++) P.box([-0.35 + i * 0.07, h * i / 4.5, -0.02, 0.35 - i * 0.07, h * i / 4.5 + 0.04, 0.02], this.steel); P.bulb([0, h, 0], this.red, r * 90 % 1, 0.13); }
    else if (r < 0.014) { P.box([-0.06, 0, -0.06, 0.06, 0.6, 0.06], this.steel); P.box([-0.4, 0.5, -0.05, 0.4, 1.3, 0.05], this.steel); P.box([-0.3, 0.6, 0.05, 0.3, 1.2, 0.09], this.dark); P.bar([0, 0.9, 0.05], [0, 0.9, 0.45], 0.025, this.steel); P.bulb([0, 0.9, 0.47], this.neon[1], r * 70 % 1, 0.07); }
    else { const c = this.color(D, x, z); P.box([-0.45, 0, -0.45, 0.45, 0.7, 0.45], this.steel); P.box([-0.34, 0.7, -0.34, 0.34, 0.72, 0.34], this.dark); for (const s of [0, 1]) P.box(s ? [-0.05, 0.72, -0.3, 0.05, 0.75, 0.3] : [-0.3, 0.72, -0.05, 0.3, 0.75, 0.05], c, 1); }
  },

  // ¿Da a la calle la celda libre (x, y, z), al lado d de una pared? (A tres pasos o menos se ve el cielo.)
  outside(D, x, y, z, d) { const w = D.g.world, [dx, dz] = DIR_XZ[d]; for (let n = 0; n < 4; n++) { const X = x + dx * n, Z = z + dz * n; if (BLOCKS[w.get(X, y, Z)].opaque) return false; if (w.isLit(X, y, Z)) return true; } return false; },
  // Las fachadas, cada seis bloques: un letrero que sale de la pared y, abajo, una máquina expendedora.
  walls(D, P, x, top, z) {
    const w = D.g.world, wall = (y) => { const id = w.get(x, y, z); return BLOCKS[id].opaque && D.kinds[id] === DK.BUILT; };
    for (let d = 0; d < 4; d++) {
      const [dx, dz] = DIR_XZ[d], t = dx ? z : x, X = x + dx, Z = z + dz, r = D.hash(x * 4 + d, 74, z), m6 = this.mod(t, 6);
      if (m6 !== 3 && m6 !== 0 || !w.inBounds(X, 1, Z)) continue;
      let hi = -1, lo = -1;
      for (let y = top; y > 0 && y > top - 90; y--) {
        const free = w.get(X, y, Z) === B.AIR;
        if (hi < 0) { if (free && wall(y) && this.outside(D, X, y, Z, d)) hi = lo = y; continue; }
        if (!free || !wall(y)) break;
        lo = y;
      }
      if (hi < 0 || !BLOCKS[w.get(X, lo - 1, Z)].solid) continue;   // (hasta el suelo, o un tejado de más abajo)
      if (m6 === 0) { if (r < 0.3 && hi - lo > 1 && wall(lo) && D.kinds[w.get(X, lo - 1, Z)] !== DK.LEAF) this.vending(D, P, X, lo, Z, d, r); continue; }
      if (r > 0.8) continue;
      const run = hi - lo - 1;   // (dos bloques libres por debajo, para pasar)
      if (run < 2) continue;
      const L = this.words.filter((q) => q.length * 0.5 < run - 0.3), word = L[r * 997 % L.length | 0], wide = w.get(X + dx, hi, Z + dz) === B.AIR, h = Math.min(wide ? 1.7 : 0.95, (run - 0.35) / (word.length * 1.16));
      this.sign(D, P, X, hi, Z, d, word, h, this.neon[r * 311 % 5 | 0], r);
    }
  },
  // Un letrero vertical, perpendicular a la pared, que se lee por los dos lados.
  sign(D, P, X, hi, Z, d, word, h, c, r) {
    const [dx, dz] = DIR_XZ[d], W = h * 0.88, H = word.length * h * 1.16 + 0.1, top = 0.9, blink = r * 53 % 1 < 0.2 ? 1.2 + r * 0.5 : 1, c2 = this.neon[(this.neon.indexOf(c) + 2) % 5];
    D.light(P, X, hi, Z); P.at(X + 0.5 - dx * 0.5, hi, Z + 0.5 - dz * 0.5);
    const o = 0.12 + W / 2, m = P.facing(d), cx = dx * o, cz = dz * o;
    P.box([-0.07, top - H, 0.12, 0.07, top, 0.12 + W], this.dark, 0, m);
    for (const y of [top - 0.15, top - H + 0.15]) P.box([-0.03, y - 0.03, 0, 0.03, y + 0.03, 0.12], this.steel, 0, m);
    for (const y of [top, top - H]) P.box([-0.09, y - 0.02, 0.1, 0.09, y + 0.02, 0.14 + W], c2, 1, m);
    P.box([-0.09, top - H, 0.12 + W, 0.09, top, 0.15 + W], c2, 1, m);
    for (const e of [(d + 1) % 4, (d + 3) % 4]) { const q = P.facing(e), [nx, nz] = DIR_XZ[e]; q.c = [cx + nx * 0.075, 0, cz + nz * 0.075]; this.text(P, word, q, 0, top - 0.05 - h * 0.55, h, c, blink); }
    for (let i = 0; i < word.length; i++) { P.gp.push(P.o[0] + cx, P.o[1] + top - 0.05 - h * (0.55 + i * 1.16), P.o[2] + cz); P.gc.push(...c, blink); if (h > 0.8) for (const k of [-0.35, 0.35]) { P.gp.push(P.o[0] + cx + dx * k * W, P.o[1] + top - 0.05 - h * (0.55 + i * 1.16), P.o[2] + cz + dz * k * W); P.gc.push(...c, blink); } }
  },
  vending(D, P, X, y, Z, d, r) {
    const [dx, dz] = DIR_XZ[d], m = P.facing(d), c = this.neon[r * 977 % 5 | 0];
    D.light(P, X, y, Z); P.at(X + 0.5 - dx * 0.5, y, Z + 0.5 - dz * 0.5);
    P.box([-0.42, 0, 0.02, 0.42, 1.85, 0.55], this.dark, 0, m); P.box([-0.36, 0.62, 0.55, 0.36, 1.5, 0.57], [0.75, 0.9, 1], 1, m, 0b101111);
    for (let i = 0; i < 12; i++) { const u = -0.27 + (i % 4) * 0.18, v = 0.7 + (i / 4 | 0) * 0.28; P.box([u - 0.05, v, 0.57, u + 0.05, v + 0.19, 0.6], this.neon[(i * 3 + (r * 90 | 0)) % 5].map((k) => k * 0.75), 1, m); }
    P.box([-0.36, 0.2, 0.55, 0.36, 0.42, 0.57], [0.02, 0.02, 0.03], 0, m); P.box([-0.42, 1.56, 0.55, 0.42, 1.82, 0.57], c, 1, m, 0b101111);
    P.gp.push(P.o[0] + dx * 0.7, P.o[1] + 1.1, P.o[2] + dz * 0.7); P.gc.push(...c, 1);
  },

  // Árboles: hebras de fibra óptica que cuelgan de la copa.
  tree(D, P, x, y, z) {
    const r = D.hash(x, 75, z);
    if (r > 0.3 || !D.nearBuilt(x, z, 14)) return;
    const c = this.neon[[0, 1, 3][r * 100 % 3 | 0]];
    P.at(x, y, z);
    for (let d = 0; d < 4; d++) { const [dx, dz] = DIR_XZ[d]; if (D.g.world.get(x + dx, y, z + dz) !== B.AIR) continue; const l = 0.5 + 3 * D.hash(x * 4 + d, 76, z), a = [0.5 + dx * 0.55, 0.9, 0.5 + dz * 0.55]; P.bar(a, [a[0], 0.9 - l, a[2]], 0.012, c, 1, 0b110000); P.bulb([a[0], 0.9 - l, a[2]], c, D.hash(x, 77 + d, z), 0.08); }
  },

  // ---------- La calle ----------
  vent(D, x, z) { return D.hash(x, 78, z) < 0.006 && D.nearBuilt(x, z, 10); },
  street(D, P, x, z) {
    const r = D.hash(x, 79, z), vent = this.vent(D, x, z);
    if (r > 0.075 && !vent || !D.nearBuilt(x, z, 10)) return;
    const w = D.g.world, y = ENVES.street(D, x, z);
    if (y === null || !w.isLit(x, Math.ceil(y), z) || BLOCKS[w.get(x, Math.ceil(y), z)].solid) return;
    D.light(P, x, Math.ceil(y), z); P.at(x + 0.5, y, z + 0.5);
    if (vent) { P.box([-0.4, 0, -0.4, 0.4, 0.03, 0.4], this.steel); for (let i = 0; i < 5; i++) P.box([-0.33, 0.03, -0.32 + i * 0.14, 0.33, 0.04, -0.25 + i * 0.14], i % 2 ? [1, 0.45, 0.1] : this.dark, i % 2); return; }
    if (r < 0.006 && DIR_XZ.every(([a, b]) => ENVES.street(D, x + a, z + b) === y)) {   // (una farola de aro)
      const c = this.color(D, x, z); P.box([-0.12, 0, -0.12, 0.12, 0.2, 0.12], this.steel); P.box([-0.05, 0.2, -0.05, 0.05, 3.1, 0.05], this.dark); for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) P.bar([a * 0.35 - b * 0.35, 3.1, b * 0.35 - a * 0.35], [a * 0.35 + b * 0.35, 3.1, b * 0.35 + a * 0.35], 0.04, c, 1); P.bulb([0, 3.1, 0], this.white, 0.01, 0.16); P.box([-0.055, 0.6, -0.055, 0.055, 2.6, 0.055], c, 1); return;
    }
    // Un charco: manchas oscuras que se montan, el resplandor del neón y dos reflejos finos, temblando.
    const c = this.color(D, x, z), c2 = this.neon[(this.neon.indexOf(c) + 1) % 5], q = (n) => D.hash(x, 80 + n, z);
    for (let i = 0; i < 4; i++) { const u = (q(i) - 0.5) * 0.7, v = (q(i + 4) - 0.5) * 0.5, a = 0.2 + 0.25 * q(i + 8), b = 0.12 + 0.18 * q(i + 12); P.box([u - a, 0, v - b, u + a, 0.006 + i * 0.001, v + b], this.wet, 0, null, 0b111011); }
    for (const [k, e] of [[c, -0.12], [c2, 0.16]]) { const l = 0.14 + 0.2 * q(20); P.box([e - 0.012, 0.01, -l, e + 0.012, 0.013, l], k.map((v) => v * 0.5), 1.05 + 0.4 * q(21), null, 0b111011); }
    P.gp.push(P.o[0], P.o[1] + 0.12, P.o[2]); P.gc.push(...c.map((v) => v * 0.55), 1.3);
  },

  // Las puertas de la calle: marco de neón, un cartel y el lector de la cerradura.
  door(D, P, x, y, z) {
    const s = D.doorSpot(x, y, z);
    if (!s) return;
    const c = this.color(D, x, z), c2 = this.neon[(this.neon.indexOf(c) + 1) % 5], m = P.facing(s.f), off = s.off + 0.03;
    m.c = [s.dx * off, 0, s.dz * off];
    D.light(P, x + s.dx, y, z + s.dz); P.at(x + 0.5, y, z + 0.5);
    for (const k of [-1, 1]) for (const [a, b] of [[-1, 0], [0, 1]]) P.box([k * 0.47 - 0.03, a, 0, k * 0.47 + 0.03, b, 0.06], c, 1, m);
    P.box([-0.5, 0.94, 0, 0.5, 1, 0.06], c, 1, m); P.box([-0.36, 0.6, 0, 0.36, 0.88, 0.04], this.dark, 0, m);
    m.c = [s.dx * (off + 0.045), 0, s.dz * (off + 0.045)]; this.text(P, 'BAR', m, 0, 0.74, 0.2, c2, 1, false); P.box([0.26, -0.15, 0, 0.36, 0.05, 0.03], this.neon[4], 1.3, m);
    P.gp.push(P.o[0] + s.dx * 0.7, P.o[1] + 0.9, P.o[2] + s.dz * 0.7); P.gc.push(...c, 1);
  },

  // Dentro: tiras de luz donde la pared llega al techo y a ras de suelo, cables, pantallas y lámparas de papel.
  inside(D, P, x, top, z) {
    return D.rooms(P, x, top, z, (y, R) => {
      const c = this.neon[D.hash(Math.floor(x / 7), y >> 2, Math.floor(z / 7)) * 5 | 0], c2 = this.neon[(this.neon.indexOf(c) + 1) % 5], h = D.hash(x * 3, y, z * 3);
      P.at(x, y, z);
      for (const d of R.walls) {
        const at = R.at(d), [dx, dz] = DIR_XZ[d], r = D.hash(x * 4 + d, y, z);
        if (R.ceil) P.bar(at(0, 0.9, 0.05), at(1, 0.9, 0.05), 0.03, c, r < 0.04 ? 1.5 : 1, 0b110000), P.gp.push(...at(0.5, 0.85, 0.12).map((v, i) => v + P.o[i])), P.gc.push(...c.map((v) => v * 0.7), 1);
        if (R.floor && !R.door) { P.bar(at(0, 0.05, 0.03), at(1, 0.05, 0.03), 0.018, c2, 1, 0b110000); P.gp.push(...at(0.5, 0.1, 0.12).map((v, i) => v + P.o[i])); P.gc.push(...c2.map((v) => v * 0.5), 1); }
        const e = D.hash(x * 4 + d, 83, z);
        if (e < 0.1) { const u = 0.2 + 6 * e; P.bar(at(u, 0, 0.04), at(u, 1, 0.04), 0.03, this.dark, 0, 0b110000); P.bar(at(u + 0.08, 0, 0.03), at(u + 0.08, 1, 0.03), 0.018, [0.35, 0.08, 0.1], 0, 0b110000); }   // (cables)
        if (R.eye && r < 0.16) {
          // Una pantalla: gráficas o una palabra.
          const m = P.facing((d + 2) % 4), g = (q, k, l) => P.box(q, k, l, m); m.c = [0.5 + dx * 0.49, 0, 0.5 + dz * 0.49];
          g([-0.42, 0.08, 0, 0.42, 0.68, 0.05], this.dark); g([-0.38, 0.12, 0.05, 0.38, 0.64, 0.055], [0.03, 0.12, 0.18], 1);
          if (r < 0.06) { m.c = [0.5 + dx * 0.43, 0, 0.5 + dz * 0.43]; this.text(P, ['スシ', 'NEON', '24H'][r * 500 % 3 | 0], m, 0, 0.38, 0.22, c2, 1.3, false); }
          else for (let i = 0; i < 6; i++) { const v = 0.08 + 0.36 * D.hash(x + i, y, z + d); g([-0.33 + i * 0.115, 0.15, 0.055, -0.26 + i * 0.115, 0.15 + v, 0.065], i % 3 ? c2 : c, 1 + 0.12 * i); }
        }
      }
      if (R.ceil && !R.walls.length && h < 0.1) {
        P.at(x + 0.5, y, z + 0.5); P.bar([0, 0.6, 0], [0, 1, 0], 0.01, this.dark);
        const k = h < 0.05 ? this.red : [1, 0.6, 0.2]; P.box([-0.15, 0.25, -0.15, 0.15, 0.6, 0.15], k.map((v) => v * 0.85), 1); for (const v of [0.23, 0.58]) P.box([-0.1, v, -0.1, 0.1, v + 0.05, 0.1], this.dark); P.gp.push(x + 0.5, y + 0.42, z + 0.5); P.gc.push(...k, 1);
      }
    });
  },

  // Un visor encendido, con su antena.
  hat(P) {
    P.box([-0.29, -0.31, -0.31, 0.29, -0.15, -0.25], this.dark); P.box([-0.26, -0.25, -0.325, 0.26, -0.2, -0.31], this.neon[0], 1);
    for (const k of [-1, 1]) P.box([k * 0.28 - 0.025, -0.3, -0.27, k * 0.28 + 0.025, -0.16, 0.1], this.dark);
    P.box([0.27, -0.12, -0.02, 0.31, 0.2, 0.02], this.steel); P.bulb([0.29, 0.22, 0], this.neon[1], 0.4, 0.06); P.box([-0.03, 0, -0.26, 0.03, 0.02, 0.26], this.neon[1], 1);
  },

  // Trenes: una tira de neón por los costados y el morro iluminado.
  train(P, S, kind, front) {
    if (/^(tranvia|automotor|coche|cerrado)$/.test(kind)) for (const s of [-1, 1]) for (const [y, c] of [[2.95, 0], [0.55, 1]]) { const X = s * (S.W / 2 + 0.07), Z = (S.L - 1) / 2; P.bar([X, y, -Z], [X, y, Z], 0.035, this.neon[c], 1); for (let z = -Z; z <= Z; z += 1.5) { P.gp.push(X, y, z); P.gc.push(...this.neon[c], 1); } }
    if (!S.force) return;
    const y = kind === 'vapor' ? 1.95 : 1.4;
    for (const k of S.both ? [1, -1] : [1]) { const Z = k * (front(y) + 0.06); P.bar([-0.7, y, Z], [0, y - 0.3, Z], 0.04, this.neon[0], 1); P.bar([0, y - 0.3, Z], [0.7, y, Z], 0.04, this.neon[0], 1); for (const s of [-1, 1]) P.bulb([s * 0.7, y, Z], this.neon[1], 0.01, 0.12); }
  },

  // ---------- El cielo ----------
  // Un dirigible (hacia -z) con anuncios a los lados.
  sky: { every: 60, first: 8, time: 48, sound: 'blimp', beat: 4.2, scale: 2, day: true, build: (P) => CYBER.blimp(P) },
  blimp(P) {
    const b = (q, c, l) => P.box(q, c, l), g = [0.3, 0.32, 0.4], k = [0.2, 0.22, 0.29];
    b([-1.7, -1.4, -5, 1.7, 1.6, 5], g, 0.9); b([-1.3, -1, -6.6, 1.3, 1.2, -5], k, 0.9); b([-1.3, -1, 5, 1.3, 1.2, 6.8], k, 0.9); b([-0.7, -0.5, -7.6, 0.7, 0.7, -6.6], g, 0.9); b([-1.1, -2.3, -2, 1.1, -1.4, 1.8], k, 0.9);
    b([-0.08, 0.6, 5.4, 0.08, 3, 7.6], k, 0.9); for (const s of [-1, 1]) b([Math.min(s, s * 3), 0, 5.4, Math.max(s, s * 3), 0.16, 7.4], k, 0.9);
    [['ラーメン', 0], ['FUTURO', 1]].forEach(([word, c], i) => { const s = i ? 1 : -1, m = P.facing(DIR_XZ.findIndex(([a]) => a === s)); m.c = [s * 1.72, 0, 0]; b([Math.min(s * 1.7, s * 1.72), -1.1, -4.6, Math.max(s * 1.7, s * 1.72), 1.3, 4.6], [0.05, 0.03, 0.12], 1); m.c = [s * 1.76, 0, 0]; this.text(P, word, m, 0, 0.1, 1.55, this.neon[c], 1, false); for (const v of [-1.1, 1.25]) b([s * 1.74 - 0.03, v, -4.6, s * 1.74 + 0.03, v + 0.08, 4.6], this.neon[c + 1], 1); });
    for (let i = 0; i < 9; i++) { const a = i * 2.4, z = -5 + i * 1.25; P.bar([Math.cos(a) * 0.6, i % 2 ? 1.5 : -1.3, z], [Math.cos(a) * 1.2, i % 2 ? 3 : -2.8, z], 0.035, k, 0.9); P.bulb([Math.cos(a) * 1.2, i % 2 ? 3 : -2.8, z], i % 3 ? [1, 0.75, 0.3] : this.red, i / 9, 0.16); }
    for (const s of [-0.7, 0.7]) P.bulb([s, -2.2, -2.1], this.white, 0.01, 0.4);
  },

  // El aire: de día, humo naranja; de noche, azul casi negro con el resplandor de la ciudad.
  air(st) {
    const k = Math.max(0, Math.min(1, st.daylight));
    st.skyColor.copy(CYBER.night).lerp(CYBER.smog, k * 0.9); st.light.copy(CYBER.cold).lerp(CYBER.warm, k).multiplyScalar(0.62 + 0.38 * k);
    st.daylight = k * 0.42; st.starAlpha = 0; st.fog = Math.max(st.fog, 0.6); st.fogFar = 105 + 35 * k;
  },

  // ---------- Lo que se mueve ----------
  cars: 16, umbrellas: 24,
  car(P, c, taxi) {
    const b = (q, k, l) => P.box(q, k, l), d = c.map((v) => v * 0.6);
    b([-0.85, 0.3, -1.9, 0.85, 0.75, 1.9], c); b([-0.6, 0.25, -2.4, 0.6, 0.55, -1.9], d); b([-0.68, 0.75, -0.9, 0.68, 1.25, 1.3], this.dark); b([-0.6, 1.25, -0.5, 0.6, 1.3, 1.1], c);
    for (const s of [-1, 1]) { b([Math.min(s * 0.8, s * 1.15), 0.2, 0.7, Math.max(s * 0.8, s * 1.15), 0.7, 2.1], d); b([Math.min(s * 0.8, s * 1.1), 0.2, -1.7, Math.max(s * 0.8, s * 1.1), 0.6, -0.8], d); P.bulb([s * 0.6, 0.5, -2.05], this.white, 0.01, 0.2); P.bulb([s * 0.65, 0.6, 1.93], this.red, 0.01, 0.17); b([s * 0.95 - 0.12, 0.17, -1.6, s * 0.95 + 0.12, 0.2, 2], this.neon[1], 1); }
    if (taxi) { b([-0.32, 1.3, 0, 0.32, 1.52, 0.2], [1, 0.75, 0.15], 1); } else P.bulb([0, 1.36, 0.4], this.neon[3], 0.5, 0.1);
  },
  build(D) {
    const g = D.g, make = (fn) => { const P = new DecorPad(); P.sky = 1; P.block = 0.35; fn(P); return P.mesh(D); }, r = (i, n) => D.hash(i, n, 13);
    const cars = [[[0.32, 0.36, 0.44], 0], [[0.85, 0.6, 0.1], 1], [[0.5, 0.12, 0.16], 0]].map(([c, t]) => make((P) => this.car(P, c, t)));
    const rain = [0, 1].map((n) => make((P) => { const c = this.neon[n]; P.box([-0.012, -0.9, -0.012, 0.012, 0.32, 0.012], c, 1); for (const [q, h] of [[0.62, 0.2], [0.46, 0.27], [0.24, 0.33]]) P.box([-q, h, -q, q, h + 0.07, q], [0.16, 0.18, 0.24]); P.gp.push(0, -0.1, 0); P.gc.push(...c.map((v) => v * 0.7), 1); }));
    // Los hologramas: una carpa de luz, en dos partes (la cola se mueve), de un material transparente.
    const m = (this.holo = D.skyMat.clone()); m.onBeforeCompile = D.skyMat.onBeforeCompile; m.customProgramCacheKey = D.skyMat.customProgramCacheKey; m.transparent = true; m.depthWrite = false; m.blending = THREE.AdditiveBlending; m.fog = true;
    const koi = [0, 1].map((n) => { const c = this.neon[n], e = this.neon[2], o = new THREE.Group(), body = make((P) => { const b = (q, k) => { for (let y = q[1]; y < q[4]; y += 0.16) P.box([q[0], y, q[2], q[3], y + 0.08, q[5]], k, 1); }; b([-0.6, -0.6, -2.4, 0.6, 0.7, 0.8], c); b([-0.42, -0.45, -3.2, 0.42, 0.5, -2.4], e); b([-0.4, -0.4, 0.8, 0.4, 0.5, 2.2], e); b([-0.05, 0.7, -1.4, 0.05, 1.5, 0.5], c); for (const s of [-1, 1]) { P.bar([s * 0.55, -0.3, -1.4], [s * 1.7, -0.7, -0.5], 0.09, c, 1); P.cube([s * 0.45, 0.2, -2.8], 0.2, this.white, 1); } }), tail = make((P) => { for (let i = 0; i < 6; i++) { const k = i / 5; P.bar([0, 0, 0], [0, -1.1 + 2.3 * k, 1.8 + 0.5 * Math.abs(k - 0.5)], 0.05, c, 1); } }); tail.position.z = 2.2; for (const q of [body, tail]) { q.material = m; q.renderOrder = 4; o.add(q); } o.scale.setScalar(1.5); return o; });
    this.models = [...cars, ...rain]; this.fish = koi;
    this.traffic = Array.from({ length: this.cars }, (_, i) => { const o = cars[i % 3].clone(); g.scene.add(o); return { o, new: true, i, s: 9 + 9 * r(i, 1), h: 9 + 26 * r(i, 2), hum: 0 }; });
    this.brolly = Array.from({ length: this.umbrellas }, (_, i) => { const o = rain[i % 2].clone(); o.visible = false; g.scene.add(o); return o; });
    koi.forEach((o) => g.scene.add(o)); this.t = 0; this.nest = [g.player.pos.x, g.player.pos.y, g.player.pos.z];
  },
  tick(D, dt) {
    const g = D.g, w = g.world, p = g.player.pos, R = Math.random;
    if (!this.traffic) this.build(D);
    this.t += dt; Sound.style('sintetizador');
    // El tráfico: por calles del aire, cada coche siempre recto; el que se aleja vuelve por el otro lado. Suben si hay algo delante.
    for (const c of this.traffic) {
      const q = c.o.position, far = Math.hypot(q.x - p.x, q.z - p.z);
      if (c.new || far > 130) { c.d = R() * 4 | 0; const [dx, dz] = DIR_XZ[c.d], u = c.new ? (R() - 0.5) * 200 : -115, v = (R() - 0.5) * 110; q.set(p.x + dx * u + dz * v, p.y + c.h, p.z + dz * u + dx * v); c.o.rotation.set(0, Math.atan2(-dx, -dz), 0); c.new = false; }
      const [dx, dz] = DIR_XZ[c.d]; let need = Math.max(p.y, w.waterLevel) + c.h * 0.6;
      for (const n of [0, 6, 12, 18]) { const X = Math.floor(q.x + dx * n), Z = Math.floor(q.z + dz * n); if (X >= 0 && Z >= 0 && X < w.sx && Z < w.sz) need = Math.max(need, w.heightMap[Z * w.sx + X] + 4); }
      q.x += dx * c.s * dt; q.z += dz * c.s * dt; const up = Math.max(-3, Math.min(9, (need - q.y) * 0.8)); q.y += up * dt; c.o.rotation.x = up * 0.03;
      const X = Math.floor(q.x), Y = Math.floor(q.y + 0.5), Z = Math.floor(q.z); c.o.visible = !w.inBounds(X, Y, Z) || !BLOCKS[w.get(X, Y, Z)].solid;
      if ((c.hum -= dt) <= 0 && far < 22 && c.o.visible) { c.hum = 6; Sound.flyby(1 - far / 22); }
    }
    // Paraguas: quien esté al raso.
    let n = 0; const list = [...g.mobs.list.filter((m) => m.type === 'villager' && m.pos), ...(g.viewMode && !g.sleigh.on ? [g.player] : []), ...[...g.net.avatars.values()].filter((a) => a.seen !== false && a.pos && !a.sitting)];
    for (const m of list) { const q = m.pos; if (n >= this.brolly.length) break; if (Math.hypot(q.x - p.x, q.z - p.z) > 50 || !w.isLit(Math.floor(q.x), Math.floor(q.y + 1), Math.floor(q.z)) || m.nap || m.flying) continue; const o = this.brolly[n++]; o.visible = true; o.position.set(q.x, q.y + 2.05 + 0.02 * Math.sin(this.t * 5 + n), q.z); }
    for (; n < this.brolly.length; n++) this.brolly[n].visible = false;
    // Los peces holograma nadan alrededor, por encima de los tejados.
    const N = this.nest, jump = Math.hypot(p.x - N[0], p.z - N[2]) > 60;
    [p.x, p.y, p.z].forEach((v, i) => { N[i] += (v - N[i]) * (jump ? 1 : Math.min(1, dt * 0.4)); });
    this.fish.forEach((o, i) => { const a = this.t * (i ? -0.13 : 0.1) + i * 2.5, r = 20 + i * 9, x = N[0] + Math.cos(a) * r, z = N[2] + Math.sin(a) * r, s = i ? -1 : 1, X = Math.floor(x), Z = Math.floor(z), roof = X >= 0 && Z >= 0 && X < w.sx && Z < w.sz ? w.heightMap[Z * w.sx + X] : 0, y = Math.max(N[1] + 8 + i * 4, roof + 4); o.position.set(x, o.y === undefined ? y : o.y + (y - o.y) * Math.min(1, dt), z); o.y = o.position.y; o.rotation.set(0, Math.atan2(Math.sin(a) * s, -Math.cos(a) * s), 0); o.children[1].rotation.y = Math.sin(this.t * 2.6 + i) * 0.45; });
    this.holo.opacity = 0.15 + 0.02 * Math.sin(this.t * 9) - (Math.sin(this.t * 1.7) > 0.985 ? 0.1 : 0);   // (de vez en cuando, falla)
  },
  stop(D) {
    Sound.style(null);
    const W = D.g.weather; W.wet = 0; if (!W.raining) W.intensity = W.wetness = 0;
    if (!this.traffic) return;
    for (const o of [...this.traffic.map((c) => c.o), ...this.brolly, ...this.fish]) D.g.scene.remove(o);
    for (const o of [...this.models, ...this.fish]) D.free(o);
    this.holo.dispose(); this.traffic = this.brolly = this.fish = this.models = this.holo = null;
  },

  // El vapor de las rejillas.
  drift(D, dt) {
    const g = D.g, p = g.player.pos, R = Math.random;
    this.puff = Math.min(0.3, (this.puff || 0) + dt);
    for (; this.puff > 0.01; this.puff -= 0.01) for (let i = 0; i < 40; i++) {
      const x = Math.floor(p.x + (R() - 0.5) * 48), z = Math.floor(p.z + (R() - 0.5) * 48);
      if (D.hash(x, 78, z) >= 0.006 || !this.vent(D, x, z)) continue;
      const y = ENVES.street(D, x, z); if (y === null || !g.world.isLit(x, Math.ceil(y), z)) continue;
      const l = 0.35 + 0.25 * R(), c = this.color(D, x, z);
      g.particles.spawn({ x: x + 0.2 + R() * 0.6, y: y + 0.1, z: z + 0.2 + R() * 0.6, vx: 0.2 + (R() - 0.5) * 0.3, vy: 0.9 + R() * 0.7, vz: (R() - 0.5) * 0.3, life: 2.5 + R() * 2, size: 0.1 + R() * 0.14, uv: Particles.tileBit(BLOCKS[B.SNOW].tex[2]), r: l * (0.6 + 0.5 * c[0]), g: l * (0.6 + 0.5 * c[1]), b: l * (0.6 + 0.5 * c[2]), kind: 2 });
    }
  },
};

// ---------- El coche volador ----------
const SPINNER = {
  cfg: { ...SLEIGH, speed: 22, fast: 38, back: 7, climb: 12, turn: 1.7, drag: 0.9, half: 0.95, tall: 2.5, seat: 0.4, pivot: [0, 0.9, 0], view: 9, lift: 2.4, every: 0.4, max: 40, life: 2.2 },
  name: 'coche volador', lamp: 16,
  help: 'En el coche volador: W y S avanzar y frenar, A y D girar, Espacio y Mayús subir y bajar, Q turbo. Clic: bengala de neón. ',
  count: (n) => 'Bengalas: ' + n + ' (clic: lanzar)',
  models(D) {
    const pad = () => { const P = new DecorPad(); P.sky = 1; P.block = 0.45; return P; };
    const sled = [0, 1].map((flip) => { const P = pad().at(0, -0.9, 0); this.hull(P, flip); return P.mesh(D); });
    const gift = CYBER.neon.map((c) => { const P = pad(); P.bulb([0, 0, 0], c, 0.01, 0.2); P.bar([0, 0, 0], [0, 0, 0.7], 0.04, c, 1); return P.mesh(D); });
    return { sled, gift };
  },
  // De dos plazas, abierto por arriba, con morro de cuña y cuatro toberas. Mira hacia -z.
  hull(P, flip) {
    const C = CYBER, a = [0.2, 0.2, 0.36], c = [0.4, 0.28, 0.62], b = (q, k, l) => P.box(q, k, l), two = (s, x0, x1) => [Math.min(s * x0, s * x1), Math.max(s * x0, s * x1)];
    b([-0.85, 0.1, -1.5, 0.85, 0.4, 1.7], a); b([-0.8, 0.25, -2.3, 0.8, 0.75, -1.2], c); b([-0.6, 0.2, -3, 0.6, 0.5, -2.3], a); b([-0.8, 0.3, 1, 0.8, 1.2, 2.2], c); b([-0.55, 0.4, 2.2, 0.55, 1, 2.6], a);
    for (const s of [-1, 1]) {
      let [x0, x1] = two(s, 0.72, 0.98); b([x0, 0.3, -1.4, x1, 0.95, 1.5], c); [x0, x1] = two(s, 0.95, 1.4); b([x0, 0.15, 0.9, x1, 0.75, 2.4], a); b([x0, 0.15, -2.1, x1, 0.6, -1], a);
      for (const z of [1.65, -1.55]) { const q = s * 1.17, k = flip ? 0.13 : 0.18; b([q - k, 0.08, z - k * 2.4, q + k, 0.15, z + k * 2.4], C.neon[1], 1); P.gp.push(P.o[0] + q, P.o[1], P.o[2] + z); P.gc.push(...C.neon[1], 1); }
      b([s * 0.99 - 0.015, 0.55, -1.35, s * 0.99 + 0.015, 0.62, 1.45], C.neon[0], 1); P.bulb([s * 0.5, 0.42, -3.02], C.white, 0.01, 0.2); b([s * 0.45 - 0.25, 0.72, 2.2, s * 0.45 + 0.25, 0.8, 2.23], C.red, 1);
      P.bar([s * 0.8, 0.9, -1.25], [s * 0.7, 2.1, -0.4], 0.04, a); P.bar([s * 0.7, 2.1, -0.4], [s * 0.72, 2.1, 0.7], 0.04, a); P.bar([s * 0.72, 2.1, 0.7], [s * 0.75, 1.15, 1.4], 0.04, a);
    }
    b([-0.52, 0.86, 2.6, 0.52, 0.91, 2.63], C.neon[0], 1); b([-0.52, 0.48, 2.6, 0.52, 0.52, 2.63], C.neon[1], 1); b([-0.8, 1.2, 2.1, 0.8, 1.24, 2.2], C.neon[1], 1); for (const s of [-1, 1]) { b([s * 1.17 - 0.2, 0.3, 2.4, s * 1.17 + 0.2, 0.6, 2.43], C.neon[2], 1); P.gp.push(P.o[0] + s * 1.17, P.o[1] + 0.45, 2.55); P.gc.push(...C.neon[2], 1); }
    P.bar([-0.7, 2.1, -0.4], [0.7, 2.1, -0.4], 0.04, a); b([-0.35, 2.12, 0.55, 0.35, 2.2, 0.75], a); P.bulb([-0.2, 2.24, 0.65], C.red, flip ? 0.01 : 0.6, 0.12); P.bulb([0.2, 2.24, 0.65], [0.15, 0.35, 1], flip ? 0.6 : 0.01, 0.12);
    b([-0.68, 0.75, -1.35, 0.68, 0.95, -1.05], C.dark); for (let i = 0; i < 5; i++) b([-0.55 + i * 0.24, 0.95, -1.25, -0.4 + i * 0.24, 0.97, -1.1], C.neon[i], 1);
  },
  run(S, s, dt, v) {
    s.gait += dt * (6 + v * 0.3); const k = Math.floor(s.gait) % 2; s.f[0].visible = !k; s.f[1].visible = !!k;
    if ((s.bell -= dt) > 0) return;
    s.bell = 0.16; const d = s === S.on ? 0.5 : Math.max(0, 1 - s.mesh.position.distanceTo(S.g.player.pos) / 50);
    if (d > 0) Sound.thruster(d, v / 38);
  },
  shoot(S) { const ev = SUBMARINE.shoot(S); ev.k = Math.floor(Math.random() * 5); return ev; },
  add(S, ev) {
    const k = CYBER.mod(ev.k | 0, 5), mesh = S.models.gift[k].clone(), lim = (v) => Math.max(-40, Math.min(40, v)), v = [lim(ev.vx), lim(ev.vy), lim(ev.vz)];
    mesh.rotation.order = 'YXZ'; mesh.rotation.set(Math.atan2(v[1], Math.hypot(v[0], v[2])), Math.atan2(-v[0], -v[2]), 0); mesh.position.set(ev.x, ev.y, ev.z); S.g.scene.add(mesh); S.gifts.push({ mesh, k, p: [ev.x, ev.y, ev.z], v, t: 0 });
    Sound.zap(Math.max(0, 1 - S.g.player.pos.distanceTo(mesh.position) / 50));
  },
  // Recta, hasta que da con algo o se cansa: entonces, una esfera de chispas. No rompe nada.
  step(S, q, dt) {
    const g = S.g, n = Math.max(1, Math.ceil(Math.hypot(...q.v) * dt / 0.25)), t = dt / n;
    q.t += dt; let hit = q.t > this.cfg.life;
    for (let i = 0; i < n && !hit; i++) { const p = q.p.map((v, e) => v + q.v[e] * t); if (S.solid(...p)) hit = true; else q.p = p; }
    q.mesh.position.set(...q.p);
    if (!hit) return;
    const c = CYBER.neon[q.k];
    if (CONFIG.graphics.particles && g.particles) for (let i = 0; i < 70; i++) { const a = Math.random() * 6.283, b = Math.random() * 2 - 1, h = Math.sqrt(1 - b * b), s = 5 + Math.random(), e = i % 4 ? c : CYBER.white; g.particles.spawn({ x: q.p[0], y: q.p[1], z: q.p[2], vx: Math.cos(a) * h * s, vy: b * s, vz: Math.sin(a) * h * s, life: 0.8 + Math.random() * 0.7, size: 0.14, uv: Particles.wholeTile(T_SPARK), r: e[0], g: e[1], b: e[2] }); }
    Sound.firefly(Math.max(0, 1 - g.player.pos.distanceTo(q.mesh.position) / 60)); S.remove(q);
  },
};

DECOR_MODES.cyber = {
  name: 'Cyberpunk', icon: '🌃', season: 'verano', wet: 0.5, bolt: 0xff3ad0,
  about: 'Una ciudad del futuro donde nunca deja de llover: neones en los tejados, letreros en español y japonés, charcos que reflejan las luces, vapor, máquinas expendedoras, paraguas de mango encendido, tráfico de coches voladores, peces holograma y un dirigible con anuncios. Con un coche volador que puedes pilotar y música de sintetizador. De día, humo anaranjado; de noche, casi negro.',
  tile: (D, P, x, z) => CYBER.tile(D, P, x, z), hat: (P) => CYBER.hat(P), train: (P, S, k, f) => CYBER.train(P, S, k, f), sky: CYBER.sky, air: CYBER.air, drift: (D, dt) => CYBER.drift(D, dt), tick: (D, dt) => CYBER.tick(D, dt), stop: (D) => CYBER.stop(D), ride: 'Coche volador', craft: SPINNER,
};
