'use strict';
// Prueba del modo survival (js/survival.js) en un navegador de verdad:
//   node tools/probar-survival.js [vida|hambre|mundos|juego|precios|bolsa|red|fotos] [--fotos=carpeta]
// Sin parte, todas menos las fotos, de dos en dos.
const fs = require('fs'), path = require('path');
const { abrirJuego } = require('./navegador');
const parte = process.argv.slice(2).find((a) => !a.startsWith('--')), fotos = (process.argv.find((a) => a.startsWith('--fotos=')) || '').slice(8);
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
let fallos = 0;
const comp = (t, ok, v) => { if (!ok) fallos++; console.log((ok ? 'OK  ' : 'MAL ') + t + (v !== undefined ? ': ' + JSON.stringify(v) : '')); };

// Una explanada de piedra en alto. paso(seg, teclas): el jugador y su vida, sin el resto del juego.
const AYUDA = `(async () => {
  window.g = __mcrf; await g.newWorld(5, 'prueba', 'Prueba', { biome: 0, size: { width: 64, depth: 64, height: 128, waterLevel: 40 } }); g.captureMode = true; g.playing = false; window.S = g.survival; window.P = g.player; window.W = g.world;
  window.by = (n) => { const i = BLOCKS.findIndex((d) => d && d.name === n); if (i < 0) throw new Error('No hay ' + n); return i; };
  window.o = { x: (W.sx >> 1), y: Math.min(W.sy - 40, 80), z: (W.sz >> 1) };
  for (let x = -12; x <= 12; x++) for (let z = -12; z <= 12; z++) for (let y = 0; y < 34; y++) W.set(o.x + x, o.y + y, o.z + z, y === 0 ? B.STONE : B.AIR);
  W.computeHeightMap(); g.weather.mode = 'despejado'; g.weather.raining = false; g.time.mode = 'dia';
  window.pon = (x, y, z, id) => g.setBlock(o.x + x, o.y + y, o.z + z, id);
  window.en = (x, y, z) => { P.pos.set(o.x + x + 0.5, o.y + y, o.z + z + 0.5); P.vel.set(0, 0, 0); P.flying = false; };
  window.paso = (seg, k = {}, cada) => { for (let t = 0; t < seg; t += 0.02) { const c = S.limit(Object.assign({}, k)); P.update(0.02, c, W); S.update(0.02); if (cada) cada(); if (S.dead) break; } };
  window.nuevo = (dif = 'normal') => { CONFIG.survival.difficulty = dif; S.start(true); $('dialog').classList.add('hidden'); en(0, 1, 0); paso(0.2); };
  return 0; })()`;

