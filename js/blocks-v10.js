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
const SPIKES10 = [], SPEARGATES10 = [], SPEAR10 = {};
// ¿Sigue la verja hacia arriba? Encima hay una verja de lanzas, una puerta baja de verja o la mitad de abajo de una
// puerta de verja alta. Entonces la de abajo no lleva puntas: solo la de arriba del todo (se pueden mezclar).
const spearAbove = (get, x, y, z) => { const a = BLOCKS[get(x, y + 1, z)]; return !!(a.spearFence || a.lowSpearGate || (a.spearDoor && a.door && !a.door.upper)); };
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
  const bar = (cx, cz) => [[cx - 0.75, 0, cz - 0.75, cx + 0.75, 16, cz + 0.75]];
  const spear = (cx, cz) => [[cx - 0.75, 0, cz - 0.75, cx + 0.75, 11, cz + 0.75], [cx - 1.5, 11, cz - 1, cx + 1.5, 12.5, cz + 1],
    [cx - 1, 12.5, cz - 0.75, cx + 1, 14, cz + 0.75], [cx - 0.5, 14, cz - 0.5, cx + 0.5, 16, cz + 0.5]];
  const spearCache = new Map();
  // up: hay otra verja encima (una verja alta): los barrotes siguen hasta arriba, sin punta.
  const spearShape = (mask, collide, ext, up) => {
    const key = mask + (collide ? 'c' : '') + (ext ? ext.join(',') : '') + (up ? 'u' : '');
    let out = spearCache.get(key);
    if (out) return out;
    const b = [];
    if (collide) {
      // Para chocar: un poste y brazos macizos de la altura del bloque, como los barrotes.
      b.push([7, 0, 7, 9, 16, 9]);
      for (let d = 0; d < 4; d++) if (mask & (1 << d)) { const e = ext ? ext[d] : 0; b.push([[7, 0, -e, 9, 16, 7], [9, 0, 7, 16 + e, 16, 9], [7, 0, 9, 9, 16, 16 + e], [-e, 0, 7, 7, 16, 9]][d]); }
    } else {
      const lance = up ? bar : spear;
      b.push(...lance(8, 8));
      for (let d = 0; d < 4; d++) {
        if (!(mask & (1 << d))) continue;
        const [dx, dz] = DIR_XZ[d];
        b.push(...lance(8 + dx * SP, 8 + dz * SP));
        // Travesaños abajo y arriba, del centro al borde (o hasta la columna de al lado, si la hay).
        const e = ext ? ext[d] : 0;
        for (const [y0, y1] of [[1.5, 3], [9, 10.5]]) {
          // Algo más finos que las lanzas (7,4-8,6 frente a 7,25-8,75): si sus caras coincidieran, parpadearían.
          const bb = dx ? [dx > 0 ? 8 : -e, y0, 7.4, dx > 0 ? 16 + e : 8, y1, 8.6] : [7.4, y0, dz > 0 ? 8 : -e, 8.6, y1, dz > 0 ? 16 + e : 8];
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
      shape: 'boxes', opaque: false, blocksLight: false, cullSelf: false, connect: 'pane', joinAll: true, spearFence: true, sound: 'metal',
      boxes: spearShape(0, false), itemBoxes: spearShape(0b1010, false),
      shapeFn: (get, x, y, z, i, collide) => {
        let mask = 0, ext = null;
        for (let d = 0; d < 4; d++) {
          const nid = get(x + DIR_XZ[d][0], y, z + DIR_XZ[d][1]), n = BLOCKS[nid];
          if (!gateJoins(nid, d)) continue;
          // (También al peldaño que tiene una verja de escalera encima: es el rellano de abajo, un bloque más bajo.)
          if (n.connect || n.spearDoor || (n.shape === 'cube' && n.opaque && n.solid) || (n.stair && BLOCKS[get(x + DIR_XZ[d][0], y + 1, z + DIR_XZ[d][1])].stairSpear)) mask |= 1 << d;
          else { const e = postInset(nid, d); if (e !== null) { mask |= 1 << d; if (e) (ext || (ext = [0, 0, 0, 0]))[d] = e; } }
        }
        return spearShape(mask, collide, ext, !collide && spearAbove(get, x, y, z));
      },
    });
    SPIKES10.push(id);
    return id;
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

  // Hoja de las puertas de verja (la alta y la baja), hecha de piezas como la verja: barrotes con la misma punta de
  // lanza, los mismos travesaños a la misma altura y un larguero en cada borde. Se dibuja en una posición de
  // referencia: cerrada, a lo largo de x, por el centro (z de 7 a 9), con la bisagra en x = 0. part: 'top' (con las
  // puntas: la de arriba de la alta y la baja), 'cont' (barrotes rectos: hay otra puerta encima) y 'bottom' (la mitad
  // de abajo de la alta, también recta). Abierta, la misma hoja girada contra el lado de la bisagra.
  const leafCache = new Map();
  const leafRef = (part, open) => {
    const key = part + open;
    if (leafCache.has(key)) return leafCache.get(key);
    const tips = part === 'top';
    const b = [[0, 0, 7, 1.5, tips ? 13 : 16, 9], [14.5, 0, 7, 16, tips ? 13 : 16, 9]];          // largueros
    if (tips) b.push([0, 13, 6.75, 1.75, 14, 9.25], [14.25, 13, 6.75, 16, 14, 9.25]);           // remate de los largueros
    for (const cx of [4, 8, 12]) b.push(...(tips ? spear(cx, 8) : bar(cx, 8)));               // barrotes
    for (const [y0, y1] of [[1.5, 3], [9, 10.5]]) b.push([1.5, y0, 7.4, 14.5, y1, 8.6]);         // travesaños (más finos que los barrotes)
    // Abierta: girada 90° sobre la bisagra, pegada al borde de x = 0 (de 0 a 2,5 de grueso) y a lo largo de z.
    const out = open ? b.map(([x0, y0, z0, x1, y1, z1]) => [z0 - 6.75, y0, x0, z1 - 6.75, y1, x1]) : b;
    leafCache.set(key, out);
    return out;
  };
  // Para chocar: una lámina maciza, cerrada por el centro o abierta contra el lado de la bisagra.
  const leafHit = (open) => [open ? [0, 0, 0, 2.5, 16, 16] : [0, 0, 7, 16, 16, 9]];
  // Pasa la hoja de su posición de referencia (bisagra hacia x-, el lado 3 de DIR_XZ) a la bisagra en el lado h.
  const placeLeaf = (list, h) => rotBoxes(list, (h + 1) % 4);
  SPEAR10.leafRef = leafRef; SPEAR10.leafHit = leafHit; SPEAR10.placeLeaf = placeLeaf; SPEAR10.spear = spear; SPEAR10.bar = bar;

  // Puertas de verja altas: puertas de verdad (las de madera, defineDoor), de dos bloques, con una sola hoja y la
  // bisagra a un lado; dos juntas forman una puerta doble (la segunda lleva la bisagra al otro lado: DOOR_MIRROR) y se
  // apilan para hacerlas más altas (las puntas, solo arriba del todo).
  const spearDoor = (name, t) => {
    const base = defineDoor(name, t, t);
    const m = newIds(16);
    DOOR_MIRROR.set(base, m);
    for (let st = 0; st < 16; st++) {
      const facing = st & 3, open = (st >> 2) & 1, upper = (st >> 3) & 1;
      defBlock(m + st, name, t, {
        shape: 'boxes', boxes: [], opaque: false, blocksLight: false,
        cullSelf: false, item: base, door: { facing, open: !!open, upper: !!upper, base: m, mirror: true },
        interact: 'door', sound: 'metal',
        canStay: (get, x, y, z, id) => ((id - m) & 8 ? get(x, y - 1, z) === id - 8 : solidBelow(get, x, y, z) && get(x, y + 1, z) === id + 8),
        rotate: (id) => { const tt = id - m; return m + (tt & 12) + ((tt & 3) + 1) % 4; },
      });
    }
    for (const b0 of [base, m]) for (let st = 0; st < 16; st++) {
      const d = BLOCKS[b0 + st], dd = d.door;
      // La bisagra: en el lado hacia el que se abre (como las de madera: blocks-modern.js).
      const h = b0 === m ? (dd.facing + 1) % 4 : (dd.facing + 3) % 4;
      const own = dd.upper ? 'top' : 'bottom';
      const shapes = { top: placeLeaf(leafRef(own, dd.open), h), cont: placeLeaf(leafRef('cont', dd.open), h), hit: placeLeaf(leafHit(dd.open), h) };
      Object.assign(d, {
        spearDoor: true, sound: 'metal', flatIcon: false, stackTex: undefined, boxes: shapes.top,
        // Si encima hay otra puerta de verja (una más alta), la mitad de arriba sigue recta, sin puntas.
        shapeFn: (get, x, y, z, id, collide) => {
          if (collide) return shapes.hit;
          if (!dd.upper) return shapes.top;
          return spearAbove(get, x, y, z) ? shapes.cont : shapes.top;
        },
      });
      d.tex = Array(6).fill(t);
    }
    // En la mano y en el menú: la hoja con sus puntas.
    BLOCKS[base].itemBoxes = placeLeaf(leafRef('top', false), 3).map((x) => x);
    SPEARGATES10.push(base);
    return base;
  };
  spearDoor('Puerta de verja de hierro', tIron);
  spearDoor('Puerta de verja oxidada', tRust);
  spearDoor('Puerta de verja de fundición', tCast);
  SPEAR10.tex = { iron: tIron, rust: tRust, cast: tCast };
  SPEAR10.makeFence = spearFence; SPEAR10.makeDoor = spearDoor;

  // Menú: Formas > Vallas y barrotes, que es donde están los remates de los muros.
  const shapes = INVENTORY_TABS.find((t) => t.name === 'Formas');
  const g = shapes && shapes.groups && shapes.groups.find((x) => x.name === 'Vallas y barrotes');
  if (g) { g.items.push(...SPIKES10); shapes.items.push(...SPIKES10); }
  else INVENTORY_TABS.push({ name: 'Púas', items: SPIKES10.slice() });
  // Las puertas de verja, con las demás puertas.
  const doorsTab = INVENTORY_TABS.find((t) => t.name === 'Puertas y ventanas');
  const gg = doorsTab && doorsTab.groups && doorsTab.groups.find((x) => x.name === 'Puertas');
  if (gg) { gg.items.push(...SPEARGATES10); doorsTab.items.push(...SPEARGATES10); }
  else if (g) { g.items.push(...SPEARGATES10); shapes.items.push(...SPEARGATES10); }
  // Resistencia: son de hierro.
  TOUGHNESS.splice(1, 0, [6, 'metal', /^puas de |^erizo de puas|^verja de lanzas|^puerta de verja/]);
}

// ---------- Balaustradas ----------
// Barandilla de piedra para balcones y terrazas: zócalo abajo, pasamanos arriba y columnillas torneadas entre medias.
// Se une como la verja de lanzas (con otras balaustradas, muros, vallas, barrotes, paredes y columnas). En los tramos
// rectos lleva una columnilla en el centro; en las esquinas, los extremos y sola, un pilar macizo, como las de verdad.
const BALUSTRADES10 = [], URNS10 = [];
{
  const SP = 16 / 3;   // columnillas cada 16/3 de bloque: la misma separación de un bloque al siguiente
  // Columnilla torneada (cx, cz: centro): basa, panza, cuello y capitel, todo dentro del zócalo y el pasamanos.
  const baluster = (cx, cz) => [[1.25, 2, 3.5], [1.6, 3.5, 7.5], [1.1, 7.5, 9.5], [0.8, 9.5, 11.5], [1.25, 11.5, 13]]
    .map(([h, y0, y1]) => [cx - h, y0, cz - h, cx + h, y1, cz + h]);
  const cache = new Map();
  const shape = (mask, collide, ext) => {
    const key = mask + (collide ? 'c' : '') + (ext ? ext.join(',') : '');
    let out = cache.get(key);
    if (out) return out;
    const b = [];
    const straight = mask === 0b0101 || mask === 0b1010;
    if (collide) {
      // Para chocar: como un muro, no se puede saltar (llega a 1,5 bloques).
      b.push([5, 0, 5, 11, 24, 11]);
      for (let d = 0; d < 4; d++) if (mask & (1 << d)) {
        const e = ext ? ext[d] : 0;
        b.push([[5, 0, -e, 11, 24, 5], [11, 0, 5, 16 + e, 24, 11], [5, 0, 11, 11, 24, 16 + e], [-e, 0, 5, 5, 24, 11]][d]);
      }
    } else {
      // Centro: pilar macizo con su remate, o columnilla con un trozo de zócalo y de pasamanos.
      if (!straight) b.push([4.5, 0, 4.5, 11.5, 14, 11.5], [4, 14, 4, 12, 16, 12]);
      else b.push([5.5, 0, 5.5, 10.5, 2, 10.5], [5, 13, 5, 11, 16, 11], ...baluster(8, 8));
      for (let d = 0; d < 4; d++) {
        if (!(mask & (1 << d))) continue;
        const [dx, dz] = DIR_XZ[d], e = ext ? ext[d] : 0;
        b.push(...baluster(8 + dx * SP, 8 + dz * SP));
        // Zócalo y pasamanos, del centro al borde (o hasta la columna de al lado). Si salen del bloque, la textura
        // se corre lo mismo (si no, se leería la casilla vecina del atlas).
        for (const [w, y0, y1] of [[2.5, 0, 2], [3, 13, 16]]) {
          // Hasta el borde, como siempre; lo que entra en el bloque de al lado (para llegar a una columna), en otra caja con la
          // textura corrida. (En una sola, la textura corrida de todo el tramo no casaba con la del pilar del centro, que
          // tiene caras en el mismo plano: parpadeaba.)
          b.push(dx ? [dx > 0 ? 8 : 0, y0, 8 - w, dx > 0 ? 16 : 8, y1, 8 + w] : [8 - w, y0, dz > 0 ? 8 : 0, 8 + w, y1, dz > 0 ? 16 : 8]);
          if (e) {
            const bb = dx ? [dx > 0 ? 16 : -e, y0, 8 - w, dx > 0 ? 16 + e : 0, y1, 8 + w] : [8 - w, y0, dz > 0 ? 16 : -e, 8 + w, y1, dz > 0 ? 16 + e : 0];
            b.push({ b: bb, o: [dx * e, 0, dz * e] });
          }
        }
      }
    }
    out = b.map((x) => (Array.isArray(x) ? box(x) : box(x.b, x.o)));
    cache.set(key, out);
    return out;
  };
  for (const [mat, name] of [['Piedra lisa', 'de piedra'], ['Mármol blanco', 'de mármol'], ['Arenisca', 'de arenisca'], ['Piedra de catedral', 'de piedra de catedral'],
    ['Ladrillos de piedra', 'de ladrillo de piedra'], ['Ladrillos de toba', 'de ladrillo de toba']]) {
    const m = BLOCKS.findIndex((d) => d && d.name === mat);
    if (m < 0) continue;
    const id = newIds(1);
    defBlock(id, 'Balaustrada ' + name, { top: BLOCKS[m].tex[2], bottom: BLOCKS[m].tex[3], side: BLOCKS[m].tex[0] }, {
      shape: 'boxes', opaque: false, blocksLight: false, cullSelf: false, connect: 'balustrade', joinAll: true, sound: BLOCKS[m].sound || 'stone',
      boxes: shape(0, false), itemBoxes: shape(0b1010, false),
      shapeFn: (get, x, y, z, i, collide) => {
        let mask = 0, ext = null;
        for (let d = 0; d < 4; d++) {
          const nid = get(x + DIR_XZ[d][0], y, z + DIR_XZ[d][1]), n = BLOCKS[nid];
          if (!gateJoins(nid, d)) continue;
          // Una balaustrada de escalera al lado (rellano de arriba), o un peldaño con una encima (rellano de abajo: la
          // de escalera va un bloque más alta, sobre la escalera), también: su pasamanos empalma con este.
          const nx = x + DIR_XZ[d][0], nz = z + DIR_XZ[d][1];
          if (n.connect || (n.shape === 'cube' && n.opaque && n.solid) || (n.stair && BLOCKS[get(nx, y + 1, nz)].stairRail)) mask |= 1 << d;
          else { const e = postInset(nid, d); if (e !== null) { mask |= 1 << d; if (e) (ext || (ext = [0, 0, 0, 0]))[d] = e; } }
        }
        return shape(mask, collide, ext);
      },
    });
    BALUSTRADES10.push(id);
  }

  // Pilar de balaustrada suelto (sin columnillas), para rematar escaleras y entradas; y jarrones de piedra para
  // ponerlos encima. Mismos materiales. Las balaustradas, verjas y muros se unen al pilar como a una columna
  // (POST_NAMES, en blocks.js), y se le pueden colgar apliques, botones...
  const pillar = [[4, 0, 4, 12, 2, 12], [4.5, 2, 4.5, 11.5, 14, 11.5], [4, 14, 4, 12, 16, 12]];
  const urn = [[5.5, 0, 5.5, 10.5, 1.5, 10.5], [6.75, 1.5, 6.75, 9.25, 3.5, 9.25], [5, 3.5, 5, 11, 4.5, 11], [4, 4.5, 4, 12, 9, 12], [3.5, 9, 3.5, 12.5, 10.5, 12.5]];
  // Boj recortado: verde tupido, sin huecos (las hojas de los árboles los tienen y en una caja maciza quedan mal).
  const tBox = newTile((a, t) => { a.fill(t, [62, 108, 46], 0.16); a.specks(t, 40, [[44, 84, 34], [88, 136, 60], [52, 96, 40]]); });
  const mats = [['Piedra lisa', 'de piedra'], ['Mármol blanco', 'de mármol'], ['Arenisca', 'de arenisca'], ['Piedra de catedral', 'de piedra de catedral'],
    ['Ladrillos de piedra', 'de ladrillo de piedra'], ['Ladrillos de toba', 'de ladrillo de toba']];
  for (const [mat, name] of mats) {
    const m = BLOCKS.findIndex((d) => d && d.name === mat);
    if (m < 0) continue;
    const tex = { top: BLOCKS[m].tex[2], bottom: BLOCKS[m].tex[3], side: BLOCKS[m].tex[0] }, sound = BLOCKS[m].sound || 'stone';
    const pid = newIds(1);
    defBlock(pid, 'Pilar de balaustrada ' + name, tex, {
      shape: 'boxes', boxes: pillar.map((b) => box(b)), itemBoxes: pillar.map((b) => box(b)), opaque: false, blocksLight: false, cullSelf: false, sound, support: true,
    });
    const jid = newIds(1);
    defBlock(jid, 'Jarrón ' + name, tex, {
      shape: 'boxes', boxes: urn.map((b) => box(b)), itemBoxes: urn.map((b) => box(b)), opaque: false, blocksLight: false, cullSelf: false, sound,
      canStay: (get, x, y, z) => solidBelow(get, x, y, z),
    });
    const bush = [...urn, [4.5, 10.5, 4.5, 11.5, 15.5, 11.5]];
    const mid = newIds(1);
    defBlock(mid, 'Macetero ' + name + ' con boj', tex, {
      shape: 'boxes', boxes: bush.map((b, i) => (i === bush.length - 1 ? Object.assign(box(b), { t: tBox }) : box(b))),
      opaque: false, blocksLight: false, cullSelf: false, sound,
      canStay: (get, x, y, z) => solidBelow(get, x, y, z),
    });
    BLOCKS[mid].itemBoxes = BLOCKS[mid].boxes;
    BALUSTRADES10.push(pid); URNS10.push(jid, mid);
  }
  // Menú: Formas > Vallas y barrotes, con las demás barandillas.
  const shapes = INVENTORY_TABS.find((t) => t.name === 'Formas');
  const g = shapes && shapes.groups && shapes.groups.find((x) => x.name === 'Vallas y barrotes');
  if (g) { g.items.push(...BALUSTRADES10); shapes.items.push(...BALUSTRADES10); }
  else INVENTORY_TABS.push({ name: 'Balaustradas', items: BALUSTRADES10.slice() });
  // Los jarrones y maceteros, en Adornos.
  const decorTab = INVENTORY_TABS.find((t) => t.name === 'Adornos');
  const dg = decorTab && decorTab.groups && decorTab.groups.find((x) => x.name === 'Adornos');
  if (dg) { dg.items.push(...URNS10); decorTab.items.push(...URNS10); }
  else if (g) { g.items.push(...URNS10); shapes.items.push(...URNS10); }
  TOUGHNESS.splice(1, 0, [4.5, 'stone', /^balaustrada|^pilar de balaustrada|^jarron de|^macetero de/]);
}

// ---------- Puertas bajas de verja ----------
// De un bloque, como la verja, con la misma hoja que la puerta alta (blocks-v10.js, más arriba). Funcionan como las
// puertas de valla (estado = orientación + 4 si abierta; clic derecho, energía...). La bisagra se pone sola: si al
// lado, en la línea de la hoja, hay otra puerta baja de verja, la bisagra va al otro extremo, así que dos juntas
// forman una puerta doble que se abre por el centro. Se apilan (una verja alta): la de encima copia la orientación,
// toda la pila se abre a la vez y las puntas solo salen arriba (game.js: lowGateStack).
const LOWGATES10 = [];
{
  const { leafRef, leafHit, placeLeaf } = SPEAR10;
  const lowGate = (name, t) => {
    const base = newIds(8);
    const cache = new Map();
    for (let st = 0; st < 8; st++) {
      const d = st & 3, isOpen = st >= 4;
      defBlock(base + st, name, t, {
        shape: 'boxes', boxes: placeLeaf(leafRef('top', isOpen), (d & 1) ? 0 : 3), opaque: false, blocksLight: false, cullSelf: false,
        // joinAll: los muros y los barrotes también se unen a ella (solo por los lados de la hoja: gateJoins, en blocks.js).
        solid: !isOpen, connect: 'fence', joinAll: true, lowSpearGate: true, item: base, interact: 'gate', gate: { base, open: isOpen }, sound: 'metal',
        place: (c) => base + dirFromLook(c.look.x, c.look.z) % 2,
        rotate: (id) => base + ((id - base) & 4) + (((id - base) & 3) + 1) % 4,
        shapeFn: (get, x, y, z, id, collide) => {
          // Lado de la bisagra: a lo largo de la hoja (x si d es par, z si es impar), lejos de otra puerta baja de verja.
          const along = (d & 1) ? [0, 2] : [3, 1];   // [lado de la bisagra por defecto, el otro]
          const other = (k) => BLOCKS[get(x + DIR_XZ[k][0], y, z + DIR_XZ[k][1])].lowSpearGate;
          const h = other(along[1]) ? along[0] : other(along[0]) ? along[1] : along[0];
          // Con otra puerta baja de verja encima (una verja alta), los barrotes siguen rectos: las puntas, solo arriba.
          const part = collide ? 'hit' : spearAbove(get, x, y, z) ? 'cont' : 'top';
          const key = h + part + isOpen;
          let out = cache.get(key);
          if (!out) { out = placeLeaf(part === 'hit' ? leafHit(isOpen) : leafRef(part, isOpen), h); cache.set(key, out); }
          return out;
        },
      });
    }
    BLOCKS[base].itemBoxes = placeLeaf(leafRef('top', false), 3);
    LOWGATES10.push(base);
    return base;
  };
  SPEAR10.makeLowGate = lowGate;
  lowGate('Puerta baja de verja de hierro', SPEAR10.tex.iron);
  lowGate('Puerta baja de verja oxidada', SPEAR10.tex.rust);
  lowGate('Puerta baja de verja de fundición', SPEAR10.tex.cast);
  // Menú: con las puertas de verja altas.
  const doorsTab = INVENTORY_TABS.find((t) => t.name === 'Puertas y ventanas');
  const gg = doorsTab && doorsTab.groups && doorsTab.groups.find((x) => x.name === 'Puertas');
  if (gg) { gg.items.push(...LOWGATES10); doorsTab.items.push(...LOWGATES10); }
  TOUGHNESS.splice(1, 0, [6, 'metal', /^puerta baja de verja/]);
}

// ---------- Postes de verja, rejas de ventana, faroles y balaustradas de escalera ----------
// Piezas a juego con la verja de lanzas y la balaustrada. Van al final: sus números son los últimos.
const IRONWORK10 = { posts: [], grilles: [], lamps: [], stairRails: [] };
{
  const T = SPEAR10.tex;
  const metals = [['de hierro', 'de hierro', T.iron], ['oxidado', 'oxidada', T.rust], ['de fundición', 'de fundición', T.cast]];
  // Si sale del bloque, la textura se corre lo mismo (si no, se leería la casilla vecina del atlas).
  const bx = (b) => (b[1] < 0 ? box(b, [0, b[1], 0]) : box(b));

  // Poste de verja: pilar de hierro con basa, collarín y remate de bola, para los extremos y las esquinas de la verja.
  // La verja, las puertas, los muros y las balaustradas se unen a él como a una columna (su nombre empieza por
  // "Poste de": POST_NAMES, en blocks.js). Se apila: con otro poste o un farol encima, sigue recto, sin remate (así,
  // varios postes y un farol arriba hacen una farola).
  const postFoot = [[4.5, 0, 4.5, 11.5, 1.5, 11.5], [5, 1.5, 5, 11, 2.5, 11]];
  const postTop = [[5.5, 2.5, 5.5, 10.5, 12.5, 10.5], [5, 12.5, 5, 11, 13.5, 11], [6.5, 13.5, 6.5, 9.5, 14, 9.5], [6, 14, 6, 10, 15.5, 10], [7, 15.5, 7, 9, 16, 9]];
  const postCont = [[5.5, 2.5, 5.5, 10.5, 16, 10.5]];
  const postMid = [[5.5, 0, 5.5, 10.5, 16, 10.5]];
  const post = { top: [...postFoot, ...postTop].map(bx), cont: [...postFoot, ...postCont].map(bx), midTop: [[5.5, 0, 5.5, 10.5, 12.5, 10.5], ...postTop.slice(1)].map(bx), mid: postMid.map(bx) };
  const isPost = (d) => !!(d && d.ironPost);
  // Una función por pieza, para hacerla de cualquier color (las blancas, al final del archivo, usan las mismas).
  const makePost = (m, t) => {
    const id = newIds(1);
    defBlock(id, 'Poste de verja ' + m, t, {
      shape: 'boxes', boxes: post.top, itemBoxes: post.top, opaque: false, blocksLight: false, cullSelf: false, sound: 'metal', support: true, ironPost: true,
      shapeFn: (get, x, y, z) => {
        const below = isPost(BLOCKS[get(x, y - 1, z)]), a = BLOCKS[get(x, y + 1, z)], up = isPost(a) || !!a.ironLamp || !!a.lampCurve || !!a.lampBar;
        // Sin basa si va encima de otro poste; sin remate si tiene otro poste o un farol encima.
        return below ? (up ? post.mid : post.midTop) : up ? post.cont : post.top;
      },
    });
    IRONWORK10.posts.push(id);
    return id;
  };
  for (const [m, , t] of metals) makePost(m, t);
  IRONWORK10.makePost = makePost;

  // Rejas de ventana a juego: marco, tres barrotes y un travesaño, pegadas a la pared (defineWallThing: las cuatro
  // caras y el apoyo; como cosas de pared, también van en muros: WALL_SIDE, más abajo).
  const grille = [[1, 1, 0, 2.5, 15, 2], [13.5, 1, 0, 15, 15, 2], [2.5, 1, 0, 13.5, 2.5, 2], [2.5, 13.5, 0, 13.5, 15, 2],
    ...[5, 8, 11].map((cx) => [cx - 0.75, 2.5, 0.5, cx + 0.75, 13.5, 1.5]), [2.5, 7.25, 0.5, 13.5, 8.75, 1.5]];
  for (const [, f, t] of metals) IRONWORK10.grilles.push(defineWallThing('Reja de ventana ' + f, t, grille, { sound: 'metal' }));

  // Farol: de pie, encima de un poste de verja (o de cualquier cosa firme). Da luz cálida.
  const tGlow = newTile((a, t) => { a.fill(t, [255, 214, 140], 0.06); a.specks(t, 14, [[255, 236, 190], [246, 190, 110]]); });
  const lamp = [[5.5, 0, 5.5, 10.5, 1, 10.5],
    [5, 0, 5, 6, 9, 6], [10, 0, 5, 11, 9, 6], [5, 0, 10, 6, 9, 11], [10, 0, 10, 11, 9, 11],
    [4.5, 8, 4.5, 11.5, 9, 11.5], [5.5, 9, 5.5, 10.5, 10, 10.5], [6.5, 10, 6.5, 9.5, 11, 9.5], [7.5, 11, 7.5, 8.5, 12.5, 8.5]];
  const makeLamp = (m, t) => {
    const id = newIds(1);
    const boxes = [...lamp.map((b) => box(b)), Object.assign(box([5.75, 1, 5.75, 10.25, 8, 10.25]), { t: tGlow })];
    defBlock(id, 'Farol ' + m, t, {
      shape: 'boxes', boxes, itemBoxes: boxes, opaque: false, blocksLight: false, cullSelf: false, sound: 'metal', ironLamp: true,
      light: 15, lightColor: LIGHT_TINT.calida, canStay: (get, x, y, z) => solidBelow(get, x, y, z),
    });
    IRONWORK10.lamps.push(id);
    return id;
  };
  for (const [m, , t] of metals) makeLamp(m, t);
  IRONWORK10.makeLamp = makeLamp;

  // Balaustrada de escalera: la misma balaustrada, inclinada, para ponerla encima de una escalera (sube hacia donde
  // sube la escalera; si debajo no hay escalera, hacia donde mirabas al ponerla). El pasamanos empalma a la misma
  // altura con la balaustrada plana del rellano de abajo y con la del de arriba. Va centrada en su bloque, como la
  // plana: para un paso libre, ponla en la columna de escalones del borde.
  // Referencia: sube hacia x+ (lado 1 de DIR_XZ), centrada en z = 8.
  const baluster = (cx, cz, y0, y1) => [[1.25, 0, 0.14], [1.6, 0.14, 0.5], [1.1, 0.5, 0.68], [0.8, 0.68, 0.86], [1.25, 0.86, 1]]
    .map(([h, a, b]) => [cx - h, y0 + (y1 - y0) * a, cz - h, cx + h, y0 + (y1 - y0) * b, cz + h]);
  const railRef = [
    // Pasamanos escalonado en 8 tramos: de -1,5 (el de la balaustrada de abajo) a 14,5 (el de la de arriba).
    ...Array.from({ length: 8 }, (_, i) => [2 * i, 2 * i - 2, 5, 2 * i + 2, 2 * i + 1, 11]),
    // Zócalo sobre los dos peldaños de la escalera (el bajo, a -8; el alto, a 0).
    [0, -8, 5.5, 8, -6, 10.5], [8, 0, 5.5, 16, 2, 10.5],
    // Columnillas: una en cada peldaño, del zócalo al pasamanos.
    ...baluster(4, 8, -6, 2), ...baluster(12, 8, 2, 10),
  ];
  const railCache = new Map();
  const railAt = (dir, collide) => {
    const key = dir + (collide ? 'c' : '');
    if (!railCache.has(key)) {
      const r = (dir + 3) % 4;   // de "sube hacia el lado 1" a "sube hacia el lado dir"
      railCache.set(key, collide ? rotBoxes([[0, 0, 5, 16, 16, 11]], r) : railRef.map((b) => rot16(b, r)).map(bx));
    }
    return railCache.get(key);
  };
  const mats = [['Piedra lisa', 'de piedra'], ['Mármol blanco', 'de mármol'], ['Arenisca', 'de arenisca'], ['Piedra de catedral', 'de piedra de catedral'],
    ['Ladrillos de piedra', 'de ladrillo de piedra'], ['Ladrillos de toba', 'de ladrillo de toba']];
  for (const [mat, name] of mats) {
    const m = BLOCKS.findIndex((d) => d && d.name === mat);
    if (m < 0) continue;
    const base = newIds(4);
    for (let st = 0; st < 4; st++) {
      defBlock(base + st, 'Balaustrada de escalera ' + name, { top: BLOCKS[m].tex[2], bottom: BLOCKS[m].tex[3], side: BLOCKS[m].tex[0] }, {
        shape: 'boxes', boxes: railAt(st, false), opaque: false, blocksLight: false, cullSelf: false, sound: BLOCKS[m].sound || 'stone',
        // connect: las balaustradas planas (y las verjas y muros) se unen a ella, como a otra balaustrada.
        item: base, stairRail: true, connect: 'balustrade',
        place: (c) => base + dirFromLook(c.look.x, c.look.z),
        rotate: (id) => base + ((id - base + 1) % 4),
        shapeFn: (get, x, y, z, id, collide) => {
          const under = get(x, y - 1, z), ud = BLOCKS[under];
          let dir = id - base;
          if (ud.stair) { const si = stairInfo(under); if (!si.upside) dir = si.facing; }
          return railAt(dir, collide);
        },
      });
    }
    BLOCKS[base].itemBoxes = railAt(1, false);
    IRONWORK10.stairRails.push(base);
  }

  // Menú.
  const group = (tab, name) => { const t = INVENTORY_TABS.find((x) => x.name === tab); return t && t.groups ? [t, t.groups.find((g) => g.name === name)] : [t, null]; };
  const put = (tab, name, ids) => { const [t, g] = group(tab, name); if (t && g) { g.items.push(...ids); t.items.push(...ids); } };
  put('Formas', 'Vallas y barrotes', [...IRONWORK10.posts, ...IRONWORK10.stairRails]);
  put('Puertas y ventanas', 'Ventanas y contraventanas', IRONWORK10.grilles);
  put('Luces', 'Lámparas y faroles', IRONWORK10.lamps);
  TOUGHNESS.splice(1, 0, [6, 'metal', /^poste de verja|^farol de hierro|^farol oxidado|^farol de fundicion/], [4.5, 'stone', /^balaustrada de escalera/]);
}

// ---------- Faroles colgados ----------
// Los faroles de hierro, oxidado y fundición también se cuelgan: haciendo clic en la cara de abajo de un bloque sale
// el farol colgado de una argolla, como el farol de siempre (B.LANTERN). Al romperlo da el de pie. Bajo una viga o
// una losa sube hasta tocarla (HANGING, más abajo). Van al final: sus números son los últimos.
{
  const makeHanging = (stand) => {
    const d = BLOCKS[stand], hang = newIds(1);
    // El mismo farol, subido 2: el remate llega a 14,5 y de ahí sale la argolla hasta el techo.
    const boxes = d.boxes.map((b) => Object.assign({}, b, { b: [b.b[0], b.b[1] + 2 / 16, b.b[2], b.b[3], b.b[4] + 2 / 16, b.b[5]] }))
      .concat([box([7.25, 14.5, 7.75, 8.75, 16, 8.25]), box([7.75, 14.5, 7.25, 8.25, 16, 8.75])]);
    defBlock(hang, d.name, 0, {
      shape: 'boxes', boxes, opaque: false, blocksLight: false, cullSelf: false, sound: 'metal', ironLamp: true,
      light: d.light, lightColor: d.lightColor, item: stand,
      canStay: (get, x, y, z) => hangsBelow(get, x, y, z),   // del techo o de una cadena
    });
    BLOCKS[hang].tex = d.tex.slice();
    // Colocarlo: en la cara de abajo de un bloque, colgado; en el resto, de pie.
    const place = (c) => (c.n[1] === -1 ? hang : stand);
    d.place = place; BLOCKS[hang].place = place;
    IRONWORK10.hanging = (IRONWORK10.hanging || []).concat(hang);
    return hang;
  };
  for (const stand of IRONWORK10.lamps.slice()) makeHanging(stand);
  IRONWORK10.makeHanging = makeHanging;
}

// ---------- Brazos y curvas de farola ----------
// Para hacer farolas con tramos horizontales y curvos (de báculo, de brazo recto, dobles...). El brazo es un tramo
// horizontal arriba del bloque, a la altura del collarín del poste de verja; se unen entre sí, al poste, a la curva y
// a las paredes, y el extremo libre lleva un remate. Del brazo se cuelga el farol (sube hasta tocarlo). La curva va
// encima del último poste: sube por el centro y se dobla hacia el lado donde mirabas, hasta la altura del brazo.
{
  const T = SPEAR10.tex;
  const BAR = [12.5, 14.5];   // altura del brazo y de la salida de la curva
  // Brazo: referencia a lo largo de x. Remate en cada extremo que no se una a nada.
  const armCache = new Map();
  // eLo, eHi: cuánto entra cada mitad en el bloque de al lado, para tocar un poste (más estrecho que su bloque). Cada
  // mitad corre su textura lo mismo (si no, se leería la casilla vecina del atlas).
  const armShape = (axis, freeLo, freeHi, eLo = 0, eHi = 0) => {
    const key = axis + '' + +freeLo + +freeHi + ',' + eLo + ',' + eHi;
    if (!armCache.has(key)) {
      const b = [[-eLo, BAR[0], 7, 8, BAR[1], 9, -eLo], [8, BAR[0], 7, 16 + eHi, BAR[1], 9, eHi]];
      if (freeLo) b.push([0, 12, 6.5, 2, 15, 9.5, 0]);
      if (freeHi) b.push([14, 12, 6.5, 16, 15, 9.5, 0]);
      armCache.set(key, b.map((q) => {
        const r = rot16(q.slice(0, 6), axis), sh = q[6];
        // El desplazamiento de la textura, girado con la caja (a lo largo de x, o de z si va girada).
        return sh ? box(r, axis ? [0, 0, sh] : [sh, 0, 0]) : box(r);
      }));
    }
    return armCache.get(key);
  };
  // Curva: sale hacia x+ (lado 1 de DIR_XZ). Collarín sobre el poste, tramo recto y un cuarto de círculo de radio 7,5
  // centrado en (15,5, 6), en cajas pequeñas que se solapan, hasta salir por x = 16 a la altura del brazo.
  const curveRef = [[5.5, 0, 5.5, 10.5, 1, 10.5], [7, 1, 7, 9, 6.5, 9]];
  for (let k = 0; k < 7; k++) {
    const t = Math.PI - (k + 0.5) * (Math.PI / 2) / 7, cx = 15.5 + 7.5 * Math.cos(t), cy = 6 + 7.5 * Math.sin(t);
    curveRef.push([cx - 1.1, cy - 1.1, 7, cx + 1.1, cy + 1.1, 9]);
  }
  curveRef.push([15, BAR[0], 7, 16, BAR[1], 9]);
  const curveAt = (dir) => rotBoxes(curveRef, (dir + 3) % 4);
  // Cuarto de bajada (el segundo cuarto del báculo): entra por un lado a la altura del brazo, donde acaba la curva de
  // al lado, y baja en un cuarto de círculo (el mismo, de espejo: centrado en (0,5, 6)) hasta el centro; de ahí, recto
  // hasta abajo, con una argolla para colgar el farol. Referencia: entra por x- (lado 3 de DIR_XZ).
  const downRef = [[0, BAR[0], 7, 1, BAR[1], 9]];
  for (let k = 0; k < 7; k++) {
    const t = Math.PI / 2 - (k + 0.5) * (Math.PI / 2) / 7, cx = 0.5 + 7.5 * Math.cos(t), cy = 6 + 7.5 * Math.sin(t);
    downRef.push([cx - 1.1, cy - 1.1, 7, cx + 1.1, cy + 1.1, 9]);
  }
  const downCenter = [[7, 1, 7, 9, 6.5, 9], [6.25, 0, 6.25, 9.75, 1, 9.75]];   // tramo recto del centro y argolla
  const downCache = new Map();
  // ins: bit e = entra por el lado e (hay una curva al lado cuyo tramo llega hasta aquí). El centro, una vez; el arco,
  // uno por cada lado por el que entra.
  const downMask = (ins) => {
    if (!downCache.has(ins)) {
      const out = rotBoxes(downCenter, 0);
      for (let e = 0; e < 4; e++) if (ins & (1 << e)) out.push(...rotBoxes(downRef, (e + 1) % 4));
      downCache.set(ins, out);
    }
    return downCache.get(ins);
  };
  // Brazo de pared: la curva puesta contra un muro. Una placa de anclaje en el muro y un tirante que sube en diagonal
  // hasta el arco; el arco y la argolla, los del cuarto de bajada (el farol se cuelga debajo). Referencia: el muro en x-.
  const wallRef = [[0, 8.5, 6, 1, 16, 10]];
  for (let k = 0; k < 4; k++) wallRef.push([1 + k * 1.15, 8.6 + k * 0.8, 7.25, 2.3 + k * 1.15, 9.9 + k * 0.8, 8.75]);
  const wallCache = new Map();
  const wallMask = (e) => {
    if (!wallCache.has(e)) wallCache.set(e, downMask(1 << e).concat(rotBoxes(wallRef, (e + 1) % 4)));
    return wallCache.get(e);
  };
  // Curva con un tramo hacia cada lado de mask (bit d = lado d de DIR_XZ): el collarín y el tramo recto del centro, una
  // vez; el cuarto de círculo, girado hacia cada lado. Así de un poste salen hasta cuatro brazos curvos.
  const curveCache = new Map();
  // up: hay otra curva o un poste encima; el tramo recto del centro sigue hasta arriba para engancharse.
  const curveMask = (mask, up = false) => {
    const key = mask + (up ? 'u' : '');
    if (!curveCache.has(key)) {
      const out = rotBoxes(curveRef.slice(0, 2), 0);
      if (up) out.push(box([7, 6.5, 7, 9, 16, 9]));
      for (let d = 0; d < 4; d++) if (mask & (1 << d)) out.push(...rotBoxes(curveRef.slice(2), (d + 3) % 4));
      curveCache.set(key, out);
    }
    return curveCache.get(key);
  };
  const joins = (d) => !!(d && (d.lampArm || d.lampCurve || d.ironPost || (d.shape === 'cube' && d.opaque && d.solid) || (d.solid && d.connect)));
  IRONWORK10.arms = []; IRONWORK10.curves = []; IRONWORK10.curveMask = (m) => curveMask(m);
  // Brazo unido por los lados de mask (bit k = lado k de DIR_XZ). own: a lo largo de x (0) o de z (1), si no hay nada.
  // e: cuánto entra cada tramo en el bloque de al lado (para tocar un poste).
  const armMaskCache = new Map();
  const armMask = (mask, own, e) => {
    const xs = mask & 0b1010, zs = mask & 0b0101;
    const key = mask + ',' + own + ',' + e.join(',');
    if (armMaskCache.has(key)) return armMaskCache.get(key);
    let out;
    if (!(xs && zs)) {
      // En línea: de lado a lado por el eje que tenga uniones (o el suyo), con remate en los extremos libres.
      const axis = xs ? 0 : zs ? 1 : own, [l, h] = axis ? [0, 2] : [3, 1];
      out = armShape(axis, !(mask & (1 << l)), !(mask & (1 << h)), e[l], e[h]);
    } else {
      // Esquina, T o cruz: un nudo en el centro y un tramo hacia cada lado unido.
      out = [box([6.75, BAR[0] - 0.25, 6.75, 9.25, BAR[1] + 0.25, 9.25])];
      const half = [[7, BAR[0], -1, 9, BAR[1], 8], [8, BAR[0], 7, 17, BAR[1], 9], [7, BAR[0], 8, 9, BAR[1], 17], [-1, BAR[0], 7, 8, BAR[1], 9]];
      for (let k = 0; k < 4; k++) {
        if (!(mask & (1 << k))) continue;
        const b = half[k].slice(), ek = e[k];
        // Hasta el borde del bloque (o dentro del poste de al lado), con la textura corrida si sale del bloque.
        if (k === 0) b[2] = -ek; else if (k === 1) b[3] = 16 + ek; else if (k === 2) b[5] = 16 + ek; else b[0] = -ek;
        out.push(ek ? box(b, [[0, 0, -ek], [ek, 0, 0], [0, 0, ek], [-ek, 0, 0]][k]) : box(b));
      }
    }
    armMaskCache.set(key, out);
    return out;
  };
  const makeArm = (m, t) => {
    const arm = newIds(2);
    for (let st = 0; st < 2; st++) {
      // st = 0: a lo largo de x (lados 1 y 3); st = 1: a lo largo de z (lados 2 y 0), si no tiene nada al lado.
      defBlock(arm + st, 'Brazo de farola ' + m, t, {
        shape: 'boxes', boxes: armShape(st, true, true), opaque: false, blocksLight: false, cullSelf: false, sound: 'metal',
        item: arm, lampArm: true,
        place: (c) => arm + ((dirFromLook(c.look.x, c.look.z) + 1) & 1),
        rotate: (id) => arm + (((id - arm) + 1) & 1),
        // Se une como una valla: un tramo hacia cada lado donde haya otro brazo, un poste, una curva o una pared. En
        // línea recta (o con un solo lado unido) va de lado a lado, con un remate en cada extremo libre; en esquina, T o
        // cruz, solo los tramos de los lados unidos. Sin nada al lado, a lo largo de donde se puso.
        shapeFn: (get, x, y, z, id, collide) => {
          const at = (k) => BLOCKS[get(x + DIR_XZ[k][0], y, z + DIR_XZ[k][1])];
          let mask = 0;
          for (let k = 0; k < 4; k++) if (joins(at(k))) mask |= 1 << k;
          // Junto a un poste, el tramo de ese lado entra hasta tocarlo (a la altura del brazo).
          const reach = (k) => (mask & (1 << k) && at(k).ironPost ? faceGap(get, x + DIR_XZ[k][0], y, z + DIR_XZ[k][1], k, BAR[0], BAR[1]) : 0);
          return armMask(mask, st, [0, 1, 2, 3].map(reach));
        },
      });
    }
    BLOCKS[arm].itemBoxes = armShape(0, true, true);
    IRONWORK10.arms.push(arm);
    return arm;
  };
  const makeCurve = (m, t) => {
    // Estado = qué tramos tiene (bit d = lado d de DIR_XZ, de 1 a 15; el 0 es el del menú, con un tramo hacia x+). Al
    // ponerla sale un tramo hacia quien la pone; con otra curva en la mano, clic en un lado de ella le añade un tramo
    // hacia ese lado (hacia quien hace clic), y si ya lo tenía, pone otra curva al lado (game.js: placeBlock). Así en la
    // punta de un poste caben cuatro. Además se dobla hacia los brazos que tenga al lado. Puesta contra un muro (clic en
    // la pared), es un brazo de pared del que colgar un farol.
    const curve = newIds(16);
    for (let mm = 0; mm < 16; mm++) {
      const bits = mm || 2;
      defBlock(curve + mm, 'Curva de farola ' + m, t, {
        shape: 'boxes', boxes: curveMask(bits), opaque: false, blocksLight: false, cullSelf: false, sound: 'metal',
        item: curve, lampCurve: true, curveBits: bits, curveFamily: curve,
        place: (c) => curve + (1 << ((dirFromLook(c.look.x, c.look.z) + 2) % 4)),   // hacia quien la pone
        // Girar: todos los tramos un lado más.
        rotate: (id) => curve + (((bits << 1) | (bits >> 3)) & 15),
        shapeFn: (get, x, y, z) => {
          // ¿Es un cuarto de bajada? No está sobre un poste ni otra curva, y al lado hay una curva (que sí lo está) con un
          // tramo que llega hasta aquí: entonces sigue esa curva hacia abajo, cerrando el báculo.
          // Apoyada: debajo, barras o curvas que acaban en un poste (las barras colgadas de un cuarto de bajada, no).
          const onPost = (px, pz) => { for (let yy = y - 1; yy > y - 64; yy--) { const d = BLOCKS[get(px, yy, pz)]; if (d.ironPost) return true; if (!d.lampBar && !d.lampCurve) return false; } return false; };
          if (!onPost(x, z)) {
            let ins = 0;
            for (let e = 0; e < 4; e++) {
              const nx = x + DIR_XZ[e][0], nz = z + DIR_XZ[e][1], n = BLOCKS[get(nx, y, nz)];
              // La curva de subir de al lado (apoyada en un poste) con un tramo hacia aquí, o el final de un brazo.
              if ((n.lampCurve && (n.curveBits & (1 << ((e + 2) % 4))) && onPost(nx, nz)) || n.lampArm) ins |= 1 << e;
            }
            if (ins) return downMask(ins);
            // Contra un muro (un solo tramo, hacia quien la puso, y un bloque macizo detrás): brazo de pared, para colgar
            // un farol debajo.
            const k = [1, 2, 4, 8].indexOf(bits);
            if (k >= 0) {
              const e = (k + 2) % 4, w = BLOCKS[get(x + DIR_XZ[e][0], y, z + DIR_XZ[e][1])];
              if (w.shape === 'cube' && w.opaque && w.solid) return wallMask(e);
            }
          }
          let mask = bits;
          for (let d = 0; d < 4; d++) if (BLOCKS[get(x + DIR_XZ[d][0], y, z + DIR_XZ[d][1])].lampArm) mask |= 1 << d;
          // Con otra curva (o un poste) encima, el tramo del centro sigue recto hasta arriba para engancharse con ella.
          const a = BLOCKS[get(x, y + 1, z)];
          return a.lampCurve || a.ironPost || a.lampBar ? curveMask(mask, true) : curveMask(mask);
        },
      });
    }
    BLOCKS[curve].itemBoxes = curveAt(1);
    IRONWORK10.curves.push(curve);
    return curve;
  };
  for (const [m, f, t] of [['de hierro', 'de hierro', T.iron], ['oxidado', 'oxidada', T.rust], ['de fundición', 'de fundición', T.cast]]) { makeArm(m, t); makeCurve(f, t); }
  IRONWORK10.makeArm = makeArm; IRONWORK10.makeCurve = makeCurve;
  const t = INVENTORY_TABS.find((x) => x.name === 'Luces'), g = t && t.groups && t.groups.find((x) => x.name === 'Lámparas y faroles');
  if (g) { g.items.push(...IRONWORK10.arms, ...IRONWORK10.curves); t.items.push(...IRONWORK10.arms, ...IRONWORK10.curves); }
  TOUGHNESS.splice(1, 0, [6, 'metal', /^brazo de farola|^curva de farola/]);
}


// ---------- Barras verticales de farola ----------
// Tramo vertical fino (del grueso de las curvas y los brazos) para alargar las farolas: debajo de un cuarto de bajada
// o de un brazo, para colgar el farol más bajo (la de abajo del todo lleva una argolla), o encima de un poste, antes
// de la curva (la curva se apoya en ella como en un poste). Se apilan. Debajo de un brazo, sube hasta tocarlo.
// Van al final: sus números son los últimos.
{
  const T = SPEAR10.tex;
  const RING = [6.25, 0, 6.25, 9.75, 1, 9.75];
  const cache = new Map();
  // ring: argolla abajo; reach: cuánto sube por encima del bloque (bajo un brazo, hasta él).
  // top: remate de bola arriba (la de arriba del todo de un mástil, sin nada encima).
  const barShape = (ring, reach, top = false) => {
    const key = +ring + ',' + reach + ',' + +top;
    if (!cache.has(key)) {
      const out = top ? [box([7, 0, 7, 9, 13, 9]), box([6.5, 13, 6.5, 9.5, 13.5, 9.5]), box([6.25, 13.5, 6.25, 9.75, 15.5, 9.75]), box([7.25, 15.5, 7.25, 8.75, 16, 8.75])]
        : [box([7, 0, 7, 9, 16, 9])];
      // Lo que sube por encima del bloque va en otra caja, con la textura corrida (si no, se leería la casilla de al lado).
      if (reach) out.push(box([7, 16, 7, 9, 16 + reach, 9], [0, 16, 0]));
      if (ring) out.push(box(RING));
      cache.set(key, out);
    }
    return cache.get(key);
  };
  IRONWORK10.bars = [];
  const makeBar = (m, t) => {
    const id = newIds(1);
    defBlock(id, 'Barra vertical de farola ' + m, t, {
      shape: 'boxes', boxes: barShape(true, 0), itemBoxes: barShape(true, 0), opaque: false, blocksLight: false, cullSelf: false, sound: 'metal',
      lampBar: true,
      shapeFn: (get, x, y, z) => {
        const b = BLOCKS[get(x, y - 1, z)], a = BLOCKS[get(x, y + 1, z)];
        // Argolla abajo si no sigue nada por debajo (barra, curva o poste).
        const ring = !(b.lampBar || b.lampCurve || b.ironPost);
        // Encima, un brazo (que va arriba de su bloque): la barra sube hasta él.
        const reach = a.lampArm ? 12.5 : 0;
        // Apoyada (en un poste, una curva u otra barra) y sin nada encima que siga: la punta del mástil, con su remate.
        const top = !ring && !reach && !(a.lampBar || a.lampCurve || a.ironPost || a.ironLamp || a.solid);
        return barShape(ring, reach, top);
      },
    });
    IRONWORK10.bars.push(id);
    return id;
  };
  for (const [f, t] of [['de hierro', T.iron], ['oxidada', T.rust], ['de fundición', T.cast]]) makeBar(f, t);
  IRONWORK10.makeBar = makeBar;
  const t = INVENTORY_TABS.find((x) => x.name === 'Luces'), g = t && t.groups && t.groups.find((x) => x.name === 'Lámparas y faroles');
  if (g) { g.items.push(...IRONWORK10.bars); t.items.push(...IRONWORK10.bars); }
  TOUGHNESS.splice(1, 0, [6, 'metal', /^barra vertical de farola/]);
}

// ---------- Farolas blancas ----------
// Las mismas piezas de farola, en hierro pintado de blanco: poste, farol (de pie y colgado), brazo, curva y barra.
// Van al final: sus números son los últimos.
{
  // Hierro pintado de blanco: blanco roto, algo de brillo arriba y, muy de vez en cuando, la pintura un poco gastada.
  const tWhite = newTile((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let c = a.vary(a.sh([232, 232, 226], 1.04 - y * 0.006), 0.035);
      if (a.rand() < 0.025) c = a.sh([232, 232, 226], 0.8);
      a.px(t, x, y, c);
    }
  });
  const W = IRONWORK10;
  const post = W.makePost('blanco', tWhite), lamp = W.makeLamp('blanco', tWhite), hang = W.makeHanging(lamp);
  const arm = W.makeArm('blanco', tWhite), curve = W.makeCurve('blanca', tWhite), bar = W.makeBar('blanca', tWhite);
  W.white = { post, lamp, hang, arm, curve, bar };
  W.whiteTex = tWhite;
  const put = (tab, name, ids) => {
    const t = INVENTORY_TABS.find((x) => x.name === tab), g = t && t.groups && t.groups.find((x) => x.name === name);
    if (g) { g.items.push(...ids); t.items.push(...ids); }
  };
  put('Formas', 'Vallas y barrotes', [post]);
  put('Luces', 'Lámparas y faroles', [lamp, arm, curve, bar]);
  TOUGHNESS.splice(1, 0, [6, 'metal', /^farol blanco/]);
}

