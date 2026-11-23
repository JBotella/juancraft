'use strict';
// Prueba de los brotes de la versión 10 (js/blocks-v10.js y Trees.fromSapling en js/worldgen.js): que cada uno
// crece en su árbol y que, al crecer en juego, nunca pisa nada construido.
const { nuevoContexto } = require('./contexto');
const { ejec } = nuevoContexto(['worldgen.js']);

let fallos = 0;
const comp = (q, ok, d) => { if (!ok) fallos++; console.log((ok ? 'OK  ' : 'MAL ') + q + (d !== undefined ? ': ' + d : '')); };
const S = ejec('SAPLINGS10'), W = ejec('WOOD'), B = ejec('B'), BLOCKS = ejec('BLOCKS'), Trees = ejec('Trees');

// Mundo de mentira: hierba en y = 10, aire encima; "extra" pone bloques a mano.
function mundo(extra = []) {
  const SX = 40, SY = 40, SZ = 40, m = new Map(extra);
  const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < SX && y < SY && z < SZ;
  const get = (x, y, z) => { const k = x + ',' + y + ',' + z; if (m.has(k)) return m.get(k); if (!inside(x, y, z)) return B.AIR; return y === 10 ? B.GRASS : y < 10 ? B.DIRT : B.AIR; };
  return { get, inside };
}
let seed = 1;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

// 1. Los siete brotes existen, son plantas, están en el menú y piden tierra o hierba debajo.
const tabs = ejec('INVENTORY_TABS'), nat = tabs.find((t) => t.name === 'Naturaleza');
const grupo = nat.groups.find((g) => g.name === 'Troncos y hojas');
for (const [k, id] of Object.entries(S)) {
  const d = BLOCKS[id];
  comp(`${d.name}: planta, en Naturaleza > Troncos y hojas`, d.plant && d.sapling === k && grupo.items.includes(id));
}
const m0 = mundo();
comp('se planta sobre hierba', BLOCKS[S.cherry].canStay(m0.get, 5, 11, 5));
comp('no se planta sobre piedra', !BLOCKS[S.cherry].canStay((x, y, z) => (y === 10 ? B.STONE : B.AIR), 5, 11, 5));

// 2. En campo abierto, cada uno da su árbol: tronco de su madera desde el suelo y hojas de su árbol.
for (const [k, id] of Object.entries(S)) {
  let bien = 0;
  for (let i = 0; i < 20; i++) {
    const { get, inside } = mundo();
    const cells = Trees.fromSapling(k, get, inside, 20, 10, 20, rnd);
    if (!cells) continue;
    const logs = cells.filter((c) => c[3] === W[k].log), leaves = cells.filter((c) => c[3] === W[k].leaves);
    const otras = cells.filter((c) => c[3] !== W[k].log && c[3] !== W[k].leaves);
    const pie = logs.some((c) => c[0] === 20 && c[1] === 11 && c[2] === 20);
    if (logs.length >= 4 && leaves.length >= 8 && !otras.length && pie) bien++;
  }
  comp(`${BLOCKS[id].name} da un ${k} completo`, bien === 20, bien + ' de 20');
}

// 3. Bajo un techo de piedra a 3 bloques: el tronco no cabe y no crece (nada se pisa).
for (const k of Object.keys(S)) {
  const techo = [];
  for (let x = 15; x <= 25; x++) for (let z = 15; z <= 25; z++) techo.push([x + ',' + 14 + ',' + z, B.STONE]);
  const { get, inside } = mundo(techo);
  let crece = 0;
  for (let i = 0; i < 10; i++) if (Trees.fromSapling(k, get, inside, 20, 10, 20, rnd)) crece++;
  comp(`${k} bajo un techo bajo no crece`, crece === 0, crece);
}

