'use strict';

// =====================================================================
//  Oficios de los aldeanos: soldados, granjeros y tenderos. Se reparten con el Cartel de oficio (blocks-v12.js): cada cartel es un
//  puesto (w.jobs: { x, y, z, job, r }), y quien trabaja en él lleva m.post (la celda del cartel) y m.job. Se guarda con la partida.
//  - Dónde trabajan: se mira a qué sitios se llega andando desde el cartel, hasta r bloques, y se eligen los que sirven (pick de cada
//    oficio): puntos de guardia, cultivos o mostradores.
//  - Cuándo: duty(t, m) dice si toca trabajar ('work'), dormir a deshora ('sleep') o nada.
//  - Añadir un oficio: otra entrada en JOBS, su clave en JOB_KEYS y su ropa en JOB_CLOTHES (mobmodels.js).
//  Las horas (t) son partes de día: 0 amanece, 0,5 anochece.
// =====================================================================

const DUSK_BAR = [0.4, 0.62];   // cuándo hay clientes en las tabernas
const JOBS = {
  soldado: {
    name: 'Soldado', many: 'soldados', max: 20, r: 24, barracks: true, brave: true, stay: [10, 25],
    about: 'Hacen guardia y rondas alrededor del cartel, mejor en lo alto de las murallas y junto a las puertas. Si son dos o más, la mitad vela de noche. Duermen en el edificio más cercano al cartel. Ni la lluvia ni las explosiones los mueven.',
    found: (n) => (n ? n + (n === 1 ? ' sitio de guardia' : ' sitios de guardia') : 'Aquí no hay sitio para hacer guardia'),
    duty: (t, m) => (m.night ? (t >= 0.48 || t < 0.04 ? 'work' : t > 0.06 && t < 0.3 ? 'sleep' : null) : t >= 0.02 && t < 0.5 ? 'work' : null),
    pick(V, p, cells) {
      const w = V.world, out = cells.filter((c) => !c.door && w.openSky(c.x, c.y + 1, c.z)), l = out.length >= 4 ? out : cells.filter((c) => !c.door);
      let mx = 0, mz = 0;
      for (const c of l) { mx += c.x / l.length; mz += c.z / l.length; }
      // Mejor lo alto, los bordes con vistas (un desnivel de 3 o más, también detrás de unas almenas) y las puertas.
      const drop = (x, y, z) => { if (x < 1 || z < 1 || x >= w.sx - 1 || z >= w.sz - 1) return false; for (let e = 0; e < 4; e++) if (w.collisionBoxes(x, y - e, z)) return false; return true; };
      for (const c of l) {
        let edge = 0, gate = 0;
        for (const [dx, dz] of DIR_XZ) { if (drop(c.x + dx, c.y, c.z + dz) || (w.collisionBoxes(c.x + dx, c.y, c.z + dz) && !w.collisionBoxes(c.x + dx, c.y + 1, c.z + dz) && drop(c.x + dx * 2, c.y, c.z + dz * 2))) edge = 1; const q = cells.at(c.x + dx, c.y, c.z + dz); if (q && q.door) gate = 1; }
        c.score = Math.max(0, c.y - p.y) * 0.3 + edge * 1.2 + gate * 1.5 + ((c.x * 7 + c.z * 13 + c.y * 5) % 10) * 0.08;
        c.fx = c.x - mx; c.fz = c.z - mz;
      }
      // Los buenos, todos los que quepan; y unos cuantos a ras de suelo para la ronda.
      l.sort((a, b) => b.score - a.score);
      const good = V.spread(l.filter((c) => c.score > 1.5), 20, 3), s = good.concat(V.spread(l.filter((c) => c.score <= 1.5), good.length ? Math.max(3, good.length >> 1) : 16, 5));
      return { spots: s.length >= 3 ? s : V.spread(l, 8, 2), n: s.length };
    },
  },
  granjero: {
    name: 'Granjero', many: 'granjeros', max: 12, r: 24, stay: [6, 12],
    about: 'De día van de un cultivo a otro con la azada: trigo, lavanda, girasoles, calabazas, sandías, bayas, caña y frutales. No los gastan ni los cambian; en survival, con un cofre a 8 bloques o menos del cartel, cosechan los huertos maduros, lo guardan ahí y vuelven a sembrar.',
    found: (n) => (n ? n + (n === 1 ? ' cultivo' : ' cultivos') : 'No hay cultivos a los que se llegue: solo pasearán'),
    duty: (t) => (t >= 0.03 && t < 0.42 ? 'work' : null),
    pick(V, p, cells) {
      const w = V.world, seen = new Set(), l = [];
      for (const c of cells) {
        if (c.door) continue;
        for (const [dx, dz] of [...DIR_XZ, [0, 0]]) if (V.kinds.crop[w.get(c.x + dx, c.y, c.z + dz)]) { seen.add([c.x + dx, c.y, c.z + dz].join()); if (!c.crop && (dx || dz)) { c.crop = true; c.fx = dx; c.fz = dz; l.push(c); } }
      }
      return { spots: V.spread(l, 60, 1.6), n: seen.size };
    },
  },
  tendero: {
    name: 'Tendero', many: 'tenderos', max: 4, r: 8, stay: [1e9, 1e9],
    about: 'De día atienden detrás del mostrador (Mostrador, Encimera o cualquier Mesa cerca del cartel), y los demás vecinos se pasan a comprar.',
    found: (n) => (n ? n + (n === 1 ? ' mostrador' : ' mostradores') : 'No hay mostrador ni mesa cerca: atenderán junto al cartel'),
    duty: (t) => (t >= 0.05 && t < 0.46 ? 'work' : null),
    pick(V, p, cells, is) {
      const w = V.world, desks = new Map();
      for (const c of cells) if (!c.door) for (const [dx, dz] of DIR_XZ) if (V.kinds.desk[w.get(c.x + dx, c.y, c.z + dz)]) { const k = [c.x + dx, c.y, c.z + dz].join(), d = desks.get(k); if (d) d.push(c); else desks.set(k, [c]); }
      // Se atiende desde el lado con menos sitio (la pared detrás); los clientes, enfrente.
      // (habiendo mostrador, las mesas son para los clientes)
      const bars = [...desks.keys()].filter((k) => V.kinds.bar[w.get(...k.split(',').map(Number))]);
      if (bars.length) for (const k of [...desks.keys()]) if (!bars.includes(k)) desks.delete(k);
      const l = [];
      for (const [k, around] of desks) {
        const [x, y, z] = k.split(',').map(Number), side = (c) => ({ x: c.x, y: c.y, z: c.z, fx: x - c.x, fz: z - c.z });
        const free = (c) => { const dx = c.x - x, dz = c.z - z; let n = 0; while (n < 9 && is(x + dx * (n + 1), y, z + dz * (n + 1))) n++; return n; };
        const over = (b) => around.find((c) => c.x - x === x - b.x && c.z - z === z - b.z) || null, s = around.map((c) => [free(c) + (over(c) ? 0 : 20), c]).sort((a, b) => a[0] - b[0]), back = s[0][1], front = over(back);
        l.push(Object.assign(side(back), { front: front && side(front), score: front ? 9 - Math.min(8, free(back)) : 0 }));
      }
      if (l.length) return { spots: V.spread(l.sort((a, b) => b.score - a.score), 8, 1.5), n: desks.size };
      const c = cells.find((q) => !q.door), far = c && cells.find((q) => !q.door && Math.hypot(q.x - c.x, q.z - c.z) > 1.4);
      return { spots: c ? [{ x: c.x, y: c.y, z: c.z, fx: far ? far.x - c.x : 0, fz: far ? far.z - c.z : 1, front: far && { x: far.x, y: far.y, z: far.z, fx: c.x - far.x, fz: c.z - far.z } }] : [], n: 0 };
    },
  },
  herrero: {
    name: 'Herrero', many: 'herreros', max: 4, r: 10, stay: [9, 16],
    about: 'De día golpean el hierro en el yunque, con chispas, y van a la fragua, al horno de leña o a la muela de afilar.',
    found: (n) => (n ? n + (n === 1 ? ' sitio de herrería' : ' sitios de herrería') : 'No hay yunque, fragua, horno ni muela a los que se llegue: solo pasearán'),
    duty: (t) => (t >= 0.04 && t < 0.44 ? 'work' : null),
    pick(V, p, cells) {
      const w = V.world, tools = new Map(), used = new Set(), l = [];
      for (const c of cells) if (!c.door) for (const [dx, dz] of DIR_XZ) { const kind = V.kinds.forge[w.get(c.x + dx, c.y, c.z + dz)]; if (!kind) continue; const k = [c.x + dx, c.y, c.z + dz].join(), t = tools.get(k) || { kind, l: [] }; t.l.push({ x: c.x, y: c.y, z: c.z, fx: dx, fz: dz }); tools.set(k, t); }
      for (const { kind, l: around } of [...tools.values()].sort((a, b) => a.kind - b.kind)) { const s = around.find((q) => !used.has(Jobs.key(q))); if (s) { used.add(Jobs.key(s)); l.push(Object.assign(s, { w: kind, score: kind === 1 ? 1 : 0 })); } }
      return { spots: l, n: tools.size };
    },
  },
  tabernero: {
    name: 'Tabernero', many: 'taberneros', max: 4, r: 12, stay: [14, 28],
    about: 'Abren por la tarde y cierran de noche. Atienden detrás del mostrador o del tonel con grifo. Al caer la tarde vienen vecinos a sentarse, beber y charlar: pon mesas y asientos.',
    found: (n, W) => (n ? n + (n === 1 ? ' mostrador' : ' mostradores') : 'No hay mostrador: atenderán junto al cartel') + ' · ' + (W.seats.length ? W.seats.length + (W.seats.length === 1 ? ' asiento' : ' asientos') + ' para los clientes' : 'no hay asientos, así que no vendrá nadie'),
    duty: (t) => (t >= 0.3 && t < 0.64 ? 'work' : t >= 0.02 && t < 0.2 ? 'sleep' : null),
    pick(V, p, cells, is) {
      const w = V.world, r = JOBS.tendero.pick(V, p, cells, is), seats = new Map();
      for (const c of cells) if (!c.door) for (const [dx, dz] of DIR_XZ) for (const e of [0, 1]) if (SEAT[w.get(c.x + dx, c.y + e, c.z + dz)]) seats.set([c.x + dx, c.y + e, c.z + dz].join(), { x: c.x + dx, y: c.y + e, z: c.z + dz });
      return { ...r, seats: [...seats.values()] };
    },
  },
};

