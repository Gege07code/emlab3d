// Escena · Ondas electromagnéticas planas: E, B y vector de Poynting en 3D.
// Superposición de dos ondas (Práctica 1, Ej. 5) y propagación en dieléctricos y conductores.

import * as THREE from 'three';
import { EPS0, MU0, C, ETA0 } from '../fisica/constantes.js';
import { CampoFlechas, nuevoMaterialLinea } from '../visual/campos.js';
import { crearEtiqueta } from '../visual/objetos.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { tex, texSI, fmt, fmtSI } from '../nucleo/formato.js';

const NX = 121;          // puntos a lo largo del eje de propagación
const XMAX = 12;         // semilongitud en unidades de escena
const LAMBDA_ESC = 8;    // una longitud de onda = 8 unidades de escena
const AMP = 3.2;         // amplitud visual máxima
const F_VIS = 0.45;      // oscilaciones por segundo en pantalla

const MEDIOS = {
  vacio: { texto: 'Vacío', er: 1, s: 0 },
  vidrio: { texto: 'Dieléctrico (εr = 16)', er: 16, s: 0 },
  mar: { texto: 'Agua de mar (σ = 4 S/m)', er: 81, s: 4 },
  cobre: { texto: 'Cobre (σ = 5,8×10⁷ S/m)', er: 1, s: 5.8e7 },
};

/** Constantes de propagación de un medio (μ = μ0): α, β, |η| y fase de η. */
function propagacion(f, er, s) {
  const w = 2 * Math.PI * f, e = er * EPS0;
  const q = s / (w * e);
  const r = Math.sqrt(1 + q * q);
  const alfa = w * Math.sqrt((MU0 * e) / 2) * Math.sqrt(r - 1);
  const beta = w * Math.sqrt((MU0 * e) / 2) * Math.sqrt(r + 1);
  const eta = Math.sqrt(MU0 / e) / Math.sqrt(r);
  const fase = 0.5 * Math.atan(q);
  return { w, alfa, beta, eta, fase, q };
}

function cinta(color, opacidad) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NX * 2 * 3), 3));
  const idx = [];
  for (let i = 0; i < NX - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setIndex(idx);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacidad, side: THREE.DoubleSide, depthWrite: false }));
  m.frustumCulled = false;
  return m;
}

function curva(color, ancho, opacidad = 1, discontinua = false) {
  const g = new LineGeometry();
  g.setPositions(new Float32Array(NX * 3));
  const m = nuevoMaterialLinea({ color, linewidth: ancho, transparent: opacidad < 1, opacity: opacidad, dashed: discontinua, dashSize: 0.3, gapSize: 0.2 });
  const l = new Line2(g, m);
  l.frustumCulled = false;
  return l;
}

