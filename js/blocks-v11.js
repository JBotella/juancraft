'use strict';

// =====================================================================
//  Paquete de la versión 11: plantas de maceta (bajas, altas y muy altas), macetas nuevas (grande, de piedra,
//  blanca, jardinera y colgante), enredaderas de pared, tejados de pizarra azul imperial y de metal (bronce,
//  oro, cobre, verdín y zinc) y remates de metal para coronar tejados y torres.
//
//  Va después de blocks-v10.js y todo lo que crea lleva identificadores nuevos al final: los bloques de antes
//  conservan su número y las partidas no cambian. Añadir siempre al final.
//
//  Al final del archivo están las pasadas que repasan todos los bloques (cosas de pared, lo que cuelga, lo que
//  se apoya sobre losas y buildBlockTables); estaban al final de blocks-v10.js y se han movido aquí para que
//  también valgan para lo nuevo.
// =====================================================================

const V11 = { plants: [], potted: [], containers: [], hanging: 0, vines: [], roofs: [], finials: [] };

// ---------- Lienzo para dibujar plantas más altas que un bloque ----------
// Una planta de n bloques de alto se dibuja en un lienzo de 16 x 16n píxeles (y = 0 arriba, el suelo abajo del todo).
// De ahí salen n casillas (una por cada bloque de alto, de abajo arriba) y el icono, que es la planta entera reducida.
// Los colores se eligen aquí con un generador propio con semilla (el nombre de la planta): cada planta sale igual siempre.
const rng11 = (seed) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const hash11 = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; };

// S: resolución (1, 2 o 3). Las formas se dibujan siempre en las mismas coordenadas (16 de ancho y 16n de alto), pero el
// lienzo tiene S x S píxeles por cada una: las manchas de hojas, los tallos y las flores salen con S veces más detalle (no
// más gordos). Las plantas que crecen al apilarlas se dibujan así otra vez para cada tamaño (BIGCROSS_LEVELS, más abajo).
// La colocación de todo (r) no depende de S: la planta es la misma a cualquier tamaño; el grano fino usa otro sorteo (r2).
function plantCanvas(n, seed, S = 1) {
  const W = 16, H = 16 * n, PW = W * S, PH = H * S, r = rng11(seed), r2 = rng11(seed ^ 0x9e3779b9), pix = new Array(PW * PH).fill(null);
  const shade = (c, f) => c.map((v) => Math.max(0, Math.min(255, Math.round(v * f))));
  const vary = (c, k = 0.12) => shade(c, 1 - k + r2() * 2 * k);
  // Un píxel del lienzo de verdad (px, py en píxeles de S).
  const dot = (px, py, c) => { if (c && px >= 0 && px < PW && py >= 0 && py < PH) pix[py * PW + px] = c; };
  const C = {
    W, H, PW, PH, S, B: H - 1, n, r, pix, shade, vary,
    // Un "píxel" de las coordenadas de dibujo: un cuadrado de S x S.
    set(x, y, c) { const X = Math.round(x) * S, Y = Math.round(y) * S; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) dot(X + i, Y + j, c); },
    has(x, y) { const X = Math.round(x) * S, Y = Math.round(y) * S; return X >= 0 && X < PW && Y >= 0 && Y < PH && !!pix[Y * PW + X]; },
    // Línea de (x0, y0) a (x1, y1); c puede ser un color o una función de t (0 al principio, 1 al final). Con S > 1, más
    // fina que un "píxel" (un poco más de la mitad): así se ven tallos y ramas finos.
    line(x0, y0, x1, y1, c, th = 1) {
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 1.5 * S));
      const bw = Math.max(1, Math.round(S * 0.6)) * (th > 1 ? 2 : 1);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, col = typeof c === 'function' ? c(t) : c;
        const X = Math.round((x0 + (x1 - x0) * t) * S), Y = Math.round((y0 + (y1 - y0) * t) * S);
        for (let j = 0; j < bw; j++) for (let k = 0; k < bw; k++) dot(X + k, Y - j, col);
        if (th > 2) for (let k = 0; k < bw; k++) dot(X + k, Y - bw, col);
      }
    },
    // Curva (de Bézier, con un punto de control).
    curve(x0, y0, cx, cy, x1, y1, c, th = 1) {
      const steps = 24;
      let px = x0, py = y0;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps, u = 1 - t;
        const x = u * u * x0 + 2 * u * t * cx + t * t * x1, y = u * u * y0 + 2 * u * t * cy + t * t * y1;
        C.line(px, py, x, y, typeof c === 'function' ? () => c(t) : c, th);
        px = x; py = y;
      }
    },
    // Mancha de hojas: elipse rellena (no del todo), más clara arriba. Píxel a píxel del lienzo de verdad: con S > 1, hojas
    // más menudas.
    blob(cx, cy, rx, ry, c, fill = 0.88) {
      for (let Y = Math.floor((cy - ry) * S); Y <= Math.ceil((cy + ry) * S); Y++) for (let X = Math.floor((cx - rx) * S); X <= Math.ceil((cx + rx) * S); X++) {
        const x = (X + 0.5) / S - 0.5, y = (Y + 0.5) / S - 0.5, d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        if (d <= 1 && r2() < fill) dot(X, Y, vary(shade(c, 1.15 - 0.3 * ((y - cy) / ry + 1) / 2), 0.1));
      }
    },
    // Flor: pétalos alrededor de su centro (el ojo), redonda; más grande con big. Con S > 1, con su forma.
    flower(x, y, c, eye, big = false) {
      const p = vary(c, 0.08), rr = big ? 1.75 : 1.25, cx = Math.round(x), cy = Math.round(y);
      for (let Y = Math.floor((cy - rr) * S); Y <= Math.ceil((cy + rr + 1) * S); Y++) for (let X = Math.floor((cx - rr) * S); X <= Math.ceil((cx + rr + 1) * S); X++) {
        const dx = (X + 0.5) / S - (cx + 0.5), dy = (Y + 0.5) / S - (cy + 0.5), d = Math.hypot(dx, dy);
        if (d > rr || (!big && Math.abs(dx) > 0.5 && Math.abs(dy) > 0.5 && S === 1)) continue;   // a 1x, en cruz (como antes)
        dot(X, Y, d < 0.5 && eye ? eye : shade(p, dy < -0.3 ? 1.1 : dy > 0.3 ? 0.85 : 1));
      }
    },
  };
  return C;
}

// Casillas de un lienzo (plantCanvas) de cualquier resolución, de 16 x 16 píxeles del lienzo de verdad: grid[fila][columna],
// con la fila 0 abajo del todo.
function canvasTiles(C) {
  const cols = C.PW / 16, rows = C.PH / 16, grid = [];
  for (let k = 0; k < rows; k++) {
    const row = [];
    for (let c = 0; c < cols; c++) {
      // Un trozo sin nada de planta no se crea (null: no se dibuja).
      let any = false;
      for (let y = 0; y < 16 && !any; y++) for (let x = 0; x < 16 && !any; x++) any = !!C.pix[(C.PH - 16 * (k + 1) + y) * C.PW + c * 16 + x];
      row.push(!any ? null : newTile((a, t) => {
      a.blank(t);
      const y0 = C.PH - 16 * (k + 1), x0 = c * 16;
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = C.pix[(y0 + y) * C.PW + x0 + x]; if (v) a.px(t, x, y, v); }
    }));
    }
    grid.push(row);
  }
  return { cols, rows, grid };
}

const C11 = {
  leaf: [62, 128, 48], dark: [36, 90, 38], stem: [74, 118, 46], bark: [98, 74, 54], wood: [120, 88, 56],
};

// ---------- Formas de planta ----------
// Cada una dibuja en el lienzo C. o: opciones (colores, tamaños).
const DRAW11 = {
  // Mata redonda con flores (geranios, petunias, hortensias...) o sin ellas (albahaca, hierbabuena).
  bush(C, o) {
    const { r, B, H } = C, h = o.h || 12, w = o.w || 13, cy = B - (o.lift || 0) - h * 0.55;
    for (let i = 0; i < 5; i++) C.line(8 + (r() - 0.5) * 2, B, 8 + (r() - 0.5) * w * 0.7, cy + (r() - 0.5) * h * 0.3, o.stem || C11.stem);
    for (let i = 0; i < (o.blobs || 9); i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r());
      C.blob(8 + Math.cos(a) * d * (w / 2 - 2), cy + Math.sin(a) * d * (h / 2 - 2), 2 + r() * 1.4, 1.6 + r() * 1.1, o.leaf || C11.leaf, 0.92);
    }
    if (o.flower) for (let i = 0; i < (o.flowers || 6); i++) {
      const a = -Math.PI * (0.1 + r() * 0.8), d = 0.3 + r() * 0.7;
      const x = 8 + Math.cos(a) * d * (w / 2 - 1.5), y = cy + Math.sin(a) * d * (h / 2 - 1);
      if (o.ball) C.blob(x, y, o.ball, o.ball * 0.85, o.flower, 0.95);
      else C.flower(x, y, o.flower, o.eye, o.big);
    }
    if (o.roses) for (let i = 0; i < o.roses; i++) {
      const x = 3 + r() * 10, y = Math.max(1, cy - h * 0.45) + r() * h * 0.8;
      C.blob(x, y, 1.3, 1.1, o.rose, 1); C.set(x, y, C.shade(o.rose, 0.7));
    }
    void H;
  },
  // Hojas largas que salen del suelo en abanico (sansevieria, aloe, agave, aspidistra, romero).
  blades(C, o) {
    const { r, B } = C, n = o.count || 9;
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      const ang = -Math.PI / 2 + (t - 0.5) * (o.spread || 1.6) + (r() - 0.5) * 0.2;
      const len = (o.len || 10) * (0.7 + r() * 0.3) * (1 - Math.abs(t - 0.5) * (o.shorter || 0.5));
      const x0 = 8 + (t - 0.5) * (o.base || 3), x1 = x0 + Math.cos(ang) * len, y1 = B + Math.sin(ang) * len;
      const bend = o.droop || 0;
      const leaf = o.leaf || C11.leaf;
      const col = (tt) => {
        let c = C.shade(leaf, 0.8 + tt * 0.35);
        if (o.bands && Math.floor(tt * len) % 3 === 0) c = C.shade(c, 0.7);
        if (o.spots && r() < 0.2) c = C.shade(c, 1.4);
        if (o.tip && tt > 0.92) c = o.tip;
        return C.vary(c, 0.05);
      };
      C.curve(x0, B, x0 + (x1 - x0) * 0.4, B - len * 0.6, x1, y1 + bend, col, o.thick || 1);
      if (o.edge) C.curve(x0 + 1, B, x0 + 1 + (x1 - x0) * 0.4, B - len * 0.6, x1 + 1, y1 + bend, o.edge);
      if (o.bloom && r() < 0.5) C.set(x1, y1 + bend - 1, o.bloom);
    }
  },
  // Roseta baja de hojas gruesas (suculenta).
  rosette(C, o) {
    const { B } = C;
    for (let layer = 0; layer < 4; layer++) {
      const n = 6 - layer, wd = 6.5 - layer * 1.4, y = B - 1 - layer * 1.6;
      for (let i = 0; i < n; i++) {
        const x = 8 + (n === 1 ? 0 : (i / (n - 1) - 0.5) * 2 * wd);
        C.blob(x, y, 1.6, 2, C.shade(o.leaf, 0.85 + layer * 0.1), 1);
        C.set(x, y - 2, o.tip);
      }
    }
  },
  // Cactus redondo.
  cactusBall(C, o) {
    const { B } = C, cy = B - 4.5;
    for (let y = Math.floor(cy - 4.5); y <= B; y++) for (let x = 3; x <= 12; x++) {
      const d = ((x - 7.5) / 4.6) ** 2 + ((y - cy) / 4.6) ** 2;
      if (d > 1) continue;
      let c = C.shade(o.leaf, 1.1 - 0.25 * d - ((x & 1) ? 0.12 : 0));
      if ((x + y * 3) % 5 === 0) c = [235, 230, 210];
      C.set(x, y, C.vary(c, 0.05));
    }
    if (o.flower) { C.flower(7.5, cy - 4.5, o.flower, [250, 220, 90]); }
  },
  // Cactus en columna con brazos.
  cactusCol(C, o) {
    const { B, H } = C, top = 2;
    const body = (x0, x1, y0, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) C.set(x, y, C.vary(C.shade(o.leaf, x === x0 ? 0.8 : x === x1 ? 0.75 : (x - x0) === 1 ? 1.15 : 1), 0.05)); };
    body(6, 9, top, B);
    const la = Math.round(H * 0.5), ra = Math.round(H * 0.35);
    body(3, 5, la, la + 2); body(2, 4, la - 9, la + 2);
    body(10, 12, ra, ra + 2); body(11, 13, ra - 7, ra + 2);
    for (let y = top; y < B; y += 3) { C.set(6, y, [235, 230, 210]); C.set(9, y + 1, [235, 230, 210]); }
    C.set(7, top - 1, C.shade(o.leaf, 0.9)); C.set(8, top - 1, C.shade(o.leaf, 0.9));
  },
  // Árbol: tronco y copa (redonda, de olivo, con fruta, en bola de topiaria o en pisos de bonsái).
  tree(C, o) {
    const { r, B, H } = C, crownH = o.crownH || H * 0.5, top = o.top || 1, cy = top + crownH / 2;
    const tw = o.trunkW || 2;
    let x = 8;
    for (let y = B; y >= cy; y--) {
      if (o.twist && r() < 0.3) x += r() < 0.5 ? -1 : 1;
      x = Math.max(6, Math.min(10, x));
      for (let k = 0; k < tw; k++) C.set(x + k - (tw >> 1), y, C.vary(C.shade(o.bark || C11.bark, k ? 0.85 : 1.05), 0.1));
    }
    if (o.sphere) {
      for (let y = Math.floor(cy - crownH / 2); y <= cy + crownH / 2; y++) for (let xx = 0; xx < 16; xx++) {
        const d = ((xx - 7.5) / (o.rx || 6.5)) ** 2 + ((y - cy) / (crownH / 2)) ** 2;
        if (d <= 1 && r() < 0.96) C.set(xx, y, C.vary(C.shade(o.leaf, 1.2 - 0.35 * ((y - cy) / crownH + 0.5) - 0.15 * d), 0.1));
      }
    } else if (o.tiers) {
      for (let i = 0; i < o.tiers; i++) C.blob(5 + i * 3 + (i & 1 ? 1 : -1), top + 2 + i * 3, 3.2, 1.5, o.leaf, 0.95);
    } else {
      for (let i = 0; i < (o.blobs || 14); i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r());
        C.blob(8 + Math.cos(a) * d * ((o.rx || 7) - 2), cy + Math.sin(a) * d * (crownH / 2 - 2), 2.2 + r() * 1.5, 1.8 + r() * 1.2, o.leaf, o.sparse ? 0.6 : 0.9);
      }
      // Ramas que se ven entre las hojas.
      for (let i = 0; i < 3; i++) C.line(8, cy + crownH * 0.25, 8 + (r() - 0.5) * 10, cy - crownH * 0.2 + r() * crownH * 0.3, o.bark || C11.bark);
      for (let i = 0; i < 3; i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r());
        C.blob(8 + Math.cos(a) * d * ((o.rx || 7) - 2), cy + Math.sin(a) * d * (crownH / 2 - 2), 2, 1.6, o.leaf, 0.8);
      }
    }
    if (o.fruit) for (let i = 0; i < (o.fruits || 9); i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.9;
      const fx = 8 + Math.cos(a) * d * ((o.rx || 7) - 1.5), fy = cy + Math.sin(a) * d * (crownH / 2 - 1.5);
      C.set(fx, fy, C.vary(o.fruit, 0.08)); C.set(fx + 1, fy, C.shade(o.fruit, 0.85));
    }
  },
  // Ciprés: llama estrecha y alta.
  cypress(C, o) {
    const { r, B } = C, top = 1, bot = B - 3, maxW = o.w || 3.4;
    for (let y = top; y <= bot; y++) {
      const t = (y - top) / (bot - top), hw = 0.6 + maxW * Math.sin(Math.PI * Math.pow(t, 0.7)) ** 0.8;
      for (let x = 0; x < 16; x++) if (Math.abs(x - 7.5) <= hw && r() < 0.93) C.set(x, y, C.vary(C.shade(o.leaf, 1.12 - Math.abs(x - 7.5) / hw * 0.3), 0.12));
    }
    for (let y = bot + 1; y <= B; y++) { C.set(7, y, C11.bark); C.set(8, y, C.shade(C11.bark, 0.8)); }
  },
  // Boj recortado en espiral.
  spiral(C, o) {
    const { r, B } = C, top = 1, bot = B - 3;
    for (let y = top; y <= bot; y++) {
      const t = (y - top) / (bot - top), hw = 1 + 6 * t;
      for (let x = 0; x < 16; x++) {
        if (Math.abs(x - 7.5) > hw) continue;
        const band = ((y + (x - 7.5) * 0.7) % 7 + 7) % 7;
        if (band < 1.6) continue;
        C.set(x, y, C.vary(C.shade(o.leaf, band < 2.6 ? 0.7 : 1.1 - Math.abs(x - 7.5) / hw * 0.3), 0.1));
      }
      void r;
    }
    for (let y = bot + 1; y <= B; y++) C.set(7.5, y, C11.bark);
  },
  // Palmera de interior (kentia): tallos finos que se abren en hojas que caen.
  palm(C, o) {
    const { r, B, H } = C;
    for (let i = 0; i < (o.stems || 5); i++) {
      const tx = 2 + r() * 12, ty = 2 + r() * H * 0.35, x0 = 7 + r() * 2;
      C.curve(x0, B, x0, ty + (B - ty) * 0.4, tx, ty, C11.stem);
      const dir = tx < 8 ? -1 : 1;
      for (const side of [dir, -dir * 0.6]) {
        let px = tx, py = ty;
        for (let s = 1; s <= 9; s++) {
          const nx = tx + side * s * 0.9, ny = ty - s * 0.5 + s * s * 0.09;
          C.line(px, py, nx, ny, C.shade(o.leaf, 0.9));
          C.line(nx, ny, nx - side * 0.5, ny + 2.2, C.vary(o.leaf, 0.12));
          C.line(nx, ny, nx + side * 0.8, ny + 1.6, C.vary(C.shade(o.leaf, 1.1), 0.12));
          px = nx; py = ny;
        }
      }
    }
  },
  // Tronco (o troncos) con un penacho de hojas en punta arriba (yuca, drácena).
  tufts(C, o) {
    const { r, B, H } = C;
    for (let i = 0; i < (o.trunks || 1); i++) {
      const x = (o.trunks || 1) === 1 ? 8 : 4 + i * (8 / ((o.trunks || 1) - 1)) + (r() - 0.5);
      const topY = Math.round(H * (o.top || 0.4) + (r() - 0.3) * H * 0.18);
      const tw = o.trunkW || 1;
      for (let y = B; y >= topY; y--) for (let k = 0; k < tw; k++) C.set(x + k, y + (i ? 0 : 0), C.vary(C.shade(o.bark || C11.bark, (y % 3 ? 1 : 0.8) * (k ? 0.85 : 1)), 0.08));
      for (let k = 0; k < (o.leaves || 11); k++) {
        const ang = -Math.PI * (0.05 + 0.9 * k / ((o.leaves || 11) - 1)) + (r() - 0.5) * 0.15, len = (o.len || 5) * (0.7 + r() * 0.4);
        const col = (tt) => C.vary(o.edge && tt > 0.5 && k % 2 ? o.edge : C.shade(o.leaf, 0.85 + tt * 0.3), 0.06);
        C.line(x, topY, x + Math.cos(ang) * len, topY + Math.sin(ang) * len + (o.droop ? Math.abs(Math.cos(ang)) * 2 : 0), col);
      }
    }
  },
  // Cañas de bambú.
  bamboo(C, o) {
    const { r, B, H } = C;
    for (let i = 0; i < (o.canes || 4); i++) {
      const x = 4 + i * (8 / Math.max(1, (o.canes || 4) - 1)) + Math.round(r() - 0.5);
      const top = Math.round(1 + r() * H * 0.25);
      for (let y = B; y >= top; y--) {
        const node = (y + i * 2) % 6 === 0;
        C.set(x, y, C.vary(C.shade(o.leaf, node ? 0.7 : 1.08), 0.05)); C.set(x + 1, y, C.vary(C.shade(o.leaf, node ? 0.6 : 0.85), 0.05));
        if (node && y < B - 3 && r() < 0.6) {
          const d = r() < 0.5 ? -1 : 1;
          C.line(x + (d > 0 ? 2 : -1), y - 1, x + (d > 0 ? 2 : -1) + d * 3, y - 2.5, C.vary(o.leafy || [96, 160, 60], 0.12));
          C.line(x + (d > 0 ? 2 : -1), y - 1, x + (d > 0 ? 2 : -1) + d * 2.5, y - 0.5, C.vary(o.leafy || [96, 160, 60], 0.12));
        }
      }
    }
  },
  // Monstera: hojas grandes con cortes, en tallos que salen del suelo.
  monstera(C, o) {
    const { r, B, H } = C;
    for (let i = 0; i < 7; i++) {
      const cx = 3 + r() * 10, cy = B - H * (0.25 + r() * 0.6), rx = 3.2 + r(), ry = 2.6 + r() * 0.6;
      C.curve(8 + (r() - 0.5) * 2, B, 8, cy + (B - cy) * 0.3, cx, cy + ry * 0.5, C11.stem);
      for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const dx = (x - cx) / rx, dy = (y - cy) / ry, d = dx * dx + dy * dy;
        if (d > 1) continue;
        if (d > 0.35 && Math.abs((x - cx) * 0.9 + (y - cy)) % 3 < 0.9) continue;     // cortes de la hoja
        if (Math.abs(x - cx) < 0.5) { C.set(x, y, C.shade(o.leaf, 1.25)); continue; } // nervio
        C.set(x, y, C.vary(C.shade(o.leaf, 1.12 - dy * 0.18), 0.08));
      }
    }
  },
  // Ave del paraíso: hojas en pala sobre tallos largos y flores naranjas y azules.
  strelitzia(C, o) {
    const { r, B, H } = C;
    for (let i = 0; i < 6; i++) {
      const cx = 3 + r() * 10, cy = B - H * (0.35 + r() * 0.5);
      C.line(8 + (r() - 0.5) * 2, B, cx, cy + 3, C11.stem);
      C.blob(cx, cy, 1.6, 3.6, o.leaf, 1);
      for (let y = cy - 3; y < cy + 3; y++) C.set(cx, y, C.shade(o.leaf, 1.25));
    }
    for (let i = 0; i < 2; i++) {
      const fx = 5 + i * 6, fy = B - H * (0.6 + i * 0.12);
      C.line(fx, fy, fx, B, C11.stem);
      C.line(fx - 2, fy, fx + 2, fy + 0.5, [60, 110, 70]);
      for (let k = 0; k < 4; k++) C.line(fx - 1 + k * 0.6, fy - 0.5, fx - 2 + k * 1.3, fy - 3 - (k & 1), C.vary([245, 140, 30], 0.08));
      C.line(fx + 1, fy - 1, fx + 3, fy - 2, [70, 80, 200]);
    }
  },
  // Papiro: tallos finos con un plumero de hojas arriba.
  papyrus(C, o) {
    const { r, B, H } = C;
    for (let i = 0; i < 6; i++) {
      const tx = 2 + r() * 12, ty = 2 + r() * H * 0.4;
      C.curve(7 + r() * 2, B, 8, ty + (B - ty) * 0.5, tx, ty, C.shade(o.leaf, 0.85));
      for (let k = 0; k < 9; k++) {
        const a = -Math.PI * (k / 8), l = 2.5 + r() * 1.5;
        C.line(tx, ty, tx + Math.cos(a) * l, ty + Math.sin(a) * l * 0.6 + 1.2, C.vary(C.shade(o.leaf, 1.15), 0.12));
      }
    }
  },
  // Colgante: una mata arriba y tallos que caen (hiedra, potos, cinta, helecho de Boston).
  trailing(C, o) {
    const { r } = C;
    C.blob(8, 4.5, 6.5, 3.2, o.leaf, 0.95);
    for (let i = 0; i < (o.strands || 7); i++) {
      let x = 2 + r() * 12, y = 5 + r() * 2;
      const end = 10 + r() * 5.5, dir = x < 8 ? -1 : 1;
      while (y < end) {
        const nx = x + dir * (o.fern ? 0.5 : (r() - 0.5) * 0.8), ny = y + 1;
        C.line(x, y, nx, ny, C.shade(o.leaf, 0.75));
        if (o.fern) { C.set(nx - 1, ny - 0.5, C.vary(C.shade(o.leaf, 1.1), 0.1)); C.set(nx + 1, ny - 0.5, C.vary(C.shade(o.leaf, 1.1), 0.1)); }
        else if (o.blade) { if ((ny | 0) % 2) C.set(nx + dir, ny, o.stripe || C.shade(o.leaf, 1.3)); }
        else if ((ny | 0) % 2 === 0) {
          const s = (ny | 0) % 4 ? 1 : -1;
          C.set(nx + s, ny, C.vary(o.leaf, 0.1)); C.set(nx + s, ny + 1, C.vary(C.shade(o.leaf, 0.85), 0.1));
          if (o.vari && r() < 0.4) C.set(nx + s, ny, o.vari);
        }
        x = nx; y = ny;
      }
    }
    if (o.vari) for (let i = 0; i < 10; i++) C.set(3 + r() * 10, 2 + r() * 5, C.vary(o.vari, 0.08));
    if (o.stripe && o.blade) for (let i = 0; i < 10; i++) C.set(3 + r() * 10, 2 + r() * 5, o.stripe);
  },
};

// ---------- Las plantas ----------
// [nombre, bloques de alto, forma, opciones]. Las colgantes (trailing) caen por fuera de la maceta colgante.
const PLANT11_LIST = [
  // Bajas: caben en un bloque.
  ['Geranio rojo', 1, 'bush', { leaf: [64, 124, 46], flower: [222, 38, 40], flowers: 7, h: 11 }],
  ['Geranio rosa', 1, 'bush', { leaf: [64, 124, 46], flower: [238, 112, 156], flowers: 7, h: 11 }],
  ['Begonia', 1, 'bush', { leaf: [92, 104, 46], flower: [240, 120, 140], flowers: 10, h: 9, w: 13 }],
  ['Petunia', 1, 'bush', { leaf: [70, 135, 50], flower: [150, 48, 172], eye: [90, 20, 100], big: true, flowers: 6, h: 9 }],
  ['Pensamiento', 1, 'bush', { leaf: [58, 118, 44], flower: [110, 62, 170], eye: [245, 205, 50], big: true, flowers: 5, h: 8, w: 12 }],
  ['Violeta africana', 1, 'bush', { leaf: [46, 96, 44], flower: [148, 86, 205], eye: [245, 220, 60], flowers: 6, h: 7, w: 13 }],
  ['Crisantemo amarillo', 1, 'bush', { leaf: [58, 112, 42], flower: [242, 192, 40], eye: [200, 140, 20], big: true, flowers: 7, h: 11 }],
  ['Hortensia azul', 1, 'bush', { leaf: [60, 120, 52], flower: [112, 142, 222], ball: 2.4, flowers: 5, h: 13, w: 15 }],
  ['Hortensia rosa', 1, 'bush', { leaf: [60, 120, 52], flower: [232, 142, 182], ball: 2.4, flowers: 5, h: 13, w: 15 }],
  ['Albahaca', 1, 'bush', { leaf: [88, 168, 56], blobs: 12, h: 11, w: 12 }],
  ['Hierbabuena', 1, 'bush', { leaf: [78, 150, 72], blobs: 12, h: 10, w: 14 }],
  ['Romero', 1, 'blades', { leaf: [92, 128, 94], count: 13, len: 12, spread: 1.0, shorter: 0.3, bloom: [130, 150, 230] }],
  ['Suculenta', 1, 'rosette', { leaf: [118, 160, 140], tip: [200, 110, 130] }],
  ['Aloe vera', 1, 'blades', { leaf: [98, 150, 90], count: 9, len: 11, spread: 2.2, thick: 2, spots: true }],
  ['Agave', 1, 'blades', { leaf: [112, 150, 150], count: 9, len: 10, spread: 2.6, thick: 2, tip: [110, 70, 40] }],
  ['Cactus de bola', 1, 'cactusBall', { leaf: [62, 128, 70], flower: [235, 90, 150] }],
  ['Bonsái', 1, 'tree', { leaf: [54, 112, 48], bark: [92, 68, 50], tiers: 3, trunkW: 2, twist: true, crownH: 9, top: 1 }],
  ['Hiedra colgante', 1, 'trailing', { leaf: [46, 100, 40] }, true],
  ['Potos', 1, 'trailing', { leaf: [92, 160, 60], vari: [215, 215, 110] }, true],
  ['Cinta', 1, 'trailing', { leaf: [96, 160, 70], blade: true, stripe: [235, 240, 220], strands: 9 }, true],
  ['Helecho de Boston', 1, 'trailing', { leaf: [80, 150, 56], fern: true, strands: 9 }, true],
  // Altas: unos dos bloques.
  ['Monstera', 2, 'monstera', { leaf: [34, 104, 48] }],
  ['Sansevieria', 2, 'blades', { leaf: [52, 104, 56], count: 8, len: 26, spread: 0.6, shorter: 0.4, thick: 2, bands: true, edge: [200, 190, 80] }],
  ['Aspidistra', 2, 'blades', { leaf: [38, 92, 40], count: 9, len: 22, spread: 1.6, thick: 2, droop: 3 }],
  ['Ave del paraíso', 2, 'strelitzia', { leaf: [58, 112, 72] }],
  ['Rosal', 2, 'bush', { leaf: [56, 108, 44], stem: [80, 90, 40], roses: 11, rose: [200, 26, 42], h: 24, w: 14, blobs: 18 }],
  ['Bambú de la suerte', 2, 'bamboo', { leaf: [118, 172, 72], canes: 3 }],
  ['Papiro', 2, 'papyrus', { leaf: [92, 148, 58] }],
  ['Laurel en bola', 2, 'tree', { leaf: [44, 100, 42], sphere: true, crownH: 15, rx: 7, top: 1, trunkW: 1 }],
  // Muy altas: unos tres bloques.
  ['Ficus', 3, 'tree', { leaf: [40, 106, 44], crownH: 30, rx: 7.5, blobs: 22 }],
  ['Palmera kentia', 3, 'palm', { leaf: [62, 128, 54], stems: 7 }],
  ['Olivo', 3, 'tree', { leaf: [128, 148, 110], bark: [110, 100, 86], crownH: 24, twist: true, trunkW: 3, sparse: true, blobs: 20 }],
  ['Limonero', 3, 'tree', { leaf: [56, 118, 46], crownH: 26, fruit: [244, 222, 60], fruits: 14 }],
  ['Naranjo', 3, 'tree', { leaf: [50, 112, 44], crownH: 26, fruit: [240, 140, 30], fruits: 14 }],
  ['Ciprés', 3, 'cypress', { leaf: [36, 80, 44] }],
  ['Boj en espiral', 3, 'spiral', { leaf: [50, 110, 44] }],
  ['Yuca', 3, 'tufts', { leaf: [86, 138, 70], bark: [140, 120, 90], trunks: 1, trunkW: 2, top: 0.3, leaves: 15, len: 7 }],
  ['Drácena', 3, 'tufts', { leaf: [70, 136, 56], edge: [170, 50, 60], trunks: 3, top: 0.3, leaves: 11, len: 5, droop: true }],
  ['Cactus columnar', 3, 'cactusCol', { leaf: [70, 132, 74] }],
  ['Bambú', 3, 'bamboo', { leaf: [110, 160, 66], canes: 5 }],
];

// Lo que se planta en el suelo: tierra, hierba y lo que se parece (como las flores de siempre).
const onSoil11 = (get, x, y, z) => { const b = get(x, y - 1, z), d = BLOCKS[b]; return b === B.GRASS || b === B.DIRT || !!d.grassLike || d.name === 'Camino de tierra' || d.name === 'Tierra gruesa'; };

{
  for (const [name, n, kind, opts, trailing] of PLANT11_LIST) {
    const C = plantCanvas(n, hash11(name));
    DRAW11[kind](C, opts);
    const seg = (k) => newTile((a, t) => {
      a.blank(t);
      const y0 = C.H - 16 * (k + 1);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = C.pix[(y0 + y) * 16 + x]; if (c) a.px(t, x, y, c); }
    });
    const tiles = Array.from({ length: n }, (_, k) => seg(k));
    // Icono (y planta en el suelo): la planta entera reducida a un bloque. De cada cuadro de n x n píxeles se toma
    // el primero que tenga algo, para que los troncos finos no desaparezcan.
    const icon = n === 1 ? tiles[0] : newTile((a, t) => {
      a.blank(t);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        let c = null;
        for (let j = 0; j < n && !c; j++) for (let i = 0; i < n && !c; i++) {
          const sx = Math.round(8 + (x - 8) * n + i - (n >> 1)), sy = y * n + j;
          if (sx >= 0 && sx < 16) c = C.pix[sy * 16 + sx];
        }
        if (c) a.px(t, x, y, c);
      }
    });
    const id = cube(name, icon, Object.assign({}, PLANT, { canStay: onSoil11, sound: 'grass' }));
    V11.plants.push({ id, n, tiles, trailing: !!trailing });
  }
}

// ---------- Macetas nuevas ----------
// Además de la de siempre (DECOR2.pot): grande de barro, de piedra, blanca, jardinera de madera y colgante.
// Cada una es un bloque vacío (pot: { plant: 0, empty: ella misma }) y una variante por cada planta que admite
// (pot: { plant, empty }). Clic derecho con una planta en la mano la planta; sin ella, la quita (game.js).
// Las plantas de la versión 11 se ven a su tamaño (hasta tres bloques de alto); las de antes, como en la maceta de siempre.
const SEG11 = [0, 0.7, 0.85, 0.95];   // alto (y ancho) de cada tramo de la planta, según los bloques de alto que tenga
function potCrosses11(plant, top, scale, hanging) {
  const p = V11.plants.find((q) => q.id === plant);
  if (!p) {
    const tile = BLOCKS[plant].tex[plant === PLANTS.cactus ? 4 : 0];
    return [{ tile, y0: top - 0.07, h: 0.65 * scale, w: 0.6 * scale, still: true }];
  }
  if (hanging && p.trailing) return [{ tile: p.tiles[0], y0: top - 0.78, h: 1.1, w: 0.95, still: true }];
  const s = SEG11[p.n] * scale;
  return p.tiles.map((tile, k) => ({ tile, y0: top - 0.05 + k * s, h: s, w: s, still: true }));
}
{
  const P = (painter) => newTile(painter);
  // Lados con el borde de arriba más oscuro (fila "rim" de la casilla) y la tierra arriba, dentro del borde.
  const sideTile = (c, rim, band) => P((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let col = a.vary(c, 0.07);
      if (y === rim) col = a.sh(c, 0.72);
      else if (band && y === band) col = a.vary(band.c || [70, 110, 170], 0.05);
      a.px(t, x, y, col);
    }
  });
  const topTile = (c, lo, hi) => P((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++)
      a.px(t, x, y, x >= lo && x <= hi && y >= lo && y <= hi ? a.vary([75, 50, 32], 0.15) : a.vary(a.sh(c, 1.05), 0.06));
  });
  const flatTile = (c) => P((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(c, 0.06)); });
  const planksTile = (c) => P((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const line = y % 4 === 3 || (x === ((y >> 2) * 5) % 16);
      a.px(t, x, y, a.vary(a.sh(c, line ? 0.7 : 1), 0.06));
    }
  });

  const CLAY = [168, 90, 56], STONE = [186, 182, 172], WHITE = [236, 234, 228], WOODC = [128, 90, 56];
  const kinds = [
    { key: 'big', name: 'Maceta grande de barro', label: 'Maceta grande con ', scale: 1.15, top: 10 / 16, sound: 'stone',
      tex: { side: sideTile(CLAY, 6), top: topTile(CLAY, 4, 11), bottom: flatTile(CLAY) },
      boxes: [box([3, 0, 3, 13, 8.5, 13]), box([2.5, 8, 2.5, 13.5, 10, 13.5])] },
    { key: 'stone', name: 'Maceta de piedra', label: 'Maceta de piedra con ', scale: 1.1, top: 9 / 16, sound: 'stone',
      tex: { side: sideTile(STONE, 7), top: topTile(STONE, 4, 11), bottom: flatTile(STONE) },
      boxes: [box([5, 0, 5, 11, 2, 11]), box([6, 2, 6, 10, 3, 10]), box([3, 3, 3, 13, 7.5, 13]), box([2.5, 7, 2.5, 13.5, 9, 13.5])] },
    { key: 'white', name: 'Macetero blanco', label: 'Macetero blanco con ', scale: 1.05, top: 10 / 16, sound: 'stone',
      tex: { side: sideTile(WHITE, 6), top: topTile(WHITE, 5, 10), bottom: flatTile(WHITE) },
      boxes: [box([4, 0, 4, 12, 10, 12])] },
    { key: 'planter', name: 'Jardinera de madera', label: 'Jardinera con ', scale: 1.2, top: 8 / 16, sound: 'wood',
      tex: { side: planksTile(WOODC), top: topTile(WOODC, 2, 13), bottom: flatTile(WOODC) },
      boxes: [box([1, 0, 1, 15, 8, 15])] },
  ];
  // Maceta colgante: cesto de mimbre con cuatro varillas que suben a un gancho. Cuelga de un bloque o de una cadena.
  const tWicker = P((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(a.sh([170, 130, 80], (x + (y >> 1)) % 3 === 0 ? 0.75 : 1.05), 0.06)); });
  const tWickerTop = topTile([170, 130, 80], 6, 9);
  const tRod = P((a, t) => a.metal(t, [52, 50, 48]));
  const hangBoxes = [box([4.5, 6, 4.5, 11.5, 10, 11.5]), box([5.5, 5, 5.5, 10.5, 6, 10.5]),
    ...[[4.5, 7.5], [11, 7.5], [7.5, 4.5], [7.5, 11]].map(([x, z]) => Object.assign(box([x, 10, z, x + 0.5, 12, z + 0.5]), { t: tRod })),
    Object.assign(box([4.5, 12, 7.75, 11.5, 12.5, 8.25]), { t: tRod }), Object.assign(box([7.75, 12, 4.5, 8.25, 12.5, 11.5]), { t: tRod }),
    Object.assign(box([7.5, 12.5, 7.5, 8.5, 16, 8.5]), { t: tRod })];
  kinds.push({ key: 'hanging', name: 'Maceta colgante', label: 'Maceta colgante con ', scale: 1, top: 10 / 16, sound: 'grass', hanging: true,
    tex: { side: tWicker, top: tWickerTop, bottom: tWicker }, boxes: hangBoxes });

  // Las plantas de antes (las que ya tenían maceta) van también en las macetas nuevas, salvo en la colgante.
  const oldPlants = [];
  for (const d of BLOCKS) if (d && BLOCKS[d.id] === d && d.interact === 'pot' && d.pot && d.pot.plant && !oldPlants.includes(d.pot.plant)) oldPlants.push(d.pot.plant);
  const newPlants = V11.plants.map((p) => p.id);

  const potted = (empty, plant, k, label) => {
    const id = newIds(1), e = BLOCKS[empty];
    defBlock(id, label + BLOCKS[plant].name.toLowerCase(), 0, {
      shape: 'boxes', boxes: e.boxes, opaque: false, blocksLight: false, cullSelf: false, solid: true,
      item: empty, interact: 'pot', pot: { plant, empty }, sound: e.sound,
      innerCross: potCrosses11(plant, k.top, k.scale, k.hanging), canStay: e.canStay,
    });
    BLOCKS[id].tex = e.tex.slice();
    V11.potted.push(id);
  };
  // La maceta de siempre, con las plantas nuevas.
  for (const plant of newPlants) potted(DECOR2.pot, plant, { top: 6 / 16, scale: 1 }, 'Maceta con ');
  for (const k of kinds) {
    const empty = newIds(1);
    defBlock(empty, k.name, k.tex, {
      shape: 'boxes', boxes: k.boxes, opaque: false, blocksLight: false, cullSelf: false, solid: true,
      interact: 'pot', pot: { plant: 0, empty }, sound: k.sound,
      canStay: k.hanging ? hangsBelow : solidBelow,
    });
    if (k.hanging) V11.hanging = empty; else V11.containers.push(empty);
    const plants = k.hanging ? V11.plants.filter((p) => p.n === 1).map((p) => p.id) : [...oldPlants, ...newPlants];
    for (const plant of plants) potted(empty, plant, k, k.label);
  }
}

// ---------- Enredaderas de pared ----------
// Como la hiedra de siempre (blocks-v7.js): una lámina pegada a la pared, por la que se puede trepar. También se
// sostienen colgando de otra igual que tenga encima (para bajar por delante de una ventana o un arco).
{
  const kinds = [
    ['Hiedra roja', [150, 48, 34], null, { mix: [196, 110, 40] }],
    ['Hiedra variegada', [70, 128, 52], null, { mix: [220, 222, 160] }],
    ['Enredadera', [66, 124, 42], null, { sparse: true }],
    ['Glicinia', [80, 130, 54], [150, 112, 212], { clusters: true }],
    ['Buganvilla', [62, 116, 46], [212, 40, 140], {}],
    ['Jazmín', [52, 106, 44], [248, 248, 240], { small: true }],
    ['Rosal trepador', [52, 100, 40], [204, 28, 44], { roses: true }],
    ['Parra', [86, 132, 48], [92, 40, 112], { grapes: true }],
    ['Madreselva', [74, 124, 52], [246, 226, 150], {}],
  ];
  for (const [name, leaf, flower, o] of kinds) {
    const tex = newTile((a, t) => {
      a.blank(t);
      const r = rng11(hash11(name));
      // Tallos que serpentean de arriba abajo.
      for (const sx of [3, 8, 13]) { let x = sx; for (let y = 0; y < 16; y++) { if (r() < 0.35) x += r() < 0.5 ? -1 : 1; x = Math.max(0, Math.min(15, x)); a.px(t, x, y, a.sh([96, 78, 50], 0.9 + r() * 0.2)); } }
      // Hojas.
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        if (pixNoise(x, y, hash11(name) % 97) > (o.sparse ? 0.42 : 0.6)) continue;
        if ((x * 3 + y * 5) % 9 === 0) continue;
        let c = a.vary(leaf, 0.2);
        if (o.mix && r() < 0.35) c = a.vary(o.mix, 0.15);
        a.px(t, x, y, c);
      }
      if (!flower) return;
      if (o.clusters || o.grapes) {
        for (let i = 0; i < 4; i++) {
          const fx = 2 + ((r() * 12) | 0), fy = (r() * 7) | 0, len = o.grapes ? 3 : 5;
          for (let k = 0; k < len; k++) { const w = Math.max(0, (o.grapes ? 1.5 : 1.2) - k * 0.3); for (let dx = -Math.round(w); dx <= Math.round(w); dx++) a.px(t, Math.max(0, Math.min(15, fx + dx)), fy + k, a.vary(a.sh(flower, 1.1 - k * 0.06), 0.1)); }
        }
      } else if (o.roses) {
        for (let i = 0; i < 6; i++) { const fx = 1 + ((r() * 13) | 0), fy = 1 + ((r() * 13) | 0); a.px(t, fx, fy, a.sh(flower, 0.75)); a.px(t, fx + 1, fy, flower); a.px(t, fx, fy + 1, flower); a.px(t, fx + 1, fy + 1, a.sh(flower, 1.15)); }
      } else {
        for (let i = 0; i < (o.small ? 14 : 10); i++) { const fx = (r() * 16) | 0, fy = (r() * 16) | 0; a.px(t, fx, fy, a.vary(flower, 0.06)); if (!o.small) a.px(t, Math.min(15, fx + 1), fy, a.sh(flower, 0.9)); }
      }
    });
    const base = defineWallThing(name, tex, [[0, 0, 0, 16, 16, 1]], { climbable: true, flatIcon: true, sound: 'grass' });
    for (let d = 0; d < 4; d++) {
      BLOCKS[base + d].canStay = (get, x, y, z, id) => {
        const [dx, dz] = DIR_XZ[(id - base) & 3];
        return BLOCKS[get(x + dx, y, z + dz)].solid || get(x, y + 1, z) === id;
      };
    }
    V11.vines.push(base);
  }
}

// ---------- Tejados nuevos: pizarra azul imperial y metales ----------
// Cada material trae, como los de la versión 8 (blocks-v7.js): el bloque, tejado (escaleras) y alero (losa), tejado liso,
// tejado suave bajo y alto, cumbrera, aguja empinada baja y alta, y aguja estrecha (base, medio y punta). Se suman a ROOF8,
// así que también salen en el tejado automático (modo construcción, Tab).
{
  const P = (painter) => newTile(painter);
  // Junta alzada: chapa en bandas verticales con un nervio claro cada 4 píxeles y un poco de brillo arriba.
  const seam = (c, patina) => P((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const k = x & 3, f = (k === 0 ? 1.28 : k === 1 ? 0.82 : 1) * (1.08 - y * 0.012);
      let col = a.sh(c, f);
      if (patina && a.rand() < 0.1) col = a.mix(col, patina, 0.5);
      a.px(t, x, y, a.vary(col, 0.03));
    }
  });
  // Escamas: tejas redondeadas en hileras al tresbolillo (como las cúpulas y agujas francesas).
  const scales = (c) => P((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const row = y >> 2, ly = y & 3, cx = ((x + (row & 1) * 2) & 3) - 1.5;
      const d = (cx / 2) ** 2 + (ly / 3.6) ** 2;
      const edge = ly === 3 || (d > 0.78 && ly >= 1);
      a.px(t, x, y, a.vary(a.sh(c, edge ? 0.68 : 1.12 - ly * 0.07), 0.05));
    }
  });
  const mats = [
    ['pizarra azul imperial', 'Pizarra azul imperial', P((a, t) => paintShingles(a, t, [58, 70, 106])), 'stone'],
    ['escamas de pizarra azul', 'Escamas de pizarra azul', scales([62, 76, 116]), 'stone'],
    ['bronce', 'Cubierta de bronce', seam([168, 114, 58]), 'metal'],
    ['oro', 'Cubierta de oro', seam([232, 188, 62]), 'metal'],
    ['cobre', 'Cubierta de cobre', seam([200, 112, 70]), 'metal'],
    ['cobre con verdín', 'Cubierta de cobre con verdín', seam([96, 166, 140], [60, 120, 100]), 'metal'],
    ['zinc', 'Cubierta de zinc', seam([150, 158, 166]), 'metal'],
  ];

  const defineRoof = (mat, name, profile) => {
    const base = newIds(4);
    for (let s = 0; s < 4; s++) {
      defBlock(base + s, name, 0, {
        shape: 'boxes', boxes: roofShapeBoxes(profile, s, 'straight', -1), opaque: false, cullSelf: false,
        item: base, roof: profile, sound: BLOCKS[mat].sound,
        shapeFn: (get, x, y, z, id) => roofShapeAt(get, x, y, z, id),
        place: (c) => base + dirFromLook(c.look.x, c.look.z),
        rotate: (id) => base + ((id - base + 1) % 4),
      });
      BLOCKS[base + s].tex = BLOCKS[mat].tex.slice();
    }
    BLOCKS[base].itemBoxes = roofShapeBoxes(profile, 2, 'straight', -1);
    return base;
  };
  const defineRidge = (mat, name) => {
    const base = newIds(2);
    for (let s = 0; s < 2; s++) {
      const boxes = Array.from({ length: 8 }, (_, k) => {
        const m = k / 16, y0 = k / 16, y1 = (k + 1) / 16;
        return { b: s === 0 ? [0, y0, m, 1, y1, 1 - m] : [m, y0, 0, 1 - m, y1, 1], skip: k ? 3 : -1 };
      });
      defBlock(base + s, name, 0, {
        shape: 'boxes', boxes, opaque: false, cullSelf: false, item: base, sound: BLOCKS[mat].sound, ridge: true,
        place: (c) => base + (Math.abs(c.look.x) > Math.abs(c.look.z) ? 0 : 1),
        rotate: (id) => base + ((id - base + 1) % 2),
      });
      BLOCKS[base + s].tex = BLOCKS[mat].tex.slice();
    }
    return base;
  };
  const defineNarrow = (mat, name, part) => {
    const id = newIds(1);
    const boxes = Array.from({ length: 8 }, (_, k) => {
      const L = part * 8 + k, r = Math.max(0.5, Math.round(8 * (1 - L / 24) * 2) / 2) / 16, y0 = k / 8, y1 = (k + 1) / 8;
      return { b: [0.5 - r, y0, 0.5 - r, 0.5 + r, y1, 0.5 + r], skip: k ? 3 : -1 };
    });
    defBlock(id, name, 0, { shape: 'boxes', boxes, opaque: false, blocksLight: false, cullSelf: false, sound: BLOCKS[mat].sound, support: true });
    BLOCKS[id].tex = BLOCKS[mat].tex.slice();
    return id;
  };

  for (const [nm, blockName, tile, sound] of mats) {
    const mat = cube(blockName, tile, { sound });
    const fam = family(mat, nm, { stairName: 'Tejado de ' + nm, slabName: 'Alero de ' + nm });
    const r = {
      key: 'v11_' + nm, name: nm, mat, slab: fam.slab, stairs: fam.stairs,
      steep: defineRoof(mat, 'Tejado liso de ' + nm, 'steep'),
      softLow: defineRoof(mat, 'Tejado suave de ' + nm + ' (bajo)', 'softLow'),
      softHigh: defineRoof(mat, 'Tejado suave de ' + nm + ' (alto)', 'softHigh'),
      ridge: defineRidge(mat, 'Cumbrera de ' + nm),
    };
    r.spireLow = defineRoof(mat, 'Aguja empinada de ' + nm + ' (baja)', 'spireLow');
    r.spireHigh = defineRoof(mat, 'Aguja empinada de ' + nm + ' (alta)', 'spireHigh');
    r.narrow = [0, 1, 2].map((part) => defineNarrow(mat, 'Aguja estrecha de ' + nm + ' (' + ['base', 'medio', 'punta'][part] + ')', part));
    ROOF8.push(r);
    V11.roofs.push(r);
  }
}

// ---------- Remates de metal ----------
// Para lo alto de agujas, torres, cumbreras y pilares: bola, punta (pararrayos), florón, piña, cruz y crestería
// (la verja de adorno que corre a lo largo de la cumbrera; dos orientaciones). En bronce, oro, cobre, verdín y hierro
// forjado. Se apoyan en lo que tienen debajo y bajan hasta tocarlo (una cumbrera, una losa...: SETTLE, más abajo).
{
  const metals = [
    ['de bronce', [168, 114, 58]], ['de oro', [232, 188, 62]], ['de cobre', [200, 112, 70]],
    ['de cobre con verdín', [96, 166, 140]], ['de hierro forjado', [48, 48, 54]],
  ];
  const opts = { shape: 'boxes', opaque: false, blocksLight: false, cullSelf: false, solid: false, sound: 'metal', canStay: solidBelow };
  const shapes = {
    ball: [[7, 0, 7, 9, 4, 9], [6, 4, 6, 10, 5, 10], [5, 6, 5, 11, 12, 11], [6, 5, 6, 10, 13, 10], [4, 7, 6, 12, 11, 10], [6, 7, 4, 10, 11, 12], [7.5, 13, 7.5, 8.5, 16, 8.5]],
    spike: [[6, 0, 6, 10, 2, 10], [7, 2, 7, 9, 7, 9], [6.5, 7, 6.5, 9.5, 8.5, 9.5], [7.25, 8.5, 7.25, 8.75, 16, 8.75]],
    fleur: [[6, 0, 6, 10, 1.5, 10], [7, 1.5, 7, 9, 8, 9], [6, 7, 6, 10, 8.5, 10], [7, 8.5, 7, 9, 15.5, 9],
      [4, 9.5, 7.5, 6, 13.5, 8.5], [10, 9.5, 7.5, 12, 13.5, 8.5], [5, 8.5, 7.5, 7, 10, 8.5], [9, 8.5, 7.5, 11, 10, 8.5],
      [7.5, 9.5, 4, 8.5, 13.5, 6], [7.5, 9.5, 10, 8.5, 13.5, 12], [7.5, 8.5, 5, 8.5, 10, 7], [7.5, 8.5, 9, 8.5, 10, 11]],
    pine: [[6, 0, 6, 10, 1.5, 10], [7, 1.5, 7, 9, 3.5, 9], [5.5, 3.5, 5.5, 10.5, 5, 10.5], [5, 5, 5, 11, 9, 11], [5.5, 9, 5.5, 10.5, 11, 10.5], [6.5, 11, 6.5, 9.5, 13, 9.5], [7.25, 13, 7.25, 8.75, 16, 8.75]],
    cross: [[6.5, 0, 6.5, 9.5, 1.5, 9.5], [7.25, 1.5, 7.25, 8.75, 16, 8.75], [4, 10, 7.25, 12, 11.5, 8.75]],
  };
  const names = { ball: 'Bola de remate ', spike: 'Punta de remate ', fleur: 'Florón ', pine: 'Piña de remate ', cross: 'Cruz de remate ' };
  // Crestería a lo largo de x (estado 0); el estado 1 es la misma girada.
  const crest = [[0, 0, 7.6, 16, 1, 8.4], [0, 6, 7.6, 16, 7, 8.4]];
  for (const x of [1.5, 5.5, 9.5, 13.5]) crest.push([x, 1, 7.6, x + 1, 6, 8.4], [x + 0.25, 7, 7.7, x + 0.75, 10.5, 8.3], [x - 0.5, 8.5, 7.7, x + 1.5, 9.5, 8.3]);
  for (const x of [3.5, 7.5, 11.5]) crest.push([x, 2.5, 7.7, x + 1, 4.5, 8.3], [x + 0.25, 7, 7.7, x + 0.75, 8.5, 8.3]);
  const turn = (b) => [b[2], b[1], b[0], b[5], b[4], b[3]];
  for (const [de, c] of metals) {
    const tile = newTile((a, t) => a.metal(t, c));
    for (const k of Object.keys(shapes)) {
      // En oro ya estaban la bola de remate dorada y la cruz de remate (blocks-v7.js).
      if (de === 'de oro' && (k === 'ball' || k === 'cross')) continue;
      V11.finials.push(cube(names[k] + de, tile, Object.assign({}, opts, { boxes: shapes[k].map((b) => box(b)) })));
    }
    const base = newIds(2);
    for (let s = 0; s < 2; s++) {
      defBlock(base + s, 'Crestería ' + de, tile, Object.assign({}, opts, {
        boxes: crest.map((b) => box(s ? turn(b) : b)), item: base,
        place: (cc) => base + (Math.abs(cc.look.x) > Math.abs(cc.look.z) ? 0 : 1),
        rotate: (id) => base + ((id - base + 1) % 2),
      }));
    }
    V11.finials.push(base);
  }
}

// ---------- Chimeneas de ladrillo de toba y de piedra de catedral ----------
// Como las de ladrillo y piedra (blocks-modern.js): conducto hueco (lleva el humo de la hoguera hacia arriba), remate
// abierto y remate con tapa, con las mismas cajas. La textura, la del bloque de cada material.
V11.chimneys = [];
{
  const walls = [box([0, 0, 0, 16, 16, 4]), box([0, 0, 12, 16, 16, 16]), box([0, 0, 4, 4, 16, 12]), box([12, 0, 4, 16, 16, 12])];
  const crown = [box([0, 0, 0, 16, 12, 4]), box([0, 0, 12, 16, 12, 16]), box([0, 0, 4, 4, 12, 12]), box([12, 0, 4, 16, 12, 12]),
    box([0, 12, 0, 16, 16, 5]), box([0, 12, 11, 16, 16, 16]), box([0, 12, 5, 5, 16, 11]), box([11, 12, 5, 16, 16, 11])];
  const capped = [box([0, 0, 0, 16, 7, 4]), box([0, 0, 12, 16, 7, 16]), box([0, 0, 4, 4, 7, 12]), box([12, 0, 4, 16, 7, 12]),
    box([0, 7, 0, 4, 12, 4]), box([12, 7, 0, 16, 12, 4]), box([0, 7, 12, 4, 12, 16]), box([12, 7, 12, 16, 12, 16]),
    box([0, 12, 0, 16, 15, 16])];
  for (const [matName, label] of [['Ladrillos de toba', 'ladrillo de toba'], ['Piedra de catedral', 'piedra de catedral']]) {
    const mat = BLOCKS.findIndex((d) => d && d.name === matName && d.shape === 'cube');
    if (mat < 0) continue;
    const def = (name, boxes, extra) => {
      const id = cube(name, 0, Object.assign({ shape: 'boxes', boxes, opaque: false, cullSelf: false, chimney: true, sound: BLOCKS[mat].sound }, extra));
      BLOCKS[id].tex = BLOCKS[mat].tex.slice();
      V11.chimneys.push(id);
    };
    def('Chimenea de ' + label, walls, {});
    def('Remate de chimenea abierto (' + label + ')', crown, { chimneyCap: false });
    def('Remate de chimenea con tapa (' + label + ')', capped, { chimneyCap: true });
  }
}

// ---------- Pinturas, papel pintado, revestimientos, techos y suelos ----------
// No son bloques que se pongan: son una capa sobre una cara de un bloque entero (world.paint, en world.js). Con una en la
// mano, clic derecho pinta la cara apuntada (agachado, toda la superficie seguida del mismo acabado: game.js). El bloque
// sigue siendo el mismo: se le cuelgan cuadros, antorchas, estantes... y delante se puede poner lo que sea.
// paint: { tile, kind }. kind 'wall' (pinturas, papeles, revestimientos y techos) lo quita la rasqueta; 'floor' (tarimas,
// mármoles, baldosas y moquetas), la palanqueta. Cualquiera se puede poner en cualquier cara.
// ¿Se puede pintar este bloque? Los enteros y opacos y, de las piezas con forma: escaleras, losas (también verticales),
// tejados, rampas y cumbreras, columnas, postes y vigas, muros, vallas, balaustradas y barandillas. No el cristal ni los
// paneles. En una pieza con forma, cada cara de la celda pinta todas las caras de sus cajas que miran hacia ese lado (en
// una escalera: arriba, las huellas; de frente, las tabicas; a los lados, la zanca).
// Se mira mucho (al dibujar, al romper...): la respuesta de cada bloque se guarda la primera vez (1 sí, 2 no).
const PAINTABLE_CACHE = new Uint8Array(MAX_BLOCK_IDS);
function canPaint(id) {
  const c = PAINTABLE_CACHE[id];
  if (c) return c === 1;
  const d = BLOCKS[id];
  let ok = false;
  if (d && !d.liquid && !d.transparent) {
    if (d.shape === 'cube') ok = !!(d.opaque && d.solid && !d.paint);
    else if (d.shape === 'boxes') ok = !!(d.stair || d.slab || d.vslab || d.roof || d.ridge || d.support || d.railKind
      || d.connect === 'wall' || d.connect === 'fence' || d.connect === 'nether_fence' || d.connect === 'balustrade'
      || /^(Viga|Poste de madera)/.test(d.name || '') || !!d.domeAt || !!d.chamferSides || !!d.acequia);
  }
  if (ok && /seto/i.test(d.name || '')) ok = false;   // los setos (y sus escaleras, losas y muros) son plantas: no se pintan
  if (d) PAINTABLE_CACHE[id] = ok ? 1 : 2;   // (de un hueco aún sin bloque no se guarda nada)
  return ok;
}

// Lo que se guarda por cara (world.paint): un número con la pintura (su bloque), su giro (0-3, de 90° en 90°), el trozo
// de un motivo grande que le toca (0 = el que diga su posición en el mundo; 1-9 = ese trozo, contando desde 1) y la capa
// de encima (musgo, manchas...: otro bloque de pintura, de tipo 'decal'). 0 = nada. Las partidas de antes del giro, los
// trozos y las capas solo tienen el bloque de la pintura, que es el mismo número.
const PV = {
  id: (v) => v % 65536,
  rot: (v) => Math.floor(v / 65536) % 4,
  sub: (v) => Math.floor(v / 262144) % 16,
  decal: (v) => Math.floor(v / 4194304),
  make: (id, rot, decal, sub) => (id || 0) + ((rot || 0) % 4) * 65536 + ((sub || 0) % 16) * 262144 + (decal || 0) * 4194304,
  // La pintura (BLOCKS[...].paint) y la capa de encima de un valor, o null (también si ese bloque ya no existe).
  p: (v) => { const b = BLOCKS[v % 65536]; return b && b.paint && b.paint.kind !== 'decal' ? b.paint : null; },
  d: (v) => { const b = BLOCKS[Math.floor(v / 4194304)]; return b && b.paint && b.paint.kind === 'decal' ? b.paint : null; },
  // ¿Es válido? (la pintura, si hay, es una pintura; la capa, si hay, es una capa)
  ok: (v) => {
    const p = PV.id(v), d = PV.decal(v), P = BLOCKS[p], D = BLOCKS[d];
    return v > 0 && (!p || !!(P && P.paint && P.paint.kind !== 'decal')) && (!d || !!(D && D.paint && D.paint.kind === 'decal'));
  },
};

// Posición de la cara fi de la celda (x, y, z) en su plano, como la ve quien la mira de frente: u hacia su derecha, v de
// arriba abajo (para repartir los motivos grandes).
// Lo mismo al revés: el paso en el mundo de 1 hacia la derecha (u) y de 1 hacia abajo (v) en el plano de cada cara.
const FACE_UV_AXES = [[[0, 0, -1], [0, -1, 0]], [[0, 0, 1], [0, -1, 0]], [[1, 0, 0], [0, 0, 1]], [[1, 0, 0], [0, 0, -1]], [[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]]];
function faceUV(fi, x, y, z) {
  switch (fi) {
    case 0: return [-z, -y];
    case 1: return [z, -y];
    case 2: return [x, z];
    case 3: return [x, -z];
    case 4: return [x, -y];
    default: return [-x, -y];
  }
}

// La casilla con la que se dibuja la pintura p (BLOCKS[...].paint) del valor v en la cara fi de la celda (x, y, z) del
// mundo. Girada: una de sus cuatro casillas (tiles). Motivo grande (big = n): el trozo guardado en el valor o, si no hay,
// el que toca por la posición, para que el dibujo de n x n bloques salga entero y derecho mirando la cara de frente.
function paintTileAt(p, v, x, y, z, fi) {
  if (p.big) {
    const n = p.big, sub = PV.sub(v);
    if (sub && sub <= n * n) return p.grid[sub - 1];
    const m = (a) => ((a % n) + n) % n, [u, w] = faceUV(fi, x, y, z);
    return p.grid[m(w) * n + m(u)];
  }
  return p.tiles ? p.tiles[PV.rot(v)] : p.tile;
}

// Trozo de un motivo grande de n x n (1-9) para cada cara de cells ([x, y, z] de una misma superficie, cara fi): el
// dibujo queda centrado en esa superficie (en una sala de 3 x 3, entero; en una de 5 x 5, el del centro entero y trozos
// iguales en los bordes).
function bigSubs(cells, fi, n) {
  const uv = cells.map(([x, y, z]) => faceUV(fi, x, y, z));
  const lo = [0, 1].map((i) => Math.min(...uv.map((q) => q[i]))), hi = [0, 1].map((i) => Math.max(...uv.map((q) => q[i])));
  const o = [0, 1].map((i) => Math.round((lo[i] + hi[i] + 1) / 2 - n / 2));
  const m = (a) => ((a % n) + n) % n;
  return uv.map(([u, w]) => m(w - o[1]) * n + m(u - o[0]) + 1);
}

// Las cuatro casillas de una pintura: la suya y girada 90°, 180° y 270° (se pintan después de ella, copiándola).
function rotTiles(tile) {
  const at = [(x, y) => [x, y], (x, y) => [y, 15 - x], (x, y) => [15 - x, 15 - y], (x, y) => [15 - y, x]];
  return [tile, ...[1, 2, 3].map((r) => newTile((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const [sx, sy] = at[r](x, y), c = a.getPx(tile, sx, sy); a.px(t, x, y, [c[0], c[1], c[2]], c[3] === undefined ? 255 : c[3]); }
  }))];
}
// Para pintar agachado siguiendo una escalera: las huellas (o las tabicas) de los peldaños están un bloque más arriba y
// más adelante, no en el mismo plano.
const isStairLike = (id) => !!(BLOCKS[id] && BLOCKS[id].stair);
// Cúpulas (más abajo): cada pieza sabe dónde está respecto al centro de su cúpula (por su forma: SHAPES.at). Una cara
// es de fuera si mira hacia arriba o hacia fuera del centro, y de dentro si mira hacia abajo o hacia el centro.
const domeSide = (id, f, code) => {
  const d = FACES_DIR[f], at = code === undefined ? null : SHAPES.at(code);
  if (d[1]) return d[1] > 0 ? 'out' : 'in';
  return !at || d[0] * at[0] + d[2] * at[1] >= 0 ? 'out' : 'in';
};
const FACES_DIR = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];   // (el orden de FACES de mesher.js)
// Agachado se pinta (o se quita) toda la superficie seguida: como mucho estas caras de una vez.
const PAINT_FILL_MAX = 4096;
V11.paints = { wall: [], paper: [], cladding: [], ceiling: [], floor: [], tools: [], facade: [], big: [], decal: [] };
{
  const P = (painter) => newTile(painter);
  const each = (a, t, f) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, f(x, y)); };
  // --- Pintores ---
  const plain = (c) => P((a, t) => each(a, t, (x, y) => a.vary((y * 7 + x * 3) % 11 === 0 ? a.sh(c, 0.98) : c, 0.022)));
  const stripes = (c1, c2) => P((a, t) => each(a, t, (x) => { const k = x & 7; return a.vary(k < 5 ? c1 : k === 5 || k === 7 ? a.mix(c1, c2, 0.5) : c2, 0.025); }));
  const damask = (bg, fg) => P((a, t) => each(a, t, (x, y) => {
    const row = y >> 3, u = (x + (row & 1) * 4) & 7, v = y & 7, dx = Math.abs(u - 3.5), dy = v - 3.5;
    const on = dx + Math.abs(dy) * 0.6 < 2.2 && !(dx < 0.6 && Math.abs(dy) < 0.6) || (dx > 2.4 && dx < 3.2 && Math.abs(dy) < 1) || (Math.abs(dy) > 2.6 && dx < 0.8);
    return a.vary(on ? fg : bg, 0.03);
  }));
  const floral = (bg, petal, leaf) => P((a, t) => {
    each(a, t, () => a.vary(bg, 0.025));
    for (const [cx, cy] of [[3, 3], [11, 11], [11, 4], [4, 12]]) {
      const big = (cx + cy) % 7 === 6;
      a.px(t, cx - 1, cy + 2, leaf); a.px(t, cx + 2, cy + 1, leaf); a.px(t, cx + 1, cy + 2, a.sh(leaf, 0.85));
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], ...(big ? [[1, 1], [-1, -1], [1, -1], [-1, 1]] : [])]) a.px(t, (cx + dx + 16) % 16, (cy + dy + 16) % 16, dx || dy ? petal : a.sh(petal, 0.7));
    }
  });
  const harlequin = (c1, c2) => P((a, t) => each(a, t, (x, y) => {
    const p = (x + y) & 15, q = (x - y + 16) & 15, on = (p < 8) !== (q < 8);
    return a.vary(p === 0 || q === 0 ? a.sh(c2, 0.8) : on ? c1 : c2, 0.025);
  }));
  const dots = (bg, dot) => P((a, t) => each(a, t, (x, y) => {
    const near = (cx, cy) => (x - cx) ** 2 + (y - cy) ** 2 < 2.3;
    return a.vary(near(3.5, 3.5) || near(11.5, 11.5) ? dot : bg, 0.025);
  }));
  const toile = (bg, ink) => P((a, t) => {
    each(a, t, () => a.vary(bg, 0.02));
    // Ramitas y un pajarito, en tinta de un color.
    const pts = [[2, 2], [3, 3], [4, 3], [3, 4], [5, 2], [2, 5], [10, 9], [11, 10], [12, 10], [13, 9], [11, 11], [11, 12], [12, 13], [10, 13],
      [9, 2], [10, 2], [11, 3], [12, 3], [10, 3], [6, 12], [5, 13], [6, 14], [7, 13], [14, 6], [13, 6], [14, 7]];
    for (const [x, y] of pts) a.px(t, x, y, a.vary(ink, 0.06));
  });
  const deco = (bg, gold) => P((a, t) => each(a, t, (x, y) => {
    const u = x & 7, v = ((y + ((x >> 3) & 1) * 4) & 7) + 1, r = Math.hypot(u - 3.5, v - 8);
    return a.vary(r < 7.5 && (r % 2.5) < 0.8 ? gold : bg, 0.03);
  }));
  const tartan = (base, b1, b2) => P((a, t) => each(a, t, (x, y) => {
    const h = (y & 7) < 2 ? b1 : y % 8 === 5 ? b2 : null, v = (x & 7) < 2 ? b1 : x % 8 === 5 ? b2 : null;
    const c = h && v ? a.mix(h, v, 0.5) : h || v ? a.mix(base, h || v, (x + y) & 1 ? 0.8 : 0.55) : base;
    return a.vary(c, 0.03);
  }));
  const wainscot = (c) => P((a, t) => each(a, t, (x, y) => {
    if (y < 2) return a.vary(a.sh(c, y === 0 ? 1.15 : 0.8), 0.03);                 // moldura
    if (y === 15) return a.vary(a.sh(c, 0.75), 0.03);
    const k = x & 3;
    return a.vary(a.sh(c, k === 0 ? 0.72 : k === 1 ? 1.08 : 1), 0.04);
  }));
  const subway = (tile, grout) => P((a, t) => each(a, t, (x, y) => {
    const row = y >> 2, off = (row & 1) * 4;
    const g = (y & 3) === 3 || ((x + off) & 7) === 7;
    return g ? a.vary(grout, 0.03) : a.vary(a.sh(tile, (y & 3) === 0 ? 1.06 : 1), 0.02);
  }));
  const talavera = () => P((a, t) => each(a, t, (x, y) => {
    const u = x & 7, v = y & 7, du = Math.min(u, 7 - u), dv = Math.min(v, 7 - v);
    if (u === 7 || v === 7) return a.vary([200, 196, 186], 0.03);
    if (du === 0 || dv === 0) return a.vary([44, 78, 160], 0.05);
    if (du + dv === 2 && du && dv) return a.vary([226, 168, 40], 0.06);
    if ((du === 3 && dv >= 2) || (dv === 3 && du >= 2)) return a.vary([44, 78, 160], 0.05);
    return a.vary([242, 238, 226], 0.02);
  }));
  const stucco = (c, k = 0.09) => P((a, t) => each(a, t, (x, y) => a.vary(a.sh(c, 1 - k + (pixNoise(x >> 1, y >> 1, 23) + pixNoise(x, y, 7) * 0.5) * k), 0.015)));
  // Casetones (techos): marco, bisel y panel; rosa en el centro si rose.
  // fillet: filete (una línea fina de otro color, dorada) alrededor del panel.
  const coffer = (frame, panel, rose, fillet) => P((a, t) => each(a, t, (x, y) => {
    const d = Math.min(x, y, 15 - x, 15 - y);
    if (d < 2) return a.vary(a.sh(frame, d ? 0.9 : 1.1), 0.04);
    if (d < 3) return a.vary(a.sh(frame, x < 8 && y < 8 ? 0.75 : 0.95), 0.03);
    if (fillet && d === 4) return a.vary(fillet, 0.05);
    if (rose && Math.hypot(x - 7.5, y - 7.5) < 1.6) return a.vary(rose, 0.05);
    return a.vary(panel, 0.03);
  }));
  // Artesonado (madera): vigas con veta que se cruzan (las del borde de la casilla, 3 píxeles), el hueco en dos escalones
  // de moldura (el de dentro, en accent si se da: dorado), el fondo de tablas y una piña en el centro.
  const woodCoffer = (wood, accent) => P((a, t) => each(a, t, (x, y) => {
    const d = Math.min(x, y, 15 - x, 15 - y), lit = x + y < 15;          // la luz viene de arriba a la izquierda
    if (d < 3) {
      // La veta corre a lo largo de la viga: líneas seguidas (across: la coordenada de través), con un quiebro de vez en cuando.
      const horiz = Math.min(y, 15 - y) < 3, along = horiz ? x : y, across = d + (((along >> 2) & 1) && along % 7 < 2 ? 1 : 0);
      const grain = across % 2 === 1 ? 0.9 : 1;
      return a.vary(a.sh(wood, (d === 2 ? 0.8 : 1.04) * grain), 0.02);
    }
    if (d === 3) return a.vary(a.sh(wood, lit ? 1.08 : 0.72), 0.02);   // primer escalón
    if (d === 4) return accent ? a.vary(accent, 0.05) : a.vary(a.sh(wood, lit ? 0.95 : 0.66), 0.02);
    if (Math.abs(x - 7.5) < 1.1 && Math.abs(y - 7.5) < 1.1) return a.vary(accent || a.sh(wood, 0.78), 0.05); // piña
    return a.vary(a.sh(wood, x % 3 === 2 ? 0.8 : 0.9 - ((y * 5 + x) % 6 === 0 ? 0.05 : 0)), 0.02);             // tablas
  }));
  // Casetones de escayola: yeso liso, con un cordón de perlas alrededor del hueco y una flor de escayola en el centro.
  const plasterCoffer = (c) => P((a, t) => each(a, t, (x, y) => {
    const d = Math.min(x, y, 15 - x, 15 - y), lit = x + y < 15;
    if (d < 2) return a.vary(a.sh(c, 1.04), 0.01);
    if (d === 2) return a.sh(c, (x + y) % 2 ? 1.06 : 0.84);              // perlas
    if (d === 3) return a.vary(a.sh(c, lit ? 0.8 : 1.02), 0.01);         // bisel, en sombra arriba
    const dx = x - 7.5, dy = y - 7.5, r = Math.hypot(dx, dy), petal = Math.abs(Math.cos(Math.atan2(dy, dx) * 4));
    const edge = 1.3 + petal * 2.5;
    if (r < 1) return a.sh(c, 0.78);                                       // botón
    if (r < edge - 0.7) return a.sh(c, 1.08 - (r / 3.8) * 0.06);          // pétalos, en relieve
    if (r < edge) return a.sh(c, 0.86);                                    // su sombra
    return a.vary(a.sh(c, 0.94), 0.01);
  }));
  const sky = () => P((a, t) => each(a, t, (x, y) => {
    const n = pixNoise(x >> 2, y >> 2, 31) * 0.6 + pixNoise(x >> 1, y >> 1, 5) * 0.4;
    return a.vary(n > 0.62 ? a.mix([150, 190, 230], [250, 250, 250], Math.min(1, (n - 0.62) * 4)) : [150, 190, 230], 0.02);
  }));
  const beams = (wood, plaster) => P((a, t) => each(a, t, (x, y) => (x < 5 ? a.vary(a.sh(wood, x === 0 || x === 4 ? 0.75 : 1 - ((y * 3 + x) % 5) * 0.03), 0.04) : a.vary(plaster, 0.025))));
  const planks = (c) => P((a, t) => each(a, t, (x, y) => {
    const row = y >> 2, j1 = (row * 5 + 3) & 15, j2 = (j1 + 9) & 15;
    if ((y & 3) === 3 || x === j1 || x === j2) return a.vary(a.sh(c, 0.68), 0.03);
    const board = (x < j1) !== (x < j2) ? 1 : 0, tone = 0.92 + ((row * 3 + board * 5) % 4) * 0.04;
    return a.vary(a.sh(c, tone * (1 - ((x * 7 + y * 13) % 9 === 0 ? 0.08 : 0))), 0.035);
  }));
  const herringbone = (c) => P((a, t) => each(a, t, (x, y) => {
    const g = x >> 2, u = x & 3, v = (y + (g & 1 ? u : 3 - u) + g * 2) & 7;
    if (v === 0 || u === 0) return a.vary(a.sh(c, 0.7), 0.03);
    return a.vary(a.sh(c, 0.92 + (((y + (g & 1 ? u : 3 - u) + g * 2) >> 3) & 1) * 0.1 + (g & 1) * 0.04), 0.035);
  }));
  const marble = (c, vein) => P((a, t) => each(a, t, (x, y) => {
    const s = Math.abs(Math.sin(x * 0.55 + y * 0.32 + Math.sin(y * 0.45) * 1.6));
    return s < 0.1 ? a.vary(vein, 0.08) : a.vary(a.sh(c, 0.96 + pixNoise(x >> 2, y >> 2, 3) * 0.08), 0.02);
  }));
  const checker = (c1, c2, size) => P((a, t) => each(a, t, (x, y) => {
    const on = ((Math.floor(x / size) + Math.floor(y / size)) & 1) === 0;
    return a.vary(on ? c1 : c2, 0.03);
  }));
  const hydraulic = (c1, c2, c3) => P((a, t) => each(a, t, (x, y) => {
    const u = x & 7, v = y & 7, q = Math.min(u, 7 - u), w = Math.min(v, 7 - v);
    const c = q + w < 2 ? c2 : q === w ? c3 : (q === 3 || w === 3) && q + w > 4 ? c2 : c1;
    return a.vary(c, 0.03);
  }));
  const terrazzo = (base, chips) => P((a, t) => each(a, t, (x, y) => {
    const n = pixNoise(x, y, 41);
    return n < 0.18 ? a.vary(chips[(x * 3 + y * 5) % chips.length], 0.06) : a.vary(base, 0.025);
  }));
  const clayTiles = (c) => P((a, t) => each(a, t, (x, y) => {
    if ((x & 7) === 7 || (y & 7) === 7) return a.vary([200, 190, 176], 0.03);
    return a.vary(a.sh(c, 0.9 + (((x >> 3) + (y >> 3) * 2) % 3) * 0.06), 0.04);
  }));
  const carpet = (c) => P((a, t) => each(a, t, (x, y) => a.vary(a.sh(c, (x + y) % 2 ? 0.96 : 1.03), 0.05)));

  const def = (group, name, tile, kind) => {
    const id = cube(name, tile, { paint: { tile, kind, tiles: rotTiles(tile) }, place: () => null, sound: kind === 'floor' ? 'wood' : 'cloth' });
    V11.paints[group].push(id);
    return id;
  };
  // Motivo grande: un dibujo de n x n bloques (fn(a, X, Y) da el color del píxel X, Y del dibujo entero, de 16n x 16n). Se
  // reparte solo por la posición de cada cara (paintTileAt). El icono es el dibujo entero reducido. No se gira.
  const defBig = (group, name, n, fn, kind) => {
    const grid = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) grid.push(P((a, t) => each(a, t, (x, y) => fn(a, c * 16 + x, r * 16 + y))));
    const icon = P((a, t) => each(a, t, (x, y) => fn(a, Math.floor((x + 0.5) * n), Math.floor((y + 0.5) * n))));
    const id = cube(name, icon, { paint: { tile: icon, kind, big: n, grid }, place: () => null, sound: kind === 'floor' ? 'stone' : 'cloth' });
    V11.paints[group].push(id);
    return id;
  };
  // Capa de encima (musgo, manchas, grietas...): casilla con partes transparentes que se dibuja sobre la cara, encima de la
  // pintura o del bloque. La quita el cepillo.
  const defDecal = (name, painter) => {
    const tile = newTile((a, t) => { a.blank(t); painter(a, t); });
    const id = cube(name, tile, { paint: { tile, kind: 'decal' }, place: () => null, sound: 'cloth', opaque: false, flatIcon: true });
    V11.paints.decal.push(id);
    return id;
  };
  // Pinturas lisas.
  for (const [n, c] of [['Pintura blanca', [236, 234, 228]], ['Pintura blanco roto', [232, 226, 210]], ['Pintura crema', [238, 222, 186]],
    ['Pintura amarillo pastel', [240, 224, 140]], ['Pintura ocre', [204, 156, 72]], ['Pintura terracota', [190, 104, 70]],
    ['Pintura rojo inglés', [150, 40, 36]], ['Pintura rosa palo', [228, 184, 184]], ['Pintura lila', [184, 160, 206]],
    ['Pintura verde salvia', [160, 180, 150]], ['Pintura verde oliva', [120, 128, 70]], ['Pintura verde inglés', [40, 84, 56]],
    ['Pintura azul cielo', [150, 190, 226]], ['Pintura azul Francia', [50, 90, 170]], ['Pintura azul marino', [30, 44, 86]],
    ['Pintura gris perla', [196, 198, 200]], ['Pintura gris antracita', [64, 66, 72]], ['Pintura negra', [30, 30, 32]]]) def('wall', n, plain(c), 'wall');
  // Papel pintado.
  def('paper', 'Papel de rayas crema y oro', stripes([236, 222, 186], [200, 164, 80]), 'wall');
  def('paper', 'Papel de rayas verdes', stripes([226, 232, 214], [96, 140, 100]), 'wall');
  def('paper', 'Papel de rayas azules', stripes([230, 236, 244], [90, 120, 180]), 'wall');
  def('paper', 'Papel adamascado rojo', damask([136, 28, 34], [186, 62, 60]), 'wall');
  def('paper', 'Papel adamascado verde', damask([48, 84, 58], [96, 136, 96]), 'wall');
  def('paper', 'Papel adamascado azul y oro', damask([34, 50, 98], [200, 164, 80]), 'wall');
  def('paper', 'Papel de flores', floral([236, 226, 206], [204, 90, 112], [110, 140, 90]), 'wall');
  def('paper', 'Papel de rombos', harlequin([214, 194, 154], [178, 148, 108]), 'wall');
  def('paper', 'Papel de lunares', dots([238, 222, 202], [182, 82, 92]), 'wall');
  def('paper', 'Papel de toile azul', toile([238, 234, 224], [60, 90, 150]), 'wall');
  def('paper', 'Papel art decó', deco([28, 32, 36], [206, 170, 90]), 'wall');
  def('paper', 'Papel de cuadros escoceses', tartan([40, 70, 54], [150, 36, 40], [220, 200, 120]), 'wall');
  // Revestimientos de pared.
  def('cladding', 'Friso de madera', wainscot([140, 98, 60]), 'wall');
  def('cladding', 'Friso de madera blanco', wainscot([232, 228, 218]), 'wall');
  def('cladding', 'Alicatado blanco', subway([240, 240, 236], [170, 170, 166]), 'wall');
  def('cladding', 'Alicatado verde', subway([96, 150, 120], [200, 200, 190]), 'wall');
  def('cladding', 'Azulejo de Talavera', talavera(), 'wall');
  def('cladding', 'Estuco veneciano', stucco([206, 178, 146], 0.12), 'wall');
  def('cladding', 'Enlucido de cal', stucco([240, 238, 230], 0.05), 'wall');
  // Techos.
  def('ceiling', 'Artesonado de madera', woodCoffer([132, 90, 54]), 'wall');
  def('ceiling', 'Casetones de escayola', plasterCoffer([236, 234, 226]), 'wall');
  def('ceiling', 'Casetones dorados', coffer([214, 172, 70], [40, 56, 108], [226, 190, 90]), 'wall');
  def('ceiling', 'Techo pintado de cielo', sky(), 'wall');
  def('ceiling', 'Techo de vigas', beams([96, 66, 40], [236, 232, 220]), 'wall');
  // Suelos.
  def('floor', 'Tarima de roble', planks([170, 124, 76]), 'floor');
  def('floor', 'Tarima de nogal', planks([106, 72, 46]), 'floor');
  def('floor', 'Tarima de haya', planks([214, 176, 128]), 'floor');
  def('floor', 'Tarima blanqueada', planks([222, 212, 194]), 'floor');
  def('floor', 'Tarima gris', planks([150, 146, 140]), 'floor');
  def('floor', 'Parqué en espiga', herringbone([172, 126, 78]), 'floor');
  def('floor', 'Parqué de damas', P((a, t) => paintParquet(a, t, [160, 116, 70])), 'floor');
  def('floor', 'Suelo de mármol blanco', marble([232, 230, 226], [150, 150, 156]), 'floor');
  def('floor', 'Suelo de mármol negro', marble([40, 40, 44], [190, 190, 196]), 'floor');
  def('floor', 'Mármol ajedrezado', checker([232, 230, 226], [36, 36, 40], 8), 'floor');
  def('floor', 'Azulejo ajedrezado', checker([236, 234, 228], [40, 40, 44], 4), 'floor');
  def('floor', 'Baldosa hidráulica', hydraulic([226, 214, 190], [150, 52, 42], [60, 80, 70]), 'floor');
  def('floor', 'Baldosa hidráulica azul', hydraulic([230, 228, 220], [50, 80, 150], [214, 170, 60]), 'floor');
  def('floor', 'Terrazo', terrazzo([206, 200, 190], [[150, 60, 50], [70, 70, 74], [230, 230, 226], [190, 150, 90]]), 'floor');
  def('floor', 'Barro cocido', clayTiles([186, 98, 62]), 'floor');
  def('floor', 'Moqueta roja', carpet([150, 32, 40]), 'floor');
  def('floor', 'Moqueta azul', carpet([44, 64, 120]), 'floor');
  def('floor', 'Moqueta gris', carpet([120, 120, 124]), 'floor');

  // --- Para palacios y castillos ---
  const FLEUR = ['..#..', '.###.', '#.#.#', '#####', '..#..', '.###.'];
  const motifCells = (bg, fg, bitmap, k = 0.03) => P((a, t) => each(a, t, (x, y) => {
    const row = y >> 3, u = ((x + (row & 1) * 4) & 7) - 1, v = (y & 7) - 1;
    const on = v >= 0 && v < bitmap.length && u >= 0 && u < bitmap[0].length && bitmap[v][u] === '#';
    return a.vary(on ? fg : bg, k);
  }));
  const boiserie = (panel, molding) => P((a, t) => each(a, t, (x, y) => {
    const d = Math.min(x, y, 15 - x, 15 - y);
    if (d === 0) return a.vary(a.sh(panel, 0.82), 0.02);
    if (d === 3) return a.vary(molding, 0.05);
    if (d === 4 && (x < 8) === (y < 8)) return a.vary(a.sh(panel, 0.9), 0.02);
    return a.vary(a.sh(panel, d < 3 ? 1.04 : 1), 0.02);
  }));
  const mirror = () => P((a, t) => each(a, t, (x, y) => {
    const d = Math.min(x, y, 15 - x, 15 - y);
    if (d === 0) return a.vary([214, 176, 80], 0.06);
    if (x === 8 || y === 8) return [150, 160, 170];
    const s = (x + y) % 16, sheen = s >= 5 && s <= 7 ? 0.25 : 0;
    return a.mix([150, 170, 190], [240, 244, 248], 0.25 + sheen + (15 - y) * 0.015);
  }));
  const ashlar = (c) => P((a, t) => each(a, t, (x, y) => {
    const row = y >> 3, off = (row & 1) * 4, m = (y & 7) === 7 || ((x + off) & 7) === 7;
    if (m) return a.vary(a.sh(c, 0.68), 0.04);
    const tone = 0.9 + ((((x + off) >> 3) * 3 + row * 5) % 4) * 0.05;
    return a.vary(a.sh(c, tone), 0.06);
  }));
  // Tapiz de verdura: hojas grandes en diagonal (con su nervio) y florecillas sobre fondo oscuro, con el tejido marcado.
  const tapestry = (base, leaf, flower) => P((a, t) => each(a, t, (x, y) => {
    const leaves = [[4, 4, 1], [11.5, 3, -1], [7.5, 9.5, -1], [14, 11, 1], [2.5, 12.5, 1], [10, 14.5, -1]];
    let c = base;
    for (const [cx, cy, s] of leaves) {
      for (const ox of [-16, 0, 16]) for (const oy of [-16, 0, 16]) {
        const dx = x - cx - ox, dy = y - cy - oy, u = (dx + s * dy) * 0.7071, v = (-s * dx + dy) * 0.7071;
        if ((u / 3.2) ** 2 + (v / 1.4) ** 2 < 1) c = Math.abs(v) < 0.4 ? a.sh(leaf, 0.7) : a.sh(leaf, 1.05 - u * 0.05);
      }
    }
    if ([[7, 3], [1, 7], [13, 6], [5, 14]].some(([fx, fy]) => Math.abs(x - fx) + Math.abs(y - fy) < 1.5)) c = flower;
    return a.vary(a.sh(c, (x + y) & 1 ? 0.94 : 1.04), 0.03);
  }));
  const heraldic = (c1, c2) => P((a, t) => each(a, t, (x, y) => {
    const quarter = ((x >> 3) + (y >> 3)) & 1, c = quarter ? c1 : c2, other = quarter ? c2 : c1;
    const u = x & 7, v = y & 7, cross = (u === 3 || u === 4) && v > 1 && v < 6 || (v === 3 || v === 4) && u > 1 && u < 6;
    return a.vary(cross ? other : c, 0.03);
  }));
  const starry = (bg, star) => P((a, t) => {
    each(a, t, (x, y) => a.vary(bg, 0.04));
    for (const [cx, cy] of [[3, 4], [11, 2], [7, 10], [14, 12], [1, 13]]) for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) a.px(t, (cx + dx + 16) % 16, (cy + dy + 16) % 16, dx || dy ? a.sh(star, 0.85) : star);
  });
  const laceria = (wood, strap) => P((a, t) => each(a, t, (x, y) => {
    const dx = Math.abs(x - 7.5), dy = Math.abs(y - 7.5);
    const on = Math.abs(dx - dy) < 0.6 || Math.abs(dx + dy - 7) < 0.6 || Math.abs(Math.max(dx, dy) - 4.5) < 0.6 || Math.min(x, y, 15 - x, 15 - y) === 0;
    return a.vary(on ? strap : a.sh(wood, 0.9 + ((x * 3 + y) % 5) * 0.03), 0.04);
  }));
  const paintedBeams = (wood, plaster, c1, c2) => P((a, t) => each(a, t, (x, y) => {
    if (x < 5) {
      if (x === 0 || x === 4) return a.vary(a.sh(wood, 0.75), 0.04);
      if (x === 2 && (y & 3) === 1) return a.vary((y >> 2) & 1 ? c1 : c2, 0.05);
      return a.vary(wood, 0.04);
    }
    return a.vary(plaster, 0.025);
  }));
  const versailles = (c) => P((a, t) => each(a, t, (x, y) => {
    const d = Math.min(x, y, 15 - x, 15 - y);
    if (d < 2) return a.vary(a.sh(c, d ? 0.95 : 0.7), 0.03);
    const p = Math.abs(x - y), q = Math.abs(x + y - 15);
    if (p < 1 || q < 1) return a.vary(a.sh(c, 0.7), 0.03);
    return a.vary(a.sh(c, ((x > y) !== (x + y > 15)) ? 1.06 : 0.94), 0.035);
  }));
  const flagstones = (c) => P((a, t) => {
    const rects = [[0, 0, 9, 6], [9, 0, 16, 4], [9, 4, 16, 11], [0, 6, 6, 16], [6, 6, 9, 11], [6, 11, 16, 16]];
    rects.forEach(([x0, y0, x1, y1], i) => {
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const edge = x === x1 - 1 || y === y1 - 1;
        a.px(t, x, y, a.vary(a.sh(c, edge ? 0.66 : 0.88 + (i % 3) * 0.07), 0.06));
      }
    });
  });
  const royalCarpet = (red, gold) => P((a, t) => each(a, t, (x, y) => {
    const d = Math.min(x, y, 15 - x, 15 - y), m = Math.abs(x - 7.5) + Math.abs(y - 7.5);
    if (d === 1) return a.vary(gold, 0.05);
    if (d === 0 || d === 2) return a.vary(a.sh(red, 0.7), 0.04);
    if (m < 3) return a.vary(m < 1.5 ? a.sh(red, 0.75) : gold, 0.05);
    return a.vary(a.sh(red, (x + y) & 1 ? 0.97 : 1.03), 0.04);
  }));
  const rushMat = (c) => P((a, t) => each(a, t, (x, y) => {
    const h = ((x >> 1) + (y >> 1)) & 1, s = h ? (y & 1 ? 0.92 : 1.06) : (x & 1 ? 0.92 : 1.06);
    return a.vary(a.sh(c, s * (h ? 1 : 0.94)), 0.04);
  }));
  const starMosaic = (bg, star, inner) => P((a, t) => each(a, t, (x, y) => {
    const dx = Math.abs(x - 7.5), dy = Math.abs(y - 7.5);
    const outer = dx + dy < 7 || Math.max(dx, dy) < 4.8, core = dx + dy < 3.6 || Math.max(dx, dy) < 2.4;
    return a.vary(core ? inner : outer ? star : bg, 0.035);
  }));
  def('paper', 'Papel de flor de lis azul y oro', motifCells([36, 52, 110], [214, 176, 80], FLEUR), 'wall');
  def('paper', 'Papel de flor de lis rojo y oro', motifCells([128, 26, 32], [214, 176, 80], FLEUR), 'wall');
  def('paper', 'Brocado dorado', damask([186, 146, 66], [234, 202, 112]), 'wall');
  def('paper', 'Seda adamascada verde y oro', damask([42, 92, 62], [206, 172, 86]), 'wall');
  def('cladding', 'Boiserie blanca y oro', boiserie([238, 234, 222], [212, 172, 74]), 'wall');
  def('cladding', 'Boiserie azul y oro', boiserie([150, 172, 196], [212, 172, 74]), 'wall');
  def('cladding', 'Espejo de galería', mirror(), 'wall');
  def('cladding', 'Chapado de sillería', ashlar([172, 166, 152]), 'wall');
  def('cladding', 'Piedra encalada', ashlar([226, 222, 210]), 'wall');
  def('cladding', 'Tapiz de verdura', tapestry([44, 62, 52], [104, 132, 70], [190, 70, 60]), 'wall');
  def('cladding', 'Paño heráldico', heraldic([150, 30, 36], [214, 176, 80]), 'wall');
  def('ceiling', 'Cielo estrellado', starry([26, 38, 92], [232, 196, 90]), 'wall');
  def('ceiling', 'Lacería de madera', laceria([92, 58, 34], [196, 160, 98]), 'wall');
  // Artesonados de madera lacada en blanco (el marco, algo más blanco que el panel, y su bisel en sombra).
  def('ceiling', 'Artesonado blanco', woodCoffer([240, 236, 226]), 'wall');
  def('ceiling', 'Artesonado blanco y oro', woodCoffer([240, 236, 226], [214, 176, 80]), 'wall');
  def('ceiling', 'Lacería blanca', laceria([226, 222, 212], [246, 244, 238]), 'wall');
  def('ceiling', 'Vigas pintadas', paintedBeams([110, 72, 42], [224, 206, 168], [170, 40, 36], [40, 110, 70]), 'wall');
  def('floor', 'Parqué de Versalles', versailles([170, 122, 72]), 'floor');
  def('floor', 'Losas de castillo', flagstones([150, 146, 136]), 'floor');
  def('floor', 'Alfombra real', royalCarpet([150, 26, 36], [214, 176, 80]), 'floor');
  def('floor', 'Esteras de junco', rushMat([196, 170, 104]), 'floor');
  def('floor', 'Baldosa de flor de lis', motifCells([170, 88, 54], [226, 190, 96], FLEUR, 0.05), 'floor');
  def('floor', 'Suelo de mármol rosa', marble([226, 186, 176], [170, 112, 110]), 'floor');
  def('floor', 'Suelo de mármol verde', marble([56, 106, 78], [196, 218, 200]), 'floor');
  def('floor', 'Mosaico de estrellas', starMosaic([40, 70, 56], [232, 228, 218], [150, 40, 40]), 'floor');

  // Herramientas para quitar: la rasqueta quita pinturas, papeles, revestimientos y techos; la palanqueta, los suelos.
  // Clic derecho en la cara; agachado, toda la superficie seguida del mismo acabado.
  const tool = (name, painter, kind) => {
    const id = cube(name, newTile((a, t) => { a.blank(t); painter(a, t); }), { shape: 'cross', solid: false, opaque: false, blocksLight: false, flatIcon: true, scraper: kind, place: () => null, sound: 'metal' });
    V11.paints.tools.push(id);
    return id;
  };
  V11.scraper = tool('Rasqueta', (a, t) => {
    for (let i = 0; i < 7; i++) { a.px(t, 3 + i, 12 - i, [120, 82, 48]); a.px(t, 4 + i, 12 - i, [150, 104, 60]); }       // mango
    for (let y = 1; y < 6; y++) for (let x = 9; x < 15; x++) if (x - 9 + (5 - y) < 8) a.px(t, x, y, a.sh([196, 200, 206], 1.1 - (x - 9) * 0.05)); // hoja
  }, 'wall');
  V11.floorBar = tool('Palanqueta para suelos', (a, t) => {
    for (let i = 0; i < 11; i++) { a.px(t, 3 + i, 14 - i, [70, 74, 82]); a.px(t, 4 + i, 14 - i, [110, 114, 122]); }
    a.px(t, 2, 14, [70, 74, 82]); a.px(t, 2, 13, [70, 74, 82]); a.px(t, 3, 15, [110, 114, 122]);           // uña de abajo
    a.px(t, 14, 3, [110, 114, 122]); a.px(t, 15, 3, [70, 74, 82]); a.px(t, 15, 2, [70, 74, 82]);            // punta de arriba
  }, 'floor');

  // Mármoles grises (añadidos después: detrás de las herramientas, para no mover ningún identificador). El de rombos lleva
  // el dibujo de la terracota vidriada gris claro (paintGlazed, blocks-v7.js: anillos de rombos y la cruz en diagonal),
  // como piedra incrustada sobre el mármol, con su veta.
  const GRAY = [150, 150, 146];
  def('floor', 'Suelo de mármol gris', marble(GRAY, [96, 96, 100]), 'floor');
  def('floor', 'Mármol gris con rombos', P((a, t) => each(a, t, (x, y) => {
    const u = Math.min(x, 15 - x), v = Math.min(y, 15 - y);
    const vein = Math.abs(Math.sin(x * 0.55 + y * 0.32 + Math.sin(y * 0.45) * 1.6)) < 0.08;
    let c = a.sh(GRAY, 0.96 + pixNoise(x >> 2, y >> 2, 3) * 0.08);
    if ((u + v) % 5 === 0) c = a.sh(GRAY, 0.62);                             // rombos, de piedra oscura
    else if (u === v) c = a.mix(GRAY, [255, 255, 255], 0.45);               // la cruz, de mármol claro
    else if (vein) c = a.sh(GRAY, 0.8);
    return a.vary(c, 0.025);
  })), 'floor');

  // Parqués en más colores (también detrás, por lo mismo): de damas, en espiga y de Versalles, cada uno en claro (haya),
  // cerezo, nogal, wengué, blanqueado y gris. Los de antes son de roble. V11.parquet: bloque -> orden en el menú (por
  // dibujo y, dentro de cada uno, de claro a oscuro).
  V11.parquet = new Map();
  const lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  const tones = [['claro', [214, 176, 128]], ['de cerezo', [172, 94, 60]], ['de nogal', [106, 72, 46]], ['wengué', [64, 46, 36]],
    ['blanqueado', [222, 212, 194]], ['gris', [150, 146, 140]]];
  [['Parqué de damas', (c) => P((a, t) => paintParquet(a, t, c)), [160, 116, 70]], ['Parqué en espiga', herringbone, [172, 126, 78]],
    ['Parqué de Versalles', versailles, [170, 122, 72]]].forEach(([base, painter, oak], k) => {
    const orig = V11.paints.floor.find((i) => BLOCKS[i].name === base);
    if (orig) V11.parquet.set(orig, k * 1000 + 300 - lum(oak));
    for (const [nm, c] of tones) V11.parquet.set(def('floor', base + ' ' + nm, painter(c), 'floor'), k * 1000 + 300 - lum(c));
  });

  // Más revestimientos y techos (también detrás de todo, por lo mismo).
  // Piedra de río: cantos redondeados (celdas alrededor de unos centros, con la junta donde se tocan dos), sin costuras.
  const riverStone = (c, mortar) => P((a, t) => {
    const pts = [[3, 3], [10, 2], [14, 8], [6, 9], [1, 13], [10, 13], [13, 1], [8, 5.5]];
    each(a, t, (x, y) => {
      let d1 = 99, d2 = 99, k = 0;
      pts.forEach(([px, py], i) => { for (const ox of [-16, 0, 16]) for (const oy of [-16, 0, 16]) {
        const d = Math.hypot(x - px - ox, (y - py - oy) * 1.25);
        if (d < d1) { d2 = d1; d1 = d; k = i; } else if (d < d2) d2 = d;
      } });
      if (d2 - d1 < 1.2) return a.vary(mortar, 0.05);
      return a.vary(a.sh(c, (0.82 + (k % 4) * 0.08) * (1.08 - d1 * 0.035)), 0.04);
    });
  });
  const tongueGroove = (c) => P((a, t) => each(a, t, (x, y) => {
    const k = x & 3;
    if (k === 0) return a.vary(a.sh(c, 0.7), 0.02);
    return a.vary(a.sh(c, (k === 1 ? 1.08 : 1) * ((y * 7 + (x >> 2) * 5) % 9 === 0 ? 0.92 : 1)), 0.03);
  }));
  const glassMosaic = (colors) => P((a, t) => each(a, t, (x, y) => {
    if ((x & 3) === 3 || (y & 3) === 3) return a.vary([214, 214, 210], 0.03);
    const c = colors[((x >> 2) * 7 + (y >> 2) * 3) % colors.length];
    return (x & 3) === 0 && (y & 3) === 0 ? a.mix(c, [255, 255, 255], 0.45) : a.vary(c, 0.04);
  }));
  const capitone = (c) => P((a, t) => each(a, t, (x, y) => {
    const p = (x + y) & 15, q = (x - y + 16) & 15;
    const sp = Math.min(p, 16 - p), sq = Math.min(q, 16 - q);
    if ((sp < 1.2 && sq < 1.2)) return a.sh(c, 0.4);                                  // botón
    if (sp === 0 || sq === 0) return a.vary(a.sh(c, 0.62), 0.03);                     // pespunte
    return a.vary(a.sh(c, 0.82 + Math.min(sp, sq) * 0.05), 0.03);                     // el acolchado, más alto en medio
  }));
  const fairFaced = (c) => P((a, t) => each(a, t, (x, y) => {
    const hole = [[4, 4], [12, 4], [4, 12], [12, 12]].map(([hx, hy]) => Math.hypot(x - hx + 0.5, y - hy + 0.5)).reduce((m, v) => Math.min(m, v), 9);
    if (hole < 1) return a.sh(c, 0.45);
    if (hole < 1.7) return a.sh(c, 1.1);
    if (x === 0 || y === 0) return a.vary(a.sh(c, 0.85), 0.02);
    return a.vary(a.sh(c, 0.93 + pixNoise(x >> 1, y >> 1, 13) * 0.1), 0.03);
  }));
  const cork = (c) => P((a, t) => each(a, t, (x, y) => {
    const n = pixNoise(x, y, 29);
    return a.vary(n < 0.15 ? a.sh(c, 0.6) : n > 0.88 ? a.sh(c, 1.25) : a.sh(c, 0.92 + n * 0.12), 0.05);
  }));
  const slats = (c) => P((a, t) => each(a, t, (x, y) => {
    if ((y & 3) === 3) return a.vary(a.sh(c, 0.45), 0.03);
    return a.vary(a.sh(c, 0.9 + ((y >> 2) % 3) * 0.06 - ((x * 5 + y * 3) % 11 === 0 ? 0.06 : 0)), 0.03);
  }));
  const reeds = (straw, beam) => P((a, t) => each(a, t, (x, y) => {
    if (y < 4) return a.vary(a.sh(beam, y === 3 ? 0.75 : 1 - ((x * 3) % 5 === 0 ? 0.08 : 0)), 0.03);   // viga
    if (y === 9) return a.vary(a.sh(straw, 0.6), 0.04);                                             // atadura
    return a.vary(a.sh(straw, x & 1 ? 0.88 : 1.05), 0.04);
  }));
  const pressedTin = (c) => P((a, t) => each(a, t, (x, y) => {
    const d = Math.min(x, y, 15 - x, 15 - y), r = Math.hypot(x - 7.5, y - 7.5);
    if (d === 1) return a.sh(c, 1.18);
    if (d === 2) return a.sh(c, 0.72);
    if (Math.abs(r - 3.6) < 0.6) return a.sh(c, x + y < 15 ? 1.2 : 0.75);
    if (r < 1.2) return a.sh(c, 1.15);
    if (d > 2 && (Math.abs(x - y) < 0.6 || Math.abs(x + y - 15) < 0.6) && r > 4.4) return a.sh(c, 0.85);
    return a.vary(c, 0.02);
  }));
  const vaultBrick = (beam, brick, mortar) => P((a, t) => each(a, t, (x, y) => {
    if (x < 3) return a.vary(a.sh(beam, x === 2 ? 0.7 : 1 - ((y * 5) % 7 === 0 ? 0.1 : 0)), 0.03);   // vigueta
    // Hiladas de rasillas entre vigueta y vigueta: de 3 de alto y 6 de largo, a tresbolillo, con su junta.
    const row = y >> 2, off = (row & 1) * 3, u = (x - 3 + off) % 6;
    if ((y & 3) === 3 || u === 5) return a.vary(mortar, 0.04);
    return a.vary(a.sh(brick, (0.9 + ((row * 3 + Math.floor((x - 3 + off) / 6)) % 3) * 0.06) * ((y & 3) === 0 ? 1.06 : 1)), 0.05);
  }));
  const octagons = (frame, panel, corner) => P((a, t) => each(a, t, (x, y) => {
    const dx = Math.abs(x - 7.5), dy = Math.abs(y - 7.5), lit = x + y < 15;
    const inside = Math.max(dx, dy) < 7 && dx + dy < 10;
    if (!inside) return a.vary(corner, 0.04);
    if (Math.max(dx, dy) > 5.8 || dx + dy > 8.6) return a.vary(a.sh(frame, 1.08), 0.03);
    if (Math.max(dx, dy) > 4.8 || dx + dy > 7.4) return a.vary(a.sh(frame, lit ? 0.72 : 1), 0.03);
    return a.vary(panel, 0.03);
  }));
  const plasterRose = (c) => P((a, t) => each(a, t, (x, y) => {
    const dx = x - 7.5, dy = y - 7.5, r = Math.hypot(dx, dy), petal = Math.abs(Math.cos(Math.atan2(dy, dx) * 4));
    const edge = 2.4 + petal * 3.2;
    if (r < 1.3) return a.sh(c, 0.8);
    if (r < edge - 0.8) return a.sh(c, 1.08 - r * 0.012);
    if (r < edge) return a.sh(c, 0.84);
    if (Math.abs(r - 7.2) < 0.5) return a.sh(c, 0.86);                               // anillo de moldura
    return a.vary(a.sh(c, 0.96), 0.01);
  }));
  def('cladding', 'Ladrillo visto', P((a, t) => a.brick(t, [156, 76, 56], [184, 176, 164])), 'wall');
  def('cladding', 'Ladrillo pintado de blanco', P((a, t) => a.brick(t, [234, 232, 226], [206, 204, 198])), 'wall');
  def('cladding', 'Piedra de río', riverStone([150, 140, 126], [104, 100, 94]), 'wall');
  def('cladding', 'Machihembrado de madera', tongueGroove([168, 122, 76]), 'wall');
  def('cladding', 'Machihembrado blanco', tongueGroove([236, 234, 228]), 'wall');
  def('cladding', 'Mosaico de vidrio azul', glassMosaic([[60, 130, 170], [40, 100, 150], [90, 160, 190], [30, 80, 130]]), 'wall');
  def('cladding', 'Capitoné de terciopelo rojo', capitone([150, 30, 40]), 'wall');
  def('cladding', 'Capitoné de terciopelo verde', capitone([40, 92, 62]), 'wall');
  def('cladding', 'Hormigón visto', fairFaced([156, 156, 152]), 'wall');
  def('cladding', 'Corcho', cork([178, 132, 84]), 'wall');
  def('ceiling', 'Techo de lamas de madera', slats([172, 126, 80]), 'wall');
  def('ceiling', 'Techo de cañizo', reeds([206, 182, 120], [104, 70, 42]), 'wall');
  def('ceiling', 'Techo de chapa estampada', pressedTin([196, 198, 202]), 'wall');
  def('ceiling', 'Bovedilla de ladrillo', vaultBrick([96, 66, 40], [182, 96, 62], [206, 196, 180]), 'wall');
  def('ceiling', 'Casetones octogonales', octagons([238, 236, 228], [226, 224, 216], [196, 160, 80]), 'wall');
  def('ceiling', 'Techo de escayola con florón', plasterRose([238, 236, 228]), 'wall');
  // Revestimientos de madera oscura (también detrás de todo).
  def('cladding', 'Friso de nogal', wainscot([94, 62, 40]), 'wall');
  def('cladding', 'Friso de wengué', wainscot([60, 42, 32]), 'wall');
  def('cladding', 'Machihembrado de nogal', tongueGroove([100, 66, 42]), 'wall');
  def('cladding', 'Machihembrado wengué', tongueGroove([62, 44, 34]), 'wall');
  def('cladding', 'Boiserie de nogal', boiserie([96, 64, 40], [66, 42, 26]), 'wall');
  def('cladding', 'Boiserie de nogal y oro', boiserie([96, 64, 40], [212, 172, 74]), 'wall');
  def('cladding', 'Panelado de caoba', boiserie([112, 50, 36], [80, 32, 22]), 'wall');

  // ---- Fachadas (de pared: las quita la rasqueta) ----
  // Revoco: enlucido de fachada, más basto que el estuco, con grano.
  const render = (c) => P((a, t) => each(a, t, (x, y) => a.vary(a.sh(c, 0.93 + pixNoise(x >> 1, y >> 1, 37) * 0.1 - (pixNoise(x, y, 5) < 0.12 ? 0.08 : 0)), 0.03)));
  for (const [n, c] of [['Revoco blanco', [236, 232, 220]], ['Revoco ocre', [214, 170, 96]], ['Revoco rosa', [222, 168, 150]],
    ['Revoco amarillo albero', [226, 190, 92]], ['Revoco azul añil', [92, 128, 178]], ['Revoco verde agua', [150, 196, 180]], ['Revoco terracota', [186, 104, 72]]]) def('facade', n, render(c), 'wall');
  // Esgrafiado: revoco de dos capas, con el dibujo rascado en la de encima (rombos con un círculo).
  def('facade', 'Esgrafiado', P((a, t) => each(a, t, (x, y) => {
    const u = x & 7, v = y & 7, du = Math.abs(u - 3.5), dv = Math.abs(v - 3.5);
    const cut = Math.abs(du + dv - 3) < 0.6 || Math.abs(Math.hypot(du, dv) - 1.4) < 0.5;
    return a.vary(cut ? [150, 136, 118] : [222, 206, 176], 0.03);
  })), 'wall');
  // Azulejo portugués: cuartos de círculo azules en cada casilla, que forman círculos entre cuatro.
  def('facade', 'Azulejo portugués', P((a, t) => each(a, t, (x, y) => {
    const u = x & 7, v = y & 7;
    if (u === 7 || v === 7) return a.vary([206, 204, 196], 0.03);
    const r = Math.hypot(u, v), r2 = Math.hypot(6 - u, 6 - v);
    if (Math.abs(r - 4.5) < 0.6 || Math.abs(r2 - 4.5) < 0.6) return a.vary([36, 74, 156], 0.05);
    if (r < 1.6 || r2 < 1.6) return a.vary([60, 100, 180], 0.05);
    return a.vary([240, 238, 230], 0.02);
  })), 'wall');
  def('facade', 'Ladrillo amarillo', P((a, t) => a.brick(t, [214, 180, 112], [196, 186, 170])), 'wall');
  def('facade', 'Revestimiento de mampostería', riverStone([160, 150, 134], [206, 198, 182]), 'wall');
  // Sillería de fachada: sillares grandes (16 x 8) a tresbolillo, con la junta hundida y el canto biselado.
  def('facade', 'Sillería de fachada', P((a, t) => each(a, t, (x, y) => {
    const row = y >> 3, u = (x + (row & 1) * 8) & 15, v = y & 7;
    if (v === 7 || u === 15) return a.vary([118, 112, 102], 0.04);
    if (v === 0 || u === 0) return a.vary([214, 206, 190], 0.03);
    return a.vary(a.sh([190, 182, 166], 0.94 + pixNoise(x >> 1, y >> 1, 9) * 0.1), 0.03);
  })), 'wall');
  // Entramado de madera (motivo de 2 x 2): enlucido blanco con pies derechos, travesaño y una cruz de San Andrés.
  defBig('facade', 'Entramado pintado', 2, (a, X, Y) => {
    const beam = X < 3 || X > 28 || Y < 3 || (Y > 14 && Y < 18) || Math.abs(X - Y) < 2.2 || Math.abs(X + Y - 31) < 2.2;
    if (beam) return a.vary(a.sh([86, 56, 34], (X + Y * 3) % 7 === 0 ? 0.85 : 1), 0.04);
    return a.vary([234, 230, 218], 0.02);
  }, 'wall');

  // ---- Motivos grandes ----
  const W3 = 48;
  // Rosetón de escayola (techo, 3 x 3): pétalos en relieve, anillo de perlas y molduras.
  defBig('big', 'Rosetón de escayola', 3, (a, X, Y) => {
    const c = [238, 236, 228], dx = X - 23.5, dy = Y - 23.5, r = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    const petal = Math.abs(Math.cos(ang * 6)), edge = 7 + petal * 7;
    if (r < 3) return a.sh(c, 0.82);
    if (r < edge - 1.2) return a.sh(c, 1.12 - r * 0.004 - (Math.abs(Math.sin(ang * 6)) < 0.1 ? 0.14 : 0));
    if (r < edge) return a.sh(c, 0.68);
    if (Math.abs(r - 17) < 0.7) return a.sh(c, 0.84);
    if (Math.abs(r - 19) < 0.8) return a.sh(c, Math.floor((ang + Math.PI) * 9) % 2 ? 1.08 : 0.78);   // perlas
    if (Math.abs(r - 21) < 0.7) return a.sh(c, 0.86);
    return a.vary(a.sh(c, 0.9), 0.01);
  }, 'wall');
  // Fresco de nubes (techo, 3 x 3): cielo más claro en el centro, nubes y marco dorado.
  defBig('big', 'Fresco de nubes', 3, (a, X, Y) => {
    if (X < 2 || Y < 2 || X > W3 - 3 || Y > W3 - 3) return a.vary([214, 176, 80], 0.06);
    const r = Math.hypot(X - 23.5, Y - 23.5) / 24;
    const cloud = Math.sin(X * 0.21 + Math.sin(Y * 0.17) * 2) + Math.sin(Y * 0.25 + Math.cos(X * 0.13) * 2) + Math.sin((X + Y) * 0.09);
    const sky = a.mix([255, 244, 214], [140, 186, 236], Math.min(1, r * 1.1));
    return a.vary(cloud > 0.6 ? a.mix(sky, [255, 255, 252], Math.min(1, (cloud - 0.6) * 1.2)) : sky, 0.02);
  }, 'wall');
  // Escudo heráldico (pared, 2 x 2): escudo cuartelado en azur y oro, con su borde, sobre terciopelo rojo.
  defBig('big', 'Escudo heráldico', 2, (a, X, Y) => {
    const dx = X - 15.5, half = Y < 4 ? -1 : Y < 18 ? 10 : 10 * Math.sqrt(Math.max(0, 1 - ((Y - 18) / 11) ** 2));
    const inShield = Y >= 4 && Math.abs(dx) <= half;
    if (!inShield) return a.vary(a.sh([140, 26, 34], (X + Y) & 1 ? 0.95 : 1.03), 0.03);
    if (Math.abs(dx) > half - 1.3 || Y < 5.3) return a.vary([226, 190, 92], 0.05);
    const q = (dx < 0) !== (Y < 16);
    const cross = Math.abs(dx) < 1 || Math.abs(Y - 16) < 1;
    return a.vary(cross ? [240, 236, 226] : q ? [38, 62, 140] : [222, 180, 70], 0.04);
  }, 'wall');
  // Rosa de los vientos (suelo, 3 x 3): estrella de ocho puntas en mármol, con anillo, sobre mármol blanco.
  defBig('big', 'Rosa de los vientos', 3, (a, X, Y) => {
    const dx = X - 23.5, dy = Y - 23.5, r = Math.hypot(dx, dy);
    for (let k = 0; k < 8; k++) {
      const ang = (k * Math.PI) / 4, L = k % 2 ? 13 : 22, ux = Math.sin(ang), uy = -Math.cos(ang);
      const u = dx * ux + dy * uy, v = dx * -uy + dy * ux, wd = k % 2 ? 3 : 4.2;
      if (u >= 0 && u <= L && Math.abs(v) <= wd * (1 - u / L)) {
        const dark = v > 0;
        return a.vary(k % 2 ? (dark ? [140, 36, 36] : [214, 120, 110]) : (dark ? [48, 48, 54] : [196, 196, 200]), 0.03);
      }
    }
    if (r < 2.5) return a.vary([214, 176, 80], 0.05);
    if (Math.abs(r - 18) < 0.8 || Math.abs(r - 20) < 0.6) return a.vary([60, 60, 66], 0.03);
    return a.vary(a.sh([232, 230, 226], 0.97 + Math.sin(X * 0.4 + Y * 0.23) * 0.03), 0.02);
  }, 'floor');
  // Alfombra persa (suelo, 3 x 3): campo rojo con medallón azul y oro, enjutas en las esquinas y cenefa.
  defBig('big', 'Alfombra persa', 3, (a, X, Y) => {
    const d = Math.min(X, Y, W3 - 1 - X, W3 - 1 - Y), dx = Math.abs(X - 23.5), dy = Math.abs(Y - 23.5);
    if (d < 1) return a.vary([200, 190, 160], 0.05);                                   // flecos
    if (d < 5) return a.vary(d === 1 || d === 4 ? [226, 186, 90] : (X + Y) % 4 < 2 ? [30, 40, 90] : [150, 40, 40], 0.04);   // cenefa
    const m = dx + dy;
    if (m < 9) return a.vary(m < 3 ? [226, 186, 90] : [30, 44, 100], 0.04);           // medallón
    if (m < 10.5) return a.vary([226, 186, 90], 0.05);
    const cx = Math.min(X - 5, W3 - 6 - X), cy = Math.min(Y - 5, W3 - 6 - Y);
    if (cx + cy < 8) return a.vary([30, 44, 100], 0.04);                                // enjutas
    if ((X * 7 + Y * 13) % 23 === 0) return a.vary([226, 186, 90], 0.08);              // florecillas
    return a.vary(a.sh([150, 30, 36], (X + Y) & 1 ? 0.95 : 1.03), 0.03);
  }, 'floor');
  // Mosaico romano (suelo, 3 x 3): teselas, con cenefa de ajedrezado y una flor de ocho pétalos en el centro.
  defBig('big', 'Mosaico romano', 3, (a, X, Y) => {
    const d = Math.min(X, Y, W3 - 1 - X, W3 - 1 - Y), grout = (X % 2 === 1 && Y % 2 === 1);
    let c;
    if (d < 2) c = [40, 38, 36];
    else if (d < 6) c = ((X >> 1) + (Y >> 1)) & 1 ? [40, 38, 36] : [228, 220, 200];
    else if (d < 7) c = [168, 70, 46];
    else {
      const dx = X - 23.5, dy = Y - 23.5, r = Math.hypot(dx, dy), ang = Math.atan2(dy, dx), petal = Math.abs(Math.cos(ang * 4));
      c = r < 3 ? [214, 170, 70] : r < 5 + petal * 9 ? (r > 3 + petal * 9 ? [168, 70, 46] : [222, 140, 100]) : Math.abs(r - 16) < 1 ? [40, 38, 36] : [232, 224, 204];
    }
    return a.vary(grout ? a.sh(c, 0.85) : c, 0.04);
  }, 'floor');

  // ---- Capas de encima (desgaste): con partes transparentes; se ponen sobre cualquier pintura o bloque pintable ----
  const rnd = (seed) => rng11(seed);
  defDecal('Musgo', (a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (pixNoise(x >> 1, y >> 1, 3) * 0.6 + pixNoise(x, y, 8) * 0.4 > 0.78 - y * 0.028) a.px(t, x, y, a.vary([72, 112, 44], 0.2)); });
  defDecal('Manchas de humedad', (a, t) => {
    for (const [cx, cy, R] of [[5, 6, 4.5], [12, 11, 3.5]]) for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const r = Math.hypot(x - cx, (y - cy) * 1.2);
      if (Math.abs(r - R) < 0.7) a.px(t, x, y, a.vary([110, 92, 62], 0.1));
      else if (r < R && (x + y) % 2 === 0) a.px(t, x, y, a.vary([150, 132, 98], 0.1));
    }
  });
  defDecal('Desconchón', (a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const inside = ((x - 8) / 6) ** 2 + ((y - 9) / 4.5) ** 2 + pixNoise(x, y, 61) * 0.5 < 1.1;
      if (!inside) continue;
      const edge = ((x - 8) / 6) ** 2 + ((y - 9) / 4.5) ** 2 + pixNoise(x, y, 61) * 0.5 > 0.85;
      const mortar = (y & 3) === 3 || ((x + ((y >> 2) & 1) * 4) & 7) === 7;
      a.px(t, x, y, edge ? a.vary([226, 222, 210], 0.05) : mortar ? a.vary([180, 172, 160], 0.05) : a.vary([156, 76, 56], 0.12));
    }
  });
  defDecal('Hollín', (a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (pixNoise(x, y, 19) < 0.85 - y * 0.055) a.px(t, x, y, a.vary([34, 32, 30], 0.2)); });
  defDecal('Grietas', (a, t) => {
    const r = rnd(77);
    const crack = (x, y, n) => { for (let i = 0; i < n; i++) { a.px(t, x, y, [40, 38, 36]); x += r() < 0.5 ? 1 : 0; y += 1; if (r() < 0.3) x -= 1; if (x < 0 || x > 15 || y > 15) return; if (r() < 0.12) crack(x, y, 5); } };
    crack(4, 0, 16); crack(11, 3, 9);
  });
  defDecal('Óxido', (a, t) => { for (let x = 0; x < 16; x++) { const L = 3 + ((x * 7) % 11); if ((x * 5) % 3 === 0) continue; for (let y = 0; y < L; y++) if (pixNoise(x, y, 11) < 0.8 - y / L * 0.4) a.px(t, x, y, a.vary([150, 78, 34], 0.15)); } });
  defDecal('Suciedad', (a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (pixNoise(x, y, 23) < (y - 6) * 0.08) a.px(t, x, y, a.vary([96, 80, 58], 0.15)); });
  defDecal('Cartel pegado', (a, t) => {
    for (let y = 2; y < 14; y++) for (let x = 3; x < 13; x++) {
      if (x + y > 23 && pixNoise(x, y, 4) < 0.6) continue;                           // esquina rota
      let c = [232, 224, 196];
      if (y < 5) c = [180, 40, 40];
      else if ((y === 7 || y === 9 || y === 11) && x > 4 && x < 11 + (y & 2)) c = [60, 56, 52];
      a.px(t, x, y, a.vary(c, 0.04));
    }
  });
  defDecal('Hiedra pintada', (a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (pixNoise(x, y, 51) < 0.42 && (x * 3 + y) % 7 !== 0) a.px(t, x, y, a.vary([54, 108, 40], 0.22)); });
  defDecal('Pintada', (a, t) => {
    const r = rnd(5);
    for (const col of [[220, 40, 120], [40, 160, 220], [250, 200, 40]]) {
      let x = 2 + r() * 12, y = 3 + r() * 10;
      for (let i = 0; i < 26; i++) { a.px(t, Math.round(x), Math.round(y), col); a.px(t, Math.round(x) + 1, Math.round(y), col); x += (r() - 0.5) * 3; y += (r() - 0.5) * 2; x = Math.max(1, Math.min(13, x)); y = Math.max(1, Math.min(14, y)); }
    }
  });
  // Cepillo: quita la capa de encima (y nada más).
  V11.brush = cube('Cepillo', newTile((a, t) => {
    a.blank(t);
    for (let i = 0; i < 8; i++) { a.px(t, 2 + i, 13 - i, [120, 82, 48]); a.px(t, 3 + i, 13 - i, [150, 104, 60]); }
    for (let y = 2; y < 8; y++) for (let x = 9; x < 15; x++) if (x + y > 12 && x + y < 19) a.px(t, x, y, y > 5 ? [220, 200, 150] : [90, 60, 36]);
  }), { shape: 'cross', solid: false, opaque: false, blocksLight: false, flatIcon: true, scraper: 'decal', place: () => null, sound: 'cloth' });
  V11.paints.tools.push(V11.brush);
}

// ---------- Menú ----------
// Naturaleza > Plantas de maceta (las macetas, la de siempre incluida, y las plantas nuevas) y Enredaderas.
// Tejados: un grupo por cada material nuevo, delante de Chimeneas; los remates, en Remates.
{
  const addGroup = (tabName, name, items, before) => {
    const t = INVENTORY_TABS.find((x) => x.name === tabName);
    if (!t || !t.groups) return;
    for (const g of t.groups) g.items = g.items.filter((id) => !items.includes(id));
    let i = before ? t.groups.findIndex((g) => g.name === before) : -1;
    if (i < 0) i = t.groups.length;
    t.groups.splice(i, 0, { name, items });
    t.items = t.groups.flatMap((g) => g.items);
  };
  const nat = INVENTORY_TABS.find((x) => x.name === 'Naturaleza');
  const after = nat && nat.groups ? nat.groups[nat.groups.findIndex((g) => g.name === 'Plantas y flores') + 1] : null;
  // La maceta de siempre se va de Adornos a su grupo, con las demás.
  for (const t of INVENTORY_TABS) if (t.groups) { for (const g of t.groups) g.items = g.items.filter((id) => id !== DECOR2.pot); t.items = t.groups.flatMap((g) => g.items); }
  addGroup('Naturaleza', 'Plantas de maceta', [DECOR2.pot, ...V11.containers, V11.hanging, ...V11.plants.map((p) => p.id)], after && after.name);
  addGroup('Naturaleza', 'Enredaderas', [BLOCKS.findIndex((d) => d && d.name === 'Hiedra'), ...V11.vines].filter((id) => id > 0), after && after.name);
  for (const r of V11.roofs) {
    const nm = r.name[0].toUpperCase() + r.name.slice(1);
    addGroup('Tejados', nm, [r.mat, r.stairs, r.slab, r.steep, r.softLow, r.softHigh, r.ridge, r.spireLow, r.spireHigh, ...r.narrow], 'Chimeneas');
  }
  const t = INVENTORY_TABS.find((x) => x.name === 'Tejados');
  const g = t && t.groups && t.groups.find((x) => x.name === 'Remates');
  if (g) g.items.push(...V11.finials);
  const ch = t && t.groups && t.groups.find((x) => x.name === 'Chimeneas');
  if (ch) {
    // Ordenadas por material (ladrillo, piedra, ladrillo de toba, piedra de catedral) y, en cada uno, conducto, remate
    // abierto y remate con tapa; lo que no es de esos materiales (el remate de metal), al final.
    ch.items.push(...V11.chimneys);
    const mats = ['ladrillo', 'piedra', 'ladrillo de toba', 'piedra de catedral'];
    const matOf = (n) => { const m = /\(([^)]+)\)$/.exec(n) || /^Chimenea de (.+)$/.exec(n); const i = m ? mats.indexOf(m[1]) : -1; return i < 0 ? mats.length : i; };
    const pieceOf = (n) => (/^Chimenea /.test(n) ? 0 : /abierto/.test(n) ? 1 : /con tapa/.test(n) ? 2 : 3);
    const key = (id) => matOf(BLOCKS[id].name) * 10 + pieceOf(BLOCKS[id].name);
    ch.items = ch.items.map((id, i) => [id, i]).sort((a, b) => key(a[0]) - key(b[0]) || a[1] - b[1]).map((x) => x[0]);
  }
  if (t && t.groups) t.items = t.groups.flatMap((x) => x.items);
  // Pestaña nueva: Pinturas (detrás de Colores).
  const P = V11.paints;
  // Suelos ordenados por tipo (tarimas, parqués, mármoles, baldosas y azulejos, piedra y mosaico, moquetas y alfombras);
  // los parqués, por dibujo y de claro a oscuro (V11.parquet); lo demás, en el orden en que se crearon.
  const floorKinds = [/^Tarima/, /^Parqué/, /[Mm]ármol/, /^(Baldosa|Azulejo|Terrazo|Barro)/, /^(Losas|Mosaico)/, /^(Moqueta|Alfombra|Esteras)/];
  const floorKind = (id) => { const i = floorKinds.findIndex((re) => re.test(BLOCKS[id].name)); return i < 0 ? floorKinds.length : i; };
  const order = (id, i) => (V11.parquet.has(id) ? V11.parquet.get(id) : i);
  const floors = P.floor.map((id, i) => [id, i]).sort((a, b) => floorKind(a[0]) - floorKind(b[0]) || order(...a) - order(...b)).map((x) => x[0]);
  // Revestimientos ordenados por tipo: maderas (frisos, machihembrados, boiseries y panelados), azulejos y mosaicos,
  // piedra y ladrillo, enlucidos, telas y lo demás; dentro de cada tipo, en el orden en que se crearon.
  const cladKinds = [/^Friso/, /^Machihembrado/, /^(Boiserie|Panelado)/, /^(Alicatado|Azulejo|Mosaico)/, /^(Ladrillo|Piedra|Chapado|Hormigón)/,
    /^(Estuco|Enlucido|Corcho)/, /^(Tapiz|Paño|Capitoné)/];
  const cladKind = (id) => { const i = cladKinds.findIndex((re) => re.test(BLOCKS[id].name)); return i < 0 ? cladKinds.length : i; };
  const cladding = P.cladding.map((id, i) => [id, i]).sort((a, b) => cladKind(a[0]) - cladKind(b[0]) || a[1] - b[1]).map((x) => x[0]);
  const groups = [['Pinturas', P.wall], ['Papel pintado', P.paper], ['Revestimientos', cladding], ['Techos', P.ceiling.slice().sort((a, b) => BLOCKS[a].name.localeCompare(BLOCKS[b].name, 'es'))],
    ['Suelos', floors], ['Fachadas', P.facade], ['Motivos grandes', P.big], ['Desgaste', P.decal], ['Para quitar', P.tools]].map(([name, items]) => ({ name, items: items.slice() }));
  const tab = { name: 'Pinturas', groups, items: groups.flatMap((x) => x.items) };
  const ci = INVENTORY_TABS.findIndex((x) => x.name === 'Colores');
  INVENTORY_TABS.splice(ci >= 0 ? ci + 1 : INVENTORY_TABS.length, 0, tab);
}

// ---------- Menú: la pestaña Medieval se reparte por lo que es cada cosa ----------
// Los materiales (sillería, adobe) van a Construcción; arcos, bóvedas, columnas y murallas, a una pestaña nueva,
// Arquitectura (en el sitio de Medieval); banderas, estandartes, escudos y lo de granja y oficios, a Adornos; la armería,
// a Armas; el atril, a Muebles; toldos y cuerda, a Ciudad; y lo que quede (el suelo de juncos), a Más materiales. Solo
// cambia dónde se ven en el menú: cada cosa conserva su orden y sus números.
{
  const T = (name) => INVENTORY_TABS.find((t) => t.name === name);
  const med = T('Medieval');
  if (med && med.groups) {
    const all = med.groups.flatMap((g) => g.items), taken = new Set();
    const take = (re) => all.filter((id) => !taken.has(id) && re.test(BLOCKS[id].name)).map((id) => { taken.add(id); return id; });
    const toGroup = (tabName, groupName, items) => {
      const t = T(tabName);
      if (!t || !items.length) return;
      if (!t.groups) t.groups = [{ name: tabName, items: t.items.slice() }];
      let g = t.groups.find((x) => x.name === groupName);
      if (!g) t.groups.push((g = { name: groupName, items: [] }));
      g.items.push(...items.filter((id) => !g.items.includes(id)));
      t.items = t.groups.flatMap((x) => x.items);
    };
    const materials = take(/^(Sillería|Adobe)/);
    const arcs = take(/^(Arco|Nervio|Tracería)/);
    const columns = take(/^(Basa|Fuste|Capitel|Contrafuerte)/);
    const walls = take(/^(Almena|Tronera|Gárgola)/);
    const flags = take(/^Bandera/);
    const banners = take(/^(Estandarte|Pendón|Gallardete|Banderín|Guirnalda)/);
    const shields = take(/^Escudo/);
    const armory = take(/^(Armero|Armadura|Muela|Diana|Maniquí)/);
    const farm = take(/^(Fardo|Pila|Rueda|Brocal|Carreta|Fragua|Tocón|Rueca|Colmena|Cepo)/);
    const lectern = take(/^Atril/);
    const city = take(/^(Toldo|Cuerda)/);
    const rest = all.filter((id) => !taken.has(id));
    toGroup('Construcción', 'Piedra y roca', materials);
    toGroup('Construcción', 'Más materiales', rest);
    toGroup('Adornos', 'Banderas', flags);
    toGroup('Adornos', 'Estandartes y banderines', banners);
    toGroup('Adornos', 'Escudos', shields);
    toGroup('Adornos', 'Granja y oficios', farm);
    toGroup('Armas', 'Armería y entrenamiento', armory);
    toGroup('Muebles', 'Más del interior', lectern);
    toGroup('Ciudad', 'Ciudad', city);
    const groups = [['Arcos y bóvedas', arcs], ['Columnas', columns], ['Murallas', walls]].filter(([, l]) => l.length).map(([name, items]) => ({ name, items }));
    INVENTORY_TABS.splice(INVENTORY_TABS.indexOf(med), 1, { name: 'Arquitectura', groups, items: groups.flatMap((g) => g.items) });
  }
}

// ---------- Cortinas largas: de palacio (sobrecortina con ondas, borlas y fleco) y con bandó ----------
// Se cuelgan de la pared como la hiedra (4 orientaciones) y se forman solas según las que tengan alrededor (de la misma
// clase y mirando igual): apiladas, una cortina de la altura que se quiera (la de arriba lleva la sobrecortina; la de
// abajo, el fleco); en fila, una cortina ancha. Clic derecho abre o cierra la cortina entera (game.js, toggleCurtain):
// abierta, la tela se recoge a los lados, con su alzapaño en el tercio de abajo, y la sobrecortina se queda arriba.
// Estado: orientación (0-3) + 4 si está abierta. Se alarga también con clic en la parte de abajo de una que ya esté puesta.
// CURTAIN_RIGHT[d]: hacia dónde queda la derecha de quien mira la cortina colgada en la pared d (DIR_XZ).
const CURTAIN_RIGHT = [[1, 0], [0, 1], [-1, 0], [0, -1]];
V11.curtains = [];
{
  const GOLD = [222, 182, 86];
  // Tela con pliegues (más clara en el lomo de cada uno: cada pliegue es una caja de 2 de ancho) y un brillo suave.
  const drape = (c, hem) => newTile((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (hem && y >= 14) { a.px(t, x, y, (x + y) & 1 ? a.sh(GOLD, 0.8) : GOLD); continue; }    // fleco de abajo
      const k = [1.12, 1.0, 0.82, 0.94][x & 3];
      a.px(t, x, y, a.vary(a.sh(c, k * (0.97 + Math.sin(y * 0.4 + x) * 0.03)), 0.02));
    }
  });
  // Sobrecortina de palacio: dos ondas por bloque, con sus pliegues curvos, galón dorado arriba, fleco bajo la onda y una
  // borla en cada unión. Lo de debajo de la onda es transparente.
  const swag = (c) => newTile((a, t) => {
    a.blank(t);
    for (let x = 0; x < 16; x++) {
      const u = x & 7, edge = 8 + Math.round(3.5 * Math.sin((Math.PI * (u + 0.5)) / 8));
      for (let y = 0; y < 16; y++) {
        if (y < 2) { a.px(t, x, y, a.vary(y ? a.sh(GOLD, 0.8) : GOLD, 0.04)); continue; }
        if (y < edge) {
          // Más clara arriba y en sombra hacia el borde de la onda (así se ve la curva aunque la tela de detrás sea igual).
          const fold = (y + Math.round(2.5 * Math.sin((Math.PI * (u + 0.5)) / 8))) % 3 === 0;
          a.px(t, x, y, a.vary(a.sh(c, (fold ? 0.8 : 1.12) * (1.08 - ((y - 2) / Math.max(1, edge - 2)) * 0.4)), 0.03));
          continue;
        }
        if (y < edge + 2 && (x & 1) === 0) { a.px(t, x, y, GOLD); continue; }
        if (u === 0 && y < 15) a.px(t, x, y, a.sh(GOLD, y > 12 ? 0.85 : 1));                      // borla
      }
    }
  });
  // Bandó: sobrecortina recta, con dos vivos dorados y fleco abajo.
  const pelmet = (c) => newTile((a, t) => {
    a.blank(t);
    for (let y = 0; y < 14; y++) for (let x = 0; x < 16; x++) {
      if (y === 1 || y === 9) a.px(t, x, y, GOLD);
      else if (y < 10) a.px(t, x, y, a.vary(a.sh(c, 1.02 - y * 0.012), 0.02));
      else if ((x & 1) === 0) a.px(t, x, y, a.sh(GOLD, y > 12 ? 0.8 : 1));
    }
  });
  const tCord = newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, (x + y) % 3 ? GOLD : a.sh(GOLD, 0.7)); });

  // Cajas (en dieciseisavos, para la pared al norte: z = 0; la sala hacia z+) de cada trozo según lo que tenga alrededor.
  const piece = (tiles, style, up, down, left, right, open, tie) => {
    const out = [], add = (b, t) => out.push([b, t]);
    const dt = down ? tiles.drape : tiles.hem;
    if (!open) for (let i = 0; i < 8; i++) add([i * 2, 0, 0.5, i * 2 + 2, up ? 16 : 15.8, i & 1 ? 2 : 3], dt);   // cerrada: pliegues
    else {
      // Abierta: la tela recogida en los lados que no siguen con otra (en una sola, a los dos lados).
      const sides = [];
      if (!left) sides.push(0);
      if (!right) sides.push(1);
      for (const s of sides) {
        // La tela, de 4,6 de ancho y algo separada del borde; el alzapaño la rodea sin salirse del bloque (si sus caras
        // coincidieran con las de la tela, parpadearían).
        const x0 = s ? 11 : 0.4;
        for (let i = 0; i < 3; i++) add([x0 + i * 4.6 / 3, 0, 0.5, x0 + (i + 1) * 4.6 / 3, up ? 16 : 15.8, i & 1 ? 3 : 4.4], dt);
        if (tie) add(s ? [10.7, 5.5, 0.3, 15.85, 7, 5.6] : [0.15, 5.5, 0.3, 5.3, 7, 5.6], tiles.cord);   // alzapaño
      }
    }
    if (!up) add(style === 'swag' ? [0, 2, 3.2, 16, 16, 5] : [0, 2, 3.2, 16, 16, 4.6], tiles.top);     // sobrecortina
    return out;
  };
  const kinds = [['Cortina de palacio', 'swag'], ['Cortina con bandó', 'pelmet']];
  const colors = [['carmesí', [150, 24, 36]], ['burdeos', [100, 22, 34]], ['azul real', [34, 52, 130]], ['verde esmeralda', [26, 96, 64]],
    ['dorada', [196, 152, 60]], ['morada', [92, 40, 110]], ['crema', [226, 212, 180]], ['blanca', [236, 234, 226]]];
  for (const [kname, style] of kinds) for (const [cname, c] of colors) {
    const tiles = { drape: drape(c, false), hem: drape(c, true), top: style === 'swag' ? swag(c) : pelmet(c), cord: tCord };
    const base = newIds(8), cache = new Map();
    const boxesFor = (d, key, args) => {
      const k = d * 256 + key;
      let bs = cache.get(k);
      if (!bs) { bs = piece(tiles, style, ...args).map(([b, t]) => Object.assign(box(rot16(b, d)), { t })); cache.set(k, bs); }
      return bs;
    };
    const full = (d) => boxesFor(d, 0b0000000, [false, true, false, false, false, false]);
    for (let s = 0; s < 8; s++) {
      const d = s & 3, open = s >= 4;
      defBlock(base + s, kname + ' ' + cname, tiles.drape, {
        shape: 'boxes', boxes: full(d), solid: false, opaque: false, blocksLight: false, cullSelf: false, sound: 'cloth',
        item: base, interact: 'curtain', curtain: { base, open }, flatIcon: false,
        shapeFn: (get, x, y, z, id) => {
          const dd = (id - base) & 3, op = id - base >= 4, [rx, rz] = CURTAIN_RIGHT[dd];
          const same = (dx, dy, dz) => { const o = get(x + dx, y + dy, z + dz); return o >= base && o < base + 8 && ((o - base) & 3) === dd; };
          const up = same(0, 1, 0), down = same(0, -1, 0), left = same(-rx, 0, -rz), right = same(rx, 0, rz);
          let tie = false;
          if (op) {
            let below = 0, above = 0;
            while (below < 12 && same(0, -below - 1, 0)) below++;
            while (above < 12 && same(0, above + 1, 0)) above++;
            tie = below === Math.floor((below + above) / 3);
          }
          const key = (up << 0) | (down << 1) | (left << 2) | (right << 3) | (op << 4) | (tie << 5);
          return boxesFor(dd, key + 1, [up, down, left, right, op, tie]);
        },
        // En la pared (o colgada de otra igual que tenga encima).
        canStay: (get, x, y, z, id) => {
          const dd = (id - base) & 3, [dx, dz] = DIR_XZ[dd], o = get(x, y + 1, z);
          return BLOCKS[get(x + dx, y, z + dz)].solid || (o >= base && o < base + 8 && ((o - base) & 3) === dd);
        },
        // Clic en una pared: mirando hacia fuera de ella. Clic debajo de una igual: la alarga hacia abajo.
        place: (cc) => {
          if (cc.n[1] === -1 && cc.target >= base && cc.target < base + 8) return cc.target;
          return cc.n[1] === 0 ? base + dirIndex(-cc.n[0], -cc.n[2]) : null;
        },
        rotate: (id) => base + (((id - base) + 1) & 3) + (id - base >= 4 ? 4 : 0),
      });
    }
    BLOCKS[base].itemBoxes = full(2);
    V11.curtains.push(base);
  }
  // Menú: Muebles > Cortinas largas, detrás de las cortinas de siempre.
  const t = INVENTORY_TABS.find((x) => x.name === 'Muebles');
  if (t && t.groups) {
    const i = t.groups.findIndex((g) => g.name === 'Cortinas');
    t.groups.splice(i >= 0 ? i + 1 : t.groups.length, 0, { name: 'Cortinas largas', items: V11.curtains.slice() });
    t.items = t.groups.flatMap((g) => g.items);
  }
}

// ---------- Más mosaicos y motivos grandes ----------
// Como los de la pestaña Pinturas (motivos grandes: defBig; se ponen con un clic, centrados; agachado, rellenan). Van
// aquí, detrás de todo, para no mover ningún identificador; al menú, en Pinturas > Motivos grandes y Suelos.
{
  const P = (painter) => newTile(painter);
  const each = (a, t, f) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, f(x, y)); };
  const added = [], smalls = [];
  const defBig = (name, n, fn, kind) => {
    const grid = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) grid.push(P((a, t) => each(a, t, (x, y) => fn(a, c * 16 + x, r * 16 + y))));
    const icon = P((a, t) => each(a, t, (x, y) => fn(a, Math.floor((x + 0.5) * n), Math.floor((y + 0.5) * n))));
    const id = cube(name, icon, { paint: { tile: icon, kind, big: n, grid }, place: () => null, sound: kind === 'floor' ? 'stone' : 'cloth' });
    V11.paints.big.push(id);
    added.push(id);
  };
  // Teselas: cuadritos de 2 x 2 con su junta (más oscura) a la derecha y abajo.
  const tess = (a, X, Y, c) => a.vary((X & 1) && (Y & 1) ? a.sh(c, 0.82) : c, 0.05);
  const W = 48, C = 23.5;

  defBig('Mosaico de olas', 3, (a, X, Y) => {
    const d = Math.min(X, Y, W - 1 - X, W - 1 - Y);
    if (d < 1) return tess(a, X, Y, [40, 38, 36]);
    if (d < 8) {                                                   // cenefa de olas («perro corredor»)
      const t = d === Math.min(X, W - 1 - X) ? Y : X, s = d - 1;
      return tess(a, X, Y, s > 2.6 + 2.4 * Math.sin((t * Math.PI) / 6) ? [40, 90, 160] : [236, 230, 214]);
    }
    if (d < 9) return tess(a, X, Y, [40, 38, 36]);
    const wave = Math.sin(X * 0.5 + Math.sin(Y * 0.3) * 2) > 0.85;
    const fish = [[17, 18], [30, 26], [21, 33]].some(([fx, fy]) => ((X - fx) / 3) ** 2 + ((Y - fy) / 1.6) ** 2 < 1 || (X - fx - 3.5 >= 0 && X - fx - 3.5 < 1.5 && Math.abs(Y - fy) < 1.6));
    return tess(a, X, Y, fish ? [226, 120, 50] : wave ? [140, 190, 220] : [56, 120, 176]);
  }, 'floor');
  defBig('Mosaico bizantino', 3, (a, X, Y) => {
    const dx = X - C, dy = Y - C, r = Math.hypot(dx, dy), d = Math.min(X, Y, W - 1 - X, W - 1 - Y);
    let c = a.sh([214, 172, 70], 0.9 + ((X * 7 + Y * 13) % 5) * 0.05);           // oro
    if (d < 2) c = [120, 30, 40];
    else if (d < 6 && (Math.floor(X / 4) + Math.floor(Y / 4)) % 2 === 0 && Math.abs(Math.min(X, W - 1 - X) - Math.min(Y, W - 1 - Y)) < 30) c = d < 4 ? [120, 30, 40] : c;
    if (r < 14) c = (Math.abs(dx) < 2 || Math.abs(dy) < 2) && r < 10 ? [232, 200, 96] : [30, 46, 110];
    if (Math.abs(r - 15) < 1 && Math.floor((Math.atan2(dy, dx) + Math.PI) * 6) % 2 === 0) c = [244, 240, 228];   // perlas
    return tess(a, X, Y, c);
  }, 'floor');
  defBig('Zellige', 3, (a, X, Y) => {
    const dx = Math.abs(X - C), dy = Math.abs(Y - C), d = Math.min(X, Y, W - 1 - X, W - 1 - Y);
    if (d < 3) return a.vary(((X >> 1) + (Y >> 1)) & 1 ? [30, 30, 32] : [236, 232, 220], 0.03);
    const star = (s) => dx + dy < s * 1.42 || Math.max(dx, dy) < s;
    if (star(3.5)) return a.vary([236, 232, 220], 0.03);
    if (star(7)) return a.vary([30, 110, 80], 0.04);
    if (star(7.8)) return a.vary([30, 30, 32], 0.03);
    const sector = Math.floor(((Math.atan2(Y - C, X - C) + Math.PI) / (Math.PI / 4)) + 0.5) % 4;
    const cols = [[40, 80, 160], [236, 232, 220], [200, 150, 60], [30, 110, 80]];
    if (star(16)) return a.vary(cols[sector], 0.04);
    if (star(17)) return a.vary([30, 30, 32], 0.03);
    return a.vary(((Math.floor(X / 4) + Math.floor(Y / 4)) & 1) ? [40, 80, 160] : [236, 232, 220], 0.03);
  }, 'floor');
  defBig('Laberinto romano', 3, (a, X, Y) => {
    const dx = X - C, dy = Y - C, ring = Math.max(Math.abs(dx), Math.abs(dy));
    if (ring > 22.5) return tess(a, X, Y, [40, 38, 36]);
    if (ring < 3.5) return tess(a, X, Y, [168, 60, 44]);                          // el centro
    const k = Math.floor((ring - 3.5) / 3), wall = ((ring - 3.5) % 3) < 1;
    const gap = k % 2 ? dy < 0 && Math.abs(dx) < 1.6 : dy > 0 && Math.abs(dx) < 1.6;   // la entrada de cada vuelta
    return tess(a, X, Y, wall && !gap ? [40, 38, 36] : [232, 224, 204]);
  }, 'floor');
  defBig('Opus sectile', 3, (a, X, Y) => {
    const dx = X - C, dy = Y - C, r = Math.hypot(dx, dy), m = Math.max(Math.abs(dx), Math.abs(dy)), d = Math.min(X, Y, W - 1 - X, W - 1 - Y);
    const vein = (c) => a.vary(Math.abs(Math.sin(X * 0.5 + Y * 0.3 + Math.sin(Y * 0.4) * 1.5)) < 0.08 ? a.sh(c, 0.8) : c, 0.02);
    if (d < 2) return vein([40, 90, 60]);
    if ([[-16, -16], [16, -16], [-16, 16], [16, 16]].some(([cx, cy]) => Math.hypot(dx - cx, dy - cy) < 4.5)) return vein([140, 40, 46]);
    if (r < 12) return vein(r < 11 ? [140, 40, 46] : [232, 228, 218]);                // pórfido
    if (m < 16) return vein(m < 15 ? [40, 90, 60] : [232, 228, 218]);                  // serpentina
    return vein([232, 228, 218]);
  }, 'floor');
  defBig('Tablero de ajedrez', 2, (a, X, Y) => {
    const d = Math.min(X, Y, 31 - X, 31 - Y);
    if (d < 2) return a.vary(a.sh([96, 62, 36], d ? 1 : 0.8), 0.04);
    const sq = (Math.floor((X - 2) / 3.5) + Math.floor((Y - 2) / 3.5)) & 1;
    return a.vary(sq ? [52, 40, 30] : [228, 214, 186], 0.03);
  }, 'floor');
  defBig('Alfombra de medallón azul', 3, (a, X, Y) => {
    const d = Math.min(X, Y, W - 1 - X, W - 1 - Y), m = Math.abs(X - C) + Math.abs(Y - C);
    if (d < 1) return a.vary([200, 190, 160], 0.05);
    if (d < 5) return a.vary(d === 1 || d === 4 ? [226, 186, 90] : (X + Y) % 4 < 2 ? [150, 30, 36] : [30, 40, 90], 0.04);
    if (m < 9) return a.vary(m < 3 ? [226, 186, 90] : [150, 30, 36], 0.04);
    if (m < 10.5) return a.vary([226, 186, 90], 0.05);
    const cx = Math.min(X - 5, W - 6 - X), cy = Math.min(Y - 5, W - 6 - Y);
    if (cx + cy < 8) return a.vary([150, 30, 36], 0.04);
    if ((X * 7 + Y * 13) % 23 === 0) return a.vary([226, 186, 90], 0.08);
    return a.vary(a.sh([30, 44, 100], (X + Y) & 1 ? 0.95 : 1.03), 0.03);
  }, 'floor');
  defBig('Rosetón gótico', 3, (a, X, Y) => {
    const dx = X - C, dy = Y - C, r = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    const stone = [184, 178, 164];
    if (r > 22) return a.vary(a.sh(stone, ((X >> 3) + (Y >> 2)) % 2 ? 0.95 : 1.02), 0.03);
    if (r > 20) return a.vary(a.sh(stone, 0.8), 0.03);
    const sec = (ang + Math.PI) / (Math.PI / 6), within = sec - Math.floor(sec);
    if (r > 6 && (within < 0.12 || within > 0.88)) return a.vary(a.sh(stone, 0.85), 0.03);   // parteluces
    if (Math.abs(r - 6) < 1 || Math.abs(r - 14) < 0.8) return a.vary(a.sh(stone, 0.85), 0.03);
    if (r < 6) return a.vary(Math.abs(Math.cos(ang * 2)) > 0.6 ? [230, 190, 60] : [180, 40, 50], 0.05);
    return a.vary(Math.floor(sec) % 2 ? (r < 14 ? [40, 70, 170] : [180, 40, 50]) : (r < 14 ? [180, 40, 50] : [40, 120, 80]), 0.05);
  }, 'wall');
  defBig('Mural de paisaje', 3, (a, X, Y) => {
    const d = Math.min(X, Y, W - 1 - X, W - 1 - Y);
    if (d < 2) return a.vary(d ? [190, 150, 64] : [120, 90, 40], 0.04);
    const mountain = Y > 17 + 5 * Math.sin(X * 0.14) + 3 * Math.sin(X * 0.43);
    const hill = Y > 28 + 3.5 * Math.sin(X * 0.11 + 1.3);
    const lake = ((X - 30) / 10) ** 2 + ((Y - 38) / 3.5) ** 2 < 1;
    const tree = Math.abs(X - 12) < 1.6 - (34 - Y) * 0.06 && Y > 20 && Y < 36;
    if (tree) return a.vary([40, 72, 44], 0.06);
    if (lake) return a.vary([110, 160, 200], 0.04);
    if (hill) return a.vary(a.sh([96, 140, 70], 1 - (Y - 28) * 0.012), 0.05);
    if (mountain) return a.vary(a.sh([120, 130, 150], 1.1 - (Y - 14) * 0.02), 0.04);
    return a.vary(a.mix([150, 196, 236], [250, 236, 210], Y / 22), 0.02);
  }, 'wall');
  defBig('Pavo real', 3, (a, X, Y) => {
    const dx = X - C, dy = Y - 44, r = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    const bg = [24, 52, 56];
    if (((X - C) / 3) ** 2 + ((Y - 40) / 6) ** 2 < 1) return a.vary([30, 70, 170], 0.05);     // cuerpo
    if (Math.abs(X - C) < 1.2 && Y > 30 && Y < 36) return a.vary([30, 70, 170], 0.05);           // cuello
    if (dy < -2 && r < 40) {
      const feather = (ang + Math.PI) / (Math.PI / 14), w = feather - Math.floor(feather);
      if (r > 26) {
        const ex = Math.cos((Math.floor(feather) + 0.5) * (Math.PI / 14) - Math.PI) * 31 + C, ey = Math.sin((Math.floor(feather) + 0.5) * (Math.PI / 14) - Math.PI) * 31 + 44;
        const e = Math.hypot(X - ex, Y - ey);
        if (e < 1.3) return [30, 50, 140];
        if (e < 2.4) return [220, 180, 60];
        if (e < 3.3) return [40, 140, 90];
      }
      return a.vary(w < 0.15 ? [60, 110, 70] : a.sh([50, 150, 100], 0.8 + r / 120), 0.05);
    }
    return a.vary(bg, 0.03);
  }, 'wall');
  defBig('Panel de azulejos con florero', 3, (a, X, Y) => {
    const d = Math.min(X, Y, W - 1 - X, W - 1 - Y), blue = [36, 74, 156];
    if (d < 3) return a.vary(d === 1 ? [240, 238, 230] : blue, 0.04);
    if (X % 8 === 7 || Y % 8 === 7) return a.vary([200, 198, 190], 0.03);                       // juntas
    const dx = Math.abs(X - C);
    const vase = Y > 30 && Y < 44 && dx < (Y < 34 ? 3 : 3 + Math.sin(((Y - 34) / 10) * Math.PI) * 4);
    if (vase) return a.vary(Math.abs(Y - 37) < 0.6 ? [230, 190, 60] : blue, 0.05);
    for (const [fx, fy, c] of [[C, 14, [200, 50, 60]], [C - 7, 19, [230, 190, 60]], [C + 7, 18, [60, 90, 170]], [C - 3, 24, [60, 90, 170]], [C + 4, 25, [200, 50, 60]]]) {
      if (Math.hypot(X - fx, Y - fy) < 2.6) return a.vary(Math.hypot(X - fx, Y - fy) < 1 ? [240, 220, 120] : c, 0.05);
      if (Math.abs(X - (C + (fx - C) * (31 - Y) / (31 - fy))) < 0.6 && Y > fy && Y < 31) return [60, 120, 70];   // tallos
    }
    return a.vary([242, 240, 232], 0.02);
  }, 'wall');
  defBig('Mapamundi', 3, (a, X, Y) => {
    const d = Math.min(X, Y, W - 1 - X, W - 1 - Y);
    if (d < 2) return a.vary(d ? [110, 72, 40] : [80, 52, 30], 0.04);
    const land = Math.sin(X * 0.21) + Math.sin(Y * 0.27 + 1) + Math.sin((X + Y) * 0.12 + 2) + Math.sin((X - Y) * 0.17) > 1.1;
    if ((X - 2) % 11 === 0 || (Y - 2) % 11 === 0) return a.vary(land ? [150, 120, 80] : [170, 160, 130], 0.03);   // meridianos
    const rose = Math.hypot(X - 9, Y - 38);
    if (rose < 4.5 && (Math.abs(X - 9) < 0.8 || Math.abs(Y - 38) < 0.8 || rose < 1.5)) return [140, 40, 40];
    return a.vary(land ? [196, 170, 110] : [214, 206, 172], 0.04);
  }, 'wall');
  defBig('Medallón dorado', 3, (a, X, Y) => {
    const dx = X - C, dy = Y - C, r = Math.hypot(dx, dy), ang = Math.atan2(dy, dx), gold = [222, 180, 80];
    if (r < 8) return a.vary(r < 7 ? [40, 60, 130] : gold, 0.04);
    if (r < 16) return a.vary(Math.abs(Math.sin(ang * 8)) > 0.55 ? gold : [244, 240, 230], 0.03);   // rayos
    if (Math.abs(r - 17) < 1) return a.vary(gold, 0.04);
    if (Math.abs(r - 19) < 0.8 && Math.floor((ang + Math.PI) * 8) % 2 === 0) return a.vary(gold, 0.05);   // cuentas
    if (Math.abs(r - 21) < 0.7) return a.vary(a.sh([238, 236, 228], 0.84), 0.02);
    return a.vary([238, 236, 228], 0.015);
  }, 'wall');

  // Mosaicos pequeños (de un bloque, se repiten): de teselas, hexagonal y ajedrezado menudo. Van a Suelos.
  const small = (name, painter) => {
    const tile = P(painter), id = cube(name, tile, { paint: { tile, kind: 'floor', tiles: rotTiles(tile) }, place: () => null, sound: 'stone' });
    V11.paints.floor.push(id);
    smalls.push(id);
  };
  small('Mosaico de teselas', (a, t) => each(a, t, (x, y) => {
    const cols = [[196, 170, 130], [168, 120, 84], [222, 210, 186], [140, 110, 80]];
    return (x & 1) && (y & 1) ? a.vary([96, 86, 74], 0.04) : a.vary(cols[((x >> 1) * 5 + (y >> 1) * 3) % 4], 0.05);
  }));
  small('Mosaico hexagonal', (a, t) => each(a, t, (x, y) => {
    const row = Math.floor(y / 4), u = (x + (row & 1) * 2) % 4, v = y % 4;
    const edge = v === 0 || (u === 0 && v > 0) || (u === 3 && v === 2);
    return a.vary(edge ? [120, 120, 118] : ((row + Math.floor((x + (row & 1) * 2) / 4)) % 3 === 0 ? [60, 60, 64] : [232, 230, 224]), 0.03);
  }));
  small('Mosaico ajedrezado menudo', (a, t) => each(a, t, (x, y) => a.vary(((x >> 1) + (y >> 1)) & 1 ? [40, 40, 44] : [236, 234, 228], 0.03)));

  // Al menú.
  const tab = INVENTORY_TABS.find((x) => x.name === 'Pinturas');
  if (tab) {
    const g = tab.groups.find((x) => x.name === 'Motivos grandes');
    if (g) g.items.push(...added);
    const s = tab.groups.find((x) => x.name === 'Suelos');
    if (s) { const i = s.items.findIndex((id) => BLOCKS[id].name === 'Mosaico de estrellas'); s.items.splice(i >= 0 ? i + 1 : s.items.length, 0, ...smalls); }
    tab.items = tab.groups.flatMap((x) => x.items);
  }
}

// ---------- Más techos ----------
// Siete de un bloque (se repiten) y tres motivos grandes de 3 x 3. También detrás de todo; al menú, en Pinturas > Techos
// (ordenados por nombre) y Motivos grandes.
{
  const P = (painter) => newTile(painter);
  const each = (a, t, f) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, f(x, y)); };
  const ceilings = [], bigs = [];
  const def = (name, tile) => { ceilings.push(cube(name, tile, { paint: { tile, kind: 'wall', tiles: rotTiles(tile) }, place: () => null, sound: 'cloth' })); };
  const defBig = (name, fn) => {
    const n = 3, grid = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) grid.push(P((a, t) => each(a, t, (x, y) => fn(a, c * 16 + x, r * 16 + y))));
    const icon = P((a, t) => each(a, t, (x, y) => fn(a, Math.floor((x + 0.5) * n), Math.floor((y + 0.5) * n))));
    bigs.push(cube(name, icon, { paint: { tile: icon, kind: 'wall', big: n, grid }, place: () => null, sound: 'cloth' }));
  };
  // Casetón: marco (fr), escalón con luz arriba a la izquierda, panel (pn) y un florón (rose) en el centro.
  const coffer = (fr, pn, rose, line) => P((a, t) => each(a, t, (x, y) => {
    const d = Math.min(x, y, 15 - x, 15 - y), lit = x + y < 15;
    if (d < 2) return a.vary(a.sh(fr, d ? 0.92 : 1.08), 0.03);
    if (d === 2) return a.vary(a.sh(fr, lit ? 0.7 : 1.05), 0.02);
    if (line && d === 3) return a.vary(line, 0.04);
    if (rose && Math.hypot(x - 7.5, y - 7.5) < 1.8) return a.vary(rose, 0.05);
    return a.vary(pn, 0.03);
  }));
  def('Casetones de madera oscura', coffer([74, 48, 30], [96, 64, 40], [58, 38, 24]));
  def('Casetones rojos y oro', coffer([214, 172, 74], [140, 30, 36], [230, 190, 90], [214, 172, 74]));
  def('Techo de lamas blancas', P((a, t) => each(a, t, (x, y) => ((y & 3) === 3 ? a.vary([150, 150, 146], 0.03) : a.vary([238, 236, 230], 0.02)))));
  // Artesonado mudéjar: lacería de madera con los huecos de la estrella pintados de colores.
  def('Artesonado mudéjar policromado', P((a, t) => each(a, t, (x, y) => {
    const dx = Math.abs(x - 7.5), dy = Math.abs(y - 7.5);
    const strap = Math.abs(dx - dy) < 0.6 || Math.abs(dx + dy - 7) < 0.6 || Math.abs(Math.max(dx, dy) - 4.5) < 0.6 || Math.min(x, y, 15 - x, 15 - y) === 0;
    if (strap) return a.vary([214, 176, 96], 0.04);
    if (Math.max(dx, dy) < 4.5 && dx + dy < 7) return a.vary(dx + dy < 3 ? [40, 110, 70] : [160, 40, 40], 0.04);
    return a.vary((x < 8) === (y < 8) ? [36, 60, 130] : [92, 58, 34], 0.04);
  })));
  // Cristal emplomado pintado: rombos de colores con su plomo.
  def('Techo de cristal emplomado', P((a, t) => each(a, t, (x, y) => {
    const p = (x + y) & 7, q = (x - y + 16) & 7;
    if (p === 0 || q === 0) return a.vary([60, 60, 64], 0.03);
    const cols = [[200, 170, 80], [120, 160, 200], [180, 60, 70], [220, 210, 170]];
    return a.vary(cols[(((x + y) >> 3) + ((x - y + 16) >> 3)) & 3], 0.05);
  })));
  // Techo de tela: paño fruncido, con pliegues en diagonal.
  def('Techo de tela drapeada', P((a, t) => each(a, t, (x, y) => a.vary(a.sh([232, 220, 196], 0.86 + Math.abs(Math.sin((x + y) * 0.55)) * 0.2), 0.02))));
  // Escayola con cenefa: moldura en el borde, con dentellones.
  def('Techo de escayola con cenefa', P((a, t) => each(a, t, (x, y) => {
    const d = Math.min(x, y, 15 - x, 15 - y), along = d === Math.min(y, 15 - y) ? x : y, c = [238, 236, 228];
    if (d === 0) return a.vary(a.sh(c, 0.84), 0.01);
    if (d === 1) return a.vary(a.sh(c, 1.06), 0.01);
    if (d === 2) return a.vary(a.sh(c, along % 3 === 0 ? 0.78 : 1.04), 0.01);   // dentellones
    if (d === 3) return a.vary(a.sh(c, 0.88), 0.01);
    return a.vary(a.sh(c, 0.97), 0.01);
  })));

  const W = 48, C = 23.5;
  // Bóveda de crucería pintada: plementos azules con estrellas doradas y los nervios de piedra en cruz y en aspa.
  defBig('Bóveda de crucería pintada', (a, X, Y) => {
    const dx = X - C, dy = Y - C, d = Math.min(X, Y, W - 1 - X, W - 1 - Y);
    const rib = Math.abs(Math.abs(dx) - Math.abs(dy)) < 1.2 || Math.abs(dx) < 1 || Math.abs(dy) < 1 || d < 2;
    if (Math.hypot(dx, dy) < 3) return a.vary([214, 176, 80], 0.05);                    // clave
    if (rib) return a.vary([196, 188, 170], 0.03);
    if (((X * 13 + Y * 7) % 37) === 0) return [236, 200, 90];
    return a.vary([30, 46, 110], 0.04);
  });
  // Lucernario pintado: un trampantojo octogonal con balaustrada y cielo en el centro.
  defBig('Lucernario pintado', (a, X, Y) => {
    const dx = Math.abs(X - C), dy = Math.abs(Y - C), oct = Math.max(dx, dy, (dx + dy) / 1.414);
    if (oct > 22) return a.vary([238, 236, 228], 0.015);
    if (oct > 20.5) return a.vary([214, 176, 80], 0.04);
    if (oct > 16) {
      const ang = Math.atan2(Y - C, X - C), bal = Math.floor((ang + Math.PI) * 9) % 2 === 0;
      return a.vary(oct > 19 || oct < 17 ? [200, 192, 176] : bal ? [228, 222, 208] : [120, 150, 190], 0.03);   // balaustrada
    }
    const cloud = Math.sin(X * 0.3 + Math.sin(Y * 0.2) * 2) + Math.sin(Y * 0.35) > 1.1;
    return a.vary(cloud ? [250, 250, 246] : a.mix([200, 224, 244], [120, 170, 226], oct / 16), 0.02);
  });
  // Cúpula de casetones: anillos de casetones que se hacen pequeños hacia el óculo del centro.
  defBig('Cúpula de casetones', (a, X, Y) => {
    const dx = X - C, dy = Y - C, r = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    if (r < 4) return a.vary([226, 236, 246], 0.02);                                     // óculo
    if (r < 5) return a.vary([200, 192, 176], 0.03);
    if (r > 23) return a.vary([214, 206, 190], 0.02);
    const ringW = 4.5, k = Math.floor((r - 5) / ringW), fr = ((r - 5) % ringW) / ringW;
    const cells = 16, sec = ((ang + Math.PI) / (2 * Math.PI)) * cells, fs = sec - Math.floor(sec);
    const frame = fr < 0.22 || fs < 0.14 || fs > 0.86;
    if (frame) return a.vary([214, 206, 190], 0.02);
    return a.vary(a.sh([188, 178, 160], 0.78 + fr * 0.25 - k * 0.02), 0.02);
  });

  const tab = INVENTORY_TABS.find((x) => x.name === 'Pinturas');
  if (tab) {
    const t = tab.groups.find((x) => x.name === 'Techos');
    if (t) { t.items.push(...ceilings); t.items.sort((p, q) => BLOCKS[p].name.localeCompare(BLOCKS[q].name, 'es')); }
    const g = tab.groups.find((x) => x.name === 'Motivos grandes');
    if (g) g.items.push(...bigs);
    tab.items = tab.groups.flatMap((x) => x.items);
  }
  V11.paints.ceiling.push(...ceilings);
  V11.paints.big.push(...bigs);
}

// ---------- Setos y topiaria ----------
// Setos macizos de boj, tejo, laurel y aligustre variegado: el bloque (hoja recortada, densa), con sus escaleras, su losa
// (seto bajo) y su muro (seto fino que se une a los de al lado: el de detrás de una valla). Y piezas de topiaria de boj y
// de tejo para montar formas: bola, cono en tres tramos (base, medio y punta, que se apilan), arco (para pasar por debajo;
// a lo largo de x o de z) y remate redondeado (para lo alto de un seto). No se pintan (canPaint).
V11.hedges = [];
V11.topiary = [];
{
  const tileFor = (c, vari) => newTile((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const n = pixNoise(x, y, 71), m = pixNoise(x >> 1, y >> 1, 13);
      let col = a.sh(c, 0.72 + m * 0.3 + (n > 0.8 ? 0.18 : 0) - (n < 0.12 ? 0.25 : 0));
      if (vari && pixNoise(x, y, 29) > 0.82) col = a.mix(col, [230, 224, 150], 0.7);
      a.px(t, x, y, a.vary(col, 0.06));
    }
  });
  const kinds = [['boj', [52, 104, 44]], ['tejo', [30, 68, 40]], ['laurel', [70, 122, 56]], ['aligustre variegado', [76, 118, 52], true]];
  const tiles = {};
  for (const [nm, c, vari] of kinds) {
    const tile = tileFor(c, vari);
    tiles[nm] = tile;
    const mat = cube('Seto de ' + nm, tile, { sound: 'grass' });
    const fam = family(mat, 'seto de ' + nm, { stairName: 'Escaleras de seto de ' + nm, slabName: 'Seto bajo de ' + nm });
    const wall = newIds(1);
    defConnected(wall, 'Seto fino de ' + nm, tile, 'wall', 'hedge');
    BLOCKS[wall].sound = 'grass';
    V11.hedges.push(mat, fam.stairs, fam.slab, wall);
  }
  const piece = (name, tile, boxes16, extra) => {
    const id = cube(name, tile, Object.assign({ shape: 'boxes', boxes: boxes16.map((b) => box(b)), opaque: false, cullSelf: false, sound: 'grass' }, extra));
    V11.topiary.push(id);
    return id;
  };
  for (const nm of ['boj', 'tejo']) {
    const t = tiles[nm];
    piece('Bola de seto de ' + nm, t, [[4, 0, 4, 12, 1, 12], [2, 1, 2, 14, 3, 14], [1, 3, 1, 15, 11, 15], [2, 11, 2, 14, 13, 14], [4, 13, 4, 12, 15, 12]]);
    // Cono en tres tramos (como las agujas estrechas de los tejados): de 15 de ancho abajo a una punta.
    ['base', 'medio', 'punta'].forEach((part, p) => {
      const boxes = Array.from({ length: 8 }, (_, k) => {
        const L = p * 8 + k, r = Math.max(0.5, 7.5 * (1 - L / 24));
        return [8 - r, k * 2, 8 - r, 8 + r, k * 2 + 2, 8 + r];
      });
      piece('Cono de seto de ' + nm + ' (' + part + ')', t, boxes, { support: true });
    });
    // Arco: el bloque de encima de un paso de un bloque de ancho, con el hueco en medio punto. Estado 0: a lo largo de x.
    const base = newIds(2);
    for (let s = 0; s < 2; s++) {
      const boxes = [];
      for (let i = 0; i < 8; i++) {
        const c = i * 2 + 1, y0 = Math.round(10 * Math.sqrt(Math.max(0, 1 - ((c - 8) / 8) ** 2)));
        boxes.push(s === 0 ? [i * 2, y0, 2, i * 2 + 2, 16, 14] : [2, y0, i * 2, 14, 16, i * 2 + 2]);
      }
      defBlock(base + s, 'Arco de seto de ' + nm, t, {
        shape: 'boxes', boxes: boxes.map((b) => box(b)), opaque: false, cullSelf: false, sound: 'grass', item: base,
        place: (cc) => base + (Math.abs(cc.look.x) > Math.abs(cc.look.z) ? 1 : 0),
        rotate: (id) => base + ((id - base + 1) % 2),
      });
    }
    V11.topiary.push(base);
    piece('Remate redondeado de seto de ' + nm, t, [[0, 0, 0, 16, 10, 16], [1, 10, 1, 15, 12, 15], [3, 12, 3, 13, 13.5, 13]]);
  }
}

// ---------- Plantas grandes de jardín ----------
// En el suelo, más anchas y más altas que las de siempre (hasta dos bloques y medio): matas de lavanda, hortensias,
// agapantos, rododendros, adelfas, hierba de la pampa, palmitos y helechos arborescentes. Se dibujan como las de las
// macetas (plantCanvas y DRAW11) y el mallador las estira (bigCross: tramos de alto h y ancho w).
V11.gardenPlants = [];
{
  const list = [
    ['Mata de lavanda', 1, 1.5, 1.1, 'blades', { leaf: [110, 130, 100], count: 22, len: 12, spread: 1.9, shorter: 0.3, bloom: [150, 110, 210] }],
    ['Hortensia en mata', 1, 1.6, 1.3, 'bush', { leaf: [60, 120, 52], flower: [112, 142, 222], ball: 2.6, flowers: 7, h: 14, w: 16, blobs: 14 }],
    ['Agapanto', 1, 1.4, 1.4, 'blades', { leaf: [62, 126, 58], count: 12, len: 9, spread: 2.2, thick: 2, bloom: [90, 110, 220] }],
    ['Rododendro', 2, 1.7, 1.25, 'bush', { leaf: [40, 90, 40], flower: [222, 90, 150], ball: 2.4, flowers: 12, h: 28, w: 16, blobs: 22 }],
    ['Adelfa', 2, 1.5, 1.25, 'bush', { leaf: [70, 120, 64], flower: [240, 140, 170], flowers: 14, h: 28, w: 14, blobs: 18, stem: [110, 100, 70] }],
    ['Hierba de la pampa', 2, 1.6, 1.3, 'blades', { leaf: [150, 160, 110], count: 24, len: 28, spread: 1.3, shorter: 0.25, bloom: [240, 232, 210], droop: 2 }],
    ['Palmito', 2, 1.8, 1.25, 'palm', { leaf: [76, 120, 64], stems: 9 }],
    ['Helecho arborescente', 2, 1.8, 1.3, 'tufts', { leaf: [60, 130, 50], bark: [80, 60, 40], trunks: 1, trunkW: 2, top: 0.35, leaves: 17, len: 8, droop: true }],
  ];
  for (const [name, n, w, h, kind, opts] of list) {
    const C = plantCanvas(n, hash11(name));
    DRAW11[kind](C, opts);
    const tiles = Array.from({ length: n }, (_, k) => newTile((a, t) => {
      a.blank(t);
      const y0 = C.H - 16 * (k + 1);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = C.pix[(y0 + y) * 16 + x]; if (c) a.px(t, x, y, c); }
    }));
    const icon = n === 1 ? tiles[0] : newTile((a, t) => {
      a.blank(t);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        let c = null;
        for (let j = 0; j < n && !c; j++) for (let i = 0; i < n && !c; i++) { const sx = Math.round(8 + (x - 8) * n + i - (n >> 1)), sy = y * n + j; if (sx >= 0 && sx < 16) c = C.pix[sy * 16 + sx]; }
        if (c) a.px(t, x, y, c);
      }
    });
    V11.gardenPlants.push(cube(name, icon, Object.assign({}, PLANT, { canStay: (get, x, y, z, id) => onSoil11(get, x, y, z) || get(x, y - 1, z) === id, sound: 'grass',
      bigCross: { tiles, w, h, n, seed: hash11(name), paint: (CC) => DRAW11[kind](CC, opts) } })));
  }
  // Menú: Naturaleza > Setos y topiaria, y Plantas de jardín, detrás de Plantas de maceta.
  const nat = INVENTORY_TABS.find((x) => x.name === 'Naturaleza');
  if (nat && nat.groups) {
    const i = nat.groups.findIndex((g) => g.name === 'Plantas de maceta');
    nat.groups.splice(i >= 0 ? i + 1 : nat.groups.length, 0, { name: 'Plantas de jardín', items: V11.gardenPlants.slice() }, { name: 'Setos y topiaria', items: [...V11.hedges, ...V11.topiary] });
    nat.items = nat.groups.flatMap((g) => g.items);
  }
}

// ---------- Árboles pequeños, flores grandes y tronco de topiaria ----------
// Como las plantas de jardín (bigCross: crecen al apilarlas). Formas nuevas de DRAW11: espiga de flores (malva real,
// dedalera), girasol y llorón (sauce). Y un tronco fino para poner una bola o un cono de seto encima (topiaria «de pie»).
// Detrás de todo, para no mover ningún identificador.
V11.smallTrees = [];
V11.bigFlowers = [];
{
  DRAW11.spike = (C, o) => {
    const { r, B, H } = C;
    for (let i = 0; i < (o.stems || 2); i++) {
      const x = 6 + i * 4 + (r() - 0.5), top = 2 + r() * 4;
      C.line(x, B, x, top, o.stem || C11.stem);
      for (let y = top; y < top + (B - top) * 0.62; y += 2.2) C.flower(x + (Math.floor(y) % 2 ? -1.2 : 1.2), y, C.vary(o.flower, 0.08), o.eye);
    }
    C.blob(8, B - 2, 6, 2.5, o.leaf || C11.leaf, 0.95);
    void H;
  };
  DRAW11.sunflower = (C, o) => {
    const { B } = C, hy = 6, hx = 8;
    C.line(8, B, 8, hy + 4, [80, 130, 50], 2);
    for (let y = B - 4; y > hy + 8; y -= 6) { C.blob(5, y, 3, 1.4, C11.leaf, 1); C.blob(11, y - 2, 3, 1.4, C11.leaf, 1); }
    for (let y = hy - 7; y <= hy + 7; y++) for (let x = hx - 7; x <= hx + 7; x++) {
      const d = Math.hypot(x - hx, y - hy);
      if (d < 3.6) C.set(x, y, C.vary([110, 70, 30], 0.1));
      else if (d < 6.8 && (Math.round(Math.atan2(y - hy, x - hx) * 4) % 2 === 0 || d < 5.2)) C.set(x, y, C.vary([250, 200, 40], 0.08));
    }
  };
  DRAW11.weeping = (C, o) => {
    const { r, B, H } = C, top = 4;
    for (let y = B; y > top + 3; y--) { C.set(8, y, C.vary(C11.bark, 0.08)); C.set(9, y, C.vary(C.shade(C11.bark, 0.8), 0.08)); }
    C.blob(8, top + 2, 7, 3.5, o.leaf, 0.95);
    for (let i = 0; i < 14; i++) {
      let x = 1 + r() * 14, y = top + 2 + r() * 2;
      const end = H * (0.55 + r() * 0.35);
      while (y < end) { C.set(x, y, C.vary(C.shade(o.leaf, 0.9 + r() * 0.3), 0.1)); if (r() < 0.5) C.set(x + (x < 8 ? -1 : 1), y, C.vary(o.leaf, 0.1)); y += 1; x += (x < 8 ? -0.12 : 0.12); }
    }
  };
  const make = (name, n, w, h, kind, opts, list) => {
    const paint = (CC) => {
      DRAW11[kind](CC, opts);
      if (opts.bigBloom) for (let i = 0; i < opts.bigBloom; i++) { const x = 3 + (i * 10 / Math.max(1, opts.bigBloom - 1)), y = 2 + (i % 2) * 2; CC.flower(x, y, opts.bloomColor, opts.eye, true); }
    };
    const C = plantCanvas(n, hash11(name));
    paint(C);
    const tiles = Array.from({ length: n }, (_, k) => newTile((a, t) => {
      a.blank(t);
      const y0 = C.H - 16 * (k + 1);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = C.pix[(y0 + y) * 16 + x]; if (c) a.px(t, x, y, c); }
    }));
    const icon = n === 1 ? tiles[0] : newTile((a, t) => {
      a.blank(t);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        let c = null;
        for (let j = 0; j < n && !c; j++) for (let i = 0; i < n && !c; i++) { const sx = Math.round(8 + (x - 8) * n + i - (n >> 1)), sy = y * n + j; if (sx >= 0 && sx < 16) c = C.pix[sy * 16 + sx]; }
        if (c) a.px(t, x, y, c);
      }
    });
    list.push(cube(name, icon, Object.assign({}, PLANT, { canStay: (get, x, y, z, id) => onSoil11(get, x, y, z) || get(x, y - 1, z) === id, sound: 'grass',
      bigCross: { tiles, w, h, n, seed: hash11(name), paint } })));
  };
  // Árboles pequeños (unos tres bloques de alto y casi dos de ancho).
  const T = (name, opts) => make(name, 3, 1.8, 1.0, opts.kind || 'tree', opts, V11.smallTrees);
  T('Arce japonés', { leaf: [180, 44, 40], crownH: 30, rx: 8, blobs: 30, twist: true });
  T('Cerezo en flor', { leaf: [236, 168, 196], crownH: 30, rx: 8, blobs: 30, fruit: [250, 220, 230], fruits: 18, bark: [90, 60, 50] });
  T('Magnolio', { leaf: [50, 106, 50], crownH: 32, rx: 8, blobs: 30, fruit: [248, 240, 236], fruits: 14 });
  T('Granado', { leaf: [70, 124, 50], crownH: 28, rx: 8, blobs: 28, fruit: [200, 40, 40], fruits: 12, twist: true });
  T('Mimosa', { leaf: [120, 150, 70], crownH: 30, rx: 8, blobs: 28, fruit: [250, 220, 50], fruits: 30 });
  T('Árbol de Júpiter', { leaf: [214, 110, 170], crownH: 28, rx: 8, blobs: 30, bark: [120, 100, 90] });
  T('Abedul joven', { leaf: [110, 160, 70], crownH: 30, rx: 7, blobs: 26, bark: [226, 224, 214], trunkW: 1 });
  T('Sauce llorón', { kind: 'weeping', leaf: [110, 160, 70] });
  // Flores grandes.
  make('Girasol gigante', 2, 1.3, 1.25, 'sunflower', {}, V11.bigFlowers);
  make('Malva real', 2, 1.2, 1.25, 'spike', { flower: [220, 90, 140], eye: [250, 230, 120], stems: 2 }, V11.bigFlowers);
  make('Dedalera', 2, 1.1, 1.1, 'spike', { flower: [180, 90, 190], eye: [240, 230, 240], stems: 2 }, V11.bigFlowers);
  make('Dalia', 1, 1.5, 1.2, 'bush', { leaf: [60, 116, 50], flower: [230, 80, 40], ball: 2.8, flowers: 5, h: 13, w: 15 }, V11.bigFlowers);
  make('Lirio azul grande', 1, 1.4, 1.3, 'blades', { leaf: [70, 130, 70], count: 10, len: 11, spread: 1.4, thick: 2, bigBloom: 4, bloomColor: [90, 80, 200], eye: [240, 210, 60] }, V11.bigFlowers);
  make('Peonía en mata', 1, 1.6, 1.2, 'bush', { leaf: [62, 120, 52], flower: [240, 150, 180], ball: 2.7, flowers: 6, h: 13, w: 16, blobs: 12 }, V11.bigFlowers);

  // Tronco de topiaria: fino y derecho, para una bola o un cono de seto encima (se apilan: un tronco más alto).
  const tBark = newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(a.sh([110, 80, 52], (x % 3 === 0 ? 0.8 : 1) * ((y * 5 + x) % 7 === 0 ? 0.85 : 1)), 0.05)); });
  // Plantas que crecen al apilarlas: para cada tamaño al que se llega (de 1 a 4 encima) la planta se dibuja otra vez con
  // más resolución (2x o 3x: tantas veces como crece, redondeado), repartida en columnas y filas de casillas
  // (bigCross.levels[S]). Así, más grande, tiene más detalle en vez de píxeles más gordos. Hasta 3x (para no llenar el
  // atlas de texturas).
  for (const id of [...V11.gardenPlants, ...V11.smallTrees, ...V11.bigFlowers]) {
    const bc = BLOCKS[id].bigCross, total = bc.n * bc.h, levels = {};
    for (let up = 1; up <= 4; up++) {
      const S = Math.min(3, Math.max(1, Math.round((total + up) / total)));
      if (S > 1 && !levels[S]) { const CC = plantCanvas(bc.n, bc.seed, S); bc.paint(CC); levels[S] = canvasTiles(CC); }
    }
    bc.levels = levels;
  }

  V11.topiaryTrunk = cube('Tronco de topiaria', tBark, { shape: 'boxes', boxes: [box([7, 0, 7, 9, 16, 9])], opaque: false, blocksLight: false, cullSelf: false, sound: 'wood', support: true });

  const nat = INVENTORY_TABS.find((x) => x.name === 'Naturaleza');
  if (nat && nat.groups) {
    const i = nat.groups.findIndex((g) => g.name === 'Plantas de jardín');
    nat.groups.splice(i >= 0 ? i + 1 : nat.groups.length, 0, { name: 'Árboles pequeños', items: V11.smallTrees.slice() }, { name: 'Flores grandes', items: V11.bigFlowers.slice() });
    const g = nat.groups.find((x) => x.name === 'Setos y topiaria');
    if (g) g.items.push(V11.topiaryTrunk);
    nat.items = nat.groups.flatMap((x) => x.items);
  }
}

// ---------- Más macetas y maceteros ----------
// Como las de antes (pot: { plant, empty }; clic derecho con una planta la planta; sin ella, la quita: game.js). Las
// pequeñas admiten las mismas plantas que la maceta de siempre; las grandes (macetón de jardín, jardinera de piedra y
// caja de Versalles), además, las plantas de jardín, los árboles pequeños y las flores grandes; la colgante de cerámica,
// las bajas y las colgantes. Detrás de todo, para no mover ningún identificador.
V11.containers2 = [];
{
  const P = (painter) => newTile(painter);
  const each = (a, t, f) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, f(x, y)); };
  const side = (c, rim, band) => P((a, t) => each(a, t, (x, y) => (y === rim ? a.sh(c, 0.72) : band && y === band.y ? a.vary(band.c, 0.04) : a.vary(c, 0.06))));
  const top = (c, lo, hi) => P((a, t) => each(a, t, (x, y) => (x >= lo && x <= hi && y >= lo && y <= hi ? a.vary([75, 50, 32], 0.15) : a.vary(a.sh(c, 1.05), 0.05))));
  const flat = (c) => P((a, t) => each(a, t, () => a.vary(c, 0.06)));
  const ribs = (c) => P((a, t) => each(a, t, (x, y) => a.vary(a.sh(c, y % 4 === 0 ? 1.2 : y % 4 === 1 ? 0.85 : 1), 0.03)));
  const wicker = (c) => P((a, t) => each(a, t, (x, y) => a.vary(a.sh(c, (x + (y >> 1)) % 3 === 0 ? 0.75 : 1.05), 0.06)));
  const iron = [56, 54, 52], TERRA = [176, 92, 58], STONE = [190, 186, 176], GREEN = [52, 96, 66], WHITE = [236, 234, 226];
  const tIron = P((a, t) => a.metal(t, iron)), tWhite = flat(WHITE);
  // Caja de Versalles: paneles verdes con su marco blanco.
  const tVers = P((a, t) => each(a, t, (x, y) => { const d = Math.min(x, y, 15 - x, 15 - y); return a.vary(d < 1 || d === 3 ? WHITE : GREEN, 0.04); }));
  const T = (b, t) => Object.assign(box(b), { t });
  const kinds = [
    { name: 'Maceta de terracota alta', label: 'Maceta alta con ', top: 12 / 16, scale: 1, tex: { side: side(TERRA, 4), top: top(TERRA, 5, 10), bottom: flat(TERRA) },
      boxes: [box([4.5, 0, 4.5, 11.5, 10.5, 11.5]), box([4, 10, 4, 12, 12, 12])] },
    { name: 'Maceta de cerámica azul', label: 'Maceta azul con ', top: 9.5 / 16, scale: 1, tex: { side: side([46, 84, 160], 6, { y: 10, c: WHITE }), top: top([46, 84, 160], 5, 10), bottom: flat([46, 84, 160]) },
      boxes: [box([4, 0, 4, 12, 8.5, 12]), box([3.5, 8, 3.5, 12.5, 9.5, 12.5])] },
    { name: 'Maceta de zinc', label: 'Maceta de zinc con ', top: 9.5 / 16, scale: 1, tex: { side: ribs([150, 156, 160]), top: top([150, 156, 160], 5, 10), bottom: flat([150, 156, 160]) },
      boxes: [box([4, 0, 4, 12, 8.5, 12]), box([3.6, 8.5, 3.6, 12.4, 9.5, 12.4])] },
    { name: 'Macetero de mimbre', label: 'Macetero de mimbre con ', top: 8 / 16, scale: 1.1, tex: { side: wicker([176, 136, 86]), top: top([176, 136, 86], 4, 11), bottom: wicker([176, 136, 86]) },
      boxes: [box([3, 0, 3, 13, 8, 13])] },
    { name: 'Macetero de hierro con patas', label: 'Macetero de hierro con ', top: 10 / 16, scale: 1, tex: { side: tIron, top: top(iron, 4, 11), bottom: tIron },
      boxes: [box([4, 0, 4, 5, 6, 5]), box([11, 0, 4, 12, 6, 5]), box([4, 0, 11, 5, 6, 12]), box([11, 0, 11, 12, 6, 12]), box([3, 6, 3, 13, 9.5, 13]), box([2.5, 9, 2.5, 13.5, 10, 13.5])] },
    { name: 'Macetón de jardín', label: 'Macetón con ', top: 13 / 16, scale: 1.3, big: true, tex: { side: side(STONE, 3), top: top(STONE, 3, 12), bottom: flat(STONE) },
      boxes: [box([5, 0, 5, 11, 2, 11]), box([6, 2, 6, 10, 4, 10]), box([2, 4, 2, 14, 11.5, 14]), box([1.5, 11, 1.5, 14.5, 13, 14.5])] },
    { name: 'Jardinera de piedra', label: 'Jardinera de piedra con ', top: 11 / 16, scale: 1.3, big: true, tex: { side: side(STONE, 5), top: top(STONE, 2, 13), bottom: flat(STONE) },
      boxes: [box([0.5, 0, 0.5, 15.5, 9.5, 15.5]), box([0, 9, 0, 16, 11, 16])] },
    { name: 'Caja de Versalles', label: 'Caja de Versalles con ', top: 13 / 16, scale: 1.3, big: true, tex: { side: tVers, top: top(GREEN, 3, 12), bottom: flat(GREEN) },
      boxes: [box([2, 1, 2, 14, 13, 14]), T([1, 0, 1, 3, 14, 3], tWhite), T([13, 0, 1, 15, 14, 3], tWhite), T([1, 0, 13, 3, 14, 15], tWhite), T([13, 0, 13, 15, 14, 15], tWhite),
        T([1.5, 14, 1.5, 2.5, 15, 2.5], tWhite), T([13.5, 14, 1.5, 14.5, 15, 2.5], tWhite), T([1.5, 14, 13.5, 2.5, 15, 14.5], tWhite), T([13.5, 14, 13.5, 14.5, 15, 14.5], tWhite)] },
  ];
  // Colgante de cerámica: cuenco blanco con su cordón, colgado de un bloque o de una cadena.
  const tCeramic = P((a, t) => each(a, t, (x, y) => a.vary(y === 3 || y === 6 ? [70, 110, 170] : WHITE, 0.03)));
  const tCord = P((a, t) => each(a, t, (x, y) => a.vary((x + y) % 3 ? [200, 186, 150] : [170, 156, 120], 0.04)));
  kinds.push({ name: 'Maceta colgante de cerámica', label: 'Colgante de cerámica con ', top: 10 / 16, scale: 1, hanging: true,
    tex: { side: tCeramic, top: top(WHITE, 6, 9), bottom: tCeramic },
    boxes: [box([4.5, 6, 4.5, 11.5, 10, 11.5]), box([5.5, 5, 5.5, 10.5, 6, 10.5]),
      ...[[4.7, 7.5], [10.8, 7.5], [7.5, 4.7], [7.5, 10.8]].map(([x, z]) => T([x, 10, z, x + 0.5, 15.5, z + 0.5], tCord)),
      T([7.5, 15.5, 7.5, 8.5, 16, 8.5], tCord)] });

  // Plantas: las de la maceta de siempre (las de antes y las de la versión 11) y, en las grandes, las de jardín.
  const potPlants = [];
  for (const d of BLOCKS) if (d && BLOCKS[d.id] === d && d.interact === 'pot' && d.pot && d.pot.plant && (d.pot.empty || DECOR2.pot) === DECOR2.pot && !potPlants.includes(d.pot.plant)) potPlants.push(d.pot.plant);
  const garden = [...V11.gardenPlants, ...V11.smallTrees, ...V11.bigFlowers];
  // Una planta de jardín en una maceta grande: sus tramos, a su tamaño (un poco menor que en el suelo).
  const gardenCrosses = (plant, topY) => {
    const bc = BLOCKS[plant].bigCross, s = 0.85;
    return bc.tiles.map((tile, k) => ({ tile, y0: topY - 0.05 + k * bc.h * s, h: bc.h * s, w: bc.w * s, still: true }));
  };
  for (const k of kinds) {
    const empty = newIds(1);
    defBlock(empty, k.name, k.tex, {
      shape: 'boxes', boxes: k.boxes, opaque: false, blocksLight: false, cullSelf: false, solid: true,
      interact: 'pot', pot: { plant: 0, empty }, sound: k.hanging ? 'stone' : 'stone', canStay: k.hanging ? hangsBelow : solidBelow,
    });
    V11.containers2.push(empty);
    const plants = k.hanging ? V11.plants.filter((p) => p.n === 1).map((p) => p.id) : [...potPlants, ...(k.big ? garden : [])];
    for (const plant of plants) {
      const id = newIds(1), e = BLOCKS[empty];
      defBlock(id, k.label + BLOCKS[plant].name.toLowerCase(), 0, {
        shape: 'boxes', boxes: e.boxes, opaque: false, blocksLight: false, cullSelf: false, solid: true,
        item: empty, interact: 'pot', pot: { plant, empty }, sound: e.sound, canStay: e.canStay,
        innerCross: BLOCKS[plant].bigCross ? gardenCrosses(plant, k.top) : potCrosses11(plant, k.top, k.scale, k.hanging),
      });
      BLOCKS[id].tex = e.tex.slice();
      V11.potted.push(id);
    }
  }
  potFor.map = null;   // (se vuelve a hacer la lista de macetas con plantas, con las nuevas)
  // Menú: Naturaleza > Plantas de maceta, detrás de las otras macetas.
  const nat = INVENTORY_TABS.find((x) => x.name === 'Naturaleza');
  const g = nat && nat.groups && nat.groups.find((x) => x.name === 'Plantas de maceta');
  if (g) {
    const i = g.items.indexOf(V11.hanging);
    g.items.splice(i >= 0 ? i + 1 : g.items.length, 0, ...V11.containers2);
    nat.items = nat.groups.flatMap((x) => x.items);
  }
}

// ---------- Arcos de seto por piezas ----------
// Para hacer arcos más anchos que el «Arco de seto» (de un bloque). Medio arco: un bloque de ancho, del pilar hacia el
// centro; dos forman un arco sobre un paso de 2. Medio arco grande: tres piezas (abajo, arriba y arriba hacia el centro;
// la de abajo hacia el centro queda vacía) que forman un cuarto de arco de dos de alto; dos, un arco sobre un paso de 4.
// Clave: el trozo recto de arriba, para poner en medio y ensanchar el paso tanto como se quiera.
// Se orientan solas: cada pieza mira a sus vecinas a lo largo del muro (halfArch.rank: el pilar o un bloque macizo, 0;
// medio arco, abajo y arriba, 1; arriba hacia el centro, 2; clave, 3; nada, 9) y pone el pilar hacia el lado de la más baja.
// Estado: 0, a lo largo de x; 1, a lo largo de z (como el arco de seto: según hacia dónde se mire al ponerla).
V11.archPieces = [];
{
  // Cajas del trozo (i, j) de un cuarto de arco de radio R (en bloques), con el pilar en x = 0 y el centro del paso en x = R:
  // en columnas de 2, lo macizo de cada una por encima del hueco (media elipse que sube R - 1/4: arriba quedan 4 de grueso).
  const quarter = (R, i, j) => {
    const out = [];
    for (let k = 0; k < 8; k++) {
      const X = i + (k * 2 + 1) / 16, yh = (R - 0.25) * Math.sqrt(Math.max(0, 1 - ((X - R) / R) ** 2));
      const y0 = Math.round(Math.min(16, Math.max(0, (yh - j) * 16)) * 2) / 2;
      if (y0 < 16) out.push([k * 2, y0, 2, k * 2 + 2, 16, 14]);
    }
    return out;
  };
  const pieces = [
    ['Medio arco de seto de ', '', quarter(1, 0, 0), 1],
    ['Medio arco grande de seto de ', ' (abajo)', quarter(2, 0, 0), 1],
    ['Medio arco grande de seto de ', ' (arriba)', quarter(2, 0, 1), 1],
    ['Medio arco grande de seto de ', ' (arriba, hacia el centro)', quarter(2, 1, 1), 2],
    ['Clave de arco de seto de ', '', [[0, 12, 2, 16, 16, 14]], 3],
  ];
  const rankOf = (id) => { const d = BLOCKS[id]; return d.halfArch ? d.halfArch.rank : d.solid ? 0 : 9; };
  for (const nm of ['boj', 'tejo']) {
    const hedge = BLOCKS.findIndex((d) => d && d.name === 'Seto de ' + nm && d.shape === 'cube'), tile = BLOCKS[hedge].tex[0];
    for (const [pre, post, b16, rank] of pieces) {
      const base = newIds(2), cache = new Map();
      // Cajas según el eje (s) y si va al revés (pilar en el otro lado: m).
      const boxesFor = (s, m) => {
        const k = s * 2 + m;
        let bs = cache.get(k);
        if (!bs) {
          bs = b16.map(([x0, y0, z0, x1, y1, z1]) => {
            const a = m ? [16 - x1, y0, z0, 16 - x0, y1, z1] : [x0, y0, z0, x1, y1, z1];
            return box(s === 0 ? a : [a[2], a[1], a[0], a[5], a[4], a[3]]);
          });
          cache.set(k, bs);
        }
        return bs;
      };
      for (let s = 0; s < 2; s++) {
        defBlock(base + s, pre + nm + post, tile, {
          shape: 'boxes', boxes: boxesFor(s, 0), opaque: false, cullSelf: false, sound: 'grass', item: base, halfArch: { rank },
          shapeFn: (get, x, y, z, id) => {
            const ss = id - base, [vx, vz] = ss === 0 ? [1, 0] : [0, 1];
            const lo = rankOf(get(x - vx, y, z - vz)), hi = rankOf(get(x + vx, y, z + vz));
            return boxesFor(ss, hi < lo ? 1 : 0);
          },
          place: (cc) => base + (Math.abs(cc.look.x) > Math.abs(cc.look.z) ? 1 : 0),
          rotate: (id) => base + ((id - base + 1) % 2),
        });
      }
      V11.archPieces.push(base);
    }
  }
  const nat = INVENTORY_TABS.find((x) => x.name === 'Naturaleza');
  const g = nat && nat.groups && nat.groups.find((x) => x.name === 'Setos y topiaria');
  if (g) {
    // Detrás de cada «Arco de seto» de su material.
    for (const nm of ['boj', 'tejo']) {
      const arch = BLOCKS.findIndex((d) => d && d.name === 'Arco de seto de ' + nm);
      const mine = V11.archPieces.filter((id) => BLOCKS[id].name.endsWith(' ' + nm) || BLOCKS[id].name.includes(' de ' + nm + ' ('));
      const i = g.items.indexOf(arch);
      g.items.splice(i >= 0 ? i + 1 : g.items.length, 0, ...mine);
    }
    nat.items = nat.groups.flatMap((x) => x.items);
  }
}

// ---------- Lámparas nuevas y lámparas de araña por piezas ----------
// Colgantes (de un bloque o de una cadena), de pared y de pie, para palacios, castillos y jardines; y piezas para armar
// lámparas de araña (doradas con cristales o de hierro): florón de techo, tallo (se apila), corona (el centro, con su aro de
// velas), brazos (se pegan a los lados de la corona), cascada de cristales y remate. Cada pieza cuelga de la de encima.
// Las llamas son el fuego animado de siempre (innerCross con T_FIRE_ANIM). Detrás de todo, para no mover identificadores.
V11.lamps = [];
V11.chandelier = [];
{
  const P = (painter) => newTile(painter);
  const each = (a, t, f) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, f(x, y)); };
  const GOLD = [222, 182, 86], IRON = [54, 52, 50];
  const tGold = P((a, t) => a.metal(t, GOLD)), tIron = P((a, t) => a.metal(t, IRON)), tBrass = P((a, t) => a.metal(t, [200, 160, 80]));
  const tCrystal = P((a, t) => each(a, t, (x, y) => a.vary((x + y * 3) % 5 === 0 ? [255, 255, 255] : (x * 7 + y) % 4 === 0 ? [180, 210, 240] : [222, 236, 248], 0.03)));
  const tCandle = P((a, t) => each(a, t, (x, y) => a.vary([244, 236, 212], 0.03)));
  const tWarm = P((a, t) => each(a, t, (x, y) => a.vary([255, 228, 160], 0.04)));
  const tOpal = P((a, t) => each(a, t, (x, y) => a.vary(a.mix([255, 248, 230], [255, 255, 255], (16 - y) / 16), 0.02)));
  const tShade = P((a, t) => each(a, t, (x, y) => a.vary(a.sh([236, 220, 186], x % 4 === 0 ? 0.92 : 1), 0.03)));
  const tClay = P((a, t) => each(a, t, () => a.vary([170, 96, 60], 0.06)));
  const tLanternGlass = P((a, t) => each(a, t, (x, y) => (x === 0 || x === 15 || y === 0 || y === 15 || x === 8 ? a.vary([40, 38, 36], 0.03) : a.vary([255, 226, 150], 0.04))));
  const tMosque = P((a, t) => each(a, t, (x, y) => { const hole = (x % 4 === 2 && y % 4 === 2); const col = [[220, 60, 60], [60, 120, 220], [80, 190, 90], [240, 200, 60]][((x >> 2) + (y >> 2)) & 3]; return hole ? a.vary(col, 0.05) : a.vary([176, 104, 52], 0.06); }));
  const tBlack = P((a, t) => a.metal(t, [34, 34, 36]));
  const T = (b, t) => Object.assign(box(b), { t });
  // Llama de vela: una gota estrecha, blanca y amarilla por dentro, naranja por fuera y azulada en la base, que se mece y
  // estira un poco (4 fotogramas). El fuego de siempre (T_FIRE_ANIM), solo para los hacheros, que son antorchas grandes.
  const T_CANDLE_FLAME = newTile((a, t, fr) => {
    a.blank(t);
    const sway = [0, 0.5, 0, -0.5][fr], top = [4, 3, 4, 5][fr];
    for (let y = top; y < 16; y++) {
      const k = (y - top) / (15 - top), hw = 3.2 * Math.pow(Math.sin(Math.PI * Math.min(1, k * 0.85 + 0.12)), 0.9), cx = 7.5 + sway * (1 - k);
      for (let x = 0; x < 16; x++) {
        const d = Math.abs(x - cx);
        if (d > hw) continue;
        const r = d / Math.max(0.5, hw);
        let c = r < 0.4 && k > 0.3 ? [255, 250, 210] : r < 0.75 ? [255, 206, 90] : [236, 128, 40];
        if (k > 0.85 && r < 0.6) c = [130, 160, 255];
        a.px(t, x, y, c);
      }
    }
  }, 4);
  const flame = (x, y, z, h = 0.24, w = 0.16, tile = T_CANDLE_FLAME) => ({ tile, y0: y / 16, h, w, ox: x / 16 - 0.5, oz: z / 16 - 0.5 });
  const hanging = (get, x, y, z) => { const d = BLOCKS[get(x, y + 1, z)]; return !!(d.solid || d.chainLike || d.chandelier); };
  const LAMP = { shape: 'boxes', opaque: false, blocksLight: false, cullSelf: false, solid: false, sound: 'glass' };
  const lamp = (name, boxes, opts) => { const id = cube(name, 0, Object.assign({}, LAMP, { boxes }, opts)); V11.lamps.push(id); return id; };

  // --- Colgantes ---
  const ring = (y, r, t) => [T([8 - r, y, 8 - r, 8 + r, y + 1, 8 - r + 1], t), T([8 - r, y, 8 + r - 1, 8 + r, y + 1, 8 + r], t), T([8 - r, y, 8 - r + 1, 8 - r + 1, y + 1, 8 + r - 1], t), T([8 + r - 1, y, 8 - r + 1, 8 + r, y + 1, 8 + r - 1], t)];
  const four = [[3.5, 3.5], [12.5, 3.5], [3.5, 12.5], [12.5, 12.5]];
  lamp('Lámpara de araña de cristal', [T([7.5, 12, 7.5, 8.5, 16, 8.5], tGold), ...ring(6, 5.5, tGold), T([6.5, 1, 6.5, 9.5, 12, 9.5], tCrystal),
    ...four.map(([x, z]) => T([x - 0.5, 2.5, z - 0.5, x + 0.5, 6, z + 0.5], tCrystal)), ...four.map(([x, z]) => T([x - 0.5, 7, z - 0.5, x + 0.5, 9.5, z + 0.5], tCandle))],
    { light: 15, lightColor: LIGHT_TINT.calida, canStay: hanging, innerCross: four.map(([x, z]) => flame(x, 9.5, z)) });
  lamp('Corona de luz de hierro', [T([7.5, 9, 7.5, 8.5, 16, 8.5], tIron), T([2, 9, 7.5, 14, 10, 8.5], tIron), T([7.5, 9, 2, 8.5, 10, 14], tIron), ...ring(5, 6, tIron),
    ...[[2.5, 8], [13.5, 8], [8, 2.5], [8, 13.5]].map(([x, z]) => T([x - 0.5, 6, z - 0.5, x + 0.5, 8.5, z + 0.5], tCandle))],
    { light: 14, lightColor: LIGHT_TINT.calida, canStay: hanging, sound: 'metal', innerCross: [[2.5, 8], [13.5, 8], [8, 2.5], [8, 13.5]].map(([x, z]) => flame(x, 8.5, z)) });
  for (const [col, c, tint] of [['rojo', [220, 60, 50], LIGHT_TINT.roja], ['blanco', [250, 244, 230], LIGHT_TINT.calida], ['amarillo', [250, 210, 90], LIGHT_TINT.amarilla]]) {
    const tPaper = P((a, t) => each(a, t, (x, y) => a.vary(a.sh(c, y % 3 === 0 ? 0.85 : 1), 0.03)));
    lamp('Farolillo de papel ' + col, [T([7.5, 13, 7.5, 8.5, 16, 8.5], tBlack), T([4, 4, 4, 12, 12, 12], tPaper), T([5, 3, 5, 11, 4, 11], tBlack), T([5, 12, 5, 11, 13, 11], tBlack)],
      { light: 12, lightColor: tint, canStay: hanging, sound: 'cloth' });
  }
  lamp('Globo de cristal colgante', [T([7.5, 10, 7.5, 8.5, 16, 8.5], tBrass), T([5, 2, 5, 11, 10, 11], tOpal), T([4, 3.5, 6, 12, 8.5, 10], tOpal), T([6, 3.5, 4, 10, 8.5, 12], tOpal)],
    { light: 15, lightColor: LIGHT_TINT.calida, canStay: hanging });
  lamp('Lámpara de mezquita', [T([7.5, 11, 7.5, 8.5, 16, 8.5], tBrass), T([5, 3, 5, 11, 10, 11], tMosque), T([6, 10, 6, 10, 11, 10], tBrass), T([7, 1, 7, 9, 3, 9], tBrass)],
    { light: 13, lightColor: LIGHT_TINT.lava, canStay: hanging, sound: 'metal' });

  // --- De pared (pared al norte, z = 0; se gira a las cuatro) ---
  const rotPt = (x, z, d) => { const b = rot16([x, 0, z, x, 0, z], d); return [b[0], b[2]]; };
  const wallLamp = (name, b16, flames, opts) => {
    const base = newIds(4);
    for (let d = 0; d < 4; d++) {
      defBlock(base + d, name, 0, Object.assign({}, LAMP, {
        boxes: b16.map(([b, t]) => T(rot16(b, d), t)), item: base,
        innerCross: flames.length ? flames.map(([x, y, z, h, w, tile]) => { const [rx, rz] = rotPt(x, z, d); return flame(rx, y, rz, h, w, tile); }) : null,
        place: (c) => (c.n[1] === 0 ? base + dirIndex(-c.n[0], -c.n[2]) : null),
        canStay: (get, x, y, z, id) => { const [dx, dz] = DIR_XZ[(id - base) & 3]; return BLOCKS[get(x + dx, y, z + dz)].solid; },
        rotate: (id) => base + ((id - base + 1) % 4),
      }, opts));
    }
    BLOCKS[base].itemBoxes = b16.map(([b, t]) => T(rot16(b, 2), t));
    V11.lamps.push(base);
    return base;
  };
  wallLamp('Aplique dorado de dos velas', [[[6, 4, 0, 10, 10, 1], tGold], [[3, 6, 1, 13, 7, 4], tGold], [[3, 7, 2.5, 5, 8, 4.5], tGold], [[11, 7, 2.5, 13, 8, 4.5], tGold],
    [[3.5, 8, 3, 4.5, 11, 4], tCandle], [[11.5, 8, 3, 12.5, 11, 4], tCandle]], [[4, 11, 3.5], [12, 11, 3.5]], { light: 13, lightColor: LIGHT_TINT.calida, sound: 'metal' });
  // (Para los apliques en más acabados, más abajo: se hacen igual.)
  V11.wallLamp = wallLamp;
  V11.tCandle = tCandle;
  wallLamp('Farol de pared negro', [[[7, 9, 0, 9, 10, 6], tBlack], [[5, 2, 3, 11, 9, 9], tLanternGlass], [[4.5, 9, 2.5, 11.5, 10.5, 9.5], tBlack], [[6, 10.5, 4, 10, 11.5, 8], tBlack], [[6, 1, 4, 10, 2, 8], tBlack]],
    [], { light: 14, lightColor: LIGHT_TINT.calida, sound: 'metal' });
  wallLamp('Hachero de pared', [[[7, 6, 0, 9, 7, 5], tIron], [[5.5, 7, 3, 10.5, 10, 8], tIron]], [[8, 9.5, 5.5, 0.5, 0.42, T_FIRE_ANIM]], { light: 14, lightColor: LIGHT_TINT.lava, sound: 'metal' });

  // --- De pie ---
  const floor = { canStay: solidBelow };
  lamp('Candelabro de pie dorado', [T([5, 0, 5, 11, 1, 11], tGold), T([6.5, 1, 6.5, 9.5, 2, 9.5], tGold), T([7.5, 2, 7.5, 8.5, 12, 8.5], tGold), T([3, 12, 7.5, 13, 13, 8.5], tGold),
    T([3, 13, 7, 5, 13.5, 9], tGold), T([11, 13, 7, 13, 13.5, 9], tGold), T([7, 13, 7, 9, 13.5, 9], tGold),
    T([3.5, 13.5, 7.5, 4.5, 16, 8.5], tCandle), T([11.5, 13.5, 7.5, 12.5, 16, 8.5], tCandle), T([7.5, 13.5, 7.5, 8.5, 16, 8.5], tCandle)],
    Object.assign({ light: 13, lightColor: LIGHT_TINT.calida, sound: 'metal', innerCross: [flame(4, 16, 8), flame(12, 16, 8), flame(8, 16, 8)] }, floor));
  lamp('Hachero de pie', [T([4, 0, 4, 5, 8, 5], tIron), T([11, 0, 4, 12, 8, 5], tIron), T([7.5, 0, 11, 8.5, 8, 12], tIron), T([7.5, 6, 7.5, 8.5, 12, 8.5], tIron),
    T([4.5, 7, 4.5, 11.5, 8, 11.5], tIron), T([5, 12, 5, 11, 15, 11], tIron)],
    Object.assign({ light: 15, lightColor: LIGHT_TINT.lava, sound: 'metal', innerCross: [flame(8, 14.5, 8, 0.7, 0.6, T_FIRE_ANIM)] }, floor));
  lamp('Lámpara de aceite', [T([5, 0, 6, 11, 2.5, 10], tClay), T([11, 1, 7, 13, 2.5, 9], tClay), T([3, 1, 7.5, 5, 3, 8.5], tClay)],
    Object.assign({ light: 10, lightColor: LIGHT_TINT.calida, sound: 'stone', innerCross: [flame(12.5, 2.5, 8, 0.3, 0.2)] }, floor));
  lamp('Farol de mano', [T([5, 0, 5, 11, 1, 11], tBlack), T([5.5, 1, 5.5, 10.5, 8, 10.5], tLanternGlass), T([5, 8, 5, 11, 9, 11], tBlack), T([6.5, 9, 6.5, 9.5, 10, 9.5], tBlack),
    T([7.5, 10, 5.5, 8.5, 11.5, 6.5], tBlack), T([7.5, 11.5, 6.5, 8.5, 12, 9.5], tBlack), T([7.5, 10, 9.5, 8.5, 11.5, 10.5], tBlack)],
    Object.assign({ light: 12, lightColor: LIGHT_TINT.calida, sound: 'metal' }, floor));
  lamp('Lámpara de pie de latón', [T([5.5, 0, 5.5, 10.5, 1, 10.5], tBrass), T([7.5, 1, 7.5, 8.5, 10.5, 8.5], tBrass), T([4, 11, 4, 12, 16, 12], tShade), T([5, 10.5, 5, 11, 11, 11], tWarm)],
    Object.assign({ light: 14, lightColor: LIGHT_TINT.calida, sound: 'metal' }, floor));

  // --- Lámparas de araña por piezas ---
  for (const [mat, tM, crystals] of [['dorada', tGold, true], ['de hierro', tIron, false]]) {
    const piece = (name, boxes, opts) => { const id = cube(name + ' ' + mat, 0, Object.assign({}, LAMP, { boxes, chandelier: true, canStay: hanging, sound: crystals ? 'glass' : 'metal' }, opts)); V11.chandelier.push(id); return id; };
    piece('Florón de techo de lámpara de araña', [T([5, 14, 5, 11, 16, 11], tM), T([6.5, 12, 6.5, 9.5, 14, 9.5], tM), T([7.5, 0, 7.5, 8.5, 12, 8.5], tM)]);
    piece('Tallo de lámpara de araña', [T([7.5, 0, 7.5, 8.5, 16, 8.5], tM), T([6, 6, 6, 10, 10, 10], crystals ? tCrystal : tM), T([6.5, 5, 6.5, 9.5, 11, 9.5], tM)]);
    const hubCandles = [[3, 8], [13, 8], [8, 3], [8, 13]];
    const hub = piece('Corona de lámpara de araña', [T([6, 3, 6, 10, 14, 10], tM), T([7.5, 14, 7.5, 8.5, 16, 8.5], tM), ...ring(7, 5.5, tM),
      T([7.5, 7, 0, 8.5, 8, 2.5], tM), T([7.5, 7, 13.5, 8.5, 8, 16], tM), T([0, 7, 7.5, 2.5, 8, 8.5], tM), T([13.5, 7, 7.5, 16, 8, 8.5], tM),
      ...hubCandles.map(([x, z]) => T([x - 0.5, 8, z - 0.5, x + 0.5, 10.5, z + 0.5], tCandle)),
      ...(crystals ? four.map(([x, z]) => T([x - 0.5, 3, z - 0.5, x + 0.5, 7, z + 0.5], tCrystal)) : [])],
      { light: 15, lightColor: LIGHT_TINT.calida, chandelierHub: true, innerCross: hubCandles.map(([x, z]) => flame(x, 10.5, z)) });
    void hub;
    // Brazo: sale de la corona que tiene al lado (estado d: la corona está en DIR_XZ[d]) hacia fuera, sube y lleva su vela.
    const arm16 = [[[7.5, 7, 0, 8.5, 8, 10], tM], [[7.5, 7, 9, 8.5, 11, 10], tM], [[6.5, 11, 8, 9.5, 11.5, 11], tM], [[7.5, 11.5, 9, 8.5, 14, 10], tCandle],
      ...(crystals ? [[[7.5, 3, 9, 8.5, 7, 10], tCrystal], [[7.5, 4, 4, 8.5, 7, 5], tCrystal]] : [])];
    const armBase = newIds(4);
    for (let d = 0; d < 4; d++) {
      const [fx, fz] = rotPt(8, 9.5, d);
      defBlock(armBase + d, 'Brazo de lámpara de araña ' + mat, 0, Object.assign({}, LAMP, {
        boxes: arm16.map(([b, t]) => T(rot16(b, d), t)), item: armBase, chandelier: true, sound: crystals ? 'glass' : 'metal',
        light: 13, lightColor: LIGHT_TINT.calida, innerCross: [flame(fx, 14, fz)],
        place: (c) => (c.n[1] === 0 ? armBase + dirIndex(-c.n[0], -c.n[2]) : null),
        canStay: (get, x, y, z, id) => { const [dx, dz] = DIR_XZ[(id - armBase) & 3]; return !!BLOCKS[get(x + dx, y, z + dz)].chandelierHub; },
        rotate: (id) => armBase + ((id - armBase + 1) % 4),
      }));
    }
    BLOCKS[armBase].itemBoxes = arm16.map(([b, t]) => T(rot16(b, 2), t));
    V11.chandelier.push(armBase);
    if (crystals) {
      const strands = [];
      for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, x = 8 + Math.cos(a) * 5.5, z = 8 + Math.sin(a) * 5.5, len = k % 2 ? 9 : 12; strands.push(T([x - 0.4, 15 - len, z - 0.4, x + 0.4, 15, z + 0.4], tCrystal)); }
      piece('Cascada de cristales de lámpara de araña', [...ring(15, 6, tM), T([7.5, 0, 7.5, 8.5, 16, 8.5], tM), ...strands]);
    }
    piece('Remate de lámpara de araña', [T([7.5, 10, 7.5, 8.5, 16, 8.5], tM), T([6, 5, 6, 10, 10, 10], crystals ? tCrystal : tM), T([7, 1, 7, 9, 5, 9], crystals ? tCrystal : tM)]);
  }

  // Menú: Luces > Lámparas y faroles (las nuevas, detrás) y un grupo nuevo, Lámparas de araña por piezas.
  const t = INVENTORY_TABS.find((x) => x.name === 'Luces');
  if (t && t.groups) {
    const g = t.groups.find((x) => x.name === 'Lámparas y faroles');
    if (g) g.items.push(...V11.lamps);
    const i = t.groups.findIndex((x) => x.name === 'Lámparas y faroles');
    t.groups.splice(i >= 0 ? i + 1 : t.groups.length, 0, { name: 'Lámparas de araña por piezas', items: V11.chandelier.slice() });
    t.items = t.groups.flatMap((x) => x.items);
  }
}

// ---------- Apliques de dos velas en más acabados ----------
// La misma forma que el aplique dorado: plata, bronce, latón, cobre, hierro forjado, blanco (lacado, sin brillo de metal) y
// blanco y oro (blanco con las arandelas de las velas doradas). En el menú, detrás del dorado. Detrás de todo, para no
// mover ningún identificador.
V11.sconces = [];
{
  const P = (painter) => newTile(painter);
  const metal = (c) => P((a, t) => a.metal(t, c));
  const lacquer = (c) => P((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(a.sh(c, x === 0 || y === 0 ? 1.04 : x === 15 || y === 15 ? 0.9 : 1), 0.015)); });
  const tWhite = lacquer([238, 236, 230]), tGold = metal([222, 182, 86]);
  const finishes = [['de plata', metal([196, 200, 208])], ['de bronce', metal([168, 114, 58])], ['de latón', metal([200, 160, 80])], ['de cobre', metal([200, 112, 70])],
    ['de hierro forjado', metal([48, 48, 54])], ['blanco', tWhite], ['blanco y oro', tWhite, tGold]];
  for (const [nm, body, cups] of finishes) {
    const c = cups || body;
    V11.sconces.push(V11.wallLamp('Aplique ' + nm + ' de dos velas', [[[6, 4, 0, 10, 10, 1], body], [[3, 6, 1, 13, 7, 4], body], [[3, 7, 2.5, 5, 8, 4.5], c], [[11, 7, 2.5, 13, 8, 4.5], c],
      [[3.5, 8, 3, 4.5, 11, 4], V11.tCandle], [[11.5, 8, 3, 12.5, 11, 4], V11.tCandle]], [[4, 11, 3.5], [12, 11, 3.5]],
      { light: 13, lightColor: LIGHT_TINT.calida, sound: nm.startsWith('blanco') ? 'stone' : 'metal' }));
  }
  // Los quita del final de Lámparas y faroles (wallLamp los añade a V11.lamps, pero el menú ya estaba hecho) y los pone
  // detrás del dorado.
  const t = INVENTORY_TABS.find((x) => x.name === 'Luces'), g = t && t.groups && t.groups.find((x) => x.name === 'Lámparas y faroles');
  if (g) {
    const gold = BLOCKS.findIndex((d) => d && d.name === 'Aplique dorado de dos velas');
    const i = g.items.indexOf(gold);
    g.items.splice(i >= 0 ? i + 1 : g.items.length, 0, ...V11.sconces);
    t.items = t.groups.flatMap((x) => x.items);
  }
}

// ---------- Formas guardadas aparte (cúpulas y bóvedas) ----------
// La forma de un bloque va con su número, y cada trozo de una cúpula tiene una forma distinta: con un número por trozo,
// las cúpulas gastaban miles. Ahora cada material o acabado tiene una sola «pieza» (shapeCarrier) y la forma de cada una,
// puesta en el mundo, se guarda aparte (World.shape: índice de la celda -> forma), como la pintura: se guarda con la
// partida, va por la red, a los hilos de mallas, se copia, se gira, se pega y se deshace.
// Forma = familia * 65536 + número dentro de la familia. Las familias se apuntan siempre en el mismo orden (solo se
// pueden AÑADIR al final: si no, las formas guardadas en las partidas cambiarían). Cada familia: size (formas), geom(l)
// (cajas; se calculan la primera vez que hacen falta), rot(l) (la misma girada 90°) y at(l) (sitio respecto al centro de
// la cúpula, para pintar por fuera o por dentro; null si no es de cúpula).
const SHAPES = {
  fams: [], cache: new Map(),
  add(fam) { this.fams.push(fam); return this.fams.length - 1; },
  code(f, l) { return f * 65536 + l; },
  fam(c) { return typeof c === 'number' && c >= 0 ? this.fams[Math.floor(c / 65536)] : null; },
  ok(c) { const f = this.fam(c); return !!f && c % 65536 < f.size; },
  boxes(c) {
    let b = this.cache.get(c);
    if (b === undefined) { const f = this.fam(c); b = f && c % 65536 < f.size ? f.geom(c % 65536) : null; this.cache.set(c, b); }
    return b;
  },
  rot(c) { const f = this.fam(c); return f && f.rot ? Math.floor(c / 65536) * 65536 + f.rot(c % 65536) : c; },
  at(c) { const f = this.fam(c); return f && f.at ? f.at(c % 65536) : null; },
};
const FULL_PIECE = [{ b: [0, 0, 0, 1, 1, 1], skip: -1 }];
// Cajas de una pieza: las de su forma (si el mundo la tiene apuntada) o, si no, un bloque entero.
const shapeCarrierFn = (get, x, y, z, id) => {
  const w = get.world;
  if (w && w.shape && w.shape.size) {
    const c = w.shape.get((y * w.sz + z) * w.sx + x);
    if (c !== undefined) { const b = SHAPES.boxes(c); if (b && b.length) return b; }
  }
  return BLOCKS[id].boxes;
};
// Octógono de las cúpulas: lados rectos y chaflanes que pasan por las esquinas de los bloques.
const octS = (R) => Math.round(R * Math.SQRT2) - R;
const octN = (x, z, R) => Math.max(Math.abs(x), Math.abs(z), ((Math.abs(x) + Math.abs(z)) * R) / (R + octS(R)));

// ---------- Invernaderos de hierro y cristal ----------
// Como el Palacio de Cristal del Retiro o los de Kew: un esqueleto fino de hierro con el cristal en cuadros, blanquecino
// (de invernadero antiguo). En cuatro acabados: hierro blanco, verde, negro y latón.
// - Paredes: cristalera (el marco solo va por fuera: una pared grande es una sola rejilla), con zócalo, panel, en chaflán
//   (en diagonal, para plantas octogonales), abanico (medio punto, en dos piezas) y puerta.
// - Tejados: de 45° y suave (bajo y alto) con esquinas que salen solas, cumbrera con crestería, techo plano y canalón.
// - Curvas: alero curvo, bóvedas de cañón de 4, 6 y 8 de ancho y cúpulas octogonales de 5, 7 y 9. Las bóvedas y las
//   cúpulas se ponen enteras de un clic (las piezas sueltas se pueden coger con el botón central, como cualquier bloque).
// - Estructura: columna de fundición, ménsula calada, cercha de celosía y linterna de cúpula.
// Las formas curvas son una piel fina de cristal sacada de su curva (shellBoxes): columnas de 1/16 o 1/8 de bloque
// que siguen la altura de la curva, sin cristales unos detrás de otros (que lo harían opaco).
const GH11 = { finishes: [] };
{
  const FIN = [['de hierro blanco', [236, 236, 228]], ['de hierro verde', [52, 92, 66]], ['de hierro negro', [44, 44, 50]], ['de latón', [196, 156, 78]]];
  const q16 = (v) => Math.round(v * 16) / 16;
  const B16 = (a, t) => { const o = { b: a.map((v) => Math.min(1, Math.max(0, v / 16))), skip: -1 }; if (t !== undefined) o.t = t; return o; };
  // Piel de cristal de una celda. H(x, z): altura de la superficie (respecto al suelo de la celda; puede salirse de 0..1) o
  // null si ahí no hay. Cada columna baja hasta la altura de la vecina más baja (para que no queden huecos donde la curva es
  // empinada) y como poco 1/16. Las columnas iguales se juntan en cajas grandes.
  // skip(x, z): columnas que se dejan sin poner (agujeros), sin que las de al lado bajen hasta el suelo por ellas.
  const shellBoxes = (H, res, floor, diag = false, skip = null) => {
    const st = 1 / res, col = new Map(), NB4 = [[st, 0], [-st, 0], [0, st], [0, -st]], NB8 = [...NB4, [st, st], [st, -st], [-st, st], [-st, -st]];
    for (let i = 0; i < res; i++) for (let k = 0; k < res; k++) {
      const x = (i + 0.5) * st, z = (k + 0.5) * st;
      if (skip && skip(x, z)) continue;
      const h = H(x, z);
      if (h === null) continue;
      const hq = q16(h);
      // Baja hasta la más baja de las vecinas. diag: también las de la diagonal (en lo opaco, si no, se veían rendijas de luz
      // en las esquinas; el cristal se queda con las 4 de siempre: con más, alguna cúpula tendría otras piezas).
      let lo = hq - 1 / 16;
      for (const [dx, dz] of diag ? NB8 : NB4) { const n = H(x + dx, z + dz); lo = Math.min(lo, n === null ? floor : q16(n)); }
      const y0 = Math.max(0, lo), y1 = Math.min(1, hq);
      if (y1 - y0 > 1 / 64) col.set(i * 64 + k, [y0, y1]);
    }
    const strips = new Map(), order = [];
    for (let i = 0; i < res; i++) for (let k = 0; k < res;) {
      const c = col.get(i * 64 + k);
      if (!c) { k++; continue; }
      let k1 = k + 1;
      for (; k1 < res; k1++) { const d = col.get(i * 64 + k1); if (!d || d[0] !== c[0] || d[1] !== c[1]) break; }
      const key = i + ',' + k + ',' + k1 + ',' + c[0] + ',' + c[1];
      strips.set(key, { i, k, k1, y0: c[0], y1: c[1] });
      order.push(key);
      k = k1;
    }
    const out = [], used = new Set();
    for (const key of order) {
      if (used.has(key)) continue;
      const s = strips.get(key);
      let i1 = s.i + 1;
      for (;;) {
        const nk = i1 + ',' + s.k + ',' + s.k1 + ',' + s.y0 + ',' + s.y1;
        if (!strips.has(nk) || used.has(nk)) break;
        used.add(nk); i1++;
      }
      out.push({ b: [s.i * st, s.y0, s.k * st, i1 * st, s.y1, s.k1 * st], skip: -1 });
    }
    return out;
  };
  GH11.shellBoxes = shellBoxes;
  // Coordenada de pendiente hacia el lado d (0 en el lado contrario, 1 en el lado d).
  const U = [(x, z) => 1 - z, (x, z) => x, (x, z) => z, (x, z) => 1 - x];
  // Giro de una caja (en unidades de bloque) un cuarto de vuelta, de mirar al lado 0 a mirar al lado 1, k veces.
  const rotB = (b, k) => {
    let [x0, y0, z0, x1, y1, z1] = b;
    for (let n = 0; n < k; n++) { const a = [1 - z0, x0, 1 - z1, x1]; x0 = Math.min(a[0], a[2]); x1 = Math.max(a[0], a[2]); z0 = Math.min(a[1], a[3]); z1 = Math.max(a[1], a[3]); }
    return [x0, y0, z0, x1, y1, z1];
  };
  const rotBoxes = (bs, k) => bs.map((o) => Object.assign({}, o, { b: rotB(o.b, k) }));

  // ----- Texturas -----
  const GLASS = [236, 242, 240], ALPHA = 150;
  const glassPx = (a, t, x, y) => {
    const streak = (x + 16 - y) % 13 === 0 || (x + 17 - y) % 13 === 0;
    a.px(t, x, y, a.vary(streak ? [250, 252, 252] : GLASS, 0.02), streak ? 170 : ALPHA);
  };
  const framePx = (a, t, x, y, col, lit) => a.px(t, x, y, a.vary(a.sh(col, lit ? 1.05 : 0.93), 0.02));
  // Cristalera con las 16 variantes del cristal unido: el borde de cada lado es doble (marco) si no hay otra igual al lado
  // y sencillo si la hay (con el sencillo de la vecina, queda un larguero como los de dentro).
  const glassTile = (col, m) => newTile((a, t) => {
    const L = m & 8 ? 0 : 1, R = m & 2 ? 15 : 14, T = m & 1 ? 0 : 1, Bt = m & 4 ? 15 : 14;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (x <= L || x >= R || y <= T || y >= Bt || x === 7 || x === 8 || y === 8) framePx(a, t, x, y, col, x <= L || y <= T || x === 7 || y === 8);
      else glassPx(a, t, x, y);
    }
  });
  const zocaloTile = (col) => newTile((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (y >= 9) {
        const edge = y === 9 || y === 15 || x === 0 || x === 15, inset = y === 11 || y === 13 && x > 2 && x < 13 || (x === 2 || x === 13) && y > 10 && y < 14;
        a.px(t, x, y, a.vary(a.sh(col, edge ? 0.86 : inset ? 0.8 : 0.97), 0.02));
      } else if (x <= 1 || x >= 14 || y <= 1 || x === 7 || x === 8) framePx(a, t, x, y, col, x <= 1 || y <= 1);
      else glassPx(a, t, x, y);
    }
  });
  const doorTile = (col, upper) => newTile((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const frame = x <= 1 || x >= 14 || (upper ? y <= 1 || y === 6 || x === 7 || x === 8 : y >= 14 || y === 5);
      if (!upper && y >= 9) a.px(t, x, y, a.vary(a.sh(col, x <= 1 || x >= 14 || y === 9 || y >= 14 ? 0.86 : 0.97), 0.02));
      else if (frame) framePx(a, t, x, y, col, x <= 1);
      else glassPx(a, t, x, y);
    }
    if (!upper) for (let y = 0; y < 4; y++) a.px(t, 11, y, a.sh(col, 0.55));
  });
  // Abanico: un cuarto de círculo con radios; el centro, abajo, en el lado de la otra pieza (mirror: la de la derecha).
  const fanTile = (col, mirror) => newTile((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const xx = mirror ? 15 - x : x, dx = 16 - (xx + 0.5), dy = 16 - (y + 0.5), r = Math.hypot(dx, dy);
      if (r > 16) { a.px(t, x, y, [0, 0, 0], 0); continue; }
      const ang = Math.atan2(dy, dx), step = Math.PI / 8, near = Math.round(ang / step) * step;
      const bar = r > 3 && Math.abs(r * Math.sin(ang - near)) < 0.65;
      if (r > 14.6 || r < 3.4 || bar || y === 15) framePx(a, t, x, y, col, r > 14.6);
      else glassPx(a, t, x, y);
    }
  });
  const latticeTile = (col) => newTile((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const on = (x - y + 32) % 8 === 0 || (x + y) % 8 === 7 || x === 0 || x === 15;
      if (on) a.px(t, x, y, a.vary(a.sh(col, 0.95), 0.03)); else a.px(t, x, y, [0, 0, 0], 0);
    }
  });
  const metalTile = (col) => newTile((a, t) => a.metal(t, col));
  // Puertas anchas: el tramo sin empuñadura ni el larguero de ese lado (casilla * 2 + 1 si es la de abajo -> casilla así).
  const DOOR_WIDE11 = new Map();
  const doorWide = (src, low) => {
    const key = src * 2 + (low ? 1 : 0);
    if (!DOOR_WIDE11.has(key)) DOOR_WIDE11.set(key, newTile((a, t) => {
      a.copyTile(t, src);
      if (low) for (let y = 0; y < 4; y++) { const c = a.getPx(t, 10, y); a.px(t, 11, y, c, c[3]); }
      for (const x of [14, 15]) for (let y = 0; y < 16; y++) { const c = a.getPx(t, 10, y); a.px(t, x, y, c, c[3]); }
    }));
  };

  // ----- Formas comunes a los cuatro acabados -----
  const GLASS_OPTS = { shape: 'boxes', opaque: false, blocksLight: false, transparent: true, cullSelf: false, sound: 'glass', greenhouse: true };
  // Tejados de cristal: perfil (altura según la coordenada de pendiente) y esquinas como los tejados (roofShapeAt).
  const PROFILE = { steep: (u) => u, softLow: (u) => u / 2, softHigh: (u) => 0.5 + u / 2 };
  const roofCache = new Map();
  const roofBoxes = (p, f, kind, o) => {
    const key = p + f + kind + o;
    let bs = roofCache.get(key);
    if (bs) return bs;
    const P = PROFILE[p], uf = U[f], uo = kind === 'straight' ? null : U[o];
    const H = kind === 'outer' ? (x, z) => Math.min(P(uf(x, z)), P(uo(x, z))) : kind === 'inner' ? (x, z) => Math.max(P(uf(x, z)), P(uo(x, z))) : (x, z) => P(uf(x, z));
    bs = shellBoxes(H, 16, 0);
    roofCache.set(key, bs);
    return bs;
  };
  const ghRoofInfo = (id) => ({ facing: (id - BLOCKS[id].item) & 3, profile: BLOCKS[id].ghRoof });
  const ghRoofAt = (get, x, y, z, id) => {
    const { facing, profile } = ghRoofInfo(id);
    const [fx, fz] = DIR_XZ[facing];
    const isRoof = (n) => BLOCKS[n].ghRoof === profile;
    const canTake = (d) => { const n = get(x + DIR_XZ[d][0], y, z + DIR_XZ[d][1]); return !isRoof(n) || ghRoofInfo(n).facing !== facing; };
    const back = get(x + fx, y, z + fz);
    if (isRoof(back)) { const o = ghRoofInfo(back); if ((o.facing & 1) !== (facing & 1) && canTake((o.facing + 2) % 4)) return roofBoxes(profile, facing, 'outer', o.facing); }
    const front = get(x - fx, y, z - fz);
    if (isRoof(front)) { const o = ghRoofInfo(front); if ((o.facing & 1) !== (facing & 1) && canTake(o.facing)) return roofBoxes(profile, facing, 'inner', o.facing); }
    return BLOCKS[id].boxes;
  };
  // Bóveda de cañón de radio R (ancho 2R): altura a u bloques del pie. Más allá de la mitad, la otra mitad.
  const vaultH = (R, u) => { const v = Math.min(u, 2 * R - u); return v < 0 ? null : R * Math.sqrt(Math.max(0, 1 - ((R - v) / R) ** 2)); };
  const vaultBoxes = (R, c, r, f) => shellBoxes((x, z) => { const h = vaultH(R, c + U[f](x, z)); return h === null ? null : h - r; }, 16, -r);
  // Familias de formas. Bóveda de radio R: trozo (c, r) (columna y fila desde el pie) mirando hacia f (el lado alto).
  const vaultFamily = (R) => {
    const fam = {
      size: R * R * 4,
      geom: (l) => vaultBoxes(R, Math.floor(l / (4 * R)), Math.floor(l / 4) % R, l % 4),
      rot: (l) => l - (l % 4) + ((l % 4) + 1) % 4,
      at: () => null,
    };
    fam.id = SHAPES.add(fam);
    // Trozos que tienen algo (mirando a +x), la primera vez que se ponen.
    fam.cells = () => fam.list || (fam.list = Array.from({ length: R * R }, (_, k) => ({ c: Math.floor(k / R), r: k % R }))
      .filter((p) => (SHAPES.boxes(SHAPES.code(fam.id, (p.c * R + p.r) * 4 + 1)) || []).length));
    fam.code = (c, r, f) => SHAPES.code(fam.id, (c * R + r) * 4 + f);
    return fam;
  };
  // Cúpula octogonal de D de ancho, con la superficie a H * f(t) de altura (t: 0 en el centro, 1 en el borde). Trozo
  // (gx, gy, gz): columna, fila y fila de fondo. diag: vecinas también en diagonal (shellBoxes).
  // heightFamily: lo mismo con cualquier altura dh(x, z) (respecto al centro, en bloques; null fuera) y, si se quiere,
  // agujeros (skip: los lucernarios de las cúpulas de baño, blocks-v11.js, estilo andalusí).
  const domeFamily = (D, H, f, diag) => { const Rd = D / 2; return heightFamily(D, H, (x, z) => { const N = octN(x, z, Rd); return N > Rd ? null : H * f(N / Rd); }, diag); };
  const heightFamily = (D, H, dh, diag, skip) => {
    const c = (D - 1) / 2, rows = Math.ceil(H - 1e-9);
    const loc = (gx, gy, gz) => (gy * D + gz) * D + gx;
    const fam = {
      D, H, size: D * D * rows,
      geom: (l) => {
        const gx = l % D, gz = Math.floor(l / D) % D, gy = Math.floor(l / (D * D));
        return shellBoxes((x, z) => { const h = dh(gx - c - 0.5 + x, gz - c - 0.5 + z); return h === null ? null : h - gy; }, 8, -gy, diag,
          skip ? (x, z) => skip(gx - c - 0.5 + x, gz - c - 0.5 + z) : null);
      },
      rot: (l) => loc(D - 1 - Math.floor(l / D) % D, Math.floor(l / (D * D)), l % D),
      at: (l) => [(l % D) - c, (Math.floor(l / D) % D) - c],
    };
    fam.id = SHAPES.add(fam);
    fam.cells = () => {
      if (!fam.list) {
        fam.list = [];
        for (let l = 0; l < fam.size; l++) if ((SHAPES.boxes(SHAPES.code(fam.id, l)) || []).length)
          fam.list.push({ l, ox: (l % D) - c, oz: (Math.floor(l / D) % D) - c, gy: Math.floor(l / (D * D)) });
      }
      return fam.list;
    };
    fam.icon = shellBoxes((x, z) => { const h = dh((x - 0.5) * D, (z - 0.5) * D); return h === null ? null : h / Math.max(D, H * 1.15); }, 16, 0, false,
      skip ? (x, z) => skip((x - 0.5) * D, (z - 0.5) * D) : null);
    return fam;
  };
  // Las piezas de una cúpula (entera, media o cuarto) puestas desde (x, y, z) mirando a f: [x, y, z, bloque, forma].
  const domeCells = (fam, carrier, where) => (x, y, z, f) => {
    const [fx, fz] = DIR_XZ[f], [rx, rz] = DIR_XZ[(f + 1) % 4], [cx, cz] = CH11.center(x, z, f, fam.D, where), out = [];
    for (const p of fam.cells()) {
      if (where !== 'full' && p.ox * fx + p.oz * fz < 0) continue;
      if (where === 'quarter' && p.ox * rx + p.oz * rz < 0) continue;
      out.push([cx + p.ox, y + p.gy, cz + p.oz, carrier, SHAPES.code(fam.id, p.l)]);
    }
    return out;
  };
  Object.assign(GH11, { vaultFamily, domeFamily, heightFamily, domeCells });
  // Las de los invernaderos: cúpulas de 5, 7 y 9 (algo peraltadas: llegan a lo alto de una celda) y bóvedas de 4, 6 y 8.
  const semi = (t) => Math.sqrt(Math.max(0, 1 - t * t));
  const GLASS_DOMES = [5, 7, 9].map((D) => domeFamily(D, Math.ceil(D / 2), semi, false));
  const GLASS_VAULTS = [2, 3, 4].map((R) => Object.assign(vaultFamily(R), { R }));
  const eaveBoxes = [0, 1, 2, 3].map((f) => vaultBoxes(1, 0, 0, f));
  // Cristalera en chaflán: de una esquina a la contraria (A: de x=0,z=0 a x=1,z=1; B: la otra diagonal).
  const diag = (b) => Array.from({ length: 16 }, (_, k) => B16(b ? [k, 0, 16 - k - 1.5, k + 1, 16, 16 - k + 0.5] : [k, 0, k - 0.5, k + 1, 16, k + 1.5]));
  const CHAMFER = [diag(false), diag(true)];
  const FLAT = [[B16([0, 0, 0, 16, 1, 16])], [B16([0, 15, 0, 16, 16, 16])]];
  const FAN = [[B16([0, 0, 7, 16, 16, 9])], [B16([7, 0, 0, 9, 16, 16])]];
  const BACK_FACE = [5, 0, 4, 1];   // cara que mira hacia el lado d (FACES de mesher.js)
  const ridgeGlass = [0, 1].map((s) => shellBoxes((x, z) => 0.5 - Math.abs((s ? x : z) - 0.5), 16, 0));
  // Ménsula calada (la columna, en el lado 0): un arco del pie de la columna al extremo de la viga, con un anillo en el hueco.
  const bracket0 = (() => {
    const out = [B16([7, 0, 0, 9, 16, 1]), B16([7, 15, 0, 9, 16, 16])];
    const f = (z) => 16 * Math.sqrt(Math.max(0, 1 - (1 - z / 16) ** 2));
    for (let k = 0; k < 16; k++) { const a = f(k), b = f(k + 1); out.push(B16([7, Math.max(0, Math.min(a, b) - 0.5), k, 9, Math.min(16, Math.max(a, b) + 0.5), k + 1])); }
    out.push(B16([7, 9, 2, 9, 10, 7]), B16([7, 13, 2, 9, 14, 7]), B16([7, 9, 2, 9, 14, 3]), B16([7, 9, 6, 9, 14, 7]));
    return out;
  })();
  const gutter0 = [B16([0, 13, 0, 16, 14, 4]), B16([0, 13, 3, 16, 16, 4]), B16([0, 13, 0, 16, 15, 1]), B16([3, 12, 0, 4, 13, 2]), B16([12, 12, 0, 13, 13, 2])];

  for (const [nm, col] of FIN) {
    const G = { name: nm };
    const tg = Array.from({ length: 16 }, (_, m) => glassTile(col, m)), tShell = tg[15], tMetal = metalTile(col);
    const glassBox = (opts) => Object.assign({}, GLASS_OPTS, opts);
    // Paredes y puertas.
    G.wall = cube('Cristalera ' + nm, tg[0], { opaque: false, blocksLight: false, transparent: true, sound: 'glass', greenhouse: true, ghCube: true });
    BLOCKS[G.wall].ctm = tg;
    G.zocalo = cube('Cristalera con zócalo ' + nm, zocaloTile(col), { opaque: false, blocksLight: false, transparent: true, sound: 'glass', greenhouse: true, ghCube: true });
    G.pane = newIds(1);
    defConnected(G.pane, 'Panel de cristalera ' + nm, tg[0], 'pane', 'pane');
    Object.assign(BLOCKS[G.pane], { transparent: true, sound: 'glass', ctm: tg, greenhouse: true });
    G.chamfer = newIds(2);
    for (let s = 0; s < 2; s++) defBlock(G.chamfer + s, 'Cristalera en chaflán ' + nm, tShell, glassBox({ boxes: CHAMFER[s], item: G.chamfer,
      place: (c) => G.chamfer + (c.look.x * c.look.z < 0 ? 0 : 1), rotate: (id) => G.chamfer + ((id - G.chamfer + 1) % 2) }));
    const tFanL = fanTile(col, false), tFanR = fanTile(col, true);
    G.fan = [];
    for (const [side, tA, tB] of [['izquierda', tFanL, tFanR], ['derecha', tFanR, tFanL]]) {
      const base = newIds(4);
      for (let s = 0; s < 4; s++) {
        defBlock(base + s, 'Abanico de cristalera ' + nm + ' (' + side + ')', tA, glassBox({ boxes: FAN[s & 1], item: base,
          place: (c) => base + dirFromLook(c.look.x, c.look.z), rotate: (id) => base + ((id - base + 1) % 4) }));
        const tex = Array(6).fill(tA);
        tex[BACK_FACE[s]] = tB;   // visto desde detrás, la pieza queda al otro lado: lleva el dibujo de la otra
        BLOCKS[base + s].tex = tex;
      }
      BLOCKS[base].itemBoxes = FAN[0];
      G.fan.push(base);
    }
    G.door = defineDoor('Puerta de cristalera ' + nm, doorTile(col, false), doorTile(col, true));
    for (let s = 0; s < 16; s++) Object.assign(BLOCKS[G.door + s], { transparent: true, sound: 'glass' });
    addDoorMirror(G.door);
    // Empuñadura en el mismo sitio por las dos caras y puertas anchas (varias en fila, una hoja), como las de blocks-v10.js.
    for (const base of [G.door, DOOR_MIRROR.get(G.door)]) for (let id = base; id < base + 16; id++) {
      const d = BLOCKS[id], fd = d.door.facing, [ex, ez] = DIR_XZ[(fd + 2) % 4], [sx, sz] = DIR_XZ[d.door.mirror ? (fd + 1) % 4 : (fd + 3) % 4];
      const hx = ex + sx > 0 ? 1 : 0, hz = ez + sz > 0 ? 1 : 0;
      d.boxes = [Object.assign({}, d.boxes[0], { fu: (hz !== 1 ? 1 : 0) | (hz !== 0 ? 2 : 0) | (hx !== 0 ? 16 : 0) | (hx !== 1 ? 32 : 0) })];
      const low = !d.door.upper, [lx, lz] = DIR_XZ[d.door.mirror ? (fd + 3) % 4 : (fd + 1) % 4];
      for (const t of d.tex) doorWide(t, low);
      d.wide = { dx: lx, dz: lz, k: low ? 1 : 0, map: DOOR_WIDE11 };
    }
    // Tejados de cristal.
    const roof = (name, p) => {
      const base = newIds(4);
      for (let s = 0; s < 4; s++) defBlock(base + s, name, tShell, glassBox({ boxes: roofBoxes(p, s, 'straight', -1), item: base, ghRoof: p,
        shapeFn: (get, x, y, z, id) => ghRoofAt(get, x, y, z, id),
        place: (c) => base + dirFromLook(c.look.x, c.look.z), rotate: (id) => base + ((id - base + 1) % 4) }));
      BLOCKS[base].itemBoxes = roofShapeBoxes(p, 2, 'straight', -1);   // en el menú, la cuña entera (la piel sola se ve como un palito)
      return base;
    };
    G.steep = roof('Tejado de cristalera ' + nm, 'steep');
    G.softLow = roof('Tejado suave de cristalera ' + nm + ' (bajo)', 'softLow');
    G.softHigh = roof('Tejado suave de cristalera ' + nm + ' (alto)', 'softHigh');
    G.ridge = newIds(2);
    for (let s = 0; s < 2; s++) {
      const crest = [B16([0, 8, 7.5, 16, 9, 8.5], tMetal)];
      for (const x of [2, 6, 10, 14]) crest.push(B16([x - 0.5, 9, 7.5, x + 0.5, 13, 8.5], tMetal), B16([x - 1.5, 11, 7.75, x + 1.5, 12, 8.25], tMetal));
      const cr = s ? crest.map((o) => Object.assign({}, o, { b: [o.b[2], o.b[1], o.b[0], o.b[5], o.b[4], o.b[3]] })) : crest;
      defBlock(G.ridge + s, 'Cumbrera de cristalera con crestería ' + nm, tShell, glassBox({ boxes: [...ridgeGlass[s], ...cr], item: G.ridge,
        place: (c) => G.ridge + (Math.abs(c.look.x) > Math.abs(c.look.z) ? 0 : 1), rotate: (id) => G.ridge + ((id - G.ridge + 1) % 2) }));
    }
    G.flat = newIds(2);
    for (let s = 0; s < 2; s++) defBlock(G.flat + s, 'Techo plano de cristalera ' + nm, tg[0], glassBox({ boxes: FLAT[s], item: G.flat,
      place: (c) => G.flat + (c.upper ? 1 : 0) }));
    BLOCKS[G.flat].ctm = BLOCKS[G.flat + 1].ctm = tg;
    G.gutter = newIds(4);
    for (let s = 0; s < 4; s++) defBlock(G.gutter + s, 'Canalón ' + nm, tMetal, { shape: 'boxes', boxes: rotBoxes(gutter0, s), opaque: false, blocksLight: false, cullSelf: false,
      sound: 'metal', greenhouse: true, item: G.gutter, place: (c) => G.gutter + dirFromLook(c.look.x, c.look.z), rotate: (id) => G.gutter + ((id - G.gutter + 1) % 4) });
    BLOCKS[G.gutter].itemBoxes = rotBoxes(gutter0, 2);
    // Alero curvo: un cuarto de círculo de un bloque (4 orientaciones como los tejados: hacia el lado alto).
    G.eave = newIds(4);
    for (let f = 0; f < 4; f++) defBlock(G.eave + f, 'Alero curvo de cristalera ' + nm, tShell, glassBox({ boxes: eaveBoxes[f], item: G.eave,
      place: (c) => G.eave + dirFromLook(c.look.x, c.look.z), rotate: (id) => G.eave + ((id - G.eave + 1) % 4) }));
    BLOCKS[G.eave].itemBoxes = eaveBoxes[2];
    // Las piezas de las bóvedas y de las cúpulas: una de cada, con la forma aparte (SHAPES).
    G.vaultPiece = cube('Pieza de bóveda de cristalera ' + nm, tShell, glassBox({ boxes: FULL_PIECE, shapeFn: shapeCarrierFn, shapeCarrier: true, kitPiece: true }));
    G.domePiece = cube('Pieza de cúpula de cristalera ' + nm, tShell, glassBox({ boxes: FULL_PIECE, shapeFn: shapeCarrierFn, shapeCarrier: true, kitPiece: true }));
    G.vaults = GLASS_VAULTS.map((fam) => {
      const R = fam.R, W = 2 * R;
      const icon = shellBoxes((x) => { const h = vaultH(R, x * W); return h === null ? null : h / W; }, 16, 0);
      return cube('Bóveda de cristalera ' + nm + ' (' + W + ' de ancho)', tShell, glassBox({ boxes: icon,
        kit: {
          size: W + ' de ancho y ' + R + ' de alto: el pie izquierdo va donde apuntas',
          cells: (x, y, z, f) => {
            const [rx, rz] = DIR_XZ[(f + 1) % 4], out = [];
            for (const p of fam.cells()) {
              out.push([x + rx * p.c, y + p.r, z + rz * p.c, G.vaultPiece, fam.code(p.c, p.r, (f + 1) % 4)]);
              out.push([x + rx * (W - 1 - p.c), y + p.r, z + rz * (W - 1 - p.c), G.vaultPiece, fam.code(p.c, p.r, (f + 3) % 4)]);
            }
            return out;
          },
        } }));
    });
    G.domes = GLASS_DOMES.map((fam) => cube('Cúpula de cristalera ' + nm + ' (' + fam.D + ' de ancho)', tShell, glassBox({ boxes: fam.icon,
      kit: { size: fam.D + ' × ' + fam.D + ' y ' + fam.H + ' de alto: el borde de delante va donde apuntas', cells: domeCells(fam, G.domePiece, 'full') } })));
    G.lantern = cube('Linterna de cúpula ' + nm, tShell, glassBox({ boxes: [
      B16([4, 0.5, 4, 12, 7.5, 12]), B16([3.5, 0, 3.5, 12.5, 1, 12.5], tMetal), B16([3.5, 7, 3.5, 12.5, 8, 12.5], tMetal),
      B16([3.5, 1, 3.5, 4.5, 7, 4.5], tMetal), B16([11.5, 1, 3.5, 12.5, 7, 4.5], tMetal), B16([3.5, 1, 11.5, 4.5, 7, 12.5], tMetal), B16([11.5, 1, 11.5, 12.5, 7, 12.5], tMetal),
      B16([4.5, 8, 4.5, 11.5, 9.5, 11.5], tMetal), B16([5.5, 9.5, 5.5, 10.5, 11, 10.5], tMetal), B16([6.5, 11, 6.5, 9.5, 12, 9.5], tMetal),
      B16([7, 12, 7, 9, 13.5, 9], tMetal), B16([7.5, 13.5, 7.5, 8.5, 16, 8.5], tMetal)] }));
    // Estructura.
    const colShapes = [0, 1, 2, 3].map((m) => [B16([7, 0, 7, 9, 16, 9]), B16([6.5, 7.5, 6.5, 9.5, 8.5, 9.5]),
      ...(m & 1 ? [] : [B16([5.5, 0, 5.5, 10.5, 1.5, 10.5]), B16([6.5, 1.5, 6.5, 9.5, 2.5, 9.5])]),
      ...(m & 2 ? [] : [B16([6, 13.5, 6, 10, 14.5, 10]), B16([5, 14.5, 5, 11, 16, 11])])]);
    G.column = cube('Columna de fundición ' + nm, tMetal, { shape: 'boxes', boxes: colShapes[0], opaque: false, blocksLight: false, cullSelf: false, sound: 'metal', greenhouse: true, ghColumn: true,
      shapeFn: (get, x, y, z) => colShapes[(BLOCKS[get(x, y - 1, z)].ghColumn ? 1 : 0) + (BLOCKS[get(x, y + 1, z)].ghColumn ? 2 : 0)] });
    G.bracket = newIds(4);
    for (let s = 0; s < 4; s++) defBlock(G.bracket + s, 'Ménsula calada ' + nm, tMetal, { shape: 'boxes', boxes: rotBoxes(bracket0, s), opaque: false, blocksLight: false, cullSelf: false,
      sound: 'metal', greenhouse: true, item: G.bracket,
      place: (c) => { const n = c.n; const d = n && !n[1] ? dirIndex(-n[0], -n[2]) : -1; return G.bracket + (d >= 0 ? d : dirFromLook(c.look.x, c.look.z)); },
      rotate: (id) => G.bracket + ((id - G.bracket + 1) % 4) });
    const tLattice = latticeTile(col);
    G.truss = newIds(2);
    for (let s = 0; s < 2; s++) {
      const bs = [B16([0, 14, 6, 16, 16, 10]), B16([0, 0, 6, 16, 2, 10]), B16([0, 2, 7.5, 16, 14, 8.5], tLattice)];
      defBlock(G.truss + s, 'Cercha de celosía ' + nm, tMetal, { shape: 'boxes', boxes: s ? rotBoxes(bs, 1) : bs, opaque: false, blocksLight: false, cullSelf: false,
        sound: 'metal', greenhouse: true, item: G.truss,
        place: (c) => G.truss + (Math.abs(c.look.x) > Math.abs(c.look.z) ? 0 : 1), rotate: (id) => G.truss + ((id - G.truss + 1) % 2) });
    }
    GH11.finishes.push(G);
  }

  // Menú: una pestaña detrás de Tejados; en cada grupo, cada pieza con sus cuatro acabados seguidos.
  const F = GH11.finishes, each = (fn) => F.flatMap(fn);
  const groups = [
    ['Paredes y puertas', [(g) => g.wall, (g) => g.zocalo, (g) => g.pane, (g) => g.chamfer, (g) => g.fan[0], (g) => g.fan[1], (g) => g.door]],
    ['Tejados', [(g) => g.steep, (g) => g.softLow, (g) => g.softHigh, (g) => g.ridge, (g) => g.flat, (g) => g.gutter]],
    ['Bóvedas y cúpulas', [(g) => g.eave, (g) => g.vaults[0], (g) => g.vaults[1], (g) => g.vaults[2], (g) => g.domes[0], (g) => g.domes[1], (g) => g.domes[2], (g) => g.lantern]],
    ['Estructura', [(g) => g.column, (g) => g.bracket, (g) => g.truss]],
  ].map(([name, fns]) => ({ name, items: fns.flatMap((fn) => each((g) => [fn(g)])) }));
  const tab = { name: 'Invernaderos', groups, items: groups.flatMap((g) => g.items) };
  const ti = INVENTORY_TABS.findIndex((x) => x.name === 'Tejados');
  INVENTORY_TABS.splice(ti >= 0 ? ti + 1 : INVENTORY_TABS.length, 0, tab);
}

// ---------- Cúpulas de piedra, pizarra y metal ----------
// Las mismas cúpulas octogonales que las de los invernaderos (5, 7 y 9 de ancho, de un clic), con el material de los
// tejados: pizarra, pizarra azul imperial, escamas de pizarra azul, tejas rojas, bronce, oro, cobre, cobre con verdín y
// zinc, y sillería (la cúpula de piedra de los palacios). Además, la media cúpula (para ábsides y hornacinas: la mitad de
// la cúpula, abierta por el lado del corte), que se hace con las mismas piezas, y una linterna con arcos para lo alto.
// En Arquitectura, grupo Cúpulas.
const DOME11 = { mats: [] };
{
  const MATS = [['de pizarra', 'pizarra'], ['de pizarra azul imperial', 'pizarra azul imperial'], ['de escamas de pizarra azul', 'escamas de pizarra azul'],
    ['de tejas rojas', 'tejas rojas'], ['de bronce', 'bronce'], ['de oro', 'oro'], ['de cobre', 'cobre'], ['de cobre con verdín', 'cobre con verdín'], ['de zinc', 'zinc']]
    .map(([nm, roof]) => [nm, ROOF8.find((r) => r.name === roof).mat]);
  MATS.push(['de sillería', BLOCKS.findIndex((d) => d && d.name === 'Sillería')]);
  const STONE = BLOCKS.findIndex((d) => d && d.name === 'Sillería');
  const B16 = (a, t) => ({ b: a.map((v) => v / 16), skip: -1, t });
  const semi = (t) => Math.sqrt(Math.max(0, 1 - t * t));
  const FAMS = [5, 7, 9].map((D) => GH11.domeFamily(D, Math.ceil(D / 2), semi, true));
  for (const [nm, mat] of MATS) {
    const M = { name: nm, mat, domes: [], halves: [] };
    const tex = BLOCKS[mat].tex, side = tex[0], top = tex[2], stone = BLOCKS[STONE].tex[0];
    const sound = BLOCKS[mat].sound;
    const opts = (o) => Object.assign({ shape: 'boxes', opaque: false, cullSelf: false, sound, dome: true }, o);
    // La pieza (la forma, aparte): se pinta por fuera o por dentro (domeSide).
    M.piece = cube('Pieza de cúpula ' + nm, 0, opts({ boxes: FULL_PIECE, shapeFn: shapeCarrierFn, shapeCarrier: true, kitPiece: true, domeAt: true }));
    BLOCKS[M.piece].tex = tex.slice();
    for (const fam of FAMS) {
      const D = fam.D, half = (D - 1) / 2;
      const full = cube('Cúpula ' + nm + ' (' + D + ' de ancho)', 0, opts({ boxes: fam.icon,
        kit: { size: D + ' × ' + D + ' y ' + fam.H + ' de alto: el borde de delante va donde apuntas', cells: GH11.domeCells(fam, M.piece, 'full') } }));
      BLOCKS[full].tex = tex.slice();
      // Media cúpula: las piezas de la mitad de allá (con la fila del centro), con el corte donde apuntas.
      const halfIcon = fam.icon.filter((o) => o.b[5] > 0.5).map((o) => Object.assign({}, o, { b: [o.b[0], o.b[1], Math.max(0.5, o.b[2]), o.b[3], o.b[4], o.b[5]] }));
      const semiKit = cube('Media cúpula ' + nm + ' (' + D + ' de ancho)', 0, opts({ boxes: halfIcon,
        kit: { size: D + ' de ancho, ' + (half + 1) + ' de fondo y ' + fam.H + ' de alto: el centro del corte va donde apuntas', cells: GH11.domeCells(fam, M.piece, 'half') } }));
      BLOCKS[semiKit].tex = tex.slice();
      M.domes.push(full);
      M.halves.push(semiKit);
    }
    // Linterna: cuatro pilares de sillería con arcos abiertos, cornisa y tejadillo del material con bola y aguja.
    M.lantern = cube('Linterna de cúpula ' + nm, 0, opts({ boxes: [
      B16([3, 0, 3, 13, 1, 13], stone), B16([3, 1, 3, 5, 7, 5], stone), B16([11, 1, 3, 13, 7, 5], stone), B16([3, 1, 11, 5, 7, 13], stone), B16([11, 1, 11, 13, 7, 13], stone),
      B16([3, 6, 5, 13, 7, 11], stone), B16([5, 6, 3, 11, 7, 13], stone), B16([2.5, 7, 2.5, 13.5, 8, 13.5], stone),
      B16([3.5, 8, 3.5, 12.5, 9.5, 12.5], top), B16([5, 9.5, 5, 11, 11, 11], top), B16([6.5, 11, 6.5, 9.5, 12.5, 9.5], top),
      B16([7, 12.5, 7, 9, 14, 9], side), B16([7.5, 14, 7.5, 8.5, 16, 8.5], side)] }));
    BLOCKS[M.lantern].tex = tex.slice();
    DOME11.mats.push(M);
  }
  // Menú: Arquitectura, grupo Cúpulas (cada material: las tres cúpulas, las tres medias y la linterna).
  const tab = INVENTORY_TABS.find((x) => x.name === 'Arquitectura');
  const items = DOME11.mats.flatMap((m) => [...m.domes, ...m.halves, m.lantern]);
  if (tab) {
    tab.groups.push({ name: 'Cúpulas', items });
    tab.items = tab.groups.flatMap((g) => g.items);
  }
}

// ---------- Chaflanes y tambores octogonales ----------
// Para las paredes en diagonal de las plantas octogonales (el tambor de debajo de una cúpula), en 16 materiales de
// construcción: bloque en chaflán (cortado de esquina a esquina: medio bloque en triángulo), losa en chaflán (lo mismo,
// de medio alto, abajo o arriba) y muro en chaflán (fino, en la diagonal). El lado en diagonal queda de cara a quien lo
// pone. Se pintan como las escaleras (un clic en la cara en diagonal pinta toda la diagonal, que son escalones finos).
// Tambor octogonal de 3 a 11 de ancho: un anillo de un bloque de alto, de un clic, con el material que haya en la barra a
// la derecha del tambor; otro clic encima del anillo pone el siguiente. Encaja con las cúpulas del mismo ancho.
const CH11 = { mats: [], byMat: new Map(), drums: [] };
{
  const NAMES = ['Sillería', 'Piedra lisa', 'Piedra', 'Ladrillos de piedra', 'Ladrillos', 'Ladrillo viejo', 'Mármol blanco', 'Ladrillos de mármol',
    'Piedra de catedral', 'Piedra de catedral lisa', 'Ladrillos de toba', 'Enlucido blanco', 'Enlucido crema', 'Arenisca cortada', 'Cuarzo liso', 'Adobe blanco'];
  const lc = (s) => s[0].toLowerCase() + s.slice(1);
  // Triángulo con la esquina x = 0, z = 0 llena (la diagonal, de x = 1, z = 0 a x = 0, z = 1), en escalones de 1/16 que
  // tapan la diagonal entera (así no queda ninguna rendija en las puntas, contra el bloque de al lado).
  const tri = (y0, y1) => Array.from({ length: 16 }, (_, k) => ({ b: [k / 16, y0, 0, (k + 1) / 16, y1, 1 - k / 16], skip: -1 }));
  const rot = (bs, n) => bs.map((o) => {
    let [x0, y0, z0, x1, y1, z1] = o.b;
    for (let i = 0; i < n; i++) { const a = [1 - z0, x0, 1 - z1, x1]; x0 = Math.min(a[0], a[2]); x1 = Math.max(a[0], a[2]); z0 = Math.min(a[1], a[3]); z1 = Math.max(a[1], a[3]); }
    return Object.assign({}, o, { b: [x0, y0, z0, x1, y1, z1] });
  });
  // Esquina llena: 0 (x0 z0), 1 (x1 z0), 2 (x1 z1), 3 (x0 z1) (cada una, la anterior girada). Caras de la diagonal (FACES).
  const DIAG = [[0, 4], [1, 4], [1, 5], [0, 5]];
  const cornerAway = (c) => (c.look.x > 0 ? (c.look.z > 0 ? 2 : 1) : c.look.z > 0 ? 3 : 0);   // la esquina de allá: la diagonal, de cara
  const wallBoxes = (b) => Array.from({ length: 16 }, (_, k) => ({ b: (b ? [k, 0, 16 - k - 2.5, k + 1, 16, 16 - k + 1.5] : [k, 0, k - 1.5, k + 1, 16, k + 2.5]).map((v) => Math.min(1, Math.max(0, v / 16))), skip: -1 }));
  for (const name of NAMES) {
    const mat = BLOCKS.findIndex((d) => d && d.name === name && d.shape === 'cube');
    if (mat < 0) continue;
    const M = { name, mat }, src = BLOCKS[mat];
    const opts = (o) => Object.assign({ shape: 'boxes', opaque: false, cullSelf: false, sound: src.sound, lightHalf: true }, o);
    M.block = newIds(4);
    for (let s = 0; s < 4; s++) {
      defBlock(M.block + s, name + ' en chaflán', 0, opts({ boxes: rot(tri(0, 1), s), item: M.block, chamferSides: [DIAG[s]],
        place: (c) => M.block + cornerAway(c), rotate: (id) => M.block + ((id - M.block + 1) % 4) }));
      BLOCKS[M.block + s].tex = src.tex.slice();
    }
    M.slab = newIds(8);
    for (let s = 0; s < 8; s++) {
      const up = s >= 4;
      defBlock(M.slab + s, 'Losa en chaflán de ' + lc(name), 0, opts({ boxes: rot(up ? tri(0.5, 1) : tri(0, 0.5), s & 3), item: M.slab, chamferSides: [DIAG[s & 3]],
        place: (c) => M.slab + cornerAway(c) + (c.upper ? 4 : 0), rotate: (id) => M.slab + ((id - M.slab) & 4) + (((id - M.slab) & 3) + 1) % 4 }));
      BLOCKS[M.slab + s].tex = src.tex.slice();
    }
    M.wall = newIds(2);
    for (let s = 0; s < 2; s++) {
      defBlock(M.wall + s, 'Muro en chaflán de ' + lc(name), 0, opts({ boxes: wallBoxes(s === 1), item: M.wall, chamferSides: s ? [[0, 4], [1, 5]] : [[0, 5], [1, 4]],
        place: (c) => M.wall + (c.look.x * c.look.z < 0 ? 0 : 1), rotate: (id) => M.wall + ((id - M.wall + 1) % 2) }));
      BLOCKS[M.wall + s].tex = src.tex.slice();
    }
    CH11.mats.push(M);
    CH11.byMat.set(mat, M);
  }
  // Tambores: celdas del anillo de un octógono de D de ancho (como las cúpulas), por su sitio respecto al centro.
  // [ox, oz, esquina llena o -1 si es un bloque entero].
  const drumRing = (D) => {
    const R = D / 2, c = (D - 1) / 2, eps = 1e-6, kind = new Map(), out = [];
    const cls = (gx, gz) => {
      if (gx < 0 || gz < 0 || gx >= D || gz >= D) return 'out';
      const ox = gx - c, oz = gz - c, cn = [[ox - 0.5, oz - 0.5], [ox + 0.5, oz - 0.5], [ox + 0.5, oz + 0.5], [ox - 0.5, oz + 0.5]].map(([x, z]) => octN(x, z, R));
      if (cn.every((n) => n <= R + eps)) return 'in';
      const on = cn.filter((n) => Math.abs(n - R) < eps).length, inside = cn.filter((n) => n < R - eps).length;
      return on === 2 && inside === 1 ? 'cut' + cn.findIndex((n) => n < R - eps) : 'out';
    };
    for (let gz = 0; gz < D; gz++) for (let gx = 0; gx < D; gx++) kind.set(gx + ',' + gz, cls(gx, gz));
    const k = (gx, gz) => kind.get(gx + ',' + gz) || 'out';
    for (let gz = 0; gz < D; gz++) for (let gx = 0; gx < D; gx++) {
      const t = k(gx, gz);
      if (t.startsWith('cut')) out.push([gx - c, gz - c, +t[3]]);
      else if (t === 'in' && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => k(gx + dx, gz + dz) === 'out')) out.push([gx - c, gz - c, -1]);
    }
    return out;
  };
  CH11.drumRing = drumRing;
  // Centro de una cúpula o un tambor de D de ancho puesto con el borde de delante en (x, z), mirando hacia f. En las de
  // ancho par el centro cae entre cuatro bloques: el de delante es el de la izquierda del centro.
  CH11.center = (x, z, f, D, where) => {
    const [fx, fz] = DIR_XZ[f], [rx, rz] = DIR_XZ[(f + 1) % 4], c = (D - 1) / 2, e = c - Math.floor(c);
    if (where === 'half') return [x + rx * e - fx * e, z + rz * e - fz * e];
    if (where === 'quarter') return [x - rx * e - fx * e, z - rz * e - fz * e];
    return [x + fx * c + rx * e, z + fz * c + rz * e];
  };
  for (let D = 3; D <= 11; D++) {
    const ring = drumRing(D), R = D / 2;
    const icon = [];
    for (const [ox, oz, cut] of ring) {
      const x0 = (ox + R - 0.5) / D, z0 = (oz + R - 0.5) / D, w = 1 / D;
      icon.push({ b: [x0, 0, z0, x0 + w, 0.4, z0 + w], skip: -1 });
    }
    CH11.drums.push(cube('Tambor octogonal de ' + D + ' de ancho', 0, { shape: 'boxes', boxes: icon, opaque: false, cullSelf: false, sound: 'stone',
      kit: {
        size: D + ' × ' + D + ': el borde de delante va donde apuntas',
        needsMat: (mat) => CH11.byMat.get(mat) || null,
        cells: (x, y, z, f, M) => {
          const [cx, cz] = CH11.center(x, z, f, D);
          return ring.map(([ox, oz, cut]) => [cx + ox, y, cz + oz, cut < 0 ? M.mat : M.block + cut]);
        },
      } }));
    BLOCKS[CH11.drums[CH11.drums.length - 1]].tex = BLOCKS[CH11.mats[0].mat].tex.slice();
  }
  const tab = INVENTORY_TABS.find((x) => x.name === 'Arquitectura');
  if (tab) {
    tab.groups.push({ name: 'Chaflanes y tambores', items: [...CH11.drums, ...CH11.mats.flatMap((m) => [m.block, m.slab, m.wall])] });
    tab.items = tab.groups.flatMap((g) => g.items);
  }
}

// ---------- Cúpulas para pintar: cinco perfiles, de 3 a 11 de ancho ----------
// De enlucido blanco, para pintarlas por fuera y por dentro con lo que se quiera (también los revestimientos de tejado de
// Pinturas: pizarra, cobre, oro...). Perfiles: semiesférica, peraltada (más alta), rebajada (más plana), apuntada (gótica)
// y en cebolla (con la punta afilada). Medidas de 3 a 11, también pares (el centro cae entre cuatro bloques). De cada una:
// la cúpula entera, la media (ábsides) y el cuarto (esquinas, cabeceras), todas de un clic y con las mismas piezas.
// Linternas: la de un bloque y la grande de 2 x 2 (para las pares); bajan solas hasta tocar la cúpula.
const DOME_PROFILES = {
  semi: { name: 'semiesférica', H: (R) => R, f: (t) => Math.sqrt(Math.max(0, 1 - t * t)) },
  raised: { name: 'peraltada', H: (R) => Math.ceil(R * 1.25), f: (t) => Math.sqrt(Math.max(0, 1 - t * t)) },
  low: { name: 'rebajada', H: (R) => Math.max(1, Math.round(R * 1.2) / 2), f: (t) => Math.sqrt(Math.max(0, 1 - t * t)) },
  pointed: { name: 'apuntada', H: (R) => Math.ceil(R * 1.4), f: (t) => { const r = 1.5, top = Math.sqrt(r * r - (r - 1) ** 2); return Math.sqrt(Math.max(0, r * r - (t + r - 1) ** 2)) / top; } },
  onion: { name: 'en cebolla', H: (R) => Math.ceil(R * 1.75), f: (t) => (t >= 0.3 ? 0.62 * Math.sqrt(Math.max(0, 1 - ((t - 0.3) / 0.7) ** 2)) : 0.62 + 0.38 * (1 - t / 0.3) ** 2) },
};
const DOME12 = { sets: [], lanterns: [], sizes: [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15] };
{
  const shellBoxes = GH11.shellBoxes, MAT = BLOCKS.findIndex((d) => d && d.name === 'Enlucido blanco'), tex = BLOCKS[MAT].tex;
  const opts = (o) => Object.assign({ shape: 'boxes', opaque: false, cullSelf: false, sound: 'stone', dome: true }, o);
  // Una sola pieza para todas (la forma, aparte).
  DOME12.piece = cube('Pieza de cúpula para pintar', 0, opts({ boxes: FULL_PIECE, shapeFn: shapeCarrierFn, shapeCarrier: true, kitPiece: true, domeAt: true }));
  BLOCKS[DOME12.piece].tex = tex.slice();
  const kitOf = (name, icon, fam, where) => {
    const msg = { full: 'el borde de delante va donde apuntas', half: 'el centro del corte va donde apuntas', quarter: 'la esquina del centro va donde apuntas' }[where];
    const id = cube(name, 0, opts({ boxes: icon, kit: { size: fam.D + ' de ancho y ' + fam.H + ' de alto: ' + msg, cells: GH11.domeCells(fam, DOME12.piece, where) } }));
    BLOCKS[id].tex = tex.slice();
    return id;
  };
  for (const prof of Object.keys(DOME_PROFILES)) {
    const P = DOME_PROFILES[prof], set = { prof, name: P.name, full: [], half: [], quarter: [] };
    for (const D of DOME12.sizes) {
      const fam = GH11.domeFamily(D, P.H(D / 2), P.f, true), icon = fam.icon;
      const nm = 'úpula ' + set.name + ' de ' + D;
      const half = icon.filter((o) => o.b[5] > 0.5).map((o) => Object.assign({}, o, { b: [o.b[0], o.b[1], Math.max(0.5, o.b[2]), o.b[3], o.b[4], o.b[5]] }));
      const quarter = half.filter((o) => o.b[3] > 0.5).map((o) => Object.assign({}, o, { b: [Math.max(0.5, o.b[0]), o.b[1], o.b[2], o.b[3], o.b[4], o.b[5]] }));
      set.full.push(kitOf('C' + nm, icon, fam, 'full'));
      set.half.push(kitOf('Media c' + nm, half, fam, 'half'));
      set.quarter.push(kitOf('Cuarto de c' + nm, quarter, fam, 'quarter'));
    }
    DOME12.sets.push(set);
  }
  // Linternas blancas (se pueden poner en cualquier cúpula): bajan hasta tocar lo de debajo (SETTLE), así quedan bien
  // también sobre las que acaban a media altura de un bloque. La grande, de 2 x 2 x 2, para las cúpulas de ancho par.
  const B16 = (a) => ({ b: a.map((v) => v / 16), skip: -1 });
  DOME12.lanterns.push(cube('Linterna de cúpula blanca', 0, { shape: 'boxes', opaque: false, cullSelf: false, sound: 'stone', boxes: [
    B16([3, 0, 3, 13, 1, 13]), B16([3, 1, 3, 5, 7, 5]), B16([11, 1, 3, 13, 7, 5]), B16([3, 1, 11, 5, 7, 13]), B16([11, 1, 11, 13, 7, 13]),
    B16([3, 6, 5, 13, 7, 11]), B16([5, 6, 3, 11, 7, 13]), B16([2.5, 7, 2.5, 13.5, 8, 13.5]),
    B16([3.5, 8, 3.5, 12.5, 9.5, 12.5]), B16([5, 9.5, 5, 11, 11, 11]), B16([6.5, 11, 6.5, 9.5, 12.5, 9.5]), B16([7, 12.5, 7, 9, 14, 9]), B16([7.5, 14, 7.5, 8.5, 16, 8.5])] }));
  BLOCKS[DOME12.lanterns[0]].tex = tex.slice();
  {
    // En 32avos, centrada en la esquina entre los cuatro bloques; luego se reparte en sus 8 bloques.
    const big = [[6, 0, 6, 26, 2, 26], [6, 2, 6, 10, 13, 10], [22, 2, 6, 26, 13, 10], [6, 2, 22, 10, 13, 26], [22, 2, 22, 26, 13, 26],
      [6, 11, 10, 26, 13, 22], [10, 11, 6, 22, 13, 26], [5, 13, 5, 27, 15, 27], [7, 15, 7, 25, 18, 25], [10, 18, 10, 22, 21, 22], [13, 21, 13, 19, 24, 19],
      [14, 24, 14, 18, 27, 18], [15.5, 27, 15.5, 16.5, 32, 16.5]];
    const parts = [];
    for (let cy = 0; cy < 2; cy++) for (let cz = 0; cz < 2; cz++) for (let cx = 0; cx < 2; cx++) {
      const bs = [];
      for (const b of big) {
        const x0 = Math.max(b[0], cx * 16), x1 = Math.min(b[3], cx * 16 + 16), y0 = Math.max(b[1], cy * 16), y1 = Math.min(b[4], cy * 16 + 16), z0 = Math.max(b[2], cz * 16), z1 = Math.min(b[5], cz * 16 + 16);
        if (x1 > x0 && y1 > y0 && z1 > z0) bs.push(B16([x0 - cx * 16, y0 - cy * 16, z0 - cz * 16, x1 - cx * 16, y1 - cy * 16, z1 - cz * 16]));
      }
      parts.push({ cx, cy, cz, bs });
    }
    const ids = parts.map(() => newIds(1));
    parts.forEach((p, n) => { defBlock(ids[n], 'Pieza de linterna grande blanca', 0, { shape: 'boxes', boxes: p.bs, opaque: false, cullSelf: false, sound: 'stone', kitPiece: true }); BLOCKS[ids[n]].tex = tex.slice(); });
    const icon = big.map((b) => B16(b.map((v) => v / 2)));
    const kit = cube('Linterna grande de cúpula blanca (2 × 2)', 0, { shape: 'boxes', boxes: icon, opaque: false, cullSelf: false, sound: 'stone', kit: {
      size: '2 × 2 y 2 de alto: el centro, en la esquina de delante a la derecha de donde apuntas',
      cells: (x, y, z, f) => {
        const [fx, fz] = DIR_XZ[f], [rx, rz] = DIR_XZ[(f + 1) % 4];
        // Bloque donde se apunta y los de su derecha y de delante: la esquina común es el centro.
        const xs = [x, x + rx + fx], zs = [z, z + rz + fz], X0 = Math.min(...xs), Z0 = Math.min(...zs);
        return parts.map((p, n) => [X0 + p.cx, y + p.cy, Z0 + p.cz, ids[n]]);
      },
    } });
    BLOCKS[kit].tex = tex.slice();
    DOME12.lanterns.push(kit);
  }
  const tab = INVENTORY_TABS.find((x) => x.name === 'Arquitectura');
  if (tab) {
    for (const s of DOME12.sets) tab.groups.push({ name: 'Cúpula ' + s.name, items: [...s.full, ...s.half, ...s.quarter] });
    tab.groups.push({ name: 'Linternas de cúpula', items: DOME12.lanterns.slice() });
    tab.items = tab.groups.flatMap((g) => g.items);
  }
}

// ---------- Revestimientos de tejado (Pinturas) ----------
// Pizarra, pizarra azul imperial, escamas, tejas, bronce, oro, cobre, verdín y zinc como pintura: para las cúpulas para
// pintar, y también para cualquier tejado, pared o cúpula de piedra. Los quita la rasqueta.
V11.roofPaints = [];
{
  for (const r of ROOF8) {
    if (/^madera de|^paja$|^chapa$/.test(r.name)) continue;
    const tile = BLOCKS[r.mat].tex[0];
    V11.roofPaints.push(cube('Revestimiento de ' + r.name, tile, { paint: { tile, kind: 'wall', tiles: rotTiles(tile) }, place: () => null, sound: 'cloth' }));
  }
  V11.paints.wall.push(...V11.roofPaints);
  const t = INVENTORY_TABS.find((x) => x.name === 'Pinturas');
  if (t) {
    t.groups.push({ name: 'Tejados', items: V11.roofPaints.slice() });
    t.items = t.groups.flatMap((g) => g.items);
  }
}

// ---------- Puertas de ventana (a juego con los paneles de ventana) ----------
// Puertas acristaladas de madera, blanca, negra y de aluminio, con el mismo marco y la misma cuadrícula de cristal que la
// ventana y el panel de ventana de su color: puestas junto a una ventana, los largueros y travesaños siguen de una a otra.
// Abajo, zócalo del color del marco; tirador de latón. Como las demás: se abren, se apilan (el tramo de en medio, todo
// cristal) y se ponen en fila (una hoja ancha: sin tirador ni larguero entre tramos). En el menú, detrás de la de cristal.
DOOR11.windowDoors = [];
{
  const KNOB = [212, 172, 80];
  // Cuadrícula de la ventana (paintWindow, blocks-v7.js): marco de 2 píxeles y un larguero y un travesaño de 2 en medio.
  const paint = (frame, glass, part) => newTile((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const side = x <= 1 || x >= 14, mull = x === 7 || x === 8, rail = y === 7 || y === 8;
      const top = part === 'up' && y <= 1, bottom = part === 'low' && y >= 14;
      // Zócalo: la mitad de abajo de la hoja de abajo, con una moldura rehundida.
      if (part === 'low' && y >= 9) {
        const inset = y >= 11 && y <= 12 && x >= 3 && x <= 12 && x !== 7 && x !== 8;
        a.px(t, x, y, a.vary(a.sh(frame, inset ? 0.86 : y === 9 || bottom || side ? 1 : 0.95), 0.04));
        continue;
      }
      if (side || mull || rail || top || bottom) a.px(t, x, y, a.vary(frame, 0.05));
      else a.px(t, x, y, a.mix(glass, [255, 255, 255], (x - y === 3 || x - y === 4) ? 0.5 : 0), 110);
    }
    // Tirador (en la de abajo, arriba del todo, como las demás puertas).
    if (part === 'low') for (let y = 0; y < 4; y++) a.px(t, 12, y, y === 1 || y === 2 ? KNOB : a.sh(KNOB, 0.8));
  });
  // Puertas anchas: el tramo sin tirador ni el larguero del lado del tirador (lo tapa con el cristal de su izquierda).
  const WIDE = new Map();
  const wideOf = (src, low) => {
    const key = src * 2 + (low ? 1 : 0);
    if (!WIDE.has(key)) WIDE.set(key, newTile((a, t) => {
      a.copyTile(t, src);
      if (low) for (let y = 0; y < 4; y++) { const c = a.getPx(t, 11, y); a.px(t, 12, y, c, c[3]); }
      for (const x of [14, 15]) for (let y = 0; y < 16; y++) { const c = a.getPx(t, 10, y); a.px(t, x, y, c, c[3]); }
    }));
  };
  for (const [n, frame, glass] of [['de madera', [120, 85, 50], [180, 215, 235]], ['blanca', [235, 235, 235], [180, 215, 235]],
    ['negra', [35, 35, 38], [150, 180, 200]], ['de aluminio', [160, 165, 170], [170, 200, 220]]]) {
    const low = paint(frame, glass, 'low'), up = paint(frame, glass, 'up'), mid = paint(frame, glass, 'mid');
    const base = defineDoor('Puerta de ventana ' + n, low, up);
    addDoorMirror(base);
    const st = { bottom: Array(6).fill(low), middle: Array(6).fill(mid), top: Array(6).fill(up) };
    for (const b of [base, DOOR_MIRROR.get(base)]) for (let id = b; id < b + 16; id++) {
      const d = BLOCKS[id];
      Object.assign(d, { transparent: true, sound: 'glass', stackTex: st });
      // Tirador en el mismo sitio por las dos caras (como blocks-v10.js: cada cara se voltea si hace falta).
      const fd = d.door.facing, [ex, ez] = DIR_XZ[(fd + 2) % 4], [sx, sz] = DIR_XZ[d.door.mirror ? (fd + 1) % 4 : (fd + 3) % 4];
      const hx = ex + sx > 0 ? 1 : 0, hz = ez + sz > 0 ? 1 : 0;
      d.boxes = [Object.assign({}, d.boxes[0], { fu: (hz !== 1 ? 1 : 0) | (hz !== 0 ? 2 : 0) | (hx !== 0 ? 16 : 0) | (hx !== 1 ? 32 : 0) })];
      const isLow = !d.door.upper, [lx, lz] = DIR_XZ[d.door.mirror ? (fd + 3) % 4 : (fd + 1) % 4];
      for (const t of [...d.tex, ...(isLow ? st.bottom : st.top), ...st.middle]) wideOf(t, isLow);
      d.wide = { dx: lx, dz: lz, k: isLow ? 1 : 0, map: WIDE };
    }
    // Tres de alto: una mitad de arriba también se sostiene sobre otra igual que esté sobre su mitad de abajo.
    for (const b of [base, DOOR_MIRROR.get(base)]) for (let id = b + 8; id < b + 16; id++) {
      const d = BLOCKS[id], orig = d.canStay;
      d.canStay = (get, x, y, z, i) => orig(get, x, y, z, i) || (get(x, y - 1, z) === i && get(x, y - 2, z) === i - 8);
    }
    DOOR11.windowDoors.push(base);
  }
  const tab = INVENTORY_TABS.find((x) => x.name === 'Puertas y ventanas'), g = tab && tab.groups && tab.groups.find((x) => x.name === 'Puertas');
  if (g) {
    const glassDoor = BLOCKS.findIndex((d) => d && d.name === 'Puerta de cristal');
    const i = g.items.indexOf(glassDoor);
    g.items.splice(i >= 0 ? i + 1 : g.items.length, 0, ...DOOR11.windowDoors);
    tab.items = tab.groups.flatMap((x) => x.items);
  }
}

// ---------- Estilo andalusí: Alhambra, Mezquita de Córdoba, Generalife ----------
// Todo en una pestaña, Andalusí:
// - Arcos de un clic (formas aparte, SHAPES): herradura califal con dovelas rojas y blancas (3 y 5 de ancho), polilobulado,
//   nazarí de mocárabes (3 y 5), ajimez y tramo de arcada de la mezquita (herradura abajo y medio punto encima, entre
//   columnas: puestos en fila hacen la arcada). En yeso blanco y en piedra (sillería).
// - Columnas: nazarí (fuste fino con collarines y capitel cúbico), pareadas, y califales de mármol rosa, gris y azulado.
// - Pinturas: alicatados de lazo, zócalos con cenefa, yeserías (ataurique, sebka, lacería, yesería policromada), faja
//   epigráfica (trazos cúficos de imitación), techo de lazo; suelos (empedrado granadino, olambrillas, mármol de Macael,
//   kilim); motivos grandes (rueda de lazo, estrella de ocho, medallón de yesería, techo de lazo).
// - Celosías de madera y de yeso calada, y vidriera nazarí (bloque y panel).
// - Teja árabe con todas las piezas de tejado (y en el tejado automático).
// - Agua y jardín: acequia (se une sola con las de al lado; el agua corre por dentro), fuentes de taza gallonada,
//   seto de arrayán y alcorque de piedra (para naranjos y demás).
// - Muebles: lámpara de mezquita, faroles moriscos, almohadones, mesa baja de taracea y tinaja.
// - Cúpulas de mocárabes (entera y media, 5, 7 y 9) y cúpulas de baño con lucernarios estrellados.
const AND11 = { tab: [] };
{
  const T = (f) => newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = f(x, y, a); if (!c) a.px(t, x, y, [0, 0, 0], 0); else a.px(t, x, y, [c[0], c[1], c[2]], c[3] === undefined ? 255 : c[3]); } });
  const K = {
    green: [36, 110, 82], black: [32, 34, 36], white: [236, 232, 220], ochre: [196, 142, 52], blue: [44, 84, 150], honey: [214, 170, 92],
    plaster: [233, 223, 200], red: [150, 54, 40], cream: [248, 242, 228], wood: [120, 78, 44], darkWood: [74, 46, 28], terracotta: [178, 98, 62],
    bronze: [170, 118, 60], gold: [214, 176, 80],
  };
  const sh = (c, f) => c.map((v) => Math.max(0, Math.min(255, Math.round(v * f))));
  // --- Pintores (los de la demo, con el pintor del juego) ---
  const star8 = (fill, ground, small, lazo) => (x, y, a) => {
    const dx = Math.abs(x - 7.5), dy = Math.abs(y - 7.5), m = Math.max(dx, dy), b = dx + dy;
    if (m < 4.6 || b < 6.5) {
      if ((m >= 3.6 && m < 4.6 && b >= 5.5) || (b >= 5.5 && b < 6.5 && m >= 3.6)) return a.vary(lazo, 0.03);
      if (m < 1.6 && b < 2.2) return a.vary(small, 0.04);
      return a.vary(fill, 0.05);
    }
    const cx = Math.min(x + 0.5, 15.5 - x), cy = Math.min(y + 0.5, 15.5 - y), cb = cx + cy;
    if (cb < 2.6) return a.vary(small, 0.04);
    if (cb < 3.6) return a.vary(lazo, 0.03);
    return a.vary(ground, 0.05);
  };
  const wheel = (x, y, a) => {
    const dx = x - 7.5, dy = y - 7.5, r = Math.hypot(dx, dy), k = Math.cos(Math.atan2(dy, dx) * 8);
    if (Math.abs(r - (5.2 + k * 1.4)) < 0.7) return a.vary(K.white, 0.03);
    if (r < 5.2 + k * 1.4) return a.vary(k > 0 ? K.green : K.ochre, 0.05);
    return a.vary(r > 7.6 ? K.blue : K.black, 0.06);
  };
  const cintas = (x, y, a) => (x % 4 === 0 || y % 4 === 0 ? a.vary(K.white, 0.03) : a.vary((((x >> 2) + (y >> 2)) & 1) ? K.green : K.black, 0.05));
  const zocalo = (pat) => (x, y, a) => {
    if (y <= 1) return a.vary(y === 0 ? K.black : K.white, 0.03);
    if (y <= 3) return (x + (y === 2 ? 0 : 2)) % 4 < 2 ? a.vary(K.black, 0.04) : a.vary(K.ochre, 0.05);
    return pat(x, y, a);
  };
  const relief = (hf, base = K.plaster, low) => (x, y, a) => {
    const h = hf(x, y), d = h - hf(x - 1, y - 1);
    if (!h && low) return a.vary(sh(low, 0.95 + d * 0.05), 0.04);
    return a.vary(sh(base, (h ? 1.05 : 0.82) + d * 0.1), 0.025);
  };
  const ataH = (x, y) => { const u = x / 16 * Math.PI * 2, v = y / 16 * Math.PI * 2; return Math.sin(u) * Math.cos(v) + 0.5 * Math.sin(2 * u + v) > 0.35 || Math.abs(Math.sin(u + v * 0.5)) < 0.25 ? 1 : 0; };
  const sebkaH = (x, y) => { const p = ((x + y) % 8 + 8) % 8, q = ((x - y) % 8 + 8) % 8; return p < 2 || q < 2 ? 1 : 0; };
  const lazoH = (x, y) => { const p = ((x + 2 * y) % 8 + 8) % 8, q = ((2 * x - y) % 8 + 8) % 8; return p < 2 || q < 2 ? 1 : 0; };
  const kufic = (x, y, a) => {
    if (y <= 1 || y >= 14) return a.vary(y === 1 || y === 14 ? K.white : K.ochre, 0.03);
    const stroke = [1, 4, 5, 9, 12].includes(x) && y >= 4 && y <= 12;
    const top = ((x === 1 || x === 9) && y === 3) || (x >= 1 && x <= 5 && y === 12) || (x >= 9 && x <= 12 && y === 12);
    const knot = (x === 7 && (y === 6 || y === 7)) || (x === 14 && y >= 8 && y <= 12);
    return stroke || top || knot ? a.vary(K.white, 0.03) : a.vary(K.blue, 0.05);
  };
  const techoLazo = (x, y, a) => {
    const dx = Math.abs(x - 7.5), dy = Math.abs(y - 7.5), m = Math.max(dx, dy), b = dx + dy;
    const band = (m >= 4 && m < 5 && b >= 6) || (b >= 6 && b < 7 && m >= 4) || x === 0 || y === 0;
    if (band) return a.vary(sh(K.wood, 1.25), 0.05);
    if (m < 4.2 || b < 6.2) return a.vary(m < 1.5 ? K.gold : sh(K.darkWood, 1.1), 0.05);
    return a.vary(K.darkWood, 0.06);
  };
  const empedrado = (x, y, a) => {
    if ((x * 3 + y * 5) % 7 === 0) return a.vary([120, 112, 96], 0.1);
    const c = ((x + y) >> 2) & 1 ? [226, 222, 212] : [46, 46, 48];
    return a.vary(sh(c, (x + 2 * y) % 3 === 0 ? 0.9 : 1.03), 0.08);
  };
  const olambrilla = (x, y, a) => {
    const cx = Math.abs(x - 7.5), cy = Math.abs(y - 7.5);
    if (cx < 2 && cy < 2) return a.vary(cx + cy < 1.6 ? K.blue : K.white, 0.03);
    if (x % 8 === 7 || y % 8 === 7) return a.vary([150, 120, 100], 0.05);
    return a.vary(sh(K.terracotta, 0.94 + (((x >> 3) + (y >> 3)) & 1) * 0.06), 0.06);
  };
  const macael = (x, y, a) => { const v = Math.sin(x * 0.7 + y * 0.35 + Math.sin(y * 0.6) * 1.6); return a.vary(Math.abs(v) < 0.08 || (x + y * 3) % 23 === 0 ? [184, 186, 190] : [242, 242, 238], 0.02); };
  const kilim = (x, y, a) => {
    const d = Math.abs(x - 7.5) + Math.abs((y % 8) - 3.5);
    if (y % 8 === 7) return a.vary(K.black, 0.04);
    return a.vary(d < 2 ? K.white : d < 4 ? K.blue : d < 6 ? K.red : K.ochre, 0.05);
  };
  const tejaArabe = (x, y, a) => {
    const col = x % 8, row = y >> 3, ly = y % 8, curve = Math.abs(col - 3.5) / 3.5;
    return a.vary(sh(row % 2 ? [170, 84, 50] : [182, 96, 58], 1.08 - curve * 0.35 - (ly === 7 ? 0.25 : 0) + (ly === 0 ? 0.08 : 0)), 0.06);
  };
  const celMadera = (x, y, a) => { const p = ((x + y) % 8 + 8) % 8, q = ((x - y) % 8 + 8) % 8; return p < 2 || q < 2 || x === 0 || x === 15 || y === 0 || y === 15 ? a.vary(sh(K.wood, p < 2 ? 1.08 : 0.92), 0.06) : null; };
  const celYeso = (x, y, a) => {
    const dx = Math.abs(x - 7.5), dy = Math.abs(y - 7.5), m = Math.max(dx, dy), b = dx + dy;
    const corner = Math.min(x + 0.5, 15.5 - x) + Math.min(y + 0.5, 15.5 - y) < 2.4;
    return ((m < 3.6 || b < 5) && m >= 1.2) || corner ? null : a.vary(sh(K.plaster, m > 4.6 && m < 5.6 ? 0.9 : 1), 0.03);
  };
  const vidriera = (x, y, a) => {
    const dx = Math.abs(x - 7.5), dy = Math.abs(y - 7.5), m = Math.max(dx, dy), b = dx + dy;
    const lead = (m >= 3.6 && m < 4.4 && b >= 5.6) || (b >= 5.6 && b < 6.4 && m >= 3.6) || x === 0 || y === 0 || x === 15 || y === 15;
    if (lead) return [44, 44, 48, 255];
    const c = m < 4 || b < 6 ? (m < 1.5 ? [230, 190, 60] : [60, 110, 190]) : (((x >> 3) + (y >> 3)) & 1 ? [60, 150, 90] : [180, 50, 50]);
    return [...a.vary(c, 0.06), 200];
  };
  const muqarnas = (x, y, a) => {
    // Yeso claro con filetes dorados entre celdillas y solo una fila de azul (con tanto color se perdía la forma).
    const v = y % 8, cell = Math.floor(x / 4 + (Math.floor(y / 8) % 2) * 0.5) % 2, edge = v === 7 || x % 4 === 0;
    if (edge) return a.vary([214, 192, 140], 0.03);
    return a.vary(v === 0 && cell ? [80, 110, 176] : sh([244, 238, 222], 1 - v * 0.025), 0.03);
  };

  // --- Pinturas ---
  const paints = { wall: [], floor: [], big: [] };
  const paint = (name, f, kind = 'wall', sound = 'cloth') => {
    const tile = T(f);
    const id = cube(name, tile, { paint: { tile, kind, tiles: rotTiles(tile) }, place: () => null, sound: kind === 'floor' ? 'stone' : sound });
    (kind === 'floor' ? paints.floor : paints.wall).push(id);
    V11.paints[kind === 'floor' ? 'floor' : 'wall'].push(id);
    return id;
  };
  const big = (name, fn, kind = 'wall') => {
    const n = 3, grid = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) grid.push(newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, fn(a, c * 16 + x, r * 16 + y)); }));
    const icon = newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, fn(a, Math.floor((x + 0.5) * n), Math.floor((y + 0.5) * n))); });
    const id = cube(name, icon, { paint: { tile: icon, kind, big: n, grid }, place: () => null, sound: 'cloth' });
    paints.big.push(id);
    V11.paints.big.push(id);
    return id;
  };
  paint('Alicatado de lazo verde', star8(K.green, K.black, K.ochre, K.white));
  paint('Alicatado de lazo azul y melado', star8(K.blue, K.honey, K.black, K.white));
  paint('Alicatado de lazo negro y verde', star8(K.black, K.green, K.white, K.white));
  paint('Alicatado de ruedas de lazo', wheel);
  paint('Alicatado de cintas', cintas);
  paint('Zócalo de alicatado de lazo', zocalo(star8(K.green, K.black, K.ochre, K.white)));
  paint('Zócalo de alicatado de cintas', zocalo(cintas));
  paint('Ataurique', relief(ataH));
  paint('Sebka', relief(sebkaH));
  paint('Lacería en yeso', relief(lazoH, [228, 220, 204]));
  paint('Yesería policromada', relief(ataH, [236, 226, 204], [60, 90, 150]));
  paint('Faja epigráfica', kufic);
  paint('Techo de lazo de estrella', techoLazo);
  paint('Empedrado granadino', empedrado, 'floor');
  paint('Solería con olambrillas', olambrilla, 'floor');
  paint('Mármol de Macael', macael, 'floor');
  paint('Kilim', kilim, 'floor');
  // Motivos grandes (3 x 3), en 48 x 48 píxeles.
  big('Rueda de lazo de dieciséis', (a, X, Y) => {
    const dx = X - 23.5, dy = Y - 23.5, r = Math.hypot(dx, dy), k = Math.cos(Math.atan2(dy, dx) * 16), k8 = Math.cos(Math.atan2(dy, dx) * 8);
    if (Math.abs(r - (16 + k * 3)) < 1.2 || Math.abs(r - (8 + k8 * 2.5)) < 1.1) return a.vary(K.white, 0.03);
    if (r < 8 + k8 * 2.5) return a.vary(r < 3 ? K.ochre : K.green, 0.05);
    if (r < 16 + k * 3) return a.vary(k > 0 ? K.blue : K.black, 0.05);
    return a.vary(r > 22 ? K.ochre : K.green, 0.05);
  });
  big('Estrella de ocho con lacería', (a, X, Y) => {
    const dx = Math.abs(X - 23.5), dy = Math.abs(Y - 23.5), m = Math.max(dx, dy), b = dx + dy;
    const ring = (s) => (m >= s - 1.5 && m < s && b >= s * 1.41 - 1.5) || (b >= s * 1.41 - 2.1 && b < s * 1.41 && m >= s - 1.5);
    if (ring(18) || ring(11) || ring(5)) return a.vary(K.white, 0.03);
    if (m < 5 || b < 7) return a.vary(K.ochre, 0.05);
    if (m < 11 || b < 15.5) return a.vary(K.green, 0.05);
    if (m < 18 || b < 25.4) return a.vary(K.black, 0.05);
    return a.vary(K.blue, 0.05);
  });
  big('Medallón de yesería', (a, X, Y) => {
    const dx = X - 23.5, dy = Y - 23.5, r = Math.hypot(dx, dy);
    const h = r < 20 ? (Math.abs(r - 19) < 1 || Math.abs(r - 8) < 1 ? 1 : ataH(X, Y)) : sebkaH(X, Y);
    const hl = (() => { const dd = Math.hypot(dx - 1, dy - 1); return dd < 20 ? (Math.abs(dd - 19) < 1 || Math.abs(dd - 8) < 1 ? 1 : ataH(X - 1, Y - 1)) : sebkaH(X - 1, Y - 1); })();
    return a.vary(sh(r < 8 ? [226, 214, 186] : K.plaster, (h ? 1.05 : 0.82) + (h - hl) * 0.1), 0.025);
  });
  big('Techo de lazo de Comares', (a, X, Y) => {
    const dx = X - 23.5, dy = Y - 23.5, r = Math.hypot(dx, dy), ang = Math.atan2(dy, dx), k = Math.cos(ang * 8);
    if (Math.abs(r - (14 + k * 4)) < 1.2 || (Math.abs(Math.sin(ang * 8)) < 0.08 && r > 6)) return a.vary(sh(K.wood, 1.25), 0.05);
    if (r < 5) return a.vary(K.gold, 0.06);
    const sub = techoLazo(X & 15, Y & 15, a);
    return r < 14 + k * 4 ? sh(sub, 0.95) : sub;
  });

  // --- Arcos (formas aparte) ---
  // Cada arco es un dibujo de W x H bloques (16 píxeles por bloque; Y desde arriba): label(X, Y) -> 0 (hueco) o la parte:
  // w (muro: la textura de la pieza), r y c (dovelas roja y blanca), k (filete oscuro), y (ataurique), s (sebka), f (faja),
  // m (mocárabes), col y cap (columna y capitel: más estrechos de fondo). Se saca en cajas por filas de píxeles.
  const tRed = T((x, y, a) => a.vary(K.red, 0.05)), tCream = T((x, y, a) => a.vary(K.cream, 0.03)), tDark = T((x, y, a) => a.vary([120, 92, 70], 0.04));
  const tAta = T(relief(ataH)), tSebka = T(relief(sebkaH)), tFaja = T(kufic), tMuq = T(muqarnas);
  const tMarble = T(macael), tCap = T((x, y, a) => a.vary(sh([236, 232, 222], (x + y) % 3 ? 1 : 0.9), 0.03));
  const PART = { w: { z: [0, 16] }, r: { t: tRed, z: [0, 16] }, c: { t: tCream, z: [0, 16] }, k: { t: tDark, z: [0, 16] }, y: { t: tAta, z: [0, 16] },
    s: { t: tSebka, z: [0, 16] }, f: { t: tFaja, z: [0, 16] }, m: { t: tMuq, z: [2, 14] }, col: { t: tMarble, z: [6, 10] }, cap: { t: tCap, z: [4, 12] } };
  const archGeom = (W, H, label, i, j, o) => {
    const rows = [];
    for (let y = 0; y < 16; y++) {
      const Y = (H - 1 - j) * 16 + (15 - y), runs = [];   // (y: desde abajo en la celda; Y: desde arriba en el dibujo)
      let x = 0;
      while (x < 16) {
        const l = label(i * 16 + x, Y);
        if (!l) { x++; continue; }
        let x1 = x + 1;
        while (x1 < 16 && label(i * 16 + x1, Y) === l) x1++;
        runs.push([x, x1, l]);
        x = x1;
      }
      rows.push(runs);
    }
    // Juntar las filas iguales seguidas.
    const out = [], open = new Map();
    for (let y = 0; y <= 16; y++) {
      const runs = y < 16 ? rows[y] : [], keys = new Set(runs.map((r) => r.join()));
      for (const [k, b] of [...open]) if (!keys.has(k)) { out.push(b); open.delete(k); }
      for (const r of runs) { const k = r.join(); if (open.has(k)) open.get(k).y1 = y + 1; else open.set(k, { x0: r[0], x1: r[1], l: r[2], y0: y, y1: y + 1 }); }
    }
    return out.map(({ x0, x1, l, y0, y1 }) => {
      const P = PART[l], [z0, z1] = P.z;
      const b = o === 0 ? [x0 / 16, y0 / 16, z0 / 16, x1 / 16, y1 / 16, z1 / 16] : [z0 / 16, y0 / 16, x0 / 16, z1 / 16, y1 / 16, x1 / 16];
      return P.t !== undefined ? { b, skip: -1, t: P.t } : { b, skip: -1 };
    });
  };
  const archFamily = (W, H, label) => {
    const fam = {
      W, H, size: 2 * W * H,
      geom: (l) => { const o = Math.floor(l / (W * H)), c = l % (W * H); return archGeom(W, H, label, c % W, Math.floor(c / W), o); },
      rot: (l) => { const o = Math.floor(l / (W * H)), c = l % (W * H), i = c % W, j = Math.floor(c / W); return o === 0 ? W * H + j * W + i : j * W + (W - 1 - i); },
      at: () => null,
    };
    fam.id = SHAPES.add(fam);
    fam.cells = () => fam.list || (fam.list = Array.from({ length: W * H }, (_, c) => ({ i: c % W, j: Math.floor(c / W) })).filter((p) => (SHAPES.boxes(SHAPES.code(fam.id, p.j * W + p.i)) || []).length));
    // Icono: el dibujo entero reducido a un bloque (de frente), por filas de 1/16.
    const s = Math.max(W, H), icon = [];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16;) {
      const at = (xx) => { const X = Math.floor(((xx + 0.5) / 16) * s * 16 - (s - W) * 8), Y = Math.floor(((15 - y + 0.5) / 16) * s * 16 - (s - H) * 8); return X >= 0 && Y >= 0 && X < W * 16 && Y < H * 16 ? label(X, Y) : 0; };
      const l = at(x);
      if (!l) { x++; continue; }
      let x1 = x + 1;
      while (x1 < 16 && at(x1) === l) x1++;
      const P = PART[l];
      icon.push(Object.assign({ b: [x / 16, y / 16, 6 / 16, x1 / 16, (y + 1) / 16, 10 / 16], skip: -1 }, P.t !== undefined ? { t: P.t } : {}));
      x = x1;
    }
    fam.icon = icon;
    return fam;
  };
  // Dibujos. Herradura: el círculo baja de su centro un 42 % del radio; las jambas, más estrechas que el círculo.
  const dovela = (X, Y, cx, cy, r0, r1, n) => {
    const dx = X + 0.5 - cx, dy = Y + 0.5 - cy, r = Math.hypot(dx, dy);
    if (r < r0 || r >= r1) return 0;
    if (r >= r1 - 1) return 'k';
    const u = ((Math.atan2(-dy, dx) + Math.PI) / (2 * Math.PI)) * n;
    return Math.floor(u) % 2 ? 'r' : 'c';
  };
  const horseshoeArch = (W, H, cx, cy, r, jamb, ring, n, alfiz) => (X, Y) => {
    const dx = X + 0.5 - cx, dy = Y + 0.5 - cy, d = Math.hypot(dx, dy), low = r * 0.42;
    if ((dy <= low && d < r) || (dy > low && Math.abs(dx) < jamb)) return 0;
    if (dy <= low + 1) { const v = dovela(X, Y, cx, cy, r, r + ring, n); if (v) return v; }
    if (alfiz && ((X >= 3 && X < 5) || (X >= W * 16 - 5 && X < W * 16 - 3)) && Y >= 5 && Y < cy + low + ring) return 'k';
    if (alfiz && Y >= 5 && Y < 7 && X >= 3 && X < W * 16 - 3) return 'k';
    return 'w';
  };
  const lobedArch = (X, Y) => {
    const cx = 40, cy = 44, dx = X + 0.5 - cx, dy = Y + 0.5 - cy, d = Math.hypot(dx, dy);
    const lobe = Math.min(...[10, 50, 90, 130, 170].map((g) => { const t = g * Math.PI / 180; return Math.hypot(dx - Math.cos(t) * 17, dy + Math.sin(t) * 17) - 9; }));
    if ((dy <= 0 && (lobe < 0 || d < 15)) || (dy > 0 && Math.abs(dx) < 24)) return 0;
    if (dy <= 0 && lobe < 3) return 'c';
    if (dy <= 0 && lobe < 4) return 'k';
    if (((X >= 3 && X < 5) || (X >= 75 && X < 77)) && Y >= 5 && Y < 46) return 'k';
    if (Y >= 5 && Y < 7 && X >= 3 && X < 77) return 'k';
    if (Y >= 7 && Y < 46 && X >= 5 && X < 75) return 's';
    return 'w';
  };
  const nasridArch = (W, H, cx, cy, r) => (X, Y) => {
    const dx = X + 0.5 - cx, dy = Y + 0.5 - cy, d = Math.hypot(dx, dy);
    if ((dy <= 0 && d < r) || (dy > 0 && Math.abs(dx) < r)) {
      // Mocárabes: tres hileras de puntas que cuelgan del intradós.
      const ang = Math.atan2(-dy, dx);
      for (let k = 0; k < 3; k++) {
        const rr = r - 2 - k * 3, n = Math.max(4, Math.round(r / 2) - k * 2);
        if (dy <= 0 && d > rr && d < rr + 3) {
          const cell = ((ang / Math.PI) * n) % 1;
          if (Math.abs(cell - 0.5) < 0.5 - (rr + 3 - d) * 0.12) return 'm';
        }
      }
      return 0;
    }
    if (X < 3 || X >= W * 16 - 3 || Y < 3) return 'f';
    if (Y < cy + 4) return 'y';
    return 'w';
  };
  const ajimez = (X, Y) => {
    if (Y >= 14 && Y < 20 && X >= 20 && X < 28) return 'cap';
    if (Y >= 44 && X >= 20 && X < 28) return 'cap';
    if (Y >= 20 && Y < 44 && X >= 22 && X < 26) return 'col';
    for (const cx of [14, 34]) {
      const dx = X + 0.5 - cx, dy = Y + 0.5 - 14, d = Math.hypot(dx, dy);
      if (((dy <= 3.4 && d < 8) || (dy > 3.4 && Math.abs(dx) < 7)) && Y < 44) return 0;
      if (dy <= 4.4) { const v = dovela(X, Y, cx, 14, 8, 11, 12); if (v) return v; }
    }
    return 'w';
  };
  // Tramo de la arcada de la mezquita (3 x 5): media columna a cada lado (con la de al lado hace una entera), herradura
  // abajo y medio punto encima. Puestos en fila, forman la arcada.
  const mosqueBay = (X, Y) => {
    const edge = X < 3 || X >= 45;
    if (Y >= 46 && edge) return 'col';
    if (Y >= 40 && Y < 46 && (X < 6 || X >= 42)) return 'cap';
    if (Y >= 46) return 0;
    const lo = (() => { const dx = X + 0.5 - 24, dy = Y + 0.5 - 44, d = Math.hypot(dx, dy); if ((dy <= 7 && d < 17) || (dy > 7 && Math.abs(dx) < 15)) return 0; if (dy <= 8) return dovela(X, Y, 24, 44, 17, 22, 18) || null; return null; })();
    if (lo === 0) return 0;
    if (lo) return lo;
    const up = (() => { const dx = X + 0.5 - 24, dy = Y + 0.5 - 22, d = Math.hypot(dx, dy); if ((dy <= 0 && d < 14) || (dy > 0 && dy < 2 && Math.abs(dx) < 14)) return 0; if (dy <= 0) return dovela(X, Y, 24, 22, 14, 18, 14) || null; return null; })();
    if (up === 0) return 0;
    if (up) return up;
    return 'w';
  };
  const ARCHES = [
    ['Arco de herradura califal', '3 de ancho', 3, 4, horseshoeArch(3, 4, 24, 26, 16, 13, 6, 18, false)],
    ['Arco de herradura califal', '5 de ancho', 5, 6, horseshoeArch(5, 6, 40, 40, 26, 22, 9, 26, true)],
    ['Arco polilobulado', '5 de ancho', 5, 6, lobedArch],
    ['Arco nazarí de mocárabes', '3 de ancho', 3, 4, nasridArch(3, 4, 24, 22, 15)],
    ['Arco nazarí de mocárabes', '5 de ancho', 5, 6, nasridArch(5, 6, 40, 36, 26)],
    ['Ajimez', '', 3, 3, ajimez],
    ['Tramo de arcada califal', '', 3, 5, mosqueBay],
  ].map(([base, size, W, H, label]) => ({ base, size, fam: archFamily(W, H, label) }));
  AND11.arches = [];
  for (const [mat, matName] of [['Enlucido blanco', 'de yeso'], ['Sillería', 'de piedra']]) {
    const src = BLOCKS[BLOCKS.findIndex((d) => d && d.name === mat)];
    const piece = cube('Pieza de arco ' + matName, 0, { shape: 'boxes', boxes: FULL_PIECE, shapeFn: shapeCarrierFn, shapeCarrier: true, kitPiece: true, opaque: false, cullSelf: false, sound: 'stone' });
    BLOCKS[piece].tex = src.tex.slice();
    for (const { base, size, fam } of ARCHES) {
      const W = fam.W, H = fam.H;
      const id = cube(base + ' ' + matName + (size ? ' (' + size + ')' : ''), 0, {
        shape: 'boxes', boxes: fam.icon, opaque: false, cullSelf: false, sound: 'stone',
        kit: {
          size: W + ' de ancho y ' + H + ' de alto (deja el hueco libre): el pie izquierdo va donde apuntas',
          cells: (x, y, z, f) => {
            const [rx, rz] = DIR_XZ[(f + 1) % 4], o = rx !== 0 ? 0 : 1, neg = rx + rz < 0;
            return fam.cells().map((p) => { const ii = neg ? W - 1 - p.i : p.i; return [x + rx * p.i, y + p.j, z + rz * p.i, piece, SHAPES.code(fam.id, o * W * H + p.j * W + ii)]; })
              .filter((q) => (SHAPES.boxes(q[4]) || []).length);
          },
        } });
      BLOCKS[id].tex = src.tex.slice();
      AND11.arches.push(id);
    }
  }

  // --- Columnas ---
  AND11.columns = [];
  const B16 = (a, t) => (t === undefined ? box(a) : Object.assign(box(a), { t }));
  // El fuste empieza encima de la basa y acaba debajo del capitel cuando los lleva (si no, sus caras coincidirían).
  const colShapes = (shaft, collars, cap, base, baseTop, capBot) => [0, 1, 2, 3].map((m) => [...shaft.map((b) => B16([b[0], m & 1 ? 0 : baseTop, b[2], b[3], m & 2 ? 16 : capBot, b[5]])), ...collars, ...(m & 1 ? [] : base), ...(m & 2 ? [] : cap)]);
  const column = (name, tex, shapes, opts = {}) => {
    const n = Array.isArray(shapes[0][0]) ? shapes.length : 1, base = newIds(n);
    for (let s = 0; s < n; s++) {
      const sh4 = n > 1 ? shapes[s] : shapes;
      defBlock(base + s, name, tex, { shape: 'boxes', boxes: sh4[0], opaque: false, blocksLight: false, cullSelf: false, sound: 'stone', andColumn: true, item: base,
        shapeFn: (get, x, y, z) => sh4[(BLOCKS[get(x, y - 1, z)].andColumn ? 1 : 0) + (BLOCKS[get(x, y + 1, z)].andColumn ? 2 : 0)],
        ...(n > 1 ? { place: (c) => base + (Math.abs(c.look.x) > Math.abs(c.look.z) ? 1 : 0), rotate: (id) => base + ((id - base + 1) % 2) } : {}), ...opts });
    }
    AND11.columns.push(base);
    return base;
  };
  column('Columna nazarí', tMarble, colShapes([[7, 0, 7, 9, 16, 9]], [B16([6.5, 11, 6.5, 9.5, 11.5, 9.5], tCap), B16([6.5, 11.75, 6.5, 9.5, 12.25, 9.5], tCap)],
    [B16([5.5, 12.5, 5.5, 10.5, 15, 10.5], tCap), B16([5, 15, 5, 11, 16, 11], tCap)], [B16([6, 0, 6, 10, 1.5, 10], tCap)], 1.5, 12.5));
  const twin = (axis) => {
    const sw = (b) => (axis ? [b[2], b[1], b[0], b[5], b[4], b[3]] : b);
    return colShapes([sw([3.5, 0, 7, 5.5, 16, 9]), sw([10.5, 0, 7, 12.5, 16, 9])], [B16(sw([3, 11, 6.5, 6, 11.5, 9.5]), tCap), B16(sw([10, 11, 6.5, 13, 11.5, 9.5]), tCap)],
      [B16(sw([2.5, 12.5, 5.5, 13.5, 15, 10.5]), tCap), B16(sw([2, 15, 5, 14, 16, 11]), tCap)], [B16(sw([3, 0, 6, 6, 1.5, 10]), tCap), B16(sw([10, 0, 6, 13, 1.5, 10]), tCap)], 1.5, 12.5);
  };
  column('Columnas pareadas nazaríes', tMarble, [twin(false), twin(true)]);
  for (const [nm, c] of [['rosa', [200, 146, 146]], ['gris', [150, 150, 156]], ['azulado', [130, 150, 176]]]) {
    const t = T((x, y, a) => a.vary(sh(c, Math.abs(Math.sin(x * 0.8 + y * 0.3)) < 0.12 ? 1.18 : 1), 0.04));
    column('Columna califal de mármol ' + nm, t, colShapes([[6.5, 0, 6.5, 9.5, 16, 9.5]], [],
      [B16([5.5, 11, 5.5, 10.5, 13, 10.5], tCap), B16([4.5, 13, 4.5, 11.5, 15, 11.5], tCap), B16([4, 15, 4, 12, 16, 12], tCap)], [B16([5, 0, 5, 11, 2, 11], tCap)], 2, 11));
  }

  // --- Celosías y vidriera ---
  AND11.lattices = [];
  for (const [name, f, glass] of [['Celosía de madera', celMadera, false], ['Celosía de yeso calada', celYeso, false], ['Vidriera nazarí', vidriera, true]]) {
    const tile = T(f);
    const opts = glass ? { opaque: false, blocksLight: false, transparent: true, sound: 'glass' } : { opaque: false, blocksLight: false, sound: name.includes('madera') ? 'wood' : 'stone' };
    const b = cube(name, tile, opts);
    const p = newIds(1);
    defConnected(p, 'Panel de ' + name[0].toLowerCase() + name.slice(1), tile, 'pane', 'pane');
    Object.assign(BLOCKS[p], glass ? { transparent: true, sound: 'glass' } : { sound: opts.sound });
    AND11.lattices.push(b, p);
  }

  // --- Teja árabe (con todas las piezas de los tejados; también en el tejado automático) ---
  {
    const tile = T(tejaArabe);
    const mat = cube('Teja árabe', tile, { sound: 'stone' });
    const fam = family(mat, 'teja árabe', { stairName: 'Tejado de teja árabe', slabName: 'Alero de teja árabe' });
    const roof = (name, profile) => {
      const base = newIds(4);
      for (let s = 0; s < 4; s++) {
        defBlock(base + s, name, 0, { shape: 'boxes', boxes: roofShapeBoxes(profile, s, 'straight', -1), opaque: false, cullSelf: false, item: base, roof: profile, sound: 'stone',
          shapeFn: (get, x, y, z, id) => roofShapeAt(get, x, y, z, id), place: (c) => base + dirFromLook(c.look.x, c.look.z), rotate: (id) => base + ((id - base + 1) % 4) });
        BLOCKS[base + s].tex = BLOCKS[mat].tex.slice();
      }
      BLOCKS[base].itemBoxes = roofShapeBoxes(profile, 2, 'straight', -1);
      return base;
    };
    const ridge = newIds(2);
    for (let s = 0; s < 2; s++) {
      const boxes = Array.from({ length: 8 }, (_, k) => { const m = k / 16, y0 = k / 16, y1 = (k + 1) / 16; return { b: s === 0 ? [0, y0, m, 1, y1, 1 - m] : [m, y0, 0, 1 - m, y1, 1], skip: k ? 3 : -1 }; });
      defBlock(ridge + s, 'Cumbrera de teja árabe', 0, { shape: 'boxes', boxes, opaque: false, cullSelf: false, item: ridge, sound: 'stone', ridge: true,
        place: (c) => ridge + (Math.abs(c.look.x) > Math.abs(c.look.z) ? 0 : 1), rotate: (id) => ridge + ((id - ridge + 1) % 2) });
      BLOCKS[ridge + s].tex = BLOCKS[mat].tex.slice();
    }
    const narrow = [0, 1, 2].map((part) => {
      const id = newIds(1);
      const boxes = Array.from({ length: 8 }, (_, k) => { const L = part * 8 + k, r = Math.max(0.5, Math.round(8 * (1 - L / 24) * 2) / 2) / 16; return { b: [0.5 - r, k / 8, 0.5 - r, 0.5 + r, (k + 1) / 8, 0.5 + r], skip: k ? 3 : -1 }; });
      defBlock(id, 'Aguja estrecha de teja árabe (' + ['base', 'medio', 'punta'][part] + ')', 0, { shape: 'boxes', boxes, opaque: false, blocksLight: false, cullSelf: false, sound: 'stone', support: true });
      BLOCKS[id].tex = BLOCKS[mat].tex.slice();
      return id;
    });
    const r = { key: 'v11_tejaArabe', name: 'teja árabe', mat, slab: fam.slab, stairs: fam.stairs,
      steep: roof('Tejado liso de teja árabe', 'steep'), softLow: roof('Tejado suave de teja árabe (bajo)', 'softLow'), softHigh: roof('Tejado suave de teja árabe (alto)', 'softHigh'),
      ridge, spireLow: roof('Aguja empinada de teja árabe (baja)', 'spireLow'), spireHigh: roof('Aguja empinada de teja árabe (alta)', 'spireHigh'), narrow };
    ROOF8.push(r);
    AND11.roof = [mat, r.steep, r.softLow, r.softHigh, r.ridge, r.spireLow, r.spireHigh, ...narrow, fam.stairs, fam.slab];
  }

  // --- Agua y jardín ---
  AND11.garden = [];
  // Acequia: canal de piedra con el agua dentro (las piezas con forma se mojan: el agua corre por ellas). El canal sigue
  // hacia las acequias de al lado (recta, curva, en T, en cruz); sola o con una vecina, recta.
  for (const [nm, matName] of [['de piedra', 'Sillería'], ['de ladrillo', 'Ladrillos']]) {
    const src = BLOCKS[BLOCKS.findIndex((d) => d && d.name === matName)];
    const shapes = Array.from({ length: 16 }, (_, m) => {
      let mm = m;
      if (mm === 0) mm = 0b0101;                                  // sola: a lo largo de z
      else if ((mm & (mm - 1)) === 0) mm |= ((mm << 2) | (mm >> 2)) & 15;   // una vecina: sigue recta hacia el otro lado
      const bs = [box([0, 0, 0, 16, 10, 16]), box([0, 10, 0, 5, 16, 5]), box([11, 10, 0, 16, 16, 5]), box([0, 10, 11, 5, 16, 16]), box([11, 10, 11, 16, 16, 16])];
      // Lados: 0 (-z), 1 (+x), 2 (+z), 3 (-x): pared si no sigue por ahí.
      if (!(mm & 1)) bs.push(box([5, 10, 0, 11, 16, 5]));
      if (!(mm & 2)) bs.push(box([11, 10, 5, 16, 16, 11]));
      if (!(mm & 4)) bs.push(box([5, 10, 11, 11, 16, 16]));
      if (!(mm & 8)) bs.push(box([0, 10, 5, 5, 16, 11]));
      return bs;
    });
    const id = cube('Acequia ' + nm, 0, { shape: 'boxes', boxes: shapes[0b0101], opaque: false, cullSelf: false, sound: 'stone', acequia: true,
      shapeFn: (get, x, y, z) => { let m = 0; for (let d = 0; d < 4; d++) if (BLOCKS[get(x + DIR_XZ[d][0], y, z + DIR_XZ[d][1])].acequia) m |= 1 << d; return shapes[m]; } });
    BLOCKS[id].tex = src.tex.slice();
    AND11.garden.push(id);
  }
  // Fuentes de taza gallonada (con el agua quieta dentro y un chorrito).
  const tStone = T((x, y, a) => a.vary(sh([222, 214, 196], x % 4 === 0 ? 0.9 : 1), 0.03)), tWater = BLOCKS[B.WATER].tex[0];
  const gadroons = (y0, y1, r) => Array.from({ length: 8 }, (_, k) => { const t = (k / 8) * Math.PI * 2, cx = 8 + Math.cos(t) * r, cz = 8 + Math.sin(t) * r; return B16([cx - 1.6, y0, cz - 1.6, cx + 1.6, y1, cz + 1.6], tStone); });
  const water = (y, r) => Object.assign(B16([8 - r, y - 0.5, 8 - r, 8 + r, y, 8 + r], tWater), { anim: true });
  const fountain = (name, boxes) => { const id = cube(name, tStone, { shape: 'boxes', boxes, opaque: false, blocksLight: false, cullSelf: false, sound: 'stone', canStay: solidBelow }); AND11.garden.push(id); return id; };
  fountain('Fuente de taza gallonada baja', [B16([2, 0, 2, 14, 1.5, 14], tStone), ...gadroons(1.5, 5, 5.6), B16([3.5, 1.5, 3.5, 12.5, 4, 12.5], tStone), water(4.5, 4.5),
    B16([7, 3.5, 7, 9, 6, 9], tStone), Object.assign(B16([7.6, 6, 7.6, 8.4, 9, 8.4], tWater), { anim: true })]);
  fountain('Fuente de taza gallonada alta', [B16([5, 0, 5, 11, 2, 11], tStone), B16([6.5, 2, 6.5, 9.5, 8, 9.5], tStone), B16([5, 8, 5, 11, 9, 11], tStone), ...gadroons(9, 12, 5.4),
    B16([3, 9, 3, 13, 11, 13], tStone), water(11.5, 4.5), Object.assign(B16([7.6, 11.5, 7.6, 8.4, 16, 8.4], tWater), { anim: true })]);
  // Seto de arrayán (mirto): como los otros setos, con sus escaleras, seto bajo y seto fino.
  {
    const tile = newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const n = pixNoise(x, y, 77), m = pixNoise(x >> 1, y >> 1, 19); a.px(t, x, y, a.vary(a.sh([46, 98, 52], 0.72 + m * 0.3 + (n > 0.82 ? 0.2 : 0) - (n < 0.1 ? 0.25 : 0)), 0.06)); } });
    const mat = cube('Seto de arrayán', tile, { sound: 'grass' });
    const fam = family(mat, 'seto de arrayán', { stairName: 'Escaleras de seto de arrayán', slabName: 'Seto bajo de arrayán' });
    const wall = newIds(1);
    defConnected(wall, 'Seto fino de arrayán', tile, 'wall', 'hedge');
    BLOCKS[wall].sound = 'grass';
    V11.hedges.push(mat, fam.stairs, fam.slab, wall);
    AND11.garden.push(mat, fam.stairs, fam.slab, wall);
  }
  // Alcorque de piedra: un cerco a ras de suelo con tierra; se le planta lo mismo que a las macetas grandes (un naranjo,
  // un limonero, un granado...).
  {
    const tRim = T((x, y, a) => a.vary(y < 3 ? [206, 198, 182] : [176, 168, 150], 0.04));
    const tSoil = T((x, y, a) => (Math.min(x, y, 15 - x, 15 - y) < 2 ? a.vary([206, 198, 182], 0.04) : a.vary([92, 64, 42], 0.12)));
    const boxes = [box([0, 0, 0, 16, 2, 16]), box([0, 2, 0, 16, 4, 2]), box([0, 2, 14, 16, 4, 16]), box([0, 2, 2, 2, 4, 14]), box([14, 2, 2, 16, 4, 14])];
    const empty = newIds(1);
    defBlock(empty, 'Alcorque de piedra', 0, { shape: 'boxes', boxes, opaque: false, blocksLight: false, cullSelf: false, solid: true, interact: 'pot', pot: { plant: 0, empty }, sound: 'stone', canStay: solidBelow });
    BLOCKS[empty].tex = [tRim, tRim, tSoil, tRim, tRim, tRim];
    const potPlants = [];
    for (const d of BLOCKS) if (d && BLOCKS[d.id] === d && d.interact === 'pot' && d.pot && d.pot.plant && (d.pot.empty || DECOR2.pot) === DECOR2.pot && !potPlants.includes(d.pot.plant)) potPlants.push(d.pot.plant);
    const garden = [...V11.gardenPlants, ...V11.smallTrees, ...V11.bigFlowers];
    for (const plant of [...potPlants, ...garden]) {
      const id = newIds(1), bc = BLOCKS[plant].bigCross;
      defBlock(id, 'Alcorque con ' + BLOCKS[plant].name.toLowerCase(), 0, { shape: 'boxes', boxes, opaque: false, blocksLight: false, cullSelf: false, solid: true,
        item: empty, interact: 'pot', pot: { plant, empty }, sound: 'stone', canStay: solidBelow,
        innerCross: bc ? bc.tiles.map((tile, k) => ({ tile, y0: 0.2 + k * bc.h, h: bc.h, w: bc.w, still: true })) : potCrosses11(plant, 0.25, 1.3, false) });
      BLOCKS[id].tex = BLOCKS[empty].tex.slice();
      V11.potted.push(id);
    }
    potFor.map = null;
    AND11.garden.push(empty);
  }

  // --- Muebles ---
  AND11.furniture = [];
  const BR = K.bronze, GL = [230, 170, 70];
  AND11.furniture.push(defineModel('Lámpara de mezquita', [[7.5, 13, 7.5, 8.5, 16, 8.5, BR], [6, 12, 6, 10, 13, 10, BR], [3, 9, 3, 13, 10, 13, BR], [2, 6, 2, 14, 7, 14, BR],
    [3, 2, 3, 13, 3, 13, BR], [4, 0, 4, 12, 2, 12, BR], [3, 7, 3, 4, 9, 4, BR], [12, 7, 3, 13, 9, 4, BR], [3, 7, 12, 4, 9, 13, BR], [12, 7, 12, 13, 9, 13, BR],
    [4, 3, 4, 5.5, 6, 5.5, GL], [10.5, 3, 4, 12, 6, 5.5, GL], [4, 3, 10.5, 5.5, 6, 12, GL], [10.5, 3, 10.5, 12, 6, 12, GL], [7, 3, 7, 9, 6, 9, GL]],
  { round: true, hang: true, light: 14, lightColor: LIGHT_TINT.calida, sound: 'metal' }));
  for (const [nm, cols] of [['de colores', [[60, 110, 190], [180, 50, 50], [60, 150, 90], [230, 190, 60]]], ['azul', [[50, 90, 170], [70, 120, 200], [50, 90, 170], [70, 120, 200]]], ['rojo', [[170, 40, 40], [200, 70, 50], [170, 40, 40], [200, 70, 50]]]]) {
    const parts = (y0) => [[5, y0, 5, 11, y0 + 1, 11, BR], [5, y0 + 1, 5, 6, y0 + 7, 6, BR], [10, y0 + 1, 5, 11, y0 + 7, 6, BR], [5, y0 + 1, 10, 6, y0 + 7, 11, BR], [10, y0 + 1, 10, 11, y0 + 7, 11, BR],
      [6, y0 + 1, 5.2, 10, y0 + 7, 5.8, cols[0]], [10.2, y0 + 1, 6, 10.8, y0 + 7, 10, cols[1]], [6, y0 + 1, 10.2, 10, y0 + 7, 10.8, cols[2]], [5.2, y0 + 1, 6, 5.8, y0 + 7, 10, cols[3]],
      [5.5, y0 + 7, 5.5, 10.5, y0 + 8, 10.5, BR], [6.5, y0 + 8, 6.5, 9.5, y0 + 9.5, 9.5, BR], [7.5, y0 + 9.5, 7.5, 8.5, y0 + 11, 8.5, BR]];
    AND11.furniture.push(defineModel('Farol morisco ' + nm + ' colgante', [[7.5, 14, 7.5, 8.5, 16, 8.5, BR], ...parts(3)], { round: true, hang: true, light: 13, lightColor: LIGHT_TINT.calida, sound: 'metal' }));
    AND11.furniture.push(defineModel('Farol morisco ' + nm, parts(0), { round: true, light: 13, lightColor: LIGHT_TINT.calida, sound: 'metal', canStay: solidBelow }));
  }
  for (const [nm, c] of [['rojo', [168, 44, 40]], ['azul', [44, 76, 150]], ['verde', [40, 112, 76]], ['ocre', [196, 140, 52]]]) {
    AND11.furniture.push(defineModel('Almohadón ' + nm, [[2, 0, 2, 14, 4, 14, c], [3, 4, 3, 13, 5, 13, c], [1.5, 0, 1.5, 2.5, 1, 2.5, K.gold], [13.5, 0, 1.5, 14.5, 1, 2.5, K.gold], [1.5, 0, 13.5, 2.5, 1, 14.5, K.gold], [13.5, 0, 13.5, 14.5, 1, 14.5, K.gold]],
      { round: true, sound: 'cloth', canStay: solidBelow }));
  }
  {
    const tTar = T((x, y, a) => { const dx = Math.abs(x - 7.5), dy = Math.abs(y - 7.5), m = Math.max(dx, dy), b = dx + dy; return a.vary((m >= 4 && m < 5 && b >= 6) || (b >= 6 && b < 7 && m >= 4) ? [236, 226, 196] : m < 2 ? [236, 226, 196] : K.darkWood, 0.05); });
    const tW = T((x, y, a) => a.vary(K.darkWood, 0.06));
    const id = cube('Mesa baja de taracea', tW, { shape: 'boxes', opaque: false, blocksLight: false, cullSelf: false, sound: 'wood', canStay: solidBelow,
      boxes: [B16([1, 5, 1, 15, 7, 15], tTar), B16([2, 0, 2, 4, 5, 4], tW), B16([12, 0, 2, 14, 5, 4], tW), B16([2, 0, 12, 4, 5, 14], tW), B16([12, 0, 12, 14, 5, 14], tW), B16([3, 3, 3, 13, 4, 13], tW)] });
    BLOCKS[id].tex = [tW, tW, tTar, tW, tW, tW];
    AND11.furniture.push(id);
  }
  AND11.furniture.push(defineModel('Tinaja', [[6, 0, 6, 10, 1, 10, K.terracotta], [4, 1, 4, 12, 3, 12, K.terracotta], [3, 3, 3, 13, 9, 13, K.terracotta], [4, 9, 4, 12, 11, 12, K.terracotta],
    [5.5, 11, 5.5, 10.5, 13, 10.5, K.terracotta], [5, 13, 5, 11, 14, 11, sh(K.terracotta, 0.85)], [2.9, 6, 2.9, 13.1, 6.5, 13.1, sh(K.terracotta, 0.8)]], { round: true, sound: 'stone', canStay: solidBelow }));

  // --- Cúpulas de mocárabes y de baño con lucernarios ---
  // Mocárabes: una cúpula semiesférica cuyo intradós cuelga en hileras de puntas (cinco hileras de celdillas, cada una con
  // más celdillas que la de arriba, desfasadas); por dentro, yeso con toques de azul y rojo. Entera y media (para portadas).
  // Baño: cúpula semiesférica con lucernarios en forma de estrella de ocho (agujeros por los que se ve el cielo).
  const semi = (t) => Math.sqrt(Math.max(0, 1 - t * t));
  const muqDh = (D) => { const Rd = D / 2, H = Rd; return (x, z) => {
    const N = octN(x, z, Rd); if (N > Rd) return null;
    const t = N / Rd, base = H * semi(t);
    if (t < 0.12 || t > 0.97) return base;
    const k = Math.floor(t * 5), u = t * 5 - k, n = 8 * (k + 1), v = ((Math.atan2(z, x) / (2 * Math.PI)) * n + (k % 2) * 0.5 + 1000) % 1;
    return base + 0.42 * (0.5 - Math.abs(v - 0.5)) * Math.sin(Math.PI * u) - 0.22 * u;
  }; };
  const starHole = (D) => { const Rd = D / 2; return (x, z) => {
    const N = octN(x, z, Rd), t = N / Rd;
    for (const [tr, n] of [[0.38, 6], [0.72, 10]]) {
      const ang = Math.atan2(z, x), k = Math.round((ang / (2 * Math.PI)) * n), ca = (k / n) * 2 * Math.PI;
      const sx = x - Math.cos(ca) * tr * Rd, sz = z - Math.sin(ca) * tr * Rd, m = Math.max(Math.abs(sx), Math.abs(sz)), b = Math.abs(sx) + Math.abs(sz);
      if (m < 0.22 || b < 0.31) return true;
    }
    return t < 0.08;
  }; };
  const mPiece = cube('Pieza de cúpula de mocárabes', 0, { shape: 'boxes', boxes: FULL_PIECE, shapeFn: shapeCarrierFn, shapeCarrier: true, kitPiece: true, opaque: false, cullSelf: false, sound: 'stone', dome: true });
  BLOCKS[mPiece].tex = Array(6).fill(tMuq);
  const tBath = BLOCKS[BLOCKS.findIndex((d) => d && d.name === 'Enlucido blanco')].tex;
  const bPiece = cube('Pieza de cúpula de baño', 0, { shape: 'boxes', boxes: FULL_PIECE, shapeFn: shapeCarrierFn, shapeCarrier: true, kitPiece: true, opaque: false, cullSelf: false, sound: 'stone', dome: true, domeAt: true });
  BLOCKS[bPiece].tex = tBath.slice();
  AND11.domes = [];
  for (const D of [5, 7, 9]) {
    const fm = GH11.heightFamily(D, D / 2, muqDh(D), true);
    for (const [where, pre] of [['full', 'Cúpula'], ['half', 'Media cúpula']]) {
      const icon = where === 'full' ? fm.icon : fm.icon.filter((o) => o.b[5] > 0.5).map((o) => Object.assign({}, o, { b: [o.b[0], o.b[1], Math.max(0.5, o.b[2]), o.b[3], o.b[4], o.b[5]] }));
      const id = cube(pre + ' de mocárabes (' + D + ' de ancho)', 0, { shape: 'boxes', boxes: icon, opaque: false, cullSelf: false, sound: 'stone', dome: true,
        kit: { size: D + ' de ancho y ' + fm.H + ' de alto: ' + (where === 'full' ? 'el borde de delante' : 'el centro del corte') + ' va donde apuntas', cells: GH11.domeCells(fm, mPiece, where) } });
      BLOCKS[id].tex = Array(6).fill(tMuq);
      AND11.domes.push(id);
    }
  }
  for (const D of [5, 7, 9]) {
    const Rd = D / 2, fb = GH11.heightFamily(D, Rd, (x, z) => { const N = octN(x, z, Rd); return N > Rd ? null : Rd * semi(N / Rd); }, true, starHole(D));
    const id = cube('Cúpula de baño con lucernarios (' + D + ' de ancho)', 0, { shape: 'boxes', boxes: fb.icon, opaque: false, cullSelf: false, sound: 'stone', dome: true,
      kit: { size: D + ' de ancho y ' + fb.H + ' de alto: el borde de delante va donde apuntas', cells: GH11.domeCells(fb, bPiece, 'full') } });
    BLOCKS[id].tex = tBath.slice();
    AND11.domes.push(id);
  }

  // --- Menú: cada cosa en la pestaña y el grupo de lo suyo (al final de cada grupo) ---
  const add = (tabName, groupName, ids, before) => {
    const t = INVENTORY_TABS.find((x) => x.name === tabName);
    if (!t || !ids.length) return;
    let g = t.groups.find((x) => x.name === groupName);
    if (!g) {
      g = { name: groupName, items: [] };
      const i = before ? t.groups.findIndex((x) => x.name === before) : -1;
      t.groups.splice(i >= 0 ? i : t.groups.length, 0, g);
    }
    g.items.push(...ids);
    t.items = t.groups.flatMap((x) => x.items);
  };
  const named = (list, re) => list.filter((id) => re.test(BLOCKS[id].name));
  add('Arquitectura', 'Arcos y bóvedas', AND11.arches);
  add('Arquitectura', 'Columnas', AND11.columns);
  add('Arquitectura', 'Cúpulas', AND11.domes);
  add('Pinturas', 'Revestimientos', named(paints.wall, /^(?!Techo)/));
  add('Pinturas', 'Techos', named(paints.wall, /^Techo/));
  add('Pinturas', 'Suelos', paints.floor);
  add('Pinturas', 'Motivos grandes', paints.big);
  add('Puertas y ventanas', 'Ventanas y contraventanas', AND11.lattices);
  add('Tejados', 'Teja árabe', AND11.roof, 'Chimeneas');
  add('Naturaleza', 'Agua y líquidos', named(AND11.garden, /^Acequia/));
  add('Naturaleza', 'Setos y topiaria', named(AND11.garden, /arrayán/));
  add('Naturaleza', 'Plantas de maceta', named(AND11.garden, /^Alcorque/));
  add('Ciudad', 'Mobiliario de parque', named(AND11.garden, /^Fuente/));
  add('Luces', 'Lámparas y faroles', named(AND11.furniture, /^(Lámpara|Farol)/));
  add('Muebles', 'Sillas y bancos', named(AND11.furniture, /^Almohadón/));
  add('Muebles', 'Mesas', named(AND11.furniture, /^Mesa/));
  add('Muebles', 'Más del interior', named(AND11.furniture, /^Tinaja/));
}

// ---------- Cosas de pared en columnas, muros y vallas ----------
// Las cosas que se cuelgan de la pared (carteles, placas, apliques, rejas, botones, palancas, escaleras de mano...) se
// dibujaban siempre pegadas al borde del bloque y pedían una pared entera detrás. Ahora, como las antorchas (blocks.js):
// también se cuelgan de un muro, una valla, unos barrotes o una columna, y se acercan hasta tocar su superficie.
// No se toca cada familia: se averigua cuáles son de pared probando su canStay con un solo bloque de piedra al lado.
// WALL_SIDE: bloque -> lado (índice de DIR_XZ) donde está su pared.
const WALL_SIDE = new Map(), WIDE_WALL_THINGS = new Set();
{
  const STONE = B.STONE;
  const only = (dx, dy, dz) => (x, y, z) => (x === dx && y === dy && z === dz ? STONE : B.AIR);
  const edgeTouch = (bs, d) => {
    const [dx, dz] = DIR_XZ[d];
    let best = -1;
    for (const { b } of bs) {
      for (const v of b) if (v < -0.001 || v > 1.001) return false;           // las que ocupan más de un bloque, no
      best = Math.max(best, dx > 0 ? b[3] : dx < 0 ? 1 - b[0] : dz > 0 ? b[5] : 1 - b[2]);
    }
    return best > 1 - 0.5 / 16;                                                 // tiene que tocar ese borde
  };
  const cache = new Map();
  for (let id = 1; id < BLOCKS.length; id++) {
    const def = BLOCKS[id];
    if (!def || def.id !== id || !def.canStay || def.shapeFn || def.shape !== 'boxes' || !def.boxes || !def.boxes.length) continue;
    // Fuera: puertas, piezas grandes y las banderas que ondean (su vaivén cuenta desde una posición fija en el bloque).
    if (def.door || def.trapdoor || def.gate || def.big || def.ghost || def.bigPainting || def.painting2 || def.siege || def.wave) continue;
    let side = -1, n = 0;
    try {
      if (def.canStay(() => B.AIR, 0, 0, 0, id) || def.canStay(only(0, -1, 0), 0, 0, 0, id) || def.canStay(only(0, 1, 0), 0, 0, 0, id)) continue;
      for (let d = 0; d < 4; d++) if (def.canStay(only(DIR_XZ[d][0], 0, DIR_XZ[d][1]), 0, 0, 0, id)) { side = d; n++; }
    } catch (e) { continue; }
    if (n !== 1 || !edgeTouch(def.boxes, side)) continue;
    WALL_SIDE.set(id, side);
    const orig = def.canStay, boxes = def.boxes;
    let y0 = 16, y1 = 0;
    for (const { b } of boxes) { y0 = Math.min(y0, b[1] * 16); y1 = Math.max(y1, b[4] * 16); }
    const [dx, dz] = DIR_XZ[side];
    // ¿Es ancha (un cuadro, una reja, un estante...)? Esas no van en columnas, postes ni vallas: las tocarían solo por
    // el centro y sobresaldrían por los lados. Sí en paredes, muros, barrotes y verjas.
    let lo = 1, hi = 0;
    for (const { b } of boxes) { lo = Math.min(lo, dx ? b[2] : b[0]); hi = Math.max(hi, dx ? b[5] : b[3]); }
    const wide = hi - lo > 10 / 16;
    if (wide) WIDE_WALL_THINGS.add(id);
    // Se sostiene donde antes, o en un muro, una valla... o una columna, si con piedra en su lugar también se sostendría.
    def.canStay = (get, x, y, z, i) => {
      if (wide) {
        const n = BLOCKS[get(x + dx, y, z + dz)];
        if (n.connect === 'fence' || POST_NAMES.test(n.name || '')) return false;
      }
      if (orig(get, x, y, z, i)) return true;
      const nx = x + dx, nz = z + dz;
      if (!wallLikeAt(get, nx, y, nz) && postInset(get(nx, y, nz), side) === null) return false;
      return orig((a, b, c) => (a === nx && b === y && c === nz ? STONE : get(a, b, c)), x, y, z, i);
    };
    def.shapeFn = (get, x, y, z) => {
      const e = faceGap(get, x + dx, y, z + dz, side, y0, y1);
      if (!e) return boxes;
      const k = id * 64 + e * 4;
      let bs = cache.get(k);
      if (!bs) {
        const sh = [dx * e / 16, 0, dz * e / 16];
        bs = boxes.map((bx) => {
          const o = bx.o || [0, 0, 0];
          return Object.assign({}, bx, { b: bx.b.map((v, i) => v + sh[i % 3]), o: o.map((v, i) => v + sh[i]) });
        });
        cache.set(k, bs);
      }
      return bs;
    };
  }
}

// ¿Está la caja b (de un vecino de arriba o de abajo) encima o debajo de alguna de las cajas "mine" (vistas desde arriba,
// en x y en z)? Lo que cuelga y lo que se apoya miran solo lo que tienen justo encima o debajo de su propia base: antes se
// miraba solo el centro del bloque, y una mesa encima de una silla bajaba hasta el asiento, metiéndose en el respaldo.
const overXZ = (b, mine) => mine.some(({ b: m }) => b[3] > m[0] + 1e-6 && b[0] < m[3] - 1e-6 && b[5] > m[2] + 1e-6 && b[2] < m[5] - 1e-6);

// ---------- Cosas que cuelgan, bajo vigas, vallas y muros ----------
// El farol colgante, las lámparas de techo, la jaula colgante... se sostienen bajo cualquier bloque sólido, pero se
// dibujaban siempre contra el techo del bloque: bajo una viga (que empieza 4/16 más arriba) o una losa de arriba se
// quedaban flotando. Ahora suben hasta tocar lo que tienen encima. Se encuentran como las de pared: probando su
// canStay con un solo bloque de piedra encima.
const HANGING = new Set();
{
  const STONE = B.STONE;
  const only = (dx, dy, dz) => (x, y, z) => (x === dx && y === dy && z === dz ? STONE : B.AIR);
  // Hueco (en dieciseisavos, de 0 a 15) entre el techo de mi bloque y la parte de abajo de lo que hay encima, mirando el
  // centro (de 6 a 10 en x y en z). 0 si es un bloque entero o no hay nada en el centro.
  // mine: las cajas de lo que cuelga; solo cuenta lo que está justo encima de ellas.
  const gapAbove = (get, x, y, z, mine) => {
    const id = get(x, y, z), n = BLOCKS[id];
    if (!n || n.shape !== 'boxes') return 0;
    const bs = n.shapeFn ? n.shapeFn(get, x, y, z, id, false) : n.boxes;
    let low = null;
    for (const { b } of bs || []) {
      if (!overXZ(b, mine)) continue;
      low = low === null ? b[1] : Math.min(low, b[1]);
    }
    return low === null ? 0 : Math.max(0, Math.min(15, Math.round(low * 16 * 4) / 4));
  };
  const cache = new Map();
  for (let id = 1; id < BLOCKS.length; id++) {
    const def = BLOCKS[id];
    if (!def || def.id !== id || !def.canStay || def.shapeFn || def.shape !== 'boxes' || !def.boxes || !def.boxes.length) continue;
    if (def.door || def.trapdoor || def.gate || def.big || def.ghost || def.siege || def.wave) continue;
    if (def.censer) continue; // el incensario y su cuerda se dibujan aparte desde la polea (ambient.js): no se puede mover
    try {
      if (def.canStay(() => B.AIR, 0, 0, 0, id) || def.canStay(only(0, -1, 0), 0, 0, 0, id) || !def.canStay(only(0, 1, 0), 0, 0, 0, id)) continue;
      if (DIR_XZ.some(([dx, dz]) => def.canStay(only(dx, 0, dz), 0, 0, 0, id))) continue;
    } catch (e) { continue; }
    const boxes = def.boxes;
    let top = 0, out = false;
    for (const { b } of boxes) { top = Math.max(top, b[4]); for (const v of b) if (v < -0.001 || v > 1.001) out = true; }
    if (out || top < 1 - 1.5 / 16) continue;                                   // tiene que llegar al techo
    HANGING.add(id);
    def.shapeFn = (get, x, y, z) => {
      const e = gapAbove(get, x, y + 1, z, boxes);
      if (!e) return boxes;
      const k = id * 64 + e * 4;
      let bs = cache.get(k);
      if (!bs) {
        const sh = e / 16;
        bs = boxes.map((bx) => { const o = bx.o || [0, 0, 0]; return Object.assign({}, bx, { b: bx.b.map((v, i) => (i % 3 === 1 ? v + sh : v)), o: [o[0], o[1] + sh, o[2]] }); });
        cache.set(k, bs);
      }
      return bs;
    };
  }
}

// ---------- Lo que se apoya en el suelo, sobre losas y cosas bajas ----------
// Una valla, un mueble, un farol... encima de una losa de abajo (o de una mesa, un cofre, una alfombra) se dibujaba
// en el bloque de encima, a la altura de siempre, flotando sobre la losa. Ahora baja hasta tocar lo que tiene debajo
// (como lo que cuelga sube hasta lo que tiene encima: HANGING). Si se apilan, bajan todas. Se quedan como están las
// piezas de construcción, que tienen que cuadrar con los bloques enteros de alrededor (losas, escaleras, rampas,
// tejados, columnas, puertas de casa, chimeneas...) y lo que va en paredes y techos.
const SETTLE = new Set();
{
  // Hueco (en dieciseisavos, de 0 a 15) entre el suelo de este bloque y lo de arriba de lo que tiene debajo, mirando el
  // centro (de 4 a 12 en x y en z). 0 si debajo hay un bloque entero, algo que no es sólido, algo que cuelga o nada en el centro.
  // mine: las cajas de lo que se apoya; solo cuenta lo que está justo debajo de ellas (baja hasta el primer punto
  // donde tocaría algo).
  const gapBelow = (get, x, y, z, mine) => {
    const id = get(x, y - 1, z), n = BLOCKS[id];
    // Lo que cuelga (un farol colgado...) no sostiene nada; y como sube hasta lo de encima, se buscarían el uno al otro.
    if (!n || !n.solid || n.shape !== 'boxes' || HANGING.has(id)) return 0;
    const bs = n.shapeFn ? n.shapeFn(get, x, y - 1, z, id, false) : n.boxes;
    let top = null;
    for (const { b } of bs || []) {
      if (!overXZ(b, mine)) continue;
      top = top === null ? b[4] : Math.max(top, b[4]);
    }
    if (top === null) return 0;
    const g = Math.round((1 - top) * 16 * 4) / 4;
    return g > 0 && g <= 15 ? g : 0;
  };
  // Lo que baja una barandilla recta (para que solo se una con las de su misma altura): lo que tiene debajo, en todo el bloque.
  PARK11.dropAt = (get, x, y, z) => (SETTLE.has(get(x, y, z)) ? gapBelow(get, x, y, z, [{ b: [0, 0, 0, 1, 1, 1] }]) : 0);
  SPEAR10.dropAt = (get, x, y, z) => (BLOCKS[get(x, y, z)].railKind === 'flat' ? gapBelow(get, x, y, z, [{ b: [0, 0, 0, 1, 1, 1] }]) : 0);
  const shifted = new WeakMap();
  const lower = (bs, g) => {
    let m = shifted.get(bs);
    if (!m) shifted.set(bs, (m = new Map()));
    let out = m.get(g);
    if (!out) {
      const sh = g / 16;
      // Lo que baja por debajo del bloque lleva la textura corrida lo mismo (si no, se leería la casilla vecina del atlas).
      out = bs.map((bx) => { const o = bx.o || [0, 0, 0]; return Object.assign({}, bx, { b: bx.b.map((v, i) => (i % 3 === 1 ? v - sh : v)), o: [o[0], o[1] - sh, o[2]] }); });
      m.set(g, out);
    }
    return out;
  };
  const SKIP = ['slab', 'vslab', 'stair', 'roof', 'ridge', 'support', 'door', 'trapdoor', 'portcullis', 'big', 'ghost', 'siege', 'curtain',
    'chimney', 'greenhouse', 'dome', 'chamferSides', 'acequia', 'andColumn', 'elevator', 'wave', 'liquid', 'panel', 'bigPainting', 'painting2', 'plant', 'mirror', 'stairRail', 'chainLike', 'stairSpear', 'stairRailing'];
  for (let id = 1; id < BLOCKS.length; id++) {
    const def = BLOCKS[id];
    if (!def || def.id !== id || def.shape !== 'boxes' || !def.boxes || !def.boxes.length) continue;
    if (SKIP.some((k) => def[k]) || WALL_SIDE.has(id) || HANGING.has(id) || /^(Losa|Escaleras|Rampa|Alero)/.test(def.name || '')) continue;
    // Solo lo que se apoya en el suelo: alguna de sus cajas empieza abajo del todo (o es una barandilla recta: una cerrada,
    // sin pilares, no tiene nada abajo del todo, pero se apoya igual).
    if (!def.boxes.some(({ b }) => b[1] < 0.01) && def.railKind !== 'flat') continue;
    SETTLE.add(id);
    const orig = def.shapeFn;
    def.shapeFn = (get, x, y, z, i, collide) => {
      const bs = orig ? orig(get, x, y, z, i, collide) : def.boxes;
      const g = gapBelow(get, x, y, z, bs);
      return g ? lower(bs, g) : bs;
    };
  }
}

buildBlockTables();
