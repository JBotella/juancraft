'use strict';

// =====================================================================
//  EXPLOSIONES GRANDES (Game.blastAt, radio BLASTFX.minR o más): fogonazo, bola de fuego y humo.
//  Una explosión de radio 64 cambia cientos de trozos del mundo, y rehacer sus mallas lleva unos segundos: mientras, lo que
//  queda al descubierto aún no tiene caras y se veía a través. Ahora la bola de fuego y el humo llenan la zona, y el humo no
//  se disipa hasta que el mundo de debajo está rehecho: al aclararse, aparece el cráter.
//  Es solo adorno: cada jugador lo ve por su cuenta y no se guarda.
// =====================================================================

const BLASTFX = {
  minR: 10,        // radio desde el que se ve así (las pequeñas, con las partículas de siempre)
  fire: 46,        // manchas de fuego de la bola
  smoke: 90,       // nubes de humo
  base: 24,        // nubes bajas, en anillo pegado al suelo
  stem: 26,        // (súper) nubes de la columna y el sombrero del hongo
  holdMin: 2.2,    // segundos de humo espeso como poco
  holdMax: 14,     // ...y como mucho, aunque el mundo no esté rehecho
  fade: 3.5,       // segundos que tarda en disiparse
};

class BlastFx {
  constructor(game) {
    this.g = game;
    this.list = [];
  }

