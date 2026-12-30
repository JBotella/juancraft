'use strict';

// =====================================================================
//  Animales: vacas, cerdos, ovejas y gallinas; peces en el agua y aldeanos en los pueblos.
//  Pasean, saltan un bloque, no se tiran por precipicios, nadan, hacen ruido
//  y huyen si les pegas. Los peces nadan sin salir del agua y los aldeanos no se alejan de su pueblo.
//  Se guardan con la partida.
// =====================================================================

// Tipos: tamaño (para chocar), velocidad y sonido. Su figura, en mobmodels.js.
const MOB_TYPES = {
  cow: { name: 'Vaca', w: 0.9, h: 1.4, speed: 1.2, sound: 'cow' },
  pig: { name: 'Cerdo', w: 0.9, h: 0.9, speed: 1.3, sound: 'pig' },
  sheep: { name: 'Oveja', w: 0.9, h: 1.3, speed: 1.1, sound: 'sheep' },
  chicken: { name: 'Gallina', w: 0.4, h: 0.7, speed: 1.0, sound: 'chicken', flutter: true },
  // Peces: aquatic = nadan en 3D dentro del agua.
  fish: { name: 'Pez', w: 0.35, h: 0.3, speed: 1.6, aquatic: true },
  tropicalFish: { name: 'Pez tropical', w: 0.3, h: 0.3, speed: 1.9, aquatic: true },
  // Aldeano. home = centro de su pueblo.
  villager: { name: 'Aldeano', w: 0.6, h: 1.9, speed: 0.9, sound: 'villager' },
  horse: { name: 'Caballo', w: 0.9, h: 1.9, speed: 1.4, sound: 'horse' },   // (horses.js)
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
    this.variant = (Math.random() * 65536) | 0;   // su aspecto (mobmodels.js)
  }
}

class Mobs {
  constructor(scene) {
    this.list = [];
    this.group = new THREE.Group();
    scene.add(this.group);
    this.enabled = CONFIG.mobs.enabled;
    this.group.visible = this.enabled;
    this.lightT = 0;
  }

  // ¿Está este tipo entre la vida elegida (Opciones > Vida)? Los que no, siguen en el mundo, pero ni se ven ni se mueven.
  static allows(type) { const k = CONFIG.mobs.life; return k === 'aldeanos' ? type === 'villager' : k === 'animales' ? type !== 'villager' : k === 'elegir' ? CONFIG.life[type] !== false : true; }

  setEnabled(on) { this.enabled = on; this.group.visible = on; }

  clear() {
    for (const m of this.list) this.disposeMesh(m);
    this.list = [];
  }

  disposeMesh(m) {
    if (!m.mesh) return;
    this.group.remove(m.mesh);
    for (const x of m.mats) x.dispose();   // (la geometría es compartida: MobModels)
    m.mesh = null;
  }

  buildMesh(m) { MobModels.build(m); this.group.add(m.mesh); }

  // Viste a un aldeano: la época (una de TOWN_ERAS) y el oficio (JOB_KEYS, o nada). La cara es la misma.
  wear(m, era, job = null) {
    const now = (m.era || CONFIG.mobs.era) + '|' + (m.worn || '');
    m.era = era; m.worn = job;
    if (!m.mesh || now === era + '|' + (job || '')) return;
    const { visible, position, rotation } = m.mesh;
    this.disposeMesh(m); this.buildMesh(m);
    m.mesh.visible = visible; m.mesh.position.copy(position); m.mesh.rotation.y = rotation.y;
  }

  add(type, x, y, z, yaw = Math.random() * Math.PI * 2, variant) {
    const m = new Mob(type, x, y, z, yaw);
    if (Number.isInteger(variant)) m.variant = variant & 65535;
    this.buildMesh(m);
    this.list.push(m);
    return m;
  }

