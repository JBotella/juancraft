'use strict';

// =====================================================================
//  Sitios por descubrir, solo en los mundos nuevos: torres en ruinas, casas abandonadas, campamentos, criptas y templos.
//  - Se construyen al generar el mundo (generateSites), con su propio azar, lejos del centro y de los pueblos.
//  - world.sites: { kind, x, y, z, r, boxes: [[x, y, z]...], guards: [[tipo, x, y, z]...], u: pieza única (o nada),
//    seen: descubierto, mapped: marcado por un mapa o un encargo, k: guardianes vencidos, clean: limpio, f: cofres llenos }.
//  - El botín se pone al acercarse por primera vez en survival (así vale también para la copia en survival de un mundo creativo). Los
//    guardianes, igual; al vencer a todos, queda limpio para siempre. Todo lo decide el anfitrión ('sts' a los invitados).
//  Un sitio nuevo: otra entrada en SITES y su construcción en SITE_BUILD.
// =====================================================================

// biomes: dónde sale; flat: desnivel que aguanta; r: lo que ocupa. loot: [nombre, mínimo, máximo, probabilidad].
const SITES = {
  torre: { name: 'Torre en ruinas', color: '#b8b8c0', r: 5, flat: 5, biomes: ['PLAINS', 'FOREST', 'BIRCH', 'TAIGA', 'SNOWY', 'SAVANNA', 'CHERRY'], loot: [['Lingote de hierro', 3, 7, 1], ['Hilo', 2, 5, 0.7], ['Arco', 1, 1, 0.5], ['Espada de hierro', 1, 1, 0.4], ['Hogaza de pan', 1, 3, 0.6], ['Bolsa de monedas', 1, 1, 0.6], ['Mapa del tesoro', 1, 1, 0.35]] },
  abandonada: { name: 'Casa abandonada', color: '#a07a50', r: 6, flat: 5, biomes: ['FOREST', 'DARK', 'SWAMP', 'JUNGLE', 'TAIGA', 'BIRCH'], loot: [['Semillas de trigo', 3, 8, 0.8], ['Semillas de calabaza', 1, 3, 0.5], ['Zanahoria', 2, 5, 0.6], ['Patata', 2, 5, 0.6], ['Tela', 2, 5, 0.9], ['Cubo vacío', 1, 1, 0.4], ['Lingote de cobre', 2, 5, 0.5], ['Bolsa de monedas', 1, 1, 0.4], ['Mapa del tesoro', 1, 1, 0.35]] },
  campamento: { name: 'Campamento de bandidos', color: '#d05a40', r: 8, flat: 5, biomes: ['PLAINS', 'SAVANNA', 'FOREST', 'BIRCH', 'CHERRY', 'SNOWY'], loot: [['Bolsa de monedas', 2, 3, 1], ['Espada larga', 1, 1, 0.5], ['Ballesta', 1, 1, 0.4], ['Plato con filete', 1, 2, 0.6], ['Cuero', 2, 5, 0.7], ['Armadura de cuero', 1, 1, 0.3], ['Mapa del tesoro', 1, 1, 0.4]] },
  cripta: { name: 'Cripta', color: '#8a78c8', r: 15, flat: 5, biomes: ['PLAINS', 'FOREST', 'BIRCH', 'DARK', 'TAIGA', 'SNOWY', 'SAVANNA', 'CHERRY'], loot: [['Lingote de oro', 2, 5, 1], ['Diamante', 1, 2, 0.6], ['Hueso', 2, 6, 0.8], ['Lingote de hierro', 2, 6, 0.7], ['Armadura de hierro', 1, 1, 0.3], ['Bolsa de monedas', 1, 2, 0.7]] },
  templo: { name: 'Templo del desierto', color: '#e8c860', r: 8, flat: 5, biomes: ['DESERT'], loot: [['Lingote de oro', 3, 7, 1], ['Diamante', 1, 2, 0.5], ['Bolsa de monedas', 1, 3, 0.8], ['Terracota vidriada naranja', 2, 6, 0.4], ['Mapa del tesoro', 1, 1, 0.3]] },
  // El cofre de una casa de pueblo: ni se descubre ni sale en el mapa.
  casa: { name: 'Casa', home: true, loot: [['Hogaza de pan', 1, 2, 0.6], ['Zanahoria', 1, 3, 0.4], ['Semillas de trigo', 1, 4, 0.5], ['Palo', 2, 6, 0.5], ['Antorcha', 1, 4, 0.5], ['Lana blanca', 1, 2, 0.3]] },
};
const PLACES = { center: 60, town: 45, gap: 44, per: 7, max: 30, see: 24, wake: 32, fill: 60, prize: 45 };   // (per: sitios por cada 256 × 256; prize: monedas del encargo)
const TREASURES = ['Espada del alba', 'Pico del minero', 'Cota ligera'];   // (una de cada por mundo)

