// Escena · Circuitos magnéticos y materiales ferromagnéticos.
//  · Núcleo de tres columnas con entrehierro (Práctica 2, Ej. 1)
//  · Electroimán de herradura que levanta una carga (Práctica 2, Ej. 2)
//  · Toroide: reluctancia con campo uniforme vs exacta (2.º parcial)

import * as THREE from 'three';
import { nucleoTresColumnas, nucleoPorNodos, electroiman, fuerzaTrabajoVirtual, toroide } from '../fisica/circuitos.js';
import { MU0, G } from '../fisica/constantes.js';
import { FlujoParticulas } from '../visual/campos.js';
import { crearTubo, materiales, crearEtiqueta, crearHalo } from '../visual/objetos.js';
import { rampaB } from './comun.js';
import { PALETA } from '../visual/colores.js';
import { tex, texSI, fmt, fmtSI } from '../nucleo/formato.js';

const CM = 0.01;

export default {
  id: 'circuitos',
  grupo: 'magneto',
  corto: 'Circuitos magnéticos',
  subtitulo: 'reluctancia · entrehierros',
  titulo: 'Circuitos magnéticos: núcleos, electroimanes y toroides',
  tema: 'Tema 4 · Materiales magnéticos y circuitos magnéticos',
  resumen: 'El flujo magnético circula por el hierro como una corriente por un circuito. Núcleo con entrehierro, electroimán que levanta 1,36 t y toroide del Ejercicio 11.',

  crear(ctx, op = {}) {
    const modelo = op.modelo ?? 'nucleo';
    const s = ctx.panel.seccion('Dispositivo');
    s.selector({
      opciones: [{ valor: 'nucleo', texto: 'Núcleo (Ej. 6)' }, { valor: 'electroiman', texto: 'Electroimán (Ej. 7)' }, { valor: 'toroide', texto: 'Toroide (Ej. 11)' }],
      valor: modelo, alCambiar: (v) => ctx.app.cargar('circuitos', { modelo: v }),
    });
    ctx.hud.leyenda([
      { color: '#8b96a5', texto: 'Hierro (μr alto)' }, { color: '#38bdf8', texto: 'Flujo magnético Φ' }, { color: '#c87533', texto: 'Bobina' },
    ]);
    if (modelo === 'electroiman') return crearElectroiman(ctx, op);
    if (modelo === 'toroide') return crearToroide(ctx, op);
    return crearNucleo(ctx, op);
  },
};

