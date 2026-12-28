'use strict';
// Marca de este arranque, para los archivos del hilo de mallas (ver más abajo).
const MESH_WORKER_STAMP = Date.now().toString(36);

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
        // (Con una marca nueva en cada arranque: el navegador no le da al hilo copias viejas de sus archivos de la caché, que
        // Ctrl+F5 no siempre renueva; si no, el hilo dibujaba con las piezas de antes de un cambio. mesh-worker.js la pasa a
        // sus importScripts.)
        const w = new Worker('js/mesh-worker.js?v=' + MESH_WORKER_STAMP);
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
  // Zoom (versión 12): con el zoom se dibujan de verdad, más lejos que la distancia de visión, los trozos que caen en lo que
  // se mira (cone: dirección x, z en el suelo, coseno del medio ángulo y hasta dónde). null, sin zoom.
  setCone(cone) { this.cone = cone; }
  inCone(c, pos) {
    const K = this.cone, dx = c.cx * CHUNK + 8 - pos.x, dz = c.cz * CHUNK + 8 - pos.z, d = Math.hypot(dx, dz);
    // (el trozo entero: su centro, con un margen de medio trozo)
    return d < CHUNK * 2 || (dx * K.x + dz * K.z) / d >= K.cos - CHUNK / d;
  }
  // Hasta dónde están ya hechos todos los trozos del cono (para que el horizonte lejano se retire solo hasta ahí).
  coneReady(pos, distance) {
    const K = this.cone;
    if (!K) return distance;
    let r = K.far;
    for (const c of this.chunks) {
      if (c.built) continue;
      const d = Math.hypot(c.cx * CHUNK + 8 - pos.x, c.cz * CHUNK + 8 - pos.z);
      if (d <= distance || d >= r || !this.inCone(c, pos)) continue;
      r = d;
    }
    return Math.max(distance, r - CHUNK);
  }

  update(pos, budgetMs, distance = Infinity) {
    this.coolDown();   // las del fotograma anterior ya se han dibujado (y subido) una vez
    const lim = (distance + CHUNK * 1.5) ** 2, far = this.cone ? (this.cone.far + CHUNK * 1.5) ** 2 : lim;
    const t0 = performance.now();
    if (this.dirty.size) this.updateDirty(pos, budgetMs);
    if (this.ready.length || this.lost.length) this.applyReady(budgetMs);
    // Chunks aún sin construir: se reordenan de vez en cuando según dónde esté el jugador.
    if (this.pending && this.pending.length && performance.now() - t0 < budgetMs) {
      if (t0 - this.pendingSortT > 2000) {
        this.pending.sort((a, b) => this.distXZ(a, pos) - this.distXZ(b, pos));
        this.pendingSortT = t0;
      }
      // (Más allá de la distancia de visión, solo los del cono del zoom: los demás se saltan, sin sacarlos de la lista.)
      let i = 0;
      while (i < this.pending.length && performance.now() - t0 < budgetMs) {
        const d2 = this.distXZ(this.pending[i], pos);
        if (d2 > far) break; // el resto está aún más lejos
        if (d2 > lim && !this.inCone(this.chunks[this.pending[i]], pos)) { i++; continue; }
        const item = MeshWorkers.free(3);
        if (!item && !MeshWorkers.failed) break; // los hilos van llenos: al siguiente fotograma
        const k = this.pending.splice(i, 1)[0];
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
    const lim = distance + CHUNK * 1.5, far = this.cone ? this.cone.far + CHUNK * 1.5 : lim;
    for (const c of this.chunks) {
      const dx = c.cx * CHUNK + 8 - pos.x, dz = c.cz * CHUNK + 8 - pos.z, d2 = dx * dx + dz * dz;
      const v = d2 < lim * lim || (d2 < far * far && this.inCone(c, pos));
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
  // Sin memoria de vídeo (Game.gpuTrouble): se tiran todas las mallas (también de la tarjeta) y se rehacen.
  reupload(pos) {
    for (const c of this.chunks) for (const slot of MESH_SLOTS) if (c[slot]) { this.scene.remove(c[slot]); c[slot].geometry.dispose(); c[slot] = null; }
    this.rebuildAll(pos);
  }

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

  // Horizonte lejano (versión 12): el mundo visto desde lejos como columnas de bloques gruesos. Cada trozo de HC x HC
  // bloques (2 x 2; en mundos de más de 512 x 512, 4 x 4) es una columna maciza hasta lo más alto que tenga, con techo plano
  // y paredes rectas: una torre sigue siendo una torre (cuadrada) y un acantilado, una pared. El techo, del color medio de
  // la textura de lo que hay arriba (WorldMap.tileColor); las paredes, del de lo que hay a esa altura en la columna (por
  // tramos de 6 bloques: una torre de piedra con tejado rojo se ve de piedra), cada cara un poco más oscura según hacia
  // dónde mire, como los bloques. (Colores medios y no texturas: a esa distancia un bloque son dos o tres píxeles; con la
  // textura entera parpadearía.) Va por trozos de HT x HT bloques, cada uno su malla; se hacen poco a poco (unos ms por
  // fotograma, del más cercano al más lejano), y al construir solo se rehacen los trozos tocados. Solo se dibuja más allá
  // de la distancia de visión (los bloques de verdad tapan lo de cerca).
  const HC = sx * sz <= 512 * 512 * 1.01 ? 2 : 4, HT = 32, htx = Math.ceil(sx / HT), htz = Math.ceil(sz / HT);
  const hUniforms = { uCam: { value: new THREE.Vector3() }, uInner: { value: 1e9 } };
  const hMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  hMat.onBeforeCompile = (sh) => {
    sh.uniforms.uCam = hUniforms.uCam; sh.uniforms.uInner = hUniforms.uInner;
    sh.vertexShader = 'attribute float hUp;\nvarying vec2 vWXZ;\nvarying float vHUp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vWXZ = position.xz;\n  vHUp = hUp;');
    sh.fragmentShader = 'uniform vec3 uCam;\nuniform float uInner;\nvarying vec2 vWXZ;\nvarying float vHUp;\n' +
      sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (distance(vWXZ, uCam.xz) < uInner) discard;');
    // Las estaciones (seasons.js), a lo lejos también: lo verde, pardo en otoño; y en invierno, nevado lo que mira hacia
    // arriba (vHUp) y las laderas verdes (de lejos, de un monte se ven sobre todo los lados), pero no las paredes de torres y
    // castillos; el agua, nunca.
    if (typeof Seasons !== 'undefined') {
      sh.uniforms.uSeason = Seasons.uniforms.uSeason;
      sh.fragmentShader = 'uniform vec4 uSeason;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' +
        '  bool hGreen = diffuseColor.g > diffuseColor.r * 1.1 && diffuseColor.g > diffuseColor.b;\n' +
        '  float hLum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));\n' +
        '  if (hGreen) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.55, 0.18) * hLum * 2.0, uSeason.z * 0.7);\n' +
        '  if (!(diffuseColor.b > diffuseColor.r * 1.2 && diffuseColor.b > diffuseColor.g)) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.92, 0.97) * diffuse, uSeason.w * 0.85 * max(vHUp, hGreen ? 0.75 : 0.0));');
    }
  };
  disposables.push(hMat);
  const horizon = new THREE.Group();
  horizon.visible = false;
  group.add(horizon);
  const hTiles = new Array(htx * htz).fill(null), hDirty = new Set(), hTouched = new Set(), hCells = new Map();
  let horizonBuilt = false, hTileMs = 0;
  // Sombra de cada cara de pared (lados de DIR_XZ: z-, x+, z+, x-) y una pizca de variación por trozo (que no quede liso).
  const H_SIDE = [0.8, 0.64, 0.8, 0.64];
  const hJit = (i, j) => 0.955 + (((i * 73856093) ^ (j * 19349663)) >>> 0) % 10 * 0.009;
  const waterRGB = (depth) => { const k = Math.max(0.45, 1 - depth * 0.05); return [40 * k, 80 * k, 200 * k + 20]; };
  // Hojas (1) y troncos (2): los árboles no son columnas macizas (saldrían pilares marrones). Las copas van flotando a su
  // altura, el suelo se ve debajo y los troncos no se dibujan (de lejos no se ven).
  const H_TREE = new Uint8Array(BLOCKS.length);
  for (const d of BLOCKS) if (d && d.name) H_TREE[d.id] = /^Hojas/.test(d.name) ? 1 : /^Tronco/.test(d.name) ? 2 : 0;
  const idAt = (x, y, z) => world.data[(y * sz + z) * sx + x];
  // Lo que hay en el trozo (i, j): el suelo (su altura: lo más alto que no sea árbol, la columna donde está y el color de
  // arriba, la media de las columnas que llegan a lo alto) y, si lo hay, la copa (de dónde a dónde y su color). null si se
  // sale del mundo.
  function hCell(i, j) {
    if (i < 0 || j < 0 || i * HC >= sx || j * HC >= sz) return null;
    const key = j * htx * HT + i;
    let c = hCells.get(key);
    if (c) return c;
    let top = -1, cx = i * HC, cz = j * HC, ct = -1, cb = 1e9, lr = 0, lg = 0, lb = 0, ln = 0;
    const tops = [];
    for (let z = j * HC; z < Math.min(sz, j * HC + HC); z++) for (let x = i * HC; x < Math.min(sx, i * HC + HC); x++) {
      let t = WorldMap.topAt(world, x, z);
      if (t.id !== B.AIR && H_TREE[t.id]) {
        // Copa: de arriba hacia abajo mientras haya hojas (o aire entre ellas); luego, el tronco hasta el suelo.
        if (H_TREE[t.id] === 1) {
          const col = WorldMap.tileColor(BLOCKS[t.id].tex[2]);
          lr += col[0]; lg += col[1]; lb += col[2]; ln++;
          ct = Math.max(ct, t.y + 1);
          let y = t.y;
          while (y > 0 && H_TREE[idAt(x, y - 1, z)] === 1) y--;
          cb = Math.min(cb, y);
        }
        let y = t.y;
        while (y > 0 && (H_TREE[idAt(x, y, z)] || idAt(x, y, z) === B.AIR)) y--;
        t = { id: idAt(x, y, z), y };
      }
      tops.push([x, z, t]);
      if (t.id !== B.AIR && t.y > top) { top = t.y; cx = x; cz = z; }
    }
    // Cada columna: su altura y el color de arriba. Las que sobresalen más de 2 bloques de la más baja del trozo
    // (una muralla, una torre, una peña) van aparte, de 1 x 1 (subs): así no engordan al doble de lejos. El trozo, a la
    // altura de las demás.
    const cols = [];
    for (const [x, z, t] of tops) {
      if (t.id === B.AIR) continue;
      const def = BLOCKS[t.id], wat = def.liquidKind === 'water';
      const rgb = wat ? waterRGB(t.y - world.heightMap[z * sx + x]) : WorldMap.tileColor(def.tex[2]);
      cols.push({ x, z, h: t.y + (wat ? 0.875 : 1), col: [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255], wat });
    }
    const low = cols.length ? Math.min(...cols.map((q) => q.h)) : 0;
    const subs = cols.filter((q) => !q.wat && q.h > low + 2), rest = cols.filter((q) => !subs.includes(q));
    const hb = rest.length ? Math.max(...rest.map((q) => q.h)) : 0;
    let r = 0, g = 0, b = 0, n = 0;
    for (const q of rest) if (q.h >= hb - 1) { r += q.col[0]; g += q.col[1]; b += q.col[2]; n++; }
    const hi = rest.find((q) => q.h === hb) || { x: cx, z: cz };
    c = { h: hb, x: hi.x, z: hi.z, col: n ? [r / n, g / n, b / n] : [0.1, 0.1, 0.1], subs };
    if (ln && ct > c.h) c.canopy = { t: ct, b: Math.max(cb, c.h), col: [lr / ln / 255, lg / ln / 255, lb / ln / 255] };
    hCells.set(key, c);
    return c;
  }
  function drawnH(x, z) {
    const c = hCell(Math.floor(x / HC), Math.floor(z / HC));
    if (!c) return -1;
    const s = c.subs.find((q) => q.x === x && q.z === z);
    return s ? s.h : c.h;
  }
  // Color de la pared del trozo c a la altura y: lo primero que haya en su columna de ahí hacia abajo (6 bloques como
  // mucho); si nada, el de arriba.
  function hSide(c, y) {
    for (let yy = Math.min(world.sy - 1, y); yy >= Math.max(0, y - 6); yy--) {
      const id = world.data[(yy * sz + c.z) * sx + c.x];
      if (id === B.AIR || H_TREE[id]) continue;
      const def = BLOCKS[id];
      if (def.shape === 'cross') continue;
      const col = def.liquidKind === 'water' ? waterRGB(4) : WorldMap.tileColor(def.tex[0]);
      return [col[0] / 255, col[1] / 255, col[2] / 255];
    }
    return c.col;
  }
  function hBuildTile(ti, tj) {
    const pos = [], col = [], idx = [], up = [];   // (up: 1 en las caras de arriba, para la nieve de las estaciones)
    const quad = (pts, rgb, k) => {
      const base = pos.length / 3, flat = pts.every((q) => q[1] === pts[0][1]) ? 1 : 0;
      for (const p of pts) { pos.push(p[0], p[1], p[2]); col.push(rgb[0] * k, rgb[1] * k, rgb[2] * k); up.push(flat); }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    const n = HT / HC;
    for (let jj = 0; jj < n; jj++) for (let ii = 0; ii < n; ii++) {
      const i = ti * n + ii, j = tj * n + jj, c = hCell(i, j);
      if (!c) continue;
      const x0 = i * HC, x1 = Math.min(sx, x0 + HC), z0 = j * HC, z1 = Math.min(sz, z0 + HC), y = c.h - 0.04, jit = hJit(i, j);
      // Techo: con los de su derecha de la misma altura y el mismo color, una sola pieza (lo hace el primero de la fila).
      const same = (o) => o && o.h === c.h && o.col[0] === c.col[0] && o.col[1] === c.col[1] && o.col[2] === c.col[2];
      if (!(ii > 0 && same(hCell(i - 1, j)))) {
        let e = ii;
        while (e + 1 < n && same(hCell(ti * n + e + 1, j))) e++;
        // (sin variación: juntos en filas, cada fila con la suya haría rayas)
        quad([[x0, y, z0], [Math.min(sx, (ti * n + e + 1) * HC), y, z0], [Math.min(sx, (ti * n + e + 1) * HC), y, z1], [x0, y, z1]], c.col, 1);
      }
      for (let d = 0; d < 4; d++) {
        const [dx, dz] = DIR_XZ[d], nb = hCell(i + dx, j + dz), hn = nb ? nb.h - 0.04 : Math.min(y, world.waterLevel);
        if (hn >= y - 0.01) continue;
        // La pared, por tramos de 6 bloques (cada uno con el material que haya a su altura).
        for (let ya = hn; ya < y - 0.01; ya += 6) {
          const yb = Math.min(y, ya + 6), rgb = hSide(c, Math.floor((ya + yb) / 2)), k = H_SIDE[d] * jit;
          if (d === 0) quad([[x0, ya, z0], [x1, ya, z0], [x1, yb, z0], [x0, yb, z0]], rgb, k);
          else if (d === 1) quad([[x1, ya, z0], [x1, ya, z1], [x1, yb, z1], [x1, yb, z0]], rgb, k);
          else if (d === 2) quad([[x0, ya, z1], [x1, ya, z1], [x1, yb, z1], [x0, yb, z1]], rgb, k);
          else quad([[x0, ya, z0], [x0, ya, z1], [x0, yb, z1], [x0, yb, z0]], rgb, k);
        }
      }
      // Las columnas que van aparte (1 x 1): techo y paredes desde lo que se dibuje a su lado (o el trozo) hasta arriba.
      for (const s of c.subs) {
        const sy = s.h - 0.04, sx0 = s.x, sx1 = s.x + 1, sz0 = s.z, sz1 = s.z + 1;
        quad([[sx0, sy, sz0], [sx1, sy, sz0], [sx1, sy, sz1], [sx0, sy, sz1]], s.col, jit);
        for (let d = 0; d < 4; d++) {
          const [dx, dz] = DIR_XZ[d], nh = drawnH(s.x + dx, s.z + dz), from = Math.max(nh < 0 ? c.h : nh, c.h) - 0.04;
          if (from >= sy - 0.01) continue;
          for (let ya = from; ya < sy - 0.01; ya += 6) {
            const yb = Math.min(sy, ya + 6), rgb = hSide(s, Math.floor((ya + yb) / 2)), k = H_SIDE[d] * jit;
            if (d === 0) quad([[sx0, ya, sz0], [sx1, ya, sz0], [sx1, yb, sz0], [sx0, yb, sz0]], rgb, k);
            else if (d === 1) quad([[sx1, ya, sz0], [sx1, ya, sz1], [sx1, yb, sz1], [sx1, yb, sz0]], rgb, k);
            else if (d === 2) quad([[sx0, ya, sz1], [sx1, ya, sz1], [sx1, yb, sz1], [sx0, yb, sz1]], rgb, k);
            else quad([[sx0, ya, sz0], [sx0, ya, sz1], [sx0, yb, sz1], [sx0, yb, sz0]], rgb, k);
          }
        }
      }
      // La copa: una caja flotando, con sus lados donde no la tape la de al lado (que llegue igual de alto y de bajo).
      const cp = c.canopy;
      if (cp) {
        const t = cp.t - 0.04, b0 = cp.b;
        quad([[x0, t, z0], [x1, t, z0], [x1, t, z1], [x0, t, z1]], cp.col, jit);
        if (b0 > y + 0.05) quad([[x0, b0, z0], [x1, b0, z0], [x1, b0, z1], [x0, b0, z1]], cp.col, 0.5 * jit);
        for (let d = 0; d < 4; d++) {
          const [dx, dz] = DIR_XZ[d], nb = hCell(i + dx, j + dz), nc = nb && nb.canopy;
          if (nc && nc.t >= cp.t && nc.b <= cp.b) continue;
          const k = H_SIDE[d] * 0.92 * jit, ya = b0, yb = t;
          if (d === 0) quad([[x0, ya, z0], [x1, ya, z0], [x1, yb, z0], [x0, yb, z0]], cp.col, k);
          else if (d === 1) quad([[x1, ya, z0], [x1, ya, z1], [x1, yb, z1], [x1, yb, z0]], cp.col, k);
          else if (d === 2) quad([[x0, ya, z1], [x1, ya, z1], [x1, yb, z1], [x0, yb, z1]], cp.col, k);
          else quad([[x0, ya, z0], [x0, ya, z1], [x0, yb, z1], [x0, yb, z0]], cp.col, k);
        }
      }
    }
    const t = tj * htx + ti, old = hTiles[t];
    if (old) { horizon.remove(old); old.geometry.dispose(); }
    if (!idx.length) { hTiles[t] = null; return; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('hUp', new THREE.Float32BufferAttribute(up, 1));
    g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, hMat);
    m.frustumCulled = true;
    horizon.add(m);
    hTiles[t] = m;
  }
  // Todo de nuevo (al encender, o si no se sabe qué ha cambiado).
  function rebuildHorizon() {
    hCells.clear(); hTouched.clear();
    for (let t = 0; t < htx * htz; t++) hDirty.add(t);
    horizonBuilt = true;
  }
  // Solo los trozos tocados (y los de al lado, por sus paredes): se olvida lo que había en ellos y se rehacen.
  function rebuildTouched() {
    for (const t of hTouched) {
      const ti = t % htx, tj = Math.floor(t / htx), n = HT / HC;
      for (let j = tj * n - 1; j <= tj * n + n; j++) for (let i = ti * n - 1; i <= ti * n + n; i++) hCells.delete(j * htx * HT + i);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = ti + di, b2 = tj + dj; if (a >= 0 && b2 >= 0 && a < htx && b2 < htz) hDirty.add(b2 * htx + a); }
    }
    hTouched.clear();
  }
  // Unos ms por fotograma: los trozos pendientes, del más cercano a la cámara al más lejano.
  function hWork(cam, budget) {
    if (!hDirty.size) return;
    const t0 = performance.now(), list = [...hDirty].map((t) => [t, Math.hypot((t % htx + 0.5) * HT - cam.x, (Math.floor(t / htx) + 0.5) * HT - cam.z)]).sort((p, q) => p[1] - q[1]);
    const n = HT / HC;
    for (const [t] of list) {
      const ti = t % htx, tj = Math.floor(t / htx);
      // Lo que hay en sus trozos (y en el borde de alrededor, por las paredes), sin pasarse del tiempo: si no da, sigue en
      // el fotograma siguiente (lo calculado se queda en hCells).
      for (let j = tj * n - 1; j <= tj * n + n; j++) for (let i = ti * n - 1; i <= ti * n + n; i++) {
        hCell(i, j);
        if (performance.now() - t0 > budget) return;
      }
      const tt = performance.now();
      hBuildTile(ti, tj);
      hTileMs = Math.max(hTileMs, performance.now() - tt);
      hDirty.delete(t);
      if (performance.now() - t0 > budget) break;
    }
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
  // La luna, con sus ocho fases (firmament.js), y para los eclipses: el disco que tapa el sol y su corona (van con él).
  const moonTex = [0, 1, 2, 3, 4, 5, 6, 7].map((p) => spriteTex((g) => Firmament.drawMoon(g, p)));
  const moon = skyQuad(moonTex[0], 45);
  const corona = skyQuad(spriteTex((g) => {
    const r = g.createRadialGradient(16, 16, 5, 16, 16, 16);
    r.addColorStop(0, 'rgba(235,242,255,1)'); r.addColorStop(0.25, 'rgba(200,218,255,0.5)'); r.addColorStop(1, 'rgba(170,195,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  }), 150);
  const shade = skyQuad(spriteTex((g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 32, 32); }), 39);
  corona.renderOrder = -0.95; shade.renderOrder = -0.9; sun.add(corona, shade); corona.position.z = 1; shade.position.z = 2;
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
  // (A escala: más lejos que el horizonte lejano, para que las montañas los tapen. Hasta la versión 12 no se añadían a la escena: no se veían.)
  skyGroup.scale.setScalar(3); group.add(skyGroup);

  return {
    group,
    sky: skyGroup,
    // Horizonte lejano: encendido o no, y desde qué distancia (la de visión) se dibuja.
    setHorizon(on, inner) {
      horizon.visible = on;
      hUniforms.uInner.value = inner;
      if (on && !horizonBuilt) rebuildHorizon();
    },
    // Lo que ha cambiado: si se sabe dónde (markHorizonAt), solo esos trozos; si no, todo.
    rebuildHorizon() { if (!horizon.visible) { horizonBuilt = false; return; } if (hTouched.size) rebuildTouched(); else rebuildHorizon(); },
    setHorizonInner(inner) { hUniforms.uInner.value = inner; },
    markHorizonAt(x, z) { if (x >= 0 && z >= 0 && x < sx && z < sz) hTouched.add(Math.floor(z / HT) * htx + Math.floor(x / HT)); },
    // (Para las pruebas: cuántos trozos quedan por hacer y cuántos hay hechos.)
    horizonStats(reset) { const s = { pending: hDirty.size, tiles: hTiles.filter(Boolean).length, cell: HC, tileMs: Math.round(hTileMs) }; if (reset) hTileMs = 0; return s; },
    // st: estado del cielo calculado por el juego (luz del día, ángulo del sol, estrellas).
    update(dt, st, cam) {
      hUniforms.uCam.value.copy(cam);
      if (horizon.visible) { hMat.color.copy(st.light).multiplyScalar(0.92); hWork(cam, 4); }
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
      // Fases y eclipses (Firmament.apply): el disco cruza el sol, del color del cielo hasta que lo tapa; la luna se pone roja.
      moon.material.map = moonTex[st.phase || 0];
      const E = st.eclipse, on = !!E && E.sun !== null, dark = st.cover || 0, red = st.red || 0;
      shade.visible = corona.visible = on;
      if (on) { shade.position.x = E.sun * 48; shade.material.color.copy(st.skyColor).multiplyScalar(1 - 0.95 * dark ** 8); corona.material.opacity = Math.max(0, dark - 0.8) * 5; sun.material.opacity = 1 - 0.75 * Math.max(0, dark - 0.8) * 5; } else sun.material.opacity = 1;
      moon.material.color.setRGB(1 - 0.18 * red, 1 - 0.68 * red, 1 - 0.8 * red);
    },
    dispose() { for (const d of disposables) d.dispose(); },
  };
}
