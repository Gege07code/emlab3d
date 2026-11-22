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

// Barra de colores: la posición de cada marca debe invertir la normalización del mapa
const { marcasLog, marcasLogSigno, marcasLineal } = await import('../src/nucleo/barracolor.js');
const { escalaLog, escalaLogSigno } = await import('../src/visual/escalas.js');
const mL = marcasLog(1e-6, 3e-4, 'T');
const m10u = mL.find((m) => m.texto === '10 µT');
igual('Barra log: marca 10 µT en t = escalaLog(10 µT)', m10u?.t ?? NaN, escalaLog(1e-5, 1e-6, 3e-4));
const mS = marcasLogSigno(15, 2e4, 'V');
igual('Barra log con signo: 0 V al centro', mS.find((m) => m.texto === '0 V')?.t ?? NaN, 0.5);
igual('Barra log con signo: +1 kV en (escalaLogSigno + 1)/2', mS.find((m) => m.texto === '+1 kV')?.t ?? NaN, (escalaLogSigno(1000, 15, 2e4) + 1) / 2);
igual('Barra lineal 0–200 V/m: 100 V/m en t = 0,5', marcasLineal(0, 200, 'V/m', 4).find((m) => m.texto === '100 V/m')?.t ?? NaN, 0.5);

console.log(fallas ? `\n${fallas} prueba(s) fallaron` : '\nTodas las pruebas de formato pasaron');
process.exitCode = fallas ? 1 : 0;
