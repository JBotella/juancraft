'use strict';

// =====================================================================
//  Vida del campo: luciérnagas de noche y sonidos de la naturaleza (pájaros de día; grillos,
//  ranas y búhos de noche). Depende del bioma donde estás, de la hora y de si llueve.
//  Es solo adorno: no se guarda con la partida y cada jugador lo ve y lo oye por su cuenta.
// =====================================================================

// Cuánto de cada cosa hay en cada bioma (0 = nada, 1 = lo normal). Orden de BIOME en worldgen.js:
//            llanura bosque abedul oscuro taiga tundra desierto sabana jungla pantano cerezal
const NATURE_BIOMES = {
  birds:     [0.6, 1.0, 1.0, 0.7, 0.5, 0.1, 0.1, 0.6, 1.2, 0.5, 1.0],
  crickets:  [1.0, 0.7, 0.7, 0.5, 0.2, 0.0, 0.5, 1.0, 1.0, 0.6, 0.8],
  frogs:     [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.4, 1.0, 0.0],
  owls:      [0.1, 0.5, 0.4, 1.0, 0.8, 0.2, 0.0, 0.1, 0.3, 0.3, 0.3],
  fireflies: [0.45, 0.6, 0.5, 0.6, 0.0, 0.0, 0.0, 0.0, 0.7, 1.0, 0.6],
  leaves:    [0.4, 1.0, 1.0, 1.0, 0.3, 0.1, 0.0, 0.6, 0.8, 0.6, 2.5], // hojas que caen (en el cerezal, pétalos)
};

