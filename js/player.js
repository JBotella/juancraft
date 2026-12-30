'use strict';

const PC = CONFIG.player;
// Velocidad de la corriente del agua que corre (bloques por segundo): lo que arrastra al jugador (versión 12).
const PC_CURRENT = 1.6;
const PLAYER_HALF = PC.width / 2;
const PLAYER_HEIGHT = PC.height;
const PLAYER_EYE = PC.eyeHeight;

class Player {
  constructor() {
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
    this.flying = false;
    this.inWater = false;
    this.inLava = false;
    this.hitWall = false;
    this.walkDist = 0;
    this.stepOffset = 0; // suaviza la cámara al subir un escalón
    this.sneaking = false;
    this.sprinting = false;
    this.sneakOffset = 0; // la cámara baja al agacharse
    this.onLadder = false;
  }

  get eye() { return new THREE.Vector3(this.pos.x, this.pos.y + PLAYER_EYE + this.stepOffset + this.sneakOffset, this.pos.z); }

  intersectsBlock(x, y, z) {
    return this.pos.x + PLAYER_HALF > x && this.pos.x - PLAYER_HALF < x + 1 &&
      this.pos.y + PLAYER_HEIGHT > y && this.pos.y < y + 1 &&
      this.pos.z + PLAYER_HALF > z && this.pos.z - PLAYER_HALF < z + 1;
  }

  checkLiquids(world) {
    this.inWater = this.inLava = this.onLadder = this.onIce = false;
    this.flow = null;
    const p = this.pos;
    // Corriente: el agua que corre va hacia donde su nivel es mayor (más lejos del manantial) y cae si debajo hay agua o
    // aire. Se suma la de cada celda de agua que toca (versión 12).
    let cx = 0, cz = 0, cy = 0;
    const flowAt = (x, y, z, id) => {
      const L = BLOCKS[id].liquidLevel;
      if (L === undefined) return;
      for (let d = 0; d < 4; d++) {
        const [dx, dz] = DIR_XZ[d], n = BLOCKS[world.get(x + dx, y, z + dz)];
        if (n.liquidKind === 'water' && n.liquidLevel > L) { cx += dx; cz += dz; }
      }
      const below = BLOCKS[world.get(x, y - 1, z)];
      if (L > 0 && (below.liquidKind === 'water' || !below.solid)) cy -= 1;
    };
    for (let y = Math.floor(p.y); y <= Math.floor(p.y + PLAYER_HEIGHT - 0.4); y++)
      for (let z = Math.floor(p.z - PLAYER_HALF); z <= Math.floor(p.z + PLAYER_HALF); z++)
        for (let x = Math.floor(p.x - PLAYER_HALF); x <= Math.floor(p.x + PLAYER_HALF); x++) {
          const id = world.get(x, y, z);
          const kind = BLOCKS[id].liquidKind || (world.wetAt(x, y, z) ? 'water' : null);
          if (kind === 'water' && world.iceBox(x, y, z, p.y)) this.onIce = true;   // (de pie en un estanque helado: winter.js)
          else if (kind === 'water') { this.inWater = true; flowAt(x, y, z, id); }
          else if (kind === 'lava') this.inLava = true;
          else if (BLOCKS[id].climbable) this.onLadder = true;
        }
    // Las cuestas de vía empinadas (blocks-v12.js: climbRamp) se trepan como una escalera de mano: basta con estar pegado
    // a ellas (se pisan, así que no se puede estar dentro).
    if (!this.onLadder) {
      const E = 0.2;
      for (let y = Math.floor(p.y); y <= Math.floor(p.y + PLAYER_HEIGHT - 0.4) && !this.onLadder; y++)
        for (let z = Math.floor(p.z - PLAYER_HALF - E); z <= Math.floor(p.z + PLAYER_HALF + E) && !this.onLadder; z++)
          for (let x = Math.floor(p.x - PLAYER_HALF - E); x <= Math.floor(p.x + PLAYER_HALF + E); x++)
            if (BLOCKS[world.get(x, y, z)].climbRamp) { this.onLadder = true; break; }
    }
    const n = Math.hypot(cx, cz);
    if (n > 0 || cy) this.flow = { x: n ? cx / n : 0, z: n ? cz / n : 0, y: cy < 0 ? -1 : 0 };
  }

