'use strict';
// Prueba de la herrería y la piedra de la versión 10 (js/blocks-v10.js, js/blocks.js, js/game.js, js/particles.js):
// verjas de lanzas, puertas de verja altas y bajas, postes, faroles, balaustradas (también la de escalera), y cómo se
// unen y se cuelgan las cosas de columnas, muros, vallas y vigas. También que el menú no pierde bloques y que los
// números de los bloques no cambian (si cambiaran, las partidas guardadas saldrían con otros bloques).
const fs = require('fs'), vm = require('vm'), path = require('path');
const { nuevoContexto, JS } = require('./contexto');
const { ctx, ejec } = nuevoContexto();

let fallos = 0;
const comp = (q, ok, d) => { if (!ok) fallos++; console.log((ok ? 'OK  ' : 'MAL ') + q + (d !== undefined ? ': ' + d : '')); };
const BLOCKS = ejec('BLOCKS'), B = ejec('B'), DIR_XZ = ejec('DIR_XZ'), TABS = ejec('INVENTORY_TABS');
const id = (n) => { const i = BLOCKS.findIndex((d) => d && d.name === n); if (i < 0) throw new Error('no existe el bloque ' + n); return i; };
const f16 = (v) => +(v * 16).toFixed(2);
// Mundo de mentira: solo los bloques que se le dan ("x,y,z" -> bloque); el resto, aire.
const mundo = (cells = {}) => (x, y, z) => cells[x + ',' + y + ',' + z] || 0;
const solo = (dx, dy, dz, b) => mundo({ [dx + ',' + dy + ',' + dz]: b });
const forma = (b, get, x = 0, y = 0, z = 0, choque = false) => (BLOCKS[b].shapeFn ? BLOCKS[b].shapeFn(get, x, y, z, b, choque) : BLOCKS[b].boxes);
const caja = (bs) => { const e = [9, 9, 9, -9, -9, -9]; for (const { b } of bs) for (let i = 0; i < 3; i++) { e[i] = Math.min(e[i], b[i]); e[i + 3] = Math.max(e[i + 3], b[i + 3]); } return e.map(f16); };
// Puntas de lanza: la punta fina (1 de ancho) que llega arriba del todo.
const puntas = (bs) => bs.filter(({ b }) => f16(b[3] - b[0]) <= 1.01 && f16(b[5] - b[2]) <= 1.01 && f16(b[4]) > 15.9).length;
const grupo = (tab, g) => { const t = TABS.find((x) => x.name === tab); return t && t.groups && t.groups.find((x) => x.name === g); };
const enGrupo = (tab, g, b) => { const gg = grupo(tab, g); return !!gg && gg.items.includes(b); };

const V = id('Verja de lanzas de fundición'), D = id('Puerta de verja de fundición'), L = id('Puerta baja de verja de fundición');
const FUSTE = id('Fuste de columna'), POSTE = id('Poste de verja de fundición'), FAROL = id('Farol de fundición');

// ---------- 1. Números de los bloques ----------
// Si alguno cambia, un bloque nuevo se ha metido en medio: las partidas guardadas saldrían con otros bloques. Los
// bloques nuevos van siempre al final del archivo.
const NUMEROS = {
  'Barrotes de hierro': 200, 'Púas de hierro': 7778, 'Verja de lanzas de hierro': 7781, 'Verja de lanzas de fundición': 7789,
  'Puerta de verja de hierro': 7790, 'Balaustrada de piedra': 7886, 'Pilar de balaustrada de piedra': 7892,
  'Macetero de ladrillo de toba con boj': 7909, 'Puerta baja de verja de hierro': 7910, 'Poste de verja de hierro': 7934,
  'Reja de ventana de hierro': 7937, 'Farol de fundición': 7951, 'Balaustrada de escalera de ladrillo de toba': 7972,
  'Brazo de farola de hierro': 7979, 'Curva de farola de fundición': 8017, 'Barra vertical de farola de hierro': 8033,
  // Versión 11.
  'Verja de escalera de hierro': 8267, 'Verja de escalera negra': 8291, 'Banco de parque de fundición': 8295, 'Jardinera negra': 8329,
};
comp('los faroles colgados siguen siendo el 7976, 7977 y 7978', ejec('IRONWORK10.hanging').slice(0, 3).join(',') === '7976,7977,7978', ejec('IRONWORK10.hanging').join(','));
// Farolas blancas: las mismas piezas, al final.
{
  const W = ejec('IRONWORK10.white');
  comp('farolas blancas: poste, farol, farol colgado, brazo, curva y barra, a partir del 8036',
    W.post === 8036 && W.lamp === 8037 && W.hang === 8038 && W.arm === 8039 && W.curve === 8041 && W.bar === 8057, JSON.stringify(W));
  comp('farolas blancas: con sus nombres', ['Poste de verja blanco', 'Farol blanco', 'Brazo de farola blanco', 'Curva de farola blanca', 'Barra vertical de farola blanca'].every((n) => id(n) > 8035));
  comp('farolas blancas: el farol se cuelga y da luz', BLOCKS[W.lamp].place({ n: [0, -1, 0], look: { x: 0, z: -1 } }) === W.hang && BLOCKS[W.hang].light === 15);
  const fw = mundo({ '0,0,0': W.post, '0,1,0': W.post, '0,2,0': W.curve + 2, '1,2,0': W.curve + 2, '1,1,0': W.hang });
  comp('farola blanca de báculo: la segunda curva baja y el farol llega a la argolla', caja(forma(W.curve + 2, fw, 1, 2, 0))[1] === 0 && caja(forma(W.hang, fw, 1, 1, 0))[4] === 16);
  comp('el poste blanco se une a la verja como los demás', caja(forma(id('Verja de lanzas de hierro'), solo(1, 0, 0, W.post)))[3] > 16);
  comp('nombres en femenino: «Curva de farola oxidada», «Barra vertical de farola oxidada»', id('Curva de farola oxidada') === 7999 && id('Barra vertical de farola oxidada') === 8034);
}
// Verjas blancas y doradas: verja, puerta alta y baja (y el poste dorado), al final.
{
  const K = ejec('SPEAR10.colors');
  comp('verjas blancas y doradas: sus números', JSON.stringify({ white: K.white, gold: K.gold }) === JSON.stringify({ white: { fence: 8058, door: 8059, low: 8091 }, gold: { fence: 8099, door: 8100, low: 8132, post: 8140 } }), JSON.stringify({ white: K.white, gold: K.gold }));
  // Verde inglés y negro mate (versión 11): todas las piezas de verja y de farola.
  const sinTex = (c) => { const o = Object.assign({}, c); delete o.tex; return JSON.stringify(o); };
  comp('verjas y farolas verdes y negras: sus números',
    sinTex(K.green) === JSON.stringify({ fence: 8141, door: 8142, low: 8174, post: 8182, lamp: 8183, hang: 8184, arm: 8185, curve: 8187, bar: 8203 }) &&
    sinTex(K.black) === JSON.stringify({ fence: 8204, door: 8205, low: 8237, post: 8245, lamp: 8246, hang: 8247, arm: 8248, curve: 8250, bar: 8266 }), sinTex(K.green) + ' / ' + sinTex(K.black));
  for (const [k, n] of [['green', 'verde'], ['black', 'negra']]) {
    const c = K[k], fb = mundo({ '0,0,0': c.post, '0,1,0': c.post, '0,2,0': c.curve + 2, '1,2,0': c.curve + 2, '1,1,0': c.hang });
    comp('farola ' + n + ' de báculo: la segunda curva baja y el farol llega a la argolla', caja(forma(c.curve + 2, fb, 1, 2, 0))[1] === 0 && caja(forma(c.hang, fb, 1, 1, 0))[4] === 16);
    comp('farol ' + n + ': se cuelga y da luz', BLOCKS[c.lamp].place({ n: [0, -1, 0], look: { x: 0, z: -1 } }) === c.hang && BLOCKS[c.hang].light === 15);
  }
  for (const [k, n] of [['white', 'blanca'], ['gold', 'dorada'], ['green', 'verde'], ['black', 'negra']]) {
    const F = K[k].fence, Dk = K[k].door, Lk = K[k].low;
    comp('verja ' + n + ': con su punta, se une a la piedra y apilada pierde la punta', puntas(forma(F, () => 0)) === 1 && caja(forma(F, solo(1, 0, 0, B.STONE)))[3] === 16 && puntas(forma(F, solo(0, 1, 0, F))) === 0);
    comp('puerta de verja ' + n + ': por el centro y con puerta doble', caja(forma(Dk, () => 0))[2] === 7 && ejec('DOOR_MIRROR').has(Dk));
    comp('puerta baja de verja ' + n + ': la verja se une a ella', caja(forma(F, solo(1, 0, 0, Lk)))[3] === 16);
  }
  comp('el poste dorado se une a la verja dorada', caja(forma(K.gold.fence, solo(1, 0, 0, K.gold.post)))[3] > 16);
}
for (const [n, num] of Object.entries(NUMEROS)) comp('el bloque «' + n + '» sigue siendo el ' + num, id(n) === num, id(n));

// ---------- 2. Menú ----------
comp('barrotes de hierro en Formas > Vallas y barandillas (no en Naturaleza: «Barro»tes)', enGrupo('Formas', 'Vallas y barandillas', B.IRON_BARS));
comp('chimeneas en Tejados > Chimeneas', enGrupo('Tejados', 'Chimeneas', id('Chimenea de ladrillo')));
comp('telaraña fuera de Luces', !TABS.find((t) => t.name === 'Luces').items.includes(id('Telaraña')));
comp('bloque de nieve fuera de Metales y gemas', !enGrupo('Construcción', 'Metales y gemas', id('Bloque de nieve')));
comp('puertas de verja (altas y bajas) en Puertas y ventanas > Puertas de verja', enGrupo('Puertas y ventanas', 'Puertas de verja', D) && enGrupo('Puertas y ventanas', 'Puertas de verja', L));
comp('la puerta de hierro con las puertas (no en Energía), la trampilla de hierro con las trampillas, los rastrillos con los portones',
  enGrupo('Puertas y ventanas', 'Puertas', id('Puerta de hierro')) && enGrupo('Puertas y ventanas', 'Trampillas', id('Trampilla de hierro')) && enGrupo('Puertas y ventanas', 'Portones y puentes', id('Rastrillo de hierro')));
comp('en Energía se quedan palancas, botones, cables, ascensores y lámparas, sin puertas ni farolas',
  ['Palanca', 'Cable de energía', 'Ascensor de acero', 'Lámpara'].every((n) => enGrupo('Energía', 'Energía', id(n))) && !TABS.find((t) => t.name === 'Energía').items.some((b) => BLOCKS[b].door || /^Farola/.test(BLOCKS[b].name)));
comp('verjas, púas y postes en Formas > Verjas y púas; balaustradas en Formas > Balaustradas',
  [V, POSTE, id('Púas de hierro')].every((b) => enGrupo('Formas', 'Verjas y púas', b)) && [id('Balaustrada de mármol'), id('Balaustrada de escalera de mármol'), id('Pilar de balaustrada de mármol')].every((b) => enGrupo('Formas', 'Balaustradas', b)));
comp('rejas nuevas en Ventanas; faroles y piezas de farola (y las farolas de calle) en Luces > Farolas',
  enGrupo('Puertas y ventanas', 'Ventanas y contraventanas', id('Reja de ventana de fundición')) && [FAROL, id('Brazo de farola de hierro'), id('Curva de farola blanca'), id('Farola'), id('Poste de farola')].every((b) => enGrupo('Luces', 'Farolas', b)));
comp('jarrones y adornos sueltos en Adornos', ['Jarrón de mármol', 'Calavera', 'Globo terráqueo'].every((n) => enGrupo('Adornos', 'Adornos', id(n))));

// ---------- 3. La verja de lanzas se une ----------
const llegaX = (vecino, dx = 1) => { const c = caja(forma(V, solo(dx, 0, 0, vecino))); return dx > 0 ? c[3] : c[0]; };
comp('a la piedra', llegaX(B.STONE) === 16);
comp('a un muro, una valla y unos barrotes', [B.WALL0, B.FENCE0, B.IRON_BARS].every((n) => llegaX(n) === 16));
comp('a una columna, hasta tocarla (más allá del borde)', llegaX(FUSTE) > 16, llegaX(FUSTE));
comp('a un poste de verja, hasta tocarlo', llegaX(POSTE) > 16, llegaX(POSTE));
comp('a la puerta baja por el lado de la hoja', llegaX(L) === 16);
comp('pero no por delante de la puerta baja', caja(forma(V, solo(0, 0, 1, L)))[5] < 16);
comp('a la puerta alta por el lado de la hoja', llegaX(D) === 16);
// (Los barrotes, como todos los paneles, son de una pieza por eje: se mira hasta dónde llegan.)
comp('el muro y los barrotes se unen a la verja', forma(B.WALL0, solo(1, 0, 0, V)).length > 1 && caja(forma(B.IRON_BARS, solo(1, 0, 0, V)))[3] === 16 && caja(forma(B.IRON_BARS, mundo()))[3] === 9);
comp('las vallas solo se unen a la puerta de valla por sus postes', forma(B.FENCE0, solo(1, 0, 0, id('Puerta de valla de roble'))).length > 1 && forma(B.FENCE0, solo(0, 0, 1, id('Puerta de valla de roble'))).length === 1);

// ---------- 4. Verja alta: las puntas, solo arriba del todo ----------
comp('verja sola, con su punta', puntas(forma(V, () => 0)) === 1);
for (const [n, encima] of [['otra verja', V], ['una puerta baja', L], ['una puerta alta', D]])
  comp('verja con ' + n + ' encima, sin puntas', puntas(forma(V, solo(0, 1, 0, encima))) === 0);
comp('puerta baja con una verja encima, sin puntas', puntas(forma(L, solo(0, 1, 0, V))) === 0);

// ---------- 5. Puerta de verja alta ----------
const M = ejec('DOOR_MIRROR').get(D);
for (let f = 0; f < 4; f++) {
  const c = caja(forma(D + f, () => 0)), centro = f % 2 === 0 ? [c[2], c[5]] : [c[0], c[3]];
  comp('alta mirando a ' + f + ': cerrada, por el centro (de 7 a 9, como la verja)', centro[0] === 7 && centro[1] === 9, centro.join('-'));
  const a = caja(forma(D + f + 4, () => 0)), am = caja(forma(M + f + 4, () => 0));
  const lado = (e) => (f % 2 === 0 ? (e[0] < 1 ? -1 : e[3] > 15 ? 1 : 0) : (e[2] < 1 ? -1 : e[5] > 15 ? 1 : 0));
  comp('alta mirando a ' + f + ': abierta, contra un lado, y la de la bisagra al otro lado, contra el otro', lado(a) !== 0 && lado(am) === -lado(a));
}
comp('alta: 3 puntas arriba; con otra puerta encima, ninguna; abajo, ninguna',
  puntas(forma(D + 8, () => 0)) === 3 && puntas(forma(D + 8, solo(0, 1, 0, D))) === 0 && puntas(forma(D, () => 0)) === 0);

