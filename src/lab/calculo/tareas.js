// Tareas de cálculo pesado del laboratorio. Son funciones puras (sin DOM ni Three.js): las ejecuta
// el Web Worker (trabajador.js) y, si el navegador no permite Workers, el hilo principal (cliente.js).
// También se prueban con Node. Todo en SI.

import { campoFuentes, potencialFuentes, cargaFuente, basePerpendicular, discretizar } from '../../fisica/cargas3d.js';
import { leyDeGaussAdaptativa, gaussLegendre, flujoAdaptativo } from '../../fisica/leyes.js';
import { conductorDe, campoCircuitos, leyDeAmpere } from '../../fisica/corrientes3d.js';
import { trazarLinea, puntosFibonacci } from '../../fisica/integradores.js';

/** Distancia de un punto a una fuente (a su punto, a su segmento o a su alambre). */
export function distanciaFuente(f, x, y, z) {
  if (f.tipo === 'puntual') return Math.hypot(x - f.p[0], y - f.p[1], z - f.p[2]);
  if (f.tipo === 'segmento') {
    const d = [f.b[0] - f.a[0], f.b[1] - f.a[1], f.b[2] - f.a[2]];
    const w = [x - f.a[0], y - f.a[1], z - f.a[2]];
    const L2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
    const t = Math.max(0, Math.min(1, (w[0] * d[0] + w[1] * d[1] + w[2] * d[2]) / L2));
    return Math.hypot(w[0] - t * d[0], w[1] - t * d[1], w[2] - t * d[2]);
  }
  if (f.tipo === 'anillo') {
    const nn = Math.hypot(f.n[0], f.n[1], f.n[2]);
    const w = [x - f.c[0], y - f.c[1], z - f.c[2]];
    const h = (w[0] * f.n[0] + w[1] * f.n[1] + w[2] * f.n[2]) / nn;
    const rho = Math.sqrt(Math.max(0, w[0] * w[0] + w[1] * w[1] + w[2] * w[2] - h * h));
    return Math.hypot(rho - f.R, h);
  }
  if (f.tipo === 'disco' || f.tipo === 'cilindro') {
    const nn = Math.hypot(f.n[0], f.n[1], f.n[2]);
    const w = [x - f.c[0], y - f.c[1], z - f.c[2]];
    const h = (w[0] * f.n[0] + w[1] * f.n[1] + w[2] * f.n[2]) / nn;
    const rho = Math.sqrt(Math.max(0, w[0] * w[0] + w[1] * w[1] + w[2] * w[2] - h * h));
    if (f.tipo === 'disco') return rho <= f.R ? Math.abs(h) : Math.hypot(rho - f.R, h);
    const dz = Math.max(Math.abs(h) - f.L / 2, 0);
    return dz === 0 ? Math.abs(rho - f.R) : Math.hypot(dz, Math.max(0, rho - f.R));
  }
  if (f.tipo === 'plano') {
    const { n: e, u, v } = basePerpendicular(f.n);
    const w = [x - f.c[0], y - f.c[1], z - f.c[2]];
    const s = w[0] * u[0] + w[1] * u[1] + w[2] * u[2], t = w[0] * v[0] + w[1] * v[1] + w[2] * v[2], h = w[0] * e[0] + w[1] * e[1] + w[2] * e[2];
    return Math.hypot(Math.max(Math.abs(s) - f.a / 2, 0), Math.max(Math.abs(t) - f.b / 2, 0), h);
  }
  if (f.tipo === 'esfera') {
    const d = Math.hypot(x - f.c[0], y - f.c[1], z - f.c[2]);
    return f.volumen ? Math.max(0, d - f.R) : Math.abs(d - f.R);
  }
  return Infinity;
}

const ANGULO_AUREO = Math.PI * (3 - Math.sqrt(5));