// Cada uno construye con p(u, y, v, id) (girado; y = 0 es el suelo) y apunta sus cofres y guardianes. S: { rnd, mix, box(u, y, v, d), guard(tipo, u, y, v) }.
const SITE_BUILD = {
  torre(p, S) {
    const R = S.rnd, stone = () => S.mix([[B.COBBLE, 0.5], [B.MOSSY, 0.3], [B.STONE_BRICK, 0.2]]);
    for (let u = -3; u <= 3; u++) for (let v = -3; v <= 3; v++) {
      p(u, 0, v, stone());
      if (Math.max(Math.abs(u), Math.abs(v)) < 3) { if (R() > 0.08 || (u === 1 && v === 1) || Math.abs(u) === 2 || Math.abs(v) === 2) p(u, 5, v, B.PLANKS); continue; }
      const top = 7 + ((R() * 3) | 0) + (Math.abs(u) === 3 && Math.abs(v) === 3 ? 1 : 0);
      for (let y = 1; y <= top; y++) if (!(v === 3 && u === 0 && y < 4) && !((u === 0 || v === 0) && y === 7)) p(u, y, v, stone());
    }
    [[-2, 1], [-2, 0], [-2, -1], [-2, -2], [-1, -2]].forEach(([u, v], i) => { for (let y = 1; y <= i + 1; y++) p(u, y, v, B.COBBLE); if (i > 0 && i < 4) p(u, 5, v, B.AIR); });
    for (let i = 0; i < 9; i++) { const a = R() * 6.28, u = Math.round(Math.cos(a) * 4.6), v = Math.round(Math.sin(a) * 4.6); if (Math.abs(u) > 1 || v < 0) p(u, 1, v, stone()); }   // cascotes
    S.box(2, 6, -2, 2); S.guard('esqueleto', 0, 1, 0); S.guard('esqueleto', 1, 1, 1); S.guard('esqueleto', 1, 6, 1);
  },
  abandonada(p, S) {
    const R = S.rnd, W = WOOD.darkOak, web = MED7.cobweb;
    for (let u = -3; u <= 3; u++) for (let v = -2; v <= 2; v++) {
      p(u, 0, v, R() < 0.3 ? B.MOSSY : W.planks);
      const eu = Math.abs(u) === 3, ev = Math.abs(v) === 2;
      if (eu || ev) for (let y = 1; y <= 3; y++) { if (eu && ev) p(u, y, v, W.log); else if (!(v === 2 && u === 0 && y < 3) && !(y === 2 && (u === 0 || v === 0)) && R() > 0.14) p(u, y, v, W.planks); }
      if (eu && !ev) p(u, 4, v, W.planks);
    }
    for (let u = -4; u <= 4; u++) for (let v = -3; v <= 3; v++) if (R() > 0.22) p(u, v === 0 ? 6 : Math.abs(v) === 1 ? 5 : Math.abs(v) === 2 ? 4 : 3, v, v % 2 ? W.planks : B.SPRUCE_PLANKS);
    for (const [u, y, v] of [[-2, 3, -1], [2, 3, 1], [0, 3, -1], [-1, 1, 1], [3, 1, 3]]) if (R() < 0.8) p(u, y, v, web);
    p(2, 1, 0, B.CRAFTING_TABLE); p(2, 1, -1, Bag.named('Barril')); p(-4, 1, -1, W.log);
    S.box(-2, 1, -1, 2); S.guard('arana', 0, 1, 0); S.guard('arana', -3, 1, 4); S.guard('arana', 3, 1, 4);
  },
  campamento(p, S) {
    const R = S.rnd, tent = (cu, cv, color, along) => { for (let i = -1; i <= 1; i++) for (const [a, y] of [[-1, 1], [1, 1], [0, 2]]) p(cu + (along ? i : a), y, cv + (along ? a : i), color); };
    for (let u = -7; u <= 7; u++) for (let v = -7; v <= 7; v++) if (Math.hypot(u, v) < 6.5 && R() < 0.3) p(u, 0, v, R() < 0.5 ? B.GRAVEL : B.DIRT);
    p(0, 0, 0, B.COBBLE); p(0, 1, 0, B.CAMPFIRE);
    tent(-5, 0, Bag.named('Lana roja'), true); tent(5, -1, Bag.named('Lana naranja'), true); tent(0, -5, Bag.named('Lana gris'), false);
    for (const [u, v] of [[2, 2], [-2, 2], [0, 3], [2, -2]]) p(u, 1, v, B.LOG);
    p(3, 1, 4, Bag.named('Barril')); p(4, 1, 4, Bag.named('Barril')); p(3, 2, 4, Bag.named('Barril')); p(-4, 1, 4, B.FENCE0); p(-4, 2, 4, B.FENCE0); p(-4, 3, 4, Bag.named('Lana roja'));
    S.box(0, 1, -6, 2); S.box(-5, 1, 0, 1);
    [[2, 0], [-2, 0], [0, 5], [-3, -3], [3, -3]].slice(0, 3 + ((R() * 3) | 0)).forEach(([u, v]) => S.guard('bandido', u, 1, v));
  },
  cripta(p, S) {
    const F = -8, wall = () => S.mix([[B.STONE_BRICK, 0.6], [B.MOSSY_STONE_BRICK, 0.4]]);
    // El mausoleo de la entrada.
    for (let v = 3; v <= 7; v++) for (let u = -2; u <= 2; u++) { p(u, 0, v, wall()); p(u, 4, v, wall()); if (Math.abs(u) === 2 && v !== 5) for (let y = 1; y <= 3; y++) p(u, y, v, wall()); }
    for (let u = -2; u <= 2; u++) for (let y = 1; y <= 4; y++) p(u, y, 2, wall());
    p(0, 5, 5, B.STONE_BRICK); p(0, 5, 3, B.STONE_BRICK);
    // La bajada, un bloque por paso; y la sala.
    for (let i = 0; i <= 8; i++) for (let u = -2; u <= 2; u++) for (let y = -i; y <= (i < 3 ? 0 : -i + 4); y++) p(u, y, 5 - i, Math.abs(u) < 2 && y > -i && y < -i + 4 ? B.AIR : wall());
    for (let u = -6; u <= 6; u++) for (let v = -14; v <= -4; v++) for (let y = F; y <= F + 5; y++) p(u, y, v, Math.abs(u) === 6 || v === -14 || y === F || y === F + 5 ? wall() : B.AIR);
    for (let u = -6; u <= 6; u++) for (let y = F; y <= F + 5; y++) if (Math.abs(u) > 1 || y === F || y > F + 3) p(u, y, -3, wall());
    for (const u of [-3, 3]) for (const v of [-6, -11]) for (let y = F + 1; y <= F + 4; y++) p(u, y, v, B.STONE_BRICK);
    for (const u of [-5, 5]) for (const v of [-8, -9]) p(u, F + 1, v, B.QUARTZ);
    p(-4, F + 1, -5, B.TORCH); p(4, F + 1, -12, B.TORCH); p(1, 1, 7, B.TORCH);
    S.box(-1, F + 1, -13, 2); S.box(1, F + 1, -13, 2);
    for (const [t, u, v] of [['zombi', -2, -8], ['zombi', 2, -8], ['zombi', 0, -10], ['esqueleto', -4, -12], ['esqueleto', 4, -10]]) S.guard(t, u, F + 1, v);
    S.at(0, F + 1, -8);
  },
  templo(p, S) {
    const wall = () => S.mix([[B.SANDSTONE, 0.9], [Bag.named('Terracota naranja'), 0.1]]);
    for (let u = -7; u <= 7; u++) for (let v = -7; v <= 7; v++) p(u, 0, v, B.SANDSTONE);
    for (let y = 1; y <= 7; y++) { const s = 7 - y; for (let u = -s; u <= s; u++) for (let v = -s; v <= s; v++) p(u, y, v, Math.max(Math.abs(u), Math.abs(v)) > s - 2 || y > 5 ? wall() : B.AIR); }
    for (let v = 4; v <= 7; v++) for (let y = 1; y <= 2; y++) p(0, y, v, B.AIR);
    for (const u of [-1, 1]) for (let y = 1; y <= 3; y++) p(u, y, 7, B.SANDSTONE);
    p(0, 3, 7, Bag.named('Terracota naranja')); p(0, 0, 0, Bag.named('Terracota azul')); p(-3, 1, -3, B.TORCH); p(3, 1, 3, B.TORCH);
    S.box(0, 1, -4, 2); S.box(-4, 1, 0, 1); S.guard('esqueleto', 2, 1, 1); S.guard('esqueleto', -2, 1, 1); S.guard('esqueleto', 0, 1, -2);
  },
};

