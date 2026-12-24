'use strict';

// =====================================================================
//  Estaciones del año. Solo cambian cómo se ven los bloques (en el sombreador de los bloques: patchLighting, game.js):
//  el mundo no se toca, así que se puede cambiar de estación cuando se quiera y las partidas se guardan igual.
//   - Primavera: la hierba y las hojas, de un verde más vivo, con florecillas en la hierba y algunas en los árboles.
//   - Verano: como siempre.
//   - Otoño: las hojas de los árboles de hoja caduca, amarillas, naranjas o rojas (cada bloque la suya), y la hierba,
//     más parda.
//   - Invierno: los árboles de hoja caduca, casi sin hojas; y nieve encima de todo lo que da al cielo (tejados, suelo,
//     copas...; no bajo un techo, tampoco de cristal), menos junto a las antorchas, faroles y lava, donde se derrite. Nieva en vez de llover.
//  Con «Automática», las estaciones pasan solas: CONFIG.time.seasonDays días de juego cada una (y se funden una con la
//  siguiente en su último cuarto). Se guarda con el mundo (time.day, time.season).
// =====================================================================

const SEASON_NAMES = { auto: 'Automática', primavera: 'Primavera', verano: 'Verano', otono: 'Otoño', invierno: 'Invierno' };
const SEASON_ORDER = ['primavera', 'verano', 'otono', 'invierno'];
// Clase de cada casilla de textura (para el sombreador): 1 = hojas caducas, 2 = hojas perennes (abeto, pino...),
// 3 = hierba (arriba), 4 = plantas de hierba (hierba alta, helechos), 5 = lado del bloque de hierba.
const SEASON_CLS = { LEAVES: 1, EVERGREEN: 2, GRASS_TOP: 3, PLANT: 4, GRASS_SIDE: 5 };

