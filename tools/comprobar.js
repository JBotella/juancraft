'use strict';

// =====================================================================
//  Comprobación de los bloques y las texturas, sin abrir el juego.
//      node tools\comprobar.js
//  Devuelve 0 si todo está bien y 1 si encuentra algún problema (sirve para un gancho de git).
// =====================================================================

const { nuevoContexto, pintorDePrueba } = require('./contexto');

const problemas = [];
const avisa = (msg) => problemas.push(msg);

// ---------- 1. Que todos los archivos carguen ----------
let C;
try { C = nuevoContexto(); }
catch (e) { console.error('NO CARGA: ' + e.message); process.exit(1); }
console.log('archivos cargados: ' + C.cargados.length + ' (' + C.cargados.join(', ') + ')');

const { ejec } = C;

// ---------- 2. Sitio que queda ----------
const ids = ejec('({ next: NEXT_ID, tope: CUSTOM_BASE, max: MAX_BLOCK_IDS })');
const tiles = ejec('({ next: NEXT_TILE, max: ATLAS_COLS * ATLAS_COLS })');
console.log('identificadores: ' + ids.next + ' usados, ' + (ids.tope - ids.next) + ' libres hasta ' + ids.tope + ' (ahí empiezan los bloques del editor)');
console.log('casillas de textura: ' + tiles.next + ' de ' + tiles.max);
if (ids.next >= ids.tope) avisa('no quedan identificadores libres: los bloques nuevos pisarían los del editor');
if (ids.tope - ids.next < 64) avisa('quedan menos de 64 identificadores libres (' + (ids.tope - ids.next) + ')');
if (tiles.next >= tiles.max) avisa('el atlas de texturas está lleno');

// ---------- 3. Las texturas se pintan sin errores ----------
const { api, pintadas, casilla } = pintorDePrueba();
const lista = ejec('EXTRA_TILES.map((e) => ({ t: e.t, frames: e.frames }))');
const pintores = ejec('EXTRA_TILES');
let malas = 0;
for (let i = 0; i < pintores.length; i++) {
  for (let f = 0; f < lista[i].frames; f++) {
    casilla(lista[i].t + f);
    try { pintores[i].painter(api, lista[i].t + f, f); }
    catch (e) { malas++; if (malas <= 10) avisa('la casilla ' + (lista[i].t + f) + ' falla al pintarse: ' + e.message); }
  }
}
const vacias = lista.filter((e) => !pintadas[e.t]);
console.log('texturas: ' + lista.length + ' pintores, ' + malas + ' con error, ' + vacias.length + ' sin pintar nada');
for (const e of vacias.slice(0, 10)) avisa('la casilla ' + e.t + ' no pinta ningún píxel (saldría transparente)');

