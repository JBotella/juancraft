'use strict';

// =====================================================================
//  Minijuegos: carreras por balizas, captura la bandera y batalla de castillos.
//  - Carrera: world.race, las balizas [x, y, z] por el orden en que se han puesto. Clic derecho en una: la ventana de la carrera. Corren todos los
//    que estén cerca de la primera; cada uno se cronometra en su ordenador y manda su marca ('gr'). world.records: las mejores.
//  - Captura y batalla: un estandarte rojo y uno azul (TEAM_BLOCKS). Lo lleva todo el anfitrión (match) y manda cómo va ('gm').
//    Captura: tocar el estandarte rival y volver al tuyo; si un rival te toca, lo pierdes. Batalla: gana quien derribe el del otro.
// =====================================================================

const GAMES = { near: 40, gate: 4.5, goal: 3, touch: 1.7, reach: 2.4, safe: 2, records: 5 };
const TEAMS = [{ name: 'rojo', color: 0xd83a30, css: '#ff8a80' }, { name: 'azul', color: 0x3a6ad8, css: '#8ab4ff' }];

class Minigames {
  constructor(game) { this.g = game; this.run = null; this.match = null; this.seen = null; this.meshes = []; this.t = 0; }
  reset() {
    this.run = this.match = this.seen = null; this.drop(); this.hud('');
    const w = this.g.world, D = w.data;
    // (Las banderas no se guardan aparte: están en el mundo.)
    this.flags = [null, null];
    SURV12.teams.forEach((id, k) => { const i = D.indexOf(id); if (i >= 0) this.flags[k] = i; });
    if (w.race) w.race = w.race.filter((q) => w.get(...q) === SURV12.gate);
  }
  static cleanRace(l) { return Array.isArray(l) ? l.filter((q) => Array.isArray(q) && q.length === 3 && q.every(Number.isInteger)).slice(0, 60) : []; }
  static cleanRecords(l) { return Array.isArray(l) ? l.filter((q) => q && typeof q.who === 'string' && q.s > 0 && typeof q.how === 'string').slice(0, 40).map((q) => ({ who: q.who.slice(0, 30), s: q.s, how: q.how.slice(0, 20), laps: q.laps | 0 || 1 })) : []; }
  at(i) { const w = this.g.world; return [i % w.sx, Math.floor(i / (w.sx * w.sz)), Math.floor(i / w.sx) % w.sz]; }

  // Ha cambiado la celda i (Game.setBlock).
  touch(i, old, id) {
    if (old === id) return;
    const w = this.g.world, a = SURV12.teams.indexOf(old), b = SURV12.teams.indexOf(id);
    if (b >= 0) this.flags[b] = i;
    if (a >= 0 && this.flags[a] === i) { if (this.match && !this.g.net.isClient) this.fallen = a; const D = w.data, k = D.indexOf(old); this.flags[a] = k >= 0 ? k : null; }
    if (old !== SURV12.gate && id !== SURV12.gate) return;
    const q = this.at(i), l = w.race || (w.race = []);
    if (old === SURV12.gate) { const k = l.findIndex((o) => o.join() === q.join()); if (k >= 0) l.splice(k, 1); w.records = []; }
    if (id === SURV12.gate && !l.some((o) => o.join() === q.join())) { l.push(q); w.records = []; if (this.g.playing && !this.g.net.applying) this.g.toast('Baliza ' + l.length + (l.length < 3 ? '. Pon las demás por donde quieras que pase la carrera' : '. Clic derecho en una para correr')); }
  }

  click() {
    const g = this.g, h = g.target;
    if (!h || g.player.sneaking || g.targetMob || g.targetCart || g.targetLift || (g.survival.on && g.survival.dead) || g.mouseTimer > 0) return false;
    if (h.id === SURV12.gate) { this.raceDialog(); return true; }
    if (SURV12.teams.includes(h.id)) { this.flagDialog(); return true; }
    return false;
  }
  window(title) { const g = this.g; g.mouse[2] = false; if (document.pointerLockElement) document.exitPointerLock(); return g.openDialog(title); }
  close() { this.g.closeDialog(); this.g.lock(); }
  static clock(s) { return Math.floor(s / 60) + ':' + (s % 60).toFixed(1).padStart(4, '0').replace('.', ','); }

