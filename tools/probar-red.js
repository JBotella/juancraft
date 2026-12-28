'use strict';
// Prueba del multijugador en el invitado (js/net.js y js/mobs.js), sin red ni navegador: que los animales que manda el
// anfitrión no se rehacen todos cada vez que cambia uno (era un tirón), que el movimiento de los demás va a velocidad
// constante entre mensaje y mensaje (antes, a acelerones), y que los golpes del invitado llegan al animal correcto.
const fs = require('fs'), vm = require('vm'), path = require('path');
const { nuevoContexto, JS } = require('./contexto');
const { ctx, ejec } = nuevoContexto();

let fallos = 0;
const comp = (q, ok, d) => { if (!ok) fallos++; console.log((ok ? 'OK  ' : 'MAL ') + q + (d !== undefined ? ': ' + d : '')); };

// Un THREE de mentira con lo que usan mobs.js y net.js (vectores de verdad; mallas y materiales, cajas vacías).
class V3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  clone() { return new V3(this.x, this.y, this.z); }
  lerpVectors(a, b, t) { this.x = a.x + (b.x - a.x) * t; this.y = a.y + (b.y - a.y) * t; this.z = a.z + (b.z - a.z) * t; return this; }
  distanceToSquared(v) { return (this.x - v.x) ** 2 + (this.y - v.y) ** 2 + (this.z - v.z) ** 2; }
}
const Obj = function () { this.children = []; this.position = new V3(); this.rotation = new V3(); this.scale = new V3(1, 1, 1); this.visible = true; };
Obj.prototype.add = function (...k) { this.children.push(...k); };
Obj.prototype.remove = function () {};
Obj.prototype.traverse = function (f) { f(this); for (const c of this.children) c.traverse ? c.traverse(f) : f(c); };
ctx.THREE = Object.assign(ctx.THREE, {
  Vector3: V3, Group: Obj, Mesh: function (g, m) { Obj.call(this); this.isMesh = true; this.geometry = g; this.material = m; },
  BoxGeometry: function () { this.dispose = () => {}; }, MeshBasicMaterial: function () { this.dispose = () => {}; this.color = { setRGB() {} }; },
  CanvasTexture: function () {}, Color: function () { this.setHSL = () => this; this.getHexString = () => '000000'; },
});
ctx.THREE.Mesh.prototype = Object.create(Obj.prototype);
ctx.performance = { now: () => ctx.__ahora * 1000 };
ctx.__ahora = 0;
for (const f of ['towns.js', 'mobmodels.js', 'mobs.js', 'net.js', 'map.js']) vm.runInContext(fs.readFileSync(path.join(JS, f), 'utf8'), ctx, { filename: f });

// Un Mobs del invitado sin texturas ni escena: se cuenta cuántas mallas se construyen.
const Mobs = ejec('Mobs'), MOB_KINDS = ejec('MOB_KINDS');
let mallas = 0;
const mobs = Object.create(Mobs.prototype);
Object.assign(mobs, { list: [], enabled: true, group: new Obj(), tex: {} });
mobs.buildMesh = function (m) { mallas++; m.mesh = new Obj(); m.mats = []; m.legs = []; };
const pez = MOB_KINDS.indexOf('fish');

// ---------- 1. Los animales del anfitrión ----------
const lista = (n, extra = []) => [...Array.from({ length: n }, (_, i) => [1000 + i, pez, i, 60, 0, 0, 0]), ...extra];
mobs.applyRemote(lista(300));
comp('al llegar 300 animales se crean 300', mobs.list.length === 300 && mallas === 300, mallas);
mallas = 0;
mobs.applyRemote(lista(300, [[5000, pez, 1, 60, 1, 0, 0]]));
comp('si llega uno más, solo se crea ese (antes se rehacían los 301)', mobs.list.length === 301 && mallas === 1, mallas);
mallas = 0;
mobs.applyRemote(lista(299));
comp('si dejan de llegar dos, se quitan esos dos y no se crea ninguno', mobs.list.length === 299 && mallas === 0 && !mobs.byRid(5000) && !mobs.byRid(1299));
comp('cada animal guarda el número que tiene en el anfitrión', mobs.byRid(1007) && mobs.byRid(1007).pos.x === 7);

