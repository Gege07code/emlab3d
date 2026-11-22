// Circuitos magnéticos: reluctancia, fuerza magnetomotriz y flujo (ley de Hopkinson F = R·Φ).
// Modelo lineal (μ constante), como en la práctica; se avisa cuando B entraría en saturación.

import { MU0, G } from './constantes.js';

/**
 * Práctica 2 – Ej. 1: núcleo de tres columnas con bobina en la columna izquierda y entrehierro
 * en la columna central. Longitudes en m, áreas en m².
 */
export function nucleoTresColumnas(p) {
  const mu = p.mur * MU0;
  const F = p.N * p.i;
  const R1 = p.l1 / (mu * p.A1);
  const R3 = p.l3 / (mu * p.A3);
  const R2Fe = p.l2 / (mu * p.A2);
  const Ag = p.A2 * (1 + p.marginal);
  const Rg = p.lg / (MU0 * Ag);
  const R2 = R2Fe + Rg;
  const R23 = (R2 * R3) / (R2 + R3);
  const Req = R1 + R23;
  const phi1 = F / Req;
  const phi2 = (phi1 * R3) / (R2 + R3);
  const phi3 = (phi1 * R2) / (R2 + R3);
  return {
    F, mu, R1, R2Fe, Rg, R2, R3, R23, Req, Ag, phi1, phi2, phi3,
    B1: phi1 / p.A1, B2: phi2 / p.A2, B3: phi3 / p.A3, Bg: phi2 / Ag,
  };
}

/**
 * Verificación independiente por el método de nodos (Kirchhoff magnético):
 * con el nodo inferior como referencia, el "potencial magnético" U del nodo superior cumple
 *   (F − U)/R1 = U/R2 + U/R3   →   U = F (1/R1) / (1/R1 + 1/R2 + 1/R3)
 */
export function nucleoPorNodos(r) {
  const U = (r.F / r.R1) / (1 / r.R1 + 1 / r.R2 + 1 / r.R3);
  return { phi1: (r.F - U) / r.R1, phi2: U / r.R2, phi3: U / r.R3 };
}

/**
 * Práctica 2 – Ej. 2: electroimán de herradura con dos entrehierros que levanta una barra.
 * Sección S uniforme. Devuelve el campo, la fuerza y la corriente necesaria para la carga dada.
 */
export function electroiman(p) {
  const lFe = Math.PI * p.a + 2 * p.l1;
  // campo para la corriente dada (circuito serie, sección constante)
  const Rtot = lFe / (p.mu1r * MU0 * p.S) + (2 * p.h) / (MU0 * p.S) + p.l2 / (p.mu2r * MU0 * p.S);
  const phi = (p.N * p.I) / Rtot;
  const B = phi / p.S;
  const F = (B * B * p.S) / MU0; // dos entrehierros: 2 · B²S/(2μ0)
  // corriente necesaria para levantar la carga m
  const peso = p.m * G;
  const Breq = Math.sqrt((MU0 * peso) / p.S);
  const H1 = Breq / (p.mu1r * MU0), H0 = Breq / MU0, H2 = Breq / (p.mu2r * MU0);
  const NIreq = H1 * lFe + H0 * 2 * p.h + H2 * p.l2;
  return { lFe, Rtot, phi, B, F, peso, Breq, H1, H0, H2, NIreq, Ireq: NIreq / p.N, energia: 0.5 * phi * phi * Rtot };
}

/** Fuerza por trabajo virtual: F = −∂W/∂h a flujo constante, con W = ½ Φ² R(h). */
export function fuerzaTrabajoVirtual(p) {
  const { phi } = electroiman(p);
  const dh = 1e-7;
  const R = (h) => (Math.PI * p.a + 2 * p.l1) / (p.mu1r * MU0 * p.S) + (2 * h) / (MU0 * p.S) + p.l2 / (p.mu2r * MU0 * p.S);
  const W = (h) => 0.5 * phi * phi * R(h);
  return (W(p.h + dh) - W(p.h - dh)) / (2 * dh); // fuerza que tiende a cerrar el entrehierro
}

/** Segundo parcial: reluctancia del toroide de sección circular (diámetro b − a). */
export function toroide({ a, b, mur, N, I }) {
  const mu = mur * MU0;
  const r = (a + b) / 2;
  const S = (Math.PI * (b - a) ** 2) / 4;
  const Raprox = (2 * Math.PI * r) / (mu * S); // = 4(a+b) / (μ (b−a)²)
  // flujo exacto con H = NI/(2πρ) integrando sobre la sección circular (Simpson 2D)
  const c = r, R0 = (b - a) / 2;
  let phi = 0;
  const n = 400;
  for (let i = 0; i < n; i++) {
    const x = -R0 + ((i + 0.5) * 2 * R0) / n; // coordenada radial relativa al centro de la sección
    const alto = 2 * Math.sqrt(Math.max(0, R0 * R0 - x * x));
    const rho = c + x;
    phi += ((mu * N * I) / (2 * Math.PI * rho)) * alto * ((2 * R0) / n);
  }
  const Rexacta = (N * I) / phi;
  return { r, S, Raprox, Rexacta, phiAprox: (N * I) / Raprox, phiExacta: phi };
}
