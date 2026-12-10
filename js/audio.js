'use strict';

// =====================================================================
//  Sonido generado por código (Web Audio): no hace falta ningún archivo.
//  Modos: 'todo' (efectos + música), 'efectos' (sin música), 'silencio'.
// =====================================================================

const SOUND_MODES = { todo: 'Efectos y música', efectos: 'Solo efectos', silencio: 'Silencio' };

// Material sonoro de un bloque, deducido de su nombre si no se indica con def.sound.
function soundMaterial(def) {
  if (!def) return 'stone';
  if (def.sound) return def.sound;
  const n = def.name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (/cristal|hielo|panel|linterna marina|piedra luminosa/.test(n)) return 'glass';
  if (/lana|alfombra|cama|vela/.test(n)) return 'cloth';
  if (/arena/.test(n)) return 'sand';
  if (/grava/.test(n)) return 'gravel';
  if (/nieve/.test(n)) return 'snow';
  if (def.plant || def.liquid || /hierba|tierra|hojas|brote|flor|champi|rosa|diente|arcilla|musgo|helecho|barro|cactus|cana|calabaza|sandia/.test(n)) return 'grass';
  if (/madera|tablon|tronco|abedul|abeto|roble|jungla|acacia|cerezo|mangle|librer|mesa|puerta|trampilla|valla de|escalera de mano|cofre|cartel|cuadro|hoguera/.test(n)) return 'wood';
  if (/hierro|oro|diamante|esmeralda|farol|barrotes|cobre|lapis/.test(n)) return 'metal';
  return 'stone';
}

