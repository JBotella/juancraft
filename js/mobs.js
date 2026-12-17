'use strict';

// =====================================================================
//  Animales: vacas, cerdos, ovejas y gallinas; peces en el agua y aldeanos en los pueblos.
//  Pasean, saltan un bloque, no se tiran por precipicios, nadan, hacen ruido
//  y huyen si les pegas. Los peces nadan sin salir del agua y los aldeanos no se alejan de su pueblo.
//  Se guardan con la partida.
// =====================================================================

// Pinta una textura pequeña de 16x16 para una parte del cuerpo.
function mobTexture(paint) {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d');
  const img = g.createImageData(16, 16);
  const rnd = mulberry32(paint.length * 7919 + 13);
  const px = (x, y, col) => { const i = (y * 16 + x) * 4; img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255; };
  paint(px, rnd);
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  return t;
}
const noisy = (base, v) => (px, rnd) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const f = 1 + (rnd() - 0.5) * v; px(x, y, base.map((c) => Math.min(255, c * f))); } };
const faceOf = (base, eyes, extra) => (px, rnd) => {
  noisy(base, 0.08)(px, rnd);
  for (const [x, y] of [[3, 6], [4, 6], [11, 6], [12, 6]]) px(x, y, eyes);
  if (extra) extra(px);
};

