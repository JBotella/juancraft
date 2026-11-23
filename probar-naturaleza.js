'use strict';
// Prueba de las luciérnagas, los sonidos de la naturaleza, las hojas que caen y el arcoíris (js/nature.js,
// Sound.nature de js/audio.js y las hojas de js/particles.js) con un mundo, un THREE y un Web Audio de mentira.
const fs = require('fs'), path = require('path');
const { nuevoContexto, JS } = require('./contexto');

const { ctx, ejec } = nuevoContexto();
// El azar del juego (viento, hojas, cantos...), con semilla: la prueba sale siempre igual. Con el de verdad, alguna
// comprobación (cuántos búhos se oyen, que se pose alguna hoja...) fallaba muy de vez en cuando solo por mala suerte.
// (SEMILLA=n en el entorno: otra semilla, para ver si alguna comprobación va justa.)
ejec('(() => { let s = ' + (+process.env.SEMILLA || 20261117) + '; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })()');
// Lo que nature.js necesita de fuera y el contexto no trae.
ctx.BIOME = { PLAINS: 0, FOREST: 1, BIRCH: 2, DARK: 3, TAIGA: 4, SNOWY: 5, DESERT: 6, SAVANNA: 7, JUNGLE: 8, SWAMP: 9, CHERRY: 10 };
ctx.document.createElement = () => ({ getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }), width: 0, height: 0 });
function Attr(arr, n) { this.array = arr; this.itemSize = n; this.setUsage = () => {}; }
ctx.THREE = Object.assign(ctx.THREE, {
  BufferGeometry: function () { this.setAttribute = () => {}; this.setIndex = () => {}; this.setDrawRange = (a, n) => { this.drawn = n; }; this.drawn = 0; },
  BufferAttribute: Attr, PointsMaterial: function (o) { Object.assign(this, o); }, CanvasTexture: function () {},
  Points: function (geo, mat) { this.geometry = geo; this.material = mat; this.visible = true; },
  AdditiveBlending: 2, DynamicDrawUsage: 35048, DoubleSide: 2,
  Float32BufferAttribute: function (a, n) { this.array = a; this.itemSize = n; },
  ShaderMaterial: function (o) { Object.assign(this, o); },
  Mesh: function (geo, mat) { this.geometry = geo; this.material = mat; },
  Group: function () {
    this.visible = true; this.kids = []; this.add = (...k) => this.kids.push(...k);
    this.quaternion = { setFromUnitVectors: (a, b) => { this.dir = { x: b.x, y: b.y, z: b.z }; } };
    this.position = { copy: (p) => { this.at = { x: p.x, y: p.y, z: p.z }; } };
  },
  Vector3: function (x = 0, y = 0, z = 0) {
    Object.assign(this, { x, y, z });
    this.set = (a, b, c) => { this.x = a; this.y = b; this.z = c; return this; };
    this.normalize = () => { const l = Math.hypot(this.x, this.y, this.z) || 1; this.x /= l; this.y /= l; this.z /= l; return this; };
  },
});
ctx.Textures = { UVS: new Proxy({}, { get: () => [0, 0, 1, 1] }) };
// Web Audio de mentira: cuenta los osciladores que se crean.
let osc = 0;
const nodo = () => ({ connect() {}, disconnect() {}, gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} },
  frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, Q: { value: 0 }, pan: { value: 0 }, start() {}, stop() {} });
ctx.AudioContext = function () {
  this.currentTime = 0; this.sampleRate = 8000; this.state = 'running'; this.destination = nodo();
  this.createGain = nodo; this.createBiquadFilter = nodo; this.createStereoPanner = nodo; this.createBufferSource = nodo;
  this.createConvolver = nodo; this.createOscillator = () => { osc++; return nodo(); };
  this.createBuffer = (c, n) => ({ getChannelData: () => new Float32Array(n) });
};
ctx.window.AudioContext = ctx.AudioContext;
ejec(fs.readFileSync(path.join(JS, 'particles.js'), 'utf8') + '\n;globalThis.Particles = Particles;');
ejec(fs.readFileSync(path.join(JS, 'nature.js'), 'utf8') + '\n;globalThis.Nature = Nature; globalThis.natureMix = natureMix; globalThis.natureGround = natureGround;');

