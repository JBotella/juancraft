'use strict';

// =====================================================================
//  Bloques y texturas de la versión moderna.
//  IMPORTANTE: los identificadores se reparten en orden con newIds(). Añade siempre los
//  bloques nuevos AL FINAL de este archivo; cambiar el orden rompería las partidas guardadas.
// =====================================================================

// Dirección horizontal (norte, este, sur, oeste) -> índice de cara del cubo que mira hacia ella.
const DIR_FACE = [5, 0, 4, 1];

// Ruido fijo por píxel (no cambia entre fotogramas ni entre partidas).
const pixNoise = (x, y, s = 0) => {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// ---------- Agua y lava animadas (4 fotogramas) ----------
const T_WATER_ANIM = newTile((a, t, f) => {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const ph = f * Math.PI / 2;
    const w = 1 + Math.sin((x + y * 0.5) * 0.8 + ph) * 0.07 + Math.sin(x * 0.3 - y * 0.9 + ph) * 0.05;
    a.px(t, x, y, a.sh([45, 85, 225], w * (0.94 + pixNoise(x, y) * 0.12)), 170);
  }
}, 4);
const T_LAVA_ANIM = newTile((a, t, f) => {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const ph = f * Math.PI / 2;
    const n = Math.sin(x * 0.9 + pixNoise(x, y, 1) * 0.8 + ph) * Math.cos(y * 0.8 + pixNoise(x, y, 2) * 0.8 - ph);
    a.px(t, x, y, a.mix([200, 60, 10], [255, 195, 50], ((n + 1) / 2) * 0.8 + pixNoise(x, y, 3) * 0.2));
  }
}, 4);
for (let id = 0; id < BLOCKS.length; id++) {
  const d = BLOCKS[id];
  if (!d || !d.liquid) continue;
  const t = d.liquidKind === 'water' ? T_WATER_ANIM : T_LAVA_ANIM;
  d.tex = [t, t, t, t, t, t];
  d.animated = true;
}

// ---------- Texturas de partículas ----------
const T_SMOKE = newTile((a, t) => {
  a.blank(t);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const dx = x - 7.5, dy = y - 7.5, r = Math.sqrt(dx * dx + dy * dy);
    if (r < 6.5 - pixNoise(x, y, 4) * 2) a.px(t, x, y, a.sh([230, 230, 230], 0.8 + pixNoise(x, y, 5) * 0.25));
  }
});
const T_FLAME = newTile((a, t) => {
  a.blank(t);
  for (let y = 2; y < 16; y++) for (let x = 0; x < 16; x++) {
    const w = (y - 1) * 0.42 * (1 - (y - 2) / 22), dx = Math.abs(x - 7.5);
    if (dx < w + pixNoise(x, y, 6) * 0.8) a.px(t, x, y, a.mix([255, 245, 170], [240, 110, 20], Math.min(1, dx / (w + 0.5) + (15 - y) / 30)));
  }
});
const T_SPARK = newTile((a, t) => {
  a.blank(t);
  for (let y = 5; y < 11; y++) for (let x = 5; x < 11; x++) a.px(t, x, y, (x === 7 || x === 8) && (y === 7 || y === 8) ? [255, 240, 160] : [250, 140, 30]);
});

// Bloques que sueltan partículas (y qué tipo).
for (let s = 0; s < 5; s++) BLOCKS[B.TORCH + s].emitter = 'torch';
for (let id = 0; id < BLOCKS.length; id++) if (BLOCKS[id] && BLOCKS[id].liquidKind === 'lava') BLOCKS[id].emitter = 'lava';

// =====================================================================
//  Fuego, hoguera y TNT encendida
// =====================================================================

const T_FIRE_ANIM = newTile((a, t, f) => {
  a.blank(t);
  for (let x = 0; x < 16; x++) {
    // Altura de cada columna de llama: varía con el fotograma para que "baile".
    const h = 6 + 8 * Math.abs(Math.sin(x * 0.9 + f * 1.7)) * (0.6 + pixNoise(x, f, 7) * 0.4);
    for (let y = 0; y < h; y++) {
      const k = y / h;
      a.px(t, x, 15 - y, a.mix([255, 235, 120], [200, 50, 10], Math.min(1, k * 1.3 + pixNoise(x, y, f) * 0.2)));
    }
  }
}, 4);
const T_CAMPFIRE_SIDE = newTile((a, t) => {
  a.blank(t);
  for (let y = 9; y < 16; y++) for (let x = 0; x < 16; x++) {
    const log = y < 12 ? (x % 8 < 7) : (x > 2 && x < 13);
    if (log) a.px(t, x, y, a.vary(y === 9 || y === 12 ? [70, 50, 30] : [110, 80, 45], 0.12));
  }
  for (let x = 3; x < 13; x++) a.px(t, x, 15, a.vary([60, 60, 60], 0.2));
});
const T_CAMPFIRE_TOP = newTile((a, t) => {
  a.fill(t, [70, 66, 62], 0.25);
  for (let i = 0; i < 16; i++) { a.px(t, i, 3, [110, 80, 45]); a.px(t, i, 4, [110, 80, 45]); a.px(t, i, 11, [110, 80, 45]); a.px(t, i, 12, [110, 80, 45]); }
  for (let y = 5; y < 11; y++) for (let x = 5; x < 11; x++) a.px(t, x, y, a.mix([255, 150, 40], [120, 30, 10], pixNoise(x, y, 8)));
});
const T_TNT_LIT = newTile((a, t, f) => {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const c = a.getPx(T.TNT_SIDE, x, y);
    a.px(t, x, y, f % 2 === 0 ? a.mix(c, [255, 255, 255], 0.65) : c);
  }
}, 4);

// Arden: madera, lana, hojas, plantas, libros y TNT.
for (let id = 0; id < BLOCKS.length; id++) {
  const d = BLOCKS[id];
  if (!d || d.liquid || id === B.AIR) continue;
  const m = soundMaterial(d);
  if (m === 'wood' || m === 'cloth' || d.plant || id === B.LEAVES || id === B.TNT) d.flammable = true;
}

B.FIRE = newIds(1);
defBlock(B.FIRE, 'Fuego', T_FIRE_ANIM, {
  shape: 'cross', solid: false, opaque: false, blocksLight: false, light: 15, animated: true, emitter: 'fire',
  canStay: (get, x, y, z) => {
    if (BLOCKS[get(x, y - 1, z)].solid) return true;
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]]) if (BLOCKS[get(x + dx, y + dy, z + dz)].flammable) return true;
    return false;
  },
});

// Hoguera: 0 = encendida, 1 = apagada. Clic derecho la enciende o apaga.
B.CAMPFIRE = newIds(2);
for (let s = 0; s < 2; s++) {
  defBlock(B.CAMPFIRE + s, 'Hoguera', { top: T_CAMPFIRE_TOP, bottom: T_CAMPFIRE_TOP, side: T_CAMPFIRE_SIDE }, {
    shape: 'boxes', boxes: [box([0, 0, 0, 16, 7, 16])], opaque: false, blocksLight: false, cullSelf: false,
    item: B.CAMPFIRE, interact: 'campfire', sound: 'wood',
    light: s === 0 ? 15 : 0, emitter: s === 0 ? 'campfire' : undefined,
    innerCross: s === 0 ? { tile: T_FIRE_ANIM, y0: 0.3, h: 0.7 } : null,
  });
}

// TNT encendida: parpadea y explota a los pocos segundos.
B.TNT_LIT = newIds(1);
defBlock(B.TNT_LIT, 'TNT encendida', T_TNT_LIT, { animated: true, item: B.TNT, light: 6 });

INVENTORY_TABS[2].items.splice(2, 0, B.CAMPFIRE, B.FIRE);
BLOCKS[B.TNT].interact = 'tnt'; // clic derecho: encender