// ---------- 2. Movimiento a velocidad constante ----------
{
  const NetFollow = ejec('NetFollow'), f = new NetFollow(), pos = new V3();
  // Llegan mensajes cada 0,1 s con el animal 1 bloque más allá cada vez.
  for (let i = 0; i <= 5; i++) { ctx.__ahora = i * 0.1; f.push(pos, 0, i, 0, 0, 0, ctx.__ahora); if (i < 5) for (let k = 0; k < 6; k++) f.step(0.1 / 6, pos); }
  // Tras el último mensaje, seis fotogramas iguales: cada uno debe avanzar lo mismo.
  const pasos = [];
  for (let k = 0; k < 6; k++) { const x0 = pos.x; f.step(0.1 / 6, pos); pasos.push(+(pos.x - x0).toFixed(4)); }
  const iguales = pasos.every((p) => Math.abs(p - pasos[0]) < 1e-3);
  comp('entre dos mensajes, avanza lo mismo en cada fotograma (sin acelerones)', iguales && pasos[0] > 0, pasos.join(' '));
  comp('y llega justo a la última posición', Math.abs(pos.x - 5) < 1e-6, pos.x);
  // Mensajes a destiempo (la WiFi): la duración se adapta al ritmo real.
  const g2 = new NetFollow(), p2 = new V3();
  for (let i = 0; i < 20; i++) g2.push(p2, 0, i, 0, 0, 0, i * 0.2);
  comp('si los mensajes llegan cada 0,2 s, tarda unos 0,2 s en cada tramo', Math.abs(g2.dur - 0.2) < 0.02, g2.dur.toFixed(3));
  // Un salto grande (teletransporte): directamente allí.
  const g3 = new NetFollow(), p3 = new V3();
  g3.push(p3, 0, 100, 0, 0, 0, 1); g3.step(0.001, p3);
  comp('un salto grande no se recorre: aparece allí', p3.x === 100);
  // El ángulo, por el camino corto (de 3 a -3 radianes, pasando por pi, no por 0).
  const g4 = new NetFollow(), p4 = new V3();
  g4.push(p4, 3, 0, 0, 0, -3, 1); const y = g4.step(g4.dur / 2, p4);
  comp('el giro va por el camino corto', y > 3, y.toFixed(2));
}

// ---------- 3. Los golpes del invitado ----------
{
  const src = fs.readFileSync(path.join(JS, 'game.js'), 'utf8'), siege = fs.readFileSync(path.join(JS, 'siege.js'), 'utf8'), net = fs.readFileSync(path.join(JS, 'net.js'), 'utf8');
  comp('el invitado manda el número fijo del animal al golpearlo (no su sitio en la lista)', src.includes("t: 'hit', i: this.targetMob.rid") && siege.includes("t: 'hm', i: m.rid"));
  comp('el anfitrión lo busca por ese número', net.includes('g.mobs.byUid(ev.i)') && ejec('typeof Mobs.prototype.byUid') === 'function');
  const host = Object.create(Mobs.prototype); host.list = [{ uid: 7 }, { uid: 9 }];
  comp('byUid encuentra el animal', host.byUid(9) === host.list[1] && host.byUid(3) === null);
}