// ---------- 6. Puerta baja de verja ----------
const lado = (get) => { const e = caja(forma(L + 4, get)); return e[0] < 1 ? 'x-' : e[3] > 15 ? 'x+' : '?'; };
comp('baja: sola, la bisagra a un lado', lado(() => 0) === 'x-');
comp('baja: dos juntas, cada bisagra en su extremo (puerta doble)', lado(solo(1, 0, 0, L)) === 'x-' && lado(solo(-1, 0, 0, L)) === 'x+');
{
  // Apiladas: se abren y se cierran todas a la vez (métodos de game.js, tomados del texto: game.js no carga aquí).
  const src = fs.readFileSync(path.join(JS, 'game.js'), 'utf8');
  const metodo = (name) => { const i = src.indexOf('\n  ' + name + '('); const j = src.indexOf('\n  }\n', i); return src.slice(i, j + 4); };
  vm.runInContext('globalThis.__Pila = class { ' + metodo('lowGateStack') + metodo('setLowGateStack') + ' }', ctx);
  const cells = { '0,1,0': L + 1, '0,2,0': L + 1, '0,3,0': L + 1 };
  const g = new (ejec('__Pila'))();
  g.world = { get: (x, y, z) => cells[x + ',' + y + ',' + z] || 0 };
  g.setBlock = (x, y, z, b) => { cells[x + ',' + y + ',' + z] = b; };
  g.setLowGateStack(0, 2, 0, 3, true);
  comp('baja: apiladas, al abrir la del medio se abren las tres', [1, 2, 3].every((y) => cells['0,' + y + ',0'] === L + 7));
  g.setLowGateStack(0, 3, 0, 3, false);
  comp('baja: y al cerrar la de arriba se cierran las tres', [1, 2, 3].every((y) => cells['0,' + y + ',0'] === L + 3));
  const get = g.world.get;
  comp('baja: apiladas, puntas solo en la de arriba', [1, 2, 3].map((y) => puntas(forma(cells['0,' + y + ',0'], get, 0, y, 0))).join(',') === '0,0,3');
}

// ---------- 7. Postes y farolas ----------
{
  const get = mundo({ '0,0,0': POSTE, '0,1,0': POSTE, '0,2,0': POSTE, '0,3,0': FAROL });
  comp('poste solo: con basa y remate', forma(POSTE, () => 0).length === 7);
  comp('tres postes y un farol (una farola): sin remates en medio, el de arriba recto hasta el farol',
    forma(POSTE, get, 0, 1, 0).length === 1 && caja(forma(POSTE, get, 0, 2, 0))[4] === 16);
  comp('el farol da luz y se sostiene sobre el poste', BLOCKS[FAROL].light === 15 && BLOCKS[FAROL].canStay(get, 0, 3, 0, FAROL));
  // Farol colgado: clic en la cara de abajo de un bloque.
  const HF = ejec('IRONWORK10.hanging')[2];
  comp('el farol se cuelga (cara de abajo) o se pone de pie (cara de arriba), y colgado da el de pie al romperlo',
    BLOCKS[FAROL].place({ n: [0, -1, 0], look: { x: 0, z: -1 } }) === HF && BLOCKS[FAROL].place({ n: [0, 1, 0], look: { x: 0, z: -1 } }) === FAROL && BLOCKS[HF].item === FAROL);
  comp('colgado: se sostiene bajo piedra, no en el aire', BLOCKS[HF].canStay(solo(0, 1, 0, B.STONE), 0, 0, 0, HF) && !BLOCKS[HF].canStay(() => 0, 0, 0, 0, HF));
  // Farola de báculo: postes, curva que sale hacia x+, brazo y farol colgado bajo el brazo.
  const CUR = id('Curva de farola de fundición'), BRA = id('Brazo de farola de fundición');
  const fb = mundo({ '0,0,0': POSTE, '0,1,0': POSTE, '0,2,0': CUR + 2, '1,2,0': BRA, '1,1,0': HF });
  comp('báculo: el poste sigue recto bajo la curva', caja(forma(POSTE, fb, 0, 1, 0))[4] === 16 && forma(POSTE, fb, 0, 1, 0).length === 1);
  const cu = caja(forma(CUR + 2, fb, 0, 2, 0));
  comp('báculo: la curva sube desde el poste y sale por el lado a la altura del brazo', cu[1] === 0 && cu[3] === 16 && cu[4] >= 14.5, cu.join(','));
  const br = forma(BRA, fb, 1, 2, 0), bc = caja(br);
  comp('báculo: el brazo va de lado a lado, a la altura del collarín, con remate en el extremo libre', bc[0] === 0 && bc[3] === 16 && br.length === 3, bc.join(','));
  comp('báculo: el farol colgado sube hasta tocar el brazo', caja(forma(HF, fb, 1, 1, 0))[4] === 28.5, caja(forma(HF, fb, 1, 1, 0))[4]);
  // Cuatro brazos curvos de un mismo poste: una curva encima y un brazo a cada lado, todos puestos «a lo largo de x»:
  // la curva se dobla hacia los cuatro y los brazos de los lados z se giran solos hacia fuera.
  {
    const f4 = mundo({ '0,0,0': POSTE, '0,1,0': POSTE, '0,2,0': CUR, '1,2,0': BRA, '-1,2,0': BRA, '0,2,1': BRA, '0,2,-1': BRA });
    const c4 = caja(forma(CUR, f4, 0, 2, 0));
    comp('cuatro brazos curvos: la curva sale hacia los cuatro lados', c4[0] === 0 && c4[3] === 16 && c4[2] === 0 && c4[5] === 16, c4.join(','));
    const bz = caja(forma(BRA, f4, 0, 2, 1));
    comp('cuatro brazos curvos: el brazo del lado z se gira solo hacia fuera', bz[2] === 0 && bz[5] === 16 && bz[0] > 6, bz.join(','));
    comp('una curva sin brazos se dobla hacia donde se puso', caja(forma(CUR + 4, () => 0))[5] === 16 && caja(forma(CUR + 4, () => 0))[2] > 5);
    comp('al ponerla, sale el tramo hacia quien la pone (mirando hacia z+, el tramo va hacia z-)', BLOCKS[CUR].place({ n: [0, 1, 0], look: { x: 0, z: 1 } }) === CUR + 1);
  }
  // Cuatro curvas en la punta de un poste: con una curva en la mano, clic en un lado de una curva puesta le añade un
  // tramo hacia ese lado (hacia quien hace clic); si ya lo tenía, o en la cara de arriba, se pone otra curva, como
  // cualquier bloque (el trozo de game.js: placeBlock, tomado del texto).
  {
    comp('las curvas siguen siendo el 7981, 7999 y 8017 (16 estados cada una: sus tramos)', ejec('IRONWORK10.curves').slice(0, 3).join(',') === '7981,7999,8017');
    const src = fs.readFileSync(path.join(JS, 'game.js'), 'utf8');
    const i = src.indexOf('    // Curva de farola en un lado de otra igual'), j = src.indexOf('    const x = h.x + h.n[0], y = h.y + h.n[1], z = h.z + h.n[2];', i);
    comp('game.js añade el tramo antes de buscar dónde poner el bloque', i > 0 && j > i);
    const cells = { '0,2,0': CUR + 2 };   // la primera, con un tramo hacia x+
    const g = { swingT: 0, setBlock: (x, y, z, b) => { cells[x + ',' + y + ',' + z] = b; } };
    // Devuelve true si añadió el tramo (y no siguió a poner otro bloque).
    const clic = vm.runInContext('(function (g, def, tdef, h, Sound) { ' + src.slice(i, j).replace(/this\./g, 'g.') + ' return false; })', ctx);
    const sonido = { block() {} };
    const enCara = (n) => clic(g, BLOCKS[CUR], BLOCKS[cells['0,2,0']], { x: 0, y: 2, z: 0, n }, sonido) !== false;
    const añadidos = [[0, 0, 1], [-1, 0, 0], [0, 0, -1]].map(enCara);   // clic en las caras z+, x- y z-
    const ahora = BLOCKS[cells['0,2,0']], c4 = caja(forma(cells['0,2,0'], () => 0, 0, 2, 0));
    comp('clic en tres lados sin tramo: los añade, y queda una curva de cuatro tramos', añadidos.every(Boolean) && ahora.curveBits === 15 && c4[0] === 0 && c4[3] === 16 && c4[2] === 0 && c4[5] === 16, ahora.curveBits);
    comp('clic en un lado que ya tiene tramo: pone otra curva al lado (no toca esta)', !enCara([1, 0, 0]) && cells['0,2,0'] === ahora.id);
    comp('clic en la cara de arriba: pone otra curva encima', !enCara([0, 1, 0]));
    comp('al romperla da una curva', ahora.item === CUR);
    // Una curva encima de otra: la de abajo sigue recta por el centro hasta engancharse.
    const dos = mundo({ '0,2,0': CUR + 2, '0,3,0': CUR + 2 });
    comp('curva encima de otra: la de abajo sube por el centro hasta arriba', caja(forma(CUR + 2, dos, 0, 2, 0))[4] === 16 && caja(forma(CUR + 2, () => 0))[4] < 16);
  }
  // Báculo de dos cuartos: la segunda curva, al lado de donde acaba la primera y sin nada debajo, baja hasta el centro
  // y acaba en una argolla, se pusiera como se pusiera. También al final de un brazo.
  {
    for (const segunda of [CUR + 2, CUR + 8, CUR + 1]) {
      const fq = mundo({ '0,0,0': POSTE, '0,1,0': POSTE, '0,2,0': CUR + 2, '1,2,0': segunda, '1,1,0': HF });
      const dn = forma(segunda, fq, 1, 2, 0), de = caja(dn);
      const entra = dn.some(({ b }) => f16(b[0]) === 0 && f16(b[1]) === 12.5 && f16(b[4]) === 14.5);
      comp('báculo de dos cuartos (segunda puesta con tramos ' + BLOCKS[segunda].curveBits + '): entra a la altura de la primera y baja hasta abajo',
        entra && de[1] === 0 && de[3] < 10, de.join(','));
      comp('báculo de dos cuartos: el farol colgado llega hasta la argolla', caja(forma(HF, fq, 1, 1, 0))[4] === 16);
    }
    const fa = mundo({ '0,0,0': POSTE, '0,1,0': POSTE, '0,2,0': CUR + 2, '1,2,0': BRA, '2,2,0': CUR + 2 });
    const da = caja(forma(CUR + 2, fa, 2, 2, 0));
    comp('báculo largo: la curva al final de un brazo también baja', da[0] === 0 && da[1] === 0 && da[3] < 10, da.join(','));
    comp('báculo largo: el brazo no lleva remate junto a la bajada', forma(BRA, fa, 1, 2, 0).length === 2);
    comp('una curva suelta sigue subiendo', caja(forma(CUR + 2, () => 0))[4] > 14 && caja(forma(CUR + 2, () => 0))[0] > 5);
  }
  // Brazo de pared: la curva puesta contra un muro (tramo hacia fuera, el muro detrás) sale del muro con una placa y baja
  // hasta la argolla del centro; el farol se cuelga debajo. Con el muro del otro lado, o sobre un poste, sigue siendo curva.
  {
    const fw = mundo({ '-1,2,0': B.STONE, '0,2,0': CUR + 2, '0,1,0': HF });
    const bw = forma(CUR + 2, fw, 0, 2, 0), cw = caja(bw);
    comp('curva contra un muro: brazo de pared, de la placa en el muro hasta la argolla del centro', cw[0] === 0 && cw[1] === 0 && cw[3] < 10 && cw[4] === 16 && bw.some(({ b }) => f16(b[0]) === 0 && f16(b[3]) === 1 && f16(b[4]) === 16), cw.join(','));
    comp('brazo de pared: el farol colgado debajo se sostiene y llega hasta la argolla', BLOCKS[HF].canStay(fw, 0, 1, 0, HF) && caja(forma(HF, fw, 0, 1, 0))[4] === 16);
    comp('brazo de pared, en los cuatro lados (el muro, siempre detrás de su tramo)', [0, 1, 2, 3].every((e) => {
      const [dx, dz] = DIR_XZ[e], st = CUR + (1 << ((e + 2) % 4)), c = caja(forma(st, mundo({ [dx + ',2,' + dz]: B.STONE }), 0, 2, 0));
      return c[1] === 0 && (dx < 0 ? c[0] === 0 : dx > 0 ? c[3] === 16 : dz < 0 ? c[2] === 0 : c[5] === 16);
    }));
    comp('con el muro hacia donde va su tramo, sigue siendo una curva que sube', caja(forma(CUR + 2, mundo({ '1,2,0': B.STONE }), 0, 2, 0))[0] > 5);
    comp('sobre un poste junto a un muro, sigue siendo la curva de la farola', caja(forma(CUR + 2, mundo({ '0,1,0': POSTE, '-1,2,0': B.STONE }), 0, 2, 0))[0] > 5);
  }
  // Barras verticales: colgadas del cuarto de bajada (dos y el farol), bajo un brazo, y entre el poste y la curva.
  {
    const BAR = id('Barra vertical de farola de fundición');
    const fv = mundo({ '0,0,0': POSTE, '0,1,0': POSTE, '0,2,0': CUR + 2, '1,2,0': CUR + 2, '1,1,0': BAR, '1,0,0': BAR, '1,-1,0': HF });
    const dn = caja(forma(CUR + 2, fv, 1, 2, 0));
    comp('barras colgadas del cuarto de bajada: la curva sigue bajando', dn[0] === 0 && dn[1] === 0 && dn[3] < 10, dn.join(','));
    comp('barras colgadas: la de arriba sin argolla, la de abajo con argolla', forma(BAR, fv, 1, 1, 0).length === 1 && forma(BAR, fv, 1, 0, 0).length === 2);
    comp('barras colgadas: el farol, debajo de la última, llega hasta ella', caja(forma(HF, fv, 1, -1, 0))[4] === 16);
    const fb2 = mundo({ '0,0,0': POSTE, '1,0,0': BRA, '1,-1,0': BAR });
    comp('barra bajo un brazo: sube hasta tocarlo', caja(forma(BAR, fb2, 1, -1, 0))[4] === 28.5, caja(forma(BAR, fb2, 1, -1, 0))[4]);
    const fp = mundo({ '0,0,0': POSTE, '0,1,0': BAR, '0,2,0': CUR + 2 });
    comp('barra entre el poste y la curva: el poste sigue recto y la curva sube (no baja)',
      caja(forma(POSTE, fp, 0, 0, 0))[4] === 16 && forma(POSTE, fp, 0, 0, 0).length < 7 && caja(forma(CUR + 2, fp, 0, 2, 0))[0] > 5 && forma(BAR, fp, 0, 1, 0).length === 1);
    comp('barra sola: con argolla', forma(BAR, () => 0).length === 2);
    // Sobre la curva (o curvas), alineada con el mástil, para más altura: poste, curva de 4 tramos, barra, curva, barra.
    const fm = mundo({ '0,0,0': POSTE, '0,1,0': CUR + 15, '0,2,0': BAR, '0,3,0': CUR + 2, '0,4,0': BAR });
    const alto = (bs) => bs.filter(({ b }) => f16(b[0]) === 7 && f16(b[3]) === 9 && f16(b[2]) === 7 && f16(b[5]) === 9).reduce((m, { b }) => Math.max(m, f16(b[4])), 0);
    const bm = caja(forma(BAR, fm, 0, 2, 0));
    comp('barra sobre una curva: centrada en el mástil, de abajo arriba, y la curva sigue recta hasta ella',
      bm[0] === 7 && bm[3] === 9 && bm[1] === 0 && bm[4] === 16 && alto(forma(CUR + 15, fm, 0, 1, 0)) === 16, bm.join(','));
    comp('otra curva encima de la barra: sube (no baja)', caja(forma(CUR + 2, fm, 0, 3, 0))[0] > 5);
    comp('la barra de arriba del todo lleva remate; las de en medio, no', forma(BAR, fm, 0, 4, 0).length === 4 && forma(BAR, fm, 0, 2, 0).length === 1);
  }
  // Brazos unidos entre sí, como las vallas: en línea (aunque uno se pusiera de lado), en esquina, en T y en cruz.
  {
    const enLinea = mundo({ '0,0,0': BRA, '1,0,0': BRA + 1, '2,0,0': BRA });
    const remates = (bs) => bs.filter(({ b }) => f16(b[4] - b[1]) === 3).length;
    comp('brazos en línea: el del medio (puesto de lado) se une, y solo los extremos llevan remate',
      caja(forma(BRA + 1, enLinea, 1, 0, 0))[0] === 0 && caja(forma(BRA + 1, enLinea, 1, 0, 0))[3] === 16 && [0, 1, 2].map((x) => remates(forma(x === 1 ? BRA + 1 : BRA, enLinea, x, 0, 0))).join(',') === '1,0,1');
    const esq = caja(forma(BRA, mundo({ '0,0,0': BRA, '1,0,0': BRA, '1,0,1': BRA }), 1, 0, 0));
    comp('brazos en esquina: tramos hacia los dos lados unidos, sin remate', esq[0] === 0 && esq[3] < 10 && esq[5] === 16 && esq[2] > 6, esq.join(','));
    const cruz = caja(forma(BRA, mundo({ '0,0,0': BRA, '1,0,0': BRA, '2,0,0': BRA, '1,0,1': BRA, '1,0,-1': BRA }), 1, 0, 0));
    comp('brazos en cruz: los cuatro tramos', cruz[0] === 0 && cruz[3] === 16 && cruz[2] === 0 && cruz[5] === 16);
  }
  // Brazo doble: un brazo a cada lado del poste; los dos llegan hasta tocar el collarín (5 a 11).
  const fd = mundo({ '0,0,0': POSTE, '0,1,0': POSTE, '1,1,0': BRA, '-1,1,0': BRA });
  comp('brazo doble: los dos brazos llegan hasta tocar el poste', caja(forma(BRA, fd, -1, 1, 0))[3] === 21 && caja(forma(BRA, fd, 1, 1, 0))[0] === -5);
}

