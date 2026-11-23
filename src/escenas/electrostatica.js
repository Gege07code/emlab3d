// Escena 1 · Cargas puntuales: ley de Coulomb, superposición, campo, potencial y trabajo.
// Unidades de escena: 1 unidad = 1 cm. Cargas en nC, masas en gramos (como bolitas de laboratorio).

import * as THREE from 'three';
import { campoE, potencial, energiaSistema, trabajoNumerico, potencialNumerico } from '../fisica/electrostatica.js';
import { K } from '../fisica/constantes.js';
import { trazarLinea, puntosFibonacci, pasoBoris } from '../fisica/integradores.js';
import { CampoFlechas, LineasCampo, MapaPlano, FlujoParticulas, Estela } from '../visual/campos.js';
import { CargaVisual, Flecha, crearEtiqueta } from '../visual/objetos.js';
import { escalaLog, escalaLogSigno, mapaDivergente } from '../visual/colores.js';
import { marcasLogSigno } from '../nucleo/barracolor.js';
import { tema, colorNum } from '../nucleo/tema.js';
import { rampaE, crearSonda, textoTiempo } from './comun.js';
import { fmtSI, fmt, tex, texSI } from '../nucleo/formato.js';
import { abrirEnLaboratorio } from '../lab/abrir.js';

const CM = 0.01, NC = 1e-9, GR = 1e-3;
const LIM = 13;          // semiancho de la región visible [cm]
const RADIO = 0.32;      // radio visual de cada carga [cm]

const PRESETS = {
  dipolo: { texto: 'Dipolo', cargas: [[-3, 0, 0, 5], [3, 0, 0, -5]] },
  iguales: { texto: 'Dos iguales', cargas: [[-3, 0, 0, 5], [3, 0, 0, 5]] },
  asimetrico: { texto: '+8 y −2 nC', cargas: [[-3, 0, 0, 8], [3, 0, 0, -2]] },
  cuadrupolo: { texto: 'Cuadrupolo', cargas: [[-3, -3, 0, 4], [3, -3, 0, -4], [3, 3, 0, 4], [-3, 3, 0, -4]] },
  placas: {
    texto: 'Placas paralelas',
    cargas: [...Array(7)].flatMap((_, i) => [[-6 + 2 * i, -2.5, 0, 2], [-6 + 2 * i, 2.5, 0, -2]]),
  },
  tres3d: { texto: 'Tres cargas en 3D', cargas: [[-3, -2, -1.5, 6], [3, -1, 1.5, -4], [0, 3.5, 0.5, -2]] },
  unica: { texto: 'Una carga', cargas: [[0, 0, 0, 5]] },
};

