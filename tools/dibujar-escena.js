// Dibuja una escena de bloques (con sus formas reales) de perfil o desde arriba, en PNG, para revisar a ojo cómo encajan
// las piezas (barandillas, verjas, escaleras...) sin abrir el juego.
// Uso: node tools/dibujar-escena.js <escena> [salida.png]
//   escenas: barandilla, verja, esquina (las define abajo; añade las que necesites).
// Colores: cada bloque de un color según su tipo (escalera/suelo gris, recta azul, de escalera negra, verja verde...).
const fs = require('fs'), zlib = require('zlib'), path = require('path');
const { nuevoContexto } = require('./contexto.js');
const { ejec } = nuevoContexto();
const BLOCKS = ejec('BLOCKS');
const id = (n) => BLOCKS.findIndex((b) => b && b.name === n);

// ---------- PNG ----------
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = (buf) => { let c = -1; for (const v of buf) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (type, data) => { const t = Buffer.from(type), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(data.length); c.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([l, t, data, c]); };
const png = (w, h, px) => {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; px.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
};

// ---------- Dibujo ----------
// cells: {'x,y,z': id}. vista: 'lado' (mirando hacia z+: x a la derecha, y arriba) o 'arriba' (x a la derecha, z abajo).
// Lo más cercano a quien mira se pinta encima y algo más claro; se marca el contorno de cada caja.
function dibujar(cells, vista, color, salida, S = 64) {
  const get = (x, y, z) => cells[x + ',' + y + ',' + z] || 0;
  const boxes = [];
  for (const k in cells) {
    const [x, y, z] = k.split(',').map(Number), b = cells[k], d = BLOCKS[b];
    const bs = d.shapeFn ? d.shapeFn(get, x, y, z, b, false) : d.boxes || [{ b: [0, 0, 0, 1, 1, 1] }];
    for (const q of bs) { const v = q.b || q; boxes.push({ c: color(d, b, q), v: [x + v[0], y + v[1], z + v[2], x + v[3], y + v[4], z + v[5]] }); }
  }
  // Ejes de la imagen: (u, w) y profundidad (lo más cercano, mayor).
  const U = (v) => (vista === 'lado' ? [v[0], v[3]] : [v[0], v[3]]);
  const W = (v) => (vista === 'lado' ? [-v[4], -v[1]] : [v[2], v[5]]);
  const D = (v) => (vista === 'lado' ? -v[2] : v[4]);   // de lado mira desde z-; desde arriba, lo más alto delante
  let u0 = 1e9, u1 = -1e9, w0 = 1e9, w1 = -1e9, d0 = 1e9, d1 = -1e9;
  for (const { v } of boxes) { const [a, b] = U(v), [c, e] = W(v); u0 = Math.min(u0, a); u1 = Math.max(u1, b); w0 = Math.min(w0, c); w1 = Math.max(w1, e); d0 = Math.min(d0, D(v)); d1 = Math.max(d1, D(v)); }
  u0 = Math.floor(u0) - 0.25; w0 = Math.floor(w0) - 0.25; u1 = Math.ceil(u1) + 0.25; w1 = Math.ceil(w1) + 0.25;
  const Wd = Math.round((u1 - u0) * S), Ht = Math.round((w1 - w0) * S), px = Buffer.alloc(Wd * Ht * 3, 255);
  // Rejilla de bloques, gris claro.
  for (let y = 0; y < Ht; y++) for (let x = 0; x < Wd; x++) {
    const gu = (x / S + u0) % 1, gw = (y / S + w0) % 1;
    if (Math.abs(gu) < 0.5 / S || Math.abs(gw) < 0.5 / S || Math.abs(gu) > 1 - 0.5 / S || Math.abs(gw) > 1 - 0.5 / S) px.fill(225, (y * Wd + x) * 3, (y * Wd + x) * 3 + 3);
  }
  boxes.sort((a, b) => D(a.v) - D(b.v));
  for (const { c, v } of boxes) {
    const [a, b] = U(v), [e, f] = W(v), t = d1 > d0 ? (D(v) - d0) / (d1 - d0) : 1, k = 0.75 + 0.25 * t;
    const X0 = Math.round((a - u0) * S), X1 = Math.round((b - u0) * S), Y0 = Math.round((e - w0) * S), Y1 = Math.round((f - w0) * S);
    for (let y = Math.max(0, Y0); y < Math.min(Ht, Y1); y++) for (let x = Math.max(0, X0); x < Math.min(Wd, X1); x++) {
      const edge = x === X0 || x === X1 - 1 || y === Y0 || y === Y1 - 1, i = (y * Wd + x) * 3;
      for (let j = 0; j < 3; j++) px[i + j] = Math.round(c[j] * (edge ? 0.55 : k));
    }
  }
  fs.writeFileSync(salida, png(Wd, Ht, px));
  return salida;
}

// ---------- Escenas ----------
const SP = ejec('SPEAR10'), ESC = id('Escaleras de piedra'), PIEDRA = id('Piedra');
const color = (d, b, q) => (q && q.jet ? [150, 200, 245] : q && q.t !== undefined && d.emitter === 'fountain' ? [70, 120, 190] : q && q.t !== undefined ? [176, 124, 72] : d.benchDir !== undefined ? [60, 70, 66] : d.railKind === 'flat' ? [60, 110, 220] : d.railKind === 'stair' ? [40, 40, 40] : d.stairSpear ? [30, 140, 60]
  : d.spear ? [200, 120, 30] : d.stair ? [150, 150, 150] : [190, 175, 150]);
// Escalera de 3 escalones que sube hacia x+ (lado 1), de un rellano (x < 0, suelo a la altura 0) a otro (x > 2, a 3).
function escalera(rellanoAbajo, encimaEsc, rellanoArriba, z = 0) {
  const c = {};
  for (let x = -3; x <= -1; x++) { c[x + ',-1,' + z] = PIEDRA; if (rellanoAbajo) c[x + ',0,' + z] = rellanoAbajo; }
  for (let i = 0; i < 3; i++) { c[i + ',' + i + ',' + z] = ESC + 1; for (let y = -1; y < i; y++) c[i + ',' + y + ',' + z] = PIEDRA; if (encimaEsc) c[i + ',' + (i + 1) + ',' + z] = encimaEsc; }
  for (let x = 3; x <= 5; x++) { for (let y = -1; y <= 2; y++) c[x + ',' + y + ',' + z] = PIEDRA; if (rellanoArriba) c[x + ',3,' + z] = rellanoArriba; }
  return c;
}
// Tres bancos que se unen y uno individual, en fila a lo largo de x, con el respaldo hacia z+ (estado 2).
function bancos() {
  const c = {}, P = ejec('PARK11');
  for (let x = 0; x < 5; x++) c[x + ',0,0'] = PIEDRA;
  for (let x = 0; x < 3; x++) c[x + ',1,0'] = P.benches[0] + 2;
  c['3,1,0'] = P.singleBenches[0] + 2;
  return c;
}
function adosada() {
  const c = {}, F = ejec('PARK11.wallFountains')[0];
  for (let x = -1; x < 2; x++) c[x + ',0,0'] = PIEDRA;
  c['-1,1,0'] = PIEDRA; c['-1,2,0'] = PIEDRA; c['0,1,0'] = F + 3;
  return c;
}
const escenas = {
  barandilla: () => [escalera(SP.railings[0], SP.stairRailings[0], SP.railings[0]), 'lado'],
  verja: () => [escalera(id('Verja de lanzas de hierro'), SP.stairFences[0], id('Verja de lanzas de hierro')), 'lado'],
  // La barandilla de escalera sola, sin rellanos con barandilla: pilares en el arranque y el final.
  pilares: () => [escalera(0, SP.stairRailings[0], 0), 'lado'],
  // Rellano de 3 x 3 con barandilla recta en dos lados que forman esquina (z- y x+).
  esquina: () => {
    const c = {};
    for (let x = 0; x < 3; x++) for (let z = 0; z < 3; z++) c[x + ',0,' + z] = PIEDRA;
    for (let x = 0; x < 3; x++) c[x + ',1,0'] = SP.railings[0];
    for (let z = 1; z < 3; z++) c['2,1,' + z] = SP.railings[0] + 1;
    return [c, 'arriba'];
  },
  // Rellano de 4 x 4 rodeado de barandilla recta: cuatro esquinas curvas, sin pilares (las de las esquinas, unas en un
  // borde y otras en el otro).
  // Rellano en L (un rellano de 4 x 4 sin el cuadrado de 2 x 2 de una esquina), con barandilla recta en todo el borde:
  // esquinas hacia fuera y una hacia dentro.
  ele: () => {
    const c = {}, R = SP.railings[0];
    for (let x = 0; x < 4; x++) for (let z = 0; z < 4; z++) if (x >= 2 || z >= 2) c[x + ',0,' + z] = PIEDRA;
    c['0,1,2'] = R; c['1,1,2'] = R; c['2,1,0'] = R + 3; c['2,1,1'] = R + 3;   // los bordes de la L hacia dentro
    c['3,1,0'] = R + 1; c['3,1,1'] = R + 1; c['3,1,2'] = R + 1; c['3,1,3'] = R + 1;
    c['0,1,3'] = R + 2; c['1,1,3'] = R + 2; c['2,1,3'] = R + 2; c['0,1,2'] = R + 3;
    c['2,1,0'] = R;   // esquina de arriba a la izquierda de la parte alta: borde z- (y el x- en el de debajo)
    return [c, 'arriba'];
  },
  // Esquina puesta a mano (clic en una recta mirando a un borde perpendicular), en un rellano de 3 x 3, con rectas
  // siguiendo sus dos bordes.
  esquinaMano: () => {
    const c = {};
    for (let x = 0; x < 3; x++) for (let z = 0; z < 3; z++) c[x + ',0,' + z] = PIEDRA;
    c['0,1,0'] = SP.railings[0]; c['1,1,0'] = SP.railings[0]; c['2,1,0'] = SP.railCorners[0]; c['2,1,1'] = SP.railings[0] + 1;
    return [c, 'arriba'];
  },
  // Barandilla recta de varios bordes, cada una sola en su bloque: arriba con curvas (esquina, U, cerrada), abajo con pilares.
  formas: () => {
    const c = {}, ids = BLOCKS[SP.railings[0]].railMaskIds;
    [[3, 0], [7, 2], [15, 4]].forEach(([m, x]) => { c[x + ',0,0'] = PIEDRA; c[x + ',0,2'] = PIEDRA; c[x + ',1,0'] = ids.curve[m]; c[x + ',1,2'] = ids.post[m]; });
    return [c, 'arriba'];
  },
  // Final de un paso de un bloque de ancho: tres bloques con barandilla a los dos lados y, al final, una U (con curvas).
  paso: () => {
    const c = {}, ids = BLOCKS[SP.railings[0]].railMaskIds;
    for (let x = 0; x < 4; x++) { c[x + ',0,0'] = PIEDRA; c[x + ',1,0'] = x < 3 ? ids.curve[5] : ids.curve[7]; }
    return [c, 'arriba'];
  },
  // Bordillo en dientes de sierra (en escalera): en cada bloque, una esquina a mano (curva hacia fuera) y, entre uno y
  // otro, la curva hacia dentro.
  sierra: () => {
    const c = {}, ids = BLOCKS[SP.railings[0]].railMaskIds;
    for (let i = 0; i < 4; i++) { for (let z = i; z < 5; z++) c[i + ',0,' + z] = PIEDRA; c[i + ',1,' + i] = ids.curve[3]; }
    return [c, 'arriba'];
  },
  // Una S con codos: por el borde z- de un bloque, luego por el que comparte con el de al lado (x+) y luego por el z+ de
  // ese, que sigue en otro.
  ese: () => {
    const c = {}, R = SP.railings[0], ids = BLOCKS[R].railMaskIds;
    for (let x = -1; x < 4; x++) for (let z = 0; z < 2; z++) c[x + ',0,' + z] = PIEDRA;
    c['-1,1,0'] = R; c['0,1,0'] = R; c['1,1,0'] = ids.curve[12]; c['2,1,0'] = R + 2; c['3,1,0'] = R + 2;
    return [c, 'arriba'];
  },
  // Las mismas, con el diseño de pilar (clic derecho): pilares en las esquinas y en las uniones.
  sierraPilar: () => {
    const c = {}, ids = BLOCKS[SP.railings[0]].railMaskIds;
    for (let i = 0; i < 4; i++) { for (let z = i; z < 5; z++) c[i + ',0,' + z] = PIEDRA; c[i + ',1,' + i] = ids.post[3]; }
    return [c, 'arriba'];
  },
  esePilar: () => {
    const c = {}, R = SP.railings[0], P = BLOCKS[R].railPostBase, ids = BLOCKS[R].railMaskIds;
    for (let x = -1; x < 4; x++) for (let z = 0; z < 2; z++) c[x + ',0,' + z] = PIEDRA;
    c['-1,1,0'] = R; c['0,1,0'] = P; c['1,1,0'] = ids.post[12]; c['2,1,0'] = R + 2; c['3,1,0'] = R + 2;
    return [c, 'arriba'];
  },
  // Barandilla recta sobre suelo, sobre losas (medio bloque más arriba) y sobre bloques enteros (otro medio más): baja
  // hasta la losa, y donde cambia la altura cada tramo acaba en su pilar.
  losas: () => {
    const c = {}, R = SP.railings[0], LOSA = id('Losa de piedra');
    for (let x = 0; x < 9; x++) c[x + ',0,0'] = PIEDRA;
    for (let x = 0; x < 3; x++) c[x + ',1,0'] = R;
    for (let x = 3; x < 6; x++) { c[x + ',1,0'] = LOSA; c[x + ',2,0'] = R; }
    for (let x = 6; x < 9; x++) { c[x + ',1,0'] = PIEDRA; c[x + ',2,0'] = R; }
    return [c, 'lado'];
  },
  // Bancos de parque: tres seguidos (se unen en uno largo) y, al lado, uno individual (no se une). Desde arriba y de frente.
  bancos: () => [bancos(), 'arriba'],
  bancosFrente: () => [bancos(), 'lado'],
  // Fuente adosada a una pared (al oeste, x-): de perfil y desde arriba. El chorro sale azul claro y el agua de la pila
  // (y el caño) azul.
  adosada: () => [adosada(), 'lado'],
  adosadaArriba: () => [adosada(), 'arriba'],
  // Colgada: puesta en la pared a la altura de los ojos (con aire debajo), baja un cuarto de bloque, sin pie. Al lado, la de
  // siempre, sobre el suelo, para comparar.
  colgada: () => {
    const c = {}, F = ejec('PARK11.wallFountains')[0];
    for (let z = 0; z < 3; z += 2) { for (let x = -1; x < 2; x++) c[x + ',0,' + z] = PIEDRA; for (let y = 1; y < 4; y++) c['-1,' + y + ',' + z] = PIEDRA; }
    c['0,2,0'] = F + 3; c['0,1,2'] = F + 3;
    return [c, 'lado'];
  },
  // Fuentes: una de parque y una adosada a una pared (para ver el chorro animado con tools/capturar.js --fotogramas).
  fuentes: () => {
    const c = {}, P = ejec('PARK11');
    for (let x = -1; x < 3; x++) for (let z = -1; z < 2; z++) c[x + ',0,' + z] = PIEDRA;
    c['0,1,0'] = P.fountains[0]; c['2,1,-1'] = PIEDRA; c['2,2,-1'] = PIEDRA; c['2,1,0'] = P.wallFountains[0];
    return [c, 'arriba'];
  },
  // Bancos en L: una fila con el respaldo al norte (z-) y, en su esquina, otra hacia el sur con el respaldo al este;
  // y, al otro lado, la L al revés (respaldo al oeste).
  bancosL: () => {
    const c = {}, B0 = ejec('PARK11').benches[0];
    for (let x = -3; x < 4; x++) for (let z = 0; z < 4; z++) c[x + ',0,' + z] = PIEDRA;
    for (let x = 0; x < 3; x++) c[x + ',1,0'] = B0;          // fila, respaldo al norte (estado 0)
    for (let z = 1; z < 3; z++) c['2,1,' + z] = B0 + 1;      // hacia el sur, respaldo al este
    c['-1,1,0'] = B0; c['-2,1,0'] = B0; c['-3,1,1'] = B0 + 3; c['-3,1,2'] = B0 + 3; c['-3,1,0'] = B0;   // la L al revés
    return [c, 'arriba'];
  },
  // Escalera en L: un tramo que sube hacia x+, un rellano con la barandilla en esquina y otro tramo que sube hacia z+;
  // la barandilla, por fuera del giro.
  escaleraL: () => {
    const c = {}, R = SP.railings[0], ids = BLOCKS[R].railMaskIds, E = SP.stairRailings[0];
    for (let x = -1; x < 5; x++) for (let z = -1; z < 5; z++) c[x + ',-1,' + z] = PIEDRA;
    for (let i = 0; i < 3; i++) { c[i + ',' + i + ',0'] = ESC + 1; for (let y = 0; y < i; y++) c[i + ',' + y + ',0'] = PIEDRA; c[i + ',' + (i + 1) + ',0'] = E + 1; }
    for (let y = 0; y < 3; y++) c['3,' + y + ',0'] = PIEDRA;
    c['3,3,0'] = ids.curve[3];
    for (let i = 0; i < 3; i++) { const z = i + 1, y = 3 + i; c['3,' + y + ',' + z] = ESC + 2; for (let k = 0; k < y; k++) c['3,' + k + ',' + z] = PIEDRA; c['3,' + (y + 1) + ',' + z] = E + 2; }
    return [c, 'arriba'];
  },
  // Escalera en U: un tramo que sube hacia x+, un rellano de dos bloques con la barandilla en dos esquinas y otro tramo,
  // al lado, que vuelve hacia x-; la barandilla, por fuera.
  escaleraU: () => {
    const c = {}, R = SP.railings[0], ids = BLOCKS[R].railMaskIds, E = SP.stairRailings[0];
    for (let x = -2; x < 5; x++) for (let z = -1; z < 3; z++) c[x + ',-1,' + z] = PIEDRA;
    for (let i = 0; i < 3; i++) { c[i + ',' + i + ',0'] = ESC + 1; for (let y = 0; y < i; y++) c[i + ',' + y + ',0'] = PIEDRA; c[i + ',' + (i + 1) + ',0'] = E + 1; }
    for (let y = 0; y < 3; y++) { c['3,' + y + ',0'] = PIEDRA; c['3,' + y + ',1'] = PIEDRA; }
    c['3,3,0'] = ids.curve[3]; c['3,3,1'] = ids.curve[6];
    for (let i = 0; i < 3; i++) { const x = 2 - i, y = 3 + i; c[x + ',' + y + ',1'] = ESC + 3; for (let k = 0; k < y; k++) c[x + ',' + k + ',1'] = PIEDRA; c[x + ',' + (y + 1) + ',1'] = E + 3; }
    return [c, 'arriba'];
  },
  // Estanque con tres surtidores regulables (potencia baja, media y alta) que echan el chorro hacia x+.
  estanque: () => {
    const c = {}, J = ejec('JET11.base'), AGUA = id('Agua');
    for (let x = -5; x < 6; x++) for (let z = -3; z < 4; z++) { c[x + ',-1,' + z] = PIEDRA; c[x + ',0,' + z] = Math.abs(x) === 5 || Math.abs(z) === 3 ? PIEDRA : AGUA; }
    for (let p = 1; p < 4; p++) c['-4,0,' + (p - 2)] = J + 4 + p;
    return [c, 'arriba'];
  },
  // Estanque de dos de hondo: un surtidor regulable subido en dos tubos por encima del agua, uno cerrado sobre un tubo
  // (a ras del agua) y uno vertical en medio, también sobre un tubo; todos a potencia alta.
  surtidores: () => {
    const c = {}, J = ejec('JET11'), AGUA = id('Agua');
    for (let x = -5; x < 6; x++) for (let z = -3; z < 4; z++) {
      c[x + ',-2,' + z] = PIEDRA;
      const borde = Math.abs(x) === 5 || Math.abs(z) === 3;
      c[x + ',-1,' + z] = borde ? PIEDRA : AGUA; c[x + ',0,' + z] = borde ? PIEDRA : AGUA;
    }
    c['-4,-1,-1'] = J.pipe; c['-4,0,-1'] = J.pipe; c['-4,1,-1'] = J.base + 4 + 3;    // regulable, por encima del agua
    c['-4,-1,1'] = J.pipe; c['-4,0,1'] = J.closed.base + 4 + 3;                       // cerrado, a ras del agua
    c['2,-1,0'] = J.pipe; c['2,0,0'] = J.vertical.base + 3;                            // vertical
    return [c, 'arriba'];
  },
  // Estanque de tres de hondo con tubos desde el fondo que salen del agua: delante, los tres surtidores justo encima del
  // agua; detrás, otros tres cuatro bloques más arriba (potencia alta).
  tubos: () => {
    const c = {}, J = ejec('JET11'), AGUA = id('Agua');
    for (let x = -6; x < 7; x++) for (let z = -6; z < 7; z++) {
      c[x + ',-4,' + z] = PIEDRA;
      const borde = Math.abs(x) === 6 || Math.abs(z) === 6;
      for (let y = -3; y < 0; y++) c[x + ',' + y + ',' + z] = borde ? PIEDRA : AGUA;
    }
    const pon = (x, z, n, id) => { for (let y = -3; y < n; y++) c[x + ',' + y + ',' + z] = J.pipe; c[x + ',' + n + ',' + z] = id; };
    pon(-4, 2, 0, J.base + 4 + 3); pon(-4, 4, 0, J.closed.base + 4 + 3); pon(2, 3, 0, J.vertical.base + 3);
    pon(-4, -2, 4, J.base + 4 + 3); pon(-4, -4, 4, J.closed.base + 4 + 3); pon(2, -3, 4, J.vertical.base + 3);
    return [c, 'arriba'];
  },
  // Fuegos: una hoguera, dos braseros (de fundición y dorado) y una pira de leña sobre un pedestal de piedra (para ver la
  // luz: tools/capturar.js fuegos --noche).
  fuegos: () => {
    const c = {}, F = ejec('FIRE11');
    for (let x = -4; x < 5; x++) for (let z = -3; z < 4; z++) c[x + ',0,' + z] = PIEDRA;
    c['-3,1,0'] = ejec('B.CAMPFIRE'); c['-1,1,0'] = F.braziers[2]; c['1,1,0'] = F.braziers[4]; c['3,1,0'] = PIEDRA; c['3,2,0'] = F.pyre;
    return [c, 'arriba'];
  },
  // Puertas de palacio en una pared de piedra de catedral (con el techo a tres de alto): de izquierda a derecha, con vidriera
  // sola, con vidriera doble, acristalada de tres de alto, de cuarterones doble de tres de alto y acristalada doble.
  puertas: () => {
    const c = {}, P = ejec('DOOR11.palace'), M = ejec('DOOR_MIRROR'), CAT = id('Piedra de catedral'), f = 0;
    for (let x = -8; x < 9; x++) { for (let z = -2; z < 4; z++) c[x + ',0,' + z] = PIEDRA; for (let y = 1; y < 5; y++) c[x + ',' + y + ',0'] = CAT; }
    // (Las de dos de alto, con piedra encima, a 3.)
    const puerta = (x, base, alto) => { c[x + ',1,0'] = base + f; c[x + ',2,0'] = base + f + 8; c[x + ',3,0'] = alto === 3 ? base + f + 8 : CAT; };
    const doble = (x, base, alto) => { puerta(x, base, alto); puerta(x + 1, M.get(base), alto); };
    puerta(-7, P[0], 2); doble(-5, P[0], 2); puerta(-2, P[1], 3); doble(0, P[2], 3); doble(3, P[1], 2); puerta(6, P[2], 2);
    return [c, 'arriba'];
  },
  // Puertas dobles de las de antes (madera, con vidriera, con herrajes dorados, de mangle): las empuñaduras, junto al centro.
  puertasDobles: () => {
    const c = {}, M = ejec('DOOR_MIRROR'), CAT = id('Piedra de catedral'), f = 0;
    const bases = ['Puerta de madera', 'Puerta con vidriera', 'Puerta con herrajes dorados', 'Puerta de mangle'].map(id);
    for (let x = -6; x < 7; x++) { for (let z = -2; z < 4; z++) c[x + ',0,' + z] = PIEDRA; for (let y = 1; y < 4; y++) c[x + ',' + y + ',0'] = CAT; }
    bases.forEach((b, i) => { const x = -5 + i * 3; c[x + ',1,0'] = b + f; c[x + ',2,0'] = b + f + 8; c[(x + 1) + ',1,0'] = M.get(b) + f; c[(x + 1) + ',2,0'] = M.get(b) + f + 8; });
    return [c, 'arriba'];
  },
  // Puertas anchas (varias en fila: dos hojas) en una pared de piedra de catedral, para verlas por delante y por detrás: de
  // izquierda a derecha, de cuarterones de cuatro (dos y dos), de madera de tres (hoja y media), medieval de cuatro,
  // acristalada doble de tres de alto y verde de tres.
  puertasAnchas: (abiertas = false) => {
    const c = {}, M = ejec('DOOR_MIRROR'), CAT = id('Piedra de catedral'), f = abiertas ? 4 : 0;
    for (let x = -11; x < 13; x++) { for (let z = -3; z < 4; z++) c[x + ',0,' + z] = PIEDRA; for (let y = 1; y < 5; y++) c[x + ',' + y + ',0'] = CAT; }
    const fila = (x0, nombre, n, alto) => {
      const b = id(nombre), m = M.get(b), half = Math.ceil(n / 2);
      for (let i = 0; i < n; i++) { const base = i < half ? b : m, x = x0 + i; c[x + ',1,0'] = base + f; for (let y = 2; y <= alto; y++) c[x + ',' + y + ',0'] = base + f + 8; }
    };
    fila(-10, 'Puerta blanca de cuarterones', 4, 2); fila(-5, 'Puerta de madera', 3, 2); fila(-1, 'Puerta medieval de roble', 4, 2);
    fila(4, 'Puerta blanca acristalada', 2, 3); fila(7, 'Puerta verde', 3, 2); fila(11, 'Puerta de hierro', 1, 2);
    return [c, 'arriba'];
  },
  // Las mismas, abiertas.
  puertasAbiertas: () => escenas.puertasAnchas(true),
  // Portones blancos en arco en una pared de piedra de catedral: grande de medio punto y apuntado, mediano de medio punto
  // y apuntado, y el mediano de medio punto abierto.
  portones: () => {
    const c = {}, G = ejec('PALACE11.gates'), BL = ejec('BLOCKS'), bigCells = ejec('bigCells'), CAT = id('Piedra de catedral');
    for (let x = -14; x < 12; x++) { for (let z = -4; z < 4; z++) c[x + ',0,' + z] = PIEDRA; for (let y = 1; y < 7; y++) c[x + ',' + y + ',0'] = CAT; }
    const porton = (x0, g, open) => {
      const spec = BL[g].bigItem;
      for (let j = 0; j < spec.h; j++) for (let i = 0; i < spec.W; i++) delete c[(x0 + i) + ',' + (1 + j) + ',0'];
      for (const side of [0, 1]) for (const [x, y, z, k] of bigCells(spec, side ? x0 + spec.W - 1 : x0, 1, 0, 0, side, open)) c[x + ',' + y + ',' + z] = k;
    };
    porton(-13, G[0], false); porton(-8, G[1], false); porton(-3, G[2], false); porton(0, G[3], false); porton(5, G[2], true);
    return [c, 'arriba'];
  },
  // Vidrieras nuevas en una pared: los bloques (fila de abajo), los paneles (en medio) y cuatro de palacio juntas.
  vidrieras: () => {
    const c = {}, Wn = ejec('PALACE11.windows'), Pn = ejec('PALACE11.panes'), CAT = id('Piedra de catedral');
    for (let x = -9; x < 10; x++) { for (let z = -3; z < 4; z++) c[x + ',0,' + z] = PIEDRA; for (let y = 1; y < 7; y++) c[x + ',' + y + ',0'] = CAT; }
    Wn.forEach((w, i) => { c[(-8 + i) + ',2,0'] = w; c[(-8 + i) + ',4,0'] = Pn[i]; });
    for (const [x, y] of [[2, 2], [3, 2], [2, 3], [3, 3]]) c[x + ',' + y + ',0'] = Wn[0];
    for (let x = 5; x < 9; x++) for (let y = 2; y < 5; y++) c[x + ',' + y + ',0'] = Pn[6];
    for (let x = 5; x < 9; x++) c[x + ',5,0'] = id('Panel de cristal');
    return [c, 'arriba'];
  },
  // Columnas de piedra de catedral (en medio y a la derecha) junto a las blancas (a la izquierda), delante de un muro de
  // piedra de catedral.
  columnas: () => {
    const c = {}, K = ejec('COLUMN11'), CAT = id('Piedra de catedral'), blancas = [id('Basa de columna'), id('Fuste de columna'), id('Capitel de columna')];
    for (let x = -6; x < 7; x++) { for (let z = -3; z < 4; z++) c[x + ',0,' + z] = PIEDRA; for (let y = 1; y < 7; y++) c[x + ',' + y + ',-2'] = CAT; }
    const columna = (x, [ba, fu, ca]) => { c[x + ',1,0'] = ba; c[x + ',2,0'] = fu; c[x + ',3,0'] = fu; c[x + ',4,0'] = ca; };
    columna(-4, blancas); columna(0, K); columna(4, K);
    return [c, 'arriba'];
  },
  // Curvas de farola puestas contra un muro (brazos de pared), con un farol colgado debajo de cada una: de hierro, blanca
  // y de fundición; y una sin farol.
  brazosPared: () => {
    const c = {}, CAT = id('Piedra de catedral'), H = ejec('IRONWORK10.hanging');
    for (let x = -5; x < 6; x++) { for (let z = -3; z < 5; z++) c[x + ',0,' + z] = PIEDRA; for (let y = 1; y < 6; y++) c[x + ',' + y + ',0'] = CAT; }
    // Tramo hacia z+ (hacia quien la pone, delante del muro): estado + 4.
    [['Curva de farola de hierro', 'Farol de hierro'], ['Curva de farola blanca', 'Farol blanco'], ['Curva de farola de fundición', 'Farol de fundición'], ['Curva de farola negra', null]].forEach(([cu, fa], i) => {
      const x = -4 + i * 3; c[x + ',3,1'] = id(cu) + 4;
      if (fa) c[x + ',2,1'] = H.find((h) => BLOCKS[h].item === id(fa));
    });
    return [c, 'arriba'];
  },
  anillo: () => {
    const c = {}, R = SP.railings[0];
    for (let x = 0; x < 4; x++) for (let z = 0; z < 4; z++) c[x + ',0,' + z] = PIEDRA;
    for (let i = 1; i < 3; i++) { c[i + ',1,0'] = R; c['3,1,' + i] = R + 1; c[i + ',1,3'] = R + 2; c['0,1,' + i] = R + 3; }
    c['0,1,0'] = R; c['3,1,0'] = R + 1; c['3,1,3'] = R + 1; c['0,1,3'] = R + 2;
    return [c, 'arriba'];
  },
  // Versión 11: plantas en macetas. Fila de delante, bajas en las cinco macetas; detrás, altas y muy altas; y una
  // maceta colgante bajo una viga de piedra.
  // Versión 11: las macetas añadidas después, cada una con una planta: delante las pequeñas; detrás las grandes con
  // árboles y plantas de jardín; y la colgante de cerámica bajo una viga.
  // capturar.js macetas11b --vistas=0 --objetivo=0,1,0 --desde=0.1,0.35,-1 --distancia=11
  macetas11b: () => {
    const c = {}, pf = (p, k) => ejec(`potFor(${p}, ${k})`), C2 = ejec('V11.containers2');
    for (let x = -8; x < 9; x++) for (let z = -3; z < 4; z++) c[x + ',0,' + z] = PIEDRA;
    [['Monstera', 0], ['Geranio rojo', 1], ['Lavanda', 2], ['Hortensia azul', 3], ['Petunia', 4]].forEach(([n, k], i) => { c[(-6 + i * 3) + ',1,-1'] = pf(id(n), C2[k]); });
    [['Cerezo en flor', 5], ['Rododendro', 6], ['Naranjo', 7], ['Magnolio', 7]].forEach(([n, k], i) => { c[(-6 + i * 4) + ',1,2'] = pf(id(n), C2[k]); });
    for (let x = 5; x < 9; x++) c[x + ',4,-3'] = PIEDRA;
    c['6,3,-3'] = pf(id('Potos'), C2[8]); c['7,3,-3'] = pf(id('Hiedra colgante'), C2[8]);
    return [c, 'arriba'];
  },
  macetas: () => {
    const c = {}, V = ejec('V11'), pf = (p, k) => ejec(`potFor(${p}, ${k})`);
    const P = (n) => id(n);
    for (let x = -7; x < 8; x++) for (let z = -3; z < 4; z++) c[x + ',0,' + z] = PIEDRA;
    const pots = [ejec('DECOR2.pot'), ...V.containers];
    ['Geranio rojo', 'Hortensia azul', 'Suculenta', 'Petunia', 'Albahaca'].forEach((n, i) => { c[(-6 + i * 3) + ',1,2'] = pf(P(n), pots[i]); });
    ['Monstera', 'Sansevieria', 'Ave del paraíso', 'Rosal', 'Laurel en bola', 'Bambú de la suerte', 'Papiro'].forEach((n, i) => { c[(-6 + i * 2) + ',1,0'] = pf(P(n), pots[i % 5]); });
    ['Ficus', 'Palmera kentia', 'Olivo', 'Limonero', 'Ciprés', 'Boj en espiral', 'Yuca', 'Drácena', 'Cactus columnar', 'Bambú'].forEach((n, i) => { c[(-7 + i * 1.5 | 0) + ',1,-2'] = pf(P(n), pots[1 + (i % 4)]); });
    for (let x = 4; x < 8; x++) c[x + ',4,3'] = PIEDRA;
    ['Hiedra colgante', 'Potos', 'Helecho de Boston', 'Cinta'].forEach((n, i) => { c[(4 + i) + ',3,3'] = pf(P(n), V.hanging); });
    return [c, 'arriba'];
  },
  // Versión 11: las enredaderas en una pared de piedra (tres de alto), una por columna.
  enredaderas: () => {
    const c = {}, V = ejec('V11');
    for (let x = -5; x < 5; x++) { for (let z = -1; z < 4; z++) c[x + ',0,' + z] = PIEDRA; for (let y = 1; y < 4; y++) c[x + ',' + y + ',0'] = PIEDRA; }
    V.vines.forEach((v, i) => { for (let y = 1; y < 4; y++) c[(-5 + i) + ',' + y + ',1'] = v; });
    return [c, 'arriba'];
  },
  // Versión 11: un tejado a dos aguas de cada material nuevo, con remates en la cumbrera.
  tejados11: () => {
    const c = {}, V = ejec('V11');
    for (let x = -11; x < 12; x++) for (let z = -3; z < 4; z++) c[x + ',0,' + z] = PIEDRA;
    V.roofs.forEach((r, i) => {
      const x = -11 + i * 3;
      for (let z = -2; z < 3; z++) { c[x + ',1,' + z] = r.steep + 1; c[(x + 2) + ',1,' + z] = r.steep + 3; c[(x + 1) + ',1,' + z] = r.mat; c[(x + 1) + ',2,' + z] = r.ridge + 1; }
      c[(x + 1) + ',3,-2'] = V.finials[i % V.finials.length];
      c[(x + 1) + ',3,0'] = V.finials[(i * 6 + 5) % V.finials.length];
    });
    return [c, 'arriba'];
  },
  // Versión 11: chimeneas de ladrillo de toba y de piedra de catedral, cada una con una hoguera debajo: dos tramos de
  // conducto y un remate (abierto en una y con tapa en otra), de cada material.
  chimeneas11: () => {
    const c = {}, V = ejec('V11').chimneys, FUEGO = ejec('B.CAMPFIRE');
    for (let x = -4; x < 5; x++) for (let z = -2; z < 3; z++) c[x + ',0,' + z] = PIEDRA;
    [[V[0], V[1]], [V[0], V[2]], [V[3], V[4]], [V[3], V[5]]].forEach(([tubo, remate], i) => {
      const x = -3 + i * 2;
      c[x + ',1,0'] = FUEGO; c[x + ',2,0'] = tubo; c[x + ',3,0'] = tubo; c[x + ',4,0'] = remate;
    });
    return [c, 'arriba'];
  },
  // Versión 11: dos salas pintadas, abiertas por delante (z-): a la izquierda una de palacio (boiserie abajo, papel de
  // flor de lis arriba, parqué de Versalles y casetones dorados) y a la derecha una de castillo (sillería, tapiz,
  // losas y lacería de madera). El tercer elemento es la pintura de las caras: [[x, y, z, cara, pintura], ...].
  // Mejor desde dentro: capturar.js salas --vistas=0 --objetivo=-5,2,5 --desde=0.2,0.1,-1 --distancia=5
  salas: () => {
    const c = {}, paint = [];
    const sala = (x0, abajo, arriba, suelo, techo) => {
      for (let x = x0 - 4; x <= x0 + 4; x++) for (let z = 0; z <= 6; z++) { c[x + ',0,' + z] = PIEDRA; c[x + ',5,' + z] = PIEDRA; }
      for (let y = 1; y < 5; y++) { for (let z = 0; z <= 6; z++) { c[(x0 - 4) + ',' + y + ',' + z] = PIEDRA; c[(x0 + 4) + ',' + y + ',' + z] = PIEDRA; } for (let x = x0 - 4; x <= x0 + 4; x++) c[x + ',' + y + ',6'] = PIEDRA; }
      for (let x = x0 - 3; x <= x0 + 3; x++) for (let z = 0; z <= 5; z++) { paint.push([x, 0, z, 2, suelo], [x, 5, z, 3, techo]); }
      for (let y = 1; y < 5; y++) {
        const p = y === 1 ? abajo : arriba;
        for (let x = x0 - 3; x <= x0 + 3; x++) paint.push([x, y, 6, 5, p]);
        for (let z = 0; z <= 5; z++) paint.push([x0 - 4, y, z, 0, p], [x0 + 4, y, z, 1, p]);
      }
    };
    sala(-5, id('Boiserie blanca y oro'), id('Papel de flor de lis azul y oro'), id('Parqué de Versalles'), id('Casetones dorados'));
    sala(5, id('Chapado de sillería'), id('Tapiz de verdura'), id('Losas de castillo'), id('Lacería de madera'));
    sala(15, id('Boiserie blanca y oro'), id('Pintura blanco roto'), id('Mármol ajedrezado'), id('Artesonado blanco y oro'));
    return [c, 'arriba', paint];
  },
  // Versión 11: los techos, en franjas de tres de ancho bajo una losa de piedra, para compararlos desde abajo:
  // capturar.js techos11 --vistas=0 --objetivo=0,4,0 --desde=0,-1,-0.5 --distancia=4
  techos11: () => {
    const c = {}, paint = [];
    const techos = ['Artesonado blanco', 'Artesonado blanco y oro', 'Casetones de escayola', 'Artesonado de madera'].map(id);
    for (let x = -6; x < 6; x++) for (let z = -3; z < 4; z++) { c[x + ',0,' + z] = PIEDRA; c[x + ',5,' + z] = PIEDRA; paint.push([x, 5, z, 3, techos[Math.floor((x + 6) / 3)]]); }
    for (const [x, z] of [[-6, -3], [5, -3], [-6, 3], [5, 3]]) for (let y = 1; y < 5; y++) c[x + ',' + y + ',' + z] = PIEDRA;
    return [c, 'arriba', paint];
  },
  // Versión 11: suelos de mármol gris junto a la terracota vidriada gris claro, en franjas de tres: terracota, mármol gris
  // con rombos y suelo de mármol gris. capturar.js suelos11 --vistas=0 --objetivo=0,0,0 --desde=0,1,-0.7 --distancia=6
  suelos11: () => {
    const c = {}, paint = [], TV = id('Terracota vidriada gris claro');
    const marmoles = [0, id('Mármol gris con rombos'), id('Suelo de mármol gris')];
    for (let x = -4; x < 5; x++) for (let z = -3; z < 4; z++) {
      const k = Math.floor((x + 4) / 3);
      c[x + ',0,' + z] = k === 0 ? TV : PIEDRA;
      if (k) paint.push([x, 0, z, 2, marmoles[k]]);
    }
    return [c, 'arriba', paint];
  },
  // Versión 11: escalera pintada, de 3 de ancho y 4 peldaños que suben hacia x+, con huellas de mármol blanco, tabicas
  // blancas y la zanca (el lado z-) con papel de rayas; abajo, un rellano de losas con moqueta roja, y arriba, otro.
  // capturar.js escalera11 --vistas=0 --objetivo=1,2,0 --desde=-1,0.7,-0.8 --distancia=8
  escalera11: () => {
    const c = {}, paint = [], MARMOL = id('Suelo de mármol blanco'), BLANCA = id('Pintura blanca'), RAYAS = id('Papel de rayas crema y oro');
    const MOQUETA = id('Moqueta roja'), LOSA = id('Losa de piedra');
    for (let z = -1; z <= 1; z++) {
      for (let x = -3; x < 0; x++) { c[x + ',0,' + z] = LOSA; paint.push([x, 0, z, 2, MOQUETA]); }
      for (let i = 0; i < 4; i++) {
        for (let y = 0; y < i; y++) c[i + ',' + y + ',' + z] = PIEDRA;
        c[i + ',' + i + ',' + z] = ESC + 1;
        paint.push([i, i, z, 2, MARMOL], [i, i, z, 1, BLANCA]);
        if (z === -1) paint.push([i, i, z, 5, RAYAS]);
      }
      for (let x = 4; x < 7; x++) { for (let y = 0; y < 4; y++) c[x + ',' + y + ',' + z] = PIEDRA; c[x + ',4,' + z] = LOSA; paint.push([x, 4, z, 2, MOQUETA]); }
    }
    return [c, 'arriba', paint];
  },
  // Versión 11: los revestimientos añadidos después, uno por columna (2 de ancho, 3 de alto) en una pared que mira a z-.
  // capturar.js revestimientos11 --vistas=0 --objetivo=0,2,0 --desde=0,0.15,-1 --distancia=12
  revestimientos11: () => {
    const c = {}, paint = [];
    const r = ['Ladrillo visto', 'Ladrillo pintado de blanco', 'Piedra de río', 'Machihembrado de madera', 'Machihembrado blanco',
      'Mosaico de vidrio azul', 'Capitoné de terciopelo rojo', 'Capitoné de terciopelo verde', 'Hormigón visto', 'Corcho'].map(id);
    r.forEach((p, i) => { for (let dx = 0; dx < 2; dx++) for (let y = 1; y < 4; y++) { const x = -10 + i * 2 + dx; c[x + ',' + y + ',0'] = PIEDRA; c[x + ',0,0'] = PIEDRA; c[x + ',0,-1'] = PIEDRA; paint.push([x, y, 0, 5, p]); } });
    return [c, 'arriba', paint];
  },
  // Versión 11: los techos añadidos después, en franjas de 2 de ancho bajo una losa de piedra, para verlos desde abajo.
  // capturar.js techos11b --vistas=0 --objetivo=0,4,0 --desde=0,-1,-0.6 --distancia=4
  // Versión 11: motivos grandes y capas de desgaste. En el suelo (3 x 3 cada uno, centrados como al pintarlos agachado):
  // rosa de los vientos, alfombra persa y mosaico romano. En una pared que mira a z- (z = 4): escudo heráldico y entramado
  // (2 x 2), y debajo, sobre revoco blanco, las diez capas de desgaste (una por bloque).
  // capturar.js motivos11 --vistas=0 --objetivo=0,1,0 --desde=0.1,0.55,-1 --distancia=12
  motivos11: () => {
    const c = {}, paint = [], PVm = (id, sub, decal) => id + sub * 262144 + (decal || 0) * 4194304;
    const big = (name, cells, f, n) => { const p = id(name), subs = ejec('bigSubs(' + JSON.stringify(cells) + ', ' + f + ', ' + n + ')'); cells.forEach(([x, y, z], i) => paint.push([x, y, z, f, PVm(p, subs[i])])); };
    for (let x = -7; x < 8; x++) for (let z = -2; z < 4; z++) c[x + ',0,' + z] = PIEDRA;
    const sq = (x0) => { const l = []; for (let x = x0; x < x0 + 3; x++) for (let z = -1; z < 2; z++) l.push([x, 0, z]); return l; };
    big('Rosa de los vientos', sq(-6), 2, 3); big('Alfombra persa', sq(-1), 2, 3); big('Mosaico romano', sq(4), 2, 3);
    for (let x = -7; x < 8; x++) for (let y = 1; y < 5; y++) c[x + ',' + y + ',4'] = PIEDRA;
    const wall = (x0, y0) => { const l = []; for (let x = x0; x < x0 + 2; x++) for (let y = y0; y < y0 + 2; y++) l.push([x, y, 4]); return l; };
    big('Escudo heráldico', wall(-6, 3), 5, 2); big('Entramado pintado', wall(-3, 3), 5, 2);
    const decals = ['Musgo', 'Manchas de humedad', 'Desconchón', 'Hollín', 'Grietas', 'Óxido', 'Suciedad', 'Cartel pegado', 'Hiedra pintada', 'Pintada'].map(id);
    const REV = id('Revoco blanco');
    for (let x = -7; x < 8; x++) for (let y = 1; y < 3; y++) paint.push([x, y, 4, 5, PVm(REV, 0, y === 1 && x > -6 && x < 5 ? decals[x + 5] : 0)]);
    return [c, 'arriba', paint];
  },
  // Versión 11: los motivos grandes añadidos después. En el suelo, dos filas de 3 x 3 (olas, bizantino, zellige,
  // laberinto; opus sectile, ajedrez de 2 x 2, alfombra azul y los tres mosaicos pequeños); en una pared que mira a z-
  // (z = 5): rosetón gótico, paisaje, pavo real, florero y mapamundi.
  // capturar.js motivos11b --vistas=0 --objetivo=0,1,0 --desde=0,0.9,-1 --distancia=17
  motivos11b: () => {
    const c = {}, paint = [];
    const big = (name, cells, f, n) => { const p = id(name), subs = ejec('bigSubs(' + JSON.stringify(cells) + ', ' + f + ', ' + n + ')'); cells.forEach(([x, y, z], i) => paint.push([x, y, z, f, p + subs[i] * 262144])); };
    for (let x = -10; x < 10; x++) for (let z = -6; z < 5; z++) c[x + ',0,' + z] = PIEDRA;
    const sq = (x0, z0, n) => { const l = []; for (let x = x0; x < x0 + n; x++) for (let z = z0; z < z0 + n; z++) l.push([x, 0, z]); return l; };
    ['Mosaico de olas', 'Mosaico bizantino', 'Zellige', 'Laberinto romano'].forEach((nm, i) => big(nm, sq(-9 + i * 5, -5, 3), 2, 3));
    big('Opus sectile', sq(-9, 0, 3), 2, 3); big('Tablero de ajedrez', sq(-4, 0, 2), 2, 2); big('Alfombra de medallón azul', sq(0, 0, 3), 2, 3);
    ['Mosaico de teselas', 'Mosaico hexagonal', 'Mosaico ajedrezado menudo'].forEach((nm, i) => sq(5 + i, 0, 1).concat(sq(5 + i, 1, 1), sq(5 + i, 2, 1)).forEach(([x, y, z]) => paint.push([x, y, z, 2, id(nm)])));
    for (let x = -10; x < 10; x++) for (let y = 1; y < 5; y++) c[x + ',' + y + ',5'] = PIEDRA;
    const wall = (x0) => { const l = []; for (let x = x0; x < x0 + 3; x++) for (let y = 1; y < 4; y++) l.push([x, y, 5]); return l; };
    ['Rosetón gótico', 'Mural de paisaje', 'Pavo real', 'Panel de azulejos con florero', 'Mapamundi'].forEach((nm, i) => big(nm, wall(-9 + i * 4), 5, 3));
    return [c, 'arriba', paint];
  },
  // Versión 11: los techos añadidos al final, desde abajo: en franjas de 2 de ancho los siete de un bloque y, al lado, los
  // tres motivos grandes (bóveda de crucería, lucernario y cúpula de casetones).
  // capturar.js techos11c --vistas=0 --objetivo=0,5,0 --desde=0,-1,-0.25 --distancia=4.2
  techos11c: () => {
    const c = {}, paint = [];
    const small = ['Casetones de madera oscura', 'Casetones rojos y oro', 'Techo de lamas blancas', 'Artesonado mudéjar policromado',
      'Techo de cristal emplomado', 'Techo de tela drapeada', 'Techo de escayola con cenefa'].map(id);
    for (let x = -9; x < 10; x++) for (let z = -5; z < 5; z++) c[x + ',6,' + z] = PIEDRA;
    small.forEach((p, i) => { for (let x = -9 + i * 2; x < -7 + i * 2; x++) for (let z = -5; z < -1; z++) paint.push([x, 6, z, 3, p]); });
    ['Bóveda de crucería pintada', 'Lucernario pintado', 'Cúpula de casetones'].forEach((nm, i) => {
      const cells = []; for (let x = -8 + i * 6; x < -5 + i * 6; x++) for (let z = 1; z < 4; z++) cells.push([x, 6, z]);
      const p = id(nm), subs = ejec('bigSubs(' + JSON.stringify(cells) + ', 3, 3)');
      cells.forEach(([x, y, z], k) => paint.push([x, y, z, 3, p + subs[k] * 262144]));
    });
    return [c, 'arriba', paint];
  },
  // Versión 11: los motivos grandes de techo (rosetón de escayola y fresco de nubes, 3 x 3 cada uno), desde abajo.
  // capturar.js motivosTecho11 --vistas=0 --objetivo=0,4,0 --desde=0,-1,-0.4 --distancia=3.6
  motivosTecho11: () => {
    const c = {}, paint = [];
    for (let x = -4; x < 4; x++) for (let z = -2; z < 3; z++) { c[x + ',0,' + z] = PIEDRA; c[x + ',5,' + z] = PIEDRA; }
    for (const [x, z] of [[-4, -2], [3, -2], [-4, 2], [3, 2]]) for (let y = 1; y < 5; y++) c[x + ',' + y + ',' + z] = PIEDRA;
    for (const [name, x0] of [['Rosetón de escayola', -4], ['Fresco de nubes', 0]]) {
      const cells = []; for (let x = x0; x < x0 + 3; x++) for (let z = -1; z < 2; z++) cells.push([x, 5, z]);
      const p = id(name), subs = ejec('bigSubs(' + JSON.stringify(cells) + ', 3, 3)');
      cells.forEach(([x, y, z], i) => paint.push([x, y, z, 3, p + subs[i] * 262144]));
    }
    return [c, 'arriba', paint];
  },
  // Versión 11: piezas con forma pintadas: tres fustes de columna en mármol verde, un muro con revoco rosa, una valla de
  // pintura blanca, un tejado de madera con pintura azul y, en el suelo, parqué en espiga sin girar y girado 90°.
  // capturar.js formas11 --vistas=0 --objetivo=0,1,0 --desde=0.4,0.6,-1 --distancia=9
  // Versión 11: jardín. Al fondo (z = 4), un seto de boj de 2 de alto con remate redondeado y un arco para pasar; delante
  // (z = 2), una valla con un seto fino de tejo detrás (z = 3); a los lados, conos de topiaria (base, medio, punta) y bolas
  // sobre setos bajos; y en fila (z = -1 y -3), las plantas grandes de jardín sobre hierba.
  // capturar.js jardin11 --vistas=0 --objetivo=0,1,1 --desde=0.2,0.45,-1 --distancia=13
  // Versión 11: árboles pequeños (fila de atrás), flores grandes (delante) y topiaria sobre tronco (bola en un tronco;
  // cono en dos troncos) a los lados. capturar.js jardin11b --vistas=0 --objetivo=0,1.5,0 --desde=0.15,0.35,-1 --distancia=14
  // Versión 11: los apliques de dos velas en todos sus acabados, en una pared (z = 2) con boiserie y papel.
  // capturar.js apliques11 --vistas=0 --objetivo=0,2,1 --desde=0,0.1,-1 --distancia=9 --noche
  apliques11: () => {
    const c = {}, paint = [];
    for (let x = -9; x < 10; x++) { for (let z = -2; z < 2; z++) c[x + ',0,' + z] = PIEDRA; for (let y = 1; y < 5; y++) { c[x + ',' + y + ',2'] = PIEDRA; paint.push([x, y, 2, 5, id(y === 1 ? 'Boiserie blanca y oro' : 'Papel adamascado rojo')]); } }
    ['dorado', 'de plata', 'de bronce', 'de latón', 'de cobre', 'de hierro forjado', 'blanco', 'blanco y oro'].forEach((m, i) => { c[(-7 + i * 2) + ',2,1'] = id('Aplique ' + m + ' de dos velas') + 2; });
    return [c, 'arriba', paint];
  },
  // Versión 11: lámparas nuevas en una sala sin pared delantera (techo en y = 7, pared del fondo en z = 5): colgantes del
  // techo, dos lámparas de araña armadas por piezas (dorada con cuatro brazos y cascada; de hierro con dos brazos), las de
  // pared en la del fondo y las de pie en el suelo.
  // capturar.js lamparas11 --vistas=0 --objetivo=0,3,1 --desde=0,0.1,-1 --distancia=14 (y --noche)
  lamparas11: () => {
    const c = {};
    for (let x = -11; x < 12; x++) for (let z = -3; z < 6; z++) { c[x + ',0,' + z] = PIEDRA; c[x + ',7,' + z] = PIEDRA; }
    for (let x = -11; x < 12; x++) for (let y = 1; y < 7; y++) c[x + ',' + y + ',5'] = PIEDRA;
    ['Lámpara de araña de cristal', 'Corona de luz de hierro', 'Farolillo de papel rojo', 'Farolillo de papel blanco', 'Farolillo de papel amarillo', 'Globo de cristal colgante', 'Lámpara de mezquita']
      .forEach((n, i) => { c[(-10 + i * 3) + ',6,2'] = id(n); });
    // Lámpara de araña dorada: florón, tallo, cascada, corona con 4 brazos y remate (en x = -6, z = -1).
    const ch = (m, x, z, arms) => {
      c[x + ',6,' + z] = id('Florón de techo de lámpara de araña ' + m); c[x + ',5,' + z] = id('Tallo de lámpara de araña ' + m);
      if (m === 'dorada') c[x + ',4,' + z] = id('Cascada de cristales de lámpara de araña dorada'); else c[x + ',4,' + z] = id('Tallo de lámpara de araña ' + m);
      c[x + ',3,' + z] = id('Corona de lámpara de araña ' + m); c[x + ',2,' + z] = id('Remate de lámpara de araña ' + m);
      const arm = id('Brazo de lámpara de araña ' + m);
      // El brazo en x+1 tiene la corona en x-1 (lado 3); en x-1, en x+1 (lado 1); en z+1, en z-1 (lado 0); en z-1, en z+1 (lado 2).
      [[1, 0, 3], [-1, 0, 1], [0, 1, 0], [0, -1, 2]].slice(0, arms).forEach(([dx, dz, s]) => { c[(x + dx) + ',3,' + (z + dz)] = arm + s; });
    };
    ch('dorada', -6, -1, 4); ch('de hierro', 6, -1, 2);
    const wall = (n, x) => { c[x + ',3,4'] = id(n) + 2; };   // en la pared de z = 5 (lado 2: pared en z+)
    wall('Aplique dorado de dos velas', -8); wall('Farol de pared negro', -4); wall('Hachero de pared', 0);
    ['Candelabro de pie dorado', 'Hachero de pie', 'Lámpara de aceite', 'Farol de mano', 'Lámpara de pie de latón'].forEach((n, i) => { c[(2 + i * 2) + ',1,3'] = id(n); });
    return [c, 'arriba'];
  },
  // Versión 11: arcos de seto por piezas en un seto de boj de 5 de alto (a lo largo de x), de izquierda a derecha según se
  // mira desde z-: paso de 2 (dos medios arcos), de 3 (con una clave), de 4 (dos medios arcos grandes) y de 6 (con dos
  // claves). capturar.js arcos11 --vistas=0 --objetivo=0,3,0 --desde=0,0.1,-1 --distancia=16
  arcos11: () => {
    const c = {}, HIERBA = id('Bloque de hierba'), SB = id('Seto de boj');
    const M = id('Medio arco de seto de boj'), CL = id('Clave de arco de seto de boj');
    const GA = id('Medio arco grande de seto de boj (abajo)'), GR = id('Medio arco grande de seto de boj (arriba)'), GC = id('Medio arco grande de seto de boj (arriba, hacia el centro)');
    for (let x = -14; x < 15; x++) { for (let z = -3; z < 3; z++) c[x + ',0,' + z] = HIERBA; for (let y = 1; y < 6; y++) c[x + ',' + y + ',0'] = SB; }
    const hole = (x0, w, h) => { for (let x = x0; x < x0 + w; x++) for (let y = 1; y <= h; y++) delete c[x + ',' + y + ',0']; };
    // Paso de 2: hueco de 2 de ancho y 2 de alto; los medios arcos, encima (y = 3).
    hole(-12, 2, 3); c['-12,3,0'] = M; c['-11,3,0'] = M;
    // Paso de 3: medio arco, clave y medio arco.
    hole(-8, 3, 3); c['-8,3,0'] = M; c['-7,3,0'] = CL; c['-6,3,0'] = M;
    // Paso de 4: dos medios arcos grandes (abajo en y = 3; arriba en y = 4).
    hole(-3, 4, 4); [[-3, GA, GR], [-2, 0, GC], [-1, 0, GC], [0, GA, GR]].forEach(([x, a, b]) => { if (a) c[x + ',3,0'] = a; c[x + ',4,0'] = b; });
    // Paso de 6: dos medios arcos grandes con dos claves en medio.
    hole(4, 6, 4); [[4, GA, GR], [5, 0, GC], [6, 0, CL], [7, 0, CL], [8, 0, GC], [9, GA, GR]].forEach(([x, a, b]) => { if (a) c[x + ',3,0'] = a; c[x + ',4,0'] = b; });
    return [c, 'arriba'];
  },
  // Versión 11: plantas que crecen al apilarlas, para ver el detalle de cada tamaño: hortensia en mata y cerezo en flor,
  // solos, de 2 y de 3 (y la hortensia de 5), en fila.
  // capturar.js crecer11 --vistas=0 --objetivo=0,3,0 --desde=0,0.15,-1 --distancia=13
  crecer11: () => {
    const c = {}, HIERBA = id('Bloque de hierba'), HO = id('Hortensia en mata'), CE = id('Cerezo en flor');
    for (let x = -12; x < 13; x++) for (let z = -2; z < 3; z++) c[x + ',0,' + z] = HIERBA;
    [[-11, HO, 1], [-8, HO, 2], [-4, HO, 3], [1, HO, 5], [6, CE, 1], [10, CE, 3]].forEach(([x, p, k]) => { for (let y = 1; y <= k; y++) c[x + ',' + y + ',0'] = p; });
    return [c, 'arriba'];
  },
  jardin11b: () => {
    const c = {}, HIERBA = id('Bloque de hierba');
    for (let x = -10; x < 11; x++) for (let z = -4; z < 5; z++) c[x + ',0,' + z] = HIERBA;
    ['Arce japonés', 'Cerezo en flor', 'Magnolio', 'Granado', 'Mimosa', 'Árbol de Júpiter', 'Abedul joven', 'Sauce llorón'].forEach((n, i) => { c[(-8 + i * 2.3 | 0) + ',1,3'] = id(n); });
    ['Girasol gigante', 'Malva real', 'Dedalera', 'Dalia', 'Lirio azul grande', 'Peonía en mata'].forEach((n, i) => { c[(-6 + i * 2.4 | 0) + ',1,-1'] = id(n); });
    const TR = id('Tronco de topiaria');
    c['-10,1,0'] = TR; c['-10,2,0'] = id('Bola de seto de boj');
    c['10,1,0'] = TR; c['10,2,0'] = TR; c['10,3,0'] = id('Cono de seto de tejo (medio)'); c['10,4,0'] = id('Cono de seto de tejo (punta)');
    return [c, 'arriba'];
  },
  jardin11: () => {
    const c = {}, HIERBA = id('Bloque de hierba');
    for (let x = -9; x < 10; x++) for (let z = -6; z < 6; z++) c[x + ',0,' + z] = HIERBA;
    const SB = id('Seto de boj'), REM = id('Remate redondeado de seto de boj'), ARCO = id('Arco de seto de boj');
    for (let x = -7; x < 8; x++) {
      if (x === 0) { c['0,3,4'] = ARCO; c['0,4,4'] = REM; continue; }
      c[x + ',1,4'] = SB; c[x + ',2,4'] = SB; c[x + ',3,4'] = SB; c[x + ',4,4'] = REM;
    }
    const VALLA = id('Valla de madera'), FINO = id('Seto fino de tejo');
    for (let x = -7; x < 8; x++) { if (x !== 0) { c[x + ',1,2'] = VALLA; c[x + ',1,3'] = FINO; c[x + ',2,3'] = FINO; } }
    const BAJO = id('Seto bajo de boj');
    for (const x of [-9, 9]) {
      c[x + ',1,1'] = id('Seto de tejo'); c[x + ',2,1'] = id('Cono de seto de tejo (base)'); c[x + ',3,1'] = id('Cono de seto de tejo (medio)'); c[x + ',4,1'] = id('Cono de seto de tejo (punta)');
      c[x + ',1,-2'] = BAJO; c[x + ',2,-2'] = id('Bola de seto de boj');
    }
    const plantas = ['Mata de lavanda', 'Hortensia en mata', 'Agapanto', 'Rododendro', 'Adelfa', 'Hierba de la pampa', 'Palmito', 'Helecho arborescente'].map(id);
    // Cada planta, sola y apilada (2 y 3: crece con las de encima), en tres filas.
    plantas.forEach((p, i) => { const x = -8 + i * 2; c[x + ',1,-1'] = p; for (let y = 1; y < 3; y++) c[x + ',' + y + ',-3'] = p; for (let y = 1; y < 4; y++) c[x + ',' + y + ',-5'] = p; });
    return [c, 'arriba'];
  },
  // Versión 11: cortinas largas en una pared que mira a z- (z = 4; las cortinas en z = 3, colgadas hacia z+: estado 2).
  // De izquierda a derecha según se mira: de palacio carmesí, 3 de ancho y 4 de alto, cerrada; de palacio azul real,
  // 2 x 4, abierta; con bandó verde, 1 x 3, abierta; con bandó crema, 1 x 3, cerrada. La pared, con boiserie abajo y
  // papel de flor de lis arriba. capturar.js cortinas11 --vistas=0 --objetivo=0,2,3 --desde=0,0.15,-1 --distancia=10
  cortinas11: () => {
    const c = {}, paint = [], C = ejec('V11.curtains'), b = (n) => C[n];
    for (let x = -8; x < 9; x++) { for (let z = -2; z < 4; z++) c[x + ',0,' + z] = PIEDRA; for (let y = 1; y < 6; y++) { c[x + ',' + y + ',4'] = PIEDRA; paint.push([x, y, 4, 5, id(y === 1 ? 'Boiserie blanca y oro' : 'Papel de flor de lis azul y oro')]); } }
    const hang = (base, x0, w, h, open) => { for (let x = x0; x < x0 + w; x++) for (let y = 1; y < 1 + h; y++) c[x + ',' + y + ',3'] = base + 2 + (open ? 4 : 0); };
    hang(b(0), 4, 3, 4, false);          // de palacio carmesí
    hang(b(2), 0, 2, 4, true);           // de palacio azul real
    hang(b(11), -3, 1, 3, true);         // con bandó verde esmeralda
    hang(b(14), -6, 1, 3, false);        // con bandó crema
    return [c, 'arriba', paint];
  },
  formas11: () => {
    const c = {}, paint = [], FUSTE = id('Fuste de columna'), MURO = id('Muro de piedra'), VALLA = id('Valla de madera'), TEJ = id('Tejado liso de roble');
    const all6 = (x, y, z, p) => { for (let f = 0; f < 6; f++) paint.push([x, y, z, f, p]); };
    for (let x = -5; x < 6; x++) for (let z = -2; z < 4; z++) c[x + ',0,' + z] = PIEDRA;
    for (let y = 1; y < 4; y++) { c['-4,' + y + ',2'] = FUSTE; all6(-4, y, 2, id('Suelo de mármol verde')); }
    for (let x = -2; x < 1; x++) { c[x + ',1,2'] = MURO; all6(x, 1, 2, id('Revoco rosa')); }
    for (let x = 1; x < 4; x++) { c[x + ',1,0'] = VALLA; all6(x, 1, 0, id('Pintura blanca')); }
    for (let x = 1; x < 4; x++) for (let z = 2; z < 4; z++) { c[x + ',1,' + z] = TEJ + 2; paint.push([x, 1, z, 2, id('Pintura azul Francia')], [x, 1, z, 5, id('Pintura azul Francia')]); }
    const ESP = id('Parqué en espiga');
    for (let x = -5; x < 0; x++) for (let z = -2; z < 0; z++) paint.push([x, 0, z, 2, ESP + (x < -2 ? 0 : 65536)]);
    return [c, 'arriba', paint];
  },
  maderas11: () => {
    // Versión 11: los revestimientos de madera oscura, junto al friso de madera de siempre (el primero), en una pared que
    // mira a z-. capturar.js maderas11 --vistas=0 --objetivo=0,2,0 --desde=0,0.15,-1 --distancia=10
    const c = {}, paint = [];
    const r = ['Friso de madera', 'Friso de nogal', 'Friso de wengué', 'Machihembrado de nogal', 'Machihembrado wengué',
      'Boiserie de nogal', 'Boiserie de nogal y oro', 'Panelado de caoba'].map(id);
    r.forEach((p, i) => { for (let dx = 0; dx < 2; dx++) for (let y = 1; y < 4; y++) { const x = -8 + i * 2 + dx; c[x + ',' + y + ',0'] = PIEDRA; c[x + ',0,0'] = PIEDRA; c[x + ',0,-1'] = PIEDRA; paint.push([x, y, 0, 5, p]); } });
    return [c, 'arriba', paint];
  },
  // Versión 12: miradores poligonales contra una pared que mira a z- (z = 0), con el hueco abierto detrás (y = 2 y 3) y el
  // suelo de dentro a y = 1. De derecha a izquierda (x de 14 a -10): dos octogonales juntos, dos hexagonales juntos, un
  // hexagonal contra una pared de lado (x = -1) y uno octogonal ancho de cinco (lado, tres centros, lado).
  // capturar.js miradores12 --vistas=0 --objetivo=8,3,-1 --desde=0,0.3,1 --distancia=9
  miradores12: () => {
    const c = {}, bay = (n) => BLOCKS.find((d) => d && d.name === n && d.bayItem).bayBase;
    const O = bay('Mirador octogonal'), H = bay('Mirador hexagonal');
    for (let x = -14; x < 17; x++) { for (let y = 0; y < 6; y++) c[x + ',' + y + ',0'] = PIEDRA; for (let z = 1; z < 6; z++) c[x + ',1,' + z] = PIEDRA; }
    const put = (base, x0, cells) => cells.forEach((k, i) => { const x = x0 - i; c[x + ',2,-1'] = base + k * 4 + 2; c[x + ',3,-1'] = base + (3 + k) * 4 + 2; delete c[x + ',2,0']; delete c[x + ',3,0']; });
    put(O, 14, [0, 1, 2]); put(O, 11, [0, 1, 2]);
    put(H, 6, [0, 1, 2]); put(H, 3, [0, 1, 2]);
    for (let y = 1; y < 5; y++) for (let z = -3; z < 0; z++) c['-1,' + y + ',' + z] = PIEDRA;
    put(H, -2, [0, 1, 2]);
    put(O, -6, [0, 1, 1, 1, 2]);
    // Los dos octogonales, con la piedra (parte 2) azul por fuera y roja por dentro (la de dentro, en el sitio de la capa).
    const paint = [], v = id('Pintura azul Francia') + id('Pintura rojo inglés') * 4194304;
    for (let x = 9; x <= 14; x++) for (const y of [2, 3]) paint.push([x, y, -1, 2, v]);
    return [c, 'arriba', paint];
  },
  techos11b: () => {
    const c = {}, paint = [];
    const t = ['Techo de lamas de madera', 'Techo de cañizo', 'Techo de chapa estampada', 'Bovedilla de ladrillo', 'Casetones octogonales', 'Techo de escayola con florón'].map(id);
    for (let x = -6; x < 6; x++) for (let z = -3; z < 4; z++) { c[x + ',0,' + z] = PIEDRA; c[x + ',5,' + z] = PIEDRA; paint.push([x, 5, z, 3, t[Math.floor((x + 6) / 2)]]); }
    for (const [x, z] of [[-6, -3], [5, -3], [-6, 3], [5, 3]]) for (let y = 1; y < 5; y++) c[x + ',' + y + ',' + z] = PIEDRA;
    return [c, 'arriba', paint];
  },
  // Versión 11: los parqués, en cuadros de 2 x 2: una fila por dibujo (de damas, en espiga, de Versalles) y una columna
  // por color, de claro a oscuro como en el menú. capturar.js parques11 --vistas=0 --objetivo=0,0,0 --desde=0,1,-0.6 --distancia=11
  parques11: () => {
    const c = {}, paint = [], P = ejec('V11.parquet'), filas = [[], [], []];
    for (const [i, k] of [...P.entries()].sort((a, b) => a[1] - b[1])) filas[Math.floor(k / 1000)].push(i);
    filas.forEach((ids, f) => ids.forEach((p, col) => {
      for (let dx = 0; dx < 2; dx++) for (let dz = 0; dz < 2; dz++) {
        const x = -7 + col * 2 + dx, z = -3 + f * 2 + dz;
        c[x + ',0,' + z] = PIEDRA; paint.push([x, 0, z, 2, p]);
      }
    }));
    return [c, 'arriba', paint];
  },
};
if (require.main === module) {
  const e = process.argv[2] || 'barandilla', f = escenas[e];
  if (!f) { console.log('Escenas: ' + Object.keys(escenas).join(', ')); process.exit(1); }
  const [cells, vista] = f();
  console.log(dibujar(cells, vista, color, process.argv[3] || path.join(__dirname, '..', 'escena-' + e + '.png'), +(process.argv[4] || 64)));
}
module.exports = { dibujar, escenas };
