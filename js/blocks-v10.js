'use strict';

// =====================================================================
//  Paquete de construcción de la versión 10: alcantarillado y hierros de calle.
//  Tapas de alcantarilla (se abren y se puede bajar), rejillas de suelo, sumideros,
//  respiraderos, bajantes, bocas de riego y las piezas del túnel (ladrillo, canaleta y tubo).
//
//  IMPORTANTE: igual que en blocks-v7.js y blocks-v9.js, los identificadores se reparten en
//  orden con newIds(). Añade siempre lo nuevo AL FINAL de este archivo o las partidas
//  guardadas se estropearían (cada bloque quedaría con el número de otro).
//
//  Las piezas con shape 'boxes' se mojan solas (WETTABLE en world.js), así que el agua corre
//  por la canaleta y por dentro del tubo sin tener que hacer nada más.
// =====================================================================

const SEWER10 = { covers: [], floor: [], wall: [], tunnel: [], all: [] };

{
  const IRON = [74, 76, 80];        // hierro fundido de las tapas
  const STEEL = [116, 120, 126];    // acero de las rejillas
  const RUST = [126, 84, 56];       // rejilla vieja
  const CEMENT = [122, 120, 114];   // hormigón del tubo
  const BRICK = [88, 92, 84];       // ladrillo del túnel, verdoso de humedad
  const MORTAR = [58, 62, 58];
  const MOSS = [84, 112, 62];
  const HYDRANT = [176, 40, 34];

  const P = (painter) => newTile(painter);
  const reg = (list, id) => { list.push(id); SEWER10.all.push(id); return id; };

  // ---------- Texturas ----------

  // Tapa redonda de hierro fundido: fuera del círculo no se pinta nada (alfa 0), así se ve redonda.
  const tCover = P((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const r = Math.hypot(x - 7.5, y - 7.5);
      if (r > 7.7) { a.px(t, x, y, [0, 0, 0], 0); continue; }
      let c = a.vary(IRON, 0.07);
      if (r > 6.8) c = a.sh(IRON, 0.7);                                   // pestaña del borde
      else if (Math.abs(r - 5.6) < 0.8) c = a.sh(IRON, 1.3);              // anillo
      else if (r < 4.8 && (((x >> 1) + (y >> 1)) & 1) === 0) c = a.sh(IRON, 1.2);  // tacos antideslizantes
      a.px(t, x, y, c);
    }
  });
  // Canto de las piezas de hierro y el hueco negro de la tapa abierta.
  const tIronEdge = P((a, t) => a.metal(t, a.sh(IRON, 0.85)));
  const tHole = P((a, t) => { a.fill(t, [16, 16, 18], 0.25); a.specks(t, 14, [[30, 30, 34], [8, 8, 10]]); });

  // Tapa de registro cuadrada: chapa con marco y la junta de las dos hojas.
  const tHatch = P((a, t) => {
    paintMetalPlate(a, t, IRON, false);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (x < 1 || y < 1 || x > 14 || y > 14) a.px(t, x, y, a.vary(a.sh(IRON, 0.7), 0.05));
      else if (y === 7 || y === 8) a.px(t, x, y, a.sh(IRON, 0.8));
    }
  });

  // Rejilla: barras paralelas con hueco de verdad (alfa 0) y marco alrededor.
  const grateTile = (c) => P((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const frame = x < 1 || y < 1 || x > 14 || y > 14;
      const bar = (x & 3) < 2;                      // barras de 2 de ancho cada 4
      const cross = y === 7 || y === 8;             // travesaño central
      if (!frame && !bar && !cross) { a.px(t, x, y, [0, 0, 0], 0); continue; }
      const f = frame ? 0.75 : cross ? 0.9 : (x & 3) === 1 ? 0.82 : 1.1;
      a.px(t, x, y, a.vary(a.sh(c, f), 0.06));
    }
  });
  const tGrateSteel = grateTile(STEEL), tGrateRust = grateTile(RUST);
  const tSteelEdge = P((a, t) => a.metal(t, a.sh(STEEL, 0.9)));
  const tRustEdge = P((a, t) => { paintMetalPlate(a, t, a.sh(RUST, 0.9), false); a.specks(t, 24, [[104, 62, 34], [160, 104, 66]]); });

  // Sumidero de acera: ranuras horizontales oscuras en el bordillo.
  const tInlet = P((a, t) => {
    paintPolished(a, t, [150, 150, 146]);
    for (let y = 6; y < 13; y++) for (let x = 2; x < 14; x++) {
      const slot = (y - 6) % 3 !== 2;
      a.px(t, x, y, slot ? a.vary([22, 22, 24], 0.2) : a.sh([150, 150, 146], 0.8));
    }
  });

  // Respiradero de pared: lamas inclinadas.
  const tVent = P((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const frame = x < 1 || y < 1 || x > 14 || y > 14;
      const slat = (y - 1) % 3;
      a.px(t, x, y, frame ? a.vary(a.sh(STEEL, 0.75), 0.05)
        : slat === 0 ? a.vary(a.sh(STEEL, 1.15), 0.05)
          : slat === 1 ? a.vary([30, 32, 34], 0.2) : a.vary(a.sh(STEEL, 0.9), 0.05));
    }
  });

  // Bajante y desagüe: zinc, con el brillo redondeado del tubo.
  const tZinc = P((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const f = 0.8 + 0.45 * Math.sin((x / 15) * Math.PI);
      a.px(t, x, y, a.vary(a.sh([150, 154, 158], f), 0.05));
    }
  });
  const tHydrant = P((a, t) => { a.metal(t, HYDRANT); a.specks(t, 18, [[146, 28, 24], [206, 70, 60]]); });

  // Túnel: ladrillo húmedo, con y sin musgo, y el hormigón del tubo.
  const tSewerBrick = P((a, t) => { paintBricks(a, t, BRICK, MORTAR, 4); a.specks(t, 16, [[70, 76, 70], [102, 106, 96]]); });
  const tSewerMossy = P((a, t) => { paintBricks(a, t, BRICK, MORTAR, 4); a.specks(t, 52, [MOSS, [66, 92, 48], [100, 126, 74]]); });
  const tCement = P((a, t) => paintPolished(a, t, CEMENT));
  const tCementWet = P((a, t) => { paintPolished(a, t, a.sh(CEMENT, 0.8)); a.specks(t, 22, [[88, 96, 84], [70, 78, 70]]); });

  // ---------- Piezas del suelo ----------

  // Pieza plana apoyada en el suelo (tapas y rejillas): se pisa y se cae si se queda sin apoyo.
  const floorPiece = (list, name, tex, boxes16, opts = {}) => {
    const id = newIds(1);
    defBlock(id, name, tex, Object.assign({
      shape: 'boxes', boxes: boxes16.map((b) => box(b)), itemBoxes: boxes16.map((b) => box(b)),
      opaque: false, blocksLight: false, cullSelf: false, sound: 'metal',
      canStay: (get, x, y, z) => { const b = get(x, y - 1, z); return !!BLOCKS[b].solid || !!BLOCKS[b].liquid; },
    }, opts));
    return reg(list, id);
  };

  // Tapa de alcantarilla: cerrada se pisa; abierta deja el agujero y se puede bajar por el centro.
  // Esta sí se puede poner sobre el aire (es lo que tapa un pozo).
  {
    const base = newIds(2);
    const closed = [[1, 0, 1, 15, 1.5, 15]];
    const ring = [[0, 0, 0, 16, 1.5, 2], [0, 0, 14, 16, 1.5, 16], [0, 0, 2, 2, 1.5, 14], [14, 0, 2, 16, 1.5, 14]];
    const common = {
      shape: 'boxes', opaque: false, blocksLight: false, cullSelf: false, sound: 'metal', item: base,
      interact: 'switch',
      // Vale con tener suelo debajo o, si debajo está el pozo, con apoyarse en el brocal de al lado.
      // Así no se queda flotando en el aire, pero sí puede tapar un agujero.
      canStay: (get, x, y, z) => {
        const b = get(x, y - 1, z);
        if (BLOCKS[b].solid || BLOCKS[b].liquid) return true;
        for (const [dx, dz] of DIR_XZ) if (BLOCKS[get(x + dx, y, z + dz)].solid) return true;
        return false;
      },
    };
    defBlock(base, 'Tapa de alcantarilla', { top: tCover, bottom: tCover, side: tIronEdge },
      Object.assign({}, common, { boxes: closed.map((b) => box(b)), itemBoxes: closed.map((b) => box(b)), switchTo: base + 1 }));
    defBlock(base + 1, 'Tapa de alcantarilla abierta', { top: tHole, bottom: tHole, side: tIronEdge },
      Object.assign({}, common, { boxes: ring.map((b) => box(b)), switchTo: base }));
    reg(SEWER10.covers, base);
    SEWER10.all.push(base + 1);   // el estado abierto no sale en el menú, pero es del paquete
  }

  floorPiece(SEWER10.covers, 'Tapa de registro', { top: tHatch, bottom: tHatch, side: tIronEdge }, [[0, 0, 0, 16, 1.5, 16]]);

  // ---------- Rejilla de suelo: se usa como losa ----------
  // Dos estados, como las losas: abajo (encima de un suelo) y arriba (enrasada con el suelo de al
  // lado, para pasillos y plataformas). NO lleva canStay: se sostiene sola, así se puede hacer un
  // suelo de rejilla sobre el vacío o sobre el agua.
  // El estado de arriba está al final del archivo, porque los identificadores se reparten en orden
  // y lo nuevo tiene que ir siempre al final.
  SEWER10.grates = [
    { name: 'Rejilla de suelo de acero', tex: { top: tGrateSteel, bottom: tGrateSteel, side: tSteelEdge } },
    { name: 'Rejilla de suelo oxidada', tex: { top: tGrateRust, bottom: tGrateRust, side: tRustEdge } },
  ];
  for (const g of SEWER10.grates) {
    g.low = newIds(1);
    defBlock(g.low, g.name, g.tex, {
      shape: 'boxes', boxes: [box([0, 0, 0, 16, 2, 16])], itemBoxes: [box([0, 0, 0, 16, 2, 16])],
      opaque: false, blocksLight: false, cullSelf: false, sound: 'metal', item: g.low,
    });
    reg(SEWER10.floor, g.low);
  }

  // Boca de riego: cuerpo redondo con dos bocas y el sombrerete.
  {
    const id = newIds(1);
    const boxes = [[6, 0, 6, 10, 2, 10], [6.5, 2, 6.5, 9.5, 11, 9.5], [4.5, 5, 7, 6.5, 8, 9], [9.5, 5, 7, 11.5, 8, 9],
      [6, 11, 6, 10, 12.5, 10], [7, 12.5, 7, 9, 14, 9]];
    defBlock(id, 'Boca de riego', tHydrant, {
      shape: 'boxes', boxes: boxes.map((b) => box(b)), itemBoxes: boxes.map((b) => box(b)),
      solid: false, opaque: false, blocksLight: false, cullSelf: false, sound: 'metal',
      canStay: (get, x, y, z) => solidBelow(get, x, y, z),
    });
    reg(SEWER10.floor, id);
  }

  // ---------- Piezas de pared ----------
  // defineWallThing ya les pone las cuatro orientaciones, el canStay de la pared y que solo se
  // puedan poner en una cara vertical.

  reg(SEWER10.wall, defineWallThing('Sumidero de acera', tInlet, [[0, 0, 0, 16, 10, 2]], { sound: 'stone' }));
  reg(SEWER10.wall, defineWallThing('Respiradero de metal', tVent, [[2, 2, 0, 14, 14, 1.5]], { sound: 'metal' }));
  reg(SEWER10.wall, defineWallThing('Desagüe de pared', tZinc,
    [[5, 5, 0, 11, 11, 3], [4, 4, 0, 12, 12, 1.5], [6, 0, 1.5, 10, 5, 5.5]], { sound: 'metal' }));
  reg(SEWER10.wall, defineWallThing('Bajante de metal', tZinc,
    [[5.5, 0, 1, 10.5, 16, 6], [4.5, 2, 0, 11.5, 4, 1.5], [4.5, 11, 0, 11.5, 13, 1.5]], { sound: 'metal' }));

  // ---------- Piezas del túnel ----------

  const brick = cube('Ladrillo de alcantarilla', tSewerBrick, { sound: 'stone' });
  reg(SEWER10.tunnel, brick);
  reg(SEWER10.tunnel, defineStairs(brick, 'Escaleras de ladrillo de alcantarilla'));
  reg(SEWER10.tunnel, defineSlab(brick, 'Losa de ladrillo de alcantarilla'));
  const mossy = cube('Ladrillo de alcantarilla con musgo', tSewerMossy, { sound: 'stone' });
  reg(SEWER10.tunnel, mossy);
  reg(SEWER10.tunnel, defineStairs(mossy, 'Escaleras de ladrillo de alcantarilla con musgo'));
  reg(SEWER10.tunnel, defineSlab(mossy, 'Losa de ladrillo de alcantarilla con musgo'));

  // Canaleta: artesa de hormigón por la que corre el agua. Dos estados: a lo largo de x o de z.
  {
    const base = newIds(2);
    const along = [
      [[0, 0, 0, 16, 3, 16], [0, 3, 0, 16, 9, 3], [0, 3, 13, 16, 9, 16]],   // corre en x
      [[0, 0, 0, 16, 3, 16], [0, 3, 0, 3, 9, 16], [13, 3, 0, 16, 9, 16]],   // corre en z
    ];
    for (let s = 0; s < 2; s++) {
      defBlock(base + s, 'Canaleta de alcantarilla', { top: tCementWet, bottom: tCement, side: tCement }, {
        shape: 'boxes', boxes: along[s].map((b) => box(b)), itemBoxes: along[0].map((b) => box(b)),
        opaque: false, blocksLight: false, cullSelf: false, sound: 'stone', item: base,
        place: (c) => base + (dirFromLook(c.look.x, c.look.z) & 1 ? 0 : 1),
        rotate: (id) => base + (((id - base) + 1) & 1),
      });
    }
    reg(SEWER10.tunnel, base);
    SEWER10.all.push(base + 1);
  }

  // Tubo de alcantarilla: anillo hueco de hormigón, se puede pasar por dentro. Tres ejes.
  {
    const base = newIds(3);
    const ring = [
      [[0, 0, 0, 16, 2, 16], [0, 14, 0, 16, 16, 16], [0, 2, 0, 16, 14, 2], [0, 2, 14, 16, 14, 16]],   // eje x
      [[0, 0, 0, 16, 16, 2], [0, 0, 14, 16, 16, 16], [0, 0, 2, 2, 16, 14], [14, 0, 2, 16, 16, 14]],   // vertical
      [[0, 0, 0, 16, 2, 16], [0, 14, 0, 16, 16, 16], [0, 2, 0, 2, 14, 16], [14, 2, 0, 16, 14, 16]],   // eje z
    ];
    const axisName = ['(eje x)', '(vertical)', '(eje z)'];
    for (let s = 0; s < 3; s++) {
      defBlock(base + s, 'Tubo de alcantarilla ' + axisName[s], { top: tCement, bottom: tCement, side: tCementWet }, {
        shape: 'boxes', boxes: ring[s].map((b) => box(b)), itemBoxes: ring[1].map((b) => box(b)),
        opaque: false, blocksLight: false, cullSelf: false, sound: 'stone', item: base, support: true,
        // Al colocarlo el tubo sigue la cara en la que se pincha: en el suelo o el techo queda vertical.
        place: (c) => base + (c.n[1] !== 0 ? 1 : c.n[0] !== 0 ? 0 : 2),
        rotate: (id) => base + ((id - base + 1) % 3),
      });
    }
    reg(SEWER10.tunnel, base);
    SEWER10.all.push(base + 1, base + 2);
  }

  // ---------- Estado de arriba de las rejillas (va al final: los ids se reparten en orden) ----------
  // Pinchando en la mitad de arriba de un bloque o en su cara de abajo, la rejilla se pone pegada al
  // techo de la casilla: su superficie queda al mismo nivel que el suelo de al lado. Es el modo de
  // hacer un suelo de rejilla de verdad, sin escalón.
  for (const g of SEWER10.grates) {
    g.high = newIds(1);
    defBlock(g.high, g.name, g.tex, {
      shape: 'boxes', boxes: [box([0, 14, 0, 16, 16, 16])],
      opaque: false, blocksLight: false, cullSelf: false, sound: 'metal', item: g.low,
      place: (c) => (c.upper ? g.high : g.low),
    });
    BLOCKS[g.low].place = (c) => (c.upper ? g.high : g.low);
    SEWER10.all.push(g.high);   // el estado de arriba no sale aparte en el menú
  }
}

