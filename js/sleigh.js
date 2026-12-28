'use strict';

// =====================================================================
//  Trineo de Papá Noel: volar en él y lanzar regalos, con un modo de decoración que lo tenga (decor.js, DECOR_MODES: ride).
//  Tecla X (keys.js), o el botón de la ventana Mods: aparece donde estés, a cielo abierto. Flota solo; W y S, avanzar y
//  frenar; A y D, girar; Espacio y Mayús, subir y bajar; clic izquierdo, un regalo hacia donde miras.
//  Los regalos no son bloques: caen (con paracaídas, si es desde alto), se quedan un rato en el suelo y se abren al
//  acercarse un jugador o un aldeano. No se guardan. En red: el trineo va con la posición de cada jugador (net.js: tr) y
//  cada regalo se manda al lanzarlo ('gf'); de ahí en adelante, lo mueve cada uno en su ordenador.
//  Otros modos conducen otra cosa con lo mismo (vuelo, choques, red): su craft dice medidas (cfg), modelos, textos y lo que
//  lanza. El submarino: SUBMARINE, en decor-mar.js.
// =====================================================================

const SLEIGH = {
  speed: 18, fast: 30, back: 4, climb: 10, turn: 1.5, drag: 0.7,   // bloques por segundo (y radianes)
  half: 0.92, tall: 2.6,       // la caja con la que choca (los renos no chocan: tiran hacia arriba al ver algo delante)
  seat: 0.53,                  // de los patines a los pies del que va sentado
  pivot: [0, 1.1, 1],          // el asiento, en el modelo: gira alrededor de él
  view: 9, lift: 2.6,          // distancia de la cámara, como poco, y lo que sube (para ver por encima del saco)
  every: 0.22,                 // segundos entre regalo y regalo, con el botón mantenido
  throwV: 12, grav: 16, chute: 4.5,
  max: 120, life: 300,         // regalos a la vez, y segundos que duran
};
const GIFT_TOYS = ['un tranvía de juguete', 'una peonza', 'un oso de peluche', 'una bufanda', 'un tambor', 'un puzle', 'una cometa', 'unos patines', 'una bola de nieve', 'carbón... dulce', 'un barco de vela', 'unos calcetines'];

class Sleigh {
  constructor(game) { this.g = game; this.on = null; this.gifts = []; this.others = new Map(); this.cool = 0; this.thrown = 0; this.craft = null; }

  // Las medidas de lo que se conduce.
  get S() { return this.craft ? this.craft.cfg : SLEIGH; }
  // Lo que se conduce en el modo de ahora (this.craft; null, el trineo). Si ha cambiado, recoge lo de antes. ¿Hay algo?
  sync() {
    const M = Decor.mode(this.g.time), c = M && M.ride ? M.craft || null : undefined;
    if (c !== this.was) { if (this.on || this.shared) this.clear(); this.craft = c || null; this.was = c; }
    return c !== undefined;
  }

