'use strict';

// =====================================================================
//  Definición de bloques.
//  Los identificadores 0-85 no deben cambiar: las partidas guardadas los usan.
//  Los nuevos se añaden siempre al final (máximo 255).
// =====================================================================

// Identificadores de bloque.
const B = {
  AIR: 0, STONE: 1, GRASS: 2, DIRT: 3, COBBLE: 4, PLANKS: 5, SAPLING: 6, BEDROCK: 7,
  WATER: 8, LAVA: 9, SAND: 10, GRAVEL: 11, GOLD_ORE: 12, IRON_ORE: 13, COAL_ORE: 14,
  LOG: 15, LEAVES: 16, SPONGE: 17, GLASS: 18,
  WOOL_RED: 19, WOOL_ORANGE: 20, WOOL_YELLOW: 21, WOOL_LIME: 22, WOOL_GREEN: 23,
  WOOL_TEAL: 24, WOOL_AQUA: 25, WOOL_CYAN: 26, WOOL_BLUE: 27, WOOL_INDIGO: 28,
  WOOL_VIOLET: 29, WOOL_MAGENTA: 30, WOOL_PINK: 31, WOOL_BLACK: 32, WOOL_GRAY: 33, WOOL_WHITE: 34,
  DANDELION: 35, ROSE: 36, BROWN_MUSHROOM: 37, RED_MUSHROOM: 38,
  GOLD_BLOCK: 39, IRON_BLOCK: 40, BRICK: 41, TNT: 42, BOOKSHELF: 43, MOSSY: 44, OBSIDIAN: 45,
  // 46-85: escaleras de la primera tanda (madera, roca, piedra, ladrillo, roca musgosa).
  SANDSTONE: 86, STONE_BRICK: 87, MOSSY_STONE_BRICK: 88, QUARTZ: 89, GRANITE: 90, DIORITE: 91,
  ANDESITE: 92, BIRCH_PLANKS: 93, SPRUCE_PLANKS: 94, BIRCH_LOG: 95, SPRUCE_LOG: 96, TERRACOTTA: 97,
  SNOW: 98, ICE: 99, DIAMOND_BLOCK: 100, EMERALD_BLOCK: 101, LAPIS_BLOCK: 102, CLAY: 103,
  NETHER_BRICK: 104, PRISMARINE: 105,
  CONCRETE0: 106, // 106-121: hormigón de 16 colores
  GLOWSTONE: 122, SEA_LANTERN: 123, CRAFTING_TABLE: 124,
  TORCH: 125,     // 125-129: suelo + 4 paredes
  LANTERN: 130,   // 130-131: apoyado / colgando
  CARPET0: 132,   // 132-147: alfombras de 16 colores
  LADDER: 148,    // 148-151: 4 paredes
  // 152-175: escaleras de arenisca, ladrillo de piedra y cuarzo
  SLAB0: 176,     // 176-191: 8 losas x (abajo, arriba)
  FENCE0: 192,    // 192-195: vallas
  WALL0: 196,     // 196-198: muros
  GLASS_PANE: 199, IRON_BARS: 200,
  DOOR: 201,      // 201-216: puerta (mitad, abierta, orientación)
  TRAPDOOR: 217,  // 217-232: trampilla (abierta, arriba, orientación)
  WATER_FLOW: 233, // 233-239: agua corriendo, niveles 1-7 (más alto = más lejos del origen)
  LAVA_FLOW: 240,  // 240-242: lava corriendo, niveles 1-3
};

// Índices de las texturas dentro del atlas (16x16 casillas de 16px).
const T = {
  STONE: 0, GRASS_TOP: 1, GRASS_SIDE: 2, DIRT: 3, COBBLE: 4, PLANKS: 5, SAPLING: 6, BEDROCK: 7,
  WATER: 8, LAVA: 9, SAND: 10, GRAVEL: 11, GOLD_ORE: 12, IRON_ORE: 13, COAL_ORE: 14,
  LOG_SIDE: 15, LOG_TOP: 16, LEAVES: 17, SPONGE: 18, GLASS: 19, WOOL0: 20, // 20..35
  DANDELION: 36, ROSE: 37, BROWN_MUSHROOM: 38, RED_MUSHROOM: 39, GOLD_BLOCK: 40, IRON_BLOCK: 41,
  BRICK: 42, TNT_SIDE: 43, TNT_TOP: 44, TNT_BOTTOM: 45, BOOKSHELF: 46, MOSSY: 47, OBSIDIAN: 48,
  SANDSTONE_SIDE: 49, SANDSTONE_TOP: 50, SANDSTONE_BOTTOM: 51, STONE_BRICK: 52, MOSSY_STONE_BRICK: 53,
  QUARTZ_SIDE: 54, QUARTZ_TOP: 55, GRANITE: 56, DIORITE: 57, ANDESITE: 58, BIRCH_PLANKS: 59,
  SPRUCE_PLANKS: 60, BIRCH_LOG: 61, BIRCH_LOG_TOP: 62, SPRUCE_LOG: 63, SPRUCE_LOG_TOP: 64,
  TERRACOTTA: 65, SNOW: 66, ICE: 67, DIAMOND_BLOCK: 68, EMERALD_BLOCK: 69, LAPIS_BLOCK: 70, CLAY: 71,
  NETHER_BRICK: 72, PRISMARINE: 73, CONCRETE0: 74, // 74..89
  TORCH: 90, GLOWSTONE: 91, LANTERN_SIDE: 92, LANTERN_TOP: 93, LADDER: 94, CRAFTING_TOP: 95,
  CRAFTING_SIDE: 96, SEA_LANTERN: 97, IRON_BARS: 98, DOOR_LOWER: 99, DOOR_UPPER: 100, TRAPDOOR: 101,
};

