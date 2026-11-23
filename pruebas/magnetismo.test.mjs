// Pruebas de la magnetostática libre (fase A2): circuitos cerrados, imán como corriente superficial
// equivalente y ley de Ampère viva (circulación numérica frente a corriente enlazada por geometría).
// Uso: node pruebas/magnetismo.test.mjs

import { conductorDe, campoCircuitos, leyDeAmpere, corrienteEnlazada, campoEjeIman } from '../src/fisica/corrientes3d.js';
import { analitico } from '../src/fisica/magnetostatica.js';
import { MU0 } from '../src/fisica/constantes.js';

let fallas = 0;
function verificar(nombre, sim, teo, tolPct) {
  const e = (100 * Math.abs(sim - teo)) / Math.abs(teo);
  const ok = e <= tolPct;
  if (!ok) fallas++;
  console.log(`${ok ? '✓' : '✗'} ${nombre.padEnd(60)} sim=${sim.toExponential(5)}  ref=${teo.toExponential(5)}  error=${e.toExponential(2)} %`);
}
const B = (circ, P) => campoCircuitos(conductorDe(circ), P[0], P[1], P[2]);
const mag = (v) => Math.hypot(v[0], v[1], v[2]);

// ── Fuentes frente a fórmulas conocidas ──
const hilo = { tipo: 'hilo', a: [0, 0, -5], b: [0, 0, 5], I: 3, retorno: 50 };
verificar('Hilo de 10 m con retorno a 50 m: B = μ₀I/(2πd) a 2 cm', mag(B([hilo], [0.02, 0, 0])), analitico.hilo(3, 0.02), 0.1);
const espira = { tipo: 'espira', c: [0.01, -0.02, 0.03], n: [0.3, 0.4, 1], R: 0.04, I: 2 };
{
  const nn = Math.hypot(...espira.n), e = espira.n.map((x) => x / nn), z = 0.025;
  const P = espira.c.map((c, k) => c + z * e[k]);
  const b = B([espira], P);
  verificar('Espira inclinada: B en el eje = μ₀IR²/(2(R² + z²)^{3/2})', b[0] * e[0] + b[1] * e[1] + b[2] * e[2], analitico.espiraEje(2, 0.04, z), 0.05);
}
const sol = { tipo: 'solenoide', c: [0, 0, 0], n: [0, 0, 1], R: 0.02, L: 0.1, N: 50, I: 1 };
verificar('Solenoide de 50 vueltas: B en el centro (fórmula del solenoide finito)', B([sol], [0, 0, 0])[2], analitico.solenoideEje(50, 1, 0.1, 0.02, 0), 1);
const iman = { tipo: 'iman', c: [0, 0, 0], n: [0, 0, 1], R: 0.01, L: 0.03, Br: 1.2 };
for (const z of [0, 0.02, 0.05]) verificar(`Imán (Br = 1,2 T): B en el eje a z = ${z * 100} cm`, B([iman], [0, 0, z])[2], campoEjeIman(1.2, 0.01, 0.03, z), 0.5);
{
  const m = (1.2 / MU0) * Math.PI * 0.01 ** 2 * 0.03, r = 0.4;
  verificar('Imán lejos: campo de dipolo μ₀m/(2πr³) en el eje', B([iman], [0, 0, r])[2], (MU0 * m) / (2 * Math.PI * r ** 3), 0.5);
}

// ── Ley de Ampère viva ──
{
  const lazo = { tipo: 'circulo', c: [0, 0, 0.3], n: [0, 0, 1], R: 0.05 };
  const g = leyDeAmpere([hilo], lazo);
  verificar('Ampère: círculo alrededor del hilo, ∮B·dl = μ₀I', g.circulacion, g.teorico, 1e-4);
  verificar('Ampère: I_enc del hilo = 3 A (geometría)', g.Ienc, 3, 0);
  const fuera = leyDeAmpere([hilo], { tipo: 'circulo', c: [0.1, 0, 0.3], n: [0, 0, 1], R: 0.05 });
  verificar('Ampère: lazo que no encierra el hilo (1 + |∮B·dl|/μ₀I ≈ 1)', 1 + Math.abs(fuera.circulacion) / (MU0 * 3), 1, 1e-6);
  const cerca = leyDeAmpere([hilo], { tipo: 'rectangulo', c: [0.0, 0.0, 0.2], n: [0.2, 0.1, 1], a: 0.03, b: 0.002 + 0.0 });
  verificar('Ampère: rectángulo inclinado con el hilo a 1 mm del borde', cerca.circulacion, cerca.teorico, 0.01);
  // lazo que atraviesa el solenoide a lo largo: encierra las N vueltas de un lado
  const largo = { tipo: 'rectangulo', c: [0.02, 0, 0], n: [0, 1, 0], a: 0.02, b: 0.16 };
  const gs = leyDeAmpere([sol], largo);
  verificar(`Ampère: rectángulo que corta las ${gs.cruces} vueltas de un lado del solenoide`, gs.circulacion, gs.teorico, 0.05);
  verificar('Ampère: I_enc = N·I = 50 A', Math.abs(gs.Ienc), 50, 0);
  const dos = leyDeAmpere([hilo, { ...hilo, a: [0.03, 0, -5], b: [0.03, 0, 5], I: -1 }], { tipo: 'circulo', c: [0.015, 0, 0], n: [0, 0, 1], R: 0.04 });
  verificar('Ampère: dos hilos opuestos dentro (3 A − 1 A)', dos.circulacion, MU0 * 2, 1e-4);
  const im = leyDeAmpere([iman], { tipo: 'rectangulo', c: [0.01, 0, 0], n: [0, 1, 0], a: 0.012, b: 0.06 });
  verificar('Ampère con el imán: ∮B·dl = μ₀ M L (corriente superficial)', im.circulacion, im.teorico, 0.05);
  verificar('Ampère con el imán: I_enc = K·L = (Br/μ₀)·L', Math.abs(im.Ienc), (1.2 / MU0) * 0.03, 1e-9);
}

console.log(fallas ? `\n${fallas} prueba(s) fallaron` : '\nTodas las pruebas de magnetostática libre pasaron');
process.exitCode = fallas ? 1 : 0;
