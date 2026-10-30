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
function setBlockLightCurve(level) {
  const k = LIGHT_FALLOFF[level] || 0.8;
  for (let l = 1; l < 16; l++) BLOCK_BRIGHT[l] = Math.pow(k, 15 - l);
}
setBlockLightCurve('normal');

// Coordenadas de textura (u, v) de cada cara según la posición dentro del bloque,
// para que las piezas parciales muestren el trozo de textura que les toca.
const FACE_UV = [
  (x, y, z) => [1 - z, y], // +X
  (x, y, z) => [z, y],     // -X
  (x, y, z) => [x, 1 - z], // +Y
  (x, y, z) => [x, z],     // -Y
  (x, y, z) => [x, y],     // +Z
  (x, y, z) => [1 - x, y], // -Z
];

// Iluminación suave: para cada cara, los dos ejes que la recorren y la curva de oclusión
// ambiental (esquinas más oscuras cuantos más bloques las rodean).
const FACE_TAN = FACES.map((f) => { const a = f.dir.findIndex((v) => v !== 0); return [0, 1, 2].filter((i) => i !== a); });
const AO_CURVE = [0.5, 0.68, 0.84, 1];

// Cuánto se meten hacia dentro las coordenadas de textura de las piezas (en casillas: 1/16 = un píxel).
const UV_INSET = 0.004;
const BOX_UV = [null, null, null, null];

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
class MeshBuilder {
  constructor(item) { this.pos = []; this.uv = []; this.col = []; this.tcol = []; this.idx = []; this.count = 0; this.item = !!item; this.anim = false; this.wave = null; this.tint = LIGHT_TINTS[0]; }

  // El canal azul marca las caras animadas (agua, lava, fuego...): 2 = animada.
  light(sky, blk) {
    if (this.item) this.col.push(sky, sky, sky);
    else { this.col.push(sky, blk, this.anim ? 2 : 1); this.tcol.push(this.tint[0], this.tint[1], this.tint[2]); }
  }

  // Cara de cubo con luz distinta en cada vértice (iluminación suave). v = [sol0, bloque0, sol1, ...].
  faceSmooth(x, y, z, f, tile, v) {
    const c = f.corners, r = Textures.UVS[tile], n = this.count;
    for (let i = 0; i < 4; i++) {
      const k = c[i];
      this.pos.push(x + k[0], y + k[1], z + k[2]);
      this.light(v[i * 2], v[i * 2 + 1]);
    }
    this.uv.push(r[0], r[1], r[2], r[1], r[2], r[3], r[0], r[3]);
    // Se elige la diagonal que evita las franjas raras de la oclusión.
    const b0 = v[0] + v[1], b1 = v[2] + v[3], b2 = v[4] + v[5], b3 = v[6] + v[7];
    if (b0 + b2 < b1 + b3) this.idx.push(n, n + 1, n + 3, n + 1, n + 2, n + 3);
    else this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    this.count += 4;
  }

  face(x, y, z, f, tile, sky, blk, topH) {
    const c = f.corners, r = Textures.UVS[tile], n = this.count;
    for (let i = 0; i < 4; i++) {
      const k = c[i];
      this.pos.push(x + k[0], y + (k[1] === 1 ? topH : 0), z + k[2]);
      this.light(sky, blk);
    }
    this.uv.push(r[0], r[1], r[2], r[1], r[2], r[3], r[0], r[3]);
    this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    this.count += 4;
  }

  // Cara fi de una caja parcial {b: [x0, y0, z0, x1, y1, z1], o: desplazamiento de textura}.
  boxFace(x, y, z, fi, tile, sky, blk, box) {
    const c = FACES[fi].corners, r = Textures.UVS[tile], n = this.count, uvf = FACE_UV[fi];
    const b = box.b, o = box.o;
    // s (opcional): escala de la textura por eje, para estirar una casilla sobre una pieza más larga.
    const s = box.s, ox = o ? o[0] : 0, oy = o ? o[1] : 0, oz = o ? o[2] : 0;
    const L = BOX_UV;
    for (let i = 0; i < 4; i++) {
      const k = c[i];
      const lx = k[0] ? b[3] : b[0], ly = k[1] ? b[4] : b[1], lz = k[2] ? b[5] : b[2];
      L[i] = s ? uvf((lx - ox) * s[0], (ly - oy) * s[1], (lz - oz) * s[2]) : uvf(lx - ox, ly - oy, lz - oz);
    }
    // Las coordenadas se recogen un pelo hacia dentro: si el borde de la pieza cae justo entre dos filas
    // de píxeles, se tomaría a veces la vecina (líneas punteadas en banderas, gallardetes...).
    const cu = (L[0][0] + L[2][0]) / 2, cv = (L[0][1] + L[2][1]) / 2;
    for (let i = 0; i < 4; i++) {
      const k = c[i];
      const lx = k[0] ? b[3] : b[0], ly = k[1] ? b[4] : b[1], lz = k[2] ? b[5] : b[2];
      this.pos.push(x + lx, y + ly, z + lz);
      const u = L[i][0] + Math.sign(cu - L[i][0]) * UV_INSET, v = L[i][1] + Math.sign(cv - L[i][1]) * UV_INSET;
      this.uv.push(r[0] + u * (r[2] - r[0]), r[1] + v * (r[3] - r[1]));
      this.light(sky, blk);
      // Banderas que ondean: el canal azul lleva el eje que se mueve (3 = z, 5 = x) más cuánto (0 junto al mástil, 1 en la punta).
      if (this.wave) {
        const w = this.wave, l = w.along === 0 ? lx : lz;
        this.col[this.col.length - 1] = (w.along === 0 ? 3 : 5) + Math.min(1, Math.max(0, (l - w.pole) * w.dir) / w.len) * 0.99;
      }
    }
    this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    this.count += 4;
  }

