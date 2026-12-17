'use strict';
// Prueba de combinaciones: cada bloque con forma (lo que no es un bloque entero) junto a cada tipo de apoyo, encima,
// debajo y a los lados, y apilado sobre sí mismo encima de una losa. Hay muchas reglas automáticas que se cruzan (lo
// que se apoya en las losas, lo que cuelga, las cosas de pared, las verjas, las farolas...): esto busca los fallos
// que salen al mezclarlas, en todos los bloques y no solo en los de ejemplo.
//
// Comprueba que, en cada combinación:
//  - no hay errores ni bucles (un bloque que, para saber su forma, pregunta a otro que le pregunta a él);
//  - todas las cajas son números normales, con los ejes en orden y la textura dentro de su casilla del atlas;
//  - nada se mete en el bloque de abajo ni en el de arriba (salvo lo que está hecho así a propósito: la base de las púas);
//  - lo que se apoya en el suelo toca la losa de abajo; lo que cuelga, la losa de arriba; y las cosas de pared tocan la
//    columna (o, si son anchas, no se cuelgan de ella).
const { nuevoContexto } = require('./contexto');
const { ejec } = nuevoContexto();

let fallos = 0;
const malos = new Map(); // tipo de fallo -> [ejemplos]
const anota = (tipo, texto) => { if (!malos.has(tipo)) malos.set(tipo, []); malos.get(tipo).push(texto); };
const comp = (q, ok, d) => { if (!ok) fallos++; console.log((ok ? 'OK  ' : 'MAL ') + q + (d !== undefined ? ': ' + d : '')); };

const BLOCKS = ejec('BLOCKS'), B = ejec('B'), DIR_XZ = ejec('DIR_XZ');
const SETTLE = ejec('SETTLE'), HANGING = ejec('HANGING'), WALL_SIDE = ejec('WALL_SIDE'), WIDE = ejec('WIDE_WALL_THINGS');
const id = (n, f) => { const i = BLOCKS.findIndex((d) => d && d.name === n && (!f || f(d))); if (i < 0) throw new Error('no existe ' + n); return i; };
const nombre = (b) => BLOCKS[b].name + ' [' + b + ']';

// Apoyos con los que se prueba.
const SLAB = id('Losa de piedra', (d) => d.slab && !d.slab.top), SLABT = id('Losa de piedra', (d) => d.slab && d.slab.top);
const ESC = id('Escaleras de piedra');
const APOYOS = [['aire', 0], ['piedra', B.STONE], ['losa de abajo', SLAB], ['losa de arriba', SLABT],
  ...[0, 1, 2, 3].map((f) => ['escaleras ' + f, ESC + f]), ['fuste de columna', id('Fuste de columna')], ['muro', B.WALL0],
  ['valla', B.FENCE0], ['cadena', id('Cadena')], ['verja', id('Verja de lanzas de hierro')], ['mesa', id('Mesa de roble')],
  ['poste de verja', id('Poste de verja de hierro')], ['farol colgado', ejec('IRONWORK10.hanging')[0]], ['viga', id('Viga de madera')]];

// Bloques que se prueban: los que tienen forma propia (cajas), sin las piezas fantasma de las máquinas grandes.
const sujetos = [];
for (let b = 1; b < BLOCKS.length; b++) {
  const d = BLOCKS[b];
  if (d && d.id === b && d.shape === 'boxes' && !d.ghost && d.name !== 'Bloque desconocido') sujetos.push(b);
}

const forma = (b, get, x, y, z, choque) => { const d = BLOCKS[b]; return d.shapeFn ? d.shapeFn(get, x, y, z, b, choque) : d.boxes; };
const EPS = 1e-6;

