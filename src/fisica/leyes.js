// Leyes de Maxwell «vivas» del laboratorio: cada ley se comprueba con DOS cálculos independientes.
//
//   Ley de Gauss:  Φ = ∯ E·dA  (cuadratura numérica del campo sobre la superficie)
//                  Q_enc / ε₀  (carga encerrada calculada por GEOMETRÍA: qué parte de cada
//                               fuente queda dentro de la superficie; no usa el campo)
//
// Superficies (SI):  { tipo: 'esfera', c: [x,y,z], r }   { tipo: 'cubo', c: [x,y,z], lado }

import { EPS0 } from './constantes.js';
import { cargaFuente, basePerpendicular, discretizar } from './cargas3d.js';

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

// ───────────── Flujo con cuadratura ADAPTATIVA ─────────────
// Cuando una línea o un anillo de carga atraviesa la superficie, el campo crece como 1/ρ cerca del
// punto de cruce. La singularidad es integrable, pero una regla fija converge muy lento (0,8 % con
// 64 nodos). Aquí el dominio de parámetros se divide en parches; cada parche se integra con
// Gauss–Legendre 4×4 y con sus 4 hijos, y solo se subdividen los parches donde las dos estimaciones
// difieren más que su parte de la tolerancia. Así los nodos se concentran solos cerca de los cruces.

const GL4 = gaussLegendre(4);

function integrarParche(g, u0, u1, v0, v1) {
  const hu = (u1 - u0) / 2, hv = (v1 - v0) / 2, cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
  let s = 0;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      const v = g(cu + hu * GL4.x[i], cv + hv * GL4.x[j]);
      if (isFinite(v)) s += GL4.w[i] * GL4.w[j] * v;   // un nodo justo sobre una carga lineal: medida cero
    }
  }
  return s * hu * hv;
}

/**
 * ∬ g(u, v) du dv sobre [u0,u1]×[v0,v1], adaptativo GLOBAL: siempre se subdivide el parche con el
 * mayor error estimado (|estimación con 4 hijos − estimación del parche|), hasta que la suma de los
 * errores baje de `tol` o se agote `contador.max`. Así el esfuerzo se concentra en las singularidades.
 */
function integrarAdaptativo(g, u0, u1, v0, v1, tol, contador, nu = 1, nv = 1) {
  const monticulo = [];                       // montículo binario por error (el mayor arriba)
  const subir = (i) => { while (i > 0) { const p = (i - 1) >> 1; if (monticulo[p].err >= monticulo[i].err) break; [monticulo[p], monticulo[i]] = [monticulo[i], monticulo[p]]; i = p; } };
  const bajar = (i) => {
    for (;;) {
      const l = 2 * i + 1, r = l + 1; let m = i;
      if (l < monticulo.length && monticulo[l].err > monticulo[m].err) m = l;
      if (r < monticulo.length && monticulo[r].err > monticulo[m].err) m = r;
      if (m === i) return;
      [monticulo[m], monticulo[i]] = [monticulo[i], monticulo[m]]; i = m;
    }
  };
  let total = 0, errTotal = 0;
  const agregar = (a, b, c, d, I0) => {
    const mu = (a + b) / 2, mv = (c + d) / 2;
    const hijos = [[a, mu, c, mv], [mu, b, c, mv], [a, mu, mv, d], [mu, b, mv, d]];
    const Ih = hijos.map((h) => integrarParche(g, ...h));
    contador.evals += 64;
    const I1 = Ih[0] + Ih[1] + Ih[2] + Ih[3];
    const nodo = { hijos, Ih, I1, err: Math.abs(I1 - I0) };
    total += I1; errTotal += nodo.err;
    monticulo.push(nodo); subir(monticulo.length - 1);
  };
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = u0 + ((u1 - u0) * i) / nu, b = u0 + ((u1 - u0) * (i + 1)) / nu;
      const c = v0 + ((v1 - v0) * j) / nv, d = v0 + ((v1 - v0) * (j + 1)) / nv;
      contador.evals += 16;
      agregar(a, b, c, d, integrarParche(g, a, b, c, d));
    }
  }
  const minimo = 1e-9 * (u1 - u0);            // no se subdivide por debajo de este tamaño
  while (errTotal > tol && contador.evals < contador.max && monticulo.length) {
    const peor = monticulo[0];
    const ultimo = monticulo.pop();
    if (monticulo.length) { monticulo[0] = ultimo; bajar(0); }
    if (peor.hijos[0][1] - peor.hijos[0][0] < minimo) { peor.err = 0; continue; }   // ya es diminuto: se acepta
    total -= peor.I1; errTotal -= peor.err;
    peor.hijos.forEach((h, k) => agregar(...h, peor.Ih[k]));
  }
  return total;
}

