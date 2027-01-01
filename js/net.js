'use strict';

// =====================================================================
//  Multijugador en la red de casa.
//  - Anfitrión: el PC que abre la partida. Tiene el mundo, simula el agua, el fuego, los animales,
//    la hora y el clima, y guarda la partida.
//  - Invitados: abren en su navegador la dirección que indica el anfitrión. Reciben una foto del
//    mundo y desde ahí todos se envían los cambios de bloques y su posición.
//  El servidor (server.js) solo reparte los mensajes: ver "Multijugador" allí.
// =====================================================================

// Colores del muñeco a partir del nombre (cada jugador se ve siempre igual).
function playerColors(name) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = (h % 360) / 360;
  const shirt = new THREE.Color().setHSL(hue, 0.6, 0.45);
  const pants = new THREE.Color().setHSL((hue + 0.55) % 1, 0.45, 0.3);
  const skins = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];
  return { shirt, pants, skin: new THREE.Color(skins[(h >> 8) % skins.length]), hair: new THREE.Color().setHSL(((h >> 4) % 40) / 360, 0.5, 0.18 + ((h >> 12) % 3) * 0.12) };
}

// Aspecto elegido por el jugador. Se guarda en su navegador y se manda a los demás.
const LOOK_STORE = 'mcrf.personaje';
const LOOK_OPTIONS = {
  build: [['esbelta', 'Esbelta (brazos finos)'], ['ancha', 'Ancha (clásica)']],
  hair: [['corto', 'Corto'], ['largo', 'Largo'], ['coleta', 'Coleta'], ['cresta', 'Cresta'], ['rizado', 'Rizado'], ['calvo', 'Calvo']],
  beard: [['no', 'Sin barba'], ['bigote', 'Bigote'], ['corta', 'Barba corta'], ['larga', 'Barba larga']],
  hat: [['no', 'Sin sombrero'], ['gorro', 'Gorro'], ['capucha', 'Capucha'], ['sombrero', 'Sombrero de ala'], ['casco', 'Casco de hierro'], ['corona', 'Corona'], ['bruja', 'Sombrero de mago']],
  body: [['camisa', 'Camisa'], ['tunica', 'Túnica'], ['armadura', 'Armadura'], ['vestido', 'Vestido']],
  cape: [['no', 'Sin capa'], ['si', 'Con capa']],
};
const LOOK_COLORS = ['skin', 'hairColor', 'shirt', 'pants', 'shoes', 'capeColor', 'hatColor'];

// Comprueba lo que llega de otro jugador: solo valores conocidos y colores #rrggbb.
function cleanLook(l) {
  if (!l || typeof l !== 'object') return null;
  const out = {};
  for (const k of Object.keys(LOOK_OPTIONS)) if (LOOK_OPTIONS[k].some(([v]) => v === l[k])) out[k] = l[k];
  for (const k of LOOK_COLORS) if (typeof l[k] === 'string' && /^#[0-9a-f]{6}$/i.test(l[k])) out[k] = l[k];
  return out;
}

// Aspecto por defecto: colores sacados del nombre (cada jugador se ve siempre igual aunque no elija nada).
function defaultLook(name) {
  const c = playerColors(name), hex = (k) => '#' + k.getHexString();
  return { build: 'esbelta', hair: 'corto', beard: 'no', hat: 'no', body: 'camisa', cape: 'no', skin: hex(c.skin), hairColor: hex(c.hair), shirt: hex(c.shirt), pants: hex(c.pants), shoes: '#3a2a1c', capeColor: '#8a2020', hatColor: '#5a3a24' };
}

function loadLook(name) {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(LOOK_STORE)); } catch (e) { saved = null; }
  return Object.assign(defaultLook(name || 'Jugador'), cleanLook(saved) || {});
}

// Seguir algo que llega por red a saltos (otro jugador, un animal): en vez de acercarse cada fotograma una parte del
// camino (rápido al principio y frenando, que se ve a tirones), va a velocidad constante desde donde está hasta la
// nueva posición, y tarda lo que suele tardar en llegar el mensaje siguiente (medido: en la WiFi de casa varía).
class NetFollow {
  constructor() { this.from = new THREE.Vector3(); this.to = new THREE.Vector3(); this.t = 1; this.dur = 0.1; this.last = 0; this.yawFrom = 0; this.yawTo = 0; }
  // pos, yaw: dónde se ve ahora; x, y, z, yaw2: lo que acaba de llegar; now: segundos.
  push(pos, yaw, x, y, z, yaw2, now) {
    if (this.last) this.dur = Math.max(0.05, Math.min(0.5, this.dur * 0.8 + (now - this.last) * 0.2));
    this.last = now;
    this.from.copy(pos); this.to.set(x, y, z); this.t = 0;
    this.yawFrom = yaw; let dy = yaw2 - yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.yawTo = yaw + dy;
    // Un salto grande (teletransporte, aparecer): directamente allí.
    if (this.from.distanceToSquared(this.to) > 64) { this.from.copy(this.to); this.yawFrom = this.yawTo; this.t = 1; }
  }
  // Avanza y deja en pos la posición de ahora; devuelve el ángulo.
  step(dt, pos) {
    this.t = Math.min(1, this.t + dt / this.dur);
    pos.lerpVectors(this.from, this.to, this.t);
    return this.yawFrom + (this.yawTo - this.yawFrom) * this.t;
  }
}
const netNow = () => performance.now() / 1000;

// Mensajes del chat: como mucho CHAT_MAX letras, sin saltos de línea ni caracteres de control (llegan de otros PC).
const CHAT_MAX = 160;
function cleanChat(text) {
  if (typeof text !== 'string') return '';
  return text.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX);
}

