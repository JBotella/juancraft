'use strict';

// =====================================================================
//  Caballos: domarlos, montarlos, ensillarlos, llamarlos y atarlos.
//  - Son animales más (mobs.js, tipo 'horse'). Lo suyo va en m.h: { tame, own (de quién es: '*', el anfitrión; si no, el nombre del
//    invitado), name, saddle, bags, no (número: las alforjas son el cofre -no), tie: [x, y, z] del poste, stay: [x, z] donde se
//    quedó, by (quién lo monta: su número en la red), fed, blows }. Se guarda con el animal.
//  - Lo mueve el ordenador de quien lo monta (drive); a los demás les llega con la posición del jugador (net.js: ho y hy).
//  - Un caballo no muere: herido, el salvaje huye y el tuyo se va y vuelve al rato (world.stable: { o, left }).
//  - Los invitados piden las cosas con 'hq' y el anfitrión contesta con 'ha'.
// =====================================================================

const HORSE = {
  trot: 8.5, gallop: 13, bare: 7.5, back: 2.5, swim: 3.5,   // bloques por segundo (bare: en survival, sin silla)
  turn: 3.6, jump: 2.35, grav: 26, half: 0.45, tall: 2.35,
  seat: 0.78,                 // de los cascos a los pies de quien va montado
  food: /^(Montón de manzanas|Cesto de manzanas|Zanahoria|Montón de zanahorias)$/,
  trust: 0.4, meals: 4,       // probabilidad de domarlo con cada comida, y comidas con las que es seguro
  blows: 6, heal: 600,        // golpes que aguanta el tuyo y segundos que tarda en volver
  near: 40, tieR: 3, stayR: 10, reach: 6,
  post: /^(Valla|Cerca|Poste|Farola|Barandilla|Portón de valla)/,
  names: ['Lucero', 'Canela', 'Trueno', 'Azabache', 'Nieve', 'Rayo', 'Bruma', 'Sultán', 'Perla', 'Tornado', 'Brisa', 'Moro', 'Estrella', 'Capitán', 'Galán', 'Niebla'],
};

MOB_MODELS.horse = function (p) {
  const [c, mane, sock] = p([[[122, 74, 44], [34, 26, 24], [34, 26, 24]], [[158, 92, 50], [170, 104, 58], [236, 230, 220]], [[46, 40, 42], [28, 24, 26], [46, 40, 42]], [[232, 228, 220], [208, 202, 194], [200, 194, 186]], [[214, 176, 112], [244, 234, 208], [238, 230, 214]], [[146, 146, 150], [82, 82, 88], [96, 96, 100]], [[232, 228, 220], [96, 60, 38], [232, 228, 220]]]);
  const muz = c.map((v) => Math.max(20, v * 0.72)), black = [18, 16, 18], white = [246, 244, 240], spot = c[0] === 232 && mane[0] === 96 ? [[-0.352, 0.95, -0.3, -0.342, 1.4, 0.2], [0.342, 1, -0.05, 0.352, 1.42, 0.5], [-0.3, 1.48, 0.1, 0.342, 1.488, 0.6]] : [], blaze = p(3) === 0 ? [[-0.05, 0.5, -0.892, 0.05, 0.84, -0.872, white]] : [];
  return {
    body: { at: [0, 0, 0], b: [[-0.34, 0.84, -0.7, 0.34, 1.48, 0.72, c], [-0.29, 0.78, -0.5, 0.29, 0.86, 0.5, c], [-0.29, 0.95, 0.7, 0.29, 1.44, 0.8, c], [-0.28, 0.95, -0.78, 0.28, 1.42, -0.68, c], ...spot.map((q) => [...q, mane])] },
    head: { at: [0, 1.3, -0.66], b: [[-0.17, -0.12, -0.24, 0.17, 0.32, 0.14, c], [-0.15, 0.2, -0.38, 0.15, 0.62, -0.02, c], [-0.16, 0.48, -0.66, 0.16, 0.86, -0.12, c], [-0.13, 0.46, -0.88, 0.13, 0.78, -0.6, c], [-0.14, 0.44, -1, 0.14, 0.72, -0.84, muz],
      [-0.05, 0.1, 0.12, 0.05, 0.52, 0.2, mane], [-0.05, 0.4, -0.04, 0.05, 0.9, 0.06, mane], [-0.05, 0.84, -0.4, 0.05, 0.93, 0, mane], [-0.15, 0.84, -0.22, -0.06, 1.04, -0.14, c], [0.06, 0.84, -0.22, 0.15, 1.04, -0.14, c],
      [-0.17, 0.64, -0.56, -0.155, 0.74, -0.44, black], [0.155, 0.64, -0.56, 0.17, 0.74, -0.44, black], [-0.11, 0.56, -1.01, -0.05, 0.63, -0.98, black], [0.05, 0.56, -1.01, 0.11, 0.63, -0.98, black], ...blaze] },
    legs: [[-0.22, -0.54], [0.22, -0.54], [-0.22, 0.58], [0.22, 0.58]].map(([x, z]) => ({ at: [x, 0.9, z], b: [[-0.11, -0.4, -0.13, 0.11, 0.06, 0.13, c], [-0.085, -0.78, -0.09, 0.085, -0.38, 0.09, sock], [-0.105, -0.9, -0.12, 0.105, -0.76, 0.11, black]] })),
    tail: { at: [0, 1.4, 0.78], b: [[-0.06, -0.2, 0, 0.06, 0.04, 0.12, mane], [-0.08, -0.82, 0.04, 0.08, -0.16, 0.18, mane]] },
    graze: 1.25, pace: 0.36,
  };
};
const HORSE_GEAR = {
  saddle: [[-0.365, 1.02, -0.24, 0.365, 1.5, 0.34, [168, 44, 48]], [-0.37, 1.02, -0.24, 0.37, 1.07, 0.34, [226, 186, 84]], [-0.25, 1.49, -0.2, 0.25, 1.56, 0.3, [112, 66, 36]], [-0.2, 1.55, -0.22, 0.2, 1.65, -0.13, [92, 52, 28]], [-0.22, 1.55, 0.22, 0.22, 1.68, 0.31, [92, 52, 28]], [-0.42, 0.72, -0.08, -0.37, 1.1, 0.02, [92, 52, 28]], [0.37, 0.72, -0.08, 0.42, 1.1, 0.02, [92, 52, 28]], [-0.45, 0.64, -0.12, -0.35, 0.72, 0.06, [170, 174, 182]], [0.35, 0.64, -0.12, 0.45, 0.72, 0.06, [170, 174, 182]]],
  bags: [[-0.54, 0.98, 0.36, -0.35, 1.36, 0.68, [146, 98, 54]], [0.35, 0.98, 0.36, 0.54, 1.36, 0.68, [146, 98, 54]], [-0.55, 1.24, 0.35, -0.34, 1.38, 0.69, [112, 70, 38]], [0.34, 1.24, 0.35, 0.55, 1.38, 0.69, [112, 70, 38]], [-0.35, 1.48, 0.46, 0.35, 1.51, 0.58, [112, 70, 38]], [-0.56, 1.16, 0.49, -0.53, 1.26, 0.55, [226, 186, 84]], [0.53, 1.16, 0.49, 0.56, 1.26, 0.55, [226, 186, 84]]],
};