/**
 * Φ = ∯ F·n dA con cuadratura adaptativa (ver arriba). `tolRel` es relativa a `escala`
 * (por ejemplo Σ|Q|/ε₀). Devuelve { flujo, evals }.
 */
export function flujoAdaptativo(campo, sup, { escala = 1, tolRel = 1e-7, maxEvals = 400000, absoluto = false } = {}) {
  const ab = absoluto ? Math.abs : (x) => x;   // con absoluto: ∯|F·n| dA
  const F = [0, 0, 0];
  const contador = { evals: 0, max: maxEvals };
  const tol = tolRel * escala;
  let flujo = 0;
  if (sup.tipo === 'esfera') {
    // parámetros u = cos θ ∈ [−1, 1] y φ ∈ [0, 2π]: dA = r² du dφ (sin singularidad en los polos)
    const r = sup.r;
    const g = (u, ph) => {
      const st = Math.sqrt(Math.max(0, 1 - u * u));
      const nx = st * Math.cos(ph), ny = st * Math.sin(ph), nz = u;
      campo(sup.c[0] + r * nx, sup.c[1] + r * ny, sup.c[2] + r * nz, F);
      return ab(F[0] * nx + F[1] * ny + F[2] * nz) * r * r;
    };
    flujo = integrarAdaptativo(g, -1, 1, 0, 2 * Math.PI, tol, contador, 4, 8);
  } else if (sup.tipo === 'cubo') {
    const a = sup.lado / 2;
    for (let eje = 0; eje < 3; eje++) {
      const e1 = (eje + 1) % 3, e2 = (eje + 2) % 3;
      for (const signo of [-1, 1]) {
        const P = [0, 0, 0];
        const g = (s, t) => {
          P[eje] = sup.c[eje] + signo * a; P[e1] = sup.c[e1] + s; P[e2] = sup.c[e2] + t;
          campo(P[0], P[1], P[2], F);
          return ab(signo * F[eje]);
        };
        flujo += integrarAdaptativo(g, -a, a, -a, a, tol / 6, contador, 2, 2);
      }
    }
  } else throw new Error(`Superficie desconocida: ${sup.tipo}`);
  return { flujo, evals: contador.evals, agotado: contador.evals > contador.max };
}

/** Distancia con signo a la superficie (negativa dentro). */
function distanciaConSigno(sup, p) {
  if (sup.tipo === 'esfera') return Math.hypot(p[0] - sup.c[0], p[1] - sup.c[1], p[2] - sup.c[2]) - sup.r;
  return Math.max(Math.abs(p[0] - sup.c[0]), Math.abs(p[1] - sup.c[1]), Math.abs(p[2] - sup.c[2])) - sup.lado / 2;
}

/**
 * ¿La fuente TOCA la superficie sin atravesarla (tangente) o una carga puntual está sobre ella?
 * Ahí el campo es infinito en la propia superficie y la ley de Gauss no se puede comprobar.
 * Se muestrea la fuente y se busca un punto a menos de `tol` de la superficie que no sea un cruce.
 */
