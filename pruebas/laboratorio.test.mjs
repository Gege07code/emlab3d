// Pruebas de la física del laboratorio libre: distribuciones finitas (cargas3d.js) y ley de Gauss viva
// (leyes.js). Cada fórmula cerrada se compara con un método independiente: Coulomb directo sobre
// miles de cargas puntuales, límites analíticos conocidos y la ley de Gauss.
// Uso: node pruebas/laboratorio.test.mjs

import { elipticas, campoFuentes, potencialFuentes, cargaFuente, discretizar } from '../src/fisica/cargas3d.js';
import { gaussLegendre, flujoSuperficie, cargaEncerrada, leyDeGauss, leyDeGaussAdaptativa, tocaSuperficie } from '../src/fisica/leyes.js';
import { K, EPS0 } from '../src/fisica/constantes.js';

let fallas = 0;
function verificar(nombre, sim, teo, tolPct) {
  const e = (100 * Math.abs(sim - teo)) / Math.abs(teo);
  const ok = e <= tolPct;
  if (!ok) fallas++;
  console.log(`${ok ? '✓' : '✗'} ${nombre.padEnd(58)} sim=${sim.toExponential(5)}  ref=${teo.toExponential(5)}  error=${e.toExponential(2)} %`);
}
const E = (f, P) => campoFuentes(f, P[0], P[1], P[2]);
const mag = (v) => Math.hypot(v[0], v[1], v[2]);

// ── Integrales elípticas (valores de tablas: Abramowitz & Stegun) ──
const [K05, E05] = elipticas(0.5);
verificar('K(m = 0,5) = 1,854074677', K05, 1.854074677301372, 1e-10);
verificar('E(m = 0,5) = 1,350643881', E05, 1.350643881047675, 1e-10);
verificar('K(0) = E(0) = π/2', elipticas(0)[1], Math.PI / 2, 1e-12);

// ── Gauss–Legendre: integra exactamente polinomios de grado 2n − 1 ──
{
  const { x, w } = gaussLegendre(8);
  let s = 0; for (let i = 0; i < 8; i++) s += w[i] * x[i] ** 14;
  verificar('Gauss–Legendre (8 nodos): ∫x¹⁴ dx = 2/15', s, 2 / 15, 1e-10);
}

// ── Segmento uniforme ──
const seg = { tipo: 'segmento', a: [-0.03, 0.01, -0.02], b: [0.04, -0.02, 0.05], lambda: 2e-9 };
const segDisc = discretizar(seg, 40000);
for (const P of [[0.05, 0.04, 0.0], [0.08, -0.05, 0.09], [-0.06, 0.02, -0.05]]) {
  const a = E([seg], P), b = E(segDisc, P);
  verificar(`Segmento: |E| en (${P}) vs 40 000 cargas`, mag(a), mag(b), 1e-4);
  verificar(`Segmento: Eₓ en (${P}) vs 40 000 cargas`, a[0], b[0], 1e-3);
  verificar(`Segmento: V en (${P}) vs 40 000 cargas`, potencialFuentes([seg], ...P), potencialFuentes(segDisc, ...P), 1e-4);
}
{
  // hilo muy largo: E = 2kλ/ρ en el medio
  const largo = { tipo: 'segmento', a: [0, 0, -500], b: [0, 0, 500], lambda: 1e-9 };
  verificar('Segmento de 1 km: E = 2kλ/ρ (hilo infinito) a 10 cm', mag(E([largo], [0.1, 0, 0])), (2 * K * 1e-9) / 0.1, 1e-4);
  // sobre la prolongación del eje: E = kλ (1/d − 1/(d + L))
  const s2 = { tipo: 'segmento', a: [0, 0, 0], b: [0, 0, 0.1], lambda: 1e-9 };
  verificar('Segmento: E en el eje, más allá del extremo', E([s2], [0, 0, 0.15])[2], K * 1e-9 * (1 / 0.05 - 1 / 0.15), 1e-9);
}

