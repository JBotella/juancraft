'use strict';

// =====================================================================
//  Clima: lluvia y nieve alrededor del jugador.
//  Modos: 'variable' (llueve a ratos, a veces con tormenta), 'despejado', 'lluvia' y 'tormenta'.
//  Tormenta: lluvia fuerte e inclinada, cielo oscuro, rayos y truenos. Al llover salen charcos.
// =====================================================================

const WEATHER_MODES = { variable: 'Variable', despejado: 'Despejado', nublado: 'Nublado', bruma: 'Niebla ligera', niebla: 'Niebla', 'niebla densa': 'Niebla densa', lluvia: 'Lluvia', tormenta: 'Tormenta' };
// Cuánta niebla y cuántas nubes trae cada modo (0-1).
const WEATHER_FOG = { bruma: 0.4, niebla: 0.75, 'niebla densa': 1 };
const WEATHER_CLOUDY = { nublado: 1, bruma: 0.3, niebla: 0.5, 'niebla densa': 0.6 };
// Número pseudoaleatorio fijo por columna (para que los charcos salgan siempre en el mismo sitio).
const cellHash = (x, z, k) => { let h = (x * 374761393 + z * 668265263 + k * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

class Weather {
  constructor(scene) {
    this.mode = CONFIG.weather.mode;
    this.raining = false;
    this.intensity = 0;        // 0 = despejado, 1 = lluvia a tope (cambia poco a poco)
    this.timer = this.nextDuration(false);
    this.N = 1600;             // gotas / copos a la vez
    this.R = 22;               // radio alrededor del jugador
    const n = this.N;
    this.p = new Float32Array(n * 3);   // posición de cada gota
    this.kind = new Uint8Array(n);      // 0 = lluvia, 1 = nieve, 2 = inactiva
    this.floor = new Float32Array(n);   // altura donde se para
    this.drift = new Float32Array(n);
    const mk = (color, opacity) => {
      const g = new THREE.BufferGeometry();
      const pos = new THREE.BufferAttribute(new Float32Array(n * 6), 3);
      pos.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('position', pos);
      g.setDrawRange(0, 0);
      const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false }));
      m.frustumCulled = false;
      m.renderOrder = 4;
      scene.add(m);
      return m;
    };
    this.rainMesh = mk(0xa8b8d8, 0.55);
    this.snowMesh = mk(0xffffff, 0.9);
    this.kind.fill(2);
    // Tormenta.
    this.storm = false;
    this.stormLevel = 0;       // 0-1, cambia poco a poco
    this.flash = 0;            // fogonazo del rayo (0-1)
    this.flash2 = 0;           // segundo destello, un instante después
    this.boltTimer = 4;
    this.bolt = null;          // el rayo que se ve (SkyBolt, de decor.js); decor lo pone game.js
    this.decor = null;
    // Charcos: manchas de agua en el suelo al aire libre que crecen mientras llueve.
    this.wetness = 0;
    this.puddleTimer = 0;
    this.puddleAt = null;
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(400 * 54), 3));
    pg.setDrawRange(0, 0);
    this.puddleMat = new THREE.MeshBasicMaterial({ color: 0x35507e, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    this.puddles = new THREE.Mesh(pg, this.puddleMat);
    this.puddles.frustumCulled = false; this.puddles.renderOrder = 1;
    scene.add(this.puddles);
  }

  // Duración aleatoria (segundos) del próximo tramo despejado o lluvioso.
  nextDuration(raining) {
    const W = CONFIG.weather;
    const avg = (raining ? W.avgRainMinutes : W.avgClearMinutes) * 60;
    return avg * (0.4 + Math.random() * 1.2);
  }

  // La niebla y las nubes llegan y se van poco a poco.
  updateSky(dt) {
    const k = Math.min(1, dt * 0.6);
    this.fogLevel = (this.fogLevel || 0) + ((WEATHER_FOG[this.mode] || 0) - (this.fogLevel || 0)) * k;
    this.cloudy = (this.cloudy || 0) + ((WEATHER_CLOUDY[this.mode] || 0) - (this.cloudy || 0)) * k;
  }

  cycleMode() {
    const order = Object.keys(WEATHER_MODES);
    this.mode = order[(order.indexOf(this.mode) + 1) % order.length];
    return this.mode;
  }

  // ¿Llueve, nieva o nada en esta columna? (desierto: nada; frío o cumbres: nieve)
  precipitationAt(world, x, z, y) {
    const b = world.biomeAt(x, z);
    if (this.wet && !this.raining) return 0;
    if (b === BIOME.DESERT || b === BIOME.SAVANNA && Math.random() < 0.5) return 2;
    const peak = world.waterLevel + Math.max(30, (world.sy - world.waterLevel) * 0.45);
    return COLD_BIOMES.has(b) || y > peak || this.winter ? 1 : 0;   // (winter: el invierno de las estaciones, game.js)
  }

  update(dt, world, cam, daylight = 1) {
    // Cambios del tiempo en modo variable (algunas lluvias son tormenta).
    if (this.mode === 'variable') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.raining = !this.raining; this.timer = this.nextDuration(this.raining);
        this.storm = this.raining && Math.random() < CONFIG.weather.stormChance;
      }
    } else { this.raining = this.mode === 'lluvia' || this.mode === 'tormenta'; this.storm = this.mode === 'tormenta'; }
    if (this.dry) this.raining = false;   // (un modo de decoración sin lluvia: game.js)
    const st = this.storm && this.raining ? 1 : 0;
    this.stormLevel += Math.sign(st - this.stormLevel) * Math.min(Math.abs(st - this.stormLevel), dt / 8);
    this.updateLightning(dt, cam);
    this.updatePuddles(dt, world, cam, daylight);
    const target = this.raining ? 1 : this.wet || 0;   // (wet: un modo de decoración con lluvia solo de adorno: game.js)
    this.intensity += Math.sign(target - this.intensity) * Math.min(Math.abs(target - this.intensity), dt / 6);

    const active = Math.floor(this.N * this.intensity);
    const rainPos = this.rainMesh.geometry.attributes.position.array;
    const snowPos = this.snowMesh.geometry.attributes.position.array;
    let nr = 0, ns = 0;
    const { R } = this, top = cam.y + 16;
    for (let i = 0; i < this.N; i++) {
      const k = i * 3;
      if (i >= active) { this.kind[i] = 2; continue; }
      // (Re)aparecer arriba, en una columna a cielo abierto.
      if (this.kind[i] === 2 || this.p[k + 1] < this.floor[i]) {
        const x = cam.x + (Math.random() * 2 - 1) * R, z = cam.z + (Math.random() * 2 - 1) * R;
        const gx = Math.floor(x), gz = Math.floor(z);
        const ground = (gx >= 0 && gz >= 0 && gx < world.sx && gz < world.sz) ? world.rainTop(gx, gz) + 1 : world.waterLevel;   // (rainTop: también para en los techos de cristal)
        const kind = this.precipitationAt(world, gx, gz, ground);
        if (ground > top || kind === 2) { this.kind[i] = 2; continue; }
        this.kind[i] = kind;
        this.p[k] = x; this.p[k + 2] = z;
        this.p[k + 1] = Math.max(ground, cam.y - 8) + Math.random() * (top - Math.max(ground, cam.y - 8));
        this.floor[i] = ground;
        this.drift[i] = Math.random() * Math.PI * 2;
      }
      if (this.kind[i] === 0) { this.p[k + 1] -= (20 + 10 * this.stormLevel) * dt; this.p[k] += 6 * this.stormLevel * dt; }
      else { this.drift[i] += dt; this.p[k + 1] -= 2.2 * dt; this.p[k] += Math.sin(this.drift[i]) * 0.4 * dt; }
      // El viento las lleva a la columna de al lado: si allí hay techo por encima (una casa, un invernadero), no entran.
      {
        const gx = Math.floor(this.p[k]), gz = Math.floor(this.p[k + 2]);
        if (gx >= 0 && gz >= 0 && gx < world.sx && gz < world.sz) {
          this.floor[i] = world.rainTop(gx, gz) + 1;
          if (this.p[k + 1] < this.floor[i]) { this.kind[i] = 2; continue; }
        }
      }
      if (this.kind[i] === 0) {
        const sl = this.stormLevel;
        rainPos.set([this.p[k], this.p[k + 1], this.p[k + 2], this.p[k] - 0.3 * sl, this.p[k + 1] + 0.7 + 0.3 * sl, this.p[k + 2]], nr * 6);
        nr++;
      } else {
        const x = this.p[k], y = this.p[k + 1], z = this.p[k + 2];
        snowPos.set([x - 0.04, y, z, x + 0.04, y + 0.06, z], ns * 6);
        ns++;
      }
    }
    this.rainMesh.geometry.setDrawRange(0, nr * 2);
    this.snowMesh.geometry.setDrawRange(0, ns * 2);
    this.rainMesh.geometry.attributes.position.needsUpdate = true;
    this.snowMesh.geometry.attributes.position.needsUpdate = true;
  }

  // Rayos: cada pocos segundos con la tormenta en marcha cae uno cerca; el trueno llega después.
  updateLightning(dt, cam) {
    this.flash = Math.max(0, this.flash - dt * 4);
    if (this.flash2 > 0) { this.flash2 -= dt; if (this.flash2 <= 0) this.flash = Math.max(this.flash, 0.8); }
    if (this.bolt) {
      const b = this.bolt, t = (b.t += dt);
      if (t > 0.6) this.clearBolt(); else b.grow(t / 0.06, this.flash + 0.5 * (1 - t / 0.6));   // (parpadea con los dos destellos)
    }
    if (this.stormLevel < 0.6) return;
    this.boltTimer -= dt;
    if (this.boltTimer > 0) return;
    this.boltTimer = 3 + Math.random() * 12;
    const a = Math.random() * Math.PI * 2, d = 20 + Math.random() * 100;
    const x = cam.x + Math.cos(a) * d, z = cam.z + Math.sin(a) * d, g = this.decor && this.decor.g;
    // Con consecuencias (lightning.js): puede ir a un pararrayos o a un árbol. Lo decide el anfitrión.
    const hit = g && LIGHTNING.on && !g.net.isClient ? LIGHTNING.aim(g, x, z) : null;
    if (!hit) { this.strike(x, z, cam); return; }
    this.strike(hit.x + 0.5, hit.z + 0.5, cam, hit.y); LIGHTNING.land(g, hit);
    if (g.net.active) g.net.queue({ t: 'ry', x: hit.x, y: hit.y, z: hit.z });
  }
  // El rayo en (x, z), a la altura y (o en el suelo), con su fogonazo y su trueno.
  strike(x, z, cam, y) {
    const d = Math.hypot(x - cam.x, z - cam.z);
    this.clearBolt();
    if (this.decor) this.decor.g.villagers.alarm(x, z, 35);
    if (this.decor) this.bolt = new SkyBolt(this.decor, 'lluvia', x, z, cam.y, d, this.boltColor || 0x6f9cff, y);   // (la decoración puede cambiar el color: game.js)
    this.flash = 1; this.flash2 = 0.12;
    Sound.thunder(d);
  }
  clearBolt() { if (this.bolt) { this.bolt.remove(); this.bolt = null; } }

  // Charcos en el suelo al aire libre (no en desiertos ni donde nieva); se secan poco a poco.
  updatePuddles(dt, world, cam, daylight) {
    const wetting = (this.raining && this.intensity > 0.5 || this.wet && this.intensity > 0.3) && !this.winter;   // (en invierno nieva: no hay charcos nuevos)
    this.wetness = Math.min(1, Math.max(0, this.wetness + (wetting ? dt / 40 : -dt / 150)));
    this.puddleMat.opacity = 0.45 * Math.min(1, this.wetness * 2);
    this.puddleMat.color.setHex(0x35507e).multiplyScalar(0.25 + 0.75 * daylight);
    this.puddles.visible = this.wetness > 0.01;
    if (!this.puddles.visible) return;
    this.puddleTimer -= dt;
    const cx = Math.floor(cam.x), cz = Math.floor(cam.z);
    if (this.puddleTimer > 0 && this.puddleAt && Math.abs(cx - this.puddleAt[0]) < 4 && Math.abs(cz - this.puddleAt[1]) < 4) return;
    this.puddleTimer = 2; this.puddleAt = [cx, cz];
    const pos = this.puddles.geometry.attributes.position.array, R = 24, grow = Math.min(1, this.wetness * 1.5);
    let n = 0;
    for (let z = cz - R; z <= cz + R && n < 400; z++) for (let x = cx - R; x <= cx + R && n < 400; x++) {
      if (x < 0 || z < 0 || x >= world.sx || z >= world.sz || cellHash(x, z, 1) > 0.1) continue;
      const top = world.heightMap[z * world.sx + x];
      const d = BLOCKS[world.get(x, top, z)];
      if (top < 0 || world.rainTop(x, z) > top || !d.opaque || d.shape !== 'cube' || world.get(x, top + 1, z) !== B.AIR) continue;
      const b = world.biomeAt(x, z);
      if (b === BIOME.DESERT || COLD_BIOMES.has(b)) continue;
      const r = (0.25 + 0.2 * cellHash(x, z, 2)) * grow, ox = x + 0.5 + (cellHash(x, z, 3) - 0.5) * 0.3, oz = z + 0.5 + (cellHash(x, z, 4) - 0.5) * 0.3, y = top + 1.005;
      // Hexágono algo aplastado: 6 triángulos
      const pts = [];
      for (let k = 0; k < 6; k++) { const an = (k / 6) * Math.PI * 2 + cellHash(x, z, 5); pts.push([ox + Math.cos(an) * r * 1.3, oz + Math.sin(an) * r]); }
      for (let k = 0; k < 6; k++) {
        const p0 = pts[k], p1 = pts[(k + 1) % 6];
        // un triángulo por lado: centro, p1, p0
        pos.set([ox, y, oz, p1[0], y, p1[1], p0[0], y, p0[1]], (n * 6 + k) * 9);
      }
      n++;
    }
    this.puddles.geometry.setDrawRange(0, n * 18);
    this.puddles.geometry.attributes.position.needsUpdate = true;
  }

  reset() {
    this.clearBolt();
    this.kind.fill(2);
    this.storm = this.mode === 'tormenta';
    this.stormLevel = this.storm ? 1 : 0;
    this.wetness = 0;
    this.raining = this.mode === 'lluvia' || this.mode === 'tormenta';
    this.intensity = this.raining ? 1 : 0;
    this.timer = this.nextDuration(this.raining);
  }
}
