'use strict';

// =====================================================================
//  Monstruos del modo survival: zombis, esqueletos, arañas y bandidos.
//  - Salen de noche al aire libre y en cuevas, lejos de los jugadores, en suelo natural y donde no llegue la luz de ningún bloque.
//    Al amanecer, los de la superficie se van. No se guardan con la partida ni rompen nada. En dificultad tranquila no hay.
//  - Los lleva el anfitrión (g.monsters.list, aparte de los animales); a los invitados les llega dónde están ('mz'), lo que les
//    pegan ('mh') y su botín ('cr', 'mn'), y ellos mandan sus golpes ('mg').
//  - Moverse y chocar, con lo de mobs.js; los caminos, con pathfind.js (sin abrir puertas); su figura, aquí, como en mobmodels.js.
//  Un tipo nuevo: otra entrada en MONSTERS, su figura en MOB_MODELS y su voz en audio.js.
// =====================================================================

// hp y dmg, en medios corazones. see: a cuánto ven; wait: segundos entre golpes; loot: [nombre, mínimo, máximo]; coins: monedas.
const MONSTERS = {
  zombi: { name: 'Zombi', w: 0.6, h: 1.9, speed: 2.1, hp: 20, dmg: 3, see: 18, wait: 1.1, reach: 1.5, sound: 'zombi', folk: true, loot: [['Tela', 0, 2]] },
  esqueleto: { name: 'Esqueleto', w: 0.55, h: 1.9, speed: 1.9, hp: 16, dmg: 3, see: 22, wait: 2.3, range: 15, keep: 6, sound: 'esqueleto', loot: [['Hueso', 1, 2]] },
  arana: { name: 'Araña', w: 1.1, h: 0.75, speed: 3.3, hp: 14, dmg: 2, see: 18, wait: 0.9, reach: 1.6, leap: true, climb: 4, sound: 'arana', loot: [['Hilo', 1, 2]] },
  bandido: { name: 'Bandido', w: 0.6, h: 1.9, speed: 2.9, hp: 20, dmg: 4, see: 24, wait: 0.9, reach: 1.7, sound: 'bandido', folk: true, group: [2, 3], loot: [['Hogaza de pan', 0, 1]], coins: [3, 8] },
};
const MONSTER_KINDS = Object.keys(MONSTERS);   // (por la red va el número: los nuevos, al final)
const MONSTER_CFG = {
  near: 24, far: 46,        // a qué distancia de un jugador salen
  gone: 70,                 // a partir de aquí desaparecen
  light: 0,                 // luz de bloques (antorchas, farolas) que aguantan para salir
  night: [0.53, 0.97],      // la noche, en partes de día
  dif: { normal: { max: 5, every: 4, hp: 1 }, dificil: { max: 10, every: 2, hp: 1.25 } },   // por jugador
  total: 24,
};
const MONSTER_DEATH = DEATHS.length;   // (la causa de muerte de cada uno: esta más su número)
DEATHS.push('Te ha matado un zombi', 'Te ha matado un esqueleto', 'Te ha matado una araña', 'Te ha matado un bandido');
DEATHS_OTHER.push('ha muerto a manos de un zombi', 'ha muerto por la flecha de un esqueleto', 'ha muerto por una araña', 'ha muerto a manos de un bandido');

