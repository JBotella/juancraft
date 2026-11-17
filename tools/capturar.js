// Saca capturas del juego de verdad (con sus texturas, su luz y sus animaciones) de una escena de bloques, sin abrir
// ninguna ventana: arranca el servidor con una carpeta de partidas temporal (no toca las tuyas), abre el juego en Chrome
// (o Edge) sin ventana con ?captura, le pasa la escena y pone la cámara en varios sitios.
//
// Uso: node tools/capturar.js <escena> [opciones]
//   escena: una de las de tools/dibujar-escena.js (node tools/capturar.js sin nada las lista).
//   --dir=carpeta       dónde dejar las capturas (si no, en la carpeta temporal: juancraft-capturas).
//   --vistas=N          cuántas vistas alrededor (4 de entrada: en diagonal, desde arriba), más una de cerca.
//   --fotogramas=N      además, N capturas seguidas desde la vista de cerca (para ver animaciones)...
//   --cada=ms           ...separadas tanto (200 de entrada).
//   --ancho=, --alto=   tamaño de la imagen (1280 x 800).
//   --noche             de noche (para ver luces).
//   --objetivo=x,y,z    la vista de cerca (y los fotogramas), al centro de ese bloque de la escena...
//   --desde=dx,dy,dz    ...mirando desde esa dirección...
//   --distancia=d       ...a d bloques.
// Escribe las rutas de las capturas.
process.removeAllListeners('warning');   // (el WebSocket de Node avisa de que es experimental: no importa aquí)
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { spawn } = require('child_process');
const { escenas } = require('./dibujar-escena.js');

