'use strict';

const ICE_BOX = [{ b: [0, 0, 0, 1, 0.9375, 1], skip: -1 }];
const FULL_BOX = [{ b: [0, 0, 0, 1, 1, 1], skip: -1 }];
// Vecinos desde los que el agua moja un bloque con forma: los cuatro lados y arriba.
const DIRS6_W = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const WET_DIRS = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]];
// Bloques que pueden tener agua dentro: los que tienen forma (cajas) y no tapan del todo.
const WETTABLE = new Uint8Array(MAX_BLOCK_IDS);
for (let i = 0; i < MAX_BLOCK_IDS; i++) { const d = BLOCKS[i]; WETTABLE[i] = d && d.shape === 'boxes' && !d.opaque && !d.liquid && !d.door && !d.noWet ? 1 : 0; } // las puertas no: inundarían las casas

const BLOCKS_LIGHT_ID = new Uint8Array(MAX_BLOCK_IDS);
for (let i = 0; i < MAX_BLOCK_IDS; i++) BLOCKS_LIGHT_ID[i] = BLOCKS[i] && BLOCKS[i].blocksLight ? 1 : 0;

// Lo que para la lluvia y la nieve (World.rainMap). No es lo mismo que lo que da sombra (heightMap): un techo de cristal deja
// pasar el sol, pero no la nieve. 2 = tapa la celda entera (lo que da sombra y los cubos, también de cristal); 1 = según sus
// cajas (tejados y cúpulas de invernadero, techos planos...: rainMask); 0 = nada (aire, agua, plantas).
const RAIN_STOP = new Uint8Array(MAX_BLOCK_IDS);
for (let i = 1; i < MAX_BLOCK_IDS; i++) {
  const d = BLOCKS[i];
  if (d) RAIN_STOP[i] = d.blocksLight ? 2 : d.liquid || d.ghost ? 0 : d.shape === 'cube' ? 2 : d.shape === 'boxes' ? 1 : 0;
}
// Cuánto del suelo de la celda hay que tapar para que sea un techo: 9 de los 16 puntos en que se mira. Una pared fina de
// cristal, una verja o un poste no lo son. Lo que tapan varias piezas una encima de otra se suma (el borde de una cúpula).
const RAIN_ROOF = 9;
const bits16 = (m) => { let n = 0; for (; m; m &= m - 1) n++; return n; };
const rainMaskOf = (boxes) => {
  let m = 0;
  for (const { b } of boxes || []) for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const px = (i + 0.5) / 4, pz = (j + 0.5) / 4;
    // (Con <= por un lado: los tejados son tiras finas y el punto cae justo en el canto entre dos.)
    if (b[0] <= px && px < b[3] && b[2] <= pz && pz < b[5]) m |= 1 << (j * 4 + i);
  }
  return m;
};
const rainMaskCache = new WeakMap();

class World {
  constructor(sx, sy, sz, seed, waterLevel) {
    this.sx = sx; this.sy = sy; this.sz = sz;
    this.seed = seed;
    this.waterLevel = waterLevel !== undefined ? waterLevel : CONFIG.world.waterLevel;
    this.data = new Uint16Array(sx * sy * sz); // 2 bytes por bloque: hasta 65.536 tipos
    // Altura del bloque más alto que bloquea la luz en cada columna (-1 si ninguno).
    this.heightMap = new Int16Array(sx * sz);
    // Altura de lo más alto que para la lluvia y la nieve en cada columna (RAIN_STOP): nunca por debajo de heightMap. Se mira
    // con rainTop: las columnas que cambian se apuntan en rainDirty y se rehacen al mirarlas. rainVer: cuántas veces ha cambiado.
    this.rainMap = new Int16Array(sx * sz).fill(-1);
    this.rainDirty = new Set();
    this.rainVer = 0;
    // Luz de bloques (antorchas, lava...): nivel 0-15 por celda. No se guarda; se recalcula al cargar.
    this.light = new Uint8Array(sx * sy * sz);
    // Color de esa luz (índice en LIGHT_TINTS): el de la fuente que más ilumina la celda. Tampoco se guarda.
    this.tint = new Uint8Array(sx * sy * sz);
    this.getFn = (a, b, c) => this.get(a, b, c);
    // Texto de los carteles: índice de la celda -> 4 líneas. Se guarda con la partida.
    this.signs = new Map(); this.chests = new Map(); this.guests = {}; this.market = null; this.sites = []; this.zips = []; this.race = []; this.records = []; this.museum = [];   // (chests, guests: survival, inventory.js; market: trade.js)
   
    // Agua dentro de losas, escaleras... : índice de la celda -> nivel (ver wetAt). Se guarda con la partida.
    this.wet = new Map();
    // Pintura, papel pintado y suelos de las caras de los bloques enteros (blocks-v11.js): índice de la celda * 6 + cara
    // (como FACES en mesher.js) -> bloque de la pintura. No ocupa sitio: delante se puede poner cualquier cosa. Se guarda
    // con la partida.
    this.paint = new Map();
    // Forma de las piezas de cúpula y bóveda (blocks-v11.js, SHAPES): índice de la celda -> forma. Se guarda con la partida.
    // Las piezas la leen a través de getFn.world (sus cajas solo reciben la función que da los bloques).
    this.shape = new Map();
    this.getFn.world = this;
    this.spawn = { x: sx / 2, y: sy, z: sz / 2 };
  }

