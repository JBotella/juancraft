'use strict';
// Prueba de los trenes y el tranvía (js/trains.js) en el juego de verdad: poner, enganchar, curvas, estación, final de la
// vía, cuestas, choques, cargar, pintar, subirse, guardar y en red.
// Uso: node tools/probar-trenes.js [parte] [--fotos=carpeta]   (parte: marcha, uso, desvios, red o fotos; sin nada, todas menos las fotos)
const path = require('path'), fs = require('fs');
const { abrirJuego, esperar } = require('./navegador.js');
let fallos = 0;
const comp = (q, ok, d) => { if (!ok) fallos++; console.log((ok ? 'OK  ' : 'MAL ') + q + (d !== undefined ? ': ' + JSON.stringify(d) : '')); };
const fotos = (process.argv.find((a) => a.startsWith('--fotos=')) || '').slice(8), parte = process.argv.slice(2).find((a) => !a.startsWith('--'));

// En el juego: K (un kit del menú puesto como lo haría el jugador), poner, correr el tiempo y medir.
const AYUDA = `window.g = __mcrf; window.C = g.carts; window.byName = (n) => BLOCKS.findIndex((d) => d && d.name === n && d.kit);
  window.kit = (c, n, x, y, z, f) => { for (const [a, b, d, id] of BLOCKS[byName(n)].kit.cells(x, y, z, f)) c[a + ',' + b + ',' + d] = id; };
  window.suelo = () => { const c = {}; for (let x = -31; x < 32; x++) for (let z = -31; z < 32; z++) c[x + ',0,' + z] = B.STONE; return c; };
  window.escena = async (c) => { C.reset(); window.o = await g.captureScene({ cells: c }); C.reset(); g.player.pos.set(o.ox, o.oy + 9, o.oz + 12); g.player.flying = true; return o; };
  window.pon = (k, x, z, dx = 1, dz = 0, y = 1) => { const n = C.list.length; C.placeOn({ x: o.ox + x, y: o.oy + y, z: o.oz + z }, k, { x: dx, z: dz }); return C.list.length > n ? C.list[n] : null; };
  window.run = (s, f) => { for (let i = 0; i < s * 60; i++) { C.update(1 / 60); if (f) f(i); } };
  window.huecos = () => C.list.flatMap((a) => a.links.filter((b) => b.id > a.id).map((b) => { const ea = a.hook.get(b).end, eb = b.hook.get(a).end, p = (c, e) => { const d = C.bodyDir(c); return [c.x + d[0] * e * c.rail.L / 2, c.y + d[1] * e * c.rail.L / 2, c.z + d[2] * e * c.rail.L / 2]; }, A = p(a, ea), Q = p(b, eb); return Math.hypot(A[0] - Q[0], A[1] - Q[1], A[2] - Q[2]); }));
  0`;
const OVALO = `const c = suelo(), V = RAIL12.rail; for (let x = -12; x <= 12; x++) { c[x + ',1,20'] = V + 1; c[x + ',1,-5'] = V + 1; }
  kit(c, 'Curva de vía de radio 12,5 a la derecha', -13, 1, 20, 3); kit(c, 'Curva de vía de radio 12,5 a la derecha', 13, 1, -5, 1);
  kit(c, 'Curva de vía de radio 12,5 a la derecha', -25, 1, 7, 0); kit(c, 'Curva de vía de radio 12,5 a la derecha', 25, 1, 8, 2);`;

