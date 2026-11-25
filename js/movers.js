'use strict';

// =====================================================================
//  Lo que se mueve (blocks-v12.js, MOVE12): agujas de reloj, péndulo, campanas, aspas de molino y norias. El bloque
//  es la parte fija; la que se mueve se dibuja aparte y se anima aquí, como el botafumeiro (ambient.js). Cada jugador
//  lo anima por su cuenta: las agujas marcan la hora del juego, las aspas giran siempre (más con temporal) y las norias
//  si les llega el agua. En la partida no se guarda nada más que los bloques.
// =====================================================================

// Hasta dónde se animan (bloques en horizontal; en vertical, toda la altura): más allá, solo la parte fija.
const MOVERS_RANGE = 72;

class Movers {
  constructor(game) {
    this.g = game;
    this.items = new Map();   // celda -> pieza a la vista
    this.geos = new Map();    // geometrías por clase de pieza
    this.mat = new THREE.MeshBasicMaterial({ map: Textures.texture, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
  }

  reset() { for (const m of this.items.values()) this.drop(m); this.items.clear(); }

  drop(m) { this.g.scene.remove(m.root); m.mat.dispose(); }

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
  }

  // Geometría de varias piezas: cada una, cajas (en bloques, respecto al eje) giradas un ángulo alrededor de z (y, si
  // hace falta, inclinadas un poco alrededor de su largo: las palas del multipala).
  build(parts) {
    const pos = [], uv = [], col = [], idx = [];
    const v = new THREE.Vector3(), M = new THREE.Matrix4(), Y = new THREE.Matrix4();
    for (const { boxes, rz = 0, ry = 0 } of parts) {
      M.makeRotationZ(rz); if (ry) M.multiply(Y.makeRotationY(ry));
      const mb = new MeshBuilder(true, 64);
      for (const [b, t] of boxes) {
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

  // Las piezas de cada clase. Referencia: eje a lo largo de z, de cara a z- (lo de delante, en z negativas).
  geometry(kind, size) {
    const key = kind + ':' + size;
    if (this.geos.has(key)) return this.geos.get(key);
    const T = MOVE12.tiles, s = size, out = {};
    const ring = (n, R, w, h, z0, z1, t, off = 0) => Array.from({ length: n }, (_, k) => ({ boxes: [[[-w / 2, R - h / 2, z0, w / 2, R + h / 2, z1], t]], rz: (k / n) * Math.PI * 2 + off }));
    if (kind === 'pendulum') {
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
      const sail = [[[-0.09, 0.2, -0.09, 0.09, 5, 0.09], T.wood], [[0.09, 1, -0.05, 1.25, 5, -0.02], T.canvas]];
      for (let y = 1; y <= 5; y += 0.5) sail.push([[0.09, y - 0.05, -0.08, 1.3, y + 0.05, 0], T.wood]);
      sail.push([[1.2, 1, -0.08, 1.3, 5, 0], T.wood]);
      out.spin = this.build([0, 1, 2, 3].map((k) => ({ boxes: sail, rz: (k * Math.PI) / 2 })).concat([{ boxes: [[[-0.3, -0.3, -0.25, 0.3, 0.3, 0.15], T.wood]] }]));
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

  // Clic derecho en una campana: se pone a tocar.
  ring(x, y, z) {
    const m = this.items.get(this.g.cellKey(x, y, z));
    if (!m) { Sound.bell(BLOCKS[this.g.world.get(x, y, z)].mover.size > 1.5, 1); return; }
    m.big = m.size * (m.scale || 1) > 1.5;
    if (m.amp < 0.15) m.phase = 0;
    m.amp = Math.min(0.9, m.amp + 0.55);
  }

  update(dt) {
    const g = this.g;
    if (!g.world || !this.items.size) return;
    const hours = (g.skyState().t * 24 + 6) % 24, wind = 0.5 + 0.9 * (g.weather ? g.weather.intensity : 0), p = g.player.pos;
    for (const m of this.items.values()) {
      const P = m.parts;
      if (m.kind === 'pendulum') { m.phase += dt * Math.PI * 0.8; P.pendulum.rotation.z = Math.sin(m.phase) * 0.12; } else if (m.kind === 'clock' || m.kind === 'grandfather') {
        // Agujas hacia arriba a las 12; giran como las de verdad vistas de frente (ángulo positivo en z, de cara a z-).
        P.hour.rotation.z = ((hours % 12) / 12) * Math.PI * 2;
        P.minute.rotation.z = (hours % 1) * Math.PI * 2;
        if (P.pendulum) { m.phase += dt * Math.PI; P.pendulum.rotation.z = Math.sin(m.phase) * 0.18; }
      } else if (m.kind === 'bell') {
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
        const target = m.kind === 'sails' ? 0.55 * wind : m.kind === 'fan' ? 1.6 * wind : m.wet ? (m.kind === 'noria' ? 0.35 : 0.6) : 0;
        m.speed += (target - m.speed) * Math.min(1, dt * 0.6);
        m.angle += m.speed * dt;
        P.spin.rotation.z = m.angle;
      }
    }
  }
}
