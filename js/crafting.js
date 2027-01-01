'use strict';

// =====================================================================
//  Fabricar en survival. No hay recetas que aprender: cada bloque del menú tiene un taller y un precio en materiales
//  básicos, que sale de lo que es (madera, piedra, metal...) y de lo que abulta. Los especiales, en CRAFT_SPECIAL.
//  Nadie gana material fabricando: el valor de lo que sale nunca pasa del de lo que entra (tools/probar-survival.js, precios).
// =====================================================================

const CRAFT_STATIONS = {
  mano: { name: 'A mano', about: 'Para lo demás necesitas un taller: haz una mesa de trabajo, colócala y haz clic derecho en ella.' },
  mesa: { name: 'Mesa de trabajo', about: 'Madera, plantas, los demás talleres y herramientas de madera y piedra.', test: /^Mesa de trabajo$/ },
  cantero: { name: 'Banco de cantero', about: 'Piedra, ladrillo, tierra y arena.', test: /^Banco de cantero$/ },
  horno: { name: 'Horno', about: 'Cristal, ladrillo, metales y comida.', test: /^(Horno de leña|Fragua)$/ },
  yunque: { name: 'Yunque', about: 'Metal: faroles, rejas, armas, vías, máquinas y las mejores herramientas, que aquí también se reparan.', test: /^Yunque$/ },
  caldero: { name: 'Caldero', about: 'Pociones, con flores, cristal y algo más.', test: /^Caldero$/ },
  telar: { name: 'Telar', about: 'Lana, telas, alfombras, banderas, pinturas y la armadura de cuero.', test: /^Telar$/ },
};

// Los materiales: worth, cuánto vale una unidad (solo para comprobar que no se gana nada); test: qué bloques sirven.
const CRAFT_MATS = {
  tronco: { name: 'Tronco', worth: 4, test: /^Tronco( de (abedul|abeto|roble oscuro|jungla|acacia|cerezo|mangle))?$/ },
  madera: { name: 'Tablones', worth: 1, test: /^Tablones / },
  piedra: { name: 'Piedra', worth: 1, test: /^(Piedra|Roca|Roca musgosa|Granito|Diorita|Andesita|Toba|Basalto|Calcita|Piedra negra|Pizarra profunda|Roca de pizarra profunda|Arenisca|Arenisca roja|Mármol blanco|Mármol negro|Netherrack|Piedra del End)$/ },
  tierra: { name: 'Tierra', worth: 1, test: /^(Tierra|Tierra gruesa|Podzol|Barro)$/ },
  arena: { name: 'Arena o grava', worth: 1, test: /^(Arena|Arena roja|Arena de almas|Grava)$/ },
  arcilla: { name: 'Arcilla', worth: 2, test: /^Arcilla$/ },
  ladrillo: { name: 'Ladrillos', worth: 2, test: /^Ladrillos$/ },
  cristal: { name: 'Cristal', worth: 1.2, test: /^Cristal$/ },
  carbon: { name: 'Carbón', worth: 2, test: /^Carbón$/ },
  mineralHierro: { name: 'Mena de hierro', worth: 8, test: /^Mena de hierro$/ },
  mineralOro: { name: 'Mena de oro', worth: 16, test: /^Mena de oro$/ },
  mineralCobre: { name: 'Mena de cobre', worth: 6, test: /^Mena de cobre$/ },
  cobre: { name: 'Lingote de cobre', worth: 4, test: /^Lingote de cobre$/ },
  diamante: { name: 'Diamante', worth: 20, test: /^Diamante$/ },
  hierro: { name: 'Lingote de hierro', worth: 5, test: /^Lingote de hierro$/ },
  oro: { name: 'Lingote de oro', worth: 9, test: /^Lingote de oro$/ },
  lana: { name: 'Lana, hilo o tela', worth: 4, test: /^(Lana |Hilo$|Tela$)/ },
  cuero: { name: 'Cuero', worth: 4, test: /^Cuero$/ },
  planta: { name: 'Plantas u hojas', worth: 1, test: null },   // (las flores, hojas, brotes y enredaderas de la pestaña Naturaleza)
  manzana: { name: 'Montón de manzanas', worth: 5, test: /^Montón de manzanas$/ },
  zanahoria: { name: 'Zanahoria', worth: 2, test: /^Zanahoria$/ },
  patata: { name: 'Patata', worth: 2, test: /^Patata$/ },
  calabaza: { name: 'Calabaza', worth: 4, test: /^Calabaza$/ },
  sandia: { name: 'Sandía', worth: 4, test: /^Sandía$/ },
  leche: { name: 'Cubo de leche', worth: 6, test: /^Cubo de leche$/ },   // (el cubo se recupera)
  huevo: { name: 'Huevo', worth: 3, test: /^Huevo$/ },
  trigo: { name: 'Trigo', worth: 2, test: /^Trigo$/ },
  pescado: { name: 'Pescado', worth: 4, test: /^Pescado$/ },
  carne: { name: 'Carne cruda', worth: 6, test: /^Carne cruda$/ },
  palo: { name: 'Palo', worth: 0.5, test: /^Palo$/ },
};

