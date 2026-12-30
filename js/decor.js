'use strict';

// =====================================================================
//  Modos de decoración: visten el mundo entero para una fiesta. No cambian ni un bloque: miran lo que hay (tejados, árboles,
//  puertas, trenes, aldeanos...) y dibujan los adornos encima; al quitar el modo, todo queda como estaba. El modo elegido se
//  guarda con el mundo (time.decor) y en red todos ven el del anfitrión; los adornos los dibuja cada uno en su ordenador.
//  - El mundo se mira por cuadros de 16 x 16, los más cercanos primero y unos milisegundos por fotograma. Al cambiar un
//    bloque se rehace su cuadro. Todo sale de la posición (Decor.hash): el mismo mundo, adornado siempre igual.
//  - Cada cuadro es una malla con sus colores (sin texturas) y, para las bombillas, un halo (THREE.Points).
//
//  Un modo nuevo: una entrada en DECOR_MODES, con lo que haga falta de esto:
//    name, icon y about (en la ventana Mods), season (la estación que se ve mientras dura), leaves (de 0 a 1, cuánto conservan
//    en invierno las hojas y el verde los árboles de hoja caduca), *tile(D, P, cx, cz) (los adornos de un cuadro, en la pizarra P),
//    hat(P) (gorro de aldeanos y jugadores: origen, lo alto de la cabeza; -z, la cara), train(P, S, front) (los de un
//    vehículo de trains.js), sky (algo que cruza el cielo: { build(P), every, first, time, sound, beat (cada cuánto suena), day
//    (también de día), spin (gira sobre sí), scale (tamaño) }), ride (el nombre de lo que se conduce: el trineo de sleigh.js o,
//    con craft, otra cosa: SUBMARINE, en decor-mar.js), dry (true: ni lluvia ni nieve ni pájaros), wet (de 0 a 0.5: lluvia solo de adorno, llueva o no),
//    air(st) (retoca el estado del cielo, Game.skyState; st.fogFar: hasta dónde se ve) drift(D, dt) (partículas), tick(D, dt) (lo que
//    haga falta en cada fotograma), ground (true: sus adornos siguen el suelo, también la piedra), bolt (color de los rayos de la lluvia) y stop(D) (recogerlo al quitar el modo).
//  Año Nuevo, Carnaval, Halloween, Del Revés, Bajo el mar y Cyberpunk van en su archivo: decor-nochevieja.js, decor-carnaval.js, decor-halloween.js, decor-enves.js, decor-mar.js y decor-cyber.js (tras sleigh.js).
// =====================================================================

const DECOR_CFG = {
  tile: 16,         // lado de cada cuadro
  range: 96,        // hasta dónde se adorna, como mucho (o la distancia de visión, si es menor)
  budget: 2.5,      // milisegundos por fotograma para preparar cuadros
  bulbs: 3,         // bombillas por bloque de tejado
  village: 12,      // bloques: a menos de esto de algo construido, un árbol es «de casa»
  wildTrees: 0.12,  // qué parte de los abetos del bosque se adornan
};

