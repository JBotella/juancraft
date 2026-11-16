'use strict';

// =====================================================================
//  Paquete de construcción de la versión 7: materiales, formas, muebles, luces y componentes.
//  IMPORTANTE: igual que en blocks-modern.js, los identificadores se reparten en orden con
//  newIds(). Añade siempre lo nuevo AL FINAL de este archivo o las partidas se estropearían.
// =====================================================================

// Gira una caja (en dieciseisavos) pensada mirando al norte (-z) hacia la dirección d (0-3).
function rot16(b, d) {
  const [x0, y0, z0, x1, y1, z1] = b;
  return [[x0, y0, z0, x1, y1, z1], [16 - z1, y0, x0, 16 - z0, y1, x1], [16 - x1, y0, 16 - z1, 16 - x0, y1, 16 - z0], [z0, y0, 16 - x1, z1, y1, 16 - x0]][d];
}
const rotBoxes = (list, d) => list.map((b) => box(rot16(b, d)));

// Textura de cada cara de un bloque ya definido (para reutilizarla en muebles, escaleras...).
const sideTex = (id) => BLOCKS[id].tex[0];
const topTex = (id) => BLOCKS[id].tex[2];

// Escaleras + losa (+ muro) de un material. Devuelve { stairs, slab, wall }.
function family(mat, name, { wall = false, slabName, stairName } = {}) {
  const f = {
    stairs: defineStairs(mat, stairName || 'Escaleras de ' + name),
    slab: defineSlab(mat, slabName || 'Losa de ' + name),
  };
  if (wall) {
    f.wall = newIds(1);
    defConnected(f.wall, 'Muro de ' + name, sideTex(mat), 'wall', 'wall');
    BLOCKS[f.wall].sound = BLOCKS[mat].sound;
  }
  return f;
}

// Bloque con frente (horno, armario...): el frente mira al jugador al colocarlo. 4 identificadores.
function defineFacing(name, tex, front, opts = {}) {
  const base = newIds(4);
  for (let d = 0; d < 4; d++) {
    defBlock(base + d, name, tex, Object.assign({
      item: base,
      place: (c) => base + (dirFromLook(c.look.x, c.look.z) + 2) % 4,
      rotate: (id) => base + ((id - base + 1) % 4),
    }, opts));
    BLOCKS[base + d].tex[DIR_FACE[d]] = front;
  }
  BLOCKS[base].tex[4] = front; // icono
  return base;
}

// Mueble con forma que mira al jugador (silla, banco, váter...). boxes16: cajas mirando al norte.
function defineFacingShape(name, tex, boxes16, opts = {}) {
  const base = newIds(4);
  for (let d = 0; d < 4; d++) {
    defBlock(base + d, name, tex, Object.assign({
      shape: 'boxes', boxes: rotBoxes(boxes16, d), opaque: false, blocksLight: false, cullSelf: false, item: base,
      place: (c) => base + (dirFromLook(c.look.x, c.look.z) + 2) % 4,
      rotate: (id) => base + ((id - base + 1) % 4),
    }, opts));
  }
  BLOCKS[base].itemBoxes = rotBoxes(boxes16, 2); // en el menú se ve de frente
  return base;
}

// Adorno pegado a una pared (estante, cortina...). boxes16 pensadas para la pared norte (z = 0).
function defineWallThing(name, tex, boxes16, opts = {}) {
  const base = newIds(4);
  for (let d = 0; d < 4; d++) {
    defBlock(base + d, name, tex, Object.assign({
      shape: 'boxes', boxes: rotBoxes(boxes16, d), solid: false, opaque: false, blocksLight: false, cullSelf: false, item: base,
      place: (c) => (c.n[1] === 0 ? base + dirIndex(-c.n[0], -c.n[2]) : null),
      canStay: (get, x, y, z, id) => { const [dx, dz] = DIR_XZ[(id - base) & 3]; return BLOCKS[get(x + dx, y, z + dz)].solid; },
      rotate: (id) => base + ((id - base + 1) % 4),
    }, opts));
  }
  BLOCKS[base].itemBoxes = rotBoxes(boxes16, 2);
  return base;
}

// Puerta de valla: estado = orientación (0-3) + 4 si abierta. Conecta con las vallas.
function defineGate(name, tex, sound = 'wood') {
  const base = newIds(8);
  const closed = [[0, 5, 7, 2, 16, 9], [14, 5, 7, 16, 16, 9], [2, 6, 7, 14, 9, 9], [2, 12, 7, 14, 15, 9], [7, 9, 7, 9, 12, 9]];
  const open = [[0, 5, 7, 2, 16, 9], [14, 5, 7, 16, 16, 9], [0, 6, 9, 2, 9, 15], [0, 12, 9, 2, 15, 15], [14, 6, 9, 16, 9, 15], [14, 12, 9, 16, 15, 15]];
  for (let s = 0; s < 8; s++) {
    const d = s & 3, isOpen = s >= 4;
    defBlock(base + s, name, tex, {
      shape: 'boxes', boxes: rotBoxes(isOpen ? open : closed, d), opaque: false, blocksLight: false, cullSelf: false,
      solid: !isOpen, connect: 'fence', item: base, interact: 'gate', gate: { base, open: isOpen }, sound,
      place: (c) => base + dirFromLook(c.look.x, c.look.z) % 2,
      rotate: (id) => base + ((id - base) & 4) + (((id - base) & 3) + 1) % 4,
    });
  }
  return base;
}

// Trampilla de cualquier material (misma lógica que la de madera original).
function defineTrapdoor(name, tex, sound = 'wood', opts = {}) {
  const base = newIds(16);
  for (let s = 0; s < 16; s++) {
    const facing = s & 3, top = (s >> 2) & 1, open = (s >> 3) & 1;
    const b = open ? edgeBox(facing, DOOR_T) : top ? [0, 13 / 16, 0, 1, 1, 1] : [0, 0, 0, 1, 3 / 16, 1];
    defBlock(base + s, name, tex, Object.assign({
      shape: 'boxes', boxes: [{ b, skip: -1 }], opaque: false, blocksLight: false, cullSelf: false,
      item: base, interact: 'trapdoor', trapdoor: { base }, sound,
      place: (c) => base + dirFromLook(c.look.x, c.look.z) + (c.upper ? 4 : 0),
      rotate: (id) => { const t = id - base; return base + (t & 12) + ((t & 3) + 1) % 4; },
    }, opts));
  }
  return base;
}
for (let s = 0; s < 16; s++) BLOCKS[B.TRAPDOOR + s].trapdoor = { base: B.TRAPDOOR };

// Versión con bisagras al otro lado de una puerta (para puertas dobles), como en blocks-modern.js.
function addDoorMirror(base) {
  const m = newIds(16);
  DOOR_MIRROR.set(base, m);
  for (let s = 0; s < 16; s++) {
    const src = BLOCKS[base + s];
    const facing = s & 3, open = (s >> 2) & 1, upper = (s >> 3) & 1;
    const edge = open ? (facing + 1) % 4 : (facing + 2) % 4;
    defBlock(m + s, src.name, 0, {
      shape: 'boxes', boxes: [{ b: edgeBox(edge, DOOR_T), skip: -1 }], opaque: false, blocksLight: false,
      cullSelf: false, item: base, door: Object.assign({}, src.door, { base: m, mirror: true }),
      interact: 'door', flatIcon: true, sound: src.sound,
      canStay: (get, x, y, z, id) => {
        if ((id - m) & 8) return get(x, y - 1, z) === id - 8;
        return solidBelow(get, x, y, z) && get(x, y + 1, z) === id + 8;
      },
      rotate: (id) => { const t = id - m; return m + (t & 12) + ((t & 3) + 1) % 4; },
    });
    BLOCKS[m + s].tex = src.tex.slice();
  }
}

// ---------- Pintores de texturas ----------
function paintTiles(a, t, c1, c2, n = 2, grout = null) {
  const s = 16 / n;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const cell = (Math.floor(x / s) + Math.floor(y / s)) & 1;
    const g = grout && (x % s === s - 1 || y % s === s - 1);
    a.px(t, x, y, g ? grout : a.vary(cell ? c2 : c1, 0.04));
  }
}
function paintPlaster(a, t, c) { a.fill(t, c, 0.06); for (let i = 0; i < 18; i++) a.px(t, (pixNoise(i, 1, t) * 16) | 0, (pixNoise(i, 2, t) * 16) | 0, a.sh(c, 0.93)); }
function paintMarble(a, t, c, vein) {
  a.fill(t, c, 0.03);
  for (let k = 0; k < 3; k++) {
    let y = pixNoise(k, 7, t) * 16;
    for (let x = 0; x < 16; x++) { y += (pixNoise(x, k, t) - 0.5) * 2.2; a.px(t, x, Math.round(y) & 15, a.vary(vein, 0.1)); }
  }
}
function paintPillar(a, t, c, top) {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const edge = top ? (x === 0 || y === 0 || x === 15 || y === 15 || x === 3 || x === 12 || y === 3 || y === 12) : (x === 0 || x === 15 || x === 3 || x === 12);
    a.px(t, x, y, a.vary(a.sh(c, edge ? 0.85 : 1), 0.03));
  }
}
function paintChiseled(a, t, c) {
  paintPolished(a, t, c);
  for (let i = 3; i <= 12; i++) { a.px(t, i, 3, a.sh(c, 0.7)); a.px(t, i, 12, a.sh(c, 0.7)); a.px(t, 3, i, a.sh(c, 0.7)); a.px(t, 12, i, a.sh(c, 0.7)); }
  for (let i = 6; i <= 9; i++) for (let j = 6; j <= 9; j++) a.px(t, i, j, a.sh(c, (i + j) & 1 ? 0.8 : 1.1));
}
function paintCracked(a, t, base) {
  a.copyTile(t, base);
  let x = 3, y = 0;
  while (y < 16) { a.px(t, x, y, [60, 60, 60]); y++; x += pixNoise(x, y, 5) < 0.5 ? -1 : 1; x = Math.max(1, Math.min(14, x)); }
}
function paintMetalPlate(a, t, c, ridges) {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let f = 1;
    if (ridges) f = x % 4 === 0 ? 0.75 : x % 4 === 1 ? 1.15 : 1;
    else if ((x + y) % 6 === 0 || (x - y + 16) % 6 === 0) f = 1.12;
    a.px(t, x, y, a.vary(a.sh(c, f), 0.05));
  }
}
function paintShingles(a, t, c) {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const row = y >> 2, off = (row & 1) * 2;
    const edge = (y & 3) === 3 || ((x + off) & 3) === 0;
    a.px(t, x, y, a.vary(a.sh(c, edge ? 0.7 : 1 - (y & 3) * 0.05), 0.08));
  }
}
function paintParquet(a, t, c) {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const bx = x >> 2, by = y >> 2, horiz = (bx + by) & 1;
    const line = horiz ? (y & 3) === 0 : (x & 3) === 0;
    a.px(t, x, y, a.vary(a.sh(c, line ? 0.75 : 0.95 + ((bx * 7 + by * 3) % 4) * 0.04), 0.05));
  }
}
function paintStripe(a, t, base, stripe, vertical) {
  a.copyTile(t, base);
  for (let i = 0; i < 16; i++) for (let k = 7; k <= 8; k++) if ((i >> 2) % 2 === 0) vertical ? a.px(t, k, i, stripe) : a.px(t, i, k, stripe);
}
function paintWindow(a, t, frame, glass) {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const f = x <= 1 || y <= 1 || x >= 14 || y >= 14 || x === 7 || x === 8 || y === 7 || y === 8;
    if (f) a.px(t, x, y, a.vary(frame, 0.05));
    else a.px(t, x, y, a.mix(glass, [255, 255, 255], (x - y === 3 || x - y === 4) ? 0.5 : 0), 110);
  }
}
// Tracería: piedra con dos ventanas ojivales y un óculo. stoneAt(x, y) da el color de la piedra; glass null = huecos abiertos.
function paintTracery(a, t, stoneAt, glass) {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const inLancet = (cx) => Math.abs(x - cx) < 2.2 && (y > 6 || Math.hypot(x - cx, y - 6) < 2.2 - (6 - y) * 0.15) && y < 15 && y > 2;
    const hole = inLancet(4.5) || inLancet(11) || Math.hypot(x - 7.5, y - 3) < 1.3;
    if (hole) a.px(t, x, y, glass ? a.vary(glass, 0.1) : [0, 0, 0], glass ? 190 : 0);
    else a.px(t, x, y, stoneAt(x, y));
  }
}
// Rosetón de 2 x 2 bloques: color del píxel (X, Y) del dibujo de 32 x 32, o null si cae fuera del círculo (piedra).
function roseColor(X, Y) {
  const dx = X - 15.5, dy = Y - 15.5, r = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
  if (r > 15.5) return null;
  const ring = r > 14 || Math.abs(r - 9) < 0.8 || r < 2.5;
  const petal = Math.abs(Math.sin(ang * 6)) < 0.18 && r > 2.5 && r < 14;
  if (ring || petal) return [[60, 58, 56], 255];
  const cols = [[190, 40, 40], [40, 70, 190], [230, 190, 50], [50, 140, 80], [140, 60, 170]];
  return [cols[(Math.floor((ang + Math.PI) / (Math.PI / 6)) + (r > 9 ? 2 : 0)) % cols.length], 190];
}
// Pieza del rosetón (0 abajo izquierda, 1 abajo derecha, 2 arriba izquierda, 3 arriba derecha).
function paintRosePiece(a, t, piece, stoneAt) {
  const ox = (piece & 1) * 16, oy = piece < 2 ? 16 : 0;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const c = roseColor(ox + x, oy + y);
    if (c) a.px(t, x, y, c[0], c[1]); else a.px(t, x, y, stoneAt(x, y));
  }
}
function paintGlazed(a, t, c, k) {
  const dark = a.sh(c, 0.6), light = a.mix(c, [255, 255, 255], 0.45);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const u = Math.min(x, 15 - x), v = Math.min(y, 15 - y);
    let col = c;
    switch (k % 4) {
      case 0: col = (u + v) % 5 === 0 ? dark : (u === v ? light : c); break;
      case 1: col = Math.abs(u - v) <= 1 ? light : (u + v) % 4 === 0 ? dark : c; break;
      case 2: col = (Math.floor(x / 4) + Math.floor(y / 4)) % 2 ? (u > 2 && v > 2 ? light : c) : dark; break;
      default: col = (x * x + y * y) % 7 < 2 ? dark : (u > 5 && v > 5 ? light : c);
    }
    a.px(t, x, y, a.vary(col, 0.03));
  }
}
function paintNeon(a, t, c) {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const u = Math.min(x, 15 - x, y, 15 - y);
    a.px(t, x, y, u === 0 ? a.sh(c, 0.7) : a.mix(c, [255, 255, 255], u === 1 ? 0.15 : 0.45));
  }
}
function paintFrontPanel(a, t, base, draw) { a.copyTile(t, base); draw(a, t); }

// =====================================================================
//  1. Materiales
// =====================================================================
const MAT7 = {};
const FAM7 = {};
{
  const T7 = {};
  const tile = (key, painter) => (T7[key] = newTile(painter));
  // Piedras
  tile('smoothStone', (a, t) => { paintPolished(a, t, [158, 158, 158]); for (let x = 0; x < 16; x++) a.px(t, x, 15, [120, 120, 120]); });
  tile('chiseledStone', (a, t) => paintChiseled(a, t, [128, 128, 128]));
  tile('crackedStone', (a, t) => paintCracked(a, t, T.STONE_BRICK));
  tile('cobbledDeep', (a, t) => { a.cobble ? a.cobble(t, false) : a.fill(t, [90, 90, 90], 0.2); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const p = a.getPx(t, x, y); a.px(t, x, y, a.sh([p[0] * 0.55 + 10, p[1] * 0.55 + 10, p[2] * 0.6 + 14], 1)); } });
  tile('deepTiles', (a, t) => paintTiles(a, t, [62, 62, 68], [56, 56, 62], 4, [34, 34, 38]));
  tile('redSand', (a, t) => { a.fill(t, [190, 102, 33], 0.08); a.specks(t, 20, [[160, 85, 28], [210, 120, 50]]); });
  tile('redSandstone', (a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(y % 5 === 0 ? [170, 85, 30] : [186, 99, 39], 0.05)); });
  tile('redSandstoneTop', (a, t) => a.fill(t, [186, 99, 39], 0.05));
  tile('cutRedSandstone', (a, t) => paintPolished(a, t, [186, 99, 39]));
  tile('chiseledRedSandstone', (a, t) => paintChiseled(a, t, [186, 99, 39]));
  tile('cutSandstone', (a, t) => paintPolished(a, t, [218, 206, 160]));
  tile('chiseledSandstone', (a, t) => paintChiseled(a, t, [218, 206, 160]));
  tile('smoothQuartz', (a, t) => a.fill(t, [236, 230, 222], 0.02));
  tile('quartzBricks', (a, t) => paintBricks(a, t, [236, 230, 222], [200, 194, 186], 2));
  tile('quartzPillar', (a, t) => paintPillar(a, t, [236, 230, 222], false));
  tile('quartzPillarTop', (a, t) => paintPillar(a, t, [236, 230, 222], true));
  tile('prismarineBricks', (a, t) => paintBricks(a, t, [99, 171, 158], [60, 110, 100], 2));
  tile('darkPrismarine', (a, t) => paintTiles(a, t, [52, 92, 76], [46, 84, 68], 2, [30, 60, 50]));
  tile('endStone', (a, t) => a.speckled(t, [221, 223, 165], [[200, 202, 140], [235, 236, 190]]));
  tile('endBricks', (a, t) => paintBricks(a, t, [222, 226, 164], [190, 192, 136], 4));
  tile('purpur', (a, t) => paintTiles(a, t, [170, 125, 170], [160, 116, 160], 2, [130, 90, 130]));
  tile('purpurPillar', (a, t) => paintPillar(a, t, [170, 125, 170], false));
  tile('purpurPillarTop', (a, t) => paintPillar(a, t, [170, 125, 170], true));
  tile('netherrack', (a, t) => a.speckled(t, [110, 50, 50], [[90, 36, 36], [140, 70, 70], [80, 30, 34]]));
  tile('redNetherBricks', (a, t) => paintBricks(a, t, [90, 12, 14], [50, 4, 6]));
  tile('magma', (a, t) => { a.fill(t, [70, 30, 20], 0.2); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (pixNoise(x >> 1, y >> 1, 77) < 0.3) a.px(t, x, y, a.vary([240, 120, 30], 0.15)); });
  tile('soulSand', (a, t) => { a.fill(t, [84, 64, 51], 0.15); for (const [x, y] of [[3, 4], [10, 3], [6, 10], [12, 11]]) { a.px(t, x, y, [40, 30, 24]); a.px(t, x + 1, y, [40, 30, 24]); a.px(t, x, y + 1, [50, 36, 28]); } });
  tile('amethyst', (a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary((x + y * 2) % 7 < 2 ? [190, 140, 230] : [134, 98, 191], 0.08)); });
  tile('packedIce', (a, t) => { a.fill(t, [141, 180, 250], 0.05); a.specks(t, 20, [[170, 200, 255], [120, 160, 235]]); });
  tile('blueIce', (a, t) => { a.fill(t, [116, 168, 253], 0.04); for (let i = 0; i < 16; i += 5) for (let k = 0; k < 16; k++) a.px(t, (i + k) & 15, k, [150, 195, 255]); });
  tile('packedMud', (a, t) => a.fill(t, [142, 107, 80], 0.1));
  tile('dripstone', (a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(x % 5 === 0 ? [110, 86, 70] : [134, 107, 92], 0.08)); });
  tile('marble', (a, t) => paintMarble(a, t, [236, 236, 232], [180, 182, 186]));
  tile('blackMarble', (a, t) => paintMarble(a, t, [30, 30, 34], [150, 150, 150]));
  tile('marbleBricks', (a, t) => paintBricks(a, t, [232, 232, 228], [190, 190, 192], 2));
  tile('marbleTiles', (a, t) => paintTiles(a, t, [236, 236, 232], [30, 30, 34], 2));
  // Ciudad
  tile('asphalt', (a, t) => { a.fill(t, [52, 52, 56], 0.12); a.specks(t, 24, [[70, 70, 74], [40, 40, 44]]); });
  tile('asphaltYellow', (a, t) => paintStripe(a, t, T7.asphalt, [230, 190, 40], false));
  tile('asphaltWhite', (a, t) => paintStripe(a, t, T7.asphalt, [235, 235, 235], false));
  tile('asphaltCross', (a, t) => { a.copyTile(t, T7.asphalt); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x >> 1) % 2 === 0) a.px(t, x, y, [235, 235, 235]); });
  tile('sidewalk', (a, t) => paintTiles(a, t, [178, 176, 170], [172, 170, 164], 2, [130, 128, 124]));
  tile('curb', (a, t) => paintPolished(a, t, [150, 150, 146]));
  tile('cinder', (a, t) => paintBricks(a, t, [150, 150, 150], [110, 110, 110], 2));
  tile('checker', (a, t) => paintTiles(a, t, [235, 235, 235], [30, 30, 30], 4));
  tile('bathTiles', (a, t) => paintTiles(a, t, [238, 240, 242], [232, 234, 238], 4, [190, 196, 200]));
  tile('blueTiles', (a, t) => paintTiles(a, t, [70, 130, 200], [90, 150, 215], 4, [220, 225, 230]));
  tile('greenTiles', (a, t) => paintTiles(a, t, [70, 150, 110], [90, 170, 125], 4, [220, 225, 230]));
  tile('terracottaTiles', (a, t) => paintTiles(a, t, [175, 85, 50], [160, 75, 45], 2, [120, 60, 40]));
  tile('parquet', (a, t) => paintParquet(a, t, [170, 120, 70]));
  tile('parquetDark', (a, t) => paintParquet(a, t, [100, 66, 40]));
  tile('plasterWhite', (a, t) => paintPlaster(a, t, [236, 234, 226]));
  tile('plasterCream', (a, t) => paintPlaster(a, t, [232, 214, 170]));
  tile('plasterOchre', (a, t) => paintPlaster(a, t, [214, 150, 80]));
  tile('plasterPink', (a, t) => paintPlaster(a, t, [228, 170, 160]));
  tile('plasterBlue', (a, t) => paintPlaster(a, t, [150, 185, 215]));
  tile('plasterGray', (a, t) => paintPlaster(a, t, [150, 152, 156]));
  tile('roofRed', (a, t) => paintShingles(a, t, [170, 70, 50]));
  tile('roofGray', (a, t) => paintShingles(a, t, [90, 92, 100]));
  tile('roofBrown', (a, t) => paintShingles(a, t, [110, 75, 50]));
  tile('roofGreen', (a, t) => paintShingles(a, t, [70, 110, 80]));
  tile('thatch', (a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(pixNoise(x, y >> 2, 31) < 0.3 ? [170, 140, 60] : [205, 175, 85], 0.1)); });
  tile('corrugated', (a, t) => paintMetalPlate(a, t, [160, 165, 170], true));
  tile('steelPlate', (a, t) => paintMetalPlate(a, t, [120, 124, 130], false));
  tile('rusty', (a, t) => { paintMetalPlate(a, t, [140, 90, 60], true); a.specks(t, 30, [[110, 60, 30], [170, 110, 70]]); });
  tile('frosted', (a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const e = x === 0 || y === 0 || x === 15 || y === 15; a.px(t, x, y, e ? [200, 210, 215] : a.vary([225, 235, 240], 0.04), e ? 240 : 190); } });
  tile('darkGlass', (a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const e = x === 0 || y === 0 || x === 15 || y === 15; a.px(t, x, y, e ? [20, 22, 26] : [40, 46, 54], e ? 255 : 170); } });
  tile('glassBricks', (a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const e = (x & 7) === 0 || (y & 7) === 0; a.px(t, x, y, e ? [190, 200, 205] : [210, 232, 240], e ? 255 : 150); } });
  // Metales y minerales
  tile('coalBlock', (a, t) => a.fill(t, [24, 24, 26], 0.2));
  tile('netherite', (a, t) => paintPolished(a, t, [66, 61, 63]));
  tile('powerBlock', (a, t) => { a.fill(t, [180, 20, 15], 0.1); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x + y) % 5 === 0) a.px(t, x, y, [240, 70, 50]); });
  tile('steelBlock', (a, t) => a.metal(t, [170, 176, 184]));
  tile('bronze', (a, t) => a.metal(t, [176, 120, 60]));
  // Madera: bambú y del Nether
  tile('bambooPlanks', (a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(x % 4 === 0 ? [170, 150, 60] : [200, 180, 80], 0.05)); });
  tile('bambooMosaic', (a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const h = ((x >> 3) + (y >> 3)) & 1; a.px(t, x, y, a.vary((h ? x : y) % 4 === 0 ? [170, 150, 60] : [200, 180, 80], 0.05)); } });
  tile('bambooBlock', (a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(x % 5 === 0 ? [90, 120, 30] : y % 8 === 0 ? [110, 140, 40] : [130, 160, 50], 0.05)); });
  tile('bambooTop', (a, t) => { a.fill(t, [190, 180, 90], 0.05); for (let i = 0; i < 16; i++) { a.px(t, i, 0, [110, 140, 40]); a.px(t, 0, i, [110, 140, 40]); a.px(t, i, 15, [110, 140, 40]); a.px(t, 15, i, [110, 140, 40]); } });
  tile('crimsonPlanks', (a, t) => a.planks(t, [101, 49, 70]));
  tile('crimsonStem', (a, t) => a.logSideColor(t, [92, 25, 29], false));
  tile('crimsonTop', (a, t) => a.logTopColor(t, [125, 60, 80], [92, 25, 29]));
  tile('warpedPlanks', (a, t) => a.planks(t, [43, 105, 99]));
  tile('warpedStem', (a, t) => a.logSideColor(t, [58, 58, 77], false));
  tile('warpedTop', (a, t) => a.logTopColor(t, [53, 120, 112], [58, 58, 77]));

  const c = (key, name, tex, opts) => (MAT7[key] = cube(name, tex, opts));
  const top = (side, topT, bottom) => ({ side, top: topT, bottom: bottom === undefined ? topT : bottom });
  c('smoothStone', 'Piedra lisa', T7.smoothStone);
  c('chiseledStone', 'Ladrillos de piedra cincelados', T7.chiseledStone);
  c('crackedStone', 'Ladrillos de piedra agrietados', T7.crackedStone);
  c('cobbledDeep', 'Roca de pizarra profunda', T7.cobbledDeep);
  c('deepTiles', 'Baldosas de pizarra profunda', T7.deepTiles);
  c('redSand', 'Arena roja', T7.redSand, { gravity: true, sound: 'sand' });
  c('redSandstone', 'Arenisca roja', top(T7.redSandstone, T7.redSandstoneTop));
  c('cutRedSandstone', 'Arenisca roja cortada', T7.cutRedSandstone);
  c('chiseledRedSandstone', 'Arenisca roja cincelada', top(T7.chiseledRedSandstone, T7.redSandstoneTop));
  c('cutSandstone', 'Arenisca cortada', T7.cutSandstone);
  c('chiseledSandstone', 'Arenisca cincelada', top(T7.chiseledSandstone, T.SANDSTONE_TOP));
  c('smoothQuartz', 'Cuarzo liso', T7.smoothQuartz);
  c('quartzBricks', 'Ladrillos de cuarzo', T7.quartzBricks);
  c('quartzPillar', 'Pilar de cuarzo', top(T7.quartzPillar, T7.quartzPillarTop));
  c('prismarineBricks', 'Ladrillos de prismarina', T7.prismarineBricks);
  c('darkPrismarine', 'Prismarina oscura', T7.darkPrismarine);
  c('endStone', 'Piedra del End', T7.endStone);
  c('endBricks', 'Ladrillos de piedra del End', T7.endBricks);
  c('purpur', 'Bloque de purpur', T7.purpur);
  c('purpurPillar', 'Pilar de purpur', top(T7.purpurPillar, T7.purpurPillarTop));
  c('netherrack', 'Netherrack', T7.netherrack);
  c('redNetherBricks', 'Ladrillos rojos del Nether', T7.redNetherBricks);
  c('magma', 'Bloque de magma', T7.magma, { light: 3 });
  c('soulSand', 'Arena de almas', T7.soulSand, { sound: 'sand' });
  c('amethyst', 'Bloque de amatista', T7.amethyst, { sound: 'glass' });
  c('packedIce', 'Hielo compacto', T7.packedIce, { sound: 'glass' });
  c('blueIce', 'Hielo azul', T7.blueIce, { sound: 'glass' });
  c('packedMud', 'Barro compacto', T7.packedMud);
  c('dripstone', 'Bloque de espeleotema', T7.dripstone);
  c('marble', 'Mármol blanco', T7.marble);
  c('blackMarble', 'Mármol negro', T7.blackMarble);
  c('marbleBricks', 'Ladrillos de mármol', T7.marbleBricks);
  c('marbleTiles', 'Suelo de mármol ajedrezado', T7.marbleTiles);
  c('asphalt', 'Asfalto', T7.asphalt);
  c('asphaltYellow', 'Asfalto con línea amarilla', T7.asphaltYellow);
  c('asphaltWhite', 'Asfalto con línea blanca', T7.asphaltWhite);
  c('asphaltCross', 'Paso de peatones', T7.asphaltCross);
  c('sidewalk', 'Acera', T7.sidewalk);
  c('curb', 'Bordillo', T7.curb);
  c('cinder', 'Bloque de hormigón', T7.cinder);
  c('checker', 'Baldosa ajedrezada', T7.checker);
  c('bathTiles', 'Azulejo blanco', T7.bathTiles);
  c('blueTiles', 'Azulejo azul', T7.blueTiles);
  c('greenTiles', 'Azulejo verde', T7.greenTiles);
  c('terracottaTiles', 'Baldosa de barro', T7.terracottaTiles);
  c('parquet', 'Parqué', T7.parquet, { sound: 'wood' });
  c('parquetDark', 'Parqué oscuro', T7.parquetDark, { sound: 'wood' });
  c('plasterWhite', 'Enlucido blanco', T7.plasterWhite);
  c('plasterCream', 'Enlucido crema', T7.plasterCream);
  c('plasterOchre', 'Enlucido ocre', T7.plasterOchre);
  c('plasterPink', 'Enlucido rosa', T7.plasterPink);
  c('plasterBlue', 'Enlucido azul', T7.plasterBlue);
  c('plasterGray', 'Enlucido gris', T7.plasterGray);
  c('roofRed', 'Tejas rojas', T7.roofRed);
  c('roofGray', 'Tejas de pizarra', T7.roofGray);
  c('roofBrown', 'Tejas marrones', T7.roofBrown);
  c('roofGreen', 'Tejas verdes', T7.roofGreen);
  c('thatch', 'Paja', T7.thatch, { sound: 'grass' });
  c('corrugated', 'Chapa ondulada', T7.corrugated, { sound: 'metal' });
  c('steelPlate', 'Chapa de acero', T7.steelPlate, { sound: 'metal' });
  c('rusty', 'Chapa oxidada', T7.rusty, { sound: 'metal' });
  c('frosted', 'Cristal esmerilado', T7.frosted, { opaque: false, blocksLight: false, transparent: true, sound: 'glass' });
  c('darkGlass', 'Cristal ahumado', T7.darkGlass, { opaque: false, blocksLight: false, transparent: true, sound: 'glass' });
  c('glassBricks', 'Pavés', T7.glassBricks, { opaque: false, blocksLight: false, transparent: true, sound: 'glass' });
  c('coalBlock', 'Bloque de carbón', T7.coalBlock);
  c('netherite', 'Bloque de netherita', T7.netherite, { sound: 'metal' });
  c('steelBlock', 'Bloque de acero', T7.steelBlock, { sound: 'metal' });
  c('bronze', 'Bloque de bronce', T7.bronze, { sound: 'metal' });
  c('bambooPlanks', 'Tablones de bambú', T7.bambooPlanks, { sound: 'wood' });
  c('bambooMosaic', 'Mosaico de bambú', T7.bambooMosaic, { sound: 'wood' });
  c('bambooBlock', 'Bloque de bambú', top(T7.bambooBlock, T7.bambooTop), { sound: 'wood' });
  c('crimsonPlanks', 'Tablones carmesí', T7.crimsonPlanks, { sound: 'wood' });
  c('crimsonStem', 'Tallo carmesí', top(T7.crimsonStem, T7.crimsonTop), { sound: 'wood' });
  c('warpedPlanks', 'Tablones distorsionados', T7.warpedPlanks, { sound: 'wood' });
  c('warpedStem', 'Tallo distorsionado', top(T7.warpedStem, T7.warpedTop), { sound: 'wood' });

  // Cobre cortado (también se oxida: 4 identificadores seguidos).
  MAT7.cutCopper = newIds(4);
  ['Cobre cortado', 'Cobre cortado expuesto', 'Cobre cortado desgastado', 'Cobre cortado oxidado'].forEach((n, i) => {
    const src = sideTex(MISC.copper + i);
    defBlock(MAT7.cutCopper + i, n, newTile((a, t) => { a.copyTile(t, src); for (let k = 0; k < 16; k++) { a.px(t, k, 7, a.sh(a.getPx(t, k, 7), 0.75)); a.px(t, 7, k, a.sh(a.getPx(t, 7, k), 0.75)); } }), { sound: 'metal', copperStage: i });
  });

  // Troncos descortezados de todas las maderas.
  MAT7.stripped = {};
  const strip = [['oak', 'roble', [175, 135, 80]], ['birch', 'abedul', [200, 182, 128]], ['spruce', 'abeto', [125, 92, 54]],
    ['darkOak', 'roble oscuro', [96, 66, 38]], ['jungle', 'jungla', [170, 125, 85]], ['acacia', 'acacia', [175, 95, 52]],
    ['cherry', 'cerezo', [215, 160, 150]], ['mangrove', 'mangle', [120, 56, 48]]];
  for (const [k, n, col] of strip) {
    const side = newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(a.sh(col, x % 4 === 0 ? 0.88 : 1), 0.06)); });
    const tp = newTile((a, t) => a.logTopColor(t, col, a.sh(col, 0.85)));
    MAT7.stripped[k] = cube('Tronco de ' + n + ' descortezado', top(side, tp), { sound: 'wood' });
  }

  // Terracota vidriada (16 colores con dibujo) y bloques de neón (16 colores que dan luz).
  MAT7.glazed = newIds(16);
  MAT7.neon = newIds(16);
  for (let i = 0; i < 16; i++) {
    const col = CONCRETE_COLORS[i];
    defBlock(MAT7.glazed + i, 'Terracota vidriada ' + CONCRETE_NAMES[i], newTile((a, t) => paintGlazed(a, t, col, i)));
    defBlock(MAT7.neon + i, 'Neón ' + CONCRETE_NAMES[i], newTile((a, t) => paintNeon(a, t, a.mix(col, [255, 255, 255], 0.15))), { light: 15, fullBright: true, sound: 'glass' });
  }

  // Escaleras, losas y muros.
  const F = (key, mat, name, opts) => (FAM7[key] = family(mat, name, opts));
  F('smoothStone', MAT7.smoothStone, 'piedra lisa');
  F('stone', B.STONE, 'piedra', { wall: true });
  F('cobbledDeep', MAT7.cobbledDeep, 'roca de pizarra', { wall: true });
  F('deepTiles', MAT7.deepTiles, 'baldosa de pizarra', { wall: true });
  F('granite', STONE2.granitePolished, 'granito pulido');
  F('diorite', STONE2.dioritePolished, 'diorita pulida');
  F('andesite', STONE2.andesitePolished, 'andesita pulida');
  F('blackstone', STONE2.blackstonePolished, 'piedra negra pulida', { wall: true });
  F('redSandstone', MAT7.cutRedSandstone, 'arenisca roja', { wall: true });
  F('sandstone', MAT7.cutSandstone, 'arenisca cortada', { wall: true });
  F('quartz', MAT7.smoothQuartz, 'cuarzo');
  F('prismarine', MAT7.prismarineBricks, 'ladrillo de prismarina', { wall: true });
  F('darkPrismarine', MAT7.darkPrismarine, 'prismarina oscura');
  F('endBricks', MAT7.endBricks, 'ladrillo del End', { wall: true });
  F('purpur', MAT7.purpur, 'purpur');
  F('redNether', MAT7.redNetherBricks, 'ladrillo rojo del Nether', { wall: true });
  F('marble', MAT7.marble, 'mármol', { wall: true });
  F('marbleBricks', MAT7.marbleBricks, 'ladrillo de mármol', { wall: true });
  F('blackMarble', MAT7.blackMarble, 'mármol negro');
  F('cinder', MAT7.cinder, 'hormigón', { wall: true });
  F('sidewalk', MAT7.sidewalk, 'acera');
  F('asphalt', MAT7.asphalt, 'asfalto');
  F('parquet', MAT7.parquet, 'parqué');
  F('plasterWhite', MAT7.plasterWhite, 'enlucido blanco');
  F('plasterCream', MAT7.plasterCream, 'enlucido crema');
  F('roofRed', MAT7.roofRed, 'tejas rojas', { stairName: 'Tejado de tejas rojas', slabName: 'Alero de tejas rojas' });
  F('roofGray', MAT7.roofGray, 'tejas de pizarra', { stairName: 'Tejado de pizarra', slabName: 'Alero de pizarra' });
  F('roofBrown', MAT7.roofBrown, 'tejas marrones', { stairName: 'Tejado de tejas marrones', slabName: 'Alero de tejas marrones' });
  F('roofGreen', MAT7.roofGreen, 'tejas verdes', { stairName: 'Tejado de tejas verdes', slabName: 'Alero de tejas verdes' });
  F('thatch', MAT7.thatch, 'paja', { stairName: 'Tejado de paja', slabName: 'Alero de paja' });
  F('corrugated', MAT7.corrugated, 'chapa', { stairName: 'Tejado de chapa', slabName: 'Losa de chapa' });
  F('cutCopper', MAT7.cutCopper, 'cobre cortado');
  F('bamboo', MAT7.bambooPlanks, 'bambú');
  F('bambooMosaic', MAT7.bambooMosaic, 'mosaico de bambú');
  F('crimson', MAT7.crimsonPlanks, 'carmesí', { stairName: 'Escaleras carmesí', slabName: 'Losa carmesí' });
  F('warped', MAT7.warpedPlanks, 'madera distorsionada');
  F('oakStripped', MAT7.stripped.oak, 'tronco descortezado');
  // Hormigón de 16 colores: escaleras y losas.
  FAM7.concrete = [];
  for (let i = 0; i < 16; i++) FAM7.concrete.push(family(B.CONCRETE0 + i, 'hormigón ' + CONCRETE_NAMES[i]));
}