// ---------- 3b. Chat y los demás jugadores en el mapa ----------
{
  const limpia = ejec('cleanChat');
  comp('el chat limpia los mensajes: sin saltos de línea ni caracteres de control, y como mucho 160 letras',
    limpia('  hola\n\tqué\u0007 tal  ') === 'hola qué tal' && limpia('x'.repeat(500)).length === 160 && limpia(42) === '' && limpia('<b>hola</b>') === '<b>hola</b>');
  const Net = ejec('Net');
  const vistos = [];
  const juego = { chatShow: (n, t, mine) => vistos.push([n, t, mine]) };
  const red = new Net(juego);
  red.role = 'client'; red.id = 2; red.myName = 'Ana'; red.flush = () => {};
  red.names.set(1, 'Juan');
  red.say('  hola a todos ');
  comp('al escribir, se manda y se ve en la propia pantalla', red.out.some((e) => e.t === 'chat' && e.text === 'hola a todos') && vistos[0][0] === 'Ana' && vistos[0][2] === true);
  red.receiveOne({ t: 'chat', text: 'buenas', from: 1 });
  comp('el de otro sale con su nombre', vistos[1][0] === 'Juan' && vistos[1][1] === 'buenas' && vistos[1][2] === false);
  red.receiveOne({ t: 'chat', text: '\n\n', from: 1 });
  comp('un mensaje vacío no sale', vistos.length === 2);
  // Los demás, para el mapa: nombre, posición, hacia dónde miran y un color.
  red.avatars.set(1, { seen: true, pos: { x: 10, z: 20 }, yaw: 1.5 });
  red.avatars.set(3, { seen: false, pos: { x: 0, z: 0 }, yaw: 0 });
  const o = red.others();
  comp('los demás jugadores para el mapa (solo los que ya se han visto)', o.length === 1 && o[0].name === 'Juan' && o[0].x === 10 && o[0].z === 20 && /^#[0-9a-f]{6}$/i.test(o[0].color), JSON.stringify(o));
  // Y el mapa los dibuja: cada uno, una flecha y su nombre.
  const textos = [];
  const lienzo = new Proxy({ fillText: (t) => textos.push(t), strokeText() {}, save() {}, restore() {}, translate() {}, rotate() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}, stroke() {} }, { set: (t, k, v) => { t[k] = v; return true; } });
  ejec('WorldMap').drawOthers(lienzo, o, (x, z) => [x, z], 9);
  comp('el mapa dibuja a cada uno con su nombre', textos.includes('Juan'));
  textos.length = 0;
  ejec('WorldMap').drawOthers(lienzo, [{ name: 'Lejos', x: 900, z: 900, yaw: 0, color: '#fff' }], (x, z) => [x, z], 5, 100);
  comp('en el minimapa, los que quedan fuera no se dibujan', textos.length === 0);
}

// ---------- 4. El invitado, sin horizonte lejano de entrada ----------
{
  const src = fs.readFileSync(path.join(JS, 'game.js'), 'utf8');
  const i = src.indexOf('    // Invitado: el horizonte lejano, apagado de entrada'), j = src.indexOf('    await g.joinMultiplayer();', i);
  comp('el arranque del invitado lo apaga antes de unirse a la partida', i > 0 && j > i);
  vm.runInContext(fs.readFileSync(path.join(JS, 'settings.js'), 'utf8'), ctx, { filename: 'settings.js' });
  const S = ejec('Settings');
  const prueba = (guardado) => {
    // Como al arrancar: config.js con el horizonte encendido, y lo guardado en el navegador del invitado.
    ejec('CONFIG.graphics.farTerrain = true');
    ctx.localStorage = { getItem: () => (guardado ? JSON.stringify(guardado) : null), setItem: () => {}, removeItem: () => {} };
    S.defaults = {}; S.load();
    let aplicado = 0;
    const g = { applySetting: (k) => { if (k === 'farTerrain') aplicado++; } };
    vm.runInContext('(function (g) { ' + src.slice(i, j) + ' })', ctx)(g);
    return { far: ejec('CONFIG.graphics.farTerrain'), aplicado, cambios: S.changed() };
  };
  const nada = prueba(null);
  comp('invitado sin nada guardado: horizonte lejano apagado (y aplicado)', nada.far === false && nada.aplicado === 1 && !('farTerrain' in nada.cambios));
  const lo = prueba({ farTerrain: true });
  comp('invitado que lo encendió: sigue encendido', lo.far === true && lo.aplicado === 0);
  // Si lo enciende ahora, se le guarda (para él, apagado es lo de por defecto).
  ejec('CONFIG.graphics.farTerrain = true');
  comp('si lo enciende, se le guarda para la próxima vez', S.changed().farTerrain === true);
}