const partes = {
  async marcha(J) {
    let r = await J.ev(`(async () => { ${OVALO} await escena(c);
      const L = pon('vapor', 4, 20), t = pon('tender', -1, 20), a = pon('coche', -9, 20); const n = C.list.length, en = C.list.map((q) => q.links.length);
      L.loco.thr = 0.8; const p0 = [L.x, L.z]; let lejos = 0, hueco = 0, orden = true, vuelta = 0, d = 0, px = L.x, pz = L.z;
      run(25, () => { hueco = Math.max(hueco, ...huecos()); d += Math.hypot(L.x - px, L.z - pz); px = L.x; pz = L.z; lejos = Math.max(lejos, Math.hypot(L.x - p0[0], L.z - p0[1])); });
      return { n, en, d: Math.round(d), lejos: Math.round(lejos), hueco: +hueco.toFixed(2), v: +Math.abs(L.v).toFixed(1), juntos: L.links.length === 1 && t.links.length === 2 }; })()`);
    comp('tren de vapor: el ténder y el coche se enganchan solos al ponerlos; da vueltas al óvalo sin soltarse ni separarse', r.n === 3 && r.en.join() === '1,2,1' && r.d > 200 && r.lejos > 22 && r.hueco < 0.7 && r.juntos, r);

    r = await J.ev(`(async () => { const c = suelo(); for (let x = -30; x <= 30; x++) c[x + ',1,0'] = RAIL12.rail + 1; c['8,1,0'] = RAIL12.boost + 1; await escena(c);
      const L = pon('diesel', -17, 0), a = pon('coche', -25, 0); L.loco.thr = 1; let vm = 0, dec = 0, va = 0; run(14, () => { const v = Math.abs(L.v); vm = Math.max(vm, v); if (v > 0.5) dec = Math.max(dec, (va - v) * 60); va = v; });
      const parada = { x: +(L.x - o.ox).toFixed(2), v: L.v, hold: L.hold }; g.setBlock(o.ox + 8, o.oy + 1, o.oz, RAIL12.boost + 3); run(1.5); g.setBlock(o.ox + 8, o.oy + 1, o.oz, RAIL12.boost + 1); run(20);
      const fin = { x: +(L.x - o.ox).toFixed(2), v: L.v, thr: L.loco.thr }; L.loco.gear = -1; L.loco.thr = 1; run(3); return { vm: +vm.toFixed(1), dec: +dec.toFixed(1), parada, fin, atras: +(L.x - o.ox).toFixed(1) }; })()`);
    comp('estación: frena con suavidad con la locomotora encima, sigue con un pulso de energía, para antes del final de la vía y da marcha atrás', r.vm > 5 && r.dec < 5 && Math.abs(r.parada.x - 8.5) < 0.1 && r.parada.v === 0 && r.fin.x > 25 && r.fin.x <= 27.1 && r.fin.v === 0 && r.fin.thr === 0 && r.atras < r.fin.x - 1, r);

    r = await J.ev(`(async () => { const c = suelo(), T = TRAIN12.tramRail + 1; for (let x = -30; x <= -6; x++) c[x + ',1,0'] = T;
      for (let i = 0; i < 5; i++) { c[(-5 + i) + ',1,0'] = B.STONE; for (let y = 1; y <= i; y++) c[(-5 + i) + ',' + y + ',0'] = B.STONE; c[(-5 + i) + ',' + (i + 1) + ',0'] = T; } for (let x = 0; x <= 14; x++) { for (let y = 1; y <= 5; y++) c[x + ',' + y + ',0'] = B.STONE; c[x + ',6,0'] = T; }
      await escena(c); const L = pon('tranvia', -20, 0); L.loco.thr = 1; let cab = 0; run(12, () => { cab = Math.max(cab, C.bodyDir(L)[1]); }); const sube = [+(L.x - o.ox).toFixed(1), +(L.y - o.oy).toFixed(1)]; L.loco.thr = 0;
      L.loco.gear = -1; L.loco.thr = 0.3; let vb = 0; run(12, () => { vb = Math.max(vb, Math.abs(L.v)); }); return { sube, cab: +cab.toFixed(2), vb: +vb.toFixed(1), baja: [+(L.x - o.ox).toFixed(1), +(L.y - o.oy).toFixed(1)] }; })()`);
    comp('tranvía: sube una cuesta de 45° por la vía de adoquín y la baja sin embalarse', r.sube[1] > 6 && r.cab > 0.6 && r.baja[1] < 1.3 && r.vb < 7, r);

    r = await J.ev(`(async () => { const c = suelo(); for (let x = -30; x <= 30; x++) c[x + ',1,0'] = RAIL12.rail + 1; await escena(c);
      const A = pon('diesel', -22, 0), b = pon('cerrado', 2, 0); A.v = 8 * A.front; run(3); const x = [A, b].map((q) => +(q.x - o.ox).toFixed(1)), hueco = +(b.x - A.x - 8).toFixed(2), vb = +b.v.toFixed(1); C.reset();
      const L = pon('diesel', -22, 0), v = C.add(C.pieceAt(o.ox - 4, o.oy + 1, o.oz), 0.5); L.loco.thr = 0.6; run(6); return { x, hueco, vb, vago: +(v.x - o.ox).toFixed(1), tren: +(L.x - o.ox).toFixed(1), sep: +(v.x - L.x).toFixed(2) }; })()`);
    comp('choques: el tren empuja a un vagón parado sin meterse en él, y aparta una vagoneta', r.hueco >= -0.05 && r.x[1] > 3 && r.sep > 4.3 && r.vago > -3, r);

    r = await J.ev(`(async () => { const c = suelo(); for (let x = -30; x <= 30; x++) c[x + ',1,0'] = RAIL12.rail + 1; await escena(c);
      const A = pon('coche', -10, 0), D = pon('coche', 0, 0), id = RAIL12.rail + 1; run(0.2); for (let x = -15; x <= -5; x++) g.setBlock(o.ox + x, o.oy + 1, o.oz, 0); run(2); const suelto = !A.piece && A.links.length === 0 && D.links.length === 0 && !!D.piece;
      for (let x = -15; x <= -5; x++) g.setBlock(o.ox + x, o.oy + 1, o.oz, id); run(1); return { suelto, vuelve: !!A.piece, y: +(A.y - o.oy).toFixed(2) }; })()`);
    comp('sin vía: el coche se suelta del tren y cae; al volver a poner la vía, se engancha a ella', r.suelto && r.vuelve, r);
  },

  async uso(J) {
    let r = await J.ev(`(async () => { const c = suelo(); for (let x = -30; x <= 30; x++) c[x + ',1,0'] = RAIL12.rail + 1; for (let x = -30; x <= 30; x++) c[x + ',1,-1'] = B.STONE; await escena(c); g.playing = false; const out = {};
      const T = pon('tranvia', 0, 0); g.lastDir = { x: 1, y: 0, z: 0 }; g.player.pos.set(o.ox, o.oy + 2, o.oz + 4); C.mount(T); out.sube = C.riding === T; const x0 = T.x;
      for (let i = 0; i < 180; i++) { C.drive(1 / 60, { forward: true }); C.update(1 / 60); } out.anda = +(T.x - x0).toFixed(1); out.ojos = [+(g.player.pos.x - T.x).toFixed(2), +(g.player.pos.y + CONFIG.player.eyeHeight - T.y).toFixed(2)];
      C.horn(T); for (let i = 0; i < 240; i++) { C.drive(1 / 60, { back: true }); C.update(1 / 60); } out.frena = T.v; g.lastDir = { x: -1, y: 0, z: 0 }; for (let i = 0; i < 30; i++) C.drive(1 / 60, { forward: true }); out.atras = T.v * T.front < 0; out.cabina = +(g.player.pos.x - T.x).toFixed(1);
      C.drive(1 / 60, { sneak: true }); out.baja = !C.riding; out.pies = [+(g.player.pos.y - o.oy).toFixed(2), +Math.abs(g.player.pos.z - T.z).toFixed(2)];
      T.loco.thr = 0; T.v = 0; const p = g.player; p.pos.set(T.x, o.oy + 1, T.z + 1.2); p.vel.set(0, 0, 0); C.collidePlayer(); out.fuera = +(p.pos.z - T.z).toFixed(2);
      const h = C.raycast({ x: T.x + 3, y: T.y + 1.5, z: T.z + 5 }, { x: 0, y: 0, z: -1 }, 9); out.rayo = h && h.cart === T ? +h.t.toFixed(2) : null; return out; })()`);
    comp('tranvía: te subes, W y S, marcha atrás desde la otra cabina, Mayús te deja en el andén; no se atraviesa y se apunta a él',
      r.sube && r.anda > 5 && Math.abs(r.ojos[0] - 3.1) < 0.3 && Math.abs(r.ojos[1] - 2.32) < 0.1 && Math.abs(r.frena) < 0.01 && r.atras && r.cabina < -3 && r.baja && Math.abs(r.pies[0] - 2.02) < 0.1 && r.fuera >= 1.39 && Math.abs(r.rayo - 3.9) < 0.1, r);

    r = await J.ev(`(async () => { ${OVALO} await escena(c); const out = {}, L = pon('diesel', 5, 20), A = pon('abierto', -3, 20), K = pon('coche', -12, 20, -1), look = { x: 1, z: 0 };
      for (let i = 0; i < 24; i++) C.cargoClick(A, B.PLANKS, look); out.carga = A.load.length; const lana = BLOCKS.findIndex((d) => d && d.name === 'Lana roja'); C.cargoClick(K, lana, look); C.cargoClick(L, lana, look); out.pintura = [K.paint, L.paint, L.loco.thr];
      C.cargoClick(L, 0, look); out.marcha = L.loco.thr; run(9); const antes = C.list.map((q) => [q.kind, +q.x.toFixed(1), +q.z.toFixed(1), C.bodyDir(q).map((n) => +n.toFixed(1)).join()]);
      const sv = JSON.parse(JSON.stringify(C.serialize())); C.load(sv); const despues = C.list.map((q) => [q.kind, +q.x.toFixed(1), +q.z.toFixed(1), C.bodyDir(q).map((n) => +n.toFixed(1)).join()]);
      out.igual = JSON.stringify(antes) === JSON.stringify(despues) || [antes, despues]; out.guardado = [C.list[1].load.length, C.list[2].paint, C.list[0].loco.thr, C.list.map((q) => q.links.length).join()]; run(3); out.sigue = Math.abs(C.list[0].v) > 1 && C.list[1].links.length === 2;
      const Q = C.list[1], n0 = Q.load.length; C.list[0].loco.thr = 0; C.unloadAll(Q); out.descarga = n0 - Q.load.length;
      C.coupleClick(C.list[1]); C.coupleClick(C.list[2]); out.suelta = C.list[2].links.length; C.coupleClick(C.list[1]); C.coupleClick(C.list[2]); out.engancha = C.list[2].links.length; const k = C.list[1]; C.pickUp(k); out.quita = C.list.map((q) => q.links.length + '/' + q.hook.size).join(); return out; })()`);
    comp('vagones: se cargan (24), se pintan con lana, se guardan y se cargan igual en plena curva; descargar, desenganchar y quitar',
      r.carga === 24 && r.pintura.join() === 'roja,roja,0' && r.marcha === 0.75 && r.igual === true && r.guardado.join() === '24,roja,0.75,1,2,1' && r.sigue && r.descarga > 10 && r.suelta === 0 && r.engancha === 1 && r.quita === '0/0,0/0', r);

    r = await J.ev(`(async () => { const c = suelo(), V = RAIL12.rail; for (let x = -30; x <= 30; x++) c[x + ',1,0'] = V + 1; c['0,1,0'] = RAIL12.switchRail + 1; c['0,1,1'] = V; for (let x = 6; x < 8; x++) c[x + ',1,0'] = RAIL12.detector + 1; await escena(c);
      const y = o.oy + 1, out = {}, D = pon('coche', 0, 0); g.player.sneaking = false; out.encima = C.trainOver(o.ox, y, o.oz); g.target = { x: o.ox, y, z: o.oz, id: g.world.get(o.ox, y, o.oz), n: [0, 1, 0], t: 1 }; g.targetCart = null; g.placeBlock(); out.bloqueado = !BLOCKS[g.world.get(o.ox, y, o.oz)].railSwitch.on;
      C.reset(); const E = pon('coche', 3, 0); run(0.2); out.detecta = BLOCKS[g.world.get(o.ox + 7, y, o.oz)].detectorRail.on; C.reset(); run(1); out.apaga = !BLOCKS[g.world.get(o.ox + 7, y, o.oz)].detectorRail.on;
      const n = C.list.length; pon('coche', 28, 0); out.sinSitio = C.list.length === n; const cp = { x: 0, z: 0 }; const objetos = TRAIN12.items.every((id) => TRAIN[BLOCKS[id].cartItem]); out.objetos = objetos; return out; })()`);
    comp('desvío bloqueado con un tren encima, vía detectora bajo todo el largo, y no se ponen donde no caben', r.encima && r.bloqueado && r.detecta && r.apaga && r.sinSitio && r.objetos, r);
  },

  async desvios(J) {
    // La vía entra por x = -30..-1 (z = 0) y el desvío, hacia el este, empieza en x = 0: recto por z = 0, el ramal por z = 3.
    const VIA = `const c = suelo(), V = RAIL12.rail + 1, y = 1, puestos = (f) => { let n = 0; for (const [a, b, d, id] of BLOCKS[byName('Desvío amplio a vía paralela a la derecha')].kit.cells(o.ox, o.oy + 1, o.oz, 1)) { const q = BLOCKS[g.world.get(a, b, d)].turnout; if (q && q.on === f) n++; } return n; };
      for (let x = -30; x < 0; x++) c[x + ',1,0'] = V; kit(c, 'Desvío amplio a vía paralela a la derecha', 0, 1, 0, 1); for (let x = 12; x <= 30; x++) { c[x + ',1,0'] = V; c[x + ',1,3'] = V; } await escena(c); const P = () => C.throwPoints(o.ox + 5, o.oy + 1, o.oz), N = puestos(false), rel = (q) => [+(q.x - o.ox).toFixed(1), +(q.z - o.oz).toFixed(1)];`;
    let r = await J.ev(`(async () => { ${VIA} const out = { N }; const viaje = () => { C.reset(); const L = pon('diesel', -12, 0); pon('coche', -21, 0); L.loco.thr = 0.6; let h = 0, choca = null; run(7, () => { h = Math.max(h, ...huecos()); if (choca === null && L.x - o.ox > 5) choca = P(); }); return { n: C.list[0].links.length, fin: rel(L), cola: rel(C.list[1]), h: +h.toFixed(2), choca }; };
      out.recto = viaje(); C.reset(); out.cambia = P(); out.enRamal = puestos(true); out.ramal = viaje(); C.reset(); P(); out.vuelve = puestos(false); return out; })()`);
    comp('desvío amplio: el tren va recto o por el ramal según esté, sin soltarse; con el tren encima no cambia', r.N > 15 && r.recto.fin[1] === 0.5 && r.recto.cola[1] === 0.5 && r.recto.fin[0] > 15 && r.cambia && r.enRamal === r.N && r.ramal.fin[1] === 3.5 && r.ramal.fin[0] > 15 && r.ramal.n === 1 && r.ramal.h < 0.7 && r.recto.choca === false && r.ramal.choca === false && r.vuelve === r.N, r);

    r = await J.ev(`(async () => { ${VIA} const out = { N }, viene = (z) => { C.reset(); const L = pon('diesel', 20, z, -1); L.loco.thr = 0.6; run(9); return rel(L); };
      out.deRamal = viene(3); out.trasRamal = puestos(true); out.deRecto = viene(0); out.trasRecto = puestos(false);
      C.reset(); const E = BLOCKS.findIndex((d) => d && d.power && d.power.kind === 'block'), en = (id) => { g.setBlock(o.ox, o.oy + 1, o.oz - 1, id); g.updatePower(o.ox, o.oy + 1, o.oz - 1); };
      const cab = BLOCKS.findIndex((d) => d && d.power && d.power.kind === 'lever' && !d.power.on); en(E); out.conE = puestos(true); en(cab); out.sinE = puestos(false);
      const K = pon('coche', 5, 0); en(E); out.espera = puestos(false); C.reset(); pon('coche', -20, 0); run(0.2); out.luego = puestos(true);
      const v = C.add(C.nearestPiece ? C.pieceAt(o.ox - 10, o.oy + 1, o.oz) : C.pieceAt(o.ox - 10, o.oy + 1, o.oz), 0.5); v.v = 8 * (v.piece.ends[1].x > v.piece.ends[0].x ? 1 : -1); run(3); out.vagoneta = rel(v);
      return out; })()`);
    comp('desvío amplio: de talón lo cambia el tren; obedece a la energía, y con un vagón encima espera a que pase', r.deRamal[1] === 0.5 && r.deRamal[0] < -5 && r.trasRamal === r.N && r.deRecto[1] === 0.5 && r.deRecto[0] < -5 && r.trasRecto === r.N && r.conE === r.N && r.sinE === r.N && r.espera === r.N && r.luego === r.N && r.vagoneta[0] > 2 && r.vagoneta[1] > 0.5, r);

    r = await J.ev(`(async () => { ${VIA} const out = { malos: [] }; C.reset(); const espera = (ms) => new Promise((f) => setTimeout(f, ms));
      BLOCKS.forEach((d, id) => { if (!d || !d.turnout) return; let q = id; for (let i = 0; i < 4; i++) q = BLOCKS[q].rotate(); if (q !== id || BLOCKS[BLOCKS[id].turnout.alt].turnout.alt !== id) out.malos.push('giro ' + id); const m = MirrorBlocks.of(id); if (!BLOCKS[m].turnout || BLOCKS[m].turnout.on !== d.turnout.on || MirrorBlocks.of(m) !== id) out.malos.push('espejo ' + id); });
      out.malos = out.malos.slice(0, 5); P(); const L = pon('diesel', -8, 0); L.loco.thr = 0.5; while (L.x - o.ox < 6) run(0.05); L.v = 0; L.loco.thr = 0; const fino = (q) => [+(q.x - o.ox).toFixed(3), +(q.z - o.oz).toFixed(3)], a = fino(L); C.load(JSON.parse(JSON.stringify(C.serialize()))); out.guarda = [a, fino(C.list[0])]; C.reset();
      g.playing = true; g.setBlock(o.ox + 4, o.oy + 1, o.oz, 0); await espera(1500); out.quedan = puestos(true) + puestos(false); return out; })()`);
    comp('desvío amplio: gira, se refleja, guarda el tren a medio ramal y, roto por un sitio, se va entero', !r.malos.length && r.guarda[0].every((q, i) => Math.abs(q - r.guarda[1][i]) < 0.03) && r.guarda[0][1] > 0.6 && r.quedan === 0, r);

    r = await J.ev(`(async () => { const c = suelo(), T = TRAIN12.tramRail + 1; for (let x = -30; x < 0; x++) c[x + ',1,0'] = T; kit(c, 'Desvío de tranvía a la derecha', 0, 1, 0, 1); for (let x = 4; x <= 30; x++) c[x + ',1,0'] = T; for (let z = 4; z <= 28; z++) c['3,1,' + z] = TRAIN12.tramRail;
      for (const x of [-24, -12, 14]) kit(c, 'Poste de catenaria', x, 1, 2, 0); kit(c, 'Poste de catenaria', 5, 1, 12, 0); await escena(c); g.catenary.reset(); g.catenary.update(0.1); const K = g.catenary, out = { postes: K.posts.size, cables: K.wires, mallas: K.meshes.length };
      C.throwPoints(o.ox, o.oy + 1, o.oz); K.update(1); out.cambiado = K.wires; const L = pon('tranvia', -12, 0); L.loco.thr = 0.4; run(9); out.tranvia = [+(L.x - o.ox).toFixed(1), +(L.z - o.oz).toFixed(1)];
      const A = g.catenary.arms([...K.posts][0])[0]; out.alto = +(A.p[1] - o.oy).toFixed(2); g.setBlock(o.ox - 12, o.oy + 1, o.oz + 2, 0); g.playing = true; await new Promise((f) => setTimeout(f, 2500)); K.update(1); out.sinUno = [K.posts.size, K.wires]; return out; })()`);
    comp('catenaria: el cable une los postes por la vía y por los dos ramales del desvío; roto el poste, cae entero; el tranvía coge su desvío', r.postes === 4 && r.mallas === 4 && r.cables >= 3 && r.cambiado === r.cables && r.tranvia[0] === 3.5 && r.tranvia[1] > 5 && r.sinUno[0] === 3 && r.sinUno[1] < r.cables, r);
  },

  async red(J) {
    await J.ev(`(async () => { const c = suelo(); for (let x = -30; x <= 30; x++) c[x + ',1,0'] = RAIL12.rail + 1; await escena(c); const A = pon('diesel', 2, 0); pon('coche', -7, 0); A.loco.thr = 0; await g.net.host('Ana', { build: true }); g.playing = true; })()`);
    const o = await J.ev('o'), I = await J.otraPestana();
    await I.ev(`(async () => { localStorage.setItem('mcrf.playerName', 'Beto'); await __mcrf.joinMultiplayer(); const g = __mcrf; g.captureMode = true; g.playing = true; g.player.pos.set(${o.ox}, ${o.oy + 3}, ${o.oz + 6}); g.player.flying = true; })()`);
    await I.ev(AYUDA); await esperar(1200);
    let r = await I.ev(`C.list.map((c) => [c.kind, c.links.length, c.bogies ? c.bogies.length : 0])`);
    comp('red: el invitado ve el tren entero, enganchado y sobre su vía', r.length === 2 && r[0][0] === 'diesel' && r[1][0] === 'coche' && r.every((q) => q[1] === 1 && q[2] === 2), r);
    await I.ev(`(C.placeOn({ x: ${o.ox - 17}, y: ${o.oy + 1}, z: ${o.oz} }, 'cerrado'), C.mount(C.list[0]), g.player.yaw = -Math.PI / 2, g.keys.KeyW = true, 0)`);
    for (let i = 0; i < 40 && (await J.ev('C.list[0].x - o.ox')) < 5; i++) await esperar(250);
    r = [await J.ev(`({ n: C.list.length, x: C.list[0].x - ${o.ox}, rider: C.list[0].rider, cola: C.list.map((c) => c.links.length) })`), await I.ev(`({ n: C.list.length, dx: Math.abs(g.player.pos.x - C.list[0].x), va: C.riding === C.list[0] })`)];
    comp('red: el invitado añade un vagón (se engancha) y conduce el tren', r[0].n === 3 && r[1].n === 3 && r[0].x > 4 && r[0].rider > 0 && r[0].cola.join() === '1,2,1' && r[1].va && r[1].dx < 3, r);
    // Un desvío amplio, lejos del tren: lo pone el anfitrión y lo cambia el invitado.
    await J.ev(`(() => { const cs = BLOCKS[byName('Desvío amplio en curva a la derecha')].kit.cells(o.ox - 20, o.oy + 1, o.oz + 20, 1); window.des = cs; g.bulk((s) => { for (const [a, b, c, id] of cs) s(a, b, c, id); }); g.placePoste = BLOCKS[byName('Poste de catenaria')].kit.cells(o.ox - 25, o.oy + 1, o.oz + 1, 0); g.bulk((s) => { for (const [a, b, c, id] of g.placePoste) s(a, b, c, id); }); return 0; })()`);
    await esperar(1500); const cambia = await I.ev(`C.throwPoints(${o.ox - 20}, ${o.oy + 1}, ${o.oz + 20})`); await esperar(2500);
    const cuenta = `des.map(([a, b, c]) => BLOCKS[g.world.get(a, b, c)].turnout).filter((q) => q && q.on).length`; await I.ev('(window.des = ' + JSON.stringify(await J.ev('des')) + ', 0)');
    r = { cambia, celdas: await J.ev('des.length'), anfitrion: await J.ev(cuenta), invitado: await I.ev(cuenta), postes: [await J.ev('g.catenary.posts.size'), await I.ev('g.catenary.posts.size')] };
    comp('red: el invitado cambia un desvío amplio, queda entero en los dos, y ve los postes de catenaria', r.cambia && r.anfitrion === r.celdas && r.invitado === r.celdas && r.postes.join() === '1,1', r);
    if (I.errores.length) comp('sin errores en el invitado', false, I.errores.slice(0, 3));
  },

  async fotos(J) {
    if (!fotos) return;
    fs.mkdirSync(fotos, { recursive: true });
    const foto = async (n, p, m) => { await J.ev(`(g.captureView([o.ox + ${p[0]}, o.oy + ${p[1]}, o.oz + ${p[2]}], [o.ox + ${m[0]}, o.oy + ${m[1]}, o.oz + ${m[2]}]), 0)`); await J.fotogramas(12); await J.captura(path.join(fotos, n + '.png')); };
    await J.ev(`(async () => { ${OVALO} for (let x = -20; x <= 22; x++) { c[x + ',1,8'] = RAIL12.rail + 1; c[x + ',1,2'] = TRAIN12.tramRail + 1; for (const z of [0, 1, 3, 4]) c[x + ',1,' + z] = TRAIN12.paving; } await escena(c);
      pon('vapor', 6, 20); pon('tender', 0, 20); pon('coche', -7, 20); pon('coche', -17, 20); pon('diesel', 18, 8); pon('abierto', 10, 8); const A = C.list.find((q) => q.kind === 'abierto'); for (let i = 0; i < 20; i++) C.cargoClick(A, B.PLANKS, { x: 1, z: 0 }); pon('cerrado', 2, 8); pon('cisterna', -6, 8); pon('plataforma', -14, 8); pon('automotor', -12, 2); pon('tranvia', 5, 2);
      C.list[0].loco.thr = 0.5; run(4.5); C.list[0].loco.thr = 0; C.list.forEach((c) => { c.v = 0; c.lightT = 0; }); C.update(0.01); })()`);
    await J.fotogramas(30);
    if (process.argv.includes('--desvios')) {
      await J.ev(`(async () => { const c = suelo(), V = RAIL12.rail + 1, T = TRAIN12.tramRail + 1; for (let x = -30; x < 0; x++) c[x + ',1,10'] = V; kit(c, 'Desvío amplio a vía paralela a la derecha', 0, 1, 10, 1); for (let x = 12; x < 31; x++) { c[x + ',1,10'] = V; c[x + ',1,13'] = V; } kit(c, 'Desvío amplio en curva a la izquierda', -16, 1, 10, 1);
        for (let x = -30; x <= 30; x++) for (let z = -8; z <= 0; z++) c[x + ',1,' + z] = TRAIN12.paving; for (let x = -30; x <= 30; x++) c[x + ',1,-6'] = T; kit(c, 'Desvío de tranvía a la derecha', 0, 1, -6, 1); for (let z = -2; z <= 0; z++) c['3,1,' + z] = TRAIN12.tramRail; for (let z = 1; z < 5; z++) c['3,1,' + z] = TRAIN12.tramRail;
        for (const x of [-24, -10, 6, 20]) kit(c, 'Poste de catenaria', x, 1, -4, 0); kit(c, 'Poste de catenaria', 5, 1, 2, 0); await escena(c); g.catenary.reset(); C.throwPoints(o.ox + 5, o.oy + 1, o.oz + 10); pon('tranvia', -8, -6); const L = pon('diesel', -6, 10); pon('coche', -15, 10); L.loco.thr = 0.5; while (L.x - o.ox < 8) run(0.05); L.v = 0; L.loco.thr = 0; C.list.forEach((q) => { q.v = 0; q.lightT = 0; }); C.update(0.01); })()`);
      await J.fotogramas(40);
      await foto('desvio', [14, 9, 22], [4, 1, 10]); await foto('desvio-solo', [-12, 8, 2], [-12, 1, 8.5]); await foto('catenaria', [6, 5, 1.5], [-6, 3, -6]); await foto('catenaria-alto', [12, 13, 6], [2, 2, -5]);
      return;
    }
    await foto('tranvia', [11.5, 3.6, 8.2], [5.5, 2.4, 2.5]);
    await foto('vapor', [20, 5, 28], [15, 2.4, 18]);
    await foto('curva', [2, 15, 30], [8, 1, 17]);
    await foto('mercancias', [2, 6, 17], [6, 2, 8.5]);
    await foto('diesel', [25, 4, 13], [17, 2, 8.5]);
    await foto('automotor', [-5, 3.8, -3.5], [-11, 2, 2.5]);
    await J.ev(`(C.mount(C.list.find((c) => c.kind === 'tranvia')), g.player.yaw = -Math.PI / 2, g.player.pitch = 0, 0)`); await J.fotogramas(12); await J.captura(path.join(fotos, 'dentro.png'));
  },
};

(async () => {
  const cuales = parte ? [parte] : ['marcha', 'uso', 'desvios', 'red'];
  // Cada parte, en su propio juego y a la vez.
  await Promise.all(cuales.map(async (p) => {
    let J;
    try { J = await abrirJuego({ ancho: p === 'fotos' ? 1000 : 480, alto: p === 'fotos' ? 640 : 300 }); await J.ev(AYUDA); await partes[p](J); if (J.errores.length) comp('sin errores en el juego (' + p + ')', false, J.errores.slice(0, 3)); }
    catch (e) { comp(p, false, String(e && e.message || e).slice(0, 900)); } finally { if (J) await J.cerrar(); }
  }));
  console.log(fallos ? fallos + ' MAL' : 'TODO BIEN');
  process.exit(fallos ? 1 : 0);
})();
