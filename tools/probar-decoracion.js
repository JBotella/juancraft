'use strict';
// Prueba de los modos de decoración (js/decor.js): Navidad, Halloween, Del Revés, Bajo el mar y Cyberpunk en el juego de verdad: adornos, que no toca el mundo, guardar y red.
// Uso: node tools/probar-decoracion.js [adornos|mods|modos|nochevieja|carnaval|cielo|astros|trineo|submarino|coche|red|redSubmarino|redCoche|fotos|fotosTrineo|fotosNavidad|fotosHalloween|fotosEnves|fotosTormenta|fotosNochevieja|fotosAurora|fotosCarnaval|fotosAstros|fotosMar|fotosCyber|fotosCiudad|fotosSubmarino] [--fotos=carpeta]   (sin nada: todas menos las fotos, a la vez)
const path = require('path'), fs = require('fs');
const { abrirJuego, esperar } = require('./navegador.js');
let fallos = 0;
const comp = (q, ok, d) => { if (!ok) fallos++; console.log((ok ? 'OK  ' : 'MAL ') + q + (d !== undefined ? ': ' + JSON.stringify(d) : '')); };
const fotos = (process.argv.find((a) => a.startsWith('--fotos=')) || '').slice(8), parte = process.argv.slice(2).find((a) => !a.startsWith('--'));

// Una casa (x -4..4, z -4..4) con tejado a dos aguas y puerta al sur, un abeto, un roble, césped alrededor y una vía.
const AYUDA = `window.g = __mcrf; window.K = g.decor; window.by = (n) => BLOCKS.findIndex((d) => d && d.name === n);
  window.llena = () => { K.scanT = 0; for (let i = 0; i < 3000; i++) { K.update(0.02); if (i > 30 && !K.busy) break; } };
  window.cuadro = (x, z) => K.tiles.get(Math.floor((o.ox + x) / 16) + ',' + Math.floor((o.oz + z) / 16));
  window.dentro = (R = 3.4) => { let q = 0; for (const t of K.tiles.values()) if (t.mesh) { const p = t.mesh.geometry.attributes.position; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i) - o.ox - 0.5) < R && Math.abs(p.getZ(i) - o.oz - 0.5) < R && p.getY(i) > o.oy + 1 && p.getY(i) < o.oy + 5) q++; } return q; };
  window.bombillas = () => [...K.tiles.values()].reduce((n, t) => n + t.bulbs, 0);
  window.escena = async (hora = 'dia') => { const c = {}; for (let x = -31; x < 32; x++) for (let z = -31; z < 32; z++) c[x + ',0,' + z] = B.GRASS;
    for (let y = 1; y <= 4; y++) for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) if (Math.abs(x) === 4 || Math.abs(z) === 4) c[x + ',' + y + ',' + z] = y === 2 && Math.abs(x) === 2 && Math.abs(z) === 4 ? B.GLASS : B.BRICK;
    for (let i = 0; i <= 5; i++) for (let z = -5; z <= 5; z++) for (const s of [-1, 1]) { const x = s * (5 - i); c[x + ',' + (5 + i) + ',' + z] = B.PLANKS; if (Math.abs(z) === 4) for (let y = 5; y < 5 + i; y++) c[x + ',' + y + ',' + z] = B.BRICK; }
    c['0,1,4'] = B.DOOR; c['0,2,4'] = B.DOOR + 8;
    const set = (x, y, z, id) => { c[x + ',' + y + ',' + z] = id; }, get = (x, y, z) => c[x + ',' + y + ',' + z] || 0; let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    Trees.spruce(set, get, 11, 0, 7, rnd, B.SPRUCE_LOG, by('Hojas de abeto')); Trees.classic(set, get, -11, 0, 8, rnd, B.LOG, B.LEAVES, 5, 2);
    for (let x = -30; x <= 30; x++) c[x + ',1,14'] = RAIL12.rail + 1;
    K.reset(); window.o = await g.captureScene({ cells: c, time: hora }); g.weather.precipitationAt = () => 0; g.player.pos.set(o.ox + 5, o.oy + 6, o.oz + 24); g.player.flying = true; return o; };
  0`;

// Capturas de un modo, de día y de noche.
async function fotosModo(J, k) {
  if (!fotos) return;
  fs.mkdirSync(fotos, { recursive: true });
  await J.ev('(g.openModsDialog(), document.body.classList.remove("photo"), 0)'); await J.fotogramas(5); await J.captura(path.join(fotos, k + '-ventana.png')); await J.ev('(g.closeDialog(), 0)');
  for (const h of ['dia', 'noche']) {
    await J.ev(`(async () => { await escena('${h}'); g.time.decor = '${k}'; g.playing = true; g.mobs.add('villager', o.ox + 3.5, o.oy + 1, o.oz + 9, Math.PI); g.carts.placeOn({ x: o.ox - 4, y: o.oy + 1, z: o.oz + 14 }, 'tranvia', { x: 1, z: 0 }); g.carts.placeOn({ x: o.ox + 14, y: o.oy + 1, z: o.oz + 14 }, 'vapor', { x: 1, z: 0 }); llena(); return 0; })()`);
    const foto = async (n, p, m) => { await J.ev(`(g.captureView([o.ox + ${p[0]}, o.oy + ${p[1]}, o.oz + ${p[2]}], [o.ox + ${m[0]}, o.oy + ${m[1]}, o.oz + ${m[2]}]), 0)`); await J.fotogramas(40); await J.captura(path.join(fotos, k + '-' + n + '-' + h + '.png')); };
    await foto('casa', [9, 7, 22], [0, 4, 2]); await foto('puerta', [2, 3, 10], [0.5, 2, 4]); await foto('tren', [22, 4, 21], [12, 2, 13]); await foto('roble', [-15, 4, 17], [-10, 4, 8]); await foto('dentro', [3.4, 2.7, 3.4], [-2, 2.4, -3]); await foto('dentro2', [-2.4, 2.7, -2.4], [4, 2.6, 4]); await foto('jardin', [-3, 7, 26], [-14, 0, 10]); await foto('jardin2', [22, 6, -4], [8, 1, -16]);
    if (h === 'dia' && k !== 'enves' && k !== 'mar' && k !== 'cyber') continue;   // (la bruja, solo de noche)
    if (k === 'enves') { await J.ev('(g.captureView([o.ox + 9, o.oy + 3, o.oz + 24], [o.ox, o.oy + 12, o.oz]), 0)'); await J.ev('(() => { ENVES.stop(K); const r = Math.random; let n = 0; Math.random = () => (n++ ? r() : 0.72); ENVES.wait = 0; ENVES.storm(K, 0.001); Math.random = r; ENVES.bolt.grow(1, 1); ENVES.guarda = ENVES.storm; ENVES.storm = () => { ENVES.flash = ENVES.open = 0.8; }; return 0; })()'); await J.ev('(() => { const s = ENVES.bolt.mesh.position; g.captureView([o.ox + 9, o.oy + 3, o.oz + 24], [s.x, s.y + 50, s.z]); return 0; })()'); await J.fotogramas(40); await J.captura(path.join(fotos, k + '-rayo-' + h + '.png')); await J.ev('(g.captureView([o.ox + 9, o.oy + 14, o.oz + 30], [o.ox, o.oy + 6, o.oz - 20]), 0)'); await J.fotogramas(20); await J.captura(path.join(fotos, k + '-fogonazo-' + h + '.png')); await J.ev('(ENVES.storm = () => { ENVES.flash = ENVES.open = 0; }, 0)'); await J.fotogramas(5); await J.captura(path.join(fotos, k + '-sinrayo-' + h + '.png')); await J.ev('(ENVES.storm = ENVES.guarda, ENVES.stop(K), 0)'); }
    if (k === 'enves' || k === 'nochevieja') continue;   // (sin nada que cruce el cielo)
    await J.ev('(CONFIG.graphics.clouds = "ninguna", K.dropSky(), K.skyT = 0.01, K.update(0.02), K.sleigh.t = K.on.sky.time * 0.45, 0)'); await J.fotogramas(3); await J.ev('(() => { const s = K.sleigh.mesh.position; g.captureView([o.ox + 7, o.oy + 5, o.oz + 24], [s.x, s.y, s.z]); return 0; })()'); await J.fotogramas(3); await J.captura(path.join(fotos, k + '-cielo-' + h + '.png'));
  }
}

