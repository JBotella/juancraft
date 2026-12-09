// Abre el juego de verdad en Chrome (o Edge) sin ventana, con el servidor y una carpeta de partidas temporal (no toca las
// tuyas), en modo captura (?captura: no carga ninguna partida). Lo usan tools/capturar.js y tools/probar-juego.js.
//
//   const juego = await abrirJuego({ ancho, alto });
//   await juego.ev('expresión en el juego')   -> su valor (espera a las promesas)
//   await juego.escena(cells, { time })       -> monta una escena (ver Game.captureScene); devuelve su origen
//   await juego.fotogramas(n)                  -> espera n fotogramas
//   await juego.captura(fichero)               -> guarda lo que se ve en un PNG
//   juego.errores                              -> errores del juego (consola)
//   await juego.cerrar()
process.removeAllListeners('warning');   // (el WebSocket de Node avisa de que es experimental: no importa aquí)
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { spawn } = require('child_process');

const RAIZ = path.join(__dirname, '..');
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

// partida: una partida guardada (.mcrf) que se copia a la carpeta temporal (la tuya no se toca), para abrirla con
// juego.abrirPartida(): para ver construcciones de verdad.
// bloques: lista de bloques del editor (como saves/bloques.json) para esa carpeta temporal.
async function abrirJuego({ ancho = 1280, alto = 800, partida, bloques } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'juancraft-captura-'));
  if (bloques) { fs.mkdirSync(path.join(tmp, 'partidas'), { recursive: true }); fs.writeFileSync(path.join(tmp, 'partidas', 'bloques.json'), JSON.stringify(bloques)); }
  // (Puertos de otro rango que los de las pruebas: si se lanzan a la vez, no se pisan.)
  const port = 16000 + Math.floor(Math.random() * 1000), dport = 17000 + Math.floor(Math.random() * 1000);
  let srv, nav;
  const socks = [];
  const cerrar = async () => {
    for (const w of socks) try { w.close(); } catch (e) { /* nada */ }
    try { nav && nav.kill(); } catch (e) { /* nada */ }
    try { srv && srv.kill(); } catch (e) { /* nada */ }
    await esperar(500);
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* el navegador aún lo suelta: se queda en la carpeta temporal */ }
  };
  try {
    // 1) El servidor del juego, con partidas en una carpeta temporal (con una copia de la pedida, si la hay).
    if (partida) { fs.mkdirSync(path.join(tmp, 'partidas'), { recursive: true }); fs.copyFileSync(partida, path.join(tmp, 'partidas', path.basename(partida))); }
    srv = spawn(process.execPath, [path.join(RAIZ, 'server.js')], { env: Object.assign({}, process.env, { SAVES_DIR: path.join(tmp, 'partidas'), PORT: String(port) }), stdio: 'ignore' });
    for (let i = 0; i < 50; i++) { try { if ((await pedir(port, '/api/saves')).status === 200) break; } catch (e) { /* aún no */ } await esperar(100); }
    // 2) El navegador, sin ventana; WebGL por software (SwiftShader): va en cualquier equipo, aunque más despacio.
    nav = spawn(navegador(), ['--headless=new', '--remote-debugging-port=' + dport, '--user-data-dir=' + path.join(tmp, 'perfil'),
      '--window-size=' + ancho + ',' + alto, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--no-first-run',
      '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding', '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows', 'http://127.0.0.1:' + port + '/?captura'], { stdio: 'ignore' });
    let page;
    for (let i = 0; i < 100 && !page; i++) {
      try { page = JSON.parse((await pedir(dport, '/json/list')).body).find((t) => t.type === 'page' && /captura/.test(t.url)); } catch (e) { /* aún no */ }
      if (!page) await esperar(100);
    }
    if (!page) throw new Error('el navegador no arranca');
    // 3) Protocolo de depuración del navegador (de una pestaña).
    const conectar = async (pg) => {
      const ws1 = new WebSocket(pg.webSocketDebuggerUrl);
      socks.push(ws1);
      await new Promise((r, j) => { ws1.onopen = r; ws1.onerror = () => j(new Error('no se puede hablar con el navegador')); });
      let n = 0; const pend = new Map(), errores = [];
      ws1.onmessage = (m) => {
        const d = JSON.parse(m.data);
        if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
        if (d.method === 'Runtime.exceptionThrown') errores.push(d.params.exceptionDetails.exception ? d.params.exceptionDetails.exception.description : d.params.exceptionDetails.text);
        if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errores.push(d.params.args.map((x) => x.value || x.description).join(' '));
      };
      const send = (method, params = {}) => new Promise((r) => { const i = ++n; pend.set(i, r); ws1.send(JSON.stringify({ id: i, method, params })); });
      const ev = async (expression) => {
        const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (r.result && r.result.exceptionDetails) throw new Error('en el juego: ' + (r.result.exceptionDetails.exception ? r.result.exceptionDetails.exception.description : r.result.exceptionDetails.text));
        return r.result && r.result.result ? r.result.result.value : undefined;
      };
      await send('Runtime.enable');
      await send('Emulation.setDeviceMetricsOverride', { width: ancho, height: alto, deviceScaleFactor: 1, mobile: false });
      for (let i = 0; i < 300 && !(await ev('!!window.__capturaLista')); i++) await esperar(100);
      if (!(await ev('!!window.__capturaLista'))) throw new Error('el juego no arranca en modo captura' + (errores.length ? ': ' + errores[0] : ''));
      const fotogramas = (k) => ev('new Promise((r) => { let n = 0; const f = () => (++n >= ' + k + ' ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); })');
      const captura = async (file) => { const sc = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(file, Buffer.from(sc.result.data, 'base64')); return file; };
      return { ev, send, errores, fotogramas, captura };
    };
    const { ev, send, errores, fotogramas, captura } = await conectar(page);
    // Otra pestaña con el juego, en el mismo servidor (para probar el juego en red: anfitrión e invitado).
    // (En otra ventana: una pestaña de fondo no se dibuja, y el juego de esa pestaña se pararía.)
    const otraPestana = async () => {
      const r = await send('Target.createTarget', { url: 'http://127.0.0.1:' + port + '/?captura&otra', newWindow: true, background: false });
      let pg;
      for (let i = 0; i < 100 && !pg; i++) {
        try { pg = JSON.parse((await pedir(dport, '/json/list')).body).find((t) => t.id === r.result.targetId); } catch (e) { /* aún no */ }
        if (!pg) await esperar(100);
      }
      if (!pg) throw new Error('no se abre la otra ventana');
      return conectar(pg);
    };
    return {
      ev, send, errores, fotogramas, cerrar, otraPestana, carpeta: path.join(tmp, 'partidas'),
      escena: (cells, opts = {}) => ev('__mcrf.captureScene(' + JSON.stringify(Object.assign({ cells }, opts)) + ')'),
      // Abre la partida copiada (sin interfaz, de día), para mirarla con juego.ev("__mcrf.captureView(...)").
      abrirPartida: async () => {
        const id = path.basename(partida, '.mcrf');
        await ev(`(async () => {
          const g = __mcrf; await g.loadSave(${JSON.stringify(id)}); g.captureMode = true;
          g.time = { mode: 'dia', t: FIXED_HOURS.dia }; g.weather.mode = 'despejado'; g.weather.reset();
          g.hotbar = g.hotbar.map(() => 0); g.updateHotbar(); if (!g.photoMode) g.togglePhotoMode();
        })()`);
      },
      captura,
    };
  } catch (e) {
    await cerrar();
    throw e;
  }
}

module.exports = { abrirJuego, esperar };
