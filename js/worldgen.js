'use strict';

// =====================================================================
//  Generación de mundos: biomas, árboles, cuevas grandes y pueblos.
//  Sustituye a World.prototype.generate de world.js.
// =====================================================================

const BIOME = { PLAINS: 0, FOREST: 1, BIRCH: 2, DARK: 3, TAIGA: 4, SNOWY: 5, DESERT: 6, SAVANNA: 7, JUNGLE: 8, SWAMP: 9, CHERRY: 10 };
const BIOME_NAMES = ['Llanura', 'Bosque', 'Bosque de abedules', 'Bosque oscuro', 'Taiga', 'Tundra nevada', 'Desierto',
  'Sabana', 'Jungla', 'Pantano', 'Cerezal'];
const COLD_BIOMES = new Set([BIOME.SNOWY]);

// Ruidos de clima de un mundo (dependen solo de la semilla).
function climateNoises(seed) {
  return { temp: new Perlin(seed + 101), hum: new Perlin(seed + 102), weird: new Perlin(seed + 103) };
}

// Bioma de una columna según temperatura, humedad y altura del terreno.
function biomeAt(cn, x, z, h, WL) {
  const T = cn.temp.fbm2(x / 240, z / 240, 2), H = cn.hum.fbm2(x / 200, z / 200, 2);
  if (T < -0.26) return BIOME.SNOWY;
  if (T < -0.11) return BIOME.TAIGA;
  if (T < 0.2) {
    if (H > 0.1 && h <= WL + 2) return BIOME.SWAMP;
    if (h > WL + 8 && cn.weird.fbm2(x / 150, z / 150, 2) > 0.22) return BIOME.CHERRY;
    if (H < -0.1) return BIOME.PLAINS;
    if (H < 0.04) return BIOME.FOREST;
    if (H < 0.13) return BIOME.BIRCH;
    return BIOME.DARK;
  }
  if (H < -0.06) return BIOME.DESERT;
  if (H < 0.08) return BIOME.SAVANNA;
  return BIOME.JUNGLE;
}

// Ruido 3D muestreado cada 4 bloques e interpolado: casi igual de bonito y muchísimo más rápido.
function coarseNoise3(sx, sy, sz, fn) {
  const S = 4, gx = (sx >> 2) + 2, gy = (sy >> 2) + 2, gz = (sz >> 2) + 2;
  const g = new Float32Array(gx * gy * gz);
  for (let k = 0; k < gy; k++) for (let j = 0; j < gz; j++) for (let i = 0; i < gx; i++)
    g[(k * gz + j) * gx + i] = fn(i * S, k * S, j * S);
  return (x, y, z) => {
    const i = x >> 2, j = z >> 2, k = y >> 2, fx = (x & 3) / S, fz = (z & 3) / S, fy = (y & 3) / S;
    const at = (a, b, c) => g[((k + c) * gz + (j + b)) * gx + (i + a)];
    const c00 = at(0, 0, 0) + (at(1, 0, 0) - at(0, 0, 0)) * fx, c10 = at(0, 1, 0) + (at(1, 1, 0) - at(0, 1, 0)) * fx;
    const c01 = at(0, 0, 1) + (at(1, 0, 1) - at(0, 0, 1)) * fx, c11 = at(0, 1, 1) + (at(1, 1, 1) - at(0, 1, 1)) * fx;
    const c0 = c00 + (c10 - c00) * fz, c1 = c01 + (c11 - c01) * fz;
    return c0 + (c1 - c0) * fy;
  };
}

// Recalcula los biomas de un mundo ya generado (al cargar una partida).
World.prototype.computeBiomes = function () {
  const { sx, sz } = this;
  this.biome = new Uint8Array(sx * sz);
  if (!this.genVersion || this.genVersion < 3) return; // mundos antiguos: todo llanura (llueve, no nieva)
  if (this.forcedBiome >= 0) { this.biome.fill(this.forcedBiome); return; } // mundo de un solo bioma
  const cn = climateNoises(this.seed);
  for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++)
    this.biome[z * sx + x] = biomeAt(cn, x, z, this.heightMap[z * sx + x], this.waterLevel);
};

World.prototype.biomeAt = function (x, z) {
  if (!this.biome || x < 0 || z < 0 || x >= this.sx || z >= this.sz) return BIOME.PLAINS;
  return this.biome[z * this.sx + x];
};