/** Puntos de partida de las líneas de una fuente: n puntos a distancia r0 de la carga. */
function semillas(f, n, r0) {
  const out = [];
  if (f.tipo === 'puntual') {
    for (const d of puntosFibonacci(n)) out.push([f.p[0] + r0 * d[0], f.p[1] + r0 * d[1], f.p[2] + r0 * d[2]]);
  } else if (f.tipo === 'segmento') {
    const base = basePerpendicular([f.b[0] - f.a[0], f.b[1] - f.a[1], f.b[2] - f.a[2]]);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, ang = i * ANGULO_AUREO;
      const c = Math.cos(ang) * r0, s = Math.sin(ang) * r0;
      out.push([0, 1, 2].map((k) => f.a[k] + t * (f.b[k] - f.a[k]) + c * base.u[k] + s * base.v[k]));
    }
  } else if (f.tipo === 'anillo') {
    const { n: e, u, v } = basePerpendicular(f.n);
    for (let i = 0; i < n; i++) {
      const fi = (2 * Math.PI * (i + 0.5)) / n, ang = i * ANGULO_AUREO;
      const radial = [0, 1, 2].map((k) => Math.cos(fi) * u[k] + Math.sin(fi) * v[k]);
      out.push([0, 1, 2].map((k) => f.c[k] + f.R * radial[k] + r0 * (Math.cos(ang) * radial[k] + Math.sin(ang) * e[k])));
    }
  } else {
    // superficies y volúmenes: puntos repartidos según la carga, desplazados r0 hacia afuera
    // (en los discos y planos, alternando las dos caras)
    const pts = discretizar(f.tipo === 'esfera' ? { ...f, volumen: false } : f, n).map((x) => x.p);
    const paso = Math.max(1, Math.floor(pts.length / n));
    const e = f.n ? basePerpendicular(f.n).n : null;
    for (let i = 0, k = 0; i < pts.length && out.length < n; i += paso, k++) {
      const p = pts[i];
      let d;
      if (f.tipo === 'disco' || f.tipo === 'plano') d = e.map((x) => (k % 2 ? -x : x));
      else if (f.tipo === 'esfera') { d = [0, 1, 2].map((j) => p[j] - f.c[j]); }
      else {   // cilindro: dirección radial desde el eje
        const w = [0, 1, 2].map((j) => p[j] - f.c[j]);
        const h = w[0] * e[0] + w[1] * e[1] + w[2] * e[2];
        d = [0, 1, 2].map((j) => w[j] - h * e[j]);
      }
      const m = Math.hypot(d[0], d[1], d[2]) || 1;
      out.push([0, 1, 2].map((j) => p[j] + (r0 * d[j]) / m));
    }
  }
  return out;
}

/**
 * Líneas de campo de E. Regla de Faraday: el número de líneas que sale de (o llega a) cada fuente
 * es proporcional a su carga. Las líneas salen de las fuentes positivas; desde las negativas se
 * trazan hacia atrás y se descartan las que terminan en una positiva (ya están dibujadas).
 * Devuelve { puntos, magnitudes, cortes } empaquetado en arreglos tipados para transferirlo sin
 * copiar (la línea i va del punto cortes[i] al punto cortes[i+1] − 1).
 */
export function lineasDeCampo(fuentes, op = {}) {
  const { limite = 0.3, paso = 0.0015, maxPasos = 900, lineasPorNC = 6, maxLineas = 200, r0 = 0.003 } = op;
  const campo = (x, y, z, o) => campoFuentes(fuentes, x, y, z, o);
  const cargas = fuentes.map(cargaFuente);
  const total = cargas.reduce((s, q) => s + Math.abs(q), 0) / 1e-9;
  const escala = total * lineasPorNC > maxLineas ? maxLineas / (total * lineasPorNC) : 1;
  const rStop = r0 * 0.8;
  const lineas = [];
  fuentes.forEach((f, i) => {
    const q = cargas[i];
    if (!q) return;
    const n = Math.max(3, Math.round((Math.abs(q) / 1e-9) * lineasPorNC * escala));
    const sentido = Math.sign(q);
    for (const s0 of semillas(f, n, r0)) {
      let pasos = 0, sumidero = -1;
      const detener = (x, y, z) => {
        pasos++;
        for (let j = 0; j < fuentes.length; j++) {
          if (j === i && pasos < 8) continue;
          if (distanciaFuente(fuentes[j], x, y, z) < rStop) { sumidero = j; return true; }
        }
        return false;
      };
      const l = trazarLinea(campo, s0, sentido, { paso, maxPasos, limite, detener });
      if (sentido < 0 && sumidero >= 0 && cargas[sumidero] > 0) continue;   // ya la dibujó la positiva
      if (l.puntos.length < 9) continue;
      lineas.push(l);
    }
  });
  let np = 0;
  for (const l of lineas) np += l.puntos.length / 3;
  const puntos = new Float32Array(np * 3), magnitudes = new Float32Array(np), cortes = new Int32Array(lineas.length + 1);
  let k = 0;
  lineas.forEach((l, i) => {
    cortes[i] = k;
    puntos.set(l.puntos, k * 3);
    magnitudes.set(l.magnitudes.slice(0, l.puntos.length / 3), k);
    k += l.puntos.length / 3;
  });
  cortes[lineas.length] = k;
  return { puntos, magnitudes, cortes };
}