// ---------- 4. Cada bloque, por dentro ----------
const informe = ejec(`(function () {
  const malos = [], sueltas = {}, noColocables = {};
  const get = () => B.STONE;                       // mundo de prueba: todo piedra
  const ctxPoner = { n: [0, 1, 0], look: { x: 1, y: 0, z: 0 }, upper: false };
  // Caras y formas de pinchar posibles, para saber si un bloque se puede colocar siquiera.
  const formasDePinchar = [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]
    .flatMap((n) => [{ n, look: { x: 1, y: 0, z: 0 }, upper: false }, { n, look: { x: 0, y: 0, z: 1 }, upper: true }]);
  const sePuedeColocar = (d) => {
    if (!d.place) return true;
    for (const c of formasDePinchar) { let r; try { r = d.place(c); } catch (e) { return true; } if (r !== null && r !== undefined) return true; }
    return false;   // place() dice no siempre: es un objeto que se empuña (un arma), no un bloque
  };
  let n = 0;
  for (let id = 0; id < CUSTOM_BASE; id++) {
    const d = BLOCKS[id];
    if (!d || d.id !== id) continue;               // hueco, o relleno de "bloque desconocido"
    n++;
    const dónde = '[' + id + '] ' + d.name;
    // Texturas: las seis caras tienen que existir.
    if (!Array.isArray(d.tex) || d.tex.length !== 6 || d.tex.some((t) => typeof t !== 'number'))
      malos.push(dónde + ': le faltan caras de textura');
    // Cajas dentro del bloque y sin ejes del revés.
    if (d.shape === 'boxes') {
      if (!Array.isArray(d.boxes) || (!d.boxes.length && !(d.lift && d.lift.open))) malos.push(dónde + ": shape 'boxes' sin cajas");
      else for (const caja of d.boxes) {
        const b = caja.b;
        if (!Array.isArray(b) || b.length !== 6) { malos.push(dónde + ': caja mal formada'); continue; }
        // Ojo: aquí una caja plana (grosor cero) es legal — así se hacen las telas de las
        // banderas — y una caja puede salirse del bloque a propósito (el gallardete mide dos
        // bloques de largo). Solo son fallos los ejes del revés y los valores disparatados.
        for (let i = 0; i < 3; i++) {
          if (b[i] > b[i + 3]) malos.push(dónde + ': caja con el eje ' + 'xyz'[i] + ' del revés -> ' + b.join(','));
          // Las máquinas de asedio ocupan varios bloques a propósito, así que a esas no se les mira.
          // (El chorro del surtidor regulable cae hasta a 3,5 bloques: sus cajas, «jet», pueden llegar a 5.)
          const lim = caja.jet ? 5 : null;
          if (!d.siege && (lim ? b[i] < -lim || b[i + 3] > lim + 1 : b[i] < -2 || b[i + 3] > 3)) malos.push(dónde + ': caja con valores disparatados -> ' + b.join(','));
        }
      }
    }
    // El objeto del inventario tiene que existir.
    if (d.item !== undefined && !BLOCKS[d.item]) malos.push(dónde + ': su item (' + d.item + ') no existe');
    // place, rotate y canStay se ejecutan sin reventar y devuelven algo válido.
    if (d.place) { try { const r = d.place(ctxPoner); if (r !== null && r !== undefined && !BLOCKS[r]) malos.push(dónde + ': place() devuelve un bloque que no existe (' + r + ')'); } catch (e) { malos.push(dónde + ': place() falla -> ' + e.message); } }
    if (d.rotate) { try { const r = d.rotate(id); if (!BLOCKS[r]) malos.push(dónde + ': rotate() devuelve un bloque que no existe (' + r + ')'); } catch (e) { malos.push(dónde + ': rotate() falla -> ' + e.message); } }
    if (d.canStay) { try { d.canStay(get, 8, 8, 8, id); } catch (e) { malos.push(dónde + ': canStay() falla -> ' + e.message); } }
    // Un interruptor (tapas, semáforo...) tiene que volver a su estado: dando la vuelta, en unos pocos clics (dos estados,
    // o más: el surtidor regulable pasa por cuatro potencias).
    if (d.switchTo !== undefined) {
      let k = d.switchTo, n = 0;
      while (BLOCKS[k] && BLOCKS[k] !== d && n < 8) { k = BLOCKS[k].switchTo; n++; }
      if (!BLOCKS[d.switchTo]) malos.push(dónde + ': switchTo (' + d.switchTo + ') no existe');
      else if (BLOCKS[k] !== d) malos.push(dónde + ': el interruptor no vuelve a su estado');
    }
    // Aviso (no es un fallo): pieza no sólida que no dice dónde se apoya. Puede estar bien
    // (un arco, un nervio de bóveda o una puerta de valla abierta van en el aire a propósito),
    // pero si es un adorno que debería caerse, aquí aparece. Se agrupa por nombre.
    if (!d.solid && !d.liquid && !d.plant && d.shape === 'boxes' && !d.canStay
        && !d.siege && !d.ghost && !d.roof && !d.stair && !d.slab && !d.vslab && !d.wire && !d.gate) {
      if (sePuedeColocar(d)) sueltas[d.name] = (sueltas[d.name] || 0) + 1;
      else noColocables[d.name] = true;   // armas y demás: no son bloques que se pongan
    }
  }
  return { n, malos, sueltas: Object.keys(sueltas).sort(), noColocables: Object.keys(noColocables).length };
})()`);
console.log('bloques revisados: ' + informe.n);
for (const m of informe.malos) avisa(m);
if (informe.sueltas.length) {
  console.log('');
  console.log('AVISO: ' + informe.sueltas.length + ' piezas no sólidas sin canStay (pueden quedarse flotando');
  console.log('al quitarles el apoyo; muchas están así a propósito). Repásalas si alguna es un adorno:');
  for (const n of informe.sueltas) console.log('  · ' + n);
  if (informe.noColocables) console.log('(otras ' + informe.noColocables + ' no se cuentan: su place() nunca deja colocarlas, como las armas, que se empuñan)');
}

// ---------- 5. El menú no apunta a bloques que no existen ----------
const menu = ejec(`(function () {
  const malos = [];
  let total = 0;
  for (const t of INVENTORY_TABS) {
    const items = t.items || [];
    for (const id of items) { total++; if (!BLOCKS[id]) malos.push('la pestaña ' + t.name + ' lista un bloque que no existe (' + id + ')'); }
    if (t.groups) for (const g of t.groups) for (const id of g.items) if (!items.includes(id)) malos.push('la pestaña ' + t.name + ' / ' + g.name + ': el bloque ' + id + ' está en el grupo pero no en la pestaña');
  }
  // Y al revés: ningún bloque colocable se queda sin pestaña (así se perdieron los barrotes de hierro, que
  // acabaron en Naturaleza, y las escaleras de asfalto y de parqué, que no salían en ninguna).
  const listed = new Set(INVENTORY_TABS.flatMap((t) => t.items || []));
  for (let id = 1; id < BLOCKS.length; id++) {
    const d = BLOCKS[id];
    if (!d || d.id !== id || listed.has(id) || d.ghost || d.kitPiece || d.hiddenItem || d.name === 'Bloque desconocido' || id === SIEGE_GHOST) continue;
    if (d.item != null && d.item !== id) continue;
    malos.push('el bloque ' + id + ' (' + d.name + ') no está en ninguna pestaña del menú');
  }
  const barrotes = INVENTORY_TABS.find((t) => t.groups && t.groups.some((g) => g.items.includes(B.IRON_BARS)));
  if (barrotes && barrotes.name !== 'Formas') malos.push('los barrotes de hierro están en la pestaña ' + barrotes.name + ', no en Formas');
  return { total, malos, pestañas: INVENTORY_TABS.map((t) => t.name + (t.groups ? '(' + t.groups.length + ')' : '')).join(', ') };
})()`);
console.log('menú: ' + menu.total + ' huecos en ' + menu.pestañas);
for (const m of menu.malos) avisa(m);

