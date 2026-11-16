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
    for (const q of bs) { const v = q.b || q; boxes.push({ c: color(d, b), v: [x + v[0], y + v[1], z + v[2], x + v[3], y + v[4], z + v[5]] }); }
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
const color = (d) => (d.railKind === 'flat' ? [60, 110, 220] : d.railKind === 'stair' ? [40, 40, 40] : d.stairSpear ? [30, 140, 60]
  : d.spear ? [200, 120, 30] : d.stair ? [150, 150, 150] : [190, 175, 150]);
// Escalera de 3 escalones que sube hacia x+ (lado 1), de un rellano (x < 0, suelo a la altura 0) a otro (x > 2, a 3).
function escalera(rellanoAbajo, encimaEsc, rellanoArriba, z = 0) {
  const c = {};
  for (let x = -3; x <= -1; x++) { c[x + ',-1,' + z] = PIEDRA; if (rellanoAbajo) c[x + ',0,' + z] = rellanoAbajo; }
  for (let i = 0; i < 3; i++) { c[i + ',' + i + ',' + z] = ESC + 1; for (let y = -1; y < i; y++) c[i + ',' + y + ',' + z] = PIEDRA; if (encimaEsc) c[i + ',' + (i + 1) + ',' + z] = encimaEsc; }
  for (let x = 3; x <= 5; x++) { for (let y = -1; y <= 2; y++) c[x + ',' + y + ',' + z] = PIEDRA; if (rellanoArriba) c[x + ',3,' + z] = rellanoArriba; }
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
  anillo: () => {
    const c = {}, R = SP.railings[0];
    for (let x = 0; x < 4; x++) for (let z = 0; z < 4; z++) c[x + ',0,' + z] = PIEDRA;
    for (let i = 1; i < 3; i++) { c[i + ',1,0'] = R; c['3,1,' + i] = R + 1; c[i + ',1,3'] = R + 2; c['0,1,' + i] = R + 3; }
    c['0,1,0'] = R; c['3,1,0'] = R + 1; c['3,1,3'] = R + 1; c['0,1,3'] = R + 2;
    return [c, 'arriba'];
  },
};
if (require.main === module) {
  const e = process.argv[2] || 'barandilla', f = escenas[e];
  if (!f) { console.log('Escenas: ' + Object.keys(escenas).join(', ')); process.exit(1); }
  const [cells, vista] = f();
  console.log(dibujar(cells, vista, color, process.argv[3] || path.join(__dirname, '..', 'escena-' + e + '.png'), +(process.argv[4] || 64)));
}
module.exports = { dibujar };
