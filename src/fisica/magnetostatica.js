// Magnetostática: ley de Biot–Savart para conductores formados por tramos rectos.
//
// Para un tramo recto que va del punto i al punto f con corriente I, el campo en r tiene
// forma cerrada exacta (Hanson & Hirshman, 2002):
//
//   B = (μ0 I / 4π) · (Rᵢ + R_f) / (Rᵢ R_f (Rᵢ R_f + R⃗ᵢ·R⃗_f)) · (R⃗ᵢ × R⃗_f)
//   A = (μ0 I / 4π) · ê · ln[(Rᵢ + R_f + L) / (Rᵢ + R_f − L)]
//
// con R⃗ᵢ = r − rᵢ, R⃗_f = r − r_f, L la longitud del tramo y ê su dirección.
// Así cualquier espira, solenoide o bobina se arma como una poligonal y el campo es exacto
// para esa poligonal (no hay error de discretización en dl).

import { MU0 } from './constantes.js';

const C4PI = MU0 / (4 * Math.PI);

/**
 * Crea un conductor a partir de una poligonal [x0,y0,z0, x1,y1,z1, ...] (metros) y corriente I.
 * Devuelve { seg: Float64Array(6·n), I: Float64Array(n) } listo para los cálculos.
 */
export function crearConductor(puntos, I, cerrado = false) {
  const n = puntos.length / 3;
  const nseg = cerrado ? n : n - 1;
  const seg = new Float64Array(nseg * 6);
  const cor = new Float64Array(nseg);
  for (let k = 0; k < nseg; k++) {
    const a = k * 3, b = ((k + 1) % n) * 3;
    seg.set([puntos[a], puntos[a + 1], puntos[a + 2], puntos[b], puntos[b + 1], puntos[b + 2]], k * 6);
    cor[k] = I;
  }
  return { seg, I: cor, puntos, cerrado };
}

/** Une varios conductores en uno solo (más rápido de evaluar). */
export function unirConductores(lista) {
  const total = lista.reduce((s, c) => s + c.I.length, 0);
  const seg = new Float64Array(total * 6), I = new Float64Array(total);
  let k = 0;
  for (const c of lista) { seg.set(c.seg, k * 6); I.set(c.I, k); k += c.I.length; }
  return { seg, I };
}

/** Cambia la corriente de todos los tramos (manteniendo el signo relativo de cada uno). */
export function escalarCorriente(cond, factor) {
  for (let k = 0; k < cond.I.length; k++) cond.I[k] *= factor;
}

/** Campo magnético B [T] en (x, y, z) por Biot–Savart exacto sobre todos los tramos. */
export function campoB(cond, x, y, z, out = [0, 0, 0]) {
  const s = cond.seg, cor = cond.I;
  let bx = 0, by = 0, bz = 0;
  for (let k = 0, n = cor.length; k < n; k++) {
    const o = k * 6;
    const ax = x - s[o], ay = y - s[o + 1], az = z - s[o + 2];
    const fx = x - s[o + 3], fy = y - s[o + 4], fz = z - s[o + 5];
    const ri = Math.sqrt(ax * ax + ay * ay + az * az);
    const rf = Math.sqrt(fx * fx + fy * fy + fz * fz);
    const den = ri * rf * (ri * rf + ax * fx + ay * fy + az * fz);
    if (den < 1e-30) continue; // punto sobre el propio conductor
    const f = (C4PI * cor[k] * (ri + rf)) / den;
    bx += f * (ay * fz - az * fy);
    by += f * (az * fx - ax * fz);
    bz += f * (ax * fy - ay * fx);
  }
  out[0] = bx; out[1] = by; out[2] = bz;
  return out;
}

