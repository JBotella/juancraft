'use strict';

// =====================================================================
//  Trenes y tranvía de tamaño realista, por las mismas vías que las vagonetas (carts.js). Un bloque es un metro: coches
//  de 10 de largo, 2,2 de ancho y 3,2 de alto (lo que mide un tren de vía estrecha: los raíles van a 60 cm).
//  - Cada vehículo es una vagoneta más de la lista (Carts.list) con c.rail = su ficha (TRAIN). Va apoyado en dos puntos
//    de la vía (los bogies, a ±hb de su centro): el cuerpo es la recta que los une, así que en las curvas va cruzado sobre
//    la vía, como los de verdad, y en los cambios de rasante cabecea.
//  - Un tren es una cadena de vehículos enganchados (c.hook) y se mueve de una pieza (stepTrain): avanza el de delante y
//    los demás se colocan detrás, midiendo por la vía. No hay muelles: no se estira ni se descarrila.
//  - Sentidos: c.front, hacia dónde mira el morro en su pieza de vía (1 o -1); c.v, la velocidad en el sentido de la
//    pieza; c.t, el eje del cuerpo en ese mismo sentido (c.t × c.front: hacia el morro).
//  - En red lo mueve todo el anfitrión, como las vagonetas; el invitado coloca los bogies mirando sus propias vías.
// =====================================================================

const TRAIN_CFG = {
  gravity: 14,      // como la de las vagonetas (CART.gravity)
  friction: 0.1,    // bloques/s²: rueda mejor que una vagoneta
  drag: 0.0012,     // resistencia del aire (× v²)
  comfort: 1.8,     // bloques/s²: frenada al llegar a una estación
  joint: 4,         // bloques: cada cuánto suena una junta de la vía, yendo dentro
};

// La ficha de cada uno: L largo con topes, W ancho, H alto, hb del centro a cada bogie, mass (una vagoneta vacía, 1).
// Con motor: force (bloques/s² × masa), acc y max (bloques/s), brake. eye: los ojos de quien va dentro [x, y, z]; both: con
// dos cabinas (la z cambia de lado marcha atrás). load: los bloques que carga. paint: su color de fábrica.
const TRAIN = Object.assign(Object.create(null), {
  tranvia: { name: 'Tranvía', L: 8.4, W: 2.2, H: 3.25, hb: 1.3, mass: 7, force: 95, acc: 1.8, max: 14, brake: 14, eye: [0, 2.32, 3.1], both: true, paint: 'amarilla', horn: 'bell' },
  vapor: { name: 'Locomotora de vapor', L: 7, W: 2, H: 3.2, hb: 1.2, mass: 9, force: 110, acc: 1.3, max: 22, brake: 6, eye: [-0.68, 2.65, -2.1], paint: 'verde', horn: 'steam', smoke: [0, 3.15, 2.45] },
  diesel: { name: 'Locomotora diésel', L: 8, W: 2.1, H: 3.2, hb: 2.2, mass: 9, force: 130, acc: 1.6, max: 30, brake: 6, eye: [-0.55, 2.58, -2], paint: 'azul', horn: 'horn', smoke: [0, 2.35, 1.6] },
  automotor: { name: 'Automotor', L: 10, W: 2.2, H: 3.25, hb: 3.1, mass: 7, force: 70, acc: 1.6, max: 28, brake: 7, eye: [-0.45, 2.35, 3.9], both: true, paint: 'roja', horn: 'horn' },
  tender: { name: 'Ténder', L: 4.4, W: 2, H: 2.4, hb: 1.1, mass: 3, paint: 'verde' },
  coche: { name: 'Coche de viajeros', L: 10, W: 2.2, H: 3.25, hb: 3.1, mass: 4, eye: [-0.72, 2.25, 0.45], paint: 'verde' },
  abierto: { name: 'Vagón abierto', L: 8, W: 2.1, H: 1.9, hb: 2.4, mass: 3, load: 24, paint: 'wood' },
  plataforma: { name: 'Vagón plataforma', L: 8, W: 2.1, H: 1.2, hb: 2.4, mass: 2.5, load: 24, paint: 'floor' },
  cerrado: { name: 'Vagón cerrado', L: 8, W: 2.1, H: 3.15, hb: 2.4, mass: 3.5, paint: 'wood' },
  cisterna: { name: 'Vagón cisterna', L: 8, W: 1.9, H: 3, hb: 2.4, mass: 4, paint: 'steel' },
});

// ---------- Los modelos: cajas y cilindros con las casillas de TRAIN12 (x: de lado a lado; y: desde el raíl; z+: el morro) ----------
class TrainModel {
  constructor() { this.mb = new MeshBuilder(true, 256); }

  face(b, fi, t, m, s) {
    const ax = fi >> 1, S = [FACES[0].shade, FACES[fi === 3 ? 3 : 2].shade, FACES[4].shade];
    let shade = FACES[fi].shade;
    if (m) {   // (girada: la luz, según hacia dónde ha quedado mirando)
      const g = fi & 1 ? -1 : 1, n = [m[ax] * g, m[4 + ax] * g, m[8 + ax] * g];
      shade = n[0] * n[0] * S[0] + n[1] * n[1] * (n[1] > 0 ? FACES[2].shade : FACES[3].shade) + n[2] * n[2] * S[2];
    }
    this.mb.boxFace(0, 0, 0, fi, t, shade, 0, { b, skip: -1, o: [b[0], b[1], b[2]], s: s || [1, 1, 1], m });
  }

  // Una caja; las de más de un bloque, a trozos (para que el dibujo no se estire). fit: el dibujo entero en cada cara.
  box(b, t, { m, fit } = {}) {
    if (fit) { for (let fi = 0; fi < 6; fi++) this.face(b, fi, t, m, [1 / (b[3] - b[0]), 1 / (b[4] - b[1]), 1 / (b[5] - b[2])]); return this; }
    const n = [0, 1, 2].map((a) => Math.max(1, Math.ceil(b[a + 3] - b[a] - 1e-6))), at = (a, i) => b[a] + (b[a + 3] - b[a]) * i / n[a];
    for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) {
      const q = [at(0, i), at(1, j), at(2, k), at(0, i + 1), at(1, j + 1), at(2, k + 1)], c = [i, j, k];
      for (let fi = 0; fi < 6; fi++) { const a = fi >> 1; if (c[a] === (fi & 1 ? 0 : n[a] - 1)) this.face(q, fi, t, m); }   // (solo las caras de fuera)
    }
    return this;
  }

  // La misma, también en el otro lado (x cambiada de signo).
  pair(b, t) { return this.box(b, t).box([-b[3], b[1], b[2], -b[0], b[4], b[5]], t); }

  // Un cilindro de 16 lados: centro, radio y largo, a lo largo de un eje.
  cyl(axis, c, R, len, t) {
    const w = R * Math.tan(Math.PI / 16), n = Math.max(1, Math.ceil(len));
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 8, C = Math.cos(a), S = Math.sin(a), h = len / 2 + k * 0.0012;
      const [X, Y, Z] = axis === 'z' ? [[C, S, 0], [-S, C, 0], [0, 0, 1]] : axis === 'x' ? [[0, C, S], [0, -S, C], [1, 0, 0]] : [[S, 0, C], [C, 0, -S], [0, 1, 0]];
      const m = [X[0], Y[0], Z[0], c[0], X[1], Y[1], Z[1], c[1], X[2], Y[2], Z[2], c[2]];
      for (let i = 0; i < n; i++) {
        const b = [-w, -R, -h + 2 * h * i / n, w, R, -h + 2 * h * (i + 1) / n];
        this.face(b, 2, t, m); this.face(b, 3, t, m);
        if (i === n - 1) this.face(b, 4, t, m);
        if (i === 0) this.face(b, 5, t, m);
      }
    }
    return this;
  }

  // Las dos paredes largas, con su banda de ventanas abiertas. doors: [[z0, z1]...], huecos desde el suelo.
  sides({ x, z0, z1, y0, w0, w1, y1, low, up, n, doors = [] }) {
    const T = 0.07, solid = [];
    let z = z0;
    for (const [a, b] of doors.slice().sort((p, q) => p[0] - q[0])) { if (a > z) solid.push([z, a]); z = b; }
    if (z < z1) solid.push([z, z1]);
    this.pair([x - T, w1, z0, x, y1, z1], up);
    for (const [a, b] of solid) {
      this.pair([x - T, y0, a, x, w0, b], low);
      const k = Math.max(1, Math.round(n * (b - a) / (z1 - z0)));
      for (let i = 0; i <= k; i++) { const c = a + 0.05 + (b - a - 0.1) * i / k; this.pair([x - T, w0, c - 0.05, x, w1, c + 0.05], up); }
    }
    return this;
  }

  // Un testero (z: por dónde; s: hacia fuera), con n ventanas.
  end(z, s, { x, y0, w0, w1, y1, low, up, n }) {
    const a = Math.min(z, z - s * 0.07), b = Math.max(z, z - s * 0.07), X = x - 0.07;
    this.box([-X, y0, a, X, w0, b], low).box([-X, w1, a, X, y1, b], up);
    for (let i = 0; i <= n; i++) { const c = -X + 0.05 + (2 * X - 0.1) * i / n; this.box([c - 0.05, w0, a, c + 0.05, w1, b], up); }
    return this;
  }

  // Bastidor con topes y enganche, para un vehículo de largo L.
  frame(L, W, t, y = 0.72) {
    const T = TRAIN12.tiles, z = L / 2 - 0.3;
    this.pair([0.5, y, -z, 0.58, 0.88, z], t).box([-W / 2, 0.88, -z, W / 2, 1, z], T.floor);
    for (const s of [-1, 1]) {
      this.box([-W / 2, y - 0.02, s > 0 ? z - 0.1 : -z - 0.02, W / 2, 0.98, s > 0 ? z + 0.02 : -z + 0.1], T.red);
      for (const x of [-0.62, 0.62]) this.cyl('z', [x, 0.82, s * (z + 0.12)], 0.06, 0.24, T.steel).cyl('z', [x, 0.82, s * (z + 0.26)], 0.14, 0.05, T.steel);
      this.box([-0.05, 0.74, s > 0 ? z : -z - 0.29, 0.05, 0.84, s > 0 ? z + 0.29 : -z], T.black);
    }
    return this;
  }

  geometry() { return Carts.prototype.cargoGeometryFrom(this.mb); }
}

