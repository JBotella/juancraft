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

// Aspecto elegido por el jugador. Se guarda en su navegador y se manda a los demás.
const LOOK_STORE = 'mcrf.personaje';
const LOOK_OPTIONS = {
  hair: [['corto', 'Corto'], ['largo', 'Largo'], ['coleta', 'Coleta'], ['cresta', 'Cresta'], ['rizado', 'Rizado'], ['calvo', 'Calvo']],
  beard: [['no', 'Sin barba'], ['bigote', 'Bigote'], ['corta', 'Barba corta'], ['larga', 'Barba larga']],
  hat: [['no', 'Sin sombrero'], ['gorro', 'Gorro'], ['capucha', 'Capucha'], ['sombrero', 'Sombrero de ala'], ['casco', 'Casco de hierro'], ['corona', 'Corona'], ['bruja', 'Sombrero de mago']],
  body: [['camisa', 'Camisa'], ['tunica', 'Túnica'], ['armadura', 'Armadura'], ['vestido', 'Vestido']],
  cape: [['no', 'Sin capa'], ['si', 'Con capa']],
};
const LOOK_COLORS = ['skin', 'hairColor', 'shirt', 'pants', 'shoes', 'capeColor', 'hatColor'];

// Comprueba lo que llega de otro jugador: solo valores conocidos y colores #rrggbb.
function cleanLook(l) {
  if (!l || typeof l !== 'object') return null;
  const out = {};
  for (const k of Object.keys(LOOK_OPTIONS)) if (LOOK_OPTIONS[k].some(([v]) => v === l[k])) out[k] = l[k];
  for (const k of LOOK_COLORS) if (typeof l[k] === 'string' && /^#[0-9a-f]{6}$/i.test(l[k])) out[k] = l[k];
  return out;
}

// Aspecto por defecto: colores sacados del nombre (cada jugador se ve siempre igual aunque no elija nada).
function defaultLook(name) {
  const c = playerColors(name), hex = (k) => '#' + k.getHexString();
  return { hair: 'corto', beard: 'no', hat: 'no', body: 'camisa', cape: 'no', skin: hex(c.skin), hairColor: hex(c.hair), shirt: hex(c.shirt), pants: hex(c.pants), shoes: '#3a2a1c', capeColor: '#8a2020', hatColor: '#5a3a24' };
}

function loadLook(name) {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(LOOK_STORE)); } catch (e) { saved = null; }
  return Object.assign(defaultLook(name || 'Jugador'), cleanLook(saved) || {});
}

// Muñeco de un jugador: cabeza, cuerpo, brazos y piernas, con su nombre encima.
class Avatar {
  constructor(scene, name, look) {
    this.name = name;
    this.group = new THREE.Group();
    this.pos = new THREE.Vector3(); this.target = new THREE.Vector3();
    this.yaw = 0; this.targetYaw = 0; this.pitch = 0; this.phase = 0; this.seen = false;
    this.buildBody(Object.assign(defaultLook(name), look || {}));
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
    this.label = label;
    this.group.visible = false;
    scene.add(this.group);
  }

