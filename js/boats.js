'use strict';

// =====================================================================
//  Barcas (blocks-v12.js, MOVE12.boat). Puesta, es un bloque más. Clic derecho: te subes y pasa a ser una barca suelta que
//  navega: W y S, avante y atrás; A y D, girar. Solo por el agua (si delante no hay agua, se para). Agachado (Mayús), te
//  bajas y vuelve a ser un bloque donde esté. Si se guarda la partida navegando, se guarda donde esté, como bloque.
// =====================================================================

class Boats {
  constructor(game) { this.g = game; this.active = null; }

  get busy() { return !!this.active; }

  // ¿Se puede navegar por (x, y, z)? Agua (o una pieza con agua) y, encima, nada que choque.
  water(x, y, z) {
    const w = this.g.world, X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    if (!w.inBounds(X, Y, Z)) return false;
    const d = BLOCKS[w.get(X, Y, Z)];
    return (d.liquidKind === 'water' || !!w.wetAt(X, Y, Z)) && !BLOCKS[w.get(X, Y + 1, Z)].solid;
  }

  mount(x, y, z) {
    const g = this.g, w = g.world, id = w.get(x, y, z), d = BLOCKS[id];
    if (!d.boat || this.active) return;
    // En el agua: con agua en su celda (la barca la tapa) o al lado.
    if (!this.water(x + 0.5, y + 0.5, z + 0.5) && !DIR_XZ.some(([dx, dz]) => this.water(x + dx + 0.5, y + 0.5, z + dz + 0.5))) { g.toast('La barca tiene que estar en el agua'); return; }
    g.setBlock(x, y, z, B.WATER);
    const [fx, fz] = DIR_XZ[d.boat.f];
    const mesh = new THREE.Mesh(this.geometry(d), g.movers.mat.clone());
    g.scene.add(mesh);
    this.active = { x: x + 0.5, y, z: z + 0.5, yaw: Math.atan2(-fx, -fz), speed: 0, base: d.item, mesh, t: 0 };
    g.player.flying = false;
    g.toast('En la barca: W/S avante y atrás, A/D girar, Mayús para bajarte');
  }

  geometry(d) {
    if (this.geo) return this.geo;
    // Las cajas del bloque mirando a z- (estado 0), centradas: la barca gira alrededor de su centro.
    const B0 = BLOCKS[d.item];
    return (this.geo = this.g.movers.build([{ boxes: B0.boxes.map((b) => [[b.b[0] - 0.5, b.b[1], b.b[2] - 0.5, b.b[3] - 0.5, b.b[4], b.b[5] - 0.5], b.t !== undefined ? b.t : B0.tex[0]]) }]));
  }

  // Cada fotograma, en vez de mover al jugador (Game.frame).
  drive(dt, ctl) {
    const g = this.g, a = this.active, p = g.player;
    a.t += dt;
    if (ctl.sneak && a.t > 0.3) { this.dismount(); return; }
    a.yaw += ((ctl.left ? 1 : 0) - (ctl.right ? 1 : 0)) * 1.5 * dt;
    const want = ((ctl.forward ? 1 : 0) - (ctl.back ? 1 : 0)) * (ctl.forward ? 4 : 1.6);
    a.speed += (want - a.speed) * Math.min(1, dt * 1.2);
    const dx = -Math.sin(a.yaw), dz = -Math.cos(a.yaw), nx = a.x + dx * a.speed * dt, nz = a.z + dz * a.speed * dt;
    // Solo por el agua: mira la punta de la barca (0,6 por delante o por detrás) y el centro.
    const tip = Math.sign(a.speed) * 0.6;
    if (this.water(nx + dx * tip, a.y + 0.5, nz + dz * tip) && this.water(nx, a.y + 0.5, nz)) { a.x = nx; a.z = nz; } else a.speed = 0;
    a.mesh.position.set(a.x, a.y + Math.sin(a.t * 2) * 0.03, a.z);
    a.mesh.rotation.set(Math.sin(a.t * 1.3) * 0.02, a.yaw, Math.sin(a.t * 1.7) * 0.03);
    a.mesh.material.color.setScalar(Math.max(0.2, g.brightnessAt(Math.floor(a.x), a.y + 1, Math.floor(a.z))));
    p.pos.set(a.x, a.y + 0.75, a.z); p.vel.set(0, 0, 0); p.onGround = true;
  }

  // La barca vuelve a ser un bloque donde está (mirando hacia donde va), y tú, de pie en ella.
  cell() {
    const a = this.active;
    return [Math.floor(a.x), a.y, Math.floor(a.z), a.base + dirFromLook(-Math.sin(a.yaw), -Math.cos(a.yaw))];
  }

  dismount() {
    const g = this.g, a = this.active;
    if (!a) return;
    const [x, y, z, id] = this.cell();
    g.scene.remove(a.mesh); a.mesh.material.dispose();
    this.active = null;
    if (g.world && isReplaceable(g.world.get(x, y, z))) g.setBlock(x, y, z, id);
    g.player.pos.set(x + 0.5, y + 1.01, z + 0.5);
  }

  reset() { if (this.active) { this.g.scene.remove(this.active.mesh); this.active.mesh.material.dispose(); this.active = null; } }
}
