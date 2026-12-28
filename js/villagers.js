'use strict';

// =====================================================================
//  Vida de los pueblos: qué hace cada aldeano. De día pasean por las calles; al anochecer vuelven a su casa, cierran la puerta y
//  salen por la mañana; si llueve corren a cubierto; se asustan de rayos y explosiones; y se paran a mirar los fuegos
//  artificiales, los eclipses y lo que cruza el cielo.
//  - Casas: las busca el juego solo. Es casa lo que tiene techo y paredes y una puerta a la calle (de las que se abren a mano).
//    Cada aldeano se queda con una (m.casa: la celda de su puerta), que se guarda con la partida.
//  - Comportamientos: Villagers.acts, por orden de importancia. En cada momento manda el primero cuyo when dice que sí. Uno nuevo
//    (huir de un monstruo, trabajar...) es otra entrada en la lista: { name, when(V, m, E), run(V, m, dt, E) }.
//  - Lo lleva el anfitrión; a los invitados les llega dónde está cada uno (net.js). Los movimientos los hace Mobs (mobs.js).
// =====================================================================

const VILLAGE_CFG = {
  range: 40,        // hasta dónde se buscan casas alrededor del centro de cada pueblo
  rescan: 30,       // cada cuántos segundos se vuelven a buscar
  room: 400,        // celdas de suelo de un cuarto, como mucho (más: es una catedral, un almacén...)
  building: 12000,  // y de un edificio entero
  beds: 30,         // cuántos caben, como mucho, en un edificio
  stroll: 16,       // hasta dónde se pasea, desde el centro
  dusk: 0.5, late: 0.05,     // a qué hora vuelven a casa, y cuánto se retrasan los más trasnochadores (partes de día)
  party: 0.82,      // con el modo Año Nuevo no se van a la cama hasta después de las campanadas
};

class Villagers {
  constructor(game) { this.g = game; this.reset(); }
  reset() { this.work = new Map(); this.scoutW = null; this.jobT = 0; this.towns = new Map(); this.houses = new Map(); this.alias = new Map(); this.finder = null; this.world = null; this.E = null; this.envT = 0; this.doors = new Map(); this.alarms = []; this.time = 0; }

  // ---------- Pueblos y casas ----------
  // El pueblo de un aldeano: los que tienen el centro cerca comparten casas.
  townOf(m) {
    const h = m.home || (m.home = { x: m.pos.x, z: m.pos.z }), k = Math.round(h.x / 16) + ',' + Math.round(h.z / 16);
    let t = this.towns.get(k);
    if (!t) this.towns.set(k, (t = { x: h.x, z: h.z, houses: new Map(), wait: 0, scan: null, ready: false }));
    return t;
  }

  // Busca casas a R bloques alrededor de t, poco a poco (cada yield, un sitio donde se puede dejar). is(x, z): si esa columna cuenta.
  *scan(t, R = VILLAGE_CFG.range, is = null) {
    const w = this.world, found = new Map(), C = { rooms: new Map(), done: new Map() }, x0 = Math.max(2, Math.floor(t.x - R)), x1 = Math.min(w.sx - 3, Math.floor(t.x + R)), z0 = Math.max(2, Math.floor(t.z - R)), z1 = Math.min(w.sz - 3, Math.floor(t.z + R));
    if (!this.isDoor || this.doorCount !== BLOCKS.length) { this.isDoor = new Uint8Array(MAX_BLOCK_IDS); this.doorCount = BLOCKS.length; BLOCKS.forEach((d, i) => { if (d && PathFinder.isDoor(d) && !d.door.upper) this.isDoor[i] = 1; }); }
    found.seats = [];
    for (let z = z0; z <= z1; z++, yield) for (let x = x0; x <= x1; x++) {
      if (is && !is(x, z)) continue;
      const top = Math.min(w.sy - 4, Math.max(w.heightMap[z * w.sx + x], w.rainTop(x, z)) + 1);
      for (let y = 1, i = (w.sz + z) * w.sx + x; y <= top; y++, i += w.sx * w.sz) if (SEAT[w.data[i]]) { if (w.openSky(x, y + 1, z)) found.seats.push({ x, y, z }); } else if (this.isDoor[w.data[i]]) {
        const h = yield* this.building(x, y, z, C);
        yield;
        if (h && !found.has(h.key)) found.set(h.key, h);
      }
    }
    return found;
  }