// =====================================================================
//  Utilidades para definir familias de bloques
// =====================================================================

function cube(name, tex, opts) { const id = newIds(1); defBlock(id, name, tex, opts); return id; }

function defineStairs(mat, name) {
  const base = newIds(8);
  for (let s = 0; s < 8; s++) {
    defBlock(base + s, name, 0, {
      shape: 'boxes', boxes: stairShapeBoxes(s & 3, s >= 4, 'straight', -1), opaque: false, cullSelf: false,
      item: base, stair: true, sound: BLOCKS[mat].sound,
      shapeFn: (get, x, y, z, id) => stairShapeAt(get, x, y, z, id),
      place: (c) => base + dirFromLook(c.look.x, c.look.z) + (c.upper ? 4 : 0),
      rotate: (id) => base + (((id - base) & 3) + 1) % 4 + ((id - base) & 4),
    });
    BLOCKS[base + s].tex = BLOCKS[mat].tex.slice();
  }
  return base;
}

function defineSlab(mat, name) {
  const base = newIds(2);
  for (let s = 0; s < 2; s++) {
    defBlock(base + s, name, 0, {
      shape: 'boxes', boxes: [{ b: s ? [0, 0.5, 0, 1, 1, 1] : [0, 0, 0, 1, 0.5, 1], skip: -1 }],
      opaque: false, cullSelf: false, item: base, slab: { material: mat, top: s === 1 }, sound: BLOCKS[mat].sound,
      place: (c) => base + (c.upper ? 1 : 0),
    });
    BLOCKS[base + s].tex = BLOCKS[mat].tex.slice();
  }
  return base;
}

// Puerta genérica: estado = orientación + 4 si abierta + 8 si es la mitad de arriba.
function defineDoor(name, lowerTile, upperTile) {
  const base = newIds(16);
  for (let s = 0; s < 16; s++) {
    const facing = s & 3, open = (s >> 2) & 1, upper = (s >> 3) & 1;
    const edge = open ? (facing + 3) % 4 : (facing + 2) % 4;
    defBlock(base + s, name, upper ? upperTile : lowerTile, {
      shape: 'boxes', boxes: [{ b: edgeBox(edge, DOOR_T), skip: -1 }], opaque: false, blocksLight: false,
      cullSelf: false, item: base, door: { facing, open: !!open, upper: !!upper, base }, interact: 'door', flatIcon: true, sound: 'wood',
      canStay: (get, x, y, z, id) => {
        if ((id - base) & 8) return get(x, y - 1, z) === id - 8;
        return solidBelow(get, x, y, z) && get(x, y + 1, z) === id + 8;
      },
      rotate: (id) => { const t = id - base; return base + (t & 12) + ((t & 3) + 1) % 4; },
    });
  }
  return base;
}
for (let s = 0; s < 16; s++) BLOCKS[B.DOOR + s].door.base = B.DOOR; // la puerta original usa la misma lógica

// Pintores de texturas reutilizables.
function paintLeaves(a, t, c, holes = 0.2) {
  a.blank(t);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (pixNoise(x, y, t) < holes) continue;
    a.px(t, x, y, a.sh(c, 0.65 + pixNoise(x, y, t + 1) * 0.5));
  }
}
function paintDoor(a, t, upper, c) {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const frame = x < 2 || x > 13 || y < 2 || y > 13;
    let col = a.vary(a.sh(c, frame ? 0.8 : 1), 0.08);
    if (!frame && x % 4 === 1) col = a.sh(col, 0.85);
    a.px(t, x, y, col);
  }
  if (upper) for (const [x0, y0] of [[3, 3], [9, 3], [3, 9], [9, 9]])
    for (let y = y0; y < y0 + 4; y++) for (let x = x0; x < x0 + 4; x++) a.px(t, x, y, [0, 0, 0], 0);
  else { a.px(t, 12, 2, [60, 60, 60]); a.px(t, 12, 3, [60, 60, 60]); }
}
function paintBricks(a, t, c, mortar, rows = 4) {
  const rh = 16 / rows;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const row = Math.floor(y / rh), off = (row & 1) * 4;
    const m = y % rh === rh - 1 || ((x + off) & 7) === 7;
    a.px(t, x, y, m ? a.vary(mortar, 0.08) : a.vary(a.sh(c, (y % rh === 0 || (x + off) % 8 === 0) ? 1.1 : 1), 0.1));
  }
}
function paintPolished(a, t, c) {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const edge = x === 0 || y === 0 ? 1.15 : x === 15 || y === 15 ? 0.75 : 1;
    a.px(t, x, y, a.vary(a.sh(c, edge), 0.05));
  }
}

// =====================================================================
//  Maderas: abedul y abeto (completar) + roble oscuro, jungla, acacia, cerezo y mangle
// =====================================================================

const WOOD = {};
WOOD.oak = { planks: B.PLANKS, log: B.LOG, leaves: B.LEAVES, door: B.DOOR, stairs: 46, fence: B.FENCE0 };
{
  const tBirchLeaves = newTile((a, t) => paintLeaves(a, t, [128, 167, 85]));
  const tSpruceLeaves = newTile((a, t) => paintLeaves(a, t, [61, 97, 61], 0.15));
  const tBirchDoorL = newTile((a, t) => paintDoor(a, t, false, [196, 178, 123]));
  const tBirchDoorU = newTile((a, t) => paintDoor(a, t, true, [196, 178, 123]));
  const tSpruceDoorL = newTile((a, t) => paintDoor(a, t, false, [115, 85, 49]));
  const tSpruceDoorU = newTile((a, t) => paintDoor(a, t, true, [115, 85, 49]));
  WOOD.birch = {
    planks: B.BIRCH_PLANKS, log: B.BIRCH_LOG, fence: B.FENCE0 + 1,
    leaves: cube('Hojas de abedul', tBirchLeaves, { opaque: false, cullSelf: false, sound: 'grass' }),
    stairs: defineStairs(B.BIRCH_PLANKS, 'Escaleras de abedul'),
    slab: defineSlab(B.BIRCH_PLANKS, 'Losa de abedul'),
    door: defineDoor('Puerta de abedul', tBirchDoorL, tBirchDoorU),
  };
  WOOD.spruce = {
    planks: B.SPRUCE_PLANKS, log: B.SPRUCE_LOG, fence: B.FENCE0 + 2, slab: B.SLAB0 + 14,
    leaves: cube('Hojas de abeto', tSpruceLeaves, { opaque: false, cullSelf: false, sound: 'grass' }),
    stairs: defineStairs(B.SPRUCE_PLANKS, 'Escaleras de abeto'),
    door: defineDoor('Puerta de abeto', tSpruceDoorL, tSpruceDoorU),
  };
}
const NEW_WOODS = [
  { key: 'darkOak', name: 'roble oscuro', planks: [72, 46, 22], bark: [58, 44, 26], ring: [100, 70, 40], leaves: [50, 105, 30] },
  { key: 'jungle', name: 'jungla', planks: [160, 115, 80], bark: [88, 70, 28], ring: [170, 125, 85], leaves: [45, 140, 30] },
  { key: 'acacia', name: 'acacia', planks: [170, 92, 50], bark: [104, 98, 88], ring: [180, 100, 55], leaves: [100, 140, 40] },
  { key: 'cherry', name: 'cerezo', planks: [228, 180, 172], bark: [56, 34, 46], ring: [220, 160, 155], leaves: [240, 168, 200] },
  { key: 'mangrove', name: 'mangle', planks: [118, 54, 48], bark: [84, 66, 50], ring: [130, 62, 54], leaves: [78, 128, 40] },
];
for (const w of NEW_WOODS) {
  const tPlanks = newTile((a, t) => a.planks(t, w.planks));
  const tLog = newTile((a, t) => a.logSideColor(t, w.bark, false));
  const tTop = newTile((a, t) => a.logTopColor(t, w.ring, w.bark));
  const tLeaves = newTile((a, t) => paintLeaves(a, t, w.leaves));
  const tDoorL = newTile((a, t) => paintDoor(a, t, false, w.planks));
  const tDoorU = newTile((a, t) => paintDoor(a, t, true, w.planks));
  const planks = cube('Tablones de ' + w.name, tPlanks, { sound: 'wood' });
  WOOD[w.key] = {
    planks,
    log: cube('Tronco de ' + w.name, { top: tTop, bottom: tTop, side: tLog }, { sound: 'wood' }),
    leaves: cube('Hojas de ' + w.name, tLeaves, { opaque: false, cullSelf: false, sound: 'grass' }),
    stairs: defineStairs(planks, 'Escaleras de ' + w.name),
    slab: defineSlab(planks, 'Losa de ' + w.name),
  };
  WOOD[w.key].fence = newIds(1);
  defConnected(WOOD[w.key].fence, 'Valla de ' + w.name, tPlanks, 'fence', 'fence');
  WOOD[w.key].door = defineDoor('Puerta de ' + w.name, tDoorL, tDoorU);
}

