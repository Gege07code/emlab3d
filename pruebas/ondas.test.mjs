// Pruebas del resolvedor FDTD 2D (versión de referencia en CPU, la misma física que corre en la GPU):
// velocidad de propagación, absorción de la PML y reflexión en un conductor y en un dieléctrico.
// Uso: node pruebas/ondas.test.mjs

import { FDTD2D, fuenteLinea, fuentePuntual } from '../src/fisica/fdtd2d.js';

let fallas = 0;
function verificar(nombre, sim, teo, tolPct) {
  const e = (100 * Math.abs(sim - teo)) / Math.abs(teo);
  const ok = e <= tolPct;
  if (!ok) fallas++;
  console.log(`${ok ? '✓' : '✗'} ${nombre.padEnd(62)} sim=${sim.toExponential(5)}  ref=${teo.toExponential(5)}  error=${e.toExponential(2)} %`);
}

// Onda plana: línea de fuentes en la columna i0 (pulso), sondas a lo largo de x en la fila central.
function onda(conf = (_) => {}, { nx = 420, ny = 200, i0 = 80, pasos = 1300, sondas = [] } = {}) {
  const f = new FDTD2D({ nx, ny, S: 0.5, pml: 20 });
  conf(f);
  // la línea cubre toda la altura: dentro de la PML en y una onda plana (∂/∂y = 0) no se atenúa
  f.fuentes.push(fuenteLinea(i0, 1, ny - 2, { forma: 'pulso', ancho: 14, amplitud: 1 }));
  const reg = sondas.map(() => []);
  for (let n = 0; n < pasos; n++) { f.paso(); sondas.forEach((i, s) => reg[s].push([f.t, f.Ez(i, ny >> 1)])); }
  return { f, reg };
}
const extremo = (serie, t0, t1, signo = 1) => {
  let mejor = null;
  for (const [t, v] of serie) if (t >= t0 && t <= t1 && (!mejor || signo * v > signo * mejor[1])) mejor = [t, v];
  return mejor;
};

// ── 1) velocidad: el pico llega a cada sonda con c = 1 celda por unidad de tiempo ──
{
  const { reg } = onda(() => {}, { sondas: [130, 230], pasos: 700 });
  const a = extremo(reg[0], 0, 200), b = extremo(reg[1], 0, 300);
  verificar('Velocidad de la onda plana (pulso de ancho 10): c = 1', 100 / (b[0] - a[0]), 1, 0.5);
}
// ── 2) PML: un pulso de una fuente puntual sale del dominio sin volver ──
{
  const f = new FDTD2D({ nx: 160, ny: 160, S: 0.5, pml: 20 });
  f.fuentes.push(fuentePuntual(80, 80, { forma: 'pulso', ancho: 8 }));
  let max = 0;
  for (let n = 0; n < 1400; n++) { f.paso(); if (n % 20 === 0) max = Math.max(max, f.energia(20, 140, 20, 140)); }
  const resto = f.energia(20, 140, 20, 140);
  verificar('PML: energía que queda en la región interior < 0,1 % (1 + resto/máx)', 1 + resto / max, 1, 0.1);
}
// Amplitudes por ENERGÍA (∫Ez² dt): no las altera la dispersión numérica, que deforma los picos.
// El signo de Γ sale de la correlación entre el pulso reflejado y el incidente desplazado por el retardo.
const energiaVentana = (serie, t0, t1) => serie.reduce((s, [t, v]) => s + (t >= t0 && t < t1 ? v * v : 0), 0);
function correlacion(serie, retardo, t0, t1) {
  const m = new Map(serie.map(([t, v]) => [Math.round(t * 2), v]));
  let s = 0;
  for (const [t, v] of serie) if (t >= t0 && t < t1) s += v * (m.get(Math.round((t + retardo) * 2)) ?? 0);
  return s;
}
// ── 2b) PML con una onda plana a incidencia normal: la onda que vuelve de la capa es < 1 % ──
{
  const { reg } = onda(() => {}, { sondas: [200], pasos: 1300 });
  const Ei = energiaVentana(reg[0], 0, 250), Er = energiaVentana(reg[0], 250, 650);
  verificar('PML: |Γ| de la capa absorbente < 1 % (1 + |Γ|)', 1 + Math.sqrt(Er / Ei), 1, 1);
}
// ── 3) conductor perfecto: Γ = −1 ──
{
  const { reg } = onda((f) => { for (let j = 0; j < f.ny; j++) for (let i = 300; i < f.nx; i++) f.pec[j * f.nx + i] = 1; }, { sondas: [200], pasos: 1000 });
  const Ei = energiaVentana(reg[0], 0, 250), Er = energiaVentana(reg[0], 250, 500);
  const signo = Math.sign(correlacion(reg[0], 200, 0, 250));
  verificar('Conductor: Γ = −1 (√(energía reflejada / incidente), con signo)', signo * Math.sqrt(Er / Ei), -1, 0.5);
}
// ── 4) dieléctrico εr = 4 (n = 2): Γ = (1 − 2)/(1 + 2) = −1/3 y τ = 2/(1 + 2) = 2/3 ──
{
  // en la celda de la interfaz se usa el promedio (1 + 4)/2: así la frontera queda donde corresponde (2.º orden)
  const { reg } = onda((f) => { for (let j = 0; j < f.ny; j++) for (let i = 260; i < f.nx; i++) f.epsr[j * f.nx + i] = i === 260 ? 2.5 : 4; }, { sondas: [180, 300], pasos: 1100 });
  const Ei = energiaVentana(reg[0], 0, 200), Er = energiaVentana(reg[0], 200, 400), Et = energiaVentana(reg[1], 0, 600);
  const signo = Math.sign(correlacion(reg[0], 160, 0, 200));
  // tolerancia 1 %: dentro del dieléctrico λ tiene la mitad de celdas y la dispersión numérica cambia un poco la impedancia
  verificar('Dieléctrico n = 2: Γ = −1/3', signo * Math.sqrt(Er / Ei), -1 / 3, 1);
  // en el dieléctrico el pulso dura el doble... no: el tiempo de paso por una sonda es el mismo; solo cambia la amplitud
  verificar('Dieléctrico n = 2: τ = 2/3', Math.sqrt(Et / Ei), 2 / 3, 0.5);
  verificar('Conservación de la energía: R + T = Γ² + n·τ² = 1', Er / Ei + 2 * (Et / Ei), 1, 1);
  const pi = extremo(reg[0], 0, 200, 1), pt = extremo(reg[1], 0, 600, 1);
  verificar('Dieléctrico n = 2: tiempo de 180 a 300 = 80/c + 40/(c/2)', pt[0] - pi[0], 80 + 40 * 2, 1);
}

console.log(fallas ? `\n${fallas} prueba(s) fallaron` : '\nTodas las pruebas del FDTD pasaron');
process.exitCode = fallas ? 1 : 0;