  // El cuarto de la celda (x, y, z): lo que se anda sin pasar por ninguna puerta. { out (sale al aire libre, o es enorme), cells, doors } o
  // null si ahí no se cabe. C guarda lo ya mirado.
  room(x, y, z, C) {
    const w = this.world, F = this.finder, first = F.stand(x, y, z), id = (a, b, c) => (b * w.sz + c) * w.sx + a;
    if (!first || first.door) return null;
    const known = C.rooms.get(id(x, y, z));
    if (known) return known;
    const R = { out: false, cells: [[x, y, z]], doors: new Map() }, q = R.cells, seen = new Set([id(x, y, z)]);
    const add = (a, b, c) => { const k = id(a, b, c); if (seen.has(k)) return false; const s = F.stand(a, b, c); if (!s) return false; if (s.door) { R.doors.set(k, [a, b, c]); return false; } const o = C.rooms.get(k); if (o && o.out) R.out = true; seen.add(k); q.push([a, b, c]); return true; };
    for (let i = 0; i < q.length && !R.out; i++) {
      const [a, b, c] = q[i];
      if (w.openSky(a, b + 1, c) || q.length > VILLAGE_CFG.room) { R.out = true; break; }
      for (const [ex, ez] of DIR_XZ) for (let e = 1; e >= -2; e--) if (add(a + ex, b + e, c + ez)) break;
    }
    for (const k of seen) if (!C.rooms.has(k)) C.rooms.set(k, R);
    return R;
  }
  // Los dos lados de una puerta: [{ R (su cuarto), at (la celda de al lado) }, ...] (null donde no se cabe).
  sides(x, y, z, C) {
    const d = BLOCKS[this.world.get(x, y, z)].door;
    return [d.facing, (d.facing + 2) % 4].map((k) => { const [dx, dz] = DIR_XZ[k]; for (const e of [0, -1, 1]) { const R = this.room(x + dx, y + e, z + dz, C); if (R) return { R, at: { x: x + dx, y: y + e, z: z + dz } }; } return null; });
  }