const TrainModels = {
  cache: new Map(),
  get(key, make) { let g = this.cache.get(key); if (!g) this.cache.set(key, g = make()); return g; },

  // Eje con sus dos ruedas (radio R), centrado en su eje de giro; los radios claros dejan ver que gira.
  axle(R) {
    return this.get('eje' + R, () => {
      const T = TRAIN12.tiles, M = new TrainModel();
      for (const x of [-0.3, 0.3]) {
        const o = Math.sign(x);
        M.cyl('x', [x, 0, 0], R, 0.09, T.wheel);
        M.box([x + o * 0.045 - 0.012, -R * 0.78, -0.03, x + o * 0.045 + 0.012, R * 0.78, 0.03], T.spoke).box([x + o * 0.045 - 0.01, -0.03, -R * 0.78, x + o * 0.045 + 0.01, 0.03, R * 0.78], T.spoke);
      }
      return M.cyl('x', [0, 0, 0], 0.05, 0.56, T.steel).geometry();
    });
  },

  bogie() {
    return this.get('bogie', () => {
      const T = TRAIN12.tiles, M = new TrainModel().pair([0.38, 0.26, -0.95, 0.46, 0.46, 0.95], T.frame).box([-0.38, 0.36, -0.16, 0.38, 0.7, 0.16], T.frame);
      for (const z of [-0.55, 0.55]) M.pair([0.46, 0.2, z - 0.11, 0.5, 0.42, z + 0.11], T.black);
      return M.geometry();
    });
  },

  // La biela de una locomotora de vapor (se mueve en círculo con las ruedas).
  rod() { return this.get('biela', () => new TrainModel().box([-0.02, -0.04, -1.25, 0.02, 0.04, 1.25], TRAIN12.tiles.steel).geometry()); },

  body(kind, paint) {
    return this.get(kind + ':' + paint, () => {
      const T = TRAIN12.tiles, P = TRAIN12.paints, S = TRAIN[kind], M = new TrainModel(), main = P[paint] || T[paint], x = S.W / 2, z = S.L / 2 - 0.3;
      this[kind](M, { T, P, S, main, x, z });
      return M.geometry();
    });
  },

  // Lo que brilla (faros y luces de techo): aparte, para que no se apague de noche.
  lamps(kind) {
    return this.get('luces:' + kind, () => {
      const M = new TrainModel(), t = TRAIN12.tiles.lamp, S = TRAIN[kind], z = S.L / 2 - 0.3;
      if (kind === 'tranvia') for (const s of [-1, 1]) M.cyl('z', [0, 1.35, s * (z + 0.05)], 0.13, 0.08, t);
      if (kind === 'automotor') for (const s of [-1, 1]) for (const x of [-0.7, 0.7]) M.cyl('z', [x, 1.35, s * (z + 0.04)], 0.11, 0.06, t);
      if (kind === 'vapor') M.cyl('z', [0, 2.38, 3.12], 0.13, 0.08, t);
      if (kind === 'diesel') { M.pair([0.42, 1.9, 3.7, 0.62, 2.05, 3.74], t); M.pair([0.5, 1.3, -3.74, 0.7, 1.45, -3.7], t); }
      if (['tranvia', 'automotor', 'coche'].includes(kind)) for (let q = -Math.floor(z - 1.5); q <= z - 1; q += 2) M.box([-0.1, 2.9, q - 0.2, 0.1, 2.94, q + 0.2], t);
      return M.geometry();
    });
  },

  roof(M, x, z, t) { M.box([-x - 0.04, 2.95, -z - 0.04, x + 0.04, 3.06, z + 0.04], t).box([-x + 0.35, 3.06, -z + 0.3, x - 0.35, 3.2, z - 0.3], t); },
  benches(M, zs, t) { for (const q of zs) M.pair([0.4, 1.35, q - 0.22, 1, 1.45, q + 0.22], t).pair([0.4, 1.45, q - 0.28, 1, 1.95, q - 0.2], t).pair([0.5, 1, q - 0.1, 0.9, 1.35, q + 0.1], TRAIN12.tiles.frame); },

  tranvia(M, { T, main, x, z }) {
    const o = { x, y0: 0.5, w0: 1.9, w1: 2.62, y1: 2.95, low: main, up: T.white };
    M.box([-x + 0.07, 0.88, -z + 0.07, x - 0.07, 1, z - 0.07], T.floor);
    M.sides(Object.assign({ z0: -z, z1: z, n: 10, doors: [[-z + 0.25, -z + 0.95], [z - 0.95, z - 0.25]] }, o));
    M.pair([x, 1.82, -z + 1, x + 0.015, 1.87, z - 1], T.brass).pair([x, 0.98, -z + 1, x + 0.012, 1.02, z - 1], T.black);
    for (const s of [-1, 1]) {
      M.end(s * z, s, Object.assign({ n: 3 }, o));
      const a = (p, q) => (s > 0 ? [z + p, z + q] : [-z - q, -z - p]);
      let [p, q] = a(0, 0.22); M.box([-0.8, 0.55, p, 0.8, 0.75, q], T.black);                       // parachoques
      [p, q] = a(-0.18, -0.1); M.box([-0.45, 3.06, p, 0.45, 3.4, q], T.sign, { fit: true });         // letrero: 28E
      [p, q] = a(-0.42, -0.22); M.box([-0.3, 1, p, 0.02, 1.95, q], T.black).box([-0.24, 1.95, p + 0.05, 0.1, 1.99, q - 0.05], T.brass);   // el mando
      M.pair([x - 0.3, 0.45, s > 0 ? z - 0.95 : -z + 0.25, x + 0.04, 0.5, s > 0 ? z - 0.25 : -z + 0.95], T.wood);   // estribo
    }
    M.pair([0.42, 0.3, -1.8, 0.48, 0.5, 1.8], T.black);
    this.benches(M, [-2.1, -1.2, -0.3, 0.6, 1.5, 2.3], T.wood);
    this.roof(M, x, z, T.roof);
    M.box([-0.2, 3.2, -0.3, 0.2, 3.32, 0.3], T.black);
  },
  // El trole: del centro del techo hacia arriba y atrás. Marcha atrás se gira, para ir siempre a rastras.
  trole() {
    return this.get('trole', () => { const A = 0.42, C = Math.cos(A), D = Math.sin(A), T = TRAIN12.tiles; return new TrainModel().box([-0.025, -0.025, -3.4, 0.025, 0.025, 0], T.black, { m: [1, 0, 0, 0, 0, C, -D, 0, 0, D, C, 0] }).box([-0.05, 1.36, -3.18, 0.05, 1.42, -3.02], T.brass).geometry(); });
  },

  coach(M, { T, x, z }, low, up, n, doors, bench) {
    M.frame(2 * z + 0.6, 2 * x - 0.14, T.black);
    M.sides({ x, z0: -z, z1: z, y0: 0.88, w0: 1.9, w1: 2.6, y1: 2.95, low, up, n, doors });
    this.benches(M, bench, T.seat);
    this.roof(M, x, z, T.roof);
  },
  coche(M, q) {
    const { T, main, x, z } = q;
    this.coach(M, q, main, main, 11, [[-z + 0.15, -z + 0.85], [z - 0.85, z - 0.15]], [-3, -2, -1, 0, 1, 2, 3]);
    M.pair([x, 1.8, -z + 0.9, x + 0.012, 1.85, z - 0.9], T.brass);
    // Testeros con paso al coche de al lado.
    for (const s of [-1, 1]) { const a = Math.min(s * z, s * (z - 0.07)), b = a + 0.07; M.pair([0.4, 1, a, x - 0.07, 2.95, b], main).box([-0.4, 2.7, a, 0.4, 2.95, b], main); }
  },
  automotor(M, q) {
    const { T, main, x, z } = q;
    this.coach(M, q, main, T.white, 11, [[-0.45, 0.45]], [-2.9, -2, -1.1, 1.2, 2.1, 3]);
    for (const s of [-1, 1]) {
      M.end(s * z, s, { x, y0: 0.88, w0: 1.9, w1: 2.7, y1: 2.95, low: main, up: T.white, n: 2 });
      M.box([-0.9, 1, s > 0 ? z - 0.45 : -z + 0.1, 0.1, 1.85, s > 0 ? z - 0.1 : -z + 0.45], T.black);
    }
    M.box([-0.6, 3.2, -1.2, 0.6, 3.25, 1.2], T.grille);
  },
  vapor(M, { T, main, x, z }) {
    M.frame(2 * z + 0.6, 1.5, T.red);
    M.cyl('z', [0, 1.72, 0.55], 0.6, 3.5, T.black).cyl('z', [0, 1.72, 2.65], 0.64, 0.8, T.black).cyl('z', [0, 1.72, 3.08], 0.5, 0.06, T.frame);
    for (const q of [-0.6, 0.6, 1.8]) M.cyl('z', [0, 1.72, q], 0.62, 0.07, T.brass);
    M.cyl('y', [0, 2.65, 2.45], 0.17, 0.8, T.black).cyl('y', [0, 3.08, 2.45], 0.24, 0.12, T.brass);     // chimenea
    M.cyl('y', [0, 2.42, 1.2], 0.24, 0.36, T.brass).cyl('y', [0, 2.4, 0.1], 0.2, 0.3, main);             // domos
    M.box([-0.4, 1, 2.2, 0.4, 1.2, 3], T.black).pair([0.7, 1, -0.9, 0.95, 1.55, 1.6], main);             // cuna y depósitos de los lados
    M.pair([0.42, 0.32, 1.95, 0.56, 0.66, 2.75], T.black).pair([0.5, 1, 1.6, 0.95, 1.05, 2.9], T.frame);
    // Cabina, abierta por detrás.
    M.pair([x - 0.07, 1, -2.9, x, 1.95, -1.1], main).pair([x - 0.07, 1.95, -1.3, x, 2.95, -1.1], main).pair([x - 0.07, 1.95, -2.9, x, 2.95, -2.75], main);
    M.box([-x + 0.07, 1, -1.17, x - 0.07, 2.3, -1.1], main).box([-x + 0.07, 2.8, -1.17, x - 0.07, 2.95, -1.1], main).box([-0.35, 2.3, -1.17, 0.35, 2.8, -1.1], main);
    M.box([-0.35, 1.2, -1.24, 0.35, 1.9, -1.17], T.black).box([-0.5, 2, -1.22, 0.4, 2.1, -1.17], T.brass);
    M.box([-x - 0.06, 2.95, -3.05, x + 0.06, 3.05, -0.95], T.black).box([-x + 0.3, 3.05, -2.95, x - 0.3, 3.15, -1.05], T.black);
  },
  diesel(M, { T, main, x, z }) {
    M.frame(2 * z + 0.6, 2 * x, T.black);
    M.box([-0.72, 1, -0.9, 0.72, 2.12, z - 0.02], main).box([-0.6, 2.12, -0.9, 0.6, 2.24, z - 0.2], main);
    M.pair([0.72, 1.2, 0.2, 0.735, 1.9, 3.1], T.grille).box([-0.5, 1.2, z - 0.02, 0.5, 1.8, z], T.grille).cyl('y', [0, 2.3, 1.6], 0.12, 0.2, T.black);
    M.pair([x, 0.8, -z + 0.2, x + 0.012, 0.98, z - 0.2], T.brass);
    const o = { x, y0: 1, w0: 2.2, w1: 2.85, y1: 2.98, low: main, up: T.white };
    M.sides(Object.assign({ z0: -2.9, z1: -0.9, n: 2 }, o)).end(-0.9, 1, Object.assign({ n: 2 }, o)).end(-2.9, -1, Object.assign({ n: 2 }, o));
    M.box([-0.72, 1, -z + 0.02, 0.72, 1.8, -2.9], main).box([-0.9, 1, -1.35, -0.2, 1.9, -1.05], T.black);
    M.box([-x - 0.05, 2.98, -3, x + 0.05, 3.1, -0.8], T.roof).box([-0.7, 3.1, -2.8, 0.7, 3.18, -1], T.roof);
    M.pair([x - 0.06, 1.8, -0.8, x - 0.02, 1.84, z], T.brass);
    for (const q of [0.2, 1.4, 2.6, 3.6]) M.pair([x - 0.06, 1, q, x - 0.02, 1.8, q + 0.04], T.brass);
  },
  tender(M, { T, main, x, z }) {
    M.frame(2 * z + 0.6, 2 * x - 0.1, T.black);
    M.pair([x - 0.08, 1, -z, x, 2.15, z], main).box([-x + 0.08, 1, -z, x - 0.08, 2.15, -z + 0.08], main).box([-x + 0.08, 1, z - 0.08, x - 0.08, 1.7, z], main);
    M.box([-x + 0.08, 1, -z + 0.08, x - 0.08, 1.8, z - 0.08], T.coal).box([-0.65, 1.8, -z + 0.3, 0.65, 2.1, z - 0.7], T.coal).box([-0.4, 2.1, -z + 0.6, 0.35, 2.3, z - 1.2], T.coal);
  },
  abierto(M, { T, main, x, z }) {
    M.frame(2 * z + 0.6, 2 * x - 0.1, T.black);
    M.pair([x - 0.07, 1, -z, x, 1.8, z], main).box([-x + 0.07, 1, -z, x - 0.07, 1.8, -z + 0.07], main).box([-x + 0.07, 1, z - 0.07, x - 0.07, 1.8, z], main);
    for (let i = 0; i <= 5; i++) { const q = -z + 0.06 + (2 * z - 0.12) * i / 5; M.pair([x, 0.95, q - 0.05, x + 0.05, 1.85, q + 0.05], T.frame); }
  },
  plataforma(M, { T, main, x, z }) {
    M.frame(2 * z + 0.6, 2 * x - 0.1, T.black).box([-x, 1, -z, x, 1.06, z], main);
    for (let i = 0; i < 5; i++) { const q = -z + 0.3 + (2 * z - 0.6) * i / 4; M.pair([x - 0.02, 0.9, q - 0.04, x + 0.05, 1.8, q + 0.04], T.frame); }
  },
  cerrado(M, { T, P, main, x, z }) {
    M.frame(2 * z + 0.6, 2 * x - 0.1, T.black);
    M.pair([x - 0.07, 1, -z, x, 2.9, z], main).box([-x + 0.07, 1, -z, x - 0.07, 2.9, -z + 0.07], main).box([-x + 0.07, 1, z - 0.07, x - 0.07, 2.9, z], main);
    M.pair([x, 1.08, -0.85, x + 0.05, 2.7, 0.85], P.roja).pair([x, 2.7, -0.95, x + 0.06, 2.77, 2.5], T.steel).pair([x + 0.05, 1.7, 0.6, x + 0.08, 1.95, 0.68], T.steel);
    for (const q of [-z + 0.06, -2.3, -1, 1, 2.3, z - 0.06]) M.pair([x, 0.95, q - 0.05, x + 0.04, 2.7, q + 0.05], T.frame);
    M.box([-x - 0.06, 2.9, -z - 0.05, x + 0.06, 3, z + 0.05], T.roof).box([-x + 0.35, 3, -z, x - 0.35, 3.1, z], T.roof);
  },
  cisterna(M, { T, main, x, z }) {
    M.frame(2 * z + 0.6, 2 * x - 0.3, T.black);
    M.cyl('z', [0, 1.95, 0], 0.86, 6.4, main).cyl('z', [0, 1.95, 0], 0.7, 6.7, main).cyl('y', [0, 2.85, 0], 0.3, 0.3, T.frame);
    for (const q of [-2.6, 2.6]) M.cyl('z', [0, 1.95, q], 0.88, 0.1, T.black).box([-0.6, 1, q - 0.12, 0.6, 1.4, q + 0.12], T.black);
    M.pair([0.86, 1, -0.2, 0.9, 2.75, -0.15], T.steel).pair([0.86, 1, 0.15, 0.9, 2.75, 0.2], T.steel);
    for (let y = 1.2; y < 2.7; y += 0.3) M.pair([0.865, y, -0.15, 0.895, y + 0.04, 0.15], T.steel);
  },
};