class Horses {
  constructor(game) { this.g = game; this.on = null; this.t = 0; this.held = false; game.mobs.horses = this; }

  // ---------- Quién es quién ----------
  me() { const n = this.g.net; return { id: n.id || 0, own: n.isClient ? n.myName : '*', pos: this.g.player.pos }; }
  static fresh() { return { tame: 0, own: '', name: '', saddle: 0, bags: 0, no: 0, fed: 0, blows: 0 }; }
  static load(m, o) {
    m.h = Horses.fresh();
    if (!o || typeof o !== 'object') return;
    for (const k of ['tame', 'saddle', 'bags', 'no', 'fed']) if (Number.isInteger(o[k]) && o[k] >= 0) m.h[k] = o[k];
    if (typeof o.own === 'string') m.h.own = o.own.slice(0, 40);
    if (typeof o.name === 'string') m.h.name = o.name.slice(0, 16);
    if (Array.isArray(o.tie) && o.tie.length === 3 && o.tie.every(Number.isInteger)) m.h.tie = o.tie;
    if (Array.isArray(o.stay) && o.stay.length === 2 && o.stay.every(Number.isFinite)) m.h.stay = o.stay;
  }
  static pack(h) { return { tame: h.tame, own: h.own, name: h.name, saddle: h.saddle, bags: h.bags, no: h.no, fed: h.fed, tie: h.tie || undefined, stay: h.stay || undefined }; }
  // Lo que se manda de cada uno a los invitados, y lo que hacen con ello.
  static wire(m) { const h = m.h; return [h.tame | h.saddle << 1 | h.bags << 2 | (h.tie ? 8 : 0), h.name, h.own, h.by === undefined ? -1 : h.by, h.no]; }
  static unwire(m, a) {
    if (!m.h) m.h = Horses.fresh();
    if (!Array.isArray(a)) return;
    const h = m.h; h.tame = a[0] & 1; h.saddle = a[0] >> 1 & 1; h.bags = a[0] >> 2 & 1; h.tie = a[0] & 8 ? [0, 0, 0] : null; h.name = a[1]; h.own = a[2]; h.by = a[3] < 0 ? undefined : a[3]; h.no = a[4];
  }
  // Lo deprisa que es cada uno (de 0,9 a 1,15): sale de su aspecto.
  static pace(m) { return 0.9 + ((m.variant * 37) % 100) / 400; }
  label(m) { return m.h.name || 'Caballo'; }
  mine() { const o = this.me().own; return this.g.mobs.list.filter((m) => m.type === 'horse' && m.h && m.h.tame && m.h.own === o); }

