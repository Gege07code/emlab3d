// Líneas de transmisión (Práctica 2, Ej. 5). Todo en SI: parámetros por metro, ω en rad/s.
//  · parametrosLinea: γ = √(ZY) = α + jβ, Z_C = √(Z/Y), v = ω/β, λ = 2π/β.
//  · solucionLinea: régimen senoidal con generador ideal en x = 0 y carga Z_L en x = ℓ.
//  · escaleraPi: la misma línea como N secciones π concentradas (verificación independiente).
//  · Telegrafista: integración en el tiempo de v(x,t) e i(x,t) (diferencias finitas, salto de rana).

// ── Números complejos como [re, im] ─────────────────────
export const C = {
  de: (re, im = 0) => [re, im],
  suma: (a, b) => [a[0] + b[0], a[1] + b[1]],
  resta: (a, b) => [a[0] - b[0], a[1] - b[1]],
  mul: (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]],
  div: (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; },
  esc: (a, k) => [a[0] * k, a[1] * k],
  abs: (a) => Math.hypot(a[0], a[1]),
  arg: (a) => Math.atan2(a[1], a[0]),
  /** Raíz cuadrada principal (parte real ≥ 0). */
  raiz: (a) => { const m = Math.sqrt(Math.hypot(a[0], a[1])), t = Math.atan2(a[1], a[0]) / 2; return [m * Math.cos(t), m * Math.sin(t)]; },
  exp: (a) => { const e = Math.exp(a[0]); return [e * Math.cos(a[1]), e * Math.sin(a[1])]; },
  cosh: (a) => [Math.cosh(a[0]) * Math.cos(a[1]), Math.sinh(a[0]) * Math.sin(a[1])],
  sinh: (a) => [Math.sinh(a[0]) * Math.cos(a[1]), Math.cosh(a[0]) * Math.sin(a[1])],
};

/**
 * Parámetros de propagación de una línea con R [Ω/m], L [H/m], G [S/m], C [F/m] a la frecuencia f [Hz].
 */
export function parametrosLinea({ R = 0, L, G = 0, C: Cap, f }) {
  const w = 2 * Math.PI * f;
  const Z = [R, w * L], Y = [G, w * Cap];
  let gamma = C.raiz(C.mul(Z, Y));
  if (gamma[1] < 0) gamma = C.esc(gamma, -1);          // β > 0 (onda que avanza hacia +x)
  let Zc = C.raiz(C.div(Z, Y));
  if (Zc[0] < 0) Zc = C.esc(Zc, -1);
  const [alfa, beta] = gamma;
  return { w, Z, Y, gamma, alfa, beta, Zc, v: w / beta, lambda: (2 * Math.PI) / beta };
}

/**
 * Régimen senoidal de una línea de longitud ℓ [m] alimentada por una fuente ideal Vs (fasor, V)
 * en x = 0 y cargada con ZL [Ω] (número, fasor [re, im], Infinity = abierta, 0 = cortocircuito).
 * Devuelve V(x), I(x) (fasores), el coeficiente de reflexión en la carga, la ROE y Z de entrada.
 */
export function solucionLinea(par, largo, ZL, Vs = [1, 0]) {
  const { gamma, Zc } = par;
  let Gam;
  if (ZL === Infinity) Gam = [1, 0];
  else {
    const z = typeof ZL === 'number' ? [ZL, 0] : ZL;
    Gam = C.div(C.resta(z, Zc), C.suma(z, Zc));
  }
  // d = distancia desde la carga: V(d) = V⁺ e^{γd} (1 + Γ e^{−2γd})
  const Vd = (d, Vp) => C.mul(C.mul(Vp, C.exp(C.esc(gamma, d))), C.suma([1, 0], C.mul(Gam, C.exp(C.esc(gamma, -2 * d)))));
  const Id = (d, Vp) => C.div(C.mul(C.mul(Vp, C.exp(C.esc(gamma, d))), C.resta([1, 0], C.mul(Gam, C.exp(C.esc(gamma, -2 * d))))), Zc);
  const Vp = C.div(Vs, Vd(largo, [1, 0]));             // V⁺ tal que V(x = 0) = Vs
  const V = (x) => Vd(largo - x, Vp);
  const I = (x) => Id(largo - x, Vp);
  const mG = C.abs(Gam);
  const Is = I(0);
  return {
    Gam, V, I, Vp,
    roe: mG >= 1 - 1e-12 ? Infinity : (1 + mG) / (1 - mG),
    Vr: V(largo), Ir: I(largo), Is,
    Zin: C.abs(Is) < 1e-300 ? [Infinity, 0] : C.div(Vs, Is),
  };
}

