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
      shape: 'boxes', opaque: false, blocksLight: false, cullSelf: false, connect: 'pane', joinAll: true, spearFence: true, sound: 'metal',
      boxes: spearShape(0, false), itemBoxes: spearShape(0b1010, false),
      shapeFn: (get, x, y, z, i, collide) => {
        let mask = 0, ext = null;
        for (let d = 0; d < 4; d++) {
          const nid = get(x + DIR_XZ[d][0], y, z + DIR_XZ[d][1]), n = BLOCKS[nid];
          if (!gateJoins(nid, d)) continue;
          if (n.connect || n.spearDoor || (n.shape === 'cube' && n.opaque && n.solid)) mask |= 1 << d;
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
    for (const [y0, y1] of [[1.5, 3], [9, 10.5]]) b.push([1.5, y0, 7.25, 14.5, y1, 8.75]);       // travesaños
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
          const bb = dx ? [dx > 0 ? 8 : -e, y0, 8 - w, dx > 0 ? 16 + e : 8, y1, 8 + w] : [8 - w, y0, dz > 0 ? 8 : -e, 8 + w, y1, dz > 0 ? 16 + e : 8];
          b.push(e ? { b: bb, o: [dx * e, 0, dz * e] } : bb);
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
    [5, 1, 5, 6, 8, 6], [10, 1, 5, 11, 8, 6], [5, 1, 10, 6, 8, 11], [10, 1, 10, 11, 8, 11],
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
    // punta de un poste caben cuatro. Además se dobla hacia los brazos que tenga al lado.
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
  const put = (tab, name, ids) => {
    const t = INVENTORY_TABS.find((x) => x.name === tab), g = t && t.groups && t.groups.find((x) => x.name === name);
    if (g) { g.items.push(...ids); t.items.push(...ids); }
  };
  put('Formas', 'Vallas y barrotes', [made.white.fence, made.gold.fence, made.gold.post]);
  put('Puertas y ventanas', 'Puertas', [made.white.door, made.white.low, made.gold.door, made.gold.low]);
}

// ---------- Orden del menú de farolas y verjas ----------
// Cada color se fue añadiendo al final, y las piezas blancas y doradas salían sueltas. Aquí se juntan: cada pieza
// (farol, brazo, curva, barra, poste, verja, puerta...) con todos sus colores seguidos, en el sitio donde aparecía la
// primera. Solo cambia el orden del menú, no los números de los bloques.
{
  const COLORS = [/ de hierro$/, / oxidad[oa]$/, / de fundición$/, / blanc[oa]$/, / dorad[oa]$/];
  const colorRank = (n) => { const k = COLORS.findIndex((r) => r.test(n)); return k < 0 ? 99 : k; };
  const families = {
    'Lámparas y faroles': [/^Farol (de hierro|oxidado|de fundición|blanco)$/, /^Brazo de farola /, /^Curva de farola /, /^Barra vertical de farola /],
    'Vallas y barrotes': [/^Poste de verja /, /^Verja de lanzas /],
    'Puertas': [/^Puerta de verja /, /^Puerta baja de verja /],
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
  split('Formas', 'Vallas y barrotes', [['Verjas y púas', /^(Púas|Erizo de púas|Verja de lanzas|Poste de verja)/], ['Balaustradas', /^(Balaustrada|Pilar de balaustrada)/]], 'Vallas y barandillas');
  split('Puertas y ventanas', 'Puertas', [['Puertas de verja', /^(Puerta de verja|Puerta baja de verja)/]]);
  split('Luces', 'Lámparas y faroles', [['Farolas', /^(Poste de farola|Farola\b|Farol (de hierro|oxidado|de fundición|blanco)|Brazo de farola|Curva de farola|Barra vertical de farola)/]]);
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
    'chimney', 'elevator', 'wave', 'liquid', 'panel', 'bigPainting', 'painting2', 'plant', 'mirror', 'stairRail', 'chainLike'];
  for (let id = 1; id < BLOCKS.length; id++) {
    const def = BLOCKS[id];
    if (!def || def.id !== id || def.shape !== 'boxes' || !def.boxes || !def.boxes.length) continue;
    if (SKIP.some((k) => def[k]) || WALL_SIDE.has(id) || HANGING.has(id) || /^(Losa|Escaleras|Rampa|Alero)/.test(def.name || '')) continue;
    // Solo lo que se apoya en el suelo: alguna de sus cajas empieza abajo del todo.
    if (!def.boxes.some(({ b }) => b[1] < 0.01)) continue;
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
