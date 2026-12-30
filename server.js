'use strict';

// Servidor local de mcrf: sirve el juego y guarda las partidas en la carpeta saves/.
// Uso: node server.js   (o doble clic en jugar.bat)   ->  http://localhost:8080
// También funciona empaquetado en Juancraft.exe (ver build-exe.js): entonces los archivos del juego
// van dentro del .exe y las partidas se guardan en saves\ junto al .exe.

const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// ¿Estamos dentro de Juancraft.exe? Entonces el juego va empaquetado y la carpeta base es la del .exe.
let sea = null;
try { const m = require('node:sea'); if (m.isSea()) sea = m; } catch (e) { /* Node normal */ }
const ROOT = sea ? path.dirname(process.execPath) : __dirname;
// Carpeta de partidas: saves/ por defecto, o la indicada en la variable de entorno SAVES_DIR.
const SAVES = process.env.SAVES_DIR ? path.resolve(process.env.SAVES_DIR) : path.join(ROOT, 'saves');
const TRASH = path.join(SAVES, 'papelera');
const OLD = path.join(SAVES, 'antiguas');
// Construcciones guardadas con la herramienta de copiar (mismo formato, extensión .mcrb).
const BUILDS = path.join(SAVES, 'construcciones');
const COLLECTIONS = { saves: { dir: SAVES, ext: '.mcrf', what: 'partida' }, builds: { dir: BUILDS, ext: '.mcrb', what: 'construcción' } };
const PORT = Number(process.env.PORT) || 8080;
const MAX_BODY = 64 * 1024 * 1024;
const ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.md': 'text/plain; charset=utf-8',
};

fs.mkdirSync(TRASH, { recursive: true });
fs.mkdirSync(BUILDS, { recursive: true });

function readMeta(buf) {
  const raw = zlib.gunzipSync(buf);
  if (raw.toString('latin1', 0, 5) !== 'MCRF1') throw new Error('formato no válido');
  const len = raw.readUInt32LE(5);
  const meta = JSON.parse(raw.toString('utf8', 9, 9 + len));
  // idBytes: 1 = formato antiguo (hasta 256 tipos de bloque), 2 = formato actual.
  if (raw.length - 9 - len !== meta.sx * meta.sy * meta.sz * (meta.idBytes || 1)) throw new Error('datos incompletos');
  return meta;
}

function stamp() { return new Date().toISOString().replace(/[:.]/g, '-'); }

