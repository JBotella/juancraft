'use strict';

// =====================================================================
//  Carga los archivos del juego fuera del navegador, en un contexto de Node con un document,
//  un localStorage y un THREE de mentira. Así se pueden comprobar los bloques, las texturas y
//  la física sin abrir el juego ni mirar la consola del navegador.
//
//  No forma parte del juego: nada de js/ carga esto. Es solo para comprobar.
// =====================================================================

const fs = require('fs');
const vm = require('vm');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const JS = path.join(RAIZ, 'js');

// Los mismos archivos que carga index.html, hasta donde hace falta (sin renderizado).
const BLOQUES = ['config.js', 'noise.js', 'blocks.js', 'audio.js', 'blocks-modern.js',
  'blocks-v7.js', 'blocks-v9.js', 'blocks-v10.js', 'blocks-v11.js', 'blocks-v12.js', 'blocks-v13.js', 'blocks-data.js', 'blocks-user.js', 'world.js'];

function nuevoContexto(extra = []) {
  const sb = {
    console, Math, JSON, Set, Map, WeakMap, WeakSet, Array, Object, Number, String, Boolean, Date, RegExp,
    Error, TypeError, RangeError, isNaN, isFinite, parseInt, parseFloat, Symbol, Promise,
    Uint8Array, Uint16Array, Uint32Array, Int8Array, Int16Array, Int32Array, Float32Array, Float64Array,
    ArrayBuffer, DataView, setTimeout, clearTimeout, setInterval, clearInterval,
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    performance: { now: () => 0 },
    requestAnimationFrame: () => 0,
  };
  sb.self = sb; sb.window = sb; sb.globalThis = sb;
  sb.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  sb.document = {
    createElement: () => ({ getContext: () => ({}), style: {}, appendChild: () => {} }),
    getElementById: () => null, addEventListener: () => {}, write: () => {}, body: { appendChild: () => {} },
  };
  sb.navigator = { userAgent: 'node', language: 'es' };
  sb.THREE = { Color: function () {}, Vector3: function () {}, MathUtils: {} };

  const ctx = vm.createContext(sb);
  const cargados = [];
  for (const f of BLOQUES.concat(extra)) {
    const src = fs.readFileSync(path.join(JS, f), 'utf8');
    try { vm.runInContext(src, ctx, { filename: f }); cargados.push(f); }
    catch (e) { throw new Error('al cargar js/' + f + ': ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 5).join('\n')); }
  }
  return { ctx, cargados, ejec: (codigo) => vm.runInContext(codigo, ctx) };
}

// API de pintura equivalente a la de textures.js, pero que en vez de dibujar comprueba los valores.
// Devuelve { api, pintadas } (pintadas: casilla -> cuántos píxeles ha tocado).
function pintorDePrueba() {
  const pintadas = {};
  let actual = 0;
  const num = (v) => { if (typeof v !== 'number' || !isFinite(v)) throw new Error('color no numérico: ' + v); return v; };
  const col = (c) => { if (!Array.isArray(c) || c.length < 3) throw new Error('color no es [r,g,b]: ' + JSON.stringify(c)); c.forEach(num); return c; };
  const toca = (n) => { pintadas[actual] = (pintadas[actual] || 0) + n; };
  const api = {
    px: (t, x, y, c, a = 255) => { if (typeof t !== 'number') throw new Error('casilla no numérica'); col(c); num(a); toca(1); },
    getPx: () => [128, 128, 128],
    fill: (t, c) => { col(c); toca(256); },
    specks: (t, n, colores) => { colores.forEach(col); },
    vary: (c) => col(c).slice(),
    sh: (c, f) => col(c).map((v) => v * num(f)),
    mix: (a, b, t) => col(a).map((v, i) => v + (col(b)[i] - v) * num(t)),
    pick: (arr) => arr[0],
    rand: () => 0.5,
    blank: () => {},
    copyTile: () => toca(256),
  };
  // Pintores con nombre (stone, metal, brick...): aquí solo comprueban los colores que reciben.
  for (const n of ['stone', 'dirt', 'grassTop', 'grassSide', 'cobble', 'planks', 'bedrock', 'sand', 'gravel',
    'ore', 'logSide', 'logTop', 'leaves', 'glass', 'wool', 'blob', 'stem', 'metal', 'brick', 'smooth',
    'stoneBrick', 'quartz', 'speckled', 'logSideColor', 'logTopColor', 'ice', 'gem', 'torch', 'door',
    'trapdoor', 'ladder', 'sandstoneSide']) {
    api[n] = (t, ...resto) => {
      for (const a of resto) if (Array.isArray(a)) { if (typeof a[0] === 'number') col(a); else a.forEach((c) => Array.isArray(c) && col(c)); }
      toca(256);
    };
  }
  return { api, pintadas, casilla: (t) => { actual = t; } };
}

module.exports = { RAIZ, JS, BLOQUES, nuevoContexto, pintorDePrueba };
