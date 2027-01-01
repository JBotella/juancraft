'use strict';

// =====================================================================
//  Teclas configurables (ventana «Controles» del menú de pausa).
//  El juego sigue pensando en las teclas de siempre (KeyB, KeyF...): aquí se traduce la que se pulsa de verdad a la de
//  siempre (Keys.resolve). Cada acción tiene una tecla principal, la que se cambia, y a veces otra de más, fija (E, F5,
//  las flechas). Se guardan con las opciones (CONFIG.player.keys): «acción:tecla», solo las cambiadas.
//  Para añadir una tecla nueva al juego: una línea en KEY_ACTIONS y su caso en Game (keydown).
// =====================================================================

// build: solo en el modo construcción (allí mandan sobre las demás). alt: teclas de más, fijas.
const KEY_ACTIONS = [
  { group: 'Moverse' },
  { id: 'forward', label: 'Avanzar (dos toques seguidos: correr)', code: 'KeyW', alt: ['ArrowUp'], move: true },
  { id: 'back', label: 'Retroceder', code: 'KeyS', alt: ['ArrowDown'], move: true },
  { id: 'left', label: 'Izquierda', code: 'KeyA', alt: ['ArrowLeft'], move: true },
  { id: 'right', label: 'Derecha', code: 'KeyD', alt: ['ArrowRight'], move: true },
  { id: 'sprint', label: 'Correr (mantener)', code: 'KeyQ', move: true },
  { id: 'jump', label: 'Saltar, nadar, subir volando (dos toques: volar)', code: 'Space', move: true },
  { id: 'sneak', label: 'Agacharse, bajar volando', code: 'ShiftLeft', alt: ['ShiftRight'], move: true },
  { id: 'fly', label: 'Volar', code: 'KeyV' },
  { id: 'respawn', label: 'Volver al punto de aparición', code: 'KeyR' },
  { id: 'spawn', label: 'Fijar el punto de aparición', code: 'Enter' },
  { group: 'Jugar' },
  { id: 'inventory', label: 'Menú de bloques', code: 'KeyB', alt: ['KeyE'] },
  { id: 'handHelp', label: 'Cómo se usa lo que llevas en la mano', code: 'F6' },
  { id: 'build', label: 'Modo construcción', code: 'KeyG' },
  { id: 'map', label: 'Mapa', code: 'KeyT' },
  { id: 'progress', label: 'Progreso, mejoras y logros', code: 'KeyP' },
  { id: 'museum', label: 'Museo de tus obras', code: 'KeyO' },
  { id: 'lamp', label: 'Luz del casco de minero', code: 'KeyL' },
  { id: 'whistle', label: 'Silbar: viene tu caballo', code: 'KeyH' },
  { id: 'chat', label: 'Chat (multijugador)', code: 'Backquote' },
  { group: 'Ver' },
  { id: 'camera', label: 'Cambiar de cámara', code: 'KeyC', alt: ['F5'] },
  { id: 'zoom', label: 'Zoom, con la distancia a lo que apuntas (mantener)', code: 'KeyZ' },
  { id: 'distance', label: 'Distancia de visión', code: 'KeyF' },
  { id: 'quality', label: 'Calidad de gráficos', code: 'F7' },
  { id: 'minimap', label: 'Minimapa', code: 'F4' },
  { id: 'compass', label: 'Mini brújula', code: 'F9' },
  { id: 'photo', label: 'Modo foto', code: 'F1' },
  { id: 'shot', label: 'Captura de pantalla', code: 'F2' },
  { id: 'debug', label: 'Datos técnicos', code: 'F3' },
  { group: 'Mundo' },
  { id: 'time', label: 'Hora: automática, día o noche', code: 'KeyN' },
  { id: 'season', label: 'Estación del año', code: 'F8' },
  { id: 'decor', label: 'Modo de decoración (Navidad, Halloween, Cyberpunk...)', code: 'F10' },
  { id: 'sleigh', label: 'Trineo (modo Navidad) o submarino (Bajo el mar): subir o bajar', code: 'KeyX' },
  { id: 'weather', label: 'Clima', code: 'KeyY' },
  { id: 'liquids', label: 'Agua y lava', code: 'KeyJ' },
  { id: 'collapse', label: 'Derrumbes realistas', code: 'KeyK' },
  { id: 'sound', label: 'Sonido', code: 'KeyM' },
  { group: 'Modo construcción' },
  { id: 'selA', label: 'Esquina 1 de la selección', code: 'KeyZ', build: true },
  { id: 'selB', label: 'Esquina 2 de la selección', code: 'KeyX', build: true },
  { id: 'fill', label: 'Rellenar con el bloque de la mano (con una pintura: pintar)', code: 'KeyL', build: true },
  { id: 'clear', label: 'Vaciar la selección', code: 'KeyK', build: true },
  { id: 'drain', label: 'Quitar el agua y la lava de la selección', code: 'KeyH', build: true },
  { id: 'copy', label: 'Copiar', code: 'KeyC', build: true },
  { id: 'paste', label: 'Pegar', code: 'KeyP', build: true },
  { id: 'turn', label: 'Girar la copia', code: 'KeyO', build: true },
  { id: 'flip', label: 'Voltear la copia en espejo (izquierda por derecha)', code: 'KeyM', build: true },
  { id: 'pin', label: 'Fijar la copia y moverla con las flechas', code: 'KeyF', build: true },
  { id: 'repeat', label: 'Repetir la copia en fila', code: 'KeyR', build: true },
  { id: 'adjust', label: 'Ajustar la selección con las flechas y la rueda', code: 'KeyJ', build: true },
  { id: 'undo', label: 'Deshacer (también Ctrl + Z, siempre)', code: 'KeyU', build: true },
  { id: 'redo', label: 'Rehacer (también Ctrl + Y, siempre)', code: 'KeyY', build: true },
  { id: 'builds', label: 'Construcciones guardadas', code: 'KeyI', build: true },
  { id: 'tools', label: 'Más herramientas: muros, tejados, casas, terreno...', code: 'Tab', build: true },
  { id: 'exitTool', label: 'Salir de la plantilla, el pincel, la guía o la regla; soltar la copia', code: 'Backspace' },
];

