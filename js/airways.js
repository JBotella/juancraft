'use strict';

// =====================================================================
//  Tirolinas, ala delta y globo aerostático (los bloques, al final de blocks-v12.js).
//  Cada uno se conduce en el ordenador de quien va en él, en vez de mover al jugador (Game.mounted): on, drive(dt, ctl) y leave().
//  - Tirolina: world.zips, [x, y, z, x2, y2, z2] de cada cable, de poste a poste. Se guardan; las decide el anfitrión ('zq' y 'zs').
//  - Ala delta: se lleva en la mano; los demás la ven por la posición del jugador (gl).
//  - Globo: puesto es un bloque (la cesta; la vela la dibuja Balloons); al subir, sale volando, y al aterrizar vuelve a ser bloque.
//    Los demás lo ven por la posición de su piloto (ba: el color) y pueden subirse de pasajeros.
// =====================================================================

const ZIP = { hook: 2.32, max: 80, min: 3, sag: 0.035, slow: 3.5, fast: 20, hang: 2.16 };

class Zips {
  constructor(game) { this.g = game; this.on = null; this.from = null; this.meshes = []; this.t = 0; this.held = false; this.shown = null; }
  reset() { this.on = null; this.from = null; this.shown = null; this.clear(); }
  clear() { for (const m of this.meshes) { this.g.scene.remove(m); m.geometry.dispose(); m.material.dispose(); } this.meshes = []; }
  static clean(l) { return Array.isArray(l) ? l.filter((q) => Array.isArray(q) && q.length === 6 && q.every(Number.isInteger)) : []; }
  // El punto k (de 0 a 1) del cable q, con su comba.
  static at(q, k) { const L = Math.hypot(q[3] - q[0], q[4] - q[1], q[5] - q[2]), sag = Math.min(2.5, L * ZIP.sag) * 4 * k * (1 - k); return new THREE.Vector3(q[0] + 0.5 + (q[3] - q[0]) * k, q[1] + ZIP.hook + (q[4] - q[1]) * k - sag, q[2] + 0.5 + (q[5] - q[2]) * k); }

  click() {
    const g = this.g, h = g.target;
    if (!h || h.id !== SURV12.zip || g.targetMob || g.targetCart || g.targetLift || (g.survival.on && g.survival.dead)) { if (this.from && h && !this.held && g.mouse[2] && !g.player.sneaking) this.from = null; return false; }
    if (this.held) return true;
    this.held = true; g.swingT = 1;
    const c = [h.x, h.y, h.z], is = (q, i) => q[i] === c[0] && q[i + 1] === c[1] && q[i + 2] === c[2];
    if (this.from) {
      const a = this.from; this.from = null;
      if (a.join() === c.join()) { g.toast('Cable cancelado'); return true; }
      if (g.guestBlocked('build')) return true;
      if (g.net.isClient) g.net.queue({ t: 'zq', l: [...a, ...c] }); else { const r = this.link([...a, ...c]); if (r) g.toast(r); }
      return true;
    }
    const lines = (g.world.zips || []).filter((q) => is(q, 0) || is(q, 3)).map((q) => (is(q, 0) ? q : [q[3], q[4], q[5], q[0], q[1], q[2]]));
    if (g.player.sneaking || !lines.length) { this.from = c; g.toast('Ahora, clic derecho en el otro poste (hasta ' + ZIP.max + ' bloques)'); return true; }
    const D = g.lastDir || { x: 0, z: -1 }, down = lines.filter((q) => q[4] <= q[1]).sort((a, b) => ((b[3] - b[0]) * D.x + (b[5] - b[2]) * D.z) / Math.hypot(b[3] - b[0], b[5] - b[2]) - ((a[3] - a[0]) * D.x + (a[5] - a[2]) * D.z) / Math.hypot(a[3] - a[0], a[5] - a[2]));
    if (!down.length) { g.toast('Desde aquí es cuesta arriba: sal del otro poste'); return true; }
    this.ride(down[0]);
    return true;
  }
  // Une dos postes (el anfitrión). Devuelve por qué no, o ''.
  link(q) {
    const g = this.g, w = g.world, l = w.zips || (w.zips = []), L = Math.hypot(q[3] - q[0], q[4] - q[1], q[5] - q[2]);
    if (w.get(q[0], q[1], q[2]) !== SURV12.zip || w.get(q[3], q[4], q[5]) !== SURV12.zip) return 'Falta un poste';
    if (L > ZIP.max) return 'Está a ' + Math.round(L) + ' bloques: el cable llega a ' + ZIP.max;
    if (Math.hypot(q[3] - q[0], q[5] - q[2]) < ZIP.min) return 'Los postes están demasiado juntos';
    if (l.some((o) => o.join() === q.join() || [...o.slice(3), ...o.slice(0, 3)].join() === q.join())) return 'Ya están unidos';
    l.push(q); this.sync(); Sound.block('place', 'metal'); g.toast('Tirolina lista: clic derecho en el poste más alto');
    return '';
  }
  sync() { const g = this.g; this.shown = null; if (g.net.isHost) g.net.queue({ t: 'zs', l: g.world.zips }); }