// ---------- Sus figuras ----------
{
  const dim = (c, k) => c.map((v) => v * k);
  // Uno con dos piernas. o: { skin, top, legs, shoes, body, head (cajas de más), arm (de más en el brazo derecho), thin }.
  const biped = (o) => { const t = o.thin ? 0.055 : 0.1, b = o.thin ? 0.05 : 0.075; return {
    body: { at: [0, 0, 0], b: o.body },
    head: { at: [0, 1.72, 0], b: [[-0.21, -0.2, -0.21, 0.21, 0.22, 0.21, o.skin], ...o.head] }, hat: o.hat && { at: [0, 0, 0], b: o.hat },
    legs: [-0.12, 0.12].map((x) => ({ at: [x, 0.76, 0], b: [[-t, -0.62, -t, t, 0, t, o.legs], [-t - 0.01, -0.76, -t - 0.05, t + 0.01, -0.6, t + 0.01, o.shoes]] })),
    arms: [-1, 1].map((k) => ({ at: [k * 0.335, 1.43, 0], b: [[-b, -0.36, -b, b, 0.07, b, o.sleeve], [-b + 0.012, -0.7, -b + 0.012, b - 0.012, -0.34, b - 0.012, o.skin], ...(k > 0 ? o.arm || [] : [])] })),
    swing: 1,
  }; };
  MOB_MODELS.zombi = (p) => {
    const skin = p([[92, 138, 84], [108, 146, 96], [80, 122, 92]]), top = p([[62, 92, 120], [110, 74, 58], [92, 96, 74], [96, 66, 92]]), legs = p([[58, 54, 78], [74, 62, 48]]), rag = dim(top, 0.72);
    return biped({ skin, legs, shoes: dim(skin, 0.7), sleeve: top, body: [[-0.25, 0.74, -0.14, 0.25, 1.5, 0.14, top], [-0.1, 1.48, -0.09, 0.1, 1.56, 0.09, skin], [-0.255, 0.66, -0.145, -0.05, 0.8, 0.145, rag], [0.08, 0.7, -0.147, 0.255, 0.8, 0.147, rag], [-0.18, 1.02, -0.148, 0.0, 1.2, -0.138, skin], [0.1, 1.28, -0.147, 0.2, 1.4, -0.138, rag]],
      head: [[-0.15, -0.01, -0.217, -0.04, 0.06, -0.2, [24, 28, 22]], [0.04, -0.01, -0.217, 0.15, 0.06, -0.2, [24, 28, 22]], [-0.11, 0.01, -0.222, -0.075, 0.045, -0.21, [226, 70, 50]], [0.075, 0.01, -0.222, 0.11, 0.045, -0.21, [226, 70, 50]], [-0.1, -0.15, -0.217, 0.1, -0.09, -0.2, [40, 44, 34]], [-0.06, -0.12, -0.22, -0.02, -0.09, -0.21, [214, 210, 180]], [-0.216, 0.14, -0.216, 0.216, 0.226, 0.1, [48, 52, 36]], [-0.216, 0.02, 0.05, 0.05, 0.2, 0.216, [48, 52, 36]]] });
  };
  MOB_MODELS.esqueleto = (p) => {
    const bone = p([[222, 218, 200], [208, 206, 190], [226, 214, 184]]), dark = [44, 42, 40], wood = [118, 80, 46], ribs = [0, 1, 2, 3].map((i) => [-0.2 + i * 0.01, 1.4 - i * 0.13, -0.11, 0.2 - i * 0.01, 1.47 - i * 0.13, 0.11, bone]);
    return biped({ skin: bone, legs: bone, shoes: dim(bone, 0.86), sleeve: bone, thin: true, body: [[-0.045, 0.78, -0.04, 0.045, 1.54, 0.05, dim(bone, 0.85)], ...ribs, [-0.17, 0.72, -0.09, 0.17, 0.84, 0.09, bone]],
      head: [[-0.15, -0.02, -0.217, -0.04, 0.08, -0.2, dark], [0.04, -0.02, -0.217, 0.15, 0.08, -0.2, dark], [-0.025, -0.08, -0.216, 0.025, -0.03, -0.2, dark], [-0.14, -0.17, -0.216, 0.14, -0.12, -0.2, dark], ...[-0.09, -0.03, 0.03, 0.09].map((x) => [x - 0.012, -0.18, -0.219, x + 0.012, -0.11, -0.21, bone])],
      arm: [[-0.02, -1.05, -0.1, 0.02, -0.3, -0.06, wood], [-0.02, -1.2, -0.02, 0.02, -1.02, 0.03, wood], [-0.02, -0.33, -0.02, 0.02, -0.15, 0.03, wood], [-0.006, -1.18, 0.02, 0.006, -0.17, 0.03, [230, 226, 214]]] });
  };
  MOB_MODELS.arana = (p) => {
    const c = p([[48, 42, 44], [70, 52, 40], [40, 44, 56]]), l = dim(c, 0.8), red = [214, 44, 40], hair = dim(c, 1.35);
    const leg = (k, z, a) => ({ at: [k * 0.2, 0.42, z], b: [[k > 0 ? 0 : -0.46, 0.0, -0.04 + a, k > 0 ? 0.46 : 0, 0.08, 0.04 + a, l], [k > 0 ? 0.4 : -0.48, -0.42, -0.035 + a * 1.6, k > 0 ? 0.48 : -0.4, 0.08, 0.035 + a * 1.6, c]] });
    return { body: { at: [0, 0, 0], b: [[-0.22, 0.3, -0.25, 0.22, 0.6, 0.15, c], [-0.36, 0.26, 0.12, 0.36, 0.78, 0.85, c], [-0.3, 0.76, 0.2, 0.3, 0.82, 0.76, hair], [-0.08, 0.815, 0.3, 0.08, 0.83, 0.62, red]] },
      head: { at: [0, 0.46, -0.24], b: [[-0.21, -0.15, -0.34, 0.21, 0.16, 0, c], ...[[-0.15, 0.03], [-0.05, 0.06], [0.05, 0.06], [0.15, 0.03]].map(([x, y]) => [x - 0.032, y - 0.03, -0.352, x + 0.032, y + 0.035, -0.33, red]), [-0.12, -0.24, -0.36, -0.05, -0.1, -0.28, [222, 214, 200]], [0.05, -0.24, -0.36, 0.12, -0.1, -0.28, [222, 214, 200]]] },
      legs: [-1, 1].flatMap((k) => [[-0.2, -0.14], [-0.07, -0.05], [0.05, 0.05], [0.16, 0.14]].map(([z, a]) => leg(k, z, a))), swing: 0.7 };
  };
  MOB_MODELS.bandido = (p) => {
    const skin = p([[222, 172, 134], [186, 130, 94], [238, 196, 164]]), cloth = p([[64, 56, 52], [58, 66, 52], [74, 50, 48]]), hood = dim(cloth, 0.75), scarf = p([[150, 40, 38], [46, 78, 110], [150, 118, 50]]), steel = [196, 200, 208];
    return biped({ skin, legs: [62, 52, 44], shoes: [40, 30, 24], sleeve: cloth, body: [[-0.26, 0.74, -0.15, 0.26, 1.5, 0.15, cloth], [-0.28, 0.5, -0.17, 0.28, 0.88, 0.17, hood], [-0.285, 0.84, -0.176, 0.285, 0.92, 0.176, [96, 62, 36]], [-0.05, 0.83, -0.19, 0.05, 0.93, -0.17, [214, 170, 58]], [-0.28, 1.36, -0.18, 0.28, 1.52, 0.18, hood], [-0.27, 0.95, 0.13, 0.27, 1.45, 0.2, hood]],
      head: [[-0.15, 0.0, -0.217, -0.04, 0.06, -0.2, [246, 244, 238]], [0.04, 0.0, -0.217, 0.15, 0.06, -0.2, [246, 244, 238]], [-0.1, 0.0, -0.222, -0.05, 0.06, -0.21, [40, 34, 30]], [0.05, 0.0, -0.222, 0.1, 0.06, -0.21, [40, 34, 30]], [-0.222, -0.21, -0.224, 0.222, -0.03, 0.05, scarf]],
      hat: [[-0.245, 0.1, -0.24, 0.245, 0.27, 0.25, hood], [-0.245, -0.22, -0.12, -0.212, 0.12, 0.25, hood], [0.212, -0.22, -0.12, 0.245, 0.12, 0.25, hood], [-0.245, -0.22, 0.2, 0.245, 0.14, 0.252, hood]],
      arm: [[-0.022, -0.72, -0.72, 0.022, -0.64, -0.08, steel], [-0.06, -0.72, -0.13, 0.06, -0.64, -0.09, [90, 70, 40]], [-0.02, -0.71, -0.09, 0.02, -0.65, 0.12, [84, 54, 32]]] });
  };
}