World.prototype.generateSites = function (heights, set, get) {
  const { sx, sz, sy } = this, WL = this.waterLevel, rnd = mulberry32((this.seed ^ 0x51735b) >>> 0), H = (x, z) => heights[z * sx + x], cx = sx >> 1, cz = sz >> 1;
  this.sites = [];
  const wanted = Math.min(PLACES.max, Math.round(sx * sz / 65536 * PLACES.per)), used = {}, first = this.villages.slice().sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz))[0];
  for (let tries = 0; tries < 5000 && this.sites.length < wanted; tries++) {
    const x = 18 + ((rnd() * (sx - 36)) | 0), z = 18 + ((rnd() * (sz - 36)) | 0), turn = (rnd() * 4) | 0, R0 = rnd();
    if (x >= sx - 18 || z >= sz - 18 || Math.hypot(x - cx, z - cz) < PLACES.center || (first && Math.hypot(x - first.x, z - first.z) < PLACES.center)) continue;
    if (this.villages.some((v) => Math.hypot(v.x - x, v.z - z) < PLACES.town) || this.sites.some((s) => Math.hypot(s.x - x, s.z - z) < PLACES.gap)) continue;
    // De los que pueden salir en este bioma, el que menos haya.
    const bio = this.biome[z * sx + x], l = Object.keys(SITE_BUILD).filter((k) => SITES[k].biomes.some((b) => BIOME[b] === bio)).sort((a, b) => (used[a] || 0) - (used[b] || 0) || (((R0 * 97 + a.length * 7) % 5) - ((R0 * 97 + b.length * 7) % 5)));
    if (!l.length) continue;
    const kind = l[0], D = SITES[kind], h = H(x, z), at = (u, v) => (turn === 0 ? [x + u, z + v] : turn === 1 ? [x - v, z + u] : turn === 2 ? [x - u, z - v] : [x + v, z - u]);
    let lo = 1e9, hi = -1e9;
    const flat = Math.min(8, D.r);
    for (let a = -flat; a <= flat; a += 2) for (let b = -flat; b <= flat; b += 2) { const q = H(x + a, z + b); lo = Math.min(lo, q); hi = Math.max(hi, q); }
    if (lo <= WL || hi - lo > D.flat || h + 14 > sy || !BLOCKS[get(x, h, z)].solid || (kind === 'templo' && get(x, h, z) !== B.SAND)) continue;   // (ni en la boca de una cueva, ni un templo en una cumbre nevada)
    if (kind === 'cripta') { let low = 1e9; for (let u = -6; u <= 6; u += 2) for (let v = -14; v <= 2; v += 2) low = Math.min(low, H(...at(u, v))); if (low < h - 2 || low <= WL || h < 14) continue; }
    // Allanar y quitar árboles y plantas (en la cripta, solo por la entrada).
    const top = get(x, h, z), fill = top === B.SAND ? B.SAND : B.DIRT, R = kind === 'cripta' ? 4 : D.r, [ex, ez] = kind === 'cripta' ? at(0, 5) : [x, z];
    for (let a = -R - 3; a <= R + 3; a++) for (let b = -R - 3; b <= R + 3; b++) {
      const X = ex + a, Z = ez + b, inside = Math.max(Math.abs(a), Math.abs(b)) <= R;
      for (let y = h - 4; y <= h + 24; y++) { const id = get(X, y, Z), d = BLOCKS[id]; if ((inside && y > h) || (y > h - 4 && (d.plant || /^(Hojas|Tronco)/.test(d.name) || id === PLANTS.cactus))) set(X, y, Z, B.AIR); }
      if (inside) { set(X, h, Z, top); for (let y = h - 1; y > h - 9 && !BLOCKS[get(X, y, Z)].solid; y--) set(X, y, Z, fill); }
    }
    const s = { kind, x, y: h + 1, z, r: D.r, boxes: [], guards: [], k: [] }, put = (u, y, v, id) => { const [a, b] = at(u, v); set(a, h + y, b, id); };
    SITE_BUILD[kind](put, {
      rnd, mix: (q) => { let r = rnd(); for (const [id, p] of q) if ((r -= p) < 0) return id; return q[0][0]; },
      box: (u, y, v, d) => { put(u, y, v, DECOR2.chest + ((d + turn) % 4)); const [a, b] = at(u, v); s.boxes.push([a, h + y, b]); },
      guard: (t, u, y, v) => { const [a, b] = at(u, v); s.guards.push([t, a, h + y, b]); },
      at: (u, y, v) => { const [a, b] = at(u, v); s.gx = a; s.gy = h + y; s.gz = b; },
    });
    used[kind] = (used[kind] || 0) + 1; this.sites.push(s);
  }
  // Las tres piezas únicas, en tres sitios distintos: antes en los más difíciles.
  const hard = ['templo', 'cripta', 'campamento', 'torre', 'abandonada'];
  this.sites.slice().sort((a, b) => hard.indexOf(a.kind) - hard.indexOf(b.kind)).slice(0, 3).forEach((s, i) => { s.u = TREASURES[(i + (this.seed % 3) + 3) % 3]; });
  for (const c of this.homes || []) this.sites.push({ kind: 'casa', x: c[0], y: c[1], z: c[2], r: 1, boxes: [c], guards: [], k: [] });
};