// =====================================================================
//  2. Formas: puertas de valla, trampillas, puertas, vallas, ventanas y cadenas
// =====================================================================
const SHAPE7 = { gates: [], trapdoors: [], doors: [], fences: [], windows: [], windowPanes: [] };
{
  const woods = [
    ['oak', 'roble', T.PLANKS, [158, 128, 78]], ['birch', 'abedul', T.BIRCH_PLANKS, [196, 178, 123]], ['spruce', 'abeto', T.SPRUCE_PLANKS, [115, 85, 49]],
    ['darkOak', 'roble oscuro', sideTex(WOOD.darkOak.planks), [72, 46, 22]], ['jungle', 'jungla', sideTex(WOOD.jungle.planks), [160, 115, 80]],
    ['acacia', 'acacia', sideTex(WOOD.acacia.planks), [170, 92, 50]], ['cherry', 'cerezo', sideTex(WOOD.cherry.planks), [228, 180, 172]],
    ['mangrove', 'mangle', sideTex(WOOD.mangrove.planks), [118, 54, 48]], ['bamboo', 'bambú', sideTex(MAT7.bambooPlanks), [200, 180, 80]],
    ['crimson', 'carmesí', sideTex(MAT7.crimsonPlanks), [101, 49, 70]], ['warped', 'distorsionada', sideTex(MAT7.warpedPlanks), [43, 105, 99]],
  ];
  for (const [k, n, tex, col] of woods) {
    SHAPE7.gates.push(defineGate('Puerta de valla de ' + n, tex));
    if (k !== 'oak') {
      const tTrap = newTile((a, t) => {
        for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
          const frame = x < 2 || x > 13 || y < 2 || y > 13;
          const hole = !frame && (y === 5 || y === 10) && x > 3 && x < 12;
          if (hole) a.px(t, x, y, [0, 0, 0], 0); else a.px(t, x, y, a.vary(a.sh(col, frame ? 0.8 : 1), 0.08));
        }
      });
      SHAPE7.trapdoors.push(defineTrapdoor('Trampilla de ' + n, tTrap));
    }
  }
  // Vallas y puertas de las maderas nuevas.
  for (const [k, n] of [['bamboo', 'bambú'], ['crimson', 'carmesí'], ['warped', 'madera distorsionada']]) {
    const id = newIds(1);
    defConnected(id, 'Valla de ' + n, sideTex(MAT7[k + 'Planks']), 'fence', 'fence');
    BLOCKS[id].sound = 'wood';
    SHAPE7.fences.push(id);
  }
  const doorTiles = (c) => [newTile((a, t) => paintDoor(a, t, false, c)), newTile((a, t) => paintDoor(a, t, true, c))];
  for (const [n, c] of [['bambú', [200, 180, 80]], ['carmesí', [101, 49, 70]], ['madera distorsionada', [43, 105, 99]]]) {
    const [l, u] = doorTiles(c);
    SHAPE7.doors.push(defineDoor('Puerta de ' + n, l, u));
  }
  // Puerta de hierro (solo se abre con energía: botón, palanca, placa o cable).
  const tIronL = newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(x < 2 || x > 13 || y > 13 || y % 5 === 0 ? [170, 170, 175] : [205, 205, 210], 0.04)); a.px(t, 12, 2, [80, 80, 80]); a.px(t, 12, 3, [80, 80, 80]); });
  const tIronU = newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const w = x > 3 && x < 12 && y > 3 && y < 12; if (w) a.px(t, x, y, [0, 0, 0], 0); else a.px(t, x, y, a.vary(x < 2 || x > 13 || y < 2 ? [170, 170, 175] : [205, 205, 210], 0.04)); } });
  SHAPE7.ironDoor = defineDoor('Puerta de hierro', tIronL, tIronU);
  for (let s = 0; s < 16; s++) { BLOCKS[SHAPE7.ironDoor + s].door.iron = true; BLOCKS[SHAPE7.ironDoor + s].sound = 'metal'; }
  // Puerta de cristal con marco de aluminio (tiendas, oficinas).
  const glassDoor = (upper) => newTile((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const f = x < 2 || x > 13 || (upper ? y < 2 : y > 13);
      if (f) a.px(t, x, y, [150, 155, 160]); else a.px(t, x, y, a.mix([170, 200, 215], [255, 255, 255], (x + y) % 9 === 0 ? 0.6 : 0), 120);
    }
    if (!upper) for (let y = 0; y < 4; y++) a.px(t, 11, y, [80, 80, 85]);
  });
  SHAPE7.glassDoor = defineDoor('Puerta de cristal', glassDoor(false), glassDoor(true));
  for (let s = 0; s < 16; s++) { BLOCKS[SHAPE7.glassDoor + s].sound = 'glass'; BLOCKS[SHAPE7.glassDoor + s].transparent = true; }
  for (const d of [...SHAPE7.doors, SHAPE7.ironDoor, SHAPE7.glassDoor]) addDoorMirror(d);
  SHAPE7.ironTrapdoor = defineTrapdoor('Trampilla de hierro', newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary((x + y) % 4 === 0 ? [175, 175, 180] : [205, 205, 210], 0.04)); }), 'metal', { iron: true });

  // Barandilla de metal (se une como una valla) y verja.
  SHAPE7.railing = newIds(1);
  defConnected(SHAPE7.railing, 'Barandilla de metal', sideTex(MAT7.steelBlock), 'fence', 'fence');
  BLOCKS[SHAPE7.railing].sound = 'metal';
  SHAPE7.railingBlack = newIds(1);
  defConnected(SHAPE7.railingBlack, 'Barandilla negra', T.CONCRETE0 + 15, 'fence', 'fence');
  BLOCKS[SHAPE7.railingBlack].sound = 'metal';

  // Ventanas con marco: bloque entero y panel (se unen como los paneles de cristal).
  for (const [n, frame, glass] of [['de madera', [120, 85, 50], [180, 215, 235]], ['blanca', [235, 235, 235], [180, 215, 235]],
    ['negra', [35, 35, 38], [150, 180, 200]], ['de aluminio', [160, 165, 170], [170, 200, 220]]]) {
    const tw = newTile((a, t) => paintWindow(a, t, frame, glass));
    SHAPE7.windows.push(cube('Ventana ' + n, tw, { opaque: false, blocksLight: false, transparent: true, sound: 'glass' }));
    const p = newIds(1);
    defConnected(p, 'Panel de ventana ' + n, tw, 'pane', 'pane');
    Object.assign(BLOCKS[p], { transparent: true, sound: 'glass' });
    SHAPE7.windowPanes.push(p);
  }

  // Cadena (cuelga del techo o une farolillos).
  const tChain = newTile((a, t) => { a.blank(t); for (let y = 0; y < 16; y++) { const o = (y >> 2) & 1; a.px(t, 7 + o, y, [70, 72, 80]); a.px(t, 8 - o, y, y % 4 === 0 ? [110, 112, 120] : [55, 57, 64]); } });
  SHAPE7.chain = cube('Cadena', tChain, { shape: 'boxes', boxes: [box([7, 0, 7, 9, 16, 9])], solid: false, opaque: false, blocksLight: false, cullSelf: false, flatIcon: true, sound: 'metal', chainLike: true });
}

// =====================================================================
//  3. Luces
// =====================================================================
const LIGHT7 = {};
{
  const tLight = newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.mix([255, 250, 225], [255, 255, 255], (x + y) % 3 === 0 ? 0.5 : 0)); });
  const tWarm = newTile((a, t) => a.fill(t, [255, 210, 130], 0.05));
  const tMetalDark = newTile((a, t) => a.fill(t, [55, 57, 62], 0.08));
  const hangs = (get, x, y, z) => BLOCKS[get(x, y + 1, z)].solid || BLOCKS[get(x, y + 1, z)].name.startsWith('Cadena');
  const L = (key, name, tex, boxes16, opts) => (LIGHT7[key] = cube(name, tex, Object.assign({
    shape: 'boxes', boxes: boxes16.map((b) => box(b)), solid: false, opaque: false, blocksLight: false, cullSelf: false, light: 15, sound: 'glass',
  }, opts)));
  L('ceiling', 'Plafón de techo', tLight, [[2, 15, 2, 14, 16, 14]], { canStay: hangs });
  L('ceilingSmall', 'Foco de techo', tWarm, [[6, 14, 6, 10, 16, 10]], { canStay: hangs, light: 13 });
  L('pendant', 'Lámpara colgante', tWarm, [[7, 10, 7, 9, 16, 9], [4, 4, 4, 12, 10, 12]], { canStay: hangs });
  BLOCKS[LIGHT7.pendant].tex = BLOCKS[LIGHT7.pendant].tex.map((v, i) => (i === 3 ? tWarm : tMetalDark));
  L('floorLamp', 'Lámpara de pie', tWarm, [[7, 0, 7, 9, 11, 9], [5, 0, 5, 11, 1, 11], [4, 11, 4, 12, 16, 12]], { canStay: solidBelow, light: 14 });
  L('tableLamp', 'Lámpara de mesa', tWarm, [[7, 0, 7, 9, 5, 9], [6, 0, 6, 10, 1, 10], [5, 5, 5, 11, 10, 11]], { canStay: solidBelow, light: 13 });
  // Farola: poste (se apila) y cabeza que alumbra.
  LIGHT7.post = cube('Poste de farola', tMetalDark, { shape: 'boxes', boxes: [box([6, 0, 6, 10, 16, 10])], opaque: false, blocksLight: false, cullSelf: false, sound: 'metal' });
  L('streetLamp', 'Farola', tWarm, [[6, 0, 6, 10, 6, 10], [3, 6, 3, 13, 11, 13], [4, 11, 4, 12, 12, 12]], { solid: true, light: 15 });
  BLOCKS[LIGHT7.streetLamp].tex = BLOCKS[LIGHT7.streetLamp].tex.map((v, i) => (i === 3 || i < 2 || i > 3 ? tWarm : tMetalDark));
  // Aplique de pared.
  LIGHT7.wall = defineWallThing('Aplique de pared', tWarm, [[5, 4, 0, 11, 12, 2], [6, 5, 2, 10, 11, 6]], { light: 14, sound: 'glass' });
  // Farolillo de almas (luz azul) en el suelo y colgado.
  const tSoulSide = newTile((a, t) => { a.copyTile(t, T.LANTERN_SIDE); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const p = a.getPx(t, x, y); if (p[3] > 0 && p[0] > 180) a.px(t, x, y, [90, 220, 230]); } });
  LIGHT7.soulLantern = newIds(2);
  defBlock(LIGHT7.soulLantern, 'Farolillo de almas', { top: T.LANTERN_TOP, bottom: T.LANTERN_TOP, side: tSoulSide }, Object.assign({}, DECOR, {
    boxes: [box([5, 0, 5, 11, 7, 11])], light: 11, item: LIGHT7.soulLantern, flatIcon: true, sound: 'metal',
    place: (c) => (c.n[1] === -1 ? LIGHT7.soulLantern + 1 : LIGHT7.soulLantern), canStay: solidBelow,
  }));
  defBlock(LIGHT7.soulLantern + 1, 'Farolillo de almas', { top: T.LANTERN_TOP, bottom: T.LANTERN_TOP, side: tSoulSide }, Object.assign({}, DECOR, {
    boxes: [box([5, 8, 5, 11, 15, 11], [0, 8, 0])], light: 11, item: LIGHT7.soulLantern, flatIcon: true, sound: 'metal', canStay: hangs,
  }));
  BLOCKS[LIGHT7.soulLantern].tex[4] = tSoulSide;
  // Lámparas que se encienden con energía (como la lámpara de los botones), en blanco y en colores.
  LIGHT7.lamps = [];
  for (const [n, off, on] of [['blanca', [150, 150, 150], [255, 252, 235]], ['roja', [110, 40, 40], [255, 90, 80]], ['verde', [40, 100, 50], [110, 255, 120]], ['azul', [40, 60, 120], [110, 160, 255]], ['amarilla', [120, 100, 30], [255, 225, 90]]]) {
    const tOff = newTile((a, t) => { a.fill(t, a.sh(off, 0.8), 0.06); for (let y = 2; y < 14; y++) for (let x = 2; x < 14; x++) a.px(t, x, y, a.vary(off, 0.06)); });
    const tOn = newTile((a, t) => { a.fill(t, a.sh(on, 0.8), 0.04); for (let y = 2; y < 14; y++) for (let x = 2; x < 14; x++) a.px(t, x, y, a.vary(on, 0.03)); });
    const id = newIds(2);
    defBlock(id, 'Lámpara ' + n, tOff, { item: id, lamp: true, sound: 'glass' });
    defBlock(id + 1, 'Lámpara ' + n, tOn, { item: id, lamp: true, light: 15, fullBright: true, sound: 'glass' });
    LIGHT7.lamps.push(id);
  }
  // Todas las lámparas saben cuál es su versión apagada y encendida.
  for (const id of [DECOR2.lamp, ...LIGHT7.lamps]) { BLOCKS[id].lampOff = BLOCKS[id + 1].lampOff = id; BLOCKS[id].lampOn = BLOCKS[id + 1].lampOn = id + 1; }
}

