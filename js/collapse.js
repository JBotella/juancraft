'use strict';

// =====================================================================
//  DERRUMBES REALISTAS
//  Opción "Derrumbes realistas" (Opciones > Reglas del mundo, o tecla K).
//  Cuando se destruye un bloque se mira si lo que queda a su alrededor sigue
//  teniendo apoyo hasta el suelo. El trozo que se queda colgando en el aire
//  cae y se amontona como escombro, en vez de quedarse flotando.
//
//  Cómo decide si algo está apoyado: desde el bloque de al lado del hueco se
//  recorre la estructura de bloque en bloque (por las caras, no en diagonal),
//  bajando primero. Si se llega al suelo (y <= 1) o a la roca madre, está apoyado.
//  Las máquinas de asedio no sujetan nada (ni hacen de suelo ni unen trozos): se
//  sostienen si tienen algo firme debajo, y si no, se hacen pedazos (checkMachine). Si el recorrido se acaba sin llegar a
//  ninguno de esos sitios, el trozo está suelto y cae. Si el trozo es enorme
//  (más de maxPiece bloques) se deja estar: no se derrumba medio mundo.
// =====================================================================

// Nombres de los modos para el botón del menú y los avisos.
const COLLAPSE_MODES = { no: 'No', asedio: 'Con armas y explosiones', todo: 'Siempre' };

const COLLAPSE = {
  checkDelay: 0.25,      // segundos de espera antes de comprobar (agrupa los bloques de una explosión)
  maxPiece: 4000,        // bloques como mucho en un trozo; si se pasa, se da por apoyado
  maxWork: 60000,        // bloques recorridos como mucho en una comprobación
  maxPieces: 12,         // trozos que pueden empezar a caer a la vez
  speed0: 4,             // velocidad inicial de caída (bloques por segundo)
  accel: 30,             // aceleración de la caída (bloques por segundo²)
  speedMax: 20,          // velocidad máxima de caída
  maxMovesPerFrame: 600, // bloques movidos como mucho en un fotograma
  slideChance: 0.55,     // al chocar, probabilidad de rodar a un lado (forma montón de escombro)
  soundGap: 0.12,        // segundos como poco entre golpes de escombro
};

// Orden de recorrido: abajo el último, porque se saca el último que entra
// (así se busca el suelo cuanto antes y los trozos apoyados se resuelven enseguida).
const COLLAPSE_ORDER = [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]];

// Para SEMBRAR (decidir qué celdas hay que mirar) se usan las 26 de alrededor, diagonales incluidas.
// Un tejado de escaleras suele tocar el resto del edificio solo por una esquina: si solo se sembrase
// por las caras, al caerse el edificio nadie llegaría a mirar el tejado y se quedaba flotando.
// Ojo: para decidir si algo está APOYADO se siguen usando solo las caras (COLLAPSE_ORDER): tocar
// de esquina no sostiene nada.
const COLLAPSE_NEAR = [];
for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++)
  if (dx || dy || dz) COLLAPSE_NEAR.push([dx, dy, dz]);

class Collapse {
  constructor(game) {
    this.g = game;
    this.pending = new Set();     // celdas a comprobar
    this.timer = 0;
    this.falling = new Map();     // clave de celda -> { x, y, z, id, v, frac }
    this.moving = false;          // true mientras movemos bloques (para no dispararnos a nosotros mismos)
    this.violent = 0;             // > 0 dentro de una explosión o un impacto de arma
    this.soundT = 0;
    this.toastT = 0;              // para no repetir el aviso en cada trozo de un derrumbe en cadena
  }

  get mode() { return CONFIG.physics.collapseMode || 'no'; }

  reset() { this.pending.clear(); this.falling.clear(); this.timer = 0; this.violent = 0; }

  // Marca el principio y el final de una destrucción "violenta" (explosión, arma, fuego),
  // para el modo que solo derrumba con ellas.
  startViolent() { this.violent++; }
  endViolent() { if (this.violent > 0) this.violent--; }

  // ¿Este bloque forma parte de la estructura (se sostiene y sostiene a otros)?
  static holds(id) {
    if (id === B.AIR) return false;
    const d = BLOCKS[id];
    return !!d.solid && !d.liquid && !d.plant;
  }

  // Celda de una máquina de asedio (la central o una de sus piezas).
  static machine(d) { return !!(d.siege || d.ghost); }

