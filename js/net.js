'use strict';

// =====================================================================
//  Multijugador en la red de casa.
//  - Anfitrión: el PC que abre la partida. Tiene el mundo, simula el agua, el fuego, los animales,
//    la hora y el clima, y guarda la partida.
//  - Invitados: abren en su navegador la dirección que indica el anfitrión. Reciben una foto del
//    mundo y desde ahí todos se envían los cambios de bloques y su posición.
//  El servidor (server.js) solo reparte los mensajes: ver "Multijugador" allí.
// =====================================================================

// Colores del muñeco a partir del nombre (cada jugador se ve siempre igual).
function playerColors(name) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = (h % 360) / 360;
  const shirt = new THREE.Color().setHSL(hue, 0.6, 0.45);
  const pants = new THREE.Color().setHSL((hue + 0.55) % 1, 0.45, 0.3);
  const skins = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];
  return { shirt, pants, skin: new THREE.Color(skins[(h >> 8) % skins.length]), hair: new THREE.Color().setHSL(((h >> 4) % 40) / 360, 0.5, 0.18 + ((h >> 12) % 3) * 0.12) };
}

// Muñeco de otro jugador: cabeza, cuerpo, brazos y piernas, con su nombre encima.
class Avatar {
  constructor(scene, name) {
    this.name = name;
    this.group = new THREE.Group();
    this.pos = new THREE.Vector3(); this.target = new THREE.Vector3();
    this.yaw = 0; this.targetYaw = 0; this.pitch = 0; this.phase = 0; this.seen = false;
    const c = playerColors(name);
    const mat = (col) => new THREE.MeshBasicMaterial({ color: col });
    const part = (w, h, d, col, x, y, z, pivotTop) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(col));
      if (!pivotTop) { m.position.set(x, y, z); this.group.add(m); return m; }
      const p = new THREE.Group(); p.position.set(x, y, z); m.position.y = -h / 2; p.add(m); this.group.add(p); return p;
    };
    this.legL = part(0.24, 0.72, 0.24, c.pants, -0.13, 0.72, 0, true);
    this.legR = part(0.24, 0.72, 0.24, c.pants, 0.13, 0.72, 0, true);
    part(0.5, 0.72, 0.26, c.shirt, 0, 1.08, 0);
    this.armL = part(0.2, 0.7, 0.22, c.skin, -0.36, 1.42, 0, true);
    this.armR = part(0.2, 0.7, 0.22, c.skin, 0.36, 1.42, 0, true);
    this.head = new THREE.Group(); this.head.position.set(0, 1.44, 0); this.group.add(this.head);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), mat(c.skin)); head.position.y = 0.23; this.head.add(head);
    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.48), mat(c.hair)); hair.position.y = 0.42; this.head.add(hair);
    for (const x of [-0.1, 0.1]) { const eye = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.02), mat(0x222222)); eye.position.set(x, 0.26, -0.235); this.head.add(eye); }
    // Nombre
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
    const g = cv.getContext('2d');
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, 8, 256, 48);
    g.fillStyle = '#fff'; g.font = 'bold 34px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(name.slice(0, 14), 128, 33);
    const tex = new THREE.CanvasTexture(cv);
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    label.scale.set(1.4, 0.35, 1); label.position.y = 2.15; label.renderOrder = 5;
    this.group.add(label);
    this.group.visible = false;
    scene.add(this.group);
  }

  set(ev) {
    this.target.set(ev.x, ev.y, ev.z); this.targetYaw = ev.yaw; this.pitch = ev.pitch || 0; this.sneak = !!ev.sn;
    if (!this.seen) { this.pos.copy(this.target); this.yaw = this.targetYaw; this.seen = true; this.group.visible = true; }
  }

  update(dt, brightness) {
    if (!this.seen) return;
    const k = Math.min(1, dt * 12);
    const before = this.pos.clone();
    this.pos.lerp(this.target, k);
    let dy = this.targetYaw - this.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.yaw += dy * k;
    const speed = Math.hypot(this.pos.x - before.x, this.pos.z - before.z) / Math.max(dt, 1e-3);
    this.phase += speed * dt * 2.2;
    const sw = Math.sin(this.phase) * Math.min(0.8, speed * 0.25);
    this.legL.rotation.x = sw; this.legR.rotation.x = -sw; this.armL.rotation.x = -sw; this.armR.rotation.x = sw;
    this.head.rotation.x = -this.pitch * 0.8;
    this.group.position.set(this.pos.x, this.pos.y - (this.sneak ? 0.15 : 0), this.pos.z);
    this.group.rotation.y = this.yaw;
    if (brightness !== undefined) this.group.traverse((o) => { if (o.isMesh && o.material.color && !o.isSprite) o.material.color.multiplyScalar(1); });
  }

  dispose(scene) {
    scene.remove(this.group);
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
  }
}

