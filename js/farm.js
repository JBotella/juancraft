'use strict';

// =====================================================================
//  Huertos y cría de animales (en survival y en creativo).
//  - Farm: labrar con la azada, sembrar, regar (agua a 4 bloques), crecer, cosechar y los granjeros que recogen.
//    Los cultivos y la tierra labrada (bloques con farm o tilled, blocks-v12.js) se llevan apuntados en cells: crecen
//    aunque estés lejos, y no hay que recorrer el mundo. Los hace crecer el anfitrión.
//  - Herd: dar de comer, seguirte, las crías, la leche y los huevos. m.baby: segundos que le quedan de cría; m.love: buscando
//    pareja; m.rest: hasta que puede volver a criar; m.tame: le has dado de comer (las gallinas así ponen huevos).
//  Un cultivo nuevo: otra entrada en CROPS y su dibujo en blocks-v12.js.
// =====================================================================

// seed: lo que se siembra; out: lo que da maduro, [nombre, mínimo, máximo]; fruit: el fruto sale al lado y la mata se queda.
const CROPS = {
  wheat: { seed: 'Semillas de trigo', out: [['Trigo', 1, 2], ['Semillas de trigo', 1, 2]] },
  carrot: { seed: 'Zanahoria', out: [['Zanahoria', 2, 4]] },
  potato: { seed: 'Patata', out: [['Patata', 2, 4]] },
  pumpkin: { seed: 'Semillas de calabaza', out: [['Semillas de calabaza', 1, 1]], fruit: 'Calabaza' },
  melon: { seed: 'Semillas de sandía', out: [['Semillas de sandía', 1, 1]], fruit: 'Sandía' },
};
const FARM = {
  wet: 300, dry: 600,     // segundos de media por fase (hay tres), con agua cerca y sin ella
  reach: 4,               // a cuántos bloques riega el agua
  light: 8,               // sin cielo, la luz de bloques que hace falta
  // Lo que sueltan las hierbas al romperlas.
  grass: [['Semillas de trigo', 0.12], ['Zanahoria', 0.025], ['Patata', 0.025], ['Semillas de sandía', 0.015], ['Semillas de calabaza', 0.01]],
};
const between = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

class Farm {
  constructor(game) { this.g = game; this.world = null; this.cells = new Set(); this.acc = 0; this.turn = 0; this.stores = new Map(); }

  // Qué bloques se siguen (cultivos y tierra labrada), en una tabla.
  static get marks() { if (!Farm.table) { Farm.table = new Uint8Array(MAX_BLOCK_IDS); BLOCKS.forEach((d, i) => { if (d && (d.farm || d.tilled !== undefined)) Farm.table[i] = 1; }); } return Farm.table; }
  // Ha cambiado una celda (Game.setBlock y Game.bulk).
  touch(key, old, now) { const t = Farm.marks; if (t[now]) this.cells.add(key); else if (t[old]) this.cells.delete(key); }
  scan() {
    const w = this.g.world, t = Farm.marks, d = w.data;
    this.world = w; this.cells.clear(); this.stores.clear();
    for (let i = 0; i < d.length; i++) if (t[d[i]]) this.cells.add(i);
  }

  // Lo que suelta un cultivo. sure: sin azar (herramientas de construcción): solo su semilla.
  static drops(id, sure) {
    const f = BLOCKS[id].farm, C = CROPS[f.kind];
    if (sure || f.stage < 3) return [[Bag.named(C.seed), 1]];
    return C.out.map(([n, a, b]) => [Bag.named(n), between(a, b)]);
  }
  static grass(id) { return /^(Hierba alta|Helecho|Helecho grande)$/.test(BLOCKS[id].name) ? FARM.grass.filter(([, p]) => Math.random() < p).slice(0, 1).map(([n]) => [Bag.named(n), 1]) : []; }
  static kindOf(item) { if (!Farm.seeds) Farm.seeds = new Map(Object.entries(CROPS).map(([k, C]) => [Bag.named(C.seed), k])); return Farm.seeds.get(item); }
  static soil(id) { const d = BLOCKS[id]; return id === B.GRASS || id === B.DIRT || !!d.grassLike || d.name === 'Tierra gruesa'; }

