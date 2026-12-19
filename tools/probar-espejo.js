// Comprueba el espejo de las copias (js/mirror.js) con todos los bloques, sin abrir el juego: reflejar dos veces deja el
// bloque como estaba, y girar y reflejar casan entre sí. Tarda alrededor de un minuto (recorre decenas de miles de bloques).
// Uso: node tools/probar-espejo.js
const { nuevoContexto } = require('./contexto.js');
const { ejec } = nuevoContexto(['mirror.js']);

const r = ejec(`(() => {
  const M = MirrorBlocks, out = { n: 0, doble: {}, giro: {}, pobres: {} };
  const add = (o, i) => { const n = BLOCKS[itemOf(i)].name; (o[n] = o[n] || []).push(i + '->' + M.of(i)); };
  for (let i = 0; i < BLOCKS.length; i++) {
    const d = BLOCKS[i];
    // (Las esculturas se reflejan enteras en flipClip; los objetos que colocan varias piezas no están nunca en el mundo.)
    if (!d || d.sculpt || d.kit || (d.trackKit && itemOf(i) === i)) continue;
    out.n++;
    const m = M.of(i);
    if (!BLOCKS[m]) throw new Error('el reflejo de ' + i + ' no existe: ' + m);
    if (M.of(m) !== i) add(out.doble, i);
    if (d.rotate && rotateBlock(M.of(rotateBlock(i))) !== m) add(out.giro, i);
    if (M.poor(i)) add(out.pobres, i);
  }
  return JSON.stringify(out); })()`);
const o = JSON.parse(r);
// Las que no tienen un reflejo exacto: el de la curva de farola en la mano, y dos muebles con cosas descolocadas encima.
const sabidas = /^(Curva de farola |Caja de verduras$|Generador de vapor$)/;
let fallos = 0;
const comp = (texto, l) => {
  const malas = Object.entries(l).filter(([n]) => !sabidas.test(n));
  console.log((malas.length ? 'MAL ' : 'OK  ') + texto + (malas.length ? ': ' + malas.slice(0, 20).map(([n, v]) => n + ' ' + v[0]).join(' | ') : ''));
  if (malas.length) fallos++;
};
comp('reflejar dos veces deja el bloque como estaba (' + o.n + ' bloques)', o.doble);
comp('girar, reflejar y girar es lo mismo que reflejar', o.giro);
console.log('sin reflejo parecido (se quedan con lo más cercano): ' + (Object.keys(o.pobres).join(', ') || 'ninguna'));
console.log(fallos ? '\n' + fallos + ' FALLOS' : '\nTODO BIEN');
process.exit(fallos ? 1 : 0);