const WOOL_COLORS = [
  [220, 56, 56], [228, 138, 52], [221, 221, 48], [133, 220, 48], [52, 190, 52], [52, 220, 133],
  [52, 220, 220], [100, 170, 220], [110, 110, 220], [133, 62, 220], [168, 82, 220], [205, 52, 220],
  [220, 70, 150], [60, 60, 60], [150, 150, 150], [225, 225, 225],
];
const WOOL_NAMES = [
  'Lana roja', 'Lana naranja', 'Lana amarilla', 'Lana lima', 'Lana verde', 'Lana verde azulado',
  'Lana aguamarina', 'Lana cian', 'Lana azul', 'Lana índigo', 'Lana violeta', 'Lana magenta',
  'Lana rosa', 'Lana negra', 'Lana gris', 'Lana blanca',
];
const CONCRETE_COLORS = [
  [207, 213, 214], [224, 97, 1], [169, 48, 159], [36, 137, 199], [241, 175, 21], [94, 169, 24],
  [214, 101, 143], [55, 58, 62], [125, 125, 115], [21, 119, 136], [100, 32, 156], [45, 47, 143],
  [96, 60, 32], [73, 91, 36], [142, 33, 33], [8, 10, 15],
];
const CONCRETE_NAMES = [
  'blanco', 'naranja', 'magenta', 'azul claro', 'amarillo', 'lima', 'rosa', 'gris', 'gris claro',
  'cian', 'morado', 'azul', 'marrón', 'verde', 'rojo', 'negro',
];

const BLOCKS = [];

// Registro de texturas nuevas: newTile(pintor, fotogramas) reserva casillas del atlas y devuelve
// el índice. pintor(api, casilla, fotograma) dibuja cada una al construir el atlas. Las animadas
// ocupan casillas seguidas en la misma fila (el shader avanza de casilla con el tiempo).
const ATLAS_COLS = 128;   // casillas por lado del atlas de texturas (versión 12: antes 64, 4096 casillas; ahora 16384)
const EXTRA_TILES = [];
let NEXT_TILE = 128;
function newTile(painter, frames = 1) {
  if (frames > 1 && (NEXT_TILE % ATLAS_COLS) + frames > ATLAS_COLS) NEXT_TILE += ATLAS_COLS - (NEXT_TILE % ATLAS_COLS);
  const t = NEXT_TILE;
  NEXT_TILE += frames;
  if (NEXT_TILE > ATLAS_COLS * ATLAS_COLS) throw new Error('El atlas de texturas está lleno');
  EXTRA_TILES.push({ t, painter, frames });
  return t;
}

// Reserva de identificadores para bloques nuevos (siempre al final, para no romper partidas).
let NEXT_ID = 243;
function newIds(n = 1) { const id = NEXT_ID; NEXT_ID += n; return id; }

// tex: número (todas las caras) o {top, bottom, side}. Orden interno: +x, -x, +y, -y, +z, -z.
function defBlock(id, name, tex, opts) {
  const faces = typeof tex === 'number'
    ? [tex, tex, tex, tex, tex, tex]
    : [tex.side, tex.side, tex.top, tex.bottom, tex.side, tex.side];
  BLOCKS[id] = Object.assign({
    id, name, tex: faces,
    shape: 'cube',       // cube | cross | liquid | boxes | none
    solid: true,         // colisiona con el jugador
    opaque: true,        // oculta las caras vecinas y frena la luz de las antorchas
    blocksLight: true,   // proyecta sombra del sol
    cullSelf: true,      // oculta caras contra bloques iguales
    liquid: false,
    transparent: false,  // se dibuja en la pasada translúcida
    gravity: false,
    plant: false,
    selectable: true,
    fullBright: false,
    light: 0,            // luz que emite (0-15)
  }, opts || {});
}

const PLANT = { shape: 'cross', solid: false, opaque: false, blocksLight: false, plant: true };
const LIQUID = { shape: 'liquid', solid: false, opaque: false, blocksLight: false, liquid: true, selectable: false };

// ---------- Bloques originales (0-45) ----------
defBlock(B.AIR, 'Aire', 0, { shape: 'none', solid: false, opaque: false, blocksLight: false, selectable: false });
defBlock(B.STONE, 'Piedra', T.STONE);
defBlock(B.GRASS, 'Bloque de hierba', { top: T.GRASS_TOP, bottom: T.DIRT, side: T.GRASS_SIDE });
defBlock(B.DIRT, 'Tierra', T.DIRT);
defBlock(B.COBBLE, 'Roca', T.COBBLE);
defBlock(B.PLANKS, 'Tablones de madera', T.PLANKS);
defBlock(B.SAPLING, 'Brote', T.SAPLING, PLANT);
defBlock(B.BEDROCK, 'Lecho de roca', T.BEDROCK);
defBlock(B.WATER, 'Agua', T.WATER, Object.assign({}, LIQUID, { transparent: true, liquidKind: 'water', liquidLevel: 0 }));
defBlock(B.LAVA, 'Lava', T.LAVA, Object.assign({}, LIQUID, { fullBright: true, light: 15, lightColor: 4, liquidKind: 'lava', liquidLevel: 0 }));
defBlock(B.SAND, 'Arena', T.SAND, { gravity: true });
defBlock(B.GRAVEL, 'Grava', T.GRAVEL, { gravity: true });
defBlock(B.GOLD_ORE, 'Mena de oro', T.GOLD_ORE);
defBlock(B.IRON_ORE, 'Mena de hierro', T.IRON_ORE);
defBlock(B.COAL_ORE, 'Mena de carbón', T.COAL_ORE);
defBlock(B.LOG, 'Tronco', { top: T.LOG_TOP, bottom: T.LOG_TOP, side: T.LOG_SIDE });
defBlock(B.LEAVES, 'Hojas', T.LEAVES, { opaque: false, cullSelf: false });
defBlock(B.SPONGE, 'Esponja', T.SPONGE);
defBlock(B.GLASS, 'Cristal', T.GLASS, { opaque: false, blocksLight: false });
for (let i = 0; i < 16; i++) defBlock(B.WOOL_RED + i, WOOL_NAMES[i], T.WOOL0 + i);
defBlock(B.DANDELION, 'Diente de león', T.DANDELION, PLANT);
defBlock(B.ROSE, 'Rosa', T.ROSE, PLANT);
defBlock(B.BROWN_MUSHROOM, 'Champiñón marrón', T.BROWN_MUSHROOM, PLANT);
defBlock(B.RED_MUSHROOM, 'Champiñón rojo', T.RED_MUSHROOM, PLANT);
defBlock(B.GOLD_BLOCK, 'Bloque de oro', T.GOLD_BLOCK);
defBlock(B.IRON_BLOCK, 'Bloque de hierro', T.IRON_BLOCK);
defBlock(B.BRICK, 'Ladrillos', T.BRICK);
defBlock(B.TNT, 'TNT', { top: T.TNT_TOP, bottom: T.TNT_BOTTOM, side: T.TNT_SIDE });
defBlock(B.BOOKSHELF, 'Librería', { top: T.PLANKS, bottom: T.PLANKS, side: T.BOOKSHELF });
defBlock(B.MOSSY, 'Roca musgosa', T.MOSSY);
defBlock(B.OBSIDIAN, 'Obsidiana', T.OBSIDIAN);