  // ---------- Clic derecho ----------
  // true: ya está hecho (no hay que comer ni colocar nada).
  rightClick() {
    const g = this.g, w = g.world, item = g.hotbar[g.slot], d = BLOCKS[item];
    if (g.targetCart || g.targetLift || g.housing || (g.survival.on && g.survival.dead)) return false;
    if (g.targetMob) return !g.targetMob.monster && g.herd.use(g.targetMob, item);
    const h = g.target;
    if (!h || g.player.sneaking) return false;
    const t = BLOCKS[h.id], say = (s) => { if (g.mouseTimer <= 0) g.toast(s); };
    if (t.farm) {
      if (t.farm.stage === 3 && !CROPS[t.farm.kind].fruit) { if (!g.guestBlocked('build')) this.reap(h.x, h.y, h.z); return true; }
      return !(g.survival.on && foodOf(item) > 0);   // (que no se coloque nada encima sin querer)
    }
    const over = h.y + 1 < w.sy ? w.get(h.x, h.y + 1, h.z) : -1;
    if (d.tool && d.tool.kind === 'azada') {
      if (t.tilled !== undefined) return true;
      if (!Farm.soil(h.id)) return false;
      if (over !== B.AIR) { say('Quita antes lo que hay encima'); return true; }
      if (g.guestBlocked('build')) return true;
      this.put(() => g.setBlock(h.x, h.y, h.z, SURV12.tilled[this.watered(h.x, h.y, h.z) ? 1 : 0]));
      Sound.block('break', 'gravel'); g.swingT = 1; g.bag.used();
      return true;
    }
    const kind = Farm.kindOf(item);
    if (!kind) return false;
    if (t.tilled === undefined) { if (Farm.soil(h.id) && !(g.survival.on && foodOf(item) > 0)) { say('Labra antes la tierra con una azada'); return true; } return false; }
    if (over !== B.AIR || g.guestBlocked('build')) return true;
    if (g.bag.on && !g.bag.take(item, 1, g.slot)) return true;
    this.put(() => g.setBlock(h.x, h.y + 1, h.z, SURV12.crops[kind][0]));
    Sound.block('place', 'grass'); g.swingT = 1;
    if (g.survival.on) Guide.mark('huerto', g.bag);
    return true;
  }
  // (En survival no se puede deshacer: la cosecha saldría dos veces.)
  put(fn) { if (this.g.bag.on) fn(); else this.g.handAction(fn); }

  // Cosecha lo maduro de una celda y lo deja sembrado otra vez.
  reap(x, y, z) {
    const g = this.g, id = g.world.get(x, y, z), kind = BLOCKS[id].farm.kind, give = Farm.replanted(id);
    if (g.bag.on && !g.bag.fits(give)) { g.bag.full(); return; }
    this.put(() => g.setBlock(x, y, z, SURV12.crops[kind][0]));
    if (g.bag.on) { for (const [i, n] of give) g.bag.add(i, n); g.toast(give.map(([i, n]) => '+' + n + ' ' + BLOCKS[i].name).join('  ·  ')); }
    Sound.block('break', 'grass'); g.breakParticles(x, y, z, id); g.swingT = 1; g.prog.count('cosechas');
  }
  // Lo que da, menos la semilla que se vuelve a sembrar.
  static replanted(id) { const s = Bag.named(CROPS[BLOCKS[id].farm.kind].seed); return Farm.drops(id).map(([i, n]) => [i, i === s ? n - 1 : n]).filter(([, n]) => n > 0); }
  // Lo arranca (clic izquierdo, en survival).
  pull(h) {
    const g = this.g, give = Farm.drops(h.id);
    if (g.guestBlocked('build')) return;
    if (!g.bag.fits(give)) { g.bag.full(); return; }
    g.setBlock(h.x, h.y, h.z, B.AIR);
    for (const [i, n] of give) g.bag.add(i, n);
    Sound.block('break', 'grass'); g.breakParticles(h.x, h.y, h.z, h.id); g.swingT = 1;
  }