export function tocaSuperficie(sup, f, tol = 2e-4) {
  if (f.tipo === 'puntual') return Math.abs(distanciaConSigno(sup, f.p)) < tol;
  const N = 2000, pts = [];
  if (f.tipo === 'segmento') {
    for (let i = 0; i <= N; i++) { const t = i / N; pts.push([0, 1, 2].map((k) => f.a[k] + t * (f.b[k] - f.a[k]))); }
  } else if (f.tipo === 'anillo') {
    const { u, v } = basePerpendicular(f.n);
    for (let i = 0; i <= N; i++) {
      const a = (2 * Math.PI * i) / N, ca = f.R * Math.cos(a), sa = f.R * Math.sin(a);
      pts.push([0, 1, 2].map((k) => f.c[k] + ca * u[k] + sa * v[k]));
    }
  } else {
    // superficies y volúmenes: toca sin cruzar si queda toda de un lado pero algún punto está sobre la superficie
    const d = discretizar(f, 20000).map((x) => distanciaConSigno(sup, x.p));
    const hay = (cond) => d.some(cond);
    return hay((x) => Math.abs(x) < tol) && !(hay((x) => x < -tol) && hay((x) => x > tol));
  }
  const d = pts.map((p) => distanciaConSigno(sup, p));
  for (let i = 0; i < d.length; i++) {
    if (Math.abs(d[i]) >= tol) continue;
    // cerca de la superficie: si a ambos lados (a ±2 % del recorrido) la fuente queda del mismo lado, es tangente
    const k = Math.max(1, Math.round(N * 0.02));
    const antes = d[Math.max(0, i - k)], despues = d[Math.min(d.length - 1, i + k)];
    if (Math.sign(antes) === Math.sign(despues) || Math.abs(antes) < tol || Math.abs(despues) < tol) return true;
  }
  return false;
}

/** ¿Una distribución tiene puntos a ambos lados de la superficie (la atraviesa)? */
export function cruzaSuperficie(sup, f) {
  if (f.tipo === 'puntual') return false;
  const d = discretizar(f, 4000).map((x) => distanciaConSigno(sup, x.p));
  return d.some((x) => x < 0) && d.some((x) => x > 0);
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
  // cubo: en cada eje la condición |m_k + R(u_k cos φ + v_k sen φ)| < a es un conjunto de arcos;
  // la fracción dentro es la longitud de la intersección de los tres conjuntos (exacta)
  const DOS_PI = 2 * Math.PI, a = sup.lado / 2;
  const normalizar = (p, q) => {
    // intervalo (p, q) con q − p ≤ 2π → lista de intervalos dentro de [0, 2π)
    const largo = q - p;
    p = ((p % DOS_PI) + DOS_PI) % DOS_PI; q = p + largo;
    return largo >= DOS_PI ? [[0, DOS_PI]] : (q <= DOS_PI ? [[p, q]] : [[p, DOS_PI], [0, q - DOS_PI]]);
  };
  let conjunto = [[0, DOS_PI]];
  for (let k = 0; k < 3; k++) {
    const A = f.R * Math.hypot(u[k], v[k]), f0 = Math.atan2(v[k], u[k]);
    let arcos;
    if (A < 1e-15) arcos = Math.abs(m[k]) < a ? [[0, DOS_PI]] : [];
    else {
      const lo = (-a - m[k]) / A, hi = (a - m[k]) / A;
      if (lo >= 1 || hi <= -1) arcos = [];
      else {
        const ahi = Math.acos(Math.min(1, hi)), alo = Math.acos(Math.max(-1, lo));   // ahi ≤ alo
        arcos = [...normalizar(f0 + ahi, f0 + alo), ...normalizar(f0 - alo, f0 - ahi)];
      }
    }
    const nuevo = [];
    for (const [p1, q1] of conjunto) for (const [p2, q2] of arcos) { const p = Math.max(p1, p2), q = Math.min(q1, q2); if (q > p) nuevo.push([p, q]); }
    conjunto = nuevo;
  }
  return conjunto.reduce((t, [p, q]) => t + (q - p), 0) / DOS_PI;
}

/** Carga encerrada por la superficie [C], calculada solo con geometría. */
export function cargaEncerrada(fuentes, sup) {
  let q = 0;
  for (const f of fuentes) {
    if (f.tipo === 'puntual') { if (dentro(sup, f.p)) q += f.q; }
    else if (f.tipo === 'segmento') q += cargaFuente(f) * fraccionSegmento(sup, f.a, f.b);
    else if (f.tipo === 'anillo') q += cargaFuente(f) * fraccionAnillo(sup, f);
    else q += cargaFuente(f) * fraccionDistribucion(sup, f);
  }
  return q;
}

