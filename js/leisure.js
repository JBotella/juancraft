'use strict';

// =====================================================================
//  Descansar y tratarse: los aldeanos duermen en camas, se sientan en los bancos, se paran a charlar y saludan al que pasa.
//  - m.perch: dónde está tumbado o sentado { kind ('cama', 'asiento' o 'suelo'), pos (donde va la figura), yaw, exit (donde se pone de
//    pie), x, y, z (el bloque) }. Mientras tanto no se le aplica la física (mobs.js). Ponerse en camino (go) lo levanta.
//  - m.chat: { with, t }: con quién habla. Los dos se paran, se miran y gesticulan por turnos.
//  - m.stance: la postura que dibuja MobModels.pose y va por la red: 0 de pie, 1 sentado, 2 en la cama, 3 dormido en el suelo; + 4 si
//    habla, + 8 si saluda, + 16 si bebe.
// =====================================================================

const LEISURE = {
  bench: 0.3,          // cuántos paseos acaban en un asiento, si hay alguno libre cerca
  visit: 0.25,         // cuántos acaban junto a otro vecino parado
  sit: [18, 45],       // segundos sentado
  chat: [8, 20],       // segundos de charla
  quiet: [30, 80],     // y hasta la siguiente
  hail: 4, again: 90,  // a qué distancia saludan al jugador, y cada cuántos segundos como mucho
};