  // ---------- Regar y crecer (el anfitrión) ----------
  watered(x, y, z) {
    const w = this.g.world, R = FARM.reach;
    for (let dy = 0; dy <= 1; dy++) for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) { const a = x + dx, c = z + dz; if (w.inBounds(a, y + dy, c) && (isLiquidKind(w.get(a, y + dy, c), 'water') || w.wetAt(a, y + dy, c))) return true; }
    return false;
  }
  update(dt) {
    if (!this.g.world) return;
    if (this.world !== this.g.world) this.scan();
    this.acc += dt;
    if (this.acc < 1) return;
    const sec = Math.min(this.acc, 5);
    this.acc = 0;
    this.tick(sec);
    if (++this.turn % 2 === 0) this.farmers();
  }
  at(key) { const w = this.g.world, x = key % w.sx, r = (key - x) / w.sx, z = r % w.sz; return [x, (r - z) / w.sz, z]; }
  tick(sec) {
    const g = this.g, w = g.world, k = sec * (CONFIG.physics.cropGrowth || 1);
    for (const key of this.cells) {
      const id = w.data[key], d = BLOCKS[id];
      if (d.tilled !== undefined) {   // la tierra, cada ocho segundos: ¿le llega el agua?
        if ((key + this.turn) % 8) continue;
        const [x, y, z] = this.at(key), wet = this.watered(x, y, z) ? 1 : 0;
        if (wet !== d.tilled) g.setBlock(x, y, z, SURV12.tilled[wet]);
        continue;
      }
      if (!d.farm || CONFIG.physics.plantsGrow === false) continue;
      const C = CROPS[d.farm.kind], ripe = d.farm.stage === 3;
      if (ripe && !C.fruit) continue;
      const under = BLOCKS[w.data[key - w.sx * w.sz]];
      if (Math.random() >= k / (under && under.tilled ? FARM.wet : FARM.dry)) continue;
      const [x, y, z] = this.at(key);
      if (!w.isLit(x, y, z) && w.lightAt(x, y, z) < FARM.light) continue;
      if (ripe) this.bear(x, y, z, Bag.named(C.fruit)); else g.setBlock(x, y, z, SURV12.crops[d.farm.kind][d.farm.stage + 1]);
    }
  }
  // El fruto de una mata: en una celda libre de al lado; uno cada vez.
  bear(x, y, z, fruit) {
    const g = this.g, w = g.world, free = [];
    for (const [dx, dz] of DIR_XZ) {
      const a = x + dx, c = z + dz;
      if (!w.inBounds(a, y, c)) continue;
      const id = w.get(a, y, c), u = w.get(a, y - 1, c);
      if (id === fruit) return;
      if (id === B.AIR && (Farm.soil(u) || BLOCKS[u].tilled !== undefined) && !g.herd.bodies().some((p) => Math.abs(p.x - a - 0.5) < 1 && Math.abs(p.z - c - 0.5) < 1 && Math.abs(p.y - y) < 2)) free.push([a, y, c]);
    }
    if (free.length) g.setBlock(...free[(Math.random() * free.length) | 0], fruit);
  }

  // ---------- Los granjeros ----------
  // En survival, con un cofre a 8 bloques o menos de su cartel, cosechan lo maduro que tengan al lado, lo guardan ahí y vuelven a
  // sembrar. Sin cofre, solo cuidan.
  farmers() {
    const g = this.g, w = g.world;
    if (!g.survival.on || !this.cells.size) return;
    for (const m of g.mobs.list) {
      if (m.job !== 'granjero' || !m.work || !m.post) continue;
      const box = this.store(m.post);
      if (box < 0 || g.bag.chestAt(box).filter((s) => !s).length < 2) continue;
      for (const key of this.cells) {
        const id = w.data[key], f = BLOCKS[id].farm;
        if (!f || f.stage < 3 || CROPS[f.kind].fruit) continue;
        const [x, y, z] = this.at(key);
        if (Math.abs(x + 0.5 - m.pos.x) > 2 || Math.abs(z + 0.5 - m.pos.z) > 2 || Math.abs(y - m.pos.y) > 1.5) continue;
        for (const [i, n] of Farm.replanted(id)) g.bag.chestDo('put', box, i, n, -1);
        g.setBlock(x, y, z, SURV12.crops[f.kind][0]);
        break;   // (de una en una)
      }
    }
  }
  // El cofre de un puesto (su celda), o -1. Se vuelve a mirar cada diez segundos.
  store(post) {
    const g = this.g, w = g.world, s = this.stores.get(post), now = g.ticker.time;
    if (s && now < s.t && (s.key < 0 || isChest(w.data[s.key]))) return s.key;
    const [x, y, z] = post.split(',').map(Number);
    let key = -1, best = 1e9;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -8; dx <= 8; dx++) for (let dz = -8; dz <= 8; dz++) if (w.inBounds(x + dx, y + dy, z + dz) && isChest(w.get(x + dx, y + dy, z + dz))) { const q = dx * dx + dz * dz + dy * dy; if (q < best) { best = q; key = g.cellKey(x + dx, y + dy, z + dz); } }
    this.stores.set(post, { key, t: now + 10 });
    return key;
  }
}

