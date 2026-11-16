'use strict';

// ---------- Formato de archivo .mcrf ----------
// gzip( "MCRF1" | uint32 LE longitud de metadatos | metadatos JSON (utf-8) | bloques del mundo )
// Los bloques ocupan meta.idBytes bytes cada uno: 1 en las partidas antiguas (hasta 256 tipos),
// 2 desde la versión 3 (hasta 65.536 tipos, little-endian). Las antiguas se convierten al cargar.
// meta.customBase: dónde empezaban los bloques del editor al guardarse (desde la versión 11). Si falta, es una partida
// de antes (empezaban en 8.192) y sus bloques del editor se pasan al sitio de ahora al cargarla (CUSTOM_BASE).
const SAVE_MAGIC = 'MCRF1';

async function gzipBytes(u8) {
  const s = new Blob([u8]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

async function gunzipBytes(u8) {
  const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

// data: Uint8Array (formato antiguo) o Uint16Array (formato actual).
async function encodeSave(meta, data) {
  meta = Object.assign({}, meta, { idBytes: data.BYTES_PER_ELEMENT, customBase: CUSTOM_BASE });
  delete meta.convertedFrom; // eso solo vale al cargar: lo que se guarda ya está en el sitio de ahora
  const mj = new TextEncoder().encode(JSON.stringify(meta));
  const blocks = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  const buf = new Uint8Array(9 + mj.length + blocks.length);
  for (let i = 0; i < 5; i++) buf[i] = SAVE_MAGIC.charCodeAt(i);
  new DataView(buf.buffer).setUint32(5, mj.length, true);
  buf.set(mj, 9);
  buf.set(blocks, 9 + mj.length);
  return gzipBytes(buf);
}

// Devuelve siempre los bloques como Uint16Array. meta.legacy = true si venía del formato antiguo.
async function decodeSave(bytes) {
  const raw = await gunzipBytes(bytes);
  if (String.fromCharCode(...raw.subarray(0, 5)) !== SAVE_MAGIC) throw new Error('El archivo no es una partida de mcrf');
  const len = new DataView(raw.buffer, raw.byteOffset).getUint32(5, true);
  const meta = JSON.parse(new TextDecoder().decode(raw.subarray(9, 9 + len)));
  const body = raw.subarray(9 + len);
  const n = meta.sx * meta.sy * meta.sz, idBytes = meta.idBytes || 1;
  if (body.length !== n * idBytes) throw new Error('La partida está dañada');
  let data;
  if (idBytes === 2) {
    data = new Uint16Array(n);
    new Uint8Array(data.buffer).set(body);
  } else {
    data = Uint16Array.from(body);
    meta.legacy = true;
  }
  // Bloques del editor guardados donde empezaban antes: al sitio de ahora (en el mundo y en la barra de objetos).
  // Los del juego no cambian. meta.convertedFrom dice desde dónde se ha convertido (para la copia de seguridad).
  const base = idBytes === 2 ? meta.customBase || 8192 : CUSTOM_BASE;
  if (base !== CUSTOM_BASE && OLD_CUSTOM_LAYOUTS[base]) {
    const end = OLD_CUSTOM_LAYOUTS[base], shift = CUSTOM_BASE - base;
    for (let i = 0; i < n; i++) { const v = data[i]; if (v >= base && v < end) data[i] = v + shift; }
    if (Array.isArray(meta.hotbar)) meta.hotbar = meta.hotbar.map((v) => (typeof v === 'number' ? convertCustomId(v, base) : v));
    meta.convertedFrom = base;
  }
  meta.customBase = CUSTOM_BASE;
  return { meta, data };
}

// ¿Cambia esta escritura el sitio de los bloques del editor de una partida que ya estaba guardada? (Entonces se guarda
// antes una copia intacta de la de antes: si se volviera a una versión anterior, la seguiría viendo bien.)
function customBaseChanged(oldMeta, newMeta) {
  if (!oldMeta || (oldMeta.idBytes || 1) !== 2) return false;
  return (oldMeta.customBase || 8192) !== (newMeta.customBase || 8192);
}

// Convierte un nombre en un identificador apto para nombre de archivo.
function slugify(name) {
  const s = name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return s || 'mundo';
}

// ---------- Almacenamiento en carpeta (servidor local server.js) ----------
// coll: 'saves' (partidas) o 'builds' (construcciones, en saves/construcciones).
class ServerSaveStore {
  constructor(info, coll = 'saves') {
    this.kind = 'server';
    this.coll = coll;
    this.location = coll === 'saves' ? info.dir : info.dir + (info.dir.includes('\\') ? '\\' : '/') + 'construcciones';
  }

  async list() {
    const r = await fetch('api/' + this.coll);
    if (!r.ok) throw new Error('No se pudo leer la lista de partidas');
    return r.json();
  }

  async read(id) {
    const r = await fetch('api/' + this.coll + '/' + encodeURIComponent(id));
    if (!r.ok) throw new Error('No se encontró la partida');
    return new Uint8Array(await r.arrayBuffer());
  }

  async write(id, bytes) {
    const r = await fetch('api/' + this.coll + '/' + encodeURIComponent(id), {
      method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: bytes,
    });
    if (!r.ok) throw new Error((await r.text()) || 'No se pudo guardar');
  }

  async remove(id) {
    const r = await fetch('api/' + this.coll + '/' + encodeURIComponent(id), { method: 'DELETE' });
    if (!r.ok) throw new Error('No se pudo borrar la partida');
  }
}

// ---------- Almacenamiento en el navegador (IndexedDB) ----------
class LocalSaveStore {
  constructor(prefix = 'save:') {
    this.kind = 'local';
    this.prefix = prefix;
    this.location = 'el almacenamiento del navegador';
  }

  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('mcrf', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('worlds');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }

  async tx(mode, fn) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const t = db.transaction('worlds', mode);
      const result = fn(t.objectStore('worlds'));
      t.oncomplete = () => { db.close(); res(result.result !== undefined ? result.result : result); };
      t.onerror = () => { db.close(); rej(t.error); };
    });
  }

  async list() {
    const db = await this.open();
    const out = await new Promise((res, rej) => {
      const items = [];
      const r = db.transaction('worlds', 'readonly').objectStore('worlds').openCursor();
      r.onsuccess = () => {
        const c = r.result;
        if (!c) return res(items);
        const k = String(c.key), v = c.value;
        if (k.startsWith(this.prefix)) items.push(Object.assign({}, v.meta, { id: k.slice(this.prefix.length), size: v.bytes.byteLength }));
        else if (this.prefix === 'save:' && k === 'world' && v && v.data) {
          // Partida de la primera versión (antes de tener nombres).
          items.push({ id: '__legacy', name: 'Mundo guardado (versión anterior)', seed: v.seed, savedAt: v.savedAt || 0, size: v.data.length });
        }
        c.continue();
      };
      r.onerror = () => rej(r.error);
    });
    db.close();
    return out.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  }

  async read(id) {
    if (id === '__legacy') {
      const v = await this.tx('readonly', (s) => s.get('world'));
      const meta = {
        name: 'Mundo guardado (versión anterior)', seed: v.seed, sx: v.sx, sy: v.sy, sz: v.sz,
        spawn: v.spawn, player: v.player, hotbar: v.hotbar, savedAt: v.savedAt || 0,
      };
      return encodeSave(meta, v.data);
    }
    const v = await this.tx('readonly', (s) => s.get(this.prefix + id));
    if (!v) throw new Error('No se encontró la partida');
    return new Uint8Array(v.bytes);
  }

  async write(id, bytes) {
    const { meta } = await decodeSave(bytes);
    // Si se sobrescribe una partida del formato antiguo, se conserva una copia intacta.
    const prev = this.prefix === 'save:' ? await this.tx('readonly', (s) => s.get('save:' + id)) : null;
    if (prev && prev.meta && (((prev.meta.idBytes || 1) === 1 && meta.idBytes === 2) || customBaseChanged(prev.meta, meta))) {
      await this.tx('readwrite', (s) => s.put(prev, 'antigua:' + id + ':' + Date.now()));
    }
    await this.tx('readwrite', (s) => s.put({ meta, bytes }, this.prefix + id));
  }

  async remove(id) {
    await this.tx('readwrite', (s) => s.delete(id === '__legacy' && this.prefix === 'save:' ? 'world' : this.prefix + id));
  }
}

// Usa la carpeta si el juego se sirve con server.js; si no, el navegador.
async function createSaveStore() {
  if (location.protocol.startsWith('http')) {
    try {
      const r = await fetch('api/info');
      if (r.ok) return new ServerSaveStore(await r.json());
    } catch (e) { /* sin servidor: almacenamiento del navegador */ }
  }
  return new LocalSaveStore();
}

// Almacén de construcciones, en el mismo sitio que las partidas.
function createBuildStore(saveStore) {
  return saveStore.kind === 'server' ? new ServerSaveStore({ dir: saveStore.location }, 'builds') : new LocalSaveStore('build:');
}
