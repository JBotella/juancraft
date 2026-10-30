'use strict';

// =====================================================================
//  Crea Juancraft.exe: el juego entero en un solo programa que no necesita Node.js instalado.
//  Uso (en esta carpeta):   node build-exe.js
//  Resultado:  dist\Juancraft\   (Juancraft.exe + js\config.js + MANUAL.md)  y  dist\Juancraft.zip
//  Necesita Node.js 20 o más nuevo y conexión a internet la primera vez (descarga postject y rcedit).
// =====================================================================

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { execFileSync } = require('child_process');

const ROOT = __dirname;
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(DIST, 'Juancraft');
const TOOLS = path.join(DIST, '.herramientas');
const EXE = path.join(OUT, 'Juancraft.exe');
const run = (cmd, args, opts) => execFileSync(cmd, args, Object.assign({ stdio: 'inherit', shell: process.platform === 'win32' }, opts));

function step(msg) { console.log('\n> ' + msg); }

// ---------- 1. Archivos del juego que van dentro del .exe ----------
function collect(dir, out = []) {
  for (const f of fs.readdirSync(path.join(ROOT, dir))) {
    const rel = dir ? dir + '/' + f : f;
    const st = fs.statSync(path.join(ROOT, rel));
    if (st.isDirectory()) collect(rel, out);
    else out.push(rel);
  }
  return out;
}

// ---------- Icono: un bloque de hierba dibujado aquí mismo (PNG dentro de un .ico) ----------
function crc32(buf) {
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
function grassIcon() {
  // Textura de 16x16: hierba arriba con flecos, tierra abajo con motas.
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const tex = [];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const f = 0.85 + rnd() * 0.3;
    const grass = y < 3 || (y < 5 && rnd() < 0.5);
    const c = grass ? [95, 159, 53] : [134, 96, 67];
    tex.push(c.map((v) => Math.min(255, Math.round(v * f))));
  }
  const sizes = [256, 48, 32, 16];
  const images = sizes.map((s) => png(s, (x, y) => {
    const m = Math.max(1, Math.round(s / 32)); // borde oscuro
    if (x < m || y < m || x >= s - m || y >= s - m) return [30, 30, 30, 255];
    const t = tex[Math.floor(y * 16 / s) * 16 + Math.floor(x * 16 / s)];
    return [t[0], t[1], t[2], 255];
  }));
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach((img, i) => {
    const e = 6 + i * 16, s = sizes[i];
    head[e] = s >= 256 ? 0 : s; head[e + 1] = s >= 256 ? 0 : s;
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(img.length, e + 8); head.writeUInt32LE(offset, e + 12);
    offset += img.length;
  });
  return Buffer.concat([head, ...images]);
}

// Cambia el .exe a "programa de ventanas" para que no se abra la consola negra.
function setGuiSubsystem(file) {
  const fd = fs.openSync(file, 'r+');
  const b = Buffer.alloc(4);
  fs.readSync(fd, b, 0, 4, 0x3c);
  const pe = b.readUInt32LE(0);
  const sub = Buffer.from([2, 0]); // IMAGE_SUBSYSTEM_WINDOWS_GUI
  fs.writeSync(fd, sub, 0, 2, pe + 4 + 20 + 68);
  fs.closeSync(fd);
}

// ---------- Construcción ----------
const [major] = process.versions.node.split('.').map(Number);
if (major < 20) { console.error('Hace falta Node.js 20 o más nuevo para crear el .exe.'); process.exit(1); }
if (process.platform !== 'win32') { console.error('Este script crea el .exe de Windows; ejecútalo en Windows.'); process.exit(1); }

step('Preparando la carpeta dist\\Juancraft');
fs.rmSync(OUT, { recursive: true, force: true }); // solo la carpeta generada; nunca saves\
fs.mkdirSync(path.join(OUT, 'js'), { recursive: true });
fs.mkdirSync(TOOLS, { recursive: true });

