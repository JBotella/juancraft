'use strict';

// =====================================================================
//  Ayudas del modo survival: para qué sirve lo que llevas (en la línea de encima de la barra, en F6 y con clic derecho en
//  un taller), avisos de hambre y la guía «Qué hago ahora» del inventario.
// =====================================================================

// Para qué sirve cada material, y de dónde sale lo que no se fabrica.
const MAT_USES = {
  tronco: 'Haz 4 tablones con cada uno, en el inventario.', madera: 'Para casi todo lo de madera, en la mesa de trabajo.', piedra: 'Para lo de piedra, en el banco de cantero, y para el horno.',
  tierra: 'Con 2 haces arcilla en el banco de cantero.', arena: 'En el horno, con carbón, se hace cristal.', arcilla: 'En el horno, con carbón, se hacen ladrillos.', ladrillo: 'Para tejas, terracota y macetas, en el banco de cantero.',
  cristal: 'Para ventanas, lámparas e invernaderos, en el horno.', carbon: 'Para antorchas, y para el horno: ladrillos, cristal y lingotes.', mineralHierro: 'En el horno, con 1 de carbón, da 2 lingotes de hierro.', mineralOro: 'En el horno, con 1 de carbón, da 2 lingotes de oro.',
  mineralCobre: 'En el horno, con 1 de carbón, da 2 lingotes de cobre.', cobre: 'Para lo de cobre, bronce y zinc, en el yunque.', diamante: 'Para las herramientas que más duran, en el yunque.',
  cuero: 'Con 6 haces una armadura de cuero en el telar.',
  hierro: 'Para lo de metal, en el yunque. El yunque se hace en la mesa de trabajo con 8.', oro: 'Para lo dorado, en el yunque.', lana: 'Para camas, alfombras, cortinas y banderas, en el telar.', planta: 'Para lana en el telar, pinturas y setos.',
  manzana: 'Con unas y un tablón haces un cesto de manzanas en la mesa de trabajo.',
  zanahoria: 'Se siembra en tierra labrada, se come, y a los cerdos les encanta.', patata: 'Se siembra en tierra labrada. Cruda no se come: ásala en el horno. También les gusta a los cerdos.',
  calabaza: 'Está cruda: ásala en el horno, o haz una tarta con huevo y trigo. Con una haces 4 semillas en la mesa de trabajo.', sandia: 'Se come, o con una haces 4 semillas en la mesa de trabajo.', leche: 'Para hacer queso en el horno: el cubo se recupera.', huevo: 'Para tartas y platos con huevos, en el horno.',
  trigo: 'No se come así: en el horno, con 2 haces pan. Vacas y ovejas te siguen si lo llevas, y crían si se lo das.', pescado: 'Está crudo: ásalo en el horno. También sirve para platos y cestas de pescado.', carne: 'Está cruda, no se come así: cocínala en un horno, en la pestaña Comida.', palo: 'Para antorchas, a mano, y para el telar.',
};
const GET_FROM = [[/^Pescado$/, 'Pescando, con una caña.'], [/^Pescado tropical$/, 'Pescando, sobre todo en aguas cálidas (desierto, sabana y jungla).'], [/^(Mapa del tesoro|Bolsa de monedas)$/, 'En los cofres de ruinas y campamentos. Los mapas, también pescando.'], [/^(Espada del alba|Pico del minero|Cota ligera)$/, 'Pieza única: está en el cofre de algún sitio por descubrir.'], [/^Semillas de trigo$/, 'Rompiendo hierba alta. También las vende el granjero.'], [/^(Zanahoria|Patata)$/, 'De un huerto. La primera, rompiendo hierba alta o del granjero.'], [/^Trigo$/, 'Sembrando sus semillas en tierra labrada.'], [/^(Calabaza|Sandía)$/, 'Sembrando sus semillas: sale al lado de la mata. También las hay por el campo.'], [/^Huevo$/, 'Lo ponen en el suelo las gallinas a las que has dado de comer.'], [/^Cubo de leche$/, 'Clic derecho en una vaca con un cubo vacío.'], [/^Huevo de (vaca|cerdo|oveja|gallina)$/, 'Lo vende el granjero.'], [/^Montón de manzanas$/, 'De los robles y robles oscuros: a veces, al caer o al romper sus hojas.'], [/^Brote/, 'Talando su árbol (1 o 2 al caer) y, a veces, rompiendo sus hojas. El granjero también vende algunos.'], [/^Tronco/, 'Talando árboles.'], [/^Piedra$/, 'Cavando.'], [/^Tierra$/, 'Cavando (la hierba da tierra).'], [/^Mena de carbón/, 'Bajo tierra, con cualquier pico.'], [/^Mena de (cobre|hierro)/, 'Bajo tierra, con un pico de piedra o mejor.'], [/^Mena de oro/, 'Muy hondo, con un pico de hierro o de diamante.'], [/^(Mena de d|D)iamante/, 'En lo más hondo, con un pico de hierro o de diamante.'], [/^Cuero$/, 'Golpeando vacas, cerdos u ovejas.'], [/^Hueso$/, 'De los esqueletos. Un soldado te lo cambia por monedas.'], [/^Hilo$/, 'De las arañas, o de lana en el telar.'], [/^Carne cruda$/, 'Golpeando vacas, cerdos, ovejas, gallinas o peces.']];

