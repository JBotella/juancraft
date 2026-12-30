'use strict';

// =====================================================================
//  Armas de asedio: se manejan con clic derecho, se apunta mirando (la vista marca la
//  dirección y la elevación, la rueda la fuerza) y lanzan proyectiles con física que
//  rompen bloques según su dureza. El que dispara calcula los daños; los demás jugadores
//  solo ven el proyectil, y los bloques les llegan como cualquier otro cambio.
// =====================================================================

const SIEGE_AMMO = {
  piedra: { type: 'impact', name: 'Piedra', size: 0.5, color: 0x8a8a8a },
  fuego: { type: 'fire', name: 'Bola de fuego', size: 0.5, color: 0xe06a20, fire: true, blast: 0.8 },
  explosiva: { type: 'blast', name: 'Barril explosivo', size: 0.55, color: 0x6a4424, blast: 1.35, explosive: true },
  brea: { type: 'fire', name: 'Tonel de brea', size: 0.5, color: 0x2a1a10, fire: true, burn: 22, blast: 0.6 },
  metralla: { type: 'shrapnel', name: 'Metralla de piedras', size: 0.28, color: 0x9a9a9a, blast: 0.5, scatter: 6 },
  virote: { type: 'bolt', name: 'Virote', size: 0.14, long: 1.2, color: 0x5a4028, pierce: 7, blast: 0 },
  virotefuego: { type: 'bolt', name: 'Virote incendiario', size: 0.14, long: 1.2, color: 0xe06a20, pierce: 4, fire: true, blast: 0 },
  bala: { type: 'ball', name: 'Bala de hierro', size: 0.34, color: 0x303036, blast: 1 },
  bomba: { type: 'blast', name: 'Bomba', size: 0.42, color: 0x1e1e22, blast: 1.5, explosive: true },
  andanada: { type: 'ball', name: 'Andanada', size: 0.2, color: 0x303036, blast: 0.7, scatter: 7 },
  // Del jugador: no rompen bloques (salvo el cristal), hieren a los animales.
  flecha: { type: 'arrow', name: 'Flecha', size: 0.07, long: 0.8, color: 0x7a5a30, small: true },
  plomo: { type: 'shot', name: 'Bala de plomo', size: 0.07, color: 0x50505a, small: true },
  cuchillo: { type: 'blade', name: 'Cuchillo', size: 0.08, long: 0.5, color: 0xc4c8d0, small: true },
  jabalina: { type: 'arrow', name: 'Jabalina', size: 0.08, long: 1.5, color: 0x8a6a40, small: true },
  granada: { type: 'blast', name: 'Granada', size: 0.2, color: 0x26262a, blast: 1, explosive: true },
  incendiaria: { type: 'fire', name: 'Bomba incendiaria', size: 0.2, color: 0xc06a28, fire: true, blast: 0.8 },
  // Bombas de caída libre (se sueltan volando: caen con la velocidad que llevas, sin impulso).
  bombacaida: { type: 'blast', name: 'Bomba de caída libre', size: 0.24, long: 0.8, color: 0x3c4434, blast: 1, explosive: true },
  // Las potentes: estallan como la TNT y los explosivos (Game.blastAt): un cráter de radio s.bigR, con cascotes y temblor.
  bombagrande: { type: 'blast', name: 'Bomba potente', size: 0.3, long: 1.1, color: 0x3c4434, blast: 1, explosive: true, big: true },
  bombafuego: { type: 'fire', name: 'Bomba incendiaria de caída', size: 0.26, long: 0.9, color: 0xa04a20, blast: 1, fire: true, big: true, bigFire: 0.35 },
  racimo: { type: 'blast', name: 'Bombeta de racimo', size: 0.16, long: 0.45, color: 0x3c4434, blast: 1, explosive: true },
  cohete: { type: 'blast', name: 'Cohete', size: 0.2, long: 1.1, color: 0xa02824, blast: 1.2, explosive: true, fire: true },
};
const SIEGE_GRAVITY = 22;

// Dureza de un bloque frente a un impacto, con los mismos tiempos que romperlo a mano.
function siegeResistance(def) {
  if (def.breakTime !== undefined) return def.breakTime;
  if (/obsidiana/i.test(def.name)) return 2.5;
  return BREAK_TIMES[soundMaterial(def)] || 0.6;
}

