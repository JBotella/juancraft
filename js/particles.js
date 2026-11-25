'use strict';

// =====================================================================
//  Partículas: trocitos al romper bloques, humo, llamas y chispas.
//  Se dibujan todas a la vez como puntos con un trozo de textura del atlas.
// =====================================================================

class Particles {
  constructor(scene, texture, max) {
    this.max = max;
    this.n = 0;
    const F = (k) => new Float32Array(max * k);
    // Estado de cada partícula.
    this.p = F(3); this.v = F(3); this.life = F(1); this.maxLife = F(1);
    this.size = F(1); this.grow = F(1); this.grav = F(1); this.drag = F(1);
    this.uvr = F(4); this.col = F(3); this.kind = new Uint8Array(max); // 0 trozo, 1 humo, 2 llama/chispa, 3 burbuja, 4 gota, 5 hoja
    // Cuánto se ve (1: del todo). El humo, translúcido (SMOKE_ALPHA), y se va desvaneciendo; lo demás, opaco.
    this.alpha = F(1);
    // Atributos que van a la tarjeta gráfica.
    const g = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(F(3), 3);
    this.aUv = new THREE.BufferAttribute(F(4), 4);
    this.aCol = new THREE.BufferAttribute(F(3), 3);
    this.aSize = new THREE.BufferAttribute(F(1), 1);
    this.aAlpha = new THREE.BufferAttribute(F(1), 1);
    for (const a of [this.aPos, this.aUv, this.aCol, this.aSize, this.aAlpha]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos);
    g.setAttribute('aUv', this.aUv);
    g.setAttribute('aColor', this.aCol);
    g.setAttribute('aSize', this.aSize);
    g.setAttribute('aAlpha', this.aAlpha);
    g.setDrawRange(0, 0);
    this.uniforms = { map: { value: texture }, uScale: { value: 400 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: `
        attribute vec4 aUv; attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
        varying vec4 vUv; varying vec3 vColor; varying float vAlpha;
        uniform float uScale;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * uScale / -mv.z;
          vUv = aUv; vColor = aColor; vAlpha = aAlpha;
        }`,
      fragmentShader: `
        uniform sampler2D map;
        varying vec4 vUv; varying vec3 vColor; varying float vAlpha;
        void main() {
          vec2 uv = vUv.xy + vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y) * vUv.zw;
          vec4 c = texture2D(map, uv);
          if (c.a < 0.5) discard;
          // Translúcido por tramado: deja sin pintar una parte de los píxeles (fija en la pantalla), tanto más cuanto menos
          // se ve. Sin mezclas ni ordenar: no cuesta nada y va con el estilo de píxeles.
          if (vAlpha < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > vAlpha) discard;
          gl_FragColor = vec4(c.rgb * vColor, 1.0);
        }`,
    });
    this.mesh = new THREE.Points(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    scene.add(this.mesh);
    this.geometry = g;
  }

  setScale(viewportHeight, fovDeg) {
    this.uniforms.uScale.value = viewportHeight / (2 * Math.tan((fovDeg * Math.PI) / 360));
  }

  // o: {x, y, z, vx, vy, vz, life, size, grow, grav, drag, uv: [u0, v0, du, dv], r, g, b, kind}
  spawn(o) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.p[i * 3] = o.x; this.p[i * 3 + 1] = o.y; this.p[i * 3 + 2] = o.z;
    this.v[i * 3] = o.vx || 0; this.v[i * 3 + 1] = o.vy || 0; this.v[i * 3 + 2] = o.vz || 0;
    this.life[i] = this.maxLife[i] = o.life;
    this.size[i] = o.size; this.grow[i] = o.grow || 0; this.grav[i] = o.grav || 0; this.drag[i] = o.drag || 0;
    this.uvr.set(o.uv, i * 4);
    this.col[i * 3] = o.r; this.col[i * 3 + 1] = o.g; this.col[i * 3 + 2] = o.b;
    this.kind[i] = o.kind || 0;
    this.alpha[i] = o.alpha !== undefined ? o.alpha : this.kind[i] === 1 ? SMOKE_ALPHA : 1;
  }

  // Trozo aleatorio de 4x4 píxeles de una casilla del atlas.
  static tileBit(tile, px = 4) {
    const r = Textures.UVS[tile], full = r[2] - r[0], step = full / 16;
    const ox = ((Math.random() * (16 - px)) | 0) * step, oy = ((Math.random() * (16 - px)) | 0) * step;
    return [r[0] + ox, r[1] + oy, step * px, (r[3] - r[1]) / 16 * px];
  }
  static wholeTile(tile) {
    const r = Textures.UVS[tile];
    return [r[0], r[1], r[2] - r[0], r[3] - r[1]];
  }