/** Material de hierro laminado semitransparente (para ver el flujo dentro). */
const matHierro = () => new THREE.MeshPhysicalMaterial({ color: 0x6b7686, metalness: 0.55, roughness: 0.45, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
const matBorde = () => new THREE.LineBasicMaterial({ color: 0x9fb0c4, transparent: true, opacity: 0.55 });

function caja(w, d, h, x, y, z, mat, grupo) {
  const geo = new THREE.BoxGeometry(w, d, h);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  const b = new THREE.LineSegments(new THREE.EdgesGeometry(geo), matBorde());
  b.position.copy(m.position);
  grupo.add(m, b);
  return m;
}

/** Bobina helicoidal alrededor de una columna de sección rectangular (eje z). */
function bobinaRect(cx, cy, z0, z1, wx, wy, vueltas, holgura = 0.8) {
  const p = [];
  const n = Math.round(vueltas * 48);
  for (let k = 0; k <= n; k++) {
    const u = k / n, t = 2 * Math.PI * vueltas * u;
    const c = Math.cos(t), s = Math.sin(t);
    const sx = Math.sign(c) * Math.abs(c) ** 0.25, sy = Math.sign(s) * Math.abs(s) ** 0.25;
    p.push(cx + (wx / 2 + holgura) * sx, cy + (wy / 2 + holgura) * sy, z0 + (z1 - z0) * u);
  }
  return p;
}

/** Rectángulo cerrado en el plano xz (para caminos de flujo). */
function rect(x0, x1, z0, z1, y) {
  const p = [];
  const lado = (ax, az, bx, bz) => { for (let i = 0; i < 12; i++) { const u = i / 12; p.push(ax + (bx - ax) * u, y, az + (bz - az) * u); } };
  lado(x0, z0, x0, z1); lado(x0, z1, x1, z1); lado(x1, z1, x1, z0); lado(x1, z0, x0, z0);
  p.push(x0, y, z0);
  return p;
}

// ═══════════════════════ Núcleo de tres columnas (P2-1) ═══════════════════════
function crearNucleo(ctx, op) {
  const { raiz, panel, hud } = ctx;
  ctx.unidad('cm', 0.01);
  ctx.rejilla({ paso: 5, radio: 70, z: -24 });
  ctx.enfocar([47, -143, 58], [4, 0, -2]);
  if (op.ejercicio) {
    panel.enunciado({
      id: 'P2-1', titulo: 'Núcleo de tres columnas',
      texto: 'Núcleo de profundidad 15 cm con una bobina de 375 vueltas en la columna izquierda y $\\mu_r=1300$ constante. ¿Cuánto flujo hay en cada columna y cuál es su densidad de flujo? Considere un 5 % de aumento por efecto marginal en el área efectiva del entrehierro.',
      supuestos: 'Supuestos del cuaderno: $i=2$ A, entrehierro de 0,05 cm, longitudes medias $l_1=l_3=108$ cm y $l_2=33{,}95$ cm.',
    });
  }
  const c = { N: 375, i: 2, mur: 1300, lg: 0.5, marginal: 5, prof: 15 }; // lg en mm, marginal en %

  // ── Geometría (cm) ──
  const W = 37, H = 17, wExt = 9, wCen = 15, d = c.prof;
  const nucleo = new THREE.Group();
  const mat = matHierro();
  caja(wExt, d, 2 * H + wExt, -W, 0, 0, mat, nucleo);
  caja(wExt, d, 2 * H + wExt, W, 0, 0, mat, nucleo);
  caja(2 * W + wExt, d, wExt, 0, 0, H, mat, nucleo);
  caja(2 * W + wExt, d, wExt, 0, 0, -H, mat, nucleo);
  const gapVis = 1.2;
  const largoCen = 2 * H - wExt;
  const hh = largoCen / 2 - gapVis / 2;
  caja(wCen, d, hh, 0, 0, gapVis / 2 + hh / 2, mat, nucleo);
  caja(wCen, d, hh, 0, 0, -(gapVis / 2 + hh / 2), mat, nucleo);
  const brilloGap = crearHalo(0x7dd3fc, 10, 0.6);
  nucleo.add(brilloGap);
  const etGap = crearEtiqueta('entrehierro (no a escala)', 'tenue'); etGap.position.set(wCen / 2 + 7, 0, 0);
  const matCobre = materiales.cobre();
  const bob = crearTubo(bobinaRect(-W, 0, -9, 9, wExt, d, 14), 0.35, matCobre, { segmentos: 1400 });
  const etq = [crearEtiqueta('Φ₁', 'campo-b'), crearEtiqueta('Φ₂', 'campo-b'), crearEtiqueta('Φ₃', 'campo-b')];
  etq[0].position.set(-W - 10, 0, 12); etq[1].position.set(-11, 0, 9); etq[2].position.set(W + 10, 0, 12);
  const flujoA = new FlujoParticulas(2400, { tam: 3.4, escala: 260 });
  const flujoB = new FlujoParticulas(2400, { tam: 3.4, escala: 260 });
  raiz.add(nucleo, bob, etGap, ...etq, flujoA, flujoB);

  // resaltados del ejercicio guiado: cajas translúcidas sobre cada parte del circuito
  const matRes = new THREE.MeshBasicMaterial({ color: PALETA.acento, transparent: true, opacity: 0.28, depthWrite: false });
  const res = {};
  const cajaRes = (nombre, sx, sy, sz, x, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), matRes);
    m.position.set(x, 0, z); m.visible = false; m.renderOrder = 5;
    raiz.add(m); res[nombre] = m;
  };
  cajaRes('bobina', wExt + 6, d + 6, 20, -W, 0);
  cajaRes('col1', wExt + 1.5, d + 1.5, 2 * H + wExt + 1.5, -W, 0);
  cajaRes('col3', wExt + 1.5, d + 1.5, 2 * H + wExt + 1.5, W, 0);
  cajaRes('col2', wCen + 1.5, d + 1.5, largoCen + 1.5, 0, 0);
  cajaRes('gap', wCen + 4, d + 4, gapVis + 3, 0, 0);
  const resaltar = (...n) => { for (const [k, m] of Object.entries(res)) m.visible = n.includes(k); };

  // ── Panel ──
  const sP = panel.seccion('Parámetros');
  const cambiar = (k) => (v) => { c[k] = v; recalcular(); };
  sP.deslizador({ etiqueta: 'Vueltas N', min: 10, max: 1000, paso: 1, valor: c.N, alCambiar: cambiar('N') });
  sP.deslizador({ etiqueta: 'Corriente i', min: 0, max: 10, paso: 0.05, valor: c.i, unidad: 'A', alCambiar: cambiar('i') });
  sP.deslizador({ etiqueta: 'Permeabilidad relativa μr', min: 100, max: 10000, valor: c.mur, log: true, alCambiar: cambiar('mur') });
  sP.deslizador({ etiqueta: 'Entrehierro l_g', min: 0, max: 5, paso: 0.05, valor: c.lg, unidad: 'mm', alCambiar: cambiar('lg') });
  sP.deslizador({ etiqueta: 'Efecto marginal', min: 0, max: 20, paso: 1, valor: c.marginal, unidad: '%', alCambiar: cambiar('marginal') });
  const lec = sP.lecturas([
    { id: 'p1', etiqueta: 'Φ₁ (columna izquierda)', unidad: 'Wb' }, { id: 'p2', etiqueta: 'Φ₂ (columna central)', unidad: 'Wb' },
    { id: 'p3', etiqueta: 'Φ₃ (columna derecha)', unidad: 'Wb' }, { id: 'b1', etiqueta: 'B₁', unidad: 'T' },
    { id: 'b2', etiqueta: 'B₂', unidad: 'T' }, { id: 'b3', etiqueta: 'B₃', unidad: 'T' }, { id: 'bg', etiqueta: 'B en el entrehierro', unidad: 'T' },
  ]);
  const aviso = sP.nota('', 'caja');
  const sD = panel.seccion('Circuito magnético equivalente');
  const svg = sD.html('');
  const cuaderno = panel.seccion('Cálculo (cuaderno)').cuaderno();

  let r;
  function recalcular() {
    r = nucleoTresColumnas({
      N: c.N, i: c.i, mur: c.mur, l1: 1.08, l2: 0.3395, l3: 1.08, A1: 0.09 * c.prof * CM, A2: 0.15 * c.prof * CM, A3: 0.09 * c.prof * CM,
      lg: c.lg * 1e-3, marginal: c.marginal / 100,
    });
    const nod = nucleoPorNodos(r);
    lec.fijar('p1', r.phi1); lec.fijar('p2', r.phi2); lec.fijar('p3', r.phi3);
    lec.fijar('b1', r.B1, r.B1 > 1.5 ? 'alerta' : ''); lec.fijar('b2', r.B2, r.B2 > 1.5 ? 'alerta' : ''); lec.fijar('b3', r.B3, r.B3 > 1.5 ? 'alerta' : ''); lec.fijar('bg', r.Bg);
    const Bmax = Math.max(r.B1, r.B2, r.B3);
    aviso.innerHTML = Bmax > 1.5
      ? `<b>Atención:</b> B = ${fmtSI(Bmax, 'T')} supera ≈ 1,5 T; un núcleo real se saturaría y el modelo lineal (μ constante) dejaría de valer.`
      : 'Modelo lineal: μ constante y campo uniforme en cada tramo, como en la práctica. El hierro trabaja por debajo de la saturación.';
    // partículas de flujo: densidad proporcional a Φ y color según B
    const caminosA = [], caminosB = [];
    for (let k = 0; k < 14; k++) {
      const y = (Math.random() - 0.5) * (c.prof - 3);
      const x0 = -W + (Math.random() - 0.5) * 6, z0 = -H + (Math.random() - 0.5) * 6, z1 = H + (Math.random() - 0.5) * 6;
      caminosA.push({ puntos: rect(x0, (Math.random() - 0.5) * 11, z0, z1, y), magnitudes: [], motivo: 'cerrada' });
      caminosB.push({ puntos: rect(x0, W + (Math.random() - 0.5) * 6, z0, z1, (Math.random() - 0.5) * (c.prof - 3)), magnitudes: [], motivo: 'cerrada' });
    }
    const ref = 0.0114; // Φ1 de la práctica, como referencia de densidad
    flujoA.fijarCaminos(caminosA, { densidad: (0.55 * r.phi2) / ref, colorFn: () => rampaB(0.35 + 0.6 * Math.min(1, r.B2 / 1.2)) });
    flujoB.fijarCaminos(caminosB, { densidad: (0.55 * r.phi3) / ref, colorFn: () => rampaB(0.35 + 0.6 * Math.min(1, r.B3 / 1.2)) });
    brilloGap.material.opacity = 0.15 + 0.7 * Math.min(1, r.Bg / 1);
    etq[0].element.textContent = `Φ₁ = ${fmtSI(r.phi1, 'Wb')}`;
    etq[1].element.textContent = `Φ₂ = ${fmtSI(r.phi2, 'Wb')}`;
    etq[2].element.textContent = `Φ₃ = ${fmtSI(r.phi3, 'Wb')}`;
    svg.innerHTML = diagramaNucleo(r);
    cuaderno.mostrar([
      {
        titulo: 'Datos',
        datos: [`N=${c.N}`, `i=${tex(c.i, 3)}\\,\\mathrm{A}`, `\\mu_r=${tex(c.mur, 4)}`, `l_g=${tex(c.lg / 10, 3)}\\,\\mathrm{cm}`, `A_g=${tex(1 + c.marginal / 100, 3)}A_2`],
        formula: '\\mathcal F=Ni,\\qquad \\mu=\\mu_r\\mu_0,\\qquad \\mathcal R=\\frac{l}{\\mu A}',
        reemplazo: `\\mathcal F=(${c.N})(${tex(c.i, 3)})=${tex(r.F, 4)}\\,\\mathrm{A{\\cdot}v}\\qquad \\mu=${tex(r.mu, 4)}\\,\\mathrm{H/m}`,
      },
      {
        titulo: 'Reluctancias [A·v/Wb]',
        formula: '\\mathcal R_1=\\mathcal R_3=\\frac{l_1}{\\mu A_1}\\qquad \\mathcal R_{2Fe}=\\frac{l_2}{\\mu A_2}\\qquad \\mathcal R_g=\\frac{l_g}{\\mu_0 A_g}',
        reemplazo: `\\mathcal R_1=${tex(r.R1, 5)}\\quad \\mathcal R_{2Fe}=${tex(r.R2Fe, 4)}\\quad \\mathcal R_g=${tex(r.Rg, 5)}`,
        resultado: `\\mathcal R_{eq}=\\mathcal R_1+\\frac{\\mathcal R_2\\mathcal R_3}{\\mathcal R_2+\\mathcal R_3}=${tex(r.Req, 5)}`,
      },
      {
        titulo: 'Flujos y densidades',
        formula: '\\Phi_1=\\frac{\\mathcal F}{\\mathcal R_{eq}},\\quad \\Phi_2=\\Phi_1\\frac{\\mathcal R_3}{\\mathcal R_2+\\mathcal R_3},\\quad \\Phi_3=\\Phi_1\\frac{\\mathcal R_2}{\\mathcal R_2+\\mathcal R_3}',
        resultado: `\\Phi_1=${texSI(r.phi1, 'Wb', 4)}\\;\\;\\Phi_2=${texSI(r.phi2, 'Wb', 4)}\\;\\;\\Phi_3=${texSI(r.phi3, 'Wb', 4)}\\\\ B_1=${tex(r.B1, 3)}\\,\\mathrm{T}\\;\\;B_2=${tex(r.B2, 3)}\\,\\mathrm{T}\\;\\;B_3=${tex(r.B3, 3)}\\,\\mathrm{T}`,
        verif: { etiqueta: 'Verificación: Φ₁ por el método de nodos (Kirchhoff magnético)', sim: nod.phi1, teo: r.phi1, unidad: 'Wb', tolerancia: 0.1 },
      },
    ]);
  }
  recalcular();
  const vistaGeneral = [[47, -143, 58], [4, 0, -2]];
  const pasos = op.ejercicio === 'P2-1' ? [
    {
      titulo: 'El problema',
      texto: () => `Un núcleo de hierro de tres columnas ($\\mu_r=${tex(c.mur, 4)}$, profundidad ${fmt(c.prof, 3)} cm) tiene una bobina de $N=${c.N}$ vueltas en la columna izquierda con $i=${tex(c.i, 3)}$ A. La columna central tiene un entrehierro de ${fmt(c.lg / 10, 3)} cm. Se pide el flujo y la densidad de flujo en cada columna.`,
      camara: vistaGeneral, alEntrar: () => resaltar(),
    },
    {
      titulo: '1 · La bobina es la «fuente» del circuito',
      texto: () => `La bobina produce la fuerza magnetomotriz, que hace el papel de la fuente de tensión: $$\\mathcal F=N\\,i=(${c.N})(${tex(c.i, 3)})=${tex(r.F, 4)}\\ \\mathrm{A{\\cdot}v}$$`,
      camara: [[-18, -78, 32], [-37, 0, 0]], alEntrar: () => resaltar('bobina'),
    },
    {
      titulo: '2 · Reluctancia de las columnas laterales',
      texto: () => `Cada tramo de hierro se comporta como una resistencia: $\\mathcal R=l/(\\mu A)$. Con $l_1=l_3=108$ cm: $$\\mathcal R_1=\\mathcal R_3=${tex(r.R1, 4)}\\ \\mathrm{A{\\cdot}v/Wb}$$`,
      camara: vistaGeneral, alEntrar: () => resaltar('col1', 'col3'),
    },
    {
      titulo: '3 · El entrehierro domina la columna central',
      texto: () => `Aunque mide solo ${fmt(c.lg / 10, 3)} cm, el aire tiene $\\mu_0$, unas ${fmt(c.mur, 4)} veces menos que el hierro. Con el área aumentada un ${fmt(c.marginal, 2)} % por efecto marginal: $$\\mathcal R_g=\\frac{l_g}{\\mu_0 A_g}=${tex(r.Rg, 4)}\\quad\\text{frente a}\\quad \\mathcal R_{2Fe}=${tex(r.R2Fe, 4)}$$ El entrehierro aporta el ${fmt((100 * r.Rg) / (r.Rg + r.R2Fe), 3)} % de la reluctancia de su columna.`,
      camara: [[16, -62, 14], [0, 0, 0]], alEntrar: () => resaltar('gap'),
    },
    {
      titulo: '4 · Circuito equivalente',
      texto: () => `La columna central ($\\mathcal R_2=\\mathcal R_{2Fe}+\\mathcal R_g$) y la derecha ($\\mathcal R_3$) quedan en paralelo, y ambas en serie con la izquierda: $$\\mathcal R_{eq}=\\mathcal R_1+\\frac{\\mathcal R_2\\,\\mathcal R_3}{\\mathcal R_2+\\mathcal R_3}=${tex(r.Req, 4)}\\ \\mathrm{A{\\cdot}v/Wb}$$ El diagrama completo está en la pestaña Parámetros.`,
      camara: vistaGeneral, alEntrar: () => resaltar('col1', 'col2', 'col3'),
    },
    {
      titulo: '5 · Flujos: el entrehierro desvía el flujo hacia la derecha',
      texto: () => `$$\\Phi_1=\\frac{\\mathcal F}{\\mathcal R_{eq}}=${texSI(r.phi1, 'Wb', 4)},\\quad \\Phi_2=${texSI(r.phi2, 'Wb', 4)},\\quad \\Phi_3=${texSI(r.phi3, 'Wb', 4)}$$ Las partículas azules muestran el reparto: más densas donde hay más flujo. Se cumple $\\Phi_1=\\Phi_2+\\Phi_3$ (ley de nodos).`,
      camara: [[40, -120, 70], [0, 0, 0]], alEntrar: () => resaltar(),
    },
    {
      titulo: '6 · Densidades de flujo y verificación',
      texto: () => `$B=\\Phi/A$: $$B_1=${tex(r.B1, 3)}\\ \\mathrm T,\\quad B_2=${tex(r.B2, 3)}\\ \\mathrm T,\\quad B_3=${tex(r.B3, 3)}\\ \\mathrm T$$ Coinciden con el cuaderno (0,842; 0,330; 0,293 T). El simulador además resuelve el circuito por el método de nodos, un camino independiente, y la diferencia es menor a 0,001 %.`,
      camara: vistaGeneral, alEntrar: () => resaltar('col1', 'col2', 'col3'),
    },
  ] : null;
  return {
    pasos,
    alCerrarGuia: () => resaltar(),
    actualizar(dt) { flujoA.actualizar(dt, 14 * Math.min(1.5, c.i / 2 + 0.05)); flujoB.actualizar(dt, 14 * Math.min(1.5, c.i / 2 + 0.05)); },
  };
}