// Tipos: tamaño (para chocar), velocidad y partes [ancho, alto, fondo, x, y, z, textura(s), pata?].
// El animal mira hacia -z; y = 0 son los pies.
const MOB_TYPES = {
  cow: {
    name: 'Vaca', w: 0.9, h: 1.4, speed: 1.2, sound: 'cow',
    tex: () => ({
      body: mobTexture((px, rnd) => { noisy([80, 55, 35], 0.15)(px, rnd); for (let i = 0; i < 40; i++) { const x = (rnd() * 13) | 0, y = (rnd() * 13) | 0; for (let k = 0; k < 6; k++) px(x + (k % 3), y + ((k / 3) | 0), [235, 235, 230]); } }),
      head: mobTexture(faceOf([80, 55, 35], [20, 20, 20], (px) => { for (let x = 5; x <= 10; x++) for (let y = 10; y <= 13; y++) px(x, y, [200, 160, 150]); })),
      leg: mobTexture(noisy([70, 50, 30], 0.15)),
    }),
    parts: [['body', 0.9, 0.9, 1.4, 0, 0.95, 0.05], ['head', 0.6, 0.6, 0.45, 0, 1.25, -0.85, true],
      ['leg', 0.25, 0.75, 0.25, -0.28, 0.75, -0.45, false, 'leg'], ['leg', 0.25, 0.75, 0.25, 0.28, 0.75, -0.45, false, 'leg'],
      ['leg', 0.25, 0.75, 0.25, -0.28, 0.75, 0.55, false, 'leg'], ['leg', 0.25, 0.75, 0.25, 0.28, 0.75, 0.55, false, 'leg']],
  },
  pig: {
    name: 'Cerdo', w: 0.9, h: 0.9, speed: 1.3, sound: 'pig',
    tex: () => ({
      body: mobTexture(noisy([240, 165, 165], 0.08)),
      head: mobTexture(faceOf([240, 165, 165], [30, 30, 30], (px) => { for (let x = 6; x <= 9; x++) for (let y = 9; y <= 12; y++) px(x, y, [220, 130, 135]); px(6, 10, [120, 60, 60]); px(9, 10, [120, 60, 60]); })),
      leg: mobTexture(noisy([225, 150, 150], 0.08)),
    }),
    parts: [['body', 0.75, 0.6, 1.1, 0, 0.6, 0.05], ['head', 0.55, 0.55, 0.5, 0, 0.75, -0.75, true],
      ['leg', 0.22, 0.4, 0.22, -0.22, 0.4, -0.35, false, 'leg'], ['leg', 0.22, 0.4, 0.22, 0.22, 0.4, -0.35, false, 'leg'],
      ['leg', 0.22, 0.4, 0.22, -0.22, 0.4, 0.45, false, 'leg'], ['leg', 0.22, 0.4, 0.22, 0.22, 0.4, 0.45, false, 'leg']],
  },
  sheep: {
    name: 'Oveja', w: 0.9, h: 1.3, speed: 1.1, sound: 'sheep',
    tex: () => ({
      body: mobTexture(noisy([238, 238, 232], 0.12)),
      head: mobTexture(faceOf([200, 190, 180], [20, 20, 20], (px) => { for (let x = 6; x <= 9; x++) px(x, 11, [160, 140, 130]); })),
      leg: mobTexture(noisy([200, 190, 180], 0.1)),
    }),
    parts: [['body', 0.9, 0.85, 1.2, 0, 0.95, 0.05], ['head', 0.5, 0.5, 0.55, 0, 1.2, -0.75, true],
      ['leg', 0.22, 0.7, 0.22, -0.25, 0.7, -0.38, false, 'leg'], ['leg', 0.22, 0.7, 0.22, 0.25, 0.7, -0.38, false, 'leg'],
      ['leg', 0.22, 0.7, 0.22, -0.25, 0.7, 0.45, false, 'leg'], ['leg', 0.22, 0.7, 0.22, 0.25, 0.7, 0.45, false, 'leg']],
  },
  chicken: {
    name: 'Gallina', w: 0.4, h: 0.7, speed: 1.0, sound: 'chicken', flutter: true,
    tex: () => ({
      body: mobTexture(noisy([245, 245, 245], 0.06)),
      head: mobTexture(faceOf([245, 245, 245], [20, 20, 20], (px) => { for (let x = 6; x <= 9; x++) for (let y = 8; y <= 10; y++) px(x, y, [240, 180, 40]); for (let x = 7; x <= 8; x++) for (let y = 11; y <= 13; y++) px(x, y, [210, 40, 40]); })),
      leg: mobTexture(noisy([240, 180, 40], 0.05)),
    }),
    parts: [['body', 0.38, 0.35, 0.5, 0, 0.45, 0.05], ['head', 0.25, 0.35, 0.22, 0, 0.75, -0.25, true],
      ['leg', 0.06, 0.3, 0.06, -0.08, 0.3, 0.05, false, 'leg'], ['leg', 0.06, 0.3, 0.06, 0.08, 0.3, 0.05, false, 'leg']],
  },
  // Peces: el cuerpo lleva la cara delante; aquatic = nadan en 3D dentro del agua.
  fish: {
    name: 'Pez', w: 0.35, h: 0.3, speed: 1.6, aquatic: true,
    tex: () => ({
      body: mobTexture((px, rnd) => { noisy([120, 140, 150], 0.12)(px, rnd); for (let x = 0; x < 16; x++) for (let y = 11; y < 16; y++) px(x, y, [200, 205, 200]); }),
      head: mobTexture(faceOf([120, 140, 150], [15, 15, 20])),
      fin: mobTexture(noisy([95, 110, 120], 0.1)),
    }),
    parts: [['body', 0.16, 0.26, 0.48, 0, 0.15, 0, true], ['fin', 0.03, 0.24, 0.18, 0, 0.15, 0.32], ['fin', 0.03, 0.08, 0.16, 0, 0.32, 0.02]],
  },
  tropicalFish: {
    name: 'Pez tropical', w: 0.3, h: 0.3, speed: 1.9, aquatic: true,
    tex: () => ({
      body: mobTexture((px, rnd) => { noisy([240, 120, 30], 0.08)(px, rnd); for (const sx of [4, 10]) for (let y = 0; y < 16; y++) { px(sx, y, [250, 250, 245]); px(sx + 1, y, [250, 250, 245]); } }),
      head: mobTexture(faceOf([240, 120, 30], [15, 15, 20])),
      fin: mobTexture(noisy([250, 245, 240], 0.05)),
    }),
    parts: [['body', 0.12, 0.28, 0.36, 0, 0.15, 0, true], ['fin', 0.03, 0.26, 0.16, 0, 0.15, 0.25], ['fin', 0.03, 0.1, 0.18, 0, 0.33, 0]],
  },
  // Aldeano: túnica, cabeza con nariz grande y brazos cruzados. home = centro de su pueblo.
  villager: {
    name: 'Aldeano', w: 0.6, h: 1.9, speed: 0.9, sound: 'villager',
    tex: () => ({
      body: mobTexture((px, rnd) => { noisy([110, 80, 55], 0.1)(px, rnd); for (let x = 0; x < 16; x++) px(x, 0, [80, 55, 35]); }),
      head: mobTexture((px, rnd) => {
        noisy([190, 140, 110], 0.06)(px, rnd);
        for (let x = 0; x < 16; x++) for (let y = 0; y < 3; y++) px(x, y, [70, 50, 35]); // pelo
        for (const [x, y] of [[4, 6], [5, 6], [10, 6], [11, 6]]) px(x, y, [40, 90, 40]); // ojos verdes
        for (let x = 3; x <= 12; x++) px(x, 5, [90, 60, 40]); // cejas
        for (let x = 7; x <= 8; x++) for (let y = 7; y <= 12; y++) px(x, y, [170, 115, 90]); // nariz
      }),
      headSide: mobTexture((px, rnd) => { noisy([190, 140, 110], 0.06)(px, rnd); for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) px(x, y, [70, 50, 35]); }),
      arms: mobTexture(noisy([100, 72, 50], 0.1)),
      leg: mobTexture(noisy([90, 65, 45], 0.1)),
    }),
    parts: [['body', 0.5, 0.82, 0.32, 0, 1.12, 0], ['head', 0.42, 0.44, 0.42, 0, 1.75, 0, true],
      ['arms', 0.56, 0.2, 0.2, 0, 1.22, -0.22],
      ['leg', 0.2, 0.72, 0.22, -0.12, 0.72, 0, false, 'leg'], ['leg', 0.2, 0.72, 0.22, 0.12, 0.72, 0, false, 'leg']],
  },
};
const AQUATIC_TYPES = ['fish', 'tropicalFish'];

