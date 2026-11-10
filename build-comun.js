'use strict';

// =====================================================================
//  Piezas comunes de build-mac.js y build-linux.js: descargar el Node.js oficial (comprobando que es
//  idéntico al publicado), sacar el binario del .tar.gz, el icono del bloque de hierba y los
//  compresores que guardan los permisos de Unix (sin el permiso de "ejecutable", ni el Mac ni Linux
//  podrían abrir el juego; el zip de Windows no lo guarda).
// =====================================================================

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

function step(msg) { console.log('\n> ' + msg); }

async function download(url, dest) {
  if (fs.existsSync(dest)) return;
  console.log('  descargando ' + url);
  const r = await fetch(url);
  if (!r.ok) throw new Error('No se pudo descargar ' + url + ' (' + r.status + ')');
  const tmp = dest + '.parcial';
  fs.writeFileSync(tmp, Buffer.from(await r.arrayBuffer()));
  fs.renameSync(tmp, dest);
}

// Descarga node-<versión>-<plataforma>.tar.gz de nodejs.org, comprueba la suma oficial y devuelve bin/node.
async function officialNode(toolsDir, version, platform) {
  fs.mkdirSync(toolsDir, { recursive: true });
  const sumsFile = path.join(toolsDir, `SHASUMS256-${version}.txt`);
  await download(`https://nodejs.org/dist/${version}/SHASUMS256.txt`, sumsFile);
  const name = `node-${version}-${platform}.tar.gz`, file = path.join(toolsDir, name);
  await download(`https://nodejs.org/dist/${version}/${name}`, file);
  const want = (fs.readFileSync(sumsFile, 'utf8').split('\n').find((l) => l.trim().endsWith('  ' + name)) || '').split(' ')[0];
  const got = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  if (!want || got !== want) { fs.rmSync(file, { force: true }); throw new Error(name + ' no coincide con la suma oficial de nodejs.org (se ha borrado; vuelve a ejecutarlo)'); }
  return untarOne(file, '/bin/node');
}

// Lector de .tar sencillo (con nombres largos de pax y GNU): devuelve el contenido del archivo que acaba en "suffix".
function untarOne(tgz, suffix) {
  const tar = zlib.gunzipSync(fs.readFileSync(tgz));
  let p = 0, longName = null;
  while (p + 512 <= tar.length) {
    const h = tar.subarray(p, p + 512);
    if (h.every((b) => b === 0)) break;
    const str = (a, b) => h.toString('utf8', a, b).replace(/\0.*$/s, '');
    let name = str(0, 100);
    const prefix = str(345, 500);
    if (prefix) name = prefix + '/' + name;
    const size = parseInt(str(124, 136).trim() || '0', 8);
    const type = String.fromCharCode(h[156] || 48);
    const data = tar.subarray(p + 512, p + 512 + size);
    p += 512 + Math.ceil(size / 512) * 512;
    if (type === 'x') { const m = /\d+ path=([^\n]+)\n/.exec(data.toString('utf8')); if (m) longName = m[1]; continue; }
    if (type === 'L') { longName = data.toString('utf8').replace(/\0.*$/s, ''); continue; }
    if (longName) { name = longName; longName = null; }
    if ((type === '0' || type === '\0') && name.endsWith(suffix)) return Buffer.from(data);
  }
  throw new Error('No encontré ' + suffix + ' dentro de ' + path.basename(tgz));
}

// ---------- Icono: un bloque de hierba ----------
function crc32(buf) {
  if (zlib.crc32) return zlib.crc32(buf);
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) raw.set(pixel(x, y), y * (size * 4 + 1) + 1 + x * 4);
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
// PNG del bloque de hierba de lado "size", con un margen transparente alrededor (fracción "margin").
function grassPng(size, margin = 0) {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const tex = [];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const f = 0.85 + rnd() * 0.3;
    const grass = y < 3 || (y < 5 && rnd() < 0.5);
    const c = grass ? [95, 159, 53] : [134, 96, 67];
    tex.push(c.map((v) => Math.min(255, Math.round(v * f))));
  }
  const pad = Math.round(size * margin), inner = size - pad * 2, m = Math.max(1, Math.round(inner / 32));
  return png(size, (x, y) => {
    const ix = x - pad, iy = y - pad;
    if (ix < 0 || iy < 0 || ix >= inner || iy >= inner) return [0, 0, 0, 0];
    if (ix < m || iy < m || ix >= inner - m || iy >= inner - m) return [30, 30, 30, 255];
    const t = tex[Math.floor(iy * 16 / inner) * 16 + Math.floor(ix * 16 / inner)];
    return [t[0], t[1], t[2], 255];
  });
}

