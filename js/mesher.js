'use strict';

const CHUNK = 16;

// Esquinas de cada cara en orden BL, BR, TR, TL vistas desde fuera (antihorario).
// Sombreado fijo por cara como en el clásico.
const FACES = [
  { dir: [1, 0, 0], shade: 0.6, corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { dir: [-1, 0, 0], shade: 0.6, corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { dir: [0, 1, 0], shade: 1.0, corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { dir: [0, -1, 0], shade: 0.5, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { dir: [0, 0, 1], shade: 0.8, corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { dir: [0, 0, -1], shade: 0.8, corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

const CROSS = [
  [[0.146, 0, 0.146], [0.854, 0, 0.854], [0.854, 1, 0.854], [0.146, 1, 0.146]],
  [[0.146, 0, 0.854], [0.854, 0, 0.146], [0.854, 1, 0.146], [0.146, 1, 0.854]],
];

// Luz del sol en la sombra (el clásico oscurece lo que tiene algo encima).
const SHADOW = 0.6;

// Brillo de cada nivel de luz de bloque (0-15), como la curva de Minecraft.
const BLOCK_BRIGHT = new Float32Array(16);
// Lo que conserva la luz en cada bloque de distancia: 0,8 = normal (como Minecraft); más = llega más lejos.
const LIGHT_FALLOFF = { normal: 0.8, intensa: 0.86, 'muy intensa': 0.9 };
let blockLightCurve = 'normal';
function setBlockLightCurve(level) {
  blockLightCurve = level;
  const k = LIGHT_FALLOFF[level] || 0.8;
  for (let l = 1; l < 16; l++) BLOCK_BRIGHT[l] = Math.pow(k, 15 - l);
}
setBlockLightCurve('normal');

// Iluminación suave: para cada cara, los dos ejes que la recorren y la curva de oclusión
// ambiental (esquinas más oscuras cuantos más bloques las rodean).
const FACE_TAN = FACES.map((f) => { const a = f.dir.findIndex((v) => v !== 0); return [0, 1, 2].filter((i) => i !== a); });
const AO_CURVE = [0.5, 0.68, 0.84, 1];
// Capa de encima de la pintura (musgo, manchas...: blocks-v11.js): se separa así de la cara, hacia fuera.
const DECAL_LIFT = 0.004;
// La misma caja, movida DECAL_LIFT hacia fuera en la dirección de la cara (con su textura corrida lo mismo).
const decalCache = new WeakMap();
function decalBox(box, dir) {
  let m = decalCache.get(box);
  if (!m) decalCache.set(box, (m = new Map()));
  const k = dir[0] * 9 + dir[1] * 3 + dir[2];
  let out = m.get(k);
  if (!out) {
    const sh = dir.map((v) => v * DECAL_LIFT), o = box.o || [0, 0, 0];
    out = Object.assign({}, box, { b: box.b.map((v, i) => v + sh[i % 3]), o: o.map((v, i) => v + sh[i]) });
    m.set(k, out);
  }
  return out;
}

// Cuánto se meten hacia dentro las coordenadas de textura de las piezas (en casillas: 1/16 = un píxel).
const UV_INSET = 0.004;
// Cuánto (en bloques) se encoge el cristal de balcones y miradores para quedar detrás de su carpintería (mesher, cajas).
const GLASS_INSET = 0.004;
const BOX_U = new Float64Array(4), BOX_V = new Float64Array(4);
const CROSS_ORDER = [[0, 1, 2, 3], [1, 0, 3, 2]];

// ¿La cara fi de la caja b está en el borde del bloque?
function onBoundary(b, fi) {
  switch (fi) {
    case 0: return b[3] === 1; case 1: return b[0] === 0;
    case 2: return b[4] === 1; case 3: return b[1] === 0;
    case 4: return b[5] === 1; default: return b[2] === 0;
  }
}

// Cada vértice lleva en su color: r = luz del sol, g = luz de bloques (antorchas), ambas ya
// multiplicadas por el sombreado de la cara. El shader las combina según la hora del día.
// En modo "item" (mano, iconos) se guarda solo el sombreado en gris.
// Los datos van en arrays de memoria fija que crecen cuando hace falta (más rápido y sin basura).
// ox, oy, oz: lo que hay que sumar a las posiciones (el hilo de mallas trabaja con una copia recortada del mundo).
class MeshBuilder {
  constructor(item, cap = 1024) {
    this.item = !!item; this.ox = this.oy = this.oz = 0;
    this.cap = cap;
    this.pos = new Float32Array(cap * 3); this.uv = new Float32Array(cap * 2); this.col = new Float32Array(cap * 3);
    this.tcol = new Float32Array(cap * 3); this.idx = new Uint32Array(cap * 2);
    this.reset();
  }

  reset() {
    this.posN = this.uvN = this.colN = this.tcolN = this.idxN = 0;
    this.count = 0; this.anim = false; this.wave = null; this.tint = LIGHT_TINTS[0];
  }

  // Sitio para una cara más (4 vértices).
  room() {
    if (this.count + 4 <= this.cap) return;
    this.cap *= 2;
    const up = (a, n) => { const b = new a.constructor(n); b.set(a); return b; };
    this.pos = up(this.pos, this.cap * 3); this.uv = up(this.uv, this.cap * 2); this.col = up(this.col, this.cap * 3);
    this.tcol = up(this.tcol, this.cap * 3); this.idx = up(this.idx, this.cap * 2);
  }

  // El canal azul marca las caras animadas (agua, lava, fuego...): 2 = animada (4 fotogramas, 5 por segundo); 2,25 =
  // animada deprisa (anim: 'fast': 8 fotogramas, 12 por segundo; el chorro de las fuentes).
  light(sky, blk) {
    const c = this.col;
    if (this.item) { c[this.colN++] = sky; c[this.colN++] = sky; c[this.colN++] = sky; return; }
    c[this.colN++] = sky; c[this.colN++] = blk; c[this.colN++] = this.anim === 'fast' ? 2.25 : this.anim ? 2 : 1;
    const t = this.tint, tc = this.tcol;
    tc[this.tcolN++] = t[0]; tc[this.tcolN++] = t[1]; tc[this.tcolN++] = t[2];
  }

  vert(x, y, z) { const p = this.pos; p[this.posN++] = x + this.ox; p[this.posN++] = y + this.oy; p[this.posN++] = z + this.oz; }
  tileUV(r) {
    const u = this.uv; let n = this.uvN;
    u[n++] = r[0]; u[n++] = r[1]; u[n++] = r[2]; u[n++] = r[1]; u[n++] = r[2]; u[n++] = r[3]; u[n++] = r[0]; u[n++] = r[3];
    this.uvN = n;
  }
  tri6(a, b, c, d, e, f) { const q = this.idx; let n = this.idxN; q[n++] = a; q[n++] = b; q[n++] = c; q[n++] = d; q[n++] = e; q[n++] = f; this.idxN = n; }

  // Cara de cubo con luz distinta en cada vértice (iluminación suave). v = [sol0, bloque0, sol1, ...].
  faceSmooth(x, y, z, f, tile, v) {
    this.room();
    const c = f.corners, n = this.count;
    for (let i = 0; i < 4; i++) {
      const k = c[i];
      this.vert(x + k[0], y + k[1], z + k[2]);
      this.light(v[i * 2], v[i * 2 + 1]);
    }
    this.tileUV(Textures.UVS[tile]);
    // Se elige la diagonal que evita las franjas raras de la oclusión.
    const b0 = v[0] + v[1], b1 = v[2] + v[3], b2 = v[4] + v[5], b3 = v[6] + v[7];
    if (b0 + b2 < b1 + b3) this.tri6(n, n + 1, n + 3, n + 1, n + 2, n + 3);
    else this.tri6(n, n + 1, n + 2, n, n + 2, n + 3);
    this.count += 4;
  }

  face(x, y, z, f, tile, sky, blk, topH) {
    this.room();
    const c = f.corners, n = this.count;
    for (let i = 0; i < 4; i++) {
      const k = c[i];
      this.vert(x + k[0], y + (k[1] === 1 ? topH : 0), z + k[2]);
      this.light(sky, blk);
    }
    this.tileUV(Textures.UVS[tile]);
    this.tri6(n, n + 1, n + 2, n, n + 2, n + 3);
    this.count += 4;
  }

  // Cara fi de una caja parcial {b: [x0, y0, z0, x1, y1, z1], o: desplazamiento de textura}.
  boxFace(x, y, z, fi, tile, sky, blk, box) {
    this.room();
    const c = FACES[fi].corners, r = Textures.UVS[tile], n = this.count;
    const b = box.b, o = box.o;
    // s (opcional): escala de la textura por eje, para estirar una casilla sobre una pieza más larga.
    const s = box.s, ox = o ? o[0] : 0, oy = o ? o[1] : 0, oz = o ? o[2] : 0;
    const sx = s ? s[0] : 1, sy = s ? s[1] : 1, sz = s ? s[2] : 1;
    const LU = BOX_U, LV = BOX_V;
    // box.proj (opcional): la textura de los cantos, como la de esa cara (los cantos de un cristal fino: el color de la
    // cara grande en ese borde, no otra tira del dibujo).
    // (Las dos caras grandes, cada una la suya.)
    const uf = box.proj !== undefined && fi >> 1 !== box.proj >> 1 ? box.proj : fi;
    for (let i = 0; i < 4; i++) {
      const k = c[i];
      const px = ((k[0] ? b[3] : b[0]) - ox) * sx, py = ((k[1] ? b[4] : b[1]) - oy) * sy, pz = ((k[2] ? b[5] : b[2]) - oz) * sz;
      // Coordenadas de textura según la posición dentro del bloque (el trozo de textura que le toca a la pieza).
      switch (uf) {
        case 0: LU[i] = 1 - pz; LV[i] = py; break;
        case 1: LU[i] = pz; LV[i] = py; break;
        case 2: LU[i] = px; LV[i] = 1 - pz; break;
        case 3: LU[i] = px; LV[i] = pz; break;
        case 4: LU[i] = px; LV[i] = py; break;
        default: LU[i] = 1 - px; LV[i] = py;
      }
      // fu (opcional): caras con la textura volteada de izquierda a derecha (un bit por cara: las puertas, para que la
      // empuñadura quede en el mismo sitio por delante y por detrás).
      if (box.fu && (box.fu >> fi) & 1) LU[i] = 1 - LU[i];
    }
    // Las coordenadas se recogen un pelo hacia dentro: si el borde de la pieza cae justo entre dos filas
    // de píxeles, se tomaría a veces la vecina (líneas punteadas en banderas, gallardetes...).
    const cu = (LU[0] + LU[2]) / 2, cv = (LV[0] + LV[2]) / 2;
    const w = this.wave, uvA = this.uv, du = r[2] - r[0], dv = r[3] - r[1];
    // box.m (opcional): la caja, girada y movida dentro del bloque (las traviesas y los raíles de las vías en curva, cuesta
    // o peralte: blocks-v12.js). [r00, r01, r02, tx, r10, r11, r12, ty, r20, r21, r22, tz]: punto = R · (lx, ly, lz) + t.
    const m = box.m;
    for (let i = 0; i < 4; i++) {
      const k = c[i];
      const lx = k[0] ? b[3] : b[0], ly = k[1] ? b[4] : b[1], lz = k[2] ? b[5] : b[2];
      if (m) this.vert(x + m[0] * lx + m[1] * ly + m[2] * lz + m[3], y + m[4] * lx + m[5] * ly + m[6] * lz + m[7], z + m[8] * lx + m[9] * ly + m[10] * lz + m[11]);
      else this.vert(x + lx, y + ly, z + lz);
      const u = LU[i] + Math.sign(cu - LU[i]) * UV_INSET, v = LV[i] + Math.sign(cv - LV[i]) * UV_INSET;
      uvA[this.uvN++] = r[0] + u * du; uvA[this.uvN++] = r[1] + v * dv;
      this.light(sky, blk);
      // Banderas que ondean: el canal azul lleva el eje que se mueve (3 = z, 5 = x) más cuánto (0 junto al mástil, 1 en la punta).
      if (w) {
        const l = w.along === 0 ? lx : lz;
        this.col[this.colN - 1] = (w.along === 0 ? 3 : 5) + Math.min(1, Math.max(0, (l - w.pole) * w.dir) / w.len) * 0.99;
      }
    }
    this.tri6(n, n + 1, n + 2, n, n + 2, n + 3);
    this.count += 4;
  }

  // Planta en forma de X, con ambas caras. y0/h: altura donde empieza y alto (fuego de la hoguera).
  cross(x, y, z, tile, sky, blk, y0 = 0, h = 1, w = 1) {
    const r = Textures.UVS[tile];
    for (const q of CROSS) {
      for (let side = 0; side < 2; side++) {
        this.room();
        const n = this.count;
        const order = side === 0 ? CROSS_ORDER[0] : CROSS_ORDER[1];
        for (let o = 0; o < 4; o++) {
          const i = order[o];
          this.vert(x + 0.5 + (q[i][0] - 0.5) * w, y + y0 + q[i][1] * h, z + 0.5 + (q[i][2] - 0.5) * w);
          this.uv[this.uvN++] = i === 0 || i === 3 ? r[0] : r[2];
          this.uv[this.uvN++] = i < 2 ? r[1] : r[3];
          this.light(sky, blk);
        }
        this.tri6(n, n + 1, n + 2, n, n + 2, n + 3);
        this.count += 4;
      }
    }
  }

  // Un trozo (columna u0-u1, de 0 a 1 a lo ancho) de una planta en forma de X: para las plantas grandes dibujadas con más
  // resolución, que van en varias casillas a lo ancho. Como cross, pero solo esa franja de cada plano.
  crossCol(x, y, z, tile, sky, blk, y0, h, w, u0, u1) {
    const r = Textures.UVS[tile];
    for (const q of CROSS) {
      // Cada plano va de la esquina q[0] (abajo) / q[3] (arriba) a q[1] / q[2]: la franja, entre u0 y u1.
      const ax = q[0][0], az = q[0][2], bx = q[1][0], bz = q[1][2];
      const at = (u) => [ax + (bx - ax) * u, az + (bz - az) * u];
      const p0 = at(u0), p1 = at(u1);
      const pts = [[p0[0], 0, p0[1]], [p1[0], 0, p1[1]], [p1[0], 1, p1[1]], [p0[0], 1, p0[1]]];
      for (let side = 0; side < 2; side++) {
        this.room();
        const n = this.count;
        const order = side === 0 ? CROSS_ORDER[0] : CROSS_ORDER[1];
        for (let o = 0; o < 4; o++) {
          const i = order[o];
          this.vert(x + 0.5 + (pts[i][0] - 0.5) * w, y + y0 + pts[i][1] * h, z + 0.5 + (pts[i][2] - 0.5) * w);
          this.uv[this.uvN++] = i === 0 || i === 3 ? r[0] : r[2];
          this.uv[this.uvN++] = i < 2 ? r[1] : r[3];
          this.light(sky, blk);
        }
        this.tri6(n, n + 1, n + 2, n, n + 2, n + 3);
        this.count += 4;
      }
    }
  }

  // Copia justa de lo dibujado (se puede mandar entre hilos) y la caja que lo contiene.
  toBuffers() {
    const p = this.pos, n = this.posN;
    let a = Infinity, b = Infinity, c = Infinity, d = -Infinity, e = -Infinity, f = -Infinity;
    for (let i = 0; i < n; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2];
      if (x < a) a = x; if (x > d) d = x; if (y < b) b = y; if (y > e) e = y; if (z < c) c = z; if (z > f) f = z;
    }
    return {
      count: this.count, item: this.item, box: [a, b, c, d, e, f],
      pos: p.slice(0, n), uv: this.uv.slice(0, this.uvN), col: this.col.slice(0, this.colN), tcol: this.tcol.slice(0, this.tcolN),
      idx: this.count > 65535 ? this.idx.slice(0, this.idxN) : new Uint16Array(this.idx.subarray(0, this.idxN)),
    };
  }

  toGeometry() { return geometryFromBuffers(this.toBuffers(), false); }
}

// (Con la tarjeta gráfica perdida, «subir» no sube nada: la copia se guarda, para poder subirla de verdad cuando vuelva.)
let GL_LOST = false;
function freeAttributeArray() { if (!GL_LOST) this.array = null; }

// Geometría a partir de toBuffers(). free: suelta la copia en memoria en cuanto la tiene la tarjeta gráfica.
function geometryFromBuffers(m, free) {
  const g = new THREE.BufferGeometry();
  const add = (name, arr, n) => { const a = new THREE.BufferAttribute(arr, n); if (free) a.onUpload(freeAttributeArray); g.setAttribute(name, a); };
  add('position', m.pos, 3); add('uv', m.uv, 2); add('color', m.col, 3);
  if (!m.item) add('lightTint', m.tcol, 3); // color de la luz de bloques
  const ix = new THREE.BufferAttribute(m.idx, 1);
  if (free) ix.onUpload(freeAttributeArray);
  g.setIndex(ix);
  const [a, b, c, d, e, f] = m.box;
  const sphere = new THREE.Sphere(new THREE.Vector3((a + d) / 2, (b + e) / 2, (c + f) / 2), Math.hypot(d - a, e - b, f - c) / 2);
  g.boundingSphere = sphere;
  return g;
}

function shouldDrawFace(def, id, nid) {
  if (nid === B.AIR) return true;
  const nd = BLOCKS[nid];
  if (nd.opaque) return false;
  if (nid === id && def.cullSelf) return false;
  if (def.ghCube && nd.ghCube) return false;   // cristaleras de invernadero juntas (blocks-v11.js)
  return true;
}

// Ejes de cada cara (u = hacia la derecha, v = hacia arriba, vistos de frente).
const FACE_AXES = FACES.map((f) => { const c = f.corners, d = (a, b) => [0, 1, 2].map((i) => b[i] - a[i]); return [d(c[0], c[1]), d(c[0], c[3])]; });

// Texturas conectadas: la variante de la casilla según qué vecinos iguales hay en el plano de la cara.
// def.ctm[máscara]; bits: 1 arriba, 2 derecha, 4 abajo, 8 izquierda.
function ctmTile(world, def, id, x, y, z, fi) {
  const [u, v] = FACE_AXES[fi];
  let m = 0;
  if (world.get(x + v[0], y + v[1], z + v[2]) === id) m |= 1;
  if (world.get(x + u[0], y + u[1], z + u[2]) === id) m |= 2;
  if (world.get(x - v[0], y - v[1], z - v[2]) === id) m |= 4;
  if (world.get(x - u[0], y - u[1], z - u[2]) === id) m |= 8;
  return def.ctm[m];
}

// Pieza que imita al muro que tiene al lado (enjutas de los portones en arco): toma la textura del bloque macizo
// de encima o de un costado. Como las texturas van por posición, empalma con la pared sin que se note.
const WALL_SEARCH = [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
function wallTile(world, x, y, z, fi) {
  for (const [dx, dy, dz] of WALL_SEARCH) {
    const d = BLOCKS[world.get(x + dx, y + dy, z + dz)];
    if (d.opaque && d.shape === 'cube') return d.tex[fi];
  }
  return BLOCKS[B.STONE_BRICK].tex[fi];
}

// Bloques que el juego vigila cerca del jugador (partículas, sonidos, halos): se anotan por trozo al mallar.
const WATCHED = new Uint8Array(MAX_BLOCK_IDS), OPAQUE_ID = new Uint8Array(MAX_BLOCK_IDS);
for (let i = 0; i < MAX_BLOCK_IDS; i++) {
  const d = BLOCKS[i];
  if (!d) continue;
  WATCHED[i] = d.emitter || (d.light >= 8 && !d.liquid) ? 1 : 0;
  OPAQUE_ID[i] = d.opaque ? 1 : 0;
}

// Qué caras del trozo se comunican entre sí por celdas no opacas (conn[cara] = máscara de caras). Sirve para
// no dibujar lo que es imposible de ver (cuevas tapadas...).
const CONN_CELLS = new Uint8Array(4096), CONN_STACK = new Int16Array(4096);
function chunkConnectivity(world, x0, y0, z0, nx, ny, nz) {
  const conn = new Uint8Array(6), { sx, sz, data } = world, seen = CONN_CELLS;
  let solid = 0;
  for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) {
    const row = ((y + y0) * sz + z + z0) * sx + x0, base = (y << 8) | (z << 4);
    for (let x = 0; x < nx; x++) { const o = OPAQUE_ID[data[row + x]]; seen[base | x] = o; solid += o; }
  }
  if (solid < 256) { conn.fill(63); return conn; } // con tan pocos bloques no se puede cerrar ninguna cara
  if (solid === nx * ny * nz) return conn;
  const st = CONN_STACK;
  for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    const start = (y << 8) | (z << 4) | x;
    if (seen[start]) continue;
    seen[start] = 1;
    let top = 0, mask = 0;
    st[top++] = start;
    while (top) {
      const c = st[--top], lx = c & 15, lz = (c >> 4) & 15, ly = c >> 8;
      if (lx === nx - 1) mask |= 1; else if (!seen[c + 1]) { seen[c + 1] = 1; st[top++] = c + 1; }
      if (lx === 0) mask |= 2; else if (!seen[c - 1]) { seen[c - 1] = 1; st[top++] = c - 1; }
      if (ly === ny - 1) mask |= 4; else if (!seen[c + 256]) { seen[c + 256] = 1; st[top++] = c + 256; }
      if (ly === 0) mask |= 8; else if (!seen[c - 256]) { seen[c - 256] = 1; st[top++] = c - 256; }
      if (lz === nz - 1) mask |= 16; else if (!seen[c + 16]) { seen[c + 16] = 1; st[top++] = c + 16; }
      if (lz === 0) mask |= 32; else if (!seen[c - 16]) { seen[c - 16] = 1; st[top++] = c - 16; }
    }
    for (let f = 0; f < 6; f++) if (mask & (1 << f)) conn[f] |= mask;
  }
  return conn;
}

// Los constructores se reutilizan de un trozo al siguiente: quien llama copia lo que quiera conservar (toBuffers).
let meshPool = null;

function meshChunk(world, cx, cy, cz) {
  if (!meshPool) meshPool = [new MeshBuilder(false, 8192), new MeshBuilder(false, 2048), new MeshBuilder(false, 1024), new MeshBuilder(false, 1024)];
  // mirror: cristal espejo; glass: cristales, vidrieras, hielo...: translúcidos que no son líquidos (solo cara delantera)
  const [solid, water, mirror, glass] = meshPool;
  const { sx, sz, data } = world;
  // Copia recortada del mundo (hilo de mallas): world.ox/oy/oz es dónde empieza la copia.
  const ox = world.ox || 0, oy = world.oy || 0, oz = world.oz || 0;
  for (const b of meshPool) { b.reset(); b.ox = ox; b.oy = oy; b.oz = oz; }
  const x0 = cx * CHUNK - ox, y0 = cy * CHUNK - oy, z0 = cz * CHUNK - oz;
  const marks = [];
  const x1 = Math.min(x0 + CHUNK, sx), y1 = Math.min(y0 + CHUNK, world.sy), z1 = Math.min(z0 + CHUNK, sz);
  const skyAt = (x, y, z) => (world.isLit(x, y, z) ? 1 : SHADOW);
  // Luz de bloques de una celda. También fija el color de esa luz para los vértices que vienen a continuación.
  const builders = [solid, water, mirror, glass];
  const setTint = (x, y, z) => {
    const t = LIGHT_TINTS[world.tintAt(x, y, z)] || LIGHT_TINTS[0];
    for (const b of builders) b.tint = t;
  };
  const blkAt = (x, y, z) => { setTint(x, y, z); return BLOCK_BRIGHT[world.lightAt(x, y, z)]; };
  // Cara de una pieza maciza que da a otra igual: la luz del lado donde está la cara (encima si está arriba,
  // debajo si está abajo), de su propia columna o de la columna de la vecina, la que tenga más (así una escalera
  // sobre un muro toma la luz de la habitación de al lado y no la del muro).
  const halfFaceLight = (x, y, z, nx, ny, nz, upper) => {
    const dy = upper ? 1 : -1;
    const a = world.lightAt(x, y + dy, z), b = world.lightAt(nx, ny + dy, nz);
    return a >= b ? blkAt(x, y + dy, z) : blkAt(nx, ny + dy, nz);
  };
  // Chimeneas, conductos y remates (lightStop, blocks-v12.js): su celda no tiene luz. Las caras que dan a su hueco (las
  // paredes de dentro del tiro, la cara de dentro de un codo, los pilares de un remate...) toman la luz que entra por sus
  // bocas: la de lo que hay al otro lado de cada boca, siguiendo el tiro por los tramos de chimenea (un punto menos por
  // tramo). Las de fuera que dan a otra pieza de chimenea (los escalones de la retorcida, lo de fuera de un codo...), la
  // de alrededor de su celda, sin contar las piezas de chimenea.
  const chimStop = (i) => !!BLOCKS[i].lightStop;
  const DIRS6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const chimOpen = (x, y, z) => {
    const d = BLOCKS[world.get(x, y, z)];
    if (d.chimneyCap !== undefined) return DIRS6;
    if (d.flue && typeof FLUE12 !== 'undefined') {
      const m = FLUE12.maskAt(world.getFn, x, y, z), out = [];
      for (let k = 0; k < 4; k++) if (m & (1 << k)) out.push([DIR_XZ[k][0], 0, DIR_XZ[k][1]]);
      if (m & 16) out.push([0, 1, 0]);
      if (m & 32) out.push([0, -1, 0]);
      return out;
    }
    return [[0, 1, 0], [0, -1, 0]];
  };
  const tubeCache = new Map(), aroundCache = new Map();
  const chimLight = (x, y, z, cache, around) => {
    const key = (y * 4096 + z) * 4096 + x;
    let r = cache.get(key);
    if (r === undefined) {
      let best = 0, bx = x, by = y, bz = z;
      if (around) {
        for (const [dx, dy, dz] of DIRS6) {
          const id = world.get(x + dx, y + dy, z + dz);
          if (chimStop(id) || LIGHT_STOP[id] && !LIGHT_HALF[id]) continue;
          const l = world.lightAt(x + dx, y + dy, z + dz);
          if (l > best) { best = l; bx = x + dx; by = y + dy; bz = z + dz; }
        }
      } else {
        const q = [[x, y, z, 0]], seen = new Set([key]);
        for (let i = 0; i < q.length && i < 96; i++) {
          const [cx, cy, cz, dist] = q[i];
          for (const [dx, dy, dz] of chimOpen(cx, cy, cz)) {
            const nx = cx + dx, ny = cy + dy, nz = cz + dz, id = world.get(nx, ny, nz);
            if (chimStop(id)) {
              const k = (ny * 4096 + nz) * 4096 + nx;
              if (dist < 13 && !seen.has(k)) { seen.add(k); q.push([nx, ny, nz, dist + 1]); }
            } else if (!(LIGHT_STOP[id] && !LIGHT_HALF[id])) {
              const l = world.lightAt(nx, ny, nz) - dist;
              if (l > best) { best = l; bx = nx; by = ny; bz = nz; }
            }
          }
        }
      }
      r = [Math.max(0, Math.min(15, best)), bx, by, bz];
      cache.set(key, r);
    }
    setTint(r[1], r[2], r[3]);
    return BLOCK_BRIGHT[r[0]];
  };
  // ¿La cara fi de la caja da a otra caja de la misma pieza dentro de la celda (al hueco del tiro)?
  // Se mira solo lo que se ve de la cara (en un codo las cajas van juntadas: una cara grande queda en parte tapada por otra
  // caja, y su centro no dice nada): en cada dieciseisavo de la cara que no tapa otra caja, si delante, dentro de la celda,
  // hay otra caja. Da al hueco si es así en la mayor parte de lo que se ve. (Se guarda por caja: las cajas de cada forma
  // son siempre las mismas.)
  const ownBoxMemo = new WeakMap();
  const facesOwnBox = (shaped, box, fi) => {
    let memo = ownBoxMemo.get(box);
    if (!memo) ownBoxMemo.set(box, (memo = new Int8Array(6).fill(-1)));
    if (memo[fi] >= 0) return memo[fi] === 1;
    const a = fi >> 1, s = fi & 1 ? -1 : 1, b = box.b, plane = s > 0 ? b[a + 3] : b[a], E = 1e-4;
    const t1 = a === 0 ? 1 : 0, t2 = a === 2 ? 1 : 2;
    const n1 = Math.max(1, Math.min(16, Math.round((b[t1 + 3] - b[t1]) * 16))), n2 = Math.max(1, Math.min(16, Math.round((b[t2 + 3] - b[t2]) * 16)));
    let seen = 0, hit = 0;
    for (let i = 0; i < n1; i++) for (let j = 0; j < n2; j++) {
      const c1 = b[t1] + (b[t1 + 3] - b[t1]) * (i + 0.5) / n1, c2 = b[t2] + (b[t2 + 3] - b[t2]) * (j + 0.5) / n2, p = plane + s * 0.01;
      let covered = false, front = false;
      for (const q of shaped) {
        if (q === box) continue;
        const o = q.b;
        if (!(o[t1] < c1 && c1 < o[t1 + 3] && o[t2] < c2 && c2 < o[t2 + 3])) continue;
        if (o[a] < p && p < o[a + 3]) { covered = true; break; }
        if (s > 0 ? o[a] >= plane - E && o[a] < 1 - E : o[a + 3] <= plane + E && o[a + 3] > E) front = true;
      }
      if (covered) continue;
      seen++;
      if (front) hit++;
    }
    const r = seen > 0 && hit * 2 > seen;
    memo[fi] = r ? 1 : 0;
    return r;
  };
  const smooth = CONFIG.graphics.smoothLighting, ctm = CONFIG.graphics.connectedTextures;
  const sy = world.sy, heightMap = world.heightMap, lightArr = world.light;
  const cSky = new Float32Array(9), cBlk = new Float32Array(9), cOcc = new Uint8Array(9), cLb = new Uint8Array(9), vals = new Float32Array(8);
  // Líquido que ocupa una celda: el bloque de líquido o el agua que rellena un bloque con forma sumergido.
  const liquidIn = (x, y, z) => {
    const d = BLOCKS[world.get(x, y, z)];
    if (d.liquid) return d;
    if (d.shape !== 'boxes') return null;
    const w = world.wetAt(x, y, z);
    return w ? BLOCKS[w] : null;
  };
  // Dibuja el líquido "def" en la celda. inset: un poco hacia dentro (agua dentro de una losa, escalera...)
  // para que sus caras no se peleen con las de la pieza en los bordes del bloque.
  const drawLiquid = (x, y, z, def, inset) => {
    const mb = def.transparent ? water : solid, kind = def.liquidKind, glow = def.light > 0 ? 1 : 0;
    const up = liquidIn(x, y + 1, z);
    const topH = (up && up.liquidKind === kind) || BLOCKS[world.get(x, y + 1, z)].opaque ? 1
      : def.liquidLevel ? (8 - def.liquidLevel) / 9 : 0.9;
    // Solo se mete hacia dentro el plano de cada cara (no sus bordes): así la superficie del agua llega
    // hasta el borde del bloque y empalma con el agua de al lado sin dejar una rendija.
    const e = 0.002, boxFor = (fi) => {
      const b = [0, 0, 0, 1, topH, 1];
      if (fi === 0) b[3] = 1 - e; else if (fi === 1) b[0] = e; else if (fi === 3) b[1] = e;
      else if (fi === 4) b[5] = 1 - e; else if (fi === 5) b[2] = e;
      return { b };
    };
    mb.anim = !!def.animated;
    for (let fi = 0; fi < 6; fi++) {
      const f = FACES[fi];
      const nx = x + f.dir[0], ny = y + f.dir[1], nz = z + f.dir[2];
      if (BLOCKS[world.get(nx, ny, nz)].opaque) continue;
      // Hacia el mismo líquido: ni arriba ni abajo; a los lados solo hacia un vecino más bajo.
      const nl = liquidIn(nx, ny, nz);
      if (nl && nl.liquidKind === kind && (fi === 2 || fi === 3 || nl.liquidLevel <= def.liquidLevel)) continue;
      const sky = def.fullBright ? 1 : f.shade * skyAt(nx, ny, nz);
      const blk = def.fullBright ? 1 : f.shade * Math.max(glow, blkAt(nx, ny, nz));
      if (inset) mb.boxFace(x, y, z, fi, def.tex[fi], sky, blk, boxFor(fi));
      else mb.face(x, y, z, f, def.tex[fi], sky, blk, topH);
    }
  };
  for (let y = y0; y < y1; y++) {
    for (let z = z0; z < z1; z++) {
      for (let x = x0; x < x1; x++) {
        const id = data[(y * sz + z) * sx + x];
        if (id === B.AIR) continue;
        if (WATCHED[id]) marks.push((x - x0) | ((z - z0) << 4) | ((y - y0) << 8));
        const def = BLOCKS[id];
        if (def.ghost) continue; // pieza invisible de una máquina grande
        const glow = def.light > 0 ? 1 : 0;
        solid.anim = water.anim = mirror.anim = glass.anim = !!def.animated;
        if (def.shape === 'cross') {
          const ls = skyAt(x, y, z), lb = Math.max(glow, blkAt(x, y, z));
          // Plantas grandes de jardín (blocks-v11.js): varios tramos, más anchos y altos que un bloque. Apiladas (la misma
          // encima), crecen: la de abajo dibuja la planta entera, más grande por cada una que tenga encima (las de encima no
          // dibujan nada). Hasta 4 encima: lo que mira el hilo de mallas alrededor de cada trozo.
          if (def.bigCross) {
            if (world.get(x, y - 1, z) === id) continue;
            let up = 0;
            while (up < 4 && world.get(x, y + up + 1, z) === id) up++;
            const bc = def.bigCross, total = bc.tiles.length * bc.h, s = (total + up) / total;
            // Más grande, dibujada con más resolución (bigCross.levels: filas y columnas de casillas).
            const lv = bc.levels && bc.levels[Math.min(3, Math.max(1, Math.round(s)))];
            if (lv) {
              const rowH = (total * s) / lv.rows, colW = bc.w * s;
              for (let r = 0; r < lv.rows; r++) for (let c = 0; c < lv.cols; c++) if (lv.grid[r][c] !== null) solid.crossCol(x, y, z, lv.grid[r][c], ls, lb, r * rowH, rowH, colW, c / lv.cols, (c + 1) / lv.cols);
            } else for (let k = 0; k < bc.tiles.length; k++) solid.cross(x, y, z, bc.tiles[k], ls, lb, k * bc.h * s, bc.h * s, bc.w * s);
          } else solid.cross(x, y, z, def.tex[0], ls, lb);
          continue;
        }
        if (def.shape === 'boxes') {
          // Puertas apiladas: para que parezcan una sola puerta alta, sin marcos entre tramos, ventanas solo
          // arriba del todo y pomo solo abajo del todo. Una puerta suelta (dos bloques) se ve como siempre.
          let tex = def.tex;
          if (def.stackTex) {
            const doorAt = (dy) => BLOCKS[world.get(x, y + dy, z)].door;
            const up = def.door.upper, below = doorAt(up ? -2 : -1), above = doorAt(up ? 1 : 2);
            if (below || above) tex = up ? (above ? def.stackTex.middle : def.stackTex.top) : (below ? def.stackTex.middle : def.stackTex.bottom);
          }
          // Puertas anchas (varias en fila, una hoja): con otro tramo igual al lado de la empuñadura, sin empuñadura ni el
          // marco de ese lado (blocks-v10.js, DOOR_WIDE). Cerradas: abiertas, cada tramo se ve suelto.
          if (def.wide && !def.door.open && world.get(x + def.wide.dx, y, z + def.wide.dz) === id) {
            const w = def.wide;
            tex = tex.map((t) => w.map.get(t * 2 + w.k) || t);
          }
          solid.wave = def.wave || null;
          const shaped = world.shapeBoxes(x, y, z, id);
          // Escaleras y losas pintadas (blocks-v11.js): la pintura de cada cara de la celda va en las caras de sus cajas
          // que miran hacia ese lado.
          const pkb = world.paint && world.paint.size && canPaint(id) ? ((y * sz + z) * sx + x) * 6 : -1;
          for (const box of shaped) {
            for (let fi = 0; fi < 6; fi++) {
              if (fi === box.skip) continue;
              if (box.skipMask && (box.skipMask >> fi) & 1) continue;   // (varias caras que no se dibujan: abanicos, blocks-v12.js)
              const f = FACES[fi];
              let sky, blk;
              if (onBoundary(box.b, fi)) {
                const nx = x + f.dir[0], ny = y + f.dir[1], nz = z + f.dir[2];
                const nd = BLOCKS[world.get(nx, ny, nz)];
                if (nd.opaque) continue;
                // Paneles que encajan entre sí (piezas del rosetón): sin caras internas entre ellos.
                if (def.panel && nd.panel === def.panel) continue;
                // Piezas finas de invernadero juntas (paneles al borde, chaflanes, abanicos: blocks-v12.js), o contra una
                // cristalera en cubo: sin las tapas de sus cantos entre ellas (a través del cristal se veían como rayas).
                if (def.ghSeam && (nd.ghSeam || nd.ghCube)) continue;
                // Paneles de cristal juntos (también uno encima de otro): sin las tapas de sus extremos entre ellos, que a
                // través del cristal se veían como líneas finas en cada junta.
                if (def.connect === 'pane' && nd.connect === 'pane' && def.transparent && nd.transparent) continue;
                sky = skyAt(nx, ny, nz);
                // Pieza maciza junto a otra igual (escalones, tejado...): la luz, la del lado donde está esa cara: si
                // está en la mitad de arriba, la de encima (tejados: el exterior); si en la de abajo, la de debajo
                // (techos de escalones del revés: la habitación). Tejados y rampas: siempre la de encima (miran fuera).
                blk = LIGHT_STOP[id] && LIGHT_HALF[nd.id] ? halfFaceLight(x, y, z, nx, ny, nz, box.b[1] + box.b[4] >= 1 || def.roof || def.ridge) : blkAt(nx, ny, nz);
              } else {
                // Las de los lados, también la del vecino hacia el que miran: un fuste de columna quedaba a oscuras bajo su propio
                // capitel (encima tiene más columna, que hace sombra), aunque le diera el sol.
                sky = fi === 3 ? skyAt(x, y, z) : fi === 2 ? skyAt(x, y + 1, z) : Math.max(skyAt(x, y + 1, z), skyAt(x + f.dir[0], y, z + f.dir[2]));
                // Piezas que frenan la luz (escaleras, losas, tejados...): dentro no hay luz; cada cara la toma del
                // lado hacia el que mira (la de arriba, de encima; las de los lados, del vecino de ese lado).
                const fx = x + f.dir[0], fy = y + f.dir[1], fz = z + f.dir[2];
                blk = !LIGHT_STOP[id] ? blkAt(x, y, z) : LIGHT_HALF[world.get(fx, fy, fz)] ? halfFaceLight(x, y, z, fx, fy, fz, box.b[1] + box.b[4] >= 1 || def.roof || def.ridge) : blkAt(fx, fy, fz);
              }
              // Chimeneas: la luz de su hueco o la de alrededor (arriba, chimLight).
              if (def.lightStop) {
                const fx = x + f.dir[0], fy = y + f.dir[1], fz = z + f.dir[2], fid = world.get(fx, fy, fz);
                if (facesOwnBox(shaped, box, fi)) blk = chimLight(x, y, z, tubeCache, false);
                else if (chimStop(fid)) blk = chimLight(x, y, z, aroundCache, true);
                // Junto a una losa, escalera o tejado (la chimenea que atraviesa un techo de losas): la luz del lado, arriba
                // o abajo, que tenga más. (Lo de siempre, la de encima, dejaba negra la parte que asoma bajo una losa de
                // arriba, la que da a la habitación.)
                else if (LIGHT_HALF[fid] && f.dir[1] === 0) {
                  const a = world.lightAt(x, y + 1, z), b = world.lightAt(fx, fy + 1, fz), c = world.lightAt(x, y - 1, z), d = world.lightAt(fx, fy - 1, fz);
                  blk = Math.max(a, b) >= Math.max(c, d) ? halfFaceLight(x, y, z, fx, fy, fz, true) : halfFaceLight(x, y, z, fx, fy, fz, false);
                }
              }
              // (Balcones y miradores con cristal: solo el cristal va en la malla transparente; lo macizo, en la normal, que si no a
              // veces se ve por delante lo de detrás.)
              const mb = def.transparent && !(def.partPaint && box.t !== undefined && !NOPAINT_TILES.has(box.t)) ? (def.liquid ? water : glass) : def.mirror ? mirror : solid;
              // box.anim: solo esta caja va animada (el chorro de una fuente: su casilla tiene los fotogramas).
              mb.anim = def.animated ? true : box.anim || false;
              // box.t: casilla propia de esta caja (muebles y comida de varios colores).
              // Pintura (PV en blocks-v11.js: pintura, giro y capa de encima).
              // Balcones y miradores (blocks-v12.js): cada parte (por su color) tiene su casilla de pintura; el cristal y la
              // vidriera, solo los tintes de cristal (y quedan transparentes). Lo demás, por caras.
              const part = def.partPaint && box.t !== undefined ? PART_TILE.get(box.t) : undefined, slot = part !== undefined ? part : fi;
              const pv0 = pkb >= 0 ? world.paint.get(pkb + slot) || 0 : 0;
              // Por dentro (box.inner), la pintura de dentro, que va en el sitio de la capa (INNER_NONE: sin pintar; 0: como fuera).
              let pv = pv0;
              if (pv0 && part !== undefined && part < 4 && box.inner && (box.inner >> fi) & 1) { const di = PV.decal(pv0); pv = di === INNER_NONE ? 0 : di && PV.p(di) ? di : pv0; }
              const ppRaw = pv ? PV.p(pv) : null, isTint = !!(ppRaw && ppRaw.kind === 'glassTint'), glassPart = part >= 4;
              const pp = ppRaw && (glassPart ? isTint : !isTint) ? ppRaw : null, dp = pv && part === undefined ? PV.d(pv) : null;
              const tile = pp ? (isTint ? pp.tile : paintTileAt(pp, pv, x + ox, y + oy, z + oz, fi)) : part !== undefined && PART_DEFAULT_TILE.has(box.t) ? PART_DEFAULT_TILE.get(box.t) : box.t !== undefined ? box.t : box.wall ? wallTile(world, x, y, z, fi) : ctm && def.ctm ? ctmTile(world, def, id, x, y, z, fi) : tex[fi];
              // Cristal y vidriera de balcones y miradores (finos; en las diagonales, escalones de medio píxel): los cantos, con
              // la textura de la cara grande, que si no cada escalón sacaba una tira distinta del dibujo (rayas con la vidriera).
              // (Y la misma sombra: con la de su lado, las diagonales salían estriadas, claro y oscuro en cada escalón.)
              // Y la caja, un pelo más pequeña (GLASS_INSET): donde coincide con la carpintería (los escalones de las diagonales
              // de los poligonales), el cristal queda detrás y gana siempre la madera, sin parpadeos.
              if (glassPart && box.proj === undefined) {
                const b = box.b, E = GLASS_INSET;
                box.proj = b[3] - b[0] < b[5] - b[2] ? 0 : 4;
                box.gs = Object.assign({}, box, { b: [b[0] + E, b[1] + E, b[2] + E, b[3] - E, b[4] - E, b[5] - E] });
              }
              const sh = glassPart && fi >> 1 !== box.proj >> 1 ? FACES[box.proj].shade : f.shade;
              mb.boxFace(x, y, z, fi, tile, sh * sky, sh * Math.max(glow, blk), glassPart ? box.gs : box);
              // La capa de encima, un pelo por fuera de la cara (para que no se pelee con la de debajo).
              if (dp) mb.boxFace(x, y, z, fi, dp.tile, f.shade * sky, f.shade * Math.max(glow, blk), decalBox(box, f.dir));
            }
          }
          solid.wave = null;
          // Llamas encima de la caja (hoguera encendida) o la planta de una maceta. Puede ser una lista (las plantas de
          // varios tramos de blocks-v11.js). Si la pieza se ha movido (baja hasta lo que tiene debajo, sube hasta el
          // techo, se acerca a una columna: blocks-v11.js, al final), lo de dentro se mueve con ella.
          if (def.innerCross) {
            let mx = 0, my = 0, mz = 0;
            if (shaped !== def.boxes && shaped.length && def.boxes && def.boxes.length === shaped.length) {
              const a = def.boxes[0].b, c = shaped[0].b;
              mx = c[0] - a[0]; my = c[1] - a[1]; mz = c[2] - a[2];
            }
            for (const ic of Array.isArray(def.innerCross) ? def.innerCross : [def.innerCross]) {
              solid.anim = !ic.still;
              const l = ic.still ? skyAt(x, y, z) : 1, b = ic.still ? blkAt(x, y, z) : 1;
              solid.cross(x + (ic.ox || 0) + mx, y + my, z + (ic.oz || 0) + mz, ic.tile, l, b, ic.y0, ic.h, ic.w || 1);
            }
            solid.anim = !!def.animated;
          }
          // Sumergido: el agua rellena el hueco que deja la pieza.
          const wet = world.wetAt(x, y, z);
          if (wet) drawLiquid(x, y, z, BLOCKS[wet], true);
          continue;
        }
        if (def.liquid) { drawLiquid(x, y, z, def, false); continue; }
        const mb = def.transparent ? glass : def.mirror ? mirror : solid;
        // Pintura, papel pintado o suelo en sus caras (blocks-v11.js): cambia la casilla de esa cara, nada más.
        const pk = world.paint && world.paint.size && canPaint(id) ? ((y * sz + z) * sx + x) * 6 : -1;
        for (let fi = 0; fi < 6; fi++) {
          const f = FACES[fi];
          const nx = x + f.dir[0], ny = y + f.dir[1], nz = z + f.dir[2];
          const nid = world.get(nx, ny, nz);
          if (!shouldDrawFace(def, id, nid)) continue;
          // Cristalera en cubo contra la cara plana de una maciza en chaflán (blocks-v12.js): como entre dos cristaleras.
          if (def.ghCube && BLOCKS[nid].ghLeg && BLOCKS[nid].ghLeg(world.getFn, nx, ny, nz, nid, fi ^ 1)) continue;
          const pv = pk >= 0 ? world.paint.get(pk + fi) || 0 : 0;
          const pp = pv ? PV.p(pv) : null, dp = pv ? PV.d(pv) : null;
          const tile = pp ? paintTileAt(pp, pv, x + ox, y + oy, z + oz, fi) : ctm && def.ctm ? ctmTile(world, def, id, x, y, z, fi) : def.tex[fi];
          // La capa de encima se dibuja después con la misma luz, un pelo por fuera de la cara.
          const ex = x + f.dir[0] * DECAL_LIFT, ey = y + f.dir[1] * DECAL_LIFT, ez = z + f.dir[2] * DECAL_LIFT;
          if (def.fullBright) { mb.face(x, y, z, f, tile, 1, 1, 1); if (dp) mb.face(ex, ey, ez, f, dp.tile, 1, 1, 1); }
          else if (smooth) {
            // Las 9 celdas delante de la cara: luz y si tapan.
            const [t1, t2] = FACE_TAN[fi];
            for (let o1 = -1; o1 <= 1; o1++) for (let o2 = -1; o2 <= 1; o2++) {
              const px = nx + (t1 === 0 ? o1 : 0) + (t2 === 0 ? o2 : 0);
              const py = ny + (t1 === 1 ? o1 : 0) + (t2 === 1 ? o2 : 0);
              const pz = nz + (t1 === 2 ? o1 : 0) + (t2 === 2 ? o2 : 0);
              const ci = (o1 + 1) * 3 + o2 + 1;
              // Lectura directa de los arrays (mucho más rápida que world.get/isLit/lightAt).
              if (px < 0 || pz < 0 || px >= sx || pz >= sz || py >= sy) { cOcc[ci] = 0; cLb[ci] = 0; cSky[ci] = 1; cBlk[ci] = 0; }
              else if (py < 0) { cOcc[ci] = 1; cLb[ci] = 1; cSky[ci] = SHADOW; cBlk[ci] = 0; }
              else {
                const pi = (py * sz + pz) * sx + px;
                cOcc[ci] = OCCLUDES[data[pi]];
                // (Para mezclar la luz, también tapan las piezas que la frenan del todo sin ser bloques enteros: los conductos de
                // chimenea, blocks-v12.js. Si no, la luz de detrás de uno (la de encima de la hoguera) se colaba en la esquina de
                // la cara de al lado. La sombra de los rincones, la de siempre: cOcc.)
                cLb[ci] = OCCLUDES[data[pi]] || (LIGHT_STOP[data[pi]] && !LIGHT_HALF[data[pi]]) ? 1 : 0;
                cSky[ci] = py > heightMap[pz * sx + px] ? 1 : SHADOW;
                cBlk[ci] = BLOCK_BRIGHT[LIGHT_HALF[data[pi]] ? world.lightAt(px, py, pz) : lightArr[pi]];
              }
            }
            const c = f.corners;
            for (let i = 0; i < 4; i++) {
              const s1 = c[i][t1] ? 1 : -1, s2 = c[i][t2] ? 1 : -1;
              const i1 = (s1 + 1) * 3 + 1, i2 = 3 + s2 + 1, ic = (s1 + 1) * 3 + s2 + 1;
              const o1 = cOcc[i1], o2 = cOcc[i2], oc = cOcc[ic];
              const ao = o1 && o2 ? 0 : 3 - o1 - o2 - oc;
              let ss = cSky[4], sb = cBlk[4], n = 1;
              const l1 = cLb[i1], l2 = cLb[i2], lc = cLb[ic];
              if (!l1) { ss += cSky[i1]; sb += cBlk[i1]; n++; }
              if (!l2) { ss += cSky[i2]; sb += cBlk[i2]; n++; }
              if (!lc && !(l1 && l2)) { ss += cSky[ic]; sb += cBlk[ic]; n++; }
              const k = f.shade * AO_CURVE[ao];
              vals[i * 2] = k * ss / n;
              vals[i * 2 + 1] = k * Math.max(glow, sb / n);
            }
            setTint(nx, ny, nz);
            mb.faceSmooth(x, y, z, f, tile, vals);
            if (dp) mb.faceSmooth(ex, ey, ez, f, dp.tile, vals);
          } else {
            const ls = f.shade * skyAt(nx, ny, nz), lb = f.shade * Math.max(glow, blkAt(nx, ny, nz));
            mb.face(x, y, z, f, tile, ls, lb, 1);
            if (dp) mb.face(ex, ey, ez, f, dp.tile, ls, lb, 1);
          }
        }
      }
    }
  }
  return { solid, water, mirror, glass, marks: new Uint16Array(marks), conn: chunkConnectivity(world, x0, y0, z0, x1 - x0, y1 - y0, z1 - z0) };
}

// Geometría de un bloque suelto centrado en el origen (mano e iconos).
function buildItemGeometry(id) {
  const mb = new MeshBuilder(true);
  const def = BLOCKS[id];
  // Pinturas, revestimientos, chapados y suelos (versión 12): en la mano, el menú y el historial, una lámina (algo más
  // fina que una losa), no un bloque: así se ve que es algo que se pone encima, no un bloque que se coloca.
  if (def.paint && (def.paint.kind === 'wall' || def.paint.kind === 'floor')) {
    const box = { b: [0, 0.36, 0, 1, 0.64, 1] };
    for (let fi = 0; fi < 6; fi++) mb.boxFace(-0.5, -0.5, -0.5, fi, def.tex[fi], FACES[fi].shade, 0, box);
  } else if (def.shape === 'cross') mb.cross(-0.5, -0.5, -0.5, def.tex[0], 1, 1);
  else if (def.shape === 'boxes') {
    for (const box of def.itemBoxes || def.boxes)
      for (let fi = 0; fi < 6; fi++)
        if (fi !== box.skip) mb.boxFace(-0.5, -0.5, -0.5, fi, box.t !== undefined ? box.t : def.tex[fi], FACES[fi].shade, 0, box);
  } else for (let fi = 0; fi < 6; fi++) {
    const s = def.fullBright || def.light ? 1 : FACES[fi].shade;
    mb.face(-0.5, -0.5, -0.5, FACES[fi], def.tex[fi], s, 0, 1);
  }
  return mb.toGeometry();
}
