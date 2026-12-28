'use strict';

// =====================================================================
//  Lo que se mueve (blocks-v12.js, MOVE12): agujas de reloj, péndulo, campanas, aspas de molino y norias. El bloque
//  es la parte fija; la que se mueve se dibuja aparte y se anima aquí, como el botafumeiro (ambient.js). Cada jugador
//  lo anima por su cuenta: las agujas marcan la hora del juego, las aspas giran siempre (más con temporal) y las norias
//  si les llega el agua. En la partida no se guarda nada más que los bloques.
// =====================================================================

// Hasta dónde se animan (bloques en horizontal; en vertical, toda la altura): más allá, solo la parte fija.
const MOVERS_RANGE = 72;
// Las grandes (aspas, multipala, norias...) se animan desde más lejos: se ven de lejos.
const MOVERS_FAR = 160, MOVERS_BIG = new Set(['sails', 'fan', 'wheel', 'noria', 'ferris', 'carousel']);
// Campanas que dan la hora: las que tienen un reloj de torre a menos de esto (bloques).
const CHIME_NEAR = 32;

class Movers {
  constructor(game) {
    this.g = game;
    this.items = new Map();   // celda -> pieza a la vista
    this.geos = new Map();    // geometrías por clase de pieza
    this.mat = new THREE.MeshBasicMaterial({ map: Textures.texture, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
  }

  reset() {
    for (const m of this.items.values()) this.drop(m);
    this.items.clear();
    for (const a of this.anims || []) { this.g.scene.remove(a.group); a.mat.dispose(); }
    this.anims = [];
  }

  drop(m) { this.g.scene.remove(m.root); m.mat.dispose(); if (m.jetMat) m.jetMat.dispose(); }

  // Llamado al repasar los bloques de alrededor (Game.scanEmitters).
  see(x, y, z, def) {
    const k = this.g.cellKey(x, y, z);
    let m = this.items.get(k);
    if (m && m.id !== def.id) { this.drop(m); this.items.delete(k); m = null; }
    if (!m) { m = this.make(x, y, z, def); this.items.set(k, m); }
    m.seen = true;
    this.applySize(m);
    m.mat.color.setScalar(Math.max(0.12, this.g.brightnessAt(x, y, z)));
    if (m.kind === 'wheel' || m.kind === 'noria') m.wet = this.wheelWet(m);
    return m;
  }

  // Tamaño elegido (en la capa de formas: Game.placeBlock).
  applySize(m) {
    const sizes = m.spec.sizes, i = sizes ? this.g.world.shape.get(this.g.cellKey(m.x, m.y, m.z)) || 0 : 0;
    m.scale = sizes ? sizes[i] || 1 : 1;
    m.root.scale.setScalar(m.scale);
    // Más pequeña, la rueda o las aspas se acercan a la pared lo que encogen por detrás: el cubo sigue tocando el eje.
    const back = { wheel: 0.45, noria: 0.45, sails: 0.15, fan: 0.1 }[m.kind] || 0, d = back * (1 - m.scale), [fx, fz] = DIR_XZ[m.spec.f], [px, py, pz] = m.spec.pivot;
    m.root.position.set(m.x + px - fx * d, m.y + py, m.z + pz - fz * d);
  }

  // Al cambiarle el tamaño: enseguida, sin esperar al próximo repaso.
  refresh(x, y, z) {
    const m = this.items.get(this.g.cellKey(x, y, z));
    if (m) { this.applySize(m); if (m.kind === 'wheel' || m.kind === 'noria') m.wet = this.wheelWet(m); }
  }

  endScan() {
    for (const [k, m] of this.items) { if (!m.seen) { this.drop(m); this.items.delete(k); } m.seen = false; }
    // Las muelas muelen si cerca gira algo que las mueva.
    const drivers = [...this.items.values()].filter((m) => (m.kind === 'sails' || m.kind === 'fan' || m.kind === 'wheel' || m.kind === 'noria') && m.speed > 0.1);
    for (const m of this.items.values()) if (m.kind === 'millstone') m.driven = drivers.some((d) => Math.hypot(d.x - m.x, d.y - m.y, d.z - m.z) < 8);
  }

  // Harina: un poco de polvo blanco que sale por el borde de la muela al moler.
  flour(m, dt) {
    if (m.speed < 0.3 || !CONFIG.graphics.particles) return;
    m.dust = (m.dust || 0) - dt;
    if (m.dust > 0) return;
    m.dust = 0.25;
    const a = Math.random() * Math.PI * 2, l = Math.max(0.4, this.g.brightnessAt(m.x, m.y, m.z));
    this.g.particles.spawn({ x: m.x + 0.5 + Math.cos(a) * 0.45, y: m.y + 0.33, z: m.z + 0.5 + Math.sin(a) * 0.45, vx: Math.cos(a) * 0.2, vy: 0.05, vz: Math.sin(a) * 0.2,
      life: 1.2, size: 0.06, grav: 0.4, uv: Particles.wholeTile(T_SMOKE), r: 0.95 * l, g: 0.93 * l, b: 0.88 * l, kind: 1 });
  }

  // Noria de cangilones girando: los cántaros vierten arriba, en una acequia que esté al lado de lo alto de la rueda (a
  // un bloque o dos del plano de la rueda, a la altura de lo alto o uno más abajo). Cada 3 segundos, si está vacía. (En red,
  // solo el anfitrión, que manda el cambio a los demás.)
  pour(m, dt) {
    const g = this.g, w = g.world;
    m.pourT = (m.pourT || 0) - dt;
    if (m.pourT > 0) return;
    m.pourT = 3;
    const s = m.scale || 1, o = m.root.position, top = o.y + m.size * s, [ax, az] = DIR_XZ[(m.spec.f + 1) % 4], [fx, fz] = DIR_XZ[m.spec.f];
    // Unas gotas cayendo desde arriba.
    if (CONFIG.graphics.particles) for (let i = 0; i < 6; i++) g.particles.spawn({ x: o.x + (Math.random() - 0.5) * 0.6, y: top + 0.2, z: o.z + (Math.random() - 0.5) * 0.6, vx: 0, vy: 0.3, vz: 0,
      life: 0.9, size: 0.06, grav: 9.8, uv: Particles.wholeTile(T_DROP), r: 0.8, g: 0.85, b: 0.95, kind: 4 });
    if (g.net.active && !g.net.isHost) return;
    for (const dy of [0, -1, 1]) for (const along of [0, 1, -1]) for (const out of [1, 2, -1, -2]) {
      const x = Math.floor(o.x + ax * along + fx * out * -1 + 0), y = Math.floor(top) + dy, z = Math.floor(o.z + az * along - fz * out);
      if (!w.inBounds(x, y, z) || !BLOCKS[w.get(x, y, z)].acequia) continue;
      if (!w.wetAt(x, y, z)) g.setFluid(x, y, z, B.WATER);
      return;
    }
  }

  // Geometría de varias piezas: cada una, cajas (en bloques, respecto al eje) giradas un ángulo alrededor de z (y, si
  // hace falta, inclinadas un poco alrededor de su largo: las palas del multipala).
  // eps: ensanchar cada caja un pelo distinto (para las que se solapan con caras en el mismo plano, como las tablas de un
  // aro); sin eps, las medidas exactas (las piezas que ya están pensadas para no tocarse justo, como las aspas).
  build(parts, eps = true) {
    const pos = [], uv = [], col = [], idx = [];
    const v = new THREE.Vector3(), M = new THREE.Matrix4(), Y = new THREE.Matrix4();
    // Cada caja, un pelo más grande que las demás (lo justo para que no se vea): las tablas giradas de un aro o de una
    // plataforma se solapan con las caras en el mismo plano, y dos caras así parpadean.
    let n = 0;
    for (const { boxes, rz = 0, ry = 0 } of parts) {
      M.makeRotationZ(rz); if (ry) M.multiply(Y.makeRotationY(ry));
      const mb = new MeshBuilder(true, 64);
      for (const [b0, t] of boxes) {
        const e = eps ? (n++ % 17) * 0.0025 : 0, b = [b0[0] - e, b0[1] - e, b0[2] - e, b0[3] + e, b0[4] + e, b0[5] + e];
        const box = { b, skip: -1, o: [b[0], b[1], b[2]], s: [1 / Math.max(1, b[3] - b[0]), 1 / Math.max(1, b[4] - b[1]), 1 / Math.max(1, b[5] - b[2])] };
        for (let fi = 0; fi < 6; fi++) mb.boxFace(0, 0, 0, fi, t, FACES[fi].shade, 0, box);
      }
      const B = mb.toBuffers(), base = pos.length / 3;
      for (let i = 0; i < B.pos.length; i += 3) { v.set(B.pos[i], B.pos[i + 1], B.pos[i + 2]).applyMatrix4(M); pos.push(v.x, v.y, v.z); }
      for (const a of B.uv) uv.push(a);
      for (const a of B.col) col.push(a);
      for (const a of B.idx) idx.push(a + base);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }

  // Fuente danzante: los chorros, como los de los surtidores regulables (blocks-v10.js): agua con franjas que corren (su
  // casilla animada, PARK11.tex.jetUp / jetDown, de 8 fotogramas seguidos en la fila del atlas: el fotograma lo pone el
  // shader de jetMat, corriendo la textura). part 'mid': el chorro recto del centro (level 0-17: de 0,2 a 3,6 de alto);
  // 'arc': un arco que sale del borde de la pila (x = 0,34) y cae a D bloques de ahí (D de -0,68, cruzando por encima del
  // centro hasta el otro lado, a 2,6: fuera de la pila, hasta el suelo), con la cresta a h por encima de la boquilla.
  danceGeo(part, a, b) {
    const key = 'dance:' + part + ':' + a + ':' + b;
    if (this.geos.has(key)) return this.geos.get(key);
    const up = PARK11.tex.jetUp, down = PARK11.tex.jetDown, boxes = [];
    if (part === 'mid') {
      const H = 0.2 + a * 0.2, w = 0.05;
      for (let y = 0; y < H; y += 0.5) boxes.push([[-w, y, -w, w, Math.min(H, y + 0.5), w], up]);
    } else {
      const D = -0.68 + a * 0.1, x0 = 0.34, x1 = x0 + D, y1 = x1 > 0.5 ? -0.25 : 0, h = Math.max(0.1 + b * 0.1, y1 + 0.1), w = 0.035;
      // (Tramos de un dieciseisavo, más o menos, a lo largo del arco: los largos, con más; si no, se ven a escalones.)
      const N = Math.max(18, Math.ceil((Math.abs(D) + 2 * h) * 14));
      // Parábola por la boquilla (0, 0), con la cresta a h y que acaba en (x1, y1): y = B t + A t².
      const Bq = 2 * h * (1 + Math.sqrt(Math.max(0, 1 - y1 / h))), Aq = -(Bq * Bq) / (4 * h), at = (t) => [x0 + D * t, Bq * t + Aq * t * t];
      for (let i = 0; i < N; i++) {
        const [xa, ya] = at(i / N), [xb, yb] = at((i + 1) / N);
        boxes.push([[Math.min(xa, xb), Math.min(ya, yb) - w, -w, Math.max(xa, xb), Math.max(ya, yb) + w, w], yb >= ya ? up : down]);
      }
    }
    const g = this.build([{ boxes }], false);
    this.geos.set(key, g);
    return g;
  }
  // El material de los chorros: como el de las piezas, pero con la textura corrida al fotograma del agua (uno para todas
  // las fuentes: el fotograma, en this.jetOff).
  jetMaterial() {
    if (this.jetMat) return this.jetMat;
    this.jetOff = { value: 0 };
    const m = this.mat.clone();
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uJetOff = this.jetOff;
      sh.vertexShader = 'uniform float uJetOff;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_UV\n  vUv.x += uJetOff;\n#endif');
    };
    m.customProgramCacheKey = () => 'danceJet';
    return (this.jetMat = m);
  }

  // Las piezas de cada clase. Referencia: eje a lo largo de z, de cara a z- (lo de delante, en z negativas).
  geometry(kind, size) {
    const key = kind + ':' + size;
    if (this.geos.has(key)) return this.geos.get(key);
    const T = MOVE12.tiles, s = size, out = {};
    const ring = (n, R, w, h, z0, z1, t, off = 0) => Array.from({ length: n }, (_, k) => ({ boxes: [[[-w / 2, R - h / 2, z0, w / 2, R + h / 2, z1], t]], rz: (k / n) * Math.PI * 2 + off }));
    if (kind === 'dance') {
      // Las boquillas (los chorros, aparte: danceGeo).
      out.nozzle = this.build([{ boxes: [[[-0.06, -0.02, -0.06, 0.06, 0.04, 0.06], T.iron]] }]);
    } else if (kind === 'vane') {
      // Flecha (hacia x+) con su cola y un gallo encima.
      out.spin = this.build([{ boxes: [
        [[-0.42, -0.03, -0.03, 0.36, 0.03, 0.03], T.iron], [[0.36, -0.09, -0.02, 0.42, 0.09, 0.02], T.iron], [[0.42, -0.05, -0.02, 0.48, 0.05, 0.02], T.iron],
        [[-0.5, -0.15, -0.015, -0.3, 0.15, 0.015], T.iron], [[-0.13, 0.03, -0.02, 0.13, 0.2, 0.02], T.iron], [[0.1, 0.17, -0.02, 0.19, 0.3, 0.02], T.iron],
        [[-0.24, 0.1, -0.02, -0.11, 0.33, 0.02], T.iron], [[-0.05, -0.06, -0.05, 0.05, 0.06, 0.05], T.bronze]] }]);
    } else if (kind === 'carousel') {
      // Plataforma y techo (polígonos de dieciséis lados: tablas giradas), mástil, barras de los caballos; los caballitos,
      // aparte (suben y bajan).
      // (tl: una casilla, o dos que se alternan tabla a tabla: los gajos rojos y blancos del toldo)
      const R = size, ring = (r, y0, y1, tl) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ boxes: [[[-r, y0, -r * 0.2, r, y1, r * 0.2], Array.isArray(tl) ? tl[k % 2] : tl]], ry: (k * Math.PI) / 8 }));
      const parts = [...ring(R, 0.05, 0.3, T.wood), ...ring(R + 0.2, 3.1, 3.35, [T.awnR, T.awnW]), ...ring(R * 0.75, 3.35, 3.6, [T.awnW, T.awnR]), ...ring(R * 0.45, 3.6, 3.85, [T.awnR, T.awnW]),
        ...ring(R * 0.18, 3.85, 4.1, T.awnR), { boxes: [[[-0.25, 0.3, -0.25, 0.25, 3.1, 0.25], T.bronze], [[-0.06, 4.1, -0.06, 0.06, 4.5, 0.06], T.bronze]] }];
      for (let k = 0; k < 8; k++) parts.push({ boxes: [[[R * 0.72 - 0.03, 0.3, -0.03, R * 0.72 + 0.03, 3.1, 0.03], T.bronze]], ry: (k * Math.PI) / 4 });
      out.spin = this.build(parts);
      out.horse = this.build([{ boxes: [[[-0.36, 0.95, -0.11, 0.3, 1.22, 0.11], T.horse], [[0.22, 1.12, -0.08, 0.4, 1.48, 0.08], T.horse], [[0.36, 1.32, -0.07, 0.52, 1.46, 0.07], T.horse],
        [[-0.32, 0.62, -0.1, -0.24, 0.95, -0.04], T.horse], [[-0.32, 0.62, 0.04, -0.24, 0.95, 0.1], T.horse], [[0.16, 0.62, -0.1, 0.24, 0.95, -0.04], T.horse], [[0.16, 0.62, 0.04, 0.24, 0.95, 0.1], T.horse],
        [[-0.5, 1.0, -0.03, -0.36, 1.18, 0.03], T.wood], [[-0.12, 1.22, -0.13, 0.08, 1.27, 0.13], T.awning]] }]);
    } else if (kind === 'ferris') {
      // Rueda (en el plano x-y, eje a lo largo de z) con dos aros, radios y cubo; las patas (fijas) y las cabinas, aparte.
      const R = size, n = 24, seg = (2 * Math.PI * R) / n + 0.08, parts = [];
      for (const z of [-0.5, 0.42]) {
        for (let k = 0; k < n; k++) parts.push({ boxes: [[[-seg / 2, R - 0.1, z, seg / 2, R + 0.1, z + 0.08], T.steel]], rz: (k / n) * Math.PI * 2 });
        for (let k = 0; k < 12; k++) parts.push({ boxes: [[[-0.04, 0.3, z, 0.04, R - 0.1, z + 0.08], T.steel]], rz: (k / 12) * Math.PI * 2 });
      }
      for (let k = 0; k < 12; k++) parts.push({ boxes: [[[-0.05, R - 0.05, -0.5, 0.05, R + 0.05, 0.5], T.steel]], rz: (k / 12) * Math.PI * 2 });
      parts.push({ boxes: [[[-0.3, -0.3, -0.65, 0.3, 0.3, 0.65], T.steel]] });
      out.spin = this.build(parts);
      const H = R + 0.9, legs = [];
      for (const z of [-0.75, 0.75]) for (const s of [-1, 1]) legs.push({ boxes: [[[-0.09, -H / Math.cos(0.32), z - 0.09, 0.09, 0, z + 0.09], T.steel]], rz: s * 0.32 });
      out.legs = this.build(legs);
      out.cabin = this.build([{ boxes: [[[-0.03, -0.45, -0.03, 0.03, 0, 0.03], T.steel], [[-0.38, -1.05, -0.32, 0.38, -0.45, 0.32], T.cabin], [[-0.44, -0.45, -0.38, 0.44, -0.36, 0.38], T.awning]] }]);
    } else if (kind === 'millstone') {
      // Muela de arriba: un disco (cuatro tablas giradas, que hacen un polígono de dieciséis lados) y su eje de hierro.
      const disc = [[[-0.42, 0, -0.17, 0.42, 0.28, 0.17], T.millstone]];
      out.spin = this.build([0, 1, 2, 3].map((k) => ({ boxes: disc, ry: (k * Math.PI) / 8 })).concat([{ boxes: [[[-0.06, 0.28, -0.06, 0.06, 0.42, 0.06], T.iron], [[-0.35, 0.3, -0.04, 0.35, 0.36, 0.04], T.iron]] }]));
    } else if (kind === 'pendulum') {
      // Péndulo largo del reloj de pie alto (en la caja, colgando desde arriba).
      out.pendulum = this.build([{ boxes: [[[-0.02, -0.98, -0.015, 0.02, 0, -0.005], T.bronze], [[-0.1, -1.12, -0.02, 0.1, -0.96, 0], T.bronze]] }]);
    } else if (kind === 'clock' || kind === 'grandfather') {
      out.hour = this.build([{ boxes: [[[-0.045 * s, -0.08 * s, -0.035, 0.045 * s, 0.5 * s, -0.01], T.iron]] }]);
      out.minute = this.build([{ boxes: [[[-0.03 * s, -0.1 * s, -0.06, 0.03 * s, 0.78 * s, -0.035], T.iron], [[-0.06 * s, -0.06 * s, -0.07, 0.06 * s, 0.06 * s, -0.005], T.bronze]] }]);
      // Péndulo del reloj de pie: varilla y lenteja, colgando de su eje (más abajo, tras el cristal).
      if (kind === 'grandfather') out.pendulum = this.build([{ boxes: [[[-0.02, -0.4, -0.015, 0.02, 0, -0.005], T.bronze], [[-0.08, -0.5, -0.02, 0.08, -0.38, 0], T.bronze]] }]);
    } else if (kind === 'bell') {
      // Cabezal de madera, asa y campana (cada vez más ancha hacia abajo, con el borde) y el badajo asomando.
      out.body = this.build([{ boxes: [
        [[-0.48 * s, -0.04 * s, -0.09 * s, 0.48 * s, 0.1 * s, 0.09 * s], T.wood], [[-0.06 * s, -0.1 * s, -0.06 * s, 0.06 * s, -0.04 * s, 0.06 * s], T.bronze],
        [[-0.16 * s, -0.27 * s, -0.16 * s, 0.16 * s, -0.1 * s, 0.16 * s], T.bronze], [[-0.2 * s, -0.48 * s, -0.2 * s, 0.2 * s, -0.27 * s, 0.2 * s], T.bronze],
        [[-0.25 * s, -0.65 * s, -0.25 * s, 0.25 * s, -0.48 * s, 0.25 * s], T.bronze], [[-0.3 * s, -0.73 * s, -0.3 * s, 0.3 * s, -0.65 * s, 0.3 * s], T.bronze],
        [[-0.05 * s, -0.8 * s, -0.05 * s, 0.05 * s, -0.73 * s, 0.05 * s], T.iron]] }]);
    } else if (kind === 'sails') {
      // Cuatro aspas (de 5 bloques): palo, bastidor de listones a un lado y la lona.
      // (Ninguna cara en el mismo plano que otra: los listones acaban contra el larguero del borde, que es algo más grueso, y
      // la lona va por dentro de los listones; si no, de lejos parpadean.)
      const sail = [[[-0.09, 0.2, -0.09, 0.09, 5.02, 0.09], T.wood], [[0.1, 1.04, -0.055, 1.19, 4.96, -0.025], T.canvas]];
      for (let y = 1; y <= 5; y += 0.5) sail.push([[0.06, y - 0.05, -0.075, 1.23, y + 0.05, -0.005], T.wood]);
      sail.push([[1.2, 0.93, -0.09, 1.32, 5.07, 0.01], T.wood]);
      out.spin = this.build([0, 1, 2, 3].map((k) => ({ boxes: sail, rz: (k * Math.PI) / 2 })).concat([{ boxes: [[[-0.3, -0.3, -0.25, 0.3, 0.3, 0.15], T.wood]] }]), false);
    } else if (kind === 'fan') {
      // Molino multipala: dieciocho palas de chapa, algo giradas, y su aro.
      const blade = [[[-0.11, 0.25, -0.01, 0.11, 1.5, 0.01], T.zinc]];
      out.spin = this.build(Array.from({ length: 18 }, (_, k) => ({ boxes: blade, rz: (k / 18) * Math.PI * 2, ry: 0.5 }))
        .concat(ring(24, 1.0, 0.3, 0.05, -0.04, 0.04, T.iron), [{ boxes: [[[-0.25, -0.25, -0.2, 0.25, 0.25, 0.1], T.iron]] }]));
    } else {
      // Rueda hidráulica (palas) o noria de cangilones (cántaros de barro): dos aros, radios y cubo.
      const R = s, n = 16, parts = [], seg = (2 * Math.PI * R) / n + 0.05;
      for (const z of [-0.38, 0.3]) {
        parts.push(...ring(n, R, seg, 0.16, z, z + 0.08, T.wood));
        for (let k = 0; k < 8; k++) parts.push({ boxes: [[[-0.05, 0.2, z, 0.05, R - 0.05, z + 0.08], T.wood]], rz: (k / 8) * Math.PI * 2 });
      }
      if (kind === 'wheel') parts.push(...ring(n, R + 0.05, 0.08, 0.6, -0.38, 0.38, T.wood, Math.PI / n));
      else for (let k = 0; k < n; k++) parts.push({ boxes: [[[-0.17, R + 0.06, -0.2, 0.17, R + 0.42, 0.2], T.clay], [[-0.12, R + 0.42, -0.15, 0.12, R + 0.5, 0.15], T.clay]], rz: (k / n) * Math.PI * 2 + Math.PI / n });
      parts.push({ boxes: [[[-0.25, -0.25, -0.45, 0.25, 0.25, 0.45], T.wood]] });
      out.spin = this.build(parts);
    }
    this.geos.set(key, out);
    return out;
  }

  make(x, y, z, def) {
    const g = this.g, spec = def.mover, geo = this.geometry(spec.kind, spec.size), mat = this.mat.clone();
    const root = new THREE.Group(), [px, py, pz] = spec.pivot;
    root.position.set(x + px, y + py, z + pz);
    root.rotation.y = -spec.f * Math.PI / 2;
    const m = { id: def.id, kind: spec.kind, size: spec.size, x, y, z, root, mat, parts: {}, angle: Math.random() * 6, speed: 0, amp: 0, phase: 0, last: 0, wet: false, spec };
    if (spec.kind === 'dance') {
      // Un chorro recto en medio y ocho arcos alrededor (cada uno, en su lado: el de referencia va hacia x+, girado).
      m.extra = [];
      const jm = this.jetMaterial();
      for (let k = 0; k < 9; k++) {
        const side = k > 0, holder = new THREE.Group();
        if (side) holder.rotation.y = (k - 1) * Math.PI / 4;
        const jet = new THREE.Mesh(this.danceGeo(side ? 'arc' : 'mid', side ? 10 : 5, 6), jm), nz = new THREE.Mesh(geo.nozzle, mat);
        if (side) nz.position.x = 0.34;
        holder.add(jet, nz);
        root.add(holder);
        m.extra.push({ holder, jet, k, side, D: 1, h: 0.6, H: 1, key: '' });
      }
      g.scene.add(root);
      return m;
    }
    if (spec.kind === 'carousel' || spec.kind === 'ferris') {
      const frame = new THREE.Group(), spin = new THREE.Group();
      spin.add(new THREE.Mesh(geo.spin, mat));
      root.add(frame); frame.add(spin);
      m.parts.spin = spin; m.extra = [];
      if (spec.kind === 'carousel') {
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4, h = new THREE.Mesh(geo.horse, mat);
          h.position.set(Math.cos(a) * spec.size * 0.72, 0, -Math.sin(a) * spec.size * 0.72); h.rotation.y = a - Math.PI / 2;
          spin.add(h); m.extra.push(h);
        }
      } else {
        frame.position.y = spec.size + 0.9;
        frame.add(new THREE.Mesh(geo.legs, mat));
        for (let k = 0; k < 12; k++) { const c = new THREE.Mesh(geo.cabin, mat); frame.add(c); m.extra.push(c); }
      }
      g.scene.add(root);
      return m;
    }
    for (const name of Object.keys(geo)) {
      const mesh = new THREE.Mesh(geo[name], mat), holder = new THREE.Group();
      holder.add(mesh);
      // El péndulo cuelga más abajo que las agujas.
      if (name === 'pendulum' && spec.kind === 'grandfather') holder.position.set(0, -0.22, 0);
      root.add(holder);
      m.parts[name] = holder;
    }
    g.scene.add(root);
    return m;
  }

  // ¿Llega el agua a las palas? Mira en el plano de la rueda, por debajo del eje, a la altura de su parte baja.
  wheelWet(m) {
    const w = this.g.world, [px, py, pz] = m.spec.pivot, R = m.size * (m.scale || 1), f = m.spec.f;
    const cx = m.x + px, cy = m.y + py, cz = m.z + pz, [ax, az] = DIR_XZ[(f + 1) % 4];
    for (let along = -1; along <= 1; along++) for (const dy of [R - 0.2, R + 0.4]) {
      const x = Math.floor(cx + ax * along), y = Math.floor(cy - dy), z = Math.floor(cz + az * along);
      if (!w.inBounds(x, y, z)) continue;
      const d = BLOCKS[w.get(x, y, z)];
      if (d.liquidKind === 'water' || (w.wetAt && w.wetAt(x, y, z))) return true;
    }
    return false;
  }

  // Rastrillo o persiana que sube (open) o baja: cells, las piezas [x, y, z, o]; cada una se dibuja suelta y se mueve
  // tantos bloques como piezas tenga su columna, en dur segundos; al acabar, done().
  liftAnim(kind, cells, open, dur, done) {
    const L = MOVE12.lifts[kind], geo = [0, 1].map((o) => {
      const key = 'lift:' + kind + o;
      if (!this.geos.has(key)) this.geos.set(key, this.build([{ boxes: L.ref.map((b) => [(o ? [b[2], b[1], b[0], b[5], b[4], b[3]] : b).map((v) => v / 16), L.tile]) }]));
      return this.geos.get(key);
    });
    const cols = new Map();
    for (const [x, , z] of cells) cols.set(x + ',' + z, (cols.get(x + ',' + z) || 0) + 1);
    const g = this.g, group = new THREE.Group(), mat = this.mat.clone(), list = [];
    mat.color.setScalar(Math.max(0.2, g.brightnessAt(cells[0][0], cells[0][1], cells[0][2])));
    for (const [x, y, z, o] of cells) { const me = new THREE.Mesh(geo[o], mat); me.position.set(x, y, z); group.add(me); list.push([me, y, cols.get(x + ',' + z)]); }
    g.scene.add(group);
    (this.anims || (this.anims = [])).push({ group, mat, list, open, t: 0, dur, done });
  }

  updateAnims(dt) {
    if (!this.anims || !this.anims.length) return;
    for (const a of this.anims.slice()) {
      a.t += dt;
      const k = Math.min(1, a.t / a.dur), e = k * k * (3 - 2 * k), up = a.open ? e : 1 - e;
      for (const [me, y, h] of a.list) me.position.y = y + up * h;
      if (k >= 1) { this.g.scene.remove(a.group); a.mat.dispose(); this.anims.splice(this.anims.indexOf(a), 1); if (a.done) a.done(); }
    }
  }

  // Clic derecho en una campana: se pone a tocar.
  ring(x, y, z) {
    // Con monstruos cerca, la campana manda a los vecinos a casa.
    if (!this.g.net.isClient && this.g.monsters.near({ x, y, z }, 90)) this.g.villagers.alarm(x, z, 90);
    const m = this.items.get(this.g.cellKey(x, y, z));
    if (!m) { Sound.bell(BLOCKS[this.g.world.get(x, y, z)].mover.size > 1.5, 1); return; }
    m.big = m.size * (m.scale || 1) > 1.5;
    if (m.amp < 0.15) m.phase = 0;
    m.amp = Math.min(0.9, m.amp + 0.55);
  }

  // Campanadas: al dar la hora (o la media), las campanas que tengan un reloj de torre a menos de CHIME_NEAR bloques
  // tocan tantas veces como la hora (de 1 a 12; a las medias, una). Si el tiempo salta (dormir), solo la última.
  chimes(hours) {
    const half = Math.floor(hours * 2);
    if (this.lastHalf === undefined || half === this.lastHalf) { this.lastHalf = half; return; }
    this.lastHalf = half;
    const n = half % 2 ? 1 : (Math.floor(hours) % 12) || 12, towers = [...this.items.values()].filter((m) => m.spec.tower);
    if (!towers.length) return;
    for (const m of this.items.values()) {
      if (m.kind !== 'bell' || !towers.some((t) => Math.hypot(t.x - m.x, t.y - m.y, t.z - m.z) < CHIME_NEAR)) continue;
      m.strokes = n; m.strokeT = 0;
    }
  }

  // Las ruedas y las aspas no se atraviesan: quien se mete en su disco sale empujado hacia delante, a lo largo del eje.
  push(m, p) {
    const half = { wheel: 0.45, noria: 0.45, sails: 0.25, fan: 0.2 }[m.kind];
    if (!half) return;
    const s = m.scale || 1, R = m.size * s * (m.kind === 'sails' ? 5 : m.kind === 'fan' ? 1.5 : 1) + 0.3, T = half * s + 0.35;
    const o = m.root.position, a = m.spec.f * Math.PI / 2, c = Math.cos(a), n = Math.sin(a);
    const dx = p.x - o.x, dy = p.y + 0.9 - o.y, dz = p.z - o.z;
    // Al marco de la pieza (deshace el giro de root.rotation.y = -f * 90°).
    const lx = dx * c + dz * n, lz = -dx * n + dz * c;
    if (Math.abs(lz) >= T || Math.hypot(lx, dy) >= R) return;
    const nz = -T, d = nz - lz;   // (siempre hacia delante: detrás está la pared)
    // De vuelta al mundo: el eje local z, en el mundo, es (-sen a, cos a).
    p.x -= d * n; p.z += d * c;
    const v = this.g.player.vel;
    if (v) { const along = -v.x * n + v.z * c; if (along * d < 0) { v.x += along * n; v.z -= along * c; } }
  }

  update(dt) {
    const g = this.g;
    this.updateAnims(dt);
    if (!g.world || !this.items.size) return;
    const hours = (g.skyState().t * 24 + 6) % 24, wind = 0.5 + 0.9 * (g.weather ? g.weather.intensity : 0), p = g.player.pos;
    this.chimes(hours);
    for (const m of this.items.values()) {
      const P = m.parts;
      if (m.kind === 'dance') {
        // El agua corre (8 fotogramas, 12 por segundo, como el chorro de los surtidores). Y el baile: un programa que
        // cambia cada 6 segundos (igual en todas las fuentes: en una plaza bailan a la vez), y cada chorro va hacia lo que
        // le toca sin saltos.
        //  0 pulso: todos a la vez, hacia fuera, latiendo.      1 ola: la altura da la vuelta a la fuente.
        //  2 cruce: hacia dentro, cruzándose; el del centro, alto.   3 estallido: de nada a lejos, todos a una.
        //  4 alternos: los de los lados y los de las esquinas, por turnos.
        const t = performance.now() / 1000, l = Math.max(0.35, g.brightnessAt(m.x, m.y + 1, m.z));
        m.mat.color.setRGB(l, l, l);
        if (this.jetMat) { this.jetMat.color.setRGB(l, l, l); this.jetOff.value = (Math.floor(t * 12) % 8) / ATLAS_COLS; }
        // El modo (clic derecho, Game.interact): 0 automático (el programa); 1-5, ese baile; 6-8, fija (baja, media, alta);
        // 9, parada.
        const mode = g.world.shape.get(g.cellKey(m.x, m.y, m.z)) || 0, prog = mode >= 1 && mode <= 5 ? mode - 1 : Math.floor(t / 6) % 5, k6 = Math.min(1, dt * 5);
        for (const e of m.extra) {
          const a = (e.k - 1) * Math.PI / 4, corner = e.k % 2 === 0;
          let D = 1.2, h = 0.8, H = 1.5, on = true;
          if (prog === 0) { const v = 0.5 + 0.5 * Math.sin(t * 4); D = 0.6 + 1.6 * v; h = 0.4 + 0.9 * v; H = 0.8 + 1.8 * v; }
          else if (prog === 1) { const v = 0.5 + 0.5 * Math.sin(t * 3 - a); D = 0.4 + 2.1 * v; h = 0.3 + 1.2 * v; H = 1.2 + 0.6 * Math.sin(t * 2); }
          else if (prog === 2) { D = -0.68; h = 0.6 + 0.45 * (0.5 + 0.5 * Math.sin(t * 3 + (corner ? Math.PI : 0))); H = 2.8 + 0.6 * Math.sin(t * 5); }
          else if (prog === 3) { const v = Math.abs(Math.sin(t * 1.6)); D = 0.2 + 2.4 * v; h = 0.3 + 1.3 * v; H = 0.4 + 3.1 * v; }
          else { on = (Math.floor(t * 1.5) % 2 === 0) === corner; D = 1.8; h = 1.1; H = on ? 1 : 2.6; }
          if (mode >= 6 && mode <= 8) { const q = mode - 6; D = [0.5, 1.3, 2.3][q]; h = [0.35, 0.75, 1.3][q]; H = [0.8, 1.6, 3][q]; on = true; }
          if (mode === 9) { on = false; H = 0; }
          if (!on) h = 0;
          e.D += (D - e.D) * k6; e.h += (h - e.h) * k6; e.H += (H - e.H) * k6;
          const show = e.side ? e.h > 0.12 : e.H > 0.25;
          e.jet.visible = show;
          if (!show) continue;
          const key = e.side ? Math.max(0, Math.min(33, Math.round((e.D + 0.68) / 0.1))) + ':' + Math.max(0, Math.min(16, Math.round((e.h - 0.1) / 0.1))) : Math.max(0, Math.min(17, Math.round((e.H - 0.2) / 0.2))) + ':0';
          if (key !== e.key) { e.key = key; const [x, y] = key.split(':').map(Number); e.jet.geometry = this.danceGeo(e.side ? 'arc' : 'mid', x, y); }
        }
        continue;
      }
      if (m.kind === 'vane') {
        // Hacia donde sopla (Particles.wind); sin viento, va dando vueltas despacio. Con un poco de vaivén.
        const w = Particles.wind, calm = Math.hypot(w.x, w.z) < 0.05, t = performance.now() / 1000;
        const target = calm ? Math.sin(t * 0.03 + m.x) * Math.PI : Math.atan2(-w.z, w.x);
        let d = target - m.angle; d = Math.atan2(Math.sin(d), Math.cos(d));
        m.angle += d * Math.min(1, dt * 1.2);
        P.spin.rotation.y = m.angle + Math.sin(t * 2.3 + m.z) * 0.06;
        continue;
      }
      if (m.kind === 'carousel') {
        m.angle += dt * 0.45; P.spin.rotation.y = m.angle;
        m.extra.forEach((h, k) => { h.position.y = 0.18 + Math.sin(m.angle * 4 + k * 1.7) * 0.15; });
        continue;
      }
      if (m.kind === 'ferris') {
        m.angle += dt * 0.12; P.spin.rotation.z = m.angle;
        const R = m.size;
        m.extra.forEach((c, k) => { const a = m.angle + (k / 12) * Math.PI * 2; c.position.set(-Math.sin(a) * R, Math.cos(a) * R, 0); });
        continue;
      }
      if (m.kind === 'pendulum') { m.phase += dt * Math.PI * 0.8; P.pendulum.rotation.z = Math.sin(m.phase) * 0.12; } else if (m.kind === 'clock' || m.kind === 'grandfather') {
        // Agujas hacia arriba a las 12; giran como las de verdad vistas de frente (ángulo positivo en z, de cara a z-).
        P.hour.rotation.z = ((hours % 12) / 12) * Math.PI * 2;
        P.minute.rotation.z = (hours % 1) * Math.PI * 2;
        if (P.pendulum) { m.phase += dt * Math.PI; P.pendulum.rotation.z = Math.sin(m.phase) * 0.18; }
      } else if (m.kind === 'bell') {
        // Campanadas pendientes: un toque cada 2,4 segundos.
        if (m.strokes > 0) { m.strokeT -= dt; if (m.strokeT <= 0) { m.strokes--; m.strokeT = 2.4; if (m.amp < 0.15) m.phase = 0; m.amp = Math.min(0.9, m.amp + 0.35); } }
        m.amp *= Math.exp(-dt * 0.22);
        if (m.amp < 0.02) { m.amp = 0; P.body.rotation.x = 0; continue; }
        const big = m.size * (m.scale || 1) > 1.5;
        m.phase += dt * (big ? 2.2 : 3 / Math.sqrt(m.scale || 1));
        P.body.rotation.x = Math.sin(m.phase) * m.amp;
        // Suena al llegar a lo alto de cada vaivén.
        const side = Math.cos(m.phase) > 0 ? 1 : -1;
        if (side !== m.last) {
          m.last = side;
          const d = Math.hypot(m.x + 0.5 - p.x, m.y - p.y, m.z + 0.5 - p.z), vol = Math.max(0, 1 - d / (big ? 70 : 40)) * Math.min(1, m.amp * 1.6);
          if (vol > 0.02) Sound.bell(big, vol, m.size * (m.scale || 1));
        }
      } else {
        const target = m.kind === 'millstone' ? (m.driven ? 1.2 : 0) : m.kind === 'sails' ? 0.55 * wind : m.kind === 'fan' ? 1.6 * wind : m.wet ? (m.kind === 'noria' ? 0.35 : 0.6) : 0;
        m.speed += (target - m.speed) * Math.min(1, dt * 0.6);
        m.angle += m.speed * dt;
        if (m.kind === 'millstone') { P.spin.rotation.y = -m.angle; this.flour(m, dt); continue; }
        P.spin.rotation.z = m.angle;
        this.push(m, p);
        if (m.kind === 'noria' && m.speed > 0.1) this.pour(m, dt);
      }
    }
  }
}