// ---------- 8. Cosas de pared, antorchas y lo que cuelga ----------
const WALL_SIDE = ejec('WALL_SIDE');
const pared = (n) => { const b = [...WALL_SIDE.keys()].find((k) => BLOCKS[k].name === n); return [b, DIR_XZ[WALL_SIDE.get(b)]]; };
for (const [n, ancha] of [['Aplique de pared', false], ['Cuadro', true], ['Reja de ventana de fundición', true]]) {
  const [b, [dx, dz]] = pared(n);
  const en = (sup) => BLOCKS[b].canStay(solo(dx, 0, dz, sup), 0, 0, 0, b);
  comp(n + ': en piedra y en un muro sí; en el aire no', en(B.STONE) && en(B.WALL0) && !en(0));
  comp(n + (ancha ? ': ancha, no se cuelga de una columna' : ': estrecha, sí se cuelga de una columna'), en(FUSTE) === !ancha);
  if (!ancha) {
    const antes = forma(b, solo(dx, 0, dz, B.STONE))[0].b, ahora = forma(b, solo(dx, 0, dz, FUSTE))[0].b;
    comp(n + ': en la columna se acerca hasta tocarla', f16((ahora[0] - antes[0]) * dx + (ahora[2] - antes[2]) * dz) === 3);
  }
}
{
  const T = B.TORCH + 1, [dx, dz] = DIR_XZ[0];
  const antorcha = (sup) => ({ ok: BLOCKS[T].canStay(solo(dx, 0, dz, sup), 0, 0, 0, T), z: f16(forma(T, solo(dx, 0, dz, sup))[0].b[2]) });
  comp('antorcha en un muro: se sostiene y toca el poste del muro', antorcha(B.WALL0).ok && antorcha(B.WALL0).z === -4, antorcha(B.WALL0).z);
  comp('antorcha en una columna: la toca', antorcha(FUSTE).ok && antorcha(FUSTE).z === -3, antorcha(FUSTE).z);
}
{
  const F = B.LANTERN + 1, VIGA = id('Viga de madera');
  const alto = (sup) => f16(forma(F, solo(0, 1, 0, sup))[0].b[4]);
  comp('farol colgante: bajo piedra, como siempre; bajo una viga, sube hasta tocarla', alto(B.STONE) === 15 && alto(VIGA) === 19, alto(VIGA));
}

// ---------- 9. Balaustradas ----------
{
  const BM = id('Balaustrada de mármol'), PIL = id('Pilar de balaustrada de mármol');
  const pilar = (bs) => bs.some(({ b }) => f16(b[3] - b[0]) >= 6.9 && f16(b[4]) >= 13.9 && b[1] === 0);
  comp('balaustrada sola, en un extremo y en una esquina: pilar; en un tramo recto: columnilla',
    pilar(forma(BM, () => 0)) && pilar(forma(BM, solo(1, 0, 0, BM))) && pilar(forma(BM, mundo({ '1,0,0': BM, '0,0,1': BM })))
    && !pilar(forma(BM, mundo({ '1,0,0': BM, '-1,0,0': BM }))));
  comp('la balaustrada llega hasta el pilar suelto', caja(forma(BM, solo(1, 0, 0, PIL)))[3] > 16);
  const RL = id('Balaustrada de escalera de mármol'), ESC = id('Escaleras de piedra');
  // Tramo plano + escalera: escalera en (0, 0, 0) que sube hacia x+ (lado 1), con la de escalera encima, en (0, 1, 0).
  {
    const get = mundo({ '0,0,0': ESC + 1, '0,1,0': RL, '1,1,0': BM, '-1,0,0': BM });
    const arriba = caja(forma(BM, get, 1, 1, 0)), abajo = caja(forma(BM, get, -1, 0, 0));
    comp('la balaustrada plana del rellano de arriba se une a la de escalera', arriba[0] === 0, arriba.join(','));
    comp('la del rellano de abajo se une al peldaño que tiene la de escalera encima', abajo[3] === 16, abajo.join(','));
    // El pasamanos plano (de 13 a 16) y el inclinado coinciden en los dos empalmes.
    const rl = forma(RL, get, 0, 1, 0).filter(({ b }) => f16(b[4] - b[1]) === 3);
    const ext0 = rl.find(({ b }) => f16(b[0]) === 0), ext16 = rl.find(({ b }) => f16(b[3]) === 16);
    comp('el pasamanos inclinado empalma a la altura del plano en los dos extremos',
      ext0 && ext16 && f16(ext0.b[1]) + 1.5 - 1 === -1.5 && f16(ext16.b[1]) + 1.5 + 1 === 14.5);
  }
  for (let f = 0; f < 4; f++) {
    const bs = forma(RL, solo(0, -1, 0, ESC + f));
    const tramos = bs.filter(({ b }) => f16(b[4] - b[1]) === 3 && (f16(b[3] - b[0]) === 2 || f16(b[5] - b[2]) === 2));
    const bajo = tramos.reduce((a, c) => (c.b[1] < a.b[1] ? c : a)), alto = tramos.reduce((a, c) => (c.b[1] > a.b[1] ? c : a));
    const hacia = [Math.sign(alto.b[0] - bajo.b[0]), Math.sign(alto.b[2] - bajo.b[2])];
    comp('balaustrada de escalera, escalera que sube hacia ' + f + ': sube hacia el mismo lado y empalma con las planas (de -0,5 a 13,5)',
      hacia[0] === DIR_XZ[f][0] && hacia[1] === DIR_XZ[f][1] && f16(bajo.b[1]) + 1.5 === -0.5 && f16(alto.b[1]) + 1.5 === 13.5);
  }
}