// Lo que no se fabrica: se recoge.
const CRAFT_NEVER = /^(Lecho de roca|Mena de (carbón|cobre|hierro|oro|diamante)|Diamante|Cuero|Hueso|Brote|Brote de .*|Montón de manzanas|Trigo|Zanahoria|Patata|Calabaza|Sandía|Huevo|Huevo de (caballo|vaca|cerdo|oveja|gallina)|Cubo de leche|Semillas de trigo|Pescado|Pescado tropical|Mapa del tesoro|Bolsa de monedas|Espada del alba|Pico del minero|Cota ligera|Tronco( de (abedul|abeto|roble oscuro|jungla|acacia|cerezo|mangle))?|Tierra|Piedra|Carne cruda)$/;

// [nombre, taller, cuántos salen, precio].
const CRAFT_SPECIAL = [
  [/^Tablones /, 'mano', 4, { tronco: 1 }], [/^Palo$/, 'mano', 4, { madera: 2 }], [/^Mesa de trabajo$/, 'mano', 1, { madera: 4 }], [/^Antorcha$/, 'mano', 4, { palo: 4, carbon: 1 }],
  [/^Banco de cantero$/, 'mesa', 1, { madera: 4, piedra: 4 }], [/^Horno de leña$/, 'mesa', 1, { piedra: 8 }], [/^Telar$/, 'mesa', 1, { madera: 6, palo: 4 }], [/^Yunque$/, 'mesa', 1, { hierro: 8, piedra: 2 }], [/^Cofre$/, 'mesa', 1, { madera: 8 }], [/^Tablón de encargos$/, 'mesa', 1, { madera: 6 }],
  [/^Poste de tirolina$/, 'yunque', 2, { madera: 4, hierro: 2 }], [/^Ala delta$/, 'telar', 1, { lana: 8, palo: 6, cuero: 2 }], [/^Globo aerostático /, 'telar', 1, { lana: 24, cuero: 4, madera: 12, hierro: 2 }],
  [/^Poción de curación$/, 'caldero', 1, { planta: 4, manzana: 1, cristal: 1 }], [/^Poción de rapidez$/, 'caldero', 1, { planta: 4, trigo: 3, cristal: 1 }], [/^Poción de visión nocturna$/, 'caldero', 1, { planta: 4, zanahoria: 3, cristal: 1 }], [/^Poción de agua$/, 'caldero', 1, { planta: 4, pescado: 1, cristal: 1 }],
  [/^Baliza de carrera$/, 'mesa', 1, { madera: 2, lana: 1 }], [/^Estandarte del equipo /, 'telar', 1, { madera: 2, lana: 2 }], [/^Caldero$/, 'yunque', 1, { hierro: 4 }], [/^Casco de minero$/, 'yunque', 1, { hierro: 3, cuero: 1, cristal: 1 }],
  [/^Silla de montar$/, 'telar', 1, { cuero: 4, hierro: 1 }], [/^Alforjas$/, 'telar', 1, { cuero: 4, lana: 2 }],
  [/^Pescado asado$/, 'horno', 1, { pescado: 1 }], [/^Plato con pescado$/, 'horno', 1, { pescado: 2 }], [/^Pescado seco colgado$/, 'mesa', 1, { pescado: 1, palo: 1 }], [/^Cest[ao] de pescado$/, 'mesa', 1, { pescado: 3 }],
  [/^Semillas de calabaza$/, 'mesa', 4, { calabaza: 1 }], [/^Semillas de sandía$/, 'mesa', 4, { sandia: 1 }], [/^Linterna de calabaza$/, 'mesa', 1, { calabaza: 1, carbon: 1 }], [/^Calabaza pequeña$/, 'mesa', 1, { calabaza: 1 }],
  [/^Montón de zanahorias$/, 'mesa', 1, { zanahoria: 3 }], [/^Saco de patatas$/, 'mesa', 1, { patata: 4 }], [/^Caja de verduras$/, 'mesa', 1, { zanahoria: 2, patata: 2 }], [/^Patata asada$/, 'horno', 1, { patata: 1 }],
  [/^Calabaza asada$/, 'horno', 1, { calabaza: 1 }], [/^Tarta de calabaza$/, 'horno', 1, { calabaza: 1, huevo: 1, trigo: 2 }],
  [/^(Rueda de queso|Queso en red)$/, 'horno', 1, { leche: 2 }], [/^Tabla de quesos$/, 'horno', 1, { leche: 2, madera: 1 }], [/^Plato con pan y queso$/, 'horno', 1, { trigo: 2, leche: 1 }], [/^Tarta de frutas$/, 'horno', 1, { trigo: 2, huevo: 1, planta: 2 }],
  [/^Plato con huevos$/, 'horno', 1, { huevo: 3 }], [/^Cesta de huevos$/, 'mesa', 1, { huevo: 4 }], [/^Cubo vacío$/, 'yunque', 1, { hierro: 3 }],
  [/^Arcilla$/, 'cantero', 1, { tierra: 2 }], [/^Arena$/, 'cantero', 1, { piedra: 1 }], [/^Bloque de hierba$/, 'mesa', 1, { tierra: 1, planta: 1 }],
  [/^Ladrillos$/, 'horno', 4, { arcilla: 4, carbon: 1 }], [/^Cristal$/, 'horno', 4, { arena: 4, carbon: 1 }], [/^Carbón$/, 'horno', 1, { tronco: 1 }],
  [/^Lingote de hierro$/, 'horno', 2, { mineralHierro: 1, carbon: 1 }], [/^Lingote de cobre$/, 'horno', 2, { mineralCobre: 1, carbon: 1 }], [/^Lingote de oro$/, 'horno', 2, { mineralOro: 1, carbon: 1 }],
  [/^Lana blanca$/, 'telar', 1, { planta: 4 }],
  [/^Bloque de carbón$/, 'cantero', 1, { carbon: 9 }], [/^Bloque de oro$/, 'yunque', 1, { oro: 9 }], [/^Bloque de hierro$/, 'yunque', 1, { hierro: 9 }],
  [/^Bloque de diamante$/, 'yunque', 1, { diamante: 9 }], [/^Bloque de (esmeralda|lapislázuli|amatista|netherita)$/, 'yunque', 1, { oro: 6, cristal: 4 }], [/^Obsidiana$/, 'horno', 1, { piedra: 4, carbon: 2 }],
  [/^Agua$/, 'yunque', 1, { hierro: 3 }], [/^Lava$/, 'yunque', 1, { hierro: 3, piedra: 8, carbon: 4 }], [/^Fuego$/, 'mesa', 1, { carbon: 1 }], [/^(Capa|Bloque) de nieve$|^Hielo/, 'cantero', 1, { arena: 1 }],
  [/^Huevo de aldeano$/, 'mesa', 1, { trigo: 16, oro: 4 }], [/^Huevo de /, 'mesa', 1, { trigo: 8 }],
  [/^Súper TNT$/, 'yunque', 1, { carbon: 24, arena: 24, hierro: 4 }], [/^(Cohete|Batería|Petardo)/, 'mesa', 2, { carbon: 1, planta: 1 }],
  [/^(TNT|Barril de pólvora|Cartuchos|Bombas?\b|Mina$|Carga|Granada)/, 'mesa', 1, { carbon: 3, arena: 3 }],
  [/^(Vía|Vía de tranvía)$/, 'yunque', 4, { hierro: 1, madera: 1 }], [/^Vía (impulsora|detectora|de descarga)$|^Desvío$/, 'yunque', 1, { hierro: 1, madera: 1 }],
  [/^Vagoneta/, 'yunque', 1, { hierro: 6, madera: 2 }], [/^Gran cañón/, 'yunque', 1, { hierro: 40, madera: 16 }],
];

