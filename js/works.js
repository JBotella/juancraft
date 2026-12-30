'use strict';

// =====================================================================
//  Retos de construcción: alguien del pueblo pide una obra y el juego comprueba que cumple.
//  - Solo cuentan los bloques que ha puesto el jugador desde que aceptó (work.cells, los números de sus celdas) y siguen en su sitio.
//  - Es de cada jugador (progress.js: prog.work). En survival paga monedas y experiencia; en creativo, los logros.
//  - Se piden en un Tablón de encargos, hablando con un aldeano sin oficio o en la ventana de progreso.
//  Un reto nuevo: otra entrada en WORKS. needs(A): [[qué pide, cuánto hay, cuánto hace falta], ...], con A, el resumen de lo construido (Works.survey).
// =====================================================================

const WORKS = {
  puente: { name: 'Un puente', pay: 90, text: 'que cruce agua o un barranco', needs: (A) => [['Bloques de paso sobre agua o vacío', A.span, 8], ['Vallas, muretes o barandillas', A.fence, 8], ['Luces', A.light, 2]] },
  casa: { name: 'Una casa con chimenea', pay: 120, text: 'para una familia que llega al pueblo', needs: (A) => [['Una puerta', A.door, 1], ['Habitación cerrada: bloques de suelo', A.room, 12], ['Ventanas', A.window, 2], ['Una cama', A.bed, 1], ['Una chimenea, estufa u hoguera', A.hearth, 1], ['Luces', A.light, 2]] },
  torre: { name: 'Una torre de vigía', pay: 110, text: 'para ver venir a los bandidos', needs: (A) => [['Bloques de alto', A.tall, 12], ['Escaleras', A.stair, 8], ['Bloques en total', A.n, 80], ['Una luz arriba del todo', A.topLight, 1]] },
  jardin: { name: 'Un jardín', pay: 70, text: 'para pasear por las tardes', needs: (A) => [['Plantas', A.plant, 16], ['Plantas distintas', A.kinds, 5], ['Bancos', A.bench, 2], ['Agua o una fuente', A.water, 1], ['Luces', A.light, 2]] },
  muralla: { name: 'Un trozo de muralla', pay: 130, text: 'de 4 de alto, con su puerta', needs: (A) => [['Tramos de 4 de alto', A.wall, 20], ['Una puerta o un portón', A.door, 1], ['Luces', A.light, 4]] },
  establo: { name: 'Un establo', pay: 100, text: 'para los caballos', needs: (A) => [['Vallas', A.fence, 14], ['Un portón o una puerta', A.door, 1], ['Bloques de techo', A.roof, 12], ['Paja', A.hay, 2]] },
  muelle: { name: 'Un muelle', pay: 80, text: 'para las barcas del pueblo', needs: (A) => [['Bloques sobre el agua', A.pier, 12], ['Una barca', A.boat, 1], ['Barriles', A.barrel, 2], ['Luces', A.light, 2]] },
  plaza: { name: 'Una plaza', pay: 90, text: 'donde montar el mercado', needs: (A) => [['Bloques de suelo', A.floor, 40], ['Una fuente, un pozo o una estatua', A.center, 1], ['Bancos', A.bench, 4], ['Luces', A.light, 4], ['Plantas', A.plant, 6]] },
};
const WORK_MAX = 6000;   // celdas que se apuntan, como mucho

class Works {
  constructor(game) { this.g = game; }
  get cur() { return this.g.prog.work; }
  static clean(o) { return o && WORKS[o.k] && Array.isArray(o.c) ? { k: o.k, cells: new Set(o.c.filter((i) => Number.isInteger(i) && i >= 0).slice(0, WORK_MAX)) } : null; }
  static pack(w) { return w ? { k: w.k, c: [...w.cells] } : undefined; }
  // El jugador ha cambiado la celda i (Game.setBlock, a mano; o las herramientas de construcción).
  touch(i, id) { const w = this.cur; if (!w) return; if (id === B.AIR) w.cells.delete(i); else if (w.cells.size < WORK_MAX) w.cells.add(i); }