// ---------- Archivos de una carpeta, para comprimirlos ----------
function listTree(baseDir) {
  const files = [];
  const walk = (rel) => {
    const abs = path.join(baseDir, rel);
    if (fs.statSync(abs).isDirectory()) {
      if (rel) files.push({ rel: rel + '/', dir: true });
      for (const f of fs.readdirSync(abs).sort()) walk(rel ? rel + '/' + f : f);
    } else files.push({ rel, dir: false });
  };
  walk('');
  return files;
}

// Zip con permisos de Unix (lo descomprime bien el Mac). isExec(rutaRelativa) dice qué archivos son ejecutables.
function writeZip(zipFile, baseDir, isExec) {
  const files = listTree(baseDir);
  const fd = fs.openSync(zipFile, 'w');
  let offset = 0;
  const central = [];
  const d = new Date(), dos = { t: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), d: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
  for (const f of files) {
    const name = Buffer.from(f.rel, 'utf8');
    const data = f.dir ? Buffer.alloc(0) : fs.readFileSync(path.join(baseDir, f.rel));
    const comp = f.dir ? data : zlib.deflateRawSync(data, { level: 9 });
    const method = f.dir ? 0 : 8, crc = f.dir ? 0 : crc32(data);
    const mode = f.dir ? 0o40755 : isExec(f.rel) ? 0o100755 : 0o100644;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); // UTF-8
    local.writeUInt16LE(method, 8); local.writeUInt16LE(dos.t, 10); local.writeUInt16LE(dos.d, 12);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26); local.writeUInt16LE(0, 28);
    fs.writeSync(fd, local); fs.writeSync(fd, name); fs.writeSync(fd, comp);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE((3 << 8) | 20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(method, 10); cen.writeUInt16LE(dos.t, 12); cen.writeUInt16LE(dos.d, 14);
    cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(comp.length, 20); cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(name.length, 28); cen.writeUInt32LE(((mode << 16) | (f.dir ? 0x10 : 0)) >>> 0, 38); cen.writeUInt32LE(offset, 42);
    central.push(Buffer.concat([cen, name]));
    offset += 30 + name.length + comp.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length, 8); end.writeUInt16LE(central.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  fs.writeSync(fd, cd); fs.writeSync(fd, end);
  fs.closeSync(fd);
  return files.length;
}

// .tar.gz con permisos de Unix (lo normal en Linux). Las rutas van bajo "rootName/".
function writeTarGz(tgzFile, baseDir, rootName, isExec) {
  const files = [{ rel: '', dir: true }, ...listTree(baseDir)];
  const blocks = [];
  const mtime = Math.floor(Date.now() / 1000);
  for (const f of files) {
    const full = rootName + '/' + f.rel;
    const data = f.dir ? Buffer.alloc(0) : fs.readFileSync(path.join(baseDir, f.rel));
    const h = Buffer.alloc(512);
    let name = full, prefix = '';
    if (Buffer.byteLength(name) > 100) { const cut = full.lastIndexOf('/', full.length - 2); prefix = full.slice(0, cut); name = full.slice(cut + 1); }
    if (Buffer.byteLength(name) > 100 || Buffer.byteLength(prefix) > 155) throw new Error('Ruta demasiado larga para el .tar: ' + full);
    const oct = (v, len) => v.toString(8).padStart(len - 1, '0') + '\0';
    h.write(name, 0, 'utf8');
    h.write(oct(f.dir ? 0o755 : isExec(f.rel) ? 0o755 : 0o644, 8), 100, 'ascii');
    h.write(oct(0, 8), 108, 'ascii'); h.write(oct(0, 8), 116, 'ascii');
    h.write(oct(data.length, 12), 124, 'ascii'); h.write(oct(mtime, 12), 136, 'ascii');
    h.write('        ', 148, 'ascii');
    h.write(f.dir ? '5' : '0', 156, 'ascii');
    h.write('ustar\0', 257, 'ascii'); h.write('00', 263, 'ascii');
    h.write(prefix, 345, 'utf8');
    let sum = 0; for (const b of h) sum += b;
    h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 'ascii');
    blocks.push(h, data, Buffer.alloc((512 - (data.length % 512)) % 512));
  }
  blocks.push(Buffer.alloc(1024));
  fs.writeFileSync(tgzFile, zlib.gzipSync(Buffer.concat(blocks), { level: 9 }));
  return files.length;
}

module.exports = { step, download, officialNode, untarOne, crc32, png, grassPng, writeZip, writeTarGz };
