// Corrientes del laboratorio libre (fase A2): circuitos como poligonales cerradas, imanes como
// corriente superficial equivalente y la ley de Ampère «viva».
//
// Todo circuito es CERRADO (la ley de Ampère solo vale para corrientes que se cierran): el hilo
// recto lleva su retorno lejos, a `retorno` metros. El campo se calcula con el Biot–Savart exacto
// por tramos rectos de fisica/magnetostatica.js (Hanson–Hirshman), sin error de discretización en dl.
//
// Descriptores (SI):
//   { tipo: 'hilo', a, b, I, retorno }            tramo recto A→B; vuelve por un rectángulo lejano
//   { tipo: 'espira', c, n, R, I }                 espira circular
//   { tipo: 'espiraRect', c, n, a, b, I }          espira rectangular a × b
//   { tipo: 'solenoide', c, n, R, L, N, I }        hélice de N vueltas
//   { tipo: 'bobina', puntos: [[x,y,z]…], I }      poligonal cerrada dibujada a mano
//   { tipo: 'iman', c, n, R, L, Br }               cilindro imantado (Br = μ₀M), corriente K = M × n̂

import { MU0 } from './constantes.js';
import { crearConductor, unirConductores, campoB } from './magnetostatica.js';
import { basePerpendicular } from './cargas3d.js';
import { gaussLegendre } from './leyes.js';

const suma = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];

/** Lazos de un circuito: lista de { puntos: Float64Array, I, cerrado }. */
export function lazosDe(f) {
  if (f.tipo === 'hilo') {
    // ida A→B y vuelta por un rectángulo a `retorno` metros, en la dirección perpendicular más «vertical»
    const d = [f.b[0] - f.a[0], f.b[1] - f.a[1], f.b[2] - f.a[2]];
    const { u } = basePerpendicular(d);
    const lejos = f.retorno ?? 1;
    const pts = [f.a, f.b, suma(f.b, u, lejos), suma(f.a, u, lejos)];
    return [{ puntos: Float64Array.from(pts.flat()), I: f.I, cerrado: true }];
  }
  if (f.tipo === 'espira' || f.tipo === 'espiraRect') {
    const { n: e, u, v } = basePerpendicular(f.n);
    const pts = [];
    if (f.tipo === 'espira') {
      const m = 128;
      for (let k = 0; k < m; k++) {
        const t = (2 * Math.PI * k) / m;
        pts.push(suma(suma(f.c, u, f.R * Math.cos(t)), v, f.R * Math.sin(t)));
      }
    } else {
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pts.push(suma(suma(f.c, u, (i * f.a) / 2), v, (j * f.b) / 2));
    }
    void e;
    return [{ puntos: Float64Array.from(pts.flat()), I: f.I, cerrado: true }];
  }
  if (f.tipo === 'solenoide') {
    const { n: e, u, v } = basePerpendicular(f.n);
    const porVuelta = 24, m = Math.max(2, Math.round(f.N * porVuelta) + 1);
    const fase = 0.1234;          // desfase: así ningún vértice cae justo sobre un plano coordenado
    const pts = [];
    for (let k = 0; k < m; k++) {
      const s = k / (m - 1), t = fase + 2 * Math.PI * f.N * s;
      pts.push(suma(suma(suma(f.c, u, f.R * Math.cos(t)), v, f.R * Math.sin(t)), e, -f.L / 2 + f.L * s));
    }
    // el circuito se cierra lejos (a 1 m, en una dirección oblicua), como el cable de una fuente real
    const w = [0, 1, 2].map((k) => (u[k] + v[k] + 0.5 * e[k]) / 1.5);
    const fin = pts[pts.length - 1], ini = pts[0];
    pts.push(suma(fin, w, 1), suma(ini, w, 1));
    return [{ puntos: Float64Array.from(pts.flat()), I: f.I, cerrado: true }];
  }
  if (f.tipo === 'bobina') {
    return [{ puntos: Float64Array.from(f.puntos.flat()), I: f.I, cerrado: true }];
  }
  if (f.tipo === 'iman') {
    // Un cilindro imantado uniformemente equivale a una corriente superficial K = M = Br/μ₀ [A/m]
    // en su cara lateral: un «solenoide de corriente» de Nlazos espiras con I = K·L/Nlazos cada una.
    const { u, v, n: e } = basePerpendicular(f.n);
    const Nlazos = 40, m = 48, I = (f.Br / MU0) * (f.L / Nlazos);
    const lazos = [];
    for (let j = 0; j < Nlazos; j++) {
      const h = -f.L / 2 + (f.L * (j + 0.5)) / Nlazos;
      const pts = [];
      for (let k = 0; k < m; k++) {
        const t = (2 * Math.PI * k) / m;
        pts.push(suma(suma(suma(f.c, u, f.R * Math.cos(t)), v, f.R * Math.sin(t)), e, h));
      }
      lazos.push({ puntos: Float64Array.from(pts.flat()), I, cerrado: true });
    }
    return lazos;
  }
  return [];
}