  // ---------- Modelos (compartidos) ----------
  get models() {
    if (this.shared) return this.shared;
    if (this.craft) return (this.shared = this.craft.models(this.g.decor));
    const D = this.g.decor, X = XMAS, lit = (P) => { P.sky = 1; P.block = 0.45; return P; };   // (el farol del trineo: de noche se ve)
    const sled = [0, 1].map((flip) => { const P = lit(new DecorPad()).at(...SLEIGH.pivot.map((v) => -v)); X.sleigh(P, { glow: 0, pairs: 3, santa: false, flip }); return P.mesh(D); });
    const gift = [[X.red, X.gold], [[0.12, 0.5, 0.22], X.red], [[0.2, 0.38, 0.9], X.white], [X.white, X.red], [[0.6, 0.22, 0.68], X.gold]].map(([c, t]) => {
      const P = lit(new DecorPad()), s = 0.24, h = 0.42;
      P.box([-s, 0, -s, s, h, s], c); P.box([-s - 0.012, 0, -0.05, s + 0.012, h + 0.012, 0.05], t); P.box([-0.05, 0, -s - 0.012, 0.05, h + 0.016, s + 0.012], t);
      P.box([-0.15, h, -0.04, -0.02, h + 0.11, 0.04], t); P.box([0.02, h, -0.04, 0.15, h + 0.11, 0.04], t);
      P.gp.push(0, h + 0.1, 0); P.gc.push(...X.warm, 1);
      return P.mesh(D);
    });
    const P = lit(new DecorPad());
    for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) { if (Math.abs(i) + Math.abs(k) === 4) continue; const y = 1.75 - (i * i + k * k) * 0.07; P.box([i * 0.26 - 0.13, y, k * 0.26 - 0.13, i * 0.26 + 0.13, y + 0.16, k * 0.26 + 0.13], (i + k) % 2 ? X.red : X.white); }
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P.bar([0, 0.45, 0], [a * 0.5, 1.45, b * 0.5], 0.012, X.white);
    return (this.shared = { sled, gift, chute: P.mesh(D) });
  }

  // Un trineo en la escena: sus dos posturas de galope, que se turnan.
  build() {
    const m = new THREE.Group(), f = this.models.sled.map((s) => s.clone());
    m.rotation.order = 'YXZ'; m.add(...f); f[1].visible = false; this.g.scene.add(m);
    return { mesh: m, f, gait: 0, bell: 0 };
  }
  // Galope y cascabeles, según lo deprisa que vaya (v).
  gallop(s, dt, v) {
    if (this.craft) { this.craft.run(this, s, dt, v); return; }
    s.gait += dt * (v > 0.6 ? Math.min(8, 2 + v * 0.3) : 0);
    const k = Math.floor(s.gait) % 2; s.f[0].visible = !k; s.f[1].visible = !!k;
    if (v > 0.6 && (s.bell -= dt) <= 0) { s.bell = 0.42; const d = s === this.on ? 0.45 : Math.max(0, 1 - s.mesh.position.distanceTo(this.g.player.pos) / 70); if (d > 0) Sound.sleighBells(d); }
  }

  // ---------- Subir y bajar ----------
  toggle() { if (this.on) this.leave(); else this.mount(); }

  mount() {
    const g = this.g, p = g.player, w = g.world;
    if (this.on || !w) return false;
    if (!this.sync()) { g.toast('El trineo sale con el modo Navidad y el submarino, con Bajo el mar (menú de pausa → Mods)'); return false; }
    const C = this.craft;
    if (g.boats.busy || g.carts.riding || g.siege.on) { g.toast('Bájate antes de donde vas'); return false; }
    if (!C && !w.isLit(Math.floor(p.pos.x), Math.floor(p.pos.y + 1), Math.floor(p.pos.z))) { g.toast('El trineo necesita cielo abierto: sal de debajo del techo'); return false; }
    // Donde estás o, si no cabe, más arriba.
    let y = p.pos.y;
    while (this.hits(p.pos.x, y, p.pos.z)) if ((y += 0.5) > p.pos.y + 60) { g.toast('Aquí no cabe el ' + (C ? C.name : 'trineo')); return false; }
    if (g.seat) g.seat = null;
    if (!C) g.decor.dropSky();   // (el que cruzaba el cielo es este)
    this.on = Object.assign(this.build(), { x: p.pos.x, y, z: p.pos.z, yaw: p.yaw, v: 0, vy: 0, tilt: 0, roll: 0, down: 0, view: g.viewMode });
    g.viewMode = 1; p.flying = false; g.breaking = null; g.showCrack(null);
    this.thrown = 0; this.shown = '';
    this.place();
    g.toast((C ? C.help : 'En el trineo: W y S avanzar y frenar, A y D girar, Espacio y Mayús subir y bajar. Clic: lanzar regalos. ') + Keys.name('sleigh') + ' para bajarte');
    g.carts.showSpeed(true);
    return true;
  }

  // Quita el trineo propio (sin mover al jugador).
  drop() {
    const a = this.on;
    if (!a) return;
    this.on = null; this.g.scene.remove(a.mesh);
    this.g.viewMode = a.view; this.g.carts.showSpeed(false);
  }
  // Bajarse: en el suelo, si está cerca; si no, volando.
  leave() {
    const a = this.on, g = this.g, p = g.player;
    if (!a) return;
    this.drop();
    p.pos.set(a.x, a.y + 0.02, a.z); p.vel.set(0, 0, 0);
    p.flying = !!CONFIG.player.allowFlying && !this.hits(a.x, a.y - 1.5, a.z);
  }

  reset() { this.drop(); for (const s of this.others.values()) this.g.scene.remove(s.mesh); this.others.clear(); for (const q of this.gifts) this.g.scene.remove(q.mesh); this.gifts = []; }
  // Al quitar el modo: también los modelos.
  clear() {
    if (this.on) this.leave();
    this.reset();
    if (this.shared) { for (const m of [...this.shared.sled, ...this.shared.gift, this.shared.chute]) if (m) this.g.decor.free(m); this.shared = null; }
  }

  // ---------- Volar ----------
  hits(x, y, z, h = this.S.half) { return this.g.player.collides(this.g.world, x - h, y, z - h, x + h, y + this.S.tall, z + h); }
  water(x, y, z) { return !!BLOCKS[this.g.world.get(Math.floor(x), Math.floor(y), Math.floor(z))].liquid; }

  // Cada fotograma, en vez de mover al jugador (Game.frame).
  drive(dt, ctl) {
    const a = this.on, S = this.S, g = this.g, p = g.player, wet = !this.craft;   // (wet: el agua lo para)
    // (Si algo ha llevado al jugador a otro sitio, el trineo va detrás.)
    if (Math.hypot(p.pos.x - a.x, p.pos.y - a.y - S.seat, p.pos.z - a.z) > 3) { a.x = p.pos.x; a.y = p.pos.y; a.z = p.pos.z; a.v = a.vy = 0; for (let i = 0; i < 120 && this.hits(a.x, a.y, a.z); i++) a.y += 0.5; }
    p.sprinting = !!ctl.sprint && !!ctl.forward;
    const turn = ((ctl.left ? 1 : 0) - (ctl.right ? 1 : 0)) * S.turn * dt;
    a.yaw += turn; p.yaw += turn;
    const want = ctl.forward ? (p.sprinting ? S.fast : S.speed) : ctl.back ? -S.back : 0;
    a.v += (want - a.v) * (1 - Math.exp(-dt * (ctl.back && a.v > 0 ? 2.5 : ctl.forward ? 1 : S.drag)));
    let up = ((ctl.jump ? 1 : 0) - (ctl.sneak ? 1 : 0)) * S.climb;
    // Algo delante de los renos: tiran hacia arriba y, si está ya encima, aflojan.
    const dx = -Math.sin(a.yaw), dz = -Math.cos(a.yaw);
    if (wet && a.v > 1) for (const d of [3, 6, 9, 9 + a.v * 0.4]) if (this.hits(a.x + dx * d, a.y + 0.1, a.z + dz * d, 0.6)) { up = S.climb; if (d <= 9) a.v = Math.min(a.v, 1 + d); break; }
    a.vy += (up - a.vy) * (1 - Math.exp(-dt * 5));
    if (a.y > g.world.sy + 60 && a.vy > 0) a.vy = 0;
    // Mover, por partes y eje a eje: lo que choca se para.
    const x0 = a.x, z0 = a.z, n = Math.max(1, Math.ceil(Math.max(Math.abs(a.v), Math.abs(a.vy)) * dt / 0.25)), t = dt / n;
    let floor = false;
    for (let i = 0; i < n; i++) {
      let y = a.y + a.vy * t;
      if (this.hits(a.x, y, a.z) || (wet && a.vy < 0 && this.water(a.x, y, a.z))) { floor = a.vy < 0; let lo = a.y, hi = y; for (let k = 0; k < 5; k++) { const m = (lo + hi) / 2; if (this.hits(a.x, m, a.z) || (wet && floor && this.water(a.x, m, a.z))) hi = m; else lo = m; } y = lo; a.vy = 0; }
      a.y = y;
      const x = a.x + dx * a.v * t, z = a.z + dz * a.v * t;
      if (!this.hits(x, a.y, a.z)) a.x = x;
      if (!this.hits(a.x, a.y, z)) a.z = z;
    }
    if (dt > 0) { const went = Math.hypot(a.x - x0, a.z - z0) / dt; if (went < Math.abs(a.v) * 0.3) a.v = Math.sign(a.v) * went; }
    // Mayús, ya en el suelo: bajarse.
    a.down = floor && ctl.sneak && Math.abs(a.v) < 3 ? a.down + dt : ctl.sneak && a.down ? a.down + dt : 0;
    if (a.down > 0.5) { this.leave(); return; }
    a.tilt += (Math.max(-0.35, Math.min(0.35, Math.atan2(a.vy, Math.max(8, Math.abs(a.v))))) - a.tilt) * Math.min(1, dt * 4);
    a.roll += ((dt > 0 ? turn / dt : 0) * Math.min(1, Math.abs(a.v) / 12) * 0.14 - a.roll) * Math.min(1, dt * 4);
    this.place();
    this.gallop(a, dt, Math.max(Math.abs(a.v), Math.abs(a.vy) * 0.6));
    if (g.mouse[0]) this.throwGift();
    this.hud();
  }

  place() {
    const a = this.on, p = this.g.player;
    a.mesh.position.set(a.x, a.y + this.S.pivot[1], a.z); a.mesh.rotation.set(a.tilt, a.yaw, a.roll);
    p.pos.set(a.x, a.y + this.S.seat, a.z); p.vel.set(0, 0, 0); p.onGround = false; p.flying = false; p.sneaking = false;
  }

  hud() {
    const el = document.getElementById('cartSpeed'), kmh = Math.round(Math.abs(this.on.v) * 3.6), key = kmh + ',' + this.thrown;
    if (!el || key === this.shown) return;
    this.shown = key;
    el.firstChild.textContent = kmh; el.querySelector('i').style.width = Math.min(100, Math.abs(this.on.v) / this.S.fast * 100) + '%'; el.classList.remove('squeal');
    el.querySelector('.extra').textContent = this.craft ? this.craft.count(this.thrown) : 'Regalos: ' + this.thrown + ' (clic: lanzar)';
    this.g.carts.shownExtra = null;
  }

  // ---------- Regalos ----------
  // Lanza uno hacia donde se mira (con lo que ya lleva el trineo).
  throwGift() {
    const a = this.on, g = this.g, d = g.lastDir || { x: 0, y: 0, z: -1 }, S = this.S, e = g.player.eye, r = (v) => +v.toFixed(2);
    if (!a || this.cool > 0) return;
    this.cool = S.every;
    const near = [e.x + d.x * 0.8, e.y - 0.3, e.z + d.z * 0.8], at = this.solid(...near) ? [e.x, e.y - 0.3, e.z] : near;
    const ev = this.craft ? this.craft.shoot(this) : { t: 'gf', x: r(at[0]), y: r(at[1]), z: r(at[2]), vx: r(-Math.sin(a.yaw) * a.v + d.x * S.throwV), vy: r(a.vy * 0.5 + d.y * S.throwV + 2), vz: r(-Math.cos(a.yaw) * a.v + d.z * S.throwV), k: Math.floor(Math.random() * 5) };
    this.add(ev); this.thrown++; g.swingT = 1;
    if (g.net.active) g.net.queue(ev);
  }

  add(ev) {
    if (!this.sync() || ![ev.x, ev.y, ev.z, ev.vx, ev.vy, ev.vz].every(Number.isFinite)) return;
    if (this.craft) { while (this.gifts.length >= this.S.max) this.remove(this.gifts[0]); this.craft.add(this, ev); return; }
    const M = this.models, lim = (v) => Math.max(-60, Math.min(60, v)), mesh = new THREE.Group(), chute = M.chute.clone();
    mesh.add(M.gift[Math.abs(ev.k | 0) % M.gift.length].clone(), chute); chute.visible = false;
    mesh.position.set(ev.x, ev.y, ev.z); this.g.scene.add(mesh);
    while (this.gifts.length >= SLEIGH.max) this.remove(this.gifts[0]);
    this.gifts.push({ mesh, chute, p: [ev.x, ev.y, ev.z], v: [lim(ev.vx), lim(ev.vy), lim(ev.vz)], t: 0, rest: 0, look: 0 });
    Sound.pop();
  }
  remove(q) { this.g.scene.remove(q.mesh); this.gifts.splice(this.gifts.indexOf(q), 1); }

  // ¿Está el punto dentro de algo macizo?
  solid(x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), l = this.g.world.collisionBoxes(X, Y, Z);
    return !!l && l.some(({ b }) => x >= X + b[0] && x < X + b[3] && y >= Y + b[1] && y < Y + b[4] && z >= Z + b[2] && z < Z + b[5]);
  }
  // Donde se para un regalo al caer: algo macizo, o el agua.
  stops(x, y, z) { return this.solid(x, y, z) || this.water(x, y + 0.15, z); }

  fly(q, dt) {
    const S = SLEIGH, v = q.v, p = q.p;
    if (!q.open) v[1] -= S.grav * dt;
    if (!q.open && q.t > 0.6 && v[1] < -S.chute * 1.6) { let far = true; for (let y = 1; y <= 4; y++) if (this.stops(p[0], p[1] - y, p[2])) far = false; if (far) { q.open = true; q.chute.visible = true; } }
    if (q.open) { const k = Math.exp(-dt * 1.3); v[0] *= k; v[2] *= k; v[1] += (-S.chute - v[1]) * (1 - Math.exp(-dt * 5)); q.mesh.rotation.set(Math.sin(q.t * 2.3) * 0.15, q.t * 0.5, Math.cos(q.t * 1.9) * 0.15); }
    else { q.mesh.rotation.x += dt * 5; q.mesh.rotation.z += dt * 3; }
    const n = Math.max(1, Math.ceil(Math.max(...v.map(Math.abs)) * dt / 0.2)), t = dt / n;
    for (let i = 0; i < n; i++) {
      if (this.solid(p[0] + v[0] * t, p[1], p[2])) v[0] *= -0.3; else p[0] += v[0] * t;
      if (this.solid(p[0], p[1], p[2] + v[2] * t)) v[2] *= -0.3; else p[2] += v[2] * t;
      const y = p[1] + v[1] * t;
      if (!this.stops(p[0], y, p[2])) { p[1] = y; continue; }
      if (v[1] > 0) { v[1] = 0; continue; }
      let lo = p[1], hi = y; for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2; if (this.stops(p[0], m, p[2])) hi = m; else lo = m; }
      p[1] = lo; q.rest = 0.001; q.chute.visible = q.open = false; q.mesh.rotation.set(0, q.t * 0.5, 0); v.fill(0);
      const d = this.g.player.pos.distanceTo(q.mesh.position); if (d < 40) Sound.block('step', 'wood');
      break;
    }
  }

  // Quién lo puede abrir: los jugadores a pie y los aldeanos. Devuelve 1 si eres tú, 2 si otro.
  opener(q) {
    const g = this.g, near = (o, r) => Math.hypot(o.x - q.p[0], o.z - q.p[2]) < r && Math.abs(o.y - q.p[1]) < 2;
    if (!this.on && near(g.player.pos, 1.2)) return 1;
    for (const a of g.net.avatars.values()) if (a.sled === undefined && near(a.pos, 1.2)) return 2;
    return g.mobs.list.some((m) => m.type === 'villager' && Mobs.allows('villager') && near(m.pos, 1.6)) ? 2 : 0;
  }
  openGift(q, who) {
    const g = this.g, [x, y, z] = q.p, d = Math.hypot(g.player.pos.x - x, g.player.pos.y - y, g.player.pos.z - z);
    if (g.particles && CONFIG.graphics.particles) for (let i = 0; i < 26; i++) {
      const c = XMAS.colors[i % 5], a = Math.random() * Math.PI * 2, s = 0.6 + Math.random() * 1.8;
      g.particles.spawn({ x, y: y + 0.35, z, vx: Math.cos(a) * s, vy: 3 + Math.random() * 2.5, vz: Math.sin(a) * s, life: 1.2 + Math.random(), size: 0.09, grav: 7, drag: 1.2, uv: Particles.tileBit(BLOCKS[B.SNOW].tex[0], 2), r: c[0], g: c[1], b: c[2] });
    }
    if (d < 40) { Sound.pop(); Sound.sleighBells(1 - d / 40); }
    if (who === 1) g.toast('Regalo: ' + GIFT_TOYS[Math.floor(Math.random() * GIFT_TOYS.length)]);
    this.remove(q);
  }

  update(dt) {
    if (!this.sync()) return;
    const g = this.g;
    this.cool = Math.max(0, this.cool - dt);
    // Los trineos de los demás.
    for (const [a, s] of this.others) if (a.sled === undefined || g.net.avatars.get(s.id) !== a) { g.scene.remove(s.mesh); this.others.delete(a); }
    for (const [id, a] of g.net.avatars) {
      if (a.sled === undefined || !a.seen) continue;
      let s = this.others.get(a);
      if (!s) { this.others.set(a, (s = this.build())); s.id = id; s.mesh.position.copy(a.pos); }
      const y = a.pos.y - this.S.seat + this.S.pivot[1], v = dt > 0 ? Math.hypot(a.pos.x - s.mesh.position.x, y - s.mesh.position.y, a.pos.z - s.mesh.position.z) / dt : 0;
      s.v = (s.v || 0) + (Math.min(40, v) - (s.v || 0)) * Math.min(1, dt * 5);
      s.mesh.position.set(a.pos.x, y, a.pos.z); s.mesh.rotation.y = a.bodyYaw || 0;
      this.gallop(s, dt, s.v);
    }
    for (const q of this.gifts.slice()) {
      if (this.craft) { this.craft.step(this, q, dt); continue; }
      q.t += dt;
      if (!q.rest) this.fly(q, dt);
      else {
        q.rest += dt;
        if ((q.look -= dt) <= 0) {
          q.look = 0.25;
          if (this.solid(q.p[0], q.p[1] + 0.2, q.p[2])) { this.remove(q); continue; }              // (le han puesto un bloque encima)
          if (!this.stops(q.p[0], q.p[1] - 0.08, q.p[2])) { q.rest = 0; q.t = 0; }                  // (le han quitado el suelo)
          const who = q.rest > 0.5 ? this.opener(q) : 0; if (who) { this.openGift(q, who); continue; }
        }
        if (q.rest > SLEIGH.life) { this.remove(q); continue; }
      }
      q.mesh.position.set(...q.p);
    }
  }
}
