'use strict';

// =====================================================================
//  Herramientas de construcción de la versión 12 (Más herramientas, tecla Tab en el modo construcción):
//  - Tejado automático sobre la planta de verdad de la casa (también en L, en U o en T): a dos aguas, a cuatro aguas,
//    a un agua y mansarda (roof).
//  - Pincel de terreno: subir, bajar, allanar y suavizar el suelo con el clic derecho (brush).
//  - Plataforma con muros de contención y terrazas en una ladera (platform, terraces).
//  - Modo guía: una construcción guardada, como un holograma, para levantarla a mano bloque a bloque (guide).
//  - Regla (ruler) y rejilla (grid).
//  - Casa completa sobre una planta marcada o dibujada, como las de pueblo medieval: muros, ventanas con contraventanas,
//    puerta, plantas con escalera, chimenea y tejado de roble (house).
//  Los modos (pincel, guía, regla) se usan con el clic derecho y se dejan con Retroceso.
// =====================================================================

const TOOLS12 = {
  brushRadius: [2, 3, 4, 5, 6, 8, 10, 12],
  brushRate: 6,          // pincel: bloques por segundo (en el centro) al subir o bajar
  guideMax: 40000,       // modo guía: celdas que se dibujan como mucho a la vez
  gridSize: 48,          // rejilla: lado (en bloques)
};

// Bloques de terreno: los que el pincel y las terrazas pueden quitar, mover o añadir. (Lo demás —casas, árboles, vías—
// no se toca: la columna que lo tiene encima se deja como está.)
const TERRAIN12 = new Set([B.STONE, B.GRASS, B.DIRT, B.SAND, B.GRAVEL, B.SANDSTONE, B.GRANITE, B.DIORITE, B.ANDESITE,
  B.CLAY, B.SNOW, B.TERRACOTTA, B.GOLD_ORE, B.IRON_ORE, B.COAL_ORE]);

class BuildTools {
  constructor(game) {
    this.g = game;
    this.mode = null;        // null | 'brush' | 'guide' | 'ruler' | 'pin' | 'adjust' (los dos últimos, en copytools.js)
    this.brush = { op: 'raise', r: 4 };
    this.ruler = { a: null, b: null };
    this.guide = null;
    this.gridOn = false; this.gridStep = 4;
  }

  get w() { return this.g.world; }

  // ---------- Tejado ----------

  // La planta de la casa dentro de la selección: lo que está dentro de los muros (a la altura de lo alto de la selección).
  // Se mira desde fuera: lo que se alcanza desde el borde sin cruzar un bloque macizo, está fuera. Si no queda nada dentro
  // (por ejemplo, una ventana arriba del todo deja entrar «el exterior»), la selección entera.
  footprint(s) {
    const w = this.w, W = s.x1 - s.x0 + 3, D = s.z1 - s.z0 + 3, out = new Uint8Array(W * D), q = [];
    const solid = (i) => { const x = i % W + s.x0 - 1, z = Math.floor(i / W) + s.z0 - 1; return x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && !!BLOCKS[w.get(x, s.y1, z)].solid; };
    for (let i = 0; i < W; i++) { q.push(i, (D - 1) * W + i); }
    for (let j = 0; j < D; j++) { q.push(j * W, j * W + W - 1); }
    while (q.length) {
      const i = q.pop();
      if (out[i] || solid(i)) continue;
      out[i] = 1;
      const x = i % W, z = (i - x) / W;
      if (x > 0) q.push(i - 1); if (x < W - 1) q.push(i + 1); if (z > 0) q.push(i - W); if (z < D - 1) q.push(i + W);
    }
    const inside = new Set();
    let air = 0;
    for (let z = s.z0; z <= s.z1; z++) for (let x = s.x0; x <= s.x1; x++) {
      const i = (z - s.z0 + 1) * W + (x - s.x0 + 1);
      if (!out[i]) { inside.add(x + ',' + z); if (!BLOCKS[w.get(x, s.y1, z)].solid) air++; }
    }
    // Sin hueco dentro (muros abiertos, o una plataforma sin muros): la selección entera, en rectángulo.
    if (!air) for (let z = s.z0; z <= s.z1; z++) for (let x = s.x0; x <= s.x1; x++) inside.add(x + ',' + z);
    return inside;
  }

