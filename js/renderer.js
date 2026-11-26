'use strict';

// Hilos que construyen mallas en segundo plano. Si no se pueden crear (juego abierto como archivo, sin
// servidor) o fallan, todo se hace en el hilo principal como antes.
const MeshWorkers = {
  list: [], failed: false, started: false, managers: new Map(), nextMgr: 1,
  start() {
    if (this.started) return;
    this.started = true;
    if (typeof Worker === 'undefined' || location.protocol === 'file:') { this.failed = true; return; }
    const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
    try {
      for (let i = 0; i < n; i++) {
        const w = new Worker('js/mesh-worker.js');
        const item = { w, busy: 0, jobs: new Set() };
        w.onmessage = (e) => this.done(item, e.data);
        w.onerror = (e) => { e.preventDefault(); console.warn('Hilo de mallas parado:', e.message); this.fail(); };
        w.postMessage({ uvs: Textures.UVS });
        this.list.push(item);
      }
      this.config();
    } catch (e) { console.warn('Sin hilos de mallas', e); this.fail(); }
  },
  fail() {
    this.failed = true;
    for (const it of this.list) {
      it.w.terminate();
      for (const j of it.jobs) { const m = this.managers.get(j.mgr); if (m) m.jobLost(j.key); }
    }
    this.list = [];
  },
  config() { for (const it of this.list) it.w.postMessage({ cfg: { smooth: CONFIG.graphics.smoothLighting, connected: CONFIG.graphics.connectedTextures, curve: blockLightCurve } }); },
  // Hilo con menos trabajo, si le cabe alguno más.
  free(limit) {
    if (this.failed) return null;
    let best = null;
    for (const it of this.list) if (it.busy < limit && (!best || it.busy < best.busy)) best = it;
    return best;
  },
  send(item, job, transfer) {
    item.busy++;
    item.jobs.add(job);
    job.item = item;
    item.w.postMessage(job.msg, transfer);
    job.msg = null;
  },
  done(item, r) {
    item.busy--;
    for (const j of item.jobs) if (j.key === r.key && j.ver === r.ver && j.mgr === r.mgr) { item.jobs.delete(j); break; }
    const m = this.managers.get(r.mgr);
    if (m) m.jobDone(r);
  },
};

// Hasta dónde (bloques) se reordenan las caras de cristal de lejos a cerca (ChunkManager.sortGlass).
const GLASS_SORT_DIST = 40;
// Lo que hace falta para reordenar el cristal de un trozo: el centro de cada cara (cuatro vértices seguidos y seis índices:
// tri6 de mesher.js, que empieza siempre por el primero) y una copia de los índices que se queda (los de la malla se sueltan
// en cuanto suben a la tarjeta).
function glassSortable(g, data) {
  const idx = data.idx, pos = data.pos, n = (idx.length / 6) | 0, cen = new Float32Array(n * 3);
  for (let q = 0; q < n; q++) {
    const v = idx[q * 6] * 3;
    for (let a = 0; a < 3; a++) cen[q * 3 + a] = (pos[v + a] + pos[v + 3 + a] + pos[v + 6 + a] + pos[v + 9 + a]) / 4;
  }
  const out = idx.slice(), attr = new THREE.BufferAttribute(out, 1);
  g.setIndex(attr);
  g.userData.glassSort = { n, cen, src: idx.slice(), out, attr, order: new Uint32Array(n), d: new Float32Array(n), qx: NaN, qy: NaN, qz: NaN };
}
const MESH_SLOTS = ['solid', 'water', 'mirror', 'glass'];
const WARM_PER_FRAME = 6;
// Trozos que hay que rehacer: a menos de esto del jugador (en bloques), en el acto en el hilo principal; más lejos, en los
// hilos de mallas (ChunkManager.updateDirty).
const NEAR_REBUILD = 24;   // mallas que se fuerzan a subir a la tarjeta gráfica por fotograma (ver ChunkManager.warmUp)

class ChunkManager {
  constructor(scene, world, materials) {
    this.scene = scene;
    this.world = world;
    this.materials = materials;
    this.nx = Math.ceil(world.sx / CHUNK);
    this.ny = Math.ceil(world.sy / CHUNK);
    this.nz = Math.ceil(world.sz / CHUNK);
    this.chunks = [];
    for (let cy = 0; cy < this.ny; cy++)
      for (let cz = 0; cz < this.nz; cz++)
        for (let cx = 0; cx < this.nx; cx++)
          this.chunks.push({ cx, cy, cz, solid: null, water: null, glass: null, visible: true, occ: true, ver: 0, marks: null });
    this.dirty = new Set();
    this.rebuilt = 0;
    // Trabajo en los hilos de mallas.
    MeshWorkers.start();
    this.id = MeshWorkers.nextMgr++;
    MeshWorkers.managers.set(this.id, this);
    this.inFlight = 0;
    this.ready = [];   // mallas recibidas, pendientes de pasar a la escena
    this.lost = [];    // trozos que un hilo no llegó a terminar
    // Mallas nuevas o cambiadas que se dibujan una vez aunque estén fuera de pantalla (ver warmUp): las de este
    // fotograma, y las que esperan turno (como mucho WARM_PER_FRAME por fotograma).
    this.warm = [];
    this.warmQueue = new Set();
    // Conectividad entre caras de cada trozo (ver chunkConnectivity): 63 = todas con todas.
    this.conn = new Uint8Array(this.chunks.length * 6).fill(63);
    this.seen = new Uint8Array(this.chunks.length);
    this.queue = new Int32Array(this.chunks.length * 6 + 6);
    this.occKey = -2;
    this.occDirty = true; this.occStale = false; this.occTime = 0;
    this.gridX = Int16Array.from(this.chunks, (c) => c.cx);
    this.gridY = Int16Array.from(this.chunks, (c) => c.cy);
    this.gridZ = Int16Array.from(this.chunks, (c) => c.cz);
  }