const Sound = (() => {
  let ctx = null, master = null, sfx = null, music = null, noiseBuf = null, reverb = null;
  let mode = 'todo';
  const loops = {};
  let nextPhrase = 0;
  let nextCrackle = 0, nextDrip = 0;

  // Parámetros por material: filtro del ruido, duración y un "golpe" grave opcional.
  const MAT = {
    stone: { type: 'bandpass', f: 1500, q: 0.9, dur: 0.11, g: 0.55, thump: 0 },
    wood: { type: 'bandpass', f: 650, q: 1.4, dur: 0.13, g: 0.6, thump: 150 },
    grass: { type: 'lowpass', f: 2200, q: 0.5, dur: 0.12, g: 0.45, thump: 0 },
    sand: { type: 'highpass', f: 2500, q: 0.4, dur: 0.14, g: 0.35, thump: 0 },
    gravel: { type: 'bandpass', f: 900, q: 0.5, dur: 0.15, g: 0.5, thump: 0 },
    snow: { type: 'lowpass', f: 1400, q: 0.3, dur: 0.16, g: 0.35, thump: 0 },
    cloth: { type: 'lowpass', f: 900, q: 0.3, dur: 0.12, g: 0.4, thump: 0 },
    glass: { type: 'highpass', f: 3000, q: 0.7, dur: 0.1, g: 0.4, thump: 0 },
    metal: { type: 'bandpass', f: 2600, q: 6, dur: 0.18, g: 0.35, thump: 0 },
  };

  try { const m = localStorage.getItem('mcrf.sound'); if (m && SOUND_MODES[m]) mode = m; } catch (e) { /* sin almacenamiento */ }

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.connect(ctx.destination);
    sfx = ctx.createGain(); sfx.gain.value = CONFIG.audio.soundVolume; sfx.connect(master);
    music = ctx.createGain(); music.gain.value = CONFIG.audio.musicVolume; music.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Reverberación sencilla para la música.
    reverb = ctx.createConvolver();
    const ir = ctx.createBuffer(2, ctx.sampleRate * 3, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const ch = ir.getChannelData(c);
      for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / ch.length, 3);
    }
    reverb.buffer = ir;
    reverb.connect(music);
    nextPhrase = ctx.currentTime + 8;
    applyMode();
  }

  function applyMode() {
    if (!ctx) return;
    master.gain.value = mode === 'silencio' ? 0 : 1;
    music.gain.value = mode === 'todo' ? CONFIG.audio.musicVolume : 0;
  }

  function cycleMode() {
    const order = ['todo', 'efectos', 'silencio'];
    mode = order[(order.indexOf(mode) + 1) % order.length];
    try { localStorage.setItem('mcrf.sound', mode); } catch (e) { /* sin almacenamiento */ }
    applyMode();
    return mode;
  }

  // Ráfaga de ruido filtrado (la base de casi todos los efectos).
  function burst(p, gain, dur, rate = 1, dest = sfx, when = 0) {
    if (!ctx || mode === 'silencio') return;
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.playbackRate.value = rate;
    const f = ctx.createBiquadFilter();
    f.type = p.type; f.frequency.value = p.f * rate; f.Q.value = p.q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
  }

  function tone(freq, dur, gain, type = 'sine', dest = sfx, when = 0, attack = 0.005) {
    if (!ctx || mode === 'silencio') return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = type; o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.05);
  }

  // kind: 'break' | 'place' | 'step'
  function block(kind, material) {
    const p = MAT[material] || MAT.stone;
    const rate = 0.85 + Math.random() * 0.3;
    if (kind === 'step') {
      // Pasos: suaves y apagados (sin agudos) y con un golpecito grave en los suelos duros.
      const v = CONFIG.audio.stepVolume;
      burst({ type: 'lowpass', f: Math.min(900, p.f * 0.55), q: 0.5 }, p.g * 0.3 * v, p.dur * 0.75, rate);
      if (material === 'stone' || material === 'wood' || material === 'metal' || material === 'gravel') tone((70 + Math.random() * 30) * rate, 0.07, 0.1 * v);
      return;
    }
    const big = kind === 'break';
    burst(p, p.g * (big ? 1 : 0.7), p.dur * (big ? 1.8 : 1.1), rate);
    if (p.thump) tone(p.thump * rate, 0.12, 0.25);
    if (material === 'glass' && big) for (let i = 0; i < 5; i++) tone(2000 + Math.random() * 3000, 0.15, 0.06, 'sine', sfx, i * 0.02);
    if (material === 'metal') tone(900 * rate, 0.25, 0.05, 'triangle');
  }

  // Trueno: crujido si cae cerca y retumbo grave; llega más tarde y más flojo cuanto más lejos (dist en bloques).
  function thunder(dist) {
    const delay = Math.min(4, dist / 60), v = Math.max(0.15, 1 - dist / 160);
    if (dist < 50) burst({ type: 'highpass', f: 900, q: 0.5 }, 0.6 * v, 0.35, 1, sfx, delay);
    burst({ type: 'lowpass', f: 160, q: 0.7 }, 0.9 * v, 2.6, 0.5, sfx, delay + 0.05);
    burst({ type: 'lowpass', f: 90, q: 0.5 }, 0.7 * v, 3.2, 0.4, sfx, delay + 0.4);
  }

  // Ruido filtrado con el filtro barriendo de f0 a f1 y ataque a medida (para el agua).
  function waterNoise(type, f0, f1, q, gain, attack, dur, when = 0, rate = 1) {
    if (!ctx || mode === 'silencio') return;
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.playbackRate.value = rate;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(sfx);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  }

  // Tono que se desliza de f0 a f1: las gotas y las burbujas suenan así (el "plip" del agua sube de tono).
  function waterChirp(f0, f1, dur, gain, when = 0) {
    if (!ctx || mode === 'silencio') return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(g); g.connect(sfx); o.start(t); o.stop(t + dur + 0.05);
  }

  // Chapuzón; s (0-1), la fuerza: según lo rápido que se cae. Por partes, como uno de verdad:
  // el golpe contra el agua (un chasquido que se apaga hacia los graves y un golpe sordo), el "gluc" de la cavidad
  // de aire que se cierra (un tono que sube), el agua que se levanta y vuelve a caer (un rumor ancho) con las gotas
  // que caen después (muchos "plip" cortos y agudos, más al principio) y unas burbujas graves al final.
  function splash(s = 0.6) {
    s = Math.max(0.15, Math.min(1, s));
    const r = () => Math.random();
    waterNoise('bandpass', 3200, 500, 0.7, 0.25 + 0.45 * s, 0.002, 0.16 + 0.1 * s);
    waterChirp(130, 45, 0.25, 0.25 + 0.35 * s);
    waterChirp(180 + 80 * r(), 650 + 350 * r(), 0.08 + 0.04 * s, 0.12 + 0.18 * s, 0.03 + 0.03 * r());
    if (s > 0.4) waterChirp(260 + 120 * r(), 900 + 400 * r(), 0.07, 0.1 * s, 0.09 + 0.04 * r());
    waterNoise('bandpass', 1400, 800, 0.45, 0.12 + 0.3 * s, 0.04, 0.45 + 0.7 * s, 0.02);
    waterNoise('lowpass', 700, 250, 0.4, 0.1 + 0.2 * s, 0.05, 0.6 + 0.5 * s, 0.04);
    const drops = Math.round(5 + 22 * s), span = 0.5 + 0.8 * s;
    for (let i = 0; i < drops; i++) {
      const f = 700 + 1900 * r();
      waterChirp(f, f * (1.4 + 0.6 * r()), 0.025 + 0.03 * r(), (0.03 + 0.06 * s) * (0.5 + r()), 0.12 + span * r() * r());
    }
    for (let i = 0; i < 2 + Math.round(3 * s); i++) { const f = 140 + 220 * r(); waterChirp(f, f * 2.2, 0.06, 0.05 + 0.05 * s, 0.35 + 0.8 * r()); }
  }
  function door(open) { burst({ type: 'bandpass', f: 500, q: 2 }, 0.5, 0.15, open ? 1.1 : 0.9); tone(open ? 120 : 95, 0.12, 0.2); }
  function click() { burst({ type: 'bandpass', f: 3000, q: 3 }, 0.4, 0.04); }
  function fizz() { burst({ type: 'highpass', f: 3000, q: 0.3 }, 0.25, 0.6); }
  // Chasquido de la leña: un clic corto y agudo, sin estridencias, a veces doble.
  function crackle(v) {
    const g = (0.03 + Math.random() * 0.05) * v;
    burst({ type: 'bandpass', f: 1800 + Math.random() * 1600, q: 1.2 }, g, 0.025 + Math.random() * 0.03, 1);
    if (Math.random() < 0.3) burst({ type: 'bandpass', f: 1500 + Math.random() * 1500, q: 1.2 }, g * 0.7, 0.02, 1, sfx, 0.04 + Math.random() * 0.05);
  }

  // Gota de agua: un «plic» corto que sube de tono (como la burbuja que hace al caer) y, a veces, un chapoteo flojo.
  // DRIP_VOL: su volumen (a 1 sonaban algo altas).
  const DRIP_VOL = 0.5;
  function drip(v) {
    if (!ctx || mode === 'silencio') return;
    v *= DRIP_VOL;
    const t = ctx.currentTime, f0 = 500 + Math.random() * 900;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * (1.5 + Math.random() * 0.6), t + 0.045);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime((0.025 + Math.random() * 0.03) * v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.07);
    o.connect(g); g.connect(sfx); o.start(t); o.stop(t + 0.1);
    if (Math.random() < 0.35) burst({ type: 'bandpass', f: 1600 + Math.random() * 1800, q: 1.5 }, (0.015 + Math.random() * 0.02) * v, 0.05 + Math.random() * 0.04, 1);
  }

  function pop() { burst({ type: 'bandpass', f: 700, q: 3 }, 0.25, 0.08, 0.8 + Math.random() * 0.4); }
  // Silbido de una bomba que cae: un tono que baja (de agudo a grave) durante dur segundos, cada vez más fuerte.
  function whistle(dur, when = 0, dist = 0) {
    if (!ctx || mode === 'silencio') return;
    const t = ctx.currentTime + when, v = Math.max(0.05, 1 - dist / 120) * 0.12;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(1900, t); o.frequency.exponentialRampToValueAtTime(520, t + dur);
    const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = 7; vg.gain.value = 14; vib.connect(vg); vg.connect(o.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.4, t + 0.3); g.gain.linearRampToValueAtTime(v, t + dur * 0.95); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g); g.connect(sfx); o.start(t); vib.start(t); o.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
  }

  function explosion(dist) {
    const g = Math.max(0.15, 1 - dist / 40);
    burst({ type: 'lowpass', f: 500, q: 0.7 }, 1.0 * g, 1.6, 0.6);
    tone(48, 0.9, 0.6 * g, 'sine');
    burst({ type: 'bandpass', f: 1500, q: 0.5 }, 0.4 * g, 0.6, 1, sfx, 0.05);
  }

  // Sonidos continuos (fuego, lluvia, agua): un ruido en bucle con el volumen que indique el juego. El del fuego, casi al
  // mínimo (FIRE_RUMBLE: era 0,16, luego 0,055 y 0,015, y aún parecía viento): lo mínimo que aún se nota; del fuego se
  // oyen sobre todo los chasquidos.
  const FIRE_RUMBLE = 0.005;
  // El del agua, bajo (era 0,25: con varias fuentes sonaba a viento o a radio mal sintonizada); de ella se oyen las gotas.
  const WATER_HISS = 0.1;
  function ambient(name, level) {
    if (!ctx) return;
    // El fuego chisporrotea: chasquidos cortos y flojos, a un ritmo tranquilo (más seguidos cuanto más cerca). Y, debajo,
    // un rumor grave casi al mínimo (más alto sonaba a viento).
    if (name === 'fire' && level > 0.05 && ctx.currentTime >= nextCrackle) {
      crackle(Math.min(1, level) * CONFIG.audio.ambientVolume);
      nextCrackle = ctx.currentTime + (0.12 + Math.random() * 0.5) / Math.max(0.3, level);
    }
    // El agua (fuentes, surtidores, cascadas) gotea y chapotea: gotas a ritmo irregular, más seguidas cuanto más cerca y
    // cuantas más fuentes (level llega hasta 0,5). Es lo que la hace sonar a agua; el rumor de debajo, bajito.
    // Las gotas, cada vez más flojas con la distancia (antes sonaban como mínimo al 40 %: se oían desde muy lejos).
    if (name === 'water' && level > 0.01 && ctx.currentTime >= nextDrip) {
      const lv = Math.min(1, level * 2);
      drip((0.1 + 0.9 * lv) * CONFIG.audio.ambientVolume);
      nextDrip = ctx.currentTime + (0.04 + Math.random() * 0.22) / Math.max(0.25, lv);
    }
    let l = loops[name];
    if (!l) {
      if (level <= 0) return;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf; src.loop = true;
      const f = ctx.createBiquadFilter();
      if (name === 'rain') { f.type = 'highpass'; f.frequency.value = 1100; }
      else if (name === 'water') { f.type = 'lowpass'; f.frequency.value = 650; f.Q.value = 0.3; } // surtidores y cascadas: murmullo suave
      else if (name === 'fire') { f.type = 'lowpass'; f.frequency.value = 240; f.Q.value = 0.3; } // fuego: rumor grave, casi nada
      else { f.type = 'bandpass'; f.frequency.value = 800; f.Q.value = 0.6; }
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(sfx);
      src.start();
      l = loops[name] = { src, g };
    }
    const amb = CONFIG.audio.ambientVolume;
    const target = Math.max(0, Math.min(1, level)) * (name === 'rain' ? 0.35 : name === 'fire' ? FIRE_RUMBLE : name === 'water' ? WATER_HISS : 0.25) * amb;
    l.g.gain.setTargetAtTime(target, ctx.currentTime, 0.4);
  }

  // Música generativa: frases tranquilas sobre una escala pentatónica, con pausas largas.
  const SCALE = [0, 2, 4, 7, 9];
  function updateMusic() {
    if (!ctx || mode !== 'todo' || ctx.currentTime < nextPhrase) return;
    const root = [48, 50, 53, 55][(Math.random() * 4) | 0];
    const notes = 4 + ((Math.random() * 6) | 0);
    let t = 0;
    for (let i = 0; i < notes; i++) {
      const step = SCALE[(Math.random() * SCALE.length) | 0] + 12 * ((Math.random() * 2) | 0);
      const freq = 440 * Math.pow(2, (root + step - 69) / 12);
      tone(freq, 3.5, 0.12, 'triangle', reverb, t, 0.06);
      if (Math.random() < 0.3) tone(freq / 2, 4, 0.08, 'sine', reverb, t, 0.1);
      t += 0.6 + Math.random() * 1.2;
    }
    nextPhrase = ctx.currentTime + t + 20 + Math.random() * 40;
  }

  // Volúmenes cambiados desde Opciones.
  function applyVolumes() {
    if (!ctx) return;
    sfx.gain.value = CONFIG.audio.soundVolume;
    applyMode();
  }

  // Voces de los animales (vol: 0-1 según la distancia).
  function sweep(f0, f1, dur, gain, type, when = 0) {
    if (!ctx || mode === 'silencio' || gain <= 0.001) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 1800;
    o.connect(f); f.connect(g); g.connect(sfx);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function animal(kind, vol) {
    const r = 0.9 + Math.random() * 0.2;
    switch (kind) {
      case 'cow': sweep(150 * r, 110 * r, 0.9, 0.35 * vol, 'sawtooth'); break;
      case 'pig': sweep(420 * r, 260 * r, 0.18, 0.25 * vol, 'square'); sweep(380 * r, 240 * r, 0.16, 0.2 * vol, 'square', 0.2); break;
      case 'sheep': for (let i = 0; i < 4; i++) sweep(340 * r, 300 * r, 0.12, 0.18 * vol, 'sawtooth', i * 0.1); break;
      case 'villager': sweep(230 * r, 170 * r, 0.22, 0.25 * vol, 'sawtooth'); sweep(200 * r, 250 * r, 0.2, 0.2 * vol, 'sawtooth', 0.22); break;
      case 'chicken': sweep(900 * r, 1300 * r, 0.08, 0.15 * vol, 'triangle'); sweep(1100 * r, 800 * r, 0.1, 0.12 * vol, 'triangle', 0.12); break;
    }
  }

  // Campanita del ascensor.
  // Campanada: parciales desafinados como los de una campana de bronce (la grande, más grave y larga). vol: 0 a 1.
  // size: el tamaño de la campana (en bloques, más o menos): más pequeña, más aguda.
  function bell(big, vol = 1, size = 0) {
    if (!ctx || mode === 'silencio' || vol <= 0) return;
    const f = (size ? 523 / Math.max(0.4, size) : big ? 196 : 523) * (0.98 + Math.random() * 0.04), d = big ? 6 : 3.5;
    [[0.5, 0.35, 1.2], [1, 1, 1], [1.2, 0.45, 0.8], [1.5, 0.35, 0.7], [2, 0.4, 0.6], [2.66, 0.2, 0.45], [3.2, 0.12, 0.3]].forEach(([m, g, l]) => tone(f * m, d * l, 0.09 * g * vol, 'sine', sfx, 0, 0.003));
  }

  function elevator() { sweep(1320, 1310, 0.35, 0.18, 'sine'); sweep(1046, 1040, 0.5, 0.16, 'sine', 0.18); }

  // ---- Sonidos de la naturaleza (los decide nature.js) ----
  // Nota con barrido de tono hacia un panoramizador (dest); filtro opcional para quitar aspereza.
  function chirp(dest, f0, f1, dur, gain, type, when = 0, attack = 0.01, lp = 0) {
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); f.connect(g); } else o.connect(g);
    g.connect(dest);
    o.start(t); o.stop(t + dur + 0.05);
  }

  // kind: 'birds' | 'jungle' | 'crickets' | 'frogs' | 'owls'; vol 0-1; pan -1 (izquierda) a 1 (derecha).
  function nature(kind, vol, pan = 0) {
    if (!ctx || mode === 'silencio') return;
    const v = vol * CONFIG.audio.ambientVolume;
    if (v <= 0.002) return;
    let dest = sfx;
    if (ctx.createStereoPanner) {
      const p = dest = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(sfx);
      setTimeout(() => p.disconnect(), 3000); // el canto más largo dura menos de 2 s
    }
    const R = Math.random, r = 0.92 + R() * 0.16;
    switch (kind) {
      case 'birds': {
        const song = (R() * 3) | 0;
        if (song === 0) { // trino: unas notas que suben
          const n = 3 + ((R() * 4) | 0), f = (2800 + R() * 1000) * r;
          for (let i = 0; i < n; i++) chirp(dest, f * (1 + i * 0.03), f * 1.25, 0.08, 0.05 * v, 'sine', i * 0.13);
        } else if (song === 1) { // silbido en dos tiempos ("ti-tuu")
          chirp(dest, 2300 * r, 2700 * r, 0.22, 0.05 * v, 'sine', 0, 0.03);
          chirp(dest, 2000 * r, 1850 * r, 0.3, 0.045 * v, 'sine', 0.3, 0.03);
          if (R() < 0.5) chirp(dest, 2300 * r, 2700 * r, 0.22, 0.04 * v, 'sine', 0.75, 0.03);
        } else { // gorjeo rápido
          const n = 7 + ((R() * 6) | 0);
          for (let i = 0; i < n; i++) { const f = (2600 + R() * 1800) * r; chirp(dest, f, f * (0.85 + R() * 0.3), 0.045, 0.035 * v, 'sine', i * 0.06); }
        }
        break;
      }
      case 'jungle': { // pájaros tropicales: un silbido largo que sube y algún grito suave
        if (R() < 0.6) { chirp(dest, 900 * r, 1700 * r, 0.35, 0.05 * v, 'sine', 0, 0.05); chirp(dest, 1700 * r, 1200 * r, 0.25, 0.04 * v, 'sine', 0.4, 0.04); }
        else for (let i = 0; i < 3; i++) chirp(dest, 1300 * r, 900 * r, 0.12, 0.04 * v, 'triangle', i * 0.18, 0.01, 2500);
        break;
      }
      case 'crickets': { // cri-cri: tres pulsos muy agudos y cortos, a veces dos tandas
        const f = (4200 + R() * 500) * r, tandas = R() < 0.4 ? 2 : 1;
        for (let k = 0; k < tandas; k++) for (let i = 0; i < 3; i++) chirp(dest, f, f * 0.98, 0.025, 0.022 * v, 'sine', k * 0.3 + i * 0.045, 0.004);
        break;
      }
      case 'frogs': { // croac-croac: grave y rasposo, sin estridencias
        const f = (190 + R() * 60) * r, n = R() < 0.5 ? 2 : 1;
        for (let i = 0; i < n; i++) chirp(dest, f, f * 0.65, 0.14, 0.09 * v, 'sawtooth', i * 0.2, 0.01, 700);
        break;
      }
      case 'owls': { // búho: "uuu... u-u", suave y redondo
        chirp(dest, 420 * r, 380 * r, 0.45, 0.08 * v, 'sine', 0, 0.08);
        chirp(dest, 400 * r, 370 * r, 0.18, 0.06 * v, 'sine', 0.75, 0.04);
        chirp(dest, 400 * r, 360 * r, 0.25, 0.06 * v, 'sine', 1.0, 0.04);
        break;
      }
    }
  }

  return {
    elevator, bell, init, cycleMode, block, splash, whistle, thunder, door, click, fizz, pop, explosion, ambient, updateMusic, applyVolumes, animal, nature,
    get mode() { return mode; },
  };
})();