// =====================================================================
//  4. Muebles y adornos
// =====================================================================
const FURN7 = { chairs: [], tables: [], stools: [], benches: [], shelves: [], curtains: [] };
{
  const woods = [['roble', T.PLANKS], ['abeto', T.SPRUCE_PLANKS], ['abedul', T.BIRCH_PLANKS], ['roble oscuro', sideTex(WOOD.darkOak.planks)], ['cerezo', sideTex(WOOD.cherry.planks)]];
  const chair = [[2, 0, 2, 4, 7, 4], [12, 0, 2, 14, 7, 4], [2, 0, 12, 4, 7, 14], [12, 0, 12, 14, 7, 14], [2, 7, 2, 14, 9, 14], [2, 9, 12, 14, 16, 14]];
  const table = [[0, 14, 0, 16, 16, 16], [1, 0, 1, 3, 14, 3], [13, 0, 1, 15, 14, 3], [1, 0, 13, 3, 14, 15], [13, 0, 13, 15, 14, 15]];
  const stool = [[3, 9, 3, 13, 11, 13], [4, 0, 4, 6, 9, 6], [10, 0, 4, 12, 9, 6], [4, 0, 10, 6, 9, 12], [10, 0, 10, 12, 9, 12]];
  const bench = [[0, 6, 2, 16, 8, 12], [0, 10, 12, 16, 15, 14], [1, 0, 3, 3, 6, 11], [13, 0, 3, 15, 6, 11], [1, 8, 12, 3, 10, 14], [13, 8, 12, 15, 10, 14]];
  const shelf = [[0, 7, 0, 16, 9, 8], [2, 3, 0, 3, 7, 6], [13, 3, 0, 14, 7, 6]];
  for (const [n, tex] of woods) {
    FURN7.chairs.push(defineFacingShape('Silla de ' + n, tex, chair, { sound: 'wood' }));
    FURN7.tables.push(cube('Mesa de ' + n, tex, { shape: 'boxes', boxes: table.map((b) => box(b)), opaque: false, blocksLight: false, cullSelf: false, sound: 'wood' }));
    FURN7.stools.push(cube('Taburete de ' + n, tex, { shape: 'boxes', boxes: stool.map((b) => box(b)), opaque: false, blocksLight: false, cullSelf: false, sound: 'wood' }));
    FURN7.benches.push(defineFacingShape('Banco de ' + n, tex, bench, { sound: 'wood' }));
    FURN7.shelves.push(defineWallThing('Estante de ' + n, tex, shelf, { solid: true, sound: 'wood' }));
  }
  FURN7.roundTable = cube('Mesa redonda blanca', T.CONCRETE0, { shape: 'boxes', boxes: [box([1, 14, 1, 15, 16, 15]), box([2, 14, 0, 14, 16, 16]), box([0, 14, 2, 16, 16, 14]), box([7, 1, 7, 9, 14, 9]), box([4, 0, 4, 12, 1, 12])], opaque: false, blocksLight: false, cullSelf: false });
  FURN7.sofa = [];
  for (const [n, wi] of [['rojo', 0], ['azul', 8], ['gris', 14], ['verde', 4], ['negro', 13], ['blanco', 15]]) {
    const tex = T.WOOL0 + wi;
    FURN7.sofa.push(defineFacingShape('Sofá ' + n, tex, [[0, 0, 1, 16, 8, 16], [0, 8, 11, 16, 16, 16], [0, 8, 1, 2, 12, 11], [14, 8, 1, 16, 12, 11]], { sound: 'cloth' }));
  }
  // Cocina, armarios y electrodomésticos (cubos con frente).
  const P = (painter) => newTile(painter);
  const wFront = (col, kind) => P((a, t) => {
    a.planks(t, col);
    if (kind === 'doors') { for (let y = 1; y < 15; y++) { a.px(t, 7, y, a.sh(col, 0.6)); a.px(t, 8, y, a.sh(col, 0.7)); } for (const x of [5, 10]) { a.px(t, x, 7, [200, 200, 205]); a.px(t, x, 8, [200, 200, 205]); } }
    if (kind === 'drawers') { for (const y of [5, 10]) for (let x = 0; x < 16; x++) a.px(t, x, y, a.sh(col, 0.6)); for (const y of [2, 7, 12]) for (let x = 6; x < 10; x++) a.px(t, x, y, [200, 200, 205]); }
    for (let i = 0; i < 16; i++) { a.px(t, i, 0, a.sh(col, 0.75)); a.px(t, i, 15, a.sh(col, 0.75)); a.px(t, 0, i, a.sh(col, 0.75)); a.px(t, 15, i, a.sh(col, 0.75)); }
  });
  const white = [236, 238, 240];
  const tWhite = P((a, t) => a.fill(t, white, 0.02));
  const tCounterTop = P((a, t) => paintMarble(a, t, [70, 70, 74], [120, 120, 126]));
  FURN7.wardrobe = defineFacing('Armario', T.PLANKS, wFront([150, 110, 65], 'doors'), { sound: 'wood' });
  FURN7.wardrobeDark = defineFacing('Armario oscuro', sideTex(WOOD.darkOak.planks), wFront([80, 52, 28], 'doors'), { sound: 'wood' });
  FURN7.drawers = defineFacing('Cajonera', T.PLANKS, wFront([150, 110, 65], 'drawers'), { sound: 'wood' });
  FURN7.counter = defineFacing('Encimera de cocina', { side: tWhite, top: tCounterTop, bottom: tWhite }, P((a, t) => { a.fill(t, white, 0.02); for (let x = 0; x < 16; x++) { a.px(t, x, 0, [70, 70, 74]); a.px(t, x, 1, [70, 70, 74]); a.px(t, x, 8, [200, 202, 206]); } for (const x of [5, 10]) a.px(t, x, 5, [120, 120, 125]); for (let x = 6; x < 10; x++) a.px(t, x, 11, [120, 120, 125]); }), { sound: 'wood' });
  FURN7.sink = defineFacing('Fregadero', { side: tWhite, top: P((a, t) => { paintMarble(a, t, [70, 70, 74], [120, 120, 126]); for (let y = 3; y < 13; y++) for (let x = 3; x < 13; x++) a.px(t, x, y, a.vary([175, 180, 186], 0.04)); a.px(t, 8, 1, [200, 200, 205]); a.px(t, 8, 2, [200, 200, 205]); }), bottom: tWhite },
    P((a, t) => { a.fill(t, white, 0.02); for (let x = 0; x < 16; x++) { a.px(t, x, 0, [70, 70, 74]); a.px(t, x, 1, [70, 70, 74]); } for (let y = 3; y < 15; y++) a.px(t, 8, y, [200, 202, 206]); }), { sound: 'metal' });
  FURN7.stove = defineFacing('Cocina', { side: tWhite, top: P((a, t) => { a.fill(t, [30, 30, 32], 0.05); for (const [cx, cy] of [[4, 4], [11, 4], [4, 11], [11, 11]]) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (Math.abs(x * x + y * y - 4) < 2) a.px(t, cx + x, cy + y, [120, 120, 125]); }), bottom: tWhite },
    P((a, t) => { a.fill(t, [210, 212, 215], 0.02); for (let y = 5; y < 14; y++) for (let x = 2; x < 14; x++) a.px(t, x, y, y === 5 || y === 13 || x === 2 || x === 13 ? [60, 60, 64] : [30, 30, 34]); for (let x = 3; x < 13; x += 3) a.px(t, x, 2, [40, 40, 44]); }), { sound: 'metal' });
  FURN7.oven = defineFacing('Horno de leña', T.COBBLE, P((a, t) => { a.copyTile(t, T.COBBLE); for (let y = 6; y < 13; y++) for (let x = 4; x < 12; x++) a.px(t, x, y, y < 9 ? [30, 25, 22] : [230, 120, 30]); }), { light: 8 });
  FURN7.fridge = defineFacing('Nevera', tWhite, P((a, t) => { a.fill(t, white, 0.02); for (let x = 0; x < 16; x++) a.px(t, x, 6, [180, 182, 186]); for (const y of [2, 3, 9, 10, 11]) a.px(t, 13, y, [150, 152, 156]); }), { sound: 'metal' });
  FURN7.washer = defineFacing('Lavadora', tWhite, P((a, t) => { a.fill(t, white, 0.02); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const r = Math.hypot(x - 7.5, y - 9); if (r < 5) a.px(t, x, y, r > 4 ? [150, 152, 156] : [120, 160, 200]); } for (let x = 2; x < 14; x++) a.px(t, x, 2, [180, 182, 186]); }), { sound: 'metal' });
  FURN7.tv = defineFacingShape('Televisor', P((a, t) => a.fill(t, [25, 25, 28], 0.05)), [[1, 3, 7, 15, 13, 9], [6, 0, 6, 10, 1, 10], [7, 1, 7, 9, 3, 9]], { sound: 'metal' });
  FURN7.barrel = cube('Barril', { side: P((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(y === 2 || y === 13 ? [60, 60, 64] : x % 4 === 0 ? [100, 70, 40] : [130, 92, 52], 0.06)); }), top: P((a, t) => { a.planks(t, [130, 92, 52]); for (let i = 0; i < 16; i++) { a.px(t, i, 0, [60, 60, 64]); a.px(t, 0, i, [60, 60, 64]); a.px(t, i, 15, [60, 60, 64]); a.px(t, 15, i, [60, 60, 64]); } }) }, { sound: 'wood' });
  BLOCKS[FURN7.barrel].tex[3] = BLOCKS[FURN7.barrel].tex[2];
  FURN7.crate = cube('Caja de madera', P((a, t) => { a.planks(t, [170, 130, 80]); for (let i = 0; i < 16; i++) { a.px(t, i, i, [110, 80, 45]); a.px(t, i, 0, [110, 80, 45]); a.px(t, i, 15, [110, 80, 45]); a.px(t, 0, i, [110, 80, 45]); a.px(t, 15, i, [110, 80, 45]); } }), { sound: 'wood' });
  // Baño.
  const tPorcelain = P((a, t) => a.fill(t, [245, 246, 248], 0.015));
  FURN7.toilet = defineFacingShape('Inodoro', tPorcelain, [[5, 0, 3, 11, 6, 11], [3, 6, 2, 13, 9, 12], [3, 6, 12, 13, 15, 15]], { sound: 'glass' });
  FURN7.basin = defineFacingShape('Lavabo', tPorcelain, [[6, 0, 6, 10, 10, 10], [2, 10, 2, 14, 15, 14], [7, 15, 12, 9, 16, 14]], { sound: 'glass' });
  FURN7.bathtub = defineFacingShape('Bañera (media)', tPorcelain, [[0, 0, 0, 16, 2, 16], [0, 2, 0, 16, 10, 2], [0, 2, 0, 2, 10, 16], [14, 2, 0, 16, 10, 16]], { sound: 'glass' });
  // Exterior y jardín.
  const tPlanter = P((a, t) => { a.planks(t, [120, 85, 50]); });
  FURN7.planters = [];
  for (const flower of [B.ROSE, B.DANDELION, PLANTS.blueOrchid, PLANTS.tulipPink]) {
    FURN7.planters.push(cube('Jardinera con ' + BLOCKS[flower].name.toLowerCase(), { side: tPlanter, top: T.DIRT, bottom: tPlanter }, {
      shape: 'boxes', boxes: [box([0, 0, 0, 16, 8, 16])], opaque: false, cullSelf: false, sound: 'wood',
      innerCross: { tile: BLOCKS[flower].tex[0], y0: 0.5, h: 0.5, w: 0.8, still: true },
    }));
  }
  FURN7.bin = cube('Papelera de calle', P((a, t) => paintMetalPlate(a, t, [60, 110, 70], true)), { shape: 'boxes', boxes: [box([3, 0, 3, 13, 14, 13])], opaque: false, blocksLight: false, cullSelf: false, sound: 'metal' });
  FURN7.bollard = cube('Bolardo', T.CONCRETE0 + 7, { shape: 'boxes', boxes: [box([5, 0, 5, 11, 12, 11]), box([4, 12, 4, 12, 13, 12])], opaque: false, blocksLight: false, cullSelf: false });
  FURN7.hedge = cube('Seto recortado', T.LEAVES, { sound: 'grass' });
  BLOCKS[FURN7.hedge].tex = BLOCKS[FURN7.hedge].tex.map(() => newTile((a, t) => { a.fill(t, [55, 115, 40], 0.25); a.specks(t, 30, [[40, 90, 30], [80, 140, 55]]); }));
  // Taller.
  const tIronDark = P((a, t) => a.fill(t, [62, 62, 66], 0.08));
  FURN7.anvil = defineFacingShape('Yunque', tIronDark, [[2, 0, 2, 14, 4, 14], [4, 4, 4, 12, 5, 12], [6, 5, 4, 10, 10, 12], [3, 10, 0, 13, 16, 16]], { sound: 'metal' });
  FURN7.cauldron = cube('Caldero', tIronDark, {
    shape: 'boxes', boxes: [[0, 3, 0, 16, 16, 2], [0, 3, 14, 16, 16, 16], [0, 3, 2, 2, 16, 14], [14, 3, 2, 16, 16, 14], [2, 3, 2, 14, 4, 14],
      [0, 0, 0, 4, 3, 4], [12, 0, 0, 16, 3, 4], [0, 0, 12, 4, 3, 16], [12, 0, 12, 16, 3, 16]].map((b) => box(b)),
    opaque: false, blocksLight: false, cullSelf: false, sound: 'metal' });
  // Cortinas de 16 colores (cuelgan de la pared).
  for (let i = 0; i < 16; i++) {
    const src = T.WOOL0 + i;
    const tCurtain = newTile((a, t) => { a.copyTile(t, src); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x += 3) a.px(t, x, y, a.sh(a.getPx(t, x, y), 0.8)); });
    FURN7.curtains.push(defineWallThing('Cortina ' + WOOL_NAMES[i].slice(5), tCurtain, [[0, 0, 0, 16, 16, 1]], { sound: 'cloth' }));
  }
}

// =====================================================================
//  5. Energía: cable, placas de presión, bloque de energía y sensores de luz
// =====================================================================
const POWER7 = {};
{
  // Bloque de energía: siempre da energía a lo que tiene al lado.
  POWER7.block = cube('Bloque de energía', newTile((a, t) => { a.fill(t, [180, 20, 15], 0.1); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x + y) % 5 === 0 || (x - y + 16) % 5 === 0) a.px(t, x, y, [250, 80, 60]); }),
    { power: { on: true, kind: 'block' }, sound: 'metal' });
  // Cable: lleva la energía hasta 15 bloques. 0 = apagado, 1 = encendido. Se dibuja según los vecinos.
  const tWireOff = newTile((a, t) => a.fill(t, [110, 12, 10], 0.1));
  const tWireOn = newTile((a, t) => a.fill(t, [255, 50, 30], 0.08));
  POWER7.wire = newIds(2);
  const wireShapes = new Map();
  const wireBoxes = (mask) => {
    let b = wireShapes.get(mask);
    if (b) return b;
    b = [box([6, 0, 6, 10, 1, 10])];
    const arms = [[7, 0, 0, 9, 1, 6], [10, 0, 7, 16, 1, 9], [7, 0, 10, 9, 1, 16], [0, 0, 7, 6, 1, 9]];
    for (let d = 0; d < 4; d++) if (mask & (1 << d)) b.push(box(arms[d]));
    wireShapes.set(mask, b);
    return b;
  };
  const linksTo = (id) => { const d = BLOCKS[id]; return !!(d.wire || d.power || d.lamp || d.door || d.trapdoor || d.gate || d.portcullis || d.big); };
  for (let s = 0; s < 2; s++) {
    defBlock(POWER7.wire + s, 'Cable de energía', s ? tWireOn : tWireOff, {
      shape: 'boxes', boxes: wireBoxes(15), itemBoxes: wireBoxes(15), solid: false, opaque: false, blocksLight: false, cullSelf: false,
      wire: true, wireOn: s === 1, item: POWER7.wire, sound: 'stone',
      canStay: (get, x, y, z) => solidBelow(get, x, y, z),
      shapeFn: (get, x, y, z) => {
        let mask = 0;
        for (let d = 0; d < 4; d++) {
          const [dx, dz] = DIR_XZ[d];
          if (linksTo(get(x + dx, y, z + dz)) || BLOCKS[get(x + dx, y + 1, z + dz)].wire || BLOCKS[get(x + dx, y - 1, z + dz)].wire) mask |= 1 << d;
        }
        // Un cable suelto o en línea recta se dibuja de lado a lado.
        if (mask === 1 || mask === 4) mask = 5;
        if (mask === 2 || mask === 8) mask = 10;
        if (mask === 0) mask = 15;
        return wireBoxes(mask);
      },
    });
  }
  // Placas de presión: dan energía mientras alguien está encima.
  const plate = (name, tex, sound) => {
    const base = newIds(2);
    for (let s = 0; s < 2; s++) {
      defBlock(base + s, name, tex, {
        shape: 'boxes', boxes: [box(s ? [1, 0, 1, 15, 0.5, 15] : [1, 0, 1, 15, 1, 15])], solid: false, opaque: false, blocksLight: false, cullSelf: false,
        item: base, plate: { base }, power: { on: s === 1, kind: 'plate' }, sound, canStay: (get, x, y, z) => solidBelow(get, x, y, z),
      });
    }
    return base;
  };
  POWER7.plateStone = plate('Placa de presión de piedra', T.STONE, 'stone');
  POWER7.plateWood = plate('Placa de presión de madera', T.PLANKS, 'wood');
  POWER7.plateIron = plate('Placa de presión de hierro', T.IRON_BLOCK, 'metal');
  // Sensores de luz: el de noche da energía al oscurecer (farolas automáticas); el de día, con luz.
  const sensor = (name, kind, top) => {
    const base = newIds(2);
    for (let s = 0; s < 2; s++) {
      defBlock(base + s, name, { side: T.PLANKS, top, bottom: T.PLANKS }, {
        shape: 'boxes', boxes: [box([0, 0, 0, 16, 6, 16])], opaque: false, blocksLight: false, cullSelf: false,
        item: base, sensor: { kind, base }, power: { on: s === 1, kind: 'sensor' }, sound: 'wood',
      });
    }
    return base;
  };
  POWER7.sensorNight = sensor('Sensor de noche', 'night', newTile((a, t) => { a.fill(t, [40, 50, 90], 0.08); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (Math.hypot(x - 8, y - 8) < 4 && Math.hypot(x - 10, y - 6) > 3.2) a.px(t, x, y, [230, 230, 200]); }));
  POWER7.sensorDay = sensor('Sensor de día', 'day', newTile((a, t) => { a.fill(t, [200, 190, 150], 0.08); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (Math.hypot(x - 8, y - 8) < 3.5) a.px(t, x, y, [250, 210, 60]); }));
}

// =====================================================================
//  6. Ascensores: encima de uno, saltar sube al siguiente de la misma columna y agacharse baja.
// =====================================================================
const ELEVATOR7 = [];
for (const [n, col] of [['de acero', [170, 176, 184]], ['dorado', [220, 180, 70]], ['negro', [50, 52, 58]], ['blanco', [232, 234, 236]]]) {
  const tile = newTile((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const edge = x === 0 || y === 0 || x === 15 || y === 15;
      a.px(t, x, y, a.vary(a.sh(col, edge ? 0.7 : 1), 0.03));
    }
    const arrow = a.mix(col, [0, 0, 0], 0.55);
    for (let i = 0; i < 4; i++) for (let x = 7 - i; x <= 8 + i; x++) { a.px(t, x, 2 + i, arrow); a.px(t, x, 13 - i, arrow); }
  });
  ELEVATOR7.push(cube('Ascensor ' + n, tile, { elevator: true, sound: 'metal' }));
}

// =====================================================================
//  7. Muros de los ladrillos y piedras que aún no tenían
// =====================================================================
const WALLS7 = [];
for (const [mat, name] of [
  [STONE2.tuffBricks, 'ladrillo de toba'], [STONE2.tuff, 'toba'], [STONE2.tuffPolished, 'toba pulida'],
  [STONE2.deepslateBricks, 'ladrillo de pizarra'], [STONE2.deepslatePolished, 'pizarra pulida'],
  [STONE2.blackstoneBricks, 'ladrillo de piedra negra'], [MISC.mudBricks, 'ladrillo de barro'],
  [B.BRICK, 'ladrillo'], [B.MOSSY_STONE_BRICK, 'ladrillo de piedra musgoso'], [B.NETHER_BRICK, 'ladrillo del Nether'],
  [B.GRANITE, 'granito'], [B.DIORITE, 'diorita'], [B.ANDESITE, 'andesita'], [MAT7.quartzBricks, 'ladrillo de cuarzo'],
  [MAT7.cutCopper, 'cobre cortado'], [MAT7.purpur, 'purpur'], [B.SANDSTONE, 'arenisca'],
]) {
  const id = newIds(1);
  defConnected(id, 'Muro de ' + name, sideTex(mat), 'wall', 'wall');
  BLOCKS[id].sound = BLOCKS[mat].sound;
  WALLS7.push(id);
}

// =====================================================================
//  8. Rastrillos (rejas de castillo). Estado = eje (0 = a lo largo de x, 1 = de z) + 2 si está subido.
//  Todos los bloques de rastrillo que se tocan forman una sola reja: se suben y bajan a la vez.
// =====================================================================
const PORTCULLIS7 = [];
{
  const closed = [[1, 0, 7, 3, 16, 9], [7, 0, 7, 9, 16, 9], [13, 0, 7, 15, 16, 9], [0, 4, 7.5, 16, 6, 8.5], [0, 11, 7.5, 16, 13, 8.5]];
  const raised = [[1, 14, 7, 3, 16, 9], [7, 14, 7, 9, 16, 9], [13, 14, 7, 15, 16, 9]];
  // Subida, la reja queda recogida arriba: solo el bloque más alto de cada columna enseña las puntas;
  // los de debajo quedan vacíos (si no, cada altura dejaba un trozo flotando).
  const raisedShape = (base, axis) => {
    const top = rotBoxes(raised, axis);
    return (get, x, y, z) => { const a = BLOCKS[get(x, y + 1, z)].portcullis; return a && a.base === base ? [] : top; };
  };
  for (const [n, tex, sound] of [['de hierro', newTile((a, t) => a.fill(t, [70, 70, 76], 0.12)), 'metal'], ['de madera', T.SPRUCE_PLANKS, 'wood']]) {
    const base = newIds(4);
    for (let s = 0; s < 4; s++) {
      const axis = s & 1, up = s >= 2;
      defBlock(base + s, 'Rastrillo ' + n, tex, {
        shape: 'boxes', boxes: rotBoxes(up ? raised : closed, axis), solid: !up, opaque: false, blocksLight: false, cullSelf: false,
        item: base, interact: 'portcullis', portcullis: { base, up }, sound, shapeFn: up ? raisedShape(base, axis) : undefined,
        place: (c) => base + (dirFromLook(c.look.x, c.look.z) % 2 === 0 ? 0 : 1),
        rotate: (id) => base + ((id - base) & 2) + (((id - base) & 1) ^ 1),
      });
    }
    BLOCKS[base].itemBoxes = rotBoxes(closed, 0);
    PORTCULLIS7.push(base);
  }
}

