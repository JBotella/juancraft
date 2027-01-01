'use strict';

// =====================================================================
//  Modo survival: vida, hambre, aire, daños, morir y reaparecer.
//  El modo es de cada mundo (meta.mode); en creativo nada de esto actúa. La vida es de cada jugador: en una partida
//  compartida cada uno lleva la suya, y el anfitrión manda la dificultad y avisa de las explosiones.
//  Todo va en medios corazones: 20 puntos de vida y 20 de comida.
// =====================================================================

const SURVIVAL = {
  max: 20,
  air: 15,          // segundos sin respirar
  fallFree: 3,      // bloques que se caen sin hacerse daño
  eatTime: 1.2,     // segundos que se tarda en comer
  runFood: 6,       // con esta comida o menos no se puede correr
  healFood: 14,     // con esta comida o más se cura uno solo
  hungry: { idle: 1 / 90, walk: 1 / 60, sprint: 1 / 22, jump: 0.04, heal: 0.5 },   // lo que gasta cada cosa (puntos por segundo; por salto; por punto curado)
};
// damage: por cuánto se multiplica el daño; hunger: el hambre (0 = no hay); heal: segundos por punto curado; floor: hasta dónde baja la vida por hambre.
const DIFFICULTIES = {
  tranquila: { name: 'Tranquila (sin hambre ni monstruos)', damage: 0.5, hunger: 0, heal: 2, floor: 20 },
  normal: { name: 'Normal', damage: 1, hunger: 1, heal: 4, floor: 2 },
  dificil: { name: 'Difícil', damage: 1.5, hunger: 1.5, heal: 6, floor: 0 },
};
// De qué se puede morir uno (por la red viaja el número: los nuevos, al final).
const DEATHS = ['Te has caído desde muy alto', 'Te has ahogado', 'Te has quemado', 'Has caído en la lava', 'Te has pinchado con un cactus', 'Te ha caído un rayo', 'Has saltado por los aires', 'Te has muerto de hambre', 'Te has caído del mundo'];
const DEATHS_OTHER = ['se ha caído desde muy alto', 'se ha ahogado', 'se ha quemado', 'ha caído en la lava', 'se ha pinchado con un cactus', 'se ha llevado un rayo', 'ha saltado por los aires', 'se ha muerto de hambre', 'se ha caído del mundo'];

// Lo que se come: nombre del bloque y puntos que da. Lo que no está aquí (sacos, pescado crudo, huevos...) no se come.
const FOODS = [
  [/^Cochinillo asado/, 14], [/^Plato con (carne|filete|pollo|pescado|salchichas)/, 10], [/^Plato con /, 8], [/^Plato de (fruta|verdura)/, 6],
  [/^Tabla de (quesos|embutidos)/, 7], [/^Bandeja de pan/, 8], [/^Cuenco de estofado/, 10], [/^Cuenco de sopa/, 6], [/^Cuenco de gachas/, 5],
  [/^(Hogaza|Barra) de pan/, 6], [/^Rueda de queso/, 8], [/^Tarta de (frutas|calabaza)$/, 8], [/^Empanada/, 8], [/^Pastel de carne/, 10], [/^Cesto de panes/, 8], [/^Cesto de manzanas/, 6],
  [/^Pescado asado$/, 7], [/^Zanahoria$/, 2], [/^(Patata|Calabaza) asada$/, 5], [/^Montón de manzanas/, 5], [/^Montón de zanahorias/, 4], [/^Racimo de uvas/, 3], [/^Sandía$/, 4], [/^Jamón colgado/, 10], [/^(Ristra de salchichas|Chorizos colgados)/, 8],
  [/^Barra con jamones/, 14], [/^Paleta curada/, 10], [/^Mesa con comida/, 14], [/^Caja de verduras/, 6], [/^Bloque de miel/, 4], [/^Arbusto de bayas/, 2],
  [/^(Pescado seco|Conejo) colgado/, 6], [/^Queso en red/, 6], [/^(Jarra (de|y)|Copa de|Botella de|Cuerno para beber)/, 1],
];
// Parece comida, pero está crudo: si se intenta comer, se avisa. Se coloca como siempre. (La carne y el trigo lo dicen por su cuenta: MAT_USES.)
const RAW_FOOD = /^(Pescado( tropical)?$|Patata$|Huevo$|Calabaza$|Calabaza pequeña|Saco de (harina|grano|patatas)|Cest[ao] de (pescado|huevos)|Ristra de (ajos|cebollas|pimientos)|Barra con ristras|Champiñón )/;
const rawFood = (id) => (SURV12.meat === id ? '' : BLOCKS[id].name === 'Trigo' ? MAT_USES.trigo : BLOCKS[id].name === 'Calabaza' ? 'Está cruda: ásala en un horno' : /^Calabaza pequeña/.test(BLOCKS[id].name) ? 'Es de adorno: no se come' : RAW_FOOD.test(BLOCKS[id].name || '') ? 'Está sin cocinar: no se come' : '');
const foodCache = new Map();
function foodOf(id) {
  const d = BLOCKS[id];
  if (!d || !d.name) return 0;
  if (!foodCache.has(d.name)) { const f = FOODS.find(([re]) => re.test(d.name)); foodCache.set(d.name, f ? f[1] : 0); }
  return foodCache.get(d.name);
}
const SOFT_LANDING = /^(Fardo de paja|Paja$|Cama|Lana|Bloque de miel)/;   // (caer aquí duele mucho menos)