// Muñeco de un jugador: cabeza, cuerpo, brazos y piernas, con su nombre encima.
class Avatar {
  constructor(scene, name, look) {
    this.name = name;
    this.group = new THREE.Group();
    this.pos = new THREE.Vector3(); this.target = new THREE.Vector3(); this.follow = new NetFollow();
    this.yaw = 0; this.targetYaw = 0; this.pitch = 0; this.phase = 0; this.seen = false;
    this.buildBody(Object.assign(defaultLook(name), look || {}));
    // Nombre
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
    const g = cv.getContext('2d');
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, 8, 256, 48);
    g.fillStyle = '#fff'; g.font = 'bold 34px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(name.slice(0, 14), 128, 33);
    const tex = new THREE.CanvasTexture(cv);
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    label.scale.set(1.4, 0.35, 1); label.position.y = 2.15; label.renderOrder = 5;
    this.group.add(label);
    this.label = label;
    this.group.visible = false;
    scene.add(this.group);
  }

  // Skin de 64x64 con la misma disposición que las de Minecraft. Se pinta a partir de las opciones elegidas.
  paintSkin(c, arm) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d');
    let seed = 7;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 16) / 32768; };
    const col = (hex) => { const k = new THREE.Color(hex); return [k.r * 255, k.g * 255, k.b * 255]; };
    // Rectángulo con la leve variación de tono de una skin hecha a mano.
    const rect = (x, y, w, h, hex, vary = 0.05) => {
      const [r, gg, b] = col(hex);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const k = 1 + (rnd() - 0.5) * vary * 2;
        g.fillStyle = `rgb(${Math.min(255, r * k) | 0},${Math.min(255, gg * k) | 0},${Math.min(255, b * k) | 0})`;
        g.fillRect(x + i, y + j, 1, 1);
      }
    };
    const dark = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
    // Una pieza entera: todas sus caras. u, v: esquina de la pieza; w, h, d: medidas.
    const faces = (u, v, w, h, d) => ({ top: [u + d, v, w, d], bottom: [u + d + w, v, w, d], right: [u, v + d, d, h], front: [u + d, v + d, w, h], left: [u + d + w, v + d, d, h], back: [u + d + w + d, v + d, w, h] });
    const fill = (f, hex, vary) => { for (const k of Object.keys(f)) rect(...f[k], hex, vary); };
    const head = faces(0, 0, 8, 8, 8), body = faces(16, 16, 8, 12, 4), armR = faces(40, 16, arm, 12, 4), armL = faces(32, 48, arm, 12, 4), legR = faces(0, 16, 4, 12, 4), legL = faces(16, 48, 4, 12, 4);
    this.skinUV = { head, body, armR, armL, legR, legL };
    // Fila r (0 arriba) de todas las caras laterales de una pieza.
    const ring = (f, r, n, hex, vary) => { for (const k of ['right', 'front', 'left', 'back']) { const [x, y, w] = f[k]; rect(x, y + r, w, n, hex, vary); } };
    const skin = c.skin, hair = c.hairColor, shirt = c.shirt, pants = c.pants, iron = '#9a9ca4', armored = c.body === 'armadura';
    // Cabeza y cara.
    fill(head, skin, 0.03);
    const fx = head.front[0], fy = head.front[1];
    rect(fx + 1, fy + 4, 2, 1, '#f4f2ec', 0); rect(fx + 5, fy + 4, 2, 1, '#f4f2ec', 0); // ojos
    rect(fx + 2, fy + 4, 1, 1, '#3a5a9a', 0); rect(fx + 5, fy + 4, 1, 1, '#3a5a9a', 0);
    rect(fx + 3, fy + 5, 2, 1, dark(skin, 0.8), 0); // nariz
    rect(fx + 2, fy + 6, 4, 1, dark(skin, 0.55), 0); // boca
    // Pelo.
    if (c.hair !== 'calvo') {
      const v = c.hair === 'rizado' ? 0.28 : 0.1, h = c.hair === 'cresta' ? 0 : 1;
      if (c.hair === 'cresta') { rect(head.top[0] + 3, head.top[1], 2, 8, hair, v); rect(fx + 3, fy, 2, 1, hair, v); rect(head.back[0] + 3, head.back[1], 2, 3, hair, v); } else {
        rect(...head.top, hair, v);
        ring(head, 0, 2, hair, v);
        rect(fx + 1, fy + 3, 2, 1, dark(hair, 0.85), 0); rect(fx + 5, fy + 3, 2, 1, dark(hair, 0.85), 0); // cejas
        rect(head.right[0], head.right[1] + 2, 8, 2 * h, hair, v); rect(head.left[0], head.left[1] + 2, 8, 2 * h, hair, v);
        rect(head.back[0], head.back[1], 8, c.hair === 'corto' ? 5 : 8, hair, v);
        if (c.hair === 'largo') { rect(head.right[0], head.right[1] + 4, 5, 4, hair, v); rect(head.left[0] + 3, head.left[1] + 4, 5, 4, hair, v); }
        if (c.hair === 'rizado') { for (let i = 0; i < 16; i++) rect(fx + (rnd() * 8 | 0), fy + 2, 1, 1, rnd() > 0.5 ? hair : skin, 0); }
      }
    }
    // Barba.
    if (c.beard === 'bigote') rect(fx + 2, fy + 5, 4, 1, hair, 0.1), rect(fx + 3, fy + 5, 2, 1, dark(hair, 0.8), 0);
    if (c.beard === 'corta' || c.beard === 'larga') {
      rect(fx, fy + 5, 1, 3, hair, 0.14); rect(fx + 7, fy + 5, 1, 3, hair, 0.14); rect(fx + 1, fy + 6, 6, 2, hair, 0.14); rect(fx + 3, fy + 6, 2, 1, dark(skin, 0.55), 0);
      rect(...head.bottom, hair, 0.14); rect(head.right[0] + 5, head.right[1] + 6, 3, 2, hair, 0.14); rect(head.left[0], head.left[1] + 6, 3, 2, hair, 0.14);
    }
    // Cuerpo.
    fill(body, armored ? iron : shirt, 0.05);
    const bx = body.front[0], by = body.front[1];
    if (armored) {
      rect(bx, by, 8, 1, dark(iron, 0.7), 0.04); rect(bx + 3, by + 1, 2, 7, dark(iron, 0.8), 0.04); rect(bx + 1, by + 2, 2, 3, dark(iron, 1.15), 0.03); rect(bx + 5, by + 2, 2, 3, dark(iron, 1.15), 0.03);
      rect(bx, by + 9, 8, 1, dark(iron, 0.6), 0.04);
    } else {
      rect(bx + 3, by, 2, 2, skin, 0.03); rect(bx + 3, by + 2, 2, 1, dark(shirt, 0.75), 0); // cuello abierto
      if (c.body === 'camisa') { rect(bx + 4, by + 3, 1, 6, dark(shirt, 0.82), 0.02); for (let i = 3; i < 9; i += 2) rect(bx + 3, by + i, 1, 1, dark(shirt, 0.6), 0); }
    }
    // Cinturón.
    ring(body, 10, 1, armored ? dark(iron, 0.5) : dark(pants, 0.45), 0.04);
    rect(bx + 3, by + 10, 2, 1, '#c8a040', 0);
    // Pelo largo y barba larga caen sobre el cuerpo.
    if (c.hair === 'largo') rect(body.back[0], body.back[1], 8, 5, hair, 0.1);
    if (c.hair === 'coleta') rect(body.back[0] + 3, body.back[1], 2, 6, hair, 0.1);
    if (c.beard === 'larga') { rect(bx + 1, by, 6, 3, hair, 0.14); rect(bx + 2, by + 3, 4, 2, hair, 0.14); }
    // Brazos.
    const sleeve = c.body === 'camisa' ? 4 : 11;
    for (const a of [armR, armL]) {
      fill(a, skin, 0.03);
      rect(...a.top, armored ? iron : shirt, 0.05);
      ring(a, 0, armored ? 12 : sleeve, armored ? iron : shirt, 0.05);
      if (armored) { ring(a, 0, 3, dark(iron, 0.8), 0.04); ring(a, 9, 1, dark(iron, 0.6), 0.04); } else ring(a, sleeve - 1, 1, dark(shirt, 0.72), 0.03);
    }
    // Piernas.
    for (const l of [legR, legL]) {
      fill(l, armored ? iron : pants, 0.05);
      ring(l, 5, 1, dark(armored ? iron : pants, 0.75), 0.03); // rodilla
      ring(l, 9, 3, c.shoes, 0.05); ring(l, 9, 1, dark(c.shoes, 0.7), 0.03); rect(...l.bottom, dark(c.shoes, 0.6), 0.03);
      if (c.body === 'tunica') ring(l, 0, 6, shirt, 0.05);
    }
    const t = new THREE.CanvasTexture(cv);
    t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    return t;
  }

  // Modelo de Minecraft: cabeza 8x8x8, cuerpo 8x12x4, piernas 4x12x4 y brazos de 4 (ancha) o 3 (esbelta). 32 píxeles de alto.
  buildBody(c) {
    if (this.body) {
      this.group.remove(this.body);
      this.body.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map && o.material.map !== Textures.texture) o.material.map.dispose(); o.material.dispose(); } });
    }
    const body = this.body = new THREE.Group();
    this.group.add(body);
    this.heldMatOwn = null;
    const U = 1.8 / 32, arm = c.build === 'ancha' ? 4 : 3, tex = this.paintSkin(c, arm), S = 64;
    const mats = this.mats = [];
    const mat = (col) => { const m = new THREE.MeshBasicMaterial({ color: col }); mats.push([m, m.color.clone()]); return m; };
    const skinMat = new THREE.MeshBasicMaterial({ map: tex }); mats.push([skinMat, skinMat.color.clone()]);
    const dark = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
    // Caja con la parte de la skin que le toca en cada cara. El muñeco mira a -z.
    const skinned = (f, w, h, d) => {
      const geo = new THREE.BoxGeometry(w * U, h * U, d * U), uv = geo.attributes.uv;
      const order = [f.right, f.left, f.top, f.bottom, f.back, f.front]; // +x, -x, +y, -y, +z, -z
      order.forEach(([x, y, fw, fh], i) => {
        const u0 = x / S, u1 = (x + fw) / S, v0 = 1 - y / S, v1 = 1 - (y + fh) / S;
        uv.setXY(i * 4, u0, v0); uv.setXY(i * 4 + 1, u1, v0); uv.setXY(i * 4 + 2, u0, v1); uv.setXY(i * 4 + 3, u1, v1);
      });
      return new THREE.Mesh(geo, skinMat);
    };
    // Extremidad: gira desde arriba.
    const limb = (f, w, x, top, parent = body) => { const p = new THREE.Group(); p.position.set(x * U, top * U, 0); const m = skinned(f, w, 12, 4); m.position.y = -6 * U; p.add(m); parent.add(p); return p; };
    // Lo de cintura para arriba gira desde la cadera (al agacharse se inclina; las piernas no).
    const upper = this.upper = new THREE.Group(); upper.position.y = 12 * U; body.add(upper);
    const part = (w, h, d, col, x, y, z, pivotTop) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(col));
      if (!pivotTop) { m.position.set(x, y, z); body.add(m); return m; }
      const p = new THREE.Group(); p.position.set(x, y, z); m.position.y = -h / 2; p.add(m); body.add(p); return p;
    };
    const onHead = (w, h, d, col, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(col)); m.position.set(x, y, z); this.head.add(m); return m; };
    const S2 = this.skinUV;
    this.legL = limb(S2.legL, 4, -2, 12);
    this.legR = limb(S2.legR, 4, 2, 12);
    const trunk = skinned(S2.body, 8, 12, 4); trunk.position.y = 6 * U; upper.add(trunk);
    const ax = 4 + arm / 2;
    this.armL = limb(S2.armL, arm, -ax, 12, upper);
    this.armR = limb(S2.armR, arm, ax, 12, upper);
    // Lo que lleva en la mano (setHeld): cuelga de la mano derecha.
    this.heldGrip = new THREE.Group(); this.heldGrip.position.set(0, -10 * U, -1 * U); this.armR.add(this.heldGrip);
    this.heldId = -1; this.heldMesh = null; this.ofId = this.heId = 0; this.ofMesh = this.helm = null;   // (setLights: lights.js)
    if (c.body === 'vestido') part(0.5, 0.46, 0.29, c.shirt, 0, 0.48, 0);
    if (c.body === 'vestido') part(0.58, 0.28, 0.35, dark(c.shirt, 0.88), 0, 0.15, 0);
    if (c.cape === 'si') { this.cape = part(0.42, 0.95, 0.04, c.capeColor, 0, 12 * U, 0.145, true); body.remove(this.cape); upper.add(this.cape); } else this.cape = null;
    this.head = new THREE.Group(); this.head.position.set(0, 12 * U, 0); upper.add(this.head);
    const headBox = skinned(S2.head, 8, 8, 8); headBox.position.y = 4 * U; this.head.add(headBox);
    if (c.hair === 'cresta' && c.hat === 'no') onHead(0.12, 0.08, 0.5, c.hairColor, 0, 0.48, 0);
    // Sombreros.
    const h = c.hat === 'corona' ? '#d6aa3a' : c.hatColor, iron = '#9a9ca4';
    if (c.hat === 'gorro') { onHead(0.5, 0.18, 0.5, h, 0, 0.42, 0); onHead(0.3, 0.14, 0.3, h, 0, 0.56, 0.04); }
    if (c.hat === 'capucha') { onHead(0.52, 0.12, 0.52, h, 0, 0.47, 0); onHead(0.06, 0.34, 0.44, h, -0.25, 0.24, 0.04); onHead(0.06, 0.34, 0.44, h, 0.25, 0.24, 0.04); onHead(0.44, 0.36, 0.06, h, 0, 0.23, 0.25); }
    if (c.hat === 'sombrero') { onHead(0.78, 0.05, 0.78, h, 0, 0.47, 0); onHead(0.5, 0.24, 0.5, h, 0, 0.6, 0); onHead(0.54, 0.05, 0.54, dark(h, 0.5), 0, 0.53, 0); }
    if (c.hat === 'casco') { onHead(0.5, 0.26, 0.5, iron, 0, 0.36, 0); onHead(0.06, 0.13, 0.04, dark(iron, 0.6), 0, 0.2, -0.25); onHead(0.54, 0.06, 0.54, dark(iron, 0.7), 0, 0.3, 0); }
    if (c.hat === 'corona') { onHead(0.5, 0.08, 0.5, h, 0, 0.47, 0); for (const [x, z] of [[-0.21, -0.21], [0.21, -0.21], [-0.21, 0.21], [0.21, 0.21], [0, -0.21], [0, 0.21], [-0.21, 0], [0.21, 0]]) onHead(0.08, 0.1, 0.08, h, x, 0.56, z); }
    if (c.hat === 'bruja') { onHead(0.78, 0.05, 0.78, h, 0, 0.47, 0); onHead(0.5, 0.2, 0.5, h, 0, 0.59, 0); onHead(0.28, 0.2, 0.28, h, 0.02, 0.77, 0.02); onHead(0.14, 0.2, 0.14, h, 0.05, 0.93, 0.05); }
  }

  setLook(look) { const l = cleanLook(look); if (l) this.buildBody(Object.assign(defaultLook(this.name), l)); }

  set(ev) {
    this.target.set(ev.x, ev.y, ev.z); this.targetYaw = ev.yaw; this.pitch = ev.pitch || 0; this.sneak = !!ev.sn; this.sitting = ev.si === 1 || ev.si === 2; this.hang = ev.si === 3; this.gl = ev.gl ? 1 : 0; this.ba = Number.isInteger(ev.ba) && ev.ba >= 0 && ev.ba < BALLOON_COLORS.length ? ev.ba : undefined; this.astride = ev.si === 2; this.ho = Number.isInteger(ev.ho) ? ev.ho : undefined; this.hy = Number.isFinite(ev.hy) ? ev.hy : undefined;   // (a caballo: horses.js)
    this.flying = !!ev.fl;
    this.sled = Number.isFinite(ev.tr) ? ev.tr : undefined;   // (va en el trineo: sleigh.js)
    if (Number.isFinite(ev.h)) this.setHeld(ev.h);
    this.setLights(ev.of, ev.he);
    // Golpe con el brazo (romper, poner, atacar): llega un contador que sube con cada golpe.
    if (Number.isFinite(ev.sw)) { if (this.swingN !== undefined && ev.sw !== this.swingN) this.swingP = 0; this.swingN = ev.sw; }
    if (!this.seen) { this.pos.copy(this.target); this.yaw = this.targetYaw; this.seen = true; this.group.visible = true; }
    this.follow.push(this.pos, this.yaw, ev.x, ev.y, ev.z, ev.yaw, netNow());
  }

  // Lo que lleva en la mano: el mismo modelo que en primera persona (bloque pequeño y girado; herramientas y armas,
  // empuñadas y hacia delante; plantas y cosas planas, de canto).
  setHeld(id) {
    id = BLOCKS[id] ? id : 0;
    if (id === this.heldId) return;
    this.heldId = id;
    if (this.heldMesh) { this.heldGrip.remove(this.heldMesh); this.heldMesh.geometry.dispose(); this.heldMesh = null; }
    if (!id) return;
    if (!Avatar.heldMat) Avatar.heldMat = new THREE.MeshBasicMaterial({ map: Textures.texture, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
    if (!this.heldMatOwn) { this.heldMatOwn = Avatar.heldMat.clone(); this.mats.push([this.heldMatOwn, new THREE.Color(1, 1, 1)]); }
    const d = BLOCKS[id], m = new THREE.Mesh(buildItemGeometry(id), this.heldMatOwn), w = d.weapon || d.tool;
    this.aim = 0;   // 1: arma de fuego de una mano (pistola); 2: de dos manos (arcabuz, mosquete, ballesta...)
    if (w) m.geometry.computeBoundingBox();
    const bb = w && m.geometry.boundingBox;
    if (w && /^Arco/.test(w.name)) {
      // El arco, de pie y de canto, cogido por el centro.
      m.scale.setScalar(0.7); m.rotation.set(0, Math.PI / 2, 0); m.position.set(0, 0, -0.06);
    } else if (w && w.ammo && !w.throwIt) {
      // Armas de fuego y ballesta (tumbadas en su modelo, con el cañón hacia -z): a lo largo del brazo, que apunta, cogidas
      // por la culata (la mano, en el último tercio).
      const k = 0.55, zg = bb.max.z - 0.3 * (bb.max.z - bb.min.z);
      m.scale.setScalar(k); m.rotation.set(-Math.PI / 2, 0, 0); m.position.set(0, -zg * k, 0.05);
      this.aim = bb.max.z - bb.min.z > 1.2 ? 2 : 1;
    } else if (w) {
      // Armas de mano (de pie en su modelo: la hoja arriba, el mango abajo): cogidas por el mango, la hoja de canto y algo
      // levantada hacia delante. La lanza y la jabalina, por un tercio del asta.
      const k = 0.7, long = bb.max.y - bb.min.y > 1.5, yg = bb.min.y + (long ? 0.33 : 0.1) * (bb.max.y - bb.min.y), up = 0.45;
      m.scale.setScalar(k); m.rotation.set(-Math.PI / 2 + up, Math.PI / 2, 0);
      // (el punto del mango, girado, queda en la mano)
      m.position.set(0, -yg * k * Math.sin(up), yg * k * Math.cos(up));
    } else if (d.shape === 'cross' || d.flatIcon || (d.paint && d.paint.kind)) {
      m.scale.setScalar(0.42); m.rotation.set(0, Math.PI / 2, 0); m.position.set(0, 0.02, -0.12);
    } else if (d.shape !== 'cube') {
      // Piezas que no son un bloque entero (antorchas, faroles, vallas...): más grandes, de pie.
      m.scale.setScalar(0.55); m.rotation.set(0, Math.PI / 4, 0); m.position.set(0, -0.02, -0.12);
    } else {
      m.scale.setScalar(0.28); m.rotation.set(0.35, Math.PI / 4, 0); m.position.set(0, -0.05, -0.1);
    }
    this.heldGrip.add(m);
    this.heldMesh = m;
  }

  // snap: sin suavizado (el muñeco propio, que tiene que ir pegado a la cámara).
  // Movimientos como los del jugador de las versiones nuevas de Minecraft: el paso crece y se apaga poco a poco (más
  // largo al correr), los brazos se mecen un poco aunque esté quieto, el cuerpo se gira hacia donde anda y la cabeza
  // mira donde mira la cámara (el cuerpo solo la sigue si gira mucho), al agacharse se inclina, y el brazo derecho
  // lleva lo que tiene en la mano y da el golpe al romper, poner o atacar.
  update(dt, brightness, snap) {
    if (!this.seen) return;
    const bx = this.pos.x, bz = this.pos.z;
    if (snap) { this.pos.copy(this.target); this.yaw = this.targetYaw; } else this.yaw = this.follow.step(dt, this.pos);
    const vx = (this.pos.x - bx) / Math.max(dt, 1e-3), vz = (this.pos.z - bz) / Math.max(dt, 1e-3), speed = Math.hypot(vx, vz);
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    this.time = (this.time || 0) + dt;
    // Amplitud del paso: sube y baja suave (no a saltos con cada paquete de red).
    const amtT = this.sitting || this.flying || this.hang || this.ba !== undefined ? 0 : Math.min(1, speed / 4.3);
    this.amt = (this.amt || 0) + (amtT - (this.amt || 0)) * Math.min(1, dt * 8);
    this.phase += Math.min(speed, 9) * dt * 2.6;
    const amt = this.amt, sw = Math.sin(this.phase);
    // Cuerpo y cabeza.
    if (this.bodyYaw === undefined) this.bodyYaw = this.yaw;
    if (speed > 0.6 && !this.sitting) {
      let mv = Math.atan2(-vx, -vz);
      if (Math.abs(wrap(mv - this.yaw)) > Math.PI / 2 + 0.2) mv += Math.PI;   // (andando hacia atrás, el cuerpo sigue de frente)
      this.bodyYaw += wrap(mv - this.bodyYaw) * Math.min(1, dt * 9);
    }
    const lim = this.sitting ? 0.9 : 1.25, rel = wrap(this.yaw - this.bodyYaw);
    if (Math.abs(rel) > lim) this.bodyYaw = wrap(this.yaw - Math.sign(rel) * lim);
    else if (speed <= 0.6 && Math.abs(rel) > 0.85) this.bodyYaw += wrap(this.yaw - this.bodyYaw) * Math.min(1, dt * 3);
    if (this.sled !== undefined) this.bodyYaw += wrap(this.sled - this.bodyYaw) * (snap ? 1 : Math.min(1, dt * 10));   // (sentado, de frente al trineo)
    else if (this.hy !== undefined) this.bodyYaw += wrap(this.hy - this.bodyYaw) * (snap ? 1 : Math.min(1, dt * 10));
    this.head.rotation.y = this.sled === undefined && this.hy === undefined ? wrap(this.yaw - this.bodyYaw) : Math.max(-1.3, Math.min(1.3, wrap(this.yaw - this.bodyYaw)));
    // Mismo signo que la cámara (game.js: camera.rotation.set(pitch, ...)): mirar arriba es pitch positivo.
    const lean = this.sneak && !this.sitting ? 0.45 : 0;
    this.upper.rotation.x = -lean;
    this.head.rotation.x = Math.max(-1.4, Math.min(1.4, this.pitch)) + lean;
    // Piernas y brazos.
    const legA = this.flying ? 0 : sw * 1.05 * amt;
    this.legL.rotation.x = legA; this.legR.rotation.x = -legA;
    this.legL.position.z = this.legR.position.z = lean ? 0.2 : 0;
    const idleX = Math.sin(this.time * 1.35) * 0.05, idleZ = Math.cos(this.time * 1.8) * 0.05 + 0.05;
    const armA = sw * 0.85 * amt, holding = this.heldId > 0;
    this.armL.rotation.set(-armA + idleX + lean * 0.6, 0, -idleZ);
    this.armR.rotation.set((holding ? armA * 0.5 + 0.32 : armA) - idleX + lean * 0.6, 0, idleZ);
    // Apuntando con un arma de fuego: el brazo derecho (y el izquierdo, si es de dos manos) hacia donde mira la cabeza.
    if (this.aim && !this.sitting) {
      const ay = this.head.rotation.y, ax = Math.PI / 2 + Math.max(-1, Math.min(1, this.pitch)) - lean * 0.6;
      this.armR.rotation.set(ax, ay - 0.05, 0);
      if (this.aim === 2) this.armL.rotation.set(ax + 0.05, ay + 0.55, 0);
    }
    if (this.flying) { this.legL.rotation.x = 0.15; this.legR.rotation.x = 0.05; this.armL.rotation.x = 0.1; if (!this.aim) this.armR.rotation.x = holding ? 0.4 : 0.1; }
    // Sentado: las piernas, hacia delante (girar +90° en x las lleva hacia delante); los brazos, un poco.
    if (this.sitting) { this.legL.rotation.x = this.legR.rotation.x = Math.PI / 2; this.armL.rotation.x = 0.45; this.armR.rotation.x = holding ? 0.75 : 0.45; this.legL.position.z = this.legR.position.z = 0; }
    if (this.hang) { this.armL.rotation.set(2.9, 0, -0.12); this.armR.rotation.set(2.9, 0, 0.12); this.legL.rotation.x = -0.3; this.legR.rotation.x = -0.15; }   // (colgado: airways.js)
    this.legL.rotation.z = this.astride && this.sitting ? -0.45 : 0; this.legR.rotation.z = this.astride && this.sitting ? 0.45 : 0; if (this.astride && this.sitting) this.legL.rotation.x = this.legR.rotation.x = 0.55;
    if (this.ofId && !this.hang && !(this.aim === 2 && !this.sitting)) this.armL.rotation.set(1.15 + this.armL.rotation.x * 0.15, 0, -0.1);   // (la antorcha, en alto)
    // El golpe: el brazo sube por delante y baja cruzando, y el cuerpo acompaña un poco el giro.
    let twist = 0;
    if (this.swingP !== undefined && this.swingP < 1) {
      this.swingP = Math.min(1, this.swingP + dt / 0.3);
      const p = this.swingP, f1 = Math.pow(1 - p, 4), f2 = Math.sin((1 - f1) * Math.PI), f3 = Math.sin(p * Math.PI) * (0.7 + Math.max(-0.6, Math.min(0.6, this.pitch))) * 0.75;
      if (this.aim) {
        // Con un arma de fuego, el disparo: un golpe de retroceso hacia arriba (en los dos brazos, si es de dos manos).
        const kick = Math.sin(Math.min(1, p * 2.5) * Math.PI) * 0.3;
        this.armR.rotation.x += kick; if (this.aim === 2) this.armL.rotation.x += kick;
      } else {
        twist = Math.sin(Math.sqrt(p) * Math.PI * 2) * 0.2;
        this.armR.rotation.x += f2 * 1.2 + f3;
        this.armR.rotation.y += twist * 2;
        this.armR.rotation.z += Math.sin(p * Math.PI) * 0.4;
      }
    }
    this.upper.rotation.y = twist;
    if (this.cape) this.cape.rotation.x = 0.08 + Math.min(0.7, speed * 0.1) + lean;
    this.group.position.set(this.pos.x, this.pos.y - (this.sneak ? 0.15 : 0), this.pos.z);
    this.group.rotation.y = this.bodyYaw;
    if (brightness !== undefined) for (const [m, c] of this.mats) m.color.copy(c).multiplyScalar(Math.max(0.12, brightness));
  }

  dispose(scene) {
    scene.remove(this.group);
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map && o.material.map !== Textures.texture) o.material.map.dispose(); o.material.dispose(); } });
  }
}