// Animales en los invitados: los mueve el anfitrión y aquí solo se siguen sus posiciones.
const MOB_KINDS = Object.keys(MOB_TYPES);
Mobs.prototype.applyRemote = function (list) {
  const same = list.length === this.list.length && list.every((m, i) => MOB_KINDS[m[0]] === this.list[i].type);
  if (!same) {
    this.clear();
    for (const m of list) { const mob = this.add(MOB_KINDS[m[0]], m[1], m[2], m[3], m[4]); mob.target = mob.pos.clone(); mob.targetYaw = m[4]; }
    return;
  }
  list.forEach((m, i) => {
    const mob = this.list[i];
    if (!mob.target) mob.target = mob.pos.clone();
    mob.target.set(m[1], m[2], m[3]); mob.targetYaw = m[4]; mob.hurt = m[5] ? 0.3 : mob.hurt;
  });
};
Mobs.prototype.updateRemote = function (dt, player, brightnessAt) {
  if (!this.enabled) return;
  const k = Math.min(1, dt * 8);
  for (const m of this.list) {
    if (!m.mesh || !m.target) continue;
    const near = Math.hypot(m.pos.x - player.pos.x, m.pos.z - player.pos.z) < 80;
    m.mesh.visible = near;
    if (!near) { m.pos.copy(m.target); continue; }
    const before = m.pos.clone();
    m.pos.lerp(m.target, k);
    let dy = m.targetYaw - m.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    m.yaw += dy * k;
    const moving = Math.hypot(m.pos.x - before.x, m.pos.z - before.z) / Math.max(dt, 1e-3);
    m.legPhase += moving * dt * 6;
    const swing = Math.sin(m.legPhase) * Math.min(0.7, moving * 0.5);
    m.legs.forEach((l, i) => { l.rotation.x = i % 2 === (i < 2 ? 0 : 1) ? swing : -swing; });
    m.mesh.position.copy(m.pos);
    m.mesh.rotation.y = m.yaw;
    if (m.hurt > 0) m.hurt -= dt;
    const l = brightnessAt(Math.floor(m.pos.x), Math.floor(m.pos.y + 0.5), Math.floor(m.pos.z));
    for (const mat of m.mats) mat.color.setRGB(l, m.hurt > 0 ? l * 0.4 : l, m.hurt > 0 ? l * 0.4 : l);
  }
};

class Net {
  constructor(game) {
    this.game = game;
    this.role = null;        // 'host' | 'client' | null
    this.id = 0;
    this.out = [];
    this.applying = false;
    this.avatars = new Map(); // id -> Avatar
    this.names = new Map();   // id -> nombre
    this.sendTimer = 0; this.timeTimer = 0; this.mobTimer = 0;
    this.lastPos = '';
    this.info = null;
  }

  get active() { return !!this.role; }
  get isClient() { return this.role === 'client'; }
  get isHost() { return this.role === 'host'; }