// =====================================================================
//  Escaleras y rampa de rejilla, y hierros de calle que no son de alcantarilla.
//  Va detrás de todo lo anterior porque los identificadores se reparten en orden.
// =====================================================================

const STREET10 = { grate: [], street: [], all: [] };

{
  const P = (painter) => newTile(painter);
  const reg = (list, id) => { list.push(id); STREET10.all.push(id); return id; };
  // Las piezas que se apoyan en el suelo se quitan si se quedan sin apoyo (como las farolas).
  const standing = (ids, n = 4) => { for (let i = 0; i < n; i++) BLOCKS[ids + i].canStay = (get, x, y, z) => solidBelow(get, x, y, z); return ids; };

  // ---------- Escaleras y rampa de rejilla ----------
  // Aprovechan las formas del juego (defineStairs y el perfil de rampa de 45°), así que conectan,
  // hacen esquinas y se colocan igual que las demás; solo les cambiamos la textura por la rejilla.
  const rampProfile = 'ramp1_0';   // 45°, de una pieza (los perfiles los crea blocks-v7.js)
  const defineRamp = (name, tex, sound) => {
    const base = newIds(4);
    for (let s = 0; s < 4; s++) {
      defBlock(base + s, name, tex, {
        shape: 'boxes', boxes: roofShapeBoxes(rampProfile, s, 'straight', -1), opaque: false, cullSelf: false,
        blocksLight: false, item: base, roof: rampProfile, sound,
        shapeFn: (get, x, y, z, id) => roofShapeAt(get, x, y, z, id),
        place: (c) => base + dirFromLook(c.look.x, c.look.z),
        rotate: (id) => base + ((id - base + 1) % 4),
      });
    }
    BLOCKS[base].itemBoxes = roofShapeBoxes(rampProfile, 2, 'straight', -1);
    return base;
  };

  for (const g of SEWER10.grates) {
    const kind = g.name.replace('Rejilla de suelo ', '');        // 'de acero' / 'oxidada'
    const st = defineStairs(MAT7.steelPlate, 'Escaleras de rejilla ' + kind);
    // Rejilla por las seis caras: una escalera de tramex se ve calada por todos lados.
    for (let s = 0; s < 8; s++) { BLOCKS[st + s].tex = [g.tex.top, g.tex.top, g.tex.top, g.tex.top, g.tex.top, g.tex.top]; BLOCKS[st + s].blocksLight = false; }
    reg(STREET10.grate, st);
    reg(STREET10.grate, defineRamp('Rampa de rejilla ' + kind, g.tex.top, 'metal'));
  }

  // ---------- Hierros de calle ----------

  const DARK = [52, 54, 58];        // fundición pintada de gris oscuro
  const GREEN = [46, 104, 62];      // verde de mobiliario urbano
  const YELLOW = [224, 182, 28];    // amarillo de Correos
  const AMBER = [238, 150, 30];
  const BARS = [96, 100, 106];

  // Barrotes verticales con hueco de verdad, para las rejas y el alcorque.
  const tBars = P((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const frame = y < 1 || y > 14 || x < 1 || x > 14;
      const bar = (x % 5) < 2;
      if (!frame && !bar) { a.px(t, x, y, [0, 0, 0], 0); continue; }
      a.px(t, x, y, a.vary(a.sh(BARS, frame ? 0.7 : (x % 5) === 1 ? 0.85 : 1.1), 0.06));
    }
  });
  // Alcorque: reja de árbol, con el agujero redondo del tronco en el centro.
  const tTreeGrate = P((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const r = Math.hypot(x - 7.5, y - 7.5);
      const frame = x < 1 || y < 1 || x > 14 || y > 14;
      if (r < 3.2 && !frame) { a.px(t, x, y, [0, 0, 0], 0); continue; }     // hueco del tronco
      const spoke = (x & 3) < 2 || Math.abs(r - 5.5) < 0.9;
      if (!frame && !spoke) { a.px(t, x, y, [0, 0, 0], 0); continue; }
      a.px(t, x, y, a.vary(a.sh(DARK, frame ? 0.8 : 1.2), 0.07));
    }
  });
  const tDark = P((a, t) => a.metal(t, DARK));
  const tGreen = P((a, t) => a.metal(t, GREEN));
  const tYellow = P((a, t) => a.metal(t, YELLOW));
  // Buzón: frente amarillo con la boca del correo.
  const tMailFront = P((a, t) => {
    a.metal(t, YELLOW);
    for (let y = 4; y < 7; y++) for (let x = 3; x < 13; x++) a.px(t, x, y, a.vary([40, 34, 20], 0.15));
  });
  // Semáforo: tres focos; el encendido brilla y los otros están apagados.
  const trafficFace = (on) => P((a, t) => {
    a.metal(t, DARK);
    const lamps = [[3.5, [220, 40, 34]], [8, [226, 170, 30]], [12.5, [54, 206, 90]]];
    for (let i = 0; i < 3; i++) {
      const [cy, col] = lamps[i];
      const lit = i === on;
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const r = Math.hypot(x - 7.5, y - cy);
        if (r > 2.6) continue;
        a.px(t, x, y, r > 2 ? a.sh(DARK, 0.6) : lit ? a.vary(col, 0.06) : a.sh(col, 0.3));
      }
    }
  });
  const tLightRed = trafficFace(0), tLightGreen = trafficFace(2);
  // Baliza de obra: cuerpo a franjas y el cristal ámbar.
  const tBeacon = P((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++)
      a.px(t, x, y, a.vary(((x + y) >> 2) & 1 ? [226, 226, 222] : [208, 56, 44], 0.07));
  });
  const tAmber = P((a, t) => { a.fill(t, AMBER, 0.12); a.specks(t, 20, [[255, 196, 90], [214, 120, 20]]); });
  // Valla de obra: tablero a franjas rojas y blancas sobre dos patas.
  const tBarrier = P((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const stripe = (((x + y) / 4) | 0) & 1;
      a.px(t, x, y, a.vary(stripe ? [214, 54, 44] : [230, 230, 226], 0.06));
    }
  });

  // Semáforo: cuatro orientaciones y dos estados (rojo y verde). Clic derecho lo cambia.
  {
    const base = newIds(8);
    const boxes = [[7, 0, 7, 9, 10, 9], [5.5, 9, 5.5, 10.5, 16, 8.5], [6.5, 14.5, 5, 9.5, 16, 5.5]];
    const front = [5, 0, 4, 1];   // cara de delante según la orientación
    for (let s = 0; s < 8; s++) {
      const d = s & 3, green = s >= 4;
      defBlock(base + s, 'Semáforo', tDark, {
        shape: 'boxes', boxes: rotBoxes(boxes, d), solid: false, opaque: false, blocksLight: false, cullSelf: false,
        item: base, sound: 'metal', light: 8, lightColor: green ? LIGHT_TINT.cian : LIGHT_TINT.roja,
        interact: 'switch', switchTo: base + ((s + 4) & 7),
        place: (c) => base + (dirFromLook(c.look.x, c.look.z) + 2) % 4,
        rotate: (id) => base + ((id - base) & 4) + (((id - base) & 3) + 1) % 4,
        canStay: (get, x, y, z) => solidBelow(get, x, y, z),
      });
      BLOCKS[base + s].tex[front[d]] = green ? tLightGreen : tLightRed;
    }
    BLOCKS[base].itemBoxes = rotBoxes(boxes, 2);
    reg(STREET10.street, base);
  }

  // Alcorque de hierro: la reja del árbol, plana en el suelo.
  {
    const id = newIds(1);
    defBlock(id, 'Alcorque de hierro', { top: tTreeGrate, bottom: tTreeGrate, side: tDark }, {
      shape: 'boxes', boxes: [box([0, 0, 0, 16, 1.5, 16])], itemBoxes: [box([0, 0, 0, 16, 1.5, 16])],
      opaque: false, blocksLight: false, cullSelf: false, sound: 'metal',
      canStay: (get, x, y, z) => { const b = get(x, y - 1, z); return !!BLOCKS[b].solid || !!BLOCKS[b].liquid; },
    });
    reg(STREET10.street, id);
  }

  // Reja de ventana y argolla de amarre: de pared (defineWallThing ya pone las 4 caras y el apoyo).
  reg(STREET10.street, defineWallThing('Reja de ventana', tBars, [[1, 1, 0, 15, 15, 1.5]], { sound: 'metal' }));
  reg(STREET10.street, defineWallThing('Argolla de amarre', tDark,
    [[6.5, 10, 0, 9.5, 13, 2], [6, 5, 1.5, 10, 10.5, 3]], { sound: 'metal' }));

  // Buzón de correos.
  {
    const base = newIds(4);
    const boxes = [[7, 0, 7, 9, 7, 9], [3, 7, 4, 13, 15, 12], [3, 15, 5, 13, 16, 11]];
    const front = [5, 0, 4, 1];
    for (let d = 0; d < 4; d++) {
      defBlock(base + d, 'Buzón de correos', tYellow, {
        shape: 'boxes', boxes: rotBoxes(boxes, d), opaque: false, blocksLight: false, cullSelf: false,
        item: base, sound: 'metal',
        place: (c) => base + (dirFromLook(c.look.x, c.look.z) + 2) % 4,
        rotate: (id) => base + ((id - base + 1) % 4),
      });
      BLOCKS[base + d].tex[front[d]] = tMailFront;
    }
    BLOCKS[base].itemBoxes = rotBoxes(boxes, 2);
    standing(base);
    reg(STREET10.street, base);
  }

  // Parquímetro.
  {
    const base = newIds(4);
    const boxes = [[7, 0, 7, 9, 9, 9], [5, 9, 6, 11, 15, 10], [5.5, 15, 6.5, 10.5, 16, 9.5]];
    const front = [5, 0, 4, 1];
    for (let d = 0; d < 4; d++) {
      defBlock(base + d, 'Parquímetro', tDark, {
        shape: 'boxes', boxes: rotBoxes(boxes, d), solid: false, opaque: false, blocksLight: false, cullSelf: false,
        item: base, sound: 'metal', light: 3, lightColor: LIGHT_TINT.calida,
        place: (c) => base + (dirFromLook(c.look.x, c.look.z) + 2) % 4,
        rotate: (id) => base + ((id - base + 1) % 4),
      });
      BLOCKS[base + d].tex[front[d]] = tGreen;
    }
    BLOCKS[base].itemBoxes = rotBoxes(boxes, 2);
    standing(base);
    reg(STREET10.street, base);
  }

  // Aparcabicis: el arco de tubo, en los dos ejes.
  {
    const base = newIds(2);
    const arc = [[2, 0, 7, 4, 11, 9], [12, 0, 7, 14, 11, 9], [2, 11, 7, 14, 13, 9]];
    for (let s = 0; s < 2; s++) {
      defBlock(base + s, 'Aparcabicis', tBars, {
        shape: 'boxes', boxes: rotBoxes(arc, s), solid: false, opaque: false, blocksLight: false, cullSelf: false,
        item: base, sound: 'metal',
        place: (c) => base + (dirFromLook(c.look.x, c.look.z) & 1),
        rotate: (id) => base + (((id - base) + 1) & 1),
      });
    }
    BLOCKS[base].itemBoxes = rotBoxes(arc, 0);
    standing(base, 2);
    reg(STREET10.street, base);
  }

  // Fuente de beber: pilón de fundición (da igual cómo se mire).
  {
    const id = newIds(1);
    const boxes = [[5, 0, 5, 11, 2, 11], [6, 2, 6, 10, 11, 10], [5, 11, 5, 11, 14, 11], [7, 14, 7, 9, 15, 9], [7.5, 9, 10, 8.5, 10, 11.5]];
    defBlock(id, 'Fuente de beber', tGreen, {
      shape: 'boxes', boxes: boxes.map((b) => box(b)), itemBoxes: boxes.map((b) => box(b)),
      solid: false, opaque: false, blocksLight: false, cullSelf: false, sound: 'metal',
      canStay: (get, x, y, z) => solidBelow(get, x, y, z),
    });
    reg(STREET10.street, id);
  }

  // Baliza de obra: da luz ámbar.
  {
    const id = newIds(1);
    const boxes = [[4, 0, 4, 12, 2, 12], [6, 2, 6, 10, 9, 10], [5.5, 9, 5.5, 10.5, 13, 10.5], [6.5, 13, 6.5, 9.5, 14, 9.5]];
    defBlock(id, 'Baliza de obra', { top: tAmber, bottom: tBeacon, side: tBeacon }, {
      shape: 'boxes', boxes: boxes.map((b) => box(b)), itemBoxes: boxes.map((b) => box(b)),
      solid: false, opaque: false, blocksLight: false, cullSelf: false, sound: 'metal',
      light: 11, lightColor: LIGHT_TINT.amarilla,
      canStay: (get, x, y, z) => solidBelow(get, x, y, z),
    });
    reg(STREET10.street, id);
  }

  // Valla de obra: tablero a franjas, en los dos ejes.
  {
    const base = newIds(2);
    const parts = [[1, 6, 7, 15, 13, 8.5], [2, 0, 6.5, 4, 6, 9.5], [12, 0, 6.5, 14, 6, 9.5]];
    for (let s = 0; s < 2; s++) {
      defBlock(base + s, 'Valla de obra', { top: tBarrier, bottom: tBarrier, side: tBarrier }, {
        shape: 'boxes', boxes: rotBoxes(parts, s), opaque: false, blocksLight: false, cullSelf: false,
        item: base, sound: 'metal',
        place: (c) => base + (dirFromLook(c.look.x, c.look.z) & 1),
        rotate: (id) => base + (((id - base) + 1) & 1),
      });
    }
    BLOCKS[base].itemBoxes = rotBoxes(parts, 0);
    standing(base, 2);
    reg(STREET10.street, base);
  }
}