const RAIZ = path.join(__dirname, '..');
const arg = (k, def) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : process.argv.includes('--' + k) ? true : def; };
const nombre = process.argv[2];
if (!nombre || !escenas[nombre]) { console.log('Escenas: ' + Object.keys(escenas).join(', ')); process.exit(nombre ? 1 : 0); }
const DIR = arg('dir', path.join(os.tmpdir(), 'juancraft-capturas'));
const VISTAS = +arg('vistas', 4), FOTOS = +arg('fotogramas', 0), CADA = +arg('cada', 200), ANCHO = +arg('ancho', 1280), ALTO = +arg('alto', 800);

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const pedir = (port, url) => new Promise((resolve, reject) => {
  http.get({ host: '127.0.0.1', port, path: url }, (res) => { const p = []; res.on('data', (c) => p.push(c)); res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(p).toString() })); }).on('error', reject);
});
const navegador = () => {
  const c = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
  const f = c.find((p) => fs.existsSync(p));
  if (!f) throw new Error('No encuentro Chrome ni Edge (o pon su ruta en la variable CHROME)');
  return f;
};

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'juancraft-captura-'));
  // (Puertos de otro rango que los de las pruebas: si se lanzan a la vez, no se pisan.)
  const port = 16000 + Math.floor(Math.random() * 1000), dport = 17000 + Math.floor(Math.random() * 1000);
  let srv, nav, ws;
  try {
    // 1) El servidor del juego, con partidas en una carpeta temporal.
    srv = spawn(process.execPath, [path.join(RAIZ, 'server.js')], { env: Object.assign({}, process.env, { SAVES_DIR: path.join(tmp, 'partidas'), PORT: String(port) }), stdio: 'ignore' });
    for (let i = 0; i < 50; i++) { try { if ((await pedir(port, '/api/saves')).status === 200) break; } catch (e) { /* aún no */ } await esperar(100); }
    // 2) El navegador, sin ventana; WebGL por software (SwiftShader): va en cualquier equipo, aunque más despacio.
    nav = spawn(navegador(), ['--headless=new', '--remote-debugging-port=' + dport, '--user-data-dir=' + path.join(tmp, 'perfil'),
      '--window-size=' + ANCHO + ',' + ALTO, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--no-first-run',
      '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required', 'http://127.0.0.1:' + port + '/?captura'], { stdio: 'ignore' });
    let page;
    for (let i = 0; i < 100 && !page; i++) {
      try { page = JSON.parse((await pedir(dport, '/json/list')).body).find((t) => t.type === 'page' && /captura/.test(t.url)); } catch (e) { /* aún no */ }
      if (!page) await esperar(100);
    }
    if (!page) throw new Error('el navegador no arranca');
    // 3) Protocolo de depuración del navegador.
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(new Error('no se puede hablar con el navegador')); });
    let n = 0; const pend = new Map(), errores = [];
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
      if (d.method === 'Runtime.exceptionThrown') errores.push(d.params.exceptionDetails.exception ? d.params.exceptionDetails.exception.description : d.params.exceptionDetails.text);
      if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errores.push(d.params.args.map((a) => a.value || a.description).join(' '));
    };
    const send = (method, params = {}) => new Promise((r) => { const i = ++n; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.result && r.result.exceptionDetails) throw new Error('en el juego: ' + (r.result.exceptionDetails.exception ? r.result.exceptionDetails.exception.description : r.result.exceptionDetails.text));
      return r.result && r.result.result ? r.result.result.value : undefined;
    };
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: ANCHO, height: ALTO, deviceScaleFactor: 1, mobile: false });
    for (let i = 0; i < 300 && !(await ev('!!window.__capturaLista')); i++) await esperar(100);
    if (!(await ev('!!window.__capturaLista'))) throw new Error('el juego no arranca en modo captura' + (errores.length ? ': ' + errores[0] : ''));
    // 4) La escena y las vistas.
    const [cells] = escenas[nombre]();
    const o = await ev('__mcrf.captureScene(' + JSON.stringify({ cells, time: arg('noche') ? 'noche' : 'dia' }) + ')');
    const pts = Object.keys(cells).map((k) => k.split(',').map(Number));
    const lo = [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i]))), hi = [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i])) + 1);
    const c = [(lo[0] + hi[0]) / 2 + o.ox, (lo[1] + hi[1]) / 2 + o.oy, (lo[2] + hi[2]) / 2 + o.oz];
    const r = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), d = Math.max(3, r * 1.3 + 1.5);
    const fotograma = (k) => ev('new Promise((r) => { let n = 0; const f = () => (++n >= ' + k + ' ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); })');
    const shot = async (file) => {
      const s = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(file, Buffer.from(s.result.data, 'base64'));
      console.log(file);
    };
    fs.mkdirSync(DIR, { recursive: true });
    await fotograma(30);   // que acabe de montarse todo
    const vistas = [];
    for (let i = 0; i < VISTAS; i++) {
      const a = Math.PI / 4 + (i * 2 * Math.PI) / VISTAS;
      vistas.push([[c[0] + Math.sin(a) * d, c[1] + d * 0.6, c[2] - Math.cos(a) * d], c]);
    }
    // La de cerca: a la escena entera o (--objetivo=x,y,z) al centro de un bloque de la escena; desde --desde=dx,dy,dz
    // (una dirección) y a --distancia= bloques.
    const num3 = (s) => String(s).split(',').map(Number);
    const obj = arg('objetivo') ? num3(arg('objetivo')).map((v, i) => v + 0.5 + [o.ox, o.oy, o.oz][i]) : c;
    const desde = num3(arg('desde', '0.35,0.25,-0.55')), largo = Math.hypot(...desde) || 1, dist = +arg('distancia', d * 0.68);
    const cerca = [obj.map((v, i) => v + (desde[i] / largo) * dist), obj];
    vistas.push(cerca);
    for (let i = 0; i < vistas.length; i++) {
      await ev('__mcrf.captureView(' + JSON.stringify(vistas[i][0]) + ', ' + JSON.stringify(vistas[i][1]) + ')');
      await fotograma(20);
      await shot(path.join(DIR, nombre + '-' + (i < VISTAS ? 'vista' + (i + 1) : 'cerca') + '.png'));
    }
    for (let i = 0; i < FOTOS; i++) {
      if (i === 0) { await ev('__mcrf.captureView(' + JSON.stringify(cerca[0]) + ', ' + JSON.stringify(cerca[1]) + ')'); await fotograma(10); }
      await shot(path.join(DIR, nombre + '-fotograma' + (i + 1) + '.png'));
      await esperar(CADA);
    }
    if (errores.length) console.log('Errores en el juego:\n  ' + [...new Set(errores)].slice(0, 5).join('\n  '));
  } catch (e) {
    console.error('No se pudo capturar: ' + e.message);
    process.exitCode = 1;
  } finally {
    try { ws && ws.close(); } catch (e) { /* nada */ }
    try { nav && nav.kill(); } catch (e) { /* nada */ }
    try { srv && srv.kill(); } catch (e) { /* nada */ }
    await esperar(500);
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* el navegador aún lo suelta: se queda en la carpeta temporal */ }
  }
})();
