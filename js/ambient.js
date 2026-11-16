'use strict';

// =====================================================================
//  Botafumeiros: el bloque es la polea del techo; el incensario y su cuerda se dibujan
//  aparte, porque oscilan. Cada jugador los anima por su cuenta: en la partida solo se
//  guarda si están en marcha.
// =====================================================================

// Bloques libres que deja el botafumeiro por debajo (para que no choque con la gente al oscilar).
const CENSER_CLEAR = 3;

class Ambient {
  constructor(game) {
    this.g = game;
    this.censers = new Map(); // celda -> botafumeiro a la vista
    this.makeHaze();
  }

  // Bruma de vapor: un punto blando y translúcido en cada celda con vapor. Está en el mundo, no en la cámara: las
  // paredes la tapan, solo se ve donde hay vapor y cuanto más hay más densa se ve.
  makeHaze() {
    const MAX = this.hazeMax = 3500, c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d'), grad = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.5, 'rgba(255,255,255,0.55)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = grad; x.fillRect(0, 0, 64, 64);
    const geo = new THREE.BufferGeometry();
    this.hazePos = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3);
    this.hazeCol = new THREE.BufferAttribute(new Float32Array(MAX * 4), 4);
    this.hazePos.setUsage(THREE.DynamicDrawUsage); this.hazeCol.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.hazePos); geo.setAttribute('color', this.hazeCol);
    geo.setDrawRange(0, 0);
    this.haze = new THREE.Points(geo, new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: true, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, vertexColors: true, fog: false }));
    this.haze.frustumCulled = false; this.haze.renderOrder = 3;
    this.g.scene.add(this.haze);
  }

  // Celdas y concentración que da la difusión. c: vapor (blanco); sm: humo de incienso (gris azulado). Se mezclan.
  setHaze(xs, ys, zs, c, sm, n) {
    const g = this.g, P = this.hazePos.array, C = this.hazeCol.array;
    let m = 0;
    for (let i = 0; i < n && m < this.hazeMax; i++) {
      const a = c[i], b = sm ? sm[i] * 1.5 : 0, total = a + b; // el humo tapa más que el vapor
      if (total < 0.02) continue;
      const l = g.brightnessAt(xs[i], ys[i], zs[i]), mix = b / total;
      P[m * 3] = xs[i] + 0.5; P[m * 3 + 1] = ys[i] + 0.5; P[m * 3 + 2] = zs[i] + 0.5;
      C[m * 4] = l * (0.95 - 0.27 * mix); C[m * 4 + 1] = l * (0.95 - 0.28 * mix); C[m * 4 + 2] = l * (0.97 - 0.2 * mix);
      C[m * 4 + 3] = Math.min(0.8, 1 - Math.exp(-total * 0.17)); // cuanto más hay, más denso: cada estufa de más se nota
      m++;
    }
    this.haze.geometry.setDrawRange(0, m);
    this.hazePos.needsUpdate = this.hazeCol.needsUpdate = true;
    this.hazeCells = m;
  }

  reset() { for (const c of this.censers.values()) this.drop(c); this.censers.clear(); this.haze.geometry.setDrawRange(0, 0); }

  drop(c) { this.g.scene.remove(c.root); c.rope.geometry.dispose(); c.rope.material.dispose(); }

  // Llamado al repasar los bloques de alrededor.
  see(x, y, z, def) {
    const k = this.g.cellKey(x, y, z), c = this.censers.get(k);
    if (c) { c.seen = true; return c; }
    const n = this.make(x, y, z, def.censer.axis);
    this.censers.set(k, n);
    return n;
  }

  endScan() {
    for (const [k, c] of this.censers) { if (!c.seen) { this.drop(c); this.censers.delete(k); } c.seen = false; }
  }

  make(x, y, z, axis) {
    const g = this.g, w = g.world;
    let free = 0;
    while (free < 14 && !BLOCKS[w.get(x, y - free - 1, z)].solid) free++;
    // Largo de la cuerda: el incensario (2 bloques de alto, abajo del todo de la cuerda) deja CENSER_CLEAR bloques libres
    // hasta el suelo, para no darle a nadie al pasar. Antes llegaba justo al suelo. Con poco sitio, una cuerda corta.
    // (De la polea al suelo hay free + 0,3; la cuerda, L; el incensario, de L + 0,5 - 1 a L + 0,5 + 1 por debajo.)
    const L = Math.max(0.8, free - 1.2 - CENSER_CLEAR), root = new THREE.Group();
    root.position.set(x + 0.5, y + 0.3, z + 0.5);
    const rope = new THREE.Mesh(new THREE.BoxGeometry(0.05, L, 0.05), new THREE.MeshBasicMaterial({ color: 0x4a4038 }));
    rope.position.y = -L / 2;
    const body = new THREE.Mesh(this.censerGeometry(), g.hand.material);
    body.position.y = -L - 0.5;
    body.scale.setScalar(2); // el botafumeiro es grande de verdad
    root.add(rope, body);
    g.scene.add(root);
    return { root, rope, x, y, z, axis, L, amp: 0, phase: 0, smoke: 0, speed: Math.sqrt(9.8 / L), seen: true };
  }

  censerGeometry() {
    if (this.geo) return this.geo;
    const mb = new MeshBuilder(true, 128);
    for (const b of BLOCKS[CENSER9.main].censerBoxes) {
      const box = { b: b.b.map((v, i) => v - (i % 3 === 1 ? 0.5 : 0.5)), skip: -1, o: [b.b[0] - 0.5, b.b[1] - 0.5, b.b[2] - 0.5], s: [1, 1, 1] };
      for (let fi = 0; fi < 6; fi++) mb.boxFace(0, 0, 0, fi, b.t, FACES[fi].shade, 0, box);
    }
    return (this.geo = mb.toGeometry());
  }

  update(dt) {
    const g = this.g, P = g.particles;
    for (const c of this.censers.values()) {
      c.amp = Math.min(0.95, c.amp + dt * 0.12);
      c.phase += dt * c.speed;
      const a = Math.sin(c.phase) * c.amp;
      if (c.axis) c.root.rotation.z = a; else c.root.rotation.x = a;
      c.smoke -= dt;
      if (c.smoke > 0 || !CONFIG.graphics.particles) continue;
      c.smoke = 0.03;
      const s = Math.sin(a) * (c.L + 0.5), h = Math.cos(a) * (c.L + 0.5);
      const x = c.x + 0.5 + (c.axis ? s : 0), y = c.y + 0.3 - h, z = c.z + 0.5 - (c.axis ? 0 : s), l = Math.max(0.3, g.brightnessAt(Math.floor(x), Math.floor(y), Math.floor(z)));
      P.spawn({ x, y, z, vx: (Math.random() - 0.5) * 0.15, vy: 0.45, vz: (Math.random() - 0.5) * 0.15, life: 3.5, size: 0.3, grow: 0.35, uv: Particles.wholeTile(T_SMOKE), r: 0.82 * l, g: 0.8 * l, b: 0.86 * l, kind: 1 });
      if (Math.random() < 0.25) P.spawn({ x, y: y + 0.1, z, vy: 0.3, life: 0.4, size: 0.07, uv: Particles.wholeTile(T_SPARK), r: 1, g: 1, b: 1, kind: 2 });
    }
  }
}