// Animales en los invitados: los mueve el anfitrión y aquí solo se siguen sus posiciones.
const MOB_KINDS = Object.keys(MOB_TYPES);
// Cada animal llega con el número fijo que tiene en el anfitrión (rid): solo se crean los nuevos y se quitan los que
// ya no llegan (antes, si cambiaba un solo animal, se rehacían todos: un tirón cada vez que salía un banco de peces).
// Mensaje: [número, tipo, x, y, z, ángulo, herido, cuánto mira hacia arriba, aspecto, época de la ropa, oficio, trabajando, postura].
Mobs.prototype.applyRemote = function (list) {
  const byRid = new Map();
  for (const m of this.list) if (m.rid !== undefined) byRid.set(m.rid, m);
  const seen = new Set(), now = netNow();
  for (const e of list) {
    const [rid, kind, x, y, z, yaw, hurt, look, variant, era, job, work, stance, baby, love, hs] = e, type = MOB_KINDS[kind];
    if (!type) continue;
    seen.add(rid);
    let mob = byRid.get(rid);
    if (mob && mob.type !== type) { this.remove(mob); mob = null; }
    if (!mob) { mob = this.add(type, x, y, z, yaw, variant); mob.rid = rid; mob.follow = new NetFollow(); }
    mob.follow.push(mob.pos, mob.yaw, x, y, z, yaw, now);
    if (type === 'horse') { const by = mob.h && mob.h.by; Horses.unwire(mob, hs); if (this.horses.on && this.horses.on.m === mob && by !== undefined && mob.h.by === undefined) mob.h.by = by; }
    if (hurt) mob.hurt = 0.3;
    mob.look = +look || 0;
    if (type === 'villager' && TOWN_ERAS[era]) this.wear(mob, TOWN_ERAS[era][0], JOB_KEYS[job]);
    mob.work = work; mob.stance = stance | 0;
    if (!!baby !== mob.baby > 0) this.herd.baby(mob, baby ? 1 : 0); mob.love = love ? 1 : 0;
  }
  for (const m of this.list.slice()) if (m.rid === undefined || !seen.has(m.rid)) this.remove(m);
};
Mobs.prototype.byRid = function (rid) { return this.list.find((m) => m.rid === rid) || null; };
Mobs.prototype.updateRemote = function (dt, player, brightnessAt) {
  if (!this.enabled) return;
  for (const m of this.list) {
    if (!m.mesh || !m.follow) continue;
    const bx = m.pos.x, bz = m.pos.z;
    const led = m.type === 'horse' && this.horses.steer(m);   // (horses.js)
    if (!led) m.yaw = m.follow.step(dt, m.pos);
    const near = Math.hypot(m.pos.x - player.pos.x, m.pos.z - player.pos.z) < 80 && Mobs.allows(m.type);
    m.mesh.visible = near;
    if (!near) continue;
    const moving = Math.hypot(m.pos.x - bx, m.pos.z - bz) / Math.max(dt, 1e-3);
    MobModels.pose(m, dt, moving, moving < 0.1, Math.hypot(m.pos.x - player.pos.x, m.pos.z - player.pos.z));
    m.mesh.position.copy(m.pos);
    m.mesh.rotation.y = m.yaw;
    if (m.hurt > 0) m.hurt -= dt;
    const l = brightnessAt(Math.floor(m.pos.x), Math.floor(m.pos.y + (m.def.h > 1.5 ? 1 : 0.5)), Math.floor(m.pos.z));
    for (const mat of m.mats) mat.color.setRGB(l, m.hurt > 0 ? l * 0.4 : l, m.hurt > 0 ? l * 0.4 : l);
  }
};