// ---------- 5. Mallas que se suben a la tarjeta gráfica al crearlas, no al girar ----------
// Three.js sube una malla la primera vez que la dibuja, y solo dibuja lo que está en pantalla: al girar deprisa se
// subían de golpe todos los trozos que entraban (tirones). Ahora las mallas nuevas, cambiadas o que pasan a verse esperan
// en cola y se dibujan una vez aunque estén fuera de pantalla, como mucho WARM_PER_FRAME por fotograma (forzarlas todas
// a la vez al cruzar de trozo era otro tirón).
{
  const src = fs.readFileSync(path.join(JS, 'renderer.js'), 'utf8').replace(/\r\n/g, '\n');
  const metodo = (name) => { const i = src.indexOf('\n  ' + name + '('); const j = src.indexOf('\n  }\n', i); return src.slice(i, j + 4); };
  const linea = (name) => src.match(new RegExp('^const ' + name + ' = .*$', 'm'))[0].replace('const ', 'globalThis.');
  const warmUp = src.match(/\n  warmUp\(m\) \{[^\n]*\}/)[0];
  vm.runInContext(linea('MESH_SLOTS') + '\n' + linea('WARM_PER_FRAME') + '\nglobalThis.__CM = class { ' + warmUp + metodo('coolDown') + metodo('showChunk') + ' }', ctx);
  const POR = ejec('WARM_PER_FRAME');
  const cm = new (ejec('__CM'))(); cm.warm = []; cm.warmQueue = new Set();
  const malla = (visible) => ({ visible, parent: {}, frustumCulled: true, children: [{ frustumCulled: true }] });
  // Cruzar de trozo: pasan a verse 20 trozos de golpe.
  const trozos = Array.from({ length: 20 }, () => ({ solid: malla(false), water: null, mirror: null, glass: null }));
  for (const c of trozos) cm.showChunk(c, true);
  comp('los trozos que pasan a verse se ven en el acto y esperan en cola para subir', trozos.every((c) => c.solid.visible && c.solid.frustumCulled) && cm.warmQueue.size === 20);
  cm.coolDown();
  const forzadas = trozos.filter((c) => !c.solid.frustumCulled).length;
  comp('en cada fotograma se fuerzan como mucho ' + POR + ' (con su malla de profundidad)', forzadas === POR && trozos.filter((c) => !c.solid.children[0].frustumCulled).length === POR, forzadas);
  let fotogramas = 1;
  while (cm.warmQueue.size && fotogramas < 50) { cm.coolDown(); fotogramas++; }
  comp('y en unos pocos fotogramas han subido todas', !cm.warmQueue.size && fotogramas === Math.ceil(20 / POR), fotogramas);
  cm.coolDown();
  comp('al fotograma siguiente vuelven a dibujarse solo si se ven', trozos.every((c) => c.solid.frustumCulled && c.solid.children[0].frustumCulled) && cm.warm.length === 0);
  cm.showChunk(trozos[0], true);
  comp('si ya se veía, no vuelve a la cola', cm.warmQueue.size === 0);
  const fuera = malla(true); fuera.parent = null; cm.warmUp(fuera); cm.coolDown();
  comp('una malla que ya no está en la escena no se fuerza', fuera.frustumCulled && cm.warm.length === 0);
  comp('las mallas nuevas o cambiadas también van a la cola (setMesh), y cada update la atiende',
    /if \(old\.visible\) this\.warmUp\(old\);/.test(src) && /if \(m\.visible\) this\.warmUp\(m\);/.test(src) && /update\(pos, budgetMs, distance = Infinity\) \{\n    this\.coolDown\(\);/.test(src));
}

// Formas de las piezas de cúpula y bóveda (versión 11): llegan con el mensaje 'sp' y se ponen sin volver a mandarlas.
{
  const Net = ejec('Net');
  let llegada = null;
  const red = new Net({ setShapes: (l) => { llegada = { l, applying: red.applying }; }, world: {} });
  red.receiveOne({ t: 'sp', l: [5, 70000] });
  comp('las formas de las piezas de cúpula llegan de otro jugador y se ponen sin volver a mandarlas', !!llegada && llegada.l[1] === 70000 && llegada.applying === true && red.applying === false);
}

// Campanas (versión 12): cuando otro jugador toca una, llega 'bell' y suena aquí también.
{
  const Net = ejec('Net');
  let toque = null;
  const red = new Net({ movers: { ring: (x, y, z) => { toque = [x, y, z]; } }, world: {} });
  red.receiveOne({ t: 'bell', x: 3, y: 40, z: -7 });
  red.receiveOne({ t: 'bell', x: 'a', y: 40, z: -7 });
  comp('el toque de campana de otro jugador llega y suena aquí (y lo que no son números, no)', JSON.stringify(toque) === '[3,40,-7]');
}

console.log(fallos ? '\n' + fallos + ' FALLOS' : '\nTODO BIEN');
process.exit(fallos ? 1 : 0);