// 4. Junto a una pared: si crece, nunca pone nada encima de la pared (las hojas que chocan, no se ponen).
for (const k of Object.keys(S)) {
  const pared = [];
  for (let y = 11; y <= 30; y++) for (let z = 10; z <= 30; z++) pared.push([22 + ',' + y + ',' + z, B.STONE_BRICK]);
  const { get, inside } = mundo(pared);
  let pisa = 0, crece = 0;
  for (let i = 0; i < 30; i++) {
    const cells = Trees.fromSapling(k, get, inside, 20, 10, 20, rnd);
    if (!cells) continue;
    crece++;
    for (const [x, y, z] of cells) if (get(x, y, z) !== B.AIR && !BLOCKS[get(x, y, z)].plant && !/^Hojas/.test(BLOCKS[get(x, y, z)].name)) pisa++;
  }
  comp(`${k} junto a una pared nunca la pisa`, pisa === 0, `${crece} de 30 crecen, ${pisa} bloques pisados`);
}

// 5. En el borde del mundo: nada fuera del mundo, y si el tronco se saldría, no crece.
for (const k of Object.keys(S)) {
  const { get, inside } = mundo();
  let fuera = 0;
  for (let i = 0; i < 20; i++) { const c = Trees.fromSapling(k, get, inside, 0, 10, 0, rnd); if (c) fuera += c.filter(([x, y, z]) => !inside(x, y, z)).length; }
  const alto = Trees.fromSapling(k, get, inside, 20, 36, 20, rnd);
  comp(`${k} en el borde: nada fuera del mundo; sin altura, no crece`, fuera === 0 && alto === null);
}

// 6. Plantas y hojas que haya alrededor no impiden crecer (se sustituyen, como al generar el mundo).
{
  const hierba = [];
  for (let x = 18; x <= 22; x++) for (let z = 18; z <= 22; z++) if (x !== 20 || z !== 20) hierba.push([x + ',' + 11 + ',' + z, B.DANDELION]);
  const { get, inside } = mundo(hierba);
  comp('las flores de alrededor no impiden que crezca', !!Trees.fromSapling('birch', get, inside, 20, 10, 20, rnd));
}

// 7. Macetas: las de siempre siguen con su número, caben las flores nuevas y los brotes, y la caña y el trigo no.
const D = ejec('DECOR2'), potFor = ejec('potFor');
const nombre = (n) => BLOCKS.findIndex((d) => d && d.name === n);
comp('las 7 macetas de siempre conservan su número', D.potPlants.every((p, k) => potFor(p) === D.pot + 1 + k));
for (const n of ['Lavanda', 'Girasol', 'Tulipán rosa', 'Champiñón rojo', 'Helecho grande', 'Arbusto de bayas'])
  comp('en maceta: ' + n, !!potFor(nombre(n)) && BLOCKS[potFor(nombre(n))].name === 'Maceta con ' + n.toLowerCase());
for (const id of Object.values(S)) comp('en maceta: ' + BLOCKS[id].name, !!potFor(id));
for (const n of ['Caña de azúcar', 'Trigo', 'Musgo colgante', 'Hierba alta', 'Juncos']) comp('sin maceta: ' + n, !potFor(nombre(n)));
const lirios = BLOCKS.filter((d) => d && d.name === 'Lirio de los valles' && BLOCKS[d.id] === d).map((d) => d.id);
comp('los dos lirios de los valles tienen cada uno su maceta', lirios.length === 2 && !!potFor(lirios[0]) && !!potFor(lirios[1]) && potFor(lirios[0]) !== potFor(lirios[1]));
const nuevas = ejec('POTS10');
comp('las ' + nuevas.length + ' macetas nuevas usan la maceta vacía como objeto y se pueden vaciar', nuevas.every((id) => BLOCKS[id].item === D.pot && BLOCKS[id].interact === 'pot'));

console.log(fallos ? '\n' + fallos + ' FALLOS' : '\nTODO BIEN');
process.exit(fallos ? 1 : 0);
