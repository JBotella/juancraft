'use strict';

// =====================================================================
//  Hilo de mallas: construye las mallas de los trozos lejos del hilo del juego,
//  para que el mundo aparezca sin tirones. Trabaja con una copia recortada del
//  mundo alrededor de cada trozo y devuelve exactamente lo mismo que meshChunk.
// =====================================================================

self.window = self;
var Textures = { UVS: [] };
// (Con la marca del arranque que trae su dirección, ?v=...: siempre los archivos de ahora, no los de la caché.)
{
  const v = self.location.search || '';
  importScripts(...['config.js', 'noise.js', 'blocks.js', 'audio.js', 'blocks-modern.js', 'blocks-v7.js', 'blocks-v9.js', 'blocks-v10.js', 'blocks-v11.js', 'blocks-v12.js', 'blocks-v13.js', 'blocks-data.js', 'blocks-user.js', 'world.js', 'mesher.js'].map((f) => f + v));
}

function makeView(v) {
  const w = Object.create(World.prototype);
  w.sx = v.sx; w.sy = v.sy; w.sz = v.sz;
  w.ox = v.ox; w.oy = v.oy; w.oz = v.oz;
  w.data = v.data; w.light = v.light; w.tint = v.tint; w.heightMap = v.height;
  w.wet = new Map();
  for (let i = 0; i < v.wet.length; i += 2) w.wet.set(v.wet[i], v.wet[i + 1]);
  w.paint = new Map();
  for (let i = 0; i < (v.paint || []).length; i += 2) w.paint.set(v.paint[i], v.paint[i + 1]);
  w.shape = new Map();
  for (let i = 0; i < (v.shape || []).length; i += 2) w.shape.set(v.shape[i], v.shape[i + 1]);
  w.getFn = (a, b, c) => w.get(a, b, c);
  w.getFn.world = w;   // (las piezas de cúpula leen su forma de aquí)
  return w;
}

self.onmessage = (e) => {
  const m = e.data;
  if (m.uvs) Textures.UVS = m.uvs;
  if (m.cfg) { CONFIG.graphics.smoothLighting = m.cfg.smooth; CONFIG.graphics.connectedTextures = m.cfg.connected; setBlockLightCurve(m.cfg.curve); }
  if (!m.view) return;
  const r = meshChunk(makeView(m.view), m.cx, m.cy, m.cz);
  const out = { key: m.key, ver: m.ver, mgr: m.mgr, marks: r.marks, conn: r.conn }, tr = [r.marks.buffer, r.conn.buffer];
  for (const s of ['solid', 'water', 'mirror', 'glass']) {
    if (!r[s].count) { out[s] = null; continue; }
    const b = out[s] = r[s].toBuffers();
    tr.push(b.pos.buffer, b.uv.buffer, b.col.buffer, b.tcol.buffer, b.idx.buffer);
  }
  self.postMessage(out, tr);
};
