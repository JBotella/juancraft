'use strict';
// Prueba de los tres trozos nuevos (aimAt, updateZoomInfo y updateDebug) sacados tal cual de
// js/game.js y ejecutados con un mundo, unos bloques y un DOM de mentira.
const fs = require('fs'), vm = require('vm');
const src = fs.readFileSync(require('path').join(__dirname, '..', 'js', 'game.js'), 'utf8');
const ini = src.indexOf('  // A qué apunta el centro de la mira');
const fin = src.indexOf('  clockText() {');
if (ini < 0 || fin < 0 || fin < ini) { console.error('no encuentro los métodos'); process.exit(1); }
const metodos = src.slice(ini, fin);
if (!/aimAt\(|updateZoomInfo\(|updateDebug\(/.test(metodos)) { console.error('trozo incompleto'); process.exit(1); }

const elems = { zoomInfo: { textContent: '', classList: { toggle(c, v) { this.off = v; } } }, debug: { textContent: '' } };
const sb = {
  console, Math, JSON, Set, Array, Object, Number, String, isFinite,
  CONFIG: { building: { reach: 5 }, view: { aimMaxDist: 160, zoomRange: true } },
  BLOCKS: { 1: { name: 'Piedra' }, 2: { name: 'Hierba' } },
  RENDER_DISTANCES: [{ name: 'Normal' }], TIME_MODES: { ciclo: 'Ciclo automático' },
  BIOME_NAMES: ['Llanura'],
  CARDINAL: ['Norte (-Z)', 'Este (+X)', 'Sur (+Z)', 'Oeste (-X)'],
  dirFromLook: (lx, lz) => (Math.abs(lx) > Math.abs(lz) ? (lx > 0 ? 1 : 3) : (lz < 0 ? 0 : 2)),
  $: (id) => elems[id],
  // El bloque de verdad está a 42,5 bloques; el animal, a 60.
  raycast: () => ({ x: 10, y: 4, z: -42, id: 1, t: 42.5 }),
};
sb.globalThis = sb;
const ctx = vm.createContext(sb);
const Clase = vm.runInContext('(class P {\n' + metodos + '\n})', ctx);

function nuevo(extra) {
  const o = new Clase();
  Object.assign(o, {
    fps: 60, target: { x: 10, y: 4, z: -42, id: 1, t: 4.2 }, aim: null, siege: { on: null }, viewMode: false,
    zooming: false, showDebug: true,
    player: { pos: { x: 1.5, y: 70.25, z: 2.5 }, vel: { x: 3, y: -1.5, z: 4 }, flying: false },
    lastDir: { x: 0, y: 0, z: -1 }, renderDist: 0,
    chunks: { dirty: new Set(), pending: [] }, ticker: { queue: new Set() },
    world: { lightAt: () => 15, biomeAt: () => 0, seed: 123 },
    mobs: { raycast: () => ({ mob: { def: { name: 'Vaca' } }, t: 60 }) },
    time: { mode: 'ciclo' }, clockText: () => '08:30',
  }, extra);
  return o;
}

let fallos = 0;
const comp = (q, visto, esperado) => {
  const ok = String(visto) === String(esperado);
  if (!ok) fallos++;
  console.log((ok ? 'OK  ' : 'MAL ') + q + ': ' + visto + (ok ? '' : '   (esperaba: ' + esperado + ')'));
};

// 1. El bloque está más cerca que la vaca -> gana el bloque, y la distancia pasa del alcance (5).
let g = nuevo();
let a = g.aimAt({ x: 1.5, y: 71, z: 2.5 }, { x: 0, y: 0, z: -1 });
comp('aimAt bloque lejano', a.t.toFixed(1) + ' ' + a.name, '42.5 Piedra');

// 2. Si el animal está más cerca, gana el animal.
g = nuevo({ mobs: { raycast: () => ({ mob: { def: { name: 'Vaca' } }, t: 12 }) } });
a = g.aimAt({ x: 1.5, y: 71, z: 2.5 }, { x: 0, y: 0, z: -1 });
comp('aimAt animal más cerca', a.t + ' ' + a.name, '12 Vaca');

// 3. Sin blanco ninguno -> null.
g = nuevo({ mobs: { raycast: () => null } });
vm.runInContext('raycast = () => null', ctx);
comp('aimAt al aire', g.aimAt({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }), 'null');
vm.runInContext('raycast = () => ({ x: 10, y: 4, z: -42, id: 1, t: 42.5 })', ctx);

// 4. El rótulo del zoom: solo con la Z, con la distancia y el nombre.
g = nuevo({ zooming: false }); g.updateZoomInfo();
comp('sin zoom, rótulo oculto', elems.zoomInfo.classList.off, 'true');
g = nuevo({ zooming: true, aim: { t: 42.53, name: 'Piedra' } }); g.updateZoomInfo();
comp('con zoom, rótulo visible', elems.zoomInfo.classList.off, 'false');
comp('texto del rótulo', elems.zoomInfo.textContent, '42.5 bloques · Piedra');
g = nuevo({ zooming: true, aim: null }); g.updateZoomInfo();
comp('zoom al aire', elems.zoomInfo.textContent, 'sin blanco');
g = nuevo({ zooming: true, siege: { on: {} }, aim: { t: 10, name: 'Piedra' } }); g.updateZoomInfo();
comp('zoom en máquina de asedio, oculto', elems.zoomInfo.classList.off, 'true');
// La opción de Opciones > Vista lo apaga; si no está puesta (opciones viejas), sale.
g = nuevo({ zooming: true, aim: { t: 10, name: 'Piedra' } });
vm.runInContext('CONFIG.view.zoomRange = false', ctx); g.updateZoomInfo();
comp('opción apagada, oculto', elems.zoomInfo.classList.off, 'true');
vm.runInContext('delete CONFIG.view.zoomRange', ctx); g.updateZoomInfo();
comp('opción sin poner, sale', elems.zoomInfo.classList.off, 'false');
vm.runInContext('CONFIG.view.zoomRange = true', ctx);

// 5. Las tres líneas nuevas del F3.
g = nuevo({ aim: { t: 42.53, name: 'Piedra' } }); g.updateDebug();
let l = elems.debug.textContent.split('\n');
const linea = (pre) => l.find((x) => x.startsWith(pre)) || '(no está)';
comp('F3 apuntando', linea('Apuntando'), 'Apuntando: 42.5 bloques (Piedra)');
comp('F3 velocidad', linea('Velocidad'), 'Velocidad: 5.0 bloques/s  Vertical: -1.5');
comp('F3 dirección (norte)', linea('Dirección'), 'Dirección: Norte (-Z)  Rumbo: 0°  Cabeceo: 0°');
// Mirando al este y algo hacia arriba.
const s2 = Math.SQRT1_2;
g = nuevo({ aim: null, lastDir: { x: s2, y: s2, z: 0 } }); g.updateDebug();
l = elems.debug.textContent.split('\n');
comp('F3 apuntando al aire', linea('Apuntando'), 'Apuntando: -');
comp('F3 dirección (este, mirando arriba)', linea('Dirección'), 'Dirección: Este (+X)  Rumbo: 90°  Cabeceo: +45°');
// Mirando al sureste y hacia abajo.
g = nuevo({ aim: null, lastDir: { x: 0.5, y: -0.5, z: 0.7071 } }); g.updateDebug();
l = elems.debug.textContent.split('\n');
comp('F3 dirección (sur, mirando abajo)', linea('Dirección'), 'Dirección: Sur (+Z)  Rumbo: 145°  Cabeceo: -30°');

// 6. Alcance: con aimMaxDist a 0 llega hasta donde se ve (fogFar); con un número, hasta ese número.
let pedido = 0;
sb.pedidoMax = (m) => { pedido = m; };
vm.runInContext('raycast = (w, o, d, max) => { pedidoMax(max); return null; }', ctx);
vm.runInContext('CONFIG.view.aimMaxDist = 0', ctx);
g = nuevo({ fogFar: 1100, mobs: { raycast: () => null } }); g.aimAt({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 });
comp('alcance automático = hasta donde se ve', pedido, 1100);
g = nuevo({ fogFar: undefined, mobs: { raycast: () => null } }); g.aimAt({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 });
comp('alcance automático antes de fijar la niebla', pedido, 160);
vm.runInContext('CONFIG.view.aimMaxDist = 300', ctx);
g = nuevo({ fogFar: 1100, mobs: { raycast: () => null } }); g.aimAt({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 });
comp('alcance fijado a mano', pedido, 300);

// 7. El raycast de verdad (sacado de js/game.js): llega a un bloque a 900 bloques y para al salir del mundo.
const ri = src.indexOf('function raycast('), rf = src.indexOf('\n}\n', src.indexOf('function rayBox(')) + 3;
const rc = vm.createContext({ Math, Infinity, B: { AIR: 0 }, BLOCKS: { 0: {}, 1: { selectable: true } } });
vm.runInContext(src.slice(ri, rf), rc);
let pasos = 0;
rc.mundo = { sx: 1024, sy: 128, sz: 1024, shapeBoxes: () => null, pickBoxes: () => null,
  get(x, y, z) { pasos++; if (x < 0 || z < 0 || x >= 1024 || z >= 1024 || y >= 128) return 0; return x === 950 && y === 64 ? 1 : 0; } };
let h = vm.runInContext('raycast(mundo, { x: 50.5, y: 64.5, z: 500.5 }, { x: 1, y: 0, z: 0 }, 1100)', rc);
comp('raycast a 900 bloques', h && h.t.toFixed(1) + ' en x=' + h.x, '899.5 en x=950');
pasos = 0;
h = vm.runInContext('raycast(mundo, { x: 1000.5, y: 64.5, z: 500.5 }, { x: 1, y: 0, z: 0 }, 1100)', rc);
comp('raycast que sale del mundo, sin blanco', h, 'null');
comp('deja de buscar al salir del mundo', pasos <= 30, 'true');

console.log(fallos ? '\n' + fallos + ' FALLOS' : '\nTODO BIEN');
process.exit(fallos ? 1 : 0);