// Resistencia a las armas: los hierros de calle son metal, no piedra (una espada no los corta).
// Las reglas van detrás de la de lo frágil, para no pisarla.
TOUGHNESS.splice(1, 0,
  // La baliza y la valla de obra son de plástico y chapa fina: se rompen con cualquier cosa.
  [0.3, 'fragile', /^baliza de obra|^valla de obra/],
  [6, 'metal', /^tapa de alcantarilla|^tapa de registro|^rejilla de suelo|^escaleras de rejilla|^rampa de rejilla|^respiradero|^bajante|^desague de pared|^boca de riego|^semaforo|^alcorque de hierro|^reja de ventana|^argolla de amarre|^buzon de correos|^parquimetro|^aparcabicis|^fuente de beber/],
  [3.5, 'brick', /^ladrillo de alcantarilla|^losa de ladrillo de alcantarilla|^escaleras de ladrillo de alcantarilla|^canaleta de alcantarilla|^tubo de alcantarilla|^sumidero de acera/]);

// Menú: una subcategoría nueva dentro de la pestaña Ciudad (las pestañas ya las rehizo blocks-v9.js).
{
  const sewer = [...SEWER10.covers, ...SEWER10.floor, ...STREET10.grate, ...SEWER10.wall, ...SEWER10.tunnel];
  const street = [...STREET10.street];
  const city = INVENTORY_TABS.find((t) => t.name === 'Ciudad');
  if (city && city.groups) {
    city.groups.push({ name: 'Alcantarillado', items: sewer }, { name: 'Hierros de calle', items: street });
    city.items.push(...sewer, ...street);
  } else INVENTORY_TABS.push({ name: 'Alcantarillado', items: [...sewer, ...street] });
}