// Lo que no se cambia (se enseña al final de la ventana).
const FIXED_CONTROLS = [
  ['Clic izquierdo', 'romper (mantener: seguir) · golpear, disparar'],
  ['Clic derecho', 'colocar · usar puertas, camas, palancas...'],
  ['Clic central', 'copiar a la mano el bloque al que apuntas'],
  ['Rueda, 1 a 9', 'elegir bloque de la barra'],
  ['Alt + rueda', 'distancia de la cámara, en tercera persona'],
  ['1 a 4 · [ ]', 'con el pincel de terreno: qué hace y su tamaño'],
  ['Flechas, Re Pág, Av Pág, rueda', 'con la copia fijada o ajustando la selección: moverla, agrandarla'],
  ['Esc', 'pausa, o cerrar una ventana'],
];

const Keys = {
  list: KEY_ACTIONS.filter((a) => a.id),
  bound: null,     // acción -> tecla principal
  actions() { return this.list; },
  get(id) { return this.list.find((a) => a.id === id); },

  // Lee las cambiadas (CONFIG.player.keys) y prepara las tablas para traducir.
  load() {
    this.bound = new Map(this.list.map((a) => [a.id, a.code]));
    for (const part of String(CONFIG.player.keys || '').split(',')) {
      const [id, code] = part.split(':');
      if (this.bound.has(id) && code && !this.reserved(code)) this.bound.set(id, code);
    }
    this.tables = { build: new Map(), play: new Map() };
    const put = (a, code) => { const t = this.tables[a.build ? 'build' : 'play']; if (!t.has(code)) t.set(code, a); };
    // (Primero las que has cambiado tú. Y una de construcción sin cambiar no pisa una de moverse que hayas puesto ahí.)
    const mine = (a) => this.bound.get(a.id) !== a.code;
    for (const a of this.list) if (mine(a)) put(a, this.bound.get(a.id));
    for (const a of this.list) if (!mine(a) && !(a.build && this.list.some((q) => q.move && this.bound.get(q.id) === a.code))) put(a, a.code);
    for (const a of this.list) for (const c of a.alt || []) put(a, c);   // (las de más, si nadie las ha cogido)
    this.changed = this.list.some((a) => this.bound.get(a.id) !== a.code);
    this.refresh();
  },
  save() {
    CONFIG.player.keys = this.list.filter((a) => this.bound.get(a.id) !== a.code).map((a) => a.id + ':' + this.bound.get(a.id)).join(',');
    Settings.save();
    this.load();
  },

  // Qué es la tecla pulsada: { code: la de siempre de esa acción, build: si es del modo construcción }. inBuild: si se está
  // en él. Las que no son de ninguna acción pasan tal cual (números, Ctrl...), salvo las que eran de una que se ha cambiado.
  resolve(code, inBuild) {
    if (!this.bound) this.load();
    if (inBuild) { const b = this.tables.build.get(code); if (b) return { code: b.code, build: true, id: b.id }; }
    const a = this.tables.play.get(code);
    if (a) return { code: a.alt && a.alt.includes(code) && code !== this.bound.get(a.id) ? code : a.code, build: false, id: a.id };
    return { code: this.list.some((q) => q.code === code || (q.alt && q.alt.includes(code))) ? '' : code, build: false, id: '' };
  },

  // Las que no se pueden elegir: las usa el navegador, los números de la barra, o son de acompañar a otras.
  reserved(code) { return !code || /^(Escape|Digit\d|F11|F12|Control|Alt|Meta|OS|ContextMenu|PrintScreen|Bracket|CapsLock|Unidentified)/.test(code); },

  // Pone la tecla code a la acción id. Si ya la usaba otra del mismo modo, se la cambia por la que tenía esta. Devuelve
  // { ok, text }: lo que ha pasado (o por qué no se puede).
  set(id, code) {
    const a = this.get(id);
    if (this.reserved(code)) return { ok: false, text: 'La tecla ' + this.codeName(code) + ' no se puede elegir: la usa el navegador o ya es fija en el juego.' };
    const old = this.bound.get(id);
    if (old === code) return { ok: true, text: '' };
    // Una de construcción no puede tapar las de moverse (allí mandaría ella, y no se podría andar), ni al revés.
    const clash = this.list.find((q) => !!q.build !== !!a.build && (q.move || a.move) && (this.bound.get(q.id) === code || (q.alt || []).includes(code)));
    if (clash) return { ok: false, text: this.codeName(code) + ' ya es «' + clash.label + '», y hace falta en el modo construcción. Elige otra.' };
    const other = this.list.find((q) => q !== a && !!q.build === !!a.build && this.bound.get(q.id) === code);
    if (other) {
      const back = this.list.find((q) => !!q.build !== !!other.build && (q.move || other.move) && this.bound.get(q.id) === old);
      if (back) return { ok: false, text: this.codeName(code) + ' ya es «' + other.label + '». Cambia antes esa.' };
      this.bound.set(other.id, old);
    }
    this.bound.set(id, code);
    this.save();
    return { ok: true, text: other ? '«' + other.label + '» pasa a ' + this.codeName(old) + '.' : '' };
  },
  resetAll() { CONFIG.player.keys = ''; Settings.save(); this.load(); },

  // Cómo se llama una tecla (teclado español).
  codeName(code) {
    const N = { Space: 'Espacio', Enter: 'Intro', Tab: 'Tab', Backspace: 'Retroceso', ShiftLeft: 'Mayús', ShiftRight: 'Mayús der.', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
      Backquote: 'º', Minus: '\'', Equal: '¡', Semicolon: 'Ñ', Quote: '´', Backslash: 'Ç', IntlBackslash: '<', Comma: ',', Period: '.', Slash: '-', Insert: 'Insert', Delete: 'Supr', Home: 'Inicio', End: 'Fin',
      PageUp: 'Re Pág', PageDown: 'Av Pág', Escape: 'Esc', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt', AltRight: 'Alt Gr', CapsLock: 'Bloq Mayús', BracketLeft: '[', BracketRight: ']',
      NumpadAdd: '+ (num.)', NumpadSubtract: '- (num.)', NumpadMultiply: '* (num.)', NumpadDivide: '/ (num.)', NumpadEnter: 'Intro (num.)', NumpadDecimal: '. (num.)' };
    if (!code) return '?';
    return N[code] || code.replace(/^Key|^Digit/, '').replace(/^Numpad(\d)$/, '$1 (num.)');
  },
  name(id) { if (!this.bound) this.load(); return this.codeName(this.bound.get(id)); },
  // Con las de más que sigan sirviendo: «B / E».
  names(id) {
    const a = this.get(id), t = this.tables[a.build ? 'build' : 'play'];
    return [this.bound.get(id), ...(a.alt || [])].filter((c, i, l) => l.indexOf(c) === i && t.get(c) === a).map((c) => this.codeName(c)).join(' / ');
  },

  // Los textos que hablan de una tecla (avisos, ventanas), con la que toque ahora.
  text(s) {
    if (!this.changed || typeof s !== 'string') return s;
    const n = (id) => this.name(id);
    return s.replace(/\bZ y X\b/g, () => n('selA') + ' y ' + n('selB')).replace(/\bcópiala con C\b/g, () => 'cópiala con ' + n('copy')).replace(/nada copiado \(C\)/g, () => 'nada copiado (' + n('copy') + ')')
      .replace(/pegar con P \(gira con O\)/g, () => 'pegar con ' + n('paste') + ' (gira con ' + n('turn') + ')').replace(/mantener Z\b/g, () => 'mantener ' + n('zoom')).replace(/\(C\)$/g, () => '(' + n('camera') + ')')
      .replace(/\bF4\b/g, () => n('minimap')).replace(/\bF6\b/g, () => n('handHelp')).replace(/\bF9\b/g, () => n('compass'));
  },
  // Los de la página (index.html): data-k, el nombre de la tecla de esa acción; data-ktitle, la ayuda al pasar el ratón.
  refresh() {
    if (typeof document === 'undefined' || !document.querySelectorAll) return;
    for (const e of document.querySelectorAll('[data-k]')) e.textContent = this.name(e.dataset.k);
    for (const e of document.querySelectorAll('[data-ktitle]')) { const t = e.dataset.title === undefined ? (e.dataset.title = e.title) : e.dataset.title; e.title = (t ? t + ' · ' : '') + 'Tecla ' + this.name(e.dataset.ktitle); }
  },
};