// Mensajes que cambian el mundo (o lo que hay en él): el invitado no puede aplicarlos hasta tenerlo cargado.
const WORLD_EVENTS = new Set(['b', 'w', 'bb', 'pt', 'sp', 's', 'sg', 'sh', 'cd', 'sb', 'mobs', 'carts', 'lifts', 'fw', 'ry', 'bell', 'vil', 'mz']);

class Net {
  constructor(game) {
    this.game = game;
    this.role = null;        // 'host' | 'client' | null
    this.id = 0;
    this.out = [];
    this.applying = false;
    this.avatars = new Map(); // id -> Avatar
    this.names = new Map();   // id -> nombre
    this.looks = new Map();   // id -> aspecto del personaje
    this.sendTimer = 0; this.timeTimer = 0; this.mobTimer = 0;
    this.lastPos = '';
    this.info = null;
  }

  get active() { return !!this.role; }
  get isClient() { return this.role === 'client'; }
  get isHost() { return this.role === 'host'; }

  // ---------- Abrir / unirse / salir ----------
  async host(name, perms) {
    const bytes = await this.game.encodeWorld();
    const r = await fetch('api/mp/host?name=' + encodeURIComponent(name) + '&perms=' + encodeURIComponent(JSON.stringify(perms || {})), { method: 'POST', body: bytes });
    if (!r.ok) throw new Error((await r.text()) || 'No se pudo abrir la partida');
    this.info = await r.json();
    this.role = 'host';
    this.myName = name;
    await this.connect(name, true);
    return this.info;
  }