// ---------- Brotes de cada árbol ----------
// Cada uno crece en su árbol (Trees.fromSapling en worldgen.js), el mismo que sale en su bioma. El brote de
// siempre (B.SAPLING) sigue dando el roble. Van al final: sus identificadores son los últimos.
const SAPLINGS10 = {};
{
  // [clave de WOOD, nombre, tallo, hojas, forma de la copa]
  const kinds = [
    ['birch', 'Brote de abedul', [214, 208, 190], [110, 160, 70], 'round'],
    ['spruce', 'Brote de abeto', [92, 64, 38], [46, 92, 58], 'cone'],
    ['darkOak', 'Brote de roble oscuro', [66, 46, 28], [38, 90, 30], 'round'],
    ['jungle', 'Brote de jungla', [112, 86, 48], [52, 146, 32], 'big'],
    ['acacia', 'Brote de acacia', [124, 112, 100], [112, 142, 42], 'flat'],
    ['cherry', 'Brote de cerezo', [76, 42, 48], [238, 172, 200], 'round'],
    ['mangrove', 'Brote de mangle', [104, 72, 50], [80, 130, 42], 'hang'],
  ];
  // Copa de cada forma: ¿hay hoja en (x, y)? (dibujo de 16 x 16, el tallo en la columna 7).
  const crown = {
    round: (x, y) => (x - 7.5) ** 2 + (y - 6) ** 2 < 22,
    cone: (x, y) => y >= 1 && y <= 11 && Math.abs(x - 7.5) < 0.6 + (y - 1) * 0.5,
    big: (x, y) => (x - 7.5) ** 2 + (y - 5.5) ** 2 < 30,
    flat: (x, y) => (x - 7.5) ** 2 / 40 + (y - 5) ** 2 / 5 < 1,
    hang: (x, y) => (x - 7.5) ** 2 + (y - 5) ** 2 < 16,
  };
  const canStay = (get, x, y, z) => { const b = get(x, y - 1, z); return b === B.GRASS || b === B.DIRT || !!BLOCKS[b].grassLike; };
  const list = [];
  for (const [key, name, stem, leaf, shape] of kinds) {
    const tile = newTile((a, t) => {
      for (let y = shape === 'cone' ? 11 : 9; y < 16; y++) a.px(t, 7, y, stem);
      const inside = crown[shape];
      // Hojas a manchas (como el brote de siempre), cada brote con su forma de copa.
      for (let i = 0; i < (shape === 'big' ? 150 : shape === 'flat' ? 160 : 120); i++) {
        const x = 1 + ((a.rand() * 14) | 0), y = 1 + ((a.rand() * 11) | 0);
        if (inside(x, y)) a.px(t, x, y, a.sh(leaf, 0.7 + a.rand() * 0.5));
      }
      // El mangle lleva colgando una vaina alargada; el cerezo, alguna hoja verde entre las flores.
      if (shape === 'hang') for (let y = 9; y < 13; y++) a.px(t, 10, y, a.sh([96, 120, 52], 0.9 + (y - 9) * 0.05));
      if (key === 'cherry') for (let i = 0; i < 8; i++) { const x = 3 + ((a.rand() * 10) | 0), y = 2 + ((a.rand() * 8) | 0); if (inside(x, y)) a.px(t, x, y, a.sh([96, 150, 64], 0.85 + a.rand() * 0.3)); }
    });
    const id = newIds(1);
    defBlock(id, name, tile, Object.assign({}, PLANT, { sapling: key, sound: 'grass', canStay }));
    SAPLINGS10[key] = id;
    list.push(id);
  }
  // Menú: Naturaleza > Troncos y hojas, justo detrás del brote de siempre.
  const nat = INVENTORY_TABS.find((t) => t.name === 'Naturaleza');
  if (nat) {
    const g = nat.groups && nat.groups.find((x) => x.name === 'Troncos y hojas');
    if (g) { const i = g.items.indexOf(B.SAPLING); g.items.splice(i >= 0 ? i + 1 : g.items.length, 0, ...list); }
    const i = nat.items.indexOf(B.SAPLING);
    nat.items.splice(i >= 0 ? i + 1 : nat.items.length, 0, ...list);
  }
}