  // Lo que hay construido, contado de todas las maneras que piden los retos.
  survey(cells) {
    const w = this.g.world, sx = w.sx, sxz = w.sx * w.sz, A = { n: 0, light: 0, fence: 0, door: 0, window: 0, bed: 0, hearth: 0, stair: 0, plant: 0, kinds: 0, bench: 0, water: 0, hay: 0, boat: 0, barrel: 0, center: 0, span: 0, pier: 0, roof: 0, wall: 0, floor: 0, tall: 0, topLight: 0, room: 0 };
    const kinds = new Set(), cols = new Map(), lights = [], doors = [], pass = [];
    let lo = 1e9, hi = -1;
    const open = (x, y, z) => !BLOCKS[w.get(x, y, z)].solid;
    for (const i of cells) {
      const id = w.data[i], d = BLOCKS[id], x = i % sx, z = Math.floor(i / sx) % w.sz, y = Math.floor(i / sxz), n = d && d.name;
      if (!d || id === B.AIR || !n) continue;
      if (d.liquidKind === 'water') { A.water += 0.25; continue; }
      A.n++;
      const plant = !!(d.plant || (d.shape === 'cross' && !d.light) || d.bigCross || /^(Hojas|Seto|Maceta|Jardinera)/.test(n));
      if (d.light >= 8) { A.light++; lights.push(y); }
      if (/^(Valla|Murete|Muro|Barandilla|Cerca|Reja|Verja|Balaustr)/i.test(n)) A.fence++;
      if (d.door || /^(Puerta|Portón)/.test(n)) { A.door++; doors.push([x, y, z]); }
      if (/^(Cristal|Vidrio|Vidriera|Ventana|Panel de cristal)/i.test(n)) A.window++;
      if (/^Cama/.test(n)) A.bed++;
      if (/Chimenea|Hoguera|Estufa|Horno de leña/i.test(n)) A.hearth++;
      if (/^Escaler/.test(n)) A.stair++;
      if (/^Banco(?! de cantero)/.test(n)) A.bench++;
      if (/paja|heno/i.test(n)) A.hay++;
      if (d.boat) A.boat++;
      if (/^(Barril|Tonel)/.test(n)) A.barrel++;
      if (/fuente|surtidor|pozo|estatua|busto|escultura|obelisco/i.test(n)) { A.center++; if (/fuente|surtidor/i.test(n)) A.water++; }
      if (plant) { A.plant++; kinds.add(itemOf(id)); continue; }
      if (d.solid) { lo = Math.min(lo, y); hi = Math.max(hi, y); const k = z * sx + x, c = cols.get(k) || cols.set(k, new Set()).get(k); c.add(y); }
      if (d.solid && y > 3 && open(x, y + 1, z) && open(x, y + 2, z)) {
        if (open(x, y - 1, z) && open(x, y - 2, z) && open(x, y - 3, z)) pass.push([x, z]);
        if (BLOCKS[w.get(x, y - 1, z)].liquidKind === 'water' || BLOCKS[w.get(x, y - 2, z)].liquidKind === 'water') { A.pier++; pass.push([x, z]); }
        if (BLOCKS[w.get(x, y - 1, z)].solid) A.floor++;
      }
      if (d.solid && d.shape !== 'fence' && open(x, y - 1, z) && open(x, y - 2, z)) A.roof++;
    }
    A.kinds = kinds.size; A.water = Math.floor(A.water); A.tall = hi < 0 ? 0 : hi - lo + 1; A.topLight = lights.some((y) => y >= hi - 3) && hi >= 0 ? 1 : 0;
    if (pass.length) { const X = pass.map((q) => q[0]), Z = pass.map((q) => q[1]); A.span = Math.min(new Set(pass.map((q) => q.join())).size, Math.max(Math.max(...X) - Math.min(...X), Math.max(...Z) - Math.min(...Z)) + 1); }
    for (const c of cols.values()) { let run = 0, best = 0; for (const y of [...c].sort((a, b) => a - b)) { run = c.has(y - 1) ? run + 1 : 1; best = Math.max(best, run); } if (best >= 4) A.wall++; }
    for (const q of doors) A.room = Math.max(A.room, this.room(q));
    return A;
  }
  // El suelo de la habitación a la que da una puerta: 0 si no está cerrada (o es enorme).
  room([x, y, z]) {
    const w = this.g.world, closed = (a, b, c) => { const d = BLOCKS[w.get(a, b, c)]; return d.solid || !!d.door || /^(Cristal|Vidri|Ventana|Panel|Puerta|Portón)/i.test(d.name || ''); };
    let best = 0;
    for (const [dx, dz] of DIR_XZ) {
      if (closed(x + dx, y, z + dz)) continue;
      const seen = new Set(), l = [[x + dx, y, z + dz]]; let floor = 0, ok = true;
      seen.add(l[0].join());
      while (l.length && ok) {
        const [a, b, c] = l.pop();
        if (seen.size > 1500 || !w.inBounds(a, b, c) || w.openSky(a, b, c)) { ok = false; break; }
        if (closed(a, b - 1, c)) floor++;
        for (const [i, j, k] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const q = [a + i, b + j, c + k], t = q.join(); if (!seen.has(t) && !closed(...q)) { seen.add(t); l.push(q); } }
      }
      if (ok) best = Math.max(best, floor);
    }
    return best;
  }
  state() { const A = this.survey(this.cur.cells); return WORKS[this.cur.k].needs(A).map(([t, have, n]) => ({ t, have: Math.min(have, n), n, ok: have >= n })); }

