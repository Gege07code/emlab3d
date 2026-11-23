// Electrostática: ley de Coulomb y principio de superposición.
//   E(r) = Σ k·qᵢ·(r − rᵢ)/|r − rᵢ|³        V(r) = Σ k·qᵢ/|r − rᵢ|
// Cada carga es un objeto { x, y, z, q } en metros y coulombs.

import { K, EPS0 } from './constantes.js';

/**
 * Campo eléctrico en (x, y, z) por superposición de cargas puntuales.
 * `suav` es un radio de suavizado [m] que evita la división por cero en la carga misma.
 * Escribe el resultado en `out` = [Ex, Ey, Ez] (V/m) y lo devuelve.
 */
export function campoE(cargas, x, y, z, out = [0, 0, 0], suav = 0) {
  let ex = 0, ey = 0, ez = 0;
  const s2 = suav * suav;
  for (let i = 0; i < cargas.length; i++) {
    const c = cargas[i];
    const dx = x - c.x, dy = y - c.y, dz = z - c.z;
    const r2 = dx * dx + dy * dy + dz * dz + s2;
    if (r2 === 0) continue;
    const f = (K * c.q) / (r2 * Math.sqrt(r2));
    ex += f * dx; ey += f * dy; ez += f * dz;
  }
  out[0] = ex; out[1] = ey; out[2] = ez;
  return out;
}

/** Potencial eléctrico [V] en (x, y, z), con referencia V(∞) = 0. */
export function potencial(cargas, x, y, z, suav = 0) {
  let v = 0;
  const s2 = suav * suav;
  for (let i = 0; i < cargas.length; i++) {
    const c = cargas[i];
    const dx = x - c.x, dy = y - c.y, dz = z - c.z;
    const r = Math.sqrt(dx * dx + dy * dy + dz * dz + s2);
    if (r > 0) v += (K * c.q) / r;
  }
  return v;
}

/** Energía potencial electrostática del sistema: U = ½ Σᵢ Σⱼ≠ᵢ k qᵢ qⱼ / rᵢⱼ [J]. */
export function energiaSistema(cargas) {
  let u = 0;
  for (let i = 0; i < cargas.length; i++) {
    for (let j = i + 1; j < cargas.length; j++) {
      const a = cargas[i], b = cargas[j];
      const r = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      if (r > 0) u += (K * a.q * b.q) / r;
    }
  }
  return u;
}

/**
 * Trabajo realizado por el campo al llevar q0 desde A hasta B, calculado
 * NUMÉRICAMENTE como W = q0 ∫ E·dl (regla de Simpson sobre la recta AB).
 * Sirve para verificar W = q0 (V_A − V_B), que no depende del camino.
 */
export function trabajoNumerico(cargas, q0, A, B, n = 400) {
  if (n % 2) n++;
  const E = [0, 0, 0];
  const dx = (B[0] - A[0]) / n, dy = (B[1] - A[1]) / n, dz = (B[2] - A[2]) / n;
  let suma = 0;
  for (let i = 0; i <= n; i++) {
    campoE(cargas, A[0] + i * dx, A[1] + i * dy, A[2] + i * dz, E);
    const integrando = E[0] * dx + E[1] * dy + E[2] * dz;
    const peso = i === 0 || i === n ? 1 : i % 2 ? 4 : 2;
    suma += peso * integrando;
  }
  return (q0 * suma) / 3;
}

/**
 * Potencial en P calculado NUMÉRICAMENTE como V_P = −∫_∞^P E·dl = ∫_P^∞ E·dl, por una recta
 * que sale de P en la dirección `dir`. La recta se divide en tramos que crecen en progresión
 * geométrica (1 mm, 3 mm, 9 mm…): son finos cerca de las cargas, donde E cambia rápido, y
 * gruesos lejos. El resto, de `distancia` al infinito, se suma con k·Σq/r (campo casi coulombiano).
 */
export function potencialNumerico(cargas, P, dir = [0.73, 0.54, 0.31], distancia = 100, pasosPorTramo = 200) {
  const m = Math.hypot(...dir);
  const u = dir.map((c) => c / m);
  const punto = (d) => [P[0] + d * u[0], P[1] + d * u[1], P[2] + d * u[2]];
  let V = 0, d0 = 0, d1 = 1e-3;
  while (d0 < distancia) {
    d1 = Math.min(distancia, d0 === 0 ? 1e-3 : d0 * 3);
    V += trabajoNumerico(cargas, 1, punto(d0), punto(d1), pasosPorTramo);
    d0 = d1;
  }
  return V + potencial(cargas, ...punto(distancia));
}

// ───────────── Distribuciones con simetría (ley de Gauss) ─────────────

/**
 * Modelos analíticos de distribuciones de carga. Cada uno devuelve
 *   rho(r): densidad [C/m³],  Qenc(r): carga encerrada (por unidad de longitud si es cilíndrica),
 *   E(r): campo radial [V/m] por la ley de Gauss,  V(r): potencial [V].
 */