// ---------- Lo que se añade a las vagonetas (Carts) ----------
Object.assign(Carts.prototype, {
  // El eje del cuerpo, hacia el morro.
  bodyDir(c) { return c.front < 0 ? TRACK12.v.mul(c.t, -1) : c.t; },

  // Desde c, dist bloques por la vía hacia dir (1 o -1, en el sentido de su pieza): { piece, s, front: hacia dónde va, ok }.
  walk(c, dir, dist) {
    const q = { piece: c.piece, s: c.s, v: 0, dirSign: 0, front: dir, trail: [] };
    q.ok = this.advance(q, dir * dist);
    return q;
  },

  // Coloca el vehículo (y su dibujo) sobre sus dos bogies.
  placeTrain(c) {
    const v = TRACK12.v;
    if (!c.piece) {
      const d = this.bodyDir(c), h = Math.hypot(d[0], d[2]) || 1;
      c.front = 1; c.t = [d[0] / h, 0, d[2] / h]; c.up = [0, 1, 0]; c.bogies = null;
      this.orientTrain(c); return;
    }
    const f = this.sample(c.piece, c.s), hb = c.rail.hb;
    c.beta = f.beta;
    const [a, b] = [1, -1].map((e) => {
      const q = this.walk(c, c.front * e, hb);
      if (!q.ok) return { p: v.add(f.p, v.mul(f.t, c.front * e * hb)), up: f.up, t: v.mul(f.t, c.front) };   // (sin vía ahí: recto)
      const g = this.sample(q.piece, q.s);
      return { p: g.p, up: g.up, t: v.mul(g.t, q.front * e) };
    });
    const d = v.norm(v.sub(a.p, b.p));
    let up = v.add(a.up, b.up);
    up = v.norm(v.sub(up, v.mul(d, v.dot(up, d))));
    [c.x, c.y, c.z] = v.mul(v.add(a.p, b.p), 0.5);
    c.up = up; c.t = v.mul(d, c.front); c.bogies = [a, b]; c.cells = null;
    this.orientTrain(c);
  },

  // El dibujo: el cuerpo, los bogies y los ejes, con las ruedas giradas lo que ha rodado (c.roll).
  orientTrain(c) {
    const S = c.rail, v = TRACK12.v;
    if (!c.mesh) {
      const mat = this.g.movers.mat.clone(), mesh = c.mesh = new THREE.Mesh(TrainModels.body(c.kind, c.paint || S.paint), mat);
      mesh.matrixAutoUpdate = false;
      c.axles = []; c.trucks = []; c.rods = [];
      if (c.kind === 'tranvia') { c.pole = new THREE.Mesh(TrainModels.trole(), mat); c.pole.position.y = 3.32; c.pole.rotation.y = c.loco.gear < 0 ? Math.PI : 0; mesh.add(c.pole); }
      const lamp = TrainModels.lamps(c.kind);
      if (lamp.index.count) mesh.add(new THREE.Mesh(lamp, this.lampMat || (this.lampMat = this.g.movers.mat.clone())));
      const axle = (to, y, z, R) => { const m = new THREE.Mesh(TrainModels.axle(R), mat); m.position.set(0, y, z); m.userData.R = R; to.add(m); c.axles.push(m); };
      if (c.kind === 'vapor') {
        for (const z of [-1.1, 0, 1.1]) axle(mesh, 0.5, z, 0.5);
        for (const x of [-0.4, 0.4]) { const m = new THREE.Mesh(TrainModels.rod(), mat); m.position.x = x; mesh.add(m); c.rods.push(m); }
      } else for (let i = 0; i < 2; i++) {
        const g = new THREE.Group();
        g.matrixAutoUpdate = false;
        if (c.kind === 'tranvia') axle(g, 0.36, 0, 0.36); else { g.add(new THREE.Mesh(TrainModels.bogie(), mat)); axle(g, 0.3, -0.55, 0.3); axle(g, 0.3, 0.55, 0.3); }
        mesh.add(g); c.trucks.push(g);
      }
      this.g.scene.add(mesh);
      c.lightT = 0;
      if (c.load.length) this.setLoad(c);
    }
    const basis = (M, up, t, p) => {
      const r = v.norm(v.cross(up, t)), u = v.cross(t, r);
      return M.makeBasis(new THREE.Vector3(...r), new THREE.Vector3(...u), new THREE.Vector3(...t)).setPosition(p[0], p[1], p[2]);
    };
    const d = this.bodyDir(c);
    basis(c.mesh.matrix, c.up, d, [c.x, c.y, c.z]);
    if (c.trucks.length) {
      const inv = c.mesh.matrix.clone().invert();
      c.trucks.forEach((g, i) => {
        const b = c.bogies && c.bogies[i];
        if (b) basis(g.matrix, b.up, b.t, b.p).premultiply(inv); else g.matrix.makeTranslation(0, 0, (i ? -1 : 1) * S.hb);
      });
    }
    if (c.pole) { const to = c.loco.gear < 0 ? Math.PI : 0; c.pole.rotation.y += (to - c.pole.rotation.y) * 0.08; }
    for (const m of c.axles) m.rotation.x = (c.roll || 0) / m.userData.R;
    c.rods.forEach((m, i) => { const a = (c.roll || 0) / 0.5 + i * Math.PI / 2; m.position.y = 0.5 + Math.cos(a) * 0.22; m.position.z = Math.sin(a) * 0.22; });
    c.mesh.matrixWorldNeedsUpdate = true;
  },

  // Las celdas de vía que tiene debajo (vías detectoras y desvíos).
  trainCells(c) {
    if (!c.piece) return [];
    if (c.cells) return c.cells;
    const out = new Map(), L = c.rail.L / 2 - 0.3, add = (q) => { const p = this.sample(q.piece, q.s).p, k = p.map((n, i) => Math.floor(n + (i === 1 ? 0.01 : 0))); out.set(k.join(), k); };
    add(c);
    for (const e of [1, -1]) for (let d = 0.6; d < L + 0.6; d += 0.6) { const q = this.walk(c, e, Math.min(d, L)); if (!q.ok) break; add(q); }
    return (c.cells = [...out.values()]);
  },

  // ¿Hay un tren encima de esa vía? (Un desvío no se cambia con un tren pasando: la mitad se iría por el otro lado.)
  trainOver(x, y, z, but) {
    if (this.remote) return this.list.some((c) => c.rail && this.overTrain(c, [x + 0.5, y + 0.1, z + 0.5]));
    for (const c of this.list) if (c.rail && c.piece && !(but && but.includes(c)) && Math.abs(c.x - x) < c.rail.L && Math.abs(c.z - z) < c.rail.L && this.trainCells(c).some((q) => q[0] === x && q[1] === y && q[2] === z)) return true;
    return false;
  },
  // Lo mismo, y si manda la energía lo vuelve a mirar cuando haya pasado.
  switchBusy(x, y, z, sure) {
    if (!sure && !this.trainOver(x, y, z)) return false;
    (this.lateSwitch || (this.lateSwitch = new Map())).set(x + ',' + y + ',' + z, [x, y, z]);
    return true;
  },

  // Desvío amplio en (x, y, z): lo cambia entero. false si hay un tren encima (que no sea de los de but).
  throwPoints(x, y, z, but) {
    const g = this.g, w = g.world, d = BLOCKS[w.get(x, y, z)];
    if (!d.turnout) return true;
    const cells = RAIL12.kitCells(d.trackKit, x, y, z), moving = g.bigMoving;
    if (cells.some(([a, b, c]) => this.trainOver(a, b, c, but))) return false;
    g.bigMoving = true;   // (a medio cambiar no es un tramo roto)
    try { for (const [a, b, c, id] of cells) if (w.get(a, b, c) === id) g.setBlock(a, b, c, BLOCKS[id].turnout.alt); } finally { g.bigMoving = moving; }
    if (this.hear(x, z)) Sound.block('step', 'metal');
    return true;
  },
  // Un tren llega de talón (por el ramal que no manda) a los de la lista: los pone a su favor. false si no puede.
  trailPoints(list, but) {
    for (const t of list) {
      if (this.g.world.get(t.x, t.y, t.z) === t.id) continue;
      if (!this.throwPoints(t.x, t.y, t.z, but)) return false;
      // (Si lo manda un cable, vuelve a obedecerlo cuando haya pasado.)
      const k = BLOCKS[t.id].trackKit, p = [t.x - k.dx, t.y, t.z - k.dz];
      (this.lateSwitch || (this.lateSwitch = new Map())).set(p.join(), p);
    }
    return true;
  },
  pointsBusy(x, y, z) { return RAIL12.kitCells(BLOCKS[this.g.world.get(x, y, z)].trackKit, x, y, z).some(([a, b, c]) => this.trainOver(a, b, c)); },

  // ---------- Poner, enganchar, pintar ----------
  // ¿Ocupa ese sitio otro vehículo? (o: uno puesto; p: un punto a la altura del raíl)
  overTrain(o, p, extra = 0) {
    const d = [p[0] - o.x, p[1] - o.y, p[2] - o.z], t = o.t, h = Math.hypot(t[0], t[2]) || 1, lt = (d[0] * t[0] + d[2] * t[2]) / h, lr = (d[0] * -t[2] + d[2] * t[0]) / h;
    return Math.abs(lt) < o.rail.L / 2 + extra && Math.abs(lr) < 0.7 && Math.abs(d[1]) < 2 ? lt || 1e-6 : 0;
  },

  putTrain(h, kind, look) {
    const g = this.g, S = TRAIN[kind], pc = h && this.pieceAt(h.x, h.y, h.z);
    if (!pc) { this.say(S.name + ': va encima de una vía'); return; }
    if (pc.turn) { const o = this.otherWay(pc), d = (q) => this.nearest(q, h.x + 0.5, h.y + 0.1, h.z + 0.5).d; if (d(o) < d(pc) - 0.1) { this.say('Cambia antes el desvío hacia ese lado (clic derecho en él)'); return; } }
    const c = { piece: pc, s: this.nearest(pc, h.x + 0.5, h.y + 0.1, h.z + 0.5).s, rail: S };
    // Cerca del extremo libre de un tren: enganchado a él, a su distancia justa.
    const at = this.sample(pc, c.s).p;
    let join = null;
    for (const o of this.list) if (o.rail && o.piece) for (const e of [1, -1]) {
      if (this.hookAt(o, e)) continue;
      const q = this.walk(o, o.front * e, (o.rail.L + S.L) / 2);
      if (!q.ok) continue;
      const d = TRACK12.v.len3(TRACK12.v.sub(this.sample(q.piece, q.s).p, at));
      if (d < S.L / 2 + 0.6 && (!join || d < join.d)) join = { o, q, d };
    }
    if (join) { c.piece = join.q.piece; c.s = join.q.s; }
    const ends = [1, -1].map((e) => this.walk(c, e, S.L / 2 - 0.1));
    if (ends.some((q) => !q.ok)) { this.say(S.name + ': necesita ' + Math.ceil(S.L) + ' bloques de vía seguida (la mitad a cada lado de donde apuntas)'); return; }
    for (let d = -S.L / 2 + 0.1; d < S.L / 2; d += 0.45) {
      const q = this.walk(c, Math.sign(d) || 1, Math.abs(d)), p = this.sample(q.piece, q.s).p;
      if (this.list.some((o) => (o.rail ? this.overTrain(o, p, -0.05) : Math.hypot(o.x - p[0], o.y - p[1], o.z - p[2]) < 0.8))) { this.say('No cabe: ahí ya hay otro vehículo'); return; }
    }
    if (ends.some((q) => !this.trailPoints(q.trail, []))) { this.say('Hay un tren encima del desvío'); return; }
    const n = this.add(c.piece, c.s, 0, null, kind), t = this.sample(n.piece, n.s).t;
    n.front = look.x * t[0] + look.z * t[2] < 0 ? -1 : 1;
    this.placeTrain(n);
    if (join) { this.hookUp(join.o, n, 0); n.v = 0; this.say(S.name + ': enganchado al tren'); }
    Sound.block('place', 'metal');
    if (!this.replyTo) g.swingT = 1;
  },

  hookAt(c, e) { for (const h of c.hook.values()) if (h.end === e) return true; return false; },

  // Los engancha por los extremos que se miran. gap: el hueco que queda entre los topes (se cierra poco a poco).
  hookUp(a, b, gap) {
    const v = TRACK12.v, d = [b.x - a.x, b.y - a.y, b.z - a.z], ln = { gap };
    a.links.push(b); b.links.push(a);
    a.hook.set(b, { end: v.dot(d, this.bodyDir(a)) >= 0 ? 1 : -1, ln });
    b.hook.set(a, { end: v.dot(d, this.bodyDir(b)) <= 0 ? 1 : -1, ln });
  },
  unhook(a, b) { a.links = a.links.filter((o) => o !== b); b.links = b.links.filter((o) => o !== a); a.hook.delete(b); b.hook.delete(a); },

  linkTrains(a, c) {
    if (!a.rail || !c.rail) { this.say('Las vagonetas y los trenes no se enganchan entre sí'); return; }
    if (a.links.includes(c)) { this.unhook(a, c); Sound.block('break', 'metal'); this.say('Desenganchados'); return; }
    if (!a.piece || !c.piece) { this.say('Tienen que estar los dos en la vía'); return; }
    if (this.train(a).includes(c)) { this.say('Ya van en el mismo tren'); return; }
    // El extremo libre de uno y el del otro, siguiendo la vía.
    const v = TRACK12.v, D = (a.rail.L + c.rail.L) / 2, target = this.sample(c.piece, c.s).p;
    let best = null;
    for (const e of [1, -1]) {
      if (this.hookAt(a, e)) continue;
      for (let gap = 0; gap <= 4; gap += 0.25) {
        const q = this.walk(a, a.front * e, D + gap);
        if (!q.ok) break;
        const d = v.len3(v.sub(this.sample(q.piece, q.s).p, target));
        if (d < 0.6 && (!best || d < best.d)) best = { d, gap };
      }
    }
    if (!best) { this.say('Acércalos por la misma vía, con los extremos libres a menos de 4 bloques'); return; }
    this.hookUp(a, c, best.gap);
    const h = c.hook.get(a);
    if ([...c.hook.values()].some((o) => o !== h && o.end === h.end)) { this.unhook(a, c); this.say('Ese extremo ya está enganchado a otro'); return; }
    Sound.block('place', 'metal'); this.say('Enganchados');
  },

  setPaint(c, name) {
    if (!TRAIN12.paints[name] && name !== c.rail.paint) return;
    c.paint = name;
    if (c.mesh) c.mesh.geometry = TrainModels.body(c.kind, name);
  },

  // La carga: cubos de 60 cm, en tres filas de ocho.
  setTrainLoad(c) {
    if (c.cargoMesh) { c.mesh.remove(c.cargoMesh); c.cargoMesh.geometry.dispose(); c.cargoMesh = null; }
    if (!c.load.length || !c.mesh) return;
    const M = new TrainModel();
    c.load.forEach((id, i) => {
      const x = (i % 3 - 1) * 0.63, z = (Math.floor(i / 3) - 3.5) * 0.9, b = [x - 0.3, 1.07, z - 0.3, x + 0.3, 1.67, z + 0.3];
      for (let fi = 0; fi < 6; fi++) M.face(b, fi, BLOCKS[id].tex[fi], undefined, [1 / 0.6, 1 / 0.6, 1 / 0.6]);
    });
    c.cargoMesh = new THREE.Mesh(M.geometry(), c.mesh.material);
    c.mesh.add(c.cargoMesh);
  },

  // Dónde descargar: a los dos lados, fuera de lo que ocupa el vagón.
  trainSpots(c, n) {
    const g = this.g, w = g.world, v = TRACK12.v, r = v.cross(c.up, c.t), y = Math.floor(c.y - 0.05), out = [], seen = new Set();
    for (const k of [2, 3]) for (const along of [0, 1, -1, 2, -2, 3, -3]) for (const side of [1, -1]) for (let h = 0; h < 2 && out.length < n; h++) {
      const a = Math.floor(c.x + r[0] * side * k + c.t[0] * along), d = Math.floor(c.z + r[2] * side * k + c.t[2] * along), b = y + h, key = a + ',' + b + ',' + d;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!w.inBounds(a, b, d) || !isReplaceable(w.get(a, b, d)) || TRACK12.isTrack(w.get(a, b, d)) || g.intersectsPlayer(a, b, d, B.STONE)) break;
      out.push([a, b, d]);
    }
    return out;
  },

  // ---------- Moverse ----------
  // El tren de c, de un extremo al otro: [{ c, k }] (k: 1 si su morro mira hacia el primero de la lista).
  consist(c) {
    let a = c, from = null;
    for (;;) { const n = a.links.find((o) => o !== from); if (!n || n === c) break; from = a; a = n; }
    const out = [];
    let prev = null;
    while (a) {
      const next = a.links.find((o) => o !== prev);
      out.push({ c: a, k: prev ? a.hook.get(prev).end : next ? -a.hook.get(next).end : 1 });
      prev = a; a = next;
    }
    return out;
  },

  stepTrains(dt) {
    const done = new Set(this.stepped || []);
    this.stepped = null;
    for (const c of this.list.slice()) if (c.rail && !done.has(c) && this.list.includes(c)) for (const q of this.stepTrain(c, dt)) done.add(q);
    this.bumpCarts();
    if (this.lateSwitch && this.lateSwitch.size) for (const [k, p] of [...this.lateSwitch]) if (!(BLOCKS[this.g.world.get(...p)].turnout ? this.pointsBusy(...p) : this.trainOver(...p))) { this.lateSwitch.delete(k); this.g.updatePower(...p); }
  },

  // Por la vía desde ref hacia dir: a cuánto está el centro de la próxima estación (vía impulsora apagada) y el final.
  lookAhead(ref, dir, max) {
    let pc = ref.piece, d = dir, dist = -(d > 0 ? ref.s : pc.len - ref.s), leaving = ref.leaving;
    while (dist < max) {
      if (pc.boost === 0) leaving = false;
      else if (pc.boost < 0 && !leaving && dist + pc.len / 2 > -0.05) return { station: dist + pc.len / 2, end: Infinity };
      dist += pc.len;
      const nx = this.next(pc, d > 0 ? 1 : 0);
      if (!nx) return { station: Infinity, end: dist };
      pc = nx.piece; d = nx.end === 0 ? 1 : -1;
    }
    return { station: Infinity, end: Infinity };
  },

  // Un paso del tren de c0. Devuelve sus vehículos.
  stepTrain(c0, dt) {
    const g = this.g, K = TRAIN_CFG;
    if (this.dirty) for (const c of this.train(c0)) this.resnapTrain(c);
    if (!c0.piece) { this.fall(c0, dt); return [c0]; }
    const T = this.consist(c0), all = T.map((q) => q.c), motors = T.filter((q) => q.c.loco);
    let M = 0, V = 0, slope = 0;
    for (const { c, k } of T) { const m = this.mass(c), s = c.front * k; M += m; V += c.v * s * m; slope += c.t[1] * s * m; }
    V /= M; slope /= M;   // (V: la velocidad del tren hacia el primero de la lista)

    // Los mandos de quien conduce, iguales en todas las locomotoras del tren.
    let boss = motors.find((q) => q.c.loco.thr > 0) || motors[0], brake = 0, driven = false;
    for (const q of motors) {
      const c = q.c, ctl = c === this.riding ? this.trainCtl : c.rider ? this.remoteCtl(c) : null;
      if (c === this.riding || c.rider) driven = true;
      if (!ctl) continue;
      const L = c.loco;
      if (boss !== q) { L.thr = boss.c.loco.thr; L.gear = boss.c.loco.gear * boss.k * q.k; L.stop = boss.c.loco.stop; boss = q; }
      if (ctl.forward) {
        const look = ctl.dir || g.lastDir || { x: 0, z: -1 }, b = this.bodyDir(c);
        if (L.thr === 0) L.gear = Math.abs(V) > 0.5 ? Math.sign(V) * q.k : look.x * b[0] + look.z * b[2] >= 0 ? 1 : -1;
        L.thr = Math.min(1, L.thr + 0.5 * dt); L.stop = false;
      }
      if (ctl.back) { if (L.thr > 0) L.thr = Math.max(0, L.thr - 1.2 * dt); else brake = 3.5; }
    }
    const L = boss && boss.c.loco, D = L ? L.gear * boss.k : 0;
    for (const q of motors) if (q !== boss) { q.c.loco.thr = L.thr; q.c.loco.gear = D * q.k; q.c.loco.stop = L.stop; }

    // Parado en una estación: espera a que le llegue la energía.
    const held = all.find((c) => c.hold);
    if (held) {
      if (held.piece.boost < 0) { for (const c of all) c.v = 0; if (all.some((c) => !c.mesh)) all.forEach((c) => this.placeTrain(c)); if (!L || L.thr > 0 || !driven) return all; }
      held.hold = false; held.leaving = true;
    }

    // Fuerzas: la cuesta y el rozamiento; el motor y los frenos, lo que haga falta para la velocidad pedida (y hasta donde
    // llegan). Con el regulador a cero rueda libre y, parado, echa el freno.
    const ext = -K.gravity * slope - Math.sign(V) * (K.friction + K.drag * V * V);
    let a = ext;
    if (L) {
      const F = motors.reduce((n, q) => n + q.c.rail.force, 0) / M, BR = Math.max(...motors.map((q) => q.c.rail.brake)), S = boss.c.rail;
      if (L.stop) brake = 3;
      if (L.thr > 0) {
        const want = L.thr * Math.min(...motors.map((q) => q.c.rail.max)), along = V * D;
        const net = Math.max(-1.5, Math.min(S.acc * (0.4 + 0.6 * L.thr), (want - along) * 2));
        a = ext + Math.max(-BR, Math.min(F, net - ext * D)) * D;
      } else if (brake || Math.abs(V) < 0.3) {
        const stop = -V / Math.max(dt, 1e-3), net = Math.max(-(brake || 3), Math.min(brake || 3, stop));
        a = ext + Math.max(-BR, Math.min(BR, net - ext));
      }
    } else if (Math.abs(V) < 0.05 && Math.abs(K.gravity * slope) < 0.4) { a = 0; V = 0; }
    V += a * dt;

    const dir = V ? Math.sign(V) : D || 1, head = dir > 0 ? T[0] : T[T.length - 1], ref = head.c;
    let pd = dir * head.k * ref.front, ds = Math.abs(V) * dt;
    if (ref.leaving && ref.piece.boost === 0) ref.leaving = false;
    if (V) {
      // Estación (y, sin nadie a los mandos, el final de la vía): frena a tiempo, sin brusquedad.
      const ahead = this.lookAhead(ref, pd, Math.min(120, V * V / (2 * K.comfort) + ref.rail.L));
      const limit = (d) => Math.max(0.2, Math.sqrt(2 * K.comfort * Math.max(0, d)));
      if (ahead.station < Infinity && (L || ref.piece.boost < 0)) {
        V = dir * Math.max(Math.min(Math.abs(V), limit(ahead.station)), Math.abs(V) - 9 * dt); ds = Math.abs(V) * dt;
        if (ds >= ahead.station - 0.01) { ds = Math.max(0, ahead.station); V = 0; ref.hold = true; if (this.hear(ref.x, ref.z)) Sound.block('step', 'metal'); }
      }
      if (L && !driven && L.thr > 0 && ahead.end < Infinity) {
        const d = ahead.end - ref.rail.L / 2 - 0.4;
        V = dir * Math.max(Math.min(Math.abs(V), limit(d)), Math.abs(V) - 9 * dt); ds = Math.abs(V) * dt;
        if (d < 0.05) { V = 0; ds = 0; for (const q of motors) q.c.loco.thr = 0; }
      }
      if (!L && ref.piece.boost > 0) V += dir * CART.boost / M * dt;
      // En curva, si va más deprisa de lo que aguanta: chirría y frena.
      if (ref.piece.rho < Infinity) {
        const side = V * V / ref.piece.rho - 9.8 * Math.tan(this.sample(ref.piece, ref.s).beta);
        if (side > CART.grip) { V -= dir * Math.min(Math.abs(V), Math.min(10, (side - CART.grip) * 0.5) * dt); ref.squealT -= dt; this.squeal(ref, dt); }
        else ref.squealT = 0;
      } else ref.squealT = 0;
    }
    if (ds > 0) {
      // Lo que hay delante del morro: el final de la vía u otro tren.
      const nose = this.walk(ref, pd, ref.rail.L / 2 + ds);
      if (nose.ok && nose.trail.length && !this.trailPoints(nose.trail, all)) nose.ok = false;
      if (!nose.ok) {
        if (Math.abs(V) > 1 && this.hear(ref.x, ref.z)) Sound.block('place', 'metal');
        ds = 0; V = 0; if (L) for (const q of motors) q.c.loco.thr = 0;
      } else {
        const f = this.sample(nose.piece, nose.s), out = TRACK12.v.mul(f.t, nose.front);
        for (const o of this.list) {
          if (!o.rail || all.includes(o) || !this.overTrain(o, f.p)) continue;
          const along = TRACK12.v.dot(o.t, out), rel = Math.abs(V) - o.v * along;
          if (rel <= 0) continue;
          const U = this.consist(o), mo = U.reduce((n, q) => n + this.mass(q.c), 0), J = 1.15 * rel;
          if (Math.abs(along) < 0.3) V = 0;   // (de través, en un cruce: se para)
          else {
            const vo = o.v * along + J * M / (M + mo), me = U.find((q) => q.c === o), head2 = vo * Math.sign(along) * o.front * me.k;
            V = dir * (Math.abs(V) - J * mo / (M + mo));
            for (const q of U) { q.c.v = head2 * q.k * q.c.front; q.c.hold = false; }
          }
          if (L) for (const q of motors) q.c.loco.thr = 0;
          if (rel > 0.8 && this.hear(ref.x, ref.z)) Sound.block('break', 'metal');
          ds = 0; break;
        }
      }
    }
    // Avanza el primero y, detrás, cada uno a su distancia por la vía.
    const order = dir > 0 ? T : T.slice().reverse(), gaps = all.some((c) => [...c.hook.values()].some((h) => h.ln.gap > 0));
    if (ds > 0 || gaps || this.dirty || all.some((c) => !c.mesh)) {
      const was = all.map((c) => [c.x, c.z]);
      this.advance(ref, pd * ds);
      for (let i = 1; i < order.length; i++) {
        const p = order[i - 1].c, n = order[i].c, h = p.hook.get(n);
        h.ln.gap = Math.max(0, h.ln.gap - 1.5 * dt);
        const q = this.walk(p, p.front * h.end, (p.rail.L + n.rail.L) / 2 + h.ln.gap);
        if (!q.ok) { this.unhook(p, n); break; }   // (han quitado la vía entre los dos)
        n.piece = q.piece; n.s = q.s; n.front = -q.front * n.hook.get(p).end;
      }
      for (const { c, k } of T) { c.roll = ((c.roll || 0) + dir * ds * k) % 1e4; this.placeTrain(c); }
      all.forEach((c, i) => { c.moved = [c.x - was[i][0], c.z - was[i][1]]; });
    } else for (const c of all) c.moved = null;
    for (const { c, k } of T) c.v = V * k * c.front;
    // Las juntas de la vía, desde dentro.
    if (this.riding && all.includes(this.riding)) { this.jointT = (this.jointT || 0) + ds; if (this.jointT > K.joint) { this.jointT = 0; Sound.block('step', 'metal'); } }
    return all;
  },

  // Tras cambiar las vías: su pieza, otra vez (puede haber quedado del revés). Sin vía, se suelta y cae.
  resnapTrain(c) {
    if (!c.piece) return;
    const f = this.sample(c.piece, c.s), r = this.snap(f.p[0], f.p[1], f.p[2], 0.5);
    if (!r) {
      for (const o of c.links.slice()) this.unhook(c, o);
      c.vx = c.t[0] * c.v; c.vy = 0; c.vz = c.t[2] * c.v; c.piece = null; c.v = 0; c.hold = false;
      if (c.loco) c.loco.thr = 0;
      return;
    }
    if (r.piece.key !== c.piece.key && TRACK12.v.dot(this.sample(r.piece, r.s).t, f.t) < 0) { c.front *= -1; c.v *= -1; c.t = TRACK12.v.mul(c.t, -1); }
    if (r.piece.key !== c.piece.key) c.s = r.s;
    c.piece = r.piece;
  },

  // Las vagonetas contra los trenes: el tren pesa mucho más y las aparta (o rebotan en él).
  bumpCarts() {
    const v = TRACK12.v, trains = this.list.filter((o) => o.rail);
    if (!trains.length) return;
    for (const c of this.list.filter((q) => !q.rail && q.piece)) for (const o of trains) {
      const lt = this.overTrain(o, [c.x, c.y, c.z], 0.5);
      if (!lt) continue;
      const out = v.mul(o.t, Math.sign(lt)), ca = v.dot(c.t, out);
      if (Math.abs(ca) < 0.3) continue;
      const vo = o.v * v.dot(o.t, out), vc = c.v * ca, rel = vo - vc;
      if (rel > 0) {
        if (this.bomb(c) && rel > this.hitLimit(c)) this.light(c, 0.001);
        if (rel > 1.5 && this.hear(c.x, c.z)) Sound.block('place', 'metal');
        c.v = (vo + 0.4 * rel) / ca;
      }
      const free = this.advance(c, Math.sign(ca) * Math.min(1, (o.rail.L / 2 + 0.5 - Math.abs(lt)) / Math.abs(ca)));
      this.place(c);
      if (!free && vo > 0) for (const q of this.train(o)) { q.v = 0; if (q.loco) q.loco.thr = 0; }   // (la vagoneta no puede apartarse: para el tren)
    }
  },

  // ---------- Quien va dentro ----------
  // Los ojos: en su asiento o, conduciendo uno de dos cabinas, en la de delante según la marcha.
  trainEye(c) {
    const v = TRACK12.v, d = this.bodyDir(c), r = v.cross(c.up, d), e = c.rail.eye, s = c.rail.both && c.loco && c.loco.gear < 0 ? -1 : 1;
    return v.add(v.add([c.x, c.y, c.z], v.mul(r, e[0] * s)), v.add(v.mul(c.up, e[1]), v.mul(d, e[2] * s)));
  },

  leaveTrain(c) {
    const g = this.g, w = g.world, v = TRACK12.v, e = this.trainEye(c), d = this.bodyDir(c), r = v.cross(c.up, d), k = v.dot(v.sub(e, [c.x, c.y, c.z]), d);
    const base = v.add([c.x, c.y, c.z], v.mul(d, k)), y0 = Math.floor(base[1] + 0.01), free = (x, y, z) => w.inBounds(x, y, z) && !BLOCKS[w.get(x, y, z)].solid && !BLOCKS[w.get(x, y + 1, z)].solid;
    // (Primero, a un andén; si no lo hay, al suelo.)
    for (const y of [y0 + 1, y0]) for (const far of [0.32, 1.2]) for (const side of [-1, 1]) {
      const x = base[0] + r[0] * side * (c.rail.W / 2 + far), z = base[2] + r[2] * side * (c.rail.W / 2 + far), X = Math.floor(x), Z = Math.floor(z);
      if (free(X, y, Z) && (y === y0 || BLOCKS[w.get(X, y - 1, Z)].solid)) { g.player.pos.set(x, y + 0.02, z); g.player.vel.set(0, 0, 0); return; }
    }
    g.player.pos.set(base[0], c.y + c.rail.H + 0.05, base[2]); g.player.vel.set(0, 0, 0);
  },

  // Bocina, silbato o campana (clic izquierdo conduciendo).
  horn(c) {
    if (!c.loco) return;
    if (this.remote) this.ask('horn', { i: c.id }); else c.hornT = 0.5;
    this.hornSound(c);
  },
  hornSound(c) {
    const P = this.g.player.pos, d = Math.hypot(c.x - P.x, c.z - P.z);
    if (d < 90) Sound.trainHorn(c.rail.horn, 1 - d / 95);
  },

  // Humo, resoplido y traqueteo de los motores.
  trainFx(c, dt, thr) {
    if (c.hornT > 0) c.hornT -= dt;
    const g = this.g, S = c.rail, v = TRACK12.v;
    if (!S.smoke || !c.mesh || !c.mesh.visible) return;
    c.smokeT = (c.smokeT || 0) - dt;
    if (c.smokeT <= 0 && g.particles && CONFIG.graphics.particles && (thr > 0 || c.kind === 'vapor')) {
      c.smokeT = thr > 0 ? (c.kind === 'vapor' ? 0.12 : 0.3) - thr * 0.06 : 0.7;
      const d = this.bodyDir(c), p = v.add([c.x, c.y, c.z], v.add(v.mul(c.up, S.smoke[1]), v.mul(d, S.smoke[2]))), q = (c.kind === 'vapor' ? 0.62 : 0.3) + Math.random() * 0.2;
      g.particles.spawn({ x: p[0], y: p[1], z: p[2], vx: (Math.random() - 0.5) * 0.5 + c.t[0] * c.v * 0.3, vy: 1.8 + thr * 1.5, vz: (Math.random() - 0.5) * 0.5 + c.t[2] * c.v * 0.3,
        life: c.kind === 'vapor' ? 2.4 : 1.2, size: c.kind === 'vapor' ? 0.5 : 0.25, grow: 1.1, drag: 0.6, uv: Particles.wholeTile(T_SMOKE), r: q, g: q, b: q, kind: 1 });
    }
    if (c.kind !== 'vapor' || !thr) return;
    c.chuffD = (c.chuffD || 0) + Math.abs(c.v) * dt;   // (cuatro golpes de vapor por vuelta de rueda, y a más velocidad, menos)
    if (c.chuffD > Math.max(0.8, Math.abs(c.v) * 0.16)) { c.chuffD = 0; const d = Math.hypot(c.x - g.player.pos.x, c.z - g.player.pos.z); if (d < 40) Sound.chuff(1 - d / 45); }
  },

  // El jugador contra un vehículo grande: no se atraviesa (ni se empuja andando), aparta al que pilla y encima se puede ir.
  collidePlayerTrain(c) {
    const p = this.g.player, P = p.pos, pr = CONFIG.player.width / 2, S = c.rail, dx = P.x - c.x, dz = P.z - c.z;
    if (dx * dx + dz * dz > (S.L / 2 + 2) ** 2) return;
    const h = Math.hypot(c.t[0], c.t[2]) || 1, tx = c.t[0] / h, tz = c.t[2] / h, rx = -tz, rz = tx, lt = dx * tx + dz * tz, lr = dx * rx + dz * rz;
    const y = c.y + lt * c.t[1] / h, ovT = S.L / 2 - 0.1 + pr - Math.abs(lt), ovR = S.W / 2 + pr - Math.abs(lr), top = y + S.H;
    if (ovT <= 0 || ovR <= 0 || P.y >= top + 0.05 || P.y + CONFIG.player.height <= y) return;
    if (P.y > top - 0.5 && p.vel.y <= 0.01) { P.y = top; p.vel.y = 0; p.onGround = true; if (c.moved) { P.x += c.moved[0]; P.z += c.moved[1]; } return; }
    const push = (ax, az, ov, side, vMin) => {
      P.x += ax * side * ov; P.z += az * side * ov;
      const u = (p.vel.x * ax + p.vel.z * az) * side;
      if (u < vMin) { p.vel.x += ax * side * (vMin - u); p.vel.z += az * side * (vMin - u); }
    };
    if (ovT < ovR) { const side = Math.sign(lt) || 1; push(tx, tz, ovT, side, Math.max(0, c.v * side)); } else push(rx, rz, ovR, Math.sign(lr) || 1, 0);
  },

  // Rayo contra su caja, en sus ejes: distancia o null.
  rayTrain(c, o, dir) {
    const v = TRACK12.v, d = this.bodyDir(c), r = v.cross(c.up, d), S = c.rail, q = [o.x - c.x, o.y - c.y, o.z - c.z], D = [dir.x, dir.y, dir.z], L = (a) => ({ x: v.dot(a, r), y: v.dot(a, c.up), z: v.dot(a, d) });
    const hit = rayBox(L(q), L(D), [-S.W / 2, 0.1, -S.L / 2 + 0.05, S.W / 2, S.H, S.L / 2 - 0.05]);
    return hit ? hit.t : null;
  },

  // Invitado: los bogies, sobre su copia de las vías.
  remoteBogies(c) {
    const v = TRACK12.v;
    c.bogies = [1, -1].map((e) => {
      const p = v.add([c.x, c.y, c.z], v.mul(c.t, e * c.rail.hb)), r = this.snap(p[0], p[1], p[2], 0.5);
      if (!r) return { p, up: c.up, t: c.t };
      const f = this.sample(r.piece, r.s);
      return { p, up: f.up, t: v.dot(f.t, c.t) < 0 ? v.mul(f.t, -1) : f.t };
    });
  },
});