// Dibujos de 9 × 9: o borde, el resto colores.
const VITAL_ART = {
  heart: ['.oo...oo.', 'oaao.oaao', 'oawaoaaao', 'oaaaaaaao', 'oaaaaaaao', '.oaaaaao.', '..oaaao..', '...oao...', '....o....'],
  food: ['....ooo..', '...oaaao.', '..oawaaao', '..oaaaaao', '..oaaaao.', '..ooaao..', '.obooo...', 'obbo.....', '.oo......'],
  shield: ['.........', '.ooooooo.', '.oaawaao.', '.oaawaao.', '.oaaaaao.', '.oaaaaao.', '..oaaao..', '...ooo...', '.........'],
  bubble: ['.........', '..ooooo..', '.oaaaaao.', '.oawaaao.', '.oaaaaao.', '.oaaaaao.', '..ooooo..', '.........', '.........'],
};
const VITAL_INK = { heart: { o: '#1a0606', a: '#d81f26', w: '#ffb3b3', off: '#3a1a1a' }, food: { o: '#1f1208', a: '#b5672c', w: '#e6a765', b: '#efe6d2', off: '#33261b' }, shield: { o: '#20242c', a: '#9aa4b4', w: '#e6ebf2', off: '#333' }, bubble: { o: '#123a66', a: '#6fb6f2', w: '#ffffff', off: '#16283a' } };

class Survival {
  constructor(game) { this.g = game; this.on = false; this.hostDif = null; this.fill(); }

  // A tope, como recién llegado.
  fill() {
    this.hp = this.food = SURVIVAL.max; this.air = SURVIVAL.air;
    this.dead = false; this.cause = 0; this.burn = 0; this.healT = 0; this.starveT = 0; this.drownT = 0; this.cool = {}; this.eating = null; this.flash = 0;
    this.safe = true; this.top = null; this.wasGround = true;   // safe: hasta pisar suelo, las caídas no cuentan
  }

