'use strict';

// =====================================================================
//  Ascensores (versión 12): una plataforma de 3 × 3 (o 2 × 2) que sube y baja por un hueco, llevando a quien va encima.
//  - Se pone con el objeto «Ascensor» (blocks-v12.js: liftItem) encima de un bloque: queda apoyada en él.
//  - Clic derecho en la plataforma: va al piso siguiente hacia arriba (o, si ya está en el más alto, al más bajo).
//    Agachado + clic izquierdo: se quita.
//  - Los pisos («paradas»): los de los botones de ascensor (blocks-v12.js: liftCall) que tiene cerca, y los dos finales
//    del hueco (donde choca con algo macizo). Un botón llama a la plataforma a su piso (el suelo que tiene delante).
//  - Es maciza para el jugador por encima (te lleva) y para en seco si se topa con un bloque (o con tu cabeza).
//  - En red, la mueve el anfitrión y la manda a los demás; lo que hace un invitado se lo pide (como las vagonetas).
// =====================================================================

const LIFT = {
  speed: 3,      // bloques por segundo
  thick: 0.25,   // grueso de la plataforma
  reach: 3,      // a qué distancia (en horizontal) de la plataforma llama un botón
  range: 96,     // a más distancia del jugador no se mueve (ni se manda en red)
  open: 64,      // sin techo a menos de esto, el hueco está abierto por arriba (ends)
};

class Lifts {
  constructor(game) { this.g = game; this.list = []; this.seq = 0; }

  get remote() { return this.g.net.isClient; }

  reset() {
    for (const l of this.list) this.dropMesh(l);
    this.list = [];
    this.seq = 0;
  }

  // ---------- Poner y quitar ----------

  add(x, y, z, size) {
    const l = { id: ++this.seq, x, y, z, size, target: null, v: 0, mesh: null, lightT: 0 };
    this.list.push(l);
    this.draw(l);
    return l;
  }

  // Con el ascensor en la mano, clic derecho encima de un bloque: la plataforma queda apoyada en él (centrada en él la
  // de 3 × 3; la de 2 × 2, desde él hacia donde miras).
  placeOn(h, size) {
    const g = this.g;
    if (size === undefined) { const it = BLOCKS[g.hotbar[g.slot]]; size = it && it.liftItem; }
    size = size === 2 ? 2 : 3;
    if (!h) return;
    if (this.remote) { this.ask('place', { x: h.x, y: h.y, z: h.z, k: size }); g.swingT = 1; return; }
    const w = g.world;
    if (!BLOCKS[w.get(h.x, h.y, h.z)].solid) { this.say('El ascensor se pone encima de un bloque'); return; }
    const d = g.lastDir || { x: 0, z: -1 };
    const x0 = size === 3 ? h.x - 1 : h.x - (d.x < 0 ? 1 : 0), z0 = size === 3 ? h.z - 1 : h.z - (d.z < 0 ? 1 : 0), top = h.y + 1 + LIFT.thick;
    // Sitio libre encima (el grueso de la plataforma y lo de encima).
    for (let a = x0; a < x0 + size; a++) for (let c = z0; c < z0 + size; c++) {
      if (!w.inBounds(a, h.y + 1, c) || BLOCKS[w.get(a, h.y + 1, c)].solid) { this.say('No hay sitio para la plataforma'); return; }
    }
    if (this.list.some((l) => l.x < x0 + size && x0 < l.x + l.size && l.z < z0 + size && z0 < l.z + l.size && Math.abs(l.y - top) < 2)) { this.say('Ahí ya hay un ascensor'); return; }
    this.add(x0, top, z0, size);
    Sound.block('place', 'metal');
    if (!this.replyTo) { g.swingT = 1; g.toast('Ascensor: clic derecho en él para ir al piso siguiente; pon un botón de llamada en la pared de cada piso'); }
  }

  pickUp(l) {
    if (this.remote) { this.ask('remove', { i: l.id }); return; }
    this.remove(l);
  }