function diagramaNucleo(r) {
  const f = (v) => fmt(v, 4);
  return `<svg viewBox="0 0 340 190" style="width:100%;height:auto" role="img" aria-label="Circuito magnético equivalente">
  <style>text{font:11px var(--sans);fill:var(--tinta-2)}.v{font:10.5px var(--sans);font-weight:600;fill:var(--b)}.r{fill:var(--sup-2);stroke:var(--tinta-3);stroke-width:1.4}.w{stroke:var(--tinta-3);stroke-width:1.6;fill:none}.f{fill:var(--s)}</style>
  <path class="w" d="M40 40H300V150H40Z M170 40V150"/>
  <rect class="r" x="95" y="31" width="50" height="18" rx="3"/><text x="120" y="25" text-anchor="middle">ℛ₁</text><text class="v" x="120" y="64" text-anchor="middle">${f(r.R1)}</text>
  <rect class="r" x="161" y="60" width="18" height="30" rx="3"/><text x="188" y="72">ℛ₂Fe</text><text class="v" x="188" y="85">${f(r.R2Fe)}</text>
  <rect class="r" x="161" y="100" width="18" height="30" rx="3" style="stroke:var(--b)"/><text x="188" y="112">ℛg</text><text class="v" x="188" y="125">${f(r.Rg)}</text>
  <rect class="r" x="291" y="80" width="18" height="30" rx="3"/><text x="270" y="72" text-anchor="end">ℛ₃</text><text class="v" x="286" y="125" text-anchor="end">${f(r.R3)}</text>
  <circle cx="40" cy="95" r="15" style="fill:var(--sup);stroke:var(--s)" stroke-width="1.6"/><text x="40" y="99" text-anchor="middle" class="f">ℱ</text>
  <text x="10" y="128" class="f">${f(r.F)} A·v</text>
  <text class="v" x="60" y="172">Φ₁=${fmtSI(r.phi1, 'Wb')}</text><text class="v" x="150" y="172">Φ₂=${fmtSI(r.phi2, 'Wb')}</text><text class="v" x="240" y="172">Φ₃=${fmtSI(r.phi3, 'Wb')}</text>
  </svg>`;
}