export default {
  id: 'ondas',
  grupo: 'ondas',
  corto: 'Ondas planas',
  subtitulo: 'E, B y Poynting',
  titulo: 'Ondas electromagnéticas planas y vector de Poynting',
  tema: 'Tema 6 · Ondas planas, superposición y medios con pérdidas',
  resumen: 'Onda plana con E y B en 3D, polarización, atenuación en conductores e interferencia de dos ondas con su intensidad.',

  crear(ctx, op = {}) {
    const { raiz, panel, hud } = ctx;
    ctx.unidad('λ/8', 0);
    ctx.rejilla({ paso: 1, radio: 14, z: -4.5 });
    ctx.enfocar([4, -19, 9], [0, 0, 0]);
    hud.leyenda([
      { color: '#ff7a45', texto: 'Campo E' }, { color: '#38bdf8', texto: 'Campo B' }, { color: '#fbbf24', texto: 'Vector de Poynting S' },
    ]);
    const esEj = op.ejercicio === 'P1-5';
    const conf = {
      modo: esEj ? 'superposicion' : 'una', E0: 100, f: 100e6, medio: 'vacio', pol: 'lineal',
      E10: 100, E20: 60, phi: 0, sentido: 'mismo', verS: true, verB: true,
    };
    let t = 0;

    // ── Objetos ──
    const eje = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2 * XMAX + 2, 8).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x475569 }));
    const flechasE = new CampoFlechas(NX, { color: 0xff7a45, grosor: 0.7 });
    const flechasB = new CampoFlechas(NX, { color: 0x38bdf8, grosor: 0.7 });
    const flechasS = new CampoFlechas(NX, { color: 0xfbbf24, grosor: 0.9 });
    const cintaE = cinta(0xff7a45, 0.18), cintaB = cinta(0x38bdf8, 0.16);
    const curvaE = curva(0xff9a6b, 3), curvaB = curva(0x7dd3fc, 3);
    const curvaE1 = curva(0xff7a45, 1.6, 0.55, true), curvaE2 = curva(0xf472b6, 1.6, 0.55, true);
    const etx = crearEtiqueta('x (propagación)', 'tenue'); etx.position.set(XMAX + 1.2, 0, 0);
    const ety = crearEtiqueta('E ∥ y', 'campo-e'); ety.position.set(-XMAX, AMP + 0.6, 0);
    const etz = crearEtiqueta('B ∥ z', 'campo-b'); etz.position.set(-XMAX, 0, AMP + 0.6);
    const marcaIzq = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.05, side: THREE.DoubleSide, depthWrite: false }));
    marcaIzq.rotation.y = Math.PI / 2; marcaIzq.position.x = 0;
    raiz.add(eje, cintaE, cintaB, curvaE, curvaB, curvaE1, curvaE2, flechasE.malla, flechasB.malla, flechasS.malla, etx, ety, etz, marcaIzq);

    // ── Panel ──
    if (esEj) {
      panel.enunciado({
        id: 'P1-5', titulo: 'Superposición de dos ondas y vector de Poynting',
        texto: 'Dos ondas $\\vec E_1=E_{10}\\cos(kx-\\omega t)\\,\\hat y$ y $\\vec E_2=E_{20}\\cos(kx-\\omega t+\\varphi)\\,\\hat y$. a) Vector de Poynting de la onda resultante; b) intensidad; c) repetir si la segunda onda viaja en sentido contrario: $E_{20}\\cos(kx+\\omega t+\\varphi)$.',
      });
    }
    const sM = panel.seccion('Onda');
    sM.selector({ opciones: [{ valor: 'una', texto: 'Una onda' }, { valor: 'superposicion', texto: 'Dos ondas (Ej. 5)' }], valor: conf.modo, alCambiar: (v) => { conf.modo = v; ajustar(); } });
    const cF = sM.deslizador({ etiqueta: 'Frecuencia f', min: 1e6, max: 1e10, valor: conf.f, log: true, unidad: 'Hz', si: true, alCambiar: (v) => { conf.f = v; } });
    const cE0 = sM.deslizador({ etiqueta: 'Amplitud E₀', min: 1, max: 1000, valor: conf.E0, log: true, unidad: 'V/m', alCambiar: (v) => { conf.E0 = v; } });
    const cPol = sM.selector({ etiqueta: 'Polarización', opciones: [{ valor: 'lineal', texto: 'Lineal' }, { valor: 'circular', texto: 'Circular' }, { valor: 'eliptica', texto: 'Elíptica' }], valor: conf.pol, alCambiar: (v) => { conf.pol = v; } });
    const cMed = sM.selector({ etiqueta: 'Medio', desplegable: true, opciones: Object.entries(MEDIOS).map(([valor, m]) => ({ valor, texto: m.texto })), valor: conf.medio, alCambiar: (v) => { conf.medio = v; } });
    const cE10 = sM.deslizador({ etiqueta: 'Amplitud E₁₀', min: 0, max: 200, paso: 1, valor: conf.E10, unidad: 'V/m', alCambiar: (v) => { conf.E10 = v; } });
    const cE20 = sM.deslizador({ etiqueta: 'Amplitud E₂₀', min: 0, max: 200, paso: 1, valor: conf.E20, unidad: 'V/m', alCambiar: (v) => { conf.E20 = v; } });
    const cPhi = sM.deslizador({ etiqueta: 'Desfase φ', min: 0, max: 360, paso: 1, valor: conf.phi, unidad: '°', alCambiar: (v) => { conf.phi = v; } });
    const cSen = sM.selector({ etiqueta: 'Sentido de la onda 2', opciones: [{ valor: 'mismo', texto: 'Mismo (+x)' }, { valor: 'opuesto', texto: 'Opuesto (−x)' }], valor: conf.sentido, alCambiar: (v) => { conf.sentido = v; } });
    sM.interruptor({ etiqueta: 'Mostrar B', valor: true, alCambiar: (v) => { conf.verB = v; } });
    sM.interruptor({ etiqueta: 'Mostrar vector de Poynting', valor: true, alCambiar: (v) => { conf.verS = v; } });
    const lec = panel.seccion('Mediciones').lecturas([
      { id: 'lam', etiqueta: 'Longitud de onda λ', unidad: 'm' }, { id: 'v', etiqueta: 'Velocidad de fase v', unidad: 'm/s' },
      { id: 'eta', etiqueta: 'Impedancia |η|', unidad: 'Ω' }, { id: 'delta', etiqueta: 'Profundidad de penetración δ', unidad: 'm' },
      { id: 'I', etiqueta: 'Intensidad ⟨S⟩ (entrada)', unidad: 'W/m²' },
    ]);
    const sG = panel.seccion('Gráficas');
    const gE = sG.grafica({ alto: 130, ejeX: { etiqueta: 'x / λ' }, ejeY: { etiqueta: 'Ey', unidad: 'V/m' }, simetricaY: true });
    const gI = sG.grafica({ alto: 130, ejeX: { etiqueta: 'φ [°]' }, ejeY: { etiqueta: '⟨S⟩', unidad: 'W/m²' } });
    const cuaderno = panel.seccion('Cálculo (cuaderno)').cuaderno();

    function ajustar() {
      const sup = conf.modo === 'superposicion';
      [cE10, cE20, cPhi, cSen].forEach((c) => { c.el.hidden = !sup; });
      [cE0, cPol, cMed].forEach((c) => { c.el.hidden = sup; });
      gI.raiz.hidden = !sup;
      lec.mostrar('delta', !sup);
    }

    const pos = new Float32Array(NX * 3), vecE = new Float32Array(NX * 3), vecB = new Float32Array(NX * 3), vecS = new Float32Array(NX * 3);
    const lin = (l, arr) => { l.geometry.setPositions(arr); };
    for (let i = 0; i < NX; i++) pos[i * 3] = -XMAX + (2 * XMAX * i) / (NX - 1);

    /** Campos físicos en la posición xs (en longitudes de onda) y fase de tiempo ωt. */
    function campos(xl, wt) {
      if (conf.modo === 'superposicion') {
        const kx = 2 * Math.PI * xl, ph = (conf.phi * Math.PI) / 180;
        const e1 = conf.E10 * Math.cos(kx - wt);
        const e2 = conf.sentido === 'mismo' ? conf.E20 * Math.cos(kx - wt + ph) : conf.E20 * Math.cos(kx + wt + ph);
        const b1 = e1 / C, b2 = conf.sentido === 'mismo' ? e2 / C : -e2 / C;
        return { ey: e1 + e2, ez: 0, by: 0, bz: b1 + b2, e1, e2 };
      }
      const m = MEDIOS[conf.medio];
      const p = propagacion(conf.f, m.er, m.s);
      const lam = (2 * Math.PI) / p.beta;
      // el medio empieza en el borde izquierdo (x = −XMAX): ahí la amplitud es E0
      const at = Math.exp(-p.alfa * (xl + XMAX / LAMBDA_ESC) * lam);
      const kx = 2 * Math.PI * xl;
      const fy = Math.cos(kx - wt);
      const fz = conf.pol === 'lineal' ? 0 : (conf.pol === 'circular' ? 1 : 0.5) * Math.sin(kx - wt);
      const E0 = conf.E0 * at;
      // H = (k̂ × E)/η, con η complejo: módulo |η| y retraso de fase θη
      const fyB = Math.cos(kx - wt - p.fase);
      const fzB = conf.pol === 'lineal' ? 0 : (conf.pol === 'circular' ? 1 : 0.5) * Math.sin(kx - wt - p.fase);
      const H0 = E0 / p.eta;
      return { ey: E0 * fy, ez: E0 * fz, by: -MU0 * H0 * fzB, bz: MU0 * H0 * fyB };
    }

    /** Intensidad: promedio temporal numérico de S_x en x = 0 (2000 muestras en un período). */
    function intensidadNumerica() {
      let s = 0;
      const n = 2000;
      for (let k = 0; k < n; k++) {
        const c = campos(conf.modo === 'superposicion' ? 0 : -XMAX / LAMBDA_ESC, (2 * Math.PI * k) / n);
        s += (c.ey * c.bz - c.ez * c.by) / MU0;
      }
      return s / n;
    }

    ajustar();

    // ── Ejercicio guiado P1-5 ──
    let barrido = false;   // el desfase φ recorre 0° → 360° solo
    const Ii = (e) => (e * e) / (2 * MU0 * C);
    const vistaO = [[4, -19, 9], [0, 0, 0]];
    const fijarDos = (phi, sentido) => { barrido = false; cSen.fijar(sentido); cPhi.fijar(phi); };
    const pasos = esEj ? [
      {
        titulo: 'El problema',
        texto: () => `Dos ondas planas polarizadas en $y$ viajan por el eje $x$: $E_{10}=${tex(conf.E10, 3)}$ V/m y $E_{20}=${tex(conf.E20, 3)}$ V/m, con un desfase $\\varphi$. La curva naranja es la onda resultante; las finas, cada onda por separado. Las flechas doradas son el vector de Poynting.`,
        camara: vistaO, alEntrar: () => fijarDos(0, 'mismo'),
      },
      {
        titulo: 'a) Poynting de la onda resultante (mismo sentido)',
        texto: () => `Los campos se suman: $E_y=E_1+E_2$ y $B_z=E_y/c$. Entonces $$\\vec S=\\frac{1}{\\mu_0}\\vec E\\times\\vec B=\\frac{E_y^2}{\\mu_0 c}\\,\\hat x$$ Siempre apunta en $+x$: la energía viaja con la onda.`,
        camara: [[2, -12, 6], [2, 0, 0]], alEntrar: () => fijarDos(0, 'mismo'),
      },
      {
        titulo: 'b) Intensidad: depende del desfase',
        texto: () => `Promediando en el tiempo: $$I=\\langle S\\rangle=\\frac{E_{10}^2+E_{20}^2+2E_{10}E_{20}\\cos\\varphi}{2\\mu_0c}$$ Ahora $\\varphi$ recorre de 0° a 360°: mira cómo cambia la amplitud de la onda resultante y el punto sobre la curva $I(\\varphi)$ en la pestaña Gráficas.`,
        camara: vistaO, alEntrar: () => { fijarDos(0, 'mismo'); barrido = true; ctx.panel.mostrarHoja('graficas'); },
      },
      {
        titulo: 'Interferencia constructiva y destructiva',
        texto: () => `Con $\\varphi=0$: $I_{max}=\\frac{(E_{10}+E_{20})^2}{2\\mu_0c}=${texSI(Ii(conf.E10 + conf.E20), 'W/m^2', 4)}$. Con $\\varphi=180^{\\circ}$ (ahora): $$I_{min}=\\frac{(E_{10}-E_{20})^2}{2\\mu_0c}=${texSI(Ii(conf.E10 - conf.E20), 'W/m^2', 4)}$$`,
        camara: vistaO, alEntrar: () => fijarDos(180, 'mismo'),
      },
      {
        titulo: 'c) Ondas en sentidos opuestos',
        texto: () => `Si la segunda onda viaja hacia $-x$, $B_2$ cambia de signo. Se forma una onda estacionaria parcial, y el término cruzado se anula al promediar: $$\\langle S\\rangle=\\frac{E_{10}^2-E_{20}^2}{2\\mu_0c}=${texSI(Ii(conf.E10) - Ii(conf.E20), 'W/m^2', 4)}$$ Ya no depende de $\\varphi$: fluye en neto la energía de la onda más fuerte.`,
        camara: [[0, -16, 12], [0, 0, 0]], alEntrar: () => fijarDos(0, 'opuesto'),
      },
      {
        titulo: 'Verificación independiente',
        texto: 'El cuaderno no usa la fórmula de la intensidad: promedia numéricamente $S(t)$ con 2000 muestras en un período y la compara con la expresión analítica. El error es menor a 0,001 %.',
        camara: vistaO, alEntrar: () => { fijarDos(60, 'mismo'); ctx.panel.mostrarHoja('cuaderno'); },
      },
    ] : null;

    return {
      pasos,
      alCerrarGuia: () => { barrido = false; },
      actualizar(dt) {
        if (barrido) cPhi.fijar((conf.phi + (dt || 1 / 60) * 40) % 360);
        t += dt;
        const wt = 2 * Math.PI * F_VIS * t;
        // escala visual de los campos
        const Eref = conf.modo === 'superposicion' ? Math.max(1, conf.E10 + conf.E20) : conf.E0;
        let Bref = Eref / C;
        if (conf.modo === 'una') { const m = MEDIOS[conf.medio]; const p = propagacion(conf.f, m.er, m.s); Bref = (MU0 * conf.E0) / p.eta; }
        const Sref = Eref * Bref / MU0;
        const pe = [], pb = [], ps = [];
        const e1 = new Float32Array(NX * 3), e2 = new Float32Array(NX * 3);
        const datos = [];
        for (let i = 0; i < NX; i++) {
          const x = pos[i * 3];
          const c = campos(x / LAMBDA_ESC, wt);
          const ey = (c.ey / Eref) * AMP, ez = (c.ez / Eref) * AMP;
          const by = (c.by / Bref) * AMP, bz = (c.bz / Bref) * AMP;
          vecE[i * 3 + 1] = c.ey; vecE[i * 3 + 2] = c.ez;
          vecB[i * 3 + 1] = c.by; vecB[i * 3 + 2] = c.bz;
          const Sx = (c.ey * c.bz - c.ez * c.by) / MU0;
          vecS[i * 3] = Sx;
          pe.push(x, ey, ez); pb.push(x, by, bz);
          ps.push(x, 0, 0);
          if (c.e1 !== undefined) {
            e1.set([x, (c.e1 / Eref) * AMP, 0], i * 3);
            e2.set([x, (c.e2 / Eref) * AMP, 0], i * 3);
          }
          datos.push([x / LAMBDA_ESC, c.ey]);
          // cintas
          cintaE.geometry.attributes.position.array.set([x, 0, 0, x, ey, ez], i * 6);
          cintaB.geometry.attributes.position.array.set([x, 0, 0, x, by, bz], i * 6);
        }
        cintaE.geometry.attributes.position.needsUpdate = true;
        cintaB.geometry.attributes.position.needsUpdate = true;
        lin(curvaE, pe); lin(curvaB, pb);
        const sup = conf.modo === 'superposicion';
        curvaE1.visible = curvaE2.visible = sup;
        if (sup) { lin(curvaE1, e1); lin(curvaE2, e2); curvaE1.computeLineDistances(); curvaE2.computeLineDistances(); }
        flechasE.actualizar(pos, vecE, { longitud: AMP, vmax: Eref, modo: 'lineal' });
        flechasB.actualizar(pos, vecB, { longitud: AMP, vmax: Bref, modo: 'lineal' });
        flechasS.malla.visible = conf.verS;
        if (conf.verS) {
          const sp = [], sv = [];
          for (let i = 0; i < NX; i += 3) { sp.push(pos[i * 3], 0, 0); sv.push(vecS[i * 3], 0, 0); }
          flechasS.actualizar(sp, sv, { longitud: 2.2, vmax: Math.abs(Sref) * (sup ? 1 : 1), modo: 'lineal' });
        }
        flechasB.malla.visible = cintaB.visible = curvaB.visible = conf.verB;

        // lecturas
        const In = intensidadNumerica();
        gE.serie('Ey(x) resultante', datos, { color: '#ff7a45' });
        if (!sup) {
          const m = MEDIOS[conf.medio];
          const p = propagacion(conf.f, m.er, m.s);
          lec.fijar('lam', (2 * Math.PI) / p.beta); lec.fijar('v', p.w / p.beta); lec.fijar('eta', p.eta);
          lec.fijar('delta', p.alfa > 0 ? 1 / p.alfa : Infinity); lec.fijar('I', In);
          const factorPol = conf.pol === 'lineal' ? 1 : conf.pol === 'circular' ? 2 : 1.25;
          const Iteo = (conf.E0 ** 2 * factorPol * Math.cos(p.fase)) / (2 * p.eta);
          hud.tiempo(`f = ${fmtSI(conf.f, 'Hz', 3)}   ·   t = ${fmtSI(t * F_VIS / conf.f, 's', 3)} (cámara lenta)`);
          cuaderno.mostrar([
            {
              titulo: `Propagación: ${m.texto}`,
              datos: [`\\varepsilon_r=${tex(m.er, 3)}`, `\\sigma=${tex(m.s, 3)}\\,\\mathrm{S/m}`, `f=${texSI(conf.f, 'Hz', 3)}`, `\\sigma/\\omega\\varepsilon=${tex(p.q, 3)}`],
              formula: '\\gamma=\\alpha+j\\beta=\\sqrt{j\\omega\\mu(\\sigma+j\\omega\\varepsilon)}',
              reemplazo: '\\lambda=\\frac{2\\pi}{\\beta}\\qquad \\delta=\\frac{1}{\\alpha}\\qquad |\\eta|=\\frac{\\sqrt{\\mu/\\varepsilon}}{\\left[1+(\\sigma/\\omega\\varepsilon)^2\\right]^{1/4}}',
              resultado: `\\alpha=${tex(p.alfa, 3)}\\,\\mathrm{Np/m}\\quad \\beta=${tex(p.beta, 3)}\\,\\mathrm{rad/m}\\\\ \\lambda=${texSI((2 * Math.PI) / p.beta, 'm', 3)}\\quad \\delta=${p.alfa > 0 ? texSI(1 / p.alfa, 'm', 3) : '\\infty'}`,
            },
            {
              titulo: 'Intensidad a la entrada del medio',
              formula: '\\vec S=\\frac{1}{\\mu_0}\\vec E\\times\\vec B,\\qquad \\langle S\\rangle=\\frac{E_0^2}{2|\\eta|}\\cos\\theta_\\eta' + (conf.pol === 'circular' ? '\\times 2' : ''),
              reemplazo: `\\langle S\\rangle=\\frac{(${tex(conf.E0, 3)})^2}{2(${tex(p.eta, 4)})}${p.fase > 1e-6 ? `\\cos(${tex((p.fase * 180) / Math.PI, 3)}^\\circ)` : ''}`,
              resultado: `\\langle S\\rangle=${texSI(Iteo, 'W/m^2', 4)}`,
              verif: { etiqueta: 'Verificación: promedio temporal numérico de S', sim: In, teo: Iteo, unidad: 'W/m²', tolerancia: 0.5 },
            },
          ]);
        } else {
          const ph = (conf.phi * Math.PI) / 180;
          const Iteo = conf.sentido === 'mismo'
            ? (conf.E10 ** 2 + conf.E20 ** 2 + 2 * conf.E10 * conf.E20 * Math.cos(ph)) / (2 * MU0 * C)
            : (conf.E10 ** 2 - conf.E20 ** 2) / (2 * MU0 * C);
          lec.fijar('lam', C / conf.f); lec.fijar('v', C); lec.fijar('eta', ETA0); lec.fijar('I', In);
          const curvaI = [];
          for (let g = 0; g <= 360; g += 3) {
            const r = g * Math.PI / 180;
            curvaI.push([g, conf.sentido === 'mismo' ? (conf.E10 ** 2 + conf.E20 ** 2 + 2 * conf.E10 * conf.E20 * Math.cos(r)) / (2 * MU0 * C) : (conf.E10 ** 2 - conf.E20 ** 2) / (2 * MU0 * C)]);
          }
          gI.serie('⟨S⟩(φ)', curvaI, { color: '#fbbf24' });
          gI.marcaX(conf.phi, '#ffffff');
          hud.tiempo(conf.sentido === 'opuesto' ? 'Ondas en sentidos opuestos: onda estacionaria parcial' : 'Ondas en el mismo sentido: interferencia');
          const mismo = conf.sentido === 'mismo';
          cuaderno.mostrar([
            {
              titulo: 'Campo magnético de cada onda (ley de Faraday)',
              formula: '\\frac{\\partial B_z}{\\partial t}=-\\frac{\\partial E_y}{\\partial x}\\;\\Rightarrow\\;\\vec B=\\pm\\frac{E}{c}\\,\\hat z',
              texto: 'Signo $+$ para una onda que viaja hacia $+x$ y $-$ hacia $-x$; además $\\hat y\\times\\hat z=\\hat x$.',
            },
            {
              titulo: mismo ? 'a) y b) Mismo sentido' : 'c) Sentidos opuestos',
              datos: [`E_{10}=${tex(conf.E10, 3)}\\,\\mathrm{V/m}`, `E_{20}=${tex(conf.E20, 3)}\\,\\mathrm{V/m}`, `\\varphi=${tex(conf.phi, 3)}^\\circ`],
              formula: mismo
                ? '\\vec S=\\frac{(E_1+E_2)^2}{\\mu_0c}\\,\\hat x,\\qquad I=\\frac{E_{10}^2+E_{20}^2+2E_{10}E_{20}\\cos\\varphi}{2\\mu_0c}'
                : '\\vec S=\\frac{E_1^2-E_2^2}{\\mu_0c}\\,\\hat x,\\qquad I=\\frac{E_{10}^2-E_{20}^2}{2\\mu_0c}',
              reemplazo: mismo
                ? `I=\\frac{(${tex(conf.E10, 3)})^2+(${tex(conf.E20, 3)})^2+2(${tex(conf.E10, 3)})(${tex(conf.E20, 3)})\\cos(${tex(conf.phi, 3)}^\\circ)}{2(4\\pi\\times10^{-7})(3\\times10^{8})}`
                : `I=\\frac{(${tex(conf.E10, 3)})^2-(${tex(conf.E20, 3)})^2}{2(4\\pi\\times10^{-7})(3\\times10^{8})}`,
              resultado: `I=${texSI(Iteo, 'W/m^2', 4)}`,
              verif: { etiqueta: 'Verificación: promedio temporal numérico de S en x = 0', sim: In, teo: Iteo, unidad: 'W/m²', tolerancia: 0.5 },
            },
            mismo
              ? { texto: 'La intensidad depende del desfase: máxima en $\\varphi=0$ (interferencia constructiva) y mínima en $\\varphi=180^\\circ$ (destructiva).' }
              : { texto: 'Con sentidos opuestos <b>no hay término de interferencia</b>: la energía neta fluye en el sentido de la onda más intensa. Si $E_{10}=E_{20}$ la onda es estacionaria y $\\langle S\\rangle=0$.' },
          ]);
        }
      },
    };
  },
};