// ---------- Los puestos ----------
const Jobs = {
  R: [6, 60],
  key(p) { return p.x + ',' + p.y + ',' + p.z; },
  at(w, x, y, z) { return (w.jobs || []).find((p) => p.x === x && p.y === y && p.z === z) || null; },
  workers(g, p) { const k = this.key(p); return g.mobs.list.filter((m) => m.type === 'villager' && m.post === k); },
  give(g, m, p) {
    const V = g.villagers;
    V.attach(); V.stop(m); m.spot = null; m.work = 0; m.act = null;
    m.post = p ? this.key(p) : null; m.job = p ? p.job : null;
    // Los soldados se mudan al cuartel: lo que haya más cerca del cartel.
    if (p && JOBS[p.job].barracks) { m.home = { x: p.x + 0.5, z: p.z + 0.5 }; if (!m.fija) { m.casa = null; m.bad = null; m.noHouse = 0; } }
    V.jobT = 0; Towns.wait = 0;
  },
  // Quién se puede apuntar al puesto p: los sin oficio del mismo pueblo (si no hay pueblo, los de cerca), del más cercano al más lejano.
  idle(g, p) {
    const l = g.world.villages, t = Towns.at(l, p.x + 0.5, p.z + 0.5), k = t && Towns.key(t), d = (m) => Math.hypot((m.home || m.pos).x - p.x, (m.home || m.pos).z - p.z);
    return g.mobs.list.filter((m) => { if (m.type !== 'villager' || m.post) return false; const h = m.home || m.pos, v = Towns.at(l, h.x, h.z); return k ? !!v && Towns.key(v) === k : !v && d(m) < 60; }).sort((a, b) => d(a) - d(b));
  },
  // Deja el puesto con n trabajadores: apunta a los que falten (y si no hay bastantes, llegan nuevos) o despide a los que sobren.
  staff(g, p, n) {
    const now = this.workers(g, p), r = { joined: 0, born: 0, left: 0 };
    for (const m of now) if (m.job !== p.job) this.give(g, m, p);
    while (now.length > n) { this.give(g, now.pop(), null); r.left++; }
    const idle = this.idle(g, p).slice(0, n - now.length);
    for (const m of idle) { this.give(g, m, p); r.joined++; }
    // Los nuevos aparecen junto al cartel, donde se llega andando desde él (no al otro lado de un muro).
    const free = [], F = new PathFinder(g.world);
    F.find({ x: p.x + 0.5, y: p.y, z: p.z + 0.5 }, (x, y, z, n) => { if (!n.st.door) free.push([x + 0.5, y + n.st.h + 0.01, z + 0.5]); return free.length >= 40; }, () => {}, { nodes: 200 });
    while (F.queue.length) F.update(20);
    for (let i = now.length + r.joined; i < n && free.length; i++, r.born++) { const m = g.mobs.add('villager', ...free[(r.born * 3) % free.length]); m.home = { x: p.x + 0.5, z: p.z + 0.5 }; this.give(g, m, p); }
    return r;
  },
  // Cartel quitado: sus trabajadores se quedan sin oficio.
  drop(g, x, y, z) { const p = this.at(g.world, x, y, z); if (!p) return; for (const m of this.workers(g, p)) this.give(g, m, null); g.world.jobs = g.world.jobs.filter((q) => q !== p); },

  // La ventana del cartel.
  open(g, x, y, z) {
    if (g.net.isClient) { g.toast('Solo el anfitrión puede repartir oficios'); return; }
    if (CONFIG.mobs.villageLife === false) { g.toast('Los aldeanos no hacen vida de pueblo (Opciones → Vida)'); return; }
    const w = g.world, V = g.villagers, old = this.at(w, x, y, z), p = old ? { ...old } : { x, y, z, job: 'soldado', r: JOBS.soldado.r }, had = old ? this.workers(g, old).length : 0;
    V.attach(); g.mouse[2] = false; document.exitPointerLock();
    const body = g.openDialog('Cartel de oficio'), line = (t) => { const r = body.appendChild(el('label', 'optRow')); r.appendChild(el('span', '', t)); return r; };
    const job = line('Oficio').appendChild(el('select', 'mc-input'));
    for (const k of JOB_KEYS) job.appendChild(el('option', '', JOBS[k].name)).value = k;
    job.value = p.job;
    const slider = (t, min, max, v, step) => { const r = line(t), i = r.appendChild(el('input')), o = r.appendChild(el('span', 'optVal')); i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = v; return { i, o }; };
    const n = slider('Cuántos', 0, JOBS[p.job].max, old ? had : 2, 1), rad = slider('Hasta cuántos bloques del cartel', this.R[0], this.R[1], p.r, 2);
    const who = body.appendChild(el('p', 'dlgText')), see = body.appendChild(el('p', 'dlgNote')), about = body.appendChild(el('p', 'dlgNote'));
    let turn = 0;
    const show = () => {
      n.o.textContent = n.i.value; rad.o.textContent = rad.i.value;
      const J = JOBS[p.job], want = +n.i.value, more = want - had, idle = more > 0 ? Math.min(more, this.idle(g, p).length) : 0, born = Math.max(0, more - idle), t = [];
      if (more < 0) t.push(-more === 1 ? 'uno se queda sin oficio' : -more + ' se quedan sin oficio');
      if (idle) t.push(idle === 1 ? 'se apunta 1 vecino sin oficio' : 'se apuntan ' + idle + ' vecinos sin oficio');
      if (born) t.push(born === 1 ? 'llega 1 nuevo' : 'llegan ' + born + ' nuevos');
      who.textContent = want + ' ' + (want === 1 ? J.name.toLowerCase() : J.many) + (t.length ? ': ' + t.join(' y ') : '');
      about.textContent = J.about;
    };
    // Lo que hay para trabajar, mirado poco a poco con la ventana abierta.
    const look = () => {
      const my = ++turn, F = new PathFinder(w);
      see.textContent = 'Mirando los alrededores…'; p.job = job.value; p.r = +rad.i.value;
      V.survey(p, (W) => { see.textContent = JOBS[p.job].found(W.n, W); }, F);
      const step = () => { if (my !== turn || !see.isConnected || $('dialog').classList.contains('hidden') || !F.queue.length) return; F.update(6); requestAnimationFrame(step); };
      requestAnimationFrame(step);
    };
    n.i.oninput = show; rad.i.oninput = () => { show(); look(); };
    job.onchange = () => { p.job = job.value; const J = JOBS[p.job]; rad.i.value = J.r; n.i.max = J.max; if (+n.i.value > J.max) n.i.value = J.max; show(); look(); };
    show(); look();
    const row = body.appendChild(el('div', 'row')), close = () => { turn++; g.closeDialog(); g.lock(); };
    row.appendChild(el('button', 'mc-btn', 'Hecho')).onclick = () => {
      close();
      if (!BLOCKS[w.get(x, y, z)].jobSign) return;
      p.job = job.value; p.r = +rad.i.value;
      w.jobs = (w.jobs || []).filter((q) => q !== old); w.jobs.push(p);
      V.work.delete(this.key(p));
      const r = this.staff(g, p, +n.i.value), c = this.workers(g, p).length;
      g.toast((c === 1 ? '1 ' + JOBS[p.job].name.toLowerCase() : c + ' ' + JOBS[p.job].many) + (r.born ? ' (' + r.born + (r.born === 1 ? ' nuevo)' : ' nuevos)') : ''));
    };
    row.appendChild(el('button', 'mc-btn', 'Cancelar')).onclick = close;
  },

  // En la ficha de un aldeano: elegir entre los puestos de cerca.
  row(g, m, body) {
    const r = body.appendChild(el('label', 'optRow')), P = g.player.pos, h = m.home || m.pos;
    r.appendChild(el('span', '', 'Oficio'));
    const s = r.appendChild(el('select', 'mc-input')), l = (g.world.jobs || []).filter((p) => this.key(p) === m.post || Math.hypot(p.x - h.x, p.z - h.z) < 120);
    s.appendChild(el('option', '', l.length ? 'Sin oficio' : 'Sin oficio (pon un Cartel de oficio)')).value = '';
    for (const p of l) s.appendChild(el('option', '', JOBS[p.job].name + ' (cartel a ' + Math.round(Math.hypot(p.x - P.x, p.z - P.z)) + ' bloques)')).value = this.key(p);
    s.value = m.post || '';
    s.onchange = () => { this.give(g, m, l.find((p) => this.key(p) === s.value) || null); g.openVillager(m); };
  },
};