  // El edificio al que da la puerta (x, y, z), con todos sus cuartos, o null: { key, door (la de la calle que lo nombra), front (la celda de
  // fuera), doors (todas las de la calle), inside (sitios donde dormir), size, who }. Cuenta una vez, tenga las puertas que tenga.
  *building(x, y, z, C = { rooms: new Map(), done: new Map() }) {
    const F = this.finder, st = F.stand(x, y, z);
    if (!st || !st.door) return null;
    const S = this.sides(x, y, z, C), start = S.find((s) => s && !s.R.out);
    if (!start) return null;
    if (C.done.has(start.R)) return C.done.get(start.R);
    const rooms = [start.R], street = new Map();
    let size = 0;
    for (let i = 0; i < rooms.length; i++) {
      if ((size += rooms[i].cells.length) > VILLAGE_CFG.building) break;
      for (const [k, d] of rooms[i].doors) {
        const [a, b] = this.sides(d[0], d[1], d[2], C);
        yield;
        if (!a || !b) continue;
        if (a.R.out !== b.R.out) street.set(k, { door: { x: d[0], y: d[1], z: d[2] }, front: (a.R.out ? a : b).at });
        else if (!a.R.out) for (const s of [a, b]) if (!rooms.includes(s.R)) rooms.push(s.R);
      }
    }
    let h = null;
    const w_ = this.world;
    if (street.size && size >= 3) {
      const out = [...street.entries()].sort((p, q) => p[0] - q[0]).map((e) => e[1]), name = (d) => d.x + ',' + d.y + ',' + d.z, { door, front } = out[0], cells = new Map();
      for (const R of rooms) for (const c of R.cells) cells.set(c.join(), c);
      // Dónde dormir: lejos de las puertas de la calle y sin amontonarse. Hasta 4 en una casa normal; en un edificio grande, uno más cada 20 celdas.
      const far = [...cells.values()].map((c) => [Math.min(...out.map((o) => Math.hypot(c[0] - o.door.x, (c[1] - o.door.y) * 2, c[2] - o.door.z))), c]).sort((p, q) => q[0] - p[0]), n = Math.min(VILLAGE_CFG.beds, Math.max(1, Math.min(4, Math.floor(cells.size / 5))) + Math.max(0, Math.floor((cells.size - 60) / 20))), inside = [];
      // Primero las camas; el resto duerme en el suelo.
      for (const c of cells.values()) if (inside.length < VILLAGE_CFG.beds && this.bedAt(c[0], c[1], c[2])) inside.push({ x: c[0], y: c[1], z: c[2], bed: true });
      const beds = inside.length;
      for (const gap of n > 4 ? [5, 3, 1.3] : [1.3]) for (const [r, c] of far) { if (inside.length >= n || (r < 1.5 && inside.length)) break; if (BLOCKS[w_.get(c[0], c[1], c[2])].bed) continue; if (inside.every((s) => Math.hypot(s.x - c[0], (s.y - c[1]) * 2, s.z - c[2]) > gap)) inside.push({ x: c[0], y: c[1], z: c[2] }); }
      h = { key: name(door), door, front, doors: out.map((o) => name(o.door)), inside, beds, size: cells.size, who: [] };
    }
    for (const R of rooms) C.done.set(R, h);
    return h;
  }
  // Lo mismo, de una vez (para una puerta suelta).
  house(x, y, z) { const it = this.building(x, y, z); for (;;) { const r = it.next(); if (r.done) return r.value; } }

  // De qué pueblo es una casa (null: de ninguno).
  townKey(list, h) {
    const n = list ? list.length : 0;
    if (h.tk && h.tk.list === list && h.tk.n === n && h.tk.v === Towns.version) return h.tk.key;
    let key = null;
    for (const k of h.doors) { const [x, , z] = k.split(','), v = Towns.at(list, +x + 0.5, +z + 0.5); if (v) { key = Towns.key(v); break; } }
    h.tk = { list, n, v: Towns.version, key };
    return key;
  }

  updateTowns(dt) {
    for (const t of this.towns.values()) {
      if (t.scan || (t.wait -= dt) > 0) continue;
      t.scan = this.scan(t);
    }
    const end = performance.now() + 1;
    for (const t of this.towns.values()) while (t.scan && performance.now() < end) {
      const r = t.scan.next();
      if (!r.done) continue;
      // (la misma casa la pueden ver varios centros: todos comparten su ficha, para no meter a más gente de la que cabe)
      for (const [k, h] of r.value) { const old = this.houses.get(k); if (old) { const who = old.who; r.value.set(k, Object.assign(old, h, { who })); } else this.houses.set(k, h); for (const d of h.doors) this.alias.set(d, k); }
      // Una casa que ya no está: si solo ha perdido la puerta que le daba nombre, los suyos siguen en ella.
      for (const [k, h] of t.houses) if (!r.value.has(k)) {
        this.houses.delete(k);
        const now = h.doors.map((d) => this.alias.get(d)).find((q) => q !== k && r.value.has(q));
        for (const d of h.doors) if (this.alias.get(d) === k) { if (now) this.alias.set(d, now); else this.alias.delete(d); }
      }
      t.houses = r.value; t.seats = r.value.seats; t.scan = null; t.wait = VILLAGE_CFG.rescan * (0.8 + 0.4 * Math.random()); t.ready = true;
    }
  }