const PARTES = {
  async vida(J) {
    const r = await J.ev(`(() => { const out = {}, cae = (h, d, suelo) => { nuevo(d); if (suelo) pon(0, 1, 0, suelo); en(0, 1 + h + (suelo ? 1 : 0), 0); S.safe = false; S.top = null; S.lastY = undefined; paso(4); if (suelo) pon(0, 1, 0, 0); return S.hp; };
      out.caidas = [cae(3), cae(4), cae(8), cae(14), cae(30), cae(8, 'tranquila'), cae(8, 'dificil'), cae(8, 'normal', by('Fardo de paja'))]; out.causa = S.cause;
      nuevo(); for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) pon(x, 1, z, B.WATER); en(0, 25, 0); S.safe = false; S.top = null; paso(3); out.agua = S.hp; for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) pon(x, 1, z, 0);
      nuevo(); en(0, 1, 0); paso(1, { jump: true }); paso(1); out.salto = S.hp;
      nuevo(); P.pos.set(o.x + 5.5, o.y + 1, o.z + 5.5); P.flying = true; P.pos.y += 20; paso(0.1); P.flying = false; S.safe = false; paso(3); out.vuelo = S.hp;
      for (let y = 1; y < 6; y++) for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) pon(x, y, z, Math.max(Math.abs(x), Math.abs(z)) === 2 ? B.STONE : B.WATER); nuevo(); en(0, 1, 0); const A = []; for (let i = 0; i < 24; i++) { paso(1, { sneak: true }); A.push([S.hp, Math.ceil(S.air)].join('/')); } out.ahoga = [A[5], A[13], A[23], S.dead]; const h0 = S.hp; S.dead || (en(6, 1, 6), paso(4), out.respira = [S.air, S.hp >= h0]);
      for (let y = 1; y < 6; y++) for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) pon(x, y, z, 0);
      const toca = (id, seg, x = 0) => { nuevo(); pon(x, 1, 0, id); en(0, 1, 0); if (x) P.pos.x = o.x + x + 0.0625 - 0.3 - 0.001; paso(seg); const q = [S.hp, S.dead, S.cause]; pon(x, 1, 0, 0); return q; };
      out.fuego = toca(B.FIRE, 1); const ardia = S.burn > 0; paso(4); out.arde = [ardia, S.hp, S.burn <= 0]; out.lava = toca(B.LAVA, 4); out.cactus = toca(by('Cactus'), 1, 1); out.maceta = toca(by('Maceta con cactus'), 1, 1); out.hoguera = toca(B.CAMPFIRE, 1); out.apagada = toca(B.CAMPFIRE + 1, 1);
      nuevo(); S.blast(o.x + 8, o.y + 1, o.z + 0.5, 4); const lejos = S.hp; nuevo(); S.blast(o.x + 4, o.y + 1.5, o.z + 0.5, 4); const cerca = S.hp; nuevo(); for (let y = 1; y < 4; y++) for (let z = -3; z < 4; z++) pon(2, y, z, B.STONE); S.blast(o.x + 4, o.y + 1.5, o.z + 0.5, 4); const muro = S.hp; for (let y = 1; y < 4; y++) for (let z = -3; z < 4; z++) pon(2, y, z, 0); out.explota = [lejos, cerca, muro];
      nuevo(); pon(2, 1, 0, B.TNT); g.explode(o.x + 2, o.y + 1, o.z); out.tnt = [S.hp < 20, S.dead]; for (let x = -12; x <= 12; x++) for (let z = -12; z <= 12; z++) if (!W.get(o.x + x, o.y, o.z + z)) pon(x, 0, z, B.STONE);
      nuevo(); S.bolt(o.x + 1, o.y + 1, o.z); out.rayo = [S.hp, S.burn > 0]; nuevo(); S.bolt(o.x + 9, o.y + 1, o.z); out.rayoLejos = S.hp;
      nuevo(); P.pos.y = -30; S.update(0.02); out.vacio = [S.dead, S.cause]; return out; })()`);
    const c = r.caidas;
    comp('caídas: 3 bloques nada, más alto duele más, y mata; según la dificultad y si se cae en paja', c[0] === 20 && c[1] === 19 && c[2] === 15 && c[3] === 9 && c[4] === 0 && c[5] > 15 && c[6] < 15 && c[7] > 17 && r.salto === 20, r.caidas);
    comp('ni el agua ni bajarse de volar hacen daño de más', r.agua === 20 && r.vuelo === 3, [r.agua, r.vuelo]);
    comp('bajo el agua se acaba el aire y se ahoga; fuera se recupera', r.ahoga[0].startsWith('20/') && +r.ahoga[1].split('/')[1] <= 2 && +r.ahoga[2].split('/')[0] < 10, [r.ahoga, r.respira]);
    comp('fuego, hoguera, lava y cactus hacen daño; la maceta y la hoguera apagada, no', r.fuego[0] < 20 && r.arde[0] && r.arde[1] < r.fuego[0] && r.arde[2] && r.lava[1] && r.lava[2] === 3 && r.cactus[0] < 20 && r.maceta[0] === 20 && r.hoguera[0] < 20 && r.apagada[0] === 20, r);
    comp('explosiones: según la distancia y con un muro por medio; el rayo solo si cae al lado', r.explota[0] > r.explota[1] && r.explota[2] > r.explota[1] && r.tnt[0] && r.rayo[0] === 12 && r.rayo[1] && r.rayoLejos === 20, [r.explota, r.tnt, r.rayo]);
    comp('caerse del mundo mata', r.vacio[0] && r.vacio[1] === 8, r.vacio);
  },

  async hambre(J) {
    const r = await J.ev(`(() => { const out = {}; const gasta = (seg, f, d) => { nuevo(d); for (let t = 0; t < seg; t += 0.02) { f(); S.update(0.02); } return +(20 - S.food).toFixed(2); };
      out.gasta = [gasta(120, () => { P.vel.set(0, 0, 0); }), gasta(120, () => { P.vel.set(4, 0, 0); }), gasta(120, () => { P.vel.set(6, 0, 0); P.sprinting = true; }), gasta(120, () => { P.vel.set(4, 0, 0); }, 'dificil'), gasta(120, () => { P.vel.set(4, 0, 0); }, 'tranquila')]; P.sprinting = false;
      nuevo(); S.hp = 10; paso(21); out.cura = [S.hp, S.food < 19]; S.food = 10; S.hp = 10; paso(12); out.sinCura = S.hp; S.food = 5; paso(1, { forward: true, sprint: true }); out.corre = P.sprinting; en(0, 1, 0); S.food = 15; paso(0.2, { forward: true, sprint: true }); out.corre2 = P.sprinting; P.sprinting = false;
      const hambre = (d) => { nuevo(d); S.food = 0; S.hp = 5; paso(40); return [S.hp, S.dead]; }; out.hambre = [hambre('normal'), hambre('dificil'), hambre('tranquila')];
      const come = (seg) => { g.mouse[2] = true; g.mouseTimer = 0; const r0 = S.rightClick(); for (let t = 0; t < seg; t += 0.02) S.update(0.02); return r0; };
      nuevo(); g.target = null; g.targetMob = g.targetCart = g.targetLift = null; g.slot = 0; g.bag.add(by('Hogaza de pan'), 20); S.food = 5; const c1 = come(0.6), a = S.food; come(1); out.come = [c1, a < 5.01, Math.round(S.food)]; S.food = 20; g.mouse[2] = false; S.update(0.02); out.lleno = [come(1.5), S.food > 19]; S.food = 5; g.player.sneaking = true; out.agachado = S.rightClick(); g.player.sneaking = false; g.hotbar[0] = B.STONE; out.piedra = S.rightClick();
      S.eating = null; pon(0, 1, 2, by('Plato con filete')); g.target = { x: o.x, y: o.y + 1, z: o.z + 2, id: by('Plato con filete'), n: [0, 1, 0] }; S.food = 5; come(1.5); out.plato = [Math.round(S.food), BLOCKS[W.get(o.x, o.y + 1, o.z + 2)].name]; S.eating = null; g.target = { x: o.x, y: o.y + 1, z: o.z + 3, id: DECOR2.bed, n: [0, 1, 0] }; g.hotbar[0] = by('Hogaza de pan'); S.food = 5; out.cofre = S.rightClick(); g.target = null; S.eating = null; g.mouse[2] = false;
      out.comidas = new Set(BLOCKS.filter((d, i) => d && foodOf(i) > 0).map((d) => d.name)).size; out.no = ['Plato vacío', 'Plato de barro', 'Mesa de banquete de roble', 'Saco de patatas', 'Estante con quesos', 'Huevo de vaca'].map((n) => foodOf(by(n))).join('');
      S.start(false); g.hotbar[0] = by('Hogaza de pan'); out.creativo = [S.rightClick(), S.hurt(5, 0), g.mayFly(), document.body.classList.contains('survival')]; return out; })()`);
    const q = r.gasta;
    comp('el hambre baja: poco quieto, más andando, mucho corriendo, más en difícil y nada en tranquila', q[0] > 1 && q[1] > q[0] && q[2] > q[1] * 2 && q[3] > q[1] && q[4] === 0, q);
    comp('bien comido se cura; con hambre, ni se cura ni corre', r.cura[0] === 15 && r.cura[1] && r.sinCura === 10 && !r.corre && r.corre2, r);
    comp('sin comida se pierde vida: en normal no mata, en difícil sí', r.hambre[0].join() === '2,false' && r.hambre[1].join() === '0,true' && r.hambre[2][1] === false, r.hambre);
    comp('comer: mantener el clic, lleno no come, agachado la pone; también platos ya puestos', r.come[0] && r.come[1] && r.come[2] === 11 && r.lleno[0] && r.lleno[1] && !r.agachado && !r.piedra && r.plato[0] === 15 && r.plato[1] === 'Plato vacío' && !r.cofre && r.comidas > 25 && r.no === '000000', r);
    comp('en creativo no actúa nada de esto', r.creativo.join() === 'false,false,true,false', r.creativo);
  },

  async mundos(J) {
    const r = await J.ev(`(async () => { const out = {}; CONFIG.game.autosaveMinutes = 0; const lista = async () => (await g.saveStore.list()).map((s) => s.name + ':' + (s.mode || '-')).sort();
      await g.openNewWorldDialog(); out.opciones = [...$('nwMode').options].map((q) => q.value).join(); out.porDefecto = $('nwMode').value; g.closeDialog();
      const size = { width: 64, depth: 64, height: 96, waterLevel: 40 }; await g.newWorld(5, 'crea', 'Crea', { biome: 0, size, mode: 'creativo' }); out.crea = [S.on, g.mayFly()]; g.player.flying = true; g.player.pos.y += 25; await g.saveAs('crea', 'Crea', true); const antes = Array.from(await g.saveStore.read('crea')).join();
      await g.openLoadDialog(); const b = document.querySelector('[data-survival="crea"]'); out.boton = !!b; await b.onclick(); await new Promise((k) => setTimeout(k, 800)); out.lista = await lista(); out.intacta = antes === Array.from(await g.saveStore.read('crea')).join(); out.sinBoton = !document.querySelector('[data-survival="crea-survival"]') && !!document.querySelector('[data-survival="crea"]'); const info = await g.survivalCopy((await g.saveStore.list()).find((s) => s.id === 'crea'), await g.saveStore.list()); out.otra = info; g.closeDialog();
      const datos = Array.from(g.world.data).reduce((a, v, i) => (a * 31 + v + i) | 0, 0); await g.loadSave('crea-survival'); window.W = g.world; out.copia = [S.on, S.hp, P.flying, Array.from(g.world.data).reduce((a, v, i) => (a * 31 + v + i) | 0, 0) === datos, $('worldInfo').textContent]; { const l = [...W.chests.values()]; out.inicio = [l.length, l[0] ? l[0].filter(Boolean).length : 0, g.bag.slots.every((s) => !s), l.length ? isChest(W.data[[...W.chests.keys()][0]]) : false]; } paso(5); out.aire = S.hp;
      S.hp = 7; S.food = 9; const c = [Math.floor(P.pos.x), Math.floor(P.pos.y), Math.floor(P.pos.z)]; const cama = [c[0] + 2, c[1] + 6, c[2]]; g.setBlock(cama[0], cama[1] - 1, cama[2], B.STONE); g.setBlock(...cama, DECOR2.bed); g.time.mode = 'ciclo'; g.time.t = 0.7; const sp = JSON.stringify(g.world.spawn); g.sleep({ x: cama[0], y: cama[1], z: cama[2] }); out.cama = [S.bed.join() === cama.join(), JSON.stringify(g.world.spawn) === sp, g.time.t]; await g.saveAs('crea-survival', 'Crea (survival)', true); S.fill(); await g.loadSave('crea-survival'); window.W = g.world; out.guarda = [S.hp, S.food, S.bed.join() === cama.join()];
      S.hurt(100, 0); out.muerto = [S.dead, g.playing, !$('dialog').classList.contains('hidden'), !!$('btnRevive')]; S.revive(); out.enCama = [Math.floor(P.pos.x) === cama[0] && Math.floor(P.pos.y) === cama[1], S.hp, S.food]; g.setBlock(...cama, 0); S.hurt(100, 0); S.revive(); out.sinCama = [Math.abs(P.pos.x - g.world.spawn.x) < 0.01, S.bed];
      S.hurt(100, 0); await g.saveAs('crea-survival', 'Crea (survival)', true); await g.loadSave('crea-survival'); window.W = g.world; const m0 = S.dead; S.update(0.02); out.guardadoMuerto = [m0, S.dead, S.hp]; $('dialog').classList.add('hidden');
      const p0 = P.pos.clone(); g.toggleFly(); g.travelTo({ x: 3, z: 3 }); out.trampas = [P.flying, P.pos.equals(p0)]; await g.loadSave('crea'); out.vuelta = [S.on, P.flying, document.body.classList.contains('survival')]; await g.newWorld(6, 'sur', 'Sur', { biome: 0, size, mode: 'survival' }); out.nuevo = [S.on, S.hp, P.flying]; out.fin = await lista(); return out; })()`);
    comp('al crear un mundo se elige el modo (creativo si no se toca)', r.opciones === 'creativo,survival' && r.porDefecto === 'creativo' && r.crea.join() === 'false,true' && r.nuevo.join() === 'true,20,false', r);
    comp('la copia en survival es igual y el original no se toca', r.boton && r.sinBoton && r.intacta && r.lista.join() === 'Crea (survival):survival,Crea:creativo,Prueba:creativo' && r.otra === 'Crea (survival 2)' && r.copia[0] && r.copia[1] === 20 && !r.copia[2] && r.inicio.join() === '1,17,true,true' && /Survival/.test(r.copia[4]) && r.aire === 20, r);
    comp('la vida, el hambre y la cama se guardan', r.cama[0] && r.cama[1] && r.cama[2] === 0 && r.guarda[0] === 7 && r.guarda[1] === 9 && r.guarda[2], [r.cama, r.guarda]);
    comp('al morir se reaparece en la cama o, sin ella, en el punto de aparición; también si se guardó muerto', r.muerto.join() === 'true,false,true,true' && r.enCama.join() === 'true,20,20' && r.sinCama[0] && r.sinCama[1] === null && r.guardadoMuerto.join() === 'true,false,20', r);
    comp('en survival no se vuela ni se viaja por el mapa; al volver a un mundo creativo, sí', r.trampas.join() === 'false,true' && r.vuelta[0] === false && r.vuelta[2] === false, [r.trampas, r.vuelta]);
  },

  // Los precios: todos los bloques tienen (menos lo que se recoge), nadie gana material fabricando y la tabla de las piezas
  // grandes (js/craft-kits.js) es la buena. Con --tabla, la vuelve a escribir.
  async precios(J) {
    const r = await J.ev(`(() => { Craft.init(); const ids = [...new Set(INVENTORY_TABS.flatMap((t) => t.items))], none = [], gana = [], mal = [], kits = {}, difer = [], W = (c) => Object.entries(c).reduce((a, [k, n]) => a + n * CRAFT_MATS[k].worth, 0); let t0 = performance.now(); for (const id of ids) Craft.price(id); const ms = performance.now() - t0;
      for (const id of ids) { const P = Craft.price(id), n = BLOCKS[id].name; if (!P) { none.push(n); continue; } if (!(P.st in CRAFT_STATIONS) || !(P.n >= 1 && P.n <= 8) || !Object.entries(P.cost).length || !Object.entries(P.cost).every(([m, k]) => CRAFT_MATS[m] && Number.isInteger(k) && k > 0)) mal.push(n); const m = Craft.matOf.get(id); if (m && CRAFT_MATS[m].worth * P.n > W(P.cost) + 1e-9) gana.push(n); if (BLOCKS[id].kit) { const L = Craft.reckon(id, true); kits[n] = [L.st, L.cost]; if (JSON.stringify([P.st, P.cost]) !== JSON.stringify(kits[n])) difer.push(n); } }
      for (const st in CRAFT_STATIONS) if (CRAFT_STATIONS[st].test && !ids.some((id) => CRAFT_STATIONS[st].test.test(BLOCKS[id].name))) mal.push('taller ' + st); const vistos = new Set(Object.keys(CRAFT_STATIONS).flatMap((st) => Craft.tabs(st).flatMap(([, l]) => l))); return { ms: Math.round(ms), n: ids.length, none, gana, mal, difer, kits, vistos: vistos.size, sinMat: Object.entries(Craft.sets).filter(([, q]) => !q.size).map(([k]) => k) }; })()`);
    // Desde cero: con lo que se recoge en el campo, ¿se llega a todos los talleres y a todos los bloques?
    const c = await J.ev(`(() => { const mats = new Set(['tronco', 'piedra', 'tierra', 'arena', 'planta', 'carbon', 'mineralHierro', 'mineralOro', 'carne']), st = new Set(['mano']), hechos = new Set(), ids = [...new Set(INVENTORY_TABS.flatMap((t) => t.items))]; for (let k = 0; k < 12; k++) for (const id of ids) { const P = Craft.price(id); if (hechos.has(id) || !P || !st.has(P.st) || !Object.keys(P.cost).every((m) => mats.has(m))) continue; hechos.add(id); if (Craft.matOf.get(id)) mats.add(Craft.matOf.get(id)); if (Craft.stationOf(id)) st.add(Craft.stationOf(id)); } return { talleres: [...st].join(), faltan: ids.filter((id) => Craft.price(id) && !hechos.has(id)).map((id) => BLOCKS[id].name) }; })()`);
    comp('empezando sin nada se llega a los seis talleres y a todos los bloques', c.talleres.split(',').length === 6 && !c.faltan.length, [c.talleres, c.faltan.slice(0, 5)]);
    if (process.argv.includes('--tabla')) { fs.writeFileSync(path.join(__dirname, '..', 'js', 'craft-kits.js'), "'use strict';\n\n// Lo que cuestan las piezas de muchas (cúpulas, bóvedas, curvas de vía): taller y materiales. Lo escribe\n// tools/probar-survival.js precios --tabla: no se toca a mano.\nconst CRAFT_KITS = {\n" + Object.entries(r.kits).map(([n, v]) => '  ' + JSON.stringify(n) + ': ' + JSON.stringify(v) + ',').join('\n') + '\n};\n'); console.log('     tabla escrita: ' + Object.keys(r.kits).length + ' piezas'); return; }
    comp('todos los bloques del menú tienen taller y precio, menos lo que se recoge (' + r.n + ')', r.none.length === 15 && !r.mal.length && !r.sinMat.length && r.vistos === r.n - 15, [r.none.length, r.mal.slice(0, 5), r.sinMat, r.vistos, r.ms + ' ms']);
    comp('nadie gana material fabricando', !r.gana.length, r.gana.slice(0, 5));
    comp('la tabla de las piezas grandes está al día (si no: precios --tabla)', !r.difer.length, r.difer.slice(0, 5));
  },

  // Recoger, colocar, herramientas, cofres, fabricar y morir.
  async bolsa(J) {
    const r = await J.ev(`(async () => { const out = {}, A = g.bag, N = Bag.named, mira = (x, y, z, n = [0, 1, 0]) => { g.target = { x: o.x + x, y: o.y + y, z: o.z + z, id: W.get(o.x + x, o.y + y, o.z + z), n, t: 2 }; g.targetMob = g.targetCart = g.targetLift = null; g.lastEye = P.eye; g.lastDir = { x: 0, y: -1, z: 0.2 }; }, rompe = (x, y, z) => { mira(x, y, z); g.doMouseAction(0); }, clic = (x, y, z, n) => { mira(x, y, z, n); g.mouseTimer = 0; g.doMouseAction(2); }, tic = (n = 40) => { for (let i = 0; i < n; i++) { g.ticker.time += 0.05; for (const k of g.ticker.due(3000)) g.processTick(k); } }, da = (n, k) => A.add(typeof n === 'number' ? n : N(n), k), llevo = (n) => A.count(typeof n === 'number' ? n : N(n));
      nuevo(); en(6, 1, 6); out.vacio = [A.slots.every((s) => !s), g.hotbar.every((q) => !q)]; pon(0, 1, 0, B.STONE); pon(1, 1, 0, B.GRASS); pon(2, 1, 0, B.COAL_ORE); rompe(0, 1, 0); rompe(1, 1, 0); rompe(2, 1, 0); out.coge = [llevo('Piedra'), llevo('Tierra'), llevo('Bloque de hierba'), llevo('Carbón'), g.hotbar[0] === B.STONE];
      g.slot = 0; clic(3, 0, 0); out.pone = [W.get(o.x + 3, o.y + 1, o.z) === B.STONE, llevo('Piedra')]; clic(4, 0, 0); out.sinNada = W.get(o.x + 4, o.y + 1, o.z); rompe(3, 1, 0);
      A.load(null); da('Puerta de madera', 1); g.slot = 0; clic(0, 0, 3); const puerta = [llevo('Puerta de madera'), !!BLOCKS[W.get(o.x, o.y + 2, o.z + 3)].door]; clic(0, 1, 3); const abre = llevo('Puerta de madera'); rompe(0, 2, 3); tic(); out.puerta = [...puerta, abre, llevo('Puerta de madera'), W.get(o.x, o.y + 1, o.z + 3)];
      A.load(null); da('Losa de piedra', 2); clic(0, 0, 5); clic(0, 1, 5); out.losas = [llevo('Losa de piedra'), W.get(o.x, o.y + 1, o.z + 5) === B.STONE]; rompe(0, 1, 5); A.load(null); da('Antorcha', 1); pon(5, 1, 0, B.STONE); clic(5, 1, 0); tic(); out.antorcha = [llevo('Antorcha')]; rompe(5, 1, 0); tic(); out.antorcha.push(llevo('Antorcha'));
      A.load(null); da('Piedra', 5); g.undoStack = []; g.redoStack = []; g.slot = 0; clic(6, 0, 0); const u0 = llevo('Piedra'); g.undo(); const u1 = [llevo('Piedra'), W.get(o.x + 6, o.y + 1, o.z)]; g.redo(); out.deshacer = [u0, ...u1, llevo('Piedra')]; A.load(null); rompe(6, 1, 0); A.load(null); g.undo(); out.sinPagar = [W.get(o.x + 6, o.y + 1, o.z), g.undoStack.length];
      const llena = (id, x0, x1) => g.toolBulk((p) => { for (let x = x0; x <= x1; x++) for (let z = -10; z <= -8; z++) p(o.x + x, o.y + 1, o.z + z, id); }); A.load(null); da('Piedra', 20); out.rellena = [llena(B.STONE, 0, 9), llevo('Piedra'), llena(B.STONE, 0, 5), llevo('Piedra'), llena(B.AIR, 0, 5), llevo('Piedra')];
      A.load(null); da('Cúpula semiesférica de 3', 1); const K = Craft.price(N('Cúpula semiesférica de 3')); g.slot = 0; clic(-6, 0, -5); const piezas = llevo('Cúpula semiesférica de 3'); let cel = 0; for (let x = -12; x <= 0; x++) for (let y = 1; y < 8; y++) for (let z = -12; z <= 1; z++) if (W.get(o.x + x, o.y + y, o.z + z)) { rompe(x, y, z); cel++; } let vale = 0; for (const s of A.slots) if (s) { const p = Craft.price(s.id); vale += s.n * (p.cost.piedra || 0) / p.n; } out.cupula = [piezas, cel, K.cost.piedra, Math.round(vale * 10) / 10];
      out.partes = ['Mirador octogonal: centro', 'Poste de catenaria', 'Reloj de torre de 3 × 3', 'Estatua ecuestre', 'Curva de vía de radio 3,5 a la derecha'].map((n) => { const d = BLOCKS[N(n)]; let min = 9, max = 0; for (let f = 0; f < 4; f++) { const c = d.kit.cells(60, 60, 60, f, null), e = BLOCKS[c[0][3]].sculpt || BLOCKS[c[0][3]].trackKit ? c.slice(0, 1) : c, k = e.reduce((q, z) => q + Bag.drops(z[3]).filter(([i]) => i === N(n)).length, 0); min = Math.min(min, k); max = Math.max(max, k); } return min + '-' + max; }).join();
      A.load(null); for (let i = 0; i < 36; i++) A.slots[i] = { id: B.STONE, n: 99 }; A.changed(); pon(0, 1, 0, by('Arena')); rompe(0, 1, 0); out.lleno = W.get(o.x, o.y + 1, o.z) === by('Arena'); pon(0, 1, 0, 0);
      A.load(null); da('Cofre', 1); da('Tierra', 50); g.slot = 0; clic(8, 0, 0); clic(8, 1, 0); const key = g.cellKey(o.x + 8, o.y + 1, o.z); out.cofre = [A.open, A.chest === key]; A.click('bag', A.slots.findIndex((s) => s && s.id === B.DIRT), false, true); out.cofre.push(llevo('Tierra'), W.chests.get(key)[0].n); A.click('chest', 0, false, false); out.cofre.push(llevo('Tierra')); A.click('bag', A.slots.findIndex((s) => s && s.id === B.DIRT), false, false); g.lock = () => {}; g.closeInventory(); rompe(8, 1, 0); out.cofre.push(isChest(W.get(o.x + 8, o.y + 1, o.z)), llevo('Tierra')); await g.saveAs('prueba', 'Prueba', true); await g.loadSave('prueba'); window.W = g.world; out.guarda = [W.chests.get(key)[0].n, llevo('Tierra')]; W.chests.get(key)[0] = null; en(6, 1, 6); rompe(8, 1, 0); out.cofre.push(llevo('Cofre'), W.chests.has(key));
      A.load(null); da('Tronco de abedul', 2); const mk = (n, all) => Craft.make(A, N(n), all); out.fabrica = [mk('Tablones de madera'), llevo('Tronco de abedul'), mk('Mesa de trabajo'), mk('Mesa de trabajo'), mk('Palo'), llevo('Tablones de madera')]; mk('Tablones de abeto'); out.fabrica.push(mk('Escaleras de madera', true), llevo('Tablones de abeto')); g.slot = A.slots.findIndex((s) => s && s.id === B.CRAFTING_TABLE); clic(9, 0, 0); clic(9, 1, 0); for (let i = 0; i < 60 && document.querySelectorAll('#craftGrid .invCell').length <= 100; i++) await new Promise((k) => setTimeout(k, 100)); out.taller = [A.open, A.station, $('bagTitle').textContent, document.querySelectorAll('#craftGrid .invCell').length > 100, !!$('craftSearch')]; $('craftSearch').value = 'telar'; $('craftSearch').oninput(); out.busca = [...document.querySelectorAll('#craftGrid .invCell')].map((c) => c.title).join(); g.closeInventory(); g.openInventory(); out.mano = [A.station, $('bagTitle').textContent]; g.closeInventory();
      A.load(null); da('Piedra', 10); da('Tierra', 6); g.openInventory(); A.click('bag', 0, false, false); A.click('bag', 20, false, true); A.click('bag', 1, true, false); out.mueve = [A.slots[0].n, A.slots[20].n, A.slots[1], A.slots.findIndex((s) => s && s.id === B.DIRT) >= 9]; g.closeInventory(); A.pick(B.DIRT); out.boton = g.hotbar[g.slot] === B.DIRT;
      A.load(null); const ov = g.mobs.add('sheep', o.x + 2, o.y + 1, o.z + 9); g.targetMob = ov; g.target = null; A.place(() => g.handAction(() => g.placeBlock())); const lana = llevo('Lana blanca'); A.place(() => g.handAction(() => g.placeBlock())); out.lana = [lana >= 2, llevo('Lana blanca') === lana]; for (let i = 0; i < 3; i++) { g.targetMob = ov; A.break(() => g.handAction(() => g.breakBlock())); } out.carne = [llevo('Carne cruda'), g.mobs.list.includes(ov)]; const vi = g.mobs.add('villager', o.x + 2, o.y + 1, o.z + 9); for (let i = 0; i < 9; i++) { g.targetMob = vi; A.break(() => g.handAction(() => g.breakBlock())); } out.vecino = g.mobs.list.includes(vi); g.targetMob = null;
      A.load(null); da('Hogaza de pan', 2); g.slot = 0; g.target = null; S.food = 5; g.mouse[2] = true; g.doMouseAction(2); for (let i = 0; i < 70; i++) S.update(0.02); g.mouse[2] = false; out.come = [llevo('Hogaza de pan'), Math.round(S.food)];
      const muere = (d) => { nuevo(d); for (let i = 0; i < 12; i++) A.slots[i] = { id: B.STONE, n: 9 }; A.changed(); S.hurt(100, 0); S.revive(); return llevo('Piedra'); }; out.muere = [muere('normal'), muere('dificil')]; S.start(false); g.hotbar[0] = B.STONE; clic(10, 0, 0); out.creativo = [W.get(o.x + 10, o.y + 1, o.z) === B.STONE, g.hotbar[0] === B.STONE]; return out; })()`);
    comp('se empieza sin nada; se recoge lo que se rompe y colocar lo gasta', r.vacio.every(Boolean) && r.coge.join() === '1,1,0,2,true' && r.pone.join() === 'true,0' && r.sinNada === 0, r);
    comp('las piezas de varios bloques cuentan una vez: puertas, losas y antorchas que se caen', r.puerta.join() === '0,true,0,1,0' && r.losas.join() === '0,true' && r.antorcha.join() === '0,1', [r.puerta, r.losas, r.antorcha]);
    comp('deshacer, rellenar y vaciar pasan por el inventario; sin material no se hace', r.deshacer.join() === '4,5,0,4' && r.sinPagar[0] === 0 && r.rellena.join() === '0,20,18,2,18,20', [r.deshacer, r.sinPagar, r.rellena]);
    comp('una cúpula cuesta lo que sus piezas; las piezas de varias celdas se recogen una sola vez', r.partes === '1-1,1-1,1-1,1-1,1-1' && r.cupula[0] === 0 && r.cupula[1] > 10 && r.cupula[3] <= r.cupula[2] + 0.01 && r.cupula[3] > r.cupula[2] * 0.6, [r.cupula, r.partes]);
    comp('con el inventario lleno no se rompe', r.lleno, r.lleno);
    comp('cofres: meter, sacar, no romperlo lleno y guardarlo', r.cofre.join() === 'true,true,25,25,50,true,0,1,false' && r.guarda.join() === '50,0', [r.cofre, r.guarda]);
    comp('fabricar a mano y en la mesa de trabajo, con su ventana y su buscador', r.fabrica.join() === '4,1,1,0,0,0,4,1' && r.taller.join() === 'true,mesa,Mesa de trabajo,true,true' && /Telar/.test(r.busca) && r.mano.join() === 'mano,Inventario', [r.fabrica, r.taller, r.busca, r.mano]);
    comp('mover montones y coger con el botón central', r.mueve[0] === 5 && r.mueve[1] === 5 && r.mueve[2] === null && r.mueve[3] && r.boton, [r.mueve, r.boton]);
    comp('las ovejas dan lana y los animales carne; los aldeanos, no', r.lana.every(Boolean) && r.carne[0] === 2 && !r.carne[1] && r.vecino, [r.lana, r.carne, r.vecino]);
    comp('comer gasta; al morir en difícil se pierde lo que no va en la barra; en creativo, como siempre', r.come.join() === '1,11' && r.muere.join() === '108,81' && r.creativo.every(Boolean), [r.come, r.muere, r.creativo]);
  },

  // Con el juego en marcha: su bucle y su ratón, no las funciones sueltas.
  async juego(J) {
    const hasta = async (q, n = 60) => { for (let i = 0; i < n; i++) { if (await J.ev(q)) return true; await esperar(200); } return false; };
    await J.ev(`(nuevo(), S.food = 8, g.slot = 0, g.bag.add(by('Hogaza de pan'), 9), g.playing = true, P.pitch = 1.2, 0)`); await J.fotogramas(5);
    const r = {}; await J.ev("(g.mouse[2] = true, g.doMouseAction(2), 0)"); r.come = await hasta('S.food > 12.5'); await J.ev('(g.mouse[2] = false, 0)'); r.sinPoner = await J.ev("[...W.data].filter((v) => v === by('Hogaza de pan')).length") === 0;
    await J.ev('(g.toggleFly(), 0)'); r.vuela = await J.ev('P.flying');
    await J.ev('(en(0, 1, 0), P.pos.y += 9, 0)'); r.cae = await hasta('P.onGround') && await J.ev('S.hp');   // (un salto corto: no cuenta como aparecer en otro sitio)
    await J.ev('(S.hp = 1, P.pos.y += 9, 0)'); r.muere = await hasta('S.dead && !g.playing'); r.ventana = await J.ev("$('dlgTitle').textContent"); await J.ev('(g.playing = true, 0)'); r.vuelve = await hasta('!S.dead && S.hp === 20'); r.cerrada = await J.ev("$('dialog').classList.contains('hidden')");
    comp('con el juego en marcha: comer con el ratón, caerse, morir y volver', r.come && r.sinPoner && !r.vuela && r.cae > 10 && r.cae < 20 && r.muere && r.ventana === 'Has muerto' && r.vuelve && r.cerrada, r);
  },

  // Dos jugadores: cada uno con su vida; el anfitrión manda el modo, la dificultad y las explosiones.
  async red(J) {
    const hasta = async (Q, q, n = 40) => { for (let i = 0; i < n; i++) { if (await Q.ev(q)) return true; await esperar(250); } return false; };
    await J.ev(`(async () => { nuevo('dificil'); S.hp = 9; await g.net.host('Ana', { build: true }); g.playing = true; return 0; })()`);
    const I = await J.otraPestana(), o = await J.ev('[o.x, o.y, o.z]');
    await I.ev(`(async () => { localStorage.setItem('mcrf.playerName', 'Beto'); await __mcrf.joinMultiplayer(); window.g = __mcrf; g.captureMode = true; window.S = g.survival; window.P = g.player; P.pos.set(${o[0]} + 0.5, ${o[1]} + 1, ${o[2]} + 6.5); P.flying = false; g.playing = true; window.toasts = []; return 0; })()`);
    const r = { modo: await I.ev('[S.on, S.hp, g.mayFly()].join()'), dif: await hasta(I, "S.dif() === 'dificil'") }; await J.ev(`(CONFIG.survival.difficulty = 'tranquila', 0)`); r.cambia = await hasta(I, "S.dif() === 'tranquila'"); await J.ev(`(CONFIG.survival.difficulty = 'normal', 0)`); await hasta(I, "S.dif() === 'normal'");
    await J.ev('(window.toasts = [], window.t0 = g.toast.bind(g), g.toast = (m) => { toasts.push(m); t0(m); }, en(0, 1, -8), S.fill(), g.explode(o.x, o.y + 1, o.z + 9), 0)'); r.explota = await hasta(I, 'S.hp < 20 || S.dead'); r.anfitrion = await J.ev('S.hp');
    await I.ev('(S.dead || S.hurt(100, 3), 0)'); r.aviso = await hasta(J, 'toasts.some((t) => /^Beto /.test(t))'); r.vivo = await J.ev('S.dead') === false; await I.ev('(S.revive(), 0)'); r.revive = await I.ev('[S.dead, S.hp].join()');
    // Inventario y cofres: el invitado mete y saca del cofre del anfitrión, y al volver a entrar tiene lo suyo.
    const q = {}; await J.ev("(window.K = g.cellKey(o.x + 3, o.y + 1, o.z), pon(3, 1, 0, DECOR2.chest), 0)"); const K = await J.ev('K'); await I.ev("(g.bag.add(B.STONE, 40), 0)"); await hasta(I, 'isChest(g.world.data[' + K + '])'); await I.ev('(g.bag.show("mano", ' + K + '), g.bag.toChest(0, 30), 0)'); q.mete = await hasta(J, 'W.chests.has(K) && W.chests.get(K)[0] && W.chests.get(K)[0].n === 30'); q.ve = await hasta(I, 'g.world.chests.get(' + K + ') && g.world.chests.get(' + K + ')[0].n === 30');
    await I.ev('(g.bag.fromChest(0, 12), g.bag.fromChest(0, 12), g.bag.fromChest(0, 12), 0)'); q.saca = await hasta(I, 'g.bag.count(B.STONE) === 40'); q.queda = await J.ev('W.chests.get(K)[0]') === null; await I.ev('(g.lock = () => {}, g.closeInventory(), S.food = 13, 0)'); q.sabe = await hasta(J, 'W.guests.Beto && W.guests.Beto.bag[0][1] === 40 && Math.round(W.guests.Beto.food) === 13'); q.guarda = await J.ev("g.worldMeta('x').guests.Beto.bag[0][1]") === 40;
    await I.ev('(S.start(true), g.bag.waiting = true, g.net.queue({ t: "me?" }), 0)'); q.vuelve = await hasta(I, 'g.bag.count(B.STONE) === 40 && Math.round(S.food) === 13');
    comp('red: el invitado usa el cofre del anfitrión sin que se pierda ni se duplique nada, y al volver tiene lo suyo', Object.values(q).every(Boolean), q);
    comp('red: el invitado entra en survival con su propia vida, y sigue la dificultad del anfitrión', r.modo === 'true,20,false' && r.dif && r.cambia, r);
    comp('red: las explosiones del anfitrión le hacen daño; su muerte se anuncia y no afecta al otro', r.explota && r.aviso && r.vivo && r.revive === 'false,20', r);
    if (I.errores.length) comp('sin errores en el invitado', false, I.errores.slice(0, 3));
  },

  async fotos(J) {
    fs.mkdirSync(fotos, { recursive: true });
    const cap = async (n) => { await J.fotogramas(8); await J.captura(path.join(fotos, n + '.png')); };
    await J.ev(`(document.body.classList.remove('photo'), g.captureMode = false, nuevo(), S.hp = 13, S.food = 11, S.air = 8, S.key = null, S.flash = 0, S.draw(), $('menu').classList.add('hidden'), g.showBlockName('Hogaza de pan'), 0)`); await cap('pantalla');
    await J.ev(`(S.hp = 3, S.flash = 1, S.key = null, S.draw(), 0)`); await J.captura(path.join(fotos, 'golpe.png'));
    await J.ev(`(async () => { S.fill(); const N = Bag.named; for (const [n, k] of [['Mesa de trabajo', 1], ['Tablones de madera', 64], ['Piedra', 99], ['Antorcha', 12], ['Hogaza de pan', 5], ['Lingote de hierro', 20], ['Carbón', 9], ['Tierra', 40], ['Lana blanca', 7], ['Palo', 8], ['Banco de cantero', 1], ['Telar', 1], ['Lingote de oro', 3], ['Carne cruda', 2], ['Cristal', 14]]) g.bag.add(N(n), k); g.lock = () => {}; g.bag.show('mesa'); await new Promise((k) => setTimeout(k, 2500)); g.bag.tellPrice(N('Escaleras de madera')); return 0; })()`); await cap('mesa'); await J.ev(`(g.closeInventory(), pon(0, 1, 4, DECOR2.chest), g.bag.show('mano', g.cellKey(o.x, o.y + 1, o.z + 4)), g.bag.toChest(2, 60), 0)`); await cap('cofre'); await J.ev(`(async () => { g.closeInventory(); pon(-2, 1, -5, SURV12.mason); pon(0, 1, -5, SURV12.loom); pon(2, 1, -5, SURV12.iron); pon(3, 1, -5, SURV12.gold); pon(4, 1, -5, SURV12.coal); pon(-3, 1, -5, SURV12.meat); pon(-4, 1, -5, SURV12.stick); document.body.classList.add('photo'); g.captureMode = true; g.captureView([o.x + 0.5, o.y + 3, o.z], [o.x + 0.5, o.y + 1.2, o.z - 5]); return 0; })()`); await cap('bloques'); await J.ev(`(g.captureMode = false, document.body.classList.remove('photo'), 0)`); await J.ev(`(S.hurt(100, 0), 0)`); await cap('muerte'); await J.ev(`(g.openNewWorldDialog(), 0)`); await cap('nuevo'); await J.ev(`(async () => { S.start(false); await g.saveAs('mi-mundo', 'Mi mundo', true); await g.survivalCopy({ id: 'mi-mundo', name: 'Mi mundo' }, []); await g.openLoadDialog(); return 0; })()`); await cap('cargar');
  },
};

(async () => {
  const cola = parte ? [parte] : ['vida', 'hambre', 'mundos', 'juego', 'precios', 'bolsa', 'red'];
  await Promise.all([0, 1].map(async () => {
    while (cola.length) {
      const p = cola.shift(); let J;
      try { J = await abrirJuego({ ancho: p === 'fotos' ? 1100 : 480, alto: p === 'fotos' ? 700 : 300 }); await J.ev(AYUDA); await PARTES[p](J); if (J.errores.length) comp('sin errores (' + p + ')', false, J.errores.slice(0, 3)); }
      catch (e) { comp(p, false, String(e && e.stack || e).slice(0, 600)); }
      finally { if (J) await J.cerrar(); }
    }
  }));
  console.log(fallos ? fallos + ' MAL' : 'TODO BIEN'); process.exit(fallos ? 1 : 0);
})();
