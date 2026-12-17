'use strict';

// =====================================================================
//  Mapa del mundo (tecla T) y minimapa.
//  Cada columna se pinta con el color medio de la textura de su bloque de arriba,
//  sombreada según la altura y con el agua más oscura cuanto más profunda.
// =====================================================================

const WorldMap = {
  tileColors: new Map(),
  atlasData: null,

  // Color medio de una casilla de textura (ignora los píxeles transparentes).
  tileColor(t) {
    let c = this.tileColors.get(t);
    if (c) return c;
    if (!this.atlasData) this.atlasData = Textures.canvas.getContext('2d').getImageData(0, 0, Textures.canvas.width, Textures.canvas.height);
    const d = this.atlasData.data, W = this.atlasData.width, cols = Textures.COLS;
    const ox = (t % cols) * 16, oy = Math.floor(t / cols) * 16;
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const i = ((oy + y) * W + ox + x) * 4;
      if (d[i + 3] < 100) continue;
      r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
    }
    c = n ? [r / n, g / n, b / n] : [0, 0, 0];
    this.tileColors.set(t, c);
    return c;
  },

  // Bloque visible desde arriba en una columna y su altura.
  topAt(world, x, z) {
    const hm = world.heightMap[z * world.sx + x];
    for (let y = Math.min(world.sy - 1, Math.max(hm + 2, world.waterLevel)); y >= Math.max(0, hm); y--) {
      const id = world.data[(y * world.sz + z) * world.sx + x];
      if (id === B.AIR) continue;
      const def = BLOCKS[id];
      if (def.shape === 'cross' || (def.shape === 'boxes' && !def.solid)) continue; // plantas y adornos finos
      return { id, y };
    }
    return { id: B.AIR, y: hm };
  },

  // Color final [r, g, b] de una columna.
  columnColor(world, x, z) {
    const { id, y } = this.topAt(world, x, z);
    if (id === B.AIR) return [20, 20, 20];
    const def = BLOCKS[id];
    let c = this.tileColor(def.tex[2]);
    if (def.liquidKind === 'water') {
      const depth = y - world.heightMap[z * world.sx + x];
      const k = Math.max(0.45, 1 - depth * 0.05);
      return [40 * k, 80 * k, 200 * k + 20];
    }
    // Relieve: más claro si sube respecto al vecino del noroeste, más oscuro si baja.
    const nx = Math.max(0, x - 1), nz = Math.max(0, z - 1);
    const hy = this.topAt(world, nx, nz).y;
    const shade = Math.max(0.72, Math.min(1.22, 1 + (y - hy) * 0.09));
    return [c[0] * shade, c[1] * shade, c[2] * shade];
  },

  // Imagen del mundo entero (1 píxel por bloque).
  buildImage(world) {
    const c = document.createElement('canvas');
    c.width = world.sx; c.height = world.sz;
    const g = c.getContext('2d');
    const img = g.createImageData(world.sx, world.sz);
    for (let z = 0; z < world.sz; z++) for (let x = 0; x < world.sx; x++) {
      const col = this.columnColor(world, x, z), i = (z * world.sx + x) * 4;
      img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  },

  // Flecha del jugador mirando hacia donde mira. color: el de otro jugador (el propio, blanco); name: su nombre debajo.
  drawPlayer(g, x, y, yaw, size, color = '#ffffff', name = '') {
    g.save();
    g.translate(x, y);
    g.rotate(-yaw);
    g.beginPath();
    g.moveTo(0, -size); g.lineTo(size * 0.65, size * 0.75); g.lineTo(0, size * 0.35); g.lineTo(-size * 0.65, size * 0.75);
    g.closePath();
    g.fillStyle = color; g.fill();
    g.lineWidth = 2; g.strokeStyle = '#000000'; g.stroke();
    g.restore();
    if (name) {
      g.font = 'bold ' + Math.max(11, Math.round(size * 1.4)) + 'px "VT323", monospace'; g.textAlign = 'center';
      g.lineWidth = 3; g.strokeStyle = '#000'; g.strokeText(name, x, y + size + 12); g.fillStyle = color; g.fillText(name, x, y + size + 12);
    }
  },

  // Los demás jugadores (multijugador): others = [{ name, x, z, yaw, color }]; toScreen(x, z) -> [x, y] en el lienzo.
  drawOthers(g, others, toScreen, size, clip) {
    for (const o of others) {
      const [x, y] = toScreen(o.x, o.z);
      if (clip && (x < 0 || y < 0 || x > clip || y > clip)) continue;
      this.drawPlayer(g, x, y, o.yaw, size, o.color, o.name);
    }
  },

  drawHouse(g, x, y, s, color) {
    g.fillStyle = color; g.strokeStyle = '#000'; g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(x - s, y); g.lineTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x + s, y + s); g.lineTo(x - s, y + s); g.closePath();
    g.fill(); g.stroke();
  },
};

