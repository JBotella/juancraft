// Prueba de las pinturas, papeles pintados y suelos de la versión 11 (blocks-v11.js, world.paint en world.js, game.js):
// en el juego de verdad (Chrome o Edge sin ventana, con tools/navegador.js). Pinta una cara, pinta agachado toda una
// pared, quita con la rasqueta y la palanqueta (cada una lo suyo), cuelga algo delante de la pared pintada, rompe un
// bloque pintado y lo deshace, copia, gira y pega, y guarda y carga la partida.
// Uso: node tools/probar-pinturas.js
const { abrirJuego } = require('./navegador.js');
const { nuevoContexto } = require('./contexto.js');
const { ejec } = nuevoContexto();
const BLOCKS = ejec('BLOCKS'), id = (n) => BLOCKS.findIndex((b) => b && b.name === n);
const PIEDRA = id('Piedra'), ROJO = id('Papel adamascado rojo'), AZUL = id('Pintura azul Francia'), TARIMA = id('Tarima de roble');
const RASQUETA = id('Rasqueta'), PALANQUETA = id('Palanqueta para suelos'), ANTORCHA = id('Antorcha');

let fallos = 0;
const comp = (texto, ok, extra) => { console.log((ok ? 'OK  ' : 'MAL ') + texto + (extra !== undefined ? ': ' + extra : '')); if (!ok) fallos++; };

