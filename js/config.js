'use strict';

// =====================================================================
//  CONFIGURACIÓN DE JUANCRAFT
//  Explicación detallada de cada valor en MANUAL.md (sección 5).
//  Después de cambiar algo, guarda el archivo y recarga el juego (F5).
//  Los valores de "world" y "terrain" solo afectan a los MUNDOS NUEVOS.
// =====================================================================

const CONFIG = {
  // ---- Tamaño del mundo (solo mundos nuevos) ----
  world: {
    width: 512,        // Ancho en bloques (eje X). 16 a 1024.
    depth: 512,        // Fondo en bloques (eje Z). 16 a 1024.
    height: 256,        // Altura máxima de construcción (eje Y). 16 a 256.
    waterLevel: 32,    // Nivel del mar. Es también la profundidad máxima
                       // aproximada bajo el mar hasta el lecho de roca (y = 0).
  },

  // ---- Generación del terreno (solo mundos nuevos) ----
  terrain: {
    baseOffset: 0,     // Sube (+) o baja (-) todo el terreno respecto al mar.
    hills: 26,         // Altura de las colinas grandes.
    detail: 6,         // Rugosidad pequeña del suelo.
    mountains: 85,     // Altura de las montañas (0 = sin montañas).
    caves: true,       // Generar cuevas.
    sites: true,       // Ruinas, campamentos, criptas y templos en los mundos nuevos.
    caveSize: 1.0,     // Grosor de las cuevas (0.5 = estrechas, 2 = enormes).
    lavaLevel: 8,      // Por debajo de esta altura las cuevas se llenan de lava (0 = sin lava).
    trees: 1.0,        // Multiplicador de cantidad de árboles (0 = ninguno).
    flowers: 1.0,      // Multiplicador de cantidad de flores.
    villages: true,    // Generar pueblos (casas, pozo y caminos).
    ores: 1.0,         // Multiplicador de cantidad de minerales.
  },

  // ---- Personaje ----
  player: {
    walkSpeed: 5,        // Velocidad andando (bloques por segundo).
    sprintSpeed: 7.5,      // Velocidad corriendo (doble W o mantener Q), en bloques por segundo.
    flySpeed: 10,          // Velocidad volando (bloques por segundo).
    flySprintSpeed: 20,    // Velocidad volando rápido (correr mientras vuelas), en bloques por segundo.
    swimSpeedFactor: 0.5,  // Multiplicador de velocidad dentro del agua.
    sneakSpeedFactor: 0.3, // Multiplicador de velocidad agachado (Mayús).
    sprintFovBoost: 8,      // Grados que se abre la vista al correr (0 = sin efecto).
    jumpHeight: 1.15,      // Altura del salto en bloques (más de 1 para subir un bloque).
    stepHeight: 0.6,       // Altura que se sube andando sin saltar (escaleras). 0 = desactivado.
    gravity: 32,           // Gravedad (bloques/s²). Menos = caídas más lentas.
    maxFallSpeed: 78,      // Velocidad máxima de caída (bloques por segundo).
    height: 1.8,           // Altura del personaje en bloques.
    eyeHeight: 1.62,       // Altura de los ojos (cámara) en bloques.
    width: 0.6,            // Anchura del personaje en bloques.
    allowFlying: true,     // Permitir volar (doble espacio o V).
    fov: 70,               // Campo de visión en grados (50 a 110).
    mouseSensitivity: 1.0, // Sensibilidad del ratón (multiplicador).
    keys: '',              // Teclas cambiadas en la ventana Controles («acción:tecla», separadas por comas; js/keys.js).
    invertMouseY: false,   // Invertir el eje vertical del ratón.
  },

  // ---- Construir y destruir ----
  building: {
    reach: 5,                // Distancia máxima (en bloques) para romper y colocar.
    firstRepeatDelay: 0.3,   // Segundos con el botón pulsado hasta empezar a repetir.
    repeatDelay: 0.22,       // Segundos entre repeticiones con el botón pulsado.
    instantBreak: false,     // true = los bloques se rompen de un clic (como antes; en survival no cuenta); false = según su dureza.
    breakSpeed: 1,           // Rapidez al romper con dureza (2 = el doble de rápido, 0.5 = la mitad).
    bedrockBreakable: false, // Permitir romper el lecho de roca.
    toolMaxBlocks: 2000000,  // Máximo de bloques por operación de las herramientas (rellenar, pegar...).
    paintSameMaterial: 'chapados', // Pintar toda la superficie (agachado o Ctrl): 'chapados' = solo los chapados se quedan en el
                             // mismo material; 'siempre' = también pinturas, suelos y techos; 'nunca' = pasa de un material a otro.
    paintPreview: true,      // Con Mayús o Ctrl y una pintura en la mano, resaltar lo que se va a pintar y cuántas caras son.
    undoSteps: 30,           // Operaciones que se pueden deshacer (herramientas y bloques puestos o quitados a mano).
  },

  // ---- Día y noche ----
  time: {
    mode: 'ciclo',          // Modo de los mundos nuevos: 'ciclo', 'dia' o 'noche'.
    dayLengthMinutes: 20,   // Duración de un día completo en el modo ciclo (minutos reales).
    nightBrightness: 0.16,  // Luz del cielo por la noche (0 = negro total, 1 = como de día).
    eclipses: 'veces',      // Eclipses de sol y de luna: 'veces' (uno de cada clase cada 16 días), 'diario' o 'nunca' (firmament.js).
    seasonDays: 3,          // Días de juego que dura cada estación (con la estación «Automática»: seasons.js).
  },

  // ---- Comportamiento de los bloques ----
  physics: {
    siegeBreaks: true,    // Las armas (del jugador y de asedio) rompen bloques.
    weaponWear: true,     // Las armas acumulan daño según el material; false = rompen todo de un golpe.
    weaponReload: true,   // Las armas tardan en recargar; false = disparan seguido (las de mano, como mucho cada 0,12 s;
                          // las máquinas de asedio y los cañones quedan listos casi al momento).
    liquidMode: 'moderno', // Cómo se extienden el agua y la lava en los mundos nuevos:
                           //  'moderno' = hasta waterSpread / lavaSpread bloques desde su origen (como Minecraft actual),
                           //  'clasico' = sin límite (como Minecraft Classic), 'quieto' = no se mueven.
    waterSpread: 7,      // Bloques que avanza el agua desde su origen en modo moderno (1-7).
    lavaSpread: 3,       // Bloques que avanza la lava desde su origen en modo moderno (1-3).
    waterDelay: 0.2,     // Segundos que tarda el agua en avanzar un bloque.
    lavaDelay: 0.9,      // Segundos que tarda la lava en avanzar un bloque.
    sandFalls: true,     // La arena y la grava caen.
    grassGrows: true,    // La tierra iluminada se cubre de hierba (y la hierba tapada muere).
    saplingsGrow: true,  // Los brotes se convierten en árboles.
    treeGrowth: 1,       // Rapidez con que crecen los brotes: 1 = normal (unos 27 min de media) ... 10 = diez veces más rápido.
    treeInstant: false,  // Crecimiento instantáneo: el brote se hace árbol nada más plantarlo (manda sobre treeGrowth).
    plantsGrow: true,    // Crecen el cactus y la caña de azúcar (hasta 3 bloques) y los cultivos.
    cropGrowth: 1,       // Rapidez con que crecen los cultivos: 1 = normal (unos 15 min con agua cerca) ... 10 = diez veces más rápido.
    pondsFreeze: true,         // En invierno, los estanques se hielan (se puede andar por encima; winter.js).
    copperOxidizes: true, // El cobre se va oxidando (verde) con el tiempo.
    fireSpreads: true,     // El fuego se propaga y se apaga solo (false = fuego decorativo, siempre quieto).
    fireBurnsBlocks: true, // El fuego destruye la madera, la lana, las hojas... que quema.
    treesFall: true,       // Al talar un árbol (romper un tronco), lo de encima cae entero (treefall.js).
    tntExplodes: true,     // La TNT se puede encender (clic derecho o fuego) y explota.
    tntPower: 4,           // Radio de la explosión de la TNT en bloques (1 a 50).
    collapseMode: 'no',    // Derrumbes realistas: lo que se queda colgando en el aire al destruir algo se cae.
                           //  'no' = nada se derrumba (como siempre),
                           //  'asedio' = solo con explosiones, armas y fuego,
                           //  'todo' = también al romper bloques a mano.
  },

  // ---- Sonido ----
  audio: {
    soundVolume: 0.8,  // Volumen de los efectos (0 a 1).
    musicVolume: 0.35, // Volumen de la música (0 a 1). La tecla M cambia entre todo / solo efectos / silencio.
    ambientVolume: 0.6, // Volumen de los sonidos de ambiente: fuego, lluvia, agua (0 a 1).
    stepVolume: 0.7,   // Volumen de los pasos (0 a 1).
    echo: true,        // Eco de los efectos en cuevas y salas grandes.
    natureSounds: true, // Pájaros de día; grillos, ranas y búhos de noche (según el bioma). Usan el volumen del ambiente.
  },

  // ---- Gráficos ----
  // ---- Vista en tercera persona (C o F5) ----
  view: {
    thirdDistance: 4,      // Distancia de la cámara al personaje, en bloques.
    zoomFactor: 4,         // Cuánto acerca el zoom (mantener Z).
    aimMaxDist: 0,         // Hasta dónde mide la mira la distancia (zoom y F3), en bloques. 0 = hasta donde se ve.
    zoomRange: true,       // Con el zoom (Z), sacar debajo de la mira la distancia y el nombre de lo que apuntas.
  },

  graphics: {
    resolution: 1,         // Resolución de dibujo (1 = la de la pantalla; menos = más rápido, más = más nítido).
    autoResolution: 'no', // Si la tarjeta gráfica no llega, bajar la resolución sola: 'no', 'nitida' (hasta el 75 %) o 'fluida' (hasta el 45 %).
    smoothLighting: true,  // Iluminación suave: esquinas sombreadas y transiciones de luz (false = estilo clásico).
    dynamicLights: true,   // Llevar una antorcha en la mano ilumina alrededor.
    offhandTorch: true,    // A oscuras, la antorcha (o el farol) de la barra, en la mano izquierda.
    winterDetails: true,   // Huellas en la nieve y vaho al respirar con frío (winter.js).
    connectedTextures: true, // El cristal se une sin líneas entre bloques iguales.
    animatedTextures: true, // Agua, lava y fuego animados.
    particles: true,        // Partículas (romper bloques, humo, llamas, chispas).
    lightLevel: 'intensa',  // Brillo de las luces (antorchas, lámparas...): 'normal', 'intensa' o 'muy intensa'.
    glowLevel: 0.3,         // Intensidad del halo de luz alrededor de llamas, faroles y lámparas (0 = sin halo, 1 = máximo).
    clouds: '3d',           // Nubes: '3d' (con volumen), 'planas' (como el clásico) o 'ninguna'.
    farTerrain: true,       // Horizonte lejano: el terreno simplificado se ve más allá de la distancia de visión.
    morningFog: true,       // Bruma suave al amanecer.
    maxParticles: 6000,     // Máximo de partículas a la vez (versión 12: 6000, para los fuegos artificiales).
    mirrorReflections: true, // El cristal espejo refleja el entorno (false = solo brilla, más rápido).
    mirrorResolution: 128,   // Calidad del reflejo (64, 128 o 256; más = más nítido y más lento).
    fireflies: true,         // Luciérnagas de noche en pantanos, bosques, llanuras, jungla y cerezales.
    fallingLeaves: true,     // Hojas que caen de los árboles (pétalos en el cerezal); más con viento y tormenta. Necesita las partículas.
    rainbow: true,           // Arcoíris al acabar de llover, si el sol está fuera.
    aurora: true,            // Auroras boreales en las noches despejadas de invierno (aurora.js).
    shootingStars: true,     // Estrellas fugaces en las noches despejadas (firmament.js).
  },

  // ---- Vida: qué seres se ven (mobs.life: 'elegir') ----
  life: { villager: true, cow: true, pig: true, sheep: true, chicken: true, fish: true, tropicalFish: true, horse: true },

  // ---- Modo survival ----
  survival: {
    difficulty: 'normal',   // 'tranquila' (sin hambre y la mitad de daño), 'normal' o 'dificil'. En una partida compartida, la del anfitrión.
    guide: true,            // La guía «Qué hago ahora» del inventario.
    monsters: true,         // Monstruos de noche y en las cuevas (en 'tranquila', nunca). En una partida compartida, lo decide el anfitrión.
  },

  // ---- Vida: animales y aldeanos ----
  mobs: {
    enabled: true,  // Vacas, cerdos, ovejas y gallinas.
    density: 1.0,   // Multiplicador de la cantidad de animales en los mundos nuevos (0 = ninguno).
    life: 'todo',   // Qué vida hay: 'todo', 'aldeanos' (solo ellos), 'animales' (sin aldeanos) o 'elegir' (los de life, aquí arriba). Lo demás se esconde, no se borra.
    era: 'antigua',   // De qué época visten los aldeanos que no viven en un pueblo con la suya elegida: 'medieval', 'antigua', '1900' o 'actual' (towns.js).
    villageLife: true, // Los aldeanos hacen vida de pueblo: casa, paseos, refugiarse de la lluvia... (villagers.js). false = pasean sin más.
  },

  // ---- Clima ----
  weather: {
    mode: 'variable',     // Modo de los mundos nuevos: 'variable' (llueve a ratos), 'despejado' o 'lluvia'.
    avgClearMinutes: 10,  // En modo variable: minutos que dura, de media, el tiempo despejado.
    avgRainMinutes: 3,    // En modo variable: minutos que dura, de media, la lluvia.
    stormChance: 0.3,     // En modo variable: probabilidad de que una lluvia sea tormenta (rayos y truenos).
    lightningHits: false, // Los rayos caen en los árboles (y a veces los prenden) y en las puntas de remate, que hacen de pararrayos (lightning.js).
  },

  // ---- Partida ----
  game: {
    autosaveMinutes: 0,        // Minutos entre autoguardados (0 = desactivado).
    renderDistance: 'Normal',  // Distancia inicial: 'Lejana', 'Normal', 'Corta' o 'Mínima'.
    loadLastSave: true,        // Al abrir el juego, cargar la última partida guardada.
    compass: true,             // Mini brújula en la esquina (también en Opciones y con F9).
    minimap: false,            // Mostrar un minimapa en la esquina (también en Opciones).
    handHints: true,           // Al cambiar de pieza, una línea con cómo se usa encima de la barra rápida (F6: la ayuda entera).
  },
};