// Revisa unas cajas: números normales, ejes en orden y textura dentro de su casilla. Devuelve un texto si hay fallo.
const revisa = (bs) => {
  if (!Array.isArray(bs)) return 'la forma no es una lista de cajas';
  for (const bx of bs) {
    const b = bx && bx.b;
    if (!b || b.length !== 6 || b.some((v) => !Number.isFinite(v))) return 'una caja con números raros';
    for (let a = 0; a < 3; a++) if (b[a] > b[a + 3] + EPS) return 'una caja con el eje ' + 'xyz'[a] + ' del revés';
    const o = bx.o || [0, 0, 0], s = bx.s || [1, 1, 1];
    for (let a = 0; a < 3; a++) for (const v of [b[a], b[a + 3]]) {
      const t = (v - o[a]) * s[a];
      if (t < -0.01 || t > 1.01) return 'una caja lee fuera de su textura (' + t.toFixed(2) + ' en ' + 'xyz'[a] + ')';
    }
  }
  return null;
};
// Caras que chocan (parpadean): dos cajas del mismo bloque con una cara en el mismo plano, mirando al mismo lado, que se
// pisan, y que se pintarían distinto (otra casilla de textura o la textura corrida de otra manera). La tarjeta gráfica no
// sabe cuál poner delante y va alternando. (Si se pintan igual, no se nota.) Devuelve un texto si hay alguna.
const chocanCaras = (bs) => {
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
    const A = bs[i], Bx = bs[j], a = A.b, b = Bx.b;
    if ((A.m || Bx.m) && JSON.stringify(A.m) !== JSON.stringify(Bx.m)) continue;   // (giradas cada una a su manera, como las traviesas de una curva: sus caras no están en el mismo plano)
    for (let ax = 0; ax < 3; ax++) {
      const u = (ax + 1) % 3, v = (ax + 2) % 3;
      // ¿Se pisan en las otras dos direcciones?
      const du = Math.min(a[u + 3], b[u + 3]) - Math.max(a[u], b[u]), dv = Math.min(a[v + 3], b[v + 3]) - Math.max(a[v], b[v]);
      if (du <= 0.01 || dv <= 0.01) continue;
      for (const side of [0, 3]) {
        if (Math.abs(a[ax + side] - b[ax + side]) > 1e-6) continue;
        // Misma cara, mismo plano: ¿se pintarían igual? (misma casilla y misma textura corrida en las dos direcciones del plano)
        const oa = A.o || [0, 0, 0], ob = Bx.o || [0, 0, 0], sa = A.s || [1, 1, 1], sb = Bx.s || [1, 1, 1];
        const igual = A.t === Bx.t && Math.abs(oa[u] - ob[u]) < 1e-6 && Math.abs(oa[v] - ob[v]) < 1e-6 && sa[u] === sb[u] && sa[v] === sb[v];
        if (!igual) return 'cara ' + (side ? '+' : '-') + 'xyz'[ax] + ' en ' + (a[ax + side] * 16).toFixed(2);
      }
    }
  }
  return null;
};
const vistas = new WeakSet();

// Las de chocar no se dibujan: solo números normales y ejes en orden (pueden medir más de un bloque: las vallas, 1,5).
const revisaChoque = (bs) => { if (!Array.isArray(bs)) return 'la forma de chocar no es una lista'; for (const bx of bs) { const b = bx && bx.b; if (!b || b.length !== 6 || b.some((v) => !Number.isFinite(v))) return 'una caja de chocar con números raros'; for (let a = 0; a < 3; a++) if (b[a] > b[a + 3] + EPS) return 'una caja de chocar del revés'; } return null; };
// ¿Se meten unas cajas (las del bloque) en otras (las del vecino, ya movidas a la posición del bloque)?
const solapa = (as, bs) => {
  for (const { b: a } of as) for (const { b } of bs) {
    const dx = Math.min(a[3], b[3]) - Math.max(a[0], b[0]), dy = Math.min(a[4], b[4]) - Math.max(a[1], b[1]), dz = Math.min(a[5], b[5]) - Math.max(a[2], b[2]);
    if (dx > 0.02 && dy > 0.02 && dz > 0.02) return true;
  }
  return false;
};
const mueve = (bs, dy) => bs.map(({ b }) => ({ b: [b[0], b[1] + dy, b[2], b[3], b[4] + dy, b[5]] }));
const bajo = (bs) => Math.min(...bs.map(({ b }) => b[1])), alto = (bs) => Math.max(...bs.map(({ b }) => b[4]));
const cajasDe = (b, get, x, y, z) => { const d = BLOCKS[b]; if (!b || !d.solid && !d.boxes) return []; if (d.shape === 'cube') return [{ b: [0, 0, 0, 1, 1, 1] }]; return forma(b, get, x, y, z, false) || []; };