  // Listo para el mundo en el que se está.
  attach() { const w = this.g.world; if (w && this.world !== w) { this.reset(); this.world = w; this.finder = new PathFinder(w); } return !!w; }

  // Cuenta las casas de un pueblo (towns.js) y para cuántos hay sitio, poco a poco: { homes, room }.
  *census(list, key) {
    const seen = new Map(), town = Towns.group(list, key), is = (x, z) => { const v = Towns.at(list, x + 0.5, z + 0.5); return !!v && Towns.key(v) === key; };
    for (const v of town) for (const [k, h] of yield* this.scan(v, Towns.radius(v), is)) if (this.townKey(list, h) === key) seen.set(k, h);
    return { homes: seen.size, beds: [...seen.values()].reduce((n, h) => n + h.beds, 0), room: [...seen.values()].reduce((n, h) => n + h.inside.length, 0) };
  }

  // La casa de m: la suya si sigue ahí; si no, la libre más cercana de su pueblo (menos las que no ha podido alcanzar). Una que le hayan
  // asignado (m.fija) vale esté donde esté.
  houseOf(m) {
    const t = this.townOf(m);
    if (!t.ready) return null;
    const list = this.world.villages, v = Towns.at(list, m.home.x, m.home.z), mine = v && Towns.key(v), ok = (q) => !mine || this.townKey(list, q) === mine;
    if (m.casa && this.alias.has(m.casa)) m.casa = this.alias.get(m.casa);
    let h = m.casa && (t.houses.get(m.casa) || this.houses.get(m.casa));   // (la zona de al lado puede haberla visto antes)
    if (h && (m.fija || (!(m.bad && m.bad.has(h.key)) && ok(h)))) { if (!h.who.includes(m)) { h.who = h.who.filter((o) => o.mesh && o.casa === h.key); h.who.push(m); } return h; }
    m.fija = false;
    if (m.noHouse > this.time) return null;
    const used = (q) => (q.who = q.who.filter((o) => o.mesh && o.casa === q.key)).length;
    h = null; m.casa = null;
    let best = Infinity;
    const from = m.job && JOBS[m.job].barracks ? { pos: m.home } : m;   // (los soldados, cerca de su cartel)
    for (const q of t.houses.values()) { if (m.bad && m.bad.has(q.key)) continue; const n = used(q); if (n >= q.inside.length) continue; const d = Math.hypot(q.door.x - from.pos.x, q.door.z - from.pos.z) + n * (from === m ? 12 : 1) + (n >= q.beds ? 25 : 0);   // (mejor donde quede una cama)
      if (d < best && ok(q)) { best = d; h = q; } }
    if (!h) { m.noHouse = this.time + 20; m.bad = null; return null; }
    m.casa = h.key; h.who.push(m);
    return h;
  }
  // Le da a m el edificio de la puerta (x, y, z), elegido a mano: { h, moved (a cuántos ha habido que mudar) } o { error }. Pasa a vivir allí
  // del todo: pasea por la zona y es de ese pueblo. Si está lleno, se muda alguno de los que lo eligieron por su cuenta.
  assign(m, x, y, z) {
    this.attach();
    let h = this.house(x, y, z);
    if (!h) return { error: 'Eso no vale de casa: hace falta techo, paredes y una puerta a la calle' };
    const old = this.houses.get(h.key);
    if (old) h = Object.assign(old, h, { who: old.who }); else this.houses.set(h.key, h);
    for (const d of h.doors) this.alias.set(d, h.key);
    const in_ = this.g.mobs.list.filter((o) => o !== m && o.casa && (this.alias.get(o.casa) || o.casa) === h.key), guests = in_.filter((o) => !o.fija);
    let moved = 0;
    while (in_.length - moved >= h.inside.length) { const o = guests.pop(); if (!o) return { error: 'Está llena: ya viven ahí ' + in_.length + ', asignados por ti' }; o.casa = null; o.noHouse = 0; this.stop(o); moved++; }
    for (const q of this.houses.values()) q.who = q.who.filter((o) => o !== m);
    h.who = h.who.filter((o) => o.casa === h.key);
    this.stop(m); m.casa = h.key; m.fija = true; m.bad = null; m.lost = 0; m.home = { x: h.front.x + 0.5, z: h.front.z + 0.5 };
    h.who.push(m); this.townOf(m).houses.set(h.key, h);
    return { h, moved };
  }
  // Que vuelva a elegir él.
  free(m) { m.fija = false; m.casa = null; m.bad = null; m.lost = 0; m.noHouse = 0; this.stop(m); }

