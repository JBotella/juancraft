'use strict';

// =====================================================================
//  Simula derrumbes fuera del navegador, con un mundo de mentira y el Collapse de verdad.
//      node tools\simular-derrumbe.js
//      node tools\simular-derrumbe.js --viejo     (para ver fallar un escenario a propósito)
//
//  Cada escenario monta un edificio, demuele una parte y comprueba dos cosas:
//    1. que ha caído algo (si no, el escenario no está probando nada), y
//    2. que no queda ningún bloque de estructura flotando sin camino hasta el suelo.
//
//  Devuelve 0 si todos pasan y 1 si alguno falla.
// =====================================================================

const { nuevoContexto } = require('./contexto');

const VIEJO = process.argv.includes('--viejo');
// El escombro usa Math.random() para rodar, así que un fallo raro puede salir 1 vez de 40.
// --repetir=N pasa la tanda N veces y solo informa de los fallos.
const REPETIR = Math.max(1, parseInt(((process.argv.find((a) => a.startsWith('--repetir')) || '').split('=')[1]) || '1', 10) || 1);

const C = nuevoContexto(['collapse.js']);
C.ejec('const DIRS6 = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];');  // lo define game.js
C.ejec('Sound.block = () => {}; Sound.click = () => {}; Sound.play = () => {};');