function send(res, status, body, type) {
  res.writeHead(status, { 'Content-Type': type || 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('partida demasiado grande')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function listSaves(col = COLLECTIONS.saves) {
  const out = [];
  for (const f of fs.readdirSync(col.dir)) {
    if (!f.endsWith(col.ext)) continue;
    const id = f.slice(0, -col.ext.length);
    if (!ID_RE.test(id)) continue;
    const file = path.join(col.dir, f);
    try {
      const buf = fs.readFileSync(file);
      const meta = readMeta(buf);
      out.push({ id, name: meta.name || id, seed: meta.seed, sx: meta.sx, sy: meta.sy, sz: meta.sz, savedAt: meta.savedAt || fs.statSync(file).mtimeMs, size: buf.length, element: !!meta.element, category: meta.category, thumb: meta.thumb, mode: meta.mode });
    } catch (e) {
      console.warn(`Partida ilegible ${f}: ${e.message}`);
    }
  }
  return out.sort((a, b) => b.savedAt - a.savedAt);
}

// =====================================================================
//  Multijugador en la red de casa
//  El anfitrión (este PC) abre la partida: sube una foto del mundo y el servidor escucha también en la
//  red local (puerto PORT + 10). Los demás abren http://IP-del-anfitrión:puerto en su navegador.
//  Los cambios de bloques y las posiciones viajan por aquí: los jugadores envían con POST y reciben
//  con un canal de eventos (Server-Sent Events).
// =====================================================================
const MP = { active: false, hostName: '', snapshot: null, log: [], players: new Map(), nextId: 1, lan: null, lanPort: 0,
  // Qué pueden hacer los invitados (lo elige el anfitrión al abrir la partida).
  perms: { build: true, tools: false, danger: false, dangerIds: [] }, banned: new Set() };
const BACKUP = path.join(SAVES, 'antes-de-red');

function isLocal(req) {
  const a = req.socket.remoteAddress || '';
  return a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
}

function lanAddresses() {
  const out = [];
  for (const list of Object.values(require('os').networkInterfaces())) {
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) out.push(i.address);
  }
  // Primero las de casa (192.168.x.x / 10.x.x.x).
  return out.sort((a, b) => (/^192\.168\./.test(b) - /^192\.168\./.test(a)) || (/^10\./.test(b) - /^10\./.test(a)));
}

function mpBroadcast(ev, exceptId) {
  const line = 'data: ' + JSON.stringify(ev) + '\n\n';
  for (const [id, p] of MP.players) if (id !== exceptId) p.res.write(line);
}

function mpPlayers() { return [...MP.players].map(([id, p]) => ({ id, name: p.name, host: p.host })); }

function startLan() {
  if (MP.lan) return Promise.resolve();
  return new Promise((resolve) => {
    const lan = http.createServer(handler);
    const tryPort = (p) => {
      lan.once('error', (e) => { if (e.code === 'EADDRINUSE' && p < port + 40) tryPort(p + 1); else { console.error(e.message); resolve(); } });
      lan.listen(p, '0.0.0.0', () => { MP.lan = lan; MP.lanPort = p; console.log(`Partida abierta en la red: puerto ${p} (${lanAddresses().join(', ')})`); resolve(); });
    };
    tryPort(port + 10);
  });
}

function stopMp() {
  mpBroadcast({ t: 'end' });
  for (const p of MP.players.values()) p.res.end();
  MP.players.clear();
  MP.active = false; MP.snapshot = null; MP.log = [];
  if (MP.lan) { MP.lan.close(); MP.lan = null; MP.lanPort = 0; }
}

async function handleMp(req, res, pathname, query) {
  const local = isLocal(req);
  const json = (o) => send(res, 200, JSON.stringify(o), 'application/json');
  if (pathname === '/api/mp/status') {
    const { build, tools, danger } = MP.perms;
    return json({ active: MP.active, host: MP.hostName, players: mpPlayers(), port: MP.lanPort, ips: lanAddresses(), local, perms: { build, tools, danger } });
  }
  // Expulsar a un jugador (solo el anfitrión). No puede volver a entrar en esta partida.
  if (pathname === '/api/mp/kick') {
    if (!local) return send(res, 403, 'Prohibido');
    const id = Number(query.get('id')), p = MP.players.get(id);
    if (p && !p.host) {
      MP.banned.add(p.addr);
      p.res.write('data: ' + JSON.stringify({ t: 'kicked' }) + '\n\n');
      p.res.end();
    }
    return send(res, 204, '');
  }
  // Abrir, refrescar y cerrar la partida: solo desde este PC.
  if (pathname === '/api/mp/host') {
    if (!local) return send(res, 403, 'Solo el anfitrión puede abrir o cerrar la partida');
    if (req.method === 'DELETE') { stopMp(); console.log('Partida en red cerrada'); return send(res, 204, ''); }
    const body = await readBody(req);
    try { readMeta(body); } catch (e) { return send(res, 400, 'Mundo no válido: ' + e.message); }
    MP.snapshot = body; MP.log = []; MP.active = true; MP.hostName = (query.get('name') || 'Anfitrión').slice(0, 24);
    MP.banned = new Set();
    let perms = {};
    try { perms = JSON.parse(query.get('perms') || '{}'); } catch (e) { /* por defecto */ }
    MP.perms = { build: perms.build !== false, tools: !!perms.tools, danger: !!perms.danger, dangerIds: Array.isArray(perms.dangerIds) ? perms.dangerIds : [] };
    // Copia del mundo tal como estaba antes de abrirlo a la red, por si alguien lo estropea.
    try {
      fs.mkdirSync(BACKUP, { recursive: true });
      const meta = readMeta(body);
      const file = path.join(BACKUP, `${String(meta.name || 'mundo').replace(/[^\w\-]+/g, '_')}_${stamp()}.mcrf`);
      fs.writeFileSync(file, body);
      console.log('Copia antes de abrir a la red: ' + path.relative(SAVES, file));
    } catch (e) { console.warn('No se pudo hacer la copia antes de abrir a la red: ' + e.message); }
    await startLan();
    return json({ port: MP.lanPort, ips: lanAddresses() });
  }
  if (pathname === '/api/mp/world') {
    if (req.method === 'PUT') {
      if (!local) return send(res, 403, 'Prohibido');
      MP.snapshot = await readBody(req); MP.log = [];
      return send(res, 204, '');
    }
    if (!MP.active) return send(res, 404, 'No hay ninguna partida abierta');
    return send(res, 200, MP.snapshot, 'application/octet-stream');
  }
  if (pathname === '/api/mp/events') {
    if (!MP.active) return send(res, 404, 'No hay ninguna partida abierta');
    const addr = req.socket.remoteAddress || '';
    if (!local && MP.banned.has(addr)) return send(res, 403, 'El anfitrión te ha expulsado de esta partida');
    const id = MP.nextId++;
    const name = (query.get('name') || 'Jugador').slice(0, 24);
    const host = local && query.get('host') === '1';
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    res.write('data: ' + JSON.stringify({ t: 'hello', id, players: mpPlayers() }) + '\n\n');
    // Lo que ha cambiado desde la foto del mundo.
    for (let i = 0; i < MP.log.length; i += 2000) res.write('data: ' + JSON.stringify({ t: 'batch', list: MP.log.slice(i, i + 2000) }) + '\n\n');
    MP.players.set(id, { name, host, res, addr });
    mpBroadcast({ t: 'join', id, name, host }, id);
    console.log(`Entra en la partida: ${name}`);
    const ping = setInterval(() => res.write(': ping\n\n'), 15000);
    req.on('close', () => {
      clearInterval(ping);
      if (!MP.players.delete(id)) return;
      mpBroadcast({ t: 'leave', id, name });
      console.log(`Sale de la partida: ${name}`);
    });
    return;
  }
  if (pathname === '/api/mp/send') {
    const id = Number(query.get('id'));
    if (!MP.players.has(id)) return send(res, 410, 'No estás en la partida');
    let list;
    try { list = JSON.parse((await readBody(req)).toString('utf8')); } catch (e) { return send(res, 400, 'Mensaje no válido'); }
    if (!Array.isArray(list)) return send(res, 400, 'Mensaje no válido');
    // Los invitados solo pueden hacer lo que el anfitrión ha permitido; lo demás se descarta aquí.
    const sender = MP.players.get(id), guest = !sender.host;
    const ok = list.filter((ev) => {
      if (!ev || typeof ev.t !== 'string') return false;
      if (!guest) return true;
      if (ev.t === 'time' || ev.t === 'mobs' || ev.t === 'carts' || ev.t === 'lifts' || ev.t === 'ct' || ev.t === 'sv' || ev.t === 'cr' || ev.t === 'cs' || ev.t === 'yo' || ev.t === 'mz' || ev.t === 'mh' || ev.t === 'mn' || ev.t === 'tr' || ev.t === 'sts' || ev.t === 'ha' || ev.t === 'zs' || ev.t === 'xp' || ev.t === 'obs' || ev.t === 'gm') return false; // solo los manda el anfitrión
      if ((ev.t === 'ca' || ev.t === 'kill' || ev.t === 'fd' || ev.t === 'zq' || ev.t === 'ob') && !MP.perms.build) return false; // cofres y animales, en survival
      if (ev.t === 'cq' && ['place', 'remove', 'cargo'].includes(ev.a) && !MP.perms.build) return false; // vagonetas: poner, quitar, cargar
      if (ev.t === 'lq' && ['place', 'remove'].includes(ev.a) && !MP.perms.build) return false; // ascensores: poner, quitar
      if (ev.t === 'b' || ev.t === 's' || ev.t === 'bb') {
        if (!MP.perms.build) return false;
        if (ev.t === 'bb' && !MP.perms.tools) return false;
        if (ev.t === 'b' && !MP.perms.danger && MP.perms.dangerIds.includes(ev.id)) return false;
        if (ev.t === 'bb' && !MP.perms.danger && ev.l.some((v, i) => i % 2 === 1 && MP.perms.dangerIds.includes(v))) return false;
      }
      return true;
    });
    for (const ev of ok) {
      ev.from = id;
      if (ev.t === 'b' || ev.t === 's' || ev.t === 'bb') MP.log.push(ev); // se repite a quien entre después
    }
    if (MP.log.length > 500000) MP.log.splice(0, MP.log.length - 500000);
    if (ok.length) mpBroadcast({ t: 'batch', list: ok }, id);
    return send(res, 204, '');
  }
  return send(res, 404, 'No encontrado');
}

// Copia diaria: la primera vez que se guarda una partida cada día queda una copia en saves/copias,
// y se conservan las últimas 7 de cada partida.
function dailyBackup(id, file) {
  try {
    const day = new Date().toISOString().slice(0, 10);
    const dir = path.join(SAVES, 'copias'), dest = path.join(dir, `${id}_${day}.mcrf`);
    fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(dest)) { fs.copyFileSync(file, dest); console.log(`Copia diaria: copias/${path.basename(dest)}`); }
    const mine = fs.readdirSync(dir).filter((f) => f.startsWith(id + '_') && /_\d{4}-\d{2}-\d{2}\.mcrf$/.test(f)).sort();
    for (const f of mine.slice(0, -7)) fs.unlinkSync(path.join(dir, f));
  } catch (e) { console.warn(`No se pudo hacer la copia diaria de ${id}: ${e.message}`); }
}

async function handleApi(req, res, pathname, query) {
  if (pathname.startsWith('/api/mp/')) return handleMp(req, res, pathname, query);
  // Las partidas y construcciones guardadas solo se ven desde este PC, nunca desde la red.
  if (!isLocal(req)) return send(res, 403, 'Solo desde el PC del anfitrión');
  if (pathname === '/api/info') return send(res, 200, JSON.stringify({ dir: SAVES }), 'application/json');
  if (pathname === '/api/latido') { heartbeat(false); return send(res, 204, ''); }
  if (pathname === '/api/adios') { heartbeat(true); return send(res, 204, ''); }
  // Registro de errores del juego: saves/errores.txt (como mucho 1 MB; se queda con lo último).
  if (pathname === '/api/errores' && req.method === 'POST') {
    const text = (await readBody(req)).toString('utf8').slice(0, 4000);
    const file = path.join(SAVES, 'errores.txt');
    try {
      fs.appendFileSync(file, `[${new Date().toLocaleString('es-ES')}] ${text}\n\n`);
      if (fs.statSync(file).size > 1048576) fs.writeFileSync(file, fs.readFileSync(file).subarray(-524288));
    } catch (e) { console.warn('No se pudo escribir el registro de errores', e.message); }
    return send(res, 204, '');
  }
  // Registro de tirones del juego (lo manda solo: ver noteStutter en game.js): saves/tirones.txt. Con ?nueva=1 (lo
  // primero de cada vez que se abre el juego), el de la vez anterior pasa a tirones-anterior.txt.
  if (pathname === '/api/tirones' && (req.method === 'POST' || req.method === 'PUT')) {
    const text = (await readBody(req)).toString('utf8').slice(0, 300000);
    const file = path.join(SAVES, 'tirones.txt');
    try {
      if (query.get('nueva') && fs.existsSync(file)) fs.renameSync(file, path.join(SAVES, 'tirones-anterior.txt'));
      fs.writeFileSync(file, text);
    } catch (e) { console.warn('No se pudo escribir el registro de tirones', e.message); }
    return send(res, 204, '');
  }
  // Capturas de pantalla (F2 en el juego): saves/capturas/captura-....png
  // Bloques creados con el editor de bloques (solo desde este PC se pueden cambiar).
  if (pathname === '/api/bloques') {
    const file = path.join(SAVES, 'bloques.json');
    if (req.method === 'PUT') {
      const local = req.socket.remoteAddress === '127.0.0.1' || req.socket.remoteAddress === '::1' || req.socket.remoteAddress === '::ffff:127.0.0.1';
      if (!local) return send(res, 403, 'Solo el anfitrión puede cambiar los bloques');
      const body = await readBody(req);
      try { if (!Array.isArray(JSON.parse(body.toString('utf8')))) throw new Error('lista'); } catch (e) { return send(res, 400, 'Datos no válidos'); }
      if (fs.existsSync(file)) fs.copyFileSync(file, file + '.anterior');
      fs.writeFileSync(file, body);
      return send(res, 204, '');
    }
    return send(res, 200, fs.existsSync(file) ? fs.readFileSync(file) : '[]', 'application/json');
  }
  const cm = pathname.match(/^\/api\/capturas\/([a-z0-9-]{1,64})$/);
  if (cm && req.method === 'PUT') {
    const body = await readBody(req);
    if (body.length < 8 || body.readUInt32BE(0) !== 0x89504e47) return send(res, 400, 'No es una imagen PNG');
    const dir = path.join(SAVES, 'capturas');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, cm[1] + '.png'), body);
    console.log(`Captura guardada: capturas/${cm[1]}.png`);
    return send(res, 204, '');
  }
  // Opciones del juego (ventana Opciones): saves/opciones.json, para que viajen con la carpeta de partidas.
  if (pathname === '/api/settings') {
    const file = path.join(SAVES, 'opciones.json');
    if (req.method === 'GET') {
      if (!fs.existsSync(file)) return send(res, 404, 'Sin opciones guardadas');
      return send(res, 200, fs.readFileSync(file), 'application/json');
    }
    if (req.method === 'PUT') {
      const body = await readBody(req);
      let data;
      try { data = JSON.parse(body.toString('utf8')); } catch (e) { return send(res, 400, 'Opciones no válidas'); }
      if (!data || typeof data !== 'object' || Array.isArray(data)) return send(res, 400, 'Opciones no válidas');
      fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2));
      fs.renameSync(file + '.tmp', file);
      return send(res, 204, '');
    }
    return send(res, 405, 'Método no permitido');
  }
  const lm = pathname.match(/^\/api\/(saves|builds)$/);
  if (lm && req.method === 'GET') return send(res, 200, JSON.stringify(listSaves(COLLECTIONS[lm[1]])), 'application/json');

  const m = pathname.match(/^\/api\/(saves|builds)\/([^/]+)$/);
  if (!m) return send(res, 404, 'No encontrado');
  const col = COLLECTIONS[m[1]], isSave = m[1] === 'saves';
  const id = decodeURIComponent(m[2]);
  if (!ID_RE.test(id)) return send(res, 400, `Nombre de ${col.what} no válido`);
  const file = path.join(col.dir, id + col.ext);

  if (req.method === 'GET') {
    if (!fs.existsSync(file)) return send(res, 404, 'No existe la partida');
    return send(res, 200, fs.readFileSync(file), 'application/octet-stream');
  }
  if (req.method === 'PUT') {
    const body = await readBody(req);
    let meta;
    try { meta = readMeta(body); } catch (e) { return send(res, 400, 'Partida no válida: ' + e.message); }
    // Primera vez que una partida del formato antiguo se guarda en el nuevo: copia intacta en saves/antiguas/. Igual la
    // primera vez que se guarda con los bloques del editor en su sitio nuevo (versión 11: meta.customBase).
    if (isSave && fs.existsSync(file) && (meta.idBytes || 1) === 2) {
      try {
        const old = readMeta(fs.readFileSync(file));
        const oldBytes = (old.idBytes || 1) === 1;
        const oldBase = !oldBytes && (old.customBase || 8192) !== (meta.customBase || 8192);
        if (oldBytes || oldBase) {
          fs.mkdirSync(OLD, { recursive: true });
          fs.copyFileSync(file, path.join(OLD, `${id}_${stamp()}.mcrf`));
          console.log(oldBytes ? `Copia del formato antiguo guardada en antiguas/: ${id}` : `Copia de antes de la versión 11 guardada en antiguas/: ${id}`);
        }
      } catch (e) { console.warn(`No se pudo revisar la versión anterior de ${id}: ${e.message}`); }
    }
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, body);
    if (fs.existsSync(file)) fs.renameSync(file, path.join(col.dir, id + '.bak')); // copia de la versión anterior
    fs.renameSync(tmp, file);
    console.log(`Guardada: ${path.basename(file)}`);
    if (isSave) dailyBackup(id, file);
    return send(res, 204, '');
  }
  if (req.method === 'DELETE') {
    if (!fs.existsSync(file)) return send(res, 404, 'No existe la partida');
    fs.renameSync(file, path.join(TRASH, `${isSave ? '' : 'construccion_'}${id}_${stamp()}${col.ext}`));
    console.log(`Movida a la papelera: ${path.basename(file)}`);
    return send(res, 204, '');
  }
  return send(res, 405, 'Método no permitido');
}