  // ---------- Abrir / unirse / salir ----------
  async host(name, perms) {
    const bytes = await this.game.encodeWorld();
    const r = await fetch('api/mp/host?name=' + encodeURIComponent(name) + '&perms=' + encodeURIComponent(JSON.stringify(perms || {})), { method: 'POST', body: bytes });
    if (!r.ok) throw new Error((await r.text()) || 'No se pudo abrir la partida');
    this.info = await r.json();
    this.role = 'host';
    this.myName = name;
    await this.connect(name, true);
    return this.info;
  }

  async join(name) {
    this.role = 'client';
    this.myName = name;
    await this.connect(name, false);
  }

  connect(name, isHost) {
    return new Promise((resolve, reject) => {
      const es = new EventSource(`api/mp/events?name=${encodeURIComponent(name)}&host=${isHost ? 1 : 0}`);
      this.es = es;
      let ok = false;
      es.onmessage = (e) => {
        const ev = JSON.parse(e.data);
        if (ev.t === 'hello') {
          this.id = ev.id; ok = true;
          for (const p of ev.players) this.names.set(p.id, p.name);
          resolve();
          return;
        }
        this.receive(ev);
      };
      es.onerror = () => {
        if (!ok) { es.close(); this.role = null; reject(new Error('No se pudo conectar con la partida')); return; }
        if (es.readyState === EventSource.CLOSED) this.lost();
      };
    });
  }

  lost() {
    if (!this.role) return;
    const wasClient = this.isClient;
    this.cleanup();
    if (wasClient) this.game.toast('Se ha perdido la conexión con el anfitrión');
  }

  async stop() {
    if (this.isHost) { try { await fetch('api/mp/host', { method: 'DELETE' }); } catch (e) { /* ya cerrado */ } }
    this.cleanup();
  }

  cleanup() {
    if (this.es) this.es.close();
    this.es = null;
    this.role = null; this.id = 0; this.out = [];
    for (const a of this.avatars.values()) a.dispose(this.game.scene);
    this.avatars.clear(); this.names.clear();
  }

  // ---------- Enviar ----------
  queue(ev) { if (this.role && !this.applying) this.out.push(ev); }

