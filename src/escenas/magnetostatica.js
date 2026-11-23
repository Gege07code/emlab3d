// Escena 3 · Campo magnético de corrientes (ley de Biot–Savart, exacta por tramos).
// Fuentes: hilo recto, dos hilos paralelos, espira, solenoide, bobinas de Helmholtz y anti-Helmholtz.
// Unidades de escena: 1 unidad = 1 cm.

import * as THREE from 'three';
import { abrirEnLaboratorio } from '../lab/abrir.js';
import {
  crearConductor, unirConductores, campoB, puntosEspira, puntosSolenoide, puntosRecta, analitico,
} from '../fisica/magnetostatica.js';
import { MU0, GAMMA_PROTON } from '../fisica/constantes.js';
import { trazarLinea } from '../fisica/integradores.js';
import { LineasCampo, MapaPlano, FlujoParticulas, CampoFlechas } from '../visual/campos.js';
import { Flecha, crearTubo, materiales, crearEtiqueta } from '../visual/objetos.js';
import { escalaLog, mapaGlaciar } from '../visual/colores.js';
import { marcasLog } from '../nucleo/barracolor.js';
import { rampaB, crearSonda } from './comun.js';
import { tex, texSI, fmt, fmtSI } from '../nucleo/formato.js';
import { textoConFormulas } from '../nucleo/ui.js';

const CM = 0.01;
const LIM = 14;

const FUENTES = {
  hilo: 'Hilo recto',
  doshilos: 'Dos hilos paralelos',
  espira: 'Espira circular',
  solenoide: 'Solenoide',
  helmholtz: 'Bobinas de Helmholtz',
  antihelmholtz: 'Bobinas anti-Helmholtz (gradiente)',
};