/** Conductor único (para Biot–Savart rápido) con todos los lazos de todos los circuitos. */
export function conductorDe(circuitos) {
  const partes = [];
  for (const f of circuitos) for (const l of lazosDe(f)) partes.push(crearConductor(l.puntos, l.I, l.cerrado));
  return partes.length ? unirConductores(partes) : { seg: new Float64Array(0), I: new Float64Array(0) };
}

/** Campo B [T] de todos los circuitos en (x, y, z). */
export function campoCircuitos(cond, x, y, z, out = [0, 0, 0]) {
  if (!cond.I.length) { out[0] = 0; out[1] = 0; out[2] = 0; return out; }
  return campoB(cond, x, y, z, out);
}

// ───────────── Ley de Ampère viva ─────────────
// Lazos de Ampère: { tipo: 'circulo', c, n, R } o { tipo: 'rectangulo', c, n, a, b }

/** Puntos de la curva del lazo, parametrizada por s ∈ [0, 1), y su tangente dP/ds. */
function curvaLazo(lazo) {
  const { u, v } = basePerpendicular(lazo.n);
  if (lazo.tipo === 'circulo') {
    return (s) => {
      const t = 2 * Math.PI * s, c = Math.cos(t), si = Math.sin(t);
      const P = [0, 1, 2].map((k) => lazo.c[k] + lazo.R * (c * u[k] + si * v[k]));
      const T = [0, 1, 2].map((k) => 2 * Math.PI * lazo.R * (-si * u[k] + c * v[k]));
      return [P, T];
    };
  }
  const esq = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [0, 1, 2].map((k) => lazo.c[k] + (i * lazo.a / 2) * u[k] + (j * lazo.b / 2) * v[k]));
  return (s) => {
    const lado = Math.min(3, Math.floor(s * 4)), t = s * 4 - lado;
    const A = esq[lado], B = esq[(lado + 1) % 4];
    return [[0, 1, 2].map((k) => A[k] + t * (B[k] - A[k])), [0, 1, 2].map((k) => 4 * (B[k] - A[k]))];
  };
}

/**
 * ∮ B·dl con cuadratura de Gauss–Legendre ADAPTATIVA en el parámetro s (se refina sola donde un
 * conductor pasa cerca del lazo, porque ahí B crece como 1/ρ). Devuelve { circulacion, evals }.
 */
export function circulacionB(cond, lazo, { tolRel = 1e-8, maxEvals = 200000 } = {}) {
  const curva = curvaLazo(lazo), B = [0, 0, 0];
  const { x, w } = gaussLegendre(6);
  const g = (s) => { const [P, T] = curva(s); campoCircuitos(cond, P[0], P[1], P[2], B); return B[0] * T[0] + B[1] * T[1] + B[2] * T[2]; };
  const tramo = (a, b) => { let r = 0; for (let i = 0; i < 6; i++) r += w[i] * g((a + b) / 2 + ((b - a) / 2) * x[i]); return (r * (b - a)) / 2; };
  let evals = 0;
  // intervalos iniciales (en el rectángulo, uno por lado: así las esquinas quedan en los bordes)
  const pila = [];
  const n0 = 16;
  for (let i = 0; i < n0; i++) { pila.push([i / n0, (i + 1) / n0, tramo(i / n0, (i + 1) / n0)]); evals += 6; }
  let total = 0, escala = 0;
  for (const [, , I] of pila) escala += Math.abs(I);
  const tol = tolRel * Math.max(escala, 1e-30);
  while (pila.length) {
    const [a, b, I0] = pila.pop();
    const m = (a + b) / 2, I1 = tramo(a, m), I2 = tramo(m, b);
    evals += 12;
    if (Math.abs(I1 + I2 - I0) <= tol * (b - a) || b - a < 1e-10 || evals > maxEvals) total += I1 + I2;
    else { pila.push([a, m, I1], [m, b, I2]); }
  }
  return { circulacion: total, evals };
}