// ---------- Verjas blancas y doradas ----------
// La verja de lanzas, la puerta de verja alta y la baja, en blanco (hierro pintado, como las farolas blancas) y en
// dorado; y el poste de verja dorado (el blanco ya está con las farolas). Van al final: sus números son los últimos.
{
  // Dorado: oro viejo, con brillo arriba y alguna veta más oscura.
  const tGold = newTile((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let c = a.vary(a.sh([212, 168, 58], 1.12 - y * 0.018), 0.06);
      if ((x + y * 3) % 11 === 0) c = a.sh(c, 1.15);          // brillo
      else if (a.rand() < 0.06) c = a.sh([168, 124, 36], 0.95); // veta
      a.px(t, x, y, c);
    }
  });
  const tWhite = IRONWORK10.whiteTex;
  const made = { white: {}, gold: {} };
  for (const [k, t, m, f] of [['white', tWhite, 'blanco', 'blanca'], ['gold', tGold, 'dorado', 'dorada']]) {
    made[k].fence = SPEAR10.makeFence('Verja de lanzas ' + f, t);
    made[k].door = SPEAR10.makeDoor('Puerta de verja ' + f, t);
    made[k].low = SPEAR10.makeLowGate('Puerta baja de verja ' + f, t);
  }
  made.gold.post = IRONWORK10.makePost('dorado', tGold);
  SPEAR10.colors = made;
  SPEAR10.tex.white = tWhite; SPEAR10.tex.gold = tGold;
  const put = (tab, name, ids) => {
    const t = INVENTORY_TABS.find((x) => x.name === tab), g = t && t.groups && t.groups.find((x) => x.name === name);
    if (g) { g.items.push(...ids); t.items.push(...ids); }
  };
  put('Formas', 'Vallas y barrotes', [made.white.fence, made.gold.fence, made.gold.post]);
  put('Puertas y ventanas', 'Puertas', [made.white.door, made.white.low, made.gold.door, made.gold.low]);
}

