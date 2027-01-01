'use strict';

// =====================================================================
//  Inventario del modo survival: 36 huecos (los 9 primeros son la barra) de hasta 99, qué suelta cada bloque, lo que
//  gasta colocar, y los cofres. Solo actúa en los mundos en survival (survival.js); los precios, en crafting.js.
//  La cuenta se lleva en tres sitios, y por ellos pasa todo lo que hace el jugador:
//  - break: romper a mano. - place: colocar a mano. - tool: rellenar, vaciar, pegar, deshacer... (Game.toolBulk).
//  Los cofres (world.chests: celda -> 27 huecos) los lleva el anfitrión: los invitados le piden meter y sacar.
// =====================================================================

const BAG = { size: 36, bar: 9, max: 99, chest: 27, shear: 240, blows: { cow: 4, pig: 4, sheep: 3, chicken: 2, fish: 1, tropicalFish: 1 }, meat: { cow: 3, pig: 3, sheep: 2, chicken: 1, fish: 1, tropicalFish: 1 } };
// Herramientas: qué material rompe antes cada una, cuánto (por materiales: madera, piedra, hierro, diamante), cuántos bloques
// aguantan y cuánto más se tarda sin la suya. ores: el pico que pide cada mena, como mínimo.
const TOOLS = {
  mats: ['madera', 'piedra', 'hierro', 'diamante'], speed: [1, 1.4, 2, 3], uses: [60, 130, 350, 1500], bare: { pico: 2.5, hacha: 1.8, pala: 1.5 },
  by: { stone: 'pico', metal: 'pico', wood: 'hacha', grass: 'pala', sand: 'pala', gravel: 'pala', snow: 'pala' },
  what: { pico: 'la piedra y el metal', hacha: 'la madera', pala: 'la tierra, la arena y la nieve' },
  ores: new Map([[B.COAL_ORE, 0], [SURV12.copperOre, 1], [B.IRON_ORE, 1], [B.GOLD_ORE, 2], [SURV12.diamondOre, 2]]),
  // La herramienta de un bloque, o null (plantas, hojas, cristal, tela...: a mano se rompen igual).
  kindFor(id) { const d = BLOCKS[id]; return d.plant || d.shape === 'cross' || /^(Hojas|Seto)/.test(d.name) ? null : this.by[soundMaterial(d)] || null; },
  // Cuánto aguanta y de qué es (las armaduras lo dicen ellas).
  life(id) { const T = BLOCKS[id].tool; return T.uses || this.uses[T.tier]; },
  mat(id) { const T = BLOCKS[id].tool; return T.mat || this.mats[T.tier]; },
  worn(id, w) { const T = BLOCKS[id].tool; return T && Number.isInteger(w) && w > 0 ? Math.min(w, this.life(id) - 1) : 0; },
  left(s) { return this.life(s.id) - (s.w || 0); },
};
let chestIds = null;
const isChest = (id) => { if (!chestIds) { chestIds = new Set(); BLOCKS.forEach((d, i) => { if (d && /^Cofre( con herrajes)?$/.test(d.name)) chestIds.add(i); }); } return chestIds.has(id); };

class Bag {
  constructor(game) { this.g = game; this.slots = new Array(BAG.size).fill(null); this.watch = null; this.shorn = new Map(); this.sel = null; this.chest = null; this.popAt = null; }
  get on() { return this.g.survival.on; }

  // ---------- Contar, meter y sacar ----------
  static clean(l, n) {
    const out = new Array(n).fill(null);
    if (Array.isArray(l)) for (let i = 0; i < n; i++) { const s = l[i]; if (Array.isArray(s) && Number.isInteger(s[0]) && s[0] > 0 && BLOCKS[s[0]] && Number.isInteger(s[1]) && s[1] > 0) out[i] = Bag.heap(itemOf(s[0]), Math.min(Bag.max(itemOf(s[0])), s[1]), s[2]); }
    return out;
  }
  static pack(l) { return l.map((s) => (s ? (s.w ? [s.id, s.n, s.w] : [s.id, s.n]) : 0)); }
  // Un montón. w: lo gastada que está, si es una herramienta (que van de una en una).
  static heap(id, n, w) { const k = TOOLS.worn(id, w); return k ? { id, n, w: k } : { id, n }; }
  static max(id) { return BLOCKS[id].tool ? 1 : BAG.max; }
  load(l) { this.slots = Bag.clean(l, BAG.size); this.sel = null; this.shorn.clear(); this.quiet = true; this.changed(); this.quiet = false; }
  save() { return Bag.pack(this.slots); }

  count(id) { let n = 0; for (const s of this.slots) if (s && s.id === id) n += s.n; return n; }

  // Mete n en la lista l (los montones empezados, y luego los huecos). Devuelve los que no caben.
  static put(l, id, n, at = -1, w = 0) {
    const max = Bag.max(id);
    const seat = (i) => { const s = l[i]; if (n <= 0 || (s && s.id !== id)) return; const k = Math.min(n, max - (s ? s.n : 0)); if (k <= 0) return; if (s) s.n += k; else l[i] = Bag.heap(id, k, w); n -= k; };
    if (at >= 0) seat(at);
    for (let i = 0; i < l.length; i++) if (l[i]) seat(i);
    for (let i = 0; i < l.length; i++) if (!l[i]) seat(i);
    return n;
  }
  add(id, n = 1, w = 0) { const left = Bag.put(this.slots, itemOf(id), n, -1, w); this.changed(); return left; }
  // Saca n (de la barra el último). Devuelve los que ha sacado.
  take(id, n = 1, first = -1) {
    let left = n;
    const from = (i) => { const s = this.slots[i]; if (!s || s.id !== id || left <= 0) return; const k = Math.min(left, s.n); s.n -= k; left -= k; if (!s.n) this.slots[i] = null; };
    if (first >= 0) from(first);
    for (let i = BAG.size - 1; i >= 0; i--) from(i);
    this.changed();
    return n - left;
  }
  // ¿Caben todos? list: [[id, n], ...].
  fits(list) { const l = this.slots.map((s) => s && { ...s }); return list.every(([id, n]) => Bag.put(l, id, n) === 0); }

