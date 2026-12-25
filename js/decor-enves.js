'use strict';

// =====================================================================
//  Modo Del Revés (se apunta en DECOR_MODES, de decor.js): tu mismo mundo visto por detrás, como un tapiz del revés. Enredaderas
//  que brillan por el suelo, hilos sueltos que suben de tejados y árboles, puertas cosidas, hilachas que ascienden, una
//  penumbra de color ocre a cualquier hora y relámpagos rojos que alumbran lo lejano.
// =====================================================================

const ENVES = {
  seam: [1, 0.58, 0.16], root: [0.62, 0.07, 0.05], cord: [0.72, 0.56, 0.34], wine: [0.5, 0.13, 0.22], moss: [0.36, 0.4, 0.16], bone: [0.8, 0.72, 0.56], dark: [0.13, 0.08, 0.07], tin: [0.66, 0.6, 0.5],
  sky: new THREE.Color(0.2, 0.115, 0.075), light: new THREE.Color(0.56, 0.35, 0.31), rip: new THREE.Color(0.85, 0.16, 0.1), blaze: new THREE.Color(1.25, 0.62, 0.52), red: [1, 0.06, 0.04], flash: 0, open: 0,

  *tile(D, P, cx, cz) {
    const w = D.g.world, x1 = Math.min(w.sx, cx + DECOR_CFG.tile), z1 = Math.min(w.sz, cz + DECOR_CFG.tile);
    for (let z = cz; z < z1; z++, yield) for (let x = cx; x < x1; x++) {
      const y = D.top(x, z);
      if (y < 1) continue;
      const kind = D.kinds[w.get(x, y, z)];
      if (kind === DK.BUILT) { this.frays(D, P, x, y, z); if (this.inside(D, P, x, y, z)) yield; }
      else if (kind === DK.EVERGREEN || kind === DK.LEAF) { if (D.hash(x, 41, z) < 0.3) this.thread(D, P, x, y, z, 1.2 + 2.6 * D.hash(x, 42, z)); }
      this.seams(D, P, x, z);
      for (let q = y; q > 0; q--) if (D.kinds[w.get(x, q, z)] === DK.DOOR) this.sewnDoor(D, P, x, q, z);
    }
  },

  // Un hilo suelto que sube ondulando desde lo alto de (x, y, z); algunos acaban en un nudo que brilla.
  thread(D, P, x, y, z, len, u = 0.5, v = 0.5) {
    const r = D.hash(x, 43, z), a = r * Math.PI * 2, N = 5, c = [this.cord, this.wine, this.moss, this.bone][(r * 40 | 0) % 4];
    D.light(P, x, y + 1, z); P.at(x, y, z);
    const at = (i) => { const k = i / N, s = Math.sin(k * 4 + a) * 0.22 * k * len * 0.6; return [u + Math.cos(a) * s, 0.95 + k * len, v + Math.sin(a) * s]; };
    for (let i = 0; i < N; i++) P.bar(at(i), at(i + 1), 0.035 - i * 0.004, c, 0, 0b110000);
    if (r < 0.35) P.bulb(at(N), this.seam, D.hash(x, 44, z), 0.13);
  },

  // Los tejados se deshilachan por el borde.
  frays(D, P, x, y, z) {
    for (let d = 0; d < 4; d++) {
      if (D.hash(x * 4 + d, 45, z) > 0.4 || !D.edge(x, z, d, y) || !D.profile(x, y, z, d)) continue;
      const [dx, dz] = DIR_XZ[d];
      this.thread(D, P, x, y, z, 0.8 + 2.4 * D.hash(x, 46, z), 0.5 + dx * 0.42, 0.5 + dz * 0.42);
      return;
    }
  },

  // Dentro de los edificios (lo que hay bajo un tejado, piso a piso, hasta el suelo): cordones trenzados que trepan por las
  // paredes y cruzan los techos, hebras que cuelgan y costuras por el suelo. Cada cordón sale solo de su línea de pared, así
  // que sigue de un bloque al siguiente sin cortarse. true si ha puesto algo.
  inside(D, P, x, top, z) {
    const w = D.g.world, full = (a, b, c) => BLOCKS[w.get(a, b, c)].opaque, H = (a, b, c) => D.hash(a, b, c), T = Math.PI * 2;
    return D.rooms(P, x, top, z, (y, room) => {
      for (const d of room.walls) {
        const [dx] = DIR_XZ[d], at = room.at(d), t = dx ? z : x, line = dx ? x : z;
        // Los que suben.
        const r = H(x * 4 + d, 51, z);
        if (r < 0.34) {
          const u = (v) => 0.5 + 0.3 * Math.sin((y + v) * 1.3 + r * 60), c = r < 0.17 ? this.wine : this.cord, g = 0.035 + 0.12 * r;
          for (let i = 0; i < 3; i++) P.bar(at(u(i / 3), i / 3), at(u((i + 1) / 3), (i + 1) / 3), g, c, 0, 0b110000);
          for (let i = 0; i < 3; i++) { const a = (i + 0.5) / 3; P.bar(at(u(a) - g * 1.3, a - 0.05, 0.05 + g), at(u(a) + g * 1.3, a + 0.05, 0.05 + g), 0.014, this.bone); }   // (la trenza)
          const q = H(x * 4 + d, y, z);
          if (q < 0.6) { const k = q < 0.3 ? -1 : 1, e = [u(0.5) + k * 0.28, 0.72]; P.bar(at(u(0.5), 0.5), at(...e), 0.02, c); P.bar(at(...e), at(e[0] + k * 0.1, 1.02), 0.013, c); }
          if (q > 0.86) P.bulb(at(u(0.5), 0.5, 0.12), this.seam, (q * 7) % 1, 0.1);
        }
        // Los que van a lo largo de la pared.
        const s = H(line * 4 + d, 52, y);
        if (s < 0.3) { const v = (k) => 0.5 + 0.28 * Math.sin((t + k) * 0.9 + s * 90); for (let i = 0; i < 2; i++) P.bar(at(i / 2, v(i / 2), 0.04), at((i + 1) / 2, v((i + 1) / 2), 0.04), 0.03, s < 0.15 ? this.moss : this.wine, 0, 0b110000); }
      }
      if (room.ceil) {
        // El techo: cordones que lo cruzan y hebras que cuelgan (sin llegar al suelo).
        const c = H(x, 53, y), e = H(z, 54, y), wave = (t, k) => 0.5 + 0.3 * Math.sin(t * 0.8 + k * 70);
        if (c < 0.22) P.bar([wave(z, c), 0.95, 0], [wave(z + 1, c), 0.95, 1], 0.05, this.wine, 0, 0b110000);
        if (e < 0.22) P.bar([0, 0.96, wave(x, e)], [1, 0.96, wave(x + 1, e)], 0.04, this.cord, 0, 0b110000);
        const h = H(x * 3, y, z * 3);
        if (h < 0.3) {
          const free = w.get(x, y - 1, z) === B.AIR ? 1 : 0, l = (0.25 + 2 * h) * (free ? 1 : 0.7), a = h * 20 * T, p = (k) => [0.5 + Math.cos(a) * 0.12 * Math.sin(k * 5), 1 - k * l, 0.5 + Math.sin(a) * 0.12 * Math.sin(k * 5)];
          for (let i = 0; i < 3; i++) P.bar(p(i / 3), p((i + 1) / 3), 0.022 - i * 0.005, [this.cord, this.wine, this.bone][(h * 100 | 0) % 3], 0, 0b110000);
          if (h < 0.09) P.bulb(p(1), this.seam, h * 10, 0.1);
        }
      }
      if (room.floor) {
        // El suelo: una enredadera cada nueve bloques, solo entre paredes (no bajo un alero).
        const closed = DIR_XZ.every(([a, b]) => { for (let i = 1; i <= 24; i++) { const q = BLOCKS[w.get(x + a * i, y, z + b * i)]; if (q.solid || q.door) return true; } return false; });
        if (closed) this.vine(D, P, x, z, 9, true, (a, c) => (w.get(a, y, c) === B.AIR && full(a, y - 1, c) ? y : null));
      }
    });
  },

  // Enredaderas del suelo: líneas que brillan y serpentean sin cortarse, a lo largo (cada 26 bloques) y a lo ancho (cada 34).
  bend: (t) => Math.round(3 * Math.sin(t * 0.23) + 4 * Math.sin(t * 0.09 + 1)),
  seams(D, P, x, z) {
    for (const [n, alongZ] of [[26, true], [34, false]]) this.vine(D, P, x, z, n, alongZ, (a, c) => this.street(D, a, c));
  },
  // La altura del suelo de la calle en (x, z), también bajo árboles, aleros y tejados; null si no hay (agua, fuera del mundo).
  street(D, x, z) {
    const w = D.g.world, full = (y) => BLOCKS[w.get(x, y, z)].opaque;
    if (x < 0 || z < 0 || x >= w.sx || z >= w.sz) return null;
    for (let y = Math.max(w.heightMap[z * w.sx + x], w.rainTop(x, z)); y > 0; y--) {
      const id = w.get(x, y, z), d = BLOCKS[id], k = D.kinds[id];
      if (d.liquid) return null;
      if (id === B.AIR || k === DK.LEAF || k === DK.EVERGREEN || k === DK.LOG || k === DK.DOOR) continue;
      if (k === DK.BUILT && !(full(y - 1) && full(y - 2))) continue;   // (hueco por debajo: un tejado o un techo)
      if (d.opaque) return y + 1;
      if (!d.solid) continue;
      // Losas, escalones...: lo que ocupe la celda de lado a lado. Una valla o un poste, no.
      const h = Math.max(0, ...(w.shapeBoxes(x, y, z, id) || FULL_BOX).filter((q) => !q.m && q.b[0] < 0.07 && q.b[2] < 0.07 && q.b[3] > 0.93 && q.b[5] > 0.93).map((q) => q.b[4]));
      if (h) return y + Math.min(1, h);
    }
    return null;
  },
  // El trozo que pasa por (x, z) de la enredadera que se repite cada n bloques. Va de celda en celda por los lados, y las dos
  // celdas de un lado calculan el mismo punto: así nunca se corta. floor(x, z): la altura del suelo, o null. En un desnivel
  // (hasta tres bloques), sube por la pared.
  vine(D, P, x, z, n, alongZ, floor) {
    const u = alongZ ? x : z, t = alongZ ? z : x, mod = (a, m) => ((a % m) + m) % m;
    // En la fila t entra por el sitio de la fila anterior (from) y va de lado hasta el suyo (0), por donde pasa a la siguiente.
    const from = this.bend(t) - this.bend(t - 1), r = mod(u + this.bend(t) + (n >> 1), n) - (n >> 1);
    if (r < Math.min(0, from) || r > Math.max(0, from)) return;
    const h = floor(x, z);
    if (h === null) return;
    const side = Math.sign(from), IN = r === from ? [0, -1] : [side, 0], OUT = r === 0 ? [0, 1] : [-side, 0];
    // El punto por donde cruza un lado: sale de las coordenadas del lado, no de las de la celda.
    const cross = ([a, b]) => { const s = 0.24 * Math.sin((a ? t * 2.3 + Math.max(u, u + a) * 1.7 : Math.max(t, t + b) * 1.9 + n)); return a ? [0.5 + a / 2, 0.5 + s] : [0.5 + s, 0.5 + b / 2]; };
    const at = (p, y) => (alongZ ? [p[0], y, p[1]] : [p[1], y, p[0]]), g = 0.05, lift = 0.035, glow = 1.01 + 0.98 * mod(t * 0.07, 1);
    const p0 = cross(IN), p1 = cross(OUT), N = 4;
    const curve = (k) => [0, 1].map((e) => (1 - k) * (1 - k) * p0[e] + 2 * k * (1 - k) * 0.5 + k * k * p1[e]);
    // (Las barras se montan un poco en la siguiente: que no se abra hueco en las curvas.)
    const bar = (a, b, r, c, l) => { const d = [0, 1, 2].map((e) => b[e] - a[e]), k = r * 0.6 / (Math.hypot(...d) || 1); P.bar(a.map((v, e) => v - d[e] * k), b.map((v, e) => v + d[e] * k), r, c, l); };
    // Dos capas: el cuerpo, de un rojo que se ve siempre igual, y encima un filamento por el que corre el brillo. (Solo con el
    // brillo, donde se apaga se confunde con la hierba y de lejos parece cortada.)
    const vein = (a, b, o) => { bar(a, b, g, this.root, 1); bar(a.map((v, e) => v + o[e]), b.map((v, e) => v + o[e]), g * 0.5, this.seam, glow); };
    P.at(x, h, z);
    for (let i = 0; i < N; i++) vein(at(curve(i / N), lift), at(curve((i + 1) / N), lift), [0, g * 0.7, 0]);
    // El desnivel con la celda siguiente, pegado a la pared por el lado bajo.
    const X = x + (alongZ ? OUT[0] : OUT[1]), Z = z + (alongZ ? OUT[1] : OUT[0]), H = floor(X, Z);
    if (H !== null && H !== h && Math.abs(H - h) <= 3) {
      const o = H > h ? -0.04 : 0.04, q = [p1[0] + OUT[0] * o, p1[1] + OUT[1] * o];
      const k = Math.sign(o) * g * 0.7;
      vein(at(q, lift + Math.min(0, H - h)), at(q, lift + Math.max(0, H - h)), alongZ ? [OUT[0] * k, 0, OUT[1] * k] : [OUT[1] * k, 0, OUT[0] * k]);
    }
    // Zarcillos a los lados y algún nudo.
    D.light(P, x, Math.ceil(h - 1e-3), z);
    const f = D.hash(x, 61, z), m = curve(0.5);
    if (f < 0.6) { const k = f < 0.3 ? -1 : 1, e = [m[0] + k * 0.27, m[1] + 0.12]; bar(at(m, 0.025), at(e, 0.025), 0.024, this.wine); bar(at(e, 0.025), at([e[0] + k * 0.06, e[1] + 0.2], 0.025), 0.016, this.wine); }
    if (mod(t, 6) === 0 && r === 0) P.bulb(at(m, lift), this.seam, mod(t * 0.07, 1), 0.16);
  },

  // Puertas de la calle: cosidas con tres aspas de cordel grueso.
  sewnDoor(D, P, x, y, z) {
    const s = D.doorSpot(x, y, z);
    if (!s) return;
    D.light(P, x + s.dx, y, z + s.dz); P.at(x + 0.5 + s.dx * s.off, y, z + 0.5 + s.dz * s.off);
    this.crosses(P, (u, v, o) => [s.dz * u + s.dx * o, v, -s.dx * u + s.dz * o], [-0.65, -0.05, 0.55], 0.36);
  },
  // Aspas a las alturas ys. at(u, v, o): a lo ancho, a lo alto y hacia fuera.
  crosses(P, at, ys, r) {
    for (const v of ys) {
      P.bar(at(-r, v - 0.2, 0.05), at(r, v + 0.2, 0.05), 0.03, this.bone); P.bar(at(-r, v + 0.2, 0.08), at(r, v - 0.2, 0.08), 0.03, this.wine);
      for (const k of [-1, 1]) for (const q of [-0.2, 0.2]) P.cube(at(k * r, v + q, 0.05), 0.09, this.dark);
      P.bulb(at(0, v, 0.1), this.seam, 0.3 + v * 0.3, 0.07);
    }
  },

  // Un dedal, por sombrero.
  hat(P) {
    P.box([-0.29, -0.04, -0.29, 0.29, 0.05, 0.29], this.tin); P.box([-0.25, 0.05, -0.25, 0.25, 0.24, 0.25], this.tin); P.box([-0.21, 0.24, -0.21, 0.21, 0.38, 0.21], this.tin);
    for (let i = 0; i < 3; i++) for (const h of [0.1, 0.18]) for (const k of [-1, 1]) { P.cube([-0.15 + i * 0.15, h, k * 0.25], 0.035, this.dark); P.cube([k * 0.25, h, -0.15 + i * 0.15], 0.035, this.dark); }
  },

  // Trenes: el morro, cosido.
  train(P, S, kind, front) {
    if (!S.force) return;
    const y = kind === 'vapor' ? 1.95 : 1.4;
    for (const k of S.both ? [1, -1] : [1]) this.crosses(P, (u, v, o) => [u * k, y + v, k * (front(y) + o)], [0], 0.45);
  },

  // El aire: ocre y corto de vista, de día y de noche (de noche, más oscuro). Sin sol ni estrellas.
  air(st) {
    const k = 0.35 + 0.65 * Math.min(1, st.daylight);
    st.skyColor.copy(ENVES.sky).multiplyScalar(k); st.light.copy(ENVES.light).multiplyScalar(k);
    st.daylight *= 0.35; st.starAlpha = 0; st.fog = Math.max(st.fog, 0.65); st.fogFar = 65;
    st.skyColor.lerp(ENVES.rip, ENVES.flash * 0.35); st.light.lerp(ENVES.blaze, ENVES.flash * 0.85);
    // (Un desgarrón del cielo: la niebla se abre casi del todo y se ve lo lejano, iluminado; siempre queda algo de bruma.)
    st.fogFar += ENVES.open * 420;
  },

  // Tormenta: cada pocos segundos el cielo se descose. Un rayo rojo, en zigzag y con sus puntadas, que se abre
  // de arriba abajo, alumbra un momento y se apaga; luego, el trueno.
  storm(D, dt) {
    const g = D.g, R = Math.random;
    // La luz: cada descarga sube casi de golpe y cae deprisa; debajo, un resplandor que tarda en apagarse. La niebla la sigue,
    // rápida al abrirse y lenta al cerrarse.
    if (this.strokes) {
      const t = (this.age += dt);
      let f = 0.4 * Math.min(1, t / 0.05) * Math.exp(-t / 0.75);
      for (const [at, k] of this.strokes) if (t > at) f = Math.max(f, k * Math.min(1, (t - at) / 0.03) * Math.exp(-Math.max(0, t - at - 0.03) / 0.16));
      this.flash = f;
      if (t > 5) { this.strokes = null; this.flash = 0; }
    }
    this.open += (this.flash - this.open) * (1 - Math.exp(-dt * (this.flash > this.open ? 25 : 3)));
    if (!this.strokes && this.open < 0.002) this.open = 0;
    if (this.bolt) { this.bolt.t += dt; this.bolt.mesh.visible = this.flash > 0.1; const m = this.bolt.mesh, n = m.geometry.index.count; m.geometry.setDrawRange(0, Math.ceil(n / 36 * Math.min(1, this.bolt.t / 0.12)) * 36); if (this.bolt.t > 1.1) this.stop(D, true); return; }
    this.wait = (this.wait === undefined ? 4 : this.wait) - dt;
    if (this.wait > 0) return;
    this.wait = 7 + R() * 14;
    const P = new DecorPad(), v = g.camera.getWorldDirection(new THREE.Vector3()), d = 70 + R() * 80, p = g.player.pos,
      a = R() < 0.7 ? Math.atan2(v.z, v.x) + (R() - 0.5) * 1.4 : R() * Math.PI * 2,   // (casi siempre, hacia donde se mira)
      side = [-Math.sin(a), Math.cos(a)];
    this.rend(P, 0, 75, 9, 1);
    const mesh = P.mesh(D);
    if (!this.halo) { this.halo = D.skyGlow.clone(); this.halo.size = 16; this.halo.onBeforeCompile = D.skyGlow.onBeforeCompile; this.halo.customProgramCacheKey = D.skyGlow.customProgramCacheKey; }
    mesh.material = D.skyMat; mesh.children.forEach((q) => { q.material = this.halo; }); mesh.position.set(p.x + Math.cos(a) * d, Math.max(p.y, g.world.sy * 0.5) + 5, p.z + Math.sin(a) * d); mesh.rotation.y = Math.atan2(-side[1], side[0]);
    g.scene.add(mesh); this.bolt = { mesh, t: 0 }; this.age = 0;
    this.strokes = [[0, 1], [0.14 + R() * 0.1, 0.55 + R() * 0.3]]; if (R() < 0.5) this.strokes.push([0.36 + R() * 0.14, 0.4 + R() * 0.3]);   // (cuándo y con qué fuerza)
    Sound.thunder(d);
  },
  // Un trozo de desgarrón (en el plano x-y), de arriba abajo desde (x, y), con n tramos; de él salen otros más finos.
  rend(P, x, y, n, k) {
    const R = Math.random;
    for (let i = 0; i < n; i++) {
      const X = x + (R() - 0.5) * 13 * k, Y = y - (4 + R() * 6) * k;
      P.bar([x, y, 0], [X, Y, 0], 0.6 * k, this.red, 1); P.gp.push((x + X) / 2, (y + Y) / 2, 0); P.gc.push(...this.red, 1);
      const c = [(x + X) / 2, (y + Y) / 2]; P.bar([c[0] - 1.8 * k, c[1] - 0.5, 0.3], [c[0] + 1.8 * k, c[1] + 0.5, 0.3], 0.16 * k, [1, 0.5, 0.42], 1);
      if (k === 1 && R() < 0.4) this.rend(P, X, Y, 3, 0.55);
      x = X; y = Y;
    }
  },
  stop(D, keep) { if (this.bolt) { D.g.scene.remove(this.bolt.mesh); D.free(this.bolt.mesh); this.bolt = null; } if (!keep) { this.flash = this.open = 0; this.strokes = null; this.wait = undefined; } },

  // Ceniza que flota meciéndose y alguna hilacha que sube, alrededor del jugador, también bajo techo.
  drift(D, dt) {
    const g = D.g, p = g.player.pos, w = g.world, R = Math.random, room = !w.isLit(Math.floor(p.x), Math.floor(p.y + 1), Math.floor(p.z)), k = room ? 0.45 : 1;   // (bajo techo, más cerca)
    this.t = Math.min(0.5, (this.t || 0) + dt);
    for (; this.t > 0.012 / k; this.t -= 0.012 / k) {
      const x = p.x + (R() - 0.5) * 24 * k, y = p.y + (room ? R() * 4 : (R() - 0.35) * 11), z = p.z + (R() - 0.5) * 24 * k, X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
      if (!w.inBounds(X, Y, Z) || w.get(X, Y, Z) !== B.AIR) continue;
      const out = w.isLit(X, Y, Z);
      if (R() < 0.85) {
        const l = (0.55 + 0.4 * R()) * (0.5 + 0.5 * g.lightUniforms.uSkyLight.value.r) * (out ? 1 : 0.6);
        g.particles.spawn({ x, y, z, vx: out ? 0.25 + (R() - 0.5) * 0.7 : (R() - 0.5) * 0.25, vy: (R() - 0.65) * 0.5, vz: (R() - 0.5) * 0.7, life: 5 + R() * 4, size: (0.07 + R() * 0.09) * (out ? 1 : 0.55), uv: Particles.tileBit(BLOCKS[B.SNOW].tex[2]), r: l * 1.1, g: l, b: l * 0.88, kind: 2 });
        continue;
      }
      const c = [this.cord, this.wine, this.moss][R() * 3 | 0];
      g.particles.spawn({ x, y, z, vx: (R() - 0.5) * 0.3, vy: 0.5 + R() * 0.7, vz: (R() - 0.5) * 0.3, life: 4 + R() * 3, size: 0.05 + R() * 0.05, uv: Particles.wholeTile(T_SPARK), r: c[0], g: c[1], b: c[2] });
    }
  },
};

DECOR_MODES.enves = {
  name: 'Del Revés', icon: '🌩️', season: 'otono', ground: true, bolt: 0xff2a1c,
  about: 'Tu mundo visto por detrás, como un tapiz del revés: penumbra a cualquier hora, ceniza en el aire, relámpagos rojos que descosen el cielo, enredaderas que brillan en el suelo, tejados que se deshilachan hacia arriba, puertas cosidas y cordones que invaden los edificios por dentro. Siempre en otoño.',
  tile: (D, P, x, z) => ENVES.tile(D, P, x, z), hat: (P) => ENVES.hat(P), train: (P, S, k, f) => ENVES.train(P, S, k, f), air: ENVES.air, drift: (D, dt) => ENVES.drift(D, dt), tick: (D, dt) => ENVES.storm(D, dt), stop: (D) => ENVES.stop(D),
};