  key(cx, cy, cz) { return (cy * this.nz + cz) * this.nx + cx; }

  markChunk(cx, cy, cz) {
    if (cx < 0 || cy < 0 || cz < 0 || cx >= this.nx || cy >= this.ny || cz >= this.nz) return;
    this.dirty.add(this.key(cx, cy, cz));
    this.marked = (this.marked || 0) + 1;   // (registro de tirones: cuántos trozos se marcan para rehacer)
  }

  markBlock(x, y, z) {
    const cx = x >> 4, cy = y >> 4, cz = z >> 4;
    const lx = x & 15, ly = y & 15, lz = z & 15;
    this.markChunk(cx, cy, cz);
    if (lx === 0) this.markChunk(cx - 1, cy, cz); else if (lx === 15) this.markChunk(cx + 1, cy, cz);
    if (ly === 0) this.markChunk(cx, cy - 1, cz); else if (ly === 15) this.markChunk(cx, cy + 1, cz);
    if (lz === 0) this.markChunk(cx, cy, cz - 1); else if (lz === 15) this.markChunk(cx, cy, cz + 1);
  }

  // Marca todos los chunks que tocan el rango de bloques indicado.
  markRange(x0, y0, z0, x1, y1, z1) {
    for (let cy = Math.max(0, y0) >> 4; cy <= Math.min(this.world.sy - 1, y1) >> 4; cy++)
      for (let cz = Math.max(0, z0) >> 4; cz <= Math.min(this.world.sz - 1, z1) >> 4; cz++)
        for (let cx = Math.max(0, x0) >> 4; cx <= Math.min(this.world.sx - 1, x1) >> 4; cx++)
          this.markChunk(cx, cy, cz);
  }