// ---------- Materiales nuevos ----------
defBlock(B.SANDSTONE, 'Arenisca', { top: T.SANDSTONE_TOP, bottom: T.SANDSTONE_BOTTOM, side: T.SANDSTONE_SIDE });
defBlock(B.STONE_BRICK, 'Ladrillos de piedra', T.STONE_BRICK);
defBlock(B.MOSSY_STONE_BRICK, 'Ladrillos de piedra musgosos', T.MOSSY_STONE_BRICK);
defBlock(B.QUARTZ, 'Bloque de cuarzo', { top: T.QUARTZ_TOP, bottom: T.QUARTZ_TOP, side: T.QUARTZ_SIDE });
defBlock(B.GRANITE, 'Granito', T.GRANITE);
defBlock(B.DIORITE, 'Diorita', T.DIORITE);
defBlock(B.ANDESITE, 'Andesita', T.ANDESITE);
defBlock(B.BIRCH_PLANKS, 'Tablones de abedul', T.BIRCH_PLANKS);
defBlock(B.SPRUCE_PLANKS, 'Tablones de abeto', T.SPRUCE_PLANKS);
defBlock(B.BIRCH_LOG, 'Tronco de abedul', { top: T.BIRCH_LOG_TOP, bottom: T.BIRCH_LOG_TOP, side: T.BIRCH_LOG });
defBlock(B.SPRUCE_LOG, 'Tronco de abeto', { top: T.SPRUCE_LOG_TOP, bottom: T.SPRUCE_LOG_TOP, side: T.SPRUCE_LOG });
defBlock(B.TERRACOTTA, 'Terracota', T.TERRACOTTA);
defBlock(B.SNOW, 'Bloque de nieve', T.SNOW);
defBlock(B.ICE, 'Hielo', T.ICE, { opaque: false, blocksLight: false, transparent: true });
defBlock(B.DIAMOND_BLOCK, 'Bloque de diamante', T.DIAMOND_BLOCK);
defBlock(B.EMERALD_BLOCK, 'Bloque de esmeralda', T.EMERALD_BLOCK);
defBlock(B.LAPIS_BLOCK, 'Bloque de lapislázuli', T.LAPIS_BLOCK);
defBlock(B.CLAY, 'Arcilla', T.CLAY);
defBlock(B.NETHER_BRICK, 'Ladrillos del Nether', T.NETHER_BRICK);
defBlock(B.PRISMARINE, 'Prismarina', T.PRISMARINE);
for (let i = 0; i < 16; i++) defBlock(B.CONCRETE0 + i, 'Hormigón ' + CONCRETE_NAMES[i], T.CONCRETE0 + i);

// =====================================================================
//  Utilidades para bloques con forma
// =====================================================================

// Direcciones horizontales (x, z): 0 = norte, 1 = este, 2 = sur, 3 = oeste.
const DIR_XZ = [[0, -1], [1, 0], [0, 1], [-1, 0]];

function dirIndex(dx, dz) { return DIR_XZ.findIndex((d) => d[0] === dx && d[1] === dz); }
function dirFromLook(lx, lz) {
  return Math.abs(lx) > Math.abs(lz) ? (lx > 0 ? 1 : 3) : (lz < 0 ? 0 : 2);
}

// Caja en dieciseisavos -> caja en bloques. o = desplazamiento de la textura.
const px16 = (a) => a.map((v) => v / 16);
function box(b16, o16) { return { b: px16(b16), skip: -1, o: o16 ? px16(o16) : null }; }

// Mitad del bloque del lado d, entre las alturas y0 e y1.
function halfBox(d, y0, y1) {
  return [[0, y0, 0, 1, y1, 0.5], [0.5, y0, 0, 1, y1, 1], [0, y0, 0.5, 1, y1, 1], [0, y0, 0, 0.5, y1, 1]][d];
}

// Placa de grosor t pegada al borde d del bloque (puertas, trampillas, escaleras de mano).
function edgeBox(d, t, y0 = 0, y1 = 1) {
  return [[0, y0, 0, 1, y1, t], [1 - t, y0, 0, 1, y1, 1], [0, y0, 1 - t, 1, y1, 1], [0, y0, 0, t, y1, 1]][d];
}

// Cuarto del bloque en la esquina entre dos lados perpendiculares a y b.
function quarterBox(a, b, y0, y1) {
  const ha = halfBox(a, y0, y1), hb = halfBox(b, y0, y1);
  return [Math.max(ha[0], hb[0]), y0, Math.max(ha[2], hb[2]), Math.min(ha[3], hb[3]), y1, Math.min(ha[5], hb[5])];
}

const solidBelow = (get, x, y, z) => BLOCKS[get(x, y - 1, z)].solid;
// ¿Se puede colgar algo en (x, y, z)? Si encima hay un bloque sólido o una cadena (chainLike: blocks-v7.js).
const hangsBelow = (get, x, y, z) => { const d = BLOCKS[get(x, y + 1, z)]; return !!(d.solid || d.chainLike); };
// ¿Se puede pegar algo a este bloque? Bloques enteros, o con forma marcados como apoyo (columnas, postes).
const opaqueAt = (get, x, y, z) => { const d = BLOCKS[get(x, y, z)]; return (d.opaque || !!d.support) && d.solid; };

