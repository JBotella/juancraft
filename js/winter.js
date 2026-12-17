'use strict';

// =====================================================================
//  Detalles del invierno (y del frío): los estanques se hielan, las pisadas dejan huella en la nieve y sale vaho al respirar.
//  Nada de esto cambia el mundo ni se guarda: es solo mientras es invierno.
//   - Hielo: en el agua quieta a cielo abierto de hasta WINTER.pondMax bloques de superficie (estanques, fuentes, fosos
//     pequeños); el mar, los lagos y los ríos, no. Se dibuja en el sombreador del agua (Seasons.ice) y se puede andar por
//     encima (World.iceBox). Se rompe al caer fuerte, con una explosión o con una barca, y al rato se vuelve a helar.
//   - Huellas: un plano pequeño con la forma del pie, que se borra poco a poco (antes si nieva).
//   - Vaho: una nubecilla al respirar, el jugador y los animales cercanos.
// =====================================================================

const WINTER = {
  pondMax: 800,      // superficie (bloques) del estanque más grande que se hiela
  check: 4,          // segundos como poco entre una revisión y otra del hielo (si ha cambiado el agua o un techo)
  refreeze: 45,      // segundos que tarda en volver a helarse un agujero
  breakSpeed: 13,    // a más velocidad que esta al caer (unos 2,5 bloques), el hielo se rompe
  prints: 500,       // huellas a la vez
  printLife: 100,    // segundos que dura una huella (la mitad si está nevando)
  stride: 0.72,      // bloques entre pisada y pisada
};