  // Las piezas del cuerpo van en su propio grupo, para poder cambiarlas si el jugador cambia de aspecto.
  buildBody(c) {
    if (this.body) {
      this.group.remove(this.body);
      this.body.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    }
    const body = this.body = new THREE.Group();
    this.group.add(body);
    // Cada material recuerda su color para poder oscurecerse de noche o en una cueva.
    const mats = this.mats = [];
    const mat = (col) => { const m = new THREE.MeshBasicMaterial({ color: col }); mats.push([m, m.color.clone()]); return m; };
    const part = (w, h, d, col, x, y, z, pivotTop) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(col));
      if (!pivotTop) { m.position.set(x, y, z); body.add(m); return m; }
      const p = new THREE.Group(); p.position.set(x, y, z); m.position.y = -h / 2; p.add(m); body.add(p); return p;
    };
    const onLimb = (limb, w, h, d, col, y, x = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(col)); m.position.set(x, y, 0); limb.add(m); };
    const onHead = (w, h, d, col, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(col)); m.position.set(x, y, z); this.head.add(m); return m; };
    const dark = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
    this.legL = part(0.24, 0.72, 0.24, c.pants, -0.13, 0.72, 0, true);
    this.legR = part(0.24, 0.72, 0.24, c.pants, 0.13, 0.72, 0, true);
    onLimb(this.legL, 0.25, 0.2, 0.3, c.shoes, -0.65, -0.02); onLimb(this.legR, 0.25, 0.2, 0.3, c.shoes, -0.65, 0.02);
    const armored = c.body === 'armadura', iron = '#9a9ca4';
    part(0.5, 0.72, 0.26, armored ? iron : c.shirt, 0, 1.08, 0);
    const sleeve = c.body === 'tunica' || c.body === 'vestido' || armored;
    this.armL = part(0.2, 0.7, 0.22, sleeve ? (armored ? iron : c.shirt) : c.skin, -0.37, 1.42, 0, true);
    this.armR = part(0.2, 0.7, 0.22, sleeve ? (armored ? iron : c.shirt) : c.skin, 0.37, 1.42, 0, true);
    if (!armored) {
      onLimb(this.armL, 0.24, 0.16, 0.26, c.skin, -0.64); onLimb(this.armR, 0.24, 0.16, 0.26, c.skin, -0.64);
      if (!sleeve) { onLimb(this.armL, 0.24, 0.28, 0.26, c.shirt, -0.12); onLimb(this.armR, 0.24, 0.28, 0.26, c.shirt, -0.12); }
    }
    if (c.body === 'tunica') { part(0.56, 0.34, 0.32, c.shirt, 0, 0.62, 0); part(0.54, 0.06, 0.3, dark(c.shirt, 0.45), 0, 0.84, 0); }
    if (c.body === 'vestido') { part(0.6, 0.64, 0.36, c.shirt, 0, 0.42, 0); part(0.66, 0.2, 0.42, c.shirt, 0, 0.13, 0); }
    if (armored) { part(0.54, 0.1, 0.3, dark(iron, 0.55), 0, 0.76, 0); part(0.6, 0.12, 0.32, dark(iron, 0.8), 0, 1.39, 0); }
    if (c.cape === 'si') { this.cape = part(0.5, 1.12, 0.05, c.capeColor, 0, 1.42, 0.19, true); } else this.cape = null;
    this.head = new THREE.Group(); this.head.position.set(0, 1.44, 0); body.add(this.head);
    onHead(0.46, 0.46, 0.46, c.skin, 0, 0.23, 0);
    for (const x of [-0.1, 0.1]) onHead(0.07, 0.07, 0.02, 0x222222, x, 0.26, -0.235);
    onHead(0.08, 0.05, 0.04, dark(c.skin, 0.75), 0, 0.19, -0.24); // nariz
    // Pelo.
    const hc = c.hairColor;
    if (c.hair !== 'calvo' && c.hat !== 'capucha') {
      if (c.hair === 'cresta') onHead(0.12, 0.2, 0.5, hc, 0, 0.52, 0);
      else {
        onHead(0.48, 0.14, 0.48, hc, 0, 0.42, 0);
        if (c.hair === 'rizado') for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2], [0, 0]]) onHead(0.2, 0.14, 0.2, hc, x, 0.5, z);
        onHead(0.52, 0.26, 0.12, hc, 0, 0.28, 0.2); // nuca
        if (c.hair === 'largo') { onHead(0.54, 0.62, 0.1, hc, 0, 0.04, 0.26); onHead(0.08, 0.5, 0.22, hc, -0.25, 0.12, 0.09); onHead(0.08, 0.5, 0.22, hc, 0.25, 0.12, 0.09); }
        if (c.hair === 'coleta') { onHead(0.14, 0.14, 0.12, hc, 0, 0.29, 0.31); onHead(0.1, 0.44, 0.06, hc, 0, 0.04, 0.33); }
      }
    }
    if (c.beard === 'bigote') onHead(0.26, 0.04, 0.03, hc, 0, 0.12, -0.245);
    if (c.beard === 'corta') onHead(0.5, 0.16, 0.08, hc, 0, 0.06, -0.225);
    if (c.beard === 'larga') { onHead(0.5, 0.16, 0.08, hc, 0, 0.06, -0.225); onHead(0.3, 0.26, 0.05, hc, 0, -0.16, -0.24); }
    // Sombreros.
    const h = c.hatColor;
    if (c.hat === 'gorro') { onHead(0.54, 0.2, 0.54, h, 0, 0.48, 0); onHead(0.3, 0.14, 0.3, h, 0, 0.62, 0.04); }
    if (c.hat === 'capucha') { onHead(0.6, 0.24, 0.6, h, 0, 0.5, 0); onHead(0.08, 0.5, 0.46, h, -0.25, 0.17, 0.04); onHead(0.08, 0.5, 0.46, h, 0.25, 0.17, 0.04); onHead(0.48, 0.5, 0.08, h, 0, 0.19, 0.27); }
    if (c.hat === 'sombrero') { onHead(0.78, 0.05, 0.78, h, 0, 0.52, 0); onHead(0.54, 0.24, 0.54, h, 0, 0.64, 0); onHead(0.58, 0.05, 0.58, dark(h, 0.5), 0, 0.57, 0); }
    if (c.hat === 'casco') { onHead(0.56, 0.28, 0.56, iron, 0, 0.44, 0); onHead(0.06, 0.16, 0.04, dark(iron, 0.6), 0, 0.22, -0.3); onHead(0.6, 0.06, 0.6, dark(iron, 0.7), 0, 0.36, 0); }
    if (c.hat === 'corona') { onHead(0.54, 0.1, 0.54, '#d6aa3a', 0, 0.5, 0); for (const [x, z] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22], [0, -0.22], [0, 0.22], [-0.22, 0], [0.22, 0]]) onHead(0.08, 0.12, 0.08, '#d6aa3a', x, 0.6, z); }
    if (c.hat === 'bruja') { onHead(0.78, 0.05, 0.78, h, 0, 0.52, 0); onHead(0.54, 0.22, 0.54, h, 0, 0.62, 0); onHead(0.28, 0.2, 0.28, h, 0.02, 0.8, 0.02); onHead(0.14, 0.2, 0.14, h, 0.05, 0.96, 0.05); }
  }

  setLook(look) { const l = cleanLook(look); if (l) this.buildBody(Object.assign(defaultLook(this.name), l)); }

  set(ev) {
    this.target.set(ev.x, ev.y, ev.z); this.targetYaw = ev.yaw; this.pitch = ev.pitch || 0; this.sneak = !!ev.sn;
    if (!this.seen) { this.pos.copy(this.target); this.yaw = this.targetYaw; this.seen = true; this.group.visible = true; }
  }

  // snap: sin suavizado (el muñeco propio, que tiene que ir pegado a la cámara).
  update(dt, brightness, snap) {
    if (!this.seen) return;
    const k = snap ? 1 : Math.min(1, dt * 12);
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
    if (this.cape) this.cape.rotation.x = 0.08 + Math.min(0.7, speed * 0.1);
    this.head.rotation.x = -this.pitch * 0.8;
    this.group.position.set(this.pos.x, this.pos.y - (this.sneak ? 0.15 : 0), this.pos.z);
    this.group.rotation.y = this.yaw;
    if (brightness !== undefined) for (const [m, c] of this.mats) m.color.copy(c).multiplyScalar(Math.max(0.12, brightness));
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
    this.looks = new Map();   // id -> aspecto del personaje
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
          this.sendLook();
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
    this.avatars.clear(); this.names.clear(); this.looks.clear();
  }

  // ---------- Enviar ----------
  sendLook() { if (this.role) this.out.push({ t: 'look', look: loadLook(this.myName) }); }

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
    for (const a of this.avatars.values()) a.update(dt, g.brightnessAt(Math.floor(a.pos.x), Math.floor(a.pos.y + 1), Math.floor(a.pos.z)));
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
        if (!a) { a = new Avatar(g.scene, this.names.get(ev.from) || 'Jugador', this.looks.get(ev.from)); this.avatars.set(ev.from, a); }
        a.set(ev);
        break;
      }
      case 'sg': g.siege.remote(ev); break; // disparo de un arma de asedio
      case 'sh': g.siege.remoteHp(ev); break; // daño a una máquina
      case 'cd': g.siege.remoteCracks(ev.l); break; // grietas en bloques
      case 'hm': // un invitado hiere a un animal
        if (this.isHost && g.mobs.list[ev.i] && Number.isFinite(ev.d)) g.siege.hurtMob(g.mobs.list[ev.i], Math.min(20, ev.d), { x: ev.dx || 0, z: ev.dz || 0 });
        break;
      case 'sb': { const am = SIEGE_AMMO[ev.a]; if (am && [ev.x, ev.y, ev.z, ev.r].every(Number.isFinite)) g.siege.blastFx(ev.x, ev.y, ev.z, am, ev.r); break; }
      case 'look': { // otro jugador cuenta cómo es
        const l = cleanLook(ev.look);
        if (!l) break;
        this.looks.set(ev.from, l);
        const a = this.avatars.get(ev.from);
        if (a) a.setLook(l);
        break;
      }
      case 'join':
        this.names.set(ev.id, ev.name);
        this.sendLook(); // para que el recién llegado vea cómo somos
        g.toast(`${ev.name} ha entrado en la partida`);
        break;
      case 'leave': {
        const a = this.avatars.get(ev.id);
        if (a) { a.dispose(g.scene); this.avatars.delete(ev.id); }
        this.names.delete(ev.id); this.looks.delete(ev.id);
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
