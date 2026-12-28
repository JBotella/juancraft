'use strict';

// =====================================================================
//  Paquete de la versión 9: portones y puentes levadizos, puertas, muebles,
//  comida y cristal conectado.
//  IMPORTANTE: como en los otros paquetes, los identificadores se reparten en
//  orden. Añade siempre lo nuevo AL FINAL o las partidas se estropearían.
// =====================================================================

// ---------- Piezas de varios colores ----------
// Un modelo es una lista de cajas [x0, y0, z0, x1, y1, z1, color], en dieciseisavos y mirando al norte.
// color: [r, g, b] o el número de una casilla de textura.
const COLOR_TILES = new Map();
function colorTile(c) {
  if (typeof c === 'number') return c;
  const k = c.join();
  if (!COLOR_TILES.has(k)) COLOR_TILES.set(k, newTile((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.sh(c, 0.95 + pixNoise(x, y, 77) * 0.1));
  }));
  return COLOR_TILES.get(k);
}
const rotParts = (parts, d) => parts.map((p) => {
  const b = px16(rot16(p.slice(0, 6), d)), out = b.some((v, i) => v < 0 || v > 1);
  const big = (a, c) => 1 / Math.max(1, c - a);
  return { b, skip: -1, o: out ? [b[0], b[1], b[2]] : null, s: out ? [big(b[0], b[3]), big(b[1], b[4]), big(b[2], b[5])] : undefined, t: colorTile(p[6]) };
});

// Dos cajas con una cara en el mismo plano, mirando al mismo lado y solapadas parpadean al moverse la vista (la
// tarjeta no sabe cuál va delante). Aquí la pieza que va después sobresale un poco, lo justo para que no ocurra.
function separateParts(parts) {
  const out = parts.map((p) => p.slice()), E = 0.2, N = 0.4;
  for (let pass = 0; pass < 16; pass++) {
    let changed = false;
    for (let j = 1; j < out.length; j++) for (let i = 0; i < j; i++) {
      const p = out[i], q = out[j];
      for (let a = 0; a < 3; a++) {
        const u = (a + 1) % 3, v = (a + 2) % 3;
        if (Math.min(p[u + 3], q[u + 3]) - Math.max(p[u], q[u]) < 0.06 || Math.min(p[v + 3], q[v + 3]) - Math.max(p[v], q[v]) < 0.06) continue;
        if (Math.abs(p[a] - q[a]) < E) { q[a] = p[a] - N; changed = true; }
        if (Math.abs(p[a + 3] - q[a + 3]) < E) { q[a + 3] = p[a + 3] + N; changed = true; }
      }
    }
    if (!changed) break;
  }
  return out;
}

// Modelo que mira al jugador. opts.wall: va en una pared; opts.hang: cuelga del techo; opts.round: da igual la orientación.
function defineModel(name, partsIn, opts = {}) {
  const parts = separateParts(partsIn), { wall, hang, round, ...rest } = opts;
  const n = round ? 1 : 4, base = newIds(n), tex = colorTile(parts[0][6]);
  const common = { shape: 'boxes', opaque: false, blocksLight: false, cullSelf: false, item: base };
  for (let d = 0; d < n; d++) {
    defBlock(base + d, name, tex, Object.assign({}, common, { boxes: rotParts(parts, d) },
      !round && !wall ? { place: (c) => base + (dirFromLook(c.look.x, c.look.z) + 2) % 4 } : {},
      !round ? { rotate: (id) => base + ((id - base + 1) % 4) } : {},
      wall ? {
        solid: false,
        place: (c) => (c.n[1] === 0 ? base + dirIndex(-c.n[0], -c.n[2]) : null),
        canStay: (get, x, y, z, id) => { const [dx, dz] = DIR_XZ[(id - base) & 3]; return BLOCKS[get(x + dx, y, z + dz)].solid; },
      } : {},
      hang ? { solid: false, canStay: (get, x, y, z) => BLOCKS[get(x, y + 1, z)].solid || !!BLOCKS[get(x, y + 1, z)].chainLike } : {},
      rest));
  }
  BLOCKS[base].itemBoxes = rotParts(parts, round ? 0 : 2);
  return base;
}

// ---------- Portones y puentes levadizos ----------
// Una hoja de w x h bloques, con 4 orientaciones, abierta o cerrada, y dos lados (bisagra izquierda o derecha).
// Cada celda es un identificador propio: BLOCKS[id].big = { spec, f, open, side, i, j }.
// i cuenta desde la bisagra hacia el otro extremo; j desde abajo.
function bigId(spec, f, open, side, i, j) { return spec.base + ((side * spec.w * spec.h + j * spec.w + i) * 2 + (open ? 1 : 0)) * 4 + f; }

// Posición de la celda (i, j) respecto a la bisagra.
function bigOffset(spec, f, side, open, i, j) {
  const [rx, rz] = DIR_XZ[(f + 1) % 4], [bx, bz] = DIR_XZ[(f + 2) % 4];
  if (spec.bridge) return open ? [rx * i - bx * (j + 1), 0, rz * i - bz * (j + 1)] : [rx * i, j, rz * i];
  if (open) return [bx * i, j, bz * i];
  const s = side ? -1 : 1;
  return [rx * s * i, j, rz * s * i];
}

// Celdas de una hoja: [x, y, z, id].
function bigCells(spec, hx, hy, hz, f, side, open) {
  const out = [];
  for (let j = 0; j < spec.h; j++) for (let i = 0; i < spec.w; i++) {
    const [dx, dy, dz] = bigOffset(spec, f, side, open, i, j);
    out.push([hx + dx, hy + dy, hz + dz, bigId(spec, f, open, side, i, j)]);
    // Portón en arco abierto: la parte de muro de arriba no se va con la hoja.
    if (open && spec.spandrelId && j === spec.h - 1 && i > 0) {
      const [cx, cy, cz] = bigOffset(spec, f, side, false, i, j);
      out.push([hx + cx, hy + cy, hz + cz, spec.spandrelId(f, side, i)]);
    }
  }
  return out;
}

// Bisagra de la hoja a la que pertenece una celda.
function bigHinge(d, x, y, z) {
  const [dx, dy, dz] = bigOffset(d.spec, d.f, d.side, d.open && !d.spandrel, d.i, d.j);
  return [x - dx, y - dy, z - dz];
}

// Trozo de muro de un arco: se adelanta una fracción mínima (mucho menos de un píxel) por delante y por detrás. Los bloques
// de al lado dibujan su cara lateral porque esta pieza no es maciza, y sin esto su canto asomaría como una línea en la junta.
const wallPiece = (b, f) => { const E = 0.02; return Object.assign(box(rot16([b[0] - E, b[1], b[2] - E, b[3] + E, b[4] + E, b[5] + E], f)), { wall: true }); };

// spec: { name, W, w, h, sides, sound, bridge?, arch?, img(px, py) -> color de la cara delantera, back }
// Puerta: W = ancho total (w * sides). px va de 0 a W*16 de izquierda a derecha; py de 0 a h*16 de arriba abajo.
function defineBig(spec) {
  const icon = newIds(1), N = spec.w * spec.h * spec.sides * 2 * 4;
  spec.base = newIds(N);
  const backTile = spec.back !== undefined ? spec.back : colorTile([92, 62, 36]);
  // Altura de la hoja en cada columna de píxeles (arco de la parte de arriba).
  const H = spec.h * 16, Wp = spec.W * 16;
  const top = (px) => {
    if (!spec.arch) return H;
    const t = Math.abs((px + 0.5) / Wp * 2 - 1);
    return Math.round(H - 16 * (spec.arch === 'pointed' ? t * t * 0.3 + t * 0.7 : 1 - Math.sqrt(Math.max(0, 1 - t * t))));
  };
  for (let side = 0; side < spec.sides; side++) for (let j = 0; j < spec.h; j++) for (let i = 0; i < spec.w; i++) {
    const col = spec.bridge ? i : side ? spec.W - 1 - i : i;
    const front = newTile((a, t) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, spec.img(a, spec.bridge ? (x + j * 16) : col * 16 + x, (spec.h - 1 - j) * 16 + y, x, y));
    });
    // Cajas en local (mirando al norte, con la cara delantera hacia el sur).
    const T = spec.bridge ? 3 : 3, closed = [], wall = []; // wall: lo que queda sobre el arco, relleno como el muro
    if (spec.bridge || !spec.arch) closed.push([0, 0, 0, 16, 16, T]);
    else {
      let x0 = 0;
      const cellTop = (px) => Math.min(16, Math.max(0, top(col * 16 + px) - j * 16));
      for (let x = 1; x <= 16; x++) if (x === 16 || cellTop(x) !== cellTop(x0)) {
        const hh = cellTop(x0);
        if (hh > 0) closed.push([x0, 0, 0, x, hh, T]);
        if (hh < 16) wall.push([x0, hh, 0, x, 16, 16]);
        x0 = x;
      }
    }
    if (wall.length && i > 0) (spec.spandrels || (spec.spandrels = [])).push({ side, i, wall });
    const wallOpen = [];
    if (i === 0) for (const [a, h0, , b] of wall) {
      // Fuera de la franja de la hoja, el mismo muro.
      const lo = side ? a : Math.max(a, T), hi = side ? Math.min(b, 16 - T) : b;
      if (hi > lo) wallOpen.push([lo, h0, 0, hi, 16, 16]);
      // Dentro de la franja, encima de la hoja: la hoja girada lleva a lo largo la altura que tenía a lo ancho.
      wallOpen.push(side ? [16 - T, h0, 16 - b, 16, 16, 16 - a] : [0, h0, a, T, 16, b]);
    }
    // Abierta: la hoja gira sobre la bisagra y queda pegada al lado; el puente queda tumbado.
    const opened = spec.bridge ? [[0, 0, 0, 16, 3, 16]]
      : side ? closed.map(([a, y0, , b, y1, t]) => [16 - t, y0, 16 - b, 16, y1, 16 - a]) : closed.map(([a, y0, , b, y1, t]) => [0, y0, a, t, y1, b]);
    for (let o = 0; o < 2; o++) for (let f = 0; f < 4; f++) {
      const id = bigId(spec, f, !!o, side, i, j);
      // Cara con el dibujo: la que mira al jugador; abierta, la que queda contra el muro.
      const frontDir = o ? (side ? (f + 1) % 4 : (f + 3) % 4) : (f + 2) % 4;
      defBlock(id, spec.name, backTile, {
        // La celda de la bisagra no se mueve: conserva su trozo de muro también abierta.
        shape: 'boxes', boxes: [...(o ? opened : closed).map((b) => box(rot16(b, f))), ...(o ? wallOpen : wall).map((b) => wallPiece(b, f))], opaque: false, blocksLight: false, cullSelf: false,
        item: icon, interact: 'big', flatIcon: true, sound: spec.sound || 'wood', noWet: true, panel: 'big' + spec.base,
        big: { spec, f, open: !!o, side, i, j },
        rotate: (x) => x - f + (f + 1) % 4,
        canStay: (get, x, y, z, me) => {
          const d = BLOCKS[me].big, [hx, hy, hz] = bigHinge(d, x, y, z);
          // La enjuta suelta no sostiene nada: si falta, la hoja sigue en pie.
          return bigCells(d.spec, hx, hy, hz, d.f, d.side, d.open).every(([a, b, c, k]) => BLOCKS[k] && BLOCKS[k].big && BLOCKS[k].big.spandrel || get(a, b, c) === k);
        },
      });
      if (spec.bridge) BLOCKS[id].tex = [front, front, front, front, front, front];
      else BLOCKS[id].tex[DIR_FACE[frontDir]] = front;
    }
  }
  // Lo que se lleva en el inventario: un icono con el dibujo reducido (no se coloca tal cual).
  defBlock(icon, spec.name, newTile((a, t) => {
    a.blank(t);
    const w = spec.bridge ? spec.h : spec.W, h = spec.bridge ? spec.w : spec.h, m = Math.max(w, h), x0 = Math.floor((16 - w * 16 / m) / 2), y0 = Math.floor((16 - h * 16 / m) / 2);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const px = Math.floor((x - x0) * m), py = Math.floor((y - y0) * m);
      if (px < 0 || py < 0 || px >= w * 16 || py >= h * 16) continue;
      if (!spec.bridge && py + 16 * 0 < spec.h * 16 - top(px)) continue;
      a.px(t, x, y, spec.img(a, px, py, px & 15, py & 15));
    }
  }), { bigItem: spec, flatIcon: true, opaque: false, blocksLight: false, sound: spec.sound || 'wood' });
  return icon;
}