// =====================================================================
//  Piedras modernas
// =====================================================================

const STONE2 = {};
{
  const deep = [74, 74, 80], tuff = [108, 109, 102], black = [42, 36, 44];
  const tDeep = newTile((a, t) => { a.fill(t, deep, 0.18); for (let y = 0; y < 16; y += 4) for (let x = 0; x < 16; x++) if (pixNoise(x, y, 9) < 0.5) a.px(t, x, y, a.sh(deep, 0.8)); });
  const tDeepPol = newTile((a, t) => paintPolished(a, t, [68, 68, 72]));
  const tDeepBrick = newTile((a, t) => paintBricks(a, t, [80, 80, 86], [40, 40, 44]));
  const tTuff = newTile((a, t) => a.speckled(t, tuff, [[90, 92, 85], [130, 130, 120], [120, 110, 95]]));
  const tTuffPol = newTile((a, t) => paintPolished(a, t, [112, 114, 106]));
  const tTuffBrick = newTile((a, t) => paintBricks(a, t, [104, 106, 98], [70, 72, 66], 2));
  const tCalcite = newTile((a, t) => a.speckled(t, [222, 222, 218], [[200, 200, 196], [240, 240, 238]]));
  const tBasaltSide = newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(x % 4 === 0 ? [62, 62, 66] : [80, 80, 86], 0.1)); });
  const tBasaltTop = newTile((a, t) => { a.fill(t, [76, 76, 82], 0.12); for (let i = 0; i < 16; i++) { a.px(t, i, 0, [55, 55, 60]); a.px(t, 0, i, [55, 55, 60]); a.px(t, i, 8, [60, 60, 64]); a.px(t, 8, i, [60, 60, 64]); } });
  const tBasaltPol = newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(x === 0 || x === 15 ? [66, 66, 70] : [92, 92, 98], 0.05)); });
  const tBlack = newTile((a, t) => a.speckled(t, black, [[30, 26, 32], [60, 52, 62], [24, 20, 26]]));
  const tBlackPol = newTile((a, t) => paintPolished(a, t, [52, 46, 56]));
  const tBlackBrick = newTile((a, t) => paintBricks(a, t, [50, 44, 54], [24, 20, 26]));
  const tGranPol = newTile((a, t) => paintPolished(a, t, [160, 110, 92]));
  const tDioPol = newTile((a, t) => paintPolished(a, t, [200, 200, 202]));
  const tAndPol = newTile((a, t) => paintPolished(a, t, [134, 136, 136]));
  STONE2.deepslate = cube('Pizarra profunda', tDeep);
  STONE2.deepslatePolished = cube('Pizarra profunda pulida', tDeepPol);
  STONE2.deepslateBricks = cube('Ladrillos de pizarra profunda', tDeepBrick);
  STONE2.tuff = cube('Toba', tTuff);
  STONE2.tuffPolished = cube('Toba pulida', tTuffPol);
  STONE2.tuffBricks = cube('Ladrillos de toba', tTuffBrick);
  STONE2.calcite = cube('Calcita', tCalcite);
  STONE2.basalt = cube('Basalto', { top: tBasaltTop, bottom: tBasaltTop, side: tBasaltSide });
  STONE2.basaltPolished = cube('Basalto pulido', { top: tBasaltTop, bottom: tBasaltTop, side: tBasaltPol });
  STONE2.blackstone = cube('Piedra negra', tBlack);
  STONE2.blackstonePolished = cube('Piedra negra pulida', tBlackPol);
  STONE2.blackstoneBricks = cube('Ladrillos de piedra negra', tBlackBrick);
  STONE2.granitePolished = cube('Granito pulido', tGranPol);
  STONE2.dioritePolished = cube('Diorita pulida', tDioPol);
  STONE2.andesitePolished = cube('Andesita pulida', tAndPol);
  STONE2.stairs = [
    defineStairs(STONE2.deepslateBricks, 'Escaleras de ladrillo de pizarra'),
    defineStairs(STONE2.tuffBricks, 'Escaleras de ladrillo de toba'),
    defineStairs(STONE2.blackstoneBricks, 'Escaleras de ladrillo de piedra negra'),
  ];
  STONE2.slabs = [
    defineSlab(STONE2.deepslateBricks, 'Losa de ladrillo de pizarra'),
    defineSlab(STONE2.tuffBricks, 'Losa de ladrillo de toba'),
    defineSlab(STONE2.blackstoneBricks, 'Losa de ladrillo de piedra negra'),
  ];
}

// ---------- Barro, cobre, musgo ----------
const MISC = {};
{
  const tMud = newTile((a, t) => a.fill(t, [60, 57, 60], 0.15));
  const tMudBricks = newTile((a, t) => paintBricks(a, t, [137, 103, 79], [110, 82, 62]));
  MISC.mud = cube('Barro', tMud, { sound: 'grass' });
  MISC.mudBricks = cube('Ladrillos de barro', tMudBricks, { sound: 'stone' });
  MISC.mudStairs = defineStairs(MISC.mudBricks, 'Escaleras de ladrillo de barro');
  MISC.mudSlab = defineSlab(MISC.mudBricks, 'Losa de ladrillo de barro');
  // Cobre: se va oxidando solo con el tiempo (normal -> expuesto -> desgastado -> oxidado).
  const copperC = [[192, 107, 79], [161, 125, 103], [108, 153, 110], [82, 162, 132]];
  const copperN = ['Bloque de cobre', 'Cobre expuesto', 'Cobre desgastado', 'Cobre oxidado'];
  MISC.copper = newIds(4);
  copperC.forEach((c, i) => {
    const tile = newTile((a, t) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        let f = 1;
        if (x === 0 || y === 0) f = 1.15; else if (x === 15 || y === 15) f = 0.75;
        a.px(t, x, y, a.vary(a.sh(c, f), 0.08));
      }
    });
    defBlock(MISC.copper + i, copperN[i], tile, { sound: 'metal', copperStage: i });
  });
  const tMoss = newTile((a, t) => { a.fill(t, [89, 109, 45], 0.2); a.specks(t, 30, [[110, 130, 55], [70, 90, 35]]); });
  MISC.moss = cube('Bloque de musgo', tMoss, { sound: 'grass' });
  MISC.mossCarpet = newIds(1);
  defBlock(MISC.mossCarpet, 'Alfombra de musgo', tMoss, {
    shape: 'boxes', boxes: [box([0, 0, 0, 16, 1, 16])], opaque: false, blocksLight: false, cullSelf: false, sound: 'grass',
    canStay: (get, x, y, z) => { const b = get(x, y - 1, z); return b !== B.AIR && !BLOCKS[b].liquid; },
  });
}