  ride(q) {
    const g = this.g, p = g.player;
    if (g.mounted || g.boats.busy || g.carts.riding || g.sleigh.on || g.siege.on) { g.toast('Bájate antes de donde vas'); return false; }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: 0x3a3a40 }));
    g.scene.add(bar); g.seat = null; p.flying = false; g.breaking = null; g.showCrack(null);
    this.on = { q, L: Math.hypot(q[3] - q[0], q[4] - q[1], q[5] - q[2]), s: 0.7, v: ZIP.slow, t: 0, snd: 0, bar };
    p.yaw = Math.atan2(-(q[3] - q[0]), -(q[5] - q[2]));
    this.place();
    if (!this.told) { this.told = true; g.toast('Mayús o Espacio para soltarte'); }
    return true;
  }
  place() {
    const a = this.on, p = this.g.player, c = Zips.at(a.q, Math.min(1, a.s / a.L));
    p.pos.set(c.x, c.y - ZIP.hang, c.z); p.vel.set(0, 0, 0); p.onGround = false; p.flying = p.sneaking = p.sprinting = false;
    a.bar.position.set(c.x, c.y - 0.14, c.z); a.bar.rotation.y = Math.atan2(-(a.q[3] - a.q[0]), -(a.q[5] - a.q[2]));
  }
  drive(dt, ctl) {
    const a = this.on, g = this.g, p = g.player;
    a.t += dt;
    if ((ctl.sneak || ctl.jump) && a.t > 0.4) { this.leave(); return; }
    const k = a.s / a.L, y0 = Zips.at(a.q, Math.max(0, k - 0.01)).y, y1 = Zips.at(a.q, Math.min(1, k + 0.01)).y, slope = (y0 - y1) / (0.02 * a.L);
    a.v = Math.max(ZIP.slow, Math.min(ZIP.fast, a.v + (slope * 16 - a.v * 0.12) * dt));
    a.s += a.v * dt;
    if (a.s >= a.L - 0.9) { a.s = a.L - 0.9; this.place(); this.leave(); return; }
    this.place();
    if (a.s > 2.2 && a.s < a.L - 2.2 && p.collides(g.world, p.pos.x - 0.25, p.pos.y + 0.1, p.pos.z - 0.25, p.pos.x + 0.25, p.pos.y + 1.7, p.pos.z + 0.25)) { a.s -= a.v * dt + 0.4; this.place(); this.leave(); g.toast('Hay algo en medio del cable'); return; }
    if ((a.snd -= dt * a.v) <= 0) { a.snd = 4; Sound.block('step', 'metal'); }
  }
  leave() {
    const a = this.on, g = this.g, p = g.player;
    if (!a) return;
    this.on = null; g.scene.remove(a.bar); a.bar.geometry.dispose(); a.bar.material.dispose();
    // Si ha quedado dentro de algo (el suelo del poste, por ejemplo), encima.
    for (let i = 0; i < 12 && p.collides(g.world, p.pos.x - PLAYER_HALF, p.pos.y, p.pos.z - PLAYER_HALF, p.pos.x + PLAYER_HALF, p.pos.y + PLAYER_HEIGHT, p.pos.z + PLAYER_HALF); i++) p.pos.y += 0.25;
    const k = Math.min(6, a.v) / a.L; p.vel.set((a.q[3] - a.q[0]) * k, 0, (a.q[5] - a.q[2]) * k);
  }

  update(dt) {
    const g = this.g, w = g.world;
    if (!g.mouse[2]) this.held = false;
    if (!w || (this.t -= dt) > 0) return;
    this.t = 0.4;
    const l = w.zips || (w.zips = []);
    if (!g.net.isClient && l.length) { const ok = l.filter((q) => w.get(q[0], q[1], q[2]) === SURV12.zip && w.get(q[3], q[4], q[5]) === SURV12.zip); if (ok.length !== l.length) { w.zips = ok; this.sync(); } }   // (han quitado un poste)
    if (this.on && !w.zips.some((q) => q.join() === this.on.q.join() || [...q.slice(3), ...q.slice(0, 3)].join() === this.on.q.join())) this.leave();
    if (this.shown === w.zips && this.count === w.zips.length) return;
    this.shown = w.zips; this.count = w.zips.length; this.clear();
    for (const q of w.zips) {
      const pts = []; for (let i = 0; i <= 16; i++) pts.push(Zips.at(q, i / 16));
      const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.035, 4), new THREE.MeshBasicMaterial({ color: 0x34343a }));
      g.scene.add(m); this.meshes.push(m);
    }
  }
  // zq: un invitado une dos postes; zs: los cables que hay.
  remote(ev) {
    const g = this.g;
    if (!g.world) return;
    if (ev.t === 'zq' && g.net.isHost) { const q = Zips.clean([ev.l])[0]; if (q && g.world.inBounds(q[0], q[1], q[2]) && g.world.inBounds(q[3], q[4], q[5])) { const r = this.link(q); if (r) g.net.queue({ t: 'zs', l: g.world.zips, to: ev.from, say: r }); } } else if (ev.t === 'zs' && g.net.isClient) { g.world.zips = Zips.clean(ev.l); this.shown = null; if (ev.say && ev.to === g.net.id) g.toast(String(ev.say).slice(0, 90)); }
  }
}