const BIG9 = { gates: [], bridges: [] };
{
  // Tablas verticales con vetas: base para todos los portones.
  const boards = (a, c, px, py) => {
    const b = Math.floor(px / 6);
    let col = a.sh(c, 0.92 + ((b * 7) % 5) * 0.035);
    if (px % 6 === 5) col = a.sh(c, 0.62);
    return a.sh(col, 0.94 + pixNoise(px & 15, (py + b * 5) & 15, 41) * 0.12);
  };
  const IRON = [58, 58, 64], IRON_HI = [108, 108, 116], GOLD = [214, 170, 58];
  const metalPlate = (a, px, py) => a.sh(IRON, 0.9 + pixNoise(px & 15, py & 15, 12) * 0.25);
  // Tablas con herrajes horizontales, clavos y aldaba.
  const strapped = (c, bands, stud, W, h, knock = IRON_HI) => (a, px, py) => {
    const Wp = W * 16, Hp = h * 16, seam = Math.abs(px - Wp / 2 + 0.5) < 1;
    if (seam) return a.sh(c, 0.4);
    for (const by of bands) {
      if (py >= by && py < by + 4) return (px % 8 === 3 && (py - by) % 4 === 1) ? stud : metalPlate(a, px, py);
    }
    // Aldabas a cada lado del centro.
    const kx = Math.abs(Math.abs(px - Wp / 2 + 0.5) - 7), ky = py - Math.round(Hp * 0.55);
    if (kx <= 3 && kx >= 2 && ky >= 0 && ky <= 7) return knock;
    if (kx < 2 && ky >= 6 && ky <= 7) return knock;
    return boards(a, c, px, py);
  };
  const back = (c) => newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, y >= 6 && y < 9 ? metalPlate(a, x, y) : boards(a, a.sh(c, 0.85), x, y)); });
  const oak = [128, 88, 48], dark = [66, 44, 28], spruce = [96, 66, 40], ironPlate = [78, 80, 88];

  const gate = (name, W, h, img, opts = {}) => {
    const icon = defineBig(Object.assign({ name, W, w: W / 2, h, sides: 2, img }, opts));
    BIG9.gates.push(icon);
  };
  const bands4 = [10, 28, 46], bands3 = [8, 26];
  gate('Portón de castillo de roble', 4, 4, strapped(oak, bands4, IRON_HI, 4, 4), { back: back(oak) });
  gate('Portón de castillo de roble oscuro', 4, 4, strapped(dark, bands4, IRON_HI, 4, 4), { back: back(dark) });
  gate('Portón en arco de medio punto', 4, 4, strapped(oak, bands4, IRON_HI, 4, 4), { back: back(oak), arch: 'round' });
  gate('Portón en arco apuntado', 4, 4, strapped(dark, bands4, IRON_HI, 4, 4), { back: back(dark), arch: 'pointed' });
  gate('Portón de catedral', 4, 4, strapped([86, 34, 28], bands4, GOLD, 4, 4, GOLD), { back: back([86, 34, 28]), arch: 'pointed' });
  gate('Portón de hierro remachado', 4, 4, (a, px, py) => {
    const pl = (Math.floor(px / 16) + Math.floor(py / 16)) % 2 ? 0.92 : 1, edge = px % 16 === 0 || py % 16 === 0;
    if (Math.abs(px - 31.5) < 1) return [24, 24, 28];
    if (edge) return a.sh(ironPlate, 0.6);
    if (px % 8 === 4 && py % 8 === 4) return IRON_HI;
    return a.sh(ironPlate, pl * (0.92 + pixNoise(px & 15, py & 15, 17) * 0.16));
  }, { back: colorTile(ironPlate), sound: 'metal' });
  gate('Portón mediano de roble', 2, 3, strapped(oak, bands3, IRON_HI, 2, 3), { back: back(oak) });
  gate('Portón mediano de abeto', 2, 3, strapped(spruce, bands3, IRON_HI, 2, 3), { back: back(spruce) });
  gate('Portón mediano en arco', 2, 3, strapped(dark, bands3, IRON_HI, 2, 3), { back: back(dark), arch: 'round' });
  gate('Portón de granero', 4, 3, (a, px, py) => {
    const c = [132, 44, 36], frame = [226, 220, 205], u = px % 32, v = py % 48;
    if (u < 2 || u >= 30 || py < 2 || py >= 46 || Math.abs(py - 23.5) < 2) return frame;
    const inY = v < 24 ? v : v - 24, dg = Math.abs(u - inY * 28 / 24), dg2 = Math.abs(u - (28 - inY * 28 / 24));
    if (dg < 1.5 || dg2 < 1.5) return frame;
    return boards(a, c, px, py);
  }, { back: back([132, 44, 36]) });

  const bridge = (name, w, h, c, chain) => BIG9.bridges.push(defineBig({ name, W: w, w, h, sides: 1, bridge: true, sound: 'wood', back: back(c),
    img: (a, px, py, x, y) => {
      if (y < 2) return a.sh(c, 0.55); // junta entre tablones
      if ((y === 4 || y === 13) && x % 5 === 2) return chain;
      if (x < 2 || x > 13) return metalPlate(a, x, y); // pletinas de hierro a lo largo
      return a.sh(c, 0.9 + pixNoise(x, (y + (px >> 4) * 3) & 15, 29) * 0.18);
    } }));
  bridge('Puente levadizo de roble', 3, 5, oak, IRON_HI);
  bridge('Puente levadizo de roble oscuro', 3, 5, dark, IRON_HI);
  bridge('Puente levadizo ancho', 5, 6, spruce, IRON_HI);
  bridge('Puente levadizo pequeño', 2, 3, oak, IRON_HI);
}

// ---------- Más modelos de puerta (se pueden apilar y hacer dobles como las demás) ----------
const DOOR9 = [];
{
  const tiles = (paint) => [newTile((a, t) => paint(a, t, false)), newTile((a, t) => paint(a, t, true))];
  const door = (name, paint, sound) => {
    const [l, u] = tiles(paint), base = defineDoor(name, l, u);
    addDoorMirror(base);
    if (sound) for (let s = 0; s < 16; s++) BLOCKS[base + s].sound = sound;
    DOOR9.push(base);
  };
  const plankCol = (a, c, x, y) => { const b = Math.floor(x / 4); return x % 4 === 3 ? a.sh(c, 0.62) : a.sh(c, 0.9 + ((b * 7) % 5) * 0.04 + pixNoise(x, y, 33) * 0.08); };
  const IRON = [62, 62, 68], HI = [120, 120, 128], GOLD = [214, 170, 58];
  // Tablas con bisagras largas de hierro.
  const plank = (c, strap, knob) => (a, t, up) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const band = up ? y >= 3 && y < 5 : y >= 11 && y < 13;
      a.px(t, x, y, band && x < 13 ? (x % 4 === 1 ? HI : strap) : plankCol(a, c, x, y));
    }
    if (!up) { a.px(t, 13, 2, knob); a.px(t, 13, 3, knob); a.px(t, 12, 3, knob); }
  };
  door('Puerta medieval de roble', plank([128, 88, 48], IRON, HI));
  door('Puerta medieval de roble oscuro', plank([66, 44, 28], IRON, HI));
  door('Puerta medieval de abeto', plank([96, 66, 40], IRON, HI));
  door('Puerta con herrajes dorados', plank([74, 40, 26], GOLD, GOLD));
  // Con clavos en rejilla.
  door('Puerta claveteada', (a, t, up) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, x % 5 === 2 && y % 5 === 2 ? HI : plankCol(a, [84, 54, 32], x, y));
    if (!up) { a.px(t, 13, 1, IRON); a.px(t, 13, 2, HI); }
  });
  // De mazmorra: hierro con ventanuco enrejado.
  door('Puerta de mazmorra', (a, t, up) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const hole = up && x >= 4 && x < 12 && y >= 4 && y < 11;
      if (hole) { if (x % 3 === 1 || y === 7) a.px(t, x, y, [30, 30, 34]); else a.px(t, x, y, [0, 0, 0], 0); continue; }
      a.px(t, x, y, x % 7 === 0 || y % 7 === 0 ? a.sh(IRON, 0.7) : x % 7 === 3 && y % 7 === 3 ? HI : a.sh(IRON, 1.1 + pixNoise(x, y, 8) * 0.25));
    }
  }, 'metal');
  // De taberna: con ventanita redonda arriba.
  door('Puerta de taberna', (a, t, up) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const dx = x - 7.5, dy = y - 7.5, r = Math.hypot(dx, dy);
      if (up && r < 3.6) { a.px(t, x, y, [245, 200, 110], 170); continue; }
      if (up && r < 5) { a.px(t, x, y, [52, 34, 22]); continue; }
      a.px(t, x, y, x < 2 || x > 13 ? a.sh([110, 72, 42], 0.8) : plankCol(a, [110, 72, 42], x, y));
    }
    if (!up) { a.px(t, 12, 2, HI); a.px(t, 12, 3, HI); }
  });
  // De establo: partida por la mitad, con la cruz.
  door('Puerta de establo', (a, t, up) => {
    const c = [120, 60, 42], fr = [205, 195, 175];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const e = x < 2 || x > 13 || (up ? y < 2 : y > 13), d = Math.abs(x - y) < 1.2 || Math.abs(15 - x - y) < 1.2;
      a.px(t, x, y, e || d ? a.sh(fr, 0.95 + pixNoise(x, y, 5) * 0.1) : plankCol(a, c, x, y));
    }
  });
  // Pintadas, con cuarterones.
  const panel = (c) => (a, t, up) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const inP = x >= 3 && x <= 12 && y >= 3 && y <= 12, edge = inP && (x === 3 || x === 12 || y === 3 || y === 12);
      a.px(t, x, y, a.sh(c, edge ? 0.72 : inP ? 1.08 : 0.94 + pixNoise(x, y, 3) * 0.08));
    }
    if (!up) { a.px(t, 13, 2, GOLD); a.px(t, 13, 3, GOLD); }
  };
  door('Puerta verde', panel([54, 104, 66]));
  door('Puerta roja', panel([150, 44, 38]));
  door('Puerta azul', panel([48, 84, 142]));
  door('Puerta blanca', panel([226, 224, 216]));
  door('Puerta negra', panel([40, 40, 44]));
  // Con vidriera.
  door('Puerta con vidriera', (a, t, up) => {
    const cols = [[190, 50, 50], [50, 90, 190], [220, 180, 60], [60, 150, 90]];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (up && x >= 3 && x <= 12 && y >= 2 && y <= 13) {
        if ((x + y) % 5 === 0 || (x - y + 15) % 5 === 0) a.px(t, x, y, [36, 36, 40]);
        else a.px(t, x, y, cols[(Math.floor((x + y) / 5) + Math.floor((x - y + 15) / 5) * 2) & 3], 190);
      } else a.px(t, x, y, plankCol(a, [78, 50, 30], x, y));
    }
    if (!up) { a.px(t, 13, 2, GOLD); a.px(t, 13, 3, GOLD); }
  });
}

// ---------- Muebles ----------
const FURN9 = { chairs: [], tables: [], shelves: [], misc: [] };
{
  const woods = [['roble', T.PLANKS], ['abeto', T.SPRUCE_PLANKS], ['abedul', T.BIRCH_PLANKS], ['roble oscuro', sideTex(WOOD.darkOak.planks)], ['cerezo', sideTex(WOOD.cherry.planks)], ['acacia', sideTex(WOOD.acacia.planks)], ['mangle', sideTex(WOOD.mangrove.planks)]];
  const RED = [150, 40, 40], BLUE = [48, 70, 140], GREEN = [50, 100, 60], GOLD = [214, 170, 58], CLOTH = [226, 220, 205], IRON = [60, 60, 66], PAPER = [226, 214, 180];
  const legs = (t, h, m = 1, w = 2) => [[m, 0, m, m + w, h, m + w, t], [16 - m - w, 0, m, 16 - m, h, m + w, t], [m, 0, 16 - m - w, m + w, h, 16 - m, t], [16 - m - w, 0, 16 - m - w, 16 - m, h, 16 - m, t]];
  const furn = (list, name, parts, opts) => { const id = defineModel(name, parts, Object.assign({ sound: 'wood' }, opts)); list.push(id); return id; };
  const chair = (w, cushion) => [...legs(w, 8, 2, 2), [2, 8, 2, 14, 10, 14, w], ...(cushion ? [[3, 10, 3, 13, 11, 13, cushion]] : [])];
  for (const [n, t] of woods) {
    furn(FURN9.chairs, 'Silla alta de ' + n, [...chair(t), [2, 10, 12, 4, 24, 14, t], [12, 10, 12, 14, 24, 14, t], [4, 14, 12.5, 12, 16, 13.5, t], [4, 19, 12.5, 12, 21, 13.5, t], [2, 22, 12, 14, 24, 14, t]]);
    furn(FURN9.chairs, 'Silla con cojín de ' + n, [...chair(t, RED), [2, 10, 12, 14, 20, 14, t]]);
    furn(FURN9.tables, 'Mesa de taberna de ' + n, [[0, 13, 0, 16, 16, 16, t], [2, 0, 6, 5, 13, 10, t], [11, 0, 6, 14, 13, 10, t], [1, 0, 3, 6, 2, 13, t], [10, 0, 3, 15, 2, 13, t], [5, 7, 7, 11, 9, 9, t]]);
    furn(FURN9.tables, 'Mesa de banquete de ' + n, [[0, 14, 0, 16, 16, 16, t], ...legs(t, 14, 1, 3)]);
    furn(FURN9.shelves, 'Estantería de ' + n, [[0, 0, 0, 16, 16, 1, t], [0, 0, 0, 1, 16, 8, t], [15, 0, 0, 16, 16, 8, t], [1, 0, 1, 15, 2, 8, t], [1, 7, 1, 15, 9, 8, t], [1, 14, 1, 15, 16, 8, t]]);
  }
  const W = T.PLANKS, D = sideTex(WOOD.darkOak.planks), S = T.SPRUCE_PLANKS;
  furn(FURN9.chairs, 'Trono de roble', [...legs(D, 8, 1, 3), [1, 8, 1, 15, 10, 15, D], [2, 10, 2, 14, 11, 14, RED], [1, 10, 12, 15, 28, 15, D], [3, 11, 11.5, 13, 26, 12, RED], [1, 10, 1, 3, 15, 12, D], [13, 10, 1, 15, 15, 12, D], [0, 15, 1, 3, 16, 12, GOLD], [13, 15, 1, 16, 16, 12, GOLD], [6, 28, 13, 10, 30, 14, GOLD], [1, 28, 13, 3, 29, 14, GOLD], [13, 28, 13, 15, 29, 14, GOLD]]);
  furn(FURN9.chairs, 'Trono de piedra', [[1, 0, 1, 15, 10, 15, T.STONE_BRICK], [2, 10, 2, 14, 11, 14, BLUE], [1, 10, 12, 15, 30, 15, T.STONE_BRICK], [1, 10, 1, 3, 15, 12, T.STONE_BRICK], [13, 10, 1, 15, 15, 12, T.STONE_BRICK]]);
  furn(FURN9.chairs, 'Banqueta de tres patas', [[2, 0, 7, 4, 8, 9, W], [12, 0, 3, 14, 8, 5, W], [12, 0, 11, 14, 8, 13, W], [2, 8, 2, 14, 10, 14, W]]);
  furn(FURN9.chairs, 'Tronco para sentarse', [[3, 0, 3, 13, 9, 13, T.LOG_SIDE], [4, 9, 4, 12, 9.5, 12, T.LOG_TOP]], { round: true });
  furn(FURN9.chairs, 'Banco de taberna', [[0, 7, 4, 16, 9, 12, W], [2, 0, 5, 4, 7, 11, W], [12, 0, 5, 14, 7, 11, W], [4, 3, 7, 12, 5, 9, W]]);
  furn(FURN9.tables, 'Mesa con mantel rojo', [[0, 14, 0, 16, 16, 16, RED], [0, 8, 0, 16, 14, 1, RED], [0, 8, 15, 16, 14, 16, RED], [0, 8, 1, 1, 14, 15, RED], [15, 8, 1, 16, 14, 15, RED], ...legs(W, 14, 2, 2)]);
  furn(FURN9.tables, 'Mesa con mantel blanco', [[0, 14, 0, 16, 16, 16, CLOTH], [0, 8, 0, 16, 14, 1, CLOTH], [0, 8, 15, 16, 14, 16, CLOTH], [0, 8, 1, 1, 14, 15, CLOTH], [15, 8, 1, 16, 14, 15, CLOTH], ...legs(W, 14, 2, 2)]);
  furn(FURN9.tables, 'Mesa redonda de madera', [[1, 14, 4, 15, 16, 12, W], [4, 14, 1, 12, 16, 15, W], [2, 14, 2, 14, 16, 14, W], [6, 2, 6, 10, 14, 10, W], [3, 0, 3, 13, 2, 13, W]], { round: true });
  furn(FURN9.tables, 'Escritorio con pergamino', [[0, 13, 0, 16, 16, 16, D], [1, 0, 1, 15, 13, 7, D], [2, 3, 7, 14, 4, 7.5, GOLD], [2, 8, 7, 14, 9, 7.5, GOLD], [14, 0, 13, 15, 13, 15, D], [1, 0, 13, 2, 13, 15, D], [3, 16, 4, 12, 16.5, 12, PAPER], [12.5, 16, 9, 14, 19, 10.5, [30, 30, 40]], [13, 19, 9.5, 13.5, 23, 10, CLOTH]]);
  furn(FURN9.tables, 'Mesa de carnicero', [[0, 11, 0, 16, 16, 16, S], ...legs(S, 11, 0, 3), [2, 16, 3, 7, 18, 13, [170, 60, 56]], [9, 16, 7, 14, 16.5, 8, IRON], [8, 16, 7, 9, 17, 8, W]]);
  // Estantes con cosas.
  const ledge = (t) => [[0, 7, 0, 16, 9, 8, t], [2, 3, 0, 4, 7, 5, IRON], [12, 3, 0, 14, 7, 5, IRON]];
  const shelf = (name, things) => furn(FURN9.shelves, name, [...ledge(W), ...things], { wall: true });
  const JAR = [150, 120, 70], JAR2 = [90, 120, 90], BOTTLE = [50, 95, 60], BOTTLE2 = [100, 50, 40], PLATE = [222, 218, 205];
  shelf('Estante con tarros', [[1.5, 9, 2, 5.5, 14, 6, JAR], [2, 14, 2.5, 5, 15, 5.5, W], [6.5, 9, 2, 9.5, 13, 5, JAR2], [7, 13, 2.5, 9, 14, 4.5, W], [10.5, 9, 2, 14.5, 15, 6, BOTTLE2], [11, 15, 2.5, 14, 16, 5.5, W]]);
  shelf('Estante con botellas', [[2, 9, 3, 4, 14, 5, BOTTLE], [2.5, 14, 3.5, 3.5, 17, 4.5, BOTTLE], [5.5, 9, 3, 7.5, 14, 5, BOTTLE2], [6, 14, 3.5, 7, 17, 4.5, BOTTLE2], [9, 9, 3, 11, 14, 5, BOTTLE], [9.5, 14, 3.5, 10.5, 17, 4.5, BOTTLE], [12.5, 9, 3, 14.5, 14, 5, BOTTLE2], [13, 14, 3.5, 14, 17, 4.5, BOTTLE2]]);
  shelf('Estante con platos', [[1, 9, 0.5, 7, 15, 1.5, PLATE], [2, 10, 1.5, 6, 14, 2, PLATE], [9, 9, 0.5, 15, 15, 1.5, [150, 170, 200]], [10, 10, 1.5, 14, 14, 2, [150, 170, 200]], [4, 9, 4, 12, 9.5, 7, PLATE], [5, 9.5, 4, 11, 10, 7, PLATE]]);
  shelf('Estante con quesos', [[1.5, 9, 2, 6.5, 12, 7, [226, 190, 80]], [8, 9, 2, 13, 12, 7, [216, 170, 70]], [10.5, 12, 3, 14, 14, 6.5, [232, 200, 96]]]);
  shelf('Estante con libros', [[1, 9, 1, 3, 15, 7, RED], [3, 9, 1, 5, 16, 7, BLUE], [5, 9, 1, 7, 14, 7, GREEN], [7, 9, 1, 9, 15, 7, [90, 60, 30]], [9.5, 9, 1, 14.5, 10, 7, RED], [9.5, 10, 1, 14.5, 11, 7, GOLD]]);
  shelf('Estante con especias', [[1.5, 9, 3, 3.5, 12, 5, [190, 90, 40]], [4.5, 9, 3, 6.5, 12, 5, [210, 180, 60]], [7.5, 9, 3, 9.5, 12, 5, [90, 130, 60]], [10.5, 9, 3, 12.5, 12, 5, [150, 50, 50]], [13, 9, 3, 15, 12, 5, [230, 225, 215]]]);
  furn(FURN9.shelves, 'Alacena con vajilla', [[0, 0, 0, 16, 16, 2, W], [0, 0, 0, 1, 16, 10, W], [15, 0, 0, 16, 16, 10, W], [1, 0, 2, 15, 7, 10, W], [1, 14, 0, 15, 16, 10, W], [1, 7, 0, 15, 8, 10, W], [2, 8, 2, 7, 13, 3, PLATE], [9, 8, 2, 14, 13, 3, [150, 170, 200]], [3, 1, 10, 7, 6, 10.5, D], [9, 1, 10, 13, 6, 10.5, D], [7, 3, 10.5, 8, 4, 11, GOLD], [8, 3, 10.5, 9, 4, 11, GOLD]]);
  furn(FURN9.misc, 'Perchero de pared', [[1, 11, 0, 15, 13, 1, W], [3, 9, 0.5, 4, 11, 2, IRON], [8, 9, 0.5, 9, 11, 2, IRON], [12, 9, 0.5, 13, 11, 2, IRON]], { wall: true });
  furn(FURN9.misc, 'Tonel con grifo', [[2, 0, 2, 14, 16, 14, W], [1, 3, 1, 15, 5, 15, IRON], [1, 11, 1, 15, 13, 15, IRON], [7, 5, 14, 9, 7, 16, GOLD], [7, 3.5, 15, 9, 5, 16, GOLD]]);
}

