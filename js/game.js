'use strict';

const SKY_COLOR = 0x9fc6ff;
const RENDER_DISTANCES = [
  // Total: todo el mundo con los bloques de verdad (pesa: en mundos grandes, mucho).
  { name: 'Total', d: 2048 },
  { name: 'Lejana', d: 256 }, { name: 'Normal', d: 128 }, { name: 'Corta', d: 64 }, { name: 'Mínima', d: 32 },
];
const DEFAULT_HOTBAR = [B.STONE, B.COBBLE, B.BRICK, B.DIRT, B.PLANKS, B.LOG, B.LEAVES, B.GLASS, STAIR_BASE];
// Bloques que un invitado solo puede usar si el anfitrión lo permite.
// Segundos para romper un bloque entero según su material (con rapidez 1). Las plantas se rompen al momento.
// Registro de tirones (saves/tirones.txt): se apunta cada fotograma que tarde más de esto, en milisegundos.
const STUTTER_MS = 33;
const BREAK_TIMES = { grass: 0.3, sand: 0.3, gravel: 0.35, snow: 0.15, cloth: 0.25, glass: 0.2, wood: 0.55, stone: 0.8, metal: 1.0 };

// Texturas de grietas (10 etapas): líneas quebradas desde el centro que crecen con cada etapa.
function makeCrackTextures() {
  const rnd = mulberry32(7), segs = [];
  for (let r = 0; r < 7; r++) {
    let x = 7.5 + (rnd() - 0.5) * 3, y = 7.5 + (rnd() - 0.5) * 3, a = (r / 7) * Math.PI * 2 + rnd() * 0.6;
    for (let s = 0; s < 6; s++) {
      const nx = x + Math.cos(a) * 1.6, ny = y + Math.sin(a) * 1.6;
      segs.push({ x, y, nx, ny, d: s + rnd() * 0.5 });
      x = nx; y = ny; a += (rnd() - 0.5) * 1.1;
    }
  }
  const out = [];
  for (let k = 0; k < 10; k++) {
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    const g = c.getContext('2d');
    g.strokeStyle = 'rgba(0, 0, 0, 0.75)';
    g.lineWidth = 1;
    for (const s of segs) if (s.d <= (k + 1) * 0.6) { g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.nx, s.ny); g.stroke(); }
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
    out.push(t);
  }
  return out;
}

// Casilla del atlas para las burbujas: un aro claro con un brillo.
const BUBBLE_TILE = newTile((a, t) => {
  a.blank(t);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const r = Math.hypot(x - 7.5, y - 7.5);
    if (r < 7.5) a.px(t, x, y, r > 5.5 ? [235, 245, 255] : [180, 210, 255], r > 5.5 ? 255 : 110);
  }
  a.px(t, 5, 4, [255, 255, 255]); a.px(t, 4, 5, [255, 255, 255]); a.px(t, 5, 5, [255, 255, 255]);
});

const UNDERWATER_TINT = new THREE.Color(0.55, 0.72, 1);
// Modelo del cartel de madera de siempre (los nuevos llevan el suyo en def.sign.style; ver blocks-v7.js).
const SIGN_WOOD = { lines: 4, maxLen: 15, pw: 0.875, ph: 0.5, wallT: 2 / 16, wallCy: 0.5, postT: 2 / 16, postCy: 11 / 16, color: '#1a1208' };
function signStyle(def) { return (def.sign && def.sign.style) || SIGN_WOOD; }
// Hacia dónde se lee el texto (de izquierda a derecha) según hacia dónde mira el cartel.
const SIGN_ROT = [Math.PI, Math.PI / 2, 0, -Math.PI / 2];
const signReadDir = (front) => [Math.round(Math.cos(SIGN_ROT[front])), Math.round(-Math.sin(SIGN_ROT[front]))];

// Dibuja el texto del cartel ajustado a su tamaño: sin las líneas vacías de arriba y de abajo,
// y con la letra tan grande como quepa (una sola línea se ve grande).
function drawSignText(g, lines, W, H, st) {
  let a = 0, b = lines.length - 1;
  while (a <= b && !(lines[a] || '').trim()) a++;
  while (b >= a && !(lines[b] || '').trim()) b--;
  const pad = H * 0.08;
  if (st.border) { g.strokeStyle = st.border; g.lineWidth = Math.max(3, H * 0.05); g.strokeRect(pad * 0.6, pad * 0.6, W - pad * 1.2, H - pad * 1.2); }
  if (a > b) return;
  const L = lines.slice(a, b + 1), n = L.length;
  const fontOf = (px) => 'bold ' + px + 'px "VT323", monospace';
  let fs = Math.min((H - pad * 2.4) / n / 0.92, (st.lines >= 4 ? H * 0.5 : H));
  g.font = fontOf(fs);
  const widest = Math.max(...L.map((l) => g.measureText(l).width));
  const room = W - pad * 3;
  if (widest > room) fs *= room / widest;
  g.font = fontOf(fs);
  g.fillStyle = st.color; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (st.glow) { g.shadowColor = st.color; g.shadowBlur = fs * 0.35; }
  const step = fs * 0.92, top = H / 2 - (step * n) / 2 + step / 2;
  L.forEach((l, i) => g.fillText(l, W / 2, top + i * step));
}

// Lo que el tejado y la rampa automáticos pueden pisar: aire, agua, hierba alta, flores y plantas.
const toolCanReplace = (t) => t === B.AIR || BLOCKS[t].liquid || BLOCKS[t].plant || BLOCKS[t].shape === 'cross';
const DANGER_IDS = [B.TNT, B.TNT_LIT, B.FIRE, B.LAVA, B.LAVA_FLOW, B.LAVA_FLOW + 1, B.LAVA_FLOW + 2];
const DIRS6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

const $ = (id) => document.getElementById(id);
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = Keys.text(text);
  return e;
}

// Fila de la lista de partidas: nombre y detalles.
function saveRow(s, current) {
  const row = el('div', 'saveRow' + (current ? ' current' : ''));
  const info = row.appendChild(el('div', 'saveInfo'));
  info.appendChild(el('div', 'saveName', s.name + (current ? '  (actual)' : '')));
  const when = s.savedAt ? new Date(s.savedAt).toLocaleString('es-ES') : 'fecha desconocida';
  info.appendChild(el('div', 'saveMeta', `${s.mode === 'survival' ? 'Survival · ' : ''}${when} · semilla ${s.seed} · ${Math.max(1, Math.round(s.size / 1024))} KB`));
  return row;
}

function downloadBytes(bytes, filename) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
  const a = el('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// Semilla: número tal cual, texto convertido con un hash, vacío = aleatoria.
function parseSeed(text) {
  const t = text.trim();
  if (!t) return undefined;
  if (/^-?\d+$/.test(t)) return Number(BigInt.asIntN(32, BigInt(t)));
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 0x01000193);
  return h | 0;
}

// ---------- Actualizaciones programadas (líquidos, gravedad, plantas) ----------
class Ticker {
  constructor() { this.queue = new Map(); this.time = 0; }
  schedule(key, delay) {
    const t = this.time + delay;
    const prev = this.queue.get(key);
    if (prev === undefined || t < prev) this.queue.set(key, t);
  }
  due(max) {
    const out = [];
    for (const [k, t] of this.queue) {
      if (t <= this.time) { out.push(k); if (out.length >= max) break; }
    }
    for (const k of out) this.queue.delete(k);
    return out;
  }
}

const LIQUID_MODES = { moderno: 'Modernos', clasico: 'Clásicos (sin límite)', quieto: 'Quietos' };

function updateDelay(id, liquidMode) {
  const def = BLOCKS[id];
  if (def.liquid) {
    if (liquidMode === 'quieto') return -1;
    return def.liquidKind === 'water' ? CONFIG.physics.waterDelay : CONFIG.physics.lavaDelay;
  }
  switch (id) {
    case B.SAND: case B.GRAVEL: return CONFIG.physics.sandFalls ? 0.05 : -1;
    case B.GRASS: return CONFIG.physics.grassGrows ? 1.0 : -1;
    default:
      if (id === B.FIRE) return 1 + Math.random() * 2;
      if (id === B.TNT_LIT) return 3; // mecha
      return BLOCKS[id].canStay ? 0 : -1;
  }
}

// Direcciones de los rayos del eco (Game.updateEcho): alrededor y hacia arriba, inclinados y en vertical.
const ECHO_REACH = 32;
const ECHO_DIRS = [];
for (const [up, n] of [[0.05, 8], [0.6, 6], [1.8, 5]]) for (let i = 0; i < n; i++) ECHO_DIRS.push(new THREE.Vector3(Math.cos((i + up) * Math.PI * 2 / n), up, Math.sin((i + up) * Math.PI * 2 / n)).normalize());
ECHO_DIRS.push(new THREE.Vector3(0, 1, 0));
const ECHO_HARD = { stone: 1, metal: 1, glass: 0.95, wood: 0.7, gravel: 0.65, sand: 0.5, grass: 0.35, snow: 0.3, wool: 0.1, cloth: 0.1 };

// Raycast por voxeles (Amanatides & Woo).
function raycast(world, o, dir, maxDist) {
  let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z);
  const sx = Math.sign(dir.x), sy = Math.sign(dir.y), sz = Math.sign(dir.z);
  const tdx = sx ? Math.abs(1 / dir.x) : Infinity;
  const tdy = sy ? Math.abs(1 / dir.y) : Infinity;
  const tdz = sz ? Math.abs(1 / dir.z) : Infinity;
  let tmx = sx > 0 ? (x + 1 - o.x) * tdx : sx < 0 ? (o.x - x) * tdx : Infinity;
  let tmy = sy > 0 ? (y + 1 - o.y) * tdy : sy < 0 ? (o.y - y) * tdy : Infinity;
  let tmz = sz > 0 ? (z + 1 - o.z) * tdz : sz < 0 ? (o.z - z) * tdz : Infinity;
  let n = [0, 0, 0], t = 0;
  while (t <= maxDist) {
    const id = world.get(x, y, z);
    if (id !== B.AIR && BLOCKS[id].selectable && y >= 0) {
      const boxes = world.pickBoxes(x, y, z, id);
      if (!boxes) return { x, y, z, id, n, t };
      // Bloque parcial (escalera): comprobar contra cada caja.
      let best = null;
      for (const { b } of boxes) {
        const hit = rayBox(o, dir, [x + b[0], y + b[1], z + b[2], x + b[3], y + b[4], z + b[5]]);
        if (hit && hit.t <= maxDist && (!best || hit.t < best.t)) best = hit;
      }
      if (best) return { x, y, z, id, n: best.n, t: best.t };
    }
    if (tmx < tmy && tmx < tmz) { x += sx; t = tmx; tmx += tdx; n = [-sx, 0, 0]; }
    else if (tmy < tmz) { y += sy; t = tmy; tmy += tdy; n = [0, -sy, 0]; }
    else { z += sz; t = tmz; tmz += tdz; n = [0, 0, -sz]; }
    // Fuera del mundo y alejándose: ya no puede encontrar nada (allí todo es aire). Así un rayo
    // largo, como el del telémetro, no recorre en vano cientos de celdas vacías.
    if ((x < 0 && sx <= 0) || (x >= world.sx && sx >= 0) || (z < 0 && sz <= 0) || (z >= world.sz && sz >= 0) ||
        (y >= world.sy && sy >= 0) || (y < 0 && sy <= 0)) return null;
  }
  return null;
}

// Intersección rayo-caja (método de las losas). Devuelve distancia y normal de la cara de entrada.
// Vías impulsoras: hasta cuántas vías de distancia pasa la energía por una tira de impulsoras seguidas (boostChain).
const BOOST_CHAIN = 8;

function rayBox(o, d, b) {
  const O = [o.x, o.y, o.z], D = [d.x, d.y, d.z];
  let tmin = -Infinity, tmax = Infinity, n = [0, 0, 0];
  for (let a = 0; a < 3; a++) {
    if (D[a] === 0) { if (O[a] < b[a] || O[a] > b[a + 3]) return null; continue; }
    let t1 = (b[a] - O[a]) / D[a], t2 = (b[a + 3] - O[a]) / D[a];
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) { tmin = t1; n = [0, 0, 0]; n[a] = D[a] > 0 ? -1 : 1; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  if (tmax < 0) return null;
  return { t: Math.max(0, tmin), n };
}

// Sustituye el color por vértice por la mezcla de luz del sol (r) y luz de bloques (g).
// seasonal: también las estaciones (seasons.js): los bloques sólidos (true) y el agua ('agua': el hielo); el cristal, no.
function patchLighting(mat, uniforms, seasonal) {
  // Distinta clave de programa según las opciones, para que Three recompile al cambiarlas.
  mat.customProgramCacheKey = () => 'mcrf-' + CONFIG.graphics.animatedTextures + (seasonal ? (seasonal === 'agua' ? '-agua' : '-est') : '');
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSkyLight = uniforms.uSkyLight;
    sh.uniforms.uTime = uniforms.uTime;
    sh.uniforms.uDynPos = uniforms.uDynPos; sh.uniforms.uDynLight = uniforms.uDynLight; sh.uniforms.uDynTint = uniforms.uDynTint;
    sh.uniforms.uBeam = uniforms.uBeam; sh.uniforms.uBeamPos = uniforms.uBeamPos; sh.uniforms.uBeamDir = uniforms.uBeamDir;   // (el casco de minero: lights.js)
    // Texturas animadas: las caras marcadas (canal azul = 2) avanzan de casilla en el atlas: 4 fotogramas, 5 por segundo;
    // con 2,25 (el chorro de las fuentes), 8 a 12 por segundo.
    // Banderas que ondean: canal azul 3-4 = se mueve en z, 5-6 = en x; la parte decimal es cuánto.
    if (CONFIG.graphics.animatedTextures) {
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <uv_vertex>',
        '#include <uv_vertex>\n  if (color.b > 1.5 && color.b < 2.5) vUv.x += (color.b > 2.1 ? floor(mod(uTime * 12.0, 8.0)) : floor(mod(uTime * 5.0, 4.0))) / ' + ATLAS_COLS.toFixed(1) + ';')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  if (color.b > 2.5) {\n' +
          '    float wv = sin(uTime * 4.0 - (position.x + position.z) * 3.0) * 0.09 + sin(uTime * 7.3 - (position.x + position.z) * 6.0) * 0.03;\n' +
          '    if (color.b > 4.5) transformed.x += wv * (color.b - 5.0); else transformed.z += wv * (color.b - 3.0);\n  }');
    }
    // Color de la luz de bloques (antorchas cálidas, letreros rojos, lava naranja...): atributo lightTint.
    // Luz dinámica: lo que lleva el jugador en la mano ilumina según la distancia (uDynLight = radio; 0 = apagada).
    sh.vertexShader = 'attribute vec3 lightTint;\nvarying vec3 vTint;\nvarying float vDyn;\nuniform vec3 uDynPos;\nuniform float uDynLight;\nvarying float vBeam;\nuniform float uBeam;\nuniform vec3 uBeamPos;\nuniform vec3 uBeamDir;\n' + sh.vertexShader.replace('#include <color_vertex>',
      '#include <color_vertex>\n  vTint = lightTint;\n  vDyn = uDynLight > 0.0 ? max(0.0, 1.0 - distance(position, uDynPos) / uDynLight) : 0.0;\n  vBeam = 0.0;\n  if (uBeam > 0.0) { vec3 bd = position - uBeamPos; float bl = max(length(bd), 0.01); vBeam = max(max(0.0, 1.0 - bl / uBeam) * smoothstep(0.78, 0.96, dot(bd, uBeamDir) / bl), max(0.0, 1.0 - bl / ' + LIGHTS.near.toFixed(1) + ') * 0.5); }');
    if (seasonal) {
      sh.uniforms.uSeason = Seasons.uniforms.uSeason; sh.uniforms.uSeaLeaf = Seasons.uniforms.uSeaLeaf; sh.uniforms.uSeasonCls = { value: Seasons.classTexture() };
      sh.uniforms.uSeaRain = Seasons.uniforms.uSeaRain; sh.uniforms.uSeaRainSize = Seasons.uniforms.uSeaRainSize;
      sh.vertexShader = Seasons.vertex + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>' + Seasons.vertexMain);
      sh.fragmentShader = Seasons.fragmentHead + sh.fragmentShader.replace('#include <color_fragment>', (seasonal === 'agua' ? Seasons.ice() : Seasons.fragment()) + '#include <color_fragment>');
    }
    sh.fragmentShader = 'uniform vec3 uSkyLight;\nuniform vec3 uDynTint;\nvarying vec3 vTint;\nvarying float vDyn;\nvarying float vBeam;\n' + sh.fragmentShader.replace('#include <color_fragment>',
      'vec3 lightC = max(uSkyLight * vColor.r, vTint * vColor.g);\n  lightC = max(lightC, uDynTint * vDyn * (2.0 - vDyn) * clamp(vColor.r * 1.4, 0.35, 1.0));\n  lightC = max(lightC, vec3(' + LIGHTS.tint.map((v) => v.toFixed(2)).join(', ') + ') * vBeam * (2.0 - vBeam) * clamp(vColor.r * 1.4, 0.35, 1.0));\n  diffuseColor.rgb *= max(lightC, vec3(0.03));');
  };
}

// Bloques cuya forma depende de otros a más de un bloque (ver Game.refreshFar): barandillas rectas y de escalera, bancos que
// se unen.
const FAR_SHAPE = new Uint8Array(MAX_BLOCK_IDS);
for (let i = 0; i < BLOCKS.length; i++) { const d = BLOCKS[i]; if (d && (d.railKind || d.benchJoin || d.lowCurb)) FAR_SHAPE[i] = 1; }

// Asientos: bancos, sillas, taburetes, sofás y tronos (clic derecho: sentarse; ver Game.sitOn).
const SEAT = new Uint8Array(MAX_BLOCK_IDS);
for (let i = 0; i < BLOCKS.length; i++) { const d = BLOCKS[i]; if (d && d.shape === 'boxes' && /^(Silla|Taburete|Banco(?! de trabajo)|Banqueta|Sofá|Trono)/.test(d.name || '')) SEAT[i] = 1; }

// Los cuatro rumbos, en el orden de DIR_XZ (0 = -Z).
const CARDINAL = ['Norte (-Z)', 'Este (+X)', 'Sur (+Z)', 'Oeste (-X)'];

const TIME_MODES = { ciclo: 'Ciclo automático', dia: 'Siempre de día', atardecer: 'Siempre atardecer', noche: 'Siempre de noche', amanecer: 'Siempre amanecer' };
const FIXED_HOURS = { dia: 0.25, noche: 0.75, atardecer: 0.475, amanecer: 0.025 }; // momento del día de cada modo fijo
const smoothstep = (e0, e1, x) => { const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return k * k * (3 - 2 * k); };
const C_DAY = new THREE.Color(0x9fc6ff), C_NIGHT = new THREE.Color(0x060a18), C_SUNSET = new THREE.Color(0xf09a5a);
const C_RAIN = new THREE.Color(0x8a939e);
const C_DAWN = new THREE.Color(0xf2a68c);
const C_STORM = new THREE.Color(0x2c3038), C_FLASH = new THREE.Color(0xe6ecff);
const MIST_COLOR = new THREE.Color(0xd8d2d8); // bruma del amanecer

class Game {
  constructor() {
    this.canvas = $('game');
    this.autoRes = new AutoRes();
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false });
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.autoClear = false;
    // Si la tarjeta gráfica se pierde (Windows reinicia el controlador, o se queda sin memoria de vídeo): ver glLost.
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.glLost(); });
    this.canvas.addEventListener('webglcontextrestored', () => this.glBack());
    try { const gl = this.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); this.gpuName = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch (e) { this.gpuName = '?'; }
    this.startedAt = performance.now();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(SKY_COLOR);
    this.scene.fog = new THREE.Fog(SKY_COLOR, 60, 128);
    this.camera = new THREE.PerspectiveCamera(CONFIG.player.fov, 1, 0.05, 1500);
    this.camera.rotation.order = 'YXZ';

    this.materials = {
      solid: new THREE.MeshBasicMaterial({ map: Textures.texture, vertexColors: true, alphaTest: 0.5 }),
      water: new THREE.MeshBasicMaterial({
        map: Textures.texture, vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false,
      }),
      // Cristales y vidrieras: solo la cara que mira al jugador. Con las dos caras se veía la de atrás
      // (con el dibujo al revés) a través de la de delante, como si el exterior se reflejara dentro.
      glass: new THREE.MeshBasicMaterial({
        map: Textures.texture, vertexColors: true, transparent: true, depthWrite: false,
      }),
      glassDepth: new THREE.MeshBasicMaterial({ map: Textures.texture, alphaTest: 0.99, colorWrite: false }),
    };
    this.lightUniforms = { uSkyLight: { value: new THREE.Color(1, 1, 1) }, uTime: { value: 0 }, uDynPos: { value: new THREE.Vector3() }, uDynLight: { value: 0 }, uDynTint: { value: new THREE.Color(1, 1, 1) }, uBeam: { value: 0 }, uBeamPos: { value: new THREE.Vector3() }, uBeamDir: { value: new THREE.Vector3(0, 0, -1) } };
    this.viewMode = 0; // 0 = primera persona, 1 = tercera por detrás, 2 = tercera de frente
    patchLighting(this.materials.solid, this.lightUniforms, true);
    patchLighting(this.materials.water, this.lightUniforms, 'agua');
    patchLighting(this.materials.glass, this.lightUniforms);

    // Cristal espejo: refleja una imagen del entorno tomada desde el jugador cada poco tiempo.
    const res = CONFIG.graphics.mirrorResolution;
    this.mirrorTarget = new THREE.WebGLCubeRenderTarget(res, { generateMipmaps: false });
    this.mirrorCam = new THREE.CubeCamera(0.3, 400, this.mirrorTarget);
    this.materials.mirror = new THREE.MeshBasicMaterial({
      map: Textures.texture, vertexColors: true, alphaTest: 0.5,
      envMap: CONFIG.graphics.mirrorReflections ? this.mirrorTarget.texture : null,
      combine: THREE.MixOperation, reflectivity: 0.75,
    });
    patchLighting(this.materials.mirror, this.lightUniforms);
    this.mirrorTimer = 0;
    this.time = { mode: CONFIG.time.mode, t: 0.02 };
    this.liquidMode = CONFIG.physics.liquidMode;

    // Herramientas de construcción: selección (amarillo) y vista previa del pegado (cian).
    const edgeBoxLines = (color) => {
      const m = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
        new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.9 }));
      m.renderOrder = 10;
      m.visible = false;
      this.scene.add(m);
      return m;
    };
    this.selBox = edgeBoxLines(0xffd000);
    // Grietas sobre el bloque que se está rompiendo.
    this.crackTex = makeCrackTextures();
    this.crack = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({
      map: this.crackTex[0], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
    this.crack.renderOrder = 2;
    this.crack.visible = false;
    this.scene.add(this.crack);
    this.breaking = null; this.breakCooldown = 0; this.breakFirst = false;
    setBlockLightCurve(CONFIG.graphics.lightLevel);
    // Halos de luz: un brillo suave, del color de la luz, alrededor de cada llama (pequeño) y lámpara (grande).
    {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const gc = c.getContext('2d'), grad = gc.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, 'rgba(255,255,255,0.9)'); grad.addColorStop(0.25, 'rgba(255,255,255,0.45)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
      gc.fillStyle = grad; gc.fillRect(0, 0, 64, 64);
      const tex = new THREE.CanvasTexture(c);
      this.glows = [0.9, 2.4].map((size) => {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(1500 * 3), 3));
        geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(1500 * 3), 3));
        geo.setDrawRange(0, 0);
        const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: tex, size, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true }));
        pts.frustumCulled = false; pts.renderOrder = 3; pts.userData.size = size; pts.visible = CONFIG.graphics.glowLevel > 0;
        this.scene.add(pts);
        return pts;
      });
    }
    this.pasteBox = edgeBoxLines(0x00e0ff);
    this.buildMode = false;
    this.particles = new Particles(this.scene, Textures.texture, CONFIG.graphics.maxParticles);
    this.weather = new Weather(this.scene);
    this.winter = new Winter(this);   // hielo, huellas y vaho (winter.js)
    this.mobs = new Mobs(this.scene);
    this.net = new Net(this);
    this.siege = new Siege(this);
    this.ambient = new Ambient(this);
    this.movers = new Movers(this);   // relojes, campanas, molinos y norias (movers.js)
    this.boats = new Boats(this);     // barcas (boats.js)
    this.horses = new Horses(this);   // caballos (horses.js)
    this.lights = new Lights(this);   // antorcha en la izquierda y casco de minero (lights.js)
    this.prog = new Progress(this); this.works = new Works(this); this.museum = new Museum(this); this.games = new Minigames(this);   // progreso, retos, museo y minijuegos
    this.zips = new Zips(this); this.glider = new Glider(this); this.balloons = new Balloons(this);   // tirolinas, ala delta y globos (airways.js)
    this.carts = new Carts(this);     // vagonetas (carts.js)
    this.catenary = new Catenary(this);   // cable de los tranvías (catenary.js)
    MobModels.hit = (m) => Jobs.strike(this, m);
    this.survival = new Survival(this);   // vida, hambre y morir (survival.js)
    this.bag = new Bag(this);   // inventario y cofres del survival (inventory.js)
    this.fishing = new Fishing(this); this.places = new Places(this);   // pesca (fishing.js) y sitios por descubrir (places.js)
    this.farm = new Farm(this); this.herd = this.mobs.herd = new Herd(this);   // huertos y cría (farm.js)
    this.monsters = this.mobs.foes = new Monsters(this);   // monstruos del survival (monsters.js)
    this.trade = new Trade(this);   // comerciar y encargos (trade.js)
    this.villagers = this.mobs.minds = new Villagers(this);   // vida de los pueblos (villagers.js)
    this.decor = new Decor(this);         // modos de decoración: Navidad, Halloween, Cyberpunk... (decor.js)
    this.weather.decor = this.decor;      // (para sus rayos)
    this.shooting = new ShootingStars(this);   // estrellas fugaces (firmament.js)
    this.aurora = new Aurora(this);       // auroras boreales de las noches de invierno (aurora.js)
    this.sleigh = new Sleigh(this);       // trineo de Papá Noel (sleigh.js)
    this.lifts = new Lifts(this);     // ascensores (lifts.js)
    this.debris = new Debris(this);   // cascotes que vuelan (debris.js)
    this.treeFall = new TreeFall(this);   // árboles que caen al talarlos (treefall.js)
    this.blastFx = new BlastFx(this);     // fogonazo, bola de fuego y humo de las explosiones grandes (blastfx.js)
    this.copy = new CopyTools(this);     // la copia: vista previa, espejo, fijarla, repetirla (copytools.js)
    this.tools = new BuildTools(this);   // tejado, terreno, terrazas, guía, regla y rejilla (buildtools.js)
    this.nature = new Nature(this);
    this.collapse = new Collapse(this);
    this.targetMob = null;
    this.emitters = [];
    this.emitScanT = 0;
    this.stepAcc = 0; this.lastWalk = 0; this.wasInWater = false;
    this.buttonTimers = new Map();
    this.signMeshes = new Map();
    this.signEditing = false;
    this.sel = { a: null, b: null };
    this.clipboard = null;
    this.undoStack = []; this.redoStack = [];

    // Contorno del bloque apuntado.
    this.selection = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)),
      new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55 }));
    this.selection.visible = false;
    this.scene.add(this.selection);
    // Vista previa de pintar agachado (updatePaintPreview): las caras que cambiarían.
    this.paintPrev = { key: '', at: 0, text: '', mesh: new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({
      color: 0xffd000, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide, fog: false })) };
    this.paintPrev.mesh.visible = false; this.paintPrev.mesh.frustumCulled = false; this.paintPrev.mesh.renderOrder = 9;
    this.scene.add(this.paintPrev.mesh);

    // Bloque en la mano (escena aparte dibujada encima).
    this.handScene = new THREE.Scene();
    this.handCam = new THREE.PerspectiveCamera(CONFIG.player.fov, 1, 0.01, 10);
    this.handMat = new THREE.MeshBasicMaterial({
      map: Textures.texture, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, fog: false,
    });
    this.hand = new THREE.Mesh(new THREE.BufferGeometry(), this.handMat);
    this.handScene.add(this.hand);
    this.handId = -1;
    this.swingT = 0;

    this.player = new Player();
    this.ticker = new Ticker();
    this.hotbar = DEFAULT_HOTBAR.slice();
    this.slot = 0;
    const rd = RENDER_DISTANCES.findIndex((r) => r.name === CONFIG.game.renderDistance);
    this.renderDist = rd >= 0 ? rd : RENDER_DISTANCES.findIndex((r) => r.name === 'Normal');
    this.keys = {};
    this.mouse = [false, false, false];
    this.mouseTimer = 0;
    this.lastSpace = 0;
    this.playing = false;
    this.inventoryOpen = false;
    this.showDebug = false;
    this.target = null;
    this.world = null;
    this.chunks = null;
    this.env = null;
    this.fps = 0; this.frames = 0; this.fpsTime = 0;
    this.visTimer = 0;
    this.autosaveTimer = 0;

    this.buildUI();
    this.bindEvents();
    this.bindMapEvents();
    this.minimap = new Minimap($('minimap'));
    this.compass = new Compass($('compass'));
    this.showCorner();
    this.resize();
    this.applyRenderDistance();
  }

  // ---------- Interfaz ----------
  buildUI() {
    const hb = $('hotbar');
    hb.innerHTML = '';
    for (let i = 0; i < 9; i++) {
      const s = document.createElement('div');
      s.className = 'slot';
      s.appendChild(document.createElement('img'));
      hb.appendChild(s);
    }
    // Fondo de las ventanas: la tierra del propio juego, oscurecida (como las pantallas de Minecraft).
    try { document.documentElement.style.setProperty('--dirt', 'url(' + Textures.tileCanvas(T.DIRT).toDataURL() + ')'); } catch (e) { /* sin fondo */ }
    const tabs = $('invTabs');
    tabs.innerHTML = '';
    INVENTORY_TABS.forEach((tab, i) => {
      const b = tabs.appendChild(el('button', 'invTab'));
      const icon = b.appendChild(el('img'));
      icon.src = Textures.icon(tab.items[0]);
      b.appendChild(el('span', '', tab.name));
      b.title = tab.name;
      b.onclick = () => { this.invSub = -1; this.showInvTab(i); };
    });
    // Recientes: guardados en el navegador con sus números. Si eran de antes de la versión 11, los bloques del editor
    // se pasan a su sitio nuevo (mcrf.customBase: dónde empezaban cuando se guardaron).
    try {
      const base = Number(localStorage.getItem('mcrf.customBase')) || 8192;
      this.recent = JSON.parse(localStorage.getItem('mcrf.recientes') || '[]').map((id) => convertCustomId(id, base)).filter((id) => BLOCKS[id] && BLOCKS[id].name);
      if (base !== CUSTOM_BASE) { localStorage.setItem('mcrf.recientes', JSON.stringify(this.recent)); localStorage.setItem('mcrf.customBase', String(CUSTOM_BASE)); }
    } catch (e) { this.recent = []; }
    this.invTab = 0; this.invSub = -1;
    this.showInvTab(0);
    // Buscador: escribe parte del nombre y salen los bloques de todas las pestañas.
    const search = $('invSearch');
    // (Una sola pasada por fotograma: si escribes deprisa, las letras salen al momento y la rejilla se rehace una vez.)
    search.addEventListener('input', () => {
      if (this._searchRaf) return;
      this._searchRaf = requestAnimationFrame(() => { this._searchRaf = 0; this.showInvTab(this.invTab); });
    });
    search.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { if (search.value) { search.value = ''; this.showInvTab(this.invTab); } else this.closeInventory(); }
      if (e.key === 'Enter') { const first = $('invGrid').querySelector('.invCell'); if (first) first.click(); }
    });
    this.updateHotbar();
  }

  showInvTab(i) {
    this.invTab = i;
    const norm = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const q = norm(($('invSearch') && $('invSearch').value || '').trim());
    [...$('invTabs').children].forEach((b, k) => b.classList.toggle('active', !q && k === i));
    const grid = $('invGrid');
    grid.innerHTML = '';
    // Subcategorías de la pestaña ("Todo" y una por grupo).
    const tab = INVENTORY_TABS[i], subs = $('invSubs');
    subs.innerHTML = '';
    if (this.invSub >= tab.groups.length) this.invSub = -1;
    if (!q && tab.groups.length > 1) [{ name: 'Todo' }, ...tab.groups].forEach((g, k) => {
      const b = subs.appendChild(el('button', 'invSub', g.name));
      b.classList.toggle('active', k - 1 === this.invSub);
      b.onclick = () => { this.invSub = k - 1; this.showInvTab(i); };
    });
    // Recientes: los últimos bloques elegidos en este menú (no salen mientras se busca).
    const rec = $('invRecent');
    rec.innerHTML = '';
    if (!q && this.recent && this.recent.length) {
      rec.appendChild(el('span', 'invRecentLabel', 'Recientes'));
      for (const id of this.recent) rec.appendChild(this.invCell(id));
    }
    let items = this.invSub >= 0 ? tab.groups[this.invSub].items : tab.items;
    if (q) {
      // Cada palabra, en el nombre del bloque o en el de su grupo o pestaña; sin plurales («relojes» encuentra «reloj»).
      // Primero los que empiezan por lo buscado, luego los que lo tienen en el nombre y después los de su grupo.
      const stem = (w) => (w.length > 4 && w.endsWith('es') ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w);
      const words = q.split(/\s+/).map(stem);
      const score = ([, n, g]) => {
        if (!words.every((w) => n.includes(w) || g.includes(w))) return -1;
        return n.startsWith(words[0]) ? 0 : words.every((w) => n.includes(w)) ? 1 : 2;
      };
      items = this.invIndex(norm).map((e) => [e[0], score(e)]).filter((e) => e[1] >= 0).sort((a, b) => a[1] - b[1]).map((e) => e[0]);
      if (!items.length) grid.appendChild(el('div', 'saveEmpty', 'Ningún bloque se llama así.'));
    }
    grid.scrollTop = 0;
    // Las primeras casillas ya; el resto, por tandas en los fotogramas siguientes (se corta si cambia la búsqueda).
    // Las casillas se guardan y se reutilizan: crear miles de golpe es lo que hacía ir lento el buscador.
    // Cada tanda va por tiempo, no por número: un icono que aún no se ha dibujado cuesta unos milisegundos.
    const token = this._invToken = (this._invToken || 0) + 1;
    let k = 0;
    const batch = (min, ms) => {
      if (token !== this._invToken) return;
      const frag = document.createDocumentFragment(), t0 = performance.now();
      while (k < items.length && (k < min || performance.now() - t0 < ms)) frag.appendChild(this.gridCell(items[k++]));
      grid.appendChild(frag);
      this.invFilling = k < items.length;   // (las pruebas esperan a que se apague)
      if (this.invFilling) requestAnimationFrame(() => batch(0, 8));
    };
    batch(22, 10);
  }

  // Con el menú de bloques abierto, dibuja en los ratos libres los iconos que faltan, para que el buscador no tenga que
  // hacerlo mientras escribes. Solo con el menú abierto (jugando podría retrasar algún fotograma) y con margen de sobra;
  // si no hay ratos libres no pasa nada: el buscador los dibuja igual, por tandas.
  warmInvIcons() {
    if (!window.requestIdleCallback || this._warmDone || this._warming) return;
    const ids = this._warmIds || (this._warmIds = [...new Set(INVENTORY_TABS.flatMap((t) => t.items))]);
    this._warming = true;
    const step = (d) => {
      if (!this.inventoryOpen) { this._warming = false; return; }   // al volver a abrirlo sigue por donde iba
      let k = this._warmK || 0;
      while (k < ids.length && d.timeRemaining() > 8) { try { Textures.icon(ids[k]); } catch (e) { /* sin icono */ } k++; }
      this._warmK = k;
      if (k < ids.length) requestIdleCallback(step); else { this._warming = false; this._warmDone = true; }
    };
    requestIdleCallback(step);
  }

  // Los bloques del menú con su nombre y su «Pestaña › Grupo» ya normalizados (se calcula una vez).
  invIndex(norm) {
    if (!this._invIndex) {
      const where = this.invWhere();
      this._invIndex = [...new Set(INVENTORY_TABS.flatMap((t) => t.items))].map((id) => [id, norm(BLOCKS[id].name), norm(where.get(id) || '')]);
    }
    return this._invIndex;
  }

  // Casilla de la rejilla, guardada por bloque (las de recientes van aparte: una casilla no puede estar en dos sitios).
  gridCell(id) {
    const cache = this._gridCells || (this._gridCells = new Map());
    let c = cache.get(id);
    if (!c) cache.set(id, (c = this.invCell(id)));
    return c;
  }

  // Dónde está cada bloque del menú: «Pestaña › Grupo» (el primero en que salga).
  invWhere() {
    if (!this._invWhere) {
      const m = new Map();
      for (const t of INVENTORY_TABS) for (const g of t.groups || []) for (const id of g.items) if (!m.has(id)) m.set(id, t.name + (g.name && g.name !== t.name ? ' › ' + g.name : ''));
      this._invWhere = m;
    }
    return this._invWhere;
  }

  // Casilla de un bloque en el menú de bloques: al pulsarla va a la mano y se apunta en recientes.
  invCell(id) {
    const cell = el('button', 'invCell');
    cell.title = BLOCKS[id].name;
    const img = el('img');
    img.src = Textures.icon(id);
    cell.appendChild(img);
    cell.addEventListener('mouseenter', () => {
      const w = this.invWhere().get(id);
      $('invName').textContent = BLOCKS[id].name + (w ? '  ·  ' + w : '');
    });
    // (Versión 12: clic derecho, la tarjeta «Cómo se usa» junto a la casilla (help.js); se va al salir de ella.)
    cell.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (ItemHelp.card().classList.contains('near')) { ItemHelp.hide(); return; }
      ItemHelp.showAt(ItemHelp.of(id, this.invWhere().get(id)), cell.getBoundingClientRect());
    });
    cell.addEventListener('mouseleave', () => { $('invName').textContent = 'Seleccionar bloque'; ItemHelp.hide(); });
    cell.addEventListener('click', () => {
      this.hotbar[this.slot] = id;
      this.recent = [id, ...(this.recent || []).filter((r) => r !== id)].slice(0, 12);
      try { localStorage.setItem('mcrf.recientes', JSON.stringify(this.recent)); } catch (e) { /* sin almacenamiento */ }
      this.updateHotbar();
      this.closeInventory();
      this.showHandHint();
    });
    return cell;
  }

  updateHotbar() {
    const slots = $('hotbar').children;
    for (let i = 0; i < 9; i++) {
      slots[i].classList.toggle('selected', i === this.slot);
      slots[i].firstChild.src = Textures.icon(this.hotbar[i]);
      const s = this.bag && this.bag.on ? this.bag.slots[i] : null;
      slots[i].firstChild.style.visibility = this.bag && this.bag.on && !s ? 'hidden' : '';
      if (!slots[i].children[1]) slots[i].appendChild(el('span', 'bagN'));
      slots[i].children[1].textContent = s && s.n > 1 ? s.n : '';
      if (!slots[i].children[2]) slots[i].appendChild(el('span', 'bagW'));
      Bag.bar(slots[i].children[2], s);
    }
  }

  selectSlot(i) {
    this.slot = (i + 9) % 9;
    this.updateHotbar();
    this.showBlockName(this.hotbar[this.slot] ? BLOCKS[this.hotbar[this.slot]].name : '');
    this.showHandHint();
  }

  // Versión 12 (help.js): la línea corta de cómo se usa lo que llevas en la mano, encima de la barra (si está en Opciones);
  // con la ayuda abierta (F6), la ficha entera de la nueva.
  showHandHint() {
    const id = this.hotbar[this.slot];
    const el = $('handHint');
    if (ItemHelp.pinned()) { if (el) el.classList.remove('show'); ItemHelp.showPinned(ItemHelp.of(id, this.invWhere().get(itemOf(id)))); return; }
    if (!el || !CONFIG.game.handHints || !id) return;
    const h = ItemHelp.of(id);
    el.textContent = (h.hint ? h.hint + '  ·  ' : '') + Keys.name('handHelp') + ': cómo se usa';
    el.classList.add('show');
    clearTimeout(this.hintTimer);
    this.hintTimer = setTimeout(() => el.classList.remove('show'), 3500);
  }

  // F6: la ayuda entera de lo que llevas en la mano (otra vez F6, o al salir del juego, se cierra).
  toggleHandHelp() {
    if (ItemHelp.pinned()) { ItemHelp.hide(); return; }
    const id = this.hotbar[this.slot];
    if (!id) { this.toast('No llevas nada en la mano'); return; }
    ItemHelp.showPinned(ItemHelp.of(id, this.invWhere().get(itemOf(id))));
  }

  showBlockName(text) {
    const el = $('blockName');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(this.nameTimer);
    this.nameTimer = setTimeout(() => el.classList.remove('show'), 1500);
  }

  toast(text) {
    const el = $('toast');
    el.textContent = Keys.text(text);
    el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  showMenu() { $('menu').classList.remove('hidden'); }
  hideMenu() { $('menu').classList.add('hidden'); }

  // ---------- Chat (multijugador) ----------
  // Tecla º: se suelta el ratón y sale una línea para escribir; Intro la manda, Esc la cierra. Los mensajes salen abajo a
  // la izquierda unos segundos (y los de los demás también con un aviso en el registro de la partida).
  chatEls() {
    if (this.chatBox) return this.chatBox;
    const log = document.createElement('div'); log.id = 'chatLog';
    const input = document.createElement('input'); input.id = 'chatInput'; input.className = 'mc-input hidden'; input.maxLength = CHAT_MAX;
    input.placeholder = 'Escribe y pulsa Intro (Esc para cerrar)';
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); this.net.say(input.value); this.closeChat(); }
      else if (e.key === 'Escape') { e.preventDefault(); this.closeChat(); }
    });
    // Los mensajes, con el resto de la interfaz (#hud); la línea para escribir, aparte (el #hud no recibe clics).
    (document.getElementById('hud') || document.body).appendChild(log); document.body.appendChild(input);
    this.chatBox = { log, input };
    return this.chatBox;
  }

  openChat() {
    const { input } = this.chatEls();
    this.chatOpen = true;
    input.value = '';
    input.classList.remove('hidden');
    document.exitPointerLock();
    setTimeout(() => input.focus(), 0);
  }

  closeChat() {
    const { input } = this.chatEls();
    input.blur();
    input.classList.add('hidden');
    this.chatOpen = false;
    this.lock();
  }

  // Muestra un mensaje del chat (mine: el propio). Se quedan los últimos 6, y cada uno se va a los 12 segundos.
  chatShow(name, text, mine) {
    const { log } = this.chatEls();
    const line = document.createElement('div');
    line.className = 'chatLine' + (mine ? ' mine' : '');
    const who = document.createElement('b'); who.textContent = name + ': ';
    line.appendChild(who); line.appendChild(document.createTextNode(text));
    log.appendChild(line);
    while (log.children.length > 6) log.firstChild.remove();
    setTimeout(() => { line.classList.add('old'); setTimeout(() => line.remove(), 1000); }, 12000);
    if (!mine) Sound.click();
  }

  lock() {
    Sound.init(); // el navegador solo deja empezar el sonido tras un clic
    const p = this.canvas.requestPointerLock();
    if (p && p.catch) p.catch(() => { this.showMenu(); });
  }

  openInventory() {
    if (this.survival.on) { this.bag.show('mano'); return; }
    this.inventoryOpen = true;
    $('inventory').classList.remove('hidden');
    $('invName').textContent = 'Seleccionar bloque';
    document.exitPointerLock();
    const search = $('invSearch');
    search.value = '';
    this.showInvTab(this.invTab); // siempre: así los recientes salen al día
    setTimeout(() => search.focus(), 0);
    this.warmInvIcons();
  }

  closeInventory() {
    this.inventoryOpen = false;
    ItemHelp.hide();
    $('inventory').classList.add('hidden');
    if (this.bag.open) this.bag.hide();
    this.lock();
  }

  applyRenderDistance() {
    const d = RENDER_DISTANCES[this.renderDist].d;
    // Con horizonte lejano la niebla se aleja: los bloques llegan hasta d y el terreno simplificado sigue hasta far.
    // (Total: todo el mundo de verdad, sin horizonte ni casi niebla: hasta el borde.)
    const total = RENDER_DISTANCES[this.renderDist].name === 'Total';
    const far = total ? Math.max(this.world ? Math.hypot(this.world.sx, this.world.sz) : 1100, 600) : CONFIG.graphics.farTerrain ? Math.min(1100, Math.max(320, d * 4)) : d;
    // (Con horizonte, la niebla empieza a casi la mitad de lo que se ve: lo lejano, con su color, no blanqueado.)
    this.fogNear = total ? far * 0.7 : far === d ? d * 0.45 : Math.max(d * 0.85, far * 0.45); this.fogFar = far;
    this.scene.fog.near = this.fogNear;
    this.scene.fog.far = this.fogFar;
    if (this.chunks) this.chunks.updateVisibility(this.player.pos, d);
    if (this.env) this.env.setHorizon(!!CONFIG.graphics.farTerrain && !total, d);
  }

  bindEvents() {
    window.addEventListener('resize', () => this.resize());
    this.snapPanels();

    $('btnPlay').addEventListener('click', () => this.lock());
    $('btnSave').addEventListener('click', () => this.openSaveDialog());
    $('btnLoad').addEventListener('click', () => this.openLoadDialog());
    $('btnNew').addEventListener('click', () => this.openNewWorldDialog());
    $('btnTime').addEventListener('click', () => this.cycleTimeMode());
    $('btnSeason').addEventListener('click', () => this.cycleSeason());
    $('btnMods').addEventListener('click', () => this.openModsDialog());
    $('btnLiquids').addEventListener('click', () => this.cycleLiquidMode());
    $('btnCollapse').addEventListener('click', () => this.cycleCollapse());
    $('btnSound').addEventListener('click', () => { Sound.init(); this.cycleSound(); });
    $('btnWeather').addEventListener('click', () => this.cycleWeather());
    $('btnOptions').addEventListener('click', () => this.openOptions());
    $('btnMap').addEventListener('click', () => this.openMap());
    $('btnProgress').addEventListener('click', () => this.prog.open());
    $('btnMuseum').addEventListener('click', () => this.museum.open());
    $('btnNet').addEventListener('click', () => this.openMultiplayer());
    $('btnElements').addEventListener('click', () => { this.hideMenu(); new ElementEditor(this); });
    $('btnBlocks').addEventListener('click', () => { this.hideMenu(); new BlockEditor(this); });
    $('btnCharacter').addEventListener('click', () => openCharacterDialog(this));
    $('btnEditors').addEventListener('click', () => this.openEditorsDialog());
    $('btnControls').addEventListener('click', () => this.openControlsDialog());
    $('dialog').addEventListener('keydown', (e) => { if (e.key === 'Escape') this.closeDialog(); });
    $('importBuild').addEventListener('change', (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (f) this.importBuild(f);
    });
    $('importFile').addEventListener('change', (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (f) this.importFile(f);
    });
    $('inventory').addEventListener('click', (e) => { if (e.target.id === 'inventory') this.closeInventory(); });

    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === this.canvas) {
        this.playing = true;
        this.hideMenu();
      } else {
        this.playing = false;
        ItemHelp.hide();
        this.keys = {};
        this.mouse = [false, false, false];
        if (!this.inventoryOpen && !this.signEditing && !this.mapOpen && !this.chatOpen) this.showMenu();
      }
    });
    document.addEventListener('pointerlockerror', () => { if (!this.inventoryOpen && !this.signEditing && !this.mapOpen) this.showMenu(); });

    document.addEventListener('mousemove', (e) => {
      if (!this.playing) return;
      const sens = 0.0022 * CONFIG.player.mouseSensitivity / (this.zooming ? CONFIG.view.zoomFactor : 1);
      this.player.yaw -= e.movementX * sens;
      this.player.pitch -= e.movementY * sens * (CONFIG.player.invertMouseY ? -1 : 1);
      const lim = Math.PI / 2 - 0.001;
      this.player.pitch = Math.max(-lim, Math.min(lim, this.player.pitch));
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.playing) return;
      e.preventDefault();
      this.mouse[e.button] = true;
      if (this.siege.on) {
        if (performance.now() - this.siege.on.since < 250) return;
        if (e.button === 0) this.siege.fire(); else if (e.button === 2) this.siege.leave();
        return;
      }
      if (this.sleigh.on) { if (e.button === 0) this.sleigh.throwGift(); return; }   // (en el trineo: regalos)
      if (e.button === 0 && this.carts.riding && this.carts.riding.rail) { this.carts.horn(this.carts.riding); return; }   // (tren: la bocina, trains.js)
      if (e.button === 0 && this.carts.riding && this.carts.riding.cannon) { this.carts.fire(); return; }   // (vagoneta cañón: carts.js)
      if (e.button === 0 && this.siege.heldWeapon()) { this.siege.useWeapon(this.siege.heldWeapon()); return; }
      // Bomba regulable en la mano: el clic derecho cambia la potencia (con Mayús, hacia atrás); el clic central (o Ctrl +
      // clic derecho), si estalla al tocar el suelo o en el aire.
      if (this.siege.heldWeapon() && this.siege.heldWeapon().radii) {
        if (e.button === 1 || (e.button === 2 && e.ctrlKey)) { this.siege.toggleAirBurst(); return; }
        if (e.button === 2) { this.siege.cycleBomb(this.siege.heldWeapon(), e.shiftKey ? -1 : 1); return; }
      }
      // Romper bloques va por tiempo (dureza) en updateBreaking; a los animales se les golpea por clic.
      if (e.button === 0 && !this.targetMob && !this.targetCart && !this.targetLift) { this.breaking = null; this.breakCooldown = 0; this.breakFirst = true; this.updateBreaking(0); return; }
      this.doMouseAction(e.button);
      this.mouseTimer = CONFIG.building.firstRepeatDelay;
    });
    document.addEventListener('mouseup', (e) => { this.mouse[e.button] = false; if (e.button === 2 && this.tools) this.tools.endStroke(); });
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('wheel', (e) => {
      if (!this.playing) return;
      if (this.siege.on) { this.siege.wheel(e.deltaY < 0); return; }
      // Alt + rueda en tercera persona: acercar o alejar la cámara.
      if (e.altKey && this.viewMode) {
        const d = SETTINGS_DEF.find((x) => x.key === 'thirdDistance');
        this.changeSetting(d, Math.min(d.max, Math.max(d.min, CONFIG.view.thirdDistance + (e.deltaY > 0 ? 0.5 : -0.5))));
        return;
      }
      if (e.deltaY && this.copy.wheel(e.deltaY < 0)) return;   // (copia fijada o ajustando la selección)
      this.selectSlot(this.slot + (e.deltaY > 0 ? 1 : -1));
    }, { passive: true });

    document.addEventListener('keydown', (e) => {
      if (this.editor) return;
      if (this.inventoryOpen) {
        if (document.activeElement === $('invSearch')) return;
        if (Keys.resolve(e.code).id === 'inventory' || e.code === 'Escape') { e.preventDefault(); this.closeInventory(); }
        return;
      }
      if (this.mapOpen) {
        if (document.activeElement === $('mapName')) { if (e.key === 'Enter' || e.key === 'Escape') $('mapName').blur(); return; }
        if (Keys.resolve(e.code).id === 'map' || e.code === 'Escape') { e.preventDefault(); this.closeMap(); }
        return;
      }
      if (this.chatOpen) return; // se está escribiendo en el chat (ver openChat)
      if (!this.playing) return;
      if (e.code === 'KeyZ' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (!e.repeat) { if (e.shiftKey) this.redo(); else this.undo(); } return; }
      if (e.code === 'KeyY' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (!e.repeat) this.redo(); return; }
      if (!e.ctrlKey && !e.metaKey && this.copy.key(e.code)) { e.preventDefault(); return; }   // (flechas: mantenidas, se repiten)
      // La tecla pulsada, traducida a la de siempre de su acción (keys.js): de aquí en adelante, code. Manejando una máquina de
      // asedio, la del zoom es el zoom aunque se esté en el modo construcción; girar la plantilla, también fuera de él.
      let K = Keys.resolve(e.code, this.buildMode && !this.sleigh.on);
      if (K.build && this.siege.on && Keys.resolve(e.code).id === 'zoom') K = Keys.resolve(e.code);
      if (!this.buildMode && (this.stamp || this.tools.mode === 'guide') && ['turn', 'flip'].includes(Keys.resolve(e.code, true).id)) K = Keys.resolve(e.code, true);
      const code = K.code;
      if (code !== e.code && !e.ctrlKey && !e.metaKey) e.preventDefault();
      // Chat (multijugador): la tecla de debajo de Esc (º en el teclado español).
      if (code === 'Backquote' && this.net.active) { e.preventDefault(); if (!e.repeat) this.openChat(); return; }
      if (code === 'F3') { e.preventDefault(); this.showDebug = !this.showDebug; $('debug').classList.toggle('hidden', !this.showDebug); return; }
      // Modo foto: sin interfaz ni mano. F2: captura de pantalla.
      if (code === 'F4' && !e.altKey) { // mostrar u ocultar el minimapa (se recuerda, como en Opciones)
        e.preventDefault();
        if (!e.repeat) { this.changeSetting(SETTINGS_DEF.find((d) => d.key === 'minimap'), !CONFIG.game.minimap); this.toast(CONFIG.game.minimap ? 'Minimapa visible' : 'Minimapa oculto'); }
        return;
      }
      if (code === 'F9') { // la mini brújula, igual
        e.preventDefault();
        if (!e.repeat) { this.changeSetting(SETTINGS_DEF.find((d) => d.key === 'compass'), !CONFIG.game.compass); this.toast(CONFIG.game.compass ? 'Brújula visible' : 'Brújula oculta'); }
        return;
      }
      if (code === 'F1') { e.preventDefault(); if (!e.repeat) this.togglePhotoMode(); return; }
      if (code === 'F7') { e.preventDefault(); if (!e.repeat) this.cycleQuality(); return; }
      if (code === 'F8') { e.preventDefault(); if (!e.repeat) this.cycleSeason(); return; }
      if (code === 'F10') { e.preventDefault(); if (!e.repeat) this.cycleDecor(); return; }
      if (code === 'F6') { e.preventDefault(); if (!e.repeat) this.toggleHandHelp(); return; }
      if (e.code === 'Escape' && ItemHelp.pinned()) { e.preventDefault(); ItemHelp.hide(); return; }
      if (code === 'F2') { e.preventDefault(); if (!e.repeat) this.takeScreenshot(); return; }
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'F5'].includes(e.code)) e.preventDefault();
      if (K.build) { if (!e.repeat) { if (K.id === 'tools') { document.exitPointerLock(); this.openToolsDialog(); } else this.buildKey(code); } return; }
      this.keys[code] = true;
      (this.held || (this.held = {}))[e.code] = code;   // (al soltarla, la misma: entre medias puede haber cambiado de modo)
      if (e.repeat) return;
      if (this.playing && this.tools.key(e.code)) return;   // (el pincel de terreno: 1-4 y [ ])
      if (e.code.startsWith('Digit')) {
        const n = parseInt(e.code.slice(5), 10);
        if (this.siege.on) this.siege.pickAmmo(n - 1);
        else if (this.carts.riding && this.carts.riding.cannon && n >= 1 && n <= 3) this.carts.pickAmmo(n - 1);
        else if (n >= 1 && n <= 9) this.selectSlot(n - 1);
      }
      switch (code) {
        case 'KeyB': case 'KeyE': this.openInventory(); break;
        case 'F5': this.cycleView(); break;
        case 'KeyF':
          this.renderDist = (this.renderDist + 1) % RENDER_DISTANCES.length;
          this.applyRenderDistance();
          CONFIG.game.renderDistance = RENDER_DISTANCES[this.renderDist].name;
          Settings.save();
          this.toast('Distancia de visión: ' + RENDER_DISTANCES[this.renderDist].name);
          break;
        case 'KeyR': if (this.survival.on) this.toast('En survival no se puede: solo se reaparece al morir'); else this.respawn(); break;
        case 'Enter': {
          if (this.survival.on) { this.toast('En survival se reaparece en la última cama en la que has dormido'); break; }
          const p = this.player.pos;
          this.world.spawn = { x: p.x, y: p.y, z: p.z };
          this.toast('Punto de aparición fijado');
          break;
        }
        case 'KeyH': this.horses.whistle(); break;
        case 'KeyP': this.prog.open(); break;
        case 'KeyL': this.lights.toggle(); break;
        case 'KeyO': this.museum.open(); break;
        case 'KeyV': if (!this.mounted) this.toggleFly(); break;
        case 'KeyX': this.sleigh.toggle(); break;   // (en el modo construcción, una esquina)
        case 'KeyN': this.cycleTimeMode(); break;
        case 'KeyJ': this.cycleLiquidMode(); break;
        case 'KeyM': this.cycleSound(); break;
        case 'KeyY': this.cycleWeather(); break;
        case 'KeyG': this.toggleBuildMode(); break;
        case 'KeyT': this.openMap(); break;
        case 'KeyC': this.cycleView(); break;       // (en el modo construcción, C y K son otra cosa: buildKey)
        case 'KeyK': this.cycleCollapse(); break;
        case 'Backspace': if (this.tools.exit()) break; if (this.stamp) { this.stamp = null; this.toast('Modo plantilla desactivado'); } else if (this.copy.hide()) this.toast(`Vista previa quitada (la copia sigue: ${Keys.name('paste')} la pega)`); break;
        case 'KeyW': case 'ArrowUp': {
          // Doble toque de W: correr.
          const now = performance.now();
          if (now - (this.lastW || 0) < 300) { this.sprintTap = true; this.lastW = 0; } else this.lastW = now;
          break;
        }
        case 'ShiftLeft': case 'ShiftRight': this.useElevator(-1); break;
        case 'Space': {
          if (this.useElevator(1)) { this.keys.Space = false; break; }
          const now = performance.now();
          if (now - this.lastSpace < 280) { this.toggleFly(); this.lastSpace = 0; } else this.lastSpace = now;
          break;
        }
      }
    });
    document.addEventListener('keyup', (e) => { const h = this.held && this.held[e.code]; this.keys[h === undefined ? e.code : h] = false; });
  }

  mayFly() { return !!CONFIG.player.allowFlying && !this.survival.on; }

  toggleFly() {
    if (this.sleigh.on) return;
    if (this.survival.on) { this.player.flying = false; return; }
    if (!CONFIG.player.allowFlying) { this.player.flying = false; return; }
    this.player.flying = !this.player.flying;
    this.player.vel.y = 0;
    this.toast(this.player.flying ? 'Modo vuelo activado' : 'Modo vuelo desactivado');
  }

  pixelRatio() { return Math.min(window.devicePixelRatio, 2) * CONFIG.graphics.resolution * (this.autoRes ? this.autoRes.scale : 1); }
  // Resolución automática (autores.js): mira cómo va cada fotograma y, si toca, la cambia al empezar el siguiente (cambiarla
  // borra la imagen: justo después de dibujar, parpadearía).
  watchResolution(parts) {
    if (document.hidden || !this.playing || this.photoMode || performance.now() < (this.stutterSkipUntil || 0)) { this.autoRes.clear(); return; }
    if (this.autoRes.frame(CONFIG.graphics.autoResolution, parts.total, parts.total - parts.espera)) this.autoResChanged = true;
  }
  applyPixelRatio() {
    this.autoResChanged = false;
    this.renderer.setPixelRatio(this.pixelRatio());
    if (this.particles) this.particles.setScale(window.innerHeight * this.renderer.getPixelRatio(), this.camera.fov);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = this.handCam.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.handCam.updateProjectionMatrix();
    if (this.particles) this.particles.setScale(h * this.renderer.getPixelRatio(), this.camera.fov);
  }

  setLoading(text, p) {
    $('loading').classList.remove('hidden');
    $('loadText').textContent = text;
    $('loadBar').style.width = Math.round(p * 100) + '%';
  }

  // ---------- Mundo ----------
  async startWorld(world, playerState) {
    this.stutterSkipUntil = performance.now() + 6000;   // (registro de tirones: lo de cargar el mundo no cuenta)
    if (this.net.active && !this.netLoading) {
      const wasHost = this.net.isHost;
      this.net.stop();
      this.toast(wasHost ? 'Partida en red cerrada: has cambiado de mundo' : 'Has salido de la partida en red');
    }
    if (this.chunks) this.chunks.dispose();
    if (this.env) { this.scene.remove(this.env.group); this.env.dispose(); }
    this.world = world;
    this.ticker = new Ticker();
    this.chunks = new ChunkManager(this.scene, world, this.materials);
    this.particles.clear();
    this.emitters = [];
    this.siege.reset();
    this.ambient.reset();
    this.movers.reset();
    this.boats.reset(); this.horses.reset(); this.zips.reset(); this.glider.reset(); this.balloons.reset(); if (this.museum.tour) this.museum.leave(); this.games.reset();
    this.carts.reset();
    this.catenary.reset();
    this.sleigh.reset(); this.decor.reset(); this.updateDecorButton();
    this.lifts.reset();
    this.debris.reset();
    this.winter.reset();
    this.treeFall.reset();
    this.blastFx.reset();
    this.tools.setMode(null);   // (sin pincel, guía ni regla en el mundo nuevo)
    this.nature.reset();
    this.collapse.reset();
    this.steamField = null; this.smokeField = null; this.steamNear = 0;
    this.env = createEnvironment(world);
    this.scene.add(this.env.group);
    this.horizonDirty = false; this.horizonT = 0;
    this.applyRenderDistance();
    if (playerState) {
      this.player.pos.set(playerState.x, playerState.y, playerState.z);
      this.player.yaw = playerState.yaw; this.player.pitch = playerState.pitch;
      this.player.flying = !!playerState.flying && this.mayFly();
      this.player.vel.set(0, 0, 0);
    } else {
      this.respawn();
    }
    this.scanSensors();
    this.platesOn = new Map();
    // Antes de empezar solo se construye lo que se ve; el resto, mientras se juega.
    const radius = Math.min(RENDER_DISTANCES[this.renderDist].d, 128);
    await this.chunks.buildAll((p) => this.setLoading('Construyendo el mundo…', p), this.player.pos, radius);
    this.rebuildSigns();
    this.applyRenderDistance();
    $('loading').classList.add('hidden');
  }

  // opts.biome: -1 = variado; 0..10 = todo el mundo de ese bioma.
  async newWorld(seed, id, name, opts = {}) {
    if (seed === undefined) seed = (Math.random() * 2147483647) | 0;
    this.setLoading('Generando terreno…', 0);
    await nextFrame();
    const W = opts.size || CONFIG.world;
    const w = new World(W.width, W.height, W.depth, seed, W.waterLevel);
    w.forcedBiome = opts.biome !== undefined && opts.biome >= 0 ? opts.biome : -1;
    // Opciones de terreno elegidas en la ventana: se aplican solo a este mundo.
    const TC = CONFIG.terrain, saved = Object.assign({}, TC), t = opts.terrain;
    if (t) {
      if (t.type === 'flat') Object.assign(TC, { hills: 0, detail: 1, mountains: 0, baseOffset: TC.baseOffset + 3 });
      else if (t.type === 'mountains') Object.assign(TC, { hills: TC.hills * 1.4, mountains: TC.mountains * 2 });
      else if (t.type === 'islands') Object.assign(TC, { hills: TC.hills * 1.6, mountains: TC.mountains * 0.6, baseOffset: TC.baseOffset - 13 });
      Object.assign(TC, { trees: t.trees, caves: t.caves, villages: t.villages, sites: t.sites !== false });
    }
    try { w.generate(); } finally { Object.assign(TC, saved); }
    w.inferWet(); // escaleras, losas... que el generador haya puesto junto al agua
    this.time = { mode: CONFIG.time.mode, t: 0.02 };
    this.liquidMode = CONFIG.physics.liquidMode;
    this.updateLiquidButton();
    this.weather.mode = CONFIG.weather.mode;
    this.weather.reset();
    this.updateWeatherButton();
    this.resetBuildTools();
    this.hotbar = DEFAULT_HOTBAR.slice();
    this.updateHotbar();
    this.survival.start(opts.mode === 'survival');
    await this.startWorld(w, null);
    this.mobs.spawnInitial(w, seed);
    this.mobs.spawnExtras(w, seed); this.horses.spawn(w, seed);
    this.autosaveTimer = 0;
    try {
      await this.saveAs(id, name, true);
      this.toast(`Mundo "${name}" creado (semilla ${seed})`);
    } catch (err) {
      console.error(err);
      this.saveId = id; this.saveName = name; this.updateWorldInfo();
      this.toast('Mundo creado, pero no se pudo guardar: ' + err.message);
    }
  }

  // ---------- Partidas guardadas ----------
  worldMeta(name) {
    const w = this.world, p = this.player, away = this.museum.tour && this.museum.tour.home;
    return {
      prog: this.survival.on ? undefined : this.prog.save(), helmet: this.survival.on ? undefined : this.lights.save(), race: w.race && w.race.length ? w.race : undefined, records: w.records && w.records.length ? w.records : undefined, museum: w.museum && w.museum.length ? w.museum : undefined,
      mode: this.survival.on ? 'survival' : 'creativo', survival: this.survival.on ? this.survival.save() : undefined,
      version: 2, name, seed: w.seed, sx: w.sx, sy: w.sy, sz: w.sz, waterLevel: w.waterLevel, spawn: w.spawn,
      player: away ? { x: away.x, y: away.y, z: away.z, yaw: away.yaw, pitch: away.pitch, flying: away.fly } : { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, pitch: p.pitch, flying: p.flying || !!this.sleigh.on },
      hotbar: this.hotbar.slice(), savedAt: Date.now(), time: { mode: this.time.mode, t: this.time.t, day: this.time.day || 0, season: this.time.season || 'auto', decor: this.time.decor || 'ninguna' }, liquids: this.liquidMode, signs: Array.from(w.signs), wet: Array.from(w.wet).flat(), paint: Array.from(w.paint).flat(), shape: Array.from(w.shape).flat(), villages: w.villages || [], jobs: w.jobs || [], chests: Bag.packChests(w.chests), guests: w.guests, market: w.market || undefined, sites: w.sites && w.sites.length ? w.sites : undefined, markers: w.markers || [], boat: this.boats && this.boats.busy ? this.boats.cell() : null, balloon: this.balloons && this.balloons.on ? this.balloons.cell() : undefined, zips: w.zips && w.zips.length ? w.zips : undefined, carts: this.carts.serialize(), lifts: this.lifts.serialize(), mobs: this.mobs.serialize(), mobsV8: true, horses: 1, stable: w.stable && w.stable.length ? w.stable : undefined, genVersion: w.genVersion || 1, ores: w.ores || 0, forcedBiome: w.forcedBiome >= 0 ? w.forcedBiome : -1, weather: this.weather.mode,
    };
  }

  encodeWorld() { return encodeSave(this.worldMeta(this.saveName || this.saveId || 'Mundo'), this.world.data); }

  async saveAs(id, name, silent) {
    const bytes = await encodeSave(this.worldMeta(name), this.world.data);
    await this.saveStore.write(id, bytes);
    if (this.net.isHost) fetch('api/mp/world', { method: 'PUT', body: bytes }).catch(() => {});
    this.saveId = id;
    this.saveName = name;
    this.updateWorldInfo();
    if (!silent) this.toast(`Partida "${name}" guardada`);
  }

  async autosave() {
    if (!this.world || !this.saveId) return;
    try {
      await this.saveAs(this.saveId, this.saveName, true);
      this.toast('Autoguardado');
    } catch (err) {
      console.error(err);
      this.toast('Error en el autoguardado: ' + err.message);
    }
  }

  async loadSave(id, bytes) {
    this.setLoading('Cargando partida…', 0);
    await nextFrame();
    let save;
    try {
      save = await decodeSave(bytes || await this.saveStore.read(id));
    } catch (err) {
      $('loading').classList.toggle('hidden', !!this.world);
      throw err;
    }
    const { meta, data } = save;
    const w = new World(meta.sx, meta.sy, meta.sz, meta.seed, meta.waterLevel !== undefined ? meta.waterLevel : 32);
    w.data.set(data);
    // Antorchas de poste puestas en una pared antes de que existiera su versión de pared: flotaban junto al muro
    // sin nada debajo. Se cambian por la de pared, pegada a ese muro (las que están en el suelo no se tocan).
    let fixedTorches = 0;
    for (let i = 0; i < w.data.length; i++) {
      if (w.data[i] !== MED7.poleTorch) continue;
      const x = i % w.sx, z = Math.floor(i / w.sx) % w.sz, y = Math.floor(i / (w.sx * w.sz));
      if (BLOCKS[w.get(x, y - 1, z)].solid) continue;
      const d = DIR_XZ.findIndex(([dx, dz]) => opaqueAt(w.getFn, x + dx, y, z + dz));
      if (d >= 0) { w.data[i] = MED7.wallPoleTorch + d; fixedTorches++; }
    }
    w.spawn = meta.spawn;
    w.villages = meta.villages || [];
    w.jobs = Array.isArray(meta.jobs) ? meta.jobs.filter((p) => JOBS[p.job]) : [];
    w.markers = meta.markers || [];
    w.sites = Places.clean(meta.sites); w.market = Trade.clean(meta.market); w.chests = Bag.loadChests(meta.chests); w.guests = meta.guests && typeof meta.guests === 'object' ? meta.guests : {};
    w.signs = new Map(meta.signs || []);
    // Pintura de las caras: [cara (índice de la celda * 6 + cara), bloque de la pintura, ...] (desde la versión 11).
    w.paint = new Map();
    if (Array.isArray(meta.paint)) for (let i = 0; i + 1 < meta.paint.length; i += 2) {
      const k = meta.paint[i], p = meta.paint[i + 1];
      if (canPaint(w.data[Math.floor(k / 6)]) && PV.ok(p)) w.paint.set(k, p);
    }
    // Barca en la que se iba navegando al guardar (versión 12): vuelve a ser un bloque donde estaba.
    w.zips = Zips.clean(meta.zips); w.race = Minigames.cleanRace(meta.race); w.records = Minigames.cleanRecords(meta.records); w.museum = Museum.clean(meta.museum);
    if (Array.isArray(meta.balloon) && meta.balloon.length === 4 && w.inBounds(...meta.balloon.slice(0, 3)) && SURV12.balloons.includes(meta.balloon[3])) w.data[(meta.balloon[1] * w.sz + meta.balloon[2]) * w.sx + meta.balloon[0]] = meta.balloon[3];   // (se guardó volando)
    if (Array.isArray(meta.boat) && meta.boat.length === 4) {
      const [bx, by, bz, bid] = meta.boat;
      if (w.inBounds(bx, by, bz) && BLOCKS[bid] && BLOCKS[bid].boat) w.data[(by * w.sz + bz) * w.sx + bx] = bid;
    }
    // Forma de las piezas de cúpula y bóveda: [índice de la celda, forma, ...] (desde la versión 11).
    if (Array.isArray(meta.shape)) for (let i = 0; i + 1 < meta.shape.length; i += 2) {
      const k = meta.shape[i], c = meta.shape[i + 1];
      if (shapeCellOk(w.data[k], c)) w.shape.set(k, c);
    }
    // Agua dentro de las piezas: [índice, nivel, índice, nivel...]. Las partidas anteriores la deducen.
    if (Array.isArray(meta.wet)) for (let i = 0; i + 1 < meta.wet.length; i += 2) { if (WETTABLE[w.data[meta.wet[i]]]) w.wet.set(meta.wet[i], meta.wet[i + 1]); }
    else w.inferWet();
    w.genVersion = meta.genVersion || 1;
    // Los mundos en survival de antes del cobre y el diamante los reciben una vez, enterrados donde no se ve nada.
    w.ores = meta.ores || 0;
    const newOres = meta.mode === 'survival' && !w.ores && !this.net.isClient;
    if (newOres) w.addOres(true);
    w.forcedBiome = meta.forcedBiome >= 0 ? meta.forcedBiome : -1;
    w.computeHeightMap();
    w.computeBlockLight();
    w.computeBiomes();
    this.time = meta.time ? { mode: meta.time.mode in TIME_MODES ? meta.time.mode : 'ciclo', t: meta.time.t || 0 } : { mode: CONFIG.time.mode, t: 0.02 };
    // (Las estaciones: el día en que va el mundo y la estación elegida; los mundos de antes, automática desde el día 0.)
    this.time.day = meta.time && Number.isFinite(meta.time.day) ? meta.time.day : 0;
    this.time.season = meta.time && meta.time.season in SEASON_NAMES ? meta.time.season : 'auto';
    this.time.decor = Decor.mode(meta.time) ? meta.time.decor : 'ninguna';
    this.updateSeasonButton();
    this.liquidMode = meta.liquids in LIQUID_MODES ? meta.liquids : CONFIG.physics.liquidMode;
    this.updateLiquidButton();
    this.weather.mode = meta.weather in WEATHER_MODES ? meta.weather : CONFIG.weather.mode;
    this.weather.reset();
    this.updateWeatherButton();
    this.resetBuildTools();
    this.hotbar = (meta.hotbar || DEFAULT_HOTBAR).slice();
    this.updateHotbar();
    this.survival.start(meta.mode === 'survival', this.net.isClient ? null : meta.survival); if (!this.survival.on && !this.net.isClient) { this.prog.load(meta.prog); this.lights.load(meta.helmet); }   // (de invitado, la vida es la tuya)
    await this.startWorld(w, meta.player);
    if (fixedTorches) this.toast(`${fixedTorches} antorchas de poste pegadas a su pared`);
    // Animales guardados; las partidas de antes de que existieran reciben los suyos al cargarse.
    if (meta.mobs) this.mobs.load(meta.mobs); else this.mobs.spawnInitial(w, w.seed);
    w.stable = Horses.cleanStable(meta.stable); if (!meta.horses && !this.net.isClient) this.horses.spawn(w, w.seed);   // (los mundos de antes no tenían caballos)
    this.carts.load(meta.carts);   // vagonetas (versión 12)
    this.lifts.load(meta.lifts);   // ascensores (versión 12)
    // Partidas de antes de los peces y aldeanos: se añaden una vez.
    if (!meta.mobsV8 && !this.mobs.has(['fish', 'tropicalFish', 'villager'])) this.mobs.spawnExtras(w, w.seed);
    // La copia en survival de un mundo ya hecho (o uno de antes del inventario) empieza con un cofre de materiales.
    if (this.survival.on && !this.net.isClient && !(meta.survival && meta.survival.bag)) this.bag.starter();
    if (newOres) setTimeout(() => this.toast('Ahora hay cobre y diamante bajo tierra'), 3500);
    // Una partida de la versión anterior no tiene nombre: se pedirá al guardar.
    this.saveId = id === '__legacy' ? null : id;
    this.saveName = id === '__legacy' ? 'Mundo recuperado' : meta.name;
    this.autosaveTimer = 0;
    this.updateWorldInfo();
    this.toast(`Partida "${meta.name}" cargada`);
  }

  storageNote() {
    return this.saveStore.kind === 'server'
      ? `Carpeta de partidas: ${this.saveStore.location}`
      : 'Las partidas se guardan dentro del navegador. Para guardarlas como archivos en la carpeta saves/, abre el juego con jugar.bat.';
  }

  updateWorldInfo() {
    $('worldInfo').textContent = this.saveId
      ? `Partida actual: ${this.saveName}${this.survival.on ? ' · Survival' : ''}`
      : `Partida actual: ${this.saveName || 'sin guardar'} (sin guardar)`;
  }

  // Centra las ventanas (pausa, bloques, diálogos) en un píxel entero. Centradas con CSS caen a medio píxel cuando
  // el hueco que sobra es impar, y entonces los paneles con barra de desplazamiento dan saltitos de 1 px al pasar el
  // ratón por encima (Chrome redondea distinto cada vez que redibuja).
  snapPanels() {
    const overlays = ['menu', 'inventory', 'dialog'].map((id) => $(id)).filter(Boolean);
    const snap = (ov) => {
      const p = ov.firstElementChild;
      if (!p || ov.classList.contains('hidden')) return;
      const cs = getComputedStyle(ov);
      const freeY = ov.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - p.getBoundingClientRect().height;
      const freeX = ov.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - p.getBoundingClientRect().width;
      p.style.margin = Math.max(0, Math.floor(freeY / 2)) + 'px 0 0 ' + Math.max(0, Math.floor(freeX / 2)) + 'px';
    };
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => overlays.forEach(snap));
    for (const ov of overlays) { ro.observe(ov); if (ov.firstElementChild) ro.observe(ov.firstElementChild); }
    window.addEventListener('resize', () => requestAnimationFrame(() => overlays.forEach(snap)));
  }

  // ---------- Diálogos ----------
  openDialog(title) {
    $('dlgTitle').textContent = title;
    const body = $('dlgBody');
    body.innerHTML = '';
    $('dialog').firstElementChild.classList.remove('wide', 'toolsDlg');
    $('dialog').classList.remove('hidden');
    return body;
  }

  closeDialog() { $('dialog').classList.add('hidden'); }

  // Ventana Mods: una tarjeta por modo de decoración (DECOR_MODES, en decor.js). Solo uno a la vez.
  openModsDialog() {
    const body = this.openDialog('Mods'), guest = this.net.isClient, now = this.time.decor || 'ninguna';
    body.appendChild(el('p', 'dlgNote edNote', guest ? 'Estás de invitado: los elige el anfitrión.' : 'Visten el mundo sin cambiar ningún bloque: al quitarlos, todo queda como estaba. Uno a la vez; se guarda con el mundo.'));
    for (const [k, M] of Object.entries(DECOR_MODES)) {
      if (k === 'ninguna') continue;
      const on = k === now, card = body.appendChild(el('div', 'modCard' + (on ? ' on' : '')));
      card.appendChild(el('div', 'modIcon', M.icon));
      const t = card.appendChild(el('div', 'modText'));
      t.appendChild(el('b', '', M.name + (on ? ' · activado' : ''))); t.appendChild(el('p', '', M.about));
      const btns = card.appendChild(el('div', 'modBtns'));
      if (on && M.ride) {   // (también los invitados)
        const r = btns.appendChild(el('button', 'mc-btn', M.ride + ' (' + Keys.name('sleigh') + ')'));
        r.dataset.ride = k; r.title = 'Subirte (o bajarte) y seguir jugando';
        r.onclick = () => { this.closeDialog(); this.sleigh.toggle(); this.lock(); };
      }
      const b = btns.appendChild(el('button', 'mc-btn', on ? 'Quitar' : 'Activar'));
      b.dataset.mod = k; b.disabled = guest;
      b.onclick = () => { this.setDecor(on ? 'ninguna' : k); this.openModsDialog(); };
    }
    body.appendChild(el('button', 'mc-btn', 'Volver')).onclick = () => this.closeDialog();
  }

  openEditorsDialog() {
    const body = this.openDialog('Editores');
    const item = (label, note, btn) => {
      const b = body.appendChild(el('button', 'mc-btn', label));
      b.onclick = () => { this.closeDialog(); $(btn).click(); };
      body.appendChild(el('p', 'dlgNote edNote', note));
    };
    item('Editor de elementos', 'Diseña muebles y adornos con piezas de varios bloques, y úsalos como uno más.', 'btnElements');
    item('Editor de bloques', 'Pinta la textura de un bloque nuevo píxel a píxel y elige cómo se comporta.', 'btnBlocks');
    body.appendChild(el('button', 'mc-btn', 'Volver')).onclick = () => this.closeDialog();
  }

  openControlsDialog() {
    const body = this.openDialog('Controles');
    $('dialog').firstElementChild.classList.add('wide');
    body.appendChild(el('p', 'dlgNote keysNote', 'Pulsa en una tecla para cambiarla. Las amarillas son las que has cambiado.'));
    const msg = body.appendChild(el('p', 'dlgNote keysMsg', '')), list = body.appendChild(el('div', 'keysList'));
    let box = null, waiting = null;
    const stop = () => { if (waiting) { window.removeEventListener('keydown', waiting.on, true); window.removeEventListener('mousedown', waiting.off, true); waiting = null; } draw(); };
    const ask = (a, b) => {
      if (waiting) stop();
      b = list.querySelector('[data-action="' + a.id + '"]');
      b.textContent = 'Pulsa una tecla…'; b.classList.add('asking');
      msg.textContent = '«' + a.label + '»: pulsa la tecla nueva (Esc, dejarla como está).';
      const on = (e) => {
        e.preventDefault(); e.stopImmediatePropagation();
        if (e.repeat) return;
        const r = e.code === 'Escape' ? { text: '' } : Keys.set(a.id, e.code);
        stop(); msg.textContent = r.text;
      };
      const off = (e) => { if (!(e.target instanceof Element) || e.target !== b) { stop(); msg.textContent = ''; } };
      waiting = { on, off };
      window.addEventListener('keydown', on, true); window.addEventListener('mousedown', off, true);
    };
    const draw = () => {
      list.textContent = '';
      for (const a of KEY_ACTIONS) {
        if (a.group) { box = list.appendChild(el('div', 'keysGroup')); box.appendChild(el('h3', '', a.group + (a.group === 'Modo construcción' ? ' (' + Keys.name('build') + ')' : ''))); continue; }
        const row = box.appendChild(el('div', 'keyRow')), b = row.appendChild(el('button', 'mc-btn keyBtn', Keys.names(a.id)));
        row.insertBefore(el('span', '', a.label), b);
        b.dataset.action = a.id;
        b.classList.toggle('mine', Keys.bound.get(a.id) !== a.code);
        b.onclick = () => ask(a, b);
      }
      box = list.appendChild(el('div', 'keysGroup')); box.appendChild(el('h3', '', 'Ratón y otras (fijas)'));
      for (const [k, t] of FIXED_CONTROLS) { const row = box.appendChild(el('div', 'keyRow')); row.appendChild(el('b', '', k)); row.appendChild(el('span', '', t)); }
    };
    draw();
    const row = body.appendChild(el('div', 'row'));
    row.appendChild(el('button', 'mc-btn', 'Volver')).onclick = () => { if (waiting) stop(); this.closeDialog(); };
    row.appendChild(el('button', 'mc-btn', 'Teclas de siempre')).onclick = () => { if (waiting) stop(); Keys.resetAll(); draw(); msg.textContent = 'Todas las teclas, como al principio.'; };
  }

  confirmDialog(text, okLabel) {
    return new Promise((resolve) => {
      const body = this.openDialog('Confirmar');
      body.appendChild(el('p', 'dlgText', text));
      const row = body.appendChild(el('div', 'row'));
      const ok = row.appendChild(el('button', 'mc-btn', okLabel || 'Aceptar'));
      const cancel = row.appendChild(el('button', 'mc-btn', 'Cancelar'));
      ok.onclick = () => resolve(true);
      cancel.onclick = () => resolve(false);
      cancel.focus(); // Por seguridad, Intro cancela.
    });
  }

  async fetchSaves(listEl) {
    try {
      return await this.saveStore.list();
    } catch (err) {
      console.error(err);
      listEl.appendChild(el('div', 'saveEmpty', 'No se pudieron leer las partidas: ' + err.message));
      return null;
    }
  }

  async openSaveDialog() {
    const body = this.openDialog('Guardar partida');
    body.appendChild(el('label', 'dlgLabel', 'Nombre de la partida'));
    const input = body.appendChild(el('input', 'mc-input'));
    input.maxLength = 60;
    input.value = this.saveName || 'Mi mundo';
    body.appendChild(el('label', 'dlgLabel', 'Partidas existentes (clic para sobrescribir una)'));
    const list = body.appendChild(el('div', 'saveList'));
    const row = body.appendChild(el('div', 'row'));
    const ok = row.appendChild(el('button', 'mc-btn', 'Guardar'));
    const cancel = row.appendChild(el('button', 'mc-btn', 'Cancelar'));
    body.appendChild(el('p', 'dlgNote', this.storageNote()));
    cancel.onclick = () => this.closeDialog();
    input.focus();
    input.select();

    const saves = (await this.fetchSaves(list)) || [];
    if (saves.length === 0) list.appendChild(el('div', 'saveEmpty', 'Todavía no hay partidas guardadas.'));
    for (const s of saves) {
      const item = list.appendChild(saveRow(s, s.id === this.saveId));
      item.classList.add('clickable');
      item.onclick = () => { input.value = s.name; input.focus(); };
    }

    const submit = async () => {
      const name = input.value.trim();
      if (!name) { input.focus(); return; }
      const id = slugify(name);
      const existing = saves.find((s) => s.id === id);
      if (existing && id !== this.saveId) {
        const yes = await this.confirmDialog(`Ya existe la partida "${existing.name}". ¿Quieres sobrescribirla?`, 'Sobrescribir');
        if (!yes) { this.openSaveDialog(); return; }
      }
      this.closeDialog();
      try { await this.saveAs(id, name); } catch (err) { console.error(err); this.toast('Error al guardar: ' + err.message); }
    };
    ok.onclick = submit;
    input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } };
  }

  async openLoadDialog() {
    const body = this.openDialog('Cargar partida');
    $('dialog').firstElementChild.classList.add('wide');
    const list = body.appendChild(el('div', 'saveList'));
    const row = body.appendChild(el('div', 'row'));
    const imp = row.appendChild(el('button', 'mc-btn', 'Importar archivo…'));
    const cancel = row.appendChild(el('button', 'mc-btn', 'Cancelar'));
    body.appendChild(el('p', 'dlgNote', this.storageNote()));
    cancel.onclick = () => this.closeDialog();
    imp.onclick = () => $('importFile').click();
    cancel.focus();

    const saves = await this.fetchSaves(list);
    if (!saves) return;
    if (saves.length === 0) list.appendChild(el('div', 'saveEmpty', 'Todavía no hay partidas guardadas.'));
    for (const s of saves) {
      const item = list.appendChild(saveRow(s, s.id === this.saveId));
      const actions = item.appendChild(el('div', 'saveActions'));
      const bLoad = actions.appendChild(el('button', 'mc-btn small', 'Cargar'));
      const bExport = actions.appendChild(el('button', 'mc-btn small', 'Exportar'));
      if (s.mode !== 'survival') {
        const b = actions.appendChild(el('button', 'mc-btn small', 'Copia en survival'));
        b.title = 'Crea otra partida igual, en modo survival. Esta no se toca.'; b.dataset.survival = s.id;
        b.onclick = async () => {
          b.disabled = true;
          try { const nm = await this.survivalCopy(s, saves); this.toast(`Creada "${nm}". "${s.name}" sigue igual, en creativo`); } catch (err) { console.error(err); this.toast('Error al copiar: ' + err.message); }
          this.openLoadDialog();
        };
      }
      const bDelete = actions.appendChild(el('button', 'mc-btn small danger', 'Borrar'));
      bLoad.onclick = async () => {
        this.closeDialog();
        try { await this.loadSave(s.id); } catch (err) { console.error(err); this.toast('Error al cargar: ' + err.message); }
      };
      bExport.onclick = async () => {
        try { downloadBytes(await this.saveStore.read(s.id), slugify(s.name) + '.mcrf'); }
        catch (err) { this.toast('Error al exportar: ' + err.message); }
      };
      bDelete.onclick = async () => {
        const where = this.saveStore.kind === 'server' ? ' (se moverá a saves/papelera)' : '';
        const yes = await this.confirmDialog(`¿Borrar la partida "${s.name}"?${where}`, 'Borrar');
        if (yes) {
          try {
            await this.saveStore.remove(s.id);
            if (s.id === this.saveId) { this.saveId = null; this.updateWorldInfo(); }
            this.toast(`Partida "${s.name}" borrada`);
          } catch (err) { this.toast('Error al borrar: ' + err.message); }
        }
        this.openLoadDialog();
      };
    }
  }

  // Una copia de la partida s, en survival y con un nombre libre. Devuelve el nombre.
  async survivalCopy(s, saves) {
    const { meta, data } = await decodeSave(await this.saveStore.read(s.id)), base = (meta.name || s.name).slice(0, 44) + ' (survival';
    let n = 1, name;
    do { name = base + (n > 1 ? ' ' + n : '') + ')'; n++; } while (saves.some((q) => q.id === slugify(name)));
    delete meta.survival;
    await this.saveStore.write(slugify(name), await encodeSave(Object.assign(meta, { name, mode: 'survival', savedAt: Date.now() }), data));
    return name;
  }

  // ---------- Construcciones guardadas (lo copiado con C) ----------
  async openBuildsDialog() {
    const body = this.openDialog('Construcciones');
    const cb = this.clipboard;
    body.appendChild(el('label', 'dlgLabel', cb ? `Guardar la copia actual (${cb.sx} x ${cb.sy} x ${cb.sz}) con el nombre:` : 'No hay nada copiado: marca una zona con Z y X y cópiala con C.'));
    const top = body.appendChild(el('div', 'row'));
    const name = top.appendChild(el('input', 'mc-input'));
    name.maxLength = 60;
    name.placeholder = 'Mi casa';
    const bSave = top.appendChild(el('button', 'mc-btn', 'Guardar'));
    name.disabled = bSave.disabled = !cb;
    const list = body.appendChild(el('div', 'saveList'));
    const row = body.appendChild(el('div', 'row'));
    const imp = row.appendChild(el('button', 'mc-btn', 'Importar archivo…'));
    const close = row.appendChild(el('button', 'mc-btn', 'Cerrar'));
    const where = this.buildStore.kind === 'server' ? `Se guardan en ${this.buildStore.location} como archivos .mcrb.` : 'Se guardan en el navegador.';
    body.appendChild(el('p', 'dlgNote', where + ' "Cargar" la deja lista para pegar con P (gira con O). "Exportar" crea un archivo para llevarla a otro ordenador.'));
    close.onclick = () => this.closeDialog();
    imp.onclick = () => $('importBuild').click();
    const submit = async () => {
      const nm = name.value.trim();
      if (!nm) { name.focus(); return; }
      try {
        const builds = await this.buildStore.list();
        if (builds.some((b) => b.id === slugify(nm)) && !(await this.confirmDialog(`Ya existe "${nm}". ¿Sustituirla?`, 'Sustituir'))) { this.openBuildsDialog(); return; }
        await this.buildStore.write(slugify(nm), await encodeSave({ name: nm, sx: cb.sx, sy: cb.sy, sz: cb.sz, savedAt: Date.now(), build: true, signs: cb.signs || [], wet: cb.wet || [], paint: cb.paint || [], shape: cb.shape || [] }, cb.data));
        this.toast(`Construcción "${nm}" guardada`);
      } catch (err) { this.toast('Error al guardar: ' + err.message); }
      this.openBuildsDialog();
    };
    bSave.onclick = submit;
    name.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } };
    if (cb) name.focus(); else close.focus();

    let builds;
    try { builds = await this.buildStore.list(); } catch (err) { list.appendChild(el('div', 'saveEmpty', 'No se pudo leer la lista: ' + err.message)); return; }
    if (!builds.length) list.appendChild(el('div', 'saveEmpty', 'Todavía no hay construcciones guardadas.'));
    for (const b of builds) {
      const item = list.appendChild(el('div', 'saveRow'));
      if (b.thumb) { const th = item.appendChild(el('img', 'saveThumb')); th.src = b.thumb; }
      const info = item.appendChild(el('div', 'saveInfo'));
      info.appendChild(el('div', 'saveName', b.name));
      info.appendChild(el('div', 'saveMeta', `${b.category ? b.category + ' · ' : ''}${b.sx} x ${b.sy} x ${b.sz} · ${new Date(b.savedAt).toLocaleString('es-ES')} · ${Math.max(1, Math.round(b.size / 1024))} KB`));
      const actions = item.appendChild(el('div', 'saveActions'));
      const bLoad = actions.appendChild(el('button', 'mc-btn small', 'Cargar'));
      const bStamp = actions.appendChild(el('button', 'mc-btn small', 'Plantilla'));
      bStamp.title = 'Colocarla con clic derecho, centrada donde apuntes, tantas veces como quieras';
      bStamp.onclick = async () => {
        try {
          const { meta, data } = await decodeSave(await this.buildStore.read(b.id));
          this.clipboard = { sx: meta.sx, sy: meta.sy, sz: meta.sz, data: data.map((id) => (BLOCKS[id] ? id : B.AIR)), signs: meta.signs || [], wet: meta.wet || [], paint: meta.paint || [], shape: meta.shape || [] };
          this.stamp = { name: b.name };
          this.closeDialog(); this.lock();
          this.toast(`Plantilla "${b.name}": clic derecho para colocarla · O girar · Retroceso salir`);
        } catch (err) { this.toast('Error al cargar: ' + err.message); }
      };
      const bGuide = actions.appendChild(el('button', 'mc-btn small', 'Guía'));
      bGuide.title = 'Verla en transparente donde la pongas, para levantarla a mano bloque a bloque';
      bGuide.onclick = async () => {
        try {
          const { meta, data } = await decodeSave(await this.buildStore.read(b.id));
          this.clipboard = { sx: meta.sx, sy: meta.sy, sz: meta.sz, data: data.map((id) => (BLOCKS[id] ? id : B.AIR)), signs: meta.signs || [], wet: meta.wet || [], paint: meta.paint || [], shape: meta.shape || [] };
          this.closeDialog(); this.lock();
          this.tools.startGuide(b.name, this.tools.guideLayers);
        } catch (err) { this.toast('Error al cargar: ' + err.message); }
      };
      const bExport = actions.appendChild(el('button', 'mc-btn small', 'Exportar'));
      const bDelete = actions.appendChild(el('button', 'mc-btn small danger', 'Borrar'));
      bLoad.onclick = async () => {
        try {
          const { meta, data } = await decodeSave(await this.buildStore.read(b.id));
          this.clipboard = { sx: meta.sx, sy: meta.sy, sz: meta.sz, data: data.map((id) => (BLOCKS[id] ? id : B.AIR)), signs: meta.signs || [], wet: meta.wet || [], paint: meta.paint || [], shape: meta.shape || [] };
          if (!this.buildMode) this.toggleBuildMode();
          this.updateBuildPanel();
          this.closeDialog();
          this.toast(`"${b.name}" lista: apunta y pulsa P para pegarla`);
        } catch (err) { this.toast('Error al cargar: ' + err.message); }
      };
      bExport.onclick = async () => {
        try { downloadBytes(await this.buildStore.read(b.id), slugify(b.name) + '.mcrb'); }
        catch (err) { this.toast('Error al exportar: ' + err.message); }
      };
      bDelete.onclick = async () => {
        const trash = this.buildStore.kind === 'server' ? ' (se moverá a saves/papelera)' : '';
        if (await this.confirmDialog(`¿Borrar la construcción "${b.name}"?${trash}`, 'Borrar')) {
          try { await this.buildStore.remove(b.id); this.toast(`Construcción "${b.name}" borrada`); }
          catch (err) { this.toast('Error al borrar: ' + err.message); }
        }
        this.openBuildsDialog();
      };
    }
  }

  async importBuild(file) {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const { meta, data } = await decodeSave(bytes);
      if (!meta.build) throw new Error('es una partida, no una construcción (impórtala en Cargar mundo)');
      const builds = await this.buildStore.list();
      const base = meta.name || file.name.replace(/\.mcrb$/i, '');
      let name = base, n = 2;
      while (builds.some((b) => b.id === slugify(name))) name = `${base} (${n++})`;
      await this.buildStore.write(slugify(name), name === meta.name ? bytes : await encodeSave(Object.assign({}, meta, { name }), data));
      this.toast(`Construcción "${name}" importada`);
    } catch (err) {
      console.error(err);
      this.toast('No se pudo importar: ' + err.message);
    }
    this.openBuildsDialog();
  }

  async importFile(file) {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const { meta } = await decodeSave(bytes);
      const saves = await this.saveStore.list();
      const base = meta.name || file.name.replace(/\.mcrf$/i, '');
      let name = base, n = 2;
      while (saves.some((s) => s.id === slugify(name))) name = `${base} (${n++})`;
      const out = name === meta.name ? bytes : await encodeSave(Object.assign({}, meta, { name }), (await decodeSave(bytes)).data);
      await this.saveStore.write(slugify(name), out);
      this.toast(`Partida "${name}" importada`);
    } catch (err) {
      console.error(err);
      this.toast('No se pudo importar: ' + err.message);
    }
    this.openLoadDialog();
  }

  async openNewWorldDialog() {
    const body = this.openDialog('Nuevo mundo');
    body.appendChild(el('label', 'dlgLabel', 'Nombre del mundo'));
    const name = body.appendChild(el('input', 'mc-input'));
    name.maxLength = 60;
    body.appendChild(el('label', 'dlgLabel', 'Modo de juego'));
    const modeSel = body.appendChild(el('select', 'mc-input'));
    modeSel.id = 'nwMode';
    for (const [v, t] of [['creativo', 'Creativo: sin peligros y volando'], ['survival', 'Survival: con vida, hambre y peligros']]) modeSel.appendChild(el('option', '', t)).value = v;
    body.appendChild(el('label', 'dlgLabel', 'Semilla (opcional; vacío = aleatoria)'));
    const seed = body.appendChild(el('input', 'mc-input'));
    body.appendChild(el('label', 'dlgLabel', 'Bioma'));
    const biomeSel = body.appendChild(el('select', 'mc-input'));
    biomeSel.appendChild(el('option', '', 'Variado (todos los biomas)')).value = '-1';
    BIOME_NAMES.forEach((n, i) => { biomeSel.appendChild(el('option', '', 'Solo ' + n.toLowerCase())).value = String(i); });

    // ---- Terreno: tamaño, nivel del mar y forma ----
    const W = CONFIG.world, TC = CONFIG.terrain;
    const sel = (label, options, value) => {
      const box = body.appendChild(el('div', 'nwField'));
      box.appendChild(el('label', 'dlgLabel', label));
      const s = box.appendChild(el('select', 'mc-input'));
      for (const [v, t] of options) s.appendChild(el('option', '', t)).value = v;
      s.value = value;
      return s;
    };
    const num = (parent, label, value, min, max) => {
      const box = parent.appendChild(el('div', 'nwNum'));
      box.appendChild(el('label', 'dlgLabel', label));
      const i = box.appendChild(el('input', 'mc-input'));
      i.type = 'number'; i.min = min; i.max = max; i.value = value;
      return i;
    };
    const PRESETS = {
      pequeno: [256, 256, 64, 32], normal: [256, 256, 128, 56], grande: [512, 512, 128, 56], enorme: [512, 512, 256, 64],
    };
    const sizeSel = sel('Tamaño del mundo', [
      ['config', `Como en config.js (${W.width} × ${W.depth}, alto ${W.height})`],
      ['pequeno', 'Pequeño: 256 × 256, alto 64 (rápido)'], ['normal', 'Normal: 256 × 256, alto 128'],
      ['grande', 'Grande: 512 × 512, alto 128'], ['enorme', 'Enorme: 512 × 512, alto 256 (lento)'],
      ['custom', 'Personalizado'],
    ], 'config');
    const dims = body.appendChild(el('div', 'row nwDims'));
    const inW = num(dims, 'Ancho', W.width, 16, 1024), inD = num(dims, 'Fondo', W.depth, 16, 1024);
    const inH = num(dims, 'Alto', W.height, 16, 256), inWL = num(dims, 'Nivel del mar', W.waterLevel, 1, 252);
    sizeSel.onchange = () => {
      const p = sizeSel.value === 'config' ? [W.width, W.depth, W.height, W.waterLevel] : PRESETS[sizeSel.value];
      if (p) [inW.value, inD.value, inH.value, inWL.value] = p;
    };
    for (const i of [inW, inD, inH, inWL]) i.oninput = () => { sizeSel.value = 'custom'; };
    const typeSel = sel('Tipo de terreno', [
      ['normal', 'Normal'], ['flat', 'Llano (casi sin desniveles)'], ['mountains', 'Montañoso'], ['islands', 'Islas (mucho mar)'],
    ], 'normal');
    const opts = body.appendChild(el('div', 'row'));
    const treesBox = opts.appendChild(el('div', 'nwField'));
    treesBox.appendChild(el('label', 'dlgLabel', 'Árboles'));
    const treesSel = treesBox.appendChild(el('select', 'mc-input'));
    for (const [v, t] of [['0', 'Ninguno'], ['0.4', 'Pocos'], ['1', 'Normal'], ['2', 'Muchos']]) treesSel.appendChild(el('option', '', t)).value = v;
    treesSel.value = String(TC.trees >= 2 ? 2 : TC.trees <= 0 ? 0 : TC.trees < 0.7 ? 0.4 : 1);
    const check = (label, value) => {
      const l = opts.appendChild(el('label', 'nwCheck'));
      const c = l.appendChild(el('input'));
      c.type = 'checkbox'; c.checked = value;
      l.appendChild(document.createTextNode(' ' + label));
      return c;
    };
    const caves = check('Cuevas', TC.caves), villages = check('Pueblos', TC.villages), sites = check('Ruinas y campamentos', TC.sites !== false);

    const row = body.appendChild(el('div', 'row'));
    const ok = row.appendChild(el('button', 'mc-btn', 'Crear mundo'));
    const cancel = row.appendChild(el('button', 'mc-btn', 'Cancelar'));
    body.appendChild(el('p', 'dlgNote', 'El mundo actual no se pierde si ya lo has guardado. Guárdalo antes si tiene cambios. Los mundos grandes tardan más en crearse y ocupan más memoria.'));
    cancel.onclick = () => this.closeDialog();

    let saves = [];
    try { saves = await this.saveStore.list(); } catch (err) { console.error(err); }
    let n = 1;
    while (saves.some((s) => s.id === slugify(`Mundo ${n}`))) n++;
    name.value = `Mundo ${n}`;
    name.focus();
    name.select();

    const submit = async () => {
      const nm = name.value.trim();
      if (!nm) { name.focus(); return; }
      const id = slugify(nm);
      const existing = saves.find((s) => s.id === id);
      if (existing) {
        const yes = await this.confirmDialog(`Ya existe la partida "${existing.name}". ¿Quieres reemplazarla por un mundo nuevo?`, 'Reemplazar');
        if (!yes) { this.openNewWorldDialog(); return; }
      }
      const clamp = (v, a, b) => Math.max(a, Math.min(b, Math.round(Number(v) || a)));
      const h = clamp(inH.value, 16, 256);
      const size = { width: clamp(inW.value, 16, 1024), depth: clamp(inD.value, 16, 1024), height: h, waterLevel: clamp(inWL.value, 1, h - 4) };
      this.closeDialog();
      await this.newWorld(parseSeed(seed.value), id, nm, {
        biome: parseInt(biomeSel.value, 10), size, mode: modeSel.value,
        terrain: { type: typeSel.value, trees: parseFloat(treesSel.value), caves: caves.checked, villages: villages.checked, sites: sites.checked },
      });
    };
    ok.onclick = submit;
    name.onkeydown = seed.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } };
  }

  respawn() {
    const s = this.world.spawn;
    this.player.pos.set(s.x, s.y, s.z);
    this.player.vel.set(0, 0, 0);
  }

  // Coloca un bloque manteniendo mallas, iluminación y actualizaciones al día.
  setBlock(x, y, z, id) {
    const w = this.world;
    if (!w.inBounds(x, y, z)) return false;
    const ws = this.worldStats || (this.worldStats = { liquid: 0, blocks: 0, light: 0, bulk: 0 });
    if (BLOCKS[id].liquid || BLOCKS[w.get(x, y, z)].liquid) ws.liquid++; else ws.blocks++;
    const col = z * w.sx + x;
    const oldH = w.heightMap[col];
    const old = w.get(x, y, z);
    if (this.handOp) { const i = this.cellKey(x, y, z); this.works.touch(i, id); if (TOOLS.ores.has(id)) this.prog.ores.add(i); if (!this.handOp.has(i)) { this.handOp.set(i, old); if (this.handExtras) this.noteExtras(i, this.handExtras); } }
    const oldWet = w.wetAt(x, y, z);
    if (id === B.AIR && oldWet) id = oldWet; // al quitar una losa mojada se queda su agua
    if (!w.set(x, y, z, id)) return false;
    if (this.tools.guide) this.tools.touched(x, y, z);
    // Pieza con forma colocada dentro del agua (o que sustituye a otra mojada): se queda con el agua.
    const keep = BLOCKS[old].liquidKind === 'water' ? BLOCKS[old].liquidLevel : oldWet ? BLOCKS[oldWet].liquidLevel : null;
    if (keep !== null && WETTABLE[id] && w.setWet(x, y, z, keep) && this.net.active) this.net.queue({ t: 'w', x, y, z, l: keep });
    const newH = w.heightMap[col];
    this.chunks.markBlock(x, y, z);
    this.horizonDirty = true;
    if (this.env && this.env.markHorizonAt) this.env.markHorizonAt(x, z);
    // Vías (blocks-v12.js): las de alrededor cambian de forma (también las de un bloque más arriba o más abajo: las cuestas);
    // y las vagonetas vuelven a mirar por dónde van.
    if (TRACK12.isTrack(old) || TRACK12.isTrack(id)) { this.chunks.markRange(x - 1, y - 1, z - 1, x + 1, y + 1, z + 1); this.carts.trackChanged(); }
    this.catenary.touch(this.cellKey(x, y, z), old, id); this.balloons.touch(this.cellKey(x, y, z), old, id); this.games.touch(this.cellKey(x, y, z), old, id); this.decor.touch(this.cellKey(x, y, z), old, id); this.farm.touch(this.cellKey(x, y, z), old, id);
    // El agua moja las losas y escaleras vecinas, y estas cambian cómo se dibuja el agua de al lado.
    if (BLOCKS[old].liquid || BLOCKS[id].liquid) this.chunks.markRange(x - 2, y - 2, z - 2, x + 2, y + 2, z + 2);
    // Puertas apiladas: el aspecto de un tramo depende de las puertas de dos bloques más arriba y más abajo.
    // Y en fila (puertas anchas): el de los lados depende de esta.
    if (BLOCKS[old].door || BLOCKS[id].door) { this.chunks.markBlock(x, y - 2, z); this.chunks.markBlock(x, y + 2, z); for (const [dx, dz] of DIR_XZ) this.chunks.markBlock(x + dx, y, z + dz); }
    // Cortinas largas: cada pieza depende de las de alrededor, y el alzapaño, de la altura de toda la columna.
    if (BLOCKS[old].curtain || BLOCKS[id].curtain) this.chunks.markRange(x - 1, y - 12, z - 1, x + 1, y + 12, z + 1);
    // Plantas de jardín apiladas: la de abajo dibuja la planta entera, que crece con las de encima.
    if (BLOCKS[old].bigCross || BLOCKS[id].bigCross) this.chunks.markRange(x, y - 5, z, x, y + 5, z);
    this.refreshFar(x, y, z, x, z);
    if (oldH !== newH) this.chunks.markLight(x, z, Math.min(oldH, newH), Math.max(oldH, newH));
    if (LIGHT_EMIT[old] !== LIGHT_EMIT[id] || LIGHT_STOP[old] !== LIGHT_STOP[id]) this.relight(x, y, z);
    // Carteles: si el cartel desaparece se borra su texto; si cambia de forma se recoloca.
    if (BLOCKS[old].sign) {
      const key = this.cellKey(x, y, z);
      if (BLOCKS[id].sign) this.refreshSign(key); else { w.signs.delete(key); this.removeSignMesh(key); }
    }
    if (isChest(old) !== isChest(id)) w.chests.delete(this.cellKey(x, y, z));   // (lo de dentro de un cofre que ya no está)
    // Campana del pueblo quitada: el pueblo deja de existir (los aldeanos se quedan).
    if (BLOCKS[old].villageBell && !BLOCKS[id].villageBell && w.villages && !this.net.isClient) this.dropBell(x, y, z);
    if (BLOCKS[old].jobSign && !BLOCKS[id].jobSign && !this.net.isClient) Jobs.drop(this, x, y, z);
    // Carteles que se unen: los de al lado pueden crecer o encoger.
    if (BLOCKS[old].sign || BLOCKS[id].sign) for (const [dx, dz] of DIR_XZ) if (BLOCKS[w.get(x + dx, y, z + dz)].sign) this.refreshSignRow(x + dx, y, z + dz);
    if (BLOCKS[id].sensor && this.sensors) this.sensors.add(this.cellKey(x, y, z));
    if (BLOCKS[id].auto && this.autos) this.autos.add(this.cellKey(x, y, z));
    // Derrumbes realistas: al quitar un bloque, lo que tenía alrededor puede quedarse en el aire.
    // Cuenta quitar cualquier cosa que no sea aire, líquido ni planta: también al romper un farol o
    // una antorcha hay que volver a mirar lo de alrededor (si no, un trozo que se quedó flotando no
    // se podía "despertar" de ninguna manera). Los líquidos y las plantas se quedan fuera porque
    // cambian a cada tick y sembrarían sin parar.
    if (this.collapse && !this.bigMoving && !this.net.isClient && !Collapse.holds(id)
        && old !== B.AIR && !BLOCKS[old].liquid && !BLOCKS[old].plant) this.collapse.noteRemoved(x, y, z);
    this.notify(x, y, z);
    if (this.net.active) this.net.queue({ t: 'b', x, y, z, id });
    return true;
  }

  // Recalcula la luz de antorchas alrededor de un bloque cambiado y rehace los chunks afectados.
  relight(x, y, z) {
    if (this.worldStats) this.worldStats.light++;
    const w = this.world, sx = w.sx, layer = w.sx * w.sz;
    let x0 = x, y0 = y, z0 = z, x1 = x, y1 = y, z1 = z;
    w.updateBlockLight(x, y, z, (i) => {
      const cx = i % sx, cz = ((i - cx) / sx) % w.sz, cy = (i - cx - cz * sx) / layer;
      if (cx < x0) x0 = cx; if (cx > x1) x1 = cx;
      if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
      if (cz < z0) z0 = cz; if (cz > z1) z1 = cz;
    });
    this.chunks.markRange(x0 - 1, y0 - 1, z0 - 1, x1 + 1, y1 + 1, z1 + 1);
  }

  notify(x, y, z) {
    const w = this.world;
    const sched = (x, y, z) => {
      if (!w.inBounds(x, y, z)) return;
      const delay = updateDelay(w.wetAt(x, y, z) || w.get(x, y, z), this.liquidMode);
      if (delay >= 0) this.ticker.schedule((y * w.sz + z) * w.sx + x, delay);
    };
    sched(x, y, z);
    for (const d of DIRS6) sched(x + d[0], y + d[1], z + d[2]);
  }

  nearSponge(x, y, z) {
    const w = this.world;
    for (let dy = -2; dy <= 2; dy++) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++)
      if (w.get(x + dx, y + dy, z + dz) === B.SPONGE) return true;
    return false;
  }

  absorb(x, y, z) {
    for (let dy = -2; dy <= 2; dy++) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++)
      if (isLiquidKind(this.fluid(x + dx, y + dy, z + dz), 'water')) this.setFluid(x + dx, y + dy, z + dz, B.AIR);
  }

  processTick(key) {
    const w = this.world;
    const x = key % w.sx, z = Math.floor(key / w.sx) % w.sz, y = Math.floor(key / (w.sx * w.sz));
    const id = w.get(x, y, z);
    const def = BLOCKS[id];
    // Agua dentro de una losa, escalera...: corre como cualquier agua (y la pieza sigue con lo suyo).
    const wet = def.liquid ? 0 : w.wetAt(x, y, z);
    if (wet) {
      if (this.liquidMode === 'clasico') this.liquidTickClassic(x, y, z, BLOCKS[wet]);
      else if (this.liquidMode === 'moderno') this.liquidTickModern(x, y, z, BLOCKS[wet]);
      if (w.get(x, y, z) !== id) return;
    }
    if (def.liquid) {
      if (this.liquidMode === 'clasico') this.liquidTickClassic(x, y, z, def);
      else if (this.liquidMode === 'moderno') this.liquidTickModern(x, y, z, def);
    } else if (id === B.FIRE) {
      this.fireTick(x, y, z);
    } else if (id === B.TNT_LIT) {
      this.explode(x, y, z);
    } else if (def.explosive && this.armed && this.armed.has(key)) {
      // (Si algo de al lado ha hecho que se mire antes de tiempo: a esperar lo que le quede de mecha.)
      const a = this.armed.get(key);
      if (this.ticker.time < a.at - 0.02) { if (!def.canStay || def.canStay(w.getFn, x, y, z, id)) this.ticker.schedule(key, a.at - this.ticker.time); else this.setBlock(x, y, z, B.AIR); return; }
      this.armed.delete(key);
      this.blastAt(x, y, z, def);
    } else if (def.power && def.power.kind === 'button' && def.power.on && def.canStay(w.getFn, x, y, z, id)) {
      // Botón pulsado: se suelta pasado su tiempo.
      const until = this.buttonTimers.get(key) || 0;
      if (this.ticker.time >= until) {
        this.buttonTimers.delete(key);
        this.setBlock(x, y, z, id - 4);
        Sound.click();
        this.updatePower(x, y, z);
      } else this.ticker.schedule(key, until - this.ticker.time);
    } else if (def.gravity) {
      let ty = y;
      while (ty > 0 && isReplaceable(w.get(x, ty - 1, z))) ty--;
      if (ty !== y) { this.setBlock(x, y, z, B.AIR); this.setBlock(x, ty, z, id); }
    } else if (def.trackKit) {
      // Curva o cuesta de vía de un clic (blocks-v12.js): si a una pieza le falta apoyo, o falta alguna de sus piezas
      // (rota por una explosión), se rompe entera.
      if (this.bigMoving) return;
      const cells = RAIL12.kitCells(def.trackKit, x, y, z);
      if (cells.every(([a, b, c, cid]) => w.get(a, b, c) === cid && BLOCKS[cid].canStay(w.getFn, a, b, c, cid))) return;
      this.breakParticles(x, y, z, id, 6);
      this.bulk((p) => { for (const [a, b, c, cid] of cells) if (w.get(a, b, c) === cid) p(a, b, c, B.AIR); });
      Sound.block('break', 'metal');
    } else if (def.rail && !this.bigMoving && !def.canStay(w.getFn, x, y, z, id)) {
      // Vía suelta sin apoyo: cae hasta el primer suelo macizo (y sigue siendo vía); si no hay, se pierde.
      let ty = y;
      while (ty > 0 && isReplaceable(w.get(x, ty - 1, z))) ty--;
      this.setBlock(x, y, z, B.AIR);
      if (ty > 0 && ty < y && BLOCKS[w.get(x, ty - 1, z)].solid && isReplaceable(w.get(x, ty, z))) this.setBlock(x, ty, z, id);
      else this.breakParticles(x, y, z, id, 4);
    } else if (def.canStay) {
      if (!this.bigMoving && !def.canStay(w.getFn, x, y, z, id)) { this.bag.popped(id, x, y, z); this.setBlock(x, y, z, B.AIR); }
    } else if (id === B.GRASS) {
      const a = BLOCKS[w.get(x, y + 1, z)];
      if (a.blocksLight || a.liquid) this.setBlock(x, y, z, B.DIRT);
    }
  }

  // ---------- Multijugador ----------
  async openMultiplayer() {
    const body = this.openDialog('Multijugador en casa');
    const net = this.net;
    if (net.isClient) {
      body.appendChild(el('p', 'dlgNote', `Estás en la partida de ${this.netHostName}. Jugadores: ${net.playerNames().join(', ')}.`));
      const p = this.netPerms || {};
      body.appendChild(el('p', 'dlgNote', 'Permisos: ' + (p.build === false ? 'solo mirar' : 'construir') + (p.tools ? ', herramientas G' : '') + (p.danger ? ', TNT/fuego/lava' : '') + '. Las partidas solo las guarda el anfitrión.'));
      const row = body.appendChild(el('div', 'row'));
      row.appendChild(el('button', 'mc-btn', 'Cerrar')).onclick = () => this.closeDialog();
      return;
    }
    if (net.isHost) {
      let st = null;
      try { st = await (await fetch('api/mp/status')).json(); } catch (e) { /* sin servidor */ }
      const urls = st ? st.ips.map((ip) => `http://${ip}:${st.port}`) : [];
      body.appendChild(el('p', '', 'La partida está abierta. Los demás deben abrir en su navegador (Chrome o Edge), conectados a la misma WiFi:'));
      for (const u of urls) body.appendChild(el('p', 'netUrl', u));
      const list = body.appendChild(el('div', 'saveList'));
      for (const pl of (st ? st.players : [])) {
        const row = list.appendChild(el('div', 'saveRow'));
        row.appendChild(el('div', 'saveName', pl.name + (pl.host ? ' (tú, anfitrión)' : '')));
        if (!pl.host) {
          const kick = row.appendChild(el('button', 'mc-btn small danger', 'Expulsar'));
          kick.onclick = async () => { await fetch('api/mp/kick?id=' + pl.id, { method: 'POST' }); setTimeout(() => this.openMultiplayer(), 300); };
        }
      }
      const row = body.appendChild(el('div', 'row'));
      row.appendChild(el('button', 'mc-btn danger', 'Cerrar la partida')).onclick = async () => { await net.stop(); this.toast('Partida en red cerrada'); this.closeDialog(); };
      row.appendChild(el('button', 'mc-btn', 'Volver')).onclick = () => this.closeDialog();
      body.appendChild(el('p', 'dlgNote', 'Solo tú guardas la partida. Se hizo una copia del mundo antes de abrirlo en saves/antes-de-red/.'));
      return;
    }
    if (location.protocol === 'file:') {
      body.appendChild(el('p', '', 'Para jugar en red hay que abrir el juego con Juancraft.exe, Juancraft.vbs o jugar.bat.'));
      body.appendChild(el('div', 'row')).appendChild(el('button', 'mc-btn', 'Cerrar')).onclick = () => this.closeDialog();
      return;
    }
    body.appendChild(el('p', '', 'Abre este mundo a los demás PC de tu casa (misma WiFi). Ellos entran desde su navegador con la dirección que aparecerá. Solo tú guardas la partida.'));
    body.appendChild(el('label', 'dlgLabel', 'Tu nombre'));
    const name = body.appendChild(el('input', 'mc-input'));
    name.maxLength = 16;
    name.value = localStorage.getItem('mcrf.playerName') || 'Anfitrión';
    body.appendChild(el('label', 'dlgLabel', 'Qué pueden hacer los invitados'));
    const check = (label, on) => {
      const l = body.appendChild(el('label', 'optRow'));
      l.appendChild(el('span', '', label));
      const c = l.appendChild(el('input')); c.type = 'checkbox'; c.checked = on;
      return c;
    };
    const cBuild = check('Construir y romper bloques (si no, solo mirar)', true);
    const cTools = check('Usar las herramientas de construcción (G: rellenar, pegar...)', false);
    const cDanger = check('Usar TNT, fuego y lava', false);
    const row = body.appendChild(el('div', 'row'));
    const go = row.appendChild(el('button', 'mc-btn', 'Abrir la partida a la red'));
    row.appendChild(el('button', 'mc-btn', 'Cancelar')).onclick = () => this.closeDialog();
    body.appendChild(el('p', 'dlgNote', 'Antes de abrirla se guarda una copia del mundo en saves/antes-de-red/. La primera vez, Windows puede preguntar si permite el acceso a la red: acepta en redes privadas.'));
    go.onclick = async () => {
      const nm = name.value.trim() || 'Anfitrión';
      try { localStorage.setItem('mcrf.playerName', nm); } catch (e) { /* sin almacenamiento */ }
      go.disabled = true;
      try {
        await net.host(nm, { build: cBuild.checked, tools: cTools.checked, danger: cDanger.checked, dangerIds: DANGER_IDS });
        this.toast('Partida abierta a la red');
        this.openMultiplayer();
      } catch (err) { go.disabled = false; this.toast('No se pudo abrir: ' + err.message); }
    };
  }

  // Invitado: entra en la partida del anfitrión (el juego se abrió desde su dirección de red).
  async joinMultiplayer() {
    let st;
    try { st = await (await fetch('api/mp/status')).json(); } catch (e) { st = null; }
    if (!st || !st.active) {
      this.setLoading('El anfitrión todavía no ha abierto la partida. Esperando…', 0);
      await new Promise((r) => setTimeout(r, 3000));
      return this.joinMultiplayer();
    }
    let nm = localStorage.getItem('mcrf.playerName');
    if (!nm) {
      nm = await new Promise((resolve) => {
        $('loading').classList.add('hidden');
        const body = this.openDialog('Entrar en la partida de ' + st.host);
        body.appendChild(el('label', 'dlgLabel', 'Tu nombre'));
        const input = body.appendChild(el('input', 'mc-input'));
        input.maxLength = 16;
        const ok = body.appendChild(el('div', 'row')).appendChild(el('button', 'mc-btn', 'Entrar'));
        const submit = () => { const v = input.value.trim(); if (!v) { input.focus(); return; } this.closeDialog(); resolve(v); };
        ok.onclick = submit;
        input.onkeydown = (e) => { if (e.key === 'Enter') submit(); };
        setTimeout(() => input.focus(), 0);
      });
      try { localStorage.setItem('mcrf.playerName', nm); } catch (e) { /* sin almacenamiento */ }
    }
    this.setLoading('Descargando el mundo de ' + st.host + '…', 0);
    const bytes = new Uint8Array(await (await fetch('api/mp/world')).arrayBuffer());
    this.netPerms = st.perms;
    this.netHostName = st.host;
    await this.net.join(nm); // primero escuchar, para no perder cambios mientras se carga
    this.netLoading = true;
    try { await this.loadSave(null, bytes); } finally { this.netLoading = false; }
    this.net.replayPending();
    this.bag.waiting = true; this.bag.told = null; this.bag.tellT = 0;   // (lo que llevabas la última vez lo tiene el anfitrión)
    if (this.survival.on) this.net.queue({ t: 'me?' });
    this.saveId = null;
    this.saveName = 'Partida de ' + st.host;
    this.updateWorldInfo();
    this.toast(`Estás en la partida de ${st.host}`);
  }

  // ---------- Mapa del mundo ----------
  openMap() {
    if (!this.world) return;
    this.mapOpen = true;
    document.exitPointerLock();
    $('mapOverlay').classList.remove('hidden');
    const t0 = performance.now();
    this.mapImage = WorldMap.buildImage(this.world);
    const cv = $('mapCanvas'), wrap = cv.parentElement;
    cv.width = wrap.clientWidth; cv.height = wrap.clientHeight;
    // Al abrir: centrado en el jugador, con el mundo entero a la vista si cabe.
    const fit = Math.min(cv.width / this.world.sx, cv.height / this.world.sz);
    this.mapView = { scale: Math.max(fit, 1), cx: this.player.pos.x, cz: this.player.pos.z };
    if (fit >= 1) { this.mapView.cx = this.world.sx / 2; this.mapView.cz = this.world.sz / 2; }
    this.selectMapPlace(null);
    this.drawMap();
    console.log('mapa', Math.round(performance.now() - t0), 'ms');
  }

  closeMap() {
    this.mapOpen = false;
    $('mapOverlay').classList.add('hidden');
    this.lock();
  }

  drawMap() {
    if (!this.mapOpen) return;
    const cv = $('mapCanvas'), g = cv.getContext('2d'), v = this.mapView, w = this.world, p = this.player.pos;
    const toScreen = (x, z) => [(x - v.cx) * v.scale + cv.width / 2, (z - v.cz) * v.scale + cv.height / 2];
    g.fillStyle = '#1a2a50'; g.fillRect(0, 0, cv.width, cv.height);
    g.imageSmoothingEnabled = false;
    const [ox, oy] = toScreen(0, 0);
    g.drawImage(this.mapImage, ox, oy, w.sx * v.scale, w.sz * v.scale);
    // Pueblos (cada uno con su frontera y, si son varias campanas, el nombre en la primera), punto de aparición y jugador.
    if (w.villages && w.villages.length) g.drawImage(Towns.layer(w, w.villages), ox, oy, Math.ceil(w.sx / Towns.STEP) * Towns.STEP * v.scale, Math.ceil(w.sz / Towns.STEP) * Towns.STEP * v.scale);
    const named = new Set();
    for (const vil of w.villages || []) {
      const [x, y] = toScreen(vil.x, vil.z);
      WorldMap.drawHouse(g, x, y, 7, '#d8a85a');
      const key = Towns.key(vil);
      if (named.has(key)) continue;
      named.add(key);
      const n = this.net.isClient ? 0 : Towns.people(this.mobs.list, w.villages, key).length, text = [vil.name, n ? n + (n === 1 ? ' aldeano' : ' aldeanos') : ''].filter(Boolean);
      g.font = 'bold 15px "VT323", monospace'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#000';
      text.forEach((t, i) => { g.strokeText(t, x, y + 18 + i * 14); g.fillStyle = i || !vil.name ? '#fff' : '#ffe6a8'; g.fillText(t, x, y + 18 + i * 14); });
    }
    this.horses.draw(g, toScreen);
    Places.draw(g, w, toScreen);   // los sitios descubiertos o marcados (places.js)
    // Marcadores: chincheta azul con su nombre; el elegido, en amarillo.
    for (const mk of w.markers || []) {
      const [x, y] = toScreen(mk.x + 0.5, mk.z + 0.5), sel = this.mapSel === mk;
      g.fillStyle = sel ? '#ffd23a' : '#46b8ff'; g.strokeStyle = '#000'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - 6, y - 12); g.arc(x, y - 14, 6, Math.PI * 0.85, Math.PI * 0.15); g.closePath(); g.fill(); g.stroke();
      g.font = 'bold 15px "VT323", monospace'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeText(mk.name, x, y + 14); g.fillStyle = '#e8f6ff'; g.fillText(mk.name, x, y + 14);
    }
    if (this.mapSel && !(w.markers || []).includes(this.mapSel)) { const [x, y] = toScreen(this.mapSel.x, this.mapSel.z); g.strokeStyle = '#ffd23a'; g.lineWidth = 2; g.strokeRect(x - 10, y - 10, 20, 20); }
    const [sx, sy] = toScreen(w.spawn.x, w.spawn.z);
    g.fillStyle = '#ff5050'; g.strokeStyle = '#000'; g.beginPath(); g.arc(sx, sy, 5, 0, Math.PI * 2); g.fill(); g.stroke();
    if (this.net.active) WorldMap.drawOthers(g, this.net.others(), toScreen, 9);
    const [px, py] = toScreen(p.x, p.z);
    WorldMap.drawPlayer(g, px, py, this.player.yaw, 10);
    // Coordenadas bajo el ratón.
    if (this.mapMouse) {
      const mx = Math.floor((this.mapMouse[0] - cv.width / 2) / v.scale + v.cx), mz = Math.floor((this.mapMouse[1] - cv.height / 2) / v.scale + v.cz);
      if (mx >= 0 && mz >= 0 && mx < w.sx && mz < w.sz) {
        const top = WorldMap.topAt(w, mx, mz);
        $('mapInfo').textContent = `X ${mx}  Z ${mz}  ·  altura ${top.y}  ·  ${BLOCKS[top.id].name}  ·  ${BIOME_NAMES[w.biomeAt(mx, mz)]}`;
      }
    }
  }

  bindMapEvents() {
    const cv = $('mapCanvas');
    let drag = null;
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      const v = this.mapView, r = cv.getBoundingClientRect();
      const mx = e.clientX - r.left - cv.width / 2, my = e.clientY - r.top - cv.height / 2;
      const wx = mx / v.scale + v.cx, wz = my / v.scale + v.cz;
      v.scale = Math.max(0.25, Math.min(16, v.scale * (e.deltaY < 0 ? 1.25 : 0.8)));
      v.cx = wx - mx / v.scale; v.cz = wz - my / v.scale; // el punto bajo el ratón se queda quieto
      this.drawMap();
    }, { passive: false });
    let down = null;
    cv.addEventListener('mousedown', (e) => { drag = [e.clientX, e.clientY]; down = [e.clientX, e.clientY]; });
    window.addEventListener('mouseup', (e) => {
      drag = null;
      // Clic sin arrastrar: elegir el marcador o pueblo más cercano al ratón.
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 4 && e.target === cv) {
        const [mx, mz] = this.mapPointer(e);
        const v = this.mapView, near = this.mapPlaces().map((q) => ({ q, d: Math.hypot(q.x - mx, q.z - mz) * v.scale })).sort((a, b) => a.d - b.d)[0];
        this.selectMapPlace(near && near.d < 16 ? near.q.ref : null);
      }
      down = null;
    });
    cv.addEventListener('dblclick', (e) => {
      const [mx, mz] = this.mapPointer(e), w = this.world;
      if (mx < 0 || mz < 0 || mx >= w.sx || mz >= w.sz) return;
      this.addMarker(Math.floor(mx), Math.floor(mz));
    });
    $('mapMark').addEventListener('click', () => this.addMarker(Math.floor(this.player.pos.x), Math.floor(this.player.pos.z)));
    $('mapGo').addEventListener('click', () => { if (this.mapSel) this.travelTo(this.mapSel); });
    $('mapDel').addEventListener('click', () => {
      const w = this.world, s = this.mapSel;
      if (!s || !(w.markers || []).includes(s)) return;
      w.markers = w.markers.filter((q) => q !== s);
      this.selectMapPlace(null);
    });
    $('mapName').addEventListener('input', () => { if (this.mapSel && (this.world.markers || []).includes(this.mapSel)) { this.mapSel.name = $('mapName').value || 'Marcador'; this.fillMapList(); this.drawMap(); } });
    $('mapList').addEventListener('change', () => {
      const q = this.mapPlaces()[+$('mapList').value];
      if (!q) return;
      this.mapView.cx = q.x; this.mapView.cz = q.z;
      this.selectMapPlace(q.ref);
    });
    cv.addEventListener('mousemove', (e) => {
      const r = cv.getBoundingClientRect();
      this.mapMouse = [e.clientX - r.left, e.clientY - r.top];
      if (drag) {
        this.mapView.cx -= (e.clientX - drag[0]) / this.mapView.scale;
        this.mapView.cz -= (e.clientY - drag[1]) / this.mapView.scale;
        drag = [e.clientX, e.clientY];
      }
      this.drawMap();
    });
    $('mapClose').addEventListener('click', () => this.closeMap());
    $('mapCenter').addEventListener('click', () => { this.mapView.cx = this.player.pos.x; this.mapView.cz = this.player.pos.z; this.drawMap(); });
  }

  // Posición del mundo bajo el ratón en el mapa.
  mapPointer(e) {
    const cv = $('mapCanvas'), r = cv.getBoundingClientRect(), v = this.mapView;
    return [(e.clientX - r.left - cv.width / 2) / v.scale + v.cx, (e.clientY - r.top - cv.height / 2) / v.scale + v.cz];
  }

  // Sitios a los que se puede ir: marcadores y pueblos. {x, z, name, ref}
  mapPlaces() {
    const w = this.world;
    return [...(w.markers || []).map((m) => ({ x: m.x + 0.5, z: m.z + 0.5, name: '📍 ' + m.name, ref: m })),
      ...(w.villages || []).map((v, i) => ({ x: v.x, z: v.z, name: '🏠 ' + (v.name || 'Pueblo ' + (i + 1)), ref: v })),
      ...Places.real(w).filter((s) => s.seen || s.mapped).map((s) => ({ x: s.x + 0.5, z: s.z + 0.5, name: s.seen ? '⚑ ' + SITES[s.kind].name + (s.clean ? ' (limpio)' : '') : '✕ ¿Tesoro?', ref: s })),
      ...this.horses.mine().map((m) => ({ x: m.pos.x, z: m.pos.z, name: '🐴 ' + this.horses.label(m), ref: m }))];
  }

  fillMapList() {
    const sel = $('mapList'), places = this.mapPlaces();
    sel.innerHTML = '';
    sel.appendChild(el('option', '', places.length ? 'Ir a…' : 'Sin marcadores')).value = '';
    places.forEach((q, i) => { const o = sel.appendChild(el('option', '', q.name)); o.value = String(i); if (q.ref === this.mapSel) o.selected = true; });
  }

  // Elige un marcador o pueblo (null = ninguno) y enseña sus botones.
  selectMapPlace(ref) {
    this.mapSel = ref;
    const isMarker = !!ref && (this.world.markers || []).includes(ref);
    $('mapGo').classList.toggle('hidden', !ref);
    $('mapDel').classList.toggle('hidden', !isMarker);
    $('mapName').classList.toggle('hidden', !isMarker);
    if (isMarker) $('mapName').value = ref.name;
    this.fillMapList();
    this.drawMap();
  }

  addMarker(x, z) {
    const w = this.world;
    w.markers = w.markers || [];
    const mk = { x, z, name: 'Marcador ' + (w.markers.length + 1) };
    w.markers.push(mk);
    this.selectMapPlace(mk);
    $('mapName').focus(); $('mapName').select();
  }

  // Viaja al sitio (encima del suelo) y cierra el mapa.
  travelTo(q) {
    if (this.survival.on) { this.toast('En survival no se puede viajar por el mapa'); return; }
    const w = this.world, x = Math.max(0, Math.min(w.sx - 1, Math.floor(q.x))), z = Math.max(0, Math.min(w.sz - 1, Math.floor(q.z)));
    let y = w.sy - 2;
    while (y > 0 && !BLOCKS[w.get(x, y - 1, z)].solid && !BLOCKS[w.get(x, y - 1, z)].liquid) y--;
    while (y < w.sy - 2 && (BLOCKS[w.get(x, y, z)].solid || BLOCKS[w.get(x, y + 1, z)].solid)) y++;
    const p = this.player;
    p.pos.set(x + 0.5, y, z + 0.5); p.vel.set(0, 0, 0);
    this.closeMap();
    this.toast('Viaje a ' + (q.name || 'un pueblo'));
  }

  // ---------- Opciones ----------
  // keep: no volver a recordar los valores de partida (al reabrir tras "Valores de config.js").
  openOptions(keep) {
    if (!keep) {
      this.optionsBefore = {};
      for (const d of SETTINGS_DEF) if (d.key) this.optionsBefore[d.key] = Settings.get(d.path);
    }
    const body = this.openDialog('Opciones');
    $('dialog').firstElementChild.classList.add('wide');
    // Secciones (Vista, Controles...): una columna a la izquierda y lo de la elegida a la derecha.
    const groups = [];
    for (const d of SETTINGS_DEF) {
      if (d.group) groups.push({ name: d.group, items: [] });
      else if (groups.length) groups[groups.length - 1].items.push(d);
    }
    if (!(this.optTab >= 0 && this.optTab < groups.length)) this.optTab = 0;
    const wrap = body.appendChild(el('div', 'optWrap'));
    const side = wrap.appendChild(el('div', 'optSide'));
    const pane = wrap.appendChild(el('div', 'optPane'));
    groups.forEach((g, i) => {
      const b = side.appendChild(el('button', 'mc-btn optTab', g.name));
      b.classList.toggle('active', i === this.optTab);
      b.onclick = () => { this.optTab = i; this.openOptions(true); };
    });
    for (const d of groups[this.optTab].items) {
      if (d.type === 'hidden' || (d.when && !d.when())) continue;
      if (d.type === 'quality') { this.qualityRow(pane, d); continue; }
      const row = pane.appendChild(el(d.type === 'action' ? 'div' : 'label', 'optRow'));
      row.appendChild(el('span', '', d.label));
      if (d.type === 'action') { row.appendChild(el('button', 'mc-btn', d.button)).onclick = async () => { await d.run(this); this.openOptions(true); }; continue; }
      const v = Settings.get(d.path);
      const off = d.disabledBy && Settings.get(SETTINGS_DEF.find((s) => s.key === d.disabledBy).path);
      row.classList.toggle('disabled', !!off);
      if (off) row.title = 'Desactivado mientras esté marcado "' + SETTINGS_DEF.find((s) => s.key === d.disabledBy).label + '"';
      let input;
      if (d.type === 'check') {
        input = row.appendChild(el('input'));
        input.type = 'checkbox'; input.checked = !!v;
        input.onchange = () => {
          this.changeSetting(d, input.checked);
          // Si otra opción depende de esta, se redibuja la sección para activarla o desactivarla.
          if (d.redraw || SETTINGS_DEF.some((s) => s.disabledBy === d.key)) { const top = pane.scrollTop; this.openOptions(true); const p = document.querySelector('.optPane'); if (p) p.scrollTop = top; }
        };
      } else if (d.type === 'select') {
        input = row.appendChild(el('select', 'mc-input'));
        for (const [val, text] of d.options) input.appendChild(el('option', '', text)).value = String(val);
        input.value = String(v);
        input.onchange = () => { this.changeSetting(d, typeof d.options[0][0] === 'number' ? Number(input.value) : input.value); if (d.redraw) this.openOptions(true); };
      } else {
        input = row.appendChild(el('input'));
        input.type = 'range'; input.min = d.min; input.max = d.max; input.step = d.step; input.value = v;
        input.disabled = !!off;
        const out = row.appendChild(el('span', 'optVal'));
        const show = () => { out.textContent = d.pct ? Math.round(input.value * 100) + '%' : input.value + (d.unit || ''); };
        show();
        input.oninput = () => { show(); this.changeSetting(d, Number(input.value)); };
      }
    }
    const row = body.appendChild(el('div', 'row optButtons'));
    const done = row.appendChild(el('button', 'mc-btn', 'Hecho'));
    const cancel = row.appendChild(el('button', 'mc-btn', 'Cancelar'));
    const reset = row.appendChild(el('button', 'mc-btn', 'Valores de config.js'));
    done.onclick = () => this.closeDialog();
    // Cancelar: vuelve a los valores que había al abrir la ventana.
    cancel.onclick = () => {
      for (const d of SETTINGS_DEF) {
        if (!d.key || Settings.get(d.path) === this.optionsBefore[d.key]) continue;
        Settings.set(d.path, this.optionsBefore[d.key]);
        this.applySetting(d.key);
      }
      Settings.save();
      this.closeDialog();
    };
    reset.onclick = () => {
      Settings.reset();
      for (const d of SETTINGS_DEF) if (d.key) this.applySetting(d.key);
      this.openOptions(true);
    };
    body.appendChild(el('p', 'dlgNote', Settings.remote ? 'Los cambios se ven al momento y se guardan en saves/opciones.json. Cancelar deshace lo cambiado desde que abriste esta ventana.' : 'Los cambios se ven al momento y se recuerdan en este navegador. Cancelar deshace lo cambiado desde que abriste esta ventana.'));
  }

  changeSetting(d, value) {
    Settings.set(d.path, value);
    Settings.save();
    this.applySetting(d.key);
    if (this.qualitySelect) this.qualitySelect.value = Settings.qualityNow();
  }

  // Selector de calidad: aplica de golpe todas las opciones de ese nivel y redibuja la ventana con ellas.
  qualityRow(body, d) {
    const row = body.appendChild(el('label', 'optRow'));
    row.appendChild(el('span', '', d.label));
    const input = row.appendChild(el('select', 'mc-input'));
    input.appendChild(el('option', '', 'Personalizada')).value = '';
    for (const [id, p] of Object.entries(QUALITY_PRESETS)) input.appendChild(el('option', '', p.name)).value = id;
    input.value = Settings.qualityNow();
    this.qualitySelect = input;
    input.onchange = () => {
      const p = QUALITY_PRESETS[input.value];
      if (!p) return;
      this.applyQuality(p);
      const top = body.scrollTop;
      this.openOptions(true);
      const box = this.qualitySelect.closest('.dlgBody') || this.qualitySelect.parentNode.parentNode;
      box.scrollTop = top;
    };
  }

  applyQuality(p) {
    for (const s of SETTINGS_DEF) {
      if (!s.key || !(s.key in p.v) || Settings.get(s.path) === p.v[s.key]) continue;
      Settings.set(s.path, p.v[s.key]);
      this.applySetting(s.key);
    }
    Settings.save();
  }
  // F7: pasa al siguiente nivel de calidad.
  cycleQuality() {
    const p = Settings.nextQuality();
    this.applyQuality(p);
    this.toast('Calidad de gráficos: ' + p.name);
  }

  applySetting(key) {
    switch (key) {
      case 'paintSameMaterial': ItemHelp.cache.clear(); break;   // (la ayuda de las pinturas lo dice)
      case 'renderDistance': {
        const i = RENDER_DISTANCES.findIndex((r) => r.name === CONFIG.game.renderDistance);
        this.renderDist = i >= 0 ? i : RENDER_DISTANCES.findIndex((r) => r.name === 'Normal');
        this.applyRenderDistance();
        break;
      }
      case 'fov':
        this.camera.fov = this.handCam.fov = CONFIG.player.fov;
        this.camera.updateProjectionMatrix(); this.handCam.updateProjectionMatrix();
        this.resize();
        break;
      case 'sound': case 'music': Sound.applyVolumes(); break;
      case 'resolution': case 'autoRes': this.autoRes.reset(); this.renderer.setPixelRatio(this.pixelRatio()); this.resize(); break;
      case 'smooth': case 'connected': if (this.chunks) this.chunks.rebuildAll(this.player.pos); break;
      case 'anim': for (const m of Object.values(this.materials)) m.needsUpdate = true; break;
      case 'mirror':
        this.materials.mirror.envMap = CONFIG.graphics.mirrorReflections ? this.mirrorTarget.texture : null;
        this.materials.mirror.needsUpdate = true;
        break;
      case 'mobs': if (this.mobs) this.mobs.setEnabled(CONFIG.mobs.enabled); break;
      case 'minimap': case 'compass': this.showCorner(); break;
      case 'farTerrain': this.applyRenderDistance(); break;
      case 'lightLevel': setBlockLightCurve(CONFIG.graphics.lightLevel); if (this.chunks) this.chunks.rebuildAll(this.player.pos); break;
      case 'glowLevel': if (this.glows) for (const g of this.glows) g.visible = CONFIG.graphics.glowLevel > 0; break;
      case 'keys': Keys.load(); break;
      case 'allowFlying': if (!CONFIG.player.allowFlying && this.player) this.player.flying = false; break;
      case 'collapse': this.updateCollapseButton(); break;
    }
  }

  // ---------- Sonido, partículas y efectos ----------
  cycleSound() {
    const m = Sound.cycleMode();
    this.updateSoundButton();
    this.toast('Sonido: ' + SOUND_MODES[m]);
  }

  updateSoundButton() { $('btnSound').textContent = 'Sonido: ' + SOUND_MODES[Sound.mode]; }

  cycleWeather() {
    const m = this.weather.cycleMode();
    this.updateWeatherButton();
    this.toast('Clima: ' + WEATHER_MODES[m]);
  }

  updateWeatherButton() { $('btnWeather').textContent = 'Clima: ' + WEATHER_MODES[this.weather.mode]; }

  // Brillo de un punto del mundo (sol según la hora, o luz de antorchas) para teñir partículas.
  brightnessAt(x, y, z) {
    const w = this.world, sky = this.lightUniforms.uSkyLight.value.r;
    const s = (w.isLit(x, y, z) ? 1 : SHADOW) * sky;
    return Math.max(0.08, s, BLOCK_BRIGHT[w.lightAt(x, y, z)], this.lights.at(x + 0.5, y + 0.5, z + 0.5));
  }

  // n burbujas alrededor del punto (x, y, z), con un radio r.
  bubbles(x, y, z, n, r) {
    if (!CONFIG.graphics.particles) return;
    const l = Math.max(0.35, this.brightnessAt(Math.floor(x), Math.floor(y), Math.floor(z)));
    for (let i = 0; i < n; i++) {
      this.particles.spawn({
        x: x + (Math.random() - 0.5) * r, y: y + (Math.random() - 0.5) * r, z: z + (Math.random() - 0.5) * r,
        vx: 0, vy: 0.4 + Math.random() * 0.6, vz: 0,
        life: 2 + Math.random() * 2, size: 0.05 + Math.random() * 0.07, grav: -2.5, drag: 2,
        uv: Particles.wholeTile(BUBBLE_TILE), r: l, g: l, b: l, kind: 3,
      });
    }
  }

  breakParticles(x, y, z, id, n = 18) {
    if (!CONFIG.graphics.particles) return;
    const def = BLOCKS[id];
    const tile = def.shape === 'cross' ? def.tex[0] : def.tex[4];
    const l = this.brightnessAt(x, y, z);
    for (let i = 0; i < n; i++) {
      this.particles.spawn({
        x: x + 0.15 + Math.random() * 0.7, y: y + 0.15 + Math.random() * 0.7, z: z + 0.15 + Math.random() * 0.7,
        vx: (Math.random() - 0.5) * 3, vy: 1 + Math.random() * 2.5, vz: (Math.random() - 0.5) * 3,
        life: 0.5 + Math.random() * 0.6, size: 0.1 + Math.random() * 0.06, grav: 16, drag: 1,
        uv: Particles.tileBit(tile), r: l, g: l, b: l, kind: 0,
      });
    }
  }

  // Busca cerca del jugador los bloques que sueltan partículas o hacen ruido.
  scanEmitters() {
    const w = this.world, p = this.player.pos;
    const px = Math.floor(p.x), py = Math.floor(p.y), pz = Math.floor(p.z), R = 24;
    const list = [];
    let fire = 0, lava = 0, water = 0, glowN = 0;
    const steamers = [];
    const glowPos = [[], []], glowCol = [[], []];
    const glowAdd = (k, x, y, z, c, s) => { glowN++; glowPos[k].push(x, y, z); glowCol[k].push(c[0] * s, c[1] * s, c[2] * s); };
    // Solo se miran los bloques ya anotados en los trozos de alrededor, no todas las celdas.
    const CM = this.chunks, y0 = Math.max(0, py - 12), y1 = Math.min(w.sy - 1, py + 12);
    const storm = !!(this.weather && this.weather.raining && this.weather.intensity > 0.6), blowOut = [];
    // Farolas: encendidas desde el atardecer (el sol ya bajo) hasta que amanece del todo; por la altura del sol, no por la
    // luz que haya (con lluvia o niebla también). Con un margen, para que no parpadeen al cambiar.
    const tSun = this.time.mode in FIXED_HOURS ? FIXED_HOURS[this.time.mode] : this.time.t, sunH = Math.sin(tSun * Math.PI * 2);
    if (this.lampsNight === undefined) this.lampsNight = sunH < 0.25;
    else if (this.lampsNight && sunH > 0.3) this.lampsNight = false;
    else if (!this.lampsNight && sunH < 0.2) this.lampsNight = true;
    const lamps = [];
    const visit = (x, y, z) => {
          if (y < y0 || y > y1 || Math.abs(x - px) > R || Math.abs(z - pz) > R) return;
          const id = w.get(x, y, z), def = BLOCKS[id];
          const type = def.emitter;
          // Halos: llamas (en cada vela) y lámparas, faroles, piedra luminosa... (en el centro de la pieza).
          if (def.light >= 8 && !def.liquid && glowN < 1500) {
            const tint = LIGHT_TINTS[def.lightColor || 0];
            if (type === 'candle' || type === 'torch' || type === 'campfire' || type === 'fire' || type === 'brazier' || type === 'pyre') {
              for (const i of def.flameBoxes || [0]) { const b = def.boxes && def.boxes[i] ? def.boxes[i].b : [0.4, 0.3, 0.4, 0.6, 0.7, 0.6];
                glowAdd(0, x + (b[0] + b[3]) / 2, y + b[4] + 0.05, z + (b[2] + b[5]) / 2, tint, type === 'candle' ? 0.8 : 1); }
            } else if (!type) {
              let lo = [0, 0, 0], hi = [1, 1, 1];
              if (def.boxes) { lo = [1, 1, 1]; hi = [0, 0, 0]; for (const { b } of def.boxes) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], b[k]); hi[k] = Math.max(hi[k], b[k + 3]); } }
              glowAdd(1, x + (lo[0] + hi[0]) / 2, y + (lo[1] + hi[1]) / 2, z + (lo[2] + hi[2]) / 2, tint, def.light / 15);
            }
          }
          if (!type || type === 'mover' || type === 'autolamp') return;   // (lo que se mueve y las farolas, más lejos: abajo)
          // Velas al aire libre con temporal: se apagan (de vez en cuando, no todas a la vez).
          if (def.candleOff && storm && w.openSky(x, y + 1, z) && Math.random() < 0.12) blowOut.push([x, y, z, def.candleOff]);
          if (type === 'lava') {
            if (w.get(x, y + 1, z) !== B.AIR) return;
            lava++;
            if (Math.random() > 0.35) return; // no hace falta seguirlas todas
          }
          const d = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y, z + 0.5 - p.z);
          // El fuego se oye de cerca (antes, hasta a 12 bloques y bajando poco: desde fuera de una casa se oía el de dentro)
          // y las paredes lo apagan (fireMuffle: cada bloque macizo entre medias lo deja en un tercio).
          if (type === 'fire' || type === 'campfire' || type === 'brazier') { const k = Math.max(0, 1 - d / 8); if (k > 0) fire += k * k * this.fireMuffle(x, y, z); }
          if (type === 'pyre') { const k = Math.max(0, 1.2 - d / 11); if (k > 0) fire += k * k * this.fireMuffle(x, y, z); }   // la pira, grande: algo más lejos
          // El agua de fuentes y surtidores, también de cerca (antes, hasta a 14 bloques: se oía desde lejos); las cascadas,
          // que son más grandes, algo más lejos. Y las paredes la apagan, como al fuego.
          if (type === 'fountain' || type === 'waterfall') { const k = Math.max(0, 1 - d / (type === 'waterfall' ? 12 : 9)); if (k > 0) water += k * k * this.fireMuffle(x, y, z); }
          if (type === 'censer') {
            // El botafumeiro llena el aire desde abajo, por donde pasa.
            const c = this.ambient.see(x, y, z, def);
            steamers.push([x, y - Math.round(c.L) - 1, z, def.steam]);
            return;
          }
          if (type === 'steam' || type === 'incense') steamers.push([x, y, z, def.steam]);
          // Las partículas salen de lo alto de la primera caja del bloque (antorchas, velas...), o de cada una
          // de las cajas de flameBoxes (lámparas de araña y candelabros: una llama por vela).
          for (const i of def.flameBoxes || [0]) {
            const box = def.boxes && def.boxes[i] ? def.boxes[i].b : [0, 0, 0, 1, 1, 1];
            list.push({ type, x: x + (box[0] + box[3]) / 2, y: y + box[4], z: z + (box[2] + box[5]) / 2, bx: x, by: y, bz: z, t: Math.random() });
          }
    };
    for (let cy = y0 >> 4; cy <= y1 >> 4; cy++) for (let cz = Math.max(0, pz - R) >> 4; cz <= Math.min(w.sz - 1, pz + R) >> 4; cz++) for (let cx = Math.max(0, px - R) >> 4; cx <= Math.min(w.sx - 1, px + R) >> 4; cx++)
      CM.forEachMark(CM.chunks[CM.key(cx, cy, cz)], visit);
    this.emitters = list;
    // Lo que se mueve (movers.js): más lejos y a todas las alturas, que las aspas de un molino se ven de lejos.
    {
      const RM = MOVERS_FAR;
      for (let cy = 0; cy <= (w.sy - 1) >> 4; cy++) for (let cz = Math.max(0, pz - RM) >> 4; cz <= Math.min(w.sz - 1, pz + RM) >> 4; cz++) for (let cx = Math.max(0, px - RM) >> 4; cx <= Math.min(w.sx - 1, px + RM) >> 4; cx++)
        { const c = CM.chunks[CM.key(cx, cy, cz)]; if (c && c.marks && c.marks.length) CM.forEachMark(c, (x, y, z) => {
          const d = BLOCKS[w.get(x, y, z)];
          if (d.autoLamp) { if (this.lampsNight ? d.autoLamp.on : d.autoLamp.off) lamps.push([x, y, z, d.autoLamp.on || d.autoLamp.off]); return; }
          if (d.emitter !== 'mover') return;
          // (las pequeñas, solo cerca: agujas, campanas, péndulos)
          if (!MOVERS_BIG.has(d.mover.kind) && (Math.abs(x - px) > MOVERS_RANGE || Math.abs(z - pz) > MOVERS_RANGE)) return;
          this.movers.see(x, y, z, d);
        }); }
      this.movers.endScan();
    }
    // (En red, solo el anfitrión: manda el cambio a los demás. Sin apuntarlo en deshacer.)
    if ((lamps.length || blowOut.length) && (!this.net.active || this.net.isHost)) this.bulk((p) => { for (const [x, y, z, i] of lamps) p(x, y, z, i); for (const [x, y, z, i] of blowOut) p(x, y, z, i); }, true);
    this.fireLevel = Math.min(1, fire);
    if (this.glows) this.glows.forEach((pts, k) => {
      const n = Math.min(1500, glowPos[k].length / 3);
      pts.geometry.attributes.position.array.set(glowPos[k].slice(0, n * 3));
      pts.geometry.attributes.color.array.set(glowCol[k].slice(0, n * 3));
      pts.geometry.attributes.position.needsUpdate = pts.geometry.attributes.color.needsUpdate = true;
      pts.geometry.setDrawRange(0, n);
    });
    this.ambient.endScan();
    this.steamNear = this.steamAtPlayer(steamers); // vapor que envuelve al jugador
    this.waterNoise = water + this.steamNear * 0.5; // cuánto se oye el agua de surtidores y cascadas cercanos
    // El texto de los carteles se oscurece de noche como los bloques.
    for (const [key, m] of this.signMeshes) {
      const x = key % w.sx, z = ((key - x) / w.sx) % w.sz, y = (key - x - z * w.sx) / (w.sx * w.sz);
      if (!m.userData.glow) m.userData.mat.color.setScalar(this.brightnessAt(x, y, z)); // los luminosos no
    }
    this.lavaNear = lava;
  }

  // Vapor: difusión real por las celdas de aire. En cada paso, cada celda se iguala un poco con sus vecinas abiertas, las
  // estufas añaden y todo se disipa algo. Así un agujero pequeño deja pasar poco porque tiene poca superficie, una puerta
  // más y un muro sin su hilada aún más; las estancias grandes quedan menos cargadas y tardan más en llenarse.
  // Se conserva entre llamadas: el vapor tarda en llegar y en irse. Devuelve cuánto hay donde está el jugador.
  steamAtPlayer(sources) {
    const w = this.world, eye = this.player.eye;
    const MAX_CELLS = 7000, STEPS = 16, D = 0.15, LOSS = 0.002;
    const old = this.steamField || new Map(), oldSmoke = this.smokeField || new Map();
    if (!sources.length && !old.size && !oldSmoke.size) { this.ambient.setHaze([], [], [], [], null, 0); return 0; }
    const ALL = [1, 1, 1], SHUT = [0, 0, 0], porous = new Map();
    // Cuánto deja pasar la celda en cada eje (0 = nada, 1 = aire libre).
    const pass = (x, y, z) => {
      const k = this.cellKey(x, y, z);
      let p = porous.get(k);
      if (p) return p;
      const id = w.get(x, y, z), d = BLOCKS[id];
      if (id === B.AIR) p = ALL;
      else if (d.liquid) p = SHUT;
      else if (/^(Hojas|Seto)/.test(d.name)) p = [0.3, 0.3, 0.3];                       // follaje: tupido, pero no cierra
      else if (/^Barrotes|^Reja|^Celosía/.test(d.name)) p = [0.6, 0.6, 0.6];             // se dibujan como una lámina, pero son huecos
      else if (d.shape === 'boxes') { const bx = w.shapeBoxes(x, y, z, id); p = bx && bx.length ? hollowOf(bx) : ALL; }
      else if (!d.solid && !d.opaque) p = ALL;                                           // plantas, antorchas...
      else p = SHUT;
      porous.set(k, p);
      return p;
    };
    const open = (x, y, z) => { const p = pass(x, y, z); return p[0] > 0 || p[1] > 0 || p[2] > 0; };
    // Lo que deja pasar el contacto entre dos celdas: el más estrecho de los dos manda.
    const gap = (x, y, z, d) => { const ax = d[0] ? 0 : d[1] ? 1 : 2; return Math.min(pass(x, y, z)[ax], pass(x + d[0], y + d[1], z + d[2])[ax]); };
    // Celdas en juego: el aire al alcance de las estufas y donde aún quede vapor.
    // left: pasos que le quedan al vapor desde esa celda. Al agotarse se pierde: así cada estufa tiene su alcance.
    const index = new Map(), xs = [], ys = [], zs = [], left = [], todo = [];
    const add = (x, y, z, r) => {
      const k = this.cellKey(x, y, z), i = index.get(k);
      if (i !== undefined) { if (r > left[i]) { left[i] = r; todo.push(i); } return; }
      index.set(k, xs.length); todo.push(xs.length); xs.push(x); ys.push(y); zs.push(z); left.push(r);
    };
    const inject = [];
    const on = sources.length > 0;
    for (const [sx, sy, sz, st] of sources.slice(0, 12)) if (open(sx, sy + 1, sz)) { add(sx, sy + 1, sz, st.reach); inject.push([index.get(this.cellKey(sx, sy + 1, sz)), st.input, !!st.smoke]); }
    // Lo que queda de antes sigue ahí y se va apagando; apagadas las estufas, puede extenderse un poco más.
    for (const m of [old, oldSmoke]) for (const k of m.keys()) { const x = k % w.sx, z = Math.floor(k / w.sx) % w.sz, y = Math.floor(k / (w.sx * w.sz)); if (open(x, y, z)) add(x, y, z, on ? 0 : 1); }
    for (let t = 0; t < todo.length && xs.length < MAX_CELLS; t++) {
      const i = todo[t];
      if (left[i] <= 0) continue;
      for (const d of DIRS6) { const nx = xs[i] + d[0], ny = ys[i] + d[1], nz = zs[i] + d[2]; if (w.inBounds(nx, ny, nz) && gap(xs[i], ys[i], zs[i], d) > 0) add(nx, ny, nz, left[i] - 1); }
    }
    // Vecindad y concentración de partida.
    const n = xs.length, near = new Int32Array(n * 6).fill(-1), through = new Float32Array(n * 6);
    let cur = new Float32Array(n), next = new Float32Array(n), sCur = new Float32Array(n), sNext = new Float32Array(n);
    const hasSmoke = oldSmoke.size > 0 || inject.some((q) => q[2]);
    for (let i = 0; i < n; i++) {
      cur[i] = old.get(this.cellKey(xs[i], ys[i], zs[i])) || 0;
      sCur[i] = oldSmoke.get(this.cellKey(xs[i], ys[i], zs[i])) || 0;
      for (let d = 0; d < 6; d++) {
        const dir = DIRS6[d], j = index.get(this.cellKey(xs[i] + dir[0], ys[i] + dir[1], zs[i] + dir[2]));
        if (j === undefined) continue;
        const g2 = gap(xs[i], ys[i], zs[i], dir);
        if (g2 > 0) { near[i * 6 + d] = j; through[i * 6 + d] = g2; }
      }
    }
    for (let t = 0; t < STEPS; t++) {
      for (let i = 0; i < n; i++) {
        let sum = 0, sSum = 0;
        for (let d = 0; d < 6; d++) {
          const j = near[i * 6 + d];
          if (j < 0) continue;
          sum += (cur[j] - cur[i]) * through[i * 6 + d];
          if (hasSmoke) sSum += (sCur[j] - sCur[i]) * through[i * 6 + d];
        }
        // Pasado su alcance el vapor se pierde: aquí se absorbe en vez de acumularse.
        const keep = on && left[i] <= 0 ? 0.7 : 1 - LOSS;
        next[i] = (cur[i] + D * sum) * keep;
        if (hasSmoke) sNext[i] = (sCur[i] + D * sSum) * keep;
      }
      for (const [i, amount, smoke] of inject) if (smoke) sNext[i] += amount; else next[i] += amount;
      let tmp = cur; cur = next; next = tmp;
      if (hasSmoke) { tmp = sCur; sCur = sNext; sNext = tmp; }
    }
    const field = new Map(), smokeField = new Map();
    for (let i = 0; i < n; i++) {
      if (cur[i] > 0.004) field.set(this.cellKey(xs[i], ys[i], zs[i]), cur[i]);
      if (sCur[i] > 0.004) smokeField.set(this.cellKey(xs[i], ys[i], zs[i]), sCur[i]);
    }
    this.steamField = field; this.smokeField = smokeField;
    this.ambient.setHaze(xs, ys, zs, cur, sCur, n);
    return field.get(this.cellKey(Math.floor(eye.x), Math.floor(eye.y), Math.floor(eye.z))) || 0;
  }

  updateEffects(dt) {
    if (!this.world) return;
    this.emitScanT -= dt;
    if (this.emitScanT <= 0) { this.emitScanT = 0.5; this.scanEmitters(); }
    const P = this.particles, on = CONFIG.graphics.particles;
    const sky = this.lightUniforms.uSkyLight.value.r;
    const flame = Particles.wholeTile(T_FLAME), smoke = Particles.wholeTile(T_SMOKE), spark = Particles.wholeTile(T_SPARK), drop = Particles.wholeTile(T_DROP);
    const gray = (k) => k * sky + 0.08;
    if (this.captureStill) P.clear();
    if (on && !this.captureStill) for (const e of this.emitters) {
      e.t -= dt;
      if (e.t > 0) continue;
      // La lista se rehace cada medio segundo: si el bloque ya no está (roto o cambiado), nada.
      if (BLOCKS[this.world.get(e.bx, e.by, e.bz)].emitter !== e.type) { e.t = 1e9; continue; }
      switch (e.type) {
        case 'torch':
        case 'candle':
          P.spawn({ x: e.x, y: e.y + 0.02, z: e.z, vy: 0.25, life: 0.35, size: e.type === 'torch' ? 0.13 : 0.08, uv: flame, r: 1, g: 1, b: 1, kind: 2 });
          if (Math.random() < 0.25) { const c = gray(0.45); P.spawn({ x: e.x, y: e.y + 0.1, z: e.z, vx: (Math.random() - 0.5) * 0.1, vy: 0.6, life: 1.4, size: 0.1, grow: 0.12, uv: smoke, r: c, g: c, b: c, kind: 1 }); }
          e.t = 0.18 + Math.random() * 0.2;
          break;
        case 'lava':
          if (Math.random() < 0.12) {
            P.spawn({ x: e.bx + Math.random(), y: e.by + 0.95, z: e.bz + Math.random(), vx: (Math.random() - 0.5) * 2, vy: 3 + Math.random() * 2, vz: (Math.random() - 0.5) * 2, life: 1.2, size: 0.09, grav: 10, uv: spark, r: 1, g: 1, b: 1, kind: 2 });
            if (Math.random() < 0.3) Sound.pop();
          }
          e.t = 1 + Math.random() * 2;
          break;
        case 'fire':
          for (let i = 0; i < 2; i++) P.spawn({ x: e.bx + 0.15 + Math.random() * 0.7, y: e.by + 0.1 + Math.random() * 0.4, z: e.bz + 0.15 + Math.random() * 0.7, vy: 0.8 + Math.random() * 0.6, life: 0.5, size: 0.25 + Math.random() * 0.15, uv: flame, r: 1, g: 1, b: 1, kind: 2 });
          if (Math.random() < 0.35) { const c = gray(0.3); P.spawn({ x: e.bx + 0.5, y: e.by + 0.9, z: e.bz + 0.5, vx: (Math.random() - 0.5) * 0.3, vy: 1.2, vz: (Math.random() - 0.5) * 0.3, life: 2.5, size: 0.3, grow: 0.35, uv: smoke, r: c, g: c, b: c, kind: 1 }); }
          e.t = 0.08 + Math.random() * 0.08;
          break;
        case 'fountain': {
          // Chorro hacia arriba que cae en arco alrededor del surtidor. Cada fuente dice con qué fuerza sale (jet), a qué altura
          // (jetY, en bloques; 0,3 si no) y cuánto se abre (jetSpread: lo más que se separa del centro; si no, 0,35 a 0,85).
          // jetLife: lo que dura cada gota (las de una fuente con su pila, lo que tardan en volver al agua). Si el bloque ha
          // bajado (sobre una losa: SETTLE), el chorro sale de más abajo.
          const id = this.world.get(e.bx, e.by, e.bz), d = BLOCKS[id], v = d.jet || 5, l = Math.max(0.35, this.brightnessAt(e.bx, e.by + 1, e.bz));
          const sb = this.world.shapeBoxes(e.bx, e.by, e.bz, id), dy = sb && sb[0] && d.boxes ? sb[0].b[1] - d.boxes[0].b[1] : 0;
          // jetDrops: cuántas gotas por tanda (0: el chorro va dibujado y aquí solo suena el agua).
          const y0 = (d.jetY !== undefined ? d.jetY : 0.3) + dy, n = d.jetDrops !== undefined ? d.jetDrops : d.jetSpread ? 2 : 5;
          for (let k = 0; k < n; k++) {
            const a = Math.random() * Math.PI * 2, s = d.jetSpread ? Math.random() * d.jetSpread : 0.35 + Math.random() * 0.5;
            P.spawn({ x: e.bx + 0.5, y: e.by + y0, z: e.bz + 0.5, vx: Math.cos(a) * s, vy: v * (0.9 + Math.random() * 0.15), vz: Math.sin(a) * s, life: d.jetLife || 3, size: d.jetSpread ? 0.08 + Math.random() * 0.04 : 0.16 + Math.random() * 0.08, grav: 9.8, uv: drop, r: l, g: l, b: l, kind: 4 });
          }
          // Salpicaduras donde caen los chorritos (splash: [x, z] en el bloque; splashY, la altura del agua): gotitas muy
          // pequeñas que saltan poco y duran poco, seguidas (una o dos en cada tanda), para que se vea el agua viva.
          // splashFn (el surtidor regulable): los sitios donde cae, [x, y, z] (y: la altura del agua o del suelo), según lo
          // que tenga alrededor.
          // (Dónde cae se recalcula cada medio segundo, o si cambia el surtidor: seguirle el chorro hasta el agua cuesta, y
          // esto se hace unas 30 veces por segundo por cada fuente cercana.)
          if (d.splashFn && (!e.splash || e.splashId !== id || performance.now() - e.splashAt > 500)) { e.splash = d.splashFn(this.world.getFn, e.bx, e.by, e.bz); e.splashAt = performance.now(); e.splashId = id; }
          const pts = d.splashFn ? e.splash : d.splash ? d.splash.map(([sx, sz]) => [sx, d.splashY, sz]) : null;
          if (pts) {
            for (const [sx, sy0, sz] of pts) {
              const sy = sy0 + dy;
              if (Math.random() < 0.55) continue;
              const a = Math.random() * Math.PI * 2, sp = 0.15 + Math.random() * 0.35;
              P.spawn({ x: e.bx + sx, y: e.by + sy + 0.01, z: e.bz + sz, vx: Math.cos(a) * sp, vy: 0.5 + Math.random() * 0.6, vz: Math.sin(a) * sp, life: 0.18 + Math.random() * 0.14, size: 0.035 + Math.random() * 0.03, grav: 9.8, uv: drop, r: l, g: l, b: l, kind: 4 });
            }
          }
          e.t = 0.03;
          break;
        }
        case 'steam': {
          // Vapor blanco que sube despacio y se extiende; lo para el techo.
          const l = Math.max(0.35, this.brightnessAt(e.bx, e.by + 1, e.bz)) * 0.95;
          for (let k = 0; k < 2; k++) P.spawn({ x: e.bx + 0.3 + Math.random() * 0.4, y: e.by + 0.9, z: e.bz + 0.3 + Math.random() * 0.4, vx: (Math.random() - 0.5) * 0.7, vy: 0.6 + Math.random() * 0.5, vz: (Math.random() - 0.5) * 0.7, life: 5 + Math.random() * 2, size: 0.5, grow: 0.5, uv: smoke, r: l, g: l, b: l, kind: 1 });
          e.t = BLOCKS[this.world.get(e.bx, e.by, e.bz)].steam.wait;
          break;
        }
        case 'incense': {
          const l = Math.max(0.3, this.brightnessAt(e.bx, e.by + 1, e.bz)) * 0.8;
          P.spawn({ x: e.bx + 0.5 + (Math.random() - 0.5) * 0.08, y: e.by + 0.6, z: e.bz + 0.5 + (Math.random() - 0.5) * 0.08, vx: (Math.random() - 0.5) * 0.08, vy: 0.4, vz: (Math.random() - 0.5) * 0.08, life: 3.5, size: 0.12, grow: 0.16, uv: smoke, r: l, g: l, b: l * 1.08, kind: 1 });
          e.t = 0.12;
          break;
        }
        case 'bubbler': {
          // Columna de burbujas si tiene agua encima (o está mojado por dentro).
          if (!isLiquidKind(this.world.get(e.bx, e.by + 1, e.bz), 'water') && !this.world.wetAt(e.bx, e.by, e.bz)) { e.t = 1; break; }
          this.bubbles(e.bx + 0.5, e.by + 0.35, e.bz + 0.5, 3, 0.4);
          e.t = 0.05 + Math.random() * 0.05;
          break;
        }
        case 'waterfall': {
          // Solo en el pie de la cascada: gotas que saltan y espuma.
          const below = this.world.get(e.bx, e.by - 1, e.bz);
          if (BLOCKS[below].emitter === 'waterfall') { e.t = 1e9; break; }
          const l = Math.max(0.35, this.brightnessAt(e.bx, e.by, e.bz)), stream = BLOCKS[this.world.get(e.bx, e.by, e.bz)].boxes[0].b[0] > 0.1;
          const r = stream ? 0.15 : 0.5;
          for (let k = 0; k < 2; k++) {
            const a = Math.random() * Math.PI * 2;
            P.spawn({ x: e.bx + 0.5 + (Math.random() - 0.5) * r * 2, y: e.by + 0.05, z: e.bz + 0.5 + (Math.random() - 0.5) * r * 2, vx: Math.cos(a) * 1.2, vy: 1.5 + Math.random() * 1.5, vz: Math.sin(a) * 1.2, life: 1.5, size: 0.14 + Math.random() * 0.08, grav: 9.8, uv: drop, r: l, g: l, b: l, kind: 4 });
          }
          // Neblina: nubecillas blancas que se levantan del pie y se deshacen (versión 12).
          if (!stream && Math.random() < 0.35) { const a = Math.random() * Math.PI * 2; P.spawn({ x: e.bx + 0.5 + Math.cos(a) * 0.4, y: e.by + 0.15, z: e.bz + 0.5 + Math.sin(a) * 0.4, vx: Math.cos(a) * 0.35, vy: 0.35, vz: Math.sin(a) * 0.35, life: 2.2, size: 0.45, grow: 0.5, drag: 0.4, uv: smoke, r: 0.95 * l, g: 0.97 * l, b: l, kind: 1 }); }
          e.t = 0.05;
          break;
        }
        case 'brazier': {
          // Brasero: llamas pequeñas desde las brasas (a 11,5 de 16), algo de humo por encima y alguna chispa.
          const top = e.by + 0.72;
          for (let i = 0; i < 2; i++) P.spawn({ x: e.bx + 0.3 + Math.random() * 0.4, y: top, z: e.bz + 0.3 + Math.random() * 0.4, vy: 0.9 + Math.random() * 0.5, life: 0.45, size: 0.26 + Math.random() * 0.1, uv: flame, r: 1, g: 1, b: 1, kind: 2 });
          if (Math.random() < 0.35) { const c = gray(0.6); P.spawn({ x: e.bx + 0.4 + Math.random() * 0.2, y: e.by + 1.3, z: e.bz + 0.4 + Math.random() * 0.2, vx: (Math.random() - 0.5) * 0.15, vy: 1.1, vz: (Math.random() - 0.5) * 0.15, life: 3, size: 0.35, grow: 0.3, uv: smoke, r: c, g: c, b: c, kind: 1 }); }
          if (Math.random() < 0.12) P.spawn({ x: e.bx + 0.5, y: top + 0.2, z: e.bz + 0.5, vx: (Math.random() - 0.5) * 0.8, vy: 1.8 + Math.random(), vz: (Math.random() - 0.5) * 0.8, life: 0.9, size: 0.07, grav: 2, uv: spark, r: 1, g: 1, b: 1, kind: 2 });
          e.t = 0.08 + Math.random() * 0.06;
          break;
        }
        case 'pyre': {
          // Pira: llamas grandes por toda la leña, una columna de humo alta (se ve de lejos, como la de una almenara) y chispas.
          for (let i = 0; i < 4; i++) P.spawn({ x: e.bx + 0.15 + Math.random() * 0.7, y: e.by + 0.4 + Math.random() * 0.3, z: e.bz + 0.15 + Math.random() * 0.7, vy: 1.3 + Math.random() * 0.8, life: 0.6, size: 0.42 + Math.random() * 0.18, uv: flame, r: 1, g: 1, b: 1, kind: 2 });
          if (Math.random() < 0.7) { const c = gray(0.55); P.spawn({ x: e.bx + 0.3 + Math.random() * 0.4, y: e.by + 1.7, z: e.bz + 0.3 + Math.random() * 0.4, vx: (Math.random() - 0.5) * 0.12, vy: 2 + Math.random() * 0.6, vz: (Math.random() - 0.5) * 0.12, life: 7 + Math.random() * 2, size: 0.7, grow: 0.4, drag: 0.04, uv: smoke, r: c, g: c, b: c, kind: 1 }); }
          if (Math.random() < 0.35) P.spawn({ x: e.bx + 0.3 + Math.random() * 0.4, y: e.by + 1, z: e.bz + 0.3 + Math.random() * 0.4, vx: (Math.random() - 0.5) * 1.2, vy: 2.5 + Math.random() * 1.5, vz: (Math.random() - 0.5) * 1.2, life: 1.2, size: 0.08, grav: 2, uv: spark, r: 1, g: 1, b: 1, kind: 2 });
          e.t = 0.06 + Math.random() * 0.05;
          break;
        }
        case 'dance': {
          // Fuente danzante (blocks-v12.js): un chorro en medio y cuatro alrededor, inclinados hacia fuera, que suben y
          // bajan a compás (desfasados).
          const t = performance.now() / 1000, l = Math.max(0.35, this.brightnessAt(e.bx, e.by + 1, e.bz));
          for (let k = 0; k < 5; k++) {
            const a = (k - 1) * Math.PI / 2, side = k > 0, v = (side ? 2.4 : 3.4) + (side ? 1.8 : 2.6) * (0.5 + 0.5 * Math.sin(t * 1.3 + k * 1.25));
            const ox = side ? Math.cos(a) * 0.3 : 0, oz = side ? Math.sin(a) * 0.3 : 0;
            for (let i = 0; i < 4; i++) P.spawn({ x: e.bx + 0.5 + ox, y: e.by + 0.3, z: e.bz + 0.5 + oz, vx: ox * 0.9 + (Math.random() - 0.5) * 0.08, vy: v * (0.95 + Math.random() * 0.08), vz: oz * 0.9 + (Math.random() - 0.5) * 0.08,
              life: 2, size: 0.13 + Math.random() * 0.05, grav: 9.8, uv: drop, r: l, g: l, b: l, kind: 4 });
          }
          e.t = 0.02;
          break;
        }
        case 'campfire': {
          // Columna de humo alta: hace de chimenea si se deja un hueco hacia arriba.
          const c = gray(0.55);
          P.spawn({ x: e.bx + 0.3 + Math.random() * 0.4, y: e.by + 0.5, z: e.bz + 0.3 + Math.random() * 0.4, vx: (Math.random() - 0.5) * 0.08, vy: 1.6 + Math.random() * 0.6, vz: (Math.random() - 0.5) * 0.08, life: 6 + Math.random() * 2, size: 0.45, grow: 0.25, drag: 0.05, uv: smoke, r: c, g: c, b: c, kind: 1 });
          if (Math.random() < 0.6) P.spawn({ x: e.bx + 0.3 + Math.random() * 0.4, y: e.by + 0.35, z: e.bz + 0.3 + Math.random() * 0.4, vy: 0.7, life: 0.45, size: 0.25, uv: flame, r: 1, g: 1, b: 1, kind: 2 });
          e.t = 0.12 + Math.random() * 0.1;
          break;
        }
      }
    }
    P.update(dt, this.world);

    // Sonido: ambiente de fuego, música, pasos y chapuzones.
    Sound.ambient('fire', this.fireLevel || 0);
    Sound.ambient('water', Math.min(0.5, (this.waterNoise || 0) * 0.08));
    // Lluvia: se oye menos bajo techo; la nieve no suena.
    {
      const pl0 = this.player.pos, ex = Math.floor(pl0.x), ez = Math.floor(pl0.z), ey = Math.floor(pl0.y + 1.6);
      const snowy = COLD_BIOMES.has(this.world.biomeAt(ex, ez)) || this.world.biomeAt(ex, ez) === BIOME.DESERT || this.weather.winter;
      const roof = this.world.openSky(ex, ey, ez) ? 1 : 0.35;
      Sound.ambient('rain', snowy ? 0 : this.weather.intensity * roof);
    }
    this.updateEcho();
    Sound.updateMusic();
    const pl = this.player;
    if (this.playing) {
      if (pl.onGround && !pl.flying) {
        this.stepAcc += pl.walkDist - this.lastWalk;
        if (this.stepAcc > (pl.sneaking ? 1.1 : 1.6)) {
          this.stepAcc = 0;
          Sound.block('step', pl.onIce ? 'glass' : soundMaterial(BLOCKS[this.world.get(Math.floor(pl.pos.x), Math.floor(pl.pos.y - 0.05), Math.floor(pl.pos.z))]));
        }
      }
      if (pl.inWater && !this.wasInWater && pl.vel.y < -1) { Sound.splash(-pl.vel.y / 16); this.bubbles(pl.pos.x, pl.pos.y + 0.4, pl.pos.z, 14, 0.9); }
    }
    this.lastWalk = pl.walkDist;
    this.wasInWater = pl.inWater;
  }

  // ---------- Agua y lava ----------

  // ¿Puede el líquido ocupar esta celda? (aire, plantas y adornos pequeños se los lleva la corriente)
  // Lo que hay en la celda para el agua y la lava: el líquido, el agua que hay dentro de una losa o
  // escalera, o el bloque. setFluid pone o quita líquido: en una pieza con forma solo cambia su agua.
  fluid(x, y, z) {
    const id = this.world.get(x, y, z);
    if (!WETTABLE[id]) return id;
    return this.world.wetAt(x, y, z) || id;
  }

  setFluid(x, y, z, id) {
    const w = this.world;
    if (!WETTABLE[w.get(x, y, z)]) return this.setBlock(x, y, z, id);
    const d = BLOCKS[id];
    if (id === B.AIR) return this.setWet(x, y, z, null);
    if (d.liquidKind === 'water') return this.setWet(x, y, z, d.liquidLevel);
    return this.setBlock(x, y, z, id); // otra cosa (roca, obsidiana...) sustituye a la pieza
  }

  // Las piezas de un reloj de torre (blocks-v12.js): las del mismo reloj que se tocan con la de (x, y, z).
  clockCells(x0, y0, z0, clock) {
    const w = this.world, seen = new Set(), q = [[x0, y0, z0]], list = [];
    while (q.length && list.length < 64) {
      const [x, y, z] = q.pop(), k = this.cellKey(x, y, z);
      if (seen.has(k) || !w.inBounds(x, y, z)) continue;
      seen.add(k);
      const d = BLOCKS[w.get(x, y, z)];
      if (d.towerClock !== clock || d.lightSwap === undefined) continue;
      list.push([x, y, z]);
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) q.push([x + dx, y + dy, z + dz]);
    }
    return list;
  }

  // ---------- Sentarse ----------
  // Cómo es el asiento de (x, y, z), por su forma: top, lo alto del asiento (la pieza que pasa por el centro); face, hacia
  // dónde se mira sentado (de espaldas al respaldo: lo que sube por encima del asiento, sin contar lo del centro; si no
  // tiene, -1: se sigue mirando hacia donde se miraba); blockTop, lo alto del bloque (para levantarse encima).
  seatInfo(x, y, z) {
    const w = this.world, bs = w.shapeBoxes(x, y, z, w.get(x, y, z)) || [];
    const covers = (b, m) => b[0] <= 0.5 + m && b[3] >= 0.5 - m && b[2] <= 0.5 + m && b[5] >= 0.5 - m;
    let top = 0, blockTop = 0, sx = 0, sz = 0, sw = 0;
    for (const { b } of bs) { if (covers(b, 0.12) && b[4] <= 1) top = Math.max(top, b[4]); blockTop = Math.max(blockTop, Math.min(1, b[4])); }
    if (!top) top = 0.5;
    for (const { b } of bs) {
      if (b[4] <= top + 0.15 || covers(b, 0)) continue;
      const a = (b[3] - b[0]) * (b[5] - b[2]) * (b[4] - b[1]);
      sx += a * ((b[0] + b[3]) / 2 - 0.5); sz += a * ((b[2] + b[5]) / 2 - 0.5); sw += a;
    }
    let face = -1;
    if (sw > 0 && Math.hypot(sx, sz) / sw > 0.08) { const bx = sx / sw, bz = sz / sw; face = Math.abs(bx) > Math.abs(bz) ? (bx > 0 ? 3 : 1) : (bz > 0 ? 0 : 2); }
    return { top, face, blockTop };
  }

  // Sentarse: los ojos, a 0,85 por encima del asiento; mirando de espaldas al respaldo. Se levanta al moverse, saltar o
  // agacharse (ver updateSeat), o si el asiento desaparece.
  sitOn(x, y, z) {
    const p = this.player, s = this.seatInfo(x, y, z);
    this.seat = { x, y, z, id: this.world.get(x, y, z), face: s.face, blockTop: s.blockTop, t: 0,
      pos: [x + 0.5, y + s.top + 0.85 - CONFIG.player.eyeHeight, z + 0.5] };
    p.pos.set(...this.seat.pos); p.vel.set(0, 0, 0); p.flying = false;
    if (s.face >= 0) { const [dx, dz] = DIR_XZ[s.face]; p.yaw = Math.atan2(-dx, -dz); }
    this.toast('Te has sentado: muévete o salta para levantarte');
  }

  updateSeat(dt, ctl) {
    const p = this.player, s = this.seat;
    s.t += dt;
    if (this.world.get(s.x, s.y, s.z) !== s.id || (s.t > 0.3 && (ctl.forward || ctl.back || ctl.left || ctl.right || ctl.jump || ctl.sneak))) { this.standUp(); return; }
    p.pos.set(...s.pos); p.vel.set(0, 0, 0); p.onGround = true;
  }

  // Levantarse: delante del asiento si hay sitio (y suelo); si no, encima.
  standUp() {
    const p = this.player, s = this.seat, w = this.world;
    this.seat = null;
    const free = (x, y, z) => !BLOCKS[w.get(x, y, z)].solid;
    if (s.face >= 0) {
      const [dx, dz] = DIR_XZ[s.face], fx = s.x + dx, fz = s.z + dz;
      if (free(fx, s.y, fz) && free(fx, s.y + 1, fz) && BLOCKS[w.get(fx, s.y - 1, fz)].solid) { p.pos.set(fx + 0.5, s.y, fz + 0.5); p.vel.set(0, 0, 0); return; }
    }
    p.pos.set(s.x + 0.5, s.y + (BLOCKS[w.get(s.x, s.y, s.z)].solid ? s.blockTop : 0) + 0.01, s.z + 0.5); p.vel.set(0, 0, 0);
  }

  // Piezas cuya forma depende de bloques más lejanos que los de al lado: al cambiar algo en (x0..x1, y, z0..z1), se
  // redibujan también aunque estén en otro trozo del mundo (chunk; si no, se quedaban como estaban hasta que algo
  // redibujara el suyo). y = -1: todo el alto (cambios grandes, que ya se redibujan por columnas enteras).
  // - Barandillas y bancos: miran hasta 2 bloques (también en diagonal, y uno arriba o abajo).
  // - Surtidores encendidos: su chorro cae donde haya agua o suelo, hasta ~7 bloques más allá y 16 más abajo (o más
  //   arriba, si están bajo el agua): se buscan en la lista de cosas vigiladas (fuegos, fuentes...) de cada trozo ya
  //   dibujado de alrededor (los que aún no lo están, ya saldrán bien al dibujarse). No la de las fuentes cercanas al
  //   jugador: un surtidor subido muy por encima o por debajo de él no está en ella.
  refreshFar(x0, y, z0, x1, z1) {
    const w = this.world;
    if (y >= 0) {
      let near = false;
      for (let dy = -2; dy <= 2 && !near; dy++) for (let z = z0 - 2; z <= z1 + 2 && !near; z++) for (let x = x0 - 2; x <= x1 + 2 && !near; x++) {
        if (FAR_SHAPE[w.get(x, y + dy, z)]) near = true;
      }
      if (near) this.chunks.markRange(x0 - 2, y - 2, z0 - 2, x1 + 2, y + 2, z1 + 2);
    }
    const CM = this.chunks, ylo = y >= 0 ? Math.max(0, y - 17) : 0, yhi = y >= 0 ? Math.min(w.sy - 1, y + 17) : w.sy - 1;
    const xlo = Math.max(0, x0 - 8), xhi = Math.min(w.sx - 1, x1 + 8), zlo = Math.max(0, z0 - 8), zhi = Math.min(w.sz - 1, z1 + 8);
    for (let cy = ylo >> 4; cy <= yhi >> 4; cy++) for (let cz = zlo >> 4; cz <= zhi >> 4; cz++) for (let cx = xlo >> 4; cx <= xhi >> 4; cx++) {
      const c = CM.chunks[CM.key(cx, cy, cz)];
      if (!c || !c.marks) continue;
      CM.forEachMark(c, (ex, ey, ez) => {
        if (ex < xlo || ex > xhi || ez < zlo || ez > zhi || ey < ylo || ey > yhi) return;
        if (BLOCKS[w.get(ex, ey, ez)].splashFn) CM.markBlock(ex, ey, ez);
      });
    }
  }

  // Pone o quita el agua de dentro de una pieza con forma, con sus consecuencias (mallas, agua de al lado, red).
  // Cuánto se oye un fuego (o el agua de una fuente) de la celda (x, y, z) a través de lo que hay entre él y los oídos: cada bloque macizo (entero y
  // opaco) que cruza la línea lo deja en un tercio. 1 si no hay nada en medio.
  fireMuffle(x, y, z) {
    const w = this.world, p = this.player.pos, ex = p.x, ey = p.y + CONFIG.player.eyeHeight, ez = p.z;
    const tx = x + 0.5, ty = y + 0.5, tz = z + 0.5, dist = Math.hypot(tx - ex, ty - ey, tz - ez), n = Math.ceil(dist / 0.4);
    let k = 1, last = -1;
    for (let i = 1; i < n; i++) {
      const t = i / n, cx = Math.floor(ex + (tx - ex) * t), cy = Math.floor(ey + (ty - ey) * t), cz = Math.floor(ez + (tz - ez) * t);
      if (cx === x && cy === y && cz === z) break;
      const key = (cy * w.sz + cz) * w.sx + cx;
      if (key === last) continue;
      last = key;
      const d = BLOCKS[w.get(cx, cy, cz)];
      if (d.opaque && d.shape === 'cube') { k *= 0.33; if (k < 0.05) return 0; }
    }
    return k;
  }

  // ---------- Pintura de las caras (blocks-v11.js; world.paint en world.js) ----------
  // Cara (índice de FACES, mesher.js) hacia la que mira la normal n de lo apuntado.
  faceOfNormal(n) { return n[0] > 0 ? 0 : n[0] < 0 ? 1 : n[1] > 0 ? 2 : n[1] < 0 ? 3 : n[2] > 0 ? 4 : 5; }

  // Anota en list la pintura que tiene la celda i (para deshacer): [cara, bloque de la pintura, ...].
  notePaint(i, list) {
    const w = this.world;
    for (let f = 0; f < 6; f++) { const p = w.paint.get(i * 6 + f); if (p) list.push(i * 6 + f, p); }
  }

  // ¿Lo que llevas en la mano trabaja con la capa de encima (las capas de desgaste y el cepillo) o con la pintura?
  paintIsDecal(def) { return def.scraper === 'decal' || !!(def.paint && def.paint.kind === 'decal'); }
  // La parte de lo pintado (valor de PV, blocks-v11.js) que mira lo de la mano: la capa, o la pintura con su giro.
  paintPart(def) { return this.paintIsDecal(def) ? (v) => PV.decal(v) : (v) => v % 262144; }

  // Lo que queda en una cara que tiene cur al usar en ella lo de la mano (id, def), o null si no cambia nada. Con una
  // pintura: la pone (sin tocar la capa de encima); si ya la tenía y rotate, la gira 90°. Con una capa: la pone encima.
  // La rasqueta y la palanqueta quitan la pintura de su tipo; el cepillo, la capa.
  paintNew(cur, id, def, rotate) {
    const p = PV.id(cur), r = PV.rot(cur), d = PV.decal(cur), sub = PV.sub(cur);
    if (this.paintIsDecal(def)) {
      if (def.scraper) return d ? PV.make(p, r, 0, sub) : null;
      return d === id ? null : PV.make(p, r, id, sub);
    }
    if (def.scraper) return p && PV.p(cur) && PV.p(cur).kind === def.scraper ? PV.make(0, 0, d) : null;
    if (p === id) return rotate && !def.paint.big ? PV.make(id, r + 1, d) : null;
    return PV.make(id, 0, d);
  }

  // Clic derecho con una pintura (pinta; otra vez, la gira 90°), una capa de desgaste (la pone encima), o la rasqueta,
  // la palanqueta o el cepillo (quitan lo suyo) en la cara apuntada. Agachado: toda la superficie seguida que tenga lo
  // mismo que esa cara.
  // Pone un motivo grande (n x n) entero con un clic: en uno de 3 x 3, la cara apuntada es el centro; en uno de 2 x 2, el
  // trozo de arriba a la izquierda. Las caras de alrededor que no se pueden pintar (hueco, bloque delante) se saltan. Otro
  // clic en otro sitio lo vuelve a poner centrado ahí. La capa de encima de cada cara se queda.
  // Versión 12: clic con el mismo motivo en la mano sobre uno ya puesto: cambia de tamaño (1 x 1 a 6 x 6, y vuelta a
  // empezar), en el mismo sitio. El tamaño elegido se recuerda para los siguientes de ese motivo (también agachado).
  bigN(id) { return (this.bigSizes && this.bigSizes[id]) || BLOCKS[id].paint.big; }
  paintBigAt(h, id, def, f) {
    const w = this.world, [U, V] = FACE_UV_AXES[f], nrm = FACES[f].dir, cur = w.paintAt(h.x, h.y, h.z, f);
    let n = this.bigN(id), start = null, clear = [];
    if (PV.id(cur) === id) {
      const reg = this.paintRegion(h.x, h.y, h.z, f, (v) => PV.id(v), id);
      if (reg.length <= 49) {
        const was = PV.bigN(PV.sub(cur)) || def.paint.big;
        n = (was % 6) + 1;
        this.bigSizes = this.bigSizes || {};
        this.bigSizes[id] = n;
        // (Centrado donde estaba: el centro de lo que ocupaba, en el plano de la cara.)
        const uv = reg.map(([x, y, z]) => { const d = [x - h.x, y - h.y, z - h.z]; return [d[0] * U[0] + d[1] * U[1] + d[2] * U[2], d[0] * V[0] + d[1] * V[1] + d[2] * V[2]]; });
        start = [0, 1].map((i) => Math.round((Math.min(...uv.map((q) => q[i])) + Math.max(...uv.map((q) => q[i]))) / 2 - (n - 1) / 2));
        clear = reg;
      }
    }
    if (!start) start = [-Math.floor((n - 1) / 2), -Math.floor((n - 1) / 2)];
    const all = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const du = start[0] + i, dv = start[1] + j;
      all.push([h.x + U[0] * du + V[0] * dv, h.y + U[1] * du + V[1] * dv, h.z + U[2] * du + V[2] * dv]);
    }
    const subs = bigSubs(all, f, n), out = new Map();
    // (Lo que ocupaba antes, sin el motivo; lo nuevo, encima. La capa de encima de cada cara se queda.)
    for (const [x, y, z] of clear) { const d = PV.decal(w.paintAt(x, y, z, f)); out.set(x + ',' + y + ',' + z, [x, y, z, f, d ? PV.make(0, 0, d) : 0]); }
    let fit = 0;
    all.forEach(([x, y, z], k) => {
      if (!w.inBounds(x, y, z) || !canPaint(w.get(x, y, z))) return;
      const front = BLOCKS[w.get(x + nrm[0], y + nrm[1], z + nrm[2])];
      if (front.opaque && front.shape === 'cube') return;
      fit++;
      out.set(x + ',' + y + ',' + z, [x, y, z, f, PV.make(id, 0, PV.decal(w.paintAt(x, y, z, f)), PV.bigCode(subs[k], n))]);
    });
    const c = this.applyPaint([...out.values()]);
    if (!c) return;
    Sound.block('place', 'cloth');
    if (clear.length) this.toast(BLOCKS[id].name + ': ' + n + ' × ' + n + (fit < n * n ? ' (caben ' + fit + ' de sus ' + n * n + ' trozos)' : ''));
    else if (fit < n * n) this.toast(BLOCKS[id].name + ': caben ' + fit + ' de sus ' + n * n + ' trozos aquí');
  }

  paintFace(h, id, def) {
    const w = this.world, f = this.faceOfNormal(h.n), decal = this.paintIsDecal(def);
    if (!canPaint(h.id)) { this.toast('Esto no se puede pintar'); return; }
    if (BLOCKS[h.id].partPaint) { this.paintByParts(h, id, def); return; }
    if (BLOCKS[h.id].domeAt) { this.paintDome(h, id, def, f); return; }
    if (BLOCKS[h.id].chamferSides && BLOCKS[h.id].chamferSides.some((g) => g.includes(f))) { this.paintChamfer(h, id, def, f); return; }
    const cur = w.paintAt(h.x, h.y, h.z, f);
    if (def.scraper) {
      if (decal ? !PV.decal(cur) : !PV.id(cur)) { this.toast(decal ? 'Aquí no hay ninguna capa que quitar' : 'Aquí no hay nada que quitar'); return; }
      const k = !decal && PV.p(cur) ? PV.p(cur).kind : null;
      if (k && k !== def.scraper) { this.toast(k === 'floor' ? 'Los suelos se quitan con la palanqueta' : 'Eso se quita con la rasqueta'); return; }
    }
    // Motivo grande con un clic: el motivo entero, centrado en la cara apuntada (agachado, rellena toda la superficie).
    if (def.paint && def.paint.big && !this.player.sneaking) { this.paintBigAt(h, id, def, f); return; }
    if (this.paintNew(cur, id, def, true) === null) return;
    const { cells, list } = this.facePlan(h, id, def, f, this.player.sneaking);
    const n = this.applyPaint(list);
    if (!n) return;
    Sound.block('place', def.scraper ? 'metal' : 'cloth');
    const turned = !def.scraper && !decal && PV.id(cur) === id;
    if (turned) this.toast('Girado 90°' + (n > 1 ? ' (' + n + ' caras)' : '') + this.fullNote(cells));
    else if (n > 1) this.toast((def.scraper ? 'Quitado de ' : decal ? 'Puesto en ' : 'Pintadas ') + n + ' caras' + this.fullNote(cells));
  }

  // Lo que cambiaría un clic (sin cambiar nada: también es para la vista previa): cells, las celdas; list, lo de applyPaint.
  // Agachado (sneak), según la opción paintSameMaterial, no pasa a otro material. Las herramientas de quitar, siempre pasan.
  facePlan(h, id, def, f, sneak) {
    const w = this.world, part = this.paintPart(def), list = [];
    const cells = sneak ? this.paintRegion(h.x, h.y, h.z, f, part, part(w.paintAt(h.x, h.y, h.z, f)), paintSameMaterial(def) ? h.id : -1) : [[h.x, h.y, h.z]];
    for (const [x, y, z] of cells) { const v = this.paintNew(w.paintAt(x, y, z, f), id, def, true); if (v !== null) list.push([x, y, z, f, v]); }
    if (cells.length > 1) this.centerBig(list, def);
    return { cells, list };
  }

  // Lo que se añade al aviso si se ha llegado al máximo de una vez (cells.full).
  fullNote(cells) { return cells.full ? ' (el máximo de una vez: haz clic donde falte para seguir)' : ''; }

  // Vista previa (con Mayús o Ctrl y algo de pintar o de quitar en la mano): resalta lo que cambiaría el clic y dice cuántas
  // caras son. Se rehace al apuntar a otra cara y, por si cambia el mundo, cada medio segundo.
  updatePaintPreview() {
    const P = this.paintPrev, h = this.target, id = this.hotbar[this.slot], def = BLOCKS[id];
    const sneak = this.player.sneaking || !!(this.keys.ControlLeft || this.keys.ControlRight);
    const on = !!(sneak && CONFIG.building.paintPreview && this.playing && !this.captureMode && !this.viewMode && !this.siege.on && !this.tools.mode && !this.stamp
      && h && h.n && def && (def.paint || def.scraper) && canPaint(h.id));
    const now = performance.now();
    if (on) {
      const f = this.faceOfNormal(h.n), b = BLOCKS[h.id];
      // (En lo que se pinta por partes, además, la parte apuntada.)
      const p = b.partPaint ? this.partUnderCursor(h) : -1, bx = p >= 0 ? this.boxUnderCursor(h) : null;
      const key = [h.x, h.y, h.z, h.id, f, id, p, bx && bx.inner ? (bx.inner >> this.boxFace) & 1 : 0, CONFIG.building.paintSameMaterial].join();
      if ((key !== P.key && now - P.at > 60) || now - P.at > 500) { P.key = key; P.at = now; this.buildPaintPreview(h, id, def, f, p); }
    } else P.key = '';
    const show = on && P.key !== '' && P.text !== '';
    P.mesh.visible = show;
    $('paintInfo').classList.toggle('hidden', !show);
    if (show && $('paintInfo').textContent !== P.text) $('paintInfo').textContent = P.text;
  }

  buildPaintPreview(h, id, def, f, p) {
    const P = this.paintPrev, w = this.world, b = BLOCKS[h.id];
    let plan = null;
    if (p >= 0) plan = this.paintIsDecal(def) || (p >= 4 && !def.scraper && !b.sculptParts) ? null : this.partsPlan(h, id, def, p, true);
    else if (b.domeAt) plan = this.domePlan(h, id, def, f, true);
    else if (b.chamferSides && b.chamferSides.some((g) => g.includes(f))) plan = this.chamferPlan(h, id, def, f, true);
    else if (this.paintNew(w.paintAt(h.x, h.y, h.z, f), id, def, true) !== null) plan = this.facePlan(h, id, def, f, true);
    P.mesh.geometry.dispose();
    P.mesh.geometry = new THREE.BufferGeometry();
    P.text = '';
    if (!plan || !plan.list.length) return;
    // Cada cara, en las cajas de su pieza (la losa, a media altura...), un pelo por fuera. (Tope: por si son piezas muy finas.)
    const v = [], MAX = 60000 * 18, E = 0.006;
    for (const [x, y, z, g] of plan.list) {
      if (v.length >= MAX) break;
      for (const box of w.shapeBoxes(x, y, z, w.get(x, y, z)) || [{ b: [0, 0, 0, 1, 1, 1] }]) {
        if (p >= 0 && (PART_TILE.get(box.t) || 0) !== p) continue;
        for (let k = 0; k < 6; k++) {
          if (p >= 0 ? p < 4 && !!((box.inner || 0) >> k & 1) !== plan.inner : k !== g) continue;
          const F = FACES[k], c = F.corners.map((q) => [0, 1, 2].map((a) => [x - h.x, y - h.y, z - h.z][a] + box.b[a + 3 * q[a]] + F.dir[a] * E));
          for (const j of [0, 1, 2, 0, 2, 3]) v.push(c[j][0], c[j][1], c[j][2]);
        }
      }
    }
    P.mesh.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3));
    P.mesh.position.set(h.x, h.y, h.z);
    P.mesh.material.color.setHex(def.scraper ? 0xff5040 : 0xffd000);
    const n = plan.list.length, what = p >= 0 ? 'pieza' : 'cara';
    P.text = n + ' ' + what + (n > 1 ? 's' : '') + (plan.cells.full ? ' (el máximo de una vez)' : '');
  }

  // Cúpulas (blocks-v11.js): su superficie son escalones finos que miran a muchos lados, así que se pinta (o se quita) la
  // pieza entera por fuera o por dentro, según de qué lado sea la cara apuntada (domeSide); agachado, toda la cúpula (las
  // piezas de cúpula que se tocan, también en diagonal). Los motivos grandes, como una pintura más.
  // La caja de la pieza de (h.x, h.y, h.z) que hay bajo la mira (la más cercana que corta el rayo de la vista), o null.
  boxUnderCursor(h) {
    const cam = this.camera, o = cam.position, d = new THREE.Vector3();
    cam.getWorldDirection(d);
    let best = null, bt = Infinity;
    for (const bx of this.world.shapeBoxes(h.x, h.y, h.z, h.id) || BLOCKS[h.id].boxes || []) {
      const b = bx.b, lo = [h.x + b[0], h.y + b[1], h.z + b[2]], hi = [h.x + b[3], h.y + b[4], h.z + b[5]], O = [o.x, o.y, o.z], D = [d.x, d.y, d.z];
      let t0 = -Infinity, t1 = Infinity, ax = 0;
      for (let a = 0; a < 3; a++) {
        if (Math.abs(D[a]) < 1e-9) { if (O[a] < lo[a] || O[a] > hi[a]) { t0 = Infinity; break; } continue; }
        let ta = (lo[a] - O[a]) / D[a], tb = (hi[a] - O[a]) / D[a];
        if (ta > tb) [ta, tb] = [tb, ta];
        if (ta > t0) { t0 = ta; ax = a; }
        t1 = Math.min(t1, tb);
      }
      // (Casi a la vez, mejor lo macizo que el cristal: el parteluz va en el mismo plano que la cristalera.)
      const glassy = (q) => q && q.t !== undefined && NOPAINT_TILES.has(q.t);
      if (t0 <= t1 && t1 > 0 && (t0 < bt - 0.02 || (t0 < bt + 0.02 && glassy(best) && !glassy(bx)))) { bt = Math.min(bt, t0); best = bx; this.boxFace = [D[ax] > 0 ? 1 : 0, D[ax] > 0 ? 3 : 2, D[ax] > 0 ? 5 : 4][ax]; }
    }
    return best;
  }

  // La parte (blocks-v12.js, PART_TILE) bajo la mira en un balcón o mirador: 0 si no se sabe.
  partUnderCursor(h) { const b = this.boxUnderCursor(h); const p = b && b.t !== undefined ? PART_TILE.get(b.t) : undefined; return p === undefined ? 0 : p; }

  // Las celdas del balcón o mirador de (h.x, h.y, h.z): la suya o (all) todas las de su grupo que se tocan.
  partCells(h, all) {
    const w = this.world, grp = BLOCKS[h.id].paintGroup, cells = [], seen = new Set(), q = [[h.x, h.y, h.z]], max = all ? Math.floor(PAINT_FILL_MAX / 6) : 1;
    for (let i = 0; i < q.length; i++) {
      const [x, y, z] = q[i], k = this.cellKey(x, y, z);
      if (seen.has(k) || !w.inBounds(x, y, z) || BLOCKS[w.get(x, y, z)].paintGroup !== grp) continue;
      if (cells.length >= max) { cells.full = all; break; }
      seen.add(k); cells.push([x, y, z]);
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) q.push([x + dx, y + dy, z + dz]);
    }
    return cells;
  }

  // Pintar un balcón o mirador por partes: la parte donde se hace clic (agachado, en todo el balcón seguido).
  // Por dentro y por fuera, aparte: según la cara apuntada (box.inner, blocks-v12.js), la pintura de dentro (en el sitio de
  // la capa) o la de fuera. (Capas de desgaste, aquí no.)
  paintByParts(h, id, def) {
    const p = this.partUnderCursor(h), sculpt = BLOCKS[h.id].sculptParts;
    if (p >= 4 && !def.scraper && !sculpt) { this.toast('El cristal se tiñe con un cristal de color en la mano (clic derecho); con cristal sin color, transparente'); return; }
    if (this.paintIsDecal(def)) { this.toast('En balcones y miradores no se ponen capas de desgaste'); return; }
    const { list, inner, cells } = this.partsPlan(h, id, def, p, this.player.sneaking);
    const n = this.applyPaint(list);
    if (!n) { if (def.scraper) this.toast('Aquí no hay nada que quitar'); return; }
    Sound.block('place', def.scraper ? 'metal' : 'cloth');
    const names = ['la carpintería', 'las molduras, remates y jambas', 'la piedra', 'el tejado', 'el cristal', 'la vidriera'];
    // (Esculturas, blocks-v12.js: el nombre de cada parte, el suyo.)
    if (sculpt) { this.toast((def.scraper ? 'Quitado: ' : 'Pintado: ') + (sculpt[p] || 'esta parte') + (this.player.sneaking ? ' de toda la escultura' + this.fullNote(cells) : ' de esta pieza (agachado, de toda la escultura)')); return; }
    this.toast((def.scraper ? 'Quitado: ' : 'Pintado: ') + names[p] + (p < 4 ? (inner ? ' por dentro' : ' por fuera') : '') + (this.player.sneaking ? ' de todo el balcón' + this.fullNote(cells) : ' de esta pieza (agachado, de todo el balcón)'));
  }
  // Lo que cambiaría (como facePlan) en la parte p; inner: por dentro.
  partsPlan(h, id, def, p, sneak) {
    const w = this.world, bx = this.boxUnderCursor(h), inner = p < 4 && !!(bx && bx.inner && (bx.inner >> this.boxFace) & 1);
    const innerNew = (cur) => {
      const di = PV.decal(cur), P = di && di !== INNER_NONE ? PV.p(di) : null;
      if (def.scraper) { const has = P || (!di && PV.p(cur)); return has && (P || PV.p(cur)).kind === def.scraper ? PV.make(PV.id(cur), PV.rot(cur), INNER_NONE, PV.sub(cur)) : null; }
      return di === id ? null : PV.make(PV.id(cur), PV.rot(cur), id, PV.sub(cur));
    };
    const list = [], cells = this.partCells(h, sneak);
    for (const [x, y, z] of cells) { const cur = w.paintAt(x, y, z, p);
      let v = inner ? innerNew(cur) : this.paintNew(cur, id, def, false);
      // Lo de fuera no cambia lo de dentro: si dentro iba como fuera, se queda con lo que tenía (o sin pintar).
      if (v !== null && !inner && p < 4 && !PV.decal(v)) v = PV.make(PV.id(v), PV.rot(v), PV.id(cur) && PV.p(cur) ? PV.id(cur) : INNER_NONE, PV.sub(v));
      if (v !== null) list.push([x, y, z, p, v]);
    }
    return { cells, list, inner };
  }

  domePlan(h, id, def, f, sneak) {
    const w = this.world, side = domeSide(h.id, f, w.shape.get(this.cellKey(h.x, h.y, h.z))), cells = [], seen = new Set(), q = [[h.x, h.y, h.z]];
    const max = sneak ? Math.floor(PAINT_FILL_MAX / 3) : 1;
    // Agachado: en las cúpulas (y demás piezas con forma aparte), todas las piezas que se tocan; en lo demás que se pinta
    // así (columnas, linternas: blocks-v12.js), solo los bloques iguales (la columna apilada, no la cúpula de al lado).
    // (paintGroup: piezas distintas que van juntas, como el cuerpo y la parte alta del balcón cerrado: blocks-v12.js)
    const carrier = !!BLOCKS[h.id].shapeCarrier, grp = BLOCKS[h.id].paintGroup;
    const same = (id) => (carrier ? BLOCKS[id].shapeCarrier && BLOCKS[id].domeAt : id === h.id || (!!grp && BLOCKS[id].paintGroup === grp));
    for (let i = 0; i < q.length; i++) {
      const [x, y, z] = q[i], k = this.cellKey(x, y, z);
      if (seen.has(k) || !w.inBounds(x, y, z) || !same(w.get(x, y, z))) continue;
      if (cells.length >= max) { cells.full = sneak; break; }
      seen.add(k);
      cells.push([x, y, z]);
      for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (dx || dy || dz) q.push([x + dx, y + dy, z + dz]);
    }
    const list = [];
    for (const [x, y, z] of cells) {
      const pid = w.get(x, y, z), code = w.shape.get(this.cellKey(x, y, z));
      for (let g = 0; g < 6; g++) {
        if (domeSide(pid, g, code) !== side) continue;
        const v = this.paintNew(w.paintAt(x, y, z, g), id, def, false);
        if (v !== null) list.push([x, y, z, g, v]);
      }
    }
    return { cells, list, side };
  }
  paintDome(h, id, def, f) {
    const { cells, list, side } = this.domePlan(h, id, def, f, this.player.sneaking);
    const n = this.applyPaint(list);
    if (!n) { if (def.scraper) this.toast('Aquí no hay nada que quitar'); return; }
    Sound.block('place', def.scraper ? 'metal' : 'cloth');
    const where = side === 'out' ? 'por fuera' : 'por dentro';
    this.toast((def.scraper ? 'Quitado ' : 'Pintado ') + where + (cells.length > 1 ? (cells.full ? ': ' + cells.length + ' piezas' + this.fullNote(cells) : ': la cúpula entera (' + cells.length + ' piezas)') : ': esta pieza (agachado, la cúpula entera)'));
  }

  // Piezas en chaflán (blocks-v11.js): la cara en diagonal son escalones finos que miran a dos lados; se pintan los dos.
  // Agachado, toda la diagonal seguida (las piezas en chaflán que se tocan con una cara en diagonal hacia el mismo lado).
  chamferPlan(h, id, def, f, sneak) {
    const w = this.world, grp = (bid) => (BLOCKS[bid].chamferSides || []).find((g) => g.includes(f));
    const g0 = grp(h.id), cells = [], seen = new Set(), q = [[h.x, h.y, h.z]];
    const max = sneak ? Math.floor(PAINT_FILL_MAX / 2) : 1;
    for (let i = 0; i < q.length; i++) {
      const [x, y, z] = q[i], k = this.cellKey(x, y, z);
      if (seen.has(k) || !w.inBounds(x, y, z)) continue;
      seen.add(k);
      const g = grp(w.get(x, y, z));
      if (!g || g.join() !== g0.join()) continue;
      if (cells.length >= max) { cells.full = sneak; break; }
      cells.push([x, y, z]);
      for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (dx || dy || dz) q.push([x + dx, y + dy, z + dz]);
    }
    const list = [];
    for (const [x, y, z] of cells) for (const g of g0) { const v = this.paintNew(w.paintAt(x, y, z, g), id, def, false); if (v !== null) list.push([x, y, z, g, v]); }
    return { cells, list };
  }
  paintChamfer(h, id, def, f) {
    const { cells, list } = this.chamferPlan(h, id, def, f, this.player.sneaking);
    const n = this.applyPaint(list);
    if (!n) { if (def.scraper) this.toast('Aquí no hay nada que quitar'); return; }
    Sound.block('place', def.scraper ? 'metal' : 'cloth');
    if (cells.length > 1) this.toast((def.scraper ? 'Quitado de ' : 'Pintadas ') + cells.length + ' piezas en chaflán' + this.fullNote(cells));
  }

  // Motivo grande pintado de una vez en varias caras (agachado o con L): cada una guarda su trozo, con el dibujo centrado
  // en lo pintado (bigSubs, blocks-v11.js). list: [[x, y, z, cara, valor], ...], todas de la misma cara.
  centerBig(list, def) {
    if (!def.paint || !def.paint.big || !list.length) return;
    const id = PV.id(list[0][4]), n = this.bigN(id);
    const subs = bigSubs(list.map((q) => q.slice(0, 3)), list[0][3], n);
    list.forEach((q, i) => { q[4] = PV.make(PV.id(q[4]), 0, PV.decal(q[4]), PV.bigCode(subs[i], n)); });
  }

  // Herramientas de construcción (L con una pintura, capa o herramienta de quitar en la mano): lo mismo en todas las caras
  // de la selección que miran hacia ti (hacia donde miras, al revés) y se ven. Sin girar: pinta, pone o quita.
  paintSelection(s, id, def) {
    const w = this.world, d = this.lastDir, v = [d.x, d.y, d.z], ax = v.map(Math.abs), a = ax.indexOf(Math.max(...ax));
    const n = [0, 0, 0];
    n[a] = v[a] > 0 ? -1 : 1;
    const f = this.faceOfNormal(n), list = [];
    // Solo el mismo material (la misma opción que agachado): el del bloque apuntado, si está en la selección.
    const t = this.target, only = paintSameMaterial(def), at = only && t && t.x >= s.x0 && t.x <= s.x1 && t.y >= s.y0 && t.y <= s.y1 && t.z >= s.z0 && t.z <= s.z1 ? t.id : -1;
    for (let y = s.y0; y <= s.y1; y++) for (let z = s.z0; z <= s.z1; z++) for (let x = s.x0; x <= s.x1; x++) {
      if (!canPaint(w.get(x, y, z)) || (at >= 0 && !sameMaterial(w.get(x, y, z), at))) continue;
      const front = BLOCKS[w.get(x + n[0], y + n[1], z + n[2])];
      if (front.opaque && front.shape === 'cube') continue;
      const nv = this.paintNew(w.paintAt(x, y, z, f), id, def, false);
      if (nv !== null) list.push([x, y, z, f, nv]);
    }
    this.centerBig(list, def);
    const c = this.applyPaint(list);
    if (c) Sound.block('place', def.scraper ? 'metal' : 'cloth');
    this.toast(c ? (def.scraper ? 'Quitado de ' : 'Pintadas ') + c + ' caras (las que miran hacia ti' + (at >= 0 ? ', de ' + BLOCKS[at].name.toLowerCase() : only ? ', de cualquier material: apunta a uno de la selección para pintar solo ese' : '') + ')' : 'En la selección no hay caras que miren hacia ti para eso');
  }

  // Caras seguidas, en el plano de la cara f, que se ven (delante no hay un bloque entero) y en las que part(lo pintado)
  // vale match (la pintura con su giro, o la capa; 0: sin nada). Como el bote de pintura de un programa de dibujo; como mucho PAINT_FILL_MAX.
  // En las escaleras sigue los peldaños: de una escalera pasa también a otra que esté un bloque más adelante o más atrás
  // (en la dirección de la cara), así se pintan todas las huellas, o todas las tabicas, de un tramo.
  // only: solo los bloques del mismo material que ese (sameMaterial, blocks-v11.js); -1, cualquiera. Se extiende por igual
  // hacia todos los lados desde la cara apuntada; si no cabe todo, sale con full = true.
  paintRegion(x0, y0, z0, f, part, match, only = -1, max = PAINT_FILL_MAX) {
    const w = this.world, n = FACES[f].dir, axes = [0, 1, 2].filter((a) => !n[a]);
    // Empezando en una escalera solo se pasa a escaleras, y empezando en otra cosa, no se entra en ellas (si no, se
    // pintaría también la cara de arriba de la piedra que hay bajo cada peldaño, que no se ve).
    const onStairs = isStairLike(w.get(x0, y0, z0));
    const out = [], seen = new Set(), q = [[x0, y0, z0, false]];
    for (let i = 0; i < q.length; i++) {
      const [x, y, z, step] = q[i];
      if (!w.inBounds(x, y, z)) continue;
      const k = (y * w.sz + z) * w.sx + x;
      if (seen.has(k) || isStairLike(w.data[k]) !== onStairs || (step && !onStairs)) continue;
      seen.add(k);
      if (!canPaint(w.data[k]) || part(w.paintAt(x, y, z, f)) !== match || (only >= 0 && !sameMaterial(w.data[k], only))) continue;
      const front = BLOCKS[w.get(x + n[0], y + n[1], z + n[2])];
      if (front.opaque && front.shape === 'cube') continue;
      if (out.length >= max) { out.full = true; break; }
      out.push([x, y, z]);
      const stair = isStairLike(w.data[k]);
      for (const a of axes) for (const s of [-1, 1]) for (const m of stair ? [0, -1, 1] : [0]) {
        const d = [x, y, z];
        d[a] += s;
        if (m) { d[0] += n[0] * m; d[1] += n[1] * m; d[2] += n[2] * m; }
        q.push([d[0], d[1], d[2], m !== 0]);
      }
    }
    return out;
  }

  // Cambia la pintura de varias caras: list = [[x, y, z, cara, bloque de la pintura o 0], ...]. Se puede deshacer y se
  // manda a los demás jugadores. Devuelve cuántas caras cambian.
  applyPaint(list, undo = true) {
    this.paintPrev.key = '';   // (la vista previa se rehace)
    const w = this.world, old = [], sent = [];
    if (undo && this.survival.on) { const hand = this.hotbar[this.slot]; if (hand && BLOCKS[hand].paint && !this.bag.paint(hand, list.filter(([x, y, z, f, p]) => p && w.paintAt(x, y, z, f) !== p).length)) return 0; }
    for (const [x, y, z, f, p] of list) {
      const before = w.paintAt(x, y, z, f);
      if (!w.setPaint(x, y, z, f, p)) continue;
      const k = ((y * w.sz + z) * w.sx + x) * 6 + f;
      old.push(k, before); sent.push(k, p);
      this.chunks.markBlock(x, y, z);
    }
    if (!old.length) return 0;
    if (undo && CONFIG.building.undoSteps > 0) {
      this.pushUndo({ idx: new Int32Array(0), old: new Uint16Array(0), paint: old });
    }
    if (this.net.active && !this.net.applying) this.net.queue({ t: 'pt', l: sent });
    return old.length / 2;
  }

  // Lo mismo con [cara, bloque, cara, bloque...] (deshacer y lo que llega de los demás jugadores). Sin anotarlo para deshacer.
  applyPaintKeys(l) {
    const w = this.world, layer = w.sx * w.sz, list = [];
    for (let j = 0; j + 1 < l.length; j += 2) {
      const k = l[j], i = Math.floor(k / 6), x = i % w.sx, z = Math.floor(i / w.sx) % w.sz, y = Math.floor(i / layer);
      if (w.inBounds(x, y, z)) list.push([x, y, z, k % 6, l[j + 1] || 0]);
    }
    return this.applyPaint(list, false);
  }

  setWet(x, y, z, level) {
    const w = this.world;
    if (!w.setWet(x, y, z, level)) return false;
    this.chunks.markRange(x - 2, y - 2, z - 2, x + 2, y + 2, z + 2);
    this.refreshFar(x, y, z, x, z);
    this.notify(x, y, z);
    if (this.net.active) this.net.queue({ t: 'w', x, y, z, l: level === null || level === undefined ? -1 : level });
    return true;
  }

  // ¿Puede el líquido ocupar esta celda? (aire, plantas y adornos pequeños se los lleva la corriente;
  // el agua además entra en las losas, escaleras... sin quitarlas)
  liquidCanEnter(t, kind) {
    const d = BLOCKS[t];
    if (kind === 'water' && WETTABLE[t]) return true;
    return t === B.AIR || d.plant || (t >= B.TORCH && t < B.TORCH + 5) || (t >= B.CARPET0 && t < B.CARPET0 + 16);
  }

  // Encuentro de agua y lava en la celda (x, y, z), que contiene el líquido "t".
  liquidMeet(kind, x, y, z, t) {
    const td = BLOCKS[t];
    if (kind === 'water') this.setBlock(x, y, z, td.liquidLevel === 0 ? B.OBSIDIAN : B.COBBLE);
    else this.setBlock(x, y, z, B.STONE);
  }

  // Clásico: se extiende sin límite creando bloques de origen.
  liquidTickClassic(x, y, z, def) {
    const w = this.world, kind = def.liquidKind, src = liquidId(kind, 0);
    for (const d of [[0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) {
      const tx = x + d[0], ty = y + d[1], tz = z + d[2];
      if (!w.inBounds(tx, ty, tz) || !w.flowPasses(x, y, z, d[0], d[1], d[2])) continue;
      const t = this.fluid(tx, ty, tz), td = BLOCKS[t];
      if (td.liquid && td.liquidKind !== kind) { this.liquidMeet(kind, tx, ty, tz, t); continue; }
      if (this.liquidCanEnter(t, kind) && !(kind === 'water' && this.nearSponge(tx, ty, tz))) this.setFluid(tx, ty, tz, src);
    }
  }

  // Nivel que debería tener una celda de líquido corriendo según lo que la alimenta (null = se seca).
  liquidWanted(x, y, z, kind, max) {
    const w = this.world;
    if (isLiquidKind(this.fluid(x, y + 1, z), kind) && w.flowPasses(x, y + 1, z, 0, -1, 0)) return 1; // cae desde arriba
    let best = Infinity;
    for (const [dx, dz] of DIR_XZ) {
      const n = this.fluid(x + dx, y, z + dz), nd = BLOCKS[n];
      if (nd.liquidKind !== kind || !w.flowPasses(x + dx, y, z + dz, -dx, 0, -dz)) continue;
      // Un vecino solo alimenta hacia los lados si es origen o corre sobre suelo firme.
      if (nd.liquidLevel === 0 || BLOCKS[this.fluid(x + dx, y - 1, z + dz)].solid) best = Math.min(best, nd.liquidLevel + 1);
    }
    return best <= max ? best : null;
  }

  // Moderno: avanza un número limitado de bloques desde su origen y se retira si lo quitas.
  liquidTickModern(x, y, z, def) {
    const w = this.world, kind = def.liquidKind;
    const max = kind === 'water' ? CONFIG.physics.waterSpread : CONFIG.physics.lavaSpread;
    let level = def.liquidLevel;
    if (level > 0) {
      const want = this.liquidWanted(x, y, z, kind, max);
      if (want === null) { this.setFluid(x, y, z, B.AIR); return; }
      if (want !== level) { this.setFluid(x, y, z, liquidId(kind, want)); return; }
    }
    const tryFlow = (tx, ty, tz, lvl) => {
      if (!w.inBounds(tx, ty, tz) || !w.flowPasses(x, y, z, tx - x, ty - y, tz - z)) return false;
      const t = this.fluid(tx, ty, tz), td = BLOCKS[t];
      if (td.liquid && td.liquidKind !== kind) { this.liquidMeet(kind, tx, ty, tz, t); return true; }
      if (kind === 'water' && this.nearSponge(tx, ty, tz)) return false;
      if ((this.liquidCanEnter(t, kind) && !td.liquid) || (td.liquidKind === kind && td.liquidLevel > lvl)) {
        this.setFluid(tx, ty, tz, liquidId(kind, lvl));
        return true;
      }
      return false;
    };
    // Primero cae; solo se extiende a los lados si debajo hay suelo firme.
    const below = this.fluid(x, y - 1, z);
    if (y > 0 && w.flowPasses(x, y, z, 0, -1, 0) && ((this.liquidCanEnter(below, kind) && !BLOCKS[below].liquid) || (BLOCKS[below].liquid && BLOCKS[below].liquidKind !== kind) ||
        (isLiquidKind(below, kind) && BLOCKS[below].liquidLevel > 1))) {
      tryFlow(x, y - 1, z, 1);
      return;
    }
    if (!BLOCKS[below].solid || level + 1 > max) return;
    for (const [dx, dz] of DIR_XZ) tryFlow(x + dx, y, z + dz, level + 1);
  }

  cycleLiquidMode() {
    const order = ['moderno', 'clasico', 'quieto'];
    this.liquidMode = order[(order.indexOf(this.liquidMode) + 1) % order.length];
    this.updateLiquidButton();
    this.toast('Agua y lava: ' + LIQUID_MODES[this.liquidMode]);
    if (this.liquidMode === 'quieto') this.ticker.queue.clear();
  }

  updateLiquidButton() { $('btnLiquids').textContent = 'Líquidos: ' + LIQUID_MODES[this.liquidMode]; }

  // Derrumbes realistas: lo que se queda colgando en el aire al destruir algo se cae (tecla K o menú).
  cycleCollapse() {
    const order = Object.keys(COLLAPSE_MODES);
    const next = order[(order.indexOf(CONFIG.physics.collapseMode) + 1) % order.length];
    CONFIG.physics.collapseMode = next;
    Settings.save();
    this.updateCollapseButton();
    this.toast('Derrumbes realistas: ' + COLLAPSE_MODES[next]);
  }

  updateCollapseButton() { $('btnCollapse').textContent = 'Derrumbes: ' + (COLLAPSE_MODES[CONFIG.physics.collapseMode] || COLLAPSE_MODES.no); }

  // Ticks aleatorios alrededor del jugador: crecimiento de hierba y brotes.
  randomTicks() {
    const w = this.world, p = this.player.pos, R = 48;
    for (let i = 0; i < 60; i++) {
      const x = Math.floor(p.x + (Math.random() * 2 - 1) * R);
      const z = Math.floor(p.z + (Math.random() * 2 - 1) * R);
      const y = Math.floor(Math.random() * w.sy);
      if (!w.inBounds(x, y, z)) continue;
      const id = w.get(x, y, z);
      if (!CONFIG.physics.grassGrows && (id === B.GRASS || id === B.DIRT)) continue;
      if (id === B.GRASS) {
        const a = BLOCKS[w.get(x, y + 1, z)];
        if (a.blocksLight || a.liquid) this.setBlock(x, y, z, B.DIRT);
      } else if (id === B.DIRT) {
        const a = BLOCKS[w.get(x, y + 1, z)];
        if (!a.blocksLight && !a.liquid && w.isLit(x, y + 1, z)) this.setBlock(x, y, z, B.GRASS);
      } else if (BLOCKS[id].copperStage !== undefined && BLOCKS[id].copperStage < 3 && CONFIG.physics.copperOxidizes) {
        if (Math.random() < 0.15) this.setBlock(x, y, z, id + 1); // el cobre se oxida poco a poco
      } else if (BLOCKS[id].grows && CONFIG.physics.plantsGrow) {
        // Cactus y caña de azúcar crecen hasta 3 bloques.
        let h = 1;
        while (h < 4 && w.get(x, y - h, z) === id) h++;
        if (h < 3 && w.get(x, y + 1, z) === B.AIR && Math.random() < 0.5 && BLOCKS[id].canStay(w.getFn, x, y + 1, z)) this.setBlock(x, y + 1, z, id);
      } else if (id === B.SAPLING || BLOCKS[id].sapling) this.trySapling(x, y, z, id);
    }
    // Rapidez de crecimiento de los árboles (Opciones): con ×N se miran (N - 1) tandas más de celdas, pero solo para
    // los brotes. Mirar una celda cuesta muy poco, así que ×10 es de verdad diez veces más rápido sin notarse.
    const extra = 60 * ((CONFIG.physics.treeInstant ? 10 : CONFIG.physics.treeGrowth || 1) - 1);
    for (let i = 0; i < extra; i++) {
      const x = Math.floor(p.x + (Math.random() * 2 - 1) * R);
      const z = Math.floor(p.z + (Math.random() * 2 - 1) * R);
      const y = Math.floor(Math.random() * w.sy);
      if (!w.inBounds(x, y, z)) continue;
      const id = w.get(x, y, z);
      if (id === B.SAPLING || BLOCKS[id].sapling) this.trySapling(x, y, z, id);
    }
  }

  // Un brote al que le ha tocado: con luz del cielo, 4 de cada 10 veces intenta hacerse árbol.
  // force: crecer sin sorteo (al plantarlo con el crecimiento instantáneo). Con el instantáneo, los brotes que ya
  // estaban plantados también crecen sin sorteo en cuanto les toca.
  trySapling(x, y, z, id, force) {
    const w = this.world;
    if (!CONFIG.physics.saplingsGrow || !w.isLit(x, y, z)) return;
    if (!force && !CONFIG.physics.treeInstant && Math.random() >= 0.4) return;
    if (id === B.SAPLING) {
      // El brote de siempre: el roble, como siempre.
      this.setBlock(x, y, z, B.AIR);
      const ok = w.placeTree(x, y - 1, z, Math.random,
        (a, b, c, v) => this.setBlock(a, b, c, v), (a, b, c) => w.get(a, b, c));
      if (!ok) this.setBlock(x, y, z, B.SAPLING);
      return;
    }
    // Brotes de abedul, abeto, cerezo...: su árbol se ensaya antes y solo crece si el tronco cabe entero.
    const cells = Trees.fromSapling(BLOCKS[id].sapling, (a, b, c) => w.get(a, b, c), (a, b, c) => w.inBounds(a, b, c), x, y - 1, z, Math.random);
    if (!cells) return;
    this.setBlock(x, y, z, B.AIR);
    for (const [a, b, c, v] of cells) this.setBlock(a, b, c, v);
  }

  // ---------- Acciones ----------
  doMouseAction(button) {
    // Ctrl + clic: como agachado (pintar toda la superficie, copiar el bloque y no su pintura...), también volando, que
    // ahí Mayús es bajar y no cuenta como agacharse.
    if (this.museum.tour) return;
    const ctrl = !!(this.keys.ControlLeft || this.keys.ControlRight), prev = this.player.sneaking;
    if (ctrl) this.player.sneaking = true;
    try {
      if (button === 2 && this.tools.mode && this.tools.rightClick(this.mouseTimer > 0 ? CONFIG.building.firstRepeatDelay : CONFIG.building.repeatDelay)) return;   // (pincel, guía, regla: buildtools.js)
      if (button === 1 && this.tools.guidePick()) return;
      if (button === 0) this.bag.break(() => this.handAction(() => this.breakBlock()));
      else if (button === 2 && this.stamp && this.clipboard) { if (!this.guestBlocked('tools')) { this.pasteAll(this.stamp.name); } }
      else if (button === 2 && (this.games.click() || this.prog.click())) { /* carreras y equipos, o beber una poción */ }
      else if (button === 2 && (this.glider.click() || this.balloons.click() || this.zips.click())) { /* ala delta, globo o tirolina (airways.js) */ }
      else if (button === 2 && this.horses.click()) { /* montar, domar, atar... (horses.js) */ }
      else if (button === 2 && (this.fishing.click() || this.places.click())) { /* pescar, o usar un mapa o una bolsa de monedas */ }
      else if (button === 2 && this.farm.rightClick()) { /* labrar, sembrar, dar de comer... (farm.js) */ }
      else if (button === 2 && this.survival.rightClick()) { /* comiendo (survival.js) */ }
      else if (button === 2 && this.lights.click()) { /* ponerse el casco, o la antorcha de la izquierda (lights.js) */ }
      else if (button === 2) this.bag.place(() => this.handAction(() => this.placeBlock()));
      else if (button === 1) this.pickBlock();
    } finally { if (ctrl) this.player.sneaking = prev; }
  }

  // ¿Puede el invitado cambiar bloques? (lo decide el anfitrión al abrir la partida)
  guestBlocked(what) {
    if (!this.net.isClient) return false;
    const p = this.netPerms || {};
    let msg = null;
    if (what === 'build' && p.build === false) msg = 'El anfitrión solo te deja mirar';
    if (what === 'tools' && !p.tools) msg = 'El anfitrión no deja usar las herramientas de construcción';
    if (what === 'danger' && !p.danger) msg = 'El anfitrión no deja usar TNT, fuego ni lava';
    if (msg) this.toast(msg);
    return !!msg;
  }

  // Segundos que cuesta romper el bloque apuntado (0 = al momento).
  breakTime(h) {
    const C = CONFIG.building, def = BLOCKS[h.id];
    if ((C.instantBreak && !this.survival.on) || def.shape === 'cross' || def.plant) return 0;
    let t = def.breakTime !== undefined ? def.breakTime : /obsidiana/i.test(def.name) ? 2.5 : (BREAK_TIMES[soundMaterial(def)] || 0.6);
    // Las piezas pequeñas (antorchas, botones, losas...) cuestan menos que un bloque entero.
    const boxes = this.world.pickBoxes(h.x, h.y, h.z, h.id);
    if (boxes) {
      let vol = 0;
      for (const { b } of boxes) vol += (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]);
      t *= Math.min(1, 0.3 + vol);
    }
    return t * this.bag.slow(h.id) / C.breakSpeed;
  }

  // Con el botón izquierdo pulsado: golpea el bloque apuntado hasta romperlo y pasa al siguiente.
  updateBreaking(dt) {
    if (this.breakCooldown > 0) {
      this.breakCooldown -= dt;
      if (this.breakCooldown > 0) return;
    }
    const h = this.target;
    if (!h || (h.id === B.BEDROCK && !CONFIG.building.bedrockBreakable)) { this.breaking = null; this.showCrack(null); return; }
    let b = this.breaking;
    if (!b || b.x !== h.x || b.y !== h.y || b.z !== h.z || b.id !== h.id || b.hand !== this.hotbar[this.slot]) {
      if (this.guestBlocked('build')) { this.mouse[0] = false; return; }
      if (this.bag.hard(h.id)) { this.breaking = null; this.showCrack(null); return; }
      b = this.breaking = { x: h.x, y: h.y, z: h.z, id: h.id, t: 0, total: this.breakTime(h) * this.prog.quick, tap: 0, hand: this.hotbar[this.slot] };
    }
    b.t += dt;
    if (b.t >= b.total) {
      const instant = b.total === 0;
      this.bag.break(() => this.handAction(() => this.breakBlock()));
      this.breaking = null;
      this.showCrack(null);
      this.breakCooldown = instant && this.breakFirst ? CONFIG.building.firstRepeatDelay : CONFIG.building.repeatDelay;
      this.breakFirst = false;
      return;
    }
    b.tap -= dt;
    if (b.tap <= 0) {
      b.tap = 0.25;
      this.swingT = 1;
      Sound.block('step', soundMaterial(BLOCKS[b.id]));
      this.breakParticles(b.x, b.y, b.z, b.id, 3);
    }
    this.showCrack(b, b.t / b.total);
  }

  // Coloca las grietas sobre la pieza (o las esconde con b = null).
  showCrack(b, f) {
    if (!b || !(f > 0)) { this.crack.visible = false; return; }
    const boxes = this.world.pickBoxes(b.x, b.y, b.z, b.id) || [{ b: [0, 0, 0, 1, 1, 1] }];
    const lo = [1, 1, 1], hi = [0, 0, 0];
    for (const { b: q } of boxes) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], Math.min(1, q[k + 3])); }
    const e = 0.004;
    this.crack.position.set(b.x + (lo[0] + hi[0]) / 2, b.y + (lo[1] + hi[1]) / 2, b.z + (lo[2] + hi[2]) / 2);
    this.crack.scale.set(hi[0] - lo[0] + e, hi[1] - lo[1] + e, hi[2] - lo[2] + e);
    this.crack.material.map = this.crackTex[Math.min(9, Math.floor(f * 10))];
    this.crack.visible = true;
  }

  breakBlock() {
    // Vagoneta (carts.js): un empujón; agachado, se quita.
    if (this.targetLift) {
      // Ascensor (lifts.js): agachado, se quita.
      if (this.player.sneaking) { if (!this.guestBlocked('build')) { this.lifts.pickUp(this.targetLift); this.targetLift = null; Sound.pop(); } }
      else this.toast('Ascensor: clic derecho para ir al piso siguiente; agachado + clic izquierdo para quitarlo');
      this.swingT = 1; return;
    }
    if (this.targetCart) {
      if (this.player.sneaking) { this.carts.pickUp(this.targetCart); this.targetCart = null; Sound.pop(); } else this.carts.shove(this.targetCart, this.lastDir);
      this.swingT = 1; return;
    }
    if (this.targetMob) {
      // Agachado (Mayús) + clic: quita el animal.
      if (this.player.sneaking && !this.net.isClient && this.targetMob.h && this.targetMob.h.tame) { this.toast('Es un caballo con dueño: déjalo libre antes (agachado, clic derecho)'); return; }
      if (this.player.sneaking && !this.net.isClient) { this.mobs.remove(this.targetMob); this.targetMob = null; Sound.pop(); this.swingT = 1; return; }
      this.mobs.hit(this.targetMob, this.lastDir);
      if (this.net.isClient) this.net.queue({ t: 'hit', i: this.targetMob.rid, dx: this.lastDir.x, dz: this.lastDir.z });
      this.swingT = 1; return;
    }
    if (this.target && this.guestBlocked('build')) return;
    const h = this.target;
    if (!h || (h.id === B.BEDROCK && !CONFIG.building.bedrockBreakable)) return;
    // Escultura (blocks-v12.js, SCULPT12): se quita entera.
    if (BLOCKS[h.id].sculpt) {
      const cells = this.sculptCells(h.x, h.y, h.z);
      this.bulk((p) => { for (const [x, y, z] of cells) p(x, y, z, B.AIR); });
      Sound.block('break', soundMaterial(BLOCKS[h.id])); this.breakParticles(h.x, h.y, h.z, h.id); this.swingT = 1;
      return;
    }
    // Curva o cuesta de vía de un clic (blocks-v12.js): se quita entera.
    if (BLOCKS[h.id].trackKit) {
      const w = this.world, cells = RAIL12.kitCells(BLOCKS[h.id].trackKit, h.x, h.y, h.z).filter(([a, b, c, id]) => w.get(a, b, c) === id);
      this.bulk((p) => { for (const [a, b, c] of cells) p(a, b, c, B.AIR); });
      Sound.block('break', 'metal'); this.breakParticles(h.x, h.y, h.z, h.id); this.swingT = 1;
      return;
    }
    this.setBlock(h.x, h.y, h.z, B.AIR);
    for (const m of this.mirrors(h.x, h.y, h.z)) if (itemOf(this.world.get(m.x, h.y, m.z)) === itemOf(h.id)) this.setBlock(m.x, h.y, m.z, B.AIR);
    Sound.block('break', soundMaterial(BLOCKS[h.id]));
    this.breakParticles(h.x, h.y, h.z, h.id);
    // Un tronco de árbol: lo de encima cae (treefall.js).
    if (TreeFall.isLog(h.id)) this.treeFall.fell(h.x, h.y, h.z, this.lastDir || { x: 0, z: 1 });
    if (BLOCKS[h.id].power || BLOCKS[h.id].wire) this.updatePower(h.x, h.y, h.z);
    else if (BLOCKS[h.id].boostRail) for (const dy of [0, 1, -1]) for (const [dx, dz] of DIR_XZ) if (BLOCKS[this.world.get(h.x + dx, h.y + dy, h.z + dz)].boostRail) this.updatePower(h.x + dx, h.y + dy, h.z + dz);
    this.swingT = 1;
  }

  placeBlock() {
    // Vagoneta: te subes; agachado, se elige para engancharla con otra (carts.js).
    // (Ctrl: cargar o descargar.)
    if (this.targetLift) { this.lifts.go(this.targetLift); this.swingT = 1; return; }   // ascensor: al piso siguiente (lifts.js)
    if (this.targetCart) {
      if (this.keys.ControlLeft || this.keys.ControlRight) { if (!this.guestBlocked('build')) this.carts.cargoClick(this.targetCart); }
      else if (this.player.sneaking) this.carts.coupleClick(this.targetCart); else this.carts.mount(this.targetCart);
      return;
    }
    if (this.targetMob) { if (this.targetMob.type === 'villager') { if (this.survival.on) this.trade.talk(this.targetMob); else this.openVillager(this.targetMob); } else if (this.survival.on && this.targetMob.type === 'sheep') this.bag.shear(this.targetMob); return; }
    const h = this.target;
    if (!h) return;
    if (this.housing) { this.pickHouse(h); return; }
    if (this.survival.on && !this.player.sneaking && this.bag.use(h)) { this.swingT = 1; return; }   // cofres y talleres
    if (BLOCKS[this.hotbar[this.slot]].liftItem && !(BLOCKS[h.id].interact && !this.player.sneaking)) { if (!this.guestBlocked('build')) this.lifts.placeOn(h); return; }
    if (BLOCKS[this.hotbar[this.slot]].cartItem && !(BLOCKS[h.id].interact && !this.player.sneaking)) { if (!this.guestBlocked('build')) this.carts.placeOn(h); return; }
    if (this.guestBlocked('build')) return;
    if (DANGER_IDS.includes(itemOf(this.hotbar[this.slot])) && !(BLOCKS[h.id].interact && !this.player.sneaking) && this.guestBlocked('danger')) return;
    const w = this.world;
    const tdef = BLOCKS[h.id];
    // Clic derecho sobre puertas y trampillas las abre o cierra (agachado se coloca el bloque).
    const id = this.mixOn() && !this.mix.radius ? this.mixPick(this.hotbar[this.slot]) : this.hotbar[this.slot];
    const def = BLOCKS[id];
    // Agua en la mano apuntando a una acequia (blocks-v11.js): se echa dentro del canal (no encima, que se derramaría).
    if (def.liquidKind === 'water' && tdef.acequia) { this.setFluid(h.x, h.y, h.z, id); this.swingT = 1; return; }
    // Con un reloj de torre en la mano, clic en otro puesto: pasa a la medida siguiente (de 1 a 5, y vuelta), con las agujas
    // en el mismo sitio y encendido o apagado como estaba (blocks-v12.js, MOVE12.towerSets).
    if (tdef.towerClock && MOVE12.towerClocks.includes(itemOf(id)) && !this.player.sneaking) {
      const old = this.clockCells(h.x, h.y, h.z, tdef.towerClock), hand = old.find(([x, y, z]) => BLOCKS[w.get(x, y, z)].mover);
      if (!hand) return;
      const hd = BLOCKS[w.get(hand[0], hand[1], hand[2])], sets = MOVE12.towerSets, cur = sets.find((S) => S.id === tdef.towerClock);
      const next = sets.find((S) => S.N === (cur.N % 5) + 1), lit = hd.light > 0, front = hd.mover.f;
      const cells = BLOCKS[next.id].kit.cells(hand[0], hand[1], hand[2], (front + 2) % 4), mine = new Set(old.map(([x, y, z]) => this.cellKey(x, y, z)));
      for (const [x, y, z] of cells) if (!w.inBounds(x, y, z) || (!mine.has(this.cellKey(x, y, z)) && !isReplaceable(w.get(x, y, z)))) { this.toast('No cabe el de ' + next.N + ' × ' + next.N); return; }
      this.bulk((p) => { for (const [x, y, z] of old) p(x, y, z, B.AIR); for (const [x, y, z, i] of cells) p(x, y, z, lit ? BLOCKS[i].lightSwap : i); });
      this.toast(BLOCKS[next.id].name); Sound.block('place', 'metal'); this.swingT = 1;
      return;
    }
    // Con un reloj de pared en la mano, clic en otro colgado: pasa a ser grande, con la caja del péndulo debajo (blocks-v12.js).
    if (tdef.bigWallClock && itemOf(id) === itemOf(h.id) && !this.player.sneaking) {
      if (!w.inBounds(h.x, h.y - 1, h.z) || !isReplaceable(w.get(h.x, h.y - 1, h.z))) { this.toast('No cabe: hace falta un bloque libre debajo'); return; }
      const [up, lo] = tdef.bigWallClock;
      this.bulk((p) => { p(h.x, h.y, h.z, up); p(h.x, h.y - 1, h.z, lo); });
      Sound.block('place', 'wood'); this.swingT = 1;
      return;
    }
    // Con un reloj de pie en la mano, clic encima de otro de un bloque: pasa a ser alto, de dos (blocks-v12.js).
    if (tdef.tallClock && itemOf(id) === itemOf(h.id) && h.n[1] === 1 && !this.player.sneaking) {
      if (!w.inBounds(h.x, h.y + 1, h.z) || !isReplaceable(w.get(h.x, h.y + 1, h.z))) { this.toast('No cabe: hace falta un bloque libre encima'); return; }
      const [lo, up] = tdef.tallClock;
      this.bulk((p) => { p(h.x, h.y, h.z, lo); p(h.x, h.y + 1, h.z, up); });
      Sound.block('place', 'wood'); this.swingT = 1;
      return;
    }
    // Con un cristal en la mano, clic derecho en un balcón o mirador (blocks-v12.js): tiñe su cristal (o la vidriera, si es
    // lo que se apunta) de ese color, en todo el balcón; el cristal sin color lo deja transparente; el vitral modernista, como era.
    // (Agachado o no: siempre en todo el balcón.)
    if (tdef.partPaint && !tdef.sculpt && GLASS_TINTS.has(itemOf(id))) {
      const slot = this.partUnderCursor(h) === 5 ? 5 : 4, tint = GLASS_TINTS.get(itemOf(id));
      const list = this.partCells(h, true).map(([x, y, z]) => [x, y, z, slot, tint ? PV.make(tint) : 0]);
      if (this.applyPaint(list)) { Sound.block('place', 'glass'); this.toast((slot === 5 ? 'Vidriera' : 'Cristal') + ': ' + BLOCKS[itemOf(id)].name.toLowerCase()); }
      this.swingT = 1;
      return;
    }
    // Con un mirador poligonal (o una de sus piezas sueltas) en la mano, clic encima de uno (blocks-v12.js): un piso más a
    // todo lo ancho (todas sus piezas seguidas en esa fila, aunque sea más ancho de tres).
    const hb = BLOCKS[itemOf(id)];
    if (tdef.bayKind && (hb.bayItem || hb.bayPiece !== undefined) && hb.bayBase === tdef.bayBase && h.n[1] === 1 && !this.player.sneaking) {
      const [lx, lz] = DIR_XZ[(tdef.bayDir + 1) % 4], cells = [];
      const same = (s) => { const b = BLOCKS[w.get(h.x + lx * s, h.y, h.z + lz * s)]; return b.bayBase === tdef.bayBase && b.bayDir === tdef.bayDir && b.bayKind === tdef.bayKind; };
      let s0 = 0, s1 = 0;
      while (s0 > -64 && same(s0 - 1)) s0--;
      while (s1 < 64 && same(s1 + 1)) s1++;
      for (let s = s0; s <= s1; s++) { const x = h.x + lx * s, z = h.z + lz * s, b = BLOCKS[w.get(x, h.y, z)]; cells.push([x, h.y + 1, z, tdef.bayBase + (3 + b.bayCell) * 4 + tdef.bayDir]); }
      if (cells.some(([x, y, z]) => !w.inBounds(x, y, z) || !isReplaceable(w.get(x, y, z)))) { this.toast('No cabe: hacen falta ' + cells.length + ' bloques libres encima'); return; }
      this.bulk((p) => { for (const [x, y, z, i] of cells) p(x, y, z, i); });
      Sound.block('place', 'glass'); this.swingT = 1;
      return;
    }
    // Con un balcón en la mano, clic en otro igual (blocks-v12.js): encima, un piso más (de parte alta); en un lateral, otro
    // al lado con la misma orientación (abajo el cuerpo y arriba la parte alta, a la altura del de al lado).
    if (tdef.balconyKind && itemOf(id) === itemOf(h.id) && !this.player.sneaking) {
      const fits = (a, b, c) => w.inBounds(a, b, c) && isReplaceable(w.get(a, b, c));
      if (h.n[1] === 1) {
        if (!fits(h.x, h.y + 1, h.z)) { this.toast('No cabe: hace falta un bloque libre encima'); return; }
        this.setBlock(h.x, h.y + 1, h.z, tdef.balconyUpper);
      } else if (h.n[1] === 0 && (h.n[0] !== 0 ? h.n[0] : h.n[2]) !== 0 && dirIndex(h.n[0], h.n[2]) % 2 !== tdef.balconyDir % 2) {
        const nx = h.x + h.n[0], nz = h.z + h.n[2], y0 = tdef.balconyKind === 'lower' ? h.y : h.y - 1;
        if (!fits(nx, y0, nz) || !fits(nx, y0 + 1, nz)) { this.toast('No cabe: hacen falta dos bloques libres al lado'); return; }
        this.bulk((p) => { p(nx, y0, nz, tdef.balconyLower); p(nx, y0 + 1, nz, tdef.balconyUpper); });
      } else return;
      Sound.block('place', soundMaterial(tdef)); this.swingT = 1;
      return;
    }
    // Con la misma pieza que se mueve en la mano (molino, noria, campana: movers.js), clic encima: el tamaño siguiente.
    // Escultura: con otra igual en la mano, clic en ella la gira un cuarto de vuelta (en el mismo sitio).
    if (tdef.sculpt && itemOf(id) === tdef.sculpt.item && !this.player.sneaking) {
      const sc = tdef.sculpt, rots = tdef.sculptRots, now = rots[sc.r], next = rots[(sc.r + 1) % 4];
      const ox = h.x - sc.cx, oy = h.y - sc.cy, oz = h.z - sc.cz;
      // (Con el mismo centro: lo que cambia es el ancho y el fondo si no es cuadrada.)
      const nx = ox + Math.floor((now.W - 1) / 2) - Math.floor((next.W - 1) / 2), nz = oz + Math.floor((now.D - 1) / 2) - Math.floor((next.D - 1) / 2);
      const old = this.sculptCells(h.x, h.y, h.z), mine = new Set(old.map(([x, y, z]) => this.cellKey(x, y, z)));
      const cells = next.cells.map(([cx, cy, cz, i]) => [nx + cx, oy + cy, nz + cz, i]);
      if (cells.some(([x, y, z]) => !w.inBounds(x, y, z) || (!mine.has(this.cellKey(x, y, z)) && !isReplaceable(w.get(x, y, z))))) { this.toast('No cabe girada'); return; }
      this.bulk((p) => { for (const [x, y, z] of old) p(x, y, z, B.AIR); for (const [x, y, z, i] of cells) p(x, y, z, i); });
      Sound.block('place', soundMaterial(tdef)); this.swingT = 1;
      return;
    }
    // Batería de fuegos artificiales: con otra en la mano, clic en ella cambia cuántos tiros lanza.
    if (tdef.firework && tdef.firework.counts && itemOf(id) === itemOf(h.id) && !this.player.sneaking) {
      const k = this.cellKey(h.x, h.y, h.z), cc = tdef.firework.counts, cur = w.shape.has(k) ? w.shape.get(k) : 0, next = (cur + 1) % cc.length;
      this.setShapes([k, next]);
      this.toast('Batería: ' + cc[next] + ' tiros (unos ' + Math.round(cc[next] * 0.48) + ' segundos)');
      Sound.click(); this.swingT = 1;
      return;
    }
    // Carga de demolición: con otra en la mano, clic en ella cambia el radio (y se ve un momento hasta dónde llega).
    if (tdef.explosive && tdef.explosive.radii && itemOf(id) === itemOf(h.id) && !this.player.sneaking) {
      const k = this.cellKey(h.x, h.y, h.z), rr = tdef.explosive.radii, cur = w.shape.has(k) ? w.shape.get(k) : rr.indexOf(tdef.explosive.r), next = (cur + 1) % rr.length;
      this.setShapes([k, next]);
      this.showBlastRadius(h.x, h.y, h.z, rr[next]);
      this.toast('Radio de la explosión: ' + rr[next] + ' bloques');
      Sound.click(); this.swingT = 1;
      return;
    }
    if (tdef.mover && tdef.mover.sizes && itemOf(id) === itemOf(h.id) && !this.player.sneaking) {
      const k = this.cellKey(h.x, h.y, h.z), n = tdef.mover.sizes.length, next = ((w.shape.get(k) || 0) + 1) % n;
      this.setShapes([k, next]);
      this.movers.refresh(h.x, h.y, h.z);
      this.toast('Tamaño: ' + (n === 3 ? ['grande', 'mediano', 'pequeño'] : ['grande', 'pequeño'])[next]);
      Sound.click(); this.swingT = 1;
      return;
    }
    // Con una puerta en la mano, clic encima de otra puerta la apila (en vez de abrirla).
    const stackDoor = def.door && tdef.door && tdef.door.upper && h.n[1] === 1;
    // Con una cortina larga en la mano, clic debajo de otra igual la alarga (en vez de abrirla o cerrarla).
    const stackCurtain = def.curtain && tdef.curtain && def.curtain.base === tdef.curtain.base && h.n[1] === -1;
    // Barandilla recta sobre otra igual, mirando hacia un borde libre del bloque: lo añade. Una recta sola pasa a esquina
    // (con curva), girada para seguir a las rectas que ya tenga al lado (si no, hacia donde se mira); una esquina, a U; una
    // U, a cerrada (con el diseño que tuviera: curvas o pilares). Una recta, mirando al borde de enfrente, pasa a tener los
    // dos (un paso de un bloque de ancho). Mirando a un borde que ya tiene no se añade: el clic derecho hace lo de siempre
    // (en las de varios bordes, cambia curvas por pilares).
    if (def.railKind === 'flat' && tdef.railKind === 'flat' && tdef.item === def.item && BLOCKS[def.item].railMaskIds) {
      const g = dirFromLook(this.lastDir.x, this.lastDir.z), ids = BLOCKS[def.item].railMaskIds;
      let to = 0;
      if (tdef.railFace !== undefined) {
        const f = tdef.railFace, k = (g - f + 4) % 4;
        // (Con el diseño que tuviera la recta: curvas o pilares.)
        const st = tdef.railStyle === 'post' ? 'post' : 'curve';
        if (k === 1 || k === 3) { const r = SPEAR10.cornerFor((a, b, c) => w.get(a, b, c), h.x, h.y, h.z, f, g); to = ids[st][(1 << r) | (1 << ((r + 1) % 4))]; }
        else if (k === 2) to = ids[st][(1 << f) | (1 << g)];   // la de enfrente: las dos (paso de un bloque de ancho)
      } else if (tdef.railMask !== undefined && !(tdef.railMask & (1 << g))) to = ids[tdef.railStyle][tdef.railMask | (1 << g)] || 0;
      if (to) {
        this.setBlock(h.x, h.y, h.z, to);
        Sound.block('place', 'metal');
        this.swingT = 1;
        return;
      }
    }
    // Bordillo bajo (blocks-v12.js) sobre otro igual que va por el lado, mirando hacia un lado libre del bloque: lo añade.
    if (def.lowCurb && tdef.lowCurb && tdef.item === def.item && tdef.lowCurb.mask) {
      const to = CURB12.idOf(def.item, tdef.lowCurb.mask | (1 << dirFromLook(this.lastDir.x, this.lastDir.z)));
      if (to !== h.id) { this.setBlock(h.x, h.y, h.z, to); Sound.block('place', soundMaterial(def)); this.swingT = 1; return; }
    }
    // Pintura, papel pintado o suelo (blocks-v11.js): pinta la cara apuntada (agachado, toda la superficie seguida).
    // La rasqueta y la palanqueta quitan lo suyo.
    if (def.paint || def.scraper) { this.paintFace(h, id, def); this.swingT = 1; return; }
    if (SEAT[h.id] && !this.player.sneaking && !this.seat) { this.sitOn(h.x, h.y, h.z); return; }
    if (tdef.interact && !this.player.sneaking && !stackDoor && !stackCurtain && this.interact(h) !== false) { this.swingT = 1; return; }
    if (this.survival.on && !id) return;   // (la mano vacía)
    this.bag.placing = true;
    if (this.mixOn() && this.mix.radius) { if (!this.guestBlocked('tools')) this.paintMix(h); this.swingT = 1; return; }
    // Huevo de animal: suelta el animal en la celda de delante de la cara apuntada.
    if (def.spawnMob) { this.spawnMobAt(def.spawnMob, h.x + h.n[0], h.y + h.n[1], h.z + h.n[2]); this.swingT = 1; return; }
    // Losa sobre una losa igual por su cara libre: se convierte en el bloque entero.
    if (def.slab && tdef.slab && tdef.item === def.item &&
        ((h.n[1] === 1 && !tdef.slab.top) || (h.n[1] === -1 && tdef.slab.top))) {
      this.setBlock(h.x, h.y, h.z, tdef.slab.material);
      this.swingT = 1;
      return;
    }
    // Losa vertical sobre otra igual por su cara libre: se convierte en el bloque entero.
    if (def.vslab && tdef.vslab && tdef.vslab.base === def.vslab.base && h.n[1] === 0 && dirIndex(-h.n[0], -h.n[2]) === tdef.vslab.dir) {
      this.setBlock(h.x, h.y, h.z, tdef.vslab.material);
      this.swingT = 1;
      return;
    }
    // Curva de farola en un lado de otra igual: le añade un tramo hacia ese lado, hacia quien hace clic (en la punta de
    // un poste caben cuatro). Si ese lado ya tenía tramo, o es la cara de arriba, se pone otra curva, como cualquier bloque.
    if (def.curveFamily && tdef.curveFamily === def.curveFamily && h.n[1] === 0 && !(tdef.curveBits & (1 << dirIndex(h.n[0], h.n[2])))) {
      this.setBlock(h.x, h.y, h.z, def.curveFamily + (tdef.curveBits | (1 << dirIndex(h.n[0], h.n[2]))));
      Sound.block('place', 'metal');
      this.swingT = 1;
      return;
    }
    const x = h.x + h.n[0], y = h.y + h.n[1], z = h.z + h.n[2];
    if (!w.inBounds(x, y, z)) return;
    const cur = w.get(x, y, z);
    // Mitad superior: contra un techo o en la mitad alta del lateral (escaleras, losas, trampillas).
    const hitY = this.lastEye.y + this.lastDir.y * h.t - y;
    const upper = h.n[1] === -1 || (h.n[1] === 0 && hitY > 0.5);
    const cdef = BLOCKS[cur];
    if (def.slab && cdef.slab && cdef.item === def.item && cdef.slab.top !== upper) {
      if (this.intersectsPlayer(x, y, z, cdef.slab.material)) return;
      this.setBlock(x, y, z, cdef.slab.material);
      this.swingT = 1;
      return;
    }
    // Losa vertical junto a otra igual del lado contrario: bloque entero.
    if (def.vslab && cdef.vslab && cdef.vslab.base === def.vslab.base) {
      if (this.intersectsPlayer(x, y, z, cdef.vslab.material)) return;
      this.setBlock(x, y, z, cdef.vslab.material);
      Sound.block('place', soundMaterial(cdef));
      this.swingT = 1;
      return;
    }
    if (!isReplaceable(cur)) return;
    if (def.door) { this.placeDoor(x, y, z, def.door.base); return; }
    if (def.bigItem) { this.placeBig(x, y, z, def.bigItem); return; }
    if (def.kit) { this.placeKit(def.kit, x, y, z); return; }
    if (def.siege) {
      const id2 = def.place({ n: h.n, look: this.lastDir, upper }), cells = siegeCells(id2, x, y, z);
      for (const [a, b, c, k] of cells) {
        if (!w.inBounds(a, b, c) || !isReplaceable(w.get(a, b, c))) { this.toast('No cabe: necesita ' + (def.siege.r * 2 + 1) + ' x ' + (def.siege.r * 2 + 1) + ' de planta y ' + def.siege.h + ' de alto libres'); return; }
        if (this.intersectsPlayer(a, b, c, BLOCKS[k].ghost ? B.STONE : k)) { this.toast('Apártate para colocarla'); return; }
      }
      this.bigMoving = true;
      for (const [a, b, c, k] of cells) this.setBlock(a, b, c, k);
      this.bigMoving = false;
      Sound.block('place', 'wood');
      this.swingT = 1;
      return;
    }
    if (def.bigPainting) { this.placeBigPainting(x, y, z, h.n, def.bigPainting); return; }
    if (def.bed) { this.placeBed(x, y, z); return; }
    let place = def.place ? def.place({ n: h.n, look: this.lastDir, upper, target: h.id }) : id;
    if (place === null || place === undefined) return;
    // Puerta baja de verja encima de otra: misma orientación y abierta o cerrada igual, para formar una verja alta.
    if (BLOCKS[place].lowSpearGate) {
      const bd = BLOCKS[w.get(x, y - 1, z)];
      if (bd.lowSpearGate) place = BLOCKS[place].gate.base + ((w.get(x, y - 1, z) - bd.gate.base) & 7);
    }
    if (BLOCKS[place].lowCurb) place = CURB12.follow(w.getFn, x, y, z, place);   // (al lado de uno por el centro, por el centro)
    const pdef = BLOCKS[place];
    if (pdef.solid && this.intersectsPlayer(x, y, z, place)) return;
    // Piezas de dos bloques que crecen hacia arriba (balcón cerrado: blocks-v12.js): la de arriba va encima, si cabe.
    if (pdef.tallUpper) {
      const up = pdef.tallUpper;
      if (!w.inBounds(x, y + 1, z) || !isReplaceable(w.get(x, y + 1, z))) { this.toast('No cabe: hace falta un bloque libre encima'); return; }
      if (pdef.canStay && !pdef.canStay(w.getFn, x, y, z, place)) return;
      this.bulk((p) => { p(x, y, z, place); p(x, y + 1, z, up); });
      Sound.block('place', soundMaterial(pdef));
      this.swingT = 1;
      return;
    }
    // Piezas de dos bloques (bandera grande): la de abajo va debajo y se comprueban las dos juntas.
    if (pdef.tallLower) {
      const low = place + pdef.tallLower;
      if (!w.inBounds(x, y - 1, z) || !isReplaceable(w.get(x, y - 1, z))) return;
      const get = (a, b, c) => (a === x && c === z && b === y ? place : a === x && c === z && b === y - 1 ? low : w.get(a, b, c));
      if (!pdef.canStay(get, x, y, z, place) || !BLOCKS[low].canStay(get, x, y - 1, z, low)) return;
      this.setBlock(x, y - 1, z, low);
      this.setBlock(x, y, z, place);
      Sound.block('place', soundMaterial(pdef));
      this.swingT = 1;
      return;
    }
    if (pdef.canStay && !pdef.canStay(w.getFn, x, y, z, place)) return;
    this.setBlock(x, y, z, place);
    if (pdef.shapeCarrier && this.pickShape && this.pickShape.id === place) this.setShapes([this.cellKey(x, y, z), this.pickShape.code]);
    if (this.survival.on && (place === B.SAPLING || pdef.sapling)) Guide.mark('arbol', this.bag);
    // Crecimiento instantáneo (Opciones): el brote recién plantado se hace árbol en el acto, si cabe y le da el cielo.
    if (CONFIG.physics.treeInstant && (place === B.SAPLING || pdef.sapling) && !this.net.isClient) this.trySapling(x, y, z, place, true);
    // Simetría: el mismo bloque reflejado, orientado como si se hubiera puesto mirando en espejo.
    for (const m of this.mirrors(x, y, z)) {
      if (!w.inBounds(m.x, y, m.z) || !isReplaceable(w.get(m.x, y, m.z))) continue;
      const mid = def.place ? def.place({ n: [h.n[0] * m.sx, h.n[1], h.n[2] * m.sz], look: { x: this.lastDir.x * m.sx, y: this.lastDir.y, z: this.lastDir.z * m.sz }, upper }) : id;
      if (mid === null || mid === undefined || (BLOCKS[mid].canStay && !BLOCKS[mid].canStay(w.getFn, m.x, y, m.z, mid))) continue;
      this.setBlock(m.x, y, m.z, mid);
    }
    Sound.block('place', soundMaterial(pdef));
    if (id === B.SPONGE) this.absorb(x, y, z);
    if (pdef.lamp || pdef.power || pdef.wire || pdef.door || pdef.trapdoor || pdef.gate || pdef.portcullis || pdef.big || pdef.piston || pdef.boostRail || pdef.railSwitch) this.updatePower(x, y, z);
    this.swingT = 1;
    if (pdef.sign) this.editSign(x, y, z);
    if (pdef.villageBell) this.registerVillage(x, y, z);
    if (pdef.jobSign) Jobs.open(this, x, y, z);
  }

  // ¿El bloque id en (x, y, z) chocaría con el jugador?
  intersectsPlayer(x, y, z, id) {
    if (!BLOCKS[id].solid) return false;   // (lo que no choca no estorba: vías, alfombras...)
    const p = this.player.pos;
    const boxes = BLOCKS[id].boxes || [{ b: [0, 0, 0, 1, 1, 1] }];
    return boxes.some(({ b }) => p.x + PLAYER_HALF > x + b[0] && p.x - PLAYER_HALF < x + b[3] &&
      p.y + PLAYER_HEIGHT > y + b[1] && p.y < y + b[4] && p.z + PLAYER_HALF > z + b[2] && p.z - PLAYER_HALF < z + b[5]);
  }

  // Puerta (de cualquier madera): ocupa dos bloques; se orienta según la mirada.
  // ---------- Portones y puentes levadizos: piezas de varios bloques que se mueven a la vez ----------

  // Pone el portón centrado en la celda apuntada, en el plano que queda de frente al jugador.
  placeBig(x, y, z, spec) {
    const w = this.world, f = dirFromLook(this.lastDir.x, this.lastDir.z);
    const [rx, rz] = DIR_XZ[(f + 1) % 4], shift = Math.floor((spec.W - 1) / 2), cells = [];
    const ox = x - rx * shift, oz = z - rz * shift; // la celda de más a la izquierda
    for (let side = 0; side < spec.sides; side++) {
      const hx = side ? ox + rx * (spec.W - 1) : ox, hz = side ? oz + rz * (spec.W - 1) : oz;
      for (const c of bigCells(spec, hx, y, hz, f, side, false)) cells.push(c);
    }
    for (const [a, b, c, id] of cells) {
      if (!w.inBounds(a, b, c) || !isReplaceable(w.get(a, b, c))) { this.toast('No cabe: necesita ' + spec.W + ' de ancho y ' + spec.h + ' de alto libres'); return; }
      if (this.intersectsPlayer(a, b, c, id)) { this.toast('Apártate para colocarlo'); return; }
    }
    this.bigMoving = true;
    for (const [a, b, c, id] of cells) this.setBlock(a, b, c, id);
    this.bigMoving = false;
    Sound.block('place', spec.sound === 'metal' ? 'metal' : 'wood');
    this.swingT = 1;
  }

  // Bóvedas y cúpulas de invernadero (blocks-v11.js): todas sus piezas de un clic (se deshace de una vez). kit.cells da
  // [x, y, z, bloque] de cada pieza a partir de la celda donde se pone y hacia dónde se mira.
  placeKit(kit, x, y, z) {
    const w = this.world, f = dirFromLook(this.lastDir.x, this.lastDir.z);
    let M = null;
    if (kit.needsMat) {
      // Tambores (blocks-v11.js): del material que haya en la barra justo a la derecha.
      const mat = itemOf(this.hotbar[(this.slot + 1) % this.hotbar.length]);
      M = kit.needsMat(mat);
      if (!M) { this.toast('Pon a su derecha en la barra el material (sillería, ladrillo, mármol... de los que tienen piezas en chaflán)'); return; }
    }
    const cells = kit.cells(x, y, z, f, M);
    for (const [a, b, c, id] of cells) {
      if (!w.inBounds(a, b, c) || !isReplaceable(w.get(a, b, c))) { this.toast('No cabe: ' + kit.size); return; }
      if (this.intersectsPlayer(a, b, c, id)) { this.toast('Apártate para colocarlo'); return; }
    }
    this.bulk((set) => { for (const [a, b, c, id] of cells) set(a, b, c, id); });
    if (BLOCKS[cells[0][3]].turnout) this.updatePower(...cells[0]);
    this.setShapes(cells.filter((q) => q[4] !== undefined).flatMap(([a, b, c, , code]) => [this.cellKey(a, b, c), code]));
    Sound.block('place', 'glass');
    this.swingT = 1;
  }

  // Forma de las piezas de cúpula y bóveda (blocks-v11.js, SHAPES): l = [índice de la celda, forma, ...]. Solo en las
  // piezas; se manda a los demás jugadores. (Al deshacer vuelve la de antes: noteShape la apunta antes de cambiar el bloque.)
  setShapes(l) {
    const w = this.world, sent = [];
    for (let k = 0; k + 1 < l.length; k += 2) {
      const i = l[k], c = l[k + 1];
      if (!(i >= 0 && i < w.data.length) || !shapeCellOk(w.data[i], c)) continue;
      w.shape.set(i, c);
      sent.push(i, c);
      const x = i % w.sx, z = Math.floor(i / w.sx) % w.sz, y = Math.floor(i / (w.sx * w.sz));
      w.rainDirty.add(z * w.sx + x);   // (una pieza de cúpula: lo que tapa depende de su forma)
      this.chunks.markRange(x, y, z, x, y + 1, z);   // (y lo de encima, que puede bajar hasta tocarla: una linterna)
    }
    if (sent.length && this.net.active && !this.net.applying) this.net.queue({ t: 'sp', l: sent });
  }
  noteShape(i, list) { const c = this.world.shape.get(i); if (c !== undefined) list.push(i, c); }

  // Cortinas largas (blocks-v11.js): abre o cierra la cortina entera, todas las piezas de la misma clase, mirando igual,
  // que se tocan por arriba, abajo o los lados (como mucho 512).
  toggleCurtain(x, y, z) {
    const w = this.world, id0 = w.get(x, y, z), c = BLOCKS[id0].curtain;
    if (!c) return;
    const d = (id0 - c.base) & 3, to = c.base + d + (c.open ? 0 : 4), [rx, rz] = CURTAIN_RIGHT[d];
    const same = (id) => id >= c.base && id < c.base + 8 && ((id - c.base) & 3) === d;
    const seen = new Set(), q = [[x, y, z]], cells = [];
    while (q.length && cells.length < 512) {
      const [a, b, e] = q.pop(), k = this.cellKey(a, b, e);
      if (seen.has(k) || !w.inBounds(a, b, e) || !same(w.get(a, b, e))) continue;
      seen.add(k);
      cells.push([a, b, e]);
      q.push([a, b + 1, e], [a, b - 1, e], [a + rx, b, e + rz], [a - rx, b, e - rz]);
    }
    for (const [a, b, e] of cells) this.setBlock(a, b, e, to);
    Sound.block('place', 'cloth');
  }

  // Abre o cierra la hoja del bloque (x, y, z) y, si la hay, la hoja compañera. Devuelve false si algo estorba.
  toggleBig(x, y, z, want) {
    const w = this.world, d = BLOCKS[w.get(x, y, z)].big;
    if (!d) return false;
    const open = want === undefined ? !d.open : want;
    if (open === d.open) return true;
    const leaves = [[...bigHinge(d, x, y, z), d.side]];
    if (d.spec.sides === 2) {
      const [rx, rz] = DIR_XZ[(d.f + 1) % 4], s = d.side ? -1 : 1, [hx, hy, hz] = leaves[0];
      const px = hx + rx * s * (d.spec.W - 1), pz = hz + rz * s * (d.spec.W - 1), o = BLOCKS[w.get(px, hy, pz)].big;
      if (o && o.spec === d.spec && o.f === d.f && o.side !== d.side && o.open === d.open && o.i === 0 && o.j === 0) leaves.push([px, hy, pz, o.side]);
    }
    const old = [], next = [];
    for (const [hx, hy, hz, side] of leaves) {
      old.push(...bigCells(d.spec, hx, hy, hz, d.f, side, d.open));
      next.push(...bigCells(d.spec, hx, hy, hz, d.f, side, open));
    }
    const own = new Set(old.map(([a, b, c]) => this.cellKey(a, b, c)));
    for (const [a, b, c, id] of next) {
      if (own.has(this.cellKey(a, b, c))) continue;
      if (!w.inBounds(a, b, c) || !isReplaceable(w.get(a, b, c))) { this.toast('Algo impide moverlo'); return false; }
      if (this.intersectsPlayer(a, b, c, id)) { this.toast('Apártate para moverlo'); return false; }
    }
    this.bigMoving = true;
    const free = new Set(next.map(([a, b, c]) => this.cellKey(a, b, c)));
    for (const [a, b, c] of old) if (!free.has(this.cellKey(a, b, c))) this.setBlock(a, b, c, B.AIR);
    for (const [a, b, c, id] of next) this.setBlock(a, b, c, id);
    this.bigMoving = false;
    Sound.door(open);
    if (d.spec.sound === 'metal' || d.spec.bridge) Sound.block('place', 'metal');
    return true;
  }

  placeDoor(x, y, z, base) {
    const w = this.world;
    // Encima de una puerta de dos de alto sin sitio para otra entera (el techo a tres): un tramo más, de la misma puerta
    // (misma orientación, abierta o cerrada igual), para una de tres de alto.
    const under = BLOCKS[w.get(x, y - 1, z)];
    if (under.door && under.door.upper && !under.spearDoor && BLOCKS[w.get(x, y - 2, z)].door && !BLOCKS[w.get(x, y - 2, z)].door.upper &&
      (!w.inBounds(x, y + 1, z) || !isReplaceable(w.get(x, y + 1, z)))) {
      const id = w.get(x, y - 1, z);
      if (this.intersectsPlayer(x, y, z, id)) return;
      this.setBlock(x, y, z, id);
      Sound.block('place', 'wood');
      this.swingT = 1;
      return;
    }
    if (!w.inBounds(x, y + 1, z) || !isReplaceable(w.get(x, y + 1, z)) || !BLOCKS[w.get(x, y - 1, z)].solid) return;
    // Encima de otra puerta: misma orientación, mismas bisagras y abierta o cerrada igual, para formar una más alta.
    const below = BLOCKS[w.get(x, y - 1, z)].door, onDoor = !!(below && below.upper);
    const f = onDoor ? below.facing : dirFromLook(this.lastDir.x, this.lastDir.z);
    let row = null;
    if (onDoor) {
      if (below.mirror && DOOR_MIRROR.has(base)) base = DOOR_MIRROR.get(base);
    } else if (DOOR_MIRROR.has(base) && !BLOCKS[base].spearDoor) {
      // Puertas en fila (más anchas): todas las seguidas de la misma puerta mirando al mismo lado se reparten en dos hojas,
      // la de la izquierda con la bisagra a la izquierda y la de la derecha, a la derecha (con una impar, la izquierda es
      // la grande: hoja y media). Dos: la puerta doble de siempre. Quedan cerradas.
      const nb = base, mb = DOOR_MIRROR.get(base), [rx, rz] = DIR_XZ[(f + 1) % 4];
      const inRow = (k) => { const d = BLOCKS[w.get(x + rx * k, y, z + rz * k)].door; return !!(d && !d.upper && d.facing === f && (d.base === nb || d.base === mb)); };
      let l = 0, r = 0;
      while (l < 8 && inRow(-l - 1)) l++;
      while (r < 8 && inRow(r + 1)) r++;
      const half = Math.ceil((l + r + 1) / 2);
      if (l + r) {
        base = l < half ? nb : mb;
        row = () => { for (let k = -l; k <= r; k++) if (k) this.setDoorColumn(x + rx * k, y, z + rz * k, l + k < half ? nb : mb, [nb, mb]); };
      }
    } else {
      // Puerta doble: si a la izquierda hay una puerta normal mirando al mismo lado, esta lleva las
      // bisagras al otro lado (cada hoja se abre hacia su lado).
      const [lx, lz] = DIR_XZ[(f + 3) % 4];
      const nd = BLOCKS[w.get(x + lx, y, z + lz)].door;
      if (nd && !nd.mirror && nd.facing === f && DOOR_MIRROR.has(base)) base = DOOR_MIRROR.get(base);
    }
    const lower = base + f + (onDoor && below.open ? 4 : 0);
    if (this.intersectsPlayer(x, y, z, lower) || this.intersectsPlayer(x, y + 1, z, lower + 8)) return;
    this.setBlock(x, y, z, lower);
    this.setBlock(x, y + 1, z, lower + 8);
    if (row) row();
    Sound.block('place', 'wood');
    this.swingT = 1;
  }

  // Una columna de puerta (la de abajo en y0 y lo apilado encima, de las bases de bases), a la puerta newBase, cerrada.
  setDoorColumn(x, y0, z, newBase, bases) {
    const w = this.world;
    for (let y = y0; ; y++) {
      const id = w.get(x, y, z), d = BLOCKS[id].door;
      if (!d || !bases.includes(d.base)) break;
      const next = newBase + ((id - d.base) & 11);
      if (next !== id) this.setBlock(x, y, z, next);
    }
  }

  // Hoja de una puerta ancha: las columnas seguidas de la misma puerta (misma bisagra y orientación) en fila con la de
  // (x, y, z), cada una con las alturas de su pila: [{ x, z, ys }].
  doorLeaf(x, y, z) {
    const w = this.world, ys = this.doorStack(x, y, z);
    if (!ys.length) return [];
    const out = [{ x, z, ys }], def = BLOCKS[w.get(x, ys[0], z)], d = def.door;
    if (def.spearDoor) return out;
    const [rx, rz] = DIR_XZ[(d.facing + 1) % 4];
    for (const s of [-1, 1]) for (let k = 1; k <= 8; k++) {
      const cx = x + rx * s * k, cz = z + rz * s * k, n = BLOCKS[w.get(cx, ys[0], cz)].door;
      if (!n || n.upper || n.base !== d.base || n.facing !== d.facing) break;
      out.push({ x: cx, z: cz, ys: this.doorStack(cx, ys[0], cz) });
    }
    return out;
  }

  // Cama: los pies donde apuntas y la cabecera en la dirección en que miras.
  placeBed(x, y, z) {
    const w = this.world, f = dirFromLook(this.lastDir.x, this.lastDir.z), [dx, dz] = DIR_XZ[f];
    const hx = x + dx, hz = z + dz;
    if (!w.inBounds(hx, y, hz) || !isReplaceable(w.get(hx, y, hz))) return;
    if (!BLOCKS[w.get(x, y - 1, z)].solid || !BLOCKS[w.get(hx, y - 1, hz)].solid) return;
    const foot = DECOR2.bed + f;
    if (this.intersectsPlayer(x, y, z, foot) || this.intersectsPlayer(hx, y, hz, foot + 4)) return;
    this.setBlock(x, y, z, foot);
    this.setBlock(hx, y, hz, foot + 4);
    Sound.block('place', 'cloth');
    this.swingT = 1;
  }

  interact(h) {
    const def = BLOCKS[h.id];
    if (def.interact === 'big') { this.toggleBig(h.x, h.y, h.z); return; }
    if (def.interact === 'curb') { this.setBlock(h.x, h.y, h.z, def.curbNext); Sound.block('place', soundMaterial(def)); return; }   // bordillo bajo: lado o centro
    if (def.interact === 'points') { if (!this.carts.throwPoints(h.x, h.y, h.z)) this.toast('Hay un tren encima del desvío: espera a que pase'); return; }   // desvío amplio (trains.js)
    if (def.railSwitch && this.carts.trainOver(h.x, h.y, h.z)) { this.toast('Hay un tren encima del desvío: espera a que pase'); return; }
    if (def.interact === 'switch') { this.setBlock(h.x, h.y, h.z, def.switchTo); Sound.click(); return; }
    if (def.interact === 'liftCall') { this.lifts.call(h.x, h.y, h.z); return; }   // botón de ascensor (lifts.js)
    if (def.interact === 'siege') {
      const m = def.ghost ? siegeMainOf(this.world.getFn, h.x, h.y, h.z) : [h.x, h.y, h.z];
      if (m) this.siege.enter(m[0], m[1], m[2]);
      return;
    }
    if (def.interact === 'door') {
      // Toda la hoja (puertas anchas: varias en fila) y toda la pila de cada columna.
      const leaf = this.doorLeaf(h.x, h.y, h.z);
      if (!leaf.length) return;
      if (leaf.some((c) => c.ys.some((y) => BLOCKS[this.world.get(c.x, y, c.z)].door.iron))) { this.toast('La puerta de hierro se abre con energía: botón, palanca, placa o cable'); return; }
      for (const c of leaf) this.setDoorStack(c.x, c.ys, c.z, !def.door.open);
      Sound.door(!def.door.open);
    } else if (def.interact === 'painting') {
      const st = h.id - DECOR2.painting;
      this.setBlock(h.x, h.y, h.z, DECOR2.painting + ((((st >> 2) + 1) % 4) << 2) + (st & 3));
      Sound.block('place', 'wood');
    } else if (def.interact === 'sign') {
      this.editSign(h.x, h.y, h.z);
    } else if (def.interact === 'clockLight') {
      // Reloj de torre (blocks-v12.js): enciende o apaga la luz de toda la esfera.
      const w = this.world, list = this.clockCells(h.x, h.y, h.z, def.towerClock);
      this.bulk((p) => { for (const [x, y, z] of list) p(x, y, z, BLOCKS[w.get(x, y, z)].lightSwap); });
      Sound.click();
    } else if (def.interact === 'lift') {
      // Torno de rastrillo o pulsador de persiana (blocks-v12.js): las piezas de ese tipo que hay cerca (a 3 bloques) y las
      // que se tocan con ellas suben (si alguna está cerrada) o bajan. Abiertas al momento; cerradas, al acabar de bajar.
      const w = this.world, kind = def.liftCtrl, seen = new Set(), q = [], cells = [];
      for (let dy = -3; dy <= 3; dy++) for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) { const d = BLOCKS[w.get(h.x + dx, h.y + dy, h.z + dz)]; if (d.lift && d.lift.kind === kind) q.push([h.x + dx, h.y + dy, h.z + dz]); }
      while (q.length && cells.length < 400) {
        const [x, y, z] = q.pop(), k = this.cellKey(x, y, z);
        if (seen.has(k) || !w.inBounds(x, y, z)) continue;
        seen.add(k);
        const d = BLOCKS[w.get(x, y, z)];
        if (!d.lift || d.lift.kind !== kind) continue;
        cells.push([x, y, z, d.lift.o, w.get(x, y, z)]);
        for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) q.push([x + a, y + b, z + c]);
      }
      if (!cells.length) { this.toast('No hay ' + (kind === 'garaje' ? 'puerta de garaje' : 'rastrillo') + ' cerca (a menos de 3 bloques)'); return; }
      const open = cells.some(([, , , , id]) => !BLOCKS[id].lift.open), L = MOVE12.lifts[kind];
      const to = (o) => L.base + (open ? 2 : 0) + o;
      if (open) this.bulk((p) => { for (const [x, y, z, o] of cells) p(x, y, z, to(o)); });
      this.movers.liftAnim(kind, cells, open, kind === 'garaje' ? 2 : 3, open ? null : () => {
        this.bulk((p) => { for (const [x, y, z, o] of cells) if (BLOCKS[w.get(x, y, z)].lift) p(x, y, z, to(o)); });
      });
      Sound.door(open);
    } else if (def.interact === 'relight') {
      // Vela apagada (blocks-v12.js): se enciende.
      this.setBlock(h.x, h.y, h.z, def.relightTo);
      Sound.click();
    } else if (def.interact === 'boat') {
      this.boats.mount(h.x, h.y, h.z);
    } else if (def.interact === 'danceMode') {
      // Fuente danzante: el siguiente modo (movers.js).
      const k = this.cellKey(h.x, h.y, h.z), modes = def.mover.modes, next = ((this.world.shape.get(k) || 0) + 1) % modes.length;
      this.setShapes([k, next]);
      this.toast('Fuente: ' + modes[next]);
      Sound.click();
    } else if (def.interact === 'auto') {
      // Automatismo de energía: el siguiente ajuste. El programador: por arriba, la hora; por un lado, cuántas horas.
      const k = this.cellKey(h.x, h.y, h.z), c = this.autoCode(h.x, h.y, h.z, def);
      let next = (c + 1) % def.auto.codes;
      if (def.auto.kind === 'hour') next = h.n && h.n[1] === 1 ? Math.floor(c / 24) * 24 + (c + 1) % 24 : ((Math.floor(c / 24) + 1) % AUTO12.hourDur.length) * 24 + c % 24;
      this.setShapes([k, next]);
      this.toast(this.autoLabel(def, next) + (def.auto.kind === 'hour' ? ' — clic arriba: la hora; en un lado: cuántas horas' : ''));
      Sound.click();
    } else if (def.interact === 'ringBell') {
      this.movers.ring(h.x, h.y, h.z);
      if (this.net.active) this.net.queue({ t: 'bell', x: h.x, y: h.y, z: h.z });   // que la oigan los demás
    } else if (def.interact === 'quest') {
      this.trade.board(h.x, h.y, h.z);
    } else if (def.interact === 'job') {
      Jobs.open(this, h.x, h.y, h.z);
    } else if (def.interact === 'bell') {
      Sound.elevator();
      this.registerVillage(h.x, h.y, h.z);
    } else if (def.interact === 'bed') {
      this.sleep(h);
    } else if (def.interact === 'pot') {
      const held = itemOf(this.hotbar[this.slot]);
      const potted = def.pot.plant ? null : potFor(held, h.id); // en esta maceta vacía (blocks-v10.js y blocks-v11.js)
      if (def.pot.plant) this.setBlock(h.x, h.y, h.z, def.pot.empty || DECOR2.pot); // quitar la planta
      else if (potted) this.setBlock(h.x, h.y, h.z, potted);                // plantar la de la mano
      else return false;
      Sound.block('place', 'grass');
    } else if (def.interact === 'button') {
      if (def.power.on) return;
      this.setBlock(h.x, h.y, h.z, h.id + 4);
      const key = this.cellKey(h.x, h.y, h.z);
      this.buttonTimers.set(key, this.ticker.time + 1); // se suelta en 1 segundo
      this.ticker.schedule(key, 1);
      Sound.click();
      this.updatePower(h.x, h.y, h.z);
    } else if (def.interact === 'lever') {
      this.setBlock(h.x, h.y, h.z, def.power.on ? h.id - 4 : h.id + 4);
      Sound.click();
      this.updatePower(h.x, h.y, h.z);
    } else if (def.interact === 'trapdoor') {
      if (def.iron) { this.toast('La trampilla de hierro se abre con energía'); return; }
      const tb = def.trapdoor ? def.trapdoor.base : B.TRAPDOOR;
      this.setBlock(h.x, h.y, h.z, tb + ((h.id - tb) ^ 8));
      Sound.door(((h.id - tb) & 8) === 0);
    } else if (def.interact === 'painting2') {
      const p2 = def.painting2;
      this.setBlock(h.x, h.y, h.z, p2.base + ((p2.art + 1) % p2.arts) * 4 + p2.dir);
      Sound.block('place', 'wood');
    } else if (def.interact === 'bigPainting') {
      this.cycleBigPainting(h);
    } else if (def.interact === 'curtain') {
      this.toggleCurtain(h.x, h.y, h.z);
    } else if (def.interact === 'portcullis') {
      this.setPortcullis(h.x, h.y, h.z, !def.portcullis.up);
    } else if (def.interact === 'gate') {
      // La puerta de valla se abre hacia el lado contrario al jugador.
      const base = def.gate.base, st = h.id - base;
      let d = st & 3;
      if (!def.gate.open) { const look = dirFromLook(this.lastDir.x, this.lastDir.z); if ((look & 1) === (d & 1)) d = look; }
      if (def.lowSpearGate) this.setLowGateStack(h.x, h.y, h.z, d, !def.gate.open);
      else this.setBlock(h.x, h.y, h.z, base + d + (def.gate.open ? 0 : 4));
      Sound.door(!def.gate.open);
    } else if (def.interact === 'campfire') {
      // (fireToggle: las chimeneas de salón de blocks-v12.js, con su encendida y su apagada; si no, la hoguera.)
      const cf = def.fireToggle || { lit: B.CAMPFIRE, out: B.CAMPFIRE + 1 }, lit = h.id === cf.lit;
      this.setBlock(h.x, h.y, h.z, lit ? cf.out : cf.lit);
      if (lit) Sound.fizz(); else Sound.pop();
    } else if (def.interact === 'firework') {
      if (this.guestBlocked('danger')) return;
      this.launchFirework(h.x, h.y, h.z);
    } else if (def.interact === 'explosive' || def.interact === 'detonator') {
      if (this.guestBlocked('danger')) return;
      if (!CONFIG.physics.tntExplodes) { this.toast('Las explosiones están desactivadas (Opciones: La TNT explota)'); return; }
      if (def.interact === 'explosive') { this.armExplosive(h.x, h.y, h.z, def.explosive.fuse); return; }
      // Detonador: las cargas (y la TNT) en 24 bloques, de cerca a lejos.
      const w = this.world, R = 24, list = [];
      for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
        const tx = h.x + dx, ty = h.y + dy, tz = h.z + dz;
        if (!w.inBounds(tx, ty, tz)) continue;
        const t = w.get(tx, ty, tz);
        if (t === B.TNT || BLOCKS[t].explosive || BLOCKS[t].firework) list.push([Math.hypot(dx, dy, dz), tx, ty, tz, t]);
      }
      // (Y las vagonetas cargadas con explosivo: carts.js.)
      const nc = this.carts.detonator(h.x + 0.5, h.y + 0.5, h.z + 0.5, R);
      if (!list.length && !nc) { this.toast('No hay cargas en 24 bloques'); return; }
      list.sort((a, b) => a[0] - b[0]);
      for (const [d, tx, ty, tz, t] of list) {
        const f = 0.4 + d * 0.06;
        if (t === B.TNT) this.igniteTnt(tx, ty, tz, f);
        else if (BLOCKS[t].firework) setTimeout(() => { if (BLOCKS[this.world.get(tx, ty, tz)].firework) this.launchFirework(tx, ty, tz, true); }, f * 1000);
        else this.armExplosive(tx, ty, tz, f, true);
      }
      const total = list.length + nc;
      this.toast('Detonador: ' + total + (total === 1 ? ' carga' : ' cargas'));
      Sound.click();
    } else if (def.interact === 'tnt') {
      if (this.guestBlocked('danger')) return;
      if (!CONFIG.physics.tntExplodes) return false; // sin explosiones: el clic coloca bloques
      this.igniteTnt(h.x, h.y, h.z, 3);
    }
  }

  // ---------- Lámparas, botones y palancas ----------

  // ¿Le llega energía a la celda directamente? Sí si al lado hay una fuente activa (botón,
  // palanca, placa, sensor, bloque de energía) o un bloque macizo con un botón/palanca activo pegado.
  powered(x, y, z) {
    const w = this.world;
    for (const [dx, dy, dz] of DIRS6) {
      const nx = x + dx, ny = y + dy, nz = z + dz, nd = BLOCKS[w.get(nx, ny, nz)];
      // (Una puerta lógica, blocks-v12.js, da energía solo a la celda de delante: power.out.)
      if (nd.power && nd.power.on && (nd.power.out === undefined || (dy === 0 && DIR_XZ[nd.power.out][0] === -dx && DIR_XZ[nd.power.out][1] === -dz))) return true;
      if (!nd.opaque) continue;
      for (const [ex, ey, ez] of DIRS6) {
        const md = BLOCKS[w.get(nx + ex, ny + ey, nz + ez)];
        if (!md.power || !md.power.on || ey !== 0 || md.power.wall === undefined) continue;
        const [wx, wz] = DIR_XZ[md.power.wall];
        if (nx + ex + wx === nx && nz + ez + wz === nz) return true; // está pegado a este bloque
      }
    }
    return false;
  }

  // ¿Le llega energía a la puerta lógica de (x, y, z) por su lado d? Un cable encendido, una fuente encendida (otra
  // puerta lógica, solo si apunta hacia aquí) o un bloque macizo con un botón o palanca encendido pegado.
  logicInput(x, y, z, d) {
    const w = this.world, [dx, dz] = DIR_XZ[d], nx = x + dx, nz = z + dz, nd = BLOCKS[w.get(nx, y, nz)];
    if (nd.wireOn) return true;
    if (nd.power && nd.power.on) return nd.power.out === undefined || (DIR_XZ[nd.power.out][0] === -dx && DIR_XZ[nd.power.out][1] === -dz);
    return !!nd.opaque && this.powered(nx, y, nz);
  }

  // Puertas lógicas que tienen que cambiar (un poco después de sus entradas): cada fotograma.
  updateLogic() {
    if (!this.logicLater || !this.logicLater.size) return;
    const w = this.world, now = this.ticker.time;
    for (const [k, q] of this.logicLater) {
      if (q.at > now) continue;
      this.logicLater.delete(k);
      const d = BLOCKS[w.get(q.a, q.b, q.c)];
      if (!d.logicGate) continue;
      const L = d.logicGate, inp = (side) => this.logicInput(q.a, q.b, q.c, side);
      const want = !!L.fn(inp((L.f + 3) % 4), inp((L.f + 1) % 4), inp((L.f + 2) % 4));
      if (want === L.on) continue;
      this.setBlock(q.a, q.b, q.c, want ? L.onId : L.off);
      // Lo de delante (y lo que cuelga de ello).
      const [fx, fz] = DIR_XZ[L.f];
      this.updatePower(q.a + fx, q.b, q.c + fz);
    }
  }

  // ¿Hay un cable encendido junto a la celda (o justo encima)?
  wirePowered(x, y, z) {
    const w = this.world;
    for (const [dx, dy, dz] of DIRS6) if (BLOCKS[w.get(x + dx, y + dy, z + dz)].wireOn) return true;
    return false;
  }

  // Recalcula la energía alrededor de un cambio: la red de cables conectada y todo lo que alimenta
  // (lámparas, puertas, trampillas y puertas de valla).
  // Una tira de vías impulsoras seguidas (en la misma línea, también en cuesta): la que tiene energía (al lado o en el
  // bloque de debajo) se enciende y pasa la energía a las de al lado, hasta BOOST_CHAIN vías de distancia (como en
  // Minecraft: con una palanca a mitad de una tira de 17, se encienden todas).
  boostChain(x, y, z, on, done) {
    const w = this.world, cells = new Map(), q = [[x, y, z]];
    while (q.length && cells.size < 400) {
      const [a, b, c] = q.pop(), k = this.cellKey(a, b, c);
      if (cells.has(k)) continue;
      const d = BLOCKS[w.get(a, b, c)];
      if (!d.boostRail) continue;
      cells.set(k, [a, b, c, d]);
      const [dx, dz] = d.rail.axis ? [1, 0] : [0, 1];
      for (const sg of [1, -1]) for (const dy of [0, 1, -1]) {
        const na = a + dx * sg, nb = b + dy, nc = c + dz * sg;
        if (!w.inBounds(na, nb, nc)) continue;
        const nd = BLOCKS[w.get(na, nb, nc)];
        if (nd.boostRail && nd.rail.axis === d.rail.axis) { q.push([na, nb, nc]); break; }
      }
    }
    // Distancia (en vías) a la más cercana con energía propia.
    const dist = new Map(), front = [];
    for (const [k, [a, b, c]] of cells) if (on(a, b, c) || on(a, b - 1, c)) { dist.set(k, 0); front.push(k); }
    while (front.length) {
      const k = front.shift(), [a, b, c, d] = cells.get(k), n = dist.get(k);
      if (n >= BOOST_CHAIN) continue;
      const [dx, dz] = d.rail.axis ? [1, 0] : [0, 1];
      for (const sg of [1, -1]) for (const dy of [0, 1, -1]) {
        const nk = this.cellKey(a + dx * sg, b + dy, c + dz * sg);
        if (cells.has(nk) && !dist.has(nk)) { dist.set(nk, n + 1); front.push(nk); }
      }
    }
    for (const [k, [a, b, c, d]] of cells) {
      done.add(k);
      const want = dist.has(k) ? d.boostRail.onId : d.boostRail.off;
      if (want !== w.get(a, b, c)) this.setBlock(a, b, c, want);
    }
  }

  updatePower(x, y, z) {
    const w = this.world;
    // 1) Red de cables que toca la zona del cambio.
    const wires = new Map(); // clave -> [x, y, z]
    const queue = [];
    const addWire = (a, b, c) => {
      if (!w.inBounds(a, b, c) || !BLOCKS[w.get(a, b, c)].wire) return;
      const k = this.cellKey(a, b, c);
      if (wires.has(k) || wires.size > 4096) return;
      wires.set(k, [a, b, c]); queue.push([a, b, c]);
    };
    for (let dy = -2; dy <= 2; dy++) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) addWire(x + dx, y + dy, z + dz);
    while (queue.length) {
      const [a, b, c] = queue.pop();
      for (const [dx, dz] of DIR_XZ) for (let dy = -1; dy <= 1; dy++) addWire(a + dx, b + dy, c + dz);
      addWire(a, b + 1, c); addWire(a, b - 1, c);
    }
    // 2) Qué cables tienen energía: los que tocan una fuente, y desde ellos hasta 15 bloques de cable.
    const dist = new Map();
    const front = [];
    for (const [k, [a, b, c]] of wires) {
      if (this.powered(a, b, c) || this.powered(a, b - 1, c)) { dist.set(k, 0); front.push([a, b, c, 0]); }
    }
    while (front.length) {
      const [a, b, c, d] = front.shift();
      if (d >= 15) continue;
      for (const [dx, dz] of DIR_XZ) for (let dy = -1; dy <= 1; dy++) {
        const k = this.cellKey(a + dx, b + dy, c + dz);
        if (wires.has(k) && !dist.has(k)) { dist.set(k, d + 1); front.push([a + dx, b + dy, c + dz, d + 1]); }
      }
    }
    for (const [k, [a, b, c]] of wires) {
      const want = POWER7.wire + (dist.has(k) ? 1 : 0);
      if (w.get(a, b, c) !== want) this.setBlock(a, b, c, want);
    }
    // 3) Lo que se alimenta: junto a la zona del cambio y junto a cualquier cable de la red.
    const cells = new Map();
    const addCell = (a, b, c) => { if (w.inBounds(a, b, c)) cells.set(this.cellKey(a, b, c), [a, b, c]); };
    for (let dy = -2; dy <= 2; dy++) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) addCell(x + dx, y + dy, z + dz);
    for (const [a, b, c] of wires.values()) for (const [dx, dy, dz] of DIRS6) addCell(a + dx, b + dy, c + dz);
    const on = (a, b, c) => this.powered(a, b, c) || this.wirePowered(a, b, c);
    const boostDone = new Set();   // (vías impulsoras ya resueltas, con su tira)
    // ¿Hay algún componente de energía al lado? (las puertas solo obedecen si están conectadas)
    // También cuenta un bloque macizo vecino con un botón o palanca pegado, aunque esté apagado.
    const hasDevice = (nx, ny, nz) => DIRS6.some(([ex, ey, ez]) => { const md = BLOCKS[w.get(nx + ex, ny + ey, nz + ez)]; if (!md.power || md.power.wall === undefined || ey !== 0) return false; const [wx, wz] = DIR_XZ[md.power.wall]; return ex + wx === 0 && ez + wz === 0; });
    const wired = (a, b, c) => DIRS6.some(([dx, dy, dz]) => { const d = BLOCKS[w.get(a + dx, b + dy, c + dz)]; return d.power || d.wire || (d.opaque && hasDevice(a + dx, b + dy, c + dz)); });
    for (const [a, b, c] of cells.values()) {
      const id = w.get(a, b, c), d = BLOCKS[id];
      if (d.mover && d.mover.kind === 'bell') {
        // Campana: toca al llegarle la energía (un automatismo, a una hora o con un temporizador, la hace sonar).
        const k = this.cellKey(a, b, c), now = on(a, b, c);
        if (!this.bellsOn) this.bellsOn = new Set();
        if (now && !this.bellsOn.has(k)) { this.bellsOn.add(k); this.movers.ring(a, b, c); if (this.net.active) this.net.queue({ t: 'bell', x: a, y: b, z: c }); }
        else if (!now) this.bellsOn.delete(k);
      } else if (d.lamp) {
        const want = on(a, b, c) ? d.lampOn : d.lampOff;
        if (want !== undefined && want !== id) this.setBlock(a, b, c, want);
      } else if (d.door && !d.door.upper) {
        // Puertas apiladas y anchas: basta con que un tramo esté conectado o encendido para mover toda la hoja.
        const leaf = this.doorLeaf(a, b, c);
        if (!leaf.some((k) => k.ys.some((y) => wired(k.x, y, k.z) || wired(k.x, y + 1, k.z)))) continue;
        const open = leaf.some((k) => k.ys.some((y) => on(k.x, y, k.z) || on(k.x, y + 1, k.z)));
        if (leaf.every((k) => k.ys.every((y) => BLOCKS[w.get(k.x, y, k.z)].door.open === open))) continue;
        for (const k of leaf) this.setDoorStack(k.x, k.ys, k.z, open);
        Sound.door(open);
      } else if (d.trapdoor) {
        if (!wired(a, b, c)) continue;
        const open = on(a, b, c), isOpen = ((id - d.trapdoor.base) & 8) !== 0;
        if (open === isOpen) continue;
        this.setBlock(a, b, c, d.trapdoor.base + ((id - d.trapdoor.base) & 7) + (open ? 8 : 0));
        Sound.door(open);
      } else if (d.big) {
        if (!wired(a, b, c)) continue;
        const open = on(a, b, c);
        if (open !== d.big.open) this.toggleBig(a, b, c, open);
      } else if (d.portcullis) {
        if (!wired(a, b, c)) continue;
        const open = on(a, b, c);
        if (open !== d.portcullis.up) this.setPortcullis(a, b, c, open);
      } else if (d.boostRail) {
        // Vía impulsora (blocks-v12.js): toda la tira de impulsoras seguidas a la vez (boostChain).
        if (!boostDone.has(this.cellKey(a, b, c))) this.boostChain(a, b, c, on, boostDone);
      } else if (d.logicGate) {
        // Puerta lógica (blocks-v12.js): sus entradas (izquierda, derecha y detrás) y, un poco después, su salida.
        const L = d.logicGate, inp = (side) => this.logicInput(a, b, c, side);
        const want = !!L.fn(inp((L.f + 3) % 4), inp((L.f + 1) % 4), inp((L.f + 2) % 4));
        if (want !== L.on) (this.logicLater || (this.logicLater = new Map())).set(this.cellKey(a, b, c), { at: this.ticker.time + 0.1, a, b, c });
      } else if (d.turnout) {
        // Desvío amplio: obedece a lo que tenga al lado (o debajo) de la celda de entrada, la de la marca.
        if (d.trackKit.dx || d.trackKit.dz || (!wired(a, b, c) && !wired(a, b - 1, c))) continue;
        if ((on(a, b, c) || on(a, b - 1, c)) !== d.turnout.on && !this.carts.throwPoints(a, b, c)) this.carts.switchBusy(a, b, c, true);
      } else if (d.railSwitch) {
        // Desvío (blocks-v12.js): si está conectado, cambiado con energía y recto sin ella (si no, se cambia a mano).
        if (!wired(a, b, c) && !wired(a, b - 1, c)) continue;
        const want = on(a, b, c) || on(a, b - 1, c) ? d.railSwitch.onId : d.railSwitch.off;
        if (want !== id && !this.carts.switchBusy(a, b, c)) { this.setBlock(a, b, c, want); Sound.click(); }   // (con un tren encima, cuando pase)
      } else if (d.piston) {
        // Pistón (blocks-v12.js): con energía, sale; sin ella (aunque ya no tenga nada al lado), vuelve.
        const out = on(a, b, c);
        if (out !== d.piston.ext) this.pistonSet(a, b, c, out);
      } else if (d.gate && d.lowSpearGate) {
        // Puertas bajas de verja apiladas: basta con que un tramo esté conectado o encendido para mover toda la pila.
        const ys = this.lowGateStack(a, b, c);
        if (!ys.some((yy) => wired(a, yy, c))) continue;
        const open = ys.some((yy) => on(a, yy, c));
        if (ys.every((yy) => BLOCKS[w.get(a, yy, c)].gate.open === open)) continue;
        this.setLowGateStack(a, b, c, (id - d.gate.base) & 3, open);
        Sound.door(open);
      } else if (d.gate) {
        if (!wired(a, b, c)) continue;
        const open = on(a, b, c);
        if (open === d.gate.open) continue;
        this.setBlock(a, b, c, d.gate.base + ((id - d.gate.base) & 3) + (open ? 4 : 0));
        Sound.door(open);
      }
    }
  }

  // ---------- Pistones (blocks-v12.js, PISTON12) ----------
  // Sale (out) o vuelve el pistón de (x, y, z). Al salir empuja la fila de bloques de delante (hasta PUSH_MAX) un sitio:
  // si al final no hay sitio libre (o hay algo que no se mueve), no sale. Al volver, el pegajoso se trae el de delante.
  pistonSet(x, y, z, out) {
    const w = this.world, P = BLOCKS[w.get(x, y, z)].piston;
    if (!P || P.ext === out) return false;
    const [dx, dy, dz] = PISTON12.DIRS[P.f], hx = x + dx, hy = y + dy, hz = z + dz;
    const moved = [];
    if (out) {
      const line = [];
      let cx = hx, cy = hy, cz = hz, end = null;
      for (let i = 0; i <= PISTON12.PUSH_MAX; i++) {
        if (!w.inBounds(cx, cy, cz)) return false;
        const k = PISTON12.push(w.get(cx, cy, cz));
        if (k === 'stop') return false;
        if (k !== 'move') { end = [cx, cy, cz, k]; break; }
        line.push([cx, cy, cz]);
        cx += dx; cy += dy; cz += dz;
      }
      if (!end) return false;   // más de PUSH_MAX seguidos
      if (end[3] === 'break') { const id = w.get(end[0], end[1], end[2]); this.breakParticles(end[0], end[1], end[2], id, 6); this.setBlock(end[0], end[1], end[2], B.AIR); }
      for (let i = line.length - 1; i >= 0; i--) moved.push(this.moveCell(line[i][0], line[i][1], line[i][2], dx, dy, dz));
      // (Lo que hubiera en el sitio de la cabeza: si no se ha movido, es que no era macizo: fuera.)
      if (w.get(hx, hy, hz) !== B.AIR && !BLOCKS[w.get(hx, hy, hz)].liquid) this.setBlock(hx, hy, hz, B.AIR);
      this.setBlock(x, y, z, P.extId);
      this.setBlock(hx, hy, hz, P.headId);
      this.carts.pistonPush(hx, hy, hz, [dx, dy, dz]);   // (y empuja las vagonetas que toque la cabeza)
      Sound.block('place', 'stone');
    } else {
      if (w.get(hx, hy, hz) === P.headId) this.setBlock(hx, hy, hz, B.AIR);
      this.setBlock(x, y, z, P.retId);
      const bx = hx + dx, by = hy + dy, bz = hz + dz;
      if (P.sticky && w.inBounds(bx, by, bz) && PISTON12.push(w.get(bx, by, bz)) === 'move' && PISTON12.push(w.get(hx, hy, hz)) === 'free') moved.push(this.moveCell(bx, by, bz, -dx, -dy, -dz));
      Sound.block('step', 'stone');
    }
    // Lo movido que da o lleva energía (un bloque de energía, un cable...): la red, en el fotograma siguiente.
    for (const m of moved) if (m && (BLOCKS[m.id].power || BLOCKS[m.id].wire || BLOCKS[m.id].lamp)) (this.powerLater || (this.powerLater = [])).push(m.from, m.to);
    return true;
  }

  // Mueve el bloque de (x, y, z) un sitio (dx, dy, dz), con su forma, su pintura y su agua. Devuelve { id, from, to }.
  moveCell(x, y, z, dx, dy, dz) {
    const w = this.world, id = w.get(x, y, z), k = this.cellKey(x, y, z), tx = x + dx, ty = y + dy, tz = z + dz;
    const shape = w.shape.get(k), wet = w.wet.get(k), paint = [];
    for (let f = 0; f < 6; f++) { const pv = w.paintAt(x, y, z, f); if (pv) paint.push([tx, ty, tz, f, pv]); }
    this.setBlock(x, y, z, B.AIR);
    this.setBlock(tx, ty, tz, id);
    if (shape !== undefined) this.setShapes([this.cellKey(tx, ty, tz), shape]);
    if (paint.length) this.applyPaint(paint, false);
    if (wet !== undefined && WETTABLE[id]) this.setWet(tx, ty, tz, wet);
    return { id, from: [x, y, z], to: [tx, ty, tz] };
  }

  // Ascensor: de pie sobre un bloque de ascensor, salta (dir = 1) o agáchate (dir = -1) para ir al
  // siguiente ascensor de la misma columna que tenga sitio encima.
  useElevator(dir) {
    const p = this.player, w = this.world;
    if (p.flying || this.sleigh.on) return false;
    const x = Math.floor(p.pos.x), z = Math.floor(p.pos.z), y = Math.floor(p.pos.y - 0.05);
    if (!BLOCKS[w.get(x, y, z)].elevator || !p.onGround) return false;
    const free = (yy) => !BLOCKS[w.get(x, yy, z)].solid && !BLOCKS[w.get(x, yy + 1, z)].solid;
    for (let ty = y + dir * 2; ty >= 0 && ty < w.sy - 2 && Math.abs(ty - y) <= 64; ty += dir) {
      if (!BLOCKS[w.get(x, ty, z)].elevator || !free(ty + 1)) continue;
      p.pos.y = ty + 1;
      p.vel.y = 0;
      Sound.elevator();
      return true;
    }
    return false;
  }

  placeBigPainting(x, y, z, n, bp) {
    // (bp.base y bp.arts: de qué juego de cuadros; sin ellos, los de la galería.)
    const BASE = bp && bp.base !== undefined ? bp.base : ART7.big, ARTS = bp && bp.arts ? bp.arts : ART7.bigArts;
    if (n[1] !== 0) { this.toast('Los cuadros grandes se cuelgan en una pared'); return; }
    const w = this.world, d = dirIndex(-n[0], -n[2]), [rx, rz] = DIR_XZ[(d + 1) % 4], [wx, wz] = DIR_XZ[d];
    const cells = [0, 1, 2, 3].map((p) => [x + rx * (p & 1), y + (p >> 1), z + rz * (p & 1)]);
    for (const [a, b, c] of cells) {
      if (!w.inBounds(a, b, c) || !isReplaceable(w.get(a, b, c)) || !BLOCKS[w.get(a + wx, b, c + wz)].solid) {
        this.toast('Hace falta un hueco de pared de 2 x 2 bloques (hacia la derecha y hacia arriba)');
        return;
      }
    }
    const art = (Math.random() * ARTS) | 0;
    cells.forEach(([a, b, c], p) => this.setBlock(a, b, c, BASE + art * 16 + p * 4 + d));
    Sound.block('place', 'wood');
    this.swingT = 1;
  }

  // Cambia el dibujo de un cuadro grande entero.
  cycleBigPainting(h) {
    const w = this.world, bp = BLOCKS[h.id].bigPainting, d = bp.dir, [rx, rz] = DIR_XZ[(d + 1) % 4];
    const ox = h.x - rx * (bp.piece & 1), oy = h.y - (bp.piece >> 1), oz = h.z - rz * (bp.piece & 1);
    const BASE = bp.base !== undefined ? bp.base : ART7.big, art = (bp.art + 1) % (bp.arts || ART7.bigArts);
    const cells = [0, 1, 2, 3].map((p) => [ox + rx * (p & 1), oy + (p >> 1), oz + rz * (p & 1), p]);
    for (const [a, b, c, p] of cells) this.setBlock(a, b, c, BASE + art * 16 + p * 4 + d);
    Sound.block('place', 'wood');
  }

  // Puertas apiladas: alturas de las mitades de abajo de toda la pila que contiene (x, y, z), de abajo arriba.
  doorStack(x, y, z) {
    const w = this.world, door = (yy) => BLOCKS[w.get(x, yy, z)].door;
    const d = door(y);
    if (!d) return [];
    let y0 = d.upper ? y - 1 : y;
    // El tramo de arriba de una puerta de tres de alto: una mitad de arriba encima de otra.
    if (d.upper && door(y - 1) && door(y - 1).upper) y0 = y - 2;
    while (door(y0 - 1) && door(y0 - 1).upper && door(y0 - 2) && !door(y0 - 2).upper) y0 -= 2;
    const ys = [];
    for (let yy = y0; door(yy) && !door(yy).upper && door(yy + 1) && door(yy + 1).upper; yy += 2) ys.push(yy);
    return ys;
  }

  // Puertas bajas de verja apiladas (una verja alta): alturas de toda la columna seguida en la que está (x, y, z).
  lowGateStack(x, y, z) {
    const w = this.world, is = (yy) => !!BLOCKS[w.get(x, yy, z)].lowSpearGate;
    let y0 = y; while (is(y0 - 1)) y0--;
    const ys = []; for (let yy = y0; is(yy); yy++) ys.push(yy);
    return ys;
  }

  // Abre o cierra a la vez toda la pila de puertas bajas de verja, con la orientación d (0-3) para todas.
  setLowGateStack(x, y, z, d, open) {
    const w = this.world;
    for (const yy of this.lowGateStack(x, y, z)) {
      const g = BLOCKS[w.get(x, yy, z)].gate, next = g.base + d + (open ? 4 : 0);
      if (w.get(x, yy, z) !== next) this.setBlock(x, yy, z, next);
    }
  }

  // Abre o cierra todas las puertas de la pila (ys = alturas de sus mitades de abajo).
  setDoorStack(x, ys, z, open) {
    const w = this.world;
    for (const y of ys) {
      const id = w.get(x, y, z), base = BLOCKS[id].door.base, next = base + ((id - base) & ~4) + (open ? 4 : 0);
      if (next !== id) { this.setBlock(x, y, z, next); this.setBlock(x, y + 1, z, next + 8); }
    }
    // Y el tramo de más arriba de una puerta de tres de alto (otra mitad de arriba encima de la última).
    if (ys.length) {
      const last = ys[ys.length - 1], top = BLOCKS[w.get(x, last + 2, z)].door, up = w.get(x, last + 1, z);
      if (top && top.upper && w.get(x, last + 2, z) !== up) this.setBlock(x, last + 2, z, up);
    }
  }

  // Rastrillo: todos los bloques de rastrillo que se tocan suben o bajan a la vez.
  setPortcullis(x, y, z, up) {
    const w = this.world, start = BLOCKS[w.get(x, y, z)];
    if (!start.portcullis) return;
    const base = start.portcullis.base, seen = new Set(), stack = [[x, y, z]], cells = [];
    while (stack.length && cells.length < 512) {
      const [a, b, c] = stack.pop(), k = this.cellKey(a, b, c);
      if (seen.has(k)) continue;
      seen.add(k);
      const d = BLOCKS[w.get(a, b, c)];
      if (!d.portcullis || d.portcullis.base !== base) continue;
      cells.push([a, b, c]);
      for (const [dx, dy, dz] of DIRS6) stack.push([a + dx, b + dy, c + dz]);
    }
    let changed = false;
    // Se sube de abajo arriba (y se baja de arriba abajo) para que se vea moverse la reja.
    cells.sort((p, q) => (up ? p[1] - q[1] : q[1] - p[1]));
    for (const [a, b, c] of cells) {
      const id = w.get(a, b, c), want = base + ((id - base) & 1) + (up ? 2 : 0);
      if (id !== want) { this.setBlock(a, b, c, want); changed = true; }
    }
    if (changed) { Sound.door(up); Sound.block('place', 'metal'); }
  }

  // Placas de presión: se activan con el jugador o un animal encima y se sueltan al irse.
  updatePlates(dt) {
    this.plateTimer = (this.plateTimer || 0) - dt;
    if (this.plateTimer > 0) return;
    this.plateTimer = 0.1;
    const w = this.world;
    if (!this.platesOn) this.platesOn = new Map();
    const bodies = [this.player.pos, ...this.net.bodies()];
    if (this.mobs && this.mobs.enabled) for (const m of this.mobs.list) if (Mobs.allows(m.type) && Math.abs(m.pos.x - this.player.pos.x) < 40 && Math.abs(m.pos.z - this.player.pos.z) < 40) bodies.push(m.pos);
    const now = this.ticker.time;
    for (const p of bodies) {
      const x = Math.floor(p.x), y = Math.floor(p.y + 0.05), z = Math.floor(p.z);
      const id = w.get(x, y, z), d = BLOCKS[id];
      if (!d.plate) continue;
      const k = this.cellKey(x, y, z);
      this.platesOn.set(k, now);
      if (!d.power.on) { this.setBlock(x, y, z, d.plate.base + 1); Sound.click(); this.updatePower(x, y, z); }
    }
    for (const [k, t] of this.platesOn) {
      if (now - t < 0.6) continue;
      this.platesOn.delete(k);
      const x = k % w.sx, z = Math.floor(k / w.sx) % w.sz, y = Math.floor(k / (w.sx * w.sz));
      const d = BLOCKS[w.get(x, y, z)];
      if (d.plate && d.power.on) { this.setBlock(x, y, z, d.plate.base); Sound.click(); this.updatePower(x, y, z); }
    }
  }

  // Sensores de luz: se buscan al cargar el mundo y se revisan cada pocos segundos.
  scanSensors() {
    this.sensors = new Set();
    const data = this.world.data, lo = POWER7.sensorNight, hi = POWER7.sensorDay + 1;
    for (let i = 0; i < data.length; i++) { const v = data[i]; if (v >= lo && v <= hi) this.sensors.add(i); }
    // (Y los automatismos de energía: blocks-v12.js, AUTO12.)
    this.autos = new Set();
    const al = Math.min(...AUTO12.items), ah = Math.max(...AUTO12.items) + 1;
    for (let i = 0; i < data.length; i++) { const v = data[i]; if (v >= al && v <= ah && BLOCKS[v].auto) this.autos.add(i); }
  }

  // ---------- Automatismos de energía (blocks-v12.js, AUTO12) ----------
  // Su ajuste (en world.shape): el índice en auto.codes; sin ajuste, el de autoDefault.
  autoCode(x, y, z, d) {
    const c = this.world.shape.get(this.cellKey(x, y, z));
    return Number.isInteger(c) && c >= 0 && c < d.auto.codes ? c : { timer: 3, presence: 2, hour: 8 }[d.auto.kind];
  }
  autoLabel(d, c) {
    if (d.auto.kind === 'timer') return 'Temporizador: un pulso cada ' + AUTO12.timerSecs[c] + ' s';
    if (d.auto.kind === 'presence') return 'Sensor de presencia: alguien a menos de ' + AUTO12.presenceR[c] + ' bloques';
    const h = c % 24, n = AUTO12.hourDur[Math.floor(c / 24)], hh = (v) => String(v % 24).padStart(2, '0') + ':00';
    return 'Programador: de ' + hh(h) + ' a ' + hh(h + n) + ' (' + n + (n > 1 ? ' horas' : ' hora') + ')';
  }
  // ¿Tiene que estar encendido ahora?
  autoWant(x, y, z, d) {
    const c = this.autoCode(x, y, z, d);
    if (d.auto.kind === 'timer') return this.ticker.time % AUTO12.timerSecs[c] < 0.5;
    if (d.auto.kind === 'presence') {
      const R = AUTO12.presenceR[c], cx = x + 0.5, cy = y + 0.5, cz = z + 0.5;
      const near = (p) => p && Math.hypot(p.x - cx, p.y + 0.9 - cy, p.z - cz) < R;
      if (near(this.player.pos)) return true;
      if (this.net && this.net.active && this.net.bodies().some(near)) return true;
      return !!(this.mobs && this.mobs.list.some((m) => near(m.pos)));
    }
    const hours = (this.skyState().t * 24 + 6) % 24, h = c % 24, n = AUTO12.hourDur[Math.floor(c / 24)];
    return (hours - h + 24) % 24 < n;
  }
  updateAutos(dt) {
    this.autoTimer = (this.autoTimer || 0) - dt;
    if (this.autoTimer > 0 || !this.autos || !this.autos.size) return;
    this.autoTimer = 0.25;
    const w = this.world;
    for (const k of this.autos) {
      const x = k % w.sx, z = Math.floor(k / w.sx) % w.sz, y = Math.floor(k / (w.sx * w.sz));
      const d = BLOCKS[w.get(x, y, z)];
      if (!d.auto) { this.autos.delete(k); continue; }
      const want = this.autoWant(x, y, z, d);
      if (want !== d.power.on) { this.setBlock(x, y, z, d.auto.base + (want ? 1 : 0)); this.updatePower(x, y, z); }
    }
  }

  updateSensors(dt) {
    this.sensorTimer = (this.sensorTimer || 0) - dt;
    if (this.sensorTimer > 0 || !this.sensors || !this.sensors.size) return;
    this.sensorTimer = 2;
    const w = this.world, dark = this.skyState().daylight < 0.45;
    for (const k of this.sensors) {
      const x = k % w.sx, z = Math.floor(k / w.sx) % w.sz, y = Math.floor(k / (w.sx * w.sz));
      const d = BLOCKS[w.get(x, y, z)];
      if (!d.sensor) { this.sensors.delete(k); continue; }
      const want = d.sensor.kind === 'night' ? dark : !dark;
      if (want !== d.power.on) { this.setBlock(x, y, z, d.sensor.base + (want ? 1 : 0)); this.updatePower(x, y, z); }
    }
  }

  // ---------- Camas y carteles ----------

  sleep(h) {
    const t = this.skyState().t;
    if (this.survival.on) { this.survival.bed = [h.x, h.y, h.z]; Guide.done.add('cama'); } else this.world.spawn = { x: h.x + 0.5, y: h.y + 0.6, z: h.z + 0.5 };
    if (this.time.mode === 'noche') { this.toast('En modo "siempre de noche" no se puede dormir. Punto de aparición fijado.'); return; }
    if (this.time.mode === 'dia' || t < 0.52 || t > 0.97) { this.toast('Solo se puede dormir de noche. Punto de aparición fijado.'); return; }
    if (this.survival.on && this.monsters.near(this.player.pos, 12)) { this.toast('No puedes dormir: hay monstruos cerca'); return; }
    this.time.t = 0.0;
    this.toast('Has dormido hasta el amanecer');
  }

  // Abre la ventana para escribir el texto de un cartel (las líneas que tenga su modelo).
  editSign(x, y, z) {
    // En un cartel vacío que forma parte de un grupo se escribe el texto del grupo.
    ({ x, y, z } = this.signLeader(x, y, z));
    const key = this.cellKey(x, y, z);
    const st = signStyle(BLOCKS[this.world.get(x, y, z)]);
    let width = 1;
    if (st.merge) { const run = this.signRun(x, y, z), i = run.findIndex((q) => q.key === key); for (let k = i + 1; k < run.length && !this.world.signs.has(run[k].key); k++) width++; }
    const old = this.world.signs.get(key) || [];
    const lines = Array.from({ length: st.lines }, (_, i) => old[i] || '');
    this.signEditing = true;
    document.exitPointerLock();
    const body = this.openDialog('Texto del cartel');
    const inputs = lines.map((l) => { const i = body.appendChild(el('input', 'mc-input sign-line')); i.maxLength = st.maxLen * width; i.value = l; return i; });
    body.appendChild(el('p', 'dlgNote', 'El texto se agranda solo: si escribes una sola línea se ve grande.' +
      (st.merge ? ' Pon varios iguales seguidos y escribe solo en el de la izquierda: se unen en un cartel largo.' : '')));
    const row = body.appendChild(el('div', 'row'));
    const ok = row.appendChild(el('button', 'mc-btn', 'Hecho'));
    const finish = (save) => {
      if (save && BLOCKS[this.world.get(x, y, z)].sign) {
        const text = inputs.map((i) => i.value);
        if (text.some((t) => t.trim())) this.world.signs.set(key, text); else this.world.signs.delete(key);
        this.refreshSignRow(x, y, z);
        this.net.queue({ t: 's', x, y, z, text: this.world.signs.get(key) || null });
      }
      this.signEditing = false;
      this.closeDialog();
      this.lock();
    };
    ok.onclick = () => finish(true);
    inputs.forEach((inp, k) => { inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); if (k < inputs.length - 1) inputs[k + 1].focus(); else finish(true); } }; });
    inputs[0].focus();
  }

  // Carteles iguales seguidos en la dirección de lectura (de izquierda a derecha): [{x, y, z, key}].
  signRun(x, y, z) {
    const w = this.world, id = w.get(x, y, z), def = BLOCKS[id];
    if (!def.sign || !signStyle(def).merge) return [{ x, y, z, key: this.cellKey(x, y, z) }];
    const [rx, rz] = signReadDir(def.sign.front);
    let sx = x, sz = z;
    while (w.get(sx - rx, y, sz - rz) === id) { sx -= rx; sz -= rz; }
    const run = [];
    for (let cx = sx, cz = sz; w.get(cx, y, cz) === id && run.length < 64; cx += rx, cz += rz) run.push({ x: cx, y, z: cz, key: this.cellKey(cx, y, cz) });
    return run;
  }

  // Cartel que manda en el grupo de (x, y, z): el primero con texto a su izquierda (o él mismo).
  signLeader(x, y, z) {
    const run = this.signRun(x, y, z), w = this.world;
    let i = run.findIndex((c) => c.x === x && c.z === z);
    while (i > 0 && !w.signs.has(run[i].key)) i--;
    return w.signs.has(run[i].key) ? run[i] : { x, y, z, key: this.cellKey(x, y, z) };
  }

  // Tras poner, quitar o escribir un cartel: rehace los textos de las filas que pasan por ahí.
  refreshSignRow(x, y, z) {
    const w = this.world, seen = new Set();
    for (const [dx, dz] of [[0, 0], ...DIR_XZ]) {
      if (!BLOCKS[w.get(x + dx, y, z + dz)].sign) continue;
      for (const c of this.signRun(x + dx, y, z + dz)) {
        if (seen.has(c.key)) continue;
        seen.add(c.key);
        if (w.signs.has(c.key)) this.refreshSign(c.key); else this.removeSignMesh(c.key);
      }
    }
  }

  removeSignMesh(key) {
    const m = this.signMeshes.get(key);
    if (!m) return;
    this.scene.remove(m);
    const { geo, mat } = m.userData;
    geo.dispose(); mat.map.dispose(); mat.dispose();
    this.signMeshes.delete(key);
  }

  // Crea o actualiza el texto dibujado sobre un cartel.
  refreshSign(key) {
    this.removeSignMesh(key);
    const w = this.world, lines = w.signs.get(key);
    if (!lines) return;
    const sx = w.sx, layer = w.sx * w.sz;
    const x = key % sx, z = ((key - x) / sx) % w.sz, y = (key - x - z * sx) / layer;
    const def = BLOCKS[w.get(x, y, z)];
    if (!def.sign) { w.signs.delete(key); return; }
    const st = signStyle(def);
    // Carteles que se unen: este y los vacíos que le siguen a la derecha forman uno de n bloques.
    let n = 1;
    if (st.merge) {
      const run = this.signRun(x, y, z), i = run.findIndex((q) => q.key === key);
      for (let k = i + 1; k < run.length && !w.signs.has(run[k].key); k++) n++;
    }
    const [rx, rz] = signReadDir(def.sign.front), shift = (n - 1) / 2;
    const pw = st.pw + (n - 1);
    // Lienzo con la misma proporción que el cartel.
    const c = document.createElement('canvas');
    c.height = Math.max(32, Math.round(512 * st.ph / st.pw)); c.width = Math.min(4096, Math.round(c.height * pw / st.ph));
    drawSignText(c.getContext('2d'), lines.slice(0, st.lines), c.width, c.height, st);
    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.1, side: THREE.FrontSide });
    const geo = new THREE.PlaneGeometry(pw - st.pw * 0.02, st.ph * 0.96);
    const group = new THREE.Group();
    const [fx, fz] = DIR_XZ[def.sign.front];
    const rot = [Math.PI, Math.PI / 2, 0, -Math.PI / 2][def.sign.front];
    const face = (dir) => { const m = new THREE.Mesh(geo, mat); m.rotation.y = rot + (dir < 0 ? Math.PI : 0); return m; };
    // Si el cartel está en una columna o un muro, su caja se acerca a ellos; si está de pie sobre una losa, baja
    // (WALL_SIDE y SETTLE, al final de blocks-v11.js). El texto se mueve lo mismo.
    const sb = w.shapeBoxes(x, y, z, w.get(x, y, z)), b0 = def.boxes && def.boxes[0];
    const ax = sb && sb[0] && b0 ? sb[0].b[0] - b0.b[0] : 0, ay = sb && sb[0] && b0 ? sb[0].b[1] - b0.b[1] : 0, az = sb && sb[0] && b0 ? sb[0].b[2] - b0.b[2] : 0;
    if (def.sign.wall) {
      const [bx, bz] = DIR_XZ[(def.sign.front + 2) % 4];
      const m = face(1);
      m.position.set(x + 0.5 + bx * (0.5 - st.wallT) + fx * 0.006 + rx * shift + ax, y + st.wallCy + ay, z + 0.5 + bz * (0.5 - st.wallT) + fz * 0.006 + rz * shift + az);
      group.add(m);
    } else {
      const d = st.postT / 2 + 0.006;
      const m = face(1);
      m.position.set(x + 0.5 + fx * d + rx * shift, y + st.postCy + ay, z + 0.5 + fz * d + rz * shift);
      group.add(m);
      // Placas de calle y letreros sobre poste: el texto se lee por los dos lados.
      if (st.twoSided) { const m2 = face(-1); m2.position.set(x + 0.5 - fx * d + rx * shift, y + st.postCy + ay, z + 0.5 - fz * d + rz * shift); group.add(m2); }
    }
    mat.color.setScalar(st.glow ? 1 : this.brightnessAt(x, y, z));
    Object.assign(group.userData, { geo, mat, glow: !!st.glow });
    this.scene.add(group);
    this.signMeshes.set(key, group);
  }

  rebuildSigns() {
    for (const k of Array.from(this.signMeshes.keys())) this.removeSignMesh(k);
    for (const k of Array.from(this.world.signs.keys())) this.refreshSign(k);
  }

  // ---------- Fuego y explosiones ----------
  cellKey(x, y, z) { const w = this.world; return (y * w.sz + z) * w.sx + x; }

  igniteTnt(x, y, z, fuse) {
    this.setBlock(x, y, z, B.TNT_LIT);
    this.ticker.schedule(this.cellKey(x, y, z), fuse);
    Sound.fizz();
  }

  // El fuego quema lo que arde a su alrededor, prende el aire junto a cosas inflamables y se apaga solo.
  fireTick(x, y, z) {
    const w = this.world, P = CONFIG.physics;
    if (!BLOCKS[B.FIRE].canStay(w.getFn, x, y, z)) { this.setBlock(x, y, z, B.AIR); return; }
    if (!P.fireSpreads) return; // fuego decorativo: ni se propaga ni se apaga
    const flammableNear = (ax, ay, az) => DIRS6.some((d) => BLOCKS[w.get(ax + d[0], ay + d[1], az + d[2])].flammable);
    for (let dy = -1; dy <= 2; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy && !dz) continue;
      const tx = x + dx, ty = y + dy, tz = z + dz;
      if (!w.inBounds(tx, ty, tz)) continue;
      const t = w.get(tx, ty, tz), td = BLOCKS[t];
      const touching = Math.abs(dx) + Math.abs(dy) + Math.abs(dz) === 1;
      if (t === B.TNT) { if (P.tntExplodes && touching && Math.random() < 0.5) this.igniteTnt(tx, ty, tz, 3); continue; }
      if (td.explosive) { if (P.tntExplodes && touching && Math.random() < 0.5) this.armExplosive(tx, ty, tz, td.explosive.fuse); continue; }
      if (td.flammable && touching && P.fireBurnsBlocks && Math.random() < 0.18) { this.setBlock(tx, ty, tz, B.FIRE); continue; }
      if (t === B.AIR && Math.random() < 0.06 && flammableNear(tx, ty, tz)) this.setBlock(tx, ty, tz, B.FIRE);
    }
    // Se apaga antes si no tiene nada que quemar debajo; a veces consume lo que tiene debajo.
    // La lluvia apaga el fuego que está a cielo abierto.
    if (this.weather.intensity > 0.5 && w.openSky(x, y, z) && this.weather.precipitationAt(w, x, z, y) === 0 && Math.random() < 0.5) {
      this.setBlock(x, y, z, B.AIR);
      return;
    }
    const below = w.get(x, y - 1, z), fuel = BLOCKS[below].flammable;
    if (Math.random() < (fuel ? 0.08 : 0.25)) {
      if (fuel && P.fireBurnsBlocks && Math.random() < 0.5) {
        this.collapse.startViolent();
        this.setBlock(x, y - 1, z, B.AIR);
        this.collapse.endViolent();
      }
      this.setBlock(x, y, z, B.AIR);
      return;
    }
    this.ticker.schedule(this.cellKey(x, y, z), 1 + Math.random() * 2);
  }

  // Las piezas de la escultura de (x, y, z): desde su rincón (sculpt: celda y giro), las de su giro que sigan puestas.
  sculptCells(x, y, z) {
    const w = this.world, d = BLOCKS[w.get(x, y, z)], sc = d.sculpt, R = d.sculptRots[sc.r], ox = x - sc.cx, oy = y - sc.cy, oz = z - sc.cz;
    return R.cells.map(([cx, cy, cz, i]) => [ox + cx, oy + cy, oz + cz, i]).filter(([a, b, c, i]) => w.inBounds(a, b, c) && w.get(a, b, c) === i);
  }

  // ---------- Fuegos artificiales (versión 12, blocks-v12.js: BOOM12.fireworks) ----------
  // Lanza el de (x, y, z): se gasta (la batería, al acabar sus tiros) y los cohetes suben y estallan (fireworkFx: también
  // en las pantallas de los demás jugadores, net.js: 'fw').
  launchFirework(x, y, z, alone) {
    const w = this.world, def = BLOCKS[w.get(x, y, z)], F = def.firework;
    if (!F) return;
    // Los fuegos pegados a este (también en cadena: una fila o un montón de cajas), a la vez.
    if (!alone) {
      const seen = new Set([this.cellKey(x, y, z)]), q = [[x, y, z]], group = [];
      while (q.length && group.length < 64) {
        const [a, b, c] = q.pop();
        group.push([a, b, c]);
        for (const [dx, dy, dz] of DIRS6) {
          const nx = a + dx, ny = b + dy, nz = c + dz, k = this.cellKey(nx, ny, nz);
          if (!w.inBounds(nx, ny, nz) || seen.has(k) || !BLOCKS[w.get(nx, ny, nz)].firework) continue;
          seen.add(k); q.push([nx, ny, nz]);
        }
      }
      for (const [a, b, c] of group) this.launchFirework(a, b, c, true);
      if (group.length > 1) this.toast('Fuegos artificiales: ' + group.length + ' a la vez');
      return;
    }
    const shots = F.counts ? F.counts[w.shape.get(this.cellKey(x, y, z)) || 0] || F.shots : F.shots;
    this.setBlock(x, y, z, B.AIR);
    for (let i = 0; i < shots; i++) setTimeout(() => {
      const burst = F.burst === 'mix' ? ['sphere', 'willow', 'ring', 'crackle', 'sphere'][(Math.random() * 5) | 0] : F.burst;
      const seed = (Math.random() * 1e6) | 0, h = 18 + Math.random() * 14 + (shots > 1 ? (i % 3) * 3 : 0);
      this.fireworkFx(x, y, z, burst, seed, h);
      if (this.net.active) this.net.queue({ t: 'fw', x, y, z, b: burst, s: seed, h: Math.round(h) });
    }, i * 380 + Math.random() * 200);
    Sound.fizz();
  }
  // big: cuánto más grande que uno normal. Devuelve el cohete; si se le pone done, se llama al estallar.
  fireworkFx(x, y, z, burst, seed, h, big = 1) {
    this.rockets = this.rockets || [];
    let s = seed || 1;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const pal = [[1, 0.25, 0.25], [0.3, 1, 0.4], [0.35, 0.55, 1], [1, 0.9, 0.3], [1, 0.4, 1], [0.4, 1, 1], [1, 0.6, 0.2], [1, 1, 1]];
    const c1 = pal[(rnd() * pal.length) | 0], c2 = pal[(rnd() * pal.length) | 0];
    this.rockets.push({ x: x + 0.5, y: y + 0.6, z: z + 0.5, vx: (rnd() - 0.5) * 1.2, vz: (rnd() - 0.5) * 1.2, top: y + h, burst, c1, c2, rnd, big, trail: 0 });
    const p = this.player.pos;
    if (Math.hypot(p.x - x, p.y - y, p.z - z) < 60) Sound.fizz();
    return this.rockets[this.rockets.length - 1];
  }
  updateFireworks(dt) {
    if (!this.rockets || !this.rockets.length) return;
    const P = this.particles, spark = Particles.wholeTile(T_FLAME), smoke = Particles.wholeTile(T_SMOKE), on = CONFIG.graphics.particles;
    const dot = Particles.tileBit(BLOCKS[B.SNOW].tex[2], 2);   // (blanca: con la de la llama, los azules y los verdes salían naranjas)
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.x += r.vx * dt; r.z += r.vz * dt; r.y += 24 * dt;
      r.trail -= dt;
      if (on && r.trail <= 0) {
        r.trail = 0.02;
        P.spawn({ x: r.x, y: r.y, z: r.z, vx: (Math.random() - 0.5) * 0.6, vy: -1.5, vz: (Math.random() - 0.5) * 0.6, life: 0.5, size: 0.12, grav: 2, uv: spark, r: 1, g: 0.85, b: 0.5, kind: 2 });
        if (Math.random() < 0.3) P.spawn({ x: r.x, y: r.y - 0.3, z: r.z, vx: 0, vy: 0, vz: 0, life: 1.2, size: 0.3, grow: 0.6, drag: 1, uv: smoke, r: 0.7, g: 0.7, b: 0.7, kind: 1 });
      }
      if (r.y < r.top) continue;
      this.rockets.splice(i, 1);
      const p = this.player.pos, dist = Math.hypot(p.x - r.x, p.y - r.y, p.z - r.z);
      Sound.explosion(dist + 14, 3);
      if (r.done) r.done();
      if (!on) continue;
      const add = (vx, vy, vz, c, life, size, grav, drag) => P.spawn({ x: r.x, y: r.y, z: r.z, vx: vx * r.big, vy: vy * r.big, vz: vz * r.big, life, size: size * r.big * 0.62, grav, drag, uv: dot, r: c[0], g: c[1], b: c[2], kind: 2 });
      const dirs = (n, f) => { for (let k = 0; k < n; k++) { const u = r.rnd() * 2 - 1, a = r.rnd() * Math.PI * 2, q = Math.sqrt(1 - u * u); f(Math.cos(a) * q, u, Math.sin(a) * q, k); } };
      if (r.burst === 'sphere') dirs(150, (a, b, c, k) => { const s = 9 + r.rnd() * 2; add(a * s, b * s, c * s, k % 2 ? r.c1 : r.c2, 2.4 + r.rnd() * 0.9, 0.42, 1.6, 1.1); });
      else if (r.burst === 'willow') dirs(130, (a, b, c) => { const s = 6 + r.rnd() * 2; add(a * s, b * s + 1, c * s, [1, 0.78 + r.rnd() * 0.15, 0.35], 4.5 + r.rnd() * 1.5, 0.34, 2.2, 1.5); });
      else if (r.burst === 'ring') {
        const tx = r.rnd() * 1.2 - 0.6, tz = r.rnd() * 1.2 - 0.6;
        for (let k = 0; k < 90; k++) { const a = (k / 90) * Math.PI * 2, s = 10; const vx = Math.cos(a) * s, vz = Math.sin(a) * s; add(vx, vx * tx + vz * tz, vz, r.c1, 2.5 + r.rnd() * 0.5, 0.44, 1.3, 1.1); }
        dirs(30, (a, b, c) => add(a * 3, b * 3, c * 3, r.c2, 1.8, 0.36, 1.3, 1.3));
      } else dirs(110, (a, b, c) => { const s = 7 + r.rnd() * 4; add(a * s, b * s, c * s, [1, 1, 0.9], 1.2 + r.rnd() * 1.6, 0.24, 2, 1.4); });
    }
  }

  // ---------- Explosivos (versión 12, blocks-v12.js: BOOM12) ----------
  // Enciende el explosivo de (x, y, z): estalla a los fuse segundos (processTick). quiet: sin el siseo (el detonador, en
  // cadena). Mientras arde, chispas y humo arriba (updateArmed).
  armExplosive(x, y, z, fuse, quiet) {
    const k = this.cellKey(x, y, z), d = BLOCKS[this.world.get(x, y, z)];
    if (!d.explosive) return;
    this.armed = this.armed || new Map();
    if (this.armed.has(k)) return;
    this.armed.set(k, { x, y, z, at: this.ticker.time + fuse });
    this.ticker.schedule(k, fuse);
    if (!quiet) Sound.fizz();
  }
  updateArmed(dt) {
    if (!this.armed || !this.armed.size) return;
    this.armedT = (this.armedT || 0) - dt;
    if (this.armedT > 0) return;
    this.armedT = 0.07;
    const w = this.world, spark = Particles.wholeTile(T_FLAME), smoke = Particles.wholeTile(T_SMOKE);
    for (const [k, a] of this.armed) {
      if (!BLOCKS[w.get(a.x, a.y, a.z)].explosive) { this.armed.delete(k); continue; }
      const E = BLOCKS[w.get(a.x, a.y, a.z)].explosive;
      if (E.super) {
        const left = Math.ceil(a.at - this.ticker.time), p = this.player.pos;
        if (left !== a.shown && left > 0 && Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z) < 200) { a.shown = left; this.toast('¡Súper TNT! ' + left + '…'); Sound.click(); }
      }
      if (!CONFIG.graphics.particles) continue;
      const top = a.y + (BLOCKS[w.get(a.x, a.y, a.z)].explosive.mine ? 0.2 : 0.85);
      this.particles.spawn({ x: a.x + 0.5, y: top, z: a.z + 0.5, vx: (Math.random() - 0.5) * 1.5, vy: 1 + Math.random() * 1.5, vz: (Math.random() - 0.5) * 1.5, life: 0.35, size: 0.12, grav: 4, uv: spark, r: 1, g: 0.9, b: 0.5, kind: 2 });
      if (Math.random() < 0.4) this.particles.spawn({ x: a.x + 0.5, y: top + 0.1, z: a.z + 0.5, vx: 0, vy: 0.6, vz: 0, life: 1, size: 0.25, grow: 0.5, drag: 1, uv: smoke, r: 0.8, g: 0.8, b: 0.8, kind: 1 });
    }
  }
  // Minas: estallan al pisarlas.
  checkMines() {
    const p = this.player.pos, w = this.world, x = Math.floor(p.x), y = Math.floor(p.y + 0.05), z = Math.floor(p.z);
    if (!w.inBounds(x, y, z) || this.player.flying) return;
    const d = BLOCKS[w.get(x, y, z)];
    if (!d.explosive || !d.explosive.mine || (this.armed && this.armed.has(this.cellKey(x, y, z)))) return;
    if (!CONFIG.physics.tntExplodes) return;
    Sound.click();
    this.armExplosive(x, y, z, d.explosive.fuse, true);
  }
  // Una esfera de alambre un momento: hasta dónde llega la carga de demolición.
  showBlastRadius(x, y, z, r) {
    const drop = (q) => { this.scene.remove(q); q.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); };
    if (this.blastPreview) drop(this.blastPreview);
    // (Tres círculos: uno tumbado y dos de pie; una esfera de alambre entera lía más que ayuda.)
    const m = new THREE.Group(), mat = new THREE.LineBasicMaterial({ color: 0xff5030, transparent: true, opacity: 0.85, depthTest: false }), pts = [];
    for (let i = 0; i < 96; i++) { const a = (i / 96) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)); }
    const ring = new THREE.BufferGeometry().setFromPoints(pts);
    for (const [rx, rz] of [[0, 0], [Math.PI / 2, 0], [0, Math.PI / 2]]) { const l = new THREE.LineLoop(ring.clone(), mat); l.rotation.set(rx, 0, rz); l.renderOrder = 10; m.add(l); }
    ring.dispose();
    m.position.set(x + 0.5, y + 0.5, z + 0.5);
    this.scene.add(m);
    this.blastPreview = m;
    clearTimeout(this.blastPreviewT);
    this.blastPreviewT = setTimeout(() => { if (this.blastPreview === m) { drop(m); this.blastPreview = null; } }, 2500);
  }
  // La explosión de un explosivo de BOOM12 (def.explosive: kind, r, fire, depth...).
  blastAt(x, y, z, def) {
    const w = this.world, E = def.explosive, k = this.cellKey(x, y, z);
    let r = E.r;
    if (E.radii) r = E.radii[w.shape.has(k) ? w.shape.get(k) : E.radii.indexOf(E.r)] || E.r;
    if (E.kind !== 'show') { this.villagers.alarm(x, z, 25 + r * 4); this.survival.blast(x + 0.5, y + 0.5, z + 0.5, r); }
    this.carts.blastNear(x + 0.5, y + 0.5, z + 0.5, r);   // (las vagonetas con TNT, en cadena)
    const cx = x + 0.5, cy = y + 0.5, cz = z + 0.5, wet = DIRS6.some((d) => BLOCKS[w.get(x + d[0], y + d[1], z + d[2])].liquid);
    // (Lo roto, como números de celda: con la súper TNT pueden ser más de un millón. Lo que estalla en cadena, después.)
    let cells = new Int32Array(1024), nc = 0;
    const chain = [], liquids = [];   // (el agua y la lava de dentro: solo se las lleva una explosión grande, ver abajo)
    const take = (tx, ty, tz) => {
      if (!w.inBounds(tx, ty, tz)) return;
      const i = this.cellKey(tx, ty, tz), t = w.data[i];
      if (t !== B.AIR && BLOCKS[t].liquid) { liquids.push(i); return; }
      if (t === B.AIR || t === B.BEDROCK || t === B.OBSIDIAN || t === B.TNT_LIT || i === k) return;
      if (t === B.TNT || BLOCKS[t].explosive) { chain.push([tx, ty, tz, t]); return; }
      if (nc === cells.length) { const c2 = new Int32Array(cells.length * 2); c2.set(cells); cells = c2; }
      cells[nc++] = i;
    };
    if (E.kind !== 'show' && !wet) {
      if (E.kind === 'cut') {
        // La rebanada (dos de alto: la de la carga y la de encima), centrada dentro de lo que tiene detrás (a r de la cara).
        const [ddx, ddz] = DIR_XZ[E.dir], ox = x + ddx * r, oz = z + ddz * r, Rc = Math.ceil(r);
        for (let dy = 0; dy <= 1; dy++) for (let dz = -Rc; dz <= Rc; dz++) for (let dx = -Rc; dx <= Rc; dx++) if (Math.hypot(dx, dz) <= r + 0.5) take(ox + dx, y + dy, oz + dz);
      } else if (E.kind === 'drill') {
        // Un pozo hacia abajo (y un poco de boca arriba).
        const R = Math.ceil(E.r);
        for (let dy = 1; dy >= -E.depth; dy--) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) if (Math.hypot(dx, dz) <= E.r * (0.85 + Math.random() * 0.2) && (dx || dz || dy)) take(x + dx, y + dy, z + dz);
      } else {
        const R = Math.ceil(r);
        for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) if (Math.sqrt(dx * dx + dy * dy + dz * dz) <= r * (0.75 + Math.random() * 0.3)) take(x + dx, y + dy, z + dz);
      }
    }
    // Lo roto: de uno en uno si son pocos (como la TNT: lo de alrededor se entera, cae la arena...); muchos, de una vez.
    const sx = w.sx, sz = w.sz, at = (i) => [i % sx, Math.floor(i / (sx * sz)), Math.floor(i / sx) % sz];
    // (Unos cuantos de lo roto, para los cascotes que salen volando: debris.js. Los de fuera, que se vean.)
    if (nc && E.kind !== 'show') {
      const sample = [];
      for (let j = 0; j < Math.min(nc, 300); j++) { const i = cells[nc <= 300 ? j : Math.floor(Math.random() * nc)], [a, b, c] = at(i); sample.push([a, b, c, w.data[i]]); }
      this.debris.burst(cx, cy, cz, sample, E.kind === 'drill' ? Math.min(r, 3) : r);
    }
    if (nc > 700) {
      // Una explosión así se lleva también el agua y la lava que pilla: si no, se quedaban en el aire en mitad del cráter.
      this.bulk((q) => {
        q(x, y, z, B.AIR);
        for (let j = 0; j < nc; j++) { const [a, b, c] = at(cells[j]); q(a, b, c, B.AIR); }
        for (const i of liquids) { const [a, b, c] = at(i); q(a, b, c, B.AIR); }
      });
      // (bulk no avisa a los derrumbes: lo que queda suelto en el cráter, se mira aquí, de una vez.)
      let ax = x, ay = y, az = z, bx = x, by = y, bz = z;
      for (let j = 0; j < nc; j++) { const [a, b, c] = at(cells[j]); if (a < ax) ax = a; if (a > bx) bx = a; if (b < ay) ay = b; if (b > by) by = b; if (c < az) az = c; if (c > bz) bz = c; }
      this.collapse.sweepBox(ax, ay, az, bx, by, bz);
      // (Ni al agua: la del borde del cráter se quedaba como una pared colgando. Se pone a correr y cae dentro.)
      const hole = (i) => { const [a, b, c] = at(i); for (const d of DIRS6) { const ta = a + d[0], tb = b + d[1], tc = c + d[2]; if (w.inBounds(ta, tb, tc) && (BLOCKS[w.get(ta, tb, tc)].liquid || w.wetAt(ta, tb, tc))) this.notify(ta, tb, tc); } };
      for (let j = 0; j < nc; j++) hole(cells[j]);
      for (const i of liquids) hole(i);
      // (Y lo que se apoyaba en lo quitado y no es estructura —vías, antorchas, plantas...—: a mirar si sigue apoyado.)
      const data = w.data, sxz = sx * sz;
      for (let j = 0; j < nc; j++) {
        const i = cells[j];
        for (const n of [i + sxz, i + 1, i - 1, i + sx, i - sx]) if (n >= 0 && n < data.length && BLOCKS[data[n]].canStay) this.ticker.schedule(n, 0.05 + Math.random() * 0.3);
      }
    } else {
      this.collapse.startViolent();
      this.setBlock(x, y, z, B.AIR);
      for (let j = 0; j < nc; j++) { const [a, b, c] = at(cells[j]); this.setBlock(a, b, c, B.AIR); }
      this.collapse.endViolent();
    }
    for (const [a, b, c, t] of chain) { const f = 0.3 + Math.random() * 0.6 + Math.hypot(a - x, b - y, c - z) * 0.02; if (t === B.TNT) this.igniteTnt(a, b, c, f); else this.armExplosive(a, b, c, f, true); }
    // Fuego: el barril, un poco; la incendiaria, mucho y más lejos.
    if (E.fire && CONFIG.physics.fireSpreads !== false && !wet) {
      const rf = E.kind === 'fire' ? E.fire : r + 1, prob = E.kind === 'fire' ? 0.5 : E.fire, F = Math.ceil(rf);
      for (let dy = -F; dy <= F; dy++) for (let dz = -F; dz <= F; dz++) for (let dx = -F; dx <= F; dx++) {
        if (Math.sqrt(dx * dx + dy * dy + dz * dz) > rf || Math.random() > prob) continue;
        const tx = x + dx, ty = y + dy, tz = z + dz;
        if (w.inBounds(tx, ty, tz) && w.get(tx, ty, tz) === B.AIR && BLOCKS[w.get(tx, ty - 1, tz)].solid) this.setBlock(tx, ty, tz, B.FIRE);
      }
    }
    // Humo, fogonazo (el petardo: chispas de colores hacia arriba) y ruido.
    if (CONFIG.graphics.particles) {
      const smoke = Particles.wholeTile(T_SMOKE), flame = Particles.wholeTile(T_FLAME), n = E.kind === 'show' ? 0 : Math.min(E.super ? 420 : 160, 20 + r * 12);
      // (Las grandes llevan su propio humo, blastfx.js: aquí solo las chispas.)
      const bigFx = E.kind !== 'cut' && E.kind !== 'drill' && r >= BLASTFX.minR;
      if (E.super && !bigFx) for (let i = 0; i < 120; i++) {
        const a = (i / 120) * Math.PI * 2, s = 6 + r * 0.5;
        this.particles.spawn({ x: cx, y: cy, z: cz, vx: Math.cos(a) * s, vy: 0.3, vz: Math.sin(a) * s, life: 2 + Math.random(), size: 1.2 + r * 0.03, grow: 1, drag: 0.8, uv: smoke, r: 0.75, g: 0.72, b: 0.7, kind: 1 });
      }
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = Math.random() * (2 + r);
        if (!bigFx) this.particles.spawn({ x: cx, y: cy, z: cz, vx: Math.cos(a) * s, vy: Math.random() * (2 + r * 0.6), vz: Math.sin(a) * s, life: 1.5 + Math.random() * (1 + r * 0.1), size: 0.8 + Math.random() * (0.4 + r * 0.08), grow: 0.6, drag: 1.5, uv: smoke, r: 0.85, g: 0.85, b: 0.85, kind: 1 });
        if (i % 3 === 0) this.particles.spawn({ x: cx, y: cy, z: cz, vx: Math.cos(a) * s * 1.5, vy: Math.random() * 4, vz: Math.sin(a) * s * 1.5, life: 0.4, size: 0.7 + r * 0.05, uv: flame, r: 1, g: 1, b: 1, kind: 2 });
      }
      if (E.kind === 'show') {
        const cols = [[1, 0.3, 0.3], [0.3, 1, 0.4], [0.4, 0.6, 1], [1, 0.9, 0.3], [1, 0.4, 1]];
        for (let i = 0; i < 90; i++) {
          const a = Math.random() * Math.PI * 2, e = Math.random() * 0.9 + 0.3, s = 3 + Math.random() * 3, c = cols[i % cols.length];
          this.particles.spawn({ x: cx, y: cy + 0.3, z: cz, vx: Math.cos(a) * Math.cos(e) * s, vy: 5 + Math.sin(e) * s, vz: Math.sin(a) * Math.cos(e) * s, life: 1 + Math.random() * 0.6, size: 0.18, grav: 5, uv: flame, r: c[0], g: c[1], b: c[2], kind: 2 });
        }
      }
    }
    const p = this.player, dx = p.pos.x - cx, dy = p.pos.y + 0.9 - cy, dz = p.pos.z - cz, dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (E.kind !== 'show') this.winter.smash(cx, cy, cz, Math.min(40, r + 1));
    Sound.explosion(dist, E.kind === 'show' ? 1.5 : E.kind === 'drill' ? Math.max(3, r) : r);
    // Las grandes: fogonazo, bola de fuego y humo que tapa el cráter mientras se rehace (blastfx.js).
    if (E.kind !== 'show' && E.kind !== 'cut' && E.kind !== 'drill' && r >= BLASTFX.minR && CONFIG.graphics.particles) this.blastFx.start(cx, cy, cz, r, !!E.super);
    if (E.kind !== 'show') this.shake(Math.min(0.6, 0.04 + r * 0.025) * Math.max(0, 1 - dist / (r * 6 + 10)), Math.min(2.5, 0.4 + r * 0.04));
    if (E.kind !== 'show' && dist < r * 2 && dist > 0.01) {
      const kk = (1 - dist / (r * 2)) * Math.min(24, 10 + r * 1.5);
      p.vel.x += (dx / dist) * kk; p.vel.y += (dy / dist) * kk * 0.6 + kk * 0.3; p.vel.z += (dz / dist) * kk;
    }
  }

  // Que tiemble la vista (explosiones, derrumbes): amp, cuánto; dur, cuánto dura. Si ya tiembla más, nada.
  shake(amp, dur) {
    if (!(amp > 0.005)) return;
    if (amp > (this.shakeAmp || 0) * (this.shakeT || 0) / (this.shakeDur || 1)) { this.shakeAmp = amp; this.shakeT = dur; this.shakeDur = dur; }
  }

  // Explosión de TNT: rompe una esfera irregular, enciende otras TNT, empuja al jugador.
  explode(x, y, z) {
    const w = this.world, r = CONFIG.physics.tntPower;
    this.villagers.alarm(x, z, 25 + r * 4); this.survival.blast(x + 0.5, y + 0.5, z + 0.5, r);
    this.carts.blastNear(x + 0.5, y + 0.5, z + 0.5, r);   // (las vagonetas con TNT, en cadena)
    this.collapse.startViolent();
    this.setBlock(x, y, z, B.AIR);
    const cx = x + 0.5, cy = y + 0.5, cz = z + 0.5;
    // Bajo el agua o junto a la lava no rompe bloques (como en Minecraft).
    const wet = DIRS6.some((d) => BLOCKS[w.get(x + d[0], y + d[1], z + d[2])].liquid);
    const gone = [];   // (lo roto: de ahí salen los cascotes, debris.js)
    if (!wet) {
      const R = Math.ceil(r);
      for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d > r * (0.7 + Math.random() * 0.35)) continue;
        const tx = x + dx, ty = y + dy, tz = z + dz;
        if (!w.inBounds(tx, ty, tz)) continue;
        const t = w.get(tx, ty, tz);
        if (t === B.AIR || BLOCKS[t].liquid || t === B.BEDROCK || t === B.OBSIDIAN || t === B.TNT_LIT) continue;
        if (t === B.TNT) { this.igniteTnt(tx, ty, tz, 0.4 + Math.random() * 0.8); continue; }
        if (BLOCKS[t].explosive) { this.armExplosive(tx, ty, tz, 0.3 + Math.random() * 0.6, true); continue; }
        gone.push([tx, ty, tz, t]);
        this.setBlock(tx, ty, tz, B.AIR);
      }
    }
    this.collapse.endViolent();
    this.debris.burst(cx, cy, cz, gone, r);
    // Humo y fogonazo.
    if (CONFIG.graphics.particles) {
      const smoke = Particles.wholeTile(T_SMOKE), flame = Particles.wholeTile(T_FLAME);
      for (let i = 0; i < 40; i++) {
        const a = Math.random() * Math.PI * 2, s = Math.random() * 4;
        this.particles.spawn({ x: cx, y: cy, z: cz, vx: Math.cos(a) * s, vy: Math.random() * 3, vz: Math.sin(a) * s, life: 1.5 + Math.random(), size: 0.8 + Math.random() * 0.6, grow: 0.6, drag: 1.5, uv: smoke, r: 0.85, g: 0.85, b: 0.85, kind: 1 });
        if (i % 3 === 0) this.particles.spawn({ x: cx, y: cy, z: cz, vx: Math.cos(a) * s * 1.5, vy: Math.random() * 4, vz: Math.sin(a) * s * 1.5, life: 0.4, size: 0.7, uv: flame, r: 1, g: 1, b: 1, kind: 2 });
      }
    }
    // Empujón al jugador.
    const p = this.player, dx = p.pos.x - cx, dy = p.pos.y + 0.9 - cy, dz = p.pos.z - cz;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (r >= BLASTFX.minR && !wet && CONFIG.graphics.particles) this.blastFx.start(cx, cy, cz, r, r >= 30);
    this.winter.smash(cx, cy, cz, r + 1);
    Sound.explosion(dist, r);
    this.shake(Math.min(0.35, 0.05 + r * 0.03) * Math.max(0, 1 - dist / (r * 6 + 10)), 0.6);
    if (dist < r * 2 && dist > 0.01) {
      const k = (1 - dist / (r * 2)) * 16;
      p.vel.x += (dx / dist) * k; p.vel.y += (dy / dist) * k * 0.6 + k * 0.3; p.vel.z += (dz / dist) * k;
    }
  }

  pickBlock() {
    const h = this.target;
    if (!h) return;
    const main = BLOCKS[h.id].ghost ? siegeMainOf(this.world.getFn, h.x, h.y, h.z) : null;
    if (BLOCKS[h.id].ghost && !main) return;
    const pv = !main && h.n && !this.player.sneaking ? this.world.paintAt(h.x, h.y, h.z, this.faceOfNormal(h.n)) : 0;
    let painted = pv ? PV.id(pv) || (PV.decal(pv) !== INNER_NONE ? PV.decal(pv) : 0) : 0;
    // En un bloque pintado: el primer clic copia la pintura; otro clic en la misma cara, con esa pintura ya en la mano,
    // copia el bloque (y otro, otra vez la pintura). Apuntando a otro sitio, se empieza por la pintura.
    const spot = h.n ? this.cellKey(h.x, h.y, h.z) + ':' + this.faceOfNormal(h.n) : '';
    if (painted && this.lastPickSpot === spot && this.hotbar[this.slot] === painted) painted = 0;
    this.lastPickSpot = spot;
    const item = painted || itemOf(main ? this.world.get(main[0], main[1], main[2]) : h.id);
    // Pieza de cúpula o bóveda: también su forma, para ponerla igual (placeBlock).
    if (!painted && BLOCKS[h.id].shapeCarrier) { const c = this.world.shape.get(this.cellKey(h.x, h.y, h.z)); this.pickShape = c === undefined ? null : { id: h.id, code: c }; }
    if (this.survival.on) { this.bag.pick(item); return; }
    const i = this.hotbar.indexOf(item);
    if (i >= 0) this.selectSlot(i);
    else { this.hotbar[this.slot] = item; this.updateHotbar(); this.showBlockName(BLOCKS[item].name); }
  }

  // ---------- Bucle principal ----------
  start() {
    this.last = performance.now();
    // Si algo falla en un fotograma, se avisa y el juego sigue (antes se quedaba congelado).
    const loop = (now) => {
      try { this.frame(now); } catch (err) {
        console.error(err);
        ErrorLog.report(err && err.stack ? err.stack : err);
        if (!this.lastLoopError || now - this.lastLoopError > 10000) { this.lastLoopError = now; try { this.toast('Error interno (el juego sigue): ' + err.message); } catch (e) { /* nada */ } }
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  // ¿Va montado en algo que lo lleva? (Lo de antes —vagonetas, barcas, trineo— va aparte.)
  get mounted() { return this.museum.tour ? this.museum : this.horses.on ? this.horses : this.zips.on ? this.zips : this.glider.on ? this.glider : this.balloons.busy ? this.balloons : null; }

  frame(now) {
    const dt = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;
    if (this.autoResChanged) this.applyPixelRatio();
    this.frames++;
    this.fpsTime += dt;
    if (this.fpsTime >= 0.5) { this.fps = Math.round(this.frames / this.fpsTime); this.frames = 0; this.fpsTime = 0; }
    if (this.editor) { this.editor.frame(dt); return; }
    if (!this.world) { this.render(); return; }
    const tf0 = performance.now();   // medición del fotograma (F3): ver profile()

    const p = this.player, k = this.keys;
    if (this.playing) {
      const ctl = {
        forward: k.KeyW || k.ArrowUp, back: k.KeyS || k.ArrowDown,
        left: k.KeyA || k.ArrowLeft, right: k.KeyD || k.ArrowRight,
        jump: k.Space, sneak: k.ShiftLeft || k.ShiftRight, sprint: k.KeyQ || this.sprintTap,
      };
      this.survival.limit(ctl);
      if (this.mounted) this.mounted.drive(dt, ctl); else if (this.boats.busy) this.boats.drive(dt, ctl); else if (this.sleigh.on) this.sleigh.drive(dt, ctl); else if (this.carts.riding) this.carts.drive(dt, ctl); else if (this.seat) this.updateSeat(dt, ctl); else { p.update(dt, ctl, this.world); this.carts.collidePlayer(); this.lifts.collidePlayer(); }
      if (!p.sprinting) this.sprintTap = false;
      // Al correr la vista se abre un poco, como en Minecraft.
      this.zooming = !!k.KeyZ;   // (en el modo construcción, Z no llega aquí: marca una esquina)
      const fovTarget = this.zooming ? CONFIG.player.fov / CONFIG.view.zoomFactor : CONFIG.player.fov + (p.sprinting ? CONFIG.player.sprintFovBoost : 0);
      if (Math.abs(this.camera.fov - fovTarget) > 0.05) {
        this.camera.fov += (fovTarget - this.camera.fov) * Math.min(1, dt * 10);
        this.camera.updateProjectionMatrix();
      }
      this.survival.update(dt);
      if (p.pos.y < -20 && !this.survival.on) this.respawn();
      if (!this.mouse[0] && this.breaking) { this.breaking = null; this.showCrack(null); }

      if (this.siege.on || this.sleigh.on) { /* el ratón es de la máquina (o de los regalos) */ }
      else if (this.mouse[0] && this.siege.heldWeapon()) this.siege.useWeapon(this.siege.heldWeapon());
      else if (this.mouse[0] && !this.targetMob && !this.targetCart && !this.targetLift) this.updateBreaking(dt);
      else if (this.mouse[0] || this.mouse[2]) {
        this.mouseTimer -= dt;
        if (this.mouseTimer <= 0) { this.doMouseAction(this.mouse[0] ? 0 : 2); this.mouseTimer = CONFIG.building.repeatDelay; }
      }
      if (!this.net.isClient) {
        // Crecimiento (hierba, cobre, cactus, brotes...) a ritmo fijo de 60 tandas por segundo: antes iba una por
        // fotograma, y a 144 fps todo crecía más del doble de rápido que a 60. Como mucho 4 por fotograma.
        this.tickAcc = Math.min(4, (this.tickAcc || 0) + dt * 60);
        while (this.tickAcc >= 1) { this.tickAcc--; this.randomTicks(); }
        this.farm.update(dt); this.places.update(dt);
        this.updatePlates(dt);
        this.updateSensors(dt);
        this.updateAutos(dt);
      }
      if (this.time.mode === 'ciclo') { const t = this.time.t + dt / (CONFIG.time.dayLengthMinutes * 60); if (t >= 1) this.time.day = (this.time.day || 0) + 1; this.time.t = t % 1; }

      this.autosaveTimer += dt;
      if (CONFIG.game.autosaveMinutes > 0 && this.autosaveTimer > CONFIG.game.autosaveMinutes * 60) { this.autosaveTimer = 0; this.autosave(); }
    }

    if (this.survival.flash > 0) { this.survival.flash -= dt * 2.5; this.survival.draw(); }
    const tf1 = performance.now();
    this.ticker.time += dt;
    if (this.net.isClient) this.ticker.due(100000); // el agua, el fuego... los simula el anfitrión
    else { for (const key of this.ticker.due(3000)) this.processTick(key); this.collapse.update(dt); }
    this.bag.tell(dt);
    this.net.update(dt);
    const tf2 = performance.now();
    {
      const d = RENDER_DISTANCES[this.renderDist].d;
      if (this.zooming && d < 1000) {
        const cam = this.camera, dir = new THREE.Vector3();
        cam.getWorldDirection(dir);
        // (con el ángulo del zoom ya cerrado, no el de mientras se cierra: si no, al principio cogería de más)
        const L = Math.hypot(dir.x, dir.z) || 1, half = (CONFIG.player.fov / CONFIG.view.zoomFactor * cam.aspect / 2) * Math.PI / 180 * 1.3;
        this.chunks.setCone({ x: dir.x / L, z: dir.z / L, cos: Math.cos(Math.min(1.2, half)), far: Math.min(d * CONFIG.view.zoomFactor, Math.max(this.fogFar, d)) });
        this.zoomConeT = (this.zoomConeT || 0) - dt;
        if (this.zoomConeT <= 0) { this.zoomConeT = 0.25; this.chunks.updateVisibility(p.pos, d); if (this.env) this.env.setHorizonInner(this.chunks.coneReady(p.pos, d)); }
      } else if (this.chunks.cone) {
        this.chunks.setCone(null); this.chunks.updateVisibility(p.pos, d);
        if (this.env) this.env.setHorizonInner(d);
      }
    }
    this.updateArmed(dt);
    this.updateFireworks(dt);
    if (!this.net.isClient) this.updateLogic();
    if (this.powerLater && this.powerLater.length) { const l = this.powerLater; this.powerLater = []; for (const [a, b, c] of l) this.updatePower(a, b, c); }
    if (this.playing) this.checkMines();
    if (!this.glDown) this.chunks.update(p.pos, 6, RENDER_DISTANCES[this.renderDist].d);
    this.gpuCheck(dt);

    this.visTimer -= dt;
    if (this.visTimer <= 0) { this.visTimer = 0.3; this.chunks.updateVisibility(p.pos, RENDER_DISTANCES[this.renderDist].d); }
    const tf3 = performance.now();

    // Cámara
    let eye = p.eye;
    const rc = this.carts.riding;
    if (rc && rc.up) {
      // En la vagoneta vas sentado dentro: la vista se inclina con ella entera (cuestas y peralte), poco a poco para que
      // no dé tirones al pasar de un tramo a otro, y los ojos van a lo largo de su «arriba» (en una cuesta muy empinada,
      // en vertical quedarían fuera, por detrás y encima de ella).
      const up = new THREE.Vector3(rc.up[0], rc.up[1], rc.up[2]).normalize();
      const want = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
      if (!this.cartTilt || !this.cartTiltOn) this.cartTilt = want.clone(); else this.cartTilt.slerp(want, 1 - Math.exp(-dt * 12));
      this.cartTiltOn = true;
      const tu = new THREE.Vector3(0, 1, 0).applyQuaternion(this.cartTilt), h = 0.2 + CONFIG.player.eyeHeight;
      eye = rc.rail ? new THREE.Vector3(...this.carts.trainEye(rc)) : new THREE.Vector3(rc.x + tu.x * h, rc.y + tu.y * h, rc.z + tu.z * h);
      this.camera.position.copy(eye);
      this.camera.quaternion.copy(this.cartTilt).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(p.pitch, p.yaw, 0, 'YXZ')));
    } else {
      this.cartTiltOn = false;
      this.camera.position.copy(eye);
      this.camera.rotation.set(p.pitch, p.yaw, 0);
    }
    this.camera.updateMatrixWorld();

    // Objetivo (siempre desde los ojos del personaje, también en tercera persona)
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    this.updateThirdPerson(dt, eye, dir);
    this.siege.aimCamera(dt);
    // Temblor de la vista tras una explosión (blastAt): se va apagando.
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.shakeAmp * Math.max(0, this.shakeT / this.shakeDur);
      this.camera.position.x += (Math.random() - 0.5) * a; this.camera.position.y += (Math.random() - 0.5) * a; this.camera.position.z += (Math.random() - 0.5) * a;
      this.camera.updateMatrixWorld();
    }
    this.target = raycast(this.world, eye, dir, CONFIG.building.reach);
    this.lastEye = eye;
    this.lastDir = dir;
    // ¿Apuntas a un animal más cerca que el bloque?
    const mh = this.mobs.raycast(eye, dir, CONFIG.building.reach);
    this.targetMob = mh && (!this.target || mh.t < this.target.t) ? mh.mob : null;
    if (this.targetMob) this.target = null;
    // ¿Y a una vagoneta (carts.js) más cerca que lo demás?
    const ch = this.carts.raycast(eye, dir, CONFIG.building.reach);
    this.targetCart = ch && (!this.target || ch.t < this.target.t) && (!mh || !this.targetMob || ch.t < mh.t) ? ch.cart : null;
    if (this.targetCart) { this.target = null; this.targetMob = null; }
    // ¿Y a un ascensor (lifts.js)?
    const lh = this.lifts.raycast(eye, dir, CONFIG.building.reach);
    this.targetLift = lh && (!this.target || lh.t < this.target.t) && !this.targetCart && (!mh || !this.targetMob || lh.t < mh.t) ? lh.lift : null;
    if (this.targetLift) { this.target = null; this.targetMob = null; }
    if (this.sleigh.on) this.target = this.targetMob = this.targetCart = this.targetLift = null;   // (desde el trineo solo se lanzan regalos)
    // Telémetro de la mira: llega más lejos que la mano, así que recorre hasta
    // CONFIG.view.aimMaxDist bloques; solo se calcula si se va a ver (zoom o F3).
    this.aim = (this.zooming || this.showDebug) ? this.aimAt(eye, dir) : null;
    this.updateZoomInfo();
    if (this.target && !this.captureMode) {   // (en las capturas de revisión, sin el recuadro)
      this.selection.visible = true;
      this.selection.position.set(this.target.x + 0.5, this.target.y + 0.5, this.target.z + 0.5);
    } else this.selection.visible = false;

    this.updateBuildVisuals();
    this.updatePaintPreview();
    this.updateEffects(dt);
    this.siege.update(dt);
    this.ambient.update(dt);
    this.movers.update(dt);
    this.nature.update(dt, eye);
    if (CONFIG.game.compass) this.compass.update(this.player.yaw);
    if (this.playing && CONFIG.game.minimap) this.minimap.update(dt, this.world, this.player, this.net.active ? this.net.others() : []);
    // Con el mapa abierto en multijugador, los demás se mueven: se redibuja dos veces por segundo.
    if (this.mapOpen && this.net.active) { this.mapTimer = (this.mapTimer || 0) - dt; if (this.mapTimer <= 0) { this.mapTimer = 0.5; this.drawMap(); } }
    if (this.net.isClient) this.mobs.updateRemote(dt, this.player, (x, y, z) => this.brightnessAt(x, y, z));
    else if (this.playing || this.net.isHost) { this.mobs.eyes = this.net.active ? this.net.bodies() : null; if (this.mobs.enabled && Mobs.allows('villager') && CONFIG.mobs.villageLife !== false) this.villagers.update(dt); this.mobs.update(dt, this.world, this.player, (x, y, z) => this.brightnessAt(x, y, z)); }
    if (this.playing) this.fishing.update(dt);
    if (this.playing || this.net.active) { this.horses.update(dt); this.zips.update(dt); this.glider.update(dt); this.balloons.update(dt); this.games.update(dt); }
    if (this.playing) this.prog.update(dt);
    if (this.playing || this.net.active) this.herd.update(dt);
    if (this.net.isClient) this.monsters.updateRemote(dt); else if (this.playing || this.net.isHost) this.monsters.update(dt);
    if (this.playing) { this.carts.update(dt); this.lifts.update(dt); }
    this.catenary.update(dt);
    Towns.update(this, dt);
    this.decor.update(dt);
    this.sleigh.update(dt);
    this.debris.update(dt);
    this.collapse.rumble();
    Sound.flushHits();   // (los golpes de cascotes y escombros de este momento, juntos)
    this.treeFall.update(dt);
    this.blastFx.update(dt);
    this.tools.update(dt);
    this.updateHand(dt);
    this.updateEnvironment(dt, eye);
    const tf4 = performance.now();
    if (this.showDebug) this.updateDebug();
    this.render();
    this.profile(dt, tf0, tf1, tf2, tf3, tf4, performance.now());
  }

  // Medición del fotograma para F3: cuánto tarda cada parte (media y pico del último segundo, en ms). «Total» es el tiempo
  // real de un fotograma al siguiente (sin el límite de 50 ms que usa la física); «espera», lo que dura de más sobre lo
  // medido: la tarjeta gráfica, el navegador o el recolector de basura (con la pantalla a 60 Hz, unos 16 ms es normal).
  profile(dt, t0, t1, t2, t3, t4, t5) {
    const P = this.prof || (this.prof = { acc: {}, max: {}, n: 0, time: 0, show: null, uploads: 0, last: 0 });
    const parts = { logica: t1 - t0 + (t4 - t3), red: t2 - t1, trozos: t3 - t2, dibujo: t5 - t4 };
    parts.total = P.last ? t0 - P.last : t5 - t0;
    parts.espera = Math.max(0, parts.total - (t5 - t0));
    P.last = t0;
    this.noteStutter(parts);
    this.watchResolution(parts);
    for (const [k, v] of Object.entries(parts)) { P.acc[k] = (P.acc[k] || 0) + v; P.max[k] = Math.max(P.max[k] || 0, v); }
    P.n++; P.time += parts.total / 1000;   // segundos reales, no los de la física
    if (P.time >= 1) {
      P.show = {};
      for (const k of Object.keys(P.acc)) P.show[k] = [P.acc[k] / P.n, P.max[k]];
      P.show.uploads = this.chunks ? this.chunks.uploads || 0 : 0;
      if (this.chunks) this.chunks.uploads = 0;
      this.stutterSecond(P.n / P.time);
      P.acc = {}; P.max = {}; P.n = 0; P.time = 0;
      this.flushStutters(false);
    }
  }

  // ---------- Registro de tirones (saves/tirones.txt) ----------
  // Cada fotograma de más de STUTTER_MS se apunta solo: su hora, cuánto tardó, qué parte lo causó (las mismas que mide F3)
  // y qué pasaba (trozos por construir, triángulos, memoria...). El fichero se escribe como mucho cada 30 s y al cerrar el
  // juego, solo si hay tirones nuevos. No cuentan los fotogramas con la ventana escondida, los muy largos (más de 3 s: la
  // ventana estaba parada) ni los primeros segundos tras cargar un mundo. Casi no gasta: una comparación por fotograma.
  noteStutter(parts) {
    const now = performance.now();
    const S = this.stutters || (this.stutters = { list: [], frames: 0, since: Date.now(), byCause: {}, worst: null, dirty: false, lastFlush: now, first: true, heap: 0 });
    S.frames++;
    const mem = performance.memory ? performance.memory.usedJSHeapSize : 0, heapDrop = S.heap && mem ? S.heap - mem : 0;
    S.heap = mem;
    if (parts.total < STUTTER_MS || parts.total > 3000 || document.hidden || !this.world || now < (this.stutterSkipUntil || 0)) return;
    const causes = ['logica', 'red', 'trozos', 'dibujo', 'espera'];
    const cause = causes.reduce((a, b) => (parts[b] > parts[a] ? b : a));
    // Si lo que más tardó es la espera y la memoria bajó de golpe, fue el navegador limpiando memoria.
    const named = cause === 'espera' && heapDrop > 4e6 ? 'limpieza de memoria' : cause === 'logica' ? 'lógica' : cause;
    const CM = this.chunks, p = this.player.pos, di = this.drawInfo || {};
    const ws = S.lastStats || {};
    const rec = { t: new Date().toLocaleTimeString('es-ES'), ms: parts.total, parts: causes.map((k) => parts[k]), cause: named,
      why: ws.marked ? ws.marked + ' trozos marcados (agua ' + ws.liquid + ', bloques ' + ws.blocks + ', luz ' + ws.light + (ws.bulk ? ', herramientas ' + ws.bulk : '') + ')' : '',
      open: this.openUI(),
      pend: CM && CM.dirty ? CM.dirty.size : 0, inFlight: CM ? CM.inFlight || 0 : 0, tris: di.tris || 0, calls: di.calls || 0,
      mem: mem ? Math.round(mem / 1048576) : null, pos: [Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)], menu: !document.pointerLockElement };
    S.list.push(rec);
    if (S.list.length > 600) S.list.shift();
    S.byCause[named] = (S.byCause[named] || 0) + 1;
    S.count = (S.count || 0) + 1;
    if (!S.worst || rec.ms > S.worst.ms) S.worst = rec;
    S.dirty = true;
  }

  // Qué ventana o menú está abierto (para el registro de tirones), o '' si se está jugando.
  openUI() {
    const shown = (id) => { const e = document.getElementById(id); return e && !e.classList.contains('hidden'); };
    if (shown('dialog')) return 'ventana «' + ($('dlgTitle').textContent || '') + '»';
    if (shown('inventory')) return 'inventario';
    if (shown('mapOverlay')) return 'mapa';
    if (shown('editor')) return 'editor';
    if (shown('menu')) return 'menú de pausa';
    return document.pointerLockElement ? '' : 'ratón suelto';
  }

  // Cada segundo (desde profile): lo que se ha marcado y cambiado en ese segundo (para los tirones del segundo siguiente)
  // y, cada minuto, una línea con los fotogramas por segundo (la media, el peor segundo y cuántos tirones).
  stutterSecond(fps) {
    const S = this.stutters;
    if (!S) return;
    const CM = this.chunks, ws = this.worldStats || {};
    S.lastStats = { marked: CM ? CM.marked || 0 : 0, liquid: ws.liquid || 0, blocks: ws.blocks || 0, light: ws.light || 0, bulk: ws.bulk || 0 };
    if (CM) CM.marked = 0;
    this.worldStats = { liquid: 0, blocks: 0, light: 0, bulk: 0 };
    if (document.hidden || !this.world) return;
    const M = S.minute || (S.minute = { start: Date.now(), secs: 0, frames: 0, worst: Infinity, count0: S.count || 0, play: 0 });
    M.secs++; M.frames += fps; M.worst = Math.min(M.worst, fps);
    if (!this.openUI()) M.play++;
    if (Date.now() - M.start >= 60000) {
      (S.minutes || (S.minutes = [])).push({ t: new Date(M.start).toLocaleTimeString('es-ES').slice(0, 5), avg: M.frames / M.secs, worst: M.worst, n: (S.count || 0) - M.count0, play: M.play / M.secs });
      if (S.minutes.length > 240) S.minutes.shift();
      S.minute = null;
      S.dirty = true;
    }
  }

  // El texto del fichero: con qué se midió, un resumen y cada tirón en una línea.
  stutterText() {
    const S = this.stutters, gr = CONFIG.graphics, mins = (Date.now() - S.since) / 60000, w = this.world;
    let gpu = '?';
    try { const gl = this.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch (e) { /* nada */ }
    const yn = (v) => (v ? 'sí' : 'no'), pad = (s, n) => String(s).padEnd(n), num = (v, n) => String(Math.round(v)).padStart(n);
    const L = [
      'Registro de tirones de Juancraft: cada fotograma que tardó más de ' + STUTTER_MS + ' ms (se nota como un tirón).',
      'Desde: ' + new Date(S.since).toLocaleString('es-ES') + ' · ' + mins.toFixed(1) + ' minutos · ' + S.frames + ' fotogramas medidos',
      'Tarjeta gráfica: ' + gpu,
      'Pantalla: ' + innerWidth + ' x ' + innerHeight + ' (x' + devicePixelRatio + '), resolución de dibujo ' + gr.resolution + ' · procesadores: ' + (navigator.hardwareConcurrency || '?') +
        ' · hilos de mallas: ' + (MeshWorkers.failed ? 'ninguno' : MeshWorkers.list.length),
      'Distancia de visión: ' + RENDER_DISTANCES[this.renderDist].name + ' · iluminación suave ' + yn(gr.smoothLighting) + ' · luz en la mano ' + yn(gr.dynamicLights) + ' · partículas ' + yn(gr.particles) +
        ' · nubes ' + gr.clouds + ' · horizonte lejano ' + yn(gr.farTerrain) + ' · reflejos ' + yn(gr.mirrorReflections),
      'Mundo: ' + (w ? w.sx + ' x ' + w.sy + ' x ' + w.sz : '?') + ' · navegador: ' + navigator.userAgent.replace(/^.*?\) /, ''),
      '',
      'RESUMEN: ' + (S.count || 0) + ' tirones' + (S.count ? ' · por causa: ' + Object.entries(S.byCause).sort((a, b) => b[1] - a[1]).map(([k, n]) => k + ' ' + n).join(', ') +
        ' · el peor: ' + Math.round(S.worst.ms) + ' ms a las ' + S.worst.t + ' (' + S.worst.cause + ')' : ''),
      '',
      // (Las columnas, con el mismo relleno que cada línea de abajo.)
      pad('hora', 8) + 'ms'.padStart(6) + '  ' + pad('causa', 20) + ['lógica', 'red', 'trozos', 'dibujo', 'espera'].map((k) => k.padStart(6)).join(' ') + '   ' +
        pad('pendientes/en hilos', 20) + 'triángulos'.padStart(11) + 'llamadas'.padStart(9) + '  ' + 'memoria' + '  posición',
    ];
    for (const r of S.list) {
      L.push(pad(r.t, 8) + num(r.ms, 6) + '  ' + pad(r.cause + (r.open !== undefined ? (r.open ? ' (en ' + r.open + ')' : '') : r.menu ? ' (menú)' : ''), 20) + r.parts.map((v) => num(v, 6)).join(' ') + '   ' + pad(r.pend + '/' + r.inFlight, 20) +
        num(r.tris / 1000, 7) + ' mil' + num(r.calls, 9) + '  ' + (r.mem === null ? '   ?' : num(r.mem, 4) + ' MB') + '  ' + r.pos.join(', ') + (r.why ? '  · ' + r.why : ''));
    }
    if (S.minutes && S.minutes.length) {
      L.push('', 'Cada minuto: fotogramas por segundo de media, el peor segundo, cuántos tirones y cuánto rato se jugó (sin menús).');
      for (const m of S.minutes) L.push('  ' + m.t + '   media ' + num(m.avg, 3) + ' fps   peor segundo ' + num(m.worst, 3) + ' fps   ' + num(m.n, 3) + ' tirones   jugando ' + num(m.play * 100, 3) + ' %');
    }
    L.push('', 'Las causas (lo que más tardó en ese fotograma, como en F3):',
      '  trozos: construir las mallas del mundo (al moverte o al cambiar bloques). Ayuda bajar la distancia de visión.',
      '  dibujo: la tarjeta gráfica (demasiados triángulos o llamadas). Ayuda bajar la distancia, la resolución o los reflejos.',
      '  lógica: la simulación (agua, fuego, derrumbes, animales...).',
      '  red: el multijugador.',
      '  espera: el juego no hacía nada (el navegador, otro programa o la limpieza de memoria).',
      '  limpieza de memoria: el navegador liberando memoria (la memoria baja de golpe en ese momento).',
      'Al final de cada línea, si en el segundo de antes se marcaron trozos del mundo para rehacer: cuántos, y qué cambió',
      '(agua o lava que corre, otros bloques, luz, herramientas de construcción).');
    return L.join('\n') + '\n';
  }

  // Escribe el registro (como mucho cada 30 s, o ya: force, al cerrar), si hay tirones nuevos. Con servidor, en
  // saves/tirones.txt (la primera vez de cada sesión, el anterior pasa a tirones-anterior.txt); sin él, en el navegador.
  flushStutters(force) {
    const S = this.stutters;
    if (!S || !S.dirty) return;
    const now = performance.now();
    if (!force && now - S.lastFlush < 30000) return;
    S.lastFlush = now; S.dirty = false;
    const text = this.stutterText(), url = 'api/tirones' + (S.first ? '?nueva=1' : '');
    S.first = false;
    if (this.saveStore && this.saveStore.kind === 'server') {
      if (force && navigator.sendBeacon) navigator.sendBeacon(url, new Blob([text], { type: 'text/plain' }));
      else fetch(url, { method: 'POST', body: text, keepalive: true }).catch(() => {});
    } else try { localStorage.setItem('mcrf.tirones', text); } catch (e) { /* nada */ }
  }

  cycleView() {
    this.viewMode = (this.viewMode + 1) % 3;
    this.toast(['Primera persona', 'Tercera persona', 'Tercera persona de frente'][this.viewMode]);
  }

  // Tercera persona: la cámara se aleja de los ojos sin atravesar paredes y se ve el muñeco propio.
  updateThirdPerson(dt, eye, dir) {
    const p = this.player, mode = this.viewMode;
    if (mode && !this.selfAvatar) {
      const name = this.net.myName || 'Jugador';
      this.selfAvatar = new Avatar(this.scene, name, loadLook(name));
      this.selfAvatar.label.visible = false;
    }
    const a = this.selfAvatar;
    if (a) {
      a.group.visible = !!mode;
      if (mode) { a.set({ x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, pitch: p.pitch, sn: p.sneaking, si: this.horses.on ? 2 : this.zips.on || this.glider.on ? 3 : this.seat || this.carts.riding || this.sleigh.on ? 1 : 0, ho: this.horses.on ? 0 : undefined, hy: this.horses.on ? this.horses.on.yaw : undefined, tr: this.sleigh.on ? this.sleigh.on.yaw : undefined, h: this.glider.on ? 0 : itemOf(this.hotbar[this.slot] || 0), of: this.lights.off, he: this.lights.save(), sw: this.swingN || 0, fl: p.flying ? 1 : 0 }); a.update(dt, this.brightnessAt(Math.floor(p.pos.x), Math.floor(p.pos.y + 1), Math.floor(p.pos.z)), true); }
    }
    if (mode) {
      const back = dir.clone().multiplyScalar(mode === 1 ? -1 : 1);
      const far = this.sleigh.on ? Math.max(this.sleigh.S.view, CONFIG.view.thirdDistance) : CONFIG.view.thirdDistance;
      if (this.sleigh.on) { const up = new THREE.Vector3(0, 1, 0), h = raycast(this.world, eye, up, this.sleigh.S.lift + 0.3); eye = eye.clone().addScaledVector(up, h ? Math.max(0, h.t - 0.3) : this.sleigh.S.lift); }
      const hit = raycast(this.world, eye, back, far);
      const d = hit ? Math.max(0.3, hit.t - 0.3) : far;
      this.camera.position.copy(eye).addScaledVector(back, d);
      if (mode === 2) this.camera.rotation.set(-p.pitch, p.yaw + Math.PI, 0);
      this.camera.updateMatrixWorld();
    }
    // Luz dinámica: lo que se lleva en la mano.
    const U = this.lightUniforms;
    this.lights.update(U, p.eye, dir);
    this.prog.light(U, p.eye);
    const lamp = this.sleigh.on && this.sleigh.craft && this.sleigh.craft.lamp;   // (los faros del submarino, por delante)
    if (lamp) { const a = this.sleigh.on; U.uDynLight.value = lamp; U.uDynPos.value.set(a.x - Math.sin(a.yaw) * 5, a.y + 0.8, a.z - Math.cos(a.yaw) * 5); U.uDynTint.value.setRGB(1, 0.95, 0.75); }
  }

  updateHand(dt) {
    const id = this.hotbar[this.slot];
    if (id !== this.handId) {
      this.hand.geometry.dispose();
      this.hand.geometry = buildItemGeometry(id);
      this.handId = id;
    }
    const p = this.player;
    // Cada golpe nuevo (swingT vuelve a 1) se cuenta: el muñeco de tercera persona y los demás jugadores lo repiten.
    if (this.swingT > (this.prevSwingT || 0) + 0.05) this.swingN = ((this.swingN || 0) + 1) % 1000;
    this.swingT = Math.max(0, this.swingT - dt * 5);
    this.prevSwingT = this.swingT;
    const s = Math.sin(this.swingT * Math.PI);
    const bob = p.walkDist * 2.2;
    const ex = Math.floor(p.pos.x), ey = Math.floor(p.pos.y + PLAYER_EYE), ez = Math.floor(p.pos.z);
    const sky = this.lightUniforms.uSkyLight.value, sunF = this.world.isLit(ex, ey, ez) ? 1 : SHADOW;
    const U = this.lightUniforms, blk = Math.max(BLOCK_BRIGHT[this.world.lightAt(ex, ey, ez)], U.uDynLight.value > 0 ? 0.9 : U.uBeam.value > 0 ? 0.55 : 0);   // (también la alumbra lo que se lleva)
    this.handMat.color.setRGB(Math.max(sky.r * sunF, blk), Math.max(sky.g * sunF, blk * 0.86), Math.max(sky.b * sunF, blk * 0.66));
    // Bajo el agua la mano se ve azulada y se mece despacio.
    const under = this.eyeLiquid === 'water';
    if (under) this.handMat.color.multiply(UNDERWATER_TINT);
    this.handSway = (this.handSway || 0) + dt;
    const sw = under ? Math.sin(this.handSway * 1.6) * 0.03 : 0, sw2 = under ? Math.cos(this.handSway * 1.1) * 0.02 : 0;
    this.lights.draw(bob, sw, sw2);
    const cross = BLOCKS[id].shape === 'cross';
    const weapon = BLOCKS[id].weapon || BLOCKS[id].tool, ranged = weapon && weapon.ammo && !weapon.throwIt;
    const isBow = weapon && /^Arco/.test(weapon.name), low = weapon && !(ranged && !isBow) ? 0.3 : 0;
    this.hand.scale.setScalar(weapon ? (ranged && !isBow ? 0.75 : 0.55) : cross ? 0.4 : BLOCKS[id].flatIcon ? 0.55 : 0.3);
    this.hand.position.set(0.62 - low * 0.3 + Math.cos(bob) * 0.025 - s * 0.12 + sw, -0.6 + low - Math.abs(Math.sin(bob)) * 0.03 + s * 0.08 + sw2, -1.0 - s * 0.1);
    this.hand.rotation.set(weapon && !ranged ? -0.3 - s * 1.1 : -s * 0.7, weapon ? (isBow ? 1.1 : ranged ? 0.12 : 0.6) : cross ? -0.2 : Math.PI / 4, 0);
  }

  // Estado del cielo según la hora: t = 0 amanecer, 0.25 mediodía, 0.5 atardecer, 0.75 medianoche.
  skyState() {
    const t = this.time.mode in FIXED_HOURS ? FIXED_HOURS[this.time.mode] : this.time.t;
    const a = t * Math.PI * 2, sunH = Math.sin(a);
    const day = smoothstep(-0.2, 0.25, sunH);
    const night = CONFIG.time.nightBrightness;
    // Con lluvia: menos luz, cielo gris y sin estrellas.
    const rain = this.weather ? Math.max(this.weather.intensity, (this.weather.cloudy || 0) * 0.6) : 0; // nublado: como llovizna sin gotas
    const storm = this.weather ? this.weather.stormLevel : 0, flash = this.weather ? this.weather.flash : 0;
    const bright = Math.min(1.25, (night + (1 - night) * day) * (1 - 0.35 * rain) * (1 - 0.35 * storm) + flash * 0.9);
    const sunset = (sunH > -0.3 ? Math.max(0, 1 - Math.abs(sunH) / 0.3) : 0) * (1 - rain);
    // Amanecer y atardecer fijos: el cielo se queda en su momento más rojizo (más rosado al amanecer).
    const fixedGold = (this.time.mode === 'atardecer' || this.time.mode === 'amanecer') ? 1 - rain : 0;
    const gold = this.time.mode === 'amanecer' ? C_DAWN : C_SUNSET;
    const skyColor = C_NIGHT.clone().lerp(C_DAY, day).lerp(C_SUNSET, sunset * 0.45).lerp(gold, fixedGold * 0.72).lerp(C_RAIN.clone().multiplyScalar(0.25 + 0.75 * day), rain * 0.75)
      .lerp(C_STORM, storm * 0.7).lerp(C_FLASH, flash * 0.75);
    const tint = new THREE.Color(1, 1, 1).lerp(new THREE.Color(1, 0.78, 0.6), Math.max(sunset * 0.4, fixedGold * 0.75))
      .lerp(new THREE.Color(0.72, 0.8, 1), (1 - day) * (1 - fixedGold));
    const st = { t, sunAngle: a, fog: this.weather ? this.weather.fogLevel || 0 : 0, daylight: bright, starAlpha: (1 - smoothstep(-0.3, 0.1, sunH)) * (1 - rain), skyColor, light: tint.multiplyScalar(bright), rain };
    Firmament.apply(st, this.time);   // (fases de la luna y eclipses: firmament.js)
    const M = Decor.mode(this.time);
    if (M && M.air) M.air(st);   // (algunos modos de decoración cambian el aire: decor.js)
    return st;
  }

  cycleTimeMode() {
    const order = Object.keys(TIME_MODES);
    const cur = this.skyState().t;
    this.time.mode = order[(order.indexOf(this.time.mode) + 1) % order.length];
    if (this.time.mode === 'ciclo') this.time.t = cur;
    this.updateTimeButton();
    this.toast('Hora: ' + TIME_MODES[this.time.mode]);
  }

  updateTimeButton() { $('btnTime').textContent = 'Hora: ' + TIME_MODES[this.time.mode]; }

  // Estaciones (seasons.js): automática (pasan solas) o una fija.
  cycleSeason() {
    const M = Decor.mode(this.time);
    if (M && M.season) { this.toast('Con la decoración de ' + M.name + ' es siempre ' + SEASON_NAMES[M.season].toLowerCase()); return; }
    const order = ['auto', ...SEASON_ORDER];
    this.time.season = order[(order.indexOf(this.time.season || 'auto') + 1) % order.length];
    this.updateSeasonButton();
    this.toast('Estación: ' + SEASON_NAMES[this.time.season] + (this.time.season === 'auto' ? ' (ahora, ' + SEASON_NAMES[Seasons.current(this.time)].toLowerCase() + ')' : ''));
  }
  // Modo de decoración (decor.js): viste el mundo entero. En red, el del anfitrión.
  cycleDecor() {
    if (this.net.isClient) { this.toast('La decoración la elige el anfitrión'); return; }
    const l = Object.keys(DECOR_MODES);
    this.setDecor(l[(l.indexOf(this.time.decor || 'ninguna') + 1) % l.length]);
  }
  setDecor(k) {
    this.time.decor = k; this.net.timeTimer = 0;   // (a los invitados, enseguida)
    this.updateDecorButton(); this.toast('Decoración: ' + DECOR_MODES[k].name);
  }
  updateDecorButton() { const b = $('btnMods'), M = Decor.mode(this.time); if (b) b.textContent = M ? 'Mods: ' + M.name : 'Mods...'; }
  updateSeasonButton() { const b = $('btnSeason'); if (b) b.textContent = 'Estación: ' + SEASON_NAMES[(this.time && this.time.season) || 'auto']; }

  // Eco (Sound.echo): rayos desde la cabeza hacia los lados y hacia arriba, uno por fotograma, para saber si se está en un
  // sitio cerrado, lo lejos que quedan sus paredes y de qué son (la piedra resuena; la lana, la nieve o las hojas, apenas).
  updateEcho() {
    const E = this.echo || (this.echo = { i: 0, n: 0, far: 0, hard: 0, wet: 0, size: 0 });
    if (CONFIG.audio.echo === false) { if (E.wet) { E.wet = 0; Sound.echo(0, 0); } return; }
    const r = raycast(this.world, this.player.eye, ECHO_DIRS[E.i], ECHO_REACH);
    if (r) { E.n++; E.far += r.t; const h = ECHO_HARD[soundMaterial(BLOCKS[r.id])]; E.hard += h === undefined ? 1 : h; }
    if (++E.i < ECHO_DIRS.length) return;
    const closed = E.n / E.i, far = E.n ? E.far / E.n : 0, hard = E.n ? E.hard / E.n : 0;
    // (Con menos de tres cuartos de los rayos parados es un sitio abierto: no hay eco.)
    E.wet = this.eyeLiquid ? 0 : Math.max(0, Math.min(1, (closed - 0.72) / 0.23)) * hard * hard * Math.max(0, Math.min(1, (far - 1.4) / 5));
    E.size = far;
    E.i = E.n = E.far = E.hard = 0;
    Sound.echo(E.wet, E.size);
  }

  updateEnvironment(dt, eye) {
    this.weather.updateSky(dt);
    const st = this.skyState();
    this.lightUniforms.uSkyLight.value.copy(st.light);
    // (Capturas de revisión «quietas»: ni texturas animadas ni nubes que se muevan.)
    const tdt = this.captureStill ? 0 : dt;
    this.lightUniforms.uTime.value += tdt;
    this.env.update(tdt, st, eye);
    if (this.glows) {
      const night = 1 - st.daylight, flick = 1 + Math.sin(performance.now() / 90) * 0.04 + Math.sin(performance.now() / 37) * 0.03;
      const k = CONFIG.graphics.glowLevel;
      for (const pts of this.glows) { pts.material.opacity = k * (0.25 + 0.75 * night); pts.material.size = pts.userData.size * (0.6 + 0.4 * k) * flick; }
    }
    // El horizonte lejano se rehace cada 20 s como mucho si ha cambiado algo.
    this.horizonT -= dt;
    if (this.horizonDirty && this.horizonT <= 0) { this.horizonDirty = false; this.horizonT = 5; this.env.rebuildHorizon(); }
    // Estaciones (seasons.js): cuánto de cada una (al sombreador); en invierno, nieva en vez de llover.
    const sw = Seasons.update(this.time); this.weather.winter = sw[3] > 0.5;
    this.winter.update(dt);
    if (sw[3] > 0) Seasons.updateRain(this.world);   // (dónde hay techo, también de cristal: ahí no hay nieve)
    const M = Decor.mode(this.time) || {}; this.weather.boltColor = M.bolt; this.weather.dry = !!M.dry; this.weather.wet = M.wet || 0;
    this.weather.update(dt, this.world, eye, st.daylight);
    this.aurora.update(tdt, st, eye, sw[3]); this.shooting.update(tdt, st, eye);
    this.updateMirrors(dt, eye);
    const SKY_HEX = st.skyColor.getHex();
    const ex = Math.floor(eye.x), ey = Math.floor(eye.y), ez = Math.floor(eye.z);
    const id = this.world.get(ex, ey, ez);
    const fog = this.scene.fog;
    const ov = $('liquidOverlay');
    // Con la cabeza dentro de una losa o escalera sumergida también se ve bajo el agua (salvo por encima de la superficie).
    const wet = BLOCKS[id].liquidKind ? 0 : this.world.wetAt(ex, ey, ez);
    const wetUnder = wet && (BLOCKS[this.world.get(ex, ey + 1, ez)].liquidKind === 'water' || eye.y - ey < 0.88);
    const kind = BLOCKS[id].liquidKind || (wetUnder ? 'water' : null);
    this.eyeLiquid = kind; this.env.sky.visible = !kind;   // (bajo el agua no se ven el sol ni las estrellas)
    if (kind === 'water') {
      this.bubbleT = (this.bubbleT || 0) - dt;
      if (this.bubbleT <= 0 && this.lastDir) {
        this.bubbleT = 0.15 + Math.random() * 0.35;
        const d = this.lastDir;
        this.bubbles(eye.x + d.x * 0.7, eye.y - 0.25 + d.y * 0.7, eye.z + d.z * 0.7, 1 + (Math.random() < 0.3 ? 1 : 0), 0.5);
      }
      fog.color.setHex(0x1a3f9a).multiplyScalar(st.daylight); fog.near = 0.1; fog.far = 14;
      this.scene.background.copy(fog.color);
      ov.className = 'water';
    } else if (kind === 'lava') {
      fog.color.setHex(0xd04010); fog.near = 0.1; fog.far = 2;
      this.scene.background.setHex(0xd04010);
      ov.className = 'lava';
    } else {
      fog.color.setHex(SKY_HEX); fog.near = this.fogNear * (1 - 0.6 * st.rain); fog.far = this.fogFar * (1 - 0.35 * st.rain);
      this.scene.background.setHex(SKY_HEX);
      if (st.fogFar && st.fogFar < fog.far) { fog.far = st.fogFar; fog.near = Math.min(fog.near, st.fogFar * 0.15); }
      // Bruma al amanecer: más fuerte justo al salir el sol (t = 0) y se va en un rato.
      if (CONFIG.graphics.morningFog && this.time.mode === 'ciclo') {
        const t = st.t, d = t > 0.5 ? t - 1 : t; // distancia al amanecer (negativa = un poco antes)
        const m = d > -0.03 && d < 0.09 ? (d < 0 ? (d + 0.03) / 0.03 : 1 - d / 0.09) : 0;
        if (m > 0) {
          const k = m * m * (3 - 2 * m);
          fog.near *= 1 - 0.85 * k; fog.far = Math.max(28, fog.far * (1 - 0.7 * k));
          fog.color.lerp(MIST_COLOR.clone().multiplyScalar(0.35 + 0.65 * st.daylight), 0.6 * k);
        }
      }
      // Niebla del clima: la vista se cierra sobre un gris claro, según la luz.
      const wf = this.weather.fogLevel || 0;
      if (wf > 0.005) {
        const far = Math.max(14, fog.far * (1 - 0.92 * wf));
        fog.far = Math.min(fog.far, far); fog.near = Math.min(fog.near, far * (0.45 - 0.4 * wf));
        fog.color.lerp(MIST_COLOR.clone().multiplyScalar(0.3 + 0.7 * st.daylight), Math.min(1, wf * 1.3));
        this.scene.background.copy(fog.color);
      }
      ov.className = '';
    }
  }

  // A qué apunta el centro de la mira y a qué distancia, en bloques desde los ojos. Mira
  // bloques y animales, y llega más lejos que la mano (CONFIG.building.reach): con aimMaxDist a 0,
  // hasta donde se ve (el final de la niebla: con el horizonte lejano, hasta 1024 bloques).
  aimAt(eye, dir) {
    const lim = CONFIG.view.aimMaxDist > 0 ? CONFIG.view.aimMaxDist : (this.fogFar || 160);
    const max = Math.max(CONFIG.building.reach, lim);
    const b = raycast(this.world, eye, dir, max);
    const m = this.mobs.raycast(eye, dir, max);
    if (m && (!b || m.t < b.t)) return { t: m.t, name: m.mob.def.name };
    if (b) return { t: b.t, name: BLOCKS[b.id].name };
    return null;
  }

  // Rótulo bajo el punto de mira mientras se mantiene el zoom (Z): a qué distancia está lo que
  // se apunta. Manejando una máquina de asedio no sale: ahí el zoom se va al punto de caída.
  updateZoomInfo() {
    const on = !!this.zooming && CONFIG.view.zoomRange !== false && !this.siege.on && !this.viewMode;
    $('zoomInfo').classList.toggle('hidden', !on);
    if (!on) return;
    const a = this.aim;
    $('zoomInfo').textContent = a ? `${a.t.toFixed(1)} bloques · ${a.name}` : 'sin blanco';
  }

  updateDebug() {
    const p = this.player.pos, t = this.target, a = this.aim;
    const v = this.player.vel, d = this.lastDir || { x: 0, y: 0, z: -1 };
    const yaw = Math.round((Math.atan2(d.x, -d.z) * 180 / Math.PI + 360) % 360);
    const pitch = Math.round(Math.asin(Math.max(-1, Math.min(1, d.y))) * 180 / Math.PI);
    $('debug').textContent =
      `mcrf  ${this.fps} fps\n` +
      `XYZ: ${p.x.toFixed(2)} / ${p.y.toFixed(2)} / ${p.z.toFixed(2)}\n` +
      `Bloque: ${Math.floor(p.x)} ${Math.floor(p.y)} ${Math.floor(p.z)}\n` +
      `Mirando: ${t ? `${t.x} ${t.y} ${t.z} (${BLOCKS[t.id].name})` : '-'}\n` +
      `Apuntando: ${a ? `${a.t.toFixed(1)} bloques (${a.name})` : '-'}\n` +
      `Velocidad: ${Math.hypot(v.x, v.z).toFixed(1)} bloques/s  Vertical: ${v.y.toFixed(1)}\n` +
      `Dirección: ${CARDINAL[dirFromLook(d.x, d.z)]}  Rumbo: ${yaw}°  Cabeceo: ${pitch > 0 ? '+' : ''}${pitch}°\n` +
      `Chunks pendientes: ${this.chunks.dirty.size + (this.chunks.pending ? this.chunks.pending.length : 0)}  Ticks: ${this.ticker.queue.size}\n` +
      `Vuelo: ${this.player.flying ? 'sí' : 'no'}  Distancia: ${RENDER_DISTANCES[this.renderDist].name}\n` +
      `Hora: ${this.clockText()} (${TIME_MODES[this.time.mode]})  Luz: ${this.world.lightAt(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z))}\n` +
      `Bioma: ${BIOME_NAMES[this.world.biomeAt(Math.floor(p.x), Math.floor(p.z))]}  Semilla: ${this.world.seed}` + this.profileText();
  }

  // Las líneas de la medición del fotograma (ver profile()).
  profileText() {
    const s = this.prof && this.prof.show, di = this.drawInfo;
    if (!s) return '';
    const f = (k) => `${s[k][0].toFixed(1)}/${s[k][1].toFixed(0)}`;
    return `\nms (media/pico): total ${f('total')}  lógica ${f('logica')}  red ${f('red')}  trozos ${f('trozos')}  dibujo ${f('dibujo')}  espera ${f('espera')}` +
      (di ? `\nDibujado: ${di.calls} llamadas, ${Math.round(di.tris / 1000)} mil triángulos, ${s.uploads} trozos subidos/s` : '') +
      (this.stutters && this.stutters.count ? `\nTirones: ${this.stutters.count} (el último, ${Math.round(this.stutters.list[this.stutters.list.length - 1].ms)} ms por ${this.stutters.list[this.stutters.list.length - 1].cause}; se apuntan en saves/tirones.txt)` : '');
  }

  clockText() {
    const h = (this.skyState().t * 24 + 6) % 24;
    return String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.floor((h % 1) * 60)).padStart(2, '0');
  }

  // =====================================================================
  //  Herramientas de construcción (tecla G)
  // =====================================================================
  resetBuildTools() {
    this.sel = { a: null, b: null };
    this.undoStack = []; this.redoStack = [];
  }

  toggleBuildMode() {
    if (!this.buildMode && this.guestBlocked('tools')) return;
    this.buildMode = !this.buildMode;
    if (!this.buildMode && (this.tools.mode === 'pin' || this.tools.mode === 'adjust')) this.tools.setMode(null);
    $('buildPanel').classList.toggle('hidden', !this.buildMode);
    this.toast(this.buildMode ? 'Modo construcción activado' : 'Modo construcción desactivado');
    this.updateBuildPanel();
  }

  // Posición a la que apuntan las herramientas: el bloque apuntado o, si no hay, los pies del jugador.
  toolPos() {
    if (this.target) return [this.target.x, this.target.y, this.target.z];
    const p = this.player.pos;
    return [Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)];
  }

  // ¿Se marcó la esquina en la mitad alta de la cara lateral de un bloque? Como al poner una losa a mano.
  // Apuntando a la cara de arriba o de abajo cuenta como mitad baja (lo de siempre).
  toolUpper() {
    const h = this.target;
    if (!h || h.n[1] !== 0 || !this.lastEye || !this.lastDir) return false;
    return this.lastEye.y + this.lastDir.y * h.t - h.y > 0.5;
  }

  // Bloque con el que rellenan las herramientas: las losas van arriba si alguna esquina se marcó en la mitad alta.
  toolBlock(id) {
    const d = BLOCKS[id];
    if (d.slab && d.place) return d.place({ n: [0, 1, 0], look: this.lastDir || { x: 0, y: 0, z: -1 }, upper: !!(this.sel.aUp || this.sel.bUp) });
    return id;
  }

  selBounds() {
    const { a, b } = this.sel;
    if (!a || !b) return null;
    return { x0: Math.min(a[0], b[0]), y0: Math.min(a[1], b[1]), z0: Math.min(a[2], b[2]),
      x1: Math.max(a[0], b[0]), y1: Math.max(a[1], b[1]), z1: Math.max(a[2], b[2]) };
  }

  buildKey(code) {
    const s = this.selBounds();
    const vol = s ? (s.x1 - s.x0 + 1) * (s.y1 - s.y0 + 1) * (s.z1 - s.z0 + 1) : 0;
    const needSel = () => { if (!s) { this.toast('Marca antes las dos esquinas (Z y X)'); return false; }
      if (vol > CONFIG.building.toolMaxBlocks) { this.toast(`Selección demasiado grande (${vol} bloques)`); return false; } return true; };
    switch (code) {
      case 'KeyI': document.exitPointerLock(); this.openBuildsDialog(); break;
      case 'KeyZ': this.copy.hide(); this.sel.a = this.toolPos(); this.sel.aUp = this.toolUpper(); this.toast('Esquina 1: ' + this.sel.a.join(', ') + (this.sel.aUp ? ' (mitad alta)' : '')); break;
      case 'KeyX': this.sel.b = this.toolPos(); this.sel.bUp = this.toolUpper(); this.toast('Esquina 2: ' + this.sel.b.join(', ') + (this.sel.bUp ? ' (mitad alta)' : '')); break;
      case 'KeyL': {
        if (!needSel()) break;
        const held = itemOf(this.hotbar[this.slot]), hd = BLOCKS[held];
        if (hd.paint || hd.scraper) { this.paintSelection(s, held, hd); break; }
        const id = this.toolBlock(held);
        if (BLOCKS[id].door || BLOCKS[id].bigItem || BLOCKS[id].siege || BLOCKS[id].weapon || BLOCKS[id].tool) { this.toast('Eso no se puede usar para rellenar'); break; }
        this.bulkMix = this.mixOn();
        const n = this.toolBulk((put) => { for (let y = s.y0; y <= s.y1; y++) for (let z = s.z0; z <= s.z1; z++) for (let x = s.x0; x <= s.x1; x++) put(x, y, z, id); });
        this.toast(`Rellenado con ${this.mixOn() ? 'la mezcla' : BLOCKS[id].name}: ${n} bloques`);
        break;
      }
      case 'KeyK': {
        if (!needSel()) break;
        const n = this.toolBulk((put) => { for (let y = s.y0; y <= s.y1; y++) for (let z = s.z0; z <= s.z1; z++) for (let x = s.x0; x <= s.x1; x++) put(x, y, z, B.AIR); });
        this.toast(`Vaciado: ${n} bloques`);
        break;
      }
      case 'KeyH': {
        if (!needSel()) break;
        const w = this.world, cells = [];
        for (let y = s.y0; y <= s.y1; y++) for (let z = s.z0; z <= s.z1; z++) for (let x = s.x0; x <= s.x1; x++)
          if (BLOCKS[w.get(x, y, z)].liquid || w.wetAt(x, y, z)) cells.push(this.cellKey(x, y, z));
        const before = this.captureCells(cells);
        const n = this.toolBulk((put) => { for (let y = s.y0; y <= s.y1; y++) for (let z = s.z0; z <= s.z1; z++) for (let x = s.x0; x <= s.x1; x++)
          if (BLOCKS[w.get(x, y, z)].liquid) put(x, y, z, B.AIR); }, true);
        // También se seca el agua de dentro de las losas, escaleras... de la zona.
        let dried = 0;
        for (const k of [...w.wet.keys()]) {
          const x = k % w.sx, z = Math.floor(k / w.sx) % w.sz, y = Math.floor(k / (w.sx * w.sz));
          if (x >= s.x0 && x <= s.x1 && y >= s.y0 && y <= s.y1 && z >= s.z0 && z <= s.z1 && this.setWet(x, y, z, null)) dried++;
        }
        if (n + dried) this.pushUndo(before);
        this.toast(`Drenado: ${n + dried} bloques de agua y lava`);
        break;
      }
      case 'KeyC': {
        if (!needSel()) break;
        const w = this.world, cb = { sx: s.x1 - s.x0 + 1, sy: s.y1 - s.y0 + 1, sz: s.z1 - s.z0 + 1 };
        cb.data = new Uint16Array(cb.sx * cb.sy * cb.sz);
        for (let y = 0; y < cb.sy; y++) for (let z = 0; z < cb.sz; z++) for (let x = 0; x < cb.sx; x++)
          cb.data[(y * cb.sz + z) * cb.sx + x] = w.get(s.x0 + x, s.y0 + y, s.z0 + z);
        // También el texto de los carteles y el agua de las piezas: [índice dentro de la copia, valor].
        cb.signs = []; cb.wet = [];
        const local = (k) => { const x = k % w.sx, z = Math.floor(k / w.sx) % w.sz, y = Math.floor(k / (w.sx * w.sz));
          return x < s.x0 || x > s.x1 || y < s.y0 || y > s.y1 || z < s.z0 || z > s.z1 ? -1 : ((y - s.y0) * cb.sz + (z - s.z0)) * cb.sx + (x - s.x0); };
        for (const [k, text] of w.signs) { const i = local(k); if (i >= 0) cb.signs.push([i, text.slice()]); }
        for (const [k, l] of w.wet) { const i = local(k); if (i >= 0) cb.wet.push([i, l]); }
        cb.paint = [];
        for (const [k, p] of w.paint) { const i = local(Math.floor(k / 6)); if (i >= 0) cb.paint.push([i, k % 6, p]); }
        cb.shape = [];
        for (const [k, c] of w.shape) { const i = local(k); if (i >= 0) cb.shape.push([i, c]); }
        this.clipboard = cb;
        this.toast(`Copiado: ${cb.sx} x ${cb.sy} x ${cb.sz}`);
        break;
      }
      case 'KeyP': {
        if (!this.clipboard) { this.toast('No hay nada copiado (C)'); break; }
        this.pasteAll();
        break;
      }
      case 'KeyO': this.copy.rotate(); break;
      case 'KeyM': this.copy.flip(); break;
      case 'KeyF': this.copy.togglePin(); break;
      case 'KeyR': this.copy.openRepeat(); break;
      case 'KeyJ': this.copy.toggleAdjust(); break;
      case 'KeyU': this.undo(); break;
      case 'KeyY': this.redo(); break;
    }
    this.updateBuildPanel();
  }

  pasteOrigin() {
    if (this.copy.pin) return this.copy.pin.slice();
    const h = this.target, cb = this.clipboard;
    // Plantilla: centrada en el bloque apuntado, apoyada encima de la cara.
    if (h && this.stamp && cb) return [h.x + h.n[0] - Math.floor(cb.sx / 2), h.y + h.n[1], h.z + h.n[2] - Math.floor(cb.sz / 2)];
    if (h) return [h.x + h.n[0], h.y + h.n[1], h.z + h.n[2]];
    const p = this.player.pos;
    return [Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)];
  }

  // bulk para las herramientas del jugador: en survival gasta lo que pone y da lo que quita; si no alcanza, no hace nada.
  toolBulk(fill, isUndo) {
    if (!this.survival.on) return this.bulk(fill, isUndo);
    const w = this.world, cells = new Map();
    fill((x, y, z, id) => { if (w.inBounds(x, y, z)) cells.set(this.cellKey(x, y, z), id); });
    const P = this.bag.plan(cells), layer = w.sx * w.sz;
    if (!P) return 0;
    const n = this.bulk((put) => { for (const [i, id] of cells) { const x = i % w.sx, z = Math.floor(i / w.sx) % w.sz; put(x, Math.floor(i / layer), z, id); } }, isUndo);
    this.bag.settle(P);
    return n;
  }

  // Aplica muchos cambios de golpe (sin físicas), guarda cómo deshacerlos y rehace luz y mallas.
  bulk(fill, isUndo) {
    if (this.worldStats) this.worldStats.bulk++;
    const w = this.world, sx = w.sx, sz = w.sz;
    const idx = [], old = [], extras = { paint: [], shape: [], signs: [], wet: [] };
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const mixed = this.bulkMix;
    this.bulkMix = false;
    fill((x, y, z, id) => {
      if (!w.inBounds(x, y, z)) return;
      if (mixed && id !== B.AIR) id = this.mixPick(id);
      const i = (y * sz + z) * sx + x, prev = w.data[i];
      if (prev === id) return;
      idx.push(i); old.push(prev);
      if (!isUndo) this.noteExtras(i, extras);
      w.set(x, y, z, id);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; if (y < y0) y0 = y; if (y > y1) y1 = y;
    });
    if (!idx.length) return 0;
    if (this.tools && this.tools.guide) this.tools.guide.dirty = true;
    this.horizonDirty = true;
    if (this.carts) this.carts.trackChanged();   // (por si han cambiado vías)
    for (let k = 0; k < idx.length; k++) { this.catenary.touch(idx[k], old[k], w.data[idx[k]]); this.balloons.touch(idx[k], old[k], w.data[idx[k]]); this.games.touch(idx[k], old[k], w.data[idx[k]]); if (!this.net.applying) this.works.touch(idx[k], w.data[idx[k]]); this.decor.touch(idx[k], old[k], w.data[idx[k]]); this.farm.touch(idx[k], old[k], w.data[idx[k]]); }
    if (this.env && this.env.markHorizonAt) for (let hz = z0; hz <= z1 + 31; hz += 32) for (let hx = x0; hx <= x1 + 31; hx += 32) this.env.markHorizonAt(Math.min(x1, hx), Math.min(z1, hz));
    if (this.net.active && !this.net.applying) {
      for (let k = 0; k < idx.length; k += 20000) {
        const l = [];
        for (let j = k; j < Math.min(idx.length, k + 20000); j++) l.push(idx[j], w.data[idx[j]]);
        this.net.queue({ t: 'bb', l });
      }
    }
    if (!isUndo) this.pushUndo(Object.assign({ idx: Int32Array.from(idx), old: Uint16Array.from(old), full: true }, extras));
    // Sombras del sol: toda la altura de las columnas tocadas (y sus vecinas).
    this.chunks.markRange(x0 - 2, 0, z0 - 2, x1 + 2, w.sy - 1, z1 + 2);   // (2: las barandillas y los bancos miran hasta ahí)
    this.refreshFar(x0, -1, z0, x1, z1);
    this.rebuildSigns(); // borra los textos de carteles que ya no existen
    // Luz de bloques: se recalcula en la zona tocada (más el alcance de la luz) y se rehacen los chunks donde cambió.
    const layer = sx * sz;
    w.relightBox(x0, y0, z0, x1, y1, z1, (i) => {
      const x = i % sx, z = ((i - x) / sx) % sz, y = (i - x - z * sx) / layer;
      this.chunks.markRange(x - 1, y - 1, z - 1, x + 1, y + 1, z + 1);
    });
    return idx.length;
  }

  updateBuildVisuals() {
    const s = this.buildMode ? this.selBounds() : null;
    const one = this.buildMode && !s ? (this.sel.a || this.sel.b) : null;
    const box = s || (one && { x0: one[0], y0: one[1], z0: one[2], x1: one[0], y1: one[1], z1: one[2] });
    this.selBox.visible = !!box;
    if (box) {
      this.selBox.position.set((box.x0 + box.x1 + 1) / 2, (box.y0 + box.y1 + 1) / 2, (box.z0 + box.z1 + 1) / 2);
      this.selBox.scale.set(box.x1 - box.x0 + 1.02, box.y1 - box.y0 + 1.02, box.z1 - box.z0 + 1.02);
    }
    // La copia, donde quedaría (copytools.js).
    const guide = this.tools.guide;
    this.copy.update(guide ? (guide.at ? null : this.tools.guideOrigin()) : (this.buildMode || this.stamp) && (this.target || this.copy.pin) ? this.pasteOrigin() : null);
  }

  updateBuildPanel() {
    if (!this.buildMode) return;
    const s = this.selBounds(), cb = this.clipboard;
    const size = s ? `${s.x1 - s.x0 + 1} x ${s.y1 - s.y0 + 1} x ${s.z1 - s.z0 + 1}` : (this.sel.a || this.sel.b ? 'falta una esquina' : 'ninguna');
    const sym = this.sym ? `\nSimetría: ${[this.sym.ax ? 'X' : '', this.sym.az ? 'Z' : ''].filter(Boolean).join(' y ')}` : '';
    const R = this.copy.repeat, rep = R && cb && R.cb === cb ? `, ${R.n} en fila cada ${this.copy.step(cb, R)}` : '';
    $('buildInfo').textContent = `Selección: ${size}\nCopia: ${cb ? `${cb.sx} x ${cb.sy} x ${cb.sz}` : 'vacía'}${rep}\nDeshacer: ${this.undoStack.length} · rehacer: ${this.redoStack.length}${sym}`;
  }

  // Actualiza la imagen que reflejan los cristales espejo (solo si hay alguno a la vista).
  updateMirrors(dt, eye) {
    if (!CONFIG.graphics.mirrorReflections) return;
    this.mirrorTimer -= dt;
    if (this.mirrorTimer > 0) return;
    this.mirrorTimer = 0.5;
    if (!this.chunks.chunks.some((c) => c.mirror && c.mirror.visible)) return;
    const visible = this.chunks.chunks.filter((c) => c.mirror && c.visible);
    this.chunks.showAllForMirror(true);
    // Los propios espejos, la selección y las gotas no salen en el reflejo.
    for (const c of visible) c.mirror.visible = false;
    const hidden = [this.selection, this.paintPrev.mesh, this.selBox, this.pasteBox, ...(this.copy.ghost ? [this.copy.ghost.group] : []), this.weather.rainMesh, this.weather.snowMesh].filter((o) => o.visible);
    hidden.forEach((o) => { o.visible = false; });
    this.mirrorCam.position.copy(eye);
    this.mirrorCam.updateMatrixWorld(); // no está en la escena: hay que actualizarla a mano
    const auto = this.renderer.autoClear;
    this.renderer.autoClear = true;
    this.mirrorCam.update(this.renderer, this.scene);
    this.renderer.autoClear = auto;
    for (const c of visible) c.mirror.visible = true;
    this.chunks.showAllForMirror(false);
    hidden.forEach((o) => { o.visible = true; });
  }

  // Posiciones reflejadas de (x, z) con la simetría activa: [{x, z, sx, sz}] (sx/sz = -1 en el eje reflejado).
  mirrors(x, y, z) {
    const s = this.sym;
    if (!s || !this.buildMode || (this.survival.on && !this.breaking && this.bag.count(this.hotbar[this.slot]) < 4)) return [];
    const out = [];
    if (s.ax) out.push({ x: s.sumX - x, z, sx: -1, sz: 1 });
    if (s.az) out.push({ x, z: s.sumZ - z, sx: 1, sz: -1 });
    if (s.ax && s.az) out.push({ x: s.sumX - x, z: s.sumZ - z, sx: -1, sz: -1 });
    return out.filter((m) => m.x !== x || m.z !== z);
  }

  // Ventana de más herramientas (Tab en modo construcción).
  openToolsDialog() {
    const target = this.target ? this.target.id : null;
    const body = this.openDialog('Más herramientas');
    const hand = itemOf(this.hotbar[this.slot]);
    body.appendChild(el('p', 'dlgText', 'Usan la selección (Z y X) y el bloque de la mano: ' + BLOCKS[hand].name + '.'));
    const grid = body.appendChild(el('div', 'toolGrid'));
    const tool = (label, help, fn) => {
      const card = grid.appendChild(el('div', 'toolCard'));
      const b = card.appendChild(el('button', 'mc-btn', label));
      card.appendChild(el('div', 'toolCardNote', help));
      b.title = help;
      b.onclick = () => { this.closeDialog(); this.lock(); fn(); };
    };
    tool('Reemplazar', 'Cambia en la selección el bloque al que apuntabas por el de la mano', () => this.shapeTool('replace', target));
    tool('Muros', 'Las cuatro paredes de la selección', () => this.shapeTool('walls'));
    tool('Caja hueca', 'Paredes, suelo y techo', () => this.shapeTool('box'));
    tool('Cilindro', 'Cilindro macizo dentro de la selección', () => this.shapeTool('cyl'));
    tool('Anillo', 'Cilindro hueco (torres, pozos)', () => this.shapeTool('ring'));
    tool('Esfera', 'Esfera hueca dentro de la selección', () => this.shapeTool('sphere'));
    tool('Cúpula', 'Media esfera hueca: la base es el suelo de la selección', () => this.shapeTool('dome'));
    body.appendChild(el('div', 'optGroup', 'Repetir la copia en fila'));
    body.appendChild(el('p', 'dlgNote', 'Columnas, ventanas, farolas, plantas de una torre...: lo copiado (C), varias veces seguidas y a la misma distancia.'));
    body.appendChild(el('div', 'row')).appendChild(el('button', 'mc-btn', 'Repetir en fila...')).onclick = () => { this.closeDialog(); this.copy.openRepeat(); };
    body.appendChild(el('div', 'optGroup', 'Pincel mezclado'));
    body.appendChild(el('p', 'dlgNote', this.mixOn() ? 'Activado: ' + this.mix.items.length + ' bloques.' : 'Pinta con una mezcla de bloques al azar (muros viejos, caminos...). También vale para rellenar y para las formas de arriba.'));
    const mixBtn = body.appendChild(el('div', 'row')).appendChild(el('button', 'mc-btn', 'Configurar mezcla'));
    mixBtn.onclick = () => this.openMixDialog();
    body.appendChild(el('div', 'optGroup', 'Simetría'));
    body.appendChild(el('p', 'dlgNote', 'Lo que pongas o rompas a mano se repite reflejado respecto al centro de la selección.'));
    const row = body.appendChild(el('div', 'row'));
    const sym = (ax, az, label) => {
      const b = row.appendChild(el('button', 'mc-btn', label));
      b.onclick = () => {
        const s = this.selBounds();
        if ((ax || az) && !s) { this.toast('Marca antes las dos esquinas (Z y X)'); return; }
        this.sym = ax || az ? { ax, az, sumX: s.x0 + s.x1, sumZ: s.z0 + s.z1 } : null;
        this.toast(this.sym ? 'Simetría activada' : 'Simetría desactivada');
        this.updateBuildPanel();
        this.closeDialog(); this.lock();
      };
    };
    sym(true, false, 'En X'); sym(false, true, 'En Z'); sym(true, true, 'En X y Z'); sym(false, false, 'Quitar');
    // Cúpula grande sobre la selección (buildDome).
    body.appendChild(el('div', 'optGroup', 'Cúpula grande'));
    body.appendChild(el('p', 'dlgNote', 'Marca con Z y X el suelo de la cúpula (encima del tambor), de cualquier medida, también ovalada. Si la selección tiene altura, la cúpula llega hasta arriba; si no, la altura sale del perfil. Se hace con el bloque de la mano; con «suave», también con sus escaleras y losas. Para cúpulas grandes: hasta 11 de ancho, las de Arquitectura quedan más finas.'));
    const drow = body.appendChild(el('div', 'row'));
    const dk = (opts, val) => { const q = drow.appendChild(el('select', 'mc-input')); for (const [v, t] of opts) q.appendChild(el('option', '', t)).value = v; q.value = val; return q; };
    const ds = this.domeSettings || (this.domeSettings = { prof: 'semi', plan: 'round', smooth: true });
    const dProf = dk(Object.entries(DOME_PROFILES).map(([k, p]) => [k, 'Perfil ' + p.name]), ds.prof);
    const dPlan = dk([['round', 'Planta redonda u ovalada'], ['oct', 'Planta octogonal']], ds.plan);
    const smL = drow.appendChild(el('label', 'optRow'));
    const dSmooth = smL.appendChild(el('input')); dSmooth.type = 'checkbox'; dSmooth.checked = ds.smooth;
    smL.appendChild(el('span', '', 'Suave'));
    const bDome = body.appendChild(el('div', 'row')).appendChild(el('button', 'mc-btn', 'Hacer cúpula'));
    bDome.onclick = () => {
      Object.assign(ds, { prof: dProf.value, plan: dPlan.value, smooth: dSmooth.checked });
      this.closeDialog(); this.lock();
      this.buildDome(ds);
    };
    // Curvas (blocks-v12.js, CURVE12): torres y muros curvos, arcos, bóvedas y escaleras de caracol (curveTool).
    body.appendChild(el('div', 'optGroup', 'Curvas'));
    body.appendChild(el('p', 'dlgNote', 'Con la selección (Z y X) y el material de la mano (piedra, sillería, ladrillo, mármol, enlucido, toba, arenisca, madera...). Torre o muro curvo: un círculo del ancho de la selección y de su alto (media: la mitad de allá; cuarto: la de allá a la derecha). Arco: marca el hueco entero (luz y alto); se rellena lo de encima de la curva. Bóveda: marca el suelo de la bóveda (lo alto de los muros). Escalera de caracol: un cuadrado de 3, 5, 7 o 9 de lado y el alto que quieras.'));
    const crow = body.appendChild(el('div', 'row'));
    const ck = (opts, val) => { const q = crow.appendChild(el('select', 'mc-input')); for (const [v, t] of opts) q.appendChild(el('option', '', t)).value = v; q.value = val; return q; };
    const cs = this.curveSettings || (this.curveSettings = { th: 1, part: 'full', arch: 0, vault: 0 });
    const cTh = ck([['1', 'Grueso 1'], ['2', 'Grueso 2'], ['3', 'Grueso 3']], String(cs.th));
    const cPart = ck([['full', 'Círculo entero'], ['half', 'Medio (el de allá)'], ['quarter', 'Cuarto (allá a la derecha)']], cs.part);
    const cArch = ck([['0', 'Arco de medio punto'], ['1', 'Arco apuntado'], ['2', 'Arco rebajado']], String(cs.arch));
    const cVault = ck([['0', 'Bóveda de arista'], ['1', 'Bóveda de crucería'], ['2', 'Bóveda de cañón']], String(cs.vault));
    const cbRow = body.appendChild(el('div', 'row'));
    const cb = (label, kind) => {
      const b = cbRow.appendChild(el('button', 'mc-btn', label));
      b.onclick = () => { Object.assign(cs, { th: +cTh.value, part: cPart.value, arch: +cArch.value, vault: +cVault.value }); this.closeDialog(); this.lock(); this.curveTool(kind, cs); };
    };
    cb('Torre o muro curvo', 'tower'); cb('Arco', 'arch'); cb('Bóveda', 'vault'); cb('Escalera de caracol', 'spiral');
    // Jardín: laberinto de setos (mazeTool).
    body.appendChild(el('div', 'optGroup', 'Jardín'));
    body.appendChild(el('p', 'dlgNote', 'Laberinto: marca con Z y X el suelo (y el alto, si quieres muros más altos que uno) y lleva en la mano el seto (o el bloque) de los muros. Cada vez sale uno distinto, con la entrada y la salida en lados opuestos.'));
    const mzRow = body.appendChild(el('div', 'row'));
    // (Versión 12: el ancho de los pasillos, 1 o 2; se recuerda.)
    const sMw = mzRow.appendChild(el('select', 'mc-input'));
    for (const [v, t] of [['1', 'Camino de 1 de ancho'], ['2', 'Camino de 2 de ancho']]) sMw.appendChild(el('option', '', t)).value = v;
    sMw.value = String(this.mazeWidth || 1);
    sMw.onchange = () => { this.mazeWidth = +sMw.value; };
    const bMaze = mzRow.appendChild(el('button', 'mc-btn', 'Hacer laberinto'));
    bMaze.onclick = () => { this.closeDialog(); this.lock(); this.mazeTool(); };
    // Tejado automático sobre la selección.
    body.appendChild(el('div', 'optGroup', 'Tejado'));
    body.appendChild(el('p', 'dlgNote', 'Marca con Z y X la casa hasta lo alto de los muros: el tejado se pone encima, sobre la planta de la casa (también en L, en U o en T: cada ala con su tejado). Con un bloque normal en la mano (madera, piedra...) se cierran los hastiales y lo que queda entre el muro y el tejado. La mansarda: dos hileras muy empinadas y encima un tejado suave.'));
    const rrow = body.appendChild(el('div', 'row'));
    const mk = (opts, val) => { const s = rrow.appendChild(el('select', 'mc-input')); for (const [v, t] of opts) s.appendChild(el('option', '', t)).value = v; s.value = val; return s; };
    const rs = this.roofSettings || (this.roofSettings = { mat: 0, style: 'gable', pitch: 'steep', eave: true });
    const sMat = mk(ROOF8.map((r, i) => [String(i), r.name]), String(rs.mat));
    const sStyle = mk([['gable', 'A dos aguas'], ['hip', 'A cuatro aguas'], ['shed', 'A un agua (sube hacia donde miras)'], ['mansard', 'Mansarda']], rs.style);
    const sPitch = mk([['steep', 'Empinado'], ['soft', 'Suave'], ['spire', 'Aguja (muy empinado)']], rs.pitch);
    const eaveL = rrow.appendChild(el('label', 'optRow'));
    const sEave = eaveL.appendChild(el('input')); sEave.type = 'checkbox'; sEave.checked = rs.eave;
    eaveL.appendChild(el('span', '', 'Alero'));
    const bRoof = body.appendChild(el('div', 'row')).appendChild(el('button', 'mc-btn', 'Hacer tejado'));
    bRoof.onclick = () => {
      Object.assign(rs, { mat: +sMat.value, style: sStyle.value, pitch: sPitch.value, eave: sEave.checked });
      this.closeDialog(); this.lock();
      this.buildRoof(rs);
    };
    // Terreno, terrazas, regla, rejilla y guía (versión 12: buildtools.js).
    const T12 = this.tools;
    // Casa completa (versión 12: buildtools.js).
    body.appendChild(el('div', 'optGroup', 'Casa completa'));
    body.appendChild(el('p', 'dlgNote', 'Marca con Z y X, en el suelo, las esquinas de la casa (mejor en suelo llano: si no, haz antes una plataforma). Para una casa en L, en U o en T, dibuja antes el contorno en el suelo con una fila de bloques cualquiera y márcalo entero. El estilo rellena las opciones; luego puedes cambiar cada una. Altura entre techos: con media altura (2,5, 3,5...) el techo es de media losa. La puerta sale en el lado más cerca de ti. Ctrl+Z la quita entera.'));
    const hs = this.houseSettings || (this.houseSettings = Object.assign({ style: 'medieval', floors: 2, shape: 'gable', pitch: 'steep', hBase: 3, hUp: 2.5, chimney: true }, T12.houseStyles().medieval));
    const HM = T12.houseMaterials(), HSt = T12.houseStyles();
    if (!HSt[hs.style]) hs.style = 'medieval';
    const hgrid = body.appendChild(el('div', 'houseGrid'));
    const hsel = (label, opts, val, onchange) => {
      const row = hgrid.appendChild(el('label', 'optRow')); row.appendChild(el('span', '', label));
      const s = row.appendChild(el('select', 'mc-input'));
      for (const [v, t] of opts) s.appendChild(el('option', '', t)).value = String(v);
      s.value = String(val); if (onchange) s.onchange = onchange; return s;
    };
    const fields = {};
    const fillStyle = (st) => { for (const k of ['wall', 'ground', 'corner', 'floor', 'roof', 'win']) if (fields[k]) fields[k].value = String(st[k]); };
    fields.style = hsel('Estilo', Object.entries(HSt).map(([k, v]) => [k, v.name]), hs.style, () => fillStyle(HSt[fields.style.value]));
    fields.wall = hsel('Muros', [[-1, 'El bloque de la mano'], ...HM.wall], hs.wall);
    fields.ground = hsel('Planta baja', [[0, 'Como los muros'], ...HM.wall], hs.ground);
    fields.corner = hsel('Esquinas', [[0, 'Como los muros'], ...HM.wall], hs.corner);
    fields.floor = hsel('Suelos', HM.floor, hs.floor);
    fields.roof = hsel('Tejado', ROOF8.map((r, i) => [i, r.name]), hs.roof);
    fields.shape = hsel('Forma', [['gable', 'A dos aguas'], ['hip', 'A cuatro aguas'], ['mansard', 'Mansarda'], ['shed', 'A un agua']], hs.shape);
    fields.pitch = hsel('Inclinación', [['steep', 'Liso (empinado)'], ['soft', 'Suave'], ['spire', 'Aguja (muy empinado)']], hs.pitch);
    fields.win = hsel('Ventanas', T12.houseWindows().map((v) => [v[0], v[1]]), hs.win);
    fields.floors = hsel('Plantas', [1, 2, 3, 4].map((n) => [n, n + (n > 1 ? ' plantas' : ' planta')]), hs.floors);
    const hh = [2.5, 3, 3.5, 4, 4.5].map((v) => [v, String(v).replace('.', ',') + ' bloques']);
    fields.hBase = hsel('Techo planta baja', hh, hs.hBase);
    fields.hUp = hsel('Techo de las de arriba', hh, hs.hUp);
    fields.chimney = hsel('Chimenea', [['1', 'Con chimenea y hogar'], ['0', 'Sin chimenea']], hs.chimney ? '1' : '0');
    body.appendChild(el('div', 'row')).appendChild(el('button', 'mc-btn', 'Hacer casa')).onclick = () => {
      Object.assign(hs, { style: fields.style.value, wall: +fields.wall.value, ground: +fields.ground.value, corner: +fields.corner.value, floor: +fields.floor.value,
        roof: +fields.roof.value, shape: fields.shape.value, pitch: fields.pitch.value, win: fields.win.value, floors: +fields.floors.value,
        hBase: +fields.hBase.value, hUp: +fields.hUp.value, chimney: fields.chimney.value === '1' });
      this.closeDialog(); this.lock();
      if (!this.guestBlocked('tools')) T12.house(hs);
    };
    body.appendChild(el('div', 'optGroup', 'Pincel de terreno'));
    body.appendChild(el('p', 'dlgNote', 'Clic derecho donde apuntes (mantenlo pulsado): sube, baja, allana (a la altura de donde empiezas) o suaviza el suelo, más en el centro que en el borde. Solo mueve terreno (hierba, tierra, piedra, arena...): lo que tiene encima casas, árboles o vías no se toca. En el pincel: 1-4 cambia de modo, [ y ] el radio; Retroceso lo deja. Cada trazo se deshace con Ctrl+Z.'));
    const brow = body.appendChild(el('div', 'row'));
    const sRad = brow.appendChild(el('select', 'mc-input'));
    for (const r of TOOLS12.brushRadius) sRad.appendChild(el('option', '', 'Radio ' + r)).value = String(r);
    sRad.value = String(T12.brush.r);
    for (const [op, label] of Object.entries(T12.brushNames())) {
      const b = brow.appendChild(el('button', 'mc-btn', label));
      b.onclick = () => { this.closeDialog(); this.lock(); T12.startBrush(op, +sRad.value); };
    }
    body.appendChild(el('div', 'optGroup', 'Plataforma y terrazas'));
    body.appendChild(el('p', 'dlgNote', 'Con muros de contención del bloque de la mano (o de ladrillo de piedra). Plataforma: marca con Z y X la zona, a la altura del suelo que quieres; queda llana, cortando o rellenando, con muro donde el terreno de al lado queda más alto o más bajo. Terrazas: marca la ladera; queda en escalones que siguen las curvas de nivel.'));
    const trow = body.appendChild(el('div', 'row'));
    const sStep = trow.appendChild(el('select', 'mc-input'));
    for (const n of [1, 2, 3, 4, 5]) sStep.appendChild(el('option', '', 'Escalones de ' + n)).value = String(n);
    sStep.value = String(T12.terraceStep || 2);
    const parL = trow.appendChild(el('label', 'optRow'));
    const sPar = parL.appendChild(el('input')); sPar.type = 'checkbox'; sPar.checked = !!T12.parapet;
    parL.appendChild(el('span', '', 'Pretil (un bloque más de muro)'));
    const trow2 = body.appendChild(el('div', 'row'));
    const terraceOpts = () => { T12.terraceStep = +sStep.value; T12.parapet = sPar.checked; return { step: +sStep.value, parapet: sPar.checked }; };
    trow2.appendChild(el('button', 'mc-btn', 'Hacer plataforma')).onclick = () => { const o = terraceOpts(); this.closeDialog(); this.lock(); if (!this.guestBlocked('tools')) T12.platform(o); };
    trow2.appendChild(el('button', 'mc-btn', 'Hacer terrazas')).onclick = () => { const o = terraceOpts(); this.closeDialog(); this.lock(); if (!this.guestBlocked('tools')) T12.terraces(o); };
    body.appendChild(el('div', 'optGroup', 'Regla y rejilla'));
    body.appendChild(el('p', 'dlgNote', 'Regla: clic derecho en un bloque y luego en otro; encima de la barra salen las medidas (bloques de uno a otro, distancia, pendiente). Rejilla: líneas en el suelo al que apuntas, con una más marcada cada tantos bloques, para alinear.'));
    const rgrow = body.appendChild(el('div', 'row'));
    rgrow.appendChild(el('button', 'mc-btn', 'Regla')).onclick = () => { this.closeDialog(); this.lock(); T12.setMode('ruler'); this.toast('Regla: clic derecho en dos bloques · Retroceso salir'); };
    const sGrid = rgrow.appendChild(el('select', 'mc-input'));
    for (const n of [2, 4, 5, 8, 10, 16]) sGrid.appendChild(el('option', '', 'Marcas cada ' + n)).value = String(n);
    sGrid.value = String(T12.gridStep);
    rgrow.appendChild(el('button', 'mc-btn', T12.gridOn ? 'Quitar rejilla' : 'Poner rejilla')).onclick = () => { const on = !T12.gridOn; T12.setGrid(on, +sGrid.value); this.closeDialog(); this.lock(); this.toast(on ? 'Rejilla puesta' : 'Rejilla quitada'); };
    body.appendChild(el('div', 'optGroup', 'Modo guía'));
    body.appendChild(el('p', 'dlgNote', 'Para levantar a mano una construcción guardada: en Construcciones guardadas (I), botón Guía. Se ve en transparente lo que falta y en rojo lo que sobra.' + (T12.guide ? ' Ahora: "' + T12.guide.name + '".' : '')));
    const grow = body.appendChild(el('div', 'row'));
    const sLay = grow.appendChild(el('select', 'mc-input'));
    for (const [v, t] of [['all', 'Ver todo lo que falta'], ['layer', 'Ver solo la capa más baja que falta']]) sLay.appendChild(el('option', '', t)).value = v;
    sLay.value = T12.guideLayers ? 'layer' : 'all';
    sLay.onchange = () => { T12.guideLayers = sLay.value === 'layer'; if (T12.guide) { T12.guide.layers = T12.guideLayers; T12.guide.dirty = true; } };
    // Rampa automática sobre la selección.
    body.appendChild(el('div', 'optGroup', 'Rampa'));
    body.appendChild(el('p', 'dlgNote', 'Marca con Z y X el suelo donde va la rampa: sube hacia donde estás mirando, a lo largo de la selección, y se rellena por debajo.'));
    const prow = body.appendChild(el('div', 'row'));
    const pk = (opts, val) => { const s = prow.appendChild(el('select', 'mc-input')); for (const [v, t] of opts) s.appendChild(el('option', '', t)).value = v; s.value = val; return s; };
    const ps = this.rampSettings || (this.rampSettings = { mat: 0, n: 2, fill: true });
    const pMat = pk(RAMP8.mats.map((m, i) => [String(i), m.name]), String(ps.mat));
    const pN = pk(RAMP8.slopes.map(([n, deg]) => [String(n), deg + (n > 1 ? ' (1 de cada ' + n + ')' : ' (1 de cada 1)')]), String(ps.n));
    const fillL = prow.appendChild(el('label', 'optRow'));
    const pFill = fillL.appendChild(el('input')); pFill.type = 'checkbox'; pFill.checked = ps.fill;
    fillL.appendChild(el('span', '', 'Rellenar debajo'));
    const look = this.lastDir ? { x: this.lastDir.x, z: this.lastDir.z } : { x: 0, z: -1 };
    const bRamp = body.appendChild(el('div', 'row')).appendChild(el('button', 'mc-btn', 'Hacer rampa'));
    bRamp.onclick = () => {
      Object.assign(ps, { mat: +pMat.value, n: +pN.value, fill: pFill.checked });
      this.closeDialog(); this.lock();
      this.buildRamp(ps, dirFromLook(look.x, look.z));
    };
    // Ordenado en pestañas: a la izquierda, la lista de herramientas por grupos; a la derecha, solo la elegida (se recuerda
    // la última). Se monta con lo de arriba: cada título (optGroup) empieza una sección.
    const kids = [...body.children], intro = kids.shift(), secs = [{ name: 'Formas', nodes: [] }];
    for (const n of kids) { if (n.classList.contains('optGroup')) secs.push({ name: n.textContent, nodes: [n] }); else secs[secs.length - 1].nodes.push(n); }
    const GROUPS = [['Construir', ['Formas', 'Casa completa', 'Tejado', 'Cúpula grande', 'Curvas', 'Rampa', 'Repetir la copia en fila']], ['Pintar', ['Pincel mezclado', 'Simetría', 'Jardín']],
      ['Terreno', ['Pincel de terreno', 'Plataforma y terrazas']], ['Medir y guiar', ['Regla y rejilla', 'Modo guía']]];
    const known = new Set(GROUPS.flatMap((gp) => gp[1])), extra = secs.filter((sc) => !known.has(sc.name)).map((sc) => sc.name);
    if (extra.length) GROUPS.push(['Otras', extra]);
    $('dialog').firstElementChild.classList.add('wide', 'toolsDlg');
    body.innerHTML = '';
    body.appendChild(intro);
    // Buscador: deja en la lista solo las herramientas cuyo nombre o texto lo contiene (y enseña la primera).
    const norm = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    for (const sc of secs) sc.text = norm(sc.name + ' ' + sc.nodes.map((n) => n.textContent).join(' '));
    const lay = body.appendChild(el('div', 'toolsLayout')), side = lay.appendChild(el('div', 'toolsSide')), pane = lay.appendChild(el('div', 'toolsPane'));
    const btns = {};
    const show = (name) => {
      const sc = secs.find((x) => x.name === name) || secs[0];
      this.toolsTab = sc.name; pane.innerHTML = '';
      if (sc.name === 'Formas') pane.appendChild(el('div', 'optGroup', 'Formas'));
      for (const n of sc.nodes) pane.appendChild(n);
      for (const k in btns) btns[k].classList.toggle('on', k === sc.name);
      pane.scrollTop = 0;
    };
    const find = side.appendChild(el('input', 'mc-input toolsFind')); find.placeholder = 'Buscar...';
    find.oninput = () => {
      const q = norm(find.value.trim()); let first = null;
      for (const sc of secs) { const ok = !q || sc.text.includes(q); if (btns[sc.name]) btns[sc.name].classList.toggle('hidden', !ok); if (ok && !first) first = sc.name; }
      for (const gEl of side.querySelectorAll('.toolsSideGroup')) { let n = gEl.nextElementSibling, any = false; while (n && n.classList.contains('toolsTab')) { if (!n.classList.contains('hidden')) any = true; n = n.nextElementSibling; } gEl.classList.toggle('hidden', !any); }
      if (first && q) show(first);
    };
    find.onkeydown = (e) => e.stopPropagation();
    for (const [gname, names] of GROUPS) {
      side.appendChild(el('div', 'toolsSideGroup', gname));
      for (const nm of names) if (secs.some((x) => x.name === nm)) { const b = side.appendChild(el('button', 'toolsTab', nm)); b.onclick = () => show(nm); btns[nm] = b; }
    }
    show(this.toolsTab || 'Formas');
    const close = body.appendChild(el('div', 'row')).appendChild(el('button', 'mc-btn', 'Cerrar'));
    close.onclick = () => { this.closeDialog(); this.lock(); };
  }

  // ---------- Pincel de bloques mezclados ----------
  mixOn() { return !this.survival.on && !!(this.mix && this.mix.on && this.mix.items.length); }

  // Un bloque al azar de la mezcla, según su proporción.
  mixPick(fallback) {
    if (!this.mixOn()) return fallback;
    const it = this.mix.items;
    let r = Math.random() * it.reduce((n, m) => n + m.w, 0);
    for (const m of it) { r -= m.w; if (r <= 0) return m.id; }
    return it[it.length - 1].id;
  }

  // Pinta alrededor del bloque apuntado. Lo que ya es de la mezcla no se toca (mantener pulsado no hace parpadear).
  paintMix(h) {
    const w = this.world, m = this.mix, r = m.radius, mine = new Set(m.items.map((i) => i.id));
    const exposed = (x, y, z) => DIRS6.some(([a, b, c]) => !BLOCKS[w.get(x + a, y + b, z + c)].opaque);
    const n = this.toolBulk((put) => {
      for (let y = h.y - r; y <= h.y + r; y++) for (let z = h.z - r; z <= h.z + r; z++) for (let x = h.x - r; x <= h.x + r; x++) {
        if ((x - h.x) ** 2 + (y - h.y) ** 2 + (z - h.z) ** 2 > (r + 0.5) ** 2) continue;
        const id = w.get(x, y, z), d = BLOCKS[id];
        if (id === B.AIR || d.liquid || d.door || d.big || d.sign || id === B.BEDROCK || mine.has(id)) continue;
        if (m.surface && !exposed(x, y, z)) continue;
        put(x, y, z, this.mixPick(id));
      }
    });
    if (n) Sound.block('place', soundMaterial(BLOCKS[m.items[0].id]));
  }

  openMixDialog() {
    const m = this.mix || (this.mix = { items: [], radius: 2, surface: true, on: false });
    const body = this.openDialog('Pincel mezclado');
    const hand = itemOf(this.hotbar[this.slot]), list = body.appendChild(el('div'));
    const total = () => m.items.reduce((n, i) => n + i.w, 0);
    const draw = () => {
      list.innerHTML = '';
      if (!m.items.length) list.appendChild(el('div', 'saveEmpty', 'La mezcla está vacía: añade bloques.'));
      for (const it of m.items) {
        const row = list.appendChild(el('div', 'mixRow'));
        row.appendChild(el('img')).src = Textures.icon(it.id);
        row.appendChild(el('span', '', BLOCKS[it.id].name));
        const r = row.appendChild(el('input')); r.type = 'range'; r.min = 1; r.max = 10; r.step = 1; r.value = it.w;
        const pct = row.appendChild(el('span', 'optVal'));
        pct.style.flex = '0 0 60px';
        pct.textContent = Math.round(100 * it.w / total()) + '%';
        r.oninput = () => { it.w = +r.value; for (const [k, c] of [...list.children].entries()) { const o = c.querySelector('.optVal'); if (o) o.textContent = Math.round(100 * m.items[k].w / total()) + '%'; } };
        const del = row.appendChild(el('button', 'mc-btn small danger', 'Quitar'));
        del.onclick = () => { m.items.splice(m.items.indexOf(it), 1); draw(); };
      }
    };
    draw();
    const add = body.appendChild(el('div', 'row'));
    const bAdd = add.appendChild(el('button', 'mc-btn', 'Añadir ' + BLOCKS[hand].name));
    bAdd.onclick = () => {
      if (BLOCKS[hand].door || BLOCKS[hand].bigItem) { this.toast('Las puertas no se pueden mezclar'); return; }
      if (!m.items.some((i) => i.id === hand)) m.items.push({ id: hand, w: 5 });
      draw();
    };
    const presets = [['', 'Mezclas preparadas…'], ['muro', 'Muro viejo'], ['camino', 'Camino de tierra'], ['roca', 'Roca natural'], ['arena', 'Playa']];
    const sel = add.appendChild(el('select', 'mc-input'));
    for (const [v, t] of presets) sel.appendChild(el('option', '', t)).value = v;
    sel.onchange = () => {
      const P = { muro: [[B.STONE_BRICK, 6], [B.MOSSY_STONE_BRICK, 3], [B.COBBLE, 2], [B.MOSSY, 1]], camino: [[B.GRAVEL, 5], [B.DIRT, 3], [B.COBBLE, 2]], roca: [[B.STONE, 7], [B.COBBLE, 2], [B.GRAVEL, 1]], arena: [[B.SAND, 8], [B.GRAVEL, 2]] }[sel.value];
      if (P) { m.items = P.map(([id, w]) => ({ id, w })); draw(); }
    };
    const opt = body.appendChild(el('label', 'optRow'));
    opt.appendChild(el('span', '', 'Tamaño del pincel'));
    const size = opt.appendChild(el('select', 'mc-input'));
    for (const [v, t] of [[0, 'Sin pincel: al poner bloques'], [1, 'Pequeño'], [2, 'Mediano'], [3, 'Grande'], [5, 'Muy grande'], [8, 'Enorme']]) size.appendChild(el('option', '', t)).value = v;
    size.value = m.radius;
    const opt2 = body.appendChild(el('label', 'optRow'));
    opt2.appendChild(el('span', '', 'Solo la superficie'));
    const surf = opt2.appendChild(el('input')); surf.type = 'checkbox'; surf.checked = m.surface;
    body.appendChild(el('p', 'dlgNote', 'Con pincel: clic derecho cambia los bloques de alrededor por la mezcla, sin poner ni quitar nada más. Sin pincel: cada bloque que pongas sale al azar. Ctrl+Z deshace. Agachado se usa normal.'));
    const row = body.appendChild(el('div', 'row'));
    const save = () => { m.radius = +size.value; m.surface = surf.checked; };
    row.appendChild(el('button', 'mc-btn', 'Activar')).onclick = () => {
      save();
      if (!m.items.length) { this.toast('Añade algún bloque a la mezcla'); return; }
      m.on = true; this.closeDialog(); this.lock(); this.toast('Pincel mezclado activado');
    };
    row.appendChild(el('button', 'mc-btn', 'Desactivar')).onclick = () => { save(); m.on = false; this.closeDialog(); this.lock(); this.toast('Pincel mezclado desactivado'); };
    row.appendChild(el('button', 'mc-btn', 'Volver')).onclick = () => { save(); this.openToolsDialog(); };
  }

  // Tejado sobre la selección: a dos aguas (cumbrera a lo largo del lado largo) o a cuatro aguas; empinado
  // (sube 1 por bloque) o suave (medio bloque por bloque); con alero de 1 bloque. Solo ocupa huecos vacíos.
  // Tejado automático (Más herramientas): buildtools.js, sobre la planta de verdad de la casa.
  buildRoof(o) { return this.tools.roof(o); }

  // Rampa sobre la selección: empieza en el suelo de la selección (su altura más baja) y sube en la dirección
  // d (hacia donde se miraba), 1 bloque cada o.n, a lo largo de toda la selección. Solo ocupa huecos vacíos.
  buildRamp(o, d) {
    const s = this.selBounds();
    if (!s) { this.toast('Marca antes las dos esquinas de la rampa (Z y X)'); return; }
    const m = RAMP8.mats[o.mat], w = this.world, n = o.n, [dx, dz] = DIR_XZ[d];
    const len = dx ? s.x1 - s.x0 + 1 : s.z1 - s.z0 + 1;
    if ((s.x1 - s.x0 + 1) * (s.z1 - s.z0 + 1) > 40000) { this.toast('Rampa demasiado grande'); return; }
    const cnt = this.toolBulk((put) => {
      const set = (x, y, z, id) => { if (w.inBounds(x, y, z) && toolCanReplace(w.get(x, y, z))) put(x, y, z, id); };
      for (let z = s.z0; z <= s.z1; z++) for (let x = s.x0; x <= s.x1; x++) {
        // i: cuántos bloques lleva recorridos la rampa en esta columna.
        const i = dx > 0 ? x - s.x0 : dx < 0 ? s.x1 - x : dz > 0 ? z - s.z0 : s.z1 - z;
        const level = Math.floor(i / n), part = i % n;
        if (o.fill) for (let y = s.y0; y < s.y0 + level; y++) set(x, y, z, m.mat);
        set(x, s.y0 + level, z, m.pieces[n][part] + d);
      }
    });
    this.toast(`Rampa de ${m.name}: sube ${Math.ceil(len / n)} bloques en ${len} (${cnt} bloques)`);
  }

  // Formas con el bloque de la mano dentro de la selección.
  shapeTool(kind, target) {
    const s = this.selBounds();
    if (!s) { this.toast('Marca antes las dos esquinas (Z y X)'); return; }
    const vol = (s.x1 - s.x0 + 1) * (s.y1 - s.y0 + 1) * (s.z1 - s.z0 + 1);
    if (vol > CONFIG.building.toolMaxBlocks) { this.toast(`Selección demasiado grande (${vol} bloques)`); return; }
    const id = this.toolBlock(itemOf(this.hotbar[this.slot])), w = this.world;
    if (BLOCKS[id].door || BLOCKS[id].bigItem || BLOCKS[id].siege || BLOCKS[id].weapon || BLOCKS[id].tool) { this.toast('Eso no se puede usar con las herramientas'); return; }
    if (kind === 'replace' && (target === null || target === undefined)) { this.toast('Apunta al bloque que quieres cambiar antes de pulsar Tab'); return; }
    this.bulkMix = this.mixOn();
    // Centro y radios de la selección (en medios bloques, para que las formas queden centradas).
    const cx = (s.x0 + s.x1 + 1) / 2, cz = (s.z0 + s.z1 + 1) / 2, cy = (s.y0 + s.y1 + 1) / 2;
    const rx = (s.x1 - s.x0 + 1) / 2, rz = (s.z1 - s.z0 + 1) / 2, ry = (s.y1 - s.y0 + 1) / 2;
    const ell = (x, y, z, ax, ay, az, oy) => {
      const dx = (x + 0.5 - cx) / ax, dz = (z + 0.5 - cz) / az, dy = ay ? (y + 0.5 - oy) / ay : 0;
      return dx * dx + dy * dy + dz * dz <= 1;
    };
    const tests = {
      replace: (x, y, z) => itemOf(w.get(x, y, z)) === itemOf(target),
      walls: (x, y, z) => x === s.x0 || x === s.x1 || z === s.z0 || z === s.z1,
      box: (x, y, z) => x === s.x0 || x === s.x1 || z === s.z0 || z === s.z1 || y === s.y0 || y === s.y1,
      cyl: (x, y, z) => ell(x, y, z, rx, 0, rz),
      ring: (x, y, z) => ell(x, y, z, rx, 0, rz) && !ell(x, y, z, rx - 1, 0, rz - 1),
      sphere: (x, y, z) => ell(x, y, z, rx, ry, rz, cy) && !ell(x, y, z, rx - 1, ry - 1, rz - 1, cy),
      dome: (x, y, z) => ell(x, y, z, rx, ry * 2, rz, s.y0) && !ell(x, y, z, rx - 1, ry * 2 - 1, rz - 1, s.y0),
    };
    const test = tests[kind];
    const n = this.toolBulk((put) => { for (let y = s.y0; y <= s.y1; y++) for (let z = s.z0; z <= s.z1; z++) for (let x = s.x0; x <= s.x1; x++) if (test(x, y, z)) put(x, y, z, id); });
    const names = { replace: 'Reemplazado', walls: 'Muros', box: 'Caja hueca', cyl: 'Cilindro', ring: 'Anillo', sphere: 'Esfera', dome: 'Cúpula' };
    this.toast(`${names[kind]}: ${n} bloques de ${BLOCKS[id].name}`);
  }

  // Curvas sobre la selección (Más herramientas; blocks-v12.js, CURVE12) con la pieza del material de la mano: torre o
  // muro curvo (círculo del ancho de la selección; entero, medio o cuarto según hacia dónde se mira), arco (lo de encima
  // del intradós; a lo largo del lado largo de la selección), bóveda (desde el suelo de la selección) o escalera de caracol.
  // Solo se pone donde no hay nada; se deshace de una vez.
  curveTool(kind, cs) {
    const s = this.selBounds();
    if (!s) { this.toast('Marca antes las dos esquinas (Z y X)'); return; }
    const w = this.world, held = itemOf(this.hotbar[this.slot]), piece = CURVE12.pieces.get(held);
    if (!piece) { this.toast('Pon en la mano un material de piedra, sillería, ladrillo, mármol, enlucido, arenisca o madera'); return; }
    const W = s.x1 - s.x0 + 1, L = s.z1 - s.z0 + 1, H = s.y1 - s.y0 + 1, cells = [];
    const add = (x, y, z, fam, l) => { const code = SHAPES.code(fam, l); if ((SHAPES.boxes(code) || []).length) cells.push([x, y, z, code]); };
    if (kind === 'tower') {
      const D = Math.min(W, L);
      if (D < 2 || D > 48) { this.toast('La torre, de 2 a 48 de ancho'); return; }
      const th = Math.min(cs.th, Math.max(1, Math.floor(D / 2))), fam = CURVE12.tower(D, th), c = (D - 1) / 2;
      const ox = s.x0 + Math.floor((W - D) / 2), oz = s.z0 + Math.floor((L - D) / 2), f = dirFromLook(this.lastDir.x, this.lastDir.z);
      const [fx, fz] = DIR_XZ[f], [rx, rz] = DIR_XZ[(f + 1) % 4];
      for (let gz = 0; gz < D; gz++) for (let gx = 0; gx < D; gx++) {
        const ax = gx - c, az = gz - c;
        if (cs.part !== 'full' && ax * fx + az * fz < 0) continue;
        if (cs.part === 'quarter' && ax * rx + az * rz < 0) continue;
        for (let y = s.y0; y <= s.y1; y++) add(ox + gx, y, oz + gz, fam, gz * D + gx);
      }
    } else if (kind === 'arch') {
      const o = W >= L ? 0 : 1, span = o ? L : W, depth = o ? W : L;
      if (span < 2 || span > 24 || H > 32) { this.toast('La luz del arco, de 2 a 24, y el alto, hasta 32'); return; }
      const fam = CURVE12.arch(cs.arch, span, H);
      for (let u = 0; u < span; u++) for (let j = 0; j < H; j++) for (let d = 0; d < depth; d++)
        add(o ? s.x0 + d : s.x0 + u, s.y0 + j, o ? s.z0 + u : s.z0 + d, fam, o * span * H + j * span + u);
    } else if (kind === 'vault') {
      if (W < 2 || L < 2 || W > 24 || L > 24) { this.toast('La bóveda, de 2 a 24 por cada lado'); return; }
      const fam = CURVE12.vault(cs.vault, W, L), F = SHAPES.fam(SHAPES.code(fam, 0));
      for (let gy = 0; gy < F.rows; gy++) for (let gz = 0; gz < L; gz++) for (let gx = 0; gx < W; gx++) add(s.x0 + gx, s.y0 + gy, s.z0 + gz, fam, (gy * L + gz) * W + gx);
    } else {
      const R = Math.min(4, Math.floor((Math.min(W, L) - 1) / 2));
      if (R < 1) { this.toast('La escalera de caracol, en un cuadrado de 3, 5, 7 o 9 de lado'); return; }
      const D = 2 * R + 1, fam = CURVE12.spiral(R, 0), ox = s.x0 + Math.floor((W - D) / 2), oz = s.z0 + Math.floor((L - D) / 2);
      for (let y = s.y0; y <= s.y1; y++) { const gy = (y - s.y0) % 4; for (let gz = 0; gz < D; gz++) for (let gx = 0; gx < D; gx++) add(ox + gx, y, oz + gz, fam, (gy * D + gz) * D + gx); }
    }
    if (cells.length > CONFIG.building.toolMaxBlocks) { this.toast('Demasiado grande para las herramientas'); return; }
    const put = cells.filter(([x, y, z]) => w.inBounds(x, y, z) && isReplaceable(w.get(x, y, z)));
    if (!put.length) { this.toast('No hay sitio libre en la selección'); return; }
    this.toolBulk((p) => { for (const [x, y, z] of put) p(x, y, z, piece); });
    this.setShapes(put.flatMap(([x, y, z, code]) => [this.cellKey(x, y, z), code]));
    const names = { tower: 'Torre', arch: 'Arco', vault: 'Bóveda', spiral: 'Escalera de caracol' };
    this.toast(names[kind] + ': ' + put.length + ' piezas de ' + BLOCKS[held].name.toLowerCase());
  }

  // Laberinto de setos sobre la selección (Más herramientas → Jardín): pasillos de un bloque entre muros de un bloque
  // (recorrido en profundidad al azar: siempre tiene salida y ningún rincón queda aislado), del bloque de la mano y del
  // alto de la selección (si es plana, 2). Entrada y salida en lados opuestos. Solo donde no hay nada; se deshace de una vez.
  mazeTool() {
    const s = this.selBounds();
    if (!s) { this.toast('Marca antes las dos esquinas (Z y X)'); return; }
    const held = itemOf(this.hotbar[this.slot]), hd = BLOCKS[held];
    if (!hd.solid || hd.paint || hd.door || hd.kit) { this.toast('Pon en la mano el seto (o el bloque) de los muros'); return; }
    // Pasillos de p de ancho (1 o 2: Más herramientas) entre muros de uno: cw x cl casillas de pasillo; el laberinto se hace
    // en la rejilla de siempre (W x L, un hueco por casilla) y luego cada fila y columna de pasillo se ensancha a p.
    const p = this.mazeWidth === 2 ? 2 : 1, SW = s.x1 - s.x0 + 1, SL = s.z1 - s.z0 + 1;
    const cw = Math.floor((SW - 1) / (p + 1)), cl = Math.floor((SL - 1) / (p + 1));
    if (cw < 2 || cl < 2) { this.toast('El laberinto, de ' + (2 * p + 3) + ' x ' + (2 * p + 3) + ' como poco'); return; }
    const W = 2 * cw + 1, L = 2 * cl + 1, PW = cw * (p + 1) + 1, PL = cl * (p + 1) + 1;
    const H = s.y1 > s.y0 ? s.y1 - s.y0 + 1 : 2;
    if (PW * PL * H > CONFIG.building.toolMaxBlocks) { this.toast('Laberinto demasiado grande para las herramientas'); return; }
    const open = new Uint8Array(W * L), seen = new Uint8Array(cw * cl), stack = [[0, 0]];
    seen[0] = 1; open[1 * W + 1] = 1;
    while (stack.length) {
      const [cx, cz] = stack[stack.length - 1];
      const next = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => [cx + dx, cz + dz, dx, dz]).filter(([nx, nz]) => nx >= 0 && nz >= 0 && nx < cw && nz < cl && !seen[nz * cw + nx]);
      if (!next.length) { stack.pop(); continue; }
      const [nx, nz, dx, dz] = next[Math.floor(Math.random() * next.length)];
      seen[nz * cw + nx] = 1;
      open[(2 * cz + 1 + dz) * W + (2 * cx + 1 + dx)] = 1;
      open[(2 * nz + 1) * W + (2 * nx + 1)] = 1;
      stack.push([nx, nz]);
    }
    open[1] = 1; open[(L - 1) * W + (W - 2)] = 1;   // entrada y salida
    const w = this.world;
    // (De la rejilla a los bloques: las filas y columnas pares son muro, de 1; las impares, pasillo, de p.)
    const cellOf = (i) => (i % (p + 1) === 0 ? 2 * (i / (p + 1)) : 2 * Math.floor(i / (p + 1)) + 1);
    const n = this.toolBulk((put) => {
      for (let z = 0; z < PL; z++) for (let x = 0; x < PW; x++) if (!open[cellOf(z) * W + cellOf(x)]) for (let y = 0; y < H; y++) {
        const X = s.x0 + x, Y = s.y0 + y, Z = s.z0 + z;
        if (w.inBounds(X, Y, Z) && isReplaceable(w.get(X, Y, Z))) put(X, Y, Z, held);
      }
    });
    this.toast('Laberinto de ' + PW + ' x ' + PL + (p > 1 ? ', camino de ' + p : '') + ': ' + n + ' bloques de ' + hd.name.toLowerCase());
  }

  // Escaleras y losa del mismo material que el bloque mat (para la cúpula grande), o null.
  familyOf(mat) {
    const cache = this.famCache || (this.famCache = new Map());
    if (cache.has(mat)) return cache.get(mat);
    const t = BLOCKS[mat].tex[0];
    const base = (d) => d && (d.item === undefined || d.item === d.id) && d.tex && d.tex[0] === t;
    const stairs = BLOCKS.findIndex((d) => base(d) && d.stair && d.place), slab = BLOCKS.findIndex((d) => base(d) && d.slab && d.place);
    const r = stairs > 0 || slab > 0 ? { stairs: stairs > 0 ? stairs : 0, slab: slab > 0 ? slab : 0 } : null;
    cache.set(mat, r);
    return r;
  }

  // Cúpula grande sobre la selección (Más herramientas): perfil de DOME_PROFILES (blocks-v11.js), planta redonda u ovalada
  // (la elipse de la selección) u octogonal, de bloques enteros o suave (arriba de cada columna, una escalera que sube hacia
  // el centro donde la pendiente es fuerte, o una losa donde es suave). La piel tiene un bloque de grueso y no tapa huecos:
  // baja en cada columna hasta la altura de la vecina más baja. Solo se pone donde no hay nada; se deshace de una vez.
  buildDome(ds) {
    const s = this.selBounds();
    if (!s) { this.toast('Marca antes las dos esquinas (Z y X)'); return; }
    const w = this.world, held = itemOf(this.hotbar[this.slot]), hd = BLOCKS[held];
    if (hd.shape !== 'cube' || !hd.solid || hd.paint) { this.toast('Pon en la mano un bloque entero (piedra, ladrillo, pizarra, cobre...)'); return; }
    const fam = ds.smooth ? this.familyOf(held) : null;
    const P = DOME_PROFILES[ds.prof], rx = (s.x1 - s.x0 + 1) / 2, rz = (s.z1 - s.z0 + 1) / 2, cx = s.x0 + rx, cz = s.z0 + rz;
    const H = s.y1 > s.y0 ? s.y1 - s.y0 + 1 : P.H(Math.min(rx, rz));
    if (rx * rz * 4 * Math.ceil(H) > CONFIG.building.toolMaxBlocks) { this.toast('Cúpula demasiado grande para las herramientas'); return; }
    const tAt = (x, z) => { const dx = Math.abs(x - cx) / rx, dz = Math.abs(z - cz) / rz; return ds.plan === 'oct' ? Math.max(dx, dz, (dx + dz) / Math.SQRT2) : Math.hypot(dx, dz); };
    const hAt = (x, z) => { const t = tAt(x, z); return t > 1 ? null : H * P.f(t); };
    const h0 = (x, z) => { const v = hAt(x, z); return v === null ? 0 : v; };
    const cells = [];
    for (let x = s.x0; x <= s.x1; x++) for (let z = s.z0; z <= s.z1; z++) {
      const px = x + 0.5, pz = z + 0.5, h = hAt(px, pz);
      if (h === null) continue;
      let lo = h - 1;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) lo = Math.min(lo, h0(px + dx, pz + dz));
      const top = Math.floor(h + 1e-6), fr = h - top;
      for (let k = Math.max(0, Math.floor(lo + 1e-6)); k < top; k++) cells.push([x, s.y0 + k, z, held]);
      if (!fam) { if (fr >= 0.5) cells.push([x, s.y0 + top, z, held]); continue; }
      if (fr >= 0.75) { cells.push([x, s.y0 + top, z, held]); continue; }
      if (fr < 0.25) continue;
      const gx = h0(px + 1, pz) - h0(px - 1, pz), gz = h0(px, pz + 1) - h0(px, pz - 1);
      // Escalera solo donde la pendiente va claramente hacia un lado: en las diagonales una escalera recta queda de lado y,
      // vista desde arriba, parece un hoyo.
      const ax = Math.abs(gx), az = Math.abs(gz), steep = Math.max(ax, az) / 2 > 0.35 && Math.max(ax, az) > 2 * Math.min(ax, az);
      if (steep && fam.stairs) {
        const look = Math.abs(gx) >= Math.abs(gz) ? { x: Math.sign(gx), y: 0, z: 0 } : { x: 0, y: 0, z: Math.sign(gz) };
        cells.push([x, s.y0 + top, z, BLOCKS[fam.stairs].place({ n: [0, 1, 0], look, upper: false })]);
      } else if (fam.slab) cells.push([x, s.y0 + top, z, BLOCKS[fam.slab].place({ n: [0, 1, 0], look: { x: 0, y: 0, z: -1 }, upper: false })]);
      else cells.push([x, s.y0 + top, z, held]);
    }
    const n = this.toolBulk((put) => { for (const [x, y, z, id] of cells) if (w.inBounds(x, y, z) && isReplaceable(w.get(x, y, z))) put(x, y, z, id); });
    this.toast('Cúpula ' + P.name + ': ' + n + ' bloques' + (ds.smooth && !fam ? ' (este material no tiene escaleras ni losas: de bloques enteros)' : ''));
  }

  // Campana del pueblo en (x, y, z): su ventana (nombre, tamaño, época, y cuánta gente y casas hay). La primera crea el pueblo; otra
  // con el mismo nombre lo amplía (towns.js). Con cada una llegan unos aldeanos.
  registerVillage(x, y, z) {
    const w = this.world;
    if (this.net.isClient) { this.toast('Solo el anfitrión puede crear pueblos'); return; }
    w.villages = w.villages || [];
    let v = w.villages.find((q) => q.bell && q.bell[0] === x && q.bell[1] === y && q.bell[2] === z);
    const isNew = !v, wild = isNew && w.villages.find((q) => !q.bell && Math.hypot(q.x - x, q.z - z) < Towns.R);   // (un pueblo generado, sin campana: esta es la suya)
    const oldKey = v && v.name ? Towns.key(v) : null;
    document.exitPointerLock();
    const body = this.openDialog(isNew ? 'Nuevo pueblo' : 'Pueblo');
    body.appendChild(el('label', 'dlgLabel', 'Nombre del pueblo (sale en el mapa):'));
    const name = body.appendChild(el('input', 'mc-input'));
    name.maxLength = 30;
    name.value = v && v.name ? v.name : 'Pueblo ' + (new Set(w.villages.filter((q) => q.name).map(Towns.key)).size + 1);
    const line = (label) => { const r = body.appendChild(el('label', 'optRow')); r.appendChild(el('span', '', label)); return r; };
    const r1 = line('Hasta dónde llega'), size = r1.appendChild(el('select', 'mc-input'));
    for (const [r, t] of TOWN_SIZES) size.appendChild(el('option', '', t + ' (' + r + ' bloques)')).value = r;
    size.appendChild(el('option', '', 'A tu gusto')).value = '';
    const r2 = line('Bloques desde la campana'), rad = r2.appendChild(el('input')), radText = r2.appendChild(el('span', 'optVal'));
    rad.type = 'range'; rad.min = Towns.MIN; rad.max = Towns.MAX; rad.step = 5; rad.value = v ? Towns.radius(v) : Towns.R;
    const r3 = line('Cómo visten sus aldeanos'), era = r3.appendChild(el('select', 'mc-input'));
    era.appendChild(el('option', '', 'Como en Opciones (' + (TOWN_ERAS.find((q) => q[0] === CONFIG.mobs.era) || TOWN_ERAS[1])[1] + ')')).value = '';
    for (const [k, t] of TOWN_ERAS) era.appendChild(el('option', '', t)).value = k;
    era.value = (v && v.era) || '';
    const info = body.appendChild(el('p', 'dlgText')), note = body.appendChild(el('p', 'dlgNote'));
    const row = body.appendChild(el('div', 'row'));
    const ok = row.appendChild(el('button', 'mc-btn', isNew ? 'Crear pueblo' : 'Hecho'));
    const cancel = row.appendChild(el('button', 'mc-btn', 'Cancelar'));
    // Cómo quedarían los pueblos con lo que hay puesto en la ventana (sin tocar nada hasta aceptar).
    // (al unirse a un pueblo que ya existe, viste como él, salvo que se elija otra cosa)
    let picked = false;
    era.onchange = () => { picked = true; };
    const plan = () => {
      const twin = w.villages.find((q) => q !== v && q.name && Towns.key(q) === name.value.trim().toLowerCase());
      if (!picked) era.value = (v && v.era) || (twin && twin.era) || '';
      const nm = twin && Towns.key(twin) !== oldKey ? twin.name : name.value.trim() || 'Pueblo', me = { ...(v || {}), x: v ? v.x : x, z: v ? v.z : z, bell: [x, y, z], name: nm, r: +rad.value, era: era.value || undefined };
      const list = w.villages.filter((q) => q !== v && q !== wild).map((q) => (oldKey && Towns.key(q) === oldKey ? { ...q, name: nm } : { ...q }));
      list.push(me);
      return { list, me, key: Towns.key(me) };
    };
    // Cuenta casas y gente, poco a poco mientras la ventana está abierta. Solo vale la última cuenta que se ha pedido.
    let turn = 0;
    const count = () => {
      const my = ++turn, P = plan(), n = Towns.people(this.mobs.list, P.list, P.key).length, bells = Towns.group(P.list, P.key).length, people = n + (n === 1 ? ' aldeano' : ' aldeanos');
      size.value = TOWN_SIZES.some((q) => q[0] === +rad.value) ? rad.value : ''; radText.textContent = rad.value;
      note.textContent = bells > 1 ? 'Este pueblo tiene ' + bells + ' campanas: juntas hacen su forma. El nombre y la época valen para todas; el tamaño es el de esta.' : 'Para que llegue más lejos o tenga otra forma, pon otra campana con el mismo nombre. Si quitas la campana, el pueblo desaparece del mapa.';
      info.textContent = people + ' · contando casas…';
      Towns.show(this, P.list, P.key);
      this.villagers.attach();
      const job = this.villagers.census(P.list, P.key), step = () => {
        if (my !== turn || !info.isConnected || $('dialog').classList.contains('hidden')) return;
        for (const end = performance.now() + 6; performance.now() < end;) {
          const q = job.next();
          if (!q.done) continue;
          const { homes, room, beds } = q.value, left = room - n;
          info.textContent = people + ' · ' + homes + (homes === 1 ? ' casa' : ' casas') + (beds ? ' · ' + beds + (beds === 1 ? ' cama' : ' camas') : '') + ' · ' + (left >= 0 ? 'sitio para ' + left + ' más' : 'faltan casas para ' + -left);
          return;
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    rad.oninput = count;
    size.onchange = () => { if (size.value) rad.value = size.value; count(); };
    name.onchange = count;
    count();
    const done = (save) => {
      turn++;
      this.closeDialog(); this.lock();
      if (!save) { Towns.hide(this); return; }
      const P = plan(), joins = Towns.group(P.list, P.key).length > 1;
      if (wild) P.me.wild = { x: wild.x, z: wild.z, biome: wild.biome };
      if (isNew) P.me.biome = w.biomeAt(x, z);
      for (const q of P.list) if (Towns.key(q) === P.key) { q.name = P.me.name; q.era = P.me.era; }
      w.villages = P.list;
      if (isNew) {
        // Unos aldeanos alrededor de la campana.
        for (let i = 0, t = 0; i < 3 && t < 30; t++) {
          const ax = x + Math.round((Math.random() - 0.5) * 8), az = z + Math.round((Math.random() - 0.5) * 8);
          if (!w.inBounds(ax, y, az) || BLOCKS[w.get(ax, y, az)].solid || BLOCKS[w.get(ax, y + 1, az)].solid || !BLOCKS[w.get(ax, y - 1, az)].solid) continue;
          this.mobs.add('villager', ax + 0.5, y, az + 0.5).home = { x: x + 0.5, z: z + 0.5 };
          i++;
        }
      }
      Towns.changed(this);
      Towns.show(this, w.villages, P.key);
      this.toast((isNew ? (joins ? 'Pueblo ampliado: ' : 'Pueblo creado: ') : 'Pueblo: ') + P.me.name);
    };
    ok.onclick = () => done(true);
    cancel.onclick = () => done(false);
    if (!isNew) row.appendChild(el('button', 'mc-btn', 'Quitar aldeanos…')).onclick = async () => { turn++; await this.removeVillagers(Towns.key(v)); this.registerVillage(x, y, z); };
    name.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); done(true); } };
    name.focus(); name.select();
  }

  // Clic derecho en un aldeano: dónde vive, y darle otra casa.
  openVillager(m) {
    this.mouse[2] = false; this.housing = null;
    if (this.net.isClient) { this.toast('Solo el anfitrión puede cambiar de casa a los aldeanos'); return; }
    if (CONFIG.mobs.villageLife === false) { this.toast('Los aldeanos no hacen vida de pueblo (Opciones → Vida)'); return; }
    const V = this.villagers;
    V.attach(); document.exitPointerLock();
    const h = V.houseOf(m), ready = V.townOf(m).ready, body = this.openDialog('Aldeano'), t = Towns.at(this.world.villages, m.home.x, m.home.z), close = () => { this.closeDialog(); this.lock(); };
    if (t) body.appendChild(el('p', 'dlgText', 'Vive en ' + (t.name || 'un pueblo sin nombre')));
    const far = h && Math.round(Math.hypot(h.door.x - this.player.pos.x, h.door.z - this.player.pos.z)), others = h ? h.who.filter((o) => o !== m && o.casa === h.key).length : 0;
    body.appendChild(el('p', 'dlgText', h ? 'Su casa está a ' + far + ' bloques de ti (X ' + h.door.x + ', Z ' + h.door.z + ')' + (others ? ', con ' + others + (others === 1 ? ' vecino' : ' vecinos') : '') : ready ? 'No tiene casa: no hay ninguna libre cerca' : 'Todavía está buscando casa'));
    if (h) body.appendChild(el('p', 'dlgNote', (m.fija ? 'Se la has asignado tú.' : 'La ha elegido por su cuenta: la libre más cercana de su pueblo.') + (m.lost > V.time ? ' Ahora no encuentra el camino hasta ella.' : '') + ' Caben ' + h.inside.length + (h.beds ? ', con ' + h.beds + (h.beds === 1 ? ' cama.' : ' camas.') : '; no hay camas: duermen en el suelo.')));
    Jobs.row(this, m, body);
    const row = body.appendChild(el('div', 'row')), button = (text, run) => { row.appendChild(el('button', 'mc-btn', text)).onclick = () => { close(); run(); }; };
    button(h ? 'Asignarle otra casa' : 'Asignarle casa', () => { this.housing = { m, until: performance.now() + 120000 }; this.toast('Ve a su nueva casa y haz clic derecho en la puerta (en otra cosa, se cancela)'); });
    if (h) button('Ver dónde está', () => Towns.beam(this, h.door));
    if (m.fija) button('Que elija', () => { V.free(m); this.toast('Volverá a elegir casa por su cuenta'); });
    button('Pedirle un reto', () => this.works.open());
    button('Cerrar', () => {});
  }
  // Eligiendo casa para un aldeano: clic derecho en h.
  pickHouse(h) {
    const { m, until } = this.housing, d = BLOCKS[h.id];
    this.mouse[2] = false; this.swingT = 1;
    if (performance.now() > until || !this.mobs.list.includes(m) || !PathFinder.isDoor(d)) { this.housing = null; this.toast('El aldeano se queda con la casa que tenía'); return; }
    let y = h.y;
    while (BLOCKS[this.world.get(h.x, y, h.z)].door && BLOCKS[this.world.get(h.x, y, h.z)].door.upper) y--;
    const r = this.villagers.assign(m, h.x, y, h.z);
    if (r.error) { this.toast(r.error); return; }   // (se puede probar en otra)
    this.housing = null; Towns.wait = 0; Towns.beam(this, r.h.door, 6);
    this.toast('Casa asignada' + (r.moved ? ': como estaba llena, otro vecino se buscará una nueva' : '. Irá a dormir allí'));
  }

  // Campana quitada: el pueblo pierde ese trozo o, si era la única, deja de existir (los aldeanos se quedan). Uno generado vuelve a ser lo que era.
  dropBell(x, y, z) {
    const w = this.world, v = w.villages.find((q) => q.bell && q.bell[0] === x && q.bell[1] === y && q.bell[2] === z);
    if (!v) return;
    w.villages = w.villages.filter((q) => q !== v);
    if (v.wild) w.villages.push(v.wild);
    Towns.hide(this); Towns.changed(this);
  }

  // Quita del mundo (de verdad) los aldeanos de un pueblo, o todos (key: null), preguntando antes.
  async removeVillagers(key) {
    if (this.net.isClient) { this.toast('Solo el anfitrión puede quitar aldeanos'); return; }
    if (!this.world) { this.toast('Abre antes una partida'); return; }
    const V = this.world.villages, l = key === null ? this.mobs.list.filter((m) => m.type === 'villager') : Towns.people(this.mobs.list, V, key), n = l.length, where = key === null ? 'de todo el mundo' : 'de ' + ((Towns.group(V, key)[0] || {}).name || 'este pueblo');
    if (!n) { this.toast('No hay aldeanos que quitar'); return; }
    if (!await this.confirmDialog('Se ' + (n === 1 ? 'va a quitar 1 aldeano ' : 'van a quitar ' + n + ' aldeanos ') + where + '. No se pueden recuperar, pero puedes poner otros con el huevo. Las casas y las campanas no se tocan.', 'Quitar')) return;
    for (const m of l) { this.villagers.stop(m); this.mobs.remove(m); }
    this.toast(n === 1 ? '1 aldeano quitado' : n + ' aldeanos quitados');
  }

  // Suelta un animal (huevo) en la celda (x, y, z). Los peces, solo en el agua; los aldeanos se quedan por ahí.
  spawnMobAt(type, x, y, z) {
    const w = this.world;
    if (this.net.isClient) { this.toast('Solo el anfitrión puede soltar animales y aldeanos'); return; }
    if (!CONFIG.mobs.enabled) { this.toast('La vida está desactivada (Opciones → Vida)'); return; }
    if (!Mobs.allows(type)) { this.toast(MOB_TYPES[type].name + ': ahora no está entre la vida elegida (Opciones → Vida)'); return; }
    if (!w.inBounds(x, y, z)) return;
    if (MOB_TYPES[type].aquatic && !this.mobs.waterAt(w, x + 0.5, y + 0.5, z + 0.5)) { this.toast('Los peces hay que soltarlos en el agua'); return; }
    if (!MOB_TYPES[type].aquatic && BLOCKS[w.get(x, y, z)].solid) return;
    const m = this.mobs.add(type, x + 0.5, y + (MOB_TYPES[type].aquatic ? 0.3 : 0), z + 0.5, this.player.yaw + Math.PI);
    m.tame = true;   // (criado por el jugador: farm.js)
    if (type === 'horse') Horses.load(m, null);
    if (type === 'villager') m.home = { x: x + 0.5, z: z + 0.5 };
    Sound.pop();
  }

  // ---------- Deshacer y rehacer ----------
  // Una operación: cómo estaban unas celdas antes. { idx: sus índices, old: sus bloques, paint: [cara, valor, ...], shape:
  // [índice, forma, ...], signs: [[índice, líneas], ...], wet: [[índice, nivel], ...], full }. full: lo apuntado es todo lo que
  // tenían (al volver, lo que no esté apuntado se quita). Al deshacer se apunta cómo estaba justo antes, para poder rehacer.
  pushUndo(op) {
    if (this.bag.watch) this.bag.watch.push(op);
    if (!(CONFIG.building.undoSteps > 0)) return;
    this.redoStack = [];   // (algo nuevo: lo deshecho ya no se puede rehacer)
    this.undoStack.push(op);
    while (this.undoStack.length > CONFIG.building.undoSteps) this.undoStack.shift();
  }

  // Apunta en e lo que la celda i tiene además del bloque: pintura, forma, texto y agua de dentro.
  noteExtras(i, e) {
    const w = this.world;
    if (w.paint.size) this.notePaint(i, e.paint);
    if (w.shape.size) this.noteShape(i, e.shape);
    if (w.signs.size) { const t = w.signs.get(i); if (t) e.signs.push([i, t.slice()]); }
    if (w.wet.size) { const l = w.wet.get(i); if (l !== undefined) e.wet.push([i, l]); }
  }

  captureCells(cells) {
    const op = { idx: Int32Array.from(cells), old: new Uint16Array(cells.length), paint: [], shape: [], signs: [], wet: [], full: true };
    op.idx.forEach((i, k) => { op.old[k] = this.world.data[i]; this.noteExtras(i, op); });
    return op;
  }

  // Todas las celdas de las que habla una operación.
  opCells(op) {
    const s = new Set(op.idx);
    for (let k = 0; k < (op.paint || []).length; k += 2) s.add(Math.floor(op.paint[k] / 6));
    for (let k = 0; k < (op.shape || []).length; k += 2) s.add(op.shape[k]);
    for (const [i] of op.signs || []) s.add(i);
    for (const [i] of op.wet || []) s.add(i);
    return [...s];
  }

  // Deja las celdas como dice la operación. Devuelve cuántos bloques cambian.
  restoreOp(op) {
    const w = this.world, layer = w.sx * w.sz;
    const at = (i) => { const x = i % w.sx, z = ((i - x) / w.sx) % w.sz; return [x, (i - x - z * w.sx) / layer, z]; };
    const n = this.toolBulk((put) => { for (let k = op.idx.length - 1; k >= 0; k--) put(...at(op.idx[k]), op.old[k]); }, true);
    const paint = (op.paint || []).slice(), wet = new Map(op.wet || []), signs = new Map(op.signs || []);
    if (op.full) {
      const has = new Set(paint.filter((v, k) => !(k & 1)));
      for (const i of op.idx) {
        if (w.paint.size) for (let f = 0; f < 6; f++) { const k = i * 6 + f; if (w.paint.has(k) && !has.has(k)) paint.push(k, 0); }
        if (w.wet.has(i) && !wet.has(i)) wet.set(i, null);
        if (w.signs.has(i) && !signs.has(i)) signs.set(i, null);
      }
    }
    for (const [i, l] of wet) this.setWet(...at(i), l);
    if (paint.length) this.applyPaintKeys(paint);
    if (op.shape && op.shape.length) this.setShapes(op.shape);
    for (const [i, text] of signs) {
      const [x, y, z] = at(i);
      if (text && !BLOCKS[w.data[i]].sign) continue;
      if (text) w.signs.set(i, text.slice()); else w.signs.delete(i);
      this.net.queue({ t: 's', x, y, z, text: text || null });
    }
    this.rebuildSigns();
    return n;
  }

  stepBack(from, to, none, done) {
    const op = from[from.length - 1];
    if (!op) { this.toast(none); return; }
    if (this.survival.on) { const m = new Map(); for (let k = op.idx.length - 1; k >= 0; k--) m.set(op.idx[k], op.old[k]); if (!this.bag.plan(m)) return; }   // (deshacer también cuesta: lo que vuelve, sale del inventario)
    from.pop();
    const now = this.captureCells(this.opCells(op));
    const n = this.restoreOp(op);
    to.push(now);
    this.toast(n > 1 ? `${done} (${n} bloques)` : done);
    this.updateBuildPanel();
  }
  // Deshace la última operación (de las herramientas o un bloque puesto o quitado a mano), o rehace la última deshecha.
  undo() { this.stepBack(this.undoStack, this.redoStack, 'No hay nada que deshacer', 'Deshecho'); }
  redo() { this.stepBack(this.redoStack, this.undoStack, 'No hay nada que rehacer', 'Rehecho'); }

  // Lo que se hace a mano (poner, romper, con simetría) se anota como una operación que se puede deshacer.
  handAction(fn) {
    this.handOp = new Map();
    this.handExtras = { paint: [], shape: [], signs: [], wet: [] };
    try { fn(); } finally {
      const m = this.handOp, extras = this.handExtras;
      this.handOp = null; this.handExtras = null;
      if (m.size) this.pushUndo(Object.assign({ idx: Int32Array.from(m.keys()), old: Uint16Array.from(m.values()), full: true }, extras));
    }
  }

  // Pega la copia donde toque: la plantilla, la fijada, o donde apuntas; y si hay fila (copytools.js), todas.
  pasteAll(name) {
    if (this.guestBlocked('tools')) return 0;
    const at = this.copy.origins(this.pasteOrigin()), n = this.pasteClipboard(...at[0], at);
    Sound.block('place', 'stone'); this.swingT = 1;
    this.toast(`${name || 'Pegado'}: ${n} bloques${at.length > 1 ? ` (${at.length} copias)` : ''}`);
    this.updateBuildPanel();
    return n;
  }

  // Pega la copia con su esquina en (ox, oy, oz), o en cada una de las esquinas de list. El aire de la copia no borra nada.
  // Todo, con la pintura, los textos y el agua, en un solo deshacer. Devuelve los bloques puestos.
  pasteClipboard(ox, oy, oz, list = [[ox, oy, oz]]) {
    const cb = this.clipboard, w = this.world, cells = [];
    const each = (fn) => {
      for (const [X, Y, Z] of list) for (let y = 0; y < cb.sy; y++) for (let z = 0; z < cb.sz; z++) for (let x = 0; x < cb.sx; x++) {
        const id = cb.data[(y * cb.sz + z) * cb.sx + x];
        if (id !== B.AIR && w.inBounds(X + x, Y + y, Z + z)) fn(X + x, Y + y, Z + z, id);
      }
    };
    each((x, y, z) => cells.push(this.cellKey(x, y, z)));
    const before = this.captureCells(cells);
    const n = this.toolBulk((put) => each(put), true);
    for (const [X, Y, Z] of list) this.pasteExtras(cb, X, Y, Z);
    // (Si la pegas otra vez en el mismo sitio y no cambia nada, no gasta un deshacer.)
    const extras = (o) => JSON.stringify([o.paint, o.shape, o.signs, o.wet]);
    if (n || extras(before) !== extras(this.captureCells(cells))) this.pushUndo(before);
    return n;
  }

  // Tras pegar una copia: texto de los carteles y agua de las piezas que traía.
  pasteExtras(cb, ox, oy, oz) {
    const w = this.world;
    const at = (i) => { const x = i % cb.sx, z = Math.floor(i / cb.sx) % cb.sz, y = Math.floor(i / (cb.sx * cb.sz)); return [ox + x, oy + y, oz + z]; };
    for (const [i, text] of cb.signs || []) {
      const [x, y, z] = at(i);
      if (!w.inBounds(x, y, z) || !BLOCKS[w.get(x, y, z)].sign) continue;
      const key = this.cellKey(x, y, z);
      w.signs.set(key, text.slice());
      this.refreshSignRow(x, y, z);
      this.net.queue({ t: 's', x, y, z, text });
    }
    for (const [i, l] of cb.wet || []) { const [x, y, z] = at(i); this.setWet(x, y, z, l); }
    if (cb.paint && cb.paint.length) this.applyPaint(cb.paint.map(([i, f, p]) => [...at(i), f, p]), false);
    if (cb.shape && cb.shape.length) this.setShapes(cb.shape.flatMap(([i, c]) => { const [x, y, z] = at(i); return w.inBounds(x, y, z) ? [this.cellKey(x, y, z), c] : []; }));
  }

  // ---------- Capturas para revisar (tools/capturar.js) ----------
  // Con ?captura en la dirección, el juego no abre ninguna partida: la herramienta le da una escena y lo dibuja en un
  // mundo vacío que no se guarda, de día, despejado, sin interfaz ni mano. scene.cells: {'x,y,z': id} (las coordenadas de
  // la escena; se ponen en el centro del mundo, sobre un suelo de hierba). Devuelve dónde quedó el (0, 0, 0) de la escena.
  async captureScene(scene) {
    const S = 64, H = 48, w = new World(S, H, S, 1, 0);
    const cells = Object.entries(scene.cells).map(([k, id]) => [...k.split(',').map(Number), id]);
    const minY = Math.min(0, ...cells.map((c) => c[1])), ox = S / 2, oz = S / 2, oy = 8 - minY;
    const at = (x, y, z) => x + z * S + y * S * S;
    for (let x = 0; x < S; x++) for (let z = 0; z < S; z++) { for (let y = 0; y < oy + minY - 1; y++) w.data[at(x, y, z)] = B.DIRT; w.data[at(x, oy + minY - 1, z)] = B.GRASS; }
    for (const [x, y, z, id] of cells) if (w.inBounds(x + ox, y + oy, z + oz)) w.data[at(x + ox, y + oy, z + oz)] = id;
    // (scene.shapes: 'x,y,z' -> forma de las piezas de cúpula y bóveda, como las de World.shape.)
    for (const [k, code] of Object.entries(scene.shapes || {})) { const [x, y, z] = k.split(',').map(Number); if (w.inBounds(x + ox, y + oy, z + oz)) w.shape.set(at(x + ox, y + oy, z + oz), code); }
    w.spawn = { x: ox, y: H - 2, z: oz }; w.villages = []; w.markers = [];
    w.inferWet(); w.computeHeightMap(); w.computeBlockLight(); w.computeBiomes();
    this.time = { mode: scene.time || 'dia', t: FIXED_HOURS[scene.time || 'dia'] };
    this.weather.mode = 'despejado'; this.weather.reset();
    this.hotbar = this.hotbar.map(() => 0); this.updateHotbar();
    this.captureMode = true;
    // still: todo quieto (sin animaciones, partículas ni nubes que se muevan): la misma escena sale siempre igual.
    this.captureStill = !!scene.still; this.lightUniforms.uTime.value = 0;
    if (!this.photoMode) this.togglePhotoMode();
    await this.startWorld(w, { x: ox, y: H - 2, z: oz, yaw: 0, pitch: 0, flying: true });
    return { ox, oy, oz };
  }
  // Pone la cámara (los ojos) en pos, mirando a 'at' (coordenadas del mundo).
  captureView(pos, lookAt) {
    const p = this.player, dx = lookAt[0] - pos[0], dy = lookAt[1] - pos[1], dz = lookAt[2] - pos[2];
    p.pos.set(pos[0], pos[1] - CONFIG.player.eyeHeight, pos[2]); p.vel.set(0, 0, 0);
    p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    this.chunks.updateVisibility(p.pos, RENDER_DISTANCES[this.renderDist].d);
  }

  // El minimapa y la brújula de la esquina, según las opciones (body: para que los paneles se aparten; style.css).
  showCorner() {
    for (const [id, on, cls] of [['minimap', CONFIG.game.minimap, 'conMinimapa'], ['compass', CONFIG.game.compass, 'conBrujula']]) { $(id).classList.toggle('hidden', !on); document.body.classList.toggle(cls, !!on); }
  }

  togglePhotoMode() {
    this.photoMode = !this.photoMode;
    document.body.classList.toggle('photo', this.photoMode);
    if (!this.photoMode) this.toast('Modo foto desactivado');
  }

  // Guarda lo que se ve (sin la interfaz) en saves/capturas, o lo descarga si no hay servidor.
  async takeScreenshot() {
    this.render(); // hay que leer el lienzo justo después de dibujar
    const url = this.canvas.toDataURL('image/png');
    const d = new Date(), two = (n) => String(n).padStart(2, '0');
    const name = `captura-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
    const bytes = Uint8Array.from(atob(url.split(',')[1]), (ch) => ch.charCodeAt(0));
    Sound.click();
    if (this.saveStore && this.saveStore.kind === 'server') {
      try {
        const r = await fetch('api/capturas/' + name, { method: 'PUT', body: bytes });
        if (!r.ok) throw new Error(await r.text());
        if (!this.photoMode) this.toast('Captura guardada en saves/capturas/' + name + '.png');
        return;
      } catch (err) { console.warn('No se pudo guardar la captura en la carpeta', err); }
    }
    downloadBytes(bytes, name + '.png');
  }

  // ---------- La tarjeta gráfica se pierde ----------
  // Lo decide Windows o el navegador (el controlador se reinicia, la memoria de vídeo se agota...): de golpe no queda
  // nada en la tarjeta. Las mallas del mundo no guardan copia en memoria (mesher.js: freeAttributeArray), así que no se
  // pueden volver a subir: se rehacen todas cuando vuelve (glBack). Antes se rehacían en el momento de perderla, se
  // «subían» a una tarjeta que no estaba, perdían su copia y el mundo se quedaba vacío: solo el cielo, sin bloques.
  // Mientras no está, el juego espera (sin dibujar); si no vuelve en GL_WAIT segundos, guarda y ofrece recargar.
  glLost() {
    if (this.glDown) return;
    this.glDown = performance.now(); GL_LOST = true;
    this.glLosses = (this.glLosses || 0) + 1;
    const ri = this.drawInfo || {}, mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) + ' MB' : '?';
    ErrorLog.report('Tarjeta gráfica perdida (vez ' + this.glLosses + ', a los ' + Math.round((performance.now() - this.startedAt) / 60000) + ' min): ' + this.gpuName +
      ' · distancia ' + (RENDER_DISTANCES[this.renderDist] || {}).name + ' · resolución ' + CONFIG.graphics.resolution + (this.autoRes.scale < 1 ? ' (automática: ' + Math.round(this.autoRes.scale * 100) + ' %)' : '') + ' · pantalla ' + innerWidth + 'x' + innerHeight + ' x' + devicePixelRatio +
      ' · triángulos ' + (ri.triangles || '?') + ' · llamadas ' + (ri.calls || '?') + ' · memoria ' + mem + ' · reflejos ' + (CONFIG.graphics.mirrorReflections ? 'sí' : 'no') + ' · ' + navigator.userAgent);
    this.toast('La tarjeta gráfica se ha reiniciado: esperando a que vuelva…');
    clearTimeout(this.glTimer);
    this.glTimer = setTimeout(() => { if (this.glDown) this.glGiveUp(); }, GL_WAIT * 1000);
  }

  glBack() {
    if (!this.glDown) return;
    this.glDown = 0; GL_LOST = false;
    clearTimeout(this.glTimer);
    const o = $('glLostBox'); if (o) o.remove();
    if (this.chunks && this.player) this.chunks.contextLost(this.player.pos);   // (todas las mallas, de nuevo)
    ErrorLog.report('Tarjeta gráfica recuperada (vez ' + this.glLosses + '): se rehace el mundo');
    if (this.glLosses > 1) this.gpuTrouble('se ha reiniciado ' + this.glLosses + ' veces', false);
    else this.toast('Tarjeta gráfica recuperada');
  }

  // Cada GPU_CHECK segundos: ¿la tarjeta se ha quedado sin memoria? (Lo grande —las mallas del mundo, la imagen de
  // texturas— no cabe y no se sube, sin más aviso: quedaba el cielo y el mar, sin bloques ni texturas.)
  gpuCheck(dt) {
    this.gpuCheckT = (this.gpuCheckT || GPU_CHECK) - dt;
    if (this.gpuCheckT > 0 || this.glDown) return;
    this.gpuCheckT = GPU_CHECK;
    const gl = this.renderer.getContext();
    let err, oom = false;
    for (let i = 0; i < 8 && (err = gl.getError()) !== gl.NO_ERROR; i++) if (err === gl.OUT_OF_MEMORY) oom = true;
    if (oom) this.gpuTrouble('sin memoria de vídeo', true);
  }

  // La tarjeta va justa: se apunta (errores.txt), se baja un paso la distancia de visión (se puede volver a subir en
  // Opciones) y, si hace falta, se rehace el mundo entero (lo que no cupo se quedó vacío).
  gpuTrouble(why, reupload) {
    const ri = this.drawInfo || {};
    ErrorLog.report('Tarjeta gráfica con problemas (' + why + '): ' + this.gpuName + ' · distancia ' + RENDER_DISTANCES[this.renderDist].name + ' · resolución ' + CONFIG.graphics.resolution +
      ' · triángulos ' + (ri.triangles || '?') + ' · a los ' + Math.round((performance.now() - this.startedAt) / 60000) + ' min');
    const was = RENDER_DISTANCES[this.renderDist].name;
    if (this.renderDist < RENDER_DISTANCES.length - 1) {
      this.renderDist++;
      this.applyRenderDistance();
      CONFIG.game.renderDistance = RENDER_DISTANCES[this.renderDist].name;
      Settings.save();
    }
    if (reupload && this.chunks && this.player) this.chunks.reupload(this.player.pos);
    const now = RENDER_DISTANCES[this.renderDist].name;
    this.toast('La tarjeta gráfica va justa (' + why + ')' + (now !== was ? ': distancia de visión bajada a ' + now + ' (se puede cambiar en Opciones)' : '. Prueba a bajar la resolución en Opciones > Gráficos'));
  }

  // No ha vuelto: se guarda la partida y se ofrece recargar el juego (la partida sigue donde estaba).
  async glGiveUp() {
    ErrorLog.report('Tarjeta gráfica: no ha vuelto en ' + GL_WAIT + ' s; se ofrece recargar');
    let saved = false;
    try { if (this.world && this.saveId && !this.net.isClient) { await this.saveAs(this.saveId, this.saveName, true); saved = true; } } catch (e) { /* se avisa abajo */ }
    if (document.exitPointerLock) document.exitPointerLock();
    const box = document.body.appendChild(el('div', 'glLostBox')); box.id = 'glLostBox';
    box.appendChild(el('h2', '', 'La tarjeta gráfica ha dejado de responder'));
    box.appendChild(el('p', '', (saved ? 'La partida está guardada. ' : this.net.isClient ? '' : 'No se ha podido guardar la partida. ') +
      'Al recargar, el juego vuelve donde estabas. Si pasa a menudo, baja la distancia de visión o la resolución en Opciones > Gráficos.'));
    const b = box.appendChild(el('button', '', 'Recargar el juego'));
    b.onclick = () => location.reload();
  }

  render() {
    if (this.glDown) return;   // (sin tarjeta gráfica no hay nada que dibujar: glLost)
    this.renderer.clear();
    if (this.chunks) { this.chunks.updateOcclusion(this.camera.position); this.chunks.sortGlass(this.camera.position); }
    this.renderer.render(this.scene, this.camera);
    // Para F3: lo que ha costado dibujar el mundo (la mano, que se dibuja después, no cuenta).
    const ri = this.renderer.info.render;
    this.drawInfo = { calls: ri.calls, tris: ri.triangles };
    if (this.world && !this.photoMode && !this.museum.tour && !this.viewMode && !(this.zooming && this.siege.on)) {
      this.renderer.clearDepth();
      this.renderer.render(this.handScene, this.handCam);
    }
  }
}

// Parte hueca de una pieza vista de frente en cada eje [x, y, z]: se proyectan sus cajas sobre una rejilla. Así una valla
// deja pasar el aire, una losa solo por el lado y un panel o una puerta cerrada nada de frente.
const HOLLOW_CACHE = new WeakMap();
function hollowOf(boxes) {
  let r = HOLLOW_CACHE.get(boxes);
  if (r) return r;
  const N = 8;
  r = [0, 1, 2].map((a) => {
    const u = (a + 1) % 3, v = (a + 2) % 3;
    let free = 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const pu = (i + 0.5) / N, pv = (j + 0.5) / N;
      if (!boxes.some(({ b }) => b[u] <= pu && b[u + 3] >= pu && b[v] <= pv && b[v + 3] >= pv)) free++;
    }
    return free / (N * N);
  });
  HOLLOW_CACHE.set(boxes, r);
  return r;
}

// ---------- Registro de errores ----------
// Todo error del juego se anota en saves/errores.txt (el mismo error, como mucho una vez por minuto).
const GPU_CHECK = 2;  // cada cuántos segundos se mira si la tarjeta gráfica se ha quedado sin memoria (gpuCheck)
const GL_WAIT = 8;   // segundos que se espera a que vuelva la tarjeta gráfica antes de ofrecer recargar (glLost)

const ErrorLog = {
  seen: new Map(),
  report(text) {
    const key = String(text).slice(0, 200), now = Date.now();
    if (now - (this.seen.get(key) || 0) < 60000) return;
    this.seen.set(key, now);
    if (location.protocol.startsWith('http')) fetch('api/errores', { method: 'POST', body: String(text) }).catch(() => {});
  },
};
window.addEventListener('error', (e) => ErrorLog.report(e.error && e.error.stack ? e.error.stack : e.message + ' (' + e.filename + ':' + e.lineno + ')'));
window.addEventListener('unhandledrejection', (e) => ErrorLog.report(e.reason && e.reason.stack ? e.reason.stack : 'Promesa rechazada: ' + e.reason));

// Latido para el servidor: en Mac (Juancraft.app) cerrar la ventana no cierra el navegador, así que el servidor
// sabe que el juego sigue abierto porque la página avisa cada 5 s, y se para solo cuando deja de avisar.
// Fuera de la aplicación de Mac el servidor no hace caso de estos avisos.
if (location.protocol.startsWith('http') && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
  const beat = () => fetch('api/latido', { method: 'POST', keepalive: true }).catch(() => {});
  beat();
  setInterval(beat, 5000);
  window.addEventListener('pagehide', () => { try { navigator.sendBeacon('api/adios'); } catch (e) { /* nada */ } });
}

// Al cerrar el juego se escribe lo que quede del registro de tirones.
window.addEventListener('pagehide', () => { try { const g = window.__mcrf; if (g && g.net.isClient) { g.bag.tell(0, true); if (g.net.out.length) navigator.sendBeacon('api/mp/send?id=' + g.net.id, JSON.stringify(g.net.out)); } } catch (e) { /* nada */ } });
window.addEventListener('pagehide', () => { try { if (window.__mcrf) window.__mcrf.flushStutters(true); } catch (e) { /* nada */ } });

// ---------- Arranque ----------
(async function boot() {
  const g = window.__mcrf = (() => {
    Settings.load(); // opciones guardadas por el jugador, encima de config.js
    Keys.load();     // y sus teclas (keys.js)
    Textures.build();
    return new Game();
  })();
  g.start();
  g.saveStore = await createSaveStore();
  g.buildStore = createBuildStore(g.saveStore);
  if (g.saveStore.kind === 'server') for (const k of await Settings.loadRemote()) g.applySetting(k);
  if (new URLSearchParams(location.search).has('captura')) { $('loading').classList.add('hidden'); window.__capturaLista = true; return; }
  if (location.protocol.startsWith('http') && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
    // Invitado: el horizonte lejano, apagado de entrada (pesa, y el PC del invitado no tiene por qué ser como el del
    // anfitrión). Para él es lo de por defecto: si lo enciende, se le guarda en su navegador y la próxima vez sigue así.
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(Settings.STORE_KEY) || '{}'); } catch (e) { saved = {}; }
    Settings.defaults.farTerrain = false;
    if (!('farTerrain' in saved)) { CONFIG.graphics.farTerrain = false; g.applySetting('farTerrain'); }
    await g.joinMultiplayer();
    g.updateTimeButton(); g.updateLiquidButton(); g.updateSoundButton(); g.updateWeatherButton(); g.updateCollapseButton();
    g.showMenu();
    return;
  }
  // Se abre la última partida guardada; si no hay ninguna, se crea "Mundo 1".
  let saves = [];
  try { saves = await g.saveStore.list(); } catch (err) { console.error(err); }
  let loaded = false;
  if (saves.length && CONFIG.game.loadLastSave) {
    try { await g.loadSave(saves[0].id); loaded = true; } catch (err) { console.error(err); g.toast('No se pudo cargar la última partida: ' + err.message); }
  }
  if (!loaded) {
    let n = 1;
    while (saves.some((s) => s.id === slugify(`Mundo ${n}`))) n++;
    await g.newWorld(undefined, slugify(`Mundo ${n}`), `Mundo ${n}`);
  }
  g.updateTimeButton();
  g.updateLiquidButton();
  g.updateSoundButton();
  g.updateWeatherButton();
  g.updateCollapseButton();
  g.showMenu();
})().catch((err) => {
  console.error(err);
  document.getElementById('loadText').textContent = 'Error: ' + err.message;
});