const partes = {
  async adornos(J) {
    let r = await J.ev(`(async () => { await escena(); const w = g.world, suma = () => { let h = 0; for (let i = 0; i < w.data.length; i++) h = (Math.imul(h, 31) + w.data[i]) | 0; return h; }, out = { antes: suma() }; K.update(0.02); out.nada = K.tiles.size;
      g.mobs.add('villager', o.ox + 3, o.oy + 1, o.oz + 9); g.carts.placeOn({ x: o.ox - 2, y: o.oy + 1, z: o.oz + 14 }, 'tranvia', { x: 1, z: 0 }); g.carts.update(0.02);
      g.cycleDecor(); out.modo = g.time.decor; out.boton = document.getElementById('btnMods').textContent; llena(); g.updateEnvironment(0.016, g.camera.position); out.invierno = Seasons.uniforms.uSeason.value.w; out.bombillas = bombillas(); out.dentro = dentro(); out.cuadros = K.tiles.size;
      out.gorro = g.mobs.list.some((m) => m.head && K.extra.has(m.head)); out.tren = K.extra.has(g.carts.list[0].mesh); out.igual = suma() === out.antes;
      const meta = g.worldMeta('x'); out.guarda = meta.time.decor; g.cycleSeason(); out.estacion = g.time.season || 'auto';
      const hijos = g.scene.children.length; g.setDecor('ninguna'); K.update(0.02); out.quita = [g.time.decor, K.tiles.size, K.extra.size, g.carts.list[0].mesh.children.some((m) => m.material === K.mat), hijos - g.scene.children.length > 0]; g.updateEnvironment(0.016, g.camera.position); out.vuelve = Seasons.uniforms.uSeason.value.w; return out; })()`);
    comp('Navidad: adorna la casa, los árboles, el tranvía y al aldeano, trae el invierno, no cambia ni un bloque, se guarda y se quita sin dejar nada', r.nada === 0 && r.modo === 'navidad' && r.boton === 'Mods: Navidad' && r.invierno === 1 && r.bombillas > 150 && r.dentro > 500 && r.gorro && r.tren && r.igual && r.guarda === 'navidad' && r.estacion === 'auto' && r.quita[0] === 'ninguna' && !r.quita[1] && !r.quita[2] && !r.quita[3] && r.quita[4] && r.vuelve < 1, r);

    r = await J.ev(`(async () => { await escena(); g.time.decor = 'navidad'; llena(); const n0 = bombillas(), out = { n0 };
      const corona = () => { const p = cuadro(0, 4).mesh.geometry.attributes.position; let n = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i) - o.ox - 0.5) < 0.5 && Math.abs(p.getY(i) - o.oy - 2.4) < 0.6 && p.getZ(i) > o.oz + 5 && p.getZ(i) < o.oz + 5.3) n++; return n; };
      out.puerta = corona(); g.setBlock(o.ox, o.oy + 2, o.oz + 4, B.DOOR + 8 + 4); g.setBlock(o.ox, o.oy + 1, o.oz + 4, B.DOOR + 4); for (let i = 0; i < 60 || K.busy; i++) K.update(0.02); out.abierta = corona();
      for (let z = -5; z <= 5; z++) g.setBlock(o.ox + 5, o.oy + 5, o.oz + z, 0); for (let i = 0; i < 60 || K.busy; i++) K.update(0.02); out.sinAlero = bombillas();
      for (let y = 1; y < 14; y++) if (BLOCKS[g.world.get(o.ox + 11, o.oy + y, o.oz + 7)].name === 'Tronco de abeto') g.setBlock(o.ox + 11, o.oy + y, o.oz + 7, 0); for (let i = 0; i < 60 || K.busy; i++) K.update(0.02); out.sinAbeto = bombillas(); return out; })()`);
    comp('al cambiar bloques, los adornos los siguen: puerta abierta sin corona, sin alero ni abeto no quedan bombillas en el aire', r.puerta > 100 && r.abierta === 0 && r.sinAlero < r.n0 && r.sinAbeto < r.sinAlero - 40, r);

    r = await J.ev(`(async () => { await escena('noche'); g.time.decor = 'navidad'; g.playing = true; g.updateEnvironment(0.016, g.camera.position); llena(); const out = {}; K.skyT = 0.01; K.update(0.02); out.sale = !!K.sleigh; let m = 1e9, a = 0; for (let i = 0; i < 40 * 20; i++) { K.update(0.05); if (K.sleigh) { a = Math.max(a, K.sleigh.mesh.position.y - g.player.pos.y); m = Math.min(m, K.sleigh.mesh.position.distanceTo(g.player.pos)); } } out.cerca = Math.round(m); out.alto = Math.round(a); out.seVa = !K.sleigh && K.skyT > 60;
      const M = DECOR_MODES.navidad; g.time.decor = 'constructor'; K.update(0.02); out.raro = K.on === null; return out; })()`);
    comp('el trineo cruza el cielo de noche y se va; un modo desconocido no rompe nada', r.sale && r.cerca > 25 && r.cerca < 90 && r.alto > 25 && r.seVa && r.raro, r);
  },

  async mods(J) {
    const r = await J.ev(`(async () => { await escena(); const out = {}, q = () => document.querySelector('#dlgBody [data-mod=navidad]'), hoja = () => { Seasons.update(g.time); return Seasons.uniforms.uSeaLeaf.value; };
      document.getElementById('btnMods').click(); out.abre = document.getElementById('dlgTitle').textContent; out.tarjetas = document.querySelectorAll('.modCard').length; out.boton = q().textContent; g.time.season = 'invierno'; out.hoja0 = hoja(); q().click(); out.modo = g.time.decor; out.luego = q().textContent; out.marcada = !!document.querySelector('.modCard.on'); out.hoja = hoja();
      q().click(); out.quitado = g.time.decor; out.menu = document.getElementById('btnMods').textContent; out.hoja2 = hoja(); return out; })()`);
    comp('ventana Mods: una tarjeta por modo, que lo activa y lo quita; con Navidad los árboles conservan las hojas, en invierno normal no', r.abre === 'Mods' && r.tarjetas === 7 && r.boton === 'Activar' && r.hoja0 === 0 && r.modo === 'navidad' && r.luego === 'Quitar' && r.marcada && r.hoja === 1 && r.quitado === 'ninguna' && r.menu === 'Mods...' && r.hoja2 === 0, r);
  },

  // Halloween y Del Revés: lo mismo que Navidad, y el aire (cielo y niebla), que tiene que volver a ser el de antes.
  async modos(J) {
    for (const [k, nombre] of [['halloween', 'Halloween'], ['enves', 'Del Revés'], ['mar', 'Bajo el mar'], ['cyber', 'Cyberpunk']]) {
      const r = await J.ev(`(async () => { await escena('noche'); g.setDecor('ninguna'); K.update(0.02); const w = g.world, suma = () => { let h = 0; for (let i = 0; i < w.data.length; i++) h = (Math.imul(h, 31) + w.data[i]) | 0; return h; }, aire = () => { g.updateEnvironment(0.016, g.camera.position); return [g.scene.background.getHex(), g.lightUniforms.uSkyLight.value.getHex(), Math.round(g.scene.fog.far)].join(); }, out = {}, antes = suma(), a0 = aire();
        g.mobs.add('villager', o.ox + 3, o.oy + 1, o.oz + 9); g.carts.placeOn({ x: o.ox - 2, y: o.oy + 1, z: o.oz + 14 }, 'tranvia', { x: 1, z: 0 }); g.carts.update(0.02);
        const n = () => [...K.tiles.values()].reduce((q, t) => q + (t.mesh ? t.mesh.geometry.attributes.position.count : 0), 0), puerta = () => { const m = cuadro(0, 4).mesh, p = m.geometry.attributes.position; let q = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i) - o.ox - 0.5) < 0.5 && Math.abs(p.getY(i) - o.oy - 2.4) < 0.5 && p.getZ(i) > o.oz + 4.9 && p.getZ(i) < o.oz + 5.3) q++; return q; };
        g.setDecor('${k}'); llena(); out.aire = aire() !== a0; out.piezas = n(); out.puerta = puerta(); out.gorro = g.mobs.list.some((m) => m.head && K.extra.has(m.head)); out.tren = K.extra.has(g.carts.list[0].mesh);
        const meta = g.worldMeta('x'); out.guarda = meta.time.decor; out.estacion = Seasons.current(g.time);
        g.playing = true; K.skyT = 0.01; K.update(0.02); K.update(0.02); out.pasa = !!K.sleigh; for (let i = 0; i < 1100; i++) K.update(0.05); out.seVa = !K.sleigh; g.playing = false;
        if ('${k}' === 'halloween') { g.playing = true; for (let i = 0; i < 20; i++) K.update(0.05); g.playing = false; out.bichos = !!HALLOWEEN.bats && HALLOWEEN.bats.some((b) => b.o.visible); out.luces = HALLOWEEN.colors.length; }
        if ('${k}' === 'enves') { g.playing = true; ENVES.stop(K); K.update(0.02); const h = g.scene.children.length; ENVES.wait = 0; for (let i = 0; i < 5; i++) K.update(0.02); const con = !!ENVES.bolt && ENVES.flash > 0.4, caja = new THREE.Box3().setFromBufferAttribute(ENVES.bolt.mesh.geometry.attributes.position); out.alto = [Math.round(caja.min.y), Math.round(caja.max.y)]; g.updateEnvironment(0.001, g.camera.position); const lejos = g.scene.fog.far, luz = g.lightUniforms.uSkyLight.value.r; const n0 = g.particles.n; const abre = []; for (let i = 0; i < 125; i++) { K.update(0.02); abre.push(ENVES.open); } out.apaga = { salto: +Math.max(...abre.slice(30).map((v, i, l) => (i ? l[i - 1] - v : 0))).toFixed(3), al1s: +abre[45].toFixed(2), al2s: +abre[120].toFixed(3), niebla: Math.round(lejos) }; g.updateEnvironment(0.001, g.camera.position); out.rayo = [lejos > g.scene.fog.far * 1.5, luz > g.lightUniforms.uSkyLight.value.r * 1.8, con, !ENVES.bolt, g.scene.children.length === h, g.particles.n > n0]; ENVES.wait = 0; K.update(0.02); g.playing = false; }
        if ('${k}' === 'mar') { g.playing = true; for (let i = 0; i < 20; i++) K.update(0.05); g.weather.mode = 'tormenta'; for (let i = 0; i < 100; i++) g.updateEnvironment(0.05, g.camera.position); g.playing = false; out.mar = [MAR.life.filter((b) => b.o.visible).length > 10, !!MAR.rays, !g.weather.raining && g.weather.stormLevel === 0, [...K.tiles.values()].some((t) => t.mesh && t.mesh.geometry.attributes.decSway)]; g.weather.mode = 'despejado'; }
        if ('${k}' === 'cyber') { g.playing = true; g.weather.mode = 'despejado'; for (let i = 0; i < 100; i++) { g.updateEnvironment(0.05, g.camera.position); K.update(0.05); } g.playing = false; const m = g.mobs.list.find((q) => q.type === 'villager'); out.cyber = [CYBER.traffic.filter((c) => c.o.visible).length > 8, CYBER.traffic.every((c) => c.o.position.y > o.oy + 4), CYBER.brolly.some((b) => b.visible && Math.hypot(b.position.x - m.pos.x, b.position.z - m.pos.z) < 0.1), g.weather.intensity === 0.5 && !g.weather.raining, g.weather.rainMesh.geometry.drawRange.count > 100, CYBER.fish.length === 2]; }
        out.dentro = dentro('${k}' === 'cyber' ? 3.49 : 3.4);   // (los neones van pegados a la pared)
        out.finito = [...K.tiles.values()].every((t) => !t.mesh || t.mesh.geometry.attributes.position.array.every(Number.isFinite)); out.igual = suma() === antes;
        g.setDecor('ninguna'); K.update(0.02); out.vuelve = aire() === a0; out.quita = !K.tiles.size && !K.extra.size && !K.sleigh && !ENVES.bolt && !ENVES.flash && !HALLOWEEN.bats && !MAR.life && !MAR.rays && !CYBER.traffic && !CYBER.fish && !g.weather.wet && (g.weather.raining || g.weather.intensity === 0); return out; })()`);
      comp(nombre + ': adorna, cambia el aire, lo del cielo, no toca ni un bloque, se guarda y se quita del todo', r.aire && r.piezas > 1500 && r.puerta > 60 && r.gorro && r.tren && r.guarda === k && r.estacion === (k === 'mar' || k === 'cyber' ? 'verano' : 'otono') && r.dentro > 500 && r.pasa === (k !== 'enves') && r.seVa && (k === 'enves' ? r.apaga.salto < 0.05 && r.apaga.al1s > r.apaga.al2s && r.apaga.al2s < 0.1 && r.apaga.niebla <= 490 && Math.abs(r.alto[0]) < 5 && r.alto[1] > 140 && r.rayo.every(Boolean) : k === 'mar' ? r.mar.every(Boolean) : k === 'cyber' ? r.cyber.every(Boolean) : r.bichos && r.luces === 2) && r.finito && r.igual && r.vuelve && r.quita, r);
    }
    const r = await J.ev(`(() => { g.time.decor = 'ninguna'; const l = []; for (let i = 0; i < 8; i++) { g.cycleDecor(); l.push(g.time.decor); } return l; })()`);
    const e = await J.ev(`(async () => { await escena(); g.time.decor = 'enves'; const w = g.world; for (let x = -31; x < 32; x++) for (let z = -31; z < -8; z++) for (let y = 1; y <= (z < -20 ? 3 : 1); y++) w.set(o.ox + x, o.oy + y, o.oz + z, x < 0 ? B.STONE : B.GRASS); K.update(0.02);
      const hay = new Set(), cortes = []; for (let x = -30; x < 31; x++) for (let z = -30; z < 31; z++) for (const [n, l] of [[26, true], [34, false]]) { const P = new DecorPad(); ENVES.vine(K, P, o.ox + x, o.oz + z, n, l, (a, c) => ENVES.street(K, a, c)); if (P.idx.length) hay.add([n, x, z].join()); }
      for (const k of hay) { const [n, x, z] = k.split(',').map(Number); if (Math.abs(x) < 30 && Math.abs(z) < 30 && DIR_XZ.filter(([a, b]) => hay.has([n, x + a, z + b].join())).length < 2) cortes.push(k); }
      g.weather.stormLevel = 1; g.weather.boltTimer = 0; g.updateEnvironment(0.01, g.camera.position); const W = g.weather, mira = () => { const q = W.bolt.mesh.geometry.attributes, c = q.color.array; let a = 0, r = 9, v = 9; for (let i = 0; i < c.length; i += 3) { r = Math.min(r, c[i]); v = Math.min(v, c[i + 1]); a = Math.max(a, q.position.array[i + 1]); } return [+r.toFixed(2), +v.toFixed(2), Math.round(a)]; };
      const rojo = mira(); g.time.decor = 'ninguna'; W.boltTimer = 0; g.updateEnvironment(0.01, g.camera.position); const azul = mira(), n = g.scene.children.length; W.stormLevel = 0; for (let i = 0; i < 70; i++) g.updateEnvironment(0.01, g.camera.position); return { celdas: hay.size, cortes, rojo, azul, quita: !W.bolt && g.scene.children.length === n - 1 }; })()`);
    comp('Del Revés: las enredaderas del suelo no se cortan (desniveles, piedra, árboles y aleros) y los rayos de la lluvia son rojos (sin él, azulados), altos y se quitan', e.celdas > 200 && !e.cortes.length && e.rojo[0] > 0.9 && e.rojo[1] < 0.3 && e.rojo[2] > 80 && e.azul[0] < 0.6 && e.azul[1] > 0.5 && e.azul[2] > 80 && e.quita, e);
    comp('F10 pasa por todos', r.join() === 'navidad,nochevieja,carnaval,halloween,enves,mar,cyber,ninguna', r);
  },

  fotosNavidad: (J) => fotosModo(J, 'navidad'),
  fotosHalloween: (J) => fotosModo(J, 'halloween'),
  fotosEnves: (J) => fotosModo(J, 'enves'),
  fotosMar: (J) => fotosModo(J, 'mar'),
  fotosCyber: (J) => fotosModo(J, 'cyber'),
  // Una calle con edificios altos, y el coche volador.
  async fotosCiudad(J) {
    if (!fotos) return;
    fs.mkdirSync(fotos, { recursive: true }); await J.ev('(document.body.classList.remove("photo"), 0)');
    for (const h of ['noche', 'dia']) {
      await J.ev(`(async () => { await escena('${h}'); CONFIG.graphics.clouds = 'ninguna'; const c = {}, w = { set: (x, y, z, id) => { c[(x - o.ox) + ',' + (y - o.oy) + ',' + (z - o.oz)] = id; } }, torre = (x0, z0, a, b, alto, id) => { for (let y = 1; y <= alto; y++) for (let x = x0; x < x0 + a; x++) for (let z = z0; z < z0 + b; z++) { const borde = x === x0 || x === x0 + a - 1 || z === z0 || z === z0 + b - 1; w.set(o.ox + x, o.oy + y, o.oz + z, y === alto || y % 5 === 0 ? id : !borde ? 0 : y % 5 > 1 && y % 5 < 4 && (x + z) % 3 !== 0 ? B.GLASS : id); } };
        for (let x = -31; x < 32; x++) for (let z = -31; z < 32; z++) { w.set(o.ox + x, o.oy, o.oz + z, B.STONE); } torre(-14, -28, 9, 12, 26, B.STONE_BRICK); torre(-14, -12, 9, 10, 14, B.BRICK); torre(-14, 2, 9, 12, 20, B.STONE_BRICK); torre(5, -28, 10, 9, 18, B.BRICK); torre(5, -15, 10, 12, 32, B.STONE_BRICK); torre(5, 1, 10, 14, 12, B.BRICK); K.reset(); window.o = await g.captureScene({ cells: c, time: '${h}' }); g.player.flying = true;
        g.setDecor('cyber'); g.weather.intensity = 0.5; g.weather.wetness = 1; g.playing = true; for (let i = 0; i < 6; i++) g.mobs.add('villager', o.ox - 2 + i % 3 * 2, o.oy + 1, o.oz + 6 - i * 4, Math.PI * (i % 2)); g.player.pos.set(o.ox, o.oy + 2, o.oz + 24); K.near.clear(); llena(); K.skyT = 1e9; return 0; })()`); await esperar(2500);
      const foto = async (n, p, m) => { await J.ev(`(g.captureView([o.ox + ${p[0]}, o.oy + ${p[1]}, o.oz + ${p[2]}], [o.ox + ${m[0]}, o.oy + ${m[1]}, o.oz + ${m[2]}]), 0)`); await J.fotogramas(40); await J.captura(path.join(fotos, 'ciudad-' + n + '-' + h + '.png')); };
      await foto('calle', [0, 2.7, 24], [0, 6, -10]); await foto('acera', [3, 2.4, 12], [-6, 5, -4]); await foto('altura', [-1, 22, 29], [1, 10, -16]);
      await J.ev('(K.dropSky(), K.skyT = 0.01, K.update(0.02), K.sleigh.t = K.on.sky.time * 0.45, 0)'); await J.fotogramas(3); await J.ev('(() => { const s = K.sleigh.mesh.position; g.captureView([o.ox, o.oy + 5, o.oz + 24], [s.x, s.y, s.z]); return 0; })()'); await J.fotogramas(4); await J.captura(path.join(fotos, 'ciudad-dirigible-' + h + '.png'));
      await J.ev('(K.dropSky(), g.viewMode = 0, g.player.pos.set(o.ox + 0.5, o.oy + 9, o.oz + 26), g.player.yaw = 0, g.player.pitch = -0.1, g.sleigh.mount(), 0)'); await J.fotogramas(12); await J.captura(path.join(fotos, 'ciudad-coche-' + h + '.png')); await J.ev('(g.viewMode = 2, g.player.yaw += 0.7, 0)'); await J.fotogramas(6); await J.captura(path.join(fotos, 'ciudad-coche2-' + h + '.png')); await J.ev('(g.sleigh.leave(), g.viewMode = 0, 0)');
    }
  },
  // El coche volador: vuela, no atraviesa paredes, lanza bengalas que no rompen nada y se va con el modo.
  async coche(J) {
    const r = await J.ev(`(async () => { await escena(); g.setDecor('cyber'); const T = g.sleigh, out = {}, w = g.world, suma = () => { let h = 0; for (let i = 0; i < w.data.length; i++) h = (Math.imul(h, 31) + w.data[i]) | 0; return h; }, antes = suma(), pon = (x, y, z, yaw = 0) => { T.on && T.leave(); g.player.pos.set(o.ox + x, o.oy + y, o.oz + z); g.player.yaw = yaw; const ok = T.mount(); g.player.vel.set(0, 0, 0); return ok; }, va = (s, c = {}) => { for (let i = 0; i < s * 50 && T.on; i++) { T.drive(0.02, c); T.update(0.02); } };
      T.update(0.02); g.playing = true; llena(); K.update(0.02); out.sube = pon(20.5, 3, 25.5) && T.craft === SPINNER; const a = T.on, z0 = a.z, y0 = a.y; va(1, { jump: true }); out.alto = +(a.y - y0).toFixed(1); va(1.5, { forward: true }); out.avanza = +(z0 - a.z).toFixed(1);
      pon(0.5, 1.2, 14); let dentro = 0; for (let i = 0; i < 150; i++) { va(0.02, { forward: true, sprint: true }); if (T.on && T.hits(T.on.x, T.on.y, T.on.z)) dentro++; } out.pared = dentro; pon(0.5, 1.2, 14); g.lastDir = { x: 0, y: 0, z: -1 }; T.throwGift(); out.uno = T.gifts.length; const n0 = g.particles.n; for (let i = 0; i < 120; i++) { T.update(0.02); K.update(0.02); } out.estalla = [T.gifts.length, g.particles.n > n0]; out.igual = suma() === antes; g.setDecor('ninguna'); T.update(0.02); K.update(0.02); out.quita = !T.on && !T.shared && !CYBER.traffic; g.playing = false; return out; })()`);
    comp('coche volador: sube, avanza, no atraviesa paredes, sus bengalas estallan sin romper nada y se va con el modo', r.sube && r.alto > 4 && r.avanza > 6 && !r.pared && r.uno === 1 && !r.estalla[0] && r.estalla[1] && r.igual && r.quita, r);
  },

  async submarino(J) {
    const r = await J.ev(`(async () => { await escena(); g.time.decor = 'navidad'; const T = g.sleigh, out = {}, suma = () => { let h = 0; const w = g.world; for (let i = 0; i < w.data.length; i++) h = (Math.imul(h, 31) + w.data[i]) | 0; return h; }, antes = suma();
      const pon = (x, y, z, yaw = 0) => { T.on && T.leave(); g.player.pos.set(o.ox + x, o.oy + y, o.oz + z); g.player.yaw = yaw; const ok = T.mount(); g.player.vel.set(0, 0, 0); return ok; }, va = (s, ctl = {}) => { for (let i = 0; i < s * 50 && T.on; i++) { T.drive(0.02, ctl); T.update(0.02); } }, suelta = (s) => { for (let i = 0; i < s * 50; i++) { T.update(0.02); K.update(0.02); } };
      pon(20.5, 1, 25.5); const trineo = T.on; g.setDecor('mar'); T.update(0.02); out.cambia = !!trineo && !T.on && !T.shared && T.craft === SUBMARINE;
      g.playing = true; llena(); K.update(0.02); out.sube = pon(20.5, 3, 25.5) && g.viewMode === 1; const a = T.on, z0 = a.z, y0 = a.y; va(1, { jump: true }); out.alto = +(a.y - y0).toFixed(1); va(1.5, { forward: true }); out.avanza = +(z0 - a.z).toFixed(1); va(6); out.para = Math.abs(a.v) < 0.1;
      // Contra la pared de la casa: se para, sin meterse ni saltarla.
      pon(0.5, 1.2, 14); let dentro = 0; for (let i = 0; i < 150; i++) { va(0.02, { forward: true, sprint: true }); if (T.on && T.hits(T.on.x, T.on.y, T.on.z)) dentro++; } out.pared = [dentro, +(T.on.z - o.oz).toFixed(1), +(T.on.y - o.oy).toFixed(1)];
      // En el agua de verdad también baja.
      for (let x = 18; x < 25; x++) for (let z = -28; z < -21; z++) for (let y = 1; y <= 8; y++) g.world.set(o.ox + x, o.oy + y, o.oz + z, B.WATER); pon(21.5, 11, -24.5); va(1, { sneak: true }); out.agua = +(T.on.y - o.oy).toFixed(1) < 6; for (let x = 18; x < 25; x++) for (let z = -28; z < -21; z++) for (let y = 1; y <= 8; y++) g.world.set(o.ox + x, o.oy + y, o.oz + z, 0);
      // Torpedos: uno por clic, estalla en la pared, espanta a los peces y no rompe nada.
      pon(0.5, 1.2, 14); g.lastDir = { x: 0, y: 0, z: -1 }; T.throwGift(); T.throwGift(); out.uno = T.gifts.length; const q = T.gifts[0], b = MAR.life[0]; let zf = 0; for (let i = 0; i < 200 && T.gifts.length; i++) { zf = q.p[2] - o.oz; b.o.position.set(...q.p); T.update(0.02); } out.torpedo = [T.gifts.length, +zf.toFixed(1), b.scare]; T.cool = 0; g.lastDir = { x: 0, y: 1, z: 0 }; T.throwGift(); suelta(4.5); out.cansa = T.gifts.length;
      out.igual = suma() === antes; pon(20.5, 6, 25.5); const v = g.player.flying; g.setDecor('ninguna'); T.update(0.02); K.update(0.02); out.quita = !T.on && !T.shared && !T.gifts.length && !MAR.life; g.playing = false; return out; })()`);
    comp('submarino: cambia de vehículo con el modo, sube, avanza, se para en las paredes, se mete en el agua, sus torpedos estallan sin romper nada y se va con el modo', r.cambia && r.sube && r.alto > 3 && r.avanza > 4 && r.para && r.pared[0] === 0 && r.pared[1] > 5 && r.pared[2] < 3 && r.agua && r.uno === 1 && r.torpedo[0] === 0 && Math.abs(r.torpedo[1] - 5) < 0.6 && r.torpedo[2] === 1 && r.cansa === 0 && r.igual && r.quita, r);
  },

  async fotosSubmarino(J) {
    if (!fotos) return;
    fs.mkdirSync(fotos, { recursive: true }); await J.ev('(document.body.classList.remove("photo"), 0)');
    for (const h of ['dia', 'noche']) {
      await J.ev(`(async () => { await escena('${h}'); g.setDecor('mar'); g.sleigh.reset(); g.playing = true; g.viewMode = 0; llena(); g.player.pos.set(o.ox + 13, o.oy + 5, o.oz + 27); g.player.yaw = 0.35; g.player.pitch = -0.2; g.sleigh.mount(); g.keys.KeyW = true; return 0; })()`);
      await J.fotogramas(12); await J.ev('(g.keys.KeyW = false, g.sleigh.on.v = 3, g.mouse[0] = true, 0)'); await esperar(500); await J.ev('(g.mouse[0] = false, 0)'); await J.captura(path.join(fotos, 'sub-3p-' + h + '.png'));
      await J.ev('(g.viewMode = 0, 0)'); await J.fotogramas(6); await J.captura(path.join(fotos, 'sub-1p-' + h + '.png')); await J.ev('(g.sleigh.on.v = 0, g.viewMode = 2, g.player.yaw += 0.8, g.player.pitch = 0.05, 0)'); await J.fotogramas(6); await J.captura(path.join(fotos, 'sub-2p-' + h + '.png'));
      await J.ev('(g.sleigh.leave(), g.viewMode = 0, 0)');
    }
  },

  async trineo(J) {
    const VUELA = `window.TRI = g.sleigh; window.vuela = (seg, ctl = {}) => { for (let i = 0; i < seg * 50 && TRI.on; i++) { TRI.drive(0.02, ctl); TRI.update(0.02); } }; window.suelta = (seg) => { for (let i = 0; i < seg * 50; i++) TRI.update(0.02); }; window.pon = (x, y, z, yaw = 0) => { g.playing = false; TRI.on && TRI.leave(); g.player.pos.set(o.ox + x, o.oy + y, o.oz + z); g.player.yaw = yaw; TRI.mount(); g.player.vel.set(0, 0, 0); };
      window.suma = () => { let h = 0; const w = g.world; for (let i = 0; i < w.data.length; i++) h = (Math.imul(h, 31) + w.data[i]) | 0; return h; }; 0`;
    let r = await J.ev(`(async () => { await escena(); g.time.decor = 'ninguna'; ${VUELA}; const out = { antes: suma() }; g.player.pos.set(o.ox + 20.5, o.oy + 1, o.oz + 24.5); g.viewMode = 0; out.sinModo = TRI.mount();
      g.time.decor = 'navidad'; g.player.pos.set(o.ox, o.oy + 1, o.oz); out.techo = TRI.mount(); pon(20.5, 1, 25.5); out.sube = !!TRI.on && g.viewMode === 1; out.guarda = g.worldMeta('x').player.flying;
      const a = TRI.on, x0 = a.x, z0 = a.z, y0 = a.y; vuela(1, { jump: true }); out.alto = +(a.y - y0).toFixed(1); vuela(1.5, { forward: true }); out.avanza = +(z0 - a.z).toFixed(1); out.recto = Math.abs(a.x - x0) < 0.01; vuela(1, { left: true }); out.gira = +(a.yaw).toFixed(2); out.mira = Math.abs(g.player.yaw - a.yaw) < 1e-6; vuela(9); out.para = Math.abs(a.v) < 0.1; const h = a.y; vuela(1); out.flota = Math.abs(a.y - h) < 0.01;
      TRI.leave(); out.baja = !TRI.on && g.player.flying && g.viewMode === 0; pon(20.5, 3, 25.5); vuela(3, { sneak: true }); out.suelo = !TRI.on && !g.player.flying && Math.abs(g.player.pos.y - o.oy - 1) < 0.1; out.igual = suma() === out.antes; return out; })()`);
    comp('trineo: solo con Navidad y a cielo abierto; sube, avanza, gira, se para flotando y se baja (volando, o en el suelo con Mayús), sin tocar un bloque', !r.sinModo && !r.techo && r.sube && r.guarda && r.alto > 5 && r.avanza > 6 && r.recto && r.gira > 1.2 && r.mira && r.para && r.flota && r.baja && r.suelo && r.igual, r);

    r = await J.ev(`(async () => { await escena(); g.time.decor = 'navidad'; ${VUELA}; pon(0.5, 1, 27); const a = TRI.on; let dentro = 0, alto = 0; for (let i = 0; i < 200; i++) { vuela(0.02, { forward: true, sprint: true }); if (TRI.hits(a.x, a.y, a.z)) dentro++; alto = Math.max(alto, a.y - o.oy); } return { dentro, alto: +alto.toFixed(1), z: +(a.z - o.oz).toFixed(1) }; })()`);
    comp('lanzado contra la casa, los renos lo suben por encima y nunca se mete en un bloque', !r.dentro && r.alto > 9 && r.z < -12, r);

    r = await J.ev(`(async () => { await escena(); g.time.decor = 'navidad'; ${VUELA}; g.mobs.list.slice().forEach((m) => g.mobs.remove(m)); const out = {}; pon(20.5, 30, 24.5); g.lastDir = { x: 0, y: -1, z: 0 }; TRI.throwGift(); TRI.throwGift(); out.uno = TRI.gifts.length; const q = TRI.gifts[0]; let par = false, vmax = 0; for (let i = 0; i < 600 && !q.rest; i++) { TRI.update(0.02); par = par || q.chute.visible; if (q.p[1] < o.oy + 12) vmax = Math.max(vmax, -q.v[1]); } out.par = par && !q.chute.visible; out.vmax = +vmax.toFixed(1); out.suelo = +(q.p[1] - o.oy - 1).toFixed(2);
      suelta(1); out.sigue = TRI.gifts.length; const X = Math.floor(q.p[0]), Z = Math.floor(q.p[2]); g.setBlock(X, o.oy, Z, 0); g.setBlock(X, o.oy - 1, Z, B.DIRT); suelta(1.5); out.cae = q.p[1] < o.oy + 0.5;
      TRI.leave(); g.player.pos.set(q.p[0], q.p[1], q.p[2]); suelta(1); out.abre = TRI.gifts.length;
      TRI.add({ x: o.ox + 25, y: o.oy + 3, z: o.oz + 25, vx: 0, vy: 0, vz: 0, k: 1 }); suelta(1.5); g.mobs.add('villager', o.ox + 25.5, o.oy + 1, o.oz + 25.5); out.antes = TRI.gifts.length; suelta(1); out.aldeano = TRI.gifts.length;
      for (let i = 0; i < 150; i++) TRI.add({ x: o.ox - 25, y: o.oy + 9, z: o.oz - 25, vx: 0, vy: 0, vz: 0, k: i }); out.tope = TRI.gifts.length; TRI.add({ x: NaN }); out.malo = TRI.gifts.length;
      pon(20.5, 5, 24.5); const hijos = g.scene.children.length; g.setDecor('ninguna'); TRI.update(0.02); out.quita = [!!TRI.on, TRI.gifts.length, hijos - g.scene.children.length >= 121, g.player.flying]; return out; })()`);
    comp('regalos: uno por clic, con paracaídas, se posan, caen si les quitas el suelo, los abren jugador y aldeano, hay tope y se van con el modo', r.uno === 1 && r.par && r.vmax < 6 && Math.abs(r.suelo) < 0.1 && r.sigue === 1 && r.cae && r.abre === 0 && r.antes === 1 && r.aldeano === 0 && r.tope === 120 && r.malo === 120 && !r.quita[0] && !r.quita[1] && r.quita[2] && r.quita[3], r);

    // Con el teclado, el ratón y la ventana de verdad.
    r = await J.ev(`(async () => { await escena(); g.time.decor = 'navidad'; ${VUELA}; const out = {}, tecla = (t, c) => document.dispatchEvent(new KeyboardEvent(t, { code: c, bubbles: true })), espera = (ms) => new Promise((f) => setTimeout(f, ms)); g.player.pos.set(o.ox + 20.5, o.oy + 9, o.oz + 24.5); g.playing = true; g.buildMode = false; tecla('keydown', 'KeyX'); out.sube = !!TRI.on;
      g.canvas.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })); await espera(1200); g.mouse[0] = false; out.lanza = TRI.thrown; out.rompe = !!g.breaking; out.hud = !document.getElementById('cartSpeed').classList.contains('hidden') && document.querySelector('#cartSpeed .extra').textContent; tecla('keydown', 'KeyV'); out.muneco = g.selfAvatar.sitting; tecla('keydown', 'KeyX'); out.baja = !TRI.on && document.getElementById('cartSpeed').classList.contains('hidden');
      g.playing = false; g.openModsDialog(); const b = document.querySelector('[data-ride=navidad]'); out.boton = b && b.textContent; g.lock = () => {}; b.click(); out.ventana = !!TRI.on && document.getElementById('dialog').classList.contains('hidden'); TRI.leave(); return out; })()`);
    comp('tecla X, clic mantenido, contador y botón de la ventana Mods', r.sube && r.lanza >= 2 && !r.rompe && /Regalos: \d+/.test(r.hud) && r.muneco && r.baja && r.boton === 'Trineo (X)' && r.ventana, r);
  },

  async red(J) {
    await J.ev(`(async () => { await escena(); await g.net.host('Ana', { build: true }); g.playing = true; return 0; })()`);
    const I = await J.otraPestana();
    await I.ev(`(async () => { localStorage.setItem('mcrf.playerName', 'Beto'); await __mcrf.joinMultiplayer(); const g = __mcrf; g.captureMode = true; g.playing = true; g.player.pos.set(${await J.ev('o.ox + 5')}, ${await J.ev('o.oy + 6')}, ${await J.ev('o.oz + 20')}); g.player.flying = true; })()`);
    await I.ev(AYUDA); await J.ev('(g.cycleDecor(), 0)');
    const hasta = async (P, q) => { for (let i = 0; i < 40; i++) { if (await P.ev(q)) return true; await esperar(250); } return false; };
    const r = { pone: await hasta(I, `g.time.decor === 'navidad' && bombillas() > 100`), gorro: await hasta(J, `[...g.net.avatars.values()].some((a) => K.extra.has(a.head))`) };
    // El invitado, en su trineo: el anfitrión lo ve, y también lo que lanza.
    await I.ev('(g.playing = true, g.sleigh.mount(), 0)'); const t = { sube: await I.ev('!!g.sleigh.on'), ve: await hasta(J, 'g.sleigh.others.size === 1 && [...g.net.avatars.values()][0].sitting') };
    await I.ev('(g.lastDir = { x: 0, y: -1, z: 0 }, g.sleigh.throwGift(), 0)'); t.regalo = await hasta(J, 'g.sleigh.gifts.length === 1'); t.propio = (await I.ev('g.sleigh.thrown')) === 1;
    await I.ev('(g.sleigh.leave(), 0)'); t.baja = await hasta(J, 'g.sleigh.others.size === 0');
    comp('red: el anfitrión ve al invitado en su trineo y el regalo que lanza', t.sube && t.ve && t.regalo && t.propio && t.baja, t);
    await I.ev('(g.cycleDecor(), 0)'); r.noManda = (await I.ev('g.time.decor')) === 'navidad'; await J.ev(`(g.setDecor('ninguna'), 0)`); r.quita = await hasta(I, `g.time.decor === 'ninguna' && K.tiles.size === 0`);
    comp('red: el invitado ve la decoración del anfitrión (y no la cambia), y los jugadores llevan gorro', r.pone && r.gorro && r.noManda && r.quita, r);
    if (I.errores.length) comp('sin errores en el invitado', false, I.errores.slice(0, 3));
  },

  async redSubmarino(J, modo = 'mar', C = 'SUBMARINE') {
    await J.ev(`(async () => { await escena(); await g.net.host('Ana', { build: true }); g.playing = true; g.setDecor('${modo}'); return 0; })()`);
    const I = await J.otraPestana();
    await I.ev(`(async () => { localStorage.setItem('mcrf.playerName', 'Beto'); await __mcrf.joinMultiplayer(); const g = __mcrf; g.captureMode = true; g.playing = true; g.player.pos.set(${await J.ev('o.ox + 5')}, ${await J.ev('o.oy + 9')}, ${await J.ev('o.oz + 20')}); g.player.flying = true; })()`); await I.ev(AYUDA);
    const hasta = async (P, q) => { for (let i = 0; i < 40; i++) { if (await P.ev(q)) return true; await esperar(250); } return false; };
    const r = { modo: await hasta(I, `g.time.decor === '${modo}'`) }; await I.ev('(g.playing = true, g.sleigh.mount(), 0)'); r.sube = await I.ev('!!g.sleigh.on'); r.ve = await hasta(J, 'g.sleigh.others.size === 1');
    await J.ev(`(window.torp = 0, window.add0 = ${C}.add, ${C}.add = (...a) => { torp++; return add0(...a); }, 0)`); await I.ev('(g.lastDir = { x: 0, y: 0, z: 1 }, g.sleigh.cool = 0, g.sleigh.throwGift(), 0)'); r.torpedo = await hasta(J, 'torp === 1'); await I.ev('(g.sleigh.leave(), 0)'); r.baja = await hasta(J, 'g.sleigh.others.size === 0');
    comp('red: el anfitrión ve el ' + (modo === 'mar' ? 'submarino' : 'coche volador') + ' del invitado y lo que lanza', r.modo && r.sube && r.ve && r.torpedo && r.baja, r);
    if (I.errores.length) comp('sin errores en el invitado', false, I.errores.slice(0, 3));
  },
  redCoche: (J) => partes.redSubmarino(J, 'cyber', 'SPINNER'),

  async fotosTrineo(J) {
    if (!fotos) return;
    fs.mkdirSync(fotos, { recursive: true });
    await J.ev('(document.body.classList.remove("photo"), 0)');
    for (const h of ['dia', 'noche']) {
      await J.ev(`(async () => { await escena('${h}'); g.time.decor = 'navidad'; llena(); g.sleigh.reset(); g.viewMode = 0; g.playing = true; g.player.pos.set(o.ox + 14, o.oy + 9, o.oz + 27); g.player.yaw = 0.35; g.player.pitch = -0.25; g.sleigh.mount(); g.keys.KeyW = true; return 0; })()`);
      await J.fotogramas(12); await J.ev('(g.keys.KeyW = false, g.sleigh.on.v = 2, g.mouse[0] = true, 0)'); await esperar(1500); await J.ev('(g.mouse[0] = false, 0)'); await J.fotogramas(3); await J.captura(path.join(fotos, 'trineo-3p-' + h + '.png'));
      await J.ev('(g.viewMode = 0, g.player.pitch = -0.15, 0)'); await J.fotogramas(6); await J.captura(path.join(fotos, 'trineo-1p-' + h + '.png'));
      await J.ev('(g.sleigh.on.v = 0, g.viewMode = 2, g.player.yaw += 0.9, g.player.pitch = 0.1, 0)'); await J.fotogramas(6); await J.captura(path.join(fotos, 'trineo-2p-' + h + '.png'));
      await J.ev(`(() => { g.sleigh.leave(); g.viewMode = 0; g.playing = false; for (let i = 0; i < 12; i++) g.sleigh.add({ x: o.ox + 8 + (i % 4) * 1.3, y: o.oy + (i < 8 ? 3 : 12), z: o.oz + 8 + (i >> 2) * 1.4, vx: 0, vy: i < 8 ? 0 : -8, vz: 0, k: i }); for (let i = 0; i < 40; i++) g.sleigh.update(0.02); g.captureView([o.ox + 10, o.oy + 4.5, o.oz + 17], [o.ox + 10, o.oy + 3, o.oz + 9]); return 0; })()`); await J.fotogramas(3); await J.captura(path.join(fotos, 'regalos-' + h + '.png'));
    }
  },

  // Año Nuevo: adornos, fuegos de noche (no de día), las campanadas y el año en el cielo, y que se quita del todo.
  async nochevieja(J) {
    const r = await J.ev(`(async () => { await escena('noche'); const w = g.world, suma = () => { let h = 0; for (let i = 0; i < w.data.length; i++) h = (Math.imul(h, 31) + w.data[i]) | 0; return h; }, out = {}, antes = suma(), lanza = (n) => { let c = 0; const f = g.fireworkFx; g.fireworkFx = function (...a) { c++; return f.apply(this, a); }; for (let i = 0; i < n; i++) { K.update(0.05); g.updateFireworks(0.05); g.particles.update(0.05, w); } g.fireworkFx = f; return c; };
      g.mobs.add('villager', o.ox + 3, o.oy + 1, o.oz + 9); g.carts.placeOn({ x: o.ox - 2, y: o.oy + 1, z: o.oz + 14 }, 'tranvia', { x: 1, z: 0 }); g.carts.update(0.02);
      g.setDecor('nochevieja'); llena(); out.piezas = [...K.tiles.values()].reduce((q, t) => q + (t.mesh ? t.mesh.geometry.attributes.position.count : 0), 0); out.dentro = dentro(); out.gorro = g.mobs.list.some((m) => m.head && K.extra.has(m.head)); out.tren = K.extra.has(g.carts.list[0].mesh); out.finito = [...K.tiles.values()].every((t) => !t.mesh || t.mesh.geometry.attributes.position.array.every(Number.isFinite)); out.estacion = Seasons.current(g.time);
      g.playing = true; NEWYEAR.next = 999; out.noche = lanza(600); g.time.mode = 'dia'; out.dia = lanza(400);
      NEWYEAR.stop(); const oye = [], T = g.toast, S = Sound.bell; g.toast = (m) => oye.push(m); let camp = 0; Sound.bell = () => camp++; g.time.mode = 'ciclo'; g.time.t = 0.7499; K.update(0.02); g.time.t = 0.7501; K.update(0.02); out.empieza = !!NEWYEAR.party; const antesN = g.particles.n; for (let i = 0; i < 360; i++) K.update(0.05); out.anyo = g.particles.n - antesN; out.traca = lanza(300); out.camp = camp; out.dice = oye[oye.length - 1]; for (let i = 0; i < 500; i++) { K.update(0.05); g.updateFireworks(0.05); } out.acaba = !NEWYEAR.party; NEWYEAR.year = 2000; K.update(0.02); out.deVerdad = NEWYEAR.party && NEWYEAR.party.year === new Date().getFullYear(); g.toast = T; Sound.bell = S;
      out.igual = suma() === antes; g.setDecor('ninguna'); K.update(0.02); out.quita = !K.tiles.size && !K.extra.size && !NEWYEAR.party && !NEWYEAR.glow; g.playing = false; return out; })()`);
    comp('Año Nuevo: adorna, fuegos solo de noche, doce campanadas y el año en el cielo, no toca ni un bloque y se quita', r.piezas > 1500 && r.dentro > 500 && r.gorro && r.tren && r.finito && r.estacion === 'invierno' && r.noche >= 3 && r.noche < 15 && r.dia === 0 && r.empieza && r.camp === 12 && r.anyo > 150 && r.traca > 15 && /^¡Feliz 20/.test(r.dice) && r.acaba && r.deVerdad && r.igual && r.quita, r);
  },

  // Carnaval: adornos, la sardina (también de día), y que no toca nada y se quita.
  async carnaval(J) {
    const r = await J.ev(`(async () => { await escena(); const w = g.world, suma = () => { let h = 0; for (let i = 0; i < w.data.length; i++) h = (Math.imul(h, 31) + w.data[i]) | 0; return h; }, out = {}, antes = suma(); g.mobs.add('villager', o.ox + 3, o.oy + 1, o.oz + 9); g.carts.placeOn({ x: o.ox - 2, y: o.oy + 1, z: o.oz + 14 }, 'tranvia', { x: 1, z: 0 }); g.carts.update(0.02);
      g.setDecor('carnaval'); llena(); out.piezas = [...K.tiles.values()].reduce((q, t) => q + (t.mesh ? t.mesh.geometry.attributes.position.count : 0), 0); out.dentro = dentro(); out.gorro = g.mobs.list.some((m) => m.head && K.extra.has(m.head)); out.tren = K.extra.has(g.carts.list[0].mesh); out.finito = [...K.tiles.values()].every((t) => !t.mesh || t.mesh.geometry.attributes.position.array.every(Number.isFinite)); out.estacion = Seasons.current(g.time);
      g.playing = true; let toca = 0; const S = Sound.samba; Sound.samba = () => toca++; const n0 = g.particles.n; K.skyT = 0.01; K.update(0.02); K.update(0.02); out.pasa = !!K.sleigh; for (let i = 0; i < 750; i++) K.update(0.05); out.seVa = !K.sleigh; out.toca = toca; out.confeti = g.particles.n > n0; Sound.samba = S; Sound.samba(1); g.playing = false;
      out.igual = suma() === antes; g.setDecor('ninguna'); K.update(0.02); out.quita = !K.tiles.size && !K.extra.size && !K.sleigh; return out; })()`);
    comp('Carnaval: adorna, pasa la sardina con sus tambores (también de día), no toca ni un bloque y se quita', r.piezas > 1500 && r.dentro > 500 && r.gorro && r.tren && r.finito && r.estacion === 'primavera' && r.pasa && r.seVa && r.toca > 50 && r.confeti && r.igual && r.quita, r);
  },

  // Fases de la luna, eclipses y estrellas fugaces.
  async astros(J) {
    const r = await J.ev(`(async () => { await escena('noche'); g.setDecor('ninguna'); g.weather.mode = 'despejado'; g.weather.intensity = 0; const T = g.time, out = {}, dichos = [], toast = g.toast; g.toast = (m) => dichos.push(m); const ve = (day, t) => { T.mode = 'ciclo'; T.day = day; T.t = t; g.updateEnvironment(0.02, g.camera.position); return g.skyState(); };
      out.fases = [0, 1, 4, 7, 8, 12].map((d) => ve(d, 0.8).phase); g.playing = true; g.player.pos.y += 20; const alto = { x: g.camera.position.x, y: o.oy + 40, z: g.camera.position.z };
      const normal = ve(3, 0.15), tapa = ve(4, 0.15); g.updateEnvironment(0.02, alto); out.sol = [+normal.light.g.toFixed(2), +tapa.light.g.toFixed(2), +tapa.starAlpha.toFixed(2)]; out.antes = ve(4, 0.11).cover; out.luego = ve(4, 0.19).cover; out.parte = +ve(4, 0.133).cover.toFixed(2); out.otro = ve(12, 0.15).cover; const L = ve(8, 0.65); out.luna = [L.red, L.phase, ve(0, 0.65).red]; ve(8, 0.65); g.updateEnvironment(0.02, alto); out.avisa = dichos.filter((m) => /eclipse/.test(m)).length;
      CONFIG.time.eclipses = 'diario'; out.diario = [ve(1, 0.15).cover, ve(1, 0.65).red]; CONFIG.time.eclipses = 'nunca'; out.nunca = [ve(4, 0.15).cover, ve(8, 0.65).red]; CONFIG.time.eclipses = 'veces'; T.day = 4; T.mode = 'dia'; out.fijo = g.skyState().cover; let raiz = g.env.sky; while (raiz.parent) raiz = raiz.parent; out.cielo = raiz === g.scene && g.env.sky.visible;
      const S = g.shooting, cuenta = (t, dia) => { ve(dia, t); const st = g.skyState(), f = S.launch; let n = 0; S.launch = function () { n++; return f.call(this); }; S.wait = 0; for (let i = 0; i < 1200; i++) S.update(0.05, st, alto); delete S.launch; return n; }; let si = 0, no = 0; while (!ShootingStars.shower(si)) si++; while (ShootingStars.shower(no) || no % 16 === 8) no++;
      out.fugaces = cuenta(0.8, no); out.lluvia = cuenta(0.8, si); out.dia = cuenta(0.3, no); let c = 0; for (let i = 0; i < 600; i++) if (ShootingStars.shower(i)) c++; out.noches = c; g.toast = toast; g.playing = false; return out; })()`);
    comp('luna: ocho fases; eclipses: el de sol oscurece y saca las estrellas, el de luna la pone roja, en su día y a su hora, y se avisan', r.fases.join() === '0,1,4,7,0,4' && r.sol[1] < r.sol[0] * 0.4 && r.sol[2] > 0.7 && !r.antes && !r.luego && r.parte > 0.3 && r.parte < 0.8 && !r.otro && r.luna[0] === 1 && r.luna[1] === 0 && !r.luna[2] && r.avisa === 2 && r.cielo && r.diario.join() === '1,1' && r.nunca.join() === '0,0' && !r.fijo, r);
    comp('estrellas fugaces: alguna por minuto de noche, muchas en la lluvia de estrellas, de día ninguna', r.fugaces >= 1 && r.fugaces < 9 && r.lluvia > 15 && r.dia === 0 && r.noches > 60 && r.noches < 140, r);
  },

  fotosCarnaval: (J) => fotosModo(J, 'carnaval'),
  async fotosAstros(J) {
    if (!fotos) return;
    fs.mkdirSync(fotos, { recursive: true });
    await J.ev("(async () => { await escena('noche'); CONFIG.graphics.clouds = 'ninguna'; g.time.season = 'verano'; g.time.decor = 'ninguna'; g.weather.mode = 'despejado'; g.time.mode = 'ciclo'; return 0; })()");
    const foto = async (n, day, t, extra = '') => { await J.ev(`(() => { g.time.day = ${day}; g.time.t = ${t}; const a = ${t} * Math.PI * 2, s = Math.sin(a) < 0 ? -1 : 1, e = [o.ox + 2, o.oy + 3, o.oz + 24], v = [Math.cos(a) * s, Math.sin(a) * s - 0.12, -0.12]; g.captureView(e, [e[0] + v[0] * 50, e[1] + v[1] * 50, e[2] + v[2] * 50]); ${extra} return 0; })()`); await J.fotogramas(4); await J.captura(path.join(fotos, 'astros-' + n + '.png')); };
    await foto('sol-parcial', 4, 0.138); await foto('sol-total', 4, 0.15); await foto('luna-roja', 8, 0.65); for (const d of [0, 1, 2, 3, 4, 6]) await foto('fase' + d, d, 0.6);
    await J.ev('(g.time.t = 0.75, g.captureView([o.ox + 9, o.oy + 3, o.oz + 24], [o.ox, o.oy + 14, o.oz]), 0)'); await J.fotogramas(4);
    await foto('fugaces', 4, 0.75, 'g.captureView([o.ox + 9, o.oy + 3, o.oz + 24], [o.ox, o.oy + 14, o.oz]); g.updateEnvironment(0.01, g.camera.position); for (let i = 0; i < 4; i++) { const s = g.shooting.launch(true); s.t = s.life * 0.45; g.shooting.draw(s); } g.shooting.update = () => {};');
  },

  // Auroras (solo en las noches despejadas de invierno) y rayos con consecuencias (apagados, no tocan nada).
  async cielo(J) {
    const a = await J.ev(`(async () => { await escena('noche'); g.setDecor('ninguna'); const ve = (s, m, f) => { g.time.season = s; g.time.mode = m; if (f) f(); g.updateEnvironment(0.02, g.camera.position); return +g.aurora.k.toFixed(2); }, W = g.weather; W.mode = 'despejado'; W.intensity = 0; const out = { invierno: ve('invierno', 'noche'), verano: ve('verano', 'noche'), dia: ve('invierno', 'dia') }; W.mode = 'lluvia'; W.raining = true; out.nieva = ve('invierno', 'noche', () => { W.intensity = 1; }); W.mode = 'despejado'; W.raining = false; CONFIG.graphics.aurora = false; out.quitada = ve('invierno', 'noche', () => { W.intensity = 0; }); out.oculta = !g.aurora.group.visible; CONFIG.graphics.aurora = true; g.time.season = 'verano'; return out; })()`);
    comp('auroras: en las noches despejadas de invierno, y nada más; se pueden quitar', a.invierno > 0.4 && !a.verano && !a.dia && !a.nieva && !a.quitada && a.oculta, a);
    const r = await J.ev(`(async () => { await escena('noche'); const w = g.world, W = g.weather, R = Math.random, out = {}, suma = () => { let h = 0; for (let i = 0; i < w.data.length; i++) h = (Math.imul(h, 31) + w.data[i]) | 0; return h; }, cae = () => { W.stormLevel = 1; W.boltTimer = 0; W.updateLightning(0.001, cam); W.stormLevel = 0; const p = W.bolt.mesh.position; return [Math.floor(p.x) - o.ox, Math.round(p.y) - o.oy, Math.floor(p.z) - o.oz]; }, cam = { x: o.ox + 11 - 20, y: o.oy + 3, z: o.oz + 7.5 };
      const llamas = () => { let n = 0; for (let i = 0; i < w.data.length; i++) if (w.data[i] === B.FIRE) n++; return n; }, a0 = suma(); Math.random = () => 0; out.serie = LIGHTNING.on; cae(); out.nada = suma() === a0;
      CONFIG.weather.lightningHits = true; out.arbol = cae(); out.llamas = llamas(); for (let i = 0; i < w.data.length; i++) if (w.data[i] === B.FIRE) w.data[i] = B.AIR; out.limpio = suma() === a0;
      g.setBlock(o.ox + 24, o.oy + 1, o.oz + 7, by('Punta de remate de bronce')); const a1 = suma(); out.punta = cae(); out.protege = suma() === a1; Math.random = R; CONFIG.weather.lightningHits = false; W.clearBolt(); return out; })()`);
    comp('rayos: de serie no tocan nada; con la opción prenden el árbol, salvo que haya una punta de remate cerca', r.serie === false && r.nada && Math.abs(r.arbol[0] - 11) < 4 && Math.abs(r.arbol[2] - 7) < 4 && r.arbol[1] > 5 && r.llamas > 0 && r.limpio && r.punta[0] === 24 && r.punta[2] === 7 && r.protege, r);
  },

  async fotosAurora(J) {
    if (!fotos) return;
    fs.mkdirSync(fotos, { recursive: true });
    await J.ev("(async () => { await escena('noche'); g.time.season = 'invierno'; g.time.decor = 'ninguna'; g.weather.mode = 'despejado'; g.aurora.t = 36; return 0; })()");
    for (const [n, m] of [['norte', [-2, 13, -10]], ['noroeste', [-24, 14, 0]]]) { await J.ev(`(g.captureView([o.ox + 9, o.oy + 3, o.oz + 24], [o.ox + ${m[0]}, o.oy + ${m[1]}, o.oz + ${m[2]}]), 0)`); await J.fotogramas(30); await J.captura(path.join(fotos, 'aurora-' + n + '.png')); }
  },
  async fotosNochevieja(J) {
    await fotosModo(J, 'nochevieja');
    if (!fotos) return;
    await J.ev("(async () => { await escena('noche'); g.time.decor = 'nochevieja'; g.playing = true; llena(); NEWYEAR.next = 999; NEWYEAR.wait = 1e9; g.captureView([o.ox + 9, o.oy + 3, o.oz + 26], [o.ox, o.oy + 14, o.oz]); g.captureStill = false; return 0; })()");
    const foto = async (n, js) => { await J.fotogramas(3); await J.ev('(() => { const w = g.world; ' + js + ' g.updateFireworks = () => {}; K.on.drift = () => {}; g.particles.update = () => {}; NEWYEAR.tick = () => {}; return 0; })()'); await J.fotogramas(4); await J.captura(path.join(fotos, 'nochevieja-' + n + '.png')); await J.ev('(delete g.updateFireworks, delete g.particles.update, NEWYEAR.tick = window.tk, g.particles.n = 0, g.rockets = [], 0)'); };
    await J.ev('(window.tk = NEWYEAR.tick, 0)');
    await foto('fuegos', 'for (let i = 0; i < 9; i++) NEWYEAR.launch(K, 1.7); for (let i = 0; i < 62; i++) { g.updateFireworks(0.05); g.particles.update(0.05, w); }');
    await foto('anyo', 'NEWYEAR.sign(K, 2027); for (let i = 0; i < 50; i++) g.particles.update(0.05, w);');
  },

  // Los rayos de la lluvia, cerca y lejos, sin modo y en Del Revés.
  async fotosTormenta(J) {
    if (!fotos) return;
    fs.mkdirSync(fotos, { recursive: true });
    for (const [h, k] of [['dia', 'ninguna'], ['noche', 'ninguna'], ['noche', 'enves']]) {
      await J.ev(`(async () => { await escena('${h}'); g.time.decor = '${k}'; g.weather.mode = 'tormenta'; g.weather.raining = g.weather.storm = true; g.weather.stormLevel = g.weather.intensity = 1; g.playing = true; llena(); return 0; })()`);
      for (const d of [30, 100]) {
        await J.ev(`(() => { const W = g.weather; g.captureView([o.ox + 9, o.oy + 3, o.oz + 24], [o.ox + 4, o.oy + 14, o.oz]); W.clearBolt(); W.boltTimer = 1e9; W.updateLightning = () => { W.flash = 0.5; }; const a = Math.atan2(-24, -5); W.bolt = new SkyBolt(K, 'lluvia', o.ox + 9 + Math.cos(a) * ${d}, o.oz + 24 + Math.sin(a) * ${d}, o.oy + 3, ${d}, W.boltColor || 0x6f9cff); W.bolt.grow(1, 1); return 0; })()`);
        await J.fotogramas(20); await J.captura(path.join(fotos, 'tormenta-' + k + '-' + h + '-' + d + '.png'));
      }
      await J.ev('(g.weather.clearBolt(), delete g.weather.updateLightning, 0)');
    }
  },

  async fotos(J) {
    if (!fotos) return;
    fs.mkdirSync(fotos, { recursive: true });
    const foto = async (n, p, m) => { await J.ev(`(g.captureView([o.ox + ${p[0]}, o.oy + ${p[1]}, o.oz + ${p[2]}], [o.ox + ${m[0]}, o.oy + ${m[1]}, o.oz + ${m[2]}]), 0)`); await J.fotogramas(40); await J.captura(path.join(fotos, n + '.png')); };
    await J.ev(`(async () => { await escena(); g.time.decor = 'navidad'; g.updateDecorButton(); document.body.classList.remove('photo'); if (g.photoMode) g.togglePhotoMode(); g.showMenu(); return 0; })()`); await J.fotogramas(10); await J.captura(path.join(fotos, 'nav-menu.png'));
    await J.ev('(g.openModsDialog(), 0)'); await J.fotogramas(5); await J.captura(path.join(fotos, 'nav-mods.png')); await J.ev('(g.closeDialog(), g.hideMenu(), g.photoMode || g.togglePhotoMode(), 0)');
    for (const h of ['dia', 'noche']) {
      await J.ev(`(async () => { await escena('${h}'); g.time.decor = 'navidad'; g.playing = true; const m = g.mobs.add('villager', o.ox + 3.5, o.oy + 1, o.oz + 9, Math.PI); g.carts.placeOn({ x: o.ox - 4, y: o.oy + 1, z: o.oz + 14 }, 'tranvia', { x: 1, z: 0 }); g.carts.placeOn({ x: o.ox + 14, y: o.oy + 1, z: o.oz + 14 }, 'vapor', { x: 1, z: 0 }); llena(); return 0; })()`);
      await J.fotogramas(40);
      await foto('nav-casa-' + h, [7, 5, 20], [1, 4, 2]); await foto('nav-abeto-' + h, [15, 4, 13], [11, 4.5, 7]); await foto('nav-puerta-' + h, [2, 3, 10], [1, 2.5, 4]);
      await foto('nav-tren-' + h, [22, 4, 21], [12, 2, 13]);
      await foto('nav-roble-' + h, [-15, 5, 17], [-10, 5, 8]);
      if (h === 'noche') { await J.ev('(K.skyT = 0.01, K.update(0.02), K.sleigh.t = 15, 0)'); await J.fotogramas(3); await J.ev(`(() => { const s = K.sleigh.mesh.position; g.captureView([o.ox + 7, o.oy + 5, o.oz + 24], [s.x, s.y, s.z]); return 0; })()`); await J.fotogramas(3); await J.captura(path.join(fotos, 'nav-trineo.png')); }
    }
  },
};

(async () => {
  await Promise.all((parte ? [parte] : ['adornos', 'mods', 'modos', 'nochevieja', 'carnaval', 'cielo', 'astros', 'trineo', 'submarino', 'coche', 'red', 'redSubmarino', 'redCoche']).map(async (p) => {
    let J;
    try { J = await abrirJuego({ ancho: /^fotos/.test(p) ? 1000 : 480, alto: /^fotos/.test(p) ? 640 : 300 }); await J.ev(AYUDA); await partes[p](J); if (J.errores.length) comp('sin errores en el juego (' + p + ')', false, J.errores.slice(0, 3)); }
    catch (e) { comp(p, false, String(e && e.message || e).slice(0, 900)); } finally { if (J) await J.cerrar(); }
  }));
  console.log(fallos ? fallos + ' MAL' : 'TODO BIEN');
  process.exit(fallos ? 1 : 0);
})();