  // ---------- Mundos ----------
  // Manadas en llanuras y sabanas (o, si no hay, en cualquier pradera).
  spawn(w, seed) {
    const g = this.g, rnd = mulberry32((seed || 1) ^ 0x40a5e), want = Math.round(w.sx * w.sz / 65536 * 3 * CONFIG.mobs.density);
    let n = 0;
    for (const good of [[BIOME.PLAINS, BIOME.SAVANNA], [BIOME.PLAINS, BIOME.SAVANNA, BIOME.FOREST, BIOME.BIRCH, BIOME.CHERRY, BIOME.TAIGA]]) for (let t = 0; t < 400 && n < want; t++) {
      const x = 8 + ((rnd() * (w.sx - 16)) | 0), z = 8 + ((rnd() * (w.sz - 16)) | 0), look = (rnd() * 65536) | 0;
      if (!good.includes(w.biomeAt(x, z)) || !this.meadow(w, x, z)) continue;
      n++;
      for (let i = 0, k = 3 + ((rnd() * 3) | 0); i < k; i++) {
        const a = x + ((rnd() * 9 - 4) | 0), b = z + ((rnd() * 9 - 4) | 0);
        if (this.meadow(w, a, b)) Horses.load(g.mobs.add('horse', a + 0.5, w.heightMap[b * w.sx + a] + 1.02, b + 0.5, rnd() * 6.28, i ? (rnd() * 65536) | 0 : look));
      }
      if (n >= 1 && good.length > 2) break;
    }
  }
  meadow(w, x, z) { if (!w.inBounds(x, 1, z)) return false; const y = w.heightMap[z * w.sx + x], id = w.get(x, y, z); return (id === B.GRASS || !!BLOCKS[id].grassLike) && !BLOCKS[w.get(x, y + 1, z)].liquid && !BLOCKS[w.get(x, y + 1, z)].solid; }
  reset() { this.on = null; this.held = false; }

  // ---------- Clic derecho ----------
  click() {
    const g = this.g, m = g.targetMob, item = g.hotbar[g.slot], h = g.target;
    if (this.held) return true;
    if (g.survival.on && g.survival.dead) return false;
    // Montado, en una valla: lo ata.
    if (this.on && h && HORSE.post.test(BLOCKS[h.id].name) && !g.player.sneaking) { this.held = true; const q = this.on.m; this.leave(); this.ask('tie', q, [h.x, h.y, h.z]); return true; }
    if (!m || m.type !== 'horse' || !m.h || m.baby > 0) return false;
    const H = m.h, name = item > 0 ? BLOCKS[item].name : '', food = HORSE.food.test(name);
    if (H.tame && food && !g.player.sneaking) return false;   // (cría: farm.js)
    this.held = true; g.swingT = 1;
    if (H.tame && g.player.sneaking) { this.dialog(m); return true; }
    if (!H.tame) {
      if (food) this.pay('feed', m, item);
      else if (g.survival.on) g.toast('Es salvaje: dale manzanas o zanahorias hasta que confíe en ti');
      else { this.ask('wild', m); this.mount(m); }
      return true;
    }
    if (item === SURV12.saddle && !H.saddle) { this.pay('saddle', m, item); return true; }
    if (item === SURV12.bags && !H.bags) { this.pay('bags', m, item); return true; }
    this.mount(m);
    return true;
  }
  // Pide algo que cuesta una cosa de la mano (si el anfitrión dice que no, vuelve).
  pay(a, m, item) { const g = this.g; if (g.guestBlocked('build')) return; if (g.bag.on && !g.bag.take(item, 1, g.slot)) return; this.ask(a, m, item); }
  ask(a, m, v) {
    const g = this.g;
    if (g.net.isClient) { g.net.queue({ t: 'hq', a, i: m ? m.rid : -1, v }); return; }
    this.answer(this.act(this.me(), a, m, v));
  }
  answer(r) {
    const g = this.g;
    if (!r) return;
    if (r.say) g.toast(r.say);
    if (g.bag.on) for (const id of r.back || []) if (g.bag.add(id, 1)) g.bag.full();
    if (r.guide === 'caballo') g.prog.count('domados');
    if (r.guide && g.survival.on) Guide.mark(r.guide, g.bag);
    if (r.snd === 'eat') Sound.eat(); else if (r.snd) Sound.animal('horse', 0.8);
  }