  remove(l) {
    this.dropMesh(l);
    this.list.splice(this.list.indexOf(l), 1);
  }

  dropMesh(l) { if (l.mesh) { this.g.scene.remove(l.mesh); l.mesh.material.dispose(); l.mesh = null; } }

  // ---------- Dibujo ----------

  geometry(size) {
    const map = this.geos || (this.geos = new Map());
    if (map.has(size)) return map.get(size);
    const t = LIFT.thick, boxes = [], e = 0.06;
    for (let a = 0; a < size; a++) for (let c = 0; c < size; c++) boxes.push([[a, -t, c, a + 1, 0, c + 1], LIFT12.floor]);
    // Marco de hierro por abajo y una franja amarilla y negra en el borde de arriba.
    boxes.push([[0, -t - 0.08, 0, size, -t, e], LIFT12.frame], [[0, -t - 0.08, size - e, size, -t, size], LIFT12.frame],
      [[0, -t - 0.08, 0, e, -t, size], LIFT12.frame], [[size - e, -t - 0.08, 0, size, -t, size], LIFT12.frame]);
    for (let a = 0; a < size; a++) boxes.push([[a, 0, 0, a + 1, 0.02, 0.1], LIFT12.stripe], [[a, 0, size - 0.1, a + 1, 0.02, size], LIFT12.stripe],
      [[0, 0, a, 0.1, 0.02, a + 1], LIFT12.stripe], [[size - 0.1, 0, a, size, 0.02, a + 1], LIFT12.stripe]);
    const geo = this.g.movers.build([{ boxes }]);
    map.set(size, geo);
    return geo;
  }

  draw(l) {
    if (!l.mesh) {
      l.mesh = new THREE.Mesh(this.geometry(l.size), this.g.movers.mat.clone());
      l.mesh.matrixAutoUpdate = false;
      this.g.scene.add(l.mesh);
      l.lightT = 0;
    }
    l.mesh.matrix.makeTranslation(l.x, l.y, l.z);
    l.mesh.matrixWorldNeedsUpdate = true;
  }

  // Rayo contra las plataformas: { lift, t } de la más cercana.
  raycast(o, dir, maxDist) {
    let best = null;
    for (const l of this.list) {
      const hit = rayBox(o, dir, [l.x, l.y - LIFT.thick, l.z, l.x + l.size, l.y, l.z + l.size]);
      if (hit && hit.t <= maxDist && (!best || hit.t < best.t)) best = { lift: l, t: hit.t };
    }
    return best;
  }

  // ---------- Pisos ----------

  // ¿Puede la plataforma estar con su suelo a la altura y? (nada macizo en su grueso)
  fits(l, y) {
    const w = this.g.world, b = Math.floor(y - LIFT.thick + 0.001), t = Math.floor(y - 0.001);
    for (let a = l.x; a < l.x + l.size; a++) for (let c = l.z; c < l.z + l.size; c++) {
      for (let yy = b; yy <= t; yy++) if (!w.inBounds(a, yy, c) || BLOCKS[w.get(a, yy, c)].solid) return false;
    }
    return true;
  }

  // Hasta dónde puede ir en el hueco: abajo, apoyada en lo primero macizo; arriba, dejando 2 bloques libres encima (para
  // quien va en ella), sin pasar de lo primero macizo. Sin techo a menos de LIFT.open bloques, el hueco está abierto
  // (open): entonces arriba no hay final, y el piso más alto es el del botón más alto (stops).
  ends(l) {
    const w = this.g.world, T = LIFT.thick, top = Math.min(w.sy, Math.floor(l.y) + LIFT.open);
    let floor = 0, ceil = top;
    for (let a = l.x; a < l.x + l.size; a++) for (let c = l.z; c < l.z + l.size; c++) {
      for (let y = Math.floor(l.y - T + 0.001) - 1; y >= 0; y--) if (BLOCKS[w.get(a, y, c)].solid) { floor = Math.max(floor, y + 1); break; }
      for (let y = Math.floor(l.y - 0.001) + 1; y < top; y++) if (BLOCKS[w.get(a, y, c)].solid) { ceil = Math.min(ceil, y); break; }
    }
    const lo = Math.min(l.y, floor + T), hi = Math.max(lo, Math.max(Math.min(l.y, ceil), ceil - 2));
    return [lo, hi, ceil === top];
  }