  changed() {
    const g = this.g;
    if (!this.on) return;
    for (let i = 0; i < BAG.bar; i++) g.hotbar[i] = this.slots[i] ? this.slots[i].id : 0;
    g.updateHotbar();
    const n = Guide.done.size;
    Guide.look(this, this.quiet);
    if (this.open) { if (n !== Guide.done.size && this.guideBox) { this.guideBox.innerHTML = ''; Guide.panel(this.guideBox); } this.refresh(); }
  }
  say(t) { setTimeout(() => this.g.toast(t), 0); }   // (después de lo que diga la herramienta)

  // ---------- Herramientas ----------
  hand() { const s = this.slots[this.g.slot]; return s && BLOCKS[s.id].tool ? s : null; }
  // Por cuánto se multiplica lo que cuesta romper id con lo que se lleva en la mano.
  slow(id) {
    const k = this.on && TOOLS.kindFor(id), s = k && this.hand();
    return !k ? 1 : s && BLOCKS[s.id].tool.kind === k ? 1 / TOOLS.speed[BLOCKS[s.id].tool.tier] : TOOLS.bare[k];
  }
  // ¿Pide un pico mejor que el de la mano? (y lo dice)
  hard(id) {
    const need = this.on ? TOOLS.ores.get(id) : undefined, s = this.hand(), good = (q) => q && BLOCKS[q.id].tool && BLOCKS[q.id].tool.kind === 'pico' && BLOCKS[q.id].tool.tier >= need;
    if (need === undefined || good(s)) return false;
    const have = this.slots.find(good);
    this.g.toast(have ? 'Para la ' + BLOCKS[id].name.toLowerCase() + ', ponte en la mano el ' + BLOCKS[have.id].name.toLowerCase() : 'La ' + BLOCKS[id].name.toLowerCase() + ' pide un pico de ' + TOOLS.mats[need] + (need < 3 ? ' o mejor' : ''));
    this.g.mouse[0] = false;
    return true;
  }
  // Un bloque roto con la herramienta de la mano, si era la suya. (used: la azada, al labrar.)
  wear(id) { const s = this.hand(); if (s && BLOCKS[s.id].tool.kind === TOOLS.kindFor(id)) this.used(); }
  used() {
    const s = this.on && this.hand();
    if (!s || Math.random() < this.g.prog.spare) return;
    s.w = (s.w || 0) + 1;
    const left = TOOLS.left(s), name = BLOCKS[s.id].name;
    if (left <= 0) { this.slots[this.g.slot] = null; Sound.block('break', 'wood'); this.say('Se te ha roto: ' + name); }
    else if (left === Math.ceil(TOOLS.life(s.id) / 10)) this.say(name + ': le quedan ' + left + ' usos. Se repara en un yunque');
    this.changed();
  }
  // ---------- La armadura puesta (this.armor: un montón o null) y las monedas (this.coins) ----------
  // Se pone la del hueco i; la que llevaba, a ese hueco.
  wearArmor(i) {
    const s = this.slots[i];
    if (s && s.id === SURV12.helmet) return this.g.lights.wear(i);
    if (!s || !BLOCKS[s.id].tool || BLOCKS[s.id].tool.kind !== 'armadura') return false;
    this.slots[i] = this.armor || null; this.armor = s; Sound.block('place', BLOCKS[s.id].tool.tier ? 'metal' : 'cloth');
    this.g.toast(BLOCKS[s.id].name + ' puesta: quita el ' + Math.round(BLOCKS[s.id].tool.cut * 100) + ' % del daño de los golpes'); Guide.mark('armadura', this); this.changed(); this.g.survival.key = null; this.g.survival.draw();
    return true;
  }
  strip() { const s = this.armor; if (!s) return; if (!this.fits([[s.id, 1]])) { this.full(); return; } this.armor = null; this.add(s.id, 1, s.w); this.g.survival.key = null; this.g.survival.draw(); }
  get cut() { return this.armor ? BLOCKS[this.armor.id].tool.cut : 0; }
  scratch() {
    const s = this.armor;
    if (!s) return;
    s.w = (s.w || 0) + 1;
    if (TOOLS.left(s) <= 0) { this.armor = null; Sound.block('break', 'metal'); this.say('Se te ha roto: ' + BLOCKS[s.id].name); this.g.survival.key = null; } else if (TOOLS.left(s) === Math.ceil(TOOLS.life(s.id) / 10)) this.say(BLOCKS[s.id].name + ' muy gastada. Se repara en un yunque');
    if (this.open) this.refresh();
  }
  earn(n) { this.coins = Math.max(0, (this.coins || 0) + n); if (this.open) this.refresh(); }

  // Lo que cuesta dejarla como nueva: uno de su material si está a medias; si no, dos. (Las armaduras, hasta cinco.)
  repairCost(s) { const f = s.w / TOOLS.life(s.id), k = BLOCKS[s.id].tool.kind; return [TOOLS.mat(s.id), k === 'armadura' ? Math.ceil(f * 5) : f > 0.5 && k !== 'pala' && k !== 'azada' ? 2 : 1]; }
  repair(i) {
    const s = i < 0 ? this.armor : this.slots[i];
    if (!s || !s.w) return false;
    const [m, n] = this.repairCost(s);
    if (Craft.have(this, m) < n) { this.g.toast('Te falta ' + CRAFT_MATS[m].name.toLowerCase()); return false; }
    Craft.pay(this, m, n); delete s.w; Sound.block('place', 'metal'); this.changed(); this.g.toast(BLOCKS[s.id].name + ': como nuevo');
    return true;
  }
  // La rayita de lo que le queda a una herramienta gastada.
  static bar(e, s) { e.style.display = s && s.w ? 'block' : 'none'; if (s && s.w) { const f = TOOLS.left(s) / TOOLS.life(s.id); e.style.width = Math.max(6, Math.round(f * 84)) + '%'; e.style.background = f > 0.5 ? '#5fd35f' : f > 0.2 ? '#e8c040' : '#e05040'; } }

