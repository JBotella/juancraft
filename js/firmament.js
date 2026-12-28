'use strict';

// =====================================================================
//  Lo que pasa en el cielo despejado: fases de la luna, eclipses de sol y de luna y estrellas fugaces. Todo sale del día en que
//  va el mundo (time.day), así que en red todos ven lo mismo (menos cada estrella fugaz, que es de cada uno).
//  - La luna da la vuelta en 8 noches: 0, llena; 4, nueva. El primer día de un mundo es de luna llena.
//  - Como en la realidad, el sol se eclipsa con luna nueva y la luna, con luna llena: una vez de cada dos. time.eclipses:
//    'veces' (así), 'diario' (los dos, cada día) o 'nunca'. Con la hora fija no hay.
//  El sol, la luna y sus sombras los dibuja createEnvironment (renderer.js), con lo que apply deja en el estado del cielo.
// =====================================================================

const Firmament = {
  SUN: 0.15, MOON: 0.65,    // a qué hora es cada uno (a media altura: se ve sin mirar al cénit)
  HALF: 0.03,               // cuánto dura cada mitad, en partes de día
  phase(day) { return (((day || 0) % 8) + 8) % 8; },

  // El eclipse de ahora: { sun, moon } de -1 (empieza) a 1 (acaba), 0 en el centro; null si no hay.
  eclipse(time) {
    const out = { sun: null, moon: null }, mode = CONFIG.time.eclipses;
    if (mode === 'nunca' || time.mode !== 'ciclo') return out;
    const d = (((time.day || 0) % 16) + 16) % 16, at = (c) => { const k = (time.t - c) / this.HALF; return Math.abs(k) < 1 ? k : null; };
    if (mode === 'diario' || d === 4) out.sun = at(this.SUN);
    if (mode === 'diario' || d === 8) out.moon = at(this.MOON);
    return out;
  },

  // Lo apunta en st (Game.skyState): fase, por dónde va cada eclipse, y la luz.
  apply(st, time) {
    const E = this.eclipse(time), full = (k) => Math.max(0, Math.min(1, (1 - Math.abs(k)) / 0.8));   // (0 fuera, 1 del todo tapado)
    st.phase = E.moon !== null ? 0 : this.phase(time.day); st.eclipse = E;
    st.cover = E.sun === null ? 0 : full(E.sun); st.red = E.moon === null ? 0 : full(E.moon);
    if (st.cover) {
      const k = st.cover ** 3;
      st.light.multiplyScalar(1 - 0.84 * k).lerp(new THREE.Color(0.11, 0.13, 0.2), 0.5 * k); st.daylight *= 1 - 0.8 * k;
      st.skyColor.lerp(new THREE.Color(0.035, 0.045, 0.11), 0.94 * k);
      st.starAlpha = Math.max(st.starAlpha, Math.max(0, st.cover - 0.75) * 4 * 0.85 * (1 - st.rain));
    }
    if (st.red) st.light.multiply(new THREE.Color(1, 1 - 0.35 * st.red, 1 - 0.45 * st.red));
  },

  // La luna en su fase, en un lienzo de 32 x 32 (g). Menguando se apaga por un lado; creciendo se enciende por el mismo.
  drawMoon(g, phase) {
    const c = Math.cos(phase / 4 * Math.PI);
    for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) {
      const u = (x + 0.5) / 10 - 1, v = (y + 0.5) / 10 - 1, edge = c * Math.sqrt(1 - 0.75 * v * v);
      const lit = phase === 0 || (phase !== 4 && (phase < 4 ? u < edge : u > -edge));
      const crater = (x >= 4 && x < 9 && y >= 3 && y < 7) || (x >= 11 && x < 17 && y >= 9 && y < 14) || (x >= 3 && x < 7 && y >= 13 && y < 16);
      g.fillStyle = lit ? (crater ? '#b8bfcc' : '#e8ecf4') : 'rgba(120,132,165,0.13)';
      g.fillRect(6 + x, 6 + y, 1, 1);
    }
  },
};