/** Potencial vector magnético A [T·m] en (x, y, z) (forma cerrada por tramo). */
export function potencialA(cond, x, y, z, out = [0, 0, 0]) {
  const s = cond.seg, cor = cond.I;
  let px = 0, py = 0, pz = 0;
  for (let k = 0, n = cor.length; k < n; k++) {
    const o = k * 6;
    const lx = s[o + 3] - s[o], ly = s[o + 4] - s[o + 1], lz = s[o + 5] - s[o + 2];
    const L = Math.sqrt(lx * lx + ly * ly + lz * lz);
    if (L === 0) continue;
    const ri = Math.hypot(x - s[o], y - s[o + 1], z - s[o + 2]);
    const rf = Math.hypot(x - s[o + 3], y - s[o + 4], z - s[o + 5]);
    const den = ri + rf - L;
    if (den < 1e-15) continue;
    const f = (C4PI * cor[k] * Math.log((ri + rf + L) / den)) / L;
    px += f * lx; py += f * ly; pz += f * lz;
  }
  out[0] = px; out[1] = py; out[2] = pz;
  return out;
}

/** Flujo magnético a través de una curva cerrada usando Stokes: Φ = ∮ A · dl (regla del trapecio). */
export function flujoPorCirculacion(cond, curva) {
  const n = curva.length / 3;
  const A = new Float64Array(n * 3);
  const t = [0, 0, 0];
  for (let k = 0; k < n; k++) {
    potencialA(cond, curva[k * 3], curva[k * 3 + 1], curva[k * 3 + 2], t);
    A[k * 3] = t[0]; A[k * 3 + 1] = t[1]; A[k * 3 + 2] = t[2];
  }
  let phi = 0;
  for (let k = 0; k < n; k++) {
    const a = k * 3, b = ((k + 1) % n) * 3;
    const dx = curva[b] - curva[a], dy = curva[b + 1] - curva[a + 1], dz = curva[b + 2] - curva[a + 2];
    phi += 0.5 * ((A[a] + A[b]) * dx + (A[a + 1] + A[b + 1]) * dy + (A[a + 2] + A[b + 2]) * dz);
  }
  return phi;
}

// ───────────── Generadores de geometría (poligonales) ─────────────

/** Espira circular de radio R en el plano perpendicular al eje z, centrada en (cx,cy,cz). */
export function puntosEspira(R, cz = 0, n = 96, cx = 0, cy = 0) {
  const p = new Float64Array(n * 3);
  for (let k = 0; k < n; k++) {
    const t = (2 * Math.PI * k) / n;
    p[k * 3] = cx + R * Math.cos(t);
    p[k * 3 + 1] = cy + R * Math.sin(t);
    p[k * 3 + 2] = cz;
  }
  return p;
}

/** Hélice (solenoide real) de radio R, longitud Lz y N vueltas, centrada en el origen, eje z. */
export function puntosSolenoide(R, Lz, N, porVuelta = 40) {
  const n = Math.max(2, Math.round(N * porVuelta) + 1);
  const p = new Float64Array(n * 3);
  for (let k = 0; k < n; k++) {
    const u = k / (n - 1);
    const t = 2 * Math.PI * N * u;
    p[k * 3] = R * Math.cos(t);
    p[k * 3 + 1] = R * Math.sin(t);
    p[k * 3 + 2] = -Lz / 2 + Lz * u;
  }
  return p;
}

/** Hilo recto entre dos puntos. */
export function puntosRecta(A, B) {
  return new Float64Array([...A, ...B]);
}

// ───────────── Fórmulas analíticas (para la verificación) ─────────────

export const analitico = {
  /** Hilo recto infinito: B = μ0 I / (2π d). */
  hilo: (I, d) => (MU0 * I) / (2 * Math.PI * d),
  /** Espira circular, sobre su eje: B = μ0 I R² / (2 (R² + z²)^{3/2}). */
  espiraEje: (I, R, z) => (MU0 * I * R * R) / (2 * (R * R + z * z) ** 1.5),
  /** Solenoide finito (N vueltas, longitud L, radio R), sobre el eje. */
  solenoideEje: (N, I, L, R, z) => {
    const n = N / L;
    const a = z + L / 2, b = z - L / 2;
    return ((MU0 * n * I) / 2) * (a / Math.hypot(R, a) - b / Math.hypot(R, b));
  },
  /** Bobinas de Helmholtz (N vueltas c/u, separación R), en el centro. */
  helmholtzCentro: (N, I, R) => ((4 / 5) ** 1.5 * MU0 * N * I) / R,
};