// =====================================================================
//  Escaleras
//  Cada material ocupa 8 identificadores: estado = orientación + 4 si está boca abajo.
//  Orientación = lado donde queda la parte alta.
// =====================================================================

const STAIR_BASE = 46;
const STAIR_GROUPS = [
  [46, [[B.PLANKS, 'Escaleras de madera'], [B.COBBLE, 'Escaleras de roca'], [B.STONE, 'Escaleras de piedra'],
    [B.BRICK, 'Escaleras de ladrillo'], [B.MOSSY, 'Escaleras de roca musgosa']]],
  [152, [[B.SANDSTONE, 'Escaleras de arenisca'], [B.STONE_BRICK, 'Escaleras de ladrillo de piedra'],
    [B.QUARTZ, 'Escaleras de cuarzo']]],
];

// Cajas de la escalera. kind: 'straight', 'outer' (un cuarto alto) o 'inner' (tres cuartos).
const stairShapeCache = new Map();
function stairShapeBoxes(facing, upside, kind, other) {
  const key = `${facing}${upside ? 1 : 0}${kind}${other}`;
  let boxes = stairShapeCache.get(key);
  if (boxes) return boxes;
  const slab = upside ? [0, 0.5, 0, 1, 1, 1] : [0, 0, 0, 1, 0.5, 1];
  const y0 = upside ? 0 : 0.5, y1 = upside ? 0.5 : 1, skip = upside ? 2 : 3;
  let steps;
  if (kind === 'outer') steps = [quarterBox(facing, other, y0, y1)];
  else if (kind === 'inner') steps = [halfBox(facing, y0, y1), quarterBox(other, (facing + 2) % 4, y0, y1)];
  else steps = [halfBox(facing, y0, y1)];
  boxes = [{ b: slab, skip: -1 }, ...steps.map((b) => ({ b, skip }))];
  stairShapeCache.set(key, boxes);
  return boxes;
}

function isStair(id) { return !!BLOCKS[id].stair; }

function stairInfo(id) {
  const s = id - BLOCKS[id].item;
  return { facing: s & 3, upside: s >= 4 };
}

// Forma según las vecinas, con la regla de Minecraft moderno (esquinas exteriores e interiores).
function stairShapeAt(get, x, y, z, id) {
  const { facing, upside } = stairInfo(id);
  const [fx, fz] = DIR_XZ[facing];
  const canTake = (d) => {
    const n = get(x + DIR_XZ[d][0], y, z + DIR_XZ[d][1]);
    if (!isStair(n)) return true;
    const o = stairInfo(n);
    return o.facing !== facing || o.upside !== upside;
  };
  const back = get(x + fx, y, z + fz);
  if (isStair(back)) {
    const o = stairInfo(back);
    if (o.upside === upside && (o.facing & 1) !== (facing & 1) && canTake((o.facing + 2) % 4))
      return stairShapeBoxes(facing, upside, 'outer', o.facing);
  }
  const front = get(x - fx, y, z - fz);
  if (isStair(front)) {
    const o = stairInfo(front);
    if (o.upside === upside && (o.facing & 1) !== (facing & 1) && canTake(o.facing))
      return stairShapeBoxes(facing, upside, 'inner', o.facing);
  }
  return BLOCKS[id].boxes;
}

for (const [first, mats] of STAIR_GROUPS) {
  mats.forEach(([mat, name], i) => {
    const base = first + i * 8;
    for (let s = 0; s < 8; s++) {
      defBlock(base + s, name, 0, {
        shape: 'boxes', boxes: stairShapeBoxes(s & 3, s >= 4, 'straight', -1),
        opaque: false, cullSelf: false, item: base, stair: true,
        shapeFn: (get, x, y, z, id) => stairShapeAt(get, x, y, z, id),
        place: (c) => base + dirFromLook(c.look.x, c.look.z) + (c.upper ? 4 : 0),
        rotate: (id) => base + (((id - base) & 3) + 1) % 4 + ((id - base) & 4),
      });
      BLOCKS[base + s].tex = BLOCKS[mat].tex.slice();
    }
  });
}

// =====================================================================
//  Adornos
// =====================================================================

defBlock(B.GLOWSTONE, 'Piedra luminosa', T.GLOWSTONE, { light: 15 });
defBlock(B.SEA_LANTERN, 'Linterna marina', T.SEA_LANTERN, { light: 15 });
defBlock(B.CRAFTING_TABLE, 'Mesa de trabajo', { top: T.CRAFTING_TOP, bottom: T.PLANKS, side: T.CRAFTING_SIDE });

// ¿Hay en (x, y, z) un muro, una valla, unos barrotes...? Sirven de pared para colgar cosas aunque no sean un bloque entero.
const wallLikeAt = (get, x, y, z) => { const d = BLOCKS[get(x, y, z)]; return !!(d.solid && (d.connect || d.joinAll)); };

// Hueco (en dieciseisavos, de 0 a 8) entre el borde del bloque y la superficie del vecino que está en (x, y, z), en la
// dirección d (índice de DIR_XZ, de mí hacia él), mirando la franja central (de 6 a 10 de ancho) entre las alturas y0
// e y1. 0 si es un bloque entero o no hay nada que tocar en esa franja.
function faceGap(get, x, y, z, d, y0 = 0, y1 = 16) {
  const id = get(x, y, z), n = BLOCKS[id];
  if (!n || n.shape !== 'boxes') return 0;
  const bs = n.shapeFn ? n.shapeFn(get, x, y, z, id, false) : n.boxes;
  if (!bs) return 0;
  const [dx, dz] = DIR_XZ[d];
  let near = null;
  for (const { b } of bs) {
    if (b[1] * 16 >= y1 || b[4] * 16 <= y0) continue;
    const lo = dx ? b[2] : b[0], hi = dx ? b[5] : b[3];
    if (hi <= 6 / 16 || lo >= 10 / 16) continue;
    const f = (dx > 0 ? b[0] : dx < 0 ? 1 - b[3] : dz > 0 ? b[2] : 1 - b[5]) * 16;
    near = near === null ? f : Math.min(near, f);
  }
  return near === null ? 0 : Math.max(0, Math.min(8, Math.round(near * 4) / 4));
}