  // El piso de un botón: el suelo que tiene delante (a la altura del botón o uno más abajo).
  buttonFloor(x, y, z, d) {
    const w = this.g.world, [dx, dz] = DIR_XZ[(d + 2) % 4], fx = x + dx, fz = z + dz;
    if (BLOCKS[w.get(fx, y - 1, fz)].solid) return y;
    if (BLOCKS[w.get(fx, y - 2, fz)].solid) return y - 1;
    return y;
  }

  // Distancia en horizontal de la celda (x, z) a la plataforma.
  dist(l, x, z) {
    const dx = Math.max(l.x - x, 0, x - (l.x + l.size - 1)), dz = Math.max(l.z - z, 0, z - (l.z + l.size - 1));
    return Math.max(dx, dz);
  }

  // Los pisos de la plataforma: los de los botones que tiene cerca y los finales del hueco (de abajo arriba).
  stops(l) {
    const w = this.g.world, [lo, hi, open] = this.ends(l), R = LIFT.reach, out = new Set(open ? [lo] : [lo, hi]);
    for (let y = Math.floor(lo) - 1; y <= hi + 2; y++) for (let a = l.x - R; a < l.x + l.size + R; a++) for (let c = l.z - R; c < l.z + l.size + R; c++) {
      const d = BLOCKS[w.get(a, y, c)];
      if (!d || !d.liftCall) continue;
      const f = this.buttonFloor(a, y, c, d.liftCall.wall);
      if (f >= lo - 0.5 && f <= hi) out.add(Math.max(lo, f));
    }
    // (de abajo arriba, sin dos casi iguales)
    return [...out].sort((a, b) => a - b).filter((y, i, s) => i === 0 || y - s[i - 1] > 0.3);
  }

  // Clic derecho en la plataforma: al piso siguiente hacia arriba (o, desde el más alto, al más bajo).
  go(l) {
    if (this.remote) { this.ask('go', { i: l.id }); return; }
    const s = this.stops(l), here = l.target !== null ? l.target : l.y;
    if (s.length < 2 && Math.abs(here - s[0]) < 0.1) { this.say('El hueco no tiene techo: pon un botón de llamada en la pared de cada piso'); return; }
    const next = s.find((y) => y > here + 0.1);
    this.moveTo(l, next !== undefined ? next : s[0]);
  }

  // Un botón de ascensor en (x, y, z): llama a la plataforma más cercana a su piso.
  call(x, y, z) {
    if (this.remote) { this.ask('call', { x, y, z }); Sound.click(); return; }
    const d = BLOCKS[this.g.world.get(x, y, z)];
    if (!d.liftCall) return;
    Sound.click();
    let best = null;
    for (const l of this.list) {
      const k = this.dist(l, x, z);
      if (k <= LIFT.reach && Math.abs(l.y - y) < 256 && (!best || k < best.k || (k === best.k && Math.abs(l.y - y) < Math.abs(best.l.y - y)))) best = { l, k };
    }
    if (!best) { this.say('No hay ningún ascensor de plataforma a menos de ' + LIFT.reach + ' bloques de este botón'); return; }
    const l = best.l, f = this.buttonFloor(x, y, z, d.liftCall.wall), [lo, hi] = this.ends(l);
    if (f < lo - 0.5 || f > hi) { this.say('El ascensor no puede llegar a este piso: hay algo en medio'); return; }
    this.moveTo(l, Math.max(lo, f));
  }