  // input: {forward, back, left, right, jump, sneak}
  update(dt, input, world) {
    this.checkLiquids(world);
    const liquid = this.inWater || this.inLava;

    let fx = 0, fz = 0;
    const fwd = (input.forward ? 1 : 0) - (input.back ? 1 : 0);
    const str = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    fx = -s * fwd + c * str;
    fz = -c * fwd - s * str;
    const len = Math.hypot(fx, fz);
    if (len > 0) { fx /= len; fz /= len; }

    this.sneaking = !!input.sneak && !this.flying;
    // Correr: solo hacia delante; se corta al soltar W o al agacharse.
    if (input.sprint && fwd > 0 && !this.sneaking) this.sprinting = true;
    if (fwd <= 0 || this.sneaking) this.sprinting = false;
    let speed = this.flying ? (this.sprinting ? PC.flySprintSpeed : PC.flySpeed)
      : (this.sprinting ? PC.sprintSpeed : PC.walkSpeed);
    if (this.sneaking) speed *= PC.sneakSpeedFactor;
    if (this.haste && !this.flying) speed *= this.haste;   // (una poción: progress.js)
    if (!this.flying && this.inWater) speed *= PC.swimSpeedFactor;
    if (!this.flying && this.inLava) speed *= PC.swimSpeedFactor * 0.7;

    const accel = this.onIce && !this.flying ? 4.5 : (this.onGround || this.flying || liquid) ? 18 : 6;
    const k = Math.min(1, accel * dt);
    this.vel.x += (fx * speed - this.vel.x) * k;
    this.vel.z += (fz * speed - this.vel.z) * k;
    // La corriente arrastra (y, donde cae, tira hacia abajo).
    if (!this.flying && this.inWater && this.flow) { this.vel.x += this.flow.x * PC_CURRENT * k; this.vel.z += this.flow.z * PC_CURRENT * k; if (this.flow.y) this.vel.y -= 6 * dt; }

    if (this.flying) {
      const vy = ((input.jump ? 1 : 0) - (input.sneak ? 1 : 0)) * speed;
      this.vel.y += (vy - this.vel.y) * Math.min(1, 18 * dt);
    } else if (liquid) {
      if (input.jump) this.vel.y = Math.min(this.vel.y + 26 * dt, this.hitWall ? 5 : 2.4);
      else this.vel.y = Math.max(this.vel.y - 10 * dt, -2.5);
    } else {
      this.vel.y -= PC.gravity * dt;
      if (input.jump && this.onGround) this.vel.y = Math.sqrt(2 * PC.gravity * PC.jumpHeight);
      if (this.vel.y < -PC.maxFallSpeed) this.vel.y = -PC.maxFallSpeed;
    }

    // Escaleras de mano: subir con avanzar o saltar, quedarse quieto agachado, bajar despacio si no.
    if (this.onLadder && !this.flying) {
      if (input.jump || input.forward) this.vel.y = 2.4;
      else if (this.sneaking) this.vel.y = 0;
      else this.vel.y = Math.max(this.vel.y, -2.4);
    }

    let dx = this.vel.x * dt, dz = this.vel.z * dt;
    const dy = this.vel.y * dt;
    const wasOnGround = this.onGround;

    // Agachado no se cae por los bordes: se recorta el avance que dejaría al jugador sin suelo.
    if (this.sneaking && wasOnGround && !this.onLadder) {
      const p = this.pos, H = PLAYER_HALF, stepV = 0.05;
      const ground = (ox, oz) => this.collides(world, p.x - H + ox, p.y - 0.6, p.z - H + oz, p.x + H + ox, p.y - 0.001, p.z + H + oz);
      const shrink = (v) => (Math.abs(v) <= stepV ? 0 : v - Math.sign(v) * stepV);
      while (dx !== 0 && !ground(dx, 0)) dx = shrink(dx);
      while (dz !== 0 && !ground(0, dz)) dz = shrink(dz);
      while (dx !== 0 && dz !== 0 && !ground(dx, dz)) { dx = shrink(dx); dz = shrink(dz); }
      if (dt > 0) { this.vel.x = dx / dt; this.vel.z = dz / dt; }
    }
    const start = this.pos.clone(), startVel = this.vel.clone();
    this.move(world, dx, dy, dz);

    // Subir escalones: si algo bajo frena el avance estando en el suelo, se prueba
    // a subir hasta stepHeight, avanzar y volver a bajar; se queda la opción que más avanza.
    if (PC.stepHeight > 0 && wasOnGround && this.hitWall && !this.flying && (dx || dz)) {
      const normal = { pos: this.pos.clone(), vel: this.vel.clone(), onGround: this.onGround, hitWall: this.hitWall };
      const normalDist = Math.hypot(this.pos.x - start.x, this.pos.z - start.z);
      this.pos.copy(start);
      this.vel.copy(startVel);
      this.move(world, 0, PC.stepHeight, 0);
      const risen = this.pos.y - start.y;
      this.move(world, dx, 0, dz);
      const hitWall = this.hitWall;
      this.move(world, 0, -risen + Math.min(0, dy), 0);
      const stepDist = Math.hypot(this.pos.x - start.x, this.pos.z - start.z);
      if (this.onGround && stepDist > normalDist + 1e-3 && this.pos.y > normal.pos.y + 1e-3) {
        this.vel.y = 0;
        this.hitWall = hitWall;
        this.stepOffset -= this.pos.y - normal.pos.y;
      } else {
        this.pos.copy(normal.pos);
        this.vel.copy(normal.vel);
        this.onGround = normal.onGround;
        this.hitWall = normal.hitWall;
      }
    }
    this.stepOffset = Math.min(0, this.stepOffset + dt * 4);
    const sneakTarget = this.sneaking ? -0.3 : 0;
    this.sneakOffset += (sneakTarget - this.sneakOffset) * Math.min(1, dt * 12);
    if (this.onGround) this.walkDist += Math.hypot(this.pos.x - start.x, this.pos.z - start.z);
  }