function natureSmooth(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

// Cuánto se oye o se ve de cada cosa ahora (0 a ~1,7). bw: peso de cada bioma alrededor (suma 1);
// t: hora del cielo (0 amanecer, 0,25 mediodía, 0,5 atardecer, 0,75 medianoche); rain: 0-1.
function natureMix(bw, t, rain) {
  const sunH = Math.sin(t * Math.PI * 2);
  const day = natureSmooth(-0.05, 0.3, sunH), night = 1 - natureSmooth(-0.3, 0.02, sunH);
  const near = (c) => { const d = Math.abs(((t - c) % 1 + 1.5) % 1 - 0.5); return Math.max(0, 1 - d / 0.08); };
  const dawn = near(0.02), dusk = near(0.5);       // coro del amanecer; ranas al anochecer
  const dry = 1 - Math.min(1, rain * 1.6);          // con lluvia callan pájaros y grillos y no salen luciérnagas
  const sum = (k) => { let s = 0; for (let i = 0; i < bw.length; i++) if (bw[i]) s += bw[i] * NATURE_BIOMES[k][i]; return s; };
  return {
    birds: sum('birds') * day * (1 + 1.2 * dawn) * dry,
    crickets: sum('crickets') * night * dry,
    frogs: sum('frogs') * Math.max(night, dusk) * (1 - 0.3 * Math.min(1, rain)), // a las ranas la lluvia no las calla
    owls: sum('owls') * night * dry,
    fireflies: sum('fireflies') * night * dry,
    leaves: sum('leaves'),
  };
}

// Suelo de una columna para posar una luciérnaga: lo más alto que sea suelo de verdad (no hojas ni
// adornos) con aire encima, o la superficie del agua. Devuelve la y del primer hueco libre, o -1.
function natureGround(world, x, z) {
  if (x < 0 || z < 0 || x >= world.sx || z >= world.sz) return -1;
  const top = Math.min(world.sy - 2, world.heightMap[z * world.sx + x]);
  for (let y = top; y >= Math.max(0, top - 30); y--) {
    const d = BLOCKS[world.get(x, y, z)];
    if (d.liquidKind === 'water') return y + 1;
    if (d.liquidKind) return -1;                       // lava: aquí no
    if (d.solid && d.opaque !== false) return BLOCKS[world.get(x, y + 1, z)].solid ? -1 : y + 1;
  }
  return -1;
}

// Lo más que baja el centro del arcoíris bajo el horizonte (radianes): 20°.
const RAINBOW_MAX_DIP = 20 * Math.PI / 180;

class Nature {
  constructor(game) {
    this.g = game;
    this.time = 0;
    this.mix = natureMix([1], 0.25, 0);
    this.mixT = 0;
    this.next = { birds: 3, crickets: 1, frogs: 2, owls: 8 };
    this.makeFireflies();
    this.makeRainbow();
    this.leafAcc = 0;
    this.windA = Math.random() * Math.PI * 2;
    this.rainPeak = 0;  // lo más fuerte que ha llovido en este chaparrón (para saber cuándo acaba uno de verdad)
    this.rb = null;     // arcoíris en curso: { age, life }
  }

  makeFireflies() {
    const MAX = this.max = 140;
    // Punto de luz: núcleo pequeño y brillante con un halo suave alrededor (sin bordes: nada de píxeles sueltos).
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d'), grad = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.12, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.3, 'rgba(255,255,255,0.35)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = grad; x.fillRect(0, 0, 64, 64);
    const geo = new THREE.BufferGeometry();
    this.ffPos = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3);
    this.ffCol = new THREE.BufferAttribute(new Float32Array(MAX * 4), 4);
    this.ffPos.setUsage(THREE.DynamicDrawUsage); this.ffCol.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.ffPos); geo.setAttribute('color', this.ffCol);
    geo.setDrawRange(0, 0);
    this.ffPoints = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.75, sizeAttenuation: true, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, fog: true }));
    this.ffPoints.frustumCulled = false; this.ffPoints.renderOrder = 4;
    this.g.scene.add(this.ffPoints);
    this.ff = []; // { ax, ay, az, p1, p2, p3, ph, period, life, fade }
  }

  reset() { this.ff.length = 0; this.ffPoints.geometry.setDrawRange(0, 0); this.rb = null; this.rainPeak = 0; if (this.bow) this.bow.visible = false; }

  // Peso de cada bioma en un círculo alrededor del jugador: así el paso de un bioma a otro es gradual.
  biomeWeights(px, pz) {
    const w = this.g.world, out = new Array(NATURE_BIOMES.birds.length).fill(0);
    const pts = [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]];
    for (const [dx, dz] of pts) {
      const b = w.biomeAt(Math.floor(px + dx), Math.floor(pz + dz));
      if (b >= 0 && b < out.length) out[b] += 1 / pts.length;
    }
    return out;
  }

  update(dt, eye) {
    const g = this.g, w = g.world;
    if (!w || !eye) return;
    this.time += dt;
    // La mezcla (bioma, hora, lluvia) cambia despacio: se recalcula dos veces por segundo.
    this.mixT -= dt;
    if (this.mixT <= 0) {
      this.mixT = 0.5;
      const st = g.skyState();
      const bw = this.biomeWeights(eye.x, eye.z);
      this.mix = natureMix(bw, st.t, g.weather ? g.weather.intensity : 0);
      this.mix.jungle = bw[BIOME.JUNGLE] > 0.4; // en la jungla, pájaros de otro tipo
      // Bajo tierra no llega nada; bajo techo se oye apagado; con la cabeza bajo el agua, nada.
      const ex = Math.floor(eye.x), ey = Math.floor(eye.y), ez = Math.floor(eye.z);
      const inside = ex >= 0 && ez >= 0 && ex < w.sx && ez < w.sz && !w.isLit(ex, ey, ez);
      const deep = inside && ey < w.heightMap[ez * w.sx + ex] - 8;
      this.hear = g.eyeLiquid || (g.weather && g.weather.dry) ? 0 : deep ? 0 : inside ? 0.35 : 1;
      this.checkRainbow(st, bw);
    }
    this.updateSounds(dt);
    this.updateFireflies(dt, eye);
    this.updateLeaves(dt, eye);
    this.updateRainbow(dt, eye);
  }

  // ---------- Hojas y pétalos que caen ----------
  static isLeaf(id) {
    if (!Nature.leafIds) {
      Nature.leafIds = new Set();
      for (const d of Object.values(BLOCKS)) if (d && d.name && /^Hojas/.test(d.name) && d.shape === 'cube') Nature.leafIds.add(d.id);
    }
    return Nature.leafIds.has(id);
  }

  updateLeaves(dt, eye) {
    const g = this.g, w = g.world, wth = g.weather || { intensity: 0, stormLevel: 0 };
    // Viento: cambia de dirección muy despacio y sopla más con lluvia y tormenta.
    this.windA += (Math.random() - 0.5) * dt * 0.2;
    const ws = 0.2 + 1.2 * wth.intensity + 1.6 * (wth.stormLevel || 0);
    Particles.wind.x = Math.cos(this.windA) * ws; Particles.wind.z = Math.sin(this.windA) * ws;
    if (CONFIG.graphics.fallingLeaves === false || !CONFIG.graphics.particles || !g.particles) return;
    const rate = this.mix.leaves * (1 + wth.intensity + 2 * (wth.stormLevel || 0));
    if (rate <= 0) return;
    // Se miran columnas al azar alrededor; donde hay copa con aire debajo, a veces se suelta una hoja.
    this.leafAcc += dt * 40;
    for (; this.leafAcc >= 1; this.leafAcc--) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 16;
      const x = Math.floor(eye.x + Math.cos(a) * r), z = Math.floor(eye.z + Math.sin(a) * r);
      if (x < 0 || z < 0 || x >= w.sx || z >= w.sz || Math.random() > Math.min(1, 0.2 * rate)) continue;
      const top = Math.min(w.sy - 1, w.heightMap[z * w.sx + x]);
      for (let y = top; y > top - 8 && y > 0; y--) {
        const id = w.get(x, y, z);
        if (!Nature.isLeaf(id)) continue;
        const below = BLOCKS[w.get(x, y - 1, z)];
        if (below.solid || below.liquid) continue;
        const l = g.brightnessAt(x, y - 1, z);
        g.particles.spawn({ x: x + Math.random(), y: y - 0.05, z: z + Math.random(), life: 22, size: 0.13 + Math.random() * 0.07,
          uv: Particles.tileBit(BLOCKS[id].tex[0], 3), r: l, g: l, b: l, kind: 5 });
        break;
      }
    }
  }

  // ---------- Arcoíris ----------
  // Dos arcos (el principal y uno secundario más tenue con los colores al revés) a 42° y 51° del punto
  // opuesto al sol, como uno de verdad. Va pegado a la cámara, como el sol: parece infinitamente lejos.
  makeRainbow() {
    const ring = (inner, outer, rev, alpha) => {
      const SEG = 192, pos = [], band = [], idx = [], R = 380;
      for (let i = 0; i <= SEG; i++) {
        const f = (i / SEG) * Math.PI * 2;
        for (const [th, b] of [[inner, 0], [outer, 1]]) {
          const t = th * Math.PI / 180;
          pos.push(Math.sin(t) * Math.cos(f) * R, Math.sin(t) * Math.sin(f) * R, Math.cos(t) * R);
          band.push(b);
        }
        if (i < SEG) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('band', new THREE.Float32BufferAttribute(band, 1));
      geo.setIndex(idx);
      const mat = new THREE.ShaderMaterial({
        uniforms: { uAlpha: { value: 0 }, uMax: { value: alpha }, uRev: { value: rev } },
        vertexShader: `
          attribute float band; varying float vBand; varying vec3 vDir;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vDir = wp.xyz - cameraPosition; vBand = band;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fragmentShader: `
          uniform float uAlpha; uniform float uMax; uniform float uRev;
          varying float vBand; varying vec3 vDir;
          void main() {
            float t = mix(vBand, 1.0 - vBand, uRev);           // 0 = por dentro (violeta), 1 = por fuera (rojo)
            float h = (1.0 - t) * 0.76;
            vec3 c = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
            c = mix(vec3(1.0), c, 0.88);                         // colores suaves, no de neón
            float edge = sin(3.14159 * vBand);                   // bordes difuminados
            float horizon = smoothstep(-0.01, 0.08, normalize(vDir).y); // se desvanece al llegar al horizonte
            gl_FragColor = vec4(c, edge * edge * horizon * uAlpha * uMax);
          }`,
        transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, // mezcla normal: sobre el cielo claro se ven los colores
      });
      const m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false; m.renderOrder = -1;
      return m;
    };
    this.bow = new THREE.Group();
    this.bowMain = ring(39.8, 42.6, 0, 0.55);
    this.bowSecond = ring(50.2, 53.8, 1, 0.18);
    this.bow.add(this.bowMain, this.bowSecond);
    this.bow.visible = false;
    this.g.scene.add(this.bow);
    this.bowAxis = new THREE.Vector3(0, 0, 1);
    this.bowDir = new THREE.Vector3();
  }

  // ¿Acaba de terminar un chaparrón con el sol fuera? Entonces sale un arcoíris. Antes solo salía con el sol bajo
  // (por la mañana o por la tarde) y el 85 % de las veces: con días de 20 minutos y lluvias cada 13, se veía uno
  // cada hora y pico de juego, y casi siempre a la espalda. Ahora sale siempre que hay sol (ver updateRainbow).
  checkRainbow(st, bw) {
    const wth = this.g.weather;
    if (!wth) return;
    const rain = wth.intensity;
    this.rainPeak = Math.max(this.rainPeak, rain);
    if (this.rb && rain > 0.3) this.rb.life = Math.min(this.rb.life, this.rb.age + 8); // vuelve a llover: se va
    if (rain > 0.12 || this.rainPeak < 0.6) return;
    this.rainPeak = 0;
    const sunH = Math.sin(st.t * Math.PI * 2);
    const snowy = (bw[BIOME.SNOWY] || 0) + (bw[BIOME.DESERT] || 0) > 0.5; // allí no llueve: nieva o nada
    if (sunH > 0.03 && !snowy) this.startRainbow();
  }

  startRainbow(life = 240) { this.rb = { age: 0, life }; }

  updateRainbow(dt, eye) {
    const g = this.g, rb = this.rb;
    if (!rb || CONFIG.graphics.rainbow === false) { this.bow.visible = false; if (rb && CONFIG.graphics.rainbow === false) this.rb = null; return; }
    rb.age += dt;
    if (rb.age >= rb.life) { this.rb = null; this.bow.visible = false; return; }
    const st = g.skyState(), a = st.sunAngle, sunH = Math.sin(a);
    // Aparece en unos segundos, se va despacio, y se apaga si el sol se pone.
    const k = natureSmooth(0, 12, rb.age) * natureSmooth(0, 40, rb.life - rb.age) *
      natureSmooth(0.0, 0.08, sunH) * natureSmooth(0.05, 0.2, Math.abs(Math.cos(a))) * // justo a mediodía el arco cambia de lado: ahí se apaga un momento
      (1 - Math.min(1, (g.weather ? g.weather.intensity : 0) * 2.5)) * (1 - Math.min(1, st.fog || 0)) * (g.eyeLiquid ? 0 : 1);
    this.bow.visible = k > 0.003;
    if (!this.bow.visible) return;
    this.bowMain.material.uniforms.uAlpha.value = this.bowSecond.material.uniforms.uAlpha.value = k;
    // De espaldas al sol: el centro del arco es el punto opuesto al sol (bajo el horizonte). En la realidad, con
    // el sol a más de 42° el arco queda entero bajo el horizonte; aquí el centro no baja de 20°, para que el arco
    // asome siempre bien por encima del suelo y de los árboles (la cima, a 22° como poco).
    const down = Math.min(Math.asin(Math.max(-1, Math.min(1, sunH))), RAINBOW_MAX_DIP);
    this.bowDir.set(-Math.sign(Math.cos(a) || 1) * Math.cos(down), -Math.sin(down), 0);
    this.bow.quaternion.setFromUnitVectors(this.bowAxis, this.bowDir);
    this.bow.position.copy(eye);
  }

  // ---------- Sonidos ----------
  updateSounds(dt) {
    if (CONFIG.audio.natureSounds === false || !this.g.playing || !this.hear || this.g.eyeLiquid) return;
    const m = this.mix, n = this.next;
    // Segundos entre cantos con todo a tope; con menos, más espaciados.
    const EVERY = { birds: 2.2, crickets: 0.55, frogs: 1.8, owls: 16 };
    for (const k in EVERY) {
      n[k] -= dt;
      if (n[k] > 0) continue;
      const lvl = m[k];
      if (lvl < 0.03) { n[k] = 1 + Math.random(); continue; }
      // Cada animal suena a una distancia distinta: más o menos fuerte y a un lado u otro.
      const vol = Math.min(1, lvl) * (0.35 + Math.random() * 0.65) * this.hear;
      Sound.nature(k === 'birds' && m.jungle ? 'jungle' : k, vol, Math.random() * 1.6 - 0.8);
      n[k] = EVERY[k] * (0.4 + Math.random() * 1.2) / Math.max(0.2, Math.min(1.5, lvl));
    }
  }

  // ---------- Luciérnagas ----------
  updateFireflies(dt, eye) {
    const g = this.g, w = g.world, on = CONFIG.graphics.fireflies !== false;
    this.ffPoints.visible = on;
    if (!on) { if (this.ff.length) this.reset(); return; }
    const R = 22, want = Math.round(Math.min(1.3, this.mix.fireflies) * 100);
    // Faltan: salen unas pocas cada vez (no aparecen todas de golpe al anochecer).
    for (let k = 0; k < 3 && this.ff.length < Math.min(want, this.max); k++) {
      const a = Math.random() * Math.PI * 2, r = 3 + Math.sqrt(Math.random()) * (R - 3);
      const x = Math.floor(eye.x + Math.cos(a) * r), z = Math.floor(eye.z + Math.sin(a) * r);
      const y = natureGround(w, x, z);
      if (y < 0 || Math.abs(y - eye.y) > 30) continue;
      this.ff.push({
        ax: x + Math.random(), ay: y + 0.3 + Math.random() * 2.2, az: z + Math.random(),
        p1: Math.random() * 6.3, p2: Math.random() * 6.3, p3: Math.random() * 6.3,
        ph: Math.random() * 6.3, period: 2 + Math.random() * 3.5, life: 25 + Math.random() * 40, fade: 0,
      });
    }
    const P = this.ffPos.array, C = this.ffCol.array, T = this.time, extra = this.ff.length - want;
    let m = 0;
    for (let i = this.ff.length - 1; i >= 0; i--) {
      const f = this.ff[i];
      f.life -= dt;
      // Sobran (amanece, llueve) o se acabó su rato: se apaga poco a poco y desaparece.
      const leaving = f.life <= 0 || i < extra || Math.hypot(f.ax - eye.x, f.az - eye.z) > R * 1.4;
      f.fade = Math.max(0, Math.min(1, f.fade + (leaving ? -dt : dt) * 0.8));
      if (leaving && f.fade <= 0) { this.ff.splice(i, 1); continue; }
      // Vuelo lento y errático alrededor de su sitio; el sitio también se desplaza un poco.
      f.ax += Math.sin(T * 0.13 + f.p1) * dt * 0.25; f.az += Math.cos(T * 0.11 + f.p2) * dt * 0.25;
      const x = f.ax + Math.sin(T * 0.5 + f.p1) * 0.9, y = f.ay + Math.sin(T * 0.7 + f.p2) * 0.45, z = f.az + Math.cos(T * 0.45 + f.p3) * 0.9;
      if (BLOCKS[w.get(Math.floor(x), Math.floor(y), Math.floor(z))].solid) continue; // no se meten en los bloques
      // Parpadeo: destellos cortos con ratos apagada, cada una a su ritmo.
      const s = Math.max(0, Math.sin(T * 6.283 / f.period + f.ph)), glow = s * s;
      P[m * 3] = x; P[m * 3 + 1] = y; P[m * 3 + 2] = z;
      C[m * 4] = 0.8; C[m * 4 + 1] = 1; C[m * 4 + 2] = 0.35; C[m * 4 + 3] = (0.18 + 0.82 * glow) * f.fade; // apagadas siguen viéndose un poco
      if (++m >= this.max) break;
    }
    this.ffPoints.geometry.setDrawRange(0, m);
    this.ffPos.needsUpdate = this.ffCol.needsUpdate = true;
  }
}