// ---------- Comida ----------
const FOOD9 = { plates: [], food: [], drinks: [], hanging: [] };
{
  const PL = [226, 222, 208], WD = [120, 82, 46], WD2 = [98, 66, 38], TIN = [150, 152, 158], CL = [150, 96, 64], BREAD = [196, 142, 74], CRUST = [150, 98, 48];
  const MEAT = [150, 62, 48], ROAST = [122, 66, 34], FAT = [226, 200, 170], FISH = [150, 165, 175], FISH2 = [106, 118, 130], CHEESE = [228, 192, 84], RIND = [190, 145, 56];
  const APPLE = [190, 44, 40], PEAR = [176, 186, 70], GRAPE = [86, 44, 110], LEAF = [64, 120, 54], CARROT = [226, 126, 40], ONION = [196, 150, 90], GARLIC = [232, 226, 210], SOUP = [176, 110, 50], STEW = [120, 62, 34], BONE = [230, 224, 205], EGG = [240, 230, 205], SAUS = [136, 62, 44], HAM = [160, 70, 62], ROPE = [160, 130, 84], HERB = [86, 120, 60], IRON = [60, 60, 66];
  // Plato redondeado (dos capas).
  const plate = (c = PL) => [[4, 0, 2, 12, 1, 14, c], [2, 0, 4, 14, 1, 12, c], [3, 0, 3, 13, 1, 13, c], [2, 1, 3, 3, 1.5, 13, c], [13, 1, 3, 14, 1.5, 13, c], [3, 1, 2, 13, 1.5, 3, c], [3, 1, 13, 13, 1.5, 14, c]];
  const board = (c = WD) => [[2, 0, 3, 14, 1, 13, c]];
  const bowl = (c, liq) => [[5, 0, 5, 11, 1, 11, c], [4, 1, 3, 12, 4, 4, c], [4, 1, 12, 12, 4, 13, c], [3, 1, 4, 4, 4, 12, c], [12, 1, 4, 13, 4, 12, c], [4, 1, 4, 12, 3.2, 12, liq]];
  // Platos, comida y bebidas: van encima de algo (una mesa, una encimera, el suelo). Sin esto se
  // quedaban flotando al quitar la mesa de debajo, y se podían poner en el aire.
  const foodM = (list, name, parts, opts) => {
    const id = defineModel(name, parts, Object.assign({ solid: false, sound: 'cloth', noWet: true, canStay: (get, x, y, z) => solidBelow(get, x, y, z) }, opts));
    list.push(id); return id;
  };
  const P = (name, parts) => foodM(FOOD9.plates, name, parts);
  const F = (name, parts, o) => foodM(FOOD9.food, name, parts, o);
  const D = (name, parts, o) => foodM(FOOD9.drinks, name, parts, o);

  P('Plato vacío', plate());
  P('Plato de barro', plate(CL));
  P('Plato de estaño', plate(TIN));
  P('Plato con carne asada', [...plate(), [4, 1, 5, 12, 4, 11, ROAST], [5, 4, 6, 11, 4.5, 10, [146, 84, 44]], [12, 2, 7, 14, 3, 9, BONE]]);
  P('Plato con filete', [...plate(), [4, 1, 4, 12, 2.5, 12, MEAT], [5, 2.5, 5, 7, 2.8, 11, FAT]]);
  P('Plato con pollo asado', [...plate(), [5, 1, 5, 11, 5, 11, [186, 122, 50]], [3.5, 2, 6, 5, 4, 8, [176, 112, 46]], [11, 2, 6, 12.5, 4, 8, [176, 112, 46]], [6, 3, 11, 7.5, 4.5, 12.5, BONE], [8.5, 3, 11, 10, 4.5, 12.5, BONE]]);
  P('Plato con pescado', [...plate(), [3, 1, 6, 11, 3, 10, FISH], [11, 1, 5, 13, 2.5, 11, FISH2], [4, 1, 7, 5, 3.2, 8, [30, 30, 30]]]);
  P('Plato con salchichas', [...plate(), [3, 1, 4, 13, 2.5, 6, SAUS], [3, 1, 7, 13, 2.5, 9, SAUS], [3, 1, 10, 13, 2.5, 12, SAUS]]);
  P('Plato con huevos', [...plate(), [4, 1, 4, 8, 1.5, 8, EGG], [8.5, 1, 8, 12, 1.5, 12, EGG], [5, 1.5, 5, 7, 2, 7, [236, 180, 40]], [9.5, 1.5, 9, 11, 2, 11, [236, 180, 40]]]);
  P('Plato de fruta', [...plate(), [4, 1, 4, 8, 5, 8, APPLE], [8, 1, 8, 12, 5, 12, PEAR], [8.5, 1, 3.5, 12, 3.5, 7, GRAPE], [5.5, 5, 5.5, 6.5, 6, 6.5, LEAF]]);
  P('Plato de verdura', [...plate(), [3, 1, 4, 10, 2.5, 6, CARROT], [5, 1, 7, 12, 2.5, 9, CARROT], [4, 1, 9.5, 8, 3, 12, LEAF], [9, 1, 10, 12, 3, 13, [190, 170, 90]]]);
  P('Tabla de quesos', [...board(), [3, 1, 4, 8, 4, 9, CHEESE], [3, 4, 4, 8, 4.3, 9, RIND], [9, 1, 5, 13, 3, 8, [240, 230, 190]], [9, 1, 9, 13, 2, 12, RIND], [4, 1, 10, 8, 2, 12, BREAD]]);
  P('Tabla de embutidos', [...board(WD2), [3, 1, 4, 13, 3, 6, SAUS], [3, 1, 7, 7, 1.5, 11, HAM], [8, 1, 7, 12, 1.5, 11, HAM], [4, 1.5, 8, 6, 1.8, 10, FAT], [9, 1.5, 8, 11, 1.8, 10, FAT]]);
  P('Bandeja de pan', [...board(), [3, 1, 4, 13, 5, 8, BREAD], [3, 5, 4.5, 13, 5.5, 7.5, CRUST], [4, 1, 9, 9, 3, 12, BREAD], [10, 1, 9, 13, 3, 12, CRUST]]);
  P('Cochinillo asado', [[0, 0, 2, 16, 1, 14, WD], [2, 1, 4, 11, 7, 12, [176, 104, 58]], [11, 1, 5, 15, 6, 11, [186, 112, 64]], [14, 2, 7, 15.5, 3.5, 9, APPLE], [3, 7, 6, 10, 7.5, 10, [146, 84, 44]], [1, 3, 7, 2, 4, 9, [176, 104, 58]]]);
  P('Cuenco de sopa', bowl(CL, SOUP));
  P('Cuenco de estofado', [...bowl(WD, STEW), [5, 3.2, 5, 7, 3.6, 7, CARROT], [8, 3.2, 8, 10, 3.6, 10, MEAT]]);
  P('Cuenco de gachas', bowl(WD2, [226, 214, 176]));
  P('Olla con asa', [[3, 0, 3, 13, 7, 13, IRON], [2, 7, 2, 14, 8, 14, IRON], [4, 7, 4, 12, 7.5, 12, STEW], [7, 8, 2.5, 9, 13, 3.5, IRON], [7, 8, 12.5, 9, 13, 13.5, IRON], [7, 12, 3, 9, 13, 13, IRON]]);

  F('Hogaza de pan', [[3, 0, 4, 13, 5, 12, BREAD], [4, 5, 5, 12, 6, 11, CRUST], [6, 6, 6, 7, 6.2, 10, [226, 190, 130]], [9, 6, 6, 10, 6.2, 10, [226, 190, 130]]]);
  F('Barra de pan', [[1, 0, 6, 15, 3.5, 10, BREAD], [2, 3.5, 6.5, 14, 4, 9.5, CRUST]]);
  F('Rueda de queso', [[2, 0, 4, 14, 5, 12, CHEESE], [4, 0, 2, 12, 5, 14, CHEESE], [3, 0, 3, 13, 5, 13, CHEESE], [4, 5, 4, 12, 5.2, 12, RIND]], { round: true });
  F('Tarta de frutas', [[2, 0, 2, 14, 3, 14, CRUST], [3, 3, 3, 13, 3.5, 13, [160, 40, 60]], [4, 3.5, 4, 6, 4, 6, APPLE], [9, 3.5, 5, 11, 4, 7, GRAPE], [6, 3.5, 9, 8, 4, 11, APPLE]], { round: true });
  F('Empanada', [[3, 0, 3, 13, 4, 13, BREAD], [4, 4, 4, 12, 5, 12, CRUST], [7, 5, 7, 9, 5.3, 9, [90, 60, 30]]], { round: true });
  F('Pastel de carne', [[2, 0, 2, 14, 5, 14, CRUST], [3, 5, 3, 13, 6, 13, BREAD], [7, 6, 7, 9, 6.5, 9, MEAT]], { round: true });
  F('Montón de manzanas', [[2, 0, 2, 7, 5, 7, APPLE], [9, 0, 2, 14, 5, 7, APPLE], [2, 0, 9, 7, 5, 14, [170, 40, 36]], [9, 0, 9, 14, 5, 14, APPLE], [5, 5, 5, 11, 10, 11, [200, 56, 44]]]);
  F('Racimo de uvas', [[6, 8, 7, 10, 9, 9, LEAF], [5, 5, 6, 8, 8, 9, GRAPE], [8, 5, 7, 11, 8, 10, GRAPE], [6, 2, 6, 10, 5, 10, GRAPE], [7, 0, 7, 9, 2, 9, GRAPE]]);
  F('Calabaza pequeña', [[3, 0, 3, 13, 8, 13, [214, 124, 40]], [6, 8, 6, 10, 9, 10, [100, 110, 50]], [7, 9, 7, 9, 10, 9, [100, 110, 50]]], { round: true });
  F('Montón de zanahorias', [[2, 0, 3, 13, 2, 6, CARROT], [3, 0, 7, 14, 2, 10, CARROT], [4, 2, 5, 13, 4, 8, CARROT], [13, 0, 3, 15, 2, 6, LEAF], [14, 0, 7, 16, 2, 10, LEAF], [13, 2, 5, 15, 4, 8, LEAF]]);
  F('Cesta de pescado', [[2, 0, 2, 14, 7, 14, [150, 116, 70]], [3, 7, 3, 13, 8, 13, FISH], [4, 8, 4, 12, 9, 7, FISH2], [5, 8, 8, 13, 9, 11, FISH]]);
  F('Cesta de huevos', [[2, 0, 2, 14, 6, 14, [150, 116, 70]], [3, 6, 3, 13, 7, 13, [190, 170, 110]], [3, 7, 3, 7, 10, 7, EGG], [9, 7, 3, 13, 10, 7, EGG], [3, 7, 9, 7, 10, 13, EGG], [9, 7, 9, 13, 10, 13, EGG], [6, 8, 6, 10, 11, 10, EGG]]);
  F('Caja de verduras', [[1, 0, 1, 15, 8, 15, WD], [1, 8, 1, 15, 8.5, 15, WD2], [2, 8.5, 2, 7, 12, 7, [100, 140, 60]], [9, 8.5, 2, 14, 11, 7, CARROT], [2, 8.5, 9, 7, 11, 14, ONION], [9, 8.5, 9, 14, 12, 14, [190, 60, 50]]], { solid: true });
  F('Saco de harina', [[3, 0, 3, 13, 12, 13, [224, 216, 196]], [5, 12, 5, 11, 14, 11, [224, 216, 196]], [5, 14, 5, 11, 15, 11, ROPE]], { solid: true });
  F('Saco de patatas', [[2, 0, 2, 14, 10, 14, [150, 120, 80]], [4, 10, 4, 12, 12, 12, [186, 150, 96]]], { solid: true });

  D('Jarra de cerveza', [[5, 0, 5, 11, 7, 11, WD], [5, 2, 4.5, 11, 3, 11.5, IRON], [5, 5, 4.5, 11, 6, 11.5, IRON], [6, 7, 6, 10, 8, 10, [240, 236, 220]], [11, 2, 7, 13, 3, 9, WD], [11, 5, 7, 13, 6, 9, WD], [12, 3, 7, 13, 5, 9, WD]]);
  D('Jarra de vino', [[5, 0, 5, 11, 8, 11, CL], [6, 8, 6, 10, 11, 10, CL], [5.5, 11, 5.5, 10.5, 12, 10.5, CL], [11, 3, 7, 12, 9, 9, CL], [6.5, 12, 6.5, 9.5, 12.2, 9.5, [80, 20, 40]]]);
  D('Copa de vino', [[6, 0, 6, 10, 0.5, 10, [214, 170, 58]], [7.5, 0.5, 7.5, 8.5, 4, 8.5, [214, 170, 58]], [6, 4, 6, 10, 8, 10, [214, 170, 58]], [6.5, 8, 6.5, 9.5, 8.1, 9.5, [110, 20, 40]]], { round: true });
  D('Botella de vino', [[6, 0, 6, 10, 8, 10, [40, 74, 50]], [7, 8, 7, 9, 13, 9, [40, 74, 50]], [7, 13, 7, 9, 14, 9, [120, 40, 40]], [6, 3, 5.8, 10, 6, 6, [226, 214, 180]]], { round: true });
  D('Botella de aguardiente', [[5, 0, 6, 11, 7, 10, [150, 110, 60]], [7, 7, 7, 9, 11, 9, [150, 110, 60]], [7, 11, 7, 9, 12, 9, WD]], { round: true });
  D('Cuerno para beber', [[6, 3, 7, 10, 7, 9, [216, 202, 170]], [9, 5, 7, 12, 9, 9, [216, 202, 170]], [11, 8, 7, 13, 12, 9, [196, 176, 140]], [12, 11, 7, 13.5, 14, 9, [150, 120, 90]], [6, 0, 7, 10, 3, 9, WD2]]);

  // Cuelga del techo: un gancho y lo que lleve.
  const hook = [[7.5, 14, 7.5, 8.5, 16, 8.5, IRON]];
  const H = (name, parts) => { const id = defineModel(name, [...hook, ...parts], { hang: true, sound: 'cloth', noWet: true }); FOOD9.hanging.push(id); return id; };
  H('Jamón colgado', [[7.5, 12, 7.5, 8.5, 14, 8.5, ROPE], [6.5, 10, 6.5, 9.5, 12, 9.5, BONE], [5, 6, 5, 11, 10, 11, HAM], [4, 1, 4, 12, 6, 12, HAM], [5, 0, 5, 11, 1, 11, [130, 54, 46]]]);
  H('Paleta curada', [[7.5, 11, 7.5, 8.5, 14, 8.5, ROPE], [6, 7, 6, 10, 11, 10, [170, 110, 80]], [5, 2, 4, 11, 7, 12, [150, 74, 60]]]);
  H('Ristra de salchichas', [[7, 12, 7, 9, 14, 9, ROPE], [6.5, 9, 6.5, 9.5, 12, 9.5, SAUS], [7, 8, 7, 9, 9, 9, ROPE], [6.5, 5, 6.5, 9.5, 8, 9.5, SAUS], [7, 4, 7, 9, 5, 9, ROPE], [6.5, 1, 6.5, 9.5, 4, 9.5, SAUS]]);
  H('Chorizos colgados', [[3, 13, 7.5, 13, 14, 8.5, IRON], [3.5, 5, 7, 5.5, 13, 9, SAUS], [7, 3, 7, 9, 13, 9, [150, 56, 40]], [10.5, 6, 7, 12.5, 13, 9, SAUS]]);
  H('Ristra de ajos', [[7.5, 0, 7.5, 8.5, 14, 8.5, ROPE], [6, 11, 6, 10, 13, 10, GARLIC], [5, 8, 7, 8, 10, 10, GARLIC], [8, 8, 6, 11, 10, 9, GARLIC], [6, 5, 6, 10, 7, 10, GARLIC], [6.5, 2, 6.5, 9.5, 4, 9.5, GARLIC]]);
  H('Ristra de cebollas', [[7.5, 0, 7.5, 8.5, 14, 8.5, ROPE], [5.5, 10, 5.5, 10.5, 13, 10.5, ONION], [4.5, 6, 6, 8, 9, 10, ONION], [8, 6, 6, 11.5, 9, 10, [176, 124, 70]], [6, 2, 6, 10, 5, 10, ONION]]);
  H('Ristra de pimientos', [[7.5, 0, 7.5, 8.5, 14, 8.5, ROPE], [6, 10, 7, 7.5, 13.5, 9, [180, 40, 30]], [8.5, 10, 7, 10, 13.5, 9, [160, 34, 26]], [6, 6, 7, 7.5, 9.5, 9, [190, 44, 32]], [8.5, 6, 7, 10, 9.5, 9, [180, 40, 30]], [6.5, 2, 7, 9.5, 5.5, 9, [160, 34, 26]]]);
  H('Manojo de hierbas', [[7, 12, 7, 9, 14, 9, ROPE], [6, 8, 6, 10, 12, 10, HERB], [5, 3, 5, 11, 8, 11, [106, 136, 70]], [4, 1, 6, 12, 3, 10, HERB]]);
  H('Manojo de lavanda', [[7, 12, 7, 9, 14, 9, ROPE], [6, 8, 6, 10, 12, 10, HERB], [5, 3, 5, 11, 8, 11, [130, 104, 180]], [6, 1, 6, 10, 3, 10, [150, 124, 200]]]);
  H('Pescado seco colgado', [[7.5, 11, 7.5, 8.5, 14, 8.5, ROPE], [7, 3, 5, 9, 11, 11, FISH], [7, 0, 6, 9, 3, 10, FISH2], [6.8, 8, 6, 7, 9, 7, [30, 30, 30]]]);
  H('Conejo colgado', [[7.5, 11, 7.5, 8.5, 14, 8.5, ROPE], [6, 4, 6, 10, 11, 10, [150, 120, 96]], [5, 8, 7, 6, 11, 9, [150, 120, 96]], [10, 8, 7, 11, 11, 9, [150, 120, 96]], [6.5, 1, 7, 7.5, 4, 8, [130, 100, 80]], [8.5, 1, 7, 9.5, 4, 8, [130, 100, 80]]]);
  H('Queso en red', [[7.5, 11, 7.5, 8.5, 14, 8.5, ROPE], [4, 3, 4, 12, 11, 12, CHEESE], [4, 6, 3.8, 12, 7, 12.2, ROPE], [3.8, 6, 4, 12.2, 7, 12, ROPE]]);
  H('Cazo colgado', [[7, 9, 7, 9, 14, 9, IRON], [4, 3, 4, 12, 9, 12, IRON], [3.5, 8, 3.5, 12.5, 9, 12.5, [84, 84, 92]]]);
  H('Gancho de carnicero', [[7, 8, 7, 9, 14, 9, IRON], [7, 6, 9, 9, 8, 11, IRON], [7, 8, 10, 9, 10, 11, IRON]]);
  // Barra de cocina: varias cosas colgadas de una pared.
  const WH = (name, parts) => { const id = defineModel(name, parts, { wall: true, sound: 'wood', noWet: true }); FOOD9.hanging.push(id); return id; };
  const bar = [[0, 13, 2, 16, 15, 4, WD2], [1, 13, 0, 3, 15, 2, WD2], [13, 13, 0, 15, 15, 2, WD2]];
  WH('Barra con jamones', [...bar, [3, 7, 1, 8, 13, 5, HAM], [4, 2, 1.5, 7, 7, 4.5, HAM], [9, 8, 1, 14, 13, 5, [150, 74, 60]], [10, 4, 1.5, 13, 8, 4.5, [150, 74, 60]]]);
  WH('Barra con ristras', [...bar, [2.5, 3, 2.5, 3.5, 13, 3.5, ROPE], [1.5, 8, 1.5, 4.5, 11, 4.5, GARLIC], [1.5, 4, 1.5, 4.5, 7, 4.5, GARLIC], [7.5, 2, 2.5, 8.5, 13, 3.5, ROPE], [6, 8, 1.5, 10, 11, 4.5, ONION], [6, 3, 1.5, 10, 6, 4.5, ONION], [12.5, 4, 2.5, 13.5, 13, 3.5, ROPE], [11.5, 8, 1.5, 14.5, 12, 4.5, [170, 40, 30]], [11.5, 4, 1.5, 14.5, 7, 4.5, [170, 40, 30]]]);
  WH('Barra con cazos', [...bar, [2.5, 11, 2.5, 3.5, 13, 3.5, IRON], [1, 5, 1, 5, 11, 5, IRON], [7.5, 9, 2.5, 8.5, 13, 3.5, IRON], [6, 3, 1, 10, 9, 5, [150, 96, 60]], [12.5, 8, 2.5, 13.5, 13, 3.5, IRON], [11, 4, 2, 15, 8, 4, TIN]]);
  WH('Barra con hierbas', [...bar, [2, 5, 1.5, 5, 13, 4.5, HERB], [7, 4, 1.5, 10, 13, 4.5, [130, 104, 180]], [11, 6, 1.5, 14, 13, 4.5, [106, 136, 70]]]);
}