function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Método no permitido');
  const rel = pathname === '/' ? 'index.html' : pathname.slice(1);
  // Juancraft.app (Mac): la configuración que se puede editar está fuera de la aplicación (JUANCRAFT_CONFIG).
  if (rel === 'js/config.js' && process.env.JUANCRAFT_CONFIG) {
    try { return send(res, 200, fs.readFileSync(process.env.JUANCRAFT_CONFIG), MIME['.js']); } catch (e) { /* se usa la de dentro */ }
  }
  const file = path.resolve(ROOT, rel);
  const top = path.relative(ROOT, file).split(path.sep)[0];
  if (!file.startsWith(ROOT + path.sep) || ['saves', 'node_modules'].includes(top) || top.startsWith('.'))
    return send(res, 403, 'Prohibido');
  const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
  fs.readFile(file, (err, buf) => {
    if (!err) return send(res, 200, buf, type);
    // En el .exe: si no hay copia suelta junto al .exe (p. ej. un js/config.js editado), se usa la de dentro.
    if (sea) {
      try { return send(res, 200, Buffer.from(sea.getAsset(rel.split(path.sep).join('/'))), type); } catch (e) { /* no está */ }
    }
    send(res, 404, 'No encontrado');
  });
}

async function handler(req, res) {
  try {
    const { pathname, searchParams } = new URL(req.url, 'http://localhost');
    if (pathname === '/js/blocks-data.js') {
      // Los bloques propios, listos para cargar como un script más (también en el hilo de mallas y en los invitados).
      const file = path.join(SAVES, 'bloques.json');
      let list = '[]';
      try { if (fs.existsSync(file)) { list = fs.readFileSync(file, 'utf8'); JSON.parse(list); } } catch (e) { list = '[]'; }
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end('self.USER_BLOCKS = ' + list + ';');
      return;
    }
    if (pathname.startsWith('/api/')) await handleApi(req, res, pathname, searchParams);
    else serveStatic(req, res, decodeURIComponent(pathname));
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 500, e.message);
  }
}
const server = http.createServer(handler);

