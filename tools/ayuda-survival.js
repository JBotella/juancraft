// Lo que usan dentro del juego probar-survival.js y probar-expansion.js: un suelo de piedra a media altura y atajos para las pruebas.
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
  // Monstruos: solo los que ponga cada prueba. ms(seg, cada): el tiempo pasa para ellos, los vecinos y las flechas.
  g.monsters.auto = false; window.M = g.monsters; window.ms = (seg, cada) => { for (let t = 0; t < seg; t += 0.05) { g.villagers.update(0.05); g.mobs.update(0.05, W, P, () => 1); M.update(0.05); g.siege.update(0.05); for (const k in S.cool) S.cool[k] -= 0.05; if (cada && cada() === false) break; } };
  return 0; })()`;
module.exports = { AYUDA };
