'use strict';

// =====================================================================
//  Crea Juancraft para Linux: una carpeta con el juego y su propio Node.js, sin instalar nada.
//  Uso (en esta carpeta):   node build-linux.js        (o doble clic en crear-linux.bat)
//  Resultado:  dist\Juancraft-Linux\  y  dist\Juancraft-Linux.tar.gz  (el .tar.gz es lo que se lleva al Linux)
//  Se puede crear desde Windows. Necesita Node.js 20 o más nuevo y conexión a internet la primera vez
//  (descarga el Node.js oficial para Linux, comprobando que es idéntico al publicado).
//
//  Dentro de la carpeta:
//    Juancraft                 arranque: elige el Node de este ordenador y abre el juego en su propia ventana
//    crear-acceso-directo.sh   pone Juancraft en el menú de aplicaciones y en el escritorio (una vez)
//    programa/                 el juego, server.js, el icono y Node.js (PC normales x64 y ARM de 64 bits)
//    saves/, config.js, registro.txt   se crean al jugar: partidas, configuración y mensajes del servidor
// =====================================================================

const fs = require('fs');
const path = require('path');
const { step, officialNode, grassPng, writeTarGz } = require('./build-comun');

const ROOT = __dirname;
const DIST = path.join(ROOT, 'dist');
const TOOLS = path.join(DIST, '.herramientas');
const OUT = path.join(DIST, 'Juancraft-Linux');
const TGZ = path.join(DIST, 'Juancraft-Linux.tar.gz');
const NODE_VERSION = process.version; // la misma con la que se prueba el juego aquí
const ARCHS = ['x64', 'arm64'];

// ---------- Arranque ----------
const LAUNCHER = `#!/bin/bash
# Arranque de Juancraft para Linux: elige el Node.js de este ordenador y abre el juego en su propia ventana.
DIR="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
case "$(uname -m)" in
  x86_64|amd64) NODE="$DIR/programa/node-x64" ;;
  aarch64|arm64) NODE="$DIR/programa/node-arm64" ;;
  *) echo "Juancraft no tiene versión para este procesador ($(uname -m))."; exit 1 ;;
esac

# Partidas y configuración, en esta misma carpeta (como el .exe de Windows).
mkdir -p "$DIR/saves"
[ -f "$DIR/config.js" ] || cp "$DIR/programa/juego/js/config.js" "$DIR/config.js"
export SAVES_DIR="$DIR/saves"
export JUANCRAFT_CONFIG="$DIR/config.js"

# Desde una terminal se ven los mensajes; con doble clic o desde el menú van a registro.txt.
if [ -t 1 ]; then
  exec "$NODE" "$DIR/programa/juego/server.js" --app --latido
else
  exec "$NODE" "$DIR/programa/juego/server.js" --app --latido >"$DIR/registro.txt" 2>&1
fi
`;

const SHORTCUT = `#!/bin/bash
# Pone Juancraft en el menú de aplicaciones (y en el escritorio, si existe). Basta con hacerlo una vez;
# si mueves la carpeta de Juancraft, vuelve a ejecutarlo.
DIR="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
APPS="\${XDG_DATA_HOME:-$HOME/.local/share}/applications"
mkdir -p "$APPS"
cat > "$APPS/juancraft.desktop" <<FIN
[Desktop Entry]
Type=Application
Name=Juancraft
Comment=Juego de construir con bloques
Exec="$DIR/Juancraft"
Icon=$DIR/programa/juancraft.png
Terminal=false
Categories=Game;
FIN
chmod +x "$APPS/juancraft.desktop"
DESK="$(xdg-user-dir DESKTOP 2>/dev/null || echo "$HOME/Desktop")"
if [ -d "$DESK" ]; then
  cp "$APPS/juancraft.desktop" "$DESK/juancraft.desktop"
  chmod +x "$DESK/juancraft.desktop"
  gio set "$DESK/juancraft.desktop" metadata::trusted true 2>/dev/null
fi
echo "Listo: Juancraft está en el menú de aplicaciones${'$'}( [ -d "$DESK" ] && echo ' y en el escritorio')."
`;

