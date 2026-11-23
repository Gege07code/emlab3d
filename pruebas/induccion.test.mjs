// Pruebas de la fase B: flujo por dos métodos, inductancia mutua (Neumann y fórmula de Maxwell),
// FEM de una espira que gira y partículas con el integrador de Boris (energía y ciclotrón).
// Uso: node pruebas/induccion.test.mjs

import { flujoPorA, flujoPorB, inductanciaMutua, pasoParticulas, energiaParticulas } from '../src/fisica/induccion3d.js';
import { conductorDe, campoCircuitos } from '../src/fisica/corrientes3d.js';
import { elipticas } from '../src/fisica/cargas3d.js';
import { MU0, QE, ME, MP } from '../src/fisica/constantes.js';

let fallas = 0;
function verificar(nombre, sim, teo, tolPct) {
  const e = (100 * Math.abs(sim - teo)) / Math.abs(teo);
  const ok = e <= tolPct;
  if (!ok) fallas++;
  console.log(`${ok ? '✓' : '✗'} ${nombre.padEnd(62)} sim=${sim.toExponential(5)}  ref=${teo.toExponential(5)}  error=${e.toExponential(2)} %`);
}

// ── Flujo por ∮A·dl frente a ∬B·dA ──
const sol = { tipo: 'solenoide', c: [0, 0, 0], n: [0, 0, 1], R: 0.02, L: 0.1, N: 40, I: 2 };
const iman = { tipo: 'iman', c: [0.01, 0, 0.02], n: [0.3, 0, 1], R: 0.01, L: 0.03, Br: 1.2 };
for (const [nombre, circ, esp] of [
  ['solenoide, espira coaxial afuera', [sol], { c: [0, 0, 0.07], n: [0, 0, 1], R: 0.03, N: 10 }],
  ['imán inclinado, espira desplazada', [iman], { c: [0.02, 0.01, 0.06], n: [0.2, 0.1, 1], R: 0.025, N: 5 }],
  ['solenoide que atraviesa la espira (B salta en su lámina)', [sol], { c: [0, 0, 0.01], n: [0, 0, 1], R: 0.035, N: 200 }],
  ['imán dentro de la espira', [{ ...iman, c: [0, 0, 0], n: [0, 0, 1] }], { c: [0, 0, 0.003], n: [0, 0, 1], R: 0.025, N: 100 }],
]) {
  const cond = conductorDe(circ);
  // cuando un alambre atraviesa el disco, B ∝ 1/ρ cerca del cruce: la cuadratura del disco converge más lento
  verificar(`Φ por ∮A·dl frente a ∬B·dA (${nombre})`, flujoPorA(cond, esp), flujoPorB(cond, esp), nombre.includes('atraviesa') ? 0.2 : 0.05);
}

// ── Inductancia mutua: dos espiras coaxiales (fórmula de Maxwell con integrales elípticas) ──
{
  const a = 0.03, b = 0.02, d = 0.015;
  const k2 = (4 * a * b) / ((a + b) ** 2 + d * d), k = Math.sqrt(k2);
  const [Kk, Ek] = elipticas(k2);
  const Mmaxwell = MU0 * Math.sqrt(a * b) * ((2 / k - k) * Kk - (2 / k) * Ek);
  const { M21, M12 } = inductanciaMutua({ tipo: 'espira', c: [0, 0, 0], n: [0, 0, 1], R: a, I: 1 }, { c: [0, 0, d], n: [0, 0, 1], R: b, N: 1 });
  verificar('M de dos espiras coaxiales frente a la fórmula de Maxwell', M21, Mmaxwell, 0.05);
  verificar('Reciprocidad M₁₂ = M₂₁ (espiras coaxiales)', M12, M21, 0.05);
  const s = inductanciaMutua(sol, { c: [0.005, 0, 0.06], n: [0.2, 0, 1], R: 0.03, N: 3 });
  verificar('Reciprocidad M₁₂ = M₂₁ (solenoide y espira inclinada)', s.M12, s.M21, 0.1);
}

// ── FEM de una espira que gira dentro de un solenoide largo (campo casi uniforme) ──
{
  const largo = { tipo: 'solenoide', c: [0, 0, 0], n: [0, 0, 1], R: 0.05, L: 0.6, N: 300, I: 1 };
  const cond = conductorDe([largo]);
  const B0 = campoCircuitos(cond, 0, 0, 0)[2];
  const N = 20, R = 0.01, w = 2 * Math.PI * 5, t = 0.013, dt = 1e-5;
  const flujo = (tt) => flujoPorA(cond, { c: [0, 0, 0], n: [Math.sin(w * tt), 0, Math.cos(w * tt)], R, N });
  const fem = -(flujo(t + dt) - flujo(t - dt)) / (2 * dt);
  // referencia con B uniforme igual al del centro; el campo real varía un poco dentro de la espira
  verificar('Espira que gira: ε = N B A ω sen ωt (campo casi uniforme)', fem, N * B0 * Math.PI * R * R * w * Math.sin(w * t), 0.5);
}

// ── Partículas: Boris en E y B ──
{
  // electrón en el centro de un solenoide largo: radio de ciclotrón r = m v / (|q| B)
  const largo = { tipo: 'solenoide', c: [0, 0, 0], n: [0, 0, 1], R: 0.05, L: 0.6, N: 300, I: 1 };
  const ext = { fuentes: [], cond: conductorDe([largo]) };
  const B0 = campoCircuitos(ext.cond, 0, 0, 0)[2];
  const v = 2e6, rTeo = (ME * v) / (QE * B0);
  const e = { x: [0, -rTeo, 0], v: [v, 0, 0], q: -QE, m: ME };
  const T = (2 * Math.PI * ME) / (QE * B0);
  let xmin = 1, xmax = -1;
  for (let i = 0; i < 4000; i++) { pasoParticulas([e], ext, T / 400); xmin = Math.min(xmin, e.x[0]); xmax = Math.max(xmax, e.x[0]); }
  verificar('Electrón en el solenoide: radio de ciclotrón m v/(|q|B)', (xmax - xmin) / 2, rTeo, 0.5);
  verificar('Electrón en B puro: |v| se conserva (10 vueltas)', Math.hypot(...e.v), v, 1e-6);
  // dos protones libres que se repelen dentro del campo de una espira: B no hace trabajo, así que
  // Ec + energía de Coulomb mutua se conserva
  const ext2 = { fuentes: [], cond: conductorDe([{ tipo: 'espira', c: [0, 0, 0.01], n: [0, 0, 1], R: 0.03, I: 2 }]) };
  const ps = [{ x: [0.005, 0, 0], v: [0, 0, 0], q: QE, m: MP }, { x: [-0.005, 0.001, 0.002], v: [0, 0, 0], q: QE, m: MP }];
  const E0 = energiaParticulas(ps, ext2, { interactuan: true, suav: 0 }).total;
  for (let i = 0; i < 5000; i++) pasoParticulas(ps, ext2, 1e-6, { interactuan: true, suav: 0 });
  const E1 = energiaParticulas(ps, ext2, { interactuan: true, suav: 0 });
  verificar('Dos protones que se repelen en B: Ec + U se conserva', E1.total, E0, 0.1);
  verificar('… y sí se movieron (Ec ≠ 0)', 1 + (E1.Ec > 0 ? 1 : 0), 2, 0);
}

console.log(fallas ? `\n${fallas} prueba(s) fallaron` : '\nTodas las pruebas de inducción y dinámica pasaron');
process.exitCode = fallas ? 1 : 0;