// ---------- Verjas y farolas en verde inglés y negro mate ----------
// Los dos colores clásicos de parques y jardines, con todas las piezas: verja de lanzas, puerta de verja alta y baja,
// poste de verja, farol (de pie y colgado), brazo, curva y barra de farola. Van al final: sus números son los últimos.
{
  // Hierro pintado: el color, algo más claro arriba, y alguna mota gastada. «grain»: lo mate que es.
  const painted = (c, grain) => newTile((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let col = a.vary(a.sh(c, 1.08 - y * 0.012), grain);
      if (a.rand() < 0.03) col = a.sh(c, 0.75);
      a.px(t, x, y, col);
    }
  });
  const colors = [['green', painted([44, 78, 56], 0.05), 'verde', 'verde'], ['black', painted([34, 34, 37], 0.035), 'negro', 'negra']];
  const made = {};
  for (const [k, t, m, f] of colors) {
    const fence = SPEAR10.makeFence('Verja de lanzas ' + f, t), door = SPEAR10.makeDoor('Puerta de verja ' + f, t), low = SPEAR10.makeLowGate('Puerta baja de verja ' + f, t);
    const post = IRONWORK10.makePost(m, t), lamp = IRONWORK10.makeLamp(m, t), hang = IRONWORK10.makeHanging(lamp);
    const arm = IRONWORK10.makeArm(m, t), curve = IRONWORK10.makeCurve(f, t), bar = IRONWORK10.makeBar(f, t);
    made[k] = { fence, door, low, post, lamp, hang, arm, curve, bar, tex: t };
  }
  SPEAR10.colors.green = made.green; SPEAR10.colors.black = made.black;
  const put = (tab, name, ids) => {
    const t = INVENTORY_TABS.find((x) => x.name === tab), g = t && t.groups && t.groups.find((x) => x.name === name);
    if (g) { g.items.push(...ids); t.items.push(...ids); }
  };
  for (const c of [made.green, made.black]) {
    put('Formas', 'Vallas y barrotes', [c.fence, c.post]);
    put('Puertas y ventanas', 'Puertas', [c.door, c.low]);
    put('Luces', 'Lámparas y faroles', [c.lamp, c.arm, c.curve, c.bar]);
  }
  TOUGHNESS.splice(1, 0, [6, 'metal', /^farol verde|^farol negro/]);
}

// ---------- Verja de escalera ----------
// La verja de lanzas, inclinada, para ponerla encima de una escalera (como la balaustrada de escalera): sube sola hacia
// donde sube la escalera (si debajo no hay escalera, hacia donde mirabas al ponerla). Sobre el peldaño alto va igual que
// la verja del rellano siguiente, y sobre el bajo baja en rampa hasta la del rellano de abajo: empalma con las dos. Las
// lanzas, a la misma separación que en la verja recta, cada una apoyada en su peldaño. Va centrada
// en su bloque: para dejar el paso libre, ponla sobre la columna de escalones del borde. En los siete colores.
{
  // Referencia: sube hacia x+ (lado 1 de DIR_XZ), centrada en z = 8. Alturas en dieciseisavos del bloque de la verja:
  // el peldaño bajo (de x 0 a 8) acaba en -8 y el alto (de 8 a 16) en 0. Sobre el peldaño alto es igual que la verja del
  // rellano siguiente (travesaños a 1,5 y 9, puntas a 16: a la misma altura); sobre el bajo baja en rampa hasta la del
  // rellano de abajo (un bloque más abajo: -14,5 y -7 en x = 0). Así empalma con las dos y con la siguiente verja de
  // escalera (que empieza donde esta acaba). «floor»: el suelo de una verja normal que fuera a esa altura.
  const floor = (u) => (u < 8 ? -16 + 2 * u : 0), step = (u) => (u < 8 ? -8 : 0);
  // Las cajas que salen del bloque (por abajo) se parten por bandas de 16, cada una con su textura corrida a su sitio
  // (si no, se leería la casilla vecina del atlas).
  const bands = (b) => {
    const out = [];
    for (let k = Math.floor(b[1] / 16); k * 16 < b[4]; k++) {
      const y0 = Math.max(b[1], k * 16), y1 = Math.min(b[4], k * 16 + 16);
      if (y1 - y0 < 0.01) continue;
      const q = [b[0], y0, b[2], b[3], y1, b[5]];
      out.push(k ? box(q, [0, k * 16, 0]) : box(q));
    }
    return out;
  };
  const ref = [];
  // Travesaños, en 8 tramos escalonados (más finos que las lanzas: si sus caras coincidieran, parpadearían). El de abajo
  // pasa en parte por dentro de los peldaños: se recorta por su superficie (lo que quedaba dentro tenía caras casi
  // pegadas a la del escalón, a 1/64 de bloque, y parpadeaba donde la verja se une al escalón).
  for (const off of [1.5, 9]) {
    // La rampa: 8 tramos de 1 que suben 2 cada uno; de 3,25 de alto (no 2), para que se monten y se vea un travesaño seguido
    // (de 2 solo se tocaban por las esquinas y parecía a trozos).
    for (let i = 0; i < 8; i++) {
      const lo = Math.max(-16 + off + 2 * i + 0.25, step(i)), hi = -16 + off + 2 * i + 3.5;
      if (hi - lo >= 0.5) ref.push([i, lo, 7.4, i + 1, hi, 8.6]);
    }
    // Lo llano, como en la verja normal.
    ref.push([8, off, 7.4, 16, off + 1.5, 8.6]);
  }
  // Lanzas, donde la verja recta (8 y 8 ± 16/3): cada una desde su peldaño hasta su punta, a 16 de la línea.
  for (const cx of [8 - 16 / 3, 8, 8 + 16 / 3]) {
    const top = floor(cx) + 16;
    ref.push([cx - 0.75, step(cx), 7.25, cx + 0.75, top - 5, 8.75], [cx - 1.5, top - 5, 7, cx + 1.5, top - 3.5, 9],
      [cx - 1, top - 3.5, 7.25, cx + 1, top - 2, 8.75], [cx - 0.5, top - 2, 7.5, cx + 0.5, top, 8.5]);
  }
  const cache = new Map();
  const at = (dir, collide) => {
    const key = dir + (collide ? 'c' : '');
    if (!cache.has(key)) {
      const r = (dir + 3) % 4;   // de «sube hacia el lado 1» a «sube hacia el lado dir»
      cache.set(key, collide ? rotBoxes([[0, 0, 7, 16, 16, 9]], r) : ref.map((b) => rot16(b, r)).flatMap(bands));
    }
    return cache.get(key);
  };
  const T = SPEAR10.tex, C = SPEAR10.colors;
  const colors = [['de hierro', T.iron], ['oxidada', T.rust], ['de fundición', T.cast], ['blanca', T.white], ['dorada', T.gold], ['verde', C.green.tex], ['negra', C.black.tex]];
  SPEAR10.stairFences = [];
  // Una verja de escalera de un color (f: su nombre en femenino); la usan también los colores que van al final.
  SPEAR10.makeStairFence = (f, t) => {
    const base = newIds(4);
    for (let st = 0; st < 4; st++) {
      defBlock(base + st, 'Verja de escalera ' + f, t, {
        shape: 'boxes', boxes: at(st, false), opaque: false, blocksLight: false, cullSelf: false, sound: 'metal',
        // connect: la verja recta del rellano de arriba se une a ella; la del de abajo, al peldaño (ver spearFence).
        item: base, stairSpear: true, connect: 'pane',
        place: (c) => base + dirFromLook(c.look.x, c.look.z),
        rotate: (id) => base + ((id - base + 1) % 4),
        shapeFn: (get, x, y, z, id, collide) => {
          const under = get(x, y - 1, z);
          let dir = id - base;
          if (BLOCKS[under].stair) { const si = stairInfo(under); if (!si.upside) dir = si.facing; }
          return at(dir, collide);
        },
      });
    }
    BLOCKS[base].itemBoxes = at(1, false);
    SPEAR10.stairFences.push(base);
    return base;
  };
  for (const [f, t] of colors) SPEAR10.makeStairFence(f, t);
  const t = INVENTORY_TABS.find((x) => x.name === 'Formas'), g = t && t.groups && t.groups.find((x) => x.name === 'Vallas y barrotes');
  if (g) { g.items.push(...SPEAR10.stairFences); t.items.push(...SPEAR10.stairFences); }
  TOUGHNESS.splice(1, 0, [6, 'metal', /^verja de escalera/]);
}

