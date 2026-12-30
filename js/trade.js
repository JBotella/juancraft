'use strict';

// =====================================================================
//  Economía del survival: comprar y vender a los aldeanos según su oficio, y los encargos del tablón.
//  - Precios: salen de lo que cuesta fabricar cada cosa (crafting.js, worth). Una moneda son 2 de worth al comprarles y 4 al venderles:
//    venden al doble de lo que compran, así que dando vueltas no se gana nada.
//  - Cada puesto (Cartel de oficio) tiene su género y sus monedas, que se reponen cada mañana. Los encargos, uno al día por pueblo.
//  - Lo lleva el anfitrión y se guarda con el mundo (world.market). Los invitados piden ('tq') y él contesta ('tr'): el que paga lo
//    entrega primero, y si no hay trato se le devuelve.
//  Un oficio nuevo: otra entrada en SHOPS.
// =====================================================================

// buys: lo que te compran, [material de CRAFT_MATS o nombre, cuántos de una vez]. sells: [nombre, cuántos]. pick: cuántas de sells cada día.
const SHOPS = {
  granjero: { purse: 50, pick: 9, buys: [['trigo', 10], ['zanahoria', 10], ['patata', 10], ['calabaza', 4], ['planta', 20], ['Montón de manzanas', 3]],
    sells: [['Semillas de trigo', 8], ['Semillas de calabaza', 3], ['Semillas de sandía', 3], ['Zanahoria', 4], ['Patata', 4], ['Azada de piedra', 1], ['Hogaza de pan', 2], ['Rueda de queso', 1], ['Huevo', 4], ['Trigo', 8], ['Brote', 2], ['Brote de abedul', 2], ['Silla de montar', 1], ['Huevo de vaca', 1], ['Huevo de oveja', 1], ['Huevo de gallina', 1], ['Huevo de cerdo', 1], ['Calabaza', 2], ['Sandía', 2], ['Girasol', 3]] },
  tendero: { purse: 60, pick: 10, buys: [['tronco', 5], ['madera', 20], ['piedra', 20], ['lana', 4], ['cuero', 4], ['arcilla', 10], ['cristal', 10]],
    sells: [['Caña de pescar', 1], ['Tablones de madera', 16], ['Ladrillos', 8], ['Cristal', 8], ['Lana blanca', 4], ['Lana roja', 4], ['Antorcha', 8], ['Carbón', 4], ['Cuero', 3], ['Hilo', 3], ['Tela', 3], ['Cofre', 1], ['Palo', 16], ['Arcilla', 8], ['Farol', 1], ['Maceta', 2], ['Telar', 1]] },
  herrero: { purse: 80, pick: 9, fixes: true, buys: [['carbon', 10], ['mineralHierro', 4], ['hierro', 5], ['cobre', 5], ['oro', 3], ['diamante', 1]],
    sells: [['Pico de hierro', 1], ['Hacha de hierro', 1], ['Pala de hierro', 1], ['Azada de hierro', 1], ['Cubo vacío', 1], ['Pico de piedra', 1], ['Espada de hierro', 1], ['Espada larga', 1], ['Hacha de guerra', 1], ['Armadura de cuero', 1], ['Armadura de hierro', 1], ['Lingote de hierro', 4], ['Arco', 1], ['Ballesta', 1], ['Pico de diamante', 1]] },
  tabernero: { purse: 50, pick: 6, buys: [['carne', 5], ['pescado', 5], ['Pescado tropical', 2], ['leche', 2], ['huevo', 6], ['Hogaza de pan', 3], ['trigo', 10], ['Montón de manzanas', 3]],
    sells: [['Plato con filete', 1], ['Plato con carne asada', 1], ['Cochinillo asado', 1], ['Cuenco de estofado', 1], ['Empanada', 1], ['Jarra de cerveza', 2], ['Hogaza de pan', 3], ['Rueda de queso', 1], ['Tarta de frutas', 1]] },
  soldado: { purse: 60, pick: 0, bounty: 2, buys: [['Hueso', 4], ['Hilo', 4], ['Tela', 4]], sells: [] },
};
// Los encargos: traer algo (como en buys) o acabar con monstruos. pay: monedas por cada monstruo.
const QUESTS = {
  bring: [['pescado', 6], ['trigo', 20], ['madera', 40], ['piedra', 60], ['carne', 8], ['lana', 8], ['hierro', 8], ['carbon', 15], ['ladrillo', 16], ['cristal', 16], ['cuero', 6], ['zanahoria', 16], ['patata', 16], ['calabaza', 5], ['huevo', 8], ['Hogaza de pan', 6], ['Antorcha', 16]],
  kill: [['zombi', 5, 4], ['esqueleto', 4, 5], ['arana', 4, 4], ['bandido', 3, 8]],
};
const TRADE = { buy: 2, sell: 4, prize: 1.7, stock: 3 };   // (worth por moneda; cuánto mejor pagan los encargos; tandas de cada cosa al día)

