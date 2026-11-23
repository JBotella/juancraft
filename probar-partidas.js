'use strict';
// Prueba de las partidas de la versión 11 (js/saves.js, js/blocks-user.js, server.js): desde esta versión los bloques
// del editor empiezan en el 32.768 (antes, en el 8.192) y las partidas apuntan dónde empezaban al guardarse. Comprueba
// que una partida de antes (fabricada aquí en el formato de la versión 10) se convierte bien al cargarla, que una de
// ahora no se toca, que las muy antiguas siguen cargando, y que el servidor de verdad guarda una copia intacta de la de
// antes la primera vez que se guarda convertida. También mide cuánto tarda la conversión en un mundo grande.
const fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib'), http = require('http');
const { spawn } = require('child_process');
const { nuevoContexto, RAIZ, JS } = require('./contexto');
const { ctx, ejec } = nuevoContexto();
// Lo que saves.js necesita del navegador, sacado del propio Node (gzip, textos, flujos).
Object.assign(ctx, { Blob, Response, CompressionStream, DecompressionStream, TextEncoder, TextDecoder });
require('vm').runInContext(fs.readFileSync(path.join(JS, 'saves.js'), 'utf8'), ctx, { filename: 'saves.js' });
const encodeSave = ejec('encodeSave'), decodeSave = ejec('decodeSave'), customBaseChanged = ejec('customBaseChanged');
const BASE = ejec('CUSTOM_BASE');

let fallos = 0;
const comp = (q, ok, d) => { if (!ok) fallos++; console.log((ok ? 'OK  ' : 'MAL ') + q + (d !== undefined ? ': ' + d : '')); };

// Una partida guardada como lo hacía la versión 10: sin customBase (los bloques del editor, desde el 8.192).
function partidaV10(meta, data) {
  const mj = Buffer.from(JSON.stringify(Object.assign({}, meta, { idBytes: data.BYTES_PER_ELEMENT })), 'utf8');
  const head = Buffer.alloc(9); head.write('MCRF1', 0, 'latin1'); head.writeUInt32LE(mj.length, 5);
  return new Uint8Array(zlib.gzipSync(Buffer.concat([head, mj, Buffer.from(data.buffer, data.byteOffset, data.byteLength)])));
}