// ---------- Mobiliario de parque ----------
// A juego con las farolas y las verjas: banco de parque (patas y brazos de hierro, asiento y respaldo de tablas), papelera,
// fuente de parque y jardinera con un arbusto. En fundición, blanco, dorado, verde y negro. En Ciudad > Mobiliario de
// parque. Van al final: sus números son los últimos.
const PARK11 = { benches: [], bins: [], fountains: [], planters: [] };
{
  const tWood = BLOCKS[B.PLANKS].tex[0], tDirt = BLOCKS[B.DIRT].tex[2];
  const tBush = newTile((a, t) => { a.fill(t, [58, 104, 44], 0.16); a.specks(t, 40, [[40, 80, 32], [86, 134, 58], [50, 92, 38]]); });
  const tWater = newTile((a, t) => { a.fill(t, [62, 108, 170], 0.06); a.specks(t, 10, [[120, 170, 220], [50, 90, 150]]); });
  const T = SPEAR10.tex, C = SPEAR10.colors;
  // [masculino, femenino, textura]
  const colors = [['de fundición', 'de fundición', T.cast], ['blanco', 'blanca', T.white], ['dorado', 'dorada', T.gold],
    ['verde', 'verde', C.green.tex], ['negro', 'negra', C.black.tex]];
  const wood = (b) => Object.assign(box(b), { t: tWood });
  // Banco: referencia con el respaldo hacia z+ (lado 2 de DIR_XZ). Laterales de hierro (pata delantera, pata trasera que
  // sube hasta el respaldo, brazo y su apoyo), tres tablas de asiento y tres de respaldo.
  const side = (x0, x1) => [[x0, 0, 3, x1, 6, 4.5], [x0, 0, 11, x1, 14, 12.5], [x0, 9, 3, x1, 10, 12.5], [x0, 6, 3, x1, 9, 4.5], [x0, 5, 4.5, x1, 6, 11]];
  const benchRef = [...side(1, 2.5), ...side(13.5, 15)].map((b) => box(b))
    .concat([[2.5, 6, 3, 13.5, 7, 5.5], [2.5, 6, 6, 13.5, 7, 8.5], [2.5, 6, 9, 13.5, 7, 11.5]].map(wood))   // entre los laterales
    .concat([[2.5, 8, 11.5, 13.5, 9.5, 12.5], [2.5, 10.5, 11.5, 13.5, 12, 12.5], [2.5, 13, 11.5, 13.5, 14, 12.5]].map(wood));
  const benchAt = (d) => benchRef.map((bx) => Object.assign(box(rot16(bx.b.map((v) => v * 16), (d + 2) % 4)), bx.t !== undefined ? { t: bx.t } : {}));
  // Bancos seguidos (mirando al mismo lado, a la misma altura) se unen en uno largo: por el lado de la unión, sin lateral
  // (ni brazo); las tablas llegan al borde del bloque y siguen en el de al lado; y bajo el asiento, media pata de apoyo
  // (la otra media la pone el de al lado: juntas, una pata centrada en la unión). jl / jr: unido por el lado x- / x+ de
  // la referencia.
  const half = (a, b) => [[a, 0, 3, b, 6, 4.5], [a, 0, 11, b, 6, 12.5], [a, 5, 4.5, b, 6, 11]];
  const benchJoined = new Map();
  const benchFor = (d, jl, jr) => {
    const key = d * 4 + jl * 2 + jr;
    if (!benchJoined.has(key)) {
      const x0 = jl ? 0 : 2.5, x1 = jr ? 16 : 13.5;
      const metal = [...(jl ? half(0, 0.75) : side(1, 2.5)), ...(jr ? half(15.25, 16) : side(13.5, 15))].map((b) => box(b));
      const planks = [[x0, 6, 3, x1, 7, 5.5], [x0, 6, 6, x1, 7, 8.5], [x0, 6, 9, x1, 7, 11.5],
        [x0, 8, 11.5, x1, 9.5, 12.5], [x0, 10.5, 11.5, x1, 12, 12.5], [x0, 13, 11.5, x1, 14, 12.5]].map(wood);
      benchJoined.set(key, metal.concat(planks).map((bx) => Object.assign(box(rot16(bx.b.map((v) => v * 16), (d + 2) % 4)), bx.t !== undefined ? { t: bx.t } : {})));
    }
    return benchJoined.get(key);
  };
  // Lo que baja un mueble sobre una losa: lo mide el apartado de lo que se apoya en el suelo (SETTLE, al final).
  const dropOf = (get, x, y, z) => (PARK11.dropAt ? PARK11.dropAt(get, x, y, z) : 0);
  // Banco en esquina (L): si justo delante de un banco hay otro puesto en perpendicular, el primero hace de esquina: su
  // respaldo sigue por el lado al que mira el respaldo del de delante, las tablas del asiento tuercen hacia él, y se une
  // con los dos (con el de su fila por el otro lado, si lo hay). Referencia de la esquina: respaldo en z+ y en x+, el de
  // delante en z- (con respaldo en x+) y el de la fila en x-. joinA: unido con el de su fila.
  const benchCornerRef = (joinA) => {
    const x0 = joinA ? 0 : 2.5;
    const metal = [...(joinA ? half(0, 0.75) : side(1, 2.5)),
      [12.5, 0, 11, 14, 14, 12.5],                                            // pata de la esquina, por fuera del respaldo
      [3, 0, 0, 4.5, 6, 0.75], [11, 0, 0, 12.5, 6, 0.75], [4.5, 5, 0, 11, 6, 0.75]]   // media pata de la unión con el de delante
      .map((b) => box(b));
    const planks = [[x0, 6, 3, 11.5, 7, 5.5], [x0, 6, 6, 11.5, 7, 8.5], [x0, 6, 9, 11.5, 7, 11.5],   // asiento, a lo largo de x
      [3, 6, 0, 5.5, 7, 3], [6, 6, 0, 8.5, 7, 3], [9, 6, 0, 11.5, 7, 3],                              // y, hacia el de delante, a lo largo de z
      [x0, 8, 11.5, 12.5, 9.5, 12.5], [x0, 10.5, 11.5, 12.5, 12, 12.5], [x0, 13, 11.5, 12.5, 14, 12.5],   // respaldo de atrás
      [11.5, 8, 0, 12.5, 9.5, 11.5], [11.5, 10.5, 0, 12.5, 12, 11.5], [11.5, 13, 0, 12.5, 14, 11.5]]      // y el del lado
      .map(wood);
    return metal.concat(planks);
  };
  const benchCorner = new Map();
  // mirror: el de delante tiene el respaldo hacia el otro lado (la esquina, al revés: en x-, y la fila en x+).
  const benchCornerFor = (d, mirror, joinA) => {
    const key = d * 4 + mirror * 2 + joinA;
    if (!benchCorner.has(key)) {
      const flip = (b) => (mirror ? [16 - b[3], b[1], b[2], 16 - b[0], b[4], b[5]] : b);
      benchCorner.set(key, benchCornerRef(joinA).map((bx) => Object.assign(box(rot16(flip(bx.b.map((v) => v * 16)), (d + 2) % 4)), bx.t !== undefined ? { t: bx.t } : {})));
    }
    return benchCorner.get(key);
  };
  // ¿Es una esquina? Devuelve hacia dónde mira el respaldo del banco de delante (o -1). Los lados del mundo: la
  // referencia girada d + 2 (delante, lado d + 2; x+ de la referencia, d + 3; x-, d + 1).
  const cornerSide = (get, x, y, z, d, drop) => {
    const [fx, fz] = DIR_XZ[(d + 2) % 4], n = get(x + fx, y, z + fz), e = BLOCKS[n].benchDir;
    if (!BLOCKS[n].benchJoin || dropOf(get, x + fx, y, z + fz) !== drop) return -1;
    return e === (d + 3) % 4 || e === (d + 1) % 4 ? e : -1;
  };
  // La forma del banco que se une: mira los dos de los lados (en la referencia, x- y x+; girado, los lados d + 2 + 3 y
  // d + 2 + 1); y si es una esquina, el de delante.
  const benchShape = (get, x, y, z, id) => {
    const d = BLOCKS[id].benchDir, r = (d + 2) % 4, drop = dropOf(get, x, y, z);
    // Se une con el de al lado si mira igual, o si ese es una esquina cuyo banco de delante es este.
    const joins = (side) => {
      const [dx, dz] = DIR_XZ[side % 4], nx = x + dx, nz = z + dz, n = get(nx, y, nz);
      if (!BLOCKS[n].benchJoin || dropOf(get, nx, y, nz) !== drop) return false;
      if (BLOCKS[n].benchDir === d) return true;
      const nd = BLOCKS[n].benchDir, [bx, bz] = DIR_XZ[(nd + 2) % 4];
      return nx + bx === x && nz + bz === z && cornerSide(get, nx, y, nz, nd, drop) === d;
    };
    const c = cornerSide(get, x, y, z, d, drop);
    if (c === (d + 3) % 4) return benchCornerFor(d, false, joins(r + 3));
    if (c === (d + 1) % 4) return benchCornerFor(d, true, joins(r + 1));
    return benchFor(d, joins(r + 3), joins(r + 1));
  };
  PARK11.benchAt = benchAt;
  // Papelera: base, cuatro paredes y un borde.
  const binRef = [[4.5, 0, 4.5, 11.5, 1, 11.5], [4.5, 1, 4.5, 11.5, 11, 5.5], [4.5, 1, 10.5, 11.5, 11, 11.5], [4.5, 1, 5.5, 5.5, 11, 10.5], [10.5, 1, 5.5, 11.5, 11, 10.5],
    [4, 11, 4, 12, 12, 5], [4, 11, 11, 12, 12, 12], [4, 11, 5, 5, 12, 11], [11, 11, 5, 12, 12, 11], [5.5, 1, 5.5, 10.5, 1.5, 10.5]];
  // Fuente de parque: basa, columna, pila con agua y caño.
  // El chorro de la fuente: un hilo que sube del caño (de 13,5 a 15,5) y cuatro chorritos que salen de arriba y caen al agua
  // (a 11,25), uno por lado. Agua algo más clara que la de la pila.
  // Agua que corre: franjas de brillo cada 8 píxeles que avanzan 1 en cada uno de los 8 fotogramas (el chorro va deprisa:
  // anim 'fast', 12 por segundo): hacia arriba en el chorro que sube, hacia abajo en los que caen. Los bordes, algo más
  // oscuros (redondea el chorro).
  const jetTile = (up) => newTile((a, t, k) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const band = (((y + (up ? 1 : -1) * k) % 8) + 8) % 8;
      let c = band < 2 ? [214, 236, 252] : band < 3 ? [182, 214, 242] : [140, 188, 232];
      if (x < 3 || x > 12) c = c.map((v) => v * 0.88);
      a.px(t, x, y, c);
    }
  }, 8);
  const tJetUp = jetTile(true), tJetDown = jetTile(false);
  PARK11.tex = { water: tWater, jetUp: tJetUp, jetDown: tJetDown };   // (las usan también las fuentes adosadas)
  const jetBoxes = [[7.6, 13.5, 7.6, 8.4, 15.5, 8.4],
    [8.4, 15, 7.6, 9.6, 15.5, 8.4], [9.6, 11.25, 7.6, 10.2, 15.5, 8.4], [6.4, 15, 7.6, 7.6, 15.5, 8.4], [5.8, 11.25, 7.6, 6.4, 15.5, 8.4],
    [7.6, 15, 8.4, 8.4, 15.5, 9.6], [7.6, 11.25, 9.6, 8.4, 15.5, 10.2], [7.6, 15, 6.4, 8.4, 15.5, 7.6], [7.6, 11.25, 5.8, 8.4, 15.5, 6.4]]
    // Cada pieza, con su casilla estirada sobre ella (desde su esquina: s multiplica lo que avanza), para que se vean las
    // franjas (sin estirar, una pieza tan fina enseñaría dos o tres píxeles); y animada (anim: solo estas piezas).
    .map((b, i) => {
      const s = Math.min(4, 0.95 / (Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 16));
      return Object.assign(box(b, [b[0], b[1], b[2]]), { t: i === 0 ? tJetUp : tJetDown, jet: true, anim: 'fast', s: [s, s, s] });
    });
  // Dónde caen los cuatro chorritos (en dieciseisavos): ahí salpica.
  const splash = [[9.9, 8], [6.1, 8], [8, 9.9], [8, 6.1]].map(([x, z]) => [x / 16, z / 16]);
  const fountainRef = [[4, 0, 4, 12, 1.5, 12], [6.5, 1.5, 6.5, 9.5, 9, 9.5], [3.5, 9, 3.5, 12.5, 10, 12.5],
    [3.5, 10, 3.5, 12.5, 12, 4.5], [3.5, 10, 11.5, 12.5, 12, 12.5], [3.5, 10, 4.5, 4.5, 12, 11.5], [11.5, 10, 4.5, 12.5, 12, 11.5], [7.5, 11.25, 7.5, 8.5, 13.5, 8.5]];
  // Jardinera: cuatro patas, cajón, borde, tierra y arbusto.
  const planterRef = [[3, 0, 3, 4.5, 2, 4.5], [11.5, 0, 3, 13, 2, 4.5], [3, 0, 11.5, 4.5, 2, 13], [11.5, 0, 11.5, 13, 2, 13], [3, 2, 3, 13, 9, 13],
    [2.5, 9, 2.5, 13.5, 10, 3.5], [2.5, 9, 12.5, 13.5, 10, 13.5], [2.5, 9, 3.5, 3.5, 10, 12.5], [12.5, 9, 3.5, 13.5, 10, 12.5]];
  const one = (name, t, boxes, opts) => {
    const id = newIds(1);
    defBlock(id, name, t, Object.assign({ shape: 'boxes', boxes, itemBoxes: boxes, opaque: false, blocksLight: false, cullSelf: false, sound: 'metal' }, opts || {}));
    return id;
  };
  // Banco, papelera, fuente y jardinera de un color (m / f: su nombre en masculino / femenino).
  PARK11.make = (m, f, t) => {
    const bench = newIds(4);
    for (let st = 0; st < 4; st++) {
      defBlock(bench + st, 'Banco de parque ' + m, t, {
        shape: 'boxes', boxes: benchAt(st), opaque: false, blocksLight: false, cullSelf: false, sound: 'metal', item: bench,
        // Se une con los de los lados (ver benchShape).
        benchJoin: true, benchDir: st, shapeFn: (get, x, y, z, id) => benchShape(get, x, y, z, id),
        // El respaldo, al otro lado de quien lo pone (se sienta mirando hacia él).
        place: (c) => bench + dirFromLook(c.look.x, c.look.z),
        rotate: (id) => bench + ((id - bench + 1) % 4),
      });
    }
    BLOCKS[bench].itemBoxes = benchAt(0);
    PARK11.benches.push(bench);
    PARK11.bins.push(one('Papelera ' + f, t, binRef.map((b) => box(b))));
    // El chorrito: sale del caño (a 13,5 de 16), sube poco y cae en la pila.
    // El chorro, dibujado (siempre a la vista; con gotas sueltas iba a saltos y parecían burbujas): sube del caño y se
    // abre en cuatro chorritos que caen a la pila, con el agua corriendo (textura animada). Sus cajas llevan «jet»: la
    // fuente apagada no las tiene. El emisor no echa gotas (jetDrops: 0): salpica un poco donde caen los chorritos.
    PARK11.fountains.push(one('Fuente de parque ' + f, t, fountainRef.map((b) => box(b)).concat([Object.assign(box([4.5, 10, 4.5, 11.5, 11.25, 11.5]), { t: tWater })], jetBoxes),
      { emitter: 'fountain', jetDrops: 0, splash, splashY: 11.25 / 16 }));
    PARK11.planters.push(one('Jardinera ' + f, t, planterRef.map((b) => box(b)).concat([Object.assign(box([3.5, 9, 3.5, 12.5, 9.5, 12.5]), { t: tDirt }), Object.assign(box([4, 9.5, 4, 12, 14.5, 12]), { t: tBush })])));
    const n = PARK11.benches.length - 1;
    return { bench, bin: PARK11.bins[n], fountain: PARK11.fountains[n], planter: PARK11.planters[n] };
  };
  for (const [m, f, t] of colors) PARK11.make(m, f, t);
  const all = [...PARK11.benches, ...PARK11.bins, ...PARK11.fountains, ...PARK11.planters];
  const city = INVENTORY_TABS.find((x) => x.name === 'Ciudad');
  if (city && city.groups) { city.groups.push({ name: 'Mobiliario de parque', items: all }); city.items.push(...all); }
  TOUGHNESS.splice(1, 0, [6, 'metal', /^banco de parque|^banco individual de parque|^papelera |^fuente de parque|^jardinera (de fundicion|blanca|dorada|verde|negra)/]);
}

// ---------- Fuentes que se encienden y se apagan ----------
// Clic derecho en un surtidor de fuente o en una fuente de parque la apaga (sin chorro, ni gotas, ni ruido de agua) o la
// vuelve a encender. Cada una tiene su versión apagada (al romperla da la encendida). Van al final: sus números son los
// últimos.
const FOUNTAINS11 = [];
{
  // La versión apagada de una fuente (la usan también las de los colores que van al final).
  FOUNTAINS11.makeOff = (on) => {
    const d = BLOCKS[on], off = newIds(1);
    const dry = d.boxes.filter((bx) => !bx.jet);   // apagada, sin el chorro dibujado (las de parque lo tienen)
    defBlock(off, d.name, 0, { shape: 'boxes', boxes: dry, itemBoxes: (d.itemBoxes || d.boxes).filter((bx) => !bx.jet), opaque: false, blocksLight: false, cullSelf: false, sound: d.sound, item: on, interact: 'switch', switchTo: on });
    BLOCKS[off].tex = d.tex.slice();
    Object.assign(d, { interact: 'switch', switchTo: off });
    FOUNTAINS11.push([on, off]);
    return off;
  };
  for (const on of [FOUNT8.jet, FOUNT8.jetTall, ...PARK11.fountains]) FOUNTAINS11.makeOff(on);
}

// ---------- Barandillas: de escalera y recta ----------
// Para subir agarrado: pasamanos moldurado, friso con bolitas, barrotes con collarín (en la recta, sobre un zócalo; en la de
// escalera, dos por peldaño) y un pilar con bola donde arranca y donde acaba. El pasamanos de la de escalera nunca va más
// alto que el de la recta: empalma con ella a la misma altura en los dos rellanos.
// - De escalera: encima de una escalera pero pegada a uno de sus bordes (la verja de escalera va por el centro y tapa el
//   paso): deja libres 13 de 16 de ancho. Sube sola hacia donde sube la escalera y se pone en el borde que da al vacío
//   (si a un lado hay pared o más escalera y al otro no); clic derecho la pasa al otro borde. Estado: hacia dónde sube
//   (0-3) + 4 si está cambiada de borde.
// - Recta (para los rellanos y los tramos llanos): en el borde del bloque hacia el que mirabas al ponerla. Estado: ese
//   borde (0-3). Si la de al lado, hacia dentro, va en un borde perpendicular, hace esquina con ella: una curva que une
//   los dos bordes (así se rodea un rellano o un balcón); también, con una recta en la mano, haciendo clic en otra
  //   mirando hacia un borde perpendicular al suyo (y otra vez, mirando a otro borde libre: U, con dos curvas; y cerrada).
  //   Clic derecho en una de esas: cambia las curvas por un pilar en cada esquina, y al revés. Y en las esquinas hacia dentro (rellano en L: dos rectas en