// ---------- La pizarra: cajas de colores ----------
class DecorPad {
  constructor() { this.pos = []; this.col = []; this.lit = []; this.idx = []; this.gp = []; this.gc = []; this.sky = 1; this.block = 0; this.swy = []; this.sway = 0; this.swayY = 0; this.at(0, 0, 0); }
  at(x, y, z) { this.o = [x, y, z]; return this; }
  // Una caja [x0, y0, z0, x1, y1, z1] de un color [r, g, b]. blink: 0, le da la luz que haya; más de 0, brilla sola y, si pasa
  // de 1, parpadea (la parte decimal: a qué compás). m: girada, tres ejes y un centro (a: x, y, z; c).
  // skip: caras que no se ven, un bit por cara (x+, x-, y+, y-, z+, z-).
  box(b, c, blink = 0, m = null, skip = 0) {
    const o = this.o, S = [0.8, 0.8, 1, 0.55, 0.9, 0.9];
    for (let f = 0; f < 6; f++) {
      if (skip >> f & 1) continue;
      const a = f >> 1, u = (a + 1) % 3, v = (a + 2) % 3, n = this.pos.length / 3, k = blink ? 1 : S[f];
      for (const [i, j] of f & 1 ? [[0, 0], [0, 1], [1, 1], [1, 0]] : [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const p = [0, 0, 0]; p[a] = b[f & 1 ? a : a + 3]; p[u] = b[i ? u + 3 : u]; p[v] = b[j ? v + 3 : v];
        const q = m ? [0, 1, 2].map((e) => m.x[e] * p[0] + m.y[e] * p[1] + m.z[e] * p[2] + m.c[e]) : p;
        this.pos.push(q[0] + o[0], q[1] + o[1], q[2] + o[2]); this.col.push(c[0] * k, c[1] * k, c[2] * k); this.lit.push(this.sky, this.block, blink);
        // (sway: lo que se mece por cada bloque que se aleja de la altura swayY; como mucho, medio bloque)
        this.swy.push(this.sway ? Math.min(0.5, Math.abs(q[1] + o[1] - this.swayY) * this.sway) : 0);
      }
      this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    return this;
  }
  // Un cubo de lado s centrado en p.
  cube(p, s, c, blink, skip) { const h = s / 2; return this.box([p[0] - h, p[1] - h, p[2] - h, p[0] + h, p[1] + h, p[2] + h], c, blink, null, skip); }
  // Una barra de a a b, de medio grueso r (las puntas, sin tapa, si skip).
  bar(a, b, r, c, blink, skip) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1, z = d.map((v) => v / L);
    const h = Math.hypot(z[0], z[2]), x = h < 0.05 ? [1, 0, 0] : [z[2] / h, 0, -z[0] / h], y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    return this.box([-r, -r, 0, r, r, L], c, blink, { x, y, z, c: a }, skip);
  }
  // Una bombilla: el cubito y su halo.
  bulb(p, c, phase, s = 0.09, skip = 0) {
    const k = 1 + Math.min(0.99, Math.max(0.01, phase));
    this.cube(p, s, c, k, skip);
    this.gp.push(p[0] + this.o[0], p[1] + this.o[1], p[2] + this.o[2]); this.gc.push(c[0], c[1], c[2], k);
    return this;
  }
  // Ejes para box (su m): lo de delante (+z) mirando hacia el lado f (DIR_XZ).
  facing(f) { const [fx, fz] = DIR_XZ[f]; return { x: [fz, 0, -fx], y: [0, 1, 0], z: [fx, 0, fz], c: [0, 0, 0] }; }
  mesh(D) {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry(), F = (n, l, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(l, s));
    F('position', this.pos, 3); F('color', this.col, 3); F('decLit', this.lit, 3); if (this.swy.some((v) => v)) F('decSway', this.swy, 1); g.setIndex(this.idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, D.mat);
    if (this.gp.length) {
      const h = new THREE.BufferGeometry();
      h.setAttribute('position', new THREE.Float32BufferAttribute(this.gp, 3)); h.setAttribute('decGlow', new THREE.Float32BufferAttribute(this.gc, 4)); h.computeBoundingSphere();
      const p = new THREE.Points(h, D.glowMat); p.renderOrder = 3; m.add(p);
    }
    return m;
  }
}

// Un rayo del cielo: el de Del Revés (decor-enves.js) y el de las tormentas de lluvia (weather.js). Cae en (x, z), a d bloques de
// quien mira (con los ojos a la altura eye), a la altura ground (o en el suelo), y es de un color (0xrrggbb). who: de quién es; cada uno guarda sus materiales, que se
// apagan aparte (y sin rehacerlos en cada rayo, que daría un tirón).
class SkyBolt {
  constructor(D, who, x, z, eye, d, hex, ground) {
    const w = D.g.world, X = Math.floor(x), Z = Math.floor(z), P = new DecorPad(), all = D.boltMats || (D.boltMats = {});
    const y = ground !== undefined ? ground : X >= 0 && Z >= 0 && X < w.sx && Z < w.sz ? w.heightMap[Z * w.sx + X] + 1 : w.waterLevel;
    if (!all[who]) {
      const own = (m) => { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.transparent = true; return c; };
      all[who] = { core: own(D.skyMat), halo: own(D.skyGlow) };
    }
    this.D = D; this.t = 0; this.mats = all[who];
    // (Tan alto que, mirando al frente, no se le ve el arranque; y más grueso cuanto más lejos, para que no quede en un hilo.)
    this.build(P, Math.max(y, eye) - y + 60 + d * 1.1, Math.max(0.15, d * 0.0032), Math.min(4, Math.max(1.2, d * 0.04)), [16, 8, 0].map((b) => (hex >> b & 255) / 255));
    const m = this.mesh = P.mesh(D);
    this.mats.halo.size = d * 0.16; m.material = this.mats.core; m.children.forEach((q) => { q.material = this.mats.halo; }); m.position.set(x, y, z);
    D.g.scene.add(m); this.grow(0, 0);
  }
  // Cuánto ha bajado ya (0-1) y cuánto brilla.
  grow(k, light) {
    const m = this.mesh, q = Math.min(1, k);
    this.mats.core.opacity = this.mats.halo.opacity = Math.max(0, Math.min(1, light)); m.visible = light > 0;
    m.geometry.setDrawRange(0, Math.ceil(m.geometry.index.count / 36 * q) * 36);
    for (const h of m.children) h.geometry.setDrawRange(0, Math.ceil(h.geometry.attributes.position.count * q));
  }
  // De la altura H al suelo (0, 0, 0), con medio grueso r y tramos de fine bloques como mucho (de cerca, más cortos). Cada tramo se parte por la mitad y se desvía, una y otra vez, cada vez
  // menos: así es quebrado de lejos y de cerca. Del tronco salen ramas hacia abajo y, de ellas, otras más finas.
  build(P, H, r, fine, tint) {
    const R = Math.random, segs = [];
    const limb = (a, b, wide, t0, depth) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      let pts = [a, b];
      for (let step = len, off = len * (depth ? 0.24 : 0.17); step > fine; step /= 2, off *= 0.56) {
        const q = [pts[0]];
        for (let i = 1; i < pts.length; i++) { const u = pts[i - 1], v = pts[i]; q.push([(u[0] + v[0]) / 2 + (R() - 0.5) * off, (u[1] + v[1]) / 2 + (R() - 0.5) * off * 0.5, (u[2] + v[2]) / 2 + (R() - 0.5) * off], v); }
        pts = q;
      }
      const n = pts.length - 1;
      for (let i = 0; i < n; i++) {
        const f = i / n, t = t0 + f * len / H, u = pts[i];
        segs.push({ a: u, b: pts[i + 1], r: wide * (depth ? 1 - 0.75 * f : 1 - 0.3 * f), t, depth, i });
        if (depth > 1 || f < 0.06 || f > 0.8 || R() > (depth ? 0.12 : 0.17) * Math.max(0.5, fine / 4)) continue;
        const L = Math.min(len * (depth ? 0.5 : 0.36) * (0.35 + 0.65 * R()), u[1] * 0.9), g = R() * Math.PI * 2, s = 0.5 + 0.9 * R(), h = L / Math.hypot(s, 1);
        if (L > 6) limb(u, [u[0] + Math.cos(g) * s * h, u[1] - h, u[2] + Math.sin(g) * s * h], wide * (depth ? 0.5 : 0.55), t, depth + 1);
      }
    };
    limb([(R() - 0.5) * H * 0.35, H, (R() - 0.5) * H * 0.35], [0, 0, 0], r, 0, 0);
    // (En el orden en que baja, para irlo descubriendo. El tronco, casi blanco; las ramas, cada vez más de su color.)
    const cols = [0.25, 0.77, 1].map((k) => tint.map((v) => 1 + (v - 1) * k));
    for (const s of segs.sort((p, q) => p.t - q.t)) {
      P.bar(s.a, s.b, s.r, cols[s.depth], 1);
      if (s.i % 2 === 0) { const k = [0.5, 0.2, 0.1][s.depth]; P.gp.push(...s.a); P.gc.push(...tint.map((v) => v * k), 1); }
    }
  }
  remove() { this.D.g.scene.remove(this.mesh); this.D.free(this.mesh); }
}

