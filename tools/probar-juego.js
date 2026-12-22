// Comprobaciones en el juego de verdad (en Chrome o Edge sin ventana, con tools/navegador.js): cosas que necesitan el
// juego entero (game.js, el dibujo, los clics...) y no se pueden probar solo con los bloques. Tarda unos segundos.
// Uso: node tools/probar-juego.js
const { abrirJuego } = require('./navegador.js');
const { nuevoContexto } = require('./contexto.js');
const { ejec } = nuevoContexto();
const BLOCKS = ejec('BLOCKS'), id = (n) => BLOCKS.findIndex((b) => b && b.name === n);
const PIEDRA = id('Piedra'), AGUA = id('Agua'), B_OBS = id('Obsidiana'), J = ejec('JET11'), R0 = ejec('SPEAR10.railings[0]');

let fallos = 0;
const comp = (texto, ok, extra) => { console.log((ok ? 'OK  ' : 'MAL ') + texto + (extra !== undefined ? ': ' + extra : '')); if (!ok) fallos++; };

(async () => {
  let juego;
  try {
    juego = await abrirJuego({ ancho: 640, alto: 400 });
    const ev = juego.ev;

    // ---------- 1. Piezas que dependen de bloques lejanos se redibujan aunque estén en otro trozo del mundo ----------
    // La escena va con su (0, 0, 0) en x = z = 32 del mundo y en y = 8: los bordes entre trozos (de 16) pasan entre x = -1
    // y x = 0, entre z = -1 y z = 0, y entre y = 7 y y = 8.
    {
      const c = {};
      for (let x = -4; x < 12; x++) for (let z = -6; z < 5; z++) c[x + ',0,' + z] = PIEDRA;
      for (let x = -3; x < 12; x++) for (let z = 1; z < 4; z++) c[x + ',1,' + z] = AGUA;    // estanque, en el trozo de abajo
      for (let y = 1; y < 8; y++) c['-4,' + y + ',2'] = J.pipe;                            // tubos hasta el trozo de arriba...
      c['-4,8,2'] = J.base + 4 + 3;                                                       // ...y el surtidor, hacia x+, alto
      c['-1,1,-1'] = R0;                                                                  // barandilla recta, junto a la esquina de su trozo
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(40);
      const W = (x, y, z) => [x + o.ox, y + o.oy, z + o.oz];
      const trozo = (x, y, z) => { const [a, b, d] = W(x, y, z); return 'CM.key(' + (a >> 4) + ', ' + (b >> 4) + ', ' + (d >> 4) + ')'; };
      const limpio = () => ev('new Promise((r) => { const f = () => (__mcrf.chunks.dirty.size ? requestAnimationFrame(f) : r()); f(); })');
      const cae = () => ev('(() => { const [x, y, z] = ' + JSON.stringify(W(-4, 8, 2)) + '; return BLOCKS[__mcrf.world.get(x, y, z)].splashFn(__mcrf.world.getFn, x, y, z)[0]; })()');
      await limpio();
      const antes = await cae(), lx = Math.floor(W(-4, 8, 2)[0] + antes[0]);
      // Quitar el agua donde cae el chorro (en el trozo de abajo, a varios bloques).
      const marca = await ev('(() => { const g = __mcrf, CM = g.chunks; for (let x = ' + (lx - 1) + '; x <= ' + (lx + 1) + '; x++) for (let z = ' + (W(0, 0, 1)[2]) + '; z <= ' + (W(0, 0, 3)[2]) + '; z++) g.setBlock(x, ' + W(0, 1, 0)[1] + ', z, 0); return CM.dirty.has(' + trozo(-4, 8, 2) + '); })()');
      const despues = await cae();
      comp('surtidor subido: al quitar el agua donde cae (en el trozo de abajo), su chorro se redibuja y cae al fondo',
        marca && antes[1] > -7 && despues[1] < antes[1] - 0.5, JSON.stringify({ antes: antes[1].toFixed(2), despues: despues[1].toFixed(2), redibuja: marca }));
      // Barandilla: otra puesta en diagonal, en el trozo de enfrente (esquina con esquina), también la redibuja. (Otra
      // barandilla, que no tapa la luz: un bloque que la tapa ya redibuja los trozos de alrededor por la luz.)
      await limpio();
      const marcaB = await ev('(() => { const g = __mcrf, CM = g.chunks, p = ' + JSON.stringify(W(0, 1, 0)) + '; g.setBlock(p[0], p[1], p[2], ' + (R0 + 3) + '); return CM.dirty.has(' + trozo(-1, 1, -1) + '); })()');
      comp('barandilla: al poner otra en diagonal (en el trozo de enfrente, esquina con esquina), se redibuja', marcaB);
    }

    // ---------- 2. Sentarse: bancos, taburetes, tronos ----------
    {
      const P = ejec('PARK11'), TAB = id('Taburete de roble'), TRONO = id('Trono de roble');
      const c = {};
      for (let x = -4; x < 5; x++) for (let z = -4; z < 5; z++) c[x + ',0,' + z] = PIEDRA;
      c['0,1,0'] = P.benches[0] + 2; c['1,1,0'] = P.benches[0] + 2;   // dos bancos unidos, con el respaldo hacia z+ (estado 2)
      c['-3,1,-3'] = TAB; c['3,1,-3'] = TRONO;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(20);
      const W = (x, y, z) => [x + o.ox, y + o.oy, z + o.oz];
      // Clic derecho (como lo hace el juego: placeBlock con el bloque apuntado) en el banco.
      const clic = (q) => ev('(() => { const g = __mcrf, [x, y, z] = ' + JSON.stringify(q) + '; g.target = { x, y, z, id: g.world.get(x, y, z), n: [0, 1, 0], t: 1 }; g.player.sneaking = false; g.placeBlock(); const p = g.player; return { seat: !!g.seat, eye: p.eye.y - y, dx: -Math.sin(p.yaw), dz: -Math.cos(p.yaw), x: p.pos.x, y: p.pos.y, z: p.pos.z }; })()');
      const b = await clic(W(0, 1, 0));
      comp('clic derecho en un banco: te sientas, con los ojos a 0,85 del asiento (a 7 de 16)', b.seat && Math.abs(b.eye - (7 / 16 + 0.85)) < 0.02, b.eye.toFixed(3));
      comp('sentado en el banco, de espaldas al respaldo (respaldo hacia z+: miras a z-)', Math.abs(b.dz + 1) < 0.01 && Math.abs(b.dx) < 0.01, b.dx.toFixed(2) + ',' + b.dz.toFixed(2));
      // En tercera persona, el muñeco sentado.
      await ev('__mcrf.viewMode = 1'); await juego.fotogramas(5);
      const piernas = await ev('__mcrf.selfAvatar ? __mcrf.selfAvatar.legL.rotation.x : null');
      comp('en tercera persona, el muñeco sentado (piernas hacia delante)', Math.abs(piernas - Math.PI / 2) < 0.01, piernas);
      await ev('__mcrf.viewMode = 0');
      // Al moverse (pasado un momento), se levanta delante del banco (en z-).
      const lev = await ev('(() => { const g = __mcrf; g.updateSeat(0.5, { forward: true }); const p = g.player; return { seat: !!g.seat, x: p.pos.x, y: p.pos.y, z: p.pos.z }; })()');
      comp('al moverte te levantas, delante del asiento', !lev.seat && Math.abs(lev.z - (W(0, 1, -1)[2] + 0.5)) < 0.01 && Math.abs(lev.y - W(0, 1, 0)[1]) < 0.01, JSON.stringify(lev));
      // Taburete: sin respaldo, sigues mirando hacia donde mirabas.
      await ev('__mcrf.player.yaw = 1.0');
      const t = await clic(W(-3, 1, -3));
      comp('taburete: te sientas y sigues mirando hacia donde mirabas', t.seat && Math.abs(Math.atan2(-t.dx, -t.dz) - 1.0) < 0.01);
      await ev('__mcrf.updateSeat(0.5, { jump: true })');
      // Trono: el respaldo (alto) hacia z+ en su forma; y si lo rompen, te levantas.
      const tr = await clic(W(3, 1, -3));
      const roto = await ev('(() => { const g = __mcrf, [x, y, z] = ' + JSON.stringify(W(3, 1, -3)) + '; g.setBlock(x, y, z, 0); g.updateSeat(0.1, {}); return !!g.seat; })()');
      comp('trono: te sientas de espaldas al respaldo; si lo rompen, te levantas', tr.seat && Math.abs(tr.dz + 1) < 0.01 && !roto, tr.dx.toFixed(2) + ',' + tr.dz.toFixed(2));
      // Agachado, el clic derecho no sienta (pone un bloque, como siempre).
      const ag = await ev('(() => { const g = __mcrf, [x, y, z] = ' + JSON.stringify(W(1, 1, 0)) + '; g.target = { x, y, z, id: g.world.get(x, y, z), n: [0, 1, 0], t: 1 }; g.player.sneaking = true; g.placeBlock(); g.player.sneaking = false; return !!g.seat; })()');
      comp('agachado, el clic derecho no te sienta', !ag);
    }

    // ---------- 3. Sonidos del fuego y del agua: suenan sin errores (con el sonido de verdad del navegador, en silencio) ----------
    {
      const r = await ev(`(async () => {
        Sound.init(); const t0 = performance.now(); let n = 0;
        while (performance.now() - t0 < 1500) { Sound.ambient('water', 0.45); Sound.ambient('fire', 1); n++; await new Promise((f) => setTimeout(f, 16)); }
        Sound.ambient('water', 0); Sound.ambient('fire', 0); return n;
      })()`);
      comp('el agua (gotas y murmullo) y el fuego (chasquidos y su rumor) suenan sin errores', r > 20 && !juego.errores.length, r + ' llamadas');
    }

    // ---------- 4. Puertas de tres de alto (con el techo a tres) ----------
    {
      const P = ejec('DOOR11.palace'), M = ejec('DOOR_MIRROR'), base = P[1], f = 0;
      const c = {};
      for (let x = -3; x < 4; x++) for (let z = -3; z < 4; z++) { c[x + ',0,' + z] = PIEDRA; c[x + ',4,' + z] = PIEDRA; }
      c['0,1,0'] = base + f; c['0,2,0'] = base + f + 8;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(10);
      const W = (x, y, z) => [x + o.ox, y + o.oy, z + o.oz];
      // Clic derecho con la puerta en la mano, encima de la de dos de alto: no cabe otra entera (techo a tres): un tramo.
      const puesto = await ev(`(() => { const g = __mcrf, [x, y, z] = ${JSON.stringify(W(0, 2, 0))};
        g.hotbar[g.slot] = ${base}; g.target = { x, y, z, id: g.world.get(x, y, z), n: [0, 1, 0], t: 1 }; g.player.pos.set(x + 3.5, y - 1, z + 3.5); g.placeBlock();
        return [g.world.get(x, y - 1, z), g.world.get(x, y, z), g.world.get(x, y + 1, z)]; })()`);
      comp('puerta encima de otra de dos de alto con el techo a tres: un tramo más (tres de alto)', puesto[2] === base + f + 8 && puesto[1] === base + f + 8 && puesto[0] === base + f, puesto.join());
      // Abrirla (clic derecho en la de abajo, sin nada en la mano) y cerrarla (en el tramo de arriba): las tres partes a la vez.
      const clic = (y) => ev(`(() => { const g = __mcrf, [x, yy, z] = ${JSON.stringify(W(0, 1, 0))}, ty = yy + ${y};
        g.hotbar[g.slot] = 0; g.target = { x, y: ty, z, id: g.world.get(x, ty, z), n: [0, 0, 1], t: 1 }; g.placeBlock();
        return [0, 1, 2].map((d) => BLOCKS[g.world.get(x, yy + d, z)].door.open); })()`);
      const abierta = await clic(0), cerrada = await clic(2);
      comp('la de tres de alto se abre entera (clic abajo) y se cierra entera (clic en el tramo de arriba)', abierta.every(Boolean) && cerrada.every((v) => !v), abierta.join() + ' / ' + cerrada.join());
      // El tramo de arriba se sostiene sobre la puerta; sin ella, no.
      const sost = await ev(`(() => { const g = __mcrf, [x, y, z] = ${JSON.stringify(W(0, 3, 0))}, id = g.world.get(x, y, z), d = BLOCKS[id];
        return [d.canStay(g.world.getFn, x, y, z, id), d.canStay((a, b, cc) => (b === y - 1 ? 0 : g.world.get(a, b, cc)), x, y, z, id)]; })()`);
      comp('el tramo de arriba se sostiene sobre la puerta, y sin ella se cae', sost[0] && !sost[1]);
    }

    // ---------- 5. Puertas anchas: varias en fila son dos hojas, y cada hoja se abre entera ----------
    {
      const M = ejec('DOOR_MIRROR'), N = ejec("BLOCKS.findIndex((d) => d && d.name === 'Puerta blanca de cuarterones')"), E = M.get(N);
      const c = {};
      for (let x = -4; x < 7; x++) for (let z = -3; z < 4; z++) c[x + ',0,' + z] = PIEDRA;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(10);
      const [x0, y0, z0] = [o.ox - 2, o.oy, o.oz];
      // Con la puerta en la mano, mirando al norte (la izquierda, al oeste), clic derecho en el suelo de cada sitio.
      const poner = (xs) => ev(`(() => { const g = __mcrf;
        g.player.pos.set(${x0} + 1.5, ${y0} + 1, ${z0} + 4.5);
        for (const x of ${JSON.stringify(xs)}) { g.hotbar[g.slot] = ${N}; g.lastDir = new THREE.Vector3(0, 0, -1); g.target = { x: ${x0} + x, y: ${y0}, z: ${z0}, id: g.world.get(${x0} + x, ${y0}, ${z0}), n: [0, 1, 0], t: 1 }; g.placeBlock(); }
        return [0, 1, 2, 3, 4].map((i) => g.world.get(${x0} + i, ${y0} + 1, ${z0})); })()`);
      const cuatro = await poner([0, 1, 2, 3]);
      comp('cuatro puertas en fila: dos hojas de dos (bisagras a los lados, empuñaduras en el centro)', cuatro.slice(0, 4).join() === [N, N, E, E].join(), cuatro.join());
      const clic = (x) => ev(`(() => { const g = __mcrf;
        g.hotbar[g.slot] = 0; g.target = { x: ${x0} + ${x}, y: ${y0} + 1, z: ${z0}, id: g.world.get(${x0} + ${x}, ${y0} + 1, ${z0}), n: [0, 0, 1], t: 1 }; g.placeBlock();
        return [0, 1, 2, 3].map((i) => [1, 2].map((d) => (BLOCKS[g.world.get(${x0} + i, ${y0} + d, ${z0})].door.open ? 1 : 0)).join('')); })()`);
      const a = await clic(0), b = await clic(3), cc = await clic(1);
      comp('clic en una hoja: se abre entera (las dos columnas, arriba y abajo) y la otra no', a.join() === '11,11,00,00' && b.join() === '11,11,11,11' && cc.join() === '00,00,11,11', a.join(' ') + ' / ' + b.join(' ') + ' / ' + cc.join(' '));
      // Una más a la derecha: cinco, hoja y media (tres y dos), y la fila queda cerrada.
      const cinco = await poner([4]);
      const abiertas = await ev(`[0, 1, 2, 3, 4].some((i) => BLOCKS[__mcrf.world.get(${x0} + i, ${y0} + 1, ${z0})].door.open)`);
      comp('una quinta: tres y dos, y la fila se cierra', cinco.join() === [N, N, N, E, E].join() && !abiertas, cinco.join());
    }

    // ---------- 6. Portón blanco en arco (el grande, de 4 x 4): se pone, se abre (las enjutas, el muro sobre el arco, se quedan) y se cierra ----------
    {
      const G = ejec('PALACE11.gates'), c = {};
      for (let x = -4; x < 5; x++) for (let z = -4; z < 5; z++) c[x + ',0,' + z] = PIEDRA;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(10);
      const r = await ev(`(() => { const g = __mcrf, x = ${o.ox}, y = ${o.oy}, z = ${o.oz}, out = {};
        g.player.pos.set(x + 0.5, y + 1, z + 4.5);
        const cuenta = () => { let n = 0, ab = 0, enj = 0; for (let dx = -3; dx <= 3; dx++) for (let dy = 1; dy <= 4; dy++) for (let dz = -3; dz <= 3; dz++) { const d = BLOCKS[g.world.get(x + dx, y + dy, z + dz)].big; if (d) { n++; if (d.open) ab++; if (d.spandrel) enj++; } } return [n, ab, enj]; };
        g.hotbar[g.slot] = ${G[0]}; g.lastDir = new THREE.Vector3(0, 0, -1); g.target = { x, y, z, id: g.world.get(x, y, z), n: [0, 1, 0], t: 1 }; g.placeBlock();
        out.puesto = cuenta();
        g.hotbar[g.slot] = 0; g.target = { x: x - 1, y: y + 1, z, id: g.world.get(x - 1, y + 1, z), n: [0, 0, 1], t: 1 }; g.placeBlock();
        out.abierto = cuenta();
        const t = g.world.get(x - 1, y + 1, z); g.target = { x: x - 1, y: y + 1, z, id: t, n: [0, 0, 1], t: 1 };
        // El de la bisagra sigue en su sitio: se cierra haciendo clic en él.
        g.placeBlock(); out.cerrado = cuenta();
        return out; })()`);
      comp('portón blanco en arco: se pone (4 x 4), se abren las dos hojas con las enjutas en el arco y se cierra', r.puesto.join() === '16,0,0' && r.abierto.join() === '18,18,2' && r.cerrado.join() === '16,0,0', JSON.stringify(r));
    }

    // ---------- 7. Brazo de pared: la curva de farola, con clic en un muro; y el farol, con clic debajo de ella ----------
    {
      const CUR = ejec("BLOCKS.findIndex((d) => d && d.name === 'Curva de farola blanca')"), FA = ejec("BLOCKS.findIndex((d) => d && d.name === 'Farol blanco')");
      const c = {};
      for (let x = -3; x < 4; x++) { for (let z = -3; z < 4; z++) c[x + ',0,' + z] = PIEDRA; for (let y = 1; y < 5; y++) c[x + ',' + y + ',-1'] = PIEDRA; }
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(10);
      const r = await ev(`(() => { const g = __mcrf, x = ${o.ox}, y = ${o.oy} + 3, z = ${o.oz} - 1;
        g.player.pos.set(x + 0.5, y - 2, z + 3.5);
        // Mirando al muro (hacia z-), clic en su cara de delante (z+).
        g.hotbar[g.slot] = ${CUR}; g.lastDir = new THREE.Vector3(0, 0, -1); g.target = { x, y, z, id: g.world.get(x, y, z), n: [0, 0, 1], t: 1 }; g.placeBlock();
        const brazo = g.world.get(x, y, z + 1), cajas = g.world.shapeBoxes(x, y, z + 1, brazo);
        const toca = cajas.some((b) => Math.abs(b.b[2]) < 1e-6 && b.b[4] === 1);
        // Con el farol, clic en la cara de abajo del brazo.
        g.hotbar[g.slot] = ${FA}; g.target = { x, y, z: z + 1, id: brazo, n: [0, -1, 0], t: 1 }; g.placeBlock();
        const farol = g.world.get(x, y - 1, z + 1);
        return { brazo: BLOCKS[brazo].name, toca, farol: BLOCKS[farol].name, colgado: farol !== ${FA} && BLOCKS[farol].item === ${FA} }; })()`);
      comp('curva de farola con clic en un muro: brazo de pared pegado al muro, y el farol con clic debajo queda colgado', r.brazo === 'Curva de farola blanca' && r.toca && r.colgado, JSON.stringify(r));
    }

    // ---------- Cortinas largas (versión 11): piezas, abrir y cerrar, alargar ----------
    {
      const BASE = ejec('V11.curtains[0]');
      const c = {};
      for (let x = -3; x < 4; x++) { for (let z = -2; z < 3; z++) c[x + ',0,' + z] = PIEDRA; for (let y = 1; y < 5; y++) c[x + ',' + y + ',2'] = PIEDRA; }
      // Cortina de 2 de ancho y 3 de alto colgada de la pared de z = 2 (hacia z-: la pared está en z+, estado 2).
      for (let x = 0; x < 2; x++) for (let y = 1; y < 4; y++) c[x + ',' + y + ',1'] = BASE + 2;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(10);
      const W = (x, y, z) => [x + o.ox, y + o.oy, z + o.oz];
      const cajas = (q) => ev(`(() => { const [x, y, z] = ${JSON.stringify(W(...q))}; const w = __mcrf.world; return w.shapeBoxes(x, y, z, w.get(x, y, z)).length; })()`);
      const arriba = await cajas([0, 3, 1]), medio = await cajas([0, 2, 1]);
      comp('cortina: la pieza de arriba lleva la sobrecortina (una caja más que la del medio)', arriba === medio + 1, arriba + ' / ' + medio);
      const abre = await ev(`(() => { const g = __mcrf, [x, y, z] = ${JSON.stringify(W(1, 2, 1))}; g.hotbar[g.slot] = 0;
        g.target = { x, y, z, id: g.world.get(x, y, z), n: [0, 0, -1], t: 1 }; g.player.sneaking = false; g.placeBlock();
        const ids = []; for (let a = 0; a < 2; a++) for (let b = 1; b < 4; b++) { const p = ${JSON.stringify(W(0, 0, 1))}; ids.push(g.world.get(p[0] + a, p[1] + b, p[2])); } return ids; })()`);
      comp('cortina: clic derecho abre la cortina entera (las 6 piezas)', abre.every((i) => i === BASE + 6), JSON.stringify(abre));
      const abierta = await cajas([0, 1, 1]);
      comp('cortina abierta: la tela recogida a un lado, con su alzapaño abajo (3 pliegues y el cordón)', abierta === 4, abierta);
      // Alargar: con la cortina en la mano, clic en la parte de abajo de la de abajo.
      const larga = await ev(`(() => { const g = __mcrf, [x, y, z] = ${JSON.stringify(W(0, 1, 1))}; g.setBlock(x, y - 1, z, 0); g.hotbar[g.slot] = ${BASE};
        g.target = { x, y, z, id: g.world.get(x, y, z), n: [0, -1, 0], t: 1 }; g.player.sneaking = false; g.placeBlock();
        return g.world.get(x, y - 1, z); })()`);
      comp('cortina: clic debajo de una la alarga hacia abajo (igual de abierta y mirando igual)', larga === BASE + 6, larga);
    }

    // ---------- Trozos que hay que rehacer: los cercanos en el acto; los lejanos, en los hilos de mallas (versión 11) ----------
    {
      const c = {};
      for (let x = -30; x < 30; x++) for (let z = -30; z < 30; z++) c[x + ',0,' + z] = PIEDRA;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(30);
      const r = await ev(`(async () => { const g = __mcrf, CM = g.chunks, w = g.world, p = g.player.pos;
        p.set(${o.ox + 0.5}, ${o.oy + 1}, ${o.oz + 0.5});
        while (CM.dirty.size || CM.inFlight) { CM.update(p, 50); await new Promise((ok) => setTimeout(ok, 20)); }
        const key = (x, y, z) => CM.key(x >> 4, y >> 4, z >> 4);
        const near = [${o.ox + 2}, ${o.oy + 1}, ${o.oz + 2}], far = [${o.ox + 28}, ${o.oy + 1}, ${o.oz + 28}];
        g.setBlock(...near, ${PIEDRA}); g.setBlock(...far, ${PIEDRA});
        const kn = key(...near), kf = key(...far), vn = CM.chunks[kn].ver;
        CM.update(p, 50);
        const r = { cercaYa: !CM.dirty.has(kn) && CM.chunks[kn].ver > vn && !CM.chunks[kn].jobs, lejosAlHilo: !CM.dirty.has(kf) && CM.chunks[kf].jobs === 1 };
        for (let i = 0; i < 100 && (CM.inFlight || CM.ready.length); i++) { await new Promise((ok) => setTimeout(ok, 20)); CM.update(p, 50); }
        const m = CM.chunks[kf].solid;
        r.lejosVuelve = !CM.chunks[kf].jobs && !CM.ready.length && !!m && m.geometry.attributes.position.count > 0;
        return r; })()`);
      comp('trozos que rehacer: el cercano, en el acto; el lejano, a un hilo de mallas, y vuelve dibujado', r.cercaYa && r.lejosAlHilo && r.lejosVuelve, JSON.stringify(r));
    }

    // ---------- Invernaderos (versión 11): bóvedas y cúpulas enteras de un clic, que se deshacen de una vez ----------
    {
      const c = {};
      for (let x = -12; x < 12; x++) for (let z = -12; z < 12; z++) c[x + ',0,' + z] = PIEDRA;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(10);
      const r = await ev(`(() => { const g = __mcrf, w = g.world, G = GH11.finishes[1], x = ${o.ox}, y = ${o.oy + 1}, z = ${o.oz - 8};
        const count = (pred) => { let n = 0; for (let a = x - 6; a <= x + 6; a++) for (let b = y; b < y + 6; b++) for (let e = z - 2; e <= z + 10; e++) if (pred(w.get(a, b, e))) n++; return n; };
        const isGh = (id) => !!BLOCKS[id].greenhouse;
        g.player.pos.set(x + 0.5, y + 8, z - 4);
        g.lastDir = { x: 0, y: 0, z: 1 };
        const dome = BLOCKS[G.domes[1]].kit, cells = dome.cells(x, y, z, 2);
        g.placeKit(dome, x, y, z);
        const puestas = count(isGh), bien = cells.every(([a, b, e, id]) => w.get(a, b, e) === id);
        // La cúpula de 7: el borde de delante donde se apunta, el centro 3 más allá; simétrica (misma pieza girada en cada lado).
        const sim = cells.length && w.get(x, y, z) !== 0 && BLOCKS[w.get(x, y, z)].kitPiece;
        g.undo();
        const tras = count(isGh);
        g.lastDir = { x: 0, y: 0, z: -1 };
        const vault = BLOCKS[G.vaults[0]].kit;
        g.placeKit(vault, x - 2, y, z + 2);
        const boveda = count(isGh);
        g.undo();
        const trasB = count(isGh);
        // Media cúpula de pizarra de 7: la mitad de las piezas de la entera (con la fila del centro), y se deshace igual.
        const isDome = (id) => !!BLOCKS[id].dome, m = DOME11.mats[0], hk = BLOCKS[m.halves[1]].kit, fk = BLOCKS[m.domes[1]].kit;
        g.lastDir = { x: 0, y: 0, z: 1 };
        g.placeKit(hk, x, y, z + 3);
        const media = count(isDome), mitad = hk.cells(0, 0, 0, 2).length, entera = fk.cells(0, 0, 0, 2).length;
        // Pintar la media cúpula: agachado, todo su exterior y nada de dentro; luego, un clic por dentro: solo esa pieza.
        const paint = BLOCKS.findIndex((d) => d && d.paint && d.paint.kind === 'wall' && !d.paint.big);
        const hc = hk.cells(x, y, z + 3, 2), [a0, b0, c0, id0] = hc.find(([a, b, c, id, code]) => b === y && SHAPES.at(code)[1] > 0);
        g.player.sneaking = true;
        g.paintDome({ x: a0, y: b0, z: c0, id: id0 }, paint, BLOCKS[paint], 4);
        g.player.sneaking = false;
        let fuera = 0, dentro = 0, sinPintar = 0;
        for (const [a, b, c, id, code] of hc) for (let f = 0; f < 6; f++) { const p = w.paintAt(a, b, c, f); if (domeSide(id, f, code) === 'out') { if (p) fuera++; else sinPintar++; } else if (p) dentro++; }
        g.paintDome({ x: a0, y: b0, z: c0, id: id0 }, paint, BLOCKS[paint], 5);
        let dentro1 = 0;
        for (const [a, b, c, id, code] of hc) for (let f = 0; f < 6; f++) if (domeSide(id, f, code) === 'in' && w.paintAt(a, b, c, f)) dentro1++;
        g.undo(); g.undo(); g.undo();
        return { piezas: cells.length, puestas, bien, sim: !!sim, tras, boveda, trasB, media, mitad, entera, trasM: count(isDome), fuera, dentro, sinPintar, dentro1 }; })()`);
      comp('invernaderos y cúpulas: la cúpula, la bóveda y la media cúpula se ponen enteras de un clic y se deshacen de una vez; la cúpula se pinta por fuera o por dentro', r.piezas > 20 && r.puestas === r.piezas && r.bien && r.sim && r.tras === 0 && r.boveda > 4 && r.trasB === 0 && r.media === r.mitad && r.mitad > r.entera / 2 && r.mitad < r.entera && r.trasM === 0 && r.fuera > 100 && r.dentro === 0 && r.sinPintar === 0 && r.dentro1 > 0 && r.dentro1 <= 3, JSON.stringify(r));
    }

    // ---------- Tambores, chaflanes, cúpulas para pintar y cúpula grande (versión 11) ----------
    {
      const c = {};
      for (let x = -20; x < 20; x++) for (let z = -20; z < 20; z++) c[x + ',0,' + z] = PIEDRA;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(10);
      const r = await ev(`(() => { const g = __mcrf, w = g.world, x = ${o.ox}, y = ${o.oy + 1}, z = ${o.oz - 16};
        const sill = CH11.mats.find((m) => m.name === 'Sillería');
        g.player.pos.set(x + 0.5, y + 14, z - 6);
        g.lastDir = { x: 0, y: 0, z: 1 };
        // Tambor de 8 (par) con la sillería a la derecha en la barra: anillo de bloques enteros y chaflanes.
        g.hotbar[g.slot] = CH11.drums[5]; g.hotbar[(g.slot + 1) % g.hotbar.length] = sill.mat;
        g.placeKit(BLOCKS[CH11.drums[5]].kit, x, y, z);
        let enteros = 0, chaflanes = 0;
        for (let a = x - 8; a <= x + 8; a++) for (let e = z - 2; e <= z + 10; e++) { const id = w.get(a, y, e); if (id === sill.mat) enteros++; else if (id >= sill.block && id < sill.block + 4) chaflanes++; }
        // La cúpula semiesférica de 8 encima: su borde (las piezas de abajo) cae sobre el anillo.
        const kit = BLOCKS[DOME12.sets[0].full[5]].kit, dc = kit.cells(x, y + 1, z, 2);
        const ring = new Set(); for (let a = x - 8; a <= x + 8; a++) for (let e = z - 2; e <= z + 10; e++) { const id = w.get(a, y, e); if (id) ring.add(a + ',' + e); }
        const sobre = dc.filter(([a, b, e]) => b === y + 1 && ring.has(a + ',' + e)).length;
        g.undo();
        // Cúpula grande de pizarra (12 x 12, semiesférica, suave), y se deshace de una vez.
        const slate = ROOF8.find((q) => q.name === 'pizarra').mat;
        g.hotbar[g.slot] = slate;
        g.sel.a = [x - 6, y, z]; g.sel.b = [x + 5, y, z + 11];
        g.buildDome({ prof: 'semi', plan: 'round', smooth: true });
        const fam = g.familyOf(slate);
        let piezas = 0, escaleras = 0, losas = 0;
        for (let a = x - 6; a <= x + 5; a++) for (let b = y; b < y + 8; b++) for (let e = z; e <= z + 11; e++) { const id = w.get(a, b, e); if (!id) continue; piezas++; if (BLOCKS[id].stair) escaleras++; if (BLOCKS[id].slab) losas++; }
        g.undo();
        let tras = 0; for (let a = x - 6; a <= x + 5; a++) for (let b = y; b < y + 8; b++) for (let e = z; e <= z + 11; e++) if (w.get(a, b, e)) tras++;
        return { enteros, chaflanes, sobre, piezas, escaleras, losas, tras, fam: !!fam }; })()`);
      comp('tambor octogonal de un clic (bloques y chaflanes del material de la barra), con la cúpula del mismo ancho encima; cúpula grande con escaleras y losas, que se deshace de una vez',
        r.enteros >= 8 && r.chaflanes === 8 && r.sobre > 10 && r.fam && r.piezas > 80 && r.escaleras > 0 && r.losas > 0 && r.tras === 0, JSON.stringify(r));
    }

    // ---------- Formas guardadas aparte (versión 11): las piezas de cúpula y bóveda guardan su forma en World.shape ----------
    {
      const c = {};
      for (let x = -20; x < 20; x++) for (let z = -20; z < 20; z++) c[x + ',0,' + z] = PIEDRA;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(10);
      const r = await ev(`(() => { const g = __mcrf, w = g.world, x = ${o.ox}, y = ${o.oy + 1}, z = ${o.oz - 14};
        g.player.pos.set(x + 0.5, y + 14, z - 6);
        g.lastDir = { x: 0, y: 0, z: 1 };
        const G = GH11.finishes[0], kit = BLOCKS[G.domes[1]].kit, cells = kit.cells(x, y, z, 2);
        g.placeKit(kit, x, y, z);
        const formas = cells.filter(([a, b, e, id, code]) => w.shape.get(g.cellKey(a, b, e)) === code).length;
        // Las cajas de cada pieza son las de su forma (no un bloque entero).
        const [a0, b0, e0, id0, code0] = cells.find((q) => SHAPES.boxes(q[4]).length > 2);
        const cajas = w.shapeBoxes(a0, b0, e0, id0) === SHAPES.boxes(code0);
        // Se guarda con la partida.
        const meta = g.worldMeta('prueba'), guardadas = meta.shape.length / 2;
        // Romper una a mano y deshacer: vuelve con su forma.
        g.handAction(() => g.setBlock(a0, b0, e0, 0));
        const rota = w.shape.has(g.cellKey(a0, b0, e0));
        g.undo();
        const vuelve = w.get(a0, b0, e0) === id0 && w.shape.get(g.cellKey(a0, b0, e0)) === code0;
        // Copiar, girar 90° y pegar al lado: las mismas piezas, con las formas giradas.
        g.sel.a = [x - 4, y, z]; g.sel.b = [x + 4, y + 4, z + 8];
        g.buildKey('KeyC'); g.buildKey('KeyO');
        const cb = g.clipboard, n0 = w.shape.size;
        g.pasteClipboard(x - 4, y, z + 12);
        let giradas = 0;
        for (const [i, sc] of cb.shape) {
          const lx = i % cb.sx, lz = Math.floor(i / cb.sx) % cb.sz, ly = Math.floor(i / (cb.sx * cb.sz));
          if (w.shape.get(g.cellKey(x - 4 + lx, y + ly, z + 12 + lz)) === sc) giradas++;
        }
        const pegadas = w.shape.size - n0;
        g.undo(); g.undo();
        return { piezas: cells.length, formas, cajas, guardadas, rota, vuelve, copiadas: cb.shape.length, pegadas, giradas, giro: SHAPES.rot(code0) !== code0, quedan: w.shape.size }; })()`);
      comp('formas aparte: las piezas de la cúpula guardan su forma, se dibujan con ella, se guardan, vuelven al deshacer y se copian y giran',
        r.formas === r.piezas && r.cajas && r.guardadas === r.piezas && !r.rota && r.vuelve && r.copiadas === r.piezas && r.pegadas === r.piezas && r.giradas === r.piezas && r.giro && r.quedan === 0, JSON.stringify(r));
    }

    // ---------- Estilo andalusí (versión 11): arcos de un clic, acequia y alcorque ----------
    {
      const c = {};
      for (let x = -20; x < 20; x++) for (let z = -20; z < 20; z++) c[x + ',0,' + z] = PIEDRA;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(10);
      const r = await ev(`(() => { const g = __mcrf, w = g.world, x = ${o.ox - 6}, y = ${o.oy + 1}, z = ${o.oz - 10};
        const id = (n) => BLOCKS.findIndex((d) => d && d.name === n);
        g.player.pos.set(x + 2.5, y + 1, z + 8);
        // Arco de herradura de 5, mirando a -z (a lo largo de x) y a +x (a lo largo de z): mismas piezas, formas giradas.
        const kit = BLOCKS[id('Arco de herradura califal de piedra (5 de ancho)')].kit;
        g.lastDir = { x: 0, y: 0, z: -1 };
        g.placeKit(kit, x, y, z);
        const a = kit.cells(x, y, z, 0), puestas = a.filter(([p, q, e, i, code]) => w.get(p, q, e) === i && w.shape.get(g.cellKey(p, q, e)) === code).length;
        // Hueco abajo en el centro (por donde se pasa) y muro arriba.
        const hueco = !w.get(x + 2, y, z), arriba = !!w.get(x + 2, y + 5, z);
        // Cada pieza, al girarla 4 veces, vuelve a su forma.
        const vuelta = a.every((q) => SHAPES.rot(SHAPES.rot(SHAPES.rot(SHAPES.rot(q[4])))) === q[4]);
        // Puesto a lo largo de z: las mismas formas que las de x giradas (el arco es simétrico).
        const b = kit.cells(x + 10, y, z, 1), giradas = b.every((q, k) => SHAPES.boxes(q[4]).length === SHAPES.boxes(a[k][4]).length);
        g.undo();
        // Acequia: recta sola; con vecinas a los lados, en cruz.
        const aq = id('Acequia de piedra');
        g.setBlock(x, y, z + 4, aq);
        const sola = w.shapeBoxes(x, y, z + 4, aq).length;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.setBlock(x + dx, y, z + 4 + dz, aq);
        const cruz = w.shapeBoxes(x, y, z + 4, aq).length;
        const pinta = canPaint(aq) && g.applyPaint([[x, y, z + 4, 2, PV.make(BLOCKS.findIndex((d) => d && d.name === 'Empedrado granadino'), 0, 0)]]) === 1 && !!w.paintAt(x, y, z + 4, 2);
        return { pinta, piezas: a.length, puestas, hueco, arriba, vuelta, giradas, sola, cruz, naranjo: id('Alcorque con naranjo') > 0, pestana: INVENTORY_TABS.some((t) => t.name === 'Andalusí') }; })()`);
      comp('estilo andalusí: el arco se pone entero con su forma (hueco abajo, muro arriba), gira bien; la acequia sigue a sus vecinas; alcorque con naranjo',
        r.puestas === r.piezas && r.piezas > 20 && r.hueco && r.arriba && r.vuelta && r.giradas && r.sola === 7 && r.cruz === 5 && r.naranjo && !r.pestana && r.pinta, JSON.stringify(r));
    }

    // ---------- Curvas (versión 12): torre, arco, bóveda y escalera de caracol con la herramienta ----------
    {
      const c = {};
      for (let x = -24; x < 24; x++) for (let z = -24; z < 24; z++) c[x + ',0,' + z] = PIEDRA;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(10);
      const r = await ev(`(() => { const g = __mcrf, w = g.world, X = ${o.ox}, Y = ${o.oy + 1}, Z = ${o.oz};
        const sill = BLOCKS.findIndex((d) => d && d.name === 'Sillería' && d.shape === 'cube'), piece = CURVE12.pieces.get(sill);
        g.player.pos.set(X + 0.5, Y + 20, Z + 20); g.hotbar[g.slot] = sill; g.lastDir = { x: 0, y: 0, z: -1 };
        const cs = { th: 1, part: 'full', arch: 0, vault: 1 };
        const count = () => { let n = 0; for (const [k] of w.shape) if (w.data[k] === piece) n++; return n; };
        const run = (kind, a, b) => { g.sel.a = a; g.sel.b = b; g.curveTool(kind, cs); return count(); };
        const torre = run('tower', [X - 20, Y, Z - 20], [X - 12, Y + 3, Z - 12]);
        const arco = run('arch', [X - 8, Y, Z - 20], [X - 4, Y + 4, Z - 20]) - torre;
        const boveda = run('vault', [X, Y + 3, Z - 20], [X + 4, Y + 3, Z - 14]) - torre - arco;
        const total = run('spiral', [X + 10, Y, Z - 20], [X + 14, Y + 7, Z - 16]), caracol = total - torre - arco - boveda;
        // Las piezas, con su forma (no un bloque entero).
        let formas = 0; for (const [k, code] of w.shape) if (w.data[k] === piece && SHAPES.boxes(code).length) formas++;
        // Al girar 4 veces vuelve cada forma; la bóveda de 5 x 7 pasa por la de 7 x 5 y la escalera por los cuatro giros.
        let vuelta = true; for (const [, code] of w.shape) { let q = code; for (let i = 0; i < 4; i++) q = SHAPES.rot(q); if (q !== code) vuelta = false; }
        const bv = [...w.shape.values()].find((q) => Math.floor(q / 65536) === CURVE12.vault(1, 5, 7)), otra = Math.floor(SHAPES.rot(bv) / 65536) === CURVE12.vault(1, 7, 5);
        for (let i = 0; i < 4; i++) g.undo();
        return { torre, arco, boveda, caracol, formas, total, vuelta, otra, quedan: w.shape.size }; })()`);
      comp('curvas: torre, arco, bóveda y escalera de caracol se hacen con su forma, giran bien y se deshacen',
        r.torre > 20 && r.arco > 3 && r.boveda > 20 && r.caracol > 20 && r.formas === r.total && r.vuelta && r.otra && r.quedan === 0, JSON.stringify(r));
    }

    // ---------- Laberinto y chimenea de salón (versión 12) ----------
    {
      const c = {};
      for (let x = -20; x < 20; x++) for (let z = -20; z < 20; z++) c[x + ',0,' + z] = PIEDRA;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(10);
      const r = await ev(`(() => { const g = __mcrf, w = g.world, X = ${o.ox - 15}, Y = ${o.oy + 1}, Z = ${o.oz - 15};
        const boj = BLOCKS.findIndex((d) => d && d.name === 'Seto de boj');
        g.player.pos.set(X + 30, Y + 10, Z + 30); g.hotbar[g.slot] = boj;
        g.sel.a = [X, Y, Z]; g.sel.b = [X + 14, Y, Z + 12];
        g.mazeTool();
        // De la entrada (x = 1, z = 0) se llega a la salida (x = W - 2, z = L - 1) por pasillos libres.
        const W = 15, L = 13, free = (x, z) => x >= 0 && z >= 0 && x < W && z < L && w.get(X + x, Y, Z + z) !== boj;
        const seen = new Set(['1,0']), q = [[1, 0]];
        while (q.length) { const [x, z] = q.shift(); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (x + dx) + ',' + (z + dz); if (!seen.has(k) && free(x + dx, z + dz)) { seen.add(k); q.push([x + dx, z + dz]); } } }
        const salida = seen.has((W - 2) + ',' + (L - 1));
        let muros = 0; for (let x = 0; x < W; x++) for (let z = 0; z < L; z++) if (!free(x, z)) muros++;
        g.undo();
        // Con el camino de 2 de ancho (selección de 16 x 13: 5 x 4 casillas, 16 x 13): también sale, y ninguna fila de pasillo
        // queda de 1 (la entrada, dos huecos seguidos).
        g.mazeWidth = 2; g.sel.b = [X + 15, Y, Z + 12]; g.mazeTool(); g.mazeWidth = 1;
        const W2 = 16, L2 = 13, free2 = (x, z) => x >= 0 && z >= 0 && x < W2 && z < L2 && w.get(X + x, Y, Z + z) !== boj;
        const seen2 = new Set(['1,0']), q2 = [[1, 0]];
        while (q2.length) { const [x, z] = q2.shift(); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (x + dx) + ',' + (z + dz); if (!seen2.has(k) && free2(x + dx, z + dz)) { seen2.add(k); q2.push([x + dx, z + dz]); } } }
        const salida2 = seen2.has((W2 - 2) + ',' + (L2 - 1)) && seen2.has((W2 - 3) + ',' + (L2 - 1)), entrada2 = free2(1, 0) && free2(2, 0) && !free2(3, 0);
        g.undo();
        // Chimenea de salón: encendida alumbra; clic derecho la apaga y otra vez la enciende.
        const fp = BLOCKS.findIndex((d) => d && d.name === 'Chimenea de salón de mármol');
        g.setBlock(X + 3, Y, Z + 3, fp);
        const luz = BLOCKS[fp].light > 0;
        g.target = { x: X + 3, y: Y, z: Z + 3, id: fp, n: [0, 0, 1] }; g.player.sneaking = false; g.hotbar[g.slot] = 0;
        g.interact(g.target); const apagada = w.get(X + 3, Y, Z + 3) === fp + 1;
        g.target.id = fp + 1; g.interact(g.target); const encendida = w.get(X + 3, Y, Z + 3) === fp;
        return { salida, muros, salida2, entrada2, luz, apagada, encendida }; })()`);
      comp('versión 12: el laberinto siempre tiene salida (también con el camino de 2 de ancho); la chimenea de salón se apaga y se enciende con clic derecho', r.salida && r.muros > 60 && r.salida2 && r.entrada2 && r.luz && r.apagada && r.encendida, JSON.stringify(r));
    }

    // ---------- Columnas pintables (versión 12): la columna entera de un clic; agachado, la apilada, no la cúpula de al lado ----------
    {
      const c = {};
      for (let x = -12; x < 12; x++) for (let z = -12; z < 12; z++) c[x + ',0,' + z] = PIEDRA;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(10);
      const r = await ev(`(() => { const g = __mcrf, w = g.world, X = ${o.ox}, Y = ${o.oy + 1}, Z = ${o.oz};
        const id = (n) => BLOCKS.findIndex((d) => d && d.name === n);
        const col = id('Columna dórica'), paint = id('Revestimiento de oro');
        for (let y = 0; y < 3; y++) g.setBlock(X, Y + y, Z, col);
        g.lastDir = { x: 0, y: 0, z: -1 };
        g.placeKit(BLOCKS[id('Cúpula semiesférica de 5')].kit, X + 1, Y, Z + 2);
        g.player.sneaking = true;
        g.paintFace({ x: X, y: Y + 1, z: Z, id: col, n: [0, 0, 1] }, paint, BLOCKS[paint]);
        g.player.sneaking = false;
        let tramos = 0; for (let y = 0; y < 3; y++) if ([0, 1, 4, 5, 2].every((f) => w.paintAt(X, Y + y, Z, f))) tramos++;
        let cupula = 0; for (const [k] of w.shape) for (let f = 0; f < 6; f++) if (w.paint.get(k * 6 + f)) cupula++;
        return { pintable: canPaint(col), tramos, cupula }; })()`);
      comp('columnas pintables: agachado se pinta la columna apilada entera (todos sus lados y arriba) y no la cúpula de al lado', r.pintable && r.tramos === 3 && r.cupula === 0, JSON.stringify(r));
    }

    // ---------- Conductos de chimenea (versión 12): se unen, codos curvos y el humo va hacia la salida ----------
    {
      const c = {};
      for (let x = -12; x < 12; x++) for (let z = -12; z < 12; z++) c[x + ',0,' + z] = PIEDRA;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(10);
      const r = await ev(`(() => { const g = __mcrf, w = g.world, X = ${o.ox}, Y = ${o.oy + 1}, Z = ${o.oz}, get = (a, b, c) => w.get(a, b, c);
        const D = BLOCKS.findIndex((d) => d && d.name === 'Conducto de chimenea de ladrillo');
        const cap = BLOCKS.findIndex((d) => d && d.name === 'Remate de chimenea de tejadillo (ladrillo)');
        const cells = [[0, 0, 0, B.CAMPFIRE], [0, 1, 0, D], [1, 1, 0, D], [2, 1, 0, D], [2, 2, 0, D], [-1, 1, 0, D], [-2, 1, 0, D], [2, 3, 0, cap]];
        g.bulk((p) => { for (const [x, y, z, i] of cells) p(X + x, Y + y, Z + z, i); });
        const m = (x, y) => FLUE12.maskAt(get, X + x, Y + y, Z);
        const codo = FLUE12.boxes(m(0, 1)).length, recto = FLUE12.boxes(48).length;
        return { abajo: m(0, 1), sube: m(2, 1), ruta: FLUE12.route(get, X, Y + 1, Z, -1), codo, recto }; })()`);
      comp('conductos de chimenea: se unen (tramo tumbado, codo sobre la hoguera, codo de subida) y el humo va hacia la rama que sale, no la ciega',
        r.abajo === (32 | 2 | 8) && r.sube === (8 | 16) && r.ruta === 1 && r.recto === 4 && r.codo > 4, JSON.stringify(r));
    }

    // ---------- Rueda en un bloque pintado (versión 12): pintura, bloque, pintura...; en otro sitio, otra vez la pintura ----------
    {
      const c = {};
      for (let x = -6; x < 6; x++) for (let z = -6; z < 6; z++) c[x + ',0,' + z] = PIEDRA;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(10);
      const r = await ev(`(() => { const g = __mcrf, X = ${o.ox}, Y = ${o.oy}, Z = ${o.oz};
        const paint = BLOCKS.findIndex((d) => d && d.name === 'Revestimiento de oro');
        g.player.sneaking = false;
        const at = (x) => { g.target = { x: X + x, y: Y, z: Z, id: g.world.get(X + x, Y, Z), n: [0, 1, 0] }; };
        for (const x of [0, 1]) { at(x); g.paintFace(g.target, paint, BLOCKS[paint]); }
        const out = [];
        at(0); for (let k = 0; k < 3; k++) { g.pickBlock(); out.push(g.hotbar[g.slot]); }
        at(1); g.pickBlock(); out.push(g.hotbar[g.slot]);
        return { out, paint, block: itemOf(g.world.get(X, Y, Z)) }; })()`);
      comp('rueda en un bloque pintado: el primer clic copia la pintura, el segundo el bloque, el tercero otra vez la pintura; en otro bloque, la pintura',
        JSON.stringify(r.out) === JSON.stringify([r.paint, r.block, r.paint, r.paint]) && r.paint !== r.block, JSON.stringify(r));
    }

    // ---------- Lo que se mueve (versión 12): agujas a la hora del juego, noria con agua sí y sin agua no, campana al tocarla ----------
    {
      const c = {};
      for (let x = -12; x < 12; x++) for (let z = -12; z < 12; z++) c[x + ',0,' + z] = PIEDRA;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(10);
      const X = o.ox, Y = o.oy + 1, Z = o.oz;
      await ev(`(() => { const g = __mcrf, id = (n) => BLOCKS.findIndex((d) => d && d.name === n && d.id === (d.item ?? d.id));
        const S = id('Piedra'), cells = [];
        for (let x = -8; x <= 8; x++) for (let y = 0; y < 8; y++) cells.push([x, y, -4, S]);
        for (let x = -7; x <= -1; x++) for (let z = -3; z <= -1; z++) cells.push([x, -1, z, B.WATER]);
        cells.push([-4, 3, -3, id('Noria de cangilones') + 2], [4, 3, -3, id('Rueda hidráulica de madera') + 2], [0, 5, -3, id('Reloj de pared') + 0], [0, 7, -2, id('Campana')]);
        g.bulk((p) => { for (const [x, y, z, i] of cells) p(${X} + x, ${Y} + y, ${Z} + z, i); });
        g.player.flying = true; g.player.pos.x = ${X}; g.player.pos.y = ${Y} + 3; g.player.pos.z = ${Z} + 4; g.emitScanT = 0; })()`);
      await juego.fotogramas(120);
      await ev(`__mcrf.movers.ring(${X}, ${Y} + 7, ${Z} - 2)`);
      await juego.fotogramas(30);
      const r = await ev(`(() => { const g = __mcrf, M = g.movers, at = (x, y, z) => M.items.get(g.cellKey(${X} + x, ${Y} + y, ${Z} + z));
        const noria = at(-4, 3, -3), wheel = at(4, 3, -3), clock = at(0, 5, -3), bell = at(0, 7, -2), h = (g.skyState().t * 24 + 6) % 24;
        return { n: M.items.size, noria: noria && +noria.speed.toFixed(2), seca: wheel && +wheel.speed.toFixed(2), hora: clock && Math.abs(clock.parts.hour.rotation.z - ((h % 12) / 12) * Math.PI * 2) < 0.05,
          campana: bell && bell.amp > 0.2 }; })()`);
      comp('lo que se mueve: la noria con agua gira y la rueda sin agua no, las agujas marcan la hora del juego y la campana se balancea al tocarla',
        r.n === 4 && r.noria > 0.05 && r.seca === 0 && r.hora && r.campana, JSON.stringify(r));
      // Con la misma pieza en la mano, clic encima: grande, mediano, pequeño y otra vez grande (en la capa de formas).
      const t = await ev(`(() => { const g = __mcrf, x = ${X} - 4, y = ${Y} + 3, z = ${Z} - 3, id = g.world.get(x, y, z), out = [];
        g.hotbar[g.slot] = itemOf(id); g.player.sneaking = false;
        for (let k = 0; k < 3; k++) { g.target = { x, y, z, id, n: [0, 0, 1] }; g.placeBlock(); out.push(g.movers.items.get(g.cellKey(x, y, z)).scale); }
        return { out, guardado: g.world.shape.get(g.cellKey(x, y, z)), sigue: g.world.get(x, y, z) === id }; })()`);
      comp('lo que se mueve: con la misma pieza en la mano, clic encima cambia de tamaño (mediano, pequeño, grande) sin poner otra',
        JSON.stringify(t.out) === '[0.65,0.4,1]' && t.guardado === 0 && t.sigue, JSON.stringify(t));
      // Reloj de torre de 2 x 2: clic derecho en una pieza enciende las cuatro; otro, las apaga.
      const L = await ev(`(() => { const g = __mcrf, w = g.world, id = BLOCKS.findIndex((d) => d && d.name === 'Reloj de torre de 2 × 2');
        const cells = BLOCKS[id].kit.cells(${X} + 6, ${Y} + 6, ${Z} - 3, 0);
        g.bulk((p) => { for (const [x, y, z, i] of cells) p(x, y, z, i); });
        const lit = () => cells.filter(([x, y, z]) => BLOCKS[w.get(x, y, z)].light === 11).length;
        const [x, y, z] = cells[3], hit = () => ({ x, y, z, id: w.get(x, y, z), n: [0, 0, 1] });
        g.interact(hit()); const on = lit(); g.interact(hit()); return { piezas: cells.length, on, off: lit() }; })()`);
      comp('reloj de torre: clic derecho enciende toda la esfera y otro la apaga', L.piezas === 4 && L.on === 4 && L.off === 0, JSON.stringify(L));
      // Con un reloj de torre en la mano, clic en el de 2 x 2 encendido: pasa a 3 x 3, encendido.
      const G = await ev(`(() => { const g = __mcrf, w = g.world, X = ${X} + 6, Y = ${Y} + 6, Z = ${Z} - 3;
        const two = BLOCKS.findIndex((d) => d && d.name === 'Reloj de torre de 2 × 2'), hit = { x: X, y: Y, z: Z, id: w.get(X, Y, Z), n: [0, 0, 1] };
        g.interact(hit);
        g.hotbar[g.slot] = two; g.player.sneaking = false; g.target = { x: X, y: Y, z: Z, id: w.get(X, Y, Z), n: [0, 0, 1] }; g.placeBlock();
        const d = BLOCKS[w.get(X, Y, Z)], cells = g.clockCells(X, Y, Z, d.towerClock);
        return { nombre: BLOCKS[d.towerClock].name, piezas: cells.length, luz: cells.filter(([x, y, z]) => BLOCKS[w.get(x, y, z)].light > 0).length }; })()`);
      comp('reloj de torre: con otro en la mano, clic pasa a la medida siguiente, encendido si lo estaba', G.nombre === 'Reloj de torre de 3 × 3' && G.piezas === 9 && G.luz === 9, JSON.stringify(G));
      // Campanadas: con el reloj de torre cerca, la campana da las tres (tres toques) y, a las tres y media, uno.
      await juego.fotogramas(40);
      const C = await ev(`(() => { const g = __mcrf, M = g.movers, bell = M.items.get(g.cellKey(${X}, ${Y} + 7, ${Z} - 2));
        M.lastHalf = undefined; M.chimes(14.9); M.chimes(15.02); const tres = bell.strokes;
        M.chimes(15.51); const media = bell.strokes; bell.strokes = 0; return { tres, media }; })()`);
      comp('campanadas: cerca de un reloj de torre, la campana da la hora (tres toques a las tres) y uno a las medias', C.tres === 3 && C.media === 1, JSON.stringify(C));
      // Reloj de pie: con otro en la mano, clic encima, pasa a ser alto (caja abajo y capitel con la esfera arriba).
      const A = await ev(`(() => { const g = __mcrf, w = g.world, gf = BLOCKS.findIndex((d) => d && d.name === 'Reloj de pie' && d.id === d.item);
        const x = ${X} + 6, y = ${Y}, z = ${Z} + 2;
        g.bulk((p) => p(x, y, z, gf + 2));
        g.hotbar[g.slot] = gf; g.player.sneaking = false; g.target = { x, y, z, id: gf + 2, n: [0, 1, 0] }; g.placeBlock();
        const lo = BLOCKS[w.get(x, y, z)], up = BLOCKS[w.get(x, y + 1, z)];
        return { abajo: !!lo.tallClockLower, arriba: up.mover && up.mover.kind, item: up.item === gf && lo.item === gf }; })()`);
      comp('reloj de pie: con otro en la mano, clic encima lo hace alto (caja y capitel con la esfera), y da el reloj de pie al romperlo',
        A.abajo && A.arriba === 'clock' && A.item, JSON.stringify(A));
      // Reloj de pared: con otro en la mano, clic en él, pasa a ser grande (esfera arriba y caja del péndulo debajo).
      const W = await ev(`(() => { const g = __mcrf, w = g.world, wc = BLOCKS.findIndex((d) => d && d.name === 'Reloj de pared' && d.id === d.item);
        const x = ${X} + 2, y = ${Y} + 4, z = ${Z} - 3;
        g.bulk((p) => p(x, y, z, wc + 0));
        g.hotbar[g.slot] = wc; g.player.sneaking = false; g.target = { x, y, z, id: wc, n: [0, 0, 1] }; g.placeBlock();
        const up = BLOCKS[w.get(x, y, z)], lo = BLOCKS[w.get(x, y - 1, z)];
        return { arriba: !!up.wallClockUpper && up.mover.kind, abajo: lo.mover && lo.mover.kind, item: up.item === wc && lo.item === wc }; })()`);
      comp('reloj de pared: con otro en la mano, clic en él lo hace grande (esfera arriba y péndulo debajo)', W.arriba === 'clock' && W.abajo === 'pendulum' && W.item, JSON.stringify(W));
    }

    // ---------- Buscador del menú (versión 12): sin plurales, por grupo, y lo que empieza por lo buscado, primero ----------
    {
      // (La rejilla se llena por tandas en varios fotogramas: se espera a que acabe.)
      const r = await ev(`(async () => { const g = __mcrf, q = document.getElementById('invSearch'), names = () => [...document.getElementById('invGrid').children].map((c) => c.title);
        const lleno = () => new Promise((ok) => { const f = () => (g.invFilling ? requestAnimationFrame(f) : ok()); f(); });
        g.openInventory(); q.value = 'relojes'; g.showInvTab(g.invTab); await lleno(); const a = names();
        q.value = 'chimeneas'; g.showInvTab(g.invTab); await lleno(); const b = names(); g.closeInventory();
        return { relojes: a.length, torre: a.includes('Reloj de torre de 3 × 3'), primero: a[0], chimeneas: b.includes('Remate de chimenea de tejadillo (ladrillo)') }; })()`);
      comp('buscador del menú: «relojes» encuentra los relojes (primero los que empiezan así) y «chimeneas», lo de su grupo',
        r.relojes >= 6 && r.torre && /^Reloj/.test(r.primero) && r.chimeneas, JSON.stringify(r));
    }

    // ---------- Tercera tanda (versión 12): rastrillo, barca, corriente, farolas y velas, muela, noria que vierte, empujón ----------
    {
      const c = {};
      for (let x = -14; x < 14; x++) for (let z = -14; z < 14; z++) c[x + ',0,' + z] = PIEDRA;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(10);
      const X = o.ox, Y = o.oy + 1, Z = o.oz;
      const r = await ev(`(async () => { const g = __mcrf, w = g.world, wait = async (n) => { for (let i = 0; i < n; i++) await new Promise((ok) => requestAnimationFrame(ok)); };
        const id = (n) => BLOCKS.findIndex((d) => d && d.name === n && d.id === (d.item ?? d.id)), S = id('Piedra'), out = {};
        g.playing = true; g.player.flying = true; g.player.pos.set(${X}, ${Y} + 2, ${Z} + 6);
        // Rastrillo de 2 x 2 en un hueco, con su torno: se abre (atravesable) y, al bajar, se cierra.
        g.bulk((p) => { for (let x = -3; x <= 0; x++) for (let y = 0; y < 3; y++) p(${X} + x, ${Y} + y, ${Z} - 6, (x === -2 || x === -1) && y < 2 ? id('Rastrillo') : S); p(${X} + 1, ${Y} + 1, ${Z} - 5, id('Torno de rastrillo') + 2); });
        const hitT = () => ({ x: ${X} + 1, y: ${Y} + 1, z: ${Z} - 5, id: w.get(${X} + 1, ${Y} + 1, ${Z} - 5), n: [0, 0, 1] });
        g.interact(hitT()); out.abierto = !BLOCKS[w.get(${X} - 2, ${Y}, ${Z} - 6)].solid;
        await wait(10); g.interact(hitT()); await wait(220); out.cerrado = !!BLOCKS[w.get(${X} - 2, ${Y}, ${Z} - 6)].solid;
        // Farolas: de día apagadas y de noche encendidas.
        g.bulk((p) => p(${X} + 4, ${Y}, ${Z} + 2, id('Farola')));
        g.time.mode = 'dia'; g.emitScanT = 0; await wait(15); out.dia = BLOCKS[w.get(${X} + 4, ${Y}, ${Z} + 2)].light;
        g.time.mode = 'atardecer'; g.emitScanT = 0; await wait(15); out.atardecer = BLOCKS[w.get(${X} + 4, ${Y}, ${Z} + 2)].light; g.time.mode = 'dia'; g.emitScanT = 0; await wait(15);
        g.time.mode = 'noche'; g.emitScanT = 0; await wait(15); out.noche = BLOCKS[w.get(${X} + 4, ${Y}, ${Z} + 2)].light;
        g.time.mode = 'dia'; g.emitScanT = 0; await wait(15);
        // Vela al aire libre con tormenta: se apaga; clic derecho, se enciende.
        g.bulk((p) => p(${X} + 6, ${Y}, ${Z} + 2, id('Vela blanco')));
        g.weather.mode = 'tormenta'; g.weather.raining = true; g.weather.intensity = 1;
        for (let k = 0; k < 40 && BLOCKS[w.get(${X} + 6, ${Y}, ${Z} + 2)].light; k++) { g.emitScanT = 0; await wait(3); }
        out.vela = BLOCKS[w.get(${X} + 6, ${Y}, ${Z} + 2)].light;
        g.weather.mode = 'despejado'; g.weather.raining = false; g.weather.intensity = 0;
        g.interact({ x: ${X} + 6, y: ${Y}, z: ${Z} + 2, id: w.get(${X} + 6, ${Y}, ${Z} + 2), n: [0, 1, 0] }); out.velaOtraVez = BLOCKS[w.get(${X} + 6, ${Y}, ${Z} + 2)].light;
        // Barca: en un estanque, se sube, avanza con W y, al bajarse, vuelve a ser un bloque.
        g.bulk((p) => { for (let x = 4; x < 12; x++) for (let z = -12; z < -4; z++) p(${X} + x, ${Y} - 1, ${Z} + z, B.WATER); p(${X} + 8, ${Y} - 1, ${Z} - 5, id('Barca de remos')); });
        g.player.flying = false; g.interact({ x: ${X} + 8, y: ${Y} - 1, z: ${Z} - 5, id: w.get(${X} + 8, ${Y} - 1, ${Z} - 5), n: [0, 1, 0] });
        out.subido = g.boats.busy; const z0 = g.boats.active && g.boats.active.z;
        g.keys.KeyW = true; await wait(40); g.keys.KeyW = false; out.avanza = g.boats.active ? +(z0 - g.boats.active.z).toFixed(2) : 0;
        g.keys.ShiftLeft = true; await wait(5); g.keys.ShiftLeft = false; await wait(2);
        let barcas = 0; for (let x = 4; x < 12; x++) for (let z = -12; z < -4; z++) if (BLOCKS[w.get(${X} + x, ${Y} - 1, ${Z} + z)].boat) barcas++;
        out.bajado = !g.boats.busy && barcas === 1;
        // Corriente: agua que corre, el jugador dentro, se lo lleva.
        g.setBlock(${X} - 10, ${Y}, ${Z} + 8, B.WATER); await wait(150);
        g.player.flying = false; g.player.pos.set(${X} - 10 + 3.5, ${Y}, ${Z} + 8.5); g.player.vel.set(0, 0, 0); await wait(30);
        out.corriente = +(g.player.pos.x - (${X} - 10 + 3.5)).toFixed(2);
        g.playing = false;
        return out; })()`);
      comp('rastrillo: el torno lo abre (se pasa) y lo cierra al bajar', r.abierto && r.cerrado, JSON.stringify(r));
      comp('farolas: apagadas de día y encendidas al atardecer y de noche, solas', r.dia === 0 && r.atardecer === 15 && r.noche === 15, JSON.stringify(r));
      comp('velas: al aire libre, la tormenta las apaga; clic derecho las enciende', r.vela === 0 && r.velaOtraVez > 0, JSON.stringify(r));
      comp('barca: te subes, avanza con W y, al bajarte, vuelve a ser un bloque', r.subido && r.avanza > 0.3 && r.bajado, JSON.stringify(r));
      comp('agua que corre: la corriente arrastra al jugador', r.corriente > 0.5, JSON.stringify(r));
    }

    // ---------- Molinos (versión 12): la muela gira con la noria al lado, la noria vierte en la acequia, las aspas empujan ----------
    {
      const c = {};
      for (let x = -12; x < 12; x++) for (let z = -12; z < 12; z++) c[x + ',0,' + z] = PIEDRA;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(10);
      const X = o.ox, Y = o.oy + 1, Z = o.oz;
      await ev(`(() => { const g = __mcrf, id = (n) => BLOCKS.findIndex((d) => d && d.name === n && d.id === (d.item ?? d.id)), S = id('Piedra'), AQ = BLOCKS.findIndex((d) => d && d.acequia), L = [];
        for (let x = -8; x < 8; x++) for (let y = 0; y < 9; y++) L.push([x, y, -8, S]);
        for (let x = -6; x < 1; x++) for (let z = -7; z < -4; z++) L.push([x, 0, z, B.WATER]);
        L.push([-3, 4, -7, id('Noria de cangilones') + 2]);
        for (let y = 0; y < 7; y++) L.push([-3, y, -4, S]); L.push([-3, 7, -4, AQ]);
        L.push([5, 5, -7, id('Aspas de molino') + 2], [4, 0, -3, id('Piedra de molino')]);
        g.bulk((p) => { for (const [x, y, z, i] of L) p(${X} + x, ${Y} + y, ${Z} + z, i); });
        g.player.flying = true; g.player.pos.set(${X}, ${Y} + 3, ${Z} + 4); })()`);
      await juego.fotogramas(220);
      const r = await ev(`(() => { const g = __mcrf, M = g.movers, at = (x, y, z) => M.items.get(g.cellKey(${X} + x, ${Y} + y, ${Z} + z));
        const muela = at(4, 0, -3), aspas = at(5, 5, -7);
        // Mete al jugador en el disco de las aspas (delante del eje) y mira si sale empujado hacia delante.
        const pz = aspas.root.position.z - 0.05; g.player.pos.set(${X} + 5.5, ${Y} + 5, pz); M.push(aspas, g.player.pos);
        return { muela: +muela.speed.toFixed(2), acequia: g.world.wetAt(${X} - 3, ${Y} + 7, ${Z} - 4), empujado: +(g.player.pos.z - pz).toFixed(2) }; })()`);
      comp('molinos: la muela gira con aspas o noria cerca, la noria vierte en la acequia de al lado y las aspas empujan hacia fuera',
        r.muela > 0.3 && r.acequia > 0 && r.empujado > 0.5, JSON.stringify(r));
    }

    // ---------- Balcones y acueducto (versión 12) ----------
    {
      const c = {};
      for (let x = -12; x < 12; x++) for (let z = -16; z < 8; z++) c[x + ',0,' + z] = PIEDRA;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(10);
      const r = await ev(`(async () => { const g = __mcrf, w = g.world, wait = async (n) => { for (let i = 0; i < n; i++) await new Promise((ok) => requestAnimationFrame(ok)); };
        const id = (n) => BLOCKS.findIndex((d) => d && d.name === n && d.id === (d.item ?? d.id)), C = id('Piedra'), X = ${o.ox}, Y = ${o.oy} + 4, Z = ${o.oz} - 10, out = {};
        g.bulk((p) => { for (let x = -4; x < 4; x++) for (let y = -3; y < 8; y++) p(X + x, Y + y, Z, C); });
        g.hotbar[g.slot] = id('Mirador acristalado blanco'); g.player.sneaking = false; g.lastDir = { x: 0, y: 0, z: -1 };
        g.target = { x: X, y: Y, z: Z, id: C, n: [0, 0, 1] }; g.placeBlock();
        const k = (y) => BLOCKS[w.get(X, y, Z + 1)].balconyKind || '-';
        g.setBlock(X, Y, Z, B.AIR); g.setBlock(X, Y + 1, Z, B.AIR); await wait(3);
        out.sigue = k(Y) + '/' + k(Y + 1);
        g.playing = true; g.player.flying = false; g.player.pos.set(X + 0.5, Y + 0.6, Z + 1.4); g.player.vel.set(0, 0, 0); await wait(30); g.playing = false;
        out.pie = +(g.player.pos.y - Y).toFixed(2);
        g.target = { x: X, y: Y + 1, z: Z + 1, id: w.get(X, Y + 1, Z + 1), n: [0, 1, 0] }; g.placeBlock();
        out.pisos = [0, 1, 2].map((q) => k(Y + q)).join('/');
        g.target = { x: X, y: Y, z: Z + 1, id: w.get(X, Y, Z + 1), n: [1, 0, 0] }; g.placeBlock();
        out.lado = BLOCKS[w.get(X + 1, Y, Z + 1)].balconyKind + '/' + BLOCKS[w.get(X + 1, Y + 1, Z + 1)].balconyKind;
        // Acueducto: dos tramos, el agua corre por las acequias de arriba y se pinta entero.
        const kit = BLOCKS[id('Tramo de acueducto')].kit, A = ${o.oz} + 4;
        g.lastDir = { x: 0, y: 0, z: -1 }; g.placeKit(kit, X - 6, ${o.oy} + 1, A); g.placeKit(kit, X - 3, ${o.oy} + 1, A);
        g.setFluid(X - 6, ${o.oy} + 8, A, B.WATER); await wait(90);
        let wet = 0; for (let x = -6; x < 0; x++) if (w.wetAt(X + x, ${o.oy} + 8, A)) wet++;
        out.acequias = wet;
        g.player.sneaking = true; g.paintFace({ x: X - 6, y: ${o.oy} + 2, z: A, id: w.get(X - 6, ${o.oy} + 2, A), n: [0, 0, 1] }, id('Pintura pompeyana'), BLOCKS[id('Pintura pompeyana')]); g.player.sneaking = false;
        let p = 0; for (let x = -6; x < 0; x++) for (let y = 1; y < 8; y++) if ([0, 1, 2, 3, 4, 5].some((f) => w.paintAt(X + x, ${o.oy} + y, A, f))) p++;
        out.pintado = p;
        return out; })()`);
      comp('balcón: se sostiene al abrir la pared de detrás, se puede estar dentro, crece un piso con clic encima y otro al lado con clic en el lateral',
        r.sigue === 'lower/upper' && r.pie < 0.2 && r.pie > 0 && r.pisos === 'lower/upper/upper' && r.lado === 'lower/upper', JSON.stringify(r));
      comp('acueducto: el agua corre por las acequias de arriba de un tramo a otro y se pinta entero agachado', r.acequias === 6 && r.pintado > 20, JSON.stringify(r));
    }

    // ---------- Miradores por partes (versión 12): la parte bajo la mira, y el cristal con un cristal de color ----------
    for (const MIR of ['Mirador octogonal', 'Mirador hexagonal']) {
      const c = {};
      for (let x = -10; x < 10; x++) for (let z = -14; z < 6; z++) c[x + ',0,' + z] = PIEDRA;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(10);
      const r = await ev(`(() => { const g = __mcrf, w = g.world, X = ${o.ox}, Y = ${o.oy} + 3, Z = ${o.oz} - 10;
        const C = BLOCKS.findIndex((d) => d && d.name === 'Piedra');
        g.bulk((p) => { for (let x = -4; x < 4; x++) for (let y = -2; y < 6; y++) p(X + x, Y + y, Z, C); });
        g.player.sneaking = false; g.lastDir = { x: 0, y: 0, z: -1 };
        g.placeKit(BLOCKS[BLOCKS.findIndex((d) => d && d.name === '${MIR}' && d.bayItem)].kit, X, Y, Z + 1);
        const red = V11.paints.wall.find((i) => /rojo inglés/.test(BLOCKS[i].name)), h = { x: X, y: Y, z: Z + 1, id: w.get(X, Y, Z + 1), n: [0, 0, 1] };
        const aim = (px, py, tx, ty) => { g.camera.position.set(px, py, Z + 6); g.camera.lookAt(tx, ty, Z + 1.97); g.camera.updateMatrixWorld(); };
        aim(X + 0.5, Y + 0.75, X + 0.5, Y + 0.75); const hierro = g.partUnderCursor(h); g.player.sneaking = true; g.paintFace(h, red, BLOCKS[red]); g.player.sneaking = false;
        aim(X + 0.3, Y + 0.62, X + 0.3, Y + 0.62); const cristal = g.partUnderCursor(h); g.hotbar[g.slot] = COLORED.glass + 11; g.target = h; g.placeBlock();
        const at = (s) => { const v = w.paintAt(X - 1, Y + 1, Z + 1, s); return v ? BLOCKS[PV.id(v)].name : '-'; };
        return { hierro, cristal, s0: at(0), s2: at(2), s4: at(4) }; })()`);
      comp(MIR + ' por partes: se pinta solo la carpintería (en todo el mirador, agachado) y el cristal se tiñe con un cristal de color',
        r.hierro === 0 && r.cristal === 4 && /rojo inglés/.test(r.s0) && r.s2 === '-' && /Tinte de cristal/.test(r.s4), JSON.stringify(r));
    }

    // ---------- Ctrl + clic (versión 12): como agachado, también volando (ahí Mayús es bajar) ----------
    {
      const c = {};
      for (let x = -4; x < 4; x++) for (let z = -4; z < 4; z++) c[x + ',0,' + z] = PIEDRA;
      for (let x = -1; x < 2; x++) for (let y = 1; y < 4; y++) c[x + ',' + y + ',-2'] = PIEDRA;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(10);
      const r = await ev(`(() => { const g = __mcrf, w = g.world, X = ${o.ox}, Y = ${o.oy}, Z = ${o.oz} - 2;
        const paint = V11.paints.wall[0];
        g.player.flying = true; g.player.sneaking = false; g.keys.ControlLeft = true;
        g.hotbar[g.slot] = paint; g.target = { x: X, y: Y + 2, z: Z, id: w.get(X, Y + 2, Z), n: [0, 0, 1] };
        g.doMouseAction(2); g.keys.ControlLeft = false;
        let n = 0; for (let x = -1; x < 2; x++) for (let y = 1; y < 4; y++) if (w.paintAt(X + x, Y + y, Z, 4)) n++;
        return { caras: n, agachadoDespues: g.player.sneaking }; })()`);
      comp('Ctrl + clic volando hace lo de agachado: pinta toda la pared seguida (9 caras)', r.caras === 9 && !r.agachadoDespues, JSON.stringify(r));
    }

    // ---------- Chapados (versión 12): agachado, solo por el mismo material ----------
    {
      const c = {};
      for (let x = -4; x < 4; x++) for (let z = -4; z < 4; z++) c[x + ',0,' + z] = PIEDRA;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(10);
      const r = await ev(`(() => { const g = __mcrf, w = g.world, X = ${o.ox}, Y = ${o.oy}, Z = ${o.oz} - 2;
        const id = (n) => BLOCKS.findIndex((d) => d && d.name === n);
        const T = id('Tierra'), L = id('Ladrillos'), ch = id('Chapado de sillería gótica');
        g.bulk((p) => { for (let x = -2; x < 3; x++) { for (let y = 1; y < 3; y++) p(X + x, Y + y, Z, T); for (let y = 3; y < 5; y++) p(X + x, Y + y, Z, L); } });
        g.player.sneaking = true; g.paintFace({ x: X, y: Y + 1, z: Z, id: T, n: [0, 0, 1] }, ch, BLOCKS[ch]); g.player.sneaking = false;
        let t = 0, l = 0; for (let x = -2; x < 3; x++) for (let y = 1; y < 5; y++) if (w.paintAt(X + x, Y + y, Z, 4)) (y < 3 ? t++ : l++);
        return { chapados: STY12.cladding.length, tierra: t, ladrillo: l }; })()`);
      comp('chapado agachado: toda la tierra (10 caras) y nada del ladrillo de encima', r.tierra === 10 && r.ladrillo === 0 && r.chapados > 60, JSON.stringify(r));
      // Opción «solo el mismo material»: cada valor, con un chapado, un suelo y la palanqueta (esta pasa siempre).
      const m = await ev(`(() => { const g = __mcrf, w = g.world, X = ${o.ox}, Y = ${o.oy}, Z = ${o.oz} - 2, out = {};
        const id = (n) => BLOCKS.findIndex((d) => d && d.name === n), T = id('Tierra');
        const ch = id('Chapado de sillería gótica'), su = V11.paints.floor[0], pal = BLOCKS.findIndex((d) => d && d.scraper === 'floor');
        const d = SETTINGS_DEF.find((s) => s.key === 'paintSameMaterial'), antes = Settings.get(d.path);
        const caras = () => { let n = 0; for (let x = -2; x < 3; x++) for (let y = 1; y < 5; y++) if (w.paintAt(X + x, Y + y, Z, 4)) n++; return n; };
        const limpia = () => { for (let x = -2; x < 3; x++) for (let y = 1; y < 5; y++) w.setPaint(X + x, Y + y, Z, 4, 0); };
        const pinta = (p) => { g.player.sneaking = true; g.paintFace({ x: X, y: Y + 1, z: Z, id: T, n: [0, 0, 1] }, p, BLOCKS[p]); g.player.sneaking = false; return caras(); };
        for (const [v] of d.options) { g.changeSetting(d, v); limpia(); const a = pinta(ch); limpia(); const b = pinta(su);
          out[v] = [a, b, /mismo material/.test(ItemHelp.of(su).lines.join(' '))]; }
        g.changeSetting(d, 'nunca'); limpia(); pinta(su); g.changeSetting(d, 'siempre'); out.quitar = pinta(pal);
        g.changeSetting(d, antes); limpia(); return out; })()`);
      comp('opción de pintar solo el mismo material: chapados, siempre y nunca (y la palanqueta quita todo)',
        JSON.stringify(m) === JSON.stringify({ chapados: [10, 20, false], siempre: [10, 10, true], nunca: [20, 20, false], quitar: 0 }), JSON.stringify(m));
    }

    // ---------- Pintar agachado: losas del mismo material, vista previa, máximo de una vez y L ----------
    {
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: { '0,0,0': PIEDRA } }) + ')');
      await juego.fotogramas(10);
      const r = await ev(`(() => { const g = __mcrf, w = g.world, X = ${o.ox}, Y = ${o.oy} + 6, Z = ${o.oz}, out = {};
        const id = (n) => BLOCKS.findIndex((d) => d && d.name === n), P = id('Piedra'), T = id('Tierra'), su = V11.paints.floor[0];
        const losa = BLOCKS.findIndex((d) => d && d.name === 'Losa de piedra' && d.tex[0] === BLOCKS[P].tex[0]);
        const d = SETTINGS_DEF.find((s) => s.key === 'paintSameMaterial'), antes = Settings.get(d.path);
        g.changeSetting(d, 'siempre');
        // Fila: piedra, losa, piedra, tierra, piedra.
        g.bulk((p) => [P, losa, P, T, P].forEach((b, i) => p(X + i, Y, Z, b)));
        const h = { x: X, y: Y, z: Z, id: P, n: [0, 1, 0] }, pintadas = () => [0, 1, 2, 3, 4].map((i) => (w.paintAt(X + i, Y, Z, 2) ? 1 : 0)).join('');
        g.buildPaintPreview(h, su, BLOCKS[su], 2, -1);
        out.previa = g.paintPrev.text; out.vertices = g.paintPrev.mesh.geometry.attributes.position.count; out.intacto = pintadas();
        g.player.sneaking = true; g.paintFace(h, su, BLOCKS[su]); g.player.sneaking = false; out.clic = pintadas();
        const limpia = () => { for (let i = 0; i < 5; i++) w.setPaint(X + i, Y, Z, 2, 0); };
        const s = { x0: X, x1: X + 4, y0: Y, y1: Y, z0: Z, z1: Z }, dir = g.lastDir, tg = g.target;
        g.lastDir = { x: 0, y: -1, z: 0 };
        limpia(); g.target = h; g.paintSelection(s, su, BLOCKS[su]); out.ele = pintadas();
        limpia(); g.target = null; g.paintSelection(s, su, BLOCKS[su]); out.eleSin = pintadas();
        g.lastDir = dir; g.target = tg;
        // Una pared de 20 x 20 = 400 con un máximo de 399 (se queda corta: full) y de 400 (justo: no). (El mundo de prueba es pequeño: no caben 4096.)
        g.bulk((p) => { for (let x = 0; x < 20; x++) for (let y = 0; y < 20; y++) p(20 + x, Y + 5 + y, 50, P); });
        const pared = (max) => { const c = g.paintRegion(30, Y + 15, 50, 4, (v) => v % 262144, 0, -1, max); return [c.length, !!c.full, g.fullNote(c) !== '']; };
        out.lleno = pared(399); out.justo = pared(400);
        g.changeSetting(d, antes); return out; })()`);
      comp('pintar agachado: la losa cuenta como su piedra y la tierra no; la vista previa no cambia nada; L, solo lo apuntado; avisa del máximo',
        JSON.stringify(r) === JSON.stringify({ previa: '3 caras', vertices: 18, intacto: '00000', clic: '11100', ele: '11101', eleSin: '11111', lleno: [399, true, true], justo: [400, false, false] }), JSON.stringify(r));
      // De verdad: Ctrl pulsado con el suelo en la mano, apuntando; al soltarlo se quita.
      const q = await ev(`(async () => { const g = __mcrf, w = g.world, su = V11.paints.floor[0], era = { p: g.playing, c: g.captureMode };
        const f = (n) => new Promise((ok) => { const k = () => (n-- > 0 ? requestAnimationFrame(k) : ok()); k(); });
        g.hotbar[g.slot] = su; g.playing = true; g.captureMode = false; g.keys.ControlLeft = true;
        const y = ${o.oy} + 21, h = { x: 30, y, z: 50, id: w.get(30, y, 50), n: [0, 0, 1] };
        const ver = () => { g.target = h; g.updatePaintPreview(); return [g.paintPrev.mesh.visible, $('paintInfo').textContent, !$('paintInfo').classList.contains('hidden')]; };
        await new Promise((ok) => setTimeout(ok, 100));
        const t0 = performance.now(), con = ver(), ms = Math.round(performance.now() - t0);
        g.keys.ControlLeft = false; const sin = ver();
        g.playing = era.p; g.captureMode = era.c; await f(2); return { con, sin: [sin[0], sin[2]], ms }; })()`);
      comp('vista previa de pintar: sale con Ctrl (400 caras) y se quita al soltarlo', JSON.stringify([q.con, q.sin]) === JSON.stringify([[true, '400 caras', true], [false, false]]), JSON.stringify(q));
    }

    // ---------- Registro de tirones (versión 11): los fotogramas lentos se apuntan solos en saves/tirones.txt ----------
    {
      const fs = require('fs'), path = require('path');
      const r = await ev(`(async () => { const g = __mcrf; g.stutterSkipUntil = 0;
        // (Los que se apuntan solos mientras tanto, fotogramas lentos de verdad de la prueba, no cuentan.)
        const c0 = (g.stutters && g.stutters.count) || 0;
        const base = { logica: 1, red: 0, trozos: 2, dibujo: 3, espera: 1 };
        g.noteStutter(Object.assign({}, base, { total: 16 }));                                   // normal: no cuenta
        g.noteStutter(Object.assign({}, base, { trozos: 80, total: 90 }));                       // tirón por trozos
        g.noteStutter(Object.assign({}, base, { dibujo: 60, total: 70 }));                       // tirón por dibujo
        const n = g.stutters.count - c0;
        g.stutters.lastFlush = -1e9; g.flushStutters(false);
        await new Promise((ok) => setTimeout(ok, 800));
        return { n, f3: g.profileText ? 1 : 0 }; })()`);
      const file = path.join(juego.carpeta, 'tirones.txt'), txt = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      comp('registro de tirones: apunta solo los fotogramas lentos (2 de 3), con su causa, y los escribe en saves/tirones.txt',
        // (Los tirones de verdad que da el juego mientras se prueba también llegan al fichero: al menos los dos de la prueba.)
        r.n === 2 && /RESUMEN: ([2-9]|[1-9][0-9]+) tirones/.test(txt) && /trozos [1-9]/.test(txt) && /dibujo [1-9]/.test(txt) && /Tarjeta gráfica:/.test(txt), JSON.stringify(r) + ' ' + (txt ? txt.split('\n')[7] : 'sin fichero'));
    }

    // ---------- Súper TNT: lo que queda suelto tras una explosión grande se derrumba ----------
    // (Más de 700 bloques rotos: se quitan de golpe (bulk), sin setBlock. Antes nadie miraba lo de alrededor y se quedaba
    // flotando; ahora Collapse.sweepBox mira el cráter entero.) Un macizo con una columna encima y una plataforma en lo
    // alto: la explosión se come el pie de la columna, y lo de arriba tiene que caer. Y un estanque encima del macizo: el
    // agua que pilla la explosión desaparece, y la del borde corre y cae al cráter (antes se quedaba en el aire).
    {
      const c = {};
      for (let x = -10; x <= 10; x++) for (let z = -10; z <= 10; z++) for (let y = 0; y <= 12; y++) c[x + ',' + y + ',' + z] = PIEDRA;
      for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) for (let y = 13; y <= 26; y++) c[x + ',' + y + ',' + z] = PIEDRA;
      for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) c[x + ',27,' + z] = PIEDRA;
      for (let x = -10; x <= 10; x++) for (let z = -10; z <= 10; z++) if (!c[x + ',13,' + z]) c[x + ',13,' + z] = Math.abs(x) === 10 || Math.abs(z) === 10 ? PIEDRA : AGUA;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(5);
      const r0 = await ev(`(() => { const g = __mcrf, w = g.world, x = ${o.ox}, y = ${o.oy + 9}, z = ${o.oz}, T = BOOM12.superTnt;
        CONFIG.physics.collapseMode = 'asedio';
        w.set(x, y, z, T); w.shape.set(g.cellKey(x, y, z), BLOCKS[T].explosive.radii.indexOf(12));
        const n0 = w.data.reduce((s, v) => s + (v ? 1 : 0), 0);
        g.blastAt(x, y, z, BLOCKS[T]);
        return { rotos: n0 - w.data.reduce((s, v) => s + (v ? 1 : 0), 0), cayendo: g.collapse.falling.size }; })()`);
      for (let i = 0; i < 120; i++) { if (await ev('!__mcrf.collapse.pending.size && !__mcrf.collapse.falling.size && __mcrf.ticker.queue.size < 5')) break; await ev('new Promise((r) => setTimeout(r, 500))'); }
      const r = await ev(`(() => { const w = __mcrf.world, sx = w.sx, sz = w.sz, sy = w.sy, L = sx * sz, d = w.data;
        // Bloques de estructura sin camino por las caras hasta y <= 1 (el suelo de los derrumbes).
        const ok = new Uint8Array(d.length), st = [];
        for (let i = 0; i < 2 * L; i++) if (Collapse.holds(d[i])) { ok[i] = 1; st.push(i); }
        while (st.length) { const i = st.pop(), x = i % sx, z = Math.floor(i / sx) % sz, y = Math.floor(i / L);
          for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const X = x + a, Y = y + b, Z = z + c;
            if (X < 0 || Z < 0 || Y < 0 || X >= sx || Z >= sz || Y >= sy) continue; const k = (Y * sz + Z) * sx + X; if (!ok[k] && Collapse.holds(d[k])) { ok[k] = 1; st.push(k); } } }
        let flotando = 0; for (let i = 0; i < d.length; i++) if (!ok[i] && Collapse.holds(d[i])) flotando++;
        let arriba = 0; for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) if (w.get(${o.ox} + x, ${o.oy + 27}, ${o.oz} + z)) arriba++;
        // Agua con aire justo debajo: flotando (la que cae siempre tiene agua debajo). Y la que ha bajado al cráter.
        let aguaAlAire = 0, aguaAbajo = 0; for (let i = L; i < d.length; i++) if (d[i] && BLOCKS[d[i]].liquid) { if (d[i - L] === B.AIR) aguaAlAire++; if (Math.floor(i / L) < ${o.oy + 13}) aguaAbajo++; }
        return { flotando, arriba, aguaAlAire, aguaAbajo, quedan: __mcrf.collapse.pending.size + __mcrf.collapse.falling.size }; })()`);
      comp('súper TNT: tras una explosión grande (más de 700 bloques) lo de encima cae y no queda nada flotando, ni bloques ni agua',
        r0.rotos > 700 && r0.cayendo > 0 && r.flotando === 0 && r.arriba === 0 && r.quedan === 0 && r.aguaAlAire === 0 && r.aguaAbajo > 0, JSON.stringify(r0) + ' ' + JSON.stringify(r));
    }

    // ---------- El fuego se oye de cerca y las paredes lo apagan (versión 11) ----------
    {
      const FUEGO = ejec('B.CAMPFIRE');
      const c = { '0,1,0': FUEGO };
      for (let x = -10; x < 11; x++) for (let z = -3; z < 4; z++) c[x + ',0,' + z] = PIEDRA;
      for (let z = -3; z < 4; z++) for (let y = 1; y < 5; y++) c['3,' + y + ',' + z] = PIEDRA;   // pared en x = 3
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(5);
      const oye = (x) => ev(`(() => { const g = __mcrf, p = g.player.pos; p.set(${o.ox + x + 0.5}, ${o.oy + 1}, ${o.oz + 0.5});
        return +g.fireMuffle(${o.ox}, ${o.oy + 1}, ${o.oz}).toFixed(2); })()`);
      const dentro = await oye(-2), detras = await oye(5);
      comp('fuego: se oye entero en la misma sala, y detrás de una pared, apagado (un tercio)', dentro === 1 && detras === 0.33, dentro + ' / ' + detras);
    }

    // ---------- El agua de un surtidor se oye de cerca, no desde lejos, y las paredes la apagan (versión 11) ----------
    {
      const JET = id('Surtidor de fuente');
      const c = { '0,1,0': JET };
      for (let x = -14; x < 15; x++) for (let z = -3; z < 4; z++) c[x + ',0,' + z] = PIEDRA;
      for (let z = -3; z < 4; z++) for (let y = 1; y < 5; y++) c['-3,' + y + ',' + z] = PIEDRA;   // pared en x = -3
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(5);
      const oye = (x) => ev(`(() => { const g = __mcrf; g.player.pos.set(${o.ox + x + 0.5}, ${o.oy + 1}, ${o.oz + 0.5}); g.scanEmitters(); return +(g.waterNoise || 0).toFixed(3); })()`);
      const cerca = await oye(3), lejos = await oye(12), pared = await oye(-5), sinPared = await oye(5);
      comp('surtidor: se oye de cerca, a 12 bloques ya no, y detrás de una pared mucho menos que a la misma distancia sin ella',
        cerca > 0.3 && lejos === 0 && pared < sinPared * 0.4, JSON.stringify({ cerca, lejos, pared, sinPared }));
    }

    // ---------- Arcos de seto por piezas (versión 11): se orientan solos (el pilar, hacia el bloque macizo) ----------
    {
      const SB = id('Seto de boj'), M = id('Medio arco de seto de boj');
      const c = { '-1,1,0': SB, '-1,2,0': SB, '2,1,0': SB, '2,2,0': SB, '0,2,0': M, '1,2,0': M };
      for (let x = -2; x < 4; x++) c[x + ',0,0'] = PIEDRA;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      await juego.fotogramas(5);
      // La primera columna de cajas (la del pilar) es la más baja: en el de la izquierda, en x = 0; en el de la derecha, en x = 1 - 2/16.
      const r = await ev(`(() => { const w = __mcrf.world, b = (x) => { const bs = w.shapeBoxes(x, ${o.oy + 2}, ${o.oz}, w.get(x, ${o.oy + 2}, ${o.oz})); const low = bs.reduce((m, q) => (q.b[1] < m.b[1] ? q : m)); return +low.b[0].toFixed(3); };
        return [b(${o.ox}), b(${o.ox + 1})]; })()`);
      comp('medios arcos de seto: cada uno pone el pilar hacia el seto de su lado (el de la derecha, al revés)', r[0] === 0 && r[1] === 0.875, JSON.stringify(r));
    }

    // ---------- Plantas de jardín apiladas (versión 11): con clic encima se apila otra igual; la de arriba se sostiene en ella ----------
    {
      const PAL = id('Palmito'), HIERBA = id('Bloque de hierba');
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: { '0,0,0': HIERBA, '0,1,0': PAL } }) + ')');
      await juego.fotogramas(5);
      const r = await ev(`(() => { const g = __mcrf, [x, y, z] = [${o.ox}, ${o.oy + 1}, ${o.oz}];
        g.hotbar[g.slot] = ${PAL}; g.target = { x, y, z, id: g.world.get(x, y, z), n: [0, 1, 0], t: 1 }; g.player.sneaking = false; g.placeBlock();
        const arriba = g.world.get(x, y + 1, z), d = BLOCKS[arriba];
        const sola = d.canStay((a, b, c) => (a === x && b === y && c === z ? 0 : g.world.get(a, b, c)), x, y + 1, z, arriba);
        return { arriba: arriba === ${PAL}, sostiene: d.canStay(g.world.getFn, x, y + 1, z, arriba), sola }; })()`);
      comp('planta de jardín: con clic encima se apila otra igual, que se sostiene en la de abajo (y sin ella, no)', r.arriba && r.sostiene && !r.sola, JSON.stringify(r));
    }

    // ---------- Vías y vagonetas (versión 12): curvas de un clic (con peralte), cuestas, conducir, guardar ----------
    {
      const o = await ev(`(async () => {
        const c = {}, R = RAIL12.rail;
        for (let x = -6; x < 24; x++) for (let z = -14; z < 12; z++) c[x + ',0,' + z] = B.STONE;
        for (let z = 1; z < 9; z++) c['0,1,' + z] = R;                       // recta hacia el norte...
        for (let x = 13; x < 24; x++) for (let z = -6; z < 0; z++) c[x + ',1,' + z] = B.STONE;   // (el escalón de la cuesta)
        for (let x = 3; x < 9; x++) c[x + ',1,-2'] = R;                      // ...recta hacia el este tras la curva...
        for (let x = 13; x < 20; x++) c[x + ',2,-2'] = R;                    // ...y arriba, tras la cuesta suave
        return await __mcrf.captureScene({ cells: c });
      })()`);
      await juego.fotogramas(5);
      const W = (x, y, z) => [x + o.ox, y + o.oy, z + o.oz], S = (a) => JSON.stringify(a);
      // Curva peraltada (a la derecha) y cuesta suave, puestas de un clic como lo haría el jugador.
      const puesto = await ev(`(() => { const g = __mcrf, w = g.world, n = (q) => BLOCKS.findIndex((d) => d && d.name === q);
        const pon = (name, at, dir) => { g.hotbar[g.slot] = n(name); g.lastDir = dir; const [x, y, z] = at; g.target = { x, y: y - 1, z, id: w.get(x, y - 1, z), n: [0, 1, 0], t: 1 }; g.targetCart = null; g.player.sneaking = false; g.placeBlock(); };
        pon('Curva peraltada de radio 2,5 a la derecha', ${S(W(0, 1, 0))}, { x: 0, y: 0, z: -1 });
        pon('Cuesta suave de vía (sube 1 en 4)', ${S(W(9, 1, -2))}, { x: 1, y: 0, z: 0 });
        const k = (x, y, z) => !!BLOCKS[w.get(x, y, z)].trackKit;
        return { curva: k(...${S(W(0, 1, 0))}) && k(...${S(W(2, 1, -2))}), cuesta: k(...${S(W(9, 1, -2))}) && k(...${S(W(12, 1, -2))}) }; })()`);
      comp('vías: la curva peraltada y la cuesta suave se ponen de un clic, hacia donde miras', puesto.curva && puesto.cuesta, JSON.stringify(puesto));
      const r = await ev(`(() => { const g = __mcrf, C = g.carts, pc = C.pieceAt(...${S(W(0, 1, 7))}); const c = C.add(pc, 0.5); c.v = -9;
        let beta = 0; for (let i = 0; i < 900; i++) { C.step(c, 1 / 60, null); beta = Math.max(beta, Math.abs(c.beta)); }
        const out = { x: +(c.x - ${o.ox}).toFixed(2), y: +(c.y - ${o.oy}).toFixed(2), z: +(c.z - ${o.oz}).toFixed(2), v: c.v, beta: +(beta * 180 / Math.PI).toFixed(1) };
        C.remove(c); return out; })()`);
      comp('vagoneta: recorre la recta, la curva peraltada (inclinada en medio) y sube la cuesta suave hasta la vía de arriba',
        r.x >= 13 && r.x <= 20 && r.y > 2 && r.y < 2.3 && r.z === -1.5 && r.v === 0 && r.beta > 10, JSON.stringify(r));
      // Subirse, empujar con W, la vista inclinada en la curva, bajarse; guardar y cargar.
      const m = await ev(`(() => { const g = __mcrf, C = g.carts, pc = C.pieceAt(...${S(W(0, 1, 7))}); const c = C.add(pc, 0.5);
        C.mount(c); g.lastDir = { x: 0, y: 0, z: -1 }; g.player.yaw = 0; let roll = 0;
        for (let i = 0; i < 240; i++) { C.drive(1 / 60, { forward: i < 50 }); roll = Math.max(roll, Math.abs(C.viewRoll(g.player.yaw))); }
        const lleva = Math.hypot(g.player.pos.x - c.x, g.player.pos.z - c.z) < 0.3, avanzo = c.z < ${o.oz + 7};
        C.drive(1, { sneak: true }); const bajado = !C.riding;
        const guardado = C.serialize(); C.load(guardado);
        return { lleva, avanzo, roll: +roll.toFixed(3), bajado, guardadas: guardado.length, cargadas: C.list.length }; })()`);
      comp('vagoneta: te subes, W la empuja y te lleva, la vista se inclina con el peralte, Mayús te baja; se guarda y se carga',
        m.lleva && m.avanzo && m.roll > 0.05 && m.bajado && m.guardadas === 1 && m.cargadas === 1, JSON.stringify(m));
      // Romper una pieza de la curva la quita entera.
      const q = await ev(`(() => { const g = __mcrf, w = g.world, [x, y, z] = ${S(W(1, 1, -2))}; const antes = w.get(x, y, z);
        g.target = { x, y, z, id: antes, n: [0, 1, 0], t: 1 }; g.targetCart = null; g.targetMob = null; g.player.sneaking = false; g.breakBlock();
        let quedan = 0; for (let a = -1; a < 4; a++) for (let b = -4; b < 2; b++) if (BLOCKS[w.get(${o.ox} + a, ${o.oy + 1}, ${o.oz} + b)].trackKit) quedan++;
        return { era: !!BLOCKS[antes].trackKit, quedan }; })()`);
      comp('vías: al romper una pieza de una curva de un clic se quita la curva entera', q.era && q.quedan === 0, JSON.stringify(q));
      await ev('__mcrf.carts.reset()');
    }

    // ---------- Vías: cuestas empinadas (suben 2 o 4 en 1): se ponen de un clic, se sube y se baja por ellas ----------
    {
      const o = await ev(`(async () => {
        const c = {}, R = RAIL12.rail;
        for (let x = -6; x < 10; x++) for (let z = -16; z < 12; z++) c[x + ',0,' + z] = B.STONE;
        for (let z = 1; z < 10; z++) c['0,1,' + z] = R;                              // abajo, hacia el norte
        for (let z = -12; z < 0; z++) { c['0,1,' + z] = B.STONE; c['0,2,' + z] = B.STONE; c['0,3,' + z] = R; }   // arriba, 2 más alto
        for (let z = 1; z < 10; z++) c['5,1,' + z] = R;                              // la de 4 en 1
        for (let z = -6; z < 0; z++) { for (let y = 1; y <= 4; y++) c['5,' + y + ',' + z] = B.STONE; c['5,5,' + z] = R; }
        return await __mcrf.captureScene({ cells: c });
      })()`);
      await juego.fotogramas(5);
      const W = (x, y, z) => [x + o.ox, y + o.oy, z + o.oz], S = (a) => JSON.stringify(a);
      const r = await ev(`(() => { const g = __mcrf, w = g.world, C = g.carts, n = (q) => BLOCKS.findIndex((d) => d && d.name === q), out = {};
        const pon = (name, at, dir) => { g.hotbar[g.slot] = n(name); g.lastDir = dir; const [x, y, z] = at; g.target = { x, y: y - 1, z, id: w.get(x, y - 1, z), n: [0, 1, 0], t: 1 }; g.targetCart = null; g.player.sneaking = false; g.placeBlock(); };
        pon('Cuesta empinada de vía (sube 2 en 1)', ${S(W(0, 1, 0))}, { x: 0, y: 0, z: -1 });
        pon('Cuesta empinada de vía (sube 4 en 1)', ${S(W(5, 1, 0))}, { x: 0, y: 0, z: -1 });
        const k = (x, y, z) => !!BLOCKS[w.get(x, y, z)].trackKit;
        out.puestas = k(...${S(W(0, 1, 0))}) && k(...${S(W(0, 2, 0))}) && k(...${S(W(5, 1, 0))}) && k(...${S(W(5, 4, 0))});
        // Sube (con impulso) la de 2 en 1 hasta la vía de arriba.
        let c = C.add(C.pieceAt(...${S(W(0, 1, 6))}), 0.5); c.v = -14;
        for (let i = 0; i < 600; i++) C.step(c, 1 / 60, null);
        out.subeY = +(c.y - ${o.oy}).toFixed(2); out.subeZ = +(c.z - ${o.oz}).toFixed(2); C.remove(c);
        // Baja la de 4 en 1 desde arriba casi parada: llega abajo deprisa.
        c = C.add(C.pieceAt(...${S(W(5, 5, -3))}), 0.5); c.v = 4; let vmax = 0;
        for (let i = 0; i < 240 && c.z < ${o.oz + 3}; i++) { C.step(c, 1 / 60, null); vmax = Math.max(vmax, Math.abs(c.v)); }
        out.bajaY = +(c.y - ${o.oy}).toFixed(2); out.vmax = +vmax.toFixed(1); C.remove(c);
        // Al romper una pieza, se quita entera (las 4 celdas).
        const [x, y, z] = ${S(W(5, 3, 0))}; g.target = { x, y, z, id: w.get(x, y, z), n: [0, 1, 0], t: 1 }; g.targetMob = null; g.breakBlock();
        out.quitada = [1, 2, 3, 4].every((yy) => !k(${o.ox + 5}, ${o.oy} + yy, ${o.oz}));
        return out; })()`);
      comp('vías: las cuestas empinadas (2 y 4 en 1) se ponen de un clic, la vagoneta las sube con impulso y las baja deprisa; se quitan enteras',
        r.puestas && r.subeY > 3 && r.subeY < 3.3 && r.subeZ < -1 && r.bajaY < 1.4 && r.vmax > 8 && r.quitada, JSON.stringify(r));
      await ev('__mcrf.carts.reset()');
    }

    // ---------- Vías que se pisan: suelo a la altura de los raíles, rampa en las cuestas; las empinadas, pared ----------
    {
      const o = await ev(`(async () => { const c = {}, R = RAIL12.rail, n = (q) => BLOCKS.findIndex((d) => d && d.name === q);
        for (let x = -12; x < 16; x++) for (let z = -16; z < 12; z++) c[x + ',0,' + z] = B.STONE;
        // Calle 0: vía plana y una cuesta de 45° (la de al lado, un bloque más arriba, sobre un escalón).
        for (let z = 2; z < 8; z++) c['0,1,' + z] = R; c['0,1,1'] = R;
        for (let z = -6; z < 1; z++) { c['0,1,' + z] = B.STONE; c['0,2,' + z] = R; }
        // Calle 5: cuesta suave de 1 en 4. Calle 10: cuesta empinada de 4 en 1.
        for (let z = 1; z < 8; z++) c['5,1,' + z] = R;
        for (let z = -10; z < -3; z++) { c['5,1,' + z] = B.STONE; c['5,2,' + z] = R; }
        for (const [a, b, cc, id] of BLOCKS[n('Cuesta suave de vía (sube 1 en 4)')].kit.cells(5, 1, 0, 0)) c[a + ',' + b + ',' + cc] = id;
        for (let z = 1; z < 8; z++) c['10,1,' + z] = R;
        for (let z = -6; z < 0; z++) { for (let y = 1; y <= 4; y++) c['10,' + y + ',' + z] = B.STONE; c['10,5,' + z] = R; }
        for (const [a, b, cc, id] of BLOCKS[n('Cuesta empinada de vía (sube 4 en 1)')].kit.cells(10, 1, 0, 0)) c[a + ',' + b + ',' + cc] = id;
        return await __mcrf.captureScene({ cells: c }); })()`);
      const r = await ev(`(() => { const g = __mcrf, p = g.player, w = g.world, O = [${o.ox}, ${o.oy}, ${o.oz}], out = {};
        const walk = (x, z, secs) => { p.flying = false; p.pos.set(O[0] + x + 0.5, O[1] + 1.5, O[2] + z + 0.5); p.vel.set(0, 0, 0); p.yaw = 0; p.pitch = 0;
          const ys = []; for (let i = 0; i < secs * 60; i++) { p.update(1 / 60, { forward: true }, w); ys.push(p.pos.y - O[1]); } return ys; };
        // (El primer escalón de la cuesta de 45°: bajo, menos de lo que se sube andando; en la partida city se atascaba.)
        const bx = w.collisionBoxes(O[0], O[1] + 1, O[2] + 1), row = (f) => Math.max(...bx.filter(f).map((q) => q.b[4])); out.escalon = +Math.min(row((q) => q.b[2] < 0.01), row((q) => q.b[5] > 0.99)).toFixed(2);
        let ys = walk(0, 6, 0.5); out.plana = +ys[ys.length - 1].toFixed(3);
        ys = walk(0, 6, 3); out.sube45 = +Math.max(...ys).toFixed(2); out.z45 = +(p.pos.z - O[2]).toFixed(1);
        ys = walk(5, 6, 4); out.subeSuave = +Math.max(...ys).toFixed(2); out.zs = +(p.pos.z - O[2]).toFixed(1);
        ys = walk(10, 6, 6); out.empinada = +Math.max(...ys).toFixed(2); out.ze = +(p.pos.z - O[2]).toFixed(1);
        return out; })()`);
      comp('vías: se pisan (a la altura de los raíles), la cuesta de 45° y la suave se suben andando y la empinada se trepa como una escalera',
        r.escalon < 0.45 && r.plana > 1.1 && r.plana < 1.25 && r.sube45 > 2.1 && r.z45 < -1 && r.subeSuave > 2.1 && r.zs < -5 && r.empinada > 5 && r.ze < -0.5, JSON.stringify(r));
    }

    // ---------- Vagonetas lejos o fuera de la vista: siguen su camino (antes, a más de 96 bloques, se paraban) ----------
    {
      const o = await ev(`(async () => { const c = {}, R = RAIL12.rail;
        for (let x = -30; x < 30; x++) for (let z = -2; z < 3; z++) c[x + ',0,' + z] = B.STONE;
        for (let x = -28; x < 28; x++) c[x + ',1,0'] = R;
        return await __mcrf.captureScene({ cells: c }); })()`);
      const r = await ev(`(() => { const g = __mcrf, C = g.carts, p = g.player, out = {};
        C.reset(); const c = C.add(C.pieceAt(${o.ox} - 25, ${o.oy} + 1, ${o.oz}), 0.5); c.v = Math.sign(c.t[0] || 1) * 8;
        const x0 = c.x; p.flying = true; p.pos.set(${o.ox} + 500, ${o.oy} + 10, ${o.oz} + 500);
        for (let i = 0; i < 120; i++) C.update(1 / 60);
        out.avanza = +Math.abs(c.x - x0).toFixed(1); out.oculta = !c.mesh.visible;
        p.pos.set(${o.ox}, ${o.oy} + 3, ${o.oz} + 4); C.update(1 / 60); out.seVe = c.mesh.visible;
        C.reset(); return out; })()`);
      comp('vagonetas: lejos (o sin verlas) siguen moviéndose; solo dejan de dibujarse', r.avanza > 10 && r.oculta && r.seVe, JSON.stringify(r));
    }

    // ---------- Pistones (versión 12): empujan una fila, vuelven sin energía; el pegajoso se trae el bloque ----------
    {
      const o = await ev(`(() => { const c = {}; for (let x = -6; x < 6; x++) for (let z = -6; z < 6; z++) c[x + ',0,' + z] = B.STONE;
        c['-4,1,-2'] = PISTON12.kinds[0].ret; c['-3,1,-2'] = B.BRICK; c['-2,1,-2'] = B.PLANKS; c['-1,1,-2'] = B.STONE;
        c['-4,1,1'] = PISTON12.kinds[1].ret; c['-3,1,1'] = B.BRICK; c['-4,1,3'] = PISTON12.kinds[0].ret; c['-3,1,3'] = B.BEDROCK;
        return __mcrf.captureScene({ cells: c }); })()`);
      await juego.fotogramas(5);
      const r = await ev(`(() => { const g = __mcrf, w = g.world, n = (x, y, z) => w.get(x + ${o.ox}, y + ${o.oy}, z + ${o.oz});
        const fila = (z) => [-4, -3, -2, -1, 0].map((x) => n(x, 1, z));
        const luz = (z, on) => { const p = [-4 + ${o.ox}, 2 + ${o.oy}, z + ${o.oz}]; g.setBlock(...p, on ? POWER7.block : 0); g.updatePower(...p); };
        const ini = [fila(-2), fila(1), fila(3)];
        luz(-2, 1); luz(1, 1); luz(3, 1); const on = [fila(-2), fila(1), fila(3)];
        luz(-2, 0); luz(1, 0); luz(3, 0); const off = [fila(-2), fila(1), fila(3)];
        const K = PISTON12.kinds;
        return {
          empuja: on[0][0] === K[0].ext && on[0][1] === K[0].head && on[0].slice(2).join() === ini[0].slice(1, 4).join(),
          vuelve: off[0][0] === K[0].ret && off[0][1] === 0 && off[0].slice(2).join() === ini[0].slice(1, 4).join(),
          pegajoso: on[1][2] === B.BRICK && off[1][0] === K[1].ret && off[1][1] === B.BRICK && off[1][2] === 0,
          rocaMadre: on[2].join() === ini[2].join(),
        }; })()`);
      comp('pistones: empuja la fila de 3, vuelve sin energía; el pegajoso se trae el bloque; la roca madre no se mueve',
        r.empuja && r.vuelve && r.pegajoso && r.rocaMadre, JSON.stringify(r));
    }

    // ---------- Vía impulsora, choques entre vagonetas y pistón que empuja una vagoneta (versión 12) ----------
    {
      const o = await ev(`(async () => {
        const c = {}, R = RAIL12.rail;
        for (let x = -2; x < 30; x++) for (let z = -6; z < 6; z++) c[x + ',0,' + z] = B.STONE;
        for (let x = 0; x < 24; x++) c[x + ',1,0'] = R;                      // fila de la estación: vía con una impulsora en x = 12
        c['12,1,0'] = RAIL12.boost + 1;
        for (let x = 0; x < 24; x++) c[x + ',1,3'] = R;                      // fila de los choques
        for (let x = 0; x < 4; x++) c[x + ',1,-3'] = R;                      // fila del pistón: la vía acaba en x = 4...
        c['5,1,-3'] = PISTON12.kinds[0].ret + 1;                              // ...y el pistón mira hacia ella (hacia x-)
        return await __mcrf.captureScene({ cells: c });
      })()`);
      await juego.fotogramas(5);
      const W = (x, y, z) => [x + o.ox, y + o.oy, z + o.oz], S = (a) => JSON.stringify(a);
      const r = await ev(`(() => { const g = __mcrf, C = g.carts, w = g.world; C.reset();
        const run = (c, n) => { for (let i = 0; i < n; i++) { C.step(c, 1 / 60, null); } };
        // Estación: llega a 5 bloques/s y se para en la impulsora apagada; al darle energía sale lanzada.
        const a = C.add(C.pieceAt(...${S(W(2, 1, 0))}), 0.5); a.v = 5; run(a, 240);
        const parada = { x: +(a.x - ${o.ox}).toFixed(2), v: a.v };
        const pb = ${S(W(12, 1, 1))}; g.setBlock(...pb, POWER7.block); g.updatePower(...pb);
        const encendida = BLOCKS[w.get(...${S(W(12, 1, 0))})].boostRail.on;
        a.v = 0; run(a, 120); const sale = { x: +(a.x - ${o.ox}).toFixed(2), v: +a.v.toFixed(2) };
        C.remove(a);
        // Choque: una a 6 contra otra parada.
        const b1 = C.add(C.pieceAt(...${S(W(2, 1, 3))}), 0.5), b2 = C.add(C.pieceAt(...${S(W(8, 1, 3))}), 0.5); b1.v = 6;
        for (let i = 0; i < 90; i++) { C.step(b1, 1 / 60, null); C.step(b2, 1 / 60, null); C.collide([b1, b2]); }
        const choque = { v1: +b1.v.toFixed(2), v2: +b2.v.toFixed(2), sep: +Math.abs(b2.x - b1.x).toFixed(2) };
        C.remove(b1); C.remove(b2);
        // Pistón: la vagoneta parada al final de la vía; al salir la cabeza, la empuja hacia x-.
        const d = C.add(C.pieceAt(...${S(W(3, 1, -3))}), 0.9);
        const pp = ${S(W(5, 2, -3))}; g.setBlock(...pp, POWER7.block); g.updatePower(...pp);
        const piston = { v: d.v };
        C.remove(d);
        return { parada, encendida, sale, choque, piston }; })()`);
      comp('vía impulsora: apagada, la vagoneta se para encima (estación); encendida, la lanza y la acelera',
        Math.abs(r.parada.x - 12.5) < 0.6 && r.parada.v === 0 && r.encendida && r.sale.x > 14 && Math.abs(r.sale.v) > 3, JSON.stringify(r.parada) + ' ' + JSON.stringify(r.sale));
      comp('vagonetas: al chocar, la que iba deprisa le pasa casi toda su velocidad a la parada y no se meten una en otra',
        r.choque.v2 > 3.5 && r.choque.v1 < 2 && r.choque.sep >= 0.9, JSON.stringify(r.choque));
      comp('pistón: al salir la cabeza empuja la vagoneta que toca, por la vía', r.piston.v <= -7, JSON.stringify(r.piston));
      await ev('__mcrf.carts.reset()');
    }

    // ---------- Vagoneta: la vista gira con ella en las curvas; sin límite de 50 km/h (la frena el aire) ----------
    {
      const r = await ev(`(async () => {
        const c = {}, R = RAIL12.rail, n = (q) => BLOCKS.findIndex((d) => d && d.name === q);
        for (let x = -30; x < 30; x++) for (let z = -30; z < 30; z++) c[x + ',0,' + z] = B.STONE;
        for (let z = 1; z < 20; z++) c['0,1,' + z] = R;
        const o = await __mcrf.captureScene({ cells: c }), g = __mcrf;
        g.hotbar[g.slot] = n('Curva peraltada de radio 5,5 a la derecha'); g.lastDir = { x: 0, y: 0, z: -1 };
        g.target = { x: o.ox, y: o.oy, z: o.oz, id: B.STONE, n: [0, 1, 0], t: 1 }; g.targetCart = null; g.player.sneaking = false; g.placeBlock();
        for (let x = 6; x < 28; x++) g.setBlock(o.ox + x, o.oy + 1, o.oz - 5, R);
        const C = g.carts; C.reset(); const ct = C.add(C.pieceAt(o.ox, o.oy + 1, o.oz + 18), 0.5);
        C.mount(ct); g.player.yaw = 0.3;
        for (let i = 0; i < 600; i++) C.drive(1 / 60, { forward: true });
        const giro = g.player.yaw - 0.3; C.drive(1, { sneak: true }); C.reset();
        return { giro: +giro.toFixed(3), puntaW: Math.round(Math.sqrt((CART.push - CART.friction) / CART.drag) * 3.6), tope: Math.round(CART.maxSpeed * 3.6) };
      })()`);
      comp('vagoneta: la vista gira con ella (un cuarto de vuelta en la curva) y la velocidad no se corta en 50 km/h',
        Math.abs(r.giro + Math.PI / 2) < 0.02 && r.puntaW > 100 && r.tope > 150, JSON.stringify(r));
    }

    // ---------- Vagonetas enganchadas (tren): van juntas a su distancia, se guardan y se desenganchan ----------
    {
      const r = await ev(`(async () => {
        const c = {}; for (let x = -12; x < 12; x++) for (let z = -4; z < 4; z++) c[x + ',0,' + z] = B.STONE;
        for (let x = -11; x < 12; x++) c[x + ',1,0'] = RAIL12.rail;
        const o = await __mcrf.captureScene({ cells: c }), C = __mcrf.carts; C.reset();
        const mk = (x) => C.add(C.pieceAt(o.ox + x, o.oy + 1, o.oz), 0.5);
        const a = mk(-8), b = mk(-6), d = mk(-4);
        C.coupleClick(a); C.coupleClick(b); C.coupleClick(b); C.coupleClick(d);
        a.v = 9; let gap = [9, 0];
        for (let i = 0; i < 90; i++) { C.update(1 / 60); if (i > 45) for (const [p, q] of [[a, b], [b, d]]) { const g = Math.hypot(p.x - q.x, p.z - q.z); gap = [Math.min(gap[0], g), Math.max(gap[1], g)]; } }
        const vel = [a.v, b.v, d.v].map((v) => +v.toFixed(2));
        const saved = C.serialize(); C.load(saved);
        const cargados = C.list.map((x) => x.links.length).join();
        C.coupleClick(C.list[0]); C.coupleClick(C.list[1]);
        const sueltos = C.list.map((x) => x.links.length).join();
        C.reset();
        return { vel, gap: gap.map((g) => +g.toFixed(2)), cargados, sueltos };
      })()`);
      comp('vagonetas enganchadas: van juntas a la misma velocidad y a su distancia; se guardan, se cargan y se desenganchan',
        Math.abs(r.vel[0] - r.vel[1]) < 0.05 && Math.abs(r.vel[1] - r.vel[2]) < 0.05 && r.vel[0] > 2 && r.gap[0] > 1.25 && r.gap[1] < 1.35
        && r.cargados === '1,2,1' && r.sueltos === '0,1,1', JSON.stringify(r));
    }

    // ---------- Vagonetas cargadas y con TNT (versión 12) ----------
    {
      const o = await ev(`(async () => { const c = {}; for (let x = -14; x < 14; x++) for (let z = -12; z < 12; z++) c[x + ',0,' + z] = B.STONE;
        for (let x = -12; x < 13; x++) { c[x + ',1,0'] = RAIL12.rail; c[x + ',1,6'] = RAIL12.rail; c[x + ',1,-6'] = RAIL12.rail; }
        c['0,1,-6'] = RAIL12.boost + 1; c['0,1,-5'] = POWER7.block;
        return await __mcrf.captureScene({ cells: c }); })()`);
      await juego.fotogramas(5);
      const r = await ev(`(() => { const g = __mcrf, C = g.carts, w = g.world; C.reset();
        const mk = (x, z, cargo) => C.add(C.pieceAt(${o.ox} + x, ${o.oy + 1}, ${o.oz} + z), 0.5, cargo);
        const out = {};
        const a = mk(-4, 0); g.hotbar[g.slot] = B.BRICK; C.cargoClick(a);
        out.cargada = a.cargo === B.BRICK && !!a.cargoMesh;
        C.mount(a); out.noSube = !C.riding;
        const e = mk(-8, 0); e.v = 6; for (let i = 0; i < 60; i++) C.update(1 / 60);
        out.choque = [+e.v.toFixed(2), +a.v.toFixed(2)];
        a.v = 0; e.v = 0;
        C.load(C.serialize());
        const a2 = C.list.find((c) => c.cargo === B.BRICK); out.guardada = !!a2;
        const ax = Math.floor(a2.x), az = Math.floor(a2.z); C.cargoClick(a2);
        out.descargada = a2.cargo === 0 && [[ax, az + 1], [ax, az - 1]].some(([x, z]) => w.get(x, ${o.oy + 1}, z) === B.BRICK);
        C.reset();
        const t1 = mk(-8, 6, B.TNT); mk(4, 6); t1.v = 9;
        for (let i = 0; i < 120; i++) C.update(1 / 60);
        out.tntChoque = C.list.length === 1 && w.get(${o.ox} + 3, ${o.oy + 1}, ${o.oz} + 6) !== RAIL12.rail;
        C.reset();
        g.updatePower(${o.ox}, ${o.oy + 1}, ${o.oz} - 5);
        const t3 = mk(-4, -6, B.TNT); t3.v = 3; let lit = false;
        for (let i = 0; i < 300 && C.list.length; i++) { C.update(1 / 60); lit = lit || t3.fuse > 0; }
        out.tntImpulsora = lit && C.list.length === 0;
        C.reset();
        const t4 = mk(8, 0, B.TNT); mk(10, 0, B.TNT);
        C.light(t4, 0.01); for (let i = 0; i < 120 && C.list.length; i++) C.update(1 / 60);
        out.cadena = C.list.length === 0;
        C.reset();
        return out; })()`);
      comp('vagonetas: se cargan con Ctrl + clic derecho (pesan más, no te subes), se guardan y descargan al lado de la vía',
        r.cargada && r.noSube && r.choque[0] < 0.5 && r.choque[1] > 2.5 && r.guardada && r.descargada, JSON.stringify(r));
      comp('vagoneta con TNT: estalla al chocar fuerte, la impulsora encendida le enciende la mecha y estallan en cadena',
        r.tntChoque && r.tntImpulsora && r.cadena, JSON.stringify(r));
    }

    // ---------- Vagonetas con otros explosivos: mina, perforadora con el detonador, incendiaria ----------
    {
      const o = await ev(`(async () => { const c = {}; for (let x = -14; x < 14; x++) for (let z = -14; z < 14; z++) for (let y = -10; y < 1; y++) c[x + ',' + y + ',' + z] = B.STONE;
        for (let x = -12; x < 13; x++) for (const z of [-10, -5, 5]) c[x + ',1,' + z] = RAIL12.rail;
        return await __mcrf.captureScene({ cells: c }); })()`);
      await juego.fotogramas(5);
      const r = await ev(`(() => { const g = __mcrf, C = g.carts, w = g.world, id = (n) => BLOCKS.findIndex((d) => d && d.name === n && d.explosive); C.reset();
        const mk = (x, z, cargo) => C.add(C.pieceAt(${o.ox} + x, ${o.oy + 1}, ${o.oz} + z), 0.5, cargo);
        const run = (n) => { for (let i = 0; i < n && C.list.length; i++) C.update(1 / 60); };
        const out = {};
        const m = mk(-8, -10, id('Mina')); mk(-6, -10); m.v = 2; run(120); out.mina = !C.list.includes(m); C.reset();
        const d = mk(0, -5, id('Carga perforadora')), dx = Math.floor(d.x), dz = Math.floor(d.z);
        out.detonador = C.detonator(${o.ox}, ${o.oy + 1}, ${o.oz}, 24); run(200);
        out.hondo = 0; for (let y = ${o.oy}; y > ${o.oy - 10}; y--) if (w.get(dx, y, dz) === 0) out.hondo++;
        C.reset();
        const f = mk(-10, 5, id('Bomba incendiaria')); mk(2, 5); f.v = 9; run(200);
        out.fuego = 0; for (let x = -14; x < 14; x++) for (let z = -2; z < 12; z++) for (let y = 0; y < 4; y++) if (w.get(${o.ox} + x, ${o.oy} + y, ${o.oz} + z) === B.FIRE) out.fuego++;
        C.reset();
        return out; })()`);
      comp('vagonetas con explosivos: la mina estalla con un golpe flojo, el detonador enciende la perforadora (pozo) y la incendiaria prende fuego',
        r.mina && r.detonador === 1 && r.hondo >= 8 && r.fuego > 5, JSON.stringify(r));
    }

    // ---------- Vagonetas con fuegos artificiales: el detonador los lanza desde la vagoneta, que queda vacía ----------
    {
      const o = await ev(`(async () => { const c = {}; for (let x = -16; x < 16; x++) for (let z = -8; z < 8; z++) c[x + ',0,' + z] = B.STONE;
        for (let x = -15; x < 16; x++) c[x + ',1,0'] = RAIL12.rail; return await __mcrf.captureScene({ cells: c }); })()`);
      await juego.fotogramas(5);
      const r = await ev(`(() => { const g = __mcrf, C = g.carts; C.reset(); g.rockets = [];
        const bat = BLOCKS.findIndex((d) => d && d.firework && d.firework.shots > 1), cohete = BLOCKS.findIndex((d) => d && d.firework && d.firework.shots === 1);
        const a = C.add(C.pieceAt(${o.ox} - 6, ${o.oy + 1}, ${o.oz}), 0.5, bat), b = C.add(C.pieceAt(${o.ox} + 6, ${o.oy + 1}, ${o.oz}), 0.5, cohete); a.v = 3;
        const n = C.detonator(${o.ox}, ${o.oy + 1}, ${o.oz}, 24); let cohetes = 0;
        for (let i = 0; i < 600; i++) { C.update(1 / 60); g.updateFireworks(1 / 60); cohetes = Math.max(cohetes, g.rockets.length); }
        const out = { n, cohetes, vaciaA: a.cargo === 0, vaciaB: b.cargo === 0, quedan: C.list.length }; C.reset(); return out; })()`);
      comp('vagonetas con fuegos artificiales: el detonador los lanza desde la vagoneta y quedan vacías (sin romperse)',
        r.n === 2 && r.cohetes >= 2 && r.vaciaA && r.vaciaB && r.quedan === 2, JSON.stringify(r));
    }

    // ---------- Empujar una vagoneta andando (es maciza: por detrás la empujas, por un lado no la atraviesas, encima de pie) ----------
    {
      const o = await ev(`(async () => { const c = {}; for (let x = -16; x < 16; x++) for (let z = -8; z < 8; z++) c[x + ',0,' + z] = B.STONE;
        for (let z = -7; z < 8; z++) c['0,1,' + z] = RAIL12.rail; return await __mcrf.captureScene({ cells: c }); })()`);
      await juego.fotogramas(5);
      const r = await ev(`(() => { const g = __mcrf, C = g.carts, p = g.player, w = g.world; C.reset(); p.flying = false;
        const ctl = { forward: true, back: false, left: false, right: false, jump: false, sneak: false, sprint: false };
        const walk = (n) => { for (let i = 0; i < n; i++) { p.update(1 / 60, ctl, w); C.collidePlayer(); C.update(1 / 60); } };
        const c = C.add(C.pieceAt(${o.ox}, ${o.oy + 1}, ${o.oz} + 2), 0.5), z0 = c.z;
        p.pos.set(${o.ox} + 0.5, ${o.oy + 1}, ${o.oz} + 5.5); p.vel.set(0, 0, 0); p.yaw = 0; p.pitch = 0; walk(90);
        const detras = { avanzo: +(z0 - c.z).toFixed(2), pegado: +(p.pos.z - c.z).toFixed(2) };
        C.reset(); const d = C.add(C.pieceAt(${o.ox}, ${o.oy + 1}, ${o.oz}), 0.5);
        p.pos.set(${o.ox} + 3.5, ${o.oy + 1}, ${o.oz} + 0.5); p.vel.set(0, 0, 0); p.yaw = Math.PI / 2; walk(90);
        const lado = { x: +(p.pos.x - ${o.ox}).toFixed(2), quieta: d.v === 0 };
        p.pos.set(d.x, d.y + 2, d.z); p.vel.set(0, 0, 0); ctl.forward = false; walk(60);
        const encima = +(p.pos.y - d.y).toFixed(2);
        C.reset(); return { detras, lado, encima }; })()`);
      comp('vagoneta maciza: andando por detrás la empujas, por un lado no la atraviesas y encima te quedas de pie',
        r.detras.avanzo > 3 && r.detras.pegado < 1.1 && r.lado.x > 1.25 && r.lado.quieta && Math.abs(r.encima - 0.75) < 0.05, JSON.stringify(r));
    }

    // ---------- Vía impulsora encendida: la que llega deprisa sale más deprisa (no se queda en la velocidad de lanzamiento) ----------
    {
      const o = await ev(`(async () => { const c = {}; for (let x = -16; x < 16; x++) for (let z = -4; z < 4; z++) c[x + ',0,' + z] = B.STONE;
        for (let x = -15; x < 16; x++) c[x + ',1,0'] = RAIL12.rail;
        for (const x of [0, 1, 2]) { c[x + ',1,0'] = RAIL12.boost + 1; c[x + ',1,1'] = POWER7.block; }
        return await __mcrf.captureScene({ cells: c }); })()`);
      await juego.fotogramas(5);
      const r = await ev(`(() => { const g = __mcrf, C = g.carts; C.reset();
        for (const x of [0, 1, 2]) g.updatePower(${o.ox} + x, ${o.oy + 1}, ${o.oz} + 1);
        const c = C.add(C.pieceAt(${o.ox} - 8, ${o.oy + 1}, ${o.oz}), 0.5); c.v = 7;
        let enImpulsora = 0; for (let i = 0; i < 120 && c.x < ${o.ox} + 6; i++) { C.update(1 / 60); if (c.piece.boost > 0) enImpulsora++; }
        const out = { antes: 7, despues: +c.v.toFixed(2), enImpulsora }; C.reset(); return out; })()`);
      comp('vía impulsora encendida: una vagoneta que llega a 7 bloques/s sale más deprisa', r.enImpulsora > 0 && r.despues > 8.5, JSON.stringify(r));
    }

    // ---------- Vías y vagonetas que se quedan sin apoyo: la vía cae, la curva de un clic se rompe entera, la vagoneta cae ----------
    {
      const o = await ev(`(async () => { const c = {}; for (let x = -16; x < 16; x++) for (let z = -14; z < 6; z++) for (let y = -2; y < 1; y++) c[x + ',' + y + ',' + z] = B.STONE;
        for (let x = -6; x <= 6; x++) { c[x + ',4,0'] = B.STONE; c[x + ',5,0'] = RAIL12.rail; }
        return await __mcrf.captureScene({ cells: c }); })()`);
      await juego.fotogramas(5);
      const r = await ev(`(async () => { const g = __mcrf, w = g.world, C = g.carts, n = (q) => BLOCKS.findIndex((d) => d && d.name === q); C.reset(); g.collapse.mode = 'no';
        g.hotbar[g.slot] = n('Curva de vía de radio 2,5 a la derecha'); g.lastDir = { x: 0, y: 0, z: -1 };
        g.target = { x: ${o.ox} - 8, y: ${o.oy}, z: ${o.oz} - 8, id: B.STONE, n: [0, 1, 0], t: 1 }; g.targetCart = null; g.player.sneaking = false; g.placeBlock();
        const c = C.add(C.pieceAt(${o.ox} + 2, ${o.oy + 5}, ${o.oz}), 0.5);
        // se quita la losa bajo x = 1..3 (la vagoneta está en x = 2): la vía de encima cae al suelo y la vagoneta también
        for (const x of [1, 2, 3]) g.setBlock(${o.ox} + x, ${o.oy + 4}, ${o.oz}, 0);
        g.setBlock(${o.ox} - 8, ${o.oy}, ${o.oz} - 8, 0);   // y el apoyo de una pieza de la curva
        g.playing = true; await new Promise((res) => setTimeout(res, 2500)); g.playing = false;
        let viaAbajo = 0, viaFlotando = 0, curva = 0;
        for (const x of [1, 2, 3]) { if (BLOCKS[w.get(${o.ox} + x, ${o.oy + 1}, ${o.oz})].rail) viaAbajo++; if (BLOCKS[w.get(${o.ox} + x, ${o.oy + 5}, ${o.oz})].rail) viaFlotando++; }
        for (let x = -10; x < 0; x++) for (let z = -14; z < -6; z++) if (BLOCKS[w.get(${o.ox} + x, ${o.oy + 1}, ${o.oz} + z)].trackKit) curva++;
        const out = { viaAbajo, viaFlotando, curva, vagonetaY: +(c.y - ${o.oy}).toFixed(2), enVia: !!c.piece }; C.reset(); return out; })()`);
      comp('sin apoyo: la vía cae y sigue siendo vía, la curva de un clic se rompe entera y la vagoneta cae sobre la vía caída',
        r.viaAbajo === 3 && r.viaFlotando === 0 && r.curva === 0 && r.vagonetaY < 1.5 && r.enVia, JSON.stringify(r));
    }

    // ---------- Las explosiones de las armas (granada, cañón...) encienden la TNT y los explosivos en vez de romperlos ----------
    {
      const r = await ev(`(async () => { const c = {}; for (let x = -10; x < 10; x++) for (let z = -10; z < 10; z++) c[x + ',0,' + z] = B.STONE;
        const o = await __mcrf.captureScene({ cells: c }), g = __mcrf, w = g.world, sup = BLOCKS.findIndex((d) => d && d.name === 'Súper TNT');
        g.setBlock(o.ox + 1, o.oy + 1, o.oz, sup); g.setBlock(o.ox + 6, o.oy + 1, o.oz + 6, B.TNT);
        g.siege.endBlast({ power: 2.2, x: o.ox + 0.5, y: o.oy + 1.2, z: o.oz + 0.5 }, o.ox, o.oy + 1, o.oz, SIEGE_AMMO.granada);
        g.siege.damageBlock(o.ox + 6, o.oy + 1, o.oz + 6, 3, 'ball');
        const out = { superEncendida: !!(g.armed && g.armed.has(g.cellKey(o.ox + 1, o.oy + 1, o.oz))), tntEncendida: w.get(o.ox + 6, o.oy + 1, o.oz + 6) === B.TNT_LIT };
        if (g.armed) g.armed.clear(); g.setBlock(o.ox + 1, o.oy + 1, o.oz, 0); g.setBlock(o.ox + 6, o.oy + 1, o.oz + 6, 0);
        return out; })()`);
      comp('armas: la explosión de una granada enciende la súper TNT de al lado y una bala de cañón enciende la TNT', r.superEncendida && r.tntEncendida, JSON.stringify(r));
    }

    // ---------- Choques entre vagonetas en una esquina y contra el final de la vía: rebotan, no se quedan metidas ni pegadas ----------
    {
      const o = await ev(`(async () => { const c = {}, R = RAIL12.rail; for (let x = -16; x < 16; x++) for (let z = -16; z < 16; z++) c[x + ',0,' + z] = B.STONE;
        for (let z = 0; z < 13; z++) c['0,1,' + z] = R; for (let x = 1; x < 13; x++) c[x + ',1,0'] = R;
        for (let x = -12; x <= -6; x++) c[x + ',1,-8'] = R;
        return await __mcrf.captureScene({ cells: c }); })()`);
      const r = await ev(`(() => { const g = __mcrf, C = g.carts; C.reset(); g.player.pos.set(${o.ox}, ${o.oy + 10}, ${o.oz} + 20); g.player.flying = true;
        const toward = (p, q) => Math.sign(p.t[0] * (q.x - p.x) + p.t[2] * (q.z - p.z)) || 1;
        let a = C.add(C.pieceAt(${o.ox}, ${o.oy + 1}, ${o.oz} + 8), 0.5), b = C.add(C.pieceAt(${o.ox} + 8, ${o.oy + 1}, ${o.oz}), 0.5);
        a.v = 5 * toward(a, b); b.v = 5 * toward(b, a);
        for (let i = 0; i < 240; i++) C.update(1 / 60);
        const esquina = +Math.hypot(a.x - b.x, a.z - b.z).toFixed(2);
        // tres contra el tope del final de la vía
        C.reset(); const L = [-11, -9, -7].map((x) => C.add(C.pieceAt(${o.ox} + x, ${o.oy + 1}, ${o.oz} - 8), 0.5));
        let minD = 9; for (let i = 0; i < 240; i++) { for (const c of L) c.v = -4 * Math.sign(c.t[0]); C.update(1 / 60); for (let k = 0; k < 2; k++) minD = Math.min(minD, Math.abs(L[k + 1].x - L[k].x)); }
        C.reset(); return { esquina, minD: +minD.toFixed(2) }; })()`);
      comp('choques: en una esquina rebotan y se separan; empujadas contra el tope no se meten una en otra', r.esquina > 3 && r.minD > 0.85, JSON.stringify(r));
    }

    // ---------- Desvío, vía detectora, vía de descarga y vagoneta de carga ----------
    {
      const o = await ev(`(async () => { const c = {}, R = RAIL12.rail; for (let x = -16; x < 16; x++) for (let z = -16; z < 16; z++) c[x + ',0,' + z] = B.STONE;
        for (let z = 1; z <= 8; z++) c['0,1,' + z] = R; c['0,1,0'] = RAIL12.switchRail + 0; for (let z = -8; z <= -1; z++) c['0,1,' + z] = R; for (let x = 1; x <= 8; x++) c[x + ',1,0'] = R;
        for (let x = -8; x <= 8; x++) c[x + ',1,10'] = R; c['0,1,10'] = RAIL12.detector + 1; c['0,1,11'] = POWER7.wire; c['1,1,11'] = POWER7.wire;
        for (let x = -10; x <= 10; x++) c[x + ',1,-12'] = R; c['2,1,-12'] = RAIL12.unload + 1;
        return await __mcrf.captureScene({ cells: c }); })()`);
      await juego.fotogramas(5);
      const r = await ev(`(async () => { const g = __mcrf, C = g.carts, w = g.world; g.player.pos.set(${o.ox} - 6, ${o.oy + 6}, ${o.oz} + 18); g.player.flying = true;
        const run = (c, v, n) => { c.v = v; for (let i = 0; i < n; i++) C.update(1 / 60); };
        const out = {};
        C.reset(); let c = C.add(C.pieceAt(${o.ox}, ${o.oy + 1}, ${o.oz} + 6), 0.5); run(c, -6 * Math.sign(c.t[2]), 150);
        out.recto = +(c.z - ${o.oz}).toFixed(1);
        g.setBlock(${o.ox}, ${o.oy + 1}, ${o.oz}, BLOCKS[w.get(${o.ox}, ${o.oy + 1}, ${o.oz})].switchTo);
        C.reset(); c = C.add(C.pieceAt(${o.ox}, ${o.oy + 1}, ${o.oz} + 6), 0.5); run(c, -6 * Math.sign(c.t[2]), 150);
        out.cambiado = +(c.x - ${o.ox}).toFixed(1);
        C.reset(); c = C.add(C.pieceAt(${o.ox} - 3, ${o.oy + 1}, ${o.oz} + 10), 0.5); c.v = 3 * Math.sign(c.t[0]);
        let cable = false; for (let i = 0; i < 120; i++) { C.update(1 / 60); if (w.get(${o.ox} + 1, ${o.oy + 1}, ${o.oz} + 11) === POWER7.wire + 1) cable = true; }
        for (let i = 0; i < 60; i++) C.update(1 / 60);
        out.cable = cable; out.apagado = w.get(${o.ox} + 1, ${o.oy + 1}, ${o.oz} + 11) === POWER7.wire;
        C.reset(); c = C.add(C.pieceAt(${o.ox} - 6, ${o.oy + 1}, ${o.oz} - 12), 0.5, 0, null, true);
        for (const id of [B.PLANKS, B.COBBLE, B.DIRT, B.PLANKS]) { g.hotbar[g.slot] = id; C.cargoClick(c); }
        g.hotbar[g.slot] = B.TNT; C.cargoClick(c);
        out.carga = c.load.length;
        const sv = JSON.parse(JSON.stringify(C.serialize())); C.load(sv); c = C.list[0]; out.guardada = c.big && c.load.length;
        run(c, 4 * Math.sign(c.t[0]), 200);
        let dejados = 0; for (let x = -1; x <= 5; x++) for (let z = -15; z <= -9; z++) for (let y = 1; y <= 3; y++) if ([B.PLANKS, B.COBBLE, B.DIRT].includes(w.get(${o.ox} + x, ${o.oy} + y, ${o.oz} + z))) dejados++;
        out.descarga = c.load.length + '/' + dejados;
        C.reset(); return out; })()`);
      comp('desvío (recto y cambiado), vía detectora (enciende el cable y se apaga), vagoneta de carga (carga, se guarda) y vía de descarga',
        r.recto < -5 && r.cambiado > 4 && r.cable && r.apagado && r.carga === 3 && r.guardada === 3 && r.descarga === '0/3', JSON.stringify(r));
    }

    // ---------- Puertas lógicas ----------
    {
      const o = await ev(`(async () => { const c = {}; for (let x = -12; x < 12; x++) for (let z = -6; z < 6; z++) c[x + ',0,' + z] = B.STONE;
        return await __mcrf.captureScene({ cells: c }); })()`);
      const r = await ev(`(async () => { const g = __mcrf, w = g.world, wait = (ms) => new Promise((res) => setTimeout(res, ms)), out = {};
        const y = ${o.oy + 1}, P = POWER7.block; g.playing = true;
        for (let k = 0; k < 4; k++) {
          const x = ${o.ox} - 9 + k * 6, z = ${o.oz}, base = LOGIC12.items[k];
          g.setBlock(x, y, z, base); g.updatePower(x, y, z);   // mirando al norte: izquierda x-1, derecha x+1, detrás z+1
          let s = '';
          for (const [l, rr, b] of [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1]]) {
            g.setBlock(x - 1, y, z, l ? P : B.AIR); g.setBlock(x + 1, y, z, rr ? P : B.AIR); g.setBlock(x, y, z + 1, b ? P : B.AIR); g.updatePower(x, y, z);
            await wait(350);
            s += BLOCKS[w.get(x, y, z)].logicGate.on ? '1' : '0';
          }
          out[BLOCKS[base].name.replace('Puerta lógica ', '')] = s;
        }
        g.playing = false; return out; })()`);
      comp('puertas lógicas: tablas de verdad de Y, O, NO y O exclusiva', r.Y === '00010' && r.O === '01111' && r.NO === '11110' && r['O exclusiva'] === '01100', JSON.stringify(r));
    }

    // ---------- Locomotora: tira del tren, para en la estación y sigue al encenderla ----------
    {
      const o = await ev(`(async () => { const c = {}; for (let x = -20; x < 20; x++) for (let z = -4; z < 4; z++) c[x + ',0,' + z] = B.STONE;
        for (let x = -18; x <= 18; x++) c[x + ',1,0'] = RAIL12.rail; c['6,1,0'] = RAIL12.boost + 1;
        return await __mcrf.captureScene({ cells: c }); })()`);
      const r = await ev(`(async () => { const g = __mcrf, C = g.carts, run = (n) => { for (let i = 0; i < n; i++) C.update(1 / 60); };
        g.player.pos.set(${o.ox}, ${o.oy + 6}, ${o.oz} + 8); g.player.flying = true; C.reset();
        const y = ${o.oy + 1}, at = (x) => C.pieceAt(${o.ox} + x, y, ${o.oz});
        const L = C.add(at(-8), 0.5, 0, null, 'loco'), a = C.add(at(-10), 0.5), b = C.add(at(-12), 0.5);
        C.linkToggle(L, a); C.linkToggle(a, b);
        L.front = Math.sign(L.t[0]) || 1; L.loco.gear = 1; L.loco.thr = 0.75;
        run(150); const vMax = +Math.abs(L.v).toFixed(1);
        run(300); const parada = { x: +(L.x - ${o.ox}).toFixed(1), v: +L.v.toFixed(2), orden: L.x > a.x && a.x > b.x };
        g.setBlock(${o.ox} + 6, y, ${o.oz}, RAIL12.boost + 3);
        run(90); const sigue = +(L.x - ${o.ox}).toFixed(1);
        const sv = JSON.parse(JSON.stringify(C.serialize())); C.load(sv); const L2 = C.list.find((c) => c.loco);
        const guardada = !!L2 && L2.loco.thr === 0.75 && L2.links.length === 1;
        C.reset(); return { vMax, parada, sigue, guardada }; })()`);
      comp('locomotora: tira de dos vagonetas, para en la estación (vía impulsora apagada) con el tren en orden, sigue al encenderla y se guarda',
        r.vMax > 4 && Math.abs(r.parada.x - 6.5) < 1 && r.parada.v === 0 && r.parada.orden && r.sigue > 8 && r.guardada, JSON.stringify(r));
    }

    // ---------- Vagoneta cañón ----------
    {
      const o = await ev(`(async () => { const c = {}; for (let x = -20; x < 20; x++) for (let z = -4; z < 4; z++) c[x + ',0,' + z] = B.STONE;
        for (let x = -18; x <= 18; x++) c[x + ',1,0'] = RAIL12.rail;
        return await __mcrf.captureScene({ cells: c }); })()`);
      const r = await ev(`(async () => { const g = __mcrf, C = g.carts, S = g.siege; C.reset(); g.playing = true;
        const c = C.add(C.pieceAt(${o.ox}, ${o.oy + 1}, ${o.oz}), 0.5, 0, null, 'cannon');
        C.mount(c); g.player.yaw = -Math.PI / 2; g.lastDir = { x: 1, y: 0.2, z: 0 };
        const n0 = S.shots.length; C.fire(); const n1 = S.shots.length; const shot = S.shots[n1 - 1];
        const recoil = +(c.v * Math.sign(c.t[0])).toFixed(2); C.fire(); const n2 = S.shots.length;
        C.pickAmmo(2); const ammo = c.cannon.ammo;
        C.dismount(); C.reset(); g.playing = false;
        return { disparo: n1 - n0, haciaX: shot && shot.vx > 0, recoil, recargando: n2 === n1, ammo }; })()`);
      comp('vagoneta cañón: dispara hacia donde miras, retrocede por la vía y no vuelve a disparar mientras recarga',
        r.disparo >= 1 && r.haciaX && r.recoil < -0.5 && r.recargando && r.ammo === 2, JSON.stringify(r));
    }

    // ---------- Ascensor de plataforma ----------
    {
      const o = await ev(`(async () => { const c = {}; for (let x = -8; x < 8; x++) for (let z = -8; z < 8; z++) c[x + ',0,' + z] = B.STONE;
        for (const fy of [4, 9]) for (let x = -5; x <= -1; x++) for (let z = -1; z <= 3; z++) c[x + ',' + fy + ',' + z] = B.STONE;
        for (const by of [1, 5, 10]) { c['-3,' + by + ',1'] = B.STONE; c['-2,' + by + ',1'] = LIFT12.button + 3; }
        for (let x = 0; x < 3; x++) for (let z = 0; z < 3; z++) c[x + ',14,' + z] = B.STONE;
        return await __mcrf.captureScene({ cells: c }); })()`);
      const r = await ev(`(async () => { const g = __mcrf, L = g.lifts, P = g.player.pos, oy = ${o.oy}; g.playing = true; L.reset();
        const run = (n) => { for (let i = 0; i < n; i++) { L.update(1 / 30); L.collidePlayer(); } };
        g.hotbar[g.slot] = LIFT12.big; g.lastDir = { x: 0, y: -1, z: -0.1 };
        g.target = { x: ${o.ox} + 1, y: oy, z: ${o.oz} + 1, id: B.STONE, n: [0, 1, 0], t: 1 }; g.targetCart = null; g.targetLift = null; g.player.sneaking = false; g.placeBlock();
        const l = L.list[0]; if (!l) return { puesta: false };
        const out = { paradas: L.stops(l).map((y) => +(y - oy).toFixed(2)) };
        g.player.flying = false; P.set(${o.ox} + 1.5, l.y, ${o.oz} + 1.5); g.player.vel.set(0, 0, 0);
        g.interact({ x: ${o.ox} - 2, y: oy + 10, z: ${o.oz} + 1, id: LIFT12.button + 3 }); run(120);
        out.llamado = [+(l.y - oy).toFixed(2), +(P.y - oy).toFixed(2)];
        L.go(l); run(60); out.siguiente = +(l.y - oy).toFixed(2);
        L.go(l); run(200); out.vuelta = +(l.y - oy).toFixed(2);
        const sv = JSON.parse(JSON.stringify(L.serialize())); L.load(sv); out.guardado = L.list.length === 1 && L.list[0].size === 3;
        L.reset(); g.player.flying = true; g.playing = false; return out; })()`);
      comp('ascensor de plataforma: el botón lo llama a su piso (llevándote encima), clic derecho al piso siguiente, se guarda',
        r.paradas && r.paradas.join() === '1.25,5,10,12' && r.llamado[0] === 10 && Math.abs(r.llamado[1] - 10) < 0.05 && r.siguiente === 12 && r.vuelta === 1.25 && r.guardado, JSON.stringify(r));
    }

    // ---------- Cascotes que vuelan en las explosiones ----------
    {
      const o = await ev(`(async () => { const c = {}; for (let x = -10; x < 10; x++) for (let z = -10; z < 10; z++) c[x + ',0,' + z] = B.GRASS;
        for (let x = -3; x <= 3; x++) for (let y = 1; y <= 5; y++) c[x + ',' + y + ',2'] = B.BRICK;
        return await __mcrf.captureScene({ cells: c }); })()`);
      const r = await ev(`(async () => { const g = __mcrf, D = g.debris; D.reset();
        g.explode(${o.ox}, ${o.oy} + 2, ${o.oz} + 1); const n = D.list.length, y0 = D.list.map((d) => d.mesh.position.y);
        for (let i = 0; i < 20; i++) D.update(1 / 60); const vuelan = D.list.some((d, i) => d.mesh.position.y > y0[i] + 0.1);
        for (let i = 0; i < 900; i++) D.update(1 / 60);
        return { n, vuelan, quedan: D.list.length }; })()`);
      comp('cascotes: una explosión lanza trozos de lo roto, que vuelan y desaparecen solos', r.n >= 8 && r.vuelan && r.quedan === 0, JSON.stringify(r));
    }

    // ---------- Cada objeto de vagoneta pone la suya ----------
    {
      const o = await ev(`(async () => { const c = {}; for (let x = -8; x < 8; x++) for (let z = -3; z < 3; z++) c[x + ',0,' + z] = B.STONE;
        for (let x = -7; x <= 7; x++) c[x + ',1,0'] = RAIL12.rail; return await __mcrf.captureScene({ cells: c }); })()`);
      const r = await ev(`(() => { const g = __mcrf, C = g.carts; C.reset(); const out = {};
        [['normal', RAIL12.cart], ['carga', RAIL12.bigCart], ['tnt', RAIL12.tntCart], ['loco', RAIL12.loco], ['cannon', RAIL12.cannonCart]].forEach(([k, id], i) => {
          g.hotbar[g.slot] = id; C.placeOn({ x: ${o.ox} - 6 + i * 3, y: ${o.oy + 1}, z: ${o.oz} });
          const c = C.list[C.list.length - 1]; out[k] = c ? (c.kind || 'normal') + (c.cargo === B.TNT ? '+tnt' : '') : null; });
        C.reset(); return out; })()`);
      comp('cada objeto pone su vagoneta: la normal sin borde de madera, la de carga, la de TNT, la locomotora y la del cañón',
        r.normal === 'normal' && r.carga === 'big' && r.tnt === 'normal+tnt' && r.loco === 'loco' && r.cannon === 'cannon', JSON.stringify(r));
    }

    // ---------- Vías impulsoras en tira: la energía pasa de una a otra ----------
    {
      const o = await ev(`(async () => { const c = {}; for (let x = -14; x < 14; x++) for (let z = -4; z < 4; z++) c[x + ',0,' + z] = B.STONE;
        for (let x = -10; x <= 9; x++) c[x + ',1,0'] = RAIL12.boost + 1;
        for (let x = -12; x <= -11; x++) c[x + ',1,0'] = RAIL12.rail; for (let x = 10; x <= 12; x++) c[x + ',1,0'] = RAIL12.rail;
        return await __mcrf.captureScene({ cells: c }); })()`);
      const r = await ev(`(async () => { const g = __mcrf, w = g.world, y = ${o.oy + 1}, z = ${o.oz}, X = (i) => ${o.ox} - 10 + i;
        const estado = () => { let s = ''; for (let i = 0; i < 20; i++) { const d = BLOCKS[w.get(X(i), y, z)]; s += !d.boostRail ? '-' : d.boostRail.on ? '1' : '0'; } return s; };
        const out = {};
        g.setBlock(X(5), y, z + 1, POWER7.block); g.updatePower(X(5), y, z + 1); out.encendida = estado();
        g.setBlock(X(5), y, z + 1, B.AIR); g.updatePower(X(5), y, z + 1); out.apagada = estado();
        g.setBlock(X(0), y, z + 1, POWER7.block); g.updatePower(X(0), y, z + 1); out.desdeElPrincipio = estado();
        g.target = { x: X(4), y, z, id: w.get(X(4), y, z), n: [0, 1, 0], t: 1 }; g.targetCart = null; g.targetLift = null; g.targetMob = null; g.player.sneaking = false; g.breakBlock();
        out.rota = estado();
        g.setBlock(X(0), y, z + 1, B.AIR); g.updatePower(X(0), y, z + 1);
        return out; })()`);
      comp('vías impulsoras seguidas: la que tiene energía la pasa a las de al lado (hasta 8), y se apagan al quitarla o romper la tira',
        r.encendida === '11111111111111000000' && r.apagada === '0'.repeat(20) && r.desdeElPrincipio === '111111111000' + '0'.repeat(8) && r.rota === '1111-0000000' + '0'.repeat(8), JSON.stringify(r));
    }

    // ---------- La tarjeta gráfica se pierde y vuelve: el mundo se rehace entero ----------
    {
      const o = await ev(`(async () => { const c = {}; for (let x = -16; x < 16; x++) for (let z = -16; z < 16; z++) { c[x + ',0,' + z] = B.GRASS; if ((x + z) % 5 === 0) c[x + ',1,' + z] = B.BRICK; }
        return await __mcrf.captureScene({ cells: c }); })()`);
      await ev(`(() => { const g = __mcrf; g.captureMode = false; g.playing = true; g.player.flying = true; g.player.pos.set(${o.ox} - 10, ${o.oy + 6}, ${o.oz} - 10); return 0; })()`);
      await juego.fotogramas(20);
      const vis = `(() => { const g = __mcrf; return g.chunks.chunks.filter((c) => c.solid && c.solid.visible && c.solid.parent).length; })()`;
      const antes = await ev(vis);
      await ev(`(window.__lc = __mcrf.renderer.getContext().getExtension('WEBGL_lose_context'), __lc.loseContext(), 0)`);
      await new Promise((res) => setTimeout(res, 800));
      const parado = await ev(`!!__mcrf.glDown`);
      await ev(`(__lc.restoreContext(), 0)`);
      await new Promise((res) => setTimeout(res, 500)); await juego.fotogramas(60);
      const despues = await ev(vis), vuelto = await ev(`!__mcrf.glDown && !__mcrf.renderer.getContext().isContextLost()`);
      await ev(`(__mcrf.playing = false, __mcrf.captureMode = true, 0)`);
      comp('tarjeta gráfica perdida: el juego espera sin dibujar y, al volver, rehace todo el mundo', antes > 0 && parado && vuelto && despues === antes, JSON.stringify({ antes, parado, vuelto, despues }));
    }

    // ---------- La copia (copytools.js, mirror.js): rehacer, vista previa, espejo, fijarla, ajustar la selección y repetirla ----------
    {
      const o = await ev(`(async () => { const c = {}; for (let x = -20; x < 20; x++) for (let z = -20; z < 20; z++) c[x + ',0,' + z] = B.STONE; return await __mcrf.captureScene({ cells: c }); })()`);
      const r = await ev(`(async () => { const g = __mcrf, w = g.world, out = {}, [X, Y, Z] = [${o.ox - 15}, ${o.oy + 1}, ${o.oz - 15}], K = (c) => g.buildKey('Key' + c);
        g.playing = true; g.undoStack.length = 0; if (!g.buildMode) g.toggleBuildMode();
        const esc = BLOCKS.findIndex((b) => b && b.stair), cartel = BLOCKS.findIndex((b) => b && b.sign && !signStyle(b).merge), losa = BLOCKS.findIndex((b, i) => b && /^Losa/.test(b.name) && WETTABLE[i]);
        out.ids = [esc, cartel, losa];
        const foto = () => JSON.stringify([[...w.data], [...w.signs].sort((a, b) => a[0] - b[0]), [...w.wet].sort((a, b) => a[0] - b[0]), [...w.paint].sort((a, b) => a[0] - b[0]), [...w.shape].sort((a, b) => a[0] - b[0])]);
        // Una cosa con todo: escalera hacia el oeste, cartel con texto, losa con agua y un bloque pintado por el este.
        const st = [0, 1, 2, 3].map((k) => esc + k), pv = BLOCKS.findIndex((b) => b && b.paint);
        w.data[g.cellKey(X, Y, Z)] = st[1]; g.setBlock(X + 1, Y, Z, B.PLANKS); g.setBlock(X + 2, Y, Z, cartel); g.setBlock(X, Y, Z + 1, losa);
        w.signs.set(g.cellKey(X + 2, Y, Z), ['HOLA', '', '', '']); g.setWet(X, Y, Z + 1, 0); g.applyPaintKeys([g.cellKey(X + 1, Y, Z) * 6 + 0, pv]);
        out.puesto = [w.signs.size, w.wet.size, w.paint.size];
        // Vaciar, deshacer, rehacer y volver a deshacer.
        const f0 = foto(); g.sel.a = [X, Y, Z]; g.sel.b = [X + 2, Y, Z + 1]; K('C'); K('K'); const f1 = foto();
        out.vacio = [w.signs.size, w.wet.size, w.paint.size]; g.undo(); out.deshace = foto() === f0; K('Y'); out.rehace = foto() === f1; g.undo(); out.otra = foto() === f0;
        // Lo mismo con un bloque quitado a mano (el cartel), y algo nuevo vacía lo que se podía rehacer.
        g.handAction(() => g.setBlock(X + 2, Y, Z, 0)); const f2 = foto(); g.undo(); out.mano = foto() === f0; g.redo(); out.manoR = foto() === f2; g.undo();
        out.hay = g.redoStack.length; g.handAction(() => g.setBlock(X + 8, Y, Z, B.STONE)); out.queda = g.redoStack.length; g.undo(); g.redoStack.length = 0;
        // Voltear: la escalera mira al otro lado y está en el otro extremo, la pintura pasa a la otra cara; dos veces, como estaba.
        const cb = g.clipboard, v = flipClip(cb, 'x');
        out.espejo = cb.data[0] === st[1] && v.data[2] === st[3] && v.paint[0][1] === 1 && v.signs[0][0] === 0;
        const j = (c) => JSON.stringify([c.sx, c.sz, [...c.data], c.signs, c.wet, c.paint, c.shape]);
        out.doble = j(flipClip(v, 'x')) === j(cb) && j(flipClip(flipClip(cb, 'z'), 'z')) === j(cb) && j(rotateClip(rotateClip(rotateClip(rotateClip(cb))))) === j(cb);
        // Fila de 4 hacia el este con 1 libre: todas en un solo deshacer.
        g.copy.setRepeat(4, 1, [1, 0, 0]); const pila = g.undoStack.length; g.target = { x: X, y: Y - 1, z: Z + 5, n: [0, 1, 0], id: B.STONE, t: 3 };
        g.pasteAll(); out.fila = [0, 1, 2, 3].every((k) => w.get(X + 4 * k, Y, Z + 5) === st[1] && w.signs.has(g.cellKey(X + 4 * k + 2, Y, Z + 5)) && w.wetAt(X + 4 * k, Y, Z + 6));
        out.unDeshacer = g.undoStack.length - pila; const f3 = foto(); g.undo(); out.filaFuera = foto() === f0; g.redo(); out.filaVuelve = foto() === f3; g.undo();
        // Vista previa, con las cuatro copias; Retroceso la quita y girar la devuelve.
        g.updateBuildVisuals(); const G = g.copy.ghost;
        out.previa = [G.copies.length, G.parts.length > 0, G.group.visible, g.pasteBox.scale.x.toFixed(2)]; out.sitio = G.copies[1].position.x - G.copies[0].position.x;
        g.copy.hide(); g.updateBuildVisuals(); out.quitada = !G.group.visible; K('O'); g.updateBuildVisuals(); out.vuelve = g.copy.ghost.group.visible && g.copy.ghost !== G; g.copy.setRepeat(1, 0, [1, 0, 0]);
        // Fijada: las flechas la mueven según la mirada (yaw 0: hacia z-), y se pega donde está aunque se apunte a otro sitio.
        g.player.yaw = 0; g.player.pitch = 0; K('F'); const p0 = g.copy.pin.slice(); g.copy.key('ArrowUp'); g.copy.key('ArrowRight'); g.copy.key('PageUp'); g.copy.wheel(true);
        out.fija = g.copy.pin.map((q, i) => q - p0[i]).join(); g.target = null; const [a, b, c] = g.copy.pin; g.pasteAll(); out.enSuSitio = g.clipboard.data.every((d, i) => !d || w.get(a + i % g.clipboard.sx, b, c + Math.floor(i / g.clipboard.sx)) === d); g.undo();
        g.tools.exit(); out.suelta = g.copy.pin === null && g.tools.mode === null;
        // Ajustar la selección: moverla y sacar o meter el lado al que se mira.
        g.sel.a = [X, Y, Z + 5]; g.sel.b = [X + 2, Y, Z + 7]; K('J'); g.copy.key('ArrowLeft'); g.copy.wheel(true); g.copy.wheel(true); g.copy.wheel(false); const s = g.selBounds();
        out.sel = [s.x0 - X, s.x1 - X, s.z0 - Z, s.z1 - Z].join(); g.toggleBuildMode(); out.fin = g.tools.mode;
        g.updateBuildVisuals(); out.sinPrevia = !g.copy.ghost.group.visible; g.clipboard = null; g.sel.a = g.sel.b = null; g.playing = false;
        return out; })()`);
      comp('deshacer y rehacer: bloques, textos de carteles, agua de las losas y pintura, también a mano; algo nuevo vacía lo que se podía rehacer',
        r.puesto.join() === '1,1,1' && r.vacio.join() === '0,0,0' && r.deshace && r.rehace && r.otra && r.mano && r.manoR && r.hay === 1 && r.queda === 0, JSON.stringify(r));
      comp('voltear la copia: la escalera, el cartel y la pintura, al otro lado; dos veces (o girada cuatro), como estaba', r.espejo && r.doble);
      comp('repetir en fila: cuatro copias con sus textos y su agua, en un solo deshacer', r.fila && r.unDeshacer === 1 && r.filaFuera && r.filaVuelve);
      comp('vista previa de la copia: las cuatro de la fila; se quita y vuelve al girar', r.previa.join() === '4,true,true,15.02' && r.sitio === 4 && r.quitada && r.vuelve && r.sinPrevia);
      comp('copia fijada: se mueve con las flechas y la rueda, y se pega donde está', r.fija === '1,1,-2' && r.enSuSitio && r.suelta);
      comp('ajustar la selección: moverla con las flechas y agrandarla con la rueda', r.sel === '-1,1,4,7' && r.fin === null, r.sel);
    }

    // ---------- Herramientas de construcción (buildtools.js): tejado en L, pincel de terreno, terrazas, guía, regla y rejilla ----------
    {
      const o = await ev(`(async () => { const c = {}; for (let x = -30; x < 30; x++) for (let z = -20; z < 20; z++) { const h = x >= 0 ? Math.floor(x / 5) : 0; for (let y = 0; y <= h; y++) c[x + ',' + y + ',' + z] = y === h ? B.GRASS : B.DIRT; }
        const inL = (x, z) => (x >= 0 && x <= 10 && z >= 0 && z <= 6) || (x >= 0 && x <= 6 && z >= 7 && z <= 12);
        for (let x = 0; x <= 10; x++) for (let z = 0; z <= 12; z++) if (inL(x, z) && [[1,0],[-1,0],[0,1],[0,-1]].some(([a, b]) => !inL(x + a, z + b))) for (let y = 1; y <= 3; y++) c[(x - 28) + ',' + y + ',' + (z - 16)] = B.PLANKS;
        return await __mcrf.captureScene({ cells: c }); })()`);
      const r = await ev(`(() => { const g = __mcrf, T = g.tools, w = g.world, O = [${o.ox}, ${o.oy}, ${o.oz}], out = {};
        g.playing = true; g.hotbar[g.slot] = B.PLANKS;
        const top = (x, z) => { const c = T.surface(O[0] + x, O[2] + z); return c ? c.y - O[1] : null; };
        // Tejado a cuatro aguas sobre la casa en L: nada sobre el rincón de fuera de la L, y la planta tiene 11x7 + 7x6 celdas.
        g.sel.a = [O[0] - 28, O[1] + 1, O[2] - 16]; g.sel.b = [O[0] - 18, O[1] + 3, O[2] - 4];
        out.planta = T.footprint(g.selBounds()).size;
        out.tejado = g.buildRoof({ mat: 0, style: 'hip', pitch: 'steep', eave: false });
        let fuera = 0; for (let y = 4; y < 12; y++) fuera += w.get(O[0] - 20, O[1] + y, O[2] - 6) !== B.AIR ? 1 : 0;
        out.rincon = fuera; out.sobreAla = false; for (let y = 4; y < 12; y++) if (w.get(O[0] - 25, O[1] + y, O[2] - 6) !== B.AIR) out.sobreAla = true;
        g.sel.a = g.sel.b = null;
        // Pincel: subir (más en el centro), deshacer el trazo entero, allanar y no tocar la casa.
        T.startBrush('raise', 3);
        g.target = { x: O[0] - 10, y: O[1], z: O[2], n: [0, 1, 0] };
        for (let i = 0; i < 6; i++) T.rightClick(0.22);
        T.endStroke();
        out.centro = top(-10, 0); out.borde = top(-7, 0); out.fuera = top(-5, 0);
        const pila = g.undoStack.length; g.undo(); out.deshecho = top(-10, 0); out.pila = pila;
        T.brush.op = 'flatten'; T.brush.r = 4; g.target = { x: O[0] + 10, y: O[1] + 2, z: O[2], n: [0, 1, 0] };
        for (let i = 0; i < 12; i++) T.rightClick(0.22); T.endStroke();
        out.llano = [7, 9, 10, 11, 13].map((x) => top(x, 0));
        const encima = w.get(O[0] - 25, O[1] + 4, O[2] - 16); T.brush.op = 'raise'; g.target = { x: O[0] - 25, y: O[1] + 3, z: O[2] - 16, n: [0, 1, 0] }; for (let i = 0; i < 4; i++) T.rightClick(0.22); T.endStroke();
        out.casa = w.get(O[0] - 25, O[1] + 2, O[2] - 16) === B.PLANKS && w.get(O[0] - 25, O[1] + 4, O[2] - 16) === encima;
        T.exit(); out.salir = T.mode;
        // Terrazas de 3 en la ladera (x 5..25), con muro de adoquín.
        g.hotbar[g.slot] = B.COBBLE;
        g.sel.a = [O[0] + 5, O[1] + 1, O[2] + 5]; g.sel.b = [O[0] + 25, O[1] + 5, O[2] + 15];
        T.terraces({ step: 3, parapet: false });
        const alturas = new Set(); let muros = 0;
        for (let x = 6; x <= 24; x++) { const t = top(x, 10); if (t === null) muros++; else alturas.add(t); }
        out.terrazas = [...alturas].sort(); out.muros = muros;
        g.sel.a = g.sel.b = null;
        // Regla
        T.setMode('ruler'); g.target = { x: O[0], y: O[1] + 5, z: O[2], n: [0, 1, 0] }; T.rightClick(0);
        g.target = { x: O[0] + 4, y: O[1] + 8, z: O[2] + 3, n: [0, 1, 0] }; T.rightClick(0); T.update(0.016);
        out.regla = document.getElementById('toolInfo').textContent; T.exit();
        // Rejilla
        T.setGrid(true, 4); T.update(0.016); out.rejilla = !!(T.gridMesh && T.gridMesh.parent); T.setGrid(false); out.sinRejilla = !T.gridMesh;
        // Guía: un murete de 3x2 de ladrillo.
        g.clipboard = { sx: 3, sy: 2, sz: 1, data: new Array(6).fill(B.BRICK), signs: [], wet: [], paint: [], shape: [] };
        T.startGuide('Murete', false);
        g.target = { x: O[0] - 12, y: O[1], z: O[2] + 10, n: [0, 1, 0] };
        T.rightClick(0); const G = T.guide; out.puesta = G.at && G.at.join(',') === [O[0] - 13, O[1] + 1, O[2] + 10].join(',');
        T.update(0.3); out.g0 = [G.done, G.total, !!G.mesh];
        g.setBlock(G.at[0], G.at[1], G.at[2], B.BRICK); g.setBlock(G.at[0] + 1, G.at[1], G.at[2], B.STONE);
        T.update(0.3); out.g1 = [G.done, G.total, G.layer];
        let rojo = 0; G.mesh.traverse((m) => { if (m.isLineSegments) rojo = m.geometry.attributes.position.count / 24; }); out.rojo = rojo;
        g.hotbar[g.slot] = B.DIRT; g.target = { x: G.at[0] + 2, y: G.at[1] - 1, z: G.at[2], n: [0, 1, 0] };
        out.coger = T.guidePick() && itemOf(g.hotbar[g.slot]) === B.BRICK;
        T.exit(); out.fin = !T.guide && !G.mesh;
        g.playing = false; return out; })()`);
      comp('tejado automático sobre una casa en L: cubre la planta (no el rincón de fuera) con faldones en las dos alas',
        r.planta === 77 + 42 && r.tejado > 100 && r.rincon === 0 && r.sobreAla, JSON.stringify({ planta: r.planta, tejado: r.tejado, rincon: r.rincon, sobreAla: r.sobreAla }));
      comp('pincel de terreno: sube más en el centro, un trazo se deshace entero, allana a la altura de donde empiezas y no toca las casas',
        r.centro > r.borde && r.borde > 0 && r.fuera === 0 && r.deshecho === 0 && r.pila >= 1 && r.llano.every((v) => v === 2) && r.casa && r.salir === null,
        JSON.stringify({ centro: r.centro, borde: r.borde, fuera: r.fuera, deshecho: r.deshecho, llano: r.llano, casa: r.casa }));
      comp('terrazas: la ladera queda en escalones de 3 con muros de contención entre ellos', r.terrazas.length >= 2 && r.terrazas.every((v, i, a) => !i || v - a[i - 1] === 3) && r.muros >= 1, JSON.stringify({ terrazas: r.terrazas, muros: r.muros }));
      comp('regla y rejilla: medidas entre dos bloques; la rejilla se pone y se quita', /5 × 4 × 4/.test(r.regla) && /5,8/.test(r.regla) && /60 %/.test(r.regla) && r.rejilla && r.sinRejilla, r.regla);
      comp('modo guía: se pone con el clic derecho, cuenta lo hecho, marca en rojo lo que sobra y la rueda coge el bloque que va',
        r.puesta && r.g0.join() === '0,6,true' && r.g1.join() === '1,6,0' && r.rojo === 1 && r.coger && r.fin, JSON.stringify({ puesta: r.puesta, g0: r.g0, g1: r.g1, rojo: r.rojo, coger: r.coger, fin: r.fin }));
    }

    // ---------- Luz tras las herramientas: solo en la zona tocada, igual que recalcularla entera ----------
    {
      await ev(`(async () => { await __mcrf.captureScene({ cells: { '0,0,0': B.STONE } }); return 0; })()`);
      const r = await ev(`(() => { const g = __mcrf, w = g.world; let rnd = 3; const R = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
        g.bulk((put) => { for (let i = 0; i < 600; i++) put(8 + Math.floor(R() * 48), 10 + Math.floor(R() * 20), 8 + Math.floor(R() * 48), R() < 0.3 ? B.TORCH : B.STONE); });
        let mal = 0;
        for (let n = 0; n < 10; n++) {
          const x = 10 + Math.floor(R() * 40), y = 12 + Math.floor(R() * 14), z = 10 + Math.floor(R() * 40), s = 1 + Math.floor(R() * 6), id = [B.AIR, B.STONE, B.TORCH, B.GLASS][n % 4];
          g.bulk((put) => { for (let a = 0; a < s; a++) for (let b = 0; b < s; b++) for (let c = 0; c < s; c++) put(x + a, y + b, z + c, id); });
          const mine = w.light.slice(); w.computeBlockLight();
          for (let i = 0; i < mine.length; i++) if (mine[i] !== w.light[i]) mal++;
        }
        return mal; })()`);
      comp('herramientas: la luz recalculada solo en la zona tocada sale igual que recalculándola entera', r === 0, r + ' celdas distintas');
    }

    // ---------- Casa completa: rectangular y sobre un contorno en L dibujado ----------
    {
      const o = await ev(`(async () => { const c = {}; for (let x = -32; x < 32; x++) for (let z = -32; z < 32; z++) c[x + ',0,' + z] = B.GRASS;
        const inL = (x, z) => (x >= 0 && x <= 12 && z >= 0 && z <= 7) || (x >= 0 && x <= 6 && z >= 8 && z <= 14);
        for (let x = -1; x <= 13; x++) for (let z = -1; z <= 15; z++) if (inL(x, z) && [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]].some(([a, b]) => !inL(x + a, z + b))) c[(x + 4) + ',1,' + (z - 14)] = B.WOOL_WHITE;
        return await __mcrf.captureScene({ cells: c }); })()`);
      const r = await ev(`(() => { const g = __mcrf, T = g.tools, w = g.world, O = [${o.ox}, ${o.oy}, ${o.oz}], out = {};
        g.playing = true; g.undoStack.length = 0;
        const cuenta = (x0, x1, z0, z1) => { const n = { puerta: 0, escalera: 0, farol: 0, lana: 0, chimenea: 0 }, ESC = T.named('Escaleras de madera'), CH = T.named('Remate de chimenea con tapa (piedra)'); for (let y = O[1]; y < O[1] + 40; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const id = w.get(x, y, z), it = itemOf(id); if (it === B.DOOR) n.puerta++; if (it === B.LADDER || it === ESC) n.escalera++; if (id === CH) n.chimenea++; if (it === B.LANTERN) n.farol++; if (id === B.WOOL_WHITE) n.lana++; } return n; };
        g.player.pos.set(O[0] - 14, O[1] + 1, O[2] + 20);
        g.sel.a = [O[0] - 24, O[1], O[2] + 6]; g.sel.b = [O[0] - 14, O[1], O[2] + 14];
        out.a = T.house(Object.assign({}, T.houseStyles().medieval, { floors: 2, shape: 'gable' })) > 0;
        out.ca = cuenta(O[0] - 26, O[0] - 12, O[2] + 4, O[2] + 16);
        // La puerta, en el muro de cara al jugador (z + 14), mirando hacia dentro.
        let pz = null; for (let x = O[0] - 24; x <= O[0] - 14; x++) for (let z = O[2] + 6; z <= O[2] + 14; z++) if (itemOf(w.get(x, O[1] + 1, z)) === B.DOOR) pz = z;
        out.puertaDelante = pz === O[2] + 14;
        out.techo = false; for (let y = O[1] + 9; y < O[1] + 22; y++) if (w.get(O[0] - 21, y, O[2] + 10) !== B.AIR) out.techo = true;
        g.player.pos.set(O[0] + 10, O[1] + 1, O[2] + 10);
        g.sel.a = [O[0] + 3, O[1], O[2] - 15]; g.sel.b = [O[0] + 17, O[1], O[2] + 1];
        out.b = T.house(Object.assign({}, T.houseStyles().entramado, { floors: 3, shape: 'hip', pitch: 'soft', hBase: 3, hUp: 2.5 })) > 0;
        // Se sube andando (con las físicas del juego) del rellano de abajo a la última planta, sin chocar con nada.
        { const H = T.lastHouse, p = g.player, pts = [H.stair.keep[0]]; for (const f of H.stair.flights) { for (const c of f.cells) pts.push(c); for (const c of f.landing) pts.push(c); }
          p.pos.set(pts[0][0] + 0.5, H.y0 + 1, pts[0][1] + 0.5); p.vel.set(0, 0, 0); p.flying = false;
          for (let i = 1; i < pts.length; i++) for (let k = 0; k < 120; k++) { const dx = pts[i][0] + 0.5 - p.pos.x, dz = pts[i][1] + 0.5 - p.pos.z; if (Math.hypot(dx, dz) < 0.15) break; p.yaw = Math.atan2(-dx, -dz); p.update(1 / 60, { forward: true }, w); }
          out.subida = Math.round(p.pos.y) === H.levels[H.levels.length - 1].yb; }
        // (2,5 de techo arriba: la segunda planta empieza 4 más arriba y su techo es media losa a 3 de su suelo)
        out.losa = !!BLOCKS[w.get(O[0] + 12, O[1] + 7, O[2] - 10)].slab && w.get(O[0] + 12, O[1] + 6, O[2] - 10) === B.AIR;
        out.cb = cuenta(O[0] + 2, O[0] + 18, O[2] - 16, O[2] + 2);
        out.rincon = w.get(O[0] + 14, O[1] + 2, O[2] - 3) === B.AIR && w.get(O[0] + 14, O[1] + 14, O[2] - 3) === B.AIR;   // (fuera de la L: nada)
        out.deshacer = g.undoStack.length;
        g.undo(); out.quitada = cuenta(O[0] + 2, O[0] + 18, O[2] - 16, O[2] + 2);
        g.playing = false; g.sel.a = g.sel.b = null; return out; })()`);
      comp('casa completa: puerta de cara a ti, escalera de madera entre plantas (se sube andando hasta arriba), un farol por planta, chimenea, tejado, y en L sigue el contorno dibujado; Ctrl+Z la quita entera',
        r.a && r.b && r.ca.puerta === 2 && r.ca.escalera === 4 && r.ca.farol === 2 && r.ca.chimenea === 1 && r.puertaDelante && r.techo &&
        r.losa && r.subida && r.cb.puerta === 2 && r.cb.escalera === 4 + 3 && r.cb.farol === 3 && r.cb.chimenea === 1 && r.cb.lana === 0 && r.rincon && r.deshacer === 2 && r.quitada.lana > 0 && r.quitada.puerta === 0,
        JSON.stringify(r));
    }

    // ---------- Tercera persona: lo que llevas en la mano, el golpe, la cabeza y el cuerpo ----------
    {
      const o = await ev(`(async () => { const c = {}; for (let x = -12; x < 12; x++) for (let z = -12; z < 12; z++) c[x + ',0,' + z] = B.GRASS; return await __mcrf.captureScene({ cells: c }); })()`);
      await ev(`(() => { const g = __mcrf; g.captureMode = false; g.playing = true; g.viewMode = 1; g.player.pos.set(${o.ox} + 0.5, ${o.oy} + 1, ${o.oz} + 0.5); g.player.yaw = 0; g.hotbar[g.slot] = B.BRICK; g.updateHotbar(); return 0; })()`);
      await juego.fotogramas(20);
      const r = await ev(`(async () => { const g = __mcrf, a = g.selfAvatar, out = {};
        out.mano = a && a.heldId === B.BRICK && !!a.heldMesh && a.heldMesh.parent === a.heldGrip;
        out.brazoAdelante = a.armR.rotation.x > 0.2;
        g.swingT = 1;
        await new Promise((res) => setTimeout(res, 120));
        out.golpe = a.swingP > 0 && a.swingP < 1 && a.armR.rotation.x > 0.6;
        g.player.yaw = 1.0;
        await new Promise((res) => setTimeout(res, 150));
        out.cabeza = +a.head.rotation.y.toFixed(2);
        g.player.yaw = 2.6;
        await new Promise((res) => setTimeout(res, 300));
        out.cuerpoSigue = Math.abs(a.head.rotation.y) <= 1.26 && Math.abs(Math.atan2(Math.sin(a.bodyYaw - 2.6), Math.cos(a.bodyYaw - 2.6))) < 1.3;
        g.hotbar[g.slot] = 0; g.updateHotbar();
        await new Promise((res) => setTimeout(res, 100));
        out.manoVacia = a.heldId === 0 && !a.heldMesh;
        g.viewMode = 0; g.playing = false; g.captureMode = true;
        return out; })()`);
      comp('tercera persona: el bloque en la mano, el golpe del brazo, la cabeza gira sin el cuerpo y el cuerpo la sigue si gira mucho',
        r.mano && r.brazoAdelante && r.golpe && r.cabeza > 0.8 && r.cuerpoSigue && r.manoVacia, JSON.stringify(r));
    }

    // ---------- Bombas de caída libre: se sueltan volando, caen y explotan en el suelo ----------
    {
      const o = await ev(`(async () => { const c = {}; for (let x = -20; x < 20; x++) for (let z = -20; z < 20; z++) { c[x + ',0,' + z] = B.GRASS; c[x + ',-1,' + z] = B.DIRT; } return await __mcrf.captureScene({ cells: c }); })()`);
      const r = await ev(`(async () => { const g = __mcrf, w = g.world, O = [${o.ox}, ${o.oy}, ${o.oz}], p = g.player, out = {};
        g.captureMode = false; g.playing = true;
        const cuenta = () => { let n = 0; for (let x = -12; x < 12; x++) for (let z = -12; z < 12; z++) for (let y = -1; y <= 0; y++) if (w.get(O[0] + x, O[1] + y, O[2] + z) === B.AIR) n++; return n; };
        const suelta = async (name, x, clicks) => {
          const id = BLOCKS.findIndex((d) => d && d.name === name); g.hotbar[g.slot] = id; g.updateHotbar();
          for (let i = 0; i < (clicks || 0); i++) g.siege.cycleBomb(BLOCKS[id].weapon, -1);
          p.flying = true; p.pos.set(O[0] + x + 0.5, O[1] + 16, O[2] + 0.5); p.vel.set(0, 0, 0);
          g.siege.weaponReady = 0; const before = cuenta(); g.lastDir = new THREE.Vector3(0, 0, -1); g.lastEye = p.pos.clone();
          g.siege.useWeapon(BLOCKS[id].weapon);
          const n = g.siege.shots.length, t0 = performance.now();
          await new Promise((res) => { const iv = setInterval(() => { if (!g.siege.shots.length || performance.now() - t0 > 4000) { clearInterval(iv); res(); } }, 50); });
          return { tiros: n, huecos: cuenta() - before, alto: +(p.pos.y - O[1]).toFixed(1) };
        };
        out.bomba = await suelta('Bomba de caída libre', -6);
        out.racimo = await suelta('Bombas de racimo', 6);
        // (las potentes, como la TNT: la de dinamita, radio 6; la regulable, bajada dos veces: de 8 a 3)
        out.dinamita = await suelta('Bomba de dinamita', -12 + 4);
        out.regulable = await suelta('Bomba regulable', 8, 2);
        // (en el aire: estalla a 2 del suelo, sin tocarlo; un radio de 3 casi no lo alcanza)
        g.siege.toggleAirBurst(); out.aire = await suelta('Bomba regulable', 0); g.siege.toggleAirBurst();
        out.max = Math.max(...BLOCKS[BLOCKS.findIndex((d) => d && d.name === 'Bomba regulable')].weapon.radii);
        p.flying = false; g.playing = false; g.captureMode = true; return out; })()`);
      comp('bombas de caída libre: volando, la bomba cae y abre un cráter; la de racimo suelta 6 que se abren; la de dinamita, mucho más; la regulable, según la potencia elegida',
        r.bomba.tiros === 1 && r.bomba.huecos > 15 && r.racimo.tiros === 6 && r.racimo.huecos > 12 && r.bomba.alto === 16 && r.dinamita.huecos > 1.5 * r.bomba.huecos && r.regulable.huecos > 5 && r.regulable.huecos < r.dinamita.huecos && r.aire.huecos < r.regulable.huecos && r.max === 64, JSON.stringify(r));
    }

    // ---------- Estaciones: pasan solas con los días (o una fija); en invierno nieva; el sombreador compila ----------
    {
      await ev(`(async () => { const c = {}; for (let x = -12; x < 12; x++) for (let z = -12; z < 12; z++) c[x + ',0,' + z] = B.GRASS; await __mcrf.captureScene({ cells: c }); return 0; })()`);
      const r = await ev(`(() => { const g = __mcrf, out = {}, d = CONFIG.time.seasonDays;
        g.time.season = 'auto';
        out.dias = [0, 1, 2, 3].map((k) => { g.time.day = k * d + 0.2 * d; g.time.t = 0; return Seasons.current(g.time); }).join(',');
        g.time.day = d * 0.9; const w = Seasons.weights(g.time); out.fundido = w[0] > 0 && w[1] > 0 && Math.abs(w[0] + w[1] - 1) < 1e-6;
        g.time.season = 'invierno'; g.updateEnvironment(0.016, g.camera.position); out.nieva = g.weather.winter === true && Seasons.uniforms.uSeason.value.w === 1;
        out.cls = !!Seasons.classTexture();
        g.cycleSeason(); out.boton = g.time.season === 'auto' && /Automática/.test(document.getElementById('btnSeason').textContent);
        g.time.season = 'verano'; g.updateEnvironment(0.016, g.camera.position); out.verano = !g.weather.winter;
        return out; })()`);
      comp('estaciones: primavera, verano, otoño e invierno pasan con los días (fundiéndose), en invierno nieva y el botón las cambia',
        r.dias === 'primavera,verano,otono,invierno' && r.fundido && r.nieva && r.cls && r.boton && r.verano && !juego.errores.some((e) => /shader|Shader|GLSL/.test(e)), JSON.stringify(r));
    }

    // ---------- Invierno: los setos no pierden hojas y la nieve no entra bajo un techo de cristal ----------
    {
      const LAUREL = id('Seto de laurel'), PLANO = id('Techo plano de cristalera de hierro verde'), PANEL = id('Panel de cristal'), CRISTAL = id('Cristal'), INCL = id('Tejado de cristalera de hierro verde');
      const c = {};
      for (let x = -12; x < 12; x++) for (let z = -12; z < 12; z++) c[x + ',0,' + z] = PIEDRA;
      for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) c[x + ',4,' + z] = PLANO;
      c['-8,1,0'] = LAUREL; c['8,3,0'] = CRISTAL; c['8,3,4'] = PANEL; c['8,3,-4'] = INCL;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      const r = await ev(`(async () => { const g = __mcrf, w = g.world, O = [${o.ox}, ${o.oy}, ${o.oz}], top = (x, z) => w.rainTop(O[0] + x, O[2] + z) - O[1], out = {};
        const t = BLOCKS[${LAUREL}].tex[0], N = ATLAS_COLS; out.seto = Seasons.classTexture().image.data[((N - 1 - Math.floor(t / N)) * N + t % N) * 4];
        out.techo = top(0, 0); out.fuera = top(6, 0); out.cubo = top(8, 0); out.panel = top(8, 4); out.incl = top(8, -4); out.sol = w.isLit(O[0], O[1] + 1, O[2]);
        g.time.season = 'invierno'; g.weather.mode = 'lluvia'; g.weather.reset(); g.captureView([O[0] + 0.5, O[1] + 2.6, O[2] + 0.5], [O[0] + 5, O[1] + 2, O[2] + 0.5]);
        let dentro = 0, copos = 0; g.weather.precipitationAt = () => 1;   // (nieva en cualquier bioma)
       
        for (let k = 0; k < 400; k++) { g.weather.update(0.05, w, g.camera.position, 1); for (let i = 0; i < g.weather.N; i++) { if (g.weather.kind[i] === 2) continue; copos++; const [x, y, z] = g.weather.p.subarray(i * 3, i * 3 + 3); if (y < O[1] + 4 && x > O[0] - 4 && x < O[0] + 5 && z > O[2] - 4 && z < O[2] + 5) dentro++; } }
        delete g.weather.precipitationAt; out.copos = copos > 1000; out.dentro = dentro;
        g.setBlock(O[0], O[1] + 4, O[2], 0); out.roto = top(0, 0);
        g.time.season = 'verano'; g.weather.mode = 'despejado'; g.weather.reset();
        return out; })()`);
      comp('invierno: los setos conservan sus hojas; bajo un techo de cristal hay sol, pero ni copos ni nieve; al romperlo, entra',
        r.seto === 2 && r.techo === 4 && r.fuera === 0 && r.cubo === 3 && r.panel === 0 && r.incl === 3 && r.sol && r.copos && r.dentro === 0 && r.roto === 0, JSON.stringify(r));
    }

    // ---------- Bordillo bajo: lado, centro, esquinas y pintura ----------
    {
      const C = ejec('CURB12'), BORD = C.items[0], c = {};
      for (let x = -6; x < 6; x++) for (let z = -6; z < 6; z++) c[x + ',0,' + z] = PIEDRA;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      const r = await ev(`(() => { const g = __mcrf, w = g.world, O = [${o.ox}, ${o.oy}, ${o.oz}], out = {}, I = ${BORD};
        const clic = (mano, x, y, z, dir, agach) => { g.hotbar[g.slot] = mano; g.lastDir = new THREE.Vector3(...dir).normalize(); g.lastEye = new THREE.Vector3(O[0] - 3, O[1] + 9, O[2] - 3); g.player.sneaking = !!agach;
          g.target = { x: O[0] + x, y: O[1] + y, z: O[2] + z, id: w.get(O[0] + x, O[1] + y, O[2] + z), n: [0, 1, 0], t: 1 }; g.placeBlock(); g.player.sneaking = false; return BLOCKS[w.get(O[0] + x, O[1] + 1, O[2] + z)].lowCurb; };
        out.lado = clic(I, 0, 0, 0, [0, -1, -2]).mask;                 // mirando a -z: por ese lado
        out.alto = Math.max(...w.shapeBoxes(O[0], O[1] + 1, O[2], w.get(O[0], O[1] + 1, O[2])).map((b) => b.b[4]));
        out.vuelta = []; for (let k = 0; k < 4; k++) { const q = clic(0, 0, 1, 0, [0, -1, -2]); out.vuelta.push(q.mask || 'c' + q.center); }
        out.dos = clic(I, 0, 1, 0, [2, -1, 0]).mask;                   // con otro, mirando a +x: los dos lados
        clic(I, 3, 0, 0, [0, -1, -2]); clic(0, 3, 1, 0, [0, -1, -2]); out.sigue = clic(I, 4, 0, 0, [0, -1, -2]).mask;   // junto a uno por el centro: 0
        const P = V11.paints.wall[0]; clic(P, 4, 1, 0, [0, -1, -2], true);
        const cara = (x) => w.paintAt(O[0] + x, O[1] + 1, O[2], 2) % 65536 === P; out.pinta = cara(3) && cara(4) && !cara(0);
        return out; })()`);
      comp('bordillo bajo: 4/16 de alto; clic derecho: lado, centro, lado de enfrente; con otro, dos lados; sigue por el centro y se pinta',
        r.lado === 1 && r.alto === 0.25 && r.vuelta.join() === 'c0,4,c2,1' && r.dos === 3 && r.sigue === 0 && r.pinta, JSON.stringify(r));
    }

    // ---------- Bombas: la trayectoria que se ve es la que siguen; el sonido, según el tamaño ----------
    {
      const c = {}; for (let x = -28; x < 28; x++) for (let z = -28; z < 28; z++) c[x + ',0,' + z] = B_OBS;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      const r = await ev(`(async () => { const g = __mcrf, p = g.player, S = g.siege, O = [${o.ox}, ${o.oy}, ${o.oz}], out = { mal: [] };
        g.hotbar[g.slot] = BLOCKS.findIndex((d) => d && d.name === 'Bomba pesada'); const w = S.heldWeapon();
        g.playing = true; g.photoMode = false; g.lastDir = new THREE.Vector3(0, 0, -1); g.lastEye = p.pos.clone();
        const impact = S.impact, mundo = S.shots; let cae = null; S.impact = (s, x, y, z) => { cae = [x, y, z]; return true; };
        for (const v of [0, 4, 11, 22]) {
          p.flying = true; p.onGround = false; p.pos.set(O[0] - 20, O[1] + 30, O[2]); p.vel.set(v, 0, v / 4);
          S.bombAim(w); const ve = S.markCell; if (!ve || !S.line.visible || !S.ring.visible) { out.mal.push('sin marca ' + v); continue; }
          S.launch(S.dropStart(w), w.ammo, w, null, true); const s = S.shots.pop(); cae = null;
          for (let k = 0; k < 2000 && !S.stepShot(s, 1 / 60); k++); S.dropMesh(s);
          if (!cae || Math.hypot(cae[0] - ve[0], cae[2] - ve[2]) > 1.01 || cae[1] !== ve[1]) out.mal.push([v, ve, cae]);
          out['v' + v] = ve[0] - O[0] + 20;
        }
        delete S.impact; out.radio = S.ring.scale.x;
        p.flying = false; p.onGround = true; S.bombAim(w); out.suelo = S.line.visible; p.flying = true; p.onGround = false; S.bombAim(null); out.otra = S.ring.visible;
        g.playing = false; g.photoMode = true;
        const E = [1, 4, 16, 64].map((q) => Sound.explosionShape(10, q)), crece = (f) => E.every((e, i) => !i || f(e) > f(E[i - 1]));
        out.sonido = crece((e) => e.gain) && crece((e) => e.dur) && crece((e) => -e.low) && Sound.explosionShape(150, 64).gain > Sound.explosionShape(150, 4).gain;
        return out; })()`);
      comp('bombas: volando a cualquier velocidad, caen donde marca la trayectoria (y solo se ve volando, con la bomba); cuanto mayor la explosión, más fuerte, grave y larga suena',
        !r.mal.length && r.v22 > r.v11 && r.v11 > r.v4 && r.radio === 10 && !r.suelo && !r.otra && r.sonido, JSON.stringify(r));
    }

    // ---------- F7: calidad de gráficos; F8: estación ----------
    {
      const r = await ev(`(() => { const g = __mcrf, out = { cal: [], est: [] }, antes = {}, jugando = g.playing, est = g.time.season, guardada = localStorage.getItem(Settings.CUSTOM_KEY);
        for (const d of SETTINGS_DEF) if (d.key) antes[d.key] = Settings.get(d.path);
        const pulsa = (code) => document.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, cancelable: true })), nombre = () => document.getElementById('toast').textContent.split(': ')[1];
        g.playing = true; localStorage.removeItem(Settings.CUSTOM_KEY);
        g.applyQuality(QUALITY_PRESETS.alta); for (let i = 0; i < 3; i++) { pulsa('F7'); out.cal.push(nombre()); }
        CONFIG.graphics.resolution = 0.9; CONFIG.graphics.mirrorReflections = false;                  // una mezcla propia
        for (let i = 0; i < 6; i++) { pulsa('F7'); out.cal.push(nombre()); }
        out.mia = CONFIG.graphics.resolution === 0.9 && CONFIG.graphics.mirrorReflections === false && !Settings.qualityNow();
        g.time.season = 'auto'; for (let i = 0; i < 5; i++) { pulsa('F8'); out.est.push(g.time.season); }
        for (const d of SETTINGS_DEF) if (d.key && Settings.get(d.path) !== antes[d.key]) { Settings.set(d.path, antes[d.key]); g.applySetting(d.key); }
        Settings.save(); if (guardada) localStorage.setItem(Settings.CUSTOM_KEY, guardada); else localStorage.removeItem(Settings.CUSTOM_KEY);
        g.time.season = est; g.updateSeasonButton(); g.playing = jugando; return out; })()`);
      comp('F7 pasa por los niveles de calidad sin perder la mezcla propia; F8, por las estaciones',
        r.cal.join() === 'Ultra,Automática,Baja,Baja,Media,Alta,Ultra,Automática,Personalizada' && r.mia && r.est.join() === 'primavera,verano,otono,invierno,auto', JSON.stringify(r));
    }

    // ---------- Teclas configurables (keys.js) ----------
    {
      const r = await ev(`(() => { const g = __mcrf, out = {}, jugando = g.playing, antes = CONFIG.player.keys, build = g.buildMode, vistas = [], bk = g.buildKey, est = g.time.season;
        const pulsa = (code) => document.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, cancelable: true }));
        g.playing = true; g.buildMode = false; Keys.resetAll(); g.time.season = 'auto';
        out.ok = Keys.set('season', 'KeyU').ok; pulsa('KeyU'); out.nueva = g.time.season === 'primavera'; pulsa('F8'); out.vieja = g.time.season === 'primavera';
        const c = Keys.set('season', 'F7'); out.cambio = c.ok && /F|U/.test(c.text) && Keys.bound.get('quality') === 'KeyU';
        out.guarda = CONFIG.player.keys.includes('season:F7'); Keys.bound = null; Keys.load(); out.lee = Keys.bound.get('season') === 'F7';
        out.prohibida = !Keys.set('season', 'Escape').ok && !Keys.set('season', 'Digit1').ok;
        out.mover = !Keys.set('fill', 'KeyW').ok;
        // En construcción mandan las de construcción; los derrumbes, en otra tecla, no vacían la selección.
        Keys.resetAll(); Keys.set('collapse', 'F9'); g.buildMode = true; g.buildKey = (k) => vistas.push(k);
        const col = CONFIG.physics.realisticCollapse, res = Keys.resolve('F9', true); out.contexto = res.code === 'KeyK' && !res.build && Keys.resolve('KeyK', true).build;
        Keys.set('fill', 'F10'); pulsa('F10'); pulsa('KeyL'); out.obra = vistas.join() === 'KeyL';
        g.buildKey = bk; delete g.buildKey; Keys.resetAll(); out.normal = Keys.resolve('KeyL', true).build && Keys.resolve('KeyK', false).code === 'KeyK' && CONFIG.player.keys === '';
        CONFIG.player.keys = antes; Settings.save(); Keys.load(); g.buildMode = build; g.time.season = est; g.updateSeasonButton(); g.playing = jugando; return out; })()`);
      comp('teclas configurables: la nueva funciona y la vieja no, se cambian entre sí si ya estaba cogida, las de construcción van aparte, se guardan y se puede volver a las de siempre',
        Object.values(r).every((v) => v === true), JSON.stringify(r));
    }

    // ---------- Mini brújula (F9) ----------
    {
      const r = await ev(`(() => { const g = __mcrf, out = {}, jugando = g.playing, c = document.getElementById('compass'), antes = CONFIG.game.compass;
        const mira = (x, z) => { const d = Compass.heading(Math.atan2(-x, -z)); return d + Compass.point(d); };
        out.rumbos = [mira(0, -1), mira(1, 0), mira(0, 1), mira(-1, 0), mira(1, -1), mira(-1, -1)].join();
        out.f3 = [0.3, 2, -2.5].every((y) => dirFromLook(-Math.sin(y), -Math.cos(y)) === Math.round(Compass.heading(y) / 90) % 4);
        const pulsa = () => document.dispatchEvent(new KeyboardEvent('keydown', { code: 'F9', key: 'F9', cancelable: true })), ve = () => !c.classList.contains('hidden');
        g.playing = true; const a = ve(); pulsa(); const b = ve(); pulsa(); out.tecla = a === antes && b === !a && ve() === a; g.playing = jugando; return out; })()`);
      comp('mini brújula: señala bien los rumbos (como el F3) y se pone y se quita con F9', r.rumbos === '0N,90E,180S,270O,45NE,315NO' && r.f3 && r.tecla, JSON.stringify(r));
    }

    // ---------- Ambiente: árboles talados, eco e invierno (hielo, huellas y vaho) ----------
    {
      const c = {}, TRONCO = id('Tronco de roble') > 0 ? id('Tronco de roble') : ejec('B.LOG'), HOJAS = ejec('B.LEAVES'), AGUA = ejec('B.WATER'), CRISTAL = ejec('B.GLASS');
      for (let x = -28; x < 28; x++) for (let z = -28; z < 28; z++) c[x + ',0,' + z] = B_OBS;
      // Dos estanques iguales, el segundo bajo un techo de cristal.
      for (const [X, techo] of [[0, 0], [9, 1]]) for (let x = 0; x < 6; x++) for (let z = 0; z < 6; z++) { c[(X + x) + ',0,' + z] = AGUA; c[(X + x) + ',-1,' + z] = B_OBS; if (techo) c[(X + x) + ',6,' + z] = CRISTAL; }
      // Una nave de piedra cerrada, de 15 x 9 x 15 por dentro.
      for (let x = -24; x <= -8; x++) for (let z = -24; z <= -8; z++) for (let y = 1; y <= 10; y++) if (y === 10 || x === -24 || x === -8 || z === -24 || z === -8) c[x + ',' + y + ',' + z] = PIEDRA;
      for (const [X, alto] of [[-20, 4], [-20, 14]]) { const Z = alto > 9 ? 18 : 6; for (let y = 1; y <= alto; y++) c[X + ',' + y + ',' + Z] = TRONCO; for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) for (let y = alto + 1; y <= alto + 2; y++) c[(X + x) + ',' + y + ',' + (Z + z)] = HOJAS; }
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      const r = await ev(`(() => { const g = __mcrf, w = g.world, O = [${o.ox}, ${o.oy}, ${o.oz}], out = {}, W = g.winter, p = g.player, est = g.time.season;
        const { hit, giveWay, swish, echo } = Sound; let golpes = [], cruje = [], sopla = [], eco = null;
        Sound.hit = (...a) => golpes.push(a); Sound.giveWay = (...a) => cruje.push(a); Sound.swish = (...a) => sopla.push(a); Sound.echo = (a, b) => { eco = [a, b]; };
        // Árboles: el pequeño y el grande.
        const tala = (z) => { golpes = []; cruje = []; sopla = []; p.pos.set(O[0] - 14, O[1] + 1, O[2] + z); w.set(O[0] - 20, O[1] + 1, O[2] + z, B.AIR); const ok = g.treeFall.fell(O[0] - 20, O[1] + 1, O[2] + z, new THREE.Vector3(0, 0, -1));
          let antes = golpes.length; for (let i = 0; i < 900 && g.treeFall.list.length; i++) { antes = golpes.length; g.treeFall.update(1 / 60); } return { ok, antes, cruje: cruje.map((a) => a[1]), sopla: sopla.length, madera: golpes.filter((a) => a[0] === 'wood').length, v: Math.max(0, ...golpes.map((a) => a[2])) }; };
        const a = tala(6), b = tala(18); out.arboles = a.ok && b.ok && !a.antes && !b.antes && a.cruje.length === 1 && b.cruje.length === 2 && b.cruje[0] > a.cruje[0] && a.sopla === 1 && b.madera > a.madera && b.v > a.v;
        if (!out.arboles) out.arb = [a, b];
        // Eco: en la nave, sí; al aire libre, no.
        const mide = (x, y, z) => { p.pos.set(O[0] + x, O[1] + y, O[2] + z); g.echo = null; for (let i = 0; i < ECHO_DIRS.length; i++) g.updateEcho(); return eco; };
        const n = mide(-15.5, 1, -15.5), f = mide(0.5, 1, 14.5); out.eco = n[0] > 0.6 && n[1] > 6 && f[0] === 0; out.nave = n; out.fuera = f[0];
        Object.assign(Sound, { hit, giveWay, swish, echo });
        // Invierno.
        g.time.season = 'invierno'; Seasons.update(g.time); W.reset(); W.timer = 0; W.update(0.01);
        const hay = (x, z) => !!w.iceBox(O[0] + x, O[1], O[2] + z, O[1] + 1);
        out.hielo = hay(2, 2) && hay(0, 5) && !hay(11, 2) && !hay(-3, 2);
        const max = WINTER.pondMax; WINTER.pondMax = 20; W.freeze(); out.grande = !hay(2, 2); WINTER.pondMax = max; W.freeze();
        const quieto = {}, cae = (h) => { p.flying = false; p.vel.set(0, 0, 0); p.pos.set(O[0] + 3, O[1] + 1 + h, O[2] + 3); for (let i = 0; i < 120; i++) { p.update(1 / 60, quieto, w); W.update(1 / 60); } return p.pos.y - O[1]; };
        out.encima = Math.abs(cae(0.5) - 0.9375) < 0.01 && p.onGround && !p.inWater;
        out.rompe = cae(8) < 0.5 && !hay(3, 3) && hay(0, 0);
        // Saliendo a nado por debajo del hielo no empuja hacia abajo.
        W.holes.clear(); W.freeze(); p.pos.set(O[0] + 3, O[1] + 0.2, O[2] + 3); p.vel.set(0, 0, 0); let baja = false, y0 = p.pos.y; for (let i = 0; i < 90; i++) { p.update(1 / 60, { jump: true }, w); if (p.pos.y < y0 - 0.4) baja = true; y0 = p.pos.y; } out.sale = !baja && p.pos.y > O[1] + 0.9;
        out.bomba = W.smash(O[0] + 3, O[1] + 1, O[2] + 3, 2) > 8;
        // Huellas: en la nieve, sí; en la nave o en verano, no; y se borran.
        out.huella = W.step(O[0] - 3.5, O[1] + 1, O[2] + 3.5, 0, 0.34, false) && !W.step(O[0] - 15.5, O[1] + 1, O[2] - 15.5, 0, 0.34, false) && W.mesh.visible;
        for (let i = 0; i < 260; i++) { W.fadeT = 0; W.update(0.001); } out.borra = !W.mesh.visible;
        const n0 = g.particles.n; W.puff(O[0], O[1] + 3, O[2], 1, 0, 1); out.vaho = g.particles.n === n0 + 3 && W.cold(O[0] - 4, O[1] + 2, O[2] + 4) && !W.cold(O[0] - 15, O[1] + 2, O[2] - 15);
        g.time.season = 'verano'; Seasons.update(g.time); W.update(0.01); out.verano = !w.ice && !W.step(O[0] - 3.5, O[1] + 1, O[2] + 3.5, 0, 0.34, false);
        g.time.season = est; Seasons.update(g.time); W.reset(); p.flying = true; return out; })()`);
      comp('ambiente: los árboles crujen y golpean según su tamaño, hay eco en una sala grande y no fuera, y en invierno hay hielo en los estanques, huellas y vaho',
        ['arboles', 'eco', 'hielo', 'grande', 'encima', 'rompe', 'sale', 'bomba', 'huella', 'borra', 'vaho', 'verano'].every((k) => r[k] === true), JSON.stringify(r));
    }

    // ---------- El sonido de cascotes y escombros al caer ----------
    {
      const TAB = id('Tablones de roble') > 0 ? id('Tablones de roble') : ejec('B.PLANKS'), c = {};
      for (let x = -12; x < 12; x++) for (let z = -12; z < 12; z++) c[x + ',0,' + z] = B_OBS;
      for (let x = -3; x < 3; x++) for (let z = -3; z < 3; z++) c[x + ',9,' + z] = x < 0 ? PIEDRA : TAB;
      const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells: c }) + ')');
      const r = await ev(`(() => { const g = __mcrf, w = g.world, O = [${o.ox}, ${o.oy}, ${o.oz}], out = {}, col = g.collapse, golpes = [], cruje = [], rumor = [];
        const { hit, giveWay, rumble } = Sound; Sound.hit = (...a) => golpes.push(a); Sound.giveWay = (...a) => cruje.push(a); Sound.rumble = (v) => rumor.push(v);
        g.player.pos.set(O[0] - 9, O[1] + 1, O[2]); g.lastDir = new THREE.Vector3(0, 0, -1);
        const cells = []; for (let x = -3; x < 3; x++) for (let z = -3; z < 3; z++) cells.push([O[0] + x, O[1] + 9, O[2] + z, w.get(O[0] + x, O[1] + 9, O[2] + z)]);
        col.drop(cells); for (let k = 0; k < 400 && col.falling.size; k++) { col.stepFalling(1 / 60); col.rumble(); }
        const bl = golpes.filter((q) => q[1] === 1); out.bloques = bl.length; out.mats = [...new Set(bl.map((q) => q[0]))].sort().join(); out.vel = Math.min(...bl.map((q) => q[2])) > 10; out.dcha = bl.every((q) => q[4] > 0 && q[3] < 16);
        out.cruje = cruje.length === 1 && cruje[0][1] === 36; out.rumor = Math.max(...rumor) > 0.2;
        golpes.length = 0; g.debris.reset(); g.debris.spawn(O[0] + 6.5, O[1] + 3.5, O[2] + 0.5, ${PIEDRA}, 0, 0, 0, 0.3); for (let k = 0; k < 200; k++) g.debris.update(1 / 60); out.cascote = golpes.length > 1 && golpes[0][1] === 0.3 && golpes[0][2] > golpes[1][2]; g.debris.reset();
        Object.assign(Sound, { hit, giveWay, rumble }); col.pending.clear();
        const S = Sound.hitShape, A = S(1, 1, 5), M = S(60, 1, 5), P = S(0.05, 0.25, 5), L = S(1, 1, 50);
        out.forma = M.gain > A.gain && A.gain > P.gain && M.rate < A.rate && A.rate < P.rate && M.dur > A.dur && L.gain < A.gain / 3 && L.cut < A.cut / 3;
        return out; })()`);
      comp('escombros: cada bloque que cae suena según su material, por su lado; el trozo cruje antes; los cascotes, al rebotar; lo grande, más fuerte y grave',
        r.bloques >= 36 && r.mats === 'stone,wood' && r.vel && r.dcha && r.cruje && r.rumor && r.cascote && r.forma, JSON.stringify(r));
    }

    // ---------- Árboles que caen al talarlos (treefall.js); las construcciones con troncos, no ----------
    {
      const o = await ev(`(async () => { const c = {}; for (let x = -20; x < 24; x++) for (let z = -12; z < 12; z++) c[x + ',0,' + z] = B.GRASS;
        for (let y = 1; y <= 6; y++) c['0,' + y + ',0'] = B.LOG;
        for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) for (let y = 5; y <= 8; y++) if (!(x === 0 && z === 0 && y <= 6) && Math.abs(x) + Math.abs(z) + Math.max(0, y - 7) < 4) c[x + ',' + y + ',' + z] = B.LEAVES;
        for (let y = 1; y <= 5; y++) c['12,' + y + ',0'] = B.LOG;
        c['13,3,0'] = B.PLANKS;
        return await __mcrf.captureScene({ cells: c }); })()`);
      const r = await ev(`(() => { const g = __mcrf, w = g.world, O = [${o.ox}, ${o.oy}, ${o.oz}], out = {};
        g.playing = true; g.player.sneaking = false; g.targetMob = g.targetCart = g.targetLift = null; g.lastDir = new THREE.Vector3(1, 0, 0);
        const hojas = () => { let n = 0; for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) for (let y = 4; y <= 9; y++) if (w.get(O[0] + x, O[1] + y, O[2] + z) === B.LEAVES) n++; return n; };
        out.hojasAntes = hojas();
        g.target = { x: O[0], y: O[1] + 2, z: O[2], id: B.LOG, n: [0, 1, 0] }; g.breakBlock();
        out.cayendo = g.treeFall.list.length; out.tocon = w.get(O[0], O[1] + 1, O[2]) === B.LOG; out.arribaVacio = w.get(O[0], O[1] + 5, O[2]) === B.AIR;
        for (let i = 0; i < 200 && g.treeFall.list.length; i++) g.treeFall.update(0.03);
        out.caido = g.treeFall.list.length === 0;
        let tumbados = 0; for (let x = 1; x <= 9; x++) if (w.get(O[0] + x, O[1] + 1, O[2]) === B.LOG) tumbados++;
        out.tumbados = tumbados; out.hojasDespues = hojas();
        g.target = { x: O[0] + 12, y: O[1] + 2, z: O[2], id: B.LOG, n: [0, 1, 0] }; g.breakBlock();
        out.casaQuieta = g.treeFall.list.length === 0 && w.get(O[0] + 12, O[1] + 5, O[2]) === B.LOG;
        return out; })()`);
      comp('árboles: al talar uno, lo de encima cae hacia donde miras y queda tumbado; las hojas se deshacen; una construcción de troncos no se cae',
        r.hojasAntes > 20 && r.cayendo === 1 && r.tocon && r.arribaVacio && r.caido && r.tumbados >= 3 && r.hojasDespues === 0 && r.casaQuieta, JSON.stringify(r));
    }

    // ---------- Automatismos de energía (AUTO12): temporizador, sensor de presencia y programador horario (con campana) ----------
    {
      const o = await ev(`(async () => { const c = {}; for (let x = -12; x < 12; x++) for (let z = -12; z < 12; z++) c[x + ',0,' + z] = B.STONE;
        c['0,1,0'] = AUTO12.timer; c['1,1,0'] = DECOR2.lamp;
        c['0,1,6'] = AUTO12.presence; c['1,1,6'] = DECOR2.lamp;
        c['6,1,0'] = AUTO12.hour; c['7,1,0'] = DECOR2.lamp; c['6,2,0'] = MOVE12.bell;
        return await __mcrf.captureScene({ cells: c }); })()`);
      const r = await ev(`(() => { const g = __mcrf, w = g.world, O = [${o.ox}, ${o.oy}, ${o.oz}], out = {}, net = g.net;
        g.scanSensors(); const lamp = (x, z) => w.get(O[0] + x, O[1] + 1, O[2] + z) === DECOR2.lamp + 1;
        const run = (t) => { g.autoTimer = 0; g.ticker.time = t; g.updateAutos(0.3); };
        // Temporizador: cada 5 s (lo de partida), medio segundo encendido; el ajuste se guarda al encenderse y apagarse.
        g.player.pos.set(O[0] - 10, O[1] + 1, O[2] - 10);
        run(10.1); out.pulso = lamp(1, 0); run(12); out.apagado = !lamp(1, 0);
        g.target = { x: O[0], y: O[1] + 1, z: O[2], id: w.get(O[0], O[1] + 1, O[2]), n: [0, 1, 0] }; g.interact(g.target);
        out.ajuste = g.autoCode(O[0], O[1] + 1, O[2], BLOCKS[AUTO12.timer]) === 4;
        run(20.2); out.cada10 = lamp(1, 0) && g.autoCode(O[0], O[1] + 1, O[2], BLOCKS[w.get(O[0], O[1] + 1, O[2])]) === 4; run(25.2); out.no25 = !lamp(1, 0);
        // Presencia: lejos, apagado; al acercarse, se enciende.
        run(30); out.lejos = !lamp(1, 6); g.player.pos.set(O[0] + 0.5, O[1] + 1, O[2] + 8.5); run(31); out.cerca = lamp(1, 6);
        // Programador: a las 8:00 durante 1 hora (lo de partida): la lámpara se enciende y la campana toca.
        const at = (h) => { g.time.mode = 'ciclo'; g.time.t = ((h - 6 + 24) % 24) / 24; };
        at(7.5); run(40); out.antes = !lamp(7, 0);
        const m = g.movers; let rung = 0; const ring = m.ring.bind(m); m.ring = (...a) => { rung++; return ring(...a); };
        at(8.3); run(41); out.hora = lamp(7, 0); out.campana = rung === 1;
        at(9.5); run(42); out.despues = !lamp(7, 0);
        g.target = { x: O[0] + 6, y: O[1] + 1, z: O[2], id: w.get(O[0] + 6, O[1] + 1, O[2]), n: [1, 0, 0] }; g.interact(g.target);
        at(9.5); run(43); out.dosHoras = lamp(7, 0);
        g.time.mode = 'dia';
        return out; })()`);
      comp('automatismos: el temporizador da pulsos (cada 5 s, o lo que se ajuste), el sensor de presencia te nota cerca y el programador enciende y hace sonar la campana a su hora',
        Object.values(r).every((v) => v === true), JSON.stringify(r));
    }

    // ---------- Explosiones grandes (blastfx.js): fogonazo, bola de fuego y humo que no se va hasta que el mundo está rehecho ----------
    {
      await ev(`(async () => { const c = {}; for (let x = -12; x < 12; x++) for (let z = -12; z < 12; z++) c[x + ',0,' + z] = B.GRASS; await __mcrf.captureScene({ cells: c }); return 0; })()`);
      for (let i = 0; i < 40 && await ev('__mcrf.chunks.inFlight + __mcrf.chunks.dirty.size + __mcrf.chunks.ready.length'); i++) await juego.fotogramas(5);
      const r = await ev(`(() => { const g = __mcrf, F = g.blastFx, C = g.chunks, out = {}, P = g.player.pos;
        F.reset(); const n0 = g.scene.children.length;
        F.start(P.x + 20, P.y, P.z, 24, true);
        out.sprites = g.scene.children.length - n0;
        F.update(0.05); out.fogonazo = +F.flashEl.style.opacity > 0.3;
        // Con trozos pendientes de rehacer, el humo se queda...
        C.dirty.add(F.list[0].zone[0]);
        for (let i = 0; i < 100; i++) F.update(0.05);
        out.sigue = F.list.length === 1 && F.list[0].hold === null;
        // ...y al rehacerse, se disipa y se va del todo (sin dejar nada en la escena).
        C.dirty.clear();
        for (let i = 0; i < 120; i++) F.update(0.05);
        out.fuera = F.list.length === 0 && g.scene.children.length === n0 && +F.flashEl.style.opacity === 0;
        return out; })()`);
      comp('explosiones grandes: fogonazo, bola de fuego y humo; el humo se queda mientras se rehace el mundo y luego se disipa',
        r.sprites > 100 && r.fogonazo && r.sigue && r.fuera, JSON.stringify(r));
    }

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
