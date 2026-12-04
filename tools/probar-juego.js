// Comprobaciones en el juego de verdad (en Chrome o Edge sin ventana, con tools/navegador.js): cosas que necesitan el
// juego entero (game.js, el dibujo, los clics...) y no se pueden probar solo con los bloques. Tarda unos segundos.
// Uso: node tools/probar-juego.js
const { abrirJuego } = require('./navegador.js');
const { nuevoContexto } = require('./contexto.js');
const { ejec } = nuevoContexto();
const BLOCKS = ejec('BLOCKS'), id = (n) => BLOCKS.findIndex((b) => b && b.name === n);
const PIEDRA = id('Piedra'), AGUA = id('Agua'), J = ejec('JET11'), R0 = ejec('SPEAR10.railings[0]');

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
        r.n === 2 && /RESUMEN: [2-9] tirones/.test(txt) && /trozos [1-9]/.test(txt) && /dibujo [1-9]/.test(txt) && /Tarjeta gráfica:/.test(txt), JSON.stringify(r) + ' ' + (txt ? txt.split('\n')[7] : 'sin fichero'));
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