let fallos = 0;
const comp = (q, ok, detalle) => { if (!ok) fallos++; console.log((ok ? 'OK  ' : 'MAL ') + q + (detalle !== undefined ? ': ' + detalle : '')); };
const solo = (b) => { const w = new Array(11).fill(0); w[b] = 1; return w; };
const B = ctx.BIOME, mix = ctx.natureMix, f2 = (v) => v.toFixed(2);
const MEDIODIA = 0.25, MEDIANOCHE = 0.75, ATARDECER = 0.5, AMANECER = 0.02;

// 1. Qué suena y qué se ve según el bioma, la hora y la lluvia.
let m = mix(solo(B.PLAINS), MEDIODIA, 0);
comp('llanura a mediodía: pájaros', m.birds > 0.4, f2(m.birds));
comp('llanura a mediodía: ni grillos ni luciérnagas', m.crickets === 0 && m.fireflies === 0, f2(m.crickets) + ' / ' + f2(m.fireflies));
m = mix(solo(B.PLAINS), MEDIANOCHE, 0);
comp('llanura a medianoche: grillos y luciérnagas, sin pájaros', m.crickets > 0.8 && m.fireflies > 0.3 && m.birds === 0, `${f2(m.crickets)} / ${f2(m.fireflies)} / ${f2(m.birds)}`);
comp('el amanecer tiene más pájaros que el mediodía', mix(solo(B.FOREST), AMANECER + 0.04, 0).birds > mix(solo(B.FOREST), MEDIODIA, 0).birds);
m = mix(solo(B.SWAMP), MEDIANOCHE, 0);
comp('pantano de noche: muchas luciérnagas y ranas', m.fireflies > 0.9 && m.frogs > 0.9, f2(m.fireflies) + ' / ' + f2(m.frogs));
comp('pantano al atardecer: ya cantan las ranas', mix(solo(B.SWAMP), ATARDECER, 0).frogs > 0.5);
m = mix(solo(B.SWAMP), MEDIANOCHE, 1);
comp('con lluvia: sin luciérnagas ni grillos, pero con ranas', m.fireflies === 0 && m.crickets === 0 && m.frogs > 0.5, f2(m.frogs));
m = mix(solo(B.SNOWY), MEDIANOCHE, 0);
comp('tundra de noche: ni grillos ni luciérnagas', m.crickets === 0 && m.fireflies === 0);
m = mix(solo(B.DARK), MEDIANOCHE, 0);
comp('bosque oscuro de noche: búhos', m.owls > 0.9);
m = mix([0.6, 0, 0, 0, 0, 0, 0, 0, 0, 0.4, 0], MEDIANOCHE, 0);
comp('entre dos biomas se mezclan (llanura 60 %, pantano 40 %)', Math.abs(m.fireflies - (0.6 * 0.45 + 0.4)) < 0.01, f2(m.fireflies));

// 2. Dónde se posan las luciérnagas.
const AIR = 0, HIERBA = ejec('B.GRASS'), HOJAS = ejec('B.LEAVES'), AGUA = ejec('B.WATER'), LAVA = ejec('B.LAVA');
function mundo(col) { // col(x, z) -> mapa y -> bloque; el resto, aire
  const W = { sx: 64, sy: 64, sz: 64, heightMap: new Int16Array(64 * 64), lit: true };
  W.get = (x, y, z) => (x < 0 || z < 0 || x >= 64 || z >= 64 || y >= 64) ? AIR : (col(x, z)[y] || AIR);
  for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) { let h = -1; const c = col(x, z); for (const y in c) h = Math.max(h, +y); W.heightMap[z * 64 + x] = h; }
  W.isLit = (x, y, z) => y > W.heightMap[z * 64 + x];
  W.biomeAt = () => B.SWAMP;
  return W;
}
const conArbol = mundo(() => ({ 10: HIERBA, 15: HOJAS, 16: HOJAS }));
comp('bajo un árbol se posa en el suelo, no en las hojas', ctx.natureGround(conArbol, 5, 5) === 11, ctx.natureGround(conArbol, 5, 5));
comp('sobre el agua del pantano', ctx.natureGround(mundo(() => ({ 8: HIERBA, 9: AGUA })), 5, 5) === 10);
comp('sobre lava, no', ctx.natureGround(mundo(() => ({ 9: LAVA })), 5, 5) === -1);
comp('fuera del mundo, no', ctx.natureGround(conArbol, -1, 5) === -1);

