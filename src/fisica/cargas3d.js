// Campo eléctrico y potencial de cargas y distribuciones uniformes FINITAS en 3D (laboratorio libre).
//
// Fuentes (unidades SI, metros y coulombs):
//   { tipo: 'puntual',  p: [x,y,z], q }                       carga puntual
//   { tipo: 'segmento', a: [x,y,z], b: [x,y,z], lambda }      segmento recto con densidad lineal λ [C/m]
//   { tipo: 'anillo',   c: [x,y,z], n: [nx,ny,nz], R, lambda } anillo de radio R, normal n, densidad λ
//
// Todas las fórmulas son CERRADAS y exactas (no hay discretización):
//   · segmento: integración analítica de Coulomb a lo largo del segmento;
//   · anillo: integrales elípticas completas K(m) y E(m), calculadas con la media
//     aritmético-geométrica (converge en ~6 iteraciones a precisión de máquina).
// Las pruebas (pruebas/laboratorio.test.mjs) las comparan con la suma de miles de cargas
// puntuales (método independiente) y con los límites conocidos (hilo infinito, eje del anillo).

import { K } from './constantes.js';

// ───────────── Integrales elípticas completas (parámetro m = k²) ─────────────

/** K(m) y E(m) por la media aritmético-geométrica (AGM). Devuelve [K, E]. */
export function elipticas(m) {
  if (m >= 1) return [Infinity, 1];
  let a = 1, b = Math.sqrt(1 - m), c = Math.sqrt(m);
  let suma = 0.5 * c * c;          // término n = 0: 2^{−1} c₀²
  let pot = 0.5;
  for (let i = 0; i < 30 && Math.abs(c) > 1e-16; i++) {
    const an = (a + b) / 2, bn = Math.sqrt(a * b);
    c = (a - b) / 2;
    pot *= 2;
    suma += pot * c * c;
    a = an; b = bn;
  }
  const Km = Math.PI / (2 * a);
  return [Km, Km * (1 - suma)];
}

// ───────────── Utilidades vectoriales ─────────────
const resta = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const punto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norma = (a) => Math.hypot(a[0], a[1], a[2]);

// ───────────── Segmento uniforme ─────────────
// Sea û la dirección A→B, P el punto, s = (P−A)·û su posición a lo largo de la recta y ρ su
// distancia a la recta. Con z₁ = −s y z₂ = L − s (extremos medidos desde el pie de P):
//   E∥ = kλ [1/r₂ − 1/r₁]            E⊥ = (kλ/ρ) [z₂/r₂ − z₁/r₁]          rᵢ = √(ρ² + zᵢ²)
//   V  = kλ ln[(z₂ + r₂)/(z₁ + r₁)] = kλ ln[(r₁ − z₁)/(r₂ − z₂)]   (se usa la forma estable)

function geometriaSegmento(f, x, y, z, suav) {
  const AB = resta(f.b, f.a);
  const L = norma(AB);
  const u = [AB[0] / L, AB[1] / L, AB[2] / L];
  const w = [x - f.a[0], y - f.a[1], z - f.a[2]];
  const s = punto(w, u);
  const perp = [w[0] - s * u[0], w[1] - s * u[1], w[2] - s * u[2]];
  const rho0 = norma(perp);
  const rho = Math.hypot(rho0, suav);
  const z1 = -s, z2 = L - s;
  return { L, u, perp, rho0, rho, z1, z2, r1: Math.hypot(rho, z1), r2: Math.hypot(rho, z2) };
}

function campoSegmento(f, x, y, z, out, suav) {
  const g = geometriaSegmento(f, x, y, z, suav);
  const kl = K * f.lambda;
  const Epar = kl * (1 / g.r2 - 1 / g.r1);
  const Eperp = (kl / g.rho) * (g.z2 / g.r2 - g.z1 / g.r1);
  out[0] += Epar * g.u[0]; out[1] += Epar * g.u[1]; out[2] += Epar * g.u[2];
  if (g.rho0 > 0) {
    const c = Eperp / g.rho0;
    out[0] += c * g.perp[0]; out[1] += c * g.perp[1]; out[2] += c * g.perp[2];
  }
}

function potencialSegmento(f, x, y, z, suav) {
  const g = geometriaSegmento(f, x, y, z, suav);
  const arg = g.z1 + g.z2 >= 0 ? (g.z2 + g.r2) / (g.z1 + g.r1) : (g.r1 - g.z1) / (g.r2 - g.z2);
  return K * f.lambda * Math.log(arg);
}

// ───────────── Anillo uniforme ─────────────
// Con z la altura sobre el plano del anillo, ρ la distancia al eje, Q = 2πRλ,
// D² = (R + ρ)² + z², d² = (R − ρ)² + z², m = 4Rρ/D²:
//   V  = (2kQ/π) K(m)/D
//   E_z = (2kQ/π) z E(m)/(D d²)
//   E_ρ = (kQ/(π ρ D)) [K(m) − (R² − ρ² + z²) E(m)/d²]

function geometriaAnillo(f, x, y, z) {
  const nn = norma(f.n);
  const n = [f.n[0] / nn, f.n[1] / nn, f.n[2] / nn];
  const w = [x - f.c[0], y - f.c[1], z - f.c[2]];
  const h = punto(w, n);
  const radial = [w[0] - h * n[0], w[1] - h * n[1], w[2] - h * n[2]];
  return { n, h, radial, rho: norma(radial) };
}