  inBounds(x, y, z) {
    return x >= 0 && y >= 0 && z >= 0 && x < this.sx && y < this.sy && z < this.sz;
  }

  get(x, y, z) {
    if (x < 0 || z < 0 || x >= this.sx || z >= this.sz || y >= this.sy) return B.AIR;
    if (y < 0) return B.BEDROCK;
    return this.data[(y * this.sz + z) * this.sx + x];
  }

  // Cajas de colisión del bloque en coordenadas locales (null si no colisiona).
  // Pueden sobresalir por arriba (vallas y muros miden 1,5 para que no se puedan saltar).
  collisionBoxes(x, y, z) {
    if (x < 0 || z < 0 || x >= this.sx || z >= this.sz || y < 0) return FULL_BOX;
    if (y >= this.sy) return null;
    const def = BLOCKS[this.data[(y * this.sz + z) * this.sx + x]];
    // (Las vías no son macizas, pero se pisan: blocks-v12.js, TRACK12.walkBoxes.)
    if (!def.solid) return (def.rail || def.trackKit) && typeof TRACK12 !== 'undefined' && TRACK12.walkBoxes ? TRACK12.walkBoxes(this.getFn, x, y, z, def) : null;
    return this.shapeBoxes(x, y, z, def.id, true) || FULL_BOX;
  }

  // Hielo de un estanque en invierno (winter.js): la caja de la celda de agua (x, y, z) si está helada y los pies (feet) están
  // por encima; desde abajo no hace de techo (no se queda nadie atrapado). null si no.
  iceBox(x, y, z, feet) {
    if (!this.ice || x < 0 || z < 0 || x >= this.sx || z >= this.sz) return null;
    const c = z * this.sx + x;
    return this.ice[c] && this.iceY[c] === y && feet >= y + 0.9374 ? ICE_BOX : null;
  }

  // Cajas de un bloque con forma (escaleras, vallas... dependen de sus vecinas); null si es un cubo.
  shapeBoxes(x, y, z, id, collide) {
    const def = BLOCKS[id];
    if (def.shapeFn) return def.shapeFn(this.getFn, x, y, z, id, !!collide);
    return def.boxes || null;
  }

  // Cajas para apuntar, romper y las grietas: las de dibujo, salvo en las piezas que las tienen giradas (vías: box.m,
  // blocks-v12.js), que dan unas sencillas (def.pickFn).
  pickBoxes(x, y, z, id) {
    const def = BLOCKS[id];
    if (def.pickFn) return def.pickFn(this.getFn, x, y, z, id);
    return this.shapeBoxes(x, y, z, id);
  }

  // Bloques con forma (losas, escaleras, vallas...) sumergidos: guardan dentro agua de un nivel
  // (0 = origen ... 7) en this.wet (índice de la celda -> nivel), como en el Minecraft moderno.
  // El agua corre a través de ellos. Devuelve el id del agua que llena la celda o 0 si está seca.
  wetAt(x, y, z) {
    if (!this.inBounds(x, y, z)) return 0;
    const i = (y * this.sz + z) * this.sx + x;
    if (!WETTABLE[this.data[i]]) return 0;
    const l = this.wet.get(i);
    return l === undefined ? 0 : liquidId('water', l);
  }

