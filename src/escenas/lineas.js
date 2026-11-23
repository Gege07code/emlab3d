// Escena · Línea de transmisión trifásica (Práctica 2, Ej. 5).
// Una línea de 500 kV y 60 Hz de 300 km: constante de propagación, impedancia característica,
// velocidad, longitud de onda y longitud eléctrica. La onda de tensión viaja sobre la línea; la
// carga del extremo (adaptada, en vacío, en cortocircuito o resistiva) produce reflexión y onda
// estacionaria. Un pulso integrado con las ecuaciones del telegrafista mide la velocidad.
// Escala: la línea se dibuja con 60 unidades de largo («longitud comprimida»); torres no a escala.

import * as THREE from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { C, parametrosLinea, solucionLinea, escaleraPi, tensionCarga, Telegrafista } from '../fisica/lineas.js';
import { nuevoMaterialLinea } from '../visual/campos.js';
import { crearEtiqueta } from '../visual/objetos.js';
import { mapaDivergente, hexARgb, PALETA } from '../visual/colores.js';
import { marcasLineal } from '../nucleo/barracolor.js';
import { tex, texSI, fmt, fmtSI } from '../nucleo/formato.js';
import { tema } from '../nucleo/tema.js';

const KM = 1000;
const LVIS = 60, X0 = -LVIS / 2, X1 = LVIS / 2;      // la línea en unidades de escena
const NPTS = 241;                                    // puntos a lo largo de la línea
const Z_AMARRE = 6.2;                                // altura de amarre de los conductores
const FASES_Y = [-2.4, 0, 2.4];
const PANEL_Y = 6, PANEL_Z0 = 15, PANEL_A = 3.6;     // «osciloscopio» detrás de la línea
const P25 = { L: 0.97, C: 0.0115, R: 0, G: 0, f: 60, largo: 300, VLL: 500 }; // mH/km, µF/km, Ω/km, µS/km, Hz, km, kV
const CARGAS = { adaptada: 'Adaptada (Z = Z_C)', abierta: 'En vacío', corto: 'Cortocircuito', resistiva: 'Resistiva' };
const CARGAS_TXT = { adaptada: 'adaptada (Z_L = Z_C)', abierta: 'en vacío (abierta)', corto: 'en cortocircuito', resistiva: 'resistiva' };