  async join(name) {
    this.role = 'client';
    this.myName = name;
    await this.connect(name, false);
  }

  connect(name, isHost) {
    return new Promise((resolve, reject) => {
      const es = new EventSource(`api/mp/events?name=${encodeURIComponent(name)}&host=${isHost ? 1 : 0}`);
      this.es = es;
      let ok = false;
      es.onmessage = (e) => {
        const ev = JSON.parse(e.data);
        if (ev.t === 'hello') {
          this.id = ev.id; ok = true;
          for (const p of ev.players) this.names.set(p.id, p.name);
          this.sendLook();
          resolve();
          return;
        }
        this.receive(ev);
      };
      es.onerror = () => {
        if (!ok) { es.close(); this.role = null; reject(new Error('No se pudo conectar con la partida')); return; }
        if (es.readyState === EventSource.CLOSED) this.lost();
      };
    });
  }

  lost() {
    if (!this.role) return;
    const wasClient = this.isClient;
    this.cleanup();
    if (wasClient) this.game.toast('Se ha perdido la conexión con el anfitrión');
  }

  async stop() {
    if (this.isHost) { try { await fetch('api/mp/host', { method: 'DELETE' }); } catch (e) { /* ya cerrado */ } }
    this.cleanup();
  }

  cleanup() {
    if (this.es) this.es.close();
    this.es = null;
    this.role = null; this.id = 0; this.out = [];
    for (const a of this.avatars.values()) a.dispose(this.game.scene);
    this.avatars.clear(); this.names.clear(); this.looks.clear();
  }