  // Al empezar un mundo. s: lo guardado (sin él, a tope).
  start(on, s) {
    if (on) this.g.player.flying = false;
    this.on = !!on; this.bed = null; this.hostDif = null; this.fill();
    Guide.start(this.on && s ? s.guide : null); this.g.prog.load(this.on && s ? s.prog : null); this.g.lights.load(this.on && s ? s.helmet : 0);
    this.g.monsters.clear();
    this.g.bag.coins = this.on && s && Number.isInteger(s.coins) && s.coins > 0 ? s.coins : 0;
    this.g.bag.armor = this.on && s ? Bag.clean([s.armor], 1)[0] : null;
    if (this.g.bag.armor && !BLOCKS[this.g.bag.armor.id].tool) this.g.bag.armor = null;
    this.g.bag.load(this.on && s ? s.bag : null);
    if (this.on && s && typeof s === 'object') {
      const num = (v, a, b) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : b);
      this.hp = num(s.hp, 0, SURVIVAL.max); this.food = num(s.food, 0, SURVIVAL.max); this.air = num(s.air, 0, SURVIVAL.air);
      if (Array.isArray(s.bed) && s.bed.length === 3 && s.bed.every(Number.isInteger)) this.bed = s.bed;
      if (this.hp <= 0) this.dead = true;   // (se guardó muerto: al jugar, reaparece)
    }
    this.draw();
  }
  save() { return { helmet: this.g.lights.save(), prog: this.g.prog.save(), guide: [...Guide.done], bag: this.g.bag.save(), armor: Bag.pack([this.g.bag.armor])[0], coins: this.g.bag.coins || 0, hp: this.hp, food: +this.food.toFixed(2), air: +this.air.toFixed(1), bed: this.bed }; }

  dif() { const k = this.hostDif || CONFIG.survival.difficulty; return k in DIFFICULTIES ? k : 'normal'; }
  get rules() { return DIFFICULTIES[this.dif()]; }

  // ---------- Daño ----------
  // n: puntos (medios corazones) en dificultad normal. every: segundos en los que esa misma causa no vuelve a hacer daño.
  hurt(n, cause, every = 0, exact = false) {
    if (!this.on || this.dead || n <= 0 || this.g.museum.tour) return false;
    if (this.cool[cause] > 0) return false;
    if (every) this.cool[cause] = every;
    // La armadura quita parte de los golpes: monstruos y explosiones (no de las caídas, el fuego o el hambre).
    // (La cota ligera, además, la mitad de las caídas.)
    const hit = cause === 6 || cause >= MONSTER_DEATH, A = this.g.bag.armor, cut = hit ? this.g.bag.cut : cause === 0 && A && BLOCKS[A.id].tool.light ? 0.5 : 0;
    this.hp = Math.max(0, this.hp - (exact ? n : Math.max(1, Math.round(n * this.rules.damage * (1 - cut)))));
    if (cut) this.g.bag.scratch();
    this.flash = 1; this.healT = 0;
    Sound.hurt();
    if (this.hp <= 0) this.die(cause);
    this.draw();
    return true;
  }

  // Un golpe de un monstruo, desde dir: duele y empuja.
  struck(n, cause, dir) {
    if (!this.hurt(n, cause, 0.4)) return;
    const v = this.g.player.vel;
    if (!this.g.seat && !this.g.carts.riding && !this.g.mounted) { v.x += dir.x * 6; v.z += dir.z * 6; if (this.g.player.onGround) v.y = 3.5; }
  }

  // Daño por una caída de d bloques.
  fall(d) {
    if (d <= SURVIVAL.fallFree) return;
    const g = this.g, p = g.player, soft = SOFT_LANDING.test(BLOCKS[g.world.get(Math.floor(p.pos.x), Math.floor(p.pos.y - 0.05), Math.floor(p.pos.z))].name);
    this.hurt(Math.floor((d + 0.1 - SURVIVAL.fallFree) * (soft ? 0.3 : 1)), 0);
  }

  // Una explosión de radio r en (x, y, z): lejos o detrás de un muro, menos.
  blast(x, y, z, r) {
    const g = this.g;
    if (g.net.isHost) g.net.queue({ t: 'sv', x, y, z, r });
    if (!g.net.isClient) g.monsters.blast(x, y, z, r);
    if (!this.on || this.dead) return;
    const p = g.player.pos, dx = p.x - x, dy = p.y + 0.9 - y, dz = p.z - z, d = Math.hypot(dx, dy, dz), f = 1 - d / (r * 2 + 1);
    if (f <= 0) return;
    let wall = false;
    for (let i = 1; i < 10 && !wall; i++) {
      const k = i / 10, a = Math.floor(x + dx * k), b = Math.floor(y + dy * k), c = Math.floor(z + dz * k);
      if (Math.hypot(a + 0.5 - x, b + 0.5 - y, c + 0.5 - z) > 0.9 && opaqueAt(g.world.getFn, a, b, c)) wall = true;
    }
    this.hurt(Math.ceil(f * f * 40 * (wall ? 0.35 : 1)), 6);
    if (d > 0.1) { const v = g.player.vel; v.x += dx / d * f * 9; v.y += 3 + f * 5; v.z += dz / d * f * 9; }
  }

  // Un rayo que ha caído en (x, y, z).
  bolt(x, y, z) {
    const p = this.g.player.pos, d = Math.hypot(p.x - x - 0.5, p.z - z - 0.5);
    if (this.on && d < 4 && Math.abs(p.y - y) < 14 && this.g.world.openSky(Math.floor(p.x), Math.floor(p.y + 1), Math.floor(p.z))) { this.burn = Math.max(this.burn, 3); this.hurt(8, 5, 1); }
  }

  // ---------- Cada fotograma (jugando) ----------
  update(dt) {
    if (!this.on) return;
    if (this.dead) { this.revive(); return; }   // (cerró la ventana y ha vuelto a jugar)
    const g = this.g, p = g.player, w = g.world, D = this.rules, S = SURVIVAL;
    for (const k in this.cool) if (this.cool[k] > 0) this.cool[k] -= dt;
    if (p.pos.y < -20) { this.hurt(1000, 8, 0, true); return; }
    const riding = !!(g.mounted || g.seat || g.carts.riding || g.boats.busy || g.sleigh.on);
    // La caída: desde lo más alto desde que dejó el suelo.
    const y = p.pos.y;
    if (riding || p.flying || p.inWater || p.inLava || p.onLadder) { this.top = y; if (riding || p.inWater) this.safe = false; }
    else {
      if (this.lastY !== undefined && Math.abs(y - this.lastY) > 12) { this.top = y; this.safe = true; }   // (ha aparecido en otro sitio)
      if (this.top === null || y > this.top) this.top = y;
      if (p.onGround) {
        const d = this.top - y;
        this.top = y;
        if (d > S.fallFree) { p.checkLiquids(w); if (!this.safe && !p.inWater) this.fall(d); }
        this.safe = false;
      }
    }
    this.lastY = y;
    if (this.dead) return;
    // Fuego, lava y cactus.
    const touch = riding ? 0 : this.touching(w, p);
    if (p.inLava && !riding) { this.burn = Math.max(this.burn, 5); this.hurt(4, 3, 0.5); }
    if (touch & 1) { this.burn = Math.max(this.burn, 3); this.hurt(1, 2, 0.5); }
    if (touch & 2) this.hurt(1, 4, 0.5);
    if (this.burn > 0) {
      this.burn -= dt;
      if (p.inWater || (g.weather.raining && w.openSky(Math.floor(p.pos.x), Math.floor(p.pos.y + 1), Math.floor(p.pos.z)))) this.burn = 0;
      else this.hurt(1, 2, 1);
    }
    // El aire.
    if (!riding && !(g.prog.fx.aire > 0) && this.underwater(w, p)) {
      this.air = Math.max(0, this.air - dt);
      if (this.air <= 0) { this.drownT += dt; if (this.drownT >= 1) { this.drownT = 0; this.hurt(2, 1); } }
    } else { this.air = Math.min(S.air, this.air + dt * 5); this.drownT = 0; }
    if (this.dead) return;
    // El hambre y curarse.
    const moving = !riding && Math.hypot(p.vel.x, p.vel.z) > 0.6, H = S.hungry;
    let use = (moving ? (p.sprinting ? H.sprint : H.walk) : H.idle) * dt;
    if (this.wasGround && !p.onGround && p.vel.y > 2 && !riding) use += H.jump;
    this.wasGround = p.onGround;
    if (!D.hunger) this.food = S.max;
    else this.food = Math.max(0, this.food - use * D.hunger);
    if (this.hp < S.max && this.food >= S.healFood && this.burn <= 0) {
      this.healT += dt;
      if (this.healT >= D.heal) { this.healT = 0; this.hp = Math.min(S.max, this.hp + 1); if (D.hunger) this.food -= H.heal; }
    } else this.healT = 0;
    if (this.food <= 0 && this.hp > D.floor) { this.starveT += dt; if (this.starveT >= 4) { this.starveT = 0; this.hurt(1, 7, 0, true); } } else this.starveT = 0;
    this.eat(dt);
    if (D.hunger) Guide.hunger(this);
    this.draw();
  }

  // 1: toca fuego (o una hoguera encendida); 2: toca un cactus.
  touching(w, p) {
    const H = PLAYER_HALF + 0.03, P = p.pos;
    let r = 0;
    for (let y = Math.floor(P.y - 0.03); y <= Math.floor(P.y + PLAYER_HEIGHT); y++)
      for (let z = Math.floor(P.z - H); z <= Math.floor(P.z + H); z++)
        for (let x = Math.floor(P.x - H); x <= Math.floor(P.x + H); x++) {
          const id = w.get(x, y, z);
          if (id === B.AIR) continue;
          if (id === B.FIRE || id === B.CAMPFIRE) r |= 1;
          else if (/^Cactus/.test(BLOCKS[id].name) && P.x + H > x + 0.0625 && P.x - H < x + 0.9375 && P.z + H > z + 0.0625 && P.z - H < z + 0.9375) r |= 2;
        }
    return r;
  }

  // ¿Tiene la cabeza bajo el agua?
  underwater(w, p) {
    const e = p.eye, x = Math.floor(e.x), y = Math.floor(e.y), z = Math.floor(e.z), wet = (b) => BLOCKS[w.get(x, b, z)].liquidKind === 'water' || !!w.wetAt(x, b, z);
    return wet(y) && (e.y - y < 0.85 || wet(y + 1));
  }

  // Lo que no se puede: correr con mucha hambre.
  limit(ctl) { if (this.on && !this.g.mounted && this.food <= SURVIVAL.runFood) { ctl.sprint = false; this.g.player.sprinting = false; this.g.sprintTap = false; } return ctl; }

  // ---------- Comer ----------
  // Clic derecho: con comida en la mano, o apuntando a una ya puesta. Agachado, la comida se coloca como siempre.
  rightClick() {
    const g = this.g, h = g.target, hand = g.hotbar[g.slot];
    if (!this.on || this.dead) return false;
    if (this.eating) return true;
    if (g.player.sneaking || g.targetMob || g.targetCart || g.targetLift) return false;
    if (BLOCKS[hand].tool && BLOCKS[hand].tool.kind === 'armadura' && !(h && (BLOCKS[h.id].interact || g.bag.usable(h.id)))) { if (g.mouseTimer <= 0 || !this.told) { this.told = true; g.bag.wearArmor(g.slot); } return true; }
    if (hand === SURV12.meat && !(h && (BLOCKS[h.id].interact || g.bag.usable(h.id) || foodOf(h.id)))) {
      if (g.mouseTimer <= 0 || !this.told) { this.told = true; g.toast('Está cruda: cocínala en un horno, en la pestaña Comida (agachado: ponerla)'); }
      return true;
    }
    if (!h && rawFood(hand)) { if (g.mouseTimer <= 0 || !this.told) { this.told = true; g.toast(rawFood(hand)); } return true; }
    const inHand = foodOf(hand) > 0, there = h && foodOf(h.id) > 0 && h.id !== NAT7.honey;   // (la miel puesta es de obra: solo en la mano)
    if (!inHand && !there) return false;
    if (h && !there && (BLOCKS[h.id].interact || SEAT[h.id] || g.bag.usable(h.id))) return false;   // (puertas, cofres, sillas...)
    if (this.food >= SURVIVAL.max - 0.5) {
      if (!inHand) return false;
      if (g.mouseTimer <= 0 || !this.told) { this.told = true; g.toast('No tienes hambre (agachado y clic derecho: ponerla)'); }
      return true;
    }
    if (there && !inHand && g.guestBlocked('build')) return true;
    this.eating = inHand ? { t: 0, id: hand, slot: g.slot } : { t: 0, id: h.id, at: [h.x, h.y, h.z] };
    return true;
  }

  eat(dt) {
    const E = this.eating, g = this.g;
    if (!E) { if (!g.mouse[2]) this.told = false; return; }
    const same = E.at ? g.target && g.target.x === E.at[0] && g.target.y === E.at[1] && g.target.z === E.at[2] && g.target.id === E.id : g.slot === E.slot && g.hotbar[g.slot] === E.id;
    if (!g.mouse[2] || !same) { this.eating = null; return; }
    const before = Math.floor(E.t / 0.3);
    E.t += dt;
    if (Math.floor(E.t / 0.3) !== before) { Sound.eat(); g.swingT = 1; }
    if (E.t < SURVIVAL.eatTime) return;
    this.eating = null;
    this.food = Math.min(SURVIVAL.max, this.food + foodOf(E.id));
    Guide.mark('comer', g.bag);
    if (!E.at) g.bag.take(E.id, 1, E.slot);
    if (E.at) g.setBlock(...E.at, /^Plato (con|de) /.test(BLOCKS[E.id].name) ? Survival.emptyPlate() : BLOCKS[E.id].name === 'Mesa con comida' ? Bag.named('Mesa de roble oscuro') : B.AIR);
  }
  static emptyPlate() { if (this.plate === undefined) this.plate = Math.max(0, BLOCKS.findIndex((d) => d && d.name === 'Plato vacío')); return this.plate; }

  // ---------- Morir y reaparecer ----------
  die(cause) {
    const g = this.g;
    const lost = this.dif() === 'dificil';
    if (lost) g.bag.lose();
    if (g.bag.open) { g.bag.hide(); g.inventoryOpen = false; }
    this.dead = true; this.cause = cause; this.eating = null; this.burn = 0;
    if (g.carts.riding) g.carts.dismount();
    if (g.mounted) g.mounted.leave();
    if (g.boats.busy) g.boats.dismount();
    if (g.sleigh.on) g.sleigh.leave();
    if (g.siege.on) g.siege.leave();
    g.seat = null; g.keys = {}; g.mouse = [false, false, false];
    if (g.net.active) g.net.queue({ t: 'mu', c: cause });
    this.draw();
    const body = g.openDialog('Has muerto');
    body.appendChild(el('p', 'dlgLabel', DEATHS[cause] || DEATHS[0]));
    body.appendChild(el('p', 'dlgNote', (this.bedOk() ? 'Reaparecerás en tu cama.' : 'Reaparecerás en el punto de aparición del mundo: duerme en una cama para reaparecer allí.') + (lost ? ' Has perdido lo que llevabas, menos lo de la barra y la armadura, y la mitad de las monedas.' : ' No pierdes nada de lo que llevas.')));
    const b = body.appendChild(el('div', 'row')).appendChild(el('button', 'mc-btn', 'Reaparecer'));
    b.id = 'btnRevive';
    b.onclick = () => { this.revive(); g.lock(); };
    if (document.pointerLockElement) document.exitPointerLock();
    g.playing = false;
    b.focus();
  }

  bedOk() { return !!this.bed && !!BLOCKS[this.g.world.get(...this.bed)].bed; }

  revive() {
    const g = this.g, atBed = this.bedOk();
    if (!this.dead) return;
    this.fill();
    if (atBed) { g.player.pos.set(this.bed[0] + 0.5, this.bed[1] + 0.6, this.bed[2] + 0.5); g.player.vel.set(0, 0, 0); } else { if (this.bed) g.toast('Tu cama ya no está: reapareces en el punto de aparición'); this.bed = null; g.respawn(); }
    if (!g.net.isClient) g.monsters.away(g.player.pos, 30);
    g.player.flying = false; g.player.landSpeed = 0; this.lastY = undefined;
    $('dialog').classList.add('hidden');
    this.draw();
  }

  // ---------- En pantalla ----------
  draw() {
    const box = $('vitals'), red = $('hurtFx');
    if (!box) return;
    if (this.shown !== this.on) { this.shown = this.on; document.body.classList.toggle('survival', this.on); this.key = null; }
    if (!this.on) return;
    const low = this.hp <= 4 ? 0.22 : 0, op = Math.max(this.flash * 0.6, low).toFixed(2);
    if (red && this.redOp !== op) { this.redOp = op; red.style.opacity = op; }
    const hp = Math.ceil(this.hp), food = Math.ceil(this.food), air = this.air < SURVIVAL.air ? Math.ceil(this.air / SURVIVAL.air * 10) : -1, armor = Math.round(this.g.bag.cut * 10), key = hp + ',' + food + ',' + air + ',' + armor;
    if (key === this.key) return;
    this.key = key;
    const c = box.getContext('2d');
    c.clearRect(0, 0, box.width, box.height);
    // half: de qué lado se pinta la mitad (0, izquierda; 1, derecha).
    const icon = (kind, x, y, n, half) => VITAL_ART[kind].forEach((row, j) => { for (let i = 0; i < 9; i++) { const ch = row[i]; if (ch === '.') continue; const I = VITAL_INK[kind], full = n >= 2 || (n === 1 && (half ? i >= 5 : i <= 4)); c.fillStyle = ch === 'o' ? I.o : full ? I[ch] : I.off; c.fillRect(x + i, y + j, 1, 1); } });
    for (let i = 0; i < 10; i++) { icon('heart', i * 8, 11, hp - i * 2, 0); if (this.rules.hunger) icon('food', box.width - 9 - i * 8, 11, food - i * 2, 1); if (air > i) icon('bubble', box.width - 9 - i * 8, 0, 2, 0); if (armor > i) icon('shield', i * 8, 0, 2, 0); }
  }
}
