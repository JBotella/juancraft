'use strict';

// =====================================================================
//  Versión 12: curvas (muros curvos y torres, escalera de caracol, bóvedas de crucería y de arista, arcos de cualquier
//  ancho), estilos japonés, modernista, romano, mediterráneo y nórdico, jardines e interiores.
//  Va después de blocks-v11.js: sus identificadores van detrás de todos los de antes (las partidas de la 11 se abren
//  igual). Al final, las pasadas que repasan todos los bloques (antes estaban al final de blocks-v11.js): todo lo nuevo
//  tiene que ir antes que ellas.
// =====================================================================

// ---------- Curvas: torres redondas, muros curvos, arcos, bóvedas y escaleras de caracol ----------
// Se hacen con las herramientas (Más herramientas, en el modo construcción), sobre la selección y con el material de la
// mano, de la medida que se quiera. Cada material tiene una pieza (CURVE12.pieces) con la forma aparte (SHAPES, en
// blocks-v11.js), en familias con parámetros (SHAPES.param): sus números salen de la medida, así que no cambian.
//   Torre o muro circular: diámetro 2..48, grueso 1..3 (bases 10000..).
//   Arco: medio punto, apuntado o rebajado; luz 2..24, alto 1..32 (11000..).
//   Bóveda: de arista, de crucería (apuntada, con nervios) o de cañón; 2..24 x 2..24 (14000..).
//   Escalera de caracol: radio 1..4, en cuatro giros (17000..).
// Las piezas se pintan por fuera o por dentro, como las cúpulas (SHAPES.at: su sitio respecto al centro).
const CURVE12 = { pieces: new Map(), mats: [] };
{
  // Cajas de una celda a partir de columnas de 1/res: ranges(i, k) -> [[y0, y1, parte], ...] (en la celda, 0..1). Las
  // columnas iguales se juntan en cajas grandes. parte: 'w' (la textura de la pieza) u otra con su casilla (tiles).
  const cellBoxes = (res, ranges, tiles = {}) => {
    const groups = new Map();
    for (let i = 0; i < res; i++) for (let k = 0; k < res; k++) for (const [y0, y1, l] of ranges(i, k) || []) {
      const a = Math.max(0, Math.round(y0 * 16) / 16), b = Math.min(1, Math.round(y1 * 16) / 16);
      if (b - a < 1 / 32) continue;
      const key = a + ',' + b + ',' + l;
      if (!groups.has(key)) groups.set(key, { a, b, l, cells: new Set() });
      groups.get(key).cells.add(i * 64 + k);
    }
    const out = [], st = 1 / res;
    for (const { a, b, l, cells } of groups.values()) {
      const used = new Set();
      for (let i = 0; i < res; i++) for (let k = 0; k < res; k++) {
        const c = i * 64 + k;
        if (!cells.has(c) || used.has(c)) continue;
        let k1 = k + 1;
        while (k1 < res && cells.has(i * 64 + k1) && !used.has(i * 64 + k1)) k1++;
        let i1 = i + 1;
        const rowFree = (ii) => { for (let kk = k; kk < k1; kk++) if (!cells.has(ii * 64 + kk) || used.has(ii * 64 + kk)) return false; return true; };
        while (i1 < res && rowFree(i1)) i1++;
        for (let ii = i; ii < i1; ii++) for (let kk = k; kk < k1; kk++) used.add(ii * 64 + kk);
        const o = { b: [i * st, a, k * st, i1 * st, b, k1 * st], skip: -1 };
        if (l !== 'w' && tiles[l] !== undefined) o.t = tiles[l];
        out.push(o);
      }
    }
    return out;
  };
  CURVE12.cellBoxes = cellBoxes;
  const tRib = BLOCKS[BLOCKS.findIndex((d) => d && d.name === 'Sillería')].tex[0];

  // --- Torre o muro circular: corona entre R - grueso y R, de arriba abajo ---
  const TOWER = 10000;
  SHAPES.param(TOWER, 47 * 3, (n) => {
    const D = 2 + Math.floor(n / 3), th = 1 + (n % 3), R = D / 2;
    return {
      D, th, size: D * D,
      geom: (l) => {
        const gx = l % D, gz = Math.floor(l / D);
        return cellBoxes(16, (i, k) => { const r = Math.hypot(gx + (i + 0.5) / 16 - R, gz + (k + 0.5) / 16 - R); return r < R && r >= R - th ? [[0, 1, 'w']] : null; });
      },
      rot: (l) => (D - 1 - Math.floor(l / D)) + (l % D) * D,
      at: (l) => [(l % D) + 0.5 - R, Math.floor(l / D) + 0.5 - R],
    };
  });
  CURVE12.tower = (D, th) => TOWER + (D - 2) * 3 + (th - 1);

  // --- Arco: lo de encima del intradós, en un rectángulo de luz W y alto H (el hueco se queda abierto). o: 0 a lo largo
  // de x, 1 a lo largo de z. Tipos: 0 medio punto, 1 apuntado, 2 rebajado. Si no cabe, se achata. ---
  const ARCH = 11000, ARCH_W = 23, ARCH_H = 32;
  const intrados = (type, W, H) => {
    const r = W / 2;
    if (type === 1) {
      const rho = W * 0.85, rise = Math.sqrt(rho * rho - (rho - r) ** 2), k = Math.min(1, H / rise), s = H - rise * k;
      return (u) => s + k * Math.sqrt(Math.max(0, rho * rho - (Math.abs(u - r) + rho - r) ** 2));
    }
    if (type === 2) {
      const f = Math.min(H, Math.max(0.5, W / 4)), rho = (r * r + f * f) / (2 * f), s = H - f;
      return (u) => s + f - rho + Math.sqrt(Math.max(0, rho * rho - (u - r) ** 2));
    }
    const k = Math.min(1, H / r), s = H - r * k;
    return (u) => s + k * Math.sqrt(Math.max(0, r * r - (u - r) ** 2));
  };
  SHAPES.param(ARCH, 3 * ARCH_W * ARCH_H, (n) => {
    const H = 1 + (n % ARCH_H), W = 2 + (Math.floor(n / ARCH_H) % ARCH_W), type = Math.floor(n / (ARCH_H * ARCH_W)), curve = intrados(type, W, H);
    return {
      W, H, size: 2 * W * H,
      geom: (l) => {
        const o = Math.floor(l / (W * H)), c = l % (W * H), u0 = c % W, j = Math.floor(c / W);
        // Columnas a lo largo de la luz (16 por bloque) y todo el fondo: lleno por encima de la curva.
        return cellBoxes(16, (i, k) => {
          const u = u0 + ((o ? k : i) + 0.5) / 16, y = curve(u) - j;
          return y < 1 ? [[Math.max(0, y), 1, 'w']] : null;
        });
      },
      rot: (l) => { const o = Math.floor(l / (W * H)), c = l % (W * H), i = c % W, j = Math.floor(c / W); return o === 0 ? W * H + j * W + i : j * W + (W - 1 - i); },
      at: () => null,
    };
  });
  CURVE12.arch = (type, W, H) => ARCH + (type * ARCH_W + (W - 2)) * ARCH_H + (H - 1);

  // --- Bóveda sobre un rectángulo de W x L (arranca en la base): de arista (dos cañones que se cruzan), de crucería
  // (apuntada, con nervios en las diagonales y en los bordes) o de cañón (a lo largo del lado largo). Piel fina. ---
  const VAULT = 14000, VN = 23;
  const semiF = (t) => Math.sqrt(Math.max(0, 1 - t * t));
  const pointF = (t) => { const r = 1.5, top = Math.sqrt(r * r - (r - 1) ** 2); return Math.sqrt(Math.max(0, r * r - (t + r - 1) ** 2)) / top; };
  const vaultFam = (type, W, L) => {
    const Hr = Math.min(W, L) / 2 * (type === 1 ? 1.25 : 1), rows = Math.ceil(Hr - 1e-9), prof = type === 1 ? pointF : semiF;
    const hAt = (x, z) => {
      const du = Math.abs(x - W / 2) / (W / 2), dv = Math.abs(z - L / 2) / (L / 2);
      if (du > 1 || dv > 1) return null;
      if (type === 2) return Hr * prof(W <= L ? du : dv);
      return Hr * Math.min(prof(du), prof(dv));
    };
    const rib = (x, z) => { const du = Math.abs(x - W / 2) / (W / 2), dv = Math.abs(z - L / 2) / (L / 2); return Math.abs(du - dv) < 0.07 || du > 0.95 || dv > 0.95; };
    return {
      W, L, rows, size: W * L * rows,
      geom: (l) => {
        const gx = l % W, gz = Math.floor(l / W) % L, gy = Math.floor(l / (W * L)), st = 1 / 8;
        return cellBoxes(8, (i, k) => {
          const x = gx + (i + 0.5) * st, z = gz + (k + 0.5) * st, h = hAt(x, z);
          if (h === null) return null;
          let lo = h - 1 / 16;
          for (const [a, b] of [[st, 0], [-st, 0], [0, st], [0, -st], [st, st], [st, -st], [-st, st], [-st, -st]]) { const n = hAt(x + a, z + b); lo = Math.min(lo, n === null ? 0 : n); }
          const isRib = type === 1 && rib(x, z);
          return [[lo - (isRib ? 3 / 16 : 0) - gy, h - gy, isRib ? 'rib' : 'w']];
        }, { rib: tRib });
      },
      at: (l) => [(l % W) + 0.5 - W / 2, (Math.floor(l / W) % L) + 0.5 - L / 2],
    };
  };
  SHAPES.param(VAULT, 3 * VN * VN, (n) => {
    const L = 2 + (n % VN), W = 2 + (Math.floor(n / VN) % VN), type = Math.floor(n / (VN * VN)), fam = vaultFam(type, W, L);
    // Girada: la de L x W (otra familia), con cada celda en su sitio nuevo.
    fam.rotCode = (l) => { const gx = l % W, gz = Math.floor(l / W) % L, gy = Math.floor(l / (W * L)); return SHAPES.code(VAULT + (type * VN + (L - 2)) * VN + (W - 2), (gy * W + gx) * L + (L - 1 - gz)); };
    return fam;
  });
  CURVE12.vault = (type, W, L) => VAULT + (type * VN + (W - 2)) * VN + (L - 2);

  // --- Escalera de caracol: radio R (de 2R + 1 de lado), con el poste en medio; dieciséis peldaños por vuelta, de un
  // cuarto de bloque cada uno (se suben andando). Una vuelta son cuatro bloques de alto; p: el giro (de 90 en 90°). ---
  const SPIRAL = 17000;
  SHAPES.param(SPIRAL, 16, (n) => {
    const R = 1 + Math.floor(n / 4), p = n % 4, D = 2 * R + 1, c = R + 0.5;
    return {
      D, size: D * D * 4,
      geom: (l) => {
        const gx = l % D, gz = Math.floor(l / D) % D, gy = Math.floor(l / (D * D));
        return cellBoxes(16, (i, k) => {
          const x = gx + (i + 0.5) / 16 - c, z = gz + (k + 0.5) / 16 - c, r = Math.hypot(x, z);
          if (r < 0.28) return [[0, 1, 'w']];
          if (r > R + 0.5) return null;
          const th = ((Math.atan2(z, x) - (p * Math.PI) / 2) % (2 * Math.PI) + 4 * Math.PI) % (2 * Math.PI);
          const top = (Math.floor((th / (2 * Math.PI)) * 16) + 1) / 4 - gy;
          return top > 0 && top - 0.125 < 1 ? [[top - 0.125, top, 'w']] : null;
        });
      },
      at: (l) => [(l % D) + 0.5 - c, (Math.floor(l / D) % D) + 0.5 - c],
      rotCode: (l) => { const gx = l % D, gz = Math.floor(l / D) % D, gy = Math.floor(l / (D * D)); return SHAPES.code(SPIRAL + (R - 1) * 4 + (p + 1) % 4, (gy * D + gx) * D + (D - 1 - gz)); },
    };
  });
  CURVE12.spiral = (R, p) => SPIRAL + (R - 1) * 4 + p;

  // --- Las piezas, una por material ---
  const NAMES = ['Sillería', 'Piedra lisa', 'Piedra', 'Roca', 'Ladrillos de piedra', 'Ladrillos', 'Ladrillo viejo', 'Mármol blanco', 'Mármol negro', 'Ladrillos de mármol',
    'Piedra de catedral', 'Piedra de catedral lisa', 'Piedra de catedral oscura', 'Ladrillos de toba', 'Toba pulida', 'Enlucido blanco', 'Enlucido crema', 'Enlucido ocre',
    'Arenisca', 'Arenisca cortada', 'Arenisca roja cortada', 'Cuarzo liso', 'Adobe blanco', 'Ladrillos de piedra negra', 'Granito pulido', 'Andesita pulida', 'Diorita pulida',
    'Tablones de madera', 'Tablones de abeto', 'Tablones de roble oscuro', 'Hormigón blanco', 'Bloque de hierro'];
  for (const name of NAMES) {
    const mat = BLOCKS.findIndex((d) => d && d.name === name && d.shape === 'cube');
    if (mat < 0) continue;
    const id = cube('Pieza curva de ' + name[0].toLowerCase() + name.slice(1), 0, { shape: 'boxes', boxes: FULL_PIECE, shapeFn: shapeCarrierFn, shapeCarrier: true,
      kitPiece: true, domeAt: true, opaque: false, cullSelf: false, sound: BLOCKS[mat].sound, dome: true });
    BLOCKS[id].tex = BLOCKS[mat].tex.slice();
    CURVE12.pieces.set(mat, id);
    CURVE12.mats.push(mat);
  }
}

// ---------- Utilidades para los estilos de la versión 12 ----------
// ST12: texturas (T: f(x, y, a) -> color o null = transparente), pinturas y motivos grandes, conjuntos de un clic dibujados
// en alzado (maskFamily + maskKit: como los arcos andalusíes), materiales de tejado con todas sus piezas (roofMaterial),
// puertas con el tirador bien puesto por las dos caras (door) y el reparto por el menú (add: cada cosa con las de su clase).
const ST12 = {};
{
  ST12.T = (f) => newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = f(x, y, a); if (!c) a.px(t, x, y, [0, 0, 0], 0); else a.px(t, x, y, [c[0], c[1], c[2]], c[3] === undefined ? 255 : c[3]); } });
  ST12.sh = (c, f) => c.map((v) => Math.max(0, Math.min(255, Math.round(v * f))));
  ST12.mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  ST12.paint = (name, f, kind = 'wall') => {
    const tile = ST12.T(f);
    const id = cube(name, tile, { paint: { tile, kind, tiles: rotTiles(tile) }, place: () => null, sound: kind === 'floor' ? 'stone' : 'cloth' });
    V11.paints[kind === 'floor' ? 'floor' : 'wall'].push(id);
    return id;
  };
  ST12.big = (name, fn, kind = 'wall') => {
    const n = 3, grid = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) grid.push(newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, fn(a, c * 16 + x, r * 16 + y)); }));
    const icon = newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, fn(a, Math.floor((x + 0.5) * n), Math.floor((y + 0.5) * n))); });
    const id = cube(name, icon, { paint: { tile: icon, kind, big: n, grid }, place: () => null, sound: 'cloth' });
    V11.paints.big.push(id);
    return id;
  };
  ST12.add = (tabName, groupName, ids, before) => {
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
  // Conjunto dibujado en alzado: W x H bloques, label(X, Y) (en píxeles, Y desde arriba) -> 0 (nada) o una parte de
  // parts: { t: casilla o undefined (la de la pieza), z: [z0, z1] fondo en dieciseisavos }. Familia de formas con dos
  // orientaciones (a lo largo de x o de z); el dibujo ha de ser simétrico de izquierda a derecha.
  ST12.maskFamily = (W, H, label, parts) => {
    const geom = (i, j, o) => {
      const rows = [];
      for (let y = 0; y < 16; y++) {
        const Y = (H - 1 - j) * 16 + (15 - y), runs = [];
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
      const out = [], open = new Map();
      for (let y = 0; y <= 16; y++) {
        const runs = y < 16 ? rows[y] : [], keys = new Set(runs.map((r) => r.join()));
        for (const [k, b] of [...open]) if (!keys.has(k)) { out.push(b); open.delete(k); }
        for (const r of runs) { const k = r.join(); if (open.has(k)) open.get(k).y1 = y + 1; else open.set(k, { x0: r[0], x1: r[1], l: r[2], y0: y, y1: y + 1 }); }
      }
      return out.map(({ x0, x1, l, y0, y1 }) => {
        const P = parts[l], [z0, z1] = P.z || [0, 16];
        const b = o === 0 ? [x0 / 16, y0 / 16, z0 / 16, x1 / 16, y1 / 16, z1 / 16] : [z0 / 16, y0 / 16, x0 / 16, z1 / 16, y1 / 16, x1 / 16];
        return P.t !== undefined ? { b, skip: -1, t: P.t } : { b, skip: -1 };
      });
    };
    const fam = {
      W, H, size: 2 * W * H,
      geom: (l) => { const o = Math.floor(l / (W * H)), c = l % (W * H); return geom(c % W, Math.floor(c / W), o); },
      rot: (l) => { const o = Math.floor(l / (W * H)), c = l % (W * H), i = c % W, j = Math.floor(c / W); return o === 0 ? W * H + j * W + i : j * W + (W - 1 - i); },
      at: () => null,
    };
    fam.id = SHAPES.add(fam);
    // Icono: el dibujo reducido a un bloque, de frente.
    const s = Math.max(W, H), icon = [];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16;) {
      const at = (xx) => { const X = Math.floor(((xx + 0.5) / 16) * s * 16 - (s - W) * 8), Y = Math.floor(((15 - y + 0.5) / 16) * s * 16 - (s - H) * 8); return X >= 0 && Y >= 0 && X < W * 16 && Y < H * 16 ? label(X, Y) : 0; };
      const l = at(x);
      if (!l) { x++; continue; }
      let x1 = x + 1;
      while (x1 < 16 && at(x1) === l) x1++;
      const P = parts[l];
      icon.push(Object.assign({ b: [x / 16, y / 16, 6 / 16, x1 / 16, (y + 1) / 16, 10 / 16], skip: -1 }, P.t !== undefined ? { t: P.t } : {}));
      x = x1;
    }
    fam.icon = icon;
    return fam;
  };
  // Conjunto de un clic con una familia de maskFamily: de cara a quien lo pone, el borde izquierdo donde se apunta;
  // depth: cuántos bloques de fondo (todas iguales, hacia donde se mira).
  ST12.maskKit = (name, fam, piece, tex, depth = 1, extra = {}) => {
    const W = fam.W, H = fam.H;
    const id = cube(name, 0, Object.assign({ shape: 'boxes', boxes: fam.icon, opaque: false, cullSelf: false, sound: BLOCKS[piece].sound,
      kit: {
        size: W + ' de ancho y ' + H + ' de alto' + (depth > 1 ? ' y ' + depth + ' de fondo' : '') + ' (deja el sitio libre): el borde izquierdo va donde apuntas',
        cells: (x, y, z, f) => {
          const [rx, rz] = DIR_XZ[(f + 1) % 4], [fx, fz] = DIR_XZ[f], o = rx !== 0 ? 0 : 1, neg = rx + rz < 0, out = [];
          for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
            const ii = neg ? W - 1 - i : i, code = SHAPES.code(fam.id, o * W * H + j * W + ii);
            if (!(SHAPES.boxes(code) || []).length) continue;
            for (let d = 0; d < depth; d++) out.push([x + rx * i + fx * d, y + j, z + rz * i + fz * d, piece, code]);
          }
          return out;
        },
      } }, extra));
    BLOCKS[id].tex = Array.isArray(tex) ? tex.slice() : Array(6).fill(tex);
    return id;
  };
  ST12.piece = (name, tex, extra = {}) => {
    const id = cube(name, 0, Object.assign({ shape: 'boxes', boxes: FULL_PIECE, shapeFn: shapeCarrierFn, shapeCarrier: true, kitPiece: true, opaque: false, cullSelf: false, sound: 'stone' }, extra));
    BLOCKS[id].tex = Array.isArray(tex) ? tex.slice() : Array(6).fill(tex);
    return id;
  };
  // Material de tejado con todas las piezas (como la teja árabe): bloque, escaleras (tejado), losa (alero), tejado liso,
  // suave bajo y alto, cumbrera, agujas empinadas y estrecha. Entra también en el tejado automático (ROOF8).
  ST12.roofMaterial = (key, name, tile, sound = 'stone') => {
    const mat = cube(name[0].toUpperCase() + name.slice(1), tile, { sound });
    const fam = family(mat, name, { stairName: 'Tejado de ' + name, slabName: 'Alero de ' + name });
    const roof = (nm, profile) => {
      const base = newIds(4);
      for (let s = 0; s < 4; s++) {
        defBlock(base + s, nm, 0, { shape: 'boxes', boxes: roofShapeBoxes(profile, s, 'straight', -1), opaque: false, cullSelf: false, item: base, roof: profile, sound,
          shapeFn: (get, x, y, z, id) => roofShapeAt(get, x, y, z, id), place: (c) => base + dirFromLook(c.look.x, c.look.z), rotate: (id) => base + ((id - base + 1) % 4) });
        BLOCKS[base + s].tex = BLOCKS[mat].tex.slice();
      }
      BLOCKS[base].itemBoxes = roofShapeBoxes(profile, 2, 'straight', -1);
      return base;
    };
    const ridge = newIds(2);
    for (let s = 0; s < 2; s++) {
      const boxes = Array.from({ length: 8 }, (_, k) => { const m = k / 16, y0 = k / 16, y1 = (k + 1) / 16; return { b: s === 0 ? [0, y0, m, 1, y1, 1 - m] : [m, y0, 0, 1 - m, y1, 1], skip: k ? 3 : -1 }; });
      defBlock(ridge + s, 'Cumbrera de ' + name, 0, { shape: 'boxes', boxes, opaque: false, cullSelf: false, item: ridge, sound, ridge: true,
        place: (c) => ridge + (Math.abs(c.look.x) > Math.abs(c.look.z) ? 0 : 1), rotate: (id) => ridge + ((id - ridge + 1) % 2) });
      BLOCKS[ridge + s].tex = BLOCKS[mat].tex.slice();
    }
    const narrow = [0, 1, 2].map((part) => {
      const id = newIds(1);
      const boxes = Array.from({ length: 8 }, (_, k) => { const L = part * 8 + k, r = Math.max(0.5, Math.round(8 * (1 - L / 24) * 2) / 2) / 16; return { b: [0.5 - r, k / 8, 0.5 - r, 0.5 + r, (k + 1) / 8, 0.5 + r], skip: k ? 3 : -1 }; });
      defBlock(id, 'Aguja estrecha de ' + name + ' (' + ['base', 'medio', 'punta'][part] + ')', 0, { shape: 'boxes', boxes, opaque: false, blocksLight: false, cullSelf: false, sound, support: true });
      BLOCKS[id].tex = BLOCKS[mat].tex.slice();
      return id;
    });
    const r = { key: key, name, mat, slab: fam.slab, stairs: fam.stairs,
      steep: roof('Tejado liso de ' + name, 'steep'), softLow: roof('Tejado suave de ' + name + ' (bajo)', 'softLow'), softHigh: roof('Tejado suave de ' + name + ' (alto)', 'softHigh'),
      ridge, spireLow: roof('Aguja empinada de ' + name + ' (baja)', 'spireLow'), spireHigh: roof('Aguja empinada de ' + name + ' (alta)', 'spireHigh'), narrow };
    ROOF8.push(r);
    r.items = [mat, r.steep, r.softLow, r.softHigh, r.ridge, r.spireLow, r.spireHigh, ...narrow, fam.stairs, fam.slab];
    return r;
  };
  // Puerta con el tirador en el mismo sitio por las dos caras, en fila como hoja ancha y apilable (como las de ventana).
  // knob: columna del tirador en la casilla de abajo (filas 0..3) y glassCol: una columna sin marco para tapar.
  ST12.door = (name, low, up, mid, opts = {}) => {
    const base = defineDoor(name, low, up);
    addDoorMirror(base);
    const st = { bottom: Array(6).fill(low), middle: Array(6).fill(mid || low), top: Array(6).fill(up) };
    const WIDE = new Map(), knob = opts.knob || 12, from = opts.fill || 10;
    const wideOf = (src, isLow) => {
      const key = src * 2 + (isLow ? 1 : 0);
      if (!WIDE.has(key)) WIDE.set(key, newTile((a, t) => {
        a.copyTile(t, src);
        if (isLow) for (let y = 0; y < 4; y++) { const c = a.getPx(t, knob - 1, y); a.px(t, knob, y, c, c[3]); }
        for (const x of [14, 15]) for (let y = 0; y < 16; y++) { const c = a.getPx(t, from, y); a.px(t, x, y, c, c[3]); }
      }));
    };
    for (const b of [base, DOOR_MIRROR.get(base)]) for (let id = b; id < b + 16; id++) {
      const d = BLOCKS[id];
      Object.assign(d, { stackTex: st }, opts.glass ? { transparent: true, sound: 'glass' } : opts.sound ? { sound: opts.sound } : {});
      const fd = d.door.facing, [ex, ez] = DIR_XZ[(fd + 2) % 4], [sx, sz] = DIR_XZ[d.door.mirror ? (fd + 1) % 4 : (fd + 3) % 4];
      const hx = ex + sx > 0 ? 1 : 0, hz = ez + sz > 0 ? 1 : 0;
      d.boxes = [Object.assign({}, d.boxes[0], { fu: (hz !== 1 ? 1 : 0) | (hz !== 0 ? 2 : 0) | (hx !== 0 ? 16 : 0) | (hx !== 1 ? 32 : 0) })];
      const isLow = !d.door.upper, [lx, lz] = DIR_XZ[d.door.mirror ? (fd + 3) % 4 : (fd + 1) % 4];
      for (const t of [...d.tex, ...(isLow ? st.bottom : st.top), ...st.middle]) wideOf(t, isLow);
      d.wide = { dx: lx, dz: lz, k: isLow ? 1 : 0, map: WIDE };
      if (d.door.upper) { const orig = d.canStay; d.canStay = (get, x, y, z, i) => orig(get, x, y, z, i) || (get(x, y - 1, z) === i && get(x, y - 2, z) === i - 8); }
    }
    return base;
  };
  ST12.box = (a, t) => (t === undefined ? box(a) : Object.assign(box(a), { t }));
}

// ---------- Estilo japonés ----------
// Tejado de teja japonesa (kawara, gris) con todas las piezas y alero curvo hacia arriba; torii y puente arqueado de un
// clic; shoji (bloque, panel y puerta); linternas de piedra; tatami, arena rastrillada, papel washi, tablas de hinoki y
// los dibujos seigaiha (olas) y asanoha (hoja de cáñamo); mesa baja, cojines, biombo dorado, bonsái y piedras de jardín.
// Cada cosa en la pestaña de lo suyo.
const JP12 = {};
{
  const { T, sh, paint, big, add, maskFamily, maskKit, piece, roofMaterial, door } = ST12;
  const RED = [190, 50, 36], BLACK = [34, 30, 32], HINOKI = [214, 176, 120], PAPER = [240, 236, 222], STONE = [150, 148, 140], INDIGO = [40, 54, 100];
  const tRed = T((x, y, a) => a.vary(sh(RED, y % 7 === 0 ? 0.9 : 1), 0.04)), tBlack = T((x, y, a) => a.vary(BLACK, 0.05));
  const tWood = T((x, y, a) => a.vary(sh([150, 100, 60], (x * 3 + (y >> 2)) % 7 === 0 ? 0.86 : 1), 0.05));
  const tStone = T((x, y, a) => a.vary(sh(STONE, pixNoise(x, y, 41) > 0.8 ? 1.1 : pixNoise(x, y, 42) < 0.15 ? 0.85 : 1), 0.05));
  // --- Pinturas ---
  const washi = paint('Papel washi', (x, y, a) => a.vary(sh(PAPER, pixNoise(x, y, 61) > 0.85 ? 0.95 : 1), 0.02));
  const hinoki = paint('Tablas de hinoki', (x, y, a) => a.vary(sh(HINOKI, x % 4 === 3 ? 0.82 : 1 - ((y * 5 + x * 2) % 9 === 0 ? 0.06 : 0)), 0.03));
  const seigaiha = paint('Seigaiha azul', (x, y, a) => {
    // Olas: semicírculos concéntricos superpuestos en filas desfasadas.
    for (const [cx, cy] of [[8, 16], [0, 8], [16, 8], [8, 0], [0, 24], [16, 24]]) {
      const r = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (y + 0.5 <= cy && r < 8) return a.vary(Math.floor(r) % 3 === 2 ? PAPER : INDIGO, 0.04);
    }
    return a.vary(INDIGO, 0.04);
  });
  const asanoha = paint('Asanoha', (x, y, a) => {
    const u = x % 16, v = y % 16, d1 = Math.abs(u - v), d2 = Math.abs(u + v - 15), dm = Math.abs(u - 7.5), dn = Math.abs(v - 7.5);
    return d1 < 0.8 || d2 < 0.8 || (dm < 0.6 && (v < 4 || v > 11)) || (dn < 0.6 && (u < 4 || u > 11)) || u === 0 || v === 0 ? a.vary(PAPER, 0.03) : a.vary([160, 60, 70], 0.04);
  });
  const tatami = paint('Tatami', (x, y, a) => (y <= 1 ? a.vary(BLACK, 0.05) : a.vary(sh([196, 194, 128], x % 2 ? 0.94 : 1.02), 0.03)), 'floor');
  const zen = paint('Arena rastrillada', (x, y, a) => a.vary(sh([222, 218, 206], y % 4 === 0 ? 0.84 : y % 4 === 1 ? 1.05 : 1), 0.02), 'floor');
  const cranes = big('Biombo de grullas y nubes', (a, X, Y) => {
    const gold = a.vary(sh([214, 176, 80], (X + Y) % 11 === 0 ? 1.08 : 1), 0.03);
    const cloud = Math.abs(Y - 14 - 4 * Math.sin(X / 6)) < 3;
    const crane = Math.hypot(X - 30, Y - 30) < 4 || (Math.abs(Y - 30 + (X - 30) * 0.4) < 1.2 && X > 18 && X < 42);
    const head = Math.hypot(X - 33, Y - 27) < 1.3;
    return head ? [200, 40, 40] : crane ? [246, 244, 238] : cloud ? [236, 220, 170] : gold;
  });
  JP12.paints = { wall: [hinoki], paper: [washi, seigaiha, asanoha], floor: [tatami, zen], big: [cranes] };

  // --- Teja japonesa (kawara) y alero curvo ---
  const roof = roofMaterial('v12_kawara', 'teja japonesa', T((x, y, a) => {
    const col = x % 6, curve = Math.abs(col - 2.5) / 2.5, ly = y % 8;
    return a.vary(sh([92, 96, 104], 1.1 - curve * 0.3 - (ly === 7 ? 0.25 : 0)), 0.04);
  }));
  // Alero curvo: una losa fina que se levanta hacia el borde (el lado al que se mira al ponerlo).
  const eaveBase = newIds(4), eave0 = [[0, 0, 4, 16, 2, 16], [0, 1, 2, 16, 3, 4], [0, 2, 1, 16, 4.5, 2], [0, 3.5, 0, 16, 6, 1]];
  const rotB = (b, k) => { let [x0, y0, z0, x1, y1, z1] = b; for (let n = 0; n < k; n++) { const p = [16 - z0, x0, 16 - z1, x1]; x0 = Math.min(p[0], p[2]); x1 = Math.max(p[0], p[2]); z0 = Math.min(p[1], p[3]); z1 = Math.max(p[1], p[3]); } return [x0, y0, z0, x1, y1, z1]; };
  for (let s = 0; s < 4; s++) {
    defBlock(eaveBase + s, 'Alero curvo de teja japonesa', 0, { shape: 'boxes', boxes: eave0.map((b) => box(rotB(b, s))), opaque: false, cullSelf: false, item: eaveBase, sound: 'stone',
      place: (c) => eaveBase + dirFromLook(c.look.x, c.look.z), rotate: (id) => eaveBase + ((id - eaveBase + 1) % 4) });
    BLOCKS[eaveBase + s].tex = BLOCKS[roof.mat].tex.slice();
  }
  JP12.roof = [...roof.items, eaveBase];

  // --- Torii y puente arqueado (de un clic) ---
  const toriiPiece = piece('Pieza de torii', tRed, { sound: 'wood' });
  const torii = maskFamily(5, 5, (X, Y) => {
    if (Y >= 3 && Y < 9 && (X >= 2 && X < 78)) return 'k';                              // kasagi (negro)
    if (Y >= 0 && Y < 3 && (X < 6 || X >= 74)) return 'k';                              // puntas que se levantan
    if (Y >= 9 && Y < 13 && X >= 4 && X < 76) return 'r';                               // shimaki
    if (Y >= 13 && Y < 24 && X >= 36 && X < 44) return 'r';                             // gakuzuka
    if (Y >= 24 && Y < 29 && X >= 6 && X < 74) return 'r';                              // nuki
    if (Y >= 74 && ((X >= 8 && X < 20) || (X >= 60 && X < 72))) return 'k';             // basas
    if (Y >= 13 && ((X >= 10 && X < 18) || (X >= 62 && X < 70))) return 'r';            // pilares
    return 0;
  }, { r: { z: [4, 12] }, k: { t: tBlack, z: [3, 13] } });
  const bridgePiece = piece('Pieza de puente arqueado', tWood, { sound: 'wood' });
  const bridge = maskFamily(7, 2, (X, Y) => {
    const u = (X + 0.5) / 112, top = 32 - 22 * Math.sin(Math.PI * u) - 2;   // (Y desde arriba: el tablero sube en medio)
    if (Y >= top && Y < top + 3) return 'w';
    if (Y >= top + 3 && Y < top + 5) return 'r';
    return 0;
  }, { w: {}, r: { t: tRed } });
  JP12.kits = [maskKit('Torii', torii, toriiPiece, tRed), maskKit('Puente arqueado japonés', bridge, bridgePiece, tWood, 3)];
  const rail = newIds(1);
  defConnected(rail, 'Barandilla japonesa roja', tRed, 'fence', 'fence');
  BLOCKS[rail].sound = 'wood';

  // --- Shoji: bloque, panel y puerta (papel que deja pasar la luz, con su retícula de madera) ---
  const shojiF = (x, y, a) => (x === 0 || x === 15 || y === 0 || y === 15 || x === 5 || x === 10 || y % 4 === 3 ? a.vary(HINOKI, 0.04) : [...a.vary(PAPER, 0.02), 215]);
  const tShoji = T(shojiF);
  const shoji = cube('Shoji', tShoji, { opaque: false, blocksLight: false, transparent: true, sound: 'wood' });
  const shojiPane = newIds(1);
  defConnected(shojiPane, 'Panel de shoji', tShoji, 'pane', 'pane');
  Object.assign(BLOCKS[shojiPane], { transparent: true, sound: 'wood' });
  const dShoji = (part) => T((x, y, a) => (x <= 1 || x >= 14 || (part === 'up' && y <= 1) || (part === 'low' && y >= 13) || x === 7 || x === 8 || y % 4 === 3 ? a.vary(HINOKI, 0.04) : [...a.vary(PAPER, 0.02), 215]));
  const shojiDoor = door('Puerta de shoji', dShoji('low'), dShoji('up'), dShoji('mid'), { glass: true, fill: 10 });
  for (let i = shojiDoor; i < shojiDoor + 16; i++) BLOCKS[i].sound = 'wood';

  // --- Linternas de piedra (tōrō) ---
  const S = STONE, L = [250, 220, 140];
  const lantern = defineModel('Linterna de piedra japonesa', [[4, 0, 4, 12, 2, 12, S], [6.5, 2, 6.5, 9.5, 8, 9.5, S], [5, 8, 5, 11, 9, 11, S], [5.5, 9, 5.5, 10.5, 12, 10.5, L],
    [5, 9, 5, 6, 12, 6, S], [10, 9, 5, 11, 12, 6, S], [5, 9, 10, 6, 12, 11, S], [10, 9, 10, 11, 12, 11, S], [3, 12, 3, 13, 13, 13, S], [4.5, 13, 4.5, 11.5, 14.5, 11.5, S], [7, 14.5, 7, 9, 16, 9, S]],
  { round: true, light: 12, lightColor: LIGHT_TINT.calida, sound: 'stone', canStay: solidBelow });
  const yukimi = defineModel('Linterna de piedra baja (yukimi)', [[2, 0, 3, 4, 5, 5, S], [12, 0, 3, 14, 5, 5, S], [7, 0, 12, 9, 5, 14, S], [4, 5, 4, 12, 6, 12, S], [5, 6, 5, 11, 9, 11, L],
    [4.5, 6, 4.5, 5.5, 9, 5.5, S], [10.5, 6, 10.5, 11.5, 9, 11.5, S], [0, 9, 0, 16, 10.5, 16, S], [3, 10.5, 3, 13, 12, 13, S], [6.5, 12, 6.5, 9.5, 14, 9.5, S]],
  { round: true, light: 11, lightColor: LIGHT_TINT.calida, sound: 'stone', canStay: solidBelow });
  JP12.lights = [lantern, yukimi];

  // --- Muebles y jardín ---
  const DW = [92, 60, 40];
  const table = defineModel('Mesa baja japonesa', [[1, 4, 1, 15, 6, 15, DW], [2, 0, 2, 4, 4, 4, DW], [12, 0, 2, 14, 4, 4, DW], [2, 0, 12, 4, 4, 14, DW], [12, 0, 12, 14, 4, 14, DW]], { round: true, sound: 'wood', canStay: solidBelow });
  const cushions = [['índigo', INDIGO], ['rojo', [170, 44, 44]], ['verde', [70, 110, 60]]].map(([n, c]) =>
    defineModel('Zabuton ' + n, [[2, 0, 2, 14, 2.5, 14, c], [7, 2.5, 7, 9, 3, 9, sh(c, 0.7)]], { round: true, sound: 'cloth', canStay: solidBelow }));
  const G = [214, 176, 80], GD = [180, 140, 60];
  const screen = defineModel('Biombo dorado', [[0, 0, 7, 4, 14, 9, G], [4, 0, 6, 8, 14, 8, GD], [8, 0, 7, 12, 14, 9, G], [12, 0, 6, 16, 14, 8, GD], [0, 14, 6, 16, 15, 9, [40, 30, 24]]], { sound: 'wood', canStay: solidBelow });
  const bonsai = defineModel('Bonsái', [[3, 0, 5, 13, 3, 11, [60, 90, 150]], [4, 3, 6, 12, 3.5, 10, [80, 60, 40]], [7.5, 3, 7.5, 8.5, 7, 8.5, [100, 70, 46]], [6, 6, 7.5, 9, 7, 8.5, [100, 70, 46]],
    [3, 7, 5, 9, 10, 11, [52, 104, 50]], [8, 8, 5, 14, 11, 11, [60, 116, 56]], [5, 10, 6, 11, 13, 10, [44, 96, 44]]], { round: true, sound: 'grass', canStay: solidBelow });
  const rock = defineModel('Piedra de jardín zen', [[2, 0, 3, 14, 4, 13, STONE], [4, 4, 4, 12, 8, 11, sh(STONE, 0.92)], [6, 8, 5, 10, 10, 9, sh(STONE, 0.86)]], { round: true, sound: 'stone', canStay: solidBelow });

  // --- Menú ---
  add('Pinturas', 'Revestimientos', JP12.paints.wall);
  add('Pinturas', 'Papel pintado', JP12.paints.paper);
  add('Pinturas', 'Suelos', JP12.paints.floor);
  add('Pinturas', 'Motivos grandes', JP12.paints.big);
  add('Tejados', 'Teja japonesa', JP12.roof, 'Chimeneas');
  add('Puertas y ventanas', 'Portones y puentes', JP12.kits);
  add('Puertas y ventanas', 'Ventanas y contraventanas', [shoji, shojiPane]);
  add('Puertas y ventanas', 'Puertas', [shojiDoor]);
  add('Formas', 'Vallas y barandillas', [rail]);
  add('Luces', 'Lámparas y faroles', JP12.lights);
  add('Muebles', 'Mesas', [table]);
  add('Muebles', 'Sillas y bancos', cushions);
  add('Muebles', 'Más del interior', [screen]);
  add('Naturaleza', 'Plantas de maceta', [bonsai]);
  add('Naturaleza', 'Más de la naturaleza', [rock]);
}

// ---------- Estilo modernista (como el de Gaudí) ----------
// Trencadís (azulejo roto) en cuatro paletas, baldosa de panot y baldosas hidráulicas, rosetón de trencadís; tejado de
// escamas vidriadas (como un lomo de dragón) y cruz de cuatro brazos; chimeneas retorcidas con su remate; columnas
// inclinadas; barandilla de forja ondulada; vitral y puerta modernistas; banco ondulado de trencadís. Con las curvas (Más
// herramientas) y el trencadís pintado por encima, salen las fachadas onduladas.
const MOD12 = {};
{
  const { T, sh, mix, paint, big, add, roofMaterial, door } = ST12;
  // Trencadís: trozos irregulares de azulejo (celdas de Voronoi) con junta clara.
  const trenc = (palette, seed) => (x, y, a) => {
    let best = 1e9, second = 1e9, cell = 0;
    for (let k = 0; k < 16; k++) {   // (16 trozos por casilla: pequeños, como azulejo roto)
      const px = ((pixNoise(k, 0, seed) * 16) | 0) + 0.5, py = ((pixNoise(0, k, seed + 1) * 16) | 0) + 0.5;
      for (const [ox, oy] of [[0, 0], [16, 0], [-16, 0], [0, 16], [0, -16]]) {
        const d = Math.hypot(x + 0.5 - px - ox, y + 0.5 - py - oy);
        if (d < best) { second = best; best = d; cell = k; } else if (d < second) second = d;
      }
    }
    if (second - best < 0.75) return a.vary([222, 216, 200], 0.03);
    const c = palette[cell % palette.length];
    return a.vary(sh(c, 0.95 + pixNoise(cell, cell, seed) * 0.12), 0.04);
  };
  const P1 = [[200, 60, 50], [230, 180, 50], [60, 120, 180], [70, 150, 90], [240, 236, 220], [220, 120, 50]];
  const P2 = [[40, 80, 170], [70, 130, 200], [240, 240, 236], [150, 190, 220]];
  const P3 = [[70, 150, 90], [180, 200, 80], [230, 200, 60], [240, 236, 220]];
  const P4 = [[240, 238, 230], [220, 216, 204], [200, 196, 186], [190, 170, 130]];
  const trencadis = [['Trencadís multicolor', P1, 3], ['Trencadís azul y blanco', P2, 5], ['Trencadís verde y amarillo', P3, 7], ['Trencadís blanco', P4, 9]].map(([n, p, s]) => paint(n, trenc(p, s)));
  // Panot: la baldosa gris de Barcelona (aquí, la de la flor de cuatro pétalos).
  const panot = paint('Baldosa de panot', (x, y, a) => {
    const dx = Math.abs(x - 7.5), dy = Math.abs(y - 7.5), petal = Math.min(Math.hypot(dx - 3.5, dy), Math.hypot(dx, dy - 3.5)) < 2.6, center = Math.hypot(dx, dy) < 1.6;
    return a.vary(sh([150, 150, 146], x === 0 || y === 0 ? 0.78 : petal || center ? 0.86 : 1), 0.05);
  }, 'floor');
  const hydraulic = (bg, c1, c2) => (x, y, a) => {
    const dx = Math.abs(x - 7.5), dy = Math.abs(y - 7.5), r = Math.hypot(dx, dy), ring = Math.abs(r - 6) < 0.8, lob = Math.hypot(dx - 4, dy - 4) < 2.2;
    return a.vary(x === 0 || y === 0 ? sh(bg, 0.85) : r < 2 ? c2 : ring ? c1 : lob ? c2 : (dx < 0.8 || dy < 0.8) && r < 6 ? c1 : bg, 0.03);
  };
  const hyd = [['Baldosa hidráulica roja', [232, 222, 200], [170, 50, 40], [40, 60, 90]], ['Baldosa hidráulica azul', [236, 232, 220], [50, 90, 160], [200, 160, 60]],
    ['Baldosa hidráulica verde', [230, 226, 210], [60, 120, 80], [170, 60, 50]]].map(([n, bg, c1, c2]) => paint(n, hydraulic(bg, c1, c2), 'floor'));
  const rose = big('Rosetón de trencadís', (a, X, Y) => {
    const dx = X - 23.5, dy = Y - 23.5, r = Math.hypot(dx, dy), ang = Math.atan2(dy, dx), k = Math.cos(ang * 10);
    const base = r < 5 ? [230, 180, 50] : r < 13 + k * 3 ? (k > 0 ? [200, 60, 50] : [220, 120, 50]) : r < 20 ? [60, 120, 180] : [240, 236, 220];
    const crack = (Math.floor(X * 0.7 + Y * 0.3) + Math.floor(Y * 0.6)) % 5 === 0;
    return a.vary(crack ? [222, 216, 200] : base, 0.05);
  });
  MOD12.paints = { wall: trencadis, floor: [panot, ...hyd], big: [rose] };

  // --- Tejado de escamas vidriadas (verde azulado tornasolado) y cruz de cuatro brazos ---
  const roof = roofMaterial('v12_escamas', 'escamas vidriadas', T((x, y, a) => {
    const row = y >> 2, cx = (x + (row & 1) * 4) % 8, d = Math.hypot(cx - 3.5, (y % 4) - 0.5);
    const c = mix([60, 130, 140], [120, 80, 150], (Math.sin(x * 0.4 + y * 0.3) + 1) / 2);
    return a.vary(sh(c, d > 3.6 ? 0.7 : 1.05 - d * 0.06), 0.05);
  }));
  const tCross = T((x, y, a) => a.vary(trenc(P1, 11)(x, y, a), 0));
  const cross = cube('Cruz de cuatro brazos', tCross, { shape: 'boxes', opaque: false, blocksLight: false, cullSelf: false, solid: false, sound: 'stone', canStay: solidBelow,
    boxes: [box([7, 0, 7, 9, 10, 9]), box([4, 10, 7, 12, 12, 9]), box([7, 10, 4, 9, 12, 12]), box([7, 12, 7, 9, 15, 9]), box([6.5, 9.5, 6.5, 9.5, 12.5, 9.5])] });

  // --- Chimeneas retorcidas: tramo (se apilan) y remate en forma de yelmo ---
  const tT = MOD12.paints.wall.map((id) => BLOCKS[id].tex[0]);
  const twist = [];
  for (let k = 0; k < 8; k++) { const ang = (k / 8) * Math.PI / 2, ox = Math.cos(ang) * 1.5, oz = Math.sin(ang) * 1.5; twist.push(box([4 + ox, k * 2, 4 + oz, 12 + ox, k * 2 + 2, 12 + oz])); }
  const chimney = cube('Chimenea retorcida de trencadís', tT[0], { shape: 'boxes', boxes: twist, opaque: false, cullSelf: false, sound: 'stone', chimney: true });
  const chimneyW = cube('Chimenea retorcida blanca', tT[3], { shape: 'boxes', boxes: twist, opaque: false, cullSelf: false, sound: 'stone', chimney: true });
  const helm = [box([3, 0, 3, 13, 3, 13]), box([4, 3, 4, 12, 7, 12]), box([5.5, 7, 5.5, 10.5, 11, 10.5]), box([7, 11, 7, 9, 14, 9]), box([2.5, 3, 7, 13.5, 4, 9]), box([7, 3, 2.5, 9, 4, 13.5])];
  const cap = cube('Remate de chimenea de yelmo', tT[3], { shape: 'boxes', boxes: helm, chimneyCap: true, opaque: false, cullSelf: false, sound: 'stone', canStay: solidBelow });

  // --- Columna inclinada (de piedra tosca): se inclina hacia donde se mira; apiladas, siguen inclinándose ---
  const tRough = T((x, y, a) => a.vary(sh([176, 150, 116], pixNoise(x, y, 81) > 0.7 ? 1.1 : pixNoise(x, y, 82) < 0.2 ? 0.8 : 1), 0.08));
  // Cada tramo se desplaza 3/16 a lo largo de su alto, y empieza donde acabó el de debajo (hasta 4 tramos seguidos: luego
  // vuelve a empezar). Lo que se sale del bloque lleva la textura corrida (o), para no leer la casilla de al lado.
  const rotB = (b, n) => { let [x0, y0, z0, x1, y1, z1] = b; for (let i = 0; i < n; i++) { const p = [16 - z0, x0, 16 - z1, x1]; x0 = Math.min(p[0], p[2]); x1 = Math.max(p[0], p[2]); z0 = Math.min(p[1], p[3]); z1 = Math.max(p[1], p[3]); } return [x0, y0, z0, x1, y1, z1]; };
  const leanShapes = [0, 1, 2, 3].map((s) => [0, 1, 2, 3].map((n) => Array.from({ length: 8 }, (_, k) => {
    const t = k * 0.375 + n * 3 - 4.5, plain = rotB([5, k * 2, 5, 11, k * 2 + 2, 11], (s + 2) % 4), moved = rotB([5, k * 2, 5 + t, 11, k * 2 + 2, 11 + t], (s + 2) % 4);
    return box(moved, [moved[0] - plain[0], 0, moved[2] - plain[2]]);
  })));
  const lean = newIds(4);
  for (let s = 0; s < 4; s++) defBlock(lean + s, 'Columna inclinada de piedra tosca', tRough, { shape: 'boxes', boxes: leanShapes[s][0], opaque: false, cullSelf: false, sound: 'stone', item: lean,
    shapeFn: (get, x, y, z, id) => { let n = 0; while (n < 3 && get(x, y - n - 1, z) === id) n++; return leanShapes[s][n]; },
    place: (c) => lean + dirFromLook(c.look.x, c.look.z), rotate: (id) => lean + ((id - lean + 1) % 4) });

  // --- Barandilla de forja ondulada (látigos de hierro), vitral y puerta modernistas ---
  const IRON = [40, 40, 44];
  const tForja = T((x, y, a) => {
    const w1 = Math.abs(y - (8 + 4 * Math.sin(x / 2.5))) < 0.9, w2 = Math.abs(x - (8 + 4 * Math.sin(y / 2.5))) < 0.9;
    return w1 || w2 || y === 0 || y === 15 ? a.vary(IRON, 0.05) : null;
  });
  const rail = newIds(1);
  defConnected(rail, 'Barandilla de forja modernista', tForja, 'pane', 'pane');
  BLOCKS[rail].sound = 'metal';
  const vitralF = (x, y, a) => {
    const lead = Math.abs(y - (8 + 5 * Math.sin(x / 3))) < 0.7 || Math.abs(x - (4 + 3 * Math.cos(y / 4))) < 0.7 || x === 0 || y === 0 || x === 15 || y === 15;
    if (lead) return [50, 46, 40, 255];
    const c = y < 8 + 5 * Math.sin(x / 3) ? (x < 4 + 3 * Math.cos(y / 4) ? [230, 170, 60] : [90, 150, 200]) : (x < 4 + 3 * Math.cos(y / 4) ? [200, 80, 60] : [110, 170, 100]);
    return [...a.vary(c, 0.06), 200];
  };
  const tVitral = T(vitralF);
  const vitral = cube('Vitral modernista', tVitral, { opaque: false, blocksLight: false, transparent: true, sound: 'glass' });
  const vitralPane = newIds(1);
  defConnected(vitralPane, 'Panel de vitral modernista', tVitral, 'pane', 'pane');
  Object.assign(BLOCKS[vitralPane], { transparent: true, sound: 'glass' });
  const WD = [120, 80, 50];
  const dPart = (part) => T((x, y, a) => {
    const frame = x <= 1 || x >= 14 || (part === 'up' && y <= 1) || (part === 'low' && y >= 14);
    if (frame) return a.vary(WD, 0.05);
    if (part === 'low') return a.vary(sh(WD, Math.abs(x - (8 + 3 * Math.sin(y / 3))) < 1 ? 0.75 : 0.95), 0.05);   // tallas onduladas
    return vitralF(x, y, a);
  });
  const mDoor = door('Puerta modernista', dPart('low'), dPart('up'), dPart('mid'), { glass: true, fill: 10 });

  // --- Banco ondulado de trencadís ---
  const bench0 = [[0, 0, 4, 16, 6, 14], [0, 6, 11, 16, 8, 16]];
  for (let k = 0; k < 8; k++) bench0.push([k * 2, 8, 13, k * 2 + 2, 10 + 3 * Math.abs(Math.sin((k / 8) * Math.PI)), 16]);
  const bench = newIds(4);
  for (let s = 0; s < 4; s++) defBlock(bench + s, 'Banco ondulado de trencadís', tT[0], { shape: 'boxes', boxes: bench0.map((b) => box(rotB(b, s))), opaque: false, cullSelf: false, sound: 'stone', item: bench,
    place: (c) => bench + (dirFromLook(c.look.x, c.look.z) + 2) % 4, rotate: (id) => bench + ((id - bench + 1) % 4) });

  // --- Menú ---
  add('Pinturas', 'Revestimientos', MOD12.paints.wall);
  add('Pinturas', 'Suelos', MOD12.paints.floor);
  add('Pinturas', 'Motivos grandes', MOD12.paints.big);
  add('Tejados', 'Escamas vidriadas', roof.items, 'Chimeneas');
  add('Tejados', 'Chimeneas', [chimney, chimneyW, cap]);
  add('Tejados', 'Remates', [cross]);
  add('Arquitectura', 'Columnas', [lean]);
  add('Formas', 'Vallas y barandillas', [rail]);
  add('Puertas y ventanas', 'Ventanas y contraventanas', [vitral, vitralPane]);
  add('Puertas y ventanas', 'Puertas', [mDoor]);
  add('Ciudad', 'Mobiliario de parque', [bench]);
}

// ---------- Estilo romano ----------
// Columnas dórica, jónica y corintia de mármol (fuste estriado; apiladas, basa solo abajo y capitel solo arriba); tramo
// de acueducto de un clic (dos pisos de arcos; puestos en fila hacen el acueducto, con el canal arriba); travertino,
// ladrillo romano y opus reticulatum (con escaleras, losas y muros); teja romana; pintura pompeyana, opus sectile,
// mosaico de nudos y mosaicos grandes de delfines y de Medusa; hipocausto y labrum de las termas; ánfora, triclinio,
// trípode con fuego y busto.
const ROM12 = {};
{
  const { T, sh, paint, big, add, maskFamily, maskKit, piece, roofMaterial } = ST12;
  const MARBLE = [236, 234, 226];
  const tFluted = T((x, y, a) => a.vary(sh(MARBLE, x % 4 === 0 ? 0.82 : x % 4 === 1 ? 0.92 : 1.02), 0.02));
  const tMarble = T((x, y, a) => a.vary(sh(MARBLE, Math.abs(Math.sin(x * 0.6 + y * 0.25 + Math.sin(y * 0.5))) < 0.07 ? 0.85 : 1), 0.02));
  const tLeaf = T((x, y, a) => a.vary(sh(MARBLE, (x + (y >> 1)) % 4 === 0 ? 0.78 : (y % 4 === 0 ? 0.9 : 1)), 0.03));
  // --- Columnas ---
  const B = (b, t) => ST12.box(b, t);
  // Fuste de medio bloque (8/16), con basa y capitel más anchos.
  const colShapes = (shaftT, cap, base, baseTop, capBot) => [0, 1, 2, 3].map((m) => [B([4, m & 1 ? 0 : baseTop, 4, 12, m & 2 ? 16 : capBot, 12]), ...(m & 1 ? [] : base), ...(m & 2 ? [] : cap)]);
  const column = (name, cap, capBot) => {
    const shapes = colShapes(tFluted, cap, [B([2, 0, 2, 14, 1, 14], tMarble), B([3, 1, 3, 13, 2, 13], tMarble)], 2, capBot);
    return cube(name, tFluted, { shape: 'boxes', boxes: shapes[0], opaque: false, blocksLight: false, cullSelf: false, sound: 'stone', romColumn: true,
      shapeFn: (get, x, y, z) => shapes[(BLOCKS[get(x, y - 1, z)].romColumn ? 1 : 0) + (BLOCKS[get(x, y + 1, z)].romColumn ? 2 : 0)] });
  };
  const doric = column('Columna dórica', [B([3, 13, 3, 13, 14.5, 13], tMarble), B([1.5, 14.5, 1.5, 14.5, 16, 14.5], tMarble)], 13);
  const ionic = column('Columna jónica', [B([3.5, 12.5, 3.5, 12.5, 14, 12.5], tMarble), B([1.5, 14, 3, 14.5, 15, 13], tMarble), B([0.5, 12, 4, 2.5, 14.75, 12], tLeaf), B([13.5, 12, 4, 15.5, 14.75, 12], tLeaf),
    B([2, 15, 2, 14, 16, 14], tMarble)], 12.5);
  const corinth = column('Columna corintia', [B([3.5, 10, 3.5, 12.5, 12, 12.5], tLeaf), B([2.5, 12, 2.5, 13.5, 14, 13.5], tLeaf), B([1.5, 14, 1.5, 14.5, 15, 14.5], tLeaf), B([1, 15, 1, 15, 16, 15], tMarble)], 10);

  // --- Materiales ---
  const travF = (x, y, a) => a.vary(sh([222, 206, 176], y % 8 === 7 ? 0.82 : (pixNoise(x, y, 91) > 0.86 ? 0.84 : 1)), 0.04);
  const brickF = (x, y, a) => { const row = y >> 1, off = (row & 1) * 4; return a.vary(y % 2 === 1 || (x + off) % 8 === 7 ? [206, 196, 176] : sh([176, 90, 60], pixNoise(x >> 3, row, 93) > 0.5 ? 1 : 0.92), 0.05); };
  const reticF = (x, y, a) => { const p = ((x + y) % 8 + 8) % 8, q = ((x - y) % 8 + 8) % 8; return a.vary(p === 0 || q === 0 ? [210, 200, 180] : sh([170, 160, 140], ((x + y) >> 3) & 1 ? 1 : 0.92), 0.05); };
  const mats = [['Travertino', travF, 'travertino'], ['Ladrillo romano', brickF, 'ladrillo romano'], ['Opus reticulatum', reticF, 'opus reticulatum']].map(([n, f, nm]) => {
    const mat = cube(n, T(f), { sound: 'stone' });
    const fam = family(mat, nm, { wall: true });
    return { mat, fam };
  });

  // --- Acueducto: tramo de 3 x 7 (pilar medio a cada lado; arco grande abajo, pequeño arriba y el canal encima) ---
  const tStoneR = T((x, y, a) => { const row = y >> 2, off = (row & 1) * 4; return a.vary(y % 4 === 3 || (x + off) % 8 === 7 ? [150, 140, 120] : [196, 184, 158], 0.05); });
  const aqPiece = piece('Pieza de acueducto', tStoneR);
  const aqueduct = maskFamily(3, 7, (X, Y) => {
    // Y desde arriba (0..112). Canal: las 6 primeras filas, con su hueco de agua en medio del fondo (aquí, de frente: lleno).
    if (Y < 8) return 'w';
    const pier = X < 7 || X >= 41;
    // Arco de arriba: medio punto de radio 17 con centro en Y = 30.
    if (Y < 46) { const d = Math.hypot(X + 0.5 - 24, Y + 0.5 - 30); return (Y + 0.5 > 30 ? Math.abs(X + 0.5 - 24) < 17 : d < 17) ? 0 : 'w'; }
    if (Y < 50) return 'w';
    // Arco de abajo: más grande (radio 17), con los pilares hasta el suelo.
    if (pier) return 'w';
    const d = Math.hypot(X + 0.5 - 24, Y + 0.5 - 68);
    return Y + 0.5 > 68 || d < 17 ? 0 : 'w';
  }, { w: {} });
  const aqKit = maskKit('Tramo de acueducto', aqueduct, aqPiece, tStoneR);

  // --- Teja romana ---
  const roof = roofMaterial('v12_teja_romana', 'teja romana', T((x, y, a) => { const c = x % 8, imbrex = c < 3; return a.vary(sh(imbrex ? [186, 96, 60] : [170, 84, 52], imbrex ? 1.1 - Math.abs(c - 1) * 0.08 : 0.9 + (y % 8 === 7 ? -0.15 : 0)), 0.05); }));

  // --- Pinturas y mosaicos ---
  const pomp = paint('Pintura pompeyana', (x, y, a) => (x === 1 || x === 14 || y === 1 || y === 14 ? a.vary([210, 170, 70], 0.04) : x === 0 || y === 0 || x === 15 || y === 15 ? a.vary([30, 24, 22], 0.04) : a.vary([156, 40, 34], 0.03)));
  const sectile = paint('Opus sectile', (x, y, a) => {
    const dx = Math.abs(x - 7.5), dy = Math.abs(y - 7.5);
    return a.vary(dx + dy < 4 ? [150, 60, 70] : dx + dy < 5 ? [240, 238, 230] : Math.max(dx, dy) < 7 ? [60, 110, 80] : [236, 220, 170], 0.03);
  }, 'floor');
  const guilloche = paint('Mosaico de nudos', (x, y, a) => {
    const s1 = Math.abs(y - 7.5 - 4 * Math.sin((x / 16) * Math.PI * 2)), s2 = Math.abs(y - 7.5 + 4 * Math.sin((x / 16) * Math.PI * 2));
    return a.vary(s1 < 1.4 ? [60, 90, 150] : s2 < 1.4 ? [176, 70, 50] : (x + y) % 2 ? [238, 234, 222] : [228, 224, 212], 0.03);
  }, 'floor');
  const dolphins = big('Mosaico de delfines', (a, X, Y) => {
    const sea = (X + Y) % 5 === 0 ? [70, 120, 170] : [90, 140, 190];
    const body = (cx, cy, s) => { const dx = (X - cx) * s, dy = Y - cy - 4 * Math.sin((X - cx) / 7); return Math.abs(dy) < 3 - Math.abs(dx) / 8 && Math.abs(dx) < 14; };
    if (body(16, 16, 1) || body(32, 34, -1)) return a.vary([60, 70, 90], 0.05);
    if (X < 2 || Y < 2 || X > 45 || Y > 45) return a.vary([30, 30, 34], 0.04);
    return a.vary(sea, 0.04);
  }, 'floor');
  const medusa = big('Mosaico de Medusa', (a, X, Y) => {
    const dx = X - 23.5, dy = Y - 23.5, r = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    if (r > 22) return a.vary([236, 232, 220], 0.03);
    if (r > 20) return a.vary([30, 30, 34], 0.04);
    if (r > 10 && Math.abs(Math.sin(ang * 9 + r * 0.5)) < 0.35) return a.vary([70, 110, 60], 0.05);   // serpientes
    if (r <= 10) { const eye = (Math.hypot(dx - 4, dy + 2) < 1.5 || Math.hypot(dx + 4, dy + 2) < 1.5); return a.vary(eye ? [30, 30, 34] : Math.abs(dy - 5) < 0.8 && Math.abs(dx) < 3 ? [150, 50, 50] : [214, 170, 130], 0.04); }
    return a.vary([226, 218, 196], 0.03);
  }, 'floor');

  // --- Termas y objetos ---
  const BR = [176, 90, 60], ST = [222, 206, 176], BRZ = [150, 110, 60];
  const hypo = defineModel('Hipocausto (pilas de ladrillo)', [[1, 0, 1, 5, 16, 5, BR], [11, 0, 1, 15, 16, 5, BR], [1, 0, 11, 5, 16, 15, BR], [11, 0, 11, 15, 16, 15, BR]], { round: true, sound: 'stone', canStay: solidBelow });
  BLOCKS[hypo].solid = true;
  const labrum = defineModel('Labrum de las termas', [[6, 0, 6, 10, 2, 10, MARBLE], [7, 2, 7, 9, 8, 9, MARBLE], [2, 8, 2, 14, 10, 14, MARBLE], [1, 10, 1, 15, 12, 15, MARBLE], [2.5, 11, 2.5, 13.5, 11.6, 13.5, [90, 150, 200]]], { round: true, sound: 'stone', canStay: solidBelow });
  const amphora = defineModel('Ánfora', [[7, 0, 7, 9, 2, 9, [180, 100, 66]], [5, 2, 5, 11, 9, 11, [190, 108, 70]], [6, 9, 6, 10, 12, 10, [180, 100, 66]], [7, 12, 7, 9, 15, 9, [180, 100, 66]], [4, 11, 7.5, 6, 14, 8.5, [170, 94, 62]], [10, 11, 7.5, 12, 14, 8.5, [170, 94, 62]]], { round: true, sound: 'stone', canStay: solidBelow });
  const tric = defineModel('Triclinio', [[0, 0, 2, 2, 5, 14, [110, 70, 44]], [14, 0, 2, 16, 5, 14, [110, 70, 44]], [0, 5, 1, 16, 8, 15, [160, 40, 40]], [0, 8, 1, 3, 11, 15, [150, 36, 36]]], { sound: 'wood', canStay: solidBelow });
  const tripod = defineModel('Trípode de bronce con fuego', [[3, 0, 3, 4, 10, 4, BRZ], [12, 0, 3, 13, 10, 4, BRZ], [7.5, 0, 12, 8.5, 10, 13, BRZ], [3, 10, 3, 13, 12, 13, BRZ], [4, 12, 4, 12, 13, 12, [255, 160, 60]]],
    { round: true, light: 14, lightColor: LIGHT_TINT.calida, sound: 'metal', canStay: solidBelow });
  const bust = defineModel('Busto romano', [[4, 0, 4, 12, 8, 12, ST], [5, 8, 5, 11, 10, 11, MARBLE], [3, 10, 5, 13, 12, 11, MARBLE], [6, 12, 6, 10, 16, 10, MARBLE]], { sound: 'stone', canStay: solidBelow });

  // --- Menú ---
  add('Arquitectura', 'Columnas', [doric, ionic, corinth]);
  add('Arquitectura', 'Arcos y bóvedas', [aqKit]);
  add('Construcción', 'Piedra y roca', [mats[0].mat, mats[2].mat]);
  add('Construcción', 'Ladrillo', [mats[1].mat]);
  add('Formas', 'Escaleras', mats.map((m) => m.fam.stairs));
  add('Formas', 'Losas', mats.map((m) => m.fam.slab));
  add('Formas', 'Muros', mats.map((m) => m.fam.wall));
  add('Tejados', 'Teja romana', roof.items, 'Chimeneas');
  add('Pinturas', 'Revestimientos', [pomp]);
  add('Pinturas', 'Suelos', [sectile, guilloche]);
  add('Pinturas', 'Motivos grandes', [dolphins, medusa]);
  add('Muebles', 'Camas, cocina y baño', [hypo, labrum]);
  add('Muebles', 'Sillas y bancos', [tric]);
  add('Muebles', 'Más del interior', [amphora]);
  add('Luces', 'Antorchas, velas y fuego', [tripod]);
  add('Adornos', 'Adornos', [bust]);
}

// ---------- Estilo mediterráneo ----------
// Cal blanca y piedra seca (con escaleras, losas y muros: el pretil de los tejados planos); pinturas de encalado, zócalos
// azul y ocre y azulejo de mar; suelos de baldosa de barro y chokláki (guijarros blancos y negros en ondas); puertas de
// lamas azul y verde; maceta de pared con geranios, cañizo (para sombrajos y pérgolas) y pozo encalado. Para las cúpulas
// azules, una cúpula para pintar con pintura azul.
const MED12 = {};
{
  const { T, sh, paint, add, door } = ST12;
  const WHITE = [244, 242, 234];
  const calF = (x, y, a) => a.vary(sh(WHITE, pixNoise(x, y, 101) > 0.85 ? 0.95 : pixNoise(x >> 1, y >> 1, 102) < 0.12 ? 0.97 : 1), 0.015);
  const dryF = (x, y, a) => {
    // Piedras planas apiladas sin argamasa: filas de alto variable, con sombra entre piedras.
    const row = Math.floor((y + (pixNoise(x >> 2, 0, 103) * 2 | 0)) / 4), seam = (x + row * 5) % 7 === 0;
    const gap = (y + (pixNoise(x >> 2, 0, 103) * 2 | 0)) % 4 === 0 || seam;
    return a.vary(gap ? [70, 64, 56] : sh([176, 164, 144], 0.9 + pixNoise(row, x >> 3, 104) * 0.2), 0.06);
  };
  const mats = [['Cal blanca', calF, 'cal blanca'], ['Piedra seca', dryF, 'piedra seca']].map(([n, f, nm]) => {
    const mat = cube(n, T(f), { sound: 'stone' });
    return { mat, fam: family(mat, nm, { wall: true }) };
  });
  // --- Pinturas ---
  const BLUE = [40, 90, 170], OCHRE = [210, 150, 60];
  const enc = paint('Encalado', calF);
  const zoc = (c) => (x, y, a) => (y >= 8 ? a.vary(c, 0.03) : y === 7 ? a.vary(sh(c, 0.8), 0.03) : calF(x, y, a));
  const zocBlue = paint('Zócalo azul encalado', zoc(BLUE)), zocOchre = paint('Zócalo ocre encalado', zoc(OCHRE));
  const sea = paint('Azulejo de mar', (x, y, a) => {
    const u = x % 8, v = y % 8, wave = Math.abs(v - 4 - 1.5 * Math.sin(((x + (y >> 3) * 4) / 8) * Math.PI * 2)) < 0.9;
    return a.vary(u === 0 || v === 0 ? [210, 214, 220] : wave ? BLUE : [236, 240, 244], 0.02);
  });
  const barro = paint('Baldosa de barro', (x, y, a) => a.vary(x % 8 === 7 || y % 8 === 7 ? [150, 120, 100] : sh([186, 104, 64], 0.94 + (((x >> 3) + (y >> 3)) & 1) * 0.08), 0.06), 'floor');
  const chok = paint('Chokláki', (x, y, a) => {
    const band = Math.floor((y + 3 * Math.sin(x / 3)) / 4) & 1, gap = (x * 7 + y * 3) % 5 === 0;
    return a.vary(gap ? [150, 140, 124] : band ? [236, 232, 222] : [40, 40, 44], 0.07);
  }, 'floor');
  // --- Puertas de lamas ---
  const louver = (c, part) => T((x, y, a) => {
    const frame = x <= 1 || x >= 14 || (part === 'up' && y <= 1) || (part === 'low' && y >= 14) || x === 7 || x === 8;
    return a.vary(sh(c, frame ? 0.92 : y % 3 === 0 ? 0.75 : 1.05), 0.04);
  });
  const doors = [['azul', BLUE], ['verde', [50, 120, 80]]].map(([n, c]) => door('Puerta de lamas ' + n, louver(c, 'low'), louver(c, 'up'), louver(c, 'mid'), { sound: 'wood', fill: 10 }));
  // --- Maceta de pared con geranios, cañizo y pozo ---
  const pot = defineModel('Maceta de pared con geranios', [[3, 2, 0, 13, 8, 6, [190, 100, 60]], [2.5, 7, 0, 13.5, 8, 6.5, [176, 92, 56]], [4, 8, 1, 12, 11, 6, [60, 120, 50]],
    [3, 10, 1, 6, 13, 5, [220, 40, 50]], [7, 11, 2, 10, 14, 6, [230, 60, 70]], [10.5, 10, 1, 13, 12.5, 5, [210, 30, 50]], [5, 11, 4, 8, 13, 7, [70, 130, 56]]], { wall: true, sound: 'stone' });
  const tReed = T((x, y, a) => a.vary(sh([206, 184, 120], x % 2 ? 0.9 : 1.04), 0.05));
  const reed = newIds(2);
  for (let s = 0; s < 2; s++) defBlock(reed + s, 'Cañizo', tReed, { shape: 'boxes', boxes: [box(s ? [0, 15, 0, 16, 16, 16] : [0, 0, 0, 16, 1, 16])], opaque: false, blocksLight: false, cullSelf: false, sound: 'grass', item: reed,
    place: (c) => reed + (c.upper ? 1 : 0) });
  const C = [244, 242, 234], ST = [150, 140, 124];
  const well = defineModel('Pozo encalado', [[1, 0, 1, 15, 8, 3, C], [1, 0, 13, 15, 8, 15, C], [1, 0, 3, 3, 8, 13, C], [13, 0, 3, 15, 8, 13, C], [3, 0, 3, 13, 1, 13, [40, 70, 110]],
    [2, 8, 7, 3, 15, 9, ST], [13, 8, 7, 14, 15, 9, ST], [2, 14, 7.5, 14, 15, 8.5, ST], [7, 9, 7, 9, 12, 9, [120, 80, 50]]], { round: true, sound: 'stone', canStay: solidBelow });
  BLOCKS[well].solid = true;
  // --- Menú ---
  add('Construcción', 'Más materiales', [mats[0].mat]);
  add('Construcción', 'Piedra y roca', [mats[1].mat]);
  add('Formas', 'Escaleras', mats.map((m) => m.fam.stairs));
  add('Formas', 'Losas', mats.map((m) => m.fam.slab));
  add('Formas', 'Muros', mats.map((m) => m.fam.wall));
  add('Formas', 'Otras formas', [reed]);
  add('Pinturas', 'Pinturas', [enc, zocBlue, zocOchre]);
  add('Pinturas', 'Revestimientos', [sea]);
  add('Pinturas', 'Suelos', [barro, chok]);
  add('Puertas y ventanas', 'Puertas', doors);
  add('Naturaleza', 'Plantas de maceta', [pot]);
  add('Ciudad', 'Mobiliario de parque', [well]);
}

// ---------- Estilo nórdico ----------
// Madera alquitranada (con escaleras, losas y muros); tejado de tejas de madera (escamas) y tejado de turba (con su
// hierba), con todas las piezas; cabeza de dragón tallada para los hastiales; puerta tallada; talla de lacería nórdica y
// nudo nórdico grande; galería de arcos de madera de un clic (como la de las iglesias de madera); alfombra de piel,
// escudo pintado, piedra rúnica y banco tallado.
const NOR12 = {};
{
  const { T, sh, paint, big, add, maskFamily, maskKit, piece, roofMaterial, door } = ST12;
  const TAR = [62, 44, 32], WOOD = [130, 92, 58];
  const tarF = (x, y, a) => a.vary(sh(TAR, x % 4 === 3 ? 0.7 : 1 + ((y * 3 + x * 5) % 11 === 0 ? 0.12 : 0)), 0.05);
  const tarMat = cube('Madera alquitranada', T(tarF), { sound: 'wood' });
  const tarFam = family(tarMat, 'madera alquitranada', { wall: true });
  BLOCKS[tarFam.stairs].sound = BLOCKS[tarFam.slab].sound = BLOCKS[tarFam.wall].sound = 'wood';
  // --- Tejados ---
  const shingle = roofMaterial('v12_tejas_madera', 'tejas de madera', T((x, y, a) => {
    const row = y >> 2, cx = (x + (row & 1) * 2) % 4, d = Math.hypot(cx - 1.5, (y % 4) - 0.5);
    return a.vary(sh([96, 66, 42], d > 1.9 ? 0.65 : 1.05 - d * 0.08), 0.05);
  }), 'wood');
  const turf = roofMaterial('v12_turba', 'turba', T((x, y, a) => {
    const n = pixNoise(x, y, 111), blade = pixNoise(x, y >> 1, 112) > 0.55;
    return a.vary(blade ? sh([84, 140, 56], 0.85 + n * 0.3) : sh([96, 72, 46], 0.9 + n * 0.2), 0.06);
  }), 'grass');
  // --- Cabeza de dragón (remate de hastial, mira hacia fuera) ---
  const DR = [70, 48, 34];
  const dragon = defineModel('Cabeza de dragón tallada', [[7, 0, 6, 9, 6, 10, DR], [7, 6, 5, 9, 9, 9, DR], [7, 9, 2, 9, 12, 7, DR], [7, 11, 0, 9, 13, 3, DR], [6.5, 12, 1, 9.5, 14, 2, [60, 40, 28]],
    [7, 13, 2.5, 9, 15, 4, DR], [7.5, 8, 6, 8.5, 9, 9, [200, 160, 60]]], { sound: 'wood', canStay: solidBelow });
  // --- Puerta tallada ---
  const dPart = (part) => T((x, y, a) => {
    const frame = x <= 1 || x >= 14 || (part === 'up' && y <= 1) || (part === 'low' && y >= 14);
    if (frame) return a.vary(sh(WOOD, 0.8), 0.05);
    const knot = Math.abs(((x + y) % 6) - 3) < 1 || Math.abs(((x - y + 24) % 6) - 3) < 1;
    return a.vary(sh(WOOD, knot ? 0.78 : 1.02), 0.05);
  });
  const nDoor = door('Puerta tallada nórdica', dPart('low'), dPart('up'), dPart('mid'), { sound: 'wood', fill: 10 });
  // --- Pinturas ---
  const carve = paint('Talla de lacería nórdica', (x, y, a) => {
    const s1 = Math.abs(y - 7.5 - 4.5 * Math.sin((x / 16) * Math.PI * 2)) < 1.3, s2 = Math.abs(y - 7.5 + 4.5 * Math.sin((x / 16) * Math.PI * 2)) < 1.3;
    const over = ((x >> 2) & 1) ? s1 : s2;
    return a.vary(sh(WOOD, over ? 1.15 : s1 || s2 ? 0.95 : 0.72), 0.04);
  });
  const knot = big('Nudo nórdico', (a, X, Y) => {
    const dx = X - 23.5, dy = Y - 23.5, r = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    const band = Math.abs(r - 13 - 5 * Math.cos(ang * 3)) < 2.2, ring = Math.abs(r - 20) < 1.4;
    return a.vary(band ? [214, 176, 80] : ring ? [170, 50, 40] : [40, 34, 32], 0.05);
  });
  // --- Galería de arcos de madera (3 x 2: postes a los lados, arquito de medio punto y la viga arriba) ---
  const tWood = T((x, y, a) => a.vary(sh(WOOD, x % 4 === 3 ? 0.82 : 1), 0.05));
  const galPiece = piece('Pieza de galería de madera', tWood, { sound: 'wood' });
  const gallery = maskFamily(3, 2, (X, Y) => {
    if (Y < 5) return 'w';                                   // viga
    if (X < 3 || X >= 45) return 'p';                        // medio poste a cada lado (dos tramos hacen uno entero)
    const d = Math.hypot(X + 0.5 - 24, Y + 0.5 - 26);
    if (Y + 0.5 < 26 && d >= 20 && d < 23) return 'w';       // el arquito
    return 0;
  }, { w: { z: [5, 11] }, p: { z: [6, 10] } });
  const galKit = maskKit('Tramo de galería de madera', gallery, galPiece, tWood);
  // --- Objetos ---
  const rug = defineModel('Alfombra de piel', [[1, 0, 2, 15, 0.6, 14, [200, 190, 170]], [0, 0, 5, 1, 0.6, 11, [190, 178, 156]], [15, 0, 5, 16, 0.6, 11, [190, 178, 156]], [5, 0, 0, 11, 0.6, 2, [190, 178, 156]]],
    { round: true, sound: 'cloth', canStay: solidBelow });
  BLOCKS[rug].solid = false;
  const shield = defineModel('Escudo nórdico pintado', [[1, 1, 0, 15, 15, 1, [170, 40, 36]], [7, 1, 0, 9, 15, 1.2, [230, 210, 160]], [1, 7, 0, 15, 9, 1.2, [230, 210, 160]], [6, 6, 0, 10, 10, 2, [130, 130, 140]]], { wall: true, sound: 'wood' });
  const tRune = T((x, y, a) => { const rune = (x === 7 && y > 2 && y < 13) || (Math.abs(x - 7 - (y - 3) * 0.5) < 0.6 && y < 8) || (Math.abs(x - 7 + (y - 8) * 0.5) < 0.6 && y >= 8 && y < 13); return a.vary(rune ? [150, 40, 30] : sh([130, 128, 120], pixNoise(x, y, 121) > 0.8 ? 1.1 : 1), 0.05); });
  const runestone = cube('Piedra rúnica', tRune, { shape: 'boxes', boxes: [box([3, 0, 5, 13, 12, 11]), box([4, 12, 5.5, 12, 15, 10.5]), box([5.5, 15, 6, 10.5, 16, 10])], opaque: false, cullSelf: false, sound: 'stone', canStay: solidBelow });
  const bench = defineModel('Banco tallado nórdico', [[0, 0, 4, 2, 6, 12, WOOD], [14, 0, 4, 16, 6, 12, WOOD], [0, 6, 3, 16, 8, 13, WOOD], [0, 8, 11, 16, 14, 13, sh(WOOD, 0.85)], [0, 13, 10, 2, 16, 13, [70, 48, 34]], [14, 13, 10, 16, 16, 13, [70, 48, 34]]], { sound: 'wood', canStay: solidBelow });
  // --- Menú ---
  add('Construcción', 'Madera', [tarMat]);
  add('Formas', 'Escaleras', [tarFam.stairs]);
  add('Formas', 'Losas', [tarFam.slab]);
  add('Formas', 'Muros', [tarFam.wall]);
  add('Tejados', 'Tejas de madera', shingle.items, 'Chimeneas');
  add('Tejados', 'Turba', turf.items, 'Chimeneas');
  add('Tejados', 'Remates', [dragon]);
  add('Puertas y ventanas', 'Puertas', [nDoor]);
  add('Pinturas', 'Revestimientos', [carve]);
  add('Pinturas', 'Motivos grandes', [knot]);
  add('Arquitectura', 'Arcos y bóvedas', [galKit]);
  add('Muebles', 'Alfombras', [rug]);
  add('Muebles', 'Sillas y bancos', [bench]);
  add('Adornos', 'Escudos', [shield]);
  add('Adornos', 'Adornos', [runestone]);
}

// ---------- Jardines ----------
// Parterre bordado (motivo grande de suelo: volutas de boj sobre grava) y grava de jardín; nenúfares con flor (se ponen
// sobre el agua, como el nenúfar); pérgolas de madera y blanca (el emparrado de arriba: sobre postes o columnas). El
// laberinto de setos se hace con la herramienta (Más herramientas → Jardín: mazeTool, en game.js) y el borde curvo de un
// estanque, con la de curvas (una torre de un bloque de alto).
const GAR12 = {};
{
  const { T, sh, paint, big, add } = ST12;
  const GRAVEL = [214, 204, 180], BOX = [44, 92, 40];
  const gravelF = (x, y, a) => a.vary(sh(GRAVEL, pixNoise(x, y, 131) > 0.75 ? 0.86 : pixNoise(x, y, 132) > 0.85 ? 1.08 : 1), 0.05);
  const gravel = paint('Grava de jardín', gravelF, 'floor');
  const parterre = big('Parterre bordado', (a, X, Y) => {
    const dx = X - 23.5, dy = Y - 23.5, r = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    // Volutas: una espiral en cada cuarto y un rombo en medio, de boj recortado (verde oscuro) con un filo de flores rojas.
    const spiral = (cx, cy, s) => { const ex = X - cx, ey = Y - cy, rr = Math.hypot(ex, ey), t = Math.atan2(ey, ex) * s; return rr < 9 && Math.abs(((rr - t * 1.6) % 5 + 5) % 5 - 2.5) < 1.1; };
    const leaf = spiral(12, 12, 1) || spiral(36, 12, -1) || spiral(12, 36, -1) || spiral(36, 36, 1);
    const center = Math.abs(dx) + Math.abs(dy) < 7 && Math.abs(dx) + Math.abs(dy) > 4.5;
    const frame = X < 2 || Y < 2 || X > 45 || Y > 45;
    if (frame) return a.vary(BOX, 0.06);
    if (leaf || center) return a.vary(sh(BOX, 0.95 + pixNoise(X, Y, 133) * 0.15), 0.05);
    if (r < 2) return a.vary([200, 50, 60], 0.06);
    return gravelF(X & 15, Y & 15, a);
  }, 'floor');
  // Nenúfares con flor: como el nenúfar (se ponen sobre el agua), con la flor encima.
  const LILY = BLOCKS.findIndex((d) => d && d.name === 'Nenúfar');
  const lilies = [['rosa', [236, 140, 170]], ['blanca', [246, 244, 236]]].map(([n, c]) => {
    const src = BLOCKS[LILY], tPetal = T((x, y, a) => a.vary(c, 0.05)), tCore = T((x, y, a) => a.vary([240, 200, 60], 0.05));
    const id = cube('Nenúfar con flor ' + n, src.tex[0], { shape: 'boxes', boxes: [...(src.boxes || [box([0, 0, 0, 16, 0.5, 16])]),
      Object.assign(box([5, 0.5, 5, 11, 2, 11]), { t: tPetal }), Object.assign(box([6, 2, 6, 10, 3.5, 10]), { t: tPetal }), Object.assign(box([7, 3.5, 7, 9, 4, 9]), { t: tCore })],
      opaque: false, blocksLight: false, cullSelf: false, sound: 'grass', solid: src.solid, canStay: src.canStay, place: src.place });
    BLOCKS[id].tex = src.tex.slice();
    return id;
  });
  // Pérgolas: vigas cruzadas arriba del bloque (las de abajo a lo largo de x, las de encima a lo largo de z).
  const pergola = (name, c) => {
    const t = T((x, y, a) => a.vary(sh(c, x % 4 === 3 ? 0.88 : 1), 0.04));
    const boxes = [];
    for (const z of [1, 7, 13]) boxes.push(box([0, 12, z, 16, 14, z + 2]));
    for (const x of [3, 11]) boxes.push(box([x, 14, 0, x + 2, 16, 16]));
    return cube(name, t, { shape: 'boxes', boxes, opaque: false, blocksLight: false, cullSelf: false, sound: 'wood' });
  };
  const pergolas = [pergola('Pérgola de madera', [140, 100, 62]), pergola('Pérgola blanca', [236, 234, 228])];
  add('Pinturas', 'Suelos', [gravel]);
  add('Pinturas', 'Motivos grandes', [parterre]);
  add('Naturaleza', 'Agua y líquidos', lilies);
  add('Formas', 'Vigas y postes', pergolas);
}

// ---------- Interior ----------
// Chimeneas de salón de mármol blanco y de piedra (con fuego que se enciende y apaga con clic derecho, como la hoguera:
// alumbra, crepita y echa humo por el conducto de encima); hammam (banco de mármol, pila de abluciones y suelo de mármol
// del hammam; para el techo, la cúpula de baño con lucernarios); relojes de pared y de pie; espejos de marco dorado y
// veneciano; lámparas de pie de bronce y blanca.
const INT12 = {};
{
  const { T, sh, paint, add } = ST12;
  const rotB = (b, n) => { let [x0, y0, z0, x1, y1, z1] = b; for (let i = 0; i < n; i++) { const p = [16 - z0, x0, 16 - z1, x1]; x0 = Math.min(p[0], p[2]); x1 = Math.max(p[0], p[2]); z0 = Math.min(p[1], p[3]); z1 = Math.max(p[1], p[3]); } return [x0, y0, z0, x1, y1, z1]; };
  const tSoot = T((x, y, a) => a.vary([40, 34, 30], 0.08));
  // --- Chimeneas de salón: la boca, hacia quien la pone ---
  const fireplace = (name, matT) => {
    const base = newIds(8);
    // Mirando a -z (la boca en z = 0): laterales, fondo (tiznado), repisa y campana. Las piezas se meten unas en otras (no
    // se tocan justo en el mismo plano: parpadearía).
    const parts = [[0.25, 0, 2, 3, 11, 12.5, 'm'], [13, 0, 2, 15.75, 11, 12.5, 'm'], [0.5, 0.0625, 12, 15.5, 10.75, 16, 's'],
      [0, 10.5, 1, 16, 12.5, 15.75, 'm'], [0.5, 12, 3, 15.5, 16, 15.5, 'm']];
    for (let d = 0; d < 4; d++) for (let lit = 0; lit < 2; lit++) {
      const id = base + d * 2 + lit, rot = (d + 2) % 4;
      const [bx, bz] = [[0, 0.15], [-0.15, 0], [0, -0.15], [0.15, 0]][rot];
      defBlock(id, name, matT, { shape: 'boxes', boxes: parts.map((p) => Object.assign(box(rotB(p.slice(0, 6), rot)), p[6] === 's' ? { t: tSoot } : {})),
        opaque: false, blocksLight: false, cullSelf: false, sound: 'stone', item: base, interact: 'campfire', fireToggle: { lit: base + d * 2, out: base + d * 2 + 1 },
        light: lit === 0 ? 14 : 0, emitter: lit === 0 ? 'campfire' : undefined,
        innerCross: lit === 0 ? { tile: T_FIRE_ANIM, y0: 0.06, h: 0.55, w: 0.6, ox: bx, oz: bz } : null,
        place: (c) => base + ((dirFromLook(c.look.x, c.look.z) + 2) % 4) * 2, rotate: (i) => base + ((((i - base) >> 1) + 1) % 4) * 2 + ((i - base) & 1) });
    }
    return base;
  };
  const tWhite = T((x, y, a) => a.vary(sh([238, 236, 230], Math.abs(Math.sin(x * 0.6 + y * 0.3 + Math.sin(y * 0.4))) < 0.07 ? 0.86 : 1), 0.02));
  const tStoneF = T((x, y, a) => { const row = y >> 2, off = (row & 1) * 4; return a.vary(y % 4 === 3 || (x + off) % 8 === 7 ? [120, 110, 96] : [176, 164, 144], 0.05); });
  const fps = [fireplace('Chimenea de salón de mármol', tWhite), fireplace('Chimenea de salón de piedra', tStoneF)];
  // --- Hammam ---
  const MAR = [232, 230, 224], BRZ = [176, 130, 70];
  const hamBench = cube('Banco de mármol del hammam', tWhite, { shape: 'boxes', boxes: [box([0, 0, 0, 16, 7, 16]), box([0, 7, 0, 16, 8, 2])], opaque: false, cullSelf: false, sound: 'stone' });
  const basin = defineModel('Pila de abluciones', [[2, 3, 0, 14, 4, 7, MAR], [2.5, 4, 0, 13.5, 7, 7, MAR], [3.5, 5, 1, 12.5, 7.01, 6, [120, 170, 210]], [7, 10, 0, 9, 11, 3, BRZ], [7.5, 8.5, 2, 8.5, 10, 3, BRZ], [6, 11, 0, 10, 14, 1, MAR]],
    { wall: true, sound: 'stone' });
  const hamFloor = paint('Mármol del hammam', (x, y, a) => {
    const u = x % 8, v = y % 8, hex = Math.abs(u - 3.5) + Math.abs(v - 3.5) * 0.6 < 3.6;
    return a.vary(u === 7 || v === 7 ? [170, 170, 172] : hex ? [236, 236, 232] : [200, 200, 204], 0.02);
  }, 'floor');
  // --- Relojes, espejos y lámparas de pie ---
  const GOLD = [214, 176, 80], WD = [96, 62, 38], FACE = [244, 240, 226], HAND = [30, 30, 34];
  const wallClock = defineModel('Reloj de pared', [[3, 3, 0, 13, 13, 1, GOLD], [4, 4, 0, 12, 12, 1.4, FACE],
    [7.5, 11, 0, 8.5, 11.8, 1.5, HAND], [11, 7.5, 0, 11.8, 8.5, 1.5, HAND], [7.5, 4.2, 0, 8.5, 5, 1.5, HAND], [4.2, 7.5, 0, 5, 8.5, 1.5, HAND]], { wall: true, sound: 'wood' });
  const grandfather = defineModel('Reloj de pie', [[3, 0, 4, 13, 16, 12, WD], [4, 11, 3.6, 12, 15, 4, FACE],
    [5, 2, 3.6, 11, 10, 4, [150, 170, 180]]], { sound: 'wood', canStay: solidBelow });
  const MIRROR = [196, 208, 220];
  const mirrorGold = defineModel('Espejo de marco dorado', [[2, 1, 0, 14, 15, 1, GOLD], [3.5, 2.5, 0, 12.5, 13.5, 1.3, MIRROR], [6, 15, 0, 10, 16, 1, GOLD], [1, 6, 0, 2, 10, 1, GOLD], [14, 6, 0, 15, 10, 1, GOLD]], { wall: true, sound: 'glass' });
  const mirrorVen = defineModel('Espejo veneciano', [[2, 1, 0, 14, 15, 0.8, [150, 180, 210]], [3.5, 2.5, 0, 12.5, 13.5, 1.2, MIRROR], [5, 15, 0, 11, 16, 0.8, [150, 180, 210]], [7, 0, 0, 9, 1, 0.8, [150, 180, 210]]], { wall: true, sound: 'glass' });
  const floorLamp = (name, pole, shade) => defineModel(name, [[5, 0, 5, 11, 1, 11, pole], [7.5, 1, 7.5, 8.5, 11, 8.5, pole], [4, 11, 4, 12, 15, 12, shade], [5, 15, 5, 11, 15.5, 11, shade]],
    { round: true, light: 13, lightColor: LIGHT_TINT.calida, sound: 'metal', canStay: solidBelow });
  const lamps = [floorLamp('Lámpara de pie de bronce', BRZ, [236, 220, 180]), floorLamp('Lámpara de pie blanca', [236, 236, 232], [244, 240, 230])];
  // --- Menú ---
  add('Luces', 'Antorchas, velas y fuego', fps);
  add('Luces', 'Lámparas y faroles', lamps);
  add('Muebles', 'Camas, cocina y baño', [hamBench, basin]);
  add('Pinturas', 'Suelos', [hamFloor]);
  add('Adornos', 'Adornos', [wallClock, grandfather, mirrorGold, mirrorVen]);
}

// ---------- Retoques ----------
// - Barrotes de hierro y barandilla de forja modernista en 3D: barrotes redondos de verdad (y, en la modernista, las
//   curvas de forja hechas de piezas) con pasamanos arriba y abajo, en vez de un panel plano dibujado. Se unen igual que
//   antes (con paneles, barrotes y bloques enteros de al lado).
// - Linterna de cúpula en dos piezas que se pintan por separado: cuerpo (pilares, arcos y cornisa) y tejadillo; las dos
//   bajan hasta tocar lo de debajo. La linterna grande de 2 x 2 ya va por pisos (abajo el cuerpo, arriba el tejadillo).
// - Del menú se quitan las cúpulas de cada material y sus linternas (las cúpulas para pintar hacen lo mismo con los
//   revestimientos de tejado) y la linterna blanca de una pieza. Los bloques siguen existiendo (hiddenItem).
{
  const rotB = (b, n) => { let [x0, y0, z0, x1, y1, z1] = b; for (let i = 0; i < n; i++) { const p = [16 - z0, x0, 16 - z1, x1]; x0 = Math.min(p[0], p[2]); x1 = Math.max(p[0], p[2]); z0 = Math.min(p[1], p[3]); z1 = Math.max(p[1], p[3]); } return [x0, y0, z0, x1, y1, z1]; };
  // Brazo hacia -z (del centro al borde z = 0): pasamanos arriba y abajo, y lo de en medio (barrotes o curvas).
  const barArm = (style) => {
    const out = [[7.25, 0, 0, 8.75, 1.5, 8], [7.25, 14.5, 0, 8.75, 16, 8]];
    if (style === 'bars') for (const z of [2, 6]) out.push([7.3, 1.5, z - 0.7, 8.7, 14.5, z + 0.7]);
    else {
      out.push([7.3, 1.5, 0.6, 8.7, 14.5, 1.9]);   // un barrote cerca del borde y una curva en S entre los dos pasamanos
      for (let k = 0; k < 13; k++) { const y = 1.5 + k, zc = 4.5 + 2.6 * Math.sin((k / 13) * Math.PI * 2); out.push([7.4, y, zc - 0.6, 8.6, y + 1, zc + 0.6]); }
    }
    return out;
  };
  const barShapes = (style) => {
    const arm = barArm(style), post = [7, 0, 7, 9, 16, 9];
    return Array.from({ length: 16 }, (_, m) => {
      const boxes = [box(post)];   // (suelto: solo el poste, como los paneles de siempre)
      for (let d = 0; d < 4; d++) if (m & (1 << d)) for (const b of arm) boxes.push(box(rotB(b, d)));
      return boxes;
    });
  };
  const reshape = (id, style, color) => {
    const d = BLOCKS[id], shapes = barShapes(style), group = d.connect;
    const tile = newTile((a, t) => a.metal(t, color));
    d.tex = Array(6).fill(tile);
    d.boxes = shapes[0b1010];
    d.itemBoxes = shapes[0b1010];
    d.shapeFn = (get, x, y, z) => {
      let mask = 0;
      for (let k = 0; k < 4; k++) {
        const nid = get(x + DIR_XZ[k][0], y, z + DIR_XZ[k][1]), n = BLOCKS[nid];
        if (!gateJoins(nid, k)) continue;
        if (n.connect === group || n.joinAll || (n.shape === 'cube' && n.opaque && n.solid)) mask |= 1 << k;
        else if (postInset(nid, k) !== null) mask |= 1 << k;   // (los postes de las verjas de lanzas, etc., como en defConnected)
      }
      return shapes[mask];
    };
    d.flatIcon = false;
  };
  reshape(B.IRON_BARS, 'bars', [92, 94, 100]);
  reshape(BLOCKS.findIndex((x) => x && x.name === 'Barandilla de forja modernista'), 'forja', [44, 44, 50]);

  // --- Linterna de cúpula en dos piezas, para pintar (blanca, de enlucido) ---
  const tex = BLOCKS[BLOCKS.findIndex((x) => x && x.name === 'Enlucido blanco')].tex;
  const B16 = (a) => ({ b: a.map((v) => v / 16), skip: -1 });
  const lanternBody = cube('Cuerpo de linterna de cúpula', 0, { shape: 'boxes', opaque: false, cullSelf: false, sound: 'stone', domeAt: true, boxes: [
    B16([3, 0, 3, 13, 1.5, 13]), B16([3, 1.5, 3, 5, 12, 5]), B16([11, 1.5, 3, 13, 12, 5]), B16([3, 1.5, 11, 5, 12, 13]), B16([11, 1.5, 11, 13, 12, 13]),
    B16([3, 10, 5, 13, 12, 11]), B16([5, 10, 3, 11, 12, 13]), B16([2.5, 12, 2.5, 13.5, 14, 13.5]), B16([3.5, 14, 3.5, 12.5, 16, 12.5])] });
  const lanternCap = cube('Tejadillo de linterna de cúpula', 0, { shape: 'boxes', opaque: false, cullSelf: false, sound: 'stone', domeAt: true, boxes: [
    B16([2.5, 0, 2.5, 13.5, 2, 13.5]), B16([3.5, 2, 3.5, 12.5, 4, 12.5]), B16([5, 4, 5, 11, 6.5, 11]), B16([6.5, 6.5, 6.5, 9.5, 9, 9.5]), B16([7, 9, 7, 9, 11, 9]), B16([7.5, 11, 7.5, 8.5, 15, 8.5])] });
  for (const id of [lanternBody, lanternCap]) BLOCKS[id].tex = tex.slice();
  // Las piezas de la grande, también para pintar (cada una entera: abajo el cuerpo, arriba el tejadillo).
  for (const d of BLOCKS) if (d && d.name === 'Pieza de linterna grande blanca') d.domeAt = true;

  // --- Columnas pintables (nazarí, pareadas, califales, romanas, inclinada y de fundición): como las cúpulas, un clic pinta
  // la columna entera (todas sus caras, sin rayas) y, agachado, toda la columna apilada ---
  for (const d of BLOCKS) if (d && d.id && (d.romColumn || d.andColumn || d.ghColumn || d.name === 'Columna inclinada de piedra tosca')) { d.domeAt = true; PAINTABLE_CACHE[d.id] = 0; }

  // --- Menú: fuera las cúpulas de material y las linternas de una pieza; dentro, la linterna en dos piezas ---
  const hide = new Set([...DOME11.mats.flatMap((m) => [...m.domes, ...m.halves, m.lantern]), DOME12.lanterns[0]]);
  for (const id of hide) BLOCKS[id].hiddenItem = true;
  for (const t of INVENTORY_TABS) {
    if (!t.groups) continue;
    for (const g of t.groups) g.items = g.items.filter((id) => !hide.has(id));
    t.groups = t.groups.filter((g) => g.items.length);
    t.items = t.groups.flatMap((g) => g.items);
  }
  ST12.add('Arquitectura', 'Linternas de cúpula', [lanternBody, lanternCap]);
  // (la grande, detrás de las dos piezas)
  const ar = INVENTORY_TABS.find((x) => x.name === 'Arquitectura'), lg = ar && ar.groups.find((g) => g.name === 'Linternas de cúpula');
  if (lg) { lg.items = [lanternBody, lanternCap, ...lg.items.filter((id) => id !== lanternBody && id !== lanternCap)]; ar.items = ar.groups.flatMap((g) => g.items); }
}

// ---------- Barandillas modernista, japonesa, de metal y negra: valla y barandilla ----------
// Las de siempre de esos estilos van por el centro del bloque y se unen con las de al lado: son vallas (y se llaman
// así: verja de forja modernista, valla japonesa roja, valla de metal, valla negra). Además, de cada estilo, una
// barandilla de verdad que funciona como las de hierro (blocks-v10.js, con su diseño: SPEAR10.looks): la recta, en el
// borde del bloque hacia el que miras, con sus esquinas (curva o pilar, clic derecho), U y cerradas; y la de escalera,
// que sigue la escalera, va al lado que da al vacío y empalma con la recta del rellano a la misma altura. En el menú,
// detrás de su valla: la recta y la de escalera.
{
  // Diseños. Referencia: a lo largo de x, línea en z = 1,5; alturas sobre el suelo. Los pilares, de px a px + 2,5.
  const bar = (c, y0, y1, w = 0.5) => [c - w, y0, 1.5 - w, c + w, y1, 1.5 + w];
  const fits = (c, w, u0, u1) => c - w - 0.2 > u0 && c + w + 0.2 < u1;
  SPEAR10.looks.bars = {
    name: 'bars', foot: 3, barTop: 14.5, postTop: 16.25, arcBars: [22.5, 67.5],
    rails: [[14.5, 16, 0.9], [2, 3, 0.6, true]],
    infill: (u0, u1, floorAt, tread) => {
      const r = [];
      for (let c = 1; c < 16; c += 2) if (fits(c, 0.5, u0, u1)) r.push(bar(c, tread(c), floorAt(c) + 14.5));
      return r;
    },
    post: (px, foot, top) => [[px, foot, 0.25, px + 2.5, top, 2.75], [px - 0.25, top, 0, px + 2.75, top + 0.75, 3]],
  };
  SPEAR10.looks.forja = {
    name: 'forja', foot: 3, barTop: 14, postTop: 16.5, arcBars: [45],
    rails: [[14, 16, 0.8], [11.25, 12, 0.45], [2, 3, 0.55, true]],
    // Por cada medio bloque: un barrote y, al lado, una ese de forja (si no cabe, otro barrote).
    infill: (u0, u1, floorAt, tread) => {
      const r = [];
      for (const x0 of [0, 8]) {
        if (fits(x0 + 1, 0.5, u0, u1)) r.push(bar(x0 + 1, tread(x0 + 1), floorAt(x0 + 1) + 14));
        const cx = x0 + 5, yb = tread(cx), yt = floorAt(cx) + 11.25;
        if (fits(cx, 3, u0, u1) && yt - yb >= 4) {
          const n = 10, h = (yt - yb) / n;
          for (let k = 0; k < n; k++) { const xc = cx + 2.4 * Math.sin((k / n) * Math.PI * 2); r.push([xc - 0.55, yb + k * h, 1.05, xc + 0.55, yb + (k + 1) * h, 1.95]); }
        } else if (fits(cx, 0.5, u0, u1)) r.push(bar(cx, tread(cx), floorAt(cx) + 14));
      }
      return r;
    },
    post: (px, foot, top) => [[px - 0.25, foot, 0, px + 2.75, foot + 1, 3], [px, foot + 1, 0.25, px + 2.5, top, 2.75], [px - 0.25, top, 0, px + 2.75, top + 0.5, 3],
      [px + 0.5, top + 0.5, 0.75, px + 2, top + 1.25, 2.25], [px + 0.9, top + 1.25, 1.15, px + 1.6, top + 3, 1.85]],
  };
  // Japonesa: pasamanos grueso, travesaño en medio y otro abajo, un montante en medio de cada bloque y pilares con
  // remate de giboshi (como en los puentes).
  SPEAR10.looks.jp = {
    name: 'jp', foot: 0, barTop: 13.5, postTop: 15.75, arcBars: [],
    rails: [[13.5, 15.25, 1.0], [8, 9.25, 0.6], [2, 3, 0.6, true]],
    infill: (u0, u1, floorAt, tread) => (fits(8, 0.75, u0, u1) ? [bar(8, tread(8), floorAt(8) + 13.5, 0.75)] : []),
    post: (px, foot, top) => [[px, foot, 0.25, px + 2.5, top, 2.75], [px + 0.5, top, 0.75, px + 2, top + 0.5, 2.25], [px + 0.15, top + 0.5, 0.4, px + 2.35, top + 2, 2.6],
      [px + 0.75, top + 2, 1, px + 1.75, top + 2.75, 2], [px + 1, top + 2.75, 1.25, px + 1.5, top + 3.5, 1.75]],
  };

  const named = (n) => BLOCKS.findIndex((d) => d && d.name === n && d.id === (d.item ?? d.id));
  const metal = (c) => newTile((a, t) => a.metal(t, c));
  const sets = [
    { old: 'Barandilla de forja modernista', fence: 'Verja de forja modernista', f: 'modernista', tex: metal([44, 44, 50]), look: 'forja', sound: 'metal' },
    { old: 'Barandilla japonesa roja', fence: 'Valla japonesa roja', f: 'japonesa roja', look: 'jp', sound: 'wood' },
    { old: 'Barandilla de metal', fence: 'Valla de metal', f: 'de metal', look: 'bars', sound: 'metal' },
    { old: 'Barandilla negra', fence: 'Valla negra', f: 'negra lisa', look: 'bars', sound: 'metal' },
  ];
  for (const s of sets) { s.fid = named(s.old); if (s.fid < 0) throw new Error('no existe: ' + s.old); if (!s.tex) s.tex = BLOCKS[s.fid].tex[0]; }
  // De escalera primero (son los números que ya tenían), luego las rectas con sus esquinas, U, cerradas y pilares.
  for (const s of sets) s.stair = SPEAR10.makeStairRailing(s.f, s.tex, { look: s.look, sound: s.sound });
  for (const s of sets) {
    s.flat = SPEAR10.makeFlatRailing(s.f, s.tex, { look: s.look, sound: s.sound });
    SPEAR10.makeRailCorner(s.f, s.tex, s.flat);
    SPEAR10.addRailMasks(s.flat);
    SPEAR10.addRailPosts(s.flat);
  }
  for (const s of sets) {
    // La de siempre pasa a llamarse valla (todas sus piezas) y se sigue pintando entera.
    for (const d of BLOCKS) if (d && d.name === s.old) { d.name = s.fence; d.paintWhole = true; }
    let placed = false;
    for (const tab of INVENTORY_TABS) for (const g of tab.groups || []) {
      const i = g.items.indexOf(s.fid);
      if (i >= 0) { g.items.splice(i + 1, 0, s.flat, s.stair); placed = true; tab.items = tab.groups.flatMap((x) => x.items); }
    }
    if (!placed) ST12.add('Formas', 'Vallas y barandillas', [s.flat, s.stair]);
  }
  TOUGHNESS.splice(1, 0, [3, 'wood', /^barandilla (recta|de escalera) japonesa/]);
}

// ---------- Conductos de chimenea que se unen, y remates nuevos ----------
// Conducto (de ladrillo, piedra, ladrillo de toba, piedra de catedral, trencadís y blanco): un tubo de tiro que se une
// solo con los conductos de al lado, también tumbado. Así el tiro no tiene que ir recto del fuego a la salida: sube,
// gira, va de lado y vuelve a subir. Donde solo gira (de subir a ir de lado, o al revés) hace un codo curvo; dos codos
// seguidos hacen un desvío en S. Se abre hacia arriba y hacia abajo hacia otras chimeneas, remates y el fuego de debajo
// (y, sin conductos al lado, siempre, como las chimeneas de siempre). El humo sigue el conducto (particles.js): sube
// donde puede y, si no, va de lado hacia donde el conducto lleva a una salida. Se pinta entero de un clic.
// Remates: de tejadillo, de capuchón, alpujarreño con laja, de cornisa y con cañón de barro (en los cuatro materiales de
// obra), y en H y de caperuza de chapa.
const FLUE12 = {};
{
  const UP = 16, DOWN = 32;
  // Máscara del conducto: bits 0-3, los lados de DIR_XZ; 16 arriba; 32 abajo.
  FLUE12.maskAt = (get, x, y, z) => {
    let m = 0;
    for (let d = 0; d < 4; d++) if (BLOCKS[get(x + DIR_XZ[d][0], y, z + DIR_XZ[d][1])].flue) m |= 1 << d;
    const above = BLOCKS[get(x, y + 1, z)], below = BLOCKS[get(x, y - 1, z)];
    if (!m) return m | UP | DOWN;
    if (above.chimney) m |= UP;
    if (below.chimney || below.emitter) m |= DOWN;
    // El final de un tramo tumbado (un solo conducto al lado y nada arriba ni abajo): abierto también por la punta, como un
    // tubo recto (como el suelto, que se abre arriba y abajo). Así se ve el hueco mientras se va trazando el recorrido.
    if (m === 1 || m === 2 || m === 4 || m === 8) m |= 1 << ((Math.log2(m) + 2) % 4);
    return m;
  };
  // Voxeles de 1/16: macizo o no, según la máscara; luego se juntan en cajas.
  const solidFn = (m) => {
    const h = [0, 1, 2, 3].filter((d) => m & (1 << d)), v = [UP, DOWN].filter((b) => m & b);
    if (h.length === 1 && v.length === 1) {
      // Codo curvo: un cuarto de vuelta con centro en la arista entre la boca de abajo (o arriba) y la del lado.
      const [dx, dz] = DIR_XZ[h[0]], down = v[0] === DOWN;
      return (x, y, z) => {
        const a = dx ? (dx > 0 ? x : 16 - x) : (dz > 0 ? z : 16 - z), w = dx ? z : x, vv = down ? y : 16 - y;
        const r = Math.hypot(16 - a, vv);
        if (r > 16) return false;
        if (r < 4 || r > 12) return true;
        return w < 4 || w > 12;
      };
    }
    return (x, y, z) => {
      const inX = x > 4 && x < 12, inY = y > 4 && y < 12, inZ = z > 4 && z < 12;
      if (inX && inY && inZ) return false;
      if (inX && inZ && ((m & UP && y > 4) || (m & DOWN && y < 12))) return false;
      if (inY && inZ && ((m & 2 && x > 4) || (m & 8 && x < 12))) return false;
      if (inY && inX && ((m & 4 && z > 4) || (m & 1 && z < 12))) return false;
      return true;
    };
  };
  const cache = new Map();
  FLUE12.boxes = (m) => {
    if (!cache.has(m)) {
      const f = solidFn(m), g = new Uint8Array(4096), at = (x, y, z) => (x << 8) | (y << 4) | z;
      for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) for (let z = 0; z < 16; z++) if (f(x + 0.5, y + 0.5, z + 0.5)) g[at(x, y, z)] = 1;
      const out = [];
      for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) for (let z = 0; z < 16; z++) {
        if (g[at(x, y, z)] !== 1) continue;
        let z1 = z; while (z1 + 1 < 16 && g[at(x, y, z1 + 1)] === 1) z1++;
        const row = (xx, yy) => { for (let k = z; k <= z1; k++) if (g[at(xx, yy, k)] !== 1) return false; return true; };
        let y1 = y; while (y1 + 1 < 16 && row(x, y1 + 1)) y1++;
        const slab = (xx) => { for (let yy = y; yy <= y1; yy++) if (!row(xx, yy)) return false; return true; };
        let x1 = x; while (x1 + 1 < 16 && slab(x1 + 1)) x1++;
        for (let a = x; a <= x1; a++) for (let b = y; b <= y1; b++) for (let c = z; c <= z1; c++) g[at(a, b, c)] = 2;
        out.push(box([x, y, z, x1 + 1, y1 + 1, z1 + 1]));
      }
      cache.set(m, out);
    }
    return cache.get(m);
  };
  // Hacia dónde va el humo que está en (x, y, z) sin poder subir: el primer paso del camino más corto, por conductos
  // tumbados, hasta uno que sube (sin volver por back). -1: ninguno.
  const routes = new Map();
  FLUE12.route = (get, x, y, z, back) => {
    const key = x + ',' + y + ',' + z + ',' + back, now = performance.now(), c = routes.get(key);
    if (c && now - c.t < 1000) return c.d;
    if (routes.size > 2000) routes.clear();
    const m0 = FLUE12.maskAt(get, x, y, z), q = [], seen = new Set([x + ',' + z]);
    for (let d = 0; d < 4; d++) if (d !== back && m0 & (1 << d)) { const nx = x + DIR_XZ[d][0], nz = z + DIR_XZ[d][1]; q.push([nx, nz, d]); seen.add(nx + ',' + nz); }
    let res = -1;
    for (let i = 0; i < q.length && i < 256; i++) {
      const [qx, qz, first] = q[i], m = FLUE12.maskAt(get, qx, y, qz);
      if (m & UP) { res = first; break; }
      for (let d = 0; d < 4; d++) if (m & (1 << d)) { const nx = qx + DIR_XZ[d][0], nz = qz + DIR_XZ[d][1], k = nx + ',' + nz; if (!seen.has(k)) { seen.add(k); q.push([nx, nz, first]); } }
    }
    if (res < 0) for (let d = 0; d < 4; d++) if (d !== back && m0 & (1 << d)) { res = d; break; }   // sin salida: por donde sea
    routes.set(key, { d: res, t: now });
    return res;
  };

  const named = (n) => { const i = BLOCKS.findIndex((d) => d && d.name === n); if (i < 0) throw new Error('no existe: ' + n); return i; };
  const mats = [
    ['ladrillo', BLOCKS[named('Chimenea de ladrillo')].tex[0], 'stone'],
    ['piedra', BLOCKS[named('Chimenea de piedra')].tex[0], 'stone'],
    ['ladrillo de toba', BLOCKS[named('Chimenea de ladrillo de toba')].tex[0], 'stone'],
    ['piedra de catedral', BLOCKS[named('Chimenea de piedra de catedral')].tex[0], 'stone'],
  ];
  const flueMats = [...mats, ['trencadís', BLOCKS[named('Chimenea retorcida de trencadís')].tex[0], 'stone'], ['blanco', BLOCKS[named('Chimenea retorcida blanca')].tex[0], 'stone']];
  FLUE12.ducts = flueMats.map(([label, tile, sound]) => cube('Conducto de chimenea de ' + label, tile, {
    shape: 'boxes', boxes: FLUE12.boxes(UP | DOWN), itemBoxes: FLUE12.boxes(UP | DOWN), opaque: false, cullSelf: false, sound, chimney: true, flue: true, domeAt: true,
    shapeFn: (get, x, y, z) => FLUE12.boxes(FLUE12.maskAt(get, x, y, z)),
  }));

  // --- Remates ---
  const T = ST12.T, sh = ST12.sh;
  const slate = T((x, y, a) => { const c = (y % 4 === 3) ? [44, 50, 60] : sh([70, 78, 92], 0.92 + ((x + (y >> 2) * 5) % 7) * 0.025); return a.rand() < 0.05 ? sh(c, 0.85) : c; });
  const clay = T((x, y, a) => { const c = y % 6 === 0 ? [150, 74, 44] : sh([192, 104, 62], 0.94 + (x % 3) * 0.03); return a.rand() < 0.06 ? sh(c, 0.9) : c; });
  const sheet = T((x, y, a) => (x % 5 === 0 ? [128, 134, 140] : sh([168, 174, 180], 0.95 + a.rand() * 0.08)));
  // Anillo hueco de y0 a y1: por fuera de o0 a o1, el hueco de h0 a h1 (en x y z).
  const ring = (y0, y1, o0 = 0, o1 = 16, h0 = 4, h1 = 12) => [[o0, y0, o0, o1, y1, h0], [o0, y0, h1, o1, y1, o1], [o0, y0, h0, h0, y1, h1], [h1, y0, h0, o1, y1, h1]];
  const pillars = (y0, y1) => [[0, y0, 0, 4, y1, 4], [12, y0, 0, 16, y1, 4], [0, y0, 12, 4, y1, 16], [12, y0, 12, 16, y1, 16]];
  const mk = (b, t) => { const o = box(b); if (t !== undefined) o.t = t; return o; };
  const capDef = (name, tile, parts, cap, sound = 'stone') => cube(name, tile, { shape: 'boxes', boxes: parts, opaque: false, cullSelf: false, sound, chimney: true, chimneyCap: cap });
  FLUE12.caps = [];
  for (const [label, tile] of mats) {
    FLUE12.caps.push(
      // Tejadillo a dos aguas de pizarra sobre cuatro pilares.
      capDef('Remate de chimenea de tejadillo (' + label + ')', tile, [...ring(0, 7), ...pillars(7, 11)].map((b) => mk(b)).concat(
        [[0, 11, 0, 16, 12, 16], [0, 12, 2, 16, 13, 14], [0, 13, 4, 16, 14, 12], [0, 14, 6, 16, 15, 10], [0, 15, 7, 16, 16, 9]].map((b) => mk(b, slate))), true),
      // Capuchón: pirámide escalonada de obra sobre cuatro pilares (como en La Mancha).
      capDef('Remate de chimenea de capuchón (' + label + ')', tile, [...ring(0, 7), ...pillars(7, 10),
        [0, 10, 0, 16, 11.5, 16], [2, 11.5, 2, 14, 13, 14], [4, 13, 4, 12, 14.5, 12], [6, 14.5, 6, 10, 16, 10]].map((b) => mk(b)), true),
      // Alpujarreño: una laja de pizarra sobre cuatro piedras, con otra piedra encima.
      capDef('Remate de chimenea alpujarreño (' + label + ')', tile, [...ring(0, 8), [6, 8, 0, 10, 11, 3], [6, 8, 13, 10, 11, 16], [0, 8, 6, 3, 11, 10], [13, 8, 6, 16, 11, 10],
        [5, 12.5, 5, 11, 14.5, 11]].map((b) => mk(b)).concat([mk([0, 11, 0, 16, 12.5, 16], slate)]), true),
      // Cornisa: dos molduras, la de arriba volada.
      capDef('Remate de chimenea de cornisa (' + label + ')', tile, [...ring(0, 9), ...ring(9, 11, 0, 16, 5, 11), ...ring(11, 14, 1, 15, 5, 11), ...ring(14, 16, 0, 16, 5, 11)].map((b) => mk(b)), false),
      // Cañón de barro sobre una losa de obra.
      capDef('Remate de chimenea con cañón de barro (' + label + ')', tile, [...ring(0, 5), ...ring(5, 7, 0, 16, 6, 10)].map((b) => mk(b)).concat(
        [...ring(7, 14, 5, 11, 6.5, 9.5), ...ring(14, 15.5, 4.5, 11.5, 6.5, 9.5)].map((b) => mk(b, clay))), false));
  }
  FLUE12.caps.push(
    // En H de chapa: el tiro sale por los dos tubos de los lados.
    capDef('Remate de chimenea en H de chapa', sheet, [[5, 0, 5, 11, 7, 11], [3, 7, 6, 13, 10, 10], [0, 3, 5, 3, 15, 11], [13, 3, 5, 16, 15, 11],
      [-0, 15, 4.5, 3.5, 16, 11.5], [12.5, 15, 4.5, 16, 16, 11.5]].map((b) => mk(b)), true, 'metal'),
    // Caperuza de chapa con su aleta, como las que giran con el viento.
    capDef('Remate de chimenea de caperuza de chapa', sheet, [[5, 0, 5, 11, 6, 11], [4, 6, 4, 12, 11, 12], [3, 11, 2, 13, 13, 13.5], [3, 6, 12, 13, 11, 13.5],
      [7.5, 13, 4, 8.5, 16, 13]].map((b) => mk(b)), true, 'metal'));
  ST12.add('Tejados', 'Chimeneas', [...FLUE12.ducts, ...FLUE12.caps]);
}

// ---------- Lo que se mueve: relojes, campanas, molinos y norias ----------
// El bloque es la parte fija (esfera, yugo, eje, cojinete); lo que se mueve (agujas, campana, aspas, rueda) se dibuja
// aparte y se anima (movers.js), como el botafumeiro. mover: { kind, f, pivot } (pivote en bloques, en la referencia: de
// cara a z-, la pared detrás en z+; rot16 lo lleva a su sitio). No choca con nada: las aspas y las ruedas se atraviesan.
// - Reloj de pared (1 x 1) y reloj de torre (3 x 3, de un clic): las agujas marcan la hora del juego.
// - Campana y campana grande: clic derecho, se balancea y suena (cada vez que llega a lo alto).
// - Aspas de molino (como las de La Mancha) y molino multipala: giran siempre, más deprisa con temporal.
// - Rueda hidráulica de madera y noria de cangilones: giran si hay agua debajo, donde llegan las palas.
const MOVE12 = {};
// ¿Vale c como forma de la celda con el bloque id? Las piezas de cúpula y bóveda, una forma de SHAPES; lo que se mueve, su
// tamaño (el número, de 0 al último de mover.sizes).
function shapeCellOk(id, c) {
  const d = BLOCKS[id];
  if (!d) return false;
  if (d.shapeCarrier) return SHAPES.ok(c);
  // (La fuente danzante guarda ahí su modo: mover.modes.)
  // (Y la carga de demolición, su radio: explosive.radii.)
  // (Y los automatismos de energía, su ajuste: auto.codes.)
  const n = d.mover ? (d.mover.sizes || d.mover.modes || []).length : d.explosive && d.explosive.radii ? d.explosive.radii.length : d.firework && d.firework.counts ? d.firework.counts.length : d.auto ? d.auto.codes : 0;
  return !!(n && Number.isInteger(c) && c >= 0 && c < n);
}
{
  const T = ST12.T, sh = ST12.sh;
  const dialFn = (S) => (x, y, a) => {
    // Esfera de S x S píxeles: crema, aro oscuro y doce marcas (las de 12, 3, 6 y 9, más largas): simétrica.
    const c = (S - 1) / 2, dx = x - c, dy = y - c, r = Math.hypot(dx, dy), R = S / 2 - 0.5;
    if (r > R + 0.5) return [52, 44, 38];
    if (r > R - S / 16) return [40, 36, 34];
    if (r > R - S / 16 - 0.8) return [150, 128, 70];
    const ang = Math.atan2(dy, dx), k = Math.round(ang / (Math.PI / 6)), da = Math.abs(ang - k * Math.PI / 6) * r;
    const long = ((k % 3) + 3) % 3 === 0;
    if (r > R * (long ? 0.62 : 0.74) && r < R - S / 16 - 0.8 && da < (S > 20 ? (long ? 1.3 : 0.8) : 0.6)) return [34, 30, 30];
    return sh([236, 228, 204], 0.97 + a.rand() * 0.05);
  };
  // La grande: 48 x 48 en nueve casillas (de izquierda a derecha y de arriba abajo).
  const bigDial = [];
  {
    const f = dialFn(48);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) bigDial.push(newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = f(c * 16 + x, r * 16 + y, a); a.px(t, x, y, v); } }));
  }
  const iron = T((x, y, a) => sh([42, 40, 44], 0.9 + a.rand() * 0.15));
  const bronze = T((x, y, a) => { const c = sh([176, 128, 62], 0.85 + y * 0.012 + a.rand() * 0.1); return (x + y * 3) % 11 === 0 ? sh([90, 138, 110], 0.9) : c; });
  const wood = T((x, y, a) => sh([118, 84, 52], 0.85 + ((y * 7 + (x >> 2) * 3) % 5) * 0.04 + a.rand() * 0.05));
  const canvas = T((x, y, a) => sh([232, 226, 210], 0.93 + ((x + y) % 4 === 0 ? -0.05 : 0) + a.rand() * 0.04));
  const zinc = T((x, y, a) => sh([150, 156, 162], 0.88 + (x % 4 === 0 ? -0.08 : 0) + a.rand() * 0.08));
  const clay = T((x, y, a) => sh(y % 5 === 0 ? [150, 76, 44] : [190, 104, 62], 0.92 + a.rand() * 0.08));
  MOVE12.tiles = { iron, bronze, wood, canvas, zinc, clay };

  const R16 = (b, f) => rot16(b, f);
  const B = (b, t) => { const o = box(b); if (t !== undefined) o.t = t; return o; };
  const pivotAt = (p, f) => { const q = rot16([p[0] * 16, p[1] * 16, p[2] * 16, p[0] * 16, p[1] * 16, p[2] * 16], f); return [q[0] / 16, q[1] / 16, q[2] / 16]; };
  // Pieza en las cuatro orientaciones (de cara a quien la pone, o en la pared donde se hace clic).
  const wall4 = (name, tex, ref, extra, mover, sound = 'wood') => {
    const base = newIds(4);
    for (let f = 0; f < 4; f++) {
      defBlock(base + f, name, tex, Object.assign({
        shape: 'boxes', boxes: ref.map((b) => B(R16(b.b, f), b.t)), opaque: false, blocksLight: false, cullSelf: false, sound, item: base,
        place: (c) => base + (c.n && !c.n[1] ? DIR_XZ.findIndex((d) => d[0] === c.n[0] && d[1] === c.n[2]) : (dirFromLook(c.look.x, c.look.z) + 2) % 4),
        rotate: (id) => base + ((id - base + 1) % 4),
      }, extra, mover ? { emitter: 'mover', mover: Object.assign({}, mover, { f, pivot: pivotAt(mover.pivot, f) }) } : {}));
    }
    BLOCKS[base].itemBoxes = ref.map((b) => B(R16(b.b, 2), b.t));
    return base;
  };
  const P = (b, t) => ({ b, t });

  // --- Relojes ---
  // El reloj de pared y el de pie (de los interiores): sus agujas, y el péndulo del de pie, ahora se mueven. (Sus piezas,
  // de defineModel: el de pared, con la pared detrás en el lado d; el de pie, de cara a z- en el estado 0.)
  {
    const named = (n) => BLOCKS.findIndex((d) => d && d.name === n && d.id === (d.item ?? d.id));
    const wc = named('Reloj de pared'), gf = named('Reloj de pie');
    for (let d = 0; d < 4; d++) {
      Object.assign(BLOCKS[wc + d], { emitter: 'mover', mover: { kind: 'clock', size: 0.28, f: (d + 2) % 4, pivot: pivotAt([0.5, 0.5, 14.6 / 16], (d + 2) % 4) } });
      Object.assign(BLOCKS[gf + d], { emitter: 'mover', mover: { kind: 'grandfather', size: 0.15, f: d, pivot: pivotAt([0.5, 13 / 16, 3.4 / 16], d) } });
    }
  }
  // De torre, de N x N (de 2 a 5): N x N piezas de esfera (en sus cuatro orientaciones). Con N impar, las agujas van en el
  // centro de la pieza del medio; con N par, en la esquina donde se juntan las cuatro del medio (la de arriba a la
  // izquierda las lleva, en su esquina de abajo a la derecha). Se pone de un clic: donde apuntas va la pieza del medio (con
  // N par, la de arriba a la izquierda de las cuatro).
  const dialTiles = (N) => {
    const fn = dialFn(16 * N), out = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) out.push(newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, fn(c * 16 + x, r * 16 + y, a)); }));
    return out;
  };
  MOVE12.towerClocks = []; MOVE12.towerSets = [];
  const makeTower = (N, tiles, name) => {
    const m0 = Math.floor((N - 1) / 2), pieces = [];
    for (let k = 0; k < N * N; k++) {
      const r = Math.floor(k / N), c = k % N, hands = r === m0 && c === m0;
      // (En la referencia, de cara a z-, la izquierda del dibujo es x+: la esquina de abajo a la derecha, x = 0, y = 0.)
      pieces.push(wall4('Esfera de reloj de torre', tiles[k], [P([0, 0, 14, 16, 16, 16], tiles[k])], { kitPiece: true },
        hands ? { kind: 'clock', size: N * 0.483, tower: true, pivot: N % 2 ? [0.5, 0.5, 0.875] : [0, 0, 0.875] } : null, 'metal'));
    }
    const id = cube(name, tiles[m0 * N + m0], {
      shape: 'boxes', boxes: [box([0, 0, 14, 16, 16, 16])], opaque: false, cullSelf: false, sound: 'metal',
      kit: {
        size: N + ' de ancho y ' + N + ' de alto, contra una pared (deja el sitio libre): ' + (N % 2 ? 'el centro va donde apuntas' : 'donde apuntas va la de arriba a la izquierda de las cuatro del medio'),
        cells: (x, y, z, f) => {
          // f: hacia donde mira quien lo pone; la esfera, de cara a él. Columna 0 (la izquierda del dibujo) a su izquierda.
          const front = (f + 2) % 4, [lx, lz] = DIR_XZ[(front + 1) % 4], out = [];
          for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) out.push([x + lx * (m0 - c), y + m0 - r, z + lz * (m0 - c), pieces[r * N + c] + front]);
          return out;
        },
      },
    });
    for (const b of pieces) for (let f = 0; f < 4; f++) Object.assign(BLOCKS[b + f], { item: id, towerClock: id, interact: 'clockLight' });
    MOVE12.towerClocks.push(id);
    MOVE12.towerSets.push({ N, tiles, pieces, id, m0 });
    return id;
  };
  makeTower(3, bigDial, 'Reloj de torre de 3 × 3');

  // --- Campanas --- (yugo fijo en el bloque; la campana con su cabezal, colgando y balanceándose a lo largo de x)
  const bell = (name, size, pivotY) => {
    const base = newIds(2), s = size;
    for (let o = 0; o < 2; o++) {
      const ref = [[0, 10, 6, 2, 16, 10], [14, 10, 6, 16, 16, 10], [0, 14, 5, 16, 16, 11]].map((b) => P(b, wood));
      defBlock(base + o, name, wood, {
        shape: 'boxes', boxes: ref.map((b) => B(R16(b.b, o), b.t)), opaque: false, blocksLight: false, cullSelf: false, sound: 'wood', item: base,
        place: (c) => base + (dirFromLook(c.look.x, c.look.z) & 1), rotate: (id) => base + ((id - base + 1) % 2),
        interact: 'ringBell', emitter: 'mover', mover: { kind: 'bell', size: s, f: o, pivot: pivotAt([0.5, pivotY, 0.5], o) },
      });
    }
    BLOCKS[base].itemBoxes = [[0, 10, 6, 2, 16, 10], [14, 10, 6, 16, 16, 10], [0, 14, 5, 16, 16, 11], [4, 2, 4, 12, 12, 12]].map((b, i) => B(b, i < 3 ? wood : bronze));
    return base;
  };
  MOVE12.bell = bell('Campana', 1, 0.8);
  MOVE12.bigBell = bell('Campana grande', 2.2, 0.75);

  // --- Molinos --- (en la pared, el eje sale hacia delante; las aspas giran delante del bloque)
  const hub = [P([6, 6, 0, 10, 10, 16], wood), P([4, 4, 0, 12, 12, 3], wood)];
  MOVE12.sails = wall4('Aspas de molino', canvas, hub, {}, { kind: 'sails', size: 1, pivot: [0.5, 0.5, -0.15] });
  MOVE12.fan = wall4('Molino multipala', zinc, [P([6.5, 6.5, 0, 9.5, 9.5, 16], zinc), P([5, 5, 0, 11, 11, 2], zinc)], {}, { kind: 'fan', size: 1, pivot: [0.5, 0.5, -0.15] }, 'metal');
  // --- Norias --- (el cojinete en la pared; la rueda delante, paralela a la pared)
  const bearing = [P([4, 4, 12, 12, 12, 16], wood), P([6.5, 6.5, 0, 9.5, 9.5, 12], iron)];
  MOVE12.waterWheel = wall4('Rueda hidráulica de madera', wood, bearing, {}, { kind: 'wheel', size: 2.5, pivot: [0.5, 0.5, -0.55] });
  MOVE12.noria = wall4('Noria de cangilones', wood, bearing, {}, { kind: 'noria', size: 3.5, pivot: [0.5, 0.5, -0.55] });
  // Relojes de torre de las otras medidas (pares e impares), después: sus números son los últimos.
  for (const N of [2, 4, 5]) makeTower(N, dialTiles(N), 'Reloj de torre de ' + N + ' × ' + N);
  makeTower(1, dialTiles(1), 'Reloj de torre de 1 × 1');
  // Esfera iluminada: las mismas piezas, que dan luz y se ven claras de noche. Clic derecho en cualquier pieza enciende
  // o apaga todo el reloj (Game.interact: clockLight). (Van después de todo lo anterior: sus números son los últimos.)
  for (const S of MOVE12.towerSets) {
    S.lit = S.pieces.map((p, k) => {
      const r = Math.floor(k / S.N), c = k % S.N, hands = r === S.m0 && c === S.m0;
      return wall4('Esfera de reloj de torre', S.tiles[k], [P([0, 0, 14, 16, 16, 16], S.tiles[k])], { kitPiece: true, light: 11, fullBright: true },
        hands ? Object.assign({}, BLOCKS[p].mover, { pivot: S.N % 2 ? [0.5, 0.5, 0.875] : [0, 0, 0.875] }) : null, 'metal');
    });
    S.pieces.forEach((p, k) => { for (let f = 0; f < 4; f++) {
      Object.assign(BLOCKS[S.lit[k] + f], { item: S.id, towerClock: S.id, interact: 'clockLight', lightSwap: p + f });
      BLOCKS[p + f].lightSwap = S.lit[k] + f;
    } });
    // Los cantos de cada pieza (arriba, abajo y lados), oscuros como el aro: con la casilla de la esfera en las seis caras,
    // cada canto sacaba una tira del dibujo (la crema del centro) y en el borde del reloj se veía una franja clara (y con
    // la esfera encendida, iluminada). El dibujo, solo delante y detrás.
    for (const p of [...S.pieces, ...S.lit]) for (let f = 0; f < 4; f++) {
      const d = BLOCKS[p + f], bx = d.boxes[0], b = bx.b, tile = bx.t;
      const front = b[3] - b[0] < b[5] - b[2] ? (b[0] < 0.5 ? 0 : 1) : (b[2] < 0.5 ? 4 : 5);   // la cara que da a la calle
      d.tex = [iron, iron, iron, iron, iron, iron];
      d.tex[front] = d.tex[front ^ 1] = tile;
      delete bx.t;
    }
  }
  MOVE12.towerClocks.sort((a, b) => BLOCKS[a].kit.size.localeCompare(BLOCKS[b].kit.size));

  // Tamaños (de mayor a menor): con la misma pieza en la mano, clic encima pasa al siguiente. Se guarda en la capa de
  // formas (world.shape: el número del tamaño, 0 el de siempre), así que va en la partida, por la red y al copiar.
  const sized = (base, n, sizes) => { for (let k = 0; k < n; k++) BLOCKS[base + k].mover.sizes = sizes; };
  sized(MOVE12.sails, 4, [1, 0.6, 0.35]);
  sized(MOVE12.fan, 4, [1, 0.65, 0.4]);
  sized(MOVE12.waterWheel, 4, [1, 0.7, 0.45]);
  sized(MOVE12.noria, 4, [1, 0.65, 0.4]);
  sized(MOVE12.bell, 2, [1, 0.7, 0.5]);
  sized(MOVE12.bigBell, 2, [1, 0.7, 0.45]);
  ST12.add('Adornos', 'Adornos', [...MOVE12.towerClocks, MOVE12.bell, MOVE12.bigBell]);
  ST12.add('Energía', 'Energía', [MOVE12.sails, MOVE12.fan, MOVE12.waterWheel, MOVE12.noria]);
}

// ---------- Reloj de pie alto ----------
// Con un reloj de pie en la mano, clic encima de otro: pasa a ser uno de dos bloques de alto (Game.placeBlock): abajo la
// caja, con zócalo y la ventana del péndulo largo, y arriba el capitel con la esfera (agujas a la hora del juego) y su
// remate. Las dos piezas dan el reloj de pie al romperlas. De cara a z- en el estado 0, como el de un bloque.
{
  const named = (n) => BLOCKS.findIndex((d) => d && d.name === n && d.id === (d.item ?? d.id));
  const gf = named('Reloj de pie'), T = ST12.T, sh = ST12.sh;
  const tile = (c) => T((x, y, a) => sh(c, 0.92 + a.rand() * 0.1));
  const WD = tile([96, 62, 38]), FACE = tile([244, 240, 226]), GLASS = tile([150, 170, 180]), GOLD = tile([214, 176, 80]);
  const lowerRef = [[[2.5, 0, 3.5, 13.5, 2, 12.5], WD], [[3, 1.5, 4, 13, 16, 12], WD], [[5, 3.5, 3.6, 11, 16, 4], GLASS], [[2.75, 1.75, 3.75, 13.25, 2.4, 12.25], GOLD]];
  const upperRef = [[[3, 0, 4, 13, 8, 12], WD], [[5, 0, 3.6, 11, 7, 4], GLASS], [[2.5, 8, 3.5, 13.5, 15, 12.5], WD], [[4, 8.5, 3.2, 12, 14.5, 3.5], FACE],
    [[3, 15, 4, 13, 16, 12], GOLD], [[7, 15.5, 7, 9, 16, 9], GOLD]];
  const pv = (p, d) => { const q = rot16([p[0] * 16, p[1] * 16, p[2] * 16, p[0] * 16, p[1] * 16, p[2] * 16], d); return [q[0] / 16, q[1] / 16, q[2] / 16]; };
  const lower = newIds(4), upper = newIds(4);
  for (let d = 0; d < 4; d++) {
    const mk = (ref) => ref.map(([b, t]) => { const o = box(rot16(b, d)); o.t = t; return o; });
    defBlock(lower + d, 'Reloj de pie', WD, { shape: 'boxes', boxes: mk(lowerRef), opaque: false, blocksLight: false, cullSelf: false, sound: 'wood', item: gf,
      canStay: BLOCKS[gf].canStay, rotate: (id) => lower + ((id - lower + 1) % 4), tallClockLower: true,
      emitter: 'mover', mover: { kind: 'pendulum', size: 1, f: d, pivot: pv([0.5, 1.35, 3.4 / 16], d) } });
    defBlock(upper + d, 'Reloj de pie', WD, { shape: 'boxes', boxes: mk(upperRef), opaque: false, blocksLight: false, cullSelf: false, sound: 'wood', item: gf,
      canStay: (get, x, y, z) => !!BLOCKS[get(x, y - 1, z)].tallClockLower, rotate: (id) => upper + ((id - upper + 1) % 4),
      emitter: 'mover', mover: { kind: 'clock', size: 0.2, f: d, pivot: pv([0.5, 11.5 / 16, 3.2 / 16], d) } });
    BLOCKS[gf + d].tallClock = [lower + d, upper + d];
  }
}

// ---------- Reloj de pared grande, con péndulo ----------
// Con un reloj de pared en la mano, clic encima de otro ya colgado: pasa a ser grande, de dos bloques (Game.placeBlock):
// arriba la caja con una esfera más grande y su copete, y debajo, colgando, la caja con la ventana del péndulo. Las dos
// piezas dan el reloj de pared al romperlas; la de abajo se sostiene en la de arriba. (Referencia: de cara a z-, la pared
// detrás en z+; el reloj de pared de siempre, d, está de cara a d + 2.)
{
  const named = (n) => BLOCKS.findIndex((d) => d && d.name === n && d.id === (d.item ?? d.id));
  const wc = named('Reloj de pared'), T = ST12.T, sh = ST12.sh;
  const tile = (c) => T((x, y, a) => sh(c, 0.92 + a.rand() * 0.1));
  const WD = tile([96, 62, 38]), GLASS = tile([150, 170, 180]), GOLD = tile([214, 176, 80]);
  // Esfera con sus marcas, centrada donde cae en la caja (x de 3 a 13, y de 4 a 14: centro en 8, 9).
  const FACE = T((x, y, a) => {
    const dx = x + 0.5 - 8, dy = y + 0.5 - 7, r = Math.hypot(dx, dy), k = Math.round(Math.atan2(dy, dx) / (Math.PI / 6));
    if (r > 4.7) return sh([214, 176, 80], 0.95);
    const off = Math.abs(Math.atan2(dy, dx) - k * Math.PI / 6) * r;
    if (k % 3 === 0 && r > 3.4 && off < 0.65) return [34, 30, 30];   // (con tan pocos píxeles, solo las de 12, 3, 6 y 9)
    return sh([244, 240, 226], 0.96 + a.rand() * 0.04);
  });
  const upperRef = [[[2, 0, 12, 14, 14.5, 16], WD], [[3, 4, 11.6, 13, 14, 12.1], FACE], [[1.5, 14.5, 11, 14.5, 15.5, 16], WD], [[6, 15.5, 12, 10, 16, 15], GOLD],
    [[5, 0, 11.7, 11, 3.4, 12.1], GLASS]];
  const lowerRef = [[[2, 2, 12, 14, 16, 16], WD], [[4, 3.5, 11.7, 12, 16, 12.1], GLASS], [[3, 0.5, 12.5, 13, 2.1, 15.5], WD], [[7, 0, 13, 9, 0.6, 15], GOLD]];
  const pv = (p, f) => { const q = rot16([p[0] * 16, p[1] * 16, p[2] * 16, p[0] * 16, p[1] * 16, p[2] * 16], f); return [q[0] / 16, q[1] / 16, q[2] / 16]; };
  const upper = newIds(4), lower = newIds(4);
  for (let d = 0; d < 4; d++) {
    const f = (d + 2) % 4, mk = (ref) => ref.map(([b, t]) => { const o = box(rot16(b, f)); o.t = t; return o; }), [bx, bz] = DIR_XZ[d];
    defBlock(upper + d, 'Reloj de pared', WD, { shape: 'boxes', boxes: mk(upperRef), opaque: false, blocksLight: false, cullSelf: false, solid: false, sound: 'wood', item: wc,
      canStay: (get, x, y, z) => !!BLOCKS[get(x + bx, y, z + bz)].solid, rotate: (id) => upper + ((id - upper + 1) % 4), wallClockUpper: true,
      emitter: 'mover', mover: { kind: 'clock', size: 0.3, f, pivot: pv([0.5, 9 / 16, 11.6 / 16], f) } });
    defBlock(lower + d, 'Reloj de pared', WD, { shape: 'boxes', boxes: mk(lowerRef), opaque: false, blocksLight: false, cullSelf: false, solid: false, sound: 'wood', item: wc,
      canStay: (get, x, y, z) => !!BLOCKS[get(x, y + 1, z)].wallClockUpper, rotate: (id) => lower + ((id - lower + 1) % 4),
      emitter: 'mover', mover: { kind: 'pendulum', size: 1, f, pivot: pv([0.5, 1.3, 11.6 / 16], f) } });
    BLOCKS[wc + d].bigWallClock = [upper + d, lower + d];
  }
}

// ---------- Piedra de molino ----------
// Muela de molino harinero: la de abajo, fija; la de arriba gira (movers.js) mientras haya cerca (a menos de 8 bloques)
// unas aspas, un multipala, una rueda hidráulica o una noria girando. Suelta un poco de harina al moler.
{
  const T = ST12.T, sh = ST12.sh;
  const stone = T((x, y, a) => { const c = sh([176, 168, 156], 0.86 + a.rand() * 0.16); return (x * 3 + y * 5) % 13 === 0 ? sh(c, 0.75) : c; });
  MOVE12.tiles.millstone = stone;
  MOVE12.millstone = cube('Piedra de molino', stone, {
    shape: 'boxes', boxes: [box([1, 0, 1, 15, 4.5, 15]), box([0, 0, 0, 16, 1.5, 16])], itemBoxes: [box([1, 0, 1, 15, 4.5, 15]), box([2, 4.5, 2, 14, 9, 14])],
    opaque: false, cullSelf: false, sound: 'stone', emitter: 'mover', mover: { kind: 'millstone', size: 1, f: 0, pivot: [0.5, 4.5 / 16, 0.5] },
  });
  ST12.add('Energía', 'Energía', [MOVE12.millstone]);
}

// ---------- Lo que se mueve, segunda tanda ----------
// - Veleta giratoria: la flecha con el gallo se vuelve hacia el viento (movers.js).
// - Rastrillo y puerta de garaje: piezas que se ponen en el hueco (una reja o una persiana de chapa) y su mando al lado
//   (torno o pulsador). Clic derecho en el mando: suben (o bajan) todas las piezas que se tocan, con su animación; abiertas
//   no estorban (Game.interact: lift).
// - Fuente danzante: pila con cinco chorros que suben y bajan a compás (Game.scanEmitters: dance).
// - Tiovivo: plataforma y techo de lona que giran, con caballitos que suben y bajan.
// - Noria de feria: rueda de doce cabinas que siempre cuelgan derechas, sobre sus patas.
{
  const T = ST12.T, sh = ST12.sh, t = MOVE12.tiles;
  t.awning = T((x, y) => ((x >> 2) % 2 ? [236, 230, 220] : [190, 40, 46]));
  // Agua de los chorros: casi blanca, con hilos azulados a lo largo.
  t.jet = T((x, y, a) => { const v = (x * 5 + Math.floor(y / 3) * 3) % 7; return [200 + v * 6, 222 + v * 4, 246, 230]; });
  t.awnR = T((x, y, a) => sh([190, 40, 46], 0.94 + a.rand() * 0.06)); t.awnW = T((x, y, a) => sh([236, 230, 220], 0.95 + a.rand() * 0.05));
  t.horse = T((x, y, a) => sh([238, 232, 222], 0.93 + a.rand() * 0.07));
  t.cabin = T((x, y, a) => (y < 3 ? [240, 200, 60] : sh([40, 110, 180], 0.92 + a.rand() * 0.08)));
  t.steel = T((x, y, a) => sh([222, 226, 232], 0.9 + a.rand() * 0.08));
  const B16 = (b, tl) => { const o = box(b); if (tl !== undefined) o.t = tl; return o; };

  // --- Veleta ---
  MOVE12.vane = cube('Veleta giratoria', t.iron, {
    shape: 'boxes', boxes: [B16([7.5, 0, 7.5, 8.5, 12, 8.5], t.iron), B16([6.5, 0, 6.5, 9.5, 1, 9.5], t.iron), B16([3, 8, 7.75, 13, 8.6, 8.25], t.iron), B16([7.75, 8, 3, 8.25, 8.6, 13], t.iron)],
    opaque: false, cullSelf: false, sound: 'metal', canStay: solidBelow, emitter: 'mover', mover: { kind: 'vane', size: 1, f: 0, pivot: [0.5, 12 / 16, 0.5] },
  });
  for (const k of [0]) BLOCKS[MOVE12.vane + k].mover.sizes = [1, 1.6, 2.3];

  // --- Rastrillo y puerta de garaje --- (dos orientaciones: a lo largo de x o de z; cerrada y abierta)
  MOVE12.lifts = {};
  const lift = (kind, name, tile, ref, ctrlName, ctrlRef, ctrlTile, sound) => {
    const base = newIds(4);   // 0-1: cerrada (x, z); 2-3: abierta
    for (let o = 0; o < 2; o++) {
      const bx = ref.map((b) => B16(o ? [b[2], b[1], b[0], b[5], b[4], b[3]] : b, tile));
      defBlock(base + o, name, tile, { shape: 'boxes', boxes: bx, opaque: false, blocksLight: false, cullSelf: false, sound, item: base,
        place: (c) => base + (Math.abs(c.look.x) > Math.abs(c.look.z) ? 1 : 0), rotate: (id) => base + ((id - base + 1) % 2),
        lift: { kind, open: false, other: base + 2 + o, o } });
      defBlock(base + 2 + o, name, tile, { shape: 'boxes', boxes: [], solid: false, opaque: false, blocksLight: false, cullSelf: false, sound, item: base,
        lift: { kind, open: true, other: base + o, o }, hiddenItem: true });
    }
    BLOCKS[base].itemBoxes = ref.map((b) => B16(b, tile));
    const ctrl = newIds(4), rot = (b, f) => rot16(b, f);
    for (let f = 0; f < 4; f++) defBlock(ctrl + f, ctrlName, ctrlTile, {
      shape: 'boxes', boxes: ctrlRef.map(([b, tl]) => B16(rot(b, f), tl)), opaque: false, blocksLight: false, cullSelf: false, solid: false, sound, item: ctrl,
      place: (c) => ctrl + (c.n && !c.n[1] ? DIR_XZ.findIndex((d) => d[0] === c.n[0] && d[1] === c.n[2]) : (dirFromLook(c.look.x, c.look.z) + 2) % 4),
      rotate: (id) => ctrl + ((id - ctrl + 1) % 4), interact: 'lift', liftCtrl: kind,
    });
    BLOCKS[ctrl].itemBoxes = ctrlRef.map(([b, tl]) => B16(rot(b, 2), tl));
    MOVE12.lifts[kind] = { base, ctrl, ref, tile };
    return [base, ctrl];
  };
  // Reja: barrotes verticales con punta abajo y dos travesaños.
  const grid = [];
  for (const x of [1.5, 5.5, 9.5, 13.5]) grid.push([x, 0, 7, x + 1.5, 16, 9]);
  for (const y of [3, 11]) grid.push([0, y, 7.2, 16, y + 1.5, 8.8]);
  const rastrillo = lift('rastrillo', 'Rastrillo', t.iron, grid, 'Torno de rastrillo',
    [[[2, 3, 10, 14, 13, 16], t.wood], [[4, 5, 5, 12, 11, 10], t.wood], [[7, 7, 1, 9, 9, 5], t.iron], [[6.5, 6.5, 0, 9.5, 9.5, 1.5], t.iron]], t.wood, 'metal');
  // Persiana de chapa: lamas horizontales.
  const slats = [];
  for (let y = 0; y < 16; y += 4) slats.push([0, y, 7, 16, y + 3.5, 9], [0, y + 3.5, 7.4, 16, y + 4, 8.6]);
  t.shutter = T((x, y, a) => sh([170, 176, 182], (y % 4 === 3 ? 0.78 : 0.95) + a.rand() * 0.05));
  const garaje = lift('garaje', 'Puerta de garaje', t.shutter, slats, 'Pulsador de puerta de garaje',
    [[[5, 5, 14, 11, 11, 16], t.iron], [[6.5, 6.5, 13, 9.5, 9.5, 14], t.cabin]], t.iron, 'metal');

  // --- Fuente danzante --- (pila baja de piedra con agua; cinco chorros que suben y bajan)
  const wat = BLOCKS[B.WATER].tex[2], stone = MOVE12.tiles.millstone;
  MOVE12.dance = cube('Fuente danzante', stone, {
    shape: 'boxes', boxes: [B16([0, 0, 0, 16, 1, 16], stone), B16([0, 1, 0, 16, 5, 1.5], stone), B16([0, 1, 14.5, 16, 5, 16], stone), B16([0, 1, 1.5, 1.5, 5, 14.5], stone),
      B16([14.5, 1, 1.5, 16, 5, 14.5], stone), B16([1.5, 1, 1.5, 14.5, 4, 14.5], wat), B16([7, 4, 7, 9, 4.5, 9], t.iron)],
    // (Los chorros, dibujados y animados: movers.js, dance.)
    // Clic derecho: el siguiente modo (Game.interact: danceMode; se guarda en world.shape, como el tamaño de lo que se mueve).
    opaque: false, cullSelf: false, sound: 'stone', emitter: 'mover', interact: 'danceMode',
    mover: { kind: 'dance', size: 1, f: 0, pivot: [0.5, 4 / 16, 0.5], modes: ['automático (cambia sola de baile)', 'pulso', 'ola', 'cruce', 'estallido', 'alternos', 'fija baja', 'fija media', 'fija alta', 'parada'] },
  });

  // --- Tiovivo y noria de feria --- (el bloque, la base; lo demás, movers.js)
  MOVE12.carousel = cube('Tiovivo', t.awning, {
    shape: 'boxes', boxes: [B16([3, 0, 3, 13, 3, 13], t.bronze), B16([6, 3, 6, 10, 6, 10], t.bronze)], itemBoxes: [B16([1, 0, 1, 15, 2, 15], t.wood), B16([7, 2, 7, 9, 12, 9], t.bronze), B16([0, 12, 0, 16, 14, 16], t.awning)],
    opaque: false, cullSelf: false, sound: 'wood', canStay: solidBelow, emitter: 'mover', mover: { kind: 'carousel', size: 3, f: 0, pivot: [0.5, 0, 0.5], sizes: [1, 0.65, 0.4] },
  });
  const ferris = newIds(4);
  for (let f = 0; f < 4; f++) defBlock(ferris + f, 'Noria de feria', t.cabin, {
    shape: 'boxes', boxes: [B16(rot16([2, 0, 4, 14, 2, 12], f), t.steel)], opaque: false, cullSelf: false, sound: 'metal', item: ferris, canStay: solidBelow,
    place: (c) => ferris + (dirFromLook(c.look.x, c.look.z) + 2) % 4, rotate: (id) => ferris + ((id - ferris + 1) % 4),
    emitter: 'mover', mover: { kind: 'ferris', size: 6, f, pivot: [0.5, 0, 0.5], sizes: [1, 0.65, 0.4] },
  });
  BLOCKS[ferris].itemBoxes = [B16([2, 0, 4, 14, 2, 12], t.steel), B16([7, 2, 7, 9, 10, 9], t.steel), B16([2, 10, 7.5, 14, 11, 8.5], t.cabin), B16([7.5, 4, 7.5, 8.5, 16, 8.5], t.cabin)];
  MOVE12.ferris = ferris;

  ST12.add('Ciudad', 'Ciudad', [MOVE12.carousel, ferris, MOVE12.dance]);
  ST12.add('Tejados', 'Remates', [MOVE12.vane]);
  ST12.add('Puertas y ventanas', 'Portones y puentes', [...rastrillo, ...garaje]);
}

// ---------- Barca de remos ----------
// Puesta en el agua, clic derecho: te subes y navega (boats.js). Estado: hacia dónde mira la proa (lado de DIR_XZ).
{
  const T = ST12.T, sh = ST12.sh;
  const plank = T((x, y, a) => sh([132, 92, 56], 0.84 + (y % 4 === 0 ? -0.1 : 0) + a.rand() * 0.08));
  const paint = T((x, y, a) => sh([48, 96, 150], 0.9 + a.rand() * 0.08));
  // Referencia: la proa hacia z- (estado 0).
  // Va por encima del agua: el suelo, a 14,2 (la superficie del agua queda a 14).
  // (Las piezas se meten un poco unas en otras: ninguna cara queda en el mismo plano que otra, que parpadearía.)
  const ref = [[[2.6, 12.9, 1.6, 13.4, 14.2, 14.4], plank], [[1.5, 12.6, 1, 3, 16, 15], paint], [[13, 12.6, 1, 14.5, 16, 15], paint], [[2.8, 12.7, 0, 13.2, 15.9, 1.5], paint],
    [[2.8, 12.7, 14.5, 13.2, 15.6, 16], paint], [[2.9, 14.8, 7, 13.1, 15.4, 9], plank], [[2.9, 14.8, 12, 13.1, 15.4, 14], plank], [[0, 15.2, 7.5, 1.6, 15.7, 8.5], plank], [[14.4, 15.2, 7.5, 16, 15.7, 8.5], plank]];
  const base = newIds(4);
  for (let f = 0; f < 4; f++) defBlock(base + f, 'Barca de remos', paint, {
    shape: 'boxes', boxes: ref.map(([b, t]) => { const o = box(rot16(b, f)); o.t = t; return o; }), opaque: false, blocksLight: false, cullSelf: false, sound: 'wood', item: base,
    place: (c) => base + dirFromLook(c.look.x, c.look.z), rotate: (id) => base + ((id - base + 1) % 4), interact: 'boat', boat: { f },
  });
  MOVE12.boat = base;
  ST12.add('Ciudad', 'Ciudad', [base]);
}

// ---------- Farolas que se encienden solas y velas que apaga el temporal ----------
// Cada farola de calle (farola, faroles de colores y faroles grandes) y cada vela tienen su copia apagada: la misma pieza
// sin luz. Las farolas se encienden al anochecer y se apagan al amanecer (Game.scanEmitters, autoLamp). Las velas al aire
// libre se apagan con temporal (lluvia fuerte); clic derecho en una apagada la enciende (interact: relight). Las copias no
// salen en el menú y dan la pieza de siempre al romperlas. Sus funciones (forma, si se sostiene, girar) son las de la
// encendida, con su número (algunas sacan de él su estado).
{
  const offCopy = (id, extra) => {
    const d = BLOCKS[id], nid = newIds(1), skip = new Set(['id', 'name', 'tex', 'light', 'emitter', 'place', 'item', 'fullBright', 'flameBoxes']), props = {};
    for (const k of Object.keys(d)) if (!skip.has(k)) props[k] = d[k];
    defBlock(nid, d.name, d.tex[0], Object.assign(props, { light: 0, fullBright: false, item: d.item ?? id, hiddenItem: true }, extra));
    const o = BLOCKS[nid];
    o.tex = d.tex.slice();
    if (d.shapeFn) o.shapeFn = (get, x, y, z, i, collide) => d.shapeFn(get, x, y, z, id, collide);
    if (d.canStay) o.canStay = (get, x, y, z) => d.canStay(get, x, y, z, id);
    if (d.rotate) o.rotate = () => { const r = d.rotate(id); return (BLOCKS[r].autoLamp && BLOCKS[r].autoLamp.off) || (BLOCKS[r].candleOff) || r; };
    return nid;
  };
  const street = BLOCKS.filter((d) => d && d.light >= 8 && (d.ironLamp || ['Farola', 'Farol grande', 'Farol grande colgante'].includes(d.name))).map((d) => d.id);
  for (const id of street) { const off = offCopy(id, { emitter: 'autolamp', autoLamp: { on: id } }); BLOCKS[id].autoLamp = { off }; }
  const candles = BLOCKS.filter((d) => d && d.emitter === 'candle' && /^Vela /.test(d.name)).map((d) => d.id);
  for (const id of candles) { const off = offCopy(id, { interact: 'relight', relightTo: id }); BLOCKS[id].candleOff = off; }
  MOVE12.autoLamps = street.length; MOVE12.candles = candles.length;
}

// ---------- Estilos gótico, barroco y colonial ----------
// Gótico: sillería gótica, pilar de haz, rosetón con vidrieras (3 x 3) y ventana ojival con vidriera (1 x 2), arbotante (2 x 2),
// gárgola, pináculo, bóveda estrellada pintada y sillares fingidos. Barroco: piedra dorada, columnas salomónicas (de
// mármol y doradas), retablo dorado (motivo grande), yesería, pan de oro, hornacina y ménsula de volutas. Colonial:
// cantera rosa, encalados de añil y ocre, azulejo de Talavera, balcón cerrado de madera, reja voladiza, portón tachonado
// y pie derecho con zapata. Cada cosa, en la pestaña de lo suyo. Las columnas se apilan (basa abajo, capitel arriba) y se
// pintan enteras.
const STY12 = {};
{
  const { T, sh, paint, big, add, maskFamily, maskKit, piece, door } = ST12;
  const B = (b, t) => ST12.box(b, t);
  // Columna apilable: shaft(y0, y1) -> cajas del fuste; base y capital, solo abajo y arriba del todo.
  const stackColumn = (name, tile, shaft, base, cap, baseTop, capBot, sound = 'stone') => {
    const shapes = [0, 1, 2, 3].map((m) => [...shaft(m & 1 ? 0 : baseTop, m & 2 ? 16 : capBot), ...(m & 1 ? [] : base), ...(m & 2 ? [] : cap)]);
    const id = cube(name, tile, { shape: 'boxes', boxes: shapes[0], opaque: false, blocksLight: false, cullSelf: false, sound, romColumn: true, domeAt: true,
      shapeFn: (get, x, y, z) => shapes[(BLOCKS[get(x, y - 1, z)].romColumn ? 1 : 0) + (BLOCKS[get(x, y + 1, z)].romColumn ? 2 : 0)] });
    PAINTABLE_CACHE[id] = 0;
    return id;
  };
  const material = (name, f, nm) => { const mat = cube(name, T(f), { sound: 'stone' }); return { mat, fam: family(mat, nm, { wall: true }) }; };

  // ===================== GÓTICO =====================
  const GS = [178, 172, 160];
  const gothF = (x, y, a) => { const row = y >> 3, off = (row & 1) * 8; return a.vary(y % 8 === 7 || (x + off) % 16 === 15 ? sh(GS, 0.78) : sh(GS, pixNoise(x >> 2, y >> 2, 71) > 0.85 ? 0.9 : 1), 0.04); };
  const tGoth = T(gothF);
  const gothMat = material('Sillería gótica', gothF, 'sillería gótica');
  const tLeafG = T((x, y, a) => a.vary(sh(GS, (x + (y >> 1)) % 4 === 0 ? 0.75 : (y % 4 === 0 ? 0.88 : 1)), 0.03));
  const pillar = stackColumn('Pilar gótico de haz', tGoth,
    (y0, y1) => [B([5, y0, 5, 11, y1, 11], tGoth), B([3, y0, 6.5, 5, y1, 9.5], tGoth), B([11, y0, 6.5, 13, y1, 9.5], tGoth), B([6.5, y0, 3, 9.5, y1, 5], tGoth), B([6.5, y0, 11, 9.5, y1, 13], tGoth)],
    [B([2.5, 0, 2.5, 13.5, 1.5, 13.5], tGoth), B([3.5, 1.5, 3.5, 12.5, 2.5, 12.5], tGoth)], [B([2.5, 13.5, 2.5, 13.5, 16, 13.5], tLeafG)], 2.5, 13.5);
  // Vidrieras: tres colores intensos (sin transparencia: se ven como el vidrio coloreado con la luz detrás).
  const glass = (c) => T((x, y, a) => (x % 8 === 0 || y % 8 === 0 ? [40, 36, 40] : a.vary(sh(c, 0.85 + ((x * 3 + y * 5) % 7) * 0.04), 0.05)));
  const gBlue = glass([40, 80, 190]), gRed = glass([180, 40, 50]), gGold = glass([220, 170, 50]), gGreen = glass([50, 140, 80]);
  const gPiece = piece('Pieza de vidriera gótica', tGoth, { sound: 'glass' });
  // Rosetón: círculo de 48 px con aro, doce radios, anillo interior y pétalos de colores.
  const rose = maskFamily(3, 3, (X, Y) => {
    const dx = X + 0.5 - 24, dy = Y + 0.5 - 24, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx), k = Math.round(a / (Math.PI / 6)), off = Math.abs(a - k * Math.PI / 6) * r;
    if (r > 24) return 'w';
    if (r > 21.5 || r < 3.5 || (r > 9 && r < 10.8) || (r > 10.8 && off < 0.9) || (r < 9 && Math.abs(Math.abs(a) % (Math.PI / 3)) * r < 0.7)) return 's';
    if (r < 9) return 'y';
    return k % 2 ? 'b' : (r > 16 ? 'r' : 'v');
  }, { w: { t: tGoth }, s: { t: tGoth, z: [6, 10] }, b: { t: gBlue, z: [7.5, 8.5] }, r: { t: gRed, z: [7.5, 8.5] }, y: { t: gGold, z: [7.5, 8.5] }, v: { t: gGreen, z: [7.5, 8.5] } });
  const roseKit = maskKit('Rosetón con vidrieras de 3 × 3', rose, gPiece, tGoth);
  // Ventana ojival: arco apuntado (dos arcos de radio 12 que se cruzan arriba), parteluz y un trébol arriba; alrededor,
  // el muro (de lado a lado del bloque).
  const ogive = maskFamily(1, 2, (X, Y) => {
    const y = 32 - Y - 0.5, x = X + 0.5;   // desde abajo
    const inArch = x > 2 && x < 14 && (y < 18 || (Math.hypot(x - 14, y - 18) < 12 && Math.hypot(x - 2, y - 18) < 12));
    if (!inArch) return 'w';
    if (Math.abs(x - 8) < 0.9 && y < 20) return 's';
    if (y > 20 && y < 26 && Math.hypot(x - 8, y - 23) > 1.6 && Math.hypot(x - 8, y - 23) < 2.6) return 's';
    if (y < 20 && (Math.hypot(x - 5, y - 17) > 3 && Math.hypot(x - 11, y - 17) > 3) && y > 14 && Math.abs(x - 8) > 0.9) return 's';
    return y > 20 ? 'r' : (x < 8 ? 'b' : 'v');
  }, { w: { t: tGoth }, s: { t: tGoth, z: [6, 10] }, b: { t: gBlue, z: [7.5, 8.5] }, v: { t: gGreen, z: [7.5, 8.5] }, r: { t: gRed, z: [7.5, 8.5] } });
  const ogiveKit = maskKit('Ventana ojival con vidriera', ogive, gPiece, tGoth);
  // Arbotante: cuarto de arco que baja del muro (arriba a la derecha) al estribo (abajo a la izquierda).
  const flyB = maskFamily(2, 2, (X, Y) => { const r = Math.hypot(X + 0.5 - 32, Y + 0.5 - 32); return r > 22 && r < 31 ? 's' : 0; }, { s: { t: tGoth, z: [5, 11] } });
  const gothPiece = piece('Pieza de sillería gótica', tGoth);
  const flyKit = maskKit('Arbotante', flyB, gothPiece, tGoth);
  const GG = [120, 118, 112];
  const gargoyle = defineModel('Gárgola', [[5, 6, 0, 11, 11, 10, GG], [5.5, 7, 10, 10.5, 11.5, 15, GG], [7, 7.5, 15, 9, 8.5, 16, [90, 88, 84]], [3, 9, 2, 5, 13, 8, GG], [11, 9, 2, 13, 13, 8, GG],
    [5.5, 11.5, 11, 6.5, 12.5, 12, GG], [9.5, 11.5, 11, 10.5, 12.5, 12, GG], [6, 4, 2, 10, 6, 7, GG]], { wall: true, sound: 'stone' });
  const pinnacle = defineModel('Pináculo gótico', [[4, 0, 4, 12, 4, 12, GS], [5, 4, 5, 11, 9, 11, GS], [6, 9, 6, 10, 12, 10, GS], [7, 12, 7, 9, 15, 9, GS], [7.5, 15, 7.5, 8.5, 16, 8.5, GS],
    [3.5, 8, 7, 5, 9, 9, GS], [11, 8, 7, 12.5, 9, 9, GS], [7, 8, 3.5, 9, 9, 5, GS], [7, 8, 11, 9, 9, 12.5, GS], [5, 11.5, 7.25, 6, 12.5, 8.75, GS], [10, 11.5, 7.25, 11, 12.5, 8.75, GS]],
    { round: true, sound: 'stone', canStay: solidBelow });
  const starVault = paint('Bóveda estrellada', (x, y, a) => {
    const star = (cx, cy) => { const dx = Math.abs(x - cx), dy = Math.abs(y - cy); return (dx === 0 && dy <= 1) || (dy === 0 && dx <= 1); };
    return star(3, 4) || star(11, 2) || star(8, 10) || star(14, 13) || star(2, 13) ? [236, 196, 80] : a.vary([34, 52, 120], 0.04);
  });
  const fakeAshlar = paint('Sillares fingidos', (x, y, a) => (y % 8 === 7 || (x + ((y >> 3) & 1) * 8) % 16 === 15 ? a.vary([170, 60, 50], 0.05) : a.vary([236, 228, 212], 0.02)));

  // ===================== BARROCO =====================
  const OCH = [206, 168, 104];
  const barF = (x, y, a) => { const row = y >> 3, off = (row & 1) * 8; return a.vary(sh(OCH, y % 8 === 7 || (x + off) % 16 === 15 ? 0.78 : pixNoise(x >> 1, y >> 1, 77) > 0.86 ? 0.92 : 1), 0.03); };
  const barMat = material('Piedra dorada barroca', barF, 'piedra dorada barroca');
  const tMarbleB = T((x, y, a) => a.vary(sh([232, 226, 216], Math.abs(Math.sin(x * 0.5 + y * 0.3)) < 0.08 ? 0.84 : 1), 0.02));
  const tGold = T((x, y, a) => a.vary(sh([222, 176, 70], 0.85 + ((x + y * 2) % 5) * 0.05), 0.04));
  // Salomónica: el fuste da dos vueltas por bloque (ocho tramos de 2, cada uno corrido alrededor del centro).
  const salomonic = (name, tile, capT) => stackColumn(name, tile,
    (y0, y1) => { const out = []; for (let k = 0; k < 16; k++) { const a0 = k, a1 = k + 1; if (a1 <= y0 || a0 >= y1) continue; const ang = (k / 8) * Math.PI * 2, ox = Math.cos(ang) * 1.3, oz = Math.sin(ang) * 1.3; out.push(B([5.25 + ox, Math.max(a0, y0), 5.25 + oz, 10.75 + ox, Math.min(a1, y1), 10.75 + oz], tile)); } out.push(B([6.5, y0, 6.5, 9.5, y1, 9.5], tile)); return out; },
    [B([2.5, 0, 2.5, 13.5, 1.5, 13.5], capT), B([3.5, 1.5, 3.5, 12.5, 2.5, 12.5], capT)], [B([3, 13, 3, 13, 14.5, 13], capT), B([2, 14.5, 2, 14, 16, 14], capT)], 2.5, 13);
  const salMarble = salomonic('Columna salomónica de mármol', tMarbleB, tMarbleB);
  const salGold = salomonic('Columna salomónica dorada', tGold, tGold);
  const retablo = big('Retablo dorado', (a, X, Y) => {
    const dx = Math.abs(X - 23.5), frame = X < 3 || X > 44 || Y < 3 || Y > 44;
    const niche = dx < 7 && Y > 12 && Y < 40 && (Y > 19 || Math.hypot(dx, Y - 19) < 7);
    const twist = (dx > 13 && dx < 17) && Math.sin(Y * 0.7 + (X > 24 ? 0 : Math.PI)) > 0;
    if (niche) return a.vary([70, 40, 30], 0.05);
    if (frame || twist || (Y > 40 && Y < 44)) return a.vary([240, 196, 90], 0.05);
    return a.vary(sh([200, 150, 60], 0.85 + ((X * 7 + Y * 3) % 9) * 0.03), 0.04);
  });
  const yeseria = paint('Yesería barroca', (x, y, a) => { const c = Math.abs(Math.sin(x * 0.8) * Math.cos(y * 0.8)); return c > 0.6 ? a.vary([226, 190, 96], 0.04) : a.vary([246, 242, 232], 0.02); });
  const goldLeaf = paint('Pan de oro', (x, y, a) => a.vary(sh([230, 186, 80], 0.9 + ((x + y) % 4) * 0.04), 0.03));
  const WH = [238, 234, 226], GD = [222, 176, 70];
  const niche = defineModel('Hornacina', [[1, 0, 0, 3, 16, 4, WH], [13, 0, 0, 15, 16, 4, WH], [1, 0, 0, 15, 2, 5, WH], [3, 2, 0, 13, 12, 1, [90, 70, 60]], [1, 12, 0, 15, 14, 5, WH], [3, 14, 0, 13, 16, 3, GD],
    [6, 2, 1, 10, 3, 3, GD]], { wall: true, sound: 'stone' });
  const console1 = defineModel('Ménsula de volutas', [[5, 10, 0, 11, 16, 8, WH], [5, 6, 0, 11, 10, 5, WH], [5, 3, 0, 11, 6, 3, WH], [5.5, 11, 8, 10.5, 15, 9, GD], [5.5, 6.5, 5, 10.5, 9.5, 6, GD]], { wall: true, sound: 'stone' });

  // ===================== COLONIAL =====================
  const quarryF = (x, y, a) => { const row = y >> 2, off = (row & 1) * 4; return a.vary(y % 4 === 3 || (x + off) % 8 === 7 ? [170, 120, 116] : sh([214, 158, 150], pixNoise(x >> 2, row, 79) > 0.7 ? 0.93 : 1), 0.04); };
  const quarry = material('Cantera rosa', quarryF, 'cantera rosa');
  const limeF = (c) => (x, y, a) => a.vary(sh(c, 0.96 + Math.abs(Math.sin(x * 0.4 + y * 0.9)) * 0.06), 0.02);
  const indigo = material('Encalado añil', limeF([70, 110, 190]), 'encalado añil');
  const ochre = material('Encalado ocre', limeF([222, 170, 80]), 'encalado ocre');
  const talavera = paint('Azulejo de Talavera', (x, y, a) => {
    const dx = Math.abs(x - 7.5), dy = Math.abs(y - 7.5), r = Math.hypot(dx, dy);
    if (x === 0 || y === 0) return a.vary([200, 196, 186], 0.02);
    if (r < 2) return a.vary([230, 180, 50], 0.04);
    if (r < 5.5 && (dx < 1.2 || dy < 1.2 || Math.abs(dx - dy) < 1)) return a.vary([30, 60, 160], 0.04);
    if (dx > 6 && dy > 6) return a.vary([30, 60, 160], 0.04);
    return a.vary([244, 240, 228], 0.02);
  });
  const talaveraFloor = paint('Suelo de Talavera', (x, y, a) => { const c = (x >> 2) + (y >> 2); return a.vary(c % 2 ? [244, 240, 228] : (x + y) % 4 === 0 ? [230, 180, 50] : [40, 70, 160], 0.03); }, 'floor');
  const WD = [110, 70, 40], WDk = [80, 50, 30];
  const balcony = defineModel('Balcón cerrado de madera', [[0, 0, 0, 16, 2, 13, WD], [0, 2, 11, 16, 8, 13, WD], [0, 8, 11.5, 1, 14, 12.5, WDk], [15, 8, 11.5, 16, 14, 12.5, WDk], [5, 8, 11.5, 6, 14, 12.5, WDk],
    [10, 8, 11.5, 11, 14, 12.5, WDk], [0, 11, 11.5, 16, 11.6, 12.5, WDk], [0, 14, 0, 16, 16, 13.5, WD], [0, 2, 0, 1, 14, 11, WD], [15, 2, 0, 16, 14, 11, WD], [3, 4, 12.9, 13, 6, 13.2, [140, 96, 56]]],
    { wall: true, sound: 'wood' });
  const IRN = [50, 48, 52], grille = [[0, 0, 0, 16, 1, 8, IRN], [0, 15, 0, 16, 16, 8, IRN], [0, 1, 0, 1, 15, 8, IRN], [15, 1, 0, 16, 15, 8, IRN]];
  for (const x of [3.5, 7.5, 11.5]) grille.push([x, 1, 7, x + 1, 15, 8, IRN]);
  for (const y of [5, 10]) grille.push([1, y, 7, 15, y + 1, 8, IRN]);
  grille.push([6.5, 12, 6.5, 9.5, 14, 7.5, IRN]);
  const reja = defineModel('Reja voladiza colonial', grille, { wall: true, sound: 'metal' });
  const studded = (part) => T((x, y, a) => {
    const frame = x <= 1 || x >= 14 || (part === 'up' && y <= 1) || (part === 'low' && y >= 14);
    if (frame) return a.vary(sh(WD, 0.75), 0.05);
    if (x % 4 === 3 && y % 4 === 2) return [40, 36, 34];   // clavos
    return a.vary(sh(WD, 0.95 + (x % 3 === 0 ? -0.08 : 0)), 0.04);
  });
  const portal = door('Portón colonial tachonado', studded('low'), studded('up'), studded('mid'), { sound: 'wood', fill: 10 });
  const tWood = T((x, y, a) => a.vary(sh(WD, 0.9 + ((x * 3 + (y >> 2)) % 5) * 0.03), 0.04));
  // Apilable como las columnas: la zapata, solo arriba del todo; el pie, abajo.
  const post = stackColumn('Pie derecho con zapata', tWood, (y0, y1) => [B([6, y0, 6, 10, y1, 10], tWood)],
    [B([5.5, 0, 5.5, 10.5, 1, 10.5], tWood)], [B([1, 13, 6, 15, 16, 10], tWood), B([1, 12, 6.5, 3, 13, 9.5], tWood), B([13, 12, 6.5, 15, 13, 9.5], tWood)], 1, 13, 'wood');

  // --- Menú ---
  add('Construcción', 'Piedra y roca', [gothMat.mat, barMat.mat, quarry.mat, indigo.mat, ochre.mat]);
  const fams = [gothMat, barMat, quarry, indigo, ochre];
  add('Formas', 'Escaleras', fams.map((m) => m.fam.stairs));
  add('Formas', 'Losas', fams.map((m) => m.fam.slab));
  add('Formas', 'Muros', fams.map((m) => m.fam.wall));
  add('Arquitectura', 'Columnas', [pillar, salMarble, salGold, post]);
  add('Arquitectura', 'Arcos y bóvedas', [flyKit]);
  add('Puertas y ventanas', 'Ventanas y contraventanas', [roseKit, ogiveKit, balcony, reja]);
  add('Puertas y ventanas', 'Puertas', [portal]);
  add('Tejados', 'Remates', [pinnacle, gargoyle]);
  add('Pinturas', 'Techos', [starVault]);
  add('Pinturas', 'Revestimientos', [fakeAshlar, yeseria, goldLeaf, talavera]);
  add('Pinturas', 'Suelos', [talaveraFloor]);
  add('Pinturas', 'Motivos grandes', [retablo]);
  add('Adornos', 'Adornos', [niche, console1]);
  Object.assign(STY12, { balconyBase: balcony, gPiece, tGoth, gBlue, gRed, gGold, gGreen, pillar, salMarble, salGold, roseKit, ogiveKit, flyKit, gargoyle, pinnacle, retablo, balcony, reja, portal, post });
}

// ---------- Rosetones con vidrieras de otras medidas ----------
// De 2 x 2, 4 x 4 y 5 x 5 (el de 3 x 3, más arriba): el mismo dibujo, a la escala de cada uno (aro, radios, anillo y
// centro); en el de 2, ocho radios. Van al final: sus formas y números son los últimos.
{
  const { maskFamily, maskKit, add } = ST12, S = STY12;
  STY12.roses = [S.roseKit];
  for (const N of [2, 4, 5]) {
    const R = 8 * N, k = N / 3, spokes = N === 2 ? 8 : 12, step = (Math.PI * 2) / spokes;
    const fam = maskFamily(N, N, (X, Y) => {
      const dx = X + 0.5 - R, dy = Y + 0.5 - R, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx), j = Math.round(a / step), off = Math.abs(a - j * step) * r;
      if (r > R) return 'w';
      if (r > R - 2.5 * k || r < 3.5 * k || (r > 9 * k && r < 10.8 * k) || (r > 10.8 * k && off < 0.9 * Math.max(1, k * 0.8)) || (r < 9 * k && Math.abs(Math.abs(a) % (Math.PI / 3)) * r < 0.7 * Math.max(1, k * 0.8))) return 's';
      if (r < 9 * k) return 'y';
      return j % 2 ? 'b' : (r > 16 * k ? 'r' : 'v');
    }, { w: { t: S.tGoth }, s: { t: S.tGoth, z: [6, 10] }, b: { t: S.gBlue, z: [7.5, 8.5] }, r: { t: S.gRed, z: [7.5, 8.5] }, y: { t: S.gGold, z: [7.5, 8.5] }, v: { t: S.gGreen, z: [7.5, 8.5] } });
    STY12.roses.push(maskKit('Rosetón con vidrieras de ' + N + ' × ' + N, fam, S.gPiece, S.tGoth));
  }
  STY12.roses.sort((a, b) => BLOCKS[a].name.localeCompare(BLOCKS[b].name));
  // En el menú, juntos y por orden de medida, donde estaba el de 3 x 3.
  for (const t of INVENTORY_TABS) for (const g of t.groups || []) {
    const i = g.items.indexOf(S.roseKit);
    if (i >= 0) { g.items.splice(i, 1, ...STY12.roses); t.items = t.groups.flatMap((x) => x.items); }
  }
}

// ---------- Balcones de dos alturas, corridos y de varios pisos ----------
// Dos piezas que se ponen de un clic (abajo el cuerpo, arriba la parte alta con el tejadillo) y que se unen con las de al
// lado en un balcón corrido (los laterales, solo en los extremos). Con el balcón en la mano (Game.placeBlock): clic encima
// de uno, un piso más (de parte alta: así se hacen galerías de tres o más alturas; el tejadillo queda solo arriba del todo
// y las ménsulas solo abajo); clic en un lateral, otro al lado con la misma orientación. Se puede entrar: suelo y frente
// macizos (en el abierto, la barandilla), y se sostiene aunque se abra la pared de detrás para entrar (le basta la pared
// de debajo o de encima, estar en fila con otro que se sostenga o encima de otro balcón). Se pinta entero de un clic
// (agachado: todo el balcón seguido). Referencia: la pared en z = 0, la calle en z+. Diseños: cerrado de madera con
// celosía (el de los estilos, colonial: Lima, Canarias; su cuerpo es el balcón de antes), miradores acristalados (como las
// galerías de A Coruña) en blanco, verde de forja y madera, y balcón canario abierto, de balaustres torneados.
// Casillas que no se pintan aunque se pinte la pieza (el cristal y las vidrieras de balcones y miradores: mesher.js).
const NOPAINT_TILES = new Set();
// Dentro y fuera: en balcones y miradores, cada parte se pinta por separado por dentro (las caras que miran al hueco del
// balcón o del mirador, o hacia la casa) y por fuera. withInner marca en cada caja ya girada (inner: un bit por cara,
// como FACES de mesher.js) las caras de dentro; inside(X, Y, Z) dice, en dieciseisavos y sin girar, si un punto está
// dentro. La pintura de dentro va en la capa de encima del valor de la parte (PV.decal: en estas piezas no hay capas;
// INNER_NONE = sin pintar por dentro aunque fuera lo esté; 0 = como fuera, lo de antes).
const INNER_NONE = 65535;
// covered(p, X, Y, Z): si el punto queda tapado por otra caja de la misma capa (los escalones de las diagonales de los
// miradores): en las caras de los lados se miran varios puntos y cuenta lo que se ve de la cara, no su centro.
function withInner(parts, d, inside, covered) {
  const out = rotParts(parts, d), rp = (x, z) => { const r = rot16([x, 0, z, x, 0, z], d); return [r[0], r[2]]; };
  const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const map = DIRS.map(([dx, dy, dz]) => {
    if (dy) return dy > 0 ? 2 : 3;
    const a = rp(8, 8), b = rp(8 + dx, 8 + dz), v = [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])];
    return DIRS.findIndex((q) => q[1] === 0 && q[0] === v[0] && q[2] === v[1]);
  });
  parts.forEach((p, i) => {
    const c = [(p[0] + p[3]) / 2, (p[1] + p[4]) / 2, (p[2] + p[5]) / 2], h = [(p[3] - p[0]) / 2 + 0.05, (p[4] - p[1]) / 2 + 0.05, (p[5] - p[2]) / 2 + 0.05];
    let m = 0;
    DIRS.forEach((q, f) => {
      const P = [c[0] + q[0] * h[0], c[1] + q[1] * h[1], c[2] + q[2] * h[2]];
      let yes = inside(P[0], P[1], P[2]);
      if (covered && !q[1]) {
        const a = q[0] ? 2 : 0, lo = p[a], hi = p[a + 3];
        let n = 0, k = 0;
        const N = Math.max(8, Math.ceil((hi - lo) / 0.2));
        for (let i = 0; i < N; i++) { const S = P.slice(); S[a] = lo + ((i + 0.5) / N) * (hi - lo); if (covered(p, S[0], S[1], S[2])) continue; n++; if (inside(S[0], S[1], S[2])) k++; }
        if (n) yes = k * 2 >= n;
      }
      if (yes) m |= 1 << map[f];
    });
    out[i].inner = m;
  });
  return out;
}
STY12.balconies = [];
{
  const leftOf = [0, 1, 2, 3].map((d) => { const b = rot16([0, 0, 7, 0.5, 16, 9], d); return b[3] <= 1 ? 3 : b[0] >= 15 ? 1 : b[5] <= 1 ? 0 : 2; });
  // o: corbels (las ménsulas de abajo), roof (el tejadillo de arriba), hL y hU (hasta dónde llega el frente macizo, para
  // no caerse: abajo y arriba; 0, nada).
  const make = (name, lower, upper, sides, lb, extra, o) => {
    // cont: lo de la parte alta que solo va con otro piso encima (la cristalera o la celosía hasta arriba); sin él, la
    // cornisa y el tejadillo (roof). Los laterales, sides[kind](x0, v): v, si hay piso encima (arriba) o debajo (abajo).
    const group = 'balcon:' + name, { corbels, roof, cont = [], hL = 16, hU = 12 } = o;
    // Formas: [orientación][lados unidos][con algo encima (arriba) o debajo (abajo)].
    const shapes = (parts, kind, opt, alt) => [0, 1, 2, 3].map((d) => [0, 1, 2, 3].map((m) => [0, 1].map((v) =>
      withInner(separateParts([...parts, ...(v ? alt : opt), ...(m & 1 ? [] : sides[kind](0, v)), ...(m & 2 ? [] : sides[kind](15, v))]), d,
        // (Dentro: detrás del frente, por encima del suelo y, arriba del todo, por debajo de la cornisa.)
        (X, Y, Z) => X > 0 && X < 16 && Z < 14.3 && Y > 0 && Y < (kind === 'upper' && !v ? 11 : 16)))));
    const LOW = shapes(lower, 'lower', corbels, []), UP = shapes(upper, 'upper', roof, cont);
    const colRef = (kind, m) => { const h = kind === 'lower' ? hL : hU, y0 = kind === 'lower' ? 1.5 : 0, out = kind === 'lower' ? [[0, 0, 0, 16, 1.5, 15.5]] : [];
      if (h > y0) { out.push([0, y0, 13.5, 16, h, 15.5]); if (!(m & 1)) out.push([0, y0, 0, 1, h, 15.5]); if (!(m & 2)) out.push([15, y0, 0, 16, h, 15.5]); } return out; };
    const COL = { lower: [0, 1, 2, 3].map((d) => [0, 1, 2, 3].map((m) => colRef('lower', m).map((b) => box(rot16(b, d))))), upper: [0, 1, 2, 3].map((d) => [0, 1, 2, 3].map((m) => colRef('upper', m).map((b) => box(rot16(b, d))))) };
    if (lb === undefined) {
      lb = newIds(4);
      for (let d = 0; d < 4; d++) defBlock(lb + d, name, colorTile(lower[0][6]), { shape: 'boxes', boxes: LOW[d][0][0], opaque: false, blocksLight: false, cullSelf: false, sound: 'wood',
        item: lb, place: (c) => (c.n[1] === 0 ? lb + dirIndex(-c.n[0], -c.n[2]) : null), rotate: (id) => lb + ((id - lb + 1) % 4) });
    }
    const ub = newIds(4);
    const mine = (n) => BLOCKS[n].paintGroup === group;
    const fn = (base, kind) => (get, x, y, z, id, collide) => {
      const d = id - base, L = DIR_XZ[leftOf[d]], R = DIR_XZ[(leftOf[d] + 2) % 4];
      const same = (dx, dz) => { const n = get(x + dx, y, z + dz); return mine(n) && BLOCKS[n].balconyKind === kind && BLOCKS[n].balconyDir === d; };
      const m = (same(L[0], L[1]) ? 1 : 0) + (same(R[0], R[1]) ? 2 : 0);
      if (collide) return COL[kind][d][m];
      return (kind === 'lower' ? LOW : UP)[d][m][mine(get(x, kind === 'lower' ? y - 1 : y + 1, z)) ? 1 : 0];
    };
    for (let d = 0; d < 4; d++) {
      const [bx, bz] = DIR_XZ[d];
      Object.assign(BLOCKS[lb + d], { boxes: LOW[d][0][0], solid: true, balconyKind: 'lower', balconyDir: d, balconyUpper: ub + d, balconyLower: lb + d, tallUpper: ub + d, shapeFn: fn(lb, 'lower'),
        // Se sostiene con la pared de detrás (en su altura, la de debajo o la de encima del hueco), en fila con otro o encima de otro balcón.
        canStay: (get, x, y, z) => BLOCKS[get(x + bx, y, z + bz)].solid || BLOCKS[get(x + bx, y - 1, z + bz)].solid || BLOCKS[get(x + bx, y + 2, z + bz)].solid || mine(get(x, y - 1, z)) ||
          DIR_XZ.some(([dx, dz]) => mine(get(x + dx, y, z + dz)) && BLOCKS[get(x + dx, y, z + dz)].balconyKind === 'lower') }, extra);
      defBlock(ub + d, name, colorTile(lower[0][6]), Object.assign({ shape: 'boxes', boxes: UP[d][0][0], opaque: false, blocksLight: false, cullSelf: false, solid: true, sound: 'wood',
        item: lb, hiddenItem: true, balconyKind: 'upper', balconyDir: d, balconyUpper: ub + d, balconyLower: lb + d, rotate: (id) => ub + ((id - ub + 1) % 4), shapeFn: fn(ub, 'upper'),
        canStay: (get, x, y, z) => mine(get(x, y - 1, z)) }, extra));
      for (const id of [lb + d, ub + d]) { Object.assign(BLOCKS[id], { domeAt: true, paintGroup: group }); PAINTABLE_CACHE[id] = 0; }
    }
    BLOCKS[lb].itemBoxes = rotParts(separateParts([...lower, ...corbels, ...sides.lower(0, 0), ...sides.lower(15, 0)]), 2);
    STY12.balconies.push(lb);
    return lb;
  };
  const corbels = (c) => { const o = []; for (const x of [2.5, 11.5]) o.push([x, -5, 0, x + 2, 0, 4, c], [x, -3.5, 4, x + 2, 0, 8, c], [x, -2, 8, x + 2, 0, 12, c], [x, -1, 12, x + 2, 0, 14.5, c]); return o; };
  const roof = (c) => [[0, 12, 0, 16, 13, 16.5, c], [0, 13, 0, 16, 14, 13, c], [0, 14, 0, 16, 15, 9.5, c], [0, 15, 0, 16, 16, 5, c]];

  // --- Cerrado de madera con celosía ---
  {
    const WD = [110, 70, 40], WDk = [74, 46, 28], WDl = [140, 96, 58];
    const lower = [[0, 0, 0, 16, 1.5, 15.5, WD], [0, -0.6, 14.5, 16, 1, 16, WDk], [0, 1.5, 13.5, 16, 3, 15.2, WDk], [7.5, 3, 13.8, 8.5, 10, 15, WDk],
      [1, 3, 14, 7.5, 10, 14.6, WD], [1.8, 3.8, 14.6, 6.7, 9.2, 14.9, WDl], [3.7, 5.6, 14.9, 4.8, 7.4, 15.15, WDk],
      [8.5, 3, 14, 15, 10, 14.6, WD], [9.3, 3.8, 14.6, 14.2, 9.2, 14.9, WDl], [11.2, 5.6, 14.9, 12.3, 7.4, 15.15, WDk],
      [0, 10, 13.3, 16, 11, 15.3, WDk], [0, 11, 13.6, 16, 11.5, 15, WD], [0, 13.5, 14, 16, 14, 14.5, WDk]];
    for (let x = 1.25; x < 15; x += 1.5) lower.push([x, 11.5, 14, x + 0.5, 16, 14.5, WDk]);
    const upper = [[0, 9, 13.2, 16, 10.5, 15.5, WD], [5.2, 0, 13.6, 6, 9.5, 15, WD], [10, 0, 13.6, 10.8, 9.5, 15, WD]];
    const cont = [[0, 13, 14, 16, 13.5, 14.5, WDk]];
    for (let x = 1.25; x < 15; x += 1.5) { upper.push([x, 0, 14, x + 0.5, 9, 14.5, WDk]); cont.push([x, 10.5, 14, x + 0.5, 16, 14.5, WDk]); }
    for (const y of [3, 6]) upper.push([0, y, 14, 16, y + 0.5, 14.5, WDk]);
    const top = [[0, 11.2, 12.8, 16, 12, 16, WD], ...roof(WDk)];
    for (let x = 0; x < 16; x += 2) top.push([x + 0.4, 10.5, 15, x + 1.3, 11.2, 15.6, WDk]);
    make('Balcón cerrado de madera', lower, upper, { lower: (x0) => [[x0, 1.5, 0, x0 + 1, 16, 15, WD], [x0 - 0.1, 10, 1, x0 + 1.1, 11, 15.3, WDk]],
      upper: (x0, v) => [[x0, 0, 0, x0 + 1, v ? 16 : 12, 15, WD], [x0 - 0.1, 9, 1, x0 + 1.1, 10.5, 15.5, WD]] }, STY12.balconyBase, {}, { corbels: corbels(WDk), roof: top, cont });
  }

  // --- Miradores acristalados ---
  const glass = newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, [224, 238, 246], x === 0 || y === 0 ? 70 : (x + y) % 13 === 0 ? 60 : 26); })   // (transparente: casi sin color, con un brillo en los bordes);
  NOPAINT_TILES.add(glass);
  const mirador = (name, F, Fk) => {
    const lower = [[0, 0, 0, 16, 1.5, 15.5, F], [0, -0.6, 14.5, 16, 1, 16, Fk], [0, 1.5, 14, 16, 7, 15, F], [1, 2.5, 15, 7, 6, 15.3, Fk], [9, 2.5, 15, 15, 6, 15.3, Fk],
      [0, 7, 13.6, 16, 8, 15.6, F], [0, 8, 14.3, 16, 16, 14.7, glass], [7.6, 8, 14, 8.4, 16, 15, F], [3.6, 8, 14.1, 4.1, 16, 14.9, F], [11.9, 8, 14.1, 12.4, 16, 14.9, F], [0, 12, 14, 16, 12.6, 15, F]];
    const upper = [[0, 0, 14.3, 16, 10, 14.7, glass], [7.6, 0, 14, 8.4, 10, 15, F], [3.6, 0, 14.1, 4.1, 10, 14.9, F], [11.9, 0, 14.1, 12.4, 10, 14.9, F],
      [0, 3, 14, 16, 3.5, 15, F], [0, 6.5, 14, 16, 7, 15, F], [0, 10, 13.6, 16, 11.5, 15.6, F]];
    const cont = [[0, 11.5, 14.3, 16, 16, 14.7, glass], [7.6, 11.5, 14, 8.4, 16, 15, F], [3.6, 11.5, 14.1, 4.1, 16, 14.9, F], [11.9, 11.5, 14.1, 12.4, 16, 14.9, F]];
    const top = [[0, 11.5, 13, 16, 12.5, 16, F], [0, 12.5, 0, 16, 13.5, 16.2, Fk], [0, 13.5, 0, 16, 14.5, 11, Fk], [0, 14.5, 0, 16, 15.5, 6, Fk]];
    return make(name, lower, upper, {
      lower: (x0) => [[x0, 1.5, 0, x0 + 1, 7, 15, F], [x0 + 0.3, 7, 0.5, x0 + 0.7, 16, 14.5, glass], [x0, 1.5, 14, x0 + 1, 16, 15.2, F], [x0, 7, 0, x0 + 1, 8, 14, F]],
      upper: (x0, v) => [[x0 + 0.3, 0, 0.5, x0 + 0.7, 10, 14.5, glass], ...(v ? [[x0 + 0.3, 11.5, 0.5, x0 + 0.7, 16, 14.5, glass]] : []), [x0, 0, 14, x0 + 1, v ? 16 : 12.5, 15.2, F],
        [x0, 10, 0, x0 + 1, 11.5, 14, F], [x0, 3, 0.5, x0 + 1, 3.5, 14, F]],
    }, undefined, { transparent: true, sound: 'glass' }, { corbels: corbels(Fk), roof: top, cont });
  };
  mirador('Mirador acristalado blanco', [236, 234, 228], [200, 198, 192]);
  mirador('Mirador acristalado verde de forja', [52, 92, 70], [36, 66, 50]);
  mirador('Mirador acristalado de madera', [110, 70, 40], [74, 46, 28]);

  // --- Balcón canario abierto ---
  {
    const WD = [96, 64, 40], WDk = [66, 42, 26];
    const lower = [[0, 0, 0, 16, 1.5, 15.5, WD], [0, -0.6, 14.5, 16, 1, 16, WDk], [0, 1.5, 13.8, 16, 2.5, 15, WDk], [0, 9.5, 13.4, 16, 11, 15.4, WD]];
    for (let x = 1.1; x < 15; x += 2) lower.push([x, 2.5, 14.1, x + 0.8, 9.5, 14.7, WD], [x - 0.2, 4.5, 13.95, x + 1, 6.2, 14.85, WDk]);
    lower.push([7.4, 11, 13.8, 8.6, 16, 15, WD]);
    const upper = [[7.4, 0, 13.8, 8.6, 11, 15, WD]], cont = [[7.4, 11, 13.8, 8.6, 16, 15, WD]];
    const top = [[7, 9, 13.4, 9, 11, 15.4, WDk], [0, 11, 13, 16, 12, 15.6, WD], ...roof(WDk)];
    make('Balcón canario abierto', lower, upper, {
      lower: (x0) => { const o = [[x0, 1.5, 0, x0 + 1, 2.5, 15, WDk], [x0, 9.5, 0, x0 + 1, 11, 15.4, WD], [x0, 1.5, 13.8, x0 + 1.2, 16, 15.2, WD]]; for (let z = 2; z < 14; z += 2) o.push([x0 + 0.1, 2.5, z, x0 + 0.9, 9.5, z + 0.8, WD]); return o; },
      upper: (x0, v) => [[x0, 0, 13.8, x0 + 1.2, v ? 16 : 12, 15.2, WD], ...(v ? [] : [[x0, 11, 0, x0 + 1, 12, 15.6, WD]])],
    }, undefined, {}, { corbels: corbels(WDk), roof: top, cont, hL: 11, hU: 0 });
  }
  for (const t of INVENTORY_TABS) for (const g of t.groups || []) {
    const k = g.items.indexOf(STY12.balconyBase);
    if (k >= 0) { g.items.splice(k + 1, 0, ...STY12.balconies.filter((x) => x !== STY12.balconyBase)); t.items = t.groups.flatMap((x) => x.items); }
  }
}

// ---------- Acueducto: pintable y con su acequia ----------
// La pieza del acueducto se pinta (un clic, la pieza; agachado, todo el acueducto seguido). Y el tramo lleva encima una
// acequia de su misma piedra (Acequia de acueducto), que se une con las de los tramos de al lado y con cualquier otra
// acequia: el agua corre por lo alto del acueducto y sigue por las del suelo.
{
  const named = (n) => BLOCKS.findIndex((d) => d && d.name === n && d.id === (d.item ?? d.id));
  const piece = named('Pieza de acueducto'), kit = named('Tramo de acueducto'), acq = named('Acequia de piedra');
  Object.assign(BLOCKS[piece], { domeAt: true }); PAINTABLE_CACHE[piece] = 0;
  // La acequia de acueducto: la de piedra, con la piedra del acueducto.
  const src = BLOCKS[acq], aqAcq = cube('Acequia de acueducto', 0, { shape: 'boxes', boxes: src.boxes, opaque: false, cullSelf: false, sound: 'stone', acequia: true, shapeFn: src.shapeFn });
  BLOCKS[aqAcq].tex = BLOCKS[piece].tex.slice();
  // El tramo: lo de siempre y, encima de cada columna, la acequia.
  const cells = BLOCKS[kit].kit.cells;
  BLOCKS[kit].kit.cells = (x, y, z, f, M) => {
    const out = cells(x, y, z, f, M), top = new Map();
    for (const c of out) { const k = c[0] + ',' + c[2]; if (!top.has(k) || top.get(k)[1] < c[1]) top.set(k, c); }
    for (const c of top.values()) out.push([c[0], c[1] + 1, c[2], aqAcq]);
    return out;
  };
  BLOCKS[kit].kit.size = BLOCKS[kit].kit.size.replace(/(\d+) de alto/, (m, h) => (+h + 1) + ' de alto (con la acequia)');
  for (const t of INVENTORY_TABS) for (const g of t.groups || []) { const i = g.items.indexOf(acq); if (i >= 0 && !g.items.includes(aqAcq)) { g.items.splice(i + 2, 0, aqAcq); t.items = t.groups.flatMap((x) => x.items); } }
  STY12.aqAcq = aqAcq;
}

// ---------- Miradores poligonales: octogonal y hexagonal ----------
// Medio octógono (lados a 45°) o medio hexágono (a 60°) de tres bloques de ancho, contra la pared: el del medio, de
// frente; los de los lados, en diagonal. De dos alturas, de un clic: suelo, zócalo, cristaleras con parteluces en las
// esquinas y en medio de cada lado, cornisa y tejadillo a cuatro aguas que sigue el polígono. Con el mirador en la mano,
// clic encima: un piso más (el tejadillo, solo arriba del todo). Se puede entrar (suelo y paredes macizos) y se pinta
// entero de un clic (agachado: todo el mirador). Planta (en píxeles): X de 0 a 48 a lo largo de la pared (las tres
// piezas), Z de 0 (la pared) a 16 (la calle); las diagonales, x = a + k z (izquierda) y x = 48 - a - k z (derecha).
STY12.bays = [];
{
  const glass = newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, [224, 238, 246], x === 0 || y === 0 ? 70 : (x + y) % 13 === 0 ? 60 : 26); })   // (transparente: casi sin color, con un brillo en los bordes);
  // Entre lo medieval y lo modernista: base de piedra en saledizo con ménsulas escalonadas (como las ventanas voladas de
  // los castillos), carpintería de hierro verde, una franja de vidriera de colores arriba y tejado apuntado de cobre con
  // verdín, con su pináculo dorado.
  // Cuatro paños por bloque, de colores suaves y translúcidos, con plomo fino. El plomo va solo en 0 y 8 (no en 15): al
  // repetirse, una sola línea en cada junta (con plomo en 0 y en 15 salían dos pegadas, una raya negra gruesa). Cada paño,
  // con un brillo en su borde de arriba a la izquierda y algo más oscuro en el de abajo a la derecha, como vidrio.
  const vitral = newTile((a, t) => {
    const C = [[230, 184, 96], [104, 168, 178], [214, 134, 124], [164, 200, 132]];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (x % 8 === 0 || y % 8 === 0) { a.px(t, x, y, [62, 56, 48], 255); continue; }
      const u = x % 8, v = y % 8, c = C[(x >> 3) + (y >> 3) * 2], f = u === 1 || v === 1 ? 1.14 : u === 7 || v === 7 ? 0.88 : 1;
      a.px(t, x, y, c.map((q) => Math.min(255, Math.round(q * f))), 165);
    }
  });
  NOPAINT_TILES.add(glass); NOPAINT_TILES.add(vitral);
  const IR = [44, 74, 60], ST = [196, 188, 170], STk = [168, 160, 142], CU = [78, 142, 120], CUk = [60, 116, 98], GOLD = [210, 170, 70], F = IR;
  // La jamba: la misma piedra, pero su propio color (un pelo distinto): así se pinta aparte de la base (PART_TILE: parte 1).
  const JB = [197, 189, 171];
  // Cada capa, un pelo más alta y más baja que la anterior: dos capas no dejan caras en el mismo plano (parpadearían).
  // (y también un pelo más estrecha en horizontal: ni de lado coinciden)
  // (Salvo en los bordes de la pieza, X = 0 y 16, y entre las filas de medio píxel (en Z, solo en el frente): ahí cada
  // capa llega justo y toca lo de al lado, sin rendija por la que se vea lo de dentro.)
  const L = (layers) => layers.flatMap((arr, i) => arr.map((b) => { const e = i * 0.003; return [b[0] <= 0 ? b[0] : b[0] + e, b[1] - i * 0.004, b[2], b[3] >= 16 ? b[3] : b[3] - e, b[4] + i * 0.004, b[5] >= 15.99 ? b[5] - e : b[5], b[6], b[7]]; }));
  // Piezas sueltas (STY12.bayPieces): cada una de las tres, de dos de alto, para componer miradores más anchos (un extremo,
  // tantas del medio como se quiera y el otro extremo). Sus ids, al final del archivo (para no mover los de después).
  STY12.bayPieces = [];
  const bay = (name, k) => {
    const a = 16 - 16 * k, n = Math.hypot(1, k), xl = (z) => a + k * z, xr = (z) => 48 - a - k * z;
    // La geometría de una pieza: dL y dR quitan la diagonal de ese lado (una pieza del medio junto a otra del medio: el
    // mirador sigue recto, más ancho).
    const geo = (dL, dR) => {
      const dist = (X, Z) => Math.min(dL ? 99 : (X - xl(Z)) / n, dR ? 99 : (xr(Z) - X) / n, 16 - Z);   // a lo de fuera (negativa: fuera)
      const inside = (X, Z) => Z >= 0 && dist(X, Z) > 0, band = (t) => (X, Z) => inside(X, Z) && dist(X, Z) < t;
      const grown = (e) => (X, Z) => Z >= 0 && dist(X, Z) > -e, inset = (e) => (X, Z) => Z >= 0 && dist(X, Z) > e;
      // Parteluces: en las cuatro esquinas del polígono y en medio de cada lado.
      const pts = [[a, 0.5], [16, 15.5], [32, 15.5], [48 - a, 0.5], [24, 15.5], [(a + 16) / 2, 8], [48 - (a + 16) / 2, 8]];
      const post = (X, Z) => inside(X, Z) && pts.some(([px, pz]) => Math.abs(X - px) < 1 && Math.abs(Z - pz) < 1);
      // Jamba: junto a la pared, lo que queda fuera entre el borde de la pieza y la diagonal (en los extremos: así no queda
      // una ranura abierta ni con otro mirador al lado ni contra el borde del hueco de la pared o una pared de lado).
      const jamb = (X, Z) => Z >= 0 && Z < 1.6 && dist(X, Z) <= 0;
      return { dist, inside, band, grown, inset, post, jamb };
    };
    // m (solo en la del medio): bit 1, que a su izquierda (X = 0 de la pieza) sigue otra del medio; bit 2, a la derecha.
    // Por ese lado, sin diagonal. Los extremos llevan siempre su jamba.
    const G = (c, m) => (c === 1 ? geo(m & 1, m & 2) : geo(0, 0)), hasJamb = (c) => c !== 1;
    // Cajas de una capa (de y0 a y1) en la pieza c: filas de medio píxel a lo largo de Z, tramos seguidos en X, y las
    // filas iguales seguidas, juntas. (Medio píxel: en las diagonales, los escalones se tocan y la cristalera, los
    // travesaños y el zócalo se ven seguidos.)
    const R = 0.5, N = 16 / R;
    const rast = (c, pred, y0, y1, t, z1 = 16) => {
      const rows = [];
      for (let z = 0; z < z1 / R; z++) {
        const runs = [], at = (x) => pred(16 * c + (x + 0.5) * R, (z + 0.5) * R);
        let x = 0;
        while (x < N) { if (!at(x)) { x++; continue; } let e = x + 1; while (e < N && at(e)) e++; runs.push([x, e]); x = e; }
        rows.push(runs);
      }
      const out = [], open = new Map();
      for (let z = 0; z <= rows.length; z++) {
        const runs = z < rows.length ? rows[z] : [], keys = new Set(runs.map((r) => r.join()));
        for (const [key, b] of [...open]) if (!keys.has(key)) { out.push(b); open.delete(key); }
        for (const r of runs) { const key = r.join(); if (open.has(key)) open.get(key)[5] = (z + 1) * R; else open.set(key, [r[0] * R, y0, z * R, r[1] * R, y1, (z + 1) * R, t, (X, Z) => Z >= 0 && Z < z1 && pred(16 * c + X, Z)]); }
      }
      return out;
    };
    // (La jamba va sin el pelo de L, para que llegue justo al borde de la pieza y toque la del mirador de al lado.)
    // Abajo: las ménsulas (el polígono, cada vez más metido hacia la pared), el suelo, el antepecho de piedra con su
    // albardilla y la cristalera con sus parteluces de hierro.
    const lowerParts = (c, v, m = 0) => {
      const { inside, band, grown, inset, post, jamb, dist } = G(c, m);
      return [...L([...(v ? [] : [rast(c, inset(7.5), -7.5, -5.5, STk), rast(c, inset(5), -5.5, -3.5, ST), rast(c, inset(2.5), -3.5, -1.5, ST), rast(c, grown(0.5), -1.5, -0.1, STk, 17)]),
        // (El suelo, a ras del de la casa: su cara de arriba en Y = 0, sin escalón al entrar; una losa propia, la de dentro (se
        // pinta por dentro, aparte de las ménsulas, que acaban justo debajo). Sin ménsulas (otro piso debajo), baja más.)
        rast(c, inside, v ? -1.5 : -0.3, 0, ST), rast(c, band(1.6), 0, 7, ST), rast(c, (X, Z) => grown(0.4)(X, Z) && dist(X, Z) < 0.8, 7, 7.8, STk, 17), rast(c, (X, Z) => dist(X, Z) >= 0.8 && dist(X, Z) < 2.1, 7, 7.8, STk), rast(c, band(0.8), 7.8, 16, glass),
        rast(c, band(1.1), 12, 12.5, IR), rast(c, post, 7.8, 16, IR)]),
        ...(hasJamb(c) ? [...rast(c, jamb, v ? 0 : -1.5, 16, JB)] : [])];
    };
    // Arriba: con otro piso encima, la cristalera hasta arriba; si no, la vidriera, la cornisa de piedra y el tejado
    // apuntado de cobre (escalonado, hasta medio bloque más arriba; sin remate: se le puede poner uno encima).
    const upperParts = (c, v, m = 0) => {
      const { band, grown, inset, post, jamb, dist } = G(c, m), J = hasJamb(c);
      if (v) return [...L([rast(c, band(0.8), 0, 16, glass), rast(c, band(1.1), 3, 3.5, IR), rast(c, band(1.1), 9, 9.5, IR), rast(c, post, 0, 16, IR)]), ...(J ? rast(c, jamb, 0, 16, JB) : [])];
      // La ventana llega hasta arriba de la pieza (la cristalera, la vidriera, la cornisa y el alero) y el tejado va entero
      // encima, medio bloque más (como las ménsulas bajan medio por debajo): en el hueco de la pared no queda nada abierto.
      return [...L([rast(c, band(0.8), 0, 9, glass), rast(c, band(0.8), 9, 13.8, vitral), rast(c, band(1.1), 3, 3.5, IR), rast(c, band(1.1), 8.7, 9.1, IR), rast(c, post, 0, 14, IR),
        rast(c, (X, Z) => grown(0.6)(X, Z) && dist(X, Z) < 0.8, 14, 15, STk, 17), rast(c, (X, Z) => dist(X, Z) >= 0.8 && dist(X, Z) < 1.8, 14, 15, STk), rast(c, grown(1.0), 15, 16, CUk, 17),
        ...[1, 2, 3, 4, 5, 6].map((i) => rast(c, inset(1.3 * i), 16 + (i - 1) * 4 / 3, 16 + i * 4 / 3, i === 6 ? CUk : CU))]),
        ...(J ? rast(c, jamb, 0, 16, JB) : [])];
    };
    // (Al chocar, el suelo va justo por debajo de la pieza: se entra andando sin escalón, también con el techo a dos de alto.)
    const colParts = (c, kind, m) => { const { inside, band } = G(c, m); return kind === 'lower' ? [...rast(c, inside, -0.8, 0, ST), ...rast(c, band(1.2), 0, 16, ST)] : rast(c, band(1.2), 0, 12, ST); };
    const base = newIds(24), group = 'bay:' + name, item = newIds(1);
    for (const kind of ['lower', 'upper']) for (let c = 0; c < 3; c++) for (let d = 0; d < 4; d++) {
      const id = base + ((kind === 'lower' ? 0 : 3) + c) * 4 + d;
      // shapes[m][v]: v, si hay otro piso del mirador debajo (abajo) o encima (arriba).
      // (Dentro: en el polígono, pasada la cristalera o el antepecho, y en el alto de la pieza; o hacia la casa.)
      const inn = (m) => { const g = G(c, m); return (X, Y, Z) => Y > 0 && Y < 16 && (Z < 0 || (g.inside(16 * c + X, Z) && g.dist(16 * c + X, Z) > 0.3)); };
      // (Tapado: en la rejilla de medio píxel con la que se hizo la capa, como en rast.)
      const snap = (v) => (Math.floor(v / R) + 0.5) * R, cov = (p, X, Y, Z) => !!p[7] && p[7](snap(X), snap(Z));   // (también lo de la pieza de al lado: X fuera de 0-16)
      const shapes = [0, 1, 2, 3].map((m) => [0, 1].map((v) => withInner(kind === 'lower' ? lowerParts(c, v, m) : upperParts(c, v, m), d, inn(m), cov)));
      const cols = [0, 1, 2, 3].map((m) => colParts(c, kind, m).map((b) => box(rot16(b.slice(0, 6), d))));
      if (!shapes[0][0].length) continue;
      // Lo de al lado: a la izquierda de la pieza (su X = 0), en -DIR_XZ[d + 1]; a la derecha, en +.
      const [lx, lz] = DIR_XZ[(d + 1) % 4];
      const mid = (b) => b.bayBase === base && b.bayDir === d && b.bayKind === kind && b.bayCell === 1;
      defBlock(id, name, colorTile(ST), { shape: 'boxes', boxes: shapes[0][0], opaque: false, blocksLight: false, cullSelf: false, solid: true, transparent: true, sound: 'glass',
        item, kitPiece: true, domeAt: true, paintGroup: group, bayKind: kind, bayCell: c, bayDir: d, bayBase: base,
        shapeFn: (get, x, y, z, i, collide) => {
          const nb = (s) => BLOCKS[get(x + lx * s, y, z + lz * s)];
          const m = c === 1 ? (mid(nb(-1)) ? 1 : 0) + (mid(nb(1)) ? 2 : 0) : 0;
          return collide ? cols[m] : shapes[m][BLOCKS[get(x, kind === 'lower' ? y - 1 : y + 1, z)].paintGroup === group ? 1 : 0];
        } });
      PAINTABLE_CACHE[id] = 0;
    }
    // El mirador del menú: de un clic, tres de ancho y dos de alto; el del medio, donde apuntas.
    defBlock(item, name, colorTile(ST), { shape: 'boxes', boxes: rotParts(lowerParts(1, 1), 0), opaque: false, cullSelf: false, sound: 'glass',
      kit: { size: '3 de ancho y 2 de alto, contra una pared (deja el sitio libre): el del medio va donde apuntas',
        cells: (x, y, z, f) => { const [lx, lz] = DIR_XZ[(f + 1) % 4], out = []; for (const [kind, dy] of [['lower', 0], ['upper', 1]]) for (let c = 0; c < 3; c++) out.push([x + lx * (c - 1), y + dy, z + lz * (c - 1), base + ((kind === 'lower' ? 0 : 3) + c) * 4 + f]); return out; } },
      bayItem: true, bayBase: base });
    // Icono: el mirador entero (las tres piezas de abajo, a un tercio de ancho).
    BLOCKS[item].itemBoxes = rotParts([0, 1, 2].flatMap((c) => lowerParts(c, 1).map((b) => [(b[0] + 16 * c) / 3, b[1], b[2] / 3 + 5, (b[3] + 16 * c) / 3, b[4], b[5] / 3 + 5, b[6]])), 2);
    STY12.bays.push(item);
    STY12.bayPieces.push({ name, base, item, lowerParts });
    return item;
  };
  bay('Mirador octogonal', 1);
  bay('Mirador hexagonal', Math.tan(Math.PI / 6));
  for (const t of INVENTORY_TABS) for (const g of t.groups || []) {
    const k = g.items.indexOf(STY12.balconies[STY12.balconies.length - 1]);
    if (k >= 0) { g.items.splice(k + 1, 0, ...STY12.bays); t.items = t.groups.flatMap((x) => x.items); }
  }
}

// ---------- Balcones y miradores: se pintan por partes ----------
// Cada pieza tiene hasta seis partes, según su color: 0, la carpintería (o la madera); 1, lo oscuro (molduras, ménsulas de
// madera, remates); 2, la piedra (o lo claro); 3, el tejado; 4, el cristal; 5, la vidriera de colores. Cada parte guarda
// su pintura en una de las seis casillas de pintura de la celda (las de las caras: en estas piezas, la parte n usa la
// casilla n; mesher.js), así que va en la partida, por la red y al deshacer como cualquier pintura.
// - Con una pintura, se pinta la parte donde se hace clic (agachado, esa parte en todo el balcón o el mirador seguido).
// - El cristal y la vidriera, con un cristal de color en la mano (clic derecho): se tiñen de ese color. Con cristal sin
//   color, transparente y sin color; con el vitral modernista, vuelven a como eran. Para eso, unos tintes (pinturas que no
//   salen en el menú: su casilla es la del cristal de ese color).
const PART_TILE = new Map();
const GLASS_TINTS = new Map();   // bloque de cristal -> tinte
const PART_DEFAULT_TILE = new Map();   // casilla de una parte -> la que se dibuja si no está pintada (mesher.js)
{
  const part = (c, p) => PART_TILE.set(typeof c === 'number' ? c : colorTile(c), p);
  // Cerrado, canario y miradores de madera; miradores blanco y verde; miradores poligonales.
  for (const c of [[110, 70, 40], [96, 64, 40], [236, 234, 228], [52, 92, 70], [44, 74, 60]]) part(c, 0);
  for (const c of [[74, 46, 28], [66, 42, 26], [200, 198, 192], [36, 66, 50], [210, 170, 70], [197, 189, 171]]) part(c, 1);
  for (const c of [[140, 96, 58], [196, 188, 170], [168, 160, 142]]) part(c, 2);
  for (const c of [[78, 142, 120], [60, 116, 98]]) part(c, 3);
  for (const t of NOPAINT_TILES) part(t, BLOCKS.some((d) => d && d.bayItem) && t === [...NOPAINT_TILES].pop() ? 5 : 4);
  // Tintes: uno por cristal de color y uno transparente (el cristal de siempre).
  const glasses = [B.GLASS, ...Array.from({ length: 16 }, (_, i) => COLORED.glass + i)];
  // (El cristal sin color: el transparente de los balcones, el de por defecto.)
  const clear = [...NOPAINT_TILES][0];
  const tint = (g) => { const tile = g === B.GLASS ? clear : BLOCKS[g].tex[0]; const id = cube('Tinte de ' + BLOCKS[g].name.toLowerCase(), tile, { paint: { tile, kind: 'glassTint', tiles: [tile, tile, tile, tile] }, place: () => null, hiddenItem: true, sound: 'glass' }); return id; };
  for (const g of glasses) GLASS_TINTS.set(g, tint(g));
  // La vidriera de colores de los poligonales sale transparente (PART_DEFAULT_TILE: lo que se dibuja sin pintura); con el
  // vitral modernista en la mano, clic en ella, la de colores (su tinte).
  const vit = [...NOPAINT_TILES].pop();
  PART_DEFAULT_TILE.set(vit, clear);
  GLASS_TINTS.set(BLOCKS.findIndex((d) => d && d.name === 'Vitral modernista'), cube('Tinte de vidriera de colores', vit, { paint: { tile: vit, kind: 'glassTint', tiles: [vit, vit, vit, vit] }, place: () => null, hiddenItem: true, sound: 'glass' }));
  for (let i = 0; i < 16; i++) GLASS_TINTS.set(COLORED.pane + i, GLASS_TINTS.get(COLORED.glass + i));
  // Las piezas que se pintan por partes.
  for (const d of BLOCKS) if (d && (d.balconyKind || d.bayKind)) d.partPaint = true;
}

// ---------- Chapados: la piedra y el ladrillo de cada material, como pintura ----------
// Un chapado de cada material de piedra y ladrillo (Construcción → Piedra y roca y Ladrillo): una pintura con la misma
// textura que el bloque, para vestir cualquier cara (de un bloque, de la piedra de un mirador, de una cúpula...) y que
// quede igual que el material de al lado. Se quita con la rasqueta, como las demás pinturas de pared. En Pinturas →
// Chapados, en el mismo orden que los materiales.
{
  const t = INVENTORY_TABS.find((x) => x.name === 'Construcción'), ids = [];
  for (const g of t.groups) if (['Piedra y roca', 'Ladrillo'].includes(g.name)) for (const id of g.items) {
    const d = BLOCKS[id];
    if (d.shape !== 'cube' || !d.opaque || !d.solid || d.paint) continue;
    const tile = d.tex[0], name = 'Chapado de ' + d.name[0].toLowerCase() + d.name.slice(1);
    const pid = cube(name, tile, { paint: { tile, kind: 'wall', tiles: rotTiles(tile) }, cladding: true, place: () => null, sound: 'stone' });
    V11.paints.wall.push(pid);
    ids.push(pid);
  }
  ST12.add('Pinturas', 'Chapados', ids, 'Techos');
  STY12.cladding = ids;
}

// ---------- Barandillas pintables ----------
// Todas las barandillas (rectas, de escalera, modernista, japonesa, de metal, negra) y los barrotes de hierro se pintan
// como las columnas: un clic pinta la pieza entera (sus barrotes miran a todos lados: pintando solo una cara saldrían
// rayas) y, agachado, toda la barandilla seguida (los bloques iguales que se tocan). Igual las chimeneas, sus conductos
// y todos sus remates.
for (const d of BLOCKS) if (d && d.id && (/^Barandilla/.test(d.name || '') || d.paintWhole || d.flue || d.chimney || d.chimneyCap !== undefined || d.id === B.IRON_BARS)) { d.domeAt = true; PAINTABLE_CACHE[d.id] = 0; }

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

// ---------- Miradores poligonales: piezas sueltas ----------
// Cada pieza del mirador (lado izquierdo, centro y lado derecho, vistos desde la calle), suelta y de dos de alto: para
// componer uno más ancho (un lado, tantos centros como se quiera y el otro lado; los centros seguidos se juntan en uno
// recto) o para rehacer un trozo. Con la rueda (clic central) en una pieza puesta, se copia esa pieza. (Ids aquí, al
// final: los de antes no se mueven y las partidas guardadas siguen igual.)
{
  const SIDE = ['lado izquierdo', 'centro', 'lado derecho'];
  for (const { name, base, item, lowerParts } of STY12.bayPieces) {
    const ids = [0, 1, 2].map((c) => {
      const id = newIds(1);
      defBlock(id, name + ': ' + SIDE[c], colorTile([196, 188, 170]), { shape: 'boxes', boxes: rotParts(lowerParts(c, 1), 0), opaque: false, cullSelf: false, sound: 'glass',
        kit: { size: '1 de ancho y 2 de alto, contra una pared (deja el sitio libre)', cells: (x, y, z, f) => [[x, y, z, base + c * 4 + f], [x, y + 1, z, base + (3 + c) * 4 + f]] },
        bayPiece: c, bayBase: base });
      BLOCKS[id].itemBoxes = rotParts(lowerParts(c, 1), 2);
      for (const row of [0, 3]) for (let d = 0; d < 4; d++) if (BLOCKS[base + (row + c) * 4 + d]) BLOCKS[base + (row + c) * 4 + d].item = id;
      return id;
    });
    for (const t of INVENTORY_TABS) for (const g of t.groups || []) {
      const k = g.items.indexOf(item);
      if (k >= 0) { g.items.splice(k + 1, 0, ...ids); t.items = t.groups.flatMap((x) => x.items); }
    }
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
  // Hace que una pieza baje hasta lo que tiene debajo (también las de más abajo en este archivo: los bordillos bajos).
  ST12.settle = (id) => {
    const def = BLOCKS[id], orig = def.shapeFn;
    SETTLE.add(id);
    def.shapeFn = (get, x, y, z, i, collide) => {
      const bs = orig ? orig(get, x, y, z, i, collide) : def.boxes;
      const g = gapBelow(get, x, y, z, bs);
      return g ? lower(bs, g) : bs;
    };
  };
  for (let id = 1; id < BLOCKS.length; id++) {
    const def = BLOCKS[id];
    if (!def || def.id !== id || def.shape !== 'boxes' || !def.boxes || !def.boxes.length) continue;
    if (SKIP.some((k) => def[k]) || WALL_SIDE.has(id) || HANGING.has(id) || /^(Losa|Escaleras|Rampa|Alero)/.test(def.name || '')) continue;
    // Solo lo que se apoya en el suelo: alguna de sus cajas empieza abajo del todo (o es una barandilla recta: una cerrada,
    // sin pilares, no tiene nada abajo del todo, pero se apoya igual).
    if (!def.boxes.some(({ b }) => b[1] < 0.01) && def.railKind !== 'flat') continue;
    ST12.settle(id);
  }
}

buildBlockTables();

// ---------- Motivos grandes de otros tamaños ----------
// Cada motivo grande, también de 1 x 1 a 6 x 6 (su dibujo, ampliado o reducido): Game.paintBigAt, con el mismo motivo en
// la mano, clic en él cambia de tamaño. paint.grids[n]: las casillas del de n x n (el suyo, el de siempre).
for (const d of BLOCKS) {
  if (!d || !d.paint || !d.paint.big || d.paint.grids) continue;
  const P = d.paint, N = P.big, src = P.grid;
  P.grids = { [N]: src };
  for (let n = 1; n <= 6; n++) {
    if (n === N) continue;
    const g = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) g.push(newTile((a, t) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const X = Math.floor(((c * 16 + x + 0.5) * N) / n), Y = Math.floor(((r * 16 + y + 0.5) * N) / n);
        const q = a.getPx(src[(Y >> 4) * N + (X >> 4)], X & 15, Y & 15);
        a.px(t, x, y, [q[0], q[1], q[2]], q[3] === undefined ? 255 : q[3]);
      }
    }));
    P.grids[n] = g;
  }
}

// ---------- Cuadros del museo ----------
// Más cuadros: 16 dibujos de 1 bloque ("Cuadro del museo") y 8 de 2 x 2 ("Cuadro grande del museo"). Como los de la
// galería: se cuelgan en una pared, clic derecho cambia el dibujo (los grandes, enteros). En Adornos → Cuadros.
// (Ids al final del archivo: los de antes no se mueven.)
{
  const lerp = (a, b, t) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * Math.min(1, Math.max(0, t)));
  const sky = (v, top, bottom) => lerp(top, bottom, v);
  const inR = (u, v, x0, y0, x1, y1) => u >= x0 && u < x1 && v >= y0 && v < y1;
  const hash = (x, y, s) => { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); };
  const S = {
    lighthouse: (u, v) => {
      if (inR(u, v, 0.58, 0.18, 0.72, 0.72)) return Math.floor(v * 10) % 2 ? [200, 40, 40] : [240, 238, 230];
      if (inR(u, v, 0.56, 0.12, 0.74, 0.18)) return [250, 230, 120];
      if (inR(u, v, 0.6, 0.06, 0.7, 0.12)) return [60, 60, 70];
      if (v > 0.68 && u > 0.42 && v > 0.68 + (0.9 - u) * 0.05) return lerp([110, 100, 90], [70, 64, 60], v);
      if (v > 0.7) return lerp([50, 110, 170], [30, 70, 120], (v - 0.7) * 3);
      return sky(v, [90, 150, 220], [200, 225, 245]);
    },
    windmills: (u, v) => {
      const mill = (cx) => {
        if (inR(u, v, cx - 0.06, 0.38, cx + 0.06, 0.7)) return [150, 110, 80];
        const dx = u - cx, dy = v - 0.36;
        if (Math.hypot(dx, dy) < 0.26 && (Math.abs(dx - dy) < 0.03 || Math.abs(dx + dy) < 0.03)) return [240, 235, 220];
        return null;
      };
      const m = mill(0.32) || mill(0.78);
      if (m) return m;
      if (v > 0.68) return Math.floor((u + v * 2) * 8) % 2 ? [230, 90, 110] : [250, 210, 60];
      return sky(v, [110, 170, 230], [220, 235, 250]);
    },
    harbor: (u, v) => {
      for (const [x0, c] of [[0.1, [200, 60, 50]], [0.42, [60, 120, 200]], [0.72, [240, 200, 60]]]) {
        if (inR(u, v, x0, 0.58, x0 + 0.2, 0.66) && v < 0.58 + (1 - Math.abs(u - x0 - 0.1) / 0.1) * 0.08) return [90, 60, 40];
        if (Math.abs(u - (x0 + 0.1)) < 0.01 && v > 0.3 && v < 0.58) return [80, 60, 40];
        if (v > 0.32 && v < 0.56 && u > x0 + 0.11 && u < x0 + 0.11 + (v - 0.3) * 0.5) return c;
      }
      if (v > 0.62) return lerp([60, 120, 170], [30, 70, 120], (v - 0.62) * 2.5 + hash(Math.floor(u * 16), Math.floor(v * 16), 3) * 0.2);
      return sky(v, [130, 180, 235], [235, 220, 200]);
    },
    wheatField: (u, v) => {
      for (const [bx, by] of [[0.3, 0.2], [0.5, 0.28], [0.7, 0.16], [0.82, 0.3]]) if (Math.abs(u - bx) < 0.04 && Math.abs(v - by) < 0.012 + Math.abs(u - bx) * 0.3) return [25, 25, 30];
      if (v > 0.45) return lerp([240, 200, 60], [190, 140, 30], (v - 0.45) * 2 + hash(Math.floor(u * 16), Math.floor(v * 16), 5) * 0.3);
      return sky(v, [30, 60, 150], [80, 120, 200]);
    },
    moonLake: (u, v) => {
      if (Math.hypot(u - 0.65, v - 0.22) < 0.09) return [245, 240, 210];
      if (v > 0.6 && Math.abs(u - 0.65) < 0.07 - (v - 0.6) * 0.1 && Math.floor(v * 20) % 2) return [220, 215, 180];
      if (v > 0.55 && v < 0.6) return [20, 30, 25];
      if (v > 0.45 && v < 0.6 && v > 0.45 + Math.abs(Math.sin(u * 9)) * 0.1) return [20, 35, 30];
      if (v > 0.6) return [20, 30, 60];
      if (hash(Math.floor(u * 16), Math.floor(v * 16), 9) > 0.93) return [230, 230, 250];
      return sky(v, [10, 15, 40], [40, 50, 100]);
    },
    snowyVillage: (u, v) => {
      for (const [x0, w, h] of [[0.08, 0.26, 0.2], [0.4, 0.22, 0.26], [0.7, 0.24, 0.18]]) {
        const base = 0.78, top = base - h;
        if (inR(u, v, x0, top, x0 + w, base)) return inR(u, v, x0 + w * 0.4, top + h * 0.35, x0 + w * 0.6, top + h * 0.6) ? [250, 200, 90] : [150, 110, 80];
        if (v < top && v > top - w * 0.45 && Math.abs(u - (x0 + w / 2)) < (v - (top - w * 0.45)) * 1.1) return v < top - w * 0.3 ? [250, 250, 255] : [170, 50, 40];
      }
      if (v > 0.76) return [235, 240, 250];
      if (hash(Math.floor(u * 16), Math.floor(v * 16), 2) > 0.88) return [255, 255, 255];
      return sky(v, [110, 120, 140], [190, 195, 210]);
    },
    autumnForest: (u, v) => {
      for (let i = 0; i < 5; i++) {
        const cx = 0.1 + i * 0.2, cy = 0.35 + (i % 2) * 0.08;
        if (Math.abs(u - cx) < 0.025 && v > cy) return [70, 45, 30];
        if (Math.hypot(u - cx, (v - cy) * 1.2) < 0.13) return [[220, 110, 30], [190, 50, 30], [240, 180, 40]][i % 3];
      }
      if (v > 0.75) return lerp([170, 100, 40], [120, 70, 30], (v - 0.75) * 4);
      return sky(v, [150, 190, 220], [230, 220, 190]);
    },
    desert: (u, v) => {
      if (Math.hypot(u - 0.22, v - 0.22) < 0.08) return [255, 230, 150];
      if (v > 0.65 - (0.3 - Math.abs(u - 0.62)) && v < 0.65 && Math.abs(u - 0.62) < 0.3) return u < 0.62 ? [220, 180, 110] : [180, 140, 80];
      if (v > 0.65 - (0.14 - Math.abs(u - 0.2)) && v < 0.65 && Math.abs(u - 0.2) < 0.14) return u < 0.2 ? [215, 175, 105] : [175, 135, 75];
      if (v > 0.64) return lerp([235, 200, 130], [210, 170, 100], (v - 0.64) * 3);
      return sky(v, [240, 160, 80], [250, 220, 150]);
    },
    cherry: (u, v) => {
      if (Math.abs(u - 0.4 - (0.7 - v) * 0.15) < 0.03 && v > 0.4) return [80, 50, 50];
      if (Math.hypot(u - 0.45, (v - 0.32) * 1.3) < 0.3 && hash(Math.floor(u * 16), Math.floor(v * 16), 4) > 0.15) return hash(Math.floor(u * 32), Math.floor(v * 32), 1) > 0.5 ? [245, 180, 200] : [230, 140, 170];
      if (v > 0.82) return [120, 160, 90];
      return sky(v, [200, 225, 240], [245, 240, 230]);
    },
    geometric: (u, v) => {
      if (Math.abs(u - 0.3) < 0.02 || Math.abs(u - 0.75) < 0.02 || Math.abs(v - 0.4) < 0.02 || (Math.abs(v - 0.72) < 0.02 && u > 0.3)) return [20, 20, 20];
      if (u < 0.3 && v < 0.4) return [210, 40, 40];
      if (u > 0.75 && v > 0.72) return [40, 70, 180];
      if (u > 0.3 && u < 0.75 && v > 0.72) return [240, 200, 40];
      return [240, 238, 228];
    },
    fruitBowl: (u, v) => {
      if (v > 0.7) return lerp([110, 70, 40], [80, 50, 30], (v - 0.7) * 3);
      if (v > 0.5 && v < 0.7 && Math.abs(u - 0.5) < 0.3 - (v - 0.5) * 0.8) return [200, 200, 210];
      for (const [x, y, r, c] of [[0.35, 0.47, 0.08, [200, 40, 40]], [0.52, 0.44, 0.09, [240, 160, 40]], [0.67, 0.48, 0.07, [120, 170, 50]], [0.46, 0.36, 0.06, [120, 40, 120]]]) if (Math.hypot(u - x, v - y) < r) return c;
      return lerp([60, 70, 80], [30, 35, 40], v);
    },
    ladyHat: (u, v) => {
      if (Math.abs(v - 0.28) < 0.04 && Math.abs(u - 0.5) < 0.32) return [40, 40, 60];
      if (v < 0.28 && v > 0.12 && Math.abs(u - 0.5) < 0.15) return [40, 40, 60];
      if (Math.abs(v - 0.22) < 0.02 && Math.abs(u - 0.5) < 0.15) return [200, 50, 60];
      if ((u - 0.5) ** 2 / 0.02 + (v - 0.42) ** 2 / 0.03 < 1) {
        if (Math.abs(v - 0.41) < 0.015 && (Math.abs(u - 0.44) < 0.02 || Math.abs(u - 0.56) < 0.02)) return [50, 40, 40];
        return [235, 200, 175];
      }
      if (v > 0.58 && Math.abs(u - 0.5) < 0.1 + (v - 0.58) * 0.9) return [90, 120, 170];
      return lerp([180, 160, 120], [120, 100, 70], v);
    },
    canal: (u, v) => {
      const side = u < 0.3 ? u : u > 0.7 ? 1 - u : -1;
      if (side >= 0 && v < 0.75) {
        if (v < 0.2 + side * 0.3) return sky(v, [120, 170, 230], [210, 225, 245]);
        if (Math.floor(u * 20) % 3 === 1 && Math.floor(v * 16) % 3 === 1) return [60, 50, 50];
        return u < 0.3 ? [210, 150, 110] : [230, 200, 140];
      }
      if (v > 0.55) return lerp([60, 120, 120], [30, 80, 90], (v - 0.55) * 2 + hash(Math.floor(u * 16), Math.floor(v * 16), 8) * 0.2);
      return sky(v, [120, 170, 230], [210, 225, 245]);
    },
    bridge: (u, v) => {
      const arch = Math.hypot((u - 0.5) * 1.1, v - 0.75) < 0.26;
      if (v > 0.38 && v < 0.75 && !arch && u > 0.1 && u < 0.9) return lerp([170, 160, 140], [130, 120, 105], hash(Math.floor(u * 16), Math.floor(v * 16), 6) * 0.5);
      if (v > 0.34 && v < 0.38 && u > 0.08 && u < 0.92) return [110, 100, 90];
      if (v > 0.72) return lerp([70, 130, 160], [40, 90, 120], (v - 0.72) * 3);
      if (v > 0.55) return [90, 140, 70];
      return sky(v, [120, 175, 230], [220, 230, 240]);
    },
    circles: (u, v) => {
      const r = Math.hypot(u - 0.5, v - 0.5), k = Math.floor(r * 12);
      return [[230, 70, 50], [250, 200, 60], [40, 120, 180], [240, 235, 225], [30, 30, 40], [120, 180, 90]][k % 6];
    },
    volcano: (u, v) => {
      const h = 0.3 + Math.abs(u - 0.5) * 1.2;
      if (v > h && v > 0.32) return Math.abs(u - 0.5) < 0.06 + (v - 0.32) * 0.05 && hash(Math.floor(u * 16), Math.floor(v * 16), 2) > 0.3 ? [250, 120, 30] : lerp([80, 60, 55], [40, 30, 30], v);
      if (v < 0.32 && Math.abs(u - 0.5 - Math.sin(v * 20) * 0.03) < 0.08 + (0.32 - v) * 0.5) return v > 0.25 ? [250, 160, 40] : [90, 85, 90];
      return sky(v, [60, 40, 60], [220, 110, 60]);
    },
  };
  const frame = [92, 60, 32];
  const scene = (a, t, fn, ox, oy, size) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const X = ox + x, Y = oy + y, edge = X === 0 || Y === 0 || X === size - 1 || Y === size - 1;
      a.px(t, x, y, edge ? a.sh(frame, 0.9 + hash(X, Y, 1) * 0.2) : fn((X + 0.5) / size, (Y + 0.5) / size).map((q) => Math.round(q)));
    }
  };
  const small = Object.keys(S);
  const smallTiles = small.map((k) => newTile((a, t) => scene(a, t, S[k], 0, 0, 16)));
  const SB = newIds(small.length * 4);
  small.forEach((k, art) => {
    for (let d = 0; d < 4; d++) {
      defBlock(SB + art * 4 + d, 'Cuadro del museo', smallTiles[art], {
        shape: 'boxes', boxes: [{ b: edgeBox(d, 1 / 16), skip: -1 }], solid: false, opaque: false, blocksLight: false, cullSelf: false,
        item: SB, interact: 'painting2', painting2: { base: SB, art, dir: d, arts: small.length }, flatIcon: true, sound: 'wood',
        place: (c) => (c.n[1] === 0 ? SB + ((Math.random() * small.length) | 0) * 4 + dirIndex(-c.n[0], -c.n[2]) : null),
        canStay: (get, x, y, z) => { const [dx, dz] = DIR_XZ[d]; return BLOCKS[get(x + dx, y, z + dz)].solid; },
        rotate: (i) => SB + Math.floor((i - SB) / 4) * 4 + ((i - SB) % 4 + 1) % 4,
      });
    }
  });
  const big = ['lighthouse', 'windmills', 'harbor', 'wheatField', 'moonLake', 'canal', 'bridge', 'volcano'];
  const BB = newIds(big.length * 16);
  big.forEach((k, art) => {
    const tiles = [0, 1, 2, 3].map((piece) => newTile((a, t) => scene(a, t, S[k], (piece & 1) * 16, piece < 2 ? 16 : 0, 32)));
    for (let piece = 0; piece < 4; piece++) for (let d = 0; d < 4; d++) {
      // (La caja lleva su trozo: el icono del menú, abajo, no se ve colgado.)
      defBlock(BB + art * 16 + piece * 4 + d, 'Cuadro grande del museo', tiles[piece], {
        shape: 'boxes', boxes: [{ b: edgeBox(d, 1 / 16), skip: -1, t: tiles[piece] }], solid: false, opaque: false, blocksLight: false, cullSelf: false,
        item: BB, interact: 'bigPainting', bigPainting: { art, piece, dir: d, base: BB, arts: big.length }, flatIcon: true, sound: 'wood',
        canStay: (get, x, y, z) => {
          const [dx, dz] = DIR_XZ[d];
          if (!BLOCKS[get(x + dx, y, z + dz)].solid) return false;
          const [rx, rz] = DIR_XZ[(d + 1) % 4], col = piece & 1, row = piece >> 1;
          for (let p = 0; p < 4; p++) {
            if (p === piece) continue;
            const ox = (p & 1) - col, oy = (p >> 1) - row;
            if (get(x + rx * ox, y + oy, z + rz * ox) !== BB + art * 16 + p * 4 + d) return false;
          }
          return true;
        },
        rotate: (i) => { const s2 = i - BB; return BB + (s2 & ~3) + ((s2 & 3) + 1) % 4; },
      });
    }
  });
  // En el menú, el grande se ve entero en pequeño.
  BLOCKS[BB].tex = BLOCKS[BB].tex.map(() => newTile((a, t) => scene(a, t, S.lighthouse, 0, 0, 16)));
  ST12.add('Adornos', 'Cuadros', [SB, BB]);
  STY12.museum = { small: SB, big: BB };
}

// (El cuadro grande de la galería: su primera pieza lleva el icono del menú en tex; colgada, su trozo de verdad, el de las
// otras paredes.)
if (BLOCKS[ART7.big] && BLOCKS[ART7.big].boxes) BLOCKS[ART7.big].boxes = BLOCKS[ART7.big].boxes.map((b) => Object.assign({}, b, { t: BLOCKS[ART7.big + 1].tex[0] }));

// ---------- Explosivos ----------
// Más explosivos que la TNT (Game.armExplosive / blastAt, game.js). def.explosive: { kind, r (radio), fuse (mecha, s) }.
// Clic derecho: se enciende (chispas y siseo) y estalla al acabar la mecha; el fuego, otra explosión o el detonador también
// los encienden. Clases: 'blast' (esfera), 'fire' (pequeña y prende fuego alrededor), 'drill' (un pozo hacia abajo),
// 'show' (petardo: luz y ruido, sin romper nada) y 'mine' (mina: estalla al pisarla). La carga de demolición, regulable:
// con otra en la mano, clic en ella cambia el radio (se guarda en world.shape: shapeCellOk). El detonador enciende todas las
// cargas de alrededor, de cerca a lejos. Respetan las opciones (La TNT explota) y los permisos del anfitrión.
// (Ids al final del archivo: los de antes no se mueven.)
const BOOM12 = { radii: [2, 3, 4, 5, 6, 8, 10, 12, 16] };
{
  const P = (fn) => newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, fn(a, x, y)); });
  const bx = (q, t) => Object.assign(box(q), { t });
  const noise = (x, y, s) => { const n = Math.sin(x * 12.9898 + y * 78.233 + s * 37.719) * 43758.5453; return n - Math.floor(n); };
  const v = (c, x, y, s, k = 0.08) => c.map((q) => Math.max(0, Math.min(255, Math.round(q * (1 - k + noise(x, y, s) * k * 2)))));
  // Casillas.
  const tWood = P((a, x, y) => v(y % 4 === 0 ? [96, 62, 34] : [134, 90, 52], x, y, 1));
  const tHoop = P((a, x, y) => v([60, 60, 64], x, y, 2));
  const tBarrelTop = P((a, x, y) => (Math.hypot(x - 7.5, y - 7.5) < 3 ? [30, 28, 26] : v(x % 4 === 0 ? [96, 62, 34] : [140, 96, 56], x, y, 3)));
  const tPowder = P((a, x, y) => (y >= 6 && y <= 9 ? v([28, 26, 24], x, y, 4) : v([134, 90, 52], x, y, 5)));
  const tDyn = P((a, x, y) => (y >= 10 && y <= 11 ? [30, 30, 30] : v([196, 40, 34], x, y, 6, 0.06)));
  const tDynTop = P((a, x, y) => v([230, 200, 150], x, y, 7));
  const tFuse = P((a, x, y) => v([90, 80, 60], x, y, 8));
  const tBomb = P((a, x, y) => (Math.hypot(x - 5, y - 5) < 2.2 ? [92, 92, 100] : v([34, 34, 40], x, y, 9, 0.05)));
  const tBrass = P((a, x, y) => v([190, 150, 70], x, y, 10));
  const tMine = P((a, x, y) => v([70, 86, 52], x, y, 11));
  const tMineTop = P((a, x, y) => (Math.hypot(x - 7.5, y - 7.5) < 2.5 ? [200, 40, 30] : (x + y) % 5 === 0 ? [54, 66, 40] : v([74, 90, 56], x, y, 12)));
  const tGlass = P((a, x, y) => (y < 5 ? v([150, 110, 60], x, y, 13) : v([220, 120, 40], x, y, 14, 0.12)));
  const tRag = P((a, x, y) => v([220, 210, 180], x, y, 15, 0.12));
  const tDrill = P((a, x, y) => (Math.floor((x + y) / 3) % 2 ? [230, 190, 30] : [30, 30, 30]));
  const tSteel = P((a, x, y) => v([120, 124, 130], x, y, 16));
  const tDemo = P((a, x, y) => {
    if (x >= 3 && x <= 12 && y >= 4 && y <= 8) return x >= 4 && x <= 11 && y >= 5 && y <= 7 ? ((x + (y === 6 ? 1 : 0)) % 3 ? [230, 40, 30] : [60, 10, 10]) : [20, 20, 22];
    if (y >= 11 && y <= 12) return x % 4 < 2 ? [200, 40, 30] : [40, 90, 200];
    return v([78, 84, 70], x, y, 17);
  });
  const tPetardo = P((a, x, y) => (y % 5 === 0 ? [240, 220, 60] : v([210, 30, 60], x, y, 18)));
  const tDet = P((a, x, y) => (y < 3 ? [40, 40, 44] : v([150, 40, 30], x, y, 19)));
  const tDetTop = P((a, x, y) => v([40, 40, 44], x, y, 20));
  const base = { opaque: false, blocksLight: false, cullSelf: false, flammable: true, interact: 'explosive' };
  const make = (name, tile, boxes, explosive, extra = {}) => {
    const id = cube(name, tile, Object.assign({ shape: 'boxes', boxes, sound: 'wood' }, base, { explosive }, extra));
    return id;
  };
  const ids = [];
  // Barril de pólvora: estalla deprisa y bastante fuerte, y deja fuego.
  ids.push(BOOM12.barrel = make('Barril de pólvora', tPowder, [bx([2, 0, 2, 14, 16, 14], tPowder), bx([1.5, 2, 1.5, 14.5, 3, 14.5], tHoop), bx([1.5, 13, 1.5, 14.5, 14, 14.5], tHoop), bx([2.5, 15.9, 2.5, 13.5, 16.05, 13.5], tBarrelTop)],
    { kind: 'blast', r: 3.5, fuse: 2, fire: 0.25 }, { solid: true }));
  // Cartuchos de dinamita: seis atados con una mecha larga.
  {
    const st = [];
    for (const [x, z] of [[4, 5], [7, 5], [10, 5], [4, 8], [7, 8], [10, 8]]) st.push(bx([x, 0, z, x + 2.6, 12, z + 2.6], tDyn), bx([x + 0.3, 12, z + 0.3, x + 2.3, 12.4, z + 2.3], tDynTop));
    st.push(bx([3.8, 4, 4.8, 12.8, 5, 10.8], tHoop), bx([7.6, 12.4, 7.6, 8.4, 15, 8.4], tFuse));
    ids.push(BOOM12.dynamite = make('Cartuchos de dinamita', tDyn, st, { kind: 'blast', r: 5, fuse: 4 }, { canStay: solidBelow }));
  }
  // Bomba de mecha: la de los dibujos, redonda y negra.
  ids.push(BOOM12.bomb = make('Bomba de mecha', tBomb, [bx([4, 1, 4, 12, 9, 12], tBomb), bx([3, 2, 5, 13, 8, 11], tBomb), bx([5, 2, 3, 11, 8, 13], tBomb), bx([5, 0, 5, 11, 10, 11], tBomb),
    bx([6.5, 10, 6.5, 9.5, 11.5, 9.5], tBrass), bx([7.5, 11.5, 7.5, 8.5, 14, 8.5], tFuse)], { kind: 'blast', r: 4, fuse: 3 }, { canStay: solidBelow }));
  // Bomba incendiaria: un frasco con un trapo; poca explosión y mucho fuego.
  ids.push(BOOM12.fire = make('Bomba incendiaria', tGlass, [bx([5, 0, 5, 11, 9, 11], tGlass), bx([6.5, 9, 6.5, 9.5, 12, 9.5], tGlass), bx([6, 12, 6, 10, 15, 10], tRag)],
    { kind: 'fire', r: 2, fuse: 2.5, fire: 5 }, { canStay: solidBelow, sound: 'glass' }));
  // Mina: una placa a ras de suelo; estalla al pisarla (o con clic derecho, el detonador o el fuego).
  ids.push(BOOM12.mine = make('Mina', tMineTop, [bx([3, 0, 3, 13, 1.5, 13], tMine), bx([3.5, 1.5, 3.5, 12.5, 2, 12.5], tMineTop), bx([6.5, 2, 6.5, 9.5, 2.5, 9.5], tMineTop)],
    { kind: 'blast', r: 3, fuse: 0.35, mine: true }, { solid: false, canStay: solidBelow, flammable: false, sound: 'metal' }));
  // Carga perforadora: abre un pozo hacia abajo (hasta 14 bloques).
  ids.push(BOOM12.drill = make('Carga perforadora', tDrill, [bx([4, 0, 4, 12, 12, 12], tDrill), bx([5, 12, 5, 11, 14, 11], tSteel), bx([7.5, 14, 7.5, 8.5, 16, 8.5], tFuse)],
    { kind: 'drill', r: 1.6, depth: 14, fuse: 3 }, { canStay: solidBelow, sound: 'metal', flammable: false }));
  // Carga de demolición regulable: con otra en la mano, clic en ella cambia el radio (BOOM12.radii).
  ids.push(BOOM12.demo = make('Carga de demolición regulable', tDemo, [bx([2, 0, 2, 14, 10, 14], tDemo), bx([3, 10, 3, 13, 11, 13], tSteel), bx([6, 11, 6, 10, 12, 10], tSteel)],
    { kind: 'blast', r: 4, fuse: 5, radii: BOOM12.radii }, { canStay: solidBelow, sound: 'metal', flammable: false }));
  // Petardo de fiesta: fogonazo de colores y ruido; no rompe nada.
  ids.push(BOOM12.show = make('Petardo de fiesta', tPetardo, [bx([6, 0, 6, 10, 9, 10], tPetardo), bx([7.5, 9, 7.5, 8.5, 12, 8.5], tFuse)], { kind: 'show', r: 0, fuse: 2 }, { canStay: solidBelow, sound: 'cloth' }));
  // Detonador: clic derecho enciende todas las cargas de alrededor (24 bloques), de cerca a lejos.
  ids.push(BOOM12.detonator = cube('Detonador', tDet, { shape: 'boxes', boxes: [bx([3, 0, 4, 13, 7, 12], tDet), bx([7.5, 7, 7.5, 8.5, 12, 8.5], tSteel), bx([4.5, 12, 7, 11.5, 13.5, 9], tDetTop)],
    opaque: false, blocksLight: false, cullSelf: false, interact: 'detonator', canStay: solidBelow, sound: 'metal' }));
  BOOM12.ids = ids;
  ST12.add('Armas', 'Explosivos', [B.TNT, ...ids]);
}

// ---------- Súper TNT ----------
// Una TNT enorme y calibrable: con otra en la mano, clic en ella cambia el radio (de 8 a 64 bloques; se ve un momento hasta
// dónde llega). Mecha de 8 segundos con cuenta atrás, y la explosión hace temblar la vista. (Game.blastAt, como los demás
// explosivos de BOOM12.) Ids al final del archivo.
{
  const P = (fn) => newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, fn(x, y)); });
  const n = (x, y) => { const q = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return q - Math.floor(q); };
  // Lados: rojo oscuro con una franja negra y amarilla y una calavera blanca en medio; arriba, la mecha en una placa.
  const side = P((x, y) => {
    if (y >= 6 && y <= 9) return (x + y) % 4 < 2 ? [240, 200, 30] : [25, 25, 25];
    const skull = (x >= 6 && x <= 9 && y >= 1 && y <= 4) || (x >= 7 && x <= 8 && y === 5);
    if (skull) return (y === 2 && (x === 6 || x === 9)) || (y === 2 && false) ? [240, 240, 235] : (y === 2 && (x === 7 || x === 8)) ? [20, 20, 20] : [240, 240, 235];
    if (y >= 11 && y <= 13 && x >= 3 && x <= 12) return [240, 240, 235];
    return [150 + Math.round(n(x, y) * 30), 24, 24];
  });
  const top = P((x, y) => (Math.hypot(x - 7.5, y - 7.5) < 2 ? [60, 50, 40] : (x === 0 || y === 0 || x === 15 || y === 15) ? [40, 40, 40] : [170 + Math.round(n(x, y) * 20), 30, 30]));
  BOOM12.superTnt = cube('Súper TNT', { top, bottom: top, side }, { sound: 'cloth', flammable: true, interact: 'explosive',
    explosive: { kind: 'blast', r: 16, fuse: 8, radii: [8, 12, 16, 24, 32, 48, 64], super: true } });
  BOOM12.ids.push(BOOM12.superTnt);
  ST12.add('Armas', 'Explosivos', [BOOM12.superTnt]);
}

// ---------- Fuegos artificiales y carga de corte ----------
// Fuegos artificiales (Game.launchFirework): clic derecho (o el detonador) y el cohete sube con su estela y estalla en el
// cielo. def.firework: { burst: la forma ('mix' una cualquiera, 'sphere', 'willow' palmera dorada, 'ring' anillo, 'crackle'
// crepitante), shots: cuántos (la batería, 12 seguidos) }. Se gasta al lanzarlo.
// Carga de corte (demolición): se pega a un lado de un pilar o un muro y, al estallar, corta solo una rebanada de dos de
// alto (lo de encima, sin apoyo, se cae si están los derrumbes). Con otra en la mano, clic en ella: el grueso que corta
// (1 a 4: radio de la rebanada, explosive.radii). Ids al final del archivo.
{
  const P = (fn) => newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, fn(x, y)); });
  const bx = (q, t) => Object.assign(box(q), { t });
  const paper = (c1, c2) => P((x, y) => (Math.floor((x + y) / 3) % 2 ? c1 : c2));
  const tStick = P((x, y) => [150, 110, 60]), tCone = P((x, y) => [230, 230, 225]), tFuse = P(() => [90, 80, 60]);
  const rocket = (name, burst, c1, c2) => {
    const t = paper(c1, c2);
    return cube(name, t, { shape: 'boxes', boxes: [bx([7.5, 0, 7.5, 8.5, 6, 8.5], tStick), bx([6, 6, 6, 10, 13, 10], t), bx([6.5, 13, 6.5, 9.5, 14.5, 9.5], tCone), bx([7.2, 14.5, 7.2, 8.8, 15.5, 8.8], tCone), bx([7.6, 3, 7.6, 8.4, 6, 8.4], tFuse)],
      opaque: false, blocksLight: false, cullSelf: false, canStay: solidBelow, sound: 'cloth', interact: 'firework', firework: { burst, shots: 1 } });
  };
  const fw = [
    rocket('Cohete de fuegos artificiales', 'mix', [210, 40, 40], [240, 210, 60]),
    rocket('Cohete de palmera dorada', 'willow', [200, 150, 40], [250, 220, 120]),
    rocket('Cohete de anillo', 'ring', [50, 90, 200], [230, 230, 235]),
    rocket('Cohete crepitante', 'crackle', [40, 40, 44], [230, 230, 235]),
  ];
  {
    // Batería: una caja con doce tubos; lanza doce seguidos, de formas y colores variados.
    const tBox = P((x, y) => (y < 2 || y > 13 ? [120, 30, 30] : (x + y) % 6 < 3 ? [200, 50, 50] : [240, 200, 60])), tTube = P(() => [40, 40, 44]);
    const tubes = [];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) tubes.push(bx([2.5 + i * 3, 9, 3.5 + j * 3.2, 4.5 + i * 3, 9.6, 5.5 + j * 3.2], tTube));
    fw.push(cube('Batería de fuegos artificiales', tBox, { shape: 'boxes', boxes: [bx([1.5, 0, 2.5, 14.5, 9, 13.5], tBox), ...tubes], opaque: false, blocksLight: false, cullSelf: false,
      // (Con otra en la mano, clic en ella: cuántos tiros, counts; se guarda en world.shape.)
      canStay: solidBelow, sound: 'cloth', interact: 'firework', firework: { burst: 'mix', shots: 12, counts: [12, 24, 48, 96] } }));
  }
  BOOM12.fireworks = fw;
  ST12.add('Armas', 'Explosivos', fw);
  // Carga de corte: una placa con un cordón detonante y una luz roja, pegada a la pared (cuatro ids, una por lado).
  const tPlate = P((x, y) => (y === 3 || y === 12 ? [230, 200, 40] : x >= 6 && x <= 9 && y >= 6 && y <= 9 ? [210, 40, 30] : [70, 74, 66]));
  const base = newIds(4);
  for (let d = 0; d < 4; d++) {
    const e = edgeBox(d, 3 / 16, 0.2, 0.8);
    defBlock(base + d, 'Carga de corte', tPlate, { shape: 'boxes', boxes: [{ b: e, skip: -1, t: tPlate }], opaque: false, blocksLight: false, cullSelf: false, solid: false, sound: 'metal',
      item: base, interact: 'explosive', explosive: { kind: 'cut', r: 2, fuse: 3, radii: [1, 2, 3, 4], dir: d },
      place: (c) => (c.n[1] === 0 ? base + dirIndex(-c.n[0], -c.n[2]) : null),
      canStay: (get, x, y, z) => { const [dx, dz] = DIR_XZ[d]; return BLOCKS[get(x + dx, y, z + dz)].solid; },
      rotate: (i) => base + ((i - base + 1) % 4) });
  }
  BOOM12.cut = base;
  BOOM12.ids.push(base);
  ST12.add('Armas', 'Explosivos', [base]);
}

// Chimeneas, conductos y remates: frenan la luz del todo, como la piedra (lightStop; no como las escaleras, LIGHT_HALF, que
// se quedan con la luz de sus vecinas: aquí, la de encima de la hoguera, que luego se veía en las caras de alrededor). Si
// no, la de la hoguera subía por dentro del tiro y salía por los lados, y el muro de alrededor se veía iluminado sin luz a
// la vista. Por fuera, cada cara con la luz del lado hacia el que mira. (Las tablas, en buildBlockTables: blocks-user.js
// la vuelve a llamar al final.)
for (const d of BLOCKS) if (d && d.chimney && !d.light) d.lightStop = true;
buildBlockTables();

// ---------- Esculturas ----------
// Esculturas de interior, de calle y de jardín. Cada una se describe con formas (cajas, elipsoides, cilindros, «palos»
// entre dos puntos, piezas de torno y aros) en dieciseisavos sobre todo lo que ocupa (W x H x D bloques), se rellena en
// una rejilla y se trocea en bloques: una pieza por bloque y por cada uno de los cuatro lados hacia los que mira.
// Al ponerla mira hacia quien la pone; con otra igual en la mano, clic en ella la gira un cuarto de vuelta. Al romper una
// pieza se quita entera (Game.breakBlock). Se pinta por partes. En el menú: Adornos › Esculturas. (Ids al final del archivo.)
const SCULPT12 = { items: [] };
{
  const named = (n) => { const i = BLOCKS.findIndex((d) => d && d.name === n); if (i < 0) throw new Error('no existe: ' + n); return BLOCKS[i].tex[2]; };
  const hash = (x, y, s) => { const q = Math.sin(x * 12.9898 + y * 78.233 + s * 37.719) * 43758.5453; return q - Math.floor(q); };
  const P = (fn) => newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, fn(x, y)); });
  const T = {
    marble: named('Mármol blanco'), stone: named('Piedra de catedral'), granite: named('Granito pulido'),
    bronze: P((x, y) => { const p = hash(x, y, 3); return p > 0.9 ? [70, 120, 100] : [Math.round(138 + p * 30), Math.round(96 + p * 20), Math.round(48 + p * 12)]; }),
    darkBronze: P((x, y) => { const p = hash(x, y, 4); return p > 0.93 ? [60, 100, 84] : [Math.round(96 + p * 22), Math.round(68 + p * 14), Math.round(38 + p * 10)]; }),
    gold: colorTile([214, 172, 64]), red: colorTile([196, 40, 36]), blue: colorTile([52, 78, 170]), white: colorTile([236, 234, 226]),
    skin: colorTile([232, 186, 150]), brown: colorTile([104, 68, 40]), black: colorTile([30, 30, 34]), boots: colorTile([88, 58, 34]), band: colorTile([50, 76, 168]),
    china: P((x, y) => ((y + 1) % 8 < 2 ? [40, 66, 160] : (x + y) % 7 === 0 ? [60, 90, 180] : [240, 240, 236])), terracotta: colorTile([186, 96, 60]),
    leaves: BLOCKS[B.LEAVES].tex[0],
  };
  // Pintar por partes (como los miradores: PART_TILE, Game.paintByParts): cada material, su parte (0 a 3: la 4 y la 5 son
  // el cristal y la vidriera). En una misma figura, cada material en una distinta.
  for (const [p, ts] of [[0, [T.marble, T.china, T.darkBronze, T.leaves, T.blue, T.boots]], [1, [T.stone, T.granite, T.terracotta, T.red, T.band]], [2, [T.bronze, T.white]], [3, [T.gold, T.skin, T.brown]]])
    for (const t of ts) PART_TILE.set(t, p);
  // La rejilla de una figura de W x H x D bloques: m (1, 2...) en cada dieciseisavo; primitivas para rellenarla.
  const figure = (W, H, D, build) => {
    const X = W * 16, Y = H * 16, Z = D * 16, g = new Uint8Array(X * Y * Z);
    const set = (x, y, z, m) => { if (x >= 0 && y >= 0 && z >= 0 && x < X && y < Y && z < Z) g[(y * Z + z) * X + x] = m; };
    const each = (x0, y0, z0, x1, y1, z1, f, m) => {
      for (let y = Math.max(0, Math.floor(y0)); y < Math.min(Y, Math.ceil(y1)); y++) for (let z = Math.max(0, Math.floor(z0)); z < Math.min(Z, Math.ceil(z1)); z++)
        for (let x = Math.max(0, Math.floor(x0)); x < Math.min(X, Math.ceil(x1)); x++) if (f(x + 0.5, y + 0.5, z + 0.5)) set(x, y, z, m);
    };
    const F = {
      box: (x0, y0, z0, x1, y1, z1, m) => each(x0, y0, z0, x1, y1, z1, () => true, m),
      ell: (cx, cy, cz, rx, ry, rz, m) => each(cx - rx, cy - ry, cz - rz, cx + rx, cy + ry, cz + rz, (x, y, z) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 <= 1, m),
      cyl: (cx, cz, y0, y1, r, m) => each(cx - r, y0, cz - r, cx + r, y1, cz + r, (x, y, z) => (x - cx) ** 2 + (z - cz) ** 2 <= r * r, m),
      // Palo redondeado del punto a al b, de radio r.
      seg: (ax, ay, az, bx, by, bz, r, m) => {
        const dx = bx - ax, dy = by - ay, dz = bz - az, L2 = dx * dx + dy * dy + dz * dz || 1;
        each(Math.min(ax, bx) - r, Math.min(ay, by) - r, Math.min(az, bz) - r, Math.max(ax, bx) + r, Math.max(ay, by) + r, Math.max(az, bz) + r, (x, y, z) => {
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / L2));
          return (x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2 + (z - az - dz * t) ** 2 <= r * r;
        }, m);
      },
      // Pieza de torno: radio rf(y) alrededor del eje vertical (cx, cz); m puede ser una función de la altura.
      lathe: (cx, cz, y0, y1, rf, m) => { for (let y = Math.floor(y0); y < Math.ceil(y1); y++) { const r = rf(y + 0.5); if (r > 0) each(cx - r, y, cz - r, cx + r, y + 1, cz + r, (x, _, z) => (x - cx) ** 2 + (z - cz) ** 2 <= r * r, typeof m === 'function' ? m(y + 0.5) : m); } },
      // Aro de radio R y grueso r, en el plano perpendicular a axis ('y': tumbado; 'x' o 'z': de pie).
      ring: (cx, cy, cz, R, r, axis, m) => each(cx - R - r, cy - R - r, cz - R - r, cx + R + r, cy + R + r, cz + R + r, (x, y, z) => {
        const p = [x - cx, y - cy, z - cz], a = axis === 'x' ? [p[1], p[2], p[0]] : axis === 'y' ? [p[0], p[2], p[1]] : [p[0], p[1], p[2]];
        return (Math.hypot(a[0], a[1]) - R) ** 2 + a[2] ** 2 <= r * r;
      }, m),
    };
    build(F);
    return { W, H, D, X, Y, Z, g };
  };
  // La figura girada r cuartos de vuelta (de mirar hacia z- a mirar hacia el lado r de DIR_XZ).
  const turn = (f, r) => {
    let { W, D, X, Z, g } = f;
    for (let k = 0; k < r; k++) {
      const g2 = new Uint8Array(g.length), X2 = Z, Z2 = X;
      for (let y = 0; y < f.Y; y++) for (let z = 0; z < Z; z++) for (let x = 0; x < X; x++) { const m = g[(y * Z + z) * X + x]; if (m) g2[(y * Z2 + x) * X2 + (Z - 1 - z)] = m; }
      g = g2; [W, D, X, Z] = [D, W, X2, Z2];
    }
    return { W, H: f.H, D, X, Y: f.Y, Z, g };
  };
  // Cajas (en dieciseisavos, desde el rincón de la celda cx, cy, cz) de lo que cae en esa celda: los huecos iguales seguidos,
  // juntos (como FLUE12.boxes). tiles[m - 1]: la casilla de cada material.
  const cellBoxes = (f, cx, cy, cz, tiles, scale = 1, all = false) => {
    const x0 = all ? 0 : cx * 16, y0 = all ? 0 : cy * 16, z0 = all ? 0 : cz * 16, nx = all ? f.X : 16, ny = all ? f.Y : 16, nz = all ? f.Z : 16;
    const at = (x, y, z) => f.g[((y0 + y) * f.Z + (z0 + z)) * f.X + (x0 + x)], done = new Uint8Array(nx * ny * nz), di = (x, y, z) => (y * nz + z) * nx + x, out = [];
    for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
      const m = at(x, y, z);
      if (!m || done[di(x, y, z)]) continue;
      const ok = (a, b, c) => at(a, b, c) === m && !done[di(a, b, c)];
      let x1 = x; while (x1 + 1 < nx && ok(x1 + 1, y, z)) x1++;
      const row = (b, c) => { for (let a = x; a <= x1; a++) if (!ok(a, b, c)) return false; return true; };
      let z1 = z; while (z1 + 1 < nz && row(y, z1 + 1)) z1++;
      const slab = (b) => { for (let c = z; c <= z1; c++) if (!row(b, c)) return false; return true; };
      let y1 = y; while (y1 + 1 < ny && slab(y1 + 1)) y1++;
      for (let b = y; b <= y1; b++) for (let c = z; c <= z1; c++) for (let a = x; a <= x1; a++) done[di(a, b, c)] = 1;
      out.push(Object.assign(box([x * scale, y * scale, z * scale, (x1 + 1) * scale, (y1 + 1) * scale, (z1 + 1) * scale]), { t: tiles[m - 1] }));
    }
    return out;
  };
  // Una escultura: sus piezas (todas las celdas con algo, en los cuatro giros) y lo del menú (la figura entera en pequeño).
  const sculpture = (name, W, H, D, tiles, build, sound = 'stone', names = []) => {
    const parts = {};
    tiles.forEach((t, i) => { const p = PART_TILE.get(t); if (parts[p] === undefined) parts[p] = names[i] || 'esta parte'; });
    const base = figure(W, H, D, build), item = newIds(1), group = 'escultura:' + name, rots = [];
    for (let r = 0; r < 4; r++) {
      const f = turn(base, r), cells = [];
      for (let cy = 0; cy < H; cy++) for (let cz = 0; cz < f.D; cz++) for (let cx = 0; cx < f.W; cx++) {
        const boxes = cellBoxes(f, cx, cy, cz, tiles);
        if (!boxes.length) continue;
        const id = newIds(1);
        defBlock(id, name, tiles[0], { shape: 'boxes', boxes, opaque: false, cullSelf: false, solid: true, sound, item, domeAt: true, paintGroup: group,
          partPaint: true, sculptParts: parts, sculpt: { item, r, cx, cy, cz } });
        cells.push([cx, cy, cz, id]);
      }
      rots.push({ W: f.W, D: f.D, cells });
    }
    // En el menú y en la mano: mirando hacia delante (el giro 2), entera y reducida a un bloque.
    const s = 1 / Math.max(W, H, D), front = turn(base, 2);
    const icon = cellBoxes(front, 0, 0, 0, tiles, s, true).map((b) => { b.b = b.b.map((v, i) => (i % 3 === 0 ? v + (1 - front.W * s) / 2 : i % 3 === 2 ? v + (1 - front.D * s) / 2 : v)); return b; });
    defBlock(item, name, tiles[0], { shape: 'boxes', boxes: icon, itemBoxes: icon, opaque: false, cullSelf: false, solid: true, sound, domeAt: true, paintGroup: group,
      kit: { size: (W === D ? W + ' x ' + D : W + ' x ' + D) + ' y ' + H + ' de alto', cells: (x, y, z, look) => {
        const R = rots[(look + 2) % 4], ox = x - Math.floor((R.W - 1) / 2), oz = z - Math.floor((R.D - 1) / 2);
        return R.cells.map(([cx, cy, cz, id]) => [ox + cx, y + cy, oz + cz, id]);
      } } });
    BLOCKS[item].sculptRots = rots;
    for (const R of rots) for (const [, , , id] of R.cells) BLOCKS[id].sculptRots = rots;
    SCULPT12.items.push(item);
    return item;
  };
  const M = 1, S2 = 2, S3 = 3;   // (los materiales de cada figura: tiles[0], [1], [2]...)
  const interior = [], street = [], garden = [];
  // --- Interior ---
  interior.push(sculpture('Busto clásico', 1, 1, 1, [T.marble], (F) => {
    F.box(4, 0, 4, 12, 2, 12, M); F.cyl(8, 8, 2, 5, 2.4, M);
    F.ell(8, 7, 8.6, 6, 2.8, 3.2, M); F.ell(8, 8.5, 8.4, 4.5, 2.6, 2.8, M);
    F.cyl(8, 8.4, 8, 10.5, 1.5, M); F.ell(8, 12, 8, 2.7, 3.2, 2.9, M); F.ell(8, 13.4, 8.6, 2.9, 2.3, 2.9, M);
    F.box(7.5, 11.2, 4.6, 8.5, 12.6, 5.6, M);
  }));
  interior.push(sculpture('Jarrón alto de porcelana', 1, 2, 1, [T.china, T.band], (F) => {
    F.lathe(8, 8, 0, 30, (y) => (y < 1.5 ? 3.2 : y < 3 ? 2.6 : y < 14 ? 2.6 + 3.2 * Math.sin(((y - 3) / 11) * Math.PI * 0.6) : y < 24 ? 5.4 - ((y - 14) / 10) * 3.2 : y < 28 ? 2.2 : 3), (y) => (y < 1.5 || y > 28 ? S2 : M));
  }, 'stone', ['la porcelana', 'el pie y la boca']));
  interior.push(sculpture('Figura sedente', 1, 1, 1, [T.marble], (F) => {
    F.box(3, 0, 3, 13, 4, 13, M);
    F.box(5, 4, 4, 11, 6.5, 10, M); F.box(5.2, 1.5, 3, 7.4, 6, 4.5, M); F.box(8.6, 1.5, 3, 10.8, 6, 4.5, M);
    F.ell(8, 9.5, 9, 3, 3.6, 2.4, M); F.cyl(8, 9, 12, 13, 1, M); F.ell(8, 14.2, 8.8, 1.9, 2.1, 1.9, M);
    F.seg(5.3, 11.5, 9, 6, 7, 6.5, 0.9, M); F.seg(10.7, 11.5, 9, 10, 7, 6.5, 0.9, M);
  }));
  interior.push(sculpture('Cabeza de caballo de bronce', 1, 1, 1, [T.bronze, T.granite], (F) => {
    F.box(4, 0, 4, 12, 2, 12, S2);
    F.seg(8, 2, 9.5, 8, 9.5, 8, 2.4, M); F.seg(8, 10.5, 7.8, 8, 6.5, 3, 1.9, M); F.ell(8, 11, 8.5, 2, 2.2, 2.4, M);
    F.box(6.6, 12.5, 8, 7.4, 14.5, 9, M); F.box(8.6, 12.5, 8, 9.4, 14.5, 9, M); F.box(7.4, 4, 10, 8.6, 12.5, 11.6, M);
  }, 'metal', ['el bronce', 'la peana']));
  interior.push(sculpture('Escultura abstracta en espiral', 1, 2, 1, [T.bronze, T.granite], (F) => {
    F.box(4, 0, 4, 12, 2, 12, S2);
    let p = null;
    for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * Math.PI * 5, r = 4.5 * (1 - 0.6 * t), q = [8 + Math.cos(a) * r, 2.5 + t * 27, 8 + Math.sin(a) * r]; if (p) F.seg(...p, ...q, 1.2 - 0.4 * t, M); p = q; }
  }, 'metal', ['el bronce', 'la peana']));
  // --- Calle y plazas ---
  street.push(sculpture('Estatua sobre pedestal', 1, 3, 1, [T.marble, T.stone], (F) => {
    F.box(1.5, 0, 1.5, 14.5, 2, 14.5, S2); F.box(2.5, 2, 2.5, 13.5, 13, 13.5, S2); F.box(1.5, 13, 1.5, 14.5, 15, 14.5, S2);
    F.lathe(8, 8, 15, 31, (y) => 4 - (y - 15) * 0.05, M);   // la túnica
    F.ell(8, 34, 8, 3.6, 4.6, 2.6, M); F.cyl(8, 8, 37, 39.5, 1.4, M); F.ell(8, 41.5, 8, 2.2, 2.6, 2.3, M); F.ell(8, 42.8, 8.6, 2.4, 1.8, 2.3, M);
    F.seg(11.6, 36.5, 8, 12.6, 28, 8.4, 1.3, M); F.seg(4.4, 36.5, 8, 2.6, 44, 6.5, 1.3, M);   // un brazo abajo y el otro en alto
    F.seg(11.6, 36.5, 8.5, 9, 31, 11, 1, M);   // el pliegue del manto
  }, 'stone', ['la figura', 'el pedestal']));
  street.push(sculpture('Estatua ecuestre', 2, 3, 2, [T.darkBronze, T.stone], (F) => {
    F.box(3, 0, 2, 29, 9, 30, S2); F.box(2, 9, 1, 30, 11, 31, S2);
    F.ell(16, 21, 16, 4.6, 4.4, 9, M);   // el cuerpo del caballo (mira hacia z-)
    for (const [x, z, lift] of [[13, 10, 3], [19, 10, 0], [13, 22, 0], [19, 22, 0]]) F.seg(x, 18, z, x, 11 + lift, z - lift, 1.4, M);   // una pata delantera, levantada
    F.seg(16, 22, 9, 16, 30, 4.5, 2.6, M); F.seg(16, 30.5, 4.5, 16, 27, 0.8, 2, M); F.box(15.2, 31, 5, 16.8, 33, 6.5, M);
    F.seg(16, 22, 24.5, 16, 14, 28, 1.1, M);
    F.ell(16, 30, 15.5, 3, 4, 2.3, M); F.cyl(16, 15.5, 33.5, 35, 1.1, M); F.ell(16, 36.5, 15.5, 1.9, 2.3, 2, M);
    F.seg(13.5, 26.5, 15.5, 12.5, 21, 12, 1.2, M); F.seg(18.5, 26.5, 15.5, 19.5, 21, 12, 1.2, M);   // las piernas del jinete
    F.seg(18.5, 32.5, 15, 21, 38, 10, 1, M); F.seg(13.5, 32.5, 15, 13, 28, 12, 1, M);   // un brazo en alto
  }, 'metal', ['el bronce', 'el pedestal']));
  street.push(sculpture('Obelisco', 1, 3, 1, [T.granite, T.gold], (F) => {
    F.box(1.5, 0, 1.5, 14.5, 3, 14.5, M); F.box(2.5, 3, 2.5, 13.5, 6, 13.5, M);
    for (let y = 6; y < 42; y++) { const h = 4.5 - ((y - 6) / 36) * 1.6; F.box(8 - h, y, 8 - h, 8 + h, y + 1, 8 + h, M); }
    for (let y = 42; y < 48; y++) { const h = 2.9 * (1 - (y - 42) / 6); if (h > 0.2) F.box(8 - h, y, 8 - h, 8 + h, y + 1, 8 + h, S2); }
  }, 'stone', ['la piedra', 'la punta']));
  street.push(sculpture('Columna con figura', 1, 4, 1, [T.marble, T.bronze], (F) => {
    F.box(2, 0, 2, 14, 3, 14, M); F.lathe(8, 8, 3, 46, (y) => 3.6 - (y - 3) * 0.012, M); F.box(2.5, 46, 2.5, 13.5, 48.5, 13.5, M);
    F.cyl(8, 8, 48.5, 50, 2.6, S2); F.lathe(8, 8, 50, 58, (y) => 2.4 - (y - 50) * 0.05, S2); F.ell(8, 59.5, 8, 2.3, 2.6, 1.8, S2);
    F.ell(8, 62.6, 8, 1.4, 1.5, 1.4, S2); F.seg(10.2, 60, 8, 12, 63.5, 7, 0.8, S2); F.seg(5.8, 60, 8, 4, 63.5, 7, 0.8, S2);
  }, 'stone', ['la columna', 'la figura']));
  street.push(sculpture('León tumbado', 1, 1, 2, [T.stone], (F) => {
    F.box(1, 0, 1, 15, 3, 31, M);
    F.ell(8, 7, 19, 4.4, 4, 9.5, M); F.ell(8, 10, 9, 4.6, 4.6, 3.2, M); F.ell(8, 10, 7, 3.3, 3.4, 3.2, M);
    F.box(6.4, 7.5, 3, 9.6, 9.8, 4.6, M); F.box(5, 3, 2.5, 7.2, 5.2, 11, M); F.box(8.8, 3, 2.5, 11, 5.2, 11, M);
    F.ell(4.6, 5.2, 24, 1.8, 2.2, 4, M); F.ell(11.4, 5.2, 24, 1.8, 2.2, 4, M); F.seg(8, 5, 28, 11.5, 3.6, 30.5, 0.9, M);
  }));
  // --- Jardín ---
  garden.push(sculpture('Cupido de jardín', 1, 1, 1, [T.marble], (F) => {
    F.lathe(8, 8, 0, 5, (y) => 4 - y * 0.2, M);
    F.seg(7, 5, 8, 7, 8, 8, 1, M); F.seg(9, 5, 8, 9.5, 8, 7.5, 1, M); F.ell(8, 9.5, 8, 2.3, 2.6, 1.9, M); F.ell(8, 13.5, 8, 2, 2, 2, M);
    F.box(3.2, 8.5, 9.6, 6.2, 13.5, 10.4, M); F.box(9.8, 8.5, 9.6, 12.8, 13.5, 10.4, M); F.seg(10, 11, 7.5, 12, 9.5, 5, 0.6, M);
  }));
  garden.push(sculpture('Ninfa con cántaro', 1, 2, 1, [T.marble], (F) => {
    F.box(3, 0, 3, 13, 4, 13, M); F.lathe(8, 8, 4, 20, (y) => 4.2 - (y - 4) * 0.1, M);
    F.ell(8, 22.5, 8, 2.6, 3.4, 2, M); F.cyl(8, 8, 25, 26.5, 1, M); F.ell(8, 28, 8, 1.9, 2.2, 2, M); F.ell(8, 28.8, 8.8, 2, 1.6, 2, M);
    F.seg(10.3, 24.5, 8, 11.6, 29.5, 8, 0.9, M); F.ell(11.6, 31, 8, 1.9, 2.1, 1.9, M); F.seg(5.7, 24.5, 8, 5.5, 18, 8.5, 0.9, M);
  }));
  garden.push(sculpture('Enanito de jardín', 1, 1, 1, [T.blue, T.red, T.white, T.skin, T.boots], (F) => {
    F.box(5.5, 0, 6, 7.8, 1.6, 10, 5); F.box(8.2, 0, 6, 10.5, 1.6, 10, 5);
    F.lathe(8, 8, 1.6, 7.5, (y) => 3.4 - y * 0.08, M); F.cyl(8, 8, 5, 5.8, 3.2, 5);
    F.ell(8, 9.2, 8, 2.6, 2.4, 2.6, 4); F.ell(8, 7.6, 6.2, 2.3, 2.6, 1.5, 3); F.box(7.6, 9, 5, 8.4, 10, 5.6, 4);
    F.lathe(8, 8, 10.4, 16, (y) => 3.1 * (1 - (y - 10.4) / 5.6), 2);
  }, 'stone', ['la ropa y las botas', 'el gorro', 'la barba', 'la cara']));
  garden.push(sculpture('Garza de bronce', 1, 2, 1, [T.bronze, T.granite], (F) => {
    F.box(5, 0, 5, 11, 1, 11, S2);
    F.seg(7, 1, 8.5, 7.3, 11.5, 8.8, 0.6, M); F.seg(9, 1, 8.5, 8.6, 11.5, 8.8, 0.6, M);
    F.ell(8, 14, 9.5, 2.2, 2.4, 4, M); F.seg(8, 15.5, 7, 8, 20, 6.4, 0.9, M); F.seg(8, 20, 6.4, 8, 23.6, 6, 0.8, M);
    F.ell(8, 24, 5.4, 1.2, 1.1, 1.5, M); F.seg(8, 24, 4.2, 8, 23.6, 1.2, 0.35, M); F.seg(8, 13, 13, 8, 11.5, 15, 0.8, M);
  }, 'metal', ['el bronce', 'la peana']));
  garden.push(sculpture('Bola armilar', 1, 2, 1, [T.bronze, T.stone], (F) => {
    F.lathe(8, 8, 0, 12, (y) => (y < 2 ? 4.5 : y < 10 ? 2.2 : 3.4), S2); F.cyl(8, 8, 12, 15, 0.8, M);
    F.ring(8, 22, 8, 6, 0.7, 'y', M); F.ring(8, 22, 8, 6, 0.7, 'z', M); F.ring(8, 22, 8, 6, 0.7, 'x', M); F.ell(8, 22, 8, 1.6, 1.6, 1.6, M);
    F.seg(8, 15, 8, 8, 29, 8, 0.4, M);
  }, 'metal', ['los aros', 'el pie']));
  const topiary = sculpture('Figura de seto recortada', 1, 2, 1, [T.leaves, T.terracotta, T.brown], (F) => {
    F.lathe(8, 8, 0, 5, (y) => 3.6 + y * 0.15, 2); F.cyl(8, 8, 5, 23, 0.9, 3);
    F.ell(8, 9.5, 8, 3.6, 3.4, 3.6, M); F.ell(8, 17.5, 8, 4.6, 4.4, 4.6, M); F.ell(8, 26, 8, 3, 3, 3, M); F.cyl(8, 8, 28.5, 31, 0.7, M);
  }, 'grass', ['el seto', 'la maceta', 'el tronco']);
  // Son adornos: en Adornos › Esculturas, junto a los cuadros (las de interior, las de calle y las de jardín).
  ST12.add('Adornos', 'Esculturas', [...interior, ...street, ...garden, topiary], 'Adornos');
  SCULPT12.groups = { interior, street, garden: [...garden, topiary] };
}

// ---------- Invernaderos que encajan ----------
// Las piezas de los invernaderos (blocks-v11.js) se montan juntas sin huecos ni escalones:
// - Panel de cristalera al borde: la pared fina pegada al borde del bloque (al de allá, mirando), donde queda la cara de
//   fuera de la cristalera en cubo. Dos que se encuentran en esquina se cierran solos (la de la esquina hace la L).
// - Cristalera en chaflán: se adapta a lo que tiene al lado. Junto a cristaleras en cubo se hace maciza (media celda en
//   diagonal, con la cara de fuera seguida de la del cubo); junto a paneles de cristalera (los del centro), cada punta
//   gira hasta el centro del panel; si no, fina de esquina a esquina (como los paneles al borde). Los paneles se unen a ella
//   y a las cristaleras.
// - Cristalera maciza en chaflán: la maciza, suelta (la esquina llena, la de allá).
// - Abanicos: con su forma de verdad (un cuarto de círculo, con el arco de hierro; antes, un cuadrado con el dibujo). Junto
//   a una cristalera en cubo, macizos; junto a un panel al borde, en su mismo plano. Y con un tejado, un alero, una cumbrera
//   o una pieza de bóveda o de cúpula de cristalera delante o detrás, cierran debajo de su curva, pegados a ella: así se
//   cierran los lados de las bóvedas y los hastiales de los tejados (por debajo de la curva, con paneles al borde).
// - Tambor de cúpula de cristalera (5, 7 y 9): el octógono de la cúpula en cristalera en cubo y maciza en chaflán, para
//   levantarla un piso. Base de cúpula de cristalera: cristal plano en lo alto de la fila de debajo de la cúpula, donde el
//   octógono no llega al cuadrado (las esquinas), para apoyarla en un tejado o un techo con un hueco cuadrado.
// (Ids aquí, al final: los de antes no se mueven y las partidas guardadas siguen igual.)
const GH12 = { edges: [], thick: [], drums: [], bases: [] };
{
  const bx = (a, t, skip = -1) => { const o = { b: a.map((v) => Math.min(1, Math.max(0, v / 16))), skip }; if (t !== undefined) o.t = t; return o; };
  const nbAt = (get, x, y, z, d) => get(x + DIR_XZ[d][0], y, z + DIR_XZ[d][1]);
  const insertAfter = (item, ids) => {
    for (const t of INVENTORY_TABS) for (const g of t.groups || []) {
      const k = g.items.indexOf(item);
      if (k >= 0) { g.items.splice(k + 1, 0, ...ids); t.items = t.groups.flatMap((x) => x.items); return; }
    }
  };
  // Media celda maciza en diagonal con la esquina c llena (0: x0 z0, 1: x1 z0, 2: x1 z1, 3: x0 z1), en columnas a lo largo
  // de x; sin las caras de dentro (las tapa la columna de al lado), que a través del cristal se verían como rayas.
  // LEGS: sus caras planas (de la celda), las que dan a la cristalera de al lado.
  const LEGS = [[1, 5], [0, 5], [0, 4], [1, 4]];
  // Columnas a lo largo de x (la k, de x = k a k + 1, de z0 a z1 en dieciseisavos; null: nada), sin las caras de los lados
  // dentro de la celda; donde una columna asoma sobre la de al lado, esa cara como una caja plana, solo lo que asoma.
  const colBoxes = (cols, t) => {
    const out = [];
    cols.forEach((c, k) => {
      if (!c) return;
      const o = bx([k, 0, Math.max(0, c[0]), k + 1, 16, Math.min(16, c[1])], t);
      o.skipMask = (k > 0 && cols[k - 1] ? 2 : 0) | (k < 15 && cols[k + 1] ? 1 : 0);
      out.push(o);
      const n = cols[k + 1];
      if (k < 15 && n) {
        const a0 = Math.max(0, c[0]), a1 = Math.min(16, c[1]), b0 = Math.max(0, n[0]), b1 = Math.min(16, n[1]);
        // (La cara es de la columna que asoma: la de la otra, dentro del cristal, no se dibuja.)
        for (const [p0, p1] of [[Math.min(a0, b0), Math.max(a0, b0)], [Math.min(a1, b1), Math.max(a1, b1)]]) {
          if (p1 - p0 <= 1e-6) continue;
          const mine = (p0 + p1) / 2 > a0 && (p0 + p1) / 2 < a1, f = bx([k + 1, 0, p0, k + 1, 16, p1], t);
          f.skipMask = mine ? 2 : 1;
          out.push(f);
        }
      } else if (k < 15) out[out.length - 1].skipMask &= ~1;
    });
    return out;
  };
  const thickCache = [];
  const thickBoxes = (c, t) => {
    const key = c + ':' + t;
    if (!thickCache[key]) thickCache[key] = colBoxes(Array.from({ length: 16 }, (_, k) => (c === 1 ? [0, k + 1] : c === 3 ? [k, 16] : c === 0 ? [0, 16 - k] : [15 - k, 16])), t);
    return thickCache[key];
  };
  const cornerAway = (c) => (c.look.x > 0 ? (c.look.z > 0 ? 2 : 1) : c.look.z > 0 ? 3 : 0);
  const GH_WALL = new Set(), GH_SHELL = new Set();

  for (const G of GH11.finishes) {
    const nm = G.name, tg = BLOCKS[G.wall].ctm, tShell = BLOCKS[G.vaultPiece].tex[0], tMetal = BLOCKS[G.column].tex[0];
    const glass = { shape: 'boxes', opaque: false, blocksLight: false, transparent: true, cullSelf: false, sound: 'glass', greenhouse: true, ghSeam: true };
    for (const r of [G.steep, G.softLow, G.softHigh, G.eave]) for (let s = 0; s < 4; s++) GH_SHELL.add(r + s);
    for (const r of [G.ridge, G.flat]) for (let s = 0; s < 2; s++) GH_SHELL.add(r + s);
    GH_SHELL.add(G.vaultPiece); GH_SHELL.add(G.domePiece);

    // --- Panel al borde ---
    G.edge = newIds(4);
    const T = 2 / 16, edgeCache = new Map();
    for (let d = 0; d < 4; d++) {
      defBlock(G.edge + d, 'Panel de cristalera al borde ' + nm, tg[0], Object.assign({}, glass, {
        boxes: [{ b: edgeBox(d, T), skip: -1 }], item: G.edge, ghEdge: d + 1,
        place: (c) => G.edge + dirFromLook(c.look.x, c.look.z), rotate: (id) => G.edge + ((id - G.edge + 1) % 4),
        // Esquina de fuera: la pared que sale de aquí hacia dentro es de paneles al borde de un lado perpendicular p (y la
        // mía no sigue hacia ese lado): pongo también el de p, hasta el mío.
        shapeFn: (get, x, y, z, id) => {
          let m = 0;
          for (const p of [(d + 1) % 4, (d + 3) % 4]) {
            const inward = BLOCKS[nbAt(get, x, y, z, (d + 2) % 4)], side = BLOCKS[nbAt(get, x, y, z, p)];
            if (inward.ghEdge === p + 1 && side.ghEdge !== d + 1) m |= 1 << p;
          }
          let bs = edgeCache.get(d * 16 + m);
          if (!bs) {
            bs = [{ b: edgeBox(d, T), skip: -1 }];
            for (let p = 0; p < 4; p++) if (m & (1 << p)) {
              const b = edgeBox(p, T);
              if (d === 0) b[2] = T; else if (d === 2) b[5] = 1 - T; else if (d === 1) b[3] = 1 - T; else b[0] = T;
              bs.push({ b, skip: -1 });
            }
            edgeCache.set(d * 16 + m, bs);
          }
          return bs;
        },
      }));
      BLOCKS[G.edge + d].ctm = tg;
      GH_WALL.add(G.edge + d);
    }
    BLOCKS[G.edge].itemBoxes = [{ b: edgeBox(0, T), skip: -1 }];

    // --- Maciza en chaflán ---
    G.thick = newIds(4);
    for (let c = 0; c < 4; c++) {
      defBlock(G.thick + c, 'Cristalera maciza en chaflán ' + nm, tShell, Object.assign({}, glass, {
        boxes: thickBoxes(c), item: G.thick, ghLeg: (get, x, y, z, id, f) => LEGS[c].includes(f),
        place: (cx) => G.thick + cornerAway(cx), rotate: (id) => G.thick + ((id - G.thick + 1) % 4) }));
      GH_WALL.add(G.thick + c);
    }
    BLOCKS[G.thick].itemBoxes = thickBoxes(1);

    // --- Chaflán que se adapta ---
    const chamferCache = new Map();
    // Esquina que llena (maciza) o -1, y los extremos que giran hacia un panel: [lado del primer extremo, del segundo] o -1.
    const chamferMode = (get, x, y, z, s) => {
      const nb = (d) => BLOCKS[nbAt(get, x, y, z, d)];
      const halves = s ? [[0, [0, 3]], [2, [1, 2]]] : [[1, [1, 0]], [3, [3, 2]]];
      const cubes = halves.map(([, sides]) => sides.filter((d) => nb(d).ghCube).length);
      if (cubes[0] !== cubes[1]) return { corner: cubes[0] > cubes[1] ? halves[0][0] : halves[1][0] };
      const pane = (d) => nb(d).connect === 'pane';
      const ends = s ? [[3, 2], [1, 0]] : [[3, 0], [1, 2]];
      return { corner: -1, stub: ends.map((sides) => sides.find(pane) ?? -1) };
    };
    const STUB = { 0: [7, 0, 0, 9, 16, 8], 1: [8, 0, 7, 16, 16, 9], 2: [7, 0, 8, 9, 16, 16], 3: [0, 0, 7, 8, 16, 9] };
    for (let s = 0; s < 2; s++) {
      const id = G.chamfer + s, def = BLOCKS[id];
      def.ghLeg = (get, x, y, z, i, f) => { const m = chamferMode(get, x, y, z, s); return m.corner >= 0 && LEGS[m.corner].includes(f); };
      def.ghSeam = true;
      def.shapeFn = (get, x, y, z) => {
        const m = chamferMode(get, x, y, z, s);
        if (m.corner >= 0) return thickBoxes(m.corner);
        const key = s * 100 + (m.stub[0] + 1) * 10 + (m.stub[1] + 1);
        let bs = chamferCache.get(key);
        if (!bs) {
          bs = [];
          const [a, b] = m.stub, MID = { 0: [8, 0], 1: [16, 8], 2: [8, 16], 3: [0, 8] };
          if (a >= 0 && b >= 0 && (a + 2) % 4 !== b) {
            // Paneles a los dos lados: una diagonal corta de la punta de uno a la del otro, cortando la esquina.
            const [x0, z0] = MID[a], [x1, z1] = MID[b], sl = (z1 - z0) / (x1 - x0);
            bs.push(...colBoxes(Array.from({ length: 16 }, (_, k) => { if (k < Math.min(x0, x1) || k >= Math.max(x0, x1)) return null; const zc = z0 + sl * (k + 0.5 - x0); return [zc - 1, zc + 1]; })));
          } else if (a >= 0 && b >= 0) bs.push(bx(STUB[a]), bx(STUB[b]));   // enfrente: recto
          else {
            bs.push(...colBoxes(Array.from({ length: 16 }, (_, k) => ((k < 8 && a >= 0) || (k >= 8 && b >= 0) ? null : s ? [16 - k - 1.5, 16 - k + 0.5] : [k - 0.5, k + 1.5]))));
            for (const st of m.stub) if (st >= 0) bs.push(bx(STUB[st]));
          }
          chamferCache.set(key, bs);
        }
        return bs;
      };
      GH_WALL.add(id);
    }

    // --- Abanicos, bien acabados ---
    const fanCache = new Map();
    // Columnas a lo largo del plano (h: altura de cada una en dieciseisavos, 0 = nada), de n0 a n1 de fondo; arriba de
    // cada una, un dieciseisavo de hierro (el arco). t: la casilla del cristal (undefined: la de la pieza).
    const fanBoxes = (odd, hs, n0, n1, t) => {
      const out = [], fx = (a) => (odd ? [a[2], a[1], a[0], a[5], a[4], a[3]] : a);
      const sideBit = (pos) => 1 << (odd ? (pos ? 4 : 5) : (pos ? 0 : 1));
      // Tramos de columnas de la misma altura, juntos, sin sus caras de los lados dentro de la celda; el escalón que queda
      // entre dos tramos, como una cara suelta (una caja plana) solo donde asoma. Así no se ven las caras de las columnas
      // a través del cristal (rayas). Arriba de cada tramo, un dieciseisavo de hierro (el arco).
      const runs = [];
      for (let j = 0; j < 16;) { let j1 = j + 1; while (j1 < 16 && hs[j1] === hs[j]) j1++; runs.push([j, j1, hs[j]]); j = j1; }
      const part = (a0, a1, y0, y1, tt, mask) => {
        if (y1 - y0 <= 1e-6) return;
        const o = bx(fx([a0, y0, n0, a1, y1, n1]), tt);
        if (mask) o.skipMask = mask;
        out.push(o);
      };
      runs.forEach(([j, j1, h], r) => {
        if (h > 0) {
          const mask = (j > 0 ? sideBit(false) : 0) | (j1 < 16 ? sideBit(true) : 0);
          part(j, j1, 0, Math.max(0, h - 1), t, mask);
          part(j, j1, Math.max(0, h - 1), h, tMetal, mask);
        }
        if (r + 1 < runs.length) {
          const h2 = runs[r + 1][2], lo = Math.min(h, h2), hi = Math.max(h, h2);
          const hide = h > h2 ? sideBit(false) : sideBit(true);   // (la cara es del tramo más alto: la otra, dentro del cristal, no)
          part(j1, j1, lo, Math.max(lo, hi - 1), t, hide);
          part(j1, j1, Math.max(lo, hi - 1), hi, tMetal, hide);
        }
      });
      return out;
    };
    G.fan.forEach((base, side) => {
      for (let s = 0; s < 4; s++) {
        const id = base + s, def = BLOCKS[id], odd = s & 1;
        // El centro del cuarto de círculo (a lo largo del plano), donde lo pone la textura.
        const ca = (s < 2) !== (side === 1) ? 16 : 0;
        const quarter = Array.from({ length: 16 }, (_, j) => { const dd = Math.abs(j + 0.5 - ca); return dd >= 16 ? 0 : Math.round(Math.sqrt(256 - dd * dd)); });
        const normal = odd ? [3, 1] : [0, 2], along = odd ? [0, 2] : [1, 3];
        def.boxes = fanBoxes(odd, quarter, 7, 9);
        def.ghSeam = true;
        def.shapeFn = (get, x, y, z) => {
          // ¿Una pieza curva o un tejado de cristalera delante o detrás (en la celda de al lado o más arriba, en su columna)?
          // Cierra debajo de su curva, pegado a ella: en cada columna, hasta lo alto de la curva si pasa por la celda de al
          // lado; entera si pasa más arriba (por dentro de la bóveda); nada si no pasa.
          for (const nd of normal) {
            const nx = x + DIR_XZ[nd][0], nz = z + DIR_XZ[nd][1];
            let up = -1;
            for (let k = 0; k <= 8 && up < 0; k++) if (GH_SHELL.has(get(nx, y + k, nz))) up = k;
            if (up < 0) continue;
            const ax = odd ? 2 : 0, nAx = odd ? 0 : 2, pos = DIR_XZ[nd][odd ? 0 : 1] > 0;
            // Lo alto de la curva en cada columna, en la cara que da a mí, de la pieza de (nx, y + k, nz); -1 si no pasa.
            const prof = (k) => {
              const nid = get(nx, y + k, nz), out = new Array(16).fill(-1);
              if (!GH_SHELL.has(nid)) return out;
              const n = BLOCKS[nid], nbs = n.shapeFn ? n.shapeFn(get, nx, y + k, nz, nid, false) : n.boxes;
              for (const { b } of nbs || []) {
                if (pos ? b[nAx] > 0.07 : b[nAx + 3] < 0.93) continue;
                for (let j = 0; j < 16; j++) { const c = (j + 0.5) / 16; if (b[ax] <= c && c <= b[ax + 3]) out[j] = Math.max(out[j], Math.round(b[4] * 64) / 4); }
              }
              return out;
            };
            const here = prof(0), hs = here.map((h) => Math.max(0, h));
            for (let k = Math.max(1, up); k <= 8; k++) {
              const above = prof(k);
              if (above.every((h) => h < 0)) { if (!GH_SHELL.has(get(nx, y + k, nz))) break; continue; }
              for (let j = 0; j < 16; j++) if (here[j] < 0 && above[j] >= 0 && hs[j] === 0) hs[j] = 16;
            }
            if (hs.every((h) => h === 0)) continue;
            const key = 'c' + s + (pos ? 1 : 0) + hs.join(',');
            let bs = fanCache.get(key);
            if (!bs) { bs = fanBoxes(odd, hs, pos ? 14 : 0, pos ? 16 : 2, tShell); fanCache.set(key, bs); }
            return bs;
          }
          // Si no: macizo junto a una cristalera en cubo; en el plano de un panel al borde; si no, en el centro.
          const ns = along.map((d) => BLOCKS[nbAt(get, x, y, z, d)]);
          let n0 = 7, n1 = 9;
          if (ns.some((n) => n.ghCube)) { n0 = 0; n1 = 16; }
          else {
            const e = ns.find((n) => n.ghEdge && normal.includes(n.ghEdge - 1));
            if (e) { const pos = DIR_XZ[e.ghEdge - 1][odd ? 0 : 1] > 0; n0 = pos ? 14 : 0; n1 = pos ? 16 : 2; }
          }
          const key = 'q' + side + s + ':' + n0;
          let bs = fanCache.get(key);
          if (!bs) { bs = fanBoxes(odd, quarter, n0, n1); fanCache.set(key, bs); }
          return bs;
        };
        GH_WALL.add(id);
      }
      BLOCKS[base].itemBoxes = fanBoxes(0, Array.from({ length: 16 }, (_, j) => { const dd = Math.abs(j + 0.5 - (side ? 0 : 16)); return Math.sqrt(256 - dd * dd); }), 7, 9);
    });

    GH_WALL.add(G.wall); GH_WALL.add(G.zocalo);
    // Los paneles de cristalera se unen a las cristaleras, los paneles al borde, los chaflanes y los abanicos.
    const pd = BLOCKS[G.pane], paneFn = pd.shapeFn;
    pd.shapeFn = (get, x, y, z, i, collide) => paneFn((a, b, c) => { const n = get(a, b, c); return b === y && GH_WALL.has(n) ? B.STONE : n; }, x, y, z, i, collide);
  }

  // --- Tambores y bases de cúpula: 5, 7 y 9 de ancho, como las cúpulas ---
  const octR = (D) => D / 2;
  const merge2D = (on) => {
    // Rectángulos de las casillas on(i, k) (16 x 16), juntando primero a lo largo de k y luego de i.
    const used = new Uint8Array(256), out = [];
    for (let i = 0; i < 16; i++) for (let k = 0; k < 16; k++) {
      if (used[i * 16 + k] || !on(i, k)) continue;
      let k1 = k + 1; while (k1 < 16 && !used[i * 16 + k1] && on(i, k1)) k1++;
      let i1 = i + 1;
      for (; i1 < 16; i1++) { let ok = true; for (let kk = k; kk < k1; kk++) if (used[i1 * 16 + kk] || !on(i1, kk)) { ok = false; break; } if (!ok) break; }
      for (let a = i; a < i1; a++) for (let c = k; c < k1; c++) used[a * 16 + c] = 1;
      out.push([i, k, i1, k1]);
    }
    return out;
  };
  const baseFams = [5, 7, 9].map((D) => {
    const R = octR(D), c = (D - 1) / 2;
    const fam = {
      D, size: D * D,
      geom: (l) => {
        const gx = l % D, gz = Math.floor(l / D);
        return merge2D((i, k) => octN(gx - c - 0.5 + (i + 0.5) / 16, gz - c - 0.5 + (k + 0.5) / 16, R) > R + 1e-6)
          .map(([i, k, i1, k1]) => bx([i, 15, k, i1, 16, k1]));
      },
      rot: (l) => (l % D) * D + (D - 1 - Math.floor(l / D)),
      at: (l) => [(l % D) - c, Math.floor(l / D) - c],
    };
    fam.id = SHAPES.add(fam);
    fam.cells = () => fam.list || (fam.list = Array.from({ length: D * D }, (_, l) => l)
      .filter((l) => (SHAPES.boxes(SHAPES.code(fam.id, l)) || []).length)
      .map((l) => ({ l, ox: (l % D) - c, oz: Math.floor(l / D) - c, gy: 0 })));
    fam.icon = merge2D((i, k) => octN((i + 0.5) / 16 * D - R, (k + 0.5) / 16 * D - R, R) > R).map(([i, k, i1, k1]) => bx([i, 0, k, i1, 2, k1]));
    return fam;
  });
  for (const G of GH11.finishes) {
    const nm = G.name, tShell = BLOCKS[G.vaultPiece].tex[0];
    const kitOpts = { shape: 'boxes', opaque: false, blocksLight: false, transparent: true, cullSelf: false, sound: 'glass', greenhouse: true };
    G.drums = [5, 7, 9].map((D) => {
      const ring = CH11.drumRing(D), R = D / 2;
      const icon = ring.map(([ox, oz]) => { const x0 = (ox + R - 0.5) / D * 16, z0 = (oz + R - 0.5) / D * 16; return bx([x0, 0, z0, x0 + 16 / D, 7, z0 + 16 / D]); });
      return cube('Tambor de cúpula de cristalera ' + nm + ' (' + D + ' de ancho)', tShell, Object.assign({}, kitOpts, { boxes: icon,
        kit: {
          size: D + ' × ' + D + ': el borde de delante va donde apuntas (la cúpula, encima)',
          cells: (x, y, z, f) => { const [cx, cz] = CH11.center(x, z, f, D); return ring.map(([ox, oz, cut]) => [cx + ox, y, cz + oz, cut < 0 ? G.wall : G.thick + cut]); },
        } }));
    });
    G.bases = baseFams.map((fam) => cube('Base de cúpula de cristalera ' + nm + ' (' + fam.D + ' de ancho)', tShell, Object.assign({}, kitOpts, { boxes: fam.icon,
      kit: { size: fam.D + ' × ' + fam.D + ', en la fila de debajo de la cúpula: el borde de delante va donde apuntas', cells: GH11.domeCells(fam, G.domePiece, 'full') } })));
  }

  // Menú: cada pieza nueva, con sus cuatro acabados, detrás de la pieza de la que sale.
  const F = GH11.finishes, last = F[F.length - 1];
  insertAfter(last.pane, F.map((g) => g.edge));
  insertAfter(last.chamfer, F.map((g) => g.thick));
  insertAfter(last.domes[last.domes.length - 1], [...F.flatMap((g) => g.drums), ...F.flatMap((g) => g.bases)]);
  for (const g of F) { GH12.edges.push(g.edge); GH12.thick.push(g.thick); GH12.drums.push(...g.drums); GH12.bases.push(...g.bases); }
  GH12.wall = GH_WALL; GH12.shell = GH_SHELL;
}

// ---------- Puertas de cristalera: transparentes en pareja y apilables ----------
// - La hoja espejo (la segunda de una puerta doble, o la de la derecha de varias en fila) se hacía sin «transparent»
//   (addDoorMirror no lo copia): el cristal salía opaco. Ahora toda hoja espejo es transparente si su puerta lo es.
// - Apiladas, como las demás puertas: el tramo de abajo con su chapa; los de en medio, de cristal sin travesaños de marco
//   ni empuñadura; el de arriba con su travesaño. Y de tres de alto (una mitad de arriba sobre otra).
for (const [base, m] of DOOR_MIRROR) {
  for (let s = 0; s < 16; s++) {
    const src = BLOCKS[base + s], d = BLOCKS[m + s];
    if (src && d && src.transparent && !d.transparent) Object.assign(d, { transparent: true, sound: src.sound });
  }
}
{
  const middleOf = (src) => newTile((a, t) => {
    a.copyTile(t, src);
    for (const y of [0, 1]) for (let x = 2; x < 14; x++) { const c = a.getPx(src, x, 2); a.px(t, x, y, c, c[3]); }
  });
  // (Puertas anchas: el tramo sin empuñadura ni el larguero de ese lado, como doorWide de blocks-v11.js.)
  const wideTo = (map, src, low) => {
    const key = src * 2 + (low ? 1 : 0);
    if (!map.has(key)) map.set(key, newTile((a, t) => {
      a.copyTile(t, src);
      if (low) for (let y = 0; y < 4; y++) { const c = a.getPx(t, 10, y); a.px(t, 11, y, c, c[3]); }
      for (const x of [14, 15]) for (let y = 0; y < 16; y++) { const c = a.getPx(t, 10, y); a.px(t, x, y, c, c[3]); }
    }));
  };
  for (const G of GH11.finishes) {
    const low = BLOCKS[G.door].tex[0], up = BLOCKS[G.door + 8].tex[0], mid = middleOf(up);
    const st = { bottom: Array(6).fill(low), middle: Array(6).fill(mid), top: Array(6).fill(up) };
    for (const b of [G.door, DOOR_MIRROR.get(G.door)]) for (let id = b; id < b + 16; id++) {
      const d = BLOCKS[id];
      d.stackTex = st;
      if (d.wide) for (const t of [...(d.door.upper ? st.top : st.bottom), mid]) wideTo(d.wide.map, t, !d.door.upper);
      if (d.door.upper && d.canStay) {
        const orig = d.canStay;
        d.canStay = (get, x, y, z, i) => orig(get, x, y, z, i) || (get(x, y - 1, z) === i && get(x, y - 2, z) === i - 8);
      }
    }
  }
}

// =====================================================================
//  Vías (con curvas grandes, peralte y cuestas suaves), vagonetas (carts.js), pistones, puertas lógicas, ascensores y
//  bombas de caída libre. Va después de todos los bloques anteriores: sus números son los últimos (las partidas guardan
//  los números). Lo nuevo, siempre al final de este archivo.
//  Lo carga también el hilo de mallas (mesh-worker.js): aquí no hay nada de THREE ni del juego.
// =====================================================================

// ---------- Vías: geometría ----------
// Cada tramo de vía es un trozo de recta o de arco («spec»), en coordenadas de un bloque (el origen, su esquina de
// abajo): { kind: 'line', a: [x, y, z], b: [x, y, z] } o { kind: 'arc', cx, cz, r, a0, a1, y, bank } (centro, radio,
// ángulos de principio y final, altura y peralte máximo, en radianes). Lo mismo sirve para dibujarlo (traviesas y
// raíles, cajas giradas: box.m en mesher.js) y para que la vagoneta lo siga (TRACK12.piece).
// Los extremos de los tramos caen siempre en el centro del borde de una celda: así se enganchan unos con otros.
// - Vía (una sola pieza, «rail»): se une sola con las de al lado: recta, esquina (arco de radio 0,5) o cuesta de 45°.
// - Curva de vía (de un clic, «kit»): un cuarto de vuelta de radio 1,5 a 7,5, con o sin peralte (la vía se inclina
//   hacia dentro, más en el centro de la curva: el raíl de fuera, más alto).
// - Cuesta suave de vía (de un clic): sube un bloque en 2 o en 4.
const TRACK12 = {};
{
  const RIDE = 2 / 16, TIE_HALF = 0.45, GAUGE = 0.3, TH = 1 / 16;
  TRACK12.RIDE = RIDE; TRACK12.GAUGE = GAUGE; TRACK12.TIE_HALF = TIE_HALF;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
  const norm = (a) => { const l = len3(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  TRACK12.v = { sub, add, mul, len3, norm, cross, dot };
  const edge = (d) => [0.5 + DIR_XZ[d][0] * 0.5, 0.5 + DIR_XZ[d][1] * 0.5];
  TRACK12.edge = edge;

  // Punto de la línea central (sin levantar por el peralte) en u (0 a 1).
  const at = (s, u) => {
    if (s.kind === 'line') return [s.a[0] + (s.b[0] - s.a[0]) * u, s.a[1] + (s.b[1] - s.a[1]) * u, s.a[2] + (s.b[2] - s.a[2]) * u];
    if (s.kind === 'ess') {
      // Una ese suave: a lo largo avanza por igual y de lado va poco a poco (los extremos, rectos).
      const k = u * u * (3 - 2 * u), z = Math.abs(s.b[2] - s.a[2]) > Math.abs(s.b[0] - s.a[0]);
      return [s.a[0] + (s.b[0] - s.a[0]) * (z ? k : u), s.a[1], s.a[2] + (s.b[2] - s.a[2]) * (z ? u : k)];
    }
    const th = s.a0 + (s.a1 - s.a0) * u;
    return [s.cx + s.r * Math.cos(th), s.y, s.cz + s.r * Math.sin(th)];
  };
  const lengthOf = (s) => (s.kind === 'line' ? len3(sub(s.b, s.a)) : s.kind === 'ess' ? Array.from({ length: 32 }, (_, i) => len3(sub(at(s, (i + 1) / 32), at(s, i / 32)))).reduce((p, q) => p + q) : s.r * Math.abs(s.a1 - s.a0));
  TRACK12.at = at; TRACK12.lengthOf = lengthOf;
  // Peralte en u: nada en los extremos (para enlazar con lo recto) y todo en el centro de la curva.
  const bankAt = (s, u) => (s.bank ? s.bank * Math.sin(Math.PI * u) : 0);
  // Ejes de la vía en u: p (la línea central, levantada lo que pide el peralte: el raíl de dentro se queda a ras y sube
  // el de fuera), t (hacia donde avanza), up (arriba de la vía, inclinada hacia dentro de la curva) y r (a la derecha).
  const frame = (s, u) => {
    const p = at(s, u), e = 1e-4;
    const t = norm(sub(at(s, Math.min(1, u + e)), at(s, Math.max(0, u - e))));
    let up = norm([-t[0] * t[1], 1 - t[1] * t[1], -t[2] * t[1]]);
    const beta = bankAt(s, u);
    if (beta) {
      const ih = norm([s.cx - p[0], 0, s.cz - p[2]]);
      up = norm(add(mul(up, Math.cos(beta)), mul(ih, Math.sin(beta))));
      p[1] += TIE_HALF * Math.sin(beta);
    }
    return { p, t, up, r: cross(up, t), beta };
  };
  TRACK12.frame = frame;

  // Mueve un spec (dx, dy, dz) y lo gira q cuartos de vuelta alrededor del centro de la celda (0,5, 0,5): (x, z) ->
  // (-z, x) cada vez (el norte, z-, pasa a ser el este, x+).
  const rotP = (x, z, q) => { let dx = x - 0.5, dz = z - 0.5; for (let i = 0; i < q; i++) [dx, dz] = [-dz, dx]; return [0.5 + dx, 0.5 + dz]; };
  TRACK12.rotP = rotP;
  const rotSpec = (s, q) => {
    if (!q) return s;
    if (s.kind !== 'arc') { const [ax, az] = rotP(s.a[0], s.a[2], q), [bx, bz] = rotP(s.b[0], s.b[2], q); return Object.assign({}, s, { a: [ax, s.a[1], az], b: [bx, s.b[1], bz] }); }
    const [cx, cz] = rotP(s.cx, s.cz, q);
    return Object.assign({}, s, { cx, cz, a0: s.a0 + q * Math.PI / 2, a1: s.a1 + q * Math.PI / 2 });
  };
  const moveSpec = (s, dx, dy, dz) => (s.kind !== 'arc'
    ? Object.assign({}, s, { a: [s.a[0] + dx, s.a[1] + dy, s.a[2] + dz], b: [s.b[0] + dx, s.b[1] + dy, s.b[2] + dz] })
    : Object.assign({}, s, { cx: s.cx + dx, cz: s.cz + dz, y: s.y + dy }));
  TRACK12.rotSpec = rotSpec; TRACK12.moveSpec = moveSpec;

  // ---- Dibujo: traviesas y raíles (cajas giradas) ----
  const boxM = (b, ax, ay, az, o, tile) => ({
    b, o: [b[0], b[1], b[2]], skip: -1, t: tile, skipMask: 0,
    m: [ax[0], ay[0], az[0], o[0], ax[1], ay[1], az[1], o[1], ax[2], ay[2], az[2], o[2]],
  });
  // Las piezas de un spec: [centro, caja]; la caja, con su sitio respecto al origen del spec. tiles: { tie, rail }.
  const elements = (s, tiles) => {
    const L = lengthOf(s), out = [];
    const nTies = Math.max(1, Math.round(L * 3));
    for (let k = 0; k < nTies; k++) {
      const f = frame(s, (k + 0.5) / nTies);
      const b = boxM([-TIE_HALF, 0, -0.07, TIE_HALF, TH, 0.07], f.r, f.up, f.t, f.p, tiles.tie);
      b.skipMask = 1 << 3;   // (la cara de abajo no se ve)
      out.push([f.p, b]);
    }
    const segs = Math.max(1, Math.ceil(L / (s.kind === 'line' && !s.bank ? 0.5 : 0.2)));
    for (const side of [-GAUGE, GAUGE]) {
      for (let k = 0; k < segs; k++) {
        const f0 = frame(s, k / segs), f1 = frame(s, (k + 1) / segs);
        const A = add(add(f0.p, mul(f0.r, side)), mul(f0.up, TH)), Bp = add(add(f1.p, mul(f1.r, side)), mul(f1.up, TH));
        const d = sub(Bp, A), l = len3(d), z = mul(d, 1 / (l || 1));
        const x = norm(cross(norm(add(f0.up, f1.up)), z)), y = cross(z, x), mid = mul(add(A, Bp), 0.5);
        const b = boxM([-1 / 32, 0, -l / 2 - 0.012, 1 / 32, TH, l / 2 + 0.012], x, y, z, mid, tiles.rail);
        out.push([mid, b]);
      }
    }
    return out;
  };
  TRACK12.elements = elements;
  // Las mismas cajas, movidas para un bloque cuyo origen está en (cx, cy, cz) del spec.
  const shiftBox = (b, cx, cy, cz) => { const m = b.m.slice(); m[3] -= cx; m[7] -= cy; m[11] -= cz; return Object.assign({}, b, { m }); };
  TRACK12.shiftBox = shiftBox;

  // ---- Vías que se unen solas ----
  // Formas: 'L0' recta de norte a sur (z), 'L1' de este a oeste (x), 'Cd' esquina entre los lados d y d + 1 (de DIR_XZ),
  // 'Sd' cuesta que sube hacia el lado d.
  const DYN = {};
  DYN.L0 = { kind: 'line', a: [0.5, 0, 0], b: [0.5, 0, 1] };
  DYN.L1 = { kind: 'line', a: [0, 0, 0.5], b: [1, 0, 0.5] };
  for (let d = 0; d < 4; d++) {
    const e = (d + 1) % 4, [ax, az] = edge(d), [bx, bz] = edge(e);
    const cx = 0.5 + (DIR_XZ[d][0] + DIR_XZ[e][0]) * 0.5, cz = 0.5 + (DIR_XZ[d][1] + DIR_XZ[e][1]) * 0.5;
    let a0 = Math.atan2(az - cz, ax - cx), a1 = Math.atan2(bz - cz, bx - cx);
    while (a1 - a0 > Math.PI) a1 -= 2 * Math.PI;
    while (a0 - a1 > Math.PI) a1 += 2 * Math.PI;
    DYN['C' + d] = { kind: 'arc', cx, cz, r: 0.5, a0, a1, y: 0, bank: 0 };
    const [lx, lz] = edge((d + 2) % 4), [hx, hz] = edge(d);
    DYN['S' + d] = { kind: 'line', a: [lx, 0, lz], b: [hx, 1, hz] };
  }
  TRACK12.DYN = DYN;

  const railDef = (id) => { const d = BLOCKS[id]; return d && d.rail ? d.rail : null; };
  const kitDef = (id) => { const d = BLOCKS[id]; return d && d.trackKit ? d.trackKit : null; };
  TRACK12.isTrack = (id) => !!(railDef(id) || kitDef(id));

  // Los tramos de curva o cuesta de un clic: KITS[k] = { spec(q): spec con el origen en su celda de salida, cells[q]:
  // [[dx, dz, id]...] }. Cada celda sabe su tramo entero (trackKit: { k, q, dx, dz }).
  TRACK12.KITS = [];
  // (dy: en las cuestas empinadas, el tramo ocupa celdas una encima de otra; dy, la altura de esta sobre la de abajo.)
  const kitSpecAt = (kd, x, y, z) => moveSpec(TRACK12.KITS[kd.k].spec(kd.q), x - kd.dx, y - (kd.dy || 0), z - kd.dz);
  TRACK12.kitSpecAt = kitSpecAt;
  // ¿El tramo de la celda (x, y, z) (una pieza de curva o cuesta) acaba en el punto (ex, eh, ez)? eh: la altura.
  const kitEndAt = (kd, x, y, z, ex, eh, ez) => {
    const s = kitSpecAt(kd, x, y, z), o = TRACK12.KITS[kd.k].other, s2 = o !== undefined ? kitSpecAt(Object.assign({}, kd, { k: o }), x, y, z) : null;   // (un desvío amplio: también el ramal)
    return [at(s, 0), at(s, 1), ...(s2 ? [at(s2, 1)] : [])].some((p) => Math.abs(p[0] - ex) < 0.01 && Math.abs(p[2] - ez) < 0.01 && Math.abs(p[1] - eh) < 0.01);
  };
  TRACK12.kitEndAt = kitEndAt;

  // Cómo se une la vía de (x, y, z) hacia el lado d: 'flat' (con otra a su altura o con una que sube desde abajo hacia
  // ella), 'up' (con una un bloque más arriba: aquí, cuesta) o null.
  const link = (get, x, y, z, d) => {
    const [dx, dz] = DIR_XZ[d], [ex, ez] = edge(d), X = x + dx, Z = z + dz, px = x + ex, pz = z + ez;
    let id = get(X, y, Z), k;
    if (railDef(id)) return 'flat';
    if ((k = kitDef(id)) && kitEndAt(k, X, y, Z, px, y, pz)) return 'flat';
    id = get(X, y + 1, Z);
    if (railDef(id)) return 'up';
    if ((k = kitDef(id)) && kitEndAt(k, X, y + 1, Z, px, y + 1, pz)) return 'up';
    id = get(X, y - 1, Z);
    if (railDef(id)) return 'flat';
    if ((k = kitDef(id)) && kitEndAt(k, X, y - 1, Z, px, y, pz)) return 'flat';
    return null;
  };
  // La forma de la vía de (x, y, z) según lo que tiene alrededor. Si puede ir de varias maneras (un cruce), recta en el
  // sentido en que se puso (rail.axis: 0, de norte a sur; 1, de este a oeste).
  const shapeKey = (get, x, y, z, id) => {
    const rd = railDef(id), pref = rd ? rd.axis : 0, c = [0, 1, 2, 3].map((d) => link(get, x, y, z, d));
    if (rd && rd.sw) {
      // Desvío: recto (de la entrada, detrás de quien lo puso, hacia delante) o, cambiado, curva de la entrada al ramal
      // de un lado (el de la derecha si hay vía a los dos).
      const f = rd.sw.f, t = (f + 2) % 4;
      if (rd.sw.on) for (const l of [(f + 1) % 4, (f + 3) % 4]) if (c[l] === 'flat') return 'C' + (l === (t + 1) % 4 ? t : l);
      return 'L' + (f & 1);
    }
    const ups = [0, 1, 2, 3].filter((d) => c[d] === 'up');
    if (ups.length) { const d = ups.find((u) => c[(u + 2) % 4] === 'flat'); return 'S' + (d !== undefined ? d : ups[0]); }
    const has = (d) => c[d] === 'flat', axis = (a) => (a === 0 ? has(0) && has(2) : has(1) && has(3));
    if (axis(pref)) return 'L' + pref;
    if (axis(1 - pref)) return 'L' + (1 - pref);
    for (let d = 0; d < 4; d++) if (has(d) && has((d + 1) % 4)) return 'C' + d;
    for (let d = 0; d < 4; d++) if (has(d)) return 'L' + (d & 1);
    return 'L' + pref;
  };
  TRACK12.shapeKey = shapeKey;

  // El tramo (spec en coordenadas del mundo) de la vía de (x, y, z), o null.
  TRACK12.specAt = (get, x, y, z) => {
    const id = get(x, y, z), k = kitDef(id);
    if (k) return kitSpecAt(k, x, y, z);
    if (!railDef(id)) return null;
    return moveSpec(DYN[shapeKey(get, x, y, z, id)], x, y, z);
  };
}

// ---------- Vías: bloques ----------
const RAIL12 = {};
{
  const T = ST12.T, sh = ST12.sh;
  const tie = T((x, y, a) => sh((x + (y >> 2)) % 5 === 0 ? [74, 50, 32] : [104, 72, 46], 0.9 + a.rand() * 0.14));
  const rail = T((x, y, a) => sh(y < 4 ? [178, 180, 186] : [104, 104, 110], 0.92 + a.rand() * 0.1));
  const tiles = { tie, rail };
  RAIL12.tiles = tiles;
  const box16 = (b) => box(b);
  // Cajas de cada forma de la vía suelta (se hacen una vez).
  const dynBoxes = {};
  for (const [k, s] of Object.entries(TRACK12.DYN)) dynBoxes[k] = TRACK12.elements(s, tiles).map(([, b]) => b);
  RAIL12.dynBoxes = dynBoxes;
  const pickFlat = [box16([0, 0, 0, 16, 2, 16])], pickSlope = [box16([0, 0, 0, 16, 8, 16])];
  const ids = newIds(2);
  for (let axis = 0; axis < 2; axis++) {
    defBlock(ids + axis, 'Vía', rail, {
      shape: 'boxes', boxes: dynBoxes['L' + axis], itemBoxes: dynBoxes.L0, solid: false, opaque: false, blocksLight: false, cullSelf: false,
      sound: 'metal', item: ids, rail: { axis },
      shapeFn: (get, x, y, z, id) => dynBoxes[TRACK12.shapeKey(get, x, y, z, id)],
      pickFn: (get, x, y, z, id) => (TRACK12.shapeKey(get, x, y, z, id)[0] === 'S' ? pickSlope : pickFlat),
      place: (c) => ids + (Math.abs(c.look.x) > Math.abs(c.look.z) ? 1 : 0),
      rotate: (id) => (id === ids ? ids + 1 : ids),
      canStay: (get, x, y, z) => !!BLOCKS[get(x, y - 1, z)].solid,
    });
  }
  RAIL12.rail = ids;

  // ---- Tramos de un clic: curvas (con y sin peralte) y cuestas suaves ----
  // Referencia (q = 0): se entra por el borde sur de la celda de salida (0, 0), yendo hacia el norte (z-).
  // Curva de radio n + 0,5: gira a la derecha (al este) y sale por el borde este de la celda (n, -n).
  // Cuesta de largo L: sube 1 hasta el borde norte de la celda (0, 1 - L).
  const BANK = 12 * Math.PI / 180;
  const arcSpec = (n, bank) => ({ kind: 'arc', cx: 1 + n, cz: 1, r: n + 0.5, a0: Math.PI, a1: 1.5 * Math.PI, y: 0, bank: bank ? BANK : 0 });
  const slopeSpec = (L) => ({ kind: 'line', a: [0.5, 0, 1], b: [0.5, 1, 1 - L] });
  const kitPick = (h) => [box16([0, 0, 0, 16, Math.max(2, Math.min(16, Math.ceil(h * 16))), 16])];
  // Hace las celdas de un tramo en sus cuatro giros. Devuelve el índice del tramo en TRACK12.KITS.
  const e0y = (s) => TRACK12.at(s, 0)[1];
  // tall: sube más de un bloque (cuesta empinada): sus piezas, cada una en la celda de su altura.
  const makeKit = (name, ref, tall) => {
    const k = TRACK12.KITS.length, K = { name, spec: (q) => TRACK12.rotSpec(ref, q), cells: [] };
    TRACK12.KITS.push(K);
    for (let q = 0; q < 4; q++) {
      const s = K.spec(q), byCell = new Map();
      // Cada pieza, en la celda donde cae su centro (y las dos de los extremos, aunque no les toque nada).
      const H = tall ? Math.round(Math.max(e0y(s), TRACK12.at(s, 1)[1])) : 1, cyOf = (y) => (tall ? Math.max(0, Math.min(H - 1, Math.floor(y))) : 0);
      const put = (cx, cz, cy = 0) => { const key = cx + ',' + cz + (cy ? ',' + cy : ''); if (!byCell.has(key)) byCell.set(key, { cx, cz, cy, boxes: [], top: 0 }); return byCell.get(key); };
      const e0 = TRACK12.at(s, 0), e1 = TRACK12.at(s, 1), f0 = TRACK12.frame(s, 0.001), f1 = TRACK12.frame(s, 0.999);
      put(Math.floor(e0[0] + f0.t[0] * 0.05), Math.floor(e0[2] + f0.t[2] * 0.05), cyOf(e0[1] + f0.t[1] * 0.05));
      put(Math.floor(e1[0] - f1.t[0] * 0.05), Math.floor(e1[2] - f1.t[2] * 0.05), cyOf(e1[1] - f1.t[1] * 0.05));
      for (const [c, b] of TRACK12.elements(s, tiles)) {
        // (Las empinadas, en una sola columna: las traviesas de abajo asoman un poco por detrás.)
        const cell = tall ? put(Math.floor(e0[0] + f0.t[0] * 0.05), Math.floor(e0[2] + f0.t[2] * 0.05), cyOf(c[1])) : put(Math.floor(c[0]), Math.floor(c[2]));
        cell.boxes.push(TRACK12.shiftBox(b, cell.cx, cell.cy, cell.cz));
        cell.top = Math.min(1, Math.max(cell.top, c[1] - cell.cy + 0.2));
      }
      const list = [...byCell.values()], base = newIds(list.length);
      list.forEach((cell, i) => {
        defBlock(base + i, name, rail, {
          shape: 'boxes', boxes: cell.boxes, solid: false, opaque: false, blocksLight: false, cullSelf: false, sound: 'metal',
          trackKit: cell.cy ? { k, q, dx: cell.cx, dz: cell.cz, dy: cell.cy } : { k, q, dx: cell.cx, dz: cell.cz }, pickFn: ((p) => () => p)(kitPick(cell.top)),
          // (Las de encima, en las cuestas empinadas, se apoyan en la de debajo.)
          canStay: cell.cy ? () => true : (get, x, y, z) => !!BLOCKS[get(x, y - 1, z)].solid,
        });
      });
      K.cells[q] = list.map((cell, i) => (cell.cy ? [cell.cx, cell.cz, base + i, cell.cy] : [cell.cx, cell.cz, base + i]));
    }
    return k;
  };
  // Celdas de un tramo puesto (para quitarlo entero): [x, y, z, id] de cada una, a partir de una de ellas.
  RAIL12.kitCells = (kd, x, y, z) => TRACK12.KITS[kd.k].cells[kd.q].map(([dx, dz, id, dy]) => [x - kd.dx + dx, y - (kd.dy || 0) + (dy || 0), z - kd.dz + dz, id]);

  // El objeto del menú: se pone de un clic, empezando en la celda donde apuntas y hacia donde miras.
  // turn: 'right' (gira a la derecha), 'left' o null (cuesta: sube hacia donde miras).
  const kitItem = (name, k, n, turn, icon) => {
    const id = cube(name, rail, {
    shape: 'boxes', boxes: icon, solid: false, opaque: false, blocksLight: false, sound: 'metal',
    kit: {
      size: turn ? (n * 2 + 2) + ' × ' + (n + 1) + ' más o menos: empieza donde apuntas y gira a la ' + (turn === 'right' ? 'derecha' : 'izquierda')
        : 'sube ' + (n > 1 ? n + ' bloques' : 'un bloque') + ', hacia donde miras, empezando donde apuntas',
      cells: (x, y, z, f) => {
        // Hacia la izquierda: la misma curva que hacia la derecha recorrida al revés (empieza por su otro extremo).
        let q = f, ox = x, oz = z;
        if (turn === 'left') { q = (f + 1) % 4; const [ex, ez] = TRACK12.rotP(n + 0.5, -n + 0.5, q); ox = x - Math.floor(ex); oz = z - Math.floor(ez); }
        return TRACK12.KITS[k].cells[q].map(([dx, dz, id, dy]) => [ox + dx, y + (dy || 0), oz + dz, id]);
      },
    },
    });
    // (Con el botón central, una pieza puesta da el tramo: el primero que se hace de los suyos, el de la derecha.)
    for (const c of TRACK12.KITS[k].cells) for (const [, , cid] of c) if (BLOCKS[cid].item === undefined) BLOCKS[cid].item = id;
    return id;
  };
  // (Icono: una esquina; la de la izquierda, al revés.)
  const cornerIcon = (bank, left) => { const C = TRACK12.DYN[left ? 'C2' : 'C1']; return bank ? TRACK12.elements(Object.assign({}, C, { bank: BANK * 1.5 }), tiles).map(([, b]) => b) : dynBoxes[left ? 'C2' : 'C1']; };
  RAIL12.curves = []; RAIL12.banked = []; RAIL12.slopes = [];
  for (const n of [1, 2, 3, 5, 7]) {
    const r = (n + 0.5).toString().replace('.', ',');
    const k = makeKit('Curva de vía de radio ' + r, arcSpec(n, false));
    RAIL12.curves.push(kitItem('Curva de vía de radio ' + r + ' a la derecha', k, n, 'right', cornerIcon(false)),
      kitItem('Curva de vía de radio ' + r + ' a la izquierda', k, n, 'left', cornerIcon(false, true)));
  }
  for (const n of [2, 3, 5, 7]) {
    const r = (n + 0.5).toString().replace('.', ',');
    const k = makeKit('Curva peraltada de radio ' + r, arcSpec(n, true));
    RAIL12.banked.push(kitItem('Curva peraltada de radio ' + r + ' a la derecha', k, n, 'right', cornerIcon(true)),
      kitItem('Curva peraltada de radio ' + r + ' a la izquierda', k, n, 'left', cornerIcon(true, true)));
  }
  for (const L of [2, 4]) {
    const k = makeKit('Cuesta suave de vía (1 en ' + L + ')', slopeSpec(L));
    RAIL12.slopes.push(kitItem('Cuesta suave de vía (sube 1 en ' + L + ')', k, 0, null, dynBoxes.S0));
  }
  // (Para las cuestas empinadas, al final del archivo: así no se mueven los ids de lo que viene detrás.)
  RAIL12.makeKit = makeKit; RAIL12.kitItem = kitItem;
  RAIL12.steepSpec = (H) => ({ kind: 'line', a: [0.5, 0, 1], b: [0.5, H, 0] });
  RAIL12.steepIcon = (H) => TRACK12.elements({ kind: 'line', a: [0.5, 0, 1], b: [0.5, 1, 1 - 1 / H] }, tiles).map(([, b]) => b);
}

// ---------- Vagoneta ----------
// Es un objeto, no un bloque: con ella en la mano, clic derecho sobre una vía y se pone una vagoneta suelta (carts.js).
{
  const T = ST12.T, sh = ST12.sh;
  RAIL12.cartTiles = {
    body: T((x, y, a) => sh((x === 0 || x === 15 || y === 0 || y === 15) ? [70, 72, 78] : (x % 5 === 2 && y % 5 === 2) ? [150, 152, 160] : [112, 114, 122], 0.9 + a.rand() * 0.12)),
    wheel: T((x, y, a) => sh(Math.hypot(x - 7.5, y - 7.5) < 3 ? [150, 150, 156] : [44, 44, 48], 0.9 + a.rand() * 0.1)),
  };
  const b = RAIL12.cartTiles.body, wh = RAIL12.cartTiles.wheel;
  // Las cajas de la vagoneta (en dieciseisavos; de lado a lado, x; a lo largo, z), para el icono y para carts.js.
  RAIL12.cartBoxes = [
    [[1, 3, 0, 15, 4, 16], b], [[0, 3, 0, 1, 12, 16], b], [[15, 3, 0, 16, 12, 16], b], [[1, 3, 0, 15, 12, 1], b], [[1, 3, 15, 15, 12, 16], b],
    [[0, 0, 2, 1, 4, 6], wh], [[15, 0, 2, 16, 4, 6], wh], [[0, 0, 10, 1, 4, 14], wh], [[15, 0, 10, 16, 4, 14], wh],
  ];
  RAIL12.cart = cube('Vagoneta', b, {
    shape: 'boxes', boxes: RAIL12.cartBoxes.map(([q, t]) => Object.assign(box(q), { t })), solid: false, opaque: false, blocksLight: false,
    sound: 'metal', cartItem: true, place: () => null,
  });
}

// ---------- Pistones ----------
// Con energía (palanca, botón, placa, sensor, cable o bloque de energía al lado) sale la cabeza y empuja lo que tiene
// delante (hasta 12 bloques seguidos); sin ella, vuelve. El pegajoso, al volver, se trae el bloque que tenga pegado.
// Lo que no es macizo (plantas, antorchas, vías...) se rompe al empujarlo; no se mueven la roca madre, la obsidiana, las
// piezas de varios bloques (puertas, camas, portones, carteles...) ni otro pistón abierto.
// Orientación: f, el lado de DIRS6 hacia el que mira la cabeza (+x, -x, +y, -y, +z, -z).
const PISTON12 = { PUSH_MAX: 12, DIRS: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] };
{
  const T = ST12.T, sh = ST12.sh;
  const stone = T((x, y, a) => sh((x === 0 || x === 15 || y === 0 || y === 15) ? [84, 84, 84] : [124, 124, 124], 0.88 + a.rand() * 0.16));
  const plank = (x, y, a) => sh(y % 4 === 0 ? [120, 92, 56] : [168, 132, 82], 0.9 + a.rand() * 0.12);
  const face = (center) => T((x, y, a) => (x >= 5 && x <= 10 && y >= 5 && y <= 10 ? sh(center, 0.92 + a.rand() * 0.1) : plank(x, y, a)));
  const faces = [face([150, 150, 158]), face([96, 168, 74])];
  const rod = T((x, y, a) => plank(x, y, a));
  // La pieza mirando arriba (+y), girada a f: (x, y, z) -> donde quede la cara de arriba mirando a f.
  const rot6 = (q, f) => {
    const [x0, y0, z0, x1, y1, z1] = q;
    switch (f) {
      case 0: return [y0, 16 - x1, z0, y1, 16 - x0, z1];
      case 1: return [16 - y1, x0, z0, 16 - y0, x1, z1];
      case 3: return [x0, 16 - y1, z0, x1, 16 - y0, z1];
      case 4: return [x0, 16 - z1, y0, x1, 16 - z0, y1];
      case 5: return [x0, z0, 16 - y1, x1, z1, 16 - y0];
      default: return q;
    }
  };
  PISTON12.rot6 = rot6;
  const bx = (q, f, t) => Object.assign(box(rot6(q, f)), { t });
  // Hacia dónde mira la cabeza al ponerlo: hacia quien lo pone (mirando muy abajo, hacia arriba; muy arriba, hacia abajo).
  const facing = (l) => (l.y < -0.75 ? 2 : l.y > 0.75 ? 3 : Math.abs(l.x) > Math.abs(l.z) ? (l.x > 0 ? 1 : 0) : (l.z > 0 ? 5 : 4));
  PISTON12.facing = facing;
  PISTON12.kinds = [];
  const TURN = [4, 5, 2, 3, 1, 0];   // al girar una copia 90°: +x -> +z -> -x -> -z; hacia arriba y hacia abajo, igual
  for (const [k, name] of [[0, 'Pistón'], [1, 'Pistón pegajoso']]) {
    const ret = newIds(6), ext = newIds(6), head = newIds(6), fc = faces[k];
    PISTON12.kinds.push({ ret, ext, head });
    for (let f = 0; f < 6; f++) {
      const [dx, dy, dz] = PISTON12.DIRS[f], info = { f, sticky: !!k, retId: ret + f, extId: ext + f, headId: head + f };
      const common = { shape: 'boxes', opaque: false, cullSelf: false, sound: 'stone', item: ret + 2, breakTime: 0.5 };
      defBlock(ret + f, name, stone, Object.assign({}, common, {
        boxes: [bx([0, 0, 0, 16, 12, 16], f, stone), bx([0, 12, 0, 16, 16, 16], f, fc)],
        piston: Object.assign({ ext: false }, info), interact: undefined,
        place: (c) => ret + facing(c.look), rotate: () => ret + TURN[f],
      }));
      defBlock(ext + f, name + ' (abierto)', stone, Object.assign({}, common, {
        boxes: [bx([0, 0, 0, 16, 12, 16], f, stone), bx([6, 12, 6, 10, 16, 10], f, rod)],
        piston: Object.assign({ ext: true }, info), rotate: () => ext + TURN[f],
        canStay: (get, x, y, z) => get(x + dx, y + dy, z + dz) === head + f,
      }));
      defBlock(head + f, 'Cabeza de ' + name.toLowerCase(), fc, Object.assign({}, common, {
        boxes: [bx([0, 12, 0, 16, 16, 16], f, fc), bx([6, 0, 6, 10, 12, 10], f, rod)],
        pistonHead: info, rotate: () => head + TURN[f],
        canStay: (get, x, y, z) => get(x - dx, y - dy, z - dz) === ext + f,
      }));
    }
  }
  PISTON12.normal = PISTON12.kinds[0].ret + 2; PISTON12.sticky = PISTON12.kinds[1].ret + 2;
  // Qué le pasa al bloque id cuando lo empuja un pistón: 'free' (sitio libre: aire o líquido), 'break' (se rompe: no es
  // macizo), 'move' (se mueve) o 'stop' (no se puede mover: el pistón no sale).
  PISTON12.push = (id) => {
    if (id === B.AIR) return 'free';
    const d = BLOCKS[id];
    if (!d || d.liquid) return 'free';
    if (id === B.BEDROCK || id === B.OBSIDIAN || d.pistonHead || (d.piston && d.piston.ext)) return 'stop';
    if (d.door || d.bed || d.big || d.bigItem || d.bigPainting || d.tallLower || d.tallUpper || d.sign || d.siege || d.ghost
      || d.kitPiece || d.trackKit || d.towerClock || d.sculpt || d.lift || d.portcullis) return 'stop';
    if (!d.solid) return 'break';
    return 'move';
  };
}

// ---------- Vía impulsora ----------
// Una vía (se une sola como las demás) con raíles dorados. Con energía (palanca, botón, placa, cable... al lado o en el
// bloque de debajo) acelera la vagoneta en el sentido en que va; si está parada, la lanza hacia el lado por el que la vía
// sigue (si un extremo está cerrado, hacia el otro). Sin energía frena la vagoneta hasta pararla: una estación.
{
  const T = ST12.T, sh = ST12.sh;
  const gold = T((x, y, a) => sh(y < 4 ? [232, 196, 84] : [150, 118, 46], 0.92 + a.rand() * 0.1));
  const tieOff = T((x, y, a) => sh((x + (y >> 2)) % 5 === 0 ? [60, 40, 26] : [84, 58, 38], 0.9 + a.rand() * 0.14));
  const tieOn = T((x, y, a) => (x >= 6 && x <= 9 ? sh([236, 54, 34], 0.92 + a.rand() * 0.1) : sh((x + (y >> 2)) % 5 === 0 ? [60, 40, 26] : [84, 58, 38], 0.9 + a.rand() * 0.14)));
  const sets = [{ tie: tieOff, rail: gold }, { tie: tieOn, rail: gold }].map((tiles) => {
    const o = {};
    for (const [k, sp] of Object.entries(TRACK12.DYN)) o[k] = TRACK12.elements(sp, tiles).map(([, b]) => b);
    return o;
  });
  const pickFlat = [box([0, 0, 0, 16, 2, 16])], pickSlope = [box([0, 0, 0, 16, 8, 16])];
  const ids = newIds(4);   // ids + axis + 2 * encendida
  for (let on = 0; on < 2; on++) for (let axis = 0; axis < 2; axis++) {
    const bx = sets[on];
    defBlock(ids + axis + 2 * on, on ? 'Vía impulsora (encendida)' : 'Vía impulsora', gold, {
      shape: 'boxes', boxes: bx['L' + axis], itemBoxes: sets[1].L0, solid: false, opaque: false, blocksLight: false, cullSelf: false,
      sound: 'metal', item: ids, rail: { axis }, boostRail: { on: !!on, off: ids + axis, onId: ids + axis + 2 },
      light: on ? 4 : 0,
      shapeFn: (get, x, y, z, id) => bx[TRACK12.shapeKey(get, x, y, z, id)],
      pickFn: (get, x, y, z, id) => (TRACK12.shapeKey(get, x, y, z, id)[0] === 'S' ? pickSlope : pickFlat),
      place: (c) => ids + (Math.abs(c.look.x) > Math.abs(c.look.z) ? 1 : 0),
      rotate: (id) => ids + 2 * on + (1 - axis),
      canStay: (get, x, y, z) => !!BLOCKS[get(x, y - 1, z)].solid,
    });
  }
  RAIL12.boost = ids;
}

// ---------- Vagoneta con TNT ----------
// Como la vagoneta, pero ya cargada con TNT (carts.js: estalla al chocar fuerte o con la mecha de una vía impulsora).
{
  const tnt = BLOCKS[B.TNT].tex, h = 3;
  RAIL12.tntCart = cube('Vagoneta con TNT', tnt[0], {
    shape: 'boxes', boxes: RAIL12.cartBoxes.map(([q, t]) => Object.assign(box(q), { t })).concat([Object.assign(box([h, 4, h, 16 - h, 14, 16 - h]), { t: tnt[0] })]),
    solid: false, opaque: false, blocksLight: false, sound: 'metal', cartItem: 'tnt', place: () => null,
  });
}

// ---------- Desvío, vía detectora y vía de descarga ----------
// Desvío (cambio de agujas): se pone mirando hacia donde sigue la vía recta; la entrada, detrás. Con energía (o con clic
// derecho, si no está conectado) cambia: la vagoneta que entra se va por el ramal de un lado. Sin energía, recto.
// Vía detectora: da energía (como una placa) mientras tiene una vagoneta encima: a un cable, una lámpara, un pistón, una
// vía impulsora o un desvío de al lado.
// Vía de descarga: la vagoneta cargada que pasa por encima deja su carga al lado de la vía (si no tiene energía: con
// energía no descarga y la deja pasar).
{
  const T = ST12.T, sh = ST12.sh;
  const steel = RAIL12.tiles.rail, wood = [[74, 50, 32], [104, 72, 46]];
  const tieWith = (mark) => T((x, y, a) => (mark(x, y) ? sh(mark(x, y), 0.92 + a.rand() * 0.1) : sh((x + (y >> 2)) % 5 === 0 ? wood[0] : wood[1], 0.9 + a.rand() * 0.14)));
  const shapes = (tiles) => { const o = {}; for (const [k, sp] of Object.entries(TRACK12.DYN)) o[k] = TRACK12.elements(sp, tiles).map(([, b]) => b); return o; };
  const pickFlat = [box([0, 0, 0, 16, 2, 16])], pickSlope = [box([0, 0, 0, 16, 8, 16])];
  const pickFn = (get, x, y, z, id) => (TRACK12.shapeKey(get, x, y, z, id)[0] === 'S' ? pickSlope : pickFlat);
  const canStay = (get, x, y, z) => !!BLOCKS[get(x, y - 1, z)].solid;
  const facing = (c) => (Math.abs(c.look.x) > Math.abs(c.look.z) ? (c.look.x > 0 ? 1 : 3) : (c.look.z > 0 ? 2 : 0));
  const common = { shape: 'boxes', solid: false, opaque: false, blocksLight: false, cullSelf: false, sound: 'metal', pickFn, canStay };

  // Desvío: ids + f + 4 * cambiado.
  {
    const sets = [tieWith((x) => (x >= 6 && x <= 9 ? [220, 220, 220] : null)), tieWith((x) => (x >= 4 && x <= 11 ? [236, 140, 30] : null))]
      .map((tie) => shapes({ tie, rail: steel }));
    const ids = newIds(8);
    for (let on = 0; on < 2; on++) for (let f = 0; f < 4; f++) {
      const bx = sets[on];
      defBlock(ids + f + 4 * on, on ? 'Desvío (cambiado)' : 'Desvío', steel, Object.assign({}, common, {
        boxes: bx['L' + (f & 1)], itemBoxes: sets[1].C0, item: ids, rail: { axis: f & 1, sw: { f, on: !!on } },
        railSwitch: { on: !!on, off: ids + f, onId: ids + f + 4 }, interact: 'switch', switchTo: ids + f + 4 * (1 - on),
        shapeFn: (get, x, y, z, id) => bx[TRACK12.shapeKey(get, x, y, z, id)],
        place: (c) => ids + facing(c),
        rotate: (id) => ids + 4 * on + (f + 1) % 4,
      }));
    }
    RAIL12.switchRail = ids;
  }
  // Vía detectora: ids + axis + 2 * con vagoneta.
  {
    const sets = [tieWith((x, y) => (x >= 5 && x <= 10 && y >= 4 && y <= 11 ? [96, 96, 100] : null)), tieWith((x, y) => (x >= 5 && x <= 10 && y >= 4 && y <= 11 ? [236, 54, 34] : null))]
      .map((tie) => shapes({ tie, rail: steel }));
    const ids = newIds(4);
    for (let on = 0; on < 2; on++) for (let axis = 0; axis < 2; axis++) {
      const bx = sets[on];
      defBlock(ids + axis + 2 * on, on ? 'Vía detectora (con vagoneta)' : 'Vía detectora', steel, Object.assign({}, common, {
        boxes: bx['L' + axis], itemBoxes: sets[1].L0, item: ids, rail: { axis }, light: on ? 3 : 0,
        detectorRail: { on: !!on, off: ids + axis, onId: ids + axis + 2 }, power: { on: !!on, kind: 'detector' },
        shapeFn: (get, x, y, z, id) => bx[TRACK12.shapeKey(get, x, y, z, id)],
        place: (c) => ids + (Math.abs(c.look.x) > Math.abs(c.look.z) ? 1 : 0),
        rotate: () => ids + 2 * on + (1 - axis),
      }));
    }
    RAIL12.detector = ids;
  }
  // Vía de descarga: ids + axis.
  {
    const bx = shapes({ tie: tieWith((x, y) => (x >= 3 && x <= 12 ? (((x + y) >> 1) % 2 ? [230, 190, 40] : [30, 30, 30]) : null)), rail: steel });
    const ids = newIds(2);
    for (let axis = 0; axis < 2; axis++) {
      defBlock(ids + axis, 'Vía de descarga', steel, Object.assign({}, common, {
        boxes: bx['L' + axis], itemBoxes: bx.L0, item: ids, rail: { axis }, unloadRail: true,
        shapeFn: (get, x, y, z, id) => bx[TRACK12.shapeKey(get, x, y, z, id)],
        place: (c) => ids + (Math.abs(c.look.x) > Math.abs(c.look.z) ? 1 : 0),
        rotate: () => ids + (1 - axis),
      }));
    }
    RAIL12.unload = ids;
  }
}

// ---------- Vagoneta de carga ----------
// Lleva hasta 9 bloques (carts.js: CART.bigLoad). Ctrl + clic derecho con un bloque en la mano: lo carga; con otra cosa
// (o llena), descarga el último. Una vía de descarga la vacía entera.
{
  const plank = BLOCKS[B.PLANKS].tex[0];
  RAIL12.bigCart = cube('Vagoneta de carga', plank, {
    shape: 'boxes', boxes: RAIL12.cartBoxes.map(([q, t]) => Object.assign(box(q), { t })).concat([[0, 12, 0, 1, 14, 16], [15, 12, 0, 16, 14, 16], [1, 12, 0, 15, 14, 1], [1, 12, 15, 15, 14, 16]].map((q) => Object.assign(box(q), { t: plank }))),
    solid: false, opaque: false, blocksLight: false, sound: 'metal', cartItem: 'big', place: () => null,
  });
}

// ---------- Locomotora y vagoneta cañón ----------
// Locomotora (carts.js: loco): con motor; tira del tren. Vagoneta cañón (carts.js: cannon): yendo en ella, dispara hacia
// donde miras. Sus cajas (en dieciseisavos; de lado a lado, x; a lo largo, z; el morro de la locomotora, hacia z+).
{
  const T = ST12.T, sh = ST12.sh, wh = RAIL12.cartTiles.wheel;
  const green = T((x, y, a) => sh((x === 0 || x === 15 || y === 0 || y === 15) ? [24, 64, 40] : [40, 104, 64], 0.9 + a.rand() * 0.12));
  const black = T((x, y, a) => sh((y % 6 === 0) ? [70, 70, 74] : [34, 34, 38], 0.9 + a.rand() * 0.12));
  const brass = T((x, y, a) => sh([196, 156, 64], 0.88 + a.rand() * 0.14));
  const red = T((x, y, a) => sh([150, 34, 28], 0.9 + a.rand() * 0.12));
  const lamp = T((x, y, a) => sh([255, 236, 160], 0.95 + a.rand() * 0.05));
  const wheels = [[[0, 0, 2, 1, 4, 6], wh], [[15, 0, 2, 16, 4, 6], wh], [[0, 0, 10, 1, 4, 14], wh], [[15, 0, 10, 16, 4, 14], wh]];
  RAIL12.locoBoxes = [
    [[1, 3, 0, 15, 5, 16], red],                                   // bastidor
    [[1, 5, 0, 15, 15, 6], green], [[0, 15, -1, 16, 16, 7], black], // cabina y techo
    [[3, 5, 6, 13, 12, 16], black], [[2, 6, 7, 14, 11, 8], brass], [[2, 6, 12, 14, 11, 13], brass],   // caldera con aros
    [[6, 12, 12, 10, 19, 15], black], [[5, 18, 11, 11, 19, 16], black], // chimenea
    [[6, 7, 16, 10, 10, 16.5], lamp],                              // farol
    ...wheels,
  ];
  // (El icono: todo el modelo encogido hasta caber en el cubo, para que ninguna caja lea fuera de su textura.)
  const fit = (list) => {
    const lo = [0, 1, 2].map((a) => Math.min(0, ...list.map(([q]) => q[a]))), hi = [0, 1, 2].map((a) => Math.max(16, ...list.map(([q]) => q[a + 3])));
    const k = 16 / Math.max(...[0, 1, 2].map((a) => hi[a] - lo[a])), c = [0, 1, 2].map((a) => (16 - (hi[a] - lo[a]) * k) / 2);
    c[1] = 0;
    return list.map(([q, t]) => Object.assign(box(q.map((v, i) => c[i % 3] + (v - lo[i % 3]) * k)), { t }));
  };
  RAIL12.loco = cube('Locomotora', green, {
    shape: 'boxes', boxes: fit(RAIL12.locoBoxes), solid: false, opaque: false, blocksLight: false, sound: 'metal', cartItem: 'loco', place: () => null,
  });
  // Vagoneta cañón: la vagoneta con una cureña; el tubo se dibuja aparte (carts.js) porque apunta hacia donde miras.
  const bronze = T((x, y, a) => sh([196, 140, 60], 0.88 + a.rand() * 0.14));
  const iron = T((x, y, a) => sh(y < 3 ? [92, 94, 102] : [52, 54, 60], 0.9 + a.rand() * 0.1));
  const wood = BLOCKS[B.PLANKS].tex[0];
  RAIL12.cannonBarrel = [[[-2, -2, -5, 2, 2, 19], iron], [[-3, -3, -6, 3, 3, -3], iron], [[-2.6, -2.6, 2, 2.6, 2.6, 3.5], bronze], [[-2.6, -2.6, 16.5, 2.6, 2.6, 19], bronze], [[-1.2, -1.2, 19, 1.2, 1.2, 19.1], black]];
  RAIL12.cannonBoxes = RAIL12.cartBoxes.concat([[[3, 12, 4, 13, 15, 12], wood]]);
  RAIL12.cannonCart = cube('Vagoneta cañón', iron, {
    shape: 'boxes', boxes: fit(RAIL12.cannonBoxes.concat(RAIL12.cannonBarrel.map(([q, t]) => [[q[0] + 8, q[1] + 18, q[2] + 2, q[3] + 8, q[4] + 18, q[5] + 2], t]))),
    solid: false, opaque: false, blocksLight: false, sound: 'metal', cartItem: 'cannon', place: () => null,
  });
}

// ---------- Ascensor ----------
// La plataforma (lifts.js) sube y baja por un hueco: el objeto «Ascensor» se pone encima de un bloque (de 3 × 3 o de
// 2 × 2). El botón de ascensor se pone en una pared, en cada piso: al pulsarlo llama a la plataforma (la más cercana, a
// menos de 3 bloques) a ese piso.
const LIFT12 = {};
{
  const T = ST12.T, sh = ST12.sh;
  LIFT12.floor = T((x, y, a) => sh((x === 0 || y === 0 || x === 15 || y === 15) ? [70, 72, 78] : (y % 4 === 0 ? [96, 68, 40] : [140, 102, 62]), 0.9 + a.rand() * 0.12));
  LIFT12.frame = T((x, y, a) => sh((x + y) % 6 === 0 ? [120, 122, 128] : [82, 84, 90], 0.9 + a.rand() * 0.1));
  LIFT12.stripe = T((x, y, a) => sh(((x + y) >> 2) % 2 ? [230, 190, 40] : [30, 30, 30], 0.92 + a.rand() * 0.08));
  const icon = [box([0, 12, 0, 16, 16, 16]), Object.assign(box([0, 0, 0, 2, 12, 2]), { t: LIFT12.frame }), Object.assign(box([14, 0, 0, 16, 12, 2]), { t: LIFT12.frame }),
    Object.assign(box([0, 0, 14, 2, 12, 16]), { t: LIFT12.frame }), Object.assign(box([14, 0, 14, 16, 12, 16]), { t: LIFT12.frame })];
  LIFT12.big = cube('Ascensor de plataforma', LIFT12.floor, { shape: 'boxes', boxes: icon, solid: false, opaque: false, blocksLight: false, sound: 'metal', liftItem: 3, place: () => null });
  LIFT12.small = cube('Ascensor de plataforma pequeño', LIFT12.floor, { shape: 'boxes', boxes: icon, solid: false, opaque: false, blocksLight: false, sound: 'metal', liftItem: 2, place: () => null });
  // Botón: una placa en la pared con dos flechas (arriba y abajo). d: el lado de la pared (DIR_XZ).
  const panel = T((x, y, a) => {
    const up = y >= 2 && y <= 6 && Math.abs(x - 7.5) <= (y - 2) * 0.6 + 0.6, dn = y >= 9 && y <= 13 && Math.abs(x - 7.5) <= (13 - y) * 0.6 + 0.6;
    if (up || dn) return sh([250, 200, 60], 0.95 + a.rand() * 0.05);
    return sh(x === 0 || y === 0 || x === 15 || y === 15 ? [60, 62, 68] : [110, 112, 120], 0.9 + a.rand() * 0.1);
  });
  const rotB = (b, d) => { let [x0, y0, z0, x1, y1, z1] = b; for (let i = 0; i < d; i++) [x0, z0, x1, z1] = [16 - z1, x0, 16 - z0, x1]; return [x0, y0, z0, x1, y1, z1]; };
  const base = newIds(4);
  for (let d = 0; d < 4; d++) {
    defBlock(base + d, 'Botón de llamada', panel, {
      shape: 'boxes', boxes: [box(rotB([4, 3, 0, 12, 13, 1.5], d))], solid: false, opaque: false, blocksLight: false, cullSelf: false, flatIcon: true,
      item: base, interact: 'liftCall', liftCall: { wall: d }, sound: 'metal',
      place: (c) => (c.n[1] === 0 ? base + dirIndex(-c.n[0], -c.n[2]) : null),
      canStay: (get, x, y, z, id) => { const [dx, dz] = DIR_XZ[(id - base) & 3]; return !!BLOCKS[get(x + dx, y, z + dz)].opaque; },
      rotate: (id) => base + (((id - base) & 3) + 1) % 4,
    });
  }
  LIFT12.button = base;
}

// ---------- Puertas lógicas ----------
// Un chip plano con una flecha: la salida, delante (hacia donde mirabas al ponerla); da energía solo a la celda de
// delante (Game.powered: power.out), así no se la devuelve a sus entradas. Entradas: a los lados (Y, O, O exclusiva) o
// detrás (NO). Cambia un poco después que sus entradas (Game.updatePower: logicGate): una NO con su salida unida a su
// entrada hace un reloj que parpadea.
const LOGIC12 = {};
{
  const T = ST12.T;
  const FONT = {
    Y: ['101', '101', '010', '010', '010'], O: ['111', '101', '101', '101', '111'], N: ['1001', '1101', '1011', '1001', '1001'], X: ['101', '101', '010', '101', '101'],
  };
  // El dibujo de arriba, sin girar (la flecha hacia arriba de la imagen: el norte): true si el píxel es de la marca.
  const mark = (label) => {
    const m = Array.from({ length: 16 }, () => new Array(16).fill(0));
    // flecha: filas 1 a 4
    for (let y = 1; y <= 4; y++) for (let x = 8 - y; x <= 7 + y; x++) m[y][x] = 2;
    for (let y = 5; y <= 6; y++) for (let x = 7; x <= 8; x++) m[y][x] = 2;
    const glyphs = label.split('').map((ch) => FONT[ch]), width = glyphs.reduce((a, g) => a + g[0].length, 0) + glyphs.length - 1;
    let x0 = Math.floor((16 - width) / 2);
    for (const g of glyphs) { for (let r = 0; r < 5; r++) for (let c = 0; c < g[r].length; c++) if (g[r][c] === '1') m[9 + r][x0 + c] = 1; x0 += g[0].length + 1; }
    return m;
  };
  // Girado f cuartos de vuelta en el sentido de las agujas (el norte pasa a ser el este).
  const at = (m, x, y, f) => { let u = x, v = y; for (let i = 0; i < f; i++) [u, v] = [v, 15 - u]; return m[v][u]; };
  const kinds = [['Y', 'Y', (l, r) => l && r], ['O', 'O', (l, r, b) => l || r || b], ['NO', 'NO', (l, r, b) => !b], ['O exclusiva', 'OX', (l, r) => l !== r]];
  const side = T((x, y, a) => ST12.sh(y < 3 ? [90, 90, 96] : [70, 70, 76], 0.9 + a.rand() * 0.1));
  LOGIC12.items = [];
  kinds.forEach(([name, label, fn], k) => {
    const m = mark(label), base = newIds(8);   // base + f + 4 * encendida
    for (let on = 0; on < 2; on++) for (let f = 0; f < 4; f++) {
      const top = T((x, y, a) => {
        const v = at(m, x, y, f), n = 0.92 + a.rand() * 0.08;
        if (v === 2) return ST12.sh(on ? [255, 60, 40] : [120, 30, 26], n);
        if (v === 1) return ST12.sh(on ? [255, 220, 200] : [215, 215, 220], n);
        if (x === 0 || y === 0 || x === 15 || y === 15) return ST12.sh([60, 60, 66], n);
        return ST12.sh([96, 96, 104], n);
      });
      defBlock(base + f + 4 * on, 'Puerta lógica ' + name, { top, bottom: side, side }, {
        shape: 'boxes', boxes: [box([0, 0, 0, 16, 3, 16])], solid: false, opaque: false, blocksLight: false, cullSelf: false, sound: 'stone',
        item: base, light: on ? 3 : 0, power: { on: !!on, kind: 'logic', out: f },
        logicGate: { f, on: !!on, fn, off: base + f, onId: base + f + 4 },
        place: (c) => base + (Math.abs(c.look.x) > Math.abs(c.look.z) ? (c.look.x > 0 ? 1 : 3) : (c.look.z > 0 ? 2 : 0)),
        rotate: () => base + 4 * on + (f + 1) % 4,
        canStay: (get, x, y, z) => !!BLOCKS[get(x, y - 1, z)].solid,
      });
    }
    LOGIC12.items.push(base);
  });
}

// ---------- Menú ----------
INVENTORY_TABS.push({ name: 'Vías', groups: [
  { name: 'Vías y vagonetas', items: [RAIL12.rail, RAIL12.boost, RAIL12.switchRail, RAIL12.detector, RAIL12.unload, RAIL12.cart, RAIL12.loco, RAIL12.bigCart, RAIL12.tntCart, RAIL12.cannonCart, ...RAIL12.slopes] },
  { name: 'Curvas', items: RAIL12.curves },
  { name: 'Curvas peraltadas', items: RAIL12.banked },
], items: [] });
INVENTORY_TABS[INVENTORY_TABS.length - 1].items = INVENTORY_TABS[INVENTORY_TABS.length - 1].groups.flatMap((g) => g.items);
ST12.add('Energía', 'Pistones', [PISTON12.normal, PISTON12.sticky]);
ST12.add('Energía', 'Puertas lógicas', LOGIC12.items);
ST12.add('Energía', 'Ascensores de plataforma', [LIFT12.big, LIFT12.small, LIFT12.button]);

// ---------- Bombas de caída libre (armas del jugador: siege.js, useWeapon con drop) ----------
// Para soltar volando: caen con la velocidad que llevas y silban al caer. Las potentes (bigR) estallan como la TNT; la
// regulable (radii) cambia de potencia con el clic derecho. Aquí, al final de todo, para no mover los ids de los
// bloques de antes (si se meten en medio, los mundos guardados se ven con otros bloques).
{
  const BLACK = [38, 38, 42];
  const t = (name, parts, w) => {
    const id = defineModel(name, parts, { round: true, solid: false, noWet: true, place: () => null, sound: 'metal' });
    BLOCKS[id].weapon = Object.assign({ name, key: id, throwIt: true }, w);
    SIEGE_WEAPONS.set(id, BLOCKS[id].weapon);
    WEAPON9.thrown.push(id);
    ST12.add('Armas', 'Arrojadizas', [id]);
  };
  // Para soltar volando (caída libre: drop): caen con la velocidad que llevas y silban al caer.
  const OLIVE = [70, 80, 58], FIN = [96, 100, 104];
  t('Bomba de caída libre', [[5, 3, 5, 11, 12, 11, OLIVE], [6, 1, 6, 10, 3, 10, OLIVE], [7, 0, 7, 9, 1, 9, BLACK], [6.5, 12, 6.5, 9.5, 14, 9.5, FIN], [4, 13, 7.5, 12, 16, 8.5, FIN], [7.5, 13, 4, 8.5, 16, 12, FIN], [5, 8, 5, 11, 9, 11, [190, 160, 60]]],
    { drop: true, speed: 0, wait: 1.5, ammo: 'bombacaida', gravity: 26, blast: 3.2, danger: true });
  t('Bombas de racimo', [[2, 2, 2, 7, 10, 7, OLIVE], [9, 2, 2, 14, 10, 7, OLIVE], [5.5, 2, 9, 10.5, 10, 14, OLIVE], [2, 10, 4, 7, 12, 5, FIN], [9, 10, 4, 14, 12, 5, FIN], [5.5, 10, 11, 10.5, 12, 12, FIN], [1, 6, 1, 15, 7, 15, [120, 90, 50]]],
    { drop: true, speed: 0, wait: 2, ammo: 'racimo', gravity: 26, blast: 1.5, count: 6, spread: 0.12, danger: true });
  // Más potentes (estallan como la TNT: bigR, radio en bloques). La regulable: con el clic derecho se elige la potencia.
  const RED = [170, 40, 34], ORANGE = [200, 110, 40];
  t('Bomba de dinamita', [[5, 3, 5, 11, 12, 11, RED], [6, 1, 6, 10, 3, 10, RED], [6.5, 12, 6.5, 9.5, 14, 9.5, FIN], [4, 13, 7.5, 12, 16, 8.5, FIN], [7.5, 13, 4, 8.5, 16, 12, FIN], [4.8, 6, 4.8, 11.2, 7, 11.2, [230, 220, 200]]],
    { drop: true, speed: 0, wait: 2, ammo: 'bombagrande', gravity: 26, bigR: 6, danger: true });
  t('Bomba pesada', [[4, 2, 4, 12, 13, 12, OLIVE], [5, 0, 5, 11, 2, 11, OLIVE], [6, 13, 6, 10, 15, 10, FIN], [2, 14, 7.5, 14, 16, 8.5, FIN], [7.5, 14, 2, 8.5, 16, 14, FIN], [3.8, 9, 3.8, 12.2, 10, 12.2, [190, 160, 60]], [3.8, 5, 3.8, 12.2, 6, 12.2, [190, 160, 60]]],
    { drop: true, speed: 0, wait: 3, ammo: 'bombagrande', gravity: 26, bigR: 10, danger: true });
  t('Bomba regulable', [[4, 2, 4, 12, 13, 12, BLACK], [5, 0, 5, 11, 2, 11, BLACK], [6, 13, 6, 10, 15, 10, FIN], [2, 14, 7.5, 14, 16, 8.5, FIN], [7.5, 14, 2, 8.5, 16, 14, FIN], [3.8, 7, 3.8, 12.2, 9, 12.2, [230, 190, 40]], [7, 10, 3.5, 9, 12, 4, [220, 60, 40]]],
    { drop: true, speed: 0, wait: 3, ammo: 'bombagrande', gravity: 26, bigR: 8, radii: [3, 5, 8, 12, 16, 24, 32, 48, 64], danger: true });
  t('Bomba incendiaria de caída', [[5, 3, 5, 11, 12, 11, ORANGE], [6, 1, 6, 10, 3, 10, ORANGE], [6.5, 12, 6.5, 9.5, 14, 9.5, FIN], [4, 13, 7.5, 12, 16, 8.5, FIN], [7.5, 13, 4, 8.5, 16, 12, FIN], [5, 8, 5, 11, 9, 11, RED]],
    { drop: true, speed: 0, wait: 2, ammo: 'bombafuego', gravity: 26, bigR: 4, danger: true });
}

// ---------- Cuestas empinadas de vía (las de vías y vagonetas, arriba): suben 2 o 4 bloques en uno ----------
// Lo contrario de las suaves: el tramo ocupa una columna de celdas, una encima de otra (trackKit.dy). Aquí, al final,
// para no mover los ids de los bloques de antes.
{
  const add = [];
  for (const H of [2, 4]) {
    const k = RAIL12.makeKit('Cuesta empinada de vía (' + H + ' en 1)', RAIL12.steepSpec(H), true);
    // (Andando no se sube: se trepa, como una escalera de mano. Player.checkLiquids: climbRamp.)
    for (const c of TRACK12.KITS[k].cells) for (const [, , cid] of c) BLOCKS[cid].climbRamp = true;
    add.push(RAIL12.kitItem('Cuesta empinada de vía (sube ' + H + ' en 1)', k, H, null, RAIL12.steepIcon(H)));
  }
  RAIL12.slopes.push(...add);
  ST12.add('Vías', 'Vías y vagonetas', add);
}

// ---------- Automatismos de energía (Game.updateAutos): temporizador, sensor de presencia y programador horario ----------
// Fuentes de energía que se encienden solas, como los sensores de día y de noche: dan energía a lo de al lado y a los
// cables (lámparas, puertas, trampillas, pistones, campanas...). Su ajuste se guarda en la capa de formas
// (world.shape: el índice en auto.codes) y se cambia con el clic derecho. Aquí, al final, para no mover los ids de antes.
const AUTO12 = { items: [] };
{
  const T = ST12.T, sh = ST12.sh;
  const side = T((x, y, a) => sh(y < 3 ? [96, 96, 102] : [72, 72, 78], 0.9 + a.rand() * 0.1));
  const rim = (x, y) => x === 0 || y === 0 || x === 15 || y === 15;
  const make = (name, kind, codes, draw) => {
    const base = newIds(2);
    for (let on = 0; on < 2; on++) {
      const top = T((x, y, a) => (rim(x, y) ? sh([58, 58, 64], 0.95) : draw(x, y, !!on, 0.92 + a.rand() * 0.08)));
      defBlock(base + on, name, { top, bottom: side, side }, {
        shape: 'boxes', boxes: [box([0, 0, 0, 16, 4, 16])], opaque: false, blocksLight: false, cullSelf: false, sound: 'metal',
        item: base, light: on ? 3 : 0, power: { on: !!on, kind: 'auto' }, auto: { kind, base, codes }, interact: 'auto',
      });
    }
    AUTO12.items.push(base);
    return base;
  };
  const GLOW = [255, 70, 40], DIM = [110, 34, 28];
  // Temporizador: una esfera con su aguja; da un pulso (medio segundo) cada tantos segundos.
  AUTO12.timerSecs = [1, 2, 3, 5, 10, 20, 30, 60];
  AUTO12.timer = make('Temporizador', 'timer', AUTO12.timerSecs.length, (x, y, on, n) => {
    const d = Math.hypot(x - 7.5, y - 7.5);
    if (d < 1.2) return sh(on ? GLOW : DIM, n);
    if (x === 7 || x === 8) { if (y >= 3 && y < 8) return sh([30, 30, 34], n); }
    if (d > 5.2 && d < 6.4) return sh([210, 210, 200], n);
    return sh(d < 5.2 ? [235, 232, 220] : [96, 96, 104], n);
  });
  // Sensor de presencia: un ojo; se enciende si hay alguien (jugador o animal) cerca.
  AUTO12.presenceR = [2, 3, 5, 8, 12];
  AUTO12.presence = make('Sensor de presencia', 'presence', AUTO12.presenceR.length, (x, y, on, n) => {
    const e = Math.abs(y - 7.5) < 4.5 - Math.abs(x - 7.5) * 0.55, d = Math.hypot(x - 7.5, y - 7.5);
    if (d < 1.6) return sh([20, 20, 24], n);
    if (d < 3) return sh(on ? GLOW : [70, 110, 150], n);
    return sh(e ? [235, 235, 230] : [96, 96, 104], n);
  });
  // Programador horario: un reloj con sol; da energía desde una hora del juego, durante unas horas.
  // Código: hora + 24 · (duración: índice en AUTO12.hourDur).
  AUTO12.hourDur = [1, 2, 4, 8, 12];
  AUTO12.hour = make('Programador horario', 'hour', 24 * AUTO12.hourDur.length, (x, y, on, n) => {
    const d = Math.hypot(x - 7.5, y - 7.5);
    if (d < 2.2) return sh(on ? [255, 200, 40] : [150, 120, 40], n);
    if (d > 5 && d < 6.3 && (Math.round(Math.atan2(y - 7.5, x - 7.5) / (Math.PI / 6)) % 1 === 0) && ((x + y) % 2 === 0)) return sh([40, 40, 46], n);
    return sh(d < 6.3 ? [225, 225, 215] : [96, 96, 104], n);
  });
  ST12.add('Energía', 'Automatismos', AUTO12.items);
}

// ---------- Andar por las vías (World.collisionBoxes) ----------
// Las vías no son macizas (las vagonetas las siguen por su cuenta), pero se pisan: un suelo a la altura de los raíles
// que sigue la vía. En las cuestas, una rampa de escalones finos (de cuarto de bloque): las de 45° y las suaves se suben
// andando; las empinadas (2 y 4 en 1) frenan como una pared. Cajas en cuartos de bloque, según dónde pasa la vía por la
// celda (en las curvas, solo por donde va la vía, no la celda entera).
{
  const cache = new Map(), N = 4, TOP = 2 / 16, WIDE = 0.36;   // (WIDE: lo ancho de la vía, a cada lado del centro)
  TRACK12.walkBoxes = (get, x, y, z, def) => {
    let key, spec, spec2 = null;
    if (def.trackKit) {
      const o = TRACK12.KITS[def.trackKit.k].other;
      key = 'k' + def.id; spec = TRACK12.kitSpecAt(def.trackKit, x, y, z);
      if (o !== undefined) spec2 = TRACK12.kitSpecAt(Object.assign({}, def.trackKit, { k: o }), x, y, z);   // (desvío amplio: los dos ramales)
    }
    else { const sk = TRACK12.shapeKey(get, x, y, z, def.id); key = def.id + ':' + sk; spec = TRACK12.moveSpec(TRACK12.DYN[sk] || TRACK12.DYN.L0, x, y, z); }
    if (cache.has(key)) return cache.get(key);
    // Puntos de la vía (relativos a la celda) y, en cada cuarto de la celda, la altura de la vía más cercana.
    const pts = [], n = Math.max(24, Math.ceil(TRACK12.lengthOf(spec) * 24));
    for (const s of spec2 ? [spec, spec2] : [spec]) for (let i = 0; i <= n; i++) { const p = TRACK12.at(s, i / n); pts.push([p[0] - x, p[1] - y, p[2] - z]); }
    const boxes = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u0 = i / N, u1 = (i + 1) / N, v0 = j / N, v1 = (j + 1) / N;
      // La altura de la vía en este cuarto: en unos cuantos puntos suyos (esquinas, bordes y centro), la del punto de la
      // vía más cercano (en horizontal), si la vía pasa a menos de WIDE; se queda con la más alta. (Antes se tomaba lo más
      // alto de alrededor, también por delante: en las cuestas, el escalón salía más alto que lo que se sube andando.)
      let h = -1;
      for (const qu of [u0, (u0 + u1) / 2, u1]) for (const qv of [v0, (v0 + v1) / 2, v1]) {
        let best = Infinity, by = 0;
        for (const [px, py, pz] of pts) { const d = (px - qu) * (px - qu) + (pz - qv) * (pz - qv); if (d < best) { best = d; by = py; } }
        if (best <= WIDE * WIDE) h = Math.max(h, by + TOP);
      }
      if (h <= 0.01) continue;
      boxes.push({ b: [u0, 0, v0, u1, Math.min(1, h), v1] });
    }
    const out = boxes.length ? boxes : null;
    if (cache.size > 2000) cache.clear();
    cache.set(key, out);
    return out;
  };
}

// ---------- Bordillos bajos ----------
// Una barandilla muy baja y maciza, de 4 dieciseisavos de alto (la mitad que una losa) y otros tantos de grueso: para
// bordear estanques, parterres y caminos. Va por un lado del bloque (hacia el que se mira al ponerla) o por el centro:
// clic derecho la pasa de un lado al centro, al lado de enfrente y otra vez al centro. Aquí, al final, para no mover los
// ids de antes. 19 estados por material (lowCurb): mask - 1 (1 a 15: por qué lados va, un bit por lado de DIR_XZ) y
// 15 + f (por el centro, viniendo del lado f).
const CURB12 = { items: [] };
{
  const H = 4, T = 4, A = 8 - T / 2, Z = 8 + T / 2;
  const opp = (d) => (d + 2) % 4;
  CURB12.idOf = (item, mask) => item + mask - 1;
  CURB12.centerOf = (item, f) => item + 15 + f;
  const curbAt = (get, x, y, z) => BLOCKS[get(x, y, z)].lowCurb;
  // Lados por los que va de verdad: los suyos y, si va por uno solo, también el de la esquina (cuando el de al lado, hacia
  // dentro, va por el lado perpendicular): así se cierra solo el borde de un estanque.
  // (c: el bordillo, por si todavía no está puesto.)
  const sidesAt = (get, x, y, z, c = curbAt(get, x, y, z)) => {
    if (!c || !c.mask) return 0;
    const f = [1, 2, 4, 8].indexOf(c.mask);
    if (f < 0) return c.mask;
    const [ix, iz] = DIR_XZ[opp(f)], n = curbAt(get, x + ix, y, z + iz);
    return n && n.mask ? c.mask | (n.mask & ((1 << ((f + 1) % 4)) | (1 << ((f + 3) % 4)))) : c.mask;
  };
  // Las cajas no se pisan (los lados x van entre los lados z): sin caras repetidas que parpadeen. inner: esquinas hacia
  // dentro, un taco en el bloque de la diagonal ([dx, dz]: hacia qué bloque vecino; o: la textura, corrida lo mismo).
  const cache = new Map();
  const sideBoxes = (mask, plugs) => {
    const key = 's' + mask + ':' + plugs.join(';');
    let out = cache.get(key);
    if (!out) {
      out = [];
      const z0 = mask & 1 ? T : 0, z1 = mask & 4 ? 16 - T : 16;
      if (mask & 1) out.push(box([0, 0, 0, 16, H, T]));
      if (mask & 4) out.push(box([0, 0, 16 - T, 16, H, 16]));
      if (mask & 2) out.push(box([16 - T, 0, z0, 16, H, z1]));
      if (mask & 8) out.push(box([0, 0, z0, T, H, z1]));
      for (const [e, f] of plugs) {
        const x0 = e === 1 ? 16 : -T, zz = f === 0 ? 0 : 16 - T;
        out.push(box([x0, 0, zz, x0 + T, H, zz + T], [e === 1 ? 16 : -16, 0, 0]));
      }
      cache.set(key, out);
    }
    return out;
  };
  const centerBoxes = (arms) => {
    let out = cache.get('c' + arms);
    if (!out) {
      out = [];
      if (arms & 10) {   // a lo largo de x, entero; los tramos de z, hasta él
        out.push(box([arms & 8 ? 0 : A, 0, A, arms & 2 ? 16 : Z, H, Z]));
        if (arms & 1) out.push(box([A, 0, 0, Z, H, A]));
        if (arms & 4) out.push(box([A, 0, Z, Z, H, 16]));
      } else out.push(box([A, 0, arms & 1 ? 0 : A, Z, H, arms & 4 ? 16 : Z]));
      cache.set('c' + arms, out);
    }
    return out;
  };
  // Por el centro: se une con los de al lado que van hacia él (dos filas paralelas, no). Solo o en una punta, recto.
  const armsAt = (get, x, y, z, f) => {
    const along = (g, d) => (g & 1) !== (d & 1);   // (el que viene del lado g corre a lo largo del otro eje)
    let arms = 0, n = 0;
    for (let d = 0; d < 4; d++) {
      const c = curbAt(get, x + DIR_XZ[d][0], y, z + DIR_XZ[d][1]);
      if (!c) continue;
      const joins = c.mask ? !!(c.mask & (1 << opp(d))) || (along(f, d) && !!(c.mask & ~(1 << d))) : along(f, d) || along(c.center, d);
      if (joins) { arms |= 1 << d; n++; }
    }
    if (n >= 2) return arms;
    return n ? arms | (arms << 2 & 15) | (arms >> 2) : f & 1 ? 5 : 10;
  };
  const shapeFn = (get, x, y, z, id) => {
    const c = BLOCKS[id].lowCurb;
    if (!c.mask) return centerBoxes(armsAt(get, x, y, z, c.center));
    const mask = sidesAt(get, x, y, z, c), plugs = [];
    // Esquina hacia dentro: el de la diagonal va por el lado que da a este tramo. El taco va en el bloque del rincón, que
    // está al lado; lo pone el tramo que va a lo largo de x. Si en ese bloque hay otro bordillo o algo macizo, nada.
    for (const s of [0, 2]) if (mask & (1 << s)) for (const e of [1, 3]) {
      if (mask & (1 << e)) continue;
      const nx = x + DIR_XZ[e][0], nz = z + DIR_XZ[s][1], side = BLOCKS[get(nx, y, z)];
      if (side.lowCurb || side.opaque) continue;
      if (sidesAt(get, nx, y, nz) & (1 << opp(e))) plugs.push([e, s]);
    }
    return sideBoxes(mask, plugs);
  };
  // Al ponerlo junto a uno que va por el centro, también por el centro (para no tener que cambiarlos uno a uno).
  CURB12.follow = (get, x, y, z, id) => {
    const d = BLOCKS[id];
    if (!d.lowCurb.mask) return id;
    let near = false;
    for (const [dx, dz] of DIR_XZ) { const c = curbAt(get, x + dx, y, z + dz); if (c) { if (c.mask) return id; near = true; } }
    return near ? CURB12.centerOf(d.item, [1, 2, 4, 8].indexOf(d.lowCurb.mask)) : id;
  };
  const turn = (m) => ((m << 1) & 15) | (m >> 3);
  for (const [mat, name] of [['Piedra', 'de piedra'], ['Piedra lisa', 'de piedra lisa'], ['Roca', 'de roca'], ['Roca musgosa', 'de roca musgosa'], ['Ladrillos de piedra', 'de ladrillo de piedra'],
    ['Piedra de catedral', 'de piedra de catedral'], ['Sillería', 'de sillería'], ['Mármol blanco', 'de mármol'], ['Arenisca', 'de arenisca'], ['Granito pulido', 'de granito pulido'],
    ['Andesita pulida', 'de andesita pulida'], ['Cuarzo liso', 'de cuarzo'], ['Ladrillos', 'de ladrillo'], ['Ladrillo viejo', 'de ladrillo viejo'], ['Ladrillos de toba', 'de ladrillo de toba'], ['Terracota', 'de terracota']]) {
    const m = BLOCKS.findIndex((d) => d && d.name === mat);
    if (m < 0) continue;
    const base = newIds(19);
    for (let st = 0; st < 19; st++) {
      const mask = st < 15 ? st + 1 : 0, f = mask ? [0, 1, 2, 3].find((d) => mask & (1 << d)) : st - 15;
      defBlock(base + st, 'Bordillo bajo ' + name, { top: BLOCKS[m].tex[2], bottom: BLOCKS[m].tex[3], side: BLOCKS[m].tex[0] }, {
        shape: 'boxes', boxes: mask ? sideBoxes(mask, []) : centerBoxes(f & 1 ? 5 : 10), opaque: false, blocksLight: false, cullSelf: false, sound: BLOCKS[m].sound || 'stone',
        item: base, lowCurb: mask ? { mask } : { mask: 0, center: f }, shapeFn, domeAt: true, paintGroup: 'curb' + base,
        interact: 'curb', curbNext: mask ? CURB12.centerOf(base, f) : CURB12.idOf(base, 1 << opp(f)),
        place: (c) => CURB12.idOf(base, 1 << dirFromLook(c.look.x, c.look.z)),
        rotate: (id) => { const k = id - base; return k < 15 ? CURB12.idOf(base, turn(k + 1)) : CURB12.centerOf(base, (k - 14) % 4); },
      });
      ST12.settle(base + st);
    }
    BLOCKS[base].itemBoxes = centerBoxes(10);
    CURB12.items.push(base);
  }
  ST12.add('Formas', 'Bordillos bajos', CURB12.items, 'Verjas y púas');
}

// ---------- Trenes y tranvía de tamaño realista (trains.js), curvas amplias y vía de tranvía ----------
// Los objetos con que se ponen los vehículos (cartItem: su clase, TRAIN en trains.js), las casillas con que se dibujan
// (TRAIN12.tiles), curvas de radio 9,5 y 12,5 y la vía embutida en adoquín. Al final, para no mover los ids de antes.
const TRAIN12 = { items: [], tram: [] };
{
  const T = ST12.T, sh = ST12.sh;
  const flat = (c, lo = 0.94, d = 0.08) => T((x, y, a) => sh(c, lo + a.rand() * d));
  const plank = (c) => T((x, y, a) => sh(c, (x % 4 === 0 ? 0.68 : 0.92) + a.rand() * 0.1));
  // Chapa: una junta fina abajo.
  const sheet = (c) => T((x, y, a) => sh(c, (y === 15 ? 0.86 : 0.96) + a.rand() * 0.05));
  const GLYPH = { 2: ['111', '001', '111', '100', '111'], 8: ['111', '101', '111', '101', '111'], E: ['111', '100', '110', '100', '111'] };
  const tiles = TRAIN12.tiles = {
    black: flat([38, 38, 42]), frame: flat([58, 58, 64]), steel: flat([150, 152, 158]), wheel: flat([70, 70, 76]), spoke: flat([176, 178, 184]), red: flat([160, 36, 30]), brass: flat([200, 160, 66]),
    roof: flat([92, 94, 98]), white: sheet([236, 230, 212]), wood: plank([134, 90, 52]), floor: plank([98, 70, 46]), seat: flat([124, 60, 40]), coal: T((x, y, a) => sh([40, 40, 44], 0.5 + a.rand() * 0.9)),
    lamp: flat([255, 238, 170], 0.98, 0.02), grille: T((x, y, a) => sh(y % 3 === 0 ? [30, 30, 34] : [84, 86, 92], 0.95 + a.rand() * 0.05)),
    sign: T((x, y) => { let on = false; '28E'.split('').forEach((ch, i) => { const u = x - 1 - i * 5, v = (y - 3) >> 1; if (u >= 0 && u < 4 && v >= 0 && v < 5) on = on || GLYPH[ch][v][Math.min(2, u)] === '1' && u < 3; }); return on ? [250, 240, 200] : [24, 24, 28]; }),
  };
  // Colores de la chapa: con una lana en la mano, Ctrl + clic derecho pinta el vehículo de su color (trains.js: paint).
  const RGB = { roja: [168, 38, 34], naranja: [226, 116, 30], amarilla: [246, 190, 36], lima: [130, 190, 50], verde: [34, 96, 60], 'verde azulado': [30, 130, 100], aguamarina: [70, 180, 160], cian: [50, 150, 180],
    azul: [36, 66, 136], índigo: [62, 50, 136], violeta: [112, 54, 146], magenta: [176, 52, 140], rosa: [226, 140, 168], negra: [44, 44, 50], gris: [120, 124, 130], blanca: [232, 232, 226] };
  TRAIN12.paints = {}; TRAIN12.wool = new Map();
  for (const [name, c] of Object.entries(RGB)) {
    TRAIN12.paints[name] = sheet(c);
    const id = BLOCKS.findIndex((d) => d && d.name === 'Lana ' + name);
    if (id > 0) TRAIN12.wool.set(id, name);
  }

  // Iconos: cada vehículo, encogido a lo que cabe en un cubo (de perfil: el largo, x).
  const P = TRAIN12.paints, t = tiles;
  const wheels = [[2, 0, 4, 5, 3, 12], [11, 0, 4, 14, 3, 12]].map((q) => [q, t.wheel]);
  const coach = (low, up, roof) => [[[0, 3, 4, 16, 7, 12], low], ...[0, 4, 8, 12, 15].map((x) => [[x, 7, 4, x + 1, 10, 12], up]), [[0, 10, 4, 16, 11, 12], up], [[0, 11, 3.5, 16, 12, 12.5], roof], ...wheels];
  const item = (kind, name, boxes) => {
    const id = cube(name, boxes[0][1], { shape: 'boxes', boxes: boxes.map(([q, tile]) => Object.assign(box(q), { t: tile })), solid: false, opaque: false, blocksLight: false, sound: 'metal', cartItem: kind, place: () => null });
    TRAIN12.items.push(id); TRAIN12[kind] = id;
    return id;
  };
  item('tranvia', 'Tranvía clásico', [...coach(P.amarilla, t.white, t.roof).slice(0, -2), [[4, 0, 4, 7, 3, 12], t.wheel], [[9, 0, 4, 12, 3, 12], t.wheel], [[7, 12, 7.5, 8, 16, 8.5], t.black], [[1, 15, 7.5, 7, 16, 8.5], t.black]]);
  item('vapor', 'Locomotora de vapor', [[[5, 4, 5, 15, 9, 11], t.black], [[0, 3, 4, 5, 11, 12], P.verde], [[0, 11, 3.5, 6, 12, 12.5], t.black], [[12, 9, 7, 14, 13, 9], t.black], [[8, 9, 7, 10, 11, 9], t.brass], [[0, 2.5, 4, 16, 4, 12], t.red], [[2, 0, 4, 5, 3, 12], t.wheel], [[6, 0, 4, 9, 3, 12], t.wheel], [[10, 0, 4, 13, 3, 12], t.wheel]]);
  item('tender', 'Ténder de carbón', [[[2, 3, 4, 14, 9, 12], P.verde], [[3, 9, 5, 13, 11, 11], t.coal], ...wheels]);
  item('diesel', 'Locomotora diésel', [[[5, 3, 5, 16, 9, 11], P.azul], [[0, 3, 4, 5, 9, 12], P.azul], [[0, 9, 4, 5, 12, 12], t.white], [[0, 12, 3.5, 6, 13, 12.5], t.roof], [[0, 2.5, 4, 16, 3.5, 12], t.brass], ...wheels]);
  item('automotor', 'Automotor', coach(P.roja, t.white, t.roof));
  item('coche', 'Coche de viajeros', coach(P.verde, P.verde, t.black));
  item('abierto', 'Vagón abierto', [[[0, 3, 4, 16, 8, 5], t.wood], [[0, 3, 11, 16, 8, 12], t.wood], [[0, 3, 5, 1, 8, 11], t.wood], [[15, 3, 5, 16, 8, 11], t.wood], [[1, 3, 5, 15, 4, 11], t.floor], ...wheels]);
  item('plataforma', 'Vagón plataforma', [[[0, 3, 4, 16, 4, 12], t.floor], ...[1, 5, 10, 14].flatMap((x) => [[[x, 4, 4, x + 1, 8, 5], t.frame], [[x, 4, 11, x + 1, 8, 12], t.frame]]), ...wheels]);
  item('cerrado', 'Vagón cerrado', [[[0, 3, 4, 16, 10, 12], t.wood], [[0, 10, 3.5, 16, 11, 12.5], t.roof], [[5, 4, 3.5, 11, 9, 12.5], P.roja], ...wheels]);
  item('cisterna', 'Vagón cisterna', [[[1, 4, 4, 15, 10, 12], t.steel], [[7, 10, 7, 9, 12, 9], t.black], [[0, 3, 4, 16, 4, 12], t.frame], ...wheels]);

  // ---- Curvas amplias (para los trenes largos) ----
  const BANK = 8 * Math.PI / 180, arc = (n, bank) => ({ kind: 'arc', cx: 1 + n, cz: 1, r: n + 0.5, a0: Math.PI, a1: 1.5 * Math.PI, y: 0, bank });
  const icon = (d) => TRACK12.elements(TRACK12.DYN[d], RAIL12.tiles).map(([, b]) => b);
  for (const n of [9, 12]) for (const bank of [0, BANK]) {
    const nm = (bank ? 'Curva peraltada de radio ' : 'Curva de vía de radio ') + n + ',5', k = RAIL12.makeKit(nm, arc(n, bank));
    ST12.add('Vías', bank ? 'Curvas peraltadas' : 'Curvas', [RAIL12.kitItem(nm + ' a la derecha', k, n, 'right', icon('C1')), RAIL12.kitItem(nm + ' a la izquierda', k, n, 'left', icon('C2'))]);
  }

  // ---- Vía de tranvía: los raíles, a ras del adoquín ----
  const H = 1.7, cobble = T((x, y, a) => { const u = (x + ((y >> 2) % 2) * 2) % 4, v = y % 4; return sh(u === 0 || v === 0 ? [74, 74, 78] : [142, 140, 134], 0.88 + a.rand() * 0.14); });
  const plate = Object.assign(box([0, 0, 0, 16, H, 16]), { t: cobble });
  // En cuesta: cada traviesa se ensancha hasta tocar la siguiente (una losa inclinada).
  const slab = (b, l) => Object.assign({}, b, { b: [-0.5, 0, -l / 2 - 0.004, 0.5, H / 16, l / 2 + 0.004], o: [-0.5, 0, -l / 2 - 0.004], t: cobble });
  const paved = (boxes, sloped, l) => (sloped ? boxes.map((b) => (b.t === RAIL12.tiles.tie ? slab(b, l) : b)) : [plate, ...boxes.filter((b) => b.t !== RAIL12.tiles.tie)]);
  const tieStep = (s) => { const L = TRACK12.lengthOf(s); return L / Math.max(1, Math.round(L * 3)); };
  const dyn = {};
  for (const [k, s] of Object.entries(TRACK12.DYN)) dyn[k] = paved(TRACK12.elements(s, RAIL12.tiles).map(([, b]) => b), k[0] === 'S', tieStep(s));
  const pickFlat = [box([0, 0, 0, 16, 2, 16])], pickSlope = [box([0, 0, 0, 16, 8, 16])];
  const ids = newIds(2);
  for (let axis = 0; axis < 2; axis++) defBlock(ids + axis, 'Vía de tranvía', cobble, {
    shape: 'boxes', boxes: dyn['L' + axis], itemBoxes: dyn.L0, solid: false, opaque: false, blocksLight: false, cullSelf: false, sound: 'stone', item: ids, rail: { axis },
    shapeFn: (get, x, y, z, id) => dyn[TRACK12.shapeKey(get, x, y, z, id)],
    pickFn: (get, x, y, z, id) => (TRACK12.shapeKey(get, x, y, z, id)[0] === 'S' ? pickSlope : pickFlat),
    place: (c) => ids + (Math.abs(c.look.x) > Math.abs(c.look.z) ? 1 : 0), rotate: (id) => (id === ids ? ids + 1 : ids),
    canStay: (get, x, y, z) => !!BLOCKS[get(x, y - 1, z)].solid,
  });
  TRAIN12.tramRail = ids; TRAIN12.tram.push(ids);
  const pave = (k, sloped, l) => { for (const cells of TRACK12.KITS[k].cells) for (const [, , id] of cells) BLOCKS[id].boxes = paved(BLOCKS[id].boxes, sloped, l); };
  for (const n of [1, 2, 3, 5]) {
    const nm = 'Curva de tranvía de radio ' + n + ',5', k = RAIL12.makeKit(nm, arc(n, 0));
    pave(k, false);
    TRAIN12.tram.push(RAIL12.kitItem(nm + ' a la derecha', k, n, 'right', dyn.C1), RAIL12.kitItem(nm + ' a la izquierda', k, n, 'left', dyn.C2));
  }
  for (const L of [2, 4]) {
    const s = { kind: 'line', a: [0.5, 0, 1], b: [0.5, 1, 1 - L] }, nm = 'Cuesta de tranvía (sube 1 en ' + L + ')', k = RAIL12.makeKit(nm.replace('sube ', ''), s);
    pave(k, true, tieStep(s));
    TRAIN12.tram.push(RAIL12.kitItem(nm, k, 0, null, dyn.S0));
  }
  TRAIN12.paving = cube('Adoquín a ras de vía', cobble, { shape: 'boxes', boxes: [plate], opaque: false, blocksLight: false, cullSelf: false, sound: 'stone', canStay: (get, x, y, z) => !!BLOCKS[get(x, y - 1, z)].solid });
  TRAIN12.tram.push(TRAIN12.paving);
  ST12.add('Vías', 'Trenes y tranvía', TRAIN12.items, 'Curvas');
  ST12.add('Vías', 'Vía de tranvía', TRAIN12.tram, 'Curvas');
}

// ---------- Desvíos amplios y catenaria (trains.js, catenary.js) ----------
// Un desvío amplio son dos tramos de un clic en las mismas celdas: el recto y el ramal. Solo uno manda (el que siguen los
// trenes): hay un juego de bloques para cada posición (turnout.alt: el mismo sitio en la otra) y cambiarlo es cambiar todas
// sus celdas. El raíl por el que no se va, oscuro; la marca de la entrada, blanca (recto) o naranja (ramal).
const CAT12 = { tall: 5 };
{
  const T = ST12.T, sh = ST12.sh, tie = RAIL12.tiles.tie, items = [];
  const dull = T((x, y, a) => sh([98, 78, 62], 0.9 + a.rand() * 0.12));
  const marks = [[232, 232, 232], [240, 140, 30]].map((c) => T((x, y, a) => sh(c, 0.94 + a.rand() * 0.06)));
  // main: el largo de lo recto; branch: el ramal (los dos salen de la celda (0, 0) hacia el norte).
  const turnout = (name, main, branch, paved) => {
    const specs = [{ kind: 'line', a: [0.5, 0, 1], b: [0.5, 0, 1 - main] }, branch], kits = [];
    for (let on = 0; on < 2; on++) {
      const k = TRACK12.KITS.length, K = { name, spec: (q) => TRACK12.rotSpec(specs[on], q), cells: [], other: k + (on ? -1 : 1) };
      TRACK12.KITS.push(K); kits.push(k);
      for (let q = 0; q < 4; q++) {
        const cells = new Map(), put = (x, z) => { const key = x + ',' + z; if (!cells.has(key)) cells.set(key, { x, z, boxes: [] }); return cells.get(key); };
        put(0, 0);
        specs.forEach((ref, which) => {
          const s = TRACK12.rotSpec(ref, q), m0 = TRACK12.rotSpec(specs[0], q);
          const e = TRACK12.at(s, 1), f = TRACK12.frame(s, 0.999); put(Math.floor(e[0] - f.t[0] * 0.05), Math.floor(e[2] - f.t[2] * 0.05));
          for (const [c, b] of TRACK12.elements(s, { tie, rail: which === on ? RAIL12.tiles.rail : dull })) {
            const cell = put(Math.floor(c[0]), Math.floor(c[2]));
            // (Las traviesas del ramal, solo donde ya se ha separado de lo recto.)
            const off = m0.a[0] === m0.b[0] ? Math.abs(c[0] - m0.a[0]) : Math.abs(c[2] - m0.a[2]), along = m0.a[0] === m0.b[0] ? Math.abs(c[2] - m0.a[2]) : Math.abs(c[0] - m0.a[0]);
            if (b.t === tie && (paved || (which && off < 0.7 && along < main))) continue;
            const n = TRACK12.shiftBox(b, cell.x, 0, cell.z);
            if (which !== on) n.m[7] -= 0.004;   // (los raíles que se cruzan, sin caras en el mismo plano)
            if (b.t === tie && cell.x === 0 && cell.z === 0) n.t = marks[on];
            cell.boxes.push(n);
          }
        });
        const list = [...cells.values()], base = newIds(list.length);
        if (paved) for (const c of list) { c.boxes.unshift(Object.assign(box([0, 0, 0, 16, 1.7, 16]), { t: BLOCKS[TRAIN12.paving].tex[0] })); if (c === list[0]) c.boxes.push(Object.assign(box([6, 1, 5, 10, 1.85, 11]), { t: marks[on] })); }
        K.cells[q] = list.map((c, i) => [c.x, c.z, base + i]);
        list.forEach((c, i) => defBlock(base + i, name, RAIL12.tiles.rail, {
          shape: 'boxes', boxes: c.boxes, solid: false, opaque: false, blocksLight: false, cullSelf: false, sound: 'metal',
          trackKit: { k, q, dx: c.x, dz: c.z }, turnout: { on: !!on }, interact: 'points', pickFn: () => pick,
          canStay: (get, x, y, z) => !!BLOCKS[get(x, y - 1, z)].solid,
          rotate: () => K.cells[(q + 1) % 4].find(([x, z]) => x === -c.z && z === c.x)[2],
        }));
      }
    }
    // En la otra posición, cada celda es la misma del otro juego.
    kits.forEach((k, on) => TRACK12.KITS[k].cells.forEach((l, q) => l.forEach(([x, z, id]) => { BLOCKS[id].turnout.alt = BLOCKS[id].switchTo = TRACK12.KITS[kits[1 - on]].cells[q].find((c) => c[0] === x && c[1] === z)[2]; })));
    return kits;
  };
  const pick = [box([0, 0, 0, 16, 2, 16])];
  const icon = (d, paved) => [...(paved ? [Object.assign(box([0, 0, 0, 16, 1.7, 16]), { t: BLOCKS[TRAIN12.paving].tex[0] })] : []), ...['L0', d].flatMap((k, i) => TRACK12.elements(TRACK12.DYN[k], RAIL12.tiles).map(([, b]) => Object.assign({}, b, { m: b.m.map((v, j) => (j === 7 && i ? v - 0.004 : v)) })).filter((b) => b.t !== tie || (!paved && !i)))];
  const ess = (W, L) => ({ kind: 'ess', a: [0.5, 0, 1], b: [0.5 + W, 0, 1 - L], rho: L * L / (6 * Math.abs(W)) });
  const arc = (n, s) => (s > 0 ? { kind: 'arc', cx: 1 + n, cz: 1, r: n + 0.5, a0: Math.PI, a1: 1.5 * Math.PI, y: 0, bank: 0 } : { kind: 'arc', cx: -n, cz: 1, r: n + 0.5, a0: 0, a1: -Math.PI / 2, y: 0, bank: 0 });
  for (const [name, main, branch, size, paved] of [
    ['Desvío amplio a vía paralela', 12, (s) => ess(3 * s, 12), '12 de largo; el ramal sale en paralelo, a 3 bloques'],
    ['Desvío amplio en curva', 8, (s) => arc(7, s), '8 × 8; el ramal es una curva de radio 7,5'],
    ['Desvío de tranvía', 4, (s) => arc(3, s), '4 × 4; el ramal es una curva de radio 3,5', true],
  ]) {
    const hands = [1, -1].map((s) => {
      const nm = name + (s > 0 ? ' a la derecha' : ' a la izquierda'), kits = turnout(nm, main, branch(s), paved);
      const id = RAIL12.kitItem(nm, kits[0], main, 'right', icon(s > 0 ? 'C1' : 'C2', paved));
      BLOCKS[id].kit.size = size + ', empezando donde apuntas y hacia donde miras';
      for (const l of TRACK12.KITS[kits[1]].cells) for (const [, , c] of l) BLOCKS[c].item = id;
      ST12.add('Vías', paved ? 'Vía de tranvía' : 'Desvíos amplios', [id], 'Curvas');
      return kits;
    });
    // El reflejo de cada uno (mirror.js): el de la otra mano, en la misma posición.
    for (let on = 0; on < 2; on++) { TRACK12.KITS[hands[0][on]].mirror = hands[1][on]; TRACK12.KITS[hands[1][on]].mirror = hands[0][on]; }
  }

  // ---- Poste de catenaria: 5 bloques de alto, de un clic; el brazo y el cable los dibuja catenary.js desde el de arriba ----
  const steel = TRAIN12.tiles.black, ids = newIds(3), stay = (get, x, y, z) => { const id = get(x, y - 1, z); return !!BLOCKS[id].solid; };
  const parts = [[[5, 0, 5, 11, 3, 11], [6, 3, 6, 10, 16, 10]], [[6.5, 0, 6.5, 9.5, 16, 9.5]], [[6.5, 0, 6.5, 9.5, 15, 9.5], [6, 15, 6, 10, 16, 10]]];
  const post = { shape: 'boxes', opaque: false, blocksLight: false, cullSelf: false, sound: 'metal', canStay: stay };
  parts.forEach((l, i) => defBlock(ids + i, 'Poste de catenaria', steel, Object.assign({}, post, { boxes: l.map((b) => Object.assign(box(b), { t: steel })) })));
  CAT12.top = ids + 2;
  CAT12.item = cube('Poste de catenaria', steel, Object.assign({}, post, { canStay: undefined, solid: false,
    boxes: [[7, 0, 7, 9, 16, 9], [6, 0, 6, 10, 1, 10], [0, 13, 7.5, 7, 14, 8.5], [0, 11, 7.7, 0.6, 13, 8.3]].map((b) => Object.assign(box(b), { t: steel })),
    kit: { size: '5 bloques de alto, a un máximo de 3 de la vía', cells: (x, y, z) => [0, 1, 1, 1, 2].map((p, i) => [x, y + i, z, ids + p]) } }));
  for (let i = 0; i < 3; i++) BLOCKS[ids + i].item = CAT12.item;
  ST12.add('Vías', 'Vía de tranvía', [CAT12.item], 'Curvas');
}

// ---------- Caras que parpadeaban ----------
// Piezas con cajas que comparten una cara en el mismo plano pero pintada distinto (herrajes sobre un marco, traviesas de las
// vías...): la tarjeta gráfica no sabe cuál poner delante y las va alternando. Aquí la de abajo se mete unas milésimas de
// bloque (STEP: no se nota) y la última que se dibuja queda delante, como estaba pensado. tools/probar-combinaciones.js lo vigila.
const FLICKER12 = { STEP: 0.004, done: new WeakMap() };
FLICKER12.fix = (bs) => {
  if (!Array.isArray(bs) || bs.length < 2) return bs;
  const known = FLICKER12.done.get(bs);
  if (known) return known;
  const n = bs.length, level = new Uint8Array(n * 6), O = [0, 0, 0], S = [1, 1, 1];
  const turned = (bx) => (bx.m ? JSON.stringify(bx.m) : '');
  let any = false;
  for (let i = n - 2; i >= 0; i--) for (let ax = 0; ax < 3; ax++) {
    const a = bs[i].b, u = (ax + 1) % 3, v = (ax + 2) % 3, gi = turned(bs[i]);
    for (const side of [0, 3]) {
      let used = 0;   // (qué capas tienen ya las de delante con las que choca)
      for (let j = i + 1; j < n; j++) {
        const b = bs[j].b;
        if (Math.abs(a[ax + side] - b[ax + side]) > 1e-6 || gi !== turned(bs[j])) continue;   // (giradas cada una a su manera: no comparten plano)
        if (Math.min(a[u + 3], b[u + 3]) - Math.max(a[u], b[u]) <= 0.01 || Math.min(a[v + 3], b[v + 3]) - Math.max(a[v], b[v]) <= 0.01) continue;
        const A = bs[i], Bx = bs[j], oa = A.o || O, ob = Bx.o || O, sa = A.s || S, sb = Bx.s || S;
        if (A.t === Bx.t && Math.abs(oa[u] - ob[u]) < 1e-6 && Math.abs(oa[v] - ob[v]) < 1e-6 && sa[u] === sb[u] && sa[v] === sb[v]) continue;   // (se pintan igual)
        used |= 1 << level[j * 6 + ax + side];
      }
      let k = 0;
      while (used & (1 << k)) k++;
      if (k) { level[i * 6 + ax + side] = k; any = true; }
    }
  }
  let out = bs;
  if (any) out = bs.map((bx, i) => {
    let b = null;
    for (let f = 0; f < 6; f++) if (level[i * 6 + f]) { b = b || bx.b.slice(); const ax = f % 3; b[f] += (f < 3 ? 1 : -1) * Math.min(level[i * 6 + f] * FLICKER12.STEP, (bx.b[ax + 3] - bx.b[ax]) * 0.3); }
    return b ? Object.assign({}, bx, { b }) : bx;
  });
  FLICKER12.done.set(bs, out); FLICKER12.done.set(out, out);
  return out;
};
for (const d of BLOCKS) {
  if (!d || d.shape !== 'boxes' || !(d.cartItem || /^(Mirador |Vía|Curva |Cuesta |Desvío|Vagoneta|Cohete )/.test(d.name))) continue;
  if (d.boxes) d.boxes = FLICKER12.fix(d.boxes);
  if (d.shapeFn) { const fn = d.shapeFn; d.shapeFn = (get, x, y, z, id, collide) => { const bs = fn(get, x, y, z, id, collide); return collide ? bs : FLICKER12.fix(bs); }; }
}

// ---------- Pueblos: Cartel de oficio (jobs.js) y mostradores ----------
// Va lo último: sus números son los siguientes a todos los de antes.
const TOWN12 = {};
{
  const tBoard = newTile((a, t) => {
    // Un tablón con marco y un escudo, una espiga y una moneda (se ven las columnas 2 a 13 y las filas 2 a 10).
    a.planks(t, [170, 128, 78]);
    for (let i = 0; i < 16; i++) for (const [x, y] of [[i, 2], [i, 10], [2, i], [13, i]]) a.px(t, x, y, [92, 62, 36]);
    for (let y = 0; y < 6; y++) for (let x = 0; x < 3; x++) if (y < 5 || x === 1) a.px(t, 3 + x, 3 + y, x === 1 || y === 2 ? [236, 226, 190] : [166, 44, 40]);
    for (let y = 0; y < 7; y++) { a.px(t, 8, 3 + y, [120, 140, 50]); if (y < 4) { a.px(t, 8, 3 + y, [214, 176, 60]); a.px(t, 7, 3 + y, y % 2 ? [240, 208, 96] : [186, 140, 40]); a.px(t, 9, 3 + y, y % 2 ? [186, 140, 40] : [240, 208, 96]); } }
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) a.px(t, 10 + x, 5 + y, x === 1 && y === 1 ? [176, 130, 30] : [244, 206, 74]);
  });
  const B12 = ST12.box, wood = T.PLANKS, sound = 'wood';
  TOWN12.jobSign = newIds(1);
  defBlock(TOWN12.jobSign, 'Cartel de oficio', wood, {
    shape: 'boxes', boxes: [B12([6.5, 0, 6.5, 9.5, 5, 9.5], T.LOG_SIDE), B12([2, 5, 2, 14, 14, 14], tBoard), B12([1, 14, 1, 15, 16, 15], T.LOG_SIDE)],
    solid: true, opaque: false, blocksLight: false, cullSelf: false, interact: 'job', jobSign: true, sound, canStay: (get, x, y, z) => solidBelow(get, x, y, z),
  });
  const tMarble = newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.sh([232, 230, 224], (x * 3 + y * 5) % 23 < 2 ? 0.86 : 0.97 + ((x * 7 + y * 11) % 5) * 0.01)); });
  const tFront = newTile((a, t) => { a.planks(t, [88, 60, 40]); for (let y = 3; y < 14; y++) for (let x = 1; x < 15; x++) if (x % 7 === 1 || x % 7 === 6 || y === 3 || y === 13) a.px(t, x, y, [62, 40, 26]); });
  TOWN12.desks = [['madera', wood, T.LOG_SIDE], ['mármol', tMarble, tFront]].map(([name, top, body]) => {
    const id = newIds(1);
    defBlock(id, 'Mostrador de ' + name, top, { shape: 'boxes', boxes: [B12([0.4, 0, 0.4, 15.6, 14, 15.6], body), B12([0, 14, 0, 16, 16, 16], top)], solid: true, opaque: false, blocksLight: false, cullSelf: false, sound });
    return id;
  });
  // En el inventario: el grupo Oficios (pestaña Vida) junta lo que sirve para trabajar, aunque también esté en su sitio de siempre; y los
  // mostradores, además, en Muebles.
  const named = (names) => names.map((n) => BLOCKS.findIndex((d) => d && d.name === n)).filter((id) => id > 0);
  const group = (tab, name, ids) => { const t = INVENTORY_TABS.find((q) => q.name === tab); t.groups.push({ name, items: ids }); t.items = t.groups.flatMap((g) => g.items); };
  group('Vida', 'Oficios', [TOWN12.jobSign, ...TOWN12.desks, ...named(['Encimera de cocina', 'Trigo', 'Lavanda', 'Girasol', 'Calabaza', 'Sandía', 'Arbusto de bayas', 'Caña de azúcar',
    'Yunque', 'Fragua', 'Horno de leña', 'Muela de afilar', 'Tonel con grifo', 'Mesa de taberna de roble', 'Banco de taberna', 'Banqueta de tres patas', 'Jarra de cerveza'])]);
  group('Muebles', 'Mostradores', TOWN12.desks.slice());
}

// ---------- Survival: materiales sueltos y talleres (inventory.js, crafting.js) ----------
const SURV12 = {};
{
  const W = [140, 98, 58], bar = (c, c2) => [[2, 0, 3, 14, 3, 7, c], [2, 0, 9, 14, 3, 13, c], [3, 3, 6, 13, 6, 10, c2]], it = (name, parts, sound) => defineModel(name, parts, { round: true, solid: false, sound, noWet: true, canStay: (get, x, y, z) => solidBelow(get, x, y, z) });
  SURV12.stick = it('Palo', [[7, 0, 2, 9, 2, 14, W], [6, 2, 4, 8, 3, 6, [120, 82, 46]]], 'wood');
  SURV12.coal = it('Carbón', [[4, 0, 4, 10, 5, 10, [38, 38, 42]], [8, 0, 7, 13, 4, 12, [54, 54, 60]], [6, 5, 5, 9, 7, 8, [62, 62, 68]]], 'stone');
  SURV12.iron = it('Lingote de hierro', bar([196, 198, 204], [222, 224, 230]), 'metal');
  SURV12.gold = it('Lingote de oro', bar([224, 176, 50], [250, 212, 88]), 'metal');
  SURV12.meat = it('Carne cruda', [[3, 0, 4, 12, 3, 12, [196, 72, 70]], [4, 3, 5, 11, 4, 11, [220, 110, 104]], [12, 1, 7, 15, 3, 9, [238, 230, 214]]], 'cloth');
  SURV12.mason = defineModel('Banco de cantero', [[0, 12, 0, 16, 14, 16, T.PLANKS], [1, 0, 1, 4, 12, 4, T.LOG_SIDE], [12, 0, 1, 15, 12, 4, T.LOG_SIDE], [1, 0, 12, 4, 12, 15, T.LOG_SIDE], [12, 0, 12, 15, 12, 15, T.LOG_SIDE], [2, 14, 3, 9, 16, 12, T.STONE], [11, 14, 5, 12, 15, 12, W], [10, 14, 3, 13, 16, 5, [110, 112, 120]]], { sound: 'wood' });
  SURV12.loom = defineModel('Telar', [[0, 0, 2, 2, 16, 14, T.LOG_SIDE], [14, 0, 2, 16, 16, 14, T.LOG_SIDE], [2, 13, 3, 14, 15, 5, T.PLANKS], [2, 3, 10, 14, 5, 12, T.PLANKS], [3, 5, 5, 13, 13, 6, [236, 232, 220]], [3, 5, 6, 13, 7, 11, [190, 60, 56]], [3, 7, 6, 13, 8, 9, [236, 200, 90]]], { sound: 'wood' });
  const t = INVENTORY_TABS.find((q) => q.name === 'Vida');
  t.groups.push({ name: 'Survival', items: [SURV12.stick, SURV12.coal, SURV12.iron, SURV12.gold, SURV12.meat, SURV12.mason, SURV12.loom, B.CRAFTING_TABLE] }); t.items = [...new Set(t.groups.flatMap((g) => g.items))];
}

// ---------- Survival: cobre, diamante y las herramientas (inventory.js) ----------
{
  const mena = (name, c) => cube(name, newTile((a, t) => a.ore(t, c)));
  SURV12.copperOre = mena('Mena de cobre', [214, 120, 72]); SURV12.diamondOre = mena('Mena de diamante', [96, 224, 214]);
  const it = (name, parts, sound) => defineModel(name, parts, { round: true, solid: false, sound, noWet: true, canStay: (get, x, y, z) => solidBelow(get, x, y, z) });
  SURV12.copper = it('Lingote de cobre', [[2, 0, 3, 14, 3, 7, [196, 108, 66]], [2, 0, 9, 14, 3, 13, [196, 108, 66]], [3, 3, 6, 13, 6, 10, [222, 136, 90]]], 'metal');
  SURV12.diamond = it('Diamante', [[6, 0, 6, 10, 2, 10, [70, 190, 184]], [4, 2, 4, 12, 5, 12, [96, 224, 214]], [5, 5, 5, 11, 7, 11, [176, 246, 240]]], 'glass');
  // tool: { kind: pico | hacha | pala, tier: 0 madera, 1 piedra, 2 hierro, 3 diamante }. Se llevan en la mano; no se colocan.
  const M = [128, 90, 54], heads = [['madera', [164, 122, 74], [186, 144, 92]], ['piedra', [122, 122, 126], [148, 148, 152]], ['hierro', [186, 190, 198], [216, 220, 226]], ['diamante', [70, 196, 188], [130, 236, 228]]];
  const shape = {
    pico: (c, l) => [[7, -4, 7, 9, 17, 9, M], [5, 13, 6.5, 11, 16, 9.5, c], [1.5, 12.5, 7, 5, 15, 9, l], [11, 12.5, 7, 14.5, 15, 9, l], [-1, 10.5, 7.3, 1.5, 13.5, 8.7, c], [14.5, 10.5, 7.3, 17, 13.5, 8.7, c]],
    hacha: (c, l) => [[7, -4, 7, 9, 17, 9, M], [6, 10.5, 6.5, 10, 15.5, 9.5, c], [10, 9.5, 7, 13, 16, 9, c], [13, 8.5, 7.4, 15, 17, 8.6, l]],
    pala: (c, l) => [[7, -4, 7, 9, 13, 9, M], [5, 12, 7, 11, 18, 9, c], [6, 18, 7.3, 10, 20, 8.7, l]],
  };
  SURV12.tools = [];
  for (const kind in shape) heads.forEach(([mat, c, l], tier) => {
    const name = kind[0].toUpperCase() + kind.slice(1) + ' de ' + mat, id = defineModel(name, shape[kind](c, l), { round: true, solid: false, noWet: true, place: () => null, sound: tier ? 'metal' : 'wood' });
    BLOCKS[id].tool = { kind, tier, name }; SURV12.tools.push(id);
  });
  const t = INVENTORY_TABS.find((q) => q.name === 'Vida'), n = INVENTORY_TABS.find((q) => q.name === 'Naturaleza'), G = n.groups.find((q) => q.name === 'Minerales');
  t.groups.find((q) => q.name === 'Survival').items.push(SURV12.copper, SURV12.diamond, ...SURV12.tools); t.items = [...new Set(t.groups.flatMap((g) => g.items))];
  G.items.push(SURV12.copperOre, SURV12.diamondOre); n.items = [...new Set(n.groups.flatMap((g) => g.items))];
}

// ---------- Survival: botín de los monstruos, armaduras y el tablón de encargos (monsters.js, trade.js) ----------
{
  const it = (name, parts, sound) => defineModel(name, parts, { round: true, solid: false, sound, noWet: true, canStay: (get, x, y, z) => solidBelow(get, x, y, z) });
  SURV12.hide = it('Cuero', [[2, 0, 3, 14, 1.2, 13, [142, 90, 52]], [4, 0, 1, 12, 1.1, 3, [142, 90, 52]], [4, 0, 13, 12, 1.1, 15, [142, 90, 52]], [5, 1.2, 5, 11, 1.6, 11, [166, 110, 66]]], 'cloth');
  SURV12.bone = it('Hueso', [[4, 0.5, 7, 12, 2.5, 9, [228, 224, 206]], [2, 0, 5, 5, 3, 7.6, [238, 234, 218]], [2, 0, 8.4, 5, 3, 11, [238, 234, 218]], [11, 0, 5, 14, 3, 7.6, [238, 234, 218]], [11, 0, 8.4, 14, 3, 11, [238, 234, 218]]], 'stone');
  SURV12.thread = it('Hilo', [[5, 0, 5, 11, 5, 11, [240, 238, 230]], [4.6, 1, 4.6, 11.4, 1.8, 11.4, [212, 208, 196]], [4.6, 3, 4.6, 11.4, 3.8, 11.4, [212, 208, 196]], [11, 0, 7, 15, 0.5, 7.6, [240, 238, 230]]], 'cloth');
  SURV12.cloth = it('Tela', [[2, 0, 3, 14, 1.6, 13, [104, 124, 146]], [3, 1.6, 4, 13, 3, 12, [122, 144, 166]], [9, 3, 4, 11, 3.2, 12, [92, 110, 130]]], 'cloth');
  // tool.kind 'armadura': se lleva puesta. cut: cuánto daño quita; uses: golpes que aguanta; mat: de qué es.
  const suit = (name, c, l, d) => [[4, 5, 6, 12, 15, 10, c], [1, 10, 5.8, 4, 15.5, 10.2, l], [12, 10, 5.8, 15, 15.5, 10.2, l], [5, 13.5, 5.6, 11, 15.2, 6, d], [4.6, 7, 5.5, 11.4, 12.5, 6, l], [7.6, 7, 5.3, 8.4, 12.5, 5.6, d], [3.8, 4, 5.8, 12.2, 5.4, 10.2, d], [4.4, 1, 6, 7.6, 4, 10, c], [8.4, 1, 6, 11.6, 4, 10, c]];
  SURV12.armor = [['cuero', 0.25, 120, [142, 90, 52], [166, 110, 66], [98, 62, 38]], ['hierro', 0.45, 300, [176, 180, 188], [214, 218, 224], [120, 124, 132]], ['diamante', 0.6, 900, [74, 200, 192], [140, 238, 230], [44, 140, 136]]].map(([mat, cut, uses, c, l, d], tier) => {
    const name = 'Armadura de ' + mat, id = defineModel(name, suit(name, c, l, d), { round: true, solid: false, noWet: true, place: () => null, sound: tier ? 'metal' : 'cloth' });
    BLOCKS[id].tool = { kind: 'armadura', tier, name, cut, uses, mat };
    return id;
  });
  SURV12.board = defineModel('Tablón de encargos', [[1, 0, 7, 3, 16, 9, T.LOG_SIDE], [13, 0, 7, 15, 16, 9, T.LOG_SIDE], [1, 5, 6.6, 15, 15, 8.6, T.PLANKS], [0, 15, 6, 16, 16.5, 10, [96, 62, 38]], [3, 8, 6.2, 7.5, 14, 6.7, [240, 232, 206]], [8.6, 9.5, 6.2, 13, 13.8, 6.7, [232, 220, 186]], [8.8, 5.8, 6.2, 12.4, 8.8, 6.7, [244, 238, 218]], [4.8, 13.2, 5.9, 5.6, 13.9, 6.3, [190, 50, 44]], [10.4, 13, 5.9, 11.2, 13.7, 6.3, [60, 100, 170]], ...[12, 11, 10].map((y) => [3.6, y, 6.1, 6.9, y + 0.35, 6.3, [96, 84, 66]]), [8.5, 8, 8.5, 13, 14, 9, [240, 232, 206]], [3.2, 9, 8.5, 7.4, 13.6, 9, [232, 220, 186]], [10.4, 13.2, 8.9, 11.2, 13.9, 9.3, [190, 50, 44]], ...[12, 11, 10].map((y) => [9.1, y, 8.9, 12.4, y + 0.35, 9.1, [96, 84, 66]])], { sound: 'wood', interact: 'quest', canStay: (get, x, y, z) => solidBelow(get, x, y, z) });
  const t = INVENTORY_TABS.find((q) => q.name === 'Vida');
  t.groups.find((q) => q.name === 'Survival').items.push(SURV12.hide, SURV12.bone, SURV12.thread, SURV12.cloth, ...SURV12.armor, SURV12.board); t.groups.find((q) => q.name === 'Oficios').items.push(SURV12.board);
  t.items = [...new Set(t.groups.flatMap((g) => g.items))];
}

// ---------- Huertos y cría: tierra labrada, cultivos, azadas, semillas, leche y huevos (farm.js) ----------
{
  // tilled: 0 seca, 1 mojada. Al romperla da tierra.
  const soil = (wet) => { const c = wet ? [84, 56, 38] : [138, 100, 68]; return newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(y % 4 === 0 ? c.map((v) => v * 0.68) : y % 4 === 2 ? c.map((v) => Math.min(255, v * 1.1)) : c, 0.08)); }); };
  SURV12.tilled = [0, 1].map((w) => cube(w ? 'Tierra labrada mojada' : 'Tierra labrada', { top: soil(w), bottom: T.DIRT, side: T.DIRT }, { sound: 'gravel', item: B.DIRT, tilled: w }));
  const it = (name, parts, sound, o) => defineModel(name, parts, Object.assign({ round: true, solid: false, sound, noWet: true, place: () => null }, o)), seeds = (name, c, c2) => it(name, [[3, 0, 4, 6, 1, 6, c], [8, 0, 3, 11, 1, 5, c2], [5, 0, 8, 8, 1, 10, c2], [10, 0, 8, 13, 1, 10, c], [7, 1, 5, 10, 2, 7, c], [4, 0, 11, 7, 1, 13, c], [9, 0, 11, 12, 1, 13, c2]], 'grass');
  const CA = [232, 126, 38], LF = [84, 150, 56], PO = [196, 156, 96];
  SURV12.wheatSeed = seeds('Semillas de trigo', [206, 178, 96], [178, 150, 74]);
  SURV12.pumpkinSeed = seeds('Semillas de calabaza', [238, 226, 188], [220, 204, 160]);
  SURV12.melonSeed = seeds('Semillas de sandía', [58, 44, 38], [82, 62, 50]);
  SURV12.carrot = it('Zanahoria', [[3, 0, 6.5, 6, 3, 9.5, CA], [6, 0, 6, 11, 4, 10, CA], [1, 0.5, 7.3, 3, 2, 8.7, [214, 108, 30]], [11, 1, 6.5, 15, 3, 9.5, LF], [12, 3, 7, 15, 4.5, 9, [104, 172, 70]]], 'grass');
  SURV12.potato = it('Patata', [[3, 0, 5, 13, 5, 11, PO], [4, 5, 6, 12, 6, 10, [212, 174, 114]], [5, 2, 4.7, 6, 3, 5.2, [140, 104, 60]], [10, 3, 4.7, 11, 4, 5.2, [140, 104, 60]]], 'grass');
  SURV12.baked = it('Patata asada', [[3, 0, 5, 13, 5, 11, [158, 106, 52]], [4, 5, 6, 12, 6, 10, [178, 122, 62]], [5, 6, 7, 11, 6.6, 9, [250, 226, 140]]], 'grass', { place: undefined, canStay: (get, x, y, z) => solidBelow(get, x, y, z) });
  SURV12.egg = it('Huevo', [[6, 0, 6, 10, 1, 10, [238, 220, 194]], [5.5, 1, 5.5, 10.5, 4, 10.5, [246, 230, 206]], [6.4, 4, 6.4, 9.6, 5.4, 9.6, [250, 238, 218]]], 'stone', { place: undefined, canStay: (get, x, y, z) => solidBelow(get, x, y, z) });
  const pail = (milk) => [[4, 0, 4, 12, 1, 12, [150, 154, 162]], [3, 1, 3, 13, 9, 4, [186, 190, 198]], [3, 1, 12, 13, 9, 13, [186, 190, 198]], [3, 1, 4, 4, 9, 12, [172, 176, 184]], [12, 1, 4, 13, 9, 12, [172, 176, 184]], [2.4, 9, 7.4, 3.4, 13, 8.6, [120, 124, 132]], [12.6, 9, 7.4, 13.6, 13, 8.6, [120, 124, 132]], [2.4, 13, 7.4, 13.6, 14, 8.6, [120, 124, 132]], ...(milk ? [[4, 1, 4, 12, 7.6, 12, [248, 248, 244]]] : [])];
  SURV12.bucket = it('Cubo vacío', pail(false), 'metal'); SURV12.milk = it('Cubo de leche', pail(true), 'metal');
  // Los cultivos: farm = { kind (CROPS), stage: 0 recién sembrado ... 3 maduro }. Al romperlos, su semilla o la cosecha.
  const on = (get, x, y, z) => BLOCKS[get(x, y - 1, z)].tilled !== undefined, sown = {
    wheat: ['Trigo sembrado', SURV12.wheatSeed, (a, t, s) => { const h = [4, 7, 11, 14][s], c = [[96, 160, 60], [110, 168, 62], [164, 176, 72], [214, 182, 76]][s]; for (const x of [1, 4, 7, 10, 13]) for (let y = 16 - h; y < 16; y++) { a.px(t, x + (y < 18 - h ? 1 : 0), y, a.vary(c, 0.12)); if (s > 1 && y < 21 - h) a.px(t, x + 1, y, a.vary(s === 3 ? [236, 204, 96] : c, 0.12)); } }],
    carrot: ['Zanahorias sembradas', SURV12.carrot, (a, t, s) => { const h = [3, 5, 8, 9][s]; for (const x of [2, 6, 10, 14]) { for (let y = 16 - h; y < 16; y++) { a.px(t, x, y, a.vary(LF, 0.12)); if (s && (y & 1)) { a.px(t, x - 1, y, a.vary([104, 172, 70], 0.12)); if (x < 15) a.px(t, x + 1, y, a.vary([104, 172, 70], 0.12)); } } if (s === 3) for (let y = 13; y < 16; y++) for (const k of [-1, 0]) a.px(t, x + k, y, a.vary(CA, 0.08)); } }],
    potato: ['Patatas sembradas', SURV12.potato, (a, t, s) => { const h = [3, 5, 8, 10][s]; for (const x of [3, 8, 13]) { for (let y = 16 - h; y < 16; y++) for (let k = -Math.min(2, s); k <= Math.min(2, s); k++) if ((x + k + y) % 3 && x + k < 16) a.px(t, x + k, y, a.vary([62, 124, 50], 0.18)); if (s === 3) { a.px(t, x, 6, [240, 236, 246]); a.px(t, x - 1, 7, [240, 236, 246]); for (const k of [-1, 0, 1]) for (const y of [14, 15]) a.px(t, x + k, y, a.vary(PO, 0.08)); } } }],
    pumpkin: ['Mata de calabaza', SURV12.pumpkinSeed, (a, t, s) => vine(a, t, s, [232, 150, 40])],
    melon: ['Mata de sandía', SURV12.melonSeed, (a, t, s) => vine(a, t, s, [240, 214, 70])],
  };
  function vine(a, t, s, flower) { const h = [4, 7, 10, 12][s]; for (let y = 16 - h; y < 16; y++) { const x = 7 + ((y >> 1) & 1); a.px(t, x, y, a.vary([86, 140, 52], 0.1)); if (y % 3 === 0) for (const k of [-3, -2, -1, 1, 2, 3]) if (Math.abs(k) <= s + 1) a.px(t, x + k, y, a.vary([70, 132, 48], 0.15)); } if (s === 3) for (const [x, y] of [[4, 6], [5, 6], [11, 9], [10, 9]]) a.px(t, x, y, flower); }
  SURV12.crops = {};
  for (const kind in sown) { const [name, item, draw] = sown[kind]; SURV12.crops[kind] = [0, 1, 2, 3].map((stage) => cube(name, newTile((a, t) => { a.blank(t); draw(a, t, stage); }), Object.assign({}, PLANT, { sound: 'grass', item, farm: { kind, stage }, canStay: on }))); }
  SURV12.hoes = [['madera', [164, 122, 74], [186, 144, 92]], ['piedra', [122, 122, 126], [148, 148, 152]], ['hierro', [186, 190, 198], [216, 220, 226]], ['diamante', [70, 196, 188], [130, 236, 228]]].map(([mat, c, l], tier) => {
    const name = 'Azada de ' + mat, id = defineModel(name, [[7, -4, 7, 9, 17, 9, [128, 90, 54]], [3, 14, 6.6, 9.6, 17, 9.4, c], [1, 11.5, 7, 4, 15, 9, l]], { round: true, solid: false, noWet: true, place: () => null, sound: tier ? 'metal' : 'wood' });
    BLOCKS[id].tool = { kind: 'azada', tier, name };
    return id;
  });
  SURV12.heart = newTile((a, t) => { a.blank(t); ['..xx..xx..', '.xxxxxxxx.', '.xoxxxxxx.', '.xxxxxxxx.', '..xxxxxx..', '...xxxx...', '....xx....'].forEach((r, y) => [...r].forEach((c, x) => { if (c !== '.') a.px(t, x + 3, y + 4, c === 'o' ? [255, 200, 200] : [222, 40, 60]); })); });
  const t = INVENTORY_TABS.find((q) => q.name === 'Vida');
  t.groups.push({ name: 'Huerto y granja', items: [...SURV12.hoes, SURV12.wheatSeed, SURV12.carrot, SURV12.potato, SURV12.pumpkinSeed, SURV12.melonSeed, SURV12.baked, SURV12.egg, SURV12.bucket, SURV12.milk] });
  t.items = [...new Set(t.groups.flatMap((g) => g.items))];
}

// ---------- Pesca y tesoros (fishing.js, places.js) ----------
{
  const it = (name, parts, sound, o) => defineModel(name, parts, Object.assign({ round: true, solid: false, sound, noWet: true, canStay: (get, x, y, z) => solidBelow(get, x, y, z) }, o)), hand = { place: () => null, canStay: undefined };
  const fish = (c, l, f) => [[3, 0, 6.5, 11, 4, 9.5, c], [4, 4, 7, 10, 5, 9, f], [4, 0.4, 6.2, 10, 1.6, 9.8, l], [11, 0.5, 7.2, 13, 3.5, 8.8, c], [13, 0, 7.4, 15, 4.6, 8.6, f], [4, 2.4, 6.3, 5, 3.2, 9.7, [24, 26, 32]]];
  SURV12.fish = it('Pescado', fish([120, 146, 168], [206, 216, 222], [86, 112, 138]), 'cloth');
  SURV12.fish2 = it('Pescado tropical', fish([240, 140, 40], [250, 236, 214], [60, 110, 200]), 'cloth');
  SURV12.fishCooked = it('Pescado asado', fish([176, 118, 62], [214, 164, 102], [136, 86, 44]), 'cloth');
  SURV12.rod = it('Caña de pescar', [[7, -4, 7, 9, 6, 9, [96, 64, 40]], [7.3, 6, 7.3, 8.7, 16, 8.7, [150, 108, 64]], [7.6, 16, 7.6, 8.4, 24, 8.4, [176, 134, 84]], [6, 3, 6, 7, 5.5, 8, [120, 124, 132]], [7.9, 8, 6.2, 8.1, 24, 6.4, [236, 234, 226]]], 'wood', hand);
  BLOCKS[SURV12.rod].tool = { kind: 'cana', tier: 0, name: 'Caña de pescar', uses: 80, mat: 'lana', cost: { palo: 3, lana: 2 } };
  SURV12.map = it('Mapa del tesoro', [[2, 0, 3, 14, 0.6, 13, [226, 204, 150]], [1, 0, 3, 2.4, 1.6, 13, [198, 170, 112]], [13.6, 0, 3, 15, 1.6, 13, [198, 170, 112]], [4, 0.6, 5, 5, 0.8, 9, [120, 86, 50]], [5, 0.6, 9, 9, 0.8, 10, [120, 86, 50]], [10, 0.6, 6, 11, 0.9, 10, [206, 44, 40]], [8.5, 0.6, 7.5, 12.5, 0.9, 8.5, [206, 44, 40]]], 'cloth', hand);
  SURV12.purse = it('Bolsa de monedas', [[4, 0, 4, 12, 6, 12, [146, 98, 54]], [5, 6, 5, 11, 8, 11, [126, 82, 44]], [4.8, 7, 4.8, 11.2, 8, 11.2, [222, 180, 64]], [5.5, 8, 5.5, 10.5, 10, 10.5, [156, 108, 62]], [12, 0, 6, 14, 1, 8, [240, 200, 76]], [2.4, 0, 9, 4, 1, 10.8, [240, 200, 76]]], 'cloth', hand);
  // Las tres piezas únicas: no se fabrican.
  SURV12.dawn = it('Espada del alba', [[6.3, 2, 6.9, 9.7, 19, 8.6, [255, 238, 176]], [7.4, 2, 6.7, 8.6, 21, 8.8, [255, 252, 232]], [2, 1, 6.3, 14, 3, 9.2, [230, 170, 50]], [6.8, 0.6, 6, 9.2, 3.4, 9.5, [220, 60, 50]], [7, -5, 7, 9, 1, 8.5, [120, 40, 50]], [6.3, -6.8, 6.3, 9.7, -5, 9.2, [230, 170, 50]]], 'metal', hand);
  BLOCKS[SURV12.dawn].weapon = { name: 'Espada del alba', key: SURV12.dawn, dmg: 7, wait: 0.5, reach: 4.5 }; SIEGE_WEAPONS.set(SURV12.dawn, BLOCKS[SURV12.dawn].weapon);
  SURV12.miner = it('Pico del minero', [[7, -4, 7, 9, 17, 9, [76, 52, 36]], [5, 13, 6.4, 11, 16.4, 9.6, [230, 170, 50]], [1, 12.5, 6.8, 5, 15.4, 9.2, [150, 96, 220]], [11, 12.5, 6.8, 15, 15.4, 9.2, [150, 96, 220]], [-1.6, 10, 7.2, 1, 13.5, 8.8, [196, 150, 250]], [15, 10, 7.2, 17.6, 13.5, 8.8, [196, 150, 250]]], 'metal', hand);
  BLOCKS[SURV12.miner].tool = { kind: 'pico', tier: 3, name: 'Pico del minero', uses: 2000, double: true };
  SURV12.mail = it('Cota ligera', [[4, 5, 6, 12, 15, 10, [186, 214, 226]], [1, 10, 5.8, 4, 15.5, 10.2, [214, 234, 242]], [12, 10, 5.8, 15, 15.5, 10.2, [214, 234, 242]], [5, 13.5, 5.6, 11, 15.2, 6, [230, 170, 50]], [7.4, 6, 5.4, 8.6, 13, 6, [80, 190, 200]], [3.8, 4, 5.8, 12.2, 5.4, 10.2, [230, 170, 50]], [4.4, 1, 6, 7.6, 4, 10, [186, 214, 226]], [8.4, 1, 6, 11.6, 4, 10, [186, 214, 226]]], 'metal', hand);
  BLOCKS[SURV12.mail].tool = { kind: 'armadura', tier: 2, name: 'Cota ligera', cut: 0.5, uses: 1500, mat: 'hierro', light: true };
  const t = INVENTORY_TABS.find((q) => q.name === 'Vida');
  t.groups.push({ name: 'Pesca y tesoros', items: [SURV12.rod, SURV12.fish, SURV12.fish2, SURV12.fishCooked, SURV12.map, SURV12.purse, SURV12.dawn, SURV12.miner, SURV12.mail] });
  t.items = [...new Set(t.groups.flatMap((g) => g.items))];
}

// ---------- Comidas de calabaza ----------
{
  const it = (name, parts) => defineModel(name, parts, { round: true, solid: false, sound: 'grass', noWet: true, canStay: (get, x, y, z) => solidBelow(get, x, y, z) });
  const skin = [196, 104, 34], flesh = [246, 170, 72], burnt = [140, 72, 28], crust = [196, 140, 78], edge = [170, 112, 58], cream = [252, 244, 226];
  SURV12.pumpkinBaked = it('Calabaza asada', [[2, 0, 4, 14, 3, 12, skin], [1.4, 2, 5, 14.6, 5, 11, skin], [3, 3, 4.6, 13, 5.4, 11.4, flesh], [6, 5.4, 6.4, 10, 5.7, 9.6, [226, 142, 48]], [3.4, 5.4, 5, 5, 5.7, 11, burnt], [11, 5.4, 5, 12.6, 5.7, 11, burnt], [7.4, 1, 3, 8.6, 3, 4, [90, 110, 50]]]);
  SURV12.pumpkinPie = it('Tarta de calabaza', [[2, 0, 2, 14, 2.6, 14, crust], [1.4, 2, 1.4, 14.6, 3.6, 2.8, edge], [1.4, 2, 13.2, 14.6, 3.6, 14.6, edge], [1.4, 2, 2.8, 2.8, 3.6, 13.2, edge], [13.2, 2, 2.8, 14.6, 3.6, 13.2, edge], [2.8, 2.6, 2.8, 13.2, 3.3, 13.2, [224, 126, 40]], [6.4, 3.3, 6.4, 9.6, 4.4, 9.6, cream], [7.2, 4.4, 7.2, 8.8, 5.2, 8.8, cream]]);
  const t = INVENTORY_TABS.find((q) => q.name === 'Vida'), g = t.groups.find((q) => q.name === 'Huerto y granja');
  g.items.splice(g.items.indexOf(SURV12.baked) + 1, 0, SURV12.pumpkinBaked, SURV12.pumpkinPie);
  t.items = [...new Set(t.groups.flatMap((q) => q.items))];
}

// ---------- Caballos (horses.js) ----------
{
  const it = (name, parts) => defineModel(name, parts, { round: true, solid: false, sound: 'cloth', noWet: true, place: () => null });
  const L = [112, 66, 36], D = [86, 48, 26], R = [168, 44, 48], G = [226, 186, 84], S = [170, 174, 182];
  SURV12.saddle = it('Silla de montar', [[3, 4, 2, 13, 5.4, 14, R], [2.6, 0.6, 5, 3.4, 5, 11, R], [12.6, 0.6, 5, 13.4, 5, 11, R], [4, 5.4, 3, 12, 6.8, 13, L], [5, 6.8, 3, 11, 9.6, 4.6, D], [4.6, 6.8, 11, 11.4, 10.4, 12.8, D], [2.4, 0.4, 4.6, 3.6, 1.2, 11.4, G], [12.4, 0.4, 4.6, 13.6, 1.2, 11.4, G], [1.6, 0, 7, 2.6, 1.6, 9, S], [13.4, 0, 7, 14.4, 1.6, 9, S]]);
  SURV12.bags = it('Alforjas', [[1, 0, 4, 6, 8, 12, [146, 98, 54]], [10, 0, 4, 15, 8, 12, [146, 98, 54]], [0.8, 5.6, 3.8, 6.2, 8.6, 12.2, L], [9.8, 5.6, 3.8, 15.2, 8.6, 12.2, L], [6, 7.4, 6, 10, 8.4, 10, D], [3, 4.6, 3.4, 4, 6.4, 4, G], [12, 4.6, 3.4, 13, 6.4, 4, G]]);
  const t = newTile((a, tt) => { a.blank(tt); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const dx = (x - 7.5) / 5.2, dy = (y - 8.5) / 6.8 + (y < 8.5 ? 0.12 * (8.5 - y) / 6.8 : 0); if (dx * dx + dy * dy <= 1) a.px(tt, x, y, (x * 7 + y * 13) % 11 === 0 || (x * 5 + y * 3) % 17 === 0 ? [44, 32, 28] : a.sh([150, 92, 52], 1 - 0.25 * Math.max(0, dx + dy * 0.5))); } });
  SURV12.horseEgg = newIds(1);
  defBlock(SURV12.horseEgg, 'Huevo de caballo', t, { shape: 'cross', solid: false, opaque: false, blocksLight: false, flatIcon: true, spawnMob: 'horse', sound: 'cloth' });
  EGG8.push(SURV12.horseEgg);
  const V = INVENTORY_TABS.find((q) => q.name === 'Vida'), an = V.groups.find((q) => q.items.includes(EGG8[0]));
  if (an) an.items.splice(an.items.indexOf(EGG8[3]) + 1, 0, SURV12.horseEgg);
  V.groups.push({ name: 'Moverse', items: [SURV12.saddle, SURV12.bags] });
  V.items = [...new Set(V.groups.flatMap((q) => q.items))];
}

// ---------- Tirolinas, ala delta y globos (airways.js) ----------
{
  const W = [118, 82, 50], W2 = [92, 62, 38], I = [70, 72, 80], solidAt = (get, x, y, z) => solidBelow(get, x, y, z);
  SURV12.zip = defineModel('Poste de tirolina', [[6.5, 0, 6.5, 9.5, 38, 9.5, W], [5, 0, 5, 11, 2, 11, W2], [6, 13, 6, 10, 14.5, 10, I], [6, 34, 6, 10, 36, 10, I], [7, 36, 4, 9, 38.6, 12, I], [7.4, 35.6, 7.4, 8.6, 39.4, 8.6, [210, 170, 60]], [5.5, 24, 5.5, 10.5, 25.5, 10.5, [200, 60, 50]]], { round: true, solid: true, sound: 'wood', noWet: true, interact: 'zip', canStay: solidAt });
  SURV12.glider = defineModel('Ala delta', [[0, 8, 7, 16, 9, 12, [226, 70, 54]], [2, 8.6, 4, 14, 9.6, 8, [246, 236, 216]], [5, 9, 1, 11, 10, 5, [226, 70, 54]], [7.5, 7, 0, 8.5, 8, 14, I], [4, 1, 6, 4.8, 8, 6.8, I], [11.2, 1, 6, 12, 8, 6.8, I], [4, 1, 6, 12, 1.8, 6.8, I]], { round: true, solid: false, sound: 'cloth', noWet: true, place: () => null });
  // La cesta; la vela la dibuja Balloons.
  SURV12.balloons = [['rojo', [206, 54, 48]], ['azul', [52, 100, 200]], ['amarillo', [240, 186, 48]], ['arcoíris', [110, 180, 90]]].map(([n, c]) => defineModel('Globo aerostático ' + n, [[1, 0, 1, 15, 1.5, 15, W2], [0.5, 1, 0.5, 15.5, 13, 2, [176, 130, 78]], [0.5, 1, 14, 15.5, 13, 15.5, [176, 130, 78]], [0.5, 1, 2, 2, 13, 14, [164, 118, 70]], [14, 1, 2, 15.5, 13, 14, [164, 118, 70]], [0, 13, 0, 16, 14.6, 2.4, c], [0, 13, 13.6, 16, 14.6, 16, c], [0, 13, 2.4, 2.4, 14.6, 13.6, c], [13.6, 13, 2.4, 16, 14.6, 13.6, c], [0.2, 6, 0.2, 15.8, 7.4, 15.8, [120, 80, 46]]], { round: true, solid: true, sound: 'wood', noWet: true, interact: 'balloon', canStay: solidAt }));
  const V = INVENTORY_TABS.find((q) => q.name === 'Vida');
  V.groups.find((q) => q.name === 'Moverse').items.push(SURV12.zip, SURV12.glider, ...SURV12.balloons);
  V.items = [...new Set(V.groups.flatMap((q) => q.items))];
}

// ---------- Pociones, carreras y equipos (progress.js, minigames.js) ----------
{
  const flat = { round: true, noWet: true, canStay: (get, x, y, z) => solidBelow(get, x, y, z) }, glass = [206, 226, 234];
  const potion = (name, c) => defineModel(name, [[5, 0, 5, 11, 1, 11, glass], [4.4, 1, 4.4, 11.6, 7, 11.6, c], [4, 2, 5.4, 12, 6, 10.6, c], [5.4, 2, 4, 10.6, 6, 12, c.map((v) => Math.min(255, v + 26))], [5.6, 7, 5.6, 10.4, 8.4, 10.4, glass], [6.6, 8.4, 6.6, 9.4, 11, 9.4, glass], [6.2, 10.4, 6.2, 9.8, 11.4, 9.8, glass], [6.9, 11, 6.9, 9.1, 13, 9.1, [150, 104, 62]], [4.2, 5, 4.2, 5.2, 6.4, 5.2, [250, 252, 255]]], Object.assign({ solid: false, sound: 'glass' }, flat));
  SURV12.potions = { cura: potion('Poción de curación', [220, 40, 60]), prisa: potion('Poción de rapidez', [70, 170, 240]), vista: potion('Poción de visión nocturna', [90, 80, 200]), aire: potion('Poción de agua', [60, 200, 170]) };
  const W = [118, 82, 50], K = [28, 28, 32], H = [244, 244, 240], check = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) check.push([8 + i * 3, 22 + j * 3, 7.3, 11 + i * 3, 25 + j * 3, 8.7, (i + j) % 2 ? K : H]);
  SURV12.gate = defineModel('Baliza de carrera', [[7, 0, 7, 9, 32, 9, W], [5, 0, 5, 11, 2, 11, [70, 72, 80]], [6.6, 31, 6.6, 9.4, 33, 9.4, [240, 186, 48]], ...check], Object.assign({ solid: false, sound: 'wood', interact: 'game' }, flat));
  const flag = (name, c) => defineModel(name, [[7, 0, 7, 9, 40, 9, W], [4, 0, 4, 12, 3, 12, [120, 120, 126]], [5, 3, 5, 11, 5, 11, [150, 150, 156]], [6.6, 39, 6.6, 9.4, 41.5, 9.4, [240, 186, 48]], [9, 24, 7.4, 22, 38, 8.6, c], [22, 24, 7.4, 24, 28, 8.6, c], [22, 34, 7.4, 24, 38, 8.6, c], [13, 29, 7, 17, 33, 9, H]], Object.assign({ solid: true, sound: 'wood', interact: 'game' }, flat));
  SURV12.teams = [flag('Estandarte del equipo rojo', [208, 48, 44]), flag('Estandarte del equipo azul', [52, 96, 208])];
  const V = INVENTORY_TABS.find((q) => q.name === 'Vida');
  V.groups.push({ name: 'Pociones y juegos', items: [...Object.values(SURV12.potions), SURV12.gate, ...SURV12.teams] });
  V.items = [...new Set(V.groups.flatMap((q) => q.items))];
}

// ---------- El casco de minero (lights.js) ----------
{
  const Y = [224, 165, 44], L = [239, 190, 72], D = [176, 126, 30];
  SURV12.helmet = defineModel('Casco de minero', [[2.5, 1, 2.5, 13.5, 7, 13.5, Y], [3.5, 7, 3.5, 12.5, 9.5, 12.5, Y], [5, 9.5, 5, 11, 11, 11, L], [7.2, 7, 3.2, 8.8, 11.6, 12.8, D], [1.5, 0, 1.5, 14.5, 1.3, 15.5, D], [5, 2.6, 13.5, 11, 8.2, 14.6, [70, 73, 82]], [5.9, 3.5, 14.6, 10.1, 7.3, 15.4, [255, 248, 205]]], { round: true, solid: false, noWet: true, place: () => null, sound: 'metal' });
  const V = INVENTORY_TABS.find((q) => q.name === 'Vida');
  V.groups.find((q) => q.name === 'Survival').items.push(SURV12.helmet);
  V.items = [...new Set(V.groups.flatMap((q) => q.items))];
}