// ═══════════════════════ Electroimán de herradura (P2-2) ═══════════════════════
function crearElectroiman(ctx, op) {
  const { raiz, panel, hud } = ctx;
  ctx.unidad('cm', 0.01);
  ctx.rejilla({ paso: 5, radio: 70, z: -80 });
  ctx.enfocar([45, -105, 10], [0, 0, -28]);
  if (op.ejercicio) {
    panel.enunciado({
      id: 'P2-2', titulo: 'Electroimán de herradura',
      texto: 'Hallar la corriente necesaria para que el electroimán levante una barra de hierro de 1,36 t. Hay dos entrehierros de espesor $h$; ancho 9 cm, profundidad 12 cm. Datos: $a=17$ cm, $l_1=32$ cm, $l_2=22$ cm, $h=9$ mm, $N=220$, $\\mu_{1r}=1200$, $\\mu_{2r}=1030$.',
      supuestos: 'Supuestos del cuaderno: «1,36 T de peso» se lee como 1,36 toneladas; $g=9{,}81$ m/s²; entrehierros con $\\mu\\approx\\mu_0$.',
    });
  }
  const c = { a: 17, l1: 32, l2: 22, h: 9, N: 220, mu1r: 1200, mu2r: 1030, m: 1360, I: 90 };
  const S = 0.09 * 0.12;
  const est = { zBarra: 0, vBarra: 0, pegada: false };

  // ── Geometría: herradura extruida a lo largo de su línea media ──
  const grupo = new THREE.Group();
  const mat = matHierro();
  mat.opacity = 0.4;
  const camino = new THREE.CurvePath();
  camino.add(new THREE.LineCurve3(new THREE.Vector3(-c.a, 0, -c.l1), new THREE.Vector3(-c.a, 0, 0)));
  const arco = [];
  for (let k = 0; k <= 40; k++) { const t = Math.PI - (Math.PI * k) / 40; arco.push(new THREE.Vector3(c.a * Math.cos(t), 0, c.a * Math.sin(t))); }
  camino.add(new THREE.CatmullRomCurve3(arco));
  camino.add(new THREE.LineCurve3(new THREE.Vector3(c.a, 0, 0), new THREE.Vector3(c.a, 0, -c.l1)));
  const forma = new THREE.Shape();
  forma.moveTo(-4.5, -6); forma.lineTo(4.5, -6); forma.lineTo(4.5, 6); forma.lineTo(-4.5, 6); forma.closePath();
  const geoH = new THREE.ExtrudeGeometry(forma, { steps: 160, extrudePath: camino, bevelEnabled: false });
  const herradura = new THREE.Mesh(geoH, mat);
  grupo.add(herradura, new THREE.LineSegments(new THREE.EdgesGeometry(geoH, 30), matBorde()));
  const matCobre = materiales.cobre();
  grupo.add(crearTubo(bobinaRect(-c.a, 0, -26, -6, 9, 12, 11), 0.35, matCobre, { segmentos: 1100 }));
  grupo.add(crearTubo(bobinaRect(c.a, 0, -26, -6, 9, 12, 11), 0.35, matCobre, { segmentos: 1100 }));
  raiz.add(grupo);
  // barra y carga (se mueven juntas)
  const movil = new THREE.Group();
  const matB = matHierro(); matB.opacity = 0.45;
  caja(2 * c.a + 16, 12, 9, 0, 0, -4.5, matB, movil);
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 14, 8).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.3 }));
  cable.position.z = -16;
  const carga = new THREE.Mesh(new THREE.BoxGeometry(22, 22, 18), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.5 }));
  carga.position.z = -32;
  const etCarga = crearEtiqueta('', ''); etCarga.position.z = -22;
  movil.add(cable, carga, etCarga);
  raiz.add(movil);
  const gaps = [crearHalo(0x7dd3fc, 14, 0.5), crearHalo(0x7dd3fc, 14, 0.5)];
  raiz.add(...gaps);
  const flujo = new FlujoParticulas(2400, { tam: 3.2, escala: 260 });
  raiz.add(flujo);
  const zBase = () => -c.l1 - c.h / 10; // cara superior de la barra pegada (cm)

  // ── Panel ──
  const sP = panel.seccion('Parámetros');
  const cambiar = (k) => (v) => { c[k] = v; recalcular(); };
  const sI = sP.deslizador({ etiqueta: 'Corriente I', min: 0, max: 150, paso: 0.1, valor: c.I, unidad: 'A', alCambiar: cambiar('I') });
  sP.deslizador({ etiqueta: 'Vueltas N', min: 20, max: 1000, paso: 1, valor: c.N, alCambiar: cambiar('N') });
  sP.deslizador({ etiqueta: 'Masa a levantar m', min: 10, max: 5000, valor: c.m, log: true, unidad: 'kg', alCambiar: cambiar('m') });
  sP.deslizador({ etiqueta: 'Entrehierro h', min: 0.5, max: 20, paso: 0.1, valor: c.h, unidad: 'mm', alCambiar: cambiar('h') });
  sP.deslizador({ etiqueta: 'μr de la herradura', min: 100, max: 5000, valor: c.mu1r, log: true, alCambiar: cambiar('mu1r') });
  sP.botones([{ texto: 'Poner la corriente mínima', tipo: 'prim', alHacerClic: () => sI.fijar(Math.ceil(r.Ireq * 10) / 10 + 0.1) }, { texto: 'Volver a pegar la barra', alHacerClic: () => { est.zBarra = 0; est.vBarra = 0; } }]);
  const lec = sP.lecturas([
    { id: 'B', etiqueta: 'B en los entrehierros', unidad: 'T' }, { id: 'F', etiqueta: 'Fuerza magnética F', unidad: 'N' },
    { id: 'P', etiqueta: 'Peso mg', unidad: 'N' }, { id: 'Ir', etiqueta: 'Corriente necesaria', unidad: 'A' }, { id: 'est', etiqueta: 'Estado' },
  ]);
  const cuaderno = panel.seccion('Cálculo (cuaderno)').cuaderno();

  let r;
  function recalcular() {
    const p = { a: c.a * CM, l1: c.l1 * CM, l2: c.l2 * CM, h: c.h * 1e-3, N: c.N, mu1r: c.mu1r, mu2r: c.mu2r, S, m: c.m, I: c.I };
    r = electroiman(p);
    const Fv = fuerzaTrabajoVirtual(p);
    lec.fijar('B', r.B); lec.fijar('F', r.F); lec.fijar('P', r.peso); lec.fijar('Ir', r.Ireq);
    etCarga.element.textContent = `m = ${fmt(c.m, 4)} kg`;
    const caminos = [];
    for (let k = 0; k < 12; k++) {
      const rr = c.a + (Math.random() - 0.5) * 6, y = (Math.random() - 0.5) * 9;
      const zb = zBase() - 4.5 + (Math.random() - 0.5) * 5;
      const p2 = [];
      for (let i = 0; i <= 10; i++) p2.push(-rr, y, zb + ((0 - zb) * i) / 10);
      for (let i = 1; i <= 30; i++) { const t = Math.PI - (Math.PI * i) / 30; p2.push(rr * Math.cos(t), y, rr * Math.sin(t)); }
      for (let i = 1; i <= 10; i++) p2.push(rr, y, (zb * i) / 10);
      for (let i = 1; i <= 10; i++) p2.push(rr - (2 * rr * i) / 10, y, zb);
      caminos.push({ puntos: p2, magnitudes: [], motivo: 'cerrada' });
    }
    flujo.fijarCaminos(caminos, { densidad: 0.15 + 0.6 * Math.min(1.5, r.B / 1.25), colorFn: () => rampaB(0.35 + 0.6 * Math.min(1, r.B / 1.3)) });
    cuaderno.mostrar([
      {
        titulo: 'Inducción necesaria en los entrehierros',
        datos: [`S=(0{,}09)(0{,}12)=${tex(S, 3)}\\,\\mathrm{m^2}`, `F=mg=${tex(r.peso, 5)}\\,\\mathrm{N}`],
        formula: 'F=2\\,\\frac{B^2S}{2\\mu_0}\\;\\Rightarrow\\;B=\\sqrt{\\frac{\\mu_0F}{S}}',
        reemplazo: `B=\\sqrt{\\frac{(4\\pi\\times10^{-7})(${tex(r.peso, 5)})}{${tex(S, 3)}}}`,
        resultado: `B=${tex(r.Breq, 4)}\\,\\mathrm{T}`,
      },
      {
        titulo: 'Ley de Ampère en el circuito (corriente necesaria)',
        formula: 'NI=H_1l_{Fe}+H_0(2h)+H_2l_2,\\qquad l_{Fe}=\\pi a+2l_1',
        reemplazo: `NI=(${tex(r.H1, 4)})(${tex(r.lFe, 4)})+(${tex(r.H0, 4)})(${tex(2 * c.h * 1e-3, 3)})+(${tex(r.H2, 4)})(${tex(c.l2 * CM, 3)})`,
        resultado: `NI=${tex(r.NIreq, 5)}\\,\\mathrm{A{\\cdot}v}\\;\\Rightarrow\\;I=${tex(r.Ireq, 4)}\\,\\mathrm{A}`,
      },
      {
        titulo: `Con la corriente actual I = ${fmt(c.I, 4)} A`,
        formula: 'B=\\frac{\\mu_0NI}{l_{Fe}/\\mu_{1r}+2h+l_2/\\mu_{2r}},\\qquad F=\\frac{B^2S}{\\mu_0}',
        resultado: `B=${tex(r.B, 4)}\\,\\mathrm{T}\\qquad F=${texSI(r.F, 'N', 4)}\\ ${r.F >= r.peso ? '\\ge' : '<'}\\ mg`,
        verif: c.I > 0 ? { etiqueta: 'Verificación: fuerza por trabajo virtual F = ∂W/∂h (W = ½Φ²ℛ)', sim: Fv, teo: r.F, unidad: 'N', tolerancia: 0.1 } : undefined,
      },
    ]);
  }
  recalcular();

  // ── Ejercicio guiado P2-2 ──
  const vistaH = [[45, -105, 10], [0, 0, -28]];
  const pegar = () => { est.zBarra = 0; est.vBarra = 0; };
  const pasos = op.ejercicio === 'P2-2' ? [
    {
      titulo: 'El problema',
      texto: () => `Un electroimán de herradura con $N=${c.N}$ vueltas debe levantar una barra de hierro con una carga total de ${fmt(c.m, 4)} kg. Entre la herradura y la barra hay dos entrehierros de $h=${tex(c.h, 3)}$ mm. ¿Qué corriente se necesita?`,
      camara: vistaH, alEntrar: () => { sI.fijar(90); pegar(); },
    },
    {
      titulo: '1 · Fuerza en los entrehierros',
      texto: () => `Cada entrehierro de área $S$ ejerce $F=\\dfrac{B^2S}{2\\mu_0}$; son dos. Igualando al peso: $$\\frac{B^2S}{\\mu_0}=mg\\;\\Rightarrow\\;B=\\sqrt{\\frac{\\mu_0 mg}{S}}=${tex(r.Breq, 4)}\\ \\mathrm T$$ con $S=(0{,}09)(0{,}12)=0{,}0108$ m².`,
      camara: [[30, -60, -30], [0, 0, -34]], alEntrar: pegar,
    },
    {
      titulo: '2 · Ley de Ampère en el circuito magnético',
      texto: () => `La fuerza magnetomotriz se reparte entre el hierro de la herradura, los dos entrehierros y la barra: $$NI=H_1l_{Fe}+H_0(2h)+H_2l_2=${tex(r.NIreq, 5)}\\ \\mathrm{A{\\cdot}v}\\;\\Rightarrow\\;I=${tex(r.Ireq, 4)}\\ \\mathrm A$$ Casi toda la fmm se gasta en los 18 mm de aire.`,
      camara: [[-40, -70, -10], [-17, 0, -16]], alEntrar: pegar,
    },
    {
      titulo: '3 · Con menos corriente, la barra se cae',
      texto: () => `Con $I=80$ A la fuerza magnética es $${texSI(r.F, 'N', 4)}$, menor que el peso ($${texSI(r.peso, 'N', 4)}$): la barra se suelta. Como $F\\propto B^2\\propto I^2$, un 8 % menos de corriente da un 15 % menos de fuerza.`,
      camara: [[60, -120, -20], [0, 0, -40]], alEntrar: () => { pegar(); sI.fijar(80); },
    },
    {
      titulo: '4 · Con la corriente calculada, la levanta',
      texto: () => `Con $I=${tex(c.I, 4)}$ A, apenas por encima de los ${fmt(r.Ireq, 4)} A calculados, la fuerza ($${texSI(r.F, 'N', 4)}$) supera al peso y la barra queda pegada.`,
      camara: vistaH, alEntrar: () => { sI.fijar(Math.ceil(r.Ireq * 10) / 10 + 0.1); pegar(); },
    },
    {
      titulo: 'Verificación independiente',
      texto: 'El cuaderno calcula la fuerza de otra manera, por <b>trabajo virtual</b>: deriva numéricamente la energía magnética $W=\\tfrac12\\Phi^2\\mathcal R$ respecto del espesor del entrehierro. Coincide con $B^2S/\\mu_0$ con un error menor a 0,001 %.',
      camara: vistaH, alEntrar: () => ctx.panel.mostrarHoja('cuaderno'),
    },
  ] : null;

  return {
    pasos,
    actualizar(dt) {
      const levanta = r.F >= r.peso;
      if (levanta && est.zBarra > -0.5) { est.zBarra = 0; est.vBarra = 0; }
      else if (!levanta || est.zBarra < 0) {
        // la barra cae (si la fuerza no alcanza) con gravedad a escala, hasta el piso
        const a = levanta ? 0 : -G * 100 * 0.25;
        est.vBarra += a * dt; est.zBarra += est.vBarra * dt;
        if (est.zBarra < -44) { est.zBarra = -44; est.vBarra = 0; }
      }
      movil.position.z = zBase() + est.zBarra;
      gaps[0].position.set(-c.a, 0, zBase() + c.h / 20); gaps[1].position.set(c.a, 0, zBase() + c.h / 20);
      gaps.forEach((g) => { g.material.opacity = 0.1 + 0.6 * Math.min(1, r.B / 1.3); });
      const pegada = est.zBarra > -0.5;
      lec.fijar('est', pegada ? (levanta ? 'Levanta la carga ✓' : 'No alcanza') : 'Se soltó la barra', pegada && levanta ? 'ok' : 'alerta');
      flujo.visible = pegada;
      if (pegada) flujo.actualizar(dt, 16);
    },
  };
}

