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
  comp('verjas blancas y doradas: sus números', JSON.stringify(K) === JSON.stringify({ white: { fence: 8058, door: 8059, low: 8091 }, gold: { fence: 8099, door: 8100, low: 8132, post: 8140 } }), JSON.stringify(K));
  for (const [k, n] of [['white', 'blanca'], ['gold', 'dorada']]) {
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
comp('el muro y los barrotes se unen a la verja', forma(B.WALL0, solo(1, 0, 0, V)).length > 1 && forma(B.IRON_BARS, solo(1, 0, 0, V)).length > 1);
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

console.log(fallos ? '\n' + fallos + ' FALLOS' : '\nTODO BIEN');
process.exit(fallos ? 1 : 0);