// ---------- Cristal tintado, paneles tintados y terracota de colores ----------
const COLORED = { glass: newIds(16), pane: newIds(16), terracotta: newIds(16) };
for (let i = 0; i < 16; i++) {
  const c = CONCRETE_COLORS[i];
  const tGlass = newTile((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const edge = x === 0 || y === 0 || x === 15 || y === 15;
      a.px(t, x, y, a.sh(c, edge ? 0.8 : 1.05), edge ? 230 : 150);
    }
    for (let k = 0; k < 4; k++) a.px(t, 3 + k, 7 - k, a.mix(c, [255, 255, 255], 0.6), 200);
  });
  const tTerra = newTile((a, t) => a.fill(t, a.mix([152, 94, 67], c, 0.55), 0.06));
  defBlock(COLORED.glass + i, 'Cristal ' + CONCRETE_NAMES[i], tGlass, { opaque: false, blocksLight: false, transparent: true, sound: 'glass' });
  defConnected(COLORED.pane + i, 'Panel de cristal ' + CONCRETE_NAMES[i], tGlass, 'pane', 'pane');
  BLOCKS[COLORED.pane + i].transparent = true;
  BLOCKS[COLORED.pane + i].sound = 'glass';
  defBlock(COLORED.terracotta + i, 'Terracota ' + CONCRETE_NAMES[i], tTerra);
}

// =====================================================================
//  Plantas y naturaleza
// =====================================================================

const PLANTS = {};
const GRASS2 = {};
{
  const flower = (head, center, stemC = [50, 125, 30]) => (a, t) => {
    a.blank(t); a.stem(t, 7);
    a.blob(t, 7, 5, 2, head, 0.15);
    if (center) a.px(t, 7, 5, center);
  };
  const flowers = [
    ['blueOrchid', 'Orquídea azul', [60, 150, 230], [30, 90, 180]],
    ['allium', 'Allium', [185, 110, 230], [140, 70, 190]],
    ['tulipRed', 'Tulipán rojo', [220, 40, 40], null],
    ['tulipOrange', 'Tulipán naranja', [240, 130, 40], null],
    ['tulipWhite', 'Tulipán blanco', [235, 235, 235], null],
    ['tulipPink', 'Tulipán rosa', [240, 160, 190], null],
    ['daisy', 'Margarita', [240, 240, 240], [240, 200, 40]],
    ['cornflower', 'Aciano', [70, 90, 220], [40, 50, 160]],
    ['lily', 'Lirio de los valles', [250, 250, 245], [210, 230, 200]],
  ];
  for (const [key, name, head, center] of flowers) PLANTS[key] = cube(name, newTile(flower(head, center)), PLANT);
  PLANTS.tallGrass = cube('Hierba alta', newTile((a, t) => {
    a.blank(t);
    for (let i = 0; i < 9; i++) { const x = 1 + i * 1.6 | 0, h = 6 + (pixNoise(i, 1, 11) * 9 | 0); for (let y = 15; y > 15 - h; y--) a.px(t, x + ((15 - y) > 6 && i % 2 ? 1 : 0), y, a.sh([95, 159, 53], 0.7 + pixNoise(x, y, 12) * 0.4)); }
  }), PLANT);
  PLANTS.fern = cube('Helecho', newTile((a, t) => {
    a.blank(t);
    for (let y = 2; y < 16; y++) { const w = Math.floor((y - 2) / 2); for (let dx = -w; dx <= w; dx++) if ((dx + y) % 2 === 0 || dx === 0) a.px(t, 7 + dx, y, a.sh([70, 140, 50], 0.75 + pixNoise(dx, y, 13) * 0.35)); }
  }), PLANT);
  PLANTS.deadBush = cube('Arbusto seco', newTile((a, t) => {
    a.blank(t);
    const c = [120, 80, 40];
    for (let y = 8; y < 16; y++) a.px(t, 7, y, c);
    for (const [x0, y0, dx] of [[7, 10, -1], [7, 9, 1], [7, 12, 1], [7, 11, -1]]) for (let k = 1; k < 5; k++) a.px(t, x0 + dx * k, y0 - k, c);
  }), Object.assign({}, PLANT, { canStay: (get, x, y, z) => { const b = get(x, y - 1, z); return b === B.SAND || b === B.DIRT || b === B.TERRACOTTA; } }));
  for (const k of ['tallGrass', 'fern']) BLOCKS[PLANTS[k]].canStay = (get, x, y, z) => { const b = get(x, y - 1, z); return b === B.GRASS || b === B.DIRT || BLOCKS[b].grassLike; };

  // Cactus: crece hasta 3 de alto sobre arena.
  const tCactusSide = newTile((a, t) => { a.blank(t); for (let y = 0; y < 16; y++) for (let x = 1; x < 15; x++) { let c = a.vary([85, 140, 50], 0.1); if (x % 4 === 1) c = a.sh(c, 0.75); if ((x + y * 3) % 7 === 0) c = [220, 220, 180]; a.px(t, x, y, c); } });
  const tCactusTop = newTile((a, t) => { a.blank(t); for (let y = 1; y < 15; y++) for (let x = 1; x < 15; x++) a.px(t, x, y, a.vary(x === 1 || y === 1 || x === 14 || y === 14 ? [70, 120, 40] : [110, 165, 70], 0.08)); });
  PLANTS.cactus = newIds(1);
  defBlock(PLANTS.cactus, 'Cactus', { top: tCactusTop, bottom: tCactusTop, side: tCactusSide }, {
    shape: 'boxes', boxes: [box([1, 0, 1, 15, 16, 15])], opaque: false, cullSelf: false, sound: 'cloth', grows: 'cactus',
    canStay: (get, x, y, z) => { const b = get(x, y - 1, z); return b === B.SAND || b === PLANTS.cactus; },
  });
  // Caña de azúcar: necesita agua al lado de su base; crece hasta 3.
  PLANTS.sugarCane = cube('Caña de azúcar', newTile((a, t) => {
    a.blank(t);
    for (const x of [3, 7, 11]) for (let y = 0; y < 16; y++) a.px(t, x + (y % 6 === 5 ? 1 : 0), y, a.vary(y % 6 === 0 ? [150, 190, 100] : [120, 175, 80], 0.08));
  }), Object.assign({}, PLANT, {
    grows: 'cane',
    canStay: (get, x, y, z) => {
      const b = get(x, y - 1, z);
      if (b === PLANTS.sugarCane) return true;
      if (b !== B.GRASS && b !== B.DIRT && b !== B.SAND && !BLOCKS[b].grassLike) return false;
      return DIR_XZ.some(([dx, dz]) => BLOCKS[get(x + dx, y - 1, z + dz)].liquidKind === 'water');
    },
  }));
  // Calabaza, linterna de calabaza (con cara orientada) y sandía.
  const tPumpTop = newTile((a, t) => { a.fill(t, [200, 120, 30], 0.1); a.blob(t, 7, 7, 1, [90, 120, 40], 0.1); });
  const tPumpSide = newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(x % 4 === 0 ? [175, 100, 20] : [215, 128, 32], 0.08)); });
  const tJack = newTile((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(x % 4 === 0 ? [175, 100, 20] : [215, 128, 32], 0.08));
    const glow = [255, 220, 90];
    for (const [x, y] of [[4, 5], [5, 5], [10, 5], [11, 5], [4, 6], [11, 6]]) a.px(t, x, y, glow);
    for (let x = 3; x <= 12; x++) a.px(t, x, 10, glow);
    for (let x = 4; x <= 11; x++) if (x % 3 !== 0) a.px(t, x, 11, glow);
  });
  PLANTS.pumpkin = cube('Calabaza', { top: tPumpTop, bottom: tPumpTop, side: tPumpSide }, { sound: 'wood' });
  PLANTS.jack = newIds(4);
  for (let d = 0; d < 4; d++) {
    defBlock(PLANTS.jack + d, 'Linterna de calabaza', { top: tPumpTop, bottom: tPumpTop, side: tPumpSide }, {
      light: 15, item: PLANTS.jack, sound: 'wood',
      place: (c) => PLANTS.jack + (dirFromLook(c.look.x, c.look.z) + 2) % 4, // la cara mira al jugador
      rotate: (id) => PLANTS.jack + ((id - PLANTS.jack + 1) % 4),
    });
    BLOCKS[PLANTS.jack + d].tex[DIR_FACE[d]] = tJack;
  }
  BLOCKS[PLANTS.jack].tex[4] = tJack; // el icono la muestra de frente
  const tMelonSide = newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary((x + (y >> 2)) % 5 < 2 ? [80, 140, 30] : [120, 175, 45], 0.08)); });
  const tMelonTop = newTile((a, t) => { a.fill(t, [110, 160, 40], 0.12); a.blob(t, 7, 7, 1, [90, 110, 40], 0.1); });
  PLANTS.melon = cube('Sandía', { top: tMelonTop, bottom: tMelonTop, side: tMelonSide }, { sound: 'wood' });
  PLANTS.lilyPad = newIds(1);
  defBlock(PLANTS.lilyPad, 'Nenúfar', newTile((a, t) => {
    a.blank(t);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const dx = x - 7.5, dy = y - 7.5, r = Math.sqrt(dx * dx + dy * dy);
      if (r < 7.2 && !(dx > 0 && Math.abs(dy) < 1.2)) a.px(t, x, y, a.sh([40, 110, 40], 0.8 + pixNoise(x, y, 14) * 0.35));
    }
  }), {
    shape: 'boxes', boxes: [box([0, 0, 0, 16, 1, 16])], opaque: false, blocksLight: false, cullSelf: false, solid: true, sound: 'grass',
    canStay: (get, x, y, z) => BLOCKS[get(x, y - 1, z)].liquidKind === 'water',
  });

  // Hierbas de bioma, podzol y capa de nieve.
  const tDryTop = newTile((a, t) => { a.fill(t, [170, 165, 80], 0.2); a.specks(t, 25, [[150, 145, 65], [190, 180, 95]]); });
  const tDrySide = newTile((a, t) => { a.copyTile(t, T.DIRT); for (let x = 0; x < 16; x++) { const d = 3 + (pixNoise(x, 0, 15) < 0.5 ? 1 : 0); for (let y = 0; y < d; y++) a.px(t, x, y, a.vary([170, 165, 80], 0.2)); } });
  const tSwampTop = newTile((a, t) => { a.fill(t, [76, 110, 50], 0.22); a.specks(t, 25, [[60, 90, 40], [90, 120, 55]]); });
  const tSwampSide = newTile((a, t) => { a.copyTile(t, T.DIRT); for (let x = 0; x < 16; x++) { const d = 3 + (pixNoise(x, 0, 16) < 0.5 ? 1 : 0); for (let y = 0; y < d; y++) a.px(t, x, y, a.vary([76, 110, 50], 0.2)); } });
  const tSnowSide = newTile((a, t) => { a.copyTile(t, T.DIRT); for (let x = 0; x < 16; x++) { const d = 3 + (pixNoise(x, 0, 17) < 0.5 ? 1 : 0); for (let y = 0; y < d; y++) a.px(t, x, y, a.vary([240, 250, 252], 0.04)); } });
  const tPodzolTop = newTile((a, t) => { a.fill(t, [92, 63, 24], 0.25); a.specks(t, 40, [[70, 45, 15], [120, 85, 35]]); });
  const tPodzolSide = newTile((a, t) => { a.copyTile(t, T.DIRT); for (let x = 0; x < 16; x++) { const d = 2 + (pixNoise(x, 0, 18) < 0.5 ? 1 : 0); for (let y = 0; y < d; y++) a.px(t, x, y, a.vary([92, 63, 24], 0.2)); } });
  const grassOpts = { grassLike: true, sound: 'grass' };
  GRASS2.dry = cube('Hierba seca', { top: tDryTop, bottom: T.DIRT, side: tDrySide }, grassOpts);
  GRASS2.swamp = cube('Hierba de pantano', { top: tSwampTop, bottom: T.DIRT, side: tSwampSide }, grassOpts);
  GRASS2.snowy = cube('Hierba nevada', { top: T.SNOW, bottom: T.DIRT, side: tSnowSide }, grassOpts);
  GRASS2.podzol = cube('Podzol', { top: tPodzolTop, bottom: T.DIRT, side: tPodzolSide }, grassOpts);
  GRASS2.snowLayer = newIds(1);
  defBlock(GRASS2.snowLayer, 'Capa de nieve', T.SNOW, {
    shape: 'boxes', boxes: [box([0, 0, 0, 16, 2, 16])], opaque: false, blocksLight: false, cullSelf: false, solid: true, sound: 'snow',
    canStay: (get, x, y, z) => BLOCKS[get(x, y - 1, z)].opaque,
  });
  for (const id of [B.SAPLING, B.DANDELION, B.ROSE]) {
    BLOCKS[id].canStay = (get, x, y, z) => { const b = get(x, y - 1, z); return b === B.GRASS || b === B.DIRT || !!BLOCKS[b].grassLike; };
  }
  for (const k of Object.keys(PLANTS)) {
    const d = BLOCKS[PLANTS[k]];
    if (d.plant && !d.canStay) d.canStay = (get, x, y, z) => { const b = get(x, y - 1, z); return b === B.GRASS || b === B.DIRT || !!BLOCKS[b].grassLike; };
  }
}