// El banco de pruebas vive dentro del contexto para poder usar BLOCKS, B, Collapse...
const montar = C.ejec(`(function (opts) {
  const SX = 24, SY = 32, SZ = 24;
  const data = new Uint16Array(SX * SY * SZ);
  const idx = (x, y, z) => (y * SZ + z) * SX + x;
  const dentro = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < SX && y < SY && z < SZ;
  const world = {
    sx: SX, sy: SY, sz: SZ, inBounds: dentro,
    get: (x, y, z) => (dentro(x, y, z) ? data[idx(x, y, z)] : B.STONE),
    set: (x, y, z, id) => { data[idx(x, y, z)] = id; return true; },
    wetAt: () => 0, setWet: () => false, signs: new Map(),
  };
  world.getFn = world.get;
  const ticks = new Set();
  const game = {
    world, bigMoving: false, net: { isClient: false, active: false, queue: () => {} },
    cellKey: (x, y, z) => (y * SZ + z) * SX + x,
    breakParticles: () => {}, toast: () => {}, intersectsPlayer: () => false,
    notify(x, y, z) {
      ticks.add(this.cellKey(x, y, z));
      for (const d of DIRS6) if (dentro(x + d[0], y + d[1], z + d[2])) ticks.add(this.cellKey(x + d[0], y + d[1], z + d[2]));
    },
    setBlock(x, y, z, id) {
      const old = world.get(x, y, z);
      if (old === id) return false;
      world.set(x, y, z, id);
      // La misma condición que game.js: cuenta quitar cualquier cosa que no sea aire, líquido ni planta.
      if (this.collapse && !this.bigMoving && !Collapse.holds(id)
          && old !== B.AIR && !BLOCKS[old].liquid && !BLOCKS[old].plant
          && (!opts.viejo || Collapse.holds(old))) this.collapse.noteRemoved(x, y, z);
      this.notify(x, y, z);
      return true;
    },
    // Equivalente a processTick de game.js: lo que tiene canStay y pierde el apoyo desaparece.
    procesarTicks() {
      for (let pase = 0; pase < 8; pase++) {
        const lote = [...ticks]; ticks.clear();
        let hubo = false;
        for (const k of lote) {
          const x = k % SX, z = Math.floor(k / SX) % SZ, y = Math.floor(k / (SX * SZ));
          const id = world.get(x, y, z), d = BLOCKS[id];
          if (d.canStay && !d.canStay(world.getFn, x, y, z, id)) { this.setBlock(x, y, z, B.AIR); hubo = true; }
        }
        if (!hubo) break;
      }
    },
  };
  const col = new Collapse(game);
  game.collapse = col;

  if (opts.viejo) {
    // Cómo era antes del arreglo: solo el aire y el agua dejan pasar al escombro, y lo que
    // aterriza no se vuelve a mirar.
    col.free = function (x, y, z, id) {
      if (!dentro(x, y, z)) return false;
      if (!isReplaceable(world.get(x, y, z))) return false;
      return !game.intersectsPlayer(x, y, z, id);
    };
    col.land = function (f) { this.forget(f); game.notify(f.x, f.y, f.z); };
    // Y la vajilla, la comida y las banderas con mástil como estaban: sin decir dónde se apoyan.
    // Ojo: esto cambia BLOCKS para todo lo que queda de ejecución; --viejo es solo para diagnosticar.
    const sinTilde = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const quitar = /^(plato|cuenco|tabla de|bandeja|jarra|copa|botella|hogaza|barra de pan|cochinillo|olla con|tarta|empanada|pastel|rueda de queso|racimo|monton de|cesta de|cuerno|calabaza pequena|cubo de sauna|incensario de mesa|bandera ondeante|gallardete|estandarte)/;
    for (let id = 0; id < CUSTOM_BASE; id++) { const d = BLOCKS[id]; if (d && d.id === id && quitar.test(sinTilde(d.name))) delete d.canStay; }
    // Y se sembraba solo por las seis caras, sin diagonales.
    COLLAPSE_NEAR.length = 0;
    for (const d of DIRS6) COLLAPSE_NEAR.push(d);
  }

  CONFIG.physics.collapseMode = 'todo';
  CONFIG.physics.siegeBreaks = true;

  const api = {
    world, game, col, SX, SY, SZ, B,   // B: los identificadores de los bloques de siempre
    buscar: (nombre, filtro) => BLOCKS.findIndex((d) => d && d.name === nombre && (!filtro || filtro(d))),
    poner: (x, y, z, id) => world.set(x, y, z, id),
    suelo() { for (let x = 0; x < SX; x++) for (let z = 0; z < SZ; z++) { world.set(x, 0, z, B.BEDROCK); world.set(x, 1, z, B.STONE); } },
    cuenta: (id) => { let n = 0; for (let i = 0; i < data.length; i++) if (data[i] === id) n++; return n; },
    // Demolición "violenta" (como un arma o una explosión).
    volar(celdas) {
      col.startViolent();
      for (const [x, y, z] of celdas) if (world.get(x, y, z) !== B.AIR) game.setBlock(x, y, z, B.AIR);
      col.endViolent();
    },
    // Romper a mano un solo bloque.
    picar(x, y, z) { game.setBlock(x, y, z, B.AIR); },
    correr(segundos = 30) { const pasos = Math.round(segundos * 60); for (let i = 0; i < pasos; i++) { col.update(1 / 60); game.procesarTicks(); } },
    // Relleno desde el suelo: lo que no se alcanza por caras, flota.
    flotando() {
      const alcanzado = new Uint8Array(data.length);
      const pila = [];
      for (let z = 0; z < SZ; z++) for (let x = 0; x < SX; x++) for (let y = 0; y <= 1; y++)
        if (Collapse.holds(world.get(x, y, z))) { alcanzado[idx(x, y, z)] = 1; pila.push([x, y, z]); }
      while (pila.length) {
        const [x, y, z] = pila.pop();
        for (const d of DIRS6) {
          const a = x + d[0], b = y + d[1], c = z + d[2];
          if (!dentro(a, b, c) || alcanzado[idx(a, b, c)] || !Collapse.holds(world.get(a, b, c))) continue;
          alcanzado[idx(a, b, c)] = 1; pila.push([a, b, c]);
        }
      }
      const fuera = [];
      for (let y = 2; y < SY; y++) for (let z = 0; z < SZ; z++) for (let x = 0; x < SX; x++)
        if (Collapse.holds(world.get(x, y, z)) && !alcanzado[idx(x, y, z)]) fuera.push([x, y, z, BLOCKS[world.get(x, y, z)].name]);
      return fuera;
    },
    // Altura del bloque más alto que no sea el suelo: sirve para ver que algo ha bajado.
    cima() { for (let y = SY - 1; y >= 2; y--) for (let z = 0; z < SZ; z++) for (let x = 0; x < SX; x++) if (Collapse.holds(world.get(x, y, z))) return y; return 1; },
  };
  return api;
})`);

// ---------- Escenarios ----------