// ---------- Cría ----------
const HERD = {
  feed: { cow: ['Trigo'], sheep: ['Trigo'], pig: ['Zanahoria', 'Patata', 'Montón de zanahorias'], chicken: ['Semillas de trigo', 'Semillas de calabaza', 'Semillas de sandía'], horse: ['Montón de manzanas', 'Zanahoria', 'Montón de zanahorias', 'Cesto de manzanas'] },
  young: { cow: 'un ternero', sheep: 'un cordero', pig: 'un cochinillo', chicken: 'un pollito', horse: 'un potro' },
  grow: 600, snack: 60,   // segundos que tarda una cría en crecer, y lo que le adelanta cada comida
  love: 40, rest: 300,    // segundos buscando pareja, y hasta poder repetir
  max: 12, zone: 24,      // de cada especie, como mucho, a esa distancia
  milk: 240, lay: [300, 600], see: 9, small: 0.5,
};

class Herd {
  constructor(game) { this.g = game; this.lureT = 0; this.acc = 0; this.heartT = 0; }
  static eats(type, item) { const l = HERD.feed[type]; return !!l && item > 0 && l.includes(BLOCKS[item].name); }

  // Pequeño (le faltan sec segundos) o ya grande (0).
  baby(m, sec) {
    const was = m.baby > 0;
    m.baby = Math.max(0, sec);
    const now = m.baby > 0, d = MOB_TYPES[m.type];
    if (now === was && (!now || m.def !== d)) return;
    if (now) { const S = Herd.defs || (Herd.defs = {}); m.def = S[m.type] || (S[m.type] = Object.assign({}, d, { w: d.w * HERD.small, h: d.h * HERD.small })); } else m.def = d;
    if (m.mesh) m.mesh.scale.setScalar(now ? HERD.small : 1);
  }
  crowd(m) { let n = 0; for (const q of this.g.mobs.list) if (q.type === m.type && Math.hypot(q.pos.x - m.pos.x, q.pos.z - m.pos.z) < HERD.zone) n++; return n; }

