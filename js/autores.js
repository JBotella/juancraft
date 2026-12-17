'use strict';

// =====================================================================
//  Resolución automática (Opciones > Gráficos): si la tarjeta gráfica no llega a 60 imágenes por segundo, el juego se
//  dibuja a algo menos de resolución, y vuelve a subir cuando sobra. La resolución elegida en Opciones es el tope.
//   - Solo baja si lo que falta es tarjeta gráfica (el resto del fotograma va rápido): si no, no serviría de nada.
//   - Con la pantalla sincronizada no se sabe cuánto sobra: prueba a subir un poco y, si vuelve a ir mal, baja y espera
//     el doble antes de volver a probar.
//   - Si al bajar no mejora (una pantalla de 50 Hz, otro límite), la deja como estaba.
// =====================================================================

const AUTO_RES = {
  min: { nitida: 0.75, fluida: 0.45 },
  window: 750,    // ms que mira antes de decidir
  target: 1000 / 60,
  late: 1.3,      // un fotograma llega tarde si pasa de esto por lo previsto
  bad: 0.12,      // qué parte de los fotogramas pueden llegar tarde
  cpu: 0.8,       // si lo que hace el procesador pasa de esta parte de lo previsto, el problema no es la resolución
};

class AutoRes {
  constructor() { this.reset(); }

  // Como al empezar: a la resolución elegida.
  reset() { this.scale = 1; this.base = AUTO_RES.target; this.wait = 6000; this.good = 0; this.before = null; this.tried = false; this.clear(); }
  clear() { this.n = 0; this.time = 0; this.late = 0; this.cpu = 0; }

  // Un fotograma: lo que ha durado y lo que de eso ha trabajado el procesador (ms). Devuelve true si cambia la escala.
  frame(mode, total, cpu) {
    const min = AUTO_RES.min[mode];
    if (!min) { const c = this.scale !== 1; if (c) this.reset(); return c; }
    if (total > 250) { this.clear(); return false; }   // (un parón: no dice nada)
    this.n++; this.time += total; this.cpu += cpu;
    if (total > this.base * AUTO_RES.late) this.late++;
    if (this.time < AUTO_RES.window) return false;
    const avg = this.time / this.n, work = this.cpu / this.n, span = this.time, bad = this.late / this.n > AUTO_RES.bad, old = this.scale;
    this.clear();
    if (bad && work < this.base * AUTO_RES.cpu) {
      this.good = 0;
      if (this.tried) { this.tried = false; this.scale = Math.max(min, this.scale / 1.08); this.wait = Math.min(120000, this.wait * 2); this.before = null; return this.scale !== old; }   // (acababa de subir)
      // Tras bajar un par de veces: si va igual de lento, no era por esto.
      if (!this.before) this.before = { avg, scale: this.scale, n: 0 };
      else if (++this.before.n >= 3 && avg > this.before.avg * 0.94) { this.scale = this.before.scale; this.base = Math.max(this.base, avg); this.before = null; return this.scale !== old; }
      this.scale = Math.max(min, this.scale * (avg > this.base * 1.5 ? 0.82 : 0.9));
    } else if (!bad) {
      this.before = null;
      this.good += span;
      if (this.tried && this.good > 3000) { this.tried = false; this.wait = Math.max(6000, this.wait / 2); }   // (aguanta: a por más)
      if (this.scale < 1 && this.good > this.wait) { this.good = 0; this.tried = true; this.scale = Math.min(1, this.scale * 1.08); }
    }
    if (this.scale > 0.97) this.scale = 1;
    return Math.abs(this.scale - old) > 0.001;
  }
}
