'use strict';

// =====================================================================
//  Museo de tus obras: se marcan construcciones con su nombre y se recorren con una cámara que da vueltas alrededor. Tecla O.
//  world.museum: { n: nombre, d: fecha, by: autor, x, y, z: el centro, r: el radio, a: desde qué lado }. Lo guarda el anfitrión; los
//  invitados piden ('ob') y reciben la lista ('obs'). En el recorrido (tour), el jugador «va montado» en la cámara (Game.mounted) y,
//  al acabar, vuelve a donde estaba; mientras, a los demás les sigue llegando su sitio de antes.
// =====================================================================

const MUSEUM = { time: 11, fade: 0.7, max: 60, reach: 140, sizes: [['Pequeña', 6], ['Mediana', 13], ['Grande', 24], ['Enorme', 42]] };

class Museum {
  constructor(game) { this.g = game; this.tour = null; }
  static clean(l) { return Array.isArray(l) ? l.filter((q) => q && typeof q.n === 'string' && [q.x, q.y, q.z, q.r, q.a].every(Number.isFinite)).slice(0, MUSEUM.max).map((q) => ({ n: q.n.slice(0, 40), d: String(q.d || '').slice(0, 20), by: String(q.by || '').slice(0, 30), x: q.x, y: q.y, z: q.z, r: Math.max(3, Math.min(60, q.r)), a: q.a })) : []; }
  get list() { const w = this.g.world; return w.museum || (w.museum = []); }

  // Cambia la lista (el anfitrión) o lo pide.
  change(a, v) {
    const g = this.g;
    if (g.net.isClient) { g.net.queue({ t: 'ob', a, v }); return; }
    if (a === 'add') { const q = Museum.clean([v])[0]; if (q && this.list.length < MUSEUM.max) this.list.push(q); } else if (a === 'del') { const i = this.list.findIndex((q) => q.n === v.n && q.x === v.x && q.z === v.z); if (i >= 0) this.list.splice(i, 1); }
    if (g.net.isHost) g.net.queue({ t: 'obs', l: this.list });
    if (this.isOpen()) this.open();
  }
  remote(ev) { const g = this.g; if (!g.world) return; if (ev.t === 'ob' && g.net.isHost && ev.v && (ev.a === 'add' || ev.a === 'del')) this.change(ev.a, ev.v); else if (ev.t === 'obs' && g.net.isClient) { g.world.museum = Museum.clean(ev.l); if (this.isOpen()) this.open(); } }
  isOpen() { const b = $('museumList'); return !!b && !$('dialog').classList.contains('hidden'); }

  open() {
    const g = this.g;
    if (!g.world || this.tour) return;
    if (g.mounted) { g.toast('Bájate antes de donde vas'); return; }
    // (Lo que se mira, antes de abrir la ventana.)
    const e = g.player.eye, D = g.lastDir || { x: 0, y: 0, z: -1 }, h = raycast(g.world, e, D, MUSEUM.reach);
    if (document.pointerLockElement) document.exitPointerLock();
    const body = g.openDialog('Museo de tus obras'), close = () => { g.closeDialog(); g.lock(); };
    const box = body.appendChild(el('div', 'questBox'));
    box.appendChild(el('b', '', 'Añadir la que estás mirando'));
    if (h) {
      const row = box.appendChild(el('div', 'row')), name = row.appendChild(el('input', 'mc-input')), size = row.appendChild(el('select', 'mc-input'));
      name.id = 'museumName'; name.placeholder = 'Nombre de la obra'; name.maxLength = 40; name.onkeydown = (ev) => ev.stopPropagation();
      MUSEUM.sizes.forEach(([t, r]) => { size.appendChild(el('option', '', t)).value = r; }); size.value = 13; size.id = 'museumSize';
      const b = row.appendChild(el('button', 'mc-btn', 'Añadir')); b.id = 'museumAdd';
      b.onclick = () => {
        const n = name.value.trim(), r = +size.value;
        if (!n) { g.toast('Ponle un nombre'); return; }
        // El centro: un poco más allá de lo que se mira (que es la fachada).
        const L = Math.hypot(D.x, D.z) || 1, k = r * 0.4, x = h.x + 0.5 + D.x / L * k, z = h.z + 0.5 + D.z / L * k;
        this.change('add', { n, d: new Date().toLocaleDateString('es-ES'), by: g.net.myName || '', x: +x.toFixed(1), y: h.y, z: +z.toFixed(1), r, a: +Math.atan2(e.z - z, e.x - x).toFixed(2) });
      };
    } else box.appendChild(el('p', '', 'Cierra esta ventana, mira hacia una construcción y vuelve a abrirla.'));
    const l = body.appendChild(el('div', 'museumList')); l.id = 'museumList';
    if (!this.list.length) l.appendChild(el('p', 'dlgNote', 'Aún no hay ninguna obra.'));
    this.list.forEach((q, i) => {
      const r = l.appendChild(el('div', 'upRow')), t = r.appendChild(el('div', 'upText'));
      t.appendChild(el('b', '', q.n)); t.appendChild(el('p', '', q.d + (q.by ? ' · ' + q.by : '')));
      r.appendChild(el('button', 'mc-btn small', 'Ver')).onclick = () => { close(); this.start([q]); };
      r.appendChild(el('button', 'mc-btn small', 'Quitar')).onclick = () => { if (!g.guestBlocked('build')) this.change('del', this.list[i]); };
    });
    const row = body.appendChild(el('div', 'row'));
    if (this.list.length > 1) row.appendChild(el('button', 'mc-btn', 'Recorrerlas todas')).onclick = () => { close(); this.start(this.list.slice()); };
    row.appendChild(el('button', 'mc-btn', 'Cerrar')).onclick = close;
  }