// ---------- 9c. Verja de escalera ----------
// La verja de lanzas inclinada, encima de una escalera: sube hacia donde sube la escalera, y sus travesaños empalman con
// los de la verja recta del rellano de abajo (un bloque más abajo: 1,5 y 9 de su bloque son -14,5 y -7 de este) y del
// de arriba (1,5 y 9).
{
  const VE = ejec('SPEAR10.stairFences'), ESC = id('Escaleras de piedra');
  {
    const R = ejec('SPEAR10.colors.red'), id = (n) => BLOCKS.findIndex((b) => b && b.name === n);
    const piezas = ['Verja de lanzas roja', 'Puerta de verja roja', 'Puerta baja de verja roja', 'Poste de verja rojo', 'Farol rojo',
      'Brazo de farola rojo', 'Curva de farola roja', 'Barra vertical de farola roja', 'Verja de escalera roja', 'Barandilla de escalera roja',
      'Barandilla recta roja', 'Banco de parque rojo', 'Papelera roja', 'Fuente de parque roja', 'Jardinera roja'];
    comp('rojo cobrizo: todas las piezas, a partir del 8449 (nada de lo anterior cambia de número)', piezas.every((n) => id(n) >= 8449) && id('Verja de lanzas roja') === 8449 && id('Jardinera negra') === 8329 && id('Barandilla recta negra') === 8417,
      piezas.filter((n) => id(n) < 8449).join());
    comp('rojo cobrizo: la fuente de parque roja también se apaga, y su barandilla recta hace esquinas a mano',
      ejec('FOUNTAINS11').some(([on]) => on === R.park.fountain) && BLOCKS[R.railing].railCornerBase === R.railCorner && BLOCKS[R.railCorner].item === R.railing);
    // En el menú, cada pieza con sus colores en orden: ... dorado, rojo, verde, negro.
    const orden = (g, a, b, c) => { const T = ejec('INVENTORY_TABS'); for (const t of T) for (const gr of t.groups || []) if (gr.name === g) { const i = [a, b, c].map((n) => gr.items.indexOf(id(n))); return i.every((k) => k >= 0) && i[0] + 1 === i[1] && i[1] + 1 === i[2]; } return false; };
    comp('menú: el rojo, entre el dorado y el verde, en cada pieza',
      orden('Verjas y púas', 'Verja de lanzas dorada', 'Verja de lanzas roja', 'Verja de lanzas verde') &&
      orden('Vallas y barandillas', 'Barandilla recta dorada', 'Barandilla recta roja', 'Barandilla recta verde') &&
      orden('Puertas de verja', 'Puerta baja de verja dorada', 'Puerta baja de verja roja', 'Puerta baja de verja verde') &&
      orden('Farolas', 'Curva de farola blanca', 'Curva de farola roja', 'Curva de farola verde'));   // (no hay farolas doradas)
    comp('menú: el mobiliario de parque, agrupado por pieza y por color', orden('Mobiliario de parque', 'Banco de parque dorado', 'Banco de parque rojo', 'Banco de parque verde') && orden('Mobiliario de parque', 'Jardinera dorada', 'Jardinera roja', 'Jardinera verde'));
  }
  comp('verja de escalera: ocho colores (con el rojo)', VE.length === 8 && VE.every((b) => /^Verja de escalera /.test(BLOCKS[b].name)));
  // Las lanzas (su punta, 1 x 1) dicen hacia dónde sube: la de más abajo y la de más arriba.
  const puntasDe = (bs) => bs.filter(({ b }) => f16(b[3] - b[0]) === 1 && f16(b[5] - b[2]) === 1);
  for (let f = 0; f < 4; f++) {
    const bs = forma(VE[0], solo(0, -1, 0, ESC + f)), pu = puntasDe(bs);
    const bajo = pu.reduce((a, c) => (c.b[4] < a.b[4] ? c : a)), alto = pu.reduce((a, c) => (c.b[4] > a.b[4] ? c : a));
    const hacia = [Math.sign(alto.b[0] - bajo.b[0]), Math.sign(alto.b[2] - bajo.b[2])];
    comp('verja de escalera sobre una escalera que sube hacia ' + f + ': sube hacia el mismo lado', hacia[0] === DIR_XZ[f][0] && hacia[1] === DIR_XZ[f][1]);
    // Nada dentro de un peldaño, ni casi pegado a uno (a menos de 1/16): parpadeaba donde la verja se une al escalón.
    const [ex, ez] = DIR_XZ[f];
    const u = (x, z) => (ex ? (ex > 0 ? x : 16 - x) : (ez > 0 ? z : 16 - z));   // lo que avanza la escalera, de 0 a 16
    let mal = 0;
    for (const { b } of bs) {
      const u0 = Math.min(u(f16(b[0]), f16(b[2])), u(f16(b[3]), f16(b[5]))), u1 = Math.max(u(f16(b[0]), f16(b[2])), u(f16(b[3]), f16(b[5])));
      const sup = Math.max(u0 < 8 ? -8 : -99, u1 > 8 ? 0 : -99), y0 = f16(b[1]);
      if (y0 < sup - 1e-6 || (y0 > sup && y0 - sup < 1)) mal++;
    }
    comp('verja de escalera (sube hacia ' + f + '): nada dentro de los peldaños ni casi pegado a ellos', mal === 0, mal);
  }
  // Altura: sobre el peldaño alto, igual que la verja del rellano siguiente (puntas a 16, travesaños de 1,5 a 3 y de 9 a
  // 10,5); sobre el bajo, en rampa desde la del rellano de abajo (travesaños a -14,5 y -7 en x = 0). Sube hacia x+.
  {
    const bs = forma(VE[0], solo(0, -1, 0, ESC + 1));
    const pu = puntasDe(bs).map(({ b }) => [f16((b[0] + b[3]) / 2), f16(b[4])]).sort((p, q) => p[0] - q[0]);
    comp('verja de escalera: las dos lanzas del peldaño alto, tan altas como las de la verja del rellano (16)',
      pu.length === 3 && pu.filter(([x]) => x >= 8).every(([, y]) => Math.abs(y - 16) < 0.01) && pu[0][1] < 16, pu.map((q) => q.join('→')).join(' '));
    const llanos = bs.filter(({ b }) => f16(b[0]) === 8 && f16(b[3]) === 16 && f16(b[5] - b[2]) === 1.2).map(({ b }) => f16(b[1]) + '-' + f16(b[4])).sort();
    comp('sobre el peldaño alto, los travesaños como los de la verja del rellano', llanos.join() === '1.5-3,9-10.5', llanos.join());
    const ini = bs.filter(({ b }) => f16(b[0]) === 0 && f16(b[5] - b[2]) === 1.2).map(({ b }) => f16(b[1]));
    comp('abajo, el travesaño de arriba empieza a la altura del de la verja del rellano de abajo (-7)', ini.some((y) => Math.abs(y + 6.75) < 0.01), ini.join());
    comp('sin postes', !bs.some(({ b }) => f16(b[5] - b[2]) === 2.5));
  }
  // Dos escalones seguidos (subiendo hacia x+), cada uno con su verja: la rampa de la de arriba empieza donde acaba lo
  // llano de la de abajo (travesaño de arriba a 9: -7 en la de arriba, que va un bloque más arriba).
  {
    const dos = mundo({ '0,0,0': ESC + 1, '0,1,0': VE[0], '1,1,0': ESC + 1, '1,2,0': VE[0] });
    const fin = forma(VE[0], dos, 0, 1, 0).some(({ b }) => f16(b[3]) === 16 && f16(b[1]) === 9);
    const ini = forma(VE[0], dos, 1, 2, 0).some(({ b }) => f16(b[0]) === 0 && Math.abs(f16(b[1]) + 6.75) < 0.01);
    comp('entre dos verjas de escalera seguidas, los travesaños continúan', fin && ini);
  }
  // Barandillas: de escalera (pegada a un borde, deja el paso libre; al lado abierto; clic derecho, al otro borde) y recta.
  {
    const BA = ejec('SPEAR10.stairRailings'), b0 = BA[0], BR = ejec('SPEAR10.railings'), r0 = BR[0];
    comp('barandillas de escalera y rectas: ocho colores cada una',
      BA.length === 8 && BA.every((b) => /^Barandilla de escalera /.test(BLOCKS[b].name)) && BR.length === 8 && BR.every((b) => /^Barandilla recta /.test(BLOCKS[b].name)));
    // Sube hacia x+: el borde izquierdo es z- y el derecho z+.
    const lado = (get, b = b0) => { const c = caja(forma(b, get, 0, 1, 0)); return c[5] <= 3.01 ? 'izquierda' : c[2] >= 12.99 ? 'derecha' : '?'; };
    comp('sola: a la izquierda; con pared a la izquierda, a la derecha (al lado abierto)',
      lado(solo(0, 0, 0, ESC + 1)) === 'izquierda' && lado(mundo({ '0,0,0': ESC + 1, '0,0,-1': B.STONE })) === 'derecha');
    comp('en una escalera ancha (más escalera a la derecha), a la izquierda', lado(mundo({ '0,0,0': ESC + 1, '0,0,1': ESC + 1 })) === 'izquierda');
    comp('clic derecho la pasa al otro borde', BLOCKS[b0].interact === 'switch' && lado(solo(0, 0, 0, ESC + 1), BLOCKS[b0].switchTo) === 'derecha');
    const ch = caja(forma(b0, solo(0, 0, 0, ESC + 1), 0, 1, 0, true));
    comp('deja libres 13 de 16 de ancho para subir', ch[5] - ch[2] <= 3, (ch[5] - ch[2]) + '');
    // Pasamanos (su tapa: 2,3 de ancho): sobre la recta que une el suelo del rellano de abajo (-16 en x = 0) con el del de
    // arriba (0 en x = 16), a 14 + 1,5 como el de la recta: empalma con ella y nunca va más alto sobre su peldaño.
    const tapas = (bs) => bs.filter(({ b }) => Math.abs(f16(b[5] - b[2]) - 2.3) < 0.01);
    const pas = tapas(forma(b0, solo(0, 0, 0, ESC + 1), 0, 1, 0));
    const sueltas = forma(b0, mundo({ '0,0,0': ESC + 1, '-1,-1,0': ESC + 1, '1,1,0': ESC + 1, '-1,0,0': b0, '1,2,0': b0 }), 0, 1, 0);
    const tapasS = tapas(sueltas).filter(({ b }) => !(f16(b[1]) % 16 === 0 && f16(b[1]) !== 15.5 && f16(b[4] - b[1]) < 0.75));
    comp('el pasamanos de la de escalera, en la recta de los suelos de los rellanos y a la altura del de la recta',
      tapasS.length >= 16 && tapasS.every(({ b }) => { const x = Math.floor(f16(b[0])), y = f16(b[1]); return Math.abs(y - (-16 + x + 15.5)) < 0.01 || (y % 16 === 0 && y > -16 + x + 15.5); }), tapasS.length);
    const peld = (u) => (u < 8 ? -8 : 0);
    comp('sobre cada peldaño, el pasamanos nunca más alto que el de la recta (16,25 con la tapa)',
      tapas(sueltas).every(({ b }) => f16(b[4]) - peld(f16(b[0])) <= 16.25 + 1e-6));
    // Los barrotes de la de escalera apoyan en los peldaños (dos por peldaño), sin meterse en ellos.
    const barrotes = sueltas.filter(({ b }) => Math.abs(f16(b[3] - b[0]) - 0.8) < 0.01 && Math.abs(f16(b[5] - b[2]) - 0.8) < 0.01 && f16(b[4] - b[1]) > 2);
    comp('barrotes de la de escalera: dos por peldaño, apoyados en él',
      barrotes.length === 8 && barrotes.every(({ b }) => f16(b[1]) === peld(f16(b[0])) || f16(b[1]) === peld(f16(b[0])) + 0), barrotes.map(({ b }) => f16(b[1])).join());
    // Pilares: con 2,5 de lado (2,5 de ancho en z).
    const pilares = (bs) => [...new Set(bs.filter(({ b }) => f16(b[5] - b[2]) === 2.5 && f16(b[3] - b[0]) === 2.5).map(({ b }) => (f16(b[0]) < 8 ? 'x-' : 'x+')))].sort().join('+');
    comp('barandilla de escalera sola: pilar abajo y arriba', pilares(forma(b0, solo(0, 0, 0, ESC + 1), 0, 1, 0)) === 'x+' + '+' + 'x-' || pilares(forma(b0, solo(0, 0, 0, ESC + 1), 0, 1, 0)) === 'x-+x+');
    const dos = mundo({ '0,0,0': ESC + 1, '0,1,0': b0, '1,1,0': ESC + 1, '1,2,0': b0 });
    comp('dos barandillas de escalera seguidas: pilar solo en el arranque y en el final',
      pilares(forma(b0, dos, 0, 1, 0)) === 'x-' && pilares(forma(b0, dos, 1, 2, 0)) === 'x+');
    // Recta: en el borde hacia el que mirabas (lado 0: z-), a 14 del suelo; dos seguidas en el mismo borde, sin pilar entre ellas.
    const rr = forma(r0, solo(0, 0, 0, B.STONE), 0, 1, 0), cr = caja(rr);
    comp('barandilla recta: pegada al borde, con el pasamanos a 14 del suelo', cr[5] <= 3.01 && tapas(rr).some(({ b }) => f16(b[1]) === 15.5) && tapas(rr).every(({ b }) => f16(b[1]) >= 15.5), cr.map((v) => +v.toFixed(2)).join());
    comp('barandilla recta sola: pilar en los dos extremos', pilares(rr) === 'x+' + '+x-' || pilares(rr) === 'x-+x+');
    const rr2 = mundo({ '0,0,0': B.STONE, '1,0,0': B.STONE, '0,1,0': r0, '1,1,0': r0 });
    comp('dos barandillas rectas seguidas: sin pilar entre ellas', pilares(forma(r0, rr2, 0, 1, 0)) === 'x-' && pilares(forma(r0, rr2, 1, 1, 0)) === 'x+');
    const rr3 = mundo({ '0,0,0': B.STONE, '1,0,0': B.STONE, '0,1,0': r0, '1,1,0': r0 + 2 });
    comp('en bordes distintos, cada una con sus pilares', pilares(forma(r0, rr3, 0, 1, 0)) === 'x-+x+' || pilares(forma(r0, rr3, 0, 1, 0)) === 'x+' + '+x-');
    // Con la escalera: la recta del rellano de arriba (adelante, a la misma altura) y la del de abajo (atrás, un bloque
    // más abajo) se unen a la de escalera sin pilar entre medias; la de escalera, sin pilar en esos extremos.
    const esc = mundo({ '0,0,0': ESC + 1, '0,1,0': b0, '1,0,0': B.STONE, '1,1,0': r0, '-1,-1,0': B.STONE, '-1,0,0': r0 });
    comp('rellanos: la barandilla recta continúa la de escalera, arriba y abajo, con un solo pilar entre ellas (el de la de escalera)',
      pilares(forma(b0, esc, 0, 1, 0)) === 'x++x-' && pilares(forma(r0, esc, 1, 1, 0)) === 'x+' && pilares(forma(r0, esc, -1, 0, 0)) === 'x-',
      [pilares(forma(b0, esc, 0, 1, 0)), pilares(forma(r0, esc, 1, 1, 0)), pilares(forma(r0, esc, -1, 0, 0))].join(' / '));
    // Una recta en el rellano de arriba pero en el otro borde no quita el pilar de la de escalera.
    const otro = mundo({ '0,0,0': ESC + 1, '0,1,0': b0, '1,0,0': B.STONE, '1,1,0': r0 + 2 });
    comp('una recta en el otro borde del rellano no se une a la de escalera (que conserva su pilar)', pilares(forma(b0, otro, 0, 1, 0)).includes('x+'));
    // Esquinas: un rellano de 4 x 4 rodeado de rectas (en las esquinas, unas en un borde y otras en el otro): cuatro
    // esquinas curvas y ningún pilar; y una esquina suelta, con pilar solo en sus dos extremos.
    {
      const c = {};
      for (let x = 0; x < 4; x++) for (let z = 0; z < 4; z++) c[x + ',0,' + z] = B.STONE;
      for (let i = 1; i < 3; i++) { c[i + ',1,0'] = r0; c['3,1,' + i] = r0 + 1; c[i + ',1,3'] = r0 + 2; c['0,1,' + i] = r0 + 3; }
      c['0,1,0'] = r0; c['3,1,0'] = r0 + 1; c['3,1,3'] = r0 + 1; c['0,1,3'] = r0 + 2;
      const w = mundo(c);
      const post = (bs) => bs.some(({ b }) => f16(b[4] - b[1]) >= 15 && f16(b[3] - b[0]) === 2.5 && f16(b[5] - b[2]) === 2.5);
      const curva = (bs) => { const e = caja(bs); return e[0] <= 0.5 && e[3] >= 15.5 && e[2] <= 0.5 && e[5] >= 15.5; };
      const esq = ['0,1,0', '3,1,0', '3,1,3', '0,1,3'].map((k) => forma(c[k], w, ...k.split(',').map(Number)));
      comp('barandilla recta rodeando un rellano: las cuatro esquinas curvas, sin pilares', esq.every(curva) && Object.keys(c).filter((k) => c[k] !== B.STONE).every((k) => !post(forma(c[k], w, ...k.split(',').map(Number)))));
      // Las cajas de la curva no se montan (si no, sus caras parpadearían): ninguna se mete en otra de la misma pieza.
      const q = esq[0].map(({ b }) => b.map(f16));
      let monta = 0;
      for (let i = 0; i < q.length; i++) for (let j = i + 1; j < q.length; j++) {
        const A = q[i], Bq = q[j];
        if (A[1] === Bq[1] && A[4] === Bq[4] && A[0] < Bq[3] - 0.01 && Bq[0] < A[3] - 0.01 && A[2] < Bq[5] - 0.01 && Bq[2] < A[5] - 0.01) monta++;
      }
      comp('en la curva, las piezas de una misma altura no se montan', monta === 0, monta);
      const sola = mundo({ '0,0,0': B.STONE, '1,0,0': B.STONE, '1,0,1': B.STONE, '0,1,0': r0, '1,1,0': r0 + 1, '1,1,1': r0 + 1 });
      const e1 = forma(r0 + 1, sola, 1, 1, 0);
      comp('esquina con un tramo a cada lado: curva, sin pilares en ella; los extremos sueltos, con pilar',
        curva(e1) && !post(e1) && post(forma(r0, sola, 0, 1, 0)) && post(forma(r0 + 1, sola, 1, 1, 1)));
    }
    // Esquina hacia dentro (rellano en L), en las cuatro orientaciones: una recta en el borde f y, en diagonal (adelante
    // y hacia fuera), otra en el borde que mira a su extremo. Las une una curva (que asoma al rincón del bloque de al
    // lado) y ninguna pone pilar en ese extremo.
    {
      const rotP = (x, z, r) => { for (let i = 0; i < r; i++) [x, z] = [-z, x]; return [x, z]; };
      const post = (bs) => bs.some(({ b }) => f16(b[4] - b[1]) >= 15 && f16(b[3] - b[0]) === 2.5 && f16(b[5] - b[2]) === 2.5);
      const asoma = (bs) => bs.some(({ b }) => b[0] > 0.999 || b[3] < 0.001 || b[2] > 0.999 || b[5] < 0.001);
      let bien = 0;
      for (let r = 0; r < 4; r++) {
        const [ax, az] = rotP(0, 0, r), [bx, bz] = rotP(1, -1, r);
        const w = mundo({ [ax + ',1,' + az]: r0 + r, [bx + ',1,' + bz]: r0 + (3 + r) % 4 });
        const fa = forma(r0 + r, w, ax, 1, az), fb = forma(r0 + (3 + r) % 4, w, bx, 1, bz);
        // Cada una conserva el pilar de su otro extremo (suelto): uno por pieza.
        const n = (bs) => new Set(bs.filter(({ b }) => f16(b[3] - b[0]) === 2.5 && f16(b[5] - b[2]) === 2.5 && f16(b[4] - b[1]) >= 15).map(({ b }) => f16(b[0]) + ',' + f16(b[2]))).size;
        if (asoma(fa) && !asoma(fb) && n(fa) === 1 && n(fb) === 1) bien++;
      }
      comp('esquina hacia dentro, en las cuatro orientaciones: una curva las une, sin pilar en la esquina', bien === 4, bien);
    }
    // Esquina hacia fuera puesta a mano (clic en una recta mirando a un borde perpendicular): ocupa sus dos bordes, con
    // la curva; sola, pilar en sus dos extremos; con rectas siguiendo esos bordes, sin pilares; al romperla, una recta.
    {
      const EC = ejec('SPEAR10.railCorners'), e0 = EC[0];
      // ¿Hay una pieza pegada al borde side (a menos de 3) que lo recorra (5 o más de largo)?
      const toca = (bs, side) => bs.some(({ b }) => { const q = b.map(f16);
        return [q[5] <= 3.1 && q[3] - q[0] >= 5, q[0] >= 12.9 && q[5] - q[2] >= 5, q[2] >= 12.9 && q[3] - q[0] >= 5, q[3] <= 3.1 && q[5] - q[2] >= 5][side]; });
      let bien = 0;
      for (let r = 0; r < 4; r++) {
        const bs = forma(e0 + r, solo(0, -1, 0, B.STONE));
        // Cubre los bordes r y r + 1 y no los otros dos (lo de la curva no llega al borde de enfrente).
        if (toca(bs, r) && toca(bs, (r + 1) % 4) && !toca(bs, (r + 2) % 4) && !toca(bs, (r + 3) % 4)) bien++;
      }
      comp('esquina a mano: ocho colores, cada una en sus dos bordes, y al romperla da la recta de su color',
        EC.length === 8 && bien === 4 && EC.every((b, i) => BLOCKS[b].item === BR[i] && BLOCKS[BR[i]].railCornerBase === b), bien);
      const post = (bs) => new Set(bs.filter(({ b }) => f16(b[3] - b[0]) === 2.5 && f16(b[5] - b[2]) === 2.5 && f16(b[4] - b[1]) >= 15).map(({ b }) => f16(b[0]) + ',' + f16(b[2]))).size;
      // Esquina r = 0 (bordes z- y x+): sus tramos siguen hacia x- (borde z-) y hacia z+ (borde x+).
      const w = mundo({ '0,1,0': e0, '-1,1,0': r0, '0,1,1': r0 + 1 });
      comp('esquina a mano sola: pilar en sus dos extremos; con rectas siguiéndola, ninguno', post(forma(e0, solo(0, 0, 0, 0), 0, 1, 0)) === 2 && post(forma(e0, w, 0, 1, 0)) === 0 && post(forma(r0, w, -1, 1, 0)) === 1 && post(forma(r0 + 1, w, 0, 1, 1)) === 1);
      // El clic (game.js): con una recta en la mano, en otra igual mirando a un borde perpendicular.
      const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'game.js'), 'utf8');
      comp('game.js: clic en una recta mirando a un borde perpendicular la convierte en esquina', src.includes('SPEAR10.cornerFor(') && src.includes("ids[st][(1 << r) | (1 << ((r + 1) % 4))]") && src.indexOf('BLOCKS[def.item].railMaskIds') < src.indexOf('if (tdef.interact && !this.player.sneaking'));
      // La esquina sigue a las rectas que ya hay al lado, mire hacia donde mire quien hace clic (en las cuatro
      // orientaciones): al final de una fila (la recta de al lado, atrás), la curva va al otro extremo; con otra recta
      // hacia dentro en el borde perpendicular, también la sigue. Sin nada al lado, hacia donde se mira.
      const cornerFor = ejec('SPEAR10.cornerFor'), rotP = (x, z, r) => { for (let i = 0; i < r; i++) [x, z] = [-z, x]; return [x, z]; };
      let sigue = 0;
      for (let f = 0; f < 4; f++) {
        // Referencia (f = 0, borde z-): la fila sigue hacia x- (la de atrás), o hacia x+.
        const [ax, az] = rotP(-1, 0, f), [bx, bz] = rotP(1, 0, f), [ix, iz] = rotP(0, 1, f);
        const fila = (x, z) => mundo({ '0,1,0': r0 + f, [x + ',1,' + z]: r0 + f });
        const ok1 = [1, 3].every((k) => cornerFor(fila(ax, az), 0, 1, 0, f, (f + k) % 4) === f);           // atrás: esquina f, f + 1
        const ok2 = [1, 3].every((k) => cornerFor(fila(bx, bz), 0, 1, 0, f, (f + k) % 4) === (f + 3) % 4); // delante: f + 3, f
        // Hacia dentro, una recta en el borde f + 1: la esquina f, f + 1 (aunque se mire al f + 3).
        const ok3 = cornerFor(mundo({ '0,1,0': r0 + f, [ix + ',1,' + iz]: r0 + (f + 1) % 4 }), 0, 1, 0, f, (f + 3) % 4) === f;
        const ok4 = cornerFor(solo(0, 1, 0, r0 + f), 0, 1, 0, f, (f + 1) % 4) === f && cornerFor(solo(0, 1, 0, r0 + f), 0, 1, 0, f, (f + 3) % 4) === (f + 3) % 4;
        if (ok1 && ok2 && ok3 && ok4) sigue++;
      }
      comp('la esquina a mano sigue a las rectas de al lado (no se separa de ninguna), en las cuatro orientaciones', sigue === 4, sigue);
    }
    // Varios bordes: esquina, U, cerrada y enfrentados; con curvas o con pilar en las esquinas (clic derecho).
    {
      const IDS = BLOCKS[r0].railMaskIds, post = (bs) => new Set(bs.filter(({ b }) => f16(b[3] - b[0]) === 2.5 && f16(b[5] - b[2]) === 2.5 && f16(b[4] - b[1]) >= 15).map(({ b }) => f16(b[0]) + ',' + f16(b[2]))).size;
      const masks = [3, 6, 12, 9, 7, 14, 13, 11, 15];
      comp('varios bordes: esquina, U y cerrada en los dos diseños, y los enfrentados, en los ocho colores',
        ejec('SPEAR10.railings').every((f) => { const m = BLOCKS[f].railMaskIds; return masks.every((k) => m.curve[k] && m.post[k] && m.curve[k] !== m.post[k]) && m.curve[5] && m.curve[10]; }));
      comp('clic derecho: curvas por pilares y al revés (los enfrentados, sin esquinas, no cambian)',
        masks.every((k) => BLOCKS[IDS.curve[k]].switchTo === IDS.post[k] && BLOCKS[IDS.post[k]].switchTo === IDS.curve[k]) && !BLOCKS[IDS.curve[5]].interact);
      // Añadir un borde libre (clic con una recta en la mano): esquina -> U -> cerrada; enfrentados -> U.
      comp('añadir un borde: esquina a U, U a cerrada, enfrentados a U (con el mismo diseño)',
        IDS.curve[3 | 4] === IDS.curve[7] && IDS.post[7 | 8] === IDS.post[15] && IDS.curve[5 | 2] === IDS.curve[7] && BLOCKS[IDS.post[3]].railStyle === 'post');
      // Solas: pilares en las esquinas (diseño pilar) y en los extremos sueltos; con curvas, solo en los extremos.
      const sola = (id) => post(forma(id, solo(0, 0, 0, B.STONE), 0, 1, 0));
      comp('solas: esquina con curva 2 pilares, con pilar 3; U 2 y 4; cerrada 0 y 4; enfrentados 4',
        sola(IDS.curve[3]) === 2 && sola(IDS.post[3]) === 3 && sola(IDS.curve[7]) === 2 && sola(IDS.post[7]) === 4 && sola(IDS.curve[15]) === 0 && sola(IDS.post[15]) === 4 && sola(IDS.curve[5]) === 4,
        [sola(IDS.curve[3]), sola(IDS.post[3]), sola(IDS.curve[7]), sola(IDS.post[7]), sola(IDS.curve[15]), sola(IDS.post[15]), sola(IDS.curve[5])].join());
      // Paso de un bloque de ancho acabado en U: sin pilares entre bloques, solo los dos del principio.
      const c = {}; for (let x = 0; x < 4; x++) c[x + ',1,0'] = x < 3 ? IDS.curve[5] : IDS.curve[7];
      const w = mundo(c), n = [0, 1, 2, 3].map((x) => post(forma(c[x + ',1,0'], w, x, 1, 0)));
      comp('paso de un bloque de ancho acabado en U: pilares solo al principio', n.join() === '2,0,0,0', n.join());
      // Que nada se monte (cajas de una misma altura metidas unas en otras) en ninguna de las formas.
      let monta = 0;
      for (const k of [...masks, 5, 10]) for (const st of ['curve', 'post']) {
        const q = forma(IDS[st][k], solo(0, 0, 0, B.STONE), 0, 1, 0).map(({ b }) => b.map(f16));
        for (let i = 0; i < q.length; i++) for (let j = i + 1; j < q.length; j++) {
          const A = q[i], Bq = q[j];
          if (A[1] === Bq[1] && A[4] === Bq[4] && A[0] < Bq[3] - 0.01 && Bq[0] < A[3] - 0.01 && A[2] < Bq[5] - 0.01 && Bq[2] < A[5] - 0.01 &&
            !(A[0] >= Bq[0] - 0.01 && A[3] <= Bq[3] + 0.01 && A[2] >= Bq[2] - 0.01 && A[5] <= Bq[5] + 0.01) && !(Bq[0] >= A[0] - 0.01 && Bq[3] <= A[3] + 0.01 && Bq[2] >= A[2] - 0.01 && Bq[5] <= A[5] + 0.01)) monta++;
        }
      }
      comp('varios bordes: ninguna pieza montada a medias sobre otra de la misma altura', monta === 0, monta);
    }
    // Bordillo en dientes de sierra y S con codos: cada extremo se une a lo que tiene al lado, sin pilares por medio.
    {
      const IDS = BLOCKS[r0].railMaskIds;
      const nPost = (bs) => new Set(bs.filter(({ b }) => f16(b[3] - b[0]) === 2.5 && f16(b[5] - b[2]) === 2.5 && f16(b[4] - b[1]) >= 15).map(({ b }) => f16(b[0]) + ',' + f16(b[2]))).size;
      const asoma = (bs) => bs.some(({ b }) => b[0] > 0.999 || b[3] < 0.001 || b[2] > 0.999 || b[5] < 0.001);
      const rotP = (x, z, r) => { for (let i = 0; i < r; i++) [x, z] = [-z, x]; return [x, z]; };
      const rotM = (m, r) => { for (let i = 0; i < r; i++) m = ((m << 1) | (m >> 3)) & 15; return m; };
      // Dientes de sierra (en las cuatro orientaciones): esquinas a mano en escalera; la curva hacia dentro, entre cada dos.
      let sierra = 0;
      for (let r = 0; r < 4; r++) {
        const c = {}, pos = [0, 1, 2].map((i) => rotP(i, i, r));
        for (const [x, z] of pos) c[x + ',1,' + z] = IDS.curve[rotM(3, r)];
        const w = mundo(c), n = pos.map(([x, z]) => nPost(forma(c[x + ',1,' + z], w, x, 1, z))), k = pos.map(([x, z]) => asoma(forma(c[x + ',1,' + z], w, x, 1, z)));
        if (n.join() === '1,0,1' && k.join() === 'true,true,false') sierra++;
      }
      comp('bordillo en dientes de sierra: curvas hacia fuera y hacia dentro alternadas, pilar solo al principio y al final', sierra === 4, sierra);
      // Codo (las cuatro orientaciones y las dos manos): una recta en el borde f y, en el bloque de al lado, otra en el borde
      // que comparten: la primera dibuja la curva (asoma al bloque de al lado) y ninguna pone pilar ahí.
      let codo = 0;
      for (let f = 0; f < 4; f++) for (const side of [1, 3]) {
        const [qx, qz] = DIR_XZ[(f + side) % 4], qf = (f + side + 2) % 4;
        const w = mundo({ '0,1,0': r0 + f, [qx + ',1,' + qz]: r0 + qf });
        const a1 = forma(r0 + f, w, 0, 1, 0), b1 = forma(r0 + qf, w, qx, 1, qz);
        if (asoma(a1) && !asoma(b1) && nPost(a1) === 1 && nPost(b1) === 1) codo++;
      }
      comp('codo entre dos bloques de al lado (S): la curva los une, sin pilares en el codo', codo === 8, codo);
      // La S entera: recta, recta, esquina (bordes x- y z+), recta, recta: pilares solo en los dos extremos.
      const c = { '-1,1,0': r0, '0,1,0': r0, '1,1,0': IDS.curve[12], '2,1,0': r0 + 2, '3,1,0': r0 + 2 }, w = mundo(c);
      const tot = Object.keys(c).reduce((t, k) => t + nPost(forma(c[k], w, ...k.split(',').map(Number))), 0);
      comp('una S: pilares solo en sus dos extremos', tot === 2, tot);
      // La curva hacia dentro también junto a una esquina a mano (antes solo entre rectas).
      const w2 = mundo({ '0,1,0': IDS.curve[3], '1,1,1': r0 });
      // Con pilar: clic derecho en una recta cambia su diseño; la unión con otra (curva hacia dentro o codo) lleva pilar si
      // cualquiera de las dos está en ese diseño, en el rincón donde se cruzan las dos líneas.
      const RP = BLOCKS[r0].railPostBase;
      comp('clic derecho en una recta: diseño de pilar, y vuelta (al romperla da la recta)',
        [0, 1, 2, 3].every((f) => BLOCKS[r0 + f].switchTo === RP + f && BLOCKS[RP + f].switchTo === r0 + f && BLOCKS[RP + f].item === r0 && BLOCKS[RP + f].railFace === f));
      const pilarRincon = (bs) => bs.some(({ b }) => f16(b[4] - b[1]) >= 15 && Math.abs(f16(b[3] - b[0]) - 2.5) < 0.01 && Math.abs(f16(b[5] - b[2]) - 2.5) < 0.01 && (b[0] > 0.999 || b[3] < 0.001));
      let uni = 0;
      for (const [a, b] of [[r0, r0 + 3], [RP, r0 + 3], [r0, RP + 3], [RP, RP + 3]]) {
        // Curva hacia dentro: a en (0, 0) borde z-, b en (1, -1) borde x-.
        const w = mundo({ '0,1,0': a, '1,1,-1': b }), fa = forma(a, w, 0, 1, 0), fb = forma(b, w, 1, 1, -1);
        const conPilar = a === RP || b === RP + 3;
        if (pilarRincon(fa) === conPilar && asoma(fa) && nPost(fb) === 1) uni++;
        // Codo: a en (0, 0) borde z-, b en (1, 0) borde x-.
        const w2 = mundo({ '0,1,0': a, '1,1,0': b }), ga = forma(a, w2, 0, 1, 0);
        if (pilarRincon(ga) === conPilar && asoma(ga)) uni++;
      }
      comp('curva hacia dentro y codo: con pilar si cualquiera de las dos está en ese diseño', uni === 8, uni);
      comp('curva hacia dentro junto a una esquina a mano', asoma(forma(IDS.curve[3], w2, 0, 1, 0)) && nPost(forma(r0, w2, 1, 1, 1)) === 1);
    }
    // Sobre losas: la recta baja hasta la losa (también las de varios bordes y con pilar); solo se une con las de su misma
    // altura (donde cambia, cada una acaba en su pilar); la de escalera no baja.
    {
      const LOSA = id('Losa de piedra'), IDS = BLOCKS[r0].railMaskIds;
      const nP = (bs) => new Set(bs.filter(({ b }) => f16(b[3] - b[0]) === 2.5 && f16(b[5] - b[2]) === 2.5 && f16(b[4] - b[1]) >= 15).map(({ b }) => f16(b[0]) + ',' + f16(b[2]))).size;
      const bajo = (b0, w) => Math.min(...forma(b0, w, 0, 1, 0).map(({ b }) => f16(b[1])));
      comp('barandilla recta sobre una losa: baja hasta ella (8), también las de varios bordes',
        [r0, BLOCKS[r0].railPostBase, IDS.curve[3], IDS.post[7], IDS.curve[15], IDS.curve[5]].every((b0) => bajo(b0, mundo({ '0,0,0': LOSA, '0,1,0': b0 })) === bajo(b0, mundo({ '0,0,0': B.STONE, '0,1,0': b0 })) - 8));
      const fila = mundo({ '0,0,0': LOSA, '1,0,0': LOSA, '2,0,0': B.STONE, '0,1,0': r0, '1,1,0': r0, '2,1,0': r0 });
      comp('sobre losas se unen entre ellas; donde cambia la altura, cada una con su pilar',
        nP(forma(r0, fila, 0, 1, 0)) === 1 && nP(forma(r0, fila, 1, 1, 0)) === 1 && nP(forma(r0, fila, 2, 1, 0)) === 2,
        [0, 1, 2].map((x) => nP(forma(r0, fila, x, 1, 0))).join());
      const esc = ejec('SPEAR10.stairRailings')[0];
      comp('la barandilla de escalera no baja', !ejec('SETTLE').has(esc) && ejec('SETTLE').has(r0) && ejec('SETTLE').has(IDS.curve[15]));
    }
    // Escaleras con giro (en L y en U): la barandilla recta del rellano, en esquina, enlaza los dos tramos sin pilares;
    // en cada unión, un solo pilar (el de la de escalera).
    {
      const IDS = BLOCKS[r0].railMaskIds, E0 = ejec('SPEAR10.stairRailings')[0];
      // (Un pilar que pasa del borde del bloque va en trozos, cada uno con su textura: se suman los de la misma planta.)
      const pilares = (bs) => { const alto = new Map(); for (const { b } of bs) if (Math.abs(f16(b[3] - b[0]) - 2.5) < 0.01 && Math.abs(f16(b[5] - b[2]) - 2.5) < 0.01) { const k = f16(b[0]) + ',' + f16(b[2]); alto.set(k, (alto.get(k) || 0) + f16(b[4] - b[1])); } return [...alto.values()].filter((h) => h >= 8).length; };
      const escalera = (u) => {
        const c = {};
        for (let i = 0; i < 3; i++) { c[i + ',' + i + ',0'] = ESC + 1; for (let y = 0; y < i; y++) c[i + ',' + y + ',0'] = B.STONE; c[i + ',' + (i + 1) + ',0'] = E0 + 1; }
        for (let y = 0; y < 3; y++) { c['3,' + y + ',0'] = B.STONE; if (u) c['3,' + y + ',1'] = B.STONE; }
        if (u) { c['3,3,0'] = IDS.curve[3]; c['3,3,1'] = IDS.curve[6]; } else c['3,3,0'] = IDS.curve[3];
        for (let i = 0; i < 3; i++) {
          const [x, z, e] = u ? [2 - i, 1, 3] : [3, i + 1, 2], y = 3 + i;
          c[x + ',' + y + ',' + z] = ESC + e; for (let k = 0; k < y; k++) c[x + ',' + k + ',' + z] = B.STONE; c[x + ',' + (y + 1) + ',' + z] = E0 + e;
        }
        return c;
      };
      for (const [nom, u, rellano, tramos] of [['en L', false, ['3,3,0'], ['2,3,0', '3,4,1']], ['en U', true, ['3,3,0', '3,3,1'], ['2,3,0', '2,4,1']]]) {
        const c = escalera(u), w = mundo(c), f = (k) => forma(c[k], w, ...k.split(',').map(Number));
        comp('escalera ' + nom + ': el rellano, sin pilares; en cada unión con un tramo, un pilar (el de la de escalera)',
          rellano.every((k) => pilares(f(k)) === 0) && tramos.every((k) => pilares(f(k)) === 1), rellano.map((k) => pilares(f(k))).join() + ' / ' + tramos.map((k) => pilares(f(k))).join());
      }
    }
    comp('barandillas en Formas > Vallas y barandillas', [r0, b0].every((b) => enGrupo('Formas', 'Vallas y barandillas', b)));
  }
  // Uniones: la verja del rellano de arriba (al lado, a la misma altura) y la del de abajo (junto al peldaño).
  const w = mundo({ '0,0,0': ESC + 1, '0,1,0': VE[0], '1,1,0': V, '-1,0,0': V });
  comp('la verja del rellano de arriba se une a la de escalera', caja(forma(V, w, 1, 1, 0))[0] === 0);
  comp('la del rellano de abajo se une al peldaño que tiene la verja de escalera encima', caja(forma(V, w, -1, 0, 0))[3] === 16);
  comp('la verja de escalera no baja sobre las losas (ya va en su sitio, sobre la escalera)', !ejec('SETTLE').has(VE[0]));
}