// ---------------------------------------------------------------------
//  Árboles. Todos reciben set/get (para poder usarlos al generar o en juego) y el suelo (g).
// ---------------------------------------------------------------------
const Trees = {
  free(get, x, y, z) { const id = get(x, y, z); return id === B.AIR || BLOCKS[id].plant || /^Hojas/.test(BLOCKS[id].name); },
  trunkFree(get, x, g, z, h) { for (let i = 1; i <= h; i++) if (!Trees.free(get, x, g + i, z)) return false; return true; },
  leaf(set, get, x, y, z, leaves) { if (get(x, y, z) === B.AIR) set(x, y, z, leaves); },
  disc(set, get, cx, y, cz, r, leaves, rnd, cut = true) {
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      const corner = Math.abs(dx) === r && Math.abs(dz) === r;
      if (corner && cut && rnd() < 0.7) continue;
      if (dx * dx + dz * dz > r * r + r) continue;
      Trees.leaf(set, get, cx + dx, y, cz + dz, leaves);
    }
  },
  // Roble / abedul / mangle: la copa clásica.
  classic(set, get, x, g, z, rnd, log, leaves, minH = 4, varH = 3) {
    const th = minH + ((rnd() * varH) | 0);
    if (!Trees.trunkFree(get, x, g, z, th)) return false;
    const top = g + th;
    for (let ly = top - 2; ly <= top + 1; ly++) {
      const r = ly <= top - 1 ? 2 : 1;
      for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
        const corner = Math.abs(dx) === r && Math.abs(dz) === r;
        if (corner && (ly === top + 1 || rnd() < 0.5)) continue;
        Trees.leaf(set, get, x + dx, ly, z + dz, leaves);
      }
    }
    for (let i = 1; i <= th; i++) set(x, g + i, z, log);
    return true;
  },
  // Abeto: copa en cono.
  spruce(set, get, x, g, z, rnd, log, leaves) {
    const th = 6 + ((rnd() * 4) | 0);
    if (!Trees.trunkFree(get, x, g, z, th)) return false;
    const top = g + th;
    let r = 1;
    for (let ly = top; ly >= g + 2; ly--) {
      Trees.disc(set, get, x, ly, z, r, leaves, rnd, false);
      r = r === 1 ? 2 : r === 2 && (top - ly) > 4 ? 3 : 1;
      if (top - ly < 2) r = 1;
    }
    Trees.leaf(set, get, x, top + 1, z, leaves);
    for (let i = 1; i <= th; i++) set(x, g + i, z, log);
    return true;
  },
  // Roble oscuro: tronco de 2x2 y copa ancha.
  darkOak(set, get, x, g, z, rnd, log, leaves) {
    const th = 6 + ((rnd() * 3) | 0);
    for (const [ox, oz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (!Trees.trunkFree(get, x + ox, g, z + oz, th)) return false;
    const top = g + th;
    for (let ly = top - 2; ly <= top + 1; ly++) {
      const r = ly === top + 1 ? 2 : 4;
      for (let dx = -r; dx <= r + 1; dx++) for (let dz = -r; dz <= r + 1; dz++) {
        const ddx = dx - 0.5, ddz = dz - 0.5;
        if (ddx * ddx + ddz * ddz > r * r + 1) continue;
        Trees.leaf(set, get, x + dx, ly, z + dz, leaves);
      }
    }
    for (const [ox, oz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) for (let i = 1; i <= th; i++) set(x + ox, g + i, z + oz, log);
    return true;
  },
  // Acacia: tronco que se tuerce y copa plana.
  acacia(set, get, x, g, z, rnd, log, leaves) {
    const straight = 3 + ((rnd() * 2) | 0);
    if (!Trees.trunkFree(get, x, g, z, straight + 3)) return false;
    const [dx, dz] = DIR_XZ[(rnd() * 4) | 0];
    let cx = x, cy = g, cz = z;
    for (let i = 0; i < straight; i++) set(cx, ++cy, cz, log);
    for (let i = 0; i < 2; i++) { cx += dx; cz += dz; set(cx, ++cy, cz, log); }
    Trees.disc(set, get, cx, cy + 1, cz, 3, leaves, rnd);
    Trees.disc(set, get, cx, cy + 2, cz, 1, leaves, rnd, false);
    return true;
  },
  // Jungla: alto, con copa grande.
  jungle(set, get, x, g, z, rnd, log, leaves) {
    const th = 8 + ((rnd() * 6) | 0);
    if (!Trees.trunkFree(get, x, g, z, th)) return false;
    const top = g + th;
    Trees.disc(set, get, x, top - 1, z, 3, leaves, rnd);
    Trees.disc(set, get, x, top, z, 3, leaves, rnd);
    Trees.disc(set, get, x, top + 1, z, 2, leaves, rnd);
    Trees.disc(set, get, x, top + 2, z, 1, leaves, rnd, false);
    for (let i = 1; i <= th; i++) set(x, g + i, z, log);
    return true;
  },
  // Cerezo: copa redonda y ancha.
  cherry(set, get, x, g, z, rnd, log, leaves) {
    const th = 4 + ((rnd() * 3) | 0);
    if (!Trees.trunkFree(get, x, g, z, th)) return false;
    const top = g + th;
    for (let dy = -1; dy <= 2; dy++) Trees.disc(set, get, x, top + dy, z, dy === 2 ? 1 : dy === -1 ? 2 : 3, leaves, rnd);
    for (let i = 1; i <= th; i++) set(x, g + i, z, log);
    return true;
  },
  bush(set, get, x, g, z, rnd, log, leaves) {
    if (!Trees.free(get, x, g + 1, z)) return false;
    set(x, g + 1, z, log);
    Trees.disc(set, get, x, g + 1, z, 2, leaves, rnd);
    Trees.disc(set, get, x, g + 2, z, 1, leaves, rnd, false);
    return true;
  },

  // Brotes (versión 10): cada uno da el mismo árbol que sale en su bioma al generar el mundo.
  SAPLING_TREES: {
    birch: (s, g, x, y, z, r, W) => Trees.classic(s, g, x, y, z, r, W.log, W.leaves, 5, 3),
    spruce: (s, g, x, y, z, r, W) => Trees.spruce(s, g, x, y, z, r, W.log, W.leaves),
    darkOak: (s, g, x, y, z, r, W) => Trees.darkOak(s, g, x, y, z, r, W.log, W.leaves),
    jungle: (s, g, x, y, z, r, W) => Trees.jungle(s, g, x, y, z, r, W.log, W.leaves),
    acacia: (s, g, x, y, z, r, W) => Trees.acacia(s, g, x, y, z, r, W.log, W.leaves),
    cherry: (s, g, x, y, z, r, W) => Trees.cherry(s, g, x, y, z, r, W.log, W.leaves),
    mangrove: (s, g, x, y, z, r, W) => Trees.classic(s, g, x, y, z, r, W.log, W.leaves, 5, 3),
  },

  // Ensaya el árbol de un brote sin tocar el mundo y devuelve los bloques a poner ([x, y, z, id]), o null si no
  // cabe. El brote está en (x, g + 1, z). En juego, a diferencia de al generar, no se puede pisar nada
  // construido: si algún trozo de tronco caería en algo que no es aire, planta u hojas (o fuera del mundo), el
  // árbol no crece; las hojas que no caben simplemente no se ponen.
  fromSapling(kind, get, inside, x, g, z, rnd) {
    const grow = Trees.SAPLING_TREES[kind], W = WOOD[kind];
    if (!grow || !W) return null;
    const planned = new Map(), key = (a, b, c) => a + ',' + b + ',' + c;
    // Lo que "ve" el árbol: el mundo, con el brote ya quitado y lo que se ha ido planeando.
    const see = (a, b, c) => {
      const p = planned.get(key(a, b, c));
      if (p) return p[3];
      if (a === x && b === g + 1 && c === z) return B.AIR;
      return get(a, b, c);
    };
    let ok = true;
    const set = (a, b, c, id) => {
      const trunk = id !== W.leaves;
      if (!inside(a, b, c) || !Trees.free(see, a, b, c)) { if (trunk) ok = false; return; }
      planned.set(key(a, b, c), [a, b, c, id]);
    };
    if (!grow(set, see, x, g, z, rnd, W) || !ok) return null;
    return [...planned.values()];
  },
};

// ---------------------------------------------------------------------
//  Generador principal
// ---------------------------------------------------------------------
World.prototype.generate = function () {
  const { sx, sy, sz } = this;
  const WL = this.waterLevel;
  const seed = this.seed;
  const rnd = mulberry32(seed);
  const TC = CONFIG.terrain;
  const data = this.data;
  const idx = (x, y, z) => (y * sz + z) * sx + x;
  const inB = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < sx && y < sy && z < sz;
  const set = (x, y, z, id) => { if (inB(x, y, z)) data[idx(x, y, z)] = id; };
  const get = (x, y, z) => (inB(x, y, z) ? data[idx(x, y, z)] : B.STONE);
  const nBase = new Perlin(seed), nDetail = new Perlin(seed + 1), nMount = new Perlin(seed + 2);
  const nSand = new Perlin(seed + 3), nGravel = new Perlin(seed + 4), nForest = new Perlin(seed + 5);
  const nCaveA = new Perlin(seed + 6), nCaveB = new Perlin(seed + 7), nFlower = new Perlin(seed + 8);
  const nCheese = new Perlin(seed + 9), nPatch = new Perlin(seed + 10);
  const cn = climateNoises(seed);
  const heights = new Int16Array(sx * sz);
  this.biome = new Uint8Array(sx * sz);
  this.genVersion = 3;

  // Las montañas aprovechan la altura disponible del mundo.
  const mScale = Math.max(1, Math.min(3, (sy - WL) / 70));
  const deepLevel = Math.max(2, Math.floor(WL * 0.35)); // por debajo, pizarra profunda
  const peakSnow = WL + Math.max(30, (sy - WL) * 0.45);

  // 1. Alturas, biomas y capas del terreno.
  for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
    const col = z * sx + x;
    const base = nBase.fbm2(x / 90, z / 90, 4) * TC.hills;
    const detail = nDetail.fbm2(x / 28, z / 28, 3) * TC.detail;
    let m = nMount.fbm2(x / 150, z / 150, 2);
    m = m > 0.05 ? (m - 0.05) * TC.mountains * mScale : 0;
    let h = Math.floor(WL + TC.baseOffset + base + detail + m);
    h = Math.max(4, Math.min(sy - 10, h));
    heights[col] = h;
    const bio = this.forcedBiome >= 0 ? this.forcedBiome : biomeAt(cn, x, z, h, WL);
    this.biome[col] = bio;

    const sandy = nSand.fbm2(x / 40, z / 40, 2) > -0.05;
    const gravelly = nGravel.fbm2(x / 30, z / 30, 2) > 0.2;
    const dirtDepth = 3 + ((rnd() * 2) | 0);
    let top = B.GRASS, filler = B.DIRT, deep = B.STONE;
    if (bio === BIOME.DESERT) { top = B.SAND; filler = B.SAND; deep = B.SANDSTONE; }
    else if (bio === BIOME.SAVANNA) top = GRASS2.dry;
    else if (bio === BIOME.SWAMP) top = GRASS2.swamp;
    else if (bio === BIOME.SNOWY) top = GRASS2.snowy;
    else if (bio === BIOME.TAIGA && nPatch.noise2(x / 9, z / 9) > 0.15) top = GRASS2.podzol;
    if (h < WL - 1) {
      top = bio === BIOME.SWAMP ? MISC.mud : gravelly ? B.GRAVEL : sandy ? B.SAND : B.DIRT;
      filler = top === B.GRAVEL ? B.GRAVEL : B.DIRT;
    } else if (h <= WL + 1 && sandy && bio !== BIOME.SWAMP) {
      top = bio === BIOME.SNOWY ? B.GRAVEL : B.SAND; filler = top;
    }
    if (h > peakSnow) { top = B.SNOW; filler = B.STONE; }
    else if (h > peakSnow - 12 && bio !== BIOME.DESERT) { top = B.STONE; filler = B.STONE; }

    for (let y = 0; y <= h; y++) {
      let id;
      if (y === 0 || (y === 1 && rnd() < 0.5)) id = B.BEDROCK;
      else if (y === h) id = top;
      else if (y > h - dirtDepth) id = filler;
      else if (y > h - dirtDepth - 3 && deep === B.SANDSTONE) id = B.SANDSTONE;
      else id = y < deepLevel + ((rnd() * 3) | 0) ? STONE2.deepslate : B.STONE;
      data[idx(x, y, z)] = id;
    }
    for (let y = h + 1; y < WL; y++) data[idx(x, y, z)] = B.WATER;
    if (bio === BIOME.SNOWY && h < WL - 1) data[idx(x, WL - 1, z)] = B.ICE; // agua helada
  }

  // 2. Cuevas: túneles ("espaguetis") y cavernas grandes ("queso"). Lava en el fondo.
  const caveThreshold = 0.0045 * TC.caveSize * TC.caveSize;
  const cheeseThreshold = 0.5 - 0.1 * (TC.caveSize - 1);
  const caveA = coarseNoise3(sx, sy, sz, (x, y, z) => nCaveA.noise3(x / 26, y / 16, z / 26));
  const caveB = coarseNoise3(sx, sy, sz, (x, y, z) => nCaveB.noise3(x / 26, y / 16, z / 26));
  const cheese = coarseNoise3(sx, sy, sz, (x, y, z) => nCheese.noise3(x / 70, y / 35, z / 70));
  for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
    const h = heights[z * sx + x];
    const maxY = !TC.caves ? 0 : h < WL + 1 ? h - 6 : h;
    for (let y = 2; y <= maxY; y++) {
      const a = caveA(x, y, z), b = caveB(x, y, z);
      let carve = a * a + b * b < caveThreshold;
      if (!carve && y < h - 10) carve = cheese(x, y, z) > cheeseThreshold;
      if (!carve) continue;
      const i = idx(x, y, z);
      if (data[i] === B.WATER || data[i] === B.ICE) continue;
      if (y <= TC.lavaLevel) data[i] = B.LAVA;
      else {
        const below = data[idx(x, y - 1, z)];
        data[i] = (below === B.STONE && rnd() < 0.006) ? (rnd() < 0.5 ? B.BROWN_MUSHROOM : B.RED_MUSHROOM) : B.AIR;
      }
    }
  }
  for (let i = 0; i < data.length; i++) {
    const id = data[i];
    if ((id === B.BROWN_MUSHROOM || id === B.RED_MUSHROOM) && (i < sx * sz || !BLOCKS[data[i - sx * sz]].opaque)) data[i] = B.AIR;
  }

  // 3. Minerales y manchas de otras piedras.
  const vein = (ore, count, minY, maxY, size, inside = [B.STONE, STONE2.deepslate]) => {
    for (let i = 0; i < count; i++) {
      let x = (rnd() * sx) | 0, y = minY + ((rnd() * Math.max(1, maxY - minY)) | 0), z = (rnd() * sz) | 0;
      const n = size + ((rnd() * size) | 0);
      for (let k = 0; k < n; k++) {
        if (inside.includes(get(x, y, z))) set(x, y, z, ore);
        const r = (rnd() * 6) | 0;
        if (r === 0) x++; else if (r === 1) x--; else if (r === 2) y++;
        else if (r === 3) y--; else if (r === 4) z++; else z--;
      }
    }
  };
  const vol = sx * sz / 65536 * TC.ores;
  const top = Math.min(sy - 1, WL + 40);
  vein(B.GRANITE, (60 * vol) | 0, 1, top, 30, [B.STONE]);
  vein(B.DIORITE, (60 * vol) | 0, 1, top, 30, [B.STONE]);
  vein(B.ANDESITE, (60 * vol) | 0, 1, top, 30, [B.STONE]);
  vein(STONE2.tuff, (40 * vol) | 0, 1, deepLevel + 2, 30, [STONE2.deepslate]);
  vein(STONE2.calcite, (10 * vol) | 0, 1, top, 12, [B.STONE]);
  vein(B.COAL_ORE, (900 * vol) | 0, 1, Math.max(2, WL + 18), 6);
  vein(B.IRON_ORE, (450 * vol) | 0, 1, Math.max(2, WL + 4), 4);
  vein(B.GOLD_ORE, (160 * vol) | 0, 1, Math.max(2, WL - 12), 3);
  this.addOres();
  vein(B.GRAVEL, (200 * vol) | 0, 1, Math.max(2, WL + 18), 10);
  vein(B.DIRT, (200 * vol) | 0, 1, Math.max(2, WL + 18), 10);

  // 4. Árboles y plantas según el bioma.
  const W = WOOD;
  const T2 = TC.trees, F2 = TC.flowers;
  for (let z = 3; z < sz - 3; z++) for (let x = 3; x < sx - 3; x++) {
    const col = z * sx + x, h = heights[col], bio = this.biome[col];
    const ground = data[idx(x, h, z)], above = data[idx(x, h + 1, z)];
    if (above !== B.AIR) continue;
    const forest = nForest.fbm2(x / 55, z / 55, 2) > 0.1;
    const r = rnd();
    const grassy = ground === B.GRASS || !!BLOCKS[ground].grassLike;
    switch (bio) {
      case BIOME.DESERT:
        if (ground !== B.SAND) break;
        if (r < 0.006 * F2) { const ch = 1 + ((rnd() * 3) | 0); for (let i = 1; i <= ch; i++) set(x, h + i, z, PLANTS.cactus); }
        else if (r < 0.012 * F2) set(x, h + 1, z, PLANTS.deadBush);
        break;
      case BIOME.SNOWY:
        if (grassy && r < 0.006 * T2) Trees.spruce(set, get, x, h, z, rnd, W.spruce.log, W.spruce.leaves);
        else if (BLOCKS[ground].opaque && get(x, h + 1, z) === B.AIR) set(x, h + 1, z, GRASS2.snowLayer);
        break;
      case BIOME.TAIGA:
        if (!grassy) break;
        if (r < 0.035 * T2) Trees.spruce(set, get, x, h, z, rnd, W.spruce.log, W.spruce.leaves);
        else if (r < 0.035 * T2 + 0.06 * F2) set(x, h + 1, z, PLANTS.fern);
        break;
      case BIOME.SAVANNA:
        if (!grassy) break;
        if (r < 0.004 * T2) Trees.acacia(set, get, x, h, z, rnd, W.acacia.log, W.acacia.leaves);
        else if (r < 0.15 * F2) set(x, h + 1, z, PLANTS.tallGrass);
        break;
      case BIOME.JUNGLE:
        if (!grassy) break;
        if (r < 0.04 * T2) Trees.jungle(set, get, x, h, z, rnd, W.jungle.log, W.jungle.leaves);
        else if (r < 0.06 * T2) Trees.bush(set, get, x, h, z, rnd, W.jungle.log, W.jungle.leaves);
        else if (r < 0.06 * T2 + 0.25 * F2) set(x, h + 1, z, rnd() < 0.5 ? PLANTS.fern : PLANTS.tallGrass);
        else if (r < 0.06 * T2 + 0.25 * F2 + 0.002) set(x, h + 1, z, PLANTS.melon);
        break;
      case BIOME.SWAMP:
        if (grassy && r < 0.015 * T2) Trees.classic(set, get, x, h, z, rnd, W.mangrove.log, W.mangrove.leaves, 5, 3);
        else if (grassy && r < 0.1 * F2) set(x, h + 1, z, PLANTS.tallGrass);
        break;
      case BIOME.CHERRY:
        if (!grassy) break;
        if (r < 0.022 * T2) Trees.cherry(set, get, x, h, z, rnd, W.cherry.log, W.cherry.leaves);
        else if (r < 0.06 * F2) set(x, h + 1, z, rnd() < 0.5 ? PLANTS.tulipPink : PLANTS.allium);
        break;
      case BIOME.DARK:
        if (!grassy) break;
        if (r < 0.05 * T2) Trees.darkOak(set, get, x, h, z, rnd, W.darkOak.log, W.darkOak.leaves);
        else if (r < 0.06 * T2) set(x, h + 1, z, rnd() < 0.5 ? B.BROWN_MUSHROOM : B.RED_MUSHROOM);
        break;
      case BIOME.BIRCH:
        if (!grassy) break;
        if (r < 0.03 * T2) Trees.classic(set, get, x, h, z, rnd, W.birch.log, W.birch.leaves, 5, 3);
        else if (r < 0.08 * F2) set(x, h + 1, z, PLANTS.tallGrass);
        break;
      case BIOME.FOREST:
        if (!grassy) break;
        if (r < (forest ? 0.04 : 0.015) * T2) {
          if (rnd() < 0.3) Trees.classic(set, get, x, h, z, rnd, W.birch.log, W.birch.leaves, 5, 3);
          else Trees.classic(set, get, x, h, z, rnd, B.LOG, B.LEAVES);
        } else if (r < 0.06 * F2) set(x, h + 1, z, PLANTS.tallGrass);
        break;
      default: // llanura
        if (!grassy) break;
        if (r < 0.002 * T2) Trees.classic(set, get, x, h, z, rnd, B.LOG, B.LEAVES);
        else if (nFlower.noise2(x / 12, z / 12) > 0.35 && r < 0.2 * F2) {
          const f = [B.DANDELION, B.ROSE, PLANTS.daisy, PLANTS.cornflower, PLANTS.tulipRed, PLANTS.tulipOrange, PLANTS.lily];
          set(x, h + 1, z, f[((nFlower.noise2(x / 40 + 9, z / 40) + 1) * 3.5 | 0) % f.length]);
        } else if (r < 0.12 * F2) set(x, h + 1, z, PLANTS.tallGrass);
        else if (r < 0.1205) set(x, h + 1, z, PLANTS.pumpkin);
    }
    // Caña de azúcar en la orilla.
    if (get(x, h + 1, z) === B.AIR && (grassy || ground === B.SAND) && rnd() < 0.08 &&
        DIR_XZ.some(([dx, dz]) => BLOCKS[get(x + dx, h, z + dz)].liquidKind === 'water')) {
      const ch = 1 + ((rnd() * 3) | 0);
      for (let i = 1; i <= ch; i++) set(x, h + i, z, PLANTS.sugarCane);
    }
    // Nenúfares en el agua del pantano.
    if (bio === BIOME.SWAMP && h < WL - 1 && h > WL - 4 && rnd() < 0.05 && get(x, WL, z) === B.AIR) set(x, WL, z, PLANTS.lilyPad);
  }

  // 5. Pueblos.
  this.villages = [];
  if (CONFIG.terrain.villages) this.generateVillages(heights, rnd, set, get);
  if (CONFIG.terrain.sites !== false) this.generateSites(heights, set, get);   // ruinas, campamentos... (places.js)

  this.computeHeightMap();
  this.computeBlockLight();

  // 6. Punto de aparición: en el pueblo más cercano al centro, o en tierra firme cerca del centro.
  const cx = sx >> 1, cz = sz >> 1;
  if (this.villages.length) {
    const v = this.villages.slice().sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz))[0];
    if (Math.hypot(v.x - cx, v.z - cz) < Math.max(sx, sz) * 0.35) {
      const hx = v.x + 2, hz = v.z;
      this.spawn = { x: hx + 0.5, y: this.heightMap[hz * sx + hx] + 1, z: hz + 0.5 };
      return;
    }
  }
  let best = null;
  for (let r = 0; r < Math.max(sx, sz) / 2 && !best; r++) {
    for (let dz = -r; dz <= r && !best; dz++) for (let dx = -r; dx <= r && !best; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const x = cx + dx, z = cz + dz;
      if (x < 0 || z < 0 || x >= sx || z >= sz) continue;
      const t = this.heightMap[z * sx + x], id = data[idx(x, t, z)];
      if (t >= WL && BLOCKS[id].opaque && !/^(Hojas|Tronco)/.test(BLOCKS[id].name)) best = { x, z, top: t };
    }
  }
  if (!best) best = { x: cx, z: cz, top: this.heightMap[cz * sx + cx] };
  this.spawn = { x: best.x + 0.5, y: best.top + 1, z: best.z + 0.5 };
};