Object.assign(Villagers.prototype, {
  // ---------- Camas ----------
  // La cama que hay en la celda (x, y, z), vista desde los pies: { dx, dz (de los pies a la cabecera), top } o null.
  bedAt(x, y, z) {
    const w = this.world, d = BLOCKS[w.get(x, y, z)];
    if (d.bed) { if (d.bed.head) return null; const [dx, dz] = DIR_XZ[d.bed.facing]; return { dx, dz, top: 9 / 16 }; }
    if (!this.straw) this.straw = BLOCKS.findIndex((q) => q && q.name === 'Cama de paja');
    if (d.id !== this.straw) return null;
    // La de paja es de un bloque: dos juntas hacen una; sola, los pies salen por el lado libre.
    for (const [dx, dz] of [DIR_XZ[1], DIR_XZ[2]].map((q) => [Math.abs(q[0]), Math.abs(q[1])])) { if (w.get(x - dx, y, z - dz) === d.id) return null; if (w.get(x + dx, y, z + dz) === d.id) return { dx, dz, top: 5 / 16 }; }
    for (const [dx, dz] of DIR_XZ) if (this.finder.stand(x - dx, y, z - dz)) return { dx, dz, top: 5 / 16, short: true };
    return null;
  },
  // Se acuesta en su sitio s de la casa: en la cama, o sentado en el suelo si no hay para él.
  lie(m, s) {
    const w = this.world, bed = s.bed && this.bedAt(s.x, s.y, s.z), kind = bed ? 'cama' : 'suelo';
    if (m.perch && m.perch.kind === kind && m.perch.x === s.x && m.perch.y === s.y && m.perch.z === s.z) return;
    this.rise(m);
    const st = this.finder.stand(s.x, s.y, s.z), exit = { x: s.x + 0.5, y: s.y + (st ? st.h : 0) + 0.01, z: s.z + 0.5 };
    if (bed) { const k = bed.short ? 1.3 : 0.44; m.perch = { kind, x: s.x, y: s.y, z: s.z, exit, yaw: Math.atan2(bed.dx, bed.dz), pos: new THREE.Vector3(s.x + 0.5 - bed.dx * k, s.y + bed.top + 0.17, s.z + 0.5 - bed.dz * k) }; }
    else m.perch = { kind, x: s.x, y: s.y, z: s.z, exit, yaw: m.yaw, pos: new THREE.Vector3(exit.x, exit.y - 0.65, exit.z) };
  },
  rise(m) { const p = m.perch; if (!p) return; m.perch = null; m.pos.set(p.exit.x, p.exit.y, p.exit.z); m.vel.set(0, 0, 0); },

  // ---------- Asientos ----------
  // Un asiento libre al aire libre cerca de m: { x, y, z, top, face, front (desde dónde se sienta) } o null.
  seatNear(m) { return this.pickSeat(m, (this.townOf(m).seats || []).filter((s) => Math.hypot(s.x - m.home.x, s.z - m.home.z) < VILLAGE_CFG.stroll * 1.8)); },
  // Lo mismo, entre los de una lista.
  pickSeat(m, list) {
    const w = this.world, g = this.g, F = this.finder, taken = new Set(g.mobs.list.filter((o) => o !== m && o.chair).map((o) => Jobs.key(o.chair))), l = list.filter((s) => SEAT[w.get(s.x, s.y, s.z)] && !taken.has(Jobs.key(s)) && !(g.seat && Jobs.key(g.seat) === Jobs.key(s)));
    for (let k = 0; k < 4 && l.length; k++) {
      const s = l.splice(Math.random() * l.length | 0, 1)[0], q = g.seatInfo(s.x, s.y, s.z);
      const dirs = q.face >= 0 ? [q.face, (q.face + 1) % 4, (q.face + 3) % 4] : [0, 1, 2, 3].sort(() => Math.random() - 0.5);
      for (const f of dirs) for (const e of [0, -1]) { const x = s.x + DIR_XZ[f][0], z = s.z + DIR_XZ[f][1], st = F.stand(x, s.y + e, z); if (st && !st.door) return { ...s, top: q.top, face: q.face >= 0 ? q.face : f, front: { x, y: s.y + e, z } }; }
    }
    return null;
  },
  sit(m) {
    const c = m.chair, st = this.finder.stand(c.front.x, c.front.y, c.front.z), [dx, dz] = DIR_XZ[c.face];
    m.perch = { kind: 'asiento', x: c.x, y: c.y, z: c.z, yaw: Math.atan2(-dx, -dz), exit: { x: c.front.x + 0.5, y: c.front.y + (st ? st.h : 0) + 0.01, z: c.front.z + 0.5 }, pos: new THREE.Vector3(c.x + 0.5 + dx * 0.08, c.y + c.top - 0.65, c.z + 0.5 + dz * 0.08) };
    m.rest = LEISURE.sit[0] + Math.random() * (LEISURE.sit[1] - LEISURE.sit[0]);
  },

  // ---------- Charlas y saludos ----------
  free4chat(m) { return m.type === 'villager' && m.act === 'paseo' && !m.chat && !(m.quiet > this.time) && !(m.hailT > 0) && !m.away && Mobs.allows('villager'); },
  // Si m puede hablar con alguien que tiene al lado, empiezan. true si está hablando.
  gossip(m, dt) {
    const c = m.chat, between = (a, b) => a + Math.random() * (b - a);
    if (c) {
      const o = c.with;
      if ((c.t -= dt) > 0 && o.chat && o.chat.with === m && o.act === 'paseo' && o.mesh && !o.away && Math.hypot(o.pos.x - m.pos.x, o.pos.z - m.pos.z) < 4.5) {
        m.hold = true; m.talk = true;
        if (!m.perch) this.turnTo(m, o.pos.x - m.pos.x, o.pos.z - m.pos.z, dt);
        return true;
      }
      m.chat = null; m.quiet = this.time + between(...LEISURE.quiet);
      return false;
    }
    if (!this.free4chat(m) || (m.lookT = (m.lookT || 0) - dt) > 0) return false;
    m.lookT = 0.4;
    if (this.covered(m)) return false;   // (en la calle: en casa no se entretienen)
    for (const o of this.g.mobs.list) {
      if (o === m || !this.free4chat(o)) continue;
      const d = Math.hypot(o.pos.x - m.pos.x, o.pos.z - m.pos.z), calm = m.perch || o.perch ? 3 : 2.2;
      if (d > calm || (d < 0.8 && !(m.perch && o.perch)) || Math.abs(o.pos.y - m.pos.y) > 1.2 || this.covered(o)) continue;
      const t = between(...LEISURE.chat);
      m.chat = { with: o, t }; o.chat = { with: m, t: t + 0.1 };
      return true;
    }
    return false;
  },
  // Junto a un vecino que esté parado, para hablar con él: la celda, o null.
  visit(m) {
    const l = this.g.mobs.list.filter((o) => o !== m && this.free4chat(o) && o.trip && o.trip.state === 'here' && Math.hypot(o.pos.x - m.home.x, o.pos.z - m.home.z) < VILLAGE_CFG.stroll * 1.5);
    if (!l.length) return null;
    const o = l[Math.random() * l.length | 0], b = o.perch ? { x: Math.floor(o.perch.exit.x), y: Math.floor(o.perch.exit.y), z: Math.floor(o.perch.exit.z) } : { x: Math.floor(o.pos.x), y: Math.floor(o.pos.y + 0.06), z: Math.floor(o.pos.z) };
    for (const [dx, dz] of [...DIR_XZ].sort(() => Math.random() - 0.5)) { const s = this.finder.stand(b.x + dx, b.y, b.z + dz); if (s && !s.door) return { x: b.x + dx, y: b.y, z: b.z + dz }; }
    return null;
  },
  // Saluda con la mano a un jugador que pasa cerca. true mientras saluda.
  hail(m, dt) {
    if (m.hailT > 0) { m.hailT -= dt; m.hold = true; m.wave = true; if (!m.perch) this.turnTo(m, m.hailTo.x - m.pos.x, m.hailTo.z - m.pos.z, dt * 2); return true; }
    if (m.chat || m.greeted > this.time) return false;
    const g = this.g, near = (p) => Math.abs(p.y - m.pos.y) < 2.5 && Math.hypot(p.x - m.pos.x, p.z - m.pos.z) < LEISURE.hail, who = near(g.player.pos) ? g.player.pos : g.net.active ? ([...g.net.avatars.values()].find((a) => a.seen && near(a.pos)) || {}).pos : null;
    if (!who) return false;
    m.greeted = this.time + LEISURE.again * (0.7 + Math.random() * 0.6); m.hailT = 1.8; m.hailTo = { x: who.x, z: who.z };
    if (who === g.player.pos) Sound.animal('villager', 0.6);
    return true;
  },

  // Tras decidir qué hace: la postura, y a quien está sentado o tumbado se le lleva a su sitio.
  settle(m, dt) {
    const p = m.perch;
    if (p) {
      // (le han quitado el asiento o la cama)
      if ((p.kind === 'asiento' && !SEAT[this.world.get(p.x, p.y, p.z)]) || (p.kind === 'cama' && !this.bedAt(p.x, p.y, p.z))) { this.rise(m); m.chair = null; m.rest = 0; this.stop(m); }
      else { m.pos.lerp(p.pos, Math.min(1, dt * 7)); m.yaw = p.yaw; m.vel.set(0, 0, 0); m.onGround = true; }
    }
    m.stance = (m.perch ? { asiento: 1, cama: 2, suelo: 3 }[m.perch.kind] : 0) + (m.talk ? 4 : 0) + (m.wave ? 8 : 0) + (m.drink ? 16 : 0);
  },
});