const DECOR = { shape: 'boxes', solid: false, opaque: false, blocksLight: false, cullSelf: false };

// Antorcha: 0 = en el suelo; 1-4 = en la pared situada en la dirección (estado - 1).
const torchCache = new Map();
{
  const floor = [7, 0, 7, 9, 10, 9];
  const shift = [[0, 3, -7], [7, 3, 0], [0, 3, 7], [-7, 3, 0]];
  for (let s = 0; s < 5; s++) {
    const o = s === 0 ? [0, 0, 0] : shift[s - 1];
    const b = floor.map((v, i) => v + o[i % 3]);
    defBlock(B.TORCH + s, 'Antorcha', T.TORCH, Object.assign({}, DECOR, {
      boxes: [box(b, o)], light: 14, item: B.TORCH, flatIcon: true,
      place: (c) => (c.n[1] === 1 ? B.TORCH : c.n[1] === 0 ? B.TORCH + 1 + dirIndex(-c.n[0], -c.n[2]) : null),
      canStay: (get, x, y, z, id) => {
        const st = id - B.TORCH;
        if (st === 0) return solidBelow(get, x, y, z);
        const [dx, dz] = DIR_XZ[st - 1];
        return opaqueAt(get, x + dx, y, z + dz) || wallLikeAt(get, x + dx, y, z + dz);
      },
      // En la pared, la antorcha se acerca hasta tocar lo que tiene detrás: una columna o un muro son más estrechos
      // que el bloque, y pegada al borde se quedaba flotando.
      shapeFn: s === 0 ? undefined : (get, x, y, z) => {
        const [dx, dz] = DIR_XZ[s - 1];
        const e = faceGap(get, x + dx, y, z + dz, s - 1, 3, 13);
        if (!e) return BLOCKS[B.TORCH + s].boxes;
        const k = s * 100 + e;
        let bs = torchCache.get(k);
        if (!bs) {
          const sh = [dx * e, 0, dz * e], oo = o.map((v, i) => v + sh[i]);
          bs = [box(b.map((v, i) => v + sh[i % 3]), oo)];
          torchCache.set(k, bs);
        }
        return bs;
      },
      rotate: (id) => (id === B.TORCH ? id : B.TORCH + 1 + (id - B.TORCH) % 4),
    }));
  }
}

// Farol: 0 = apoyado en el suelo, 1 = colgando del techo.
defBlock(B.LANTERN, 'Farol', { top: T.LANTERN_TOP, bottom: T.LANTERN_TOP, side: T.LANTERN_SIDE }, Object.assign({}, DECOR, {
  boxes: [box([5, 0, 5, 11, 7, 11])], light: 15, item: B.LANTERN, flatIcon: true,
}));
defBlock(B.LANTERN + 1, 'Farol', { top: T.LANTERN_TOP, bottom: T.LANTERN_TOP, side: T.LANTERN_SIDE }, Object.assign({}, DECOR, {
  boxes: [box([5, 8, 5, 11, 15, 11], [0, 8, 0])], light: 15, item: B.LANTERN, flatIcon: true,
}));
for (const id of [B.LANTERN, B.LANTERN + 1]) {
  Object.assign(BLOCKS[id], {
    place: (c) => (c.n[1] === -1 ? B.LANTERN + 1 : B.LANTERN),
    canStay: (get, x, y, z, i) => (i === B.LANTERN ? solidBelow(get, x, y, z) : hangsBelow(get, x, y, z)),
  });
}

// Alfombras: una capa fina de lana.
for (let i = 0; i < 16; i++) {
  defBlock(B.CARPET0 + i, 'Alfombra ' + WOOL_NAMES[i].slice(5), T.WOOL0 + i, {
    shape: 'boxes', boxes: [box([0, 0, 0, 16, 1, 16])], opaque: false, blocksLight: false, cullSelf: false,
    canStay: (get, x, y, z) => { const b = get(x, y - 1, z); return b !== B.AIR && !BLOCKS[b].liquid; },
  });
}

// Escalera de mano: pegada a la pared situada en la dirección del estado. Se puede trepar.
for (let d = 0; d < 4; d++) {
  defBlock(B.LADDER + d, 'Escalera de mano', T.LADDER, Object.assign({}, DECOR, {
    boxes: [{ b: edgeBox(d, 1 / 16), skip: -1 }], item: B.LADDER, climbable: true, flatIcon: true,
    place: (c) => (c.n[1] === 0 ? B.LADDER + dirIndex(-c.n[0], -c.n[2]) : null),
    canStay: (get, x, y, z, id) => { const [dx, dz] = DIR_XZ[id - B.LADDER]; return opaqueAt(get, x + dx, y, z + dz); },
    rotate: (id) => B.LADDER + (id - B.LADDER + 1) % 4,
  }));
}

// =====================================================================
//  Bloques con forma
// =====================================================================

// Losas: 2 identificadores por material (abajo, arriba). Dos losas iguales forman el bloque entero.
const SLAB_MATERIALS = [
  [B.STONE, 'Losa de piedra'], [B.COBBLE, 'Losa de roca'], [B.PLANKS, 'Losa de madera'], [B.BRICK, 'Losa de ladrillo'],
  [B.STONE_BRICK, 'Losa de ladrillo de piedra'], [B.SANDSTONE, 'Losa de arenisca'], [B.QUARTZ, 'Losa de cuarzo'],
  [B.SPRUCE_PLANKS, 'Losa de abeto'],
];
SLAB_MATERIALS.forEach(([mat, name], i) => {
  const base = B.SLAB0 + i * 2;
  for (let s = 0; s < 2; s++) {
    defBlock(base + s, name, 0, {
      shape: 'boxes', boxes: [{ b: s ? [0, 0.5, 0, 1, 1, 1] : [0, 0, 0, 1, 0.5, 1], skip: -1 }],
      opaque: false, cullSelf: false, item: base, slab: { material: mat, top: s === 1 },
      place: (c) => base + (c.upper ? 1 : 0),
    });
    BLOCKS[base + s].tex = BLOCKS[mat].tex.slice();
  }
});
function isSlab(id) { return !!BLOCKS[id].slab; }