  serialize() { return this.list.map((m) => { const p = m.perch ? m.perch.exit : m.pos; return Object.assign({ t: m.type, x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), yaw: +m.yaw.toFixed(2), v: m.variant }, m.home ? { hx: m.home.x, hz: m.home.z } : {}, m.h ? { hs: Horses.pack(m.h) } : {}, m.casa ? { casa: m.casa } : {}, m.fija ? { fija: 1 } : {}, m.post ? { post: m.post, job: m.job } : {}, m.baby > 0 ? { b: Math.ceil(m.baby) } : {}, m.rest > 0 ? { r: Math.ceil(m.rest) } : {}, m.tame ? { tm: 1 } : {}); }); }

  load(arr) {
    this.clear();
    for (const o of arr || []) if (MOB_TYPES[o.t]) { const m = this.add(o.t, o.x, o.y, o.z, o.yaw, o.v); if (o.t === 'horse') Horses.load(m, o.hs); if (o.hx !== undefined) m.home = { x: o.hx, z: o.hz }; if (typeof o.casa === 'string') { m.casa = o.casa; m.fija = !!o.fija; } if (typeof o.post === 'string' && JOB_KEYS.includes(o.job)) { m.post = o.post; m.job = o.job; } if (o.tm) m.tame = true; if (o.r > 0) m.rest = +o.r; if (o.b > 0) this.herd.baby(m, +o.b); }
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
    if (near >= 8 || total >= 300 || !Mobs.allows('fish') || !Mobs.allows('tropicalFish')) return;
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
  // (También los monstruos: this.foes, monsters.js.)
  raycast(o, dir, maxDist) {
    let best = null;
    for (const m of this.foes && this.foes.list.length ? [...this.list, ...this.foes.list] : this.list) {
      if (!m.monster && (!this.enabled || !Mobs.allows(m.type))) continue;
      if (this.horses.on && this.horses.on.m === m) continue;   // (el que montas no te tapa)
      const hw = m.def.w / 2;
      const hit = rayBox(o, dir, [m.pos.x - hw, m.pos.y, m.pos.z - hw, m.pos.x + hw, m.pos.y + m.def.h, m.pos.z + hw]);
      if (hit && hit.t <= maxDist && (!best || hit.t < best.t)) best = { mob: m, t: hit.t };
    }
    return best;
  }

  // Golpe: empujón, se pone rojo un momento y huye.
  hit(m, dir) {
    if (m.perch) this.minds.rise(m);
    m.vel.x += dir.x * 6; m.vel.z += dir.z * 6; m.vel.y = 4;
    m.hurt = 0.3;
    m.panic = 4;
    Sound.animal(m.def.sound, 1);
    if (m.type === 'horse') this.horses.struck(m);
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

  // Sube hasta medio bloque, lo justo para seguir hacia donde iba (una alfombra, una losa, un peldaño).
  stepUp(world, m, dx, dz) {
    const p = m.pos, k = 0.05 / Math.max(1e-6, Math.hypot(dx, dz)), x = p.x + dx * k, z = p.z + dz * k;
    for (const h of [0.07, 0.13, 0.26, 0.51, 0.63]) if (!this.collides(world, m, p.x, p.y + h, p.z) && !this.collides(world, m, x, p.y + h, z)) { p.set(x, p.y + h, z); return true; }
    return false;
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
    if (m.tail) m.tail.rotation.y = Math.sin(m.legPhase * 1.4) * 0.55;
    m.mesh.position.copy(m.pos);
    m.mesh.rotation.set(Math.max(-0.5, Math.min(0.5, m.vel.y * 0.4)), m.yaw + Math.sin(m.legPhase) * 0.12, 0, 'YXZ');
    if (m.hurt > 0) m.hurt -= dt;
    if (relight || m.hurt > -0.1) {
      const l = brightnessAt(Math.floor(m.pos.x), Math.floor(cy), Math.floor(m.pos.z));
      for (const mat of m.mats) mat.color.setRGB(l, m.hurt > 0 ? l * 0.4 : l, m.hurt > 0 ? l * 0.4 : l);
    }
  }

  update(frame, world, player, brightnessAt) {
    if (!this.enabled) return;
    this.fishT = (this.fishT || 3) - frame;
    if (this.fishT <= 0) { this.fishT = 5; this.ambientFish(world, player.pos); }
    this.lightT -= frame;
    const tick = this.lightT <= 0;
    if (tick) this.lightT = 0.5;
    const P = player.pos;
    for (const m of this.list) {
      const dist = Math.hypot(m.pos.x - P.x, m.pos.z - P.z);
      // Se mueve lo que esté cerca de algún jugador (eyes: los invitados, si los hay), aunque el anfitrión ande lejos.
      let gap = dist;
      if (this.eyes) for (const e of this.eyes) gap = Math.min(gap, Math.hypot(m.pos.x - e.x, m.pos.z - e.z));
      const near = gap < 80 && Mobs.allows(m.type), seen = near && dist < 80;
      if (m.mesh) m.mesh.visible = seen;
      if (!near) { m.away = (m.away || 0) + frame; continue; } // lejos: congelado y oculto
      // Los lejanos, cada pocos fotogramas (con el tiempo acumulado): a esa distancia no se nota y con muchos se ahorra más de la mitad.
      m.lag = (m.lag || 0) + frame;
      if (tick) m.dim = true;   // (toca mirarle la luz)
      if (gap > 32 && m.lag < (gap > 52 ? 0.066 : 0.045)) continue;
      const dt = Math.min(m.lag, 0.1);
      const relight = m.dim;
      m.lag = 0; m.dim = false;
      const d = m.def;
      if (m.type === 'horse' && this.horses.steer(m)) {   // (lo lleva su jinete: horses.js)
        MobModels.pose(m, dt, this.horses.gait(m, dt), false, dist); m.mesh.position.copy(m.pos); m.mesh.rotation.y = m.yaw;
        if (relight) { const l = brightnessAt(Math.floor(m.pos.x), Math.floor(m.pos.y + 1), Math.floor(m.pos.z)); for (const mat of m.mats) mat.color.setRGB(l, l, l); }
        continue;
      }
      if (d.aquatic) { this.swim(dt, world, m, relight, brightnessAt); continue; }
      // Los aldeanos deciden solos adónde van (villagers.js), salvo si huyen de un golpe.
      const mind = m.type === 'villager' && m.panic <= 0 && this.minds && CONFIG.mobs.villageLife !== false ? this.minds.drive(m, dt) : null;
      if (!mind && m.perch) { this.minds.rise(m); m.stance = 0; }   // (sentado o tumbado: leisure.js)
      if (!mind) m.stance = 0;
      if (mind) { m.state = mind.walk ? 'walk' : 'idle'; m.timer = 1; }
      // Decisiones: quieto o paseando; si huye, corre cambiando de rumbo.
      if (!mind) m.timer -= dt;
      if (m.panic > 0) {
        m.panic -= dt;
        if (m.timer <= 0) { m.yaw = Math.random() * Math.PI * 2; m.timer = 0.8; }
        m.state = 'walk';
      } else if (m.lure && !mind) {   // va a por comida o a por su pareja (farm.js)
        const dx = m.lure.x - m.pos.x, dz = m.lure.z - m.pos.z;
        m.yaw = Math.atan2(-dx, -dz); m.state = Math.hypot(dx, dz) > m.lure.stop ? 'walk' : 'idle'; m.timer = 0.6;
      } else if (m.timer <= 0) {
        if (m.state === 'idle') { m.state = 'walk'; m.yaw += (Math.random() - 0.5) * 2.5; m.timer = 2 + Math.random() * 4; }
        else { m.state = 'idle'; m.timer = 2 + Math.random() * 6; }
      }
      // Aldeanos: si se alejan de su pueblo, vuelven hacia el centro.
      if (!mind && m.home && m.panic <= 0 && m.state === 'walk' && Math.hypot(m.pos.x - m.home.x, m.pos.z - m.home.z) > 14)
        m.yaw = Math.atan2(-(m.home.x - m.pos.x), -(m.home.z - m.pos.z));
      const speed = m.state === 'walk' ? d.speed * (m.panic > 0 ? 2.3 : mind ? mind.run : m.lure ? (m.call ? 4.5 : 1.4) : 1) * (m.inWater ? 0.5 : 1) : 0;
      let fx = -Math.sin(m.yaw) * speed, fz = -Math.cos(m.yaw) * speed;
      // No tirarse por precipicios ni meterse en el agua.
      if (!mind && speed && m.onGround && !this.groundNear(world, m.pos.x + fx * 0.5 + Math.sign(fx) * d.w * 0.5, m.pos.y, m.pos.z + fz * 0.5 + Math.sign(fz) * d.w * 0.5)) {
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
      const vx = m.vel.x, vz = m.vel.z, blocked = !m.perch && this.move(world, m, vx * dt, m.vel.y * dt, vz * dt);
      if (blocked && mind && m.onGround && speed && this.stepUp(world, m, vx * dt, vz * dt)) { m.vel.x = vx; m.vel.z = vz; }   // (losas y escaleras, sin saltar)
      else if (blocked && m.onGround && speed) m.vel.y = mind ? 7.6 + 12.5 * dt : 7.2; // saltar un bloque (los aldeanos, seguro: con 7.2 y pocos fotogramas no se llega)
      if (m.pos.y < -10) m.pos.y = world.sy; // por si cae fuera del mundo
      // Animación de patas y cabeza.
      MobModels.pose(m, dt, Math.hypot(m.vel.x, m.vel.z), m.state === 'idle', dist);
      m.mesh.position.copy(m.pos);
      m.mesh.rotation.y = m.yaw;
      // Luz y golpe (rojo).
      if (m.hurt > 0) m.hurt -= dt;
      if (relight || m.hurt > -0.1) {
        const l = brightnessAt(Math.floor(m.pos.x), Math.floor(m.pos.y + (d.h > 1.5 ? 1 : 0.5)), Math.floor(m.pos.z));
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