// ── Anillo uniforme ──
const ani = { tipo: 'anillo', c: [0.01, -0.02, 0.03], n: [0.3, -0.5, 0.8], R: 0.04, lambda: 3e-9 };
const aniDisc = discretizar(ani, 40000);
for (const P of [[0.05, 0.02, 0.05], [0.0, -0.03, 0.04], [-0.08, 0.06, -0.02], [0.04, -0.02, 0.031]]) {
  const a = E([ani], P), b = E(aniDisc, P);
  verificar(`Anillo: |E| en (${P}) vs 40 000 cargas`, mag(a), mag(b), 1e-4);
  verificar(`Anillo: E_z en (${P}) vs 40 000 cargas`, a[2], b[2], 1e-3);
  verificar(`Anillo: V en (${P}) vs 40 000 cargas`, potencialFuentes([ani], ...P), potencialFuentes(aniDisc, ...P), 1e-4);
}
{
  const a0 = { tipo: 'anillo', c: [0, 0, 0], n: [0, 0, 1], R: 0.05, lambda: 1e-9 };
  const Q = cargaFuente(a0), z = 0.07;
  verificar('Anillo: E en el eje = kQz/(R² + z²)^{3/2}', E([a0], [0, 0, z])[2], (K * Q * z) / (0.05 ** 2 + z * z) ** 1.5, 1e-9);
  verificar('Anillo: V en el centro = kQ/R', potencialFuentes([a0], 0, 0, 0), (K * Q) / 0.05, 1e-9);
  verificar('Anillo: lejos se ve como una carga puntual', mag(E([a0], [3, 4, 0])), (K * Q) / 25, 0.02);
}

// ── Ley de Gauss: flujo numérico frente a la carga encerrada (geometría) ──
const fuentes = [
  { tipo: 'puntual', p: [0.01, 0.02, -0.01], q: 3e-9 },
  { tipo: 'puntual', p: [-0.02, 0.0, 0.015], q: -1.5e-9 },
  { tipo: 'puntual', p: [0.09, 0.0, 0.0], q: 5e-9 },          // fuera
  { tipo: 'anillo', c: [0, 0, 0], n: [0, 0, 1], R: 0.02, lambda: 1e-9 },   // dentro
];
const campo = (x, y, z, o) => campoFuentes(fuentes, x, y, z, o);
{
  const esf = { tipo: 'esfera', c: [0, 0, 0], r: 0.05 };
  const g = leyDeGauss(campo, fuentes, esf, 96);
  verificar('Gauss (esfera): ∯E·dA = Q_enc/ε₀', g.flujo, g.teorico, 1e-6);
  const cubo = { tipo: 'cubo', c: [0, 0, 0], lado: 0.1 };
  const gc = leyDeGauss(campo, fuentes, cubo, 96);
  verificar('Gauss (cubo): ∯E·dA = Q_enc/ε₀', gc.flujo, gc.teorico, 1e-6);
  verificar('Q_enc (esfera) = 3 − 1,5 nC + anillo', g.qenc, 3e-9 - 1.5e-9 + 2 * Math.PI * 0.02 * 1e-9, 1e-12);
}
{
  // anillo cortado por la esfera: la fracción exacta del arco y el flujo deben coincidir
  const a = { tipo: 'anillo', c: [0.03, 0, 0], n: [0, 0, 1], R: 0.03, lambda: 2e-9 };
  const esf = { tipo: 'esfera', c: [0, 0, 0], r: 0.045 };
  // puntos del anillo: |P|² = 2R²(1 + cos φ) < r²  ⇒  cos φ < r²/(2R²) − 1
  const frac = 1 - Math.acos(0.045 ** 2 / (2 * 0.03 ** 2) - 1) / Math.PI;
  verificar('Q_enc de un anillo cortado (arco exacto)', cargaEncerrada([a], esf), frac * cargaFuente(a), 1e-10);
  const g = leyDeGauss((x, y, z, o) => campoFuentes([a], x, y, z, o), [a], esf, 400);
  verificar('Gauss con anillo cortado: flujo = Q_enc/ε₀', g.flujo, g.teorico, 0.5);
  // segmento que atraviesa un cubo
  const s = { tipo: 'segmento', a: [-0.1, 0.01, 0.005], b: [0.1, 0.01, 0.005], lambda: 1e-9 };
  const cubo = { tipo: 'cubo', c: [0, 0, 0], lado: 0.06 };
  verificar('Q_enc de un segmento que cruza el cubo = λ·(lado)', cargaEncerrada([s], cubo), 1e-9 * 0.06, 1e-10);
  const gs = leyDeGauss((x, y, z, o) => campoFuentes([s], x, y, z, o), [s], cubo, 400);
  verificar('Gauss con segmento que cruza el cubo', gs.flujo, gs.teorico, 0.5);
}
{
  // carga fuera de la superficie: el flujo neto es cero (se compara con el flujo de una carga dentro)
  const f = [{ tipo: 'puntual', p: [0.2, 0, 0], q: 1e-9 }];
  const fl = flujoSuperficie((x, y, z, o) => campoFuentes(f, x, y, z, o), { tipo: 'esfera', c: [0, 0, 0], r: 0.05 }, 64);
  verificar('Carga fuera: |Φ| ≪ q/ε₀ (1 + |Φ|ε₀/q ≈ 1)', 1 + Math.abs(fl) * EPS0 / 1e-9, 1, 1e-8);
}