// ---------- Navidad ----------
const XMAS = {
  colors: [[1, 0.16, 0.12], [1, 0.75, 0.15], [0.2, 0.95, 0.3], [0.25, 0.5, 1], [1, 0.4, 0.85]],
  warm: [1, 0.82, 0.45], red: [0.78, 0.07, 0.08], white: [0.95, 0.95, 0.97], gold: [0.95, 0.72, 0.2], green: [0.1, 0.36, 0.14], dark: [0.07, 0.1, 0.08], brown: [0.36, 0.23, 0.13],

  // (Por partes: cada yield es un sitio donde se puede dejar para el fotograma siguiente.)
  *tile(D, P, cx, cz) {
    const w = D.g.world, x1 = Math.min(w.sx, cx + DECOR_CFG.tile), z1 = Math.min(w.sz, cz + DECOR_CFG.tile);
    for (let z = cz; z < z1; z++, yield) for (let x = cx; x < x1; x++) {
      const y = D.top(x, z);
      if (y < 1) continue;
      const kind = D.kinds[w.get(x, y, z)];
      if (kind === DK.BUILT) { this.eaves(D, P, x, y, z); if (this.inside(D, P, x, y, z)) yield; }
      else if (kind === DK.EVERGREEN || kind === DK.LEAF) { if (this.tree(D, P, x, y, z)) yield; }
      else if (kind === DK.GROUND && D.hash(x, 5, z) < 0.0014) this.snowman(D, P, x, y, z);
      for (let q = y; q > 0; q--) if (D.kinds[w.get(x, q, z)] === DK.DOOR) this.wreathDoor(D, P, x, q, z);
    }
  },

  // Bombillas de colores en el borde de los tejados (y de los muros): donde al lado hay una caída de dos bloques o más.
  eaves(D, P, x, y, z) {
    const w = D.g.world;
    for (let d = 0; d < 4; d++) {
      const [dx, dz] = DIR_XZ[d];
      if (!D.edge(x, z, d, y)) continue;
      // (Un farol o un poste suelto no es un tejado: el borde tiene que seguir por un lado.)
      const near = [1, -1].some((s) => { const X = x + dz * s, Z = z + dx * s; for (let q = y + 1; q >= y - 1; q--) if (D.kinds[w.get(X, q, Z)] === DK.BUILT && D.top(X, Z) === q) return D.edge(X, Z, d, q); return false; });
      if (!near) continue;
      const h = D.profile(x, y, z, d);
      if (!h) continue;
      D.light(P, x + dx, y, z + dz); P.at(x, y, z);
      const at = (u, v) => [dx ? (dx > 0 ? 1.035 : -0.035) : u, v, dz ? (dz > 0 ? 1.035 : -0.035) : u];
      const N = DECOR_CFG.bulbs, H = (u) => Math.max(0.1, h(u) - 0.07), pts = [[0.001, H(0.001)]];
      for (let i = 0; i < N; i++) pts.push([(i + 0.5) / N, H((i + 0.5) / N) - 0.03]);
      pts.push([0.999, H(0.999)]);
      for (let i = 1; i < pts.length; i++) P.bar(at(...pts[i - 1]), at(...pts[i]), 0.012, this.dark, 0, 0b110100);   // (ni las puntas ni la de arriba)
      const back = [0b010000, 0b000010, 0b100000, 0b000001][d];   // (la cara que da a la pared)
      for (let i = 1; i <= N; i++) { const n = (dx ? z : x) * N + i; P.bulb(at(pts[i][0], pts[i][1] - 0.06), this.colors[((n % this.colors.length) + this.colors.length) % this.colors.length], ((n * 0.37) % 1 + 1) % 1, 0.09, back | 0b000100); }
    }
  },

  // Árboles, desde lo alto de su tronco. Los abetos (y demás de hoja perenne): espumillón, bolas, luces, estrella y regalos;
  // los de hoja caduca que hay junto a las casas, solo lucecitas blancas.
  tree(D, P, x, y, z) {
    const w = D.g.world, K = (a, b, c) => D.kinds[w.get(a, b, c)], ever = K(x, y, z) === DK.EVERGREEN;
    let t = y;
    while (t > y - 5 && K(x, t, z) !== DK.LOG) t--;
    if (K(x, t, z) !== DK.LOG || K(x - 1, t, z) === DK.LOG || K(x, t, z - 1) === DK.LOG) return;
    let base = t;
    while (K(x, base - 1, z) === DK.LOG) base--;
    if (y - base < 3) return;
    const home = D.nearBuilt(x, z, DECOR_CFG.village);
    // (En un bosque pegado a las casas, solo uno de cada tres: todos sería demasiado.)
    if (!home ? !ever || D.hash(x, 1, z) > DECOR_CFG.wildTrees : D.hash(x, 1, z) > 0.33 && D.crowd(x, z)) return;
    const leaf = ever ? DK.EVERGREEN : DK.LEAF, R = 4;
    for (let b = base; b <= y; b++) for (let c = z - R; c <= z + R; c++) for (let a = x - R; a <= x + R; a++) {
      if (K(a, b, c) !== leaf) continue;
      for (let d = 0; d < 4; d++) {
        const [dx, dz] = DIR_XZ[d], A = a + dx, C = c + dz;
        if (w.get(A, b, C) !== B.AIR) continue;
        const r = D.hash(a * 4 + d, b, c), r2 = D.hash(a, b * 4 + d, c);
        if (P.seen.has(a + ',' + b + ',' + c + ',' + d)) continue;
        P.seen.add(a + ',' + b + ',' + c + ',' + d);
        D.light(P, A, b, C); P.at(a, b, c);
        const at = (u, v, out) => [dx ? (dx > 0 ? 1 + out : -out) : u, v, dz ? (dz > 0 ? 1 + out : -out) : u];
        if (!ever) { if (r < 0.45) P.bulb(at(0.2 + 0.6 * r2, 0.2 + 1.3 * r, 0.05), this.warm, r2, 0.08); continue; }
        if ((b - base) % 2 === 0) for (let i = 0; i < 2; i++) P.bar(at(i / 2, 0.64 - i * 0.14, 0.05), at((i + 1) / 2, 0.5 + i * 0.14, 0.05), 0.035, this.gold, 0, 0b110000);
        P.bulb(at(0.2 + 0.25 * r, 0.8 - 0.25 * r2, 0.05), this.colors[(r * 50 | 0) % 5], r2);
        if (r2 < 0.55) P.bulb(at(0.6 + 0.25 * r2, 0.25 + 0.2 * r, 0.05), this.colors[(r2 * 50 | 0) % 5], r);
        else { const s = [this.red, this.gold, [0.2, 0.35, 0.8], this.white][(r * 40 | 0) % 4]; P.cube(at(0.7, 0.26, 0.1), 0.2, s); P.cube(at(0.7, 0.38, 0.1), 0.06, this.gold); }
      }
    }
    if (!ever) return true;
    // La estrella, y su halo.
    P.at(x + 0.5, y + 1.45, z + 0.5);
    const g = [1, 0.85, 0.3];
    P.box([-0.03, -0.45, -0.03, 0.03, 0, 0.03], this.gold);
    for (const q of [0, 1]) for (let i = 0; i < 5; i++) { const a = Math.PI / 2 + i * Math.PI * 0.4, e = Math.cos(a) * 0.4, f = Math.sin(a) * 0.4; P.bar([0, 0, 0], q ? [0, f, e] : [e, f, 0], 0.05, g, 1); }
    for (let i = 0; i < 3; i++) { P.gp.push(x + 0.5, y + 1.45, z + 0.5); P.gc.push(1, 0.8, 0.3, 1); }
    if (home) this.gifts(D, P, x, base, z);
    return true;
  },

  // Regalos alrededor del tronco, en el suelo.
  gifts(D, P, x, base, z) {
    const w = D.g.world;
    for (let c = z - 2; c <= z + 2; c++) for (let a = x - 2; a <= x + 2; a++) {
      const r = D.hash(a, 9, c), r2 = D.hash(a, 10, c);
      if (r > 0.4 || (a === x && c === z)) continue;
      let b = base + 1;
      while (b > base - 2 && !BLOCKS[w.get(a, b - 1, c)].opaque) b--;
      if (w.get(a, b, c) !== B.AIR || !BLOCKS[w.get(a, b - 1, c)].opaque) continue;
      const s = 0.18 + 0.3 * r, h = 0.25 + 0.3 * r2, col = [this.red, [0.12, 0.45, 0.2], [0.2, 0.35, 0.8], this.white, [0.55, 0.2, 0.6]][(r2 * 50 | 0) % 5], tie = col === this.white ? this.red : this.gold;
      D.light(P, a, b, c); P.at(a + 0.5, b, c + 0.5);
      P.box([-s, 0, -s, s, h, s], col); P.box([-s - 0.01, 0, -0.045, s + 0.01, h + 0.012, 0.045], tie); P.box([-0.045, 0, -s - 0.01, 0.045, h + 0.016, s + 0.01], tie);
      P.box([-0.13, h, -0.035, -0.02, h + 0.1, 0.035], tie); P.box([0.02, h, -0.035, 0.13, h + 0.1, 0.035], tie);
    }
  },

  // Una corona de ramas con bayas y lazo. right: hacia dónde va su ancho; out: hacia dónde mira. s: el tamaño.
  wreath(P, c, right, out, s = 1) {
    const at = (u, v, o) => [c[0] + right[0] * u * s + out[0] * o, c[1] + v * s, c[2] + right[2] * u * s + out[2] * o], N = 12;
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2, u = Math.cos(a) * 0.27, v = Math.sin(a) * 0.27;
      P.cube(at(u, v, 0.05 + (i % 2) * 0.012), 0.17 * s, i % 2 ? this.green : [0.14, 0.45, 0.19]);
      if (i % 3 === 0) P.cube(at(u, v, 0.05 + 0.1 * s), 0.07 * s, this.red);
    }
    for (const k of [-1, 1]) { P.cube(at(k * 0.1, -0.27, 0.05 + 0.1 * s), 0.13 * s, this.red); P.cube(at(k * 0.06, -0.4, 0.05 + 0.08 * s), 0.09 * s, this.red); }
    P.cube(at(0, -0.27, 0.05 + 0.12 * s), 0.09 * s, this.gold);
  },

  // Corona en las puertas que dan a la calle (cerradas), por fuera.
  wreathDoor(D, P, x, y, z) {
    const s = D.doorSpot(x, y, z);
    if (!s) return;
    const { dx, dz, off } = s;
    D.light(P, x + dx, y, z + dz); P.at(x + 0.5, y, z + 0.5);
    this.wreath(P, [dx * off, 0.42, dz * off], [dz, 0, -dx], [dx, 0, dz]);
  },

  // Muñecos de nieve, de cuando en cuando, en lo llano y cerca de las casas.
  snowman(D, P, x, y, z) {
    const w = D.g.world;
    for (let c = z - 1; c <= z + 1; c++) for (let a = x - 1; a <= x + 1; a++) if (D.top(a, c) !== y || D.kinds[w.get(a, y, c)] !== DK.GROUND) return;
    for (let b = 1; b <= 3; b++) if (BLOCKS[w.get(x, y + b, z)].solid || BLOCKS[w.get(x, y + b, z)].liquid) return;
    if (!D.nearBuilt(x, z, 16)) return;
    D.light(P, x, y + 1, z); P.at(x + 0.5, y + 1, z + 0.5);
    const [fx, fz] = DIR_XZ[D.hash(x, 6, z) * 4 | 0], at = (r, u, f) => [fz * r + fx * f, u, -fx * r + fz * f], black = [0.08, 0.08, 0.1];
    P.box([-0.45, 0, -0.45, 0.45, 0.72, 0.45], this.white); P.box([-0.34, 0.72, -0.34, 0.34, 1.25, 0.34], this.white); P.box([-0.25, 1.25, -0.25, 0.25, 1.72, 0.25], this.white);
    P.box([-0.29, 1.2, -0.29, 0.29, 1.32, 0.29], this.red); P.box([-0.33, 1.7, -0.33, 0.33, 1.75, 0.33], black); P.box([-0.21, 1.75, -0.21, 0.21, 2.08, 0.21], black); P.box([-0.22, 1.76, -0.22, 0.22, 1.84, 0.22], this.red);
    for (const k of [-1, 1]) { P.cube(at(k * 0.11, 1.56, 0.25), 0.06, black); P.bar(at(k * 0.32, 1.05, 0), at(k * 0.8, 1.35, 0.08), 0.025, this.brown); }
    P.bar(at(0, 1.47, 0.22), at(0, 1.45, 0.5), 0.035, [1, 0.45, 0.08]);
    for (const h of [0.85, 1.0, 1.14]) P.cube(at(0, h, 0.34), 0.06, black);
    P.bar(at(0.16, 1.25, 0.33), at(0.16, 0.88, 0.37), 0.05, this.red);
  },

  // Dentro de los edificios: guirnaldas de abeto con luces donde la pared llega al techo, estrellas y bolas que cuelgan,
  // coronas y calcetines a la altura de los ojos, regalos junto a las paredes y un arbolito en algunos rincones.
  inside(D, P, x, top, z) {
    return D.rooms(P, x, top, z, (y, R) => {
      const h = D.hash(x * 3, y, z * 3);
      for (const d of R.walls) {
        const at = R.at(d), [dx, dz] = DIR_XZ[d], r = D.hash(x * 4 + d, y, z);
        P.at(x, y, z);
        if (R.ceil) {
          const v = (u) => 0.9 - 0.2 * Math.sin(u * Math.PI);
          for (let i = 0; i < 4; i++) { P.bar(at(i / 4, v(i / 4), 0.07), at((i + 1) / 4, v((i + 1) / 4), 0.07), 0.05, i % 2 ? this.green : [0.14, 0.45, 0.19], 0, 0b110000); }
          for (let i = 0; i < 3; i++) { const u = (i + 0.5) / 3, n = (dx ? z : x) * 3 + i; P.bulb(at(u, v(u) - 0.07, 0.13), this.colors[((n % 5) + 5) % 5], (((n * 0.37) % 1) + 1) % 1, 0.08); }
        }
        if (R.eye && r < 0.1) this.wreath(P, at(0.5, 0.5, 0), [dz, 0, -dx], [-dx, 0, -dz]);
        else if (R.eye && r < 0.24) {
          const c = [this.red, this.green, [0.2, 0.35, 0.8]][(r * 300 | 0) % 3], m = P.facing((d + 2) % 4), g = (q, k) => P.box(q, k, 0, m);
          P.at(x + 0.5 + dx * 0.5, y, z + 0.5 + dz * 0.5);   // (un calcetín)
          g([-0.12, 0.1, 0.02, 0.1, 0.5, 0.14], c); g([-0.12, 0.02, 0.02, 0.24, 0.2, 0.14], c); g([-0.15, 0.5, 0.01, 0.13, 0.62, 0.16], this.white); g([0.18, 0.02, 0.015, 0.27, 0.14, 0.145], this.white);
        }
      }
      P.at(x + 0.5, y, z + 0.5);
      if (R.ceil && !R.walls.length && h < 0.12) {
        const l = 0.3 + 2 * h;
        P.bar([0, 1 - l, 0], [0, 1, 0], 0.008, this.gold);
        if (h < 0.05) for (let i = 0; i < 5; i++) { const a = Math.PI / 2 + i * Math.PI * 0.4; P.bar([0, 1 - l, 0], [Math.cos(a) * 0.2, 1 - l + Math.sin(a) * 0.2, 0], 0.03, [1, 0.85, 0.3], 1); }
        else { P.cube([0, 1 - l - 0.08, 0], 0.17, [this.red, this.gold, this.white][(h * 500 | 0) % 3]); P.cube([0, 1 - l + 0.02, 0], 0.06, this.gold); }
      }
      if (!R.floor || R.door) return;
      if (R.corner && R.tall && h < 0.4) this.smallTree(P, h);
      else if (R.walls.length && h < 0.2) for (let i = 0; i < 1 + (h * 100 | 0) % 2; i++) {
        const s = 0.13 + 0.4 * h, q = i ? -0.22 : 0.18, H = 0.2 + 0.6 * h, c = [this.red, [0.12, 0.45, 0.2], [0.2, 0.35, 0.8], [0.55, 0.2, 0.6]][((h * 200 | 0) + i) % 4];
        P.box([q - s, 0, -q - s, q + s, H, -q + s], c); P.box([q - s - 0.01, 0, -q - 0.035, q + s + 0.01, H + 0.012, -q + 0.035], this.gold); P.box([q - 0.035, 0, -q - s - 0.01, q + 0.035, H + 0.016, -q + s + 0.01], this.gold);
      }
    });
  },

  // Un arbolito de casa, de menos de dos bloques, con sus luces, su estrella y dos regalos.
  smallTree(P, h) {
    P.box([-0.16, 0, -0.16, 0.16, 0.22, 0.16], this.red); P.box([-0.05, 0.22, -0.05, 0.05, 0.35, 0.05], this.brown);
    for (let i = 0; i < 5; i++) {
      const r = 0.43 - i * 0.08, y = 0.35 + i * 0.25;
      P.box([-r, y, -r, r, y + 0.26, r], i % 2 ? this.green : [0.12, 0.41, 0.17]);
      for (let k = 0; k < 4; k++) { const [a, b] = DIR_XZ[k], t = (((i * 3 + k * 5) * 0.31 + h) % 1 - 0.5) * r * 1.3; P.bulb([a * (r + 0.02) + b * t, y + 0.12, b * (r + 0.02) + a * t], this.colors[(i + k) % 5], (i * 0.23 + k * 0.31) % 1, 0.07); }
    }
    for (let i = 0; i < 5; i++) { const a = Math.PI / 2 + i * Math.PI * 0.4; for (const q of [0, 1]) P.bar([0, 1.74, 0], q ? [0, 1.74 + Math.sin(a) * 0.15, Math.cos(a) * 0.15] : [Math.cos(a) * 0.15, 1.74 + Math.sin(a) * 0.15, 0], 0.025, [1, 0.85, 0.3], 1); }
  },

  // Gorro de Papá Noel.
  hat(P) {
    P.box([-0.26, -0.05, -0.26, 0.26, 0.07, 0.26], this.white); P.box([-0.22, 0.07, -0.22, 0.22, 0.2, 0.22], this.red);
    P.box([-0.15, 0.2, -0.13, 0.16, 0.32, 0.17], this.red); P.box([-0.06, 0.3, -0.05, 0.17, 0.41, 0.19], this.red); P.box([0.1, 0.24, 0.06, 0.24, 0.36, 0.22], this.red); P.cube([0.24, 0.2, 0.16], 0.13, this.white);
  },

  // Trenes y tranvía: bombillas bajo el techo de los coches y una corona delante de las locomotoras. front(y): la z del morro.
  train(P, S, kind, front) {
    if (/^(tranvia|automotor|coche|cerrado)$/.test(kind)) for (const s of [-1, 1]) {
      const n = Math.round((S.L - 1) / 0.42), X = s * (S.W / 2 + 0.09), Z = (i) => -(S.L - 1) / 2 + (S.L - 1) * i / n;
      for (let i = 0; i < n; i++) P.bar([X, 2.98 - (i % 2) * 0.07, Z(i)], [X, 2.98 - ((i + 1) % 2) * 0.07, Z(i + 1)], 0.012, this.dark);
      for (let i = 0; i <= n; i++) P.bulb([X, 2.92 - (i % 2) * 0.07, Z(i)], this.colors[i % this.colors.length], (i * 0.37) % 1);
    }
    if (!S.force) return;
    const y = kind === 'vapor' ? 1.95 : 1.5;
    this.wreath(P, [0, y, front(y)], [1, 0, 0], [0, 0, 1], 1.15);
    if (S.both) this.wreath(P, [0, y, -front(y)], [-1, 0, 0], [0, 0, -1], 1.15);
  },

  // El trineo, de noche, por el cielo: cuatro parejas de renos y Papá Noel. Va hacia -z.
  sky: { every: 150, first: 25, time: 34, sound: 'sleighBells', build: (P) => XMAS.sleigh(P, {}) },
  // glow: brilla solo (1) o le da la luz (0); pairs: parejas de renos; santa: con él (y su estela) o vacío, para conducirlo
  // (sleigh.js), con bombillas en el borde; flip: la otra postura del galope.
  sleigh(P, { glow: G = 1, pairs = 4, santa = true, flip = 0 }) {
    const X = XMAS, fur = [0.5, 0.34, 0.2], B2 = (b, c) => P.box(b, c.map((v) => v * 0.85), G);
    const back = santa ? 2 : 1.7;   // (conduciéndolo, más bajo: que no tape la vista)
    B2([-0.9, 0.5, 0, 0.9, 1.1, 3], X.red); B2([-0.9, 1.1, 2.4, 0.9, back, 3], X.red); if (!santa) B2([-0.94, back, 2.36, 0.94, back + 0.1, 3.04], X.gold); B2([-0.95, 1.05, -0.05, 0.95, 1.2, 0.1], X.gold);
    for (const s of [-1, 1]) { B2([s * 0.75 - 0.06, 0, -0.9, s * 0.75 + 0.06, 0.12, 3.2], X.gold); for (const z of [0.4, 2.4]) B2([s * 0.75 - 0.05, 0.1, z, s * 0.75 + 0.05, 0.5, z + 0.1], X.gold); }
    if (santa) { B2([-0.4, 1.1, 0.7, 0.4, 2, 1.3], X.red); B2([-0.28, 2, 0.72, 0.28, 2.5, 1.25], [0.9, 0.7, 0.58]); B2([-0.3, 1.8, 0.6, 0.3, 2.2, 0.75], X.white); B2([-0.32, 2.5, 0.68, 0.32, 2.62, 1.3], X.white); B2([-0.22, 2.62, 0.78, 0.22, 2.95, 1.25], X.red); }
    B2([-0.7, 1.1, 1.5, 0.7, santa ? 2.3 : 1.85, 2.4], [0.45, 0.3, 0.16]);
    for (let i = 0; i < pairs; i++) for (const s of [-1, 1]) {
      const z = -3 - i * 2.2, x = s * 0.62;
      B2([x - 0.25, 0.8, z, x + 0.25, 1.35, z + 1.3], fur); B2([x - 0.13, 1.25, z - 0.25, x + 0.13, 1.8, z + 0.05], fur); B2([x - 0.16, 1.6, z - 0.6, x + 0.16, 1.95, z], fur);
      for (const q of [-1, 1]) { P.bar([x + q * 0.1, 1.95, z - 0.12], [x + q * 0.38, 2.45, z], 0.04, [0.75, 0.62, 0.42], G); P.bar([x + q * 0.27, 2.25, z - 0.06], [x + q * 0.22, 2.55, z - 0.3], 0.035, [0.75, 0.62, 0.42], G); }
      for (const [q, k] of [[-0.18, (i + flip) % 2 ? -0.35 : 0.3], [0.18, (i + flip) % 2 ? 0.3 : -0.35]]) { P.bar([x + q, 0.85, z + 0.15], [x + q, 0.2, z + 0.15 - k], 0.06, fur, G); P.bar([x + q, 0.85, z + 1.15], [x + q, 0.2, z + 1.15 + k], 0.06, fur, G); }
      B2([x - 0.27, 0.78, z + 0.45, x + 0.27, 1.37, z + 0.58], X.red);
      if (i === pairs - 1 && s < 0) { P.cube([x, 1.72, z - 0.64], 0.16, [1, 0.1, 0.1], 1); for (let k = 0; k < 6; k++) { P.gp.push(x, 1.72, z - 0.7); P.gc.push(1, 0.1, 0.05, 1); } }
    }
    for (const s of [-1, 1]) P.bar([s * 0.3, 1.2, 0.1], [s * 0.3, 1.2, -2.8 - (pairs - 1) * 2.2], 0.025, X.gold, G);
    if (!santa) for (const s of [-1, 1]) for (let i = 0; i < 8; i++) P.bulb([s * 0.94, 1.12, 0.15 + i * 0.39], X.colors[i % 5], (i * 0.37) % 1);
    if (santa) for (let i = 0; i < 26; i++) P.bulb([Math.sin(i * 2.4) * 0.9, 0.6 + Math.cos(i * 1.7) * 0.5, 3.4 + i * 0.55], X.warm, (i * 0.31) % 1, 0.07);
  },
};