  // ---------- Qué suelta cada bloque ----------
  // sure: sin azar (para las herramientas de construcción).
  static drops(id, sure) {
    const d = BLOCKS[id];
    if (!d || id === B.AIR || d.liquid || id === B.FIRE || id === B.TNT_LIT || id === B.BEDROCK) return [];
    if (Bag.parts().has(id)) return [];
    if (BLOCKS[id].farm) return Farm.drops(id, sure);
    if (id === B.GRASS) return [[B.DIRT, 1]];
    if (id === B.COAL_ORE) return [[SURV12.coal, 2]];
    if (id === SURV12.diamondOre) return [[SURV12.diamond, 1]];
    const out = [[itemOf(id), 1]];
    if (!sure && d.plant) out.push(...Farm.grass(id));
    if (!sure && /^Hojas/.test(d.name)) { if (Bag.apples(id) && Math.random() < 0.06) out.push([Bag.named('Montón de manzanas'), 1]); const s = Bag.sapling(id); if (s && Math.random() < 0.08) out.push([s, 1]); }
    return out;
  }
  // El brote del árbol de unas hojas (0: ninguno, como los setos).
  static sapling(id) {
    if (!Bag.sprouts) { Bag.sprouts = new Map([[B.LEAVES, B.SAPLING]]); for (const k in SAPLINGS10) if (WOOD[k]) Bag.sprouts.set(WOOD[k].leaves, SAPLINGS10[k]); }
    return Bag.sprouts.get(id) || 0;
  }
  // Manzanas, solo el roble y el roble oscuro.
  static apples(id) { const s = Bag.sapling(id); return s === B.SAPLING || (s > 0 && s === SAPLINGS10.darkOak); }
  // Ha caído entero un árbol que has talado (treefall.js), con esas hojas: 1 o 2 brotes suyos y, a veces, manzanas (los robles).
  felled(leaves) {
    if (!this.on || leaves.length < 8) return;
    const n = new Map(), got = [];
    for (const [, , , id] of leaves) { const s = Bag.sapling(id); if (s) n.set(s, (n.get(s) || 0) + 1); }
    if (!n.size) return;
    const give = [[[...n].sort((a, b) => b[1] - a[1])[0][0], 1 + (Math.random() < 0.5 ? 1 : 0)]];
    if (leaves.some((l) => Bag.apples(l[3])) && Math.random() < 0.3) give.push([Bag.named('Montón de manzanas'), 1]);
    for (const [id, k] of give) { const left = this.add(id, k); if (left < k) got.push('+' + (k - left) + ' ' + BLOCKS[id].name); }
    this.g.toast(got.length ? got.join('  ·  ') : 'El árbol ha soltado brotes, pero no te caben');
  }
  static named(n) { const c = Bag.names || (Bag.names = new Map()); if (!c.has(n)) c.set(n, BLOCKS.findIndex((d) => d && d.name === n)); return c.get(n) < 0 ? -1 : itemOf(c.get(n)); }

  // Cuántos objetos vale una celda con el bloque id: 0 si es la otra mitad de una pieza de varios (puerta, cama...).
  static weight(id) {
    const d = BLOCKS[id];
    if (id === B.AIR || d.liquid || d.ghost || (d.door && d.door.upper) || (d.bed && d.bed.head)) return 0;
    if (!Bag.tops) { Bag.tops = new Set(); BLOCKS.forEach((q, i) => { if (q && q.tallUpper) Bag.tops.add(q.tallUpper); if (q && q.tallLower) Bag.tops.add(i + q.tallLower); }); }
    return Bag.tops.has(id) || Bag.parts().has(id) ? 0 : 1;
  }
  // Las piezas de varias celdas que son todas del mismo objeto y no se quitan enteras (relojes de torre, miradores, postes de
  // catenaria): solo una de ellas lo devuelve. Aquí, las demás.
  static parts() {
    if (Bag.others) return Bag.others;
    Bag.others = new Set();
    BLOCKS.forEach((d, i) => {
      if (!d || !d.kit || itemOf(i) !== i || CRAFT_KITS[d.name] === undefined || !/^(Reloj de torre|Mirador .*: |Poste de catenaria)/.test(d.name)) return;
      for (let f = 0; f < 4; f++) {
        let c = [];
        try { c = d.kit.cells(60, 60, 60, f, null).map((q) => q[3]).filter((k) => itemOf(k) === i); } catch (e) { /* nada */ }
        const one = c.find((k) => c.indexOf(k) === c.lastIndexOf(k)) || c[0];
        for (const k of c) if (k !== one) { Bag.others.add(k); if (BLOCKS[k].lightSwap) Bag.others.add(BLOCKS[k].lightSwap); }
      }
    });
    return Bag.others;
  }
  // Piezas de muchas celdas: cuestan una por celda y con las herramientas no se recuperan (a mano, sí: enteras).
  static whole(id) { const d = BLOCKS[id]; return !!(d.big || d.sculpt || d.trackKit || d.siege || d.bigPainting); }

  // ---------- A mano ----------
  break(fn) {
    if (!this.on) return fn();
    const g = this.g, w = g.world;
    if (g.targetMob && g.targetMob.monster) { g.monsters.punch(g.targetMob); return undefined; }
    if (g.targetLift || g.targetCart) {
      const L = g.targetLift, c = g.targetCart, list = L ? g.lifts.list : g.carts.list, n = list.length, give = [];
      if (!g.player.sneaking) return fn();
      give.push([L ? BLOCKS.findIndex((d) => d && d.liftItem === (L.size === 2 ? 2 : 3)) : Bag.cartItem(c), 1]);
      if (c && c.cargo) give.push([itemOf(c.cargo), 1]);
      if (c && c.load) for (const id of c.load) give.push([itemOf(id), 1]);
      if (!this.fits(give)) return this.full();
      fn();
      if (list.length < n || g.net.isClient) for (const [id, k] of give) if (id > 0) this.add(id, k);
      return undefined;
    }
    if (g.targetMob) { const m = g.targetMob; if (g.player.sneaking) { g.mobs.hit(m, g.lastDir); g.swingT = 1; } else fn(); this.strike(m); return undefined; }
    const h = g.target;
    if (!h) return fn();
    if (BLOCKS[h.id].farm) { g.farm.pull(h); return undefined; }
    const key = g.cellKey(h.x, h.y, h.z), old = w.get(h.x, h.y, h.z);
    if (isChest(old) && this.chestAt(key).some(Boolean)) { g.toast('Vacía antes el cofre'); return undefined; }
    const main = BLOCKS[old].ghost ? siegeMainOf(w.getFn, h.x, h.y, h.z) : null, give = Bag.drops(main ? w.get(...main) : old);
    if (this.hard(old)) return undefined;
    if (TOOLS.ores.has(old) && this.hand() && BLOCKS[this.hand().id].tool.double) for (const q of give) q[1] *= 2;   // (el pico del minero)
    if (!this.fits(give)) return this.full();
    fn();
    if (w.get(h.x, h.y, h.z) !== old) { this.wear(old); if (TOOLS.ores.has(old)) g.prog.ore(key, old); for (const [id, n] of give) this.add(id, n); this.popAt = { id: itemOf(old), x: h.x, y: h.y, z: h.z, t: performance.now() }; }
    return undefined;
  }
  full() { this.g.toast('No te cabe: haz sitio en el inventario'); this.g.mouse[0] = false; }