class Trade {
  constructor(game) { this.g = game; this.asks = new Map(); this.n = 0; }

  // ---------- Precios ----------
  // Qué bloques valen para q (un material o un nombre).
  static ids(q) { Craft.init(); return Craft.sets[q] || new Set([Bag.named(q)]); }
  static title(q) { return CRAFT_MATS[q] ? CRAFT_MATS[q].name : q; }
  static worth(id) {
    Craft.init();
    const m = Craft.matOf.get(id);
    if (m) return CRAFT_MATS[m].worth;
    if (id === SURV12.bone) return 3;
    if (id === SURV12.fish2) return 10;
    if (/^Huevo de (vaca|cerdo|oveja|gallina)$/.test(BLOCKS[id].name)) return 16;   // (no se fabrican)
    const P = Craft.price(id);
    return P ? Object.entries(P.cost).reduce((a, [k, n]) => a + n * CRAFT_MATS[k].worth, 0) / P.n : 1;
  }
  static value(q) { return CRAFT_MATS[q] ? CRAFT_MATS[q].worth : Trade.worth(Bag.named(q)); }
  static cost(id, n) { return Math.max(1, Math.ceil(Trade.worth(id) * n / TRADE.buy)); }              // lo que te piden
  static pays(q, n, more = 1) { return Math.max(1, Math.floor(Trade.value(q) * n / TRADE.sell * more)); }   // lo que te dan
  static rnd(text) { let h = 7; for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0; const r = mulberry32(h); r(); r(); return r; }