const escenarios = [
  {
    nombre: 'muro volado por la mitad (muchas celdas de golpe)',
    porqué: 'comprueba que una explosión grande no pierde semillas y derrumba todo lo que queda colgando',
    montar(w) {
      w.suelo();
      for (let y = 2; y <= 16; y++) for (let x = 4; x <= 19; x++) w.poner(x, y, 10, w.B.STONE_BRICK);
      return () => w.volar(celdas(4, 6, 19, 9, 10));
    },
  },
  {
    nombre: 'torre con planta y faroles colgando del techo',
    porqué: 'el caso de las torres altas: faroles en el techo de una planta que se queda sin muro',
    montar(w) {
      const FAROL = w.buscar('Farol', (d) => d.canStay && !d.solid);
      w.suelo();
      for (let y = 2; y <= 20; y++) for (let x = 4; x <= 11; x++) for (let z = 4; z <= 11; z++)
        if (x === 4 || x === 11 || z === 4 || z === 11) w.poner(x, y, z, w.B.STONE_BRICK);
      for (let x = 5; x <= 10; x++) for (let z = 5; z <= 10; z++) w.poner(x, 10, z, w.B.STONE_BRICK);
      w.poner(7, 9, 7, FAROL); w.poner(8, 9, 8, FAROL);
      return () => w.volar(cuboAnillo(4, 2, 4, 11, 9, 11));
    },
  },
  {
    nombre: 'chimenea estrecha con un farol bajo el remate',
    porqué: 'en un hueco de 1x1 el escombro no puede rodar de lado: aquí se veía el atasco farol-bloque',
    montar(w) {
      const FAROL = w.buscar('Farol', (d) => d.canStay && !d.solid);
      w.suelo();
      for (let y = 2; y <= 12; y++) for (let x = 7; x <= 9; x++) for (let z = 7; z <= 9; z++)
        if (!(x === 8 && z === 8)) w.poner(x, y, z, w.B.STONE_BRICK);
      w.poner(8, 12, 8, w.B.STONE_BRICK);
      w.poner(8, 11, 8, FAROL);
      return () => w.volar(cuboAnillo(7, 2, 7, 9, 10, 9));
    },
  },
  {
    nombre: 'pasillo con antorchas y alfombra en el trozo que cae',
    porqué: 'la decoración del trozo que se derrumba no debe quedarse flotando ni frenar el escombro',
    montar(w) {
      const ANTORCHA = w.buscar('Antorcha', (d) => d.canStay && !d.solid);
      w.suelo();
      // Voladizo de piedra a y=14, sujeto solo por una columna en x=6.
      for (let y = 2; y <= 14; y++) w.poner(6, y, 12, w.B.STONE_BRICK);
      for (let x = 6; x <= 16; x++) w.poner(x, 14, 12, w.B.STONE_BRICK);
      for (let x = 8; x <= 15; x += 3) w.poner(x, 15, 12, ANTORCHA);     // antorchas encima
      return () => w.volar(celdas(6, 2, 6, 13, 12));                     // se quita la columna
    },
  },
  {
    nombre: 'tejado de escaleras que solo toca la torre de esquina',
    porqué: 'un tejado escalonado se une al resto en diagonal; al caer la torre nadie lo miraba',
    montar(w) {
      const ESC = w.buscar('Escaleras de ladrillo de piedra', (d) => d.stair);
      const FAROL = w.buscar('Farol', (d) => d.canStay && !d.solid);
      w.suelo();
      // Torre hueca de 6x6, de y=2 a y=16.
      for (let y = 2; y <= 16; y++) for (let x = 8; x <= 13; x++) for (let z = 8; z <= 13; z++)
        if (x === 8 || x === 13 || z === 8 || z === 13) w.poner(x, y, z, w.B.STONE_BRICK);
      // Chapitel escalonado encima: cada anillo de escaleras sube uno y se mete uno hacia dentro,
      // así que un anillo toca el de abajo solo por las esquinas, no por las caras.
      for (let k = 0; k < 3; k++) {
        const y = 17 + k;
        for (let x = 9 + k; x <= 12 - k; x++) for (let z = 9 + k; z <= 12 - k; z++)
          if (x === 9 + k || x === 12 - k || z === 9 + k || z === 12 - k) w.poner(x, y, z, ESC);
      }
      // Cuatro faroles colgando del alero.
      w.faroles = FAROL;
      for (const [x, z] of [[9, 9], [12, 9], [9, 12], [12, 12]]) w.poner(x, 16, z, FAROL);
      return () => w.volar(cuboAnillo(8, 2, 8, 13, 10, 13));
    },
    extra(w) { return w.cuenta(w.faroles) ? w.cuenta(w.faroles) + ' faroles siguen colgando de la nada' : null; },
  },
  {
    nombre: 'despertar un trozo ya flotante al romper un farol',
    porqué: 'romper un farol tiene que hacer que se vuelva a mirar lo de alrededor, no solo la piedra',
    montar(w) {
      const FAROL = w.buscar('Farol', (d) => d.canStay && !d.solid);
      w.suelo();
      // Losa de 3x3 colgada en el aire, puesta a mano (sin pasar por setBlock: nadie la ha sembrado,
      // igual que un trozo que se quedó flotando de un derrumbe anterior).
      for (let x = 9; x <= 11; x++) for (let z = 9; z <= 11; z++) w.poner(x, 10, z, w.B.STONE_BRICK);
      w.faroles = FAROL;
      w.poner(10, 9, 10, FAROL);          // farol colgando de ella
      // El jugador rompe el farol a mano: eso es lo único que pasa.
      return () => w.picar(10, 9, 10);
    },
    extra(w) { return w.cuenta(w.faroles) ? 'el farol sigue ahí' : null; },
  },
  {
    nombre: 'mesa con vajilla y comida encima',
    porqué: 'al quitar la mesa, los platos no deben quedarse flotando (piden algo sólido debajo)',
    montar(w) {
      const MESA = w.buscar('Mesa de roble') >= 0 ? w.buscar('Mesa de roble') : w.buscar('Mesa', (d) => d.solid);
      w.vajilla = ['Plato con pollo asado', 'Cuenco de sopa', 'Jarra de vino', 'Hogaza de pan'].map((n) => w.buscar(n));
      w.suelo();
      // Cuatro mesas en fila, cada una con una pieza de vajilla encima.
      for (let i = 0; i < 4; i++) { w.poner(8 + i, 2, 10, MESA); w.poner(8 + i, 3, 10, w.vajilla[i]); }
      // Y lo mismo sin mesa debajo, sobre un bloque que se va a volar.
      w.poner(14, 2, 10, w.B.STONE_BRICK); w.poner(14, 3, 10, w.vajilla[0]);
      return () => { for (let i = 0; i < 4; i++) w.picar(8 + i, 2, 10); w.volar([[14, 2, 10]]); };
    },
    // Este escenario no tira estructura, así que se comprueba a mano.
    sinCaida: true,
    extra(w) {
      const quedan = w.vajilla.reduce((n, id) => n + w.cuenta(id), 0);
      return quedan ? quedan + ' piezas de vajilla siguen en el aire sin nada debajo' : null;
    },
  },
  {
    nombre: 'faro con escorpiones arriba al que se le vuela la base',
    porqué: 'una máquina en lo alto no puede sujetar la torre: cae todo y las máquinas se hacen pedazos (faro de MundoTest)',
    montar(w) {
      const ESC = w.buscar('Escorpión', (d) => d.siege), cells = C.ejec('siegeCells');
      w.escorpion = ESC;
      w.suelo();
      // Torre maciza de 3 x 3 hasta y=12, con dos escorpiones encima.
      for (let y = 2; y <= 12; y++) for (let x = 10; x <= 12; x++) for (let z = 10; z <= 12; z++) w.poner(x, y, z, w.B.STONE_BRICK);
      for (const [x, z] of [[10, 10], [12, 12]]) for (const [a, b, c, k] of cells(ESC, x, 13, z)) w.poner(a, b, c, k);
      // Se vuela la base entera, muy por debajo de los escorpiones.
      return () => w.volar([...celdas(10, 4, 12, 5, 10), ...celdas(10, 4, 12, 5, 11), ...celdas(10, 4, 12, 5, 12)]);
    },
    extra(w) { const n = w.cuenta(w.escorpion); return n ? n + ' escorpiones siguen en el aire' : null; },
  },
  {
    nombre: 'escorpión sobre un pedestal junto a un muro que se derrumba',
    porqué: 'la máquina bien apoyada sigue en pie, pero no sujeta el muro que solo toca con ella',
    montar(w) {
      const ESC = w.buscar('Escorpión', (d) => d.siege), cells = C.ejec('siegeCells');
      w.escorpion = ESC;
      w.suelo();
      // Muro de 5 de ancho hasta y=9; al lado, un pedestal de 2 con el escorpión encima (toca el muro en y=4 y 5).
      for (let y = 2; y <= 9; y++) for (let x = 8; x <= 12; x++) w.poner(x, y, 10, w.B.STONE_BRICK);
      w.poner(7, 2, 10, w.B.STONE_BRICK); w.poner(7, 3, 10, w.B.STONE_BRICK);
      for (const [a, b, c, k] of cells(ESC, 7, 4, 10)) w.poner(a, b, c, k);
      // Se vuela la base del muro: lo de arriba solo toca el escorpión, y tiene que caer.
      return () => w.volar([...celdas(8, 2, 12, 3, 10)]);
    },
    extra(w) { return w.cuenta(w.escorpion) ? null : 'el escorpión del suelo se ha roto'; },
  },
];