// =====================================================================
//  Adornos: cuadros, carteles, camas, cofres, macetas, velas, botones, palancas y lámparas
// =====================================================================

const DECOR2 = {};
{
  // Cuadros: 4 dibujos x 4 paredes. Clic derecho cambia el dibujo.
  const art = [
    (a, t) => { // paisaje
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, y < 8 ? a.mix([120, 170, 230], [200, 220, 240], y / 8) : y < 11 ? [80, 150, 60] : [60, 120, 45]);
      a.blob(t, 11, 4, 1, [255, 230, 120], 0.05);
      for (let x = 0; x < 16; x++) { const h = 8 - Math.round(Math.sin(x * 0.5) * 2); for (let y = h; y < 9; y++) a.px(t, x, y, [70, 130, 70]); }
    },
    (a, t) => { // mar con barco
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, y < 9 ? [150, 200, 240] : a.vary([40, 90, 170], 0.15));
      for (let x = 5; x <= 10; x++) a.px(t, x, 9, [110, 70, 40]);
      for (let x = 6; x <= 9; x++) a.px(t, x, 10, [110, 70, 40]);
      for (let y = 3; y <= 8; y++) a.px(t, 8, y, [90, 60, 30]);
      for (let y = 4; y <= 7; y++) for (let x = 5; x < 8; x++) if (x >= 8 - (y - 3)) a.px(t, x, y, [240, 240, 230]);
    },
    (a, t) => { // flores
      a.fill(t, [40, 70, 35], 0.2);
      for (let i = 0; i < 9; i++) { const x = 2 + (pixNoise(i, 2, 19) * 12 | 0), y = 2 + (pixNoise(i, 3, 19) * 12 | 0); a.blob(t, x, y, 1, [[230, 60, 60], [240, 220, 60], [200, 120, 230]][i % 3], 0.1); }
    },
    (a, t) => { // abstracto
      const cols = [[220, 50, 40], [40, 80, 200], [240, 210, 40], [240, 240, 235]];
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const c = x === 6 || y === 9 || x === 12 ? [20, 20, 20] : cols[(x < 6 ? 0 : x < 12 ? 1 : 2) + (y > 9 ? 1 : 0) & 3];
        a.px(t, x, y, c);
      }
    },
  ];
  const artTiles = art.map((p) => newTile((a, t) => {
    p(a, t);
    for (let i = 0; i < 16; i++) { for (const [x, y] of [[i, 0], [i, 15], [0, i], [15, i]]) a.px(t, x, y, [110, 75, 40]); }
  }));
  DECOR2.painting = newIds(16);
  for (let art2 = 0; art2 < 4; art2++) for (let d = 0; d < 4; d++) {
    defBlock(DECOR2.painting + art2 * 4 + d, 'Cuadro', artTiles[art2], {
      shape: 'boxes', boxes: [{ b: edgeBox(d, 1 / 16), skip: -1 }], solid: false, opaque: false, blocksLight: false, cullSelf: false,
      item: DECOR2.painting, interact: 'painting', flatIcon: true, sound: 'wood',
      place: (c) => (c.n[1] === 0 ? DECOR2.painting + ((Math.random() * 4) | 0) * 4 + dirIndex(-c.n[0], -c.n[2]) : null),
      canStay: (get, x, y, z, id) => { const [dx, dz] = DIR_XZ[(id - DECOR2.painting) & 3]; return opaqueAt(get, x + dx, y, z + dz); },
      rotate: (id) => { const s = id - DECOR2.painting; return DECOR2.painting + (s & 12) + ((s & 3) + 1) % 4; },
    });
  }

  // Carteles: estado = lado hacia el que mira el texto (0-3) + 4 si va en la pared.
  DECOR2.sign = newIds(8);
  for (let s = 0; s < 8; s++) {
    const front = s & 3, wall = s >= 4;
    let boxes;
    if (wall) boxes = [{ b: edgeBox((front + 2) % 4, 2 / 16, 4 / 16, 12 / 16), skip: -1 }];
    else boxes = [box(front % 2 === 0 ? [1, 7, 7, 15, 15, 9] : [7, 7, 1, 9, 15, 15]), box([7, 0, 7, 9, 7, 9])];
    defBlock(DECOR2.sign + s, 'Cartel', T.PLANKS, {
      shape: 'boxes', boxes, solid: false, opaque: false, blocksLight: false, cullSelf: false,
      item: DECOR2.sign, interact: 'sign', sign: { front, wall }, sound: 'wood',
      place: (c) => {
        if (c.n[1] === 1) return DECOR2.sign + (dirFromLook(c.look.x, c.look.z) + 2) % 4;
        if (c.n[1] === 0) return DECOR2.sign + 4 + dirIndex(c.n[0], c.n[2]);
        return null;
      },
      canStay: (get, x, y, z, id) => {
        const st = id - DECOR2.sign;
        if (st < 4) return solidBelow(get, x, y, z);
        const [dx, dz] = DIR_XZ[((st & 3) + 2) % 4];
        return opaqueAt(get, x + dx, y, z + dz);
      },
      rotate: (id) => { const st = id - DECOR2.sign; return DECOR2.sign + (st & 4) + ((st & 3) + 1) % 4; },
    });
  }

  // Cama: dos bloques (pies y cabecera). Estado = dirección pies->cabecera + 4 si es la cabecera.
  const tBedTopFoot = newTile((a, t) => { a.fill(t, [180, 40, 40], 0.08); for (let x = 0; x < 16; x++) { a.px(t, x, 0, [120, 25, 25]); a.px(t, x, 15, [120, 25, 25]); } });
  const tBedTopHead = newTile((a, t) => { a.fill(t, [180, 40, 40], 0.08); for (let y = 0; y < 7; y++) for (let x = 2; x < 14; x++) a.px(t, x, y, a.vary([235, 235, 230], 0.04)); });
  const tBedSide = newTile((a, t) => { a.blank(t); for (let y = 7; y < 12; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(y === 7 ? [210, 60, 60] : [180, 40, 40], 0.08)); for (let y = 12; y < 16; y++) { a.px(t, 0, y, [140, 100, 60]); a.px(t, 1, y, [140, 100, 60]); a.px(t, 14, y, [140, 100, 60]); a.px(t, 15, y, [140, 100, 60]); } for (let x = 0; x < 16; x++) a.px(t, x, 12, [140, 100, 60]); });
  DECOR2.bed = newIds(8);
  for (let s = 0; s < 8; s++) {
    const head = s >= 4;
    defBlock(DECOR2.bed + s, 'Cama', { top: head ? tBedTopHead : tBedTopFoot, bottom: T.PLANKS, side: tBedSide }, {
      shape: 'boxes', boxes: [box([0, 0, 0, 16, 9, 16])], opaque: false, blocksLight: false, cullSelf: false,
      item: DECOR2.bed, interact: 'bed', bed: { facing: s & 3, head }, sound: 'cloth',
      canStay: (get, x, y, z, id) => {
        const st = id - DECOR2.bed, d = DIR_XZ[st & 3], k = st >= 4 ? -1 : 1;
        return get(x + d[0] * k, y, z + d[1] * k) === (st >= 4 ? id - 4 : id + 4);
      },
      rotate: (id) => { const st = id - DECOR2.bed; return DECOR2.bed + (st & 4) + ((st & 3) + 1) % 4; },
    });
  }

  // Cofre decorativo (el cierre mira al jugador).
  const tChestSide = newTile((a, t) => { a.planks(t, [150, 105, 50]); for (let x = 0; x < 16; x++) a.px(t, x, 5, [80, 55, 25]); });
  const tChestFront = newTile((a, t) => { a.planks(t, [150, 105, 50]); for (let x = 0; x < 16; x++) a.px(t, x, 5, [80, 55, 25]); for (let y = 4; y < 8; y++) for (let x = 7; x < 9; x++) a.px(t, x, y, [200, 200, 205]); });
  const tChestTop = newTile((a, t) => { a.planks(t, [150, 105, 50]); });
  DECOR2.chest = newIds(4);
  for (let d = 0; d < 4; d++) {
    defBlock(DECOR2.chest + d, 'Cofre', { top: tChestTop, bottom: tChestTop, side: tChestSide }, {
      shape: 'boxes', boxes: [box([1, 0, 1, 15, 14, 15])], opaque: false, cullSelf: false, item: DECOR2.chest, sound: 'wood',
      place: (c) => DECOR2.chest + (dirFromLook(c.look.x, c.look.z) + 2) % 4,
      rotate: (id) => DECOR2.chest + ((id - DECOR2.chest + 1) % 4),
    });
    BLOCKS[DECOR2.chest + d].tex[DIR_FACE[d]] = tChestFront;
  }
  BLOCKS[DECOR2.chest].tex[4] = tChestFront;

  // Macetas: vacía + 7 plantas. Clic derecho con una planta en la mano la planta; sin ella, la quita.
  // Casillas enteras (sin huecos transparentes): la caja de 6 x 6 x 6 toma de cada una el trozo que le toca.
  // Lados: barro con el borde oscuro arriba (fila 10). Arriba: borde de barro y tierra dentro (filas y columnas 5-10).
  const tPotSide = newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, y === 10 ? [120, 60, 40] : a.vary([150, 80, 50], 0.1)); });
  const tPotTop = newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, x > 5 && x < 10 && y > 5 && y < 10 ? a.vary([75, 50, 32], 0.15) : a.vary([135, 70, 45], 0.08)); });
  const tPotBottom = newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary([125, 65, 42], 0.08)); });
  const tPot = { side: tPotSide, top: tPotTop, bottom: tPotBottom };
  DECOR2.potPlants = [B.ROSE, B.DANDELION, PLANTS.blueOrchid, PLANTS.tulipRed, PLANTS.fern, B.SAPLING, PLANTS.cactus];
  DECOR2.pot = newIds(1 + DECOR2.potPlants.length);
  for (let i = 0; i <= DECOR2.potPlants.length; i++) {
    const plant = i ? DECOR2.potPlants[i - 1] : 0;
    defBlock(DECOR2.pot + i, i ? 'Maceta con ' + BLOCKS[plant].name.toLowerCase() : 'Maceta', tPot, {
      shape: 'boxes', boxes: [box([5, 0, 5, 11, 6, 11])], opaque: false, blocksLight: false, cullSelf: false, solid: true,
      item: DECOR2.pot, interact: 'pot', pot: { plant }, sound: 'stone',
      innerCross: plant ? { tile: BLOCKS[plant].tex[plant === PLANTS.cactus ? 4 : 0], y0: 0.3, h: 0.65, w: 0.6, still: true } : null,
      canStay: (get, x, y, z) => solidBelow(get, x, y, z),
    });
  }

  // Velas de 16 colores.
  DECOR2.candle = newIds(16);
  for (let i = 0; i < 16; i++) {
    defBlock(DECOR2.candle + i, 'Vela ' + CONCRETE_NAMES[i], T.CONCRETE0 + i, {
      shape: 'boxes', boxes: [box([7, 0, 7, 9, 6, 9])], solid: false, opaque: false, blocksLight: false, cullSelf: false,
      light: 12, emitter: 'candle', sound: 'cloth', canStay: (get, x, y, z) => solidBelow(get, x, y, z),
    });
  }

  // Botones (piedra y madera) y palanca: van en la pared; encienden las lámparas de al lado.
  // Estado del botón = pared (0-3) + 4 si está pulsado.
  const switchBox = (d, b16) => {
    // b16 está pensado para la pared norte (z = 0); se gira para las demás.
    const [x0, y0, z0, x1, y1, z1] = b16;
    const rot = [[x0, y0, z0, x1, y1, z1], [16 - z1, y0, x0, 16 - z0, y1, x1], [16 - x1, y0, 16 - z1, 16 - x0, y1, 16 - z0], [z0, y0, 16 - x1, z1, y1, 16 - x0]][d];
    return box(rot);
  };
  const defineButton = (name, tile) => {
    const base = newIds(8);
    for (let s = 0; s < 8; s++) {
      const d = s & 3, pressed = s >= 4;
      defBlock(base + s, name, tile, {
        shape: 'boxes', boxes: [switchBox(d, [5, 6, 0, 11, 10, pressed ? 1 : 2])], solid: false, opaque: false, blocksLight: false, cullSelf: false,
        item: base, interact: 'button', power: { wall: d, on: pressed, base, kind: 'button' },
        place: (c) => (c.n[1] === 0 ? base + dirIndex(-c.n[0], -c.n[2]) : null),
        canStay: (get, x, y, z, id) => { const [dx, dz] = DIR_XZ[(id - base) & 3]; return opaqueAt(get, x + dx, y, z + dz); },
        rotate: (id) => base + ((id - base) & 4) + (((id - base) & 3) + 1) % 4,
      });
    }
    return base;
  };
  DECOR2.buttonStone = defineButton('Botón de piedra', T.STONE);
  DECOR2.buttonWood = defineButton('Botón de madera', T.PLANKS);
  const tLever = newTile((a, t) => { a.blank(t); for (let y = 2; y < 16; y++) for (let x = 7; x < 9; x++) a.px(t, x, y, a.vary([120, 90, 50], 0.1)); for (let y = 0; y < 3; y++) for (let x = 6; x < 10; x++) a.px(t, x, y, [200, 40, 30]); });
  DECOR2.lever = newIds(8);
  for (let s = 0; s < 8; s++) {
    const d = s & 3, on = s >= 4;
    defBlock(DECOR2.lever + s, 'Palanca', T.COBBLE, {
      shape: 'boxes', boxes: [switchBox(d, [5, 4, 0, 11, 12, 3]), switchBox(d, on ? [7, 9, 3, 9, 15, 5] : [7, 1, 3, 9, 7, 5])],
      solid: false, opaque: false, blocksLight: false, cullSelf: false, flatIcon: true,
      item: DECOR2.lever, interact: 'lever', power: { wall: d, on, base: DECOR2.lever, kind: 'lever' },
      place: (c) => (c.n[1] === 0 ? DECOR2.lever + dirIndex(-c.n[0], -c.n[2]) : null),
      canStay: (get, x, y, z, id) => { const [dx, dz] = DIR_XZ[(id - DECOR2.lever) & 3]; return opaqueAt(get, x + dx, y, z + dz); },
      rotate: (id) => DECOR2.lever + ((id - DECOR2.lever) & 4) + (((id - DECOR2.lever) & 3) + 1) % 4,
    });
    BLOCKS[DECOR2.lever + s].tex[4] = tLever; // icono
  }
  const tLampOff = newTile((a, t) => { a.fill(t, [110, 70, 40], 0.1); for (let y = 3; y < 13; y++) for (let x = 3; x < 13; x++) a.px(t, x, y, a.vary([150, 110, 70], 0.1)); });
  const tLampOn = newTile((a, t) => { a.fill(t, [150, 100, 50], 0.1); for (let y = 3; y < 13; y++) for (let x = 3; x < 13; x++) a.px(t, x, y, a.vary([255, 215, 140], 0.08)); });
  DECOR2.lamp = newIds(2);
  defBlock(DECOR2.lamp, 'Lámpara', tLampOff, { item: DECOR2.lamp, lamp: true, sound: 'glass' });
  defBlock(DECOR2.lamp + 1, 'Lámpara', tLampOn, { item: DECOR2.lamp, lamp: true, light: 15, sound: 'glass' });
}