// ---------- 6. Ninguna caja lee fuera de su casilla del atlas ----------
// La textura de una caja se toma según su posición dentro del bloque. Una caja que sale del bloque (la base de las
// púas, el brazo que llega a una columna) tiene que correr la textura (o) lo mismo, o lee la casilla de al lado del
// atlas y sale de otro color (morado, en las verjas junto a las columnas).
const fueraDeCasilla = ejec(`(function () {
  const malos = [];
  const mira = (nombre, cajas) => {
    for (const bx of cajas || []) {
      const b = bx.b, o = bx.o || [0, 0, 0], s = bx.s || [1, 1, 1];
      for (let a = 0; a < 3; a++) for (const v of [b[a], b[a + 3]]) {
        const t = (v - o[a]) * s[a];
        if (t < -0.01 || t > 1.01) { malos.push(nombre + ': una caja lee fuera de su textura (' + t.toFixed(2) + ' en el eje ' + 'xyz'[a] + ')'); return; }
      }
    }
  };
  for (let id = 1; id < BLOCKS.length; id++) { const d = BLOCKS[id]; if (d && d.id === id) { mira(d.name, d.boxes); mira(d.name + ' (en la mano)', d.itemBoxes); } }
  // Las piezas que se unen, con una columna a cada lado.
  const postes = [];
  for (let id = 1; id < BLOCKS.length; id++) if (BLOCKS[id] && BLOCKS[id].id === id && postInset(id, 0) !== null) postes.push(id);
  const unen = [];
  for (let id = 1; id < BLOCKS.length; id++) { const d = BLOCKS[id]; if (d && d.id === id && d.shapeFn && (d.connect || d.joinAll)) unen.push(id); }
  for (const P of unen) for (const C of postes) for (let d = 0; d < 4; d++) {
    const [dx, dz] = DIR_XZ[d];
    mira(BLOCKS[P].name + ' junto a ' + BLOCKS[C].name, BLOCKS[P].shapeFn((x, y, z) => (y === 0 && x === dx && z === dz ? C : 0), 0, 0, 0, P, false));
  }
  return { malos: [...new Set(malos)], postes: postes.length, unen: unen.length };
})()`);
console.log('texturas de las cajas: revisadas (' + fueraDeCasilla.unen + ' piezas que se unen, junto a ' + fueraDeCasilla.postes + ' columnas)');
for (const m of fueraDeCasilla.malos.slice(0, 20)) avisa(m);

// ---------- 6. Que ningún bloque cambie de número ----------
// Los mundos guardan números de bloque: si se mete un bloque nuevo en medio de un archivo (y no al final de la última
// versión), todos los de después se corren y los mundos guardados se ven con otros bloques. tools/ids-bloques.json
// guarda el nombre de cada número; los que había deben seguir igual. Los nuevos (al final) se apuntan solos.
{
  const fs = require('fs'), path = require('path'), ref = path.join(__dirname, 'ids-bloques.json');
  const ahora = ejec('BLOCKS.slice(0, NEXT_ID).map((d) => (d ? d.name : null))');
  const antes = fs.existsSync(ref) ? JSON.parse(fs.readFileSync(ref, 'utf8')) : null;
  let mal = 0;
  if (antes) for (let i = 0; i < Math.min(antes.length, ahora.length); i++) if (antes[i] !== ahora[i]) { if (mal++ < 5) avisa('el bloque ' + i + ' era «' + antes[i] + '» y ahora es «' + ahora[i] + '»: algún bloque nuevo se ha metido en medio (debe ir al final de la última versión); los mundos guardados se verían mal'); }
  if (antes && ahora.length < antes.length) { mal++; avisa('hay menos números de bloque que antes (' + ahora.length + ' de ' + antes.length + '): se ha quitado algún bloque'); }
  if (mal > 5) avisa('... y ' + (mal - 5) + ' bloques más cambiados de número');
  if (!mal && (!antes || ahora.length > antes.length)) fs.writeFileSync(ref, JSON.stringify(ahora));
  console.log('números de bloque: ' + (mal ? mal + ' cambiados' : 'los de antes, iguales') + (antes && !mal && ahora.length > antes.length ? ' (' + (ahora.length - antes.length) + ' nuevos, apuntados)' : ''));
}

// ---------- Resultado ----------
console.log('');
if (!problemas.length) { console.log('TODO BIEN'); process.exit(0); }
console.log('PROBLEMAS (' + problemas.length + '):');
for (const p of problemas.slice(0, 40)) console.log('  - ' + p);
if (problemas.length > 40) console.log('  ... y ' + (problemas.length - 40) + ' más');
process.exit(1);