const APP = !!sea || process.argv.includes('--app');
let port = PORT;

server.on('error', async (e) => {
  if (e.code === 'EADDRINUSE') {
    // ¿Es Juancraft el que ya ocupa el puerto? Entonces solo se abre otra ventana del juego.
    let ours = false;
    try { ours = (await fetch(`http://localhost:${port}/api/info`)).ok; } catch (err) { /* otro programa */ }
    if (ours && APP && openAppWindow(false)) return;
    // En el .exe (o con --app) se prueba el puerto siguiente; si no, se avisa.
    if (!ours && APP && port < PORT + 20) { port++; server.listen(port, '127.0.0.1'); return; }
    console.error(`El puerto ${port} está en uso. ¿Ya hay otro servidor abierto? Ciérralo o cambia PORT en jugar.bat.`);
  } else console.error(e);
  process.exitCode = 1;
});

server.on('listening', () => {
  console.log(`mcrf en http://localhost:${port}`);
  console.log(`Partidas guardadas en: ${SAVES}`);
  // En el .exe o con --app: el juego en su propia ventana (Chrome o Edge sin pestañas); al cerrarla se para el servidor.
  if (APP && openAppWindow(true)) return;
  if (APP || process.argv.includes('--open')) {
    const url = `http://localhost:${port}`;
    const cmd = process.platform === 'win32' ? `start "" ${url}` : process.platform === 'darwin' ? `open ${url}` : `xdg-open ${url}`;
    require('child_process').exec(cmd);
  }
});