// Bloques decorativos cuyo icono se dibuja plano.
for (const id of [DECOR2.sign, DECOR2.bed]) BLOCKS[id].flatIcon = false;

// ---------- Menú de bloques: añadir lo nuevo a cada pestaña ----------
{
  const tab = (name) => INVENTORY_TABS.find((t) => t.name === name).items;
  const woods = ['darkOak', 'jungle', 'acacia', 'cherry', 'mangrove'];
  tab('Construcción').push(
    ...woods.map((k) => WOOD[k].planks), ...woods.map((k) => WOOD[k].log),
    STONE2.deepslate, STONE2.deepslatePolished, STONE2.deepslateBricks, STONE2.tuff, STONE2.tuffPolished, STONE2.tuffBricks,
    STONE2.calcite, STONE2.basalt, STONE2.basaltPolished, STONE2.blackstone, STONE2.blackstonePolished, STONE2.blackstoneBricks,
    STONE2.granitePolished, STONE2.dioritePolished, STONE2.andesitePolished, MISC.mudBricks,
    MISC.copper, MISC.copper + 1, MISC.copper + 2, MISC.copper + 3);
  tab('Con forma').push(
    WOOD.birch.stairs, WOOD.spruce.stairs, ...woods.map((k) => WOOD[k].stairs), ...STONE2.stairs, MISC.mudStairs,
    WOOD.birch.slab, ...woods.map((k) => WOOD[k].slab), ...STONE2.slabs, MISC.mudSlab,
    ...woods.map((k) => WOOD[k].fence),
    WOOD.birch.door, WOOD.spruce.door, ...woods.map((k) => WOOD[k].door));
  tab('Adornos').push(DECOR2.painting, DECOR2.sign, DECOR2.bed, DECOR2.chest, DECOR2.pot, PLANTS.jack,
    DECOR2.lamp, DECOR2.lever, DECOR2.buttonStone, DECOR2.buttonWood, ...range(DECOR2.candle, 16), MISC.mossCarpet);
  tab('Colores').push(...range(COLORED.glass, 16), ...range(COLORED.pane, 16), ...range(COLORED.terracotta, 16));
  tab('Naturaleza').push(
    WOOD.birch.leaves, WOOD.spruce.leaves, ...woods.map((k) => WOOD[k].leaves),
    PLANTS.tallGrass, PLANTS.fern, PLANTS.blueOrchid, PLANTS.allium, PLANTS.tulipRed, PLANTS.tulipOrange, PLANTS.tulipWhite,
    PLANTS.tulipPink, PLANTS.daisy, PLANTS.cornflower, PLANTS.lily, PLANTS.deadBush, PLANTS.cactus, PLANTS.sugarCane,
    PLANTS.pumpkin, PLANTS.melon, PLANTS.lilyPad, GRASS2.dry, GRASS2.swamp, GRASS2.snowy, GRASS2.podzol, GRASS2.snowLayer,
    MISC.mud, MISC.moss);
}

