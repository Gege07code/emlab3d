// Inducción y dinámica del laboratorio libre (fase B).
//
//   · Flujo magnético por una espira de N vueltas con DOS métodos independientes:
//       Φ = N ∮ A·dl  (Stokes, con el potencial vector exacto por tramos)
//       Φ = N ∬ B·dA  (cuadratura de Gauss–Legendre en el disco)
//   · Inductancia mutua por la fórmula de Neumann, M = Φ₂₁/I₁, y su reciprocidad M₁₂ = M₂₁.
//   · Partículas cargadas: integrador de Boris en el E y el B del experimento, con interacción
//     de Coulomb entre ellas, y su energía total (que debe conservarse).

import { potencialA } from './magnetostatica.js';
import { conductorDe, campoCircuitos, lazosDe } from './corrientes3d.js';
import { basePerpendicular, campoFuentes, potencialFuentes } from './cargas3d.js';
import { gaussLegendre } from './leyes.js';
import { K, MU0 } from './constantes.js';
import { pasoBoris } from './integradores.js';

// ───────────── Flujo por una espira ─────────────
// Espira de prueba: { c, n, R, N }

/** Φ = N ∮ A·dl con Gauss–Legendre en el ángulo (el integrando es periódico y suave). */
export function flujoPorA(cond, esp, nodos = 96) {
  const { u, v } = basePerpendicular(esp.n);
  const A = [0, 0, 0];
  let s = 0;
  for (let k = 0; k < nodos; k++) {
    const t = (2 * Math.PI * k) / nodos, c = Math.cos(t), si = Math.sin(t);
    const P = [0, 1, 2].map((j) => esp.c[j] + esp.R * (c * u[j] + si * v[j]));
    const dl = [0, 1, 2].map((j) => esp.R * (-si * u[j] + c * v[j]));       // dP/dt
    potencialA(cond, P[0], P[1], P[2], A);
    s += A[0] * dl[0] + A[1] * dl[1] + A[2] * dl[2];
  }
  return (esp.N ?? 1) * s * ((2 * Math.PI) / nodos);
}

/**
 * Radios (dentro del disco de la espira) donde los conductores atraviesan su plano o pasan muy cerca.
 * Ahí B cambia bruscamente (por ejemplo, a través de la lámina de corriente de un solenoide o de un
 * imán): la cuadratura radial se parte en esos radios para no promediar un salto.
 */
function radiosDeCruce(cond, esp, e) {
  const s = cond.seg, out = [];
  for (let k = 0; k < cond.I.length; k++) {
    const o = k * 6;
    const dA = (s[o] - esp.c[0]) * e[0] + (s[o + 1] - esp.c[1]) * e[1] + (s[o + 2] - esp.c[2]) * e[2];
    const dB = (s[o + 3] - esp.c[0]) * e[0] + (s[o + 4] - esp.c[1]) * e[1] + (s[o + 5] - esp.c[2]) * e[2];
    let t = null;
    if ((dA > 0) !== (dB > 0)) t = dA / (dA - dB);
    else if (Math.min(Math.abs(dA), Math.abs(dB)) < 0.003) t = Math.abs(dA) < Math.abs(dB) ? 0 : 1;   // pasa muy cerca del plano
    if (t === null) continue;
    const X = [0, 1, 2].map((j) => s[o + j] + t * (s[o + 3 + j] - s[o + j]) - esp.c[j]);
    const h = X[0] * e[0] + X[1] * e[1] + X[2] * e[2];
    const r = Math.sqrt(Math.max(0, X[0] ** 2 + X[1] ** 2 + X[2] ** 2 - h * h));
    if (r > 1e-6 && r < esp.R * (1 - 1e-6)) out.push(r);
  }
  out.sort((a, b) => a - b);
  return out.filter((r, i) => i === 0 || r - out[i - 1] > esp.R * 1e-4);
}