// 3. Las luciérnagas de verdad: salen de noche, no se meten en bloques y se van al hacerse de día.
ejec('CONFIG.graphics.fireflies = true; CONFIG.audio.natureSounds = true; CONFIG.audio.ambientVolume = 0.6;');
const llano = mundo(() => ({ 10: HIERBA }));
const juego = { world: llano, scene: { add() {} }, weather: { intensity: 0 }, playing: true, eyeLiquid: null, sky: MEDIANOCHE };
juego.skyState = () => ({ t: juego.sky, sunAngle: juego.sky * Math.PI * 2, fog: 0 });
juego.brightnessAt = () => 1;
const nat = new ctx.Nature(juego), ojo = { x: 32, y: 12.6, z: 32 };
for (let i = 0; i < 600; i++) nat.update(0.05, ojo); // 30 s de noche
const n = nat.ffPoints.geometry.drawn;
comp('de noche en el pantano salen luciérnagas', n > 60 && n <= nat.max, n);
const P = nat.ffPos.array;
let dentro = 0, lejos = 0, altas = 0;
for (let i = 0; i < n; i++) {
  const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
  if (llano.get(Math.floor(x), Math.floor(y), Math.floor(z)) !== AIR) dentro++;
  if (Math.hypot(x - ojo.x, z - ojo.z) > 22 * 1.4 + 2) lejos++;
  if (y < 11 || y > 14.5) altas++;
}
comp('ninguna dentro de un bloque', dentro === 0, dentro);
comp('todas cerca del jugador', lejos === 0, lejos);
comp('todas a poca altura sobre el suelo', altas === 0, altas);
const C = nat.ffCol.array;
let malColor = 0;
for (let i = 0; i < n; i++) if (!(C[i * 4 + 3] >= 0 && C[i * 4 + 3] <= 1)) malColor++;
comp('el brillo siempre entre 0 y 1', malColor === 0);
juego.sky = MEDIODIA;
for (let i = 0; i < 300; i++) nat.update(0.05, ojo); // 15 s de día
comp('de día se van todas', nat.ffPoints.geometry.drawn === 0, nat.ffPoints.geometry.drawn);
juego.sky = MEDIANOCHE;
ejec('CONFIG.graphics.fireflies = false');
for (let i = 0; i < 100; i++) nat.update(0.05, ojo);
comp('con la opción apagada no sale ninguna', nat.ffPoints.geometry.drawn === 0 && !nat.ffPoints.visible);
ejec('CONFIG.graphics.fireflies = true');

// 4. Los sonidos: cada canto suena sin errores, y el juego elige los que tocan.
ejec('Sound.init()');
const Sound = ejec('Sound');
for (const k of ['birds', 'jungle', 'crickets', 'frogs', 'owls']) {
  osc = 0;
  let err = null;
  try { for (let i = 0; i < 20; i++) Sound.nature(k, 1, i / 10 - 1); } catch (e) { err = e.message; }
  comp('canto "' + k + '" sin errores', !err && osc > 0, err || osc + ' notas');
}
osc = 0; Sound.nature('birds', 0, 0);
comp('a volumen 0 no suena nada', osc === 0);
const oidos = {};
ctx.espia = (k) => { oidos[k] = (oidos[k] || 0) + 1; };
ejec('Sound.nature = (k) => espia(k)');
for (let i = 0; i < 1200; i++) nat.update(0.05, ojo); // 60 s de noche en el pantano
comp('de noche en el pantano: grillos y ranas, sin pájaros',
  oidos.crickets > 20 && oidos.frogs > 5 && !oidos.birds && !oidos.jungle, JSON.stringify(oidos));