// ---------- Conductos de chimenea ----------
// Un bloque hueco: cuatro paredes y un tiro de medio bloque en el centro. Apilados a través de
// los suelos llevan el humo de una hoguera de una planta a otra hasta el tejado.
const CHIMNEY = {};
{
  const walls = [box([0, 0, 0, 16, 16, 4]), box([0, 0, 12, 16, 16, 16]), box([0, 0, 4, 4, 16, 12]), box([12, 0, 4, 16, 16, 12])];
  CHIMNEY.brick = cube('Chimenea de ladrillo', T.BRICK, { shape: 'boxes', boxes: walls, opaque: false, cullSelf: false, chimney: true });
  CHIMNEY.stone = cube('Chimenea de piedra', T.STONE_BRICK, { shape: 'boxes', boxes: walls, opaque: false, cullSelf: false, chimney: true });
  INVENTORY_TABS.find((t) => t.name === 'Adornos').items.splice(2, 0, CHIMNEY.brick, CHIMNEY.stone);
}

// ---------- Remates para el final de la chimenea ----------
// Abierto: borde más grueso arriba, el humo sale recto. Con tapa: pilares y tapa, el humo sale
// por los lados. De metal: tubo fino con sombrerete cónico.
{
  const crown = [box([0, 0, 0, 16, 12, 4]), box([0, 0, 12, 16, 12, 16]), box([0, 0, 4, 4, 12, 12]), box([12, 0, 4, 16, 12, 12]),
    box([0, 12, 0, 16, 16, 5]), box([0, 12, 11, 16, 16, 16]), box([0, 12, 5, 5, 16, 11]), box([11, 12, 5, 16, 16, 11])];
  const capped = [box([0, 0, 0, 16, 7, 4]), box([0, 0, 12, 16, 7, 16]), box([0, 0, 4, 4, 7, 12]), box([12, 0, 4, 16, 7, 12]),
    box([0, 7, 0, 4, 12, 4]), box([12, 7, 0, 16, 12, 4]), box([0, 7, 12, 4, 12, 16]), box([12, 7, 12, 16, 12, 16]),
    box([0, 12, 0, 16, 15, 16])];
  const metal = [box([5, 0, 5, 11, 9, 11]), box([4, 9, 4, 12, 10, 12]), box([2, 11, 2, 14, 13, 14]), box([4, 13, 4, 12, 14, 12]), box([6, 14, 6, 10, 15, 10]),
    box([7, 10, 3, 9, 11, 4]), box([7, 10, 12, 9, 11, 13]), box([3, 10, 7, 4, 11, 9]), box([12, 10, 7, 13, 11, 9])];
  const def = (name, tex, boxes, cap) => cube(name, tex, { shape: 'boxes', boxes, opaque: false, cullSelf: false, chimney: true, chimneyCap: cap });
  CHIMNEY.crownBrick = def('Remate de chimenea abierto (ladrillo)', T.BRICK, crown, false);
  CHIMNEY.crownStone = def('Remate de chimenea abierto (piedra)', T.STONE_BRICK, crown, false);
  CHIMNEY.capBrick = def('Remate de chimenea con tapa (ladrillo)', T.BRICK, capped, true);
  CHIMNEY.capStone = def('Remate de chimenea con tapa (piedra)', T.STONE_BRICK, capped, true);
  CHIMNEY.capMetal = def('Remate de chimenea de metal', T.IRON_BLOCK, metal, true);
  BLOCKS[CHIMNEY.capMetal].sound = 'metal';
  INVENTORY_TABS.find((t) => t.name === 'Adornos').items.splice(4, 0,
    CHIMNEY.crownBrick, CHIMNEY.crownStone, CHIMNEY.capBrick, CHIMNEY.capStone, CHIMNEY.capMetal);
}