// ---------- 9d. Mobiliario de parque ----------
{
  const P11 = ejec('PARK11');
  // Bancos que se unen: seguidos, mirando al mismo lado y a la misma altura, uno largo (sin lateral entre ellos; las
  // tablas llegan al borde); girado o a otra altura, no; el individual, nunca.
  {
    const P = ejec('PARK11'), b0 = P.benches[0], s0 = P.singleBenches[0], LOSA = id('Losa de piedra');
    const ancho = (bs) => { let x0 = 99, x1 = -99; for (const bx of bs) if (bx.t !== undefined) { x0 = Math.min(x0, f16(bx.b[0])); x1 = Math.max(x1, f16(bx.b[3])); } return x0 + '-' + x1; };
    // Estado 2: la referencia sin girar (fila a lo largo de x).
    const fila = (a, b, extra = {}) => mundo(Object.assign({ '0,1,0': a, '1,1,0': b }, extra));
    comp('bancos de parque seguidos: se unen (las tablas llegan al borde, sin lateral entre ellos)',
      ancho(forma(b0 + 2, fila(b0 + 2, b0 + 2), 0, 1, 0)) === '2.5-16' && ancho(forma(b0 + 2, fila(b0 + 2, b0 + 2), 1, 1, 0)) === '0-13.5');
    comp('bancos: girado uno, o el individual, o a otra altura (sobre una losa), no se unen',
      ancho(forma(b0 + 2, fila(b0 + 2, b0 + 3), 0, 1, 0)) === '2.5-13.5' && ancho(forma(b0 + 2, fila(b0 + 2, s0 + 2), 0, 1, 0)) === '2.5-13.5' &&
      ancho(forma(s0 + 2, fila(s0 + 2, s0 + 2), 0, 1, 0)) === '2.5-13.5' && ancho(forma(b0 + 2, fila(b0 + 2, b0 + 2, { '1,0,0': LOSA }), 0, 1, 0)) === '2.5-13.5');
    // En L: un banco con otro justo delante puesto en perpendicular hace de esquina (respaldo por dos lados, unido con los
    // dos); en las cuatro orientaciones y en las dos manos. Sin brazos en la unión; el individual, nunca.
    {
      const rotP = (x, z, r) => { for (let i = 0; i < r; i++) [x, z] = [-z, x]; return [x, z]; };
      const madera = (bs) => bs.filter((bx) => bx.t !== undefined);
      // Respaldo (tablas altas: de 8 a 14) en el lado sd del bloque: a 3,5 de ese borde, como en el banco de siempre.
      const respaldo = (bs, sd) => madera(bs).some(({ b }) => f16(b[1]) >= 8 && [f16(b[2]) >= 3.4 && f16(b[5]) <= 4.6, f16(b[0]) >= 11.4 && f16(b[3]) <= 12.6, f16(b[2]) >= 11.4 && f16(b[5]) <= 12.6, f16(b[0]) >= 3.4 && f16(b[3]) <= 4.6][sd] && (sd % 2 ? f16(b[5] - b[2]) >= 8 : f16(b[3] - b[0]) >= 8));
      let bien = 0;
      for (let d = 0; d < 4; d++) for (const e of [(d + 1) % 4, (d + 3) % 4]) {
        // La esquina en (0, 0) con el respaldo en d; delante (lado d + 2), uno con el respaldo en e.
        const [fx, fz] = DIR_XZ[(d + 2) % 4], w = mundo({ '0,1,0': b0 + d, [fx + ',1,' + fz]: b0 + e });
        const esq = forma(b0 + d, w, 0, 1, 0), del = forma(b0 + e, w, fx, 1, fz);
        // El de delante se une hacia la esquina: sus tablas llegan a su borde de ese lado.
        const haciaEsq = madera(del).some(({ b }) => [f16(b[2]) <= 0.01, f16(b[3]) >= 15.99, f16(b[5]) >= 15.99, f16(b[0]) <= 0.01][d]);
        if (respaldo(esq, d) && respaldo(esq, e) && haciaEsq) bien++;
      }
      comp('banco en esquina (L): respaldo por los dos lados y unido con el de delante, en todas las orientaciones', bien === 8, bien);
      const wi = mundo({ '0,1,0': s0, '0,1,1': s0 + 1 }), wj = mundo({ '0,1,0': b0, '0,1,1': s0 + 1 });
      comp('el banco individual no hace esquina (ni se une a una)', !respaldo(forma(s0, wi, 0, 1, 0), 1) && !respaldo(forma(b0, wj, 0, 1, 0), 1) && !respaldo(forma(b0, wj, 0, 1, 0), 3));
    }
    comp('banco individual: seis colores, en el menú junto al banco de parque',
      P.singleBenches.length === 6 && P.singleBenches.every((b) => /^Banco individual de parque /.test(BLOCKS[b].name) && enGrupo('Ciudad', 'Mobiliario de parque', b)));
  }
  comp('mobiliario de parque: banco, papelera, fuente y jardinera en seis colores, en Ciudad > Mobiliario de parque',
    ['benches', 'bins', 'fountains', 'planters'].every((k) => P11[k].length === 6 && P11[k].every((b) => enGrupo('Ciudad', 'Mobiliario de parque', b))));
  // El respaldo (las tablas altas), al otro lado de quien pone el banco: mirando hacia el lado d, el respaldo queda en d.
  const BANCO = P11.benches[0];
  let bien = 0;
  for (let d = 0; d < 4; d++) {
    const st = BLOCKS[BANCO].place({ n: [0, 1, 0], look: { x: DIR_XZ[d][0], z: DIR_XZ[d][1] } });
    const altas = BLOCKS[st].boxes.filter(({ b }) => f16(b[1]) >= 13);
    const cx = altas.reduce((a, { b }) => a + (b[0] + b[3]) / 2, 0) / altas.length - 0.5, cz = altas.reduce((a, { b }) => a + (b[2] + b[5]) / 2, 0) / altas.length - 0.5;
    if (Math.sign(Math.round(cx * 4)) === DIR_XZ[d][0] && Math.sign(Math.round(cz * 4)) === DIR_XZ[d][1]) bien++;
  }
  comp('banco de parque: el respaldo queda al otro lado de quien lo pone, en las cuatro orientaciones', bien === 4, bien);
  comp('el mobiliario se apoya: sobre una losa baja hasta tocarla', [BANCO, P11.bins[0], P11.fountains[0], P11.planters[0]].every((b) => ejec('SETTLE').has(b)));
}