(async () => {
  let juego;
  try {
    comp('las pinturas existen', [ROJO, AZUL, TARIMA, RASQUETA, PALANQUETA].every((i) => i > 0));
    // Dos pinturas hechas con el editor de bloques (paintKind): una de pared, a rayas, y un suelo, de un color. Y un
    // bloque normal, para ver que sigue siendo un bloque.
    const cara = (f) => { const b = Buffer.alloc(1024); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const [r, g, bl] = f(x, y), i = (y * 16 + x) * 4; b[i] = r; b[i + 1] = g; b[i + 2] = bl; b[i + 3] = 255; } return b.toString('base64'); };
    const seis = (s) => [s, s, s, s, s, s];
    const bloques = [
      { slot: 0, name: 'Mi papel', category: 'Pruebas', faces: seis(cara((x) => (x & 2 ? [200, 40, 40] : [240, 230, 200]))), sound: 'cloth', light: 0, lightColor: 0, paintKind: 'wall' },
      { slot: 1, name: 'Mi suelo', category: 'Pruebas', faces: seis(cara(() => [90, 60, 30])), sound: 'wood', light: 0, lightColor: 0, paintKind: 'floor' },
      { slot: 2, name: 'Mi bloque', category: 'Pruebas', faces: seis(cara(() => [10, 120, 200])), sound: 'stone', light: 0, lightColor: 0, stairs: true },
    ];
    juego = await abrirJuego({ ancho: 640, alto: 400, bloques });
    const ev = juego.ev;
    // Suelo de piedra de 7 x 7 y una pared de 5 de ancho y 3 de alto en z = 0 (su cara z+ es la cara 4).
    const c = {};
    for (let x = -3; x < 4; x++) for (let z = -3; z < 4; z++) c[x + ',0,' + z] = PIEDRA;
    for (let x = -2; x < 3; x++) for (let y = 1; y < 4; y++) c[x + ',' + y + ',0'] = PIEDRA;
    const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
    await juego.fotogramas(10);
    const W = (x, y, z) => [x + o.ox, y + o.oy, z + o.oz];
    // Clic derecho con "item" en la mano en la cara de normal n del bloque (x, y, z) de la escena.
    const clic = (item, q, n, agachado = false) => ev(`(() => { const g = __mcrf, [x, y, z] = ${JSON.stringify(W(...q))};
      g.hotbar[g.slot] = ${item}; g.player.sneaking = ${agachado}; g.target = { x, y, z, id: g.world.get(x, y, z), n: ${JSON.stringify(n)}, t: 1 };
      g.handAction(() => g.placeBlock()); g.player.sneaking = false; return true; })()`);
    const pintura = (q, f) => ev(`(() => { const [x, y, z] = ${JSON.stringify(W(...q))}; return __mcrf.world.paintAt(x, y, z, ${f}); })()`);
    const cuantas = (p) => ev(`[...__mcrf.world.paint.values()].filter((v) => v === ${p}).length`);

    // 1. Una cara.
    await clic(ROJO, [0, 2, 0], [0, 0, 1]);
    comp('papel pintado en una cara de la pared', (await pintura([0, 2, 0], 4)) === ROJO && (await cuantas(ROJO)) === 1);
    comp('no se ha puesto ningún bloque delante', (await ev(`__mcrf.world.get(${W(0, 2, 1).join(',')})`)) === 0);
    // 2. Agachado: el resto de la pared (las 14 caras sin papel).
    await clic(AZUL, [1, 2, 0], [0, 0, 1], true);
    comp('agachado se pinta toda la pared seguida del mismo acabado (14 caras, sin tocar la del papel)', (await cuantas(AZUL)) === 14 && (await pintura([0, 2, 0], 4)) === ROJO, await cuantas(AZUL));
    comp('la otra cara de la pared sigue sin pintar', (await pintura([1, 2, 0], 5)) === 0);
    // 3. Suelo con tarima y las herramientas: cada una quita lo suyo.
    await clic(TARIMA, [0, 0, 2], [0, 1, 0], true);
    const tarimas = await cuantas(TARIMA);
    comp('tarima agachado en todo el suelo que se ve (7 x 7 menos los 5 bajo la pared)', tarimas === 44, tarimas);
    await clic(PALANQUETA, [1, 2, 0], [0, 0, 1]);
    comp('la palanqueta no quita la pintura de la pared', (await pintura([1, 2, 0], 4)) === AZUL);
    await clic(RASQUETA, [0, 0, 2], [0, 1, 0]);
    comp('la rasqueta no quita la tarima', (await pintura([0, 0, 2], 2)) === TARIMA);
    await clic(PALANQUETA, [0, 0, 2], [0, 1, 0]);
    comp('la palanqueta quita la tarima de esa cara', (await pintura([0, 0, 2], 2)) === 0 && (await cuantas(TARIMA)) === 43);
    await clic(RASQUETA, [0, 2, 0], [0, 0, 1]);
    comp('la rasqueta quita el papel', (await pintura([0, 2, 0], 4)) === 0);
    await ev('__mcrf.undo()');
    comp('deshacer (Ctrl+Z) vuelve a poner el papel', (await pintura([0, 2, 0], 4)) === ROJO);
    // 4. Colgar algo delante de la pared pintada: la antorcha se pone en la pared y la pintura sigue.
    await clic(ANTORCHA, [1, 2, 0], [0, 0, 1]);
    const ant = await ev(`BLOCKS[__mcrf.world.get(${W(1, 2, 1).join(',')})].item || __mcrf.world.get(${W(1, 2, 1).join(',')})`);
    comp('una antorcha se cuelga en la pared pintada, y la pintura sigue', ant === ANTORCHA && (await pintura([1, 2, 0], 4)) === AZUL, ant);
    // 5. Romper un bloque pintado se lleva su pintura; deshacer la devuelve.
    await ev(`(() => { const g = __mcrf, [x, y, z] = ${JSON.stringify(W(-1, 2, 0))}; g.handAction(() => g.setBlock(x, y, z, 0)); })()`);
    comp('al romper el bloque se va su pintura', (await pintura([-1, 2, 0], 4)) === 0 && (await cuantas(AZUL)) === 13);
    await ev('__mcrf.undo()');
    comp('deshacer devuelve el bloque y su pintura', (await ev(`__mcrf.world.get(${W(-1, 2, 0).join(',')})`)) === PIEDRA && (await pintura([-1, 2, 0], 4)) === AZUL);
    // 6. Copiar, girar y pegar: la pintura va con su cara girada (z+ -> x-).
    // Copia (C) de la pared sola: sus 15 caras z+ pintadas.
    const copiada = await ev(`(() => { const g = __mcrf; g.sel = { a: ${JSON.stringify(W(-2, 1, 0))}, b: ${JSON.stringify(W(2, 3, 0))} };
      g.buildKey('KeyC'); return (g.clipboard.paint || []).length; })()`);
    comp('la copia (C) lleva la pintura de la pared', copiada === 15, copiada);
    const giro = await ev(`(() => { const g = __mcrf; g.buildKey('KeyO'); return g.clipboard.sx + 'x' + g.clipboard.sz + ':' + (g.clipboard.paint || []).map((p) => p[1]).join(''); })()`);
    comp('al girar la copia 90° (O), las caras z+ pasan a x-', /^1x5:1{15}$/.test(giro), giro);
    // Pegada en x = 4.. (fuera del suelo, sobre la hierba): la pared girada, a lo largo de z, con la pintura en x-.
    await ev(`(() => { const g = __mcrf, [x, y, z] = ${JSON.stringify(W(5, 1, -2))}; g.pasteClipboard(x, y, z); })()`);
    const pegadas = await ev(`(() => { const w = __mcrf.world; let n = 0; for (const [k, p] of w.paint) { const i = Math.floor(k / 6), x = i % w.sx; if (x === ${W(5, 0, 0)[0]} && k % 6 === 1) n++; } return n; })()`);
    comp('al pegar, la pintura va en las caras x- de la pared girada', pegadas === 15, pegadas);
    // 6b. Escaleras y losas: una escalera de 4 peldaños que sube hacia x+ (sus huellas miran arriba, cara 2; sus tabicas,
    // a x-, cara 1) y un suelo de 3 losas. Agachado se pintan todas las huellas, todas las tabicas y todas las losas.
    const ESC = id('Escaleras de piedra') + 1, LOSA = id('Losa de piedra'), MARMOL = id('Suelo de mármol blanco'), BLANCA = id('Pintura blanca'), MOQUETA = id('Moqueta roja');
    await ev(`(() => { const g = __mcrf, at = (x, y, z) => ${JSON.stringify(W(0, 0, 0))}.map((v, i) => v + [x, y, z][i]);
      for (let i = 0; i < 4; i++) { for (let y = 0; y < i; y++) g.setBlock(...at(10 + i, y, 5), ${PIEDRA}); g.setBlock(...at(10 + i, i, 5), ${ESC}); }
      for (let x = 10; x < 13; x++) g.setBlock(...at(x, 0, 8), ${LOSA}); })()`);
    await clic(MARMOL, [11, 1, 5], [0, 1, 0], true);
    comp('agachado en una huella se pintan las 4 huellas de la escalera', (await cuantas(MARMOL)) === 4, await cuantas(MARMOL));
    await clic(BLANCA, [12, 2, 5], [-1, 0, 0], true);
    comp('agachado en una tabica se pintan las 4 tabicas', (await cuantas(BLANCA)) === 4, await cuantas(BLANCA));
    await clic(MOQUETA, [10, 0, 8], [0, 1, 0], true);
    comp('las losas se pintan (agachado, las 3 del suelo)', (await cuantas(MOQUETA)) === 3, await cuantas(MOQUETA));
    await ev(`(() => { const g = __mcrf, p = ${JSON.stringify(W(11, 1, 5))}; g.handAction(() => g.setBlock(p[0], p[1], p[2], 0)); })()`);
    comp('al quitar un peldaño se va su pintura', (await cuantas(MARMOL)) === 3 && (await cuantas(BLANCA)) === 3);
    await ev('__mcrf.undo()');
    comp('deshacer devuelve el peldaño pintado', (await cuantas(MARMOL)) === 4 && (await cuantas(BLANCA)) === 4);
    // 6c. Pinturas del editor de bloques: son pinturas (no se ponen como bloque) y van en la pestaña Mis bloques.
    const ed = await ev(`(() => { const id = (n) => BLOCKS.findIndex((b) => b && b.name === n), p = id('Mi papel'), s = id('Mi suelo'), b = id('Mi bloque');
      const tab = INVENTORY_TABS.find((t) => t.name === 'Mis bloques');
      return { p, s, b, kp: BLOCKS[p] && BLOCKS[p].paint && BLOCKS[p].paint.kind, ks: BLOCKS[s] && BLOCKS[s].paint && BLOCKS[s].paint.kind,
        bloque: !!BLOCKS[b] && !BLOCKS[b].paint && BLOCKS[b].shape === 'cube', enMenu: !!tab && [p, s, b].every((i) => tab.items.includes(i)) }; })()`);
    comp('el editor crea pinturas (de pared y de suelo) y el bloque normal sigue siendo bloque', ed.kp === 'wall' && ed.ks === 'floor' && ed.bloque && ed.enMenu, JSON.stringify(ed));
    await clic(ed.p, [0, 2, 0], [0, 0, -1]);
    await clic(ed.s, [2, 0, -2], [0, 1, 0]);
    comp('la pintura del editor se pinta en la pared y no pone ningún bloque', (await pintura([0, 2, 0], 5)) === ed.p && (await ev(`__mcrf.world.get(${W(0, 2, -1).join(',')})`)) === 0);
    comp('el suelo del editor se pinta en el suelo', (await pintura([2, 0, -2], 2)) === ed.s);
    await clic(PALANQUETA, [0, 2, 0], [0, 0, -1]);
    comp('la palanqueta no quita la pintura de pared del editor', (await pintura([0, 2, 0], 5)) === ed.p);
    // 6d. Girar: con la misma pintura otra vez, gira 90°; agachado, todas las de la superficie con el mismo giro.
    const dec = (v) => ev(`(() => { const v = ${v}; return [PV.id(v), PV.rot(v), PV.decal(v)]; })()`);
    await clic(TARIMA, [1, 0, 2], [0, 1, 0]);
    comp('clic derecho otra vez con la misma pintura la gira 90°', JSON.stringify(await dec(await pintura([1, 0, 2], 2))) === JSON.stringify([TARIMA, 1, 0]));
    await clic(TARIMA, [-1, 0, 2], [0, 1, 0], true);
    const giradas = await ev(`[...__mcrf.world.paint.values()].filter((v) => PV.id(v) === ${TARIMA} && PV.rot(v) === 1).length`);
    comp('agachado gira todas las de la superficie que tenían el mismo giro', giradas >= 40 && (await dec(await pintura([1, 0, 2], 2)))[1] === 1, giradas);
    // 6e. Capa de encima: el musgo se pone encima de la pintura; la rasqueta quita la pintura y deja la capa; el cepillo, la capa.
    const MUSGO = id('Musgo'), CEPILLO = id('Cepillo');
    await clic(MUSGO, [-2, 2, 0], [0, 0, 1]);
    comp('la capa de musgo se pone encima de la pintura, sin quitarla', JSON.stringify(await dec(await pintura([-2, 2, 0], 4))) === JSON.stringify([AZUL, 0, MUSGO]));
    await clic(RASQUETA, [-2, 2, 0], [0, 0, 1]);
    comp('la rasqueta quita la pintura y deja la capa', JSON.stringify(await dec(await pintura([-2, 2, 0], 4))) === JSON.stringify([0, 0, MUSGO]));
    await clic(CEPILLO, [-2, 2, 0], [0, 0, 1]);
    comp('el cepillo quita la capa', (await pintura([-2, 2, 0], 4)) === 0);
    await ev('__mcrf.undo(); __mcrf.undo()');
    comp('deshacer devuelve pintura y capa', JSON.stringify(await dec(await pintura([-2, 2, 0], 4))) === JSON.stringify([AZUL, 0, MUSGO]));
    // 6f. Motivo grande (3 x 3): agachado en un suelo de 3 x 3, cada cara lleva su trozo (los nueve distintos).
    const ROSA = id('Rosa de los vientos');
    await ev(`(() => { const g = __mcrf, o = ${JSON.stringify(W(0, 0, 0))}; for (let x = 20; x < 23; x++) for (let z = 20; z < 23; z++) g.setBlock(o[0] + x, o[1], o[2] + z, ${PIEDRA}); })()`);
    await clic(ROSA, [21, 0, 21], [0, 1, 0], true);
    const trozos = await ev(`(() => { const w = __mcrf.world, o = ${JSON.stringify(W(0, 0, 0))}, s = new Set(); for (let x = 20; x < 23; x++) for (let z = 20; z < 23; z++) { const v = w.paintAt(o[0] + x, o[1], o[2] + z, 2); if (PV.id(v) === ${ROSA}) s.add(paintTileAt(PV.p(v), v, o[0] + x, o[1], o[2] + z, 2)); } return s.size; })()`);
    comp('un motivo grande de 3 x 3 pone un trozo distinto en cada una de las nueve caras', trozos === 9, trozos);
    comp('el motivo queda centrado en lo pintado: el trozo del centro, en la cara del centro', (await ev(`PV.bigIdx(PV.sub(__mcrf.world.paintAt(${W(21, 0, 21).join(',')}, 2)))`)) === 5);
    // Un clic (sin agacharse) pone el motivo entero centrado en la cara apuntada; en una esquina, solo los trozos que caben.
    const PERSA = id('Alfombra persa');
    await ev(`(() => { const g = __mcrf, o = ${JSON.stringify(W(0, 0, 0))}; for (let x = 26; x < 29; x++) for (let z = 26; z < 29; z++) g.setBlock(o[0] + x, o[1], o[2] + z, ${PIEDRA}); })()`);
    await clic(PERSA, [27, 0, 27], [0, 1, 0]);
    const unClic = await ev(`(() => { const w = __mcrf.world, o = ${JSON.stringify(W(0, 0, 0))}, subs = []; for (let z = 26; z < 29; z++) for (let x = 26; x < 29; x++) { const v = w.paintAt(o[0] + x, o[1], o[2] + z, 2); subs.push(PV.id(v) === ${PERSA} ? PV.bigIdx(PV.sub(v)) : 0); } return subs; })()`);
    comp('un clic pone el motivo de 3 x 3 entero, con el trozo del centro en la cara apuntada', JSON.stringify(unClic) === '[1,2,3,4,5,6,7,8,9]', JSON.stringify(unClic));
    await clic(PERSA, [26, 0, 26], [0, 1, 0]);
    const esquina = await ev(`(() => { const w = __mcrf.world, o = ${JSON.stringify(W(0, 0, 0))}; let n = 0; for (let z = 22; z < 33; z++) for (let x = 22; x < 33; x++) if (PV.id(w.paintAt(o[0] + x, o[1], o[2] + z, 2)) === ${PERSA}) n++; return [PV.bigN(PV.sub(w.paintAt(o[0] + 27, o[1], o[2] + 27, 2))), n]; })()`);
    comp('otro clic en él (versión 12) lo cambia de tamaño, en el mismo sitio: de 3 x 3 a 4 x 4 (lo que quepa en ese suelo)', esquina[0] === 4 && esquina[1] >= 9, JSON.stringify(esquina));
    // 6g. Más cosas que se pintan: tejado, columna, viga, muro, valla, barandilla y balaustrada (y no el cristal).
    const pintables = await ev(`(() => { const n = ['Tejado liso de pizarra', 'Rampa de piedra 45°', 'Cumbrera de pizarra', 'Fuste de columna', 'Viga de madera', 'Muro de piedra', 'Valla de madera', 'Barandilla recta de hierro', 'Balaustrada de piedra'];
      const id = (x) => BLOCKS.findIndex((b) => b && b.name === x); return { si: n.filter((x) => !canPaint(id(x))), cristal: canPaint(id('Panel de cristal')) || canPaint(id('Cristal')) }; })()`);
    comp('se pintan tejados, rampas, cumbreras, columnas, vigas, muros, vallas, barandillas y balaustradas (no el cristal)', !pintables.si.length && !pintables.cristal, JSON.stringify(pintables));
    // 6h. Modo construcción: L con una pintura en la mano pinta las caras de la selección que miran hacia ti (no pone bloques).
    const REVOCO = id('Revoco ocre');
    const ele = await ev(`(() => { const g = __mcrf; g.sel = { a: ${JSON.stringify(W(-2, 1, 0))}, b: ${JSON.stringify(W(2, 3, 0))} };
      g.lastDir = new THREE.Vector3(0, 0, 1); g.hotbar[g.slot] = ${REVOCO}; g.buildKey('KeyL');
      const w = g.world; let n = 0; for (const v of w.paint.values()) if (PV.id(v) === ${REVOCO}) n++;
      return { n, detras: w.get(${W(0, 2, -1).join(',')}) }; })()`);
    comp('L con una pintura pinta las 15 caras de la selección que miran hacia ti, sin poner bloques', ele.n === 15 && ele.detras === 0, JSON.stringify(ele));
    await ev('__mcrf.undo()');
    comp('y se deshace', (await ev(`[...__mcrf.world.paint.values()].filter((v) => PV.id(v) === ${REVOCO}).length`)) === 0);
    // 7. Guardar y cargar.
    const antes = await ev('__mcrf.world.paint.size');
    const despues = await ev(`(async () => { const g = __mcrf; const bytes = await g.encodeWorld(); await g.loadSave(null, bytes); return g.world.paint.size; })()`);
    comp('la pintura se guarda y se carga con la partida', antes > 0 && despues === antes, antes + ' -> ' + despues);
    comp('al cargar, la pared sigue con su papel y su pintura', (await pintura([0, 2, 0], 4)) === ROJO && (await pintura([1, 2, 0], 4)) === AZUL);
    // 8. La ventana del editor de bloques: empezando desde un suelo, el tipo pasa a Suelo, con una sola cara y sin escaleras,
    // losa, muro ni luz; volviendo a Bloque, todo se puede elegir otra vez.
    const ventana = await ev(`(() => { const e = new BlockEditor(__mcrf); e.copyFrom(${TARIMA});
      const r = { tipo: e.kindS.value, modo: e.mode, sinEscaleras: e.stairsC.disabled, sinModo: e.modeS.disabled };
      e.kindS.value = ''; e.applyKind(); r.vuelve = !e.stairsC.disabled && !e.modeS.disabled;
      e.close(); return r; })()`);
    comp('editor: desde un suelo, el tipo pasa a Suelo con una sola cara; con Bloque vuelve todo', ventana.tipo === 'floor' && ventana.modo === 'uno' && ventana.sinEscaleras && ventana.sinModo && ventana.vuelve, JSON.stringify(ventana));
    // 9. El campo de categoría de los editores: lista las que hay (con cuántos), avisa si existe o es nueva y, si se
    // escribe una que existe con otras mayúsculas o tildes, se guarda en la que existe.
    const cat = await ev(`(async () => { const e = new BlockEditor(__mcrf); await e.load();
      const f = e.cat, hint = () => e.catI.parentNode.parentNode.querySelector('.edCatHint').textContent;
      const items = () => [...e.catI.parentNode.parentNode.querySelectorAll('.edCatItem')].map((b) => b.textContent);
      const r = {};
      f.set(''); r.vacio = hint(); r.lista = items();
      f.set('prúebas'); r.existe = hint(); r.guarda = f.value();
      f.set('Ventanas'); r.nueva = hint(); r.guardaNueva = f.value();
      f.set(''); r.general = f.value();
      e.close(); return r; })()`);
    comp('editor de bloques: el campo de categoría lista las que hay con cuántos bloques tienen', JSON.stringify(cat.lista) === '["Pruebas3"]', JSON.stringify(cat.lista));
    comp('editor de bloques: avisa de que existe y guarda en la que existe aunque cambien mayúsculas y tildes', /existente \(3 bloques\)/.test(cat.existe) && cat.guarda === 'Pruebas', cat.existe);
    comp('editor de bloques: una que no existe se avisa como nueva y se guarda como se escribe', /nueva/.test(cat.nueva) && cat.guardaNueva === 'Ventanas' && cat.general === 'General' && /General/.test(cat.vacio), cat.nueva);
    const catEl = await ev(`(async () => { const e = new ElementEditor(__mcrf); await e.refreshCatalog(); const r = { ok: !!e.cat, hint: e.catI.parentNode.parentNode.querySelector('.edCatHint').textContent };
      e.cat.set('Torres'); r.nueva = e.cat.value(); e.close(true); return r; })()`);
    comp('editor de elementos: también tiene el campo de categoría', catEl.ok && catEl.nueva === 'Torres', JSON.stringify(catEl));

    if (juego.errores.length) console.log('Errores en el juego:\n  ' + [...new Set(juego.errores)].slice(0, 5).join('\n  '));
    comp('el juego no da errores', !juego.errores.length);
  } catch (e) {
    comp('el juego arranca y responde', false, e.message);
  } finally {
    if (juego) await juego.cerrar();
  }
  console.log(fallos ? '\n' + fallos + ' FALLOS' : '\nTODO BIEN');
  process.exitCode = fallos ? 1 : 0;
})();