// Celdas de un prisma (x0..x1, y0..y1) en una z fija.
function celdas(x0, y0, x1, y1, z) {
  const out = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push([x, y, z]);
  return out;
}
// Celdas del anillo exterior de un prisma (el muro de una torre).
function cuboAnillo(x0, y0, z0, x1, y1, z1) {
  const out = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++)
    if (x === x0 || x === x1 || z === z0 || z === z1) out.push([x, y, z]);
  return out;
}

// ---------- Ejecución ----------

let fallos = 0;
console.log('Derrumbes en modo "Siempre"' + (VIEJO ? '  [--viejo: con el código de antes de los arreglos]' : '') + (REPETIR > 1 ? '  [' + REPETIR + ' tandas]' : '') + '\n');
const callado = REPETIR > 1;
const cuentaFallos = {};
for (let tanda = 0; tanda < REPETIR; tanda++) for (const e of escenarios) {
  const w = montar({ viejo: VIEJO });
  const demoler = e.montar(w);
  const cimaAntes = w.cima();
  demoler();
  w.correr(30);
  const flot = w.flotando();
  const cimaDespués = w.cima();
  const cayó = e.sinCaida || cimaDespués < cimaAntes;
  const extra = e.extra ? e.extra(w) : null;
  const bien = !flot.length && cayó && !extra;
  if (!bien) { fallos++; cuentaFallos[e.nombre] = (cuentaFallos[e.nombre] || 0) + 1; }
  if (callado) {
    if (!bien) console.log('  FALLA (tanda ' + (tanda + 1) + ') ' + e.nombre
      + (extra ? ' -> ' + extra : flot.length ? ' -> ' + flot.length + ' bloques flotando' : ''));
    continue;
  }
  console.log((bien ? '  BIEN  ' : '  FALLA ') + e.nombre);
  console.log('         ' + e.porqué);
  if (e.sinCaida) console.log('         (este escenario no tira estructura: se comprueba a mano)');
  else console.log('         lo más alto: y=' + cimaAntes + ' -> y=' + cimaDespués + (cayó ? ' (ha caído)' : ' (NO HA CAÍDO NADA)'));
  if (extra) console.log('         ' + extra);
  if (flot.length) {
    console.log('         bloques flotando: ' + flot.length);
    for (const f of flot.slice(0, 5)) console.log('           (' + f[0] + ',' + f[1] + ',' + f[2] + ') ' + f[3]);
  }
  console.log('');
}
if (fallos) {
  console.log('FALLOS: ' + fallos + ' de ' + (escenarios.length * REPETIR) + ' pasadas');
  for (const [n, c] of Object.entries(cuentaFallos)) console.log('  ' + c + '/' + REPETIR + '  ' + n);
} else console.log('TODOS BIEN (' + escenarios.length + ' escenarios' + (REPETIR > 1 ? ' x ' + REPETIR + ' tandas' : '') + ')');
process.exit(fallos ? 1 : 0);