  // Lo que decide el anfitrión. who: { id, own, pos }. Devuelve { say, back: [lo que se devuelve], guide, snd }.
  act(who, a, m, v) {
    const g = this.g, H = m && m.h, no = (say, back) => ({ say, back: back ? [back] : [] });
    if (a === 'call') return this.call(who);
    if (!m || !H || !g.mobs.list.includes(m)) return no('Se ha ido', ['feed', 'saddle', 'bags'].includes(a) ? v : 0);
    if (Math.hypot(who.pos.x - m.pos.x, who.pos.z - m.pos.z) > 14) return no('Está muy lejos', ['feed', 'saddle', 'bags'].includes(a) ? v : 0);
    if (a === 'feed') {
      if (H.tame || !HORSE.food.test(BLOCKS[v] ? BLOCKS[v].name : '')) return no('No quiere más', v);
      H.fed++; m.panic = 0; g.herd.hearts(m, 2);
      if (Math.random() >= HORSE.trust && H.fed < HORSE.meals) return { say: H.fed > 1 ? 'Ya casi se fía de ti' : 'Le ha gustado: dale más', snd: 'eat' };
      this.tame(m, who.own);
      return { say: 'Ya es tuyo: se llama ' + H.name + '. Clic derecho para montar; agachado, sus cosas', guide: 'caballo', snd: 'horse' };
    }
    if (a === 'wild') { if (H.tame || g.survival.on) return null; this.tame(m, who.own); return null; }
    if (!H.tame) return no('Es salvaje');
    if (a === 'tie') {
      if (H.by !== undefined && H.by !== who.id) return no('Lo está montando otro');
      if (!Array.isArray(v) || !v.every(Number.isInteger) || !g.world.inBounds(...v) || !HORSE.post.test(BLOCKS[g.world.get(...v)].name) || Math.hypot(v[0] - m.pos.x, v[2] - m.pos.z) > 9) return no('Ahí no se puede atar');
      H.tie = v; H.stay = null; m.call = null; Sound.block('place', 'wood');
      return { say: this.label(m) + ' queda atado' };
    }
    if (a === 'untie') { H.tie = null; H.stay = [m.pos.x, m.pos.z]; return { say: this.label(m) + ' está suelto' }; }
    if (H.own !== who.own) return no('Este caballo es de otro', ['saddle', 'bags'].includes(a) ? v : 0);
    if (a === 'saddle' || a === 'bags') { if (H[a] || v !== SURV12[a]) return no('Ya lleva', v); H[a] = 1; this.dress(m); return { say: a === 'saddle' ? 'Ensillado: ya puede galopar' : 'Alforjas puestas: agachado y clic derecho para abrirlas' }; }
    if (a === 'unsaddle') { if (!H.saddle) return null; H.saddle = 0; this.dress(m); return { back: [SURV12.saddle] }; }
    if (a === 'unbag') { if (!H.bags) return null; if (g.bag.chestAt(-H.no).some(Boolean)) return no('Vacía antes las alforjas'); H.bags = 0; this.dress(m); return { back: [SURV12.bags] }; }
    if (a === 'name') { H.name = String(v || '').replace(/[<>]/g, '').trim().slice(0, 16) || H.name; return { say: 'Ahora se llama ' + H.name }; }
    if (a === 'free') { if (H.saddle || H.bags) return no('Quítale antes la silla y las alforjas'); m.h = Horses.fresh(); return { say: 'Lo has dejado libre' }; }
    return null;
  }
  tame(m, own) {
    const g = this.g, H = m.h, used = new Set(g.mobs.list.map((q) => q.h && q.h.name)), free = HORSE.names.filter((n) => !used.has(n)), l = free.length ? free : HORSE.names;
    H.tame = 1; H.own = own; H.name = l[(Math.random() * l.length) | 0]; H.stay = [m.pos.x, m.pos.z]; m.tame = true;
    H.no = 1 + Math.max(0, ...g.mobs.list.map((q) => (q.h ? q.h.no : 0)), ...(g.world.stable || []).map((s) => (s.o.hs ? s.o.hs.no : 0)));
    g.world.chests.delete(-H.no);
    g.herd.hearts(m, 6);
  }