  static cartItem(c) {
    const kind = c.rail ? Object.keys(TRAIN).find((k) => TRAIN[k] === c.rail) : c.cannon ? 'cannon' : c.big ? 'big' : c.loco ? 'loco' : true;
    return BLOCKS.findIndex((d) => d && d.cartItem === kind);
  }

  // Coloca (o lo que haga el clic derecho). placing lo pone Game.placeBlock al pasar de los clics que no colocan nada.
  place(fn) {
    if (!this.on) return fn();
    const g = this.g, w = g.world, slot = g.slot, it = g.hotbar[slot], def = BLOCKS[it], carts = g.carts.list.length, lifts = g.lifts.list.length, c = g.targetCart, load = c ? (c.cargo ? 1 : 0) + (c.load ? c.load.length : 0) : 0;
    if (c && (g.keys.ControlLeft || g.keys.ControlRight) && g.net.isClient) { g.toast('En survival, las vagonetas las carga el anfitrión'); return undefined; }
    this.watch = []; this.placing = false;
    let ops;
    try { fn(); } finally { ops = this.watch; this.watch = null; }
    if (!it) return undefined;
    let n = 0;
    if (def.cartItem || def.liftItem) { if (g.carts.list.length > carts || g.lifts.list.length > lifts) n = 1; else if (g.net.isClient && g.swingT === 1 && g.target && !c && !g.targetLift) { n = 1; this.asked = { id: it, t: performance.now() }; } }
    else if (c) n = (c.cargo ? 1 : 0) + (c.load ? c.load.length : 0) > load ? 1 : 0;
    else if (def.spawnMob) n = this.placing ? 1 : 0;
    else if (def.liquidKind !== 'water' && !def.paint && !def.scraper) {   // (el agua es un cubo: no se gasta)
      const seen = new Set();
      let same = 0, other = 0;
      for (const op of ops) for (let k = 0; k < op.idx.length; k++) {
        const i = op.idx[k], now = w.data[i], was = op.old[k];
        if (seen.has(i) || now === B.AIR || (BLOCKS[now].liquid && !def.liquid) || itemOf(now) === itemOf(was)) continue;
        seen.add(i);
        if (itemOf(now) === it) same++; else other++;
      }
      n = same ? (g.sym && g.buildMode ? same : 1) : this.placing && other ? 1 : 0;
    }
    if (n) this.take(it, n, slot);
    return undefined;
  }
  // El anfitrión ha dicho que no a la vagoneta o al ascensor: vuelve a la mano.
  refund() { if (this.asked && performance.now() - this.asked.t < 2500) this.add(this.asked.id, 1); this.asked = null; }

  // Pintar n caras: devuelve false si no hay para todas.
  paint(id, n) {
    if (!this.on || n <= 0) return true;
    if (this.count(id) < n) { this.say('Te faltan ' + (n - this.count(id)) + ' de ' + BLOCKS[id].name); return false; }
    this.take(id, n, this.g.slot);
    return true;
  }

  // Algo se ha quedado sin apoyo y se cae (Game.processTick, en el anfitrión): para quien esté cerca.
  popped(id, x, y, z) {
    if (!this.on || Bag.whole(id) || BLOCKS[id].door || BLOCKS[id].bed || !Bag.weight(id)) return;
    const g = this.g, L = this.popAt, item = itemOf(id), now = performance.now();
    // (Las piezas de dos bloques, al romper una mitad: la otra no cuenta.)
    if (L && now - L.t < 1500 && L.id === item && L.x === x && L.z === z && Math.abs(L.y - y) < 3) return;
    this.popAt = { id: item, x, y, z, t: now };
    const far = (p) => Math.hypot(p.x - x, p.y - y, p.z - z);
    let best = g.survival.dead ? 12 : Math.min(12, far(g.player.pos)), who = 0;
    for (const [k, a] of g.net.avatars || []) if (a.seen && far(a.target) < best) { best = far(a.target); who = k; }
    if (who) g.net.queue({ t: 'cr', to: who, id: item, n: 1 }); else if (best < 12) for (const [i, n] of Bag.drops(id)) this.add(i, n);
  }

  // Botón central: lo que se mira, si lo llevas.
  pick(id) {
    const g = this.g, i = this.slots.findIndex((s) => s && s.id === id);
    if (i < 0) { g.toast('No llevas ' + BLOCKS[id].name); return; }
    if (i < BAG.bar) { g.selectSlot(i); return; }
    [this.slots[g.slot], this.slots[i]] = [this.slots[i], this.slots[g.slot]];
    this.changed(); g.showBlockName(BLOCKS[id].name);
  }

  // ---------- Animales ----------
  // Esquilar: lana, cada pocos minutos.
  shear(m) {
    if (m.baby > 0) { this.g.toast('Es un cordero: aún no tiene lana'); return; }
    const k = m.rid === undefined ? m.uid : m.rid, now = this.g.ticker.time;
    if (this.shorn.get(k) > now) { this.g.toast('Aún no le ha crecido la lana'); return; }
    const wool = Bag.named('Lana blanca'), n = 2 + Math.floor(Math.random() * 2);
    if (!this.fits([[wool, n]])) { this.full(); return; }
    this.shorn.set(k, now + BAG.shear); this.add(wool, n); Sound.pop(); this.g.swingT = 1; this.g.toast('+' + n + ' ' + BLOCKS[wool].name);
  }
  // Un golpe a un animal: al último, se queda en carne.
  strike(m) {
    const g = this.g, need = BAG.blows[m.type];
    if (!need || !g.mobs.list.includes(m)) return;
    m.blows = (m.blows || 0) + (BLOCKS[g.hotbar[g.slot]].weapon ? 3 : BLOCKS[g.hotbar[g.slot]].tool ? 2 : 1);
    if (m.blows < need) return;
    const small = m.baby > 0, give = small ? [] : [[m.type === 'fish' ? SURV12.fish : m.type === 'tropicalFish' ? SURV12.fish2 : SURV12.meat, BAG.meat[m.type]]];   // (las crías no dan nada)
    if (small) g.toast('Era una cría: no da nada'); else if (m.type === 'sheep') give.push([Bag.named('Lana blanca'), 1]);
    if (small) { /* nada */ } else if (m.type === 'cow') give.push([SURV12.hide, 1 + Math.floor(Math.random() * 2)]); else if (m.type === 'pig' || m.type === 'sheep') give.push([SURV12.hide, 1]);
    for (const [id, n] of give) this.add(id, n);
    if (!small) g.toast(give.map(([id, n]) => '+' + n + ' ' + BLOCKS[id].name).join('  ·  '));
    if (g.net.isClient) g.net.queue({ t: 'kill', i: m.rid }); else g.mobs.remove(m);
    g.targetMob = null;
  }