(async () => {
  comp('los bloques del editor empiezan ahora en el 32.768 y caben hasta 512', BASE === 32768 && ejec('CUSTOM_MAX') === 512 && ejec('MAX_BLOCK_IDS') === 65536);

  // ---------- 1. Una partida de la versión 10 ----------
  // Bloques del juego (1, 200, 8.140), dos del editor (hueco 0 y hueco 5, estado 2) y el «desconocido» de entonces (32.767).
  const old = Uint16Array.from([1, 200, 8140, 8192, 8192 + 5 * 64 + 2, 32767, 0, 0]);
  const meta10 = { name: 'Prueba', sx: 2, sy: 2, sz: 2, hotbar: [1, 8192, 8192 + 5 * 64 + 2, 200] };
  const { meta, data } = await decodeSave(partidaV10(meta10, old));
  comp('al cargarla, los bloques del juego no cambian', data[0] === 1 && data[1] === 200 && data[2] === 8140);
  comp('los del editor pasan a su sitio nuevo (mismo hueco y estado)', data[3] === BASE && data[4] === BASE + 5 * 64 + 2, data[3] + ', ' + data[4]);
  comp('el «desconocido» de entonces sigue siendo un bloque del editor desconocido', data[5] === 32767 - 8192 + BASE);
  comp('la barra de objetos también se convierte', JSON.stringify(meta.hotbar) === JSON.stringify([1, BASE, BASE + 5 * 64 + 2, 200]), JSON.stringify(meta.hotbar));
  comp('y se apunta desde dónde se ha convertido', meta.convertedFrom === 8192 && meta.customBase === BASE);

  // ---------- 2. Guardada de nuevo: ya no se vuelve a convertir ----------
  const again = await decodeSave(await encodeSave(meta, data));
  comp('guardada con la versión 11 apunta dónde empiezan los del editor', again.meta.customBase === BASE && again.meta.convertedFrom === undefined);
  comp('y al cargarla otra vez sale igual (no se convierte dos veces)', again.data.every((v, i) => v === data[i]) && JSON.stringify(again.meta.hotbar) === JSON.stringify(meta.hotbar));

  // ---------- 3. Las partidas muy antiguas (1 byte por bloque) ----------
  const v2 = await decodeSave(partidaV10({ name: 'Antigua', sx: 2, sy: 1, sz: 2, hotbar: [1, 2] }, Uint8Array.from([1, 2, 3, 200])));
  comp('las de antes de la versión 3 siguen cargando igual', v2.meta.legacy && Array.from(v2.data).join(',') === '1,2,3,200');

  // ---------- 4. ¿Hace falta copia de seguridad? ----------
  comp('copia al guardar convertida una de la versión 10; no al volver a guardar una de la 11',
    customBaseChanged({ idBytes: 2 }, { idBytes: 2, customBase: BASE }) && !customBaseChanged({ idBytes: 2, customBase: BASE }, { idBytes: 2, customBase: BASE }));

  // ---------- 5. El servidor de verdad, con una carpeta de partidas de prueba ----------
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mcrf-partidas-'));
  try {
    fs.writeFileSync(path.join(dir, 'prueba.mcrf'), partidaV10(meta10, old));
    // En un puerto al azar; si no arranca (ese puerto estaba ocupado), otra vez en otro, hasta tres.
    let port, srv, log = '';

    const pedir = (method, url, body) => new Promise((resolve, reject) => {
      const req = http.request({ host: '127.0.0.1', port, path: url, method }, (res) => { const parts = []; res.on('data', (c) => parts.push(c)); res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(parts) })); });
      req.on('error', reject); if (body) req.write(Buffer.from(body)); req.end();
    });
    let listo = false;
    for (let intento = 0; intento < 3 && !listo; intento++) {
      if (srv) srv.kill();
      port = 18000 + Math.floor(Math.random() * 1000); log = '';
      srv = spawn(process.execPath, [path.join(RAIZ, 'server.js')], { env: Object.assign({}, process.env, { SAVES_DIR: dir, PORT: String(port) }), stdio: ['ignore', 'pipe', 'pipe'] });
      srv.stdout.on('data', (x) => { log += x; }); srv.stderr.on('data', (x) => { log += x; });
      for (let i = 0; i < 50 && !listo; i++) { try { listo = (await pedir('GET', '/api/saves')).status === 200; } catch (e) { await new Promise((r) => setTimeout(r, 100)); } }
    }
    comp('el servidor de prueba arranca', listo, listo ? undefined : log.slice(0, 200));
    if (listo) {
      // Se carga (convertida) y se guarda como haría el juego.
      const leida = await decodeSave(new Uint8Array((await pedir('GET', '/api/saves/prueba')).body));
      const put = await pedir('PUT', '/api/saves/prueba', await encodeSave(leida.meta, leida.data));
      const copias = fs.existsSync(path.join(dir, 'antiguas')) ? fs.readdirSync(path.join(dir, 'antiguas')) : [];
      comp('al guardarla convertida, el servidor deja una copia intacta de la de antes en antiguas/', put.status === 204 && copias.length === 1 && /^prueba_/.test(copias[0]), copias.join(', '));
      if (copias.length) {
        const copia = await decodeSave(new Uint8Array(fs.readFileSync(path.join(dir, 'antiguas', copias[0]))));
        comp('la copia es la de antes (sin convertir: la versión 10 la seguiría viendo bien)', copia.meta.convertedFrom === 8192);
      }
      const nueva = await decodeSave(new Uint8Array((await pedir('GET', '/api/saves/prueba')).body));
      comp('y la guardada ya es de la versión 11, con los bloques del editor en su sitio', nueva.meta.convertedFrom === undefined && nueva.data[3] === BASE);
      await pedir('PUT', '/api/saves/prueba', await encodeSave(nueva.meta, nueva.data));
      comp('al volver a guardarla, no se hace otra copia', fs.readdirSync(path.join(dir, 'antiguas')).length === 1);
    }
    srv.kill();
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* nada */ }
  }

  // ---------- 6. Cuánto tarda en un mundo grande ----------
  // El de por defecto: 512 x 256 x 512 (67 millones de casillas). Casi todo es piedra, tierra y aire; algunos bloques del editor.
  {
    const sx = 512, sy = 256, sz = 512, n = sx * sy * sz;
    const big = new Uint16Array(n);
    for (let i = 0; i < n; i++) big[i] = i % 7 === 0 ? 1 : i % 5 === 0 ? 3 : 0;
    for (let i = 0; i < 5000; i++) big[(i * 13331) % n] = 8192 + (i % 10) * 64;
    const bytes = partidaV10({ name: 'Grande', sx, sy, sz }, big);
    let t = process.hrtime.bigint();
    await decodeSave(bytes);
    const conConv = Number(process.hrtime.bigint() - t) / 1e6;
    const meta11 = { name: 'Grande', sx, sy, sz };
    const bytes11 = await encodeSave(meta11, big);
    t = process.hrtime.bigint();
    await decodeSave(bytes11);
    const sinConv = Number(process.hrtime.bigint() - t) / 1e6;
    console.log(`     cargar un mundo de 512 x 256 x 512: ${conConv.toFixed(0)} ms de la versión 10 (con la conversión), ${sinConv.toFixed(0)} ms de la 11`);
    comp('la conversión cuesta como mucho un segundo más al cargar una partida grande (una sola vez)', conConv - sinConv < 1000, (conConv - sinConv).toFixed(0) + ' ms');
  }

  // ---------- 7. Arranque: preparar las tablas de bloques con 65.536 números ----------
  {
    const t = process.hrtime.bigint();
    ejec('buildBlockTables()');
    const ms = Number(process.hrtime.bigint() - t) / 1e6;
    comp('preparar las tablas de bloques al arrancar sigue siendo rápido', ms < 200, ms.toFixed(1) + ' ms');
  }

  console.log(fallos ? '\n' + fallos + ' FALLOS' : '\nTODO BIEN');
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