//   bloques en diagonal, en bordes que se miran), las une un cuarto de vuelta, sin pilares.
// Seguidas (rectas en el mismo borde, o de escalera una tras otra) hacen un pasamanos continuo, sin pilar entre medias.
// Donde una de escalera se une a una recta del rellano queda un pilar entre las dos (el de la de escalera). En los siete
// colores.
{
  // Referencia: corre a lo largo de x, pegada al borde z- (lado 0 de DIR_XZ), centrada en z = 1,5. En la de escalera
  // sube hacia x+ (lado 1); alturas en dieciseisavos de su bloque: el peldaño bajo (x de 0 a 8) acaba en -8 y el alto
  // (de 8 a 16) en 0. La recta va sobre el suelo (0).
  // floor: el suelo de referencia. En la de escalera, la recta que une el suelo del rellano de abajo (-16 en x = 0) con
  // el del de arriba (0 en x = 16): así el pasamanos (a 14 de él) empalma a la misma altura con el de las rectas de los
  // dos rellanos, y sobre cada peldaño sube de 6 a 14: nunca más alto que el de la recta. tread: donde apoyan los
  // barrotes (el peldaño; en la recta, el zócalo). low / high: pilar en el extremo x- / x+.
  const refFor = (sloped, low, high) => {
    const r = [], floor = sloped ? (u) => -16 + u : () => 0, tread = sloped ? (u) => (u < 8 ? -8 : 0) : () => 3.25;
    const x0 = low ? 2.5 : 0, x1 = high ? 13.5 : 16;   // pasamanos y travesaños, cortados contra los pilares
    // Inclinada: tramos de 1 (más suave que de 2); recta, de una pieza.
    const runs = sloped ? [...Array(16).keys()].map((i) => [i, i + 1]) : [[0, 16]];
    for (const [a, b] of runs) {
      const u0 = Math.max(a, x0), u1 = Math.min(b, x1), y = floor(a);
      if (u1 - u0 < 0.01) continue;
      // Pasamanos: cuerpo y, encima, una tapa algo más ancha. Travesaño bajo el pasamanos (cierra el friso).
      r.push([u0, y + 14, 0.6, u1, y + 15.5, 2.4], [u0, y + 15.5, 0.35, u1, y + 16.25, 2.65], [u0, y + 11, 0.95, u1, y + 12.2, 2.05]);
      // Zócalo, solo en la recta (en la de escalera los barrotes apoyan en los peldaños, como en las escaleras de verdad).
      if (!sloped) r.push([u0, 2, 0.85, u1, 3.25, 2.15]);
    }
    // Los barrotes y el friso van en el tramo de 1 donde están (bien encajados en él).
    const at0 = (c) => floor(Math.floor(c));
    for (let k = 0; k < 8; k++) {
      // Barrotes, cada 2 (dos por peldaño), de su peldaño (o del zócalo) al travesaño, con un collarín: a 4 bajo el
      // travesaño, alineados con la pendiente (en los más cortos, cerca del pie).
      const c = 2 * k + 1, top = at0(c) + 11, foot = tread(c);
      if (c - 0.7 > x0 && c + 0.7 < x1) {
        const cy = Math.max(foot + 0.6, top - 4.4);
        r.push([c - 0.4, foot, 1.1, c + 0.4, top, 1.9], [c - 0.7, cy, 0.8, c + 0.7, cy + 0.8, 2.2]);
      }
      // Friso: entre el travesaño y el pasamanos, un balaustre corto con una bolita en medio, entre barrote y barrote.
      const d = 2 * k + 2, yd = at0(d);
      if (d - 0.6 > x0 && d + 0.6 < x1) r.push([d - 0.3, yd + 12.2, 1.2, d + 0.3, yd + 14, 1.8], [d - 0.6, yd + 12.6, 0.9, d + 0.6, yd + 13.6, 2.1]);
    }
    // Pilares: cuadrados, sobre su peldaño (o el suelo), hasta 1 por encima de la tapa del pasamanos, con base, moldura y
    // bola. Pegados al extremo del bloque, para que la barandilla de al lado llegue hasta ellos (donde una de escalera se
    // une a una recta, el pilar es el de la de escalera); la base y la moldura, que sobresalen 0,25, se cortan ahí.
    const post = (px, foot, top) => {
      const cut = (b) => [Math.max(0, b[0]), b[1], b[2], Math.min(16, b[3]), b[4], b[5]];
      r.push(...[[px, foot + 1, 0.25, px + 2.5, top, 2.75], [px - 0.25, foot, 0, px + 2.75, foot + 1, 3],
        [px - 0.25, top, 0, px + 2.75, top + 0.75, 3], [px + 0.25, top + 0.75, 0.5, px + 2.25, top + 1.25, 2.5],
        [px + 0.5, top + 1.25, 0.75, px + 2, top + 2.75, 2.25]].map(cut));
    };
    if (low) post(0, tread(0) === 3.25 ? 0 : tread(0), floor(2.5) + 17);
    if (high) post(13.5, 0, floor(16) + 17);
    return r;
  };
  // Las cajas que salen del bloque (por abajo, por arriba o, las curvas que asoman al bloque de al lado, por un lado) se
  // parten por bloques de 16, cada trozo con su textura corrida a su sitio (si no, se leería la casilla vecina del atlas).
  const bands = (b) => {
    const parts = (a0, a1) => { const o = []; for (let k = Math.floor(a0 / 16); k * 16 < a1; k++) { const s0 = Math.max(a0, k * 16), s1 = Math.min(a1, k * 16 + 16); if (s1 - s0 >= 0.01) o.push([k, s0, s1]); } return o; };
    const out = [];
    for (const [kx, x0, x1] of parts(b[0], b[3])) for (const [ky, y0, y1] of parts(b[1], b[4])) for (const [kz, z0, z1] of parts(b[2], b[5])) {
      const q = [x0, y0, z0, x1, y1, z1];
      out.push(kx || ky || kz ? box(q, [kx * 16, ky * 16, kz * 16]) : box(q));
    }
    return out;
  };
  const cache = new Map();
  // r: giro (de la referencia a su sitio); right: pegada al borde z+ de la referencia (si no, al z-).
  // knuckle: en el extremo x+, la curva de una esquina hacia dentro (ver knuckleRef).
  const at = (sloped, r, right, collide, low = true, high = true, knuckle = false) => {
    const key = [+sloped, r, +right, +!!collide, +low, +high, +knuckle].join();
    if (!cache.has(key)) {
      const mirror = (b) => (right ? [b[0], b[1], 16 - b[5], b[3], b[4], 16 - b[2]] : b);
      const ref = knuckle ? refFor(sloped, low, high).concat(knuckleRef()) : refFor(sloped, low, high);
      cache.set(key, collide ? rotBoxes([mirror([0, 0, 0, 16, 16, 3])], r) : ref.map((b) => rot16(mirror(b), r)).flatMap(bands));
    }
    return cache.get(key);
  };
  // Barandilla recta que ocupa varios bordes del bloque (mask: un bit por borde, 0-3 de DIR_XZ): esquina (dos bordes
  // seguidos), U (tres) o cerrada (los cuatro). Donde se tocan dos bordes, una curva de 4 de radio (en la línea de los
  // barrotes, a 1,5 de los bordes) o, con el diseño «pilar» (clic derecho), un pilar en la esquina. Cada borde se dibuja
  // como el z- de la referencia girado a su sitio (rot16 lado e): su extremo x+ da al borde e + 1 y el x- al e + 3.
  const R = 4, cx = 16 - 1.5 - R, cz = 1.5 + R;   // centro de la curva entre los bordes z- y x+: (10,5, 5,5)
  // Las piezas que siguen el borde, con su ancho y altura: [y0, y1, medio ancho] (centradas en z = 1,5).
  const RAILS = [[14, 15.5, 0.9], [15.5, 16.25, 1.15], [11, 12.2, 0.55], [2, 3.25, 0.65]];
  // Tramo recto del borde z-, de u0 a u1: como el de la recta.
  const leg = (u0, u1) => {
    const out = [];
    for (const [y0, y1, w] of RAILS) out.push([u0, y0, 1.5 - w, u1, y1, 1.5 + w]);
    for (let c = 1; c < 16; c += 2) if (c - 0.7 > u0 && c + 0.7 < u1) out.push([c - 0.4, 3.25, 1.1, c + 0.4, 11, 1.9], [c - 0.7, 6.6, 0.8, c + 0.7, 7.4, 2.2]);
    for (let d = 2; d < 16; d += 2) if (d - 0.6 > u0 && d + 0.6 <= u1 + 0.6) out.push([d - 0.3, 12.2, 1.2, d + 0.3, 14, 1.8], [d - 0.6, 12.6, 0.9, d + 0.6, 13.6, 2.1]);
    return out;
  };
  // La curva entre el borde z- y el x+: cada pieza, en tiras de 0,5 a lo largo de x (sin montarse unas en otras: las
  // caras de dos cajas en el mismo plano, pintadas distinto, parpadearían); dos barrotes (a 22,5 y 67,5 grados) y un
  // balaustre del friso en medio.
  const arc = () => {
    const r = [];
    for (const [y0, y1, w] of RAILS) {
      const Ro = R + w, Ri = R - w;
      for (let a = 0; a < Ro - 1e-6; a += 0.5) {
        const b = Math.min(a + 0.5, Ro), z0 = cz - Math.sqrt(Ro * Ro - a * a), z1 = b < Ri ? cz - Math.sqrt(Ri * Ri - b * b) : cz;
        if (z1 - z0 > 0.01) r.push([cx + a, y0, z0, cx + b, y1, z1]);
      }
    }
    const on = (deg) => { const t = (deg * Math.PI) / 180; return [cx + R * Math.sin(t), cz - R * Math.cos(t)]; };
    for (const deg of [22.5, 67.5]) { const [px, pz] = on(deg); r.push([px - 0.4, 3.25, pz - 0.4, px + 0.4, 11, pz + 0.4], [px - 0.7, 6.6, pz - 0.7, px + 0.7, 7.4, pz + 0.7]); }
    { const [px, pz] = on(45); r.push([px - 0.3, 12.2, pz - 0.3, px + 0.3, 14, pz + 0.3], [px - 0.6, 12.6, pz - 0.6, px + 0.6, 13.6, pz + 0.6]); }
    return r;
  };
  // Pilar en el borde z- (como los de la recta), pegado al extremo del bloque: base y moldura se cortan ahí.
  const postAt = (px) => [[px, 1, 0.25, px + 2.5, 17, 2.75], [px - 0.25, 0, 0, px + 2.75, 1, 3], [px - 0.25, 17, 0, px + 2.75, 17.75, 3],
    [px + 0.25, 17.75, 0.5, px + 2.25, 18.25, 2.5], [px + 0.5, 18.25, 0.75, px + 2, 19.75, 2.25]].map((b) => [Math.max(0, b[0]), b[1], b[2], Math.min(16, b[3]), b[4], b[5]]);
  // Lo que hace cada extremo suelto (sin otro borde del bloque al lado), según lo que haya alrededor (ver endMode):
  //   'go'  sigue otra barandilla (o una esquina hacia dentro que dibuja la otra): el tramo llega al final, sin pilar;
  //   'post' nada: pilar;
  //   'out' codo: la de al lado va por el borde que comparten los dos bloques; desde aquí se dibuja la curva (de 4 de
  //         radio, la de las esquinas corrida 3: llega a la línea de esa otra, 1,5 dentro de su bloque);
  //   'in'  la otra mitad del codo: el tramo se acorta hasta donde acaba la curva;
  //   'knuckle' esquina hacia dentro (la otra, en el bloque en diagonal): desde aquí se dibuja su cuarto de vuelta.
  // Con una P al final ('outP', 'inP', 'knuckleP'), la unión lleva pilar en vez de curva (si cualquiera de las dos está
  // en el diseño de pilar): un pilar cuadrado en el rincón del bloque de al lado, donde se cruzan las dos líneas, que
  // dibuja la misma que dibujaría la curva; los tramos llegan hasta él.
  // ends: [modo del extremo x-, modo del x+] de cada borde (null: todos sueltos, con pilar).
  const shiftX = (bs, d) => bs.map((b) => [b[0] + d, b[1], b[2], b[3] + d, b[4], b[5]]);
  const mirrorX = (bs) => bs.map((b) => [16 - b[3], b[1], b[2], 16 - b[0], b[4], b[5]]);
  const LOW = { post: 2.5, go: 0, out: 2.5, in: 16 - cx, knuckle: 0, outP: 0, inP: 2.5, knuckleP: 0 };
  const HIGH = { post: 13.5, go: 16, out: 13.5, in: cx, knuckle: 16, outP: 16, inP: 13.5, knuckleP: 16 };
  // El pilar del rincón del bloque de al lado (x+, en su esquina z-): cuadrado de 2,5, con base, moldura y bola.
  const cornerPost = () => [[16, 1, 0, 18.5, 17, 2.5], [16, 0, 0, 18.75, 1, 2.75], [16, 17, 0, 18.75, 17.75, 2.75],
    [16.25, 17.75, 0.25, 18.25, 18.25, 2.25], [16.5, 18.25, 0.5, 18, 19.75, 2]];
  const refMask = (mask, curved, ends) => {
    const has = (e) => !!(mask & (1 << (e % 4))), r = [];
    for (let e = 0; e < 4; e++) {
      if (!has(e)) continue;
      const lowC = has(e + 3), highC = has(e + 1), [lm, hm] = ends ? ends[e] : ['post', 'post'];
      // (Con pilar en la esquina, el borde que sale de ella empieza en la cara del pilar, 2,75: si no, la tapa de su pasamanos,
      // más ancha, se montaría un poco sobre la del otro.)
      const u0 = lowC ? (curved ? 16 - cx : 2.75) : LOW[lm], u1 = highC ? (curved ? cx : 13.5) : HIGH[hm];
      const part = leg(u0, u1);
      // Con el diseño de pilar, el de la esquina lo pone el borde que llega a ella por su extremo x+.
      if (highC) part.push(...(curved ? arc() : postAt(13.5)));
      else if (hm === 'post') part.push(...postAt(13.5));
      else if (hm === 'out') part.push(...shiftX(arc(), 3));
      else if (hm === 'knuckle') part.push(...knuckleRef());
      else if (hm === 'outP' || hm === 'knuckleP') part.push(...cornerPost());
      if (!lowC && lm === 'post') part.push(...postAt(0));
      else if (!lowC && lm === 'out') part.push(...mirrorX(shiftX(arc(), 3)));
      else if (!lowC && lm === 'outP') part.push(...mirrorX(cornerPost()));
      r.push(...part.map((b) => rot16(b, e)));
    }
    return r;
  };
  const maskAt = (mask, curved, collide, ends) => {
    const key = 'm' + mask + +curved + +!!collide + ',' + (collide || !ends ? '' : ends.map((x) => x ? x.join('.') : '').join('/'));
    if (!cache.has(key)) {
      const edges = [0, 1, 2, 3].filter((e) => mask & (1 << e));
      cache.set(key, collide ? edges.flatMap((e) => rotBoxes([[0, 0, 0, 16, 16, 3]], e)) : refMask(mask, curved, ends || null).flatMap(bands));
    }
    return cache.get(key);
  };
  const bit2 = (r) => (1 << r) | (1 << ((r + 1) % 4));
  // Esquina hacia dentro (rellano en L): esta recta va en el borde z- y, en diagonal (adelante en x+ y fuera en z-), otra
  // va en el borde x- de su bloque; las dos acaban en el rincón del bloque de al lado (x+), donde se cruzarían sus
  // líneas. Las une un cuarto de vuelta alrededor de la esquina del suelo (radio 1,5: la línea de los barrotes), en ese
  // rincón. Se dibuja desde esta (la otra, en su extremo, solo deja de poner pilar).
  const knuckleRef = () => {
    const r = [];
    for (const [y0, y1, w] of RAILS) {
      const Ro = 1.5 + w, Ri = 1.5 - w;
      for (let a = 0; a < Ro - 1e-6; a += 0.5) {
        const b = Math.min(a + 0.5, Ro), z0 = b < Ri ? Math.sqrt(Ri * Ri - b * b) : 0, z1 = Math.sqrt(Ro * Ro - a * a);
        if (z1 - z0 > 0.01) r.push([16 + a, y0, z0, 16 + b, y1, z1]);
      }
    }
    return r;
  };
  // Bordes que ocupa una barandilla recta: el suyo y, si hace esquina, el otro. Hace esquina cuando en el bloque de dentro
  // (al otro lado del suyo) hay otra recta en un borde perpendicular: ese borde sigue hasta aquí y lo une con una curva.
  const flatFace = (n) => (BLOCKS[n].railFace !== undefined ? BLOCKS[n].railFace : -1);
  const cornerOf = (get, x, y, z, face) => {
    const [ix, iz] = DIR_XZ[(face + 2) % 4], n = get(x + ix, y, z + iz), d = BLOCKS[n];
    if (d.railKind !== 'flat') return -1;
    const g = d.railMask !== undefined ? [0, 1, 2, 3].filter((e) => d.railMask & (1 << e)) : [flatFace(n)];
    return g.includes((face + 1) % 4) ? face : g.includes((face + 3) % 4) ? (face + 3) % 4 : -1;   // giro de la esquina (bordes r y r+1)
  };
  const facesOf = (get, x, y, z) => {
    const n = get(x, y, z);
    if (BLOCKS[n].railKind !== 'flat') return [];
    if (BLOCKS[n].railMask !== undefined) return [0, 1, 2, 3].filter((e) => BLOCKS[n].railMask & (1 << e));
    const f = flatFace(n), r = cornerOf(get, x, y, z, f);
    return r < 0 ? [f] : [r, (r + 1) % 4];
  };
  // Al convertir en esquina una recta del borde f (clic mirando hacia el borde perpendicular g): de las dos esquinas
  // posibles (f con f + 1, o f + 3 con f), la que sigue a las rectas que ya hay al lado; si las dos por igual, la de g.
  // (El tramo del borde f sigue hacia el lado contrario a la curva; el del otro borde, hacia dentro: lado f + 2.)
  // Devuelve el giro r de la esquina (bordes r y r + 1).
  SPEAR10.cornerFor = (get, x, y, z, f, g) => {
    const cont = (side, edge) => { const [dx, dz] = DIR_XZ[side % 4]; return facesOf(get, x + dx, y, z + dz).includes(edge % 4) ? 1 : 0; };
    const a = cont(f + 3, f) + cont(f + 2, f + 1), b = cont(f + 1, f) + cont(f + 2, f + 3);   // a: r = f; b: r = f + 3
    if (a !== b) return a > b ? f : (f + 3) % 4;
    return g === (f + 1) % 4 ? f : (f + 3) % 4;
  };
  // Qué hace el extremo del borde e que da al lado s (s = e + 1 o e + 3) cuando no hay otro borde del bloque ahí (ver
  // refMask): mira el bloque de ese lado (N1), el de al otro lado del borde (N2) y el de en diagonal (N3).
  // Lo que baja una barandilla recta (sobre una losa de abajo, 8): lo mide el apartado de lo que se apoya en el suelo
  // (SETTLE, al final), que es quien la baja.
  const dropAt = (get, x, y, z) => (SPEAR10.dropAt ? SPEAR10.dropAt(get, x, y, z) : 0);
  // mine: esta está en el diseño de pilar. La unión con otra lleva pilar si cualquiera de las dos lo está. Solo se une
  // con las que van a su misma altura (una sobre losa y otra sobre bloque entero: cada una, su pilar en el escalón).
  const endMode = (get, x, y, z, e, s, mine) => {
    const [sx, sz] = DIR_XZ[s], [ex, ez] = DIR_XZ[e], drop = dropAt(get, x, y, z);
    const P = (n) => (mine || BLOCKS[n].railStyle === 'post' ? 'P' : '');
    const level = (ax, az) => dropAt(get, ax, y, az) === drop;
    const n1 = get(x + sx, y, z + sz), d1 = BLOCKS[n1];
    if (d1.railKind === 'flat') {
      if (level(x + sx, z + sz)) {
        const f1 = facesOf(get, x + sx, y, z + sz);
        if (f1.includes(e)) return 'go';                        // sigue por el mismo borde
        if (f1.includes((s + 2) % 4)) return 'out' + P(n1);     // la de al lado va por el borde que compartimos: codo
      }
    } else if (!drop && (d1.railKind === 'stair' || BLOCKS[get(x + sx, y + 1, z + sz)].railKind === 'stair')) return 'go';
    const n2 = get(x + ex, y, z + ez);
    if (BLOCKS[n2].railKind === 'flat' && level(x + ex, z + ez) && facesOf(get, x + ex, y, z + ez).includes(s)) return 'in' + P(n2);   // la de al otro lado de este borde hace el codo
    // Esquina hacia dentro: la dibuja la que la tiene en su extremo x+ (lado e + 1); la otra solo sigue, sin pilar.
    const n3 = get(x + sx + ex, y, z + sz + ez);
    if (BLOCKS[n3].railKind === 'flat' && level(x + sx + ex, z + sz + ez) && facesOf(get, x + sx + ex, y, z + sz + ez).includes((s + 2) % 4)) return s === (e + 1) % 4 ? 'knuckle' + P(n3) : 'go';
    return 'post';
  };
  // Forma de una barandilla recta (de uno o varios bordes: mask) con su diseño de esquinas (curved).
  const flatShape = (get, x, y, z, mask, curved, collide) => {
    if (collide) return maskAt(mask, curved, true);
    const ends = [0, 1, 2, 3].map((e) => (mask & (1 << e) ? [endMode(get, x, y, z, e, (e + 3) % 4, !curved), endMode(get, x, y, z, e, (e + 1) % 4, !curved)] : null));
    return maskAt(mask, curved, false, ends);
  };
  // Las de varios bordes (railMask) con su diseño (railStyle: 'curve' o 'post').
  SPEAR10.railMaskFn = (get, x, y, z, id, collide) => flatShape(get, x, y, z, BLOCKS[id].railMask, BLOCKS[id].railStyle !== 'post', collide);
  SPEAR10.railMaskAt = maskAt;
  const railAt = (get, x, y, z) => BLOCKS[get(x, y, z)].railKind;
  // ¿Hay pared (o más escalera) a ese lado, a la altura del peldaño o de la barandilla? (Solo a esas dos alturas: el
  // suelo de debajo del peldaño no cuenta. Si contara, en el primer tramo de una escalera, puesta sobre el suelo, los dos
  // lados saldrían cerrados y la barandilla iría siempre a la izquierda, aunque la derecha diera al vacío.)
  const closed = (get, x, y, z) => !!BLOCKS[get(x, y, z)].solid;
  const T = SPEAR10.tex, C = SPEAR10.colors;
  const colors = [['de hierro', T.iron], ['oxidada', T.rust], ['de fundición', T.cast], ['blanca', T.white], ['dorada', T.gold], ['verde', C.green.tex], ['negra', C.black.tex]];
  SPEAR10.stairRailings = []; SPEAR10.railings = [];
  // Cada pieza de un color (f: su nombre en femenino); las usan también los colores que van al final.
  SPEAR10.makeStairRailing = (f, t) => {
    const base = newIds(8);
    for (let st = 0; st < 8; st++) {
      defBlock(base + st, 'Barandilla de escalera ' + f, t, {
        shape: 'boxes', boxes: at(true, ((st & 3) + 3) % 4, false, false), opaque: false, blocksLight: false, cullSelf: false, sound: 'metal',
        item: base, stairRailing: true, railKind: 'stair', interact: 'switch', switchTo: base + (st ^ 4),
        place: (c) => base + dirFromLook(c.look.x, c.look.z),
        rotate: (id) => base + ((id - base) & 4) + (((id - base) & 3) + 1) % 4,
        shapeFn: (get, x, y, z, id, collide) => {
          const under = get(x, y - 1, z);
          let dir = (id - base) & 3;
          if (BLOCKS[under].stair) { const si = stairInfo(under); if (!si.upside) dir = si.facing; }
          // Izquierda y derecha según se sube: con la referencia (sube hacia x+), la izquierda es z- (lado 0).
          const L = DIR_XZ[(dir + 3) % 4], R = DIR_XZ[(dir + 1) % 4];
          const left = closed(get, x + L[0], y - 1, z + L[1]) || closed(get, x + L[0], y, z + L[1]);
          const right = closed(get, x + R[0], y - 1, z + R[1]) || closed(get, x + R[0], y, z + R[1]);
          // Al lado abierto (si uno está cerrado y el otro no); si no, a la izquierda. Clic derecho, al otro.
          let onRight = left && !right;
          if ((id - base) & 4) onRight = !onRight;
          // Pilar en cada extremo donde no sigue otra barandilla de escalera (abajo: un bloque más abajo y atrás; arriba:
          // más arriba y adelante). Donde se une a una recta del rellano también lo lleva: queda uno entre las dos (la
          // recta no pone el suyo en ese extremo).
          const [dx, dz] = DIR_XZ[dir];
          const low = railAt(get, x - dx, y - 1, z - dz) !== 'stair', high = railAt(get, x + dx, y + 1, z + dz) !== 'stair';
          return at(true, (dir + 3) % 4, onRight, collide, low, high);
        },
      });
    }
    BLOCKS[base].itemBoxes = at(true, 0, false, false);
    SPEAR10.stairRailings.push(base);
    return base;
  };
  for (const [f, t] of colors) SPEAR10.makeStairRailing(f, t);
  SPEAR10.makeFlatRailing = (f, t) => {
    const base = newIds(4);
    for (let st = 0; st < 4; st++) {
      defBlock(base + st, 'Barandilla recta ' + f, t, {
        shape: 'boxes', boxes: at(false, st, false, false), opaque: false, blocksLight: false, cullSelf: false, sound: 'metal',
        item: base, railKind: 'flat', railFace: st,
        place: (c) => base + dirFromLook(c.look.x, c.look.z),
        rotate: (id) => base + ((id - base + 1) % 4),
        // Su borde o, si hace esquina sola (la de dentro va por un borde perpendicular), los dos, con curva. Cada extremo,
        // según lo que haya al lado (ver endMode).
        shapeFn: (get, x, y, z, id, collide) => {
          const face = BLOCKS[id].railFace, r = cornerOf(get, x, y, z, face);
          return flatShape(get, x, y, z, r >= 0 ? bit2(r) : 1 << face, BLOCKS[id].railStyle !== 'post', collide);
        },
      });
    }
    BLOCKS[base].itemBoxes = at(false, 0, false, false);
    SPEAR10.railings.push(base);
    return base;
  };
  for (const [f, t] of colors) SPEAR10.makeFlatRailing(f, t);
  // Esquinas hacia fuera puestas a mano: con una recta en la mano, clic en otra igual mirando hacia un borde perpendicular
  // al suyo, y pasa a ocupar los dos, unidos por la curva (game.js). Estado: giro r de la esquina (bordes r y r + 1). Al
  // romperla da una recta.
  SPEAR10.railCorners = [];
  // item: la recta de su color (la que da al romperla).
  SPEAR10.makeRailCorner = (f, t, item) => {
    const base = newIds(4);
    for (let st = 0; st < 4; st++) {
      defBlock(base + st, 'Barandilla recta ' + f, t, {
        shape: 'boxes', boxes: maskAt(bit2(st), true, false), opaque: false, blocksLight: false, cullSelf: false, sound: 'metal',
        item, railKind: 'flat', railCorner: st, railMask: bit2(st), railStyle: 'curve',
        rotate: (id) => base + ((id - base + 1) % 4),
        shapeFn: SPEAR10.railMaskFn,
      });
    }
    BLOCKS[item].railCornerBase = base;
    SPEAR10.railCorners.push(base);
    return base;
  };
  colors.forEach(([f, t], i) => SPEAR10.makeRailCorner(f, t, SPEAR10.railings[i]));
  const tab = INVENTORY_TABS.find((x) => x.name === 'Formas'), g = tab && tab.groups && tab.groups.find((x) => x.name === 'Vallas y barrotes');
  if (g) { g.items.push(...SPEAR10.railings, ...SPEAR10.stairRailings); tab.items.push(...SPEAR10.railings, ...SPEAR10.stairRailings); }
  TOUGHNESS.splice(1, 0, [6, 'metal', /^barandilla (recta|de escalera)/]);
}

// ---------- Rojo cobrizo ----------
// Un color más para todo lo de la herrería que va en colores: verja de lanzas, puerta de verja alta y baja, poste de
// verja, verja de escalera, barandillas (recta, de escalera y esquina), farol (de pie y colgado), brazo, curva y barra de
// farola, y el mobiliario de parque (banco, papelera, fuente y jardinera). Van al final: sus números son los últimos.
{
  // Hierro pintado de rojo cobrizo: rojo tostado, algo más claro arriba, con brillos cobrizos y alguna mota gastada.
  const tRed = newTile((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let c = a.vary(a.sh([150, 62, 40], 1.1 - y * 0.014), 0.05);
      if ((x * 5 + y * 3) % 17 === 0) c = a.sh([196, 112, 70], 1.0 - y * 0.01);   // brillo cobrizo
      else if (a.rand() < 0.03) c = a.sh([150, 62, 40], 0.72);                       // gastado
      a.px(t, x, y, c);
    }
  });
  const S = SPEAR10, W = IRONWORK10;
  const fence = S.makeFence('Verja de lanzas roja', tRed), door = S.makeDoor('Puerta de verja roja', tRed), low = S.makeLowGate('Puerta baja de verja roja', tRed);
  const post = W.makePost('rojo', tRed), lamp = W.makeLamp('rojo', tRed), hang = W.makeHanging(lamp);
  const arm = W.makeArm('rojo', tRed), curve = W.makeCurve('roja', tRed), bar = W.makeBar('roja', tRed);
  const stairFence = S.makeStairFence('roja', tRed), stairRailing = S.makeStairRailing('roja', tRed);
  const railing = S.makeFlatRailing('roja', tRed), railCorner = S.makeRailCorner('roja', tRed, railing);
  const park = PARK11.make('rojo', 'roja', tRed);
  FOUNTAINS11.makeOff(park.fountain);
  S.colors.red = { fence, door, low, post, lamp, hang, arm, curve, bar, stairFence, stairRailing, railing, railCorner, tex: tRed, park };
  S.tex.red = tRed;
  const put = (tab, name, ids) => {
    const t = INVENTORY_TABS.find((x) => x.name === tab), g = t && t.groups && t.groups.find((x) => x.name === name);
    if (g) { g.items.push(...ids); t.items.push(...ids); }
  };
  // (El orden del menú, justo debajo, pone cada pieza junto a las de los demás colores.)
  put('Formas', 'Vallas y barrotes', [fence, post, stairFence, railing, stairRailing]);
  put('Puertas y ventanas', 'Puertas', [door, low]);
  put('Luces', 'Lámparas y faroles', [lamp, arm, curve, bar]);
  put('Ciudad', 'Mobiliario de parque', [park.bench, park.bin, park.fountain, park.planter]);
  TOUGHNESS.splice(1, 0, [6, 'metal', /^farol rojo|^banco de parque rojo|^papelera roja|^fuente de parque roja|^jardinera roja/]);
}

// ---------- Barandilla recta: dos y cuatro curvas, y esquinas con pilar ----------
// Con una recta en la mano, clic en una esquina mirando hacia un borde libre: lo añade (U, con dos curvas; y otra vez,
// cerrada, con cuatro). Y en una recta mirando al borde de enfrente: las dos (un paso de un bloque de ancho), que con otro
// clic hacia un extremo se cierran en U. Clic derecho en una esquina, U o cerrada: cambia entre las curvas y un pilar en cada esquina.
// Al romperlas dan una recta. Van al final: sus números son los últimos.
{
  const rot = (m) => ((m << 1) | (m >> 3)) & 15;   // la misma máscara girada un lado
  SPEAR10.railings.forEach((flat) => {
    const name = BLOCKS[flat].name, t = BLOCKS[flat].tex[0], cb = BLOCKS[flat].railCornerBase;
    const ids = { curve: {}, post: {} };
    for (let r = 0; r < 4; r++) ids.curve[(1 << r) | (1 << ((r + 1) % 4))] = cb + r;
    const base = newIds(16);
    let k = 0;
    const add = (mask, style) => {
      const id = base + k++;
      ids[style][mask] = id;
      defBlock(id, name, t, {
        shape: 'boxes', boxes: SPEAR10.railMaskAt(mask, style === 'curve', false, 0), opaque: false, blocksLight: false, cullSelf: false, sound: 'metal',
        item: flat, railKind: 'flat', railMask: mask, railStyle: style, shapeFn: SPEAR10.railMaskFn,
      });
    };
    for (let r = 0; r < 4; r++) add((1 << r) | (1 << ((r + 1) % 4)), 'post');   // esquinas con pilar
    for (const style of ['curve', 'post']) for (let r = 0; r < 4; r++) add((7 << r | 7 >> (4 - r)) & 15, style);   // U: r, r + 1, r + 2
    add(15, 'curve'); add(15, 'post');   // cerradas
    // Dos bordes enfrentados (un paso de un bloque de ancho, con barandilla a los dos lados): sin esquinas, un solo diseño.
    add(5, 'curve'); add(10, 'curve');
    ids.post[5] = ids.curve[5]; ids.post[10] = ids.curve[10];
    // Girar (con la herramienta) y alternar el diseño (clic derecho), en todas: también en las esquinas con curva (las de
    // dos bordes enfrentados no tienen esquinas: solo se giran).
    for (const style of ['curve', 'post']) for (const m in ids[style]) {
      const d = BLOCKS[ids[style][m]], other = style === 'curve' ? 'post' : 'curve';
      d.rotate = () => ids[style][rot(+m)];
      if (+m !== 5 && +m !== 10) Object.assign(d, { interact: 'switch', switchTo: ids[other][m] });
    }
    BLOCKS[flat].railMaskIds = ids;
  });
}

// ---------- Barandilla recta con diseño de pilar ----------
// Clic derecho en una recta: cambia su diseño entre curvas y pilares, para las esquinas que hace sola y para sus uniones
// con las de al lado (curva hacia dentro, codo): la unión lleva pilar si cualquiera de las dos está en ese diseño. Al
// romperla da la recta. Van al final: sus números son los últimos.
{
  SPEAR10.railings.forEach((flat) => {
    const name = BLOCKS[flat].name, t = BLOCKS[flat].tex[0], base = newIds(4);
    for (let st = 0; st < 4; st++) {
      defBlock(base + st, name, t, {
        shape: 'boxes', boxes: BLOCKS[flat + st].boxes, opaque: false, blocksLight: false, cullSelf: false, sound: 'metal',
        item: flat, railKind: 'flat', railFace: st, railStyle: 'post', interact: 'switch', switchTo: flat + st,
        rotate: (id) => base + ((id - base + 1) % 4), shapeFn: BLOCKS[flat].shapeFn,
      });
      Object.assign(BLOCKS[flat + st], { railStyle: 'curve', interact: 'switch', switchTo: base + st });
    }
    BLOCKS[flat].railPostBase = base;
  });
}

// ---------- Banco individual de parque ----------
// El banco de parque de siempre, que no se une con los de al lado aunque se pongan seguidos, en los seis colores. Van
// al final: sus números son los últimos.
{
  PARK11.singleBenches = [];
  for (const bench of PARK11.benches) {
    const d0 = BLOCKS[bench], color = d0.name.replace(/^Banco de parque /, ''), base = newIds(4);
    for (let st = 0; st < 4; st++) {
      defBlock(base + st, 'Banco individual de parque ' + color, d0.tex[0], {
        shape: 'boxes', boxes: PARK11.benchAt(st), opaque: false, blocksLight: false, cullSelf: false, sound: 'metal', item: base,
        benchDir: st, place: (c) => base + dirFromLook(c.look.x, c.look.z), rotate: (id) => base + ((id - base + 1) % 4),
      });
    }
    BLOCKS[base].itemBoxes = PARK11.benchAt(0);
    PARK11.singleBenches.push(base);
  }
  const city = INVENTORY_TABS.find((x) => x.name === 'Ciudad'), g = city && city.groups && city.groups.find((x) => x.name === 'Mobiliario de parque');
  if (g) { g.items.push(...PARK11.singleBenches); city.items.push(...PARK11.singleBenches); }
}