  move(world, dx, dy, dz) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.35));
    this.onGround = false;
    this.hitWall = false;
    for (let i = 0; i < steps; i++) {
      this.moveAxis(world, 'y', dy / steps);
      this.moveAxis(world, 'x', dx / steps);
      this.moveAxis(world, 'z', dz / steps);
    }
  }

  // ¿Alguna caja de colisión toca este volumen?
  collides(world, minX, minY, minZ, maxX, maxY, maxZ) {
    for (let y = Math.floor(minY) - 1; y < Math.ceil(maxY); y++)
      for (let z = Math.floor(minZ); z < Math.ceil(maxZ); z++)
        for (let x = Math.floor(minX); x < Math.ceil(maxX); x++) {
          const boxes = world.collisionBoxes(x, y, z) || (world.ice && world.iceBox(x, y, z, this.pos.y));
          if (!boxes) continue;
          for (const { b } of boxes) {
            if (maxX > x + b[0] && minX < x + b[3] && maxY > y + b[1] && minY < y + b[4] && maxZ > z + b[2] && minZ < z + b[5]) return true;
          }
        }
    return false;
  }

  moveAxis(world, axis, d) {
    if (d === 0) return;
    const p = this.pos;
    p[axis] += d;
    const minX = p.x - PLAYER_HALF, maxX = p.x + PLAYER_HALF;
    const minY = p.y, maxY = p.y + PLAYER_HEIGHT;
    const minZ = p.z - PLAYER_HALF, maxZ = p.z + PLAYER_HALF;
    const eps = 1e-4;
    let hit = false;
    for (let y = Math.floor(minY) - 1; y < Math.ceil(maxY); y++)
      for (let z = Math.floor(minZ); z < Math.ceil(maxZ); z++)
        for (let x = Math.floor(minX); x < Math.ceil(maxX); x++) {
          const boxes = world.collisionBoxes(x, y, z) || (world.ice && axis === 'y' && d < 0 && world.iceBox(x, y, z, minY - d));   // (el hielo solo para al caer sobre él)
          if (!boxes) continue;
          for (const { b } of boxes) {
            const bx0 = x + b[0], by0 = y + b[1], bz0 = z + b[2], bx1 = x + b[3], by1 = y + b[4], bz1 = z + b[5];
            if (maxX <= bx0 || minX >= bx1 || maxY <= by0 || minY >= by1 || maxZ <= bz0 || minZ >= bz1) continue;
            hit = true;
            if (axis === 'x') p.x = d > 0 ? Math.min(p.x, bx0 - PLAYER_HALF - eps) : Math.max(p.x, bx1 + PLAYER_HALF + eps);
            else if (axis === 'z') p.z = d > 0 ? Math.min(p.z, bz0 - PLAYER_HALF - eps) : Math.max(p.z, bz1 + PLAYER_HALF + eps);
            else p.y = d > 0 ? Math.min(p.y, by0 - PLAYER_HEIGHT - eps) : Math.max(p.y, by1);
          }
        }
    if (!hit) return;
    if (axis === 'y' && d < 0) this.landSpeed = Math.max(this.landSpeed || 0, -this.vel.y);
    this.vel[axis] = 0;
    if (axis === 'y' && d < 0) this.onGround = true;
    if (axis !== 'y') this.hitWall = true;
  }
}