// Mini brújula: una esfera que gira con la vista (lo de arriba es hacia donde miras), con el norte en rojo, y debajo, el rumbo.
class Compass {
  constructor(canvas) { this.canvas = canvas; this.g = canvas.getContext('2d'); this.last = null; }

  // Hacia dónde se mira, en grados desde el norte (-Z) en el sentido del reloj, y su rumbo en letras.
  static heading(yaw) { return ((Math.round(-yaw * 180 / Math.PI) % 360) + 360) % 360; }
  static point(deg) { return ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(deg / 45) % 8]; }

  update(yaw) {
    const deg = Compass.heading(yaw);
    if (deg === this.last) return;
    this.last = deg;
    const g = this.g, W = this.canvas.width, c = W / 2, R = c - 3, rad = deg * Math.PI / 180;
    const at = (a, r) => [c + Math.sin(a - rad) * r, c - Math.cos(a - rad) * r];
    g.clearRect(0, 0, W, this.canvas.height);
    g.beginPath(); g.arc(c, c, R, 0, Math.PI * 2); g.fillStyle = 'rgba(20,16,12,0.62)'; g.fill();
    g.lineWidth = 4; g.strokeStyle = '#222'; g.stroke();
    g.lineWidth = 1.5; g.strokeStyle = '#b9b9b9'; g.stroke();
    // Rayitas cada 30° y, entre letras, las de los rumbos intermedios.
    g.lineWidth = 2;
    for (let k = 0; k < 24; k++) {
      if (k % 6 === 0) continue;
      const a = k * Math.PI / 12, [x0, y0] = at(a, R - 4), [x1, y1] = at(a, R - (k % 3 ? 8 : 13));
      g.strokeStyle = k % 3 ? '#8a8a8a' : '#d8d8d8';
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [n, a] of [['N', 0], ['E', 1], ['S', 2], ['O', 3]]) {
      const [x, y] = at(a * Math.PI / 2, R - 14);
      g.font = 'bold ' + (n === 'N' ? 26 : 21) + 'px monospace';
      g.fillStyle = '#000'; g.fillText(n, x + 2, y + 2);
      g.fillStyle = n === 'N' ? '#ff5a4a' : '#fff'; g.fillText(n, x, y);
    }
    // La aguja: roja hacia el norte, blanca hacia el sur.
    for (const [a, col] of [[0, '#e03a2c'], [Math.PI, '#e8e8e8']]) {
      const [x, y] = at(a, R - 32), [l0, l1] = at(a + Math.PI / 2, 7), [r0, r1] = at(a - Math.PI / 2, 7);
      g.beginPath(); g.moveTo(x, y); g.lineTo(l0, l1); g.lineTo(r0, r1); g.closePath(); g.fillStyle = col; g.fill();
    }
    // La marca fija de arriba (hacia donde miras) y el rumbo.
    g.beginPath(); g.moveTo(c - 8, 0); g.lineTo(c + 8, 0); g.lineTo(c, 12); g.closePath(); g.fillStyle = '#ffe066'; g.fill();
    g.lineWidth = 1.5; g.strokeStyle = '#222'; g.stroke();
    const t = Compass.point(deg) + ' ' + deg + '°';
    g.font = 'bold 22px monospace';
    g.fillStyle = '#000'; g.fillText(t, c + 2, W + 15); g.fillStyle = '#fff'; g.fillText(t, c, W + 13);
  }
}

// Minimapa: un trozo de 128x128 bloques alrededor del jugador, con el norte arriba.
class Minimap {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.size = 128;
    this.img = this.g.createImageData(this.size, this.size);
    this.buf = document.createElement('canvas');
    this.buf.width = this.buf.height = this.size;
    this.timer = 0;
  }

  // others: los demás jugadores (multijugador), como en WorldMap.drawOthers.
  update(dt, world, player, others = []) {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.6;
    const S = this.size, px = Math.floor(player.pos.x), pz = Math.floor(player.pos.z), d = this.img.data;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const x = px - S / 2 + i, z = pz - S / 2 + j, k = (j * S + i) * 4;
      const col = (x < 0 || z < 0 || x >= world.sx || z >= world.sz) ? [30, 60, 150] : WorldMap.columnColor(world, x, z);
      d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = 255;
    }
    this.buf.getContext('2d').putImageData(this.img, 0, 0);
    const g = this.g, W = this.canvas.width;
    g.imageSmoothingEnabled = false;
    g.drawImage(this.buf, 0, 0, W, W);
    const k = W / S;
    WorldMap.drawOthers(g, others, (x, z) => [W / 2 + (x - player.pos.x) * k, W / 2 + (z - player.pos.z) * k], 5, W);
    WorldMap.drawPlayer(g, W / 2, W / 2, player.yaw, 7);
    g.fillStyle = '#fff'; g.font = 'bold 13px monospace'; g.textAlign = 'left'; g.fillText('N', W / 2 - 4, 13);
  }
}
