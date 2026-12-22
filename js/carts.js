'use strict';

// =====================================================================
//  Vagonetas (blocks-v12.js: RAIL12, TRACK12). No son bloques: van sueltas sobre las vías y se guardan con la partida.
//  - Con la vagoneta en la mano, clic derecho en una vía: se pone ahí.
//  - Clic derecho en ella: te subes. W empuja hacia donde miras, S frena. Agachado (Mayús), te bajas.
//  - Clic izquierdo: un empujón. Agachado + clic izquierdo: se quita.
//  - Sin vía debajo (una explosión, un derrumbe) caen, con el impulso que llevaban; si caen sobre una vía, se enganchan
//    a ella; si no, se quedan en el suelo hasta que les pongas una.
//  - Son macizas para el jugador: andando contra una por delante o por detrás, la empujas a tu paso; por los lados no
//    se atraviesan; encima te puedes poner de pie. Si viene ella hacia ti, te aparta.
//  - Vía impulsora: con energía acelera (o lanza la que está parada); sin ella frena hasta parar (estación).
//  - Chocan entre ellas (la que va deprisa le pasa casi toda su velocidad a la otra) y un pistón las empuja.
//  - Mayús + clic derecho en una y luego en otra (a menos de 3 bloques): se enganchan (o, si ya lo estaban, se
//    desenganchan). Las enganchadas van como un tren: guardan la distancia y se tiran y empujan unas a otras.
//  - Ctrl + clic derecho: carga en ella el bloque de la mano (se ve dentro) o, si ya va cargada, lo descarga al lado de
//    la vía. Cargada pesa el doble y no te puedes subir.
//  - Vagoneta con TNT (o una cargada con TNT): estalla si choca fuerte (contra otra o contra el final de la vía); al
//    pasar por una vía impulsora encendida se le enciende la mecha (1,5 s). Una explosión cerca también la hace estallar.
//  - Por las cuestas cae sola (y cuesta arriba pierde velocidad). Al final de la vía se para.
//  - En las curvas peraltadas se inclina con la vía (y tú con ella). Si tomas una curva demasiado deprisa para lo que
//    está peraltada, las ruedas chirrían, saltan chispas y frena.
//  Cada tramo de vía es una línea con sus ejes cada dieciseisavo («pieza»); la vagoneta avanza por su largo (s) y, al
//  llegar a un extremo, busca la pieza que empieza justo ahí (en la celda de delante, a su altura o una más abajo).
//  En multijugador, cada uno ve solo las suyas (como las barcas).
// =====================================================================

const CANNON_AMMO = [['bala', 'Bala de hierro'], ['explosiva', 'Barril explosivo'], ['metralla', 'Metralla']];   // munición de la vagoneta cañón (siege.js)
const CART_KINDS = ['', 'big', 'loco', 'cannon'];   // tipos de vagoneta (carts.js: add)
const CART = {
  gravity: 14,      // bloques/s²: lo que empuja una cuesta (por el seno de su pendiente)
  friction: 0.35,   // bloques/s²: rozamiento al rodar
  push: 6,          // bloques/s²: W subido
  brake: 10,        // bloques/s²: S subido
  maxSpeed: 60,     // bloques/s (216 km/h): solo un tope de seguridad; lo que de verdad la limita es el aire (drag)
  gauge: 45,        // bloques/s (162 km/h): donde se llena la barra del velocímetro
  drag: 0.004,      // resistencia del aire: frena drag × v² (a 30 bloques/s, 3,6 bloques/s²; W solo llega a unos 140 km/h)
  grip: 11,         // bloques/s²: la fuerza de lado que aguanta sin chirriar (sobre lo que ya compensa el peralte)
  range: 96,        // se ven hasta aquí como poco (o hasta la distancia de visión, si es más); moverse, se mueven todas
  boost: 12,        // bloques/s²: lo que acelera la vía impulsora encendida
  launch: 4,        // bloques/s: con lo que lanza la vía impulsora una vagoneta parada
  stationBrake: 12, // bloques/s²: lo que frena la vía impulsora apagada
  bounce: 0.6,      // en un choque, lo que rebota (0: se quedan juntas; 1: rebote perfecto)
  pistonSpeed: 8,   // bloques/s: el empujón de un pistón
  couple: 1.3,      // bloques: distancia entre los centros de dos vagonetas enganchadas
  coupleMax: 3,     // bloques: hasta dónde se pueden enganchar dos (luego se acercan solas a su distancia)
  bigLoad: 9,       // lo que lleva la vagoneta de carga (bloques)
  locoMass: 3,      // lo que pesa la locomotora
  locoForce: 18,    // lo que empuja su motor (a todo el regulador): a más peso detrás, arranca más despacio
  locoMax: 20,      // la velocidad que busca a todo el regulador (bloques/s: 72 km/h)
  cannonReload: 2.5, cannonRecoil: 3,
  cargoMass: 2,     // lo que pesa una cargada (una vacía, 1): arranca y frena más despacio y empuja más al chocar
  tntFuse: 1.5,     // segundos: la mecha de la vagoneta con TNT (al pasar por una vía impulsora encendida)
  tntHit: 4,        // bloques/s: a partir de este golpe (contra otra o contra el final de la vía) estalla en el acto
};

class Carts {
  constructor(game) { this.g = game; this.list = []; this.riding = null; this.cache = new Map(); this.dirty = false; this.seq = 0; this.sel = null; this.bars = new Map(); }

  reset() {
    for (const c of this.list) this.dropMesh(c);
    if (this.riding) this.showSpeed(false);
    for (const m of this.bars.values()) this.g.scene.remove(m);
    this.bars.clear(); this.sel = null;
    this.list = []; this.riding = null; this.cache.clear();
  }

  // ---------- Las piezas de vía ----------

  // La pieza de la vía de la celda (x, y, z), o null. Los tramos de un clic (curvas y cuestas) son una pieza entera, y solo
  // si están todas sus celdas.
  pieceAt(x, y, z) {
    const w = this.g.world;
    if (!w || !w.inBounds(x, y, z)) return null;
    const id = w.get(x, y, z), d = BLOCKS[id];
    let key, spec;
    if (d.trackKit) {
      const kd = d.trackKit;
      key = 'k' + kd.k + ':' + kd.q + ':' + (x - kd.dx) + ',' + (y - (kd.dy || 0)) + ',' + (z - kd.dz);
      if (this.cache.has(key)) return this.cache.get(key);
      for (const [a, b, c, cid] of RAIL12.kitCells(kd, x, y, z)) if (w.get(a, b, c) !== cid) return null;
      spec = TRACK12.kitSpecAt(kd, x, y, z);
    } else if (d.rail) {
      const sk = TRACK12.shapeKey(w.getFn, x, y, z, id);
      key = 'r' + x + ',' + y + ',' + z + ':' + sk + ':' + id;
      if (this.cache.has(key)) return this.cache.get(key);
      spec = TRACK12.moveSpec(TRACK12.DYN[sk], x, y, z);
    } else return null;
    const p = this.build(spec, key);
    if (d.turnout) p.turn = { x, y, z, id };   // (desvío amplio: carts.otherWay)
    p.boost = d.boostRail ? (d.boostRail.on ? 1 : -1) : 0;   // vía impulsora: 1 encendida, -1 apagada
    if (this.cache.size > 4000) this.cache.clear();
    this.cache.set(key, p);
    return p;
  }

