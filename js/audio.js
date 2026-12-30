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
  let ctx = null, master = null, sfx = null, dry = null, music = null, noiseBuf = null, reverb = null;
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
    dry = ctx.createGain(); dry.gain.value = CONFIG.audio.soundVolume; dry.connect(master);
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

  // Cómo suena una explosión según su radio r (en bloques; 4, la TNT de siempre) y lo lejos que está: cuanto más grande, más
  // fuerte, más grave, más larga y desde más lejos se oye. De lejos llega más tarde y más apagada (sin agudos).
  function explosionShape(dist, r) {
    const k = Math.max(0.15, Math.min(16, r / 4));
    const reach = 40 * Math.pow(k, 0.8), far = Math.min(1, dist / reach), vol = Math.min(1.25, Math.pow(k, 0.55));
    return {
      gain: vol * Math.max(0.15 * Math.min(1, k), 1 - dist / reach),
      dur: 1.6 * Math.pow(k, 0.45),                                // el estampido: 0,9 s (radio 1) a 5,6 s (radio 64)
      low: (500 * Math.pow(k, -0.4)) / (1 + far),                  // hasta qué agudos llega (Hz)
      tone: Math.max(30, 48 * Math.pow(k, -0.2)),                  // el golpe grave del principio
      crack: 0.4 * (1 - far),                                      // el chasquido: solo de cerca
      rumble: k > 1.4 ? Math.min(1, Math.log2(k) / 3) : 0,         // el retumbo de después: solo las grandes
      delay: dist > 20 ? Math.min(2, (dist - 20) / 170) : 0,
    };
  }
  // Ruido grave en bucle (el de burst se acaba a los 2 segundos) que se va apagando y perdiendo los agudos.
  function boomNoise(f0, f1, gain, attack, dur, when, rate) {
    const t = ctx.currentTime + when, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf; src.loop = true; src.playbackRate.value = rate;
    f.type = 'lowpass'; f.Q.value = 0.7;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(boomBus);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
  }
  let boomBus = null;
  function limiter() {   // (un limitador: las grandes, o muchas en cadena, no distorsionan)
    if (boomBus) return boomBus;
    boomBus = ctx.createDynamicsCompressor();
    boomBus.threshold.value = -6; boomBus.ratio.value = 12; boomBus.attack.value = 0.002; boomBus.release.value = 0.2;
    boomBus.connect(sfx);
    return boomBus;
  }
  function explosion(dist, r = 4) {
    if (!ctx || mode === 'silencio') return;
    limiter();
    const S = explosionShape(dist, r), g = S.gain;
    boomNoise(S.low, Math.max(45, S.low * 0.3), g, 0.005, S.dur, S.delay, 0.6);
    // El golpe: un tono grave que cae (en las pequeñas, seco; en las grandes, largo).
    const t = ctx.currentTime + S.delay, d = S.dur * 0.6, o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(S.tone * 2.2, t); o.frequency.exponentialRampToValueAtTime(S.tone, t + Math.min(0.25, d * 0.4));
    og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.6 * g, t + 0.005); og.gain.exponentialRampToValueAtTime(0.0005, t + d);
    o.connect(og); og.connect(boomBus); o.start(t); o.stop(t + d + 0.05);
    if (S.crack > 0.02) burst({ type: 'bandpass', f: 1500, q: 0.5 }, S.crack * g, 0.25 + S.dur * 0.2, 1, boomBus, S.delay + 0.03);
    // Las grandes retumban: oleadas graves que se van alejando, más y más largas cuanto mayor es.
    const waves = Math.round(S.rumble * 5);
    for (let i = 0; i < waves; i++) boomNoise(170 - 15 * i, 50, g * S.rumble * 0.7 * Math.pow(0.75, i), 0.15 + 0.1 * i, S.dur * 0.7, S.delay + 0.25 + i * (0.35 + Math.random() * 0.25), 0.4);
  }

  // ---------- Cascotes y escombros que caen ----------
  // Los golpes (hit) no suenan uno a uno: un derrumbe da cientos por segundo. Se juntan los de unas centésimas, por
  // materiales, y flushHits (en cada fotograma) toca los que más suenan: cuantos más y mayores, más fuerte, grave y largo.
  const HITS = { gap: 0.07, voices: 3, reach: 90 };
  const hits = new Map();
  let nextHits = 0;
  // size: lado del trozo (1, un bloque); speed: a qué velocidad cae; pan: de qué lado viene (-1 izquierda, 1 derecha).
  function hit(material, size, speed, dist, pan = 0) {
    if (!ctx || mode === 'silencio' || dist > HITS.reach || !(speed > 1)) return;
    const e = size * size * Math.min(3, speed / 10), h = hits.get(material) || { e: 0, size: 0, dist: 0, pan: 0, w: 0 }, w = e / (1 + dist);
    h.e += e; h.size = Math.max(h.size, size); h.dist += dist * w; h.pan += pan * w; h.w += w;   // (distancia y lado: manda lo cercano)
    hits.set(material, h);
  }
  // Cómo suena un montón de golpes de energía e, con trozos de hasta ese tamaño, a esa distancia.
  function hitShape(e, size, dist) {
    return {
      gain: Math.min(1.8, 0.75 * Math.pow(e, 0.4)) / (1 + Math.pow(dist / 14, 1.5)),
      rate: Math.min(2.2, Math.pow(size, -0.45)) * Math.pow(Math.max(1, e), -0.09),   // los pedazos pequeños, agudos; lo grande, grave
      dur: Math.min(2.2, 0.75 + 0.3 * Math.pow(e, 0.35)),
      cut: 500 + 13000 * Math.exp(-dist / 22),                                        // de lejos, sin agudos
      delay: dist > 20 ? Math.min(0.5, (dist - 20) / 170) : 0,
    };
  }
  function flushHits() {
    if (!hits.size || !ctx || ctx.currentTime < nextHits) return;
    nextHits = ctx.currentTime + HITS.gap;
    const list = [];
    for (const [m, h] of hits) { const S = hitShape(h.e, h.size, h.dist / h.w); if (S.gain > 0.004) list.push([m, S, h.pan / h.w, h.e]); }
    hits.clear();
    list.sort((a, b) => b[1].gain - a[1].gain);
    for (const [m, S, pan, e] of list.slice(0, HITS.voices)) hitVoice(m, S, pan, e);
  }
  // La salida de un golpe: apagada según la distancia y hacia el lado de donde viene.
  function placed(S, pan) {
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = S.cut; f.Q.value = 0.3;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)) * 0.7; f.connect(p); p.connect(limiter()); } else f.connect(limiter());
    return f;
  }
  // Tono que baja de f0 a f1 en dur segundos (golpes sordos).
  function drop(f0, f1, dur, gain, out, when) {
    const t = ctx.currentTime + when, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  function hitVoice(m, S, pan, e) {
    const out = placed(S, pan), r = () => Math.random(), g = S.gain, k = S.rate * (0.85 + 0.3 * r()), d = S.dur, at = S.delay + 0.03 * r();
    const noise = (type, f, q, gain, dur, when = 0) => burst({ type, f: f * k, q }, gain * g, dur, 1, out, at + when);
    const thud = (f, gain, dur) => drop(f * 2 * k, f * k, dur * d, gain * g, out, at);
    if (m === 'wood') {
      // Tablas: dos o tres golpes huecos, con la nota de la madera.
      const f = 190 + 90 * r();
      for (let i = 0; i < 2 + (e > 1); i++) { const w = i * (0.05 + 0.07 * r()), v = i ? 0.5 : 1; tone(f * k * (1 + 0.25 * i), 0.14 * d, 0.5 * g * v, 'triangle', out, at + w); tone(f * 2.7 * k, 0.06, 0.22 * g * v, 'sine', out, at + w); noise('bandpass', 900, 1.2, 0.6 * v, 0.07, w); }
      if (e > 2) thud(60, 0.6, 0.3);
    } else if (m === 'glass') {
      // Cristal: el estallido y los trocitos que tintinean después.
      noise('highpass', 3200, 0.6, 0.55, 0.16 * d);
      for (let i = 0; i < Math.min(14, 4 + e * 2); i++) tone((2200 + 4200 * r()) * Math.min(1.3, k), 0.06 + 0.16 * r(), (0.07 + 0.09 * r()) * g, 'sine', out, at + 0.45 * d * r() * r());
    } else if (m === 'metal') {
      // Hierro: una campanada ronca (notas que no casan entre sí) que tarda en apagarse.
      const f = 240 + 160 * r();
      [1, 2.76, 5.4, 8.93].forEach((h, i) => tone(f * h * k, (0.7 - 0.13 * i) * d, 0.28 * g / (1 + i * 0.8), i ? 'sine' : 'triangle', out, at));
      noise('bandpass', 2600, 1.5, 0.5, 0.05);
      if (e > 2) thud(55, 0.5, 0.3);
    } else if (m === 'water') {
      noise('bandpass', 900, 0.6, 0.8, 0.35 * d); noise('lowpass', 500, 0.4, 0.5, 0.6 * d, 0.04);
      for (let i = 0; i < Math.min(9, 3 + e); i++) tone(500 + 1300 * r(), 0.05, 0.1 * g, 'sine', out, at + 0.1 + 0.5 * r());
    } else if (m === 'stone') {
      // Piedra: el golpe sordo, el crujido y las piedrecitas que ruedan al final.
      thud(62, 0.95, 0.28);
      noise('lowpass', 420, 0.6, 1.1, 0.3 * d);
      noise('bandpass', 1500, 0.8, 0.75, 0.09 * d);
      for (let i = 0; i < Math.min(8, 1 + e); i++) noise('bandpass', 1800 + 2200 * r(), 2.5, 0.12 + 0.2 * r(), 0.03 + 0.03 * r(), 0.08 + 0.6 * d * r());
    } else {
      // Tierra, arena, grava, nieve, tela: un golpe blando y lo que se desparrama.
      const p = MAT[m] || MAT.grass, soft = m === 'cloth' || m === 'snow' ? 0.5 : 1;
      thud(58, 0.75 * soft, 0.2);
      noise('lowpass', 520, 0.4, 0.8 * soft, 0.2 * d);
      if (m !== 'cloth') noise(p.type, p.f, p.q, 0.35 * soft, 0.4 * d, 0.03);
    }
  }
  // Un trozo de n bloques que se desprende: cruje antes de caer (la madera, a chasquidos cada vez más seguidos; la piedra, se
  // raja y rechina), más rato cuanto mayor es.
  function giveWay(material, n, dist, pan = 0) {
    if (!ctx || mode === 'silencio' || dist > HITS.reach || ctx.currentTime < nextCrack) return;
    nextCrack = ctx.currentTime + 0.15;
    const S = hitShape(Math.min(12, 0.5 + n / 12), 1, dist), out = placed(S, pan), r = () => Math.random(), dur = Math.min(1.8, 0.25 + 0.2 * Math.log2(1 + n)), g = S.gain;
    if (material === 'glass' || material === 'metal') { hitVoice(material, S, pan, 2); return; }
    const wood = material === 'wood', cracks = Math.round(3 + dur * (wood ? 9 : 5));
    for (let i = 0; i < cracks; i++) {
      const t = S.delay + dur * Math.sqrt(i / cracks), v = (0.35 + 0.65 * r()) * g;
      if (wood) { burst({ type: 'bandpass', f: 700 + 900 * r(), q: 3 }, 1.1 * v, 0.04 + 0.05 * r(), 1, out, t); tone(260 + 240 * r(), 0.05, 0.25 * v, 'triangle', out, t); } else burst({ type: 'bandpass', f: 500 + 1300 * r(), q: 1.2 }, 0.9 * v, 0.05 + 0.08 * r(), 1, out, t);
    }
    if (n > 6) burst({ type: 'lowpass', f: 260, q: 0.8 }, 1.2 * g, dur, 0.5, out, S.delay);
  }
  let nextCrack = 0;
  // La copa de un árbol al caer: un soplo de hojas que crece y se corta con el golpe (L: lo alto del árbol).
  function swish(L, leaves, dist, pan = 0) {
    if (!ctx || mode === 'silencio' || dist > HITS.reach || !leaves) return;
    const S = hitShape(2, 1, dist), out = placed(S, pan), t = ctx.currentTime + S.delay, dur = Math.min(1.4, 0.35 + L * 0.05);
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf; src.loop = true; f.type = 'bandpass'; f.Q.value = 0.5;
    f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(2600, t + dur);
    g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.3 * S.gain * Math.min(1, 0.3 + leaves / 80), t + dur * 0.85); g.gain.linearRampToValueAtTime(0, t + dur + 0.1);
    src.connect(f); f.connect(g); g.connect(out); src.start(t, Math.random()); src.stop(t + dur + 0.15);
  }
  // El rumor de fondo mientras cae un derrumbe grande (level, 0-1). Si se deja de llamar (pausa, otro mundo), se apaga solo.
  let rubble = null;
  function rumble(level) {
    if (!ctx || (!rubble && level <= 0)) return;
    if (!rubble) {
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(); rubble = ctx.createGain();
      src.buffer = noiseBuf; src.loop = true; src.playbackRate.value = 0.5; f.type = 'lowpass'; f.frequency.value = 190; rubble.gain.value = 0;
      src.connect(f); f.connect(rubble); rubble.connect(limiter()); src.start();
    }
    const t = ctx.currentTime;
    rubble.gain.cancelScheduledValues(t);
    rubble.gain.setTargetAtTime(Math.min(1, level) * 0.9, t, 0.12);
    rubble.gain.setTargetAtTime(0, t + 0.35, 0.3);
  }

  // ---------- Eco ----------
  // En una cueva o una sala grande, los efectos resuenan: se manda parte de ellos a una reverberación. wet (0-1): cuánto;
  // size: lo lejos que están las paredes (bloques), que decide si es la corta (una sala) o la larga (una cueva, una nave).
  let rooms = null;
  function echo(wet, size) {
    if (!ctx || (!rooms && wet < 0.02)) return;
    if (!rooms) rooms = [[1.1, 2.6, 3200], [3.4, 2.2, 1700]].map(([secs, fall, cut]) => {
      const c = ctx.createConvolver(), ir = ctx.createBuffer(2, Math.round(ctx.sampleRate * secs), ctx.sampleRate), g = ctx.createGain(), f = ctx.createBiquadFilter();
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch), pre = Math.round(ctx.sampleRate * (secs > 2 ? 0.045 : 0.012)); for (let i = pre; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, fall); }
      c.buffer = ir; g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = cut;
      c.connect(f); f.connect(g); g.connect(master);
      return { c, g, on: false };
    });
    const big = Math.max(0, Math.min(1, (size - 5) / 10)), t = ctx.currentTime;
    rooms.forEach((r, i) => {
      const v = wet * (i ? big : 1 - big) * 0.55;
      if (v > 0.01 && !r.on) { sfx.connect(r.c); r.on = true; }
      if (v <= 0.01 && r.on && r.g.gain.value < 0.005) { sfx.disconnect(r.c); r.on = false; }   // (sin eco, que no gaste)
      r.g.gain.setTargetAtTime(v > 0.01 ? v : 0, t, 0.35);
    });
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
      src.connect(f); f.connect(g); g.connect(dry);   // (sin eco: un rumor seguido, resonando, sería un zumbido)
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
    if (styleNow) { synth(); return; }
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
    sfx.gain.value = CONFIG.audio.soundVolume; dry.gain.value = CONFIG.audio.soundVolume;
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
      case 'horse': for (let i = 0; i < 7; i++) sweep((900 - i * 70) * r, (720 - i * 60) * r, 0.09, 0.14 * vol, 'sawtooth', i * 0.08); break;
      case 'zombi': sweep(120 * r, 78 * r, 0.9, 0.32 * vol, 'sawtooth'); sweep(90 * r, 70 * r, 0.7, 0.2 * vol, 'square', 0.15); break;
      case 'esqueleto': for (let i = 0; i < 5; i++) burst({ type: 'bandpass', f: 1500 + Math.random() * 900, q: 6 }, 0.35 * vol, 0.04, 1, sfx, i * 0.07); break;
      case 'arana': burst({ type: 'highpass', f: 3200, q: 0.8 }, 0.2 * vol, 0.35); sweep(700 * r, 420 * r, 0.25, 0.1 * vol, 'square'); break;
      case 'bandido': sweep(170 * r, 120 * r, 0.2, 0.28 * vol, 'sawtooth'); sweep(150 * r, 180 * r, 0.16, 0.22 * vol, 'sawtooth', 0.2); break;
      case 'chicken': sweep(900 * r, 1300 * r, 0.08, 0.15 * vol, 'triangle'); sweep(1100 * r, 800 * r, 0.1, 0.12 * vol, 'triangle', 0.12); break;
    }
  }

  // Survival: un golpe que duele y un bocado.
  function hurt() { if (!ctx || mode === 'silencio') return; tone(210, 0.16, 0.16, 'sawtooth'); tone(140, 0.22, 0.14, 'square'); burst({ type: 'lowpass', f: 900, q: 0.7 }, 0.2, 0.09); }
  function eat() { if (!ctx || mode === 'silencio') return; burst({ type: 'bandpass', f: 1100 + Math.random() * 700, q: 1.2 }, 0.2, 0.07); }

  // Martillazo en un yunque. vol: 0 a 1.
  function clang(vol) {
    if (!ctx || mode === 'silencio' || vol <= 0) return;
    const r = 0.95 + Math.random() * 0.1;
    [[1180, 0.5, 0.1], [2050, 0.35, 0.07], [3260, 0.22, 0.045], [4700, 0.1, 0.025]].forEach(([f, d, v]) => tone(f * r, d, v * vol, 'sine'));
    burst({ type: 'highpass', f: 2600, q: 0.7 }, 0.12 * vol, 0.03);
  }

  // Campanita del ascensor.
  // Campanada: parciales desafinados como los de una campana de bronce (la grande, más grave y larga). vol: 0 a 1.
  // size: el tamaño de la campana (en bloques, más o menos): más pequeña, más aguda.
  function bell(big, vol = 1, size = 0) {
    if (!ctx || mode === 'silencio' || vol <= 0) return;
    const f = (size ? 523 / Math.max(0.4, size) : big ? 196 : 523) * (0.98 + Math.random() * 0.04), d = big ? 6 : 3.5;
    [[0.5, 0.35, 1.2], [1, 1, 1], [1.2, 0.45, 0.8], [1.5, 0.35, 0.7], [2, 0.4, 0.6], [2.66, 0.2, 0.45], [3.2, 0.12, 0.3]].forEach(([m, g, l]) => tone(f * m, d * l, 0.09 * g * vol, 'sine', sfx, 0, 0.003));
  }

  // Trenes (trains.js): golpe de vapor y silbato (steam), bocina (horn) o campana de tranvía (bell). v: de 0 a 1.
  function chuff(v) { burst({ type: 'bandpass', f: 700, q: 0.6 }, 0.35 * v, 0.16); }
  function trainHorn(kind, v) {
    if (kind === 'bell') { bell(false, v); setTimeout(() => bell(false, v * 0.8), 220); return; }
    const notes = kind === 'steam' ? [622, 740, 932] : [311, 370, 466];
    for (const f of notes) sweep(f * 0.97, f, 0.9, 0.09 * v, kind === 'steam' ? 'triangle' : 'sawtooth');
    if (kind === 'steam') burst({ type: 'highpass', f: 2500, q: 0.3 }, 0.12 * v, 0.9);
  }

  // Cascabeles del trineo (decor.js): unos cuantos tintineos agudos y seguidos.
  function sleighBells(v) {
    for (let i = 0; i < 4; i++) { const f = 3100 + Math.random() * 1500; sweep(f, f * 0.99, 0.12, 0.035 * v, 'triangle', i * 0.045 + Math.random() * 0.02); }
  }

  // La bandada de la bruja (decor-halloween.js): chillidos cortos y un aleteo.
  function bats(v) {
    for (let i = 0; i < 3; i++) { const f = 2600 + Math.random() * 900; sweep(f, f * 0.7, 0.07, 0.05 * v, 'triangle', i * 0.11 + Math.random() * 0.05); }
    for (let i = 0; i < 4; i++) burst({ type: 'bandpass', f: 500, q: 0.8 }, 0.05 * v, 0.07, 1, sfx, i * 0.09);
  }
  // Los tambores de la sardina (decor-carnaval.js): una batucada, un golpe por llamada (v: de 0 a 1).
  let sambaN = 0;
  function samba(v) {
    const i = sambaN++ % 16;
    if (i % 8 === 0 || i % 8 === 6) tone(i % 8 ? 82 : 62, 0.28, 0.4 * v);
    if ('1011011010110110'[i] === '1') burst({ type: 'bandpass', f: 1900, q: 1.2 }, (i % 4 ? 0.12 : 0.2) * v, 0.07);
    if ('1001001000101000'[i] === '1') tone(i % 3 ? 880 : 660, 0.09, 0.09 * v, 'triangle');
  }
  // Bajo el mar (decor-mar.js): el canto de la ballena, la hélice, un torpedo y su estallido de burbujas.
  function whale(v) { const f = 150 + Math.random() * 60; sweep(f, f * 2.1, 1.4, 0.16 * v, 'sine'); sweep(f * 2.1, f * 1.2, 1.8, 0.16 * v, 'sine', 1.3); sweep(f * 0.6, f * 0.45, 2.2, 0.14 * v, 'sine', 3); }
  function propeller(v) { burst({ type: 'lowpass', f: 220, q: 1 }, 0.3 * v, 0.14); }
  function torpedo(v) { if (v > 0) { burst({ type: 'bandpass', f: 900, q: 0.8 }, 0.3 * v, 0.35, 0.8); sweep(320, 140, 0.3, 0.12 * v, 'sine'); } }
  function bubbleBurst(v) { if (v <= 0) return; burst({ type: 'lowpass', f: 400, q: 0.7 }, 0.5 * v, 0.4); for (let i = 0; i < 9; i++) { const f = 350 + Math.random() * 700; sweep(f, f * 1.8, 0.07, 0.08 * v, 'sine', 0.05 + i * 0.05 + Math.random() * 0.04); } }
  // Cyberpunk (decor-cyber.js): el dirigible, un coche que pasa, las toberas, una bengala y su estallido.
  function blimp(v) { sweep(58, 52, 4, 0.16 * v, 'sawtooth'); sweep(87, 78, 4, 0.08 * v, 'triangle'); }
  function flyby(v) { sweep(210, 95, 1.6, 0.1 * v, 'sawtooth'); burst({ type: 'bandpass', f: 700, q: 0.7 }, 0.1 * v, 1.2); }
  function thruster(v, k) { burst({ type: 'lowpass', f: 260 + 500 * k, q: 0.8 }, (0.1 + 0.16 * k) * v, 0.24); }
  function zap(v) { sweep(1500, 380, 0.22, 0.14 * v, 'sawtooth'); }
  function firefly(v) { if (v <= 0) return; burst({ type: 'highpass', f: 1800, q: 0.5 }, 0.22 * v, 0.5); for (let i = 0; i < 5; i++) sweep(900 + i * 260, 500 + i * 120, 0.4, 0.05 * v, 'triangle', i * 0.05); }
  // La música, con otro aire mientras dure un modo ('sintetizador'; null, la de siempre): acordes largos y graves, y alguna nota alta.
  let styleNow = null, chordN = 0;
  function style(s) { if (s !== styleNow) { styleNow = s; nextPhrase = 0; } }
  function synth() {
    const [root, minor] = [[38, 1], [34, 0], [41, 0], [36, 0], [38, 1], [43, 1], [34, 0], [33, 0]][chordN++ % 8], hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
    for (const n of [0, 7, 12, minor ? 15 : 16, 19]) for (const d of [0.997, 1.003]) pad(hz(root + n) * d, 9, 0.022);
    pad(hz(root - 12), 9, 0.07, 'sine');
    if (Math.random() < 0.6) { let t = 2; for (let i = 0; i < 2 + Math.random() * 3; i++) { tone(hz(root + 24 + [0, 3, 7, 10, 12][Math.random() * 5 | 0] + (minor ? 0 : [0, 1, 0, 1, 0][i % 5])), 2.6, 0.05, 'triangle', reverb, t, 0.25); t += 0.7 + Math.random(); } }
    nextPhrase = ctx.currentTime + 7.5;
  }
  function pad(f, dur, gain, type = 'sawtooth') {
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), q = ctx.createBiquadFilter();
    o.type = type; o.frequency.value = f; q.type = 'lowpass'; q.frequency.setValueAtTime(220, t); q.frequency.linearRampToValueAtTime(1100, t + dur * 0.45); q.frequency.linearRampToValueAtTime(260, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.3); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(q); q.connect(g); g.connect(reverb); o.start(t); o.stop(t + dur + 0.05);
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
    elevator, blimp, flyby, thruster, zap, firefly, style, whale, propeller, torpedo, bubbleBurst, samba, sleighBells, bats, chuff, trainHorn, bell, init, cycleMode, block, splash, whistle, thunder, door, click, fizz, pop, explosion, explosionShape, hit, hitShape, flushHits, giveWay, rumble, swish, echo, ambient, updateMusic, applyVolumes, animal, clang, hurt, eat, nature,
    get mode() { return mode; },
  };
})();