// Un martillazo de m en el yunque: chispas y golpe (lo llama la animación, también en los invitados).
Jobs.strike = function (g, m) {
  const P = g.player.pos, d = Math.hypot(m.pos.x - P.x, m.pos.y - P.y, m.pos.z - P.z);
  if (d > 24) return;
  Sound.clang((1 - d / 24) ** 2);
  if (!CONFIG.graphics.particles) return;
  const R = Math.random, uv = Particles.wholeTile(T_SPARK), x = m.pos.x - Math.sin(m.yaw) * 0.85, z = m.pos.z - Math.cos(m.yaw) * 0.85;
  for (let i = 0; i < 9; i++) { const a = R() * Math.PI * 2, s = 0.6 + R() * 1.8; g.particles.spawn({ x, y: m.pos.y + 1.02, z, vx: Math.cos(a) * s, vy: 0.8 + R() * 2, vz: Math.sin(a) * s, life: 0.25 + R() * 0.4, size: 0.07 + R() * 0.05, grav: 9, uv, r: 1, g: 0.75 + R() * 0.2, b: 0.35, kind: 2 }); }
};

// ---------- El trabajo ----------
Object.assign(Villagers.prototype, {
  // Qué bloques son cultivos y cuáles mostradores.
  learn() {
    if (this.kinds && this.kinds.n === BLOCKS.length) return;
    const forge = new Uint8Array(MAX_BLOCK_IDS), bar = new Uint8Array(MAX_BLOCK_IDS), crop = new Uint8Array(MAX_BLOCK_IDS), desk = new Uint8Array(MAX_BLOCK_IDS);
    BLOCKS.forEach((d, i) => {
      if (!d || !d.name) return;
      if (/^(Trigo|Lavanda|Girasol( gigante)?|Mata de lavanda|Calabaza|Sandía|Arbusto de bayas|Caña de azúcar|Olivo|Limonero|Naranjo|Granado)$/.test(d.name) || d.farm) crop[i] = 1;
      if (/^(Mostrador|Encimera|Mesa )/.test(d.name) && d.name !== 'Mesa de trabajo') desk[i] = 1;
      if (/^(Mostrador|Encimera|Tonel con grifo)/.test(d.name)) desk[i] = bar[i] = 1;
      if (d.name === 'Yunque') forge[i] = 1; else if (/^(Fragua|Horno|Muela de afilar)/.test(d.name)) forge[i] = 2;
    });
    this.kinds = { n: BLOCKS.length, crop, desk, bar, forge };
  },
  // De una lista ordenada, los primeros que quedan separados entre sí.
  spread(l, max, gap) { const out = []; for (const c of l) { if (out.length >= max) break; if (out.every((o) => Math.hypot(o.x - c.x, (o.y - c.y) * 2, o.z - c.z) >= gap)) out.push(c); } return out; },

  // Mira a qué sitios se llega desde el cartel p y elige dónde trabajar: done({ spots, n }).
  survey(p, done, F) {
    this.learn();
    const cells = [], by = new Map(), k = (x, y, z) => x + ',' + y + ',' + z;
    cells.at = (x, y, z) => by.get(k(x, y, z));
    return F.find({ x: p.x + 0.5, y: p.y, z: p.z + 0.5 }, (x, y, z, n) => { const c = { x, y, z, door: n.st.door }; cells.push(c); by.set(k(x, y, z), c); return false; },
      () => done(JOBS[p.job].pick(this, p, cells, (x, y, z) => by.has(k(x, y, z)))), { nodes: 6000, accept: (x, y, z) => Math.hypot(x - p.x, z - p.z) <= p.r && Math.abs(y - p.y) <= 24 });
  },

  // Cada segundo: quién sigue teniendo puesto y a qué turno va; y los alrededores de cada puesto con gente cerca se vuelven a mirar.
  jobsTick(dt) {
    if (this.scoutW !== this.world) { this.scoutW = this.world; this.scout = new PathFinder(this.world); this.jobT = 0; }
    this.scout.update(1);
    if ((this.jobT -= dt) > 0) return;
    this.jobT = 1;
    const g = this.g, posts = new Map((this.world.jobs || []).map((p) => [Jobs.key(p), { p, l: [] }]));
    for (const m of g.mobs.list) if (m.post) { const q = posts.get(m.post); if (q) { m.job = q.p.job; q.l.push(m); } else Jobs.give(g, m, null); }
    for (const [k, { p, l }] of posts) {
      l.forEach((m, i) => { m.turn = i; m.night = i % 2 === 1; });
      if (!l.some((m) => !m.away)) continue;
      let W = this.work.get(k);
      if (!W) this.work.set(k, (W = { spots: null, n: 0, next: 0, busy: false }));
      if (W.busy || W.next > this.time) continue;
      W.busy = true; W.p = p;
      this.survey(p, (r) => { W.spots = r.spots; W.n = r.n; W.seats = r.seats || []; W.busy = false; W.next = this.time + 60; }, this.scout);
    }
  },
  duty(m, E) { return m.post && JOBS[m.job] ? JOBS[m.job].duty(E.t, m) : null; },
  // ¿Sigue en su puesto aunque llueva? (Los soldados, siempre; los demás, bajo techo.)
  steady(m, E) { return (m.act === 'taberna' && !!m.perch && this.covered(m)) || this.duty(m, E) === 'work' && (JOBS[m.job].brave || (m.work > 0 && this.covered(m))); },
  // Un sitio de trabajo libre para m: el suyo de siempre si hay que quedarse; si no, uno de los más cercanos.
  spotFor(m, W) {
    const J = JOBS[m.job], taken = new Set(this.g.mobs.list.filter((o) => o !== m && o.post === m.post && o.spot).map((o) => Jobs.key(o.spot))), l = W.spots.filter((s) => !taken.has(Jobs.key(s)) && !(m.badSpots && m.badSpots.has(Jobs.key(s))));
    if (!l.length) return null;
    if (J.stay[0] > 1e6) return l[0];
    const near = l.map((s) => [Math.hypot(s.x - m.pos.x, (s.y - m.pos.y) * 1.5, s.z - m.pos.z), s]).sort((a, b) => a[0] - b[0]).filter((q) => q[0] > 1).slice(0, J.brave ? 12 : 5);
    // (de tres al azar entre los de cerca, el mejor: así suben a las murallas)
    const any = () => near[Math.random() * near.length | 0][1];
    return near.length ? [any(), any(), any()].reduce((a, b) => ((b.score || 0) > (a.score || 0) ? b : a)) : l[0];
  },
  turnTo(m, dx, dz, dt) { const want = Math.atan2(-dx, -dz); m.yaw += Math.atan2(Math.sin(want - m.yaw), Math.cos(want - m.yaw)) * Math.min(1, dt * 5); },
  // Trabaja: va a un sitio, se queda un rato, y a otro.
  labour(m, dt, E) {
    const J = JOBS[m.job], W = this.work && this.work.get(m.post);
    m.work = 0;
    if (!W || !W.spots) { m.hold = true; return 1; }
    if (!W.spots.length) return Villagers.acts.find((a) => a.name === 'paseo').run(this, m, dt, E);
    // Un soldado no huye: se planta y mira hacia el ruido.
    if (J.brave && m.fear > 0 && m.from) { m.hold = true; this.turnTo(m, m.from.x - m.pos.x, m.from.z - m.pos.z, dt); return 1; }
    if (m.pause > 0) { m.pause -= dt; m.hold = true; return 1; }
    if (!m.spot) { m.spot = this.spotFor(m, W); m.stay = J.stay[0] + Math.random() * (J.stay[1] - J.stay[0]); if (!m.spot) { m.badSpots = null; m.pause = 5; return 1; } }
    const s = m.spot, r = this.go(m, { x: s.x, y: s.y, z: s.z }, 'puesto' + Jobs.key(s));
    if (r === 'fail') { (m.badSpots = m.badSpots || new Set()).add(Jobs.key(s)); m.spot = null; m.pause = 1.5; this.stop(m); return 1; }
    if (r !== 'here') return J.brave ? 1.05 : 1.15;
    m.hold = true; m.work = s.w || 1; this.turnTo(m, s.fx, s.fz, dt);
    if ((m.stay -= dt) <= 0) { m.spot = null; m.work = 0; }
    return 1;
  },
  // ---------- La taberna ----------
  // La taberna abierta a la que va m esta tarde (cada tarde van unos), o null.
  tavern(m, E) {
    if (E.t < DUSK_BAR[0] || E.t > DUSK_BAR[1] - ((m.uid * 0.29) % 1) * 0.06 || m.noBar > this.time || (m.uid * 0.37 + (this.g.time.day || 0) * 0.43) % 1 > 0.65) return null;
    if (m.act === 'taberna' && m.bar && this.work.get(m.bar) && this.barOpen(m.bar)) return this.work.get(m.bar);
    let best = null, bd = 60;
    for (const [k, W] of this.work) { if (!W.p || W.p.job !== 'tabernero' || !W.seats || !W.seats.length) continue; const d = Math.hypot(W.p.x - m.home.x, W.p.z - m.home.z); if (d < bd && this.barOpen(k)) { bd = d; best = W; m.bar = k; } }
    return best;
  },
  // (abierta: con el tabernero en faena por allí, aunque esté cambiando de sitio tras la barra o le pille ahí la lluvia)
  barOpen(k) { const W = this.work.get(k); return !!W && !!W.p && this.g.mobs.list.some((o) => o.post === k && /^(trabajo|lluvia|cielo)$/.test(o.act) && Math.hypot(o.pos.x - W.p.x, o.pos.z - W.p.z) < W.p.r + 3); },
  // Va, se sienta, bebe y charla con los de al lado.
  drinkUp(m, W) {
    if (!m.chair) { m.chair = this.pickSeat(m, W.seats); if (!m.chair) { m.noBar = this.time + 40; return; } }
    const r = this.go(m, m.chair.front, 'taberna' + Jobs.key(m.chair));
    if (r === 'fail') { m.chair = null; m.noBar = this.time + 40; this.stop(m); return; }
    if (r !== 'here') return;
    if (!m.perch) this.sit(m);
    m.drink = true;
    m.talk = Math.sin(this.time * 0.35 + m.uid) > 0 && this.g.mobs.list.some((o) => o !== m && o.act === 'taberna' && o.perch && Math.hypot(o.pos.x - m.pos.x, o.pos.z - m.pos.z) < 3.2);
  },
  // Una tienda abierta cerca de m, para pasarse: la celda del cliente, o null.
  shopNear(m) {
    const l = [];
    for (const o of this.g.mobs.list) if (o.job === 'tendero' && o.work === 1 && o.spot && o.spot.front && Math.hypot(o.spot.x - m.home.x, o.spot.z - m.home.z) < 40 && !this.g.mobs.list.some((q) => q !== m && q.act === 'paseo' && q.counter && Jobs.key(q.counter) === Jobs.key(o.spot.front))) l.push(o.spot.front);   // (de uno en uno)
    return l.length ? l[Math.random() * l.length | 0] : null;
  },
});
{
  const i = Villagers.acts.findIndex((a) => a.name === 'casa');
  Villagers.acts.splice(i, 0,
    { name: 'trabajo', when: (V, m, E) => V.duty(m, E) === 'work', run: (V, m, dt, E) => V.labour(m, dt, E) },
    { name: 'siesta', when: (V, m, E) => V.duty(m, E) === 'sleep', run(V, m) { V.sleep(m); return 1.1; } },
    { name: 'taberna', when: (V, m, E) => !V.duty(m, E) && !!V.tavern(m, E), run(V, m, dt, E) { V.drinkUp(m, V.tavern(m, E)); return 1.1; } });   // (el turno de noche)
}