  // La sombra de una columna cambió entre y0 e y1: rehacer chunks vecinos afectados.
  markLight(x, z, y0, y1) {
    const cy0 = Math.max(0, y0) >> 4, cy1 = Math.min(this.world.sy - 1, y1 + 1) >> 4;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const cx = (x + dx) >> 4, cz = (z + dz) >> 4;
      for (let cy = cy0; cy <= cy1; cy++) this.markChunk(cx, cy, cz);
    }
  }

  // data: resultado de toBuffers(), o null si el trozo no tiene nada de este tipo.
  // Three.js sube una malla a la tarjeta gráfica la primera vez que la dibuja, y solo dibuja lo que está en pantalla.
  // Así, al girar deprisa (corriendo o volando) entraban de golpe muchos trozos sin subir y se subían todos en el mismo
  // fotograma: un tirón, más fuerte cuanto más rápido se gira y en los PC menos potentes (los invitados, a menudo).
  // Ahora cada malla nueva o cambiada se dibuja una vez aunque esté fuera de pantalla, al crearla: como los trozos se
  // crean poco a poco, las subidas quedan repartidas. Al fotograma siguiente vuelve a dibujarse solo si se ve.
  // Al cruzar de un trozo a otro pueden pasar a verse muchos de golpe: forzarlos todos en el mismo fotograma (también los
  // de detrás) era un tirón en el dibujo, peor cuanto más deprisa se va. Por eso esperan en cola y se fuerzan como mucho
  // WARM_PER_FRAME por fotograma; mientras, los que están en pantalla se dibujan (y suben) igualmente.
  warmUp(m) { this.warmQueue.add(m); }

  coolDown() {
    for (const m of this.warm) { m.frustumCulled = true; for (const ch of m.children) ch.frustumCulled = true; }
    this.warm.length = 0;
    for (const m of this.warmQueue) {
      if (this.warm.length >= WARM_PER_FRAME) break;
      this.warmQueue.delete(m);
      if (!m.visible || !m.parent) continue;   // ya no se ve o ya no está en la escena: nada que subir
      m.frustumCulled = false;
      for (const ch of m.children) ch.frustumCulled = false;
      this.warm.push(m);
      this.uploads = (this.uploads || 0) + 1;   // para F3 (Game.profile)
    }
  }

  setMesh(c, slot, data, material) {
    const old = c[slot];
    if (old) {
      old.geometry.dispose();
      if (!data) { this.scene.remove(old); c[slot] = null; return; }
      old.geometry = geometryFromBuffers(data, true);
      if (slot === 'glass') glassSortable(old.geometry, data);
      for (const ch of old.children) ch.geometry = old.geometry;
      if (old.visible) this.warmUp(old);
      return;
    }
    if (!data) return;
    const m = new THREE.Mesh(geometryFromBuffers(data, true), material);
    if (slot === 'glass') glassSortable(m.geometry, data);
    m.matrixAutoUpdate = false;
    m.visible = c.visible && c.occ;
    if (slot === 'water' || slot === 'glass') m.renderOrder = 1;
    // Cristal: las partes opacas (plomo, piedra del rosetón) escriben profundidad antes, en la pasada opaca,
    // para que lo translúcido que haya detrás no se pinte encima de ellas.
    if (slot === 'glass') {
      const d = new THREE.Mesh(m.geometry, this.materials.glassDepth);
      d.matrixAutoUpdate = false;
      m.add(d);
    }
    this.scene.add(m);
    c[slot] = m;
    if (m.visible) this.warmUp(m);
  }

  // Cristal de lejos a cerca: lo transparente no escribe profundidad, así que si un cristal de detrás se dibuja después
  // del de delante, se pinta encima y parece que el de delante no está. En los trozos cercanos, cada vez que la cámara se
  // mueve un poco, se reordenan sus caras de cristal (de un trozo a otro ya los ordena three.js, por trozos).
  sortGlass(cam) {
    const qx = Math.round(cam.x * 4), qy = Math.round(cam.y * 4), qz = Math.round(cam.z * 4);
    for (const c of this.chunks) {
      const m = c.glass;
      if (!m || !m.visible) continue;
      const g = m.geometry, s = g.userData.glassSort, bs = g.boundingSphere;
      if (!s || s.n < 2) continue;
      if (bs.center.distanceToSquared(cam) > (GLASS_SORT_DIST + bs.radius) ** 2) continue;
      if (s.qx === qx && s.qy === qy && s.qz === qz) continue;
      s.qx = qx; s.qy = qy; s.qz = qz;
      const { cen, src, out, order, d, n } = s;
      for (let q = 0; q < n; q++) { const dx = cen[q * 3] - cam.x, dy = cen[q * 3 + 1] - cam.y, dz = cen[q * 3 + 2] - cam.z; d[q] = dx * dx + dy * dy + dz * dz; order[q] = q; }
      order.sort((a, b) => d[b] - d[a]);
      for (let i = 0; i < n; i++) { const q = order[i] * 6, o = i * 6; for (let k = 0; k < 6; k++) out[o + k] = src[q + k]; }
      s.attr.needsUpdate = true;
    }
  }

  // Pone en la escena el resultado de mallar el trozo k. r[slot]: toBuffers() o null.
  applyMesh(k, r, now) {
    const c = this.chunks[k];
    for (const slot of MESH_SLOTS) this.setMesh(c, slot, r[slot], this.materials[slot]);
    c.marks = r.marks;
    // Si cambia cómo se comunica el trozo hay que rehacer la ocultación: al momento si lo ha cambiado el jugador (abrir
    // un hueco tiene que verse ya); si viene de los hilos, un trozo nuevo solo puede tapar más y basta hacerlo de vez en cuando.
    const conn = this.conn, b = k * 6;
    for (let i = 0; i < 6; i++) if (conn[b + i] !== r.conn[i]) { conn[b + i] = r.conn[i]; if (now) this.occDirty = true; else this.occStale = true; }
    c.built = true;
    this.rebuilt++;
  }

  // Mallado inmediato, en este hilo (lo que cambia el jugador se ve en el acto).
  rebuild(k) {
    const c = this.chunks[k];
    c.ver++; // si había un encargo en camino, ya no vale
    const m = meshChunk(this.world, c.cx, c.cy, c.cz), r = { marks: m.marks, conn: m.conn };
    for (const slot of MESH_SLOTS) r[slot] = m[slot].count ? m[slot].toBuffers() : null;
    this.applyMesh(k, r, true);
  }

  // Encarga el trozo k a un hilo. Se le manda solo una copia de su zona (lo que mira el mallador, con margen).
  sendJob(k, item) {
    const c = this.chunks[k], w = this.world, M = 4;
    const x0 = Math.max(0, c.cx * CHUNK - M), y0 = Math.max(0, c.cy * CHUNK - M), z0 = Math.max(0, c.cz * CHUNK - M);
    const x1 = Math.min(w.sx, (c.cx + 1) * CHUNK + M), y1 = Math.min(w.sy, (c.cy + 1) * CHUNK + M), z1 = Math.min(w.sz, (c.cz + 1) * CHUNK + M);
    const nx = x1 - x0, ny = y1 - y0, nz = z1 - z0, n = nx * ny * nz;
    const data = new Uint16Array(n), light = new Uint8Array(n), tint = new Uint8Array(n), height = new Int16Array(nx * nz);
    for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) {
      const a = (y * w.sz + z) * w.sx + x0, d = ((y - y0) * nz + z - z0) * nx;
      data.set(w.data.subarray(a, a + nx), d);
      light.set(w.light.subarray(a, a + nx), d);
      tint.set(w.tint.subarray(a, a + nx), d);
    }
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) height[(z - z0) * nx + x - x0] = w.heightMap[z * w.sx + x] - y0;
    const wet = [];
    if (w.wet.size) for (let i = 0; i < n; i++) {
      if (!WETTABLE[data[i]]) continue;
      const lx = i % nx, lz = ((i - lx) / nx) % nz, ly = (i - lx - lz * nx) / (nx * nz);
      const l = w.wet.get(((ly + y0) * w.sz + lz + z0) * w.sx + lx + x0);
      if (l !== undefined) wet.push(i, l);
    }
    // Pintura de las caras (índice de la copia * 6 + cara, bloque de la pintura).
    const paint = [];
    if (w.paint.size) for (let i = 0; i < n; i++) {
      if (!canPaint(data[i])) continue;
      const lx = i % nx, lz = ((i - lx) / nx) % nz, ly = (i - lx - lz * nx) / (nx * nz);
      const g = (((ly + y0) * w.sz + lz + z0) * w.sx + lx + x0) * 6;
      for (let f = 0; f < 6; f++) { const p = w.paint.get(g + f); if (p) paint.push(i * 6 + f, p); }
    }
    c.ver++;
    c.jobs = (c.jobs || 0) + 1;   // encargos en camino de este trozo (ver updateDirty)
    // Forma de las piezas de cúpula y bóveda (blocks-v11.js, SHAPES): [índice de la copia, forma, ...].
    const shape = [];
    if (w.shape.size) for (let i = 0; i < n; i++) {
      if (!BLOCKS[data[i]].shapeCarrier) continue;
      const lx = i % nx, lz = ((i - lx) / nx) % nz, ly = (i - lx - lz * nx) / (nx * nz);
      const sc = w.shape.get(((ly + y0) * w.sz + lz + z0) * w.sx + lx + x0);
      if (sc !== undefined) shape.push(i, sc);
    }
    const msg = { key: k, ver: c.ver, mgr: this.id, cx: c.cx, cy: c.cy, cz: c.cz,
      view: { sx: nx, sy: ny, sz: nz, ox: x0, oy: y0, oz: z0, data, light, tint, height, wet, paint, shape } };
    this.inFlight++;
    MeshWorkers.send(item, { key: k, ver: c.ver, mgr: this.id, msg }, [data.buffer, light.buffer, tint.buffer, height.buffer]);
  }

  jobDone(r) {
    this.inFlight--;
    const c = this.chunks[r.key];
    c.jobs = Math.max(0, (c.jobs || 0) - 1);
    if (r.ver === c.ver) this.ready.push(r);
  }

  jobLost(k) {
    this.inFlight--;
    const c = this.chunks[k];
    c.jobs = Math.max(0, (c.jobs || 0) - 1);
    if (c.built) this.dirty.add(k); else this.lost.push(k);
  }

  // Pasa a la escena las mallas recibidas, con un límite de tiempo.
  applyReady(budgetMs) {
    const t0 = performance.now();
    while (this.lost.length && performance.now() - t0 < budgetMs) { const k = this.lost.pop(); if (!this.chunks[k].built) this.rebuild(k); }
    let i = 0;
    for (; i < this.ready.length; i++) {
      if (i && performance.now() - t0 > budgetMs) break;
      const r = this.ready[i];
      if (r.ver === this.chunks[r.key].ver) this.applyMesh(r.key, r);
    }
    this.ready.splice(0, i);
  }

  // Distancia horizontal al cuadrado del centro del chunk k a la posición p.
  distXZ(k, p) {
    const c = this.chunks[k];
    const dx = c.cx * CHUNK + 8 - p.x, dz = c.cz * CHUNK + 8 - p.z;
    return dx * dx + dz * dz;
  }

  // Construye antes de empezar solo los chunks cercanos (radio en bloques); el resto queda
  // pendiente y se construye mientras se juega, del más cercano al más lejano.
  async buildAll(progress, center, radius) {
    const order = this.chunks.map((_, k) => k);
    order.sort((a, b) => this.distXZ(a, center) - this.distXZ(b, center));
    const r2 = (radius + CHUNK) * (radius + CHUNK);
    let nNear = order.findIndex((k) => this.distXZ(k, center) > r2);
    if (nNear < 0) nNear = order.length;
    let last = performance.now();
    let i = 0;
    // Con hilos: se reparte el trabajo entre todos mientras caben encargos.
    while (MeshWorkers.free(6) && (i < nNear || this.inFlight || this.ready.length || this.lost.length)) {
      let item;
      while (i < nNear && (item = MeshWorkers.free(6))) this.sendJob(order[i++], item);
      this.applyReady(14);
      if (performance.now() - last > 30) { progress((i - this.inFlight) / nNear); last = performance.now(); }
      await new Promise((r) => setTimeout(r, 1));
    }
    // Sin hilos (o si fallan a medias), aquí mismo.
    this.applyReady(1e9);
    for (let n = 0; n < nNear; n++) {
      if (!this.chunks[order[n]].built) this.rebuild(order[n]);
      if (performance.now() - last > 30) {
        progress(n / nNear);
        await new Promise((r) => requestAnimationFrame(r));
        last = performance.now();
      }
    }
    this.pending = order.slice(nNear);
    this.pendingSortT = performance.now();
    this.dirty.clear();
    progress(1);
  }

  // Reconstruye los chunks pendientes más cercanos dentro de un presupuesto de tiempo.
  // Solo los que están dentro de la distancia de visión: los lejanos esperan a que te acerques.
  update(pos, budgetMs, distance = Infinity) {
    this.coolDown();   // las del fotograma anterior ya se han dibujado (y subido) una vez
    const lim = (distance + CHUNK * 1.5) ** 2;
    const t0 = performance.now();
    if (this.dirty.size) this.updateDirty(pos, budgetMs);
    if (this.ready.length || this.lost.length) this.applyReady(budgetMs);
    // Chunks aún sin construir: se reordenan de vez en cuando según dónde esté el jugador.
    if (this.pending && this.pending.length && performance.now() - t0 < budgetMs) {
      if (t0 - this.pendingSortT > 2000) {
        this.pending.sort((a, b) => this.distXZ(a, pos) - this.distXZ(b, pos));
        this.pendingSortT = t0;
      }
      while (this.pending.length && performance.now() - t0 < budgetMs) {
        if (this.distXZ(this.pending[0], pos) > lim) break; // el resto está aún más lejos
        const item = MeshWorkers.free(3);
        if (!item && !MeshWorkers.failed) break; // los hilos van llenos: al siguiente fotograma
        const k = this.pending.shift();
        if (this.chunks[k].built) continue;
        if (item) this.sendJob(k, item); else this.rebuild(k);
      }
    }
  }

  // Rehace los trozos marcados, del más cercano al más lejano. Los de cerca del jugador (NEAR_REBUILD bloques), aquí mismo y
  // en el acto: lo que cambia a tu lado (un bloque que pones, el agua que corre) tiene que verse ya. Los demás, en los
  // hilos de mallas (si están libres; si no, esperan al fotograma siguiente): rehacerlos aquí se comía el fotograma y
  // dejaba mucha memoria por limpiar, y con cientos de golpe (una tormenta, un cambio grande) daba tirones de cientos de ms.
  updateDirty(pos, budgetMs) {
    const keys = Array.from(this.dirty);
    const dist = (k) => {
      const c = this.chunks[k];
      const dx = c.cx * CHUNK + 8 - pos.x, dy = c.cy * CHUNK + 8 - pos.y, dz = c.cz * CHUNK + 8 - pos.z;
      return dx * dx + dy * dy + dz * dz;
    };
    keys.sort((a, b) => dist(a) - dist(b));
    const t0 = performance.now(), near = NEAR_REBUILD * NEAR_REBUILD;
    let busy = false;
    for (const k of keys) {
      if (!MeshWorkers.failed && dist(k) > near) {
        // Con un encargo ya en camino no se manda otro: se queda marcado y sale cuando vuelva el primero (si no, uno que
        // cambiase sin parar, como el agua que corre, podría no dibujarse nunca: cada encargo dejaría sin valor el anterior).
        if (busy || this.chunks[k].jobs) continue;
        const item = MeshWorkers.free(3);
        if (!item) { busy = true; continue; }   // los hilos van llenos: los lejanos, al fotograma siguiente
        this.dirty.delete(k);
        this.sendJob(k, item);
        continue;
      }
      if (performance.now() - t0 > budgetMs) continue;   // los cercanos que no caben, también al siguiente
      this.dirty.delete(k);
      this.rebuild(k);
    }
  }

  // Rehace todas las mallas poco a poco (al cambiar una opción gráfica), empezando por las cercanas.
  rebuildAll(pos) {
    MeshWorkers.config(); // los hilos también tienen que saber las opciones nuevas
    for (const c of this.chunks) { c.built = false; c.ver++; }
    this.ready.length = 0;
    this.pending = this.chunks.map((_, k) => k).sort((a, b) => this.distXZ(a, pos) - this.distXZ(b, pos));
    this.pendingSortT = performance.now();
  }

  updateVisibility(pos, distance) {
    const lim = distance + CHUNK * 1.5;
    for (const c of this.chunks) {
      const dx = c.cx * CHUNK + 8 - pos.x, dz = c.cz * CHUNK + 8 - pos.z;
      const v = dx * dx + dz * dz < lim * lim;
      if (v === c.visible) continue;
      c.visible = v;
      this.showChunk(c, v && c.occ);
    }
  }

  showChunk(c, v) {
    for (const slot of MESH_SLOTS) {
      const m = c[slot];
      if (!m) continue;
      // Si pasa a verse (al acercarse corriendo o volando), se sube ya a la tarjeta gráfica (ver warmUp).
      if (v && !m.visible) this.warmUp(m);
      m.visible = v;
    }
  }

  // Oculta los trozos imposibles de ver desde la cámara: se recorre el mundo desde ella, de trozo en trozo, solo
  // alejándose (una línea de visión no vuelve atrás) y solo entre caras comunicadas por huecos. No depende de hacia
  // dónde se mira, así que basta repetirlo al cambiar de trozo o cuando cambia algo del mundo.
  updateOcclusion(p) {
    const ccx = Math.floor(p.x / CHUNK), ccy = Math.floor(p.y / CHUNK), ccz = Math.floor(p.z / CHUNK);
    const { nx, ny, nz, seen, queue, conn, chunks, gridX, gridY, gridZ } = this;
    const outside = ccx < 0 || ccy < 0 || ccz < 0 || ccx >= nx || ccy >= ny || ccz >= nz;
    const key = outside ? -1 : this.key(ccx, ccy, ccz);
    const t = performance.now();
    if (this.occStale && t - this.occTime > 500) this.occDirty = true;
    if (key === this.occKey && !this.occDirty) return;
    this.occKey = key; this.occDirty = this.occStale = false; this.occTime = t;
    if (outside) { // desde fuera del mapa no hay nada que descartar
      for (const c of chunks) if (!c.occ) { c.occ = true; this.showChunk(c, c.visible); }
      return;
    }
    seen.fill(0);
    let head = 0, tail = 0;
    const step = [1, -1, this.nx * this.nz, -this.nx * this.nz, this.nx, -this.nx];
    const OPP = [1, 0, 3, 2, 5, 4];
    // Salida de la cámara: por todas las caras, y sin mirar la conectividad de su propio trozo.
    seen[key] = 64;
    for (let d = 0; d < 6; d++) {
      const x = ccx + (d === 0 ? 1 : d === 1 ? -1 : 0), y = ccy + (d === 2 ? 1 : d === 3 ? -1 : 0), z = ccz + (d === 4 ? 1 : d === 5 ? -1 : 0);
      if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue;
      const k = key + step[d], e = OPP[d];
      seen[k] |= 1 << e;
      queue[tail++] = k * 6 + e;
    }
    while (head < tail) {
      const q = queue[head++], e = q % 6, k = (q - e) / 6, m = conn[q];
      const kx = gridX[k], ky = gridY[k], kz = gridZ[k];
      for (let d = 0; d < 6; d++) {
        if (d === e || !(m & (1 << d))) continue;
        // Solo se avanza alejándose de la cámara en ese eje.
        const a = d >> 1, sgn = d & 1 ? -1 : 1;
        const rel = a === 0 ? kx - ccx : a === 1 ? ky - ccy : kz - ccz;
        if (rel * sgn < 0) continue;
        const nc = (a === 0 ? kx : a === 1 ? ky : kz) + sgn, lim = a === 0 ? nx : a === 1 ? ny : nz;
        if (nc < 0 || nc >= lim) continue;
        const nk = k + step[d], ne = OPP[d];
        if (seen[nk] & (1 << ne)) continue;
        seen[nk] |= 1 << ne;
        queue[tail++] = nk * 6 + ne;
      }
    }
    for (let k = 0; k < chunks.length; k++) {
      const c = chunks[k], v = seen[k] !== 0;
      if (v !== c.occ) { c.occ = v; this.showChunk(c, c.visible && v); }
    }
  }

  // Los espejos ven desde otro punto: mientras se dibujan se enseña todo lo que está dentro de la distancia.
  showAllForMirror(on) {
    for (const c of this.chunks) if (!c.occ && c.visible) this.showChunk(c, on);
  }

  // Bloques vigilados del trozo (posición en el mundo). Si aún no tiene malla, se buscan a mano.
  forEachMark(c, fn) {
    const bx = c.cx * CHUNK, by = c.cy * CHUNK, bz = c.cz * CHUNK;
    if (c.marks) { for (let i = 0; i < c.marks.length; i++) { const v = c.marks[i]; fn(bx + (v & 15), by + (v >> 8), bz + ((v >> 4) & 15)); } return; }
    const w = this.world;
    for (let y = by; y < Math.min(by + CHUNK, w.sy); y++) for (let z = bz; z < Math.min(bz + CHUNK, w.sz); z++) for (let x = bx; x < Math.min(bx + CHUNK, w.sx); x++)
      if (WATCHED[w.get(x, y, z)]) fn(x, y, z);
  }

  // La tarjeta gráfica ha perdido su memoria: las mallas ya no tienen copia aquí y hay que rehacerlas.
  contextLost(pos) {
    for (const c of this.chunks) for (const slot of MESH_SLOTS) if (c[slot]) { this.scene.remove(c[slot]); c[slot] = null; }
    this.rebuildAll(pos);
  }

  dispose() {
    MeshWorkers.managers.delete(this.id);
    for (const c of this.chunks) {
      for (const slot of ['solid', 'water', 'mirror', 'glass']) {
        if (c[slot]) { this.scene.remove(c[slot]); c[slot].geometry.dispose(); c[slot] = null; }
      }
    }
  }
}