// ---------- 9e. Fuentes: chorrito, y encender y apagar con clic derecho ----------
{
  const F11 = ejec('FOUNTAINS11');
  comp('fuentes que se encienden y apagan: los dos surtidores, las seis fuentes de parque y las adosadas (6 x 4 orientaciones, bajas y altas)', F11.length === 8 + 48);
  comp('clic derecho: la encendida pasa a la apagada y al revés; la apagada no echa agua y al romperla da la encendida',
    F11.every(([on, off]) => BLOCKS[on].interact === 'switch' && BLOCKS[on].switchTo === off && BLOCKS[off].switchTo === on && BLOCKS[on].emitter === 'fountain' && !BLOCKS[off].emitter && (BLOCKS[off].item === on || BLOCKS[off].item === BLOCKS[on].item)));
  const fp = ejec('PARK11').fountains[0];
  // El chorro va dibujado (continuo; con gotas sueltas iba a saltos y parecían burbujas): sale del caño (13,5), cae dentro
  // de la pila (a 11,25, entre 4,5 y 11,5), y la apagada no lo tiene.
  const jb = BLOCKS[fp].boxes.filter((x) => x.jet).map((x) => x.b), f16b = (v) => Math.round(v * 16 * 100) / 100;
  const off = F11.find(([on]) => on === fp)[1];
  comp('la fuente de parque echa un chorro continuo desde el caño, que cae en su pila',
    BLOCKS[fp].jetDrops === 0 && jb.length >= 5 && jb.some((b) => f16b(b[1]) === 13.5) &&
    jb.every((b) => f16b(b[1]) >= 11.25 && f16b(b[0]) >= 4.5 && f16b(b[3]) <= 11.5 && f16b(b[2]) >= 4.5 && f16b(b[5]) <= 11.5) &&
    !BLOCKS[off].boxes.some((b) => b.jet), jb.length);
  // Fuentes adosadas: la placa contra la pared en la que se hace clic (en el suelo, hacia donde se mira); salpica donde
  // cae su chorro (dentro de su pila, en cada orientación); su chorro, animado; sin cajas que salgan del bloque.
  {
    const WF = ejec('PARK11.wallFountains'), w0 = WF[0], d0 = BLOCKS[w0];
    comp('fuentes adosadas: seis acabados, en Ciudad > Mobiliario de parque', WF.length === 6 && WF.every((b) => /^Fuente adosada /.test(BLOCKS[b].name) && enGrupo('Ciudad', 'Mobiliario de parque', b)));
    comp('fuente adosada: clic en una pared (cara que mira a z+: la pared en z-), la placa contra ella; en el suelo, hacia donde se mira',
      d0.place({ n: [0, 0, 1], look: { x: 0, z: -1 } }) === w0 && d0.place({ n: [1, 0, 0], look: { x: 0, z: 1 } }) === w0 + 3 && d0.place({ n: [0, 1, 0], look: { x: 1, z: 0 } }) === w0 + 1);
    let ok = 0;
    for (let st = 0; st < 4; st++) {
      const d = BLOCKS[w0 + st], alto = Math.max(...d.boxes.map((x) => x.b[4])), placa = caja(d.boxes.filter((x) => x.b[4] > alto - 1e-6)), [sx, sz] = d.splash[0];
      const pila = caja(d.boxes.filter((x) => x.t === ejec('PARK11.tex.water')));
      const pegada = [placa[2] < 0.01, placa[3] > 15.99, placa[5] > 15.99, placa[0] < 0.01][st];
      const cae = sx * 16 > pila[0] && sx * 16 < pila[3] && sz * 16 > pila[2] && sz * 16 < pila[5];
      const dentro = d.boxes.every((x) => x.b.every((v) => v > -1e-6 && v < 1 + 1e-6));
      if (pegada && cae && dentro && d.boxes.some((x) => x.jet && x.anim)) ok++;
    }
    comp('fuente adosada, en las cuatro orientaciones: pegada a su lado, cae en su pila, con chorro animado', ok === 4, ok);
    const alto = Math.max(...d0.boxes.map((x) => f16(x.b[4]))), borde = Math.max(...d0.boxes.filter((x) => x.t === ejec('PARK11.tex.water')).map((x) => f16(x.b[4])));
    // Alta o baja según dónde se haga clic en la pared (mitad de arriba: alta); en el suelo, baja. La alta, más alta, con
    // su chorro que cae en su pila; las dos, al romperlas, dan la del inventario.
    const WH = ejec('PARK11.wallFountainsHigh'), h0 = WH[0];
    comp('fuente adosada: clic en la mitad de arriba de la pared, la alta; en la de abajo o en el suelo, la baja',
      d0.place({ n: [0, 0, 1], look: { x: 0, z: -1 }, upper: true }) === h0 && d0.place({ n: [0, 0, 1], look: { x: 0, z: -1 }, upper: false }) === w0 &&
      d0.place({ n: [-1, 0, 0], look: { x: 1, z: 0 }, upper: true }) === h0 + 1 && d0.place({ n: [0, 1, 0], look: { x: 0, z: 1 }, upper: true }) === w0 + 2);
    const altoH = Math.max(...BLOCKS[h0].boxes.map((x) => f16(x.b[4]))), aguaH = Math.max(...BLOCKS[h0].boxes.filter((x) => x.t === ejec('PARK11.tex.water')).map((x) => f16(x.b[4])));
    comp('fuente adosada alta: placa hasta 15,5, agua a 6,5; las dos dan la del inventario al romperlas',
      WH.length === 6 && altoH === 15.5 && aguaH === 6.5 && Math.abs(BLOCKS[h0].splashY * 16 - 6.5) < 1e-9 && WH.every((b, i) => [0, 1, 2, 3].every((k) => BLOCKS[b + k].item === WF[i])) && !WH.some((b) => enGrupo('Ciudad', 'Mobiliario de parque', b)), altoH + ' / ' + aguaH);
    // Colgada: con aire debajo, sin pie y medio bloque más abajo (también apagada); sobre el suelo, la de siempre. Lo que
    // baja del bloque, con su textura corrida a su sitio (nada que cruce el borde del bloque sin partirse, salvo el chorro).
    {
      const off = ejec('FOUNTAINS11').find(([on]) => on === w0)[1];
      const colg = (id) => forma(id, solo(0, 0, 0, 0), 0, 1, 0), suelo = (id) => forma(id, solo(0, 0, 0, B.STONE), 0, 1, 0);
      const bajo = (bs) => Math.min(...bs.map(({ b }) => f16(b[1]))), pie = (bs) => bs.some((x) => x.pedestal);
      const partido = (bs) => bs.every((x) => x.jet || !(x.b[1] < -1e-6 && x.b[4] > 1e-6)) && bs.filter((x) => !x.jet && x.b[4] <= 1e-6).every((x) => Math.abs(x.o[1] + 1) < 1e-9);
      comp('fuente adosada colgada (aire debajo): sin pie, un cuarto de bloque más abajo; sobre el suelo, con pie; apagada, igual',
        !pie(colg(w0)) && bajo(colg(w0)) === -4 && pie(suelo(w0)) && bajo(suelo(w0)) === 0 && !pie(colg(off)) && bajo(colg(off)) === -4 && partido(colg(w0)) && partido(colg(h0)),
        bajo(colg(w0)) + ' / ' + bajo(suelo(w0)));
    }
    comp('fuente adosada baja: la placa hasta 13 y el agua de la pila a 5,5 (a la rodilla)', alto === 13 && borde === 5.5 && Math.abs(d0.splashY * 16 - 5.5) < 1e-9, alto + ' / ' + borde);
  }
  // Surtidor regulable: el chorro hacia quien lo pone; clic derecho: apagado, bajo, medio, alto; cae más lejos cuanto
  // más fuerte; si cae en agua, a su superficie; salpica donde cae; apagado, sin chorro ni agua.
  {
    const J = ejec('JET11'), AGUA = id('Agua');
    const d0 = BLOCKS[J.item];
    comp('surtidor regulable: el chorro hacia quien lo pone (mirando a z-, hacia z+), a potencia media',
      d0.place({ look: { x: 0, z: -1 } }) === J.base + 2 * 4 + 2 && d0.place({ look: { x: 1, z: 0 } }) === J.base + 3 * 4 + 2);
    comp('clic derecho: apagado, bajo, medio, alto y otra vez apagado (sin cambiar de dirección)',
      [0, 1, 2, 3].every((d) => [0, 1, 2, 3].every((p) => BLOCKS[J.base + d * 4 + p].switchTo === J.base + d * 4 + (p + 1) % 4)));
    // Hacia x+ (dirección 1): dónde acaba el chorro y a qué altura.
    const fin = (p, w) => { const bs = forma(J.base + 4 + p, w, 0, 0, 0).filter((x) => x.jet); return bs.length ? [Math.max(...bs.map(({ b }) => f16(b[3]))), Math.min(...bs.filter(({ b }) => f16(b[3]) > Math.max(...bs.map(({ b: c }) => f16(c[3]))) - 1.5).map(({ b }) => f16(b[1])))] : null; };
    // En llano (suelo de piedra a la altura de la boquilla): cae a 1,5, 2,5 y 3,5 bloques (algo más: sale de 3 por encima).
    const suelo = {}; for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) suelo[x + ',-1,' + z] = B.STONE;
    const seco = mundo(suelo), largos = [1, 2, 3].map((p) => fin(p, seco)[0]);
    comp('cuanto más fuerte, más lejos cae (bajo, medio y alto)', largos[0] < largos[1] && largos[1] < largos[2] && Math.abs(largos[2] - (8 + 3.5 * 16)) < 3, largos.join(' / '));
    const mojado = mundo(Object.assign({ '1,0,0': AGUA, '3,0,0': AGUA, '2,0,0': AGUA, '4,0,0': AGUA }, suelo));
    comp('si cae en agua, a su superficie; si no, al suelo', Math.abs(fin(2, mojado)[1] - (0.9 * 16 - 0.6)) < 0.3 && fin(2, seco)[1] < 1, fin(2, mojado)[1] + ' / ' + fin(2, seco)[1]);
    const sp = BLOCKS[J.base + 4 + 2].splashFn(mojado, 0, 0, 0);
    comp('salpica donde cae (en la superficie del agua; antes que en llano: el agua está más alta que la boquilla)', sp[0][0] > 0.5 + 1.5 && sp[0][0] < 0.5 + 2.5 && Math.abs(sp[0][1] - 0.9) < 0.01, JSON.stringify(sp[0]));
    comp('apagado: sin chorro, sin agua ni ruido', !forma(J.base + 4, seco, 0, 0, 0).some((x) => x.jet) && !BLOCKS[J.base + 4].emitter && BLOCKS[J.base + 5].emitter === 'fountain');
    // Subido en tubos: el chorro cae a la superficie del agua aunque esté más abajo que la boquilla (y salpica ahí).
    const alto = mundo({ '0,-1,0': J.pipe, '2,-1,0': AGUA, '3,-1,0': AGUA, '2,-2,0': B.STONE, '3,-2,0': B.STONE });
    comp('subido en un tubo por encima del agua: el chorro baja hasta la superficie, un bloque más abajo',
      Math.abs(fin(2, alto)[1] - (-16 + 0.9 * 16 - 0.6)) < 0.3 && Math.abs(BLOCKS[J.base + 4 + 2].splashFn(alto, 0, 0, 0)[0][1] - (-1 + 0.9)) < 0.01, fin(2, alto)[1]);
    // Muy subido (seis bloques por encima del agua): el chorro sigue cayendo hasta ella, y más lejos que a ras.
    {
      const c = {}; for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) { c[x + ',-7,' + z] = AGUA; c[x + ',-8,' + z] = B.STONE; }
      for (let y = -7; y < 0; y++) c['0,' + y + ',0'] = J.pipe;
      const w = mundo(c), sp = BLOCKS[J.base + 4 + 2].splashFn(w, 0, 0, 0)[0], spV = BLOCKS[J.vertical.base + 3].splashFn(w, 0, 0, 0);
      comp('subido seis bloques: el chorro (y la corona del vertical) cae al agua, y más lejos que a ras',
        Math.abs(sp[1] - (-7 + 0.9)) < 0.01 && sp[0] - 0.5 > 2.5 && spV.every((q) => Math.abs(q[1] - (-7 + 0.9)) < 0.01), JSON.stringify(sp));
    }
    comp('tubo de surtidor: se apila (anillo arriba, sin montarse en el tubo) y se puede meter en el agua',
      BLOCKS[J.pipe].boxes.every(({ b }) => b[1] >= 0 && b[4] <= 1) && Math.max(...BLOCKS[J.pipe].boxes.map(({ b }) => b[4])) === 1 && !BLOCKS[J.pipe].opaque && !BLOCKS[J.pipe].liquid);
    // Cerrado: igual de alto, cae a la mitad. Vertical: recto, a 1, 2 o 3 bloques, con la corona alrededor.
    const C = J.closed, cima = (id, w) => Math.max(...forma(id, w, 0, 0, 0).filter((x) => x.jet).map(({ b }) => f16(b[4])));
    const lejos = (id, w) => Math.max(...forma(id, w, 0, 0, 0).filter((x) => x.jet).map(({ b }) => f16(b[3])));
    comp('surtidor regulable cerrado: igual de alto que el regulable, cae a la mitad de distancia',
      [1, 2, 3].every((p) => Math.abs(cima(C.base + 4 + p, seco) - cima(J.base + 4 + p, seco)) < 1.5 && Math.abs((lejos(C.base + 4 + p, seco) - 8) * 2 - (lejos(J.base + 4 + p, seco) - 8)) < 1), [1, 2, 3].map((p) => lejos(C.base + 4 + p, seco)).join());
    const V = J.vertical;
    comp('surtidor vertical: chorro recto de 1, 2 y 3 bloques, con la corona que sale subiendo por encima; clic derecho: apagado, bajo, medio, alto',
      [1, 2, 3].every((p) => cima(V.base + p, seco) > 3 + 16 * p + 1 && cima(V.base + p, seco) <= 3 + 16 * p + 5) && [0, 1, 2, 3].every((p) => BLOCKS[V.base + p].switchTo === V.base + (p + 1) % 4) && !forma(V.base, seco, 0, 0, 0).some((x) => x.jet),
      [1, 2, 3].map((p) => cima(V.base + p, seco)).join());
    comp('surtidor vertical: la corona cae al agua de alrededor, en los cuatro lados',
      BLOCKS[V.base + 2].splashFn(mundo({ '1,0,0': AGUA, '-1,0,0': AGUA, '0,0,1': AGUA, '0,0,-1': AGUA }), 0, 0, 0).every((q) => Math.abs(q[1] - 0.9) < 0.01));
    comp('surtidor regulable: en Naturaleza > Agua y líquidos, junto a los otros surtidores', enGrupo('Naturaleza', 'Agua y líquidos', J.item) && [J.base, J.base + 15].every((b) => BLOCKS[b].item === J.item) &&
      [J.closed.item, J.vertical.item, J.pipe].every((b) => enGrupo('Naturaleza', 'Agua y líquidos', b)));
  }
  // Animado: las piezas del chorro (solo ellas) llevan textura animada, estirada sin salirse de su casilla; y salpica donde
  // caen los chorritos (dentro de la pila), con gotitas pequeñas y seguidas.
  {
    const jb = BLOCKS[fp].boxes.filter((x) => x.jet), all = BLOCKS[fp].boxes;
    const dentro = jb.every((x) => [0, 1, 2].every((k) => (x.b[k] - x.o[k]) * x.s[k] > -1e-9 && (x.b[k + 3] - x.o[k]) * x.s[k] < 1 + 1e-9));
    comp('chorro animado: solo sus piezas, con la textura estirada dentro de su casilla', jb.every((x) => x.anim) && all.filter((x) => x.anim).length === jb.length && dentro && !BLOCKS[fp].animated);
    comp('salpica donde caen los chorritos, dentro de la pila', BLOCKS[fp].splash.length === 4 && BLOCKS[fp].splash.every(([x, z]) => x > 4.5 / 16 && x < 11.5 / 16 && z > 4.5 / 16 && z < 11.5 / 16));
    const mesher = fs.readFileSync(path.join(__dirname, '..', 'js', 'mesher.js'), 'utf8'), game = fs.readFileSync(path.join(__dirname, '..', 'js', 'game.js'), 'utf8');
    comp('mesher: animación por pieza (box.anim); game.js: las salpicaduras', mesher.includes('mb.anim = def.animated ? true : box.anim || false;') && mesher.includes("this.anim === 'fast' ? 2.25") && BLOCKS[fp].boxes.filter((x) => x.jet).every((x) => x.anim === 'fast') && game.includes('e.splash = d.splashFn(') && game.includes('const pts = d.splashFn ? e.splash'));
  }
}