  // ---------- El mercado del día (el anfitrión) ----------
  // En los modos de hora fija el día no pasa: cada veinte minutos.
  today() { const g = this.g; return (g.time.day || 0) + (g.time.mode in FIXED_HOURS ? '.' + Math.floor(g.ticker.time / 1200) : ''); }
  market() { const w = this.g.world, d = this.today(); if (!w.market || w.market.day !== d) w.market = { day: d, shops: {}, kills: {}, done: {} }; return w.market; }
  static clean(m) { const ok = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {}); return m && typeof m === 'object' && typeof m.day === 'string' ? { day: m.day, shops: ok(m.shops), kills: ok(m.kills), done: ok(m.done), site: ok(m.site) } : null; }

  // La tienda de un puesto hoy: { job, coins, buys: [[q, n, monedas]], sells: [[id, n, monedas, tandas]] }.
  shop(post, job) {
    const M = this.market(), J = SHOPS[job], S = M.shops[post] && M.shops[post].job === job ? M.shops[post] : (M.shops[post] = { job, coins: J.purse, sold: {} }), r = Trade.rnd(M.day + '|' + post), l = J.sells.filter(([n]) => Bag.named(n) > 0);
    for (let i = l.length - 1; i > 0; i--) { const k = (r() * (i + 1)) | 0; [l[i], l[k]] = [l[k], l[i]]; }
    return { job, post, coins: S.coins, fixes: !!J.fixes, buys: J.buys.filter(([q]) => CRAFT_MATS[q] || Bag.named(q) > 0).map(([q, n]) => [q, n, Trade.pays(q, n, J.bounty || 1)]), sells: l.slice(0, J.pick).map(([n, k]) => { const id = Bag.named(n); return [id, k, Trade.cost(id, k), Math.max(0, TRADE.stock - (S.sold[n] || 0))]; }) };
  }
  // El encargo de hoy en el tablón de (x, y, z): { key, town, kind, what, n, pay, have (monstruos que lleva who), done }.
  // (kind 'site': limpiar un sitio que siga vigilado; se elige una vez al día y queda marcado en el mapa: places.js)
  quest(x, z, who) {
    const M = this.market(), v = Towns.at(this.g.world.villages, x + 0.5, z + 0.5), key = v ? Towns.key(v) : x + ',' + z, r = Trade.rnd('encargo' + M.day + '|' + key), calm = !this.g.monsters.on, kill = !calm && r() < 0.45, l = kill ? QUESTS.kill : QUESTS.bring, q = l[(r() * l.length) | 0], name = this.name(who), site = this.siteQuest(M, key, x, z, calm);
    if (site) return Object.assign(site, { key, town: (v && v.name) || '', done: !!(M.done[key] || {})[name], x, z });
    return { key, town: (v && v.name) || '', kind: kill ? 'kill' : 'bring', what: q[0], n: q[1], pay: kill ? q[1] * q[2] : Math.ceil(Trade.value(q[0]) * q[1] / TRADE.sell * TRADE.prize), have: kill ? Math.min(q[1], ((M.kills[name] || {})[q[0]]) || 0) : 0, done: !!(M.done[key] || {})[name], x, z };
  }
  siteQuest(M, key, x, z, calm) {
    const w = this.g.world, all = M.site || (M.site = {});
    if (all[key] === undefined) {
      let best = -1, d = 500;
      if (!calm && Trade.rnd('sitio' + M.day + '|' + key)() < 0.3) (w.sites || []).forEach((s, i) => { const q = Math.hypot(s.x - x, s.z - z); if (!SITES[s.kind].home && !s.clean && q < d) { d = q; best = i; } });
      all[key] = best;
      if (best >= 0 && !w.sites[best].mapped) { w.sites[best].mapped = 1; this.g.places.changed(); }
    }
    const s = w.sites && w.sites[all[key]];
    if (!s) return null;
    const dx = s.x - x, dz = s.z - z;
    return { kind: 'site', what: all[key], n: 1, pay: PLACES.prize, have: s.clean ? 1 : 0, text: 'Limpia: ' + SITES[s.kind].name, where: 'Está al ' + Places.way(dx, dz) + ', a ' + Math.round(Math.hypot(dx, dz)) + ' bloques. Lo tienes en el mapa.' };
  }
  name(who) { const g = this.g; return who ? 'i:' + (g.net.names.get(who) || who) : 'yo'; }
  killed(type, who) {
    const K = this.market().kills, n = this.name(who), k = K[n] || (K[n] = {});
    k[type] = (k[type] || 0) + 1;
  }

  // ---------- Los tratos ----------
  // Lo decide el anfitrión. op: open (qué hay), buy (se llevan la tanda i), sell (venden n tandas de buys[i]), board (el encargo), claim (lo han
  // cumplido). Devuelve { ok, why, shop | quest, id, n, coins }.
  deal(o, who = 0) {
    const g = this.g;
    if (!g.survival.on) return { ok: false, why: 'Solo en survival' };
    if (o.op === 'board' || o.op === 'claim') {
      if (![o.x, o.y, o.z].every(Number.isInteger) || g.world.get(o.x, o.y, o.z) !== SURV12.board) return { ok: false, why: 'Aquí ya no hay tablón' };
      const Q = this.quest(o.x, o.z, who);
      if (o.op === 'board') return { ok: true, quest: Q };
      if (Q.done) return { ok: false, why: 'Ese encargo ya lo has cobrado', quest: Q };
      if (Q.what !== o.what || (Q.kind !== 'bring' && Q.have < Q.n)) return { ok: false, why: 'Todavía no está', quest: Q };
      const D = this.market().done; (D[Q.key] || (D[Q.key] = {}))[this.name(who)] = 1; Q.done = true;
      return { ok: true, quest: Q, coins: Q.pay };
    }
    const m = g.mobs.byUid(o.m);
    if (!m || m.type !== 'villager') return { ok: false, why: 'Se ha ido' };
    if (m.wounded) return { ok: false, why: 'Está herido: vuelve mañana' };
    if (!m.job || !m.post || !SHOPS[m.job]) return { ok: false, why: 'No tiene oficio', idle: true };
    if (m.act !== 'trabajo' && g.villagers.duty(m, g.villagers.E || g.villagers.look()) !== 'work') return { ok: false, why: (m.job === 'tabernero' ? 'Abre por la tarde' : 'Ahora no está trabajando') + ': vuelve luego', idle: true };
    const S = this.market().shops, shop = () => this.shop(m.post, m.job), now = shop();
    if (o.op === 'open') return { ok: true, shop: now };
    if (o.op === 'buy') {
      const q = now.sells.find(([id]) => id === o.id);
      if (!q || !q[3]) return { ok: false, why: 'Ya no le queda', shop: now };
      if (o.pay !== q[2]) return { ok: false, why: 'Ha cambiado el precio', shop: now };
      const T = S[m.post], n = BLOCKS[q[0]].name; T.sold[n] = (T.sold[n] || 0) + 1; T.coins += q[2];
      return { ok: true, shop: shop(), id: q[0], n: q[1] };
    }
    const q = now.buys.find(([k]) => k === o.what);
    if (!q || o.pay !== q[2]) return { ok: false, why: 'Eso no lo compra', shop: now };
    if (S[m.post].coins < q[2]) return { ok: false, why: 'No le quedan monedas hasta mañana', shop: now };
    S[m.post].coins -= q[2];
    return { ok: true, shop: shop(), coins: q[2] };
  }

  // Lo pide el jugador de aquí: back(lo que han contestado).
  ask(o, back) {
    const g = this.g;
    if (!g.net.isClient) { back(this.deal(o)); return; }
    const n = ++this.n; this.asks.set(n, back); g.net.queue(Object.assign({ t: 'tq', n }, o)); g.net.flush();
    setTimeout(() => { if (this.asks.delete(n)) back({ ok: false, why: 'El anfitrión no contesta' }); }, 6000);
  }
  remote(ev) {
    const g = this.g;
    if (ev.t === 'tq' && g.net.isHost) { let r; try { r = this.deal(ev, ev.from); } catch (e) { console.error(e); r = { ok: false, why: 'No puede ser' }; } g.net.queue({ t: 'tr', to: ev.from, n: ev.n, r }); g.net.flush(); }
    else if (ev.t === 'tr' && ev.to === g.net.id && this.asks.has(ev.n)) { const back = this.asks.get(ev.n); this.asks.delete(ev.n); back(ev.r && typeof ev.r === 'object' ? ev.r : { ok: false, why: 'No puede ser' }); }
  }

  // Saca n de lo que valga para q: [[id, n], ...], para poder devolverlo; null si no hay bastante.
  hand(q, n) {
    const bag = this.g.bag, ids = Trade.ids(q), out = [];
    if (this.have(q) < n) return null;
    for (let i = BAG.size - 1; i >= 0 && n > 0; i--) { const s = bag.slots[i]; if (!s || !ids.has(s.id)) continue; const id = s.id, k = bag.takeSlot(i, n); n -= k; out.push([id, k]); }
    bag.changed();
    return out;
  }
  have(q) { const ids = Trade.ids(q); return this.g.bag.slots.reduce((a, s) => a + (s && ids.has(s.id) ? s.n : 0), 0); }
  refund(l) { for (const [id, k] of l) this.g.bag.add(id, k); }

  // ---------- La ventana del comercio ----------
  // Clic derecho en un aldeano, en survival. Si no está trabajando, lo de siempre: su casa y su oficio.
  talk(m) {
    const g = this.g, uid = g.net.isClient ? m.rid : m.uid;
    g.mouse[2] = false;
    this.ask({ op: 'open', m: uid }, (r) => {
      if (r.ok) { this.open(m, uid, r.shop); return; }
      if (r.idle && !g.net.isClient) { g.openVillager(m); $('dlgBody').prepend(el('p', 'dlgNote', r.why === 'No tiene oficio' ? 'No tiene oficio: pon un Cartel de oficio para que trabaje, y podrás comerciar con él.' : r.why + '.')); return; }
      g.toast(r.why);
    });
  }
  open(m, uid, S) {
    const g = this.g, body = g.openDialog(JOBS[S.job].name);
    if (document.pointerLockElement) document.exitPointerLock();
    $('dialog').firstElementChild.classList.add('wide');
    Guide.mark('comercio', g.bag);
    const draw = (shop, said) => {
      S = shop || S; body.innerHTML = '';
      const top = body.appendChild(el('div', 'tradeTop'));
      top.appendChild(el('span', '', 'Tienes ' + (g.bag.coins || 0) + ' monedas')); top.appendChild(el('span', '', 'Le quedan ' + S.coins));
      if (said) body.appendChild(el('p', 'dlgNote', said));
      const cols = body.appendChild(el('div', 'tradeCols')), col = (t) => { const c = cols.appendChild(el('div', 'tradeCol')); c.appendChild(el('div', 'bagLabel', t)); return c; };
      const row = (c, id, text, price, able, run) => { const b = c.appendChild(el('button', 'mc-btn small tradeRow')); const i = b.appendChild(el('img')); i.src = Textures.icon(id); b.appendChild(el('span', '', text)); b.appendChild(el('b', '', price)); b.disabled = !able; b.onclick = () => { for (const x of body.querySelectorAll('button')) x.disabled = true; run(); }; b.dataset.id = id; b.onmouseenter = () => ItemHelp.showAt(ItemHelp.of(id), b.getBoundingClientRect()); b.onmouseleave = () => ItemHelp.hide(); return b; };
      const sell = col(S.job === 'soldado' ? 'Te recompensa por' : 'Te compra');
      for (const [q, n, pay] of S.buys) {
        const have = this.have(q);
        row(sell, [...Trade.ids(q)][0], n + ' × ' + Trade.title(q) + ' (tienes ' + have + ')', '+' + pay, have >= n && S.coins >= pay, () => {
          const l = this.hand(q, n);
          if (!l) { draw(); return; }
          this.ask({ op: 'sell', m: uid, what: q, pay }, (r) => { if (r.ok) { g.bag.earn(r.coins); Sound.pop(); } else this.refund(l); if (this.shown(body)) draw(r.shop, r.ok ? '' : r.why); });
        });
      }
      if (S.sells.length) {
        const buy = col('Te vende');
        for (const [id, n, price, left] of S.sells) row(buy, id, (n > 1 ? n + ' × ' : '') + BLOCKS[id].name + (left ? '' : ' (agotado)'), String(price), left > 0 && g.bag.coins >= price, () => {
          if (!g.bag.fits([[id, n]])) { draw(null, 'No te cabe: haz sitio en el inventario'); return; }
          g.bag.earn(-price);
          this.ask({ op: 'buy', m: uid, id, pay: price }, (r) => { if (r.ok) { g.bag.add(r.id, r.n); Sound.pop(); } else g.bag.earn(price); if (this.shown(body)) draw(r.shop, r.ok ? '' : r.why); });
        });
      }
      if (S.fixes) {
        const fix = col('Te repara'), l = [...g.bag.slots, g.bag.armor].filter((s) => s && s.w);
        if (!l.length) fix.appendChild(el('p', 'dlgNote', 'No llevas nada gastado.'));
        for (const s of l) { const price = Trade.fixCost(s); row(fix, s.id, BLOCKS[s.id].name + ' (' + Math.round(TOOLS.left(s) / TOOLS.life(s.id) * 100) + ' %)', String(price), g.bag.coins >= price, () => { g.bag.earn(-price); delete s.w; g.bag.changed(); Sound.block('place', 'metal'); draw(null, BLOCKS[s.id].name + ': como nueva'); }); }
      }
      const end = body.appendChild(el('div', 'row')), button = (t, run) => { end.appendChild(el('button', 'mc-btn', t)).onclick = () => { ItemHelp.hide(); g.closeDialog(); run(); }; };
      if (!g.net.isClient) button('Su casa y su oficio…', () => g.openVillager(m));
      button('Cerrar', () => g.lock());
    };
    draw();
  }
  shown(body) { return body.isConnected && !$('dialog').classList.contains('hidden') && !!body.querySelector('.tradeTop, .questBox'); }
  // Lo que cobra el herrero por arreglarla: según lo gastada que esté, como mucho dos tercios de lo que cuesta nueva.
  static fixCost(s) { return Math.max(1, Math.ceil(Trade.cost(s.id, 1) * 0.66 * s.w / TOOLS.life(s.id))); }

  // ---------- El tablón de encargos ----------
  board(x, y, z) {
    const g = this.g;
    if (!g.survival.on) { g.works.open(); return; }   // (en creativo no hay encargos, pero sí retos de construcción)
    g.mouse[2] = false;
    this.ask({ op: 'board', x, y, z }, (r) => {
      if (!r.ok) { g.toast(r.why); return; }
      if (document.pointerLockElement) document.exitPointerLock();
      const body = g.openDialog('Tablón de encargos');
      Guide.mark('encargo', g.bag);
      const draw = (Q, said) => {
        body.innerHTML = '';
        const site = Q.kind === 'site', kill = site || Q.kind === 'kill', have = kill ? Q.have : this.have(Q.what), b = body.appendChild(el('div', 'questBox')), what = site ? '' : kill ? MONSTERS[Q.what].name.toLowerCase() + 's' : Trade.title(Q.what);
        b.appendChild(el('div', 'guideTop', 'El encargo de hoy' + (Q.town ? ' en ' + Q.town : '')));
        b.appendChild(el('b', '', site ? Q.text : kill ? 'Acaba con ' + Q.n + ' ' + what : 'Trae ' + Q.n + ' × ' + what));
        b.appendChild(el('p', '', Q.done ? 'Hecho y cobrado. Mañana habrá otro.' : (site ? (have ? 'Ya está limpio.' : Q.where) : kill ? 'Llevas ' + have + ' de ' + Q.n + '. Vale en cualquier sitio.' : 'Tienes ' + have + '.') + ' Pagan ' + Q.pay + ' monedas.'));
        if (said) body.appendChild(el('p', 'dlgNote', said));
        const row = body.appendChild(el('div', 'row')), ok = row.appendChild(el('button', 'mc-btn', kill ? 'Cobrar' : 'Entregar'));
        ok.id = 'questDo'; ok.disabled = Q.done || have < Q.n;
        ok.onclick = () => {
          ok.disabled = true;
          const l = kill ? [] : this.hand(Q.what, Q.n);
          if (!l) { draw(Q); return; }
          this.ask({ op: 'claim', x, y, z, what: Q.what }, (q) => { if (q.ok) { g.bag.earn(q.coins); g.prog.count('encargos'); Sound.pop(); } else this.refund(l); if (this.shown(body)) draw(q.quest || Q, q.ok ? '¡Gracias! +' + q.coins + ' monedas' : q.why); });
        };
        row.appendChild(el('button', 'mc-btn', 'Retos de construcción')).onclick = () => g.works.open();
        row.appendChild(el('button', 'mc-btn', 'Cerrar')).onclick = () => { g.closeDialog(); g.lock(); };
      };
      draw(r.quest);
    });
  }
}