// ---------------------------------------------------------------------
//  Pueblos: un pozo en el centro, casas alrededor y caminos de grava.
// ---------------------------------------------------------------------
// Cobre y diamante (survival). Con su propio azar: el resto del mundo de cada semilla sale como siempre.
// buried: en un mundo ya hecho, solo donde no se vea nada: roca con roca por los seis lados.
World.prototype.addOres = function (buried) {
  const { sx, sy, sz, data } = this, WL = this.waterLevel, rnd = mulberry32((this.seed ^ 0x2f6e2b1) >>> 0), deep = Math.max(3, Math.floor(WL * 0.3)), vol = sx * sz / 65536 * CONFIG.terrain.ores;
  const at = (x, y, z) => (y * sz + z) * sx + x, rock = new Set([B.STONE, B.DIRT, B.GRAVEL, B.BEDROCK, B.GRANITE, B.DIORITE, B.ANDESITE, B.COAL_ORE, B.IRON_ORE, B.GOLD_ORE, STONE2.deepslate, STONE2.tuff, STONE2.calcite, SURV12.copperOre, SURV12.diamondOre]);
  const ok = (x, y, z) => x > 0 && y > 0 && z > 0 && x < sx - 1 && y < sy - 1 && z < sz - 1 && (data[at(x, y, z)] === B.STONE || data[at(x, y, z)] === STONE2.deepslate) &&
    (!buried || [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].every(([a, b, c]) => rock.has(data[at(x + a, y + b, z + c)])));
  for (const [ore, count, top, size] of [[SURV12.copperOre, 420, WL + 8, 5], [SURV12.diamondOre, 130, deep, 3]]) for (let i = Math.max(1, Math.round(count * vol)); i > 0; i--) {
    const p = [(rnd() * sx) | 0, 1 + ((rnd() * Math.max(2, top - 1)) | 0), (rnd() * sz) | 0];
    for (let k = size + ((rnd() * size) | 0); k > 0; k--) { if (ok(...p)) data[at(...p)] = ore; p[(rnd() * 3) | 0] += rnd() < 0.5 ? 1 : -1; }
  }
  this.ores = 1;
};

