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
      if (!Array.isArray(d.boxes) || !d.boxes.length) malos.push(dónde + ": shape 'boxes' sin cajas");
      else for (const caja of d.boxes) {
        const b = caja.b;
        if (!Array.isArray(b) || b.length !== 6) { malos.push(dónde + ': caja mal formada'); continue; }
        // Ojo: aquí una caja plana (grosor cero) es legal — así se hacen las telas de las
        // banderas — y una caja puede salirse del bloque a propósito (el gallardete mide dos
        // bloques de largo). Solo son fallos los ejes del revés y los valores disparatados.
        for (let i = 0; i < 3; i++) {
          if (b[i] > b[i + 3]) malos.push(dónde + ': caja con el eje ' + 'xyz'[i] + ' del revés -> ' + b.join(','));
          // Las máquinas de asedio ocupan varios bloques a propósito, así que a esas no se les mira.
          if (!d.siege && (b[i] < -2 || b[i + 3] > 3)) malos.push(dónde + ': caja con valores disparatados -> ' + b.join(','));
        }
      }
    }
    // El objeto del inventario tiene que existir.
    if (d.item !== undefined && !BLOCKS[d.item]) malos.push(dónde + ': su item (' + d.item + ') no existe');
    // place, rotate y canStay se ejecutan sin reventar y devuelven algo válido.
    if (d.place) { try { const r = d.place(ctxPoner); if (r !== null && r !== undefined && !BLOCKS[r]) malos.push(dónde + ': place() devuelve un bloque que no existe (' + r + ')'); } catch (e) { malos.push(dónde + ': place() falla -> ' + e.message); } }
    if (d.rotate) { try { const r = d.rotate(id); if (!BLOCKS[r]) malos.push(dónde + ': rotate() devuelve un bloque que no existe (' + r + ')'); } catch (e) { malos.push(dónde + ': rotate() falla -> ' + e.message); } }
    if (d.canStay) { try { d.canStay(get, 8, 8, 8, id); } catch (e) { malos.push(dónde + ': canStay() falla -> ' + e.message); } }
    // Un interruptor (tapas, semáforo...) tiene que volver a su estado.
    if (d.switchTo !== undefined) {
      const otro = BLOCKS[d.switchTo];
      if (!otro) malos.push(dónde + ': switchTo (' + d.switchTo + ') no existe');
      else if (BLOCKS[otro.switchTo] !== d) malos.push(dónde + ': el interruptor no vuelve a su estado');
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
  return { total, malos, pestañas: INVENTORY_TABS.map((t) => t.name + (t.groups ? '(' + t.groups.length + ')' : '')).join(', ') };
})()`);
console.log('menú: ' + menu.total + ' huecos en ' + menu.pestañas);
for (const m of menu.malos) avisa(m);

// ---------- Resultado ----------
console.log('');
if (!problemas.length) { console.log('TODO BIEN'); process.exit(0); }
console.log('PROBLEMAS (' + problemas.length + '):');
for (const p of problemas.slice(0, 40)) console.log('  - ' + p);
if (problemas.length > 40) console.log('  ... y ' + (problemas.length - 40) + ' más');
process.exit(1);