  remove(i) {
    const j = --this.n;
    if (i === j) return;
    this.p.copyWithin(i * 3, j * 3, j * 3 + 3); this.v.copyWithin(i * 3, j * 3, j * 3 + 3);
    this.life[i] = this.life[j]; this.maxLife[i] = this.maxLife[j];
    this.size[i] = this.size[j]; this.grow[i] = this.grow[j]; this.grav[i] = this.grav[j]; this.drag[i] = this.drag[j];
    this.uvr.copyWithin(i * 4, j * 4, j * 4 + 4); this.col.copyWithin(i * 3, j * 3, j * 3 + 3);
    this.kind[i] = this.kind[j]; this.alpha[i] = this.alpha[j];
  }

  update(dt, world) {
    for (let i = 0; i < this.n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.remove(i); i--; continue; }
      const k = i * 3;
      this.v[k + 1] -= this.grav[i] * dt;
      const dr = Math.max(0, 1 - this.drag[i] * dt);
      this.v[k] *= dr; this.v[k + 1] *= dr; this.v[k + 2] *= dr;
      // Solo frenan los bloques enteros (las hogueras, losas o escaleras no).
      const blocked = (x, y, z) => { const d = BLOCKS[world.get(Math.floor(x), Math.floor(y), Math.floor(z))]; return d.opaque || (d.solid && d.shape === 'cube') || (d.door && !d.door.open) || (d.big && !d.big.open) || d.connect === 'pane'; };
      // Hojas y pétalos: caen despacio meciéndose de lado a lado y el viento los lleva (Particles.wind lo pone nature.js).
      if (this.kind[i] === 5) {
        const ph = this.p[k] * 0.9 + this.p[k + 2] * 0.7 + this.life[i] * 2.3, w = Particles.wind;
        this.v[k] = w.x + Math.sin(ph) * 0.45; this.v[k + 2] = w.z + Math.cos(ph * 1.3) * 0.45;
        this.v[k + 1] = -0.55 - 0.2 * Math.sin(ph * 2);
      }
      // Math.fround: la posición se guarda en un Float32Array, que redondea. Hay que mirar la que de verdad se va a guardar:
      // 47,9999999 está fuera del tronco de x = 48, pero guardado queda en 48,0, dentro (así se metían hojas en los troncos).
      const nx = Math.fround(this.p[k] + this.v[k] * dt), ny = Math.fround(this.p[k + 1] + this.v[k + 1] * dt), nz = Math.fround(this.p[k + 2] + this.v[k + 2] * dt);
      if (this.kind[i] === 5 && blocked(nx, ny, nz)) {
        // Contra una pared resbala hacia abajo; en el suelo se queda quieta hasta desaparecer.
        if (!blocked(this.p[k], ny, this.p[k + 2])) this.p[k + 1] = ny;
        else if (this.life[i] > 3) this.life[i] = 3;
        continue;
      }
      // Gotas: se acaban al caer al agua o al tocar el suelo.
      if (this.kind[i] === 4 && this.v[k + 1] < 0 && (blocked(nx, ny, nz) || BLOCKS[world.get(Math.floor(nx), Math.floor(ny), Math.floor(nz))].liquid)) { this.remove(i); i--; continue; }
      if (blocked(nx, ny, nz)) {
        if (this.kind[i] === 0) {
          // Los trozos se quedan en el suelo.
          this.v[k] *= 0.3; this.v[k + 2] *= 0.3; this.v[k + 1] = 0;
        } else if (this.kind[i] === 1 && !blocked(this.p[k], ny, this.p[k + 2])) {
          // El humo que roza una pared sigue subiendo en vertical (así sale por las chimeneas).
          this.v[k] = 0; this.v[k + 2] = 0; this.p[k + 1] = ny;
        } else { this.remove(i); i--; continue; } // contra un techo, o una llama: desaparece
      } else { this.p[k] = nx; this.p[k + 1] = ny; this.p[k + 2] = nz; }
      // Burbujas: se mecen al subir y revientan al salir del agua.
      if (this.kind[i] === 3) {
        const bx = Math.floor(this.p[k]), by = Math.floor(this.p[k + 1]), bz = Math.floor(this.p[k + 2]);
        const top = by + (BLOCKS[world.get(bx, by + 1, bz)].liquidKind === 'water' ? 1 : 0.88);
        if ((BLOCKS[world.get(bx, by, bz)].liquidKind !== 'water' && !world.wetAt(bx, by, bz)) || this.p[k + 1] > top) { this.remove(i); i--; continue; }
        this.v[k] += (Math.random() - 0.5) * 6 * dt; this.v[k + 2] += (Math.random() - 0.5) * 6 * dt;
      }
      // Dentro de un conducto de chimenea el humo va por el centro del tiro.
      const cd = this.kind[i] === 1 ? BLOCKS[world.get(Math.floor(this.p[k]), Math.floor(this.p[k + 1]), Math.floor(this.p[k + 2]))] : null;
      if (cd && cd.chimneyCap && this.p[k + 1] - Math.floor(this.p[k + 1]) > 0.5) {
        if (Math.abs(this.v[k]) + Math.abs(this.v[k + 2]) > 0.05) { this.p[k + 1] = Math.floor(this.p[k + 1]) + 0.55; this.v[k + 1] = 0; continue; }
        // Remate con tapa: el humo sale por los huecos laterales.
        const a = Math.random() * Math.PI * 2;
        this.v[k] = Math.cos(a) * 0.9; this.v[k + 2] = Math.sin(a) * 0.9; this.v[k + 1] = 0.35;
        this.p[k + 1] = Math.floor(this.p[k + 1]) + 0.55;
      } else if (cd && cd.flue) {
        // Conducto que se une (blocks-v12.js): sube donde puede; si no, va de lado hacia la salida (FLUE12.route).
        const bx = Math.floor(this.p[k]), by = Math.floor(this.p[k + 1]), bz = Math.floor(this.p[k + 2]);
        const get = (a, b, c) => world.get(a, b, c), m = FLUE12.maskAt(get, bx, by, bz), e = Math.min(1, dt * 6);
        const cx = bx + 0.5, cy = by + 0.5, cz = bz + 0.5, vx = this.v[k], vz = this.v[k + 2], moving = Math.abs(vx) + Math.abs(vz) > 0.3;
        this.life[i] = Math.max(this.life[i], 1.5);
        this.size[i] = Math.min(this.size[i], 0.3);
        if ((m & 16) || (!moving && this.p[k + 1] - by < 0.5)) {
          // Subiendo (o hasta la mitad, antes de girar): al centro del tiro.
          this.p[k] += (cx - this.p[k]) * e; this.p[k + 2] += (cz - this.p[k + 2]) * e;
          this.v[k] = 0; this.v[k + 2] = 0; this.v[k + 1] = Math.max(this.v[k + 1], 1.2);
        } else {
          const came = moving ? (Math.abs(vx) > Math.abs(vz) ? (vx > 0 ? 1 : 3) : (vz > 0 ? 2 : 0)) : -1;
          const d = FLUE12.route(get, bx, by, bz, came < 0 ? -1 : (came + 2) % 4);
          if (d < 0) { this.life[i] = Math.min(this.life[i], 0.4); this.v[k] = 0; this.v[k + 1] = 0; this.v[k + 2] = 0; }
          else {
            this.v[k] = DIR_XZ[d][0] * 1.3; this.v[k + 2] = DIR_XZ[d][1] * 1.3; this.v[k + 1] = 0;
            this.p[k + 1] += (cy - this.p[k + 1]) * e;
            if (DIR_XZ[d][0]) this.p[k + 2] += (cz - this.p[k + 2]) * e; else this.p[k] += (cx - this.p[k]) * e;
          }
        }
      } else if (cd && cd.chimney) {
        const cx = Math.floor(this.p[k]) + 0.5, cz = Math.floor(this.p[k + 2]) + 0.5;
        this.p[k] = cx + Math.max(-0.18, Math.min(0.18, this.p[k] - cx));
        this.p[k + 2] = cz + Math.max(-0.18, Math.min(0.18, this.p[k + 2] - cz));
        this.v[k] = 0; this.v[k + 2] = 0;
        this.life[i] = Math.max(this.life[i], 1.5); // no se apaga a mitad del tiro
        this.size[i] = Math.min(this.size[i], 0.3); // que no asome por las paredes del conducto
      }
      this.size[i] += this.grow[i] * dt;
    }
    // Copiar a los atributos.
    this.aPos.array.set(this.p.subarray(0, this.n * 3));
    this.aUv.array.set(this.uvr.subarray(0, this.n * 4));
    this.aCol.array.set(this.col.subarray(0, this.n * 3));
    for (let i = 0; i < this.n; i++) {
      // Las llamas se encogen al final de su vida; el humo, poco, y se desvanece (desde la mitad de su vida).
      const fade = this.kind[i] === 0 ? 1 : this.kind[i] === 5 ? Math.min(1, this.life[i] / 1.5) : Math.min(1, this.life[i] / (this.maxLife[i] * 0.35));
      const smoke = this.kind[i] === 1;
      this.aSize.array[i] = this.size[i] * (smoke ? 0.6 + 0.4 * fade : fade);
      this.aAlpha.array[i] = smoke ? this.alpha[i] * Math.min(1, this.life[i] / (this.maxLife[i] * 0.5)) : this.alpha[i];
    }
    for (const a of [this.aPos, this.aUv, this.aCol, this.aSize, this.aAlpha]) a.needsUpdate = true;
    this.geometry.setDrawRange(0, this.n);
  }

  clear() { this.n = 0; this.geometry.setDrawRange(0, 0); }
}
Particles.wind = { x: 0, z: 0 }; // viento para las hojas que caen (lo mueve nature.js)
// Cuánto se ve el humo al salir (luego se desvanece): más, parecía denso, como algodón.
const SMOKE_ALPHA = 0.55;