// La guía: [clave, qué, cómo, qué hay que llevar para darlo por hecho (o null: lo dice otra parte)].
const GUIDE_STEPS = [
  ['tronco', 'Tala un árbol', 'Mantén el clic izquierdo en un tronco. Con uno basta para empezar.', /^Tronco/],
  ['tablones', 'Haz tablones', 'Aquí a la derecha: clic en Tablones. Cada tronco da 4.', /^Tablones/],
  ['mesa', 'Haz una mesa de trabajo', 'Cuesta 4 tablones. Colócala en el suelo y haz clic derecho en ella para usarla.', /^Mesa de trabajo$/],
  ['pico', 'Haz un pico', 'En la mesa de trabajo, con 3 tablones y 2 palos (los palos, con tablones). Llévalo en la mano: sin él, la piedra cuesta mucho y el carbón no sale.', /^Pico de (madera|piedra|hierro|diamante)$/],
  ['piedra', 'Consigue piedra', 'Cava hacia abajo o busca una montaña. Necesitas unas 12.', /^(Piedra|Roca|Granito|Diorita|Andesita|Toba|Arenisca)$/],
  ['horno', 'Haz un horno de leña', 'En la mesa de trabajo, con 8 piedras. Sirve para cocinar y para fundir.', /^Horno de leña$/],
  ['pico2', 'Haz un pico de piedra', 'En la mesa de trabajo, con 3 piedras y 2 palos. Va más rápido y saca cobre y hierro.', /^Pico de (piedra|hierro|diamante)$/],
  ['comer', 'Come algo', 'La carne cruda se cocina en el horno (pestaña Comida). También valen el pan y las manzanas, de las hojas de roble. Ponlo en la barra y mantén el clic derecho.', null],
  ['arbol', 'Planta un árbol', 'Al caer un árbol te da 1 o 2 brotes; las hojas, a veces, también. Clic derecho con uno en hierba o tierra, a cielo abierto.', null],
  ['luz', 'Haz antorchas', 'A mano, con 4 palos y 1 de carbón. El carbón sale de su mena o de quemar un tronco en el horno.', /^Antorcha$/],
  ['cantero', 'Haz un banco de cantero', 'En la mesa de trabajo: 4 tablones y 4 piedras. Hace todo lo de piedra y ladrillo.', /^Banco de cantero$/],
  ['lana', 'Consigue lana', 'Clic derecho en una oveja. O 4 plantas en el telar.', /^Lana /],
  ['telar', 'Haz un telar', 'En la mesa de trabajo: 6 tablones y 4 palos.', /^Telar$/],
  ['cama', 'Haz una cama y duerme', 'En el telar, con lana. Haz clic derecho en ella: reaparecerás ahí si mueres.', null],
  ['huerto', 'Planta un huerto', 'Las semillas salen al romper hierba alta. Haz una azada (2 tablones y 2 palos), clic derecho en tierra o hierba, y otra vez con las semillas. Con agua a 4 bloques crece el doble de rápido.', null],
  ['criar', 'Cría animales', 'Dale trigo a dos vacas u ovejas (zanahorias o patatas a los cerdos, semillas a las gallinas), con clic derecho: tendrán una cría.', null],
  ['pescar', 'Pesca algo', 'Haz una caña (3 palos y 2 de lana o hilo), clic derecho hacia el agua y, cuando se hunda el corcho, clic otra vez.', null],
  ['cofre', 'Haz un cofre', 'En la mesa de trabajo, con 8 tablones. Clic derecho para guardar cosas.', /^Cofre$/],
  ['hierro', 'Consigue hierro', 'Busca menas de hierro bajo tierra, sácalas con un pico de piedra y fúndelas en el horno con carbón: cada una da 2 lingotes.', /^Lingote de hierro$/],
  ['yunque', 'Haz un yunque', 'En la mesa de trabajo: 8 lingotes de hierro y 2 piedras. Hace todo lo de metal.', /^Yunque$/],
  ['pico3', 'Haz un pico de hierro', 'En el yunque, con 3 lingotes de hierro y 2 palos. Saca oro y diamante. Ahí también se reparan las herramientas.', /^Pico de (hierro|diamante)$/],
  ['armadura', 'Ponte una armadura', 'La de cuero, en el telar, con 6 de cuero (lo dan vacas, cerdos y ovejas). Clic derecho con ella en la mano.', null],
  ['comercio', 'Comercia con un aldeano', 'Clic derecho en uno que esté trabajando. Si ninguno tiene oficio, pon un Cartel de oficio cerca de su pueblo.', null],
  ['encargo', 'Mira un encargo', 'Haz un Tablón de encargos (6 tablones, en la mesa de trabajo) y clic derecho en él: cada día pide una cosa y la paga bien.', null],
  ['caballo', 'Doma un caballo', 'Los hay en llanuras y sabanas. Dale manzanas o zanahorias hasta que confíe en ti. Con una silla (4 de cuero y 1 lingote de hierro) galopa; silba con H para llamarlo.', null],
  ['pocion', 'Haz una poción', 'En un caldero (4 lingotes de hierro, en el yunque), con flores, cristal y algo más: curarte, correr, ver de noche o respirar bajo el agua.', /^Poción /],
  ['explorar', 'Descubre un sitio', 'En los mundos nuevos hay torres, criptas, campamentos y templos con cofres, lejos de donde apareces. Están vigilados: ve armado. En un mundo de antes no los hay.', null],
  ['diamante', 'Encuentra un diamante', 'Está en lo más hondo, cerca del lecho de roca. Con 3 y 2 palos tienes el mejor pico.', /^Diamante$/],
];