// ---------- Cristal conectado ----------
// Cada cristal tiene 16 variantes de su textura, sin el borde en los lados que tocan a otro igual.
{
  const variants = new Map();
  const ctmFor = (base) => {
    if (variants.has(base)) return variants.get(base);
    const list = [];
    for (let m = 0; m < 16; m++) list.push(m === 0 ? base : newTile((a, t) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const sx = x === 0 && (m & 8) ? 1 : x === 15 && (m & 2) ? 14 : x, sy = y === 0 && (m & 1) ? 1 : y === 15 && (m & 4) ? 14 : y;
        const c = a.getPx(base, sx, sy);
        a.px(t, x, y, c, c[3]);
      }
    }));
    variants.set(base, list);
    return list;
  };
  for (const d of BLOCKS) {
    if (!d || d.mirror || !/^(Cristal|Panel de cristal)/.test(d.name) || /espejo/.test(d.name)) continue;
    d.ctm = ctmFor(d.tex[0]);
    // Paneles en línea recta: una sola pieza, sin las caras internas que se veían a través del cristal.
    if (d.connect === 'pane') {
      const orig = d.shapeFn, id = d.id;
      const along = (b) => [{ b: px16(b), skip: -1, o: null }];
      const alongX = along([0, 0, 7, 16, 16, 9]), alongZ = along([7, 0, 0, 9, 16, 16]);
      d.panel = 'pane' + id;
      d.shapeFn = (get, x, y, z, i, collide) => {
        if (collide) return orig(get, x, y, z, i, collide);
        const c = (k) => { const d2 = BLOCKS[get(x + DIR_XZ[k][0], y, z + DIR_XZ[k][1])]; return d2.connect === 'pane' || (d2.shape === 'cube' && d2.opaque && d2.solid); };
        const n = c(0), e = c(1), so = c(2), we = c(3);
        if (e && we && !n && !so) return alongX;
        if (n && so && !e && !we) return alongZ;
        return orig(get, x, y, z, i, collide);
      };
    }
  }
}

// ---------- Armas de asedio (la lógica está en js/siege.js) ----------
// Cada máquina ocupa varias celdas: la central es el bloque de verdad y las demás son "piezas" invisibles que dan
// volumen (se chocan con ellas y se puede apuntar a ellas). Cada una tiene 4 orientaciones armada y 4 ya disparada.
const SIEGE_WEAPONS = new Map();