function campoAnillo(f, x, y, z, out, suav) {
  const g = geometriaAnillo(f, x, y, z);
  const R = f.R, Q = 2 * Math.PI * R * f.lambda;
  const hz = g.h, rho = g.rho;
  const D2 = (R + rho) ** 2 + hz * hz, d2 = (R - rho) ** 2 + hz * hz + suav * suav;
  const D = Math.sqrt(D2);
  const [Km, Em] = elipticas((4 * R * rho) / D2);
  const Ez = ((2 * K * Q) / Math.PI) * (hz * Em) / (D * d2);
  out[0] += Ez * g.n[0]; out[1] += Ez * g.n[1]; out[2] += Ez * g.n[2];
  if (rho > 1e-12 * R) {
    const Er = ((K * Q) / (Math.PI * rho * D)) * (Km - ((R * R - rho * rho + hz * hz) * Em) / d2);
    const c = Er / rho;
    out[0] += c * g.radial[0]; out[1] += c * g.radial[1]; out[2] += c * g.radial[2];
  }
}

function potencialAnillo(f, x, y, z, suav) {
  const g = geometriaAnillo(f, x, y, z);
  const R = f.R, Q = 2 * Math.PI * R * f.lambda;
  const D2 = (R + g.rho) ** 2 + g.h * g.h + suav * suav;
  const [Km] = elipticas(Math.min(1 - 1e-15, (4 * R * g.rho) / D2));
  return ((2 * K * Q) / Math.PI) * Km / Math.sqrt(D2);
}

// ───────────── Superposición ─────────────

/**
 * Campo eléctrico total [V/m] en (x, y, z) por superposición de todas las fuentes.
 * `suav` [m] suaviza la singularidad sobre las propias cargas (solo para dibujar).
 */
export function campoFuentes(fuentes, x, y, z, out = [0, 0, 0], suav = 0) {
  out[0] = 0; out[1] = 0; out[2] = 0;
  for (let i = 0; i < fuentes.length; i++) {
    const f = fuentes[i];
    if (f.tipo === 'puntual') {
      const dx = x - f.p[0], dy = y - f.p[1], dz = z - f.p[2];
      const r2 = dx * dx + dy * dy + dz * dz + suav * suav;
      if (r2 === 0) continue;
      const c = (K * f.q) / (r2 * Math.sqrt(r2));
      out[0] += c * dx; out[1] += c * dy; out[2] += c * dz;
    } else if (f.tipo === 'segmento') campoSegmento(f, x, y, z, out, suav);
    else if (f.tipo === 'anillo') campoAnillo(f, x, y, z, out, suav);
  }
  return out;
}

/** Potencial eléctrico total [V] en (x, y, z), con V(∞) = 0. */
export function potencialFuentes(fuentes, x, y, z, suav = 0) {
  let v = 0;
  for (let i = 0; i < fuentes.length; i++) {
    const f = fuentes[i];
    if (f.tipo === 'puntual') {
      const r = Math.hypot(x - f.p[0], y - f.p[1], z - f.p[2], suav);
      if (r > 0) v += (K * f.q) / r;
    } else if (f.tipo === 'segmento') v += potencialSegmento(f, x, y, z, suav);
    else if (f.tipo === 'anillo') v += potencialAnillo(f, x, y, z, suav);
  }
  return v;
}

/** Carga total de una fuente [C]. */
export function cargaFuente(f) {
  if (f.tipo === 'puntual') return f.q;
  if (f.tipo === 'segmento') return f.lambda * norma(resta(f.b, f.a));
  if (f.tipo === 'anillo') return 2 * Math.PI * f.R * f.lambda;
  return 0;
}

/** Base ortonormal (u, v) perpendicular a n (para recorrer un anillo). */
export function basePerpendicular(n) {
  const nn = norma(n);
  const e = [n[0] / nn, n[1] / nn, n[2] / nn];
  const ref = Math.abs(e[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const u = [ref[1] * e[2] - ref[2] * e[1], ref[2] * e[0] - ref[0] * e[2], ref[0] * e[1] - ref[1] * e[0]];
  const nu = norma(u);
  u[0] /= nu; u[1] /= nu; u[2] /= nu;
  const v = [e[1] * u[2] - e[2] * u[1], e[2] * u[0] - e[0] * u[2], e[0] * u[1] - e[1] * u[0]];
  return { n: e, u, v };
}

/**
 * Discretiza una fuente en N cargas puntuales (método INDEPENDIENTE para las verificaciones:
 * Coulomb directo, sin las fórmulas cerradas). Usa la regla del punto medio.
 */
export function discretizar(f, N = 2000) {
  if (f.tipo === 'puntual') return [f];
  const out = [];
  if (f.tipo === 'segmento') {
    const q = cargaFuente(f) / N;
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N;
      out.push({ tipo: 'puntual', p: [f.a[0] + t * (f.b[0] - f.a[0]), f.a[1] + t * (f.b[1] - f.a[1]), f.a[2] + t * (f.b[2] - f.a[2])], q });
    }
  } else if (f.tipo === 'anillo') {
    const { u, v } = basePerpendicular(f.n);
    const q = cargaFuente(f) / N;
    for (let i = 0; i < N; i++) {
      const a = (2 * Math.PI * (i + 0.5)) / N;
      const ca = f.R * Math.cos(a), sa = f.R * Math.sin(a);
      out.push({ tipo: 'puntual', p: [f.c[0] + ca * u[0] + sa * v[0], f.c[1] + ca * u[1] + sa * v[1], f.c[2] + ca * u[2] + sa * v[2]], q });
    }
  }
  return out;
}
