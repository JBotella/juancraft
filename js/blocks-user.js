'use strict';

// =====================================================================
//  Bloques creados con el editor de bloques.
//  Vienen de saves/bloques.json (el servidor los entrega como js/blocks-data.js) o, sin servidor,
//  del almacén del navegador. Cada bloque tiene un hueco fijo de identificadores (slot), para que las
//  partidas sigan valiendo aunque se creen o se borren otros.
// =====================================================================
// Los bloques del editor empiezan en CUSTOM_BASE; por debajo, los del juego. Hasta la versión 10 empezaban en 8.192 y el
// juego se había quedado casi sin números (51 libres); desde la 11, en 32.768 (unos 24.600 libres para el juego y sitio
// para 512 bloques del editor). Las partidas apuntan dónde empezaban al guardarse (meta.customBase) y las de antes se
// convierten al cargarlas (decodeSave, en saves.js).
const CUSTOM_BASE = 32768, CUSTOM_STRIDE = 64, CUSTOM_MAX = Math.floor((MAX_BLOCK_IDS - CUSTOM_BASE) / CUSTOM_STRIDE);
// Dónde empezaban los bloques del editor en las versiones anteriores, y hasta dónde llegaban (sin contar).
const OLD_CUSTOM_LAYOUTS = { 8192: 32768 };
// Pasa un número de bloque guardado con los del editor desde «base» al sitio de ahora.
function convertCustomId(v, base) {
  const end = OLD_CUSTOM_LAYOUTS[base];
  return end && v >= base && v < end ? v - base + CUSTOM_BASE : v;
}
const USER_BLOCKS_STORE = 'mcrf.bloques';
const USER_FACE_BYTES = 16 * 16 * 4;

function userBlockList() {
  if (Array.isArray(self.USER_BLOCKS)) return self.USER_BLOCKS;
  try { const l = JSON.parse(self.localStorage.getItem(USER_BLOCKS_STORE)); return Array.isArray(l) ? l : []; } catch (e) { return []; }
}

const USER_BLOCKS_LOADED = userBlockList();

{
  const b64bytes = (s) => { const r = atob(s), out = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) out[i] = r.charCodeAt(i); return out; };
  const tiles = new Map();
  const faceTile = (s) => {
    if (tiles.has(s)) return tiles.get(s);
    const p = b64bytes(s);
    const t = newTile((a, tile) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const i = (y * 16 + x) * 4;
        if (p[i + 3]) a.px(tile, x, y, [p[i], p[i + 1], p[i + 2]], p[i + 3]); else a.px(tile, x, y, [0, 0, 0], 0);
      }
    });
    tiles.set(s, t);
    return t;
  };
  // Pinturas y suelos del editor: siempre opacos (lo transparente del dibujo sale del color que tenga, sin agujeros).
  const solidTile = (s) => {
    const k = 'opaca:' + s;
    if (tiles.has(k)) return tiles.get(k);
    const p = b64bytes(s);
    const t = newTile((a, tile) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const i = (y * 16 + x) * 4; a.px(tile, x, y, [p[i], p[i + 1], p[i + 2]]); } });
    tiles.set(k, t);
    return t;
  };
  const groups = new Map(), keepNext = NEXT_ID;
  for (const u of USER_BLOCKS_LOADED) {
    if (!u || !Number.isInteger(u.slot) || u.slot < 0 || u.slot >= CUSTOM_MAX || u.deleted || !Array.isArray(u.faces) || u.faces.length !== 6) continue;
    let info = null;
    try {
      let alpha = false, soft = false;
      for (const f of new Set(u.faces)) { const p = b64bytes(f); if (p.length !== USER_FACE_BYTES) throw new Error('textura rota'); for (let i = 3; i < p.length; i += 4) { if (p[i] < 255) alpha = true; if (p[i] > 0 && p[i] < 255) soft = true; } }
      const id = CUSTOM_BASE + u.slot * CUSTOM_STRIDE, name = String(u.name || 'Bloque').slice(0, 40);
      NEXT_ID = id + 1;
      // Pintura de pared o techo (paintKind 'wall') o suelo ('floor'): no se pone como bloque, se pinta sobre la cara de
      // un bloque, escalera o losa, como las de la pestaña Pinturas (blocks-v11.js). Una sola cara: la primera.
      // Capa de desgaste ('decal'): se pone encima de lo que haya y conserva lo transparente del dibujo; la quita el cepillo.
      if (u.paintKind === 'wall' || u.paintKind === 'floor' || u.paintKind === 'decal') {
        const decal = u.paintKind === 'decal', tile = decal ? faceTile(u.faces[0]) : solidTile(u.faces[0]);
        defBlock(id, name, tile, Object.assign({ paint: decal ? { tile, kind: 'decal' } : { tile, kind: u.paintKind, tiles: rotTiles(tile) },
          place: () => null, sound: u.sound || (u.paintKind === 'floor' ? 'wood' : 'cloth'), userBlock: u.slot }, decal ? { opaque: false, flatIcon: true } : {}));
        const c = String(u.category || 'General').slice(0, 30);
        if (!groups.has(c)) groups.set(c, []);
        groups.get(c).push(id);
        continue;
      }
      const glassy = alpha && soft;
      defBlock(id, name, 0, {
        opaque: !alpha, blocksLight: !alpha, transparent: glassy, cullSelf: true, sound: u.sound || 'stone',
        light: Math.min(15, Math.max(0, u.light | 0)), lightColor: Math.min(LIGHT_TINTS.length - 1, Math.max(0, u.lightColor | 0)), userBlock: u.slot,
      });
      BLOCKS[id].tex = u.faces.map(faceTile);
      const ids = [id];
      if (u.stairs) ids.push(defineStairs(id, 'Escaleras de ' + name));
      if (u.slab) ids.push(defineSlab(id, 'Losa de ' + name));
      if (u.wall) { const w = newIds(1); defConnected(w, 'Muro de ' + name, BLOCKS[id].tex[0], 'wall', 'wall'); BLOCKS[w].sound = BLOCKS[id].sound; ids.push(w); }
      if (NEXT_ID > id + CUSTOM_STRIDE) throw new Error('demasiadas piezas');
      info = ids;
    } catch (e) { console.warn('Bloque propio no válido', u.name, e); }
    if (info) { const c = String(u.category || 'General').slice(0, 30); if (!groups.has(c)) groups.set(c, []); groups.get(c).push(...info); }
  }
  NEXT_ID = keepNext;
  if (groups.size) {
    const g = [...groups].map(([name, items]) => ({ name, items }));
    INVENTORY_TABS.unshift({ name: 'Mis bloques', groups: g, items: g.flatMap((x) => x.items) });
  }
  // Huecos sin bloque (por ejemplo, un mundo hecho con bloques propios que aquí no existen): se ven como un cubo marcado.
  const missing = newTile((a, t) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) a.px(t, x, y, ((x >> 2) + (y >> 2)) & 1 ? [200, 40, 200] : [24, 24, 24]); });
  const keep = NEXT_ID;
  defBlock(MAX_BLOCK_IDS - 1, 'Bloque desconocido', missing);
  NEXT_ID = keep;
  const unknown = BLOCKS[MAX_BLOCK_IDS - 1];
  for (let i = CUSTOM_BASE; i < MAX_BLOCK_IDS; i++) if (!BLOCKS[i]) BLOCKS[i] = unknown;
}

buildBlockTables();
