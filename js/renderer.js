'use strict';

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
          this.chunks.push({ cx, cy, cz, solid: null, water: null, glass: null, visible: true });
    this.dirty = new Set();
    this.rebuilt = 0;
  }

  key(cx, cy, cz) { return (cy * this.nz + cz) * this.nx + cx; }

  markChunk(cx, cy, cz) {
    if (cx < 0 || cy < 0 || cz < 0 || cx >= this.nx || cy >= this.ny || cz >= this.nz) return;
    this.dirty.add(this.key(cx, cy, cz));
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

  setMesh(c, slot, builder, material) {
    const old = c[slot];
    if (old) {
      old.geometry.dispose();
      if (builder.count === 0) { this.scene.remove(old); c[slot] = null; return; }
      old.geometry = builder.toGeometry();
      for (const ch of old.children) ch.geometry = old.geometry;
      return;
    }
    if (builder.count === 0) return;
    const m = new THREE.Mesh(builder.toGeometry(), material);
    m.matrixAutoUpdate = false;
    m.visible = c.visible;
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
  }

  rebuild(k) {
    const c = this.chunks[k];
    const { solid, water, mirror, glass } = meshChunk(this.world, c.cx, c.cy, c.cz);
    this.setMesh(c, 'solid', solid, this.materials.solid);
    this.setMesh(c, 'water', water, this.materials.water);
    this.setMesh(c, 'mirror', mirror, this.materials.mirror);
    this.setMesh(c, 'glass', glass, this.materials.glass);
    c.built = true;
    this.rebuilt++;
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
    for (let i = 0; i < nNear; i++) {
      this.rebuild(order[i]);
      if (performance.now() - last > 30) {
        progress(i / nNear);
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
    const lim = (distance + CHUNK * 1.5) ** 2;
    const t0 = performance.now();
    if (this.dirty.size) this.updateDirty(pos, budgetMs);
    // Chunks aún sin construir: se reordenan de vez en cuando según dónde esté el jugador.
    if (this.pending && this.pending.length && performance.now() - t0 < budgetMs) {
      if (t0 - this.pendingSortT > 2000) {
        this.pending.sort((a, b) => this.distXZ(a, pos) - this.distXZ(b, pos));
        this.pendingSortT = t0;
      }
      while (this.pending.length && performance.now() - t0 < budgetMs) {
        if (this.distXZ(this.pending[0], pos) > lim) break; // el resto está aún más lejos
        const k = this.pending.shift();
        if (!this.chunks[k].built) this.rebuild(k);
      }
    }
  }

  updateDirty(pos, budgetMs) {
    const keys = Array.from(this.dirty);
    const dist = (k) => {
      const c = this.chunks[k];
      const dx = c.cx * CHUNK + 8 - pos.x, dy = c.cy * CHUNK + 8 - pos.y, dz = c.cz * CHUNK + 8 - pos.z;
      return dx * dx + dy * dy + dz * dz;
    };
    keys.sort((a, b) => dist(a) - dist(b));
    const t0 = performance.now();
    for (const k of keys) {
      this.dirty.delete(k);
      this.rebuild(k);
      if (performance.now() - t0 > budgetMs) break;
    }
  }

  // Rehace todas las mallas poco a poco (al cambiar una opción gráfica), empezando por las cercanas.
  rebuildAll(pos) {
    for (const c of this.chunks) c.built = false;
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
      if (c.solid) c.solid.visible = v;
      if (c.water) c.water.visible = v;
      if (c.mirror) c.mirror.visible = v;
      if (c.glass) c.glass.visible = v;
    }
  }

  dispose() {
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
      clouds.visible = kind === 'planas';
      clouds3d.visible = kind === '3d';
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
      stars.visible = st.starAlpha > 0.01;
    },
    dispose() { for (const d of disposables) d.dispose(); },
  };
}