// ---------- Más plantas para las macetas ----------
// Desde la versión 5 las macetas admitían 7 plantas (DECOR2.potPlants, en blocks-modern.js); las flores que se
// añadieron después no tenían maceta. Estas son las que faltaban. Las 7 de siempre no se tocan (sus números son
// los de antes, así que las partidas no cambian). Fuera se quedan la caña y el trigo (se cultivan en el suelo),
// el musgo colgante (cuelga del techo) y la hierba alta y los juncos (en maceta quedan raros).
const POTS10 = [];
{
  const names = ['Champiñón marrón', 'Champiñón rojo', 'Allium', 'Tulipán naranja', 'Tulipán blanco', 'Tulipán rosa',
    'Margarita', 'Margarita amarilla', 'Aciano', 'Lirio de los valles', 'Lavanda', 'Amapola', 'Peonía', 'Campanilla',
    'Rosa blanca', 'Clavel', 'Girasol', 'Arbusto seco', 'Arbusto de bayas', 'Helecho grande'];
  const plants = [];
  for (const n of names) for (const d of BLOCKS) if (d && BLOCKS[d.id] === d && d.plant && d.name === n) plants.push(d.id);
  plants.push(...Object.values(SAPLINGS10));
  const base = BLOCKS[DECOR2.pot];
  for (const plant of plants) {
    const id = newIds(1);
    defBlock(id, 'Maceta con ' + BLOCKS[plant].name.toLowerCase(), 0, {
      shape: 'boxes', boxes: base.boxes, opaque: false, blocksLight: false, cullSelf: false, solid: true,
      item: DECOR2.pot, interact: 'pot', pot: { plant }, sound: 'stone',
      innerCross: { tile: BLOCKS[plant].tex[0], y0: 0.3, h: 0.65, w: 0.6, still: true },
      canStay: base.canStay,
    });
    BLOCKS[id].tex = base.tex.slice();
    POTS10.push(id);
  }
}