  // ---------- Carreras ----------
  raceDialog() {
    const g = this.g, w = g.world, l = w.race || [], body = this.window('Carrera'), rec = (w.records || []).slice().sort((a, b) => a.laps - b.laps || a.s - b.s);
    body.appendChild(el('p', 'dlgText', l.length < 2 ? 'Hacen falta al menos dos balizas.' : l.length + ' balizas, por el orden en que se pusieron. Vale ir a pie, a caballo, en ala delta... Corren todos los que estén cerca de la primera.'));
    if (rec.length) { const b = body.appendChild(el('div', 'questBox')); b.appendChild(el('div', 'guideTop', 'Mejores marcas')); rec.forEach((q) => b.appendChild(el('p', '', Minigames.clock(q.s) + ' · ' + q.who + ' · ' + q.how + (q.laps > 1 ? ' · ' + q.laps + ' vueltas' : '')))); }
    const row = body.appendChild(el('div', 'row')), s = row.appendChild(el('select', 'mc-input')); s.id = 'raceLaps';
    for (const n of [1, 2, 3, 5]) s.appendChild(el('option', '', n === 1 ? 'Una vuelta' : n + ' vueltas')).value = n;
    const b = row.appendChild(el('button', 'mc-btn', 'Empezar')); b.id = 'raceGo'; b.disabled = l.length < 2; b.onclick = () => { const n = +s.value; this.close(); this.ask({ a: 'race', n }); };
    if (this.run) row.appendChild(el('button', 'mc-btn', 'Abandonar')).onclick = () => { this.close(); this.end(); };
    row.appendChild(el('button', 'mc-btn', 'Cerrar')).onclick = () => this.close();
  }
  ask(ev) { const g = this.g; if (g.net.isClient) g.net.queue(Object.assign({ t: 'gq' }, ev)); else this.act(ev); }
  // El anfitrión empieza algo.
  act(ev) {
    const g = this.g, w = g.world, tell = (o) => { if (g.net.isHost) g.net.queue(Object.assign({ t: 'gm' }, o)); this.apply(o); };
    if (ev.a === 'race') { const l = w.race || [], n = [1, 2, 3, 5].includes(ev.n) ? ev.n : 1; if (l.length < 2) return; tell({ a: 'race', l, n }); }
    if (ev.a === 'stop') { if (this.match) this.finish(-1); }
    if (ev.a === 'capture' || ev.a === 'battle') {
      if (this.match) { this.say('Ya hay una partida en marcha'); return; }
      if (this.flags.some((i) => i === null)) { this.say('Faltan los dos estandartes: el rojo y el azul'); return; }
      const ids = [g.net.id || 0, ...[...g.net.avatars].filter(([, a]) => a.seen).map(([id]) => id)];
      if (ids.length < 2) { this.say('Hacen falta al menos dos jugadores'); return; }
      const team = {}; ids.forEach((id, i) => { team[id] = i % 2; });
      this.match = { mode: ev.a, team, score: [0, 0], carry: [null, null], safe: 0, flags: this.flags.slice(), t: 0 }; this.fallen = null;
      this.share(ev.a === 'capture' ? '¡Captura la bandera! Toca el estandarte rival y llévalo al tuyo. Gana quien llegue a ' + GAMES.goal : '¡Batalla de castillos! Gana quien derribe el estandarte del otro');
    }
  }
  say(t) { const g = this.g; if (g.net.isHost) g.net.queue({ t: 'gm', a: 'say', s: t }); g.toast(t); }

  startRace(l, n) {
    const g = this.g, q = l[0], p = g.player.pos;
    if (Math.hypot(p.x - q[0], p.z - q[2]) > GAMES.near) return;
    this.run = { l, n, i: 0, lap: 0, t: -3, mark: 4, how: {}, world: g.world };
    Towns.beam(g, { x: q[0], y: q[1], z: q[2] }, 900);
  }
  end() { if (!this.run) return; this.run = null; Towns.hide(this.g); this.hud(''); }
  race(dt) {
    const r = this.run, g = this.g, p = g.player.pos;
    if (r.world !== g.world) { this.run = null; this.hud(''); return; }
    r.t += dt;
    if (r.t < 0) { const k = Math.ceil(-r.t); if (k !== r.mark) { r.mark = k; Sound.click(); } this.hud('Salida en ' + k); return; }
    if (r.mark) { r.mark = 0; Sound.pop(); g.toast('¡Ya!'); }
    const how = g.horses.on ? 'a caballo' : g.glider.on ? 'en ala delta' : g.balloons.busy ? 'en globo' : g.zips.on ? 'en tirolina' : g.boats.busy ? 'en barca' : g.carts.riding ? 'en vagoneta' : g.player.flying || g.sleigh.on ? 'volando' : 'a pie';
    r.how[how] = (r.how[how] || 0) + dt;
    const q = r.l[r.i], gap = Math.hypot(p.x - q[0] - 0.5, p.z - q[2] - 0.5), total = r.l.length * r.n;
    this.hud(Minigames.clock(r.t) + ' · baliza ' + (r.lap * r.l.length + r.i + 1) + ' de ' + total + ' · a ' + Math.round(gap) + ' m');
    if (gap > GAMES.gate || Math.abs(p.y - q[1]) > 9) return;
    if (++r.i >= r.l.length) { r.i = 0; r.lap++; }
    if (r.lap >= r.n) {
      const s = +r.t.toFixed(1), h = Object.keys(r.how).sort((a, b) => r.how[b] - r.how[a])[0], ev = { a: 'mark', s, how: h, laps: r.n };
      this.end(); Sound.pop(); g.toast('¡Meta! ' + Minigames.clock(s) + ' ' + h); g.prog.count('carreras');
      if (g.net.isClient) g.net.queue(Object.assign({ t: 'gr' }, ev)); else this.record(g.net.myName || 'Tú', ev);
      return;
    }
    Sound.click(); const o = r.l[r.i]; Towns.beam(g, { x: o[0], y: o[1], z: o[2] }, 900);
  }
  record(who, ev) {
    const g = this.g, w = g.world, q = Minigames.cleanRecords([{ who, s: ev.s, how: ev.how, laps: ev.laps }])[0];
    if (!q) return;
    const l = [...(w.records || []), q].sort((a, b) => a.s - b.s), out = [];
    for (const o of l) if (out.filter((z) => z.laps === o.laps).length < GAMES.records) out.push(o);
    w.records = out;
    if (g.net.isHost) { g.net.queue({ t: 'gm', a: 'rec', l: out, s: who + ' ha llegado: ' + Minigames.clock(q.s) + ' ' + q.how }); if (who !== g.net.myName) g.toast(who + ' ha llegado: ' + Minigames.clock(q.s) + ' ' + q.how); }
  }