class Siege {
  constructor(game) {
    this.g = game;
    this.on = null;      // máquina que se está manejando: { x, y, z, power, ammo, since }
    this.shots = [];     // proyectiles en vuelo
    this.reload = new Map(); // celda -> { t, total, armed } máquinas recargando
    this.hp = new Map();     // celda -> impactos que aguanta aún (solo las máquinas tocadas)
    this.cracks = new Map(); // celda -> daño acumulado por las armas del jugador
    this.chips = new Map();  // máquina -> daño pequeño acumulado
    this.arms = [];      // brazos animados
    // Arco de la trayectoria y marca del punto de caída.
    const N = 64;
    this.linePos = new Float32Array(N * 3);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(this.linePos, 3));
    this.line = new THREE.Points(lg, new THREE.PointsMaterial({ color: 0xffe060, size: 0.22, sizeAttenuation: true, fog: false }));
    this.line.frustumCulled = false; this.line.visible = false; this.line.renderOrder = 3;
    game.scene.add(this.line);
    this.mark = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02)), new THREE.LineBasicMaterial({ color: 0xff5030 }));
    this.mark.visible = false;
    // Relleno translúcido, siempre a la vista: el contorno solo se ve mal desde lejos.
    const fill = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.04, 1.04), new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.45, depthTest: false, depthWrite: false, fog: false }));
    fill.renderOrder = 6;
    this.mark.add(fill);
    game.scene.add(this.mark);
    // Bombas de caída libre (bombAim): los puntos, siempre del mismo tamaño en pantalla (caen desde muy alto y de lejos no se
    // verían), y un círculo en el suelo hasta donde llega la explosión.
    this.lineMat = this.line.material;
    this.bombMat = new THREE.PointsMaterial({ color: 0xffe060, size: 5, sizeAttenuation: false, fog: false });
    this.ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 64 }, (_, i) => new THREE.Vector3(Math.cos(i / 64 * Math.PI * 2), 0, Math.sin(i / 64 * Math.PI * 2)))),
      new THREE.LineBasicMaterial({ color: 0xff5030, transparent: true, opacity: 0.85, depthTest: false, fog: false }));
    this.ring.visible = false; this.ring.renderOrder = 6;
    game.scene.add(this.ring);
    this.hud = $('siegeHud');
    // Una capa de grietas por cada bloque dañado: comparten forma y hay un material por cada etapa.
    this.crackMats = game.crackTex.map((map) => { const m = game.crack.material.clone(); m.map = map; return m; });
    this.crackShown = 0;
    this.crackList = [];   // grietas nuevas para contar a los demás jugadores
    this.sweepT = 0;
  }

  // Cuando se cambia de mundo no queda nada de lo anterior.
  reset() {
    this.leave();
    this.hideBomb();
    for (const s of this.shots) this.dropMesh(s);
    for (const a of this.arms) this.dropArm(a);
    this.shots = []; this.arms = []; this.reload.clear(); this.hp.clear(); this.chips.clear();
    for (const e of this.cracks.values()) this.dropCrack(e);
    this.cracks.clear(); this.crackList.length = 0;
  }

  key(x, y, z) { return this.g.cellKey(x, y, z); }

  // ---------- Manejar la máquina ----------
  enter(x, y, z) {
    const g = this.g, id = g.world.get(x, y, z), spec = BLOCKS[id].siege;
    if (!spec) return;
    if (g.guestBlocked('danger')) return;
    this.hideBomb();
    this.on = { x, y, z, power: this.lastPower || 0.75, ammo: 0, since: performance.now() };
    this.hud.classList.remove('hidden');
    this.line.visible = true;
    Sound.click();
    this.updateHud();
  }

  leave() {
    if (!this.on) return;
    this.on = null;
    this.hud.classList.add('hidden');
    this.line.visible = this.mark.visible = false;
    this.markCell = null;
  }

  spec() { return this.on && (BLOCKS[this.g.world.get(this.on.x, this.on.y, this.on.z)].siege || null); }
  ammoNow() { const s = this.spec(); return s ? SIEGE_AMMO[s.ammo[this.on.ammo % s.ammo.length]] : null; }

  wheel(up) {
    if (!this.on) return;
    this.on.power = Math.min(1, Math.max(0.25, this.on.power + (up ? 0.05 : -0.05)));
    this.lastPower = this.on.power;
    this.updateHud();
  }

  pickAmmo(i) {
    const s = this.spec();
    if (s && i < s.ammo.length) { this.on.ammo = i; this.updateHud(); }
  }

  updateHud() {
    const s = this.spec();
    if (!s) return;
    const r = this.reload.get(this.key(this.on.x, this.on.y, this.on.z));
    const ammo = s.ammo.map((a, i) => (i === this.on.ammo % s.ammo.length ? `[${i + 1} ${SIEGE_AMMO[a].name}]` : `${i + 1} ${SIEGE_AMMO[a].name}`)).join('   ');
    const hp = this.hp.get(this.key(this.on.x, this.on.y, this.on.z));
    this.hud.textContent = `${s.name} · Resistencia ${hp === undefined ? s.hp : hp}/${s.hp} · Fuerza ${Math.round(this.on.power * 100)}% · ${r ? 'Recargando ' + Math.ceil(r.t) + ' s' : 'LISTA'}\n${ammo}\nTeclas 1-${s.ammo.length} proyectil · Clic izq. disparar · Clic der. soltar · Rueda fuerza · Mira para apuntar · Z zoom al punto de caída`;
  }

  // Punto de salida y velocidad según hacia dónde se mira.
  aim() {
    const g = this.g, o = this.on, s = this.spec(), d = g.lastDir;
    if (!s || !d) return null;
    const yaw = Math.atan2(d.x, d.z), h = Math.hypot(d.x, d.z);
    const el = Math.min(s.maxEl, Math.max(s.minEl, Math.atan2(d.y, h) + s.lift));
    const v = s.speed * o.power, c = Math.cos(el);
    const dir = { x: Math.sin(yaw) * c, y: Math.sin(el), z: Math.cos(yaw) * c };
    return {
      x: o.x + 0.5 + Math.sin(yaw) * s.muzzle, y: o.y + s.height, z: o.z + 0.5 + Math.cos(yaw) * s.muzzle,
      vx: dir.x * v, vy: dir.y * v, vz: dir.z * v, gravity: s.flat ? SIEGE_GRAVITY * 0.35 : SIEGE_GRAVITY, f: dirFromLook(d.x, d.z),
    };
  }

  // ¿Choca algo en la celda? Las plantas y el aire no paran el proyectil.
  stops(x, y, z, own) {
    const w = this.g.world, id = w.get(Math.floor(x), Math.floor(y), Math.floor(z));
    if (id === B.AIR) return false;
    const d = BLOCKS[id];
    if (d.liquid || !d.solid || d.plant) return false;
    if (own && siegeCovers(own, Math.floor(x), Math.floor(y), Math.floor(z))) return false;
    return true;
  }

  // Dibuja el arco y marca dónde caerá.
  preview(a) {
    const p = this.linePos, n = p.length / 3;
    let x = a.x, y = a.y, z = a.z, vy = a.vy, i = 0, hit = null;
    const own = [this.on.x, this.on.y, this.on.z], w = this.g.world;
    for (let k = 0; k < 900 && !hit; k++) {
      const dt = 0.02, nx = x + a.vx * dt, ny = y + vy * dt, nz = z + a.vz * dt;
      vy -= a.gravity * dt;
      if (k % 5 === 0 && i < n) { const q = i * 3; p[q] = x; p[q + 1] = y; p[q + 2] = z; i++; }
      x = nx; y = ny; z = nz;
      if (y < 0 || x < -32 || z < -32 || x > w.sx + 32 || z > w.sz + 32) break;
      if (this.stops(x, y, z, own)) hit = [Math.floor(x), Math.floor(y), Math.floor(z)];
    }
    this.line.geometry.attributes.position.needsUpdate = true;
    this.line.geometry.setDrawRange(0, i);
    this.mark.visible = !!hit;
    this.markCell = hit;
    if (hit) this.mark.position.set(hit[0] + 0.5, hit[1] + 0.5, hit[2] + 0.5);
  }

  // ---------- Trayectoria de las bombas de caída libre ----------
  // Volando con una en la mano: por dónde caerá si se suelta ahora (con la velocidad que llevas), dónde da y hasta dónde
  // llega. Los mismos pasos que el proyectil de verdad (stepShot): para en el agua y, si es la regulable en el aire, donde
  // estalla. w: el arma; null o sin volar, nada.
  bombAim(w) {
    const g = this.g, a = w && w.drop && g.playing && !g.photoMode && !(g.player.onGround && !g.player.flying) ? this.dropStart(w) : null;
    if (!a) { this.hideBomb(); return; }
    const W = g.world, p = this.linePos, n = p.length / 3, h = 0.005;
    let { x, y, z, vy } = a, i = 0, t = 0, hit = null;
    for (let k = 0; k < 4000 && !hit; k++) {
      if (k % 20 === 0 && i < n) { p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z; i++; }
      vy -= a.gravity * h; x += a.vx * h; y += vy * h; z += a.vz * h; t += h;
      if (y < -2 || x < -40 || z < -40 || x > W.sx + 40 || z > W.sz + 40) break;
      const cx = Math.floor(x), cy = Math.floor(y), cz = Math.floor(z), id = W.get(cx, cy, cz);
      if (BLOCKS[id].liquid || this.stops(x, y, z, null)) hit = [cx, cy, cz];
      else if (a.air && vy < 0 && id === B.AIR) {
        let q = 1; while (q <= a.air && W.get(cx, cy - q, cz) === B.AIR) q++;
        if (q <= a.air && cy - q >= 0) hit = [cx, cy, cz];
      }
    }
    this.bombOn = true;
    this.line.material = this.bombMat;
    this.line.geometry.attributes.position.needsUpdate = true;
    this.line.geometry.setDrawRange(0, i);
    this.line.visible = true;
    this.mark.visible = this.ring.visible = !!hit;
    this.markCell = hit;
    if (!hit) return;
    // (La marca, más grande cuanto más lejos, para que se vea desde arriba.)
    this.mark.position.set(hit[0] + 0.5, hit[1] + 0.5, hit[2] + 0.5);
    this.mark.scale.setScalar(Math.max(1, this.mark.position.distanceTo(g.camera.position) / 60));
    // En el agua, el proyectil se hunde sin estallar: sin círculo. Las de racimo, hasta donde se abren.
    this.ring.visible = !BLOCKS[W.get(...hit)].liquid;
    const r = a.r || w.blast * SIEGE_AMMO[w.ammo].blast;
    this.ring.position.set(x, hit[1] + (a.air ? 0.5 : 1.05), z);
    this.ring.scale.setScalar(Math.max(0.5, r + (w.count > 1 ? w.spread * 30 * t : 0)));
  }
  hideBomb() {
    if (!this.bombOn) return;
    this.bombOn = false;
    this.line.material = this.lineMat;
    this.line.visible = this.mark.visible = this.ring.visible = false;
    this.mark.scale.setScalar(1);
    this.markCell = null;
  }
  // De dónde sale una bomba y con qué velocidad si se suelta ahora. Bajo los pies, con la velocidad que llevas (volando, cae
  // por delante si vas deprisa). En el suelo, se deja caer delante, a un paso.
  dropStart(w) {
    const p = this.g.player, dir = this.g.lastDir, v = p.vel || { x: 0, y: 0, z: 0 }, on = p.onGround && !p.flying;
    if (!dir) return null;
    const a = on ? { x: p.pos.x + dir.x * 1.2, y: p.pos.y + 0.5, z: p.pos.z + dir.z * 1.2, vx: dir.x * 2, vy: 1, vz: dir.z * 2, gravity: w.gravity }
      : { x: p.pos.x, y: p.pos.y - 0.6, z: p.pos.z, vx: v.x, vy: Math.min(0, v.y) - 1, vz: v.z, gravity: w.gravity };
    a.r = w.radii ? this.bombR(w) : w.bigR || 0;
    if (w.radii && this.airBurst) a.air = this.airBurstH(a.r);
    return a;
  }

  // Zoom manejando una máquina: la vista se va al punto de caída. Solo cambia la cámara: el tiro lo sigue
  // marcando hacia dónde mira el jugador, así que el ratón mueve el punto de caída dentro de la imagen ampliada.
  aimCamera(dt) {
    const g = this.g;
    if (this.on) this.line.visible = !g.zooming; // con zoom sobra el arco: el punto cercano taparía el blanco
    if (!this.on || !g.zooming || !this.mark.visible) { this.zoomAt = null; return; }
    const m = this.mark.position;
    if (!this.zoomAt) this.zoomAt = g.camera.position.clone().addScaledVector(g.lastDir, m.distanceTo(g.camera.position));
    this.zoomAt.lerp(m, Math.min(1, dt * 9));
    g.camera.lookAt(this.zoomAt);
    g.camera.updateMatrixWorld();
  }

  // ---------- Disparar ----------
  fire() {
    const g = this.g, o = this.on, s = this.spec();
    if (!s) { this.leave(); return; }
    const k = this.key(o.x, o.y, o.z);
    if (this.reload.has(k)) { g.toast('Aún está recargando'); return; }
    const a = this.aim(), ammoId = s.ammo[o.ammo % s.ammo.length];
    if (!a) return;
    // La máquina se gira sola hacia donde apuntas (de cuatro en cuatro lados).
    const id = g.world.get(o.x, o.y, o.z), d = BLOCKS[id];
    if (d.siege.f !== a.f) g.setBlock(o.x, o.y, o.z, d.siege.base + a.f);
    this.launch(a, ammoId, s, [o.x, o.y, o.z], true);
    g.net.queue({ t: 'sg', x: a.x, y: a.y, z: a.z, vx: a.vx, vy: a.vy, vz: a.vz, g: a.gravity, a: ammoId, w: s.key, c: [o.x, o.y, o.z] });
    this.startReload(o.x, o.y, o.z, s, a.f);
    this.updateHud();
  }

  // Lanza un proyectil. mine: este jugador calcula los daños.
  launch(a, ammoId, s, own, mine) {
    const am = SIEGE_AMMO[ammoId], count = s.count || am.scatter || 1;
    for (let i = 0; i < count; i++) {
      const j = s.spread || (am.scatter ? 0.09 : 0);
      // Las de racimo se abren al soltarlas: a cada una, un empujón de lado (la velocidad propia es casi cero).
      const kick = s.drop && count > 1 ? [Math.cos(i / count * 6.283) * s.spread * 30, Math.sin(i / count * 6.283) * s.spread * 30] : [0, 0];
      this.shots.push({
        x: a.x, y: a.y, z: a.z, gravity: a.gravity, ammoId, power: s.blast || s.damage, own, mine, t: 0, pierce: am.pierce || 0, dmg: s.dmg, gun: !!s.gun, bolt: s.bolt || 2.5, kind: am.type,
        vx: a.vx * (1 + (Math.random() - 0.5) * j * 2) + kick[0], vy: a.vy * (1 + (Math.random() - 0.5) * j * 2), vz: a.vz * (1 + (Math.random() - 0.5) * j * 2) + kick[1],
        spin: Math.random() * 6, mesh: this.makeMesh(am), bigR: a.r || 0, air: a.air || 0,
      });
    }
    this.fireFx(a, s);
  }

  makeMesh(am) {
    const geo = am.long ? new THREE.BoxGeometry(am.size, am.size, am.long) : new THREE.IcosahedronGeometry(am.size, 0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: am.color }));
    m.matrixAutoUpdate = true;
    this.g.scene.add(m);
    return m;
  }

  dropMesh(s) { this.g.scene.remove(s.mesh); s.mesh.geometry.dispose(); s.mesh.material.dispose(); }

  fireFx(a, s) {
    const g = this.g, P = g.particles;
    const dist = Math.hypot(a.x - g.player.pos.x, a.y - g.player.pos.y, a.z - g.player.pos.z);
    if (s.key && BLOCKS[s.key].weapon) {
      if (s.drop) {
        // El silbido de la bomba al caer: desde poco después de soltarla hasta que llega al suelo (si cae lo bastante).
        const w = g.world; let y = Math.floor(a.y);
        while (y > 0 && w.get(Math.floor(a.x), y, Math.floor(a.z)) === B.AIR) y--;
        const h = a.y - (y + 1), G = a.gravity, t = (a.vy + Math.sqrt(a.vy * a.vy + 2 * G * Math.max(0, h))) / G;
        Sound.click();
        if (t > 0.9 && Sound.whistle) Sound.whistle(t - 0.25, 0.25, dist);
        return;
      }
      if (!s.gun) { Sound.click(); return; }
      Sound.explosion(dist, 0.7);
      if (CONFIG.graphics.particles) {
        const smoke = Particles.wholeTile(T_SMOKE), k = 1 / Math.max(1, Math.hypot(a.vx, a.vy, a.vz));
        for (let i = 0; i < 6; i++) P.spawn({ x: a.x + a.vx * k, y: a.y + a.vy * k - 0.1, z: a.z + a.vz * k, vx: a.vx * k * 2, vy: 0.4, vz: a.vz * k * 2, life: 0.9, size: 0.22, grow: 0.3, uv: smoke, r: 0.7, g: 0.7, b: 0.7, kind: 1 });
      }
    } else if (s.gun) {
      Sound.explosion(dist, 3);
      if (CONFIG.graphics.particles) {
        const smoke = Particles.wholeTile(T_SMOKE), flame = Particles.wholeTile(T_FLAME), k = 1 / Math.max(1, Math.hypot(a.vx, a.vy, a.vz));
        for (let i = 0; i < 16; i++) P.spawn({ x: a.x, y: a.y, z: a.z, vx: a.vx * k * 5 + (Math.random() - 0.5) * 2, vy: a.vy * k * 5 + Math.random(), vz: a.vz * k * 5 + (Math.random() - 0.5) * 2, life: 1.6, size: 0.6 + Math.random() * 0.5, grow: 0.5, uv: smoke, r: 0.6, g: 0.6, b: 0.6, kind: 1 });
        for (let i = 0; i < 5; i++) P.spawn({ x: a.x, y: a.y, z: a.z, vx: a.vx * k * 8, vy: a.vy * k * 8, vz: a.vz * k * 8, life: 0.2, size: 0.6, uv: flame, r: 1, g: 1, b: 1, kind: 2 });
      }
    } else { Sound.door(true); Sound.block('place', 'wood'); }
  }

  // Tras disparar: la pieza móvil salta y vuelve a cargarse poco a poco.
  // Sin recarga (Opciones → Reglas del mundo): lista en un cuarto de segundo, lo justo para ver el brazo moverse.
  startReload(x, y, z, s, f) {
    const g = this.g, t = CONFIG.physics.weaponReload === false ? Math.min(s.reload, 0.25) : s.reload;
    g.setBlock(x, y, z, s.base + f + 4);
    this.reload.set(this.key(x, y, z), { x, y, z, t, s, f });
    this.playArm(x, y, z, s, f, t);
  }

  // Brazo que se mueve: se dibuja suelto mientras el bloque está sin él.
  playArm(x, y, z, s, f, reload) {
    if (!s.armBoxes) return;
    const g = this.g, geo = this.armGeometry(s);
    const m = new THREE.Mesh(geo, g.hand.material), root = new THREE.Group(), [px, py, pz] = s.pivot;
    // Centro de giro del brazo, ya orientado como la máquina.
    const c = Math.cos(f * Math.PI / 2), n = Math.sin(f * Math.PI / 2), lx = px - 0.5, lz = pz - 0.5;
    root.position.set(x + 0.5 + lx * c - lz * n, y + py, z + 0.5 + lx * n + lz * c);
    root.rotation.y = -f * Math.PI / 2;
    root.add(m);
    g.scene.add(root);
    this.arms.push({ root, m, t: 0, swing: s.swing, rest: s.rest || 0, kick: 0.28, reload });
  }

  armGeometry(s) {
    if (s.armGeo) return s.armGeo;
    const mb = new MeshBuilder(true, 256), [px, py, pz] = s.pivot;
    for (const b of s.armBoxes) {
      const box = { b: [b.b[0] - px, b.b[1] - py, b.b[2] - pz, b.b[3] - px, b.b[4] - py, b.b[5] - pz], skip: -1, o: [b.b[0] - px, b.b[1] - py, b.b[2] - pz], s: [1 / Math.max(1, b.b[3] - b.b[0]), 1 / Math.max(1, b.b[4] - b.b[1]), 1 / Math.max(1, b.b[5] - b.b[2])] };
      for (let fi = 0; fi < 6; fi++) mb.boxFace(0, 0, 0, fi, b.t, FACES[fi].shade, 0, box);
    }
    return (s.armGeo = mb.toGeometry());
  }

  dropArm(a) { this.g.scene.remove(a.root); }

  // ---------- Cada fotograma ----------
  update(dt) {
    const g = this.g;
    if (!g.world) return;
    // Si un bloque dañado se ha cambiado o quitado, sus grietas desaparecen.
    this.sweepT -= dt;
    if (this.sweepT <= 0) {
      this.sweepT = 1;
      for (const [k, e] of this.cracks) if (g.world.get(e.x, e.y, e.z) !== e.id) { this.dropCrack(e); this.cracks.delete(k); }
    }
    if (this.on) {
      const o = this.on, p = g.player.pos;
      if (!BLOCKS[g.world.get(o.x, o.y, o.z)].siege || Math.hypot(p.x - o.x, p.z - o.z) > 8) this.leave();
      else { const a = this.aim(); if (a) this.preview(a); this.updateHud(); }
    } else this.bombAim(this.heldWeapon());
    for (const [k, r] of this.reload) {
      r.t -= dt;
      if (r.t > 0) continue;
      this.reload.delete(k);
      const id = g.world.get(r.x, r.y, r.z), d = BLOCKS[id];
      if (d.siege && d.siege.fired) g.setBlock(r.x, r.y, r.z, d.siege.base + d.siege.f); // vuelve a estar armada
    }
    for (let i = this.arms.length - 1; i >= 0; i--) {
      const a = this.arms[i];
      a.t += dt;
      // Salta de golpe y luego baja despacio hasta cargarse.
      const k = a.t < a.kick ? 1 - (1 - a.t / a.kick) ** 3 : 1 - (a.t - a.kick) / Math.max(0.1, a.reload - a.kick);
      a.root.rotation.x = 0; a.m.rotation.x = a.swing * Math.max(0, k);
      if (a.t >= a.reload) { this.dropArm(a); this.arms.splice(i, 1); }
    }
    for (let i = this.shots.length - 1; i >= 0; i--) if (this.stepShot(this.shots[i], dt)) { this.dropMesh(this.shots[i]); this.shots.splice(i, 1); }
    this.updateTarget();
  }

  // Avanza un proyectil. Devuelve true si se acabó.
  stepShot(s, dt) {
    const g = this.g, w = g.world, am = SIEGE_AMMO[s.ammoId], steps = Math.max(1, Math.ceil(Math.hypot(s.vx, s.vy, s.vz) * dt / 0.4)), h = dt / steps;
    s.t += dt;
    for (let i = 0; i < steps; i++) {
      s.vy -= s.gravity * h;
      s.x += s.vx * h; s.y += s.vy * h; s.z += s.vz * h;
      if (s.y < -2 || s.x < -40 || s.z < -40 || s.x > w.sx + 40 || s.z > w.sz + 40 || s.t > 20) return true;
      const cx = Math.floor(s.x), cy = Math.floor(s.y), cz = Math.floor(s.z), id = w.get(cx, cy, cz);
      // En el aire: estalla al bajar hasta air bloques sobre lo primero que tenga debajo (bajando).
      if (s.air && s.vy < 0 && s.mine) {
        let k = 1; while (k <= s.air && w.get(cx, cy - k, cz) === B.AIR) k++;
        if (k <= s.air && cy - k >= 0 && id === B.AIR) { this.impact(s, cx, cy, cz, am); return true; }
      }
      if (BLOCKS[id].liquid) { // chapuzón: el proyectil se hunde sin hacer daño
        if (BLOCKS[id].liquidKind === 'water') { g.bubbles && g.bubbles(s.x, cy + 0.9, s.z, 12, 0.8); Sound.splash && Sound.splash(); }
        return true;
      }
      if (s.foe && g.monsters.arrow(s)) return true;   // (la flecha de un esqueleto)
      if (s.mine && this.hitMobs(s)) { if (!s.pierce) return true; }
      if (!this.stops(s.x, s.y, s.z, s.t < 0.5 ? s.own : null)) continue;
      if (s.mine) { if (this.impact(s, cx, cy, cz, am)) return true; } else if (!s.pierce) return true;
      if (!s.mine) { s.pierce--; if (s.pierce <= 0) return true; }
    }
    const m = s.mesh;
    m.position.set(s.x, s.y, s.z);
    if (am.long) m.lookAt(s.x + s.vx, s.y + s.vy, s.z + s.vz);
    else { s.spin += dt * 7; m.rotation.set(s.spin, s.spin * 0.7, 0); }
    const l = g.brightnessAt(Math.floor(s.x), Math.max(0, Math.floor(s.y)), Math.floor(s.z));
    if (!am.fire) m.material.color.setHex(am.color).multiplyScalar(Math.max(0.2, l));
    if ((am.fire || am.explosive) && CONFIG.graphics.particles && Math.random() < 0.7) {
      g.particles.spawn({ x: s.x, y: s.y, z: s.z, vy: 0.5, life: 0.6, size: 0.35, uv: Particles.wholeTile(am.fire ? T_FLAME : T_SMOKE), r: 1, g: 1, b: 1, kind: am.fire ? 2 : 1 });
    }
    return false;
  }

  hitMobs(s) {
    const g = this.g, list = g.mobs.list, far = SIEGE_AMMO[s.ammoId].small ? 0.85 : 1.1;
    for (const m of g.monsters.list) {
      const r = m.def.w / 2 + 0.25;
      if (Math.abs(m.pos.x - s.x) > r || Math.abs(m.pos.z - s.z) > r || s.y < m.pos.y - 0.2 || s.y > m.pos.y + m.def.h + 0.2) continue;
      const v = Math.max(1, Math.hypot(s.vx, s.vz));
      this.hurtMob(m, s.dmg || 10, { x: s.vx / v, z: s.vz / v });
      return true;
    }
    for (const m of list.slice()) {
      if (Math.hypot(m.pos.x - s.x, m.pos.y + 0.5 - s.y, m.pos.z - s.z) > far) continue;
      const v = Math.max(1, Math.hypot(s.vx, s.vz));
      this.hurtMob(m, s.dmg || 99, { x: s.vx / v, z: s.vz / v });
      return true;
    }
    return false;
  }

  // Herida a un animal: los pequeños aguantan menos. En red manda el anfitrión.
  // En survival, los monstruos tienen su vida (monsters.js), los animales dan carne y a los aldeanos no se les mata.
  hurtMob(m, dmg, dir) {
    const g = this.g;
    if (m.monster) { g.monsters.hurt(m, dmg * 2, dir, 0); return; }
    if (m.type === 'horse') { if (g.net.isClient) g.net.queue({ t: 'hit', i: m.rid, dx: dir.x, dz: dir.z }); else g.mobs.hit(m, dir); return; }   // (no mueren: horses.js)
    if (g.survival.on && (m.type === 'villager' || BAG.blows[m.type])) {
      if (g.net.isClient) g.net.queue({ t: 'hit', i: m.rid, dx: dir.x, dz: dir.z }); else g.mobs.hit(m, dir);
      g.bag.strike(m); return;
    }
    if (g.net.isClient) { g.net.queue({ t: 'hm', i: m.rid, d: dmg, dx: dir.x, dz: dir.z }); return; }
    m.wounds = (m.wounds || 0) + dmg;
    if (m.wounds >= (m.def.h > 1 ? 8 : 4)) {
      g.breakParticles(Math.floor(m.pos.x), Math.floor(m.pos.y), Math.floor(m.pos.z), B.PLANKS === 0 ? 1 : B.DIRT, 6);
      Sound.animal(m.def.sound, 1);
      g.mobs.remove(m);
      return;
    }
    g.mobs.hit(m, dir);
  }

  // ---------- Armas del jugador ----------
  heldWeapon() { return BLOCKS[this.g.hotbar[this.g.slot]].weapon || null; }

  // Bomba regulable: la potencia elegida (radio de la explosión, en bloques), que se cambia con el clic derecho.
  bombR(w) { const rr = w.radii, i = this.bombI === undefined ? rr.indexOf(w.bigR) : this.bombI; return rr[Math.max(0, Math.min(rr.length - 1, i))]; }
  cycleBomb(w, step) {
    const rr = w.radii, cur = rr.indexOf(this.bombR(w));
    this.bombI = (cur + step + rr.length) % rr.length;
    this.bombToast(w);
  }
  // Dónde estalla: al tocar el suelo, o en el aire, a una altura sobre el suelo de la mitad del radio (al menos 2): el
  // cráter es menos hondo y la onda barre más lo que hay encima del suelo (casas, árboles, murallas).
  airBurstH(r) { return Math.max(2, Math.round(r / 2)); }
  toggleAirBurst() { this.airBurst = !this.airBurst; this.bombToast(this.heldWeapon()); }
  bombToast(w) {
    const r = this.bombR(w);
    this.g.toast('Bomba regulable: ' + r + ' bloques de radio, ' + (this.airBurst ? 'estalla en el aire (a ' + this.airBurstH(r) + ' del suelo)' : 'estalla al tocar el suelo'));
    Sound.click(); this.g.swingT = 1;
  }

  // Clic izquierdo con un arma en la mano (también mientras se mantiene pulsado).
  useWeapon(w) {
    const g = this.g, now = performance.now();
    if (now < (this.weaponReady || 0)) return;
    if (w.danger && g.guestBlocked('danger')) { this.weaponReady = now + 500; return; }
    // Sin recarga (Opciones → Reglas del mundo; en survival no cuenta), seguido; aun así, no más de un disparo cada 0,12 s (con el clic
    // pulsado se dispara en cada fotograma: si no, serían 60 por segundo).
    this.weaponReady = now + (CONFIG.physics.weaponReload === false && !g.survival.on ? Math.min(w.wait, 0.12) : w.wait) * 1000;
    g.swingT = 1;
    const dir = g.lastDir, eye = g.lastEye;
    if (!dir || !eye) return;
    if (w.ammo && w.drop) {
      const a = this.dropStart(w);
      this.launch(a, w.ammo, w, null, true);
      g.net.queue({ t: 'sg', x: a.x, y: a.y, z: a.z, vx: a.vx, vy: a.vy, vz: a.vz, g: a.gravity, a: w.ammo, w: w.key, c: null, r: a.r });
      return;
    }
    if (w.ammo) {
      const ox = eye.x + dir.x * 0.6, oy = eye.y + dir.y * 0.6 - 0.08, oz = eye.z + dir.z * 0.6, lift = w.throwIt ? 0.12 : 0;
      const a = { x: ox, y: oy, z: oz, vx: dir.x * w.speed, vy: (dir.y + lift) * w.speed, vz: dir.z * w.speed, gravity: w.gravity };
      this.launch(a, w.ammo, w, null, true);
      g.net.queue({ t: 'sg', x: a.x, y: a.y, z: a.z, vx: a.vx, vy: a.vy, vz: a.vz, g: a.gravity, a: w.ammo, w: w.key, c: null });
      return;
    }
    // Cuerpo a cuerpo.
    const mh = g.mobs.raycast(eye, dir, w.reach), h = raycast(g.world, eye, dir, w.reach);
    if (mh && (!h || mh.t < h.t)) { this.hurtMob(mh.mob, w.dmg, dir); Sound.block('break', 'cloth'); return; }
    if (h) { this.damageBlock(h.x, h.y, h.z, w.dmg, w.kind || 'blade'); this.flushCracks(); }
  }

  // Golpe de un arma del jugador a un bloque: el daño se acumula (con grietas) hasta romperlo. Las hachas van mejor con la
  // madera, las mazas con la piedra y el metal, y filos y flechas cuestan contra lo duro. Devuelve true si lo rompe.
  damageBlock(x, y, z, dmg, kind, quiet) {
    const g = this.g, w = g.world, id = w.get(x, y, z), d = BLOCKS[id];
    if (id === B.AIR || d.liquid || id === B.BEDROCK || id === B.OBSIDIAN) return false;
    if (g.net.isClient && g.netPerms && g.netPerms.build === false) return false;
    // La TNT y los explosivos (súper TNT, dinamita, cargas...) no se rompen: se encienden, con poca mecha (en cadena).
    if (id === B.TNT || d.explosive) {
      if (CONFIG.physics.tntExplodes) { const f = 0.3 + Math.random() * 0.5; if (id === B.TNT) g.igniteTnt(x, y, z, f); else g.armExplosive(x, y, z, f, true); }
      return false;
    }
    if (!CONFIG.physics.siegeBreaks) return false;
    if (d.ghost || d.siege) { // las máquinas se desgastan poco a poco
      const m = d.siege ? [x, y, z] : siegeMainOf(w.getFn, x, y, z);
      if (!m) return false;
      const spec = BLOCKS[w.get(m[0], m[1], m[2])].siege, bite = dmg * machineFactor(spec, kind);
      if (!(bite > 0)) { if (!quiet) Sound.block('place', 'metal'); return false; }
      const k = this.key(m[0], m[1], m[2]), c = (this.chips.get(k) || 0) + bite;
      const worn = c >= 6 || !CONFIG.physics.weaponWear;
      this.chips.set(k, worn ? 0 : c);
      g.breakParticles(m[0], m[1], m[2], id, 3);
      if (worn) this.hurtMachine(m, 1);
      return false;
    }
    const mat = soundMaterial(d), f = damageFactor(kind, d);
    if (!(f > 0)) { if (!quiet) { g.breakParticles(x, y, z, id, 2); Sound.block('place', mat); } return false; } // ni le araña
    const need = this.blockHealth(d), k = this.key(x, y, z);
    let e = this.cracks.get(k);
    if (!e || e.id !== id) { if (e) this.dropCrack(e); e = { id, dmg: 0, x, y, z, mesh: null }; this.cracks.set(k, e); }
    e.dmg += dmg * f;
    if (e.dmg >= need || !CONFIG.physics.weaponWear) {
      this.dropCrack(e);
      this.cracks.delete(k);
      if (!quiet) { g.breakParticles(x, y, z, id, 14); Sound.block('break', mat); }
      this.breakCell(x, y, z, id);
      return true;
    }
    if (!quiet) { g.breakParticles(x, y, z, id, 3); Sound.block('place', mat); }
    this.showDamage(e, e.dmg / need);
    this.crackList.push(x, y, z, +(e.dmg / need).toFixed(2));
    return false;
  }

  // Daño de un impacto directo. spec: máquina o arma; am: proyectil. { dmg, kind, machine } (machine: daño a otra máquina).
  directHit(spec, am) {
    // Lo que se reparte (metralla, trabuco): no todo cae en el mismo bloque; se cuenta algo más de la mitad.
    const spread = Math.max(1, (spec.count || (am && am.scatter) || 1) * 0.6);
    if (am && am.pierce) return { dmg: spec.bolt || 2.5, kind: am.type, machine: 1 };
    if (am && !am.small) {
      const r = (spec.blast || spec.damage) * (am.blast === undefined ? 1 : am.blast), boost = am.explosive || spec.gun ? 1.6 : 1;
      if (r <= 0) return { dmg: 0, kind: am.type, machine: 0 };
      return { dmg: r * 0.6 * boost * spread, kind: am.type, machine: (am.explosive ? 2.2 : 1.4) * 2 };
    }
    return { dmg: spec.dmg * spread, kind: am ? am.type : spec.kind || 'blade', chip: true };
  }

  // Datos del bloque (x, y, z) para el marcador: nombre, parte que le queda y texto.
  targetInfo(x, y, z, hit) {
    const w = this.g.world, id = w.get(x, y, z), d = BLOCKS[id];
    if (id === B.AIR || d.liquid) return null;
    const P = CONFIG.physics, n = (v) => v.toFixed(1).replace('.', ','), times = (c) => (c === 1 ? '1 impacto' : c + ' impactos');
    const main = d.ghost ? siegeMainOf(w.getFn, x, y, z) : d.siege ? [x, y, z] : null;
    if (main) {
      const def = BLOCKS[w.get(main[0], main[1], main[2])], k = this.key(main[0], main[1], main[2]), left = this.hp.has(k) ? this.hp.get(k) : def.siege.hp;
      // Daño real a esta máquina: las armas de mano desgastan de 6 en 6; lo demás, de golpe.
      const mf = machineFactor(def.siege, hit.kind), bite = hit.chip ? hit.dmg * mf : 0;
      const each = hit.chip ? (bite > 0 ? 1 / Math.ceil(6 / bite) : 0) : Math.round(hit.machine * mf);
      const hits = !P.weaponWear ? 1 : Math.max(1, Math.ceil(left / Math.max(0.01, each)));
      return { name: def.siege.name, f: left / def.siege.hp, text: `Resistencia ${left}/${def.siege.hp} · ${P.siegeBreaks && each > 0 ? times(hits) : 'sin daño'}` };
    }
    if (id === B.BEDROCK || id === B.OBSIDIAN) return { name: d.name, f: 1, text: 'Indestructible' };
    const total = this.blockHealth(d), e = this.cracks.get(this.key(x, y, z)), done = e && e.id === id ? e.dmg : 0, left = Math.max(0, total - done);
    if (!P.siegeBreaks) return { name: d.name, f: left / total, text: 'Las armas no rompen bloques' };
    const power = hit.dmg * damageFactor(hit.kind, d);
    if (!P.weaponWear) return { name: d.name, f: 1, text: power > 0 ? 'Cae de 1 impacto' : 'sin daño' };
    if (total <= 0.1) return { name: d.name, f: 1, text: 'Frágil · cae de 1 impacto' };
    return { name: d.name, f: left / total, text: `Aguante ${n(left)} / ${n(total)} · ${power > 0 ? times(Math.max(1, Math.ceil(left / power))) : 'sin daño'}` };
  }

  // Pinta el marcador. Solo toca la página si algo ha cambiado.
  showTarget(i) {
    const key = i ? i.name + '|' + i.text + '|' + i.f.toFixed(2) : '';
    if (key === this.targetKey) return;
    this.targetKey = key;
    $('targetHud').classList.toggle('hidden', !i);
    if (!i) return;
    $('targetName').textContent = i.name; $('targetText').textContent = i.text;
    const fill = $('targetFill');
    fill.style.width = Math.max(2, i.f * 100) + '%';
    fill.style.background = i.f > 0.6 ? '#6cc26c' : i.f > 0.3 ? '#e0b040' : '#d05040';
  }

  // Marcador: con una máquina, el bloque donde caerá el tiro; con un arma, el bloque al que se apunta.
  updateTarget() {
    const g = this.g;
    if (this.on) {
      const s = this.spec(), a = this.ammoNow();
      this.showTarget(this.markCell && s ? this.targetInfo(...this.markCell, this.directHit(s, a)) : null);
      return;
    }
    const w = g.playing ? this.heldWeapon() : null;
    if (!w || !g.lastDir || !g.lastEye) { this.showTarget(null); return; }
    if (this.bombOn) { this.showTarget(this.markCell ? this.targetInfo(...this.markCell, this.directHit(w, SIEGE_AMMO[w.ammo])) : null); return; }   // (donde caerá la bomba)
    const h = raycast(g.world, g.lastEye, g.lastDir, w.ammo ? 80 : w.reach);
    this.showTarget(h ? this.targetInfo(h.x, h.y, h.z, this.directHit(w, w.ammo ? SIEGE_AMMO[w.ammo] : null)) : null);
  }

  // Daño que aguanta un bloque: depende del material (tabla en blocks-v9.js). Los portones aguantan el triple.
  blockHealth(d) { return blockToughness(d) * (d.big ? 3 : 1); }

  // Dibuja las grietas del bloque, ajustadas a su forma.
  showDamage(e, f) {
    const g = this.g, boxes = g.world.shapeBoxes(e.x, e.y, e.z, e.id) || [{ b: [0, 0, 0, 1, 1, 1] }];
    if (!e.mesh) {
      if (this.crackShown >= 320) for (const o of this.cracks.values()) if (o.mesh) { this.dropCrack(o); break; } // se apaga la más antigua
      e.mesh = new THREE.Mesh(g.crack.geometry, this.crackMats[0]);
      e.mesh.renderOrder = 2;
      const lo = [1, 1, 1], hi = [0, 0, 0];
      for (const { b } of boxes) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], b[k]); hi[k] = Math.max(hi[k], Math.min(1, b[k + 3])); }
      e.mesh.position.set(e.x + (lo[0] + hi[0]) / 2, e.y + (lo[1] + hi[1]) / 2, e.z + (lo[2] + hi[2]) / 2);
      e.mesh.scale.set(hi[0] - lo[0] + 0.008, hi[1] - lo[1] + 0.008, hi[2] - lo[2] + 0.008);
      g.scene.add(e.mesh);
      this.crackShown++;
    }
    e.mesh.material = this.crackMats[Math.min(9, Math.floor(f * 10))];
  }

  dropCrack(e) {
    if (!e.mesh) return;
    this.g.scene.remove(e.mesh);
    e.mesh = null;
    this.crackShown--;
  }

  // Cuenta a los demás jugadores las grietas nuevas (el bloque roto ya les llega como cambio normal).
  flushCracks() {
    if (!this.crackList.length) return;
    if (this.g.net.active) this.g.net.queue({ t: 'cd', l: this.crackList.slice(0, 1600) });
    this.crackList.length = 0;
  }

  remoteCracks(l) {
    if (!Array.isArray(l)) return;
    const w = this.g.world;
    for (let i = 0; i + 3 < l.length; i += 4) {
      const [x, y, z, f] = [l[i], l[i + 1], l[i + 2], l[i + 3]];
      if (![x, y, z, f].every(Number.isFinite) || !w.inBounds(x, y, z)) continue;
      const id = w.get(x, y, z), d = BLOCKS[id];
      if (id === B.AIR || d.ghost || d.siege) continue;
      const k = this.key(x, y, z);
      let e = this.cracks.get(k);
      if (!e || e.id !== id) { if (e) this.dropCrack(e); e = { id, dmg: 0, x, y, z, mesh: null }; this.cracks.set(k, e); }
      e.dmg = Math.max(e.dmg, Math.min(0.99, f) * this.blockHealth(d));
      this.showDamage(e, e.dmg / this.blockHealth(d));
    }
  }

  // Golpe contra el mundo. Devuelve true si el proyectil se acaba aquí.
  impact(s, x, y, z, am) {
    const g = this.g, w = g.world;
    // Las bombas potentes: como un explosivo (si la TNT no explota, en Opciones, se quedan en una explosión pequeña).
    if (am.big && s.bigR > 0 && CONFIG.physics.tntExplodes !== false) {
      g.blastAt(x, y, z, { explosive: { kind: 'blast', r: s.bigR, fire: am.bigFire, super: s.bigR >= 16 } });
      return true;
    }
    if (am.small) {
      // El cristal se rompe sin frenar el proyectil; lo demás lo para.
      const glass = soundMaterial(BLOCKS[w.get(x, y, z)]) === 'glass';
      const broke = this.damageBlock(x, y, z, s.dmg, s.kind);
      this.flushCracks();
      return !(broke && glass);
    }
    if (am.pierce) {
      // Atraviesa bloques en línea mientras le quede fuerza; los duros lo paran.
      const id = w.get(x, y, z), d = BLOCKS[id], rs = siegeResistance(d);
      if (d.ghost || d.siege) { // un virote se clava en la máquina
        if (CONFIG.physics.siegeBreaks) { const m = d.siege ? [x, y, z] : siegeMainOf(w.getFn, x, y, z); if (m && Math.round(machineFactor(BLOCKS[w.get(m[0], m[1], m[2])].siege, am.type)) > 0) this.hurtMachine(m, 1); }
        this.endBlast(s, x, y, z, am);
        return true;
      }
      // Si no lo rompe, se queda clavado y deja la grieta.
      const broke = this.damageBlock(x, y, z, s.bolt, am.type);
      this.flushCracks();
      if (!broke) { if (am.fire) this.endBlast(s, x, y, z, am); return true; }
      s.pierce -= 1 + Math.floor(rs);
      if (s.pierce > 0 && !am.fire) return false;
      this.endBlast(s, x, y, z, am);
      return true;
    }
    this.endBlast(s, x, y, z, am);
    return true;
  }

  // Daño a una máquina: aguanta varios impactos y al final se hace pedazos.
  hurtMachine(m, n) {
    const g = this.g, w = g.world, id = w.get(m[0], m[1], m[2]), d = BLOCKS[id];
    if (!d.siege) return;
    if (!CONFIG.physics.weaponWear) n = Infinity; // sin daño acumulado, de un golpe
    const k = this.key(m[0], m[1], m[2]), left = (this.hp.has(k) ? this.hp.get(k) : d.siege.hp) - n;
    g.breakParticles(m[0], m[1], m[2], id, 10);
    if (left > 0) {
      this.hp.set(k, left);
      g.net.queue({ t: 'sh', c: m, hp: left });
      return;
    }
    this.hp.delete(k); this.reload.delete(k);
    g.net.queue({ t: 'sh', c: m, hp: 0 });
    if (this.on && this.on.x === m[0] && this.on.y === m[1] && this.on.z === m[2]) this.leave();
    const cells = siegeCells(id, m[0], m[1], m[2]);
    g.bigMoving = true;
    for (const [a, b, c] of cells) g.setBlock(a, b, c, B.AIR);
    g.bigMoving = false;
    for (let i = 0; i < 6; i++) g.breakParticles(m[0] - d.siege.r + Math.floor(Math.random() * (d.siege.r * 2 + 1)), m[1], m[2] - d.siege.r + Math.floor(Math.random() * (d.siege.r * 2 + 1)), id, 8);
    Sound.block('break', 'wood');
    g.toast(d.siege.name + ' destruida');
  }

  // Resistencia que comunica otro jugador.
  remoteHp(ev) {
    if (!Array.isArray(ev.c) || !Number.isFinite(ev.hp)) return;
    const k = this.key(ev.c[0], ev.c[1], ev.c[2]);
    if (ev.hp > 0) this.hp.set(k, ev.hp); else { this.hp.delete(k); this.reload.delete(k); }
  }

  breakCell(x, y, z, id) {
    const g = this.g;
    if (id === B.TNT) { g.igniteTnt(x, y, z, 0.2 + Math.random() * 0.5); return; }
    if (BLOCKS[id].explosive) { g.armExplosive(x, y, z, 0.2 + Math.random() * 0.5, true); return; }   // (los explosivos de la versión 12)
    // Lo que rompe un arma cuenta como destrucción violenta (derrumbes realistas).
    g.collapse.startViolent();
    g.setBlock(x, y, z, B.AIR);
    g.collapse.endViolent();
  }

  // Cráter: cuanto más duro el bloque y más lejos del centro, menos probable es que se rompa.
  endBlast(s, x, y, z, am) {
    const g = this.g, w = g.world, r = s.power * (am.blast === undefined ? 1 : am.blast), R = Math.ceil(r);
    const cx = s.x, cy = s.y, cz = s.z, wet = DIRS6.some((d) => BLOCKS[w.get(x + d[0], y + d[1], z + d[2])].liquidKind === 'water');
    let broken = 0;
    const hit = r * 0.6 * (am.explosive || s.gun ? 1.6 : 1); // fuerza en el centro; un bloque de piedra aguanta 4
    const machines = new Map(); // máquinas alcanzadas -> la fuerza mayor que les llega
    g.carts.blastNear(cx, cy, cz, r);   // (las vagonetas cargadas con explosivo, en cadena: carts.js)
    // (Aunque las armas no rompan bloques, la explosión enciende la TNT y los explosivos que pille: damageBlock.)
    if (r > 0 && !wet) {
      for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
        const d = Math.hypot(dx, dy, dz);
        if (d > r) continue;
        const a = x + dx, b = y + dy, c = z + dz;
        if (!w.inBounds(a, b, c)) continue;
        const id = w.get(a, b, c), def = BLOCKS[id];
        if (id === B.AIR || def.liquid || id === B.BEDROCK || id === B.OBSIDIAN || id === B.TNT_LIT) continue;
        if (def.ghost || def.siege) {
          if (!CONFIG.physics.siegeBreaks) continue;
          const m = def.siege ? [a, b, c] : siegeMainOf(w.getFn, a, b, c);
          if (m) { const k = this.key(m[0], m[1], m[2]), f = (1 - d / (r + 0.5)) * (am.explosive ? 2.2 : 1.4), o = machines.get(k); if (!o || o.f < f) machines.set(k, { m, f }); }
          continue;
        }
        // Golpe en esta celda: mayor cuanto más cerca del centro. No rompe por azar: el daño se acumula.
        const dmg = hit * (1 - d / (r + 0.5)) * (0.85 + Math.random() * 0.3);
        if (dmg < 0.05) continue;
        if (this.damageBlock(a, b, c, dmg, am.type, true)) {
          if (broken < 6 || Math.random() < 0.2) g.breakParticles(a, b, c, id, 5);
          broken++;
        }
      }
      this.flushCracks();
    }
    for (const { m, f } of machines.values()) {
      const n = Math.round(f * 2 * machineFactor(BLOCKS[w.get(m[0], m[1], m[2])].siege, am.type));
      if (n > 0) this.hurtMachine(m, n);
    }
    // Lo incendiario prende alrededor (la brea, en más sitios y más lejos).
    if (am.fire && CONFIG.physics.fireSpreads) {
      const spots = am.burn || 10, spread = am.burn ? 9 : 5;
      for (let k = 0; k < spots; k++) {
        const a = x + Math.round((Math.random() - 0.5) * spread), c = z + Math.round((Math.random() - 0.5) * spread);
        for (let b = y + 2; b >= y - 2; b--) if (w.get(a, b, c) === B.AIR && BLOCKS[w.get(a, b - 1, c)].solid) { g.setBlock(a, b, c, B.FIRE); break; }
      }
    }
    this.blastFx(cx, cy, cz, am, r);
    if (g.net.active) g.net.queue({ t: 'sb', x: cx, y: cy, z: cz, a: s.ammoId, r });
  }

  // Polvo, humo y golpe: también lo ven los demás jugadores.
  blastFx(x, y, z, am, r) {
    const g = this.g, p = g.player, dist = Math.hypot(p.pos.x - x, p.pos.y - y, p.pos.z - z);
    if (am.explosive) this.g.winter.smash(x, y, z, r + 1);
    if (am.explosive) Sound.explosion(dist, r); else { Sound.block('break', 'stone'); Sound.explosion(dist, Math.min(1.5, Math.max(0.7, r))); }
    if (CONFIG.graphics.particles) {
      const smoke = Particles.wholeTile(T_SMOKE), flame = Particles.wholeTile(T_FLAME), n = am.explosive ? 34 : 14, l = g.brightnessAt(Math.floor(x), Math.max(0, Math.floor(y)), Math.floor(z)) * 0.75;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, k = Math.random() * 4;
        g.particles.spawn({ x, y, z, vx: Math.cos(a) * k, vy: Math.random() * 3, vz: Math.sin(a) * k, life: 1 + Math.random(), size: 0.7 + Math.random() * 0.6, grow: 0.6, uv: smoke, r: l, g: l, b: l, kind: 1 });
        if ((am.explosive || am.fire) && i % 2 === 0) g.particles.spawn({ x, y, z, vx: Math.cos(a) * k * 1.4, vy: Math.random() * 4, vz: Math.sin(a) * k * 1.4, life: 0.4, size: 0.7, uv: flame, r: 1, g: 1, b: 1, kind: 2 });
      }
    }
    // Empujón, como la TNT.
    const reach = Math.max(2, r * 2);
    if (dist < reach && dist > 0.01) {
      const k = (1 - dist / reach) * (am.explosive ? 16 : 9);
      p.vel.x += ((p.pos.x - x) / dist) * k; p.vel.y += k * 0.5; p.vel.z += ((p.pos.z - z) / dist) * k;
    }
  }

  // Disparo de otro jugador: solo se ve; los bloques llegan aparte.
  remote(ev) {
    const am = SIEGE_AMMO[ev.a], s = SIEGE_WEAPONS.get(ev.w) || (BLOCKS[ev.w] && BLOCKS[ev.w].siege);
    if (!am || !s || ![ev.x, ev.y, ev.z, ev.vx, ev.vy, ev.vz, ev.g].every(Number.isFinite)) return;
    this.launch({ x: ev.x, y: ev.y, z: ev.z, vx: ev.vx, vy: ev.vy, vz: ev.vz, gravity: ev.g }, ev.a, s, ev.c, false);
    const c = ev.c;
    if (Array.isArray(c) && c.length === 3 && BLOCKS[this.g.world.get(c[0], c[1], c[2])].siege) {
      const d = BLOCKS[this.g.world.get(c[0], c[1], c[2])].siege;
      this.playArm(c[0], c[1], c[2], d, d.f, d.reload);
    }
  }
}