// =====================================================================
//  9. Cuadros: 12 dibujos nuevos y cuadros grandes de 2 x 2 bloques
//  Las escenas se pintan con funciones (u, v) -> color, con u y v de 0 a 1 (v = 0 arriba).
// =====================================================================
const ART7 = {};
{
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const sky = (v, top, bottom) => lerp(top, bottom, Math.min(1, Math.max(0, v)));
  const inRect = (u, v, x0, y0, x1, y1) => u >= x0 && u < x1 && v >= y0 && v < y1;
  const castle = (u, v, x0, x1, ground, col) => {
    // Muralla con almenas y dos torres con tejado cónico.
    const w = x1 - x0;
    if (inRect(u, v, x0, ground - w * 0.35, x1, ground)) return col;
    if (inRect(u, v, x0, ground - w * 0.42, x1, ground - w * 0.35) && Math.floor((u - x0) / (w / 9)) % 2 === 0) return col;
    for (const tx of [x0, x1 - w * 0.22]) {
      if (inRect(u, v, tx, ground - w * 0.75, tx + w * 0.22, ground)) return lerp(col, [0, 0, 0], 0.1);
      const top = ground - w * 0.75, cx = tx + w * 0.11;
      if (v < top && v > top - w * 0.3 && Math.abs(u - cx) < (v - (top - w * 0.3)) / (w * 0.3) * w * 0.13) return [120, 40, 40];
    }
    if (inRect(u, v, x0 + w * 0.44, ground - w * 0.18, x0 + w * 0.56, ground)) return [40, 28, 20];
    return null;
  };
  const SCENES = {
    castleSunset: (u, v) => {
      const c = castle(u, v, 0.3, 0.75, 0.62, [70, 60, 70]);
      if (c) return c;
      if (v > 0.62 + Math.sin(u * 7) * 0.03) return lerp([60, 90, 40], [35, 55, 25], (v - 0.6) * 2.5);
      if ((u - 0.15) ** 2 + (v - 0.45) ** 2 < 0.012) return [255, 210, 120];
      return sky(v, [90, 60, 120], [250, 150, 80]);
    },
    nightMountains: (u, v) => {
      const h = 0.55 + Math.abs(Math.sin(u * 5.5)) * -0.25 + Math.sin(u * 13) * 0.04;
      if (v > h) return lerp([40, 45, 70], [20, 22, 35], (v - h) * 2);
      if ((u - 0.75) ** 2 + (v - 0.22) ** 2 < 0.01) return [240, 240, 210];
      if (pixNoise(Math.floor(u * 32), Math.floor(v * 32), 91) > 0.95) return [255, 255, 230];
      return sky(v, [10, 12, 40], [40, 50, 100]);
    },
    stormShip: (u, v) => {
      const sea = 0.62 + Math.sin(u * 18) * 0.03;
      if (inRect(u, v, 0.3, 0.55, 0.7, 0.63) && v - 0.55 < (0.1 - Math.abs(u - 0.5) * 0.4)) return [90, 55, 30];
      if (Math.abs(u - 0.5) < 0.012 && v > 0.2 && v < 0.56) return [70, 45, 25];
      if (v > 0.25 && v < 0.5 && u > 0.38 && u < 0.5 && (u - 0.38) / 0.12 > (v - 0.25) / 0.25 - 0.4) return [230, 225, 210];
      if (v > sea) return lerp([40, 70, 100], [15, 30, 50], (v - sea) * 2.5);
      return sky(v, [50, 55, 65], [110, 115, 120]);
    },
    forestRiver: (u, v) => {
      const river = Math.abs(u - 0.5 - (v - 0.5) * 0.4 + Math.sin(v * 9) * 0.05) < 0.04 + v * 0.12;
      if (v > 0.45 && river) return lerp([90, 150, 210], [50, 100, 160], v);
      if (v > 0.45) return lerp([80, 140, 60], [50, 100, 40], v);
      const tree = v > 0.18 + Math.abs(Math.sin(u * 22)) * 0.14;
      if (tree) return lerp([40, 90, 40], [25, 60, 25], pixNoise(Math.floor(u * 32), Math.floor(v * 32), 3));
      return sky(v, [130, 180, 240], [200, 225, 250]);
    },
    stillLife: (u, v) => {
      if (v > 0.7) return [110, 70, 40];
      for (const [cx, cy, r, c] of [[0.35, 0.58, 0.12, [200, 40, 40]], [0.55, 0.6, 0.11, [230, 190, 50]], [0.45, 0.48, 0.1, [110, 40, 120]], [0.65, 0.5, 0.08, [120, 180, 60]]]) {
        const d = (u - cx) ** 2 + (v - cy) ** 2;
        if (d < r * r) return lerp(c, [255, 255, 255], Math.max(0, 0.35 - d / (r * r)));
      }
      if (inRect(u, v, 0.2, 0.62, 0.8, 0.72)) return [170, 150, 120];
      return lerp([60, 50, 45], [40, 32, 30], v);
    },
    portrait: (u, v) => {
      const bg = lerp([50, 70, 60], [30, 40, 35], v);
      if ((u - 0.5) ** 2 / 0.03 + (v - 0.38) ** 2 / 0.045 < 1) {
        if (v < 0.27) return [90, 60, 30];
        if (Math.abs(u - 0.43) < 0.03 && Math.abs(v - 0.37) < 0.02) return [40, 40, 50];
        if (Math.abs(u - 0.57) < 0.03 && Math.abs(v - 0.37) < 0.02) return [40, 40, 50];
        if (Math.abs(u - 0.5) < 0.06 && Math.abs(v - 0.5) < 0.012) return [160, 80, 80];
        return [230, 190, 160];
      }
      if (v > 0.58 && Math.abs(u - 0.5) < 0.12 + (v - 0.58) * 0.9) return v < 0.65 && Math.abs(u - 0.5) < 0.05 ? [230, 230, 220] : [120, 30, 40];
      return bg;
    },
    map: (u, v) => {
      const land = Math.sin(u * 7 + 1) * 0.15 + Math.sin(v * 6) * 0.2 + Math.sin((u + v) * 11) * 0.06 > 0.05;
      if (Math.abs(u - 0.5) < 0.004 || Math.abs(v - 0.5) < 0.004) return [140, 100, 70];
      if (land) return lerp([200, 170, 120], [170, 140, 95], pixNoise(Math.floor(u * 32), Math.floor(v * 32), 7) * 0.5);
      return [150, 170, 160];
    },
    sunflowers: (u, v) => {
      if (v < 0.35) return sky(v, [110, 170, 240], [190, 220, 250]);
      const fx = (u * 6) % 1, fy = ((v - 0.35) * 5) % 1;
      if ((fx - 0.5) ** 2 + (fy - 0.4) ** 2 < 0.04) return [90, 60, 20];
      if ((fx - 0.5) ** 2 + (fy - 0.4) ** 2 < 0.12) return [245, 200, 40];
      return lerp([70, 130, 40], [40, 90, 30], v);
    },
    village: (u, v) => {
      if (v > 0.75) return [100, 140, 60];
      for (const [x0, w, h, roof] of [[0.05, 0.25, 0.25, [150, 60, 40]], [0.38, 0.25, 0.32, [110, 75, 50]], [0.7, 0.25, 0.22, [170, 140, 70]]]) {
        const base = 0.75, top = base - h;
        if (inRect(u, v, x0, top, x0 + w, base)) return inRect(u, v, x0 + w * 0.4, base - 0.1, x0 + w * 0.6, base) ? [70, 45, 25] : [225, 215, 190];
        if (v < top && v > top - w * 0.5 && Math.abs(u - (x0 + w / 2)) < (v - (top - w * 0.5))) return roof;
      }
      return sky(v, [130, 180, 240], [210, 230, 250]);
    },
    waterfall: (u, v) => {
      if (Math.abs(u - 0.5) < 0.1 && v > 0.15) return lerp([200, 230, 255], [150, 200, 240], pixNoise(Math.floor(u * 32), Math.floor(v * 32), 5));
      if (v > 0.8) return [70, 130, 190];
      if (v > 0.15 + Math.abs(u - 0.5) * 0.4) return lerp([110, 105, 100], [70, 70, 68], pixNoise(Math.floor(u * 16), Math.floor(v * 16), 9));
      return sky(v, [120, 180, 240], [180, 215, 245]);
    },
    stainedGlass: (u, v) => {
      const lead = Math.abs(((u * 4) % 1) - 0.5) > 0.46 || Math.abs(((v * 4) % 1) - 0.5) > 0.46 || Math.abs(Math.hypot(u - 0.5, v - 0.5) - 0.3) < 0.02;
      if (lead) return [30, 30, 30];
      const cols = [[200, 40, 40], [40, 80, 200], [230, 190, 40], [40, 150, 70]];
      return cols[(Math.floor(u * 4) + Math.floor(v * 4) * 3) % 4];
    },
    dragon: (u, v) => {
      const mount = 0.65 + Math.abs(Math.sin(u * 4)) * -0.2;
      if (v > mount) return lerp([70, 65, 70], [40, 38, 42], (v - mount) * 2);
      // dragón: cuerpo, cuello, alas y cola.
      const body = (u - 0.55) ** 2 / 0.012 + (v - 0.35) ** 2 / 0.002 < 1;
      const neck = Math.abs(v - (0.33 - (u - 0.65) * 0.6)) < 0.02 && u > 0.62 && u < 0.78;
      const head = (u - 0.8) ** 2 + (v - 0.23) ** 2 < 0.0012;
      const wing = v < 0.34 && v > 0.12 && Math.abs(u - 0.5) < (0.34 - v) * 0.9 && u < 0.62;
      const tail = Math.abs(v - (0.37 + (0.45 - u) * 0.3)) < 0.012 && u < 0.46 && u > 0.2;
      if (body || neck || head || wing || tail) return [150, 30, 30];
      return sky(v, [250, 140, 60], [250, 210, 120]);
    },
    tournament: (u, v) => {
      if (v > 0.7) return [120, 160, 70];
      for (let i = 0; i < 4; i++) {
        const x0 = 0.05 + i * 0.24;
        if (inRect(u, v, x0, 0.45, x0 + 0.18, 0.7)) return i % 2 ? [200, 50, 50] : [230, 230, 220];
        if (v < 0.45 && v > 0.3 && Math.abs(u - (x0 + 0.09)) < (v - 0.3) * 0.6) return i % 2 ? [230, 230, 220] : [40, 70, 170];
        if (Math.abs(u - (x0 + 0.09)) < 0.006 && v > 0.18 && v < 0.3) return [80, 60, 40];
        if (inRect(u, v, x0 + 0.095, 0.18, x0 + 0.15, 0.22)) return [230, 190, 40];
      }
      return sky(v, [120, 180, 240], [200, 225, 250]);
    },
    starry: (u, v) => {
      const sw = Math.sin(Math.hypot(u - 0.4, v - 0.3) * 40 - Math.atan2(v - 0.3, u - 0.4) * 2);
      if (v > 0.7 + Math.sin(u * 10) * 0.04) return [30, 40, 60];
      if (Math.abs(u - 0.18) < 0.04 && v > 0.35) return [20, 30, 25];
      if ((u - 0.8) ** 2 + (v - 0.18) ** 2 < 0.006) return [250, 220, 100];
      return lerp([30, 60, 140], [90, 140, 210], (sw + 1) / 2 * 0.6);
    },
  };
  const frame = [92, 60, 32];
  const paintScene = (a, t, scene, ox, oy, size) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const X = ox + x, Y = oy + y;
      const edge = X === 0 || Y === 0 || X === size - 1 || Y === size - 1;
      a.px(t, x, y, edge ? a.sh(frame, 0.9 + pixNoise(X, Y, 4) * 0.2) : scene((X + 0.5) / size, (Y + 0.5) / size));
    }
  };
  // Cuadros pequeños (1 bloque): 12 dibujos x 4 paredes. Clic derecho cambia el dibujo.
  const small = ['castleSunset', 'nightMountains', 'stormShip', 'forestRiver', 'stillLife', 'portrait', 'map', 'sunflowers', 'village', 'waterfall', 'stainedGlass', 'dragon'];
  const smallTiles = small.map((k) => newTile((a, t) => paintScene(a, t, SCENES[k], 0, 0, 16)));
  ART7.small = newIds(small.length * 4);
  small.forEach((k, art) => {
    for (let d = 0; d < 4; d++) {
      const id = ART7.small + art * 4 + d;
      defBlock(id, 'Cuadro de la galería', smallTiles[art], {
        shape: 'boxes', boxes: [{ b: edgeBox(d, 1 / 16), skip: -1 }], solid: false, opaque: false, blocksLight: false, cullSelf: false,
        item: ART7.small, interact: 'painting2', painting2: { base: ART7.small, art, dir: d, arts: small.length }, flatIcon: true, sound: 'wood',
        place: (c) => (c.n[1] === 0 ? ART7.small + ((Math.random() * small.length) | 0) * 4 + dirIndex(-c.n[0], -c.n[2]) : null),
        canStay: (get, x, y, z) => { const [dx, dz] = DIR_XZ[d]; return BLOCKS[get(x + dx, y, z + dz)].solid; },
        rotate: (i) => ART7.small + Math.floor((i - ART7.small) / 4) * 4 + ((i - ART7.small) % 4 + 1) % 4,
      });
    }
  });
  // Cuadros grandes (2 x 2 bloques). Estado = dibujo * 16 + pieza * 4 + pared.
  // Pieza: 0 abajo izquierda, 1 abajo derecha, 2 arriba izquierda, 3 arriba derecha (vistas de frente).
  const big = ['castleSunset', 'dragon', 'tournament', 'starry', 'nightMountains', 'stormShip'];
  ART7.big = newIds(big.length * 16);
  ART7.bigArts = big.length;
  big.forEach((k, art) => {
    const tiles = [0, 1, 2, 3].map((piece) => newTile((a, t) => paintScene(a, t, SCENES[k], (piece & 1) * 16, piece < 2 ? 16 : 0, 32)));
    for (let piece = 0; piece < 4; piece++) for (let d = 0; d < 4; d++) {
      const id = ART7.big + art * 16 + piece * 4 + d;
      defBlock(id, 'Cuadro grande', tiles[piece], {
        shape: 'boxes', boxes: [{ b: edgeBox(d, 1 / 16), skip: -1 }], solid: false, opaque: false, blocksLight: false, cullSelf: false,
        item: ART7.big, interact: 'bigPainting', bigPainting: { art, piece, dir: d }, flatIcon: true, sound: 'wood',
        canStay: (get, x, y, z) => {
          const [dx, dz] = DIR_XZ[d];
          if (!BLOCKS[get(x + dx, y, z + dz)].solid) return false;
          // Las otras tres piezas deben seguir en su sitio.
          const [rx, rz] = DIR_XZ[(d + 1) % 4], col = piece & 1, row = piece >> 1;
          for (let p = 0; p < 4; p++) {
            if (p === piece) continue;
            const ox = (p & 1) - col, oy = (p >> 1) - row;
            if (get(x + rx * ox, y + oy, z + rz * ox) !== ART7.big + art * 16 + p * 4 + d) return false;
          }
          return true;
        },
        rotate: (i) => { const s2 = i - ART7.big; return ART7.big + (s2 & ~3) + ((s2 & 3) + 1) % 4; },
      });
    }
  });
  // En el menú, el cuadro grande se ve entero en pequeño.
  BLOCKS[ART7.big].tex = BLOCKS[ART7.big].tex.map(() => newTile((a, t) => paintScene(a, t, (u, v) => SCENES.castleSunset(u, v), 0, 0, 16)));
}

// =====================================================================
//  10. Medieval: castillo, aldea, mercado, luces de fuego
// =====================================================================
const MED7 = { banners: [], standing: [], shields: [], timber: [], awnings: [] };
{
  const tIron = newTile((a, t) => a.fill(t, [55, 55, 60], 0.12));
  const tGold = newTile((a, t) => a.metal(t, [220, 180, 60]));
  const tDarkWood = sideTex(WOOD.darkOak.planks);
  const hangs = (get, x, y, z) => { const d = BLOCKS[get(x, y + 1, z)]; return d.solid || d.name.startsWith('Cadena'); };
  const fire = (y0, h, w) => ({ tile: T_FIRE_ANIM, y0, h, w });
  // Entramado de madera (casas medievales): enlucido con vigas de roble oscuro.
  const daub = [232, 224, 200], beam = [70, 46, 26];
  const timber = (name, draw) => {
    const t = newTile((a, tt) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const b = x <= 1 || x >= 14 || y <= 1 || y >= 14 || draw(x, y);
        a.px(tt, x, y, b ? a.vary(beam, 0.12) : a.vary(daub, 0.04));
      }
    });
    MED7.timber.push(cube(name, t, { sound: 'wood' }));
  };
  timber('Entramado de madera', () => false);
  timber('Entramado en aspa', (x, y) => Math.abs(x - y) <= 1 || Math.abs(x + y - 15) <= 1);
  timber('Entramado diagonal', (x, y) => Math.abs(x + y - 15) <= 1);
  timber('Entramado diagonal invertido', (x, y) => Math.abs(x - y) <= 1);
  timber('Entramado con travesaño', (x, y) => y === 7 || y === 8);
  timber('Entramado con poste', (x) => x === 7 || x === 8);
  MED7.daub = cube('Adobe blanco', newTile((a, t) => paintPlaster(a, t, daub)));
  // Piedra de castillo.
  MED7.ashlar = cube('Sillería', newTile((a, t) => paintBricks(a, t, [150, 148, 140], [100, 98, 92], 2)));
  MED7.ashlarMossy = cube('Sillería musgosa', newTile((a, t) => { paintBricks(a, t, [150, 148, 140], [100, 98, 92], 2); for (let i = 0; i < 40; i++) a.px(t, (pixNoise(i, 4, t) * 16) | 0, (pixNoise(i, 8, t) * 16) | 0, a.vary([80, 110, 50], 0.2)); }));
  MED7.roughStone = cube('Mampostería', newTile((a, t) => { a.fill(t, [120, 118, 112], 0.2); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (pixNoise(x >> 2, y >> 2, 21) < 0.25 && (x % 4 === 0 || y % 4 === 0)) a.px(t, x, y, [80, 78, 74]); }));
  MED7.cobblePath = cube('Adoquines', newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const e = (x & 3) === 0 || ((y + ((x >> 2) & 1) * 2) & 3) === 0; a.px(t, x, y, e ? [70, 66, 60] : a.vary([135, 130, 122], 0.15)); } }));
  MED7.famAshlar = family(MED7.ashlar, 'sillería', { wall: true });
  MED7.famRough = family(MED7.roughStone, 'mampostería', { wall: true });
  MED7.famCobblePath = family(MED7.cobblePath, 'adoquines');
  // Tronera y almena (miran hacia el jugador al ponerlas).
  MED7.arrowSlit = defineFacingShape('Tronera', T.STONE_BRICK, [[0, 0, 0, 7, 16, 16], [9, 0, 0, 16, 16, 16], [7, 0, 0, 9, 3, 16], [7, 13, 0, 9, 16, 16]], { opaque: false });
  MED7.merlon = defineFacingShape('Almena', T.STONE_BRICK, [[0, 0, 0, 16, 6, 16], [0, 6, 0, 6, 16, 16], [10, 6, 0, 16, 16, 16]]);
  MED7.post = cube('Poste de madera', tDarkWood, { shape: 'boxes', boxes: [box([4, 0, 4, 12, 16, 12])], opaque: false, blocksLight: false, cullSelf: false, sound: 'wood' });
  MED7.beam = defineFacingShape('Viga de madera', tDarkWood, [[4, 4, 0, 12, 12, 16]], { sound: 'wood' });
  // Vidrieras de iglesia.
  MED7.stainedWindows = [];
  for (const [n, cols] of [['de colores', [[200, 40, 40], [40, 80, 200], [230, 190, 40], [40, 150, 70]]], ['azul', [[40, 70, 180], [80, 120, 220], [30, 50, 140], [120, 160, 230]]], ['roja', [[180, 30, 30], [220, 80, 60], [140, 20, 30], [240, 150, 60]]]]) {
    const t = newTile((a, tt) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const lead = x === 0 || y === 0 || x === 15 || y === 15 || ((x + y) % 5 === 0 && (x - y + 16) % 7 === 0) || Math.abs(Math.hypot(x - 7.5, y - 7.5) - 5) < 0.6 || x === 7 || y === 7;
        a.px(tt, x, y, lead ? [30, 30, 32] : cols[(Math.floor(x / 4) + Math.floor(y / 4) * 3) % 4], lead ? 255 : 200);
      }
    });
    MED7.stainedWindows.push(cube('Vidriera ' + n, t, { opaque: false, blocksLight: false, transparent: true, sound: 'glass' }));
  }
  // Banderas en la pared y estandartes con asta (16 colores, con una franja y un emblema).
  for (let i = 0; i < 16; i++) {
    const c = CONCRETE_COLORS[i], gold = [225, 185, 60];
    const t = newTile((a, tt) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        let col = a.vary(c, 0.05);
        if (y < 2) col = a.sh(c, 0.7);
        if (y >= 13 && (x + (y - 13) * 2) % 4 < 2) col = [0, 0, 0];
        if ((x - 7.5) ** 2 + (y - 7) ** 2 < 7) col = gold;
        if (x === 1 || x === 14) col = a.sh(c, 0.8);
        a.px(tt, x, y, col, col[0] === 0 && col[1] === 0 && col[2] === 0 ? 0 : 255);
      }
    });
    MED7.banners.push(defineWallThing('Bandera ' + CONCRETE_NAMES[i], t, [[2, 0, 0, 14, 16, 1], [1, 15, 0, 15, 16, 2]], { sound: 'cloth' }));
    const st = defineFacingShape('Estandarte ' + CONCRETE_NAMES[i], t, [[7, 0, 7, 9, 16, 9], [2, 3, 9, 14, 15, 10], [1, 15, 8, 15, 16, 10]], { solid: false, sound: 'cloth' });
    // Mástil apoyado: necesita suelo debajo (o otro estandarte igual, para hacerlos altos).
    for (let d = 0; d < 4; d++) BLOCKS[st + d].canStay = (get, x, y, z) => { const b = get(x, y - 1, z); return !!BLOCKS[b].solid || (b >= st && b < st + 4); };
    MED7.standing.push(st);
  }
  // Escudos de armas en la pared.
  for (const [n, a1, a2] of [['rojo y oro', [180, 30, 30], [225, 185, 60]], ['azul y plata', [40, 70, 170], [210, 210, 215]], ['verde y oro', [40, 120, 50], [225, 185, 60]], ['negro y plata', [30, 30, 34], [210, 210, 215]]]) {
    const t = newTile((a, tt) => {
      a.blank(tt);
      for (let y = 1; y < 15; y++) for (let x = 1; x < 15; x++) {
        const w = y < 9 ? 6.5 : 6.5 - (y - 9) * 1.1;
        if (Math.abs(x - 7.5) > w) continue;
        const edge = Math.abs(x - 7.5) > w - 1 || y === 1;
        a.px(tt, x, y, edge ? [90, 90, 95] : ((x < 8) !== (y < 8) ? a1 : a2));
      }
    });
    MED7.shields.push(defineWallThing('Escudo ' + n, t, [[2, 2, 0, 14, 15, 1]], { sound: 'metal' }));
  }
  // Armero con espadas, armadura de caballero y trono.
  const tSteel = newTile((a, t) => a.metal(t, [180, 182, 190]));
  MED7.weaponRack = defineWallThing('Armero con espadas', tSteel, [[1, 11, 0, 15, 13, 3], [3, 1, 1, 4, 15, 2], [7, 1, 1, 8, 15, 2], [11, 1, 1, 12, 15, 2], [2, 5, 0, 5, 6, 3], [6, 5, 0, 9, 6, 3], [10, 5, 0, 13, 6, 3]], { solid: false, sound: 'metal' });
  MED7.armor = defineFacingShape('Armadura de caballero', tSteel, [[5, 0, 7, 7, 6, 9], [9, 0, 7, 11, 6, 9], [4, 6, 6, 12, 12, 10], [2, 7, 7, 4, 12, 9], [12, 7, 7, 14, 12, 9], [5, 12, 5, 11, 16, 11]], { sound: 'metal' });
  MED7.throne = defineFacingShape('Trono', T.WOOL0, [[1, 0, 1, 15, 7, 15], [1, 7, 12, 15, 16, 15], [1, 7, 1, 3, 11, 12], [13, 7, 1, 15, 11, 12], [2, 16 - 1, 12, 4, 16, 15], [12, 15, 12, 14, 16, 15]], { sound: 'wood' });
  MED7.lectern = defineFacingShape('Atril', T.PLANKS, [[4, 0, 4, 12, 2, 12], [7, 2, 7, 9, 12, 9], [3, 12, 3, 13, 14, 13]], { sound: 'wood' });
  // Luces de fuego.
  MED7.brazier = cube('Brasero', tIron, { shape: 'boxes', boxes: [box([4, 8, 4, 12, 11, 12]), box([7, 0, 7, 9, 8, 9]), box([5, 0, 5, 11, 1, 11])], opaque: false, blocksLight: false, cullSelf: false, light: 15, emitter: 'torch', innerCross: fire(0.62, 0.55, 0.6), sound: 'metal' });
  MED7.poleTorch = cube('Antorcha de poste', tDarkWood, { shape: 'boxes', boxes: [box([7, 0, 7, 9, 14, 9]), box([6, 13, 6, 10, 15, 10])], opaque: false, blocksLight: false, cullSelf: false, light: 14, emitter: 'torch', innerCross: fire(0.88, 0.4, 0.35), sound: 'wood' });
  MED7.chandelier = cube('Lámpara de araña de hierro', tIron, {
    shape: 'boxes', boxes: [[3, 9, 3, 4, 11, 4], [2, 8, 2, 14, 9, 3], [2, 8, 13, 14, 9, 14], [2, 8, 3, 3, 9, 13], [13, 8, 3, 14, 9, 13], [7, 9, 7, 9, 16, 9], [12, 9, 3, 13, 11, 4], [3, 9, 12, 4, 11, 13], [12, 9, 12, 13, 11, 13]].map((b) => box(b)),
    solid: false, opaque: false, blocksLight: false, cullSelf: false, light: 15, emitter: 'candle', flameBoxes: [0, 6, 7, 8], canStay: hangs, sound: 'metal' });
  MED7.chandelierGold = cube('Lámpara de araña dorada', tGold, {
    shape: 'boxes', boxes: [[7, 4, 7, 9, 6, 9], [1, 3, 1, 15, 4, 2], [1, 3, 14, 15, 4, 15], [1, 3, 2, 2, 4, 14], [14, 3, 2, 15, 4, 14], [4, 7, 4, 12, 8, 5], [4, 7, 11, 12, 8, 12], [4, 7, 5, 5, 8, 11], [11, 7, 5, 12, 8, 11], [7, 4, 7, 9, 16, 9], [5, 0, 5, 11, 3, 11],
      [1, 4, 1, 2, 6, 2], [14, 4, 1, 15, 6, 2], [1, 4, 14, 2, 6, 15], [14, 4, 14, 15, 6, 15], [7.5, 4, 1, 8.5, 6, 2], [7.5, 4, 14, 8.5, 6, 15], [1, 4, 7.5, 2, 6, 8.5], [14, 4, 7.5, 15, 6, 8.5]].map((b) => box(b)),
    solid: false, opaque: false, blocksLight: false, cullSelf: false, light: 15, emitter: 'candle', flameBoxes: [11, 12, 13, 14, 15, 16, 17, 18], canStay: hangs, sound: 'metal' });
  MED7.candelabra = cube('Candelabro', tGold, { shape: 'boxes', boxes: [[7, 12, 7, 9, 15, 9], [7, 0, 7, 9, 12, 9], [5, 0, 5, 11, 1, 11], [3, 11, 7, 13, 12, 9], [3, 12, 7, 5, 15, 9], [11, 12, 7, 13, 15, 9]].map((b) => box(b)), opaque: false, blocksLight: false, cullSelf: false, light: 14, emitter: 'candle', flameBoxes: [0, 4, 5], sound: 'metal' });
  MED7.bigLantern = cube('Farol grande', newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const f = x < 2 || x > 13 || y < 2 || y > 13 || x === 7 || x === 8; a.px(t, x, y, f ? [45, 45, 50] : [255, 205, 110]); } }),
    { shape: 'boxes', boxes: [box([3, 1, 3, 13, 13, 13]), box([2, 0, 2, 14, 1, 14]), box([4, 13, 4, 12, 15, 12]), box([7, 15, 7, 9, 16, 9])], opaque: false, blocksLight: false, cullSelf: false, light: 15, sound: 'metal' });
  MED7.hangingLantern = cube('Farol grande colgante', BLOCKS[MED7.bigLantern].tex[0], { shape: 'boxes', boxes: [box([3, 2, 3, 13, 12, 13]), box([4, 12, 4, 12, 13, 12]), box([7, 13, 7, 9, 16, 9])], solid: false, opaque: false, blocksLight: false, cullSelf: false, light: 15, canStay: hangs, sound: 'metal' });
  // Aldea y mercado.
  const tHaySide = newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(y === 3 || y === 12 ? [120, 70, 30] : [200, 170, 70], 0.1)); });
  const tHayTop = newTile((a, t) => { a.fill(t, [190, 160, 65], 0.15); for (let i = 0; i < 16; i++) { a.px(t, i, 3, [120, 70, 30]); a.px(t, i, 12, [120, 70, 30]); } });
  MED7.hay = cube('Fardo de paja', { side: tHaySide, top: tHayTop, bottom: tHayTop }, { sound: 'grass' });
  const tBurlap = newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary((x + y) % 2 ? [170, 140, 95] : [150, 120, 80], 0.06)); });
  MED7.sack = cube('Saco de grano', tBurlap, { shape: 'boxes', boxes: [box([2, 0, 2, 14, 11, 14]), box([5, 11, 5, 11, 14, 11])], opaque: false, blocksLight: false, cullSelf: false, sound: 'cloth' });
  MED7.firewood = cube('Pila de leña', { side: newTile((a, t) => { a.fill(t, [70, 50, 30], 0.1); for (let cy = 2; cy < 16; cy += 5) for (let cx = 2; cx < 16; cx += 5) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (x * x + y * y <= 4) a.px(t, cx + x + ((cy / 5) & 1) * 2, cy + y, x * x + y * y <= 1 ? [190, 150, 100] : [150, 110, 70]); }), top: sideTex(B.LOG) }, { sound: 'wood' });
  BLOCKS[MED7.firewood].tex[2] = BLOCKS[MED7.firewood].tex[3] = BLOCKS[B.LOG].tex[0];
  const wheelT = newTile((a, t) => { a.blank(t); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const r = Math.hypot(x - 7.5, y - 7.5); const spoke = Math.abs(x - 7.5) < 1 || Math.abs(y - 7.5) < 1 || Math.abs(x - y) < 1 || Math.abs(x + y - 15) < 1; if ((r > 6 && r < 8) || (r < 6 && spoke) || r < 2) a.px(t, x, y, a.vary([110, 75, 40], 0.1)); } });
  MED7.wheel = defineWallThing('Rueda de carro', wheelT, [[0, 0, 0, 16, 16, 1]], { flatIcon: true, sound: 'wood' });
  MED7.well = cube('Brocal de pozo', T.COBBLE, { shape: 'boxes', boxes: [[0, 0, 0, 16, 12, 3], [0, 0, 13, 16, 12, 16], [0, 0, 3, 3, 12, 13], [13, 0, 3, 16, 12, 13]].map((b) => box(b)), opaque: false, cullSelf: false });
  MED7.cart = defineFacingShape('Carreta', T.PLANKS, [[1, 4, 0, 15, 6, 16], [1, 6, 0, 2, 11, 16], [14, 6, 0, 15, 11, 16], [2, 6, 15, 14, 11, 16], [0, 0, 5, 1, 7, 11], [15, 0, 5, 16, 7, 11], [3, 4, -0, 4, 5, 0]], { sound: 'wood' });
  for (const [n, c1, c2] of [['roja', [190, 40, 40], [235, 230, 220]], ['azul', [40, 70, 170], [235, 230, 220]], ['verde', [40, 120, 60], [235, 230, 220]], ['amarilla', [220, 180, 50], [120, 70, 40]]]) {
    const t = newTile((a, tt) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(tt, x, y, a.vary((x >> 2) % 2 ? c1 : c2, 0.04)); });
    MED7.awnings.push(cube('Toldo ' + n, t, { shape: 'boxes', boxes: [box([0, 14, 0, 16, 16, 16])], solid: false, opaque: false, blocksLight: false, cullSelf: false, sound: 'cloth' }));
  }
  MED7.rope = cube('Cuerda', newTile((a, t) => { a.blank(t); for (let y = 0; y < 16; y++) { a.px(t, 7, y, (y & 1) ? [150, 120, 70] : [120, 95, 55]); a.px(t, 8, y, (y & 1) ? [120, 95, 55] : [150, 120, 70]); } }),
    { shape: 'boxes', boxes: [box([7, 0, 7, 9, 16, 9])], solid: false, opaque: false, blocksLight: false, cullSelf: false, climbable: true, flatIcon: true, sound: 'cloth' });
  MED7.skull = defineFacingShape('Calavera', newTile((a, t) => { a.fill(t, [225, 220, 200], 0.05); for (const [x, y] of [[4, 6], [5, 6], [10, 6], [11, 6], [4, 7], [5, 7], [10, 7], [11, 7], [7, 10], [8, 10]]) a.px(t, x, y, [30, 25, 20]); }), [[4, 0, 4, 12, 8, 12]], { sound: 'stone' });
  MED7.cobweb = cube('Telaraña', newTile((a, t) => { a.blank(t); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const r = Math.hypot(x - 7.5, y - 7.5); if (Math.abs(x - y) < 0.6 || Math.abs(x + y - 15) < 0.6 || x === 7 || y === 7 || Math.abs(r - 3) < 0.5 || Math.abs(r - 6) < 0.5) a.px(t, x, y, [230, 230, 235], 200); } }), Object.assign({}, PLANT, { plant: false, canStay: undefined, sound: 'cloth' }));
}

