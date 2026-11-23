// FDTD de Yee en 2D, modo TMz (campos Ez, Hx, Hy), con capa absorbente PML de Berenger.
//
// Es la versión de REFERENCIA en CPU: la misma que corre en la GPU (visual/fdtd_gpu.js) con las mismas
// ecuaciones, y la que se prueba con Node. La comparación GPU frente a CPU es una de las verificaciones.
//
// Unidades normalizadas: c = 1, celda Δx = 1, ε₀ = μ₀ = 1 (η₀ = 1). El paso de tiempo es Δt = S
// (número de Courant; en 2D debe ser S < 1/√2 ≈ 0,707). Una onda de longitud λ (en celdas) tiene
// frecuencia f = 1/λ. Para pasar a SI basta elegir el tamaño de la celda h: λ_SI = λ·h, t_SI = t·h/c.
//
// Ecuaciones discretizadas (con pérdidas σ en el material y en la PML, campo Ez dividido en Ezx + Ezy):
//   Hx ← Hx − (S/μ)·(Ez[j+1] − Ez[j])                     (con la pérdida σy de la PML)
//   Hy ← Hy + (S/μ)·(Ez[i+1] − Ez[i])                     (con la pérdida σx)
//   Ezx ← ca_x·Ezx + cb_x·(Hy[i] − Hy[i−1])
//   Ezy ← ca_y·Ezy − cb_y·(Hx[j] − Hx[j−1])
// con ca = (1 − σS/2ε)/(1 + σS/2ε) y cb = (S/ε)/(1 + σS/2ε). El conductor perfecto fija Ez = 0.

/**
 * Perfil de conductividad de la PML: σ(d) = σmax·(d/L)³, d = profundidad dentro de la capa.
 * `medio` = 0.5 da el perfil en las posiciones intermedias (i + ½), donde viven las componentes de H:
 * si E y H usaran el mismo σ desplazado media celda, la PML reflejaría.
 */
export function perfilPML(n, capa, sigmaMax = 3.2, medio = 0) {
  const s = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = i + medio;
    const d = Math.max(capa - x, x - (n - 1 - capa), 0);
    s[i] = d > 0 ? sigmaMax * (d / capa) ** 3 : 0;
  }
  return s;
}

export class FDTD2D {
  constructor({ nx = 256, ny = 256, S = 0.5, pml = 20 } = {}) {
    Object.assign(this, { nx, ny, S, pml, t: 0, pasos: 0 });
    const N = nx * ny;
    this.Ezx = new Float32Array(N); this.Ezy = new Float32Array(N);
    this.Hx = new Float32Array(N); this.Hy = new Float32Array(N);
    this.epsr = new Float32Array(N).fill(1);    // permitividad relativa
    this.sigma = new Float32Array(N);           // conductividad del material (normalizada)
    this.pec = new Uint8Array(N);               // 1 = conductor perfecto
    this.sx = perfilPML(nx, pml); this.sy = perfilPML(ny, pml);
    this.sxH = perfilPML(nx, pml, 3.2, 0.5); this.syH = perfilPML(ny, pml, 3.2, 0.5);
    this.fuentes = [];
  }

  Ez(i, j) { const k = j * this.nx + i; return this.Ezx[k] + this.Ezy[k]; }

  limpiarCampos() {
    for (const a of [this.Ezx, this.Ezy, this.Hx, this.Hy]) a.fill(0);
    this.t = 0; this.pasos = 0;
  }

  /** Valor de una fuente en el instante t. */
  static valorFuente(f, t) {
    const w = 2 * Math.PI * f.frec;
    // pulso: derivada de una gaussiana (valor medio cero: no deja carga «estática» en la fuente)
    if (f.forma === 'pulso') { const t0 = 4 * f.ancho, u = (t - t0) / f.ancho; return -f.amplitud * 2 * u * Math.exp(-u * u) * 1.1658; }
    // senoide que arranca suave (rampa de 2 períodos) para no excitar un frente brusco
    const rampa = Math.min(1, (f.frec * t) / 2);
    return f.amplitud * rampa * Math.sin(w * t + (f.fase ?? 0));
  }

  paso() {
    const { nx, ny, S, Ezx, Ezy, Hx, Hy, epsr, sigma, pec, sx, sy, sxH, syH } = this;
    // ── H (con la pérdida magnética de la PML: σ* = σ, porque μ₀/ε₀ = 1) ──
    for (let j = 0; j < ny - 1; j++) {
      const dy = syH[j] * S / 2, ay = (1 - dy) / (1 + dy), by = S / (1 + dy);
      for (let i = 0; i < nx - 1; i++) {
        const k = j * nx + i, ez = Ezx[k] + Ezy[k];
        const dx = sxH[i] * S / 2, ax = (1 - dx) / (1 + dx), bx = S / (1 + dx);
        Hx[k] = ay * Hx[k] - by * (Ezx[k + nx] + Ezy[k + nx] - ez);
        Hy[k] = ax * Hy[k] + bx * (Ezx[k + 1] + Ezy[k + 1] - ez);
      }
    }
    // ── E dividido (Ezx, Ezy) ──
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const k = j * nx + i;
        if (pec[k]) { Ezx[k] = 0; Ezy[k] = 0; continue; }
        const e = epsr[k];
        const gx = ((sigma[k] + sx[i]) * S) / (2 * e), gy = ((sigma[k] + sy[j]) * S) / (2 * e);
        Ezx[k] = ((1 - gx) / (1 + gx)) * Ezx[k] + ((S / e) / (1 + gx)) * (Hy[k] - Hy[k - 1]);
        Ezy[k] = ((1 - gy) / (1 + gy)) * Ezy[k] - ((S / e) / (1 + gy)) * (Hx[k] - Hx[k - nx]);
      }
    }
    this.t += S; this.pasos++;
    // ── fuentes «blandas»: se suman al campo (no lo imponen), así las ondas que vuelven las atraviesan ──
    // (una línea de fuentes, que lanza una onda plana en ±x, se suma solo a Ezx)
    for (const f of this.fuentes) {
      const v = FDTD2D.valorFuente(f, this.t) * S;
      const ax = f.soloX ? 1 : 0.5, ay = f.soloX ? 0 : 0.5;
      for (const [i, j] of f.celdas) { const k = j * nx + i; Ezx[k] += ax * v; Ezy[k] += ay * v; }
    }
  }

  /** Energía electromagnética en una región (para medir reflexiones): Σ ½(εEz² + Hx² + Hy²). */
  energia(i0 = 0, i1 = this.nx, j0 = 0, j1 = this.ny) {
    let u = 0;
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const k = j * this.nx + i, ez = this.Ezx[k] + this.Ezy[k];
      u += 0.5 * (this.epsr[k] * ez * ez + this.Hx[k] ** 2 + this.Hy[k] ** 2);
    }
    return u;
  }
}

// ───────────── Fuentes y materiales de uso común ─────────────

/** Fuente puntual en la celda (i, j). */
export const fuentePuntual = (i, j, { frec = 1 / 20, amplitud = 1, fase = 0, forma = 'seno', ancho = 12 } = {}) =>
  ({ celdas: [[i, j]], frec, amplitud, fase, forma, ancho });

/** Línea de fuentes en la columna i (onda plana que viaja en ±x), de j0 a j1. */
export const fuenteLinea = (i, j0, j1, op = {}) => {
  const f = fuentePuntual(0, 0, op);
  f.celdas = []; f.soloX = true; f.linea = [i, j0, j1];   // la GPU la recibe como línea
  for (let j = j0; j <= j1; j++) f.celdas.push([i, j]);
  return f;
};