  // ---------- Banderas ----------
  flagDialog() {
    const body = this.window('Juegos de equipos'), M = this.seen || this.match, both = this.flags.every((i) => i !== null);
    body.appendChild(el('p', 'dlgText', both ? 'Los jugadores se reparten entre el equipo rojo y el azul.' : 'Pon los dos estandartes, el rojo y el azul, cada uno en su base.'));
    const row = body.appendChild(el('div', 'row')), b = (id, t, a, off) => { const q = row.appendChild(el('button', 'mc-btn', t)); q.id = id; q.disabled = !!off; q.onclick = () => { this.close(); this.ask({ a }); }; };
    b('flagGo', 'Captura la bandera', 'capture', !both || M); b('battleGo', 'Batalla de castillos', 'battle', !both || M);
    if (M) b('flagStop', 'Terminar la partida', 'stop');
    row.appendChild(el('button', 'mc-btn', 'Cerrar')).onclick = () => this.close();
    body.appendChild(el('p', 'dlgNote', 'Captura: toca el estandarte rival y vuelve al tuyo; si un rival te toca, lo pierdes. Batalla: gana quien derribe el estandarte del otro, con catapultas, cañones o como sea. Al acabar vuelven a su sitio.'));
  }
  share(s) { const M = this.match, o = { a: 'match', m: M ? { mode: M.mode, team: M.team, score: M.score, carry: M.carry } : null, s }; if (this.g.net.isHost) this.g.net.queue(Object.assign({ t: 'gm' }, o)); this.apply(o); }
  who(id) { const g = this.g; return id === (g.net.id || 0) ? g.net.myName || 'Tú' : g.net.names.get(id) || 'Un jugador'; }
  // Quién ha ganado (0, 1; -1, nadie).
  finish(k) {
    const M = this.match, g = this.g, w = g.world;
    this.match = null;
    M.flags.forEach((i, t) => { const q = this.at(i); if (w.get(...q) !== SURV12.teams[t] && isReplaceable(w.get(...q))) { if (!BLOCKS[w.get(q[0], q[1] - 1, q[2])].solid) g.setBlock(q[0], q[1] - 1, q[2], B.PLANKS); g.setBlock(...q, SURV12.teams[t]); } });   // (los estandartes, otra vez en su sitio)
    this.share(k < 0 ? 'Partida terminada' : '¡Gana el equipo ' + TEAMS[k].name + '!');
  }
  // El anfitrión, unas veces por segundo.
  judge(dt) {
    const M = this.match, g = this.g, P = [[g.net.id || 0, g.player.pos]];
    M.t += dt; M.safe = Math.max(0, M.safe - dt);
    for (const [id, a] of g.net.avatars) if (a.seen) P.push([id, a.target]);
    for (const [id] of P) if (M.team[id] === undefined) { const n = [0, 0]; for (const k in M.team) n[M.team[k]]++; M.team[id] = n[0] <= n[1] ? 0 : 1; this.share(); }   // (uno que llega a media partida)
    if (new Set(P.map(([id]) => M.team[id])).size < 2) { this.finish(-1); return; }
    if (M.mode === 'battle') { if (this.fallen !== null && this.fallen !== undefined) { const f = this.fallen; this.fallen = null; this.finish(1 - f); } return; }
    if (this.fallen !== null && this.fallen !== undefined) { this.fallen = null; this.finish(-1); return; }
    const far = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 0.7, a.z - b.z), base = M.flags.map((i) => { const q = this.at(i); return { x: q[0] + 0.5, y: q[1], z: q[2] + 0.5 }; });
    for (const [id, p] of P) {
      const t = M.team[id], foe = 1 - t;
      if (M.carry[foe] === id) {
        if (far(p, base[t]) < GAMES.reach) { M.carry[foe] = null; M.score[t]++; if (M.score[t] >= GAMES.goal) { this.finish(t); return; } this.share('¡Punto para el equipo ' + TEAMS[t].name + '! Lo ha llevado ' + this.who(id)); continue; }
        const rival = !M.safe && P.find(([o, q]) => M.team[o] === foe && far(p, q) < GAMES.touch);
        if (rival) { M.carry[foe] = null; this.share(this.who(rival[0]) + ' recupera el estandarte ' + TEAMS[foe].name); }
      } else if (M.carry[foe] === null && far(p, base[foe]) < GAMES.reach) { M.carry[foe] = id; M.safe = GAMES.safe; this.share(this.who(id) + ' lleva el estandarte ' + TEAMS[foe].name); }
      if (M.carry[foe] !== null && !P.some(([o]) => o === M.carry[foe])) { M.carry[foe] = null; this.share(); }   // (se ha ido)
    }
  }

  // Lo que llega (a todos, también al anfitrión): empieza una carrera, cómo va la partida, marcas.
  apply(o) {
    const g = this.g;
    if (o.a === 'race') { const l = Minigames.cleanRace(o.l); if (l.length > 1) { if (g.net.isClient) g.world.race = l; this.startRace(l, o.n | 0 || 1); } }
    if (o.a === 'rec') { g.world.records = Minigames.cleanRecords(o.l); }
    if (o.a === 'match') this.seen = o.m;
    if (o.s) { g.toast(String(o.s).slice(0, 160)); Sound.pop(); }
    if (o.a === 'match') this.board();
  }
  remote(ev) {
    const g = this.g;
    if (!g.world) return;
    if (ev.t === 'gq' && g.net.isHost) this.act(ev); else if (ev.t === 'gr' && g.net.isHost) this.record(g.net.names.get(ev.from) || 'Un jugador', ev); else if (ev.t === 'gm' && g.net.isClient) this.apply(ev);
  }
  board() {
    const M = this.seen, me = this.g.net.id || 0;
    if (this.run) return;
    if (!M) { this.hud(''); return; }
    const mine = M.team[me];
    this.hud((mine === undefined ? '' : 'Eres del equipo ' + TEAMS[mine].name + ' · ') + (M.mode === 'capture' ? 'Rojo ' + M.score[0] + ' - ' + M.score[1] + ' Azul' : 'Derriba el estandarte rival') + M.carry.map((id, t) => (id === null ? '' : ' · ' + this.who(id) + ' lleva el ' + TEAMS[t].name)).join(''), mine === undefined ? '' : TEAMS[mine].css);
  }
  hud(t, color = '') { const b = $('gameHud'); if (!b || this.text === t + color) return; this.text = t + color; b.textContent = t; b.style.color = color; b.classList.toggle('hidden', !t); }

  drop() { for (const m of this.meshes) if (m) this.g.scene.remove(m); this.meshes = []; }
  update(dt) {
    const g = this.g;
    if (this.run) this.race(dt);
    if (this.match && !g.net.isClient && (this.t -= dt) <= 0) { this.t = 0.15; this.judge(0.15); }
    // El estandarte, sobre quien lo lleva.
    const M = this.seen;
    for (const t of [0, 1]) {
      const id = M && M.mode === 'capture' ? M.carry[t] : null, a = id === null ? null : id === (g.net.id || 0) ? g.player : g.net.avatars.get(id);
      if (!a) { if (this.meshes[t]) { g.scene.remove(this.meshes[t]); this.meshes[t] = null; } continue; }
      if (!this.meshes[t]) { const c = TEAMS[t].color, G = new THREE.Group(), box = (w, h, x, y, k) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), new THREE.MeshBasicMaterial({ color: k })); m.position.set(x, y, 0); G.add(m); }; box(0.06, 1.5, 0, 0.75, 0x7a5232); box(0.7, 0.5, 0.36, 1.2, c); g.scene.add(G); this.meshes[t] = G; }
      this.meshes[t].position.set(a.pos.x, a.pos.y + 1.95, a.pos.z); this.meshes[t].rotation.y += dt * 1.5;
    }
  }
}