// =====================================================================
//  11. Naturaleza
// =====================================================================
const NAT7 = { flowers: [] };
{
  const onSoil = (get, x, y, z) => { const b = get(x, y - 1, z), d = BLOCKS[b]; return b === B.GRASS || b === B.DIRT || !!d.grassLike || d.name === 'Camino de tierra' || d.name === 'Tierra gruesa'; };
  const plant = (name, painter, opts) => cube(name, newTile(painter), Object.assign({}, PLANT, { canStay: onSoil, sound: 'grass' }, opts));
  const flower = (name, petal, center, stem = [60, 130, 40]) => plant(name, (a, t) => {
    a.blank(t);
    for (let y = 7; y < 16; y++) a.px(t, 7 + ((y >> 2) & 1), y, stem);
    a.px(t, 6, 11, stem); a.px(t, 5, 10, stem); a.px(t, 9, 12, stem); a.px(t, 10, 11, stem);
    for (let y = 2; y < 8; y++) for (let x = 4; x < 12; x++) { const r = Math.hypot(x - 7.5, y - 4.5); if (r < 3) a.px(t, x, y, r < 1.2 ? center : a.vary(petal, 0.1)); }
  });
  NAT7.flowers.push(
    flower('Lavanda', [150, 110, 210], [120, 80, 180]), flower('Amapola', [210, 30, 30], [30, 20, 20]), flower('Peonía', [240, 150, 190], [250, 200, 220]),
    flower('Lirio de los valles', [245, 245, 240], [220, 220, 200]), flower('Margarita amarilla', [245, 210, 50], [160, 100, 30]), flower('Campanilla', [80, 120, 230], [240, 240, 250]),
    flower('Rosa blanca', [245, 240, 235], [230, 200, 180]), flower('Clavel', [230, 60, 110], [200, 30, 80]));
  NAT7.sunflower = plant('Girasol', (a, t) => { a.blank(t); for (let y = 6; y < 16; y++) a.px(t, 7, y, [70, 140, 40]); a.px(t, 6, 11, [70, 140, 40]); a.px(t, 5, 11, [70, 140, 40]); for (let y = 0; y < 9; y++) for (let x = 3; x < 13; x++) { const r = Math.hypot(x - 7.5, y - 4); if (r < 4.5) a.px(t, x, y, r < 2 ? [110, 70, 25] : [250, 200, 40]); } });
  NAT7.berryBush = plant('Arbusto de bayas', (a, t) => { a.blank(t); for (let y = 3; y < 16; y++) for (let x = 1; x < 15; x++) if (pixNoise(x, y, 41) < 0.7) a.px(t, x, y, a.vary([50, 110, 40], 0.2)); for (const [x, y] of [[4, 6], [10, 5], [7, 9], [12, 11], [3, 12]]) { a.px(t, x, y, [200, 30, 40]); a.px(t, x + 1, y, [170, 20, 30]); } });
  NAT7.reeds = plant('Juncos', (a, t) => { a.blank(t); for (const x of [2, 5, 9, 12]) { for (let y = 2 + (x % 3); y < 16; y++) a.px(t, x, y, [80, 120, 50]); for (let y = 2 + (x % 3); y < 6 + (x % 3); y++) a.px(t, x, y, [110, 70, 40]); } }, { canStay: (get, x, y, z) => onSoil(get, x, y, z) || BLOCKS[get(x, y - 1, z)].name === 'Arena' || DIR_XZ.some(([dx, dz]) => BLOCKS[get(x + dx, y - 1, z + dz)].liquidKind === 'water') });
  NAT7.wheat = plant('Trigo', (a, t) => { a.blank(t); for (const x of [1, 4, 7, 10, 13]) for (let y = 3; y < 16; y++) a.px(t, x + (y < 7 ? 1 : 0), y, y < 7 ? [220, 190, 80] : [170, 160, 70]); });
  // Helecho grande: estrecho arriba y ancho abajo, como el helecho normal (antes estaba dibujado del revés).
  NAT7.bigFern = plant('Helecho grande', (a, t) => { a.blank(t); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.abs(x - 7.5); if (d < (y + 1) * 0.5 && (x + y) % 3 !== 0) a.px(t, x, y, a.vary([60, 120, 50], 0.15)); } });
  NAT7.deadLeaves = cube('Hojarasca', newTile((a, t) => { a.blank(t); for (let i = 0; i < 70; i++) a.px(t, (pixNoise(i, 1, 55) * 16) | 0, (pixNoise(i, 2, 55) * 16) | 0, [[180, 90, 30], [200, 140, 40], [150, 60, 30]][i % 3]); }),
    { shape: 'boxes', boxes: [box([0, 0, 0, 16, 1, 16])], solid: false, opaque: false, blocksLight: false, cullSelf: false, sound: 'grass', canStay: (get, x, y, z) => BLOCKS[get(x, y - 1, z)].solid });
  const tPath = newTile((a, t) => { a.fill(t, [150, 120, 70], 0.12); a.specks(t, 20, [[120, 95, 55], [170, 140, 90]]); });
  NAT7.path = cube('Camino de tierra', { side: T.DIRT, top: tPath, bottom: T.DIRT }, { shape: 'boxes', boxes: [box([0, 0, 0, 16, 15, 16])], opaque: false, cullSelf: false, sound: 'gravel' });
  NAT7.coarseDirt = cube('Tierra gruesa', newTile((a, t) => { a.fill(t, [120, 85, 58], 0.2); a.specks(t, 30, [[90, 90, 90], [70, 50, 35], [150, 110, 80]]); }), { sound: 'gravel' });
  NAT7.pebbles = cube('Piedras sueltas', T.COBBLE, { shape: 'boxes', boxes: [box([2, 0, 3, 7, 3, 8]), box([8, 0, 8, 13, 4, 13]), box([9, 0, 2, 12, 2, 5]), box([3, 0, 11, 5, 2, 13])], solid: false, opaque: false, blocksLight: false, cullSelf: false, sound: 'stone', canStay: (get, x, y, z) => BLOCKS[get(x, y - 1, z)].solid });
  NAT7.boulder = cube('Roca grande', T.MOSSY, { shape: 'boxes', boxes: [box([1, 0, 1, 15, 10, 15]), box([3, 10, 3, 12, 14, 12]), box([0, 0, 4, 1, 7, 11])], opaque: false, cullSelf: false, sound: 'stone' });
  NAT7.fallenLog = defineFacingShape('Tronco caído', sideTex(B.LOG), [[0, 0, 3, 16, 10, 13]], { sound: 'wood' });
  NAT7.stump = cube('Tocón', { side: sideTex(B.LOG), top: BLOCKS[B.LOG].tex[2], bottom: BLOCKS[B.LOG].tex[2] }, { shape: 'boxes', boxes: [box([2, 0, 2, 14, 8, 14]), box([0, 0, 6, 2, 3, 10]), box([14, 0, 5, 16, 2, 9])], opaque: false, cullSelf: false, sound: 'wood' });
  NAT7.bush = cube('Arbusto', BLOCKS[B.LEAVES].tex[0], { shape: 'boxes', boxes: [box([1, 0, 1, 15, 12, 15])], opaque: false, cullSelf: false, sound: 'grass' });
  NAT7.vines = defineWallThing('Hiedra', newTile((a, t) => { a.blank(t); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (pixNoise(x, y, 61) < 0.55 && (x * 3 + y) % 7 !== 0) a.px(t, x, y, a.vary([50, 110, 35], 0.25)); }), [[0, 0, 0, 16, 16, 1]], { climbable: true, flatIcon: true, sound: 'grass' });
  NAT7.hangingMoss = cube('Musgo colgante', newTile((a, t) => { a.blank(t); for (const x of [2, 5, 8, 11, 13]) for (let y = 0; y < 10 + (x % 5); y++) a.px(t, x, y, a.vary([90, 120, 50], 0.2)); }), Object.assign({}, PLANT, { plant: true, sound: 'grass', canStay: (get, x, y, z) => BLOCKS[get(x, y + 1, z)].solid || /^Hojas/.test(BLOCKS[get(x, y + 1, z)].name) }));
  // Setas gigantes (para hacer setas enormes en bosques de fantasía).
  NAT7.mushroomRed = cube('Sombrero de seta roja', newTile((a, t) => { a.fill(t, [200, 30, 30], 0.08); for (const [x, y] of [[3, 3], [10, 4], [6, 9], [12, 11], [2, 12]]) for (let k = 0; k < 4; k++) a.px(t, x + (k & 1), y + (k >> 1), [240, 240, 235]); }), { sound: 'wood' });
  NAT7.mushroomBrown = cube('Sombrero de seta marrón', newTile((a, t) => a.fill(t, [150, 110, 80], 0.1)), { sound: 'wood' });
  NAT7.mushroomStem = cube('Pie de seta', newTile((a, t) => { a.fill(t, [215, 210, 195], 0.05); for (let y = 0; y < 16; y += 4) for (let x = 0; x < 16; x++) if (pixNoise(x, y, 77) < 0.3) a.px(t, x, y, [190, 185, 170]); }), { sound: 'wood' });
  NAT7.beehive = cube('Colmena', { side: newTile((a, t) => { a.planks(t, [200, 160, 90]); for (let x = 5; x < 11; x++) for (let y = 8; y < 11; y++) a.px(t, x, y, [60, 40, 20]); }), top: T.PLANKS, bottom: T.PLANKS }, { sound: 'wood' });
  NAT7.honey = cube('Bloque de miel', newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.mix([250, 170, 30], [255, 220, 120], (x + y) % 5 === 0 ? 0.6 : 0), 220); }), { opaque: false, blocksLight: false, transparent: true, sound: 'grass' });
}

// =====================================================================
//  12. Gótico: catedrales y castillos
// =====================================================================
const GOTH7 = {};
{
  const lime = [212, 205, 188];
  const tLime = newTile((a, t) => paintBricks(a, t, lime, [170, 162, 146], 2));
  const tLimeSmooth = newTile((a, t) => paintPolished(a, t, [205, 198, 182]));
  const tDarkStone = newTile((a, t) => paintBricks(a, t, [96, 96, 102], [60, 60, 64], 2));
  GOTH7.lime = cube('Piedra de catedral', tLime);
  GOTH7.limeSmooth = cube('Piedra de catedral lisa', tLimeSmooth);
  GOTH7.dark = cube('Piedra de catedral oscura', tDarkStone);
  GOTH7.famLime = family(GOTH7.lime, 'piedra de catedral', { wall: true });
  GOTH7.famLimeSmooth = family(GOTH7.limeSmooth, 'piedra de catedral lisa');
  GOTH7.famDark = family(GOTH7.dark, 'piedra de catedral oscura', { wall: true });
  // Arcos ojivales: dos piezas (izquierda y derecha) que se juntan en punta. Escalones de 2/16.
  const archHalf = (left) => {
    const b = [];
    for (let i = 0; i < 8; i++) {
      // Grosor del arco creciendo hacia el borde exterior, como una curva apuntada.
      const y0 = 2 * i, x1 = Math.round(16 * (1 - Math.sqrt(1 - ((8 - i) / 8) ** 2) * 0.9));
      b.push(left ? [0, y0, 0, Math.max(2, 16 - x1), y0 + 2, 16] : [Math.min(14, x1), y0, 0, 16, y0 + 2, 16]);
    }
    b.push([0, 14, 0, 16, 16, 16]);
    return b;
  };
  for (const [n, tex] of [['de catedral', tLime], ['de piedra', T.STONE_BRICK], ['oscuro', tDarkStone]]) {
    GOTH7['archL' + n] = defineFacingShape('Arco ojival ' + n + ' (izquierda)', tex, archHalf(true));
    GOTH7['archR' + n] = defineFacingShape('Arco ojival ' + n + ' (derecha)', tex, archHalf(false));
  }
  GOTH7.arches = Object.keys(GOTH7).filter((k) => k.startsWith('arch')).map((k) => GOTH7[k]);
  // Columnas: basa, fuste y capitel (se apilan).
  GOTH7.colBase = cube('Basa de columna', tLimeSmooth, { shape: 'boxes', boxes: [box([0, 0, 0, 16, 4, 16]), box([2, 4, 2, 14, 8, 14]), box([4, 8, 4, 12, 16, 12])], opaque: false, cullSelf: false });
  GOTH7.colShaft = cube('Fuste de columna', tLimeSmooth, { shape: 'boxes', boxes: [box([4, 0, 4, 12, 16, 12]), box([3, 0, 5, 4, 16, 11]), box([12, 0, 5, 13, 16, 11]), box([5, 0, 3, 11, 16, 4]), box([5, 0, 12, 11, 16, 13])], opaque: false, cullSelf: false });
  GOTH7.colCapital = cube('Capitel de columna', tLimeSmooth, { shape: 'boxes', boxes: [box([4, 0, 4, 12, 8, 12]), box([2, 8, 2, 14, 12, 14]), box([0, 12, 0, 16, 16, 16])], opaque: false, cullSelf: false });
  // Pináculo y aguja (para rematar torres y contrafuertes).
  GOTH7.pinnacle = cube('Pináculo', tLimeSmooth, { shape: 'boxes', boxes: [box([3, 0, 3, 13, 5, 13]), box([4, 5, 4, 12, 9, 12]), box([5, 9, 5, 11, 12, 11]), box([6, 12, 6, 10, 14, 10]), box([7, 14, 7, 9, 16, 9])], opaque: false, cullSelf: false });
  GOTH7.spire = cube('Aguja de torre', T.STONE_BRICK, { shape: 'boxes', boxes: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => box([i, i * 2, i, 16 - i, i * 2 + 2, 16 - i])), opaque: false, cullSelf: false });
  GOTH7.spireSlate = cube('Aguja de pizarra', newTile((a, t) => paintShingles(a, t, [70, 74, 86])), { shape: 'boxes', boxes: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => box([i, i * 2, i, 16 - i, i * 2 + 2, 16 - i])), opaque: false, cullSelf: false });
  GOTH7.cross = cube('Cruz de remate', newTile((a, t) => a.metal(t, [200, 170, 70])), { shape: 'boxes', boxes: [box([7, 0, 7, 9, 16, 9]), box([4, 9, 7, 12, 11, 9])], solid: false, opaque: false, blocksLight: false, cullSelf: false, sound: 'metal' });
  // Gárgola (sale de la pared) y nervio de bóveda.
  GOTH7.gargoyle = defineWallThing('Gárgola', newTile((a, t) => { a.fill(t, [120, 118, 112], 0.15); a.px(t, 5, 6, [30, 30, 30]); a.px(t, 10, 6, [30, 30, 30]); }),
    [[4, 4, 0, 12, 10, 6], [5, 5, 6, 11, 10, 11], [6, 6, 11, 10, 9, 15], [4, 10, 3, 6, 13, 6], [10, 10, 3, 12, 13, 6]], { solid: true });
  GOTH7.rib = defineFacingShape('Nervio de bóveda', tLimeSmooth, [[6, 14, 0, 10, 16, 16], [6, 12, 4, 10, 14, 12], [7, 10, 6, 9, 12, 10]]);
  GOTH7.buttress = defineFacingShape('Contrafuerte', tLime, [[2, 0, 0, 14, 16, 4], [2, 0, 4, 14, 12, 8], [2, 0, 8, 14, 8, 12], [2, 0, 12, 14, 4, 16]]);
  // Tracería: piedra con huecos acristalados en forma de ventana gótica.
  const tracery = (name, glass) => cube(name, newTile((a, t) => paintTracery(a, t, (x, y) => a.vary(a.sh(lime, x === 0 || y === 0 ? 1.1 : 1), 0.05), glass)),
    { opaque: false, blocksLight: false, transparent: !!glass, sound: 'stone' });
  GOTH7.tracery = tracery('Tracería abierta', null);
  GOTH7.traceryGlass = tracery('Tracería con vidriera', [120, 140, 210]);
  // Rosetón: 4 piezas que se ponen en cuadrado (2 x 2) en el hueco del muro.
  GOTH7.rose = [];
  for (const [piece, n] of [[2, 'arriba izquierda'], [3, 'arriba derecha'], [0, 'abajo izquierda'], [1, 'abajo derecha']]) {
    const t = newTile((a, tt) => paintRosePiece(a, tt, piece, () => a.vary(lime, 0.05)));
    GOTH7.roseTiles = GOTH7.roseTiles || [];
    GOTH7.roseTiles.push(t);
    const k = GOTH7.rose.length;
    // Panel centrado en el muro; según hacia dónde mires al ponerlo se usa la versión girada (definida al final).
    GOTH7.rose.push(cube('Rosetón (' + n + ')', t, { shape: 'boxes', boxes: [box([0, 0, 7, 16, 16, 9])], opaque: false, blocksLight: false, cullSelf: false, transparent: true, sound: 'glass', panel: 'roseNS',
      place: (c) => (dirFromLook(c.look.x, c.look.z) % 2 === 0 ? GOTH7.rose[k] : GOTH7.roseEW[k]) }));
  }
}

// =====================================================================
//  13. Losas verticales (de pared) de todos los materiales que tienen losa
//  Estado = lado al que se pega (0-3). Dos enfrentadas en el mismo hueco forman el bloque entero.
// =====================================================================
const VSLAB7 = [];
// Losa vertical a partir de la losa s (la de abajo). Devuelve el identificador base de sus 4 estados.
function defineVSlab(s) {
  const d = BLOCKS[s], base = newIds(4);
  const name = d.name.replace(/^Losa/, 'Losa vertical').replace(/^Alero/, 'Alero vertical');
  for (let k = 0; k < 4; k++) {
    defBlock(base + k, name === d.name ? 'Losa vertical (' + d.name + ')' : name, 0, {
      shape: 'boxes', boxes: [{ b: halfBox(k, 0, 1), skip: -1 }], opaque: false, cullSelf: false,
      item: base, vslab: { material: d.slab.material, dir: k, base }, sound: d.sound,
      place: (c) => base + (c.n[1] === 0 ? dirIndex(-c.n[0], -c.n[2]) : dirFromLook(c.look.x, c.look.z)),
      rotate: (i) => base + ((i - base + 1) % 4),
    });
    BLOCKS[base + k].tex = d.tex.slice();
  }
  BLOCKS[base].itemBoxes = [{ b: halfBox(0, 0, 1), skip: -1 }];
  return base;
}
{
  const slabs = [];
  for (let id = 0; id < BLOCKS.length; id++) { const d = BLOCKS[id]; if (d && d.slab && !d.slab.top && itemOf(id) === id) slabs.push(id); }
  for (const s of slabs) VSLAB7.push(defineVSlab(s));
}

// =====================================================================
//  14. Rosetón en muros que van de norte a sur (versión girada de las 4 piezas)
// =====================================================================
GOTH7.roseEW = GOTH7.rose.map((id) => {
  const r = newIds(1);
  defBlock(r, BLOCKS[id].name, BLOCKS[id].tex[0], { shape: 'boxes', boxes: [box([7, 0, 0, 9, 16, 16])], opaque: false, blocksLight: false, cullSelf: false, transparent: true, sound: 'glass', panel: 'roseEW', item: id });
  return r;
});
GOTH7.rose.forEach((id, k) => { BLOCKS[id].rotate = () => GOTH7.roseEW[k]; BLOCKS[GOTH7.roseEW[k]].rotate = () => id; });

// =====================================================================
//  15. Columnas en más materiales (basa, fuste y capitel, con la misma forma que las blancas)
// =====================================================================
GOTH7.columns = [];
for (const [mat, n] of [[GOTH7.dark, 'piedra de catedral oscura'], [MED7.ashlar, 'sillería'], [MAT7.smoothStone, 'piedra lisa'],
  [MAT7.cutSandstone, 'arenisca'], [MAT7.cutRedSandstone, 'arenisca roja'], [MAT7.blackMarble, 'mármol negro'],
  [B.BRICK, 'ladrillo'], [WOOD.darkOak.planks, 'roble oscuro'], [STONE2.tuffPolished, 'toba pulida'], [STONE2.tuffBricks, 'ladrillo de toba']]) {
  const t = sideTex(mat), o = { opaque: false, cullSelf: false, sound: BLOCKS[mat].sound };
  GOTH7.columns.push(
    cube('Basa de columna de ' + n, t, Object.assign({ shape: 'boxes', boxes: BLOCKS[GOTH7.colBase].boxes }, o)),
    cube('Fuste de columna de ' + n, t, Object.assign({ shape: 'boxes', boxes: BLOCKS[GOTH7.colShaft].boxes }, o)),
    cube('Capitel de columna de ' + n, t, Object.assign({ shape: 'boxes', boxes: BLOCKS[GOTH7.colCapital].boxes }, o)));
}

// =====================================================================
//  16. Juego de toba: escaleras y losas que faltaban, y piezas góticas y de castillo en las tres tobas
// =====================================================================
const TUFF7 = { shaped: [], items: [], rose: [], roseEW: [] };
{
  // Cajas (en dieciseisavos) de un bloque ya definido mirando al norte, para repetir su forma en otro material.
  const shape16 = (id) => BLOCKS[id].boxes.map((x) => x.b.map((v) => Math.round(v * 16)));
  const piece = (id, name, tex) => cube(name, tex, { shape: 'boxes', boxes: BLOCKS[id].boxes, opaque: false, cullSelf: false });
  for (const [mat, n] of [[STONE2.tuff, 'toba'], [STONE2.tuffPolished, 'toba pulida']]) {
    const f = family(mat, n);
    const v = defineVSlab(f.slab);
    VSLAB7.push(v);
    TUFF7.shaped.push(f.stairs, f.slab, v);
  }
  for (const [mat, n] of [[STONE2.tuff, 'toba'], [STONE2.tuffPolished, 'toba pulida'], [STONE2.tuffBricks, 'ladrillo de toba']]) {
    const t = sideTex(mat), de = ' de ' + n;
    const stoneAt = (a) => (x, y) => a.getPx(t, x, y);
    const facing = (id, name) => defineFacingShape(name, t, shape16(id));
    const tracery = (name, glass) => cube(name + de, newTile((a, tt) => paintTracery(a, tt, stoneAt(a), glass)),
      { opaque: false, blocksLight: false, transparent: !!glass, sound: 'stone' });
    if (mat === STONE2.tuff) TUFF7.items.push(
      piece(GOTH7.colBase, 'Basa de columna de toba', t), piece(GOTH7.colShaft, 'Fuste de columna de toba', t),
      piece(GOTH7.colCapital, 'Capitel de columna de toba', t));
    TUFF7.items.push(
      facing(GOTH7['archLde catedral'], 'Arco ojival' + de + ' (izquierda)'), facing(GOTH7['archRde catedral'], 'Arco ojival' + de + ' (derecha)'),
      piece(GOTH7.pinnacle, 'Pináculo' + de, t), piece(GOTH7.spire, 'Aguja de torre' + de, t),
      facing(GOTH7.buttress, 'Contrafuerte' + de), facing(GOTH7.rib, 'Nervio de bóveda' + de),
      defineWallThing('Gárgola' + de, newTile((a, tt) => { a.copyTile(tt, t); a.px(tt, 5, 6, [30, 30, 30]); a.px(tt, 10, 6, [30, 30, 30]); }),
        shape16(GOTH7.gargoyle), { solid: true }),
      tracery('Tracería abierta', null), tracery('Tracería con vidriera', [120, 140, 210]),
      facing(MED7.merlon, 'Almena' + de), facing(MED7.arrowSlit, 'Tronera' + de));
    // Rosetón con marco de toba: mismas 4 piezas y versión girada que el de piedra de catedral.
    const rose = [], roseEW = [];
    [[2, 'arriba izquierda'], [3, 'arriba derecha'], [0, 'abajo izquierda'], [1, 'abajo derecha']].forEach(([pc, pn], k) => {
      const rt = newTile((a, tt) => paintRosePiece(a, tt, pc, stoneAt(a)));
      rose.push(cube('Rosetón' + de + ' (' + pn + ')', rt, { shape: 'boxes', boxes: BLOCKS[GOTH7.rose[0]].boxes, opaque: false, blocksLight: false, cullSelf: false, transparent: true, sound: 'glass', panel: 'roseNS',
        place: (c) => (dirFromLook(c.look.x, c.look.z) % 2 === 0 ? rose[k] : roseEW[k]) }));
    });
    rose.forEach((id) => {
      const r = newIds(1);
      defBlock(r, BLOCKS[id].name, BLOCKS[id].tex[0], { shape: 'boxes', boxes: BLOCKS[GOTH7.roseEW[0]].boxes, opaque: false, blocksLight: false, cullSelf: false, transparent: true, sound: 'glass', panel: 'roseEW', item: id });
      roseEW.push(r);
      BLOCKS[id].rotate = () => r; BLOCKS[r].rotate = () => id;
    });
    TUFF7.rose.push(...rose);
    TUFF7.roseEW.push(...roseEW);
  }
}

// =====================================================================
//  17. Candelabro de pared y columnas como apoyo
// =====================================================================
// Al poner el candelabro en un lateral (muro o columna) sale esta versión con brazo; al romperla da el candelabro.
MED7.wallCandelabra = defineWallThing('Candelabro', BLOCKS[MED7.candelabra].tex[0],
  [[7, 8, 8, 9, 13, 10], [6, 3, 0, 10, 11, 1], [7, 6, 1, 9, 7, 9], [3, 7, 8, 13, 8, 10], [3, 8, 8, 5, 12, 10], [11, 8, 8, 13, 12, 10]],
  { light: 14, emitter: 'candle', flameBoxes: [0, 4, 5], sound: 'metal', item: MED7.candelabra });
BLOCKS[MED7.candelabra].place = (c) => (c.n[1] === 0 ? MED7.wallCandelabra + dirIndex(-c.n[0], -c.n[2]) : MED7.candelabra);
// Columnas y postes no son bloques enteros, pero sí sirven de apoyo a antorchas, escaleras de mano, botones, palancas y cuadros.
for (const id of [GOTH7.colBase, GOTH7.colShaft, GOTH7.colCapital, ...GOTH7.columns, ...TUFF7.items.slice(0, 3), MED7.post]) BLOCKS[id].support = true;

// =====================================================================
//  18. Puertas apiladas: texturas para que varias puertas una encima de otra parezcan una sola alta.
//  bottom = la de abajo con pomo y sin marco arriba; middle = lisa, sin pomo ni marcos arriba y abajo;
//  top = la de arriba con ventanas y sin marco abajo.
// =====================================================================
{
  const made = new Map();
  // Copia la casilla src; open: 1 = sin marco arriba (filas 0-1), 2 = sin marco abajo (14-15). knob: tapar el pomo.
  const variant = (src, open, knob) => newTile((a, t) => {
    a.copyTile(t, src);
    // El pomo está en (12, 2) y (12, 3): se tapa con el píxel de al lado.
    if (knob) for (const y of [2, 3]) { const c = a.getPx(src, 11, y); a.px(t, 12, y, c, c[3]); }
    const row = (dy, sy) => { for (let x = 0; x < 16; x++) { const c = a.getPx(t, x, sy); a.px(t, x, dy, c, c[3]); } };
    if (open & 1) { row(0, 2); row(1, 3); if (!knob) for (const y of [0, 1]) { const c = a.getPx(t, 11, y); a.px(t, 12, y, c, c[3]); } }
    if (open & 2) { row(14, 13); row(15, 13); }
  });
  for (const d of BLOCKS) {
    if (!d || !d.door) continue;
    const low = d.door.upper ? BLOCKS[d.id - 8].tex[0] : d.tex[0], up = d.door.upper ? d.tex[0] : BLOCKS[d.id + 8].tex[0];
    if (!made.has(low)) made.set(low, { bottom: variant(low, 1, false), middle: variant(low, 3, true), top: variant(up, 2, false) });
    const v = made.get(low);
    d.stackTex = { bottom: Array(6).fill(v.bottom), middle: Array(6).fill(v.middle), top: Array(6).fill(v.top) };
  }
}

