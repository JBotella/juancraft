'use strict';

// =====================================================================
//  Progreso de cada jugador: experiencia y mejoras, pociones y logros. Tecla P.
//  - this.xp: la que lleva desde siempre; de ahí salen los niveles, y cada nivel da un punto para una mejora (UPGRADES).
//  - this.stats: cuentas (menas, monstruos, peces...); con ellas se ganan los logros (MEDALS), también en creativo.
//  - this.fx: segundos que le quedan a cada poción.
//  Se guarda con la vida del jugador (survival.js) o, en creativo, con el mundo. A un invitado, el anfitrión le cuenta lo que solo ve
//  él (los monstruos que ha vencido) con 'xp'.
// =====================================================================

const UPGRADES = {
  pico: { name: 'Manos rápidas', max: 5, text: (n) => 'Rompes los bloques un ' + n * 10 + ' % antes' },
  aguante: { name: 'Buen cuidado', max: 5, text: (n) => 'Tus herramientas duran un ' + Math.round(100 / (1 - n * 0.1) - 100) + ' % más' },
  fuerza: { name: 'Golpe fuerte', max: 5, text: (n) => 'Pegas un ' + n * 12 + ' % más fuerte a los monstruos' },
};
// Lo que da cada cosa que se cuenta.
const XP_FOR = { menas: 2, monstruos: 6, peces: 4, cosechas: 1, crias: 5, encargos: 15, limpios: 25, vistos: 8, domados: 10, retos: 40, pociones: 1, medalla: 20 };
const ORE_XP = [1, 2, 4];   // de más, según el pico que pide
// [clave, nombre, cómo se consigue, cuenta, cuánto]. Sin cuenta: test(g).
const MEDALS = [
  ['menas', 'Minero', 'Saca 50 menas', 'menas', 50], ['diamante', 'Brilla mucho', 'Consigue un diamante', (g) => g.bag.on && g.bag.count(SURV12.diamond) > 0],
  ['caza', 'Valiente', 'Vence a 10 monstruos', 'monstruos', 10], ['caza2', 'Terror de la noche', 'Vence a 100 monstruos', 'monstruos', 100],
  ['pesca', 'Pescador', 'Pesca 20 veces', 'peces', 20], ['campo', 'Manos de tierra', 'Cosecha 50 plantas', 'cosechas', 50], ['granja', 'Ganadero', 'Consigue 10 crías', 'crias', 10],
  ['rico', 'Bolsillos llenos', 'Junta 500 monedas', (g) => g.bag.on && (g.bag.coins || 0) >= 500], ['recados', 'De confianza', 'Cumple 10 encargos', 'encargos', 10],
  ['vistos', 'Explorador', 'Descubre 5 sitios', 'vistos', 5], ['limpios', 'Limpieza a fondo', 'Limpia 5 sitios', 'limpios', 5], ['unica', 'Pieza única', 'Encuentra una de las tres piezas únicas', (g) => g.bag.on && TREASURES.some((n) => g.bag.count(Bag.named(n)) > 0)],
  ['doma', 'Susurrador', 'Doma un caballo', 'domados', 1], ['galope', 'Buen jinete', 'Recorre 5 km a caballo', 'caballo', 5000], ['tirolina', '¡Allá voy!', 'Baja 10 veces en tirolina', 'tirolinas', 10], ['ala', 'Como un pájaro', 'Vuela 1 km en ala delta', 'ala', 1000], ['globo', 'Aeronauta', 'Viaja 1 km en globo', 'globo', 1000],
  ['pocion', 'Alquimista', 'Bebe 10 pociones', 'pociones', 10], ['maestro', 'Maestro', 'Lleva una mejora al máximo', (g) => Object.keys(UPGRADES).some((k) => g.prog.up[k] >= UPGRADES[k].max)],
  ['obra', 'Constructor', 'Cumple un reto de construcción', 'retos', 1], ['obras', 'Arquitecto', 'Cumple 6 retos de construcción', 'retos', 6], ['carrera', 'A toda velocidad', 'Termina una carrera', 'carreras', 1], ['guia', 'Lo sabe todo', 'Completa la guía', (g) => g.survival.on && !Guide.next()],
];
const POTIONS = {
  cura: { name: 'Poción de curación', color: [220, 40, 60], text: 'cura 5 corazones' },
  prisa: { name: 'Poción de rapidez', color: [70, 170, 240], time: 120, label: 'Rapidez', text: 'corres un 35 % más durante 2 minutos' },
  vista: { name: 'Poción de visión nocturna', color: [90, 80, 200], time: 180, label: 'Visión', text: 've en la oscuridad durante 3 minutos' },
  aire: { name: 'Poción de agua', color: [60, 200, 170], time: 180, label: 'Respirar', text: 'respiras bajo el agua durante 3 minutos' },
};