/** Cuántos tramos de conductor atraviesan el disco de la espira (ahí B es singular, ∝ 1/ρ). */
export function alambresQueCruzan(cond, esp) {
  const { n: e } = basePerpendicular(esp.n);
  const s = cond.seg;
  let n = 0;
  for (let k = 0; k < cond.I.length; k++) {
    const o = k * 6;
    const dA = (s[o] - esp.c[0]) * e[0] + (s[o + 1] - esp.c[1]) * e[1] + (s[o + 2] - esp.c[2]) * e[2];
    const dB = (s[o + 3] - esp.c[0]) * e[0] + (s[o + 4] - esp.c[1]) * e[1] + (s[o + 5] - esp.c[2]) * e[2];
    if ((dA > 0) === (dB > 0)) continue;
    const t = dA / (dA - dB);
    const X = [0, 1, 2].map((j) => s[o + j] + t * (s[o + 3 + j] - s[o + j]) - esp.c[j]);
    if (Math.hypot(...X) < esp.R) n++;
  }
  return n;
}

/** Φ = N ∬ B·n dA sobre el disco: Gauss–Legendre por tramos en r (cortados en los cruces) y trapecio en el ángulo. */
export function flujoPorB(cond, esp, nr = 16, nt = 96) {
  const { n: e, u, v } = basePerpendicular(esp.n);
  const { x, w } = gaussLegendre(nr);
  const B = [0, 0, 0];
  const cortes = [0, ...radiosDeCruce(cond, esp, e).slice(0, 12), esp.R];
  let s = 0;
  for (let p = 0; p < cortes.length - 1; p++) {
    const r0 = cortes[p], r1 = cortes[p + 1];
    for (let i = 0; i < nr; i++) {
      const r = r0 + ((r1 - r0) * (x[i] + 1)) / 2, wr = (w[i] * (r1 - r0)) / 2;
      for (let k = 0; k < nt; k++) {
        const t = (2 * Math.PI * (k + 0.5)) / nt;
        const P = [0, 1, 2].map((j) => esp.c[j] + r * (Math.cos(t) * u[j] + Math.sin(t) * v[j]));
        campoCircuitos(cond, P[0], P[1], P[2], B);
        s += (B[0] * e[0] + B[1] * e[1] + B[2] * e[2]) * r * wr * ((2 * Math.PI) / nt);
      }
    }
  }
  return (esp.N ?? 1) * s;
}

/** Circuito equivalente de una espira de prueba (para calcular el flujo que ELLA produce). */
export function circuitoDeEspira(esp, I = 1) {
  return { tipo: 'espira', c: esp.c, n: esp.n, R: esp.R, I: I * (esp.N ?? 1) };
}

/**
 * Inductancia mutua entre un circuito (corriente I₁) y una espira de prueba, por dos caminos:
 *   M₂₁ = Φ en la espira debido al circuito / I₁        (∮ A₁·dl₂)
 *   M₁₂ = Φ en el circuito debido a la espira / I₂      (∮ A₂·dl₁ sobre el circuito)
 * Neumann: ambas son iguales (reciprocidad).
 */
export function inductanciaMutua(circuito, esp) {
  const I1 = circuito.I ?? 1;
  const M21 = flujoPorA(conductorDe([{ ...circuito, I: 1 }]), esp);
  // flujo que la espira (con 1 A en sus N vueltas) produce a través del circuito: ∮ A₂·dl sobre sus tramos
  const cond2 = conductorDe([circuitoDeEspira(esp, 1)]);
  const { x, w } = gaussLegendre(8);
  const A = [0, 0, 0];
  let M12 = 0;
  for (const l of lazosDe({ ...circuito, I: 1 })) {
    const p = l.puntos, n = p.length / 3, segs = l.cerrado ? n : n - 1;
    for (let k = 0; k < segs; k++) {
      const a = [p[k * 3], p[k * 3 + 1], p[k * 3 + 2]], j = ((k + 1) % n) * 3, b = [p[j], p[j + 1], p[j + 2]];
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      // los tramos largos (el retorno lejano) se parten en trozos de 5 mm: A cambia rápido cerca de la espira
      const partes = Math.max(1, Math.ceil(Math.hypot(...d) / 0.005));
      for (let q = 0; q < partes; q++) {
        for (let i = 0; i < 8; i++) {
          const t = (q + (x[i] + 1) / 2) / partes;
          potencialA(cond2, a[0] + t * d[0], a[1] + t * d[1], a[2] + t * d[2], A);
          M12 += (w[i] / 2 / partes) * (A[0] * d[0] + A[1] * d[1] + A[2] * d[2]);
        }
      }
    }
  }
  void I1;
  return { M21, M12 };
}