  // Los tres de hoy en este mundo.
  offers() { const g = this.g, r = mulberry32((g.world.seed ^ ((g.time.day || 0) * 7919 + (this.g.prog.stats.retos || 0) * 104729)) >>> 0), l = Object.keys(WORKS), out = []; while (out.length < 3) out.push(l.splice((r() * l.length) | 0, 1)[0]); return out; }
  take(k) { this.g.prog.work = { k, cells: new Set() }; }
  deliver() {
    const g = this.g, W = this.cur && WORKS[this.cur.k];
    if (!W || !this.state().every((q) => q.ok)) return false;
    g.prog.work = null;
    if (g.survival.on) g.bag.earn(W.pay);
    g.prog.count('retos'); Sound.pop();
    g.toast('¡Reto cumplido! ' + W.name + (g.survival.on ? ': +' + W.pay + ' monedas' : ''));
    return true;
  }

  open() {
    const g = this.g;
    if (!g.world) return;
    g.mouse[2] = false;
    if (document.pointerLockElement) document.exitPointerLock();
    const body = g.openDialog('Retos de construcción'), close = () => { g.closeDialog(); g.lock(); }, pay = (W) => (g.survival.on ? 'Pagan ' + W.pay + ' monedas y ' + XP_FOR.retos + ' de experiencia.' : 'Cuenta para los logros.');
    if (!this.cur) {
      body.appendChild(el('p', 'dlgText', 'Elige una obra. Constrúyela donde quieras y a tu gusto: solo cuentan los bloques que pongas desde ahora.'));
      for (const k of this.offers()) {
        const W = WORKS[k], b = body.appendChild(el('div', 'questBox'));
        b.appendChild(el('b', '', W.name + ' ' + W.text)); b.appendChild(el('p', '', W.needs(this.survey([])).map(([t, , n]) => t + (n > 1 ? ': ' + n : '')).join(' · '))); b.appendChild(el('p', '', pay(W)));
        const q = b.appendChild(el('button', 'mc-btn small', 'Aceptar')); q.dataset.work = k; q.onclick = () => { this.take(k); close(); g.toast('Reto: ' + W.name.toLowerCase() + '. Mira cómo vas con la tecla ' + Keys.name('progress')); };
      }
    } else {
      const W = WORKS[this.cur.k], S = this.state(), b = body.appendChild(el('div', 'questBox'));
      b.appendChild(el('b', '', W.name + ' ' + W.text));
      for (const q of S) b.appendChild(el('p', q.ok ? 'workOk' : 'workNo', (q.ok ? '✓ ' : '✗ ') + q.t + ': ' + q.have + ' de ' + q.n));
      b.appendChild(el('p', '', pay(W)));
      const row = body.appendChild(el('div', 'row')), ok = row.appendChild(el('button', 'mc-btn', 'Entregar')); ok.id = 'workDo'; ok.disabled = !S.every((q) => q.ok); ok.onclick = () => { if (this.deliver()) this.open(); };
      row.appendChild(el('button', 'mc-btn', 'Dejarlo')).onclick = () => { g.prog.work = null; this.open(); };
    }
    body.appendChild(el('div', 'row')).appendChild(el('button', 'mc-btn', 'Cerrar')).onclick = close;
  }
}