export const distribuciones = {
  /** Esfera de radio R con densidad uniforme ρ0. */
  esferaUniforme(rho0, R) {
    const Q = (4 / 3) * Math.PI * R ** 3 * rho0;
    return {
      geometria: 'esfera', R, Qtotal: Q,
      rho: (r) => (r <= R ? rho0 : 0),
      Qenc: (r) => (r <= R ? (4 / 3) * Math.PI * r ** 3 * rho0 : Q),
      E: (r) => (r <= R ? (rho0 * r) / (3 * EPS0) : (K * Q) / (r * r)),
      V: (r) => (r <= R ? (rho0 / (6 * EPS0)) * (3 * R * R - r * r) : (K * Q) / r),
    };
  },

  /** Práctica 1 – Ej. 3: esfera con ρ = ρ0 (1 − r²/R²). */
  esferaParabolica(rho0, R) {
    const Q = (8 * Math.PI * rho0 * R ** 3) / 15;
    return {
      geometria: 'esfera', R, Qtotal: Q,
      rho: (r) => (r <= R ? rho0 * (1 - (r * r) / (R * R)) : 0),
      Qenc: (r) => (r <= R ? 4 * Math.PI * rho0 * (r ** 3 / 3 - r ** 5 / (5 * R * R)) : Q),
      E: (r) => (r <= R ? (rho0 / EPS0) * (r / 3 - r ** 3 / (5 * R * R)) : (K * Q) / (r * r)),
      V: (r) => (r <= R
        ? (rho0 / EPS0) * ((R * R) / 4 - (r * r) / 6 + r ** 4 / (20 * R * R))
        : (K * Q) / r),
    };
  },

  /**
   * Práctica 1 – Ej. 4: cilindro infinito de radio R con ρ = r/a (a > 0, en m⁴/C), referencia V(0) = 0.
   * Qenc es carga por unidad de longitud [C/m]:  Qenc(r) = 2π r³/(3a)  (por altura h: 2π h r³/(3a)).
   */
  cilindroLineal(a, R) {
    const lam = (2 * Math.PI * R ** 3) / (3 * a);
    return {
      geometria: 'cilindro', R, Qtotal: lam,
      rho: (r) => (r <= R ? r / a : 0),
      Qenc: (r) => (r <= R ? (2 * Math.PI * r ** 3) / (3 * a) : lam),
      E: (r) => (r <= R ? (r * r) / (3 * a * EPS0) : R ** 3 / (3 * a * EPS0 * r)),
      V: (r) => (r <= R
        ? -(r ** 3) / (9 * a * EPS0)
        : -(R ** 3) / (9 * a * EPS0) - (R ** 3 / (3 * a * EPS0)) * Math.log(r / R)),
    };
  },

  /**
   * Práctica 1 – Ej. 2: precipitador electrostático (coaxial). Alambre de radio Rc a potencial V0
   * dentro de un cilindro a tierra de radio Rp.   E(r) = V0 / (r ln(Rp/Rc))
   */
  coaxial(V0, Rc, Rp) {
    const L = Math.log(Rp / Rc);
    const lam = (2 * Math.PI * EPS0 * V0) / L;
    return {
      geometria: 'coaxial', R: Rc, Rp, Qtotal: lam,
      rho: () => 0,
      Qenc: (r) => (r < Rc ? 0 : r <= Rp ? lam : 0),
      E: (r) => (r < Rc || r > Rp ? 0 : V0 / (r * L)),
      V: (r) => (r < Rc ? V0 : r > Rp ? 0 : V0 * Math.log(Rp / r) / L),
    };
  },
};

/**
 * Verificación independiente de Gauss: campo calculado por COULOMB DIRECTO, sumando la
 * contribución de cada elemento de volumen dq = ρ dV (cuadratura en coordenadas esféricas).
 * Devuelve el campo radial en un punto a distancia r del centro (sobre el eje z, por simetría).
 */
export function campoEsferaCoulombDirecto(rho, R, r, nr = 60, nth = 60) {
  // Integramos en r', θ' (la integral en φ' es analítica por simetría axial: aporta 2π).
  let Ez = 0;
  const dr = R / nr, dth = Math.PI / nth;
  for (let i = 0; i < nr; i++) {
    const rp = (i + 0.5) * dr;
    const dens = rho(rp);
    if (dens === 0) continue;
    for (let j = 0; j < nth; j++) {
      const th = (j + 0.5) * dth;
      const dq = dens * rp * rp * Math.sin(th) * dr * dth * 2 * Math.PI;
      // Punto fuente (en el anillo de radio rp·sinθ, altura rp·cosθ); componente z del campo
      const zf = rp * Math.cos(th), rhoF = rp * Math.sin(th);
      const dz = r - zf;
      const d2 = dz * dz + rhoF * rhoF;
      Ez += (K * dq * dz) / (d2 * Math.sqrt(d2));
    }
  }
  return Ez;
}

/**
 * Campo de un cilindro infinito por superposición directa de "hilos" infinitos
 * (cada elemento de la sección transversal es una línea de carga: dE = dλ / (2π ε0 d)).
 */
export function campoCilindroCoulombDirecto(rho, R, r, nr = 80, nphi = 120) {
  let Ex = 0;
  const dr = R / nr, dphi = (2 * Math.PI) / nphi;
  for (let i = 0; i < nr; i++) {
    const rp = (i + 0.5) * dr;
    const dens = rho(rp);
    if (dens === 0) continue;
    for (let j = 0; j < nphi; j++) {
      const ph = (j + 0.5) * dphi;
      const dlam = dens * rp * dr * dphi;
      const dx = r - rp * Math.cos(ph), dy = -rp * Math.sin(ph);
      const d2 = dx * dx + dy * dy;
      if (d2 < 1e-18) continue;
      Ex += (dlam * dx) / (2 * Math.PI * EPS0 * d2);
    }
  }
  return Ex;
}