  // ---------- Herramientas de construcción ----------
  // cells: Map celda -> bloque nuevo. Devuelve { need, gain } o null (y dice por qué) si no se puede pagar.
  plan(cells) {
    const w = this.g.world, pick = Math.max(-1, ...this.slots.map((s) => (s && BLOCKS[s.id].tool && BLOCKS[s.id].tool.kind === 'pico' ? BLOCKS[s.id].tool.tier : -1))), sum = new Map(), add = (id, n) => sum.set(id, (sum.get(id) || 0) + n);
    for (const [i, id] of cells) {
      const old = w.data[i];
      if (old === id) continue;
      if (BLOCKS[id].farm && BLOCKS[id].farm.stage) { this.say('Los cultivos hay que sembrarlos y esperar a que crezcan'); return null; }
      if (itemOf(old) === itemOf(id) && !BLOCKS[id].liquid) continue;
      if (isChest(old) && this.chestAt(i).some(Boolean)) { this.say('Hay un cofre con cosas: vacíalo antes'); return null; }
      if (TOOLS.ores.get(old) > pick) { this.say('Hay ' + BLOCKS[old].name.toLowerCase() + ': lleva un pico de ' + TOOLS.mats[TOOLS.ores.get(old)] + ' o mejor'); return null; }
      if (id !== B.AIR && !BLOCKS[id].liquid) { const k = Bag.whole(id) ? 1 : Bag.weight(id); if (k) add(itemOf(id), -k); }
      if (BLOCKS[id].liquidKind === 'lava') add(itemOf(id), -1);
      if (BLOCKS[id].liquidKind === 'water' && !BLOCKS[old].liquid && !this.count(itemOf(id))) { this.say('Te falta ' + BLOCKS[id].name); return null; }
      if (!Bag.whole(old) && Bag.weight(old)) for (const [k, n] of Bag.drops(old, true)) add(k, n);
    }
    const need = [...sum].filter(([, n]) => n < 0).map(([id, n]) => [id, -n]), gain = [...sum].filter(([, n]) => n > 0), lack = need.map(([id, n]) => [id, n - this.count(id)]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
    if (lack.length) { this.say('Te faltan ' + lack.slice(0, 3).map(([id, n]) => n + ' de ' + BLOCKS[id].name).join(', ') + (lack.length > 3 ? ' y ' + (lack.length - 3) + ' cosas más' : '')); return null; }
    if (!this.fits(gain)) { this.say('No te cabe todo lo que saldría: hazlo por partes o vacía el inventario'); return null; }
    return { need, gain };
  }
  settle({ need, gain }) { for (const [id, n] of need) this.take(id, n); for (const [id, n] of gain) this.add(id, n); }

  // ---------- Cofres ----------
  chestAt(key) { return this.g.world.chests.get(key) || new Array(BAG.chest).fill(null); }
  static loadChests(l) { const m = new Map(); if (Array.isArray(l)) for (const q of l) if (Array.isArray(q) && Number.isInteger(q[0])) m.set(q[0], Bag.clean(q[1], BAG.chest)); return m; }
  static packChests(m) { return [...m].filter(([, s]) => s.some(Boolean)).map(([k, s]) => [k, Bag.pack(s)]); }

  // Meter (put) o sacar (get) n de id en el cofre key. Lo hace el anfitrión; devuelve los que sobran o los que ha sacado.
  // w: lo gastada que está la herramienta que se mete; la que se saca lo deja en this.outW.
  chestDo(op, key, id, n, at, wear = 0) {
    const g = this.g, w = g.world;
    if (key >= 0 && (!w.data[key] || !isChest(w.data[key]))) return op === 'put' ? n : 0;
    const l = this.chestAt(key);
    let r = 0;
    this.outW = 0;
    if (op === 'put') r = Bag.put(l, id, n, at, wear);
    else { const s = l[at]; if (s && s.id === id) { r = Math.min(n, s.n); this.outW = s.w || 0; s.n -= r; if (!s.n) l[at] = null; } }
    w.chests.set(key, l);
    if (g.net.active) g.net.queue({ t: 'cs', l: [[key, Bag.pack(l)]] });
    if (this.open && this.chest === key) this.refresh();
    return r;
  }
  toChest(i, n, at = -1) {
    const s = this.slots[i], g = this.g;
    if (!s) return;
    const id = s.id, wear = s.w || 0, k = this.takeSlot(i, n);
    if (g.net.isClient) g.net.queue({ t: 'ca', a: 'put', k: this.chest, id, n: k, i: at, w: wear });
    else { const left = this.chestDo('put', this.chest, id, k, at, wear); if (left) this.add(id, left, wear); }
    this.changed();
  }
  fromChest(i, n) {
    const s = this.chestAt(this.chest)[i], g = this.g;
    if (!s) return;
    const id = s.id;
    let k = Math.min(n, s.n);
    while (k > 0 && !this.fits([[id, k]])) k--;
    if (!k) { this.full(); return; }
    if (g.net.isClient) g.net.queue({ t: 'ca', a: 'get', k: this.chest, id, n: k, i }); else { const n2 = this.chestDo('get', this.chest, id, k, i); this.add(id, n2, this.outW); }
  }
  takeSlot(i, n) { const s = this.slots[i], k = Math.min(n, s.n); s.n -= k; if (!s.n) this.slots[i] = null; return k; }

  // Lo que llega por la red. ca: un invitado pide; cr: el anfitrión da; cs: contenido de cofres; me / me? / yo: lo que lleva un invitado.
  remote(ev, from) {
    const g = this.g, w = g.world, ok = (id, n) => Number.isInteger(id) && id > 0 && !!BLOCKS[id] && Number.isInteger(n) && n > 0 && n <= BAG.max;
    if (!w) return;
    if (ev.t === 'ca' && g.net.isHost && this.on && ok(ev.id, ev.n) && Number.isInteger(ev.k)) {
      const r = this.chestDo(ev.a === 'put' ? 'put' : 'get', ev.k, ev.id, ev.n, Number.isInteger(ev.i) && ev.i >= 0 && ev.i < BAG.chest ? ev.i : -1, ev.w);
      if (r) g.net.queue({ t: 'cr', to: from, id: ev.id, n: r, w: ev.a === 'put' ? ev.w : this.outW });
    } else if (ev.t === 'cr' && ev.to === g.net.id && ok(ev.id, ev.n)) { const left = this.add(ev.id, ev.n, ev.w); if (left && this.chest !== null) g.net.queue({ t: 'ca', a: 'put', k: this.chest, id: ev.id, n: left, i: -1, w: ev.w }); }
    else if (ev.t === 'cs' && g.net.isClient) { for (const [k, l] of Bag.loadChests(ev.l)) w.chests.set(k, l); if (this.open) this.refresh(); }
    else if (ev.t === 'me' && g.net.isHost && ev.s && JSON.stringify(ev.s).length < 20000) { const n = g.net.names.get(from); if (n) (w.guests || (w.guests = {}))[n] = ev.s; }
    else if (ev.t === 'me?' && g.net.isHost) g.net.queue({ t: 'yo', to: from, s: (w.guests || {})[g.net.names.get(from)] || null, c: Bag.packChests(w.chests) });
    else if (ev.t === 'yo' && ev.to === g.net.id && this.waiting) { this.waiting = false; for (const [k, l] of Bag.loadChests(ev.c)) w.chests.set(k, l); if (this.on) { const s = ev.s || {}, bed = this.g.survival.bed; g.survival.start(true, s); if (!g.survival.bed) g.survival.bed = bed; } }
    else if (ev.t === 'kill' && g.net.isHost && this.on) { const m = g.mobs.byUid(ev.i); if (m && BAG.blows[m.type]) g.mobs.remove(m); }
  }
  // El invitado cuenta al anfitrión lo que lleva (para encontrarlo al volver), cada pocos segundos si ha cambiado.
  tell(dt, now) {
    const g = this.g;
    if (!this.on || !g.net.isClient || !g.world || g.netLoading) return;
    this.tellT = (this.tellT || 0) - dt;
    if (this.tellT > 0 && !now) return;
    this.tellT = 3;
    if (this.waiting) { if (!now) g.net.queue({ t: 'me?' }); return; }
    const s = g.survival.save(), k = JSON.stringify(s);
    if (k !== this.told) { this.told = k; g.net.queue({ t: 'me', s }); }
  }

  // Lo que hay al empezar en la copia de un mundo ya hecho: un cofre con lo básico (o, si no hay sitio, encima).
  starter() {
    const g = this.g, w = g.world, p = g.player.pos, N = Bag.named, give = [[N('Mesa de trabajo'), 1], [SURV12.mason, 1], [N('Horno de leña'), 1], [N('Yunque'), 1], [SURV12.loom, 1], [N('Tablones de madera'), 99], [N('Tablones de madera'), 99], [N('Piedra'), 99], [N('Piedra'), 99], [N('Tierra'), 99],
      [N('Ladrillos'), 64], [N('Cristal'), 64], [SURV12.iron, 64], [SURV12.gold, 16], [SURV12.coal, 64], [SURV12.copper, 32], [N('Lana blanca'), 64], [N('Hogaza de pan'), 20], [N('Pico de hierro'), 1], [N('Hacha de hierro'), 1], [N('Pala de hierro'), 1]].filter(([id]) => id > 0);
    const X = Math.floor(p.x), Z = Math.floor(p.z);
    let Y = Math.floor(p.y + 0.01);
    while (Y > 1 && !BLOCKS[w.get(X, Y - 1, Z)].solid && !BLOCKS[w.get(X, Y - 1, Z)].liquid) Y--;   // (si se guardó volando: en el suelo de debajo)
    for (let r = 1; r < 6; r++) for (let dy = 0; dy > -4; dy--) for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) {
      if (Math.max(Math.abs(a), Math.abs(c)) !== r) continue;
      const x = X + a, y = Y + dy, z = Z + c;
      if (!w.inBounds(x, y, z) || w.get(x, y, z) !== B.AIR || w.get(x, y + 1, z) !== B.AIR || !opaqueAt(w.getFn, x, y - 1, z)) continue;
      g.setBlock(x, y, z, DECOR2.chest);
      const l = new Array(BAG.chest).fill(null);
      give.forEach(([id, n], i) => { l[i] = { id, n }; });
      w.chests.set(g.cellKey(x, y, z), l);
      this.say('Tienes un cofre con materiales básicos al lado, en el suelo');
      return [x, y, z];
    }
    for (const [id, n] of give) this.add(id, n);
    this.say('Llevas encima materiales básicos para empezar');
    return null;
  }
  // Al morir en difícil: se pierde lo que no va en la barra.
  lose() { this.coins = Math.ceil((this.coins || 0) / 2); for (let i = BAG.bar; i < BAG.size; i++) this.slots[i] = null; this.changed(); }