// Estrellas fugaces: rayas de luz que cruzan el cielo en las noches despejadas. Algunas noches, lluvia de estrellas.
class ShootingStars {
  constructor(game) {
    this.g = game; this.wait = 8; this.told = null; this.group = new THREE.Group(); this.pool = [];
    for (let i = 0; i < 6; i++) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 0, 0, 0], 3));   // (la cola, apagada)
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, fog: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      m.frustumCulled = false; m.visible = false; m.renderOrder = -1.8; this.group.add(m);
      this.pool.push({ m, t: 0, life: 0, from: new THREE.Vector3(), dir: new THREE.Vector3(), len: 0, k: 1 });
    }
    this.group.scale.setScalar(3); game.scene.add(this.group);   // (tan lejos como las estrellas)
  }
  // ¿Es noche de lluvia de estrellas? Una de cada seis, más o menos.
  static shower(day) { let h = Math.imul((day || 0) + 11, 2654435761); h ^= h >>> 15; h = Math.imul(h, 2246822519); return ((h ^ (h >>> 13)) >>> 0) % 6 === 0; }

  launch(ahead) {
    const s = this.pool.find((q) => !q.m.visible), R = Math.random;
    if (!s) return null;
    const v = this.g.camera.getWorldDirection(new THREE.Vector3()), a = R() < (ahead ? 1 : 0.6) ? Math.atan2(v.z, v.x) + (R() - 0.5) * 1.5 : R() * Math.PI * 2, e = 0.45 + R() * 0.6, r = 430;
    s.from.set(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r);
    const side = R() < 0.5 ? -1 : 1, w = 0.5 + R() * 0.9;   // (de lado y hacia abajo)
    s.dir.set(-Math.sin(a) * side, -w * 0.6, Math.cos(a) * side).normalize();
    s.t = 0; s.life = 0.7 + R() * 0.7; s.len = 60 + R() * 70; s.speed = 190 + R() * 130; s.wide = 1 + R() * 0.9; s.m.visible = true;
    s.m.material.color.setRGB(...[[1, 1, 1], [0.75, 0.88, 1], [1, 0.9, 0.7]][R() * 3 | 0]);
    this.draw(s);
    return s;
  }
  draw(s) {
    const p = s.m.geometry.attributes.position, h = s.from.clone().addScaledVector(s.dir, s.speed * s.t), l = Math.min(s.len, s.speed * s.t + 2), n = h.clone().cross(s.dir).normalize().multiplyScalar(s.wide);
    p.setXYZ(0, h.x + n.x, h.y + n.y, h.z + n.z); p.setXYZ(1, h.x - n.x, h.y - n.y, h.z - n.z); p.setXYZ(2, h.x - s.dir.x * l, h.y - s.dir.y * l, h.z - s.dir.z * l);
    p.needsUpdate = true;
    const k = s.t / s.life; s.m.material.opacity = this.k * Math.min(1, k * 8) * Math.min(1, (1 - k) * 2.5);
  }
  update(dt, st, eye) {
    const g = this.g, on = CONFIG.graphics.shootingStars !== false && !g.eyeLiquid;
    this.k = on ? Math.max(0, st.starAlpha - 0.5) * 2 * (1 - Math.min(1, (st.fog || 0) * 1.6)) : 0;
    this.group.visible = this.k > 0.02; this.group.position.copy(eye);
    for (const s of this.pool) if (s.m.visible) { s.t += dt; if (s.t >= s.life) s.m.visible = false; else this.draw(s); }
    // Los eclipses y la lluvia de estrellas se avisan una vez, a cielo abierto.
    const w = g.world, open = g.playing && w && st.rain < 0.3 && (st.fog || 0) < 0.4 && w.isLit(Math.floor(eye.x), Math.floor(eye.y), Math.floor(eye.z));
    const E = st.eclipse, rain = this.k > 0.6 && !st.cover && ShootingStars.shower(g.time.day), what = E && E.sun !== null ? 'Empieza un eclipse de sol: mira al cielo' : E && E.moon !== null ? 'Empieza un eclipse de luna: mira al cielo' : rain ? 'Esta noche hay lluvia de estrellas' : null;
    const key = what && what + (g.time.day || 0);
    if (key && open && key !== this.told) { this.told = key; g.toast(what); }
    if (!this.group.visible || !g.playing || (this.wait -= dt) > 0) return;
    this.wait = rain ? 0.6 + Math.random() * 2.6 : 10 + Math.random() * 28;
    this.launch();
  }
}