  spotOf(m, h) { return h.inside[Math.max(0, h.who.indexOf(m)) % h.inside.length]; }

  // ---------- Lo que pasa alrededor ----------
  // Un susto (un rayo, una explosión) en (x, z) que se nota a r bloques.
  alarm(x, z, r) { if (this.world) this.alarms.push({ x, z, r }); }

  // Lo que ven todos: la hora, la lluvia y lo que haya en el cielo. Cada cuarto de segundo.
  look() {
    const g = this.g, t = g.time.mode in FIXED_HOURS ? FIXED_HOURS[g.time.mode] : g.time.t, W = g.weather, party = g.time.decor === 'nochevieja', E = { t, party, fixed: g.time.mode in FIXED_HOURS, rain: W.raining && W.intensity > 0.3 && (!W.winter || W.stormLevel > 0.5), sky: null };
    const S = g.decor.sleigh, r = g.rockets && g.rockets[g.rockets.length - 1], ec = Firmament.eclipse(g.time);
    if (r) this.boom = { x: r.x, y: r.top, z: r.z, until: this.time + 4 };
    if (this.boom && this.boom.until > this.time) E.sky = this.boom;
    else if (S) E.sky = S.mesh.position;
    else if (ec.sun !== null || ec.moon !== null) { const a = t * Math.PI * 2, k = ec.sun !== null ? 1 : -1; E.far = [Math.cos(a) * k, Math.sin(a) * k]; }
    return E;
  }
  bedtime(m, E) {
    const late = (m.uid * 0.618) % 1, d = E.party ? VILLAGE_CFG.party : VILLAGE_CFG.dusk + 0.01 + late * VILLAGE_CFG.late;
    if (E.party && E.fixed) return false;
    return E.t > d || E.t < late * 0.02;
  }
  covered(m) { return !this.world.openSky(Math.floor(m.pos.x), Math.floor(m.pos.y + 1.4), Math.floor(m.pos.z)); }

  // ---------- Andar ----------
  // Que vaya a goal (una celda o una función, como PathFinder.find). Devuelve 'busy' (pensando o andando), 'here' o 'fail'.
  go(m, goal, key, o) {
    const T = m.trip;
    if (T && T.key === key) { if (T.state === 'think' || T.state === 'walk') return 'busy'; return T.state; }
    this.stop(m); this.rise(m);
    const trip = (m.trip = { key, state: 'think', path: null, i: 0, stuck: 0, best: Infinity, tries: T && T.key === key ? T.tries : 0, goal, o });
    this.ask(m, trip);
    return 'busy';
  }
  ask(m, trip) {
    trip.state = 'think';
    trip.job = this.finder.find({ x: m.pos.x, y: m.pos.y, z: m.pos.z }, trip.goal, (path) => { trip.job = null; if (m.trip !== trip) return; trip.path = path; trip.i = 0; trip.best = Infinity; trip.stuck = 0; trip.state = path ? 'walk' : 'fail'; }, trip.o);
  }
  stop(m) { if (m.trip && m.trip.job) this.finder.cancel(m.trip.job); m.trip = null; }

