// Métodos numéricos usados por el simulador.
//  · RK4 (Runge–Kutta de 4º orden) para ecuaciones diferenciales ordinarias.
//  · Trazado de líneas de campo: dr/ds = F/|F| integrado con RK4.
//  · Integrador de Boris para partículas cargadas (fuerza de Lorentz): conserva exactamente
//    la energía en un campo magnético puro, por eso las órbitas no "se abren" con el tiempo.
//  · Verlet de velocidad para el movimiento de varias cargas que interactúan.

/** Un paso de RK4 para dy/dt = f(t, y), con y un arreglo de números. */
export function pasoRK4(f, t, y, h) {
  const n = y.length;
  const k1 = f(t, y);
  const y2 = new Array(n);
  for (let i = 0; i < n; i++) y2[i] = y[i] + (h / 2) * k1[i];
  const k2 = f(t + h / 2, y2);
  for (let i = 0; i < n; i++) y2[i] = y[i] + (h / 2) * k2[i];
  const k3 = f(t + h / 2, y2);
  for (let i = 0; i < n; i++) y2[i] = y[i] + h * k3[i];
  const k4 = f(t + h, y2);
  const out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = y[i] + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
  return out;
}

/**
 * Traza una línea de campo partiendo de p0 siguiendo la dirección del campo (sentido = +1)
 * o la contraria (sentido = −1).  `campo(x,y,z,out)` devuelve el vector de campo.
 * Opciones: paso h, máximo de pasos, límite (caja ±limite), detener(x,y,z) → true para cortar,
 * cerrar: distancia para considerar que la línea volvió al inicio (líneas de B).
 * Devuelve { puntos: number[], magnitudes: number[], motivo }.
 */
export function trazarLinea(campo, p0, sentido, op = {}) {
  const h = op.paso ?? 0.01;
  const maxPasos = op.maxPasos ?? 2000;
  const lim = op.limite ?? 1;
  const limZ = op.limiteZ ?? lim;
  const F = [0, 0, 0];
  const pts = [p0[0], p0[1], p0[2]];
  const mags = [];
  let x = p0[0], y = p0[1], z = p0[2];

  const dir = (px, py, pz, o) => {
    campo(px, py, pz, F);
    const m = Math.hypot(F[0], F[1], F[2]);
    if (m === 0 || !isFinite(m)) return 0;
    o[0] = (sentido * F[0]) / m; o[1] = (sentido * F[1]) / m; o[2] = (sentido * F[2]) / m;
    return m;
  };
  const k1 = [0, 0, 0], k2 = [0, 0, 0], k3 = [0, 0, 0], k4 = [0, 0, 0];
  let longitud = 0;
  let motivo = 'pasos';
  for (let i = 0; i < maxPasos; i++) {
    const m = dir(x, y, z, k1);
    if (m === 0) { motivo = 'nulo'; break; }
    mags.push(m);
    dir(x + (h / 2) * k1[0], y + (h / 2) * k1[1], z + (h / 2) * k1[2], k2);
    dir(x + (h / 2) * k2[0], y + (h / 2) * k2[1], z + (h / 2) * k2[2], k3);
    dir(x + h * k3[0], y + h * k3[1], z + h * k3[2], k4);
    x += (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
    y += (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
    z += (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
    pts.push(x, y, z);
    longitud += h;
    if (Math.abs(x) > lim || Math.abs(y) > lim || Math.abs(z) > limZ) { motivo = 'borde'; break; }
    if (op.detener && op.detener(x, y, z)) { motivo = 'sumidero'; break; }
    if (op.cerrar && longitud > op.cerrar * 4 &&
        Math.hypot(x - p0[0], y - p0[1], z - p0[2]) < op.cerrar) {
      pts.push(p0[0], p0[1], p0[2]);
      motivo = 'cerrada';
      break;
    }
  }
  mags.push(mags.length ? mags[mags.length - 1] : 0);
  return { puntos: pts, magnitudes: mags, motivo };
}

/**
 * Integrador de Boris (estándar en física de plasmas) para m dv/dt = q (E + v × B).
 * Modifica `p` = { x:[3], v:[3] } en el sitio.
 */
export function pasoBoris(p, qm, E, B, dt) {
  const h = 0.5 * qm * dt;
  // medio impulso eléctrico
  const vmx = p.v[0] + h * E[0], vmy = p.v[1] + h * E[1], vmz = p.v[2] + h * E[2];
  // rotación magnética
  const tx = h * B[0], ty = h * B[1], tz = h * B[2];
  const t2 = tx * tx + ty * ty + tz * tz;
  const sx = (2 * tx) / (1 + t2), sy = (2 * ty) / (1 + t2), sz = (2 * tz) / (1 + t2);
  const vpx = vmx + (vmy * tz - vmz * ty);
  const vpy = vmy + (vmz * tx - vmx * tz);
  const vpz = vmz + (vmx * ty - vmy * tx);
  const vqx = vmx + (vpy * sz - vpz * sy);
  const vqy = vmy + (vpz * sx - vpx * sz);
  const vqz = vmz + (vpx * sy - vpy * sx);
  // segundo medio impulso eléctrico
  p.v[0] = vqx + h * E[0]; p.v[1] = vqy + h * E[1]; p.v[2] = vqz + h * E[2];
  p.x[0] += p.v[0] * dt; p.x[1] += p.v[1] * dt; p.x[2] += p.v[2] * dt;
}

/**
 * Verlet de velocidad para N cuerpos. `aceleraciones(estado)` devuelve un arreglo [ax,ay,az,...].
 * estado = { x: Float64Array(3N), v: Float64Array(3N), a: Float64Array(3N) }.
 */
export function pasoVerlet(estado, aceleraciones, dt, fijos) {
  const { x, v, a } = estado;
  const n = x.length;
  for (let i = 0; i < n; i++) {
    if (fijos && fijos[(i / 3) | 0]) continue;
    v[i] += 0.5 * dt * a[i];
    x[i] += dt * v[i];
  }
  const aNueva = aceleraciones(estado);
  for (let i = 0; i < n; i++) {
    a[i] = aNueva[i];
    if (fijos && fijos[(i / 3) | 0]) { v[i] = 0; continue; }
    v[i] += 0.5 * dt * a[i];
  }
}

/** Distribución casi uniforme de n puntos sobre una esfera (espiral de Fibonacci). */
export function puntosFibonacci(n) {
  const out = [];
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const t = ga * i;
    out.push([r * Math.cos(t), r * Math.sin(t), y]);
  }
  return out;
}