/** Parámetros ABCD de la línea distribuida: A = D = cosh γℓ, B = Z_C senh γℓ, C = senh γℓ / Z_C. */
export function abcdLinea(par, largo) {
  const gl = C.esc(par.gamma, largo);
  const ch = C.cosh(gl), sh = C.sinh(gl);
  return { A: ch, B: C.mul(par.Zc, sh), C: C.div(sh, par.Zc), D: ch };
}

/**
 * La misma línea representada por N secciones π concentradas (Z·Δ en serie, Y·Δ/2 en cada
 * extremo). Se encadenan las matrices ABCD. Es un modelo de circuito, independiente de la
 * solución con cosh y senh, y converge a ella como 1/N².
 */
export function escaleraPi(par, largo, N = 200) {
  const d = largo / N;
  const Zs = C.esc(par.Z, d), Yp = C.esc(par.Y, d / 2);
  // una sección π: [1 + Zs·Yp, Zs; Yp(2 + Zs·Yp), 1 + Zs·Yp]
  const zy = C.mul(Zs, Yp);
  const a = C.suma([1, 0], zy), b = Zs, c = C.mul(Yp, C.suma([2, 0], zy));
  let M = { A: [1, 0], B: [0, 0], C: [0, 0], D: [1, 0] };
  for (let k = 0; k < N; k++) {
    M = {
      A: C.suma(C.mul(M.A, a), C.mul(M.B, c)), B: C.suma(C.mul(M.A, b), C.mul(M.B, a)),
      C: C.suma(C.mul(M.C, a), C.mul(M.D, c)), D: C.suma(C.mul(M.C, b), C.mul(M.D, a)),
    };
  }
  return M;
}

/** Tensión en la carga a partir de una matriz ABCD: Vs = A·Vr + B·Ir con Ir = Vr/ZL. */
export function tensionCarga(M, ZL, Vs = [1, 0]) {
  if (ZL === Infinity) return C.div(Vs, M.A);
  if (ZL === 0) return [0, 0];
  const z = typeof ZL === 'number' ? [ZL, 0] : ZL;
  return C.div(Vs, C.suma(M.A, C.div(M.B, z)));
}

/**
 * Ecuaciones del telegrafista en el dominio del tiempo:
 *   ∂v/∂x = −R i − L ∂i/∂t,   ∂i/∂x = −G v − C ∂v/∂t
 * Diferencias finitas con malla escalonada (v en los nodos, i entre nodos) y salto de rana.
 * En x = 0 hay un generador vg(t) con resistencia interna Rg; en x = ℓ una carga RL
 * (Infinity = abierta, 0 = cortocircuito).
 */
export class Telegrafista {
  constructor({ R = 0, L, G = 0, C: Cap, largo, N = 600, Rg, RL, courant = 0.9 }) {
    Object.assign(this, { R, L, G, Cap, largo, N, Rg, RL });
    this.dx = largo / N;
    this.v = 1 / Math.sqrt(L * Cap);
    this.dt = (courant * this.dx) / this.v;
    this.V = new Float64Array(N + 1);
    this.I = new Float64Array(N);
    this.t = 0;
  }

  /** Avanza un paso dt con la tensión de generador vg (función del tiempo). */
  paso(vg) {
    const { N, dx, dt, L, Cap, R, G, V, I } = this;
    // corrientes (entre nodos), con la pérdida R tratada de forma semimplícita
    const kr = (R * dt) / (2 * L);
    for (let k = 0; k < N; k++) I[k] = ((1 - kr) * I[k] - (dt / (L * dx)) * (V[k + 1] - V[k])) / (1 + kr);
    // tensiones interiores
    const kg = (G * dt) / (2 * Cap);
    for (let k = 1; k < N; k++) V[k] = ((1 - kg) * V[k] - (dt / (Cap * dx)) * (I[k] - I[k - 1])) / (1 + kg);
    // extremo del generador: (C·dx/2) dV0/dt = (vg − V0)/Rg − I0
    const c0 = (Cap * dx) / 2;
    const a0 = dt / (c0 * this.Rg);
    V[0] = (V[0] * (1 - a0 / 2) + (dt / c0) * (vg(this.t + dt / 2) / this.Rg - I[0])) / (1 + a0 / 2);
    // extremo de la carga
    if (this.RL === 0) V[N] = 0;
    else if (this.RL === Infinity) V[N] += (dt / c0) * I[N - 1];
    else {
      const aN = dt / (c0 * this.RL);
      V[N] = (V[N] * (1 - aN / 2) + (dt / c0) * I[N - 1]) / (1 + aN / 2);
    }
    this.t += dt;
  }
}
