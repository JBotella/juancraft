// Capturas de referencia: saca capturas del juego de verdad de unas escenas fijas, quietas (sin animaciones, partículas
// ni nubes que se muevan: salen siempre igual), y las compara con las guardadas en tools/referencias. Si alguna ha
// cambiado (más de un 0,1 % de sus píxeles, con una diferencia que se note), lo dice y deja, en la carpeta temporal
// (juancraft-comparar), la captura nueva y una imagen con lo que ha cambiado en rojo. Sirve para ver si un cambio en el
// juego ha estropeado sin querer lo que ya estaba bien (parpadeos, colores morados, piezas que desaparecen...).
//
// Uso: node tools/comparar-capturas.js            compara
//      node tools/comparar-capturas.js --guardar  guarda las capturas de ahora como referencia (cuando el cambio es bueno)
//      node tools/comparar-capturas.js barandilla fuegos   solo esas escenas
// Tarda: unos segundos por escena. (Las capturas dependen del equipo: las referencias valen para este.)
const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib');
const { abrirJuego } = require('./navegador.js');
const { capturarEscena } = require('./capturar.js');

const REF = path.join(__dirname, 'referencias'), TMP = path.join(os.tmpdir(), 'juancraft-comparar');
// Las escenas y desde dónde: la vista 1 (en diagonal, desde arriba) y la de cerca.
const ESCENAS = ['barandilla', 'escaleraU', 'formas', 'sierra', 'bancosL', 'fuentes', 'surtidores', 'fuegos', 'adosada', 'verja', 'puertas', 'puertasDobles', 'puertasAnchas', 'portones', 'vidrieras', 'columnas', 'brazosPared'];
const UMBRAL = 32, MAX = 0.001;   // diferencia por canal que cuenta; parte de los píxeles que puede cambiar (las capturas quietas salen idénticas)

// ---------- PNG: leer (8 bits, RGB o RGBA, sin entrelazar: los del navegador) y escribir ----------
function leerPNG(buf) {
  let p = 8, w, h, tipo; const datos = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), t = buf.toString('ascii', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); tipo = d[9]; if (d[8] !== 8 || d[12]) throw new Error('PNG no admitido'); }
    else if (t === 'IDAT') datos.push(d);
    else if (t === 'IEND') break;
    p += 12 + len;
  }
  const bpp = tipo === 6 ? 4 : tipo === 2 ? 3 : 0;
  if (!bpp) throw new Error('PNG no admitido (tipo ' + tipo + ')');
  const raw = zlib.inflateSync(Buffer.concat(datos)), fila = w * bpp, out = Buffer.alloc(w * h * 4), prev = Buffer.alloc(fila), cur = Buffer.alloc(fila);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (fila + 1)], src = raw.subarray(y * (fila + 1) + 1, (y + 1) * (fila + 1));
    for (let i = 0; i < fila; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let v = src[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      cur[i] = v & 255;
    }
    for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) out[(y * w + x) * 4 + k] = cur[x * bpp + k];
    cur.copy(prev);
  }
  return { w, h, px: out };
}
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = (b) => { let c = -1; for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const trozo = (t, d) => { const a = Buffer.from(t), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc(Buffer.concat([a, d]))); return Buffer.concat([l, a, d, c]); };
function escribirPNG(file, w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo('IHDR', ih), trozo('IDAT', zlib.deflateSync(raw)), trozo('IEND', Buffer.alloc(0))]));
}

// Compara dos capturas: qué parte de los píxeles ha cambiado, y la imagen de diferencias (la nueva, apagada, con lo que
// cambia en rojo).
function comparar(a, b) {
  if (a.w !== b.w || a.h !== b.h) return { parte: 1, img: null };
  let n = 0; const img = Buffer.alloc(a.w * a.h * 3);
  for (let i = 0; i < a.w * a.h; i++) {
    const d = Math.max(Math.abs(a.px[i * 4] - b.px[i * 4]), Math.abs(a.px[i * 4 + 1] - b.px[i * 4 + 1]), Math.abs(a.px[i * 4 + 2] - b.px[i * 4 + 2]));
    if (d > UMBRAL) { n++; img[i * 3] = 255; img[i * 3 + 1] = 0; img[i * 3 + 2] = 0; } else for (let k = 0; k < 3; k++) img[i * 3 + k] = b.px[i * 4 + k] * 0.35;
  }
  return { parte: n / (a.w * a.h), img };
}

(async () => {
  const guardar = process.argv.includes('--guardar'), pedidas = process.argv.slice(2).filter((x) => !x.startsWith('--'));
  const escenas = pedidas.length ? pedidas : ESCENAS;
  fs.mkdirSync(TMP, { recursive: true });
  let juego, mal = 0, nuevas = 0;
  try {
    juego = await abrirJuego({ ancho: 640, alto: 400 });
    for (const e of escenas) {
      const hechas = await capturarEscena(juego, e, TMP, { vistas: 1, quieto: true });
      for (const f of hechas) {
        const ref = path.join(REF, path.basename(f));
        if (guardar || !fs.existsSync(ref)) {
          fs.mkdirSync(REF, { recursive: true }); fs.copyFileSync(f, ref); nuevas++;
          console.log((guardar ? 'GUARDADA ' : 'NUEVA    ') + path.basename(f) + (guardar ? '' : ' (no había referencia: queda guardada)'));
          continue;
        }
        const r = comparar(leerPNG(fs.readFileSync(ref)), leerPNG(fs.readFileSync(f)));
        const ok = r.parte <= MAX;
        if (!ok) { mal++; if (r.img) escribirPNG(f.replace(/\.png$/, '-diferencias.png'), 640, 400, r.img); }
        console.log((ok ? 'OK       ' : 'CAMBIADA ') + path.basename(f) + ': ' + (r.parte * 100).toFixed(2) + ' % de los píxeles' + (ok ? '' : ' (ver ' + f.replace(/\.png$/, '-diferencias.png') + ')'));
      }
    }
    if (juego.errores.length) console.log('Errores en el juego:\n  ' + [...new Set(juego.errores)].slice(0, 5).join('\n  '));
  } catch (e) {
    console.error('No se pudo comparar: ' + e.message);
    mal++;
  } finally {
    if (juego) await juego.cerrar();
  }
  console.log(mal ? '\n' + mal + ' CAMBIADAS (si el cambio es bueno: node tools/comparar-capturas.js --guardar)' : '\nTODO BIEN' + (nuevas ? ' (' + nuevas + ' guardadas)' : ''));
  process.exitCode = mal ? 1 : 0;
})();
