// Pruebas de líneas de transmisión: Práctica 2, Ej. 5 y verificaciones independientes.
// Uso: node pruebas/lineas.test.mjs

import { C, parametrosLinea, solucionLinea, abcdLinea, escaleraPi, tensionCarga, Telegrafista } from '../src/fisica/lineas.js';

let fallas = 0;
function verificar(nombre, sim, teo, tolPct) {
  const e = (100 * Math.abs(sim - teo)) / Math.abs(teo);
  const ok = e <= tolPct;
  if (!ok) fallas++;
  console.log(`${ok ? '✓' : '✗'} ${nombre.padEnd(52)} sim=${sim.toPrecision(6)}  ref=${teo.toPrecision(6)}  error=${e.toExponential(2)} %`);
}

// P2-5: L = 0,97 mH/km, C = 0,0115 µF/km, 60 Hz, 300 km, sin pérdidas (valores del cuaderno)
const KM = 1000;
const lin = { L: 0.97e-3 / KM, C: 0.0115e-6 / KM, f: 60 };
const p = parametrosLinea(lin);
const largo = 300 * KM;
verificar('P2-5 β [rad/km]', p.beta * KM, 1.259e-3, 0.05);
verificar('P2-5 α = 0 (sin pérdidas)', 1 + p.alfa, 1, 1e-9);
verificar('P2-5 Z_C [Ω]', p.Zc[0], 290.4, 0.05);
verificar('P2-5 v [km/s]', p.v / KM, 2.994e5, 0.05);
verificar('P2-5 λ [km]', p.lambda / KM, 4990, 0.05);
verificar('P2-5 βℓ [rad]', p.beta * largo, 0.378, 0.1);
verificar('P2-5 βℓ [°]', (p.beta * largo * 180) / Math.PI, 21.6, 0.2);

// Escalera de 200 secciones π frente a la solución distribuida (cosh, senh)
const M = escaleraPi(p, largo, 200), D = abcdLinea(p, largo);
verificar('Escalera π: A = cosh γℓ', M.A[0], D.A[0], 1e-3);
verificar('Escalera π: |B| = Z_C·senh γℓ', C.abs(M.B), C.abs(D.B), 1e-3);

// Línea en vacío: efecto Ferranti |V_R/V_S| = 1/cos βℓ
const vacio = solucionLinea(p, largo, Infinity);
verificar('Ferranti: |V_R/V_S| distribuida = 1/cos βℓ', C.abs(vacio.Vr), 1 / Math.cos(p.beta * largo), 1e-9);
verificar('Ferranti: escalera π vs distribuida', C.abs(tensionCarga(M, Infinity)), C.abs(vacio.Vr), 1e-3);

// Carga adaptada: sin reflexión, |V(x)| constante e igual a |V_S|, ROE = 1
const adapt = solucionLinea(p, largo, p.Zc);
verificar('Carga adaptada: |Γ| = 0 ⇒ ROE = 1', adapt.roe, 1, 1e-9);
verificar('Carga adaptada: |V(ℓ/2)| = |V_S|', C.abs(adapt.V(largo / 2)), 1, 1e-9);
verificar('Carga adaptada: Z_in = Z_C', C.abs(adapt.Zin), C.abs(p.Zc), 1e-9);

// Cortocircuito: V(ℓ) = 0 y Z_in = j Z_C tan βℓ
const corto = solucionLinea(p, largo, 0);
verificar('Cortocircuito: |Z_in| = Z_C·tan βℓ', C.abs(corto.Zin), p.Zc[0] * Math.tan(p.beta * largo), 1e-6);
verificar('Cortocircuito: |V(ℓ)| ≈ 0', 1 + C.abs(corto.Vr), 1, 1e-9);

// Con pérdidas pequeñas: α ≈ R/(2 Z_C) + G Z_C/2 (aproximación de bajas pérdidas)
const pr = parametrosLinea({ ...lin, R: 0.03 / KM, G: 0 });
verificar('Bajas pérdidas: α ≈ R/(2 Z_C)', pr.alfa, 0.03 / KM / (2 * p.Zc[0]), 0.5);

// Ecuaciones del telegrafista en el tiempo: un pulso tarda ℓ/v en recorrer la línea
const Zc = p.Zc[0];
const tel = new Telegrafista({ L: lin.L, C: lin.C, largo, N: 800, Rg: Zc, RL: Zc });
const tTransito = largo / p.v, sigma = tTransito * 0.04, t0 = 6 * sigma;
const vg = (t) => 2 * Math.exp(-(((t - t0) / sigma) ** 2) / 2);
let picoIni = { v: -1, t: 0 }, picoFin = { v: -1, t: 0 };
while (tel.t < t0 + 1.6 * tTransito) {
  tel.paso(vg);
  if (tel.V[0] > picoIni.v) picoIni = { v: tel.V[0], t: tel.t };
  if (tel.V[tel.N] > picoFin.v) picoFin = { v: tel.V[tel.N], t: tel.t };
}
verificar('Telegrafista: tiempo de tránsito = ℓ/v', picoFin.t - picoIni.t, tTransito, 0.5);
verificar('Telegrafista: carga adaptada no refleja (pico igual)', picoFin.v, picoIni.v, 1);

console.log(fallas ? `\n${fallas} prueba(s) fallaron` : '\nTodas las pruebas de líneas de transmisión pasaron');
process.exitCode = fallas ? 1 : 0;