// ---------- Fuentes adosadas ----------
// La fuente pegada a una pared: placa con remate en arco, un mascarón con caño dorado que echa un chorro (con el agua
// corriendo, como el de la fuente de parque) a una pila con borde, sobre un pie; salpica donde cae. Clic en una pared:
// se adosa a ella, baja (la pila a la rodilla) si se hace clic en la mitad de abajo de la pared y alta en la de arriba;
// en el suelo, baja, con la placa hacia donde miras. Con aire debajo (clic en la pared a la altura de los ojos), colgada:
// sin pie y un cuarto de bloque más abajo. Clic derecho: se apaga y se enciende. En piedra,
// mármol, fundición, roja, verde y negra. Van al final: sus números son los últimos.
PARK11.wallFountains = [];
{
  const T = PARK11.tex, gold = SPEAR10.tex.gold, C = SPEAR10.colors;
  const byName = (n) => BLOCKS.findIndex((b) => b && b.name === n);
  const mats = [['de piedra', BLOCKS[byName('Piedra lisa')].tex[0], 'stone'], ['de mármol', BLOCKS[byName('Mármol blanco')].tex[0], 'stone'],
    ['de fundición', SPEAR10.tex.cast, 'metal'], ['roja', SPEAR10.tex.red, 'metal'], ['verde', C.green.tex, 'metal'], ['negra', C.black.tex, 'metal']];
  // Referencia: la pared, en z- (lado 0); la fuente mira a z+. En dieciseisavos. Ninguna caja se mete en otra con una cara
  // en el mismo plano (parpadearían): se tocan, sin montarse. A la altura de las de verdad: el borde de la pila, a 6,5
  // (a la rodilla); la placa, hasta 13.
  const stone = [
    [3, 0, 0, 13, 10.5, 1.5], [4, 10.5, 0, 12, 11.5, 1.5], [5.5, 11.5, 0, 10.5, 12.5, 1.5], [7, 12.5, 0, 9, 13, 1.5],   // placa, remate en arco
    [6.5, 7, 1.5, 9.5, 10, 3],                                                                        // mascarón
    [5.5, 0, 1.5, 10.5, 2, 5.5],                                                                      // pie
    [3, 2, 1.5, 13, 3, 8], [3, 3, 7, 13, 6, 8], [3, 3, 1.5, 4, 6, 7], [12, 3, 1.5, 13, 6, 7],         // pila: fondo y paredes
    [2.5, 6, 7, 13.5, 6.5, 8.5], [2.5, 6, 1.5, 4, 6.5, 7], [12, 6, 1.5, 13.5, 6.5, 7],                // su borde
  ];
  const spout = [7.5, 7.75, 3, 8.5, 8.5, 5], water = [4, 3, 1.5, 12, 5.5, 7];
  // El chorro: sale del caño y cae en curva al agua (a 5,5).
  const jet = [[7.6, 6.75, 4.6, 8.4, 8.1, 5.6], [7.65, 5.5, 5.1, 8.35, 6.75, 5.9]];
  const fall = [8, 5.5];   // dónde cae
  // La alta (clic en la mitad de arriba de la pared): la pila a 7,5 y la placa hasta 15,5.
  const HIGH = {
    stone: [[3, 0, 0, 13, 13, 1.5], [4, 13, 0, 12, 14, 1.5], [5.5, 14, 0, 10.5, 15, 1.5], [7, 15, 0, 9, 15.5, 1.5], [6.5, 9.5, 1.5, 9.5, 12.5, 3],
      [5.5, 0, 1.5, 10.5, 3, 5.5], [3, 3, 1.5, 13, 4, 8], [3, 4, 7, 13, 7, 8], [3, 4, 1.5, 4, 7, 7], [12, 4, 1.5, 13, 7, 7],
      [2.5, 7, 7, 13.5, 7.5, 8.5], [2.5, 7, 1.5, 4, 7.5, 7], [12, 7, 1.5, 13.5, 7.5, 7]],
    spout: [7.5, 10.25, 3, 8.5, 11, 5], water: [4, 4, 1.5, 12, 6.5, 7], jet: [[7.6, 9.25, 4.6, 8.4, 10.6, 5.6], [7.65, 6.5, 5.1, 8.35, 9.25, 5.9]], splashY: 6.5,
  };
  const LOW = { stone, spout, water, jet, splashY: 5.5 };
  const shapeOf = (G) => (d) => G.stone.map((b, i) => Object.assign(box(rot16(b, d)), i === 5 ? { pedestal: true } : {}))
    .concat([Object.assign(box(rot16(G.spout, d)), { t: gold }), Object.assign(box(rot16(G.water, d)), { t: T.water })])
    .concat(G.jet.map((b) => {
      const r = rot16(b, d), sc = Math.min(4, 0.95 / (Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 16));
      return Object.assign(box(r, [r[0], r[1], r[2]]), { t: T.jetDown, jet: true, anim: 'fast', s: [sc, sc, sc] });
    }));
  const shape = shapeOf(LOW);
  // Colgada en la pared (con aire debajo: clic en la pared a la altura de los ojos): sin pie y un cuarto de bloque más
  // abajo, asomando al hueco de abajo (HUNG: cuánto baja, en bloques). Lo que baja del bloque se parte en su borde, cada
  // trozo con su textura corrida a su sitio (el chorro no: lleva su propia esquina de textura).
  const HUNG = 0.25, hungCache = new WeakMap();
  const hung = (boxes) => {
    if (hungCache.has(boxes)) return hungCache.get(boxes);
    const out = [];
    for (const bx of boxes) {
      if (bx.pedestal) continue;
      const b = bx.b.map((v, i) => (i % 3 === 1 ? v - HUNG : v)), o = bx.o || [0, 0, 0];
      if (bx.jet) { out.push(Object.assign({}, bx, { b, o: [o[0], o[1] - HUNG, o[2]] })); continue; }
      if (b[1] < 0) out.push(Object.assign({}, bx, { b: [b[0], b[1], b[2], b[3], Math.min(0, b[4]), b[5]], o: [o[0], o[1] - 1, o[2]] }));
      if (b[4] > 0) out.push(Object.assign({}, bx, { b: [b[0], Math.max(0, b[1]), b[2], b[3], b[4], b[5]], o: [o[0], o[1], o[2]] }));
    }
    hungCache.set(boxes, out);
    return out;
  };
  const hangFn = (get, x, y, z, id) => (BLOCKS[get(x, y - 1, z)].solid ? BLOCKS[id].boxes : hung(BLOCKS[id].boxes));
  // Las cuatro orientaciones de una altura (G), encendidas y apagadas (clic derecho, como las demás fuentes; al romperlas
  // dan la del inventario: item).
  const make = (base, item, name, t, sound, G) => {
    const sh = shapeOf(G);
    for (let st = 0; st < 4; st++) {
      const fp = rot16([fall[0], 0, fall[1], fall[0], 0, fall[1]], st);
      defBlock(base + st, name, t, {
        shape: 'boxes', boxes: sh(st), opaque: false, blocksLight: false, cullSelf: false, sound, item,
        emitter: 'fountain', jetDrops: 0, splash: [[fp[0] / 16, fp[2] / 16]], splashY: G.splashY / 16, wallFountainHigh: G === HIGH,
        rotate: (id) => base + ((id - base + 1) % 4), shapeFn: hangFn,
      });
    }
    for (let st = 0; st < 4; st++) { const off = FOUNTAINS11.makeOff(base + st); Object.assign(BLOCKS[off], { item, shapeFn: hangFn }); }
  };
  const lows = [];
  for (const [f, t, sound] of mats) {
    const base = newIds(4);
    make(base, base, 'Fuente adosada ' + f, t, sound, LOW);
    BLOCKS[base].itemBoxes = shape(2);
    lows.push(base);
    PARK11.wallFountains.push(base);
  }
  // Las altas, después (sus números, los últimos): la misma del inventario, puesta con clic en la mitad de arriba de la pared.
  PARK11.wallFountainsHigh = [];
  mats.forEach(([f, t, sound], i) => {
    const base = newIds(4), low = lows[i];
    make(base, low, 'Fuente adosada ' + f, t, sound, HIGH);
    PARK11.wallFountainsHigh.push(base);
    // Dónde se pone: la placa contra la pared en la que se hace clic (en su mitad de arriba, la alta; en la de abajo, la
    // baja); en el suelo, la baja, con la placa hacia donde se mira.
    BLOCKS[low].place = (c) => (c.n && c.n[1] === 0 ? (c.upper ? base : low) + dirIndex(-c.n[0], -c.n[2]) : low + dirFromLook(c.look.x, c.look.z));
  });
  const city = INVENTORY_TABS.find((x) => x.name === 'Ciudad'), g = city && city.groups && city.groups.find((x) => x.name === 'Mobiliario de parque');
  if (g) { g.items.push(...PARK11.wallFountains); city.items.push(...PARK11.wallFountains); }
  TOUGHNESS.splice(1, 0, [6, 'metal', /^fuente adosada (de fundicion|roja|verde|negra)/]);
}

// ---------- Surtidores: regulable, cerrado y vertical; tubo de surtidor ----------
// Boquillas de bronce para estanques y fuentes hechas a mano (se pueden poner dentro del agua: no la quitan), con el
// chorro dibujado y el agua corriendo (como el de la fuente de parque). Clic derecho: la potencia, de apagado a bajo,
// medio y alto, y otra vez apagado.
// - Regulable: un arco hacia donde estaba quien lo puso.
// - Regulable cerrado: el mismo arco, igual de alto, pero cae a la mitad de distancia (más empinado).
// - Vertical: un chorro recto hacia arriba que se abre en una corona de cuatro chorritos que caen alrededor.
// - Tubo de surtidor: un tubo vertical que se apila, para subir la boquilla desde el fondo del agua.
// El chorro sigue su parábola hasta dar con el agua (su superficie), el suelo o un bloque, aunque estén más abajo que la
// boquilla (subida en tubos; hasta 16 bloques): cuanto más alto, más lejos cae. Y salpica ahí. Estado del regulable y del cerrado: dirección (0-3) x 4 + potencia (0:
// apagado); del vertical, la potencia. Van al final: sus números son los últimos.
const JET11 = {};
{
  const T = PARK11.tex, gold = SPEAR10.tex.gold;
  const WATER_TOP = 0.9 * 16;   // la superficie del agua (la dibuja así el mesher)
  const nozzle = [[6, 0, 6, 10, 1.5, 10], [7, 1.5, 7, 9, 3, 9]].map((b) => Object.assign(box(b), { t: gold }));
  // Dónde está el agua (su superficie) o el suelo en la columna (x, z), en dieciseisavos desde el suelo del bloque de la
  // boquilla (y): si a esa altura hay agua, la superficie de la de más arriba; si hay un bloque, encima de él; si hay aire,
  // lo primero que haya debajo, hasta DEPTH bloques más abajo (y si no hay nada, ahí).
  const DEPTH = 16;
  const topOf = (d) => (d.opaque || !d.boxes ? 16 : Math.max(...d.boxes.map((bx) => bx.b[4])) * 16);
  const landY = (get, x, y, z) => {
    const d0 = BLOCKS[get(x, y, z)];
    if (d0.liquid) { let k = 0; while (k < DEPTH && BLOCKS[get(x, y + k + 1, z)].liquid) k++; return k * 16 + WATER_TOP; }
    if (d0.solid) return topOf(d0);
    for (let k = 1; k <= DEPTH; k++) {
      const d = BLOCKS[get(x, y - k, z)];
      if (d.liquid) return -16 * k + WATER_TOP;
      if (d.solid) return -16 * k + topOf(d);
    }
    return -16 * DEPTH;
  };
  // El chorro sigue su parábola, en la referencia hacia x+: sale de (x0, y0) con pendiente tanT y curva k
  // (y = y0 + tanT·s − k·s², s lo que avanza). Cuanto más alto sale, más lejos cae, como el de verdad.
  // Dónde cae: avanza de medio en medio dieciseisavo hasta dar, ya bajando, con el agua, el suelo o un bloque de la
  // columna por la que pasa (en la dirección d; la de la boquilla no cuenta: hasta la de al lado, vale la de al lado).
  // Devuelve [s, y].
  const landing = (get, x, y, z, d, x0, y0, tanT, k) => {
    const [dx, dz] = DIR_XZ[d], lv = new Map();
    const level = (c) => { if (!lv.has(c)) lv.set(c, landY(get, x + dx * c, y, z + dz * c)); return lv.get(c); };
    for (let t = 0.5; t <= 16 * (DEPTH + 4); t += 0.5) {
      if (tanT - 2 * k * t >= 0) continue;   // aún subiendo
      const yv = y0 + tanT * t - k * t * t, c = Math.max(1, Math.floor((x0 + t) / 16));
      if (yv <= level(c)) {
        // Afinado: el punto justo entre el paso de antes (aún por encima) y este (ya por debajo): la superficie, o la cara
        // del bloque con el que choca.
        let a = t - 0.5, b = t;
        const under = (u) => y0 + tanT * u - k * u * u <= level(Math.max(1, Math.floor((x0 + u) / 16)));
        for (let i = 0; i < 10; i++) { const m = (a + b) / 2; if (under(m)) b = m; else a = m; }
        return [b, y0 + tanT * b - k * b * b];
      }
    }
    return [16 * (DEPTH + 4), y0];
  };
  // Dónde cae en llano (a la altura y0 + dy): para la forma de entrada (el inventario, comprobar...).
  const flatLanding = (tanT, k, y0, yL) => (tanT + Math.sqrt(tanT * tanT + 4 * k * Math.max(0, y0 - yL))) / (2 * k);
  // La parábola de 0 a sL, en tramos (más cuanto más sube y baja, hasta 60), cada uno con su casilla (sube o baja) estirada sobre él.
  const para = (x0, y0, tanT, k, sL) => {
    const yAt = (t) => y0 + tanT * t - k * t * t, ta = tanT / (2 * k), yEnd = yAt(sL);
    const yMax = ta > 0 && ta < sL ? yAt(ta) : Math.max(y0, yEnd);
    // (Como mucho 60 tramos: en una caída larga, más altos; en un chorrito que cae casi en vertical no se nota, y así un
    // surtidor subido muy alto no se dibuja con cientos de cajas.)
    const n = Math.min(60, Math.max(2, Math.ceil((sL + (yMax - y0) + (yMax - yEnd)) / 1.25))), r = [];
    for (let i = 0; i < n; i++) {
      const t0 = (sL * i) / n, t1 = (sL * (i + 1)) / n, ya = yAt(t0), yb = yAt(t1);
      r.push([[x0 + t0, Math.min(ya, yb) - 0.6, 7.4, x0 + t1, Math.max(ya, yb) + 0.6, 8.6], yb >= ya ? T.jetUp : T.jetDown]);
    }
    return r;
  };
  const jetBox = (q, t) => {
    const sc = Math.min(4, 0.95 / (Math.max(q[3] - q[0], q[4] - q[1], q[5] - q[2]) / 16));
    return Object.assign(box(q, [q[0], q[1], q[2]]), { t, jet: true, anim: 'fast', s: [sc, sc, sc] });
  };
  const nozzleAt = (rr) => nozzle.map((bx) => Object.assign(box(rot16(bx.b.map((v) => v * 16), rr)), { t: gold }));
  const cache = new Map();
  const menu = [];

  // --- Regulable y cerrado: un arco hacia la dirección d. POWER: [alto del arco por encima de la recta, dónde cae].
  const makeArc = (name, POWER, base) => {
    // Su parábola: en llano (cayendo a la altura a la que sale), sube H y cae a D.
    const tanK = (p) => { const H16 = POWER[p][0] * 16, D16 = POWER[p][1] * 16; return [(4 * H16) / D16, (4 * H16) / (D16 * D16)]; };
    const flatS = (p) => (p ? POWER[p][1] * 16 : 0);
    const shapeOf = (d, p, sL, collide) => {
      const key = [name, d, p, Math.round(sL * 2) / 2, +!!collide].join();
      if (!cache.has(key)) {
        const rr = (d + 3) % 4, out = nozzleAt(rr);   // de «hacia el lado 1» a «hacia el lado d»
        if (p && !collide) for (const [q, t] of para(8, 3, ...tanK(p), sL)) out.push(jetBox(rot16(q, rr), t));
        cache.set(key, out);
      }
      return cache.get(key);
    };
    const land = (get, x, y, z, d, p) => landing(get, x, y, z, d, 8, 3, ...tanK(p));
    const item = base + 2;   // en el inventario: hacia el lado 0, potencia media
    for (let d = 0; d < 4; d++) for (let p = 0; p < 4; p++) {
      defBlock(base + d * 4 + p, name, gold, Object.assign({
        shape: 'boxes', boxes: shapeOf(d, p, flatS(p)), itemBoxes: shapeOf(1, 2, flatS(2)), opaque: false, blocksLight: false, cullSelf: false, sound: 'metal',
        item, jetDir: d, jetPower: p, interact: 'switch', switchTo: base + d * 4 + (p + 1) % 4,
        // El chorro, hacia donde está quien lo pone (al revés de hacia donde mira), con potencia media.
        place: (c) => base + ((dirFromLook(c.look.x, c.look.z) + 2) % 4) * 4 + 2,
        rotate: (i) => base + (((i - base) >> 2) + 1) % 4 * 4 + ((i - base) & 3),
        shapeFn: (get, x, y, z, i, collide) => shapeOf(d, p, p && !collide ? land(get, x, y, z, d, p)[0] : flatS(p), collide),
      }, p ? {
        // Con agua: el ruido de la fuente, sin gotas; las salpicaduras, donde cae.
        emitter: 'fountain', jetDrops: 0,
        splashFn: (get, x, y, z) => {
          const [t, yv] = land(get, x, y, z, d, p), D = t / 16, [dx, dz] = DIR_XZ[d], yL = yv / 16;
          return [[0.5 + dx * D, yL, 0.5 + dz * D], [0.5 + dx * (D - 0.08) + dz * 0.06, yL, 0.5 + dz * (D - 0.08) + dx * 0.06]];
        },
      } : {}));
    }
    menu.push(item);
    return { base, item, POWER };
  };

  // El regulable (sus números, los de siempre: los primeros de esta sección).
  Object.assign(JET11, makeArc('Surtidor regulable', [null, [0.9, 1.5], [1.6, 2.5], [2.6, 3.5]], newIds(16)));

  // --- Tubo de surtidor: tubo fino con un anillo arriba (donde se apoya la boquilla o el tubo de encima).
  JET11.pipe = newIds(1);
  defBlock(JET11.pipe, 'Tubo de surtidor', gold, { shape: 'boxes', boxes: [box([7, 0, 7, 9, 15, 9]), box([6.5, 15, 6.5, 9.5, 16, 9.5])], opaque: false, blocksLight: false, cullSelf: false, sound: 'metal' });

  // --- Regulable cerrado: igual de alto, cae a la mitad.
  JET11.closed = makeArc('Surtidor regulable cerrado', [null, [0.9, 0.75], [1.6, 1.25], [2.6, 1.75]], newIds(16));

  // --- Vertical: chorro recto (de la boquilla a 1, 2 o 3 bloques) y una corona de cuatro chorritos que caen alrededor,
  // más abiertos cuanto más alto (a 10, 13 o 16 de la boquilla, en cada lado, donde haya agua o suelo).
  {
    // Cada chorrito de la corona sale de lo alto subiendo y hacia fuera: su cresta, RISE por encima, a XA de donde sale;
    // y cae siguiendo su parábola hasta el agua o el suelo (más lejos cuanto más alto está el surtidor).
    const base = newIds(4), HEIGHT = [0, 1, 2, 3], RISE = [0, 2.5, 3.5, 4.5], XA = [0, 2.5, 3, 3.5];
    const tanK = (p) => [(2 * RISE[p]) / XA[p], RISE[p] / (XA[p] * XA[p])];
    const topOf = (p) => 3 + HEIGHT[p] * 16;
    const flatS = (p) => (p ? flatLanding(...tanK(p), topOf(p) - 0.6, 0) : 0);
    const shapeOf = (p, sLs, collide) => {
      const key = ['v', p, sLs.map((v) => Math.round(v * 2) / 2).join('/'), +!!collide].join();
      if (!cache.has(key)) {
        const out = nozzleAt(0);
        if (p && !collide) {
          out.push(jetBox([7.4, 3, 7.4, 8.6, topOf(p), 8.6], T.jetUp));
          // Cada chorrito: en la referencia hacia x+ y girado a su lado (empieza al borde del chorro).
          for (let k = 0; k < 4; k++) for (const [q, t] of para(8.6, topOf(p) - 0.6, ...tanK(p), sLs[k])) out.push(jetBox(rot16(q, (k + 3) % 4), t));
        }
        cache.set(key, out);
      }
      return cache.get(key);
    };
    const lands = (get, x, y, z, p) => [0, 1, 2, 3].map((k) => landing(get, x, y, z, k, 8.6, topOf(p) - 0.6, ...tanK(p)));
    const flat4 = (p) => [0, 1, 2, 3].map(() => flatS(p));
    for (let p = 0; p < 4; p++) {
      defBlock(base + p, 'Surtidor vertical', gold, Object.assign({
        shape: 'boxes', boxes: shapeOf(p, flat4(p)), itemBoxes: shapeOf(1, flat4(1)), opaque: false, blocksLight: false, cullSelf: false, sound: 'metal',
        item: base + 2, jetPower: p, interact: 'switch', switchTo: base + (p + 1) % 4,
        place: () => base + 2,
        shapeFn: (get, x, y, z, i, collide) => shapeOf(p, p && !collide ? lands(get, x, y, z, p).map((l) => l[0]) : flat4(p), collide),
      }, p ? {
        emitter: 'fountain', jetDrops: 0,
        splashFn: (get, x, y, z) => lands(get, x, y, z, p).map(([t, yv], k) => [0.5 + DIR_XZ[k][0] * ((0.6 + t) / 16), yv / 16, 0.5 + DIR_XZ[k][1] * ((0.6 + t) / 16)]),
      } : {}));
    }
    JET11.vertical = { base, item: base + 2, HEIGHT };
    menu.push(base + 2);
  }

  // En el menú, junto a los otros surtidores: los tres y el tubo.
  for (const t of INVENTORY_TABS) {
    const put = (list) => { const k = list.indexOf(FOUNT8.jetTall); if (k >= 0) list.splice(k + 1, 0, ...[...menu, JET11.pipe].filter((i) => !list.includes(i))); };
    put(t.items);
    for (const g of t.groups || []) put(g.items);
  }
  JET11.landY = landY;
}