const Seasons = {
  uniforms: { uSeason: { value: new THREE.Vector4(0, 1, 0, 0) }, uSeaLeaf: { value: 0 }, uSeasonCls: { value: null },
    uSeaRain: { value: null }, uSeaRainSize: { value: new THREE.Vector2(0, 0) } },

  // Casillas de textura de cada clase, deducidas de los bloques (nombre y forma).
  classTexture() {
    if (this.uniforms.uSeasonCls.value) return this.uniforms.uSeasonCls.value;
    const N = ATLAS_COLS, data = new Uint8Array(N * N * 4);
    const mark = (tile, cls) => {
      if (!(tile >= 0)) return;
      const col = tile % N, row = Math.floor(tile / N), i = ((N - 1 - row) * N + col) * 4;   // (en la textura, de abajo arriba)
      if (!data[i]) data[i] = cls;
    };
    for (let id = 1; id < BLOCKS.length; id++) {
      const d = BLOCKS[id];
      if (!d || !d.tex || d.liquid) continue;
      const n = d.name || '';
      if (id === B.GRASS) { mark(d.tex[2], SEASON_CLS.GRASS_TOP); for (const f of [0, 1, 4, 5]) mark(d.tex[f], SEASON_CLS.GRASS_SIDE); continue; }
      // (Los setos, siempre verdes todos: boj, tejo, laurel, aligustre, arrayán... Son bloques macizos: si se les quitaran hojas,
      // se vería a través el mundo por dentro. Sus arcos, conos, bolas y remates llevan la misma casilla.)
      if (/^Hojas\b|^Seto\b/.test(n)) { const cls = /^Seto\b|abeto|pino|ciprés|tejo|conífer/i.test(n) ? SEASON_CLS.EVERGREEN : SEASON_CLS.LEAVES; for (const t of d.tex) mark(t, cls); continue; }
      if (d.shape === 'cross' && /^(Hierba|Helecho|Hierba alta)/.test(n)) for (const t of d.tex) mark(t, SEASON_CLS.PLANT);
    }
    const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
    this.uniforms.uSeasonCls.value = tex;
    return tex;
  },

  // Cuánto de cada estación hay ahora: [primavera, verano, otoño, invierno] (suman 1).
  weights(time) {
    const w = [0, 0, 0, 0], decor = typeof Decor === 'undefined' ? null : Decor.mode(time);
    const mode = (decor && decor.season) || (time && time.season) || 'auto';   // (un modo de decoración trae su estación: decor.js)
    if (mode !== 'auto') { w[Math.max(0, SEASON_ORDER.indexOf(mode))] = 1; return w; }
    const days = Math.max(0.1, CONFIG.time.seasonDays || 3), pos = (((time.day || 0) + (time.t || 0)) / days) % 4;
    const i = Math.floor(pos), f = pos - i, k = f < 0.75 ? 0 : (f - 0.75) / 0.25, s = k * k * (3 - 2 * k);
    w[i] = 1 - s; w[(i + 1) % 4] += s;
    return w;
  },

  // La que más se nota ahora.
  current(time) { const w = this.weights(time); return SEASON_ORDER[w.indexOf(Math.max(...w))]; },

  // (uSeaLeaf: con algunos modos de decoración, los árboles no se quedan pelados en invierno: decor.js, leaves.)
  update(time) { const w = this.weights(time), M = typeof Decor === 'undefined' ? null : Decor.mode(time); this.uniforms.uSeaLeaf.value = (M && M.leaves) || 0; this.uniforms.uSeason.value.set(w[0], w[1], w[2], w[3]); return w; },

  // Hasta dónde baja la nieve en cada columna del mundo (World.rainTop), en una textura para el sombreador: lo que queda
  // debajo de un techo de cristal (invernaderos, cúpulas, lucernarios) tiene luz de cielo abierto, pero no nieve. Cada
  // punto, la altura + 1 en dos bytes. Se rehace solo en invierno y solo si ha cambiado algo. Sin mundo (null): nada tapa.
  updateRain(world) {
    const U = this.uniforms;
    if (!world) { this.rainWorld = null; U.uSeaRainSize.value.set(0, 0); return; }
    world.flushRain();
    if (this.rainWorld === world && this.rainVer === world.rainVer && this.iceVer === world.iceVer) return;
    const { sx, sz, rainMap } = world;
    let tex = U.uSeaRain.value;
    if (!tex || tex.image.width !== sx || tex.image.height !== sz) {
      if (tex) tex.dispose();
      tex = U.uSeaRain.value = new THREE.DataTexture(new Uint8Array(sx * sz * 4), sx, sz, THREE.RGBAFormat);
      tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
    }
    const d = tex.image.data;
    for (let i = 0; i < rainMap.length; i++) { const h = rainMap[i] + 1; d[i * 4] = h & 255; d[i * 4 + 1] = h >> 8; d[i * 4 + 2] = world.ice && world.ice[i] ? 255 : 0; }   // (y en el azul, si su agua está helada: winter.js)
    tex.needsUpdate = true;
    U.uSeaRainSize.value.set(sx, sz);
    this.rainWorld = world; this.rainVer = world.rainVer; this.iceVer = world.iceVer;
  },

  // El hielo de los estanques (winter.js), en el sombreador del agua: la superficie, con la textura del hielo, casi opaca y
  // con nieve a rodales.
  ice() {
    const N = ATLAS_COLS, t = BLOCKS[B.ICE].tex[2], u = (t % N).toFixed(1), v = (N - 1 - Math.floor(t / N)).toFixed(1);
    return `
  if (uSeason.w > 0.5 && uSeaRainSize.x > 0.0 && abs(normalize(cross(dFdx(vSeaPos), dFdy(vSeaPos))).y) > 0.9) {
    vec2 icC = floor(vSeaPos.xz);
    if (icC.x >= 0.0 && icC.y >= 0.0 && icC.x < uSeaRainSize.x && icC.y < uSeaRainSize.y && texture2D(uSeaRain, (icC + 0.5) / uSeaRainSize).b > 0.5 && seaOpen(vSeaPos.xz, floor(vSeaPos.y - 0.02)) > 0.5) {
      vec2 icP = floor(vSeaPos.xz * 16.0) / 16.0;
      vec4 icT = texture2D(map, (vec2(${u}, ${v}) + (floor(fract(vSeaPos.xz) * 16.0) + 0.5) / 16.0) / ${N.toFixed(1)});
      float icN = sin(icP.x * 0.9 + sin(icP.y * 0.7) * 1.7) + sin(icP.y * 1.1 + sin(icP.x * 0.6) * 1.9) + 0.9 * seaHash(vec3(icP, 3.0));
      float icS = smoothstep(1.0, 1.5, icN);
      diffuseColor = vec4(mix(mix(icT.rgb, vec3(0.8, 0.9, 1.0), 0.35), vec3(0.93, 0.95, 0.99), icS), mix(0.9, 1.0, icS));
    }
  }
`;
  },

  // El trozo de sombreador: se aplica al color de la textura, antes de la luz. vSeaPos: la posición en el mundo.
  vertex: 'varying vec3 vSeaPos;\nvarying vec3 vSeaEye;\n',
  vertexMain: '\n  vSeaPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n  vSeaEye = transpose(mat3(viewMatrix)) * (-mvPosition.xyz);',
  fragmentHead: 'uniform vec4 uSeason;\nuniform float uSeaLeaf;\nuniform sampler2D uSeasonCls;\nuniform sampler2D uSeaRain;\nuniform vec2 uSeaRainSize;\nvarying vec3 vSeaPos;\nvarying vec3 vSeaEye;\n' +
    'float seaHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }\n' +
    // ¿Le cae la nieve a la celda de altura y, en la columna de p (x, z)? 1 sí, 0 si tiene un techo encima (updateRain).
    'float seaOpen(vec2 p, float y) {\n  vec2 c = floor(p);\n  if (c.x < 0.0 || c.y < 0.0 || c.x >= uSeaRainSize.x || c.y >= uSeaRainSize.y) return 1.0;\n' +
    '  vec4 t = texture2D(uSeaRain, (c + 0.5) / uSeaRainSize);\n  return y + 0.5 > floor(t.r * 255.0 + 0.5) + floor(t.g * 255.0 + 0.5) * 256.0 - 1.0 ? 1.0 : 0.0;\n}\n',
  fragment() {
    const N = ATLAS_COLS.toFixed(1);
    return `
  if (uSeason.x + uSeason.z + uSeason.w > 0.003) {
    vec2 seaT = floor(vUv * ${N});
    float cls = floor(texture2D(uSeasonCls, (seaT + 0.5) / ${N}).r * 255.0 + 0.5);
    vec2 seaL = fract(vUv * ${N});
    // La cara: su normal (hacia la cámara: vSeaEye, sacada de la vista, porque a este material Three no le pasa cameraPosition) y el bloque al que pertenece (para dar a cada bloque su tono).
    vec3 seaN = normalize(cross(dFdx(vSeaPos), dFdy(vSeaPos)));
    if (dot(seaN, vSeaEye) < 0.0) seaN = -seaN;
    vec3 seaCell = floor(vSeaPos - seaN * 0.02);
    float hb = seaHash(seaCell), ht = seaHash(seaCell * 1.31 + vec3(floor(seaL * 16.0), 0.5));
    float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    bool seaTop = seaN.y > 0.9;
    if (cls > 0.5 && cls < 1.5) {
      // Hojas caducas. Otoño: amarillas, naranjas o rojas; invierno: pocas y pardas; primavera: verde vivo y alguna flor.
      vec3 au = hb < 0.33 ? vec3(1.0, 0.78, 0.22) : (hb < 0.72 ? vec3(0.95, 0.47, 0.12) : vec3(0.78, 0.18, 0.1));
      diffuseColor.rgb = mix(diffuseColor.rgb, au * lum * 2.3, uSeason.z);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.46, 0.37, 0.26) * lum * 2.0, uSeason.w * (1.0 - 0.85 * uSeaLeaf));
      if (ht < uSeason.w * mix(0.78, 0.12, uSeaLeaf)) diffuseColor.a = 0.0;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.95, 1.18, 0.82), uSeason.x);
      if (ht > 1.0 - 0.06 * uSeason.x) diffuseColor.rgb = hb < 0.5 ? vec3(1.0, 0.78, 0.88) : vec3(1.0, 0.98, 0.95);
    } else if (cls > 1.5 && cls < 2.5) {
      // Hojas perennes: en invierno, algo más oscuras.
      diffuseColor.rgb *= 1.0 - 0.15 * uSeason.w;
    } else if (cls > 2.5) {
      // Hierba: parda en otoño (y seca en invierno, la alta); en primavera, más verde y con florecillas encima.
      bool green = diffuseColor.g > diffuseColor.r * 1.08;
      if (green || cls > 3.5 && cls < 4.5) {
        vec3 dry = vec3(lum * 1.75, lum * 1.45, lum * 0.7);
        diffuseColor.rgb = mix(diffuseColor.rgb, dry, uSeason.z * 0.55 + (cls > 3.5 && cls < 4.5 ? uSeason.w * 0.8 : 0.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.92, 1.15, 0.85), uSeason.x);
      }
      // (Florecillas en primavera: solo en algunos bloques, a rodales, no salpicadas por todas partes.)
      if (cls < 3.5 && seaTop && hb < 0.22 && ht > 1.0 - 0.09 * uSeason.x) {
        float hf = seaHash(seaCell + vec3(floor(seaL * 16.0), 7.0));
        diffuseColor.rgb = hf < 0.3 ? vec3(1.0, 0.95, 0.35) : (hf < 0.55 ? vec3(1.0, 1.0, 1.0) : (hf < 0.8 ? vec3(0.95, 0.45, 0.7) : vec3(0.55, 0.6, 1.0)));
      }
      // Lado del bloque de hierba: con nieve, la franja de arriba, blanca.
      if (cls > 4.5 && seaL.y > 0.8 && uSeason.w > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.94, 0.98), uSeason.w * smoothstep(0.45, 0.7, vColor.r) * (1.0 - smoothstep(0.35, 0.65, vColor.g)) * seaOpen(vSeaPos.xz + seaN.xz * 0.5, seaCell.y));
    }
    // Nieve: en las caras de arriba que dan al cielo (bajo techo, la luz del cielo se queda en 0,6: SHADOW), menos donde calienta
    // una luz (antorchas, faroles, lava) y lo que tiene encima un techo de cristal (seaOpen: el cristal no da sombra).
    if (uSeason.w > 0.0 && seaTop) {
      float cov = uSeason.w * smoothstep(0.58, 0.68, vColor.r) * (1.0 - smoothstep(0.35, 0.65, vColor.g));
      if (cov > 0.0) cov *= seaOpen(vSeaPos.xz, seaCell.y);
      if (cov > 0.0) {
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.94, 0.99) * (0.93 + 0.07 * ht), cov);
        if (cls > 0.5 && cls < 1.5 && cov > 0.5) diffuseColor.a = 1.0;
      }
    }
  }
`;
  },
};