  // ---------- Enviar ----------
  sendLook() { if (this.role) this.out.push({ t: 'look', look: loadLook(this.myName) }); }

  queue(ev) { if (this.role && !this.applying) this.out.push(ev); }

  update(dt) {
    if (!this.role) return;
    const g = this.game, p = g.player;
    // Posición propia (10 veces por segundo como mucho, solo si ha cambiado).
    this.sendTimer -= dt;
    if (this.sendTimer <= 0) {
      this.sendTimer = 0.1;
      const pos = { t: 'p', x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), yaw: +p.yaw.toFixed(2), pitch: +p.pitch.toFixed(2), sn: p.sneaking ? 1 : 0, si: g.seat || g.carts.riding || g.sleigh.on ? 1 : 0, h: itemOf(g.hotbar[g.slot] || 0), sw: g.swingN || 0, fl: p.flying ? 1 : 0 };
      if (g.lights.off) pos.of = g.lights.off;
      if (g.lights.has) pos.he = g.lights.save();
      if (g.sleigh.on) pos.tr = +g.sleigh.on.yaw.toFixed(2);
      if (g.horses.on) { const q = g.horses.on; pos.ho = q.m.rid === undefined ? q.m.uid : q.m.rid; pos.hy = +q.yaw.toFixed(2); pos.si = 2; }
      if (g.zips.on) pos.si = 3;
      if (g.glider.on) { pos.gl = 1; pos.si = 3; pos.h = 0; }
      if (g.balloons.on) pos.ba = g.balloons.on.c;   // (en el trineo: hacia dónde va)
      if (g.museum.tour) { const q = g.museum.tour.home; Object.assign(pos, { x: +q.x.toFixed(2), y: +q.y.toFixed(2), z: +q.z.toFixed(2), yaw: q.yaw, pitch: 0 }); }   // (viendo el museo, sigue donde estaba)
      const key = JSON.stringify(pos);
      if (key !== this.lastPos) { this.lastPos = key; this.out.push(pos); }
      if (this.isHost) {
        this.timeTimer -= 0.1;
        if (this.timeTimer <= 0) { this.timeTimer = 3; this.out.push({ t: 'time', tt: g.time.t, mode: g.time.mode, day: g.time.day || 0, season: g.time.season || 'auto', decor: g.time.decor || 'ninguna', dif: g.survival.dif(), rain: g.weather.raining ? 1 : 0, storm: g.weather.storm ? 1 : 0, liq: g.liquidMode }); }
        this.mobTimer -= 0.1;
        if (this.mobTimer <= 0 && (g.mobs.enabled || g.survival.on)) {
          // Solo los que están cerca de algún invitado (a más de 96 bloques no se ven): con cientos de peces en el
          // mundo, mandarlos todos era mucho mensaje para nada.
          this.mobTimer = 0.15;
          const eyes = this.bodies();
          if (eyes.length && (g.monsters.list.length || this.sentMz)) { this.sentMz = g.monsters.list.length > 0; this.out.push({ t: 'mz', l: g.monsters.pack(eyes) }); }
          if (eyes.length && g.mobs.enabled) {
            const near = (m) => eyes.some((e) => Math.abs(m.pos.x - e.x) < 96 && Math.abs(m.pos.z - e.z) < 96);
            this.out.push({ t: 'mobs', l: g.mobs.list.filter((m) => Mobs.allows(m.type) && (near(m) || (m.h && m.h.tame))).map((m) => [m.uid, MOB_KINDS.indexOf(m.type), +m.pos.x.toFixed(2), +m.pos.y.toFixed(2), +m.pos.z.toFixed(2), +m.yaw.toFixed(2), m.hurt > 0 ? 1 : 0, +(m.look || 0).toFixed(1), m.variant, TOWN_ERAS.findIndex((q) => q[0] === m.era), JOB_KEYS.indexOf(m.job), m.work || 0, m.stance || 0, m.baby > 0 ? 1 : 0, m.love > 0 ? 1 : 0].concat(m.h ? [Horses.wire(m)] : [])) });
          }
        }
      }
      this.flush();
    }
    for (const a of this.avatars.values()) a.update(dt, g.brightnessAt(Math.floor(a.pos.x), Math.floor(a.pos.y + 1), Math.floor(a.pos.z)));
  }

  flush() {
    if (!this.out.length || !this.id) return;
    const list = this.out; this.out = [];
    fetch('api/mp/send?id=' + this.id, { method: 'POST', body: JSON.stringify(list) }).then((r) => { if (r.status === 410) this.lost(); }).catch(() => this.lost());
  }

  // ---------- Recibir ----------
  receive(ev) {
    if (ev.t === 'batch') { for (const e of ev.list) this.receiveOne(e); return; }
    this.receiveOne(ev);
  }

  receiveOne(ev) {
    const g = this.game, w = g.world;
    // Mientras el invitado aún descarga el mundo, lo que cambia en él espera (replayPending, al acabar de cargarlo).
    if ((!w || g.netLoading) && WORLD_EVENTS.has(ev.t)) { (this.pending || (this.pending = [])).push(ev); return; }
    switch (ev.t) {
      case 'b': this.applyBlock(ev.x, ev.y, ev.z, ev.id); break;
      case 'w': // agua dentro de una losa, escalera...
        if (!w.inBounds(ev.x, ev.y, ev.z)) break;
        this.applying = true;
        try { g.setWet(ev.x, ev.y, ev.z, ev.l >= 0 && ev.l <= 7 ? ev.l : null); } finally { this.applying = false; }
        break;
      case 'bb': {
        // Cambio grande de las herramientas de construcción: [índice, bloque, índice, bloque...].
        this.applying = true;
        try {
          g.bulk((put) => { const L = ev.l, sx = w.sx, sz = w.sz; for (let i = 0; i < L.length; i += 2) { const k = L[i], x = k % sx, z = Math.floor(k / sx) % sz, y = Math.floor(k / (sx * sz)); put(x, y, z, L[i + 1]); } }, true);
        } finally { this.applying = false; }
        break;
      }
      case 'pt': // pintura de las caras (blocks-v11.js): [cara, bloque de la pintura o 0, ...]
        if (!Array.isArray(ev.l)) break;
        this.applying = true;
        try { g.applyPaintKeys(ev.l); } finally { this.applying = false; }
        break;
      case 'fw': // alguien ha lanzado un fuego artificial (game.js: fireworkFx)
        if (Number.isFinite(ev.x) && Number.isFinite(ev.y) && Number.isFinite(ev.z) && ['sphere', 'willow', 'ring', 'crackle'].includes(ev.b)) g.fireworkFx(ev.x, ev.y, ev.z, ev.b, ev.s | 0, Math.min(40, Math.max(5, +ev.h || 20)));
        break;
      case 'ry': // un rayo que ha dado en un árbol o en un pararrayos (lightning.js)
        if (this.isClient && w && !g.netLoading && [ev.x, ev.y, ev.z].every(Number.isInteger)) { g.weather.strike(ev.x + 0.5, ev.z + 0.5, g.camera.position, ev.y); LIGHTNING.sparks(g, ev); }
        break;
      case 'gf': if (w && !g.netLoading) g.sleigh.add(ev); break;   // un regalo lanzado desde el trineo (sleigh.js)
      case 'vil': if (this.isClient && w && Array.isArray(ev.l)) { w.villages = ev.l; if (g.mapOpen) { g.fillMapList(); g.drawMap(); } } break;   // los pueblos han cambiado (towns.js)
      case 'bell': // alguien ha tocado una campana (movers.js)
        if (Number.isInteger(ev.x) && Number.isInteger(ev.y) && Number.isInteger(ev.z)) g.movers.ring(ev.x, ev.y, ev.z);
        break;
      case 'sp': // forma de las piezas de cúpula y bóveda (blocks-v11.js, SHAPES): [índice, forma, ...]
        if (!Array.isArray(ev.l)) break;
        this.applying = true;
        try { g.setShapes(ev.l); } finally { this.applying = false; }
        break;
      case 's': {
        const key = g.cellKey(ev.x, ev.y, ev.z);
        if (ev.text) w.signs.set(key, ev.text); else w.signs.delete(key);
        g.refreshSignRow(ev.x, ev.y, ev.z);
        break;
      }
      case 'p': {
        let a = this.avatars.get(ev.from);
        if (!a) { a = new Avatar(g.scene, this.names.get(ev.from) || 'Jugador', this.looks.get(ev.from)); this.avatars.set(ev.from, a); }
        a.set(ev);
        break;
      }
      case 'chat': { // mensaje de otro jugador
        const t = cleanChat(ev.text);
        if (t) g.chatShow(this.names.get(ev.from) || 'Jugador', t, false);
        break;
      }
      case 'sg': g.siege.remote(ev); break; // disparo de un arma de asedio
      case 'sh': g.siege.remoteHp(ev); break; // daño a una máquina
      case 'cd': g.siege.remoteCracks(ev.l); break; // grietas en bloques
      case 'hm': // un invitado hiere a un animal
        { const m = this.isHost && g.mobs.byUid(ev.i); if (m && Number.isFinite(ev.d)) g.siege.hurtMob(m, Math.min(20, ev.d), { x: ev.dx || 0, z: ev.dz || 0 }); }
        break;
      case 'sb': { const am = SIEGE_AMMO[ev.a]; if (am && [ev.x, ev.y, ev.z, ev.r].every(Number.isFinite)) g.siege.blastFx(ev.x, ev.y, ev.z, am, ev.r); break; }
      case 'look': { // otro jugador cuenta cómo es
        const l = cleanLook(ev.look);
        if (!l) break;
        this.looks.set(ev.from, l);
        const a = this.avatars.get(ev.from);
        if (a) a.setLook(l);
        break;
      }
      case 'join':
        this.names.set(ev.id, ev.name);
        this.sendLook(); // para que el recién llegado vea cómo somos
        g.toast(`${ev.name} ha entrado en la partida`);
        break;
      case 'leave': {
        const a = this.avatars.get(ev.id);
        if (a) { a.dispose(g.scene); this.avatars.delete(ev.id); }
        this.names.delete(ev.id); this.looks.delete(ev.id);
        g.toast(`${ev.name} ha salido de la partida`);
        break;
      }
      case 'time':
        if (!this.isClient) break;
        g.time.t = ev.tt; g.time.mode = ev.mode;
        if (Number.isFinite(ev.day)) g.time.day = ev.day; if (ev.season in SEASON_NAMES && ev.season !== g.time.season) { g.time.season = ev.season; g.updateSeasonButton(); }
        if (typeof ev.decor === 'string' && ev.decor !== (g.time.decor || 'ninguna')) { g.time.decor = Decor.mode(ev) ? ev.decor : 'ninguna'; g.updateDecorButton(); }
        if (ev.dif in DIFFICULTIES) g.survival.hostDif = ev.dif;
        g.liquidMode = ev.liq || g.liquidMode;
        g.weather.mode = 'variable'; g.weather.raining = !!ev.rain; g.weather.storm = !!ev.storm; g.weather.timer = 1e9;
        break;
      case 'ca': case 'cr': case 'cs': case 'me': case 'me?': case 'yo': case 'kill': g.bag.remote(ev, ev.from); break;   // cofres e inventarios (inventory.js)
      case 'sv': if (this.isClient && w && !g.netLoading && [ev.x, ev.y, ev.z, ev.r].every(Number.isFinite)) g.survival.blast(ev.x, ev.y, ev.z, ev.r); break;   // una explosión (survival.js)
      case 'mu': { const a = this.avatars.get(ev.from); if (a) a.deadT = performance.now() + 4000; } if (DEATHS_OTHER[ev.c]) g.toast((this.names.get(ev.from) || 'Un jugador') + ' ' + DEATHS_OTHER[ev.c]); break;   // ha muerto otro jugador
      case 'mobs': if (this.isClient) g.mobs.applyRemote(ev.l); break;
      case 'xp': g.prog.remote(ev); break;   // experiencia (progress.js)
      case 'ob': case 'obs': g.museum.remote(ev); break;   // museo (museum.js)
      case 'gm': case 'gq': case 'gr': g.games.remote(ev); break;   // minijuegos (minigames.js)
      case 'zq': case 'zs': g.zips.remote(ev); break;   // tirolinas (airways.js)
      case 'hq': case 'ha': g.horses.remote(ev); break;   // caballos (horses.js)
      case 'sts': case 'mq': g.places.remote(ev); break;   // los sitios por descubrir (places.js)
      case 'fd': g.herd.remote(ev); break;   // dar de comer a un animal (farm.js)
      case 'tq': case 'tr': g.trade.remote(ev); break;   // comercio y encargos (trade.js)
      case 'mz': case 'mh': case 'mg': case 'mn': g.monsters.remote(ev); break;   // monstruos (monsters.js)
      case 'carts': if (this.isClient) g.carts.applyRemote(ev.l); break;   // dónde van las vagonetas (carts.js)
      case 'cq': if (this.isHost) g.carts.handleRemote(ev); break;          // un invitado hace algo con una vagoneta
      case 'ct': if (ev.to === this.id) { g.carts.remoteSay(ev); g.bag.refund(); } break;       // el anfitrión le contesta a uno
      case 'lifts': if (this.isClient) g.lifts.applyRemote(ev.l); break;   // dónde están los ascensores (lifts.js)
      case 'lq': if (this.isHost) g.lifts.handleRemote(ev); break;          // un invitado hace algo con un ascensor
      case 'hit':
        { const m = this.isHost && g.mobs.byUid(ev.i); if (m) g.mobs.hit(m, { x: ev.dx, z: ev.dz }); }
        break;
      case 'kicked':
        this.cleanup();
        g.toast('El anfitrión te ha sacado de la partida');
        break;
      case 'end':
        if (this.isClient) { this.cleanup(); g.toast('El anfitrión ha cerrado la partida. Puedes seguir aquí, pero ya no se comparte.'); }
        break;
    }
  }

  replayPending() {
    const list = this.pending || [];
    this.pending = null;
    for (const ev of list) this.receiveOne(ev);
  }

  applyBlock(x, y, z, id) {
    const g = this.game;
    if (!g.world.inBounds(x, y, z) || !BLOCKS[id]) return;
    this.applying = true;
    try { g.setBlock(x, y, z, id); } finally { this.applying = false; }
    // El anfitrión hace las consecuencias (energía) y las reparte.
    const d = BLOCKS[id];
    if (this.isHost && (d.power || d.wire || d.lamp || d.door || d.trapdoor || d.gate || d.portcullis)) g.updatePower(x, y, z);
  }

  // Posiciones de los demás (para las placas de presión del anfitrión).
  bodies() { return [...this.avatars.values()].filter((a) => a.seen).map((a) => a.target); }

  // Los demás jugadores, para el mapa y el minimapa: nombre, posición, hacia dónde miran y su color (el de su camiseta).
  others() {
    const out = [];
    for (const [id, a] of this.avatars) {
      if (!a.seen) continue;
      const name = this.names.get(id) || 'Jugador';
      const look = this.looks.get(id), shirt = look && look.shirt ? look.shirt : '#' + playerColors(name).shirt.getHexString();
      out.push({ name, x: a.pos.x, z: a.pos.z, yaw: a.yaw, color: shirt });
    }
    return out;
  }

  // Chat: manda un mensaje a todos (como mucho CHAT_MAX letras, sin saltos de línea ni caracteres de control).
  say(text) {
    const t = cleanChat(text);
    if (!t || !this.role) return false;
    this.out.push({ t: 'chat', text: t });
    this.flush();
    this.game.chatShow(this.myName, t, true);
    return true;
  }

  playerNames() { return [this.myName + ' (tú)', ...[...this.names].filter(([id]) => id !== this.id).map(([, n]) => n)]; }
}