// Vallas, muros, paneles y barrotes: se conectan con sus vecinos.
// post = poste central; arms = brazos [lado bajo, lado alto, y0, y1] hacia cada vecino conectado.
const connectCache = new Map();
// ext: cuánto (en dieciseisavos) se alarga cada brazo dentro del vecino, para llegar a una columna (ver postInset).
function connectedShape(kind, mask, collide, ext) {
  const key = kind + mask + (collide ? 'c' : '') + (ext ? ext.join(',') : '');
  let boxes = connectCache.get(key);
  if (boxes) return boxes;
  const S = {
    fence: { post: [6, 10], postH: 16, arms: [[7, 9, 6, 9], [7, 9, 12, 15]] },
    wall: { post: [4, 12], postH: 16, arms: [[5, 11, 0, 14]] },
    pane: { post: [7, 9], postH: 16, arms: [[7, 9, 0, 16]] },
  }[kind];
  // Paneles (de cristal, vidrieras, barrotes): de una pieza por eje, sin poste aparte. Con el poste y cada brazo por
  // separado, las caras de dentro (entre el poste y los brazos) se veían a través del cristal como líneas finas en medio
  // de cada bloque. Si se une a una columna (ext: el brazo sale del bloque), como los demás.
  if (kind === 'pane' && !(ext && ext.some(Boolean))) {
    const has = (d) => !!(mask & (1 << d)), xOn = has(1) || has(3), zOn = has(0) || has(2);
    boxes = [];
    if (xOn || !zOn) boxes.push(box([has(3) ? 0 : 7, 0, 7, has(1) ? 16 : 9, 16, 9]));
    if (zOn && !xOn) boxes.push(box([7, 0, has(0) ? 0 : 7, 9, 16, has(2) ? 16 : 9]));
    if (zOn && xOn) { if (has(0)) boxes.push(box([7, 0, 0, 9, 16, 7])); if (has(2)) boxes.push(box([7, 0, 9, 9, 16, 16])); }
    connectCache.set(key, boxes);
    return boxes;
  }
  const top = collide && kind !== 'pane' ? 24 : null; // vallas y muros no se pueden saltar
  const [p0, p1] = S.post;
  boxes = [box([p0, 0, p0, p1, top || S.postH, p1])];
  for (let d = 0; d < 4; d++) {
    if (!(mask & (1 << d))) continue;
    for (const [lo, hi, y0, y1] of collide ? [[S.arms[0][0], S.arms[0][1], 0, top || 16]] : S.arms) {
      const yy0 = collide ? 0 : y0, yy1 = collide ? (top || 16) : y1;
      const e = ext ? ext[d] : 0;
      const b = [[lo, yy0, -e, hi, yy1, p0], [p1, yy0, lo, 16 + e, yy1, hi], [lo, yy0, p1, hi, yy1, 16 + e], [-e, yy0, lo, p0, yy1, hi]][d];
      // Si sale del bloque, la textura se corre lo mismo: si no, se leería la casilla vecina del atlas (salía morado).
      boxes.push(e ? box(b, [[0, 0, -e], [e, 0, 0], [0, 0, e], [-e, 0, 0]][d]) : box(b));
    }
  }
  connectCache.set(key, boxes);
  return boxes;
}

// ¿Se puede unir a la puerta de valla nid desde el lado d (índice de DIR_XZ, visto desde la puerta hacia fuera o al
// revés: da igual, solo cuenta el eje)? Solo por los postes, no por delante ni por detrás. Igual con las puertas de
// verja (blocks-v10.js): solo por los lados de la hoja. Lo que no es puerta, sí.
function gateJoins(nid, d) {
  const n = BLOCKS[nid], g = n.gate;
  if (g) return ((nid - g.base) & 1) !== (d & 1);
  if (n.spearDoor) return (n.door.facing & 1) !== (d & 1);
  return true;
}

// ¿Es el vecino nid una columna o un poste (basa, fuste, capitel, poste de madera, de farola...)? Va por el nombre
// (mirando solo la forma también entraban mesas redondas, yunques, rosetones...), y además tiene que ser sólido,
// de cajas, y con algo macizo que cruce su centro de abajo arriba. Devuelve cuánto hay (en dieciseisavos) desde la
// cara compartida, la del lado d (índice de DIR_XZ, de mí hacia él), hasta su superficie, para que el brazo que se
// une llegue a tocarla; o null si no es una columna.
const postCache = new Map(), POST_NAMES = /^(Basa|Fuste|Capitel) de columna|^Poste de|^Columna|^Pilar de balaustrada/;
function postInset(nid, d) {
  const key = nid * 4 + d;
  if (postCache.has(key)) return postCache.get(key);
  let out = null;
  const n = BLOCKS[nid];
  if (n && POST_NAMES.test(n.name || '') && n.solid && n.shape === 'boxes' && !n.connect && !n.gate && n.boxes && n.boxes.length) {
    const bs = n.boxes.map((x) => x.b);
    // Lo que pasa por el centro tiene que cubrir de 0 a 1 de alto, sin huecos.
    const mid = bs.filter((b) => b[0] <= 0.5 && b[3] >= 0.5 && b[2] <= 0.5 && b[5] >= 0.5).sort((a, b) => a[1] - b[1]);
    let y = 0;
    for (const b of mid) if (b[1] <= y + 0.01) y = Math.max(y, b[4]);
    if (mid.length && y >= 0.99) {
      // La superficie que mira hacia mí, frente al brazo (la franja central de 6 a 10), a cada altura; vale la más
      // honda (el fuste, no la basa ancha), y lo que el brazo entre en las partes anchas queda dentro de la piedra.
      const [dx, dz] = DIR_XZ[d];
      let deepest = 0;
      for (let yy = 0.5; yy < 16; yy++) {
        const y = yy / 16;
        let near = 8;
        for (const b of bs) {
          if (b[1] > y || b[4] < y) continue;
          const lo = dx ? b[2] : b[0], hi = dx ? b[5] : b[3];
          if (hi < 6 / 16 || lo > 10 / 16) continue;
          near = Math.min(near, Math.max(0, (dx > 0 ? b[0] : dx < 0 ? 1 - b[3] : dz > 0 ? b[2] : 1 - b[5]) * 16));
        }
        deepest = Math.max(deepest, near);
      }
      out = Math.round(deepest * 4) / 4;
    }
  }
  postCache.set(key, out);
  return out;
}

