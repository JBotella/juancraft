'use strict';

// =====================================================================
//  Las luces que lleva el jugador, para ver con las manos ocupadas:
//  - La antorcha (o un farol) de la mano izquierda: sale sola, a oscuras, si hay una en la barra y en la derecha se lleva otra cosa. Alumbra
//    alrededor y no se gasta. Con un pico, un hacha o una pala, clic derecho la coloca (esa sí se gasta).
//  - El casco de minero (SURV12.helmet): su lámpara alumbra hacia donde se mira (uBeam, en Game.patchLighting). Va puesto (has), en su
//    propio hueco; se enciende y se apaga con la tecla 'lamp'. Se guarda con la vida del jugador o, en creativo, con el mundo.
//  Estas luces no cambian la del mundo: no impiden que salgan monstruos. at(x, y, z): lo que alumbran ahí, para pintar animales y monstruos.
//  En red, cada uno ve en los demás la antorcha (of) y el casco (he: 1, apagado; 2, encendido), pero no su luz en el suelo.
// =====================================================================

const LIGHTS = { off: /^(Antorcha|Farol|Farol de mano|Lámpara de aceite|Farolillo de almas)$/, dark: 0.42, beam: 20, near: 4.5, tint: [1, 0.94, 0.78] };

class Lights {
  constructor(game) { this.g = game; this.has = this.lit = false; this.off = 0; this.slot = -1; this.held = false; this.meshId = 0; this.beam = false; this.spot = null; }
  load(v) { this.has = v === 1 || v === 2; this.lit = v === 2; }
  save() { return this.has ? (this.lit ? 2 : 1) : undefined; }

  // ---------- El casco ----------
  toggle() {
    const g = this.g;
    if (!this.has) { g.toast(g.survival.on ? 'No llevas casco de minero: se hace en el yunque' : 'No llevas casco de minero: cógelo en la pestaña Vida y haz clic derecho'); return; }
    this.lit = !this.lit; Sound.click(); g.toast('Luz del casco: ' + (this.lit ? 'encendida' : 'apagada'));
  }
  // Se pone el del hueco i (en creativo no se gasta).
  wear(i) {
    const g = this.g, id = g.bag.on ? g.bag.slots[i] && g.bag.slots[i].id : g.hotbar[i];
    if (id !== SURV12.helmet) return false;
    if (this.has) { g.toast('Ya llevas puesto un casco'); return true; }
    if (g.bag.on) g.bag.take(id, 1, i);
    this.has = this.lit = true; Sound.block('place', 'metal'); g.toast('Casco puesto. ' + Keys.name('lamp') + ': encender y apagar la luz');
    if (g.bag.open) g.bag.refresh();
    return true;
  }
  strip() {
    const b = this.g.bag;
    if (!this.has) return;
    if (b.on) { if (!b.fits([[SURV12.helmet, 1]])) { b.full(); return; } b.add(SURV12.helmet, 1); }
    this.has = this.lit = false; Sound.block('place', 'metal');
    if (b.open) b.refresh();
  }

  // ---------- Clic derecho ----------
  // Ponerse el casco (en creativo, otra vez: quitárselo), o colocar la antorcha de la mano izquierda.
  click() {
    const g = this.g, h = g.target, id = g.hotbar[g.slot], T = BLOCKS[id].tool;
    if (g.survival.on && g.survival.dead) return false;
    if (id === SURV12.helmet) {
      if (g.targetMob || g.targetCart || g.targetLift || (h && !g.player.sneaking && (BLOCKS[h.id].interact || g.bag.usable(h.id)))) return false;
      if (!this.held) { this.held = true; if (!g.bag.on && this.has) { this.strip(); g.toast('Te quitas el casco'); } else this.wear(g.slot); }
      return true;
    }
    if (!this.off || !T || !/^(pico|hacha|pala)$/.test(T.kind) || !h || g.targetMob || g.targetCart || g.targetLift) return false;
    if (this.held) return true;
    this.held = true;
    // (Como si se llevara en la derecha: así las puertas, los cofres y los permisos van igual que siempre.)
    const slot = g.slot;
    g.slot = this.slot;
    try { g.bag.place(() => g.handAction(() => g.placeBlock())); } finally { if (g.slot === this.slot) g.slot = slot; g.updateHotbar(); }
    return true;
  }