  // Planta en forma de X, con ambas caras. y0/h: altura donde empieza y alto (fuego de la hoguera).
  cross(x, y, z, tile, sky, blk, y0 = 0, h = 1, w = 1) {
    const r = Textures.UVS[tile];
    for (const q of CROSS) {
      for (let side = 0; side < 2; side++) {
        const n = this.count;
        const order = side === 0 ? [0, 1, 2, 3] : [1, 0, 3, 2];
        const uvs = [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]];
        for (const i of order) {
          this.pos.push(x + 0.5 + (q[i][0] - 0.5) * w, y + y0 + q[i][1] * h, z + 0.5 + (q[i][2] - 0.5) * w);
          this.uv.push(uvs[i][0], uvs[i][1]);
          this.light(sky, blk);
        }
        this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
        this.count += 4;
      }
    }
  }

  toGeometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (!this.item) g.setAttribute('lightTint', new THREE.Float32BufferAttribute(this.tcol, 3)); // color de la luz de bloques
    g.setIndex(this.count > 65535
      ? new THREE.Uint32BufferAttribute(this.idx, 1)
      : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    return g;
  }
}

function shouldDrawFace(def, id, nid) {
  if (nid === B.AIR) return true;
  const nd = BLOCKS[nid];
  if (nd.opaque) return false;
  if (nid === id && def.cullSelf) return false;
  return true;
}