/** Ley de Gauss en vivo para una superficie del documento. */
export function gauss(fuentes, sup, circuitos = []) {
  const r = leyDeGaussAdaptativa((x, y, z, o) => campoFuentes(fuentes, x, y, z, o), fuentes, sup);
  if (circuitos.length) {
    // ley de Gauss del magnetismo: ∯B·dA = 0. Se compara con ∯|B·n| dA (cuánto flujo entra y sale).
    const cond = conductorDe(circuitos);
    const campoB = (x, y, z, o) => campoCircuitos(cond, x, y, z, o);
    const total = flujoAdaptativo(campoB, sup, { escala: 1e-12, tolRel: 1, maxEvals: 4000, absoluto: true });
    const neto = flujoAdaptativo(campoB, sup, { escala: Math.max(total.flujo, 1e-30), tolRel: 1e-6, maxEvals: 30000 });
    r.flujoB = neto.flujo; r.flujoBabs = total.flujo;
  }
  return r;
}

/** Punto de entrada común (Worker o hilo principal). */
export function ejecutarTarea(tarea, datos) {
  if (tarea === 'lineas') return lineasDeCampo(datos.fuentes, datos.opciones);
  if (tarea === 'gauss') return datos.superficies.map((s) => ({ id: s.id, ...gauss(datos.fuentes, s.sup, datos.circuitos ?? []) }));
  if (tarea === 'medir') return medir(datos.fuentes, datos);
  if (tarea === 'lineasB') return lineasDeB(datos.circuitos, datos.opciones);
  if (tarea === 'mapa') return mapaCorte(datos.fuentes, datos);
  if (tarea === 'mapas') return datos.cortes.map((c) => ({ id: c.id, ...mapaCorte(datos.fuentes, { ...c, circuitos: datos.circuitos ?? [] }) }));
  if (tarea === 'equipotenciales') return equipotenciales(datos.fuentes, datos);
  throw new Error(`Tarea desconocida: ${tarea}`);
}

/** Arreglos que se pueden transferir al hilo principal sin copiarlos. */
export function transferibles(resultado) {
  if (resultado && resultado.puntos instanceof Float32Array) return [resultado.puntos.buffer, resultado.magnitudes.buffer, resultado.cortes.buffer];
  if (resultado && resultado.valores instanceof Float32Array) return [resultado.valores.buffer];
  if (resultado && resultado.posiciones instanceof Float32Array) return [resultado.posiciones.buffer, resultado.cortes.buffer];
  return [];
}

// ───────────── A1b: mapa de un plano de corte ─────────────

/**
 * Valores de V o |E| en una rejilla res × res sobre un plano (centro c, ejes eu y ev, lado tam).
 * La rejilla se recorre fila por fila (v) y columna por columna (u), igual que la textura del mapa.
 */
export function mapaCorte(fuentes, { c, eu, ev, tam, res, magnitud, circuitos = [] }) {
  const valores = new Float32Array(res * res);
  const E = [0, 0, 0];
  const cond = magnitud === 'B' ? conductorDe(circuitos) : null;
  for (let j = 0; j < res; j++) {
    const sv = (j / (res - 1) - 0.5) * tam;
    for (let i = 0; i < res; i++) {
      const su = (i / (res - 1) - 0.5) * tam;
      const x = c[0] + su * eu[0] + sv * ev[0], y = c[1] + su * eu[1] + sv * ev[1], z = c[2] + su * eu[2] + sv * ev[2];
      if (magnitud === 'B') { campoCircuitos(cond, x, y, z, E); valores[j * res + i] = Math.hypot(E[0], E[1], E[2]); }
      else if (magnitud === 'V') valores[j * res + i] = potencialFuentes(fuentes, x, y, z, 0.002);
      else { campoFuentes(fuentes, x, y, z, E, 0.002); valores[j * res + i] = Math.hypot(E[0], E[1], E[2]); }
    }
  }
  return { valores };
}