// Los búhos cantan poco (de media cada medio minuto en el bosque oscuro): se escuchan 5 minutos.
for (const k in oidos) delete oidos[k];
llano.biomeAt = () => B.DARK;
for (let i = 0; i < 6000; i++) nat.update(0.05, ojo);
comp('de noche en el bosque oscuro: búhos de vez en cuando', oidos.owls >= 3 && oidos.owls < 40, oidos.owls);
llano.biomeAt = () => B.SWAMP;
for (const k in oidos) delete oidos[k];
juego.eyeLiquid = 'water';
for (let i = 0; i < 400; i++) nat.update(0.05, ojo);
comp('con la cabeza bajo el agua no se oye nada', Object.keys(oidos).length === 0, JSON.stringify(oidos));
juego.eyeLiquid = null;
ejec('CONFIG.audio.natureSounds = false');
for (let i = 0; i < 400; i++) nat.update(0.05, ojo);
comp('con la opción apagada no se oye nada', Object.keys(oidos).length === 0);
ejec('CONFIG.audio.natureSounds = true');
juego.sky = MEDIODIA; llano.biomeAt = () => B.FOREST;
for (let i = 0; i < 20; i++) nat.update(0.05, ojo); for (const k in oidos) delete oidos[k]; // un segundo para que se note el cambio
for (let i = 0; i < 1200; i++) nat.update(0.05, ojo);
comp('de día en el bosque: pájaros y nada de noche', oidos.birds > 10 && !oidos.crickets && !oidos.owls, JSON.stringify(oidos));
for (const k in oidos) delete oidos[k];
llano.biomeAt = () => B.JUNGLE;
for (let i = 0; i < 20; i++) nat.update(0.05, ojo); for (const k in oidos) delete oidos[k];
for (let i = 0; i < 1200; i++) nat.update(0.05, ojo);
comp('en la jungla, pájaros tropicales', oidos.jungle > 10 && !oidos.birds, JSON.stringify(oidos));

// 5. Hojas que caen: de las copas con aire debajo, despacio, y se quedan en el suelo.
m = mix(solo(B.CHERRY), MEDIODIA, 0).leaves;
comp('más pétalos en el cerezal que hojas en el bosque, y en el desierto nada',
  m > mix(solo(B.FOREST), MEDIODIA, 0).leaves && mix(solo(B.FOREST), MEDIODIA, 0).leaves > mix(solo(B.PLAINS), MEDIODIA, 0).leaves && mix(solo(B.DESERT), MEDIODIA, 0).leaves === 0);
// Un bosque: árboles cada 4 columnas (tronco hasta 13, copa de 14 a 16) sobre hierba a la altura 10.
const TRONCO = ejec('B.LOG'), solido = (id) => ejec('BLOCKS[' + id + '].solid');
const bosque = mundo((x, z) => (x % 4 === 0 && z % 4 === 0) ? { 10: HIERBA, 11: TRONCO, 12: TRONCO, 13: TRONCO, 14: HOJAS, 15: HOJAS, 16: HOJAS }
  : (x % 2 === 1 && z % 4 === 0) ? { 10: HIERBA, 14: HOJAS, 15: HOJAS } : { 10: HIERBA });
bosque.biomeAt = () => B.FOREST;
const parts = new ctx.Particles({ add() {} }, null, 3000);
const j2 = { world: bosque, scene: { add() {} }, weather: { intensity: 0, stormLevel: 0 }, playing: true, eyeLiquid: null, sky: MEDIODIA, particles: parts };
j2.skyState = () => ({ t: j2.sky, sunAngle: j2.sky * Math.PI * 2, fog: 0 }); j2.brightnessAt = () => 1;
const n2 = new ctx.Nature(j2), ojo2 = { x: 32, y: 12.6, z: 32 };
ejec('CONFIG.graphics.particles = true; CONFIG.graphics.fallingLeaves = true;');
const hojas = () => { const r = []; for (let i = 0; i < parts.n; i++) if (parts.kind[i] === 5) r.push([parts.p[i * 3], parts.p[i * 3 + 1], parts.p[i * 3 + 2]]); return r; };
let maxVivas = 0, dentroH = 0, rapidas = 0, posadas = 0;
for (let i = 0; i < 400; i++) { // 20 s
  n2.update(0.05, ojo2); parts.update(0.05, bosque);
  const h = hojas(); maxVivas = Math.max(maxVivas, h.length);
  for (const [x, y, z] of h) if (solido(bosque.get(Math.floor(x), Math.floor(y), Math.floor(z)))) dentroH++;
  for (let k = 0; k < parts.n; k++) if (parts.kind[k] === 5 && parts.v[k * 3 + 1] < -1) rapidas++;
  posadas = Math.max(posadas, h.filter(([, y]) => y >= 11 && y < 11.2).length);
}
comp('en el bosque caen hojas', maxVivas >= 4 && maxVivas < 300, maxVivas + ' a la vez como mucho');
comp('ninguna hoja dentro de un bloque', dentroH === 0, dentroH);
comp('caen despacio (nunca a más de 1 bloque/s)', rapidas === 0, rapidas);
comp('se posan en el suelo', posadas > 0, posadas);
const vientoCalma = Math.hypot(ctx.Particles.wind.x, ctx.Particles.wind.z);
j2.weather.intensity = 1; j2.weather.stormLevel = 1; n2.update(0.05, ojo2);
comp('con tormenta sopla más viento', Math.hypot(ctx.Particles.wind.x, ctx.Particles.wind.z) > vientoCalma * 3);
j2.weather.intensity = 0; j2.weather.stormLevel = 0;
parts.clear(); ejec('CONFIG.graphics.fallingLeaves = false');
for (let i = 0; i < 200; i++) n2.update(0.05, ojo2);
comp('con la opción apagada no cae ninguna', parts.n === 0);
ejec('CONFIG.graphics.fallingLeaves = true; CONFIG.graphics.particles = false');
for (let i = 0; i < 200; i++) n2.update(0.05, ojo2);
comp('sin partículas tampoco', parts.n === 0);
ejec('CONFIG.graphics.particles = true');