// ---------- 9f. Brasero de pie y pira de leña ----------
{
  const F = ejec('FIRE11');
  const ok = (lit) => BLOCKS[lit].light === 15 && BLOCKS[lit].innerCross && BLOCKS[lit].emitter && BLOCKS[lit].switchTo === lit + 1 &&
    !BLOCKS[lit + 1].light && !BLOCKS[lit + 1].innerCross && !BLOCKS[lit + 1].emitter && BLOCKS[lit + 1].switchTo === lit && BLOCKS[lit + 1].item === lit;
  comp('brasero: ocho colores; encendido, luz 15, llamas y humo; clic derecho lo apaga (sin luz ni llamas) y lo enciende', F.braziers.length === 8 && F.braziers.every(ok));
  comp('pira de leña: luz 15 (anaranjada), llamas grandes (casi bloque y medio por encima); clic derecho la apaga y la enciende',
    ok(F.pyre) && BLOCKS[F.pyre].lightColor === ejec('LIGHT_TINT.lava') && BLOCKS[F.pyre].innerCross.y0 + BLOCKS[F.pyre].innerCross.h > 1.6);
  comp('las llamas del brasero salen de sus brasas (el brillo, encima de ellas)', BLOCKS[F.braziers[0]].innerCross.y0 * 16 >= 11 && BLOCKS[F.braziers[0]].boxes[BLOCKS[F.braziers[0]].flameBoxes[0]].b[4] * 16 === 11.5);
  comp('braseros y pira, en Luces > Antorchas, velas y fuego, junto a la hoguera', [...F.braziers, F.pyre].every((b) => enGrupo('Luces', 'Antorchas, velas y fuego', b)));
  const game = fs.readFileSync(path.join(__dirname, '..', 'js', 'game.js'), 'utf8'), audio = fs.readFileSync(path.join(__dirname, '..', 'js', 'audio.js'), 'utf8');
  comp('game.js: humo, llamas y chispas del brasero y de la pira, y suenan como la hoguera', game.includes("case 'brazier': {") && game.includes("case 'pyre': {") && game.includes("type === 'brazier'") && game.includes("if (type === 'pyre')") && game.includes('this.fireMuffle(x, y, z)'));
  const part = fs.readFileSync(path.join(__dirname, '..', 'js', 'particles.js'), 'utf8');
  comp('el humo, translúcido (por tramado) y se desvanece; lo demás, opaco', /const SMOKE_ALPHA = 0\.\d+;/.test(part) && part.includes('> vAlpha) discard;') && part.includes('this.kind[i] === 1 ? SMOKE_ALPHA : 1'));
  { const m = audio.match(/const FIRE_RUMBLE = ([\d.]+);/), v = m ? +m[1] : NaN;
    comp('el rumor de fondo del fuego, al mínimo que aún se nota (sonaba a viento); los chasquidos, igual', v > 0 && v <= 0.006 && audio.includes('crackle(Math.min(1, level)'), v); }
}