  // Silbar: viene el último que montaste (o el más cercano). Si está lejos, aparece cerca, donde no lo veas llegar de la nada.
  whistle() { const g = this.g; if (this.on || !g.world || !g.mobs.enabled) return; Sound.whistle(0.5); this.ask('call', null); }
  call(who) {
    const g = this.g, l = g.mobs.list.filter((m) => m.type === 'horse' && m.h.tame && m.h.own === who.own && m.h.by === undefined && !(m.baby > 0));
    if (!l.length) { const s = (g.world.stable || []).find((q) => q.o.hs && q.o.hs.own === who.own); return { say: s ? s.o.hs.name + ' se está curando: vuelve en ' + Math.max(1, Math.ceil(s.left / 60)) + ' min' : 'No tienes ningún caballo' }; }
    const far = (m) => Math.hypot(m.pos.x - who.pos.x, m.pos.z - who.pos.z), m = l.sort((a, b) => (b.h.last || 0) - (a.h.last || 0) || far(a) - far(b))[0];
    if (far(m) > HORSE.near && !this.drop(m, who.pos, 14, 24)) return { say: this.label(m) + ' no encuentra cómo llegar hasta aquí' };
    m.h.tie = null; m.h.stay = null; m.panic = 0; m.call = { id: who.id, t: 0 };
    return { say: 'Viene ' + this.label(m), snd: 'horse' };
  }
  // Lo pone en un sitio a cielo abierto entre a y b bloques de p.
  drop(m, p, a, b) {
    const g = this.g, w = g.world;
    for (let t = 0; t < 80; t++) {
      const r = Math.random() * 6.28, d = a + Math.random() * (b - a), x = Math.floor(p.x + Math.cos(r) * d), z = Math.floor(p.z + Math.sin(r) * d);
      if (!w.inBounds(x, 1, z)) continue;
      const y = w.heightMap[z * w.sx + x] + 1;
      if (Math.abs(y - p.y) > 9 || BLOCKS[w.get(x, y, z)].liquid || g.mobs.collides(w, m, x + 0.5, y + 0.02, z + 0.5)) continue;
      m.pos.set(x + 0.5, y + 0.02, z + 0.5); m.vel.set(0, 0, 0);
      return true;
    }
    return false;
  }
  // Adónde va por su cuenta: a quien lo llama, a su poste, o cerca de donde lo dejaste (farm.js: lure). null: a lo suyo.
  pull(m) {
    const H = m.h, g = this.g;
    if (!H || !H.tame) return null;
    if (m.call) {
      const p = m.call.id === (g.net.id || 0) ? g.player.pos : (g.net.avatars.get(m.call.id) || {}).target;
      if (!p) { m.call = null; return null; }
      return { x: p.x, z: p.z, stop: 2.6 };
    }
    const q = H.tie ? [H.tie[0] + 0.5, H.tie[2] + 0.5, HORSE.tieR] : H.stay ? [H.stay[0], H.stay[1], HORSE.stayR] : null;
    return q && Math.hypot(q[0] - m.pos.x, q[1] - m.pos.z) > q[2] ? { x: q[0], z: q[1], stop: q[2] * 0.6 } : null;
  }

  // Un golpe (mobs.js: hit). El tuyo, a los HORSE.blows, se va a curarse y vuelve.
  struck(m) {
    const H = m.h, g = this.g;
    if (!H) return;
    m.panic = H.tame ? 2 : 9;
    if (!H.tame || H.by !== undefined || (H.blows = (H.blows || 0) + 1) < HORSE.blows) { H.calm = 30; return; }
    const o = g.mobs.serialize()[g.mobs.list.indexOf(m)];
    (g.world.stable || (g.world.stable = [])).push({ o, left: HORSE.heal });
    if (g.targetMob === m) g.targetMob = null;
    g.mobs.remove(m);
    g.toast(H.name + ' se ha ido herido. Volverá en unos ' + HORSE.heal / 60 + ' minutos');
  }