  moveTo(l, y) {
    if (Math.abs(l.y - y) < 0.01) { l.target = null; return; }
    l.target = y;
    Sound.click();
  }

  // ---------- Cada fotograma ----------

  update(dt) {
    const g = this.g, P = g.player.pos;
    if (this.remote) { this.followRemote(dt); return; }
    const eyes = g.net.isHost ? g.net.bodies() : [];
    for (const l of this.list) {
      const near = Math.hypot(l.x - P.x, l.z - P.z) < LIFT.range;
      if (l.mesh) l.mesh.visible = near;
      if (!near && !eyes.some((e) => Math.hypot(l.x - e.x, l.z - e.z) < LIFT.range)) continue;
      this.step(l, dt);
      this.light(l, dt);
    }
    if (g.net.isHost) this.broadcast(dt, eyes);
  }

  light(l, dt) {
    l.lightT -= dt;
    if (l.lightT > 0 || !l.mesh) return;
    l.lightT = 0.3;
    const b = Math.max(0.2, this.g.brightnessAt(Math.floor(l.x + l.size / 2), Math.floor(l.y + 0.2), Math.floor(l.z + l.size / 2)));
    l.mesh.material.color.setScalar(b);
  }

  // Avanza hacia su piso; si se topa con algo macizo (o con la cabeza de quien va encima), para ahí.
  step(l, dt) {
    if (l.target === null) { l.v = 0; return; }
    const dir = Math.sign(l.target - l.y), dy = Math.min(Math.abs(l.target - l.y), LIFT.speed * dt) * dir;
    const ny = l.y + dy;
    if (!this.fits(l, ny) || (dir > 0 && this.headHit(l, ny))) { l.target = null; l.v = 0; l.y = Math.round(l.y * 1000) / 1000; Sound.block('step', 'metal'); return; }
    const was = l.y;
    l.y = ny; l.v = dy / dt;
    if (Math.abs(l.target - l.y) < 1e-4) { l.y = l.target; l.target = null; l.v = 0; Sound.click(); }
    this.carry(l, was);
    this.draw(l);
  }

  // ¿Va el jugador encima? (de pie en ella)
  onIt(l, P, slack = 0.35) {
    const r = CONFIG.player.width / 2;
    return P.x > l.x - r && P.x < l.x + l.size + r && P.z > l.z - r && P.z < l.z + l.size + r && P.y >= l.y - slack && P.y <= l.y + slack;
  }

  // Subiendo: ¿la cabeza de quien va encima toca el techo?
  headHit(l, ny) {
    const p = this.g.player, P = p.pos;
    if (!this.onIt(l, P)) return false;
    const w = this.g.world, top = ny + CONFIG.player.height + 0.02;
    return !!BLOCKS[w.get(Math.floor(P.x), Math.floor(top), Math.floor(P.z))].solid;
  }

  // Lleva al jugador que va encima (lo que se ha movido la plataforma).
  carry(l, was) {
    const p = this.g.player, P = p.pos;
    if (this.g.carts.riding || !this.onIt(l, { x: P.x, y: P.y + (l.y - was), z: P.z }, 0.4)) return;   // (¿estaba encima antes de moverse?)
    P.y = l.y; if (p.vel.y < 0 || l.v > 0) p.vel.y = 0; p.onGround = true;
  }

  // Tras mover al jugador: de pie encima de la plataforma (no se cae a través de ella).
  collidePlayer() {
    const p = this.g.player, P = p.pos;
    for (const l of this.list) {
      if (!this.onIt(l, P, 0.45)) continue;
      if (P.y < l.y && p.vel.y <= Math.max(0, l.v) + 0.01) { P.y = l.y; p.vel.y = 0; p.onGround = true; }
      else if (Math.abs(P.y - l.y) < 0.05 && p.vel.y <= 0) { P.y = l.y; p.vel.y = 0; p.onGround = true; }
    }
  }

