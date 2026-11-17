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