// ── Cuadratura adaptativa: líneas y anillos que cruzan la superficie (revisión del 23/11) ──
{
  // caso de lab_comandos.png: q1 = 5 nC, q2 = −3 nC, anillo A1 y segmento s1 de (−8; 2; 0) a (8; 2; 0) cm
  const F = [
    { tipo: 'puntual', p: [-0.03, 0, 0], q: 5e-9 }, { tipo: 'puntual', p: [0.03, 0, 0], q: -3e-9 },
    { tipo: 'anillo', c: [0, 0, 0.04], n: [0, 0, 1], R: 0.03, lambda: 10e-9 },
    { tipo: 'segmento', a: [-0.08, 0.02, 0], b: [0.08, 0.02, 0], lambda: -15e-9 },
  ];
  const cF = (x, y, z, o) => campoFuentes(F, x, y, z, o);
  const casos = [
    ['G2: esfera de 6 cm cortada por s1 y por A1', { tipo: 'esfera', c: [0, 0, 0], r: 0.06 }],
    ['Cubo de 7 cm cortado por s1', { tipo: 'cubo', c: [0.01, 0, 0.01], lado: 0.07 }],
    ['Esfera que corta el anillo en dos puntos', { tipo: 'esfera', c: [0.03, 0, 0.04], r: 0.025 }],
  ];
  for (const [n, sup] of casos) {
    const g = leyDeGaussAdaptativa(cF, F, sup);
    verificar(`Adaptativa: ${n}`, g.flujo, g.teorico, 0.01);
  }
  // G1 (2 cm en q1) queda tangente a s1: la ley no se puede comprobar y hay que avisarlo
  const G1 = { tipo: 'esfera', c: [-0.03, 0, 0], r: 0.02 };
  const tangente = tocaSuperficie(G1, F[3]), cruza = tocaSuperficie({ tipo: 'esfera', c: [0, 0, 0], r: 0.06 }, F[3]);
  verificar('Segmento tangente a G1: se detecta (1 = sí)', tangente ? 1 : 0, 1, 0);
  verificar('Segmento que cruza G2: no es tangente (1 + 0)', 1 + (cruza ? 1 : 0), 1, 0);
  verificar('Carga sobre la superficie: se detecta (1 = sí)', tocaSuperficie(G1, { tipo: 'puntual', p: [-0.01, 0, 0], q: 1e-9 }) ? 1 : 0, 1, 0);
}

console.log(fallas ? `\n${fallas} prueba(s) fallaron` : '\nTodas las pruebas del laboratorio pasaron');
process.exitCode = fallas ? 1 : 0;