const LEEME = `JUANCRAFT PARA LINUX
====================

1. Descomprime Juancraft-Linux.tar.gz en tu carpeta personal (clic derecho > Extraer aquí, o en una
   terminal:  tar xzf Juancraft-Linux.tar.gz ).
2. Para jugar, abre una terminal en la carpeta Juancraft-Linux y escribe:  ./Juancraft
3. Para tenerlo en el menú de aplicaciones y en el escritorio, ejecuta una vez:  ./crear-acceso-directo.sh
   Después ya se abre como cualquier otro programa. (En el escritorio de GNOME, la primera vez puede
   que haya que hacer clic derecho en el icono > "Permitir ejecutar".)

El juego se abre en su propia ventana con Google Chrome, Chromium, Microsoft Edge o Brave (si no tienes
ninguno, se abre en tu navegador). Al cerrar la ventana, el programa se para solo a los pocos segundos.

TUS PARTIDAS se guardan en la carpeta "saves", dentro de esta misma carpeta. Para hacer una copia, copia
esa carpeta. La configuración está en config.js (se crea la primera vez; se edita con cualquier editor
de texto). Si algo falla, en registro.txt está lo que ha pasado.
Instrucciones completas del juego: programa/juego/MANUAL.md

Funciona en Linux de 64 bits con procesador normal (x86-64) o ARM de 64 bits (por ejemplo, una
Raspberry Pi 4 o 5 con sistema de 64 bits). Necesita una distribución de 2019 o más nueva (Ubuntu 20.04,
Debian 10, Fedora 29 o posteriores).
`;

(async () => {
  const [major] = process.versions.node.split('.').map(Number);
  if (major < 20) { console.error('Hace falta Node.js 20 o más nuevo para crear la versión de Linux.'); process.exit(1); }

  step('Node.js ' + NODE_VERSION + ' para Linux (se descarga la primera vez y se comprueba con la suma oficial)');
  const bins = {};
  for (const arch of ARCHS) {
    bins[arch] = await officialNode(TOOLS, NODE_VERSION, 'linux-' + arch);
    console.log(`  ${arch}: ${(bins[arch].length / 1048576).toFixed(0)} MB`);
  }

  step('Preparando dist\\Juancraft-Linux');
  fs.rmSync(OUT, { recursive: true, force: true }); // solo la carpeta generada; nunca saves\
  const prog = path.join(OUT, 'programa'), game = path.join(prog, 'juego');
  fs.mkdirSync(game, { recursive: true });
  for (const a of ARCHS) fs.writeFileSync(path.join(prog, 'node-' + a), bins[a]);
  for (const rel of ['index.html', 'MANUAL.md', 'server.js', 'css', 'js', 'lib']) fs.cpSync(path.join(ROOT, rel), path.join(game, rel), { recursive: true });
  fs.writeFileSync(path.join(prog, 'juancraft.png'), grassPng(256));
  fs.writeFileSync(path.join(OUT, 'Juancraft'), LAUNCHER);
  fs.writeFileSync(path.join(OUT, 'crear-acceso-directo.sh'), SHORTCUT);
  fs.writeFileSync(path.join(OUT, 'LEEME.txt'), LEEME);
  console.log('  juego, server.js, Node.js para x64 y ARM64, icono, arranque y acceso directo');

  step('Comprimiendo en dist\\Juancraft-Linux.tar.gz (con los permisos de Linux)');
  const isExec = (rel) => /^(Juancraft|crear-acceso-directo\.sh|programa\/node-(x64|arm64))$/.test(rel);
  const count = writeTarGz(TGZ, OUT, 'Juancraft-Linux', isExec);
  const mb = (f) => (fs.statSync(f).size / 1048576).toFixed(0) + ' MB';
  console.log(`  ${count} archivos y carpetas`);
  console.log(`\nListo:\n  ${OUT}\n  ${TGZ}  (${mb(TGZ)})  <- esto es lo que se lleva al Linux\n`);
})().catch((e) => { console.error('\nError: ' + e.message); process.exit(1); });
