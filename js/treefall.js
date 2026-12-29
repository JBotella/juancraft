'use strict';

// =====================================================================
//  ÁRBOLES QUE CAEN AL TALARLOS (Opciones > Reglas del mundo: "Los árboles caen al talarlos")
//  Al romper un tronco de un árbol de verdad, lo que tiene encima (el resto del tronco, las ramas y su copa) se
//  inclina hacia donde miras y cae entero. Al llegar al suelo, el tronco se queda tumbado (bloques de tronco) y las
//  hojas se deshacen en pedazos. Lo de abajo del corte (el tocón) se queda.
//  Solo con árboles: si un tronco de los de arriba toca algo que no es tronco, hojas o plantas (tablones, piedra,
//  cristal...), es una construcción y no se cae nada. Tampoco si sigue sujeto por otro lado (árboles de tronco doble).
// =====================================================================

const TREEFALL = {
  maxLogs: 400,      // troncos como mucho en lo que cae
  maxLeaves: 3000,   // hojas como mucho
  leafReach: 5,      // hasta dónde son "suyas" las hojas (pasos de hoja en hoja desde sus troncos)
  g: 9,              // fuerza con la que se acelera la caída
  leafBits: 40,      // pedazos de hoja que saltan al llegar al suelo
};

class TreeFall {
  constructor(game) {
    this.g = game;
    this.list = [];
  }

  reset() { for (const f of this.list) { this.g.scene.remove(f.group); f.geo.dispose(); f.mat.dispose(); } this.list = []; }

  static isLog(id) { const d = BLOCKS[id]; return !!d && /^Tronco/.test(d.name || '') && (!d.shape || d.shape === 'cube') && !d.model; }
  static isLeaf(id) { const d = BLOCKS[id]; return !!d && /^(Hojas|Seto)/.test(d.name || ''); }