class Progress {
  constructor(game) { this.g = game; this.held = false; this.load(null); }
  load(s) {
    const n = (v, a) => (Number.isFinite(v) && v > 0 ? Math.min(a, v) : 0), o = s && typeof s === 'object' ? s : {};
    this.xp = Math.floor(n(o.xp, 1e7)); this.up = {}; this.stats = {}; this.fx = {}; this.t = 1; this.ores = new Set(); this.last = null; this.shown = null;
    for (const k in UPGRADES) this.up[k] = Math.floor(n(o.up && o.up[k], UPGRADES[k].max));
    if (this.points() < 0) for (const k in UPGRADES) this.up[k] = 0;
    if (o.stats && typeof o.stats === 'object') for (const k in o.stats) if (/^[a-z]{2,16}$/.test(k)) this.stats[k] = n(o.stats[k], 1e9);
    this.got = new Set(Array.isArray(o.got) ? o.got.filter((k) => MEDALS.some((m) => m[0] === k)) : []);
    for (const k in POTIONS) if (o.fx && o.fx[k] > 0) this.fx[k] = n(o.fx[k], POTIONS[k].time || 0);
    this.work = Works.clean(o.work);
  }
  save() { const s = {}, f = {}; for (const k in this.stats) s[k] = Math.round(this.stats[k]); for (const k in this.fx) if (this.fx[k] > 0) f[k] = Math.ceil(this.fx[k]); return { xp: this.xp, up: this.up, stats: s, got: [...this.got], fx: f, work: Works.pack(this.work) }; }

  // ---------- Experiencia ----------
  static need(l) { return 15 + l * 8; }                                        // para pasar del nivel l al siguiente
  static at(xp) { let l = 0; while (xp >= Progress.need(l)) xp -= Progress.need(l++); return { l, xp, of: Progress.need(l) }; }
  get level() { return Progress.at(this.xp).l; }
  points() { return this.level - Object.values(this.up).reduce((a, n) => a + n, 0); }
  // Lo que cambian las mejoras (solo en survival).
  get quick() { return this.g.survival.on ? 1 - this.up.pico * 0.1 : 1; }
  get spare() { return this.up.aguante * 0.1; }
  get force() { return 1 + this.up.fuerza * 0.12; }
  gain(n) {
    if (!this.g.survival.on || !(n > 0)) return;
    const l = this.level;
    this.xp += Math.round(n);
    if (this.level > l) { Sound.pop(); this.g.bag.say('¡Nivel ' + this.level + '! Tienes ' + (this.points() === 1 ? 'un punto' : this.points() + ' puntos') + ' para una mejora: tecla ' + Keys.name('progress')); }
    this.draw();
  }
  upgrade(k) { const U = UPGRADES[k]; if (!U || this.points() < 1 || this.up[k] >= U.max) return false; this.up[k]++; Sound.clang(0.5); this.check(); return true; }

  // Cuenta algo (k, una de XP_FOR o de las distancias) y da su experiencia.
  count(k, n = 1, extra = 0) { this.stats[k] = (this.stats[k] || 0) + n; if (XP_FOR[k]) this.gain(XP_FOR[k] * n + extra); this.check(); }
  // Una mena sacada (si no la había puesto él mismo).
  ore(key, id) { if (this.ores.has(key)) { this.ores.delete(key); return; } this.count('menas', 1, ORE_XP[TOOLS.ores.get(id)] || 0); }
  check() {
    for (const [k, name, , a, n] of MEDALS) {
      if (this.got.has(k) || !(typeof a === 'function' ? a(this.g) : (this.stats[a] || 0) >= n)) continue;
      this.got.add(k);
      if (this.g.netLoading) continue;
      Sound.pop(); this.g.toast('🏅 Logro: ' + name); this.gain(XP_FOR.medalla);
    }
  }

  // ---------- Pociones ----------
  click() {
    const g = this.g, id = g.hotbar[g.slot], k = SURV12.potions && Object.keys(SURV12.potions).find((q) => SURV12.potions[q] === id), h = g.target;
    if (!k || (h && !g.player.sneaking && (BLOCKS[h.id].interact || g.bag.usable(h.id))) || g.targetCart || g.targetLift || (g.survival.on && g.survival.dead)) return false;
    if (this.held) return true;
    this.held = true;
    if (!g.survival.on && k !== 'prisa' && k !== 'vista') { g.toast('En creativo no te hace falta'); return true; }
    if (k === 'cura' && g.survival.hp >= SURVIVAL.max) { g.toast('Ya tienes toda la vida'); return true; }
    if (g.bag.on) g.bag.take(id, 1, g.slot);
    this.drink(k);
    return true;
  }
  drink(k) {
    const g = this.g, P = POTIONS[k];
    g.swingT = 1; Sound.eat();
    if (k === 'cura') { g.survival.hp = Math.min(SURVIVAL.max, g.survival.hp + 10); g.survival.draw(); g.herd.hearts({ pos: g.player.pos, def: { w: 1, h: 1.6 } }, 5); } else this.fx[k] = P.time;
    g.toast(P.name + ': ' + P.text); this.count('pociones');
  }