// ---------- Ala delta ----------
const GLIDE = { start: 7, cruise: 10, max: 30, sink: 1.5, stall: 5 };

class Glider {
  constructor(game) { this.g = game; this.on = null; this.held = false; this.others = new Map(); }
  reset() { if (this.on) this.g.scene.remove(this.on.mesh); this.on = null; for (const m of this.others.values()) this.g.scene.remove(m); this.others.clear(); }
  static build() {
    if (!Glider.geo) {
      // La vela: dos triángulos con algo de caída a los lados, por las dos caras, a rayas; y los tubos.
      const pos = [], col = [], tri = (a, b, c, k) => { for (const q of [a, b, c, a, c, b]) { pos.push(...q); col.push(...k); } }, nose = [0, 0.42, -1.25], keel = [0, 0.36, 0.75];
      for (const s of [-1, 1]) { const at = (u) => [s * 2.5 * u, 0.42 - 0.3 * u, -1.25 + 1.75 * u], bt = (u) => [s * 2.5 * u, 0.36 - 0.24 * u, 0.75 - 0.05 * u - 0.2 * u * u]; const C = [[0.9, 0.25, 0.2], [0.98, 0.94, 0.86], [0.95, 0.65, 0.18], [0.9, 0.25, 0.2]]; for (let i = 0; i < 4; i++) { const a = at(i / 4), b = at((i + 1) / 4), c = bt((i + 1) / 4), d = bt(i / 4); tri(a, b, c, C[i]); tri(a, c, d, C[i]); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeBoundingSphere();
      const T = [60, 62, 70]; Glider.geo = [g, MobModels.geometry([[-0.03, 0.34, -1.2, 0.03, 0.4, 0.8, T], [-0.55, -0.42, -0.36, 0.55, -0.37, -0.31, T], [-0.55, -0.4, -0.36, -0.5, 0.3, -0.31, T], [0.5, -0.4, -0.36, 0.55, 0.3, -0.31, T], [-1.9, 0.12, -0.05, 1.9, 0.17, 0, T]])];
    }
    const G = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ vertexColors: true }); G.rotation.order = 'YXZ'; G.add(new THREE.Mesh(Glider.geo[0], mat), new THREE.Mesh(Glider.geo[1], mat));
    return G;
  }