  // Se ha roto el tronco (x, y, z) (ya es aire); dir: hacia dónde mira el jugador. ¿Cae algo? true si empieza a caer.
  fell(x, y, z, dir) {
    if (CONFIG.physics.treesFall === false) return false;
    const g = this.g, w = g.world, key = (a, b, c) => a + ',' + b + ',' + c;
    const N26 = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) if (dx || dy || dz) N26.push([dx, dy, dz]);
    const N6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    // 1) Los troncos de encima, unidos (también en diagonal: ramas), sin bajar del corte.
    const logs = new Map(), stack = [];
    for (const [dx, dy, dz] of N26) if (dy >= 0) { const a = x + dx, b = y + dy, c = z + dz; if (b > y && TreeFall.isLog(w.get(a, b, c))) { logs.set(key(a, b, c), [a, b, c, w.get(a, b, c)]); stack.push([a, b, c]); } }
    if (!stack.length) return false;
    // (Si al lado del corte hay otro tronco a su altura, está sujeto: tronco doble.)
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (TreeFall.isLog(w.get(x + dx, y, z + dz))) return false;
    while (stack.length) {
      const [a, b, c] = stack.pop();
      for (const [dx, dy, dz] of N26) {
        const p = a + dx, q = b + dy, r = c + dz, id = w.get(p, q, r), k = key(p, q, r);
        if (logs.has(k) || !TreeFall.isLog(id)) continue;
        if (q <= y) return false;                      // llega por otro lado hasta abajo: sujeto
        logs.set(k, [p, q, r, id]); stack.push([p, q, r]);
        if (logs.size > TREEFALL.maxLogs) return false;
      }
    }
    // 2) ¿Construcción? Un tronco que toca algo macizo que no es árbol.
    for (const [a, b, c] of logs.values()) for (const [dx, dy, dz] of N6) {
      const p = a + dx, q = b + dy, r = c + dz;
      if (p === x && q === y && r === z) continue;
      const id = w.get(p, q, r);
      if (id === B.AIR || TreeFall.isLog(id) || TreeFall.isLeaf(id) || !BLOCKS[id] || !BLOCKS[id].solid) continue;
      return false;
    }
    // 3) Sus hojas: de hoja en hoja desde sus troncos; las que quedan más cerca de otro árbol, de ese.
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (const [a, b, c] of logs.values()) { x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); z0 = Math.min(z0, c); z1 = Math.max(z1, c); }
    const R = TREEFALL.leafReach, owner = new Map(), queue = [];
    for (const [k, [a, b, c]] of logs) { owner.set(k, 1); queue.push([a, b, c, 0, 1]); }
    for (let a = x0 - R; a <= x1 + R; a++) for (let b = Math.max(0, y0 - R); b <= y1 + R; b++) for (let c = z0 - R; c <= z1 + R; c++) {
      const k = key(a, b, c);
      if (!owner.has(k) && TreeFall.isLog(w.get(a, b, c))) { owner.set(k, 2); queue.push([a, b, c, 0, 2]); }
    }
    const leaves = [];
    for (let i = 0; i < queue.length; i++) {
      const [a, b, c, d, o] = queue[i];
      if (d >= R) continue;
      for (const [dx, dy, dz] of N6) {
        const p = a + dx, q = b + dy, r = c + dz, k = key(p, q, r);
        if (owner.has(k)) continue;
        const id = w.get(p, q, r);
        if (!TreeFall.isLeaf(id)) continue;
        owner.set(k, o); queue.push([p, q, r, d + 1, o]);
        if (o === 1) { leaves.push([p, q, r, id]); if (leaves.length > TREEFALL.maxLeaves) return false; }
      }
    }
    // 4) Hacia dónde cae: hacia donde mira el jugador, por el eje más cercano.
    const ax = Math.abs(dir.x) >= Math.abs(dir.z), fx = ax ? Math.sign(dir.x) || 1 : 0, fz = ax ? 0 : Math.sign(dir.z) || 1;
    // 5) Se quita del mundo (de una vez: se deshace y va por la red) y empieza a caer.
    const cells = [...logs.values(), ...leaves];
    g.bulk((put) => { for (const [a, b, c] of cells) put(a, b, c, B.AIR); });
    this.start(x, y, z, fx, fz, [...logs.values()], leaves);
    return true;
  }

  start(x, y, z, fx, fz, logs, leaves) {
    const g = this.g, px = x + 0.5 + fx * 0.5, py = y, pz = z + 0.5 + fz * 0.5;
    // Una sola malla con todo el árbol (sin las caras que se tocan), alrededor del punto donde gira (el canto del corte).
    const has = new Set(), key = (a, b, c) => a + ',' + b + ',' + c;
    const sw = typeof Seasons !== 'undefined' && g.time ? Seasons.weights(g.time) : [0, 1, 0, 0];
    const bare = sw[3] > 0.5;
    const shown = bare ? logs : logs.concat(leaves);
    for (const [a, b, c] of shown) has.add(key(a, b, c));
    const mb = new MeshBuilder(true, 256), box = { b: [0, 0, 0, 1, 1, 1], skip: -1, o: [0, 0, 0], s: [1, 1, 1] };
    const tint = [1 + 0.7 * sw[2], 1 - 0.1 * sw[2], 1 - 0.65 * sw[2]];   // (en otoño, las hojas pardas)
    for (const [a, b, c, id] of shown) {
      const def = BLOCKS[id], leaf = TreeFall.isLeaf(id);
      for (let fi = 0; fi < 6; fi++) {
        const [nx, ny, nz] = FACES[fi].dir;
        if (has.has(key(a + nx, b + ny, c + nz))) continue;
        const n0 = mb.colN;
        mb.boxFace(a - px, b - py, c - pz, fi, def.tex ? def.tex[fi] : 0, FACES[fi].shade, 0, box);
        if (leaf) for (let i = n0; i < mb.colN; i += 3) { mb.col[i] *= tint[0]; mb.col[i + 1] *= tint[1]; mb.col[i + 2] *= tint[2]; }
      }
    }
    const geo = g.carts.cargoGeometryFrom(mb), mat = g.movers.mat.clone();
    mat.color.setScalar(Math.max(0.2, g.brightnessAt(x, y + 1, z)));
    const group = new THREE.Mesh(geo, mat);
    group.position.set(px, py, pz);
    g.scene.add(group);
    // Lo largo que es (para lo deprisa que cae: un árbol alto tarda más).
    let top = 1;
    for (const [, b] of logs) top = Math.max(top, b - y + 1);
    const axis = new THREE.Vector3(fz, 0, -fx);
    this.list.push({ group, geo, mat, axis, px, py, pz, fx, fz, logs, leaves: bare ? [] : leaves, crop: leaves, th: 0.04, om: 0, L: top, x, y, z });
    // Cruje antes de irse abajo: más rato y más grave cuanto mayor es el árbol.
    const [far, pan] = g.debris.ear(px, py + 2, pz);
    Sound.giveWay('wood', logs.length * 3, far, pan);
  }

  // Dónde queda el centro de la celda (a, b, c) del árbol con el giro th.
  where(f, a, b, c, th) {
    const ca = Math.cos(th), sa = Math.sin(th);
    const rx = a + 0.5 - f.px, ry = b + 0.5 - f.py, rz = c + 0.5 - f.pz;
    const along = rx * f.fx + rz * f.fz, side = rx * f.fz - rz * f.fx;   // (side: lo que no cambia)
    const al2 = along * ca + ry * sa, up2 = -along * sa + ry * ca;
    return [f.px + al2 * f.fx + side * f.fz, f.py + up2, f.pz + al2 * f.fz - side * f.fx];
  }

  update(dt) {
    if (!this.list.length) return;
    const w = this.g.world;
    for (const f of this.list.slice()) {
      // Como un palo que se vuelca: cuanto más inclinado, más deprisa.
      const sub = Math.max(1, Math.ceil(dt / 0.01)), h = Math.min(dt, 0.1) / sub;
      let hit = false;
      for (let s = 0; s < sub && !hit; s++) {
        f.om += (1.5 * TREEFALL.g / Math.max(2, f.L)) * Math.sin(f.th) * h;
        const nth = Math.min(Math.PI / 2, f.th + f.om * h);
        // ¿Choca algún tronco con algo macizo?
        if (nth > 0.25) for (const [a, b, c] of f.logs) {
          const [qx, qy, qz] = this.where(f, a, b, c, nth), id = w.get(Math.floor(qx), Math.floor(qy - 0.3), Math.floor(qz));
          if (id !== B.AIR && BLOCKS[id] && BLOCKS[id].solid && !BLOCKS[id].liquid) { hit = true; break; }
        }
        if (!hit) f.th = nth;
        if (f.th >= Math.PI / 2) hit = true;
      }
      f.group.quaternion.setFromAxisAngle(f.axis, f.th);
      // A medio caer, la copa barre el aire; y los árboles grandes crujen otra vez.
      if (!f.swept && f.th > 0.45) {
        f.swept = true;
        const [tx, ty, tz] = this.where(f, f.x, f.y + f.L, f.z, f.th), [far, pan] = this.g.debris.ear(tx, ty, tz);
        Sound.swish(f.L, f.leaves.length, far, pan);
        if (f.L > 9) Sound.giveWay('wood', f.logs.length, far, pan);
      }
      if (hit) this.land(f);
    }
  }

  // Llega al suelo: el tronco se queda tumbado y las hojas se hacen pedazos.
  land(f) {
    const g = this.g, w = g.world;
    this.list.splice(this.list.indexOf(f), 1);
    g.scene.remove(f.group); f.geo.dispose(); f.mat.dispose();
    const free = (id) => id === B.AIR || (BLOCKS[id] && !BLOCKS[id].solid && !BLOCKS[id].liquid);
    const put = [], taken = new Set();
    for (const [a, b, c, id] of f.logs) {
      const [qx, qy, qz] = this.where(f, a, b, c, f.th);
      let X = Math.floor(qx), Y = Math.floor(qy), Z = Math.floor(qz);
      // (Si cae contra un escalón, se queda encima.)
      for (let n = 0; n < 4 && !free(w.get(X, Y, Z)); n++) Y++;
      if (!free(w.get(X, Y, Z))) continue;
      // (Hasta el suelo.)
      for (let n = 0; n < 24 && Y > 1 && free(w.get(X, Y - 1, Z)) && !taken.has(X + ',' + (Y - 1) + ',' + Z); n++) Y--;
      const k = X + ',' + Y + ',' + Z;
      if (taken.has(k)) continue;
      taken.add(k); put.push([X, Y, Z, id]);
    }
    if (put.length) g.bulk((p) => { for (const [X, Y, Z, id] of put) p(X, Y, Z, id); });
    // Pedazos de hoja y polvo donde golpea.
    const D = g.debris;
    if (D) {
      const n = Math.min(f.leaves.length, TREEFALL.leafBits);
      for (let i = 0; i < n; i++) {
        const [a, b, c, id] = f.leaves[Math.floor(Math.random() * f.leaves.length)], [qx, qy, qz] = this.where(f, a, b, c, f.th);
        D.spawn(qx, qy, qz, id, (Math.random() - 0.5) * 4, 1 + Math.random() * 3, (Math.random() - 0.5) * 4, 0.2 + Math.random() * 0.25);
      }
      for (let i = 0; i < Math.min(6, put.length); i++) { const [X, Y, Z, id] = put[Math.floor(Math.random() * put.length)]; D.dust(X, Y, Z, id); }
    }
    // El golpe: cada tronco, según lo deprisa que llega (la punta, más), y las hojas. Sound los junta en uno.
    for (const [a, b, c, id] of f.logs) { const [qx, qy, qz] = this.where(f, a, b, c, f.th); D.knock(qx, qy, qz, id, 1, Math.min(22, 3 + f.om * (b - f.y + 1))); }
    for (let i = 0; i < f.leaves.length; i += 4) { const [a, b, c, id] = f.leaves[i], [qx, qy, qz] = this.where(f, a, b, c, f.th); D.knock(qx, qy, qz, id, 0.8, Math.min(16, f.om * (b - f.y + 1))); }
    { const P = g.player.pos, far = Math.hypot(f.px - P.x, f.py - P.y, f.pz - P.z); g.shake(Math.min(0.12, f.logs.length * 0.006) * Math.max(0, 1 - far / 30), 0.4); }
    g.bag.felled(f.crop);   // (en survival, brotes: inventory.js)
    this.landed = (this.landed || 0) + 1;
  }
}