const DECOR_MODES = {
  ninguna: { name: 'Ninguna' },
  navidad: { name: 'Navidad', icon: '🎄', season: 'invierno', leaves: 1,
    about: 'Luces en los tejados, abetos con estrella y regalos, coronas en las puertas, muñecos de nieve, trenes adornados y un trineo que puedes pilotar para lanzar regalos. Con nieve de invierno.',
    tile: (D, P, x, z) => XMAS.tile(D, P, x, z), hat: (P) => XMAS.hat(P), train: (P, S, k, f) => XMAS.train(P, S, k, f), sky: XMAS.sky, ride: 'Trineo' },
};

// Lo que le importa a la decoración de cada bloque.
const DK = { NONE: 0, GROUND: 1, LOG: 2, LEAF: 3, EVERGREEN: 4, DOOR: 5, BUILT: 6 };

class Decor {
  // El modo de un mundo (time.decor), o null si no hay.
  static mode(time) { const k = time && time.decor; return k && k !== 'ninguna' && Object.prototype.hasOwnProperty.call(DECOR_MODES, k) ? DECOR_MODES[k] : null; }

  constructor(game) {
    this.g = game; this.tiles = new Map(); this.dirty = new Map(); this.extra = new Map(); this.sleigh = null; this.scanT = 0; this.near = new Map();
    const U = game.lightUniforms;
    // Material de los adornos: el color de cada vértice por la luz del cielo o la de los bloques; los que brillan, sin ella.
    this.mat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const patch = (glow) => (sh) => {
      sh.uniforms.uSkyLight = U.uSkyLight; sh.uniforms.uTime = U.uTime; sh.uniforms.uGlowK = this.glowK;
      const beat = 'float decBeat(float p) { return p > 1.0 ? 0.45 + 0.55 * smoothstep(-0.5, 0.5, sin(uTime * 2.2 + fract(p) * 6.2832)) : 1.0; }\n';
      sh.vertexShader = 'uniform vec3 uSkyLight;\nuniform float uTime;\nuniform float uGlowK;\n' + (glow ? 'attribute vec4 decGlow;\nvarying vec3 vGlow;\n' : 'attribute vec3 decLit;\nattribute float decSway;\nvarying vec3 vLit;\n') + beat
        + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (glow ? '  vGlow = decGlow.rgb * decBeat(decGlow.a) * uGlowK;' : '  transformed.xz += decSway * vec2(sin(uTime * 1.1 + position.x * 0.35 + position.y * 0.5), cos(uTime * 0.9 + position.z * 0.35 + position.y * 0.4));\n  vLit = decLit.z > 0.0 ? vec3(decBeat(decLit.z)) : max(max(uSkyLight * decLit.x, vec3(decLit.y)), vec3(0.03));'));
      sh.fragmentShader = (glow ? 'varying vec3 vGlow;\n' : 'varying vec3 vLit;\n') + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + (glow ? '  diffuseColor.rgb *= vGlow;' : '  diffuseColor.rgb *= vLit;'));
    };
    this.glowK = { value: 0.5 };
    this.mat.onBeforeCompile = patch(false); this.mat.customProgramCacheKey = () => 'mcrf-adorno';
    this.glowMat = new THREE.PointsMaterial({ map: game.glows[0].material.map, size: 0.75, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.glowMat.onBeforeCompile = patch(true); this.glowMat.customProgramCacheKey = () => 'mcrf-adorno-halo';
    // El del cielo: sin niebla (va lejos).
    this.skyMat = this.mat.clone(); this.skyMat.fog = false; this.skyMat.onBeforeCompile = patch(false); this.skyMat.customProgramCacheKey = () => 'mcrf-adorno-cielo';
    this.skyGlow = this.glowMat.clone(); this.skyGlow.fog = false; this.skyGlow.size = 2.4; this.skyGlow.onBeforeCompile = patch(true); this.skyGlow.customProgramCacheKey = () => 'mcrf-adorno-halo-cielo';
  }

  // De qué tipo es cada bloque.
  get kinds() {
    if (this.kindList && this.kindCount === BLOCKS.length) return this.kindList;
    const K = new Uint8Array(MAX_BLOCK_IDS), ground = /^(Hierba|Tierra|Arena|Grava|Nieve|Hielo|Podzol|Micelio|Barro|Bloque de nieve|Bloque de hierba|Césped)/;
    const wild = /^(Piedra$|Roca madre|Pizarra profunda$|Mena|Mineral|Arcilla|Granito$|Diorita$|Andesita$|Toba$|Calcita$|Basalto$|Cactus|Caña|Calabaza|Sandía|Bambú|Seta|Champiñón|Musgo|Obsidiana$|Magma|TNT)/;
    BLOCKS.forEach((d, id) => {
      if (!d || d.liquid) return;
      const n = d.name || '';
      if (d.door) { if (d.door.upper && !d.door.open) K[id] = DK.DOOR; return; }
      if (/^Hojas\b/.test(n)) K[id] = /abeto|pino|ciprés|tejo|conífer/i.test(n) ? DK.EVERGREEN : DK.LEAF;
      else if (/^(Tronco|Leño)\b/.test(n)) K[id] = DK.LOG;
      else if (id === B.GRASS || id === B.DIRT || id === B.SNOW || ground.test(n)) K[id] = d.solid ? DK.GROUND : DK.NONE;
      else if (d.solid && !d.plant && !d.sapling && id !== B.BEDROCK && !wild.test(n) && !/\bsetos?\b/i.test(n) && !/_ORE$/.test(n)) K[id] = DK.BUILT;
    });
    this.kindCount = BLOCKS.length;
    return (this.kindList = K);
  }

  hash(x, y, z) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

  // Lo más alto de la columna (sin plantas, agua ni aire); -1 si nada.
  top(x, z) {
    const w = this.g.world;
    if (x < 0 || z < 0 || x >= w.sx || z >= w.sz) return -1;
    let y = Math.max(w.heightMap[z * w.sx + x], w.rainTop(x, z));
    while (y >= 0 && !this.kinds[w.get(x, y, z)]) y--;
    return y;
  }

  // ¿Por el lado d de (x, y, z), lo más alto de su columna, hay una caída de dos bloques o más?
  edge(x, z, d, y) {
    const [dx, dz] = DIR_XZ[d], X = x + dx, Z = z + dz, w = this.g.world;
    return w.inBounds(X, y, Z) && this.top(X, Z) <= y - 2 && !BLOCKS[w.get(X, y, Z)].solid && !BLOCKS[w.get(X, y, Z)].liquid;
  }

  // El perfil del bloque (x, y, z) visto por el lado d: h(u), hasta qué altura llega en cada punto. null si no llega al borde.
  profile(x, y, z, d) {
    const w = this.g.world, id = w.get(x, y, z), [dx, dz] = DIR_XZ[d], boxes = (w.shapeBoxes(x, y, z, id) || FULL_BOX).filter((q) => !q.m), a = dx ? 0 : 2, u = dx ? 2 : 0;
    const out = boxes.map((q) => q.b).filter((b) => (dx + dz > 0 ? b[a + 3] > 0.93 : b[a] < 0.07));
    const h = (t) => { let m = 0; for (const b of out) if (b[u] <= t + 1e-3 && b[u + 3] >= t - 1e-3) m = Math.max(m, Math.min(1, b[4])); return m; };
    return [0.05, 0.3, 0.5, 0.7, 0.95].every((t) => h(t) > 0.1) ? h : null;
  }

  // La puerta cerrada cuya mitad de arriba está en (x, y, z), si da a la calle: el lado de fuera (f; dx, dz) y a qué distancia
  // del centro de la celda queda por ahí la hoja (off). null si no da a la calle.
  doorSpot(x, y, z) {
    const w = this.g.world, d = BLOCKS[w.get(x, y, z)].door, e = (d.facing + 2) % 4;
    const open = (f) => { const [dx, dz] = DIR_XZ[f]; for (let n = 1; n <= 3; n++) { const X = x + dx * n, Z = z + dz * n; if (BLOCKS[w.get(X, y, Z)].opaque) return 9; if (w.isLit(X, y, Z)) return n; } return 9; };
    const a = open(e), b = open((e + 2) % 4), f = a <= b ? e : (e + 2) % 4, [dx, dz] = DIR_XZ[f];
    if (Math.min(a, b) > 3 || BLOCKS[w.get(x + dx, y, z + dz)].solid) return null;
    return { f, dx, dz, off: f === e ? 0.5 : DOOR_T - 0.5 };   // (la hoja va pegada al lado e)
  }

  // ¿Hay algo construido a menos de r bloques? (Por zonas de 4 x 4, que se recuerdan.)
  nearBuilt(x, z, r) {
    const key = (x >> 2) + ',' + (z >> 2) + ',' + r;
    if (this.near.has(key)) return this.near.get(key);
    const w = this.g.world, X = (x >> 2) * 4 + 2, Z = (z >> 2) * 4 + 2;
    let n = 0;
    for (let c = Z - r; c <= Z + r && n < 6; c += 2) for (let a = X - r; a <= X + r; a += 2) { const y = this.top(a, c); if (y > 0 && this.kinds[w.get(a, y, c)] === DK.BUILT) n++; }
    this.near.set(key, n >= 6);
    return n >= 6;
  }

  // ¿Es un bosque? (Más de dos troncos de otros árboles a 8 bloques o menos.)
  crowd(x, z) {
    const w = this.g.world, K = this.kinds;
    let n = 0;
    for (let c = z - 8; c <= z + 8; c++) for (let a = x - 8; a <= x + 8; a++) { if (a === x && c === z) continue; const y = this.top(a, c), k = y > 0 ? K[w.get(a, y, c)] : 0; if (k !== DK.EVERGREEN && k !== DK.LEAF) continue; for (let q = y - 1; q > y - 4; q--) if (K[w.get(a, q, c)] === DK.LOG) { if (++n > 2) return true; break; } }
    return false;
  }

  // La luz de los adornos que se pongan ahora: la de la celda (x, y, z).
  light(P, x, y, z) { const w = this.g.world; P.sky = w.isLit(x, y, z) ? 1 : SHADOW; const l = w.lightAt(x, y, z); P.block = l ? BLOCK_BRIGHT[l] : 0; }

  // Recorre por dentro la columna (x, z) de un edificio, de lo más alto (top) hasta el suelo, y llama a fn(y, R) en cada celda
  // libre que no ve el cielo: R.walls (los lados con pared maciza), ceil y floor (techo y suelo macizos), eye (a la altura de
  // los ojos), corner (rincón), tall (caben dos bloques), door (hay una puerta al lado) y at(d) (de un punto de la pared d,
  // (u a lo ancho, v a lo alto, o hacia dentro), a la celda). true si ha puesto algo.
  rooms(P, x, top, z, fn) {
    const w = this.g.world, full = (a, b, c) => BLOCKS[w.get(a, b, c)].opaque, free = (b) => w.get(x, b, z) === B.AIR, n = P.idx.length;
    if (P.pos.length > 900000) return false;   // (un rascacielos: hasta aquí)
    const at = (d) => { const [dx, dz] = DIR_XZ[d]; return (u, v, o = 0.05) => [dx ? (dx > 0 ? 1 - o : o) : u, v, dz ? (dz > 0 ? 1 - o : o) : u]; };
    for (let y = top - 1; y > 0 && y > top - 64; y--) {
      const id = w.get(x, y, z);
      if (this.kinds[id] === DK.GROUND) break;
      if (id !== B.AIR || w.isLit(x, y, z)) continue;
      const walls = [0, 1, 2, 3].filter((d) => full(x + DIR_XZ[d][0], y, z + DIR_XZ[d][1])), floor = full(x, y - 1, z);
      this.light(P, x, y, z); P.at(x, y, z);
      fn(y, { walls, floor, at, ceil: full(x, y + 1, z), eye: !floor && free(y - 1) && full(x, y - 2, z), tall: free(y + 1),
        corner: walls.some((d) => walls.includes((d + 1) % 4)), door: DIR_XZ.some(([a, b]) => BLOCKS[w.get(x + a, y, z + b)].door) });
    }
    return P.idx.length > n;
  }

  // ---------- Los cuadros ----------
  drop(key) { const t = this.tiles.get(key); if (t && t.mesh) { this.g.scene.remove(t.mesh); this.free(t.mesh); } this.tiles.delete(key); }
  free(m) { m.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }

  // Quita todos los adornos (los cuadros, los gorros, los de los trenes y el trineo).
  clear() {
    if (this.on && this.on.stop) this.on.stop(this);
    for (const k of [...this.tiles.keys()]) this.drop(k);
    for (const [host, m] of this.extra) host.remove(m);
    for (const m of new Set(this.shared ? this.shared.values() : [])) this.free(m);
    if (this.sleigh) { this.g.scene.remove(this.sleigh.mesh); this.free(this.sleigh.mesh); }
    this.extra.clear(); this.shared = new Map(); this.sleigh = null; this.skyT = null; this.dirty.clear(); this.near.clear(); this.queue = []; this.job = null; this.scanT = 0; this.on = null;
  }
  reset() { this.clear(); }

  // Ha cambiado la celda i: su cuadro (y el de al lado, si está cerca del borde) se rehace un momento después.
  touch(i, old, id) {
    if (!this.on || (this.kinds[old] === this.kinds[id] && this.kinds[id] !== DK.BUILT && !(this.on.ground && BLOCKS[old].opaque !== BLOCKS[id].opaque))) return;
    const w = this.g.world, x = i % w.sx, z = Math.floor(i / w.sx) % w.sz, S = DECOR_CFG.tile;
    for (const a of new Set([x - 4, x, x + 4].map((v) => Math.floor(v / S)))) for (const c of new Set([z - 4, z, z + 4].map((v) => Math.floor(v / S)))) { const k = a + ',' + c; if (this.tiles.has(k) && !this.dirty.has(k)) this.dirty.set(k, 0.35); }
  }

  // Prepara cuadros hasta t (performance.now): primero los que han cambiado, luego los que faltan, del más cercano al más
  // lejano. Uno a medias sigue en el fotograma siguiente; el de antes se queda puesto hasta que está el nuevo.
  work(t) {
    while (performance.now() < t) {
      if (!this.job) {
        let key = null;
        for (const [k, left] of this.dirty) if (left <= 0) { this.dirty.delete(k); if (this.tiles.has(k)) { key = k; this.near.clear(); break; } }
        while (!key && this.queue.length) { const k = this.queue.shift()[1]; if (!this.tiles.has(k)) key = k; }
        if (!key) return;
        const [a, c] = key.split(',').map(Number), P = new DecorPad();
        P.seen = new Set();
        this.job = { key, P, it: this.on.tile(this, P, a * DECOR_CFG.tile, c * DECOR_CFG.tile) };
      }
      if (!this.job.it.next().done) continue;
      const { key, P } = this.job, mesh = P.mesh(this);
      this.job = null; this.drop(key);
      if (mesh) this.g.scene.add(mesh);
      this.tiles.set(key, { mesh, bulbs: P.gp.length / 3 });
    }
  }
  get busy() { return !!(this.job || this.dirty.size || (this.queue && this.queue.length)); }

  // ---------- Gorros y trenes ----------
  // Le cuelga a host (la cabeza, el tren) el adorno compartido key.
  dress(host, key, make, y = 0) {
    if (this.extra.has(host)) return;
    if (!this.shared.has(key)) { const P = new DecorPad(); make(P); const m = P.mesh(this); if (!m) return; this.shared.set(key, m); }
    const m = this.shared.get(key).clone();
    m.position.y = y; host.add(m); this.extra.set(host, m);
  }
  // Hasta dónde llega el morro de un vehículo a la altura y (por el centro).
  static front(geo, y) { const p = geo.attributes.position, l = []; for (let i = 0; i < p.count; i++) l.push(p.getZ(i)); let z = 0; const ix = geo.index; for (let i = 0; i < ix.count; i += 3) { const v = [0, 1, 2].map((k) => ix.getX(i + k)), Y = v.map((k) => p.getY(k)), X = v.map((k) => p.getX(k)); if (Math.min(...Y) <= y + 0.2 && Math.max(...Y) >= y - 0.2 && Math.min(...X) <= 0.35 && Math.max(...X) >= -0.35) z = Math.max(z, ...v.map((k) => l[k])); } return z; }

  dressAll() {
    const g = this.g, M = this.on;
    for (const [host, m] of this.extra) { let r = host; while (r.parent) r = r.parent; if (r !== g.scene) { host.remove(m); this.extra.delete(host); } }
    if (M.hat) {
      for (const m of g.mobs.list) if (m.type === 'villager' && m.head) this.dress(m.head, 'gorro', M.hat, 0.22);
      for (const a of [g.selfAvatar, ...g.net.avatars.values()]) if (a && a.head) this.dress(a.head, 'gorro', M.hat, 0.45);
    }
    if (M.train) for (const c of g.carts.list) if (c.rail && c.mesh) this.dress(c.mesh, 'tren-' + c.kind, (P) => M.train(P, c.rail, c.kind, (y) => Decor.front(c.mesh.geometry, y)));
  }

  // ---------- Lo que cruza el cielo ----------
  dropSky() { if (this.sleigh) { this.g.scene.remove(this.sleigh.mesh); this.free(this.sleigh.mesh); this.sleigh = null; this.skyT = null; } }
  updateSky(dt, night) {
    const S = this.on.sky, g = this.g, p = g.player.pos;
    if (!S) return;
    if (this.sleigh) {
      const s = this.sleigh, k = (s.t += dt) / S.time;
      if (k >= 1) { g.scene.remove(s.mesh); this.free(s.mesh); this.sleigh = null; this.skyT = S.every * (0.7 + 0.6 * Math.random()); return; }
      const u = (k - 0.5) * 260, C = Math.cos(s.a), D = Math.sin(s.a);
      s.mesh.position.set(s.x + C * u - D * 45, s.y + Math.sin(k * Math.PI) * 14 + Math.sin(s.t * 1.6) * 1.2, s.z + D * u + C * 45);
      if (S.spin) s.mesh.rotation.y += S.spin * dt;
      if (S.sound && (s.bell -= dt) <= 0) { s.bell = S.beat || 0.42; const v = Math.max(0, 1 - s.mesh.position.distanceTo(p) / 130); if (v > 0) Sound[S.sound](v); }
      return;
    }
    if ((night < 0.7 && !S.day) || !g.playing || (g.sleigh.on && !this.on.craft)) return;
    if (this.skyT === null || this.skyT === undefined) this.skyT = S.first;
    if ((this.skyT -= dt) > 0) return;
    const P = new DecorPad(); S.build(P);
    const mesh = P.mesh(this), a = Math.random() * Math.PI * 2;
    mesh.material = this.skyMat; mesh.children.forEach((q) => { q.material = this.skyGlow; });
    mesh.scale.setScalar(S.scale || 1.5); mesh.rotation.y = -a - Math.PI / 2;
    this.sleigh = { mesh, a, t: 0, x: p.x, y: Math.max(p.y, g.world.sy * 0.5) + 34, z: p.z, bell: 0 };
    g.scene.add(mesh); this.updateSky(0, 1);
  }

  update(dt) {
    const g = this.g, M = Decor.mode(g.time);
    if (M !== this.on) { this.clear(); this.on = M; }
    if (!M || !g.world) return;
    const S = DECOR_CFG.tile, p = g.player.pos, w = g.world, R = Math.min(DECOR_CFG.range, RENDER_DISTANCES[g.renderDist].d), key = (a, c) => a + ',' + c;
    const night = Math.max(0, Math.min(1, 1.25 - g.lightUniforms.uSkyLight.value.g * 1.25));
    this.glowK.value = CONFIG.graphics.glowLevel * (0.35 + 1.5 * night);
    // Qué cuadros tocan: cada medio segundo, los que han entrado y los que ya quedan lejos.
    if ((this.scanT -= dt) <= 0) {
      this.scanT = 0.5; this.queue = [];
      const px = p.x / S, pz = p.z / S, n = Math.ceil(R / S);
      for (let c = Math.floor(pz) - n; c <= Math.floor(pz) + n; c++) for (let a = Math.floor(px) - n; a <= Math.floor(px) + n; a++) {
        if (a < 0 || c < 0 || a * S >= w.sx || c * S >= w.sz || this.tiles.has(key(a, c))) continue;
        const d = Math.hypot(a + 0.5 - px, c + 0.5 - pz); if (d * S <= R) this.queue.push([d, key(a, c)]);
      }
      this.queue.sort((q, r) => q[0] - r[0]);
      for (const k of [...this.tiles.keys()]) { const [a, c] = k.split(',').map(Number); if (Math.hypot(a + 0.5 - px, c + 0.5 - pz) * S > R + S * 2) this.drop(k); }
      this.dressAll();
    }
    for (const [k, t] of this.dirty) this.dirty.set(k, t - dt);
    this.work(performance.now() + DECOR_CFG.budget);
    this.updateSky(dt, night);
    if (M.tick && g.playing) M.tick(this, dt);
    if (M.drift && g.playing && CONFIG.graphics.particles && !g.captureStill) M.drift(this, dt);
  }
}