  // ---------- Ventana: inventario, cofre y taller ----------
  usable(id) { return isChest(id) || !!Craft.stationOf(id); }
  use(h) {
    if (isChest(h.id)) { this.show('mano', this.g.cellKey(h.x, h.y, h.z)); return true; }
    const st = Craft.stationOf(h.id);
    if (st) this.show(st, null);
    return !!st;
  }

  show(station, chest = null) {
    const g = this.g;
    g.inventoryOpen = true; this.open = true; this.station = station; this.chest = chest; this.sel = null; this.tab = station === 'horno' && g.hotbar[g.slot] === SURV12.meat ? 'Comida' : '';   // (con la carne en la mano, a cocinar)
    if (station !== 'mano') Guide.done.add(station);   // (usa uno que ya había: ese paso, hecho)
    g.mouse = [false, false, false]; g.keys = {};
    $('bagWin').classList.remove('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
    this.build();
  }
  hide() { this.open = false; this.chest = null; this.token = (this.token || 0) + 1; $('bagWin').classList.add('hidden'); }

  build() {
    const box = $('bagBody'), S = CRAFT_STATIONS[this.station];
    box.innerHTML = '';
    $('bagWin').firstElementChild.classList.toggle('onlyBag', this.chest !== null);
    $('bagTitle').textContent = this.chest !== null ? 'Cofre' : this.station === 'mano' ? 'Inventario' : S.name;
    const left = box.appendChild(el('div', 'bagLeft')), grid = (title, n, kind, from = 0) => {
      left.appendChild(el('div', 'bagLabel', title));
      const q = left.appendChild(el('div', 'bagGrid'));
      for (let i = from; i < from + n; i++) {
        const c = q.appendChild(el('button', 'bagSlot'));
        c.appendChild(el('img')); c.appendChild(el('span', 'bagN')); c.appendChild(el('span', 'bagW'));
        c.onclick = (e) => this.click(kind, i, e.shiftKey, false);
        c.oncontextmenu = (e) => { e.preventDefault(); this.click(kind, i, false, true); };
        this.cells[kind][i] = c;
      }
    };
    this.cells = { bag: [], chest: [], armor: [], helmet: [] };
    if (this.chest !== null) grid('Dentro del cofre', BAG.chest, 'chest');
    grid('Lo que llevas', BAG.size - BAG.bar, 'bag', BAG.bar);
    grid('La barra', BAG.bar, 'bag');
    if (this.chest === null) { grid('Armadura puesta', 1, 'armor'); const q = left.lastChild; this.armorNote = q.appendChild(el('span', 'armorNote')); grid('Casco', 1, 'helmet'); this.helmetNote = left.lastChild.appendChild(el('span', 'armorNote')); }
    const row = left.appendChild(el('div', 'row')), drop = row.appendChild(el('button', 'mc-btn small', 'Tirar lo elegido'));
    drop.id = 'bagDrop';
    drop.onclick = () => { if (!this.sel || this.sel[0] !== 'bag') { this.g.toast('Elige antes un montón de los que llevas'); return; } this.slots[this.sel[1]] = null; this.sel = null; this.changed(); };
    row.appendChild(el('button', 'mc-btn small', 'Cerrar')).onclick = () => this.g.closeInventory();
    this.fixBox = this.station === 'yunque' && this.chest === null ? left.appendChild(el('div', 'fixBox')) : null; this.fixKey = null;
    left.appendChild(el('p', 'dlgNote', this.chest !== null ? 'Clic: pasa el montón al otro lado. Clic derecho: solo la mitad.' : 'Clic en un montón y clic en otro hueco: lo mueve. Clic derecho en el hueco: solo la mitad. Mayús + clic: a la barra, o de vuelta.'));
    this.guideBox = null;
    if (this.chest === null) { this.guideBox = left.appendChild(el('div')); Guide.panel(this.guideBox); }
    if (this.chest === null) this.buildCraft(box.appendChild(el('div', 'bagRight')), S);
    this.refresh();
  }

  buildCraft(right, S) {
    const head = right.appendChild(el('div', 'bagHead')), sel = head.appendChild(el('select', 'mc-input')), q = head.appendChild(el('input', 'mc-input'));
    q.placeholder = 'Buscar…'; q.id = 'craftSearch';
    const tabs = Craft.tabs(this.station);
    if (tabs.length > 1) sel.appendChild(el('option', '', 'Todo')).value = '';
    for (const [t, l] of tabs) sel.appendChild(el('option', '', t + ' (' + l.length + ')')).value = t;
    sel.value = this.tab;
    const only = right.appendChild(el('label', 'nwCheck')), chk = only.appendChild(el('input'));
    chk.type = 'checkbox'; chk.checked = !!this.only; only.appendChild(document.createTextNode(' Solo lo que puedo hacer ahora'));
    this.info = right.appendChild(el('div', 'craftInfo', 'Pasa el ratón por una pieza para ver lo que cuesta.'));
    const grid = right.appendChild(el('div', 'craftGrid'));
    grid.id = 'craftGrid';
    right.appendChild(el('p', 'dlgNote', S.about + ' Clic: fabricar. Mayús + clic: hasta 99. Clic derecho: para qué sirve.'));
    const fill = () => {
      const token = this.token = (this.token || 0) + 1, norm = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(), words = norm(q.value.trim()).split(/\s+/).filter(Boolean);
      let l = [...new Set(tabs.filter(([t]) => !this.tab || t === this.tab).flatMap(([, i]) => i))];
      if (words.length) l = l.filter((id) => { const n = norm(BLOCKS[id].name); return words.every((w) => n.includes(w)); });
      if (this.only) l = l.filter((id) => Craft.can(this, Craft.price(id)) > 0);
      grid.innerHTML = ''; grid.scrollTop = 0; this.crafts = new Map();
      if (!l.length) grid.appendChild(el('div', 'saveEmpty', words.length || !this.only ? 'Nada se llama así en este taller.' : 'Con lo que llevas no se puede hacer nada aquí.'));
      let k = 0;
      const batch = (ms) => {
        if (token !== this.token) return;
        const t0 = performance.now();
        while (k < l.length && performance.now() - t0 < ms) this.craftCell(grid, l[k++]);
        this.filling = k < l.length;
        if (this.filling) requestAnimationFrame(() => batch(8));
      };
      batch(14);
    };
    sel.onchange = () => { this.tab = sel.value; fill(); };
    chk.onchange = () => { this.only = chk.checked; fill(); };
    q.oninput = fill;
    q.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') { if (q.value) { q.value = ''; fill(); } else this.g.closeInventory(); } };
    fill();
  }

  craftCell(grid, id) {
    const c = grid.appendChild(el('button', 'invCell')), P = Craft.price(id), img = c.appendChild(el('img'));
    img.src = Textures.icon(id); c.title = BLOCKS[id].name; c.dataset.id = id;
    if (P.n > 1) c.appendChild(el('span', 'bagN', String(P.n)));
    c.classList.toggle('no', !Craft.can(this, P));
    c.onmouseenter = () => this.tellPrice(id);
    c.oncontextmenu = (e) => { e.preventDefault(); if (ItemHelp.card().classList.contains('near')) ItemHelp.hide(); else ItemHelp.showAt(ItemHelp.of(id), c.getBoundingClientRect()); };
    c.onmouseleave = () => ItemHelp.hide();
    c.onclick = (e) => { const n = Craft.make(this, id, e.shiftKey); if (n) { Sound.pop(); this.tellPrice(id, n); } else this.tellPrice(id, 0); };
    this.crafts.set(id, c);
  }
  tellPrice(id, made) {
    const P = Craft.price(id), L = this.info;
    L.innerHTML = '';
    L.appendChild(el('b', '', (made ? '¡Hecho! +' + made + ' ' : P.n > 1 ? P.n + ' × ' : '') + BLOCKS[id].name));
    if (foodOf(id)) L.appendChild(el('span', 'eats', ' · llena ' + Guide.muslos(id)));
    const row = L.appendChild(el('div'));
    for (const [m, n] of Object.entries(P.cost)) { const have = Craft.have(this, m); row.appendChild(el('span', have >= n ? 'yes' : 'lack', n + ' ' + CRAFT_MATS[m].name + ' (tienes ' + have + ')')); }
    if (made === 0) L.appendChild(el('div', 'lack', Craft.can(this, P) ? 'No te cabe: haz sitio' : 'Te falta material'));
  }

  click(kind, i, shift, half) {
    if (kind === 'helmet') { const j = this.sel ? this.sel[1] : -1, L = this.g.lights; this.sel = null; if (j >= 0 && this.slots[j] && this.slots[j].id === SURV12.helmet) L.wear(j); else if (L.has) L.strip(); else this.g.toast('Elige un casco de minero de los que llevas y haz clic aquí'); this.refresh(); return; }
    if (kind === 'armor') { const j = this.sel ? this.sel[1] : -1; this.sel = null; if (j >= 0 && this.wearArmor(j)) return; if (this.armor) this.strip(); else this.g.toast('Elige una armadura de las que llevas y haz clic aquí'); this.refresh(); return; }
    if (shift && kind === 'bag' && this.chest === null && this.wearArmor(i)) return;
    const l = kind === 'bag' ? this.slots : this.chestAt(this.chest), s = l[i], take = (q) => (half ? Math.ceil(q.n / 2) : q.n);
    if (this.chest !== null) { if (s) { if (kind === 'bag') this.toChest(i, take(s)); else this.fromChest(i, take(s)); } return; }
    if (shift) {   // (de la barra a lo demás, y al revés)
      if (!s) return;
      const a = i < BAG.bar ? BAG.bar : 0, b = i < BAG.bar ? BAG.size : BAG.bar, part = this.slots.slice(a, b), left = Bag.put(part, s.id, s.n, -1, s.w);
      part.forEach((q, k) => { this.slots[a + k] = q; });
      this.slots[i] = left ? Object.assign(s, { n: left }) : null; this.sel = null; this.changed(); return;
    }
    if (!this.sel) { if (s) { this.sel = ['bag', i]; this.refresh(); } return; }
    const j = this.sel[1], from = this.slots[j];
    this.sel = null;
    if (from && j !== i) {
      if (BLOCKS[from.id].tool) { this.slots[i] = from; this.slots[j] = s || null; }
      else if (!s || s.id === from.id) { const k = Math.min(take(from), BAG.max - (s ? s.n : 0)); if (s) s.n += k; else this.slots[i] = { id: from.id, n: k }; from.n -= k; if (!from.n) this.slots[j] = null; }
      else if (!half) { this.slots[i] = from; this.slots[j] = s; }
    }
    this.changed();
  }

  refresh() {
    const draw = (cells, l, kind) => cells.forEach((c, i) => {
      const s = l[i], img = c.firstChild, key = s ? s.id + ':' + (s.w || 0) : 0;
      if (c._id !== key) { c._id = key; if (s) img.src = Textures.icon(s.id); img.style.visibility = s ? 'visible' : 'hidden'; c.title = s ? BLOCKS[s.id].name + '\n' + Guide.about(s.id).L.slice(0, 2).join('\n') + (BLOCKS[s.id].tool ? '\nLe quedan ' + TOOLS.left(s) + (BLOCKS[s.id].tool.kind === 'armadura' ? ' golpes' : ' usos') : '') : ''; Bag.bar(c.children[2], s); }
      c.children[1].textContent = s && s.n > 1 ? s.n : '';
      c.classList.toggle('sel', !!this.sel && this.sel[0] === kind && this.sel[1] === i);
    });
    draw(this.cells.bag, this.slots, 'bag');
    if (this.cells.armor.length) { draw(this.cells.armor, [this.armor], 'armor'); this.armorNote.textContent = (this.armor ? 'Quita el ' + Math.round(this.cut * 100) + ' % de los golpes' : 'Ninguna') + '  ·  Monedas: ' + (this.coins || 0); }
    if (this.cells.helmet.length) { const L = this.g.lights; draw(this.cells.helmet, [L.has ? { id: SURV12.helmet, n: 1 } : null], 'helmet'); this.helmetNote.textContent = L.has ? 'Luz ' + (L.lit ? 'encendida' : 'apagada') + ' (' + Keys.name('lamp') + ')' : 'Ninguno'; }
    // En el yunque: las herramientas gastadas que llevas, para repararlas.
    if (this.fixBox) {
      const list = [...this.slots.map((s, i) => [s, i]), [this.armor, -1]].filter(([s]) => s && s.w), key = JSON.stringify(list.map(([s, i]) => [i, s.id, s.w, Craft.have(this, this.repairCost(s)[0])]));
      if (key !== this.fixKey) {
        this.fixKey = key; this.fixBox.innerHTML = '';
        this.fixBox.appendChild(el('div', 'bagLabel', list.length ? 'Reparar' : 'Reparar: no llevas herramientas gastadas'));
        for (const [s, i] of list) {
          const [m, n] = this.repairCost(s), b = this.fixBox.appendChild(el('button', 'mc-btn small', BLOCKS[s.id].name + ' (' + Math.round(TOOLS.left(s) / TOOLS.life(s.id) * 100) + ' %): ' + n + ' × ' + CRAFT_MATS[m].name.toLowerCase()));
          b.disabled = Craft.have(this, m) < n; b.onclick = () => this.repair(i);
        }
      }
    }
    if (this.chest !== null) {
      if (this.chest >= 0 && !isChest(this.g.world.data[this.chest])) { this.g.closeInventory(); return; }
      draw(this.cells.chest, this.chestAt(this.chest), 'chest');
    } else if (this.crafts) { const have = {}; for (const [id, c] of this.crafts) c.classList.toggle('no', !Craft.can(this, Craft.price(id), have)); }
  }
}