  click() {
    const g = this.g, p = g.player, h = g.target;
    if (g.hotbar[g.slot] !== SURV12.glider || (g.survival.on && g.survival.dead)) return false;
    if (this.held) return true;
    if (!this.on && h && !p.sneaking && (BLOCKS[h.id].interact || g.bag.usable(h.id))) return false;
    this.held = true;
    if (this.on) { this.leave(); return true; }
    if (g.mounted) return true;
    if (p.onGround || p.inWater || p.onLadder) { g.toast('Salta desde un sitio alto y haz clic derecho en el aire'); return true; }
    const sp = Math.max(GLIDE.start, Math.hypot(p.vel.x, p.vel.z));
    p.flying = false; g.breaking = null; g.showCrack(null);
    const mesh = Glider.build(); g.scene.add(mesh);
    this.on = { v: Math.min(sp + Math.max(0, -p.vel.y) * 0.3, GLIDE.max), vy: Math.max(-6, Math.min(0, p.vel.y)), yaw: p.yaw, roll: 0, mesh, slot: g.slot, t: 0 };
    Sound.swish && Sound.block('place', 'cloth');
    if (!this.told) { this.told = true; g.toast('Mira abajo para coger velocidad y arriba para subir un poco. Mayús: plegarla'); }
    return true;
  }
  drive(dt, ctl) {
    const a = this.on, g = this.g, p = g.player, w = g.world, wrap = (q) => Math.atan2(Math.sin(q), Math.cos(q));
    a.t += dt;
    if ((ctl.sneak && a.t > 0.3) || g.hotbar[g.slot] !== SURV12.glider) { this.leave(); return; }
    p.yaw += ((ctl.left ? 1 : 0) - (ctl.right ? 1 : 0)) * 1.3 * dt;
    const d = wrap(p.yaw - a.yaw), k = 1.7 * dt, turn = Math.max(-k, Math.min(k, d)); a.yaw += turn;
    // Energía: hacia abajo gana velocidad; hacia arriba la gasta. Sin velocidad, cae.
    const pitch = Math.max(-1, Math.min(0.7, p.pitch + 0.08));
    a.v += (-Math.sin(pitch) * 13 - (a.v - GLIDE.cruise) * 0.16 * (a.v > GLIDE.cruise ? 1 : 0.35)) * dt;
    a.v = Math.max(2, Math.min(GLIDE.max, a.v));
    const lift = Math.min(1, a.v / GLIDE.cruise), vy = Math.sin(pitch) * a.v * 0.85 * (pitch > 0 ? lift : 1) - GLIDE.sink - (a.v < GLIDE.stall ? (GLIDE.stall - a.v) * 2.2 : 0);
    a.vy += (vy - a.vy) * (1 - Math.exp(-dt * 3.5));
    a.roll += ((dt > 0 ? turn / dt : 0) * 0.45 - a.roll) * Math.min(1, dt * 5);
    const flat = Math.cos(pitch) * a.v;
    p.vel.set(-Math.sin(a.yaw) * flat, a.vy, -Math.cos(a.yaw) * flat); p.sneaking = p.sprinting = false;
    p.move(w, p.vel.x * dt, p.vel.y * dt, p.vel.z * dt); p.checkLiquids(w);
    if (p.pos.y > w.sy + 60) p.pos.y = w.sy + 60;
    if (g.survival.on) g.survival.top = p.pos.y;
    if (p.hitWall) { a.v = Math.min(a.v, 2.5); if ((a.hit = (a.hit || 0) + dt) > 0.6) { this.leave(); return; } } else a.hit = 0;
    this.show(a.mesh, p.pos, a.yaw, Math.atan2(a.vy, Math.max(4, flat)) * 0.6, a.roll);
    if (p.onGround || p.inWater) { this.leave(); if (p.onGround) Sound.block('step', 'grass'); if (g.survival.on) g.survival.safe = true; }
  }
  show(m, pos, yaw, pitch, roll) { m.position.set(pos.x, pos.y + 2.25, pos.z); m.rotation.set(pitch, yaw, roll); m.children[0].material.color.setScalar(Math.max(0.25, this.g.brightnessAt(Math.floor(pos.x), Math.floor(pos.y + 2), Math.floor(pos.z)))); }
  leave() { const a = this.on; if (!a) return; this.on = null; this.g.scene.remove(a.mesh); const p = this.g.player; if (this.g.survival.on) this.g.survival.top = p.pos.y; }
  update() {
    const g = this.g;
    if (!g.mouse[2]) this.held = false;
    if (!this.others.size && !g.net.active) return;
    for (const [id, m] of this.others) { const a = g.net.avatars.get(id); if (!a || !a.gl) { g.scene.remove(m); this.others.delete(id); } }
    for (const [id, a] of g.net.avatars) if (a.gl && a.seen) { let m = this.others.get(id); if (!m) { m = Glider.build(); this.others.set(id, m); g.scene.add(m); } this.show(m, a.pos, a.bodyYaw || a.yaw, 0, 0); }
  }
}