// =====================================================================
//  19. Más banderas: ondeantes con mástil, banderines triangulares, guirnalda y banderas grandes
// =====================================================================
const FLAG7 = { waving: [], pennants: [], big: [] };
{
  const gold = [225, 185, 60], pole = [96, 70, 44];
  // Desplazamiento de textura de una caja girada como sus caras (vector, sin la traslación de rot16).
  const rotVec = (o, d) => [[o[0], o[1], o[2]], [-o[2], o[1], o[0]], [-o[0], o[1], -o[2]], [o[2], o[1], -o[0]]][d];
  // Bandera ondeante con mástil: tela de 12/16 de largo que sale del mástil hacia un lado. La tela usa
  // las columnas 2-13 de la casilla y el mástil las de los bordes (0-1 y 14-15), que se pintan de madera.
  // Va en 4 franjas para que el sombreador la ondule (más cuanto más lejos del mástil).
  const flagBoxes = [[[7, 0, 7, 9, 16, 9], [-7, 0, -7]], ...[0, 1, 2, 3].map((k) => [[9 + 3 * k, 7, 7.5, 12 + 3 * k, 16, 8.5], [7, 0, 0]])];
  for (let i = 0; i < 16; i++) {
    const c = CONCRETE_COLORS[i];
    const t = newTile((a, tt) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        let col;
        if (x < 2 || x > 13) col = a.vary(x === 0 || x === 15 ? a.sh(pole, 0.8) : pole, 0.08);
        else if (y > 9) col = [0, 0, 0];
        else {
          col = a.vary(c, 0.05);
          if (y === 4 || y === 5) col = a.mix(c, [255, 255, 255], 0.55);
          if (Math.abs(x - 5) + Math.abs(y - 4.5) < 2.6) col = gold;
          if (y === 0 || y === 9) col = a.sh(c, 0.75);
        }
        a.px(tt, x, y, col, col[0] === 0 && col[1] === 0 && col[2] === 0 ? 0 : 255);
      }
    });
    const base = newIds(4);
    for (let d = 0; d < 4; d++) {
      defBlock(base + d, 'Bandera ondeante ' + CONCRETE_NAMES[i], t, {
        shape: 'boxes', boxes: flagBoxes.map(([b, o]) => box(rot16(b, d), rotVec(o, d))), solid: false, opaque: false, blocksLight: false, cullSelf: false,
        item: base, sound: 'cloth',
        // Ondeo: eje a lo largo de la tela (0 = x, 2 = z), borde del mástil en el bloque y hacia qué lado sale la tela.
        wave: { along: d % 2 === 0 ? 0 : 2, pole: d < 2 ? 9 / 16 : 7 / 16, dir: d < 2 ? 1 : -1, len: 12 / 16 },
        place: (cc) => base + (dirFromLook(cc.look.x, cc.look.z) + 2) % 4,
        // Mástil apoyado: necesita suelo debajo (o otra bandera igual, para hacer mástiles altos).
        canStay: (get, x, y, z, id) => { const b = get(x, y - 1, z); return !!BLOCKS[b].solid || (b >= base && b < base + 4); },
        rotate: (id) => base + ((id - base + 1) % 4),
      });
    }
    BLOCKS[base].itemBoxes = BLOCKS[base].boxes;
    FLAG7.waving.push(base);
  }
  // Banderín triangular de pared, con una barra arriba.
  for (let i = 0; i < 16; i++) {
    const c = CONCRETE_COLORS[i];
    const t = newTile((a, tt) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const half = 6.5 * (1 - (y - 1) / 15);
        if (y === 0) { a.px(tt, x, y, a.vary(pole, 0.08)); continue; }
        if (Math.abs(x - 7.5) > half) { a.px(tt, x, y, [0, 0, 0], 0); continue; }
        let col = a.vary(c, 0.05);
        if (y === 3 || y === 4) col = gold;
        if (Math.abs(x - 7.5) > half - 1) col = a.sh(c, 0.75);
        a.px(tt, x, y, col);
      }
    });
    FLAG7.pennants.push(defineWallThing('Banderín ' + CONCRETE_NAMES[i], t, [[1, 0, 0, 15, 16, 1], [0, 15, 0, 16, 16, 2]], { sound: 'cloth' }));
  }
  // Guirnalda de banderines de colores: una cuerda con tres banderines; puestas en fila se empalman.
  const tGarland = newTile((a, tt) => {
    const cols = [[200, 40, 40], [230, 190, 40], [40, 90, 200]];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const k = Math.min(2, Math.floor(x / 5.34)), cx = k * 5.34 + 2.67;
      if (y === 1) a.px(tt, x, y, [70, 60, 50]);
      else if (y >= 2 && y <= 9 && Math.abs(x + 0.5 - cx) < 2.6 * (1 - (y - 2) / 8)) a.px(tt, x, y, a.vary(cols[k], 0.06));
      else a.px(tt, x, y, [0, 0, 0], 0);
    }
  });
  FLAG7.garland = defineFacingShape('Guirnalda de banderines', tGarland, [[0, 6, 7.5, 16, 15, 8.5]], { solid: false, sound: 'cloth' });
  // Bandera grande: dos bloques de alto colgada en la pared, con barra dorada, emblema y cola de golondrina.
  // Se coloca de una vez (la pieza de abajo va debajo, como las puertas) y si se quita una se quita entera.
  for (let i = 0; i < 16; i++) {
    const c = CONCRETE_COLORS[i];
    const paint = (lower) => (a, tt) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const Y = y + (lower ? 16 : 0);
        let col = a.vary(c, 0.05), al = 255;
        if (Y < 2) col = a.vary(gold, 0.08);
        else if (x === 1 || x === 14) col = gold;
        else if (Y === 4 || Y === 5) col = a.sh(c, 0.7);
        else if (Math.abs(x - 7.5) + Math.abs(Y - 14) < 5 && !(Math.abs(x - 7.5) + Math.abs(Y - 14) < 3)) col = gold;
        else if (Math.abs(x - 7.5) < 1 && Math.abs(Y - 14) < 1.5) col = gold;
        if (Y > 25 && Math.abs(x - 7.5) < (Y - 25) * 1.2) al = 0;
        a.px(tt, x, y, col, al);
      }
    };
    let top, low;
    const wallOk = (get, x, y, z, d) => { const [dx, dz] = DIR_XZ[d]; return BLOCKS[get(x + dx, y, z + dz)].solid; };
    top = defineWallThing('Bandera grande ' + CONCRETE_NAMES[i], newTile(paint(false)), [[1, 0, 0, 15, 16, 1], [0, 14, 0, 16, 16, 2]], {
      sound: 'cloth', canStay: (get, x, y, z, id) => wallOk(get, x, y, z, id - top) && get(x, y - 1, z) === low + (id - top) });
    low = defineWallThing('Bandera grande ' + CONCRETE_NAMES[i], newTile(paint(true)), [[1, 0, 0, 15, 16, 1]], {
      sound: 'cloth', item: top, canStay: (get, x, y, z, id) => get(x, y + 1, z) === top + (id - low) });
    for (let d = 0; d < 4; d++) BLOCKS[top + d].tallLower = low - top;
    FLAG7.big.push(top);
  }
}

// =====================================================================
//  20. Banderas triangulares largas: gallardete con mástil (ondea) y pendón colgante de dos bloques
// =====================================================================
FLAG7.pennons = [];
FLAG7.longPennants = [];
{
  const gold = [225, 185, 60], pole = [96, 70, 44];
  // Desplazamiento de textura girado hacia d. En los ejes que el giro invierte (16 - coordenada) hay que
  // compensar la escala s para que cada punto de la tela siga tomando el mismo píxel.
  const flip = (o, s) => -o - 16 * (1 - s) / s;
  const rotOff = (o, s, d) => [[o[0], o[1], o[2]], [flip(o[2], s[2]), o[1], o[0]], [flip(o[0], s[0]), o[1], flip(o[2], s[2])], [o[2], o[1], flip(o[0], s[0])]][d];
  const rotScale = (s, d) => (d % 2 === 0 ? s : [s[2], s[1], s[0]]);
  // Caja en dieciseisavos con desplazamiento o y escala s de textura, girada hacia d.
  const pbox = (b, o, s, d) => ({ b: px16(rot16(b, d)), skip: -1, o: px16(rotOff(o, s, d)), s: rotScale(s, d) });
  // Gallardete: tela sin grosor de 32/16 (dos bloques) de largo y 7/16 de alto que se estrecha hasta la punta.
  // La casilla se estira a lo ancho (escala 1/2): filas 0-6 = tela, filas 7-15 = madera del mástil
  // (el mástil se estira a lo alto para usar solo esas filas).
  const parts = [[[7, 0, 7, 9, 16, 9], [0, 0, 0], [1, 0.5, 1]],
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => [[9 + 4 * k, 9, 8, 13 + 4 * k, 16, 8], [9, 0, 0], [0.5, 1, 1]])];
  // Cara por la que la tela se ve "del revés" en cada giro (-Z sin girar); lleva la casilla en espejo.
  const backFace = [5, 0, 4, 1];
  for (let i = 0; i < 16; i++) {
    const c = CONCRETE_COLORS[i];
    const cloth = (x, y) => {
      if (y > 6) return [a => a.vary(pole, 0.08), 255];
      const half = 3.5 * (1 - x / 16) + 0.3;
      if (Math.abs(y - 3) > half) return [() => [0, 0, 0], 0];
      if (x < 3 && Math.abs(y - 3) < 1.6) return [() => gold, 255];
      if (Math.abs(Math.abs(y - 3) - half) < 0.8) return [a => a.sh(c, 0.75), 255];
      return [a => a.vary(c, 0.05), 255];
    };
    const paint = (mirror) => (a, t) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const [f, al] = cloth(mirror ? 15 - x : x, y); a.px(t, x, y, f(a), al); }
    };
    const tFront = newTile(paint(false)), tBack = newTile(paint(true));
    const base = newIds(4);
    for (let d = 0; d < 4; d++) {
      defBlock(base + d, 'Gallardete ' + CONCRETE_NAMES[i], tFront, {
        shape: 'boxes', boxes: parts.map(([b, o, s]) => pbox(b, o, s, d)), solid: false, opaque: false, blocksLight: false, cullSelf: false,
        item: base, sound: 'cloth',
        wave: { along: d % 2 === 0 ? 0 : 2, pole: d < 2 ? 9 / 16 : 7 / 16, dir: d < 2 ? 1 : -1, len: 2 },
        place: (cc) => base + (dirFromLook(cc.look.x, cc.look.z) + 2) % 4,
        // Mástil apoyado: necesita suelo debajo (o otra bandera igual, para hacer mástiles altos).
        canStay: (get, x, y, z, id) => { const b = get(x, y - 1, z); return !!BLOCKS[b].solid || (b >= base && b < base + 4); },
        rotate: (id) => base + ((id - base + 1) % 4),
      });
      BLOCKS[base + d].tex[backFace[d]] = tBack;
    }
    BLOCKS[base].itemBoxes = BLOCKS[base].boxes.slice(0, 4); // en el menú, el mástil y el principio de la tela
    FLAG7.pennons.push(base);
  }
  // Pendón triangular largo: cuelga de la pared, dos bloques de alto, y se estrecha hacia abajo hasta la punta.
  for (let i = 0; i < 16; i++) {
    const c = CONCRETE_COLORS[i];
    const paint = (lower) => (a, tt) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const Y = y + (lower ? 16 : 0), half = 6.5 * (1 - (Y - 1) / 31), dx = Math.abs(x - 7.5);
        let col = a.vary(c, 0.05), al = 255;
        if (Y < 2) col = a.vary(gold, 0.08);
        else if (dx > half) al = 0;
        else if (dx > half - 1) col = gold;
        else if (Math.hypot(x - 7.5, Y - 9) < 2.5) col = gold;
        else if (Y === 15 || Y === 16) col = a.sh(c, 0.7);
        a.px(tt, x, y, col, al);
      }
    };
    let top, low;
    const wallOk = (get, x, y, z, d) => { const [dx, dz] = DIR_XZ[d]; return BLOCKS[get(x + dx, y, z + dz)].solid; };
    top = defineWallThing('Pendón triangular ' + CONCRETE_NAMES[i], newTile(paint(false)), [[1, 0, 0, 15, 16, 1], [0, 14, 0, 16, 16, 2]], {
      sound: 'cloth', canStay: (get, x, y, z, id) => wallOk(get, x, y, z, id - top) && get(x, y - 1, z) === low + (id - top) });
    low = defineWallThing('Pendón triangular ' + CONCRETE_NAMES[i], newTile(paint(true)), [[1, 0, 0, 15, 16, 1]], {
      sound: 'cloth', item: top, canStay: (get, x, y, z, id) => get(x, y + 1, z) === top + (id - low) });
    for (let d = 0; d < 4; d++) BLOCKS[top + d].tallLower = low - top;
    FLAG7.longPennants.push(top);
  }
}

// =====================================================================
//  Menú de bloques: pestañas nuevas y lo nuevo en las de siempre
// =====================================================================
{
  const tab = (name) => INVENTORY_TABS.find((t) => t.name === name).items;
  const fam = (k) => FAM7[k];
  tab('Construcción').push(
    MAT7.smoothStone, MAT7.chiseledStone, MAT7.crackedStone, MAT7.cobbledDeep, MAT7.deepTiles,
    MAT7.redSand, MAT7.redSandstone, MAT7.cutRedSandstone, MAT7.chiseledRedSandstone, MAT7.cutSandstone, MAT7.chiseledSandstone,
    MAT7.smoothQuartz, MAT7.quartzBricks, MAT7.quartzPillar, MAT7.prismarineBricks, MAT7.darkPrismarine,
    MAT7.endStone, MAT7.endBricks, MAT7.purpur, MAT7.purpurPillar, MAT7.netherrack, MAT7.redNetherBricks, MAT7.magma, MAT7.soulSand,
    MAT7.amethyst, MAT7.packedIce, MAT7.blueIce, MAT7.packedMud, MAT7.dripstone, MAT7.marble, MAT7.blackMarble, MAT7.marbleBricks,
    MAT7.coalBlock, MAT7.netherite, MAT7.steelBlock, MAT7.bronze, ...range(MAT7.cutCopper, 4),
    MAT7.bambooPlanks, MAT7.bambooMosaic, MAT7.bambooBlock, MAT7.crimsonPlanks, MAT7.crimsonStem, MAT7.warpedPlanks, MAT7.warpedStem,
    ...Object.values(MAT7.stripped), MAT7.frosted, MAT7.darkGlass, MAT7.glassBricks, ...SHAPE7.windows);
  tab('Con forma').push(
    ...['smoothStone', 'stone', 'cobbledDeep', 'deepTiles', 'granite', 'diorite', 'andesite', 'blackstone', 'redSandstone', 'sandstone',
      'quartz', 'prismarine', 'darkPrismarine', 'endBricks', 'purpur', 'redNether', 'marble', 'marbleBricks', 'blackMarble', 'cinder',
      'cutCopper', 'bamboo', 'bambooMosaic', 'crimson', 'warped', 'oakStripped'].flatMap((k) => [fam(k).stairs, fam(k).slab]),
    ...Object.values(FAM7).filter((f) => f && f.wall).map((f) => f.wall), ...WALLS7,
    ...SHAPE7.fences, SHAPE7.railing, SHAPE7.railingBlack, ...SHAPE7.gates, ...SHAPE7.trapdoors, SHAPE7.ironTrapdoor,
    ...SHAPE7.doors, SHAPE7.ironDoor, SHAPE7.glassDoor, ...PORTCULLIS7, ...SHAPE7.windowPanes, SHAPE7.chain);
  tab('Colores').push(...range(MAT7.glazed, 16), ...range(MAT7.neon, 16), ...FAM7.concrete.flatMap((f) => [f.stairs, f.slab]));
  INVENTORY_TABS.push({ name: 'Ciudad', items: [
    MAT7.asphalt, MAT7.asphaltYellow, MAT7.asphaltWhite, MAT7.asphaltCross, MAT7.sidewalk, MAT7.curb, MAT7.cinder,
    fam('asphalt').slab, fam('sidewalk').slab, fam('sidewalk').stairs,
    MAT7.plasterWhite, MAT7.plasterCream, MAT7.plasterOchre, MAT7.plasterPink, MAT7.plasterBlue, MAT7.plasterGray,
    fam('plasterWhite').stairs, fam('plasterWhite').slab, fam('plasterCream').stairs, fam('plasterCream').slab,
    MAT7.roofRed, MAT7.roofGray, MAT7.roofBrown, MAT7.roofGreen, MAT7.thatch,
    ...['roofRed', 'roofGray', 'roofBrown', 'roofGreen', 'thatch', 'corrugated'].flatMap((k) => [fam(k).stairs, fam(k).slab]),
    MAT7.corrugated, MAT7.steelPlate, MAT7.rusty, MAT7.checker, MAT7.bathTiles, MAT7.blueTiles, MAT7.greenTiles, MAT7.terracottaTiles,
    MAT7.marbleTiles, MAT7.parquet, MAT7.parquetDark, fam('parquet').slab,
    ...ELEVATOR7, LIGHT7.post, LIGHT7.streetLamp, FURN7.bin, FURN7.bollard, FURN7.hedge, ...FURN7.planters, ...FURN7.benches.slice(0, 2),
    SHAPE7.railing, SHAPE7.railingBlack, SHAPE7.glassDoor, MIRROR.blue, MIRROR.silver, ...SHAPE7.windowPanes,
  ] });
  INVENTORY_TABS.push({ name: 'Muebles', items: [
    ...FURN7.chairs, ...FURN7.tables, FURN7.roundTable, ...FURN7.stools, ...FURN7.benches, ...FURN7.sofa, ...FURN7.shelves,
    FURN7.wardrobe, FURN7.wardrobeDark, FURN7.drawers, FURN7.counter, FURN7.sink, FURN7.stove, FURN7.oven, FURN7.fridge, FURN7.washer, FURN7.tv,
    FURN7.toilet, FURN7.basin, FURN7.bathtub, FURN7.barrel, FURN7.crate, FURN7.anvil, FURN7.cauldron,
    LIGHT7.ceiling, LIGHT7.ceilingSmall, LIGHT7.pendant, LIGHT7.floorLamp, LIGHT7.tableLamp, LIGHT7.wall, LIGHT7.soulLantern, SHAPE7.chain,
    ...FURN7.curtains,
  ] });
  INVENTORY_TABS.push({ name: 'Energía', items: [
    DECOR2.lever, DECOR2.buttonStone, DECOR2.buttonWood, POWER7.plateStone, POWER7.plateWood, POWER7.plateIron,
    POWER7.sensorNight, POWER7.sensorDay, POWER7.block, POWER7.wire, ...ELEVATOR7,
    DECOR2.lamp, ...LIGHT7.lamps, SHAPE7.ironDoor, SHAPE7.ironTrapdoor, ...PORTCULLIS7, LIGHT7.post, LIGHT7.streetLamp,
  ] });
}

{
  const tab = (name) => INVENTORY_TABS.find((t) => t.name === name).items;
  tab('Adornos').push(ART7.small, ART7.big, ...MED7.banners.slice(0, 4), ...MED7.shields);
  tab('Naturaleza').push(...NAT7.flowers, NAT7.sunflower, NAT7.berryBush, NAT7.reeds, NAT7.wheat, NAT7.bigFern, NAT7.deadLeaves,
    NAT7.path, NAT7.coarseDirt, NAT7.pebbles, NAT7.boulder, NAT7.fallenLog, NAT7.stump, NAT7.bush, NAT7.vines, NAT7.hangingMoss,
    NAT7.mushroomRed, NAT7.mushroomBrown, NAT7.mushroomStem, NAT7.beehive, NAT7.honey, MED7.cobweb);
  tab('Con forma').push(...TUFF7.shaped, ...VSLAB7);
  tab('Muebles').push(MED7.chandelier, MED7.chandelierGold, MED7.candelabra, MED7.bigLantern, MED7.hangingLantern);
  INVENTORY_TABS.push({ name: 'Medieval', items: [
    ...MED7.timber, MED7.daub, MED7.ashlar, MED7.ashlarMossy, MED7.roughStone, MED7.cobblePath,
    MED7.famAshlar.stairs, MED7.famAshlar.slab, MED7.famAshlar.wall, MED7.famRough.stairs, MED7.famRough.slab, MED7.famRough.wall,
    MED7.famCobblePath.stairs, MED7.famCobblePath.slab, MED7.arrowSlit, MED7.merlon, MED7.post, MED7.beam, ...PORTCULLIS7,
    GOTH7.lime, GOTH7.limeSmooth, GOTH7.dark, GOTH7.famLime.stairs, GOTH7.famLime.slab, GOTH7.famLime.wall,
    GOTH7.famLimeSmooth.stairs, GOTH7.famLimeSmooth.slab, GOTH7.famDark.stairs, GOTH7.famDark.slab, GOTH7.famDark.wall,
    ...GOTH7.arches, GOTH7.colBase, GOTH7.colShaft, GOTH7.colCapital, ...GOTH7.columns, ...TUFF7.items, ...TUFF7.rose, ...TUFF7.shaped, GOTH7.pinnacle, GOTH7.spire, GOTH7.spireSlate, GOTH7.cross,
    GOTH7.gargoyle, GOTH7.rib, GOTH7.buttress, GOTH7.tracery, GOTH7.traceryGlass, ...GOTH7.rose, ...MED7.stainedWindows,
    ...MED7.banners, ...MED7.standing, ...FLAG7.waving, ...FLAG7.pennons, ...FLAG7.big, ...FLAG7.longPennants, ...FLAG7.pennants, FLAG7.garland, ...MED7.shields, MED7.weaponRack, MED7.armor, MED7.throne, MED7.lectern,
    MED7.brazier, MED7.poleTorch, MED7.chandelier, MED7.chandelierGold, MED7.candelabra, MED7.bigLantern, MED7.hangingLantern, B.LANTERN, B.TORCH,
    MED7.hay, MED7.sack, MED7.firewood, MED7.wheel, MED7.well, MED7.cart, ...MED7.awnings, MED7.rope, MED7.skull, MED7.cobweb,
    FURN7.barrel, FURN7.crate, FURN7.anvil, FURN7.cauldron, FURN7.oven, B.CAMPFIRE, ...SHAPE7.gates.slice(0, 3), SHAPE7.chain, ART7.small, ART7.big,
  ] });
}

// =====================================================================
//  Carteles nuevos (versión 8): placas de calle, de estancia y letreros luminosos
//  Mismo esquema que el cartel de madera: estado = lado hacia el que mira el texto (0-3) + 4 si va en la pared.
//  style: líneas, letras por línea, tamaño de la placa (en dieciseisavos), colores del texto y del borde.
// =====================================================================

const SIGN8 = { street: [], room: [], neon: [], all: [] };
{
  // Placa en la pared, centrada y de ancho w (dieciseisavos), pegada al lado d.
  const wallPlate = (d, t, y0, y1, w) => {
    const b = edgeBox(d, t, y0, y1), a = (1 - w) / 2;
    if (d === 0 || d === 2) { b[0] = a; b[3] = 1 - a; } else { b[2] = a; b[5] = 1 - a; }
    return b;
  };
  const defineSign = (name, tile, style) => {
    const base = newIds(8), S = 1 / 16;
    const w = style.w * S, ph = style.h * S, t = style.t * S, wy0 = style.wallY * S, py0 = style.postY * S;
    // Medidas para el texto (las usa game.js): centro y grosor de la placa en la pared y en el poste.
    Object.assign(style, { pw: w, ph, wallT: t, wallCy: wy0 + ph / 2, postT: t, postCy: py0 + ph / 2 });
    for (let s = 0; s < 8; s++) {
      const front = s & 3, wall = s >= 4;
      let boxes;
      if (wall) boxes = [{ b: wallPlate((front + 2) % 4, t, wy0, wy0 + ph, w), skip: -1 }];
      else {
        const a = (1 - w) / 2, c0 = 0.5 - t / 2, c1 = 0.5 + t / 2;
        boxes = [{ b: front % 2 === 0 ? [a, py0, c0, 1 - a, py0 + ph, c1] : [c0, py0, a, c1, py0 + ph, 1 - a], skip: -1 },
          { b: [7 * S, 0, 7 * S, 9 * S, py0, 9 * S], skip: -1, o: null }];
      }
      defBlock(base + s, name, s < 4 && style.postTile ? { side: tile, top: tile, bottom: tile } : tile, {
        shape: 'boxes', boxes, solid: false, opaque: false, blocksLight: false, cullSelf: false,
        item: base, interact: 'sign', sign: { front, wall, style }, sound: style.sound || 'metal', light: style.light || 0, lightColor: style.lightColor || 0,
        place: (c) => {
          if (c.n[1] === 1) return base + (dirFromLook(c.look.x, c.look.z) + 2) % 4;
          if (c.n[1] === 0) return base + 4 + dirIndex(c.n[0], c.n[2]);
          return null;
        },
        canStay: (get, x, y, z, id) => {
          const st = id - base;
          if (st < 4) return solidBelow(get, x, y, z);
          const [dx, dz] = DIR_XZ[((st & 3) + 2) % 4];
          return opaqueAt(get, x + dx, y, z + dz);
        },
        rotate: (id) => { const st = id - base; return base + (st & 4) + ((st & 3) + 1) % 4; },
      });
    }
    SIGN8.all.push(base);
    return base;
  };
  const plain = (c, v = 0.03) => newTile((a, t) => a.fill(t, c, v));
  // Placas de calle: hasta 2 líneas, con borde; en el poste se leen por los dos lados.
  for (const [name, bg, fg] of [['azul', [30, 70, 160], '#ffffff'], ['verde', [30, 110, 60], '#ffffff'],
    ['granate', [120, 30, 40], '#ffffff'], ['blanca', [236, 236, 230], '#1d2a5a']]) {
    SIGN8.street.push(defineSign('Placa de calle ' + name, plain(bg), {
      lines: 2, maxLen: 24, w: 16, h: 7, t: 1, wallY: 5, postY: 9, color: fg, border: fg, twoSided: true, merge: true, sound: 'metal' }));
  }
  // Placas de estancia: pequeñas, para puertas y habitaciones.
  for (const [name, bg, fg, border] of [['blanca', [240, 240, 236], '#2a2a2a', '#9a9a9a'], ['dorada', [200, 160, 60], '#3a2508', '#7a5a18'],
    ['negra', [30, 30, 32], '#f0f0f0', '#808080']]) {
    SIGN8.room.push(defineSign('Placa de estancia ' + name, plain(bg, 0.02), {
      lines: 2, maxLen: 18, w: 10, h: 4, t: 1, wallY: 8, postY: 11, color: fg, border, twoSided: true, sound: 'metal' }));
  }
  // Letreros luminosos: el texto brilla de noche y da algo de luz.
  for (const [name, fg, lc] of [['rojo', '#ff4a4a', 1], ['cian', '#45e8ff', 2], ['amarillo', '#ffd447', 3]]) {
    SIGN8.neon.push(defineSign('Letrero luminoso ' + name, plain([24, 24, 30], 0.04), {
      lines: 3, maxLen: 20, w: 16, h: 8, t: 2, wallY: 4, postY: 8, color: fg, border: fg, glow: true, light: 10, lightColor: lc, twoSided: true, merge: true, sound: 'glass' }));
  }
  INVENTORY_TABS.push({ name: 'Carteles', items: [DECOR2.sign, ...SIGN8.street, ...SIGN8.room, ...SIGN8.neon] });
  INVENTORY_TABS.find((t) => t.name === 'Adornos').items.push(...SIGN8.street, ...SIGN8.room, ...SIGN8.neon);
}