  // ---------- Cada fotograma ----------
  // La luz del mundo en los ojos, sin contar antorchas puestas: bajo techo o de noche, a oscuras.
  dark(eye) { const g = this.g, l = g.lightUniforms.uSkyLight.value.g * (g.world.isLit(Math.floor(eye.x), Math.floor(eye.y), Math.floor(eye.z)) ? 1 : SHADOW); return l < LIGHTS.dark + (this.off ? 0.06 : 0); }
  // Qué hay en la mano izquierda, y las dos luces (U: los uniformes de Game.lightUniforms).
  update(U, eye, dir) {
    const g = this.g, held = BLOCKS[g.hotbar[g.slot]], dyn = CONFIG.graphics.dynamicLights;
    if (!g.mouse[2]) this.held = false;
    let k = -1;
    if (CONFIG.graphics.offhandTorch !== false && !(held.light >= 8) && !g.glider.on && !g.sleigh.on && this.dark(eye)) for (let i = 0; i < 9 && k < 0; i++) if (i !== g.slot && this.portable(g.hotbar[i])) k = i;
    this.slot = k; this.off = k < 0 ? 0 : itemOf(g.hotbar[k]);
    const d = held.light >= 8 ? held : k >= 0 ? BLOCKS[this.off] : null;
    U.uDynLight.value = dyn && d ? d.light * 0.6 : 0;
    if (dyn && d) { const c = LIGHT_TINTS[d.lightColor || 0]; U.uDynPos.value.copy(eye); U.uDynTint.value.setRGB(c[0], c[1], c[2]); }
    const on = this.beam = this.has && this.lit && !g.museum.tour;
    U.uBeam.value = on ? LIGHTS.beam : 0;
    if (on) { U.uBeamPos.value.copy(eye); U.uBeamDir.value.copy(dir).normalize(); }
  }
  portable(id) { return id > 0 && BLOCKS[id].light >= 8 && LIGHTS.off.test(BLOCKS[id].name); }
  // Cuánto alumbran en (x, y, z): las mismas cuentas que el sombreador.
  at(x, y, z) {
    const U = this.g.lightUniforms, q = (v) => v * (2 - v);
    let l = 0;
    if (U.uDynLight.value > 0) l = q(Math.max(0, 1 - Math.hypot(x - U.uDynPos.value.x, y - U.uDynPos.value.y, z - U.uDynPos.value.z) / U.uDynLight.value));
    if (U.uBeam.value > 0) {
      const P = U.uBeamPos.value, D = U.uBeamDir.value, a = x - P.x, b = y - P.y, c = z - P.z, r = Math.hypot(a, b, c) || 0.01, cone = smoothstep(0.78, 0.96, (a * D.x + b * D.y + c * D.z) / r);
      l = Math.max(l, q(Math.max(Math.max(0, 1 - r / U.uBeam.value) * cone, Math.max(0, 1 - r / LIGHTS.near) * 0.5)));
    }
    return l;
  }

  // La antorcha en la mano izquierda, en primera persona (bob: el vaivén al andar).
  draw(bob, sw, sw2) {
    const g = this.g;
    if (!this.mesh) { this.mat = g.handMat.clone(); this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat); g.handScene.add(this.mesh); }
    this.mesh.visible = !!this.off;
    if (!this.off) return;
    if (this.meshId !== this.off) { this.mesh.geometry.dispose(); this.mesh.geometry = buildItemGeometry(this.off); this.meshId = this.off; }
    const flat = BLOCKS[this.off].flatIcon;
    this.mesh.scale.setScalar(flat ? 0.55 : 0.45);
    this.mesh.position.set(-0.72 - Math.cos(bob) * 0.025 + sw, -0.5 - Math.abs(Math.sin(bob)) * 0.03 + sw2, -1.05); this.mesh.rotation.set(0.1, flat ? 0.35 : -Math.PI / 4, flat ? 0.12 : 0);
  }
}

// ---------- En el muñeco: la antorcha en el brazo izquierdo y el casco ----------
Avatar.prototype.setLights = function (of, he) {
  of = BLOCKS[of] && BLOCKS[of].light >= 8 ? of : 0; he = he === 1 || he === 2 ? he : 0;
  if (of !== this.ofId) {
    this.ofId = of;
    if (this.ofMesh) { this.armL.remove(this.ofMesh); this.ofMesh.geometry.dispose(); this.ofMesh.material.dispose(); this.ofMesh = null; }
    if (of) {
      const m = this.ofMesh = new THREE.Mesh(buildItemGeometry(of), new THREE.MeshBasicMaterial({ map: Textures.texture, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide })), flat = BLOCKS[of].flatIcon;   // (con luz propia: siempre brillante)
      m.scale.setScalar(flat ? 0.5 : 0.45); m.rotation.set(-Math.PI / 2 + 0.25, flat ? Math.PI / 2 : 0, 0); m.position.set(0, -0.64, flat ? -0.24 : -0.16); this.armL.add(m);
    }
  }
  if (he === this.heId) return;
  this.heId = he;
  if (this.helm) { this.head.remove(this.helm); this.helm.traverse((o) => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); this.mats = this.mats.filter(([m]) => !this.helm.own.includes(m)); this.helm = null; }
  if (!he) return;
  const G = this.helm = new THREE.Group(); G.own = [];
  const box = (w, h, d, c, x, y, z, glow) => { const mat = new THREE.MeshBasicMaterial({ color: c }), m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); G.add(m); if (!glow) { G.own.push(mat); this.mats.push([mat, mat.color.clone()]); } };
  box(0.53, 0.2, 0.53, 0xe0a52c, 0, 0.42, 0); box(0.36, 0.06, 0.42, 0xefbb45, 0, 0.55, 0); box(0.58, 0.04, 0.66, 0xb9851f, 0, 0.33, -0.03);
  box(0.2, 0.16, 0.06, 0x5c5f68, 0, 0.44, -0.29); box(0.14, 0.11, 0.04, he === 2 ? 0xfff3c4 : 0x8f8b78, 0, 0.44, -0.33, he === 2);
  this.head.add(G);
};