// ---------- 9a. Colgar de una cadena ----------
// Las cosas que cuelgan miraban si encima había una cadena (chainLike), pero ninguna cadena lo tenía; y el botafumeiro y
// los faroles solo aceptaban un bloque sólido.
{
  const CH = id('Cadena'), CG = id('Cadena dorada'), deBajo = (sup) => solo(0, 1, 0, sup);
  for (const [n, b] of [['incensario colgante', id('Incensario colgante')], ['botafumeiro', ejec('CENSER9.main')], ['farol colgado', B.LANTERN + 1],
    ['farol de fundición colgado', ejec('IRONWORK10.hanging')[2]], ['jamón colgado', id('Jamón colgado')]]) {
    comp(n + ': se cuelga de piedra, de una cadena y de una cadena dorada; del aire, no',
      BLOCKS[b].canStay(deBajo(B.STONE), 0, 0, 0, b) && BLOCKS[b].canStay(deBajo(CH), 0, 0, 0, b) && BLOCKS[b].canStay(deBajo(CG), 0, 0, 0, b) && !BLOCKS[b].canStay(() => 0, 0, 0, 0, b));
  }
  comp('las cadenas cuelgan: no bajan sobre una losa', !ejec('SETTLE').has(CH) && !ejec('SETTLE').has(CG));
}

// ---------- 9b. Lo que se apoya en el suelo, sobre una losa ----------
// Una valla, un farol, un cofre... sobre una losa de abajo flotaban medio bloque: ahora bajan hasta tocarla.
{
  const SETTLE = ejec('SETTLE'), suelo = (bs) => Math.min(...bs.map(({ b }) => f16(b[1])));
  const SLAB = BLOCKS.findIndex((d) => d && d.name === 'Losa de piedra' && d.slab && !d.slab.top), SLABT = BLOCKS.findIndex((d) => d && d.name === 'Losa de piedra' && d.slab && d.slab.top);
  for (const [n, b] of [['valla', B.FENCE0], ['farol', B.LANTERN], ['cofre', id('Cofre')], ['antorcha de suelo', B.TORCH], ['verja', V], ['balaustrada', id('Balaustrada de mármol')]]) {
    comp(n + ': sobre una losa de abajo baja hasta tocarla; sobre una de arriba o sobre piedra, como siempre',
      suelo(forma(b, mundo({ '0,0,0': SLAB }), 0, 1, 0)) === -8 && suelo(forma(b, mundo({ '0,0,0': SLABT }), 0, 1, 0)) === 0 && suelo(forma(b, mundo({ '0,0,0': B.STONE }), 0, 1, 0)) === 0);
  }
  const dos = mundo({ '0,0,0': SLAB, '0,1,0': B.FENCE0, '0,2,0': B.FENCE0 });
  comp('dos vallas apiladas sobre una losa: bajan las dos', suelo(forma(B.FENCE0, dos, 0, 1, 0)) === -8 && suelo(forma(B.FENCE0, dos, 0, 2, 0)) === -8);
  comp('y al chocar también están más abajo', suelo(forma(B.FENCE0, mundo({ '0,0,0': SLAB }), 0, 1, 0, true)) === -8);
  comp('las piezas de construcción no bajan (escaleras, losas, columnas, puertas de casa)',
    [id('Escaleras de piedra'), SLAB, FUSTE, id('Puerta de madera')].every((b) => !SETTLE.has(b)));
  comp('lo que cuelga no sostiene nada (un farol colgado no hace bajar lo de encima)', suelo(forma(B.FENCE0, mundo({ '0,0,0': ejec('IRONWORK10.hanging')[0] }), 0, 1, 0)) === 0);
}

// ---------- 10. Partículas: ninguna se mete en un bloque por el redondeo ----------
// La posición se guarda en un Float32Array: 47,9999999 (fuera del tronco de x = 48) quedaba en 48,0 (dentro).
{
  const Attr = function (a, n) { this.array = a; this.itemSize = n; this.setUsage = () => {}; };
  ctx.THREE = Object.assign(ctx.THREE, {
    BufferGeometry: function () { this.setAttribute = () => {}; this.setDrawRange = () => {}; },
    BufferAttribute: Attr, PointsMaterial: function (o) { Object.assign(this, o); }, ShaderMaterial: function (o) { Object.assign(this, o); },
    CanvasTexture: function () {}, Points: function (g, m) { this.geometry = g; this.material = m; }, DynamicDrawUsage: 35048, AdditiveBlending: 2, NormalBlending: 1,
  });
  ctx.Textures = ctx.Textures || { UVS: new Proxy({}, { get: () => [0, 0, 1, 1] }) };
  vm.runInContext(fs.readFileSync(path.join(JS, 'particles.js'), 'utf8'), ctx, { filename: 'particles.js' });
  const P = ejec('Particles'), parts = new P({ add() {} }, null, 10), TRONCO = B.LOG;
  const w = { get: (x, y, z) => (x === 48 && y === 13 && z === 32 ? TRONCO : 0) };
  // Una salida y una velocidad con las que el paso siguiente cae justo en el caso del redondeo.
  let start = null, vx = 0;
  for (let v = 0.9; v < 1.1 && start === null; v += 0.0013) {
    const x0 = Math.fround(48 - v * 0.05);
    for (const xx of [x0, Math.fround(x0 - 3e-6), Math.fround(x0 + 3e-6)]) { const n = xx + Math.fround(v) * 0.05; if (start === null && n < 48 && Math.fround(n) === 48) { start = xx; vx = Math.fround(v); } }
  }
  parts.spawn({ x: start, y: 13.5, z: 32.5, vx, life: 5, size: 0.1, uv: [0, 0, 1, 1], r: 1, g: 1, b: 1, kind: 0 });
  parts.update(0.05, w);
  comp('una partícula pegada a la cara de un tronco no se mete dentro', start !== null && Math.floor(parts.p[0]) === 47, parts.p[0]);
}

// ---------- Puertas: la empuñadura por las dos caras; puertas anchas ----------
{
  // Cada puerta (no las de verja), cerrada y abierta: dónde cae la empuñadura (u = 12,5 de 16 en la textura) en las dos caras
  // grandes de la hoja (mesher.js, boxFace, con su volteo fu). Las dos, en el mismo sitio y lejos de la bisagra: la esquina
  // que comparten la hoja cerrada y la abierta.
  const mal = []; let n = 0;
  for (const d of BLOCKS) {
    if (!d || !d.door || d.spearDoor) continue;
    const s = d.id - d.door.base, cb = BLOCKS[d.door.base + (s & ~4)].boxes[0].b, ob = BLOCKS[d.door.base + (s | 4)].boxes[0].b;
    const hx = (Math.max(cb[0], ob[0]) + Math.min(cb[3], ob[3])) / 2, hz = (Math.max(cb[2], ob[2]) + Math.min(cb[5], ob[5])) / 2;
    const { b, fu = 0 } = d.boxes[0], u = 12.5 / 16, thinX = b[3] - b[0] < 0.5;
    const at = (thinX ? [0, 1] : [4, 5]).map((fi) => {
      const fl = (fu >> fi) & 1;
      return fi === 0 ? (fl ? u : 1 - u) : fi === 1 ? (fl ? 1 - u : u) : fi === 4 ? (fl ? 1 - u : u) : (fl ? u : 1 - u);
    });
    n++;
    if (Math.abs(at[0] - at[1]) > 1e-9 || Math.abs(at[0] - (thinX ? hz : hx)) < 0.5) mal.push(d.name + ' (' + s + ')');
  }
  comp('puertas: la empuñadura, en el mismo sitio por las dos caras y lejos de la bisagra (todas, abiertas y cerradas)', !mal.length && n > 900, n + ' ' + mal.slice(0, 4).join(', '));
  // Puertas anchas: el lado de la empuñadura (donde sigue la hoja), a la derecha en las normales y a la izquierda en las
  // espejo; casillas sin empuñadura para sus tramos de abajo (también apiladas) y de arriba.
  const M = ejec('DOOR_MIRROR'), nb = id('Puerta de madera'), mb = M.get(nb), w = BLOCKS[nb].wide, wm = BLOCKS[mb].wide;
  const der = DIR_XZ[1], izq = DIR_XZ[3];
  comp('puertas anchas: la hoja sigue por el lado de la empuñadura (derecha; en la espejo, izquierda)', !!w && !!wm && w.dx === der[0] && w.dz === der[1] && wm.dx === izq[0] && wm.dz === izq[1]);
  const st = BLOCKS[nb].stackTex, todas = [BLOCKS[nb].tex[0] * 2 + 1, BLOCKS[nb + 8].tex[0] * 2, st.bottom[0] * 2 + 1, st.middle[0] * 2 + 1, st.middle[0] * 2, st.top[0] * 2];
  comp('puertas anchas: casillas sin empuñadura ni marco para la de abajo, la de arriba y los tramos apilados', todas.every((k) => w.map.has(k) && w.map.get(k) !== k >> 1));
  const sin = BLOCKS.filter((d) => d && d.door && !d.spearDoor && !d.wide).map((d) => d.name);
  comp('puertas anchas: todas las puertas se unen así menos la de mazmorra y la de establo (sin empuñadura; la de establo, con su cruz entera)', [...new Set(sin)].sort().join() === 'Puerta de establo,Puerta de mazmorra', [...new Set(sin)].join());
}

// ---------- Columnas de piedra de catedral ----------
{
  const piezas = ['Basa', 'Fuste', 'Capitel'], nuevas = piezas.map((n) => id(n + ' de columna de piedra de catedral')), blancas = piezas.map((n) => id(n + ' de columna'));
  comp('columnas de piedra de catedral: basa, fuste y capitel con la forma de las blancas, y sostienen como ellas',
    nuevas.every((b, i) => JSON.stringify(BLOCKS[b].boxes) === JSON.stringify(BLOCKS[blancas[i]].boxes) && BLOCKS[b].support && BLOCKS[b].sound === BLOCKS[id('Piedra de catedral')].sound));
  comp('una verja se une al fuste de piedra de catedral hasta tocarlo, como al blanco', llegaX(nuevas[1]) === llegaX(FUSTE) && llegaX(FUSTE) > 16, llegaX(nuevas[1]));
  const g = grupo('Arquitectura', 'Columnas'), k = g.items.indexOf(blancas[2]);
  comp('en el menú, justo detrás de las blancas', nuevas.every((b, i) => g.items[k + 1 + i] === b));
  const tm = TABS.find((x) => x.name === 'Arquitectura'), kt = tm.items.indexOf(blancas[2]);
  comp('y en «Todo» de la pestaña Arquitectura, también detrás de las blancas (no al final)', nuevas.every((b, i) => tm.items[kt + 1 + i] === b), tm.items.indexOf(nuevas[0]) + ' de ' + tm.items.length);
}

// ---------- Menú: «Todo» en el mismo orden que los grupos ----------
// «Todo» enseña la lista entera de la pestaña, que va aparte de los grupos: lo que se añade a un grupo hay que meterlo en
// la lista en el mismo sitio (si se añade al final, sale desordenado).
{
  const mal = TABS.filter((t) => t.groups && t.groups.length && t.groups.flatMap((g) => g.items).join() !== t.items.join()).map((t) => t.name);
  comp('en todas las pestañas, «Todo» sale en el mismo orden que los grupos', !mal.length, mal.join(', '));
}

console.log(fallos ? '\n' + fallos + ' FALLOS' : '\nTODO BIEN');
process.exit(fallos ? 1 : 0);