// =====================================================================
//  Huevos de animales (versión 8): clic derecho suelta el animal donde apuntas. No son bloques.
// =====================================================================
const EGG8 = [];
{
  const eggs = [['cow', 'vaca', [80, 55, 35], [235, 235, 230]], ['pig', 'cerdo', [240, 165, 165], [220, 130, 135]],
    ['sheep', 'oveja', [238, 238, 232], [200, 190, 180]], ['chicken', 'gallina', [245, 245, 245], [240, 180, 40]],
    ['fish', 'pez', [120, 140, 150], [200, 205, 200]], ['tropicalFish', 'pez tropical', [240, 120, 30], [250, 250, 245]],
    ['villager', 'aldeano', [110, 80, 55], [190, 140, 110]]];
  for (const [type, name, base, spot] of eggs) {
    const t = newTile((a, tt) => {
      a.blank(tt);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const dx = (x - 7.5) / 5.2, dy = (y - 8.5) / 6.8 + (y < 8.5 ? 0.12 * (8.5 - y) / 6.8 : 0);
        if (dx * dx + dy * dy > 1) continue;
        const sp = ((x * 7 + y * 13) % 11 === 0) || ((x * 5 + y * 3) % 17 === 0);
        a.px(tt, x, y, sp ? spot : a.sh(base, 1 - 0.25 * Math.max(0, dx + dy * 0.5)));
      }
    });
    const id = newIds(1);
    defBlock(id, 'Huevo de ' + name, t, { shape: 'cross', solid: false, opaque: false, blocksLight: false, flatIcon: true, spawnMob: type, sound: 'cloth' });
    EGG8.push(id);
  }
  INVENTORY_TABS.push({ name: 'Animales', items: EGG8.slice() });
}

// Campana del pueblo (versión 8): al ponerla, ahí queda un pueblo con nombre (mapa, aldeanos).
const BELL8 = newIds(1);
{
  const tBell = newTile((a, t) => a.metal(t, [215, 175, 55]));
  defBlock(BELL8, 'Campana del pueblo', tBell, {
    shape: 'boxes', boxes: [box([0, 0, 7, 2, 15, 9]), box([14, 0, 7, 16, 15, 9]), box([0, 13, 7, 16, 15, 9]),
      box([7, 11, 7, 9, 13, 9]), box([6, 9, 6, 10, 11, 10]), box([5, 3, 5, 11, 9, 11]), box([4, 2, 4, 12, 3, 12])],
    solid: true, opaque: false, blocksLight: false, cullSelf: false, interact: 'bell', villageBell: true, sound: 'metal',
    canStay: (get, x, y, z) => solidBelow(get, x, y, z),
  });
  INVENTORY_TABS.find((t) => t.name === 'Animales').items.push(BELL8);
}

// Fuentes (versión 8): surtidores que lanzan agua en arco y cascadas de agua que no se extiende.
const FOUNT8 = {};
// Gota de agua para las partículas de los surtidores y cascadas.
const T_DROP = newTile((a, t) => {
  a.blank(t);
  for (let y = 4; y < 12; y++) for (let x = 5; x < 11; x++) { const r = Math.hypot(x - 7.5, y - 8); if (r < 3.2) a.px(t, x, y, r < 1.2 ? [235, 245, 255] : [120, 170, 240], 230); }
});
{
  const tNozzle = newTile((a, t) => { a.fill(t, [150, 150, 155], 0.06); for (let x = 6; x < 10; x++) for (let y = 6; y < 10; y++) a.px(t, x, y, [60, 70, 90]); });
  FOUNT8.jet = cube('Surtidor de fuente', tNozzle, { shape: 'boxes', boxes: [box([5, 0, 5, 11, 2, 11]), box([6, 2, 6, 10, 4, 10])], opaque: false, blocksLight: false, cullSelf: false, emitter: 'fountain', jet: 4.8, sound: 'stone' });
  FOUNT8.jetTall = cube('Surtidor de fuente alto', tNozzle, { shape: 'boxes', boxes: [box([5, 0, 5, 11, 2, 11]), box([6, 2, 6, 10, 4, 10])], opaque: false, blocksLight: false, cullSelf: false, emitter: 'fountain', jet: 7.5, sound: 'stone' });
  // Cascadas: se ven como agua que cae, pero no son agua (no corren ni inundan) y se pueden atravesar.
  const fall = { solid: false, opaque: false, blocksLight: false, cullSelf: true, transparent: true, animated: true, emitter: 'waterfall', noWet: true, sound: 'grass' };
  FOUNT8.fall = cube('Cascada', T_WATER_ANIM, Object.assign({ shape: 'boxes', boxes: [box([0, 0, 0, 16, 16, 16])] }, fall));
  FOUNT8.stream = cube('Chorro de agua', T_WATER_ANIM, Object.assign({ shape: 'boxes', boxes: [box([6, 0, 6, 10, 16, 10])] }, fall));
  INVENTORY_TABS.find((t) => t.name === 'Adornos').items.push(FOUNT8.jet, FOUNT8.jetTall, FOUNT8.fall, FOUNT8.stream);
}

// =====================================================================
//  Librerías y estudio (versión 8): librerías variadas y muebles de lectura (pestaña Interiores)
// =====================================================================
const LIB8 = { shelves: [], styles: [], half: [], stacks: [], desks: [] };
{
  const DARK = [38, 28, 18];
  // Librería: marco de tablones de la madera "wood" y dos baldas (filas 2-6 y 9-13) que rellena "row".
  const shelfTile = (wood, row) => newTile((a, t) => {
    a.planks(t, wood);
    for (const [y0, y1] of [[2, 6], [9, 13]]) {
      for (let y = y0; y <= y1; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(DARK, 0.1));
      row(a, t, y0, y1);
    }
  });
  const pickR = (a, list) => list[Math.floor(a.rand() * list.length) % list.length];
  // Libros de pie de ancho w desde x, con alto según "gap" (huecos arriba), color c.
  const book = (a, t, x, w, y0, y1, c, gap = 0, band) => {
    for (let y = y0 + gap; y <= y1; y++) for (let xx = x; xx < x + w && xx < 16; xx++) {
      let col = a.sh(c, xx === x + w - 1 && w > 1 ? 0.78 : 1);
      if (band && (y === y0 + gap + 1 || y === y1 - 1)) col = band;
      a.px(t, xx, y, a.vary(col, 0.06));
    }
  };
  const ROWS = {
    clasica: (a, t, y0, y1) => { const cs = [[150, 30, 30], [40, 60, 150], [40, 110, 40], [130, 90, 30], [110, 40, 120], [170, 140, 50]];
      for (let x = 0; x < 16; x += 2) book(a, t, x, 2, y0, y1, pickR(a, cs), a.rand() < 0.35 ? 1 : 0); },
    antigua: (a, t, y0, y1) => { const cs = [[95, 45, 25], [70, 30, 25], [40, 55, 35], [110, 70, 35], [60, 35, 30]];
      for (let x = 0; x < 16; x += 2) book(a, t, x, 2, y0, y1, pickR(a, cs), a.rand() < 0.25 ? 1 : 0, [200, 165, 70]); },
    desordenada: (a, t, y0, y1) => { const cs = [[170, 50, 40], [50, 80, 160], [60, 130, 60], [200, 170, 60], [140, 70, 150], [210, 210, 200]];
      let x = 0;
      while (x < 16) {
        const r = a.rand();
        if (r < 0.15) { x += 1; continue; } // hueco
        if (r < 0.3 && x < 12) { // libros tumbados uno encima de otro
          for (let k = 0; k < 2; k++) { const c = pickR(a, cs); for (let xx = x; xx < x + 4; xx++) a.px(t, xx, y1 - k, a.vary(c, 0.06)); }
          x += 4; continue;
        }
        if (r < 0.45 && x < 14) { // libro inclinado
          const c = pickR(a, cs);
          for (let y = y0 + 1; y <= y1; y++) { const dx = Math.floor((y1 - y) / 2); for (let k = 0; k < 2; k++) if (x + dx + k < 16) a.px(t, x + dx + k, y, a.vary(c, 0.06)); }
          x += 3; continue;
        }
        const w = 1 + Math.floor(a.rand() * 2);
        book(a, t, x, w, y0, y1, pickR(a, cs), Math.floor(a.rand() * 2)); x += w;
      } },
    pergaminos: (a, t, y0, y1) => { // rollos vistos de frente: círculos claros con el centro oscuro
      for (let cx = 1; cx < 16; cx += 3) for (const cy of [y0 + 1, y1 - 1]) {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (cx + dx < 16) a.px(t, cx + dx, cy + dy, a.vary(Math.abs(dx) + Math.abs(dy) === 0 ? [150, 120, 80] : [228, 210, 165], 0.05));
      } },
    frascos: (a, t, y0, y1) => { const cs = [[200, 40, 40], [50, 170, 70], [60, 100, 220], [160, 60, 190], [230, 190, 50]];
      for (let x = 0; x < 15; x += 3) { const c = pickR(a, cs), h = a.rand() < 0.5 ? 0 : 1;
        for (let y = y0 + 2 + h; y <= y1; y++) for (let xx = x; xx < x + 2; xx++) a.px(t, xx, y, a.vary(c, 0.08));
        a.px(t, x, y0 + 1 + h, [190, 200, 210]); a.px(t, x + 1, y0 + 1 + h, [150, 110, 70]); // cuello y tapón
        a.px(t, x, y0 + 3 + h, a.mix(c, [255, 255, 255], 0.6)); } },
    adornos: (a, t, y0, y1) => {
      for (let x = 0; x < 6; x += 2) book(a, t, x, 2, y0, y1, pickR(a, [[150, 30, 30], [40, 60, 150], [130, 90, 30]]), 0);
      for (let y = y0 + 1; y <= y1; y++) for (let x = 7; x < 10; x++) a.px(t, x, y, a.vary(y === y0 + 1 ? [70, 110, 180] : [50, 90, 160], 0.05)); // jarrón
      for (let x = 11; x < 15; x++) { a.px(t, x, y1, [120, 70, 45]); a.px(t, x, y1 - 1, [120, 70, 45]); }
      for (let y = y0; y < y1 - 1; y++) for (let x = 11; x < 15; x++) if (a.rand() < 0.6) a.px(t, x, y, a.vary([60, 140, 50], 0.15)); }, // planta
    colores: (a, t, y0, y1) => { const cs = [[230, 70, 60], [250, 170, 40], [250, 220, 70], [90, 190, 90], [60, 160, 220], [140, 100, 220], [240, 120, 170]];
      let i = Math.floor(a.rand() * 7); for (let x = 0; x < 16; x += 2) book(a, t, x, 2, y0, y1, cs[i++ % cs.length], 0); },
    archivador: (a, t, y0, y1) => { const cs = [[40, 70, 140], [150, 40, 40], [40, 40, 45], [60, 120, 70]];
      for (let x = 0; x < 16; x += 3) { const c = pickR(a, cs); book(a, t, x, 3, y0, y1, c, 0); a.px(t, x + 1, y0 + 1, [240, 240, 235]); a.px(t, x + 1, y0 + 2, [240, 240, 235]); a.px(t, x + 1, y1 - 1, [200, 200, 205]); } },
    vacia: (a, t, y0, y1) => { if (a.rand() < 0.6) book(a, t, 2 + Math.floor(a.rand() * 10), 2, y0, y1, [120, 80, 40], 1);
      for (let x = 0; x < 16; x++) if (a.rand() < 0.15) a.px(t, x, y1, [70, 60, 50]); },
    brujo: (a, t, y0, y1) => {
      for (let x = 0; x < 4; x += 2) book(a, t, x, 2, y0, y1, pickR(a, [[60, 30, 70], [30, 30, 35], [80, 20, 20]]), 1);
      for (let y = y0 + 2; y <= y1; y++) a.px(t, 6, y, [235, 230, 210]); a.px(t, 6, y0 + 1, [255, 190, 60]); // vela
      for (let y = y1 - 2; y <= y1; y++) for (let x = 9; x < 13; x++) a.px(t, x, y, [225, 220, 205]); a.px(t, 10, y1 - 1, [30, 30, 30]); a.px(t, 12, y1 - 1, [30, 30, 30]); // calavera
      a.px(t, 15, y0, [220, 220, 225]); a.px(t, 14, y0, [200, 200, 205]); a.px(t, 15, y0 + 1, [200, 200, 205]); }, // telaraña
  };
  const WOODS = [['roble', [158, 128, 78], T.PLANKS], ['abeto', [110, 80, 50], T.SPRUCE_PLANKS], ['abedul', [200, 182, 125], T.BIRCH_PLANKS],
    ['roble oscuro', [80, 52, 28], sideTex(WOOD.darkOak.planks)], ['cerezo', [222, 160, 158], sideTex(WOOD.cherry.planks)],
    ['acacia', [170, 92, 52], sideTex(WOOD.acacia.planks)], ['mangle', [118, 52, 46], sideTex(WOOD.mangrove.planks)], ['jungla', [160, 115, 80], sideTex(WOOD.jungle.planks)]];
  const shelfBlock = (name, wood, planksTex, row) => cube(name, { side: shelfTile(wood, row), top: planksTex, bottom: planksTex }, { sound: 'wood' });
  for (const [n, col, pl] of WOODS) LIB8.shelves.push(shelfBlock('Librería de ' + n, col, pl, ROWS.clasica));
  const oak = WOODS[0], dark = WOODS[3];
  for (const [n, key, w] of [['Librería antigua', 'antigua', dark], ['Librería desordenada', 'desordenada', oak], ['Librería con pergaminos', 'pergaminos', oak],
    ['Librería con frascos', 'frascos', dark], ['Librería con adornos', 'adornos', oak], ['Librería de colores', 'colores', WOODS[2]],
    ['Archivador', 'archivador', [150, 150, 155]], ['Librería casi vacía', 'vacia', oak], ['Librería de brujo', 'brujo', dark]])
    LIB8.styles.push(shelfBlock(n, w[1] || w, w[2] || T.IRON_BLOCK, ROWS[key]));
  // Media librería: de media altura (encima se pueden poner cosas).
  for (const [n, col, pl] of [oak, dark]) {
    LIB8.half.push(cube('Media librería de ' + n, { side: shelfTile(col, ROWS.clasica), top: pl, bottom: pl },
      { shape: 'boxes', boxes: [box([0, 0, 0, 16, 8, 16])], opaque: false, cullSelf: false, sound: 'wood' }));
  }
  // Pilas de libros: cada libro es una caja y toma su franja de color de la casilla (2 filas por libro).
  const stackTile = (cols) => newTile((a, t) => {
    a.blank(t);
    for (let k = 0; k < 8; k++) { const c = cols[k % cols.length], y = 15 - k * 2;
      for (let x = 0; x < 16; x++) { a.px(t, x, y, a.vary(c, 0.05)); a.px(t, x, y - 1, x === 0 || x === 15 ? a.sh(c, 0.8) : a.vary([235, 228, 205], 0.03)); } }
  });
  const stackBoxes = [box([3, 0, 3, 13, 2, 13]), box([4, 2, 4, 12, 4, 12]), box([3, 4, 4, 12, 6, 13]), box([5, 6, 5, 12, 8, 11])];
  for (const [n, cols] of [['rojos', [[150, 30, 30], [40, 60, 150], [170, 140, 50], [40, 110, 40]]], ['antiguos', [[95, 45, 25], [40, 55, 35], [110, 70, 35], [70, 30, 25]]], ['de colores', [[230, 70, 60], [60, 160, 220], [250, 200, 60], [140, 100, 220]]]])
    LIB8.stacks.push(cube('Pila de libros ' + n, stackTile(cols), { shape: 'boxes', boxes: stackBoxes, opaque: false, blocksLight: false, cullSelf: false, solid: false, sound: 'cloth', canStay: solidBelow }));
  // Libro abierto: hojas por arriba, tapas por los lados.
  const tPages = newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, x === 7 || x === 8 ? [200, 190, 165] : a.vary([240, 233, 210], 0.02));
    for (let y = 3; y < 13; y += 2) for (let x = 2; x < 14; x++) if (x !== 7 && x !== 8 && x !== 2 && x !== 13 && a.rand() < 0.8) a.px(t, x, y, [120, 115, 105]); });
  const tCover = newTile((a, t) => a.fill(t, [110, 40, 30], 0.06));
  LIB8.openBook = cube('Libro abierto', { side: tCover, top: tPages, bottom: tCover }, { shape: 'boxes', boxes: [box([2, 0, 4, 14, 1, 12])], opaque: false, blocksLight: false, cullSelf: false, solid: false, sound: 'cloth', canStay: solidBelow });
  // Globo terráqueo: mar con continentes, sobre un pie de madera.
  const tGlobe = newTile((a, t) => { a.fill(t, [50, 100, 190], 0.05); for (let k = 0; k < 5; k++) a.blob(t, 2 + Math.floor(a.rand() * 12), 2 + Math.floor(a.rand() * 12), 2 + Math.floor(a.rand() * 2), [70, 150, 70], 0.15); });
  LIB8.globe = cube('Globo terráqueo', tGlobe, { shape: 'boxes', opaque: false, blocksLight: false, cullSelf: false, sound: 'wood', canStay: solidBelow,
    boxes: [box([5, 0, 5, 11, 1, 11]), box([7, 1, 7, 9, 3, 9]), box([5, 3, 5, 11, 13, 11]), box([4, 4, 5, 12, 12, 11]), box([5, 4, 4, 11, 12, 12])] });
  // Escritorio: tablero, cajonera a un lado y patas al otro (mirando al norte).
  for (const [n, , pl] of [oak, dark])
    LIB8.desks.push(defineFacingShape('Escritorio de ' + n, pl, [[0, 14, 0, 16, 16, 16], [0, 0, 1, 6, 14, 15], [14, 0, 1, 16, 14, 3], [14, 0, 13, 16, 14, 15], [6, 6, 13, 14, 14, 15]], { sound: 'wood' }));
  // Lámpara de escritorio verde (da luz).
  const tLampG = newTile((a, t) => a.metal(t, [40, 120, 70]));
  LIB8.lamp = cube('Lámpara de escritorio', tLampG, { shape: 'boxes', opaque: false, blocksLight: false, cullSelf: false, solid: false, light: 11, sound: 'metal', canStay: solidBelow,
    boxes: [box([5, 0, 5, 11, 1, 11]), box([7, 1, 7, 9, 7, 9]), box([4, 7, 4, 12, 10, 12])] });
}

