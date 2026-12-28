'use strict';

// =====================================================================
//  Auroras boreales: cortinas de luz verde, turquesa y violeta que ondean por el norte (-z) en las noches despejadas de
//  invierno (seasons.js; también en los modos de decoración que traen su invierno). Van con la cámara, como las estrellas, y se
//  dibujan detrás de todo. Solo son para ver: no se guardan. Se quitan en Opciones > Gráficos (graphics.aurora).
// =====================================================================

class Aurora {
  constructor(game) {
    this.g = game; this.t = 0; this.k = 0; this.group = new THREE.Group(); this.group.visible = false;
    // Cada cortina: de qué ángulo a qué ángulo (0, el norte), a qué distancia, de qué altura a qué altura y cuánto brilla.
    for (const [a0, a1, r, y0, y1, k, seed] of [[-1.25, 1.05, 420, 95, 330, 1, 0], [-0.7, 1.5, 480, 150, 400, 0.6, 7.3], [-1.6, 0.3, 360, 70, 230, 0.55, 15.1]]) {
      const N = 180, u = [], ix = [];
      for (let i = 0; i <= N; i++) { u.push(i / N, 0, 0, i / N, 1, 0); if (i < N) { const n = i * 2; ix.push(n, n + 1, n + 2, n + 2, n + 1, n + 3); } }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(u, 3)); geo.setIndex(ix);
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
        uniforms: { uT: { value: 0 }, uK: { value: 0 }, uA: { value: new THREE.Vector4(a0, a1, r, seed) }, uY: { value: new THREE.Vector2(y0, y1) } },
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        vertexShader: `
          uniform float uT; uniform vec4 uA; uniform vec2 uY;
          varying vec2 vP;
          void main() {
            float u = position.x, s = uA.w;
            // Los pliegues: ondas de varios tamaños que se cruzan despacio.
            float a = mix(uA.x, uA.y, u) + 0.05 * sin(u * 23.0 + uT * 0.11 + s) + 0.018 * sin(u * 61.0 - uT * 0.23 + s);
            float r = uA.z * (1.0 + 0.16 * sin(u * 9.0 + uT * 0.07 + s) + 0.05 * sin(u * 31.0 - uT * 0.16 + s));
            float y = mix(uY.x, uY.y, position.y) + 26.0 * sin(u * 6.5 + uT * 0.05 + s) + 9.0 * sin(u * 19.0 - uT * 0.13);
            vP = position.xy;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(sin(a) * r, y, -cos(a) * r, 1.0);
            gl_Position.z = gl_Position.w * 0.99999;   // (en el infinito: el horizonte lejano la tapa)
          }`,
        fragmentShader: `
          uniform float uT, uK; uniform vec4 uA;
          varying vec2 vP;
          float h(float n) { return fract(sin(n * 127.1 + uA.w) * 43758.5453); }
          float noise(float x) { float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.0), f * f * (3.0 - 2.0 * f)); }
          void main() {
            float u = vP.x, v = vP.y;
            // Los rayos verticales, finos, y las zonas más y menos vivas, que se desplazan.
            float rays = 0.45 + 0.35 * noise(u * 150.0 + uT * 0.5) + 0.35 * noise(u * 47.0 - uT * 0.3);
            float zone = 0.25 + 0.75 * smoothstep(0.2, 0.75, noise(u * 7.0 + uT * 0.06));
            float tall = 0.55 + 0.45 * noise(u * 30.0 + uT * 0.2);
            float body = smoothstep(0.0, 0.09, v) * exp(-v * 3.2 / tall) * (1.0 - smoothstep(0.75, 1.0, v));
            float ends = smoothstep(0.0, 0.15, u) * (1.0 - smoothstep(0.85, 1.0, u));
            vec3 c = mix(vec3(0.22, 1.0, 0.45), vec3(0.15, 0.75, 0.75), smoothstep(0.08, 0.35, v));
            c = mix(c, vec3(0.62, 0.25, 0.95), smoothstep(0.28, 0.7, v));
            gl_FragColor = vec4(c * rays * zone * body * ends * uK, 1.0);
          }`,
      }));
      m.frustumCulled = false; m.renderOrder = -1.5; m.userData.k = k;
      this.group.add(m);
    }
    game.scene.add(this.group);
  }

  // winter: cuánto de invierno hay (0-1). st: el estado del cielo (Game.skyState).
  update(dt, st, eye, winter) {
    this.t += dt;
    const on = CONFIG.graphics.aurora !== false && !this.g.eyeLiquid, w = Math.max(0, Math.min(1, (winter - 0.4) / 0.4));
    // (Respira: unos ratos más viva que otros, sin llegar a irse del todo.)
    const wave = 0.68 + 0.22 * Math.sin(this.t * 0.043) + 0.1 * Math.sin(this.t * 0.19);
    this.k = on ? w * Math.max(0, (st.starAlpha - 0.25) / 0.75) * (1 - Math.min(1, (st.fog || 0) * 1.6)) * wave : 0;
    this.group.visible = this.k > 0.01;
    if (!this.group.visible) return;
    this.group.position.copy(eye);
    for (const m of this.group.children) { m.material.uniforms.uT.value = this.t; m.material.uniforms.uK.value = this.k * m.userData.k * 1.15; }
  }
}