export default {
  id: 'electrostatica',
  grupo: 'electro',
  corto: 'Cargas y campo eléctrico',
  subtitulo: 'Coulomb · superposición',
  titulo: 'Cargas puntuales: campo y potencial eléctrico',
  tema: 'Temas 1–3 · Ley de Coulomb, campo y potencial',
  resumen: 'Coloca y arrastra cargas en 3D. Líneas de campo, equipotenciales, sonda de medición y cargas que se mueven por la fuerza de Coulomb.',

  crear(ctx, op = {}) {
    const { raiz, panel, hud } = ctx;
    const esEjercicio = op.ejercicio === 'P1-1';
    ctx.unidad('cm', 0.01);
    ctx.rejilla({ paso: 1, radio: 15 });
    ctx.enfocar([7, -17, 13], [0, 0, 0]);
    hud.leyenda([
      { color: '#ff4d5e', texto: 'Carga positiva' }, { color: '#4d8bff', texto: 'Carga negativa' },
      { color: '#ff7a45', texto: 'Línea de campo E', linea: true }, { color: '#ffffff', texto: 'Sonda P' },
    ]);

    // ── Estado ───────────────────────────────────────
    let cargas = [];
    let sel = -1;
    const sonda = new THREE.Vector3(esEjercicio ? 4 : 0, esEjercicio ? 0 : -4.5, 0);
    const puntoB = new THREE.Vector3(esEjercicio ? 6.5 : 6, esEjercicio ? 2.5 : -5, 0);
    const conf = {
      lineas: true, flujo: true, mapa: true, flechas: false, modoLineas: '3d', densidad: 2.4,
      dinamica: false, masa: 1, escalaT: 1, trabajo: esEjercicio, q0: 1, v0: 0,
    };
    let cargasSI = [];
    let tSim = 0;
    let energia0 = null;

    // ── Objetos 3D ───────────────────────────────────
    const lineas = new LineasCampo({ ancho: 2, puntas: true });
    const flujo = new FlujoParticulas(1800, { tam: 1.1, escala: 260 });
    const mapa = new MapaPlano({ ancho: 2 * LIM, alto: 2 * LIM, res: 200, tipo: 1, niveles: 7, opacidad: 0.72 });
    mapa.position.z = -0.02;
    // barra de colores del mapa: misma normalización que en recalcular() (log con signo, v0 = 15 V, vmax = 20 kV)
    const barraV = { titulo: 'Potencial V en z = 0', mapa: (t) => mapaDivergente(2 * t - 1), marcas: marcasLogSigno(15, 2e4, 'V') };
    hud.barraColor(conf.mapa ? barraV : null);
    const flechas = new CampoFlechas(600, { color: 0xff7a45 });
    const grupoCargas = new THREE.Group();
    raiz.add(mapa, lineas, flujo, flechas.malla, grupoCargas);

    const sondaVis = crearSonda(0xffffff);
    sondaVis.add(Object.assign(crearEtiqueta('P', 'tenue'), {}));
    const flechaE = new Flecha(tema.claro ? 0xff7a45 : 0xffd2bd, 1.2);
    raiz.add(sondaVis, flechaE);
    const bVis = crearSonda(0x5eead4, 0.15);
    bVis.add(crearEtiqueta('B', 'tenue'));
    const lineaPB = new THREE.Line(new THREE.BufferGeometry().setFromPoints([sonda, puntoB]),
      new THREE.LineDashedMaterial({ color: 0x5eead4, dashSize: 0.3, gapSize: 0.2, transparent: true, opacity: 0.7 }));
    raiz.add(bVis, lineaPB);

    // partícula de prueba
    const prueba = { activa: false, x: [0, 0, 0], v: [0, 0, 0] };
    const pruebaVis = crearSonda(0xfde68a, 0.14);
    pruebaVis.visible = false;
    const estela = new Estela(900, 0xfde68a);
    raiz.add(pruebaVis, estela);

    // ── Funciones de física ──────────────────────────
    const actualizarSI = () => {
      cargasSI = cargas.map((c) => ({ x: c.x * CM, y: c.y * CM, z: c.z * CM, q: c.q * NC }));
    };
    const E = [0, 0, 0];
    const campoCm = (x, y, z, out) => campoE(cargasSI, x * CM, y * CM, z * CM, out);
    const Ven = (p) => potencial(cargasSI, p.x * CM, p.y * CM, p.z * CM);

    // ── Cargas (crear / quitar / seleccionar) ────────
    function agregarCarga(x, y, z, q, seleccionar = false) {
      if (cargas.length >= 16) return;
      const vis = new CargaVisual(q, RADIO);
      vis.position.set(x, y, z);
      const etq = crearEtiqueta('', q >= 0 ? 'pos' : 'neg');
      etq.center.set(0.5, -0.6);
      vis.add(etq);
      grupoCargas.add(vis);
      const c = { x, y, z, q, v: [0, 0, 0], fija: false, vis, etq };
      cargas.push(c);
      ctx.interaccion.agregar(vis, {
        plano: 'xy',
        alIniciar: () => seleccionar_(cargas.indexOf(c)),
        alArrastrar: (p) => {
          c.x = THREE.MathUtils.clamp(p.x, -LIM + 1, LIM - 1);
          c.y = THREE.MathUtils.clamp(p.y, -LIM + 1, LIM - 1);
          c.v = [0, 0, 0];
          vis.position.set(c.x, c.y, c.z);
          energia0 = null;
          recalcular();
        },
      });
      actualizarEtiqueta(c);
      if (seleccionar) seleccionar_(cargas.length - 1);
    }
    function actualizarEtiqueta(c) {
      c.etq.element.textContent = `${c.q > 0 ? '+' : c.q < 0 ? '−' : ''}${fmt(Math.abs(c.q), 3)} nC`;
      c.etq.element.className = `etiqueta3d ${c.q >= 0 ? 'pos' : 'neg'}`;
    }
    function quitarCarga(i) {
      const c = cargas[i];
      if (!c) return;
      ctx.interaccion.quitar(c.vis);
      c.etq.element.remove();
      grupoCargas.remove(c.vis);
      c.vis.dispose();
      cargas.splice(i, 1);
      seleccionar_(-1);
      recalcular();
    }
    function cargarPreset(nombre) {
      while (cargas.length) {
        const c = cargas.pop();
        ctx.interaccion.quitar(c.vis); c.etq.element.remove(); grupoCargas.remove(c.vis); c.vis.dispose();
      }
      for (const [x, y, z, q] of PRESETS[nombre].cargas) agregarCarga(x, y, z, q);
      seleccionar_(-1);
      energia0 = null;
      recalcular();
    }
    function seleccionar_(i) {
      sel = i;
      cargas.forEach((c, k) => { c.vis.seleccionada = k === i; });
      const c = cargas[i];
      ctrlSel.forEach((x) => x.habilitar?.(!!c));
      if (c) {
        sQ.fijar(c.q, false); sX.fijar(c.x, false); sY.fijar(c.y, false); sZ.fijar(c.z, false);
        swFija.fijar(c.fija, false);
        txtSel.innerHTML = `Carga seleccionada: <b>${cargas.indexOf(c) + 1}</b> de ${cargas.length}`;
      } else {
        txtSel.innerHTML = cargas.length ? 'Toca una carga para editarla. Arrástrala para moverla.' : 'Agrega una carga para comenzar.';
      }
    }

    // ── Panel ────────────────────────────────────────
    if (esEjercicio) {
      panel.enunciado({
        id: 'P1-1',
        titulo: 'De la 1.ª ecuación de Maxwell a Coulomb',
        texto: 'A partir de $\\nabla\\cdot\\vec E=\\rho/\\varepsilon_0$ demostrar la ley de Coulomb, el campo, el potencial y el trabajo eléctrico. El simulador coloca una carga $q$ en el origen; mueve la sonda $P$ y el punto $B$ para comprobar cada resultado.',
      });
    }
    const sCargas = panel.seccion('Cargas');
    sCargas.selector({
      etiqueta: 'Configuración', desplegable: true,
      opciones: Object.entries(PRESETS).map(([k, v]) => ({ valor: k, texto: v.texto })),
      valor: esEjercicio ? 'unica' : 'dipolo', alCambiar: cargarPreset,
    });
    sCargas.botones([
      { texto: '+ Positiva', tipo: 'pos', alHacerClic: () => { agregarCarga((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, 0, 3, true); recalcular(); } },
      { texto: '− Negativa', tipo: 'neg', alHacerClic: () => { agregarCarga((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, 0, -3, true); recalcular(); } },
      { texto: 'Quitar', alHacerClic: () => quitarCarga(sel) },
    ]);
    sCargas.botones([{
      texto: 'Abrir en el laboratorio libre', titulo: 'Seguir con estas cargas en el laboratorio (agregar distribuciones, Gauss, voltímetro…)',
      alHacerClic: () => abrirEnLaboratorio([
        ...cargas.map((c, i) => ({ id: `q${i + 1}`, tipo: 'carga', visible: true, props: { q: c.q * 1e-9, p: [c.x * CM, c.y * CM, c.z * CM] } })),
        { id: 'P1', tipo: 'sonda', visible: true, props: { p: [sonda.x * CM, sonda.y * CM, sonda.z * CM] } },
      ]),
    }]);
    const txtSel = sCargas.nota('');
    const sQ = sCargas.deslizador({ etiqueta: 'Carga q', min: -20, max: 20, paso: 0.1, valor: 5, unidad: 'nC',
      alCambiar: (v) => { const c = cargas[sel]; if (!c) return; c.q = Math.abs(v) < 0.05 ? 0.05 * Math.sign(v || 1) : v; c.vis.fijarCarga(c.q); actualizarEtiqueta(c); energia0 = null; recalcular(); } });
    const mover = (eje) => (v) => { const c = cargas[sel]; if (!c) return; c[eje] = v; c.vis.position.set(c.x, c.y, c.z); energia0 = null; recalcular(); };
    const sX = sCargas.deslizador({ etiqueta: 'Posición x', min: -12, max: 12, paso: 0.1, valor: 0, unidad: 'cm', alCambiar: mover('x') });
    const sY = sCargas.deslizador({ etiqueta: 'Posición y', min: -12, max: 12, paso: 0.1, valor: 0, unidad: 'cm', alCambiar: mover('y') });
    const sZ = sCargas.deslizador({ etiqueta: 'Altura z', min: -8, max: 8, paso: 0.1, valor: 0, unidad: 'cm', alCambiar: mover('z') });
    const swFija = sCargas.interruptor({ etiqueta: 'Carga fija (no se mueve)', valor: false, alCambiar: (v) => { if (cargas[sel]) cargas[sel].fija = v; } });
    const ctrlSel = [sQ, sX, sY, sZ];

    const sVis = panel.seccion('Visualización');
    sVis.selector({ etiqueta: 'Líneas de campo', opciones: [{ valor: '3d', texto: 'En 3D' }, { valor: 'plano', texto: 'Plano xy' }, { valor: 'no', texto: 'Ocultar' }],
      valor: '3d', alCambiar: (v) => { conf.modoLineas = v; conf.lineas = v !== 'no'; recalcular(); } });
    sVis.deslizador({ etiqueta: 'Líneas por nC', min: 0.8, max: 5, paso: 0.1, valor: conf.densidad, alCambiar: (v) => { conf.densidad = v; recalcular(); } });
    sVis.interruptor({ etiqueta: 'Flujo animado sobre las líneas', valor: true, alCambiar: (v) => { conf.flujo = v; flujo.visible = v; } });
    sVis.interruptor({ etiqueta: 'Mapa de potencial y equipotenciales (z = 0)', valor: true, alCambiar: (v) => { conf.mapa = v; mapa.visible = v; hud.barraColor(v ? barraV : null); if (v) recalcular(); } });
    sVis.interruptor({ etiqueta: 'Flechas del campo en el plano', valor: false, alCambiar: (v) => { conf.flechas = v; flechas.malla.visible = v; recalcular(); } });
    sVis.nota('El número de líneas que sale de cada carga es proporcional a $|q|$: es la ley de Gauss hecha dibujo. Clic en el plano para mover la sonda $P$.');

    const sDin = panel.seccion('Dinámica (fuerza de Coulomb)', { abierta: !esEjercicio });
    sDin.interruptor({ etiqueta: 'Liberar las cargas', valor: false, alCambiar: (v) => { conf.dinamica = v; energia0 = null; if (!v) cargas.forEach((c) => { c.v = [0, 0, 0]; }); } });
    sDin.deslizador({ etiqueta: 'Masa de cada carga', min: 0.05, max: 5, valor: 1, log: true, unidad: 'g', alCambiar: (v) => { conf.masa = v; energia0 = null; } });
    sDin.deslizador({ etiqueta: 'Velocidad de la simulación', min: 0.25, max: 8, valor: 1, log: true, formato: (v) => `×${fmt(v, 2)}`, unidad: '', alCambiar: (v) => { conf.escalaT = v; } });
    sDin.botones([
      { texto: 'Lanzar partícula de prueba desde P', alHacerClic: () => lanzarPrueba() },
      { texto: 'Detener cargas', alHacerClic: () => { cargas.forEach((c) => { c.v = [0, 0, 0]; }); energia0 = null; } },
    ]);
    sDin.deslizador({ etiqueta: 'Velocidad inicial de la partícula (+y)', min: 0, max: 60, valor: 0, unidad: 'cm/s', alCambiar: (v) => { conf.v0 = v; } });
    const lecDin = sDin.lecturas([
      { id: 'K', etiqueta: 'Energía cinética K', unidad: 'J' },
      { id: 'U', etiqueta: 'Energía potencial U', unidad: 'J' },
      { id: 'T', etiqueta: 'Energía total K + U', unidad: 'J' },
      { id: 'd', etiqueta: 'Deriva numérica de la energía', unidad: '%', si: false, cifras: 2 },
    ]);
    sDin.nota('Cada carga es una bolita de masa $m$; se integra $m\\,\\ddot{\\vec r}_i=\\sum_j k q_i q_j\\,\\hat r_{ij}/r_{ij}^2$ con Verlet. Si la energía total se conserva, la simulación es físicamente correcta.');

    const sMed = panel.seccion('Sonda P');
    const lecP = sMed.lecturas([
      { id: 'pos', etiqueta: 'Posición de P' },
      { id: 'Ex', etiqueta: 'E<sub>x</sub>', unidad: 'V/m' },
      { id: 'Ey', etiqueta: 'E<sub>y</sub>', unidad: 'V/m' },
      { id: 'Ez', etiqueta: 'E<sub>z</sub>', unidad: 'V/m' },
      { id: 'E', etiqueta: '|E| en P', unidad: 'V/m' },
      { id: 'V', etiqueta: 'Potencial V en P', unidad: 'V' },
      { id: 'F', etiqueta: 'Fuerza sobre q₀ = 1 nC', unidad: 'N' },
    ]);
    sMed.interruptor({ etiqueta: 'Mostrar punto B y trabajo P → B', valor: conf.trabajo, alCambiar: (v) => { conf.trabajo = v; bVis.visible = lineaPB.visible = v; recalcular(); } });
    const gV = sMed.grafica({ alto: 150, ejeX: { etiqueta: 'x [cm]' }, ejeY: { etiqueta: 'V', unidad: 'V' }, simetricaY: true });

    const sCalc = panel.seccion('Cálculo (cuaderno)');
    const cuaderno = sCalc.cuaderno();

    // arrastre de la sonda y del punto B
    ctx.interaccion.agregar(sondaVis, { plano: 'xy', alArrastrar: (p) => { sonda.set(THREE.MathUtils.clamp(p.x, -LIM, LIM), THREE.MathUtils.clamp(p.y, -LIM, LIM), sonda.z); recalcular(); } });
    ctx.interaccion.agregar(bVis, { plano: 'xy', alArrastrar: (p) => { puntoB.set(THREE.MathUtils.clamp(p.x, -LIM, LIM), THREE.MathUtils.clamp(p.y, -LIM, LIM), 0); recalcular(); } });
    ctx.interaccion.alClicVacio = (p) => { if (Math.abs(p.x) < LIM && Math.abs(p.y) < LIM) { sonda.set(p.x, p.y, 0); seleccionar_(-1); recalcular(); } };

    // ── Recalcular todo lo visual ─────────────────────
    let pendiente = false;
    function recalcular() { pendiente = true; }

    function trazar() {
      const lista = [];
      const negs = cargas.filter((c) => c.q < 0);
      const poss = cargas.filter((c) => c.q > 0);
      const sumidero = (lst) => (x, y, z) => lst.some((c) => (x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2 < (RADIO * 1.1) ** 2);
      const opT = { paso: 0.08, maxPasos: 1100, limite: LIM, limiteZ: 11 };
      const semillas = (c) => {
        const n = Math.max(4, Math.round(conf.densidad * Math.abs(c.q)));
        if (conf.modoLineas === 'plano') {
          const off = Math.PI / n;
          return [...Array(n)].map((_, k) => [Math.cos((2 * Math.PI * k) / n + off), Math.sin((2 * Math.PI * k) / n + off), 0]);
        }
        return puntosFibonacci(n);
      };
      for (const c of poss) {
        for (const d of semillas(c)) {
          const p0 = [c.x + d[0] * RADIO * 1.15, c.y + d[1] * RADIO * 1.15, c.z + d[2] * RADIO * 1.15];
          lista.push(trazarLinea(campoCm, p0, +1, { ...opT, detener: sumidero(negs) }));
        }
      }
      for (const c of negs) {
        for (const d of semillas(c)) {
          const p0 = [c.x + d[0] * RADIO * 1.15, c.y + d[1] * RADIO * 1.15, c.z + d[2] * RADIO * 1.15];
          const l = trazarLinea(campoCm, p0, -1, { ...opT, detener: sumidero(poss) });
          if (l.motivo === 'sumidero') continue; // ya la dibujó la carga positiva
          // invertir para que el sentido del dibujo coincida con el del campo
          const pts = [];
          for (let i = l.puntos.length / 3 - 1; i >= 0; i--) pts.push(l.puntos[i * 3], l.puntos[i * 3 + 1], l.puntos[i * 3 + 2]);
          lista.push({ puntos: pts, magnitudes: l.magnitudes.slice().reverse(), motivo: l.motivo });
        }
      }
      return lista;
    }

    function rehacer() {
      actualizarSI();
      for (const c of cargas) c.vis.position.set(c.x, c.y, c.z);
      // líneas de campo y flujo
      if (conf.lineas && cargas.length) {
        const l = trazar();
        lineas.fijar(l, (m) => rampaE(escalaLog(m, 4e2, 4e5)), { cada: 2.2, tamPunta: 1.2 });
        flujo.fijarCaminos(l, { densidad: 1.1, colorFn: (t) => rampaE(0.45 + 0.55 * t), vmin: 4e2, vmax: 4e5 });
        lineas.visible = true;
        flujo.visible = conf.flujo;
      } else { lineas.visible = false; flujo.visible = false; }
      // mapa de potencial
      if (conf.mapa) {
        mapa.actualizar((u, v) => {
          const x = (u - 0.5) * 2 * LIM * CM, y = (v - 0.5) * 2 * LIM * CM;
          return escalaLogSigno(potencial(cargasSI, x, y, 0, 0.002), 15, 2e4);
        });
      }
      // flechas en el plano
      if (conf.flechas) {
        const pos = [], vec = [];
        const paso = 1.25;
        for (let x = -LIM + 0.6; x <= LIM - 0.5; x += paso) {
          for (let y = -LIM + 0.6; y <= LIM - 0.5; y += paso) {
            if (cargas.some((c) => (x - c.x) ** 2 + (y - c.y) ** 2 + c.z ** 2 < 0.6)) continue;
            campoCm(x, y, 0, E);
            pos.push(x, y, 0); vec.push(E[0], E[1], E[2]);
          }
        }
        flechas.actualizar(pos, vec, { longitud: 0.95, vmin: 3e2, vmax: 2e5, modo: 'fija' });
      }
      medir();
    }

    function medir() {
      sondaVis.position.copy(sonda);
      bVis.position.copy(puntoB);
      lineaPB.geometry.setFromPoints([sonda, puntoB]);
      lineaPB.computeLineDistances();
      campoCm(sonda.x, sonda.y, sonda.z, E);
      const mag = Math.hypot(E[0], E[1], E[2]);
      const V = Ven(sonda);
      flechaE.fijar(sonda, new THREE.Vector3(E[0], E[1], E[2]), 0.6 + 2.6 * escalaLog(mag, 3e2, 3e5));
      lecP.fijar('pos', `(${fmt(sonda.x, 3)}; ${fmt(sonda.y, 3)}; ${fmt(sonda.z, 3)}) cm`);
      lecP.fijar('Ex', E[0]); lecP.fijar('Ey', E[1]); lecP.fijar('Ez', E[2]);
      lecP.fijar('E', mag); lecP.fijar('V', V); lecP.fijar('F', mag * 1e-9);
      hud.sonda(`Sonda P (${fmt(sonda.x, 3)}; ${fmt(sonda.y, 3)}; ${fmt(sonda.z, 3)}) cm  ·  |E| = ${fmtSI(mag, 'V/m', 4)}  ·  V = ${fmtSI(V, 'V', 4)}`);

      // potencial a lo largo de la recta y = y_P
      const datos = [];
      for (let i = 0; i <= 240; i++) {
        const x = -LIM + (2 * LIM * i) / 240;
        const cerca = cargas.some((c) => Math.hypot(x - c.x, sonda.y - c.y, sonda.z - c.z) < 0.45);
        datos.push([x, cerca ? NaN : Ven({ x, y: sonda.y, z: sonda.z })]);
      }
      gV.serie(`V(x) en y = ${fmt(sonda.y, 2)} cm`, datos, { color: '#ff7a45' });
      gV.marcaX(sonda.x, '#ffffff');

      escribirCuaderno(E, mag, V);
    }

    function escribirCuaderno(Ep, magP, VP) {
      const bloques = [];
      if (esEjercicio) {
        bloques.push({
          titulo: 'a) Ley de Gauss → ley de Coulomb',
          texto: 'Integrando la primera ecuación de Maxwell sobre una esfera de radio $r$ y aplicando el teorema de la divergencia:',
          formula: '\\oint_S \\vec E\\cdot d\\vec A=\\frac{q}{\\varepsilon_0}\\;\\Rightarrow\\; E\\,(4\\pi r^2)=\\frac{q}{\\varepsilon_0}\\;\\Rightarrow\\;\\vec F=q_0\\vec E=\\frac{1}{4\\pi\\varepsilon_0}\\frac{q\\,q_0}{r^2}\\,\\hat r',
        });
        bloques.push({
          titulo: 'b) Potencial y trabajo',
          texto: 'Como $\\nabla\\times\\vec E=0$, el campo deriva de un potencial: $\\vec E=-\\nabla V$ con $V(\\infty)=0$.',
          formula: 'V(r)=\\frac{1}{4\\pi\\varepsilon_0}\\frac{q}{r}\\qquad W_{A\\to B}=q_0\\,(V_A-V_B)',
        });
      }
      const n = cargas.length;
      if (!n) { cuaderno.mostrar([{ texto: 'No hay cargas en la escena.' }]); return; }
      const rP = cargas.map((c) => Math.hypot(sonda.x - c.x, sonda.y - c.y, sonda.z - c.z) * CM);
      // Escala del potencial en un punto: Σ|k qᵢ / rᵢ|. Sirve de referencia del error cuando V ≈ 0.
      const escalaV = (p) => cargas.reduce((s, c) => s + (K * Math.abs(c.q * NC)) / (Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) * CM), 0);
      const muestra = cargas.slice(0, 3);
      bloques.push({
        titulo: `Campo eléctrico en P (superposición de ${n} carga${n > 1 ? 's' : ''})`,
        datos: [
          'k = 8{,}988\\times10^{9}\\,\\mathrm{N\\,m^2/C^2}',
          ...muestra.map((c, i) => `q_{${i + 1}}=${tex(c.q, 3)}\\,\\mathrm{nC},\\ r_{${i + 1}}=${tex(rP[i] / CM, 3)}\\,\\mathrm{cm}`),
          ...(n > 3 ? [`\\dots\\ (${n - 3}\\ \\text{más})`] : []),
        ],
        formula: '\\vec E_P=\\sum_i k\\,\\frac{q_i}{r_i^{2}}\\,\\hat r_i',
        reemplazo: muestra.map((c, i) => `|\\vec E_{${i + 1}}|=\\frac{(8{,}988\\times10^{9})(${tex(c.q * NC, 3)})}{(${tex(rP[i], 3)})^2}=${texSI(K * Math.abs(c.q * NC) / rP[i] ** 2, 'V/m', 3)}`).join('\\\\'),
        resultado: `\\vec E_P=(${tex(Ep[0], 3)};\\ ${tex(Ep[1], 3)};\\ ${tex(Ep[2], 3)})\\,\\mathrm{V/m},\\quad |\\vec E_P|=${texSI(magP, 'V/m', 4)}`,
      });
      // verificación: potencial por integral de línea numérica desde el infinito
      const Vnum = potencialNumerico(cargasSI, [sonda.x * CM, sonda.y * CM, sonda.z * CM], [50, 37, 21]);
      bloques.push({
        titulo: 'Potencial en P',
        formula: 'V_P=\\sum_i k\\,\\frac{q_i}{r_i}',
        reemplazo: muestra.map((c, i) => `V_{${i + 1}}=\\frac{(8{,}988\\times10^{9})(${tex(c.q * NC, 3)})}{${tex(rP[i], 3)}}=${texSI(K * c.q * NC / rP[i], 'V', 3)}`).join('\\\\'),
        resultado: `V_P=${texSI(VP, 'V', 4)}`,
        verif: { etiqueta: 'Verificación: V_P = −∫ E·dl desde el infinito (Simpson en tramos geométricos)', sim: Vnum, teo: VP, unidad: 'V', tolerancia: 0.5, escala: escalaV(sonda), escalaNombre: 'Σ|Vᵢ|' },
      });
      if (conf.trabajo) {
        const VB = Ven(puntoB);
        const q0 = 1e-9;
        const Wn = trabajoNumerico(cargasSI, q0, [sonda.x * CM, sonda.y * CM, sonda.z * CM], [puntoB.x * CM, puntoB.y * CM, puntoB.z * CM], 2000);
        bloques.push({
          titulo: 'Trabajo del campo al llevar q₀ = 1 nC de P a B',
          datos: [`V_P=${texSI(VP, 'V', 4)}`, `V_B=${texSI(VB, 'V', 4)}`],
          formula: 'W_{P\\to B}=q_0\\,(V_P-V_B)',
          reemplazo: `W=(1\\times10^{-9})\\,(${tex(VP, 4)}-(${tex(VB, 4)}))`,
          resultado: `W_{P\\to B}=${texSI(q0 * (VP - VB), 'J', 4)}`,
          verif: { etiqueta: 'Verificación: W = q₀ ∫ E·dl por la recta PB', sim: Wn, teo: q0 * (VP - VB), unidad: 'J', tolerancia: 0.5, escala: q0 * (escalaV(sonda) + escalaV(puntoB)), escalaNombre: 'q₀(Σ|Vᵢ(P)| + Σ|Vᵢ(B)|)' },
        });
      }
      cuaderno.mostrar(bloques);
    }

    // ── Dinámica ─────────────────────────────────────
    function lanzarPrueba() {
      prueba.activa = true;
      prueba.x = [sonda.x * CM, sonda.y * CM, sonda.z * CM];
      prueba.v = [0, conf.v0 * CM, 0];
      estela.limpiar();
      pruebaVis.visible = true;
      prueba.E0 = null;
    }

    function pasoDinamica(dt) {
      const moviles = cargas.filter((c) => !c.fija);
      if (!moviles.length) return;
      const m = conf.masa * GR;
      const nsub = 8;
      const h = dt / nsub;
      const acel = () => cargas.map((ci) => {
        let ax = 0, ay = 0, az = 0;
        for (const cj of cargas) {
          if (cj === ci) continue;
          const dx = (ci.x - cj.x) * CM, dy = (ci.y - cj.y) * CM, dz = (ci.z - cj.z) * CM;
          const r2 = dx * dx + dy * dy + dz * dz;
          const r = Math.sqrt(r2);
          const f = (K * ci.q * NC * cj.q * NC) / (r2 * r);
          ax += f * dx; ay += f * dy; az += f * dz;
        }
        return [ax / m, ay / m, az / m];
      });
      for (let s = 0; s < nsub; s++) {
        let a = acel();
        cargas.forEach((c, i) => {
          if (c.fija) return;
          c.v[0] += 0.5 * h * a[i][0]; c.v[1] += 0.5 * h * a[i][1]; c.v[2] += 0.5 * h * a[i][2];
          c.x += (h * c.v[0]) / CM; c.y += (h * c.v[1]) / CM; c.z += (h * c.v[2]) / CM;
        });
        a = acel();
        cargas.forEach((c, i) => {
          if (c.fija) return;
          c.v[0] += 0.5 * h * a[i][0]; c.v[1] += 0.5 * h * a[i][1]; c.v[2] += 0.5 * h * a[i][2];
        });
        // choques (esferas rígidas, coeficiente de restitución 0,7) y paredes
        for (let i = 0; i < cargas.length; i++) {
          const ci = cargas[i];
          for (const eje of ['x', 'y']) {
            if (Math.abs(ci[eje]) > LIM - 1) { ci[eje] = Math.sign(ci[eje]) * (LIM - 1); ci.v[eje === 'x' ? 0 : 1] *= -0.7; }
          }
          for (let j = i + 1; j < cargas.length; j++) {
            const cj = cargas[j];
            const dx = cj.x - ci.x, dy = cj.y - ci.y, dz = cj.z - ci.z;
            const d = Math.hypot(dx, dy, dz), dmin = 2 * RADIO;
            if (d < dmin && d > 0) {
              const nx = dx / d, ny = dy / d, nz = dz / d;
              const vr = (cj.v[0] - ci.v[0]) * nx + (cj.v[1] - ci.v[1]) * ny + (cj.v[2] - ci.v[2]) * nz;
              const wi = ci.fija ? 0 : 1, wj = cj.fija ? 0 : 1;
              if (wi + wj === 0) continue;
              const solape = (dmin - d) / (wi + wj);
              ci.x -= nx * solape * wi; ci.y -= ny * solape * wi; ci.z -= nz * solape * wi;
              cj.x += nx * solape * wj; cj.y += ny * solape * wj; cj.z += nz * solape * wj;
              if (vr < 0) {
                const imp = (-(1 + 0.7) * vr) / (wi + wj);
                ci.v[0] -= imp * nx * wi; ci.v[1] -= imp * ny * wi; ci.v[2] -= imp * nz * wi;
                cj.v[0] += imp * nx * wj; cj.v[1] += imp * ny * wj; cj.v[2] += imp * nz * wj;
                energia0 = null; // el choque inelástico disipa energía: reiniciamos la referencia
              }
            }
          }
        }
      }
      recalcular();
    }

    function energias() {
      const m = conf.masa * GR;
      let Kc = 0;
      for (const c of cargas) if (!c.fija) Kc += 0.5 * m * (c.v[0] ** 2 + c.v[1] ** 2 + c.v[2] ** 2);
      const U = energiaSistema(cargasSI);
      if (energia0 === null) energia0 = Kc + U;
      lecDin.fijar('K', Kc); lecDin.fijar('U', U); lecDin.fijar('T', Kc + U);
      const deriva = energia0 !== 0 ? (100 * Math.abs(Kc + U - energia0)) / Math.abs(energia0) : 0;
      lecDin.fijar('d', deriva, deriva < 0.5 ? 'ok' : 'alerta');
    }

    function pasoPrueba(dt) {
      const qm = 1e-9 / 1e-4; // q0 = 1 nC, m = 0,1 g
      const nsub = 10, h = dt / nsub;
      const B0 = [0, 0, 0];
      for (let s = 0; s < nsub; s++) {
        campoE(cargasSI, prueba.x[0], prueba.x[1], prueba.x[2], E, 0.001);
        pasoBoris(prueba, qm, E, B0, h);
      }
      const p = prueba.x.map((v) => v / CM);
      const choca = cargas.some((c) => Math.hypot(p[0] - c.x, p[1] - c.y, p[2] - c.z) < RADIO);
      if (choca || Math.abs(p[0]) > LIM + 4 || Math.abs(p[1]) > LIM + 4 || Math.abs(p[2]) > 14) { prueba.activa = false; }
      pruebaVis.position.set(p[0], p[1], p[2]);
      estela.agregar(p[0], p[1], p[2]);
    }

    // ── Inicio ───────────────────────────────────────
    cargarPreset(esEjercicio ? 'unica' : 'dipolo');
    bVis.visible = lineaPB.visible = conf.trabajo;
    flechas.malla.visible = false;

    // ── Ejercicio guiado P1-1 ──
    // esfera gaussiana auxiliar centrada en la carga y que pasa por P
    const esfG = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.MeshBasicMaterial({ color: colorNum(0x5eead4), transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }));
    esfG.add(new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(1, 24, 12)), new THREE.LineBasicMaterial({ color: colorNum(0x5eead4), transparent: true, opacity: 0.45 })));
    esfG.visible = false;
    raiz.add(esfG);
    const verEsfera = (si) => { esfG.visible = si; const c0 = cargas[0]; if (c0) { esfG.position.set(c0.x, c0.y, c0.z); esfG.scale.setScalar(Math.max(0.3, sonda.distanceTo(c0.vis.position))); } };
    const q1 = () => cargas[0]?.q ?? 0;
    const rP = () => (cargas[0] ? sonda.distanceTo(cargas[0].vis.position) * CM : 1);
    const vistaE = [[7, -17, 13], [0, 0, 0]];
    const pasos = esEjercicio ? [
      {
        titulo: 'El problema',
        texto: () => `Una carga $q=${tex(q1(), 3)}$ nC está en el origen. Partimos de la primera ecuación de Maxwell, $\\nabla\\cdot\\vec E=\\rho/\\varepsilon_0$, para obtener el campo, el potencial y el trabajo. La sonda $P$ y el punto $B$ se pueden arrastrar.`,
        camara: vistaE, alEntrar: () => verEsfera(false),
      },
      {
        titulo: '1 · Teorema de la divergencia: ley de Gauss',
        texto: () => `Integrando sobre el volumen y aplicando el teorema de la divergencia: $$\\oint_S\\vec E\\cdot d\\vec A=\\frac{q}{\\varepsilon_0}$$ Elegimos como superficie una esfera centrada en $q$ que pasa por $P$ (radio $r=${tex(rP() / CM, 3)}$ cm). Por simetría, $\\vec E$ es radial y de igual módulo en toda la esfera.`,
        camara: [[8, -14, 10], [0, 0, 0]], alEntrar: () => verEsfera(true),
      },
      {
        titulo: '2 · Ley de Coulomb y campo eléctrico',
        texto: () => `$$E\\,(4\\pi r^2)=\\frac{q}{\\varepsilon_0}\\;\\Rightarrow\\;E=\\frac{1}{4\\pi\\varepsilon_0}\\frac{q}{r^2}=${texSI((K * Math.abs(q1()) * NC) / rP() ** 2, 'V/m', 4)}$$ y la fuerza sobre una carga de prueba es $\\vec F=q_0\\vec E$: la ley de Coulomb. La flecha en $P$ muestra $\\vec E$.`,
        camara: [[sonda.x + 4, sonda.y - 9, 6], [sonda.x * 0.6, sonda.y * 0.6, 0]], alEntrar: () => verEsfera(true),
      },
      {
        titulo: '3 · Potencial eléctrico',
        texto: () => `Como $\\nabla\\times\\vec E=0$, el campo deriva de un potencial: $\\vec E=-\\nabla V$. Con $V(\\infty)=0$: $$V(r)=\\frac{1}{4\\pi\\varepsilon_0}\\frac{q}{r}\\;\\Rightarrow\\;V_P=${texSI(Ven(sonda), 'V', 4)}$$ La esfera gaussiana es también una <b>equipotencial</b>: los círculos del mapa de colores.`,
        camara: [[2, -6, 22], [0, 0, 0]], alEntrar: () => verEsfera(true),
      },
      {
        titulo: '4 · Trabajo del campo de P a B',
        texto: () => `$$W_{P\\to B}=q_0\\,(V_P-V_B)=(10^{-9})(${tex(Ven(sonda), 4)}-${tex(Ven(puntoB), 4)})=${texSI(1e-9 * (Ven(sonda) - Ven(puntoB)), 'J', 4)}$$ No depende del camino. El simulador lo comprueba integrando $q_0\\int\\vec E\\cdot d\\vec l$ a lo largo de la recta discontinua (resultado en el cuaderno).`,
        camara: [[6, -15, 10], [5, 1.2, 0]], alEntrar: () => { verEsfera(false); bVis.visible = lineaPB.visible = conf.trabajo = true; recalcular(); },
      },
      {
        titulo: 'Compruébalo tú',
        texto: 'Arrastra $P$ o $B$, o cambia $q$: el cuaderno recalcula $E$, $V$ y $W$, y las verificaciones numéricas (integral de línea con Simpson) siguen coincidiendo con las fórmulas. Si $P$ y $B$ están a la misma distancia de $q$, el trabajo es cero.',
        camara: vistaE, alEntrar: () => { verEsfera(false); ctx.panel.mostrarHoja('cuaderno'); },
      },
    ] : null;

    return {
      pasos,
      alCerrarGuia: () => verEsfera(false),
      actualizar(dt) {
        const h = dt * conf.escalaT;
        if (h > 0) {
          tSim += h;
          if (conf.dinamica) pasoDinamica(h);
          if (prueba.activa) pasoPrueba(h);
        }
        if (pendiente) { pendiente = false; rehacer(); }
        if (conf.flujo && flujo.visible) flujo.actualizar(dt, 3.2);
        sondaVis.userData.anillo.rotation.x += dt * 1.2;
        energias();
        hud.tiempo(conf.dinamica || prueba.activa ? textoTiempo(tSim, conf.escalaT) : '');
      },
      destruir() { flechaE.dispose(); },
    };
  },
};
