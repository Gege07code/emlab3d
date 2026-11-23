// Leyes de Maxwell «vivas» del laboratorio: cada ley se comprueba con DOS cálculos independientes.
//
//   Ley de Gauss:  Φ = ∯ E·dA  (cuadratura numérica del campo sobre la superficie)
//                  Q_enc / ε₀  (carga encerrada calculada por GEOMETRÍA: qué parte de cada
//                               fuente queda dentro de la superficie; no usa el campo)
//
// Superficies (SI):  { tipo: 'esfera', c: [x,y,z], r }   { tipo: 'cubo', c: [x,y,z], lado }

import { EPS0 } from './constantes.js';
import { cargaFuente, basePerpendicular } from './cargas3d.js';

// ───────────── Cuadratura de Gauss–Legendre ─────────────
const cacheGL = new Map();

/** Nodos y pesos de Gauss–Legendre de n puntos en [−1, 1] (raíces de Pₙ por Newton). */
export function gaussLegendre(n) {
  if (cacheGL.has(n)) return cacheGL.get(n);
  const x = new Float64Array(n), w = new Float64Array(n);
  for (let i = 0; i < Math.ceil(n / 2); i++) {
    let z = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5));
    let dp = 0;
    for (let it = 0; it < 100; it++) {
      let p0 = 1, p1 = z;
      for (let k = 2; k <= n; k++) { const p2 = ((2 * k - 1) * z * p1 - (k - 1) * p0) / k; p0 = p1; p1 = p2; }
      dp = (n * (z * p1 - p0)) / (z * z - 1);
      const dz = p1 / dp;
      z -= dz;
      if (Math.abs(dz) < 1e-15) break;
    }
    x[i] = -z; x[n - 1 - i] = z;
    w[i] = w[n - 1 - i] = 2 / ((1 - z * z) * dp * dp);
  }
  const r = { x, w };
  cacheGL.set(n, r);
  return r;
}

// ───────────── Flujo de un campo a través de una superficie cerrada ─────────────

/**
 * Φ = ∯ F·n dA, con n hacia afuera. `campo(x, y, z, out)` escribe el vector en out.
 * Esfera: Gauss–Legendre en cos θ × regla del trapecio en φ (exacta para funciones periódicas).
 * Cubo: Gauss–Legendre bidimensional en cada una de las 6 caras.
 * `res` controla la resolución (número de nodos en cada dirección).
 */
export function flujoSuperficie(campo, sup, res = 64) {
  const F = [0, 0, 0];
  let flujo = 0;
  if (sup.tipo === 'esfera') {
    const { x: mu, w } = gaussLegendre(res);
    const nphi = 2 * res, r = sup.r, dphi = (2 * Math.PI) / nphi;
    for (let i = 0; i < res; i++) {
      const ct = mu[i], st = Math.sqrt(1 - ct * ct);
      for (let j = 0; j < nphi; j++) {
        const ph = (j + 0.5) * dphi;
        const nx = st * Math.cos(ph), ny = st * Math.sin(ph), nz = ct;
        campo(sup.c[0] + r * nx, sup.c[1] + r * ny, sup.c[2] + r * nz, F);
        flujo += (F[0] * nx + F[1] * ny + F[2] * nz) * w[i] * dphi;
      }
    }
    return flujo * r * r;
  }
  if (sup.tipo === 'cubo') {
    const { x: t, w } = gaussLegendre(res);
    const a = sup.lado / 2;
    for (let eje = 0; eje < 3; eje++) {
      const e1 = (eje + 1) % 3, e2 = (eje + 2) % 3;
      for (const signo of [-1, 1]) {
        const P = [0, 0, 0];
        for (let i = 0; i < res; i++) {
          for (let j = 0; j < res; j++) {
            P[eje] = sup.c[eje] + signo * a;
            P[e1] = sup.c[e1] + a * t[i];
            P[e2] = sup.c[e2] + a * t[j];
            campo(P[0], P[1], P[2], F);
            flujo += signo * F[eje] * w[i] * w[j] * a * a;
          }
        }
      }
    }
    return flujo;
  }
  throw new Error(`Superficie desconocida: ${sup.tipo}`);
}

// ───────────── Carga encerrada (geometría pura) ─────────────

/** ¿El punto p está dentro de la superficie? */
export function dentro(sup, p) {
  if (sup.tipo === 'esfera') return Math.hypot(p[0] - sup.c[0], p[1] - sup.c[1], p[2] - sup.c[2]) < sup.r;
  const a = sup.lado / 2;
  return Math.abs(p[0] - sup.c[0]) < a && Math.abs(p[1] - sup.c[1]) < a && Math.abs(p[2] - sup.c[2]) < a;
}

