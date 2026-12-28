// =====================================================================
//  Ayuda de las piezas (versión 12): «Cómo se usa»
// =====================================================================
// La ficha de cada pieza, para la tarjeta del menú (al pasar el ratón), la ayuda de lo que llevas en la mano (F6) y la
// línea corta de encima de la barra rápida al cambiar de pieza. Se escribe sola a partir de lo que la pieza sabe hacer
// (sus propiedades en BLOCKS), así que la tienen todas, también las nuevas; las más especiales llevan además unas líneas
// escritas a mano (HELP_EXTRA), sacadas del manual. Cada línea: [texto, corta] (corta: la que vale para la barra).
const HELP_EXTRA = [
  [/^Mirador (octogonal|hexagonal)$/, [
    'Se pone contra una pared: ocupa 3 de ancho y 2 de alto. Abre la pared de detrás para entrar; el suelo queda a ras del de la casa.',
    'Con otro igual en la mano, clic encima: un piso más, a todo lo ancho.',
    'Sus piezas sueltas (lado, centro, lado) sirven para hacerlo más ancho.',
    'Se pinta por partes, por dentro y por fuera: carpintería, molduras y jambas, piedra y tejado. Agachado (o Ctrl), en todo el mirador.',
    'El cristal se tiñe con un cristal de color en la mano (clic derecho); con cristal sin color, transparente. La vidriera, apuntando a ella.'], 'Clic encima con otro: un piso más'],
  [/^Mirador .*: (lado|centro)/, ['Pieza suelta del mirador: un lado, tantos centros como quieras y el otro lado. Los centros seguidos se juntan en uno recto.']],
  [/^(Balcón|Mirador acristalado)/, [
    'Se pone contra una pared. Se puede entrar: abre la pared de detrás.',
    'Con otro igual en la mano: clic encima, un piso más; clic en un lateral, otro al lado.',
    'Se pinta por partes (agachado o Ctrl, en todo el balcón). El cristal, con un cristal de color en la mano.'], 'Clic encima o al lado con otro: crece'],
  [/^Reloj de torre/, [
    'Con un reloj de torre en la mano, clic en uno puesto: cambia de tamaño (1 x 1 a 5 x 5).',
    'Sin el reloj de torre en la mano, clic derecho: enciende o apaga su luz.',
    'Cerca de una campana, da las horas.'], 'Clic con otro: tamaño · sin él: luz'],
  [/^Reloj de pared$/, ['Se cuelga en una pared; las agujas marcan la hora del juego.', 'Con otro en la mano, clic en él: el grande, con péndulo.'], 'Clic con otro: el grande'],
  [/^Reloj de pie$/, ['Con otro en la mano, clic en él: el alto.'], 'Clic con otro: el alto'],
  [/^Bordillo bajo/, [
    'Muy bajo y macizo (la mitad que una losa): para bordear estanques, parterres y caminos. Va por el lado del bloque hacia el que miras.',
    'Clic derecho: pasa del lado al centro, al lado de enfrente y otra vez al centro. Los que pongas junto a uno por el centro, también por el centro.',
    'Con otro igual en la mano, clic en uno puesto mirando hacia otro lado del bloque: le añade ese lado. Las esquinas se cierran solas.',
    'Un clic con una pintura lo pinta entero; agachado (o Ctrl), todo el bordillo seguido.'], 'Clic derecho: lado o centro'],
  [/^Bomba(s de racimo| de caída libre| de dinamita| pesada| regulable| incendiaria de caída)/, ['Volando, con ella en la mano, se ve por dónde caerá: la trayectoria, el punto de caída y un círculo hasta donde llega.']],
  [/^Campana/, ['Clic derecho: suena (también para los demás jugadores). Cerca de un reloj de torre, da las horas.']],
  [/^(Aspas de molino|Molino multipala|Rueda hidráulica|Noria de cangilones|Piedra de molino|Veleta|Tiovivo|Noria de feria)/, ['Se mueve sola. Empuja si te pones en medio.']],
  [/^Noria de cangilones/, ['Vierte el agua en una acequia que tenga al lado.']],
  [/^Acequia/, ['Lleva el agua: se unen solas y el agua corre de una a otra. La de acueducto va encima de los arcos.']],
  [/^Conducto de chimenea/, ['Lleva el humo desde el fuego hasta el remate: se curva y se desvía solo según lo que tenga al lado.']],
  [/^Remate de chimenea/, ['Va arriba del todo de una chimenea o un conducto: por ahí sale el humo.']],
  [/^(Rastrillo|Torno de rastrillo|Pulsador de puerta de garaje)/, ['Clic derecho en el torno o el pulsador: sube o baja el rastrillo o la puerta.']],
  [/^Fuente danzante/, ['Clic derecho: el siguiente modo: automático (cambia sola de baile cada 6 segundos), pulso, ola, cruce, estallido, alternos, fija (baja, media o alta) y parada.', 'Los chorros salen fuera de la pila, hasta unos 2,5 bloques: déjale sitio alrededor.'], 'Clic derecho: modo'],
  [/^Barca/, ['Ponla en el agua. Clic derecho: te subes. W y S, avante y atrás; A y D, girar. Agachado (Mayús), te bajas.'], 'Clic derecho: subir'],
  [/^Ascensor/, ['De pie encima: salta para subir al siguiente ascensor de la columna; agáchate para bajar.']],
  [/^Huevo de/, ['Clic derecho en una cara: sale el animal ahí.'], 'Clic derecho: sale el animal'],
  [/^(Barril de pólvora|Cartuchos de dinamita|Bomba de mecha|Bomba incendiaria|Carga perforadora|Carga de demolición|Petardo)/, ['Clic derecho: se enciende la mecha y estalla a los pocos segundos. El fuego, otra explosión o el detonador también la encienden.'], 'Clic derecho: encender'],
  [/^Barril de pólvora/, ['Estalla deprisa (radio 3,5) y deja fuego alrededor.']],
  [/^Cartuchos de dinamita/, ['La más fuerte de las de mecha (radio 5); mecha larga, 4 segundos: aléjate.']],
  [/^Bomba incendiaria/, ['Rompe poco (radio 2) y prende fuego en 5 bloques alrededor.']],
  [/^Carga perforadora/, ['Abre un pozo hacia abajo, de unos 3 de ancho y hasta 14 de hondo.']],
  [/^Carga de demolición/, ['Con otra en la mano, clic en ella: cambia el radio (2 a 16 bloques) y se ve un momento la esfera hasta donde llega.', 'Mecha de 5 segundos.'], 'Clic con otra: radio · Clic derecho: encender'],
  [/^Súper TNT/, ['Clic derecho: mecha de 8 segundos, con cuenta atrás. Con otra en la mano, clic en ella: cambia el radio (8, 12, 16, 24, 32, 48 o 64 bloques) y se ve un momento hasta dónde llega.', 'Las grandes tardan un poco en romperlo todo y hacen temblar la vista: aléjate bien.'], 'Clic con otra: radio · Clic derecho: encender'],
  [/^(Cohete|Batería de fuegos)/, ['Clic derecho (o el detonador): se lanza, sube con su estela y estalla en el cielo. Se gasta al lanzarlo; también lo ven los demás jugadores.', 'Varios a la vez: ponlos pegados (en fila o en montón) y enciende uno, o usa el detonador (todos los de 24 bloques, de cerca a lejos).'], 'Clic derecho: lanzar'],
  [/^Batería de fuegos/, ['Lanza tiros seguidos, de formas y colores variados. Con otra en la mano, clic en ella: cuántos (12, 24, 48 o 96; unos 6, 12, 23 o 46 segundos).'], 'Clic con otra: tiros · Clic derecho: lanzar'],
  [/^Carga de corte/, ['Se pega a un lado de un pilar o un muro. Al estallar corta solo una rebanada de dos de alto: lo de encima, sin apoyo, se cae (con los derrumbes activados).', 'Con otra en la mano, clic en ella: el grueso que corta (radio 1 a 4).'], 'Clic con otra: grueso · Clic derecho: encender'],
  [/^(Busto clásico|Jarrón alto de porcelana|Figura sedente|Cabeza de caballo de bronce|Escultura abstracta|Estatua|Obelisco|Columna con figura|León tumbado|Cupido de jardín|Ninfa con cántaro|Enanito de jardín|Garza de bronce|Bola armilar|Figura de seto)/, ['Escultura: al ponerla mira hacia ti. Con otra igual en la mano, clic en ella: la gira un cuarto de vuelta. Al romper una pieza se quita entera.', 'Se pinta por partes (cada material: la figura, el pedestal, el gorro...): la parte donde haces clic; agachado (o Ctrl), en toda la escultura.'], 'Clic con otra: girar'],
  [/^Petardo/, ['Fogonazo de colores y ruido: no rompe nada.']],
  [/^Mina$/, ['Estalla al pisarla (radio 3), un instante después. También con clic derecho, el fuego o el detonador. Volando no salta.'], 'Estalla al pisarla'],
  [/^Detonador/, ['Clic derecho: enciende todas las cargas y la TNT en 24 bloques, de la más cercana a la más lejana.'], 'Clic derecho: detonar'],
  [/^Cuadro grande/, ['Ocupa 2 x 2 en una pared (hacia la derecha y hacia arriba). Clic derecho: otro dibujo.']],
  [/^Cuadro/, ['Se cuelga en una pared. Clic derecho: otro dibujo.']],
  [/^Vía impulsora/, ['Se une como la vía normal. Con energía (al lado o en el bloque de debajo) acelera la vagoneta; si está parada, la lanza (hacia donde iba, o hacia donde sigue la vía). Sin energía la frena hasta pararla: una estación.', 'Varias seguidas dan más velocidad, y se pasan la energía: basta con una palanca o un cable en una para encender hasta 8 a cada lado.']],
  [/^Vía$/, ['Va sobre un bloque macizo y se une sola con las de al lado: recta, esquina o cuesta (pon la siguiente un bloque más arriba). En un cruce, sigue recta en el sentido en que la pusiste.', 'Para curvas grandes o peraltadas y cuestas suaves, los tramos de un clic de la pestaña Vías.']],
  [/^(Locomotora (de vapor|diésel)|Automotor|Tranvía clásico|Ténder|Coche de viajeros|Vagón (abierto|plataforma|cerrado|cisterna))/, ['Tamaño real (un bloque, un metro). Clic derecho en una vía con sitio a los dos lados. Cerca del extremo de un tren, se engancha solo a él.', 'Con motor: clic derecho te sube; W sube el regulador (hacia donde miras), S lo baja y, a cero, frena; clic izquierdo, bocina o campana; Mayús te baja. Ctrl + clic derecho desde fuera: arranca o para sin subirte.', 'Enganchar o desenganchar: Mayús + clic derecho en uno y luego en otro. Quitar: agachado + clic izquierdo.', 'Ctrl + clic derecho con una lana en la mano: lo pinta de su color. El vagón abierto y la plataforma llevan 24 bloques: Ctrl + clic derecho los carga.', 'Vía impulsora apagada: una estación, donde para con suavidad y espera la energía. Usa curvas de radio 7,5 o más (el tranvía, de 2,5) y deja libre 1 bloque a cada lado y 4 de alto.'], 'Clic derecho en una vía: poner · Ctrl + clic derecho: arrancar, cargar o pintar'],
  [/^(Vía de tranvía|Adoquín a ras de vía)$/, ['Raíles embutidos en el adoquín, para las calles. Se une con las demás vías y vale para cualquier tren o vagoneta. El adoquín a ras de vía va a su misma altura: con él se hace el resto de la calle.']],
  [/^Curva (de vía|de tranvía|peraltada)/, ['Un cuarto de vuelta de un clic: empieza en la celda donde apuntas, hacia donde miras, y gira a la derecha o a la izquierda. Al romper una pieza se quita entera.', 'Se une con la vía suelta y con otros tramos por sus extremos (a la misma altura).']],
  [/^Curva peraltada/, ['Inclinada hacia dentro (hasta 12° en el centro): la vagoneta la toma más deprisa sin chirriar.']],
  [/^Cuesta (suave de vía|de tranvía)/, ['Sube un bloque en 2 o en 4, hacia donde miras, empezando donde apuntas. Pon un escalón debajo del final. Al romper una pieza se quita entera.']],
  [/^Vagoneta/, ['Clic derecho en una vía: la pones. Clic derecho en ella: te subes. W empuja hacia donde miras, S frena, Mayús te baja.', 'Es maciza: andando contra ella por delante o por detrás, la empujas a tu paso; por los lados no la atraviesas; encima te puedes poner de pie.', 'Clic izquierdo: un empujón; agachado, la quitas. Cae sola por las cuestas; en las curvas cerradas, si vas muy deprisa, chirría y frena.', 'Yendo en ella, la vista gira con ella en las curvas y abajo se ve la velocidad (km/h; en naranja, chirriando). Sin límite fijo: la frena el aire. Chocan entre ellas y un pistón las empuja; las vías impulsoras aceleran y frenan.', 'Enganchar: Mayús + clic derecho en una (se pone dorada) y luego en otra, a menos de 3 bloques; lo mismo en dos enganchadas las desengancha. Las enganchadas van como un tren.', 'Cargar: Ctrl + clic derecho con un bloque en la mano (se ve dentro; cargada pesa el doble y no te puedes subir). Otra vez Ctrl + clic derecho: lo descarga al lado de la vía.', 'Con un explosivo (TNT, dinamita, bombas, mina, perforadora, súper TNT...): estalla al chocar fuerte (la mina, con cualquier golpe), con el detonador o con la mecha de una vía impulsora encendida, como estallaría puesto ahí.', 'Con fuegos artificiales (cohete o batería): se lanzan con el detonador o la vía impulsora encendida, desde donde vaya la vagoneta (en marcha, una estela de cohetes); luego queda vacía.'], 'Clic derecho en una vía: poner · Mayús + clic derecho: enganchar · Ctrl + clic derecho: cargar'],
  [/^Desvío (amplio|de tranvía)/, ['De un clic, empezando donde apuntas y hacia donde miras. Clic derecho en cualquier parte lo cambia; la marca de la entrada, blanca: recto; naranja: por el ramal. El raíl por el que no se va, oscuro.', 'Con un cable, una palanca o un botón al lado de la entrada obedece a la energía (con energía, al ramal). Un tren que llega por el ramal contrario lo cambia él solo. Con un tren encima no se mueve.'], 'Clic derecho: cambiar de vía'],
  [/^Poste de catenaria$/, ['Al lado de la vía (hasta 3 bloques), con un clic. El brazo y el cable salen solos: el cable sigue la vía de un poste al siguiente, si están a menos de 28 bloques. Entre dos vías, un brazo a cada una.', 'Es de adorno: el tranvía anda también sin cable. Rompe el poste por abajo y cae entero.'], 'Clic derecho junto a la vía: poner'],
  [/^Desvío/, ['Se pone mirando hacia donde sigue la vía recta (la entrada, detrás). Pon una vía a un lado para el ramal. Clic derecho lo cambia: traviesa naranja, la vagoneta que entra se va por el ramal; blanca, recto. Con un cable, una palanca o un botón al lado obedece a la energía (con energía, al ramal).']],
  [/^Vía detectora/, ['Da energía mientras tiene una vagoneta encima (se pone roja), como una placa de presión: a un cable, una lámpara, un pistón, una vía impulsora o un desvío de al lado.']],
  [/^Vía de descarga/, ['La vagoneta cargada que pasa por encima deja su carga al lado de la vía. Con energía no descarga.']],
  [/^Locomotora$/, ['Se pone como la vagoneta (el morro, hacia donde miras) y tira de las enganchadas. Sin subirte, clic derecho: arranca o para.', 'Subido: W sube el regulador y S lo baja (a cero, W hacia el otro lado: marcha atrás).', 'En una estación (vía impulsora apagada) para con todo el tren y sigue al darle energía.'], 'Clic derecho en una vía: poner · en ella: arranca/para'],
  [/^Vagoneta cañón$/, ['Subido en ella, el tubo apunta hacia donde miras. Clic izquierdo: dispara (y retrocede por la vía); recarga en 2,5 s.', 'Teclas 1-3: bala de hierro, barril explosivo o metralla.'], 'Subido: clic izquierdo dispara · 1-3 munición'],
  [/^Puerta lógica/, ['La flecha, hacia donde da la energía (solo a la celda de delante). Entradas: izquierda, derecha y detrás (cable, fuente de energía u otra puerta que apunte hacia ella).', 'Y: izquierda y derecha. O: cualquiera. NO: sin energía detrás. O exclusiva: un lado o el otro, no los dos.'], 'La flecha: la salida · lados y detrás: entradas'],
  [/^Ascensor de plataforma/, ['Clic derecho encima de un bloque: la plataforma, que sube y baja por el hueco de encima y te lleva.', 'Clic derecho en ella: al piso siguiente (desde el más alto, al más bajo). Agachado + clic izquierdo: se quita.', 'Pon un botón de llamada en la pared de cada piso.'], 'Clic derecho encima de un bloque: poner'],
  [/^Botón de llamada$/, ['En una pared, a menos de 3 bloques de un ascensor de plataforma. Clic derecho: lo llama a este piso (el suelo de delante del botón).'], 'Clic derecho: llama al ascensor'],
  [/^Vagoneta de carga/, ['Lleva hasta 9 bloques. Ctrl + clic derecho con un bloque en la mano: lo carga; con otra cosa (o llena), descarga el último. Una vía de descarga la vacía entera.', 'Los explosivos y los fuegos artificiales van en la vagoneta normal.'], 'Clic derecho en una vía: poner'],
  [/^Vagoneta con TNT/, ['Estalla si choca fuerte (contra otra vagoneta o contra el final de la vía). Al pasar por una vía impulsora encendida se le enciende la mecha (1,5 s): sirve para lanzarla. Una explosión cerca (también la de un arma) la hace estallar. Si se queda sin vía, cae.', 'Para quitarla sin que estalle: Mayús + clic izquierdo, o descárgala (Ctrl + clic derecho).'], 'Clic derecho en una vía: poner'],
  [/^Pistón/, ['Con energía (palanca, botón, placa, cable o bloque de energía al lado) empuja hasta 12 bloques seguidos; sin ella, vuelve. Al ponerlo, la cabeza mira hacia ti (mirando arriba o abajo, en vertical).', 'Lo que no es macizo se rompe al empujarlo. No mueve roca madre, obsidiana ni piezas de varios bloques.']],
  [/^Pistón pegajoso/, ['Al volver se trae el bloque que tenga pegado.']],
];

