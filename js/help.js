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
];

const ItemHelp = {
  cache: new Map(),

  // { name, where, lines: [texto], hint: línea corta } de la pieza id.
  of(id, where) {
    if (this.cache.has(id)) { const c = this.cache.get(id); return Object.assign({}, c, { where: where || c.where }); }
    const d = BLOCKS[id], L = [], short = [];
    const add = (t, s) => { if (t && !L.includes(t)) L.push(t); if (s) short.push(s); };
    const name = d.name, p = d.paint;
    // --- Pinturas y herramientas de quitar ---
    if (d.scraper) add('Herramienta: clic derecho en una cara quita ' + (d.scraper === 'floor' ? 'el suelo puesto' : 'la pintura o el revestimiento') + '. Agachado (o Ctrl), de toda la superficie seguida.', 'Clic derecho: quitar');
    else if (p && p.kind === 'decal') add('Capa de desgaste: clic derecho la pone encima de lo que haya (pintura o no). El cepillo la quita.', 'Clic derecho: poner la capa');
    else if (p && p.big) {
      add('Motivo grande: un clic lo pone entero, centrado en la cara apuntada. Agachado (o Ctrl), rellena toda la superficie.', 'Clic derecho: poner');
      add('Con el mismo motivo en la mano, clic en uno puesto: cambia de tamaño (1 x 1 a 6 x 6).', 'Clic en él: tamaño');
    } else if (p) {
      add((p.kind === 'floor' ? 'Suelo' : d.cladding ? 'Chapado' : 'Pintura') + ': clic derecho pinta la cara apuntada; otra vez, la gira 90°. No es un bloque: va encima de uno.', 'Clic derecho: pintar');
      add(d.cladding ? 'Agachado (o Ctrl): toda la superficie seguida del mismo material.' : 'Agachado (o Ctrl): toda la superficie seguida.', 'Agachado o Ctrl: todo');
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
    const c = this.fill(h, 'F6 o Esc: cerrar');
    c.className = 'show pinned';
    c.style.left = ''; c.style.top = ''; c.style.right = '';
  },
  hide() { const c = document.getElementById('helpCard'); if (c) c.className = ''; },
  pinned() { const c = document.getElementById('helpCard'); return !!(c && c.classList.contains('pinned')); },
};