const Guide = {
  // ---------- Qué es lo que llevas ----------
  muslos(id) { const f = foodOf(id) / 2; return String(f).replace('.', ',') + (f === 1 ? ' muslo' : ' muslos'); },
  cost(P) { return Object.entries(P.cost).map(([m, n]) => n + ' × ' + CRAFT_MATS[m].name.toLowerCase()).join(' y '); },
  // Líneas de ayuda de un bloque en survival, y la corta (hint).
  about(id) {
    Craft.init();
    id = itemOf(id);
    const L = [], P = Craft.price(id), st = Craft.stationOf(id), m = Craft.matOf.get(id), f = foodOf(id);
    let hint = '';
    if (f) { L.push('Se come: mantén pulsado el clic derecho. Llena ' + this.muslos(id) + '. Agachado, se coloca.'); hint = 'Mantén clic derecho: comer (llena ' + this.muslos(id) + ')'; }
    else if (RAW_FOOD.test(BLOCKS[id].name)) { L.push(rawFood(id) + '.'); hint = rawFood(id); }
    if (id === B.SAPLING || BLOCKS[id].sapling) { L.push('Plántalo en hierba o tierra, a cielo abierto y con sitio para el tronco: se hace un árbol.'); hint = 'Clic derecho en hierba o tierra: plantar un árbol'; }
    if (st) { L.push('Taller: colócalo y haz clic derecho en él. ' + CRAFT_STATIONS[st].about); hint = hint || 'Colócalo y clic derecho en él: fabricar'; }
    { const k = Farm.kindOf(id); if (k) { L.push('Clic derecho en tierra labrada: sembrar. Madura en unos 15 minutos con agua a 4 bloques, y el doble en seco. Clic derecho en lo maduro: cosechar y volver a sembrar.' + (CROPS[k].fruit ? ' El fruto sale al lado y la mata sigue dando.' : '')); if (!f) hint = 'Clic derecho en tierra labrada: sembrar'; } }
    if (id === SURV12.map) { L.push('Clic derecho: marca en tu mapa el sitio por descubrir más cercano.'); hint = 'Clic derecho: ver qué sitio marca'; }
    { const k = Object.keys(SURV12.potions).find((q) => SURV12.potions[q] === id); if (k) { L.push('Clic derecho: beberla. ' + POTIONS[k].text.charAt(0).toUpperCase() + POTIONS[k].text.slice(1) + '. Agachado, se coloca.'); hint = 'Clic derecho: beberla (' + POTIONS[k].text + ')'; } }
    if (id === SURV12.gate) { L.push('Pon varias por donde quieras que pase la carrera, en orden. Clic derecho en una: empezar.'); hint = 'Coloca varias y clic derecho en una: correr'; }
    if (SURV12.teams.includes(id)) { L.push('Pon el rojo y el azul, cada uno en su base. Clic derecho: jugar por equipos (dos jugadores o más).'); hint = 'Pon los dos y clic derecho en uno: jugar'; }
    if (id === SURV12.zip) { L.push('Pon dos, a distinta altura. Clic derecho en uno y luego en el otro: se unen con un cable (hasta 80 bloques). Después, clic derecho en el más alto: te deslizas. Agachado, para unirlo con más postes.'); hint = 'Pon dos postes y clic derecho en cada uno'; }
    if (id === SURV12.glider) { L.push('Salta desde un sitio alto y haz clic derecho en el aire. Mirando abajo coge velocidad; mirando arriba, sube un poco. Aterrizas sin daño.'); hint = 'En el aire, clic derecho: abrirla'; }
    if (SURV12.balloons.includes(id)) { L.push('Colócalo a cielo abierto y clic derecho en la cesta: a volar. Espacio, subir; Mayús, bajar. El viento cambia de dirección con la altura. Caben dos.'); hint = 'Colócalo al aire libre y clic derecho: volar'; }
    if (id === SURV12.helmet) { L.push('Póntelo con clic derecho, o Mayús + clic en el inventario. Su lámpara alumbra hacia donde miras, lleves lo que lleves en las manos. ' + Keys.name('lamp') + ': encenderla o apagarla. No se gasta.'); hint = 'Clic derecho: ponértelo. ' + Keys.name('lamp') + ': su luz'; }
    if (/^Antorcha$/.test(BLOCKS[id].name)) { L.push('Déjala en la barra: a oscuras la llevas en la mano izquierda y alumbra mientras usas otra cosa. Con un pico, un hacha o una pala, clic derecho la coloca.'); hint = 'Déjala en la barra: alumbra aunque lleves otra cosa en la mano'; }
    if (id === SURV12.saddle) { L.push('Clic derecho en un caballo tuyo: con ella puede galopar.'); hint = 'Clic derecho en tu caballo: ensillarlo'; }
    if (id === SURV12.bags) { L.push('Clic derecho en un caballo tuyo: lleva 27 montones, como un cofre. Se abren agachado y con clic derecho.'); hint = 'Clic derecho en tu caballo: ponérselas'; }
    if (id === SURV12.purse) { L.push('Clic derecho: de 10 a 20 monedas.'); hint = 'Clic derecho: coger las monedas'; }
    if (BLOCKS[id].tool && BLOCKS[id].tool.light) L.push('Además, quita la mitad del daño de las caídas.');
    if (id === SURV12.bucket) { L.push('Clic derecho en una vaca: ordeñarla.'); hint = 'Clic derecho en una vaca: leche'; }
    if (id === SURV12.board) { L.push('Colócalo en un pueblo y haz clic derecho en él: cada día, un encargo bien pagado.'); hint = 'Colócalo y clic derecho en él: el encargo de hoy'; }
    if (/^Cartel de oficio$/.test(BLOCKS[id].name)) L.push('Con un oficio, los aldeanos te compran y te venden: clic derecho en uno mientras trabaja.');
    if (isChest(id)) { L.push('Colócalo y haz clic derecho en él: guarda 27 montones.'); hint = 'Colócalo y clic derecho en él: guardar cosas'; }
    const T = BLOCKS[id].tool;
    if (T && T.kind === 'armadura') {
      hint = 'Clic derecho: ponértela (quita el ' + Math.round(T.cut * 100) + ' % de los golpes)';
      L.push('Póntela con clic derecho, o Mayús + clic en el inventario. Quita el ' + Math.round(T.cut * 100) + ' % del daño de monstruos y explosiones. Aguanta ' + T.uses + ' golpes y se repara en un yunque.');
    } else if (T && T.kind === 'cana') {
      hint = 'Clic derecho hacia el agua: pescar';
      L.push('Clic derecho hacia el agua; cuando se hunda el corcho, clic otra vez antes de que se escape. Pican antes al amanecer, al anochecer y con lluvia. Aguanta ' + T.uses + ' capturas.');
    } else if (T && T.kind === 'azada') {
      hint = 'Clic derecho en tierra o hierba: labrarla para sembrar';
      L.push('Labra la tierra con clic derecho, para sembrar. Aguanta ' + TOOLS.uses[T.tier] + ' bloques; gastada, se repara en un yunque.');
    } else if (T) {
      hint = 'En la mano, rompe antes ' + TOOLS.what[T.kind];
      L.push('Herramienta: ' + hint.charAt(0).toLowerCase() + hint.slice(1) + '. Aguanta ' + TOOLS.life(id) + ' bloques; gastada, se repara en un yunque.' + (T.double ? ' Saca el doble de cada mena.' : ''));
      if (T.kind === 'pico') L.push('Saca estas menas: ' + [...TOOLS.ores].filter(([, n]) => n <= T.tier).map(([k]) => BLOCKS[k].name.replace('Mena de ', '')).join(', ') + '.');
    }
    if (m && !st) { L.push(MAT_USES[m]); hint = hint || MAT_USES[m]; }
    if (P) L.push('Se hace ' + (P.st === 'mano' ? 'a mano, en el inventario' : 'en: ' + CRAFT_STATIONS[P.st].name) + '. ' + (P.n > 1 ? P.n + ' cuestan ' : 'Cuesta ') + this.cost(P) + '.');
    else { const g = GET_FROM.find(([re]) => re.test(BLOCKS[id].name)); if (g) L.push('Se consigue: ' + g[1]); }
    return { L, hint };
  },

  // ---------- Avisos ----------
  // Con hambre: una vez al bajar de cada escalón, con lo que se puede hacer con lo que llevas.
  hunger(S) {
    const lv = S.food <= 0 ? 3 : S.food <= SURVIVAL.runFood ? 2 : S.food < SURVIVAL.healFood ? 1 : 0;
    if (lv > (this.level || 0)) S.g.toast(['', 'Tienes hambre y ya no te curas. ', 'Tienes mucha hambre: no puedes correr. ', '¡Te mueres de hambre! '][lv] + this.dinner(S.g.bag));
    this.level = lv;
  },
  dinner(bag) {
    let best = null;
    for (const s of bag.slots) if (s && foodOf(s.id) > (best ? foodOf(best) : 1)) best = s.id;
    if (best) return 'Llevas ' + BLOCKS[best].name + ': en la mano, mantén el clic derecho';
    if (Craft.have(bag, 'carne')) return 'Cocina la carne cruda en un horno';
    if (Craft.have(bag, 'trigo') > 1) return 'Haz pan en un horno con el trigo';
    return 'Caza un animal y cocina la carne, o rompe hojas de roble: a veces dan manzanas';
  },

  // ---------- Qué hago ahora ----------
  done: new Set(),
  start(l) { this.done = new Set(Array.isArray(l) ? l.filter((k) => GUIDE_STEPS.some(([q]) => q === k)) : []); this.level = 0; },
  next() { return GUIDE_STEPS.find(([k]) => !this.done.has(k)) || null; },
  // Mira lo que se lleva. quiet: sin decir nada (al cargar).
  look(bag, quiet) {
    let last = null;
    for (const [k, what, , re] of GUIDE_STEPS) if (re && !this.done.has(k) && bag.slots.some((s) => s && re.test(BLOCKS[s.id].name))) { this.done.add(k); last = what; }
    if (last && !quiet) this.tell(bag);
  },
  mark(k, bag) { if (!this.done.has(k)) { this.done.add(k); this.tell(bag); } },
  tell(bag) {
    if (!CONFIG.survival.guide || bag.g.netLoading) return;
    const n = this.next();
    bag.say(n ? '¡Hecho! Ahora: ' + n[1].charAt(0).toLowerCase() + n[1].slice(1) : '¡Guía completa! Ya sabes todo lo básico');
  },
  // El recuadro del inventario.
  panel(box) {
    if (!CONFIG.survival.guide) return;
    const n = this.next();
    if (!n) return;
    const p = box.appendChild(el('div', 'guideBox'));
    p.appendChild(el('div', 'guideTop', 'Qué hago ahora · ' + (this.done.size + 1) + ' de ' + GUIDE_STEPS.length));
    p.appendChild(el('b', '', n[1])); p.appendChild(el('p', '', n[2]));
    const more = GUIDE_STEPS.filter(([k]) => !this.done.has(k)).slice(1, 3).map((q) => q[1]);
    if (more.length) p.appendChild(el('p', 'guideNext', 'Después: ' + more.join(' · ')));
  },
};