World.prototype.generateVillages = function (heights, rnd, set, get) {
  const { sx, sz } = this, WL = this.waterLevel;
  const allowed = [BIOME.PLAINS, BIOME.SAVANNA, BIOME.DESERT, BIOME.TAIGA, BIOME.SNOWY, BIOME.FOREST];
  const wanted = Math.max(1, Math.round((sx * sz) / 65536 * 1.2));
  const H = (x, z) => heights[z * sx + x];
  const styles = {
    oak: { planks: B.PLANKS, log: B.LOG, stairs: 46, door: B.DOOR, path: B.GRAVEL, floor: B.COBBLE },
    acacia: { planks: WOOD.acacia.planks, log: WOOD.acacia.log, stairs: WOOD.acacia.stairs, door: WOOD.acacia.door, path: B.GRAVEL, floor: B.COBBLE },
    desert: { planks: B.SANDSTONE, log: B.SANDSTONE, stairs: 152, door: WOOD.jungle.door, path: B.SANDSTONE, floor: B.SANDSTONE },
    spruce: { planks: B.SPRUCE_PLANKS, log: B.SPRUCE_LOG, stairs: WOOD.spruce.stairs, door: WOOD.spruce.door, path: B.GRAVEL, floor: B.COBBLE },
  };
  const styleFor = (b) => (b === BIOME.SAVANNA ? styles.acacia : b === BIOME.DESERT ? styles.desert : b === BIOME.TAIGA || b === BIOME.SNOWY ? styles.spruce : styles.oak);

  for (let tries = 0; tries < 300 && this.villages.length < wanted; tries++) {
    const cx = 24 + ((rnd() * (sx - 48)) | 0), cz = 24 + ((rnd() * (sz - 48)) | 0);
    if (this.villages.some((v) => Math.hypot(v.x - cx, v.z - cz) < 80)) continue;
    const bio = this.biome[cz * sx + cx];
    if (!allowed.includes(bio) && !(this.forcedBiome >= 0)) continue; // en mundos de un bioma, pueblos en cualquiera
    // Terreno bastante llano y seco alrededor.
    let lo = 1e9, hi = -1e9, wet = false;
    for (let dz = -12; dz <= 12; dz += 3) for (let dx = -12; dx <= 12; dx += 3) {
      const h = H(cx + dx, cz + dz);
      lo = Math.min(lo, h); hi = Math.max(hi, h);
      if (h < WL) wet = true;
    }
    if (wet || hi - lo > 7) continue;
    const st = styleFor(bio);
    const hc = H(cx, cz);
    this.villages.push({ x: cx, z: cz, biome: bio });

    // Despejar árboles y plantas alrededor del pueblo.
    for (let dz = -22; dz <= 22; dz++) for (let dx = -22; dx <= 22; dx++) {
      if (dx * dx + dz * dz > 22 * 22) continue;
      const x = cx + dx, z = cz + dz, h = H(x, z);
      for (let y = h + 1; y <= h + 24; y++) {
        const id = get(x, y, z), n = BLOCKS[id].name;
        if (BLOCKS[id].plant || /^(Hojas|Tronco)/.test(n) || id === PLANTS.cactus) set(x, y, z, B.AIR);
      }
    }

    // Pozo: anillo de roca con agua en el centro.
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      for (let y = hc + 1; y <= hc + 6; y++) set(cx + dx, y, cz + dz, B.AIR);
      set(cx + dx, hc - 1, cz + dz, B.COBBLE);
      set(cx + dx, hc, cz + dz, dx || dz ? B.COBBLE : B.WATER);
      if (dx && dz) { set(cx + dx, hc + 1, cz + dz, B.FENCE0); set(cx + dx, hc + 2, cz + dz, B.FENCE0); }
    }
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) set(cx + dx, hc + 3, cz + dz, B.SLAB0 + 2);
    set(cx + 1, hc + 4, cz + 1, B.TORCH);

    // Casas alrededor.
    const n = 4 + ((rnd() * 3) | 0);
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + rnd() * 0.5, dist = 10 + rnd() * 5;
      const w = rnd() < 0.5 ? 5 : 7, d = 5;
      const hx = Math.round(cx + Math.cos(ang) * dist), hz = Math.round(cz + Math.sin(ang) * dist);
      const x0 = hx - (w >> 1), z0 = hz - (d >> 1), x1 = x0 + w - 1, z1 = z0 + d - 1;
      if (x0 < 3 || z0 < 3 || x1 >= sx - 3 || z1 >= sz - 3) continue;
      const hb = H(hx, hz);
      // Puerta en el lado que mira al pozo; "facing" apunta hacia dentro de la casa.
      const vx = cx - hx, vz = cz - hz;
      let side;
      if (Math.abs(vx) > Math.abs(vz)) side = vx > 0 ? 1 : 3; else side = vz > 0 ? 2 : 0;
      const doorX = side === 1 ? x1 : side === 3 ? x0 : hx, doorZ = side === 2 ? z1 : side === 0 ? z0 : hz;
      const inward = (side + 2) % 4;
      // Allanar: rellenar por debajo y despejar por encima.
      for (let z = z0 - 2; z <= z1 + 2; z++) for (let x = x0 - 2; x <= x1 + 2; x++) {
        for (let y = hb + 1; y <= hb + 12; y++) set(x, y, z, B.AIR);
        for (let y = hb; y >= hb - 6 && (y === hb || BLOCKS[get(x, y, z)].solid === false); y--) set(x, y, z, y === hb ? B.GRASS : B.DIRT);
        set(x, hb, z, bio === BIOME.DESERT ? B.SAND : bio === BIOME.SAVANNA ? GRASS2.dry : bio === BIOME.SNOWY ? GRASS2.snowy : B.GRASS);
      }
      // Suelo, paredes, ventanas y puerta.
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        set(x, hb, z, st.floor);
        const edgeX = x === x0 || x === x1, edgeZ = z === z0 || z === z1;
        if (!edgeX && !edgeZ) continue;
        for (let y = hb + 1; y <= hb + 3; y++) {
          const corner = edgeX && edgeZ;
          const mid = (edgeX ? z === ((z0 + z1) >> 1) : x === ((x0 + x1) >> 1));
          set(x, y, z, corner ? st.log : (y === hb + 2 && mid && !(x === doorX && z === doorZ)) ? B.GLASS_PANE : st.planks);
        }
      }
      set(doorX, hb + 1, doorZ, st.door + inward);
      set(doorX, hb + 2, doorZ, st.door + inward + 8);
      // Tejado a cuatro aguas con escaleras (las esquinas se forman solas).
      let rx0 = x0 - 1, rz0 = z0 - 1, rx1 = x1 + 1, rz1 = z1 + 1, ry = hb + 4;
      while (rx1 - rx0 >= 2 && rz1 - rz0 >= 2) {
        for (let x = rx0; x <= rx1; x++) { set(x, ry, rz0, st.stairs + 2); set(x, ry, rz1, st.stairs + 0); }
        for (let z = rz0 + 1; z < rz1; z++) { set(rx0, ry, z, st.stairs + 1); set(rx1, ry, z, st.stairs + 3); }
        rx0++; rz0++; rx1--; rz1--; ry++;
      }
      for (let z = rz0; z <= rz1; z++) for (let x = rx0; x <= rx1; x++) set(x, ry, z, st.planks);
      // Interior: antorcha, mesa de trabajo y cofre.
      const ix0 = x0 + 1, iz0 = z0 + 1, ix1 = x1 - 1, iz1 = z1 - 1;
      set(ix0, hb + 1, iz0, B.CRAFTING_TABLE);
      set(ix1, hb + 1, iz1, B.TORCH);
      set(ix1, hb + 1, iz0, DECOR2.chest + inward); (this.homes || (this.homes = [])).push([ix1, hb + 1, iz0]);
      // Camino de grava desde la puerta hasta el pozo.
      let px = doorX + DIR_XZ[side][0], pz = doorZ + DIR_XZ[side][1];
      for (let k = 0; k < 40 && (Math.abs(px - cx) > 1 || Math.abs(pz - cz) > 1); k++) {
        const t = H(px, pz);
        const g = get(px, t, pz);
        if (g === B.GRASS || BLOCKS[g].grassLike || g === B.DIRT || g === B.SAND) {
          set(px, t, pz, st.path);
          if (BLOCKS[get(px, t + 1, pz)].plant) set(px, t + 1, pz, B.AIR);
        }
        if (Math.abs(px - cx) > Math.abs(pz - cz)) px += Math.sign(cx - px); else pz += Math.sign(cz - pz);
      }
    }
  }
};