// ═══════════════════════ Toroide (2.º parcial) ═══════════════════════
function crearToroide(ctx, op) {
  const { raiz, panel, hud } = ctx;
  ctx.unidad('cm', 0.01);
  ctx.rejilla({ paso: 1, radio: 18, z: -5 });
  ctx.enfocar([10, -20, 15], [0, 0, 0]);
  if (op.ejercicio) {
    panel.enunciado({ id: 'Parcial', titulo: 'Reluctancia del toroide', texto: 'Para el toroide de radios $a$ y $b$, permeabilidad $\\mu$ y $N$ vueltas, hallar la reluctancia suponiendo un campo uniforme.', supuestos: 'Supuesto del cuaderno: sección circular de diámetro $b-a$.' });
  }
  const c = { a: 6, b: 10, mur: 1000, N: 200, I: 1 };
  const grupo = new THREE.Group();
  raiz.add(grupo);
  const flujo = new FlujoParticulas(2200, { tam: 1.2, escala: 260 });
  raiz.add(flujo);
  const sP = panel.seccion('Parámetros');
  const cambiar = (k) => (v) => { c[k] = v; if (c.b <= c.a + 0.5) c.b = c.a + 0.5; construir(); };
  sP.deslizador({ etiqueta: 'Radio interior a', min: 1, max: 9, paso: 0.1, valor: c.a, unidad: 'cm', alCambiar: cambiar('a') });
  sP.deslizador({ etiqueta: 'Radio exterior b', min: 2, max: 14, paso: 0.1, valor: c.b, unidad: 'cm', alCambiar: cambiar('b') });
  sP.deslizador({ etiqueta: 'Permeabilidad relativa μr', min: 50, max: 10000, valor: c.mur, log: true, alCambiar: cambiar('mur') });
  sP.deslizador({ etiqueta: 'Vueltas N', min: 10, max: 1000, paso: 1, valor: c.N, alCambiar: cambiar('N') });
  sP.deslizador({ etiqueta: 'Corriente I', min: 0.01, max: 5, valor: c.I, log: true, unidad: 'A', alCambiar: cambiar('I') });
  const lec = sP.lecturas([
    { id: 'Ra', etiqueta: 'ℛ (campo uniforme)', unidad: 'A·v/Wb' }, { id: 'Re', etiqueta: 'ℛ (exacta, H ∝ 1/ρ)', unidad: 'A·v/Wb' },
    { id: 'phi', etiqueta: 'Flujo Φ', unidad: 'Wb' }, { id: 'Bi', etiqueta: 'B en el borde interior', unidad: 'T' }, { id: 'Bo', etiqueta: 'B en el borde exterior', unidad: 'T' },
  ]);
  const g = panel.seccion('B a través de la sección').grafica({ alto: 150, ejeX: { etiqueta: 'ρ [cm]' }, ejeY: { etiqueta: 'B', unidad: 'T' } });
  const cuaderno = panel.seccion('Cálculo (cuaderno)').cuaderno();

  function construir() {
    for (const o of [...grupo.children]) { o.geometry?.dispose(); grupo.remove(o); }
    const R = (c.a + c.b) / 2, r0 = (c.b - c.a) / 2;
    const geo = new THREE.TorusGeometry(R, r0, 48, 120);
    const mat = matHierro(); mat.opacity = 0.28;
    grupo.add(new THREE.Mesh(geo, mat));
    // devanado toroidal
    const nv = Math.min(60, Math.max(16, Math.round(c.N / 8)));
    const p = [];
    const n = nv * 40;
    for (let k = 0; k <= n; k++) {
      const s = (2 * Math.PI * nv * k) / n, ph = s / nv;
      const rr = r0 + 0.25;
      p.push((R + rr * Math.cos(s)) * Math.cos(ph), (R + rr * Math.cos(s)) * Math.sin(ph), rr * Math.sin(s));
    }
    grupo.add(crearTubo(p, 0.08, materiales.cobre(), { segmentos: n * 2 }));
    const t = toroide({ a: c.a * CM, b: c.b * CM, mur: c.mur, N: c.N, I: c.I });
    const mu = c.mur * MU0;
    const Bde = (rho) => (mu * c.N * c.I) / (2 * Math.PI * rho * CM);
    // caminos circulares dentro de la sección; las partículas internas van más rápido (B mayor)
    const caminos = [];
    for (let k = 0; k < 26; k++) {
      const rr = r0 * Math.sqrt(Math.random()) * 0.92, th = Math.random() * 2 * Math.PI;
      const rho = R + rr * Math.cos(th), z = rr * Math.sin(th);
      const pts = [];
      for (let i = 0; i <= 90; i++) { const a = (2 * Math.PI * i) / 90; pts.push(rho * Math.cos(a), rho * Math.sin(a), z); }
      const B = Bde(rho);
      caminos.push({ puntos: pts, magnitudes: pts.map(() => B), motivo: 'cerrada' });
    }
    const Bmax = Bde(c.a), Bmin = Bde(c.b);
    flujo.fijarCaminos(caminos, { densidad: 0.45, colorFn: (tt) => rampaB(0.3 + 0.7 * tt), vmin: Bmin * 0.6, vmax: Bmax });
    lec.fijar('Ra', t.Raprox); lec.fijar('Re', t.Rexacta); lec.fijar('phi', t.phiExacta); lec.fijar('Bi', Bmax); lec.fijar('Bo', Bmin);
    const d1 = [], d2 = [];
    for (let i = 0; i <= 100; i++) { const rho = c.a + ((c.b - c.a) * i) / 100; d1.push([rho, Bde(rho)]); d2.push([rho, t.phiAprox / t.S]); }
    g.serie('Exacto: B = μNI/(2πρ)', d1, { color: '#38bdf8' });
    g.serie('Campo uniforme (supuesto)', d2, { color: '#ffffff', estilo: 'discontinua', ancho: 1.4 });
    cuaderno.mostrar([
      {
        titulo: 'Ley de Ampère en el camino medio',
        datos: [`a=${tex(c.a * CM, 3)}\\,\\mathrm{m}`, `b=${tex(c.b * CM, 3)}\\,\\mathrm{m}`, `\\mu=${tex(mu, 4)}\\,\\mathrm{H/m}`],
        formula: 'H(2\\pi r)=NI,\\quad r=\\frac{a+b}{2},\\quad S=\\frac{\\pi(b-a)^2}{4}\\;\\Rightarrow\\;\\mathcal R=\\frac{NI}{\\Phi}=\\frac{2\\pi r}{\\mu S}=\\frac{4(a+b)}{\\mu(b-a)^2}',
        reemplazo: `\\mathcal R=\\frac{4(${tex(c.a * CM, 3)}+${tex(c.b * CM, 3)})}{(${tex(mu, 4)})(${tex((c.b - c.a) * CM, 3)})^2}`,
        resultado: `\\mathcal R=${tex(t.Raprox, 5)}\\,\\mathrm{A{\\cdot}v/Wb}`,
      },
      {
        titulo: '¿Qué tan buena es la suposición de campo uniforme?',
        texto: 'En realidad $H=NI/(2\\pi\\rho)$ varía en la sección. Integrando el flujo exacto sobre el círculo: $\\Phi=\\iint \\frac{\\mu NI}{2\\pi\\rho}\\,dA$.',
        resultado: `\\mathcal R_{exacta}=${tex(t.Rexacta, 5)}\\,\\mathrm{A{\\cdot}v/Wb}`,
        // No es un error del simulador: compara dos modelos físicos (campo uniforme del cuaderno vs H ∝ 1/ρ).
        verif: { etiqueta: 'Comparación de modelos: reluctancia exacta vs campo uniforme', sim: t.Rexacta, teo: t.Raprox, unidad: 'A·v/Wb', tipo: 'modelo', etiquetaSim: 'Exacta', etiquetaTeo: 'Campo uniforme' },
      },
    ]);
  }
  construir();

  // ── Ejercicio guiado del parcial ──
  // camino medio de Ampère (circunferencia de radio (a + b)/2), resaltado durante la guía
  const matCamino = new THREE.MeshBasicMaterial({ color: PALETA.acento });
  const camino = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 8, 160), matCamino);
  camino.visible = false;
  raiz.add(camino);
  const verCamino = (si) => { camino.visible = si; camino.scale.set((c.a + c.b) / 2, (c.a + c.b) / 2, 1); };
  const rT = () => toroide({ a: c.a * CM, b: c.b * CM, mur: c.mur, N: c.N, I: c.I });
  const vistaT = [[10, -20, 15], [0, 0, 0]];
  const pasos = op.ejercicio === 'Parcial' ? [
    {
      titulo: 'El problema',
      texto: () => `Un toroide de radios $a=${tex(c.a, 3)}$ cm y $b=${tex(c.b, 3)}$ cm, $\\mu_r=${tex(c.mur, 4)}$ y $N=${c.N}$ vueltas. Se pide la reluctancia suponiendo que el campo es uniforme en la sección (circular, de diámetro $b-a$).`,
      camara: vistaT, alEntrar: () => verCamino(false),
    },
    {
      titulo: '1 · Ley de Ampère en el camino medio',
      texto: () => `Sobre la circunferencia de radio $r=\\frac{a+b}{2}=${tex((c.a + c.b) / 2, 3)}$ cm (resaltada): $$\\oint\\vec H\\cdot d\\vec l=NI\\;\\Rightarrow\\;H(2\\pi r)=NI$$`,
      camara: [[0, -1, 26], [0, 0, 0]], alEntrar: () => verCamino(true),
    },
    {
      titulo: '2 · Reluctancia con campo uniforme',
      texto: () => `Con $\\Phi=\\mu HS$ y $S=\\frac{\\pi(b-a)^2}{4}$: $$\\mathcal R=\\frac{NI}{\\Phi}=\\frac{2\\pi r}{\\mu S}=\\frac{4(a+b)}{\\mu(b-a)^2}=${tex(rT().Raprox, 5)}\\ \\mathrm{A{\\cdot}v/Wb}$$`,
      camara: vistaT, alEntrar: () => verCamino(true),
    },
    {
      titulo: '3 · ¿Es realmente uniforme el campo?',
      texto: () => `No: $H=\\dfrac{NI}{2\\pi\\rho}$ es mayor en el borde interior. Las partículas de flujo de adentro van más rápido, y la gráfica de la pestaña Gráficas compara $B(\\rho)$ exacto con el supuesto uniforme. Integrando el flujo exacto: $\\mathcal R_{exacta}=${tex(rT().Rexacta, 5)}$, un ${fmt((100 * Math.abs(rT().Raprox - rT().Rexacta)) / rT().Rexacta, 2)} % de diferencia.`,
      camara: [[6, -12, 6], [6, 0, 0]], alEntrar: () => { verCamino(false); ctx.panel.mostrarHoja('graficas'); },
    },
    {
      titulo: 'Conclusión',
      texto: 'La suposición del ejercicio es buena cuando el toroide es delgado ($b-a\\ll a+b$). Prueba a cambiar $a$ y $b$: cuanto más grueso es el toroide, más se separan las dos reluctancias (pestaña Cuaderno).',
      camara: vistaT, alEntrar: () => { verCamino(false); ctx.panel.mostrarHoja('cuaderno'); },
    },
  ] : null;

  return {
    pasos,
    alCerrarGuia: () => verCamino(false),
    actualizar(dt) { flujo.actualizar(dt, 4); grupo.rotation.z += dt * 0.05; flujo.rotation.z = grupo.rotation.z; },
  };
}
