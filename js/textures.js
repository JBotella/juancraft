'use strict';

// Genera proceduralmente todas las texturas en un atlas de 2048x2048 (casillas de 16x16; ATLAS_COLS en blocks.js).
const Textures = (() => {
  const TS = 16, COLS = ATLAS_COLS, ATLAS = TS * COLS; // atlas de 2048x2048: 16384 casillas
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ATLAS;
  const ctx = canvas.getContext('2d');
  let d = null, rnd = null, texture = null;
  const UVS = [];
  const iconCache = {};

  const cl = (v) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);
  const sh = (c, f) => [c[0] * f, c[1] * f, c[2] * f];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const vary = (c, v) => sh(c, 1 + (rnd() - 0.5) * v);
  const pick = (arr) => arr[(rnd() * arr.length) | 0];

  function px(t, x, y, c, a = 255) {
    if (x < 0 || y < 0 || x > 15 || y > 15) return;
    const tx = (t % COLS) * TS + x, ty = Math.floor(t / COLS) * TS + y;
    const i = (ty * ATLAS + tx) * 4;
    d[i] = cl(c[0]); d[i + 1] = cl(c[1]); d[i + 2] = cl(c[2]); d[i + 3] = a;
  }
  function fill(t, c, v, a = 255) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(t, x, y, vary(c, v), a);
  }
  function specks(t, n, colors) {
    for (let i = 0; i < n; i++) px(t, (rnd() * 16) | 0, (rnd() * 16) | 0, pick(colors));
  }

  // ---- Pintores de casillas ----
  function stone(t) {
    fill(t, [125, 125, 125], 0.16);
    for (let i = 0; i < 14; i++) {
      const x = (rnd() * 16) | 0, y = (rnd() * 16) | 0, len = 1 + ((rnd() * 3) | 0);
      const f = rnd() < 0.6 ? 0.78 : 1.15;
      for (let k = 0; k < len; k++) px(t, x + k, y, vary([125 * f, 125 * f, 125 * f], 0.06));
    }
  }
  function dirt(t) {
    fill(t, [134, 96, 67], 0.22);
    specks(t, 26, [[108, 77, 52], [153, 112, 80], [118, 118, 118], [96, 68, 46]]);
  }
  function grassTop(t) {
    fill(t, [95, 159, 53], 0.25);
    specks(t, 30, [[78, 135, 42], [112, 178, 64]]);
  }
  function grassSide(t) {
    dirt(t);
    for (let x = 0; x < 16; x++) {
      const depth = 3 + (rnd() < 0.5 ? 1 : 0) + (rnd() < 0.25 ? 1 : 0);
      for (let y = 0; y < depth; y++) px(t, x, y, vary([95, 159, 53], 0.25));
    }
  }
  function cobble(t, mossy) {
    const pts = [];
    for (let i = 0; i < 9; i++) pts.push([rnd() * 16, rnd() * 16, 95 + rnd() * 60, rnd() < 0.55]);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let d1 = 1e9, d2 = 1e9, cell = pts[0];
      for (const p of pts) for (let ox = -16; ox <= 16; ox += 16) for (let oy = -16; oy <= 16; oy += 16) {
        const dx = x + 0.5 - (p[0] + ox), dy = y + 0.5 - (p[1] + oy);
        const dd = Math.sqrt(dx * dx + dy * dy);
        if (dd < d1) { d2 = d1; d1 = dd; cell = p; } else if (dd < d2) d2 = dd;
      }
      let c;
      if (d2 - d1 < 1.0) c = vary([62, 62, 62], 0.15);
      else {
        c = vary([cell[2], cell[2], cell[2]], 0.12);
        if (mossy && cell[3] && rnd() < 0.8) c = mix(c, [70, 128, 45], 0.45 + rnd() * 0.35);
      }
      px(t, x, y, c);
    }
  }
  function planks(t, base = [158, 128, 78]) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const board = y >> 2;
      let c = vary(base, 0.1);
      if ((y & 3) === 3) c = sh(c, 0.62);
      else if (x === ((board * 7 + 3) & 15)) c = sh(c, 0.7);
      else if (rnd() < 0.08) c = sh(c, 0.85);
      px(t, x, y, c);
    }
  }
  function bedrock(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++)
      px(t, x, y, pick([[45, 45, 45], [85, 85, 85], [120, 120, 120], [60, 60, 60], [30, 30, 30]]));
  }
  function water(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const w = 1 + Math.sin((x + y * 0.5) * 0.8) * 0.07;
      px(t, x, y, sh(vary([45, 85, 225], 0.12), w), 170);
    }
  }
  function lava(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const n = Math.sin(x * 0.9 + rnd() * 0.8) * Math.cos(y * 0.8 + rnd() * 0.8);
      px(t, x, y, mix([200, 60, 10], [255, 195, 50], ((n + 1) / 2) * 0.8 + rnd() * 0.2));
    }
  }
  function sand(t) {
    fill(t, [219, 207, 160], 0.1);
    specks(t, 20, [[200, 188, 140], [232, 222, 180]]);
  }
  function gravel(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++)
      px(t, x, y, vary(pick([[132, 125, 122], [105, 98, 96], [160, 154, 150], [120, 104, 92]]), 0.1));
  }
  function ore(t, c) {
    stone(t);
    for (let i = 0; i < 5; i++) {
      const cx = 2 + ((rnd() * 12) | 0), cy = 2 + ((rnd() * 12) | 0);
      const n = 3 + ((rnd() * 3) | 0);
      for (let k = 0; k < n; k++)
        px(t, cx + ((rnd() * 3) | 0) - 1, cy + ((rnd() * 3) | 0) - 1, rnd() < 0.6 ? c : sh(c, 0.72));
    }
  }
  function logSide(t) {
    for (let x = 0; x < 16; x++) {
      const f = x % 5 === 2 ? 0.72 : x % 3 === 0 ? 0.88 : 1;
      for (let y = 0; y < 16; y++) px(t, x, y, vary(sh([104, 82, 50], f), 0.14));
    }
  }
  function logTop(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const dx = x - 7.5, dy = y - 7.5, r = Math.sqrt(dx * dx + dy * dy);
      const c = r > 6.6 ? vary([104, 82, 50], 0.15)
        : vary(sh([178, 146, 92], Math.floor(r * 1.1) % 2 ? 0.85 : 1), 0.06);
      px(t, x, y, c);
    }
  }
  function leaves(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (rnd() < 0.2) continue;
      px(t, x, y, sh([58, 135, 38], 0.65 + rnd() * 0.5));
    }
  }
  function sponge(t) {
    fill(t, [205, 205, 75], 0.12);
    for (let i = 0; i < 16; i++) px(t, (rnd() * 16) | 0, (rnd() * 16) | 0, [150, 150, 40]);
  }
  function glass(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++)
      if (x === 0 || y === 0 || x === 15 || y === 15) px(t, x, y, [215, 235, 245]);
    for (let i = 0; i < 4; i++) px(t, 3 + i, 7 - i, [235, 245, 250]);
    for (let i = 0; i < 3; i++) px(t, 10 + i, 13 - i, [235, 245, 250]);
  }
  function wool(t, c) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++)
      px(t, x, y, vary(sh(c, (x + y) % 4 === 0 ? 0.92 : 1), 0.1));
  }
  function stem(t, top) {
    const g = [50, 125, 30];
    for (let y = top; y < 16; y++) px(t, 7, y, g);
    px(t, 6, 12, g); px(t, 5, 11, g); px(t, 8, 13, g); px(t, 9, 12, g); px(t, 10, 11, g);
  }
  function blob(t, cx, cy, r, c, v) {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++)
      if (x * x + y * y <= r * r + 0.5) px(t, cx + x, cy + y, vary(c, v));
  }
  function dandelion(t) {
    stem(t, 7);
    blob(t, 7, 5, 2, [235, 220, 40], 0.12);
    px(t, 7, 5, [240, 160, 20]);
  }
  function rose(t) {
    stem(t, 7);
    blob(t, 7, 5, 2, [200, 25, 25], 0.15);
    px(t, 7, 5, [120, 10, 10]); px(t, 6, 4, [150, 15, 15]); px(t, 8, 6, [150, 15, 15]);
  }
  function mushroom(t, cap, dots) {
    for (let y = 10; y < 16; y++) for (let x = 7; x <= 8; x++) px(t, x, y, vary([225, 215, 195], 0.05));
    const rows = dots ? [[6, 9], [5, 10], [4, 11], [4, 11], [5, 10]] : [[6, 9], [4, 11], [3, 12]];
    const y0 = 10 - rows.length;
    rows.forEach(([a, b], i) => { for (let x = a; x <= b; x++) px(t, x, y0 + i, vary(cap, 0.1)); });
    if (dots) { px(t, 6, 6, [240, 240, 240]); px(t, 9, 7, [240, 240, 240]); px(t, 5, 8, [240, 240, 240]); px(t, 10, 8, [240, 240, 240]); }
  }
  function sapling(t) {
    for (let y = 9; y < 16; y++) px(t, 7, y, [100, 75, 40]);
    for (let i = 0; i < 60; i++) {
      const x = 2 + ((rnd() * 12) | 0), y = 1 + ((rnd() * 10) | 0);
      const dx = x - 7.5, dy = y - 6;
      if (dx * dx + dy * dy < 22) px(t, x, y, sh([55, 130, 35], 0.7 + rnd() * 0.5));
    }
  }
  function metal(t, c) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let f = 1;
      if (x === 0 || y === 0) f = 1.18; else if (x === 15 || y === 15) f = 0.7;
      else if ((x + y) % 7 === 0) f = 1.07;
      px(t, x, y, vary(sh(c, f), 0.05));
    }
  }
  function brick(t, brickC = [150, 72, 55], mortarC = [175, 165, 155]) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const off = ((y >> 2) & 1) * 4;
      const mortar = (y & 3) === 3 || ((x + off) & 7) === 7;
      px(t, x, y, mortar ? vary(mortarC, 0.06) : vary(brickC, 0.15));
    }
  }
  function tntSide(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let c = vary(x % 4 === 0 ? [170, 40, 30] : [205, 55, 40], 0.08);
      if (y >= 5 && y <= 10) c = vary([228, 228, 228], 0.04);
      px(t, x, y, c);
    }
    const k = [30, 30, 30];
    for (let x = 2; x <= 4; x++) px(t, x, 6, k);
    for (let y = 7; y <= 9; y++) px(t, 3, y, k);
    for (let y = 6; y <= 9; y++) { px(t, 6, y, k); px(t, 9, y, k); }
    px(t, 7, 7, k); px(t, 8, 8, k);
    for (let x = 11; x <= 13; x++) px(t, x, 6, k);
    for (let y = 7; y <= 9; y++) px(t, 12, y, k);
  }
  function tntTop(t) {
    fill(t, [205, 55, 40], 0.1);
    blob(t, 7, 7, 3, [130, 130, 130], 0.1);
    px(t, 7, 7, [20, 20, 20]); px(t, 8, 7, [20, 20, 20]); px(t, 7, 8, [20, 20, 20]); px(t, 8, 8, [20, 20, 20]);
  }
  function bookshelf(t) {
    planks(t);
    const colors = [[150, 30, 30], [40, 60, 150], [40, 110, 40], [130, 90, 30], [110, 40, 120], [170, 140, 50]];
    for (const [y0, y1] of [[2, 6], [9, 13]]) {
      for (let x = 0; x < 16; x += 2) {
        const c = pick(colors), gap = rnd() < 0.35 ? 1 : 0;
        for (let y = y0; y <= y1; y++) for (let xx = x; xx < x + 2; xx++) {
          if (y < y0 + gap) px(t, xx, y, [40, 30, 20]);
          else px(t, xx, y, vary(sh(c, xx === x + 1 ? 0.78 : 1), 0.08));
        }
      }
    }
  }
  function obsidian(t) {
    fill(t, [22, 16, 32], 0.3);
    specks(t, 22, [[55, 38, 85], [40, 28, 60], [70, 50, 105]]);
  }

  // ---- Materiales y adornos nuevos ----
  function blank(t) { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(t, x, y, [0, 0, 0], 0); }
  function sandstoneSide(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let f = 1;
      if (y < 3) f = 1.06; else if (y === 3 || y === 15) f = 0.88; else if (y % 4 === 1 && rnd() < 0.5) f = 0.94;
      px(t, x, y, vary(sh([216, 203, 155], f), 0.05));
    }
  }
  function smooth(t, c, v) { fill(t, c, v); }
  function stoneBrick(t, mossy) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const row = y >> 3, ly = y & 7, lx = (x + (row ? 8 : 0)) & 15;
      let c;
      if (ly === 7 || lx === 15) c = vary([70, 70, 70], 0.1);
      else {
        const f = ly === 0 || lx === 0 ? 1.12 : ly === 6 || lx === 14 ? 0.85 : 1;
        c = vary(sh([122, 122, 122], f), 0.1);
        if (mossy && rnd() < 0.3) c = mix(c, [72, 120, 45], 0.55);
      }
      px(t, x, y, c);
    }
  }
  function quartz(t, top) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const edge = top && (x === 0 || y === 0 || x === 15 || y === 15);
      px(t, x, y, vary(edge ? [214, 208, 200] : [236, 230, 223], 0.03));
    }
  }
  function speckled(t, base, spots) {
    fill(t, base, 0.12);
    specks(t, 40, spots);
  }
  function logSideColor(t, c, birch) {
    for (let x = 0; x < 16; x++) {
      const f = birch ? 1 : (x % 5 === 2 ? 0.72 : x % 3 === 0 ? 0.88 : 1);
      for (let y = 0; y < 16; y++) px(t, x, y, vary(sh(c, f), birch ? 0.05 : 0.14));
    }
    if (birch) for (let i = 0; i < 9; i++) {
      const y = (rnd() * 16) | 0, x = (rnd() * 13) | 0, len = 2 + ((rnd() * 3) | 0);
      for (let k = 0; k < len; k++) px(t, x + k, y, [40, 40, 36]);
    }
  }
  function logTopColor(t, ring, bark) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const dx = x - 7.5, dy = y - 7.5, r = Math.sqrt(dx * dx + dy * dy);
      px(t, x, y, r > 6.6 ? vary(bark, 0.12) : vary(sh(ring, Math.floor(r * 1.1) % 2 ? 0.85 : 1), 0.05));
    }
  }
  function ice(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const streak = (x + y * 2) % 11 === 0 || (x * 2 + y) % 13 === 0;
      px(t, x, y, vary(streak ? [200, 225, 255] : [145, 183, 253], 0.05), 205);
    }
  }
  function gem(t, c) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let f = 1;
      if (x === 0 || y === 0) f = 1.25; else if (x === 15 || y === 15) f = 0.65;
      else if ((x === 3 || x === 12) && y > 2 && y < 13) f = 0.85;
      else if ((y === 3 || y === 12) && x > 2 && x < 13) f = 1.12;
      px(t, x, y, vary(sh(c, f), 0.06));
    }
  }
  function lapis(t) {
    fill(t, [31, 67, 140], 0.15);
    specks(t, 22, [[220, 180, 60], [60, 100, 190]]);
  }
  function prismarine(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++)
      px(t, x, y, vary(pick([[99, 156, 151], [83, 140, 135], [110, 170, 150], [76, 120, 128]]), 0.06));
  }
  function torch(t) {
    blank(t);
    for (let y = 8; y < 16; y++) for (let x = 7; x <= 8; x++) px(t, x, y, vary(x === 7 ? [118, 90, 50] : [92, 70, 38], 0.05));
    const fl = [[255, 240, 150], [255, 205, 70], [245, 140, 30]];
    for (let x = 7; x <= 8; x++) { px(t, x, 5, fl[0]); px(t, x, 6, fl[1]); px(t, x, 7, fl[2]); }
  }
  function glowstone(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const n = Math.sin(x * 1.3 + rnd()) + Math.cos(y * 1.1 + rnd());
      px(t, x, y, n > 0.6 ? vary([255, 235, 160], 0.06) : n > -0.4 ? vary([215, 165, 85], 0.08) : vary([150, 100, 50], 0.1));
    }
  }
  function lanternSide(t) {
    blank(t);
    const frame = [48, 50, 60];
    for (let y = 9; y < 16; y++) for (let x = 5; x <= 10; x++) {
      const border = x === 5 || x === 10 || y === 9 || y === 15;
      px(t, x, y, border ? vary(frame, 0.08) : vary(y < 12 ? [255, 215, 120] : [245, 160, 60], 0.06));
    }
    for (let x = 6; x <= 9; x++) px(t, x, 8, frame);
    px(t, 7, 6, frame); px(t, 8, 6, frame); px(t, 6, 7, frame); px(t, 9, 7, frame);
  }
  function lanternTop(t) {
    blank(t);
    for (let y = 5; y <= 10; y++) for (let x = 5; x <= 10; x++)
      px(t, x, y, (x === 5 || x === 10 || y === 5 || y === 10) ? [48, 50, 60] : [70, 72, 82]);
  }
  function ladder(t) {
    blank(t);
    const c = [130, 98, 55];
    for (let y = 0; y < 16; y++) { px(t, 2, y, vary(c, 0.08)); px(t, 13, y, vary(c, 0.08)); px(t, 3, y, sh(c, 0.8)); px(t, 12, y, sh(c, 0.8)); }
    for (const y of [2, 6, 10, 14]) for (let x = 4; x <= 11; x++) px(t, x, y, vary(c, 0.08));
  }
  function craftingTop(t) {
    planks(t, [150, 112, 70]);
    for (let i = 0; i < 16; i++) { px(t, i, 0, [70, 50, 30]); px(t, i, 15, [70, 50, 30]); px(t, 0, i, [70, 50, 30]); px(t, 15, i, [70, 50, 30]); }
    for (const k of [5, 10]) for (let i = 1; i < 15; i++) { px(t, k, i, [90, 65, 40]); px(t, i, k, [90, 65, 40]); }
  }
  function craftingSide(t) {
    planks(t, [158, 128, 78]);
    for (let x = 0; x < 16; x++) { px(t, x, 0, [110, 80, 45]); px(t, x, 1, [110, 80, 45]); }
    for (let y = 4; y < 12; y++) px(t, 4, y, [120, 120, 120]);
    for (let x = 3; x <= 6; x++) px(t, x, 4, [100, 100, 100]);
    for (let y = 6; y < 13; y++) px(t, 11, y, [96, 70, 40]);
    for (let x = 9; x <= 13; x++) px(t, x, 5, [140, 140, 140]);
  }
  function seaLantern(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const edge = x < 2 || y < 2 || x > 13 || y > 13;
      const core = x > 4 && x < 11 && y > 4 && y < 11;
      px(t, x, y, vary(edge ? [150, 185, 175] : core ? [245, 252, 250] : [200, 228, 220], 0.05));
    }
  }
  function ironBars(t) {
    blank(t);
    for (let y = 0; y < 16; y++) for (const x of [1, 5, 9, 13]) { px(t, x, y, [110, 112, 115]); px(t, x + 1, y, [85, 87, 90]); }
    for (const y of [0, 15]) for (let x = 0; x < 16; x++) px(t, x, y, [100, 102, 105]);
  }
  function door(t, upper) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const frame = x < 2 || x > 13 || y < 2 || y > 13;
      let c = vary(frame ? [130, 98, 58] : [158, 125, 76], 0.08);
      if (!frame && x % 4 === 1) c = sh(c, 0.85);
      px(t, x, y, c);
    }
    if (upper) for (const [x0, y0] of [[3, 3], [9, 3], [3, 9], [9, 9]])
      for (let y = y0; y < y0 + 4; y++) for (let x = x0; x < x0 + 4; x++) px(t, x, y, [0, 0, 0], 0);
    else { px(t, 12, 2, [60, 60, 60]); px(t, 12, 3, [60, 60, 60]); }
  }
  function trapdoor(t) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const frame = x < 2 || x > 13 || y < 2 || y > 13 || x === 7 || x === 8 || y === 7 || y === 8;
      if (frame) px(t, x, y, vary([140, 106, 62], 0.08));
      else px(t, x, y, [0, 0, 0], 0);
    }
  }

  // Copia una casilla entera en otra (para variantes).
  function copyTile(dst, src) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const i = ((Math.floor(src / COLS) * TS + y) * ATLAS + (src % COLS) * TS + x) * 4;
      const j = ((Math.floor(dst / COLS) * TS + y) * ATLAS + (dst % COLS) * TS + x) * 4;
      d[j] = d[i]; d[j + 1] = d[i + 1]; d[j + 2] = d[i + 2]; d[j + 3] = d[i + 3];
    }
  }
  function getPx(t, x, y) {
    const i = ((Math.floor(t / COLS) * TS + (y & 15)) * ATLAS + (t % COLS) * TS + (x & 15)) * 4;
    return [d[i], d[i + 1], d[i + 2], d[i + 3]];
  }

  // Herramientas de dibujo que reciben las texturas registradas con newTile() (blocks-modern.js).
  const api = {
    px, getPx, fill, specks, vary, sh, mix, pick, rand: () => rnd(), blank, copyTile,
    stone, dirt, grassTop, grassSide, cobble, planks, bedrock, sand, gravel, ore, logSide, logTop, leaves,
    glass, wool, blob, stem, metal, brick, smooth, stoneBrick, quartz, speckled, logSideColor, logTopColor,
    ice, gem, torch, door, trapdoor, ladder, sandstoneSide,
  };

  function build() {
    const img = ctx.createImageData(ATLAS, ATLAS);
    d = img.data;
    rnd = mulberry32(20090517);
    stone(T.STONE); grassTop(T.GRASS_TOP); grassSide(T.GRASS_SIDE); dirt(T.DIRT);
    cobble(T.COBBLE, false); planks(T.PLANKS); sapling(T.SAPLING); bedrock(T.BEDROCK);
    water(T.WATER); lava(T.LAVA); sand(T.SAND); gravel(T.GRAVEL);
    ore(T.GOLD_ORE, [250, 215, 70]); ore(T.IRON_ORE, [215, 175, 145]); ore(T.COAL_ORE, [35, 35, 35]);
    logSide(T.LOG_SIDE); logTop(T.LOG_TOP); leaves(T.LEAVES); sponge(T.SPONGE); glass(T.GLASS);
    for (let i = 0; i < 16; i++) wool(T.WOOL0 + i, WOOL_COLORS[i]);
    dandelion(T.DANDELION); rose(T.ROSE);
    mushroom(T.BROWN_MUSHROOM, [150, 110, 80], false); mushroom(T.RED_MUSHROOM, [205, 40, 40], true);
    metal(T.GOLD_BLOCK, [245, 205, 55]); metal(T.IRON_BLOCK, [215, 215, 215]); brick(T.BRICK);
    tntSide(T.TNT_SIDE); tntTop(T.TNT_TOP); fill(T.TNT_BOTTOM, [190, 50, 38], 0.1);
    bookshelf(T.BOOKSHELF); cobble(T.MOSSY, true); obsidian(T.OBSIDIAN);
    sandstoneSide(T.SANDSTONE_SIDE); smooth(T.SANDSTONE_TOP, [222, 210, 162], 0.05); smooth(T.SANDSTONE_BOTTOM, [205, 192, 145], 0.08);
    stoneBrick(T.STONE_BRICK, false); stoneBrick(T.MOSSY_STONE_BRICK, true);
    quartz(T.QUARTZ_SIDE, false); quartz(T.QUARTZ_TOP, true);
    speckled(T.GRANITE, [154, 106, 89], [[180, 130, 110], [120, 80, 70], [200, 160, 150]]);
    speckled(T.DIORITE, [190, 190, 192], [[120, 120, 120], [230, 230, 230], [90, 90, 92]]);
    speckled(T.ANDESITE, [136, 136, 138], [[160, 160, 162], [110, 110, 112]]);
    planks(T.BIRCH_PLANKS, [196, 178, 123]); planks(T.SPRUCE_PLANKS, [115, 85, 49]);
    logSideColor(T.BIRCH_LOG, [216, 215, 210], true); logTopColor(T.BIRCH_LOG_TOP, [196, 178, 123], [216, 215, 210]);
    logSideColor(T.SPRUCE_LOG, [62, 42, 22], false); logTopColor(T.SPRUCE_LOG_TOP, [115, 85, 49], [62, 42, 22]);
    smooth(T.TERRACOTTA, [152, 94, 67], 0.06); smooth(T.SNOW, [240, 250, 252], 0.03); ice(T.ICE);
    gem(T.DIAMOND_BLOCK, [98, 220, 215]); gem(T.EMERALD_BLOCK, [42, 190, 87]); lapis(T.LAPIS_BLOCK);
    smooth(T.CLAY, [160, 166, 179], 0.05); brick(T.NETHER_BRICK, [48, 24, 28], [26, 12, 16]); prismarine(T.PRISMARINE);
    for (let i = 0; i < 16; i++) smooth(T.CONCRETE0 + i, CONCRETE_COLORS[i], 0.04);
    torch(T.TORCH); glowstone(T.GLOWSTONE); lanternSide(T.LANTERN_SIDE); lanternTop(T.LANTERN_TOP); ladder(T.LADDER);
    craftingTop(T.CRAFTING_TOP); craftingSide(T.CRAFTING_SIDE); seaLantern(T.SEA_LANTERN); ironBars(T.IRON_BARS);
    door(T.DOOR_LOWER, false); door(T.DOOR_UPPER, true); trapdoor(T.TRAPDOOR);
    for (const e of EXTRA_TILES) for (let k = 0; k < e.frames; k++) e.painter(api, e.t + k, k);
    ctx.putImageData(img, 0, 0);

    const e = 0.016 / COLS; // el mismo margen en píxeles sea cual sea el tamaño del atlas
    for (let t = 0; t < COLS * COLS; t++) {
      const col = t % COLS, row = Math.floor(t / COLS);
      UVS[t] = [col / COLS + e, 1 - (row + 1) / COLS + e, (col + 1) / COLS - e, 1 - row / COLS - e];
    }

    texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
  }

  function tileCanvas(t) {
    const c = document.createElement('canvas');
    c.width = c.height = TS;
    c.getContext('2d').drawImage(canvas, (t % COLS) * TS, Math.floor(t / COLS) * TS, TS, TS, 0, 0, TS, TS);
    return c;
  }

  // Icono 3D renderizado con WebGL (sirve para cualquier forma, p. ej. escaleras).
  let iconGL = null;
  function icon3d(id) {
    if (!iconGL) {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const renderer = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true });
      renderer.setClearColor(0x000000, 0);
      const k = 0.8;
      const cam = new THREE.OrthographicCamera(-k, k, k, -k, 0.1, 10);
      cam.position.set(1.84, 1.5, 1.84);
      cam.lookAt(0, 0, 0);
      const mat = new THREE.MeshBasicMaterial({ map: texture, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
      iconGL = { renderer, scene: new THREE.Scene(), cam, mat };
    }
    const mesh = new THREE.Mesh(buildItemGeometry(id), iconGL.mat);
    iconGL.scene.add(mesh);
    iconGL.renderer.render(iconGL.scene, iconGL.cam);
    const url = iconGL.renderer.domElement.toDataURL();
    iconGL.scene.remove(mesh);
    mesh.geometry.dispose();
    return url;
  }

  // Icono del bloque (dataURL), usado en la barra rápida y el inventario.
  function icon(id) {
    if (iconCache[id]) return iconCache[id];
    if (BLOCKS[id].shape !== 'cross' && !BLOCKS[id].flatIcon) {
      try { return (iconCache[id] = icon3d(id)); } catch (e) { console.warn('Icono 3D no disponible', e); }
    }
    const S = 48;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    const def = BLOCKS[id];
    const src = (t) => [(t % COLS) * TS, Math.floor(t / COLS) * TS];
    if (def.shape === 'cross' || def.flatIcon) {
      const [sx, sy] = src(def.tex[4]);
      g.drawImage(canvas, sx, sy, TS, TS, 4, 4, 40, 40);
    } else {
      const faces = [
        { t: def.tex[2], o: [0, S / 4], u: [S / 2, -S / 4], v: [S / 2, S / 4], shade: 0 },
        { t: def.tex[4], o: [0, S / 4], u: [S / 2, S / 4], v: [0, S / 2], shade: 0.22 },
        { t: def.tex[0], o: [S / 2, S / 2], u: [S / 2, -S / 4], v: [0, S / 2], shade: 0.42 },
      ];
      for (const f of faces) {
        const [sx, sy] = src(f.t);
        g.setTransform(f.u[0] / TS, f.u[1] / TS, f.v[0] / TS, f.v[1] / TS, f.o[0], f.o[1]);
        g.drawImage(canvas, sx, sy, TS, TS, 0, 0, TS, TS);
        if (f.shade) {
          g.globalCompositeOperation = 'source-atop';
          g.fillStyle = `rgba(0,0,0,${f.shade})`;
          g.fillRect(0, 0, TS, TS);
          g.globalCompositeOperation = 'source-over';
        }
      }
    }
    return (iconCache[id] = c.toDataURL());
  }

  return {
    build, tileCanvas, icon, canvas, UVS, COLS,
    get texture() { return texture; },
  };
})();