  // Un paso por su camino: deja el rumbo en m.yaw. true si anda.
  follow(m, dt) {
    const T = m.trip;
    if (!T || T.state !== 'walk') return false;
    const n = T.path[T.i];
    if (!n) { T.state = 'here'; return false; }
    const dx = n.x + 0.5 - m.pos.x, dz = n.z + 0.5 - m.pos.z, d = Math.hypot(dx, dz), last = T.i === T.path.length - 1, tight = n.door || last || (T.path[T.i + 1] && T.path[T.i + 1].door) || (T.i && T.path[T.i - 1].door);
    if (d < (tight ? 0.13 : 0.32) && Math.abs(n.y + n.h - m.pos.y) < 1.2) { T.i++; T.best = Infinity; T.stuck = 0; if (last) { T.state = 'here'; return false; } return true; }
    // Atascado (algo se ha movido, o han construido en medio): vuelve a buscar; a la tercera, lo deja.
    if (d < T.best - 0.04) { T.best = d; T.stuck = 0; } else if ((T.stuck += dt) > 1.6) { if (++T.tries > 3) { T.state = 'fail'; return false; } this.ask(m, T); return false; }
    for (let i = T.i; i <= T.i + 1 && i < T.path.length; i++) if (T.path[i].door && Math.hypot(T.path[i].x + 0.5 - m.pos.x, T.path[i].z + 0.5 - m.pos.z) < 1.7) this.openDoor(T.path[i]);
    const want = Math.atan2(-dx, -dz), turn = Math.atan2(Math.sin(want - m.yaw), Math.cos(want - m.yaw));
    m.yaw += turn * Math.min(1, dt * 12);
    return Math.abs(turn) < 1.2;
  }

  openDoor(c) {
    const g = this.g, w = this.world, d = BLOCKS[w.get(c.x, c.y, c.z)], k = c.x + ',' + c.y + ',' + c.z;
    if (!PathFinder.isDoor(d)) return;
    const mine = this.doors.get(k);
    if (mine) mine.t = 0.8;
    if (d.door.open) return;
    const leaf = g.doorLeaf(c.x, c.y, c.z);
    for (const l of leaf) g.setDoorStack(l.x, l.ys, l.z, true);
    this.doors.set(k, { x: c.x, y: c.y, z: c.z, t: 0.8 });
    this.creak(c, true);
  }
  // Cierran las puertas que han abierto ellos, cuando no queda nadie en medio.
  closeDoors(dt) {
    const g = this.g, w = this.world, P = g.player.pos;
    for (const [k, d] of this.doors) {
      if ((d.t -= dt) > 0) continue;
      const near = (p) => Math.abs(p.y - d.y) < 2 && Math.hypot(p.x - d.x - 0.5, p.z - d.z - 0.5) < 1.15;
      if (near(P) || g.mobs.list.some((m) => near(m.pos)) || (g.net.active && [...g.net.avatars.values()].some((a) => near(a.pos)))) { d.t = 0.3; continue; }
      this.doors.delete(k);
      const b = BLOCKS[w.get(d.x, d.y, d.z)];
      if (!PathFinder.isDoor(b) || !b.door.open) continue;
      for (const l of g.doorLeaf(d.x, d.y, d.z)) g.setDoorStack(l.x, l.ys, l.z, false);
      this.creak(d, false);
    }
  }
  creak(d, open) { const p = this.g.player.pos; if (Math.hypot(p.x - d.x, p.y - d.y, p.z - d.z) < 14) Sound.door(open); }

  // ---------- En cada fotograma ----------
  update(dt) {
    const g = this.g, w = g.world;
    if (!w) return;
    this.attach();
    this.time += dt;
    if ((this.envT -= dt) <= 0 || !this.E) { this.envT = 0.25; this.E = this.look(); }
    for (const a of this.alarms) for (const m of g.mobs.list) if (m.type === 'villager' && Math.hypot(m.pos.x - a.x, m.pos.z - a.z) < a.r) { m.fear = 9 + Math.random() * 6; m.from = a; }
    this.alarms.length = 0;
    this.updateTowns(dt); this.jobsTick(dt); this.finder.update(); this.closeDoors(dt);
  }

