'use strict';

// =====================================================================
//  Versión 13: vías (con curvas grandes, peralte y cuestas suaves), vagonetas (carts.js) y pistones.
//  Va después de todos los bloques anteriores: sus números son los últimos (las partidas guardan los números).
//  Lo carga también el hilo de mallas (mesh-worker.js): aquí no hay nada de THREE ni del juego.
// =====================================================================

// ---------- Vías: geometría ----------
// Cada tramo de vía es un trozo de recta o de arco («spec»), en coordenadas de un bloque (el origen, su esquina de
// abajo): { kind: 'line', a: [x, y, z], b: [x, y, z] } o { kind: 'arc', cx, cz, r, a0, a1, y, bank } (centro, radio,
// ángulos de principio y final, altura y peralte máximo, en radianes). Lo mismo sirve para dibujarlo (traviesas y
// raíles, cajas giradas: box.m en mesher.js) y para que la vagoneta lo siga (TRACK13.piece).
// Los extremos de los tramos caen siempre en el centro del borde de una celda: así se enganchan unos con otros.
// - Vía (una sola pieza, «rail»): se une sola con las de al lado: recta, esquina (arco de radio 0,5) o cuesta de 45°.
// - Curva de vía (de un clic, «kit»): un cuarto de vuelta de radio 1,5 a 7,5, con o sin peralte (la vía se inclina
//   hacia dentro, más en el centro de la curva: el raíl de fuera, más alto).
// - Cuesta suave de vía (de un clic): sube un bloque en 2 o en 4.
const TRACK13 = {};
{
  const RIDE = 2 / 16, TIE_HALF = 0.45, GAUGE = 0.3, TH = 1 / 16;
  TRACK13.RIDE = RIDE; TRACK13.GAUGE = GAUGE; TRACK13.TIE_HALF = TIE_HALF;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
  const norm = (a) => { const l = len3(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  TRACK13.v = { sub, add, mul, len3, norm, cross, dot };
  const edge = (d) => [0.5 + DIR_XZ[d][0] * 0.5, 0.5 + DIR_XZ[d][1] * 0.5];
  TRACK13.edge = edge;

  // Punto de la línea central (sin levantar por el peralte) en u (0 a 1).
  const at = (s, u) => {
    if (s.kind === 'line') return [s.a[0] + (s.b[0] - s.a[0]) * u, s.a[1] + (s.b[1] - s.a[1]) * u, s.a[2] + (s.b[2] - s.a[2]) * u];
    const th = s.a0 + (s.a1 - s.a0) * u;
    return [s.cx + s.r * Math.cos(th), s.y, s.cz + s.r * Math.sin(th)];
  };
  const lengthOf = (s) => (s.kind === 'line' ? len3(sub(s.b, s.a)) : s.r * Math.abs(s.a1 - s.a0));
  TRACK13.at = at; TRACK13.lengthOf = lengthOf;
  // Peralte en u: nada en los extremos (para enlazar con lo recto) y todo en el centro de la curva.
  const bankAt = (s, u) => (s.bank ? s.bank * Math.sin(Math.PI * u) : 0);
  // Ejes de la vía en u: p (la línea central, levantada lo que pide el peralte: el raíl de dentro se queda a ras y sube
  // el de fuera), t (hacia donde avanza), up (arriba de la vía, inclinada hacia dentro de la curva) y r (a la derecha).
  const frame = (s, u) => {
    const p = at(s, u), e = 1e-4;
    const t = norm(sub(at(s, Math.min(1, u + e)), at(s, Math.max(0, u - e))));
    let up = norm([-t[0] * t[1], 1 - t[1] * t[1], -t[2] * t[1]]);
    const beta = bankAt(s, u);
    if (beta) {
      const ih = norm([s.cx - p[0], 0, s.cz - p[2]]);
      up = norm(add(mul(up, Math.cos(beta)), mul(ih, Math.sin(beta))));
      p[1] += TIE_HALF * Math.sin(beta);
    }
    return { p, t, up, r: cross(up, t), beta };
  };
  TRACK13.frame = frame;

  // Mueve un spec (dx, dy, dz) y lo gira q cuartos de vuelta alrededor del centro de la celda (0,5, 0,5): (x, z) ->
  // (-z, x) cada vez (el norte, z-, pasa a ser el este, x+).
  const rotP = (x, z, q) => { let dx = x - 0.5, dz = z - 0.5; for (let i = 0; i < q; i++) [dx, dz] = [-dz, dx]; return [0.5 + dx, 0.5 + dz]; };
  TRACK13.rotP = rotP;
  const rotSpec = (s, q) => {
    if (!q) return s;
    if (s.kind === 'line') { const [ax, az] = rotP(s.a[0], s.a[2], q), [bx, bz] = rotP(s.b[0], s.b[2], q); return Object.assign({}, s, { a: [ax, s.a[1], az], b: [bx, s.b[1], bz] }); }
    const [cx, cz] = rotP(s.cx, s.cz, q);
    return Object.assign({}, s, { cx, cz, a0: s.a0 + q * Math.PI / 2, a1: s.a1 + q * Math.PI / 2 });
  };
  const moveSpec = (s, dx, dy, dz) => (s.kind === 'line'
    ? Object.assign({}, s, { a: [s.a[0] + dx, s.a[1] + dy, s.a[2] + dz], b: [s.b[0] + dx, s.b[1] + dy, s.b[2] + dz] })
    : Object.assign({}, s, { cx: s.cx + dx, cz: s.cz + dz, y: s.y + dy }));
  TRACK13.rotSpec = rotSpec; TRACK13.moveSpec = moveSpec;

  // ---- Dibujo: traviesas y raíles (cajas giradas) ----
  const boxM = (b, ax, ay, az, o, tile) => ({
    b, o: [b[0], b[1], b[2]], skip: -1, t: tile, skipMask: 0,
    m: [ax[0], ay[0], az[0], o[0], ax[1], ay[1], az[1], o[1], ax[2], ay[2], az[2], o[2]],
  });
  // Las piezas de un spec: [centro, caja]; la caja, con su sitio respecto al origen del spec. tiles: { tie, rail }.
  const elements = (s, tiles) => {
    const L = lengthOf(s), out = [];
    const nTies = Math.max(1, Math.round(L * 3));
    for (let k = 0; k < nTies; k++) {
      const f = frame(s, (k + 0.5) / nTies);
      const b = boxM([-TIE_HALF, 0, -0.07, TIE_HALF, TH, 0.07], f.r, f.up, f.t, f.p, tiles.tie);
      b.skipMask = 1 << 3;   // (la cara de abajo no se ve)
      out.push([f.p, b]);
    }
    const segs = Math.max(1, Math.ceil(L / (s.kind === 'line' && !s.bank ? 0.5 : 0.2)));
    for (const side of [-GAUGE, GAUGE]) {
      for (let k = 0; k < segs; k++) {
        const f0 = frame(s, k / segs), f1 = frame(s, (k + 1) / segs);
        const A = add(add(f0.p, mul(f0.r, side)), mul(f0.up, TH)), Bp = add(add(f1.p, mul(f1.r, side)), mul(f1.up, TH));
        const d = sub(Bp, A), l = len3(d), z = mul(d, 1 / (l || 1));
        const x = norm(cross(norm(add(f0.up, f1.up)), z)), y = cross(z, x), mid = mul(add(A, Bp), 0.5);
        const b = boxM([-1 / 32, 0, -l / 2 - 0.012, 1 / 32, TH, l / 2 + 0.012], x, y, z, mid, tiles.rail);
        out.push([mid, b]);
      }
    }
    return out;
  };
  TRACK13.elements = elements;
  // Las mismas cajas, movidas para un bloque cuyo origen está en (cx, cy, cz) del spec.
  const shiftBox = (b, cx, cy, cz) => { const m = b.m.slice(); m[3] -= cx; m[7] -= cy; m[11] -= cz; return Object.assign({}, b, { m }); };
  TRACK13.shiftBox = shiftBox;

  // ---- Vías que se unen solas ----
  // Formas: 'L0' recta de norte a sur (z), 'L1' de este a oeste (x), 'Cd' esquina entre los lados d y d + 1 (de DIR_XZ),
  // 'Sd' cuesta que sube hacia el lado d.
  const DYN = {};
  DYN.L0 = { kind: 'line', a: [0.5, 0, 0], b: [0.5, 0, 1] };
  DYN.L1 = { kind: 'line', a: [0, 0, 0.5], b: [1, 0, 0.5] };
  for (let d = 0; d < 4; d++) {
    const e = (d + 1) % 4, [ax, az] = edge(d), [bx, bz] = edge(e);
    const cx = 0.5 + (DIR_XZ[d][0] + DIR_XZ[e][0]) * 0.5, cz = 0.5 + (DIR_XZ[d][1] + DIR_XZ[e][1]) * 0.5;
    let a0 = Math.atan2(az - cz, ax - cx), a1 = Math.atan2(bz - cz, bx - cx);
    while (a1 - a0 > Math.PI) a1 -= 2 * Math.PI;
    while (a0 - a1 > Math.PI) a1 += 2 * Math.PI;
    DYN['C' + d] = { kind: 'arc', cx, cz, r: 0.5, a0, a1, y: 0, bank: 0 };
    const [lx, lz] = edge((d + 2) % 4), [hx, hz] = edge(d);
    DYN['S' + d] = { kind: 'line', a: [lx, 0, lz], b: [hx, 1, hz] };
  }
  TRACK13.DYN = DYN;

  const railDef = (id) => { const d = BLOCKS[id]; return d && d.rail ? d.rail : null; };
  const kitDef = (id) => { const d = BLOCKS[id]; return d && d.trackKit ? d.trackKit : null; };
  TRACK13.isTrack = (id) => !!(railDef(id) || kitDef(id));

  // Los tramos de curva o cuesta de un clic: KITS[k] = { spec(q): spec con el origen en su celda de salida, cells[q]:
  // [[dx, dz, id]...] }. Cada celda sabe su tramo entero (trackKit: { k, q, dx, dz }).
  TRACK13.KITS = [];
  const kitSpecAt = (kd, x, y, z) => moveSpec(TRACK13.KITS[kd.k].spec(kd.q), x - kd.dx, y, z - kd.dz);
  TRACK13.kitSpecAt = kitSpecAt;
  // ¿El tramo de la celda (x, y, z) (una pieza de curva o cuesta) acaba en el punto (ex, eh, ez)? eh: la altura.
  const kitEndAt = (kd, x, y, z, ex, eh, ez) => {
    const s = kitSpecAt(kd, x, y, z);
    return [at(s, 0), at(s, 1)].some((p) => Math.abs(p[0] - ex) < 0.01 && Math.abs(p[2] - ez) < 0.01 && Math.abs(p[1] - eh) < 0.01);
  };
  TRACK13.kitEndAt = kitEndAt;

  // Cómo se une la vía de (x, y, z) hacia el lado d: 'flat' (con otra a su altura o con una que sube desde abajo hacia
  // ella), 'up' (con una un bloque más arriba: aquí, cuesta) o null.
  const link = (get, x, y, z, d) => {
    const [dx, dz] = DIR_XZ[d], [ex, ez] = edge(d), X = x + dx, Z = z + dz, px = x + ex, pz = z + ez;
    let id = get(X, y, Z), k;
    if (railDef(id)) return 'flat';
    if ((k = kitDef(id)) && kitEndAt(k, X, y, Z, px, y, pz)) return 'flat';
    id = get(X, y + 1, Z);
    if (railDef(id)) return 'up';
    if ((k = kitDef(id)) && kitEndAt(k, X, y + 1, Z, px, y + 1, pz)) return 'up';
    id = get(X, y - 1, Z);
    if (railDef(id)) return 'flat';
    if ((k = kitDef(id)) && kitEndAt(k, X, y - 1, Z, px, y, pz)) return 'flat';
    return null;
  };
  // La forma de la vía de (x, y, z) según lo que tiene alrededor. Si puede ir de varias maneras (un cruce), recta en el
  // sentido en que se puso (rail.axis: 0, de norte a sur; 1, de este a oeste).
  const shapeKey = (get, x, y, z, id) => {
    const rd = railDef(id), pref = rd ? rd.axis : 0, c = [0, 1, 2, 3].map((d) => link(get, x, y, z, d));
    if (rd && rd.sw) {
      // Desvío: recto (de la entrada, detrás de quien lo puso, hacia delante) o, cambiado, curva de la entrada al ramal
      // de un lado (el de la derecha si hay vía a los dos).
      const f = rd.sw.f, t = (f + 2) % 4;
      if (rd.sw.on) for (const l of [(f + 1) % 4, (f + 3) % 4]) if (c[l] === 'flat') return 'C' + (l === (t + 1) % 4 ? t : l);
      return 'L' + (f & 1);
    }
    const ups = [0, 1, 2, 3].filter((d) => c[d] === 'up');
    if (ups.length) { const d = ups.find((u) => c[(u + 2) % 4] === 'flat'); return 'S' + (d !== undefined ? d : ups[0]); }
    const has = (d) => c[d] === 'flat', axis = (a) => (a === 0 ? has(0) && has(2) : has(1) && has(3));
    if (axis(pref)) return 'L' + pref;
    if (axis(1 - pref)) return 'L' + (1 - pref);
    for (let d = 0; d < 4; d++) if (has(d) && has((d + 1) % 4)) return 'C' + d;
    for (let d = 0; d < 4; d++) if (has(d)) return 'L' + (d & 1);
    return 'L' + pref;
  };
  TRACK13.shapeKey = shapeKey;

  // El tramo (spec en coordenadas del mundo) de la vía de (x, y, z), o null.
  TRACK13.specAt = (get, x, y, z) => {
    const id = get(x, y, z), k = kitDef(id);
    if (k) return kitSpecAt(k, x, y, z);
    if (!railDef(id)) return null;
    return moveSpec(DYN[shapeKey(get, x, y, z, id)], x, y, z);
  };
}

// ---------- Vías: bloques ----------
const RAIL13 = {};
{
  const T = ST12.T, sh = ST12.sh;
  const tie = T((x, y, a) => sh((x + (y >> 2)) % 5 === 0 ? [74, 50, 32] : [104, 72, 46], 0.9 + a.rand() * 0.14));
  const rail = T((x, y, a) => sh(y < 4 ? [178, 180, 186] : [104, 104, 110], 0.92 + a.rand() * 0.1));
  const tiles = { tie, rail };
  RAIL13.tiles = tiles;
  const box16 = (b) => box(b);
  // Cajas de cada forma de la vía suelta (se hacen una vez).
  const dynBoxes = {};
  for (const [k, s] of Object.entries(TRACK13.DYN)) dynBoxes[k] = TRACK13.elements(s, tiles).map(([, b]) => b);
  RAIL13.dynBoxes = dynBoxes;
  const pickFlat = [box16([0, 0, 0, 16, 2, 16])], pickSlope = [box16([0, 0, 0, 16, 8, 16])];
  const ids = newIds(2);
  for (let axis = 0; axis < 2; axis++) {
    defBlock(ids + axis, 'Vía', rail, {
      shape: 'boxes', boxes: dynBoxes['L' + axis], itemBoxes: dynBoxes.L0, solid: false, opaque: false, blocksLight: false, cullSelf: false,
      sound: 'metal', item: ids, rail: { axis },
      shapeFn: (get, x, y, z, id) => dynBoxes[TRACK13.shapeKey(get, x, y, z, id)],
      pickFn: (get, x, y, z, id) => (TRACK13.shapeKey(get, x, y, z, id)[0] === 'S' ? pickSlope : pickFlat),
      place: (c) => ids + (Math.abs(c.look.x) > Math.abs(c.look.z) ? 1 : 0),
      rotate: (id) => (id === ids ? ids + 1 : ids),
      canStay: (get, x, y, z) => !!BLOCKS[get(x, y - 1, z)].solid,
    });
  }
  RAIL13.rail = ids;

  // ---- Tramos de un clic: curvas (con y sin peralte) y cuestas suaves ----
  // Referencia (q = 0): se entra por el borde sur de la celda de salida (0, 0), yendo hacia el norte (z-).
  // Curva de radio n + 0,5: gira a la derecha (al este) y sale por el borde este de la celda (n, -n).
  // Cuesta de largo L: sube 1 hasta el borde norte de la celda (0, 1 - L).
  const BANK = 12 * Math.PI / 180;
  const arcSpec = (n, bank) => ({ kind: 'arc', cx: 1 + n, cz: 1, r: n + 0.5, a0: Math.PI, a1: 1.5 * Math.PI, y: 0, bank: bank ? BANK : 0 });
  const slopeSpec = (L) => ({ kind: 'line', a: [0.5, 0, 1], b: [0.5, 1, 1 - L] });
  const kitPick = (h) => [box16([0, 0, 0, 16, Math.max(2, Math.min(16, Math.ceil(h * 16))), 16])];
  // Hace las celdas de un tramo en sus cuatro giros. Devuelve el índice del tramo en TRACK13.KITS.
  const makeKit = (name, ref) => {
    const k = TRACK13.KITS.length, K = { name, spec: (q) => TRACK13.rotSpec(ref, q), cells: [] };
    TRACK13.KITS.push(K);
    for (let q = 0; q < 4; q++) {
      const s = K.spec(q), byCell = new Map();
      // Cada pieza, en la celda donde cae su centro (y las dos de los extremos, aunque no les toque nada).
      const put = (cx, cz) => { const key = cx + ',' + cz; if (!byCell.has(key)) byCell.set(key, { cx, cz, boxes: [], top: 0 }); return byCell.get(key); };
      const e0 = TRACK13.at(s, 0), e1 = TRACK13.at(s, 1), f0 = TRACK13.frame(s, 0.001), f1 = TRACK13.frame(s, 0.999);
      put(Math.floor(e0[0] + f0.t[0] * 0.05), Math.floor(e0[2] + f0.t[2] * 0.05));
      put(Math.floor(e1[0] - f1.t[0] * 0.05), Math.floor(e1[2] - f1.t[2] * 0.05));
      for (const [c, b] of TRACK13.elements(s, tiles)) {
        const cell = put(Math.floor(c[0]), Math.floor(c[2]));
        cell.boxes.push(TRACK13.shiftBox(b, cell.cx, 0, cell.cz));
        cell.top = Math.max(cell.top, c[1] + 0.2);
      }
      const list = [...byCell.values()], base = newIds(list.length);
      list.forEach((cell, i) => {
        defBlock(base + i, name, rail, {
          shape: 'boxes', boxes: cell.boxes, solid: false, opaque: false, blocksLight: false, cullSelf: false, sound: 'metal',
          trackKit: { k, q, dx: cell.cx, dz: cell.cz }, pickFn: ((p) => () => p)(kitPick(cell.top)),
          canStay: (get, x, y, z) => !!BLOCKS[get(x, y - 1, z)].solid,
        });
      });
      K.cells[q] = list.map((cell, i) => [cell.cx, cell.cz, base + i]);
    }
    return k;
  };
  // Celdas de un tramo puesto (para quitarlo entero): [x, y, z, id] de cada una, a partir de una de ellas.
  RAIL13.kitCells = (kd, x, y, z) => TRACK13.KITS[kd.k].cells[kd.q].map(([dx, dz, id]) => [x - kd.dx + dx, y, z - kd.dz + dz, id]);

  // El objeto del menú: se pone de un clic, empezando en la celda donde apuntas y hacia donde miras.
  // turn: 'right' (gira a la derecha), 'left' o null (cuesta: sube hacia donde miras).
  const kitItem = (name, k, n, turn, icon) => {
    const id = cube(name, rail, {
    shape: 'boxes', boxes: icon, solid: false, opaque: false, blocksLight: false, sound: 'metal',
    kit: {
      size: turn ? (n * 2 + 2) + ' × ' + (n + 1) + ' más o menos: empieza donde apuntas y gira a la ' + (turn === 'right' ? 'derecha' : 'izquierda')
        : 'sube un bloque, hacia donde miras, empezando donde apuntas',
      cells: (x, y, z, f) => {
        // Hacia la izquierda: la misma curva que hacia la derecha recorrida al revés (empieza por su otro extremo).
        let q = f, ox = x, oz = z;
        if (turn === 'left') { q = (f + 1) % 4; const [ex, ez] = TRACK13.rotP(n + 0.5, -n + 0.5, q); ox = x - Math.floor(ex); oz = z - Math.floor(ez); }
        return TRACK13.KITS[k].cells[q].map(([dx, dz, id]) => [ox + dx, y, oz + dz, id]);
      },
    },
    });
    // (Con el botón central, una pieza puesta da el tramo: el primero que se hace de los suyos, el de la derecha.)
    for (const c of TRACK13.KITS[k].cells) for (const [, , cid] of c) if (BLOCKS[cid].item === undefined) BLOCKS[cid].item = id;
    return id;
  };
  // (Icono: una esquina; la de la izquierda, al revés.)
  const cornerIcon = (bank, left) => { const C = TRACK13.DYN[left ? 'C2' : 'C1']; return bank ? TRACK13.elements(Object.assign({}, C, { bank: BANK * 1.5 }), tiles).map(([, b]) => b) : dynBoxes[left ? 'C2' : 'C1']; };
  RAIL13.curves = []; RAIL13.banked = []; RAIL13.slopes = [];
  for (const n of [1, 2, 3, 5, 7]) {
    const r = (n + 0.5).toString().replace('.', ',');
    const k = makeKit('Curva de vía de radio ' + r, arcSpec(n, false));
    RAIL13.curves.push(kitItem('Curva de vía de radio ' + r + ' a la derecha', k, n, 'right', cornerIcon(false)),
      kitItem('Curva de vía de radio ' + r + ' a la izquierda', k, n, 'left', cornerIcon(false, true)));
  }
  for (const n of [2, 3, 5, 7]) {
    const r = (n + 0.5).toString().replace('.', ',');
    const k = makeKit('Curva peraltada de radio ' + r, arcSpec(n, true));
    RAIL13.banked.push(kitItem('Curva peraltada de radio ' + r + ' a la derecha', k, n, 'right', cornerIcon(true)),
      kitItem('Curva peraltada de radio ' + r + ' a la izquierda', k, n, 'left', cornerIcon(true, true)));
  }
  for (const L of [2, 4]) {
    const k = makeKit('Cuesta suave de vía (1 en ' + L + ')', slopeSpec(L));
    RAIL13.slopes.push(kitItem('Cuesta suave de vía (sube 1 en ' + L + ')', k, 0, null, dynBoxes.S0));
  }
}

// ---------- Vagoneta ----------
// Es un objeto, no un bloque: con ella en la mano, clic derecho sobre una vía y se pone una vagoneta suelta (carts.js).
{
  const T = ST12.T, sh = ST12.sh;
  RAIL13.cartTiles = {
    body: T((x, y, a) => sh((x === 0 || x === 15 || y === 0 || y === 15) ? [70, 72, 78] : (x % 5 === 2 && y % 5 === 2) ? [150, 152, 160] : [112, 114, 122], 0.9 + a.rand() * 0.12)),
    wheel: T((x, y, a) => sh(Math.hypot(x - 7.5, y - 7.5) < 3 ? [150, 150, 156] : [44, 44, 48], 0.9 + a.rand() * 0.1)),
  };
  const b = RAIL13.cartTiles.body, wh = RAIL13.cartTiles.wheel;
  // Las cajas de la vagoneta (en dieciseisavos; de lado a lado, x; a lo largo, z), para el icono y para carts.js.
  RAIL13.cartBoxes = [
    [[1, 3, 0, 15, 4, 16], b], [[0, 3, 0, 1, 12, 16], b], [[15, 3, 0, 16, 12, 16], b], [[1, 3, 0, 15, 12, 1], b], [[1, 3, 15, 15, 12, 16], b],
    [[0, 0, 2, 1, 4, 6], wh], [[15, 0, 2, 16, 4, 6], wh], [[0, 0, 10, 1, 4, 14], wh], [[15, 0, 10, 16, 4, 14], wh],
  ];
  RAIL13.cart = cube('Vagoneta', b, {
    shape: 'boxes', boxes: RAIL13.cartBoxes.map(([q, t]) => Object.assign(box(q), { t })), solid: false, opaque: false, blocksLight: false,
    sound: 'metal', cartItem: true, place: () => null,
  });
}

// ---------- Pistones ----------
// Con energía (palanca, botón, placa, sensor, cable o bloque de energía al lado) sale la cabeza y empuja lo que tiene
// delante (hasta 12 bloques seguidos); sin ella, vuelve. El pegajoso, al volver, se trae el bloque que tenga pegado.
// Lo que no es macizo (plantas, antorchas, vías...) se rompe al empujarlo; no se mueven la roca madre, la obsidiana, las
// piezas de varios bloques (puertas, camas, portones, carteles...) ni otro pistón abierto.
// Orientación: f, el lado de DIRS6 hacia el que mira la cabeza (+x, -x, +y, -y, +z, -z).
const PISTON13 = { PUSH_MAX: 12, DIRS: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] };
{
  const T = ST12.T, sh = ST12.sh;
  const stone = T((x, y, a) => sh((x === 0 || x === 15 || y === 0 || y === 15) ? [84, 84, 84] : [124, 124, 124], 0.88 + a.rand() * 0.16));
  const plank = (x, y, a) => sh(y % 4 === 0 ? [120, 92, 56] : [168, 132, 82], 0.9 + a.rand() * 0.12);
  const face = (center) => T((x, y, a) => (x >= 5 && x <= 10 && y >= 5 && y <= 10 ? sh(center, 0.92 + a.rand() * 0.1) : plank(x, y, a)));
  const faces = [face([150, 150, 158]), face([96, 168, 74])];
  const rod = T((x, y, a) => plank(x, y, a));
  // La pieza mirando arriba (+y), girada a f: (x, y, z) -> donde quede la cara de arriba mirando a f.
  const rot6 = (q, f) => {
    const [x0, y0, z0, x1, y1, z1] = q;
    switch (f) {
      case 0: return [y0, 16 - x1, z0, y1, 16 - x0, z1];
      case 1: return [16 - y1, x0, z0, 16 - y0, x1, z1];
      case 3: return [x0, 16 - y1, z0, x1, 16 - y0, z1];
      case 4: return [x0, 16 - z1, y0, x1, 16 - z0, y1];
      case 5: return [x0, z0, 16 - y1, x1, z1, 16 - y0];
      default: return q;
    }
  };
  PISTON13.rot6 = rot6;
  const bx = (q, f, t) => Object.assign(box(rot6(q, f)), { t });
  // Hacia dónde mira la cabeza al ponerlo: hacia quien lo pone (mirando muy abajo, hacia arriba; muy arriba, hacia abajo).
  const facing = (l) => (l.y < -0.75 ? 2 : l.y > 0.75 ? 3 : Math.abs(l.x) > Math.abs(l.z) ? (l.x > 0 ? 1 : 0) : (l.z > 0 ? 5 : 4));
  PISTON13.facing = facing;
  PISTON13.kinds = [];
  for (const [k, name] of [[0, 'Pistón'], [1, 'Pistón pegajoso']]) {
    const ret = newIds(6), ext = newIds(6), head = newIds(6), fc = faces[k];
    PISTON13.kinds.push({ ret, ext, head });
    for (let f = 0; f < 6; f++) {
      const [dx, dy, dz] = PISTON13.DIRS[f], info = { f, sticky: !!k, retId: ret + f, extId: ext + f, headId: head + f };
      const common = { shape: 'boxes', opaque: false, cullSelf: false, sound: 'stone', item: ret + 2, breakTime: 0.5 };
      defBlock(ret + f, name, stone, Object.assign({}, common, {
        boxes: [bx([0, 0, 0, 16, 12, 16], f, stone), bx([0, 12, 0, 16, 16, 16], f, fc)],
        piston: Object.assign({ ext: false }, info), interact: undefined,
        place: (c) => ret + facing(c.look), rotate: (id) => ret + ((id - ret + 1) % 6),
      }));
      defBlock(ext + f, name + ' (abierto)', stone, Object.assign({}, common, {
        boxes: [bx([0, 0, 0, 16, 12, 16], f, stone), bx([6, 12, 6, 10, 16, 10], f, rod)],
        piston: Object.assign({ ext: true }, info),
        canStay: (get, x, y, z) => get(x + dx, y + dy, z + dz) === head + f,
      }));
      defBlock(head + f, 'Cabeza de ' + name.toLowerCase(), fc, Object.assign({}, common, {
        boxes: [bx([0, 12, 0, 16, 16, 16], f, fc), bx([6, 0, 6, 10, 12, 10], f, rod)],
        pistonHead: info,
        canStay: (get, x, y, z) => get(x - dx, y - dy, z - dz) === ext + f,
      }));
    }
  }
  PISTON13.normal = PISTON13.kinds[0].ret + 2; PISTON13.sticky = PISTON13.kinds[1].ret + 2;
  // Qué le pasa al bloque id cuando lo empuja un pistón: 'free' (sitio libre: aire o líquido), 'break' (se rompe: no es
  // macizo), 'move' (se mueve) o 'stop' (no se puede mover: el pistón no sale).
  PISTON13.push = (id) => {
    if (id === B.AIR) return 'free';
    const d = BLOCKS[id];
    if (!d || d.liquid) return 'free';
    if (id === B.BEDROCK || id === B.OBSIDIAN || d.pistonHead || (d.piston && d.piston.ext)) return 'stop';
    if (d.door || d.bed || d.big || d.bigItem || d.bigPainting || d.tallLower || d.tallUpper || d.sign || d.siege || d.ghost
      || d.kitPiece || d.trackKit || d.towerClock || d.sculpt || d.lift || d.portcullis) return 'stop';
    if (!d.solid) return 'break';
    return 'move';
  };
}

// ---------- Vía impulsora ----------
// Una vía (se une sola como las demás) con raíles dorados. Con energía (palanca, botón, placa, cable... al lado o en el
// bloque de debajo) acelera la vagoneta en el sentido en que va; si está parada, la lanza hacia el lado por el que la vía
// sigue (si un extremo está cerrado, hacia el otro). Sin energía frena la vagoneta hasta pararla: una estación.
{
  const T = ST12.T, sh = ST12.sh;
  const gold = T((x, y, a) => sh(y < 4 ? [232, 196, 84] : [150, 118, 46], 0.92 + a.rand() * 0.1));
  const tieOff = T((x, y, a) => sh((x + (y >> 2)) % 5 === 0 ? [60, 40, 26] : [84, 58, 38], 0.9 + a.rand() * 0.14));
  const tieOn = T((x, y, a) => (x >= 6 && x <= 9 ? sh([236, 54, 34], 0.92 + a.rand() * 0.1) : sh((x + (y >> 2)) % 5 === 0 ? [60, 40, 26] : [84, 58, 38], 0.9 + a.rand() * 0.14)));
  const sets = [{ tie: tieOff, rail: gold }, { tie: tieOn, rail: gold }].map((tiles) => {
    const o = {};
    for (const [k, sp] of Object.entries(TRACK13.DYN)) o[k] = TRACK13.elements(sp, tiles).map(([, b]) => b);
    return o;
  });
  const pickFlat = [box([0, 0, 0, 16, 2, 16])], pickSlope = [box([0, 0, 0, 16, 8, 16])];
  const ids = newIds(4);   // ids + axis + 2 * encendida
  for (let on = 0; on < 2; on++) for (let axis = 0; axis < 2; axis++) {
    const bx = sets[on];
    defBlock(ids + axis + 2 * on, on ? 'Vía impulsora (encendida)' : 'Vía impulsora', gold, {
      shape: 'boxes', boxes: bx['L' + axis], itemBoxes: sets[1].L0, solid: false, opaque: false, blocksLight: false, cullSelf: false,
      sound: 'metal', item: ids, rail: { axis }, boostRail: { on: !!on, off: ids + axis, onId: ids + axis + 2 },
      light: on ? 4 : 0,
      shapeFn: (get, x, y, z, id) => bx[TRACK13.shapeKey(get, x, y, z, id)],
      pickFn: (get, x, y, z, id) => (TRACK13.shapeKey(get, x, y, z, id)[0] === 'S' ? pickSlope : pickFlat),
      place: (c) => ids + (Math.abs(c.look.x) > Math.abs(c.look.z) ? 1 : 0),
      rotate: (id) => ids + 2 * on + (1 - axis),
      canStay: (get, x, y, z) => !!BLOCKS[get(x, y - 1, z)].solid,
    });
  }
  RAIL13.boost = ids;
}

// ---------- Vagoneta con TNT ----------
// Como la vagoneta, pero ya cargada con TNT (carts.js: estalla al chocar fuerte o con la mecha de una vía impulsora).
{
  const tnt = BLOCKS[B.TNT].tex, h = 3;
  RAIL13.tntCart = cube('Vagoneta con TNT', tnt[0], {
    shape: 'boxes', boxes: RAIL13.cartBoxes.map(([q, t]) => Object.assign(box(q), { t })).concat([Object.assign(box([h, 4, h, 16 - h, 14, 16 - h]), { t: tnt[0] })]),
    solid: false, opaque: false, blocksLight: false, sound: 'metal', cartItem: 'tnt', place: () => null,
  });
}

// ---------- Desvío, vía detectora y vía de descarga ----------
// Desvío (cambio de agujas): se pone mirando hacia donde sigue la vía recta; la entrada, detrás. Con energía (o con clic
// derecho, si no está conectado) cambia: la vagoneta que entra se va por el ramal de un lado. Sin energía, recto.
// Vía detectora: da energía (como una placa) mientras tiene una vagoneta encima: a un cable, una lámpara, un pistón, una
// vía impulsora o un desvío de al lado.
// Vía de descarga: la vagoneta cargada que pasa por encima deja su carga al lado de la vía (si no tiene energía: con
// energía no descarga y la deja pasar).
{
  const T = ST12.T, sh = ST12.sh;
  const steel = RAIL13.tiles.rail, wood = [[74, 50, 32], [104, 72, 46]];
  const tieWith = (mark) => T((x, y, a) => (mark(x, y) ? sh(mark(x, y), 0.92 + a.rand() * 0.1) : sh((x + (y >> 2)) % 5 === 0 ? wood[0] : wood[1], 0.9 + a.rand() * 0.14)));
  const shapes = (tiles) => { const o = {}; for (const [k, sp] of Object.entries(TRACK13.DYN)) o[k] = TRACK13.elements(sp, tiles).map(([, b]) => b); return o; };
  const pickFlat = [box([0, 0, 0, 16, 2, 16])], pickSlope = [box([0, 0, 0, 16, 8, 16])];
  const pickFn = (get, x, y, z, id) => (TRACK13.shapeKey(get, x, y, z, id)[0] === 'S' ? pickSlope : pickFlat);
  const canStay = (get, x, y, z) => !!BLOCKS[get(x, y - 1, z)].solid;
  const facing = (c) => (Math.abs(c.look.x) > Math.abs(c.look.z) ? (c.look.x > 0 ? 1 : 3) : (c.look.z > 0 ? 2 : 0));
  const common = { shape: 'boxes', solid: false, opaque: false, blocksLight: false, cullSelf: false, sound: 'metal', pickFn, canStay };

  // Desvío: ids + f + 4 * cambiado.
  {
    const sets = [tieWith((x) => (x >= 6 && x <= 9 ? [220, 220, 220] : null)), tieWith((x) => (x >= 4 && x <= 11 ? [236, 140, 30] : null))]
      .map((tie) => shapes({ tie, rail: steel }));
    const ids = newIds(8);
    for (let on = 0; on < 2; on++) for (let f = 0; f < 4; f++) {
      const bx = sets[on];
      defBlock(ids + f + 4 * on, on ? 'Desvío (cambiado)' : 'Desvío', steel, Object.assign({}, common, {
        boxes: bx['L' + (f & 1)], itemBoxes: sets[1].C0, item: ids, rail: { axis: f & 1, sw: { f, on: !!on } },
        railSwitch: { on: !!on, off: ids + f, onId: ids + f + 4 }, interact: 'switch', switchTo: ids + f + 4 * (1 - on),
        shapeFn: (get, x, y, z, id) => bx[TRACK13.shapeKey(get, x, y, z, id)],
        place: (c) => ids + facing(c),
        rotate: (id) => ids + 4 * on + (f + 1) % 4,
      }));
    }
    RAIL13.switchRail = ids;
  }
  // Vía detectora: ids + axis + 2 * con vagoneta.
  {
    const sets = [tieWith((x, y) => (x >= 5 && x <= 10 && y >= 4 && y <= 11 ? [96, 96, 100] : null)), tieWith((x, y) => (x >= 5 && x <= 10 && y >= 4 && y <= 11 ? [236, 54, 34] : null))]
      .map((tie) => shapes({ tie, rail: steel }));
    const ids = newIds(4);
    for (let on = 0; on < 2; on++) for (let axis = 0; axis < 2; axis++) {
      const bx = sets[on];
      defBlock(ids + axis + 2 * on, on ? 'Vía detectora (con vagoneta)' : 'Vía detectora', steel, Object.assign({}, common, {
        boxes: bx['L' + axis], itemBoxes: sets[1].L0, item: ids, rail: { axis }, light: on ? 3 : 0,
        detectorRail: { on: !!on, off: ids + axis, onId: ids + axis + 2 }, power: { on: !!on, kind: 'detector' },
        shapeFn: (get, x, y, z, id) => bx[TRACK13.shapeKey(get, x, y, z, id)],
        place: (c) => ids + (Math.abs(c.look.x) > Math.abs(c.look.z) ? 1 : 0),
        rotate: () => ids + 2 * on + (1 - axis),
      }));
    }
    RAIL13.detector = ids;
  }
  // Vía de descarga: ids + axis.
  {
    const bx = shapes({ tie: tieWith((x, y) => (x >= 3 && x <= 12 ? (((x + y) >> 1) % 2 ? [230, 190, 40] : [30, 30, 30]) : null)), rail: steel });
    const ids = newIds(2);
    for (let axis = 0; axis < 2; axis++) {
      defBlock(ids + axis, 'Vía de descarga', steel, Object.assign({}, common, {
        boxes: bx['L' + axis], itemBoxes: bx.L0, item: ids, rail: { axis }, unloadRail: true,
        shapeFn: (get, x, y, z, id) => bx[TRACK13.shapeKey(get, x, y, z, id)],
        place: (c) => ids + (Math.abs(c.look.x) > Math.abs(c.look.z) ? 1 : 0),
        rotate: () => ids + (1 - axis),
      }));
    }
    RAIL13.unload = ids;
  }
}

// ---------- Vagoneta de carga ----------
// Lleva hasta 9 bloques (carts.js: CART.bigLoad). Ctrl + clic derecho con un bloque en la mano: lo carga; con otra cosa
// (o llena), descarga el último. Una vía de descarga la vacía entera.
{
  const plank = BLOCKS[B.PLANKS].tex[0];
  RAIL13.bigCart = cube('Vagoneta de carga', plank, {
    shape: 'boxes', boxes: RAIL13.cartBoxes.map(([q, t]) => Object.assign(box(q), { t })).concat([[0, 12, 0, 1, 14, 16], [15, 12, 0, 16, 14, 16], [1, 12, 0, 15, 14, 1], [1, 12, 15, 15, 14, 16]].map((q) => Object.assign(box(q), { t: plank }))),
    solid: false, opaque: false, blocksLight: false, sound: 'metal', cartItem: 'big', place: () => null,
  });
}

// ---------- Locomotora y vagoneta cañón ----------
// Locomotora (carts.js: loco): con motor; tira del tren. Vagoneta cañón (carts.js: cannon): yendo en ella, dispara hacia
// donde miras. Sus cajas (en dieciseisavos; de lado a lado, x; a lo largo, z; el morro de la locomotora, hacia z+).
{
  const T = ST12.T, sh = ST12.sh, wh = RAIL13.cartTiles.wheel;
  const green = T((x, y, a) => sh((x === 0 || x === 15 || y === 0 || y === 15) ? [24, 64, 40] : [40, 104, 64], 0.9 + a.rand() * 0.12));
  const black = T((x, y, a) => sh((y % 6 === 0) ? [70, 70, 74] : [34, 34, 38], 0.9 + a.rand() * 0.12));
  const brass = T((x, y, a) => sh([196, 156, 64], 0.88 + a.rand() * 0.14));
  const red = T((x, y, a) => sh([150, 34, 28], 0.9 + a.rand() * 0.12));
  const lamp = T((x, y, a) => sh([255, 236, 160], 0.95 + a.rand() * 0.05));
  const wheels = [[[0, 0, 2, 1, 4, 6], wh], [[15, 0, 2, 16, 4, 6], wh], [[0, 0, 10, 1, 4, 14], wh], [[15, 0, 10, 16, 4, 14], wh]];
  RAIL13.locoBoxes = [
    [[1, 3, 0, 15, 5, 16], red],                                   // bastidor
    [[1, 5, 0, 15, 15, 6], green], [[0, 15, -1, 16, 16, 7], black], // cabina y techo
    [[3, 5, 6, 13, 12, 16], black], [[2, 6, 7, 14, 11, 8], brass], [[2, 6, 12, 14, 11, 13], brass],   // caldera con aros
    [[6, 12, 12, 10, 19, 15], black], [[5, 18, 11, 11, 19, 16], black], // chimenea
    [[6, 7, 16, 10, 10, 16.5], lamp],                              // farol
    ...wheels,
  ];
  // (El icono: todo el modelo encogido hasta caber en el cubo, para que ninguna caja lea fuera de su textura.)
  const fit = (list) => {
    const lo = [0, 1, 2].map((a) => Math.min(0, ...list.map(([q]) => q[a]))), hi = [0, 1, 2].map((a) => Math.max(16, ...list.map(([q]) => q[a + 3])));
    const k = 16 / Math.max(...[0, 1, 2].map((a) => hi[a] - lo[a])), c = [0, 1, 2].map((a) => (16 - (hi[a] - lo[a]) * k) / 2);
    c[1] = 0;
    return list.map(([q, t]) => Object.assign(box(q.map((v, i) => c[i % 3] + (v - lo[i % 3]) * k)), { t }));
  };
  RAIL13.loco = cube('Locomotora', green, {
    shape: 'boxes', boxes: fit(RAIL13.locoBoxes), solid: false, opaque: false, blocksLight: false, sound: 'metal', cartItem: 'loco', place: () => null,
  });
  // Vagoneta cañón: la vagoneta con una cureña; el tubo se dibuja aparte (carts.js) porque apunta hacia donde miras.
  const bronze = T((x, y, a) => sh([196, 140, 60], 0.88 + a.rand() * 0.14));
  const iron = T((x, y, a) => sh(y < 3 ? [92, 94, 102] : [52, 54, 60], 0.9 + a.rand() * 0.1));
  const wood = BLOCKS[B.PLANKS].tex[0];
  RAIL13.cannonBarrel = [[[-2, -2, -5, 2, 2, 19], iron], [[-3, -3, -6, 3, 3, -3], iron], [[-2.6, -2.6, 2, 2.6, 2.6, 3.5], bronze], [[-2.6, -2.6, 16.5, 2.6, 2.6, 19], bronze], [[-1.2, -1.2, 19, 1.2, 1.2, 19.1], black]];
  RAIL13.cannonBoxes = RAIL13.cartBoxes.concat([[[3, 12, 4, 13, 15, 12], wood]]);
  RAIL13.cannonCart = cube('Vagoneta cañón', iron, {
    shape: 'boxes', boxes: fit(RAIL13.cannonBoxes.concat(RAIL13.cannonBarrel.map(([q, t]) => [[q[0] + 8, q[1] + 18, q[2] + 2, q[3] + 8, q[4] + 18, q[5] + 2], t]))),
    solid: false, opaque: false, blocksLight: false, sound: 'metal', cartItem: 'cannon', place: () => null,
  });
}

// ---------- Ascensor ----------
// La plataforma (lifts.js) sube y baja por un hueco: el objeto «Ascensor» se pone encima de un bloque (de 3 × 3 o de
// 2 × 2). El botón de ascensor se pone en una pared, en cada piso: al pulsarlo llama a la plataforma (la más cercana, a
// menos de 3 bloques) a ese piso.
const LIFT13 = {};
{
  const T = ST12.T, sh = ST12.sh;
  LIFT13.floor = T((x, y, a) => sh((x === 0 || y === 0 || x === 15 || y === 15) ? [70, 72, 78] : (y % 4 === 0 ? [96, 68, 40] : [140, 102, 62]), 0.9 + a.rand() * 0.12));
  LIFT13.frame = T((x, y, a) => sh((x + y) % 6 === 0 ? [120, 122, 128] : [82, 84, 90], 0.9 + a.rand() * 0.1));
  LIFT13.stripe = T((x, y, a) => sh(((x + y) >> 2) % 2 ? [230, 190, 40] : [30, 30, 30], 0.92 + a.rand() * 0.08));
  const icon = [box([0, 12, 0, 16, 16, 16]), Object.assign(box([0, 0, 0, 2, 12, 2]), { t: LIFT13.frame }), Object.assign(box([14, 0, 0, 16, 12, 2]), { t: LIFT13.frame }),
    Object.assign(box([0, 0, 14, 2, 12, 16]), { t: LIFT13.frame }), Object.assign(box([14, 0, 14, 16, 12, 16]), { t: LIFT13.frame })];
  LIFT13.big = cube('Ascensor de plataforma', LIFT13.floor, { shape: 'boxes', boxes: icon, solid: false, opaque: false, blocksLight: false, sound: 'metal', liftItem: 3, place: () => null });
  LIFT13.small = cube('Ascensor de plataforma pequeño', LIFT13.floor, { shape: 'boxes', boxes: icon, solid: false, opaque: false, blocksLight: false, sound: 'metal', liftItem: 2, place: () => null });
  // Botón: una placa en la pared con dos flechas (arriba y abajo). d: el lado de la pared (DIR_XZ).
  const panel = T((x, y, a) => {
    const up = y >= 2 && y <= 6 && Math.abs(x - 7.5) <= (y - 2) * 0.6 + 0.6, dn = y >= 9 && y <= 13 && Math.abs(x - 7.5) <= (13 - y) * 0.6 + 0.6;
    if (up || dn) return sh([250, 200, 60], 0.95 + a.rand() * 0.05);
    return sh(x === 0 || y === 0 || x === 15 || y === 15 ? [60, 62, 68] : [110, 112, 120], 0.9 + a.rand() * 0.1);
  });
  const rotB = (b, d) => { let [x0, y0, z0, x1, y1, z1] = b; for (let i = 0; i < d; i++) [x0, z0, x1, z1] = [16 - z1, x0, 16 - z0, x1]; return [x0, y0, z0, x1, y1, z1]; };
  const base = newIds(4);
  for (let d = 0; d < 4; d++) {
    defBlock(base + d, 'Botón de llamada', panel, {
      shape: 'boxes', boxes: [box(rotB([4, 3, 0, 12, 13, 1.5], d))], solid: false, opaque: false, blocksLight: false, cullSelf: false, flatIcon: true,
      item: base, interact: 'liftCall', liftCall: { wall: d }, sound: 'metal',
      place: (c) => (c.n[1] === 0 ? base + dirIndex(-c.n[0], -c.n[2]) : null),
      canStay: (get, x, y, z, id) => { const [dx, dz] = DIR_XZ[(id - base) & 3]; return !!BLOCKS[get(x + dx, y, z + dz)].opaque; },
      rotate: (id) => base + (((id - base) & 3) + 1) % 4,
    });
  }
  LIFT13.button = base;
}

// ---------- Puertas lógicas ----------
// Un chip plano con una flecha: la salida, delante (hacia donde mirabas al ponerla); da energía solo a la celda de
// delante (Game.powered: power.out), así no se la devuelve a sus entradas. Entradas: a los lados (Y, O, O exclusiva) o
// detrás (NO). Cambia un poco después que sus entradas (Game.updatePower: logicGate): una NO con su salida unida a su
// entrada hace un reloj que parpadea.
const LOGIC13 = {};
{
  const T = ST12.T;
  const FONT = {
    Y: ['101', '101', '010', '010', '010'], O: ['111', '101', '101', '101', '111'], N: ['1001', '1101', '1011', '1001', '1001'], X: ['101', '101', '010', '101', '101'],
  };
  // El dibujo de arriba, sin girar (la flecha hacia arriba de la imagen: el norte): true si el píxel es de la marca.
  const mark = (label) => {
    const m = Array.from({ length: 16 }, () => new Array(16).fill(0));
    // flecha: filas 1 a 4
    for (let y = 1; y <= 4; y++) for (let x = 8 - y; x <= 7 + y; x++) m[y][x] = 2;
    for (let y = 5; y <= 6; y++) for (let x = 7; x <= 8; x++) m[y][x] = 2;
    const glyphs = label.split('').map((ch) => FONT[ch]), width = glyphs.reduce((a, g) => a + g[0].length, 0) + glyphs.length - 1;
    let x0 = Math.floor((16 - width) / 2);
    for (const g of glyphs) { for (let r = 0; r < 5; r++) for (let c = 0; c < g[r].length; c++) if (g[r][c] === '1') m[9 + r][x0 + c] = 1; x0 += g[0].length + 1; }
    return m;
  };
  // Girado f cuartos de vuelta en el sentido de las agujas (el norte pasa a ser el este).
  const at = (m, x, y, f) => { let u = x, v = y; for (let i = 0; i < f; i++) [u, v] = [v, 15 - u]; return m[v][u]; };
  const kinds = [['Y', 'Y', (l, r) => l && r], ['O', 'O', (l, r, b) => l || r || b], ['NO', 'NO', (l, r, b) => !b], ['O exclusiva', 'OX', (l, r) => l !== r]];
  const side = T((x, y, a) => ST12.sh(y < 3 ? [90, 90, 96] : [70, 70, 76], 0.9 + a.rand() * 0.1));
  LOGIC13.items = [];
  kinds.forEach(([name, label, fn], k) => {
    const m = mark(label), base = newIds(8);   // base + f + 4 * encendida
    for (let on = 0; on < 2; on++) for (let f = 0; f < 4; f++) {
      const top = T((x, y, a) => {
        const v = at(m, x, y, f), n = 0.92 + a.rand() * 0.08;
        if (v === 2) return ST12.sh(on ? [255, 60, 40] : [120, 30, 26], n);
        if (v === 1) return ST12.sh(on ? [255, 220, 200] : [215, 215, 220], n);
        if (x === 0 || y === 0 || x === 15 || y === 15) return ST12.sh([60, 60, 66], n);
        return ST12.sh([96, 96, 104], n);
      });
      defBlock(base + f + 4 * on, 'Puerta lógica ' + name, { top, bottom: side, side }, {
        shape: 'boxes', boxes: [box([0, 0, 0, 16, 3, 16])], solid: false, opaque: false, blocksLight: false, cullSelf: false, sound: 'stone',
        item: base, light: on ? 3 : 0, power: { on: !!on, kind: 'logic', out: f },
        logicGate: { f, on: !!on, fn, off: base + f, onId: base + f + 4 },
        place: (c) => base + (Math.abs(c.look.x) > Math.abs(c.look.z) ? (c.look.x > 0 ? 1 : 3) : (c.look.z > 0 ? 2 : 0)),
        rotate: () => base + 4 * on + (f + 1) % 4,
        canStay: (get, x, y, z) => !!BLOCKS[get(x, y - 1, z)].solid,
      });
    }
    LOGIC13.items.push(base);
  });
}

// ---------- Menú ----------
INVENTORY_TABS.push({ name: 'Vías', groups: [
  { name: 'Vías y vagonetas', items: [RAIL13.rail, RAIL13.boost, RAIL13.switchRail, RAIL13.detector, RAIL13.unload, RAIL13.cart, RAIL13.loco, RAIL13.bigCart, RAIL13.tntCart, RAIL13.cannonCart, ...RAIL13.slopes] },
  { name: 'Curvas', items: RAIL13.curves },
  { name: 'Curvas peraltadas', items: RAIL13.banked },
], items: [] });
INVENTORY_TABS[INVENTORY_TABS.length - 1].items = INVENTORY_TABS[INVENTORY_TABS.length - 1].groups.flatMap((g) => g.items);
ST12.add('Energía', 'Pistones', [PISTON13.normal, PISTON13.sticky]);
ST12.add('Energía', 'Puertas lógicas', LOGIC13.items);
ST12.add('Energía', 'Ascensores de plataforma', [LIFT13.big, LIFT13.small, LIFT13.button]);