class Winter {
  constructor(game) {
    this.g = game;
    this.holes = new Map();   // columna -> cuándo se vuelve a helar
    this.on = false; this.timer = 0; this.seen = '';
    // Huellas: cuatro vértices cada una, en una sola malla.
    const N = WINTER.prints, g = new THREE.BufferGeometry();
    this.pos = new Float32Array(N * 12); this.col = new Float32Array(N * 16);
    const uv = new Float32Array(N * 8), idx = [];
    for (let i = 0; i < N; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.geo = g; this.uv = uv;
    const m = new THREE.MeshBasicMaterial({ map: Winter.texture(), vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.visible = false;
    game.scene.add(this.mesh);
    this.reset();
  }

  // Dos dibujos de 8 x 16: la suela de una bota (u 0-0,5) y la pata de un animal (0,5-1).
  static texture() {
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const k = c.getContext('2d');
    k.fillStyle = '#fff';
    for (const [x, y, w, h] of [[2, 1, 4, 1], [1, 2, 6, 6], [2, 8, 4, 2], [2, 11, 4, 3], [3, 14, 2, 1], [10, 6, 4, 5], [9, 7, 6, 3], [9, 3, 2, 2], [13, 3, 2, 2]]) k.fillRect(x, y, w, h);
    const t = new THREE.CanvasTexture(c);
    t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    return t;
  }

  reset() {
    this.list = []; this.next = 0; this.holes.clear(); this.seen = ''; this.side = 1; this.walk = null; this.breathT = 2; this.fadeT = 0;
    this.col.fill(0); this.geo.attributes.color.needsUpdate = true;
    this.mesh.visible = false;
    const w = this.g.world;
    if (w) { w.ice = null; w.iceVer = (w.iceVer || 0) + 1; }
  }

  // ---------- Hielo ----------
  // Qué columnas están heladas: se busca el agua quieta que da al cielo, junta por charcos, y los grandes se descartan.
  freeze() {
    const w = this.g.world, { sx, sz, data } = w, layer = sx * sz, now = performance.now() / 1000;
    w.flushRain();
    const ice = new Uint8Array(layer), ys = w.iceY && w.iceY.length === layer ? w.iceY.fill(-1) : (w.iceY = new Int16Array(layer).fill(-1));
    for (let c = 0; c < layer; c++) {
      let y = w.rainMap[c] + 1;
      if (data[y * layer + c] !== B.WATER) continue;
      while (y + 1 < w.sy && BLOCKS[data[(y + 1) * layer + c]].liquidKind === 'water') y++;
      if (data[y * layer + c] === B.WATER) ys[c] = y;   // (el agua que corre no se hiela)
    }
    const done = new Uint8Array(layer), queue = new Int32Array(layer);
    for (let s = 0; s < layer; s++) {
      if (ys[s] < 0 || done[s]) continue;
      let n = 1, edge = false;
      queue[0] = s; done[s] = 1;
      for (let i = 0; i < n; i++) {
        const c = queue[i], x = c % sx, z = (c - x) / sx;
        if (x === 0 || z === 0 || x === sx - 1 || z === sz - 1) edge = true;   // (sigue fuera del mundo: el mar)
        for (const q of [x > 0 ? c - 1 : -1, x < sx - 1 ? c + 1 : -1, z > 0 ? c - sx : -1, z < sz - 1 ? c + sx : -1]) if (q >= 0 && !done[q] && ys[q] === ys[s]) { done[q] = 1; queue[n++] = q; }
      }
      if (edge || n > WINTER.pondMax) continue;
      for (let i = 0; i < n; i++) {
        const c = queue[i], x = c % sx, z = (c - x) / sx;
        if (w.lightAt(x, ys[c] + 1, z) < 12 && !(this.holes.get(c) > now)) ice[c] = 1;   // (junto a una antorcha o lava, no cuaja)
      }
    }
    w.ice = ice; w.iceVer = (w.iceVer || 0) + 1;
  }

  // Rompe el hielo de alrededor de (x, z) que esté más o menos a la altura y. Devuelve cuánto ha roto.
  smash(x, y, z, r) {
    const w = this.g.world;
    if (!w || !w.ice) return 0;
    const now = performance.now() / 1000, R = Math.ceil(r);
    let n = 0;
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const a = Math.floor(x) + dx, b = Math.floor(z) + dz;
      if (dx * dx + dz * dz > r * r + 0.5 || a < 0 || b < 0 || a >= w.sx || b >= w.sz) continue;
      const c = b * w.sx + a;
      if (!w.ice[c] || Math.abs(w.iceY[c] - y) > R + 1) continue;
      w.ice[c] = 0; this.holes.set(c, now + WINTER.refreeze * (0.8 + Math.random() * 0.4));
      if (n++ < 14) { this.g.breakParticles(a, w.iceY[c], b, B.ICE, 5); if (this.g.debris) this.g.debris.knock(a + 0.5, y, b + 0.5, B.ICE, 1, 12); }
    }
    if (n) w.iceVer++;
    return n;
  }

  // ---------- Huellas ----------
  // ¿Hay nieve encima del bloque (x, y, z)? La del invierno (lo mismo que mira el sombreador: seasons.js) o un bloque de nieve.
  snowOn(x, y, z) {
    const w = this.g.world, id = w.get(x, y, z);
    if (id === B.AIR || !BLOCKS[id].solid) return false;
    if (soundMaterial(BLOCKS[id]) === 'snow') return true;
    return this.on && w.openSky(x, y + 1, z) && w.isLit(x, y + 1, z) && w.lightAt(x, y + 1, z) < 9;
  }

  // Una pisada en (x, y, z), mirando a yaw. paw: de animal. size: largo, en bloques.
  step(x, y, z, yaw, size, paw) {
    const cell = [Math.floor(x), Math.floor(y - 0.05), Math.floor(z)];
    if (!this.snowOn(...cell)) return false;
    const i = this.next, s = Math.sin(yaw), c = Math.cos(yaw), hl = size / 2, hw = paw ? hl : hl * 0.5, P = this.pos, U = this.uv, u0 = paw ? 0.5 : 0;
    this.next = (i + 1) % WINTER.prints;
    // (Delante es (-sen, -cos), como el jugador.)
    [[-hw, hl, 0, 1], [-hw, -hl, 0, 0], [hw, -hl, 1, 0], [hw, hl, 1, 1]].forEach(([r, f, u, v], k) => {
      P.set([x - s * f + c * r, y + 0.006 + (i % 5) * 0.0006, z - c * f - s * r], (i * 4 + k) * 3);
      U.set([u0 + u * 0.5, v], (i * 4 + k) * 2);
    });
    this.list[i] = { t: 0, cell, id: this.g.world.get(...cell) };
    this.shade(i, 1);
    this.geo.attributes.position.needsUpdate = this.geo.attributes.uv.needsUpdate = true;
    this.mesh.visible = true;
    return true;
  }
  shade(i, k) {
    const l = this.g.lightUniforms.uSkyLight.value.r;
    for (let v = 0; v < 4; v++) this.col.set([0.36 * l, 0.43 * l, 0.58 * l, 0.5 * k], (i * 4 + v) * 4);
    this.geo.attributes.color.needsUpdate = true;
  }

  // ---------- Vaho ----------
  cold(x, y, z) {
    const w = this.g.world;
    return (this.on || COLD_BIOMES.has(w.biomeAt(x, z))) && w.openSky(x, y, z) && w.lightAt(x, y, z) < 10 && !BLOCKS[w.get(x, y, z)].liquid;
  }
  puff(x, y, z, dx, dz, k) {
    const P = this.g.particles, l = Math.max(0.3, this.g.brightnessAt(Math.floor(x), Math.floor(y), Math.floor(z)));
    for (let i = 0; i < 3; i++) P.spawn({ x: x + dx * i * 0.05, y: y + (Math.random() - 0.5) * 0.03, z: z + dz * i * 0.05, vx: dx * (0.5 + i * 0.12), vy: 0.12 + Math.random() * 0.08, vz: dz * (0.5 + i * 0.12),
      life: 0.9 + Math.random() * 0.5, size: 0.1 * k, grow: 0.22 * k, drag: 1.6, uv: Particles.wholeTile(T_SMOKE), r: l, g: l, b: l, kind: 1, alpha: 0.4 });
  }

  // ---------- Cada fotograma ----------
  update(dt) {
    const g = this.g, w = g.world;
    if (!w) return;
    const winter = Seasons.uniforms.uSeason.value.w > 0.5, now = performance.now() / 1000, p = g.player;
    this.on = winter;
    // Hielo: al llegar el invierno y, después, si ha cambiado algo.
    const ice = winter && CONFIG.physics.pondsFreeze !== false;
    if (!ice) { if (w.ice) { w.ice = null; w.iceVer++; this.seen = ''; } } else if ((this.timer -= dt) <= 0) {
      let open = false;
      for (const [c, t] of this.holes) if (t <= now) { this.holes.delete(c); open = true; }
      w.flushRain();
      const key = w.rainVer + ':' + (w.waterVer || 0);
      if (open || !w.ice || key !== this.seen) { this.freeze(); this.seen = key; }
      this.timer = WINTER.check;
    }
    if (w.ice) {
      if (p.landSpeed > WINTER.breakSpeed && w.iceBox(Math.floor(p.pos.x), Math.floor(p.pos.y), Math.floor(p.pos.z), p.pos.y)) this.smash(p.pos.x, Math.floor(p.pos.y), p.pos.z, 1.3);
      const b = g.boats && g.boats.active;
      if (b) this.smash(b.x - Math.sin(b.yaw) * 0.8 * Math.sign(b.speed || 1), b.y, b.z - Math.cos(b.yaw) * 0.8 * Math.sign(b.speed || 1), 0.8);
    }
    p.landSpeed = 0;
    if (!CONFIG.graphics.winterDetails) { if (this.mesh.visible) this.reset(); return; }
    // Huellas del jugador: un pie y luego el otro.
    if (this.walk === null) this.walk = p.walkDist;
    if (p.onGround && !p.flying && g.playing && p.walkDist - this.walk > WINTER.stride) {
      this.walk = p.walkDist; this.side = -this.side;
      const v = Math.hypot(p.vel.x, p.vel.z), yaw = v > 0.5 ? Math.atan2(-p.vel.x, -p.vel.z) : p.yaw;
      this.step(p.pos.x + Math.cos(yaw) * 0.13 * this.side, p.pos.y, p.pos.z - Math.sin(yaw) * 0.13 * this.side, yaw, 0.34, false);
    }
    // Y las de los animales cercanos.
    const near = [];
    for (const m of g.mobs.list) {
      if (Math.abs(m.pos.x - p.pos.x) > 40 || Math.abs(m.pos.z - p.pos.z) > 40 || m.def.aquatic) continue;
      near.push(m);
      const q = m.lastPrint || (m.lastPrint = { x: m.pos.x, z: m.pos.z, side: 1 });
      if (!m.onGround || Math.hypot(m.pos.x - q.x, m.pos.z - q.z) < 0.5) continue;
      q.x = m.pos.x; q.z = m.pos.z; q.side = -q.side;
      const o = m.def.w * 0.28 * q.side;
      this.step(m.pos.x + Math.cos(m.yaw) * o, m.pos.y, m.pos.z - Math.sin(m.yaw) * o, m.yaw, Math.min(0.24, 0.1 + m.def.w * 0.14), true);
    }
    // Se van borrando (y, si quitan el bloque, desaparecen).
    this.fadeT -= dt;
    if (this.fadeT <= 0 && this.mesh.visible) {
      this.fadeT = 0.5;
      const life = WINTER.printLife * (g.weather.intensity > 0.3 ? 0.5 : 1);
      let any = false;
      for (let i = 0; i < this.list.length; i++) {
        const f = this.list[i];
        if (!f) continue;
        f.t += 0.5 / life;
        const k = f.t >= 1 || w.get(...f.cell) !== f.id || !this.snowOn(...f.cell) ? 0 : Math.min(1, (1 - f.t) * 2.5);
        if (k <= 0) this.list[i] = null; else any = true;
        this.shade(i, k);
      }
      if (!any) this.mesh.visible = false;
    }
    // Vaho: el jugador cada pocos segundos (corriendo, más seguido) y, de vez en cuando, un animal.
    this.breathT -= dt;
    if (this.breathT > 0 || !CONFIG.graphics.particles || g.photoMode) return;
    this.breathT = p.sprinting ? 1.3 : 3;
    const e = p.eye, d = g.lastDir;
    if (d && g.playing && this.cold(Math.floor(e.x), Math.floor(e.y), Math.floor(e.z))) {
      const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), far = g.viewMode ? 0.3 : 0.55;
      this.puff(e.x + fx * far, e.y - (g.viewMode ? 0.12 : 0.28), e.z + fz * far, fx, fz, 1);
    }
    for (const m of near) {
      if (Math.random() < 0.5 || Math.hypot(m.pos.x - e.x, m.pos.z - e.z) > 20 || !this.cold(Math.floor(m.pos.x), Math.floor(m.pos.y + 0.5), Math.floor(m.pos.z))) continue;
      const fx = -Math.sin(m.yaw), fz = -Math.cos(m.yaw), r = m.def.w * 0.5 + 0.3;
      this.puff(m.pos.x + fx * r, m.pos.y + m.def.h * 0.75, m.pos.z + fz * r, fx, fz, 0.6 + m.def.w * 0.6);
    }
  }
}
