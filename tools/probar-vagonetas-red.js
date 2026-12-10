'use strict';
// Prueba de las vagonetas en red (js/carts.js y js/net.js): dos ventanas del juego de verdad en el mismo servidor, una de
// anfitrión y otra de invitado. Que el invitado ve las del anfitrión y puede poner una, empujarla, cargar la de carga,
// montarse y conducir (la mueve el anfitrión con sus mandos), bajarse y quitarla; y que lo ve todo el otro.
const { abrirJuego, esperar } = require('./navegador.js');

let fallos = 0;
const comp = (q, ok, d) => { if (!ok) fallos++; console.log((ok ? 'OK  ' : 'MAL ') + q + (d !== undefined ? ': ' + d : '')); };

(async () => {
  let A;
  try {
    A = await abrirJuego({ ancho: 640, alto: 400 });
    const o = await A.ev(`(async () => { const c = {}, R = RAIL12.rail; for (let x = -30; x < 30; x++) for (let z = -6; z < 10; z++) c[x + ',0,' + z] = B.STONE;
      for (let x = -28; x <= 28; x++) { c[x + ',1,0'] = R; c[x + ',1,4'] = R; }
      const o = await __mcrf.captureScene({ cells: c }), g = __mcrf;
      g.carts.reset(); g.carts.add(g.carts.pieceAt(o.ox - 20, o.oy + 1, o.oz), 0.5); g.carts.add(g.carts.pieceAt(o.ox + 10, o.oy + 1, o.oz + 4), 0.5, 0, null, true);
      g.player.pos.set(o.ox, o.oy + 1, o.oz + 8); await g.net.host('Ana', { build: true }); g.playing = true; return o; })()`);
    const I = await A.otraPestana();
    await I.ev(`(async () => { localStorage.setItem('mcrf.playerName', 'Beto'); await __mcrf.joinMultiplayer(); const g = __mcrf; g.captureMode = true; g.playing = true;
      g.player.pos.set(${o.ox} - 20, ${o.oy + 2}, ${o.oz} + 2); g.player.flying = true; })()`);
    await esperar(1200);
    const en = (j, expr) => j.ev(`(() => { const g = __mcrf, C = g.carts; return ${expr}; })()`);

    let r = await en(I, `C.list.map((c) => [c.rid, +(c.x - ${o.ox}).toFixed(1), c.big ? 1 : 0])`);
    comp('el invitado ve las vagonetas del anfitrión (las suyas, con su número), y la de carga', r.length === 2 && r.every((q) => q[0]) && r.some((q) => q[2] === 1), JSON.stringify(r));

    await en(I, `(C.placeOn({ x: ${o.ox}, y: ${o.oy + 1}, z: ${o.oz} }, ''), 0)`);
    await esperar(800);
    r = [await en(A, 'C.list.length'), await en(I, 'C.list.length')];
    comp('el invitado pone una vagoneta: la tienen los dos', r[0] === 3 && r[1] === 3, r.join(' / '));

    await en(I, `(C.shove(C.list.find((c) => c.rid === 3), { x: 1, y: 0, z: 0 }), 0)`);
    await esperar(800);
    r = [await en(A, `+(C.list.find((c) => c.id === 3).x - ${o.ox}).toFixed(1)`), await en(I, `+(C.list.find((c) => c.rid === 3).x - ${o.ox}).toFixed(1)`)];
    comp('el invitado la empuja: se mueve en el anfitrión y el invitado la ve moverse', r[0] > 1.5 && Math.abs(r[0] - r[1]) < 1.5, r.join(' / '));

    await en(I, `(() => { const c = C.list.find((x) => x.big); g.hotbar[g.slot] = B.PLANKS; C.cargoClick(c); g.hotbar[g.slot] = B.COBBLE; C.cargoClick(c); return 0; })()`);
    await esperar(800);
    r = [await en(A, 'JSON.stringify(C.list.find((c) => c.big).load)'), await en(I, 'JSON.stringify(C.list.find((c) => c.big).load)')];
    comp('el invitado carga la de carga: la carga está en los dos', r[0] === r[1] && JSON.parse(r[0]).length === 2, r.join(' / '));

    await en(I, `(() => { C.mount(C.list.find((x) => x.rid === 1)); g.player.yaw = -Math.PI / 2; g.keys.KeyW = true; return 0; })()`);
    await esperar(2500);
    r = await en(A, `(() => { const c = C.list.find((x) => x.id === 1); return { x: +(c.x - ${o.ox}).toFixed(1), v: +c.v.toFixed(1), rider: c.rider }; })()`);
    const ri = await en(I, `({ riding: !!C.riding, dx: C.riding ? +Math.abs(g.player.pos.x - C.riding.x).toFixed(2) : -1 })`);
    comp('el invitado se monta y conduce: el anfitrión mueve la vagoneta con sus mandos y el invitado va en ella', r.rider > 0 && r.v > 6 && r.x > -15 && ri.riding && ri.dx < 0.3, JSON.stringify(r) + ' ' + JSON.stringify(ri));
    r = await en(A, '(C.mount(C.list.find((c) => c.id === 1)), !!C.riding)');
    comp('con el invitado montado, el anfitrión no puede subirse a esa', r === false);

    await en(I, `(() => { g.keys.KeyW = false; C.dismount(); return 0; })()`);
    await esperar(600);
    r = await en(A, 'C.list.find((c) => c.id === 1).rider');
    comp('el invitado se baja: queda libre en el anfitrión', r === 0, r);

    await en(I, `(C.pickUp(C.list.find((x) => x.rid === 3)), 0)`);
    await esperar(800);
    r = [await en(A, 'C.list.length'), await en(I, 'C.list.length')];
    comp('el invitado quita la que puso: desaparece en los dos', r[0] === 2 && r[1] === 2, r.join(' / '));

    // Locomotora y vagoneta cañón
    await en(I, `(C.placeOn({ x: ${o.ox} - 4, y: ${o.oy + 1}, z: ${o.oz} + 4 }, 'loco'), 0)`);
    await en(A, `(C.add(C.pieceAt(${o.ox} - 16, ${o.oy + 1}, ${o.oz} + 4), 0.5, 0, null, 'cannon'), 0)`);
    await esperar(800);
    r = await en(I, '[C.list.some((c) => c.loco), C.list.some((c) => c.cannon)]');
    comp('el invitado pone una locomotora y ve la vagoneta cañón del anfitrión', r[0] && r[1], JSON.stringify(r));
    await en(I, `(C.cargoClick(C.list.find((c) => c.loco), 0, { x: 1, y: 0, z: 0 }), 0)`);
    await esperar(1500);
    r = [await en(A, `(() => { const c = C.list.find((x) => x.loco); return [c.loco.thr, +Math.abs(c.v).toFixed(1)]; })()`), await en(I, `+(C.list.find((c) => c.loco).x - ${o.ox}).toFixed(1)`)];
    comp('el invitado arranca la locomotora (clic derecho): anda en el anfitrión y el invitado la ve moverse', r[0][0] > 0 && r[0][1] > 1 && r[1] > -3, JSON.stringify(r));
    const tiros = await en(A, 'g.siege.shots.length');
    await en(I, `(() => { C.mount(C.list.find((x) => x.cannon)); g.player.yaw = -Math.PI / 2; return 0; })()`);
    await esperar(500);
    await en(I, '(g.lastDir = { x: 1, y: 0.2, z: 0 }, C.fire(), 0)');
    await esperar(800);
    r = [await en(A, 'g.siege.shots.length') - tiros, await en(A, `+C.list.find((x) => x.cannon).v.toFixed(2)`)];
    comp('el invitado dispara la vagoneta cañón: el anfitrión ve el proyectil y la vagoneta retrocede', r[0] >= 1 && r[1] !== 0, JSON.stringify(r));
    await en(I, '(C.dismount(), 0)');

    // Ascensor de plataforma
    await en(A, `(() => { const c = {}; g.lifts.reset(); g.lifts.add(${o.ox} - 2, ${o.oy} + 1.25, ${o.oz} - 5, 3); g.setBlock(${o.ox} - 4, ${o.oy} + 6, ${o.oz} - 3, B.STONE); g.setBlock(${o.ox} - 3, ${o.oy} + 6, ${o.oz} - 3, LIFT12.button + 3); return 0; })()`);
    await esperar(800);
    r = await en(I, 'g.lifts.list.length');
    comp('el invitado ve el ascensor de plataforma del anfitrión', r === 1, r);
    await en(I, '(g.lifts.go(g.lifts.list[0]), 0)');
    await esperar(2500);
    r = [await en(A, `+(g.lifts.list[0].y - ${o.oy}).toFixed(2)`), await en(I, `+(g.lifts.list[0].y - ${o.oy}).toFixed(2)`)];
    comp('el invitado lo manda al piso siguiente: sube en el anfitrión y el invitado lo ve subir', r[0] === 6 && Math.abs(r[1] - 6) < 0.3, r.join(' / '));

    // Lo que lleva en la mano y el golpe del brazo, en el muñeco que ven los demás.
    await en(A, '(g.hotbar[g.slot] = B.BRICK, g.updateHotbar(), g.swingT = 1, 0)');
    await esperar(900);
    r = await en(I, `(() => { const a = [...g.net.avatars.values()][0]; return a ? [a.heldId === B.BRICK ? 1 : 0, a.heldMesh ? 1 : 0, a.swingN > 0 ? 1 : 0] : null; })()`);
    comp('el invitado ve en la mano del anfitrión lo que lleva (un ladrillo) y su golpe', r && r.join() === '1,1,1', JSON.stringify(r));
    const errores = A.errores.concat(I.errores);
    comp('sin errores en las dos ventanas', !errores.length, errores.slice(0, 3).join(' | '));
  } catch (e) {
    fallos++;
    console.log('MAL ' + e.message);
  } finally {
    if (A) await A.cerrar();
  }
  console.log(fallos ? fallos + ' FALLOS' : 'TODO BIEN');
  process.exit(fallos ? 1 : 0);
})();
