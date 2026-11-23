// Saca capturas del juego de verdad (con sus texturas, su luz y sus animaciones) de una escena de bloques, sin abrir
// ninguna ventana: arranca el servidor con una carpeta de partidas temporal (no toca las tuyas), abre el juego en Chrome
// (o Edge) sin ventana con ?captura (tools/navegador.js), le pasa la escena y pone la cámara en varios sitios.
//
// Uso: node tools/capturar.js <escena> [opciones]
//   escena: una de las de tools/dibujar-escena.js (node tools/capturar.js sin nada las lista).
//   --dir=carpeta       dónde dejar las capturas (si no, en la carpeta temporal: juancraft-capturas).
//   --vistas=N          cuántas vistas alrededor (4 de entrada: en diagonal, desde arriba), más una de cerca.
//   --fotogramas=N      además, N capturas seguidas desde la vista de cerca (para ver animaciones)...
//   --cada=ms           ...separadas tanto (200 de entrada).
//   --ancho=, --alto=   tamaño de la imagen (1280 x 800).
//   --noche             de noche (para ver luces).
//   --quieto            sin animaciones, partículas ni nubes que se muevan (siempre igual: tools/comparar-capturas.js).
//   --objetivo=x,y,z    la vista de cerca (y los fotogramas), al centro de ese bloque de la escena...
//   --desde=dx,dy,dz    ...mirando desde esa dirección...
//   --distancia=d       ...a d bloques.
// Escribe las rutas de las capturas.
const os = require('os'), path = require('path'), fs = require('fs');
const { escenas } = require('./dibujar-escena.js');
const { abrirJuego, esperar } = require('./navegador.js');

const arg = (k, def) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : process.argv.includes('--' + k) ? true : def; };

// Vistas de una escena: VISTAS alrededor (en diagonal, desde arriba) y la de cerca. o: dónde quedó su (0, 0, 0).
function vistasDe(cells, o, { vistas = 4, objetivo, desde = '0.35,0.25,-0.55', distancia } = {}) {
  const pts = Object.keys(cells).map((k) => k.split(',').map(Number));
  const lo = [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i]))), hi = [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i])) + 1);
  const c = [(lo[0] + hi[0]) / 2 + o.ox, (lo[1] + hi[1]) / 2 + o.oy, (lo[2] + hi[2]) / 2 + o.oz];
  const r = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), d = Math.max(3, r * 1.3 + 1.5);
  const out = [];
  for (let i = 0; i < vistas; i++) {
    const a = Math.PI / 4 + (i * 2 * Math.PI) / vistas;
    out.push({ nombre: 'vista' + (i + 1), pos: [c[0] + Math.sin(a) * d, c[1] + d * 0.6, c[2] - Math.cos(a) * d], mira: c });
  }
  // La de cerca: a la escena entera o (objetivo) al centro de un bloque de la escena; desde una dirección, a una distancia.
  const num3 = (s) => String(s).split(',').map(Number);
  const obj = objetivo ? num3(objetivo).map((v, i) => v + 0.5 + [o.ox, o.oy, o.oz][i]) : c;
  const dd = num3(desde), largo = Math.hypot(...dd) || 1, dist = distancia !== undefined ? +distancia : d * 0.68;
  out.push({ nombre: 'cerca', pos: obj.map((v, i) => v + (dd[i] / largo) * dist), mira: obj });
  return out;
}

// Monta la escena y saca sus capturas; devuelve las rutas.
async function capturarEscena(juego, nombre, dir, opts = {}) {
  const [cells, , paint] = escenas[nombre]();
  const o = await juego.escena(cells, { time: opts.noche ? 'noche' : 'dia', still: !!opts.quieto });
  // Pintura de las caras (versión 11): [[x, y, z, cara, pintura], ...] en coordenadas de la escena.
  if (paint && paint.length) await juego.ev('__mcrf.applyPaint(' + JSON.stringify(paint.map(([x, y, z, f, p]) => [x + o.ox, y + o.oy, z + o.oz, f, p])) + ', false)');
  fs.mkdirSync(dir, { recursive: true });
  await juego.fotogramas(30);   // que acabe de montarse todo
  const vistas = vistasDe(cells, o, opts), hechas = [];
  for (const v of vistas) {
    await juego.ev('__mcrf.captureView(' + JSON.stringify(v.pos) + ', ' + JSON.stringify(v.mira) + ')');
    await juego.fotogramas(20);
    hechas.push(await juego.captura(path.join(dir, nombre + '-' + v.nombre + '.png')));
  }
  const cerca = vistas[vistas.length - 1];
  for (let i = 0; i < (opts.fotogramas || 0); i++) {
    if (i === 0) { await juego.ev('__mcrf.captureView(' + JSON.stringify(cerca.pos) + ', ' + JSON.stringify(cerca.mira) + ')'); await juego.fotogramas(10); }
    hechas.push(await juego.captura(path.join(dir, nombre + '-fotograma' + (i + 1) + '.png')));
    await esperar(opts.cada || 200);
  }
  return hechas;
}

if (require.main === module) {
  const nombre = process.argv[2];
  if (!nombre || !escenas[nombre]) { console.log('Escenas: ' + Object.keys(escenas).join(', ')); process.exit(nombre ? 1 : 0); }
  (async () => {
    let juego;
    try {
      juego = await abrirJuego({ ancho: +arg('ancho', 1280), alto: +arg('alto', 800) });
      const hechas = await capturarEscena(juego, nombre, arg('dir', path.join(os.tmpdir(), 'juancraft-capturas')), {
        vistas: +arg('vistas', 4), fotogramas: +arg('fotogramas', 0), cada: +arg('cada', 200), noche: !!arg('noche'), quieto: !!arg('quieto'),
        objetivo: arg('objetivo'), desde: arg('desde', '0.35,0.25,-0.55'), distancia: arg('distancia'),
      });
      hechas.forEach((f) => console.log(f));
      if (juego.errores.length) console.log('Errores en el juego:\n  ' + [...new Set(juego.errores)].slice(0, 5).join('\n  '));
    } catch (e) {
      console.error('No se pudo capturar: ' + e.message);
      process.exitCode = 1;
    } finally {
      if (juego) await juego.cerrar();
    }
  })();
}

module.exports = { capturarEscena, vistasDe };