  // Tejado sobre la selección (Más herramientas → Tejado). o: { mat, style: gable | hip | shed | mansard, pitch:
  // steep | soft | spire, eave }. Sobre la planta de verdad: en una casa en L, cada ala con su tejado y sus limahoyas.
  roof(o) {
    const g = this.g, s = o.sel || g.selBounds();
    if (!s) { g.toast('Marca antes las dos esquinas de la casa (Z y X)'); return; }
    if ((s.x1 - s.x0 + 3) * (s.z1 - s.z0 + 3) > 40000) { g.toast('Casa demasiado grande para el tejado automático'); return; }
    const r = ROOF8[o.mat], w = this.w, ov = o.eave ? 1 : 0, base = s.y1 + 1;
    const plan = o.plan || this.footprint(s), mask = new Set(plan);
    // Alero: un bloque más alrededor (también en las esquinas).
    if (ov) for (const k of plan) { const [x, z] = k.split(',').map(Number); for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) mask.add((x + dx) + ',' + (z + dz)); }
    const has = (x, z) => mask.has(x + ',' + z);
    const run = (x, z, dx, dz) => { let n = 0; while (has(x + dx * (n + 1), z + dz * (n + 1))) n++; return n; };   // celdas seguidas hacia (dx, dz)
    // Altura de cada celda (t: en hileras desde el borde), el lado hacia el que sube (dir) o, en lo alto, la cumbrera (axis).
    const cells = new Map();
    if (o.style === 'hip' || o.style === 'mansard') {
      // A cuatro aguas: la distancia al exterior contando también en diagonal (así salen los faldones, las limatesas de las
      // esquinas y las limahoyas de los rincones de una planta en L).
      const q = [];
      for (const k of mask) { const [x, z] = k.split(',').map(Number); let edge = false; for (let dz = -1; dz <= 1 && !edge; dz++) for (let dx = -1; dx <= 1; dx++) if (!has(x + dx, z + dz)) { edge = true; break; } if (edge) { cells.set(k, { x, z, t: 0 }); q.push(k); } }
      for (let h = 0; h < q.length; h++) {
        const c = cells.get(q[h]);
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const k = (c.x + dx) + ',' + (c.z + dz); if (has(c.x + dx, c.z + dz) && !cells.has(k)) { cells.set(k, { x: c.x + dx, z: c.z + dz, t: c.t + 1 }); q.push(k); } }
      }
      const T = (x, z) => { const c = cells.get(x + ',' + z); return c ? c.t : -1; };
      for (const c of cells.values()) {
        const n4 = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => ({ dx, dz, t: T(c.x + dx, c.z + dz) }));
        const up = n4.filter((n) => n.t > c.t).sort((a, b) => b.t - a.t);
        if (up.length) { c.dir = dirIndex(up[0].dx, up[0].dz); continue; }
        const diag = [[1, 1], [1, -1], [-1, 1], [-1, -1]].find(([dx, dz]) => T(c.x + dx, c.z + dz) > c.t);
        if (diag) { c.dir = dirIndex(0, diag[1]); continue; }   // (esquina: la pieza toma sola su forma)
        const lowZ = T(c.x, c.z + 1) < c.t && T(c.x, c.z - 1) < c.t, lowX = T(c.x + 1, c.z) < c.t && T(c.x - 1, c.z) < c.t;
        if (lowZ) c.axis = 0; else if (lowX) c.axis = 1;
        else {
          // Lo alto de un ala de ancho par: dos hileras a la misma altura. Cada una sube hacia la otra (la vecina igual que
          // tiene detrás una más baja), y juntas hacen el pico; antes subían las dos hacia el mismo lado y salían dientes.
          const eq = n4.find((n) => n.t === c.t && T(c.x - n.dx, c.z - n.dz) < c.t) || n4.find((n) => n.t === c.t);
          if (eq) c.dir = dirIndex(eq.dx, eq.dz); else c.axis = 0;
        }
        if (lowZ && lowX) c.peak = true;
      }
    } else if (o.style === 'gable') {
      // A dos aguas: cada ala, con la cumbrera a lo largo de su lado largo (la tira más larga de celdas que la cruza).
      for (const k of mask) {
        const [x, z] = k.split(',').map(Number);
        const xp = run(x, z, 1, 0), xm = run(x, z, -1, 0), zp = run(x, z, 0, 1), zm = run(x, z, 0, -1);
        const alongX = xp + xm >= zp + zm, a = alongX ? zp : xp, b = alongX ? zm : xm;
        const c = { x, z, t: Math.min(a, b) };
        if (a === b) c.axis = alongX ? 0 : 1;
        else c.dir = alongX ? dirIndex(0, a > b ? 1 : -1) : dirIndex(a > b ? 1 : -1, 0);
        cells.set(k, c);
      }
    } else {
      // A un agua: sube hacia donde miras.
      const d = g.lastDir || { x: 0, z: -1 }, ax = Math.abs(d.x) > Math.abs(d.z), dx = ax ? Math.sign(d.x) : 0, dz = ax ? 0 : Math.sign(d.z) || -1, dir = dirIndex(dx, dz);
      for (const k of mask) { const [x, z] = k.split(',').map(Number); cells.set(k, { x, z, t: run(x, z, -dx, -dz), dir }); }
    }
    // Las piezas de cada celda: y (la de abajo) y las ids, según la inclinación.
    const K = 2;   // mansarda: hileras empinadas abajo
    const pieces = (c) => {
      const steepY = base + c.t, ridge = c.axis !== undefined;
      if (o.style === 'mansard') {
        if (c.t < K && !ridge) return [[base + 2 * c.t, r.spireLow + c.dir], [base + 2 * c.t + 1, r.spireHigh + c.dir]];
        const t2 = c.t - K, y = base + 2 * K + Math.floor(Math.max(0, t2) / 2);
        if (ridge || c.t < K) return [[c.t < K ? base + 2 * c.t : y, r.slab]];
        return [[y, (t2 % 2 ? r.softHigh : r.softLow) + c.dir]];
      }
      if (o.pitch === 'spire') {
        const y = base + 2 * c.t;
        if (c.peak) return [[y, r.narrow[0]], [y + 1, r.narrow[1]], [y + 2, r.narrow[2]]];
        if (ridge) return [[y, r.ridge + c.axis]];
        return [[y, r.spireLow + c.dir], [y + 1, r.spireHigh + c.dir]];
      }
      if (o.pitch === 'soft') return [[base + Math.floor(c.t / 2), ridge ? r.slab : (c.t % 2 ? r.softHigh : r.softLow) + c.dir]];
      return [[steepY, ridge ? r.ridge + c.axis : r.steep + c.dir]];
    };
    // Hastiales y huecos sobre los muros: con un bloque normal en la mano, se cierra lo que queda entre lo alto del muro y
    // el tejado (los triángulos de los extremos de un tejado a dos aguas o a un agua; con alero, la franja de encima del muro).
    const hand = itemOf(g.hotbar[g.slot]), hd = BLOCKS[hand];
    const fill = o.fill !== undefined ? o.fill : hd.shape === 'cube' && hd.opaque && hd.solid && !hd.paint ? hand : 0;
    const wall = (x, z) => plan.has(x + ',' + z) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => !plan.has((x + dx) + ',' + (z + dz))) && !!BLOCKS[w.get(x, s.y1, z)].solid;
    let filled = 0;
    const n = g.toolBulk((put) => {
      const set = (x, y, z, id) => { if (w.inBounds(x, y, z) && toolCanReplace(w.get(x, y, z))) put(x, y, z, id); };
      for (const c of cells.values()) {
        const ps = pieces(c);
        for (const [y, id] of ps) set(c.x, y, c.z, id);
        if (fill && wall(c.x, c.z)) for (let y = base; y < ps[0][0]; y++) { set(c.x, y, c.z, fill); filled++; }
      }
    });
    const names = { gable: 'a dos aguas', hip: 'a cuatro aguas', shed: 'a un agua', mansard: 'mansarda' };
    const shaped = plan.size < (s.x1 - s.x0 + 1) * (s.z1 - s.z0 + 1);
    if (!o.quiet) g.toast(`Tejado ${names[o.style]} de ${r.name}${shaped ? ' (sobre la planta de la casa)' : ''}: ${n} bloques` + (filled ? ' · hastiales con ' + BLOCKS[fill].name : ''));
    return n;
  }

  // ---------- Casa completa ----------

  // Bloques por su nombre (los de las versiones nuevas no tienen nombre en B).
  named(n) { this.ids = this.ids || {}; if (this.ids[n] === undefined) this.ids[n] = BLOCKS.findIndex((d) => d && d.name === n); return this.ids[n]; }

  // Materiales que se pueden elegir para muros, esquinas y suelos (nombres; los que no existan no salen). En los muros
  // vale también «el de la mano».
  houseMaterials() {
    const wall = ['Ladrillos de piedra', 'Ladrillos de piedra musgosos', 'Ladrillos de toba', 'Toba pulida', 'Piedra de catedral', 'Piedra de catedral lisa',
      'Piedra de catedral oscura', 'Sillería', 'Piedra lisa', 'Roca', 'Ladrillos', 'Ladrillo romano', 'Arenisca', 'Arenisca cortada', 'Mármol blanco',
      'Granito pulido', 'Bloque de cuarzo', 'Enlucido blanco', 'Enlucido crema', 'Enlucido ocre', 'Adobe blanco', 'Tablones de madera', 'Tablones de abeto',
      'Tablones de abedul', 'Tablones de roble oscuro', 'Tablones de cerezo', 'Tronco', 'Tronco de abeto'];
    const floor = ['Tablones de madera', 'Tablones de abeto', 'Tablones de abedul', 'Tablones de roble oscuro', 'Tablones de cerezo', 'Parqué oscuro', 'Piedra lisa', 'Ladrillos de piedra', 'Mármol blanco'];
    const ok = (l) => l.map((n) => [this.named(n), n]).filter(([i]) => i > 0);
    return { wall: ok(wall), floor: ok(floor) };
  }

  houseWindows() {
    return [['madera', 'Ventanas de madera con contraventanas', 'Panel de ventana de madera', true], ['madera2', 'Ventanas de madera', 'Panel de ventana de madera', false],
      ['blanca', 'Ventanas blancas con contraventanas', 'Panel de ventana blanca', true], ['cristal', 'Paneles de cristal', 'Panel de cristal', false], ['no', 'Sin ventanas', null, false]];
  }

  // Estilos: puntos de partida que rellenan las opciones (se puede cambiar cada una; el material de los muros, por
  // ejemplo, se elige aparte).
  houseStyles() {
    const N = (n) => this.named(n);
    return {
      medieval: { name: 'De piedra', wall: B.STONE_BRICK, ground: 0, corner: 0, floor: B.PLANKS, roof: 6, win: 'madera' },
      entramado: { name: 'Entramado (piedra abajo, madera arriba)', wall: B.PLANKS, ground: B.STONE_BRICK, corner: B.LOG, floor: B.PLANKS, roof: 6, win: 'madera' },
      enlucida: { name: 'Enlucida con sillería', wall: N('Enlucido blanco'), ground: 0, corner: N('Sillería'), floor: B.PLANKS, roof: 21, win: 'blanca' },
      ladrillo: { name: 'De ladrillo', wall: B.BRICK, ground: 0, corner: B.STONE_BRICK, floor: B.PLANKS, roof: 2, win: 'blanca' },
      montana: { name: 'De montaña', wall: B.SPRUCE_PLANKS, ground: B.COBBLE, corner: B.SPRUCE_LOG, floor: B.SPRUCE_PLANKS, roof: 25, win: 'madera' },
      sur: { name: 'Del sur (encalada)', wall: N('Adobe blanco'), ground: 0, corner: 0, floor: N('Parqué oscuro'), roof: 21, win: 'madera' },
    };
  }

  // Las plantas: para cada una, su suelo (yb), las filas libres (air), la del techo (ceil) y si el techo es de media losa.
  // h: altura libre del suelo al techo (2,5, 3, 3,5...). Con media altura el techo es una losa en la mitad de arriba del
  // bloque; si no, un bloque entero.
  houseLevels(y0, n, hBase, hUp) {
    const L = [];
    let yb = y0 + 1;
    for (let k = 0; k < n; k++) {
      const h = k === 0 ? hBase : hUp, half = h % 1 !== 0, air = Math.floor(h), S = air + 1;
      L.push({ yb, air, ceil: yb + air, half, S, h });
      yb += S;
    }
    return L;
  }

  // Una casa entera sobre la planta marcada (Más herramientas → Casa completa). La selección (Z y X) va en el suelo:
  // su altura de abajo es la del suelo de la casa. Si dentro hay un contorno dibujado con bloques encima del suelo, la
  // casa sigue ese contorno (en L, en U...); si no, ocupa el rectángulo.
  // o: { wall (-1: el de la mano), ground, corner (0: como el muro), floor, roof (material de ROOF8), shape, pitch, win,
  //      chimney, floors, hBase, hUp }.
  house(o) {
    const g = this.g, w = this.w, s0 = g.selBounds(), Nm = (n) => this.named(n);
    if (!s0) { g.toast('Marca antes con Z y X, en el suelo, las esquinas de la casa'); return 0; }
    const hand = itemOf(g.hotbar[g.slot]), hd = BLOCKS[hand];
    let wallMat = o.wall === -1 ? hand : o.wall;
    if (o.wall === -1 && !(hd.shape === 'cube' && hd.solid && !hd.paint)) { g.toast('Para muros «de la mano», lleva en la mano un bloque entero'); return 0; }
    if (!BLOCKS[wallMat] || !wallMat) wallMat = B.STONE_BRICK;
    const groundMat = o.ground || wallMat, cornerMat = o.corner || 0, floorMat = o.floor || B.PLANKS;
    const N = Math.max(1, Math.min(4, o.floors | 0)), y0 = s0.y0;
    const levels = this.houseLevels(y0, N, o.hBase || 3, o.hUp || o.hBase || 3), top = levels[N - 1].ceil;
    if (s0.x1 - s0.x0 < 4 || s0.z1 - s0.z0 < 4) { g.toast('La casa necesita al menos 5 × 5 bloques'); return 0; }
    if (s0.x1 - s0.x0 > 47 || s0.z1 - s0.z0 > 47) { g.toast('Casa demasiado grande (hasta 48 × 48)'); return 0; }
    if (top + 28 >= w.sy) { g.toast('No cabe: demasiado alto'); return 0; }
    const winDef = this.houseWindows().find((v) => v[0] === o.win) || this.houseWindows()[0];
    const WIN = winDef[2] ? Nm(winDef[2]) : 0, SHUT = winDef[3] ? Nm('Contraventana') : 0, STAIRS = Nm('Escaleras de madera');
    const fam = g.familyOf(floorMat), SLAB_UP = fam && fam.slab ? fam.slab + 1 : Nm('Losa de madera') + 1;
    const plan = this.footprint({ x0: s0.x0, z0: s0.z0, x1: s0.x1, z1: s0.z1, y0, y1: y0 + 1 });
    const P = (x, z) => plan.has(x + ',' + z), cells = [...plan].map((k) => k.split(',').map(Number));
    const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const isWall = (x, z) => { if (!P(x, z)) return false; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (!P(x + dx, z + dz)) return true; return false; };   // (también en diagonal: el rincón de una L)
    // Muro recto (no esquina): axis 0 = a lo largo de x, 1 = a lo largo de z; -1 si no lo es.
    const straight = (x, z) => {
      if (!isWall(x, z)) return -1;
      if ((!P(x, z + 1) || !P(x, z - 1)) && isWall(x + 1, z) && isWall(x - 1, z)) return 0;
      if ((!P(x + 1, z) || !P(x - 1, z)) && isWall(x, z + 1) && isWall(x, z - 1)) return 1;
      return -1;
    };
    const out = (x, z) => N4.find(([dx, dz]) => !P(x + dx, z + dz));   // hacia fuera
    const walls = cells.filter(([x, z]) => isWall(x, z)), inner = cells.filter(([x, z]) => !isWall(x, z));
    if (inner.length < 4) { g.toast('Planta demasiado estrecha: deja al menos 2 × 2 de hueco dentro'); return 0; }
    const isInner = (x, z) => P(x, z) && !isWall(x, z);
    // Ventanas: una de cada tres en los muros rectos, sin tocar las esquinas (las contraventanas van a los lados).
    // Repartidas en cada tramo de muro recto, centradas entre sus dos esquinas: a y b, pasos hasta la esquina de cada lado.
    const window = (x, z) => {
      if (!WIN) return false;
      const ax = straight(x, z); if (ax < 0) return false;
      const sx = ax === 0 ? 1 : 0, sz = ax === 1 ? 1 : 0, steps = (sg) => { let n = 1; while (straight(x + sx * sg * n, z + sz * sg * n) === ax && n < 64) n++; return n; };
      const a = steps(-1), b = steps(1), len = a + b;
      if (a < 2 || b < 2) return false;
      const start = 2 + Math.floor(((len - 4) % 3) / 2);
      return (a - start) % 3 === 0 && a >= start && b >= 2;
    };
    // La puerta: en el muro recto más cercano a ti.
    const pp = g.player.pos;
    let door = null, best = Infinity;
    for (const [x, z] of walls) { if (straight(x, z) < 0) continue; const d = Math.hypot(x + 0.5 - pp.x, z + 0.5 - pp.z); if (d < best) { best = d; door = [x, z]; } }
    if (!door) { g.toast('No encuentro un muro recto para la puerta'); return 0; }
    const dOut = out(door[0], door[1]), inward = dirIndex(-dOut[0], -dOut[1]);
    const nearDoor = (x, z) => Math.abs(x - door[0]) + Math.abs(z - door[1]) <= 1;
    const glass = (x, z) => window(x, z) && Math.abs(x - door[0]) + Math.abs(z - door[1]) > 1;
    // Filas de ventana de cada planta: la segunda fila libre (y la tercera, si la planta es alta).
    const winRows = (L) => (L.air >= 4 ? [L.yb + 1, L.yb + 2] : L.air >= 2 ? [L.yb + 1] : []);
    // La escalera (si hay más de una planta): un tramo por planta, de tantos escalones como bloques sube, a lo largo de un
    // muro recto y lejos de la puerta. Los tramos van de ida y vuelta: al final de cada uno, un rellano (un bloque de suelo
    // libre en los dos carriles); desde él se da la vuelta y el tramo siguiente sube por el carril de al lado (uno más
    // adentro), en sentido contrario. Así ninguno queda encima de otro y no se choca al subir. El primer escalón queda a
    // un bloque del muro de enfrente, con sitio para llegar a él. Si no cabe, de mano.
    let stair = null, ladder = null;
    const flights = [];
    if (N > 1) {
      // Posiciones a lo largo del muro (índice) de cada tramo, empezando en 0 hacia +.
      let start = 0, lo = -1, hi = 0;
      for (let k = 0; k < N - 1; k++) {
        const dir = k % 2 ? -1 : 1, S = levels[k].S, idx = Array.from({ length: S }, (_, j) => start + dir * j);
        const landing = idx[S - 1] + dir;
        flights.push({ lane: k % 2, dir, idx, landing });
        lo = Math.min(lo, ...idx, landing); hi = Math.max(hi, ...idx, landing);
        start = idx[S - 1];   // (el siguiente arranca a la altura del último escalón, en el otro carril, mirando al rellano)
      }
      for (const f of flights) { f.idx = f.idx.map((i) => i - lo); f.landing -= lo; }
      const len = hi - lo + 1, lanes = N > 2 ? 2 : 1, first = flights[0].idx[0];
      best = -1;
      for (const [x, z] of walls) {
        const a = straight(x, z); if (a < 0) continue;
        const o2 = out(x, z), ix = x - o2[0], iz = z - o2[1];
        for (const sg of [1, -1]) {
          const ax = a === 0 ? sg : 0, az = a === 1 ? sg : 0;
          const cell = (lane, i) => [ix - o2[0] * lane + ax * i, iz - o2[1] * lane + az * i];
          const okCell = ([cx, cz]) => isInner(cx, cz) && !nearDoor(cx, cz) && Math.abs(cx - door[0]) + Math.abs(cz - door[1]) > 2;
          let ok = true;
          for (let i = 0; i < len && ok; i++) for (let l = 0; l < lanes && ok; l++) ok = okCell(cell(l, i)) && (l > 0 || straight(x + ax * i, z + az * i) === a);
          // (los rellanos están dentro de len; con una sola escalera, el de arriba basta en su carril)
          if (!ok) continue;
          const d = Math.abs(ix - door[0]) + Math.abs(iz - door[1]);
          if (d > best) {
            best = d;
            stair = { keep: [cell(0, first - 1), ...flights.flatMap((f) => (lanes > 1 ? [cell(0, f.landing), cell(1, f.landing)] : [cell(0, f.landing)]))], flights: flights.map((f, k) => ({ landing: lanes > 1 ? [cell(f.lane, f.landing), cell(1 - f.lane, f.landing)] : [cell(0, f.landing)], cells: f.idx.map((i) => cell(f.lane, i)), id: BLOCKS[STAIRS].place({ n: [0, 1, 0], look: { x: ax * f.dir, y: 0, z: az * f.dir }, upper: false }), k })) };
          }
        }
      }
      if (!stair) {
        best = -1;
        for (const [x, z] of inner) for (const [dx, dz] of N4) {
          const wx = x + dx, wz = z + dz;
          if (!isWall(wx, wz) || glass(wx, wz) || nearDoor(wx, wz)) continue;
          const d = Math.abs(x - door[0]) + Math.abs(z - door[1]);
          if (d > best) { best = d; ladder = { x, z, id: B.LADDER + dirIndex(dx, dz) }; }
        }
      }
    }
    const busy = new Set((stair ? [...stair.keep, ...stair.flights.flatMap((f) => f.cells)] : ladder ? [[ladder.x, ladder.z]] : []).map(([x, z]) => x + ',' + z));
    // El centro (para los faroles): la celda de dentro más lejos de los muros.
    let center = null, cd = -1;
    for (const [x, z] of inner) { if (busy.has(x + ',' + z)) continue; let d = Infinity; for (const [wx, wz] of walls) d = Math.min(d, Math.max(Math.abs(wx - x), Math.abs(wz - z))); if (d > cd) { cd = d; center = [x, z]; } }
    const free = (id) => toolCanReplace(id) || this.isTerrain(id);
    const ops = [g.undoStack.length];
    const n = g.toolBulk((put) => {
      const set = (x, y, z, id) => { if (w.inBounds(x, y, z) && free(w.get(x, y, z))) put(x, y, z, id); };
      // Despejar (terreno y plantas) la planta y un bloque alrededor, hasta encima del tejado.
      const ext = Math.ceil(Math.max(s0.x1 - s0.x0, s0.z1 - s0.z0) / 2) + 6;
      for (let z = s0.z0 - 1; z <= s0.z1 + 1; z++) for (let x = s0.x0 - 1; x <= s0.x1 + 1; x++) {
        let near = false; for (let dz = -1; dz <= 1 && !near; dz++) for (let dx = -1; dx <= 1; dx++) if (P(x + dx, z + dz)) { near = true; break; }
        if (!near) continue;
        for (let y = y0 + 1; y <= top + ext; y++) { const id = w.get(x, y, z); if (id !== B.AIR && free(id)) put(x, y, z, B.AIR); }
      }
      for (const [x, z] of cells) {
        const wall = isWall(x, z), corner = wall && cornerMat && straight(x, z) < 0;
        // Cimientos hasta el suelo firme, y el suelo.
        for (let y = y0 - 1; y > y0 - 9 && y > 0 && !BLOCKS[w.get(x, y, z)].solid; y--) put(x, y, z, groundMat);
        put(x, y0, z, wall ? (corner ? cornerMat : groundMat) : floorMat);
        levels.forEach((L, k) => {
          const mat = corner ? cornerMat : k === 0 ? groundMat : wallMat, rows = winRows(L);
          for (let y = L.yb; y < L.ceil; y++) put(x, y, z, !wall ? B.AIR : rows.includes(y) && glass(x, z) ? WIN : mat);
          put(x, L.ceil, z, wall ? mat : L.half ? SLAB_UP : floorMat);   // techo: media losa (en la mitad de arriba) o bloque entero
        });
      }
      // Contraventanas, por fuera, a los dos lados de cada ventana.
      if (SHUT) for (const [x, z] of walls) {
        if (!glass(x, z)) continue;
        const a = straight(x, z), o2 = out(x, z), side = a === 0 ? [1, 0] : [0, 1];
        for (const L of levels) for (const y of winRows(L)) for (const sg of [1, -1]) set(x + side[0] * sg + o2[0], y, z + side[1] * sg + o2[1], SHUT + dirIndex(-o2[0], -o2[1]));
      }
      // Puerta, con el paso de delante despejado (y un escalón si hace falta) y una antorcha al lado, por fuera.
      const [dx, dz] = door, fx = dx + dOut[0], fz = dz + dOut[1];
      put(dx, y0 + 1, dz, B.DOOR + inward); put(dx, y0 + 2, dz, B.DOOR + inward + 8);
      if (levels[0].air < 3) put(dx, y0 + 3, dz, groundMat);   // (techo bajo: encima de la puerta, muro)
      if (!BLOCKS[w.get(fx, y0, fz)].solid) put(fx, y0, fz, groundMat);
      for (let y = y0 + 1; y <= y0 + 2; y++) set(fx, y, fz, B.AIR);
      const side = straight(dx, dz) === 0 ? [1, 0] : [0, 1];
      for (const sg of [1, -1]) {
        const tx = dx + side[0] * sg, tz = dz + side[1] * sg;
        if (isWall(tx, tz) && !glass(tx, tz)) { set(tx + dOut[0], y0 + 2, tz + dOut[1], B.TORCH + 1 + dirIndex(-dOut[0], -dOut[1])); break; }
      }
      // Escalera: en cada planta, su tramo (un escalón por bloque hasta el suelo de la de arriba), con el hueco del techo
      // abierto encima de todos menos el último, que ocupa la fila del techo.
      if (stair) for (const f of stair.flights) {
        const L = levels[f.k];
        f.cells.forEach(([x, z], j) => { put(x, L.yb + j, z, f.id); if (j < f.cells.length - 1) put(x, L.ceil, z, B.AIR); });
        // Con el techo bajo (menos de 2,8), al pisar el primer escalón aún se tiene medio cuerpo sobre el sitio de
        // arranque y la cabeza da en el techo de encima: ahí también, hueco.
        if (L.h < 2.8) { const [x, z] = f.k === 0 ? stair.keep[0] : stair.flights[f.k - 1].landing.find(([lx, lz]) => lx === f.cells[0][0] - (f.cells[1][0] - f.cells[0][0]) && lz === f.cells[0][1] - (f.cells[1][1] - f.cells[0][1])) || stair.keep[0]; put(x, L.ceil, z, B.AIR); }
      }
      if (ladder) for (let k = 0; k < N - 1; k++) for (let y = levels[k].yb; y <= levels[k].ceil; y++) put(ladder.x, y, ladder.z, ladder.id);
      // Un farol colgado del techo en cada planta.
      if (center) for (const L of levels) put(center[0], L.ceil - 1, center[1], B.LANTERN + 1);
    });
    if (!n) return 0;
    // El tejado, sobre la misma planta (los hastiales, del material de los muros de arriba).
    const sel = { x0: s0.x0, y0, z0: s0.z0, x1: s0.x1, y1: top, z1: s0.z1 };
    const topMat = N > 1 ? wallMat : groundMat;
    const r = this.roof({ mat: o.roof >= 0 && ROOF8[o.roof] ? o.roof : 6, style: o.shape || 'gable', pitch: o.pitch || 'steep', eave: true, sel, plan, fill: topMat, quiet: true }) || 0;
    // La chimenea: una hoguera junto a un muro sin ventanas, donde el tejado queda más alto (bajo la cumbrera), y la
    // chimenea de piedra hasta atravesarlo, con su remate con tapa y una aguja.
    let chim = 0;
    const roofTop = (x, z) => { let y = top + 30; while (y > top && w.get(x, y, z) === B.AIR) y--; return y; };
    let fire = null; best = -1;
    if (o.chimney !== false) for (const [x, z] of inner) {
      if (busy.has(x + ',' + z) || (center && x === center[0] && z === center[1])) continue;
      if (!N4.some(([dx, dz]) => isWall(x + dx, z + dz) && !glass(x + dx, z + dz) && !nearDoor(x + dx, z + dz))) continue;
      if (Math.abs(x - door[0]) + Math.abs(z - door[1]) <= 2) continue;
      const h = roofTop(x, z);
      if (h > best) { best = h; fire = [x, z]; }
    }
    if (fire) {
      const STACK = Nm('Chimenea de piedra'), CAP = Nm('Remate de chimenea con tapa (piedra)'), SPIRE = Nm('Aguja de torre'), FIRE = Nm('Hoguera');
      const [x, z] = fire, h = roofTop(x, z);
      chim = g.toolBulk((put) => {
        put(x, y0 + 1, z, FIRE);
        for (let y = y0 + 3; y <= h + 1; y++) put(x, y, z, STACK);
        put(x, h + 2, z, CAP); put(x, h + 3, z, SPIRE);
      });
    }
    // Todo junto en un solo deshacer.
    const parts = g.undoStack.splice(ops[0]);
    if (parts.length) {
      // (Lo de los primeros, lo último: si una celda cambió dos veces, queda como estaba al empezar.)
      const cat = (k) => { const l = parts.slice().reverse().filter((p) => p[k]).flatMap((p) => p[k]); return l.length ? l : null; };
      g.pushUndo({ idx: Int32Array.from(parts.flatMap((p) => [...p.idx])), old: Uint16Array.from(parts.flatMap((p) => [...p.old])), paint: cat('paint'), shape: cat('shape'), signs: cat('signs'), wet: cat('wet'), full: parts.every((p) => p.full) });
    }
    this.lastHouse = { stair, ladder, levels, y0 };   // (para las pruebas: por dónde se sube)
    g.sel.a = g.sel.b = null; g.updateBuildPanel();
    const f = (v) => String(v).replace('.', ',');
    g.toast(`Casa de ${N} planta${N > 1 ? 's' : ''} (${f(levels[0].h)}${N > 1 && levels[1].h !== levels[0].h ? ' y ' + f(levels[1].h) : ''} de techo)${plan.size < (s0.x1 - s0.x0 + 1) * (s0.z1 - s0.z0 + 1) ? ', sobre el contorno dibujado' : ''}: ${n + r + chim} bloques · Ctrl+Z la quita entera`);
    return n + r + chim;
  }

  // ---------- Terreno: lo común ----------

  isTerrain(id) { return TERRAIN12.has(id); }

  // Lo alto del terreno en la columna (x, z): { y, top, sub } o null si encima del terreno hay algo que no se toca (una
  // casa, un árbol, una vía...). Las plantas y la nieve en capa no cuentan: se quitan o se mueven con el suelo.
  surface(x, z) {
    const w = this.w;
    if (!w.inBounds(x, 0, z)) return null;
    for (let y = w.sy - 1; y > 0; y--) {
      const id = w.get(x, y, z);
      if (id === B.AIR || BLOCKS[id].plant || BLOCKS[id].shape === 'cross' || BLOCKS[id].liquid) continue;
      if (!this.isTerrain(id)) return null;
      const below = w.get(x, y - 1, z);
      return { y, top: id, sub: this.isTerrain(below) && below !== B.GRASS ? below : id === B.GRASS ? B.DIRT : id };
    }
    return null;
  }

  // Lleva lo alto de la columna a la altura ny (setBlock: con su luz, su agua y su red; se deshace junto con lo demás).
  setHeight(x, z, col, ny) {
    const g = this.g, w = this.w;
    if (ny === col.y || ny < 1 || ny >= w.sy - 2) return false;
    if (ny > col.y) {
      for (let y = col.y + 1; y <= ny; y++) if (!toolCanReplace(w.get(x, y, z))) return false;   // (algo encima: no se sube)
      g.setBlock(x, col.y, z, col.sub);
      for (let y = col.y + 1; y < ny; y++) g.setBlock(x, y, z, col.sub);
      g.setBlock(x, ny, z, col.top);
    } else {
      const plant = w.get(x, col.y + 1, z);
      for (let y = col.y; y > ny; y--) g.setBlock(x, y, z, B.AIR);
      g.setBlock(x, ny, z, col.top);
      if (plant !== B.AIR && BLOCKS[plant].plant) { g.setBlock(x, col.y + 1, z, B.AIR); g.setBlock(x, ny + 1, z, plant); }
    }
    return true;
  }

  // ---------- Pincel de terreno ----------

  startBrush(op, r) {
    this.setMode('brush');
    Object.assign(this.brush, { op, r, acc: new Map(), level: null });
    this.g.toast('Pincel de terreno: clic derecho (mantenlo pulsado) · 1-4 modo · [ y ] radio · Retroceso salir');
  }

  brushNames() { return { raise: 'Subir', lower: 'Bajar', flatten: 'Allanar', smooth: 'Suavizar' }; }

  // Una pasada del pincel donde apuntas (el clic derecho se repite mientras se mantiene: Game.doMouseAction).
  brushStep(dt) {
    const g = this.g, h = g.target, B0 = this.brush;
    if (!h) return;
    if (g.survival.on) { g.toast('En survival no se puede usar el pincel de terreno'); return; }
    if (!this.stroke) { this.stroke = new Map(); B0.level = null; B0.acc = new Map(); }
    const R = B0.r, cx = h.x, cz = h.z, cols = [];
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const d = Math.hypot(dx, dz);
      if (d > R + 0.3) continue;
      const col = this.surface(cx + dx, cz + dz);
      if (col) cols.push({ x: cx + dx, z: cz + dz, col, f: Math.max(0, 1 - (d / (R + 0.5)) ** 2) });   // (más fuerte en el centro)
    }
    if (!cols.length) return;
    // Allanar: a la altura de donde empezaste (el bloque al que apuntabas al pulsar).
    if (B0.op === 'flatten' && B0.level === null) { const c0 = this.surface(cx, cz); B0.level = c0 ? c0.y : h.y; }
    const H = new Map(cols.map((c) => [c.x + ',' + c.z, c.col.y]));
    const avg = (x, z) => { let s = 0, n = 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const v = H.has((x + dx) + ',' + (z + dz)) ? H.get((x + dx) + ',' + (z + dz)) : null; const c = v === null ? this.surface(x + dx, z + dz) : null; const y = v !== null ? v : c ? c.y : null; if (y !== null) { s += y; n++; } } return n ? s / n : null; };
    const plan = [];
    for (const c of cols) {
      const k = c.x + ',' + c.z;
      let want = c.col.y;
      if (B0.op === 'raise' || B0.op === 'lower') {
        const a = (B0.acc.get(k) || 0) + c.f * TOOLS12.brushRate * dt;
        const n = Math.floor(a);
        B0.acc.set(k, a - n);
        want = c.col.y + (B0.op === 'raise' ? n : -n);
      } else if (B0.op === 'flatten') {
        if (c.f < 0.15) continue;
        want = c.col.y + Math.sign(B0.level - c.col.y);
      } else {
        const m = avg(c.x, c.z);
        if (m === null) continue;
        const d = (m - c.col.y) * Math.min(1, c.f * 1.4);
        want = c.col.y + (Math.abs(d) >= 0.5 ? Math.sign(d) : 0);
      }
      if (want !== c.col.y) plan.push([c, want]);
    }
    if (!plan.length) return;
    const prev = g.handOp;
    g.handOp = this.stroke;
    try { for (const [c, want] of plan) this.setHeight(c.x, c.z, c.col, want); } finally { g.handOp = prev; }
    g.swingT = 1;
  }

  // Al soltar el clic: todo el trazo, de una vez, en el deshacer (Ctrl+Z).
  endStroke() {
    const m = this.stroke;
    this.stroke = null;
    if (!m || !m.size) return;
    const g = this.g;
    g.pushUndo({ idx: Int32Array.from(m.keys()), old: Uint16Array.from(m.values()), paint: null, shape: null });
  }

  // ---------- Plataforma y terrazas (muros de contención) ----------

  // Material del muro: el bloque de la mano si es un bloque normal; si no, ladrillo de piedra.
  wallBlock() {
    const g = this.g, hand = itemOf(g.hotbar[g.slot]), hd = BLOCKS[hand];
    return hd.shape === 'cube' && hd.solid && hd.opaque && !hd.paint && !this.isTerrain(hand) ? hand : B.STONE_BRICK;
  }

  // Lleva cada columna de la selección a su altura (want: Map 'x,z' -> y) y levanta muros de contención donde dos
  // columnas vecinas quedan a distinta altura: el muro va en la más alta, desde el pie (la altura de la vecina) hasta
  // arriba, en vez de tierra. parapet: un bloque más de muro encima, como pretil.
  shapeGround(want, opts) {
    if (this.g.survival.on) { this.g.toast('En survival no se puede mover el terreno de golpe'); return 0; }
    const g = this.g, w = this.w, mat = this.wallBlock(), cols = new Map();
    for (const k of want.keys()) { const [x, z] = k.split(',').map(Number); const c = this.surface(x, z); if (c) cols.set(k, c); }
    if (!cols.size) { g.toast('Ahí no hay terreno que mover (o tiene encima casas, árboles o vías)'); return 0; }
    // La altura final de las vecinas de fuera de la selección: la que tienen.
    const finalY = (x, z) => { const k = x + ',' + z; if (cols.has(k)) return want.get(k); const c = this.surface(x, z); return c ? c.y : null; };
    const prev = g.handOp, op = new Map();
    g.handOp = op;
    let walls = 0;
    try {
      for (const [k, c] of cols) { const [x, z] = k.split(',').map(Number); this.setHeight(x, z, c, want.get(k)); }
      for (const [k] of cols) {
        const [x, z] = k.split(',').map(Number), y = want.get(k);
        let foot = y;
        for (const [dx, dz] of DIR_XZ) { const ny = finalY(x + dx, z + dz); if (ny !== null && ny < foot) foot = ny; }
        if (foot >= y) continue;
        for (let yy = foot + 1; yy <= y; yy++) g.setBlock(x, yy, z, mat);
        if (opts.parapet && toolCanReplace(w.get(x, y + 1, z))) g.setBlock(x, y + 1, z, mat);
        walls++;
      }
    } finally { g.handOp = prev; }
    if (op.size) g.pushUndo({ idx: Int32Array.from(op.keys()), old: Uint16Array.from(op.values()), paint: null, shape: null });
    g.updateBuildPanel();
    return { cols: cols.size, walls, mat };
  }

  // Plataforma: la selección, llana a la altura de su suelo (la esquina más baja), con muros de contención en el borde.
  platform(opts) {
    const g = this.g, s = g.selBounds();
    if (!s) { g.toast('Marca antes con Z y X la zona de la plataforma (su altura: la del suelo que quieres)'); return; }
    if ((s.x1 - s.x0 + 1) * (s.z1 - s.z0 + 1) > 20000) { g.toast('Zona demasiado grande'); return; }
    const want = new Map();
    for (let z = s.z0; z <= s.z1; z++) for (let x = s.x0; x <= s.x1; x++) want.set(x + ',' + z, s.y0);
    const r = this.shapeGround(want, opts);
    if (r) g.toast(`Plataforma a la altura ${s.y0}: ${r.cols} columnas · muros de ${BLOCKS[r.mat].name}`);
  }

  // Terrazas: la ladera de la selección, en escalones de step bloques de alto que siguen las curvas de nivel, con muros
  // de contención entre uno y otro.
  terraces(opts) {
    const g = this.g, s = g.selBounds();
    if (!s) { g.toast('Marca antes con Z y X la ladera'); return; }
    if ((s.x1 - s.x0 + 1) * (s.z1 - s.z0 + 1) > 20000) { g.toast('Zona demasiado grande'); return; }
    const H = new Map();
    let lo = Infinity;
    for (let z = s.z0; z <= s.z1; z++) for (let x = s.x0; x <= s.x1; x++) { const c = this.surface(x, z); if (c) { H.set(x + ',' + z, c.y); lo = Math.min(lo, c.y); } }
    if (!H.size) { g.toast('Ahí no hay terreno que mover'); return; }
    // (Suavizado antes de escalonar: si no, cada bloque suelto del terreno hacía un escalón.)
    const step = Math.max(1, opts.step | 0), want = new Map();
    for (const [k] of H) {
      const [x, z] = k.split(',').map(Number);
      let sum = 0, n = 0;
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) { const v = H.get((x + dx) + ',' + (z + dz)); if (v !== undefined) { sum += v; n++; } }
      want.set(k, lo + Math.round((sum / n - lo) / step) * step);
    }
    const r = this.shapeGround(want, opts);
    if (r) g.toast(`Terrazas de ${step} de alto: ${r.cols} columnas · muros de ${BLOCKS[r.mat].name}`);
  }

  // ---------- Modos (pincel, guía, regla) ----------

  setMode(m) {
    if (this.mode === m) return;
    if (this.mode === 'guide') this.dropGuide();
    if (this.mode === 'ruler') this.ruler = { a: null, b: null };
    this.endStroke();
    const was = this.mode;
    this.mode = m;
    if (was === 'pin' || was === 'adjust') this.g.copy.leave(was);
    if (m) this.g.stamp = null;
    this.drawInfo(true);
  }

  exit() {
    if (!this.mode) return false;
    const names = { brush: 'Pincel de terreno desactivado', guide: 'Modo guía desactivado', ruler: 'Regla desactivada', pin: 'Copia suelta', adjust: 'Selección ajustada' };
    this.g.toast(names[this.mode]);
    this.setMode(null);
    return true;
  }

  // Clic derecho con un modo activo: true si lo usa el modo.
  rightClick(dt) {
    if (this.mode === 'brush') { if (!this.g.guestBlocked('tools')) this.brushStep(dt); return true; }
    if (this.mode === 'ruler') { this.rulerClick(); return true; }
    if (this.mode === 'pin') { this.g.pasteAll(); return true; }
    if (this.mode === 'guide' && !this.guide.at) { this.anchorGuide(); return true; }
    return false;
  }

  // Teclas con un modo activo: true si las usa.
  key(code) {
    if (this.mode !== 'brush') return false;
    const ops = ['raise', 'lower', 'flatten', 'smooth'], i = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(code);
    if (i >= 0) { this.brush.op = ops[i]; this.g.toast('Pincel: ' + this.brushNames()[ops[i]]); return true; }
    if (code === 'BracketLeft' || code === 'BracketRight') {
      const R = TOOLS12.brushRadius, j = Math.max(0, Math.min(R.length - 1, R.indexOf(this.brush.r) + (code === 'BracketRight' ? 1 : -1)));
      this.brush.r = R[j < 0 ? 3 : j]; this.g.toast('Pincel: radio ' + this.brush.r); return true;
    }
    return false;
  }

  // ---------- Regla ----------

  rulerClick() {
    const h = this.g.target;
    if (!h) return;
    const p = [h.x, h.y, h.z];
    if (!this.ruler.a || this.ruler.b) this.ruler = { a: p, b: null };
    else this.ruler.b = p;
    Sound.click();
  }

  measure(a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], hz = Math.hypot(dx, dz);
    return { dx, dy, dz, n: [Math.abs(dx) + 1, Math.abs(dy) + 1, Math.abs(dz) + 1], dist: Math.hypot(dx, dy, dz), hz, slope: hz ? Math.round(Math.abs(dy) / hz * 100) : null };
  }

  // ---------- Modo guía ----------

  // Con una construcción ya en la copia (Construcciones guardadas → Guía): se mueve con la mirada (O la gira) hasta que
  // el clic derecho la deja fija; luego se ven en transparente los bloques que faltan (en rojo, los que sobran o no
  // son los que van) y se construye a mano. La rueda (clic central) en un hueco de la guía coge el bloque que va ahí.
  startGuide(name, layers) {
    if (!this.g.clipboard) return;
    this.setMode('guide');
    this.guide = { name, at: null, layers: !!layers, cb: null, dirty: true, t: 0, mesh: null, bad: null, done: 0, total: 0, layer: null };
    this.g.toast(`Guía "${name}": clic derecho para ponerla · O girar · Retroceso salir`);
  }

  guideOrigin() {
    const g = this.g, h = g.target, cb = g.clipboard;
    if (!h || !cb) return null;
    return [h.x + h.n[0] - Math.floor(cb.sx / 2), h.y + h.n[1], h.z + h.n[2] - Math.floor(cb.sz / 2)];
  }

  anchorGuide() {
    const o = this.guideOrigin();
    if (!o) return;
    const G = this.guide;
    G.at = o; G.cb = this.g.clipboard; G.dirty = true;
    Sound.click();
    this.g.toast(`Guía "${G.name}" puesta: construye lo transparente (en rojo, lo que sobra) · rueda en un hueco: coger su bloque · Retroceso salir`);
  }

  // El bloque que va en (x, y, z) según la guía (o null).
  guideWant(x, y, z) {
    const G = this.guide;
    if (!G || !G.at) return null;
    const cb = G.cb, lx = x - G.at[0], ly = y - G.at[1], lz = z - G.at[2];
    if (lx < 0 || ly < 0 || lz < 0 || lx >= cb.sx || ly >= cb.sy || lz >= cb.sz) return null;
    const id = cb.data[(ly * cb.sz + lz) * cb.sx + lx];
    return id === B.AIR || BLOCKS[id].liquid ? null : id;
  }

  // ¿Está bien lo que hay? (Lo mismo, o la misma pieza con otra forma que toma sola: vallas, vías...)
  guideOk(have, want) { return have === want || (itemOf(have) === itemOf(want) && !!(BLOCKS[want].shapeFn || BLOCKS[want].shapeKey)); }

  guideScan() {
    const G = this.guide, w = this.w, cb = G.cb, [ox, oy, oz] = G.at;
    const todo = [], bad = [];
    let done = 0, total = 0, low = Infinity;
    for (let y = 0; y < cb.sy; y++) for (let z = 0; z < cb.sz; z++) for (let x = 0; x < cb.sx; x++) {
      const id = cb.data[(y * cb.sz + z) * cb.sx + x];
      if (id === B.AIR || BLOCKS[id].liquid) continue;
      total++;
      const have = w.get(ox + x, oy + y, oz + z);
      if (this.guideOk(have, id)) { done++; continue; }
      if (y < low) low = y;
      if (toolCanReplace(have)) todo.push([ox + x, oy + y, oz + z, id]); else bad.push([ox + x, oy + y, oz + z]);
    }
    G.done = done; G.total = total; G.layer = low === Infinity ? null : low;
    let show = todo;
    if (G.layers && G.layer !== null) show = todo.filter((c) => c[1] === oy + G.layer);
    return { show: show.slice(0, TOOLS12.guideMax), bad: bad.slice(0, 4000) };
  }

  // El holograma: los bloques que faltan, con su forma y su textura, medio transparentes; y lo que sobra, con un recuadro rojo.
  guideDraw() {
    const g = this.g, G = this.guide, { show, bad } = this.guideScan();
    this.dropGuideMesh();
    const geos = this.itemGeos || (this.itemGeos = new Map());
    const pos = [], uv = [], col = [], idx = [];
    for (const [x, y, z, id] of show) {
      let ge = geos.get(id);
      if (!ge) { ge = buildItemGeometry(id); geos.set(id, ge); }
      const P = ge.attributes.position.array, U = ge.attributes.uv.array, C = ge.attributes.color.array, I = ge.index.array, base = pos.length / 3;
      for (let i = 0; i < P.length; i += 3) pos.push(P[i] + x + 0.5, P[i + 1] + y + 0.5, P[i + 2] + z + 0.5);
      for (const v of U) uv.push(v);
      for (const v of C) col.push(v);
      for (const v of I) idx.push(v + base);
    }
    const grp = new THREE.Group();
    if (pos.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
      const mat = this.guideMat || (this.guideMat = new THREE.MeshBasicMaterial({ map: Textures.texture, vertexColors: true, transparent: true, opacity: 0.45, depthWrite: false, alphaTest: 0.05 }));
      const m = new THREE.Mesh(geo, mat);
      m.renderOrder = 3;
      grp.add(m);
    }
    if (bad.length) {
      const lp = [], e = 0.03;
      for (const [x, y, z] of bad) {
        const a = [x - e, y - e, z - e], b = [x + 1 + e, y + 1 + e, z + 1 + e];
        const c = [[a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], a[1], b[2]], [a[0], a[1], b[2]], [a[0], b[1], a[2]], [b[0], b[1], a[2]], [b[0], b[1], b[2]], [a[0], b[1], b[2]]];
        for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) lp.push(...c[i], ...c[j]);
      }
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
      grp.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xff3030, depthTest: false, transparent: true })));
    }
    g.scene.add(grp);
    G.mesh = grp;
    G.dirty = false;
  }

  dropGuideMesh() {
    const G = this.guide;
    if (!G || !G.mesh) return;
    this.g.scene.remove(G.mesh);
    G.mesh.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material !== this.guideMat) o.material.dispose(); });
    G.mesh = null;
  }

  dropGuide() { this.dropGuideMesh(); this.guide = null; }

  // Un bloque ha cambiado (Game.setBlock / bulk): si es dentro de la guía, a redibujarla.
  touched(x, y, z) {
    const G = this.guide;
    if (!G || !G.at || G.dirty) return;
    const cb = G.cb, [ox, oy, oz] = G.at;
    if (x >= ox && y >= oy && z >= oz && x < ox + cb.sx && y < oy + cb.sy && z < oz + cb.sz) G.dirty = true;
  }

  // Rueda (clic central) en un hueco de la guía: el bloque que va ahí, a la mano. true si lo ha hecho.
  guidePick() {
    const g = this.g, h = g.target;
    if (this.mode !== 'guide' || !h || !h.n) return false;
    const c = [[h.x + h.n[0], h.y + h.n[1], h.z + h.n[2]], [h.x, h.y, h.z]].find(([x, y, z]) => { const want = this.guideWant(x, y, z); return want && !this.guideOk(g.world.get(x, y, z), want); });
    if (!c) return false;
    const id = this.guideWant(...c), item = itemOf(id), i = g.hotbar.indexOf(item);
    if (g.survival.on) g.bag.pick(item); else if (i >= 0) g.selectSlot(i); else { g.hotbar[g.slot] = item; g.updateHotbar(); g.showBlockName(BLOCKS[item].name); }
    return true;
  }

  // ---------- Rejilla ----------

  setGrid(on, step) {
    this.gridOn = on;
    if (step) this.gridStep = step;
    if (this.gridMesh) { this.g.scene.remove(this.gridMesh); this.gridMesh.geometry.dispose(); this.gridMesh = null; }
    if (!on) return;
    const N = TOOLS12.gridSize, p = [], c = [], S = this.gridStep;
    for (let i = 0; i <= N; i++) {
      const major = i % S === 0, k = major ? 1 : 0.45;
      const col = major ? [1, 0.85, 0.2] : [1, 1, 1];
      p.push(i, 0, 0, i, 0, N, 0, 0, i, N, 0, i);
      for (let j = 0; j < 4; j++) c.push(col[0] * k, col[1] * k, col[2] * k);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    this.gridMesh = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false }));
    this.gridMesh.renderOrder = 2;
    this.g.scene.add(this.gridMesh);
  }

  // ---------- Cada fotograma: lo que se ve (pincel, guía, regla, rejilla) y la línea de información ----------

  update(dt) {
    const g = this.g;
    if (this.mode === 'guide' && this.guide) {
      const G = this.guide;
      if (!G.at) {
        // (Aún sin poner: la copia, donde quedaría: Game.updateBuildVisuals.)
      } else {
        G.t -= dt;
        if (G.dirty && G.t <= 0) { G.t = 0.25; this.guideDraw(); }
      }
    }
    this.drawBrush();
    this.drawRuler();
    if (this.gridMesh) {
      // La rejilla, sobre el suelo al que apuntas (o bajo tus pies), con las líneas gruesas en múltiplos de su paso.
      const h = g.target, P = g.player.pos, S = this.gridStep, N = TOOLS12.gridSize;
      const y = h && h.n && h.n[1] === 1 ? h.y + 1 : Math.floor(P.y);
      const cx = h ? h.x : Math.floor(P.x), cz = h ? h.z : Math.floor(P.z);
      this.gridMesh.position.set(Math.floor((cx - N / 2) / S) * S, y + 0.02, Math.floor((cz - N / 2) / S) * S);
    }
    this.drawInfo();
  }

  // El círculo del pincel, sobre el terreno.
  drawBrush() {
    const g = this.g, on = this.mode === 'brush' && g.target;
    if (!on) { if (this.ring) this.ring.visible = false; return; }
    if (!this.ring) {
      const geo = new THREE.BufferGeometry(), n = 64;
      geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
      this.ring = new THREE.LineLoop(geo, new THREE.LineBasicMaterial({ color: 0x40ff80, depthTest: false, transparent: true }));
      this.ring.renderOrder = 4;
      g.scene.add(this.ring);
    }
    const h = g.target, R = this.brush.r + 0.5, arr = this.ring.geometry.attributes.position.array, n = arr.length / 3;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, x = h.x + 0.5 + Math.cos(a) * R, z = h.z + 0.5 + Math.sin(a) * R, c = this.surface(Math.floor(x), Math.floor(z));
      arr[i * 3] = x; arr[i * 3 + 1] = (c ? c.y : h.y) + 1.05; arr[i * 3 + 2] = z;
    }
    this.ring.geometry.attributes.position.needsUpdate = true;
    this.ring.geometry.computeBoundingSphere();
    this.ring.visible = true;
  }

  // La línea de la regla, de centro a centro de los bloques.
  drawRuler() {
    const g = this.g, R = this.ruler, a = this.mode === 'ruler' && R.a, b = a && (R.b || (g.target && [g.target.x, g.target.y, g.target.z]));
    if (!a || !b) { if (this.rulerLine) this.rulerLine.visible = false; return; }
    if (!this.rulerLine) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));
      this.rulerLine = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x40c0ff, depthTest: false, transparent: true }));
      this.rulerLine.renderOrder = 4;
      g.scene.add(this.rulerLine);
    }
    const arr = this.rulerLine.geometry.attributes.position.array;
    arr.set([a[0] + 0.5, a[1] + 0.5, a[2] + 0.5, b[0] + 0.5, b[1] + 0.5, b[2] + 0.5]);
    this.rulerLine.geometry.attributes.position.needsUpdate = true;
    this.rulerLine.geometry.computeBoundingSphere();
    this.rulerLine.visible = true;
  }

  // La línea de información de encima de la barra (#toolInfo): qué modo, y sus datos.
  drawInfo(force) {
    const g = this.g, el = document.getElementById('toolInfo');
    if (!el) return;
    let text = '';
    if (this.mode === 'brush') text = `Pincel de terreno: ${this.brushNames()[this.brush.op]} · radio ${this.brush.r}   (clic derecho · 1 subir · 2 bajar · 3 allanar · 4 suavizar · [ ] radio · Retroceso salir)`;
    else if (this.mode === 'ruler') {
      const R = this.ruler, b = R.b || (g.target && [g.target.x, g.target.y, g.target.z]);
      if (!R.a) text = 'Regla: clic derecho en el primer bloque   (Retroceso salir)';
      else if (b) {
        const m = this.measure(R.a, b), f = (v) => v.toFixed(1).replace('.', ',');
        text = `Regla: ${m.n[0]} × ${m.n[1]} × ${m.n[2]} bloques (de bloque a bloque) · distancia ${f(m.dist)} · en horizontal ${f(m.hz)}` +
          (m.slope !== null && m.dy ? ` · pendiente ${m.slope} %` : '') + (R.b ? '   (clic derecho: medir otra)' : '   (clic derecho en el segundo)');
      }
    } else if (this.mode === 'pin' || this.mode === 'adjust') text = this.g.copy.info();
    else if (this.mode === 'guide' && this.guide) {
      const G = this.guide;
      if (!G.at) text = `Guía "${G.name}": clic derecho para ponerla · O girar · Retroceso salir`;
      else {
        const pc = G.total ? Math.floor(G.done / G.total * 100) : 100;
        const h = g.target, want = h && h.n ? this.guideWant(h.x + h.n[0], h.y + h.n[1], h.z + h.n[2]) : null;
        text = `Guía "${G.name}": ${pc} % hecho (${G.done} de ${G.total})` + (G.layer !== null ? ` · falta desde la capa ${G.layer + 1} de ${G.cb.sy}` : ' · ¡terminada!') +
          (want && !this.guideOk(g.world.get(h.x + h.n[0], h.y + h.n[1], h.z + h.n[2]), want) ? ` · aquí va: ${BLOCKS[itemOf(want)].name} (rueda: cogerlo)` : '');
      }
    }
    if (text === this.lastInfo && !force) return;
    this.lastInfo = text;
    el.textContent = text;
    el.classList.toggle('hidden', !text);
  }
}
