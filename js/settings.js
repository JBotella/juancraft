'use strict';

// =====================================================================
//  Opciones del juego (ventana "Opciones" del menú de pausa).
//  Se guardan en el navegador y se aplican encima de config.js.
// =====================================================================

const SETTINGS_DEF = [
  { group: 'Vista' },
  { key: 'renderDistance', path: ['game', 'renderDistance'], label: 'Distancia de visión', type: 'select',
    options: [['Total', 'Total (todo el mundo; pesa)'], ['Lejana', 'Lejana (256)'], ['Normal', 'Normal (128)'], ['Corta', 'Corta (64)'], ['Mínima', 'Mínima (32)']] },
  { key: 'fov', path: ['player', 'fov'], label: 'Campo de visión', type: 'range', min: 50, max: 110, step: 1, unit: '°' },
  { key: 'thirdDistance', path: ['view', 'thirdDistance'], label: 'Distancia en tercera persona (C)', type: 'range', min: 1.5, max: 16, step: 0.5, unit: ' bloques' },
  { key: 'zoomFactor', path: ['view', 'zoomFactor'], label: 'Zoom (mantener Z)', type: 'range', min: 2, max: 10, step: 0.5, unit: '×' },
  { key: 'zoomRange', path: ['view', 'zoomRange'], label: 'Con el zoom, la distancia a lo que apuntas', type: 'check' },
  { key: 'minimap', path: ['game', 'minimap'], label: 'Minimapa en la esquina (F4)', type: 'check' },
  { key: 'compass', path: ['game', 'compass'], label: 'Mini brújula en la esquina (F9)', type: 'check' },
  { key: 'handHints', path: ['game', 'handHints'], label: 'Al cambiar de pieza, cómo se usa (F6: la ayuda entera)', type: 'check' },
  { key: 'farTerrain', path: ['graphics', 'farTerrain'], label: 'Horizonte lejano (ver más lejos)', type: 'check' },
  { group: 'Controles' },
  { key: 'mouse', path: ['player', 'mouseSensitivity'], label: 'Sensibilidad del ratón', type: 'range', min: 0.2, max: 3, step: 0.1 },
  { key: 'invertY', path: ['player', 'invertMouseY'], label: 'Invertir el ratón (arriba/abajo)', type: 'check' },
  { key: 'keys', path: ['player', 'keys'], type: 'hidden' },   // (se cambian en la ventana Controles: keys.js)
  { group: 'Movimiento' },
  { key: 'walkSpeed', path: ['player', 'walkSpeed'], label: 'Velocidad andando', type: 'range', min: 1, max: 30, step: 0.5, unit: ' bloques/s' },
  { key: 'sprintSpeed', path: ['player', 'sprintSpeed'], label: 'Velocidad corriendo', type: 'range', min: 1, max: 50, step: 0.5, unit: ' bloques/s' },
  { key: 'flySpeed', path: ['player', 'flySpeed'], label: 'Velocidad volando', type: 'range', min: 1, max: 80, step: 1, unit: ' bloques/s' },
  { key: 'flySprintSpeed', path: ['player', 'flySprintSpeed'], label: 'Velocidad volando rápido', type: 'range', min: 1, max: 200, step: 1, unit: ' bloques/s' },
  { key: 'jumpHeight', path: ['player', 'jumpHeight'], label: 'Altura del salto', type: 'range', min: 0.5, max: 10, step: 0.05, unit: ' bloques' },
  { key: 'stepHeight', path: ['player', 'stepHeight'], label: 'Subir andando (escalón)', type: 'range', min: 0, max: 1.5, step: 0.1, unit: ' bloques' },
  { key: 'gravity', path: ['player', 'gravity'], label: 'Gravedad', type: 'range', min: 4, max: 80, step: 1 },
  { key: 'swim', path: ['player', 'swimSpeedFactor'], label: 'Velocidad nadando', type: 'range', min: 0.1, max: 2, step: 0.05, pct: true },
  { key: 'sprintFov', path: ['player', 'sprintFovBoost'], label: 'Efecto de vista al correr', type: 'range', min: 0, max: 30, step: 1, unit: '°' },
  { key: 'allowFlying', path: ['player', 'allowFlying'], label: 'Permitir volar', type: 'check' },
  { group: 'Construir' },
  { key: 'reach', path: ['building', 'reach'], label: 'Alcance', type: 'range', min: 2, max: 32, step: 1, unit: ' bloques' },
  { key: 'instantBreak', path: ['building', 'instantBreak'], label: 'Rotura instantánea (sin dureza; en survival no cuenta)', type: 'check' },
  { key: 'breakSpeed', path: ['building', 'breakSpeed'], label: 'Rapidez al romper', type: 'range', min: 0.25, max: 5, step: 0.25, unit: '×' },
  { key: 'repeatDelay', path: ['building', 'repeatDelay'], label: 'Pausa entre golpes (clic mantenido)', type: 'range', min: 0.02, max: 1, step: 0.01, unit: ' s' },
  { key: 'paintSameMaterial', path: ['building', 'paintSameMaterial'], label: 'Pintar toda la superficie (Mayús o Ctrl): solo el mismo material', type: 'select',
    options: [['chapados', 'Solo con los chapados'], ['siempre', 'Siempre (también suelos, techos y pinturas)'], ['nunca', 'Nunca (pasa de un material a otro)']] },
  { key: 'paintPreview', path: ['building', 'paintPreview'], label: 'Con Mayús o Ctrl, resaltar lo que se va a pintar', type: 'check' },
  { group: 'Día y noche' },
  { key: 'dayLength', path: ['time', 'dayLengthMinutes'], label: 'Duración del día', type: 'range', min: 1, max: 120, step: 1, unit: ' min' },
  { key: 'night', path: ['time', 'nightBrightness'], label: 'Luz por la noche', type: 'range', min: 0, max: 1, step: 0.02, pct: true },
  { key: 'seasonDays', path: ['time', 'seasonDays'], label: 'Días que dura cada estación', type: 'range', min: 1, max: 30, step: 1, unit: ' días' },
  { key: 'eclipses', path: ['time', 'eclipses'], label: 'Eclipses de sol y de luna', type: 'select', options: [['veces', 'De vez en cuando (uno de cada clase cada 16 días)'], ['diario', 'Todos los días'], ['nunca', 'Nunca']] },
  { group: 'Reglas del mundo' },
  { key: 'fire', path: ['physics', 'fireSpreads'], label: 'El fuego se propaga', type: 'check' },
  { key: 'fireBurns', path: ['physics', 'fireBurnsBlocks'], label: 'El fuego quema bloques', type: 'check' },
  { key: 'lightning', path: ['weather', 'lightningHits'], label: 'Los rayos prenden árboles (las puntas de remate hacen de pararrayos)', type: 'check' },
  { key: 'treesFall', path: ['physics', 'treesFall'], label: 'Los árboles caen al talarlos', type: 'check' },
  { key: 'tnt', path: ['physics', 'tntExplodes'], label: 'La TNT explota', type: 'check' },
  { key: 'tntPower', path: ['physics', 'tntPower'], label: 'Fuerza de la TNT', type: 'range', min: 1, max: 50, step: 1, unit: ' bloques' },
  { key: 'siegeBreaks', path: ['physics', 'siegeBreaks'], label: 'Las armas rompen bloques', type: 'check' },
  { key: 'weaponWear', path: ['physics', 'weaponWear'], label: 'Daño acumulado de las armas (si no, rompen de un golpe)', type: 'check' },
  { key: 'weaponReload', path: ['physics', 'weaponReload'], label: 'Las armas tardan en recargar (si no, disparan seguido)', type: 'check' },
  { key: 'sandFalls', path: ['physics', 'sandFalls'], label: 'La arena y la grava caen', type: 'check' },
  { key: 'collapse', path: ['physics', 'collapseMode'], label: 'Derrumbes realistas (lo que queda en el aire se cae)', type: 'select',
    options: [['no', 'No (nada se cae)'], ['asedio', 'Al destruir con armas, explosiones y fuego'], ['todo', 'Siempre (también al romper a mano)']] },
  { key: 'grass', path: ['physics', 'grassGrows'], label: 'La hierba crece', type: 'check' },
  { key: 'saplings', path: ['physics', 'saplingsGrow'], label: 'Los brotes crecen a árboles', type: 'check' },
  { key: 'treeInstant', path: ['physics', 'treeInstant'], label: 'Crecimiento instantáneo de los árboles', type: 'check' },
  // disabledBy: esta opción no se puede tocar mientras la otra esté marcada (el instantáneo manda sobre la rapidez).
  { key: 'treeGrowth', path: ['physics', 'treeGrowth'], label: 'Rapidez de crecimiento de los árboles', type: 'range', min: 1, max: 10, step: 1, unit: '×', disabledBy: 'treeInstant' },
  { key: 'plants', path: ['physics', 'plantsGrow'], label: 'Cactus, caña y cultivos crecen', type: 'check' },
  { key: 'cropGrowth', path: ['physics', 'cropGrowth'], label: 'Rapidez de crecimiento de los cultivos', type: 'range', min: 1, max: 10, step: 1, unit: '×' },
  { key: 'ponds', path: ['physics', 'pondsFreeze'], label: 'En invierno, los estanques se hielan', type: 'check' },
  { key: 'copper', path: ['physics', 'copperOxidizes'], label: 'El cobre se oxida', type: 'check' },
  { group: 'Sonido' },
  { key: 'sound', path: ['audio', 'soundVolume'], label: 'Volumen de efectos', type: 'range', min: 0, max: 1, step: 0.05, pct: true },
  { key: 'music', path: ['audio', 'musicVolume'], label: 'Volumen de la música', type: 'range', min: 0, max: 1, step: 0.05, pct: true },
  { key: 'steps', path: ['audio', 'stepVolume'], label: 'Volumen de los pasos', type: 'range', min: 0, max: 1, step: 0.05, pct: true },
  { key: 'ambient', path: ['audio', 'ambientVolume'], label: 'Volumen del ambiente (fuego, lluvia, agua, naturaleza)', type: 'range', min: 0, max: 1, step: 0.05, pct: true },
  { key: 'echo', path: ['audio', 'echo'], label: 'Eco en cuevas y salas grandes', type: 'check' },
  { key: 'natureSounds', path: ['audio', 'natureSounds'], label: 'Sonidos de la naturaleza (pájaros, grillos, ranas, búhos)', type: 'check' },
  { group: 'Gráficos' },
  { type: 'quality', label: 'Calidad de gráficos' },
  { key: 'resolution', path: ['graphics', 'resolution'], label: 'Resolución', type: 'range', min: 0.5, max: 1.5, step: 0.05, pct: true },
  { key: 'autoRes', path: ['graphics', 'autoResolution'], label: 'Bajar la resolución sola si no va fluido', type: 'select',
    options: [['no', 'No (siempre la elegida)'], ['nitida', 'Sí, sin bajar mucho (hasta el 75 %)'], ['fluida', 'Sí, lo que haga falta (hasta el 45 %)']] },
  { key: 'smooth', path: ['graphics', 'smoothLighting'], label: 'Iluminación suave', type: 'check' },
  { key: 'connected', path: ['graphics', 'connectedTextures'], label: 'Cristal unido (sin líneas entre bloques)', type: 'check' },
  { key: 'dynamic', path: ['graphics', 'dynamicLights'], label: 'Luz dinámica (antorcha en la mano)', type: 'check' },
  { key: 'offhand', path: ['graphics', 'offhandTorch'], label: 'A oscuras, antorcha de la barra en la mano izquierda', type: 'check' },
  { key: 'anim', path: ['graphics', 'animatedTextures'], label: 'Texturas animadas', type: 'check' },
  { key: 'particles', path: ['graphics', 'particles'], label: 'Partículas', type: 'check' },
  { key: 'lightLevel', path: ['graphics', 'lightLevel'], label: 'Brillo de las luces', type: 'select', options: [['normal', 'Normal'], ['intensa', 'Intensa'], ['muy intensa', 'Muy intensa']] },
  { key: 'glowLevel', path: ['graphics', 'glowLevel'], label: 'Halo de las luces', type: 'range', min: 0, max: 1, step: 0.05, pct: true },
  { key: 'clouds', path: ['graphics', 'clouds'], label: 'Nubes', type: 'select', options: [['3d', 'En 3D'], ['planas', 'Planas (clásicas)'], ['ninguna', 'Sin nubes']] },
  { key: 'morningFog', path: ['graphics', 'morningFog'], label: 'Niebla al amanecer', type: 'check' },
  { key: 'mirror', path: ['graphics', 'mirrorReflections'], label: 'Reflejos del cristal espejo', type: 'check' },
  { key: 'fireflies', path: ['graphics', 'fireflies'], label: 'Luciérnagas de noche', type: 'check' },
  { key: 'fallingLeaves', path: ['graphics', 'fallingLeaves'], label: 'Hojas y pétalos que caen', type: 'check' },
  { key: 'winterDetails', path: ['graphics', 'winterDetails'], label: 'Huellas en la nieve y vaho con el frío', type: 'check' },
  { key: 'rainbow', path: ['graphics', 'rainbow'], label: 'Arcoíris al acabar de llover', type: 'check' },
  { key: 'aurora', path: ['graphics', 'aurora'], label: 'Auroras boreales en las noches de invierno', type: 'check' },
  { key: 'shootingStars', path: ['graphics', 'shootingStars'], label: 'Estrellas fugaces', type: 'check' },
  // when: la opción solo sale si se cumple. redraw: al cambiarla se redibuja la sección (otras dependen de ella).
  { group: 'Survival' },
  { key: 'difficulty', path: ['survival', 'difficulty'], label: 'Dificultad de los mundos en survival', type: 'select', options: [['tranquila', 'Tranquila (sin hambre ni monstruos)'], ['normal', 'Normal'], ['dificil', 'Difícil']] },
  { key: 'monsters', path: ['survival', 'monsters'], label: 'Monstruos de noche y en las cuevas', type: 'check' },
  { key: 'guide', path: ['survival', 'guide'], label: 'Guía «Qué hago ahora» en el inventario', type: 'check' },
  { group: 'Vida' },
  { key: 'mobs', path: ['mobs', 'enabled'], label: 'Que haya vida (animales y aldeanos)', type: 'check', redraw: true },
  { key: 'life', path: ['mobs', 'life'], label: 'Qué vida quieres', type: 'select', redraw: true, when: () => CONFIG.mobs.enabled,
    options: [['todo', 'Toda'], ['aldeanos', 'Solo aldeanos'], ['animales', 'Solo animales'], ['elegir', 'Elegir uno a uno']] },
  ...[['villager', 'Aldeanos'], ['cow', 'Vacas'], ['pig', 'Cerdos'], ['sheep', 'Ovejas'], ['chicken', 'Gallinas'], ['horse', 'Caballos'], ['fish', 'Peces'], ['tropicalFish', 'Peces tropicales']]
    .map(([k, label]) => ({ key: 'life_' + k, path: ['life', k], label: '· ' + label, type: 'check', redraw: true, when: () => CONFIG.mobs.enabled && CONFIG.mobs.life === 'elegir' })),
  { key: 'villageLife', path: ['mobs', 'villageLife'], label: 'Los aldeanos hacen vida de pueblo', type: 'check', when: () => CONFIG.mobs.enabled && Mobs.allows('villager') },
  { key: 'era', path: ['mobs', 'era'], label: 'Cómo visten (si su pueblo no dice otra cosa)', type: 'select', when: () => CONFIG.mobs.enabled && Mobs.allows('villager'), options: TOWN_ERAS },
  { type: 'action', label: 'Empezar de cero con los aldeanos', button: 'Quitarlos todos…', run: (g) => g.removeVillagers(null), when: () => CONFIG.mobs.enabled && Mobs.allows('villager') },
  { group: 'Mundo' },
  { key: 'autosave', path: ['game', 'autosaveMinutes'], label: 'Autoguardado', type: 'select',
    options: [[0, 'Nunca'], [1, 'Cada minuto'], [3, 'Cada 3 minutos'], [5, 'Cada 5 minutos'], [10, 'Cada 10 minutos']] },
];