const Craft = {
  prices: new Map(), byTab: null, sets: null,

  stationOf(id) { const n = BLOCKS[id].name; for (const k in CRAFT_STATIONS) if (CRAFT_STATIONS[k].test && CRAFT_STATIONS[k].test.test(n)) return k; return null; },

  init() {
    if (this.sets) return;
    this.sets = {}; this.where = new Map();
    for (const k in CRAFT_MATS) this.sets[k] = new Set();
    for (const t of INVENTORY_TABS) for (const g of t.groups || []) for (const id of g.items) {
      if (!this.where.has(id)) this.where.set(id, [t.name, g.name]);
      if (t.name === 'Naturaleza' && /^(Plantas y flores|Troncos y hojas|Enredaderas)$/.test(g.name) && !/^(Tronco|Telaraña|Trigo|Calabaza|Sandía|Seto)/.test(BLOCKS[id].name)) this.sets.planta.add(id);
    }
    BLOCKS.forEach((d, i) => { if (d && itemOf(i) === i) for (const k in CRAFT_MATS) if (CRAFT_MATS[k].test && CRAFT_MATS[k].test.test(d.name)) this.sets[k].add(i); });
    this.matOf = new Map();
    for (const k in this.sets) for (const id of this.sets[k]) if (!this.matOf.has(id)) this.matOf.set(id, k);
  },

  // ---------- El precio ----------
  // De qué está hecho.
  main(id) {
    const d = BLOCKS[id], n = d.name, s = soundMaterial(d), [tab, group] = this.where.get(id) || ['', ''];
    if (/^Hormigón|hormigón/.test(n)) return 'piedra';
    if (/^Terracota/.test(n)) return 'ladrillo';
    if (/calabaza|seta\b|sandía/i.test(n)) return 'planta';
    if (d.paint && s === 'cloth') return /moqueta|alfombra|tela|seda/i.test(n) ? 'lana' : 'piedra';
    if (/^Lana |^Alfombra|^Cortina|^Bandera|^Estandarte|^Tapiz/.test(n)) return 'lana';
    if (/roble|abeto|abedul|acacia|mangle|jungla|\bmadera\b/i.test(n) && s !== 'metal' && s !== 'glass' && tab !== 'Naturaleza') return 'madera';
    if (tab === 'Naturaleza' && /maceta|macet|jardinera|alcorque/i.test(n)) return 'ladrillo';
    if (tab === 'Naturaleza' && group !== 'Agua y líquidos' && s !== 'stone' && s !== 'metal' && s !== 'wood') return s === 'sand' || s === 'gravel' || group === 'Tierra y arena' ? 'tierra' : 'planta';
    if (s === 'glass') return 'cristal';
    if (s === 'metal') return /cobre|bronce|lat[oó]n|\bzinc\b/i.test(n) ? 'cobre' : 'hierro';
    if (s === 'wood') return 'madera';
    if (s === 'cloth') return 'lana';
    if (s === 'sand' || s === 'gravel') return 'arena';
    if (s === 'grass') return /tierra|hierba|camino/i.test(n) ? 'tierra' : 'planta';
    if (s === 'snow') return 'arena';
    if (/\btejas?\b|terracota|cerámica|azulejo|baldosa|barro|ladrillo viejo|ladrillo romano|ladrillos(?! de| del)/i.test(n)) return 'ladrillo';
    return 'piedra';
  },
  at: { madera: 'mesa', planta: 'mesa', piedra: 'cantero', ladrillo: 'cantero', arena: 'cantero', tierra: 'cantero', cristal: 'horno', hierro: 'yunque', cobre: 'yunque', oro: 'yunque', lana: 'telar' },

  // Cuánto abulta, en bloques.
  volume(id) {
    const d = BLOCKS[id];
    let v = d.shape === 'cross' ? 0.2 : 1;
    const l = d.itemBoxes || d.boxes;
    if (Array.isArray(l) && l.length) { v = 0; for (const q of l) { const b = q.b || q; if (b.length >= 6 && b.every(Number.isFinite)) v += Math.abs((b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2])); } v = Math.min(1, v); }
    v = Math.max(0.05, v);
    if (d.door || d.bed || d.tallUpper || d.tallLower) v *= 2;
    if (d.bigItem) v = d.bigItem.W * d.bigItem.h * 0.4;
    return v;
  },

  price(id) {
    this.init();
    if (!this.prices.has(id)) { this.prices.set(id, null); this.prices.set(id, this.reckon(id)); }   // (null mientras se calcula: por si una pieza se contiene)
    return this.prices.get(id);
  },
  // { st: taller, n: cuántos salen, cost: { material: cantidad } }, o null si no se fabrica.
  // live: sin mirar la tabla de las piezas grandes (CRAFT_KITS, craft-kits.js), que contarlas una a una tarda.
  reckon(id, live) {
    const d = BLOCKS[id], name = d.name;
    if (d.kit && !live && CRAFT_KITS[name]) return { st: CRAFT_KITS[name][0], n: 1, cost: CRAFT_KITS[name][1] };
    if (CRAFT_NEVER.test(name)) return null;
    if (d.tool && d.tool.cost) return { st: 'mesa', n: 1, cost: d.tool.cost };
    if (d.tool && d.tool.kind === 'armadura') return { st: d.tool.tier ? 'yunque' : 'telar', n: 1, cost: { [d.tool.mat]: d.tool.tier ? 8 : 6 } };
    if (d.tool) return { st: d.tool.tier < 2 ? 'mesa' : 'yunque', n: 1, cost: { [TOOLS.mats[d.tool.tier]]: d.tool.kind === 'pala' ? 1 : d.tool.kind === 'azada' ? 2 : 3, palo: 2 } };
    const S = CRAFT_SPECIAL.find(([re]) => re.test(name));
    if (S) return { st: S[1], n: S[2], cost: S[3] };
    const own = this.matOf.get(id);
    if (own) return { st: this.at[own] || 'mesa', n: 1, cost: { [own]: 1 } };   // (un material por otro de su clase, uno a uno)
    const [tab, group] = this.where.get(id) || ['', ''], main = this.main(id);
    if (tab === 'Comida' || foodOf(id)) { const p = this.food(id, name); if (p) return p; }
    if (d.kit && tab !== 'Vías') { const p = this.kit(d.kit); if (p) return p; }
    if (d.scraper) return { st: 'yunque', n: 1, cost: { hierro: 1, madera: 1 } };
    if (d.paint) return /^(Pinturas|Papel pintado|Motivos|Desgaste)/.test(group) ? { st: 'telar', n: 8, cost: { planta: 1 } } : { st: 'telar', n: 8, cost: { [main]: 1 } };
    if (d.siege) return /ca[ñn]|bombarda|mortero|culebrina|falconete|lanzacohetes/i.test(name) ? { st: 'yunque', n: 1, cost: { hierro: 20, madera: 8 } } : { st: 'mesa', n: 1, cost: { madera: 32, hierro: 4 } };
    if (tab === 'Armas' && d.weapon) return /arco|ballesta/i.test(name) ? { st: 'mesa', n: 1, cost: { madera: 4, lana: 1 } } : /pistola|arcabuz|mosquete|trabuco/i.test(name) ? { st: 'yunque', n: 1, cost: { hierro: 6, madera: 3 } } : { st: 'yunque', n: 1, cost: { hierro: 3, madera: 1 } };
    if (d.cartItem) return { st: 'yunque', n: 1, cost: { hierro: 24, madera: 8 } };
    if (d.liftItem) return { st: 'yunque', n: 1, cost: { hierro: d.liftItem === 2 ? 8 : 14, madera: 4 } };
    if (tab === 'Vías' && (d.kit || d.trackKit)) { const k = this.cells(d.kit).length || 4; return { st: 'yunque', n: 1, cost: { hierro: Math.ceil(k / 3), madera: Math.ceil(k / 3) } }; }
    // Lo normal: por lo que abulta. El metal, a 3 lingotes el bloque.
    const v = this.volume(id) * (main === 'hierro' || main === 'cobre' ? 3 : 1), most = /^(Muebles|Adornos|Carteles|Energía|Vida|Armas|Ciudad)$/.test(tab) ? 2 : tab === 'Luces' ? 4 : 8;
    let n = 1;
    const units = (k) => Math.max(1, Math.ceil(v * k - 0.05));
    for (const k of [1, 2, 4, 8]) if (k <= most && units(k) / k < units(n) / n - 0.05 * v) n = k;
    const cost = { [main]: units(n) };
    if (/\boro\b|dorad/i.test(name) && main === 'hierro') cost.oro = 1;
    if (tab === 'Luces' || (d.light > 0 && tab !== 'Energía')) cost.carbon = 1;
    if (tab === 'Energía' && main !== 'hierro' && main !== 'cobre') cost.hierro = 1;
    if (tab === 'Naturaleza' && main === 'ladrillo' && / con /.test(name)) cost.planta = 1;
    return { st: this.at[main], n, cost };
  },

  food(id, name) {
    const f = foodOf(id);
    if (name === 'Cesto de manzanas') return { st: 'mesa', n: 1, cost: { manzana: 1, madera: 1 } };   // (las manzanas no se fabrican)
    if (name === 'Mesa con comida') return { st: 'mesa', n: 1, cost: { madera: 1, carne: 1, trigo: 1, planta: 2 } };
    if (/carne|filete|pollo|salchicha|pescado|jamón|jamones|paleta|chorizo|conejo|cochinillo|embutido|estofado|huevos/i.test(name)) return { st: 'horno', n: 1, cost: { carne: Math.max(1, Math.ceil(f / 6)) } };
    if (/pan\b|panes|hogaza|empanada|tarta|gachas|harina|grano|queso/i.test(name)) return { st: 'horno', n: 1, cost: { trigo: Math.max(1, Math.ceil(f / 4)) } };
    if (/cerveza|vino|aguardiente|copas|beber/i.test(name)) return { st: 'mesa', n: 1, cost: { planta: 2 } };
    if (/^Plato (vacío|de barro|de estaño)|^Olla/.test(name)) return { st: 'horno', n: 4, cost: { arcilla: 1 } };
    if (f || /calabaza|patatas|verduras|cesto|cesta/i.test(name)) return { st: 'mesa', n: 1, cost: { planta: Math.max(2, f) } };
    if (/cazo|sartén|cucharón|cuchillos/i.test(name)) return { st: 'yunque', n: 2, cost: { hierro: 1 } };
    return { st: 'mesa', n: 1, cost: { planta: 2 } };
  },

  // Por su material y lo que abulta, sin mirar de qué piezas está hecha.
  plain(id) { const m = this.main(id); return { st: this.at[m], n: 1, cost: { [m]: this.volume(id) * (m === 'hierro' || m === 'cobre' ? 3 : 1) } }; },

  cells(kit) { try { return kit.cells(60, 60, 60, 0, kit.needsMat ? kit.needsMat(B.STONE_BRICK) : null) || []; } catch (e) { return []; } },
  // Una pieza de muchas (cúpulas, bóvedas): lo que cuestan todas las suyas, que luego se recogen de una en una.
  kit(kit) {
    const sum = {}, st = {};
    for (const [, , , id] of this.cells(kit)) { const it = itemOf(id), P = BLOCKS[it].kit ? this.plain(it) : Bag.weight(id) ? this.price(it) : null; if (!P) continue; st[P.st] = (st[P.st] || 0) + 1; for (const m in P.cost) sum[m] = (sum[m] || 0) + P.cost[m] / P.n; }
    const keys = Object.keys(sum);
    if (!keys.length) return null;
    const top = Object.entries(st).sort((a, b) => b[1] - a[1])[0];
    return { st: top ? top[0] : 'cantero', n: 1, cost: Object.fromEntries(keys.map((m) => [m, Math.ceil(sum[m] - 1e-6)])) };
  },

  // ---------- Fabricar ----------
  have(bag, m) { this.init(); let n = 0; for (const s of bag.slots) if (s && this.sets[m].has(s.id)) n += s.n; return n; },
  // Cuántas veces se puede pagar. memo: lo que se lleva de cada material, para mirar muchos seguidos.
  can(bag, P, memo = {}) { if (!P) return 0; let k = Infinity; for (const m in P.cost) { if (memo[m] === undefined) memo[m] = this.have(bag, m); k = Math.min(k, Math.floor(memo[m] / P.cost[m])); } return k; },
  pay(bag, m, n) { for (let i = BAG.size - 1; i >= 0 && n > 0; i--) { const s = bag.slots[i]; if (s && this.sets[m].has(s.id)) n -= bag.takeSlot(i, n); } },
  // Hace una tanda (o las que quepan en 99). Devuelve cuántos han salido.
  make(bag, id, all) {
    const P = this.price(id);
    let k = this.can(bag, P);
    if (!k) return 0;
    k = Math.min(k, all && !BLOCKS[id].tool ? Math.max(1, Math.floor(BAG.max / P.n)) : 1);
    const back = bag.slots.map((s) => s && { ...s });
    for (; k > 0; k = all ? k >> 1 : 0) {
      for (const m in P.cost) this.pay(bag, m, P.cost[m] * k);
      const pails = (P.cost.leche || 0) * k, out = pails ? [[id, P.n * k], [SURV12.bucket, pails]] : [[id, P.n * k]];   // (los cubos de la leche, de vuelta)
      if (bag.fits(out)) { for (const [i, n] of out) bag.add(i, n); return P.n * k; }
      bag.slots = back.map((s) => s && { ...s });
    }
    bag.changed();
    return 0;
  },

  // Lo que se hace en un taller, por pestañas: [[pestaña, bloques], ...]. En la mesa, también lo de a mano.
  tabs(st) {
    this.init();
    if (!this.byTab) {
      this.byTab = {};
      for (const k in CRAFT_STATIONS) this.byTab[k] = [];
      const seen = new Set();
      for (const t of INVENTORY_TABS) { const l = {}; for (const id of t.items) { if (seen.has(id)) continue; seen.add(id); const P = this.price(id); if (P) (l[P.st] = l[P.st] || []).push(id); } for (const k in l) this.byTab[k].push([t.name, l[k]]); }
      this.byTab.mesa.unshift(['A mano', this.byTab.mano.flatMap(([, l]) => l)]);
    }
    return this.byTab[st];
  },
};