// ¿La celda (x, y, z) pertenece a la máquina que está en main = [x, y, z]?
function siegeSpecAt(id) { return BLOCKS[id] && BLOCKS[id].siege; }
function siegeCoversSpec(s, m, x, y, z) { return Math.abs(x - m[0]) <= s.r && Math.abs(z - m[2]) <= s.r && y >= m[1] && y < m[1] + s.h; }
function siegeCovers(m, x, y, z) { return (x === m[0] && y === m[1] && z === m[2]) || Math.abs(x - m[0]) <= 2 && Math.abs(z - m[2]) <= 2 && y >= m[1] && y < m[1] + 7; }

// Máquina a la que pertenece una pieza. get: lector del mundo.
function siegeMainOf(get, x, y, z) {
  for (let dy = 0; dy >= -6; dy--) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    const s = siegeSpecAt(get(x + dx, y + dy, z + dz));
    if (s && siegeCoversSpec(s, [x + dx, y + dy, z + dz], x, y, z)) return [x + dx, y + dy, z + dz];
  }
  return null;
}

// Todas las celdas de la máquina: [x, y, z, id].
function siegeCells(id, x, y, z) {
  const s = BLOCKS[id].siege, out = [[x, y, z, id]];
  for (let dy = 0; dy < s.h; dy++) for (let dz = -s.r; dz <= s.r; dz++) for (let dx = -s.r; dx <= s.r; dx++) if (dx || dy || dz) out.push([x + dx, y + dy, z + dz, SIEGE_GHOST]);
  return out;
}

const SIEGE_GHOST = cube('Pieza de máquina de asedio', colorTile([96, 66, 40]), {
  ghost: true, shape: 'boxes', boxes: [{ b: [0, 0, 0, 1, 1, 1], skip: -1 }], opaque: false, blocksLight: false, cullSelf: false, noWet: true, sound: 'wood',
  interact: 'siege',
  // Si falta cualquier parte, la máquina entera se viene abajo.
  canStay: (get, x, y, z) => { const m = siegeMainOf(get, x, y, z); return !!m && BLOCKS[get(m[0], m[1], m[2])].canStay(get, m[0], m[1], m[2], get(m[0], m[1], m[2])); },
});

// Cajas en dieciseisavos respecto a la celda central; el frente (donde dispara) es el norte.
function defineSiege(spec) {
  const base = newIds(8);
  spec.base = base; spec.key = base;
  // Resistencia: impactos que aguanta. Las grandes y las de metal, más.
  spec.hp = spec.hp || (spec.r + 1) * 2 + (spec.gun ? 1 : 0);
  // Se separan juntas todas las piezas; luego cada una vuelve a su grupo (el brazo se mueve aparte).
  {
    const nf = spec.frame.length, na = (spec.arm || []).length, all = separateParts(spec.frame.concat(spec.arm || [], spec.loaded || []));
    spec.frame = all.slice(0, nf);
    if (spec.arm) spec.arm = all.slice(nf, nf + na);
    if (spec.loaded) spec.loaded = all.slice(nf + na);
  }
  SIEGE_WEAPONS.set(base, spec);
  const tex = colorTile(spec.frame[0][6]);
  if (spec.arm) { spec.armBoxes = rotParts(spec.arm, 0).map((b) => ({ b: b.b, t: b.t })); spec.pivot = spec.pivot16.map((v) => v / 16); }
  for (let s = 0; s < 8; s++) {
    const f = s & 3, fired = s >= 4;
    defBlock(base + s, spec.name, tex, {
      shape: 'boxes', boxes: rotParts(fired ? spec.frame : spec.frame.concat(spec.arm || [], spec.loaded || []), f),
      opaque: false, blocksLight: false, cullSelf: false, item: base, noWet: true, sound: spec.gun ? 'metal' : 'wood',
      interact: 'siege', siege: Object.assign(Object.create(spec), { f, fired }),
      place: (c) => base + dirFromLook(c.look.x, c.look.z),
      rotate: (id) => base + ((id - base) & 4) + (((id - base) & 3) + 1) % 4,
      canStay: (get, x, y, z, id) => siegeCells(id, x, y, z).every(([a, b, c, k]) => k === id || get(a, b, c) === SIEGE_GHOST),
    });
  }
  BLOCKS[base].itemBoxes = rotParts(spec.frame.concat(spec.arm || [], spec.loaded || []).map((p) => { // en el menú, a escala de un bloque
    const k = 1 / (spec.r * 2 + 1 > spec.h ? spec.r * 2 + 1 : spec.h), m = (16 - 16 * (spec.r * 2 + 1) * k) / 2 + 16 * spec.r * k;
    return [p[0] * k + m, p[1] * k, p[2] * k + m, p[3] * k + m, p[4] * k, p[5] * k + m, p[6]];
  }), 1);
  return base;
}

const SIEGE9 = [];
{
  const W = T.PLANKS, D = sideTex(WOOD.darkOak.planks), L = T.LOG_SIDE, IRON = [60, 60, 66], ROPE = [160, 130, 84], STONE = [138, 138, 138], BRONZE = [150, 106, 50], LEAD = [92, 96, 104];
  const R = Math.PI / 180;
  const wheel = (x, z, r = 7, c = D) => [[x, 0, z - r, x + 3, 2 * r, z + r, c], [x, r - 2, z - r - 1, x + 3, r + 2, z + r + 1, c], [x + 1, r - 1, z - 2, x + 2, r + 1, z + 2, IRON]];
  const add = (spec) => SIEGE9.push(defineSiege(spec));

  add({
    name: 'Catapulta', r: 1, h: 2, speed: 40, reload: 6, damage: 3, ammo: ['piedra', 'fuego', 'brea', 'explosiva', 'metralla'], minEl: 20 * R, maxEl: 75 * R, lift: 45 * R, height: 2.3, muzzle: 0.5,
    frame: [[-14, 2, -18, -10, 6, 30, D], [26, 2, -18, 30, 6, 30, D], [-14, 2, -18, 30, 6, -14, D], [-14, 2, 26, 30, 6, 30, D], ...wheel(-17, -8), ...wheel(30, -8), ...wheel(-17, 20), ...wheel(30, 20),
      [-13, 6, -8, -9, 30, -4, W], [25, 6, -8, 29, 30, -4, W], [-13, 28, -8, 29, 32, -4, D], [-13, 6, 4, -9, 10, 8, W], [25, 6, 4, 29, 10, 8, W], [-13, 8, -4, 29, 10, -2, ROPE], [-9, 6, 4, 25, 9, 7, L]],
    arm: [[6, 7, 3, 10, 11, 26, L], [3, 11, 20, 13, 13, 30, W], [3, 13, 20, 5, 15, 30, W], [11, 13, 20, 13, 15, 30, W], [5, 13, 20, 11, 15, 22, W], [5, 13, 28, 11, 15, 30, W]],
    loaded: [[6, 13, 23, 10, 18, 27, STONE]], pivot16: [8, 9, 5], swing: -105 * R,
  });
  add({
    name: 'Onagro', r: 1, h: 2, speed: 34, reload: 4, damage: 2.3, ammo: ['piedra', 'fuego', 'brea', 'metralla'], minEl: 15 * R, maxEl: 70 * R, lift: 40 * R, height: 2, muzzle: 0.5,
    frame: [[-12, 0, -20, -6, 8, 32, L], [22, 0, -20, 28, 8, 32, L], [-12, 0, -20, 28, 5, -14, D], [-12, 0, 26, 28, 5, 32, D], [-12, 8, -6, -6, 22, 0, W], [22, 8, -6, 28, 22, 0, W], [-12, 20, -8, 28, 25, -2, D], [-6, 3, 6, 22, 9, 12, ROPE], [-14, 2, 5, -12, 10, 13, IRON], [28, 2, 5, 30, 10, 13, IRON]],
    arm: [[6, 5, 7, 10, 9, 34, L], [5, 9, 29, 11, 13, 35, ROPE]], loaded: [[5, 13, 28, 11, 18, 34, STONE]], pivot16: [8, 7, 9], swing: -95 * R,
  });
  add({
    name: 'Mangonel', r: 1, h: 2, speed: 30, reload: 3, damage: 1.8, ammo: ['metralla', 'piedra', 'fuego'], minEl: 12 * R, maxEl: 65 * R, lift: 35 * R, height: 1.8, muzzle: 0.5,
    frame: [[-12, 0, -16, -8, 5, 28, W], [24, 0, -16, 28, 5, 28, W], [-12, 0, -16, 28, 4, -12, W], [-12, 0, 24, 28, 4, 28, W], ...wheel(-15, -6, 6), ...wheel(28, -6, 6), ...wheel(-15, 18, 6), ...wheel(28, 18, 6), [-12, 5, -2, -8, 22, 2, D], [24, 5, -2, 28, 22, 2, D], [-12, 20, -2, 28, 24, 2, D]],
    arm: [[6, 5, 6, 10, 8, 26, D], [2, 8, 18, 14, 10, 30, W], [2, 10, 18, 4, 12, 30, W], [12, 10, 18, 14, 12, 30, W], [4, 10, 18, 12, 12, 20, W], [4, 10, 28, 12, 12, 30, W]],
    loaded: [[5, 10, 21, 8, 13, 24, STONE], [8, 10, 23, 11, 13, 26, STONE], [6, 12, 23, 9, 15, 27, STONE]], pivot16: [8, 6, 8], swing: -100 * R,
  });
  add({
    name: 'Trebuchet', r: 2, h: 6, speed: 58, reload: 10, damage: 4.5, ammo: ['piedra', 'fuego', 'brea', 'explosiva', 'metralla'], minEl: 25 * R, maxEl: 80 * R, lift: 50 * R, height: 5.5, muzzle: 0.5,
    frame: [[-30, 0, -36, -24, 6, 52, L], [40, 0, -36, 46, 6, 52, L], [-30, 0, -36, 46, 6, -30, D], [-30, 0, 46, 46, 6, 52, D], [-30, 0, 8, 46, 6, 14, D],
      [-29, 6, -6, -23, 74, 0, L], [39, 6, -6, 45, 74, 0, L], [-29, 6, 16, -23, 74, 22, L], [39, 6, 16, 45, 74, 22, L], [-29, 72, -6, -23, 78, 22, D], [39, 72, -6, 45, 78, 22, D],
      [-29, 30, -6, -23, 34, 22, W], [39, 30, -6, 45, 34, 22, W], [-29, 6, -30, -25, 12, -6, D], [41, 6, -30, 45, 12, -6, D], [-29, 66, 6, 45, 70, 10, IRON]],
    arm: [[5, 64, -30, 11, 70, 62, L], [3, 42, -36, 13, 66, -24, D], [1, 44, -38, 15, 62, -22, IRON], [6, 62, 62, 10, 66, 68, ROPE]],
    loaded: [[4, 56, 60, 12, 64, 68, STONE]], pivot16: [8, 67, 8], swing: -115 * R,
  });
  add({
    name: 'Escorpión', r: 0, h: 2, speed: 62, reload: 2, damage: 1, flat: true, ammo: ['virote', 'virotefuego'], minEl: -25 * R, maxEl: 45 * R, lift: 0, height: 1.5, muzzle: 0.9,
    frame: [[7, 12, 2, 9, 18, 14, D], [6, 0, 7, 10, 2, 9, W], [2, 0, 12, 4, 15, 14, W], [12, 0, 12, 14, 15, 14, W], [7, 0, 0, 9, 16, 2, W], [4, 16, -6, 12, 19, 16, L], [-6, 17, -2, 22, 19, 0, D], [-7, 16, -4, -3, 21, 2, IRON], [19, 16, -4, 23, 21, 2, IRON], [-5, 17.5, 0, 21, 19.5, 2, ROPE]],
    loaded: [[7, 19, -8, 9, 21, 14, W], [6, 18.5, -11, 10, 21.5, -8, IRON]],
  });
  add({
    name: 'Balista', r: 1, h: 2, speed: 72, reload: 5, damage: 1, bolt: 4, flat: true, ammo: ['virote', 'virotefuego'], minEl: -15 * R, maxEl: 40 * R, lift: 0, height: 1.7, muzzle: 1.4,
    frame: [[-12, 0, -14, -8, 6, 28, D], [24, 0, -14, 28, 6, 28, D], [-12, 0, 24, 28, 6, 28, D], [-12, 0, -14, 28, 6, -10, D], ...wheel(-15, 18, 6), ...wheel(28, 18, 6), [4, 6, 6, 12, 20, 14, L], [2, 20, -18, 14, 26, 28, L], [-24, 22, -14, 40, 26, -10, D], [-26, 21, -16, -22, 28, -9, IRON], [38, 21, -16, 42, 28, -9, IRON], [-22, 23, -9, 38, 25, -6, ROPE]],
    loaded: [[7, 26, -24, 9, 28, 20, W], [6, 25.5, -28, 10, 28.5, -24, IRON]],
  });
  add({
    name: 'Bombarda', r: 1, h: 2, speed: 66, reload: 8, damage: 2.6, flat: true, gun: true, ammo: ['bala', 'explosiva'], minEl: -5 * R, maxEl: 40 * R, lift: 8 * R, height: 1.3, muzzle: 2,
    frame: [[-10, 0, -14, 26, 5, 28, D], [-10, 5, -10, -6, 12, 24, D], [22, 5, -10, 26, 12, 24, D], [-4, 7, -22, 20, 21, 26, LEAD], [-6, 5, -22, 22, 23, -18, IRON], [-6, 5, -6, 22, 23, -2, IRON], [-6, 5, 8, 22, 23, 12, IRON], [-6, 5, 22, 22, 23, 26, IRON], [2, 11, -23, 14, 17, -22, [14, 14, 16]]],
  });
  add({
    name: 'Cañón de bronce', r: 1, h: 2, speed: 80, reload: 6, damage: 2, flat: true, gun: true, ammo: ['bala', 'explosiva', 'metralla'], minEl: -8 * R, maxEl: 35 * R, lift: 5 * R, height: 1.5, muzzle: 2,
    frame: [[-9, 3, -8, -5, 8, 30, D], [21, 3, -8, 25, 8, 30, D], [-9, 3, 26, 25, 8, 30, D], ...wheel(-14, 4, 7), ...wheel(27, 4, 7), [-5, 8, 2, 21, 12, 8, IRON], [2, 10, -24, 14, 21, 26, BRONZE], [1, 9, -24, 15, 22, -21, BRONZE], [1, 9, 8, 15, 22, 11, BRONZE], [4, 12, -25, 12, 19, -24, [14, 14, 16]], [6, 13, 26, 10, 17, 30, BRONZE]],
  });
  const BLACK = [38, 38, 42], HOLE = [12, 12, 14];
  add({
    name: 'Mortero', r: 1, h: 2, speed: 46, reload: 7, damage: 3.2, gun: true, ammo: ['bomba', 'piedra', 'fuego'], minEl: 40 * R, maxEl: 85 * R, lift: 62 * R, height: 2, muzzle: 0.4,
    frame: [[-10, 0, -10, 26, 6, 26, D], [-12, 0, -2, -10, 8, 8, IRON], [26, 0, -2, 28, 8, 8, IRON], [-6, 6, -6, 22, 12, 22, BLACK], [-4, 12, -7, 20, 18, 18, BLACK], [-3, 18, -8, 19, 24, 14, BLACK], [-4, 24, -10, 20, 27, 13, BLACK], [0, 27, -7, 16, 27.5, 9, HOLE]],
  });
  add({
    name: 'Mortero de mano', r: 0, h: 1, speed: 30, reload: 4, damage: 1.8, gun: true, ammo: ['bomba', 'piedra'], minEl: 40 * R, maxEl: 85 * R, lift: 60 * R, height: 1, muzzle: 0.3,
    frame: [[1, 0, 1, 15, 3, 15, W], [4, 3, 4, 12, 7, 12, BLACK], [4, 7, 3, 12, 11, 11, BLACK], [4, 11, 2, 12, 14, 10, BLACK], [5, 14, 3, 11, 14.5, 9, HOLE]],
  });
  add({
    name: 'Culebrina', r: 1, h: 2, speed: 100, reload: 7, damage: 1.9, flat: true, gun: true, ammo: ['bala', 'metralla'], minEl: -6 * R, maxEl: 30 * R, lift: 4 * R, height: 1.45, muzzle: 2.4,
    frame: [[-7, 3, -2, -3, 8, 32, D], [19, 3, -2, 23, 8, 32, D], [-7, 3, 28, 23, 8, 32, D], ...wheel(-12, 6, 7), ...wheel(25, 6, 7), [-3, 8, 4, 19, 12, 10, IRON], [4, 10, -38, 12, 18, 30, BRONZE], [3, 9, -38, 13, 19, -35, BRONZE], [3, 9, -10, 13, 19, -7, BRONZE], [3, 9, 12, 13, 19, 15, BRONZE], [6, 12, -39, 10, 16, -38, HOLE], [6, 12, 30, 10, 16, 33, BRONZE]],
  });
  add({
    name: 'Falconete', r: 0, h: 2, speed: 72, reload: 2.5, damage: 1.2, flat: true, gun: true, ammo: ['metralla', 'bala'], minEl: -20 * R, maxEl: 40 * R, lift: 2 * R, height: 1.5, muzzle: 1.1,
    frame: [[6, 0, 6, 10, 18, 10, D], [3, 0, 3, 13, 2, 13, W], [5, 18, 2, 11, 20, 14, IRON], [6, 20, -8, 10, 25, 18, BRONZE], [5, 19.5, -8, 11, 25.5, -6, BRONZE], [7, 21, -9, 9, 24, -8, HOLE], [7, 21, 18, 9, 23, 26, W]],
  });
  add({
    name: 'Cañón naval', r: 1, h: 2, speed: 88, reload: 7, damage: 2.4, flat: true, gun: true, ammo: ['bala', 'explosiva', 'metralla'], minEl: -10 * R, maxEl: 25 * R, lift: 5 * R, height: 1.3, muzzle: 2,
    frame: [[-7, 2, -10, 23, 7, 30, W], [-7, 7, 10, 23, 12, 30, W], [-7, 12, 20, 23, 16, 30, W], ...[[-10, -6], [23, -6], [-10, 22], [23, 22]].map(([x, z]) => [x, 0, z, x + 3, 6, z + 6, D]), [2, 8, -26, 14, 20, 24, BLACK], [1, 7, -26, 15, 21, -22, BLACK], [1, 7, 6, 15, 21, 10, BLACK], [4, 11, -27, 12, 17, -26, HOLE], [6, 12, 24, 10, 16, 28, BLACK], [-9, 13, 22, 25, 15, 25, ROPE]],
  });
  add({
    name: 'Gran cañón de asedio', r: 2, h: 3, speed: 84, reload: 12, damage: 3.8, flat: true, gun: true, ammo: ['bala', 'explosiva'], minEl: -4 * R, maxEl: 30 * R, lift: 6 * R, height: 2, muzzle: 3.2,
    frame: [[-18, 3, -24, -12, 12, 44, D], [28, 3, -24, 34, 12, 44, D], [-18, 3, 38, 34, 12, 44, D], ...wheel(-23, 2, 13), ...wheel(34, 2, 13), [-12, 10, 2, 28, 16, 12, IRON], [-3, 14, -46, 19, 36, 40, LEAD], [-5, 12, -46, 21, 38, -41, IRON], [-5, 12, -20, 21, 38, -15, IRON], [-5, 12, 6, 21, 38, 11, IRON], [-5, 12, 28, 21, 38, 33, IRON], [2, 19, -47, 14, 31, -46, HOLE]],
  });
  add({
    name: 'Órgano de cañones', r: 1, h: 2, speed: 70, reload: 9, damage: 1.5, flat: true, gun: true, ammo: ['andanada'], minEl: -8 * R, maxEl: 30 * R, lift: 3 * R, height: 1.3, muzzle: 1.8,
    frame: [[-14, 6, -4, 30, 10, 26, D], ...wheel(-18, 8, 7), ...wheel(31, 8, 7), [-14, 3, 26, -10, 8, 40, W], [26, 3, 26, 30, 8, 40, W], ...[-12, -6, 0, 6, 12, 18, 24].map((x) => [x, 10, -20, x + 4, 14, 22, BLACK]), ...[-12, -6, 0, 6, 12, 18, 24].map((x) => [x + 1, 11, -21, x + 3, 13, -20, HOLE]), [-14, 9, 8, 30, 15, 11, IRON]],
  });
  add({
    name: 'Lanzacohetes', r: 1, h: 2, speed: 54, reload: 6, damage: 2.4, flat: true, gun: true, ammo: ['cohete'], minEl: 0, maxEl: 60 * R, lift: 18 * R, height: 1.7, muzzle: 1.4,
    frame: [[-10, 0, -8, 26, 4, 24, D], ...[[-10, -8], [22, -8], [-10, 20], [22, 20]].map(([x, z]) => [x, 4, z, x + 4, 14, z + 4, W]), [-10, 14, -8, 26, 18, 24, D], [-10, 18, -14, 26, 21, 26, D]],
    loaded: [-8, 0, 8, 16].flatMap((x) => [[x, 21, -16, x + 4, 25, 22, [150, 40, 36]], [x - 0.5, 20.5, -20, x + 4.5, 25.5, -16, IRON], [x + 1, 22, 22, x + 3, 24, 28, W]]),
  });
}