/**
 * Fracción de una distribución de superficie o de volumen que queda dentro (solo geometría):
 *  · disco y cilindro: suma de anillos (fracción de arco exacta en la esfera; muestreada en el cubo);
 *  · plano: suma de segmentos (fracción exacta por recorte);
 *  · esfera: casquete y lente esféricos exactos dentro de una esfera; muestreo de 200 000 puntos en un cubo.
 */
function fraccionDistribucion(sup, f) {
  const esf = sup.tipo === 'esfera';
  if (f.tipo === 'disco' || f.tipo === 'cilindro') {
    const N = 20000;  // fracción exacta de cada anillo (esfera y cubo); muchos anillos porque puede haber saltos
    const { n: e } = basePerpendicular(f.n);
    let num = 0, den = 0;
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N;
      const anillo = f.tipo === 'disco'
        ? { c: f.c, n: f.n, R: f.R * t, peso: t }                        // dq ∝ r dr
        : { c: [0, 1, 2].map((k) => f.c[k] + (t - 0.5) * f.L * e[k]), n: f.n, R: f.R, peso: 1 };
      num += anillo.peso * fraccionAnillo(sup, anillo); den += anillo.peso;
    }
    return num / den;
  }
  if (f.tipo === 'plano' && !esf) {
    // rectángulo ∩ cubo: recorte del polígono contra las 6 caras (Sutherland–Hodgman) y área exacta
    const { u, v, n: e } = basePerpendicular(f.n);
    let poli = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [0, 1, 2].map((k) => f.c[k] + (i * f.a / 2) * u[k] + (j * f.b / 2) * v[k]));
    const a = sup.lado / 2;
    for (let k = 0; k < 3; k++) {
      for (const signo of [1, -1]) {
        const lim = sup.c[k] + signo * a, dentroDe = (p) => signo * (p[k] - lim) <= 0;
        const nuevo = [];
        for (let i = 0; i < poli.length; i++) {
          const P = poli[i], Q = poli[(i + 1) % poli.length];
          const dP = dentroDe(P), dQ = dentroDe(Q);
          if (dP) nuevo.push(P);
          if (dP !== dQ) { const t = (lim - P[k]) / (Q[k] - P[k]); nuevo.push([0, 1, 2].map((j) => P[j] + t * (Q[j] - P[j]))); }
        }
        poli = nuevo;
        if (!poli.length) return 0;
      }
    }
    // área del polígono plano: ½ |Σ Pᵢ × Pᵢ₊₁| proyectado sobre la normal
    let A = 0;
    for (let i = 0; i < poli.length; i++) {
      const P = poli[i], Q = poli[(i + 1) % poli.length];
      A += e[0] * (P[1] * Q[2] - P[2] * Q[1]) + e[1] * (P[2] * Q[0] - P[0] * Q[2]) + e[2] * (P[0] * Q[1] - P[1] * Q[0]);
    }
    return Math.abs(A) / 2 / (f.a * f.b);
  }
  if (f.tipo === 'plano') {
    const { u, v } = basePerpendicular(f.n);
    const N = 2000;
    let num = 0;
    for (let i = 0; i < N; i++) {
      const s = ((i + 0.5) / N - 0.5) * f.b;
      const base = [0, 1, 2].map((k) => f.c[k] + s * v[k]);
      num += fraccionSegmento(sup, base.map((b0, k) => b0 - (f.a / 2) * u[k]), base.map((b0, k) => b0 + (f.a / 2) * u[k]));
    }
    return num / N;
  }
  if (f.tipo === 'esfera') {
    if (esf) {
      const d = Math.hypot(f.c[0] - sup.c[0], f.c[1] - sup.c[1], f.c[2] - sup.c[2]), R = f.R, r = sup.r;
      if (d >= R + r) return 0;
      if (d + R <= r) return 1;                       // la esfera cargada entera dentro
      if (!f.volumen) {
        if (d + r <= R) return 0;                     // la gaussiana dentro del cascarón, sin tocarlo
        const c0 = (R * R + d * d - r * r) / (2 * R * d);
        return (1 - c0) / 2;                          // casquete: área relativa
      }
      if (d + r <= R) return (r / R) ** 3;            // la gaussiana entera dentro del volumen
      // lente: volumen común de dos esferas
      const V = (Math.PI * (R + r - d) ** 2 * (d * d + 2 * d * r - 3 * r * r + 2 * d * R + 6 * r * R - 3 * R * R)) / (12 * d);
      return V / ((4 / 3) * Math.PI * R ** 3);
    }
    // esfera frente a cubo. En un cascarón el área es uniforme en z (Arquímedes): la fracción es el
    // promedio, sobre la altura, de la fracción de cada circunferencia horizontal (arcos exactos).
    // Una esfera de volumen es un promedio de cascarones de igual volumen.
    const cascaron = (R) => {
      // tramos en z cortados en las caras horizontales del cubo (ahí la fracción salta)
      const cortes = [-R, R, sup.c[2] - sup.lado / 2 - f.c[2], sup.c[2] + sup.lado / 2 - f.c[2]].filter((z) => z >= -R && z <= R).sort((p, q) => p - q);
      let t = 0;
      for (let k = 0; k < cortes.length - 1; k++) {
        const z0 = cortes[k], z1 = cortes[k + 1], N = Math.max(8, Math.ceil((300 * (z1 - z0)) / R));
        for (let i = 0; i < N; i++) {
          const z = z0 + ((z1 - z0) * (i + 0.5)) / N;
          t += ((z1 - z0) / N) * fraccionAnillo(sup, { c: [f.c[0], f.c[1], f.c[2] + z], n: [0, 0, 1], R: Math.sqrt(Math.max(0, R * R - z * z)) });
        }
      }
      return t / (2 * R);
    };
    if (!f.volumen) return cascaron(f.R);
    const M = 300;
    let t = 0;
    for (let i = 0; i < M; i++) t += cascaron(f.R * Math.cbrt((i + 0.5) / M));
    return t / M;
  }
  return 0;
}

