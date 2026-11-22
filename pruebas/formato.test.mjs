// Pruebas del formato y del cálculo de error que muestran las verificaciones de la interfaz.
// Uso: node pruebas/formato.test.mjs

import { errorPct, fmt, fmtSI } from '../src/nucleo/formato.js';

let fallas = 0;
function igual(nombre, obtenido, esperado, tol = 1e-9) {
  const ok = typeof esperado === 'number' ? Math.abs(obtenido - esperado) <= tol * Math.max(1, Math.abs(esperado)) : obtenido === esperado;
  if (!ok) fallas++;
  console.log(`${ok ? '✓' : '✗'} ${nombre.padEnd(52)} obtenido=${obtenido}  esperado=${esperado}`);
}

// Error relativo normal: no cambia con la escala si |teo| es mayor que la escala.
igual('errorPct(101, 100) = 1 %', errorPct(101, 100), 1);
igual('errorPct(101, 100, escala 10) = 1 %', errorPct(101, 100, 10), 1);
igual('errorPct(101, 100, escala 1000) = 1 % (teo ≥ 1 % de la escala)', errorPct(101, 100, 1000), 1);

// Teoría nula (dipolo, P en la mediatriz): sin escala daba un falso 100 %.
igual('errorPct(3e-12, 0) sin escala = 100 %', errorPct(3e-12, 0), 100);
igual('errorPct(3e-12, 0, escala 450 V) ≈ 6,7e-13 %', errorPct(3e-12, 0, 450), (100 * 3e-12) / 450, 1e-6);
igual('errorPct(0, 0) = 0 %', errorPct(0, 0), 0);
igual('errorPct con NaN = NaN', Number.isNaN(errorPct(NaN, 1)), true);

// Coma decimal y prefijos SI
igual('fmt(0,842) usa coma', fmt(0.842, 3), '0,842');
igual('fmtSI(44900 V) = 44,9 kV', fmtSI(44900, 'V'), '44,9 kV');

console.log(fallas ? `\n${fallas} prueba(s) fallaron` : '\nTodas las pruebas de formato pasaron');
process.exitCode = fallas ? 1 : 0;