// ---------- Armas del jugador (la lógica está en js/siege.js) ----------
// Se llevan en la mano y se usan con el clic izquierdo; no se pueden colocar.
// melee: { dmg, wait, reach } · ranged: { speed, wait, dmg, ammo, gravity, gun, spread, count, throwIt }
const WEAPON9 = { melee: [], bows: [], guns: [], thrown: [] };
{
  const STEEL = [196, 200, 208], IRON = [70, 70, 76], GRIP = [84, 54, 32], GOLD = [214, 170, 58], W = T.PLANKS, D = sideTex(WOOD.darkOak.planks), STRING = [226, 220, 205], BRASS = [176, 140, 60], BLACK = [38, 38, 42];
  const def = (list, name, parts, weapon) => {
    const id = defineModel(name, parts, { round: true, solid: false, noWet: true, place: () => null, sound: 'metal' });
    BLOCKS[id].weapon = Object.assign({ name, key: id }, weapon);
    SIEGE_WEAPONS.set(id, BLOCKS[id].weapon);
    list.push(id);
  };
  const m = (name, parts, w) => def(WEAPON9.melee, name, parts, w);
  m('Daga', [[7, 3, 7, 9, 12, 8.5, STEEL], [5.5, 2, 6.5, 10.5, 3, 9, IRON], [7, -1, 7, 9, 2, 8.5, GRIP]], { dmg: 2, wait: 0.3, reach: 3.5 });
  m('Espada de hierro', [[6.5, 3, 7, 9.5, 16, 8.5, STEEL], [3.5, 2, 6.5, 12.5, 3.5, 9, IRON], [7, -2, 7, 9, 2, 8.5, GRIP], [6.5, -3.5, 6.5, 9.5, -2, 9, IRON]], { dmg: 3, wait: 0.5, reach: 4 });
  m('Espada larga', [[6.5, 2, 7, 9.5, 22, 8.5, STEEL], [2.5, 1, 6.5, 13.5, 2.5, 9, GOLD], [7, -5, 7, 9, 1, 8.5, GRIP], [6.5, -6.5, 6.5, 9.5, -5, 9, GOLD]], { dmg: 4, wait: 0.8, reach: 4.5 });
  m('Hacha de guerra', [[7, -3, 7, 9, 18, 9, D], [9, 10, 7.5, 15, 16, 8.5, STEEL], [1, 10, 7.5, 7, 16, 8.5, STEEL], [6.5, 11, 6.5, 9.5, 15, 9.5, IRON]], { dmg: 5, wait: 1, reach: 4, kind: 'cut' });
  m('Maza', [[7, -3, 7, 9, 12, 9, D], [4.5, 10, 4.5, 11.5, 17, 11.5, IRON], [3, 12, 7, 13, 15, 9, STEEL], [7, 12, 3, 9, 15, 13, STEEL], [7, 17, 7, 9, 19, 9, STEEL]], { dmg: 4, wait: 0.9, reach: 3.8, kind: 'blunt' });
  m('Lanza', [[7, -8, 7, 9, 20, 9, W], [6, 20, 6, 10, 24, 10, STEEL], [7, 24, 7, 9, 28, 9, STEEL]], { dmg: 3, wait: 0.7, reach: 6 });
  const b = (name, parts, w) => def(WEAPON9.bows, name, parts, w);
  const bow = (c) => [[7, 0, 11, 9, 3, 13, c], [7, 3, 9, 9, 6, 11, c], [7, 6, 7, 9, 10, 9, c], [7, 10, 9, 9, 13, 11, c], [7, 13, 11, 9, 16, 13, c], [7.5, 1, 13, 8.5, 15, 14, STRING]];
  b('Arco', bow(W), { speed: 38, wait: 0.7, dmg: 2, ammo: 'flecha', gravity: 14 });
  b('Arco largo', bow(D), { speed: 52, wait: 1.1, dmg: 3, ammo: 'flecha', gravity: 11 });
  b('Ballesta', [[7, 6, -2, 9, 8, 18, W], [0, 7, 1, 16, 8, 3, D], [1, 7.5, 3, 15, 8.5, 4, STRING], [7, 4, 12, 9, 6, 18, W], [7, 8, 2, 9, 9, 10, D]], { speed: 62, wait: 1.5, dmg: 4, ammo: 'flecha', gravity: 9 });
  const g = (name, parts, w) => def(WEAPON9.guns, name, parts, Object.assign({ gun: true }, w));
  g('Pistola de chispa', [[7, 9, 0, 9, 11, 13, IRON], [6.5, 8, 11, 9.5, 11, 15, W], [6.5, 4, 13, 9.5, 8, 17, W], [7, 11, 9, 9, 13, 11, BRASS]], { speed: 66, wait: 1.3, dmg: 3, ammo: 'plomo', gravity: 5 });
  g('Arcabuz', [[7, 9, -10, 9, 11, 10, IRON], [6.5, 7, 8, 9.5, 11, 18, W], [7, 8, 2, 9, 9, 8, W], [7, 11, 6, 9, 13, 8, BRASS]], { speed: 80, wait: 2.2, dmg: 5, ammo: 'plomo', gravity: 4 });
  g('Mosquete', [[7, 9, -18, 9, 11, 10, IRON], [6.5, 7, 8, 9.5, 11, 20, W], [7, 8, -6, 9, 9, 8, W], [7, 11, 6, 9, 13, 8, BRASS], [7, 8, -19, 9, 9, -15, STEEL]], { speed: 95, wait: 3, dmg: 7, ammo: 'plomo', gravity: 3 });
  g('Trabuco', [[7, 9, -2, 9, 11, 10, BRASS], [6, 8, -6, 10, 12, -2, BRASS], [5, 7, -8, 11, 13, -6, BRASS], [6.5, 7, 8, 9.5, 11, 16, W], [6.5, 4, 13, 9.5, 8, 17, W]], { speed: 50, wait: 1.8, dmg: 1.5, ammo: 'plomo', gravity: 8, count: 8, spread: 0.1 });
  const t = (name, parts, w) => def(WEAPON9.thrown, name, parts, Object.assign({ throwIt: true }, w));
  t('Cuchillo arrojadizo', [[7, 5, 7, 9, 14, 8.5, STEEL], [7, 2, 7, 9, 5, 8.5, BLACK]], { speed: 30, wait: 0.5, dmg: 3, ammo: 'cuchillo', gravity: 16 });
  t('Jabalina', [[7.5, -6, 7.5, 8.5, 16, 8.5, W], [7, 16, 7, 9, 20, 9, STEEL]], { speed: 36, wait: 0.9, dmg: 5, ammo: 'jabalina', gravity: 14 });
  t('Granada', [[5, 2, 5, 11, 10, 11, BLACK], [6, 10, 6, 10, 11, 10, BRASS], [7.5, 11, 7.5, 8.5, 13, 8.5, STRING]], { speed: 24, wait: 1.2, ammo: 'granada', gravity: 20, blast: 2.2, danger: true });
  t('Bomba incendiaria arrojadiza', [[5, 1, 5, 11, 9, 11, [120, 80, 50]], [6.5, 9, 6.5, 9.5, 12, 9.5, [120, 80, 50]], [7, 12, 7, 9, 14, 9, [220, 90, 30]]], { speed: 24, wait: 1.2, ammo: 'incendiaria', gravity: 20, blast: 1.6, danger: true });
}

// Lo que arde (incluidos los bloques nuevos).
for (let id = 5000; id < BLOCKS.length; id++) {
  const d = BLOCKS[id];
  if (!d || d.liquid || d.flammable) continue;
  const m = soundMaterial(d);
  if (m === 'wood' || m === 'cloth') d.flammable = true;
}
BLOCKS[SIEGE_GHOST].flammable = false;

{
  const tab = (name) => INVENTORY_TABS.find((t) => t.name === name).items;
  tab('Medieval').push(...BIG9.gates, ...BIG9.bridges, ...DOOR9);
  tab('Interiores').push(...FURN9.chairs, ...FURN9.tables, ...FURN9.shelves, ...FURN9.misc);
  INVENTORY_TABS.push({ name: 'Comida', items: [...FOOD9.plates, ...FOOD9.food, ...FOOD9.drinks, ...FOOD9.hanging] });
}

