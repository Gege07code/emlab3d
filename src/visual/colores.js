// Paleta del laboratorio y mapas de color (CPU y GLSL). Cada mapa tiene una versión para fondo
// oscuro y otra para fondo claro: en el tema claro los valores débiles se acercan al fondo
// (casi blanco) y los fuertes son oscuros y saturados; en el oscuro es al revés.

import { tema, colorNum } from '../nucleo/tema.js';

export const PALETA = {
  get E() { return colorNum(0xff7a45); },      // campo eléctrico
  get B() { return colorNum(0x38bdf8); },      // campo magnético
  get S() { return colorNum(0xfbbf24); },      // vector de Poynting / energía
  get pos() { return colorNum(0xff4d5e); },    // carga positiva
  get neg() { return colorNum(0x4d8bff); },    // carga negativa
  cobre: 0xc87533,
  hierro: 0x8b96a5,
  get acento() { return colorNum(0x5eead4); },
  get tenue() { return tema.claro ? 0xb9c0ca : 0x334155; },
};

/**
 * Escribe en `destino[k*3..]` el color `c` desvanecido hacia el fondo `fondo` (f = 1 pleno, 0 fondo).
 * En el tema oscuro el fondo es negro, así que equivale a multiplicar el color por f.
 */
export function desvanecer(destino, k, c, f, fondo) {
  destino[k * 3] = fondo[0] + (c[0] - fondo[0]) * f;
  destino[k * 3 + 1] = fondo[1] + (c[1] - fondo[1]) * f;
  destino[k * 3 + 2] = fondo[2] + (c[2] - fondo[2]) * f;
}

/** Color de fondo del visor como [r, g, b] en 0..1 (para desvanecer hacia el fondo). */
export function fondoRgb() {
  const c = tema.css('--visor') || (tema.claro ? '#f3f5f8' : '#1c1f24');
  const n = parseInt(c.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const lerp = (a, b, t) => a + (b - a) * t;

function rampa(paradas, t) {
  t = Math.min(1, Math.max(0, t));
  const n = paradas.length - 1;
  const i = Math.min(n - 1, Math.floor(t * n));
  const u = t * n - i;
  const a = paradas[i], b = paradas[i + 1];
  return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
}

// "inferno" simplificado: negro-violeta-rojo-naranja-amarillo
const INFERNO = [
  [0.0, 0.0, 0.02], [0.16, 0.04, 0.33], [0.42, 0.09, 0.43], [0.68, 0.19, 0.33],
  [0.89, 0.36, 0.16], [0.98, 0.62, 0.04], [0.99, 0.95, 0.6],
];
// divergente: azul (negativo) – fondo – rojo (positivo)
const DIVERGENTE = [
  [0.55, 0.78, 1.0], [0.18, 0.42, 0.95], [0.07, 0.1, 0.2], [0.95, 0.25, 0.3], [1.0, 0.75, 0.65],
];
// frío para campo magnético
const GLACIAR = [
  [0.0, 0.02, 0.06], [0.03, 0.16, 0.35], [0.05, 0.42, 0.66], [0.22, 0.74, 0.97], [0.85, 0.97, 1.0],
];

// Versiones para fondo claro
const CALOR_CLARO = [
  [1.0, 0.98, 0.88], [0.99, 0.86, 0.5], [0.96, 0.58, 0.2], [0.82, 0.25, 0.12], [0.55, 0.06, 0.18], [0.27, 0.02, 0.22],
];
const DIVERGENTE_CLARO = [
  [0.06, 0.24, 0.66], [0.45, 0.63, 0.92], [0.97, 0.97, 0.98], [0.94, 0.52, 0.46], [0.66, 0.08, 0.12],
];
const GLACIAR_CLARO = [
  [0.96, 0.98, 1.0], [0.72, 0.86, 0.97], [0.33, 0.62, 0.9], [0.09, 0.34, 0.7], [0.02, 0.13, 0.38],
];

export const mapaCalor = (t) => rampa(tema.claro ? CALOR_CLARO : INFERNO, t);
export const mapaDivergente = (t) => rampa(tema.claro ? DIVERGENTE_CLARO : DIVERGENTE, (t + 1) / 2); // t ∈ [−1, 1]
export const mapaGlaciar = (t) => rampa(tema.claro ? GLACIAR_CLARO : GLACIAR, t);

/** Convierte un color hexadecimal a [r, g, b] en 0..1. */
export const hexARgb = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

/** Escala logarítmica normalizada: lleva |v| ∈ [vmin, vmax] a [0, 1]. */
export function escalaLog(v, vmin, vmax) {
  const a = Math.abs(v);
  if (a <= vmin) return 0;
  return Math.min(1, Math.log(a / vmin) / Math.log(vmax / vmin));
}

/** Escala logarítmica con signo (para potenciales): devuelve valor en [−1, 1]. */
export function escalaLogSigno(v, v0, vmax) {
  const s = Math.sign(v);
  return (s * Math.log1p(Math.abs(v) / v0)) / Math.log1p(vmax / v0);
}

function glslRampa(nombre, paradas) {
  const n = paradas.length - 1;
  const c = paradas.map((p) => `vec3(${p.map((x) => x.toFixed(3)).join(',')})`);
  let s = `vec3 ${nombre}(float t){ t=clamp(t,0.0,1.0); float x=t*${n}.0;\n`;
  for (let i = 0; i < n; i++) {
    s += `  if(x<=${i + 1}.0) return mix(${c[i]},${c[i + 1]},x-${i}.0);\n`;
  }
  return s + `  return ${c[n]};\n}\n`;
}

/** Funciones GLSL de los mapas de color para el tema actual (se leen al crear cada material). */
export function glslMapas() {
  return tema.claro
    ? glslRampa('inferno', CALOR_CLARO) + glslRampa('divergente01', DIVERGENTE_CLARO) + glslRampa('glaciar', GLACIAR_CLARO)
    : glslRampa('inferno', INFERNO) + glslRampa('divergente01', DIVERGENTE) + glslRampa('glaciar', GLACIAR);
}