function defConnected(id, name, tex, kind, group) {
  defBlock(id, name, tex, {
    shape: 'boxes', opaque: false, blocksLight: false, cullSelf: false, connect: group,
    boxes: connectedShape(kind, 0, false),
    itemBoxes: connectedShape(kind, 0b1010, false), // en la mano y el menú: unido a ambos lados
    shapeFn: (get, x, y, z, i, collide) => {
      let mask = 0, ext = null;
      for (let d = 0; d < 4; d++) {
        const nid = get(x + DIR_XZ[d][0], y, z + DIR_XZ[d][1]), n = BLOCKS[nid];
        if (!gateJoins(nid, d)) continue;
        // joinAll: piezas que se unen con todo lo que se conecta (las verjas de lanzas de blocks-v10.js).
        if (n.connect === group || n.joinAll || (n.shape === 'cube' && n.opaque && n.solid)) mask |= 1 << d;
        else {
          const e = postInset(nid, d);
          if (e !== null) { mask |= 1 << d; if (e) (ext || (ext = [0, 0, 0, 0]))[d] = e; }
        }
      }
      return connectedShape(kind, mask, collide, ext);
    },
  });
}
defConnected(B.FENCE0, 'Valla de madera', T.PLANKS, 'fence', 'fence');
defConnected(B.FENCE0 + 1, 'Valla de abedul', T.BIRCH_PLANKS, 'fence', 'fence');
defConnected(B.FENCE0 + 2, 'Valla de abeto', T.SPRUCE_PLANKS, 'fence', 'fence');
defConnected(B.FENCE0 + 3, 'Valla del Nether', T.NETHER_BRICK, 'fence', 'nether_fence');
defConnected(B.WALL0, 'Muro de roca', T.COBBLE, 'wall', 'wall');
defConnected(B.WALL0 + 1, 'Muro de roca musgosa', T.MOSSY, 'wall', 'wall');
defConnected(B.WALL0 + 2, 'Muro de ladrillo de piedra', T.STONE_BRICK, 'wall', 'wall');
defConnected(B.GLASS_PANE, 'Panel de cristal', T.GLASS, 'pane', 'pane');
defConnected(B.IRON_BARS, 'Barrotes de hierro', T.IRON_BARS, 'pane', 'pane');

// Puerta: estado = orientación (0-3) + 4 si abierta + 8 si es la mitad de arriba.
// Cerrada ocupa el borde más cercano al jugador que la colocó; abierta, el lateral izquierdo.
const DOOR_T = 3 / 16;
for (let s = 0; s < 16; s++) {
  const facing = s & 3, open = (s >> 2) & 1, upper = (s >> 3) & 1;
  const edge = open ? (facing + 3) % 4 : (facing + 2) % 4;
  defBlock(B.DOOR + s, 'Puerta de madera', upper ? T.DOOR_UPPER : T.DOOR_LOWER, {
    shape: 'boxes', boxes: [{ b: edgeBox(edge, DOOR_T), skip: -1 }], opaque: false, blocksLight: false,
    cullSelf: false, item: B.DOOR, door: { facing, open: !!open, upper: !!upper }, interact: 'door', flatIcon: true,
    canStay: (get, x, y, z, id) => {
      const st = id - B.DOOR;
      if (st & 8) return get(x, y - 1, z) === id - 8;
      return solidBelow(get, x, y, z) && get(x, y + 1, z) === id + 8;
    },
    rotate: (id) => { const t = id - B.DOOR; return B.DOOR + (t & 12) + ((t & 3) + 1) % 4; },
  });
}
BLOCKS[B.DOOR].tex = [T.DOOR_LOWER, T.DOOR_LOWER, T.DOOR_LOWER, T.DOOR_LOWER, T.DOOR_LOWER, T.DOOR_LOWER];

// Trampilla: estado = orientación (0-3) + 4 si está en la mitad de arriba + 8 si abierta.
for (let s = 0; s < 16; s++) {
  const facing = s & 3, top = (s >> 2) & 1, open = (s >> 3) & 1;
  const b = open ? edgeBox(facing, DOOR_T) : top ? [0, 13 / 16, 0, 1, 1, 1] : [0, 0, 0, 1, 3 / 16, 1];
  defBlock(B.TRAPDOOR + s, 'Trampilla de madera', T.TRAPDOOR, {
    shape: 'boxes', boxes: [{ b, skip: -1 }], opaque: false, blocksLight: false, cullSelf: false,
    item: B.TRAPDOOR, interact: 'trapdoor',
    place: (c) => B.TRAPDOOR + dirFromLook(c.look.x, c.look.z) + (c.upper ? 4 : 0),
    rotate: (id) => { const t = id - B.TRAPDOOR; return B.TRAPDOOR + (t & 12) + ((t & 3) + 1) % 4; },
  });
}

// Líquido corriendo: nivel 1 junto al origen; cuanto más alto, más fino y más lejos.
for (let k = 1; k <= 7; k++) {
  defBlock(B.WATER_FLOW + k - 1, 'Agua', T.WATER, Object.assign({}, LIQUID, { transparent: true, liquidKind: 'water', liquidLevel: k, item: B.WATER }));
}
for (let k = 1; k <= 3; k++) {
  defBlock(B.LAVA_FLOW + k - 1, 'Lava', T.LAVA, Object.assign({}, LIQUID, { fullBright: true, light: 15, lightColor: 4, liquidKind: 'lava', liquidLevel: k, item: B.LAVA }));
}
const LIQUID_MAX_SPREAD = { water: 7, lava: 3 };
function liquidId(kind, level) {
  if (level === 0) return kind === 'water' ? B.WATER : B.LAVA;
  return (kind === 'water' ? B.WATER_FLOW : B.LAVA_FLOW) + level - 1;
}
const isLiquidKind = (id, kind) => BLOCKS[id].liquidKind === kind;