class Monsters {
  constructor(game) {
    this.g = game; this.list = []; this.group = new THREE.Group(); game.scene.add(this.group);
    this.auto = true;    // (las pruebas la quitan para poner los suyos)
    this.clear();
  }
  clear() { for (const m of this.list || []) this.drop(m); this.list = []; this.spawnT = 3; this.world = null; this.finder = null; this.lightT = 0; }
  drop(m) { if (!m.mesh) return; this.group.remove(m.mesh); for (const x of m.mats) x.dispose(); m.mesh = null; }
  remove(m) { const i = this.list.indexOf(m); if (i >= 0) { this.drop(m); this.list.splice(i, 1); } if (this.finder && m.job) this.finder.cancel(m.job); }

  add(type, x, y, z, variant) {
    const m = new Mob(type, x, y, z, Math.random() * Math.PI * 2), d = MONSTERS[type], D = MONSTER_CFG.dif[this.g.survival.dif()];
    if (Number.isInteger(variant)) m.variant = variant;
    Object.assign(m, { def: d, monster: true, hp: Math.round(d.hp * (D ? D.hp : 1)), cool: 0.5, thinkT: Math.random() * 0.4, foe: null, path: null, pi: 0, pathT: 0, swing: 0, stun: 0, soundT: 2 + Math.random() * 10 });
    MobModels.build(m); this.group.add(m.mesh); m.mesh.position.copy(m.pos); this.list.push(m);
    return m;
  }

  // ---------- Cuándo y dónde salen ----------
  get on() { return this.g.survival.on && CONFIG.survival.monsters !== false && !!MONSTER_CFG.dif[this.g.survival.dif()]; }
  static hour(g) { return g.time.mode in FIXED_HOURS ? FIXED_HOURS[g.time.mode] : g.time.t; }
  static isNight(g) { const t = Monsters.hour(g); return t > MONSTER_CFG.night[0] && t < MONSTER_CFG.night[1]; }

  // Los jugadores: [{ id (0: el de aquí), pos }].
  players() {
    const g = this.g, l = [];
    if (g.survival.on && !g.survival.dead) l.push({ id: 0, pos: g.player.pos, sneak: g.player.sneaking });
    if (g.net.active) for (const [id, a] of g.net.avatars) if (a.seen && !(a.deadT > performance.now())) l.push({ id, pos: a.target });
    return l;
  }
  // Suelo natural: ni calles, ni casas, ni tejados.
  natural(id) {
    if (!this.soil) this.soil = new Set([B.GRASS, B.DIRT, B.SAND, B.GRAVEL, B.STONE, B.COAL_ORE, B.IRON_ORE, B.GOLD_ORE, B.GRANITE, B.DIORITE, B.ANDESITE, SURV12.copperOre, SURV12.diamondOre, STONE2.deepslate, STONE2.tuff, STONE2.calcite, ...BLOCKS.map((d, i) => (d && (d.grassLike || /^(Bloque de nieve|Podzol|Tierra gruesa|Barro|Arena roja|Micelio)$/.test(d.name)) ? i : -1))]);
    return this.soil.has(id);
  }
  dark(x, y, z) { const w = this.g.world; return w.lightAt(x, y, z) <= MONSTER_CFG.light && w.lightAt(x, y + 1, z) <= MONSTER_CFG.light; }