  // Piezas de varios bloques o con datos propios: no caen de una pieza, se rompen con el derrumbe.
  static fragile(d) {
    return !!(d.door || d.bed || d.big || d.bigItem || d.bigPainting || d.tallLower || d.sign);
  }

  // Un bloque que acaba de desaparecer: sus vecinos pueden haberse quedado en el aire.
  noteRemoved(x, y, z) {
    if (this.moving) return;
    const mode = this.mode;
    if (mode === 'no' || (mode === 'asedio' && this.violent === 0)) return;
    this.seedAround(x, y, z);
  }

  seedAround(x, y, z) {
    const g = this.g, w = g.world;
    if (!w) return;
    for (const d of COLLAPSE_NEAR) {
      const a = x + d[0], b = y + d[1], c = z + d[2];
      if (b <= 1 || !w.inBounds(a, b, c)) continue;
      if (!Collapse.holds(w.get(a, b, c))) continue;
      this.pending.add(g.cellKey(a, b, c));
    }
    if (this.pending.size) this.timer = COLLAPSE.checkDelay;
  }

  update(dt) {
    if (this.toastT > 0) this.toastT -= dt;
    if (this.falling.size) this.stepFalling(dt);
    if (!this.pending.size) return;
    if (this.mode === 'no') { this.pending.clear(); return; }   // lo han apagado mientras tanto
    this.timer -= dt;
    if (this.timer > 0) return;
    this.check();
  }

  // ---------- Buscar lo que se ha quedado en el aire ----------

  check() {
    const g = this.g, w = g.world;
    const seeds = [...this.pending];
    this.pending.clear();
    if (!w) return;
    const done = new Set();   // celdas ya miradas en esta tanda
    let work = 0, pieces = 0;
    for (let i = 0; i < seeds.length; i++) {
      const key = seeds[i];
      // Si nos pasamos del trabajo o de los trozos de una tanda, el resto se mira en la siguiente
      // (no se tiran: si se perdieran, lo que quedó colgando se quedaría flotando).
      if (work > COLLAPSE.maxWork || pieces >= COLLAPSE.maxPieces) {
        for (let j = i; j < seeds.length; j++) if (!done.has(seeds[j])) this.pending.add(seeds[j]);
        this.timer = COLLAPSE.checkDelay;
        break;
      }
      if (done.has(key)) continue;   // ya lo ha mirado otra semilla de esta misma tanda
      if (this.falling.has(key)) { this.pending.add(key); continue; }   // aún cayendo: al aterrizar
      const x = key % w.sx, z = Math.floor(key / w.sx) % w.sz, y = Math.floor(key / (w.sx * w.sz));
      if (!w.inBounds(x, y, z) || !Collapse.holds(w.get(x, y, z))) continue;
      if (Collapse.machine(BLOCKS[w.get(x, y, z)])) { this.checkMachine(x, y, z, done); continue; }
      const r = this.findLoose(x, y, z, done);
      work += r.visited;
      if (r.cells && r.cells.length) { this.drop(r.cells); pieces++; }
    }
    // Si ha quedado algo para la siguiente tanda, esperar un poco: así no se repite la
    // comprobación en cada fotograma mientras el escombro sigue cayendo.
    if (this.pending.size && this.timer <= 0) this.timer = COLLAPSE.checkDelay;
  }

  // Recorre la estructura desde (x0, y0, z0). Devuelve { cells } si está suelta (cells = bloques
  // del trozo) o { cells: null } si está apoyada. Las celdas miradas se añaden a "done".
  findLoose(x0, y0, z0, done) {
    const g = this.g, w = g.world;
    const seen = new Set();
    const stack = [[x0, y0, z0]];
    const cells = [];
    seen.add(g.cellKey(x0, y0, z0));
    let grounded = false;
    while (stack.length) {
      const [x, y, z] = stack.pop();
      // Lo que está cayendo ahora mismo no cuenta: está de paso, no sostiene nada.
      if (this.falling.has(g.cellKey(x, y, z))) continue;
      const id = w.get(x, y, z);
      const d = BLOCKS[id];
      // Apoyado: el suelo o la roca madre. Una máquina de asedio NO: si lo fuera, un escorpión en lo alto
      // de una torre la sujetaría entera aunque le volaras la base (pasaba con el faro de MundoTest).
      if (y <= 1 || id === B.BEDROCK) { grounded = true; break; }
      if (Collapse.machine(d)) continue; // por si acaso: las máquinas no forman parte del trozo
      cells.push([x, y, z, id]);
      if (cells.length > COLLAPSE.maxPiece) { grounded = true; break; }   // demasiado grande: se deja estar
      for (const o of COLLAPSE_ORDER) {
        const a = x + o[0], b = y + o[1], c = z + o[2];
        if (!w.inBounds(a, b, c)) continue;
        const nb = w.get(a, b, c);
        if (!Collapse.holds(nb) || Collapse.machine(BLOCKS[nb])) continue; // las máquinas no unen ni sostienen
        const k = g.cellKey(a, b, c);
        if (seen.has(k)) continue;
        seen.add(k);
        stack.push([a, b, c]);
      }
    }
    for (const k of seen) done.add(k);
    return { cells: grounded ? null : cells, visited: seen.size };
  }