  // Clic derecho en un animal con item en la mano: true si era para él.
  use(m, item) {
    const g = this.g;
    if (m.type === 'cow' && item === SURV12.bucket) { this.milk(m); return true; }
    if (!Herd.eats(m.type, item)) return false;
    if (g.mouseTimer > 0) return true;   // (uno por clic, aunque se deje pulsado)
    if (g.guestBlocked('build')) return true;
    if (m.love > 0) { g.toast('Ya está buscando pareja: da de comer a otro'); return true; }
    if (g.net.isClient) {   // (paga ya; si el anfitrión dice que no, se lo devuelve)
      if (g.bag.on && !g.bag.take(item, 1, g.slot)) return true;
      g.net.queue({ t: 'fd', i: m.rid, id: item }); g.swingT = 1; Sound.eat();
      return true;
    }
    const why = this.feed(m, item);
    if (why) { g.toast(why); return true; }
    if (g.bag.on) g.bag.take(item, 1, g.slot);
    g.swingT = 1;
    return true;
  }
  // Le da de comer (el anfitrión). Devuelve por qué no, o ''.
  feed(m, item) {
    if (!Herd.eats(m.type, item)) return 'Eso no le gusta';
    if (m.baby > 0) this.baby(m, m.baby - HERD.snack);
    else if (m.love > 0) return 'Ya está buscando pareja';
    else if (m.rest > 0) return 'Ha criado hace poco: espera unos minutos';
    else if (this.crowd(m) >= HERD.max) return 'Ya hay muchos aquí: no criarán más';
    else { m.love = HERD.love; this.lureT = 0; }
    m.tame = true;
    this.hearts(m); Sound.eat();
    return '';
  }
  milk(m) {
    const g = this.g, b = g.bag, k = 'L' + (m.rid === undefined ? m.uid : m.rid), now = g.ticker.time;
    if (g.mouseTimer > 0) return;
    if (m.baby > 0) { g.toast('Es muy pequeña para dar leche'); return; }
    if (!b.on) { g.toast('La leche es para los mundos en survival'); return; }
    if (b.shorn.get(k) > now) { g.toast('Aún no tiene más leche: vuelve en unos minutos'); return; }
    b.take(SURV12.bucket, 1, g.slot);
    if (b.add(SURV12.milk, 1)) { b.add(SURV12.bucket, 1); b.full(); return; }
    b.shorn.set(k, now + HERD.milk); Sound.pop(); g.swingT = 1; g.toast('+1 ' + BLOCKS[SURV12.milk].name);
  }

  // Los jugadores y dónde están; hand: qué llevan en la mano.
  people() {
    const g = this.g, l = [{ pos: g.player.pos, hand: g.hotbar[g.slot] }];
    if (g.net.active) for (const a of g.net.avatars.values()) if (a.seen) l.push({ pos: a.target, hand: a.heldId });
    return l;
  }
  bodies() { return this.people().map((p) => p.pos); }