  // ---------- En red (como las vagonetas: carts.js) ----------

  ask(a, extra) { this.g.net.queue(Object.assign({ t: 'lq', a }, extra)); this.g.net.flush(); }

  say(text) {
    if (this.replyTo) this.g.net.queue({ t: 'ct', to: this.replyTo, text });
    else this.g.toast(text);
  }

  broadcast(dt, eyes) {
    this.netT = (this.netT || 0) - dt;
    if (this.netT > 0) return;
    this.netT = 0.1;
    if (!eyes.length) { this.sentAny = false; return; }
    const near = this.list.filter((l) => eyes.some((e) => Math.hypot(l.x - e.x, l.z - e.z) < LIFT.range));
    if (!near.length && !this.sentAny) return;
    this.sentAny = near.length > 0;
    this.g.net.queue({ t: 'lifts', l: near.map((l) => [l.id, l.x, +l.y.toFixed(3), l.z, l.size]) });
  }

  applyRemote(list) {
    if (!this.remote || !Array.isArray(list)) return;
    const byId = new Map(this.list.filter((l) => l.rid).map((l) => [l.rid, l])), seen = new Set();
    for (const q of list) {
      if (!Array.isArray(q) || q.length < 5 || !q.every(Number.isFinite)) continue;
      const [rid, x, y, z, size] = q;
      seen.add(rid);
      let l = byId.get(rid);
      if (l && (l.x !== x || l.z !== z || l.size !== size)) { this.remove(l); l = null; }
      if (!l) { l = this.add(x, y, z, size === 2 ? 2 : 3); l.rid = rid; l.id = rid; l.shown = y; }
      l.goal = y;
    }
    for (const l of this.list.slice()) if (!l.rid || !seen.has(l.rid)) this.remove(l);
  }

  // Invitado: hacia donde dice el anfitrión, a la velocidad de la plataforma (llevando al jugador).
  followRemote(dt) {
    const P = this.g.player.pos;
    for (const l of this.list) {
      if (l.goal === undefined) continue;
      const was = l.y, d = l.goal - l.y, k = LIFT.speed * 1.5 * dt;
      l.y = Math.abs(d) <= k || Math.abs(d) > 4 ? l.goal : l.y + Math.sign(d) * k;
      l.v = (l.y - was) / Math.max(dt, 1e-3);
      if (l.y !== was) { this.carry(l, was); this.draw(l); }
      if (l.mesh) l.mesh.visible = Math.hypot(l.x - P.x, l.z - P.z) < LIFT.range;
      this.light(l, dt);
    }
  }

  handleRemote(ev) {
    const g = this.g;
    if (!g.net.isHost || !ev || typeof ev.a !== 'string') return;
    const l = Number.isFinite(ev.i) ? this.list.find((x) => x.id === ev.i) : null, num = (k) => Number.isFinite(ev[k]);
    this.replyTo = ev.from;
    try {
      switch (ev.a) {
        case 'place': if (['x', 'y', 'z', 'k'].every(num) && g.world.inBounds(ev.x, ev.y, ev.z)) this.placeOn({ x: ev.x, y: ev.y, z: ev.z }, ev.k); break;
        case 'remove': if (l) this.remove(l); break;
        case 'go': if (l) this.go(l); break;
        case 'call': if (['x', 'y', 'z'].every(num) && g.world.inBounds(ev.x, ev.y, ev.z)) this.call(ev.x, ev.y, ev.z); break;
      }
    } finally { this.replyTo = 0; }
  }

  // ---------- Guardar ----------

  serialize() { return this.list.map((l) => [l.x, +(l.target !== null ? l.target : l.y).toFixed(3), l.z, l.size]); }

  load(arr) {
    this.reset();
    for (const q of arr || []) if (Array.isArray(q) && q.length >= 4 && q.every(Number.isFinite)) this.add(q[0], q[1], q[2], q[3] === 2 ? 2 : 3);
  }
}