  // Lo llama Mobs.update por cada aldeano cercano: { walk, run } (si anda y a qué paso).
  drive(m, dt) {
    const E = this.E;
    if (!E || this.world !== this.g.world) return null;
    // Vuelve a verse tras un rato lejos (parado): donde le toca estar a esta hora.
    if (m.away > 15) this.catchUp(m, E);
    m.away = 0;
    if (m.fear > 0) m.fear -= dt;
    m.look = 0; m.hold = m.talk = m.wave = m.drink = false;
    let act = null;
    for (const a of Villagers.acts) if (a.when(this, m, E)) { act = a; break; }
    if (m.act !== act.name) { m.act = act.name; m.actT = 0; this.townOf(m); this.stop(m); m.rest = 0; m.spot = null; m.work = 0; this.rise(m); m.chair = null; m.chat = null; m.hailT = 0; }
    m.actT += dt;
    const run = act.run(this, m, dt, E) || 1, walk = !m.hold && this.follow(m, dt);
    this.settle(m, dt);
    return { walk, run };
  }
  catchUp(m, E) {
    const h = this.houseOf(m);
    if (!h) return;
    const duty = this.duty(m, E), W = duty === 'work' && this.work.get(m.post), post = W && W.spots && this.spotFor(m, W), night = duty === 'sleep' || (duty !== 'work' && this.bedtime(m, E)), s = post || (night ? this.spotOf(m, h) : Math.abs(m.pos.x - h.door.x) + Math.abs(m.pos.z - h.door.z) < 14 && this.covered(m) ? h.front : null);
    if (!s) return;
    this.stop(m); this.rise(m); m.pos.set(s.x + 0.5, s.y + (this.finder.stand(s.x, s.y, s.z) || { h: 0 }).h + 0.01, s.z + 0.5); m.vel.set(0, 0, 0);
  }

  // A su casa. 'busy', 'here' o 'fail' (no tiene, o no llega).
  goHome(m) {
    const h = this.houseOf(m);
    if (!h) return this.townOf(m).ready ? 'fail' : 'busy';
    if (m.lost > this.time) return 'fail';
    const s = this.spotOf(m, h), r = this.go(m, s, 'casa' + s.x + ',' + s.y + ',' + s.z);
    // (a la asignada a mano no renuncia: lo vuelve a intentar al rato)
    if (r === 'fail' && m.fija) { m.lost = this.time + 40; this.stop(m); return 'fail'; }
    if (r === 'fail') { (m.bad = m.bad || new Set()).add(h.key); m.casa = null; this.stop(m); }
    return r === 'fail' ? 'busy' : r;
  }
  // A dormir: en su cama, si la tiene.
  // (dormido, solo lo repasa de vez en cuando)
  sleep(m) { if (m.perch && m.nap > this.time) return; m.nap = this.time + 0.7 + Math.random() * 0.6; const r = this.goHome(m); if (r === 'here') this.lie(m, this.spotOf(m, this.houseOf(m))); else if (r === 'fail') this.goCover(m); }
  // Al sitio cubierto más cercano (un soportal, un portal...).
  goCover(m) {
    const w = this.world;
    if (this.covered(m) && !(m.trip && m.trip.state === 'walk')) return 'here';
    return this.go(m, (x, y, z, n) => !n.st.door && !w.openSky(x, y + 1, z), 'cubierto', { nodes: 2500 });
  }
}

