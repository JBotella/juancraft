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

function plantCanvas(n, seed) {
  const W = 16, H = 16 * n, r = rng11(seed), pix = new Array(W * H).fill(null);
  const shade = (c, f) => c.map((v) => Math.max(0, Math.min(255, Math.round(v * f))));
  const vary = (c, k = 0.12) => shade(c, 1 - k + r() * 2 * k);
  const C = {
    W, H, B: H - 1, n, r, pix, shade, vary,
    set(x, y, c) { x = Math.round(x); y = Math.round(y); if (c && x >= 0 && x < W && y >= 0 && y < H) pix[y * W + x] = c; },
    has(x, y) { x = Math.round(x); y = Math.round(y); return x >= 0 && x < W && y >= 0 && y < H && !!pix[y * W + x]; },
    // Línea de (x0, y0) a (x1, y1); c puede ser un color o una función de t (0 al principio, 1 al final).
    line(x0, y0, x1, y1, c, th = 1) {
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 1.5));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, col = typeof c === 'function' ? c(t) : c;
        const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
        C.set(x, y, col);
        if (th > 1) C.set(x + 1, y, col);
        if (th > 2) C.set(x, y - 1, col);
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
    // Mancha de hojas: elipse rellena (no del todo), más clara arriba.
    blob(cx, cy, rx, ry, c, fill = 0.88) {
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        if (d <= 1 && r() < fill) C.set(x, y, vary(shade(c, 1.15 - 0.3 * ((y - cy) / ry + 1) / 2), 0.1));
      }
    },
    // Ramillete de flores: una cruz de píxeles con su centro.
    flower(x, y, c, eye, big = false) {
      const p = vary(c, 0.08);
      C.set(x, y, eye || p); C.set(x - 1, y, p); C.set(x + 1, y, p); C.set(x, y - 1, shade(p, 1.1)); C.set(x, y + 1, shade(p, 0.85));
      if (big) { C.set(x - 1, y - 1, p); C.set(x + 1, y - 1, p); C.set(x - 1, y + 1, shade(p, 0.85)); C.set(x + 1, y + 1, shade(p, 0.85)); }
    },
  };
  return C;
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
// ¿Se puede pintar este bloque? Los enteros y opacos, y las escaleras, losas y losas verticales (no el cristal ni el
// resto de piezas con forma). En una escalera, cada cara de la celda pinta todas las caras de sus cajas que miran hacia
// ese lado: arriba, las huellas; de frente, las tabicas; a los lados, la zanca.
function canPaint(id) {
  const d = BLOCKS[id];
  if (!d || d.liquid || d.transparent) return false;
  if (d.shape === 'cube') return !!(d.opaque && d.solid);
  return d.shape === 'boxes' && !!(d.stair || d.slab || d.vslab);
}
// Para pintar agachado siguiendo una escalera: las huellas (o las tabicas) de los peldaños están un bloque más arriba y
// más adelante, no en el mismo plano.
const isStairLike = (id) => !!(BLOCKS[id] && BLOCKS[id].stair);
// Agachado se pinta (o se quita) toda la superficie seguida: como mucho estas caras de una vez.
const PAINT_FILL_MAX = 4096;
V11.paints = { wall: [], paper: [], cladding: [], ceiling: [], floor: [], tools: [] };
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
    const id = cube(name, tile, { paint: { tile, kind }, place: () => null, sound: kind === 'floor' ? 'wood' : 'cloth' });
    V11.paints[group].push(id);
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
    ['Suelos', floors], ['Para quitar', P.tools]].map(([name, items]) => ({ name, items: items.slice() }));
  const tab = { name: 'Pinturas', groups, items: groups.flatMap((x) => x.items) };
  const ci = INVENTORY_TABS.findIndex((x) => x.name === 'Colores');
  INVENTORY_TABS.splice(ci >= 0 ? ci + 1 : INVENTORY_TABS.length, 0, tab);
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
  const SKIP = ['slab', 'vslab', 'stair', 'roof', 'ridge', 'support', 'door', 'trapdoor', 'portcullis', 'big', 'ghost', 'siege',
    'chimney', 'elevator', 'wave', 'liquid', 'panel', 'bigPainting', 'painting2', 'plant', 'mirror', 'stairRail', 'chainLike', 'stairSpear', 'stairRailing'];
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