// ---------- Globo aerostático ----------
const BALLOON = { up: 3.4, down: 2.8, sink: 0.2, push: 2.6, wind: [1.2, 3.2], half: 0.62, tall: 2.2, bag: [2.7, 8.2, 2.3], top: 60 };
const BALLOON_COLORS = [[[0.85, 0.2, 0.18], [0.98, 0.93, 0.82]], [[0.16, 0.36, 0.78], [0.96, 0.96, 0.98]], [[0.98, 0.76, 0.16], [0.9, 0.42, 0.12]], [[0.86, 0.18, 0.2], [0.96, 0.56, 0.14], [0.98, 0.86, 0.2], [0.26, 0.68, 0.32], [0.18, 0.46, 0.84], [0.5, 0.26, 0.68]]];

class Balloons {
  constructor(game) { this.g = game; this.on = null; this.pass = null; this.sails = new Map(); this.others = new Map(); this.t = 0; this.held = false; }
  get busy() { return !!(this.on || this.pass); }
  static color(id) { return SURV12.balloons.indexOf(id); }

  // La vela, de gajos de colores, con sus cuerdas.
  static sail(c) {
    const G = Balloons.geo || (Balloons.geo = {});
    if (!G[c]) {
      const C = BALLOON_COLORS[c] || BALLOON_COLORS[0], n = 24, prof = [[2.75, 0.55], [3.3, 1], [4.1, 1.75], [5, 2.35], [5.9, 2.62], [6.8, 2.5], [7.6, 1.95], [8.15, 1.15], [8.4, 0]], pos = [], col = [];
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2, k = C[(i >> 1) % C.length], sh = 0.8 + 0.2 * Math.cos(a - 0.8); for (let j = 0; j + 1 < prof.length; j++) { const [y0, r0] = prof[j], [y1, r1] = prof[j + 1], P = [[Math.cos(a) * r0, y0, Math.sin(a) * r0], [Math.cos(b) * r0, y0, Math.sin(b) * r0], [Math.cos(b) * r1, y1, Math.sin(b) * r1], [Math.cos(a) * r1, y1, Math.sin(a) * r1]], q = j === 4 ? [0.98, 0.95, 0.88] : k, v = sh * (0.72 + 0.28 * j / 7); for (const t of [0, 2, 1, 0, 3, 2]) { pos.push(...P[t]); col.push(q[0] * v, q[1] * v, q[2] * v); } if (j < 1) for (const t of [0, 1, 2, 0, 2, 3]) { pos.push(...P[t]); col.push(q[0] * 0.5, q[1] * 0.5, q[2] * 0.5); } } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeBoundingSphere(); G[c] = g;
    }
    const m = new THREE.Group(); m.add(new THREE.Mesh(G[c], new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    if (!G.rope) { const p = []; for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.push(x * 0.45, 0.95, z * 0.45, x * 0.42, 2.8, z * 0.42); G.rope = new THREE.BufferGeometry(); G.rope.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); }
    m.add(new THREE.LineSegments(G.rope, new THREE.LineBasicMaterial({ color: 0x4a3a28 })));
    return m;
  }
  // Entero, con la cesta: para el que vuela.
  build(c) {
    const m = Balloons.sail(c), d = BLOCKS[SURV12.balloons[c]];
    if (!this.basket) this.basket = this.g.movers.build([{ boxes: d.boxes.map((b) => [[b.b[0] - 0.5, b.b[1], b.b[2] - 0.5, b.b[3] - 0.5, b.b[4], b.b[5] - 0.5], b.t !== undefined ? b.t : d.tex[0]]) }]);
    m.add(new THREE.Mesh(this.basket, this.g.movers.mat.clone())); this.g.scene.add(m);
    return m;
  }
  free(m) { this.g.scene.remove(m); m.traverse((o) => { if (o.material) o.material.dispose(); }); }
  light(m, x, y, z) { const l = Math.max(0.22, this.g.brightnessAt(Math.floor(x), Math.floor(Math.min(this.g.world.sy - 1, y + 3)), Math.floor(z))); m.children[0].material.color.setScalar(l); if (m.children[2]) m.children[2].material.color.setScalar(l); }

  // Mundo nuevo: los que hay puestos.
  reset() {
    if (this.on) this.free(this.on.mesh);
    this.on = this.pass = null;
    for (const l of [this.sails, this.others]) { for (const m of l.values()) this.free(m); l.clear(); }
    const D = this.g.world.data;
    for (const id of SURV12.balloons) for (let i = D.indexOf(id); i >= 0; i = D.indexOf(id, i + 1)) this.touch(i, 0, id);
  }
  touch(i, old, id) {
    const c = Balloons.color(id), m = this.sails.get(i);
    if (m) { this.free(m); this.sails.delete(i); }
    if (c < 0) return;
    const w = this.g.world, s = Balloons.sail(c), x = i % w.sx, z = Math.floor(i / w.sx) % w.sz, y = Math.floor(i / (w.sx * w.sz));
    s.position.set(x + 0.5, y, z + 0.5); this.g.scene.add(s); this.sails.set(i, s);
  }

  click() {
    const g = this.g, h = g.target;
    if (this.held) return true;
    if (g.targetMob || g.targetCart || g.targetLift || g.player.sneaking || (g.survival.on && g.survival.dead)) return false;
    if (h && Balloons.color(h.id) >= 0) { this.held = true; if (!g.guestBlocked('build')) this.mount(h.x, h.y, h.z); return true; }
    // De pasajero, en el de otro jugador que esté al lado.
    if (this.busy || g.mounted) return false;
    for (const [id, a] of g.net.avatars) if (a.ba !== undefined && a.seen && a.pos.distanceTo(g.player.pos) < 3.2) { this.held = true; this.pass = { id, t: 0, down: 0 }; g.player.flying = false; g.toast('A bordo. Mantén Mayús para bajarte'); return true; }
    return false;
  }
  mount(x, y, z) {
    const g = this.g, w = g.world, c = Balloons.color(w.get(x, y, z));
    if (c < 0) return false;
    if (g.mounted || g.boats.busy || g.carts.riding || g.sleigh.on || g.siege.on) { g.toast('Bájate antes de donde vas'); return false; }
    if (this.hits(x + 0.5, y + 0.02, z + 0.5, [x, y, z])) { g.toast('El globo necesita sitio para la vela: un hueco de 5 × 5 y 9 de alto'); return false; }
    g.setBlock(x, y, z, B.AIR);
    g.seat = null; g.player.flying = false; g.breaking = null; g.showCrack(null);
    this.on = { c, x: x + 0.5, y: y + 0.02, z: z + 0.5, vx: 0, vy: 0, vz: 0, t: 0, down: 0, burn: 0, mesh: this.build(c) };
    this.place();
    g.toast('Espacio: quemador, subir. Mayús: bajar; en el suelo, mantenla para salir. W, A, S y D empujan un poco; el viento cambia con la altura');
    return true;
  }
  // ¿Choca la cesta o la vela? skip: la celda de la que sale.
  hits(x, y, z, skip) {
    const p = this.g.player, w = this.g.world, h = BALLOON.half, [b0, b1, r] = BALLOON.bag;
    if (!skip && p.collides(w, x - h, y, z - h, x + h, y + BALLOON.tall, z + h)) return true;
    if (skip && p.collides(w, x - h, y + 1.05, z - h, x + h, y + BALLOON.tall, z + h)) return true;
    return p.collides(w, x - r, y + b0 + 0.8, z - r, x + r, y + b1, z + r);
  }
  // El viento a una altura: [x, z]. Gira con la altura y, despacio, con el rato.
  wind(y) { const g = this.g, a = y * 0.07 + (g.world.seed % 100) + (g.time.day || 0) * 1.7 + g.time.t * 3, k = Math.min(1, Math.max(0, (y - g.world.waterLevel) / 60)), v = (BALLOON.wind[0] + (BALLOON.wind[1] - BALLOON.wind[0]) * k) * (g.weather.raining ? 1.5 : 1); return [Math.cos(a) * v, Math.sin(a) * v]; }

  drive(dt, ctl) {
    if (this.pass) { this.ridePass(dt, ctl); return; }
    const a = this.on, g = this.g, p = g.player;
    a.t += dt;
    if (Math.hypot(p.pos.x - a.x, p.pos.y - a.y - 0.1, p.pos.z - a.z) > 3) { a.x = p.pos.x; a.y = p.pos.y; a.z = p.pos.z; }
    const want = ctl.jump ? BALLOON.up : ctl.sneak ? -BALLOON.down : -BALLOON.sink;
    a.vy += (want - a.vy) * (1 - Math.exp(-dt * 0.9));
    if (a.y > g.world.sy + BALLOON.top && a.vy > 0) a.vy = 0;
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw), f = (ctl.forward ? 1 : 0) - (ctl.back ? 1 : 0), r = (ctl.right ? 1 : 0) - (ctl.left ? 1 : 0), n = Math.hypot(f, r) || 1, W = a.land ? [0, 0] : this.wind(a.y);
    const tx = W[0] + (-s * f + c * r) / n * BALLOON.push * (a.land ? 0 : 1), tz = W[1] + (-c * f - s * r) / n * BALLOON.push * (a.land ? 0 : 1), k = 1 - Math.exp(-dt * (a.land ? 5 : 0.8));
    a.vx += (tx - a.vx) * k; a.vz += (tz - a.vz) * k;
    const N = Math.max(1, Math.ceil(Math.max(Math.abs(a.vx), Math.abs(a.vy), Math.abs(a.vz)) * dt / 0.2)), t = dt / N;
    a.land = false;
    for (let i = 0; i < N; i++) {
      const y = a.y + a.vy * t, wet = a.vy < 0 && !!BLOCKS[g.world.get(Math.floor(a.x), Math.floor(y + 0.1), Math.floor(a.z))].liquid;
      if (!this.hits(a.x, y, a.z) && !wet) a.y = y; else { if (a.vy <= 0) a.land = true; a.vy = 0; }
      if (!this.hits(a.x + a.vx * t, a.y, a.z)) a.x += a.vx * t; else a.vx = 0;
      if (!this.hits(a.x, a.y, a.z + a.vz * t)) a.z += a.vz * t; else a.vz = 0;
    }
    const lim = (v, m) => Math.max(2, Math.min(m - 2, v)); a.x = lim(a.x, g.world.sx); a.z = lim(a.z, g.world.sz);
    a.down = a.land && ctl.sneak ? a.down + dt : 0;
    if (a.down > 0.6 && a.t > 1) { this.leave(); return; }
    // El quemador.
    if (ctl.jump) { if ((a.burn -= dt) <= 0) { a.burn = 0.5; Sound.fizz && Sound.fizz(); } if (CONFIG.graphics.particles) g.particles.spawn({ x: a.x + (Math.random() - 0.5) * 0.2, y: a.y + 2.1, z: a.z + (Math.random() - 0.5) * 0.2, vy: 3 + Math.random() * 2, life: 0.35, size: 0.26, grow: -0.4, uv: Particles.wholeTile(T_SMOKE), r: 1, g: 0.65, b: 0.2, kind: 0 }); }
    this.place();
  }
  place() {
    const a = this.on, p = this.g.player;
    a.mesh.position.set(a.x, a.y, a.z); a.mesh.rotation.set(a.vz * 0.02, 0, -a.vx * 0.02); this.light(a.mesh, a.x, a.y, a.z);
    p.pos.set(a.x, a.y + 0.1, a.z); p.vel.set(0, 0, 0); p.onGround = true; p.flying = p.sneaking = p.sprinting = p.inWater = p.inLava = false;
  }
  ridePass(dt, ctl) {
    const q = this.pass, g = this.g, p = g.player, a = g.net.avatars.get(q.id);
    q.t += dt; q.down = ctl.sneak ? q.down + dt : 0;
    if (!a || a.ba === undefined || q.down > 0.8) { this.leave(); return; }
    p.pos.set(a.pos.x + 0.32, a.pos.y, a.pos.z + 0.32); p.vel.set(0, 0, 0); p.onGround = true; p.flying = p.sneaking = p.sprinting = p.inWater = p.inLava = false;
  }
  // Dónde quedaría de bloque: para aterrizar, y para guardar la partida en pleno vuelo.
  cell() { const a = this.on, w = this.g.world, x = Math.floor(a.x), z = Math.floor(a.z); let y = Math.max(1, Math.min(w.sy - 2, Math.floor(a.y + 0.3))); while (y > 1 && isReplaceable(w.get(x, y - 1, z)) && !BLOCKS[w.get(x, y - 1, z)].liquid) y--; while (y < w.sy - 2 && !isReplaceable(w.get(x, y, z))) y++; return [x, y, z, SURV12.balloons[a.c]]; }
  leave() {
    const g = this.g, p = g.player;
    if (this.pass) { this.pass = null; p.pos.x += 0.9; if (p.collides(g.world, p.pos.x - 0.3, p.pos.y, p.pos.z - 0.3, p.pos.x + 0.3, p.pos.y + 1.8, p.pos.z + 0.3)) p.pos.x -= 0.9; return; }
    const a = this.on;
    if (!a) return;
    const [x, y, z, id] = this.cell(); this.on = null; this.free(a.mesh);
    g.setBlock(x, y, z, id);
    for (const [dx, dz] of [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) for (const e of [0.02, 1.02, -0.98]) { const X = x + 0.5 + dx, Y = y + e, Z = z + 0.5 + dz; if (!p.collides(g.world, X - 0.3, Y, Z - 0.3, X + 0.3, Y + 1.8, Z + 0.3)) { p.pos.set(X, Y, Z); p.vel.set(0, 0, 0); return; } }
    p.pos.set(x + 0.5, y + 1.1, z + 0.5); p.vel.set(0, 0, 0);
  }
  update(dt) {
    const g = this.g;
    if (!g.mouse[2]) this.held = false;
    for (const [id, m] of this.others) { const a = g.net.avatars.get(id); if (!a || a.ba === undefined) { this.free(m); this.others.delete(id); } }
    if (g.net.active) for (const [id, a] of g.net.avatars) if (a.ba !== undefined && a.seen) { let m = this.others.get(id); if (!m) { m = this.build(a.ba); this.others.set(id, m); } m.position.set(a.pos.x, a.pos.y - 0.1, a.pos.z); }
    if ((this.t -= dt) > 0) return;
    this.t = 1;
    for (const m of [...this.sails.values(), ...this.others.values()]) this.light(m, m.position.x, m.position.y, m.position.z);
  }
}