// ───────────── Partículas cargadas ─────────────
// Partícula: { x: [3], v: [3], q, m }

/**
 * Avanza todas las partículas un paso dt con Boris. El campo de cada una es el externo (fuentes y
 * circuitos del experimento) más, si `interactuan`, el de Coulomb de las demás (suavizado `suav`).
 */
export function pasoParticulas(particulas, ext, dt, { interactuan = false, suav = 1e-3 } = {}) {
  const E = [0, 0, 0], B = [0, 0, 0];
  const n = particulas.length;
  const Es = particulas.map((p) => {
    campoFuentes(ext.fuentes, p.x[0], p.x[1], p.x[2], E);
    const e = [E[0], E[1], E[2]];
    if (interactuan) {
      for (const o of particulas) {
        if (o === p) continue;
        const dx = p.x[0] - o.x[0], dy = p.x[1] - o.x[1], dz = p.x[2] - o.x[2];
        const r2 = dx * dx + dy * dy + dz * dz + suav * suav, f = (K * o.q) / (r2 * Math.sqrt(r2));
        e[0] += f * dx; e[1] += f * dy; e[2] += f * dz;
      }
    }
    return e;
  });
  for (let i = 0; i < n; i++) {
    const p = particulas[i];
    if (ext.cond && ext.cond.I.length) campoCircuitos(ext.cond, p.x[0], p.x[1], p.x[2], B); else { B[0] = 0; B[1] = 0; B[2] = 0; }
    pasoBoris(p, p.q / p.m, Es[i], B, dt);
  }
}

/** Energía total: cinética + potencial en el campo externo + potencial mutua (si interactúan). */
export function energiaParticulas(particulas, ext, { interactuan = false, suav = 1e-3 } = {}) {
  let Ec = 0, U = 0;
  for (const p of particulas) {
    Ec += 0.5 * p.m * (p.v[0] ** 2 + p.v[1] ** 2 + p.v[2] ** 2);
    U += p.q * potencialFuentes(ext.fuentes, p.x[0], p.x[1], p.x[2]);
  }
  if (interactuan) {
    for (let i = 0; i < particulas.length; i++) for (let j = i + 1; j < particulas.length; j++) {
      const a = particulas[i], b = particulas[j];
      U += (K * a.q * b.q) / Math.hypot(a.x[0] - b.x[0], a.x[1] - b.x[1], a.x[2] - b.x[2], suav);
    }
  }
  return { Ec, U, total: Ec + U };
}

/** Tiempo característico de una partícula (para elegir la cámara lenta): giro en B o vuelo en E. */
export function tiempoCaracteristico(p, ext) {
  const E = [0, 0, 0], B = [0, 0, 0];
  campoFuentes(ext.fuentes, p.x[0], p.x[1], p.x[2], E);
  if (ext.cond && ext.cond.I.length) campoCircuitos(ext.cond, p.x[0], p.x[1], p.x[2], B);
  const b = Math.hypot(...B), e = Math.hypot(...E), v = Math.hypot(...p.v);
  const tiempos = [];
  if (b > 0) tiempos.push((2 * Math.PI * p.m) / (Math.abs(p.q) * b));       // período de ciclotrón
  if (e > 0) tiempos.push(Math.sqrt((2 * 0.05 * p.m) / (Math.abs(p.q) * e)));  // tiempo para recorrer 5 cm desde el reposo
  if (v > 0) tiempos.push(0.1 / v);                                          // cruzar 10 cm
  return tiempos.length ? Math.min(...tiempos) : 1;
}

export { MU0 };