  // Una máquina de asedio sigue en pie si alguna de las celdas de su base tiene debajo algo firme que
  // no esté cayendo. Si no, se hace pedazos (como cuando la destruye un arma).
  checkMachine(x, y, z, done) {
    const g = this.g, w = g.world, d = BLOCKS[w.get(x, y, z)];
    const m = d.siege ? [x, y, z] : siegeMainOf(w.getFn, x, y, z);
    if (!m) return;
    const mk = g.cellKey(m[0], m[1], m[2]);
    if (done.has(mk)) return;
    done.add(mk);
    const id = w.get(m[0], m[1], m[2]);
    if (!BLOCKS[id].siege) return;
    for (const [a, b, c] of siegeCells(id, m[0], m[1], m[2])) {
      if (b !== m[1]) continue; // solo la base
      const below = w.get(a, b - 1, c);
      if (b - 1 <= 1 || below === B.BEDROCK) return;
      if (Collapse.holds(below) && !Collapse.machine(BLOCKS[below]) && !this.falling.has(g.cellKey(a, b - 1, c))) return;
    }
    this.wreckMachine(m, id);
  }

  wreckMachine(m, id) {
    const g = this.g;
    if (g.siege && g.siege.hurtMachine) { g.siege.hurtMachine(m, Infinity); return; } // la misma rotura que con armas
    g.bigMoving = true;
    for (const [a, b, c] of siegeCells(id, m[0], m[1], m[2])) g.setBlock(a, b, c, B.AIR);
    g.bigMoving = false;
  }

  // ---------- Derrumbar un trozo ----------

  drop(cells) {
    const g = this.g, w = g.world;
    const own = new Set(cells.map(([x, y, z]) => g.cellKey(x, y, z)));
    let dust = 0;
    this.moving = true;
    for (const [x, y, z, id] of cells) {
      const key = g.cellKey(x, y, z);
      if (this.falling.has(key)) continue;
      const d = BLOCKS[id];
      // Lo que no puede caer de una pieza (puertas, camas, portones, carteles) se rompe.
      if (Collapse.fragile(d)) {
        if (dust++ < 12) g.breakParticles(x, y, z, id, 4);
        g.setBlock(x, y, z, B.AIR);
        continue;
      }
      this.falling.set(key, { x, y, z, id, v: COLLAPSE.speed0, frac: 0 });
      if (dust++ < 12 && Math.random() < 0.25) g.breakParticles(x, y, z, id, 3);
    }
    this.moving = false;
    // Lo que estaba pegado al trozo puede quedarse ahora en el aire: se mira después.
    for (const [x, y, z] of cells) {
      for (const d of COLLAPSE_NEAR) {
        const a = x + d[0], b = y + d[1], c = z + d[2];
        if (b <= 1 || !w.inBounds(a, b, c) || own.has(g.cellKey(a, b, c))) continue;
        if (Collapse.holds(w.get(a, b, c))) this.pending.add(g.cellKey(a, b, c));
      }
    }
    if (this.pending.size) this.timer = COLLAPSE.checkDelay;
    const sample = cells[Math.floor(Math.random() * cells.length)][3];
    Sound.block('break', soundMaterial(BLOCKS[sample]));
    if (cells.length > 40 && this.toastT <= 0) { this.toastT = 4; g.toast('¡Se derrumba!'); }
  }

  // ---------- Caída ----------