function meshChunk(world, cx, cy, cz) {
  const solid = new MeshBuilder(), water = new MeshBuilder(), mirror = new MeshBuilder(); // mirror: cristal espejo
  const glass = new MeshBuilder(); // cristales, vidrieras, hielo...: translúcidos que no son líquidos (solo cara delantera)
  const { sx, sz, data } = world;
  const x0 = cx * CHUNK, y0 = cy * CHUNK, z0 = cz * CHUNK;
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
  const smooth = CONFIG.graphics.smoothLighting;
  const sy = world.sy, heightMap = world.heightMap, lightArr = world.light;
  const cSky = new Float32Array(9), cBlk = new Float32Array(9), cOcc = new Uint8Array(9), vals = new Float32Array(8);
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
        const def = BLOCKS[id];
        const glow = def.light > 0 ? 1 : 0;
        solid.anim = water.anim = mirror.anim = glass.anim = !!def.animated;
        if (def.shape === 'cross') {
          solid.cross(x, y, z, def.tex[0], skyAt(x, y, z), Math.max(glow, blkAt(x, y, z)));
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
          solid.wave = def.wave || null;
          for (const box of world.shapeBoxes(x, y, z, id)) {
            for (let fi = 0; fi < 6; fi++) {
              if (fi === box.skip) continue;
              const f = FACES[fi];
              let sky, blk;
              if (onBoundary(box.b, fi)) {
                const nx = x + f.dir[0], ny = y + f.dir[1], nz = z + f.dir[2];
                const nd = BLOCKS[world.get(nx, ny, nz)];
                if (nd.opaque) continue;
                // Paneles que encajan entre sí (piezas del rosetón): sin caras internas entre ellos.
                if (def.panel && nd.panel === def.panel) continue;
                sky = skyAt(nx, ny, nz);
                // Pieza maciza junto a otra igual (escalones, tejado...): la luz, la del lado donde está esa cara: si
                // está en la mitad de arriba, la de encima (tejados: el exterior); si en la de abajo, la de debajo
                // (techos de escalones del revés: la habitación). Tejados y rampas: siempre la de encima (miran fuera).
                blk = LIGHT_STOP[id] && LIGHT_HALF[nd.id] ? halfFaceLight(x, y, z, nx, ny, nz, box.b[1] + box.b[4] >= 1 || def.roof || def.ridge) : blkAt(nx, ny, nz);
              } else {
                sky = fi === 3 ? skyAt(x, y, z) : skyAt(x, y + 1, z);
                // Piezas que frenan la luz (escaleras, losas, tejados...): dentro no hay luz; cada cara la toma del
                // lado hacia el que mira (la de arriba, de encima; las de los lados, del vecino de ese lado).
                const fx = x + f.dir[0], fy = y + f.dir[1], fz = z + f.dir[2];
                blk = !LIGHT_STOP[id] ? blkAt(x, y, z) : LIGHT_HALF[world.get(fx, fy, fz)] ? halfFaceLight(x, y, z, fx, fy, fz, box.b[1] + box.b[4] >= 1 || def.roof || def.ridge) : blkAt(fx, fy, fz);
              }
              const mb = def.transparent ? (def.liquid ? water : glass) : def.mirror ? mirror : solid;
              mb.boxFace(x, y, z, fi, tex[fi], f.shade * sky, f.shade * Math.max(glow, blk), box);
            }
          }
          solid.wave = null;
          // Llamas encima de la caja (hoguera encendida).
          if (def.innerCross) {
            const ic = def.innerCross;
            solid.anim = !ic.still;
            const l = ic.still ? skyAt(x, y, z) : 1, b = ic.still ? blkAt(x, y, z) : 1;
            solid.cross(x + (ic.ox || 0), y, z + (ic.oz || 0), ic.tile, l, b, ic.y0, ic.h, ic.w || 1);
            solid.anim = !!def.animated;
          }
          // Sumergido: el agua rellena el hueco que deja la pieza.
          const wet = world.wetAt(x, y, z);
          if (wet) drawLiquid(x, y, z, BLOCKS[wet], true);
          continue;
        }
        if (def.liquid) { drawLiquid(x, y, z, def, false); continue; }
        const mb = def.transparent ? glass : def.mirror ? mirror : solid;
        for (let fi = 0; fi < 6; fi++) {
          const f = FACES[fi];
          const nx = x + f.dir[0], ny = y + f.dir[1], nz = z + f.dir[2];
          const nid = world.get(nx, ny, nz);
          if (!shouldDrawFace(def, id, nid)) continue;
          if (def.fullBright) mb.face(x, y, z, f, def.tex[fi], 1, 1, 1);
          else if (smooth) {
            // Las 9 celdas delante de la cara: luz y si tapan.
            const [t1, t2] = FACE_TAN[fi];
            for (let o1 = -1; o1 <= 1; o1++) for (let o2 = -1; o2 <= 1; o2++) {
              const px = nx + (t1 === 0 ? o1 : 0) + (t2 === 0 ? o2 : 0);
              const py = ny + (t1 === 1 ? o1 : 0) + (t2 === 1 ? o2 : 0);
              const pz = nz + (t1 === 2 ? o1 : 0) + (t2 === 2 ? o2 : 0);
              const ci = (o1 + 1) * 3 + o2 + 1;
              // Lectura directa de los arrays (mucho más rápida que world.get/isLit/lightAt).
              if (px < 0 || pz < 0 || px >= sx || pz >= sz || py >= sy) { cOcc[ci] = 0; cSky[ci] = 1; cBlk[ci] = 0; }
              else if (py < 0) { cOcc[ci] = 1; cSky[ci] = SHADOW; cBlk[ci] = 0; }
              else {
                const pi = (py * sz + pz) * sx + px;
                cOcc[ci] = OCCLUDES[data[pi]];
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
              if (!o1) { ss += cSky[i1]; sb += cBlk[i1]; n++; }
              if (!o2) { ss += cSky[i2]; sb += cBlk[i2]; n++; }
              if (!oc && !(o1 && o2)) { ss += cSky[ic]; sb += cBlk[ic]; n++; }
              const k = f.shade * AO_CURVE[ao];
              vals[i * 2] = k * ss / n;
              vals[i * 2 + 1] = k * Math.max(glow, sb / n);
            }
            setTint(nx, ny, nz);
            mb.faceSmooth(x, y, z, f, def.tex[fi], vals);
          } else mb.face(x, y, z, f, def.tex[fi], f.shade * skyAt(nx, ny, nz), f.shade * Math.max(glow, blkAt(nx, ny, nz)), 1);
        }
      }
    }
  }
  return { solid, water, mirror, glass };
}

// Geometría de un bloque suelto centrado en el origen (mano e iconos).
function buildItemGeometry(id) {
  const mb = new MeshBuilder(true);
  const def = BLOCKS[id];
  if (def.shape === 'cross') mb.cross(-0.5, -0.5, -0.5, def.tex[0], 1, 1);
  else if (def.shape === 'boxes') {
    for (const box of def.itemBoxes || def.boxes)
      for (let fi = 0; fi < 6; fi++)
        if (fi !== box.skip) mb.boxFace(-0.5, -0.5, -0.5, fi, def.tex[fi], FACES[fi].shade, 0, box);
  } else for (let fi = 0; fi < 6; fi++) {
    const s = def.fullBright || def.light ? 1 : FACES[fi].shade;
    mb.face(-0.5, -0.5, -0.5, FACES[fi], def.tex[fi], s, 0, 1);
  }
  return mb.toGeometry();
}