  // ---------- Montar ----------
  mount(m) {
    const g = this.g, H = m.h, p = g.player;
    if (this.on || g.mounted || g.boats.busy || g.carts.riding || g.sleigh.on || g.siege.on) { g.toast('Bájate antes de donde vas'); return false; }
    if (H.by !== undefined) { g.toast('Lo está montando otro'); return false; }
    const b = { def: { w: HORSE.half * 2, h: HORSE.tall }, pos: m.pos.clone(), vel: new THREE.Vector3(), onGround: true };
    if (g.mobs.collides(g.world, b, b.pos.x, b.pos.y, b.pos.z)) { b.pos.y += 0.05; if (g.mobs.collides(g.world, b, b.pos.x, b.pos.y, b.pos.z)) { g.toast('Aquí no cabes montado: hace falta más sitio'); return false; } }
    g.seat = null; p.flying = false; g.breaking = null; g.showCrack(null);
    this.on = { m, b, yaw: m.yaw, v: 0, t: 0, step: 0 };
    p.yaw = m.yaw; H.by = g.net.id || 0;
    this.seat();
    if (!this.told) { this.told = true; g.toast(this.label(m) + ': W avanzar, mira hacia donde quieras ir, ' + (H.saddle || !g.survival.on ? 'Q o dos toques de W para galopar, ' : '') + 'Espacio saltar, Mayús bajarte'); }
    return true;
  }
  seat() {
    const q = this.on, p = this.g.player;
    q.m.pos.copy(q.b.pos); q.m.yaw = q.yaw;
    p.pos.set(q.b.pos.x, q.b.pos.y + HORSE.seat, q.b.pos.z); p.vel.set(0, 0, 0); p.onGround = false; p.flying = p.sneaking = p.inWater = p.inLava = false;
  }
  // Cada fotograma, en vez de mover al jugador (Game.frame).
  drive(dt, ctl) {
    const q = this.on, g = this.g, w = g.world, p = g.player, b = q.b;
    q.t += dt;
    if (!g.mobs.list.includes(q.m)) { const o = g.net.isClient && g.mobs.byRid(q.m.rid); if (o) q.m = o; else { this.leave(); return; } }
    const m = q.m, H = m.h;
    if (g.net.isClient && q.t > 2.5 && H.by !== undefined && H.by !== g.net.id) { this.leave(); g.toast('Se ha subido otro antes'); return; }
    // (Si algo ha llevado al jugador a otro sitio, el caballo va detrás.)
    if (Math.hypot(p.pos.x - b.pos.x, p.pos.y - b.pos.y - HORSE.seat, p.pos.z - b.pos.z) > 3) { b.pos.set(p.pos.x, p.pos.y, p.pos.z); b.vel.set(0, 0, 0); }
    if (ctl.sneak && q.t > 0.4) { this.leave(); return; }
    const fast = H.saddle || !g.survival.on, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    p.sprinting = !!ctl.sprint && !!ctl.forward && !!fast;
    p.yaw += ((ctl.left ? 1 : 0) - (ctl.right ? 1 : 0)) * 1.9 * dt;
    if (ctl.forward || ctl.back || Math.abs(wrap(p.yaw - q.yaw)) > 1.2) { const d = wrap(p.yaw - q.yaw), k = HORSE.turn * dt; q.yaw += Math.max(-k, Math.min(k, d)); }
    const feet = BLOCKS[w.get(Math.floor(b.pos.x), Math.floor(b.pos.y + 0.7), Math.floor(b.pos.z))], wet = !!feet.liquid;
    const top = (p.sprinting ? HORSE.gallop : fast ? HORSE.trot : HORSE.bare) * Horses.pace(m) * (this.boost || 1), want = ctl.forward ? (wet ? HORSE.swim : top) : ctl.back ? -HORSE.back : 0;
    q.v += (want - q.v) * (1 - Math.exp(-dt * (want > q.v ? 1.8 : 3.5)));
    if (Math.abs(q.v) < 0.05 && !want) q.v = 0;
    if (wet) b.vel.y = Math.min(b.vel.y + 30 * dt, 2.2); else b.vel.y -= HORSE.grav * dt;
    if (ctl.jump && b.onGround) { b.vel.y = Math.sqrt(2 * HORSE.grav * HORSE.jump); b.onGround = false; }
    const vx = -Math.sin(q.yaw) * q.v, vz = -Math.cos(q.yaw) * q.v, ground = b.onGround, x0 = b.pos.x, z0 = b.pos.z;
    b.vel.x = vx; b.vel.z = vz;
    const blocked = g.mobs.move(w, b, vx * dt, b.vel.y * dt, vz * dt);
    // Un escalón de hasta un bloque lo sube sin saltar.
    if (blocked && (ground || wet) && Math.abs(q.v) > 0.3) {
      const k = Math.max(0.12, Math.abs(q.v) * dt) / Math.abs(q.v);
      for (const h of [0.26, 0.51, 0.76, 1.01]) if (!g.mobs.collides(w, b, b.pos.x, b.pos.y + h, b.pos.z) && !g.mobs.collides(w, b, b.pos.x + vx * k, b.pos.y + h, b.pos.z + vz * k)) { b.pos.set(b.pos.x + vx * k, b.pos.y + h, b.pos.z + vz * k); b.vel.y = 0; b.onGround = true; q.lift = (q.lift || 0) - h; break; }
    }
    if (dt > 0) { const went = Math.hypot(b.pos.x - x0, b.pos.z - z0) / dt; if (went < Math.abs(q.v) * 0.4) q.v = Math.sign(q.v) * went; }
    if (b.pos.y < -20) { this.leave(); return; }
    m.onGround = b.onGround; H.last = Date.now();
    // Los cascos.
    q.step += Math.abs(q.v) * dt;
    if (q.step > (p.sprinting ? 2.6 : 1.7) && b.onGround) { q.step = 0; Sound.block('step', soundMaterial(BLOCKS[w.get(Math.floor(b.pos.x), Math.floor(b.pos.y - 0.1), Math.floor(b.pos.z))]) || 'grass'); }
    const spr = p.sprinting; this.seat(); p.sprinting = spr;
    q.lift = Math.min(0, (q.lift || 0) + dt * 6); p.stepOffset = q.lift;
  }
  leave() {
    const q = this.on, g = this.g, p = g.player, w = g.world;
    if (!q) return;
    this.on = null; p.stepOffset = 0; p.sprinting = false;
    const b = q.b.pos, H = q.m.h, a = q.yaw;
    if (H) { H.by = undefined; H.stay = [b.x, b.z]; }
    q.m.pos.copy(b); q.m.vel.set(0, 0, 0); q.m.state = 'idle'; q.m.timer = 4;
    if (q.m.follow) q.m.follow = new NetFollow();
    const fit = (x, y, z) => !p.collides(w, x - PLAYER_HALF, y, z - PLAYER_HALF, x + PLAYER_HALF, y + PLAYER_HEIGHT, z + PLAYER_HALF);
    for (const [s, u] of [[1, 0], [-1, 0], [0, 1.4], [0, -1.6]]) for (const y of [0.02, 1.02]) { const x = b.x + Math.cos(a) * s * 1.05 + Math.sin(a) * u, z = b.z - Math.sin(a) * s * 1.05 + Math.cos(a) * u; if (fit(x, b.y + y, z)) { p.pos.set(x, b.y + y, z); p.vel.set(0, 0, 0); return; } }
    p.pos.set(b.x, b.y + 0.05, b.z); p.vel.set(0, 0, 0);
  }

