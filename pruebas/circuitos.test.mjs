// Pruebas de circuitos magnéticos contra los resultados de la Práctica 2 y el 2.º parcial.
// Uso: node pruebas/circuitos.test.mjs

import { nucleoTresColumnas, nucleoPorNodos, electroiman, fuerzaTrabajoVirtual, toroide } from '../src/fisica/circuitos.js';

let fallas = 0;
function verificar(nombre, sim, teo, tolPct) {
  const e = (100 * Math.abs(sim - teo)) / Math.abs(teo);
  const ok = e <= tolPct;
  if (!ok) fallas++;
  console.log(`${ok ? '✓' : '✗'} ${nombre.padEnd(40)} sim=${sim.toPrecision(6)}  ref=${teo.toPrecision(6)}  error=${e.toFixed(3)} %`);
}

// P2-1: valores del cuaderno (Φ en Wb, B en T)
const r = nucleoTresColumnas({ N: 375, i: 2, mur: 1300, l1: 1.08, l2: 0.3395, l3: 1.08, A1: 0.0135, A2: 0.0225, A3: 0.0135, lg: 0.0005, marginal: 0.05 });
verificar('P2-1 Φ1', r.phi1, 0.01137, 0.1);
verificar('P2-1 Φ2', r.phi2, 0.00742, 0.1);
verificar('P2-1 Φ3', r.phi3, 0.00395, 0.1);
verificar('P2-1 B1', r.B1, 0.842, 0.2); // referencias con 3 cifras: hasta 0,2 % por redondeo
verificar('P2-1 B2', r.B2, 0.330, 0.2);
verificar('P2-1 B3', r.B3, 0.293, 0.2);
verificar('P2-1 Φ1 por nodos vs serie-paralelo', nucleoPorNodos(r).phi1, r.phi1, 1e-9);

// P2-2: electroimán de herradura
const p = { a: 0.17, l1: 0.32, l2: 0.22, h: 0.009, N: 220, mu1r: 1200, mu2r: 1030, S: 0.0108, m: 1360, I: 86.5 };
const e = electroiman(p);
verificar('P2-2 B necesario', e.Breq, 1.246, 0.05);
verificar('P2-2 NI', e.NIreq, 19028.6, 0.01);
verificar('P2-2 I', e.Ireq, 86.5, 0.05);
verificar('P2-2 fuerza: trabajo virtual vs B²S/μ0', fuerzaTrabajoVirtual(p), e.F, 1e-4);

// Parcial: toroide (la aproximación de campo uniforme difiere < 1 % de la exacta para b/a = 10/6)
const t = toroide({ a: 0.06, b: 0.1, mur: 1000, N: 200, I: 1 });
verificar('Parcial ℛ = 4(a+b)/(μ(b−a)²)', t.Raprox, (4 * 0.16) / (1000 * 4e-7 * Math.PI * 0.04 ** 2), 0.01);
verificar('Parcial ℛ exacta vs uniforme', t.Rexacta, t.Raprox, 2);

console.log(fallas ? `\n${fallas} prueba(s) fallaron` : '\nTodas las pruebas de circuitos magnéticos pasaron');
process.exitCode = fallas ? 1 : 0;
