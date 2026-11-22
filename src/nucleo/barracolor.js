// Barra de colores de los mapas: muestra qué valor físico corresponde a cada color.
// Las escenas normalizan sus valores (escala lineal, logarítmica o logarítmica con signo)
// antes de pasarlos al shader; aquí se hace la operación inversa para rotular la barra.

import { fmtSI } from './formato.js';

/** Posiciones t ∈ [0, 1] y valores de las marcas para la escala logarítmica |v| ∈ [vmin, vmax]. */
export function marcasLog(vmin, vmax, unidad) {
  const marcas = [];
  const k0 = Math.ceil(Math.log10(vmin) - 1e-9), k1 = Math.floor(Math.log10(vmax) + 1e-9);
  const decadas = k1 - k0 + 1;
  const factores = decadas <= 2 ? [1, 2, 5] : [1];
  for (let k = k0 - 1; k <= k1; k++) {
    for (const f of factores) {
      const v = f * 10 ** k;
      if (v < vmin * 0.999 || v > vmax * 1.001) continue;
      marcas.push({ t: Math.log(v / vmin) / Math.log(vmax / vmin), texto: fmtSI(v, unidad, 2) });
    }
  }
  marcas.push({ t: 0, texto: `≤ ${fmtSI(vmin, unidad, 2)}`, extremo: true });
  marcas.push({ t: 1, texto: `≥ ${fmtSI(vmax, unidad, 2)}`, extremo: true });
  return depurar(marcas);
}

/**
 * Escala logarítmica con signo: t' = sgn(v)·ln(1 + |v|/v0)/ln(1 + vmax/v0) ∈ [−1, 1],
 * que la barra muestra en [0, 1] (abajo negativo, al centro cero, arriba positivo).
 */
export function marcasLogSigno(v0, vmax, unidad) {
  const norm = (v) => (Math.sign(v) * Math.log1p(Math.abs(v) / v0)) / Math.log1p(vmax / v0);
  const marcas = [{ t: 0.5, texto: `0 ${unidad}` }];
  for (let k = Math.ceil(Math.log10(v0 * 3)); 10 ** k < vmax * 0.999; k++) {
    const v = 10 ** k;
    marcas.push({ t: (norm(v) + 1) / 2, texto: `+${fmtSI(v, unidad, 2)}` });
    marcas.push({ t: (norm(-v) + 1) / 2, texto: `−${fmtSI(v, unidad, 2)}` });
  }
  marcas.push({ t: 1, texto: `≥ +${fmtSI(vmax, unidad, 2)}`, extremo: true });
  marcas.push({ t: 0, texto: `≤ −${fmtSI(vmax, unidad, 2)}`, extremo: true });
  return depurar(marcas);
}

/** Escala lineal v ∈ [vmin, vmax] → t ∈ [0, 1], con marcas en valores redondos. */
export function marcasLineal(vmin, vmax, unidad, objetivo = 5) {
  const crudo = (vmax - vmin) / objetivo;
  const mag = 10 ** Math.floor(Math.log10(crudo));
  const n = crudo / mag;
  const paso = (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
  const marcas = [];
  for (let v = Math.ceil(vmin / paso) * paso; v <= vmax + paso * 1e-6; v += paso) {
    marcas.push({ t: (v - vmin) / (vmax - vmin), texto: fmtSI(Math.abs(v) < paso * 1e-6 ? 0 : v, unidad, 3) });
  }
  return marcas;
}

/** Quita marcas demasiado juntas (menos de 9 % de la barra), conservando los extremos. */
function depurar(marcas) {
  marcas.sort((a, b) => a.t - b.t);
  const res = [];
  for (const m of marcas) {
    const prev = res[res.length - 1];
    if (prev && m.t - prev.t < 0.09) {
      if (m.extremo && !prev.extremo) res[res.length - 1] = m;
      continue;
    }
    res.push(m);
  }
  return res;
}