// ───────────── A1b: superficies equipotenciales 3D (marching tetrahedra) ─────────────
// Cada cubo de la rejilla se divide en 6 tetraedros que comparten la diagonal 0–6. En cada
// tetraedro, la superficie V = nivel es un triángulo (1 o 3 vértices por encima) o un
// cuadrilátero (2 por encima). No necesita tablas grandes y no deja agujeros entre celdas.

const ESQ = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
const TETRA = [[0, 5, 1, 6], [0, 1, 2, 6], [0, 2, 3, 6], [0, 3, 7, 6], [0, 7, 4, 6], [0, 4, 5, 6]];

export function equipotenciales(fuentes, { centro, semilado, n = 40, niveles = null }) {
  const N = n, h = (2 * semilado) / (N - 1);
  const V = new Float32Array(N * N * N);
  const idx = (i, j, k) => (k * N + j) * N + i;
  for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    V[idx(i, j, k)] = potencialFuentes(fuentes, centro[0] - semilado + i * h, centro[1] - semilado + j * h, centro[2] - semilado + k * h, 0.002);
  }
  // niveles: fracciones de un potencial de referencia (percentil 97 de |V|), con los dos signos
  if (!niveles) {
    const abs = Array.from(V, Math.abs).sort((a, b) => a - b);
    const ref = abs[Math.floor(abs.length * 0.97)] || 1;
    const fr = [0.06, 0.14, 0.3, 0.6];
    const hayPos = V.some((v) => v > ref * 0.06), hayNeg = V.some((v) => v < -ref * 0.06);
    niveles = [...(hayNeg ? fr.map((f) => -f * ref).reverse() : []), ...(hayPos ? fr.map((f) => f * ref) : [])];
  }
  const tris = niveles.map(() => []);
  const P = new Float32Array(8 * 3), val = new Float32Array(8);
  const corte = (salida, a, b, nivel) => {
    const t = (nivel - val[a]) / (val[b] - val[a]);
    salida.push(P[a * 3] + t * (P[b * 3] - P[a * 3]), P[a * 3 + 1] + t * (P[b * 3 + 1] - P[a * 3 + 1]), P[a * 3 + 2] + t * (P[b * 3 + 2] - P[a * 3 + 2]));
  };
  for (let k = 0; k < N - 1; k++) for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
    let vmin = Infinity, vmax = -Infinity;
    for (let e = 0; e < 8; e++) {
      const [a, b, c] = ESQ[e];
      val[e] = V[idx(i + a, j + b, k + c)];
      P[e * 3] = centro[0] - semilado + (i + a) * h; P[e * 3 + 1] = centro[1] - semilado + (j + b) * h; P[e * 3 + 2] = centro[2] - semilado + (k + c) * h;
      if (val[e] < vmin) vmin = val[e]; if (val[e] > vmax) vmax = val[e];
    }
    niveles.forEach((nivel, l) => {
      if (nivel < vmin || nivel > vmax) return;
      const s = tris[l];
      for (const t of TETRA) {
        const arriba = t.filter((e) => val[e] > nivel), abajo = t.filter((e) => val[e] <= nivel);
        if (arriba.length === 0 || arriba.length === 4) continue;
        if (arriba.length === 1 || arriba.length === 3) {
          const [solo] = arriba.length === 1 ? arriba : abajo, otros = arriba.length === 1 ? abajo : arriba;
          for (const o of otros) corte(s, solo, o, nivel);
        } else {
          const [a, b] = arriba, [c, d] = abajo;
          corte(s, a, c, nivel); corte(s, a, d, nivel); corte(s, b, d, nivel);
          corte(s, a, c, nivel); corte(s, b, d, nivel); corte(s, b, c, nivel);
        }
      }
    });
  }
  let total = 0;
  for (const t of tris) total += t.length;
  const posiciones = new Float32Array(total), cortes = new Int32Array(niveles.length + 1);
  let k = 0;
  tris.forEach((t, l) => { cortes[l] = k / 3; posiciones.set(t, k); k += t.length; });
  cortes[niveles.length] = k / 3;
  return { posiciones, cortes, niveles: Float64Array.from(niveles) };
}