  // Un sitio alrededor de P, o null: { x, y, z, h, out }.
  place(P, all, night) {
    const w = this.g.world, C = MONSTER_CFG, a = Math.random() * Math.PI * 2, r = C.near + Math.random() * (C.far - C.near), x = Math.floor(P.x + Math.cos(a) * r), z = Math.floor(P.z + Math.sin(a) * r);
    if (x < 2 || z < 2 || x >= w.sx - 2 || z >= w.sz - 2) return null;
    let y = -1, out = night && Math.random() < 0.7;
    if (out) y = w.heightMap[z * w.sx + x] + 1;
    else { const y0 = Math.floor(P.y) + 14 - (Math.random() * 6 | 0); for (let k = Math.min(w.sy - 4, y0); k > Math.max(1, P.y - 16); k--) if (w.get(x, k, z) === B.AIR && w.get(x, k + 1, z) === B.AIR && this.natural(w.get(x, k - 1, z)) && !w.isLit(x, k, z)) { y = k; break; } }
    if (y < 1) return null;
    if (!out && Towns.at(w.villages, x, z)) return null;   // (un sótano no es una cueva)
    // (una planta en la superficie no estorba)
    const st = this.finder.stand(x, y, z);
    if (!st || st.door || !this.natural(w.get(x, y - 1, z)) || !this.dark(x, y, z) || (out && !w.openSky(x, y + 1, z))) return null;
    return all.some((p) => Math.hypot(p.pos.x - x, p.pos.y - y, p.pos.z - z) < C.near) ? null : { x, y, z, h: st.h, out };
  }
  // Qué sale ahí.
  pick(s) {
    const w = this.g.world, R = Math.random();
    if (s.out && !Towns.at(w.villages, s.x, s.z) && R < ((w.villages || []).some((v) => Math.hypot(v.x - s.x, v.z - s.z) < 130) ? 0.14 : 0.03)) return 'bandido';
    const b = s.out ? w.biomeAt(s.x, s.z) : -1, wood = !s.out || [BIOME.FOREST, BIOME.BIRCH, BIOME.DARK, BIOME.TAIGA, BIOME.JUNGLE, BIOME.SWAMP].includes(b), q = Math.random();
    return q < (wood ? 0.3 : 0.08) ? 'arana' : q < 0.62 ? 'zombi' : 'esqueleto';
  }
  spawn(dt) {
    const g = this.g, D = MONSTER_CFG.dif[g.survival.dif()];
    if (!this.auto || (this.spawnT -= dt) > 0) return;
    this.spawnT = D.every;
    const all = this.players(), night = Monsters.isNight(g);
    for (const p of all) {
      if (this.list.length >= MONSTER_CFG.total || this.list.filter((m) => Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) < 60).length >= D.max) continue;
      for (let k = 0; k < 12; k++) {
        const s = this.place(p.pos, all, night);
        if (!s) continue;
        const type = this.pick(s), G = MONSTERS[type].group, n = G ? G[0] + (Math.random() * (G[1] - G[0] + 1) | 0) : 1;
        for (let i = 0; i < n; i++) { const m = this.add(type, s.x + 0.5 + (i % 2) * 0.9, s.y + s.h + 0.02, s.z + 0.5 + (i > 1 ? 0.9 : 0)); m.out = s.out; if (g.mobs.collides(g.world, m, m.pos.x, m.pos.y, m.pos.z)) { m.pos.x = s.x + 0.5; m.pos.z = s.z + 0.5; if (i || g.mobs.collides(g.world, m, m.pos.x, m.pos.y, m.pos.z)) this.remove(m); } }
        break;
      }
    }
  }

  // ---------- A por quién van ----------
  // ¿Se ven? (de cabeza a cabeza, sin nada sólido por medio)
  sees(a, ha, b, hb) {
    const w = this.g.world, dx = b.x - a.x, dy = b.y + hb - a.y - ha, dz = b.z - a.z, n = Math.ceil(Math.hypot(dx, dy, dz) / 0.15);   // (una puerta es fina)
    for (let i = 1; i < n; i++) { const k = i / n, x = a.x + dx * k, y = a.y + ha + dy * k, z = a.z + dz * k, l = w.collisionBoxes(Math.floor(x), Math.floor(y), Math.floor(z)); if (l) for (const { b: q } of l) { const u = x - Math.floor(x), v = y - Math.floor(y), t = z - Math.floor(z); if (u >= q[0] && u <= q[3] && v >= q[1] && v <= q[4] && t >= q[2] && t <= q[5]) return false; } }
    return true;
  }
  choose(m) {
    const d = m.def, l = [];
    for (const p of this.all) { const r = Math.hypot(p.pos.x - m.pos.x, p.pos.y - m.pos.y, p.pos.z - m.pos.z), mad = m.mad && m.mad.who === p.id && m.mad.t > 0; if (r < (mad ? 40 : p.sneak ? d.see * 0.5 : d.see) && (mad || (m.foe && m.foe.id === p.id && r < d.see * 0.8) || this.sees(m.pos, d.h * 0.85, p.pos, 1.5))) l.push([r, p]); }
    // Los vecinos que andan por la calle (no los que duermen, están heridos o a cubierto).
    if (d.folk) for (const v of this.g.mobs.list) if (v.type === 'villager' && !v.wounded && !v.perch && !v.away && Mobs.allows('villager')) { const r = Math.hypot(v.pos.x - m.pos.x, v.pos.y - m.pos.y, v.pos.z - m.pos.z); if (r < 13 && this.g.world.openSky(Math.floor(v.pos.x), Math.floor(v.pos.y + 1.4), Math.floor(v.pos.z)) && this.sees(m.pos, d.h * 0.85, v.pos, 1.5)) l.push([r + 3, { folk: v, pos: v.pos }]); }
    l.sort((a, b) => a[0] - b[0]);
    return l.length ? l[0][1] : null;
  }
  // El monstruo más cercano a p, a menos de r (o null).
  near(p, r) { let best = null; for (const m of this.list) { const d = Math.hypot(m.pos.x - p.x, (m.pos.y - p.y) * 1.5, m.pos.z - p.z); if (d < r) { r = d; best = m; } } return best; }

  // ---------- En cada fotograma (el anfitrión) ----------
  update(frame) {
    const g = this.g, w = g.world;
    if (!w) return;
    if (!this.on) { if (this.list.length) this.clear(); return; }
    if (this.world !== w) { if (this.world) this.clear(); this.world = w; this.finder = new PathFinder(w); }
    this.all = this.players();
    this.spawn(frame);
    this.finder.update(0.8);
    const dt = Math.min(frame, 0.1), day = !Monsters.isNight(g);
    this.lightT -= frame;
    const relight = this.lightT <= 0;
    if (relight) this.lightT = 0.3;
    for (const m of this.list.slice()) {
      let gap = Infinity;
      for (const p of this.all) gap = Math.min(gap, Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z));
      if (this.all.length && gap > MONSTER_CFG.gone && this.auto) { this.remove(m); continue; }
      // De día, los de fuera se van; y los de las cuevas, si salen al sol.
      if (day && this.auto && m.site === undefined && (m.out || w.openSky(Math.floor(m.pos.x), Math.floor(m.pos.y + 1), Math.floor(m.pos.z)))) { m.dawn = (m.dawn === undefined ? 1 + Math.random() * 7 : m.dawn) - dt; if (m.dawn <= 0) { this.puff(m); this.remove(m); continue; } } else m.dawn = undefined;
      this.live(m, dt, w);
      this.show(m, dt, relight, Math.hypot(m.vel.x, m.vel.z));
    }
  }

  live(m, dt, w) {
    const g = this.g, d = m.def, p = m.pos;
    m.cool -= dt; m.pathT -= dt;
    if (m.stun > 0) m.stun -= dt;
    if (m.mad && (m.mad.t -= dt) <= 0) m.mad = null;
    if ((m.thinkT -= dt) <= 0) { m.thinkT = 0.35 + Math.random() * 0.15; m.foe = this.choose(m); m.clear = !!m.foe && this.sees(p, d.h * 0.85, m.foe.pos, 1.5); }
    const F = m.foe;
    let go = 0, dist = Infinity;
    if (F) {
      const dx = F.pos.x - p.x, dy = F.pos.y - p.y, dz = F.pos.z - p.z;
      dist = Math.hypot(dx, dz);
      let want = Math.atan2(-dx, -dz);
      if (d.range && m.clear && dist < d.range) {   // el arquero: a distancia
        go = dist < d.keep ? -0.8 : 0;
        if (m.cool <= 0 && dist > 1) { m.cool = d.wait * (0.85 + Math.random() * 0.4); m.swing = 1; this.shoot(m, F); }
      } else if (dist < (d.reach || 1) + (F.folk ? 0.2 : 0) && Math.abs(dy) < 1.7 && m.clear) {
        if (m.cool <= 0) { m.cool = d.wait; m.swing = 1; this.bite(m, F, dx, dz); }
        go = dist > 0.9 ? 0.5 : 0;
      } else {
        go = 1;
        // Recto si lo ve a su altura; si no, buscando el camino.
        const straight = m.clear && Math.abs(dy) < 2.2 && !(m.wall > 0);
        if (m.wall > 0) m.wall -= dt;
        if (!straight || d.climb && m.wall > 0) {
          if (m.pathT <= 0 && !m.job) { m.pathT = 1.3 + Math.random() * 0.6; const goal = this.finder.cellOf(F.pos); if (goal) m.job = this.finder.find(p, goal, (l) => { m.job = null; m.path = l; m.pi = 1; }, { doors: false, nodes: 1800 }); }
          const n = m.path && m.path[m.pi];
          if (n) { const ax = n.x + 0.5 - p.x, az = n.z + 0.5 - p.z; if (Math.hypot(ax, az) < 0.4) m.pi++; else want = Math.atan2(-ax, -az); } else if (!m.clear && dist < 2) go = 0;
        } else m.path = null;
        // Las arañas saltan encima.
        if (d.leap && straight && m.onGround && dist > 2.4 && dist < 5 && m.cool <= 0) { m.cool = 1.6; m.vel.y = 6.4; m.vel.x = dx / dist * 7; m.vel.z = dz / dist * 7; m.air = 0.5; }
      }
      const turn = Math.atan2(Math.sin(want - m.yaw), Math.cos(want - m.yaw));
      m.yaw += turn * Math.min(1, dt * 9);
      if (Math.abs(turn) > 1.4) go *= 0.2;
    } else {   // sin nadie: da vueltas
      m.path = null;
      if ((m.timer -= dt) <= 0) { m.roam = Math.random() < 0.55; m.yaw += (Math.random() - 0.5) * 3; m.timer = 2 + Math.random() * 4; }
      go = m.roam ? 0.4 : 0;
      if (m.post && Math.hypot(m.post.x - p.x, m.post.z - p.z) > 5) { m.yaw = Math.atan2(p.x - m.post.x, p.z - m.post.z); go = 0.6; }   // (un guardián vuelve a su sitio: places.js)
    }
    const s = d.speed * go * (m.inWater ? 0.5 : 1);
    let fx = -Math.sin(m.yaw) * s, fz = -Math.cos(m.yaw) * s;
    const nx = p.x + Math.sign(fx) * 0.5 * Math.min(1, Math.abs(fx)), nz = p.z + Math.sign(fz) * 0.5 * Math.min(1, Math.abs(fz));
    if (s && m.onGround && !g.mobs.groundNear(w, nx, p.y, nz) && !(d.climb && g.mobs.groundNear(w, nx, p.y - 2, nz))) { fx = fz = 0; if (!F) m.yaw += 2; else m.wall = 1.5; }
    if (m.air > 0) m.air -= dt;
    const k = m.stun > 0 || m.air > 0 ? dt * 0.6 : Math.min(1, dt * 8);
    m.vel.x += (fx - m.vel.x) * k; m.vel.z += (fz - m.vel.z) * k;
    m.inWater = !!BLOCKS[w.get(Math.floor(p.x), Math.floor(p.y + 0.3), Math.floor(p.z))].liquid;
    if (m.inWater) m.vel.y = Math.min(m.vel.y + 18 * dt, 1.5); else m.vel.y -= 25 * dt;
    const vx = m.vel.x, vz = m.vel.z, blocked = g.mobs.move(w, m, vx * dt, m.vel.y * dt, vz * dt);
    if (blocked && go > 0) {
      if (m.onGround && g.mobs.stepUp(w, m, vx * dt || fx * dt, vz * dt || fz * dt)) { m.vel.x = vx; m.vel.z = vz; }
      else if (d.climb && F && F.pos.y > p.y - d.climb - 0.5) { if (m.onGround) m.climbY = p.y; if (p.y - (m.climbY === undefined ? p.y : m.climbY) < d.climb) m.vel.y = 3.2; else m.wall = 3; m.vel.x = fx * 0.4; m.vel.z = fz * 0.4; }
      else if (m.onGround) { m.vel.y = 7.6 + 12.5 * dt; m.bump = (m.bump || 0) + 1; if (m.bump > 2) { m.wall = 4; m.bump = 0; } }
    } else if (m.onGround && !blocked) m.bump = Math.max(0, (m.bump || 0) - dt * 2);
    if (p.y < -10) this.remove(m);
  }

  // Un golpe de cerca; y una flecha.
  bite(m, F, dx, dz) {
    const l = Math.hypot(dx, dz) || 1, dir = { x: dx / l, z: dz / l };
    if (F.folk) this.g.villagers.wound(F.folk, m.def.dmg, dir); else this.strike(F.id, m.def.dmg, MONSTER_KINDS.indexOf(m.type), dir);
  }
  strike(id, n, kind, dir) {
    const g = this.g;
    if (id) g.net.queue({ t: 'mh', to: id, n, k: kind, dx: +dir.x.toFixed(2), dz: +dir.z.toFixed(2) }); else g.survival.struck(n, MONSTER_DEATH + kind, dir);
  }
  shoot(m, F) {
    const g = this.g, id = WEAPON9.bows[0], a = { x: m.pos.x - Math.sin(m.yaw) * 0.5, y: m.pos.y + 1.45, z: m.pos.z - Math.cos(m.yaw) * 0.5, gravity: 14 }, off = () => (Math.random() - 0.5) * (g.survival.dif() === 'dificil' ? 0.7 : 1.5), tx = F.pos.x + off() - a.x, ty = F.pos.y + 1.1 + off() * 0.5 - a.y, tz = F.pos.z + off() - a.z, t = Math.max(0.15, Math.hypot(tx, tz) / 24);
    a.vx = tx / t; a.vz = tz / t; a.vy = ty / t + 7 * t;
    g.siege.launch(a, 'flecha', BLOCKS[id].weapon, null, false);
    g.siege.shots[g.siege.shots.length - 1].foe = m.def.dmg;
    if (g.net.active) g.net.queue({ t: 'sg', x: a.x, y: a.y, z: a.z, vx: a.vx, vy: a.vy, vz: a.vz, g: a.gravity, a: 'flecha', w: id, c: null });
  }
  // La flecha s de un esqueleto, ¿ha dado a alguien? (siege.js, stepShot)
  arrow(s) {
    for (const p of this.players()) if (Math.abs(s.x - p.pos.x) < 0.45 && Math.abs(s.z - p.pos.z) < 0.45 && s.y > p.pos.y - 0.1 && s.y < p.pos.y + 1.85) { const v = Math.hypot(s.vx, s.vz) || 1; this.strike(p.id, s.foe, 1, { x: s.vx / v, z: s.vz / v }); return true; }
    return false;
  }

  // ---------- Pegarles ----------
  // Con las manos o una herramienta (las armas, por siege.js: hurtMob).
  punch(m) {
    const g = this.g, T = BLOCKS[g.hotbar[g.slot]].tool, now = performance.now();
    g.swingT = 1;
    if (now < (this.punchAt || 0)) return;
    this.punchAt = now + 320;
    this.hurt(m, T ? (T.kind === 'hacha' ? 4 + T.tier : 3 + (T.tier >> 1)) : 2, g.lastDir, 0);
  }
  // n: medios corazones. who: quién (0, el de aquí; el número de un invitado; null, un soldado).
  hurt(m, n, dir, who = 0) {
    const g = this.g;
    if (who === 0 && g.survival.on) n *= g.prog.force;   // (la mejora de quien pega: progress.js)
    Sound.block('break', 'cloth');
    if (g.net.isClient) { m.hurt = 0.3; g.net.queue({ t: 'mg', i: m.rid, d: +n.toFixed(1), dx: +dir.x.toFixed(2), dz: +dir.z.toFixed(2) }); return; }
    if (!this.list.includes(m)) return;
    m.hp -= n; m.hurt = 0.3; m.stun = 0.28;
    m.vel.x += dir.x * 7; m.vel.z += dir.z * 7; m.vel.y = Math.max(m.vel.y, 3.6);
    if (who !== null) { m.mad = { who, t: 12 }; m.by = who; m.thinkT = 0; }
    if (m.hp <= 0) this.kill(m, who); else Sound.animal(m.def.sound, this.vol(m));
  }
  vol(m) { const P = this.g.player.pos; return Math.max(0, 1 - Math.hypot(m.pos.x - P.x, m.pos.y - P.y, m.pos.z - P.z) / 20); }
  kill(m, who) {
    const g = this.g, R = (a, b) => a + (Math.random() * (b - a + 1) | 0), d = m.def;
    Sound.animal(d.sound, this.vol(m)); this.puff(m); this.remove(m);
    if (g.targetMob === m) g.targetMob = null;
    if (m.site !== undefined) g.places.fell(m);
    if (who === null) return;
    const got = [];
    for (const [n, a, b] of d.loot) { const k = R(a, b), id = Bag.named(n); if (k && id > 0) { got.push('+' + k + ' ' + n); if (who) g.net.queue({ t: 'cr', to: who, id, n: k }); else g.bag.add(id, k); } }
    if (d.coins) { const k = R(...d.coins); if (who) g.net.queue({ t: 'mn', to: who, n: k }); else { g.bag.earn(k); got.push('+' + k + ' monedas'); } }
    if (!who && got.length) g.toast(got.join('  ·  '));
    if (g.trade) g.trade.killed(m.type, who);
    if (who) g.net.queue({ t: 'xp', to: who, k: 'monstruos' }); else g.prog.count('monstruos');
  }
  // Una explosión de radio r.
  blast(x, y, z, r) { for (const m of this.list.slice()) { const dx = m.pos.x - x, dz = m.pos.z - z, d = Math.hypot(dx, m.pos.y + 0.8 - y, dz), f = 1 - d / (r * 2 + 1); if (f > 0) { const l = Math.hypot(dx, dz) || 1; this.hurt(m, Math.ceil(f * f * 40), { x: dx / l, z: dz / l }, m.by === undefined ? null : m.by); } } }
  puff(m) {
    if (!CONFIG.graphics.particles || !m.mesh) return;
    const uv = Particles.wholeTile(T_SMOKE);
    for (let i = 0; i < 9; i++) this.g.particles.spawn({ x: m.pos.x + (Math.random() - 0.5) * 0.7, y: m.pos.y + Math.random() * m.def.h, z: m.pos.z + (Math.random() - 0.5) * 0.7, vy: 0.5 + Math.random() * 0.6, life: 0.7 + Math.random() * 0.5, size: 0.3 + Math.random() * 0.25, uv, r: 0.75, g: 0.75, b: 0.78, kind: 1 });
  }
  // Que no te esperen al reaparecer.
  away(p, r) { for (const m of this.list.slice()) if (Math.hypot(m.pos.x - p.x, m.pos.z - p.z) < r) this.remove(m); }

  // ---------- Verse ----------
  show(m, dt, relight, speed) {
    const g = this.g, P = g.player.pos, dist = Math.hypot(m.pos.x - P.x, m.pos.z - P.z);
    m.mesh.visible = dist < 80;
    if (!m.mesh.visible) return;
    MobModels.pose(m, dt, speed, speed < 0.1, dist);
    // El golpe; los zombis, con los brazos por delante; el arquero, apuntando.
    m.swing = Math.max(0, m.swing - dt * 3.2);
    if (m.arms.length) {
      const q = Math.sin(m.swing * Math.PI), up = m.foe || m.angry;
      if (m.type === 'zombi') { m.arms[0].rotation.x = 1.25 + Math.sin(m.animT * 1.7) * 0.08 + q * 0.5; m.arms[1].rotation.x = 1.25 - Math.sin(m.animT * 1.5) * 0.08 + q * 0.5; }
      else if (m.type === 'esqueleto' && up) { m.arms[1].rotation.x = 1.5; m.arms[0].rotation.x = 1.45 - q * 0.6; m.arms[0].rotation.y = -0.4; }
      else if (m.type === 'bandido') m.arms[1].rotation.x = up ? 0.5 + q * 1.5 : 0.1;
    }
    m.mesh.position.copy(m.pos); m.mesh.rotation.y = m.yaw;
    if (m.hurt > 0) m.hurt -= dt;
    if (relight || m.hurt > -0.1) { const l = Math.max(0.12, g.brightnessAt(Math.floor(m.pos.x), Math.floor(m.pos.y + (m.def.h > 1 ? 1 : 0.5)), Math.floor(m.pos.z))); for (const x of m.mats) x.color.setRGB(l, m.hurt > 0 ? l * 0.4 : l, m.hurt > 0 ? l * 0.4 : l); }
    if ((m.soundT -= dt) <= 0) { m.soundT = 6 + Math.random() * 12; if (dist < 20) Sound.animal(m.def.sound, (1 - dist / 20) * 0.8); }
  }

  // ---------- La red ----------
  pack(eyes) { return this.list.filter((m) => eyes.some((e) => Math.abs(m.pos.x - e.x) < 80 && Math.abs(m.pos.z - e.z) < 80)).map((m) => [m.uid, MONSTER_KINDS.indexOf(m.type), +m.pos.x.toFixed(2), +m.pos.y.toFixed(2), +m.pos.z.toFixed(2), +m.yaw.toFixed(2), m.hurt > 0 ? 1 : 0, m.foe ? 1 : 0, m.swing > 0.6 ? 1 : 0, m.variant]); }
  applyRemote(l) {
    if (!Array.isArray(l)) return;
    const by = new Map(this.list.map((m) => [m.rid, m])), seen = new Set(), now = netNow();
    for (const q of l) {
      if (!Array.isArray(q) || !q.slice(0, 6).every(Number.isFinite) || !MONSTER_KINDS[q[1]]) continue;
      const [rid, kind, x, y, z, yaw, hurt, angry, swing, variant] = q, type = MONSTER_KINDS[kind];
      let m = by.get(rid);
      if (!m) { m = this.add(type, x, y, z, variant | 0); m.rid = rid; m.follow = new NetFollow(); }
      seen.add(rid); m.follow.push(m.pos, m.yaw, x, y, z, yaw, now);
      if (hurt) m.hurt = 0.3; m.angry = !!angry; if (swing && m.swing <= 0) m.swing = 1;
    }
    for (const m of this.list.slice()) if (!seen.has(m.rid)) { if (m.hurt > 0) this.puff(m); this.remove(m); }
  }
  updateRemote(dt) { for (const m of this.list) { if (!m.follow) continue; const x = m.pos.x, z = m.pos.z; m.yaw = m.follow.step(dt, m.pos); this.show(m, dt, true, Math.hypot(m.pos.x - x, m.pos.z - z) / Math.max(dt, 1e-3)); } }
  // Lo que llega: mz, dónde están; mh, un golpe para este jugador; mg, un invitado pega a uno; mn, monedas.
  remote(ev) {
    const g = this.g, dir = { x: +ev.dx || 0, z: +ev.dz || 0 };
    if (!g.world) return;
    if (ev.t === 'mz' && g.net.isClient) this.applyRemote(ev.l);
    else if (ev.t === 'mh' && ev.to === g.net.id && MONSTER_KINDS[ev.k] && ev.n > 0) g.survival.struck(Math.min(20, ev.n), MONSTER_DEATH + ev.k, dir);
    else if (ev.t === 'mg' && g.net.isHost && ev.d > 0) { const m = this.list.find((q) => q.uid === ev.i); if (m) this.hurt(m, Math.min(20, ev.d), dir, ev.from); }
    else if (ev.t === 'mn' && ev.to === g.net.id && Number.isInteger(ev.n) && ev.n > 0) { g.bag.earn(ev.n); g.toast('+' + ev.n + ' monedas'); }
  }
}