// =====================================================================
//  Menú de bloques por pestañas
// =====================================================================

const range = (a, n, step = 1) => Array.from({ length: n }, (_, i) => a + i * step);
const INVENTORY_TABS = [
  { name: 'Construcción', items: [
    B.STONE, B.COBBLE, B.BRICK, B.PLANKS, B.BIRCH_PLANKS, B.SPRUCE_PLANKS, B.LOG, B.BIRCH_LOG, B.SPRUCE_LOG,
    B.STONE_BRICK, B.MOSSY_STONE_BRICK, B.MOSSY, B.SANDSTONE, B.QUARTZ, B.GRANITE, B.DIORITE, B.ANDESITE, B.TERRACOTTA,
    B.GLASS, B.ICE, B.SNOW, B.CLAY, B.NETHER_BRICK, B.PRISMARINE, B.OBSIDIAN, B.BEDROCK, B.SPONGE,
    B.IRON_BLOCK, B.GOLD_BLOCK, B.DIAMOND_BLOCK, B.EMERALD_BLOCK, B.LAPIS_BLOCK, B.BOOKSHELF, B.TNT,
  ] },
  { name: 'Con forma', items: [
    ...range(46, 5, 8), ...range(152, 3, 8), ...range(B.SLAB0, 8, 2),
    ...range(B.FENCE0, 4), ...range(B.WALL0, 3), B.GLASS_PANE, B.IRON_BARS, B.DOOR, B.TRAPDOOR,
  ] },
  { name: 'Adornos', items: [
    B.TORCH, B.LANTERN, B.GLOWSTONE, B.SEA_LANTERN, B.CRAFTING_TABLE, B.LADDER, ...range(B.CARPET0, 16),
  ] },
  { name: 'Colores', items: [...range(B.WOOL_RED, 16), ...range(B.CONCRETE0, 16)] },
  { name: 'Naturaleza', items: [
    B.GRASS, B.DIRT, B.SAND, B.GRAVEL, B.LEAVES, B.SAPLING, B.DANDELION, B.ROSE, B.BROWN_MUSHROOM, B.RED_MUSHROOM,
    B.COAL_ORE, B.IRON_ORE, B.GOLD_ORE, B.WATER, B.LAVA,
  ] },
];
const INVENTORY = INVENTORY_TABS.flatMap((t) => t.items);

function isReplaceable(id) { return id === B.AIR || BLOCKS[id].liquid; }

function plantCanStay(id, below) {
  if (id === B.BROWN_MUSHROOM || id === B.RED_MUSHROOM) return BLOCKS[below].opaque;
  return below === B.GRASS || below === B.DIRT;
}
for (const id of [B.SAPLING, B.DANDELION, B.ROSE, B.BROWN_MUSHROOM, B.RED_MUSHROOM]) {
  BLOCKS[id].canStay = (get, x, y, z, i) => plantCanStay(i, get(x, y - 1, z));
}

// Objeto que representa al bloque en la mano / menú (p. ej. todas las orientaciones de una escalera).
function itemOf(id) { return BLOCKS[id].item !== undefined ? BLOCKS[id].item : id; }

// Gira un bloque 90° en sentido horario (para pegar estructuras giradas).
function rotateBlock(id) { return BLOCKS[id].rotate ? BLOCKS[id].rotate(id) : id; }

// Tablas rápidas por identificador (luz y sombreado). Se rellenan con buildBlockTables(),
// que debe llamarse después de definir todos los bloques (al final de blocks-modern.js).
// Números de bloque posibles (las partidas los guardan en 2 bytes: hasta 65.536). Hasta la versión 10 eran 32.768.
const MAX_BLOCK_IDS = 65536;
const LIGHT_EMIT = new Uint8Array(MAX_BLOCK_IDS);
const LIGHT_STOP = new Uint8Array(MAX_BLOCK_IDS);
const OCCLUDES = new Uint8Array(MAX_BLOCK_IDS); // tapa la luz en las esquinas (iluminación suave)
// Color de la luz de cada bloque (índice en LIGHT_TINTS; 0 = la luz cálida de antorchas y lámparas).
const LIGHT_COLOR = new Uint8Array(MAX_BLOCK_IDS);
// Piezas macizas que no son bloques enteros (escaleras, losas, tejados, rampas): la luz no las atraviesa,
// pero se iluminan con la de alrededor (World.lightAt la calcula a partir de las vecinas).
const LIGHT_HALF = new Uint8Array(MAX_BLOCK_IDS);
const LIGHT_TINTS = [[1, 0.86, 0.66], [1, 0.32, 0.28], [0.35, 0.92, 1], [1, 0.86, 0.32], [1, 0.58, 0.28]];
const LIGHT_TINT = { calida: 0, roja: 1, cian: 2, amarilla: 3, lava: 4 };
function buildBlockTables() {
  if (BLOCKS.length > MAX_BLOCK_IDS) throw new Error('Demasiados tipos de bloque');
  for (let i = 0; i < MAX_BLOCK_IDS; i++) {
    const d = BLOCKS[i];
    LIGHT_EMIT[i] = d ? d.light : 0;
    LIGHT_COLOR[i] = d && d.lightColor ? d.lightColor : 0;
    // Frenan la luz de antorchas y lámparas los bloques enteros y las piezas macizas (escaleras, losas, tejados,
    // rampas): si no, la luz de dentro de una casa sale por el tejado y la madera parece translúcida.
    LIGHT_HALF[i] = d && !d.opaque && (d.stair || d.slab || d.vslab || d.roof || d.ridge || d.lightHalf) ? 1 : 0;
    // (lightStop: frena la luz del todo, como un bloque macizo, y sin la de sus vecinas dentro (no es LIGHT_HALF): las
    // chimeneas y sus conductos, blocks-v12.js. Cada cara, la luz del lado hacia el que mira.)
    LIGHT_STOP[i] = d ? (d.opaque || LIGHT_HALF[i] || d.lightStop ? 1 : 0) : 1;
    OCCLUDES[i] = d && d.opaque && d.shape === 'cube' ? 1 : 0;
  }
}
buildBlockTables();