  // ¿Lo lleva alguien? Entonces va donde su jinete (en vez de moverse solo): true.
  steer(m) {
    if (this.on && this.on.m === m) return true;
    if (!m.h || m.h.by === undefined || m.h.by === this.g.net.id) return false;
    const a = this.g.net.avatars.get(m.h.by);
    if (!a || !a.seen || a.ho === undefined) return false;
    const d = Math.atan2(Math.sin((a.hy || 0) - m.yaw), Math.cos((a.hy || 0) - m.yaw));
    m.pos.set(a.pos.x, a.pos.y - HORSE.seat, a.pos.z); m.yaw += d * 0.25;
    return true;
  }
  // Lo que ha de saber el dibujo de un caballo montado: a qué velocidad va.
  gait(m, dt) { const o = m.was || (m.was = m.pos.clone()), v = dt > 0 ? Math.hypot(m.pos.x - o.x, m.pos.z - o.z) / dt : 0; o.copy(m.pos); m.pace = (m.pace || 0) + (Math.min(16, v) - (m.pace || 0)) * Math.min(1, dt * 10); return m.pace; }

  // La silla y las alforjas, sobre el cuerpo.
  dress(m) {
    if (!m.mesh || !m.h) return;
    const key = m.h.saddle + 2 * m.h.bags;
    if (m.gear && m.gear.parent === m.torso && m.gearKey === key) return;
    if (m.gear) { m.gear.parent && m.gear.parent.remove(m.gear); m.gear = null; }
    m.gearKey = key;
    if (!key) { m.gear = new THREE.Group(); m.torso.add(m.gear); return; }
    const G = Horses.geo || (Horses.geo = {});
    m.gear = new THREE.Mesh(G[key] || (G[key] = MobModels.geometry([...(m.h.saddle ? HORSE_GEAR.saddle : []), ...(m.h.bags ? HORSE_GEAR.bags : [])])), m.mats[0]);
    m.torso.add(m.gear);
  }

  update(dt) {
    const g = this.g;
    if (!g.mouse[2]) this.held = false;
    if ((this.t -= dt) > 0) return;
    this.t = 0.5;
    if (!g.world) return;
    for (const m of g.mobs.list) if (m.type === 'horse') { if (!m.h) m.h = Horses.fresh(); this.dress(m); }
    if (g.net.isClient) return;
    // Los que montan los invitados.
    const riders = new Map();
    for (const [id, a] of g.net.avatars) if (a.seen && a.ho !== undefined) { const m = g.mobs.byUid(a.ho); if (m && m.h && m.h.tame && (m.h.by === undefined || m.h.by === id) && !(this.on && this.on.m === m)) { m.h.by = id; m.h.tie = null; m.call = null; m.h.last = Date.now(); riders.set(m, id); } }
    for (const m of g.mobs.list) {
      if (m.type !== 'horse') continue;
      const H = m.h;
      if (this.on && this.on.m === m) { H.by = g.net.id || 0; H.tie = null; m.call = null; } else if (H.by !== undefined && !riders.has(m)) { H.by = undefined; H.stay = [m.pos.x, m.pos.z]; }
      if (H.calm > 0 && (H.calm -= 0.5) <= 0) H.blows = 0;
      if (H.tie && !HORSE.post.test(BLOCKS[g.world.get(...H.tie)].name)) { H.tie = null; H.stay = [m.pos.x, m.pos.z]; }   // (han quitado el poste)
      if (m.call) {
        const q = this.pull(m), d = q ? Math.hypot(q.x - m.pos.x, q.z - m.pos.z) : 0;
        m.call && (m.call.t += 0.5);
        if (d < 3.4) { m.call = null; H.stay = [m.pos.x, m.pos.z]; } else if (m.call.t > 12) { this.drop(m, new THREE.Vector3(q.x, m.call.id === (g.net.id || 0) ? g.player.pos.y : m.pos.y, q.z), 3, 8); m.call = null; H.stay = [m.pos.x, m.pos.z]; }
      }
    }
    // Los que se estaban curando.
    const S = g.world.stable;
    if (S && S.length) for (const s of S.slice()) if ((s.left -= 0.5) <= 0) {
      S.splice(S.indexOf(s), 1);
      const m = g.mobs.add('horse', s.o.x, s.o.y, s.o.z, s.o.yaw, s.o.v); Horses.load(m, s.o.hs); m.tame = true;
      if (g.mobs.collides(g.world, m, m.pos.x, m.pos.y, m.pos.z)) this.drop(m, m.pos.clone(), 1, 10);
      m.h.stay = [m.pos.x, m.pos.z];
      g.toast(m.h.name + ' ha vuelto, ya curado');
    }
  }
  static cleanStable(l) { return Array.isArray(l) ? l.filter((s) => s && s.o && s.o.t === 'horse' && [s.o.x, s.o.y, s.o.z, s.left].every(Number.isFinite)) : []; }