// ───────────── Mediciones (sondas, voltímetros y E·n sobre las superficies gaussianas) ─────────────

/**
 * Sondas: E, V y la verificación |−∇V| (diferencias centradas del potencial).
 * Voltímetros: V_AB = V(A) − V(B) y, por otro camino, −∫_B^A E·dl con Gauss–Legendre de 200 nodos.
 * Superficies: E·n en cada vértice de su malla (para colorearla).
 */
export function medir(fuentes, { sondas = [], voltimetros = [], superficies = [], circuitos = [], brujulas = [], lazos = [] }) {
  const E = [0, 0, 0];
  const cond = conductorDe(circuitos), Bv = [0, 0, 0];
  const resSondas = sondas.map(({ id, p }) => {
    const [x, y, z] = p;
    campoFuentes(fuentes, x, y, z, E);
    const V = potencialFuentes(fuentes, x, y, z);
    const h = 1e-5;
    const g = [0, 1, 2].map((k) => {
      const a = [x, y, z], b = [x, y, z];
      a[k] += h; b[k] -= h;
      return -(potencialFuentes(fuentes, ...a) - potencialFuentes(fuentes, ...b)) / (2 * h);
    });
    campoCircuitos(cond, x, y, z, Bv);
    return { id, E: [...E], mag: Math.hypot(...E), V, gradMag: Math.hypot(...g), B: [...Bv], magB: Math.hypot(...Bv) };
  });
  const { x: gx, w: gw } = gaussLegendre(200);
  const resVolt = voltimetros.map(({ id, a, b }) => {
    const Vab = potencialFuentes(fuentes, ...a) - potencialFuentes(fuentes, ...b);
    const dl = [0, 1, 2].map((k) => a[k] - b[k]);
    let integral = 0;
    for (let i = 0; i < gx.length; i++) {
      const t = (gx[i] + 1) / 2;
      campoFuentes(fuentes, b[0] + t * dl[0], b[1] + t * dl[1], b[2] + t * dl[2], E);
      integral += (gw[i] / 2) * (E[0] * dl[0] + E[1] * dl[1] + E[2] * dl[2]);
    }
    return { id, Vab, VabInt: -integral, largo: Math.hypot(...dl) };
  });
  const resSup = superficies.map(({ id, pos, nor }) => {
    const valores = new Float32Array(pos.length / 3);
    for (let i = 0; i < valores.length; i++) {
      campoFuentes(fuentes, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], E, 0.002);
      valores[i] = E[0] * nor[i * 3] + E[1] * nor[i * 3 + 1] + E[2] * nor[i * 3 + 2];
    }
    return { id, valores };
  });
  const resBrujulas = brujulas.map(({ id, puntos }) => ({ id, B: campoEnPuntos(cond, puntos) }));
  const resLazos = lazos.map(({ id, lazo }) => ({ id, ...leyDeAmpere(circuitos, lazo, cond) }));
  return { sondas: resSondas, voltimetros: resVolt, superficies: resSup, brujulas: resBrujulas, lazos: resLazos };
}

// ───────────── A2: campo magnético de los circuitos ─────────────

