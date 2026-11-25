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
  return !!(d.mover && d.mover.sizes && Number.isInteger(c) && c >= 0 && c < d.mover.sizes.length);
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
        hands ? { kind: 'clock', size: N * 0.483, pivot: N % 2 ? [0.5, 0.5, 0.875] : [0, 0, 0.875] } : null, 'metal'));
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

// ---------- Barandillas pintables ----------
// Todas las barandillas (rectas, de escalera, modernista, japonesa, de metal, negra) y los barrotes de hierro se pintan
// como las columnas: un clic pinta la pieza entera (sus barrotes miran a todos lados: pintando solo una cara saldrían
// rayas) y, agachado, toda la barandilla seguida (los bloques iguales que se tocan).
for (const d of BLOCKS) if (d && d.id && (/^Barandilla/.test(d.name || '') || d.paintWhole || d.flue || d.id === B.IRON_BARS)) { d.domeAt = true; PAINTABLE_CACHE[d.id] = 0; }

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
