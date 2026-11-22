// Pruebas del motor físico: cada resultado numérico se compara con la fórmula analítica.
// Uso: node pruebas/fisica.test.mjs   (termina con error si alguna prueba falla)

import { potencial, trabajoNumerico, potencialNumerico, distribuciones, campoEsferaCoulombDirecto, campoCilindroCoulombDirecto } from '../src/fisica/electrostatica.js';
import { crearConductor, campoB, flujoPorCirculacion, puntosEspira, puntosSolenoide, puntosRecta, analitico, unirConductores } from '../src/fisica/magnetostatica.js';
import { pasoBoris } from '../src/fisica/integradores.js';
import { QE, ME } from '../src/fisica/constantes.js';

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
const cil = distribuciones.cilindroLineal(1e-4, 0.1);
for (const r of [0.05, 0.3]) verificar(`Cilindro P1-4, r = ${r} m`, campoCilindroCoulombDirecto(cil.rho, cil.R, r), cil.E(r), 0.2);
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