// =====================================================================
//  Medieval (versión 8): construcción, interiores, oficios y patio
// =====================================================================
const MED8 = { tapestries: [], baskets: [] };
{
  const P = (painter) => newTile(painter);
  const dark = [80, 52, 28], oakC = [158, 128, 78], iron = [55, 55, 60], straw = [205, 175, 85];
  const tDarkPl = P((a, t) => a.planks(t, dark));
  const tIron = P((a, t) => a.metal(t, [70, 70, 76]));
  const tStraw = P((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(pixNoise(x, y >> 1, 41) < 0.35 ? [170, 140, 60] : straw, 0.1)); });
  const deco = (boxes16, opts = {}) => Object.assign({ shape: 'boxes', boxes: boxes16.map((b) => box(b)), opaque: false, blocksLight: false, cullSelf: false }, opts);

  // ---- Construcción ----
  MED8.ivyAshlar = cube('Sillería con hiedra', P((a, t) => {
    a.copyTile(t, sideTex(MED7.ashlar));
    for (let k = 0; k < 6; k++) { let x = Math.floor(a.rand() * 16), y = 0; const len = 6 + Math.floor(a.rand() * 10);
      for (let s = 0; s < len && y < 16; s++) { a.px(t, x, y, a.vary([50, 110, 40], 0.2)); if (x < 15 && a.rand() < 0.5) a.px(t, x + 1, y, a.vary([70, 140, 50], 0.2)); y++; if (a.rand() < 0.3) x = Math.max(0, Math.min(15, x + (a.rand() < 0.5 ? -1 : 1))); } }
  }), { sound: 'stone' });
  MED8.oldBrick = cube('Ladrillo viejo', P((a, t) => {
    a.fill(t, [150, 140, 125], 0.08); // mortero
    for (let row = 0; row < 4; row++) { const off = row % 2 ? 4 : 0;
      for (let bx = -1; bx < 3; bx++) { const c = a.vary([150, 70, 50], 0.18), x0 = bx * 8 + off;
        for (let y = row * 4; y < row * 4 + 3; y++) for (let x = x0; x < x0 + 7; x++) if (x >= 0 && x < 16) a.px(t, x, y, a.vary(c, 0.08)); } }
  }), { sound: 'stone' });
  MED8.famOldBrick = family(MED8.oldBrick, 'ladrillo viejo', { wall: true });
  MED8.flagstone = cube('Losas de piedra', P((a, t) => {
    a.fill(t, [95, 92, 88], 0.05);
    for (const [x0, y0, x1, y1] of [[0, 0, 7, 6], [8, 0, 15, 4], [8, 5, 15, 10], [0, 7, 5, 15], [6, 7, 7, 15], [6, 11, 15, 15]]) {
      const c = a.vary([135, 132, 125], 0.1);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (x < x1 && y < y1) a.px(t, x, y, a.vary(c, 0.06)); }
  }), { sound: 'stone' });
  MED8.famFlagstone = family(MED8.flagstone, 'losas de piedra');
  MED8.leadedWindow = cube('Ventana emplomada', P((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const lead = x === 0 || y === 0 || x === 15 || y === 15 || (x + y) % 6 === 0 || (x - y + 18) % 6 === 0;
      a.px(t, x, y, lead ? [45, 45, 50] : a.vary([200, 215, 200], 0.04), lead ? 255 : 110);
    }
  }), { opaque: false, blocksLight: false, transparent: true, sound: 'glass' });
  MED8.shutter = defineWallThing('Contraventana', P((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(x % 4 === 3 ? a.sh(dark, 0.7) : [96, 64, 36], 0.06));
    for (const y of [3, 12]) for (let x = 0; x < 13; x++) a.px(t, x, y, x < 12 ? [60, 60, 65] : [90, 90, 95]); // bisagras
  }), [[0, 0, 0, 16, 16, 1]], { solid: true, sound: 'wood' });
  MED8.rushes = cube('Suelo de juncos', P((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary((x + Math.floor(y / 3)) % 3 ? [150, 140, 80] : [120, 115, 60], 0.12)); }),
    deco([[0, 0, 0, 16, 1, 16]], { solid: false, sound: 'grass', canStay: solidBelow }));

  // ---- Interiores ----
  MED8.ironChest = defineFacing('Cofre con herrajes', { side: P((a, t) => { a.planks(t, [110, 70, 40]); for (const x of [2, 13]) for (let y = 0; y < 16; y++) a.px(t, x, y, [70, 70, 75]); }), top: P((a, t) => { a.planks(t, [110, 70, 40]); for (const x of [2, 13]) for (let y = 0; y < 16; y++) a.px(t, x, y, [70, 70, 75]); }), bottom: tDarkPl },
    P((a, t) => { a.planks(t, [110, 70, 40]); for (const x of [2, 13]) for (let y = 0; y < 16; y++) a.px(t, x, y, [70, 70, 75]); for (let x = 0; x < 16; x++) a.px(t, x, 5, [70, 70, 75]);
      for (let y = 5; y < 9; y++) for (let x = 6; x < 10; x++) a.px(t, x, y, [190, 160, 60]); a.px(t, 7, 7, [40, 30, 20]); a.px(t, 8, 7, [40, 30, 20]); }), { sound: 'wood' });
  // Alacena y despensa: estantes con vasijas, platos, quesos y panes (como las librerías).
  const shelfRows = (row) => P((a, t) => {
    a.planks(t, dark);
    for (const [y0, y1] of [[2, 6], [9, 13]]) { for (let y = y0; y <= y1; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary([38, 28, 18], 0.1)); row(a, t, y0, y1); }
  });
  MED8.cupboard = cube('Alacena con vasijas', { side: shelfRows((a, t, y0, y1) => {
    for (let x = 1; x < 15; x += 4) { const c = a.rand() < 0.5 ? [170, 95, 60] : [190, 170, 130]; // vasija de barro o loza
      for (let y = y0 + 1; y <= y1; y++) for (let xx = x; xx < x + 3; xx++) a.px(t, xx, y, a.vary(y === y0 + 1 && xx !== x + 1 ? [38, 28, 18] : c, 0.06)); }
  }), top: tDarkPl, bottom: tDarkPl }, { sound: 'wood' });
  MED8.pantry = cube('Despensa', { side: shelfRows((a, t, y0, y1) => {
    for (let x = 0; x < 16; x += 5) { const kind = Math.floor(a.rand() * 3);
      const c = kind === 0 ? [235, 200, 90] : kind === 1 ? [190, 130, 60] : [150, 50, 40]; // queso, pan, embutido
      for (let y = y1 - 2; y <= y1; y++) for (let xx = x; xx < x + 4 && xx < 16; xx++) a.px(t, xx, y, a.vary(c, 0.08)); }
    for (let x = 2; x < 16; x += 4) for (let y = y0; y < y0 + 2; y++) a.px(t, x, y, [150, 50, 40]); // embutidos colgados
  }), top: tDarkPl, bottom: tDarkPl }, { sound: 'wood' });
  MED8.barrelSide = defineFacing('Tonel tumbado', P((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(y % 4 === 3 ? [80, 52, 28] : [130, 85, 45], 0.06)); for (const x of [2, 13]) for (let y = 0; y < 16; y++) a.px(t, x, y, [60, 60, 65]); }),
    P((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const r = Math.hypot(x - 7.5, y - 7.5); a.px(t, x, y, r > 7.2 ? [60, 60, 65] : a.vary(r > 6 ? [100, 65, 35] : [140, 95, 55], 0.05)); }
      for (let y = 9; y < 11; y++) for (let x = 7; x < 9; x++) a.px(t, x, y, [70, 70, 75]); }), { sound: 'wood' });
  MED8.feastTable = cube('Mesa con comida', { side: tDarkPl, bottom: tDarkPl, top: P((a, t) => {
    a.planks(t, dark);
    const blob = (cx, cy, r, c) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r && cx + x >= 0 && cx + x < 16 && cy + y >= 0 && cy + y < 16) a.px(t, cx + x, cy + y, a.vary(c, 0.08)); };
    blob(4, 4, 3, [200, 200, 195]); blob(4, 4, 2, [170, 110, 60]); blob(11, 5, 2, [235, 200, 90]); blob(5, 11, 2, [190, 60, 50]); blob(11, 11, 3, [200, 200, 195]); blob(11, 11, 2, [160, 100, 50]); blob(8, 8, 1, [140, 140, 150]);
  }) }, deco([[0, 14, 0, 16, 16, 16], [1, 0, 1, 3, 14, 3], [13, 0, 1, 15, 14, 3], [1, 0, 13, 3, 14, 15], [13, 0, 13, 15, 14, 15]], { solid: true, sound: 'wood' }));
  MED8.strawBed = cube('Cama de paja', { side: tDarkPl, top: tStraw, bottom: tDarkPl }, deco([[0, 0, 0, 16, 5, 16]], { solid: true, sound: 'grass' }));
  // Tapices: colgados en la pared, con dibujo.
  for (const [n, paint] of [
    ['del león', (a, t) => { a.fill(t, [150, 25, 30], 0.04); for (let y = 4; y < 12; y++) for (let x = 4; x < 12; x++) if ((x - 7.5) ** 2 / 12 + (y - 8) ** 2 / 14 < 1) a.px(t, x, y, [225, 180, 50]); a.px(t, 6, 6, [60, 30, 10]); a.px(t, 9, 6, [60, 30, 10]); }],
    ['de la cruz', (a, t) => { a.fill(t, [30, 50, 140], 0.04); for (let i = 2; i < 14; i++) { a.px(t, 7, i, [230, 230, 220]); a.px(t, 8, i, [230, 230, 220]); a.px(t, i, 6, [230, 230, 220]); a.px(t, i, 7, [230, 230, 220]); } }],
    ['ajedrezado', (a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(((x >> 2) + (y >> 2)) % 2 ? [40, 90, 50] : [210, 180, 90], 0.04)); }],
    ['del árbol', (a, t) => { a.fill(t, [60, 90, 50], 0.04); for (let y = 9; y < 15; y++) { a.px(t, 7, y, [100, 70, 40]); a.px(t, 8, y, [100, 70, 40]); } for (let y = 2; y < 10; y++) for (let x = 3; x < 13; x++) if ((x - 7.5) ** 2 + (y - 6) ** 2 < 18) a.px(t, x, y, a.vary([140, 180, 70], 0.1)); }],
  ]) {
    MED8.tapestries.push(defineWallThing('Tapiz ' + n, P((a, t) => { paint(a, t); for (let x = 0; x < 16; x++) { a.px(t, x, 0, [190, 150, 60]); a.px(t, x, 15, [190, 150, 60]); } }), [[0, 0, 0, 16, 16, 1]], { sound: 'cloth' }));
  }
  MED8.oldMap = defineWallThing('Mapa antiguo', P((a, t) => {
    a.fill(t, [215, 195, 150], 0.06);
    for (let k = 0; k < 4; k++) a.blob(t, 3 + Math.floor(a.rand() * 10), 3 + Math.floor(a.rand() * 10), 2, [160, 140, 95], 0.1);
    for (let i = 0; i < 16; i++) { a.px(t, i, 0, [120, 90, 50]); a.px(t, i, 15, [120, 90, 50]); a.px(t, 0, i, [120, 90, 50]); a.px(t, 15, i, [120, 90, 50]); }
    for (let i = 4; i < 12; i++) a.px(t, i, 12 - Math.floor(i / 2), [150, 40, 30]); // ruta
  }), [[1, 3, 0, 15, 13, 1]], { sound: 'cloth' });
  MED8.jug = cube('Jarra y copas', P((a, t) => a.metal(t, [150, 150, 160])), deco([[3, 0, 5, 7, 6, 9], [7, 3, 6, 8, 5, 8], [9, 0, 4, 11, 3, 6], [10, 0, 9, 12, 3, 11]], { solid: false, sound: 'metal', canStay: solidBelow }));
  MED8.plate = cube('Plato con pan y queso', P((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(x < 9 ? [180, 120, 60] : [235, 200, 90], 0.08));
    for (let x = 0; x < 16; x++) a.px(t, x, 15, [210, 210, 205]);
  }), deco([[3, 0, 3, 13, 1, 13], [4, 1, 5, 9, 3, 9], [9, 1, 8, 12, 3, 11]], { solid: false, sound: 'stone', canStay: solidBelow }));
  const tWicker = P((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary((x + (y >> 1)) % 2 ? [170, 125, 70] : [135, 95, 50], 0.08)); });
  for (const [n, fill] of [['manzanas', [[190, 40, 35], [210, 70, 40]]], ['panes', [[190, 130, 60], [215, 160, 80]]], ['pescado', [[150, 170, 180], [120, 140, 150]]]]) {
    MED8.baskets.push(cube('Cesto de ' + n, { side: tWicker, bottom: tWicker, top: P((a, t) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(fill[((x >> 1) + (y >> 1) * 3) % 2], 0.12));
      for (let i = 0; i < 16; i++) { a.px(t, i, 2, [135, 95, 50]); a.px(t, i, 13, [135, 95, 50]); a.px(t, 2, i, [135, 95, 50]); a.px(t, 13, i, [135, 95, 50]); }
    }) }, deco([[2, 0, 2, 14, 7, 14]], { solid: true, sound: 'wood' })));
  }

  // ---- Oficios y patio ----
  MED8.forge = defineFacing('Fragua', { side: sideTex(MED7.roughStone), top: P((a, t) => { a.fill(t, [40, 35, 35], 0.1); for (let k = 0; k < 30; k++) a.px(t, Math.floor(a.rand() * 16), Math.floor(a.rand() * 16), a.rand() < 0.5 ? [255, 140, 40] : [200, 60, 20]); }), bottom: sideTex(MED7.roughStone) },
    P((a, t) => { a.copyTile(t, sideTex(MED7.roughStone)); for (let y = 6; y < 13; y++) for (let x = 4; x < 12; x++) a.px(t, x, y, a.mix([255, 200, 80], [200, 50, 10], (y - 6) / 7 + a.rand() * 0.2)); }),
    { light: 12, fullBright: false, emitter: 'campfire', sound: 'stone' });
  MED8.grindstone = defineFacingShape('Muela de afilar', P((a, t) => a.fill(t, [130, 128, 122], 0.12)), [[2, 0, 6, 4, 10, 10], [12, 0, 6, 14, 10, 10], [6, 2, 3, 10, 14, 13], [4, 7, 7, 12, 9, 9]], { sound: 'stone' });
  MED8.target = cube('Diana de tiro con arco', { top: tStraw, bottom: tStraw, side: P((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const r = Math.hypot(x - 7.5, y - 7.5); a.px(t, x, y, r < 2 ? [200, 30, 30] : r < 4 ? [235, 235, 225] : r < 6 ? [200, 30, 30] : r < 7.6 ? [235, 235, 225] : a.vary(straw, 0.1)); }
  }) }, { sound: 'grass' });
  MED8.dummy = cube('Maniquí de entrenamiento', P((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary((x + y) % 4 === 0 ? [140, 115, 70] : [175, 150, 100], 0.08)); }),
    deco([[7, 0, 7, 9, 6, 9], [4, 6, 6, 12, 13, 10], [1, 10, 7, 15, 12, 9], [6, 13, 6, 10, 16, 10]], { solid: true, sound: 'cloth' }));
  MED8.stocks = defineFacingShape('Cepo', tDarkPl, [[0, 0, 7, 2, 14, 9], [14, 0, 7, 16, 14, 9], [0, 8, 6, 16, 13, 10]], { sound: 'wood' });
  const hangs8 = (get, x, y, z) => BLOCKS[get(x, y + 1, z)].solid || BLOCKS[get(x, y + 1, z)].name.startsWith('Cadena');
  MED8.cage = cube('Jaula colgante', tIron, deco([[3, 1, 3, 13, 2, 13], [3, 14, 3, 13, 15, 13], [7, 15, 7, 9, 16, 9],
    [3, 2, 3, 4, 14, 4], [12, 2, 3, 13, 14, 4], [3, 2, 12, 4, 14, 13], [12, 2, 12, 13, 14, 13], [7, 2, 3, 8, 14, 4], [7, 2, 12, 8, 14, 13], [3, 2, 7, 4, 14, 8], [12, 2, 7, 13, 14, 8]],
    { solid: false, sound: 'metal', canStay: hangs8 }));
  MED8.stump = cube('Tocón con hacha', { side: sideTex(B.LOG), top: topTex(B.LOG), bottom: topTex(B.LOG) }, deco([[2, 0, 2, 14, 8, 14], [7, 8, 7, 8, 15, 8.5], [6, 12, 6, 10, 15, 9]], { solid: true, sound: 'wood' }));
  MED8.spinningWheel = defineFacingShape('Rueca', P((a, t) => a.planks(t, [120, 85, 50])), [[2, 0, 6, 14, 2, 10], [3, 3, 7.5, 13, 13, 8.5], [7, 2, 7, 9, 8, 9], [12, 2, 7, 13, 11, 9]], { sound: 'wood' });
  MED8.skep = cube('Colmena de paja', P((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(y % 3 === 2 ? [150, 120, 50] : straw, 0.08)); for (let y = 12; y < 15; y++) for (let x = 7; x < 9; x++) a.px(t, x, y, [40, 30, 20]); }),
    deco([[3, 0, 3, 13, 4, 13], [4, 4, 4, 12, 7, 12], [5, 7, 5, 11, 9, 11], [6, 9, 6, 10, 10, 10]], { solid: true, sound: 'grass' }));

  const interiors = [B.BOOKSHELF, ...LIB8.shelves, ...LIB8.styles, ...LIB8.half, ...LIB8.stacks, LIB8.openBook, LIB8.globe, ...LIB8.desks, LIB8.lamp,
    MED8.ironChest, MED8.cupboard, MED8.pantry, MED8.barrelSide, MED8.feastTable, MED8.strawBed, ...MED8.tapestries, MED8.oldMap, MED8.jug, MED8.plate, ...MED8.baskets];
  INVENTORY_TABS.push({ name: 'Interiores', items: interiors });
  INVENTORY_TABS.find((t) => t.name === 'Medieval').items.push(
    MED8.ivyAshlar, MED8.oldBrick, MED8.famOldBrick.stairs, MED8.famOldBrick.slab, MED8.famOldBrick.wall, MED8.flagstone, MED8.famFlagstone.stairs, MED8.famFlagstone.slab,
    MED8.leadedWindow, MED8.shutter, MED8.rushes,
    MED8.ironChest, MED8.cupboard, MED8.pantry, MED8.barrelSide, MED8.feastTable, MED8.strawBed, ...MED8.tapestries, MED8.oldMap, MED8.jug, MED8.plate, ...MED8.baskets,
    LIB8.styles[0], LIB8.styles[2], LIB8.styles[3], LIB8.styles[8], LIB8.openBook, ...LIB8.stacks.slice(1, 2),
    MED8.forge, MED8.grindstone, MED8.target, MED8.dummy, MED8.stocks, MED8.cage, MED8.stump, MED8.spinningWheel, MED8.skep);
}

// =====================================================================
//  Tejados en pendiente (versión 8): la pendiente se hace con 8 escalones finos, así que de lejos se ve
//  lisa. Como las escaleras: orientación = lado alto, y las esquinas exteriores e interiores salen solas
//  según las piezas de al lado. Perfiles: 'steep' (sube 1 bloque por bloque), 'softLow' y 'softHigh'
//  (tejado suave: sube medio bloque por bloque; la pieza baja y la alta se alternan).
// =====================================================================
const ROOF8 = [];
const ROOF_PROFILES = {
  steep: Array.from({ length: 8 }, (_, k) => [k / 8, (k + 1) / 8, (8 - k) / 8]),
  softLow: Array.from({ length: 8 }, (_, k) => [k / 16, (k + 1) / 16, (8 - k) / 8]),
  softHigh: [[0, 0.5, 1], ...Array.from({ length: 8 }, (_, k) => [0.5 + k / 16, 0.5 + (k + 1) / 16, (8 - k) / 8])],
  // Aguja: sube 2 bloques por cada bloque de avance (la pieza baja y la alta van una encima de otra).
  spireLow: Array.from({ length: 8 }, (_, k) => [k / 8, (k + 1) / 8, 1 - k / 16]),
  spireHigh: Array.from({ length: 8 }, (_, k) => [k / 8, (k + 1) / 8, 0.5 - k / 16]),
};
const roofShapeCache = new Map();
// Cajas de una pieza: kind 'straight', 'outer' (esquina exterior) o 'inner' (interior); other = la otra orientación.
function roofShapeBoxes(profile, facing, kind, other) {
  const key = profile + facing + kind + other;
  let boxes = roofShapeCache.get(key);
  if (boxes) return boxes;
  boxes = [];
  ROOF_PROFILES[profile].forEach(([y0, y1, d], k) => {
    const skip = k ? 3 : -1; // la cara de abajo de los escalones de encima no se ve
    if (d >= 1) { boxes.push({ b: [0, y0, 0, 1, y1, 1], skip }); return; }
    const a = edgeBox(facing, d, y0, y1);
    if (kind === 'outer') {
      const b = edgeBox(other, d, y0, y1);
      boxes.push({ b: [Math.max(a[0], b[0]), y0, Math.max(a[2], b[2]), Math.min(a[3], b[3]), y1, Math.min(a[5], b[5])], skip });
    } else {
      boxes.push({ b: a, skip });
      if (kind === 'inner') boxes.push({ b: edgeBox(other, d, y0, y1), skip });
    }
  });
  roofShapeCache.set(key, boxes);
  return boxes;
}
const roofInfo = (id) => ({ facing: (id - BLOCKS[id].item) & 3, profile: BLOCKS[id].roof });
// Esquinas según las piezas de al lado (misma regla que las escaleras).
function roofShapeAt(get, x, y, z, id) {
  const { facing, profile } = roofInfo(id);
  const [fx, fz] = DIR_XZ[facing];
  const isRoof = (n) => BLOCKS[n].roof === profile;
  const canTake = (d) => { const n = get(x + DIR_XZ[d][0], y, z + DIR_XZ[d][1]); return !isRoof(n) || roofInfo(n).facing !== facing; };
  const back = get(x + fx, y, z + fz);
  if (isRoof(back)) { const o = roofInfo(back); if ((o.facing & 1) !== (facing & 1) && canTake((o.facing + 2) % 4)) return roofShapeBoxes(profile, facing, 'outer', o.facing); }
  const front = get(x - fx, y, z - fz);
  if (isRoof(front)) { const o = roofInfo(front); if ((o.facing & 1) !== (facing & 1) && canTake(o.facing)) return roofShapeBoxes(profile, facing, 'inner', o.facing); }
  return BLOCKS[id].boxes;
}
{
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
  // Cumbrera: el pico de arriba (sube medio bloque por cada lado). Estado 0 = a lo largo de x, 1 = a lo largo de z.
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
  for (const [key, name] of [['roofRed', 'tejas rojas'], ['roofGray', 'pizarra'], ['roofBrown', 'tejas marrones'], ['roofGreen', 'tejas verdes'], ['thatch', 'paja'], ['corrugated', 'chapa']]) {
    const mat = MAT7[key];
    ROOF8.push({ key, name, mat, slab: FAM7[key].slab, stairs: FAM7[key].stairs,
      steep: defineRoof(mat, 'Tejado liso de ' + name, 'steep'),
      softLow: defineRoof(mat, 'Tejado suave de ' + name + ' (bajo)', 'softLow'),
      softHigh: defineRoof(mat, 'Tejado suave de ' + name + ' (alto)', 'softHigh'),
      ridge: defineRidge(mat, 'Cumbrera de ' + name) });
  }
  // Tejados de madera en varios tonos (con la textura de los tablones, como las escaleras de madera).
  for (const [k, name] of [['oak', 'roble'], ['spruce', 'abeto'], ['birch', 'abedul'], ['darkOak', 'roble oscuro'], ['cherry', 'cerezo'], ['acacia', 'acacia'], ['mangrove', 'mangle'], ['jungle', 'jungla']]) {
    const W = WOOD[k], mat = W.planks;
    ROOF8.push({ key: k, name: 'madera de ' + name, mat, slab: W.slab !== undefined ? W.slab : BLOCKS.findIndex((d) => d && d.name === 'Losa de madera'), stairs: W.stairs,
      steep: defineRoof(mat, 'Tejado liso de ' + name, 'steep'),
      softLow: defineRoof(mat, 'Tejado suave de ' + name + ' (bajo)', 'softLow'),
      softHigh: defineRoof(mat, 'Tejado suave de ' + name + ' (alto)', 'softHigh'),
      ridge: defineRidge(mat, 'Cumbrera de ' + name) });
  }
  // Agujas de torre para todos los materiales: pendiente muy empinada (baja + alta) y aguja estrecha de
  // un bloque de ancho en tres piezas (base, medio y punta) que se apilan.
  const defineNarrow = (mat, name, part) => {
    const id = newIds(1);
    const boxes = Array.from({ length: 8 }, (_, k) => {
      const L = part * 8 + k, r = Math.max(0.5, Math.round(8 * (1 - L / 24) * 2) / 2) / 16, y0 = k / 8, y1 = (k + 1) / 8; // empieza a ancho completo: encaja con las agujas empinadas
      return { b: [0.5 - r, y0, 0.5 - r, 0.5 + r, y1, 0.5 + r], skip: k ? 3 : -1 };
    });
    defBlock(id, name, 0, { shape: 'boxes', boxes, opaque: false, blocksLight: false, cullSelf: false, sound: BLOCKS[mat].sound, support: true });
    BLOCKS[id].tex = BLOCKS[mat].tex.slice();
    return id;
  };
  for (const r of ROOF8) {
    const nm = r.name.replace(/^madera de /, '');
    r.spireLow = defineRoof(r.mat, 'Aguja empinada de ' + nm + ' (baja)', 'spireLow');
    r.spireHigh = defineRoof(r.mat, 'Aguja empinada de ' + nm + ' (alta)', 'spireHigh');
    r.narrow = [0, 1, 2].map((part) => defineNarrow(r.mat, 'Aguja estrecha de ' + nm + ' (' + ['base', 'medio', 'punta'][part] + ')', part));
  }
  // Remates para lo alto de las torres.
  const tGold = newTile((a, t) => a.metal(t, [225, 185, 55]));
  const tVane = newTile((a, t) => a.metal(t, [45, 45, 50]));
  const finialOpts = { shape: 'boxes', opaque: false, blocksLight: false, cullSelf: false, solid: false, sound: 'metal', canStay: solidBelow };
  ROOF8.goldBall = cube('Bola de remate dorada', tGold, Object.assign({}, finialOpts, { boxes: [box([7, 0, 7, 9, 6, 9]), box([5, 6, 5, 11, 12, 11]), box([6, 5, 6, 10, 13, 10]), box([4, 7, 6, 12, 11, 10]), box([6, 7, 4, 10, 11, 12]), box([7.5, 13, 7.5, 8.5, 16, 8.5])] }));
  ROOF8.vane = cube('Veleta', tVane, Object.assign({}, finialOpts, { boxes: [box([7.5, 0, 7.5, 8.5, 15, 8.5]), box([2, 11, 7.5, 14, 12, 8.5]), box([12, 10, 7.5, 15, 13, 8.5]), box([1, 9, 7.75, 4, 14, 8.25]), box([5, 6, 7.75, 11, 7, 8.25]), box([7.75, 6, 5, 8.25, 7, 11])] }));
  INVENTORY_TABS.push({ name: 'Tejados', items: ROOF8.flatMap((r) => [r.mat, r.steep, r.softLow, r.softHigh, r.ridge, r.spireLow, r.spireHigh, ...r.narrow, r.stairs, r.slab])
    .concat([ROOF8.goldBall, ROOF8.vane], BLOCKS.map((d, i) => (d && /^(Pináculo|Aguja de torre|Aguja de pizarra|Cruz de remate)/.test(d.name) && d.item === undefined ? i : -1)).filter((i) => i >= 0)) });
}

// =====================================================================
//  Rampas (versión 8): como los tejados lisos (escalones finos, esquinas automáticas), pero de materiales
//  de construcción y con 4 inclinaciones. Una rampa que sube 1 bloque cada n se hace con n tramos: el
//  tramo i lleva macizo hasta i/n y la pendiente de i/n a (i+1)/n.
// =====================================================================
const RAMP8 = { mats: [], slopes: [[1, '45°'], [2, '27°'], [3, '18°'], [4, '14°']] };
for (const [n] of RAMP8.slopes) for (let i = 0; i < n; i++) {
  const lo = i / n, h = 1 / n;
  ROOF_PROFILES['ramp' + n + '_' + i] = [...(i ? [[0, lo, 1]] : []), ...Array.from({ length: 8 }, (_, k) => [lo + (k * h) / 8, lo + ((k + 1) * h) / 8, (8 - k) / 8])];
}
{
  const defineRamp = (mat, name, profile) => {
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
  const mats = [['piedra', B.STONE], ['roca', B.COBBLE], ['ladrillo de piedra', B.STONE_BRICK], ['ladrillos', B.BRICK], ['arenisca', B.SANDSTONE],
    ['sillería', MED7.ashlar], ['adoquines', MED7.cobblePath], ['losas de piedra', MED8.flagstone], ['asfalto', MAT7.asphalt], ['acera', MAT7.sidewalk],
    ['hormigón', MAT7.cinder], ['roble', B.PLANKS], ['roble oscuro', WOOD.darkOak.planks], ['tierra', B.DIRT], ['hierba', B.GRASS], ['grava', B.GRAVEL]];
  for (const [name, mat] of mats) {
    const m = { name, mat, pieces: {} };
    for (const [n, deg] of RAMP8.slopes)
      m.pieces[n] = Array.from({ length: n }, (_, i) => defineRamp(mat, 'Rampa de ' + name + ' ' + deg + (n > 1 ? ` (tramo ${i + 1} de ${n})` : ''), 'ramp' + n + '_' + i));
    RAMP8.mats.push(m);
  }
  // Toba (añadidas después: al final, para no mover ningún id).
  for (const name of ['Ladrillos de toba', 'Toba', 'Toba pulida']) {
    const mat = BLOCKS.findIndex((d) => d && d.name === name && d.shape === 'cube');
    const m = { name: name.toLowerCase(), mat, pieces: {} };
    for (const [n, deg] of RAMP8.slopes)
      m.pieces[n] = Array.from({ length: n }, (_, i) => defineRamp(mat, 'Rampa de ' + m.name + ' ' + deg + (n > 1 ? ` (tramo ${i + 1} de ${n})` : ''), 'ramp' + n + '_' + i));
    RAMP8.mats.push(m);
  }
  INVENTORY_TABS.push({ name: 'Rampas', items: RAMP8.mats.flatMap((m) => [m.mat, ...RAMP8.slopes.flatMap(([n]) => m.pieces[n])]) });
}

// Cadena dorada (versión 8): para colgar la lámpara de araña dorada y los farolillos.
{
  const tChainGold = newTile((a, t) => { a.blank(t); for (let y = 0; y < 16; y++) { const o = (y >> 2) & 1; a.px(t, 7 + o, y, [205, 160, 45]); a.px(t, 8 - o, y, y % 4 === 0 ? [250, 215, 110] : [170, 125, 30]); } });
  SHAPE7.chainGold = cube('Cadena dorada', tChainGold, { shape: 'boxes', boxes: [box([7, 0, 7, 9, 16, 9])], solid: false, opaque: false, blocksLight: false, cullSelf: false, flatIcon: true, sound: 'metal', chainLike: true });
  for (const name of ['Muebles', 'Medieval', 'Interiores', 'Ciudad']) {
    const items = (INVENTORY_TABS.find((t) => t.name === name) || { items: [] }).items, i = items.indexOf(SHAPE7.chain);
    if (i >= 0) items.splice(i + 1, 0, SHAPE7.chainGold); else if (name !== 'Ciudad') items.push(SHAPE7.chainGold);
  }
}

// Burbujeador (versión 8): en el fondo del agua suelta una columna de burbujas (acuarios, fuentes, manantiales).
{
  const tBub = newTile((a, t) => { a.fill(t, [70, 75, 82], 0.08); for (let k = 0; k < 9; k++) { const x = 3 + ((k * 5) % 10), y = 3 + ((k * 7) % 10); a.px(t, x, y, [25, 28, 35]); a.px(t, x + 1, y, [25, 28, 35]); } });
  FOUNT8.bubbler = cube('Burbujeador', tBub, { shape: 'boxes', boxes: [box([2, 0, 2, 14, 3, 14]), box([5, 3, 5, 11, 4, 11])], opaque: false, blocksLight: false, cullSelf: false, emitter: 'bubbler', sound: 'stone' });
  for (const name of ['Adornos', 'Interiores']) { const items = INVENTORY_TABS.find((t) => t.name === name).items, i = items.indexOf(FOUNT8.stream); if (i >= 0) items.splice(i + 1, 0, FOUNT8.bubbler); else items.push(FOUNT8.bubbler); }
}

// Más bancos (mangle, acacia, jungla) y contraventanas de colores (versión 8).
{
  const bench = [[0, 6, 2, 16, 8, 12], [0, 10, 12, 16, 15, 14], [1, 0, 3, 3, 6, 11], [13, 0, 3, 15, 6, 11], [1, 8, 12, 3, 10, 14], [13, 8, 12, 15, 10, 14]];
  const newBenches = [['mangle', WOOD.mangrove.planks], ['acacia', WOOD.acacia.planks], ['jungla', WOOD.jungle.planks]]
    .map(([n, pl]) => defineFacingShape('Banco de ' + n, sideTex(pl), bench, { sound: 'wood' }));
  FURN7.benches.push(...newBenches);
  const after = (tabName, ref, ids) => { const t = INVENTORY_TABS.find((x) => x.name === tabName); if (!t) return; const i = t.items.lastIndexOf(ref); if (i >= 0) t.items.splice(i + 1, 0, ...ids); else t.items.push(...ids); };
  after('Muebles', FURN7.benches[4], newBenches);
  MED8.shutters = [['negra', [32, 32, 35]], ['verde', [45, 95, 55]], ['roja', [135, 38, 32]], ['azul', [45, 75, 135]], ['blanca', [228, 228, 222]]].map(([n, c]) =>
    defineWallThing('Contraventana ' + n, newTile((a, t) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, a.vary(x % 4 === 3 ? a.sh(c, 0.72) : c, 0.05));
      for (const y of [3, 12]) for (let x = 0; x < 13; x++) a.px(t, x, y, x < 12 ? [60, 60, 65] : [95, 95, 100]); // bisagras
    }), [[0, 0, 0, 16, 16, 1]], { solid: true, sound: 'wood' }));
  after('Medieval', MED8.shutter, MED8.shutters);
  after('Interiores', MED8.oldMap, []);
  INVENTORY_TABS.find((x) => x.name === 'Interiores').items.push(MED8.shutter, ...MED8.shutters);
}

// Antorcha de poste en la pared (versión 8): al ponerla en un lateral sale sujeta al muro con un soporte de
// hierro; en el suelo sigue siendo el poste. Al romperla da la antorcha de poste.
MED7.wallPoleTorch = defineWallThing('Antorcha de poste', BLOCKS[MED7.poleTorch].tex[0],
  // El mismo poste que el de pie (con su copa arriba), sujeto a la pared con dos abrazaderas de hierro.
  [[7, 0, 5, 9, 14, 7], [6, 13, 4, 10, 15, 8], [7, 3, 0, 9, 4, 5], [7, 10, 0, 9, 11, 5], [6, 2, 0, 10, 5, 1], [6, 9, 0, 10, 12, 1]],
  { light: 14, emitter: 'torch', flameBoxes: [1], sound: 'wood', item: MED7.poleTorch });
BLOCKS[MED7.poleTorch].place = (c) => (c.n[1] === 0 ? MED7.wallPoleTorch + dirIndex(-c.n[0], -c.n[2]) : MED7.poleTorch);
// La llama grande, encima de la antorcha (desplazada hacia donde quede en cada orientación).
for (let d = 0; d < 4; d++) {
  const b = BLOCKS[MED7.wallPoleTorch + d].boxes[0].b;
  BLOCKS[MED7.wallPoleTorch + d].innerCross = { tile: T_FIRE_ANIM, y0: 0.88, h: 0.4, w: 0.35, ox: (b[0] + b[3]) / 2 - 0.5, oz: (b[2] + b[5]) / 2 - 0.5 };
}

// Lo que arde (incluidos los bloques nuevos).
for (let id = 0; id < BLOCKS.length; id++) {
  const d = BLOCKS[id];
  if (!d || d.liquid || id === B.AIR || id === B.FIRE || d.flammable) continue;
  const m = soundMaterial(d);
  if (m === 'wood' || m === 'cloth' || /^Hojas|^Paja|^Seto/.test(d.name)) d.flammable = true;
}

buildBlockTables();