// 6. Arcoíris: al acabar un chaparrón con el sol fuera, de espaldas al sol; de noche o en la tundra, no.
const chaparron = (j, nat) => {
  j.weather.intensity = 1; for (let i = 0; i < 20; i++) nat.update(0.05, ojo2);
  j.weather.intensity = 0; for (let i = 0; i < 20; i++) nat.update(0.05, ojo2);
};
j2.sky = 0.08; // media mañana: sol a unos 29°
let salen = 0;
for (let k = 0; k < 20; k++) { n2.rb = null; chaparron(j2, n2); if (n2.rb) salen++; }
comp('al acabar de llover sale el arcoíris (siempre)', salen === 20, salen + ' de 20');
n2.startRainbow();
for (let i = 0; i < 400; i++) n2.update(0.05, ojo2); // 20 s
comp('se ve', n2.bow.visible && n2.bowMain.material.uniforms.uAlpha.value > 0.5, f2(n2.bowMain.material.uniforms.uAlpha.value));
const sol = Math.cos(j2.sky * Math.PI * 2);
comp('está de espaldas al sol', n2.bow.dir.x * sol < 0 && n2.bow.dir.y < 0, JSON.stringify(n2.bow.dir));
j2.weather.intensity = 0.5; for (let i = 0; i < 40; i++) n2.update(0.05, ojo2);
comp('si vuelve a llover se apaga', !n2.bow.visible);
j2.weather.intensity = 0;
for (let i = 0; i < 400; i++) n2.update(0.05, ojo2);
comp('y no vuelve hasta otro chaparrón', !n2.rb);
n2.startRainbow(30);
for (let i = 0; i < 700; i++) n2.update(0.05, ojo2); // 35 s
comp('se acaba solo', !n2.rb && !n2.bow.visible);
j2.sky = MEDIANOCHE; salen = 0;
for (let k = 0; k < 10; k++) { n2.rb = null; chaparron(j2, n2); if (n2.rb) salen++; }
comp('de noche no hay arcoíris', salen === 0, salen);
// Con el sol alto también sale, y bien por encima del horizonte (el centro no baja de 20°).
j2.sky = 0.18; salen = 0;
for (let k = 0; k < 10; k++) { n2.rb = null; chaparron(j2, n2); if (n2.rb) salen++; }
comp('con el sol alto también sale', salen === 10, salen);
n2.startRainbow(); for (let i = 0; i < 400; i++) n2.update(0.05, ojo2);
comp('y asoma por encima del horizonte', n2.bow.visible && n2.bow.dir.y > -Math.sin(20.5 * Math.PI / 180), JSON.stringify(n2.bow.dir));
n2.rb = null;
j2.sky = 0.08; bosque.biomeAt = () => B.SNOWY; salen = 0;
for (let k = 0; k < 10; k++) { n2.rb = null; chaparron(j2, n2); if (n2.rb) salen++; }
comp('en la tundra (nieva) tampoco', salen === 0, salen);
bosque.biomeAt = () => B.FOREST;
n2.startRainbow(); ejec('CONFIG.graphics.rainbow = false');
for (let i = 0; i < 100; i++) n2.update(0.05, ojo2);
comp('con la opción apagada no se ve', !n2.bow.visible);
ejec('CONFIG.graphics.rainbow = true');

console.log(fallos ? '\n' + fallos + ' FALLOS' : '\nTODO BIEN');
process.exit(fallos ? 1 : 0);
