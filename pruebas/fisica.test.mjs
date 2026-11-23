// Pruebas del motor físico: cada resultado numérico se compara con la fórmula analítica.
// Uso: node pruebas/fisica.test.mjs   (termina con error si alguna prueba falla)

import { potencial, trabajoNumerico, potencialNumerico, distribuciones, campoEsferaCoulombDirecto, campoCilindroCoulombDirecto } from '../src/fisica/electrostatica.js';
import { crearConductor, campoB, flujoPorCirculacion, puntosEspira, puntosSolenoide, puntosRecta, analitico, unirConductores } from '../src/fisica/magnetostatica.js';
import { pasoBoris } from '../src/fisica/integradores.js';
import { QE, ME, EPS0 } from '../src/fisica/constantes.js';

let fallas = 0;
function verificar(nombre, sim, teo, tolPct) {
  const e = (100 * Math.abs(sim - teo)) / Math.abs(teo);
  const ok = e <= tolPct;
  if (!ok) fallas++;
  console.log(`${ok ? '✓' : '✗'} ${nombre.padEnd(46)} sim=${sim.toExponential(5)}  teo=${teo.toExponential(5)}  error=${e.toExponential(2)} %`);
}

const B = [0, 0, 0];
// Biot–Savart
const hilo = crearConductor(puntosRecta([0, 0, -1000], [0, 0, 1000]), 10);
campoB(hilo, 0.05, 0, 0, B); verificar('Hilo largo, d = 5 cm', B[1], analitico.hilo(10, 0.05), 0.01);
const esp = crearConductor(puntosEspira(0.1, 0, 360), 5, true);
campoB(esp, 0, 0, 0.07, B); verificar('Espira, eje z = 7 cm', B[2], analitico.espiraEje(5, 0.1, 0.07), 0.01);
const sol = crearConductor(puntosSolenoide(0.02, 0.2, 200, 60), 2);
campoB(sol, 0, 0, 0.03, B); verificar('Solenoide finito, eje', B[2], analitico.solenoideEje(200, 2, 0.2, 0.02, 0.03), 0.05);
const R = 0.15;
const hh = unirConductores([crearConductor(puntosEspira(R, -R / 2, 360), 3, true), crearConductor(puntosEspira(R, R / 2, 360), 3, true)]);
campoB(hh, 0, 0, 0, B); verificar('Helmholtz, centro', B[2], analitico.helmholtzCentro(1, 3, R), 0.01);

// Flujo por Stokes (∮A·dl) frente a la integral de superficie de B
const phiA = flujoPorCirculacion(esp, puntosEspira(0.06, 0.05, 200));
let phiS = 0; const nr = 200;
for (let i = 0; i < nr; i++) {
  const r = ((i + 0.5) * 0.06) / nr; let bz = 0;
  for (let j = 0; j < 8; j++) { const t = (2 * Math.PI * j) / 8; campoB(esp, r * Math.cos(t), r * Math.sin(t), 0.05, B); bz += B[2] / 8; }
  phiS += bz * 2 * Math.PI * r * (0.06 / nr);
}
verificar('Flujo: ∮A·dl vs ∫B·dA', phiA, phiS, 0.05);

// Coulomb: trabajo por integral de línea frente a q0 ΔV
const cargas = [{ x: 0, y: 0, z: 0, q: 5e-9 }, { x: 0.03, y: 0, z: 0, q: -3e-9 }];
const A = [0.01, 0.02, 0], Bp = [-0.02, 0.01, 0.01];
verificar('Trabajo ∫E·dl vs q0(VA − VB)', trabajoNumerico(cargas, 1e-9, A, Bp), 1e-9 * (potencial(cargas, ...A) - potencial(cargas, ...Bp)), 1e-4);
verificar('V_P = ∫E·dl hasta el infinito (punto general)', potencialNumerico(cargas, A), potencial(cargas, ...A), 0.01);
// Dipolo ±5 nC a 6 cm y P en la mediatriz: V = 0 exacto. Se compara |V_num| con la escala Σ|kq/r|.
const dipolo = [{ x: -0.03, y: 0, z: 0, q: 5e-9 }, { x: 0.03, y: 0, z: 0, q: -5e-9 }];
const Pm = [0, -0.04, 0];
const escalaDip = dipolo.reduce((s, c) => s + (8.9875517923e9 * Math.abs(c.q)) / Math.hypot(Pm[0] - c.x, Pm[1] - c.y, Pm[2] - c.z), 0);
verificar('Dipolo, mediatriz: |V_num|/Σ|Vᵢ| ≈ 0', 1 + Math.abs(potencialNumerico(dipolo, Pm, [50, 37, 21])) / escalaDip, 1, 0.01);