class Mob {
  constructor(type, x, y, z, yaw) {
    // Número fijo (en esta sesión): en red, el anfitrión y los invitados se refieren al animal por él, no por su
    // posición en la lista (que no coincide: al invitado solo le llegan los de cerca).
    this.uid = Mob.nextUid = (Mob.nextUid || 0) + 1;
    this.type = type;
    this.def = MOB_TYPES[type];
    this.pos = new THREE.Vector3(x, y, z);
    this.vel = new THREE.Vector3();
    this.yaw = yaw;
    this.state = 'idle';
    this.timer = 1 + Math.random() * 3;
    this.panic = 0;
    this.hurt = 0;
    this.legPhase = 0;
    this.onGround = false;
    this.inWater = false;
    this.soundT = 5 + Math.random() * 20;
  }
}

class Mobs {
  constructor(scene) {
    this.list = [];
    this.group = new THREE.Group();
    scene.add(this.group);
    this.tex = {};
    this.enabled = CONFIG.mobs.enabled;
    this.group.visible = this.enabled;
    this.lightT = 0;
  }

  setEnabled(on) { this.enabled = on; this.group.visible = on; }

  clear() {
    for (const m of this.list) this.disposeMesh(m);
    this.list = [];
  }

  disposeMesh(m) {
    if (!m.mesh) return;
    this.group.remove(m.mesh);
    m.mesh.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((x) => x.dispose()); } });
    m.mesh = null;
  }

  // Modelo de cajas texturizadas; las patas cuelgan de un pivote para poder moverlas.
  buildMesh(m) {
    const d = m.def;
    if (!this.tex[m.type]) this.tex[m.type] = d.tex();
    const T = this.tex[m.type];
    const g = new THREE.Group();
    m.mats = [];
    m.legs = [];
    for (const [tk, w, h, dz, x, y, z, isHead, leg] of d.parts) {
      const geo = new THREE.BoxGeometry(w, h, dz);
      let mat;
      if (isHead) {
        // La cara solo en la parte delantera (-z), el resto con la textura del cuerpo.
        // (headSide: textura propia para los lados de la cabeza, si el animal la tiene)
        mat = [0, 1, 2, 3, 4, 5].map((i) => new THREE.MeshBasicMaterial({ map: i === 5 ? T.head : T.headSide || T.body }));
      } else mat = new THREE.MeshBasicMaterial({ map: T[tk] });
      (Array.isArray(mat) ? mat : [mat]).forEach((x2) => m.mats.push(x2));
      const mesh = new THREE.Mesh(geo, mat);
      if (leg) {
        const pivot = new THREE.Group();
        pivot.position.set(x, y, z);
        mesh.position.set(0, -h / 2, 0);
        pivot.add(mesh);
        g.add(pivot);
        m.legs.push(pivot);
      } else {
        mesh.position.set(x, y, z);
        g.add(mesh);
        if (isHead) m.head = mesh;
      }
    }
    m.mesh = g;
    this.group.add(g);
  }

  add(type, x, y, z, yaw = Math.random() * Math.PI * 2) {
    const m = new Mob(type, x, y, z, yaw);
    this.buildMesh(m);
    this.list.push(m);
    return m;
  }

  serialize() { return this.list.map((m) => Object.assign({ t: m.type, x: +m.pos.x.toFixed(2), y: +m.pos.y.toFixed(2), z: +m.pos.z.toFixed(2), yaw: +m.yaw.toFixed(2) }, m.home ? { hx: m.home.x, hz: m.home.z } : {})); }

  load(arr) {
    this.clear();
    for (const o of arr || []) if (MOB_TYPES[o.t]) { const m = this.add(o.t, o.x, o.y, o.z, o.yaw); if (o.hx !== undefined) m.home = { x: o.hx, z: o.hz }; }
  }

  // Peces en el agua honda y aldeanos en cada pueblo (mundos nuevos, y partidas de antes que no los tienen).
  spawnExtras(world, seed) {
    const rnd = mulberry32((seed || 1) ^ 0x7f1d);
    const groups = Math.round((world.sx * world.sz) / 65536 * 10 * CONFIG.mobs.density);
    for (let g = 0, tries = 0; g < groups && tries < groups * 40; tries++) {
      const x = 4 + ((rnd() * (world.sx - 8)) | 0), z = 4 + ((rnd() * (world.sz - 8)) | 0);
      const floor = world.heightMap[z * world.sx + x];
      if (!isLiquidKind(world.get(x, floor + 1, z), 'water') || !isLiquidKind(world.get(x, floor + 2, z), 'water')) continue;
      const type = rnd() < 0.3 ? 'tropicalFish' : 'fish';
      const n = 3 + ((rnd() * 3) | 0);
      for (let i = 0; i < n; i++) this.add(type, x + 0.5 + (rnd() - 0.5) * 2, floor + 1.4 + rnd(), z + 0.5 + (rnd() - 0.5) * 2, rnd() * Math.PI * 2);
      g++;
    }
    for (const v of world.villages || []) {
      const n = 3 + ((rnd() * 3) | 0);
      for (let i = 0, t = 0; i < n && t < 30; t++) {
        const x = Math.floor(v.x + (rnd() - 0.5) * 14), z = Math.floor(v.z + (rnd() - 0.5) * 14);
        if (x < 1 || z < 1 || x >= world.sx - 1 || z >= world.sz - 1) continue;
        const y = world.heightMap[z * world.sx + x] + 1;
        if (BLOCKS[world.get(x, y - 1, z)].liquid || world.get(x, y, z) !== B.AIR || world.get(x, y + 1, z) !== B.AIR) continue;
        this.add('villager', x + 0.5, y, z + 0.5, rnd() * Math.PI * 2).home = { x: v.x, z: v.z };
        i++;
      }
    }
  }

  has(types) { return this.list.some((m) => types.includes(m.type)); }

  byUid(uid) { return this.list.find((m) => m.uid === uid) || null; }

  remove(m) {
    const i = this.list.indexOf(m);
    if (i < 0) return;
    this.disposeMesh(m);
    this.list.splice(i, 1);
  }

  // Peces cerca del jugador: si hay agua de al menos 2 de hondo alrededor y pocos peces, sale un banco
  // (sin pasar de un máximo en todo el mundo, para no llenar la partida).
  ambientFish(world, P) {
    let total = 0, near = 0;
    for (const m of this.list) if (m.def.aquatic) { total++; if (Math.hypot(m.pos.x - P.x, m.pos.z - P.z) < 40) near++; }
    if (near >= 8 || total >= 300) return;
    for (let t = 0; t < 30; t++) {
      const a = Math.random() * Math.PI * 2, d = 12 + Math.random() * 24;
      const x = Math.floor(P.x + Math.cos(a) * d), z = Math.floor(P.z + Math.sin(a) * d);
      if (x < 1 || z < 1 || x >= world.sx - 1 || z >= world.sz - 1) continue;
      const floor = world.heightMap[z * world.sx + x];
      if (!isLiquidKind(world.get(x, floor + 1, z), 'water') || !isLiquidKind(world.get(x, floor + 2, z), 'water')) continue;
      const type = Math.random() < 0.3 ? 'tropicalFish' : 'fish', n = 3 + ((Math.random() * 3) | 0);
      for (let i = 0; i < n; i++) this.add(type, x + 0.5 + (Math.random() - 0.5) * 1.5, floor + 1.2 + Math.random() * 0.6, z + 0.5 + (Math.random() - 0.5) * 1.5);
      return;
    }
  }

  // Grupos de animales sobre la hierba, repartidos por el mundo.
  spawnInitial(world, seed) {
    this.clear();
    const rnd = mulberry32((seed || 1) ^ 0x51ab);
    const groups = Math.round((world.sx * world.sz) / 65536 * 14 * CONFIG.mobs.density);
    const types = ['cow', 'pig', 'sheep', 'chicken'];
    for (let g = 0, tries = 0; g < groups && tries < groups * 20; tries++) {
      const x = 4 + ((rnd() * (world.sx - 8)) | 0), z = 4 + ((rnd() * (world.sz - 8)) | 0);
      const y = world.heightMap[z * world.sx + x];
      const top = world.get(x, y, z);
      if (top !== B.GRASS && !BLOCKS[top].grassLike) continue;
      const b = world.biomeAt(x, z);
      if (b === BIOME.DESERT || b === BIOME.JUNGLE || b === BIOME.SWAMP) continue;
      const type = types[(rnd() * types.length) | 0];
      const n = 2 + ((rnd() * 3) | 0);
      for (let i = 0; i < n; i++) {
        const mx = x + (rnd() * 6 - 3), mz = z + (rnd() * 6 - 3);
        const gx = Math.floor(mx), gz = Math.floor(mz);
        if (gx < 1 || gz < 1 || gx >= world.sx - 1 || gz >= world.sz - 1) continue;
        this.add(type, mx, world.heightMap[gz * world.sx + gx] + 1, mz, rnd() * Math.PI * 2);
      }
      g++;
    }
  }

  // Rayo contra los animales: devuelve el más cercano {mob, t}.
  raycast(o, dir, maxDist) {
    if (!this.enabled) return null;
    let best = null;
    for (const m of this.list) {
      const hw = m.def.w / 2;
      const hit = rayBox(o, dir, [m.pos.x - hw, m.pos.y, m.pos.z - hw, m.pos.x + hw, m.pos.y + m.def.h, m.pos.z + hw]);
      if (hit && hit.t <= maxDist && (!best || hit.t < best.t)) best = { mob: m, t: hit.t };
    }
    return best;
  }

  // Golpe: empujón, se pone rojo un momento y huye.
  hit(m, dir) {
    m.vel.x += dir.x * 6; m.vel.z += dir.z * 6; m.vel.y = 4;
    m.hurt = 0.3;
    m.panic = 4;
    Sound.animal(m.def.sound, 1);
  }

  collides(world, m, x, y, z) {
    const hw = m.def.w / 2, h = m.def.h;
    for (let by = Math.floor(y) - 1; by < Math.ceil(y + h); by++)
      for (let bz = Math.floor(z - hw); bz < Math.ceil(z + hw); bz++)
        for (let bx = Math.floor(x - hw); bx < Math.ceil(x + hw); bx++) {
          const boxes = world.collisionBoxes(bx, by, bz) || (world.ice && world.iceBox(bx, by, bz, m.pos.y));
          if (!boxes) continue;
          for (const { b } of boxes)
            if (x + hw > bx + b[0] && x - hw < bx + b[3] && y + h > by + b[1] && y < by + b[4] && z + hw > bz + b[2] && z - hw < bz + b[5]) return true;
        }
    return false;
  }

  // Mueve por ejes; si choca, se queda donde estaba en ese eje.
  move(world, m, dx, dy, dz) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.3));
    m.onGround = false;
    let blocked = false;
    for (let i = 0; i < steps; i++) {
      const p = m.pos;
      if (!this.collides(world, m, p.x, p.y + dy / steps, p.z)) p.y += dy / steps;
      else { if (dy < 0) { m.onGround = true; p.y = Math.round(p.y * 16) / 16; } m.vel.y = 0; }
      if (!this.collides(world, m, p.x + dx / steps, p.y, p.z)) p.x += dx / steps; else { blocked = true; m.vel.x = 0; }
      if (!this.collides(world, m, p.x, p.y, p.z + dz / steps)) p.z += dz / steps; else { blocked = true; m.vel.z = 0; }
    }
    return blocked;
  }

  // ¿Hay suelo como mucho 3 bloques por debajo de este punto?
  groundNear(world, x, y, z) {
    for (let k = 0; k <= 3; k++) {
      const id = world.get(Math.floor(x), Math.floor(y) - k, Math.floor(z));
      if (BLOCKS[id].liquid) return false; // tampoco se meten al agua por su cuenta
      if (BLOCKS[id].solid) return true;
    }
    return false;
  }

  // ¿Es agua (o una losa, escalera... con agua dentro) la celda de este punto?
  waterAt(world, x, y, z) {
    const gx = Math.floor(x), gy = Math.floor(y), gz = Math.floor(z);
    return isLiquidKind(world.get(gx, gy, gz), 'water') || !!world.wetAt(gx, gy, gz);
  }

  // Peces: nadan en cualquier dirección sin salir del agua; fuera de ella dan saltitos.
  swim(dt, world, m, relight, brightnessAt) {
    const d = m.def, cy = m.pos.y + d.h / 2;
    const inWater = this.waterAt(world, m.pos.x, cy, m.pos.z);
    m.timer -= dt;
    if (m.panic > 0) m.panic -= dt;
    if (inWater) {
      if (m.timer <= 0) { m.yaw += (Math.random() - 0.5) * 3; m.pitch = (Math.random() - 0.5) * 0.8; m.timer = 1 + Math.random() * 3; m.idle = Math.random() < 0.25; }
      const speed = m.idle && m.panic <= 0 ? 0.2 : d.speed * (m.panic > 0 ? 2.5 : 1);
      const fx = -Math.sin(m.yaw), fz = -Math.cos(m.yaw), fy = m.pitch || 0;
      // Delante no hay agua: media vuelta. Arriba o abajo no hay agua: cambia de altura.
      if (!this.waterAt(world, m.pos.x + fx * 0.6, cy, m.pos.z + fz * 0.6)) { m.yaw += Math.PI * (0.6 + Math.random() * 0.8); m.timer = 1.5; }
      if (fy > 0 && !this.waterAt(world, m.pos.x, cy + 0.45, m.pos.z)) m.pitch = -Math.abs(fy);
      if (fy < 0 && !this.waterAt(world, m.pos.x, cy - 0.45, m.pos.z)) m.pitch = Math.abs(fy);
      const k = Math.min(1, dt * 3);
      m.vel.x += (fx * speed - m.vel.x) * k; m.vel.z += (fz * speed - m.vel.z) * k; m.vel.y += ((m.pitch || 0) * speed - m.vel.y) * k;
    } else {
      m.vel.y -= 25 * dt;
      m.vel.x *= 0.9; m.vel.z *= 0.9;
      if (m.onGround && m.timer <= 0) { m.vel.y = 4.5; m.yaw = Math.random() * Math.PI * 2; m.vel.x = -Math.sin(m.yaw) * 1.5; m.vel.z = -Math.cos(m.yaw) * 1.5; m.timer = 0.6 + Math.random(); }
    }
    this.move(world, m, m.vel.x * dt, m.vel.y * dt, m.vel.z * dt);
    if (m.pos.y < -10) m.pos.y = world.sy;
    // Cola que se mueve y cuerpo inclinado según suba o baje.
    m.legPhase += dt * (inWater ? 8 : 20);
    m.mesh.position.copy(m.pos);
    m.mesh.rotation.set(Math.max(-0.5, Math.min(0.5, m.vel.y * 0.4)), m.yaw + Math.sin(m.legPhase) * 0.12, 0, 'YXZ');
    if (m.hurt > 0) m.hurt -= dt;
    if (relight || m.hurt > -0.1) {
      const l = brightnessAt(Math.floor(m.pos.x), Math.floor(cy), Math.floor(m.pos.z));
      for (const mat of m.mats) mat.color.setRGB(l, m.hurt > 0 ? l * 0.4 : l, m.hurt > 0 ? l * 0.4 : l);
    }
  }

  update(dt, world, player, brightnessAt) {
    if (!this.enabled) return;
    this.fishT = (this.fishT || 3) - dt;
    if (this.fishT <= 0) { this.fishT = 5; this.ambientFish(world, player.pos); }
    this.lightT -= dt;
    const relight = this.lightT <= 0;
    if (relight) this.lightT = 0.5;
    const P = player.pos;
    for (const m of this.list) {
      const dist = Math.hypot(m.pos.x - P.x, m.pos.z - P.z);
      const near = dist < 80;
      if (m.mesh) m.mesh.visible = near;
      if (!near) continue; // lejos: congelado y oculto
      const d = m.def;
      if (d.aquatic) { this.swim(dt, world, m, relight, brightnessAt); continue; }
      // Decisiones: quieto o paseando; si huye, corre cambiando de rumbo.
      m.timer -= dt;
      if (m.panic > 0) {
        m.panic -= dt;
        if (m.timer <= 0) { m.yaw = Math.random() * Math.PI * 2; m.timer = 0.8; }
        m.state = 'walk';
      } else if (m.timer <= 0) {
        if (m.state === 'idle') { m.state = 'walk'; m.yaw += (Math.random() - 0.5) * 2.5; m.timer = 2 + Math.random() * 4; }
        else { m.state = 'idle'; m.timer = 2 + Math.random() * 6; }
      }
      // Aldeanos: si se alejan de su pueblo, vuelven hacia el centro.
      if (m.home && m.panic <= 0 && m.state === 'walk' && Math.hypot(m.pos.x - m.home.x, m.pos.z - m.home.z) > 14)
        m.yaw = Math.atan2(-(m.home.x - m.pos.x), -(m.home.z - m.pos.z));
      const speed = m.state === 'walk' ? d.speed * (m.panic > 0 ? 2.3 : 1) * (m.inWater ? 0.5 : 1) : 0;
      let fx = -Math.sin(m.yaw) * speed, fz = -Math.cos(m.yaw) * speed;
      // No tirarse por precipicios ni meterse en el agua.
      if (speed && m.onGround && !this.groundNear(world, m.pos.x + fx * 0.5 + Math.sign(fx) * d.w * 0.5, m.pos.y, m.pos.z + fz * 0.5 + Math.sign(fz) * d.w * 0.5)) {
        m.yaw += Math.PI * (0.6 + Math.random() * 0.8);
        fx = fz = 0;
        m.state = 'idle'; m.timer = 0.5 + Math.random();
      }
      const k = Math.min(1, dt * 8);
      m.vel.x += (fx - m.vel.x) * k;
      m.vel.z += (fz - m.vel.z) * k;
      // Agua: flotan. Gallinas: caen despacio.
      const inside = BLOCKS[world.get(Math.floor(m.pos.x), Math.floor(m.pos.y + 0.3), Math.floor(m.pos.z))];
      m.inWater = !!inside.liquid;
      if (m.inWater) m.vel.y = Math.min(m.vel.y + 18 * dt, 1.5);
      else { m.vel.y -= 25 * dt; if (d.flutter && m.vel.y < -2) m.vel.y = -2; }
      const blocked = this.move(world, m, m.vel.x * dt, m.vel.y * dt, m.vel.z * dt);
      if (blocked && m.onGround && speed) m.vel.y = 7.2; // saltar un bloque
      if (m.pos.y < -10) m.pos.y = world.sy; // por si cae fuera del mundo
      // Animación de patas y cabeza.
      const moving = Math.hypot(m.vel.x, m.vel.z);
      m.legPhase += moving * dt * 6;
      const swing = Math.sin(m.legPhase) * Math.min(0.7, moving * 0.5);
      m.legs.forEach((l, i) => { l.rotation.x = i % 2 === (i < 2 ? 0 : 1) ? swing : -swing; });
      if (m.head) m.head.rotation.x = m.state === 'idle' ? Math.sin(performance.now() / 900 + m.pos.x) * 0.15 : 0;
      m.mesh.position.copy(m.pos);
      m.mesh.rotation.y = m.yaw;
      // Luz y golpe (rojo).
      if (m.hurt > 0) m.hurt -= dt;
      if (relight || m.hurt > -0.1) {
        const l = brightnessAt(Math.floor(m.pos.x), Math.floor(m.pos.y + 0.5), Math.floor(m.pos.z));
        for (const mat of m.mats) mat.color.setRGB(l, m.hurt > 0 ? l * 0.4 : l, m.hurt > 0 ? l * 0.4 : l);
      }
      // Sonidos de vez en cuando si están cerca.
      m.soundT -= dt;
      if (m.soundT <= 0) {
        m.soundT = 10 + Math.random() * 20;
        if (dist < 18) Sound.animal(d.sound, 1 - dist / 18);
      }
    }
  }
}