// ---------- Puertas con bisagra al otro lado (para puertas dobles) ----------
// Cada tipo de puerta tiene una versión "espejo": misma orientación, pero se abre hacia el lado
// contrario. Se usa sola al colocar una puerta justo a la derecha de otra igual.
const DOOR_MIRROR = new Map(); // base normal -> base espejo
for (const base of [B.DOOR, WOOD.birch.door, WOOD.spruce.door, WOOD.darkOak.door, WOOD.jungle.door,
  WOOD.acacia.door, WOOD.cherry.door, WOOD.mangrove.door]) {
  const m = newIds(16);
  DOOR_MIRROR.set(base, m);
  for (let s = 0; s < 16; s++) {
    const src = BLOCKS[base + s];
    const facing = s & 3, open = (s >> 2) & 1, upper = (s >> 3) & 1;
    const edge = open ? (facing + 1) % 4 : (facing + 2) % 4;
    defBlock(m + s, src.name, 0, {
      shape: 'boxes', boxes: [{ b: edgeBox(edge, DOOR_T), skip: -1 }], opaque: false, blocksLight: false,
      cullSelf: false, item: base, door: { facing, open: !!open, upper: !!upper, base: m, mirror: true },
      interact: 'door', flatIcon: true, sound: 'wood',
      canStay: (get, x, y, z, id) => {
        if ((id - m) & 8) return get(x, y - 1, z) === id - 8;
        return solidBelow(get, x, y, z) && get(x, y + 1, z) === id + 8;
      },
      rotate: (id) => { const t = id - m; return m + (t & 12) + ((t & 3) + 1) % 4; },
    });
    BLOCKS[m + s].tex = src.tex.slice();
  }
}

// ---------- Cristal espejo (fachadas de edificios) ----------
// Se dibujan con un material que refleja el entorno (ver game.js: reflejos).
const MIRROR = {};
{
  const mirrorTile = (c) => newTile((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const frame = x === 0 || y === 0 || x === 15 || y === 15;
      const shine = Math.max(0, 1 - Math.abs(x - y - 2) / 3) * 0.25;
      a.px(t, x, y, frame ? a.sh(c, 0.55) : a.mix(a.sh(c, 0.9 + (y / 16) * 0.2), [255, 255, 255], shine));
    }
  });
  const tSilver = mirrorTile([105, 115, 125]), tBlue = mirrorTile([35, 65, 120]), tGold = mirrorTile([140, 100, 40]);
  const opts = { mirror: true, sound: 'glass' };
  MIRROR.silver = cube('Cristal espejo plateado', tSilver, opts);
  MIRROR.blue = cube('Cristal espejo azul', tBlue, opts);
  MIRROR.gold = cube('Cristal espejo dorado', tGold, opts);
  MIRROR.pane = newIds(1);
  defConnected(MIRROR.pane, 'Panel de cristal espejo', tBlue, 'pane', 'pane');
  Object.assign(BLOCKS[MIRROR.pane], { mirror: true, sound: 'glass' });
  INVENTORY_TABS.find((t) => t.name === 'Construcción').items.push(MIRROR.silver, MIRROR.blue, MIRROR.gold, MIRROR.pane);
}

// Lo que arde (repetido al final para incluir los bloques nuevos).
for (let id = 0; id < BLOCKS.length; id++) {
  const d = BLOCKS[id];
  if (!d || d.liquid || id === B.AIR || id === B.FIRE) continue;
  const m = soundMaterial(d);
  if (m === 'wood' || m === 'cloth' || d.plant || /^Hojas/.test(d.name) || id === B.TNT) d.flammable = true;
}

// =====================================================================
//  Fin de las definiciones: rellenar las tablas rápidas por identificador.
// =====================================================================
buildBlockTables();