  // Manchas redondas difuminadas (fuego) y nubes con bultos (humo), dibujadas una vez.
  textures() {
    if (this.tex) return this.tex;
    const make = (puffy) => {
      const S = 64, cv = document.createElement('canvas');
      cv.width = cv.height = S;
      const x = cv.getContext('2d');
      const blob = (cx, cy, r, a) => {
        const gr = x.createRadialGradient(cx, cy, 0, cx, cy, r);
        gr.addColorStop(0, 'rgba(255,255,255,' + a + ')'); gr.addColorStop(0.55, 'rgba(255,255,255,' + a * 0.6 + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
      };
      if (!puffy) blob(32, 32, 31, 1);
      else { blob(32, 32, 26, 0.9); for (let i = 0; i < 9; i++) { const a = Math.random() * Math.PI * 2, d = 8 + Math.random() * 10; blob(32 + Math.cos(a) * d, 32 + Math.sin(a) * d, 9 + Math.random() * 8, 0.7); } }
      const t = new THREE.CanvasTexture(cv);
      return t;
    };
    this.tex = { fire: make(false), smoke: make(true) };
    return this.tex;
  }

  reset() {
    for (const b of this.list) this.drop(b);
    this.list = [];
    this.setFlash(0);
  }

  drop(b) { for (const s of b.sprites) { this.g.scene.remove(s.sp); s.sp.material.dispose(); } }

  // El fogonazo: la pantalla, blanca un momento.
  setFlash(k) {
    let el = this.flashEl;
    if (!el) {
      if (!k) return;
      el = this.flashEl = document.createElement('div');
      el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5;background:radial-gradient(circle,#fffbe8 0%,#ffe2a0 55%,#ffb060 100%);opacity:0';
      document.body.appendChild(el);
    }
    el.style.opacity = Math.max(0, Math.min(1, k)).toFixed(3);
  }

  // Una explosión de radio r en (cx, cy, cz); big: la súper (con hongo).
  start(cx, cy, cz, r, big) {
    if (!this.g.scene || typeof document === 'undefined') return;
    const T = this.textures(), sprites = [], R = r;
    const add = (tex, additive, props) => {
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
      const sp = new THREE.Sprite(mat);
      sp.renderOrder = additive ? 3 : 2;
      sp.material.rotation = Math.random() * Math.PI * 2;
      this.g.scene.add(sp);
      const s = Object.assign({ sp, additive }, props);
      sprites.push(s);
      return s;
    };
    const rnd = () => { let x, y, z; do { x = Math.random() * 2 - 1; y = Math.random() * 2 - 1; z = Math.random() * 2 - 1; } while (x * x + y * y + z * z > 1); return [x, y, z]; };
    // Bola de fuego: del centro hacia fuera, hasta casi el radio.
    for (let i = 0; i < BLASTFX.fire; i++) {
      const [x, y, z] = rnd(), d = 0.35 + Math.random() * 0.6;
      add(T.fire, true, { kind: 'fire', dir: [x, Math.abs(y) * 0.8 + y * 0.2, z], reach: R * d, size: R * (0.35 + Math.random() * 0.35), delay: Math.random() * 0.12, life: 1.3 + Math.random() * 0.7 });
    }
    // Humo: llena la esfera (más hacia arriba: el suelo la recorta) y sube despacio.
    for (let i = 0; i < BLASTFX.smoke; i++) {
      const [x, y, z] = rnd(), d = 0.15 + Math.random() * 0.85;
      add(T.smoke, false, { kind: 'smoke', dir: [x, y * 0.7 + 0.1, z], reach: R * d, size: R * (0.5 + Math.random() * 0.5), delay: 0.15 + Math.random() * 0.35, shade: 0.22 + Math.random() * 0.2, rise: R * (0.01 + Math.random() * 0.02) });
    }
    // Anillo bajo: el humo que se extiende pegado al suelo, por el borde del cráter.
    for (let i = 0; i < BLASTFX.base; i++) {
      const a = (i / BLASTFX.base) * Math.PI * 2 + Math.random() * 0.2, d = 0.75 + Math.random() * 0.4;
      add(T.smoke, false, { kind: 'smoke', dir: [Math.cos(a), -0.15 + Math.random() * 0.25, Math.sin(a)], reach: R * d, size: R * (0.45 + Math.random() * 0.3), delay: 0.25 + Math.random() * 0.3, shade: 0.3 + Math.random() * 0.15, rise: R * 0.005 });
    }
    // La súper: una columna que sube y se abre arriba (el hongo).
    if (big) for (let i = 0; i < BLASTFX.stem; i++) {
      const cap = i > BLASTFX.stem * 0.45, a = Math.random() * Math.PI * 2;
      const h = cap ? R * (2 + Math.random() * 0.6) : R * (0.6 + Math.random() * 1.4), w = cap ? R * (0.4 + Math.random() * 0.9) : R * (0.1 + Math.random() * 0.25);
      add(T.smoke, false, { kind: 'stem', dir: [Math.cos(a) * w / R, h / R, Math.sin(a) * w / R], reach: R, size: R * (cap ? 0.6 + Math.random() * 0.4 : 0.4 + Math.random() * 0.25), delay: 0.3 + (h / R) * 0.5, shade: 0.3 + Math.random() * 0.18, rise: 0 });
    }
    const P = this.g.player.pos, dist = Math.hypot(P.x - cx, P.y - cy, P.z - cz);
    this.list.push({ cx, cy, cz, R, big, sprites, zone: this.zone(cx, cy, cz, R), t: 0, hold: null, flash: Math.max(0, 1 - dist / (R * 10 + 40)) });
  }

  // Los trozos del mundo de la zona de la explosión (los que hay que esperar a que se rehagan).
  zone(cx, cy, cz, R) {
    const C = this.g.chunks, out = [];
    if (!C) return out;
    const m = R + CHUNK, k0 = (v) => Math.max(0, Math.floor((v - m) / CHUNK)), k1 = (v, n) => Math.min(n - 1, Math.floor((v + m) / CHUNK));
    for (let y = k0(cy); y <= k1(cy, C.ny); y++) for (let z = k0(cz); z <= k1(cz, C.nz); z++) for (let x = k0(cx); x <= k1(cx, C.nx); x++) out.push(C.key(x, y, z));
    return out;
  }

  // ¿Ya está rehecho el mundo de la zona? (Ningún trozo suyo pendiente, en camino ni esperando a ponerse.)
  settled(b) {
    const C = this.g.chunks;
    if (!C) return true;
    for (const k of b.zone) if (C.dirty.has(k) || C.chunks[k].jobs) return false;
    if (C.ready.length) { const z = new Set(b.zone); if (C.ready.some((r) => z.has(r.key))) return false; }
    return true;
  }

  update(dt) {
    if (!this.list.length) { if (this.flashOn) { this.flashOn = false; this.setFlash(0); } return; }
    const g = this.g, P = g.player.pos;
    let flash = 0;
    for (const b of this.list.slice()) {
      b.t += dt;
      const t = b.t, R = b.R;
      flash = Math.max(flash, b.flash * Math.max(0, 1 - t / 0.55) ** 1.5);
      // El humo espeso se queda hasta que el mundo de debajo está rehecho (y un mínimo); luego se disipa.
      if (b.hold === null && t > BLASTFX.holdMin && (this.settled(b) || t > BLASTFX.holdMax)) b.hold = t;
      const fade = b.hold === null ? 1 : Math.max(0, 1 - (t - b.hold) / BLASTFX.fade);
      const lit = Math.max(0.18, g.brightnessAt(Math.floor(b.cx), Math.floor(b.cy + R * 0.5), Math.floor(b.cz)));
      for (const s of b.sprites) {
        const u = t - s.delay, sp = s.sp, m = sp.material;
        if (u < 0) { m.opacity = 0; continue; }
        if (s.kind === 'fire') {
          const k = Math.min(1, u / 0.5), e = 1 - (1 - k) ** 3, life = Math.min(1, u / s.life);
          sp.position.set(b.cx + s.dir[0] * s.reach * e, b.cy + s.dir[1] * s.reach * e + u * R * 0.05, b.cz + s.dir[2] * s.reach * e);
          sp.scale.setScalar(s.size * (0.3 + 0.9 * e));
          // Blanco, amarillo, naranja, rojo oscuro.
          const c = life < 0.15 ? [1, 1, 0.9] : life < 0.4 ? [1, 0.85, 0.35] : life < 0.7 ? [1, 0.5, 0.15] : [0.7, 0.18, 0.05];
          m.color.setRGB(c[0], c[1], c[2]);
          m.opacity = Math.max(0, life < 0.6 ? 0.9 : 0.9 * (1 - (life - 0.6) / 0.4));
        } else {
          const k = Math.min(1, u / 0.9), e = 1 - (1 - k) ** 2, after = b.hold === null ? 0 : t - b.hold;
          const up = s.kind === 'stem' ? 0 : s.rise * u + after * R * 0.06;
          sp.position.set(b.cx + s.dir[0] * s.reach * e, b.cy + s.dir[1] * s.reach * e + up, b.cz + s.dir[2] * s.reach * e);
          sp.scale.setScalar(s.size * (0.4 + 0.6 * e) * (1 + after * 0.12));
          // Al principio, iluminado por el fuego (naranja); luego, gris oscuro con la luz del sitio.
          const glow = Math.max(0, 1 - u / 1.6), sh = s.shade * lit;
          m.color.setRGB(sh + glow * 0.8, sh + glow * 0.35, sh + glow * 0.1);
          m.opacity = Math.min(1, u / 0.4) * 0.97 * fade;
        }
        m.rotation += dt * 0.05;
      }
      if (b.hold !== null && fade <= 0) { this.drop(b); this.list.splice(this.list.indexOf(b), 1); }
    }
    this.flashOn = flash > 0.001;
    this.setFlash(flash);
  }
}