/** Fracción del segmento A→B (parámetro t ∈ [0, 1]) que queda dentro de la superficie. */
function fraccionSegmento(sup, A, B) {
  const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
  let t0 = 0, t1 = 1;
  if (sup.tipo === 'esfera') {
    // |A + t d − c|² = r²  →  a t² + b t + c = 0
    const m = [A[0] - sup.c[0], A[1] - sup.c[1], A[2] - sup.c[2]];
    const qa = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
    const qb = 2 * (m[0] * d[0] + m[1] * d[1] + m[2] * d[2]);
    const qc = m[0] * m[0] + m[1] * m[1] + m[2] * m[2] - sup.r * sup.r;
    const disc = qb * qb - 4 * qa * qc;
    if (disc <= 0) return 0;
    const s = Math.sqrt(disc);
    t0 = Math.max(0, (-qb - s) / (2 * qa));
    t1 = Math.min(1, (-qb + s) / (2 * qa));
  } else {
    // recorte por «losas» (algoritmo de Liang–Barsky) contra el cubo
    const a = sup.lado / 2;
    for (let k = 0; k < 3; k++) {
      const lo = sup.c[k] - a, hi = sup.c[k] + a;
      if (Math.abs(d[k]) < 1e-30) { if (A[k] < lo || A[k] > hi) return 0; continue; }
      let ta = (lo - A[k]) / d[k], tb = (hi - A[k]) / d[k];
      if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    }
  }
  return Math.max(0, t1 - t0);
}

/**
 * Fracción de un anillo dentro de la superficie.
 * Esfera: exacta. Los puntos del anillo cumplen |P(φ) − c|² = α + β cos φ + γ sen φ, así que
 * la condición «dentro» es un arco que se calcula en forma cerrada.
 * Cubo: muestreo uniforme de 20 000 puntos del anillo (error < 10⁻⁴).
 */
function fraccionAnillo(sup, f) {
  const { u, v } = basePerpendicular(f.n);
  const m = [f.c[0] - sup.c[0], f.c[1] - sup.c[1], f.c[2] - sup.c[2]];
  if (sup.tipo === 'esfera') {
    const alfa = m[0] * m[0] + m[1] * m[1] + m[2] * m[2] + f.R * f.R;
    const beta = 2 * f.R * (m[0] * u[0] + m[1] * u[1] + m[2] * u[2]);
    const gama = 2 * f.R * (m[0] * v[0] + m[1] * v[1] + m[2] * v[2]);
    const amp = Math.hypot(beta, gama);
    // dentro ⇔ amp·cos(φ − φ₀) < r² − α
    const lim = sup.r * sup.r - alfa;
    if (amp < 1e-300) return lim > 0 ? 1 : 0;
    const c = lim / amp;
    if (c >= 1) return 1;
    if (c <= -1) return 0;
    return 1 - Math.acos(c) / Math.PI;   // arco donde cos(φ − φ₀) < c
  }
  const N = 20000;
  let n = 0;
  for (let i = 0; i < N; i++) {
    const a = (2 * Math.PI * (i + 0.5)) / N, ca = f.R * Math.cos(a), sa = f.R * Math.sin(a);
    if (dentro(sup, [f.c[0] + ca * u[0] + sa * v[0], f.c[1] + ca * u[1] + sa * v[1], f.c[2] + ca * u[2] + sa * v[2]])) n++;
  }
  return n / N;
}

/** Carga encerrada por la superficie [C], calculada solo con geometría. */
export function cargaEncerrada(fuentes, sup) {
  let q = 0;
  for (const f of fuentes) {
    if (f.tipo === 'puntual') { if (dentro(sup, f.p)) q += f.q; }
    else if (f.tipo === 'segmento') q += cargaFuente(f) * fraccionSegmento(sup, f.a, f.b);
    else if (f.tipo === 'anillo') q += cargaFuente(f) * fraccionAnillo(sup, f);
  }
  return q;
}

/** Comparación completa de la ley de Gauss: { flujo, qenc, teorico = qenc/ε₀ }. */
export function leyDeGauss(campo, fuentes, sup, res = 64) {
  const flujo = flujoSuperficie(campo, sup, res);
  const qenc = cargaEncerrada(fuentes, sup);
  return { flujo, qenc, teorico: qenc / EPS0 };
}