// Corrige valores fuera de rango para que el juego no falle.
(function validateConfig(c) {
  const fix = (obj, key, min, max, int) => {
    let v = Number(obj[key]);
    if (!Number.isFinite(v)) v = min;
    if (int) v = Math.round(v);
    const nv = Math.min(max, Math.max(min, v));
    if (nv !== obj[key]) console.warn(`config: ${key}=${obj[key]} fuera de rango, se usa ${nv}`);
    obj[key] = nv;
  };
  fix(c.world, 'width', 16, 1024, true);
  fix(c.world, 'depth', 16, 1024, true);
  fix(c.world, 'height', 16, 256, true);
  fix(c.world, 'waterLevel', 1, c.world.height - 4, true);
  fix(c.terrain, 'caveSize', 0, 4);
  fix(c.terrain, 'lavaLevel', 0, c.world.height, true);
  fix(c.player, 'walkSpeed', 0.1, 100);
  fix(c.player, 'sprintSpeed', 0.1, 100);
  fix(c.player, 'flySpeed', 0.1, 200);
  fix(c.player, 'flySprintSpeed', 0.1, 400);
  fix(c.player, 'swimSpeedFactor', 0.05, 2);
  fix(c.player, 'sneakSpeedFactor', 0.05, 1);
  fix(c.player, 'sprintFovBoost', 0, 30);
  fix(c.player, 'jumpHeight', 0, 20);
  fix(c.player, 'stepHeight', 0, 1.5);
  fix(c.player, 'gravity', 1, 200);
  fix(c.player, 'maxFallSpeed', 1, 500);
  fix(c.player, 'height', 0.5, 3);
  fix(c.player, 'eyeHeight', 0.2, c.player.height - 0.05);
  fix(c.player, 'width', 0.2, 0.95);
  fix(c.player, 'fov', 30, 120);
  fix(c.player, 'mouseSensitivity', 0.05, 10);
  fix(c.view, 'aimMaxDist', 0, 2048);
  fix(c.building, 'reach', 1, 64);
  fix(c.physics, 'treeGrowth', 1, 10, true); fix(c.physics, 'cropGrowth', 1, 10, true);
  fix(c.building, 'firstRepeatDelay', 0.02, 5);
  fix(c.building, 'repeatDelay', 0.02, 5);
  fix(c.building, 'breakSpeed', 0.1, 20);
  fix(c.physics, 'waterDelay', 0.02, 60);
  fix(c.physics, 'waterSpread', 1, 7, true);
  fix(c.physics, 'lavaSpread', 1, 3, true);
  fix(c.physics, 'tntPower', 1, 50);
  if (c.physics.liquidsFlow === false) c.physics.liquidMode = 'quieto'; // compatibilidad con la opción antigua
  if (!['moderno', 'clasico', 'quieto'].includes(c.physics.liquidMode)) c.physics.liquidMode = 'moderno';
  fix(c.physics, 'lavaDelay', 0.02, 60);
  fix(c.game, 'autosaveMinutes', 0, 1440);
  fix(c.building, 'toolMaxBlocks', 1, 50000000, true);
  fix(c.building, 'undoSteps', 0, 100, true);
  if (!['chapados', 'siempre', 'nunca'].includes(c.building.paintSameMaterial)) c.building.paintSameMaterial = 'chapados';
  fix(c.time, 'dayLengthMinutes', 0.5, 1440);
  fix(c.time, 'nightBrightness', 0, 1);
  fix(c.time, 'seasonDays', 0.25, 100);
  fix(c.graphics, 'maxParticles', 100, 20000, true);
  fix(c.audio, 'soundVolume', 0, 1);
  fix(c.audio, 'musicVolume', 0, 1);
  fix(c.audio, 'ambientVolume', 0, 1);
  fix(c.audio, 'stepVolume', 0, 1);
  fix(c.graphics, 'mirrorResolution', 32, 512, true);
  fix(c.graphics, 'resolution', 0.25, 2);
  if (!['no', 'nitida', 'fluida'].includes(c.graphics.autoResolution)) c.graphics.autoResolution = 'no';
  if (c.physics.collapseMode === true) c.physics.collapseMode = 'todo';   // por si se pone un sí/no
  if (c.physics.collapseMode === false) c.physics.collapseMode = 'no';
  if (!['no', 'asedio', 'todo'].includes(c.physics.collapseMode)) c.physics.collapseMode = 'no';
  if (!['ciclo', 'dia', 'noche'].includes(c.time.mode)) c.time.mode = 'ciclo';
})(CONFIG);