// Si con esa pintura (su definición), agachado, se pinta solo el mismo material (Opciones > Construir).
function paintSameMaterial(def) {
  const m = CONFIG.building.paintSameMaterial;
  return !def.scraper && (m === 'siempre' || (m === 'chapados' && !!def.cladding));
}

const ItemHelp = {
  cache: new Map(),

  // { name, where, lines: [texto], hint: línea corta } de la pieza id.
  // (En survival, antes lo que importa allí: si se come, para qué sirve, de dónde sale: survival-guide.js.)
  of(id, where) {
    const h = this.base(id, where), g = typeof window !== 'undefined' && window.__mcrf;
    if (!g || !g.survival || !g.survival.on || !id) return h;
    const { L, hint } = Guide.about(id);
    return Object.assign({}, h, { lines: [...L, ...h.lines.filter((t) => !/^(Rueda|Se puede pintar)/.test(t))], hint: hint || h.hint });
  },
  base(id, where) {
    if (this.cache.has(id)) { const c = this.cache.get(id); return Object.assign({}, c, { where: where || c.where }); }
    const d = BLOCKS[id], L = [], short = [];
    const add = (t, s) => { if (t && !L.includes(t)) L.push(t); if (s) short.push(s); };
    const name = d.name, p = d.paint;
    // --- Pinturas y herramientas de quitar ---
    if (d.scraper) add('Herramienta: clic derecho en una cara quita ' + (d.scraper === 'floor' ? 'el suelo puesto' : 'la pintura o el revestimiento') + '. Agachado (o Ctrl), de toda la superficie seguida.', 'Clic derecho: quitar');
    else if (p && p.kind === 'decal') add('Capa de desgaste: clic derecho la pone encima de lo que haya (pintura o no). El cepillo la quita.', 'Clic derecho: poner la capa');
    else if (p && p.big) {
      add('Motivo grande: un clic lo pone entero, centrado en la cara apuntada. Agachado (o Ctrl), rellena toda la superficie' + (paintSameMaterial(d) ? ' del mismo material.' : '.'), 'Clic derecho: poner');
      add('Con el mismo motivo en la mano, clic en uno puesto: cambia de tamaño (1 x 1 a 6 x 6).', 'Clic en él: tamaño');
    } else if (p) {
      add((p.kind === 'floor' ? 'Suelo' : d.cladding ? 'Chapado' : 'Pintura') + ': clic derecho pinta la cara apuntada; otra vez, la gira 90°. No es un bloque: va encima de uno.', 'Clic derecho: pintar');
      add(paintSameMaterial(d) ? 'Agachado (o Ctrl): toda la superficie seguida del mismo material.' : 'Agachado (o Ctrl): toda la superficie seguida.', 'Agachado o Ctrl: todo');
      add('Se quita con la ' + (p.kind === 'floor' ? 'palanqueta' : 'rasqueta') + '.');
    }
    // --- Lo de algunas piezas, escrito a mano ---
    for (const [re, lines, hint] of HELP_EXTRA) if (re.test(name)) { for (const t of lines) add(t); if (hint) short.unshift(hint); }
    if (!p && !d.scraper) {
      // --- Dónde y cómo se pone ---
      // (Si su texto escrito a mano ya dice lo que ocupa, no otra vez.)
      if (d.kit && d.kit.size && !L.some((t) => /ocupa/i.test(t))) add('Ocupa ' + d.kit.size + '.');
      if (d.stair) add('Escalera: mira hacia donde miras tú. Apuntando a la mitad de arriba de una cara, queda boca abajo; se unen en esquina solas.');
      else if (d.slab) add('Losa: apuntando a la mitad de arriba de una cara, va arriba; si no, abajo.');
      if (d.door) add('Puerta: ocupa 2 de alto. Clic derecho: abrir o cerrar.', 'Clic derecho: abrir');
      else if (d.gate) add('Cancela: clic derecho abre o cierra.', 'Clic derecho: abrir');
      else if (d.trapdoor) add('Trampilla: clic derecho abre o cierra. Apuntando arriba, va arriba.', 'Clic derecho: abrir');
      if (d.mover && d.mover.sizes && !d.towerClock) add('Con otro igual en la mano, clic en él: cambia de tamaño.', 'Clic con otro: tamaño');
      if (d.tallLower) add('Ocupa 2 de alto.');
      if (d.connect || d.joinAll) add('Se une sola con lo de al lado.');
      if (d.climbable) add('Se sube por él.');
      const ints = { switch: 'Clic derecho: enciende o apaga (o abre el agua).', lever: 'Clic derecho: palanca.', button: 'Clic derecho: pulsar.', curtain: 'Clic derecho: abre o corre la cortina.',
        bed: 'Clic derecho: dormir (de noche).', sign: 'Clic derecho: escribir el letrero.', pot: 'Clic derecho con una planta en la mano: la planta, en la maceta; otra vez, la quita.', campfire: 'Clic derecho: enciende o apaga el fuego.',
        siege: 'Clic derecho: cargar y disparar.', tnt: 'Clic derecho: prender.', lift: 'Clic derecho: sube o baja.', portcullis: 'Clic derecho: sube o baja.', ringBell: 'Clic derecho: tocar.', bell: 'Clic derecho: tocar.' };
      // (Si su texto escrito a mano ya dice qué hace el clic derecho, no otra vez.)
      if (d.interact && ints[d.interact] && !L.some((t) => /clic derecho/i.test(t))) add(ints[d.interact], ints[d.interact].replace(/\.$/, ''));
      if (d.sapling) add('Plántalo en tierra o hierba: con el tiempo, un árbol (si cabe entero).');
      if (d.autoLamp) add('Se enciende sola al anochecer y se apaga al amanecer.');
      else if (d.light) add('Da luz.');
      if (d.candleOff) add('Una tormenta puede apagarla; clic derecho la vuelve a encender.');
      if (d.gravity) add('Cae si no tiene nada debajo.');
      if (d.canStay) add('Necesita apoyo: si quitas lo que la sujeta, se cae.');
      if (d.flammable) add('Arde.');
      // --- Pintar ---
      if (d.partPaint) { /* (ya lo dice su texto) */ }
      else if (d.domeAt || d.paintWhole) add('Se pinta: por fuera o por dentro según la cara; agachado (o Ctrl), toda la pieza seguida.');
      else if (typeof canPaint === 'function' && canPaint(id)) add('Se puede pintar o chapar (Pinturas).');
    }
    const paintable = !p && typeof canPaint === 'function' && canPaint(id);
    add('Rueda (clic central) en uno puesto: lo copia a la mano' + (paintable ? '; si está pintado, primero la pintura y luego el bloque.' : '.'));
    const out = { name, where: where || '', lines: L, hint: short.slice(0, 2).join(' · ') };
    this.cache.set(id, out);
    return out;
  },

  // La tarjeta (un solo elemento, #helpCard): en el menú, junto a la casilla; con F6, a la derecha de la pantalla.
  card() {
    let c = document.getElementById('helpCard');
    if (!c) { c = document.createElement('div'); c.id = 'helpCard'; document.body.appendChild(c); }
    return c;
  },
  fill(h, footer) {
    const c = this.card();
    c.textContent = '';
    const t = document.createElement('div'); t.className = 'hcTitle'; t.textContent = h.name; c.appendChild(t);
    if (h.where) { const w = document.createElement('div'); w.className = 'hcWhere'; w.textContent = h.where; c.appendChild(w); }
    const ul = document.createElement('ul');
    for (const l of h.lines) { const li = document.createElement('li'); li.textContent = l; ul.appendChild(li); }
    c.appendChild(ul);
    if (footer) { const f = document.createElement('div'); f.className = 'hcFoot'; f.textContent = footer; c.appendChild(f); }
    return c;
  },
  showAt(h, rect) {
    const c = this.fill(h);
    c.className = 'show near';
    const W = 330, x = rect.right + 10 + W < innerWidth ? rect.right + 10 : Math.max(8, rect.left - 10 - W);
    c.style.left = x + 'px'; c.style.right = '';
    c.style.top = '0px';
    const H = c.offsetHeight;
    c.style.top = Math.max(8, Math.min(innerHeight - H - 8, rect.top - 6)) + 'px';
  },
  showPinned(h) {
    const c = this.fill(h, Keys.name('handHelp') + ' o Esc: cerrar');
    c.className = 'show pinned';
    c.style.left = ''; c.style.top = ''; c.style.right = '';
  },
  hide() { const c = document.getElementById('helpCard'); if (c) c.className = ''; },
  pinned() { const c = document.getElementById('helpCard'); return !!(c && c.classList.contains('pinned')); },
};
