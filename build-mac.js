'use strict';

// =====================================================================
//  Crea Juancraft.app para Mac: el juego entero en una aplicación que no necesita instalar nada.
//  Uso (en esta carpeta):   node build-mac.js        (o doble clic en crear-app-mac.bat)
//  Resultado:  dist\Juancraft-Mac\Juancraft.app  y  dist\Juancraft-Mac.zip  (el zip es lo que se lleva al Mac)
//  Se puede crear desde Windows. Necesita Node.js 20 o más nuevo y conexión a internet la primera vez
//  (descarga el Node.js oficial para Mac, que va dentro de la aplicación).
//
//  Cómo es por dentro:
//    Juancraft.app/Contents/MacOS/Juancraft     arranque (un script): elige el Node de su chip y abre el juego
//    Juancraft.app/Contents/Resources/node-arm64   Node.js para Mac con chip Apple (M1, M2...)
//    Juancraft.app/Contents/Resources/node-x64     Node.js para Mac con Intel
//    Juancraft.app/Contents/Resources/juego/       el juego y server.js
//  Los binarios de Node van tal cual vienen de nodejs.org, firmados por Node.js: no se modifican, así que no
//  hace falta volver a firmarlos (para eso harían falta las herramientas de Apple, que solo hay en un Mac).
//  Las partidas se guardan en Documentos/Juancraft (fuera de la aplicación, que en Mac no se puede escribir).
// =====================================================================

const fs = require('fs');
const path = require('path');
const { step, officialNode, grassPng, writeZip } = require('./build-comun');

const ROOT = __dirname;
const DIST = path.join(ROOT, 'dist');
const TOOLS = path.join(DIST, '.herramientas');
const OUT = path.join(DIST, 'Juancraft-Mac');
const APP = path.join(OUT, 'Juancraft.app');
const ZIP = path.join(DIST, 'Juancraft-Mac.zip');
// La misma versión de Node con la que se prueba el juego aquí.
const NODE_VERSION = process.version;
const ARCHS = ['arm64', 'x64'];

// ---------- Icono .icns: el bloque de hierba, con el margen que llevan los iconos de Mac ----------
function grassIcns() {
  const entries = [['ic07', 128], ['ic08', 256], ['ic09', 512], ['ic10', 1024]].map(([tag, size]) => {
    const data = grassPng(size, 0.1), head = Buffer.alloc(8);
    head.write(tag, 0, 'ascii'); head.writeUInt32BE(data.length + 8, 4);
    return Buffer.concat([head, data]);
  });
  const body = Buffer.concat(entries), head = Buffer.alloc(8);
  head.write('icns', 0, 'ascii'); head.writeUInt32BE(body.length + 8, 4);
  return Buffer.concat([head, body]);
}

// ---------- Arranque de la aplicación (Contents/MacOS/Juancraft) ----------
const LAUNCHER = `#!/bin/bash
# Arranque de Juancraft.app: elige el Node.js de este Mac y abre el juego en su propia ventana.
RES="$(cd "$(dirname "$0")/../Resources" && pwd)"
if [ "$(uname -m)" = "arm64" ]; then NODE="$RES/node-arm64"; else NODE="$RES/node-x64"; fi

# Partidas y configuración: en Documentos/Juancraft (dentro de la aplicación no se puede escribir).
DATA="$HOME/Documents/Juancraft"
mkdir -p "$DATA/saves"
[ -f "$DATA/config.js" ] || cp "$RES/juego/js/config.js" "$DATA/config.js"
[ -f "$DATA/MANUAL.md" ] || cp "$RES/juego/MANUAL.md" "$DATA/MANUAL.md"
export SAVES_DIR="$DATA/saves"
export JUANCRAFT_CONFIG="$DATA/config.js"

# Lo que escribe el servidor (por si algo falla) va a Documentos/Juancraft/registro.txt.
exec "$NODE" "$RES/juego/server.js" --app --latido >"$DATA/registro.txt" 2>&1
`;

const INFO_PLIST = (version) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>Juancraft</string>
  <key>CFBundleDisplayName</key><string>Juancraft</string>
  <key>CFBundleIdentifier</key><string>local.juancraft.juego</string>
  <key>CFBundleExecutable</key><string>Juancraft</string>
  <key>CFBundleIconFile</key><string>juancraft</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>${version}</string>
  <key>CFBundleVersion</key><string>${version}</string>
  <key>LSMinimumSystemVersion</key><string>11.0</string>
  <key>LSUIElement</key><false/>
  <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>
`;

const LEEME = `JUANCRAFT PARA MAC
==================