  // Lo pintado en la cara f (índice de FACES) del bloque: el valor de PV (blocks-v11.js: pintura, giro y capa), o 0.
  paintAt(x, y, z, f) {
    if (!this.paint.size || !this.inBounds(x, y, z)) return 0;
    return this.paint.get(((y * this.sz + z) * this.sx + x) * 6 + f) || 0;
  }

  // Pone (p: valor de PV) o quita (0) lo pintado en una cara. Solo en lo que se puede pintar (canPaint). Devuelve true si cambia.
  setPaint(x, y, z, f, p) {
    if (!this.inBounds(x, y, z)) return false;
    const i = (y * this.sz + z) * this.sx + x, k = i * 6 + f;
    if (!p) return this.paint.delete(k);
    if (!canPaint(this.data[i]) || !PV.ok(p) || this.paint.get(k) === p) return false;
    this.paint.set(k, p);
    return true;
  }

  // Pone (nivel 0-7) o quita (null) el agua de un bloque con forma. Devuelve true si cambia algo.
  setWet(x, y, z, level) {
    if (!this.inBounds(x, y, z)) return false;
    const i = (y * this.sz + z) * this.sx + x;
    if (level === null || level === undefined) return this.wet.delete(i);
    if (!WETTABLE[this.data[i]] || this.wet.get(i) === level) return false;
    this.wet.set(i, level);
    return true;
  }