// Lo que pueden hacer, por orden: manda el primero que toque. (run devuelve a qué paso: 1, andando.)
Villagers.acts = [
  { name: 'susto',    // un rayo o una explosión cerca: a casa (o a cubierto), corriendo
    when: (V, m, E) => m.fear > 0 && !(m.job && JOBS[m.job].brave && V.duty(m, E) === 'work'),
    run(V, m) { if (V.goHome(m) === 'fail' && V.goCover(m) === 'fail') { m.panic = Math.min(4, m.fear); m.fear = 0; } return 2.4; } },
  { name: 'lluvia',
    when: (V, m, E) => E.rain && !V.steady(m, E) && V.world.biomeAt(Math.floor(m.pos.x), Math.floor(m.pos.z)) !== BIOME.DESERT,
    run(V, m) { if (m.dryUp || V.goHome(m) === 'fail') { m.dryUp = true; if (V.goCover(m) === 'fail') m.dryUp = false; } return V.covered(m) ? 1 : 2; } },
  { name: 'cielo',    // algo que mirar arriba: se para y levanta la cabeza
    when(V, m, E) {
      if (V.steady(m, E)) return false;
      if (!E.sky && !E.far) { m.seen = 0; return false; }
      if (E.sky && Math.hypot(E.sky.x - m.pos.x, E.sky.z - m.pos.z) > 130) return false;
      return V.world.openSky(Math.floor(m.pos.x), Math.floor(m.pos.y + 1.2), Math.floor(m.pos.z));
    },
    run(V, m, dt, E) {
      const dx = E.sky ? E.sky.x - m.pos.x : E.far[0], dz = E.sky ? E.sky.z - m.pos.z : 0, dy = E.sky ? E.sky.y - m.pos.y - 1.7 : E.far[1], want = Math.atan2(-dx, -dz);
      m.hold = true; m.yaw += Math.atan2(Math.sin(want - m.yaw), Math.cos(want - m.yaw)) * Math.min(1, dt * 4);
      m.look = Math.max(0, Math.min(1.1, Math.atan2(dy, Math.hypot(dx, dz) || 0.01)));
    } },
  { name: 'casa',     // de noche
    when: (V, m, E) => V.bedtime(m, E),
    run(V, m) { V.sleep(m); return 1.15; } },
  { name: 'paseo',    // a un sitio del pueblo, un rato parado, y a otro
    when: () => true,
    run(V, m, dt) {
      const s = m.trip && m.trip.state;
      m.dryUp = false;
      if (V.hail(m, dt) || V.gossip(m, dt) || s === 'think' || s === 'walk') return 1;
      if (s === 'here' && m.chair && !m.perch) V.sit(m);
      if (s === 'here' && m.counter && m.rest > 0) { m.talk = true; V.turnTo(m, m.counter.fx, m.counter.fz, dt); }   // (comprando)
      if (!(m.rest > 0)) m.rest = s === 'fail' ? 1 + Math.random() * 2 : 3 + Math.random() * 9;
      if ((m.rest -= dt) > 0) return 1;
      const t = V.townOf(m), w = V.world, R = Math.random, a = R() * Math.PI * 2, d = Math.sqrt(R()) * VILLAGE_CFG.stroll, x = Math.floor(m.home.x + Math.cos(a) * d), z = Math.floor(m.home.z + Math.sin(a) * d);
      let c = R() < 0.4 ? V.shopNear(m) : null;   // (de compras)
      m.counter = c; m.chair = !c && R() < LEISURE.bench ? V.seatNear(m) : null;
      if (m.chair) c = m.chair.front; else if (!c && R() < LEISURE.visit) c = V.visit(m);
      if (!c && R() < 0.35 && t.houses.size) { const l = [...t.houses.values()].filter((h) => Math.hypot(h.front.x - m.home.x, h.front.z - m.home.z) < VILLAGE_CFG.stroll * 1.7); if (l.length) c = l[R() * l.length | 0].front; }   // (a la puerta de alguien)
      if (!c && x > 1 && z > 1 && x < w.sx - 2 && z < w.sz - 2) for (let y = Math.min(w.sy - 5, Math.floor(m.pos.y) + 4); y > m.pos.y - 8; y--) if (V.finder.stand(x, y, z) && w.openSky(x, y + 1, z)) { c = { x, y, z }; break; }
      m.rest = 0; V.stop(m);
      if (c) V.go(m, c, 'paseo', { nodes: 3000 }); else m.rest = 0.5;
      return 1;
    } },
];