// Calidad de gráficos: cada nivel fija estas opciones de golpe. No se guarda aparte: el selector enseña el nivel
// que coincide con las opciones actuales, o "Personalizada" si no coincide ninguno.
const QUALITY_PRESETS = {
  baja: { name: 'Baja', v: { autoRes: 'no', renderDistance: 'Corta', farTerrain: false, resolution: 0.7, smooth: false, anim: false, particles: false, glowLevel: 0, clouds: 'planas', morningFog: false, mirror: false, fireflies: false, fallingLeaves: false, winterDetails: false } },
  media: { name: 'Media', v: { autoRes: 'no', renderDistance: 'Normal', farTerrain: true, resolution: 0.85, smooth: true, anim: true, particles: true, glowLevel: 0.15, clouds: 'planas', morningFog: false, mirror: false, fireflies: true, fallingLeaves: true, winterDetails: true } },
  alta: { name: 'Alta', v: { autoRes: 'no', renderDistance: 'Normal', farTerrain: true, resolution: 1, smooth: true, anim: true, particles: true, glowLevel: 0.3, clouds: '3d', morningFog: true, mirror: true, fireflies: true, fallingLeaves: true, winterDetails: true } },
  ultra: { name: 'Ultra', v: { autoRes: 'no', renderDistance: 'Lejana', farTerrain: true, resolution: 1.25, smooth: true, anim: true, particles: true, glowLevel: 0.3, clouds: '3d', morningFog: true, mirror: true, fireflies: true, fallingLeaves: true, winterDetails: true } },
  // (Como Ultra, pero la resolución baja sola cuando la tarjeta gráfica no llega, y vuelve a subir cuando sobra: autores.js.)
  auto: { name: 'Automática', v: { autoRes: 'fluida', renderDistance: 'Lejana', farTerrain: true, resolution: 1.25, smooth: true, anim: true, particles: true, glowLevel: 0.3, clouds: '3d', morningFog: true, mirror: true, fireflies: true, fallingLeaves: true, winterDetails: true } },
};