  // ¿Deja pasar el agua la cara de la celda (x, y, z) hacia (dx, dy, dz)? Las piezas con forma solo si esa
  // cara no está tapada del todo (en los lados se mira hasta la altura del agua, 0,9). Lo demás, siempre.
  faceOpen(x, y, z, dx, dy, dz) {
    const id = this.get(x, y, z);
    if (!WETTABLE[id]) return true;
    const boxes = this.shapeBoxes(x, y, z, id) || FULL_BOX;
    const a = dx ? 0 : dy ? 1 : 2, s = dx + dy + dz; // eje y sentido de la cara
    const [u, v] = a === 0 ? [1, 2] : a === 1 ? [0, 2] : [0, 1]; // ejes que recorren la cara
    const top = a === 1 ? 1 : 0.9;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
      const pu = (i + 0.5) / 6, pv = (j + 0.5) / 6 * (v === 1 ? top : 1), pw = u === 1 ? pu * top : pu;
      // ¿Hay una caja pegada a esa cara que cubra el punto?
      const hit = boxes.some(({ b }) => (s > 0 ? b[a + 3] >= 0.999 : b[a] <= 0.001) &&
        b[u] <= pw && b[u + 3] >= pw && b[v] <= pv && b[v + 3] >= pv);
      if (!hit) return true;
    }
    return false;
  }

  // ¿Puede pasar el agua de (x, y, z) a la celda vecina (x+dx, y+dy, z+dz)? Las dos caras tienen que estar abiertas.
  flowPasses(x, y, z, dx, dy, dz) {
    return this.faceOpen(x, y, z, dx, dy, dz) && this.faceOpen(x + dx, y + dy, z + dz, -dx, -dy, -dz);
  }

  // Partidas de antes de que se guardara el agua de las piezas: se moja cada pieza a la que puede llegar
  // el agua de al lado o de arriba (por una cara abierta), con el nivel del vecino más alto.
  inferWet() {
    const { sx, sy, sz, data } = this;
    for (let i = 0; i < data.length; i++) {
      if (!WETTABLE[data[i]]) continue;
      const x = i % sx, z = Math.floor(i / sx) % sz, y = Math.floor(i / (sx * sz));
      let best = -1;
      for (const [dx, dy, dz] of WET_DIRS) {
        const nd = BLOCKS[this.get(x + dx, y + dy, z + dz)];
        if (nd.liquidKind !== 'water' || !this.flowPasses(x + dx, y + dy, z + dz, -dx, -dy, -dz)) continue;
        const lvl = dy ? 1 : nd.liquidLevel; // el que cae desde arriba cuenta como agua corriendo
        if (best < 0 || lvl < best) best = lvl;
      }
      if (best >= 0 && y < sy) this.wet.set(i, best);
    }
  }

  lightAt(x, y, z) {
    if (x < 0 || y < 0 || z < 0 || x >= this.sx || y >= this.sy || z >= this.sz) return 0;
    const i = (y * this.sz + z) * this.sx + x;
    return LIGHT_HALF[this.data[i]] ? this.halfLight(x, y, z)[0] : this.light[i];
  }

  // Escaleras, losas, tejados...: no guardan luz (no la dejan pasar), pero se iluminan con la mejor de sus
  // vecinas menos 1. Devuelve [nivel, color].
  halfLight(x, y, z) {
    let best = 0, tint = 0;
    for (const [dx, dy, dz] of DIRS6_W) {
      const nx = x + dx, ny = y + dy, nz = z + dz;
      if (nx < 0 || ny < 0 || nz < 0 || nx >= this.sx || ny >= this.sy || nz >= this.sz) continue;
      const j = (ny * this.sz + nz) * this.sx + nx;
      if (LIGHT_HALF[this.data[j]]) continue;
      if (this.light[j] - 1 > best) { best = this.light[j] - 1; tint = this.tint[j]; }
    }
    return [best, tint];
  }

  tintAt(x, y, z) {
    if (x < 0 || y < 0 || z < 0 || x >= this.sx || y >= this.sy || z >= this.sz) return 0;
    const i = (y * this.sz + z) * this.sx + x;
    return LIGHT_HALF[this.data[i]] ? this.halfLight(x, y, z)[1] : this.tint[i];
  }

  // ---------- Luz de bloques (propagación por inundación, como Minecraft) ----------

  // Recalcula toda la luz desde cero.
  computeBlockLight() {
    const { data, light, tint } = this;
    light.fill(0);
    const q = [];
    for (let i = 0; i < data.length; i++) {
      const e = LIGHT_EMIT[data[i]];
      if (e) { light[i] = e; tint[i] = LIGHT_COLOR[data[i]]; q.push(i); }
    }
    this.propagateLight(q, null);
  }

  // Recalcula la luz de bloques solo en la caja (x0..x1, y0..y1, z0..z1) que ha cambiado, más el alcance de la luz
  // alrededor (lo de más lejos no puede notar el cambio). Se usa tras las herramientas en vez de computeBlockLight, que
  // recorre el mundo entero (unos 67 millones de celdas) y daba tirones. onChange(i) avisa de cada celda cuya luz cambia.
  // Devuelve false si la caja es tan grande que sale más a cuenta recalcularlo todo (y entonces lo hace).
  relightBox(x0, y0, z0, x1, y1, z1, onChange) {
    const { sx, sy, sz, data, light, tint } = this, layer = sx * sz;
    let M = 0;
    for (let k = 0; k < LIGHT_EMIT.length; k++) if (LIGHT_EMIT[k] > M) M = LIGHT_EMIT[k];
    const ax = Math.max(0, x0 - M), ay = Math.max(0, y0 - M), az = Math.max(0, z0 - M);
    const bx = Math.min(sx - 1, x1 + M), by = Math.min(sy - 1, y1 + M), bz = Math.min(sz - 1, z1 + M);
    const W = bx - ax + 1, H = by - ay + 1, D = bz - az + 1;
    if (W * H * D > data.length / 3) {
      const before = light.slice();
      this.computeBlockLight();
      for (let i = 0; i < light.length; i++) if (light[i] !== before[i]) onChange(i);
      return false;
    }
    // 1. Guardar lo de antes y vaciar la caja; 2. las fuentes de luz de dentro, y la luz que entra desde el borde de
    // fuera (no cambia: está más lejos que el alcance de la luz), se reparten de nuevo; 3. avisar de lo que ha cambiado.
    const before = new Uint8Array(W * H * D), q = [];
    for (let y = ay; y <= by; y++) for (let z = az; z <= bz; z++) {
      let i = (y * sz + z) * sx + ax, k = ((y - ay) * D + (z - az)) * W;
      for (let x = ax; x <= bx; x++, i++, k++) {
        before[k] = light[i];
        const e = LIGHT_EMIT[data[i]];
        light[i] = e;
        if (e) { tint[i] = LIGHT_COLOR[data[i]]; q.push(i); }
      }
    }
    const edge = (x, y, z) => { if (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz) return; const i = (y * sz + z) * sx + x; if (light[i] > 1) q.push(i); };
    for (let y = ay; y <= by; y++) for (let z = az; z <= bz; z++) { edge(ax - 1, y, z); edge(bx + 1, y, z); }
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) { edge(x, y, az - 1); edge(x, y, bz + 1); }
    for (let z = az; z <= bz; z++) for (let x = ax; x <= bx; x++) { edge(x, ay - 1, z); edge(x, by + 1, z); }
    this.propagateLight(q, null);
    for (let y = ay; y <= by; y++) for (let z = az; z <= bz; z++) {
      let i = (y * sz + z) * sx + ax, k = ((y - ay) * D + (z - az)) * W;
      for (let x = ax; x <= bx; x++, i++, k++) if (light[i] !== before[k]) onChange(i);
    }
    return true;
  }

  // Expande la luz desde las celdas de la cola. onChange(i) avisa de cada celda modificada.
  propagateLight(q, onChange) {
    const { sx, sy, sz, data, light, tint } = this;
    const layer = sx * sz;
    for (let h = 0; h < q.length; h++) {
      const i = q[h];
      const l = light[i] - 1;
      if (l <= 0) continue;
      const x = i % sx, z = ((i - x) / sx) % sz, y = (i - x - z * sx) / layer;
      const nb = [x > 0 ? i - 1 : -1, x < sx - 1 ? i + 1 : -1, z > 0 ? i - sx : -1, z < sz - 1 ? i + sx : -1,
        y > 0 ? i - layer : -1, y < sy - 1 ? i + layer : -1];
      for (const j of nb) {
        if (j < 0 || LIGHT_STOP[data[j]] || light[j] >= l) continue;
        light[j] = l;
        tint[j] = tint[i];
        if (onChange) onChange(j);
        q.push(j);
      }
    }
  }

  // Actualiza la luz tras cambiar el bloque de la celda (x, y, z).
  updateBlockLight(x, y, z, onChange) {
    const { sx, sy, sz, data, light } = this;
    const layer = sx * sz;
    const i0 = (y * sz + z) * sx + x;
    const neighbors = (i) => {
      const cx = i % sx, cz = ((i - cx) / sx) % sz, cy = (i - cx - cz * sx) / layer;
      return [cx > 0 ? i - 1 : -1, cx < sx - 1 ? i + 1 : -1, cz > 0 ? i - sx : -1, cz < sz - 1 ? i + sx : -1,
        cy > 0 ? i - layer : -1, cy < sy - 1 ? i + layer : -1];
    };
    const add = [];
    // 1. Quitar la luz que dependía de esta celda.
    const rem = [[i0, light[i0]]];
    light[i0] = 0;
    onChange(i0);
    for (let h = 0; h < rem.length; h++) {
      const [i, lvl] = rem[h];
      for (const j of neighbors(i)) {
        if (j < 0) continue;
        const lj = light[j];
        if (lj === 0) continue;
        if (lj < lvl) {
          light[j] = 0;
          onChange(j);
          const e = LIGHT_EMIT[data[j]];
          if (e) { light[j] = e; this.tint[j] = LIGHT_COLOR[data[j]]; add.push(j); } else rem.push([j, lj]);
        } else add.push(j);
      }
    }
    // 2. Si el bloque nuevo emite luz, encenderla.
    const e = LIGHT_EMIT[data[i0]];
    if (e) { light[i0] = e; this.tint[i0] = LIGHT_COLOR[data[i0]]; add.push(i0); }
    // 3. Las vecinas iluminadas vuelven a entrar (por si la celda quedó libre).
    for (const j of neighbors(i0)) if (j >= 0 && light[j] > 0) add.push(j);
    this.propagateLight(add, onChange);
  }

  isLit(x, y, z) {
    if (x < 0 || z < 0 || x >= this.sx || z >= this.sz) return true;
    return y > this.heightMap[z * this.sx + x];
  }

  // ---------- Lluvia y nieve ----------

  // Lo más alto que para la lluvia en la columna (-1 si nada). openSky: ¿le cae la lluvia a la celda?
  rainTop(x, z) {
    if (this.rainDirty.size) this.flushRain();
    return this.rainMap[z * this.sx + x];
  }
  openSky(x, y, z) {
    if (x < 0 || z < 0 || x >= this.sx || z >= this.sz) return true;
    return y > this.rainTop(x, z);
  }

  flushRain() {
    if (!this.rainDirty.size) return;
    let changed = false;
    for (const col of this.rainDirty) {
      const x = col % this.sx, h = this.columnRain(x, (col - x) / this.sx);
      if (h !== this.rainMap[col]) { this.rainMap[col] = h; changed = true; }
    }
    this.rainDirty.clear();
    if (changed) this.rainVer++;
  }

  // Qué puntos del suelo de la celda tapa una pieza con cajas (16 bits).
  rainMask(x, y, z, id) {
    const boxes = this.shapeBoxes(x, y, z, id);
    if (!boxes) return 0;
    let m = rainMaskCache.get(boxes);
    if (m === undefined) rainMaskCache.set(boxes, (m = rainMaskOf(boxes)));
    return m;
  }

  columnRain(x, z) {
    const data = this.data, layer = this.sx * this.sz;
    let m = 0;
    for (let y = this.sy - 1, i = (y * this.sz + z) * this.sx + x; y >= 0; y--, i -= layer) {
      const r = RAIN_STOP[data[i]];
      if (!r) continue;
      if (r === 2) return y;
      m |= this.rainMask(x, y, z, data[i]);
      if (bits16(m) >= RAIN_ROOF) return y;
    }
    return -1;
  }

  // Todo el mundo, por capas de arriba abajo (seguido en memoria: mucho más rápido que columna a columna).
  computeRainMap() {
    const { sx, sy, sz, data, rainMap } = this, layer = sx * sz, masks = new Uint16Array(layer);
    rainMap.fill(-1);
    let left = layer;
    for (let y = sy - 1; y >= 0 && left; y--) for (let c = 0, i = y * layer; c < layer; c++, i++) {
      const r = RAIN_STOP[data[i]];
      if (!r || rainMap[c] >= 0) continue;
      if (r === 1) {
        const x = c % sx;
        masks[c] |= this.rainMask(x, y, (c - x) / sx, data[i]);
        if (bits16(masks[c]) < RAIN_ROOF) continue;
      }
      rainMap[c] = y; left--;
    }
    this.rainDirty.clear();
    this.rainVer++;
  }

  // Cambia un bloque y mantiene el mapa de alturas. Devuelve false si no hubo cambio.
  set(x, y, z, id) {
    if (!this.inBounds(x, y, z)) return false;
    const i = (y * this.sz + z) * this.sx + x;
    if (this.data[i] === id) return false;
    const prev = this.data[i];
    this.data[i] = id;
    if (!WETTABLE[id] && this.wet.size) this.wet.delete(i); // un bloque que no puede tener agua dentro la pierde
    // Lo que no es un bloque entero (aire, al romperlo) pierde la pintura de sus caras.
    if (this.paint.size && !canPaint(id)) for (let f = 0; f < 6; f++) this.paint.delete(i * 6 + f);
    // y la forma, lo que no es una pieza (los automatismos de energía, al encenderse o apagarse, guardan su ajuste)
    if (this.shape.size && !BLOCKS[id].shapeCarrier && !(BLOCKS[id].auto && BLOCKS[prev].auto && BLOCKS[id].auto.base === BLOCKS[prev].auto.base)) this.shape.delete(i);
    const col = z * this.sx + x;
    if (BLOCKS[id].liquid || BLOCKS[prev].liquid) this.waterVer = (this.waterVer || 0) + 1;   // (el hielo de los estanques: winter.js)
    if ((RAIN_STOP[id] || RAIN_STOP[prev]) && y >= this.rainMap[col]) this.rainDirty.add(col);
    const h = this.heightMap[col];
    if (BLOCKS[id].blocksLight) {
      if (y > h) this.heightMap[col] = y;
    } else if (y === h) {
      this.heightMap[col] = this.columnHeight(x, z, y - 1);
    }
    return true;
  }

  columnHeight(x, z, from) {
    const data = this.data, sxz = this.sx * this.sz;
    for (let y = from, i = (from * this.sz + z) * this.sx + x; y >= 0; y--, i -= sxz) if (BLOCKS_LIGHT_ID[data[i]]) return y;
    return -1;
  }

  computeHeightMap() {
    for (let z = 0; z < this.sz; z++)
      for (let x = 0; x < this.sx; x++)
        this.heightMap[z * this.sx + x] = this.columnHeight(x, z, this.sy - 1);
    this.computeRainMap();
  }

  // Árbol clásico. set/get permiten usarlo en la generación o en juego (brotes).
  placeTree(x, ground, z, rnd, set, get) {
    const th = 4 + ((rnd() * 3) | 0);
    if (ground + th + 2 >= this.sy) return false;
    for (let i = 1; i <= th; i++) {
      const id = get(x, ground + i, z);
      if (id !== B.AIR && id !== B.LEAVES && id !== B.SAPLING) return false;
    }
    const top = ground + th;
    for (let ly = top - 2; ly <= top + 1; ly++) {
      const r = ly <= top - 1 ? 2 : 1;
      for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
        const corner = Math.abs(dx) === r && Math.abs(dz) === r;
        if (corner && (ly === top + 1 || rnd() < 0.5)) continue;
        if (get(x + dx, ly, z + dz) === B.AIR) set(x + dx, ly, z + dz, B.LEAVES);
      }
    }
    for (let i = 1; i <= th; i++) set(x, ground + i, z, B.LOG);
    return true;
  }

  generate() {
    const { sx, sy, sz } = this;
    const WL = this.waterLevel;
    const seed = this.seed;
    const rnd = mulberry32(seed);
    const nBase = new Perlin(seed), nDetail = new Perlin(seed + 1), nMount = new Perlin(seed + 2);
    const nSand = new Perlin(seed + 3), nGravel = new Perlin(seed + 4), nForest = new Perlin(seed + 5);
    const nCaveA = new Perlin(seed + 6), nCaveB = new Perlin(seed + 7), nFlower = new Perlin(seed + 8);
    const data = this.data;
    const TC = CONFIG.terrain;
    const caveThreshold = 0.0045 * TC.caveSize * TC.caveSize;
    const idx = (x, y, z) => (y * sz + z) * sx + x;
    const heights = new Int16Array(sx * sz);
    const setRaw = (x, y, z, id) => { if (this.inBounds(x, y, z)) data[idx(x, y, z)] = id; };
    const getRaw = (x, y, z) => (this.inBounds(x, y, z) ? data[idx(x, y, z)] : B.STONE);

    // 1. Mapa de alturas y capas.
    for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
      const base = nBase.fbm2(x / 90, z / 90, 4) * TC.hills;
      const detail = nDetail.fbm2(x / 28, z / 28, 3) * TC.detail;
      let m = nMount.fbm2(x / 150, z / 150, 2);
      m = m > 0.05 ? (m - 0.05) * TC.mountains : 0;
      let h = Math.floor(WL + TC.baseOffset + base + detail + m);
      h = Math.max(4, Math.min(sy - 10, h));
      heights[z * sx + x] = h;

      const sandy = nSand.fbm2(x / 40, z / 40, 2) > -0.05;
      const gravelly = nGravel.fbm2(x / 30, z / 30, 2) > 0.2;
      const dirtDepth = 3 + ((rnd() * 2) | 0);
      let top, filler;
      if (h < WL - 1) { top = gravelly ? B.GRAVEL : sandy ? B.SAND : B.DIRT; filler = top === B.GRAVEL ? B.GRAVEL : B.DIRT; }
      else if (h <= WL + 1 && sandy) { top = B.SAND; filler = B.SAND; }
      else { top = B.GRASS; filler = B.DIRT; }

      for (let y = 0; y <= h; y++) {
        let id;
        if (y === 0 || (y === 1 && rnd() < 0.5)) id = B.BEDROCK;
        else if (y === h) id = top;
        else if (y > h - dirtDepth) id = filler;
        else id = B.STONE;
        data[idx(x, y, z)] = id;
      }
      for (let y = h + 1; y < WL; y++) data[idx(x, y, z)] = B.WATER;
    }

    // 2. Cuevas (túneles por intersección de dos campos de ruido), lava en el fondo.
    for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
      const h = heights[z * sx + x];
      const maxY = !TC.caves ? 0 : h < WL + 1 ? h - 5 : h;
      for (let y = 2; y <= maxY; y++) {
        const a = nCaveA.noise3(x / 26, y / 16, z / 26);
        const b = nCaveB.noise3(x / 26, y / 16, z / 26);
        if (a * a + b * b < caveThreshold) {
          if (y <= TC.lavaLevel) data[idx(x, y, z)] = B.LAVA;
          else {
            const below = data[idx(x, y - 1, z)];
            data[idx(x, y, z)] = (below === B.STONE && rnd() < 0.006)
              ? (rnd() < 0.5 ? B.BROWN_MUSHROOM : B.RED_MUSHROOM) : B.AIR;
          }
        }
      }
    }
    // Los champiñones necesitan soporte opaco tras excavar.
    for (let i = 0; i < data.length; i++) {
      const id = data[i];
      if ((id === B.BROWN_MUSHROOM || id === B.RED_MUSHROOM) && (i < sx * sz || !BLOCKS[data[i - sx * sz]].opaque)) data[i] = B.AIR;
    }

    // 3. Vetas de mineral.
    const vein = (ore, count, maxY, size) => {
      for (let i = 0; i < count; i++) {
        let x = (rnd() * sx) | 0, y = 1 + ((rnd() * maxY) | 0), z = (rnd() * sz) | 0;
        const n = size + ((rnd() * size) | 0);
        for (let k = 0; k < n; k++) {
          if (getRaw(x, y, z) === B.STONE) setRaw(x, y, z, ore);
          const r = (rnd() * 6) | 0;
          if (r === 0) x++; else if (r === 1) x--; else if (r === 2) y++;
          else if (r === 3) y--; else if (r === 4) z++; else z--;
        }
      }
    };
    const vol = sx * sz / 65536 * TC.ores;
    vein(B.COAL_ORE, (900 * vol) | 0, Math.max(2, WL + 18), 6);
    vein(B.IRON_ORE, (450 * vol) | 0, Math.max(2, WL + 4), 4);
    vein(B.GOLD_ORE, (160 * vol) | 0, Math.max(2, WL - 12), 3);
    vein(B.GRAVEL, (200 * vol) | 0, Math.max(2, WL + 18), 10);
    vein(B.DIRT, (200 * vol) | 0, Math.max(2, WL + 18), 10);

    // 4. Árboles y flores.
    for (let z = 2; z < sz - 2; z++) for (let x = 2; x < sx - 2; x++) {
      const h = heights[z * sx + x];
      if (data[idx(x, h, z)] !== B.GRASS || data[idx(x, h + 1, z)] !== B.AIR) continue;
      const forest = nForest.fbm2(x / 55, z / 55, 2);
      const chance = (forest > 0.12 ? 0.035 : 0.003) * TC.trees;
      if (rnd() < chance) {
        this.placeTree(x, h, z, rnd, setRaw, getRaw);
      } else if (nFlower.noise2(x / 12, z / 12) > 0.35 && rnd() < 0.18 * TC.flowers) {
        setRaw(x, h + 1, z, nFlower.noise2(x / 40 + 9, z / 40) > 0 ? B.DANDELION : B.ROSE);
      }
    }

    this.computeHeightMap();
    this.computeBlockLight();

    // 5. Punto de aparición: tierra firme cerca del centro.
    const cx = sx >> 1, cz = sz >> 1;
    let best = null;
    for (let r = 0; r < Math.max(sx, sz) / 2 && !best; r++) {
      for (let dz = -r; dz <= r && !best; dz++) for (let dx = -r; dx <= r && !best; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = cx + dx, z = cz + dz;
        if (x < 0 || z < 0 || x >= sx || z >= sz) continue;
        const top = this.heightMap[z * sx + x];
        if (top >= WL && data[idx(x, top, z)] !== B.LEAVES && data[idx(x, top, z)] !== B.LOG) best = { x, z, top };
      }
    }
    if (!best) best = { x: cx, z: cz, top: this.heightMap[cz * sx + cx] };
    this.spawn = { x: best.x + 0.5, y: best.top + 1, z: best.z + 0.5 };
  }
}
