// Paleta del laboratorio y mapas de color (CPU y GLSL).

export const PALETA = {
  E: 0xff7a45,        // campo eléctrico (coral)
  B: 0x38bdf8,        // campo magnético (celeste)
  S: 0xfbbf24,        // vector de Poynting / energía (oro)
  pos: 0xff4d5e,      // carga positiva
  neg: 0x4d8bff,      // carga negativa
  cobre: 0xc87533,
  hierro: 0x8b96a5,
  acento: 0x5eead4,
  tenue: 0x334155,
};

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

export const mapaCalor = (t) => rampa(INFERNO, t);
export const mapaDivergente = (t) => rampa(DIVERGENTE, (t + 1) / 2); // t ∈ [−1, 1]
export const mapaGlaciar = (t) => rampa(GLACIAR, t);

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

export const GLSL_MAPAS =
  glslRampa('inferno', INFERNO) + glslRampa('divergente01', DIVERGENTE) + glslRampa('glaciar', GLACIAR);
