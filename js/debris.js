'use strict';

// =====================================================================
//  Cascotes (versión 12): trozos de bloque que salen volando, giran, rebotan y se rompen. Solo se ven: no cambian el
//  mundo (los derrumbes de verdad siguen en collapse.js). Salen de las explosiones (burst), de los trozos que empiezan a
//  caer en un derrumbe (crumble) y del escombro al llegar al suelo (dust). Con las partículas desactivadas, no hay.
// =====================================================================

const DEBRIS = {
  max: 260,       // cascotes a la vez, como mucho (los más viejos se quitan)
  gravity: 24,
  bounce: 0.38,   // lo que rebota al chocar con el suelo
  shatter: 13,    // a más velocidad que esta, al chocar se hace pedazos
  rest: 4,        // segundos que se queda en el suelo antes de deshacerse
};

class Debris {
  constructor(game) { this.g = game; this.list = []; this.geos = new Map(); this.mats = new Map(); }

  // ---------- Sonido (audio.js: hit, giveWay, rumble) ----------
  // Distancia al jugador y de qué lado le queda (-1 izquierda, 1 derecha).
  ear(x, y, z) {
    const P = this.g.player.pos, D = this.g.lastDir, dx = x - P.x, dz = z - P.z, dist = Math.hypot(dx, y - P.y, dz), l = D ? Math.hypot(D.x, D.z) : 0;
    return [dist, l > 0.01 ? (dz * D.x - dx * D.z) / l / Math.max(4, dist) : 0];
  }
  soundOf(id) {
    let m = this.mats.get(id);
    if (!m) this.mats.set(id, (m = soundMaterial(BLOCKS[id])));
    return m;
  }
  // Un trozo del bloque id, de ese tamaño, choca a esa velocidad (en el agua, chapotea).
  knock(x, y, z, id, size, speed, water) { const [d, pan] = this.ear(x, y, z); Sound.hit(water ? 'water' : this.soundOf(id), size, speed, d, pan); }

  get on() { return !!(CONFIG.graphics.particles && this.g.scene); }

  reset() { for (const d of this.list) this.g.scene.remove(d.mesh); this.list = []; }

  // Un cubo con la cara de lado del bloque (o la de arriba, la hierba).
  geometry(id) {
    let geo = this.geos.get(id);
    if (geo) return geo;
    // (Cada cara, con la del bloque: la hierba, verde por arriba y tierra por los lados.)
    const def = BLOCKS[id], mb = new MeshBuilder(true, 64), b = [-0.5, -0.5, -0.5, 0.5, 0.5, 0.5];
    const box = { b, skip: -1, o: [b[0], b[1], b[2]], s: [1, 1, 1] };
    for (let fi = 0; fi < 6; fi++) mb.boxFace(0, 0, 0, fi, def.tex ? def.tex[fi] : 0, FACES[fi].shade, 0, box);
    geo = this.g.carts.cargoGeometryFrom(mb);
    this.geos.set(id, geo);
    return geo;
  }

  material() {
    if (!this.mat) { this.mat = this.g.movers.mat.clone(); }
    return this.mat;
  }

  // Un cascote del bloque id en (x, y, z), con esa velocidad, de ese tamaño (de lado).
  spawn(x, y, z, id, vx, vy, vz, size) {
    if (!this.on || !BLOCKS[id] || id === B.AIR || BLOCKS[id].liquid) return;
    if (this.list.length >= DEBRIS.max) { const old = this.list.shift(); this.g.scene.remove(old.mesh); }
    const mesh = new THREE.Mesh(this.geometry(id), this.material());
    mesh.position.set(x, y, z);
    mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    mesh.scale.setScalar(size);
    this.g.scene.add(mesh);
    const s = 4 + Math.random() * 10;
    this.list.push({ mesh, id, size, vx, vy, vz, sx: (Math.random() - 0.5) * s, sy: (Math.random() - 0.5) * s, sz: (Math.random() - 0.5) * s, hits: 0, rest: 0, age: 0 });
  }

  // Explosión en (cx, cy, cz) de radio r que se ha llevado las celdas cells ([x, y, z, id]...): unos cuantos trozos salen
  // despedidos hacia fuera y hacia arriba, más y más deprisa cuanto mayor es.
  burst(cx, cy, cz, cells, r) {
    if (!this.on || !cells.length) return;
    const n = Math.min(cells.length, Math.round(Math.min(70, 8 + r * 4)));
    for (let i = 0; i < n; i++) {
      const [x, y, z, id] = cells[Math.floor(Math.random() * cells.length)];
      let dx = x + 0.5 - cx, dy = y + 0.5 - cy, dz = z + 0.5 - cz;
      const l = Math.hypot(dx, dy, dz) || 1;
      dx /= l; dy /= l; dz /= l;
      const sp = (7 + r * 1.1) * (0.45 + Math.random() * 0.8);
      const size = Math.min(0.7, 0.2 + Math.random() * (0.2 + r * 0.015));
      this.spawn(x + 0.5, y + 0.5, z + 0.5, id, dx * sp + (Math.random() - 0.5) * 3, Math.max(dy, 0.2) * sp * 0.8 + 3 + Math.random() * 5, dz * sp + (Math.random() - 0.5) * 3, size);
    }
  }