// ---------- Brasero de pie y pira de leña ----------
// Fuegos grandes, que iluminan todo lo que se puede (luz 15). Clic derecho: se apagan y se encienden (como la hoguera).
// - Brasero: base moldurada, columna y, arriba, una cesta de barrotes de hierro con brasas y llamas que asoman por encima.
//   Luz cálida, algo de humo y chispas. En los ocho colores de la herrería.
// - Pira de leña: troncos cruzados en cuatro capas con brasas en medio y llamas grandes (casi bloque y medio por encima),
//   como las de las almenaras y los faros. Luz anaranjada, mucho humo y chispas.
// Van al final: sus números son los últimos.
const FIRE11 = { braziers: [], pyre: 0 };
{
  // Brasas: rojo oscuro con puntos naranjas y amarillos.
  const tEmbers = newTile((a, t) => { a.fill(t, [70, 22, 10], 0.25); a.specks(t, 40, [[230, 90, 20], [255, 170, 40], [160, 40, 12]]); });
  const fireCross = (y0, h, w) => ({ tile: T_FIRE_ANIM, y0, h, w });
  // Brasero. En dieciseisavos; ninguna caja se mete en otra (se tocan).
  const brazier = [
    [4, 0, 4, 12, 1, 12], [5, 1, 5, 11, 2, 11], [7, 2, 7, 9, 8, 9], [5.5, 8, 5.5, 10.5, 9, 10.5], [3, 9, 3, 13, 10, 13],   // base, columna, collar, fondo
    [3, 10, 3, 4, 14, 4], [12, 10, 3, 13, 14, 4], [3, 10, 12, 4, 14, 13], [12, 10, 12, 13, 14, 13],                       // barrotes de las esquinas
    [7.5, 10, 3, 8.5, 14, 4], [7.5, 10, 12, 8.5, 14, 13], [3, 10, 7.5, 4, 14, 8.5], [12, 10, 7.5, 13, 14, 8.5],             // y de en medio
    [2.5, 14, 2.5, 13.5, 15, 3.5], [2.5, 14, 12.5, 13.5, 15, 13.5], [2.5, 14, 3.5, 3.5, 15, 12.5], [12.5, 14, 3.5, 13.5, 15, 12.5],   // aro de arriba
  ];
  const coals = [4, 10, 4, 12, 11.5, 12];
  const T = SPEAR10.tex, C = SPEAR10.colors;
  const colors = [['de hierro', T.iron], ['oxidado', T.rust], ['de fundición', T.cast], ['blanco', T.white], ['dorado', T.gold], ['rojo', T.red], ['verde', C.green.tex], ['negro', C.black.tex]];
  const brazierBoxes = (t) => brazier.map((b) => box(b)).concat([Object.assign(box(coals), { t: tEmbers })]);
  for (const [m, t] of colors) {
    const lit = newIds(2), boxes = brazierBoxes(t);
    for (let s = 0; s < 2; s++) {
      defBlock(lit + s, 'Brasero ' + m, t, {
        shape: 'boxes', boxes, itemBoxes: boxes, opaque: false, blocksLight: false, cullSelf: false, sound: 'metal', item: lit,
        interact: 'switch', switchTo: lit + (1 - s),
        // Encendido: la luz más fuerte, cálida; las llamas, desde las brasas; el brillo, encima de ellas (flameBoxes).
        ...(s === 0 ? { light: 15, lightColor: LIGHT_TINT.calida, emitter: 'brazier', innerCross: fireCross(11 / 16, 0.7, 0.7), flameBoxes: [boxes.length - 1] } : {}),
      });
    }
    FIRE11.braziers.push(lit);
  }
  // Pira de leña: troncos de 2,5 de grueso, cruzados en cuatro capas; brasas en el hueco de en medio.
  const logT = BLOCKS[B.LOG].tex[0];   // la corteza
  const logs = [];
  for (let k = 0; k < 4; k++) {
    const y0 = k * 2.5, y1 = y0 + 2.5;
    if (k % 2 === 0) logs.push([1, y0, 3, 15, y1, 5.5], [1, y0, 10.5, 15, y1, 13]);
    else logs.push([3, y0, 1, 5.5, y1, 15], [10.5, y0, 1, 13, y1, 15]);
  }
  const pyreBoxes = logs.map((b) => Object.assign(box(b), { t: logT })).concat([Object.assign(box([5.5, 0, 5.5, 10.5, 6, 10.5]), { t: tEmbers })]);
  const pyre = newIds(2);
  for (let s = 0; s < 2; s++) {
    defBlock(pyre + s, 'Pira de leña', logT, {
      shape: 'boxes', boxes: pyreBoxes, itemBoxes: pyreBoxes, opaque: false, blocksLight: false, cullSelf: false, sound: 'wood', item: pyre,
      interact: 'switch', switchTo: pyre + (1 - s),
      ...(s === 0 ? { light: 15, lightColor: LIGHT_TINT.lava, emitter: 'pyre', innerCross: fireCross(0.3, 1.45, 1), flameBoxes: [pyreBoxes.length - 1] } : {}),
    });
  }
  FIRE11.pyre = pyre;
  // En el menú, junto a la hoguera.
  for (const tab of INVENTORY_TABS) {
    const put = (list) => { const k = list.indexOf(B.CAMPFIRE); if (k >= 0) list.splice(k + 1, 0, ...[...FIRE11.braziers, pyre].filter((i) => !list.includes(i))); };
    put(tab.items);
    for (const g of tab.groups || []) put(g.items);
  }
  TOUGHNESS.splice(1, 0, [6, 'metal', /^brasero /]);
}

// ---------- Puertas de palacio, empuñaduras, puertas anchas y puertas de tres de alto ----------
// - Puertas de palacio, blancas con herrajes dorados (a juego con la piedra de catedral, el mármol y las balaustradas
//   blancas): con vidriera (paneles abajo y cristal emplomado arriba, azul y dorado), acristalada (cuarterones de cristal
//   con junquillos blancos y un zócalo; se ve a través) y de cuarterones (maciza, con molduras doradas). Cada una con su
//   versión espejo (puertas dobles). Dos de alto, medianas; apiladas a tres o a cuatro, grandes.
// - Empuñaduras: cada cara de la hoja se dibuja (volteada si hace falta) con la bisagra de la textura junto a la bisagra
//   de verdad: la empuñadura queda en el mismo sitio se mire por donde se mire (ver más abajo).
// - Puertas anchas: varias seguidas en fila son dos hojas (ver game.js, placeDoor); sus tramos se unen sin marcos de más.
// - Tres de alto: una mitad de arriba puede ir encima de otra (sobre una puerta de dos de alto, cuando no hay sitio para
//   otra entera: ver game.js, placeDoor).
// Van al final: sus números son los últimos.
const DOOR11 = { palace: [] };
{
  const WHITE = [238, 235, 226], SHADE = [205, 200, 188], LIGHT = [250, 249, 244], GOLD = [224, 182, 70], GOLD_D = [168, 126, 40], LEAD = [58, 60, 70];
  const knob = (a, t) => { a.px(t, 12, 2, GOLD); a.px(t, 12, 3, GOLD_D); };   // empuñadura dorada (donde la de las demás puertas)
  // Marco blanco: largueros (x 0-1 y 14-15) y, si toca, travesaños arriba (filas 0-1) y abajo (14-15). Con el canto de
  // dentro algo más oscuro (da relieve).
  const frame = (a, t, top, bottom) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const f = x < 2 || x > 13 || (top && y < 2) || (bottom && y > 13);
      if (!f) continue;
      const inner = x === 1 || x === 14 || (top && y === 1) || (bottom && y === 14);
      a.px(t, x, y, a.vary(inner ? SHADE : (x === 0 || y === 0 ? LIGHT : WHITE), 0.02));
    }
  };
  // Cuarterón en relieve de (x0, y0) a (x1, y1): borde claro arriba e izquierda, oscuro abajo y derecha; con moldura dorada.
  const panel = (a, t, x0, y0, x1, y1, gold) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      let c = WHITE;
      if (y === y0 || x === x0) c = LIGHT; else if (y === y1 || x === x1) c = SHADE;
      if (gold && (y === y0 + 1 || y === y1 - 1 || x === x0 + 1 || x === x1 - 1) && y > y0 && y < y1 && x > x0 && x < x1) c = GOLD;
      a.px(t, x, y, a.vary(c, 0.02));
    }
  };
  // Vidriera emplomada: rombos de plomo; azules (oscuro y claro), dorados en medio, un rubí en el centro. Con alfa (deja
  // pasar algo de luz: la puerta va con el cristal).
  const stained = (a, t, x0, y0, x1, y1) => {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const u = x + y, v = x - y + 32;
      if (u % 4 === 0 || v % 4 === 0) { a.px(t, x, y, LEAD); continue; }
      const cell = Math.floor(u / 4) + Math.floor(v / 4), d = Math.abs(x - cx) + Math.abs(y - cy);
      const c = d < 2.5 ? [176, 36, 52] : d < 5 ? [232, 192, 76] : cell % 2 ? [44, 76, 176] : [96, 150, 226];
      a.px(t, x, y, a.vary(c, 0.04), 215);
    }
  };
  // Cristal claro, algo azulado, con un brillo en diagonal (casi transparente).
  const glass = (a, t, x0, y0, x1, y1) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const shine = (x - y + 32) % 9 === 0;
      a.px(t, x, y, shine ? [240, 248, 255] : [196, 222, 240], shine ? 140 : 70);
    }
  };
  const D = {
    // Con vidriera: abajo, dos cuarterones; arriba, la vidriera con moldura dorada.
    vidrieraL: (a, t) => { a.blank(t); frame(a, t, false, true); for (let x = 2; x < 14; x++) for (const y of [0, 1, 7, 8]) a.px(t, x, y, a.vary(WHITE, 0.02)); panel(a, t, 2, 2, 13, 6, false); panel(a, t, 2, 9, 13, 13, false); knob(a, t); },
    vidrieraU: (a, t) => { a.blank(t); frame(a, t, true, true); for (let i = 2; i < 14; i++) { a.px(t, i, 2, GOLD); a.px(t, i, 13, GOLD); a.px(t, 2, i, GOLD); a.px(t, 13, i, GOLD); } stained(a, t, 3, 3, 12, 12); },
    // Acristalada: cuatro cristales por tramo (junquillos en cruz); abajo, un zócalo macizo.
    cristalL: (a, t) => { a.blank(t); frame(a, t, false, true); glass(a, t, 2, 0, 13, 9); for (let x = 2; x < 14; x++) a.px(t, x, 4, a.vary(WHITE, 0.02)); for (let y = 0; y < 10; y++) { a.px(t, 7, y, WHITE); a.px(t, 8, y, SHADE); } panel(a, t, 2, 10, 13, 13, true); knob(a, t); },
    cristalU: (a, t) => { a.blank(t); frame(a, t, true, true); glass(a, t, 2, 2, 13, 13); for (let x = 2; x < 14; x++) { a.px(t, x, 7, WHITE); a.px(t, x, 8, SHADE); } for (let y = 2; y < 14; y++) { a.px(t, 7, y, WHITE); a.px(t, 8, y, SHADE); } },
    // De cuarterones: maciza, cuarterones con moldura dorada.
    cuarteronesL: (a, t) => { a.blank(t); frame(a, t, false, true); for (let x = 2; x < 14; x++) for (const y of [0, 1, 7, 8]) a.px(t, x, y, a.vary(WHITE, 0.02)); panel(a, t, 2, 2, 13, 6, true); panel(a, t, 2, 9, 13, 13, true); knob(a, t); },
    cuarteronesU: (a, t) => { a.blank(t); frame(a, t, true, true); for (let x = 2; x < 14; x++) for (const y of [7, 8]) a.px(t, x, y, a.vary(WHITE, 0.02)); panel(a, t, 2, 2, 13, 6, true); panel(a, t, 2, 9, 13, 13, true); },
  };
  // Tramos para apilar (como los de las demás puertas, §18 de blocks-v7): abajo, sin marco arriba; en medio, sin marcos ni
  // empuñadura; arriba, sin marco abajo.
  const stackVariant = (src, open, hideKnob) => newTile((a, t) => {
    a.copyTile(t, src);
    if (hideKnob) for (const y of [2, 3]) { const c = a.getPx(src, 11, y); a.px(t, 12, y, c, c[3]); }
    const row = (dy, sy) => { for (let x = 0; x < 16; x++) { const c = a.getPx(t, x, sy); a.px(t, x, dy, c, c[3]); } };
    if (open & 1) { row(0, 2); row(1, 3); if (!hideKnob) for (const y of [0, 1]) { const c = a.getPx(t, 11, y); a.px(t, 12, y, c, c[3]); } }
    if (open & 2) { row(14, 13); row(15, 13); }
  });
  // La versión espejo de una puerta (bisagras al otro lado: la segunda hoja de una puerta doble), como las de
  // blocks-modern.js. Con la misma textura: la cara se voltea al dibujarla (más abajo).
  const mirrorOf = (base) => {
    const m = newIds(16);
    DOOR_MIRROR.set(base, m);
    for (let s = 0; s < 16; s++) {
      const src = BLOCKS[base + s], facing = s & 3, open = (s >> 2) & 1, upper = (s >> 3) & 1;
      const edge = open ? (facing + 1) % 4 : (facing + 2) % 4;
      defBlock(m + s, src.name, 0, {
        shape: 'boxes', boxes: [{ b: edgeBox(edge, DOOR_T), skip: -1 }], opaque: false, blocksLight: false, transparent: !!src.transparent,
        cullSelf: false, item: base, door: { facing, open: !!open, upper: !!upper, base: m, mirror: true },
        interact: 'door', flatIcon: true, sound: src.sound,
        canStay: (get, x, y, z, id) => ((id - m) & 8 ? get(x, y - 1, z) === id - 8 : solidBelow(get, x, y, z) && get(x, y + 1, z) === id + 8),
        rotate: (id) => { const t = id - m; return m + (t & 12) + ((t & 3) + 1) % 4; },
      });
      BLOCKS[m + s].tex = src.tex.slice();
      BLOCKS[m + s].stackTex = src.stackTex;
    }
    return m;
  };
  // midGlass: el tramo de en medio (al apilarla), de cristal como el de arriba (la acristalada); si no, como el de abajo.
  for (const [name, L, U, isGlass, midGlass] of [['Puerta blanca con vidriera', D.vidrieraL, D.vidrieraU, true, false], ['Puerta blanca acristalada', D.cristalL, D.cristalU, true, true],
    ['Puerta blanca de cuarterones', D.cuarteronesL, D.cuarteronesU, false, false]]) {
    const low = newTile(L), up = newTile(U), base = defineDoor(name, low, up);
    const st = { bottom: Array(6).fill(stackVariant(low, 1, false)), middle: Array(6).fill(midGlass ? stackVariant(up, 3, false) : stackVariant(low, 3, true)), top: Array(6).fill(stackVariant(up, 2, false)) };
    for (let s = 0; s < 16; s++) Object.assign(BLOCKS[base + s], { stackTex: st }, isGlass ? { transparent: true, sound: 'glass' } : {});
    mirrorOf(base);
    DOOR11.palace.push(base);
  }
  // Empuñaduras: el juego pinta cada cara vista desde fuera, así que la de detrás de una hoja sale volteada respecto a la
  // de delante, y la empuñadura caía junto a la bisagra por uno de los dos lados. Las texturas de puerta llevan la bisagra a
  // la izquierda (px 0) y la empuñadura a la derecha: cada cara se voltea (fu, ver mesher.js) si hace falta para que su px 0
  // quede del lado de la esquina de la bisagra. Vale abierta y cerrada, y para las hojas espejo (bisagra al otro lado).
  // Puertas anchas: un tramo con otro igual al lado de la empuñadura (la misma hoja) va sin empuñadura y sin el marco de ese
  // lado: entre los dos queda un solo larguero, el de la bisagra del siguiente. DOOR_WIDE: casilla * 2 + (1 si es de abajo,
  // la que lleva la empuñadura) -> la casilla así; la elige mesher.js. Por tipo de puerta (según su dibujo): knob, columnas
  // de la empuñadura (filas 0-3) y de dónde se tapa ('left': el píxel de su izquierda; 'below': el de 4 filas más abajo,
  // para las de tablas verticales); fill: [columna, de cuál se copia], para quitar el marco del lado de la empuñadura.
  const DOOR_WIDE = new Map();
  const wideSpec = (name) => {
    if (name === 'Puerta de cristal') return { knob: [11], from: 'left', fill: [[14, 10], [15, 10]] };
    if (name === 'Puerta de hierro') return { knob: [12], from: 'left', fill: [[14, 2], [15, 3]] };
    if (/^Puerta blanca (con vidriera|acristalada|de cuarterones)$/.test(name)) return { knob: [12], from: 'left', fill: [[14, 15]] };
    if (name === 'Puerta de taberna') return { knob: [12], from: 'below', fill: [[14, 2], [15, 3]] };
    if (/^Puerta medieval|^Puerta con herrajes dorados$/.test(name)) return { knob: [12, 13], from: 'below', fill: [] };
    if (/^Puerta (claveteada|verde|roja|azul|blanca|negra|con vidriera)$/.test(name)) return { knob: [13], from: 'below', fill: [] };
    if (/^Puerta de (mazmorra|establo)$/.test(name)) return null;   // sin empuñadura; la de establo, con su cruz entera
    return { knob: [12], from: 'left', fill: [[14, 7], [15, 8]] };   // las de madera (marco de 2 y vetas: la 7 y la 8, lisas)
  };
  const wideTile = (src, spec, low) => {
    const key = src * 2 + (low ? 1 : 0);
    if (!DOOR_WIDE.has(key)) DOOR_WIDE.set(key, newTile((a, t) => {
      a.copyTile(t, src);
      if (low) for (const x of spec.knob) for (let y = 0; y < 4; y++) { const c = spec.from === 'below' ? a.getPx(t, x, y + 4) : a.getPx(t, x - 1, y); a.px(t, x, y, c, c[3]); }
      for (const [x, sx] of spec.fill) for (let y = 0; y < 16; y++) { const c = a.getPx(t, sx, y); a.px(t, x, y, c, c[3]); }
    }));
  };
  for (let id = 1; id < BLOCKS.length; id++) {
    const d = BLOCKS[id];
    if (!d || !d.door || d.spearDoor || d.shapeFn || !d.boxes || d.boxes.length !== 1) continue;
    // Esquina de la bisagra: entre el lado de la hoja cerrada y el de la abierta (izquierdo; en las espejo, derecho).
    const f = d.door.facing, [ex, ez] = DIR_XZ[(f + 2) % 4], [sx, sz] = DIR_XZ[d.door.mirror ? (f + 1) % 4 : (f + 3) % 4];
    const hx = ex + sx > 0 ? 1 : 0, hz = ez + sz > 0 ? 1 : 0;
    // Caras +x, -x, +z y -z (bits 0, 1, 4 y 5): su px 0 cae en z = 1, z = 0, x = 0 y x = 1 (mesher.js, boxFace).
    const fu = (hz !== 1 ? 1 : 0) | (hz !== 0 ? 2 : 0) | (hx !== 0 ? 16 : 0) | (hx !== 1 ? 32 : 0);
    d.boxes = [Object.assign({}, d.boxes[0], { fu })];
    const spec = wideSpec(d.name);
    if (!spec) continue;
    const low = !d.door.upper, st = d.stackTex, [lx, lz] = DIR_XZ[d.door.mirror ? (f + 3) % 4 : (f + 1) % 4];
    for (const t of [...d.tex, ...(st ? [...(low ? st.bottom : st.top), ...st.middle] : [])]) wideTile(t, spec, low);
    d.wide = { dx: lx, dz: lz, k: low ? 1 : 0, map: DOOR_WIDE };
  }
  // Tres de alto: una mitad de arriba también se sostiene sobre otra igual que esté sobre su mitad de abajo.
  for (let id = 1; id < BLOCKS.length; id++) {
    const d = BLOCKS[id];
    if (!d || !d.door || d.spearDoor || !d.door.upper || !d.canStay) continue;
    const orig = d.canStay;
    d.canStay = (get, x, y, z, i) => orig(get, x, y, z, i) || (get(x, y - 1, z) === i && get(x, y - 2, z) === i - 8);
  }
  const tab = INVENTORY_TABS.find((x) => x.name === 'Puertas y ventanas'), g = tab && tab.groups && tab.groups.find((x) => x.name === 'Puertas');
  if (g) { g.items.push(...DOOR11.palace); tab.items.push(...DOOR11.palace); }
}

