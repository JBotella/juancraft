'use strict';

// =====================================================================
//  Espejo de bloques: qué bloque es el reflejo de otro (para voltear una copia en el modo construcción, tecla M).
//  Hay miles de piezas con orientación y solo saben girar (def.rotate), así que el reflejo se busca por su forma: entre
//  las del mismo objeto (y su pareja «izquierda / derecha»), la que tiene las cajas reflejadas y el mismo estado (abierta,
//  encendida...). Las piezas que forman un dibujo o un objeto de varias celdas (cuadros, relojes de torre, portones,
//  miradores, curvas de vía) tienen su regla, para que el conjunto siga entero y el dibujo no salga revuelto.
//  Todo es respecto a x (x -> -x): en z es lo mismo con dos giros de 90° (flipClip, en copytools.js).
// =====================================================================

// Dirección (índice de DIR_XZ) reflejada: -z y +z se quedan; +x y -x se cambian.
const mirDir = (d) => (4 - d) % 4;

const MirrorBlocks = {
  groups: null, cache: new Map(), shapes: new Map(), kits: new Map(),

  group(id) {
    if (!this.groups) {
      this.groups = new Map();
      for (let i = 0; i < BLOCKS.length; i++) {
        if (!BLOCKS[i]) continue;
        const k = itemOf(i), l = this.groups.get(k);
        if (l) l.push(i); else this.groups.set(k, [i]);
      }
      // Objetos en dos manos: «... a la derecha» y «... a la izquierda», cada uno con el suyo.
      this.pairs = new Map();
      const byName = new Map();
      for (const k of this.groups.keys()) if (BLOCKS[k] && BLOCKS[k].name) byName.set(BLOCKS[k].name, k);
      for (const [n, k] of byName) { const o = byName.get(this.swapName(n)); if (o !== undefined && o !== k) this.pairs.set(k, o); }
    }
    const it = itemOf(id), l = this.groups.get(it) || [id], p = this.pairs.get(it);
    return p === undefined ? l : [...l, ...this.groups.get(p)];
  },
  swapName(n) { return String(n || '').replace(/izquierd|derech/g, (w) => (w === 'derech' ? 'izquierd' : 'derech')); },
  baseName(n) { return String(n || '').replace(/izquierd|derech/g, '*'); },

  // Lo que no puede cambiar al reflejar: el estado.
  state(id) {
    const d = BLOCKS[id], g = (o, ...ks) => (o ? ks.map((k) => o[k]) : 0);
    return JSON.stringify([this.baseName(d.name), d.shape, d.light, g(d.door, 'open', 'upper'), g(d.bed, 'head'), g(d.gate, 'open'), g(d.portcullis, 'up'), g(d.siege, 'fired'),
      g(d.power, 'on', 'kind'), g(d.curtain, 'open'), g(d.lift, 'open'), g(d.piston, 'ext', 'sticky'), g(d.boostRail, 'on'), g(d.railSwitch, 'on'), g(d.logicGate, 'on'),
      g(d.painting2, 'art'), d.pot === undefined ? 0 : d.pot, d.jetPower || 0, d.balconyKind || 0, d.railStyle || 0, d.lowCurb ? !!d.lowCurb.mask : 0, !!d.candleOff, d.autoLamp ? 1 : 0]);
  },
  // Hacia dónde mira, si lo dice (índice de DIR_XZ), o null.
  facing(id) {
    const d = BLOCKS[id];
    for (const v of [d.door && d.door.facing, d.sign && d.sign.front, d.bed && d.bed.facing, d.siege && d.siege.f, d.painting2 && d.painting2.dir, d.balconyDir, d.logicGate && d.logicGate.f, d.jetDir,
      d.rail && d.rail.sw && d.rail.sw.f, d.mover && d.mover.f]) if (typeof v === 'number') return v;
    return null;
  },

  // Firma de las cajas (con su casilla), tal cual o reflejada.
  sig(id, flip) {
    const d = BLOCKS[id], boxes = d.boxes || FULL_PIECE;
    const face = (t) => { const a = Array.isArray(t) ? t : [t]; return (flip && a.length === 6 ? [a[1], a[0], a[2], a[3], a[4], a[5]] : a).join('.'); };
    const l = boxes.map((o) => { const b = flip ? [1 - o.b[3], o.b[1], o.b[2], 1 - o.b[0], o.b[4], o.b[5]] : o.b; return b.map((v) => Math.round(v * 256)).join(',') + '/' + face(o.t !== undefined ? o.t : d.tex); });
    return [...new Set(l)].sort().join(';');
  },
  // Las cajas en una rejilla de 1/16 (con tres bloques de margen: hay piezas que se salen), tal cual o reflejadas.
  voxels(boxes, flip) {
    const s = new Set(), lo = (v) => Math.max(-48, Math.floor(v * 16 + 1e-6)), hi = (v) => Math.min(64, Math.ceil(v * 16 - 1e-6));
    // (Lo que no tiene grueso, a los dos lados de su plano: así el reflejo de una tela en medio del bloque es ella misma.)
    const span = (b, a) => { const l = lo(b[a]), h = hi(b[a + 3]); return h > l ? [l, h] : [l - 1, l + 1]; };
    for (const { b } of boxes || []) for (let [y, y1] = span(b, 1); y < y1; y++) for (let [z, z1] = span(b, 2); z < z1; z++)
      for (let [x, x1] = span(b, 0); x < x1; x++) s.add(((y + 48) * 128 + z + 48) * 128 + (flip ? 15 - x : x) + 48);
    return s;
  },
  likeness(a, b) { if (!a.size && !b.size) return 1; let n = 0; for (const v of a) if (b.has(v)) n++; return n / (a.size + b.size - n); },

  // El reflejo del bloque id. (poor(id): si no hay ninguno parecido, para avisar.)
  of(id) { return this.find(id).id; },
  poor(id) { return this.find(id).q < 0.6; },
  find(id) {
    let r = this.cache.get(id);
    if (!r) { const s = this.special(id); r = s === null ? this.search(id) : { id: s, q: 1 }; this.cache.set(id, r); }
    return r;
  },

  // Piezas de un conjunto, con su regla. null: no es una de ellas.
  special(id) {
    const d = BLOCKS[id];
    if (id === B.AIR || d.shapeCarrier || d.liquid) return id;
    if (d.bigPainting) { const { piece, dir } = d.bigPainting; return id - piece * 4 - dir + (piece ^ 1) * 4 + mirDir(dir); }   // (la mitad izquierda del cuadro, a la derecha)
    if (d.towerClock !== undefined && d.kitPiece) {
      for (const S of MOVE12.towerSets) for (const l of [S.pieces, S.lit || []]) for (let k = 0; k < l.length; k++) {
        const f = id - l[k];
        if (f >= 0 && f < 4) return l[k - (k % S.N) + S.N - 1 - (k % S.N)] + mirDir(f);
      }
    }
    if (d.big) {
      const { spec, f, open, side, i, j, spandrel } = d.big, s = spec.sides === 2 ? side ^ 1 : side;
      if (spandrel) return spec.spandrelId(mirDir(f), s, i);
      return bigId(spec, mirDir(f), open, s, spec.sides === 2 ? i : spec.w - 1 - i, j);
    }
    if (d.bayKind) return d.bayBase + ((d.bayKind === 'lower' ? 0 : 3) + 2 - d.bayCell) * 4 + mirDir(d.bayDir);
    if (d.trackKit) return this.track(id);
    if (d.rail) return d.rail.sw ? id - d.rail.sw.f + mirDir(d.rail.sw.f) : id;
    if (d.stairRailing) { const k = (id - d.item) & 3; return id - k + mirDir(k); }   // (el lado por el que va: flipClip, en copytools.js)
    if (d.curveBits !== undefined) { const b = d.curveBits; return d.curveFamily + ((b & 5) | (b & 2 ? 8 : 0) | (b & 8 ? 2 : 0)); }
    return null;
  },

  // Curvas y cuestas de vía: el tramo reflejado es el mismo tramo con otro giro y otra celda de referencia: el que ocupa las
  // mismas celdas y acaba en los mismos sitios.
  track(id) {
    if (!this.kits.size) for (let i = 0; i < BLOCKS.length; i++) {
      const t = BLOCKS[i] && BLOCKS[i].trackKit;
      if (!t) continue;
      const k = t.k + ',' + t.q;
      if (!this.kits.has(k)) this.kits.set(k, []);
      this.kits.get(k).push([t.dx, t.dy || 0, t.dz, i]);
    }
    // (Desvíos amplios: el de la otra mano.)
    const other = TRACK12.KITS[BLOCKS[id].trackKit.k].mirror;
    if (other !== undefined) { const t = BLOCKS[id].trackKit, c = TRACK12.KITS[other].cells[mirDir(t.q)].find(([x, z]) => x === -t.dx && z === t.dz); return c ? c[2] : null; }
    const { k, q, dx, dz } = BLOCKS[id].trackKit, dy = BLOCKS[id].trackKit.dy || 0;
    const ends = (n, flip, ox, oz) => [0, 1].map((u) => { const p = TRACK12.at(TRACK12.KITS[k].spec(n), u); return [(flip ? 1 - p[0] : p[0]) + ox, p[1], p[2] + oz].map((v) => Math.round(v * 100)).join(); }).sort().join(';');
    const key = (l, ox, oz) => l.map((c) => [c[0] + ox, c[1], c[2] + oz].join()).sort().join(';');
    const mine = this.kits.get(k + ',' + q).map((c) => [-c[0], c[1], c[2]]), min = (l, a) => Math.min(...l.map((c) => c[a]));
    for (let n = 0; n < 4; n++) {
      const l = this.kits.get(k + ',' + n), ox = min(mine, 0) - min(l, 0), oz = min(mine, 2) - min(l, 2);
      if (key(mine, 0, 0) !== key(l, ox, oz) || ends(q, true, 0, 0) !== ends(n, false, ox, oz)) continue;
      const c = l.find((e) => e[0] + ox === -dx && e[1] === dy && e[2] + oz === dz);
      if (c) return c[3];
    }
    return null;
  },

  search(id) {
    const d = BLOCKS[id], all = this.group(id);
    if (all.length < 2) return { id, q: 1 };
    const st = this.state(id), want = this.sig(id, true), face = this.facing(id);
    let list = all.filter((j) => this.state(j) === st);
    // (Primero, hacia dónde mira: en algunas lo dice solo el dibujo de arriba, una flecha.)
    if (face !== null) { const l = list.filter((j) => this.facing(j) === mirDir(face)); if (l.length) list = l; }
    const same = list.filter((j) => this.sig(j, false) === want);
    let q = 1;
    if (same.length) list = same;
    else {
      // Ninguna exacta (la pieza no es simétrica, o sus cajas están partidas de otra manera): la que más se parece.
      const v = this.voxels(d.boxes || FULL_PIECE, true), s = list.map((j) => this.likeness(v, this.voxels(BLOCKS[j].boxes || FULL_PIECE, false)));
      q = Math.max(...s);
      const p = q < 0.999 ? this.byPlace(id) : null;   // (una mesa con cosas encima: que mire al lado bueno, aunque se parezca más otra)
      if (p !== null && list.includes(p)) return { id: p, q: Math.max(0.6, s[list.indexOf(p)]) };
      if (q >= 0.6) list = list.filter((j, k) => s[k] > q - 1e-6);
    }
    if (list.length > 1) {
      // Iguales a la vista: la que sale de girar como manda el orden de siempre (0 = -z, 1 = +x...).
      const orbit = [id];
      for (let j = rotateBlock(id); j !== id && orbit.length < 4; j = rotateBlock(j)) orbit.push(j);
      const base = Math.min(...orbit), k = orbit.length === 4 ? id - base : -1, pair = this.pairs.get(itemOf(id));
      if (pair !== undefined && k >= 0 && k < 4 && base === itemOf(id) && list.includes(pair + mirDir(k))) return { id: pair + mirDir(k), q };   // (la otra mano)
      if (k >= 0 && k < 4 && list.includes(base + mirDir(k))) return { id: base + mirDir(k), q };
      if (list.includes(id)) return { id, q };
    }
    return { id: list.length ? list[0] : id, q };
  },

  // La que sale de colocarla mirando en espejo (como en la simetría), si siempre es la misma; si no, null.
  byPlace(id) {
    const d = BLOCKS[itemOf(id)];
    if (!d || !d.place) return null;
    let out = null;
    for (let k = 0; k < 4; k++) for (const n of [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) {
      const a = (k + 0.1) * Math.PI / 2, look = { x: Math.sin(a), y: -0.3, z: -Math.cos(a) };
      if (d.place({ n, look, upper: false }) !== id) continue;
      const m = d.place({ n: [-n[0], n[1], n[2]], look: { x: -look.x, y: look.y, z: look.z }, upper: false });
      if (m === null || m === undefined || (out !== null && out !== m)) return null;
      out = m;
    }
    return out;
  },

  // Lo mismo con la forma de una pieza de cúpula, torre, arco o bóveda (SHAPES): su celda reflejada dentro del conjunto.
  shape(c) {
    let r = this.shapes.get(c);
    if (r === undefined) { r = this.findShape(c); this.shapes.set(c, r); }
    return r;
  },
  findShape(c) {
    const f = SHAPES.fam(c);
    if (!f) return c;
    const l = c % 65536, base = c - l, out = [], W = f.W, D = f.D;
    if (W && f.H && f.size === 2 * W * f.H) { const o = Math.floor(l / (W * f.H)), n = l % (W * f.H); out.push(o ? l : n - (n % W) + W - 1 - (n % W)); }   // arcos y rosetones
    else if (D || W) { const w = D || W; out.push(l - (l % w) + w - 1 - (l % w)); }                                                    // cúpulas, torres, bóvedas y caracoles
    else if (f.R) for (let k = 0; k < 4; k++) out.push(l - (l % 4) + k);                                                              // bóvedas por piezas: hacia dónde miran
    if (out.length < 2) return out.length ? base + out[0] : c;
    const v = this.voxels(SHAPES.boxes(c), true), s = out.map((n) => this.likeness(v, this.voxels(SHAPES.boxes(base + n), false)));
    return base + out[s.indexOf(Math.max(...s))];
  },

  // Un valor de pintura (PV) reflejado: el giro, al revés; y de un motivo grande, el trozo de la columna contraria.
  paint(v) {
    const p = PV.p(v), sub = PV.sub(v);
    let s = sub;
    if (sub && p && p.big) { const n = PV.bigN(sub) || p.big, i = PV.bigIdx(sub) - 1; if (i >= 0) s = PV.bigCode(i - (i % n) + n - 1 - (i % n) + 1, PV.bigN(sub)); }
    return PV.make(PV.id(v), mirDir(PV.rot(v)), PV.decal(v), s);
  },
};
