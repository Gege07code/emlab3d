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

// ── A1b: disco, plano, cilindro y esfera ──
{
  const D = {
    disco: { tipo: 'disco', c: [0.01, 0, 0], n: [0.2, 0.3, 1], R: 0.04, sigma: 50e-9 },
    plano: { tipo: 'plano', c: [0, 0.01, 0], n: [0, 0.4, 1], a: 0.08, b: 0.05, sigma: 50e-9 },
    cilindro: { tipo: 'cilindro', c: [0, 0, 0], n: [1, 0, 0.3], R: 0.02, L: 0.08, sigma: 50e-9 },
  };
  for (const [k, f] of Object.entries(D)) {
    const d = discretizar(f, 250000);
    for (const P of [[0.03, 0.05, 0.04], [0.06, 0.0, -0.01]]) {
      verificar(`${k}: |E| en (${P}) vs 250 000 cargas`, mag(E([f], P)), mag(E(d, P)), 1e-3);
      verificar(`${k}: V en (${P}) vs 250 000 cargas`, potencialFuentes([f], ...P), potencialFuentes(d, ...P), 1e-3);
    }
  }
  const disco = { tipo: 'disco', c: [0, 0, 0], n: [0, 0, 1], R: 0.04, sigma: 50e-9 };
  for (const z of [0.0005, 0.02]) verificar(`Disco: E en el eje (z = ${z} m) = σ/2ε₀ (1 − z/√(z² + R²))`, E([disco], [0, 0, z])[2], (50e-9 / (2 * EPS0)) * (1 - z / Math.hypot(z, 0.04)), 1e-6);
  const grande = { tipo: 'plano', c: [0, 0, 0], n: [0, 0, 1], a: 40, b: 40, sigma: 50e-9 };
  // rectángulo de semilados A, B a la altura h sobre su centro: E = (σ/πε₀) arctan(AB / (h√(A² + B² + h²)))
  verificar('Plano de 40 m × 40 m: E en el centro (fórmula exacta del rectángulo)', E([grande], [0, 0, 0.01])[2], (50e-9 / (Math.PI * EPS0)) * Math.atan(400 / (0.01 * Math.sqrt(800 + 1e-4))), 1e-4);
  verificar('Plano de 40 m × 40 m: casi σ/2ε₀ (plano infinito)', E([grande], [0, 0, 0.01])[2], 50e-9 / (2 * EPS0), 0.05);
  const cil = { tipo: 'cilindro', c: [0, 0, 0], n: [0, 0, 1], R: 0.01, L: 20, sigma: 50e-9 };
  verificar('Cilindro de 20 m: E = λ/(2πε₀r) a 3 cm', mag(E([cil], [0.03, 0, 0])), (50e-9 * 2 * Math.PI * 0.01) / (2 * Math.PI * EPS0 * 0.03), 0.01);
  const esfV = { tipo: 'esfera', c: [0, 0, 0], R: 0.03, Q: 2e-9, volumen: true }, esfS = { ...esfV, volumen: false };
  verificar('Esfera de volumen: E(r < R) = kQr/R³', mag(E([esfV], [0.01, 0.01, 0])), (K * 2e-9 * Math.hypot(0.01, 0.01)) / 0.03 ** 3, 1e-9);
  verificar('Cascarón esférico: E = 0 dentro (1 + |E| ≈ 1)', 1 + mag(E([esfS], [0.01, 0.01, 0])), 1, 1e-12);
  verificar('Esfera de volumen: V(0) = 3kQ/(2R)', potencialFuentes([esfV], 0, 0, 0), (3 * K * 2e-9) / (2 * 0.03), 1e-9);
  // Gauss con distribuciones cortadas por la superficie
  const fuentes = [D.disco, D.plano, D.cilindro, { tipo: 'esfera', c: [0.02, 0.02, 0.02], R: 0.025, Q: 1e-9, volumen: true }];
  const cF = (x, y, z, o) => campoFuentes(fuentes, x, y, z, o);
  // Al cruzar una lámina cargada, E·n salta en σ/ε₀: la cuadratura converge más lento que con líneas.
  for (const sup of [{ tipo: 'esfera', c: [0.01, 0, 0.01], r: 0.035 }, { tipo: 'cubo', c: [0.0, 0.01, 0.0], lado: 0.06 }]) {
    const t0 = performance.now();
    const g = leyDeGaussAdaptativa(cF, fuentes, sup);
    verificar(`Gauss (${sup.tipo}) cortando disco, plano, cilindro y esfera (${Math.round(performance.now() - t0)} ms)`, g.flujo, g.teorico, 0.5);
  }
  // sin láminas (esfera de volumen: E continuo) la precisión vuelve a ser < 0,01 %
  const solo = [fuentes[3]];
  const gv = leyDeGaussAdaptativa((x, y, z, o) => campoFuentes(solo, x, y, z, o), solo, { tipo: 'cubo', c: [0.0, 0.01, 0.0], lado: 0.06 });
  verificar('Gauss (cubo) cortando una esfera de volumen', gv.flujo, gv.teorico, 0.01);
  // fracción exacta de un cascarón dentro de una esfera (casquete) y de una esfera de volumen (lente)
  const casq = cargaEncerrada([{ tipo: 'esfera', c: [0.02, 0, 0], R: 0.02, Q: 1e-9, volumen: false }], { tipo: 'esfera', c: [0, 0, 0], r: 0.02 });
  verificar('Casquete: cascarón R = r, d = R → 1/4 dentro', casq, 0.25e-9, 1e-9);
  // anillo frente a cubo: arcos exactos (comparados con un muestreo de un millón de puntos)
  const ani = { tipo: 'anillo', c: [0.01, 0.005, 0.0], n: [0.3, 0.2, 1], R: 0.035, lambda: 1e-9 }, cubo = { tipo: 'cubo', c: [0, 0, 0], lado: 0.06 };
  const muestras = discretizar(ani, 1000000);
  const frac = muestras.filter((x) => Math.max(...x.p.map(Math.abs)) < 0.03).length / muestras.length;
  // placa del capacitor que atraviesa un cubo: Q_enc = σ·(lado)² exacta (recorte del rectángulo)
  const placa = { tipo: 'plano', sigma: 300e-9, a: 0.12, b: 0.12, c: [0, 0, 0.02], n: [0, 0, 1] }, cuboP = { tipo: 'cubo', c: [0.02, 0.02, 0.02], lado: 0.04 };
  verificar('Placa que atraviesa un cubo: Q_enc = σ·lado² (recorte exacto)', cargaEncerrada([placa], cuboP), 300e-9 * 0.04 * 0.04, 1e-10);
  const gP = leyDeGaussAdaptativa((x, y, z, o) => campoFuentes([placa], x, y, z, o), [placa], cuboP);
  verificar('Gauss con la placa del capacitor cortada por el cubo', gP.flujo, gP.teorico, 0.01);
  verificar('Anillo dentro de un cubo: arcos exactos vs 10⁶ puntos', cargaEncerrada([ani], cubo) / cargaFuente(ani), frac, 1e-3);
}

console.log(fallas ? `\n${fallas} prueba(s) fallaron` : '\nTodas las pruebas del laboratorio pasaron');
process.exitCode = fallas ? 1 : 0;