  stepFalling(dt) {
    const list = [...this.falling.values()].sort((a, b) => a.y - b.y);  // los de abajo primero
    this.moving = true;
    this.soundT -= dt;
    let moves = 0;
    for (const f of list) {
      if (!this.falling.has(this.g.cellKey(f.x, f.y, f.z))) continue;   // ya ha aterrizado
      f.v = Math.min(COLLAPSE.speedMax, f.v + COLLAPSE.accel * dt);
      f.frac += f.v * dt;
      let steps = Math.floor(f.frac);
      f.frac -= steps;
      while (steps-- > 0) {
        if (moves++ >= COLLAPSE.maxMovesPerFrame) { steps = 0; break; }
        if (!this.stepOne(f)) break;
      }
    }
    this.moving = false;
  }

  // Lo que no sostiene nada (faroles, antorchas, plantas, alfombras, carteles) no para un derrumbe:
  // el escombro se lo lleva por delante. Si no, un bloque se quedaba parado encima de un farol de
  // techo y, al desaparecer el farol por quedarse sin techo, se quedaba flotando.
  static crushable(id) {
    if (id === B.AIR) return true;
    const d = BLOCKS[id];
    if (d.liquid) return true;
    if (d.siege || d.ghost) return false;   // las máquinas de asedio no se arrollan
    return !Collapse.holds(id);
  }

  free(x, y, z, id) {
    const g = this.g, w = g.world;
    if (!w.inBounds(x, y, z)) return false;
    if (!Collapse.crushable(w.get(x, y, z))) return false;
    return !g.intersectsPlayer(x, y, z, id);
  }

  // Mueve el bloque un paso. Devuelve false si ya ha parado.
  stepOne(f) {
    const g = this.g, w = g.world;
    if (w.get(f.x, f.y, f.z) !== f.id) { this.forget(f); return false; }  // lo han cambiado por otra cosa
    if (f.y - 1 < 0) { g.setBlock(f.x, f.y, f.z, B.AIR); this.forget(f); return false; }
    if (this.free(f.x, f.y - 1, f.z, f.id)) { this.move(f, f.x, f.y - 1, f.z); return true; }
    // Choca: a veces rueda a un lado y forma un montón de escombro.
    if (Math.random() < COLLAPSE.slideChance) {
      const start = Math.floor(Math.random() * 4);
      for (let i = 0; i < 4; i++) {
        const [dx, dz] = DIR_XZ[(start + i) % 4];
        if (this.free(f.x + dx, f.y, f.z + dz, f.id) && this.free(f.x + dx, f.y - 1, f.z + dz, f.id)) {
          this.move(f, f.x + dx, f.y, f.z + dz);
          return true;
        }
      }
    }
    this.land(f);
    return false;
  }

  move(f, nx, ny, nz) {
    const g = this.g;
    const hit = g.world.get(nx, ny, nz);
    this.falling.delete(g.cellKey(f.x, f.y, f.z));
    g.setBlock(f.x, f.y, f.z, B.AIR);
    // Si había algo que no es estructura, el escombro lo rompe al pasar (el agua se queda).
    if (hit !== B.AIR && !BLOCKS[hit].liquid) { g.breakParticles(nx, ny, nz, hit, 4); g.setBlock(nx, ny, nz, B.AIR); }
    f.x = nx; f.y = ny; f.z = nz;
    g.setBlock(nx, ny, nz, f.id);
    this.falling.set(g.cellKey(nx, ny, nz), f);
  }

  forget(f) { this.falling.delete(this.g.cellKey(f.x, f.y, f.z)); }

  land(f) {
    const g = this.g;
    this.forget(f);
    g.breakParticles(f.x, f.y, f.z, f.id, 4);
    if (this.soundT <= 0) {
      this.soundT = COLLAPSE.soundGap;
      Sound.block('break', soundMaterial(BLOCKS[f.id]));
    }
    g.notify(f.x, f.y, f.z);
    // Se ha parado encima de algo. Si eso de debajo desaparece después (el jugador que se aparta,
    // una pieza que se quita sola), hay que volver a mirar este bloque o se queda flotando.
    if (this.mode !== 'no' && f.y > 1) {
      this.pending.add(g.cellKey(f.x, f.y, f.z));
      this.timer = COLLAPSE.checkDelay;
    }
  }
}