  // ---------- Cada fotograma (jugando) ----------
  update(dt) {
    const g = this.g, p = g.player;
    if (!g.mouse[2]) this.held = false;
    for (const k in this.fx) if (this.fx[k] > 0 && (this.fx[k] -= dt) <= 0) { this.fx[k] = 0; g.toast('Se ha pasado la ' + POTIONS[k].name.toLowerCase()); }
    p.haste = this.fx.prisa > 0 ? 1.35 : 1;
    // Lo que se recorre montado.
    const how = g.horses.on ? 'caballo' : g.glider.on ? 'ala' : g.balloons.busy ? 'globo' : null, zip = !!g.zips.on;
    if (how && this.last && this.last.how === how) { const d = Math.hypot(p.pos.x - this.last.x, p.pos.z - this.last.z); if (d < 3) this.stats[how] = (this.stats[how] || 0) + d; }
    this.last = how ? { how, x: p.pos.x, z: p.pos.z } : null;
    if (this.zip && !zip) this.count('tirolinas'); this.zip = zip;
    if ((this.t -= dt) > 0) return;
    this.t = 0.5; this.check(); this.draw();
  }
  // Ver en la oscuridad: la luz de la mano, muy grande y sin llevar nada (Game.updateThirdPerson).
  light(U, eye) { if (!(this.fx.vista > 0)) return; const k = Math.min(1, this.fx.vista / 4); U.uDynLight.value = Math.max(U.uDynLight.value, 60 * k); U.uDynPos.value.copy(eye); U.uDynTint.value.setRGB(0.82, 0.86, 1); }

  // La barra de experiencia (encima de la barra de bloques) y las pociones que duran.
  draw() {
    const on = this.g.survival.on, a = Progress.at(this.xp), box = $('xpBar'), fx = $('fxBar'), T = Object.keys(this.fx).filter((k) => this.fx[k] > 0).map((k) => POTIONS[k].label + ' ' + Math.floor(this.fx[k] / 60) + ':' + String(Math.floor(this.fx[k] % 60)).padStart(2, '0')).join('  ·  '), key = on + ',' + this.xp + ',' + this.points() + T;
    if (!box || key === this.shown) return;
    this.shown = key;
    box.classList.toggle('hidden', !on); box.firstElementChild.style.width = Math.round(a.xp / a.of * 100) + '%'; box.lastElementChild.textContent = a.l + (this.points() > 0 ? ' ▲' : '');
    fx.textContent = T; fx.classList.toggle('hidden', !T);
  }

  // ---------- Ventana ----------
  open() {
    const g = this.g;
    if (!g.world) return;
    document.exitPointerLock();
    const body = g.openDialog('Progreso y logros'), a = Progress.at(this.xp);
    if (g.survival.on) {
      const top = body.appendChild(el('div', 'guideBox')); top.appendChild(el('div', 'guideTop', 'Nivel ' + a.l + ' · faltan ' + (a.of - a.xp) + ' de experiencia para el siguiente'));
      top.appendChild(el('b', '', this.points() > 0 ? 'Tienes ' + this.points() + (this.points() === 1 ? ' punto' : ' puntos') + ' para mejorar' : 'Mejoras'));
      for (const k in UPGRADES) {
        const U = UPGRADES[k], n = this.up[k], r = top.appendChild(el('div', 'upRow')), t = r.appendChild(el('div', 'upText'));
        t.appendChild(el('b', '', U.name + ' ' + '★'.repeat(n) + '☆'.repeat(U.max - n))); t.appendChild(el('p', '', n < U.max ? (n ? 'Ahora: ' + U.text(n) + '. ' : '') + 'Siguiente: ' + U.text(n + 1) + '.' : U.text(n) + '.'));
        const b = r.appendChild(el('button', 'mc-btn small', n >= U.max ? 'Al máximo' : 'Mejorar')); b.dataset.up = k; b.disabled = n >= U.max || this.points() < 1; b.onclick = () => { if (this.upgrade(k)) this.open(); };
      }
      top.appendChild(el('p', 'guideNext', 'Dan experiencia: menas, monstruos, pesca, cosechas, crías, encargos, sitios y logros.'));
    }
    body.appendChild(el('p', 'dlgLabel', 'Logros: ' + this.got.size + ' de ' + MEDALS.length));
    const grid = body.appendChild(el('div', 'medals'));
    for (const [k, name, how, s, n] of MEDALS) { const ok = this.got.has(k), c = grid.appendChild(el('div', 'medal' + (ok ? ' won' : ''))); c.appendChild(el('span', 'medalIcon', ok ? '🏅' : '·')); c.appendChild(el('b', '', name)); c.appendChild(el('p', '', how + (!ok && n > 1 ? ' (' + Math.floor(this.stats[s] || 0) + ' de ' + n + ')' : ''))); }
    const row = body.appendChild(el('div', 'row'));
    row.appendChild(el('button', 'mc-btn', 'Retos de construcción')).onclick = () => g.works.open();
    row.appendChild(el('button', 'mc-btn', 'Cerrar')).onclick = () => { g.closeDialog(); g.lock(); };
  }
  // xp: lo que el anfitrión le cuenta a un invitado.
  remote(ev) { if (ev.to === this.g.net.id && XP_FOR[ev.k] && this.g.survival.on) this.count(ev.k); }
}