// ---------- En los pueblos: heridos, soldados que luchan y vecinos que corren a casa ----------
Object.assign(Villagers.prototype, {
  // Un golpe a un aldeano. Nadie muere: malherido, se va a casa hasta el día siguiente.
  wound(m, n, dir) {
    if (m.wounded) return;
    const top = m.job === 'soldado' ? 30 : 10;
    m.life = (m.life === undefined || m.lifeT < this.time ? top : m.life) - n; m.lifeT = this.time + 40;   // (si lo dejan en paz, se repone)
    m.hurt = 0.3; m.vel.x += dir.x * 4; m.vel.z += dir.z * 4; m.vel.y = 3; this.rise(m);
    const P = this.g.player.pos, d = Math.hypot(m.pos.x - P.x, m.pos.z - P.z);
    if (d < 20) Sound.animal('villager', 1 - d / 20);
    if (m.life > 0) return;
    m.wounded = { t: this.time, night: Monsters.isNight(this.g), day: this.g.time.day || 0 }; m.life = undefined; this.stop(m);
    if (d < 60) this.g.toast('Han herido a un ' + (m.job ? JOBS[m.job].name.toLowerCase() : 'vecino') + ': se va a casa hasta mañana');
  },
  healed(m) { const W = m.wounded, g = this.g, night = Monsters.isNight(g); return this.time - W.t > 900 || (!night && (W.night || (g.time.day || 0) !== W.day)); },
  // El monstruo con el que un soldado tiene que vérselas, o null.
  enemy(m, E) {
    if (m.job !== 'soldado' || !this.g.monsters.list.length) return null;
    const f = this.g.monsters.near(m.pos, m.act === 'lucha' || this.duty(m, E) === 'work' ? 22 : 9), p = f && m.post && m.post.split(',').map(Number);
    return f && (!p || Math.hypot(f.pos.x - p[0], f.pos.z - p[2]) < 50) ? f : null;
  },
  fight(m, dt, f) {
    const M = this.g.monsters, dx = f.pos.x - m.pos.x, dz = f.pos.z - m.pos.z, d = Math.hypot(dx, dz), gun = m.era && m.era !== 'medieval', l = d || 1, dir = { x: dx / l, z: dz / l };
    m.blow = (m.blow || 0) - dt;
    const shot = gun && d < 15 && d > 2.4 && M.sees(m.pos, 1.5, f.pos, f.def.h * 0.6);
    if (shot || (d < 2.5 && Math.abs(f.pos.y - m.pos.y) < 2)) {
      m.hold = true; this.stop(m); this.turnTo(m, dx, dz, dt * 2);
      if (m.blow > 0) return 1;
      m.blow = shot ? 2.4 : 1.1; m.lunge = 1;
      if (shot) { const g = this.g, id = WEAPON9.guns[2], a = { x: m.pos.x + dir.x * 0.7, y: m.pos.y + 1.4, z: m.pos.z + dir.z * 0.7, gravity: 3 }, t = d / 70; a.vx = dx / t; a.vz = dz / t; a.vy = (f.pos.y + f.def.h * 0.6 - a.y) / t; g.siege.launch(a, 'plomo', BLOCKS[id].weapon, null, false); if (g.net.active) g.net.queue({ t: 'sg', x: a.x, y: a.y, z: a.z, vx: a.vx, vy: a.vy, vz: a.vz, g: 3, a: 'plomo', w: id, c: null }); }
      M.hurt(f, 6, dir, null);
      if (f.hp > 0 && !f.mad) f.foe = f.def.folk ? { folk: m, pos: m.pos } : f.foe;
      return 1;
    }
    const c = this.finder.cellOf(f.pos);
    if (c) this.go(m, c, 'lucha' + f.uid + ',' + Math.floor(this.time / 1.2), { nodes: 2500 }); else m.hold = true;
    return 2.4;
  },
});
Villagers.acts.unshift(
  { name: 'herido', when(V, m) { if (m.wounded && V.healed(m)) m.wounded = null; return !!m.wounded; }, run(V, m) { V.sleep(m); return 1.6; } },
  { name: 'lucha', when: (V, m, E) => !!V.enemy(m, E), run: (V, m, dt, E) => V.fight(m, dt, V.enemy(m, E)) },
  { name: 'monstruo', when: (V, m) => m.job !== 'soldado' && V.g.monsters.list.length > 0 && !V.covered(m) && !!V.g.monsters.near(m.pos, m.act === 'monstruo' ? 17 : 11), run(V, m) { if (V.goHome(m) === 'fail') V.goCover(m); return 2.4; } });