server.listen(port, '127.0.0.1');

// Busca Chrome (o Edge) y abre el juego como aplicación, con un perfil propio para que sea
// un proceso independiente: cuando el jugador cierra la ventana, el servidor también termina.
function openAppWindow(stopOnClose) {
  const env = process.env;
  const pf = env['ProgramFiles'] || 'C:/Program Files', pf86 = env['ProgramFiles(x86)'] || 'C:/Program Files (x86)';
  const chrome = ['Google', 'Chrome', 'Application', 'chrome.exe'], edge = ['Microsoft', 'Edge', 'Application', 'msedge.exe'];
  const candidates = process.platform === 'win32' ? [
    path.join(pf, ...chrome), path.join(pf86, ...chrome), env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, ...chrome),
    path.join(pf86, ...edge), path.join(pf, ...edge),
  ] : process.platform === 'darwin' ? ['/Applications', path.join(require('os').homedir(), 'Applications')].flatMap((dir) => [
    'Google Chrome.app/Contents/MacOS/Google Chrome', 'Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    'Chromium.app/Contents/MacOS/Chromium', 'Brave Browser.app/Contents/MacOS/Brave Browser',
  ].map((f) => path.join(dir, f)))
    : ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
      '/usr/bin/microsoft-edge', '/usr/bin/microsoft-edge-stable', '/usr/bin/brave-browser', '/snap/bin/chromium',
      '/var/lib/flatpak/exports/bin/com.google.Chrome', '/var/lib/flatpak/exports/bin/org.chromium.Chromium'];
  const exe = candidates.find((f) => f && fs.existsSync(f));
  if (!exe) { console.warn('No se encontró Chrome ni Edge: se abre el navegador normal.'); return false; }
  const home = require('os').homedir();
  const profile = process.platform === 'darwin' ? path.join(home, 'Library', 'Application Support', 'Juancraft', 'navegador')
    : process.platform === 'win32' ? path.join(env.LOCALAPPDATA || home, 'Juancraft', 'navegador')
      : path.join(env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'Juancraft', 'navegador');
  const child = require('child_process').spawn(exe, [
    `--app=http://localhost:${port}`, `--user-data-dir=${profile}`, '--window-size=1366,800',
    '--no-first-run', '--no-default-browser-check', '--ignore-gpu-blocklist',
  ], { stdio: 'ignore', detached: !stopOnClose });
  if (stopOnClose) {
    gameWindow = child;
    child.on('exit', () => {
      // Con latido manda la página: en Linux, Chromium de snap o flatpak puede terminar el programa que se lanza
      // nada más abrir el navegador de verdad. Si en un minuto no ha llegado ningún latido, se para igualmente.
      if (HEARTBEAT) { gameWindow = null; setTimeout(() => { if (!lastBeat) stopAll(); }, 60000).unref(); return; }
      console.log('Ventana del juego cerrada: servidor parado.'); process.exit(0);
    });
  } else child.unref();
  return true;
}

// ---------- Latido (--latido, lo usa Juancraft.app en Mac) ----------
// En Mac, cerrar la última ventana no cierra el navegador, así que no basta con esperar a que termine: la
// página avisa cada 5 s de que sigue abierta (y "adiós" al cerrarse). Si deja de avisar, se cierra el
// navegador del juego y se para el servidor. Solo cuenta después del primer aviso.
let gameWindow = null, lastBeat = 0, byeTimer = null;
const HEARTBEAT = process.argv.includes('--latido');
function heartbeat(bye) {
  if (!HEARTBEAT) return;
  clearTimeout(byeTimer);
  lastBeat = Date.now();
  // "Adiós": la página se ha cerrado o recargado. Si es una recarga, enseguida llega otro latido.
  if (bye) byeTimer = setTimeout(stopAll, 4000);
}
function stopAll() {
  console.log('La ventana del juego se ha cerrado: servidor parado.');
  if (gameWindow) { try { gameWindow.kill(); } catch (e) { /* ya estaba cerrado */ } }
  process.exit(0);
}
if (HEARTBEAT) setInterval(() => { if (lastBeat && Date.now() - lastBeat > 20000) stopAll(); }, 2000).unref();