  update(dt) {
    const g = this.g;
    if (!g.world || !g.mobs.enabled) return;
    if ((this.heartT -= dt) <= 0) { this.heartT = 0.6; for (const m of g.mobs.list) if (m.love > 0) this.hearts(m, 1); }
    if (g.net.isClient) return;
    if ((this.lureT -= dt) <= 0) { this.lureT = 0.3; this.lure(); }
    this.acc += dt;
    if (this.acc < 1) return;
    const sec = Math.min(this.acc, 5);
    this.acc = 0;
    for (const m of g.mobs.list.slice()) {
      if (!HERD.feed[m.type]) continue;
      if (m.baby > 0) this.baby(m, m.baby - sec);
      if (m.love > 0) m.love -= sec;
      if (m.rest > 0) m.rest -= sec;
      if (m.type === 'chicken' && m.tame && !(m.baby > 0) && g.survival.on && Mobs.allows('chicken')) {
        if (m.lay === undefined) m.lay = between(...HERD.lay);
        if ((m.lay -= sec) <= 0) { m.lay = between(...HERD.lay); this.layEgg(m); }
      }
    }
  }
  // A quién siguen: a su pareja o a quien lleve su comida.
  lure() {
    const g = this.g, P = this.people();
    for (const m of g.mobs.list.slice()) {
      if (!HERD.feed[m.type]) continue;
      m.lure = null;
      if (m.type === 'horse') { const q = g.horses.pull(m); if (q) { m.lure = q; continue; } }   // (te sigue, o vuelve a su poste: horses.js)
      const near = (l, r) => { let best = null; for (const q of l) { const d = Math.hypot(q.pos.x - m.pos.x, q.pos.z - m.pos.z); if (d < r && Math.abs(q.pos.y - m.pos.y) < 4) { r = d; best = q; } } return best && { q: best, d: r }; };
      if (m.love > 0) {
        const o = near(g.mobs.list.filter((q) => q !== m && q.type === m.type && q.love > 0), 12);
        if (o) { if (o.d < m.def.w + 0.7) { this.birth(m, o.q); continue; } m.lure = { x: o.q.pos.x, z: o.q.pos.z, stop: 0.3 }; continue; }
      }
      const o = near(P.filter((p) => Herd.eats(m.type, p.hand)), HERD.see);
      if (o) m.lure = { x: o.q.pos.x, z: o.q.pos.z, stop: 1.8 };
    }
  }
  birth(a, b) {
    const g = this.g, m = g.mobs.add(a.type, (a.pos.x + b.pos.x) / 2, Math.max(a.pos.y, b.pos.y) + 0.05, (a.pos.z + b.pos.z) / 2, undefined, Math.random() < 0.5 ? a.variant : b.variant);
    this.baby(m, HERD.grow); m.tame = true;
    if (m.type === 'horse') { Horses.load(m, null); g.horses.tame(m, a.h.own); }
    if (g.mobs.collides(g.world, m, m.pos.x, m.pos.y, m.pos.z)) m.pos.copy(a.pos);
    for (const q of [a, b]) { q.love = 0; q.rest = HERD.rest; q.lure = null; }
    this.hearts(m, 6);
    const P = g.player.pos;
    if (Math.hypot(P.x - m.pos.x, P.z - m.pos.z) < 24) { Sound.animal(m.def.sound, 0.7); g.prog.count('crias'); g.toast('Ha nacido ' + HERD.young[m.type]); if (g.survival.on) Guide.mark('criar', g.bag); }
    return m;
  }
  // Un huevo en el suelo (si no hay ya unos cuantos).
  layEgg(m) {
    const g = this.g, w = g.world, x = Math.floor(m.pos.x), y = Math.floor(m.pos.y + 0.1), z = Math.floor(m.pos.z);
    if (!w.inBounds(x, y, z) || w.get(x, y, z) !== B.AIR || !BLOCKS[SURV12.egg].canStay(w.getFn, x, y, z)) return false;
    let n = 0;
    for (let a = -4; a <= 4; a++) for (let b = -1; b <= 1; b++) for (let c = -4; c <= 4; c++) if (w.inBounds(x + a, y + b, z + c) && w.get(x + a, y + b, z + c) === SURV12.egg) n++;
    if (n >= 6) return false;
    g.setBlock(x, y, z, SURV12.egg);
    return true;
  }
  hearts(m, n = 4) {
    const P = this.g.player.pos;
    if (!CONFIG.graphics.particles || Math.hypot(P.x - m.pos.x, P.z - m.pos.z) > 40) return;
    const uv = Particles.wholeTile(SURV12.heart), R = () => Math.random() - 0.5;
    for (let i = 0; i < n; i++) this.g.particles.spawn({ x: m.pos.x + R() * m.def.w, y: m.pos.y + m.def.h + Math.random() * 0.3, z: m.pos.z + R() * m.def.w, vy: 0.5 + Math.random() * 0.4, life: 0.8 + Math.random() * 0.4, size: 0.26 + Math.random() * 0.1, uv, r: 1, g: 1, b: 1, kind: 1 });
  }
  // fd: un invitado da de comer a un animal.
  remote(ev) {
    const g = this.g;
    if (!g.net.isHost || !g.world || !BLOCKS[ev.id]) return;
    const m = g.mobs.byUid(ev.i), why = m ? this.feed(m, ev.id) : 'Se ha ido';
    if (why && g.survival.on && Farm.isFeed(ev.id)) g.net.queue({ t: 'cr', to: ev.from, id: ev.id, n: 1 });
  }
}
Farm.isFeed = (id) => Object.keys(HERD.feed).some((t) => Herd.eats(t, id));
