'use strict';

// =====================================================================
//  Pesca: clic derecho hacia el agua con la caña, cae el corcho; cuando se hunde, clic otra vez antes de que se escape.
//  Cada jugador lleva la suya (no pasa por el anfitrión): lo que saca va a su inventario.
// =====================================================================

const FISHING = {
  reach: 14, wait: [5, 20], window: 1.5,   // hasta dónde llega, segundos hasta que pica y los que hay para sacarlo
  prime: 0.6, rain: 0.7,                   // al amanecer y al anochecer, y con lluvia, se espera menos
  pool: 9,                                 // celdas de agua que tiene que haber alrededor (3 × 3)
  junk: 0.12, prize: 0.08,
  trash: [['Palo', 1, 2], ['Hilo', 1, 1], ['Cuero', 1, 1], ['Hueso', 1, 1]],
  prizes: [['monedas', 5, 15], ['monedas', 5, 15], ['Lingote de hierro', 2, 3], ['Lingote de oro', 1, 1], ['Mapa del tesoro', 1, 1]],
  warm: [BIOME.DESERT, BIOME.SAVANNA, BIOME.JUNGLE],
};

class Fishing {
  constructor(game) { this.g = game; this.line = null; this.held = false; }

  water(x, y, z) { const w = this.g.world; return w.inBounds(x, y, z) && (isLiquidKind(w.get(x, y, z), 'water') || !!w.wetAt(x, y, z)); }
  // Dónde cae el corcho si se lanza desde o hacia dir (con algo de caída): { x, y, z } en la superficie, o null.
  aim(o, dir) {
    const w = this.g.world;
    let x = o.x, y = o.y, z = o.z, vy = dir.y;
    for (let i = 0; i < FISHING.reach * 5; i++) {
      x += dir.x * 0.2; y += vy * 0.2; z += dir.z * 0.2; vy -= 0.012;
      const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z);
      if (!w.inBounds(a, b, c)) return null;
      if (this.water(a, b, c)) { let t = b; while (t < b + 6 && this.water(a, t + 1, c)) t++; return { x, y: t + 0.86, z }; }
      if (BLOCKS[w.get(a, b, c)].solid) return null;
    }
    return null;
  }
  // Cuánta agua hay alrededor.
  pool(p) { const a = Math.floor(p.x), b = Math.floor(p.y), c = Math.floor(p.z); let n = 0; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (this.water(a + i, b, c + j)) n++; return n; }
  wait() {
    const g = this.g, t = Monsters.hour(g), prime = t > 0.93 || t < 0.08 || (t > 0.42 && t < 0.58);
    return (FISHING.wait[0] + Math.random() * (FISHING.wait[1] - FISHING.wait[0])) * (prime ? FISHING.prime : 1) * (g.weather.raining ? FISHING.rain : 1);
  }

  // Clic derecho con la caña: lanzar o recoger. true si era para esto.
  click() {
    const g = this.g, h = g.target;
    if (g.hotbar[g.slot] !== SURV12.rod || g.targetCart || g.targetLift || (g.survival.on && g.survival.dead)) return false;
    if (this.held) return true;   // (uno por clic, aunque se deje pulsado)
    if (!this.line && h && !g.player.sneaking && (BLOCKS[h.id].interact || g.bag.usable(h.id))) return false;
    this.held = true; g.swingT = 1;
    if (this.line) { this.reel(); return true; }
    const p = this.aim(g.player.eye, g.lastDir);
    if (!p) { g.toast('Apunta al agua'); return true; }
    if (this.pool(p) < FISHING.pool) { g.toast('Aquí no hay peces: hace falta más agua'); return true; }
    this.line = { x: p.x, y: p.y, z: p.z, wait: this.wait(), bite: 0, t: 0, slot: g.slot, world: g.world };
    this.build(); this.splash(5);
    return true;
  }
  reel() {
    const L = this.line, g = this.g;
    if (L.bite > 0) { this.catch(L); g.prog.count('peces'); g.bag.used(); this.splash(10); if (g.survival.on) Guide.mark('pescar', g.bag); } else Sound.splash(0.3);
    this.drop();
  }
  drop() { if (!this.line) return; this.g.scene.remove(this.line.mesh); this.line.mesh.traverse((o) => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); this.line = null; }

  // Lo que sale: [nombre, cuántos] ('monedas': no ocupan sitio).
  roll(x, z) {
    const g = this.g, r = Math.random(), one = (l) => l[(Math.random() * l.length) | 0], F = FISHING;
    if (r < F.junk + F.prize) { let q = one(r < F.junk ? F.trash : F.prizes); if (q[0] === 'Mapa del tesoro' && !Places.hidden(g.world)) q = F.prizes[0]; return [q[0], between(q[1], q[2])]; }
    return [Math.random() < (F.warm.includes(g.world.biomeAt(Math.floor(x), Math.floor(z))) ? 0.5 : 0.08) ? 'Pescado tropical' : 'Pescado', 1];
  }
  catch(L) {
    const g = this.g, [name, n] = this.roll(L.x, L.z);
    if (!g.bag.on) { g.toast('Has pescado: ' + name.toLowerCase()); return; }
    if (name === 'monedas') g.bag.earn(n); else if (g.bag.add(Bag.named(name), n)) { g.bag.full(); return; }
    Sound.pop(); g.toast('+' + n + ' ' + name);
  }

  update(dt) {
    const g = this.g, L = this.line;
    if (!g.mouse[2]) this.held = false;
    if (!L) return;
    const P = g.player.pos;
    if (g.world !== L.world || g.slot !== L.slot || g.hotbar[g.slot] !== SURV12.rod || (g.survival.on && g.survival.dead) || Math.hypot(P.x - L.x, P.y - L.y, P.z - L.z) > 20 || !this.water(Math.floor(L.x), Math.floor(L.y), Math.floor(L.z))) { this.drop(); return; }
    L.t += dt;
    if (L.bite > 0) { if ((L.bite -= dt) <= 0) { L.wait = this.wait(); g.toast('Se ha escapado'); } } else if ((L.wait -= dt) <= 0) { L.bite = FISHING.window; this.splash(12); }
    // El corcho flota; al picar, se hunde a tirones. Y el sedal, de la punta de la caña al corcho.
    const b = L.mesh.children[0], s = L.mesh.children[1], yaw = g.player.yaw, eye = g.player.eye, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    b.position.set(L.x, L.y + (L.bite > 0 ? -0.28 + Math.sin(L.t * 24) * 0.1 : Math.sin(L.t * 2.2) * 0.03), L.z);
    const a = s.geometry.attributes.position, x0 = eye.x + fx * 1.1 - fz * 0.45, y0 = eye.y + 0.25, z0 = eye.z + fz * 1.1 + fx * 0.45;
    for (let i = 0; i <= 12; i++) { const k = i / 12; a.setXYZ(i, x0 + (L.x - x0) * k, y0 + (b.position.y + 0.1 - y0) * k - Math.sin(k * Math.PI) * 0.35, z0 + (L.z - z0) * k); }
    a.needsUpdate = true;
  }
  build() {
    const G = new THREE.Group(), bob = new THREE.Group(), box = (h, y, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, h, 0.16), new THREE.MeshBasicMaterial({ color: c })); m.position.y = y; bob.add(m); };
    box(0.1, 0, 0xf4f0e6); box(0.09, 0.095, 0xd83a30); box(0.05, 0.165, 0x3a2a20);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(39), 3));
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xe8e6dc })); line.frustumCulled = false;
    G.add(bob, line); this.line.mesh = G; this.g.scene.add(G);
  }
  splash(n) {
    const L = this.line, g = this.g;
    Sound.splash(0.4);
    if (!CONFIG.graphics.particles) return;
    const uv = Particles.wholeTile(T_SMOKE), R = () => (Math.random() - 0.5) * 1.6;
    for (let i = 0; i < n; i++) g.particles.spawn({ x: L.x, y: L.y + 0.1, z: L.z, vx: R(), vy: 1.2 + Math.random() * 1.4, vz: R(), grav: 7, life: 0.5 + Math.random() * 0.3, size: 0.07, uv, r: 0.75, g: 0.88, b: 1, kind: 4 });
  }
}