// Gauss frente a Coulomb directo
const d = distribuciones.esferaParabolica(1e-6, 0.1);
for (const r of [0.05, 0.2]) verificar(`Esfera P1-3, r = ${r} m`, campoEsferaCoulombDirecto(d.rho, d.R, r, 80, 80), d.E(r), 0.2);
// P1-4: ρ = r/a (a en m⁴/C). Valores de VERIFICACION.md: Q = 2πh r³/(3a), E(R) = R²/(3aε₀), V(R) = −R³/(9aε₀)
const aCil = 1e4, RCil = 0.1, hCil = 0.5;
const cil = distribuciones.cilindroLineal(aCil, RCil);
for (const r of [0.05, 0.3]) verificar(`Cilindro P1-4, r = ${r} m`, campoCilindroCoulombDirecto(cil.rho, cil.R, r), cil.E(r), 0.2);
{
  // carga en un cilindro de radio r y altura h, integrando ρ dV numéricamente (punto medio, 4000 capas)
  const r = 0.07, n = 4000;
  let Q = 0;
  for (let i = 0; i < n; i++) { const rr = ((i + 0.5) / n) * r; Q += cil.rho(rr) * 2 * Math.PI * rr * hCil * (r / n); }
  verificar('P1-4: Q = 2πh r³/(3a) (integral numérica de ρ dV)', Q, (2 * Math.PI * hCil * r ** 3) / (3 * aCil), 1e-3);
  verificar('P1-4: Qenc·h coincide con 2πh r³/(3a)', cil.Qenc(r) * hCil, (2 * Math.PI * hCil * r ** 3) / (3 * aCil), 1e-9);
  // E máximo en r = R
  let rMax = 0, eMax = 0;
  for (let i = 1; i <= 3000; i++) { const rr = (i / 3000) * 3 * RCil; if (cil.E(rr) > eMax) { eMax = cil.E(rr); rMax = rr; } }
  verificar('P1-4: E máximo en r = R', rMax, RCil, 0.1);
  verificar('P1-4: E(R) = R²/(3aε₀)', cil.E(RCil), RCil ** 2 / (3 * aCil * EPS0), 1e-9);
  // V(R) = −∫₀ᴿ E dr por trapecios (método independiente de la fórmula cerrada)
  let V = 0; const m = 20000;
  for (let i = 0; i < m; i++) { const r1 = (i / m) * RCil, r2 = ((i + 1) / m) * RCil; V -= 0.5 * (cil.E(r1) + cil.E(r2)) * (r2 - r1); }
  verificar('P1-4: V(R) = −R³/(9aε₀) (−∫E dr numérico)', V, -(RCil ** 3) / (9 * aCil * EPS0), 1e-4);
  verificar('P1-4: fórmula V(R) del modelo', cil.V(RCil), -(RCil ** 3) / (9 * aCil * EPS0), 1e-9);
}
verificar('Continuidad de V en r = R (esfera)', d.V(0.1 - 1e-9), d.V(0.1 + 1e-9), 1e-5);

// Boris: radio de giro de un electrón
const p = { x: [0, 0, 0], v: [1e6, 0, 0] };
const Bz = [0, 0, 1e-3], E0 = [0, 0, 0];
const T = (2 * Math.PI * ME) / (QE * 1e-3);
let xmin = 1e9, xmax = -1e9;
for (let i = 0; i < 20000; i++) { pasoBoris(p, -QE / ME, E0, Bz, T / 200); xmin = Math.min(xmin, p.x[0]); xmax = Math.max(xmax, p.x[0]); }
verificar('Boris: radio de giro m v/(|q| B)', (xmax - xmin) / 2, (ME * 1e6) / (QE * 1e-3), 0.05);
verificar('Boris: conservación de |v| (100 vueltas)', Math.hypot(...p.v), 1e6, 1e-6);

console.log(fallas ? `\n${fallas} prueba(s) fallaron` : '\nTodas las pruebas del motor físico pasaron');
process.exitCode = fallas ? 1 : 0;