  // Un trozo que empieza a caer (collapse.js: drop): se desprenden pedazos de sus bordes, que caen dando vueltas.
  crumble(cells) {
    if (!this.on || !cells.length) return;
    const n = Math.min(cells.length, 4 + Math.floor(cells.length / 8), 30);
    for (let i = 0; i < n; i++) {
      const [x, y, z, id] = cells[Math.floor(Math.random() * cells.length)];
      this.spawn(x + Math.random(), y + Math.random(), z + Math.random(), id, (Math.random() - 0.5) * 3, Math.random() * 1.5, (Math.random() - 0.5) * 3, 0.18 + Math.random() * 0.3);
    }
  }

  // El escombro llega al suelo en (x, y, z) (collapse.js: land): una nube de polvo y, a veces, un pedazo que salta.
  dust(x, y, z, id) {
    if (!this.on) return;
    const P = this.g.particles, smoke = Particles.wholeTile(T_SMOKE), c = 0.62 + Math.random() * 0.15;
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2, s = 0.8 + Math.random() * 1.6;
      P.spawn({ x: x + 0.5, y: y + 0.2, z: z + 0.5, vx: Math.cos(a) * s, vy: 0.3 + Math.random() * 0.6, vz: Math.sin(a) * s, life: 1.4 + Math.random(), size: 0.7 + Math.random() * 0.6, grow: 0.9, drag: 1.4, uv: smoke, r: c, g: c * 0.96, b: c * 0.9, kind: 1 });
    }
    if (Math.random() < 0.3) { const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 3; this.spawn(x + 0.5, y + 0.8, z + 0.5, id, Math.cos(a) * s, 3 + Math.random() * 3, Math.sin(a) * s, 0.15 + Math.random() * 0.2); }
  }

  // ---------- Cada fotograma ----------

  update(dt) {
    if (!this.list.length) return;
    const g = this.g, w = g.world, solid = (x, y, z) => { const id = w.get(Math.floor(x), Math.floor(y), Math.floor(z)); return id !== B.AIR && !!BLOCKS[id].solid; };
    // (Todos con la luz de donde está el jugador: son pocos y duran poco.)
    const P = g.player.pos;
    this.mat.color.setScalar(Math.max(0.25, g.brightnessAt(Math.floor(P.x), Math.floor(P.y + 1), Math.floor(P.z))));
    for (let i = this.list.length - 1; i >= 0; i--) {
      const d = this.list[i], m = d.mesh, p = m.position, h = d.size / 2;
      d.age += dt;
      if (d.rest > 0) {
        // En el suelo: se queda un rato y luego se deshace (encoge).
        d.rest += dt;
        if (d.rest > DEBRIS.rest) { const k = Math.max(0, 1 - (d.rest - DEBRIS.rest) / 0.6); m.scale.setScalar(d.size * k); if (k <= 0) { g.scene.remove(m); this.list.splice(i, 1); } }
        continue;
      }
      d.vy -= DEBRIS.gravity * dt;
      // De lado: si choca con algo macizo, rebota.
      const nx = p.x + d.vx * dt, nz = p.z + d.vz * dt;
      if (solid(nx + Math.sign(d.vx) * h, p.y, p.z)) { this.hit(d, Math.abs(d.vx), i); if (!this.list.includes(d)) continue; d.vx *= -0.4; } else p.x = nx;
      if (solid(p.x, p.y, nz + Math.sign(d.vz) * h)) { this.hit(d, Math.abs(d.vz), i); if (!this.list.includes(d)) continue; d.vz *= -0.4; } else p.z = nz;
      const ny = p.y + d.vy * dt;
      if (!d.wet && BLOCKS[w.get(Math.floor(p.x), Math.floor(ny), Math.floor(p.z))].liquid) { d.wet = true; this.knock(p.x, ny, p.z, d.id, d.size, Math.abs(d.vy), true); }
      if (d.vy < 0 && solid(p.x, ny - h, p.z)) {
        const imp = -d.vy;
        this.hit(d, imp, i);
        if (!this.list.includes(d)) continue;
        p.y = Math.floor(ny - h) + 1 + h;
        d.vy = imp * DEBRIS.bounce; d.vx *= 0.6; d.vz *= 0.6; d.sx *= 0.5; d.sy *= 0.5; d.sz *= 0.5;
        d.hits++;
        if (imp < 2.5 || d.hits > 4) { d.rest = 0.001; d.vx = d.vy = d.vz = 0; m.rotation.x = Math.round(m.rotation.x / (Math.PI / 2)) * Math.PI / 2; m.rotation.z = Math.round(m.rotation.z / (Math.PI / 2)) * Math.PI / 2; continue; }
      } else if (d.vy > 0 && solid(p.x, ny + h, p.z)) d.vy = -d.vy * 0.3;
      else p.y = ny;
      m.rotation.x += d.sx * dt; m.rotation.y += d.sy * dt; m.rotation.z += d.sz * dt;
      if (p.y < -8 || d.age > 20) { g.scene.remove(m); this.list.splice(i, 1); }
    }
  }

  // Un golpe a esa velocidad: suena y, si es fuerte, se hace pedazos.
  hit(d, speed, i) {
    const g = this.g, p = d.mesh.position;
    this.knock(p.x, p.y, p.z, d.id, d.size, speed);
    if (speed < DEBRIS.shatter) return;
    if (g.particles) g.breakParticles(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z), d.id, 3 + Math.round(d.size * 6));
    g.scene.remove(d.mesh);
    this.list.splice(this.list.indexOf(d), 1);
  }
}