/** Trazo grueso (polilínea) que se puede actualizar en cada cuadro. */
function crearTrazo(color, ancho = 2.5, { discontinuo = false, opacidad = 1 } = {}) {
  const mat = nuevoMaterialLinea({ color, linewidth: ancho, transparent: opacidad < 1, opacity: opacidad, dashed: discontinuo, dashSize: 0.6, gapSize: 0.4, worldUnits: false });
  let geo = new LineSegmentsGeometry();
  const obj = new LineSegments2(geo, mat);
  obj.frustumCulled = false;
  const seg = new Float32Array((NPTS - 1) * 6);
  return {
    obj,
    fijar(pts) {
      for (let i = 0; i < NPTS - 1; i++) seg.set([pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2], pts[i * 3 + 3], pts[i * 3 + 4], pts[i * 3 + 5]], i * 6);
      geo.dispose();
      geo = new LineSegmentsGeometry();
      geo.setPositions(seg);
      obj.geometry = geo;
      if (discontinuo) obj.computeLineDistances();
    },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

/** Torre de celosía estilizada (segmentos de línea), centrada en x. */
function crearTorre(x, material) {
  const p = [];
  const seg = (a, b) => p.push(...a, ...b);
  const niveles = [0, 2, 4, 6];
  const ancho = (z) => 1.7 - 0.13 * z;
  for (let k = 0; k < niveles.length; k++) {
    const z = niveles[k], w = ancho(z);
    const c = [[x - w, -w, z], [x + w, -w, z], [x + w, w, z], [x - w, w, z]];
    for (let i = 0; i < 4; i++) seg(c[i], c[(i + 1) % 4]);
    if (k < niveles.length - 1) {
      const z2 = niveles[k + 1], w2 = ancho(z2);
      const d = [[x - w2, -w2, z2], [x + w2, -w2, z2], [x + w2, w2, z2], [x - w2, w2, z2]];
      for (let i = 0; i < 4; i++) { seg(c[i], d[i]); seg(c[i], d[(i + 1) % 4]); seg(c[(i + 1) % 4], d[i]); }
    }
  }
  // cúspide, cruceta y aisladores
  const wt = ancho(6);
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) seg([x + sx * wt, sy * wt, 6], [x, 0, 8.6]);
  seg([x - wt, -3.4, 7], [x - wt, 3.4, 7]); seg([x + wt, -3.4, 7], [x + wt, 3.4, 7]);
  seg([x - wt, -3.4, 7], [x + wt, -3.4, 7]); seg([x - wt, 3.4, 7], [x + wt, 3.4, 7]);
  seg([x - wt, -wt, 6], [x - wt, -3.4, 7]); seg([x - wt, wt, 6], [x - wt, 3.4, 7]);
  seg([x + wt, -wt, 6], [x + wt, -3.4, 7]); seg([x + wt, wt, 6], [x + wt, 3.4, 7]);
  for (const y of FASES_Y) seg([x, y, 7], [x, y, Z_AMARRE]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  return new THREE.LineSegments(g, material);
}

export default {
  id: 'lineas',
  grupo: 'dinamica',
  corto: 'Línea de transmisión',
  subtitulo: 'ondas en 300 km',
  titulo: 'Línea de transmisión: ondas de tensión y corriente',
  tema: 'Tema 5 · Electrodinámica: líneas de transmisión',
  resumen: 'Línea trifásica de 500 kV: constante de propagación, impedancia característica, velocidad, λ y longitud eléctrica. Carga adaptada, en vacío (efecto Ferranti) o en cortocircuito, y un pulso que viaja por las ecuaciones del telegrafista.',

  crear(ctx, op = {}) {
    const { raiz, panel, hud } = ctx;
    const esEj = op.ejercicio === 'P2-5';
    ctx.rejilla({ paso: 2, radio: 46, z: 0 });
    ctx.enfocar([2, -96, 38], [0, 2, 9]);
    hud.leyenda([
      { color: '#ff7a45', texto: 'Tensión v(x, t) de la fase a', linea: true },
      { color: '#38bdf8', texto: 'Corriente i(x, t)·Z_C', linea: true },
      { color: '#8b96a5', texto: 'Envolvente ±|V(x)|', linea: true },
      { color: '#fbbf24', texto: 'Regla de λ (marcas cada λ/4)' }, { color: '#ff4d5e', texto: 'Nodos de la onda estacionaria' },
    ]);
    if (esEj) {
      panel.enunciado({
        id: 'P2-5', titulo: 'Línea de transmisión de 500 kV',
        texto: 'Una línea de transmisión de 500 kV de 60 Hz trifásica tiene una longitud de 300 km. La inductancia de la línea es de 0,97 mH/km por fase y la capacitancia de 0,0115 µF/km por fase. Asumir que no existen pérdidas en la línea. Determinar la constante de propagación, la impedancia característica $Z_C$, la velocidad de propagación $v$ y la longitud de onda de la línea $\\lambda$.',
      });
    }

    const c = { ...P25, carga: 'adaptada', RL: 600, envolvente: true, corriente: false, colorear: true, vel: 0.5 };
    let par, sol, Vx = [], Ix = [], fase = 0, pulso = null;

    // ── Objetos 3D ──
    const colTinta = parseInt((tema.css('--tinta-3') || '#737e8c').slice(1), 16);
    const matTorre = new THREE.LineBasicMaterial({ color: colTinta, transparent: true, opacity: 0.85 });
    const torres = new THREE.Group();
    const NT = 7;
    for (let k = 0; k < NT; k++) torres.add(crearTorre(X0 + (LVIS * k) / (NT - 1), matTorre));
    raiz.add(torres);
    // conductores (tres fases) con catenaria y colores por tensión instantánea
    const xs = Float32Array.from({ length: NPTS }, (_, i) => X0 + (LVIS * i) / (NPTS - 1));
    const vano = LVIS / (NT - 1), flecha = 1.1;
    const zCond = (x) => { const u = ((x - X0) % vano) / vano; return Z_AMARRE - flecha * 4 * u * (1 - u); };
    const conductores = FASES_Y.map((y) => {
      const mat = nuevoMaterialLinea({ linewidth: 3.2, vertexColors: true, worldUnits: false });
      const geo = new LineSegmentsGeometry();
      const pos = new Float32Array((NPTS - 1) * 6);
      for (let i = 0; i < NPTS - 1; i++) pos.set([xs[i], y, zCond(xs[i]), xs[i + 1], y, zCond(xs[i + 1])], i * 6);
      geo.setPositions(pos);
      const obj = new LineSegments2(geo, mat);
      obj.frustumCulled = false;
      raiz.add(obj);
      return { obj, geo, mat, col: new Float32Array((NPTS - 1) * 6) };
    });
    // generador y carga
    const matCaja = new THREE.MeshStandardMaterial({ color: tema.claro ? 0xc9d0d9 : 0x3a414c, roughness: 0.6, metalness: 0.2 });
    const gen = new THREE.Mesh(new THREE.BoxGeometry(3, 8, 5), matCaja); gen.position.set(X0 - 3.4, 0, 2.5);
    const matCarga = new THREE.MeshStandardMaterial({ color: tema.claro ? 0xc9d0d9 : 0x3a414c, roughness: 0.6, metalness: 0.2, emissive: 0x000000 });
    const carga = new THREE.Mesh(new THREE.BoxGeometry(3, 8, 5), matCarga); carga.position.set(X1 + 3.4, 0, 2.5);
    const etGen = crearEtiqueta('', ''); etGen.position.set(X0 + 3, 0, 8.6);
    const etCarga = crearEtiqueta('', ''); etCarga.position.set(X1 - 3, 0, 8.6);   // sobre la última torre: al costado se cortaba
    const etLargo = crearEtiqueta('', 'tenue'); etLargo.position.set(0, -4.5, 0.3);
    raiz.add(gen, carga, etGen, etCarga, etLargo);
    // «osciloscopio»: plano translúcido con la onda de la fase a sobre la línea
    const matPanel = new THREE.MeshBasicMaterial({ color: tema.claro ? 0xffffff : 0x0d1014, transparent: true, opacity: tema.claro ? 0.55 : 0.5, depthWrite: false, side: THREE.DoubleSide });
    const fondoPanel = new THREE.Mesh(new THREE.PlaneGeometry(LVIS, 2 * PANEL_A + 2.4), matPanel);
    fondoPanel.rotation.x = Math.PI / 2; fondoPanel.position.set(0, PANEL_Y + 0.05, PANEL_Z0);
    raiz.add(fondoPanel);
    const ejePanel = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(X0, PANEL_Y, PANEL_Z0), new THREE.Vector3(X1, PANEL_Y, PANEL_Z0)]),
      new THREE.LineBasicMaterial({ color: colTinta }));
    raiz.add(ejePanel);
    const etPanel = crearEtiqueta('v(x, t) en la fase a', 'tenue'); etPanel.position.set(X0 + 6, PANEL_Y, PANEL_Z0 + PANEL_A + 1.6);
    raiz.add(etPanel);
    const trV = crearTrazo(PALETA.E, 3);
    const trI = crearTrazo(PALETA.B, 2);
    const trEnvSup = crearTrazo(colTinta, 1.4, { discontinuo: true, opacidad: 0.9 });
    const trEnvInf = crearTrazo(colTinta, 1.4, { discontinuo: true, opacidad: 0.9 });
    raiz.add(trV.obj, trI.obj, trEnvSup.obj, trEnvInf.obj);
    // regla de la longitud de onda (en el piso, bajo la línea)
    const matLambda = new THREE.LineBasicMaterial({ color: PALETA.S });
    const reglaL = new THREE.LineSegments(new THREE.BufferGeometry(), matLambda);
    const etLambda = crearEtiqueta('', '');
    etLambda.element.style.color = tema.color('#fbbf24');
    // nodos de la onda estacionaria (mínimos de |V|): trazos verticales sobre el piso
    const matNodos = new THREE.LineBasicMaterial({ color: PALETA.pos });
    const nodos = new THREE.LineSegments(new THREE.BufferGeometry(), matNodos);
    raiz.add(reglaL, etLambda, nodos);

    // ── Panel ──
    const sLin = panel.seccion('Línea (por fase y por km)');
    const recal = () => recalcular();
    const ctlL = sLin.deslizador({ etiqueta: 'Inductancia L', min: 0.3, max: 2.5, paso: 0.01, valor: c.L, unidad: 'mH/km', alCambiar: (v) => { c.L = v; recal(); } });
    const ctlC = sLin.deslizador({ etiqueta: 'Capacitancia C', min: 0.004, max: 0.04, paso: 0.0005, valor: c.C, unidad: 'µF/km', cifras: 3, alCambiar: (v) => { c.C = v; recal(); } });
    const ctlR = sLin.deslizador({ etiqueta: 'Resistencia R (pérdidas)', min: 0, max: 0.5, paso: 0.005, valor: c.R, unidad: 'Ω/km', alCambiar: (v) => { c.R = v; recal(); } });
    const ctlG = sLin.deslizador({ etiqueta: 'Conductancia G (pérdidas)', min: 0, max: 2, paso: 0.01, valor: c.G, unidad: 'µS/km', alCambiar: (v) => { c.G = v; recal(); } });
    const sOp = panel.seccion('Operación');
    const ctlF = sOp.deslizador({ etiqueta: 'Frecuencia f', min: 10, max: 5000, valor: c.f, log: true, unidad: 'Hz', alCambiar: (v) => { c.f = v; recal(); } });
    const ctlLargo = sOp.deslizador({ etiqueta: 'Longitud ℓ', min: 10, max: 3000, valor: c.largo, log: true, unidad: 'km', alCambiar: (v) => { c.largo = v; recal(); } });
    sOp.deslizador({ etiqueta: 'Tensión de línea', min: 69, max: 765, paso: 1, valor: c.VLL, unidad: 'kV', alCambiar: (v) => { c.VLL = v; recal(); } });
    sOp.botones([
      { texto: 'Datos del Ej. 10', tipo: 'prim', alHacerClic: () => restaurarP25() },
      { texto: 'Ver la onda estacionaria (ℓ = 2λ)', alHacerClic: () => verOndaLarga() },
    ]);
    const notaCorta = sOp.nota('');
    const sCarga = panel.seccion('Carga en el extremo receptor');
    const ctlCarga = sCarga.selector({ opciones: Object.entries(CARGAS).map(([valor, texto]) => ({ valor, texto })), valor: c.carga, alCambiar: (v) => { c.carga = v; ctlRL.el.hidden = v !== 'resistiva'; recal(); } });
    const ctlRL = sCarga.deslizador({ etiqueta: 'Resistencia de carga R_L', min: 10, max: 10000, valor: c.RL, log: true, unidad: 'Ω', alCambiar: (v) => { c.RL = v; recal(); } });
    ctlRL.el.hidden = true;
    const lec = sCarga.lecturas([
      { id: 'gam', etiqueta: 'Coeficiente de reflexión Γ' }, { id: 'roe', etiqueta: 'ROE (relación de onda estacionaria)' },
      { id: 'vr', etiqueta: '|V_R| / |V_S| en la carga' }, { id: 'zin', etiqueta: 'Impedancia de entrada Z_in' },
      { id: 'p', etiqueta: 'Potencia que recibe la carga', unidad: 'W' },
    ]);
    const sRes = panel.seccion('Constantes de la línea');
    const lecL = sRes.lecturas([
      { id: 'g', etiqueta: 'Constante de propagación γ' }, { id: 'zc', etiqueta: 'Impedancia característica Z_C' },
      { id: 'v', etiqueta: 'Velocidad de propagación v' }, { id: 'l', etiqueta: 'Longitud de onda λ' },
      { id: 'bl', etiqueta: 'Longitud eléctrica βℓ' }, { id: 'frac', etiqueta: 'ℓ / λ' },
      { id: 'sil', etiqueta: 'Potencia natural (SIL) V²/Z_C', unidad: 'W' }, { id: 'vm', etiqueta: 'v medida con el pulso' },
    ]);
    const sVis = panel.seccion('Visualización');
    sVis.interruptor({ etiqueta: 'Envolvente ±|V(x)|', valor: c.envolvente, alCambiar: (v) => { c.envolvente = v; trEnvSup.obj.visible = v; trEnvInf.obj.visible = v; } });
    sVis.interruptor({ etiqueta: 'Corriente i(x, t)·Z_C', valor: c.corriente, alCambiar: (v) => { c.corriente = v; trI.obj.visible = v; } });
    sVis.interruptor({ etiqueta: 'Colorear los conductores por tensión', valor: c.colorear, alCambiar: (v) => { c.colorear = v; } });
    sVis.deslizador({ etiqueta: 'Cámara lenta (períodos por segundo)', min: 0.05, max: 2, valor: c.vel, log: true, alCambiar: (v) => { c.vel = v; } });
    const btnPulso = sVis.botones([{ texto: 'Enviar un pulso (ecuaciones del telegrafista)', alHacerClic: () => (pulso ? detenerPulso() : lanzarPulso()) }])[0];
    sVis.nota('El pulso se integra en el tiempo con las ecuaciones del telegrafista (diferencias finitas, 600 celdas). Es un cálculo independiente del régimen senoidal y sirve para medir la velocidad de propagación.');
    const gPerfil = panel.seccion('Perfil a lo largo de la línea').grafica({ alto: 150, ejeX: { etiqueta: 'x [km]' }, ejeY: { etiqueta: '|V| / V_S', unidad: '%' } });
    const gCarga = panel.seccion('Tensión en la carga según la longitud').grafica({ alto: 150, ejeX: { etiqueta: 'ℓ [km]' }, ejeY: { etiqueta: '|V_R| / V_S', unidad: '%' } });
    const cuaderno = panel.seccion('Cálculo (cuaderno)').cuaderno();
    trI.obj.visible = c.corriente;

    // ── Cálculo ──
    const ZLde = () => (c.carga === 'adaptada' ? par.Zc : c.carga === 'abierta' ? Infinity : c.carga === 'corto' ? 0 : c.RL);
    const Vfase = () => (c.VLL * 1e3) / Math.sqrt(3);
    function restaurarP25() {
      ctlL.fijar(P25.L, false); ctlC.fijar(P25.C, false); ctlR.fijar(0, false); ctlG.fijar(0, false);
      ctlF.fijar(P25.f, false); ctlLargo.fijar(P25.largo, false);
      Object.assign(c, { L: P25.L, C: P25.C, R: 0, G: 0, f: P25.f, largo: P25.largo });
      recal();
    }

    /** Sube la frecuencia para que en la línea quepan dos longitudes de onda y la deja en vacío:
     *  así se ve la onda estacionaria con sus nodos (a 60 Hz, 300 km son solo el 6 % de λ). */
    function verOndaLarga() {
      const v = 1 / Math.sqrt((c.L * 1e-3) * (c.C * 1e-6));       // km/s (L y C por km)
      const f = Math.min(5000, Math.max(10, (2 * v) / c.largo));
      ctlF.fijar(f, false); c.f = f;
      ctlCarga.fijar('abierta', false); c.carga = 'abierta'; ctlRL.el.hidden = true;
      recal();
    }

    function recalcular() {
      detenerPulso();
      par = parametrosLinea({ R: c.R / KM, L: (c.L * 1e-3) / KM, G: (c.G * 1e-6) / KM, C: (c.C * 1e-6) / KM, f: c.f });
      const largo = c.largo * KM;
      ctx.unidad('km', largo / LVIS);
      sol = solucionLinea(par, largo, ZLde(), [1, 0]);
      Vx = []; Ix = [];
      for (let i = 0; i < NPTS; i++) { const x = (largo * i) / (NPTS - 1); Vx.push(sol.V(x)); Ix.push(C.esc(sol.I(x), par.Zc[0])); }
      const Vmax = Math.max(...Vx.map(C.abs), 1e-9);
      escalaPanel = PANEL_A / Math.max(1, Vmax);
      // envolventes
      const sup = new Float32Array(NPTS * 3), inf = new Float32Array(NPTS * 3);
      for (let i = 0; i < NPTS; i++) {
        const m = C.abs(Vx[i]) * escalaPanel;
        sup.set([xs[i], PANEL_Y, PANEL_Z0 + m], i * 3); inf.set([xs[i], PANEL_Y, PANEL_Z0 - m], i * 3);
      }
      trEnvSup.fijar(sup); trEnvInf.fijar(inf);
      // regla de λ medida desde el generador, con marcas cada λ/4
      const lamVis = (par.lambda / largo) * LVIS;
      const fin = X0 + Math.min(lamVis, LVIS * 1.3);
      const pts = [X0, -4.2, 0.15, fin, -4.2, 0.15];
      for (let k = 0; (k * lamVis) / 4 <= Math.min(lamVis, LVIS * 1.3) + 1e-6; k++) {
        const x = X0 + (k * lamVis) / 4, h = k % 2 ? 0.25 : 0.5;
        pts.push(x, -4.2 - h, 0.15, x, -4.2 + h, 0.15);
      }
      reglaL.geometry.dispose();
      reglaL.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      // mínimos de |V|: Γ·e^{−2jβd} = −|Γ| ⇒ d = (θ_Γ + π)/(2β) + k·λ/2, medidos desde la carga
      const pn = [];
      if (C.abs(sol.Gam) > 0.05) {
        const th = C.arg(sol.Gam), mitadL = par.lambda / 2;
        let d = ((th + Math.PI) / (2 * par.beta)) % mitadL;
        if (d < 0) d += mitadL;
        for (; d <= largo + 1e-6; d += mitadL) { const x = X1 - (d / largo) * LVIS; pn.push(x, -2.6, 0.12, x, -2.6, 2.4); }
      }
      nodos.geometry.dispose();
      nodos.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pn.length ? pn : [0, 0, -99, 0, 0, -99], 3));
      // etiqueta de λ: debajo de la regla, dentro de la vista (antes quedaba al final de la regla y se cortaba)
      const largaFuera = lamVis > LVIS * 1.3;
      etLambda.position.set(largaFuera ? X0 + 10 : Math.max(X0 + 8, Math.min((X0 + fin) / 2, X1 - 8)), -8.5, 0.15);
      etLambda.element.textContent = largaFuera
        ? `λ = ${fmt(par.lambda / KM, 4)} km = ${fmt(par.lambda / largo, 3)} ℓ (la regla sigue fuera de la línea)`
        : `λ = ${fmt(par.lambda / KM, 4)} km`;
      const fr = largo / par.lambda;
      notaCorta.innerHTML = fr < 0.25
        ? `Con estos datos la línea mide el ${fmt(100 * fr, 2)} % de λ: por eso v(x, t) se ve casi plana (toda la línea oscila casi en fase). El botón «ℓ = 2λ» sube la frecuencia para ver la onda estacionaria.`
        : '';
      etGen.element.textContent = `Generador · ${fmt(c.VLL, 3)} kV · ${fmt(c.f, 3)} Hz`;
      etCarga.element.textContent = c.carga === 'resistiva' ? `Carga R_L = ${fmtSI(c.RL, 'Ω')}` : `Carga: ${CARGAS_TXT[c.carga]}`;
      etLargo.element.textContent = `ℓ = ${fmt(c.largo, 4)} km (longitud comprimida; torres no a escala)`;
      matCarga.emissive.set(c.carga === 'corto' ? 0x551100 : 0x000000);
      // lecturas
      const mG = C.abs(sol.Gam), aG = (C.arg(sol.Gam) * 180) / Math.PI;
      lec.fijar('gam', `${fmt(mG, 3)} ∠ ${fmt(aG, 3)}°`);
      lec.fijar('roe', sol.roe === Infinity ? '∞ (reflexión total)' : fmt(sol.roe, 4));
      const vr = C.abs(sol.Vr);
      lec.fijar('vr', `${fmt(vr * 100, 4)} %`, vr > 1.05 ? 'alerta' : '');
      lec.fijar('zin', C.abs(sol.Zin) === Infinity ? '∞' : `${fmtSI(C.abs(sol.Zin), 'Ω', 4)} ∠ ${fmt((C.arg(sol.Zin) * 180) / Math.PI, 3)}°`);
      const Vf = Vfase();
      const P = c.carga === 'abierta' || c.carga === 'corto' ? 0 : 3 * (Vf * vr) ** 2 * C.div([1, 0], typeof ZLde() === 'number' ? [ZLde(), 0] : ZLde())[0];
      lec.fijar('p', P);
      const bl = par.beta * largo;
      lecL.fijar('g', `${fmt(par.alfa * KM, 3)} + j ${fmt(par.beta * KM, 4)} km⁻¹`);
      lecL.fijar('zc', `${fmt(par.Zc[0], 4)}${Math.abs(par.Zc[1]) > 0.01 ? ` ${par.Zc[1] < 0 ? '−' : '+'} j ${fmt(Math.abs(par.Zc[1]), 3)}` : ''} Ω`);
      lecL.fijar('v', `${fmt(par.v / KM, 4)} km/s`);
      lecL.fijar('l', `${fmt(par.lambda / KM, 4)} km`);
      lecL.fijar('bl', `${fmt(bl, 4)} rad = ${fmt((bl * 180) / Math.PI, 4)}°`);
      lecL.fijar('frac', fmt(largo / par.lambda, 3));
      lecL.fijar('sil', ((c.VLL * 1e3) ** 2) / par.Zc[0]);
      lecL.fijar('vm', vMedida ? `${fmt(vMedida / KM, 4)} km/s` : 'envía un pulso');
      hud.barraColor(c.colorear ? {
        titulo: 'Tensión instantánea (fase)',
        mapa: (t) => mapaDivergente(2 * t - 1),
        marcas: marcasLineal(-Vf * Math.SQRT2 * Math.max(1, ...Vx.map(C.abs)) / 1e3, Vf * Math.SQRT2 * Math.max(1, ...Vx.map(C.abs)) / 1e3, 'kV', 4)
          .map((m) => ({ ...m, t: m.t })),
      } : null);
      // gráficas
      gPerfil.serie('|V(x)|', Vx.map((v, i) => [(c.largo * i) / (NPTS - 1), C.abs(v) * 100]), { color: '#ff7a45' });
      gPerfil.serie('|I(x)|·Z_C', Ix.map((v, i) => [(c.largo * i) / (NPTS - 1), C.abs(v) * 100]), { color: '#38bdf8', estilo: 'discontinua', ancho: 1.6 });
      const curva = [];
      const lmax = Math.min(3000, Math.max(2 * c.largo, (par.lambda / KM) * 0.6));
      for (let i = 1; i <= 160; i++) {
        const l = (lmax * i) / 160;
        const s = solucionLinea(par, l * KM, ZLde(), [1, 0]);
        const val = C.abs(s.Vr) * 100;
        curva.push([l, isFinite(val) && val < 1000 ? val : NaN]);
      }
      gCarga.serie(`|V_R|/V_S (${CARGAS_TXT[c.carga]})`, curva, { color: '#ff7a45' });
      gCarga.marcaX(c.largo, '#5eead4');
      escribirCuaderno();
    }
    let escalaPanel = 1, vMedida = null;

    function escribirCuaderno() {
      const largo = c.largo * KM;
      const sinPerdidas = c.R === 0 && c.G === 0;
      const Lkm = c.L * 1e-3, Ckm = c.C * 1e-6;
      const raizLC = Math.sqrt(Lkm * Ckm);
      const M = escaleraPi(par, largo, 200);
      const vrEsc = C.abs(tensionCarga(M, ZLde()));
      const vrDis = C.abs(sol.Vr);
      const bloques = [
        {
          titulo: 'Datos',
          datos: [`L=${tex(c.L, 3)}\\,\\mathrm{mH/km}`, `C=${tex(c.C, 3)}\\,\\mu\\mathrm{F/km}`, `f=${tex(c.f, 3)}\\,\\mathrm{Hz}`, `\\ell=${tex(c.largo, 4)}\\,\\mathrm{km}`,
            ...(sinPerdidas ? ['\\text{sin pérdidas: } R=G=0'] : [`R=${tex(c.R, 3)}\\,\\Omega/\\mathrm{km}`, `G=${tex(c.G, 3)}\\,\\mu\\mathrm{S/km}`])],
          formula: '\\omega=2\\pi f\\qquad \\sqrt{LC}',
          reemplazo: `\\omega=2\\pi(${tex(c.f, 3)})=${tex(par.w, 5)}\\,\\mathrm{rad/s}\\qquad \\sqrt{LC}=\\sqrt{(${tex(Lkm, 3)})(${tex(Ckm, 3)})}=${tex(raizLC, 4)}\\,\\mathrm{s/km}`,
        },
        sinPerdidas ? {
          titulo: 'a) Constante de propagación',
          formula: '\\gamma=\\sqrt{(R+j\\omega L)(G+j\\omega C)}\\;\\xrightarrow{R=G=0}\\;\\gamma=j\\omega\\sqrt{LC},\\qquad \\alpha=0',
          reemplazo: `\\gamma=j(${tex(par.w, 5)})(${tex(raizLC, 4)})`,
          resultado: `\\gamma=j\\,${tex(par.beta * KM, 4)}\\,\\mathrm{rad/km}`,
        } : {
          titulo: 'a) Constante de propagación (con pérdidas)',
          formula: '\\gamma=\\sqrt{(R+j\\omega L)(G+j\\omega C)}=\\alpha+j\\beta',
          resultado: `\\gamma=${tex(par.alfa * KM, 3)}+j\\,${tex(par.beta * KM, 4)}\\,\\mathrm{km^{-1}}`,
        },
        {
          titulo: 'b) Impedancia característica',
          formula: sinPerdidas ? 'Z_C=\\sqrt{\\dfrac{L}{C}}' : 'Z_C=\\sqrt{\\dfrac{R+j\\omega L}{G+j\\omega C}}',
          reemplazo: sinPerdidas ? `Z_C=\\sqrt{\\dfrac{${tex(Lkm, 3)}}{${tex(Ckm, 3)}}}` : '',
          resultado: `Z_C=${tex(par.Zc[0], 4)}${Math.abs(par.Zc[1]) > 0.01 ? `${par.Zc[1] < 0 ? '-' : '+'}j${tex(Math.abs(par.Zc[1]), 3)}` : ''}\\,\\Omega`,
        },
        {
          titulo: 'c) Velocidad de propagación',
          formula: 'v=\\dfrac{\\omega}{\\beta}' + (sinPerdidas ? '=\\dfrac{1}{\\sqrt{LC}}' : ''),
          reemplazo: sinPerdidas ? `v=\\dfrac{1}{${tex(raizLC, 4)}}` : '',
          resultado: `v=${tex(par.v / KM, 4)}\\,\\mathrm{km/s}`,
          verif: vMedida ? { etiqueta: 'Verificación: velocidad medida con un pulso (ecuaciones del telegrafista en el tiempo)', sim: vMedida, teo: par.v, unidad: 'm/s', tolerancia: 1, etiquetaSim: 'Pulso', etiquetaTeo: 'ω/β' } : undefined,
        },
        {
          titulo: 'd) Longitud de onda y longitud eléctrica',
          formula: '\\lambda=\\dfrac{v}{f}=\\dfrac{2\\pi}{\\beta}\\qquad \\beta\\ell',
          reemplazo: `\\lambda=\\dfrac{${tex(par.v / KM, 4)}}{${tex(c.f, 3)}}\\qquad \\beta\\ell=(${tex(par.beta * KM, 4)})(${tex(c.largo, 4)})`,
          resultado: `\\lambda=${tex(par.lambda / KM, 4)}\\,\\mathrm{km}\\qquad \\beta\\ell=${tex(par.beta * largo, 3)}\\,\\mathrm{rad}=${tex((par.beta * largo * 180) / Math.PI, 3)}^{\\circ}`,
        },
        {
          titulo: `Carga: ${CARGAS_TXT[c.carga]}`,
          formula: '\\Gamma_L=\\dfrac{Z_L-Z_C}{Z_L+Z_C}\\qquad \\dfrac{V_R}{V_S}=\\dfrac{1}{\\cosh\\gamma\\ell+\\frac{Z_C}{Z_L}\\sinh\\gamma\\ell}',
          resultado: `|\\Gamma_L|=${tex(C.abs(sol.Gam), 3)}\\qquad \\left|\\dfrac{V_R}{V_S}\\right|=${tex(vrDis * 100, 4)}\\,\\%`,
          verif: vrDis > 1e-9 ? { etiqueta: 'Verificación: la línea como 200 secciones π concentradas (matrices ABCD)', sim: vrEsc, teo: vrDis, unidad: '', tolerancia: 0.1, etiquetaSim: 'Escalera π', etiquetaTeo: 'Distribuida' } : undefined,
        },
      ];
      if (c.carga === 'abierta' && sinPerdidas) {
        bloques.push({ titulo: 'Efecto Ferranti', texto: `En vacío la tensión en el extremo receptor supera la del generador: $V_R=V_S/\\cos\\beta\\ell$, un aumento del ${fmt((1 / Math.cos(par.beta * largo) - 1) * 100, 3)} %. Por eso las líneas largas en vacío llevan reactores en derivación.` });
      }
      cuaderno.mostrar(bloques);
    }

    // ── Pulso (ecuaciones del telegrafista) ──
    let medida = null;
    function lanzarPulso() {
      const largo = c.largo * KM;
      const RL = c.carga === 'adaptada' ? par.Zc[0] : c.carga === 'abierta' ? Infinity : c.carga === 'corto' ? 0 : c.RL;
      const tel = new Telegrafista({ R: c.R / KM, L: (c.L * 1e-3) / KM, G: (c.G * 1e-6) / KM, C: (c.C * 1e-6) / KM, largo, N: 600, Rg: par.Zc[0], RL });
      const transito = largo / tel.v, sigma = transito * 0.035, t0 = 4 * sigma;
      pulso = { tel, transito, vg: (t) => 2 * Math.exp(-(((t - t0) / sigma) ** 2) / 2), fin: t0 + 4 * transito };
      medida = { pIni: { v: -1, t: 0 }, pMed: { v: -1, t: 0 }, listo: false, t0 };
      btnPulso.textContent = 'Volver al régimen senoidal';
      hud.barraColor(null);
    }
    function detenerPulso() {
      pulso = null;
      if (btnPulso) btnPulso.textContent = 'Enviar un pulso (ecuaciones del telegrafista)';
    }
    function avanzarPulso(dt) {
      const p = pulso, tel = p.tel;
      // el tránsito por toda la línea dura ≈ 4 s en pantalla
      const tObjetivo = tel.t + (dt / 4) * p.transito;
      const mitad = tel.N >> 1;
      while (tel.t < tObjetivo && tel.t < p.fin) {
        tel.paso(p.vg);
        if (!medida.listo) {
          if (tel.V[0] > medida.pIni.v && tel.t < medida.t0 * 2) medida.pIni = { v: tel.V[0], t: tel.t };
          if (tel.V[mitad] > medida.pMed.v) medida.pMed = { v: tel.V[mitad], t: tel.t };
          if (tel.t > medida.pIni.t + 0.8 * p.transito) {
            medida.listo = true;
            vMedida = (c.largo * KM / 2) / (medida.pMed.t - medida.pIni.t);
            lecL.fijar('vm', `${fmt(vMedida / KM, 4)} km/s`);
            escribirCuaderno();
          }
        }
      }
      hud.tiempo(`Pulso · t = ${fmtSI(tel.t, 's', 3)} (tránsito ℓ/v = ${fmtSI(p.transito, 's', 3)})`);
      const pts = new Float32Array(NPTS * 3);
      for (let i = 0; i < NPTS; i++) {
        const k = Math.round((i / (NPTS - 1)) * tel.N);
        pts.set([xs[i], PANEL_Y, PANEL_Z0 + tel.V[k] * PANEL_A * 0.85], i * 3);
      }
      trV.fijar(pts);
      colorearConductores((i, f) => (f === 0 ? tel.V[Math.round((i / (NPTS - 1)) * tel.N)] : 0), 1.2);
    }

    // ── Animación del régimen senoidal ──
    const blanco = hexARgb(tema.claro ? 0x9aa4b2 : 0x6b7686);
    function colorearConductores(valor, escala) {
      conductores.forEach((cd, f) => {
        for (let i = 0; i < NPTS - 1; i++) {
          let c0 = blanco, c1 = blanco;
          if (c.colorear) { c0 = mapaDivergente(Math.max(-1, Math.min(1, valor(i, f) / escala))); c1 = mapaDivergente(Math.max(-1, Math.min(1, valor(i + 1, f) / escala))); }
          cd.col.set([...c0, ...c1], i * 6);
        }
        cd.geo.setColors(cd.col);
      });
    }
    function cuadroSenoidal() {
      const Vmax = Math.max(1, ...Vx.map(C.abs));
      const ev = [Math.cos(fase), Math.sin(fase)];
      const pV = new Float32Array(NPTS * 3), pI = new Float32Array(NPTS * 3);
      for (let i = 0; i < NPTS; i++) {
        const v = C.mul(Vx[i], ev)[0], ii = C.mul(Ix[i], ev)[0];
        pV.set([xs[i], PANEL_Y, PANEL_Z0 + v * escalaPanel], i * 3);
        pI.set([xs[i], PANEL_Y - 0.05, PANEL_Z0 + ii * escalaPanel], i * 3);
      }
      trV.fijar(pV);
      if (c.corriente) trI.fijar(pI);
      // fase k desfasada −120°·k
      colorearConductores((i, f) => {
        const a = fase - (2 * Math.PI * f) / 3;
        return C.mul(Vx[i], [Math.cos(a), Math.sin(a)])[0];
      }, Vmax);
      hud.tiempo(`Régimen senoidal · cámara lenta: ${fmt(c.vel, 2)} períodos por segundo (real: ${fmt(c.f, 3)} por segundo)`);
    }

    recalcular();

    // ── Ejercicio guiado P2-5 ──
    const vista = [[2, -96, 38], [0, 2, 9]];
    const pasos = esEj ? [
      {
        titulo: 'El problema',
        texto: 'Línea trifásica de 500 kV, 60 Hz y 300 km, con $L=0{,}97$ mH/km y $C=0{,}0115\\ \\mu$F/km por fase, sin pérdidas. Las tres fases se colorean según su tensión instantánea (desfasadas 120°) y el panel de arriba muestra la onda $v(x,t)$ de la fase a, en cámara lenta.',
        camara: vista, alEntrar: () => { restaurarP25(); ctlCarga.fijar('adaptada'); },
      },
      {
        titulo: 'a) Constante de propagación',
        texto: () => `Sin pérdidas, $\\gamma=j\\omega\\sqrt{LC}$: $$\\gamma=j(376{,}99)(3{,}340\\times10^{-6})=j\\,${tex(par.beta * KM, 4)}\\ \\mathrm{rad/km}$$ Como $\\alpha=0$, la onda no se atenúa: con la carga adaptada la envolvente (líneas discontinuas) es plana a lo largo de los 300 km.`,
        camara: [[0, -64, 27], [0, 4, 13]], alEntrar: () => ctlCarga.fijar('adaptada'),
      },
      {
        titulo: 'b) Impedancia característica',
        texto: () => `$$Z_C=\\sqrt{\\frac{L}{C}}=\\sqrt{\\frac{0{,}97\\times10^{-3}}{0{,}0115\\times10^{-6}}}=${tex(par.Zc[0], 4)}\\ \\Omega$$ Es la impedancia que «ve» una onda que viaja. Si la carga vale $Z_C$ no hay reflexión ($\\Gamma=0$) y la línea entrega su potencia natural $V^2/Z_C=${texSI(((c.VLL * 1e3) ** 2) / par.Zc[0], 'W', 3)}$.`,
        camara: [[36, -50, 17], [26, 0, 5]], alEntrar: () => ctlCarga.fijar('adaptada'),
      },
      {
        titulo: 'c) Velocidad de propagación',
        texto: () => `$$v=\\frac{1}{\\sqrt{LC}}=${tex(par.v / KM, 4)}\\ \\mathrm{km/s}$$ ¡El 99,9 % de la velocidad de la luz! Ahora viaja un pulso por la línea: el simulador integra las ecuaciones del telegrafista en el tiempo y mide cuánto tarda (resultado en «v medida con el pulso»).`,
        camara: vista, alEntrar: () => { ctlCarga.fijar('adaptada'); lanzarPulso(); },
      },
      {
        titulo: 'd) Longitud de onda y longitud eléctrica',
        texto: () => `$$\\lambda=\\frac{v}{f}=${tex(par.lambda / KM, 4)}\\ \\mathrm{km},\\qquad \\beta\\ell=${tex(par.beta * c.largo * KM, 3)}\\ \\mathrm{rad}=${tex((par.beta * c.largo * KM * 180) / Math.PI, 3)}^{\\circ}$$ La regla dorada del piso mide λ: la línea es solo el ${fmt((100 * c.largo * KM) / par.lambda, 2)} % de una longitud de onda. Por eso, a 60 Hz, toda la línea sube y baja casi en fase.`,
        camara: [[-6, -60, 13], [6, -4, 1]], alEntrar: () => detenerPulso(),
      },
      {
        titulo: 'Más allá del ejercicio: línea en vacío (efecto Ferranti)',
        texto: () => `Si se abre el extremo receptor, la onda se refleja ($\\Gamma=1$) y la tensión en la carga sube a $V_S/\\cos\\beta\\ell$: un ${fmt((1 / Math.cos(par.beta * c.largo * KM) - 1) * 100, 3)} % más que en el generador. Mira la curva de la pestaña Gráficas: crece con la longitud de la línea.`,
        camara: [[40, -46, 21], [26, 2, 8]], alEntrar: () => ctlCarga.fijar('abierta'),
      },
      {
        titulo: 'Onda estacionaria (a mayor frecuencia)',
        texto: () => `Con la línea en vacío y $f=600$ Hz, ahora $\\lambda=${tex(par.lambda / KM, 4)}$ km es menor que la línea: la onda reflejada se suma con la incidente y aparecen <b>nodos</b> (mínimos de tensión, trazos verticales en el piso) separados $\\lambda/2$. En vacío el primero está a $\\lambda/4$ de la carga.`,
        camara: vista, alEntrar: () => { ctlCarga.fijar('abierta'); ctlF.fijar(600); },
      },
      {
        titulo: 'Verificación independiente',
        texto: 'El cuaderno compara la tensión en la carga calculada con la solución distribuida ($\\cosh\\gamma\\ell$, $\\sinh\\gamma\\ell$) con la misma línea representada como 200 secciones π de $L$ y $C$ concentradas, y la velocidad teórica con la medida por el pulso. Ambas coinciden con errores menores al 0,1 %.',
        camara: vista, alEntrar: () => { restaurarP25(); ctlCarga.fijar('adaptada'); ctx.panel.mostrarHoja('cuaderno'); },
      },
    ] : null;

    return {
      pasos,
      alCerrarGuia: () => { restaurarP25(); },
      actualizar(dt) {
        if (pulso) { avanzarPulso(dt); return; }
        fase += dt * 2 * Math.PI * c.vel;
        cuadroSenoidal();
      },
      destruir() {
        for (const cd of conductores) { cd.geo.dispose(); cd.mat.dispose(); }
        for (const t of [trV, trI, trEnvSup, trEnvInf]) t.dispose();
        reglaL.geometry.dispose(); matLambda.dispose(); matTorre.dispose(); nodos.geometry.dispose(); matNodos.dispose();
        torres.children.forEach((t) => t.geometry.dispose());
      },
    };
  },
};