/**
 * Corriente enlazada por el lazo, por GEOMETRÍA: se cuentan con signo los tramos de cada circuito que
 * atraviesan la superficie plana del lazo (disco o rectángulo). Para circuitos cerrados es la
 * corriente que pide la ley de Ampère (número de enlace × I). No usa el campo.
 * Devuelve { Ienc, cruces, rozan } (rozan = tramos que pasan justo por el borde del lazo).
 */
export function corrienteEnlazada(circuitos, lazo) {
  const { n: e, u, v } = basePerpendicular(lazo.n);
  let Ienc = 0, cruces = 0, rozan = 0;
  for (const f of circuitos) {
    for (const l of lazosDe(f)) {
      const p = l.puntos, n = p.length / 3, segs = l.cerrado ? n : n - 1;
      for (let k = 0; k < segs; k++) {
        const A = [p[k * 3], p[k * 3 + 1], p[k * 3 + 2]], j = ((k + 1) % n) * 3, B = [p[j], p[j + 1], p[j + 2]];
        const dA = (A[0] - lazo.c[0]) * e[0] + (A[1] - lazo.c[1]) * e[1] + (A[2] - lazo.c[2]) * e[2];
        const dB = (B[0] - lazo.c[0]) * e[0] + (B[1] - lazo.c[1]) * e[1] + (B[2] - lazo.c[2]) * e[2];
        // cruce: un extremo estrictamente de cada lado (un extremo justo en el plano cuenta como «de arriba»)
        if ((dA >= 0) === (dB >= 0)) continue;
        const t = dA / (dA - dB);
        const X = [0, 1, 2].map((i) => A[i] + t * (B[i] - A[i]) - lazo.c[i]);
        const su = X[0] * u[0] + X[1] * u[1] + X[2] * u[2], sv = X[0] * v[0] + X[1] * v[1] + X[2] * v[2];
        let adentro, borde;
        if (lazo.tipo === 'circulo') { const r = Math.hypot(su, sv); adentro = r < lazo.R; borde = Math.abs(r - lazo.R) < 1e-4; }
        else { const m = Math.max(Math.abs(su) / (lazo.a / 2), Math.abs(sv) / (lazo.b / 2)); adentro = m < 1; borde = Math.abs(m - 1) * Math.min(lazo.a, lazo.b) / 2 < 1e-4; }
        if (borde) rozan++;
        if (!adentro) continue;
        cruces++;
        Ienc += l.I * (dB > dA ? 1 : -1);      // sentido de la normal del lazo (regla de la mano derecha)
      }
    }
  }
  return { Ienc, cruces, rozan };
}

/** Comparación completa: { circulacion, Ienc, teorico = μ₀ I_enc, evals, cruces, rozan }. */
export function leyDeAmpere(circuitos, lazo, cond = conductorDe(circuitos)) {
  const { circulacion, evals } = circulacionB(cond, lazo);
  const { Ienc, cruces, rozan } = corrienteEnlazada(circuitos, lazo);
  return { circulacion, Ienc, teorico: MU0 * Ienc, evals, cruces, rozan };
}

/** Campo en el eje de un imán cilíndrico (Br, radio R, largo L) a la altura z desde su centro. */
export function campoEjeIman(Br, R, L, z) {
  const a = z + L / 2, b = z - L / 2;
  return (Br / 2) * (a / Math.hypot(R, a) - b / Math.hypot(R, b));
}