// Entorno fuera del mapa: océano infinito, lecho de roca y nubes, como en el clásico.
function createEnvironment(world) {
  const group = new THREE.Group();
  const E = 1024, sx = world.sx, sz = world.sz, wl = world.waterLevel;
  const disposables = [];

  const repTex = (src) => {
    const t = new THREE.CanvasTexture(src);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    disposables.push(t);
    return t;
  };

  function rectsGeometry(rects, y, uvScale) {
    const pos = [], uv = [], idx = [];
    for (const [x0, z0, x1, z1] of rects) {
      const n = pos.length / 3;
      const pts = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
      for (const [x, z] of pts) { pos.push(x, y, z); uv.push(x * uvScale, z * uvScale); }
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    disposables.push(g);
    return g;
  }

  const outside = [[-E, -E, 0, sz + E], [sx, -E, sx + E, sz + E], [0, -E, sx, 0], [0, sz, sx, sz + E]];

  const bedMat = new THREE.MeshBasicMaterial({ map: repTex(Textures.tileCanvas(T.BEDROCK)), color: 0x9a9a9a });
  const waterMat = new THREE.MeshBasicMaterial({
    map: repTex(Textures.tileCanvas(T.WATER)), transparent: true, side: THREE.DoubleSide, depthWrite: false,
  });
  disposables.push(bedMat, waterMat);
  group.add(new THREE.Mesh(rectsGeometry(outside, wl - 2, 1), bedMat));
  const waterMesh = new THREE.Mesh(rectsGeometry(outside, wl - 0.1, 1), waterMat);
  waterMesh.renderOrder = 1;
  group.add(waterMesh);

  // Nubes: mapa celular repetible.
  const CN = 64;
  const cc = document.createElement('canvas');
  cc.width = cc.height = CN;
  const cg = cc.getContext('2d');
  const rnd = mulberry32(world.seed ^ 0x5eed);
  let cells = new Uint8Array(CN * CN).map(() => (rnd() < 0.42 ? 1 : 0));
  for (let it = 0; it < 4; it++) {
    const next = new Uint8Array(CN * CN);
    for (let y = 0; y < CN; y++) for (let x = 0; x < CN; x++) {
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++)
        n += cells[((y + dy + CN) % CN) * CN + ((x + dx + CN) % CN)];
      next[y * CN + x] = n >= 5 ? 1 : 0;
    }
    cells = next;
  }
  const img = cg.createImageData(CN, CN);
  for (let i = 0; i < CN * CN; i++) {
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 255;
    img.data[i * 4 + 3] = cells[i] ? 255 : 0;
  }
  cg.putImageData(img, 0, 0);
  const cloudTex = repTex(cc);
  const cloudMat = new THREE.MeshBasicMaterial({
    map: cloudTex, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, fog: false,
  });
  disposables.push(cloudMat);
  const clouds = new THREE.Mesh(rectsGeometry([[-E, -E, sx + E, sz + E]], world.sy + 8, 1 / (CN * 12)), cloudMat);
  clouds.renderOrder = 2;

  // Nubes en 3D: el mismo dibujo, pero cada celda es una caja de 12 x 4 x 12 bloques. Se hace una malla de
  // 3 x 3 repeticiones del dibujo que se recoloca alrededor de la cámara (así parecen infinitas).
  const CS = 12, CH = 4, TILE = CN * CS;
  const clouds3d = (() => {
    const pos = [], col = [], idx = [];
    const on = (x, y) => cells[((y % CN + CN) % CN) * CN + ((x % CN + CN) % CN)];
    const quad = (pts, shade) => {
      const n = pos.length / 3;
      for (const p of pts) { pos.push(p[0], p[1], p[2]); col.push(shade, shade, shade); }
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    };
    for (let cy = 0; cy < CN * 3; cy++) for (let cx = 0; cx < CN * 3; cx++) {
      if (!on(cx, cy)) continue;
      const x0 = cx * CS, x1 = x0 + CS, z0 = cy * CS, z1 = z0 + CS, y0 = 0, y1 = CH;
      quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], 1);       // arriba
      quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], 0.72);    // abajo
      if (!on(cx + 1, cy)) quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], 0.86);
      if (!on(cx - 1, cy)) quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], 0.86);
      if (!on(cx, cy + 1)) quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], 0.8);
      if (!on(cx, cy - 1)) quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], 0.8);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(new THREE.Uint32BufferAttribute(idx, 1));
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.88, fog: false });
    disposables.push(g, m);
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    return mesh;
  })();
  let cloudDrift = 0;
  group.add(clouds3d);

  // Horizonte lejano: el terreno visto desde lejos, una casilla cada HS bloques con el color del mapa.
  // Solo se dibuja más allá de la distancia de visión (los bloques de verdad tapan lo de cerca).
  const HS = 4, hw = Math.ceil(sx / HS) + 1, hd = Math.ceil(sz / HS) + 1;
  const hUniforms = { uCam: { value: new THREE.Vector3() }, uInner: { value: 1e9 } };
  const hMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  hMat.onBeforeCompile = (sh) => {
    sh.uniforms.uCam = hUniforms.uCam; sh.uniforms.uInner = hUniforms.uInner;
    sh.vertexShader = 'varying vec2 vWXZ;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vWXZ = position.xz;');
    sh.fragmentShader = 'uniform vec3 uCam;\nuniform float uInner;\nvarying vec2 vWXZ;\n' +
      sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (distance(vWXZ, uCam.xz) < uInner) discard;');
  };
  const hGeo = new THREE.BufferGeometry();
  hGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(hw * hd * 3), 3));
  hGeo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(hw * hd * 3), 3));
  {
    const idx = new Uint32Array((hw - 1) * (hd - 1) * 6);
    let k = 0;
    for (let j = 0; j < hd - 1; j++) for (let i = 0; i < hw - 1; i++) {
      const a = j * hw + i, b = a + 1, c = a + hw, d = c + 1;
      idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d;
    }
    hGeo.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  disposables.push(hGeo, hMat);
  const horizon = new THREE.Mesh(hGeo, hMat);
  horizon.frustumCulled = false;
  horizon.visible = false;
  group.add(horizon);
  let horizonBuilt = false;
  // Calcula alturas y colores de toda la malla (unas decenas de ms en un mundo de 512 x 512).
  function rebuildHorizon() {
    const pos = hGeo.attributes.position.array, col = hGeo.attributes.color.array;
    for (let j = 0; j < hd; j++) for (let i = 0; i < hw; i++) {
      const x = Math.min(sx - 1, i * HS), z = Math.min(sz - 1, j * HS), k = (j * hw + i) * 3;
      const top = WorldMap.topAt(world, x, z), c = WorldMap.columnColor(world, x, z);
      // Un poco por debajo de la superficie, para que los bloques de verdad queden siempre delante.
      pos[k] = i * HS; pos[k + 1] = top.y + 1 - 0.8; pos[k + 2] = j * HS;
      col[k] = Math.min(1, c[0] / 255); col[k + 1] = Math.min(1, c[1] / 255); col[k + 2] = Math.min(1, c[2] / 255);
    }
    hGeo.attributes.position.needsUpdate = true;
    hGeo.attributes.color.needsUpdate = true;
    hGeo.computeBoundingSphere();
    horizonBuilt = true;
  }

  // Sol, luna y estrellas: siguen a la cámara para parecer infinitamente lejos.
  const skyGroup = new THREE.Group();
  const spriteTex = (draw) => {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    draw(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c);
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    disposables.push(t);
    return t;
  };
  const skyQuad = (tex, size) => {
    const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false, depthWrite: false });
    const g = new THREE.PlaneGeometry(size, size);
    disposables.push(m, g);
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = -1;
    skyGroup.add(mesh);
    return mesh;
  };
  const sun = skyQuad(spriteTex((g) => {
    g.fillStyle = 'rgba(255,240,180,0.35)'; g.fillRect(2, 2, 28, 28);
    g.fillStyle = '#fff6c8'; g.fillRect(6, 6, 20, 20);
    g.fillStyle = '#ffffff'; g.fillRect(10, 10, 12, 12);
  }), 60);
  const moon = skyQuad(spriteTex((g) => {
    g.fillStyle = '#e8ecf4'; g.fillRect(6, 6, 20, 20);
    g.fillStyle = '#b8bfcc'; g.fillRect(10, 9, 5, 4); g.fillRect(17, 15, 6, 5); g.fillRect(9, 19, 4, 3);
  }), 45);
  {
    const pos = [];
    const r = mulberry32(12345);
    for (let i = 0; i < 900; i++) {
      const u = r() * 2 - 1, th = r() * Math.PI * 2, k = Math.sqrt(1 - u * u);
      pos.push(Math.cos(th) * k * 450, u * 450, Math.sin(th) * k * 450);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false });
    disposables.push(g, m);
    var stars = new THREE.Points(g, m);
    stars.renderOrder = -2;
    skyGroup.add(stars);
  }
  group.add(clouds);

  return {
    group,
    sky: skyGroup,
    // Horizonte lejano: encendido o no, y desde qué distancia (la de visión) se dibuja.
    setHorizon(on, inner) {
      horizon.visible = on;
      hUniforms.uInner.value = inner;
      if (on && !horizonBuilt) rebuildHorizon();
    },
    rebuildHorizon() { if (horizon.visible) rebuildHorizon(); else horizonBuilt = false; },
    // st: estado del cielo calculado por el juego (luz del día, ángulo del sol, estrellas).
    update(dt, st, cam) {
      hUniforms.uCam.value.copy(cam);
      if (horizon.visible) hMat.color.copy(st.light).multiplyScalar(0.92);
      cloudTex.offset.x += dt * 0.0012;
      cloudMat.color.setScalar(0.22 + 0.78 * st.daylight);
      // Tipo de nubes según las opciones: '3d', 'planas' o 'ninguna'.
      const kind = CONFIG.graphics.clouds;
      // Con niebla, las nubes y el sol se pierden poco a poco.
      const see = 1 - Math.min(1, (st.fog || 0) * 1.6);
      clouds.visible = kind === 'planas' && see > 0.02;
      clouds3d.visible = kind === '3d' && see > 0.02;
      clouds3d.material.transparent = see < 1;
      clouds3d.material.opacity = see;
      cloudMat.opacity = see;
      if (clouds3d.visible) {
        cloudDrift = (cloudDrift + dt * 0.9) % TILE;
        clouds3d.position.set((Math.floor((cam.x - cloudDrift) / TILE) - 1) * TILE + cloudDrift, world.sy + 8, (Math.floor(cam.z / TILE) - 1) * TILE);
        // Con lluvia o tormenta, nubes más grises.
        clouds3d.material.color.setScalar((0.22 + 0.78 * st.daylight) * (1 - 0.35 * (st.rain || 0)));
      }
      bedMat.color.setScalar(0.6 * (0.15 + 0.85 * st.daylight));
      waterMat.color.setScalar(0.15 + 0.85 * st.daylight);
      skyGroup.position.copy(cam);
      const a = st.sunAngle, R = 400;
      sun.position.set(Math.cos(a) * R, Math.sin(a) * R, 0);
      moon.position.set(-Math.cos(a) * R, -Math.sin(a) * R, 0);
      skyGroup.updateMatrixWorld();
      sun.lookAt(cam);
      moon.lookAt(cam);
      stars.rotation.z = a;
      stars.material.opacity = st.starAlpha;
      stars.visible = st.starAlpha > 0.01 && see > 0.3;
      sun.visible = moon.visible = see > 0.3;
    },
    dispose() { for (const d of disposables) d.dispose(); },
  };
}