// ---------- Vidrieras de palacio y portones blancos en arco ----------
// - Vidrieras (bloque entero y panel, que se une como los de cristal): de palacio (rombo dorado sobre azul, centro rubí),
//   verde y morada (el mismo rombo), de cuadrilóbulo, de rosetón, ámbar y cristal emplomado (claro, con rombos de plomo).
// - Portones blancos en arco, como los de madera (blocks-v9.js, defineBig): dos hojas blancas con cuarterones de moldura
//   dorada, tiradores dorados en el centro y, en el arco, una vidriera en abanico (rayos azules y un sol dorado).
//   Grande (4 x 4) y mediano (2 x 3), de medio punto y apuntado.
const PALACE11 = { windows: [], panes: [], gates: [] };
{
  const LEAD = [[40, 40, 46], 255], A = 205;
  const g = (c, a = A) => [c, a];
  // Rombo: marco de plomo, rombo grande dorado con el centro rubí, alrededor el color oscuro y en las esquinas el claro.
  const rombo = (dark, light) => (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return LEAD;
    const d = Math.abs(x - 7.5) + Math.abs(y - 7.5);   // 1, 2, 3...
    if (d === 3 || d === 7 || d === 11) return LEAD;
    if (d < 3) return g([176, 36, 52]);
    if (d < 7) return g(d === 4 ? [246, 214, 120] : [232, 192, 76]);
    return g(d < 11 ? dark : light);
  };
  // Círculos: rr = distancia al centro.
  const rr = (x, y) => Math.hypot(x - 7.5, y - 7.5);
  const cuadrilobulo = (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return LEAD;
    const inL = (px, py) => [[4.3, 7.5], [10.7, 7.5], [7.5, 4.3], [7.5, 10.7]].some(([cx, cy]) => Math.hypot(px - cx, py - cy) < 3.4);
    const r = rr(x, y);
    if (Math.abs(r - 1.9) < 0.6) return LEAD;
    if (r < 1.9) return g([176, 36, 52]);
    if (inL(x, y)) {
      if (!inL(x - 1, y) || !inL(x + 1, y) || !inL(x, y - 1) || !inL(x, y + 1)) return LEAD;
      return g([232, 192, 76]);
    }
    // Fuera: azul, con un punto dorado en cada esquina.
    if ((x === 2 || x === 13) && (y === 2 || y === 13)) return g([232, 192, 76]);
    return g([44, 76, 176]);
  };
  // Rosetón: centro, ocho pétalos (rayos de plomo) y un anillo; las esquinas, de otro color.
  const roseton = (petals, center, corner) => (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return LEAD;
    const r = rr(x, y), ang = Math.atan2(y - 7.5, x - 7.5) + Math.PI, s = ang / (Math.PI / 4), k = Math.floor(s) % 8;
    if (Math.abs(r - 2.2) < 0.55 || Math.abs(r - 6.6) < 0.55) return LEAD;
    if (r < 2.2) return g(center);
    if (r < 6.6) return Math.abs(s - Math.round(s)) * r < 0.5 ? LEAD : g(petals[k % petals.length]);
    return g(corner);
  };
  // Cristal emplomado: casi transparente, con rombos de plomo, sin marco: los rombos siguen de un bloque al siguiente.
  const emplomado = (x, y) => {
    // Los cruces, en un solo píxel (con las dos líneas cortándose entre píxeles salía una mancha de 2 x 2).
    if ((x + y) % 8 === 7 || (x - y + 16) % 8 === 1) return [[112, 116, 124], 255];
    return (x - y + 16) % 8 === 4 && (x + y) % 8 === 3 ? [[240, 248, 255], 150] : [[200, 224, 242], 95];
  };
  for (const [name, paint] of [
    ['Vidriera de palacio', rombo([44, 76, 176], [96, 150, 226])],
    ['Vidriera de cuadrilóbulo', cuadrilobulo],
    ['Vidriera de rosetón', roseton([[190, 40, 48], [44, 76, 176], [232, 192, 76], [44, 76, 176]], [232, 192, 76], [56, 120, 72])],
    ['Vidriera ámbar', roseton([[222, 150, 50], [244, 196, 96]], [252, 232, 170], [176, 104, 36])],
    ['Vidriera verde', rombo([36, 110, 64], [96, 172, 104])],
    ['Vidriera morada', rombo([92, 48, 142], [150, 104, 200])],
    ['Cristal emplomado', emplomado],
  ]) {
    const t = newTile((a, tt) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const [c, al] = paint(x, y); a.px(tt, x, y, al === 255 ? c : a.vary(c, 0.03), al); } });
    PALACE11.windows.push(cube(name, t, { opaque: false, blocksLight: false, transparent: true, sound: 'glass' }));
    const p = newIds(1);
    defConnected(p, 'Panel de ' + name.charAt(0).toLowerCase() + name.slice(1), t, 'pane', 'pane');
    Object.assign(BLOCKS[p], { transparent: true, sound: 'glass' });
    PALACE11.panes.push(p);
  }

  // Portones blancos en arco.
  const WHITE = [238, 235, 226], SHADE = [204, 199, 186], LIGHT = [250, 249, 244], GOLD = [224, 182, 70], GOLD_D = [168, 126, 40], SEAM = [150, 146, 136];
  const gateImg = (W, h, arch) => {
    const Wp = W * 16, Hp = h * 16, half = Wp / 2, large = W > 2;
    // Primera fila de la hoja en cada columna (la misma cuenta que defineBig): debajo del arco.
    const a0 = (px) => { const t = Math.abs((px + 0.5) / Wp * 2 - 1); return Hp - Math.round(Hp - 16 * (arch === 'pointed' ? t * t * 0.3 + t * 0.7 : 1 - Math.sqrt(Math.max(0, 1 - t * t)))); };
    // Filas de los cuarterones: [arriba, travesaño de los tiradores, abajo, zócalo].
    const R = large ? { up: [20, 37], lock: [38, 41], low: [42, 58], base: 59 } : { up: [20, 29], lock: [30, 32], low: [33, 42], base: 43 };
    // Columnas de los cuarterones en cada hoja, contando desde el centro (u = 0, la junta).
    const C = large ? [[3, 14], [17, 28]] : [[3, 12]];
    return (a, px, py) => {
      const d = py - a0(px), u = px < half ? half - 1 - px : px - half;
      const v = (c) => a.vary(c, 0.02);
      // Moldura del arco: blanca, con un filete dorado.
      if (d < 2) return v(d === 0 ? LIGHT : WHITE);
      if (d === 2) return GOLD;
      // El abanico de vidriera, encima del travesaño.
      if (py < 15) {
        const dx = (px + 0.5 - half) / half, dy = (15 - py) / 15, ang = Math.atan2(dy, dx), r = Math.hypot(px + 0.5 - half, 15 - py);
        if (Math.abs(r - 4.2) < 0.6) return [52, 54, 62];
        if (r < 4.2) return v(r < 2.2 ? [250, 226, 140] : GOLD);
        if (d < 5) return v([232, 192, 76]);
        if (d === 5) return [52, 54, 62];
        const s = ang / (Math.PI / 7);
        if (Math.abs(s - Math.round(s)) * r * (Math.PI / 7) < 0.55) return [52, 54, 62];
        return v(Math.floor(s) % 2 ? [96, 150, 226] : [44, 76, 176]);
      }
      // Travesaño bajo el abanico.
      if (py < 18) return py === 16 ? GOLD : v(py === 15 ? WHITE : SHADE);
      // Las hojas: junta en el centro, largueros, zócalo, cuarterones y tiradores.
      if (u === 0) return SEAM;
      if (u >= half - 1) return v(LIGHT);
      if (py >= R.base) return v(py === Hp - 1 ? SHADE : py === R.base ? LIGHT : WHITE);
      // Tirador dorado en el larguero del centro, a la altura del travesaño de en medio.
      if (u >= 1 && u <= 2 && py >= R.lock[0] - 3 && py <= R.lock[1] + 2) return u === 2 ? GOLD : GOLD_D;
      for (const [y0, y1] of [R.up, R.low]) {
        if (py < y0 || py > y1) continue;
        for (const [u0, u1] of C) {
          if (u < u0 || u > u1) continue;
          // Bordes en coordenadas de la pantalla: luz arriba y a la izquierda.
          const xa = px < half ? half - 1 - u1 : half + u0, xb = px < half ? half - 1 - u0 : half + u1;
          if (py === y0 || px === xa) return v(LIGHT);
          if (py === y1 || px === xb) return v(SHADE);
          if ((py === y0 + 2 || py === y1 - 2) && px >= xa + 2 && px <= xb - 2) return GOLD;
          if ((px === xa + 2 || px === xb - 2) && py >= y0 + 2 && py <= y1 - 2) return GOLD;
          return v(WHITE);
        }
      }
      return v(WHITE);
    };
  };
  // Por detrás: cuarterón blanco con moldura dorada en cada bloque.
  const back = newTile((a, t) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let c = WHITE;
      if (x === 2 || y === 2) c = LIGHT; else if (x === 13 || y === 13) c = SHADE;
      if (x < 2 || x > 13 || y < 2 || y > 13) c = WHITE;
      if ((x === 4 || x === 11) && y >= 4 && y <= 11 || (y === 4 || y === 11) && x >= 4 && x <= 11) c = GOLD;
      a.px(t, x, y, a.vary(c, 0.02));
    }
  });
  for (const [name, W, h, arch] of [['Portón blanco en arco', 4, 4, 'round'], ['Portón blanco en arco apuntado', 4, 4, 'pointed'],
    ['Portón blanco mediano en arco', 2, 3, 'round'], ['Portón blanco mediano en arco apuntado', 2, 3, 'pointed']]) {
    PALACE11.gates.push(defineBig({ name, W, w: W / 2, h, sides: 2, img: gateImg(W, h, arch), back, arch }));
  }
  // Enjutas (el trozo de muro sobre el arco que se queda en su sitio al abrir la hoja), como las de blocks-v9.js.
  for (const icon of PALACE11.gates) {
    const spec = BLOCKS[icon].bigItem;
    if (!spec.spandrels) continue;
    const base = newIds(spec.spandrels.length * 4);
    spec.spandrelId = (f, side, i) => base + spec.spandrels.findIndex((q) => q.side === side && q.i === i) * 4 + f;
    spec.spandrels.forEach(({ side, i, wall }, n) => {
      for (let f = 0; f < 4; f++) defBlock(base + n * 4 + f, spec.name, BLOCKS[bigId(spec, 0, false, side, i, spec.h - 1)].tex[0], {
        shape: 'boxes', boxes: wall.map((b) => wallPiece(b, f)), opaque: false, blocksLight: false, cullSelf: false,
        item: icon, interact: 'big', flatIcon: true, sound: 'stone', noWet: true, panel: 'big' + spec.base,
        big: { spec, f, open: true, side, i, j: spec.h - 1, spandrel: true },
        rotate: (x) => x - f + (f + 1) % 4,
        canStay: (get, x, y, z, me) => {
          const d = BLOCKS[me].big, [hx, hy, hz] = bigHinge(d, x, y, z);
          return !!BLOCKS[get(hx, hy, hz)].big;
        },
      });
    });
  }
  // Al menú: las vidrieras detrás de las de antes; los portones detrás de los demás.
  const tab = INVENTORY_TABS.find((x) => x.name === 'Puertas y ventanas'), grp = (n) => tab && tab.groups && tab.groups.find((x) => x.name === n);
  const win = grp('Ventanas y contraventanas'), gates = grp('Portones y puentes');
  if (win) { const i = win.items.reduce((m, it, k) => (/^Vidriera /.test(BLOCKS[it].name) ? k : m), win.items.length - 1); win.items.splice(i + 1, 0, ...PALACE11.windows, ...PALACE11.panes); }
  if (gates) { const i = gates.items.reduce((m, it, k) => (/^Portón/.test(BLOCKS[it].name) ? k : m), gates.items.length - 1); gates.items.splice(i + 1, 0, ...PALACE11.gates); }
  if (tab) tab.items.push(...PALACE11.windows, ...PALACE11.panes, ...PALACE11.gates);
}

// ---------- Columnas de piedra de catedral ----------
// Basa, fuste y capitel con la forma de las blancas (que son de piedra de catedral lisa), en la piedra de catedral de los
// muros: su color y sus juntas, pero en tambores (solo juntas horizontales, cada 8 píxeles como las hiladas del muro): con
// el aparejo de ladrillo, el fuste salía con juntas verticales sueltas.
const COLUMN11 = [];
{
  const lime = [212, 205, 188], mortar = [170, 162, 146];
  const t = newTile((a, tt) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++)
      a.px(tt, x, y, y % 8 === 7 ? a.vary(mortar, 0.08) : a.vary(a.sh(lime, y % 8 === 0 ? 1.1 : 1), 0.1));
  });
  const o = { opaque: false, cullSelf: false, sound: BLOCKS[GOTH7.lime].sound };
  for (const [n, src] of [['Basa', GOTH7.colBase], ['Fuste', GOTH7.colShaft], ['Capitel', GOTH7.colCapital]]) {
    const id = cube(n + ' de columna de piedra de catedral', t, Object.assign({ shape: 'boxes', boxes: BLOCKS[src].boxes }, o));
    BLOCKS[id].support = true;   // como las demás columnas: sostienen lo que se cuelga de ellas
    COLUMN11.push(id);
  }
  // Al menú, justo detrás de las blancas: en su grupo y en «Todo» (la lista entera de la pestaña, que va aparte).
  const tab = INVENTORY_TABS.find((x) => x.name === 'Medieval'), g = tab && tab.groups && tab.groups.find((x) => x.name === 'Arcos y columnas');
  if (g) g.items.splice(g.items.indexOf(GOTH7.colCapital) + 1, 0, ...COLUMN11);
  if (tab) tab.items.splice(tab.items.indexOf(GOTH7.colCapital) + 1, 0, ...COLUMN11);
}

// ---------- Orden del menú de farolas y verjas ----------
// Cada color se fue añadiendo al final, y las piezas blancas y doradas salían sueltas. Aquí se juntan: cada pieza
// (farol, brazo, curva, barra, poste, verja, puerta...) con todos sus colores seguidos, en el sitio donde aparecía la
// primera. Solo cambia el orden del menú, no los números de los bloques.
{
  const COLORS = [/ de piedra$/, / de mármol$/, / de hierro$/, / oxidad[oa]$/, / de fundición$/, / blanc[oa]$/, / dorad[oa]$/, / roj[oa]$/, / verde$/, / negr[oa]$/];
  const colorRank = (n) => { const k = COLORS.findIndex((r) => r.test(n)); return k < 0 ? 99 : k; };
  const families = {
    'Lámparas y faroles': [/^Farol (de hierro|oxidado|de fundición|blanco|rojo|verde|negro)$/, /^Brazo de farola /, /^Curva de farola /, /^Barra vertical de farola /],
    'Vallas y barrotes': [/^Poste de verja /, /^Verja de lanzas /, /^Verja de escalera /, /^Barandilla recta /, /^Barandilla de escalera /],
    'Puertas': [/^Puerta de verja /, /^Puerta baja de verja /],
    'Mobiliario de parque': [/^Banco de parque /, /^Banco individual de parque /, /^Papelera /, /^Fuente de parque /, /^Fuente adosada /, /^Jardinera /],
  };
  // Pone seguidas las piezas de cada familia (ordenadas por color) donde estaba la primera.
  const regroup = (items, fams) => {
    let out = items.slice();
    for (const re of fams) {
      const mine = out.filter((i) => BLOCKS[i] && re.test(BLOCKS[i].name));
      if (mine.length < 2) continue;
      const at = out.indexOf(mine[0]);
      mine.sort((a, b) => colorRank(BLOCKS[a].name) - colorRank(BLOCKS[b].name));
      const rest = out.filter((i) => !mine.includes(i));
      rest.splice(at - out.slice(0, at).filter((i) => mine.includes(i)).length, 0, ...mine);
      out = rest;
    }
    return out;
  };
  // Las familias van una detrás de otra: farol, brazo, curva, barra (y poste, verja; puerta alta, baja).
  const chain = (items, fams) => {
    const out = regroup(items, fams);
    for (let f = 1; f < fams.length; f++) {
      const prev = out.filter((i) => fams[f - 1].test(BLOCKS[i].name)), mine = out.filter((i) => fams[f].test(BLOCKS[i].name));
      if (!prev.length || !mine.length) continue;
      const rest = out.filter((i) => !mine.includes(i));
      rest.splice(rest.indexOf(prev[prev.length - 1]) + 1, 0, ...mine);
      out.splice(0, out.length, ...rest);
    }
    return out;
  };
  for (const t of INVENTORY_TABS) for (const g of t.groups || []) {
    const fams = families[g.name];
    if (!fams) continue;
    const before = g.items.slice();
    g.items.splice(0, g.items.length, ...chain(g.items, fams));
    // La lista de la pestaña entera, en el mismo orden: las piezas del grupo ocupan los mismos huecos que antes.
    const set = new Set(before), slots = [];
    t.items.forEach((i, k) => { if (set.has(i)) slots.push(k); });
    if (slots.length === g.items.length) slots.forEach((k, j) => { t.items[k] = g.items[j]; });
  }
}

// ---------- Menú: grupos para verjas, balaustradas y farolas ----------
// Con todo lo de la herrería, algunos grupos se habían llenado mucho: se parten. Cada bloque sigue en un solo sitio.
{
  // Parte el grupo «from» de la pestaña: lo que encaja con cada expresión pasa a su grupo (detrás del original); el resto
  // se queda (con el nombre «rest», si se da).
  const split = (tab, from, parts, rest) => {
    const t = INVENTORY_TABS.find((x) => x.name === tab);
    const i = t && t.groups ? t.groups.findIndex((g) => g.name === from) : -1;
    if (i < 0) return;
    const g = t.groups[i], made = [];
    for (const [name, re] of parts) {
      const items = g.items.filter((id) => re.test(BLOCKS[id].name));
      g.items = g.items.filter((id) => !items.includes(id));
      if (items.length) made.push({ name, items });
    }
    if (rest) g.name = rest;
    t.groups.splice(i + 1, 0, ...made);
    t.items = t.groups.flatMap((x) => x.items);
  };
  split('Formas', 'Vallas y barrotes', [['Verjas y púas', /^(Púas|Erizo de púas|Verja de lanzas|Verja de escalera|Poste de verja)/], ['Balaustradas', /^(Balaustrada|Pilar de balaustrada)/]], 'Vallas y barandillas');
  split('Puertas y ventanas', 'Puertas', [['Puertas de verja', /^(Puerta de verja|Puerta baja de verja)/]]);
  split('Luces', 'Lámparas y faroles', [['Farolas', /^(Poste de farola|Farola\b|Farol (de hierro|oxidado|de fundición|blanco|rojo|verde|negro)|Brazo de farola|Curva de farola|Barra vertical de farola)/]]);
}

// ---------- Cosas de pared en columnas, muros y vallas ----------
// Las cosas que se cuelgan de la pared (carteles, placas, apliques, rejas, botones, palancas, escaleras de mano...) se
// dibujaban siempre pegadas al borde del bloque y pedían una pared entera detrás. Ahora, como las antorchas (blocks.js):
// también se cuelgan de un muro, una valla, unos barrotes o una columna, y se acercan hasta tocar su superficie.
// No se toca cada familia: se averigua cuáles son de pared probando su canStay con un solo bloque de piedra al lado.
// WALL_SIDE: bloque -> lado (índice de DIR_XZ) donde está su pared.
const WALL_SIDE = new Map(), WIDE_WALL_THINGS = new Set();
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
    // ¿Es ancha (un cuadro, una reja, un estante...)? Esas no van en columnas, postes ni vallas: las tocarían solo por
    // el centro y sobresaldrían por los lados. Sí en paredes, muros, barrotes y verjas.
    let lo = 1, hi = 0;
    for (const { b } of boxes) { lo = Math.min(lo, dx ? b[2] : b[0]); hi = Math.max(hi, dx ? b[5] : b[3]); }
    const wide = hi - lo > 10 / 16;
    if (wide) WIDE_WALL_THINGS.add(id);
    // Se sostiene donde antes, o en un muro, una valla... o una columna, si con piedra en su lugar también se sostendría.
    def.canStay = (get, x, y, z, i) => {
      if (wide) {
        const n = BLOCKS[get(x + dx, y, z + dz)];
        if (n.connect === 'fence' || POST_NAMES.test(n.name || '')) return false;
      }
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

// ¿Está la caja b (de un vecino de arriba o de abajo) encima o debajo de alguna de las cajas "mine" (vistas desde arriba,
// en x y en z)? Lo que cuelga y lo que se apoya miran solo lo que tienen justo encima o debajo de su propia base: antes se
// miraba solo el centro del bloque, y una mesa encima de una silla bajaba hasta el asiento, metiéndose en el respaldo.
const overXZ = (b, mine) => mine.some(({ b: m }) => b[3] > m[0] + 1e-6 && b[0] < m[3] - 1e-6 && b[5] > m[2] + 1e-6 && b[2] < m[5] - 1e-6);

// ---------- Cosas que cuelgan, bajo vigas, vallas y muros ----------
// El farol colgante, las lámparas de techo, la jaula colgante... se sostienen bajo cualquier bloque sólido, pero se
// dibujaban siempre contra el techo del bloque: bajo una viga (que empieza 4/16 más arriba) o una losa de arriba se
// quedaban flotando. Ahora suben hasta tocar lo que tienen encima. Se encuentran como las de pared: probando su
// canStay con un solo bloque de piedra encima.
const HANGING = new Set();
{
  const STONE = B.STONE;
  const only = (dx, dy, dz) => (x, y, z) => (x === dx && y === dy && z === dz ? STONE : B.AIR);
  // Hueco (en dieciseisavos, de 0 a 15) entre el techo de mi bloque y la parte de abajo de lo que hay encima, mirando el
  // centro (de 6 a 10 en x y en z). 0 si es un bloque entero o no hay nada en el centro.
  // mine: las cajas de lo que cuelga; solo cuenta lo que está justo encima de ellas.
  const gapAbove = (get, x, y, z, mine) => {
    const id = get(x, y, z), n = BLOCKS[id];
    if (!n || n.shape !== 'boxes') return 0;
    const bs = n.shapeFn ? n.shapeFn(get, x, y, z, id, false) : n.boxes;
    let low = null;
    for (const { b } of bs || []) {
      if (!overXZ(b, mine)) continue;
      low = low === null ? b[1] : Math.min(low, b[1]);
    }
    return low === null ? 0 : Math.max(0, Math.min(15, Math.round(low * 16 * 4) / 4));
  };
  const cache = new Map();
  for (let id = 1; id < BLOCKS.length; id++) {
    const def = BLOCKS[id];
    if (!def || def.id !== id || !def.canStay || def.shapeFn || def.shape !== 'boxes' || !def.boxes || !def.boxes.length) continue;
    if (def.door || def.trapdoor || def.gate || def.big || def.ghost || def.siege || def.wave) continue;
    if (def.censer) continue; // el incensario y su cuerda se dibujan aparte desde la polea (ambient.js): no se puede mover
    try {
      if (def.canStay(() => B.AIR, 0, 0, 0, id) || def.canStay(only(0, -1, 0), 0, 0, 0, id) || !def.canStay(only(0, 1, 0), 0, 0, 0, id)) continue;
      if (DIR_XZ.some(([dx, dz]) => def.canStay(only(dx, 0, dz), 0, 0, 0, id))) continue;
    } catch (e) { continue; }
    const boxes = def.boxes;
    let top = 0, out = false;
    for (const { b } of boxes) { top = Math.max(top, b[4]); for (const v of b) if (v < -0.001 || v > 1.001) out = true; }
    if (out || top < 1 - 1.5 / 16) continue;                                   // tiene que llegar al techo
    HANGING.add(id);
    def.shapeFn = (get, x, y, z) => {
      const e = gapAbove(get, x, y + 1, z, boxes);
      if (!e) return boxes;
      const k = id * 64 + e * 4;
      let bs = cache.get(k);
      if (!bs) {
        const sh = e / 16;
        bs = boxes.map((bx) => { const o = bx.o || [0, 0, 0]; return Object.assign({}, bx, { b: bx.b.map((v, i) => (i % 3 === 1 ? v + sh : v)), o: [o[0], o[1] + sh, o[2]] }); });
        cache.set(k, bs);
      }
      return bs;
    };
  }
}

// ---------- Lo que se apoya en el suelo, sobre losas y cosas bajas ----------
// Una valla, un mueble, un farol... encima de una losa de abajo (o de una mesa, un cofre, una alfombra) se dibujaba
// en el bloque de encima, a la altura de siempre, flotando sobre la losa. Ahora baja hasta tocar lo que tiene debajo
// (como lo que cuelga sube hasta lo que tiene encima: HANGING). Si se apilan, bajan todas. Se quedan como están las
// piezas de construcción, que tienen que cuadrar con los bloques enteros de alrededor (losas, escaleras, rampas,
// tejados, columnas, puertas de casa, chimeneas...) y lo que va en paredes y techos.
const SETTLE = new Set();
{
  // Hueco (en dieciseisavos, de 0 a 15) entre el suelo de este bloque y lo de arriba de lo que tiene debajo, mirando el
  // centro (de 4 a 12 en x y en z). 0 si debajo hay un bloque entero, algo que no es sólido, algo que cuelga o nada en el centro.
  // mine: las cajas de lo que se apoya; solo cuenta lo que está justo debajo de ellas (baja hasta el primer punto
  // donde tocaría algo).
  const gapBelow = (get, x, y, z, mine) => {
    const id = get(x, y - 1, z), n = BLOCKS[id];
    // Lo que cuelga (un farol colgado...) no sostiene nada; y como sube hasta lo de encima, se buscarían el uno al otro.
    if (!n || !n.solid || n.shape !== 'boxes' || HANGING.has(id)) return 0;
    const bs = n.shapeFn ? n.shapeFn(get, x, y - 1, z, id, false) : n.boxes;
    let top = null;
    for (const { b } of bs || []) {
      if (!overXZ(b, mine)) continue;
      top = top === null ? b[4] : Math.max(top, b[4]);
    }
    if (top === null) return 0;
    const g = Math.round((1 - top) * 16 * 4) / 4;
    return g > 0 && g <= 15 ? g : 0;
  };
  // Lo que baja una barandilla recta (para que solo se una con las de su misma altura): lo que tiene debajo, en todo el bloque.
  PARK11.dropAt = (get, x, y, z) => (SETTLE.has(get(x, y, z)) ? gapBelow(get, x, y, z, [{ b: [0, 0, 0, 1, 1, 1] }]) : 0);
  SPEAR10.dropAt = (get, x, y, z) => (BLOCKS[get(x, y, z)].railKind === 'flat' ? gapBelow(get, x, y, z, [{ b: [0, 0, 0, 1, 1, 1] }]) : 0);
  const shifted = new WeakMap();
  const lower = (bs, g) => {
    let m = shifted.get(bs);
    if (!m) shifted.set(bs, (m = new Map()));
    let out = m.get(g);
    if (!out) {
      const sh = g / 16;
      // Lo que baja por debajo del bloque lleva la textura corrida lo mismo (si no, se leería la casilla vecina del atlas).
      out = bs.map((bx) => { const o = bx.o || [0, 0, 0]; return Object.assign({}, bx, { b: bx.b.map((v, i) => (i % 3 === 1 ? v - sh : v)), o: [o[0], o[1] - sh, o[2]] }); });
      m.set(g, out);
    }
    return out;
  };
  const SKIP = ['slab', 'vslab', 'stair', 'roof', 'ridge', 'support', 'door', 'trapdoor', 'portcullis', 'big', 'ghost', 'siege',
    'chimney', 'elevator', 'wave', 'liquid', 'panel', 'bigPainting', 'painting2', 'plant', 'mirror', 'stairRail', 'chainLike', 'stairSpear', 'stairRailing'];
  for (let id = 1; id < BLOCKS.length; id++) {
    const def = BLOCKS[id];
    if (!def || def.id !== id || def.shape !== 'boxes' || !def.boxes || !def.boxes.length) continue;
    if (SKIP.some((k) => def[k]) || WALL_SIDE.has(id) || HANGING.has(id) || /^(Losa|Escaleras|Rampa|Alero)/.test(def.name || '')) continue;
    // Solo lo que se apoya en el suelo: alguna de sus cajas empieza abajo del todo (o es una barandilla recta: una cerrada,
    // sin pilares, no tiene nada abajo del todo, pero se apoya igual).
    if (!def.boxes.some(({ b }) => b[1] < 0.01) && def.railKind !== 'flat') continue;
    SETTLE.add(id);
    const orig = def.shapeFn;
    def.shapeFn = (get, x, y, z, i, collide) => {
      const bs = orig ? orig(get, x, y, z, i, collide) : def.boxes;
      const g = gapBelow(get, x, y, z, bs);
      return g ? lower(bs, g) : bs;
    };
  }
}

buildBlockTables();