// Enjutas de los portones en arco: el trozo de muro sobre el arco que se queda en su sitio al abrir la hoja.
for (const icon of BIG9.gates) {
  const spec = BLOCKS[icon].bigItem;
  if (!spec.spandrels) continue;
  const base = newIds(spec.spandrels.length * 4);
  spec.spandrelId = (f, side, i) => base + spec.spandrels.findIndex((q) => q.side === side && q.i === i) * 4 + f;
  spec.spandrels.forEach(({ side, i, wall }, n) => {
    for (let f = 0; f < 4; f++) defBlock(base + n * 4 + f, spec.name, BLOCKS[bigId(spec, 0, false, side, i, spec.h - 1)].tex[0], {
      shape: 'boxes', boxes: wall.map((b) => wallPiece(b, f)), opaque: false, blocksLight: false, cullSelf: false,
      item: icon, interact: 'big', flatIcon: true, sound: 'stone', noWet: true, panel: 'big' + spec.base,
      big: { spec, f, open: true, side, i, j: spec.h - 1, spandrel: true },
      rotate: (x) => x - f + (f + 1) % 4,
      canStay: (get, x, y, z, me) => {
        const d = BLOCKS[me].big, [hx, hy, hz] = bigHinge(d, x, y, z);
        return !!BLOCKS[get(hx, hy, hz)].big;
      },
    });
  });
}

// ---------- Vapor e incienso ----------
// Se encienden y apagan con clic derecho: cada uno son dos bloques (apagado y encendido).
function defineSwitch(name, off, on, opts = {}) {
  const { emitter, ...rest } = opts;
  const a = defineModel(name, off, rest), b = defineModel(name, on, Object.assign({ light: opts.lightOn || 0 }, rest));
  const n = rest.round ? 1 : 4;
  for (let i = 0; i < n; i++) {
    Object.assign(BLOCKS[a + i], { interact: 'switch', switchTo: b + i, item: a });
    Object.assign(BLOCKS[b + i], { interact: 'switch', switchTo: a + i, item: a, emitter });
  }
  return a;
}

const CENSER9 = {};
const STEAM9 = [];
{
  const IRON = [62, 62, 68], STEEL = [120, 124, 132], COPPER = [176, 104, 58], DARK = [30, 30, 34], ROCK = [96, 96, 100], ROCK2 = [70, 70, 76], GLOW = [226, 96, 30], BRASS = [196, 158, 70], SILVER = [190, 194, 204], W = T.SPRUCE_PLANKS;
  const gen = [[1, 0, 1, 15, 2, 15, IRON], [2, 2, 2, 14, 11, 14, STEEL], [3, 11, 3, 13, 12, 13, IRON], [5, 12, 5, 11, 12.5, 11, DARK], [14, 3, 7, 16, 7, 9, COPPER], [6, 4, 1.5, 10, 7, 2.5, DARK], [7, 5, 1, 9, 6, 1.5, COPPER]];
  STEAM9.push(defineSwitch('Generador de vapor', gen, gen, { emitter: 'steam', steam: { input: 0.55, reach: 20, wait: 0.08 }, sound: 'metal', noWet: true })); // potente: para espacios grandes
  const stones = (a, b) => [[3, 9, 3, 8, 13, 8, a], [8, 9, 3, 13, 12, 8, b], [3, 9, 8, 8, 12, 13, b], [8, 9, 8, 13, 14, 13, a]];
  const stove = [[2, 0, 2, 14, 8, 14, IRON], [1, 8, 1, 15, 9, 15, DARK], [6, 2, 1.5, 10, 6, 2, DARK]];
  STEAM9.push(defineSwitch('Estufa de sauna', [...stove, ...stones(ROCK, ROCK2)], [...stove, ...stones(ROCK, ROCK2), [6.5, 2.5, 1, 9.5, 5.5, 1.5, GLOW]], { emitter: 'steam', steam: { input: 0.42, reach: 13, wait: 0.2 }, sound: 'metal', noWet: true, lightOn: 7 })); // pequeña: para una estancia
  STEAM9.push(defineModel('Banco de sauna', [[0, 7, 1, 16, 9, 15, W], [1, 0, 2, 3, 7, 14, W], [13, 0, 2, 15, 7, 14, W]], { sound: 'wood' }));
  STEAM9.push(defineModel('Cubo de sauna', [[4, 0, 4, 12, 7, 12, W], [3.5, 2, 3.5, 12.5, 3, 12.5, COPPER], [3.5, 5, 3.5, 12.5, 6, 12.5, COPPER], [7, 7, 3, 9, 9, 4, BRASS], [7, 7, 12, 9, 9, 13, BRASS]], { solid: false, sound: 'wood', round: true, canStay: (get, x, y, z) => solidBelow(get, x, y, z) }));

  // Incensarios fijos.
  const cup = (c, y) => [[5, y, 5, 11, y + 4, 11, c], [4, y + 4, 4, 12, y + 5, 12, c], [6, y + 5, 6, 10, y + 7, 10, c], [7, y + 7, 7, 9, y + 8, 9, BRASS]];
  STEAM9.push(defineSwitch('Incensario de mesa', [[6, 0, 6, 10, 1, 10, BRASS], [7, 1, 7, 9, 3, 9, BRASS], ...cup(BRASS, 3)], [[6, 0, 6, 10, 1, 10, BRASS], [7, 1, 7, 9, 3, 9, BRASS], ...cup(BRASS, 3)], { emitter: 'incense', steam: { input: 0.3, reach: 13, smoke: true }, round: true, solid: false, sound: 'metal', noWet: true, canStay: (get, x, y, z) => solidBelow(get, x, y, z) }));
  STEAM9.push(defineSwitch('Incensario colgante', [[7.5, 11, 7.5, 8.5, 16, 8.5, IRON], ...cup(SILVER, 3)], [[7.5, 11, 7.5, 8.5, 16, 8.5, IRON], ...cup(SILVER, 3)], { emitter: 'incense', steam: { input: 0.4, reach: 14, smoke: true }, round: true, hang: true, sound: 'metal', noWet: true }));

  // Botafumeiro: dos ejes de oscilación, parado (cuelga en su celda) y en marcha (se dibuja aparte).
  const pulley = [[6, 12, 6, 10, 16, 10, IRON], [7, 9, 3, 9, 13, 13, W], [6.5, 10, 7, 9.5, 12, 9, BRASS]];
  const censer = separateParts([[5, 0, 5, 11, 1, 11, SILVER], [3, 1, 3, 13, 7, 13, SILVER], [2, 7, 2, 14, 8, 14, BRASS], [4, 8, 4, 12, 12, 12, SILVER], [6, 12, 6, 10, 14, 10, BRASS], [7, 14, 7, 9, 16, 9, IRON], [2.5, 3, 2.5, 13.5, 4, 13.5, BRASS]]);
  const small = censer.map((p) => [p[0], p[1] * 0.5, p[2], p[3], p[4] * 0.5, p[5], p[6]]).map((p) => [(p[0] - 8) * 0.55 + 8, p[1], (p[2] - 8) * 0.55 + 8, (p[3] - 8) * 0.55 + 8, p[4], (p[5] - 8) * 0.55 + 8, p[6]]);
  const base = newIds(4);
  CENSER9.main = base;
  for (let s = 0; s < 4; s++) {
    const axis = s & 1, on = s >= 2;
    defBlock(base + s, 'Botafumeiro', colorTile(SILVER), {
      shape: 'boxes', boxes: rotParts(on ? pulley : separateParts([...pulley, [7.5, 7, 7.5, 8.5, 9, 8.5, IRON], ...small]), axis), solid: false, opaque: false, blocksLight: false, cullSelf: false, noWet: true, sound: 'metal',
      item: base, interact: 'switch', switchTo: base + (s ^ 2), emitter: on ? 'censer' : undefined, censer: { axis }, steam: { input: 3, reach: 24, smoke: true },
      place: (c) => (dirFromLook(c.look.x, c.look.z) & 1 ? base + 1 : base),
      rotate: (id) => base + ((id - base) & 2) + (((id - base) & 1) ^ 1),
      canStay: (get, x, y, z) => hangsBelow(get, x, y, z),   // del techo o de una cadena
    });
  }
  BLOCKS[base].itemBoxes = rotParts(censer, 0);
  BLOCKS[base].censerBoxes = rotParts(censer, 0).map((b) => ({ b: b.b, t: b.t }));
  CENSER9.list = [base];
}

// ---------- Resistencia a las armas ----------
// Daño que aguanta cada bloque. Un bloque de piedra aguanta 4 y un trebuchet da 2,7 en el centro del impacto.
// La primera regla que encaja manda, de lo más frágil a lo más duro.
const TOUGHNESS = [
  // Se rompe con cualquier cosa: dentro del radio de un impacto no sobrevive.
  [0.1, 'fragile', /^hojas|hojarasca|^seto|arbusto|^brote|^nenufar|^cortina|^alfombra|^vela|velas\b|^antorcha|^bandera|^estandarte|^gallardete|^pendon|^tapiz|^cuadro|^mapa|^libro|pila de libros|^cartel|^letrero|^maceta|^plato|^bandeja|^cuenco|^tabla de|^jarra|^copa|^botella|^cuerno|^ristra|^manojo|^jamon|^paleta|^chorizos|^pescado|^conejo|^queso|^cazo|^gancho|^barra (con|de pan)|^hogaza|^rueda de queso|^tarta|^empanada|^pastel|^monton|^racimo|^calabaza pequena|^cesta|^cesto|^caja de verduras|^saco|^cochinillo|^olla|^cristal|^panel de|^vidriera|^ventana|^panel de ventana|^nieve|^capa de nieve|^hielo|^telarana|^pergamino|^lampara de mesa|^globo/],
  // Metal fino: que no se confunda con "barro" ni con los muebles de abajo.
  [6, 'metal', /^(puerta|trampilla|rastrillo|barrotes|placa de presion).* hierro|^barrotes|^porton de hierro|^yunque/],
  // Blando: tierra, arena, lana... un buen impacto basta.
  [0.8, 'soft', /^bloque de nieve|^linterna|^piedra luminosa|^neon|^farol|^hoguera|^tnt|de paja\b|^fardo|^diana|^cadena|^tierra|^bloque de hierba|^hierba|^arena\b|^grava|^barro\b|^lodo|^musgo|^bloque de musgo|^podzol|^micelio|^lana|^paja|^heno|^tejado de paja|^alero.*paja|^esponja|^colmena|^bloque de miel|^arcilla|^camino de tierra|^piedras sueltas|^sombrero de seta|^pie de seta|^cactus/],
  // Madera fina y muebles.
  [1.6, 'wood', /^silla|^taburete|^banqueta|^banco|^mesa|^escritorio|^mesita|^estante|^alacena|^perchero|^trampilla|^puerta|^valla|^barandilla|^escalera de mano|^contraventana|^sofa|^papelera|^nevera|^lavadora|^encimera|^fregadero|^cocina|^despensa|^lampara|^libreria|^media libreria|^armario|^cajonera|^archivador|^aparador|^cofre|^barril|^tonel|^caja de madera|^cama/],
  // Madera maciza y portones (estos aguantan además el triple).
  [3.5, 'wood', /^tronco|^viga|^poste|^tallo|^madera de .*tronco/],
  [2.75, 'wood', /^porton|^puente levadizo|^pila de lena|^entramado|madera|^tablon|^tablas|^parque|roble|abedul|abeto|acacia|jungla|cerezo|mangle|bambu|carmesi|distorsionad/],
  // Duros y muy duros.
  [4, 'stone', /^mena/],
  [2, 'brick', /^bloque de carbon|^bloque de amatista|^netherrack/],
  [8, 'gem', /diamante|esmeralda|netherita|^bloque de lapis/],
  [6, 'metal', /^bloque de hierro|^bloque de acero|^hierro|^acero|hierro/],
  [5, 'metal', /^bloque de oro|^bloque de bronce|^cobre|cobre|^bronce|^laton|chapa|^caldero/],
  [5, 'hard', /^marmol|^granito|^basalto|^silleria|catedral|^columna|^fuste|^basa|^capitel/],
  [3.5, 'brick', /^ladrillo|ladrillos|^azulejo|^terracota|^hormigon|^adobe|^arenisca|^toba|^pizarra|^caliza|^teja|tejas/],
  [4, 'stone', /./],
];

// Qué parte del daño llega a cada clase de material según el tipo de golpe. 0 = no le hace nada.
// Lo frágil cae con cualquier cosa. Un filo no corta piedra, el plomo apenas la raspa y el fuego no quema hierro.
const DAMAGE_TYPES = {
  //        blando madera ladrillo piedra duro  metal gema
  blade:    [0.8,   0.6,  0.15,    0.1,   0.05, 0,    0],    // espadas, dagas, cuchillos
  cut:      [0.6,   1.5,  0.25,    0.15,  0.1,  0.05, 0],    // hachas: pensadas para la madera
  blunt:    [0.6,   0.8,  0.7,     0.5,   0.4,  0.25, 0.15], // mazas
  arrow:    [0.7,   0.5,  0.1,     0.05,  0,    0,    0],    // flechas y jabalinas
  bolt:     [1,     1,    0.4,     0.3,   0.2,  0.1,  0],    // virotes de escorpión y balista
  shot:     [0.8,   0.7,  0.3,     0.2,   0.15, 0.1,  0],    // balas de plomo
  shrapnel: [1,     0.7,  0.4,     0.3,   0.2,  0.1,  0],    // metralla
  impact:   [1,     1.1,  1,       0.9,   0.7,  0.5,  0.3],  // piedras lanzadas
  ball:     [1,     1.1,  1.1,     1,     0.85, 0.6,  0.4],  // balas de cañón
  blast:    [1.2,   1,    1,       1,     0.8,  0.6,  0.5],  // explosivos
  fire:     [0.5,   1.5,  0.2,     0.1,   0.05, 0.02, 0],    // fuego: la madera arde, la piedra no
};
const MATERIAL_ORDER = ['soft', 'wood', 'brick', 'stone', 'hard', 'metal', 'gem'];
function damageFactor(type, def) {
  const c = blockMaterial(def);
  if (c === 'fragile') return 1;
  if (type === 'fire' && c === 'soft' && def.flammable) return 1.5; // la lana y la paja arden; la tierra no
  return (DAMAGE_TYPES[type] || DAMAGE_TYPES.blast)[MATERIAL_ORDER.indexOf(c)];
}
// Las máquinas son de madera, salvo los cañones y morteros, que son de metal.
function machineFactor(spec, type) { return (DAMAGE_TYPES[type] || DAMAGE_TYPES.blast)[MATERIAL_ORDER.indexOf(spec.gun ? 'metal' : 'wood')]; }

