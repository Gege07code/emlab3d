// Formato de números al estilo boliviano: coma decimal, notación científica y prefijos SI.

const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
const sup = (n) => String(n).split('').map((c) => SUP[c] ?? c).join('');

/** Número con `cifras` significativas y coma decimal (científica si es muy grande o pequeño). */
export function fmt(v, cifras = 3) {
  if (v === null || v === undefined || !isFinite(v)) return '—';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e-3 && a < 1e5) {
    return Number(v.toPrecision(cifras)).toString().replace('.', ',');
  }
  let exp = Math.floor(Math.log10(a));
  let man = v / 10 ** exp;
  if (Math.abs(Number(man.toFixed(cifras - 1))) >= 10) { man /= 10; exp += 1; }
  return `${man.toFixed(cifras - 1).replace('.', ',')}×10${sup(exp)}`;
}

const PREF = [
  [1e12, 'T'], [1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''],
  [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p'], [1e-15, 'f'],
];

/** Número con prefijo SI: fmtSI(44900, 'V') → "44,9 kV". */
export function fmtSI(v, unidad = '', cifras = 3) {
  if (v === null || v === undefined || !isFinite(v)) return '—';
  if (v === 0) return `0 ${unidad}`.trim();
  const a = Math.abs(v);
  for (const [f, p] of PREF) {
    if (a >= f * 0.9995) {
      let m = v / f;
      let s = Number(m.toPrecision(cifras)).toString();
      return `${s.replace('.', ',')} ${p}${unidad}`.trim();
    }
  }
  return `${fmt(v, cifras)} ${unidad}`.trim();
}

/** Número para LaTeX con coma decimal: 4{,}49 \times 10^{4}. */
export function tex(v, cifras = 3) {
  if (v === null || v === undefined || !isFinite(v)) return '\\text{—}';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e-3 && a < 1e5) {
    return Number(v.toPrecision(cifras)).toString().replace('.', '{,}');
  }
  let exp = Math.floor(Math.log10(a));
  let man = v / 10 ** exp;
  if (Math.abs(Number(man.toFixed(cifras - 1))) >= 10) { man /= 10; exp += 1; }
  return `${man.toFixed(cifras - 1).replace('.', '{,}')} \\times 10^{${exp}}`;
}

/** Igual que fmtSI pero en LaTeX (unidad en \mathrm). */
export function texSI(v, unidad = '', cifras = 3) {
  if (!isFinite(v)) return '\\text{—}';
  if (v === 0) return `0\\,\\mathrm{${unidad}}`;
  const a = Math.abs(v);
  for (const [f, p] of PREF) {
    if (a >= f * 0.9995) {
      const s = Number((v / f).toPrecision(cifras)).toString().replace('.', '{,}');
      return `${s}\\,\\mathrm{${p === 'µ' ? '\\mu ' : p}${unidad}}`;
    }
  }
  return `${tex(v, cifras)}\\,\\mathrm{${unidad}}`;
}

/** Error porcentual relativo. */
export function errorPct(sim, teo) {
  if (!isFinite(sim) || !isFinite(teo)) return NaN;
  if (teo === 0) return sim === 0 ? 0 : 100;
  return (100 * Math.abs(sim - teo)) / Math.abs(teo);
}

/** Lee un número escrito por el usuario aceptando coma o punto y notación 1e-3. */
export function leerNumero(texto) {
  const t = String(texto).trim().replace(/\s/g, '').replace(',', '.').replace('×10^', 'e');
  const v = Number(t);
  return isFinite(v) ? v : NaN;
}
