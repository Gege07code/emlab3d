// Normalizaciones de valores para los mapas de color (sin dependencias: se prueban con Node).

/** Escala logarítmica normalizada: lleva |v| ∈ [vmin, vmax] a [0, 1]. */
export function escalaLog(v, vmin, vmax) {
  const a = Math.abs(v);
  if (a <= vmin) return 0;
  return Math.min(1, Math.log(a / vmin) / Math.log(vmax / vmin));
}

/** Escala logarítmica con signo (para potenciales): devuelve valor en [−1, 1]. */
export function escalaLogSigno(v, v0, vmax) {
  const s = Math.sign(v);
  return (s * Math.log1p(Math.abs(v) / v0)) / Math.log1p(vmax / v0);
}
