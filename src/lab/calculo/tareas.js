// Tareas de cálculo pesado del laboratorio. Son funciones puras (sin DOM ni Three.js): las ejecuta
// el Web Worker (trabajador.js) y, si el navegador no permite Workers, el hilo principal (cliente.js).
// También se prueban con Node. Todo en SI.

import { campoFuentes, cargaFuente, basePerpendicular } from '../../fisica/cargas3d.js';
import { leyDeGauss } from '../../fisica/leyes.js';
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
export function gauss(fuentes, sup, res = 64) {
  return leyDeGauss((x, y, z, o) => campoFuentes(fuentes, x, y, z, o), fuentes, sup, res);
}

/** Punto de entrada común (Worker o hilo principal). */
export function ejecutarTarea(tarea, datos) {
  if (tarea === 'lineas') return lineasDeCampo(datos.fuentes, datos.opciones);
  if (tarea === 'gauss') return datos.superficies.map((s) => ({ id: s.id, ...gauss(datos.fuentes, s.sup, datos.res) }));
  throw new Error(`Tarea desconocida: ${tarea}`);
}

/** Arreglos que se pueden transferir al hilo principal sin copiarlos. */
export function transferibles(resultado) {
  if (resultado && resultado.puntos instanceof Float32Array) return [resultado.puntos.buffer, resultado.magnitudes.buffer, resultado.cortes.buffer];
  return [];
}