/** Semillas de las líneas de B de un circuito: puntos que las líneas atraviesan (dentro de espiras, alrededor de hilos). */
function semillasB(f, n) {
  const out = [];
  const fr = (k) => -0.85 + (1.7 * (k + 0.5)) / n;          // fracciones simétricas en (−0,85; 0,85)
  if (f.tipo === 'hilo') {
    const d = [f.b[0] - f.a[0], f.b[1] - f.a[1], f.b[2] - f.a[2]];
    const { u } = basePerpendicular(d);
    const radios = [0.006, 0.012, 0.02, 0.03, 0.045, 0.065, 0.09, 0.12].slice(0, Math.max(3, n));
    for (const [i, t] of [0.5, 0.3, 0.7].entries()) {
      for (const r of radios) {
        if (i > 0 && r > 0.03) continue;
        out.push([0, 1, 2].map((k) => f.a[k] + t * d[k] - r * u[k]));
      }
    }
    return out;
  }
  if (f.tipo === 'espira' || f.tipo === 'espiraRect' || f.tipo === 'solenoide' || f.tipo === 'iman') {
    const { u, v } = basePerpendicular(f.n);
    const R = f.tipo === 'espiraRect' ? f.a / 2 : f.R;
    const R2 = f.tipo === 'espiraRect' ? f.b / 2 : f.R;
    for (let k = 0; k < n; k++) out.push([0, 1, 2].map((j) => f.c[j] + fr(k) * R * u[j]));
    if (f.tipo !== 'espira' && f.tipo !== 'espiraRect') for (let k = 0; k < Math.ceil(n / 2); k++) out.push([0, 1, 2].map((j) => f.c[j] + fr(k * 2) * R2 * v[j]));
    return out;
  }
  if (f.tipo === 'bobina') {
    const c = [0, 1, 2].map((k) => f.puntos.reduce((s, p) => s + p[k], 0) / f.puntos.length);
    out.push(c);
    const paso = Math.max(1, Math.floor(f.puntos.length / n));
    for (let i = 0; i < f.puntos.length && out.length < n + 1; i += paso) out.push([0, 1, 2].map((k) => c[k] + 0.6 * (f.puntos[i][k] - c[k])));
    return out;
  }
  return out;
}

/**
 * Líneas de B. Las líneas de B no empiezan ni terminan (∇·B = 0): se trazan hacia adelante hasta
 * que se cierran o salen de la caja, y si no se cerraron también hacia atrás.
 */
export function lineasDeB(circuitos, op = {}) {
  const { limite = 0.3, paso = 0.002, maxPasos = 900, porCircuito = 8 } = op;
  const cond = conductorDe(circuitos);
  const campo = (x, y, z, o) => campoCircuitos(cond, x, y, z, o);
  const lineas = [];
  for (const f of circuitos) {
    for (const s0 of semillasB(f, porCircuito)) {
      const ida = trazarLinea(campo, s0, 1, { paso, maxPasos, limite, cerrar: paso * 2 });
      if (ida.motivo === 'cerrada' || ida.motivo === 'nulo') { if (ida.puntos.length > 9) lineas.push(ida); continue; }
      const vuelta = trazarLinea(campo, s0, -1, { paso, maxPasos, limite });
      // une la vuelta (invertida) con la ida
      const nv = vuelta.puntos.length / 3, pts = [], mags = [];
      for (let i = nv - 1; i >= 1; i--) { pts.push(vuelta.puntos[i * 3], vuelta.puntos[i * 3 + 1], vuelta.puntos[i * 3 + 2]); mags.push(vuelta.magnitudes[i] ?? 0); }
      pts.push(...ida.puntos); mags.push(...ida.magnitudes.slice(0, ida.puntos.length / 3));
      if (pts.length > 9) lineas.push({ puntos: pts, magnitudes: mags });
    }
  }
  return empaquetar(lineas);
}

/** Empaqueta líneas en arreglos tipados transferibles (igual formato que lineasDeCampo). */
function empaquetar(lineas) {
  let np = 0;
  for (const l of lineas) np += l.puntos.length / 3;
  const puntos = new Float32Array(np * 3), magnitudes = new Float32Array(np), cortes = new Int32Array(lineas.length + 1);
  let k = 0;
  lineas.forEach((l, i) => {
    cortes[i] = k;
    puntos.set(l.puntos, k * 3);
    magnitudes.set(l.magnitudes.slice(0, l.puntos.length / 3), k);
    k += l.puntos.length / 3;
  });
  cortes[lineas.length] = k;
  return { puntos, magnitudes, cortes };
}

/** B en una lista de puntos (brújulas). */
function campoEnPuntos(cond, puntos) {
  const B = [0, 0, 0];
  return puntos.map((p) => { campoCircuitos(cond, p[0], p[1], p[2], B); return [B[0], B[1], B[2]]; });
}