let combinaciones = 0;
const t0 = Date.now();
for (const S of sujetos) {
  const d = BLOCKS[S];
  // Hecho así a propósito: piezas cuyas cajas ya salen de su bloque (la base de las púas, que baja a tapar el escalón
  // del muro; lo que se acerca a una columna...). En esas no se mira si se meten en el vecino.
  const saleDeSuyo = (d.boxes || []).some(({ b }) => b[1] < -0.001 || b[4] > 1.001);
  for (const [pn, P] of APOYOS) {
    for (const [donde, dx, dy, dz] of [['encima de', 0, -1, 0], ['debajo de', 0, 1, 0], ['junto a (x+)', 1, 0, 0], ['junto a (z-)', 0, 0, -1]]) {
      const cells = { ['0,0,0']: S, [dx + ',' + dy + ',' + dz]: P };
      const get = (x, y, z) => cells[x + ',' + y + ',' + z] || 0;
      combinaciones++;
      let bs, bc;
      try { bs = forma(S, get, 0, 0, 0, false); bc = forma(S, get, 0, 0, 0, true); } catch (e) {
        anota(e instanceof RangeError ? 'bucle (pila desbordada)' : 'error', nombre(S) + ' ' + donde + ' ' + pn + ': ' + e.message.slice(0, 80));
        continue;
      }
      const r = revisa(bs) || (bc && revisaChoque(bc));
      if (!r && Array.isArray(bs) && !vistas.has(bs)) { vistas.add(bs); const z = chocanCaras(bs); if (z) anota('caras que chocan (parpadeo)', nombre(S) + ' ' + donde + ' ' + pn + ': ' + z); }
      if (r) { anota('cajas mal', nombre(S) + ' ' + donde + ' ' + pn + ': ' + r); continue; }
      if (!saleDeSuyo && dy !== 0 && P && BLOCKS[P].solid) {
        let pb;
        try { pb = mueve(cajasDe(P, get, dx, dy, dz), dy); } catch (e) { anota('error', 'forma de ' + pn + ' junto a ' + nombre(S) + ': ' + e.message.slice(0, 80)); continue; }
        if (solapa(bs, pb)) anota('se mete en el vecino', nombre(S) + ' ' + donde + ' ' + pn);
      }
    }
  }
  // Apilado sobre sí mismo, tres, encima de una losa de abajo (bucles y cadenas largas).
  {
    const cells = { '0,0,0': SLAB, '0,1,0': S, '0,2,0': S, '0,3,0': S };
    const get = (x, y, z) => cells[x + ',' + y + ',' + z] || 0;
    combinaciones++;
    try { for (const y of [1, 2, 3]) { const r = revisa(forma(S, get, 0, y, 0, false)); if (r) { anota('cajas mal', nombre(S) + ' apilado (' + y + '): ' + r); break; } } } catch (e) {
      anota(e instanceof RangeError ? 'bucle (pila desbordada)' : 'error', nombre(S) + ' apilado sobre una losa: ' + e.message.slice(0, 80));
    }
  }
  // Reglas automáticas, en todos los bloques a los que se aplican.
  try {
    if (SETTLE.has(S)) {
      const g = (x, y, z) => (x === 0 && y === -1 && z === 0 ? SLAB : 0);
      // (Sin el chorro de los surtidores: cae donde haya agua o suelo, que aquí no hay.)
      const sinChorro = (bs) => bs.filter((x) => !x.jet);
      const lo = bajo(sinChorro(forma(S, g, 0, 0, 0, false))), lo0 = bajo(sinChorro(d.boxes));
      if (Math.abs(lo - (lo0 - 0.5)) > EPS) anota('no toca la losa de abajo', nombre(S) + ': empieza en ' + (lo * 16).toFixed(1));
    }
    if (HANGING.has(S)) {
      const g = (x, y, z) => (x === 0 && y === 1 && z === 0 ? SLABT : 0);
      const hi = alto(forma(S, g, 0, 0, 0, false)), hi0 = alto(d.boxes);
      if (Math.abs(hi - (hi0 + 0.5)) > EPS) anota('no toca la losa de arriba', nombre(S) + ': llega a ' + (hi * 16).toFixed(1));
    }
    if (WALL_SIDE.has(S)) {
      const [ex, ez] = DIR_XZ[WALL_SIDE.get(S)], F = id('Fuste de columna');
      const g = (x, y, z) => (x === ex && y === 0 && z === ez ? F : 0);
      const sostiene = d.canStay(g, 0, 0, 0, S);
      if (WIDE.has(S) && sostiene) anota('cosa ancha colgada de una columna', nombre(S));
      if (!WIDE.has(S)) {
        if (!sostiene) anota('cosa estrecha que no se cuelga de una columna', nombre(S));
        const b0 = d.boxes[0].b, b1 = forma(S, g, 0, 0, 0, false)[0].b;
        const avance = ((b1[0] - b0[0]) * ex + (b1[2] - b0[2]) * ez) * 16;
        if (Math.abs(avance - 3) > 0.01) anota('cosa de pared que no toca la columna', nombre(S) + ': se acerca ' + avance.toFixed(2));
      }
    }
  } catch (e) { anota('error', nombre(S) + ' (reglas): ' + e.message.slice(0, 80)); }
}

console.log('Bloques probados: ' + sujetos.length + ', combinaciones: ' + combinaciones + ' (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');
console.log('Se apoyan en el suelo: ' + SETTLE.size + ', cuelgan: ' + HANGING.size + ', van en la pared: ' + WALL_SIDE.size);
const TIPOS = ['bucle (pila desbordada)', 'error', 'cajas mal', 'caras que chocan (parpadeo)', 'se mete en el vecino', 'no toca la losa de abajo', 'no toca la losa de arriba',
  'cosa ancha colgada de una columna', 'cosa estrecha que no se cuelga de una columna', 'cosa de pared que no toca la columna'];
if (process.env.DETALLE) for (const [t, l] of malos) { const porNombre = new Map(); for (const e of l) { const k = e.replace(/ [d+]/, '').split(' (')[0]; porNombre.set(k, (porNombre.get(k) || 0) + 1); } console.log('--- ' + t + ': ' + [...porNombre].slice(0, 60).map(([k, n]) => k + ' x' + n).join(' | ')); }
for (const t of TIPOS) {
  const l = malos.get(t) || [];
  comp(t === 'bucle (pila desbordada)' ? 'ningún bucle' : t === 'error' ? 'ningún error' : 'ningún caso de «' + t + '»', l.length === 0, l.length ? l.length + ', por ejemplo: ' + l.slice(0, 4).join(' / ') : undefined);
}
for (const t of malos.keys()) if (!TIPOS.includes(t)) comp('otro fallo: ' + t, false, malos.get(t).slice(0, 4).join(' / '));

console.log(fallos ? '\n' + fallos + ' FALLOS' : '\nTODO BIEN');
process.exit(fallos ? 1 : 0);