/**
 * Ley de Gauss con cuadratura adaptativa (la que usa el laboratorio).
 * Devuelve { flujo, qenc, teorico, evals, tocan } donde `tocan` son los índices de las fuentes
 * que tocan la superficie sin atravesarla (ahí no se puede comprobar la ley).
 */
export function leyDeGaussAdaptativa(campo, fuentes, sup, { tolRel = 1e-6, maxEvals } = {}) {
  const escala = fuentes.reduce((s, f) => s + Math.abs(cargaFuente(f)), 0) / EPS0 || 1;
  // Al atravesar una lámina cargada E·n salta en σ/ε₀ a lo largo de una curva: la cuadratura converge
  // lento y cada evaluación es más cara. Se limita el costo (≈ 1 s) y se informa una tolerancia mayor.
  const cruzaLamina = fuentes.some((f) => (['disco', 'plano', 'cilindro'].includes(f.tipo) || (f.tipo === 'esfera' && !f.volumen)) && cruzaSuperficie(sup, f));
  maxEvals ??= cruzaLamina ? 60000 : 300000;
  // con láminas el estimador de error se engaña (el salto cae entre nodos): se usa todo el presupuesto
  const { flujo, evals, agotado } = flujoAdaptativo(campo, sup, { escala, tolRel: cruzaLamina ? 1e-10 : tolRel, maxEvals });
  const qenc = cargaEncerrada(fuentes, sup);
  const tocan = fuentes.map((f, i) => (tocaSuperficie(sup, f) ? i : -1)).filter((i) => i >= 0);
  return { flujo, qenc, teorico: qenc / EPS0, evals, agotado, tocan, cruzaLamina };
}

/** Comparación completa de la ley de Gauss: { flujo, qenc, teorico = qenc/ε₀ }. */
export function leyDeGauss(campo, fuentes, sup, res = 64) {
  const flujo = flujoSuperficie(campo, sup, res);
  const qenc = cargaEncerrada(fuentes, sup);
  return { flujo, qenc, teorico: qenc / EPS0 };
}