  // Ejes de la vía cada dieciseisavo: punto de rodadura (lo alto de los raíles), arriba y adelante; s, lo recorrido.
  build(spec, key) {
    const L = TRACK12.lengthOf(spec), n = Math.max(2, Math.ceil(L * 16)) + 1;
    const P = new Float64Array(n * 3), U = new Float64Array(n * 3), Tg = new Float64Array(n * 3), S = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const f = TRACK12.frame(spec, i / (n - 1));
      for (let k = 0; k < 3; k++) { P[i * 3 + k] = f.p[k] + f.up[k] * TRACK12.RIDE; U[i * 3 + k] = f.up[k]; Tg[i * 3 + k] = f.t[k]; }
      if (i) S[i] = S[i - 1] + Math.hypot(P[i * 3] - P[i * 3 - 3], P[i * 3 + 1] - P[i * 3 - 2], P[i * 3 + 2] - P[i * 3 - 1]);
    }
    const end = (u, sign) => {
      const p = TRACK12.at(spec, u), f = TRACK12.frame(spec, u), h = Math.hypot(f.t[0], f.t[2]) || 1;
      return { x: p[0], y: p[1], z: p[2], hx: sign * f.t[0] / h, hz: sign * f.t[2] / h };
    };
    return { key, n, P, U, T: Tg, S, len: S[n - 1], ends: [end(0, -1), end(1, 1)], rho: spec.kind === 'arc' ? spec.r : spec.rho || Infinity, spec };
  }

  // Lo de la pieza en s (de 0 a su largo): { p, up, t, beta } (beta: el peralte ahí).
  sample(pc, s) {
    const S = pc.S, n = pc.n;
    let lo = 0, hi = n - 1;
    s = Math.max(0, Math.min(pc.len, s));
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; }
    const k = S[hi] > S[lo] ? (s - S[lo]) / (S[hi] - S[lo]) : 0, i = lo * 3, j = hi * 3;
    const mix = (A) => [A[i] + (A[j] - A[i]) * k, A[i + 1] + (A[j + 1] - A[i + 1]) * k, A[i + 2] + (A[j + 2] - A[i + 2]) * k];
    const up = TRACK12.v.norm(mix(pc.U)), t = TRACK12.v.norm(mix(pc.T));
    const u = s / (pc.len || 1), beta = pc.spec.bank ? pc.spec.bank * Math.sin(Math.PI * u) : 0;
    return { p: mix(pc.P), up, t, beta };
  }

  // El punto de la pieza más cercano a (x, y, z): { s, d }.
  nearest(pc, x, y, z) {
    let best = 0, bd = Infinity;
    for (let i = 0; i < pc.n; i++) { const d = Math.hypot(pc.P[i * 3] - x, pc.P[i * 3 + 1] - y, pc.P[i * 3 + 2] - z); if (d < bd) { bd = d; best = i; } }
    return { s: pc.S[best], d: bd };
  }

  // Un desvío amplio: la pieza por donde ahora no manda (el ramal, si está recto; lo recto, si está cambiado), o null.
  otherWay(pc) {
    if (!pc || !pc.turn) return null;
    if (pc.other) return pc.other;
    const { x, y, z, id } = pc.turn, kd = Object.assign({}, BLOCKS[id].trackKit);
    kd.k = TRACK12.KITS[kd.k].other;
    const p = this.build(TRACK12.kitSpecAt(kd, x, y, z), 'k' + kd.k + ':' + kd.q + ':' + (x - kd.dx) + ',' + y + ',' + (z - kd.dz));
    p.turn = { x, y, z, id: BLOCKS[id].turnout.alt }; p.boost = 0; p.other = pc; pc.other = p;
    return p;
  }

  // Las piezas que siguen a pc por su extremo e, en los desvíos amplios también por donde no manda: [{ piece, end }...].
  nextAll(pc, e) {
    const a = this.next(pc, e), out = a ? [a] : [], o = a && !a.trail && this.otherWay(a.piece);
    if (o) { const E = pc.ends[e]; for (let j = 0; j < 2; j++) { const F = o.ends[j]; if (Math.hypot(F.x - E.x, F.y - E.y, F.z - E.z) < 0.02) out.push({ piece: o, end: j }); } }
    return out;
  }

  // La pieza que sigue a la pieza pc por su extremo e (0 o 1): { piece, end } (end: por cuál de sus extremos se entra).
  next(pc, e) {
    const E = pc.ends[e], cx = Math.floor(E.x + E.hx * 0.02), cz = Math.floor(E.z + E.hz * 0.02), y0 = Math.round(E.y);
    for (const y of [y0, y0 - 1]) {
      const q = this.pieceAt(cx, y, cz);
      if (!q || q.key === pc.key) continue;
      const fits = (w) => { for (let j = 0; j < 2; j++) { const F = w.ends[j]; if (Math.abs(F.x - E.x) < 0.02 && Math.abs(F.z - E.z) < 0.02 && Math.abs(F.y - E.y) < 0.02) return j; } return -1; };
      let j = fits(q);
      if (j >= 0) return { piece: q, end: j };
      // Un desvío amplio, llegando por donde no manda (de talón): pasa igual, y los trenes lo cambian (trail).
      const o = this.otherWay(q);
      if (o && o.key !== pc.key && (j = fits(o)) >= 0) return { piece: o, end: j, trail: o.turn };
    }
    return null;
  }

  // La vía más cercana a (x, y, z) (en las celdas de alrededor): { piece, s } o null.
  snap(x, y, z, maxD = 1.2) {
    let best = null;
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    for (let dy = -2; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const pc = this.pieceAt(X + dx, Y + dy, Z + dz);
      if (!pc) continue;
      for (const q of pc.turn ? [pc, this.otherWay(pc)] : [pc]) {
        const r = this.nearest(q, x, y, z), d = r.d + (q === pc ? 0 : 0.02);   // (en lo que comparten los dos ramales, el que manda)
        if (d <= maxD && (!best || d < best.d)) best = { piece: q, s: r.s, d };
      }
    }
    return best;
  }

  // Se ha puesto o quitado una vía: las piezas guardadas ya no valen (se mira otra vez dónde está cada vagoneta).
  trackChanged() { this.cache.clear(); this.dirty = true; }

  // ---------- Vagonetas ----------

  // Una suelta (sin vía) en (x, y, z): cae hasta el suelo (o hasta una vía).
  addFree(x, y, z, cargo = 0, kind = '') {
    const c = this.add(null, 0, cargo, [x, y, z], kind);
    return c;
  }

  // kind: '' (la normal), 'big' (de carga), 'loco' (locomotora) o 'cannon' (con cañón).
  add(piece, s, cargo = 0, at, kind = '') {
    if (kind === true) kind = 'big';
    if (!CART_KINDS.includes(kind) && !TRAIN[kind]) kind = '';
    const c = { kind, big: kind === 'big', loco: kind === 'loco' ? { thr: 0, gear: 1 } : null, cannon: kind === 'cannon' ? { reload: 0, ammo: 0 } : null, front: 1, load: [], id: ++this.seq, ...this.railPart(kind), links: [], cargo: 0, fuse: 0, piece, s, v: 0, dirSign: 0, x: 0, y: 0, z: 0, up: [0, 1, 0], t: [0, 0, 1], beta: 0, mesh: null, cell: '', lightT: 0, squealT: 0 };
    if (at) [c.x, c.y, c.z] = at;
    this.list.push(c);
    this.place(c);
    if (cargo) this.setCargo(c, cargo);
    return c;
  }

  // Lo que lleva de más un tren (trains.js); nada, si es una vagoneta.
  railPart(kind) {
    const S = TRAIN[kind];
    return S ? { rail: S, hook: new Map(), roll: 0, big: !!S.load, loco: S.force ? { thr: 0, gear: 1, stop: false } : null } : null;
  }

  // Con la vagoneta en la mano, clic derecho en una vía. (look: hacia dónde mira quien la pone)
  placeOn(h, kind, look) {
    const g = this.g;
    if (kind === undefined) { const it = BLOCKS[g.hotbar[g.slot]]; kind = it && it.cartItem; }
    if (kind === true || !kind) kind = '';   // (la vagoneta normal: cartItem true. Ojo: en add, true es la de carga)
    if (this.remote) { if (h) this.ask('place', { x: h.x, y: h.y, z: h.z, k: kind === 'tnt' || TRAIN[kind] || CART_KINDS.includes(kind) ? kind : '', dx: g.lastDir ? +g.lastDir.x.toFixed(2) : 0, dz: g.lastDir ? +g.lastDir.z.toFixed(2) : -1 }); g.swingT = 1; return; }
    if (TRAIN[kind]) { this.putTrain(h, kind, look || g.lastDir || { x: 0, z: -1 }); return; }
    let pc = h && this.pieceAt(h.x, h.y, h.z);
    if (!pc) { this.say('La vagoneta va encima de una vía'); return; }
    if (pc.turn) { const o = this.otherWay(pc), d = (q) => this.nearest(q, h.x + 0.5, h.y + 0.1, h.z + 0.5).d; if (d(o) < d(pc) - 0.1) pc = o; }   // (en el ramal que se ha tocado)
    const r = this.nearest(pc, h.x + 0.5, h.y + 0.1, h.z + 0.5);
    const at = this.sample(pc, r.s).p;
    if (this.list.some((c) => (c.rail ? this.overTrain(c, at, 0.5) : Math.hypot(c.x - at[0], c.y - at[1], c.z - at[2]) < 1.1))) { this.say('Ahí ya hay una vagoneta'); return; }
    const c = this.add(pc, r.s, kind === 'tnt' ? B.TNT : 0, null, kind === 'tnt' ? '' : kind);
    if (c.loco) { const d = g.lastDir || { x: 0, z: -1 }; c.front = d.x * c.t[0] + d.z * c.t[2] < 0 ? -1 : 1; this.place(c); }   // (el morro, hacia donde miras)
    Sound.block('place', 'metal');
    if (!this.replyTo) g.swingT = 1;
  }

  // Agachado + clic izquierdo: se quita (en red, se lo pide al anfitrión).
  pickUp(c) {
    if (this.remote) { this.ask('remove', { i: c.id }); return; }
    if (c.rider) { this.say('Va alguien montado'); return; }
    this.remove(c);
  }

  remove(c) {
    if (this.riding === c) this.dismount();
    for (const o of c.links) { o.links.splice(o.links.indexOf(c), 1); if (o.hook) o.hook.delete(c); }
    c.links = []; if (c.hook) c.hook.clear();
    if (this.sel === c) this.sel = null;
    this.dropMesh(c);
    this.list.splice(this.list.indexOf(c), 1);
  }

  dropMesh(c) { if (c.barrel) { this.g.scene.remove(c.barrel); c.barrel = null; } if (c.mesh) { this.g.scene.remove(c.mesh); c.mesh.material.dispose(); c.mesh = null; } }

  geometry() {
    if (this.geo) return this.geo;
    const boxes = RAIL12.cartBoxes.map(([q, t]) => [[q[0] / 16 - 0.5, q[1] / 16, q[2] / 16 - 0.5, q[3] / 16 - 0.5, q[4] / 16, q[5] / 16 - 0.5], t]);
    return (this.geo = this.g.movers.build([{ boxes }]));
  }

  // La de cada tipo (las cajas de blocks-v12.js): la de carga, con tablas a los lados; la locomotora; la del cañón (sin el
  // tubo, que apunta por su cuenta: barrelGeometry).
  geometryFor(kind) {
    const map = this.geos || (this.geos = new Map());
    if (!kind) return this.geometry();
    if (map.has(kind)) return map.get(kind);
    const list = kind === 'big' ? BLOCKS[RAIL12.bigCart].boxes.map((q) => [[q.b[0] * 16, q.b[1] * 16, q.b[2] * 16, q.b[3] * 16, q.b[4] * 16, q.b[5] * 16], q.t])
      : kind === 'loco' ? RAIL12.locoBoxes : RAIL12.cannonBoxes;
    const boxes = list.map(([q, t]) => [[q[0] / 16 - 0.5, q[1] / 16, q[2] / 16 - 0.5, q[3] / 16 - 0.5, q[4] / 16, q[5] / 16 - 0.5], t]);
    const geo = this.g.movers.build([{ boxes }]);
    map.set(kind, geo);
    return geo;
  }

  barrelGeometry() {
    if (this.geoBarrel) return this.geoBarrel;
    const boxes = RAIL12.cannonBarrel.map(([q, t]) => [q.map((v) => v / 16), t]);
    return (this.geoBarrel = this.g.movers.build([{ boxes }]));
  }

  // Pone la vagoneta (y su dibujo) donde le toca en su pieza.
  place(c) {
    if (c.rail) { this.placeTrain(c); return; }
    let f;
    if (c.piece) { f = this.sample(c.piece, c.s); [c.x, c.y, c.z] = f.p; c.up = f.up; c.t = f.t; c.beta = f.beta; }
    else {
      // Suelta (sin vía): derecha, mirando hacia donde iba.
      const h = Math.hypot(c.t[0], c.t[2]) || 1;
      c.t = [c.t[0] / h, 0, c.t[2] / h]; c.up = [0, 1, 0]; c.beta = 0;
      f = { up: c.up, t: c.t };
    }
    this.orient(c, f.up, c.front < 0 ? TRACK12.v.mul(f.t, -1) : f.t);
  }

  // El dibujo, en (c.x, c.y, c.z) con esos ejes (lo hace si aún no lo tiene).
  orient(c, up, t) {
    if (c.rail) { this.orientTrain(c); return; }
    if (!c.mesh) {
      c.mesh = new THREE.Mesh(this.geometryFor(c.kind), this.g.movers.mat.clone());
      if (c.cannon) {
        c.barrel = new THREE.Mesh(this.barrelGeometry(), c.mesh.material);
        c.barrel.matrixAutoUpdate = false;
        this.g.scene.add(c.barrel);
      }
      c.mesh.matrixAutoUpdate = false;
      this.g.scene.add(c.mesh);
      c.lightT = 0;
    }
    const r = TRACK12.v.cross(up, t);
    c.mesh.matrix.makeBasis(new THREE.Vector3(r[0], r[1], r[2]), new THREE.Vector3(up[0], up[1], up[2]), new THREE.Vector3(t[0], t[1], t[2]));
    c.mesh.matrix.setPosition(c.x, c.y, c.z);
    c.mesh.matrixWorldNeedsUpdate = true;
    if (c.barrel) this.aimBarrel(c, up, t);
  }

  // El tubo del cañón: hacia donde mira quien va en ella (dentro de lo que se puede apuntar) o, si no va nadie, a lo largo
  // de la vía.
  aimBarrel(c, up, t) {
    const v = TRACK12.v;
    let d = c.aim;
    if (!d) d = t;
    const o = v.add([c.x, c.y, c.z], v.mul(up, 1.12)), z = v.norm(d), x = v.norm(v.cross([0, 1, 0], z)), y = v.cross(z, x);
    c.barrel.matrix.makeBasis(new THREE.Vector3(x[0], x[1], x[2]), new THREE.Vector3(y[0], y[1], y[2]), new THREE.Vector3(z[0], z[1], z[2]));
    c.barrel.matrix.setPosition(o[0], o[1], o[2]);
    c.barrel.matrixWorldNeedsUpdate = true;
    c.barrel.visible = c.mesh.visible;
  }

  // Rayo contra las vagonetas (la tuya no): { cart, t } de la más cercana.
  raycast(o, dir, maxDist) {
    let best = null;
    for (const c of this.list) {
      if (c === this.riding) continue;
      if (c.rail) { const t = this.rayTrain(c, o, dir); if (t !== null && t <= maxDist && (!best || t < best.t)) best = { cart: c, t }; continue; }
      const hit = rayBox(o, dir, [c.x - 0.55, c.y - 0.05, c.z - 0.55, c.x + 0.55, c.y + 0.75, c.z + 0.55]);
      if (hit && hit.t <= maxDist && (!best || hit.t < best.t)) best = { cart: c, t: hit.t };
    }
    return best;
  }

  // Clic izquierdo: un empujón hacia donde miras (lo que vaya a lo largo de la vía).
  shove(c, dir) {
    if (this.remote) { this.ask('shove', { i: c.id, dx: +dir.x.toFixed(3), dy: +dir.y.toFixed(3), dz: +dir.z.toFixed(3) }); Sound.block('step', 'metal'); return; }
    if (!c.piece) { c.vx = (c.vx || 0) + dir.x * 3; c.vz = (c.vz || 0) + dir.z * 3; c.vy = Math.max(c.vy || 0, 2); Sound.block('step', 'metal'); return; }   // (suelta: la mueves un poco)
    const k = dir.x * c.t[0] + dir.y * c.t[1] + dir.z * c.t[2];
    c.v += (k >= 0 ? 1 : -1) * (c.rail ? 6 / this.mass(c) : 4);
    Sound.block('step', 'metal');
  }

  mount(c) {
    const g = this.g;
    if (this.riding) return;
    if (c.rail && !c.rail.eye) { g.toast(c.rail.name + ': aquí no se puede subir' + (c.rail.load ? '. Ctrl + clic derecho con un bloque: cargarlo' : '')); return; }
    if (c.cargo || c.load.length) { g.toast('Va cargada: Ctrl + clic derecho para descargarla'); return; }
    if (c.rider && c.rider !== g.net.id) { g.toast('Ya va alguien en esa vagoneta'); return; }
    if (this.remote) { this.ask('mount', { i: c.id }); c.rider = g.net.id; this.sendT = 0; }
    this.riding = c; c.mountT = 0; c.viewYaw = undefined;
    g.player.flying = false;
    g.toast(c.rail ? c.rail.name + (c.loco ? ': W sube el regulador (hacia donde miras), S lo baja y, a cero, frena. Clic izquierdo: ' + (c.rail.horn === 'bell' ? 'campana' : 'bocina') : ': buen viaje') + '. Mayús para bajarte'
      : c.loco ? 'En la locomotora: W sube el regulador (arranca hacia donde miras), S lo baja y, a cero, frena. Mayús para bajarte'
      : c.cannon ? 'En la vagoneta cañón: apunta mirando, clic izquierdo dispara, 1-3 cambia la munición. W / S, como en la vagoneta. Mayús para bajarte'
      : 'En la vagoneta: W empuja hacia donde miras, S frena, Mayús para bajarte');
    this.shownExtra = null;
    this.showSpeed(true);
  }

  dismount() {
    const g = this.g, c = this.riding, w = g.world;
    if (!c) return;
    this.riding = null;
    c.aim = null;
    this.showSpeed(false);
    if (this.remote) { this.ask('dismount', { i: c.id }); c.rider = 0; }
    if (c.rail) { this.leaveTrain(c); return; }
    // De pie al lado de la vía, si hay sitio; si no, encima de la vagoneta.
    const r = TRACK12.v.cross(c.up, c.t), fy = Math.floor(c.y + 0.3);
    const free = (x, y, z) => !BLOCKS[w.get(x, y, z)].solid && !BLOCKS[w.get(x, y + 1, z)].solid;
    for (const k of [1.1, -1.1]) {
      const x = c.x + r[0] * k, z = c.z + r[2] * k;
      if (free(Math.floor(x), fy, Math.floor(z))) { g.player.pos.set(x, fy + 0.02, z); g.player.vel.set(0, 0, 0); return; }
    }
    g.player.pos.set(c.x, c.y + 1, c.z); g.player.vel.set(0, 0, 0);
  }

  // Cada fotograma, en vez de mover al jugador (Game.frame): mueve la vagoneta en que vas y te lleva en ella.
  drive(dt, ctl) {
    const g = this.g, c = this.riding, p = g.player;
    c.mountT += dt;
    if (ctl.sneak && c.mountT > 0.3) { this.dismount(); return; }
    if (this.remote) {
      // La mueve el anfitrión: le mandamos los mandos (10 veces por segundo, o en cuanto cambian).
      const d = g.lastDir || { x: 0, z: -1 }, key = (ctl.forward ? 1 : 0) + (ctl.back ? 2 : 0);
      this.sendT = (this.sendT || 0) - dt;
      if (this.sendT <= 0 || key !== this.sentKey) { this.sendT = 0.1; this.sentKey = key; this.ask('drive', { i: c.id, k: key, dx: +d.x.toFixed(2), dz: +d.z.toFixed(2) }); }
    } else if (c.rail) { this.trainCtl = ctl; this.stepped = this.stepTrain(c, dt); if (this.riding !== c) return; }
    else this.step(c, dt, ctl);
    // La vista gira con la vagoneta: lo que ha girado la vía desde el fotograma anterior se suma a hacia donde miras (en
    // múltiplos de media vuelta no cuenta: al pasar a otra pieza recorrida al revés, su «adelante» se da la vuelta).
    const yawT = Math.atan2(-c.t[0], -c.t[2]);
    if (c.viewYaw !== undefined) {
      let d = yawT - c.viewYaw;
      d = ((d + Math.PI / 2) % Math.PI + Math.PI) % Math.PI - Math.PI / 2;
      p.yaw += d;
    }
    c.viewYaw = yawT;
    if (c.cannon) { c.aim = this.aimFrom(g.lastDir || { x: 0, y: 0, z: -1 }); if (c.barrel) this.aimBarrel(c, c.up, c.t); }
    this.seat(c);
    this.updateSpeed(c);
  }

  // El jugador, sentado en la vagoneta c (también tras ajustar los enganches, que la mueven un poco).
  seat(c) {
    const p = this.g.player;
    if (c.rail) { const e = this.trainEye(c); p.pos.set(e[0], e[1] - CONFIG.player.eyeHeight, e[2]); p.vel.set(0, 0, 0); p.onGround = true; return; }
    p.pos.set(c.x + c.up[0] * 0.2, c.y + c.up[1] * 0.2, c.z + c.up[2] * 0.2);
    p.vel.set(0, 0, 0); p.onGround = true;
  }

  // ---------- Velocímetro (yendo en la vagoneta): km/h (un bloque, un metro), una barra hasta la velocidad máxima y en
  // naranja mientras chirría en una curva. ----------
  showSpeed(on) {
    const el = document.getElementById('cartSpeed');
    if (el) el.classList.toggle('hidden', !on);
    this.shownKmh = -1;
  }

  updateSpeed(c) {
    const el = document.getElementById('cartSpeed');
    if (!el) return;
    const kmh = Math.round(Math.abs(c.v) * 3.6), squeal = c.squealT > 0;
    const extra = c.loco ? 'Regulador ' + Math.round(c.loco.thr * 100) + ' %' + (c.loco.thr > 0 ? (c.loco.gear > 0 ? ' · adelante' : ' · marcha atrás') : '') + ' (W / S)'
      : c.cannon ? CANNON_AMMO[c.cannon.ammo % CANNON_AMMO.length][1] + ' (1-3) · ' + (c.cannon.reload > 0 ? 'recargando ' + Math.ceil(c.cannon.reload) + ' s' : 'clic: disparar') : '';
    if (extra !== this.shownExtra) { this.shownExtra = extra; const ex = el.querySelector('.extra'); if (ex) ex.textContent = extra; }
    if (kmh === this.shownKmh && squeal === this.shownSqueal) return;
    this.shownKmh = kmh; this.shownSqueal = squeal;
    el.firstChild.textContent = kmh;
    el.querySelector('i').style.width = Math.min(100, Math.abs(c.v) / CART.gauge * 100) + '%';
    el.classList.toggle('squeal', squeal);
  }

  // Lo que se inclina la vista yendo en la vagoneta (el peralte, visto hacia donde miras): para camera.rotation.z.
  viewRoll(yaw) {
    const c = this.riding;
    if (!c) return 0;
    const right = c.up[0] * Math.cos(yaw) - c.up[2] * Math.sin(yaw);
    return -Math.asin(Math.max(-1, Math.min(1, right)));
  }

  // Un paso de la vagoneta: en trocitos de como mucho 0,4 bloques (deprisa, varios por fotograma), y luego se dibuja donde
  // ha quedado.
  step(c, dt, ctl) {
    const n = Math.max(1, Math.min(24, Math.ceil(Math.abs(c.v) * dt / 0.4)));
    for (let i = 0; i < n; i++) this.move(c, dt / n, ctl);
    if (!c.piece) { this.fall(c, dt); return; }
    this.place(c);
    // Traqueteo al pasar de una celda a otra (en la que vas).
    const cell = Math.floor(c.x) + ',' + Math.floor(c.z);
    if (cell !== c.cell) { if (c === this.riding && Math.abs(c.v) > 0.8 && c.cell) Sound.block('step', 'metal'); c.cell = cell; }
  }

  // Sin vía: cae (gravedad, con lo que llevaba de lado), choca con los bloques macizos y, en el suelo, se frena. Si toca
  // una vía, se engancha a ella (con la velocidad que lleve a lo largo de la vía).
  fall(c, dt) {
    const w = this.g.world, solid = (x, y, z) => w.inBounds(Math.floor(x), Math.floor(y), Math.floor(z)) && !!BLOCKS[w.get(Math.floor(x), Math.floor(y), Math.floor(z))].solid;
    c.vx = c.vx || 0; c.vy = c.vy || 0; c.vz = c.vz || 0;
    const n = Math.max(1, Math.ceil(Math.hypot(c.vx, c.vy, c.vz) * dt / 0.3)), h = dt / n;
    let landed = false;
    for (let i = 0; i < n; i++) {
      c.vy = Math.max(-40, c.vy - 22 * h);
      // De lado: si hay un macizo delante (a media altura), se para.
      const nx = c.x + c.vx * h, nz = c.z + c.vz * h;
      if (!solid(nx, c.y + 0.4, c.z)) c.x = nx; else c.vx = 0;
      if (!solid(c.x, c.y + 0.4, nz)) c.z = nz; else c.vz = 0;
      // Hacia abajo: se posa en lo alto del macizo.
      const ny = c.y + c.vy * h;
      if (c.vy <= 0 && solid(c.x, ny - 0.001, c.z)) {
        const top = Math.floor(ny - 0.001) + 1;
        if (c.vy < -7 && this.hear(c.x, c.z)) Sound.block('place', 'metal');
        c.y = top + 0.01; c.vy = 0; landed = true;
      } else if (c.vy > 0 && solid(c.x, ny + 0.8, c.z)) c.vy = 0;
      else c.y = ny;
      if (c.y < -4) { this.remove(c); return; }
    }
    if (landed) { const k = Math.max(0, 1 - 6 * dt); c.vx *= k; c.vz *= k; }
    // ¿Ha caído sobre una vía (o junto a ella)?
    if (c.vy <= 0) {
      const r = this.snap(c.x, c.y + 0.1, c.z, landed ? 0.6 : 0.35);
      if (r) {
        const f = this.sample(r.piece, r.s);
        c.piece = r.piece; c.s = r.s; c.v = c.vx * f.t[0] + c.vz * f.t[2]; c.vx = c.vy = c.vz = 0;
        if (c.rail) c.front = c.t[0] * f.t[0] + c.t[2] * f.t[2] < 0 ? -1 : 1;   // (el morro, hacia donde lo tenía)
      }
    }
    this.place(c);
  }

  // Un trocito de paso: cuestas, rozamiento y aire, lo que se empuja o frena, el chirrido en curva y el paso a otra pieza.
  move(c, dt, ctl) {
    const g = this.g;
    if (this.dirty) this.resnap(c);
    if (c.squealT > 0) c.squealT -= dt;
    if (!c.piece) { c.v = 0; return; }
    const f = this.sample(c.piece, c.s), m = this.mass(c);
    let a = -CART.gravity * f.t[1];
    if (c.v) a -= Math.sign(c.v) * (CART.friction + CART.drag * c.v * c.v);
    // Locomotora: el regulador (W lo sube y S lo baja, yendo en ella) y su motor, hacia donde va el morro (o hacia atrás,
    // marcha atrás). En una estación (vía impulsora apagada) se para y espera; al encenderse, sigue.
    if (c.loco) {
      const L = c.loco, fwd = c.front * L.gear;
      if (ctl) {
        const d = ctl.dir || g.lastDir || { x: 0, z: -1 }, k = (d.x * f.t[0] + d.z * f.t[2]) * c.front;
        if (ctl.forward) { if (L.thr === 0 && Math.abs(k) > 0.05) L.gear = k > 0 ? 1 : -1; L.thr = Math.min(1, L.thr + 0.5 * dt); }
        if (ctl.back) L.thr = Math.max(0, L.thr - 0.8 * dt);
      }
      // (En una estación se para en seco, con el tren entero, y espera a que la enciendan.)
      if (c.piece.boost < 0) { if (c.v) { for (const o of this.train(c)) o.v = 0; if (this.hear(c.x, c.z)) Sound.block('step', 'metal'); } c.v = 0; a = 0; }
      else if (L.thr > 0) {
        const want = L.thr * CART.locoMax, along = c.v * fwd;
        if (along < want) a += fwd * CART.locoForce * L.thr / m;
        else if (along > want + 1) a -= fwd * 2;
      }
      ctl = ctl && { back: ctl.back && L.thr === 0, dir: ctl.dir };   // (con el regulador a cero, S frena; W no empuja: el motor)
    }
    if (ctl) {
      const d = ctl.dir || g.lastDir || { x: 0, y: 0, z: -1 }, k = d.x * f.t[0] + d.z * f.t[2];
      if (ctl.forward && Math.abs(k) > 0.05) a += Math.sign(k) * CART.push / m;
      if (ctl.back) { if (Math.abs(c.v) < CART.brake / m * dt) { c.v = 0; a = 0; } else a -= Math.sign(c.v) * CART.brake / m; }
    }
    // Vía impulsora: encendida, acelera hacia donde va (parada, la lanza hacia donde sigue la vía); apagada, frena.
    if (c.piece.boost > 0) {
      if (this.bomb(c) || this.fireworks(c)) this.light(c);   // (con un explosivo o fuegos: se le enciende la mecha)
      if (Math.abs(c.v) > 0.05) a += Math.sign(c.v) * CART.boost / m;
      else {
        const open0 = !!this.next(c.piece, 0), open1 = !!this.next(c.piece, 1);
        // (Si la vía sigue por los dos lados, hacia donde iba antes de pararse: sale de la estación.)
        const dir = open0 !== open1 ? (open1 ? 1 : -1) : c.dirSign || 0;
        if (dir) c.v = dir * CART.launch;
      }
    } else if (c.piece.boost < 0) {
      // (La primera vez que frena una apagada yendo en ella, se dice por qué y cómo se enciende.)
      if (c === this.riding && !this.boostHint && Math.abs(c.v) > 0.5) { this.boostHint = true; g.toast('Vía impulsora apagada: frena (es una estación). Para que acelere, ponle al lado (o debajo) una palanca, un botón o un bloque de energía'); }
      if (Math.abs(c.v) < CART.stationBrake / m * dt) { c.v = 0; a = 0; } else a -= Math.sign(c.v) * CART.stationBrake / m;
    }
    // En curva: lo que empuja hacia fuera (v² / r) menos lo que compensa el peralte. Si pasa de lo que aguantan las
    // ruedas, chirrían y frena.
    if (c.piece.rho < Infinity) {
      const side = c.v * c.v / c.piece.rho - 9.8 * Math.tan(f.beta);
      if (side > CART.grip) {
        a -= Math.sign(c.v) * Math.min(8, (side - CART.grip) * 0.4);
        this.squeal(c, dt);
      }
    }
    const v0 = c.v;
    c.v += a * dt;
    if (v0 && Math.sign(c.v) !== Math.sign(v0) && Math.abs(-CART.gravity * f.t[1]) < CART.friction) c.v = 0;   // (el rozamiento no lo hace ir hacia atrás)
    c.v = Math.max(-CART.maxSpeed, Math.min(CART.maxSpeed, c.v));
    if (!this.advance(c, c.v * dt)) {   // (al final de la vía, se para)
      if (Math.abs(c.v) > 2 && this.hear(c.x, c.z)) Sound.block('step', 'metal');
      if (this.bomb(c) && Math.abs(c.v) > this.hitLimit(c)) this.light(c, 0.001);   // (con un explosivo, si llega deprisa: estalla)
      c.v = 0;
    }
    if (Math.abs(c.v) > 0.05) c.dirSign = Math.sign(c.v);   // (hacia dónde va por su pieza: lo recuerda parada)
    if (c.s > c.piece.len || c.s < 0) c.s = Math.max(0, Math.min(c.piece.len, c.s));
  }

  // Las vagonetas del tren de c (ella y todas las enganchadas, una tras otra).
  train(c) {
    const out = [c], seen = new Set(out);
    for (let i = 0; i < out.length; i++) for (const o of out[i].links) if (!seen.has(o)) { seen.add(o); out.push(o); }
    return out;
  }

  // Avanza la vagoneta ds por la vía (hacia atrás si es negativo), pasando a las piezas siguientes. Al pasar a una pieza
  // recorrida al revés, su velocidad (y hacia dónde iba) cambian de signo. false si se ha topado con el final de la vía.
  advance(c, ds) {
    c.s += ds;
    for (let guard = 0; guard < 32 && (c.s > c.piece.len || c.s < 0); guard++) {
      const e = c.s > c.piece.len ? 1 : 0, over = e ? c.s - c.piece.len : -c.s, nx = this.next(c.piece, e);
      if (!nx) { c.s = e ? c.piece.len : 0; return false; }
      if (nx.trail && c.trail) c.trail.push(nx.trail);
      const k = (e ? 1 : -1) * (nx.end === 0 ? 1 : -1);
      c.v *= k; c.dirSign *= k; c.front *= k;
      c.piece = nx.piece;
      c.s = nx.end === 0 ? over : c.piece.len - over;
    }
    return true;
  }

  // Chispas en las ruedas y chirrido (como mucho, cada poco).
  squeal(c, dt) {
    const g = this.g;
    if (c.squealT > 0) return;
    c.squealT = 0.18;
    if (Math.hypot(c.x - g.player.pos.x, c.z - g.player.pos.z) < 24) Sound.fizz();
    if (!g.particles || !CONFIG.graphics.particles) return;
    const r = TRACK12.v.cross(c.up, c.t), spark = Particles.wholeTile(T_SPARK);
    for (const k of [-0.45, 0.45]) for (let i = 0; i < 3; i++) {
      g.particles.spawn({ x: c.x + r[0] * k, y: c.y + 0.05, z: c.z + r[2] * k, vx: (Math.random() - 0.5) * 2 - c.t[0] * c.v * 0.2, vy: 1 + Math.random() * 1.5,
        vz: (Math.random() - 0.5) * 2 - c.t[2] * c.v * 0.2, life: 0.35, size: 0.06, grav: 9, uv: spark, r: 1, g: 0.85, b: 0.5, kind: 2 });
    }
  }

  // Tras cambiar las vías: la pieza de la vagoneta, otra vez (si ya no hay vía, se queda parada donde está).
  resnap(c) {
    const r = this.snap(c.x, c.y, c.z, 0.6);
    if (!r) {
      if (c.piece) { c.vx = c.t[0] * c.v; c.vy = c.t[1] * c.v; c.vz = c.t[2] * c.v; }   // (cae con el impulso que llevaba)
      c.piece = null; c.v = 0; return;
    }
    if (c.piece && r.piece.key === c.piece.key) return;
    c.piece = r.piece; c.s = r.s;
  }

  // ¿Se oye lo que pasa en (x, z)? (Ahora se mueven también las lejanas: sus golpes, no.)
  hear(x, z) { const P = this.g.player.pos; return Math.hypot(x - P.x, z - P.z) < 40; }

  // Hasta dónde se ven: la distancia de visión (y como poco CART.range).
  viewRange() {
    const g = this.g, R = typeof RENDER_DISTANCES !== 'undefined' && RENDER_DISTANCES[g.renderDist] ? RENDER_DISTANCES[g.renderDist].d : 0;
    return Math.max(CART.range, R || 0);
  }

  // Cada fotograma: las que no llevas tú, y su luz. Se mueven todas, también las que están lejos o no se ven: una que
  // se aleja cuesta abajo, o a la que se le pierde de vista, sigue su camino (antes, a más de CART.range, se paraba).
  update(dt) {
    const g = this.g, P = g.player.pos, close = [];
    if (this.remote) { this.followRemote(dt); return; }
    this.stepTrains(dt);
    const eyes = g.net.isHost ? g.net.bodies() : [], see = this.viewRange();
    for (const c of this.list) {
      const mine = Math.hypot(c.x - P.x, c.z - P.z) < see;
      if (c.mesh) c.mesh.visible = mine;
      close.push(c);
      if (c !== this.riding && !c.rail) this.step(c, dt, c.rider ? this.remoteCtl(c) : null);
      this.engineFx(c, dt, c.loco && c.loco.thr > 0 ? c.loco.thr : 0);
      if (c.cannon && c.cannon.reload > 0) c.cannon.reload -= dt;
      c.lightT -= dt;
      if (c.lightT <= 0 && c.mesh) {
        c.lightT = 0.3;
        const b = Math.max(0.2, g.brightnessAt(Math.floor(c.x), Math.floor(c.y + (c.rail ? 2 : 0.5)), Math.floor(c.z)));
        if (c === this.sel) c.mesh.material.color.setRGB(b * 1.5, b * 1.15, b * 0.35); else c.mesh.material.color.setScalar(b);   // (la elegida para enganchar, dorada)
      }
    }
    for (const c of this.list) if (c.show) this.showStep(c, dt);   // (las que están lanzando sus fuegos)
    this.trackDevices(close, dt);
    // Las de TNT con la mecha encendida: parpadean, echan humo y, al acabarse, estallan.
    for (const c of this.list.filter((x) => x.fuse > 0)) {
      c.fuse -= dt;
      if (c.fuse <= 0) { c.fuse = 0; if (this.fireworks(c)) { this.startShow(c); c.lightT = 0; } else this.detonate(c); continue; }
      if (c.mesh) { const on = Math.floor(c.fuse * 8) % 2 === 0; c.mesh.material.color.setScalar(on ? 1.6 : 0.6); c.lightT = 0; }
      if (g.particles && CONFIG.graphics.particles && Math.random() < 0.5) g.particles.spawn({ x: c.x, y: c.y + 0.9, z: c.z, vy: 0.8, life: 0.6, size: 0.15, grow: 0.3, uv: Particles.wholeTile(T_SPARK), r: 1, g: 0.9, b: 0.6, kind: 2 });
    }
    if (close.length > 1) { this.couple(close); this.collide(close); }
    this.drawBars(close);
    if (this.riding) this.seat(this.riding);
    this.dirty = false;
    if (g.net.isHost) this.broadcast(dt, eyes);
  }

  // El humo de la chimenea de la locomotora en marcha (más cuanto más regulador) y, de vez en cuando, su resoplido.
  engineFx(c, dt, thr) {
    const g = this.g;
    if (c.rail) { this.trainFx(c, dt, thr); return; }
    if (!thr || !c.mesh || !c.mesh.visible) return;
    c.smokeT = (c.smokeT || 0) - dt;
    if (c.smokeT > 0) return;
    c.smokeT = 0.16 - thr * 0.08;
    const v = TRACK12.v, tf = v.mul(c.t, c.front), p = v.add(v.add([c.x, c.y, c.z], v.mul(c.up, 1.22)), v.mul(tf, 0.34));
    if (g.particles && CONFIG.graphics.particles) {
      const smoke = Particles.wholeTile(T_SMOKE), gray = 0.55 + Math.random() * 0.25;
      g.particles.spawn({ x: p[0], y: p[1], z: p[2], vx: (Math.random() - 0.5) * 0.4 - tf[0] * c.v * 0.3, vy: 1.6 + thr, vz: (Math.random() - 0.5) * 0.4 - tf[2] * c.v * 0.3,
        life: 1.6, size: 0.3, grow: 0.9, drag: 0.6, uv: smoke, r: gray, g: gray, b: gray, kind: 1 });
    }
    c.chuffT = (c.chuffT || 0) - 1;
    if (c.chuffT <= 0 && Math.hypot(c.x - g.player.pos.x, c.z - g.player.pos.z) < 20) { c.chuffT = 5; Sound.fizz(); }
  }

  // ---------- Vagoneta cañón ----------
  cannonSpec() {
    if (this.spec === undefined) { const d = BLOCKS.find((q) => q && q.siege && q.siege.name === 'Cañón de bronce'); this.spec = d ? d.siege : null; }
    return this.spec;
  }

  // Hacia dónde apunta el tubo: hacia donde miras, entre 10° hacia abajo y 40° hacia arriba.
  aimFrom(d) {
    const h = Math.hypot(d.x, d.z) || 1, el = Math.max(-10 * Math.PI / 180, Math.min(40 * Math.PI / 180, Math.atan2(d.y, h)));
    return [d.x / h * Math.cos(el), Math.sin(el), d.z / h * Math.cos(el)];
  }

  pickAmmo(n) {
    const c = this.riding;
    if (!c || !c.cannon || n < 0 || n >= CANNON_AMMO.length) return;
    c.cannon.ammo = n; Sound.click();
    this.g.toast('Munición: ' + CANNON_AMMO[n][1]);
  }

  // Clic izquierdo yendo en ella: dispara (el proyectil es el de las armas de asedio, siege.js) y la vagoneta retrocede.
  fire() {
    const g = this.g, c = this.riding, s = this.cannonSpec();
    if (!c || !c.cannon || !s) return;
    if (c.cannon.reload > 0) { g.toast('Aún está recargando'); return; }
    const v = TRACK12.v, dir = this.aimFrom(g.lastDir || { x: 0, y: 0, z: -1 }), ammoId = CANNON_AMMO[c.cannon.ammo % CANNON_AMMO.length][0];
    const o = v.add(v.add([c.x, c.y, c.z], v.mul(c.up, 1.12)), v.mul(dir, 1));
    const a = { x: o[0], y: o[1], z: o[2], vx: dir[0] * s.speed, vy: dir[1] * s.speed, vz: dir[2] * s.speed, gravity: SIEGE_GRAVITY * 0.35 };
    g.siege.launch(a, ammoId, s, null, true);
    g.net.queue({ t: 'sg', x: a.x, y: a.y, z: a.z, vx: a.vx, vy: a.vy, vz: a.vz, g: a.gravity, a: ammoId, w: s.key, c: null });
    c.cannon.reload = CART.cannonReload;
    // Retroceso: hacia atrás por la vía (lo que va el tiro a lo largo de ella).
    const k = -v.dot(dir, c.t) * CART.cannonRecoil;
    if (Math.abs(k) > 0.2) { if (this.remote) this.ask('recoil', { i: c.id, k: +k.toFixed(2) }); else if (c.piece) c.v += k / this.mass(c); }
    this.shownExtra = null;
  }

  // Vías detectoras (dan energía mientras hay una vagoneta encima: se sueltan un poco después de irse) y vías de descarga
  // (la vagoneta que entra en una, si no tiene energía, deja su carga al lado).
  trackDevices(near, dt) {
    const g = this.g, w = g.world;
    if (g.net.isClient) return;   // (lo decide el anfitrión: los bloques le llegan a los demás)
    this.clock = (this.clock || 0) + dt;
    const det = this.detOn || (this.detOn = new Map());
    for (const c of near) {
      if (!c.piece) continue;
      let x = Math.floor(c.x), y = Math.floor(c.y + 0.01), z = Math.floor(c.z);
      const cells = c.rail ? this.trainCells(c) : [[x, y, z]];   // (un tren, todas las que tiene debajo)
      for (const [a, b, e] of cells) {
        const d = BLOCKS[w.get(a, b, e)];
        if (!d.detectorRail) continue;
        det.set(g.cellKey(a, b, e), this.clock);
        if (!d.detectorRail.on) { g.setBlock(a, b, e, d.detectorRail.onId); if (this.hear(a, e)) Sound.click(); g.updatePower(a, b, e); }
      }
      if (c.rail) [x, y, z] = cells[0];
      const d = BLOCKS[w.get(x, y, z)];
      const cell = x + ',' + y + ',' + z;
      if (d.unloadRail && c.unloadCell !== cell && (c.cargo || c.load.length) && !(g.powered(x, y, z) || g.wirePowered(x, y, z) || g.powered(x, y - 1, z))) this.unloadAll(c);
      c.unloadCell = d.unloadRail ? cell : null;
    }
    for (const [k, t] of det) {
      if (this.clock - t < 0.3) continue;
      det.delete(k);
      const x = k % w.sx, z = Math.floor(k / w.sx) % w.sz, y = Math.floor(k / (w.sx * w.sz)), d = BLOCKS[w.get(x, y, z)];
      if (d.detectorRail && d.detectorRail.on) { g.setBlock(x, y, z, d.detectorRail.off); if (this.hear(x, z)) Sound.click(); g.updatePower(x, y, z); }
    }
  }

  // Choques entre las vagonetas cercanas: como dos bolas iguales a lo largo de la línea que las une (con algo de rebote);
  // luego se separan lo que se metían una en la otra.
  collide(near) {
    const v = TRACK12.v;
    for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
      const a = near[i], b = near[j];
      if (a.rail || b.rail) continue;   // (los trenes: trains.js)
      if (!a.piece || !b.piece || a.links.includes(b)) continue;   // (las enganchadas no chocan: las lleva couple)
      const d = [b.x - a.x, b.y - a.y, b.z - a.z], dist = v.len3(d);
      if (dist >= 0.95 || dist < 1e-6) continue;
      // Cada una solo se mueve por su vía: lo que cuenta es cuánto se acerca a la otra al avanzar (ca, cb).
      const n = v.mul(d, 1 / dist), ca = v.dot(a.t, n), cb = v.dot(b.t, n), ma = this.mass(a), mb = this.mass(b);
      const ia = ca * ca / ma, ib = cb * cb / mb;
      if (ia + ib < 0.04) continue;   // (vías que se cruzan o van en paralelo: pasan de lado)
      const rel = a.v * ca - b.v * cb;   // velocidad con que se acercan
      if (rel > 0) {
        for (const x of [a, b]) if (this.bomb(x) && rel > this.hitLimit(x)) this.light(x, 0.001);
        const J = rel * (1 + CART.bounce) / (ia + ib);
        a.v -= J * ca / ma; b.v += J * cb / mb;
        if (rel > 1.5 && this.hear(a.x, a.z)) Sound.block('place', 'metal');
      }
      // Separarlas a lo largo de sus vías (pasando a otra pieza si hace falta); si una no puede (final de vía), la otra.
      const over = 0.95 - dist, wa = ia / (ia + ib);
      const da = Math.abs(ca) > 0.1 ? over * wa / Math.abs(ca) : 0, db = Math.abs(cb) > 0.1 ? over * (1 - wa) / Math.abs(cb) : 0;
      const okA = da ? this.advance(a, -Math.sign(ca) * Math.min(da, 0.5)) : true;
      const okB = db ? this.advance(b, Math.sign(cb) * Math.min(db, 0.5)) : true;
      if (!okA && Math.abs(cb) > 0.1) this.advance(b, Math.sign(cb) * Math.min(over / Math.abs(cb), 0.5));
      if (!okB && Math.abs(ca) > 0.1) this.advance(a, -Math.sign(ca) * Math.min(over / Math.abs(ca), 0.5));
      this.place(a); this.place(b);
    }
  }

  // ---------- Carga ----------

  mass(c) { return c.rail ? c.rail.mass + c.load.length * 0.15 : c.loco ? CART.locoMass : c.cannon ? 2 : c.big ? 1 + c.load.length * 0.25 : c.cargo ? CART.cargoMass : 1; }

  // ¿Se puede cargar el bloque id? (lo que se pone como bloque: no el aire, el agua, las vagonetas ni los tramos de vía)
  canCarry(id) {
    const d = BLOCKS[id];
    return !!d && id !== B.AIR && !d.liquid && d.shape !== 'none' && !d.cartItem && !d.kit && !d.trackKit && !d.rail && d.selectable !== false;
  }

  // Pone la carga (y su dibujo, un cubo algo más pequeño dentro de la caja) o la quita (id 0).
  setCargo(c, id) {
    c.cargo = id;
    if (c.cargoMesh) { c.mesh.remove(c.cargoMesh); c.cargoMesh = null; }
    if (!id || !c.mesh) return;
    c.cargoMesh = new THREE.Mesh(this.cargoGeometry(id), c.mesh.material);   // (con el mismo material: la misma luz)
    c.mesh.add(c.cargoMesh);
  }

  cargoGeometry(id) {
    const map = this.cargoGeos || (this.cargoGeos = new Map());
    if (map.has(id)) return map.get(id);
    // Un cubo de 10/16 (o, si es una pieza de cajas, como dinamita o un barril, sus cajas en ese cubo).
    const def = BLOCKS[id], h = 5 / 16, y0 = 0.32, mb = new MeshBuilder(true, 64);
    const parts = def.shape === 'boxes' && def.boxes && def.boxes.length && !def.boxes.some((q) => q.m) ? def.boxes : [{ b: [0, 0, 0, 1, 1, 1] }];
    // (Lo bajo, como una mina, sube hasta asomar por encima de las paredes.)
    const top = Math.max(...parts.map((q) => q.b[4])), lift = Math.max(0, 0.86 - (y0 + top * 2 * h));
    for (const q of parts) {
      const k = 2 * h, b = [-h + q.b[0] * k, y0 + lift + q.b[1] * k, -h + q.b[2] * k, -h + q.b[3] * k, y0 + lift + q.b[4] * k, -h + q.b[5] * k];
      const box = { b, skip: -1, o: [b[0], b[1], b[2]], s: [1, 1, 1] };
      for (let fi = 0; fi < 6; fi++) mb.boxFace(0, 0, 0, fi, q.t !== undefined ? q.t : def.tex[fi], FACES[fi].shade, 0, box);
    }
    const geo = this.cargoGeometryFrom(mb);
    map.set(id, geo);
    return geo;
  }

  cargoGeometryFrom(mb) {
    const B2 = mb.toBuffers(), geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(B2.pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(B2.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(B2.col, 3));
    geo.setIndex(Array.from(B2.idx));
    geo.computeBoundingSphere();
    return geo;
  }

  // Ctrl + clic derecho en una vagoneta: si va vacía, carga el bloque de la mano; si va cargada, lo descarga al lado de la
  // vía (a un lado o al otro; si no hay sitio, encima de la vía).
  cargoClick(c, hand, look) {
    const g = this.g, w = g.world;
    if (c === this.riding) return;
    if (hand === undefined) hand = itemOf(g.hotbar[g.slot]);
    if (!look) look = g.lastDir || { x: 0, z: -1 };
    if (this.remote) { this.ask('cargo', { i: c.id, h: hand, dx: +look.x.toFixed(2), dz: +look.z.toFixed(2) }); g.swingT = 1; return; }
    if (c.rail && !(c.big && this.canCarry(hand) && c.load.length < c.rail.load) && TRAIN12.wool.has(hand)) {
      // Un tren, con una lana en la mano: se pinta de su color (los de carga, cuando ya no les cabe más).
      this.setPaint(c, TRAIN12.wool.get(hand)); Sound.pop(); this.say(c.rail.name + ': pintado'); if (!this.replyTo) g.swingT = 1; return;
    }
    if (c.rail && !c.loco && !c.big) { this.say('Ctrl + clic derecho con una lana en la mano: lo pinta de su color'); return; }
    if (c.loco) {
      // Locomotora: Ctrl + clic derecho la arranca (hacia donde miras, a tres cuartos de regulador) o la para.
      const L = c.loco;
      if (c.rail) for (const o of this.train(c)) if (o.loco && o !== c) o.loco.thr = 0;
      if (L.thr > 0) { L.thr = 0; L.stop = true; this.say(c.rail ? c.rail.name + ': frenando' : 'Locomotora parada (sigue rodando hasta frenarse)'); }
      else { const k = (look.x * c.t[0] + look.z * c.t[2]) * c.front; L.gear = k < 0 ? -1 : 1; L.thr = 0.75; L.stop = false; this.say((c.rail ? c.rail.name : 'Locomotora') + ' en marcha' + (L.gear < 0 ? ' (marcha atrás)' : '') + ': Ctrl + clic derecho para pararla'); Sound.fizz(); }
      return;
    }
    if (c.cannon) { this.say('Súbete (clic derecho) para disparar el cañón'); return; }
    if (c.rider) { this.say('Va alguien montado'); return; }
    if (c.big) {
      // La de carga: un bloque más (el de la mano) o, si no se puede, fuera el último.
      const id = hand, cap = c.rail ? c.rail.load : CART.bigLoad;
      if (c.load.length < cap && this.canCarry(id) && !BLOCKS[id].explosive && !BLOCKS[id].firework && id !== B.TNT) {
        c.load.push(id); this.setLoad(c);
        Sound.block('place', BLOCKS[id].sound || 'stone');
        this.say('Carga: ' + c.load.length + '/' + cap + (c.load.length === cap ? ' (llena: Ctrl + clic derecho descarga la última)' : ''));
      } else if (c.load.length) {
        const spot = this.unloadSpots(c, 1)[0];
        if (!spot) { this.say('No hay sitio al lado de la vía para descargarla'); return; }
        const last = c.load.pop(); this.setLoad(c);
        g.setBlock(spot[0], spot[1], spot[2], last);
        Sound.block('place', BLOCKS[last].sound || 'stone');
        this.say('Carga: ' + c.load.length + '/' + cap);
      } else { this.say('Coge un bloque para cargarlo (los explosivos y los fuegos, en la vagoneta normal)'); return; }
      if (!this.replyTo) g.swingT = 1;
      return;
    }
    if (!c.cargo) {
      const id = hand;
      if (!this.canCarry(id)) { this.say('Eso no se puede cargar: coge un bloque'); return; }
      this.setCargo(c, id);
      Sound.block('place', BLOCKS[id].sound || 'stone');
      const bomb = this.bomb(c);
      if (this.fireworks(c)) this.say('Cargada con ' + BLOCKS[id].name + ': se lanza con el detonador o al pasar por una vía impulsora encendida');
      else this.say(bomb ? 'Cargada con ' + BLOCKS[id].name + ': estalla si choca' + (bomb.mine ? ' (aunque sea flojo)' : ' fuerte') + ', con el detonador o al pasar por una vía impulsora encendida' : 'Cargada: ' + BLOCKS[id].name + ' (Ctrl + clic derecho para descargarla)');
      if (!this.replyTo) g.swingT = 1;
      return;
    }
    const r = TRACK12.v.cross(c.up, c.t), y = Math.floor(c.y - 0.05);
    const spots = [[c.x + r[0], y, c.z + r[2]], [c.x - r[0], y, c.z - r[2]], [c.x, y + 1, c.z]].map(([a, b, d]) => [Math.floor(a), b, Math.floor(d)]);
    const spot = spots.find(([a, b, d]) => w.inBounds(a, b, d) && isReplaceable(w.get(a, b, d)) && !g.intersectsPlayer(a, b, d, c.cargo));
    if (!spot) { this.say('No hay sitio al lado de la vía para descargarla'); return; }
    if (c.fuse > 0) c.fuse = 0;
    c.show = null;
    g.setBlock(spot[0], spot[1], spot[2], c.cargo);
    Sound.block('place', BLOCKS[c.cargo].sound || 'stone');
    this.setCargo(c, 0);
    c.lightT = 0;
    if (!this.replyTo) g.swingT = 1;
  }

  // Sitios libres para dejar n bloques al lado de la vía: a los dos lados, apilados hasta 3 de alto, y luego más lejos.
  unloadSpots(c, n) {
    if (c.rail) return this.trainSpots(c, n);
    const g = this.g, w = g.world, r = TRACK12.v.cross(c.up, c.t), y = Math.floor(c.y - 0.05), out = [], seen = new Set();
    for (let k = 1; k <= 3 && out.length < n; k++) for (const side of [1, -1]) for (let h = 0; h < 3 && out.length < n; h++) {
      const a = Math.floor(c.x + r[0] * side * k), d = Math.floor(c.z + r[2] * side * k), b = y + h, key = a + ',' + b + ',' + d;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!w.inBounds(a, b, d) || !isReplaceable(w.get(a, b, d)) || g.intersectsPlayer(a, b, d, B.STONE)) break;
      if (h === 0 && !BLOCKS[w.get(a, b - 1, d)].solid && !seen.has(a + ',' + (b - 1) + ',' + d)) { /* (en el aire: cae como bloque suelto si lo es) */ }
      out.push([a, b, d]);
    }
    return out;
  }

  // Vía de descarga: lo deja todo al lado de la vía (la carga de la normal, o los bloques de la de carga).
  unloadAll(c) {
    const g = this.g, items = c.big ? c.load.slice() : c.cargo ? [c.cargo] : [];
    if (!items.length) return;
    const spots = this.unloadSpots(c, items.length);
    if (!spots.length) return;
    let n = 0;
    for (const sp of spots) { g.setBlock(sp[0], sp[1], sp[2], items[n]); n++; }
    if (c.big) { c.load.splice(0, n); this.setLoad(c); }
    else { if (c.fuse > 0) c.fuse = 0; c.show = null; this.setCargo(c, 0); c.lightT = 0; }
    Sound.block('place', BLOCKS[items[0]].sound || 'stone');
  }

  // El dibujo de la carga de la de carga: hasta 9 cubitos (3 × 3) dentro de la caja.
  setLoad(c) {
    if (c.rail) { this.setTrainLoad(c); return; }
    if (c.cargoMesh) { c.mesh.remove(c.cargoMesh); c.cargoMesh.geometry.dispose(); c.cargoMesh = null; }
    if (!c.load.length || !c.mesh) return;
    const mb = new MeshBuilder(true, 64), h = 0.14;
    c.load.forEach((id, i) => {
      const def = BLOCKS[id], cx = ((i % 3) - 1) * 0.28, cz = (Math.floor(i / 3) - 1) * 0.28, y0 = 0.6;
      const b = [cx - h, y0, cz - h, cx + h, y0 + 2 * h, cz + h], box = { b, skip: -1, o: [b[0], b[1], b[2]], s: [1, 1, 1] };
      for (let fi = 0; fi < 6; fi++) mb.boxFace(0, 0, 0, fi, def.tex[fi], FACES[fi].shade, 0, box);
    });
    c.cargoMesh = new THREE.Mesh(this.cargoGeometryFrom(mb), c.mesh.material);
    c.mesh.add(c.cargoMesh);
  }

  // El explosivo que lleva (la TNT o cualquiera de los de blocks-v12.js: dinamita, incendiaria, perforadora, mina, súper
  // TNT...): su def.explosive (para la TNT, uno hecho aquí), o null si no lleva. (Los fuegos artificiales: fireworks.)
  bomb(c) {
    if (!c.cargo) return null;
    if (c.cargo === B.TNT) return { kind: 'tnt', fuse: CART.tntFuse };
    const E = BLOCKS[c.cargo].explosive;
    return E || null;
  }

  // Los fuegos artificiales que lleva (cohete o batería: def.firework de blocks-v12.js), o null.
  fireworks(c) { return c.cargo && BLOCKS[c.cargo].firework || null; }

  // Lanza los fuegos que lleva: los tiros, uno tras otro, desde donde esté la vagoneta en cada momento (si va en marcha,
  // una estela de cohetes a lo largo de la vía). Al acabar se queda vacía.
  startShow(c) {
    const F = this.fireworks(c);
    if (!F) return;
    c.show = { left: F.shots || 1, total: F.shots || 1, t: 0 };
    Sound.fizz();
  }

  showStep(c, dt) {
    const g = this.g, S = c.show, F = this.fireworks(c);
    if (!F) { c.show = null; return; }
    S.t -= dt;
    if (S.t > 0) return;
    const i = S.total - S.left;
    const burst = F.burst === 'mix' ? ['sphere', 'willow', 'ring', 'crackle', 'sphere'][(Math.random() * 5) | 0] : F.burst;
    const seed = (Math.random() * 1e6) | 0, h = 18 + Math.random() * 14 + (S.total > 1 ? (i % 3) * 3 : 0);
    const x = c.x - 0.5, y = c.y + 0.2, z = c.z - 0.5;
    g.fireworkFx(x, y, z, burst, seed, h);
    if (g.net.active) g.net.queue({ t: 'fw', x, y, z, b: burst, s: seed, h: Math.round(h) });
    S.left--; S.t = 0.38 + Math.random() * 0.2;
    if (S.left <= 0) { c.show = null; this.setCargo(c, 0); c.lightT = 0; }
  }

  // El golpe a partir del cual estalla en el acto: la mina, con nada; las demás, con uno fuerte.
  hitLimit(c) { const E = this.bomb(c); return E && E.mine ? 1 : CART.tntHit; }

  // Enciende la mecha de una cargada con un explosivo (si no lo estaba ya, o si la nueva es más corta). Por defecto, la
  // de su explosivo (entre 1 y 4 segundos: la de la súper TNT, de 8, se acorta).
  light(c, t) {
    const E = this.bomb(c) || this.fireworks(c);
    if (!E || !CONFIG.physics.tntExplodes || c.show) return false;
    if (t === undefined) t = E.burst ? 0.5 : Math.max(1, Math.min(4, E.fuse || CART.tntFuse));
    if (c.fuse > 0 && c.fuse <= t) return true;
    if (!(c.fuse > 0)) Sound.fizz();
    c.fuse = t;
    return true;
  }

  // Estalla donde está, como lo haría su explosivo puesto ahí (la perforadora abre un pozo bajo la vía; la carga de corte,
  // sin pared a la que mirar, estalla como una bomba de su tamaño).
  detonate(c) {
    const g = this.g, E = this.bomb(c), x = Math.floor(c.x), y = Math.floor(c.y + 0.3), z = Math.floor(c.z);
    this.remove(c);
    if (!E || !g.world.inBounds(x, y, z)) return;
    if (E.kind === 'tnt') g.explode(x, y, z);
    else g.blastAt(x, y, z, { explosive: E.kind === 'cut' ? Object.assign({}, E, { kind: 'blast', r: E.r + 1 }) : E });
  }

  // El detonador en (x, y, z): las cargadas con explosivo a menos de R, con la mecha según lo lejos que estén (como las
  // cargas puestas). Devuelve cuántas.
  detonator(x, y, z, R) {
    if (this.remote) { this.ask('det', { x, y, z, R }); return this.list.filter((c) => (this.bomb(c) || this.fireworks(c)) && Math.hypot(c.x - x, c.y - y, c.z - z) <= R).length; }
    let n = 0;
    for (const c of this.list) { const d = Math.hypot(c.x - x, c.y - y, c.z - z); if (d <= R && this.light(c, 0.4 + d * 0.06)) n++; }
    return n;
  }

  // Una explosión en (x, y, z) de radio r: las de TNT que pille, en cadena (con un poco de mecha, como la TNT).
  blastNear(x, y, z, r) {
    if (this.remote) { this.ask('blast', { x, y, z, r }); return; }
    for (const c of this.list) if ((this.bomb(c) || this.fireworks(c)) && Math.hypot(c.x - x, c.y - y, c.z - z) <= r + 1) this.light(c, 0.3 + Math.random() * 0.5);
  }

  // ---------- El jugador contra las vagonetas ----------

  // Tras mover al jugador (andando, sin ir montado): las vagonetas son una caja de 1 × 1 (y 0,75 de alto) en la dirección
  // de su vía. Contra un testero, el jugador la empuja a su paso (cargada, algo menos) y, si no puede moverse (final de
  // la vía), se queda pegado a ella; contra un lado, choca. Encima, de pie. Si es ella la que viene, lo aparta.
  collidePlayer() {
    const p = this.g.player, P = p.pos, pr = CONFIG.player.width / 2, ph = CONFIG.player.height;
    for (const c of this.list) {
      if (c === this.riding) continue;
      if (c.rail) { this.collidePlayerTrain(c); continue; }
      const dx = P.x - c.x, dz = P.z - c.z;
      if (dx * dx + dz * dz > 4) continue;
      const top = c.y + 0.75, bottom = c.y - 0.1;
      if (P.y >= top + 0.05 || P.y + ph <= bottom) continue;
      const hl = Math.hypot(c.t[0], c.t[2]) || 1, tx = c.t[0] / hl, tz = c.t[2] / hl, rx = -tz, rz = tx;
      const lt = dx * tx + dz * tz, lr = dx * rx + dz * rz;
      const ovT = 0.5 + pr - Math.abs(lt), ovR = 0.5 + pr - Math.abs(lr);
      if (ovT <= 0 || ovR <= 0) continue;
      // Encima: de pie.
      if (P.y > top - 0.4 && p.vel.y <= 0.01) { P.y = top; p.vel.y = 0; p.onGround = true; continue; }
      if (ovT < ovR && c.piece) {
        const side = Math.sign(lt) || 1, dir = -side;   // (side: a qué lado está el jugador; dir: hacia dónde se iría ella)
        if (c.v * side > 0.3) {
          // Viene hacia el jugador: lo aparta (y lo lleva con ella).
          P.x += tx * side * ovT; P.z += tz * side * ovT;
          const vp = p.vel.x * tx + p.vel.z * tz;
          if (vp * side < Math.abs(c.v)) { p.vel.x += tx * (c.v - vp); p.vel.z += tz * (c.v - vp); }
          continue;
        }
        const vp = p.vel.x * tx + p.vel.z * tz;
        if (vp * dir > 0.1) {
          const want = vp * (c.cargo ? 0.7 : 1);
          if (Math.sign(c.v) !== Math.sign(want) || Math.abs(c.v) < Math.abs(want)) c.v = want;
        }
        this.advance(c, dir * ovT);
        this.place(c);
        // (Si no se ha podido apartar del todo, el jugador se queda pegado a ella.)
        const lt2 = (P.x - c.x) * tx + (P.z - c.z) * tz, ov2 = 0.5 + pr - Math.abs(lt2);
        if (ov2 > 0.001) { P.x += tx * side * ov2; P.z += tz * side * ov2; const v2 = p.vel.x * tx + p.vel.z * tz; if (v2 * side < 0) { p.vel.x -= tx * v2; p.vel.z -= tz * v2; } }
      } else if (ovT < ovR) {
        // (Suelta, sin vía: es como un bloque: no se empuja andando. En red, se le pide al anfitrión que la empuje.)
        const side = Math.sign(lt) || 1;
        if (c.rid) {
          const vp = p.vel.x * tx + p.vel.z * tz, dir = -side;
          c.pushT = (c.pushT || 0) - 1 / 60;
          if (vp * dir > 0.1 && c.pushT <= 0) { c.pushT = 0.1; this.ask('push', { i: c.id, vx: +(tx * vp).toFixed(2), vz: +(tz * vp).toFixed(2) }); }
        }
        P.x += tx * side * ovT; P.z += tz * side * ovT;
        const vt = p.vel.x * tx + p.vel.z * tz;
        if (vt * side < 0) { p.vel.x -= tx * vt; p.vel.z -= tz * vt; }
      } else {
        const side = Math.sign(lr) || 1;
        P.x += rx * side * ovR; P.z += rz * side * ovR;
        const vr = p.vel.x * rx + p.vel.z * rz;
        if (vr * side < 0) { p.vel.x -= rx * vr; p.vel.z -= rz * vr; }
      }
    }
  }

  // ---------- Enganches ----------

  // Mayús + clic derecho en una vagoneta: la primera se elige (dorada); la segunda se engancha a ella (o se desengancha).
  coupleClick(c) {
    const g = this.g, a = this.sel && this.list.includes(this.sel) ? this.sel : null;
    const mark = (x) => { if (x) x.lightT = 0; };
    if (!a) { this.sel = c; mark(c); Sound.click(); g.toast('Vagoneta elegida: Mayús + clic derecho en otra para engancharla (o desengancharla)'); return; }
    this.sel = null; mark(a); mark(c);
    if (a === c) { g.toast('Enganche cancelado'); return; }
    if (this.remote) { this.ask('couple', { i: a.id, j: c.id }); return; }
    this.linkToggle(a, c);
  }

  // Engancha a y c (o las desengancha, si ya lo estaban).
  linkToggle(a, c) {
    const g = this.g;
    if (a.rail || c.rail) { this.linkTrains(a, c); return; }
    if (a.links.includes(c)) {
      a.links.splice(a.links.indexOf(c), 1); c.links.splice(c.links.indexOf(a), 1);
      Sound.block('break', 'metal'); this.say('Desenganchadas');
      return;
    }
    if (Math.hypot(a.x - c.x, a.y - c.y, a.z - c.z) > CART.coupleMax) { this.say('Están demasiado lejos: acércalas a menos de 3 bloques'); return; }
    if (a.links.length >= 2 || c.links.length >= 2) { this.say('Cada vagoneta se engancha como mucho a dos (la de delante y la de detrás)'); return; }
    a.links.push(c); c.links.push(a);
    Sound.block('place', 'metal'); this.say('Enganchadas');
  }

  // Las enganchadas: misma velocidad a lo largo de la barra que las une y su distancia (si están más lejos o más cerca, se
  // acercan o se separan poco a poco por la vía). Varias vueltas, para que un tren largo se ajuste entero.
  couple(close) {
    const v = TRACK12.v, here = new Set(close);
    for (let it = 0; it < 4; it++) for (const a of close) for (const b of a.links) {
      if (a.rail || a.id > b.id || !here.has(b) || !a.piece || !b.piece) continue;
      const d = [b.x - a.x, b.y - a.y, b.z - a.z], dist = v.len3(d);
      if (dist < 1e-6) continue;
      const n = v.mul(d, 1 / dist), ka = v.mul(a.t, a.v), kb = v.mul(b.t, b.v);
      const rel = (kb[0] - ka[0]) * n[0] + (kb[1] - ka[1]) * n[1] + (kb[2] - ka[2]) * n[2];
      const ma = this.mass(a), mb = this.mass(b), va = v.add(ka, v.mul(n, rel * mb / (ma + mb))), vb = v.sub(kb, v.mul(n, rel * ma / (ma + mb)));
      a.v = va[0] * a.t[0] + va[1] * a.t[1] + va[2] * a.t[2];
      b.v = vb[0] * b.t[0] + vb[1] * b.t[1] + vb[2] * b.t[2];
      const corr = Math.max(-0.3, Math.min(0.3, dist - CART.couple));
      const sa = a.t[0] * n[0] + a.t[1] * n[1] + a.t[2] * n[2], sb = b.t[0] * n[0] + b.t[1] * n[1] + b.t[2] * n[2];
      if (Math.abs(sa) > 0.2) this.advance(a, Math.sign(sa) * corr * mb / (ma + mb));
      if (Math.abs(sb) > 0.2) this.advance(b, -Math.sign(sb) * corr * ma / (ma + mb));
      this.place(a); this.place(b);
    }
  }

  // La barra de enganche entre cada dos enganchadas (de un testero al otro).
  drawBars(close) {
    const used = new Set();
    if (!this.barGeo) { this.barGeo = new THREE.BoxGeometry(1, 1, 1); this.barMat = new THREE.MeshBasicMaterial({ color: 0x2c2c30 }); }
    for (const a of close) for (const b of a.links) {
      if (a.rail || a.id > b.id || !a.mesh || !b.mesh || !a.mesh.visible) continue;
      const key = a.id + '-' + b.id;
      used.add(key);
      let m = this.bars.get(key);
      if (!m) { m = new THREE.Mesh(this.barGeo, this.barMat); this.g.scene.add(m); this.bars.set(key, m); }
      const d = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z), len = d.length();
      if (len < 1e-6) continue;
      d.multiplyScalar(1 / len);
      const pa = new THREE.Vector3(a.x + d.x * 0.5 + a.up[0] * 0.25, a.y + d.y * 0.5 + a.up[1] * 0.25, a.z + d.z * 0.5 + a.up[2] * 0.25);
      const pb = new THREE.Vector3(b.x - d.x * 0.5 + b.up[0] * 0.25, b.y - d.y * 0.5 + b.up[1] * 0.25, b.z - d.z * 0.5 + b.up[2] * 0.25);
      m.position.copy(pa).add(pb).multiplyScalar(0.5);
      m.lookAt(pb);
      m.scale.set(0.07, 0.07, Math.max(0.01, pa.distanceTo(pb)));
    }
    for (const [k, m] of this.bars) if (!used.has(k)) { this.g.scene.remove(m); this.bars.delete(k); }
  }

  // Ha salido la cabeza de un pistón en la celda (x, y, z), hacia dir ([dx, dy, dz]): las vagonetas que toca, un empujón
  // por la vía hacia ese lado (si la vía va más o menos hacia allí).
  pistonPush(x, y, z, dir) {
    let n = 0;
    if (this.remote) return 0;   // (los pistones los mueve el anfitrión)
    for (const c of this.list) {
      if (!c.piece || c.rail || Math.abs(c.y - (y + 0.3)) > 1 || Math.hypot(c.x - (x + 0.5), c.z - (z + 0.5)) > 1.05) continue;
      const k = c.t[0] * dir[0] + c.t[1] * dir[1] + c.t[2] * dir[2];
      if (Math.abs(k) < 0.3) continue;
      c.v = Math.sign(k) * Math.max(CART.pistonSpeed, Math.abs(c.v));
      n++;
    }
    return n;
  }

  // ---------- En red ----------
  // El anfitrión las mueve todas (también las que van con un invitado montado, con sus mandos) y, 10 veces por segundo,
  // manda a los demás las que tienen cerca (broadcast). Los invitados las dibujan siguiéndolas (applyRemote,
  // followRemote) y lo que hacen con ellas (poner, quitar, empujar, subirse, conducir, cargar, enganchar, el detonador)
  // se lo piden al anfitrión (ask -> handleRemote), que les contesta los avisos (say).

  get remote() { return this.g.net.isClient; }

  ask(a, extra) { this.g.net.queue(Object.assign({ t: 'cq', a }, extra)); this.g.net.flush(); }

  // Un aviso: al jugador que ha pedido algo por red, o aquí.
  say(text, extra) {
    if (this.replyTo) this.g.net.queue(Object.assign({ t: 'ct', to: this.replyTo, text }, extra));
    else this.g.toast(text);
  }

  // Los mandos del invitado que va montado (si hace mucho que no llegan, como si los soltara).
  remoteCtl(c) {
    const r = c.rctl;
    if (!r || performance.now() - r.at > 600) return null;
    return { forward: !!(r.k & 1), back: !!(r.k & 2), dir: { x: r.dx, y: 0, z: r.dz } };
  }

  broadcast(dt, eyes) {
    const g = this.g;
    this.netT = (this.netT || 0) - dt;
    if (this.netT > 0) return;
    this.netT = 0.1;
    if (!eyes.length) { this.sentAny = false; return; }
    // Quien va montado y se ha ido de la partida: se baja.
    for (const c of this.list) if (c.rider && c.rider !== g.net.id && !g.net.names.has(c.rider)) { c.rider = 0; c.rctl = null; }
    const near = this.list.filter((c) => eyes.some((e) => Math.hypot(c.x - e.x, c.z - e.z) < CART.range));
    if (!near.length && !this.sentAny) return;
    this.sentAny = near.length > 0;
    const r3 = (v) => +v.toFixed(3);
    // (t: hacia el morro, en la locomotora; flags: 1 de carga, 2 mecha, 4 chirría, 8 locomotora, 16 cañón, 32 motor en marcha)
    g.net.queue({ t: 'carts', l: near.map((c) => [c.id, r3(c.x), r3(c.y), r3(c.z), r3(c.t[0] * c.front), r3(c.t[1] * c.front), r3(c.t[2] * c.front), r3(c.up[0]), r3(c.up[1]), r3(c.up[2]),
      +(c.v * c.front).toFixed(2), (c.big ? 1 : 0) + (c.fuse > 0 ? 2 : 0) + (c.squealT > 0 ? 4 : 0) + (c.loco ? 8 : 0) + (c.cannon ? 16 : 0) + (c.loco && c.loco.thr > 0 ? 32 : 0) + (c.hornT > 0 ? 64 : 0),
      c.cargo || 0, c.big ? c.load.slice() : c.loco ? Math.round(c.loco.thr * 100) : 0,
      c === this.riding ? g.net.id : c.rider || 0, c.links.map((o) => o.id), ...(c.rail ? [[c.kind, c.paint || '', c.loco ? c.loco.gear : 0]] : [])]) });
  }

  // Invitado: lo que manda el anfitrión. Las que no vienen, fuera (también las de la partida guardada: aquí mandan las suyas).
  applyRemote(l) {
    if (!this.remote || !Array.isArray(l)) return;
    const byId = new Map(this.list.filter((c) => c.rid).map((c) => [c.rid, c])), seen = new Set(), now = performance.now() / 1000;
    for (const q of l) {
      if (!Array.isArray(q) || q.length < 16 || !q.slice(0, 11).every(Number.isFinite)) continue;
      const [rid, x, y, z, t0, t1, t2, u0, u1, u2, v, flags, cargo, load, rider] = q, big = !!(flags & 1);
      const tr = Array.isArray(q[16]) && TRAIN[q[16][0]] ? q[16] : null;   // (un tren: clase, color y marcha)
      const kind = tr ? tr[0] : big ? 'big' : flags & 8 ? 'loco' : flags & 16 ? 'cannon' : '';
      seen.add(rid);
      let c = byId.get(rid);
      if (c && c.kind !== kind) { this.remove(c); c = null; }
      if (!c) {
        c = { rid, id: rid, kind, big, loco: kind === 'loco' ? { thr: 0, gear: 1 } : null, cannon: kind === 'cannon' ? { reload: 0, ammo: 0 } : null, front: 1, load: [], ...this.railPart(kind), links: [], cargo: 0, fuse: 0, piece: null, s: 0, v: 0, dirSign: 0, x, y, z, up: [u0, u1, u2], t: [t0, t1, t2], beta: 0,
          mesh: null, cell: '', lightT: 0, squealT: 0, follow: new NetFollow(), pos3: new THREE.Vector3(x, y, z), tFrom: [t0, t1, t2], uFrom: [u0, u1, u2] };
        c.follow.push(c.pos3, 0, x, y, z, 0, now);
        this.list.push(c); byId.set(rid, c);
        this.orient(c, c.up, c.t);
      } else c.follow.push(c.pos3, 0, x, y, z, 0, now);
      // (Ejes: de los de ahora a los nuevos; una vía recorrida al revés da la vuelta a t, y la vagoneta es igual por los dos lados.)
      let tn = [t0, t1, t2];
      if (!c.loco && !c.rail && TRACK12.v.dot(tn, c.t) < 0) tn = TRACK12.v.mul(tn, -1);   // (la locomotora no es igual por los dos lados)
      c.tFrom = c.t.slice(); c.uFrom = c.up.slice(); c.tTo = tn; c.uTo = [u0, u1, u2];
      c.v = v; c.fuse = flags & 2 ? 1 : 0; c.squealT = flags & 4 ? 0.2 : 0; c.rider = rider || 0;
      if (tr) {
        if (tr[1] && tr[1] !== c.paint) this.setPaint(c, tr[1]);
        if (c.loco) c.loco.gear = tr[2] < 0 ? -1 : 1;
        if (flags & 64 && !c.horning && c !== this.riding) this.hornSound(c);
        c.horning = !!(flags & 64);
      }
      if (c.loco) c.loco.thr = flags & 32 ? Math.max(0.05, (Number(load) || 0) / 100) : 0;
      const ld = big && Array.isArray(load) ? load.filter((id) => BLOCKS[id]) : [];
      if (big && ld.join() !== c.load.join()) { c.load = ld; this.setLoad(c); }
      const cg = BLOCKS[cargo] ? cargo : 0;
      if (!big && cg !== c.cargo) this.setCargo(c, cg);
      c.linkIds = Array.isArray(q[15]) ? q[15] : [];
    }
    for (const c of this.list.slice()) if (!c.rid || !seen.has(c.rid)) this.remove(c);
    for (const c of this.list) c.links = c.linkIds.map((i) => byId.get(i)).filter((o) => o && seen.has(o.rid));
    // Si el anfitrión dice que en la mía no voy yo (la ha quitado, o se la ha quedado otro), me bajo.
    if (this.riding && this.riding.rider !== this.g.net.id && this.riding.rider) this.dismount();
  }

  // Invitado: un aviso del anfitrión para mí (off: no me deja ir en esa vagoneta).
  remoteSay(ev) {
    if (typeof ev.text === 'string' && ev.text) this.g.toast(ev.text.slice(0, 200));
    if (ev.off && this.riding && this.riding.id === ev.off) { this.riding.rider = 0; this.riding = null; this.showSpeed(false); }
  }

  followRemote(dt) {
    const g = this.g, P = g.player.pos, close = [], v = TRACK12.v;
    for (const c of this.list) {
      if (!c.follow) continue;
      c.follow.step(dt, c.pos3);
      c.x = c.pos3.x; c.y = c.pos3.y; c.z = c.pos3.z;
      if (c.tTo) { const k = c.follow.t; c.t = v.norm(v.add(v.mul(c.tFrom, 1 - k), v.mul(c.tTo, k))); c.up = v.norm(v.add(v.mul(c.uFrom, 1 - k), v.mul(c.uTo, k))); }
      const near = Math.hypot(c.x - P.x, c.z - P.z) < this.viewRange();
      if (c.rail) { c.roll = (c.roll + c.v * dt) % 1e4; if (near && (c.v || !c.bogies)) this.remoteBogies(c); }
      this.orient(c, c.up, c.t);
      c.mesh.visible = near;
      if (!near) continue;
      close.push(c);
      this.engineFx(c, dt, c.loco ? c.loco.thr : 0);
      if (c.cannon && c.cannon.reload > 0) c.cannon.reload -= dt;
      c.lightT -= dt;
      if (c.fuse > 0) { const on = Math.floor(performance.now() / 125) % 2 === 0; c.mesh.material.color.setScalar(on ? 1.6 : 0.6); c.lightT = 0; }
      else if (c.lightT <= 0) {
        c.lightT = 0.3;
        const b = Math.max(0.2, g.brightnessAt(Math.floor(c.x), Math.floor(c.y + (c.rail ? 2 : 0.5)), Math.floor(c.z)));
        if (c === this.sel) c.mesh.material.color.setRGB(b * 1.5, b * 1.15, b * 0.35); else c.mesh.material.color.setScalar(b);
      }
    }
    this.drawBars(close);
    if (this.riding) {
      const c = this.riding;
      if (!this.list.includes(c)) { this.riding = null; this.showSpeed(false); return; }
      const yawT = Math.atan2(-c.t[0], -c.t[2]);
      if (c.viewYaw !== undefined) { let d = yawT - c.viewYaw; d = ((d + Math.PI / 2) % Math.PI + Math.PI) % Math.PI - Math.PI / 2; g.player.yaw += d; }
      c.viewYaw = yawT;
      if (c.cannon) { c.aim = this.aimFrom(g.lastDir || { x: 0, y: 0, z: -1 }); if (c.barrel) this.aimBarrel(c, c.up, c.t); }
      this.seat(c);
      this.updateSpeed(c);
    }
  }

  // Anfitrión: lo que pide un invitado.
  handleRemote(ev) {
    const g = this.g;
    if (!g.net.isHost || !ev || typeof ev.a !== 'string') return;
    const c = Number.isFinite(ev.i) ? this.list.find((x) => x.id === ev.i) : null, num = (k) => Number.isFinite(ev[k]);
    this.replyTo = ev.from;
    try {
      switch (ev.a) {
        case 'place': if (['x', 'y', 'z'].every(num) && g.world.inBounds(ev.x, ev.y, ev.z)) this.placeOn({ x: ev.x, y: ev.y, z: ev.z }, ev.k, num('dx') && num('dz') ? { x: ev.dx, z: ev.dz } : null); break;
        case 'horn': if (c && c.rail && c.rider === ev.from) { c.hornT = 0.5; this.hornSound(c); } break;
        case 'remove': if (c) { if (c.rider || c === this.riding) this.say('Va alguien montado'); else this.remove(c); } break;
        case 'shove': if (c && ['dx', 'dy', 'dz'].every(num)) this.shove(c, { x: ev.dx, y: ev.dy, z: ev.dz }); break;
        case 'push':
          if (c && c.piece && !c.rail && num('vx') && num('vz')) {
            const want = ev.vx * c.t[0] + ev.vz * c.t[2], k = c.cargo || c.load.length ? 0.7 : 1;
            if (Math.abs(want) > 0.1 && (Math.sign(c.v) !== Math.sign(want) || Math.abs(c.v) < Math.abs(want * k))) c.v = Math.max(-8, Math.min(8, want * k));
          }
          break;
        case 'mount':
          if (!c || (c.rail && !c.rail.eye)) break;
          if (c === this.riding || (c.rider && c.rider !== ev.from) || c.cargo || c.load.length) { this.say(c.cargo || c.load.length ? 'Va cargada' : 'Ya va alguien en esa vagoneta', { off: c.id }); break; }
          c.rider = ev.from; c.rctl = null;
          break;
        case 'dismount': if (c && c.rider === ev.from) { c.rider = 0; c.rctl = null; } break;
        case 'drive': if (c && c.rider === ev.from && num('k') && num('dx') && num('dz')) c.rctl = { k: ev.k, dx: ev.dx, dz: ev.dz, at: performance.now() }; break;
        case 'cargo': if (c && num('h') && BLOCKS[ev.h]) this.cargoClick(c, ev.h, num('dx') && num('dz') ? { x: ev.dx, z: ev.dz } : null); break;
        case 'recoil': if (c && c.piece && num('k')) c.v += Math.max(-6, Math.min(6, ev.k)) / this.mass(c); break;
        case 'couple': { const o = Number.isFinite(ev.j) ? this.list.find((x) => x.id === ev.j) : null; if (c && o && c !== o) this.linkToggle(c, o); break; }
        case 'det': if (['x', 'y', 'z', 'R'].every(num)) this.detonator(ev.x, ev.y, ev.z, Math.min(64, ev.R)); break;
        case 'blast': if (['x', 'y', 'z', 'r'].every(num)) this.blastNear(ev.x, ev.y, ev.z, Math.min(40, ev.r)); break;
      }
    } finally { this.replyTo = 0; }
  }

  // Cada una: [x, y, z] y, si está enganchada a otras de más adelante en la lista, sus números: [x, y, z, [j...]].
  serialize() {
    return this.list.map((c, i) => {
      const l = c.links.map((o) => this.list.indexOf(o)).filter((j) => j > i);
      const q = [+c.x.toFixed(3), +c.y.toFixed(3), +c.z.toFixed(3)];
      if (c.rail) {
        // Un tren: el punto de la vía (no el centro del cuerpo) y { tr: [clase, color, hacia dónde mira: x, z], motor, carga }.
        const p = c.piece ? this.sample(c.piece, c.s).p : [c.x, c.y, c.z], d = this.bodyDir(c);
        return [...p.map((n) => +n.toFixed(3)), l, 0, { tr: [c.kind, c.paint || '', +d[0].toFixed(3), +d[2].toFixed(3)], motor: c.loco ? [+c.loco.thr.toFixed(2), c.loco.gear] : 0, carga: c.load.slice() }];
      }
      const extra = c.big ? { big: c.load.slice() } : c.loco ? { loco: [+c.loco.thr.toFixed(2), c.loco.gear, c.front] } : c.cannon ? { cannon: 1 } : null;
      if (l.length || c.cargo || extra) q.push(l);
      if (c.cargo || extra) q.push(c.cargo);
      if (extra) q.push(extra);
      return q;
    });
  }

  load(arr) {
    this.reset();
    const made = [];
    for (const q of arr || []) {
      const r = Array.isArray(q) && q.length >= 3 ? this.snap(q[0], q[1], q[2]) : null;
      const ok = Array.isArray(q) && q.length >= 3 && q.slice(0, 3).every(Number.isFinite);
      const cargo = ok && q[4] && this.canCarry(q[4]) ? q[4] : 0;
      const ex = ok && q[5] && typeof q[5] === 'object' ? q[5] : {};
      if (ok && Array.isArray(ex.tr) && TRAIN[ex.tr[0]]) {
        const [k, paint, dx, dz] = ex.tr, n = r ? this.add(r.piece, r.s, 0, null, k) : this.addFree(q[0], q[1], q[2], 0, k);
        if (r) { const t = this.sample(r.piece, r.s).t; n.front = dx * t[0] + dz * t[2] < 0 ? -1 : 1; } else n.t = [dx || 0, 0, dz || 1];
        this.placeTrain(n);
        if (paint) this.setPaint(n, paint);
        if (n.loco && Array.isArray(ex.motor)) { n.loco.thr = Math.max(0, Math.min(1, Number(ex.motor[0]) || 0)); n.loco.gear = ex.motor[1] < 0 ? -1 : 1; }
        if (n.big && Array.isArray(ex.carga)) { n.load = ex.carga.filter((id) => this.canCarry(id)).slice(0, n.rail.load); this.setLoad(n); }
        made.push(n);
        continue;
      }
      const big = Array.isArray(ex.big) ? ex.big.filter((id) => this.canCarry(id)).slice(0, CART.bigLoad) : null;
      const kind = big ? 'big' : Array.isArray(ex.loco) ? 'loco' : ex.cannon ? 'cannon' : '';
      const c = r ? this.add(r.piece, r.s, kind ? 0 : cargo, null, kind) : ok ? this.addFree(q[0], q[1], q[2], kind ? 0 : cargo, kind) : null;
      if (c && big) { c.load = big; this.setLoad(c); }
      if (c && c.loco) {
        const [thr, gear, front] = ex.loco;
        c.loco.thr = Number.isFinite(thr) ? Math.max(0, Math.min(1, thr)) : 0; c.loco.gear = gear < 0 ? -1 : 1;
        // (el morro: el que tenía; la pieza puede salir recorrida al revés que al guardar: se mira con hacia dónde iba)
        c.front = front < 0 ? -1 : 1; this.place(c);
      }
      made.push(c);
    }
    (arr || []).forEach((q, i) => {
      if (!made[i] || !Array.isArray(q) || !Array.isArray(q[3])) return;
      for (const j of q[3]) { const o = made[j]; if (o && o.rail && made[i].rail) { if (o.piece && made[i].piece && !o.links.includes(made[i]) && o.links.length < 2 && made[i].links.length < 2) this.hookUp(made[i], o, 0); continue; } if (o && !o.rail && !made[i].rail && o !== made[i] && !o.links.includes(made[i]) && o.links.length < 2 && made[i].links.length < 2) { o.links.push(made[i]); made[i].links.push(o); } }
    });
  }
}