  update(dt) {
    if (!this.role) return;
    const g = this.game, p = g.player;
    // Posición propia (10 veces por segundo como mucho, solo si ha cambiado).
    this.sendTimer -= dt;
    if (this.sendTimer <= 0) {
      this.sendTimer = 0.1;
      const pos = { t: 'p', x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), yaw: +p.yaw.toFixed(2), pitch: +p.pitch.toFixed(2), sn: p.sneaking ? 1 : 0 };
      const key = JSON.stringify(pos);
      if (key !== this.lastPos) { this.lastPos = key; this.out.push(pos); }
      if (this.isHost) {
        this.timeTimer -= 0.1;
        if (this.timeTimer <= 0) { this.timeTimer = 3; this.out.push({ t: 'time', tt: g.time.t, mode: g.time.mode, rain: g.weather.raining ? 1 : 0, storm: g.weather.storm ? 1 : 0, liq: g.liquidMode }); }
        this.mobTimer -= 0.1;
        if (this.mobTimer <= 0 && g.mobs.enabled) {
          this.mobTimer = 0.25;
          this.out.push({ t: 'mobs', l: g.mobs.list.map((m) => [MOB_KINDS.indexOf(m.type), +m.pos.x.toFixed(2), +m.pos.y.toFixed(2), +m.pos.z.toFixed(2), +m.yaw.toFixed(2), m.hurt > 0 ? 1 : 0]) });
        }
      }
      this.flush();
    }
    for (const a of this.avatars.values()) a.update(dt);
  }

  flush() {
    if (!this.out.length || !this.id) return;
    const list = this.out; this.out = [];
    fetch('api/mp/send?id=' + this.id, { method: 'POST', body: JSON.stringify(list) }).then((r) => { if (r.status === 410) this.lost(); }).catch(() => this.lost());
  }

  // ---------- Recibir ----------
  receive(ev) {
    if (ev.t === 'batch') { for (const e of ev.list) this.receiveOne(e); return; }
    this.receiveOne(ev);
  }

  receiveOne(ev) {
    const g = this.game, w = g.world;
    switch (ev.t) {
      case 'b': this.applyBlock(ev.x, ev.y, ev.z, ev.id); break;
      case 'w': // agua dentro de una losa, escalera...
        if (!w.inBounds(ev.x, ev.y, ev.z)) break;
        this.applying = true;
        try { g.setWet(ev.x, ev.y, ev.z, ev.l >= 0 && ev.l <= 7 ? ev.l : null); } finally { this.applying = false; }
        break;
      case 'bb': {
        // Cambio grande de las herramientas de construcción: [índice, bloque, índice, bloque...].
        this.applying = true;
        try {
          g.bulk((put) => { const L = ev.l, sx = w.sx, sz = w.sz; for (let i = 0; i < L.length; i += 2) { const k = L[i], x = k % sx, z = Math.floor(k / sx) % sz, y = Math.floor(k / (sx * sz)); put(x, y, z, L[i + 1]); } }, true);
        } finally { this.applying = false; }
        break;
      }
      case 's': {
        const key = g.cellKey(ev.x, ev.y, ev.z);
        if (ev.text) w.signs.set(key, ev.text); else w.signs.delete(key);
        g.refreshSignRow(ev.x, ev.y, ev.z);
        break;
      }
      case 'p': {
        let a = this.avatars.get(ev.from);
        if (!a) { a = new Avatar(g.scene, this.names.get(ev.from) || 'Jugador'); this.avatars.set(ev.from, a); }
        a.set(ev);
        break;
      }
      case 'join':
        this.names.set(ev.id, ev.name);
        g.toast(`${ev.name} ha entrado en la partida`);
        break;
      case 'leave': {
        const a = this.avatars.get(ev.id);
        if (a) { a.dispose(g.scene); this.avatars.delete(ev.id); }
        this.names.delete(ev.id);
        g.toast(`${ev.name} ha salido de la partida`);
        break;
      }
      case 'time':
        if (!this.isClient) break;
        g.time.t = ev.tt; g.time.mode = ev.mode; g.liquidMode = ev.liq || g.liquidMode;
        g.weather.mode = 'variable'; g.weather.raining = !!ev.rain; g.weather.storm = !!ev.storm; g.weather.timer = 1e9;
        break;
      case 'mobs': if (this.isClient) g.mobs.applyRemote(ev.l); break;
      case 'hit':
        if (this.isHost && g.mobs.list[ev.i]) g.mobs.hit(g.mobs.list[ev.i], { x: ev.dx, z: ev.dz });
        break;
      case 'kicked':
        this.cleanup();
        g.toast('El anfitrión te ha sacado de la partida');
        break;
      case 'end':
        if (this.isClient) { this.cleanup(); g.toast('El anfitrión ha cerrado la partida. Puedes seguir aquí, pero ya no se comparte.'); }
        break;
    }
  }

  applyBlock(x, y, z, id) {
    const g = this.game;
    if (!g.world.inBounds(x, y, z) || !BLOCKS[id]) return;
    this.applying = true;
    try { g.setBlock(x, y, z, id); } finally { this.applying = false; }
    // El anfitrión hace las consecuencias (energía) y las reparte.
    const d = BLOCKS[id];
    if (this.isHost && (d.power || d.wire || d.lamp || d.door || d.trapdoor || d.gate || d.portcullis)) g.updatePower(x, y, z);
  }

  // Posiciones de los demás (para las placas de presión del anfitrión).
  bodies() { return [...this.avatars.values()].filter((a) => a.seen).map((a) => a.target); }

  playerNames() { return [this.myName + ' (tú)', ...[...this.names].filter(([id]) => id !== this.id).map(([, n]) => n)]; }
}