class Places {
  constructor(game) { this.g = game; this.t = 0; }
  static clean(l) { return Array.isArray(l) ? l.filter((s) => s && SITES[s.kind] && [s.x, s.y, s.z].every(Number.isFinite) && Array.isArray(s.boxes) && Array.isArray(s.guards)).map((s) => Object.assign(s, { k: Array.isArray(s.k) ? s.k : [] })) : []; }
  static real(w) { return (w.sites || []).filter((s) => !SITES[s.kind].home); }
  // ¿Queda alguno que un mapa pueda enseñar?
  static hidden(w) { return Places.real(w).some((s) => !s.seen && !s.mapped); }
  static way(dx, dz) { const a = Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)); return ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'][(a + 8) % 8]; }

  // ---------- El anfitrión ----------
  update(dt) {
    const g = this.g, w = g.world;
    if (!w || !w.sites || !w.sites.length || (this.t -= dt) > 0) return;
    this.t = 0.5;
    const eyes = [{ pos: g.player.pos }];
    if (g.net.active) for (const a of g.net.avatars.values()) if (a.seen) eyes.push({ pos: a.target });
    const near = (x, z) => Math.min(...eyes.map((p) => Math.hypot(p.pos.x - x, p.pos.z - z)));
    let news = false;
    w.sites.forEach((s, i) => {
      const D = SITES[s.kind], d = near(s.x, s.z);
      if (d > PLACES.fill) return;
      if (!s.f && g.survival.on) { this.stock(s); news = true; }
      if (D.home) return;
      if (!s.seen && d < PLACES.see) { s.seen = 1; news = true; this.tellSeen(s); }
      if (!s.clean && g.monsters.on && d < PLACES.wake) this.wake(s, i, eyes);
    });
    if (news) this.changed();
  }
  // Los cofres, una sola vez.
  stock(s) {
    const g = this.g, w = g.world, D = SITES[s.kind];
    s.f = 1;
    s.boxes.forEach(([x, y, z], i) => {
      const key = g.cellKey(x, y, z), l = g.bag.chestAt(key);
      if (!isChest(w.get(x, y, z)) || l.some(Boolean)) return;
      const put = (name, n) => { const id = Bag.named(name); if (!(id > 0)) return; let at = (Math.random() * l.length) | 0; while (l[at]) at = (at + 1) % l.length; l[at] = Bag.heap(id, Math.min(n, Bag.max(id)), BLOCKS[id].tool && !TREASURES.includes(name) ? Math.floor(TOOLS.life(id) * Math.random() * 0.4) : 0); };
      for (const [name, a, b, p] of D.loot) if (Math.random() < p) put(name, between(a, b));
      if (!i && s.u) put(s.u, 1);
      w.chests.set(key, l);
      if (g.net.active) g.net.queue({ t: 'cs', l: [[key, Bag.pack(l)]] });
    });
  }
  // Los guardianes que falten, si no te caen encima.
  wake(s, i, eyes) {
    const g = this.g, M = g.monsters, live = new Set(M.list.filter((m) => m.site === i).map((m) => m.guard));
    s.guards.forEach(([type, x, y, z], j) => {
      if (live.has(j) || s.k.includes(j) || !MONSTERS[type] || eyes.some((p) => Math.hypot(p.pos.x - x, p.pos.y - y, p.pos.z - z) < 7)) return;
      const m = M.add(type, x + 0.5, y + 0.02, z + 0.5);
      if (g.mobs.collides(g.world, m, m.pos.x, m.pos.y, m.pos.z)) { const q = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [0, 0]].find(([a, b]) => !g.mobs.collides(g.world, m, x + 0.5 + a, y + 0.02, z + 0.5 + b)); if (q) { m.pos.x += q[0]; m.pos.z += q[1]; } else m.pos.y = g.world.heightMap[z * g.world.sx + x] + 1.02; }   // (si has construido ahí)
      m.site = i; m.guard = j; m.post = { x: x + 0.5, z: z + 0.5 };
    });
  }
  // Ha caído un guardián (monsters.js).
  fell(m) {
    const s = this.g.world.sites && this.g.world.sites[m.site];
    if (!s || s.clean || s.k.includes(m.guard)) return;
    s.k.push(m.guard);
    if (s.k.length >= s.guards.length) { s.clean = 1; this.tellClean(s); }
    this.changed();
  }
  changed() { const g = this.g; if (g.net.isHost) g.net.queue({ t: 'sts', l: g.world.sites }); if (g.mapOpen) { g.fillMapList(); g.drawMap(); } }
  tellSeen(s) { const g = this.g, P = g.player.pos; if (Math.hypot(P.x - s.x, P.z - s.z) > PLACES.see + 12) return; g.prog.count('vistos'); g.toast('Has descubierto: ' + SITES[s.kind].name + (s.clean || !g.monsters.on ? '' : '. Está vigilado')); if (g.survival.on) Guide.mark('explorar', g.bag); }
  tellClean(s) { const P = this.g.player.pos; if (Math.hypot(P.x - s.x, P.z - s.z) < 60) { Sound.pop(); this.g.prog.count('limpios'); this.g.bag.say(SITES[s.kind].name + ': limpio. Ya no volverá nadie'); } }

  // ---------- El mapa del tesoro y la bolsa de monedas ----------
  click() {
    const g = this.g, id = g.hotbar[g.slot], h = g.target;
    if (!g.survival.on || g.survival.dead || g.targetMob || g.targetCart || g.targetLift || (id !== SURV12.map && id !== SURV12.purse) || (h && !g.player.sneaking && (BLOCKS[h.id].interact || g.bag.usable(h.id)))) return false;
    if (g.mouseTimer > 0) return true;
    if (id === SURV12.purse) { g.bag.take(id, 1, g.slot); const n = between(10, 20); g.bag.earn(n); Sound.pop(); g.toast('+' + n + ' monedas'); return true; }
    if (!Places.hidden(g.world)) { g.toast(Places.real(g.world).length ? 'Ya conoces todos los sitios de este mundo' : 'En este mundo no hay sitios por descubrir'); return true; }
    g.bag.take(id, 1, g.slot);
    if (g.net.isClient) g.net.queue({ t: 'mq' }); else this.point(this.reveal(g.player.pos));
    return true;
  }
  // Marca el más cercano de los que no se conocen: su número, o -1.
  reveal(p) {
    const w = this.g.world;
    let best = -1, d = Infinity;
    (w.sites || []).forEach((s, i) => { const q = Math.hypot(s.x - p.x, s.z - p.z); if (!SITES[s.kind].home && !s.seen && !s.mapped && q < d) { d = q; best = i; } });
    if (best >= 0) { w.sites[best].mapped = 1; this.changed(); }
    return best;
  }
  point(i) {
    const g = this.g, s = g.world.sites && g.world.sites[i];
    if (!s) return;
    const dx = s.x - g.player.pos.x, dz = s.z - g.player.pos.z;
    Towns.beam(g, s, 30);
    g.toast('El mapa marca un sitio al ' + Places.way(dx, dz) + ', a ' + Math.round(Math.hypot(dx, dz)) + ' bloques. Lo tienes en tu mapa');
  }

  // ---------- La red ----------
  // sts: cómo están los sitios (go y to: el que ha marcado el mapa de ese invitado); mq: un invitado usa un mapa.
  remote(ev) {
    const g = this.g, w = g.world;
    if (!w) return;
    if (ev.t === 'mq' && g.net.isHost) {
      const a = g.net.avatars.get(ev.from), i = a ? this.reveal(a.target) : -1;
      if (i >= 0) g.net.queue({ t: 'sts', l: w.sites, to: ev.from, go: i }); else g.net.queue({ t: 'cr', to: ev.from, id: SURV12.map, n: 1 });
    } else if (ev.t === 'sts' && g.net.isClient) {
      const old = w.sites || [];
      w.sites = Places.clean(ev.l);
      w.sites.forEach((s, i) => { const o = old[i] || {}; if (s.seen && !o.seen && !SITES[s.kind].home) this.tellSeen(s); if (s.clean && !o.clean) this.tellClean(s); });
      if (g.mapOpen) { g.fillMapList(); g.drawMap(); }
      if (ev.to === g.net.id && Number.isInteger(ev.go)) this.point(ev.go);
    }
  }

  // ---------- El mapa ----------
  static draw(c, w, toScreen) {
    for (const s of Places.real(w)) {
      if (!s.seen && !s.mapped) continue;
      const [x, y] = toScreen(s.x + 0.5, s.z + 0.5), D = SITES[s.kind];
      c.lineWidth = 2; c.strokeStyle = '#000'; c.textAlign = 'center'; c.font = 'bold 15px "VT323", monospace';
      if (s.seen) { c.fillStyle = s.clean ? '#7a8a7a' : D.color; c.beginPath(); c.moveTo(x, y - 7); c.lineTo(x + 7, y); c.lineTo(x, y + 7); c.lineTo(x - 7, y); c.closePath(); c.fill(); c.stroke(); } else { for (const [k, q] of [[6, '#000'], [3, '#e03a30']]) { c.lineWidth = k; c.strokeStyle = q; c.beginPath(); c.moveTo(x - 6, y - 6); c.lineTo(x + 6, y + 6); c.moveTo(x + 6, y - 6); c.lineTo(x - 6, y + 6); c.stroke(); } }
      const t = s.seen ? D.name + (s.clean ? ' (limpio)' : '') : '¿Tesoro?';
      c.lineWidth = 3; c.strokeStyle = '#000'; c.strokeText(t, x, y + 20); c.fillStyle = '#fff'; c.fillText(t, x, y + 20);
    }
  }
}