// Maceta en la que se convierte la vacía al plantarle "plant" (o null si esa planta no cabe en una maceta).
function potFor(plant) {
  if (!potFor.map) {
    potFor.map = new Map();
    for (const d of BLOCKS) if (d && BLOCKS[d.id] === d && d.interact === 'pot' && d.pot && d.pot.plant && !potFor.map.has(d.pot.plant)) potFor.map.set(d.pot.plant, d.id);
  }
  return potFor.map.get(plant) || null;
}

// ---------- Púas para los muros ----------
// Remates de hierro para coronar muros, vallas y tapias: una hilera de púas (en los dos ejes), un erizo de púas
// para las esquinas y lo alto de los pilares, y una verja de lanzas. Las púas, en hierro, hierro oxidado y fundición; igual que la verja. Van al final
// del archivo: sus identificadores son los últimos y no mueven los de antes. Son de adorno: no hacen daño.
const SPIKES10 = [];
{
  const P = (painter) => newTile(painter);
  const IRON = [118, 122, 128], RUST = [138, 78, 46];
  // Hierro con un poco de brillo en las puntas (arriba de la casilla) y más oscuro en la base.
  const tex = (c, rusty) => P((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const k = 1.18 - y * 0.025;
      a.px(t, x, y, a.vary(a.sh(c, k), 0.07));
      if (rusty && a.rand() < 0.12) a.px(t, x, y, a.vary([92, 52, 30], 0.15));
    }
  });
  // Una púa: tres cajas cada vez más estrechas, de la base a la punta (cx, cz: centro en dieciseisavos).
  const spike = (cx, cz, h = 9) => [
    [cx - 1.5, 1, cz - 1.5, cx + 1.5, 1 + h * 0.35, cz + 1.5],
    [cx - 1, 1 + h * 0.35, cz - 1, cx + 1, 1 + h * 0.7, cz + 1],
    [cx - 0.5, 1 + h * 0.7, cz - 0.5, cx + 0.5, 1 + h, cz + 0.5],
  ];
  // La base baja 2 dieciseisavos por debajo del bloque: así tapa el escalón entre el poste y los brazos del muro
  // (los brazos llegan a 14 de 16) y en un bloque entero queda escondida dentro.
  const row = [[0, -2, 6, 16, 1, 10], ...[2, 6, 10, 14].flatMap((x, i) => spike(x, 8, i & 1 ? 8 : 10))];
  const grid = [[2, -2, 2, 14, 1, 14], ...[4, 8, 12].flatMap((x) => [4, 8, 12].flatMap((z) => spike(x, z, x === 8 && z === 8 ? 11 : 8)))];
  // Verja de lanzas: se une como los barrotes de hierro, con las otras verjas, los barrotes, los paneles de
  // cristal, los muros, las vallas y las paredes (bloques enteros); y ellos con ella (joinAll, en defConnected), así que sirve de barandilla de balcón. Hay una lanza en el centro y
  // otra en cada brazo, cada 16/3 de bloque, así que la separación sigue igual de un bloque al siguiente; dos
  // travesaños las unen.
  const SP = 16 / 3;
  const spear = (cx, cz) => [[cx - 0.75, 0, cz - 0.75, cx + 0.75, 11, cz + 0.75], [cx - 1.5, 11, cz - 1, cx + 1.5, 12.5, cz + 1],
    [cx - 1, 12.5, cz - 0.75, cx + 1, 14, cz + 0.75], [cx - 0.5, 14, cz - 0.5, cx + 0.5, 16, cz + 0.5]];
  const spearCache = new Map();
  const spearShape = (mask, collide, ext) => {
    const key = mask + (collide ? 'c' : '') + (ext ? ext.join(',') : '');
    let out = spearCache.get(key);
    if (out) return out;
    const b = [];
    if (collide) {
      // Para chocar: un poste y brazos macizos de la altura del bloque, como los barrotes.
      b.push([7, 0, 7, 9, 16, 9]);
      for (let d = 0; d < 4; d++) if (mask & (1 << d)) { const e = ext ? ext[d] : 0; b.push([[7, 0, -e, 9, 16, 7], [9, 0, 7, 16 + e, 16, 9], [7, 0, 9, 9, 16, 16 + e], [-e, 0, 7, 7, 16, 9]][d]); }
    } else {
      b.push(...spear(8, 8));
      for (let d = 0; d < 4; d++) {
        if (!(mask & (1 << d))) continue;
        const [dx, dz] = DIR_XZ[d];
        b.push(...spear(8 + dx * SP, 8 + dz * SP));
        // Travesaños abajo y arriba, del centro al borde (o hasta la columna de al lado, si la hay).
        const e = ext ? ext[d] : 0;
        for (const [y0, y1] of [[1.5, 3], [9, 10.5]]) {
          const bb = dx ? [dx > 0 ? 8 : -e, y0, 7.25, dx > 0 ? 16 + e : 8, y1, 8.75] : [7.25, y0, dz > 0 ? 8 : -e, 8.75, y1, dz > 0 ? 16 + e : 8];
          // Si sale del bloque, la textura se corre lo mismo (si no, se leería la casilla vecina del atlas).
          b.push(e ? { b: bb, o: [dx * e, 0, dz * e] } : bb);
        }
      }
    }
    out = b.map((x) => (Array.isArray(x) ? box(x) : box(x.b, x.o)));
    spearCache.set(key, out);
    return out;
  };
  const spearFence = (name, t) => {
    const id = newIds(1);
    defBlock(id, name, t, {
      shape: 'boxes', opaque: false, blocksLight: false, cullSelf: false, connect: 'pane', joinAll: true, sound: 'metal',
      boxes: spearShape(0, false), itemBoxes: spearShape(0b1010, false),
      shapeFn: (get, x, y, z, i, collide) => {
        let mask = 0, ext = null;
        for (let d = 0; d < 4; d++) {
          const nid = get(x + DIR_XZ[d][0], y, z + DIR_XZ[d][1]), n = BLOCKS[nid];
          if (!gateJoins(nid, d)) continue;
          if (n.connect || (n.shape === 'cube' && n.opaque && n.solid)) mask |= 1 << d;
          else { const e = postInset(nid, d); if (e !== null) { mask |= 1 << d; if (e) (ext || (ext = [0, 0, 0, 0]))[d] = e; } }
        }
        return spearShape(mask, collide, ext);
      },
    });
    SPIKES10.push(id);
  };
  const canStay = (get, x, y, z) => solidBelow(get, x, y, z);
  // La base que baja por debajo del bloque lleva la textura corrida lo mismo: si no, se leería la casilla vecina del
  // atlas (salía morada).
  const low = (list) => list.map((bx) => (bx.b[1] < 0 ? Object.assign(bx, { o: [0, bx.b[1], 0] }) : bx));
  // Pieza en los dos ejes (la hilera de púas): se coloca a lo ancho de donde se mira.
  const twoAxes = (name, t, boxes) => {
    const base = newIds(2);
    for (let s = 0; s < 2; s++) defBlock(base + s, name, t, {
      shape: 'boxes', boxes: low(rotBoxes(boxes, s)), opaque: false, blocksLight: false, cullSelf: false,
      item: base, sound: 'metal', canStay,
      place: (c) => base + (dirFromLook(c.look.x, c.look.z) & 1),
      rotate: (id) => base + (((id - base) + 1) & 1),
    });
    BLOCKS[base].itemBoxes = low(rotBoxes(boxes, 0));
    SPIKES10.push(base);
  };
  const single = (name, t, boxes) => {
    const id = newIds(1);
    defBlock(id, name, t, {
      shape: 'boxes', boxes: low(boxes.map((b) => box(b))), itemBoxes: low(boxes.map((b) => box(b))),
      opaque: false, blocksLight: false, cullSelf: false, sound: 'metal', canStay,
    });
    SPIKES10.push(id);
  };
  const tIron = tex(IRON, false), tRust = tex(RUST, true);
  twoAxes('Púas de hierro', tIron, row);
  single('Erizo de púas de hierro', tIron, grid);
  spearFence('Verja de lanzas de hierro', tIron);
  twoAxes('Púas de hierro oxidado', tRust, row);
  single('Erizo de púas oxidado', tRust, grid);
  spearFence('Verja de lanzas oxidada', tRust);
  // Fundición: hierro colado, casi negro y mate, con el grano de la arena del molde y algún poro.
  const tCast = P((a, t) => {
    const CAST = [56, 55, 54];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let c = a.vary(a.sh(CAST, 1.1 - y * 0.014), 0.12);                       // grano del molde, algo más claro arriba
      if (a.rand() < 0.08) c = a.sh(CAST, 0.62);                                // poros
      else if (a.rand() < 0.05) c = a.mix(c, [74, 56, 44], 0.45);               // un punto de óxido apagado
      a.px(t, x, y, c);
    }
  });
  twoAxes('Púas de fundición', tCast, row);
  single('Erizo de púas de fundición', tCast, grid);
  spearFence('Verja de lanzas de fundición', tCast);

  // Menú: Formas > Vallas y barrotes, que es donde están los remates de los muros.
  const shapes = INVENTORY_TABS.find((t) => t.name === 'Formas');
  const g = shapes && shapes.groups && shapes.groups.find((x) => x.name === 'Vallas y barrotes');
  if (g) { g.items.push(...SPIKES10); shapes.items.push(...SPIKES10); }
  else INVENTORY_TABS.push({ name: 'Púas', items: SPIKES10.slice() });
  // Resistencia: son de hierro.
  TOUGHNESS.splice(1, 0, [6, 'metal', /^puas de |^erizo de puas|^verja de lanzas/]);
}