  // ---------- Ventana ----------
  dialog(m) {
    const g = this.g, H = m.h, mine = H.own === this.me().own;
    g.mouse[2] = false; this.held = false; document.exitPointerLock();
    const body = g.openDialog(this.label(m)), close = () => { g.closeDialog(); g.lock(); };
    body.appendChild(el('p', 'dlgText', (mine ? 'Es tuyo.' : 'Es de ' + (H.own === '*' ? 'quien ha abierto la partida' : H.own) + ': lo puedes montar.') + ' Velocidad: ' + Math.round(HORSE.gallop * Horses.pace(m) * 3.6) + ' km/h al galope' + (g.survival.on && !H.saddle ? ' (con silla)' : '') + '.'));
    if (mine) {
      const row = body.appendChild(el('div', 'row')), i = row.appendChild(el('input', 'mc-input')); i.id = 'horseName'; i.maxLength = 16; i.value = H.name;
      row.appendChild(el('button', 'mc-btn', 'Cambiar nombre')).onclick = () => { const v = i.value; close(); this.ask('name', m, v); };
    }
    const row = body.appendChild(el('div', 'row')), b = (t, f) => { row.appendChild(el('button', 'mc-btn', t)).onclick = () => { close(); f(); }; };
    b('Montar', () => this.mount(m));
    if (H.bags && g.survival.on) row.appendChild(el('button', 'mc-btn', 'Abrir alforjas')).onclick = () => { g.closeDialog(); g.bag.show('mano', -H.no); $('bagTitle').textContent = 'Alforjas de ' + this.label(m); };
    if (H.tie) b('Desatar', () => this.ask('untie', m)); else { const t = this.postNear(m); if (t) b('Atar al poste', () => this.ask('tie', m, t)); }
    if (mine && H.saddle) b('Quitar la silla', () => this.ask('unsaddle', m));
    if (mine && H.bags) b('Quitar las alforjas', () => this.ask('unbag', m));
    if (mine) b('Dejar libre', () => this.ask('free', m));
    b('Cerrar', () => {});
    body.appendChild(el('p', 'dlgNote', 'Para llamarlo, silba con ' + Keys.name('whistle') + '. Montado, clic derecho en una valla lo ata.'));
  }
  postNear(m) {
    const w = this.g.world, X = Math.floor(m.pos.x), Y = Math.floor(m.pos.y), Z = Math.floor(m.pos.z);
    let best = null, d = 1e9;
    for (let a = -5; a <= 5; a++) for (let b = -1; b <= 2; b++) for (let c = -5; c <= 5; c++) { const q = a * a + b * b + c * c; if (q < d && w.inBounds(X + a, Y + b, Z + c) && HORSE.post.test(BLOCKS[w.get(X + a, Y + b, Z + c)].name)) { d = q; best = [X + a, Y + b, Z + c]; } }
    return best;
  }

  // ---------- Red ----------
  // hq: un invitado pide algo; ha: lo que contesta el anfitrión.
  remote(ev) {
    const g = this.g;
    if (!g.world) return;
    if (ev.t === 'hq' && g.net.isHost) {
      const a = g.net.avatars.get(ev.from), r = a && this.act({ id: ev.from, own: g.net.names.get(ev.from) || '?', pos: a.target }, ev.a, ev.i >= 0 ? g.mobs.byUid(ev.i) : null, ev.v);
      if (r) g.net.queue(Object.assign({ t: 'ha', to: ev.from }, r));
    } else if (ev.t === 'ha' && ev.to === g.net.id) this.answer({ say: typeof ev.say === 'string' ? ev.say : '', back: Array.isArray(ev.back) ? ev.back.filter((id) => BLOCKS[id]) : [], guide: ev.guide, snd: ev.snd });
  }

  // ---------- Mapa ----------
  draw(c, toScreen) {
    for (const m of this.mine()) {
      const [x, y] = toScreen(m.pos.x, m.pos.z);
      c.fillStyle = '#e0a860'; c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 5, 0, Math.PI * 2); c.fill(); c.stroke();
      c.font = 'bold 15px "VT323", monospace'; c.textAlign = 'center'; c.lineWidth = 3; c.strokeText(this.label(m), x, y + 18); c.fillStyle = '#ffe2b8'; c.fillText(this.label(m), x, y + 18);
    }
  }
}