1. Descomprime Juancraft-Mac.zip (doble clic) y arrastra Juancraft.app a la carpeta Aplicaciones.
2. Doble clic en Juancraft. El juego se abre en su propia ventana (usa Google Chrome, Microsoft Edge,
   Brave o Chromium; si no tienes ninguno, se abre en Safari).
3. Para salir, cierra la ventana del juego: el programa se para solo a los pocos segundos.

LA PRIMERA VEZ, el Mac avisa de que no puede comprobar quién ha hecho la aplicación (no está firmada
por Apple; no tiene nada malo). Para abrirla:
  - macOS 15 (Sequoia) o más nuevo: intenta abrirla, pulsa "Aceptar" en el aviso, ve a
    Ajustes del Sistema > Privacidad y seguridad, baja hasta abajo y pulsa "Abrir igualmente".
  - macOS 14 o más antiguo: clic derecho (o Control + clic) sobre Juancraft > Abrir > Abrir.
  Solo hace falta la primera vez.
  Si dice que "está dañada", abre la app Terminal y escribe (con el espacio del final):
      xattr -cr /Applications/Juancraft.app
  y pulsa Intro. Después ya abre normalmente.

TUS PARTIDAS se guardan en Documentos/Juancraft/saves. Para hacer una copia, copia esa carpeta.
La configuración está en Documentos/Juancraft/config.js (se abre con TextEdit). Si la borras, se crea de nuevo.
Si algo falla, en Documentos/Juancraft/registro.txt está lo que ha pasado.
Instrucciones completas del juego: Documentos/Juancraft/MANUAL.md

Funciona en Macs con chip Apple (M1, M2, M3...) y con Intel, con macOS 11 o más nuevo.
`;

// ---------- Construcción ----------
(async () => {
  const [major] = process.versions.node.split('.').map(Number);
  if (major < 20) { console.error('Hace falta Node.js 20 o más nuevo para crear la aplicación de Mac.'); process.exit(1); }
  step('Node.js ' + NODE_VERSION + ' para Mac (se descarga la primera vez y se comprueba con la suma oficial)');
  const bins = {};
  for (const arch of ARCHS) {
    bins[arch] = await officialNode(TOOLS, NODE_VERSION, 'darwin-' + arch);
    console.log(`  ${arch}: ${(bins[arch].length / 1048576).toFixed(0)} MB`);
  }

  step('Preparando dist\\Juancraft-Mac\\Juancraft.app');
  fs.rmSync(OUT, { recursive: true, force: true }); // solo la carpeta generada; nunca saves\
  const res = path.join(APP, 'Contents', 'Resources'), game = path.join(res, 'juego');
  fs.mkdirSync(path.join(APP, 'Contents', 'MacOS'), { recursive: true });
  fs.mkdirSync(game, { recursive: true });
  for (const a of ARCHS) fs.writeFileSync(path.join(res, 'node-' + a), bins[a]);
  fs.writeFileSync(path.join(APP, 'Contents', 'MacOS', 'Juancraft'), LAUNCHER);
  fs.writeFileSync(path.join(APP, 'Contents', 'Info.plist'), INFO_PLIST('10.0'));
  fs.writeFileSync(path.join(APP, 'Contents', 'PkgInfo'), 'APPL????');
  fs.writeFileSync(path.join(res, 'juancraft.icns'), grassIcns());
  let n = 0;
  for (const rel of ['index.html', 'MANUAL.md', 'server.js', 'css', 'js', 'lib']) {
    fs.cpSync(path.join(ROOT, rel), path.join(game, rel), { recursive: true });
    n++;
  }
  fs.writeFileSync(path.join(OUT, 'LEEME.txt'), LEEME);
  console.log('  juego, server.js, Node.js para los dos tipos de Mac, icono y arranque');

  step('Comprimiendo en dist\\Juancraft-Mac.zip (con los permisos de Mac)');
  fs.rmSync(ZIP, { force: true });
  const isExec = (rel) => /Contents\/MacOS\/Juancraft$|Contents\/Resources\/node-(arm64|x64)$/.test(rel);
  const count = writeZip(ZIP, OUT, isExec);
  const mb = (f) => (fs.statSync(f).size / 1048576).toFixed(0) + ' MB';
  console.log(`  ${count} archivos y carpetas`);
  console.log(`\nListo:\n  ${APP}\n  ${ZIP}  (${mb(ZIP)})  <- esto es lo que se lleva al Mac\n`);
})().catch((e) => { console.error('\nError: ' + e.message); process.exit(1); });