export default {
  id: 'magnetostatica',
  grupo: 'magneto',
  corto: 'Campo de corrientes',
  subtitulo: 'Biot–Savart · Ampère',
  titulo: 'Campo magnético de corrientes',
  tema: 'Tema 3 · Campos cuasiestáticos: ley de Biot–Savart',
  resumen: 'Hilos, espiras, solenoides y bobinas de Helmholtz con líneas de B en 3D, mapa de |B| y comparación con las fórmulas del curso.',

  crear(ctx, op = {}) {
    const { raiz, panel, hud } = ctx;
    ctx.unidad('cm', 0.01);
    ctx.rejilla({ paso: 1, radio: 16 });
    ctx.enfocar([16, -20, 12], [0, 0, 0]);
    hud.leyenda([
      { color: '#c87533', texto: 'Conductor' }, { color: '#fbbf24', texto: 'Corriente I' },
      { color: '#38bdf8', texto: 'Línea de campo B', linea: true }, { color: '#ffffff', texto: 'Sonda P' },
    ]);

    const conf = {
      fuente: op.fuente ?? 'espira', I: 10, I2: 10, mismoSentido: false, R: 4, N: 20, L: 12, d: 6,
      lineas: true, flujo: true, mapa: true, flechas: false,
    };
    let cond = null;           // conductor para el cálculo (todos los tramos)
    let caminos = [];          // poligonales para dibujar
    const sonda = new THREE.Vector3(0, 0, 0);

    // ── Objetos ──────────────────────────────────────
    const grupoCond = new THREE.Group();
    const matCobre = materiales.cobre();
    const corriente = new FlujoParticulas(1500, { tam: 0.9, escala: 240 });
    const lineas = new LineasCampo({ ancho: 2, puntas: true });
    const flujo = new FlujoParticulas(1800, { tam: 1, escala: 240 });
    const mapa = new MapaPlano({ ancho: 2 * LIM, alto: 2 * LIM, res: 140, tipo: 2, niveles: 10, opacidad: 0.62 });
    mapa.rotation.x = Math.PI / 2; // plano xz (corte vertical que contiene el eje)
    const flechas = new CampoFlechas(700, { color: 0x38bdf8 });
    const sondaVis = crearSonda(0xffffff);
    sondaVis.add(crearEtiqueta('P', 'tenue'));
    const flechaB = new Flecha(0xbfeaff, 1.2);
    const flechasF = [new Flecha(0xfbbf24, 1.3), new Flecha(0xfbbf24, 1.3)];
    raiz.add(mapa, grupoCond, corriente, lineas, flujo, flechas.malla, sondaVis, flechaB, ...flechasF);

    // ── Panel ────────────────────────────────────────
    const sF = panel.seccion('Fuente de corriente');
    sF.selector({ etiqueta: 'Configuración', desplegable: true, opciones: Object.entries(FUENTES).map(([valor, texto]) => ({ valor, texto })),
      valor: conf.fuente, alCambiar: (v) => { conf.fuente = v; ajustarControles(); colocarSonda(); construir(); } });
    sF.botones([{
      texto: 'Abrir en el laboratorio libre', titulo: 'Seguir con estas corrientes en el laboratorio (brújulas, lazo de Ampère, espira de Faraday…)',
      alHacerClic: () => {
        const f = conf.fuente, I = conf.I, R = conf.R * CM, o = [];
        const hilo = (id, x, corr) => o.push({ id, tipo: 'hilo', visible: true, props: { I: corr, a: [x, 0, -0.3], b: [x, 0, 0.3] } });
        const espira = (id, z, corr) => o.push({ id, tipo: 'espira', visible: true, props: { I: corr, forma: 'circular', R, c: [0, 0, z], n: [0, 0, 1] } });
        if (f === 'hilo') hilo('H1', 0, I);
        if (f === 'doshilos') { hilo('H1', -(conf.d * CM) / 2, I); hilo('H2', (conf.d * CM) / 2, conf.mismoSentido ? conf.I2 : -conf.I2); }
        if (f === 'espira') espira('S1', 0, I);
        if (f === 'solenoide') o.push({ id: 'N1', tipo: 'solenoide', visible: true, props: { I, N: conf.N, R, L: conf.L * CM, c: [0, 0, 0], n: [0, 0, 1] } });
        if (f === 'helmholtz' || f === 'antihelmholtz') { espira('S1', -R / 2, conf.N * I); espira('S2', R / 2, (f === 'helmholtz' ? 1 : -1) * conf.N * I); }
        o.push({ id: 'P1', tipo: 'sonda', visible: true, props: { p: [sonda.x * CM, sonda.y * CM, sonda.z * CM] } });
        o.push({ id: 'Bj1', tipo: 'brujula', visible: true, props: { rejilla: '9', tam: 0.2, p: [0, 0, -0.05] } });
        abrirEnLaboratorio(o);
      },
    }]);
    const sI = sF.deslizador({ etiqueta: 'Corriente I', min: 0.1, max: 50, valor: conf.I, log: true, unidad: 'A', alCambiar: (v) => { conf.I = v; construir(); } });
    const sI2 = sF.deslizador({ etiqueta: 'Corriente del 2.º hilo I₂', min: 0.1, max: 50, valor: conf.I2, log: true, unidad: 'A', alCambiar: (v) => { conf.I2 = v; construir(); } });
    const swS = sF.interruptor({ etiqueta: 'Corrientes en el mismo sentido', valor: conf.mismoSentido, alCambiar: (v) => { conf.mismoSentido = v; construir(); } });
    const sR = sF.deslizador({ etiqueta: 'Radio R', min: 1, max: 8, paso: 0.1, valor: conf.R, unidad: 'cm', alCambiar: (v) => { conf.R = v; colocarSonda(); construir(); } });
    const sN = sF.deslizador({ etiqueta: 'Número de vueltas N', min: 1, max: 60, paso: 1, valor: conf.N, unidad: '', alCambiar: (v) => { conf.N = v; construir(); } });
    const sL = sF.deslizador({ etiqueta: 'Longitud del solenoide L', min: 2, max: 24, paso: 0.5, valor: conf.L, unidad: 'cm', alCambiar: (v) => { conf.L = v; construir(); } });
    const sD = sF.deslizador({ etiqueta: 'Separación d', min: 1.5, max: 14, paso: 0.1, valor: conf.d, unidad: 'cm', alCambiar: (v) => { conf.d = v; colocarSonda(); construir(); } });
    const notaF = sF.nota('');

    const sV = panel.seccion('Visualización');
    sV.interruptor({ etiqueta: 'Líneas de campo B', valor: true, alCambiar: (v) => { conf.lineas = v; lineas.visible = v; flujo.visible = v && conf.flujo; if (v) construir(); } });
    sV.interruptor({ etiqueta: 'Flujo animado', valor: true, alCambiar: (v) => { conf.flujo = v; flujo.visible = v && conf.lineas; } });
    sV.interruptor({ etiqueta: 'Mapa de |B| en el corte (plano xz)', valor: true, alCambiar: (v) => { conf.mapa = v; mapa.visible = v; if (v) construir(); else hud.barraColor(null); } });
    sV.interruptor({ etiqueta: 'Flechas de B en el corte', valor: false, alCambiar: (v) => { conf.flechas = v; flechas.malla.visible = v; if (v) construir(); } });
    sV.nota('El cálculo usa la ley de Biot–Savart en forma cerrada para cada tramo recto del conductor, así que el campo es exacto para la geometría dibujada.');

    const sP = panel.seccion('Sonda P (arrástrala en el plano xz)');
    const lec = sP.lecturas([
      { id: 'pos', etiqueta: 'Posición de P' },
      { id: 'Bx', etiqueta: 'B<sub>x</sub>', unidad: 'T' }, { id: 'By', etiqueta: 'B<sub>y</sub>', unidad: 'T' },
      { id: 'Bz', etiqueta: 'B<sub>z</sub>', unidad: 'T' }, { id: 'B', etiqueta: '|B| (Biot–Savart)', unidad: 'T' },
      { id: 'G', etiqueta: '|B| en gauss', unidad: 'G', si: false },
      { id: 'F', etiqueta: 'Fuerza por unidad de longitud', unidad: 'N/m' },
      { id: 'larmor', etiqueta: 'Frecuencia de Larmor (¹H)', unidad: 'Hz' },
    ]);
    const gEje = sP.grafica({ alto: 160, ejeX: { etiqueta: 'z [cm]' }, ejeY: { etiqueta: 'Bz', unidad: 'T' } });
    const sC = panel.seccion('Cálculo (cuaderno)');
    const cuaderno = sC.cuaderno();

    ctx.interaccion.agregar(sondaVis, {
      plano: 'xz',
      alArrastrar: (p) => { sonda.set(THREE.MathUtils.clamp(p.x, -LIM, LIM), 0, THREE.MathUtils.clamp(p.z, -LIM, LIM)); medir(); },
    });

    function ajustarControles() {
      const f = conf.fuente;
      sR.el.hidden = !['espira', 'solenoide', 'helmholtz', 'antihelmholtz'].includes(f);
      sN.el.hidden = !['solenoide', 'helmholtz', 'antihelmholtz'].includes(f);
      sL.el.hidden = f !== 'solenoide';
      sD.el.hidden = f !== 'doshilos';
      sI2.el.hidden = f !== 'doshilos';
      swS.el.hidden = f !== 'doshilos';
      lec.mostrar('F', f === 'doshilos');
      lec.mostrar('larmor', f === 'helmholtz' || f === 'solenoide');
      notaF.innerHTML = textoConFormulas({
        hilo: 'Hilo de 60 cm (prácticamente infinito frente a la escena). Las líneas de B son circunferencias: ley de Ampère.',
        doshilos: 'Dos hilos paralelos al eje $z$. Con corrientes en el mismo sentido se atraen; en sentidos opuestos se repelen.',
        espira: 'Espira de 96 tramos en el plano $xy$. La corriente circula en sentido antihorario visto desde $+z$.',
        solenoide: 'Hélice real (no espiras ideales): se ve cómo el campo se escapa por los extremos.',
        helmholtz: 'Dos bobinas separadas una distancia igual a su radio: campo casi uniforme en el centro. Es el principio del imán de un resonador magnético (RMN).',
        antihelmholtz: 'Corrientes opuestas: B = 0 en el centro y crece linealmente. Así funcionan las bobinas de gradiente de la resonancia magnética.',
      }[f]);
    }

    function colocarSonda() {
      const f = conf.fuente;
      if (f === 'hilo') sonda.set(4, 0, 0);
      else if (f === 'doshilos') sonda.set(0, 0, 0);
      else if (f === 'antihelmholtz') sonda.set(0, 0, conf.R * 0.35);
      else sonda.set(0, 0, 0);
    }

    // ── Construcción de la geometría y del conductor ──
    let pendiente = false;
    function construir() { pendiente = true; }
    function construirAhora() {
      pendiente = false;
      for (const c of [...grupoCond.children]) { c.geometry?.dispose(); grupoCond.remove(c); }
      const f = conf.fuente, I = conf.I, R = conf.R * CM;
      const partes = [];
      caminos = [];
      const agregar = (pts, corr, cerrado, radioTubo = 0.12) => {
        partes.push(crearConductor(pts, corr, cerrado));
        const cm = Array.from(pts, (v) => v / CM);
        caminos.push({ puntos: cerrado ? [...cm, cm[0], cm[1], cm[2]] : cm, I: corr, cerrado });
        grupoCond.add(crearTubo(cerrado ? [...cm, cm[0], cm[1], cm[2]] : cm, radioTubo, matCobre, { segmentos: Math.min(2400, cm.length * 2) }));
      };
      if (f === 'hilo') agregar(puntosRecta([0, 0, -0.3], [0, 0, 0.3]), I, false, 0.16);
      if (f === 'doshilos') {
        const d = conf.d * CM / 2;
        agregar(puntosRecta([-d, 0, -0.3], [-d, 0, 0.3]), I, false, 0.16);
        const I2 = conf.mismoSentido ? conf.I2 : -conf.I2;
        // el segundo hilo siempre se dibuja de abajo hacia arriba; el signo va en la corriente
        agregar(puntosRecta([d, 0, -0.3], [d, 0, 0.3]), I2, false, 0.16);
      }
      if (f === 'espira') agregar(puntosEspira(R, 0, 96), I, true, 0.14);
      if (f === 'solenoide') agregar(puntosSolenoide(R, conf.L * CM, conf.N, conf.N > 30 ? 20 : 28), I, false, 0.09);
      if (f === 'helmholtz' || f === 'antihelmholtz') {
        // cada bobina: N vueltas concentradas (una espira con corriente N·I)
        agregar(puntosEspira(R, -R / 2, 72), conf.N * I, true, 0.22);
        agregar(puntosEspira(R, R / 2, 72), (f === 'helmholtz' ? 1 : -1) * conf.N * I, true, 0.22);
      }
      cond = unirConductores(partes);

      // partículas de corriente sobre el conductor (convención: sentido de la corriente convencional)
      corriente.fijarCaminos(caminos.map((c) => {
        const p = c.I >= 0 ? c.puntos : invertir(c.puntos);
        return { puntos: p, magnitudes: p.map(() => 1), motivo: c.cerrado ? 'cerrada' : '' };
      }), { densidad: f === 'solenoide' ? 0.6 : 2.2, colorFn: () => [1, 0.78, 0.25], vmin: 0.5, vmax: 1 });

      trazarCampo();
      medir();
    }
    const invertir = (p) => { const o = []; for (let i = p.length / 3 - 1; i >= 0; i--) o.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); return o; };

    const Bt = [0, 0, 0];
    const campoCm = (x, y, z, o) => campoB(cond, x * CM, y * CM, z * CM, o);

    function semillas() {
      const f = conf.fuente, R = conf.R;
      const s = [];
      if (f === 'hilo') { for (const z of [-7, 0, 7]) for (const d of [1.2, 2.6, 4.5, 7, 10.5]) s.push([d, 0, z]); }
      else if (f === 'doshilos') {
        const d = conf.d / 2;
        for (const z of [-6, 0, 6]) for (const x of [-d - 5, -d - 2.5, -d - 1, -d + 1.1, 0.01, d - 1.1, d + 1, d + 2.5, d + 5, -d + 2.2, d - 2.2]) s.push([x, 0.001, z]);
      } else if (f === 'solenoide') {
        for (const x of [-0.6, -0.36, -0.12, 0.12, 0.36, 0.6]) s.push([x * R, 0, 0]);
        for (const y of [-0.6, 0.6]) s.push([0, y * R, 0]);
      } else if (f === 'antihelmholtz') {
        for (const x of [-0.8, -0.5, -0.25, 0.25, 0.5, 0.8]) for (const z of [-0.5, 0.5]) s.push([x * R, 0, z * R]);
      } else {
        for (const x of [-0.85, -0.6, -0.35, -0.1, 0.1, 0.35, 0.6, 0.85]) s.push([x * R, 0, 0]);
        for (const y of [-0.55, 0.55]) s.push([0, y * R, 0]);
        if (f === 'espira') for (const x of [1.25, 1.6, -1.25, -1.6]) s.push([x * R, 0, 0]);
      }
      return s;
    }

    function trazarCampo() {
      if (conf.lineas) {
        const lista = [];
        const paso = conf.fuente === 'solenoide' ? 0.12 : 0.09;
        const opT = { paso, maxPasos: 900, limite: LIM, cerrar: 0.18 };
        for (const p0 of semillas()) {
          const ida = trazarLinea(campoCm, p0, +1, opT);
          if (ida.motivo === 'cerrada') { lista.push(ida); continue; }
          const vuelta = trazarLinea(campoCm, p0, -1, opT);
          const pts = invertir(vuelta.puntos).concat(ida.puntos.slice(3));
          const mags = vuelta.magnitudes.slice().reverse().concat(ida.magnitudes.slice(1));
          lista.push({ puntos: pts, magnitudes: mags, motivo: 'abierta' });
        }
        const Bref = Math.max(1e-9, referenciaB());
        lineas.fijar(lista, (m) => rampaB(escalaLog(m, Bref / 200, Bref * 2)), { cada: 2.4, tamPunta: 1.1 });
        flujo.fijarCaminos(lista, { densidad: 1.1, colorFn: (t) => rampaB(0.4 + 0.6 * t), vmin: Bref / 200, vmax: Bref * 2 });
      }
      if (conf.mapa) {
        const Bref = referenciaB();
        mapa.actualizar((u, v) => {
          const x = (u - 0.5) * 2 * LIM, z = (v - 0.5) * 2 * LIM;
          campoCm(x, 0, z, Bt);
          return escalaLog(Math.hypot(Bt[0], Bt[1], Bt[2]), Bref / 100, Bref * 3);
        });
        hud.barraColor({ titulo: '|B| en el plano xz', mapa: mapaGlaciar, marcas: marcasLog(Bref / 100, Bref * 3, 'T') });
      } else hud.barraColor(null);
      if (conf.flechas) {
        const pos = [], vec = [];
        for (let x = -LIM + 1; x <= LIM - 1; x += 1.4) {
          for (let z = -LIM + 1; z <= LIM - 1; z += 1.4) {
            campoCm(x, 0, z, Bt);
            pos.push(x, 0, z); vec.push(Bt[0], Bt[1], Bt[2]);
          }
        }
        const Bref = referenciaB();
        flechas.actualizar(pos, vec, { longitud: 1.1, vmin: Bref / 100, vmax: Bref * 2, modo: 'fija' });
      }
    }

    /** Campo característico de la configuración (para escalar colores). */
    function referenciaB() {
      const f = conf.fuente, R = conf.R * CM, I = conf.I;
      if (f === 'hilo' || f === 'doshilos') return analitico.hilo(I, 0.02);
      if (f === 'espira') return analitico.espiraEje(I, R, 0);
      if (f === 'solenoide') return analitico.solenoideEje(conf.N, I, conf.L * CM, R, 0);
      return analitico.helmholtzCentro(conf.N, I, R);
    }

    function analiticoEn(p) {
      // devuelve { valor, formula, reemplazo, etiqueta } si P está donde hay fórmula del curso
      const f = conf.fuente, I = conf.I, R = conf.R * CM;
      const x = p.x * CM, z = p.z * CM;
      const enEje = Math.abs(p.x) < 0.05;
      if (f === 'hilo') {
        const d = Math.abs(x);
        return { valor: analitico.hilo(I, d), comp: 'mag', formula: 'B=\\dfrac{\\mu_0 I}{2\\pi d}', reemplazo: `B=\\dfrac{(4\\pi\\times10^{-7})(${tex(I, 3)})}{2\\pi(${tex(d, 3)})}`, ley: 'Ampère / hilo infinito' };
      }
      if (f === 'espira' && enEje) {
        return { valor: analitico.espiraEje(I, R, z), comp: 'z', formula: 'B_z=\\dfrac{\\mu_0 I R^2}{2\\,(R^2+z^2)^{3/2}}', reemplazo: `B_z=\\dfrac{(4\\pi\\times10^{-7})(${tex(I, 3)})(${tex(R, 3)})^2}{2\\,((${tex(R, 3)})^2+(${tex(z, 3)})^2)^{3/2}}`, ley: 'espira, sobre el eje' };
      }
      if (f === 'solenoide' && enEje) {
        const L = conf.L * CM;
        return { valor: analitico.solenoideEje(conf.N, I, L, R, z), comp: 'z', formula: 'B_z=\\dfrac{\\mu_0 n I}{2}\\left[\\dfrac{z+L/2}{\\sqrt{R^2+(z+L/2)^2}}-\\dfrac{z-L/2}{\\sqrt{R^2+(z-L/2)^2}}\\right]', reemplazo: `n=\\dfrac{N}{L}=\\dfrac{${conf.N}}{${tex(L, 3)}}=${tex(conf.N / L, 4)}\\,\\mathrm{vueltas/m}`, ley: 'solenoide finito, sobre el eje' };
      }
      if ((f === 'helmholtz' || f === 'antihelmholtz') && enEje) {
        const s = f === 'helmholtz' ? 1 : -1;
        const v = analitico.espiraEje(conf.N * I, R, z + R / 2) + s * analitico.espiraEje(conf.N * I, R, z - R / 2);
        return { valor: v, comp: 'z', formula: `B_z=\\dfrac{\\mu_0 N I R^2}{2}\\left[\\dfrac{1}{(R^2+(z+R/2)^2)^{3/2}}${s > 0 ? '+' : '-'}\\dfrac{1}{(R^2+(z-R/2)^2)^{3/2}}\\right]`, reemplazo: f === 'helmholtz' ? `B_{centro}=\\left(\\tfrac{4}{5}\\right)^{3/2}\\dfrac{\\mu_0 N I}{R}=${texSI(analitico.helmholtzCentro(conf.N, I, R), 'T', 4)}` : '', ley: 'dos espiras, sobre el eje' };
      }
      if (f === 'doshilos') {
        return null;
      }
      return null;
    }

    function medir() {
      if (!cond) return;
      sondaVis.position.copy(sonda);
      campoCm(sonda.x, sonda.y, sonda.z, Bt);
      const Bp = [Bt[0], Bt[1], Bt[2]];
      const B = Math.hypot(Bt[0], Bt[1], Bt[2]);
      const Bref = referenciaB();
      flechaB.fijar(sonda, new THREE.Vector3(Bt[0], Bt[1], Bt[2]), 0.6 + 2.8 * escalaLog(B, Bref / 100, Bref * 2));
      lec.fijar('pos', `(${fmt(sonda.x, 3)}; ${fmt(sonda.y, 3)}; ${fmt(sonda.z, 3)}) cm`);
      lec.fijar('Bx', Bt[0]); lec.fijar('By', Bt[1]); lec.fijar('Bz', Bt[2]); lec.fijar('B', B);
      lec.fijar('G', B * 1e4);
      hud.sonda(`Sonda P (${fmt(sonda.x, 3)}; ${fmt(sonda.y, 3)}; ${fmt(sonda.z, 3)}) cm  ·  |B| = ${fmtSI(B, 'T', 4)}  ·  Bz = ${fmtSI(Bt[2], 'T', 4)}`);
      lec.fijar('larmor', GAMMA_PROTON * B);

      // fuerza entre hilos
      const f = conf.fuente;
      flechasF.forEach((x) => { x.visible = false; });
      if (f === 'doshilos') {
        const d = conf.d * CM;
        const I2 = conf.mismoSentido ? conf.I2 : -conf.I2;
        const FL = (MU0 * conf.I * I2) / (2 * Math.PI * d); // > 0 atracción
        lec.fijar('F', Math.abs(FL));
        const largo = 1 + 2.5 * Math.min(1, Math.abs(FL) / 2e-3);
        const s = FL > 0 ? 1 : -1;
        flechasF[0].fijar(new THREE.Vector3(-conf.d / 2, 0, 3), new THREE.Vector3(s, 0, 0), largo);
        flechasF[1].fijar(new THREE.Vector3(conf.d / 2, 0, 3), new THREE.Vector3(-s, 0, 0), largo);
      }

      // gráfica sobre el eje
      const datosN = [], datosA = [];
      if (f === 'hilo' || f === 'doshilos') {
        gEje.op.ejeX.etiqueta = 'x [cm]'; gEje.op.ejeY.etiqueta = f === 'hilo' ? '|B|' : 'By';
        for (let i = 0; i <= 160; i++) {
          const x = -LIM + (2 * LIM * i) / 160;
          campoCm(x, 0, 0, Bt);
          const cerca = f === 'hilo' ? Math.abs(x) < 0.3 : Math.abs(Math.abs(x) - conf.d / 2) < 0.3;
          datosN.push([x, cerca ? NaN : f === 'hilo' ? Math.hypot(...Bt) : Bt[1]]);
          if (f === 'hilo') datosA.push([x, Math.abs(x) < 0.3 ? NaN : analitico.hilo(conf.I, Math.abs(x) * CM)]);
        }
        gEje.marcaX(sonda.x, '#ffffff');
      } else {
        gEje.op.ejeX.etiqueta = 'z [cm] (sobre el eje)'; gEje.op.ejeY.etiqueta = 'Bz';
        for (let i = 0; i <= 160; i++) {
          const z = -LIM + (2 * LIM * i) / 160;
          campoCm(0, 0, z, Bt);
          datosN.push([z, Bt[2]]);
          const a = analiticoEn({ x: 0, z });
          if (a) datosA.push([z, a.valor]);
        }
        gEje.marcaX(sonda.z, '#ffffff');
      }
      gEje.serie('Biot–Savart numérico', datosN, { color: '#38bdf8' });
      if (datosA.length) gEje.serie('Fórmula analítica', datosA, { color: '#ffffff', estilo: 'discontinua', ancho: 1.5 });
      else gEje.quitarSerie('Fórmula analítica');

      // cuaderno
      const bl = [{
        titulo: 'Ley de Biot–Savart',
        texto: 'El programa suma el aporte de cada tramo recto del conductor con la forma cerrada exacta del tramo:',
        formula: '\\vec B(\\vec r)=\\frac{\\mu_0}{4\\pi}\\oint\\frac{I\\,d\\vec l\\times(\\vec r-\\vec r^{\\,\\prime})}{|\\vec r-\\vec r^{\\,\\prime}|^3}',
        datos: [`\\text{tramos}=${cond.I.length}`, `I=${tex(conf.I, 3)}\\,\\mathrm{A}`],
      }];
      const a = analiticoEn(sonda);
      if (a) {
        const sim = a.comp === 'z' ? Bp[2] : B;
        bl.push({
          titulo: `Fórmula del curso (${a.ley})`,
          formula: a.formula,
          reemplazo: a.reemplazo || undefined,
          resultado: `B=${texSI(a.valor, 'T', 4)}`,
          verif: { etiqueta: 'Verificación: Biot–Savart numérico vs fórmula', sim, teo: a.valor, unidad: 'T', tolerancia: f === 'hilo' ? 1 : 0.5 },
        });
      } else if (f === 'doshilos') {
        const d = conf.d * CM;
        const I2 = conf.mismoSentido ? conf.I2 : -conf.I2;
        const FL = (MU0 * conf.I * I2) / (2 * Math.PI * d);
        // verificación: fuerza por Biot–Savart (campo del hilo 1 en la posición del hilo 2)
        const solo1 = crearConductor(puntosRecta([-d / 2, 0, -0.3], [-d / 2, 0, 0.3]), conf.I);
        campoB(solo1, d / 2, 0, 0, Bt);
        const Fnum = I2 * Bt[1]; // |I dl × B| por unidad de longitud con dl = ẑ: F_x = −I2 B_y
        bl.push({
          titulo: 'Fuerza entre dos hilos paralelos',
          datos: [`I_1=${tex(conf.I, 3)}\\,\\mathrm{A}`, `I_2=${tex(I2, 3)}\\,\\mathrm{A}`, `d=${tex(d, 3)}\\,\\mathrm{m}`],
          formula: '\\frac{F}{L}=\\frac{\\mu_0 I_1 I_2}{2\\pi d}',
          reemplazo: `\\frac{F}{L}=\\frac{(4\\pi\\times10^{-7})(${tex(conf.I, 3)})(${tex(I2, 3)})}{2\\pi(${tex(d, 3)})}`,
          resultado: `\\frac{F}{L}=${texSI(Math.abs(FL), 'N/m', 4)}\\ (${FL > 0 ? '\\text{atracción}' : '\\text{repulsión}'})`,
          verif: { etiqueta: 'Verificación: I₂ × B₁ con B₁ por Biot–Savart', sim: Math.abs(Fnum), teo: Math.abs(FL), unidad: 'N/m', tolerancia: 1 },
        });
      } else {
        bl.push({ texto: 'Lleva la sonda $P$ al eje ($x=0$) para comparar con la fórmula analítica del curso; fuera del eje solo existe la solución numérica.' });
      }
      if (f === 'helmholtz') {
        bl.push({
          titulo: 'Aplicación: resonancia magnética',
          texto: 'Los protones del agua precesan en un campo $B$ a la frecuencia de Larmor. Con este campo central:',
          formula: 'f_L=\\frac{\\gamma}{2\\pi}B=(42{,}58\\ \\mathrm{MHz/T})\\,B',
          resultado: `f_L=${texSI(GAMMA_PROTON * analitico.helmholtzCentro(conf.N, conf.I, conf.R * CM), 'Hz', 4)}`,
        });
      }
      cuaderno.mostrar(bl);
    }

    ajustarControles();
    colocarSonda();
    construirAhora();
    lineas.visible = conf.lineas; mapa.visible = conf.mapa; flechas.malla.visible = conf.flechas;

    return {
      actualizar(dt) {
        if (pendiente) construirAhora();
        corriente.actualizar(dt, 2.2);
        if (flujo.visible) flujo.actualizar(dt, 3);
        sondaVis.userData.anillo.rotation.x += dt * 1.2;
      },
    };
  },
};