step('Herramientas (postject y rcedit; se descargan la primera vez)');
if (!fs.existsSync(path.join(TOOLS, 'node_modules', 'postject')) || !fs.existsSync(path.join(TOOLS, 'node_modules', 'rcedit'))) {
  if (!fs.existsSync(path.join(TOOLS, 'package.json'))) fs.writeFileSync(path.join(TOOLS, 'package.json'), '{"private":true}');
  run('npm', ['install', '--no-audit', '--no-fund', 'postject@1.0.0-alpha.6', 'rcedit@4.0.1'], { cwd: TOOLS });
}

step('Empaquetando el juego');
const assets = {};
for (const rel of ['index.html', 'MANUAL.md', ...collect('css'), ...collect('js'), ...collect('lib')]) assets[rel] = path.join(ROOT, rel);
const blob = path.join(DIST, 'juancraft.blob');
const seaConfig = path.join(DIST, 'sea-config.json');
fs.writeFileSync(seaConfig, JSON.stringify({ main: path.join(ROOT, 'server.js'), output: blob, disableExperimentalSEAWarning: true, assets }, null, 2));
run(process.execPath, ['--experimental-sea-config', seaConfig], { shell: false });
console.log(`  ${Object.keys(assets).length} archivos dentro del .exe`);

step('Creando Juancraft.exe');
fs.copyFileSync(process.execPath, EXE);
const ico = path.join(DIST, 'juancraft.ico');
fs.writeFileSync(ico, grassIcon());
const rcedit = path.join(TOOLS, 'node_modules', 'rcedit', 'bin', process.arch === 'x64' ? 'rcedit-x64.exe' : 'rcedit.exe');
run(rcedit, [EXE, '--set-icon', ico,
  '--set-version-string', 'FileDescription', 'Juancraft',
  '--set-version-string', 'ProductName', 'Juancraft',
  '--set-version-string', 'OriginalFilename', 'Juancraft.exe',
  '--set-version-string', 'InternalName', 'Juancraft',
  '--set-version-string', 'CompanyName', 'Juancraft',
  '--set-version-string', 'LegalCopyright', ''], { shell: false });
run(process.execPath, [path.join(TOOLS, 'node_modules', 'postject', 'dist', 'cli.js'), EXE, 'NODE_SEA_BLOB', blob,
  '--sentinel-fuse', 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2'], { shell: false });
setGuiSubsystem(EXE);

step('Archivos que acompañan al .exe');
fs.copyFileSync(path.join(ROOT, 'js', 'config.js'), path.join(OUT, 'js', 'config.js'));
fs.copyFileSync(path.join(ROOT, 'MANUAL.md'), path.join(OUT, 'MANUAL.md'));
fs.writeFileSync(path.join(OUT, 'LEEME.txt'), [
  'JUANCRAFT',
  '=========',
  '',
  'Doble clic en Juancraft.exe para jugar. No hace falta instalar nada.',
  'El juego se abre en su propia ventana (usa Chrome o Edge, que ya viene con Windows).',
  'Al cerrar la ventana del juego, el programa termina solo.',
  '',
  'Las partidas se guardan en la carpeta "saves" que se crea junto a Juancraft.exe.',
  'Para copiar el juego a otro PC, copia esta carpeta entera (con "saves" si quieres llevarte las partidas).',
  '',
  'La configuración está en js\\config.js (ábrelo con el Bloc de notas). Si lo borras, se usa la de dentro del .exe.',
  'Instrucciones completas: MANUAL.md',
  '',
  'Si Windows avisa "Windows protegió su PC": pulsa "Más información" y luego "Ejecutar de todas formas".',
  'Sale porque el programa no está firmado digitalmente, no porque tenga nada malo.',
  '',
].join('\r\n'));

step('Comprimiendo en dist\\Juancraft.zip');
const zip = path.join(DIST, 'Juancraft.zip');
fs.rmSync(zip, { force: true });
run('powershell', ['-NoProfile', '-Command', `Compress-Archive -Path '${OUT}' -DestinationPath '${zip}'`], { shell: false });

for (const f of [blob, seaConfig, ico]) fs.rmSync(f, { force: true });
const mb = (f) => (fs.statSync(f).size / 1048576).toFixed(0) + ' MB';
console.log(`\nListo:\n  ${EXE}  (${mb(EXE)})\n  ${zip}  (${mb(zip)})\n`);