const TOUGH_CACHE = new Map(), CLASS_CACHE = new Map();
function blockMaterial(def) { blockToughness(def); return CLASS_CACHE.get(def.id); }
function blockToughness(def) {
  if (TOUGH_CACHE.has(def.id)) return TOUGH_CACHE.get(def.id);
  const name = def.name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  let t = 4, c = 'stone';
  if (def.toughness !== undefined) t = def.toughness;
  else if (def.plant || def.shape === 'cross') { t = 0.1; c = 'fragile'; }
  else if (def.userBlock !== undefined) [t, c] = { glass: [0.1, 'fragile'], cloth: [0.8, 'soft'], grass: [0.8, 'soft'], sand: [0.8, 'soft'], gravel: [0.8, 'soft'], wood: [2.75, 'wood'], metal: [6, 'metal'] }[def.sound] || [4, 'stone'];
  else for (const [v, k, re] of TOUGHNESS) if (re.test(name)) { t = v; c = k; break; }
  CLASS_CACHE.set(def.id, c);
  // Las piezas pequeñas (losas, escaleras, muros) aguantan algo menos que el bloque entero, salvo lo frágil.
  if (t > 0.1 && def.shape === 'boxes' && def.boxes) {
    let vol = 0;
    for (const { b } of def.boxes) vol += (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]);
    t *= Math.min(1, 0.5 + vol);
  }
  TOUGH_CACHE.set(def.id, t);
  return t;
}

// ---------- Categorías del inventario ----------
// Pestañas principales con subcategorías. Cada bloque va al primer grupo cuyo nombre encaja; el buscador sigue
// mirando en todo. Solo cambia dónde se ven los bloques, no sus identificadores.
{
  const old = {};
  for (const t of INVENTORY_TABS) old[t.name] = t.items;
  const all = [...new Set(INVENTORY_TABS.flatMap((t) => t.items))];
  // Bloques que ninguna pestaña vieja listaba (las escaleras de asfalto y de parqué, por ejemplo): también
  // entran, para que caigan en su grupo. Se saltan las variantes (dan otro objeto al picarlas), las piezas
  // fantasma de las máquinas grandes y los huecos sin definir.
  // Las armas, la comida, la sauna y el incienso no hace falta: sus pestañas se arman más abajo con sus listas.
  {
    const seen = new Set([...all, ...Object.values(FOOD9).flat(), ...Object.values(WEAPON9).flat(), ...SIEGE9, ...STEAM9, ...CENSER9.list]);
    for (let id = 1; id < BLOCKS.length; id++) {
      const d = BLOCKS[id];
      if (!d || d.id !== id || seen.has(id) || d.ghost || !d.name || d.name === 'Bloque desconocido') continue;
      if (d.item != null && d.item !== id) continue;
      all.push(id);
    }
  }
  const nameOf = (id) => BLOCKS[id].name;
  const used = new Set();
  // Toma de la lista los que aún no tienen sitio y cumplen la condición.
  const take = (list, test) => { const out = []; for (const id of list) if (!used.has(id) && test(id, nameOf(id))) { used.add(id); out.push(id); } return out; };
  const re = (r) => (id, n) => r.test(n);
  const tabs = [];
  const tab = (name, groups) => {
    const g = groups.map(([n, items]) => ({ name: n[0].toUpperCase() + n.slice(1), items })).filter((x) => x.items.length);
    tabs.push({ name, groups: g, items: g.flatMap((x) => x.items) });
  };
  const inList = (l) => { const s = new Set(l); return (id) => s.has(id); };

  // Primero lo que ya tiene pestaña propia bien definida.
  // De Energía salen las puertas, trampillas y rastrillos de hierro y las farolas de calle: se abren o se encienden con
  // energía, pero se buscan con las puertas y con las luces (la puerta de hierro no salía con las demás puertas).
  const powered = (id) => { const d = BLOCKS[id]; return d.door || d.trapdoor || d.portcullis || /^(Poste de farola|Farola)/.test(d.name); };
  const food = old.Comida, energy = old['Energía'].filter((id) => !powered(id)), animals = old.Animales, signs = old.Carteles;
  // Los tejados de madera usan los tablones, escaleras y losas de madera de siempre, y las rampas, el bloque
  // normal de su material (piedra, tierra, hierba...). Esos van a su pestaña de siempre (Construcción, Formas,
  // Naturaleza...), no a Tejados ni a Rampas: si no, solo se encontraban allí. Las tejas, la pizarra, la paja y la
  // chapa sí son de tejado.
  const basics = new Set(ROOF8.filter((r) => /^madera/i.test(r.name)).flatMap((r) => [r.mat, r.stairs, r.slab]).concat(RAMP8.mats.map((m) => m.mat)));
  const roofs = take(old.Tejados, (id) => !basics.has(id)), ramps = take(old.Rampas, (id) => !basics.has(id));
  take(all, inList(food)); take(all, inList(energy)); take(all, inList(animals)); take(all, inList(signs));

  const water = take(all, (id, n) => BLOCKS[id].liquid || /Surtidor|Cascada|Chorro|Burbujeador/.test(n));
  const oldFood = take(all, re(/^Plato con|^Jarra y|^Cesto de|^Mesa con comida|^Saco de grano|^Despensa/));
  const cloth = [['Cortinas', take(all, re(/^Cortina/))], ['Alfombras', take(all, re(/^Alfombra/))], ['Tapices', take(all, re(/^Tapiz/))]];
  const doors = [
    ['Portones y puentes', take(all, re(/^Portón|^Puente levadizo|^Rastrillo/))],
    ['Puertas', take(all, re(/^Puerta (?!de valla)/))],
    ['Puertas de valla', take(all, re(/^Puerta de valla/))],
    ['Trampillas', take(all, re(/Trampilla/))],
    ['Ventanas y contraventanas', take(all, re(/ventana|Vidriera|Rosetón|Celosía|Tragaluz/i))],
  ];
  const lights = [
    ['Antorchas, velas y fuego', take(all, re(/Antorcha|Vela\b|Velas|Candelabro|Candil|Hoguera|Brasero|Pebetero|^Fuego$/i))],
    // Sin "Araña": se llevaba la telaraña (las lámparas de araña ya entran por "Lámpara").
    ['Lámparas y faroles', take(all, re(/Lámpara|Farol|Foco|Linterna|Luminos|Tubo|Neón|Piedra brillante|Lucern|Aplique|Plafón|Bombilla|Glowstone|mar$/i))],
  ];
  // Adornos sueltos (de los que no hacen nada): se apartan antes de que Muebles y Medieval se los lleven.
  const ornaments = take(all, re(/^Calavera|^Jaula colgante|^Globo terráqueo|^Mapa antiguo|^Pila de libros|^Libro abierto|^Maceta$/));
  const furniture = [
    ['Sillas y bancos', take(all, re(/^Silla|^Trono|^Taburete|^Banqueta|^Banco|Tronco para|^Sofá|^Sillón|^Puf|^Reclinatorio/))],
    ['Mesas', take(all, re(/^Mesa (?!de trabajo)|^Mesa$|^Escritorio|^Mesita/))],
    ['Estantes y librerías', take(all, re(/Estante|Librería|^Media librería|^Alacena|^Vitrina/))],
    ['Armarios y cofres', take(all, re(/Armario|Cofre|Baúl|Aparador|Perchero|Tonel|Barril|Arcón|Cómoda|Mesa de trabajo|Horno|Yunque/))],
    ['Camas, cocina y baño', take(all, re(/Cama|Váter|Inodoro|Lavabo|Bañera|Ducha|Nevera|Fregadero|Cocina|Encimera|Lavadora|Televisor|Ordenador|Caldero/))],
    ['Sauna e incienso', [...STEAM9, ...CENSER9.list]],
    ...cloth,
    ['Más del interior', take(old.Interiores.concat(old.Muebles), (id, n) => !/^Cristal|^Panel|^Cadena/.test(n))],
  ];
  const nature = [
    ['Tierra y arena', take(all, re(/^Tierra|^Hierba$|^Bloque de hierba|^Arena|^Grava|^Barro\b|^Nieve|^Bloque de nieve|^Hielo|^Arcilla|^Micelio|^Podsol|^Lodo|^Musgo/))],
    ['Troncos y hojas', take(all, re(/^Tronco|^Hojas|^Seto|^Brote|^Rama/))],
    ['Plantas y flores', take(old.Naturaleza, (id, n) => BLOCKS[id].shape === 'cross' || /Flor|Planta|Hierba|Helecho|Seta|Rosa|Diente|Cactus|Caña|Bambú|Hiedra|Lirio|Tulipán|Amapola|Enredadera|Trigo|Calabaza|Sandía/.test(n))],
    ['Agua y líquidos', water],
    ['Minerales', take(all, re(/^Mena|^Mineral/))],
    ['Más de la naturaleza', take(old.Naturaleza, () => true)],
  ];
  const colors = [
    ['Lana', take(old.Colores, re(/^Lana/))],
    ['Hormigón', take(old.Colores, re(/^Hormigón/))],
    ['Terracota', take(old.Colores, re(/^Terracota/))],
    ['Cristales', take(all, re(/^Cristal |^Panel de cristal/))],
    ['Escaleras y losas', take(old.Colores, () => true)],
  ];
  const shapes = [
    ['Escaleras', take(all, re(/^Escaleras?/))],
    ['Losas', take(all, re(/^Losa/))],
    ['Muros', take(all, re(/^Muro/))],
    ['Vallas y barrotes', take(all, re(/^Valla|^Barandilla|^Barrotes/))],
    ['Vigas y postes', take(all, re(/^Viga|^Poste|^Columna|^Pilar|^Cadena/))],
    ['Otras formas', take(old['Con forma'], () => true)],
  ];
  const building = [
    ['Piedra y roca', take(all, re(/^Piedra|^Roca|^Granito|^Andesita|^Diorita|^Pizarra|^Basalto|^Mármol|^Caliza|^Toba|^Sillar|^Adoqu|^Mampost|^Obsidiana|^Arenisca|^Cuarzo|^Ladrillo de piedra|^Lecho|^Bedrock|^Bloque de hormigón|^Bloque de cuarzo|^Bloque de espeleotema/))],
    ['Ladrillo', take(all, re(/^Ladrillos?|^Azulejo|^Baldosa/))],
    ['Madera', take(all, re(/^Madera|^Tablones?|^Tablas?|^Parqué|^Entramado|^Bloque de bambú/))],
    // Antes era "^Bloque de" a secas y se traía aquí la nieve, el cuarzo, el bambú, el magma...
    ['Metales y gemas', take(all, re(/^Bloque de (hierro|oro|diamante|esmeralda|lapislázuli|cobre|netherita|acero|bronce|carbón|amatista)|^Cobre|^Hierro|^Oro|^Acero|^Chapa/))],
    ['Más materiales', take(old['Construcción'], () => true)],
  ];
  const city = [['Ciudad', take(old.Ciudad, () => true)]];
  // Las chimeneas son de construcción, no adornos: van a Tejados. Los cuadros se apartan antes de que Medieval
  // se quede con los suyos ("Cuadro de la galería", "Cuadro grande").
  const chimneys = take(all, (id) => !!BLOCKS[id].chimney);
  const paintings = take(all, re(/Cuadro/));
  const medieval = [
    ['Arcos y columnas', take(old.Medieval, re(/Arco|columna|Almena|Tronera|Gárgola|Contrafuerte|Bóveda|Sillería|Adobe/))],
    ['Banderas y escudos', take(old.Medieval, re(/Bandera|Banderín|Guirnalda de banderines|Estandarte|Gallardete|Escudo|Tapiz|Pendón/))],
    ['Armas y entrenamiento', take(old.Medieval, re(/Armadura|Espada|Lanza|^Hacha|Cañón|Catapulta|Ballesta|Yelmo|Armero|^Diana|^Maniquí|^Muela/))],
    ['Granja y taller', take(old.Medieval, re(/Rueda|Carr(o|eta)|Herrer|Fragua|Telar|Molino|Pozo|Heno|Paja|Cuba|Tina|Saco|Cesto|Cesta|Leña|Rueca|Tocón|Colmena/i))],
    ['Más medieval', take(old.Medieval, () => true)],
  ];
  const decor = [['Cuadros', paintings], ['Adornos', [...ornaments, ...take(all, () => true)]]];

  const roofUsed = new Set();
  tab('Construcción', building);
  tab('Formas', shapes);
  tab('Tejados', [...new Map(ROOF8.map((r) => [r.name, r])).values()].map((r) => {
    const s = new Set([r.mat, r.steep, r.softLow, r.softHigh, r.ridge, r.spireLow, r.spireHigh, ...(r.narrow || [])]);
    const rest = roofs.filter((id) => !roofUsed.has(id) && (s.has(id) || BLOCKS[id].name.endsWith(' ' + r.name)));
    rest.forEach((id) => roofUsed.add(id));
    return [r.name, rest];
  }).concat([['Chimeneas', chimneys], ['Remates', roofs.filter((id) => !roofUsed.has(id) && /Pináculo|Aguja|Cruz|Bola|Veleta/.test(BLOCKS[id].name))], ['Más piezas', roofs.filter((id) => !roofUsed.has(id) && !/Pináculo|Aguja|Cruz|Bola|Veleta/.test(BLOCKS[id].name))]]));
  tab('Rampas', RAMP8.mats.map((m) => [m.name, ramps.filter((id) => id === m.mat || RAMP8.slopes.some(([n]) => m.pieces[n].includes(id)))]));
  tab('Puertas y ventanas', doors);
  tab('Luces', lights);
  tab('Muebles', furniture);
  tab('Comida', [['Platos', FOOD9.plates], ['Alimentos', FOOD9.food], ['Bebidas', FOOD9.drinks], ['Colgado', FOOD9.hanging], ['Mesa y despensa', oldFood]]);
  tab('Armas', [['Cuerpo a cuerpo', WEAPON9.melee], ['Arcos y ballestas', WEAPON9.bows], ['Armas de fuego', WEAPON9.guns], ['Arrojadizas', WEAPON9.thrown],
    ['Máquinas de asedio', SIEGE9.slice(0, 6)], ['Cañones y morteros', SIEGE9.slice(6)]]);
  tab('Medieval', medieval);
  tab('Ciudad', city);
  tab('Colores', colors);
  tab('Naturaleza', nature);
  tab('Adornos', decor);
  tab('Carteles', [['Carteles', signs]]);
  tab('Energía', [['Energía', energy]]);
  tab('Vida', [['Animales y aldeanos', animals]]);
  INVENTORY_TABS.length = 0;
  INVENTORY_TABS.push(...tabs);
}

buildBlockTables();