// ---------- Cosas de pared en columnas, muros y vallas ----------
// Las cosas que se cuelgan de la pared (carteles, placas, apliques, rejas, botones, palancas, escaleras de mano...) se
// dibujaban siempre pegadas al borde del bloque y pedían una pared entera detrás. Ahora, como las antorchas (blocks.js):
// también se cuelgan de un muro, una valla, unos barrotes o una columna, y se acercan hasta tocar su superficie.
// No se toca cada familia: se averigua cuáles son de pared probando su canStay con un solo bloque de piedra al lado.
// WALL_SIDE: bloque -> lado (índice de DIR_XZ) donde está su pared.
const WALL_SIDE = new Map();
{
  const STONE = B.STONE;
  const only = (dx, dy, dz) => (x, y, z) => (x === dx && y === dy && z === dz ? STONE : B.AIR);
  const edgeTouch = (bs, d) => {
    const [dx, dz] = DIR_XZ[d];
    let best = -1;
    for (const { b } of bs) {
      for (const v of b) if (v < -0.001 || v > 1.001) return false;           // las que ocupan más de un bloque, no
      best = Math.max(best, dx > 0 ? b[3] : dx < 0 ? 1 - b[0] : dz > 0 ? b[5] : 1 - b[2]);
    }
    return best > 1 - 0.5 / 16;                                                 // tiene que tocar ese borde
  };
  const cache = new Map();
  for (let id = 1; id < BLOCKS.length; id++) {
    const def = BLOCKS[id];
    if (!def || def.id !== id || !def.canStay || def.shapeFn || def.shape !== 'boxes' || !def.boxes || !def.boxes.length) continue;
    // Fuera: puertas, piezas grandes y las banderas que ondean (su vaivén cuenta desde una posición fija en el bloque).
    if (def.door || def.trapdoor || def.gate || def.big || def.ghost || def.bigPainting || def.painting2 || def.siege || def.wave) continue;
    let side = -1, n = 0;
    try {
      if (def.canStay(() => B.AIR, 0, 0, 0, id) || def.canStay(only(0, -1, 0), 0, 0, 0, id) || def.canStay(only(0, 1, 0), 0, 0, 0, id)) continue;
      for (let d = 0; d < 4; d++) if (def.canStay(only(DIR_XZ[d][0], 0, DIR_XZ[d][1]), 0, 0, 0, id)) { side = d; n++; }
    } catch (e) { continue; }
    if (n !== 1 || !edgeTouch(def.boxes, side)) continue;
    WALL_SIDE.set(id, side);
    const orig = def.canStay, boxes = def.boxes;
    let y0 = 16, y1 = 0;
    for (const { b } of boxes) { y0 = Math.min(y0, b[1] * 16); y1 = Math.max(y1, b[4] * 16); }
    const [dx, dz] = DIR_XZ[side];
    // Se sostiene donde antes, o en un muro, una valla... o una columna, si con piedra en su lugar también se sostendría.
    def.canStay = (get, x, y, z, i) => {
      if (orig(get, x, y, z, i)) return true;
      const nx = x + dx, nz = z + dz;
      if (!wallLikeAt(get, nx, y, nz) && postInset(get(nx, y, nz), side) === null) return false;
      return orig((a, b, c) => (a === nx && b === y && c === nz ? STONE : get(a, b, c)), x, y, z, i);
    };
    def.shapeFn = (get, x, y, z) => {
      const e = faceGap(get, x + dx, y, z + dz, side, y0, y1);
      if (!e) return boxes;
      const k = id * 64 + e * 4;
      let bs = cache.get(k);
      if (!bs) {
        const sh = [dx * e / 16, 0, dz * e / 16];
        bs = boxes.map((bx) => {
          const o = bx.o || [0, 0, 0];
          return Object.assign({}, bx, { b: bx.b.map((v, i) => v + sh[i % 3]), o: o.map((v, i) => v + sh[i]) });
        });
        cache.set(k, bs);
      }
      return bs;
    };
  }
}

buildBlockTables();