  start(l) {
    const g = this.g, p = g.player;
    if (!l.length || this.tour || g.mounted || g.boats.busy || g.carts.riding || g.sleigh.on) return false;
    this.tour = { l, i: 0, t: 0, home: { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, pitch: p.pitch, fly: p.flying, view: g.viewMode } };
    g.viewMode = 0; g.breaking = null; g.showCrack(null); document.body.classList.add('museo'); this.caption();
    return true;
  }
  caption() { const q = this.tour.l[this.tour.i], c = $('museumCap'); c.classList.remove('hidden'); c.innerHTML = ''; c.appendChild(el('b', '', q.n)); c.appendChild(el('p', '', [q.by, q.d].filter(Boolean).join(' · '))); c.appendChild(el('i', '', 'Espacio: siguiente · Mayús: salir')); }
  drive(dt, ctl) {
    const T = this.tour, g = this.g, p = g.player, q = T.l[T.i], M = MUSEUM;
    T.t += dt;
    if (ctl.sneak && T.t > 0.3) { this.leave(); return; }
    if ((ctl.jump && T.t > 0.6) || T.t > M.time) { T.t = 0; if (++T.i >= T.l.length) { this.leave(); return; } this.caption(); return; }
    // Media vuelta larga, subiendo un poco y acercándose; si hay algo delante, más arriba.
    const k = T.t / M.time, s = k * k * (3 - 2 * k), a = q.a - 1.1 + s * 2.2, R = q.r * (1.9 - 0.35 * s) + 5, x = q.x + Math.cos(a) * R, z = q.z + Math.sin(a) * R;
    let y = q.y + q.r * (0.45 + 0.35 * s) + 3;
    const lim = (v, m) => Math.max(1, Math.min(m - 1, v)), X = lim(x, g.world.sx), Z = lim(z, g.world.sz);
    for (let i = 0; i < 60 && BLOCKS[g.world.get(Math.floor(X), Math.floor(y), Math.floor(Z))].solid; i++) y++;
    T.y = T.y === undefined || T.t <= dt * 1.5 ? y : T.y + (y - T.y) * Math.min(1, dt * 2);
    const c = [q.x, q.y + q.r * 0.25, q.z], dx = c[0] - X, dy = c[1] - T.y, dz = c[2] - Z;
    p.pos.set(X, T.y - PLAYER_EYE, Z); p.vel.set(0, 0, 0); p.stepOffset = p.sneakOffset = 0; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); p.flying = p.sneaking = p.sprinting = p.inWater = p.inLava = false;
    $('museumFade').style.opacity = Math.max(0, 1 - T.t / M.fade, 1 - (M.time - T.t) / M.fade).toFixed(2);
  }
  leave() {
    const T = this.tour, g = this.g, p = g.player;
    if (!T) return;
    this.tour = null;
    p.pos.set(T.home.x, T.home.y, T.home.z); p.vel.set(0, 0, 0); p.yaw = T.home.yaw; p.pitch = T.home.pitch; p.flying = T.home.fly; g.viewMode = T.home.view;
    if (g.survival.on) { g.survival.safe = true; g.survival.top = p.pos.y; }
    document.body.classList.remove('museo'); $('museumCap').classList.add('hidden'); $('museumFade').style.opacity = 0;
  }
}