const Settings = {
  STORE_KEY: 'mcrf.settings',
  defaults: {},
  remote: false,     // true: también se guardan en saves/opciones.json (juego servido por server.js)
  remoteTimer: 0,

  get(path) { return CONFIG[path[0]][path[1]]; },
  set(path, v) { CONFIG[path[0]][path[1]] = v; },

  // Al arrancar: recordar los valores de config.js y aplicar los guardados.
  load() {
    for (const d of SETTINGS_DEF) if (d.key) this.defaults[d.key] = this.get(d.path);
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(this.STORE_KEY) || '{}'); } catch (e) { saved = {}; }
    for (const d of SETTINGS_DEF) if (d.key && d.key in saved) this.set(d.path, saved[d.key]);
  },

  // Nivel de calidad que coincide con las opciones actuales ('' si ninguno).
  qualityNow() {
    for (const [id, p] of Object.entries(QUALITY_PRESETS))
      if (SETTINGS_DEF.every((d) => !d.key || !(d.key in p.v) || this.get(d.path) === p.v[d.key])) return id;
    return '';
  },

  // Siguiente nivel para la tecla F7: { name, v }. Si lo que hay es una mezcla propia (Personalizada), se recuerda antes de
  // cambiarla, y sale otra vez al dar la vuelta (después de Automática): así no se pierde.
  CUSTOM_KEY: 'mcrf.customQuality',
  nextQuality() {
    const ids = Object.keys(QUALITY_PRESETS), now = this.qualityNow();
    if (!now) {
      const v = {};
      for (const d of SETTINGS_DEF) if (d.key && d.key in QUALITY_PRESETS.baja.v) v[d.key] = this.get(d.path);
      try { localStorage.setItem(this.CUSTOM_KEY, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ }
      return QUALITY_PRESETS[ids[0]];
    }
    const i = ids.indexOf(now) + 1;
    if (i < ids.length) return QUALITY_PRESETS[ids[i]];
    let v = null;
    try { v = JSON.parse(localStorage.getItem(this.CUSTOM_KEY)); } catch (e) { v = null; }
    return v && typeof v === 'object' ? { name: 'Personalizada', v } : QUALITY_PRESETS[ids[0]];
  },

  // Lo que difiere de config.js (solo eso se guarda).
  changed() {
    const out = {};
    for (const d of SETTINGS_DEF) if (d.key && this.get(d.path) !== this.defaults[d.key]) out[d.key] = this.get(d.path);
    return out;
  },

  save() {
    const out = this.changed();
    try { localStorage.setItem(this.STORE_KEY, JSON.stringify(out)); } catch (e) { /* sin almacenamiento */ }
    // Con el servidor también en saves/opciones.json (con una pequeña espera: los deslizadores cambian sin parar).
    if (this.remote) {
      clearTimeout(this.remoteTimer);
      this.remoteTimer = setTimeout(() => {
        fetch('api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(this.changed()) })
          .catch((e) => console.warn('No se pudieron guardar las opciones en la carpeta', e));
      }, 500);
    }
  },

  reset() {
    for (const d of SETTINGS_DEF) if (d.key) this.set(d.path, this.defaults[d.key]);
    try { localStorage.removeItem(this.STORE_KEY); } catch (e) { /* sin almacenamiento */ }
    if (this.remote) this.save();
  },

  // Con el servidor: las opciones de saves/opciones.json mandan sobre las del navegador. Si aún no hay
  // archivo, se crea con las del navegador. Devuelve las claves que han cambiado (para aplicarlas).
  async loadRemote() {
    let r;
    try { r = await fetch('api/settings'); } catch (e) { return []; }
    if (r.status === 404) { this.remote = true; this.save(); return []; }
    if (!r.ok) return [];
    let saved;
    try { saved = await r.json(); } catch (e) { return []; }
    this.remote = true;
    const keys = [];
    for (const d of SETTINGS_DEF) {
      if (!d.key) continue;
      const v = d.key in saved ? saved[d.key] : this.defaults[d.key];
      if (v !== this.get(d.path)) { this.set(d.path, v); keys.push(d.key); }
    }
    try { localStorage.setItem(this.STORE_KEY, JSON.stringify(this.changed())); } catch (e) { /* sin almacenamiento */ }
    return keys;
  },
};
