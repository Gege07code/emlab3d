// Escena · Inducción electromagnética (Faraday–Lenz) y circuito RL.
//  · Imán y bobina: el imán (modelado como corriente superficial equivalente) cae o se mueve
//    a través de una bobina; Φ se calcula con Φ = ∮A·dl y la corriente frena al imán (Lenz).
//  · Espira con campo que se apaga (Práctica 2, Ej. 4): L dI/dt + R I = −dΦ/dt.
//  · Generador: espira que gira en un campo uniforme.

import * as THREE from 'three';
import { crearConductor, unirConductores, campoB, flujoPorCirculacion, puntosEspira, puntosSolenoide } from '../fisica/magnetostatica.js';
import { MU0, G } from '../fisica/constantes.js';
import { trazarLinea, pasoRK4 } from '../fisica/integradores.js';
import { LineasCampo, FlujoParticulas, CampoFlechas } from '../visual/campos.js';
import { Flecha, crearTubo, materiales, crearEtiqueta, crearHalo } from '../visual/objetos.js';
import { escalaLog } from '../visual/colores.js';
import { rampaB, textoTiempo } from './comun.js';
import { SerieTiempo } from '../nucleo/grafica.js';
import { tex, texSI, fmt, fmtSI } from '../nucleo/formato.js';
import { tema } from '../nucleo/tema.js';

const CM = 0.01;
/** Color de las partículas de corriente sobre el cobre (oro en fondo oscuro, ocre en claro). */
const colorCorriente = () => (tema.claro ? [0.72, 0.42, 0.02] : [1, 0.8, 0.3]);

export default {
  id: 'induccion',
  grupo: 'dinamica',
  corto: 'Inducción de Faraday',
  subtitulo: 'Lenz · circuito RL',
  titulo: 'Inducción electromagnética: ley de Faraday–Lenz',
  tema: 'Tema 5 · Electrodinámica: inducción y energía magnética',
  resumen: 'Un imán cae a través de una bobina y la corriente inducida lo frena. Espira con campo que se apaga (RL) y generador de corriente alterna.',

  crear(ctx, op = {}) {
    const { raiz, panel, hud } = ctx;
    ctx.unidad('cm', 0.01);
    ctx.rejilla({ paso: 1, radio: 14, z: -12 });
    const modo = op.modo ?? 'iman';
    const esEj = op.ejercicio === 'P2-4';

    const sModo = panel.seccion('Experimento');
    sModo.selector({
      opciones: [{ valor: 'iman', texto: 'Imán y bobina' }, { valor: 'espira', texto: 'Espira RL (Ej. 9)' }, { valor: 'generador', texto: 'Generador' }],
      valor: modo, alCambiar: (v) => ctx.app.cargar('induccion', { modo: v }),
    });

    if (modo === 'espira') return crearEspira(ctx, esEj);
    if (modo === 'generador') return crearGenerador(ctx);
    return crearIman(ctx);
  },
};

// ═══════════════════════ Imán que atraviesa una bobina ═══════════════════════
function crearIman(ctx) {
  const { raiz, panel, hud } = ctx;
  // El imán parte de z = 9 cm (su extremo superior llega a 11 cm): la vista debe abarcar de −11 a +12 cm.
  ctx.enfocar([21, -31, 8], [0, 0, 1]);
  ctx.rejilla({ paso: 1, radio: 14, z: -11.2 });
  hud.leyenda([
    { color: '#ef4444', texto: 'Polo norte' }, { color: '#38bdf8', texto: 'Campo B del imán', linea: true },
    { color: '#fbbf24', texto: 'Corriente inducida' }, { color: '#a78bfa', texto: 'B inducido (Lenz)' },
  ]);

  const conf = { N: 200, Rc: 2, R: 20, Br: 1.2, a: 0.8, Lm: 4, masa: 20, movimiento: 'oscilar', abierto: false, escalaT: 0.25, z0: 9 };
  // ── Modelo físico del imán: N_eq espiras de corriente superficial K = M = Br/μ0 ──
  let condIman, tablaPhi, dzT, zMinT, Lbob;
  const estado = { z: conf.z0, v: 0, I: 0, t: 0, Q: 0, Emec0: 0 };
  const series = { phi: new SerieTiempo(900), eps: new SerieTiempo(900), I: new SerieTiempo(900), z: new SerieTiempo(900) };

  // El campo del imán es proporcional a Br: el modelo (corrientes, tabla Φ(z) y líneas) se calcula
  // UNA sola vez para Br = 1 T y después se escala. Antes se recalculaba todo en cada movimiento de
  // los deslizadores Br y N (≈ 850 ms cada vez) y la escena se trababa.
  function construirModelo() {
    const a = conf.a * CM, Lm = conf.Lm * CM;
    const M = 1 / MU0;                 // magnetización [A/m] para Br = 1 T
    const nAn = 16;                     // anillos de corriente equivalentes
    const Ianillo = (M * Lm) / nAn;
    const partes = [];
    for (let k = 0; k < nAn; k++) {
      const z = -Lm / 2 + (Lm * (k + 0.5)) / nAn;
      partes.push(crearConductor(puntosEspira(a, z, 28), Ianillo, true));
    }
    condIman = unirConductores(partes);
    // tabla Φ(z) de una espira de la bobina en función de la posición relativa del imán
    const Rc = conf.Rc * CM;
    zMinT = -0.3; dzT = 0.0025;
    const n = Math.round(0.6 / dzT) + 1;
    tablaPhi = new Float64Array(n);
    const largoBob = 1.6 * CM;
    for (let i = 0; i < n; i++) {
      const zrel = zMinT + i * dzT; // z del imán respecto del plano medio de la bobina
      let s = 0;
      for (const f of [-0.33, 0, 0.33]) s += flujoPorCirculacion(condIman, puntosEspira(Rc, -zrel + f * largoBob, 40));
      tablaPhi[i] = s / 3;
    }
    calcularL();
  }
  /** Inductancia de la bobina corta (fórmula de Wheeler): solo depende de N. */
  function calcularL() {
    const Rc = conf.Rc * CM, largoBob = 1.6 * CM;
    Lbob = (MU0 * conf.N ** 2 * Math.PI * Rc * Rc) / (largoBob + 0.9 * Rc);
  }
  const phiEn = (z) => {
    const u = (z - zMinT) / dzT;
    const i = Math.max(0, Math.min(tablaPhi.length - 2, Math.floor(u)));
    const f = Math.max(0, Math.min(1, u - i));
    return conf.Br * (tablaPhi[i] * (1 - f) + tablaPhi[i + 1] * f);
  };
  const dphiEn = (z) => (phiEn(z + dzT) - phiEn(z - dzT)) / (2 * dzT);

  // ── Objetos 3D ──
  const iman = new THREE.Group();
  const matN = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4, metalness: 0.3 });
  const matS = new THREE.MeshStandardMaterial({ color: 0x9aa6b8, roughness: 0.4, metalness: 0.4 });
  const mitadN = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 48).rotateX(Math.PI / 2), matN);
  const mitadS = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 48).rotateX(Math.PI / 2), matS);
  iman.add(mitadN, mitadS);
  const etN = crearEtiqueta('N'); const etS = crearEtiqueta('S');
  iman.add(etN, etS);
  const lineasIman = new LineasCampo({ ancho: 1.6, puntas: true, opacidad: 0.75 });
  iman.add(lineasIman);
  const bobina = new THREE.Group();
  const matCobre = materiales.cobre();
  const corrBob = new FlujoParticulas(500, { tam: 1, escala: 240 });
  const flechaInd = new Flecha(0xa78bfa, 1.4);
  const foco = crearHalo(0xfbbf24, 3, 0);
  foco.position.set(conf.Rc + 3, 0, 0);
  const bombilla = new THREE.Mesh(new THREE.SphereGeometry(0.45, 24, 16), new THREE.MeshStandardMaterial({ color: 0x3a3320, emissive: 0xfbbf24, emissiveIntensity: 0, roughness: 0.2, transparent: true, opacity: 0.85 }));
  bombilla.position.copy(foco.position);
  const etqBomb = crearEtiqueta('R', 'tenue');
  etqBomb.position.set(conf.Rc + 3, 0, -0.8);
  raiz.add(iman, bobina, corrBob, flechaInd, foco, bombilla, etqBomb);

  let listaLineas = [];
  const colorearLineas = () => lineasIman.fijar(listaLineas, (m) => rampaB(escalaLog(m * conf.Br, 1e-4, 0.5)), { cada: 3, tamPunta: 1 });
  function construirVisual() {
    const a = conf.a, Lm = conf.Lm;
    mitadN.scale.set(a, a, Lm / 2); mitadN.position.z = Lm / 4;
    mitadS.scale.set(a, a, Lm / 2); mitadS.position.z = -Lm / 4;
    etN.position.set(0, 0, Lm / 2 + 0.5); etS.position.set(0, 0, -Lm / 2 - 0.2);
    // líneas de campo del imán (en el sistema del imán: se mueven con él)
    const campo = (x, y, z, o) => campoB(condIman, x * CM, y * CM, z * CM, o);
    const lista = [];
    for (const r of [0.25, 0.55, 0.85]) {
      for (let k = 0; k < 6; k++) {
        const t = (2 * Math.PI * k) / 6 + r;
        const p0 = [r * a * Math.cos(t), r * a * Math.sin(t), 0];
        const opT = { paso: 0.1, maxPasos: 700, limite: 16, cerrar: 0.25 };
        const ida = trazarLinea(campo, p0, 1, opT);
        if (ida.motivo === 'cerrada') { lista.push(ida); continue; }
        const vuelta = trazarLinea(campo, p0, -1, opT);
        const inv = []; for (let i = vuelta.puntos.length / 3 - 1; i >= 0; i--) inv.push(vuelta.puntos[i * 3], vuelta.puntos[i * 3 + 1], vuelta.puntos[i * 3 + 2]);
        lista.push({ puntos: inv.concat(ida.puntos.slice(3)), magnitudes: vuelta.magnitudes.slice().reverse().concat(ida.magnitudes) });
      }
    }
    listaLineas = lista;
    colorearLineas();
    construirBobina();
  }
  function construirBobina() {
    for (const c of [...bobina.children]) { c.geometry.dispose(); bobina.remove(c); }
    const vueltasVis = Math.min(14, Math.max(4, Math.round(conf.N / 25)));
    const pts = puntosSolenoide(conf.Rc, 1.6, vueltasVis, 36);
    bobina.add(crearTubo(Array.from(pts), 0.09, matCobre, { segmentos: 600 }));
    // cables hacia la resistencia (bombilla)
    const ext = [conf.Rc, 0, 0.8, conf.Rc + 3, 0, 0.8, conf.Rc + 3, 0, 0.3];
    bobina.add(crearTubo(ext, 0.05, matCobre, { segmentos: 20 }));
    bobina.add(crearTubo([conf.Rc, 0, -0.8, conf.Rc + 3, 0, -0.8, conf.Rc + 3, 0, -0.3], 0.05, matCobre, { segmentos: 20 }));
    corrBob.fijarCaminos([{ puntos: Array.from(pts), magnitudes: [], motivo: '' }], { densidad: 0.35, colorFn: colorCorriente });
    corrBob.userData.pts = Array.from(pts);
  }

  // ── Panel ──
  const sM = panel.seccion('Movimiento del imán');
  sM.selector({ opciones: [{ valor: 'oscilar', texto: 'Oscila' }, { valor: 'caer', texto: 'Cae' }, { valor: 'manual', texto: 'Arrastrar' }],
    valor: conf.movimiento, alCambiar: (v) => { conf.movimiento = v; reiniciar(); ajustarControles(); } });
  const [btSoltar] = sM.botones([{ texto: 'Soltar el imán', tipo: 'prim', alHacerClic: () => { reiniciar(); estado.suelto = true; } }, { texto: 'Subirlo', alHacerClic: () => reiniciar() }]);
  const notaMov = sM.nota('');
  sM.deslizador({ etiqueta: 'Velocidad de la simulación', min: 0.02, max: 1, valor: conf.escalaT, log: true, formato: (v) => `×${fmt(v, 2)}`, alCambiar: (v) => { conf.escalaT = v; } });
  const sMasa = sM.deslizador({ etiqueta: 'Masa del imán (al caer)', min: 5, max: 200, valor: conf.masa, log: true, unidad: 'g', alCambiar: (v) => { conf.masa = v; } });
  sM.deslizador({ etiqueta: 'Remanencia del imán Br', min: 0.1, max: 1.4, paso: 0.01, valor: conf.Br, unidad: 'T', alCambiar: (v) => { conf.Br = v; colorearLineas(); } });
  const sB = panel.seccion('Bobina y circuito');
  sB.deslizador({ etiqueta: 'Número de vueltas N', min: 10, max: 1000, paso: 1, valor: conf.N, log: true, alCambiar: (v) => { conf.N = Math.round(v); calcularL(); construirBobina(); } });
  sB.deslizador({ etiqueta: 'Resistencia R (la bombilla)', min: 0.5, max: 500, valor: conf.R, log: true, unidad: 'Ω', alCambiar: (v) => { conf.R = v; } });
  sB.interruptor({ etiqueta: 'Circuito abierto (sin corriente)', valor: false, alCambiar: (v) => { conf.abierto = v; } });
  sB.nota('Más vueltas o un imán más fuerte dan más fem; menos resistencia, más corriente (la bombilla brilla más) y más frenado. Con el circuito abierto hay fem pero no corriente.');
  function ajustarControles() {
    const cae = conf.movimiento === 'caer';
    btSoltar.parentElement.hidden = !cae;
    sMasa.el.hidden = !cae;
    notaMov.innerHTML = cae ? 'El imán cae por la bobina y la corriente inducida lo frena (ley de Lenz). Con poca resistencia cae más lento.'
      : conf.movimiento === 'oscilar' ? 'El imán entra y sale de la bobina: mira los dos pulsos opuestos de ε en las gráficas.'
        : 'Arrastra el imán hacia arriba y hacia abajo con el ratón.';
  }
  const lec = sB.lecturas([
    { id: 'z', etiqueta: 'Posición del imán z', unidad: 'm' },
    { id: 'v', etiqueta: 'Velocidad v', unidad: 'm/s' },
    { id: 'phi', etiqueta: 'Flujo por vuelta Φ', unidad: 'Wb' },
    { id: 'eps', etiqueta: 'fem inducida ε', unidad: 'V' },
    { id: 'I', etiqueta: 'Corriente I', unidad: 'A' },
    { id: 'F', etiqueta: 'Fuerza de frenado', unidad: 'N' },
    { id: 'L', etiqueta: 'Inductancia de la bobina L', unidad: 'H' },
  ]);
  const sG = panel.seccion('Gráficas en el tiempo');
  const gPhi = sG.grafica({ alto: 120, ejeX: { etiqueta: 't [s]' }, ejeY: { etiqueta: 'NΦ', unidad: 'Wb' } });
  const gEps = sG.grafica({ alto: 120, ejeX: { etiqueta: 't [s]' }, ejeY: { etiqueta: 'ε', unidad: 'V' }, simetricaY: true });
  const sC = panel.seccion('Cálculo (cuaderno)');
  const cuaderno = sC.cuaderno();

  ctx.interaccion.agregar(iman, { plano: 'xz', alArrastrar: (p) => { if (conf.movimiento === 'manual') { arrastreZ = THREE.MathUtils.clamp(p.z, -14, 14); } } });
  let arrastreZ = null;

  function reiniciar() {
    estado.z = conf.movimiento === 'manual' ? 8 : conf.z0;
    estado.v = 0; estado.I = 0; estado.t = 0; estado.Q = 0; estado.UL = 0; estado.eps = 0; estado.F = 0;
    estado.suelto = conf.movimiento !== 'caer';
    estado.Emec0 = conf.masa * 1e-3 * G * estado.z * CM;
    arrastreZ = null;
    Object.values(series).forEach((s) => s.limpiar());
  }

  function paso(h) {
    const m = conf.masa * 1e-3;
    const nsub = 40, dt = h / nsub;
    for (let k = 0; k < nsub; k++) {
      const z = estado.z * CM;
      const dphi = dphiEn(z);
      let vz = estado.v;
      if (conf.movimiento === 'oscilar') {
        const w = 2 * Math.PI * 1.2;
        const zz = 9 * Math.cos(w * (estado.t + dt));
        vz = ((zz - estado.z) * CM) / dt;
        estado.z = zz;
      } else if (conf.movimiento === 'manual') {
        const obj = arrastreZ ?? estado.z;
        const zz = estado.z + (obj - estado.z) * Math.min(1, dt * 12);
        vz = ((zz - estado.z) * CM) / dt;
        estado.z = zz;
      }
      const eps = -conf.N * dphi * vz;
      // circuito RL (integración exacta con fem constante en el subpaso: estable aunque L/R sea pequeño)
      if (conf.abierto) estado.I = 0;
      else {
        const Iss = eps / conf.R;
        estado.I = Iss + (estado.I - Iss) * Math.exp((-conf.R * dt) / Lbob);
      }
      const F = conf.N * dphi * estado.I; // fuerza magnética sobre el imán (Lenz)
      if (conf.movimiento === 'caer') {
        const acc = -G + F / m;
        estado.v += acc * dt;
        estado.z += (estado.v * dt) / CM;
        if (estado.z < -9) { estado.z = -9; estado.v = 0; }
      } else estado.v = vz;
      estado.Q += estado.I * estado.I * conf.R * dt;
      estado.t += dt;
      estado.eps = eps; estado.F = F; estado.phi = phiEn(estado.z * CM);
    }
    series.phi.agregar(estado.t, conf.N * estado.phi);
    series.eps.agregar(estado.t, estado.eps);
  }

  function dibujar() {
    iman.position.z = estado.z;
    lec.fijar('z', estado.z * CM); lec.fijar('v', estado.v); lec.fijar('phi', estado.phi ?? 0);
    lec.fijar('eps', estado.eps ?? 0); lec.fijar('I', estado.I); lec.fijar('F', Math.abs(estado.F ?? 0)); lec.fijar('L', Lbob);
    tGraf += 1;
    if (tGraf % 4 === 0) {
      gPhi.serie('NΦ(t)', series.phi.datos, { color: '#38bdf8' });
      gEps.serie('ε(t)', series.eps.datos, { color: '#fbbf24' });
    }
    // corriente visual y Lenz
    const Imax = (conf.N * 0.02 * 2) / conf.R;
    const t = Math.min(1, Math.abs(estado.I) / Imax);
    bombilla.material.emissiveIntensity = 3 * t;
    foco.material.opacity = 0.9 * t;
    // B inducido en el centro de la bobina: μ0 N I / (2 Rc)
    const Bind = (MU0 * conf.N * estado.I) / (2 * conf.Rc * CM);
    flechaInd.fijar(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, Math.sign(Bind) || 1), Math.abs(Bind) > 1e-7 ? 0.8 + 3 * escalaLog(Math.abs(Bind), 1e-6, 1e-2) : 0);
    // energía: E_mec inicial = E_mec actual + calor + energía en L
    const m = conf.masa * 1e-3;
    const Emec = 0.5 * m * estado.v ** 2 + m * G * estado.z * CM;
    const UL = 0.5 * Lbob * estado.I ** 2;
    const bl = [
      {
        titulo: 'Ley de Faraday–Lenz',
        formula: '\\varepsilon=-N\\frac{d\\Phi}{dt}=-N\\frac{d\\Phi}{dz}\\,v',
        texto: '$\\Phi(z)$ se calcula con el teorema de Stokes, $\\Phi=\\oint \\vec A\\cdot d\\vec l$, donde $\\vec A$ es el potencial vector del imán (16 anillos de corriente superficial $K=M=B_r/\\mu_0$).',
        datos: [`N=${conf.N}`, `\\Phi=${texSI(estado.phi ?? 0, 'Wb', 3)}`, `v=${tex(estado.v, 3)}\\,\\mathrm{m/s}`],
        reemplazo: `\\varepsilon=-(${conf.N})(${tex(dphiEn(estado.z * CM), 3)})(${tex(estado.v, 3)})`,
        resultado: `\\varepsilon=${texSI(estado.eps ?? 0, 'V', 3)}`,
      },
      {
        titulo: 'Circuito RL y frenado magnético',
        formula: 'L\\frac{dI}{dt}+RI=\\varepsilon\\qquad F=N\\,I\\,\\frac{d\\Phi}{dz}',
        resultado: `I=${texSI(estado.I, 'A', 3)}\\quad F=${texSI(Math.abs(estado.F ?? 0), 'N', 3)}`,
      },
    ];
    if (conf.movimiento === 'caer' && estado.t > 0 && estado.z > -8.95) {
      bl.push({
        titulo: 'Conservación de la energía',
        texto: 'La energía mecánica que pierde el imán aparece como calor en la resistencia ($\\int I^2R\\,dt$) más la energía guardada en la bobina ($\\tfrac12 LI^2$).',
        formula: 'E_{mec,0}-E_{mec}=Q_{Joule}+\\tfrac12 L I^2',
        resultado: `${texSI(estado.Emec0 - Emec, 'J', 4)}\\;\\text{vs}\\;${texSI(estado.Q + UL, 'J', 4)}`,
        verif: estado.Q > 1e-9 ? { etiqueta: 'Verificación: balance de energía', sim: estado.Q + UL, teo: estado.Emec0 - Emec, unidad: 'J', tolerancia: 2 } : undefined,
      });
    }
    cuaderno.mostrar(bl);
  }

  let tGraf = 0;
  construirModelo();
  construirVisual();
  reiniciar();
  ajustarControles();

  return {
    actualizar(dt) {
      const h = dt * conf.escalaT;
      if (h > 0 && estado.suelto) paso(h);
      if (!estado.suelto) estado.phi = phiEn(estado.z * CM);
      // partículas de corriente: velocidad y sentido según I
      if (corrBob.userData.pts) corrBob.actualizar(dt, Math.max(-12, Math.min(12, (estado.I / Math.max(1e-6, (conf.N * 0.02) / conf.R)) * 8)));
      dibujar();
      hud.tiempo(estado.suelto ? textoTiempo(estado.t, conf.escalaT) : 'Pulsa «Soltar el imán» para dejarlo caer a través de la bobina');
    },
  };
}

// ═══════════════════════ Espira en un campo que se apaga (P2-4) ═══════════════════════
function crearEspira(ctx, esEj) {
  const { raiz, panel, hud } = ctx;
  ctx.enfocar([10, -14, 9], [0, 0, 0]);
  ctx.rejilla({ paso: 1, radio: 12, z: -6 });
  hud.leyenda([
    { color: '#38bdf8', texto: 'Campo externo B(t)' }, { color: '#fbbf24', texto: 'Corriente inducida' }, { color: '#a78bfa', texto: 'B inducido (Lenz)' },
  ]);
  if (esEj) {
    panel.enunciado({
      id: 'P2-4', titulo: 'Espira en un campo que se apaga',
      texto: 'Una espira circular de radio $a$, resistencia $R$ y autoinductancia $L$ es perpendicular a un campo uniforme que se apaga exponencialmente con tiempo característico $\\tau$. Calcular $I(t)$. ¿En qué condiciones sigue circulando corriente después de apagado el campo?',
    });
  }
  const conf = { a: 5, R: 0.5, L: 200, B0: 0.5, tau: 1, superconductor: false }; // cm, Ω, µH, T, ms
  const est = { t: 0, I: 0, activo: false };
  const sI = new SerieTiempo(1500), sA = new SerieTiempo(1500), sB = new SerieTiempo(1500), sE = new SerieTiempo(1500);

  // ── Objetos ──
  const flechas = new CampoFlechas(300, { color: 0x38bdf8 });
  const espira = new THREE.Group();
  const matCobre = materiales.cobre();
  const corr = new FlujoParticulas(400, { tam: 1.1, escala: 240 });
  const flechaInd = new Flecha(0xa78bfa, 1.6);
  const disco = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }));
  raiz.add(flechas.malla, espira, corr, flechaInd, disco);

  function construir() {
    for (const c of [...espira.children]) { c.geometry.dispose(); espira.remove(c); }
    const pts = Array.from(puntosEspira(conf.a, 0, 96));
    espira.add(crearTubo([...pts, pts[0], pts[1], pts[2]], 0.16, matCobre, { segmentos: 300 }));
    disco.scale.setScalar(conf.a);
    corr.fijarCaminos([{ puntos: [...pts, pts[0], pts[1], pts[2]], magnitudes: [], motivo: 'cerrada' }], { densidad: 1.2, colorFn: colorCorriente });
  }

  // ── Panel ──
  const sP = panel.seccion('Parámetros');
  sP.deslizador({ etiqueta: 'Radio de la espira a', min: 1, max: 8, paso: 0.1, valor: conf.a, unidad: 'cm', alCambiar: (v) => { conf.a = v; construir(); reiniciar(); } });
  const sR = sP.deslizador({ etiqueta: 'Resistencia R', min: 0.01, max: 10, valor: conf.R, log: true, unidad: 'Ω', alCambiar: (v) => { conf.R = v; reiniciar(); } });
  sP.deslizador({ etiqueta: 'Autoinductancia L', min: 10, max: 5000, valor: conf.L, log: true, unidad: 'µH', alCambiar: (v) => { conf.L = v; reiniciar(); } });
  sP.deslizador({ etiqueta: 'Campo inicial B₀', min: 0.01, max: 2, valor: conf.B0, log: true, unidad: 'T', alCambiar: (v) => { conf.B0 = v; reiniciar(); } });
  sP.deslizador({ etiqueta: 'Tiempo característico τ', min: 0.05, max: 20, valor: conf.tau, log: true, unidad: 'ms', alCambiar: (v) => { conf.tau = v; reiniciar(); } });
  const sSup = sP.interruptor({ etiqueta: 'Espira superconductora (R = 0)', valor: false, alCambiar: (v) => { conf.superconductor = v; sR.habilitar(!v); reiniciar(); } });
  sP.botones([{ texto: 'Apagar el campo (t = 0)', tipo: 'prim', alHacerClic: () => { reiniciar(); est.activo = true; } }, { texto: 'Reiniciar', alHacerClic: () => reiniciar() }]);
  const lec = sP.lecturas([
    { id: 't', etiqueta: 'Tiempo t', unidad: 's' }, { id: 'B', etiqueta: 'Campo B(t)', unidad: 'T' },
    { id: 'eps', etiqueta: 'fem ε(t)', unidad: 'V' }, { id: 'I', etiqueta: 'Corriente I(t) (RK4)', unidad: 'A' },
    { id: 'Ia', etiqueta: 'Corriente I(t) (analítica)', unidad: 'A' }, { id: 'LR', etiqueta: 'Constante L/R', unidad: 's' },
  ]);
  const sG = panel.seccion('Gráficas');
  const gB = sG.grafica({ alto: 110, ejeX: { etiqueta: 't [ms]' }, ejeY: { etiqueta: 'B', unidad: 'T' } });
  const gI = sG.grafica({ alto: 150, ejeX: { etiqueta: 't [ms]' }, ejeY: { etiqueta: 'I', unidad: 'A' } });
  const sC = panel.seccion('Cálculo (cuaderno)');
  const cuaderno = sC.cuaderno();

  const Rv = () => (conf.superconductor ? 0 : conf.R);
  const Lh = () => conf.L * 1e-6;
  const tauS = () => conf.tau * 1e-3;
  const area = () => Math.PI * (conf.a * CM) ** 2;
  /** Solución analítica de L dI/dt + R I = (π a² B0 / τ) e^{−t/τ}, con I(0) = 0. */
  function Ianal(t) {
    const A = area() * conf.B0, R = Rv(), L = Lh(), tau = tauS();
    if (R === 0) return (A / L) * (1 - Math.exp(-t / tau));
    if (Math.abs(R * tau - L) < 1e-12 * L) return (A / (L * tau)) * t * Math.exp(-t / tau);
    return (A / (R * tau - L)) * (Math.exp(-t / tau) - Math.exp((-R * t) / L));
  }
  const fem = (t) => ((area() * conf.B0) / tauS()) * Math.exp(-t / tauS());

  function reiniciar() {
    est.t = 0; est.I = 0; est.activo = false;
    sI.limpiar(); sA.limpiar(); sB.limpiar(); sE.limpiar();
  }

  function paso(h) {
    const R = Rv(), L = Lh();
    const f = (t, y) => [(fem(t) - R * y[0]) / L];
    const nsub = 50, dt = h / nsub;
    for (let k = 0; k < nsub; k++) {
      est.I = pasoRK4(f, est.t, [est.I], dt)[0];
      est.t += dt;
    }
    sI.agregar(est.t * 1e3, est.I); sA.agregar(est.t * 1e3, Ianal(est.t));
    sB.agregar(est.t * 1e3, conf.B0 * Math.exp(-est.t / tauS()));
  }

  construir();
  reiniciar();

  // ── Ejercicio guiado P2-4 ──
  const apagar = () => { reiniciar(); est.activo = true; };
  // al abrir la escena el campo se apaga solo (así se ve la corriente inducida sin tocar nada)
  setTimeout(() => { if (!est.activo && est.t === 0) apagar(); }, 900);
  const vistaE = [[10, -14, 9], [0, 0, 0]];
  const pasos = esEj ? [
    {
      titulo: 'El problema',
      texto: () => `Una espira de radio $a=${tex(conf.a, 3)}$ cm, con $R=${tex(conf.R, 3)}\\ \\Omega$ y $L=${tex(conf.L, 3)}\\ \\mu\\mathrm H$, está en un campo uniforme perpendicular $B_0=${tex(conf.B0, 3)}$ T (flechas azules). En $t=0$ el campo empieza a apagarse: $B=B_0e^{-t/\\tau}$ con $\\tau=${tex(conf.tau, 3)}$ ms.`,
      camara: vistaE, alEntrar: () => { sSup.fijar(false); reiniciar(); },
    },
    {
      titulo: '1 · Ley de Faraday: el flujo que cambia induce una fem',
      texto: () => `El flujo es $\\Phi=\\pi a^2B$. Al apagarse el campo: $$\\varepsilon=-\\frac{d\\Phi}{dt}=\\frac{\\pi a^2B_0}{\\tau}e^{-t/\\tau},\\qquad \\varepsilon(0)=${texSI(fem(0), 'V', 4)}$$ Observa cómo se acortan las flechas azules mientras el campo decae.`,
      camara: [[7, -10, 7], [0, 0, 0]], alEntrar: apagar,
    },
    {
      titulo: '2 · Circuito RL de la espira',
      texto: () => `La espira tiene resistencia e inductancia propia, así que la corriente cumple $$L\\frac{dI}{dt}+RI=\\frac{\\pi a^2B_0}{\\tau}e^{-t/\\tau}\\;\\Rightarrow\\; I(t)=\\frac{\\pi a^2B_0}{R\\tau-L}\\left(e^{-t/\\tau}-e^{-Rt/L}\\right)$$ La gráfica $I(t)$ (pestaña Gráficas) sube, alcanza un máximo y vuelve a cero. Pasa el ratón sobre ella para leer valores.`,
      camara: vistaE, alEntrar: () => { apagar(); ctx.panel.mostrarHoja('graficas'); },
    },
    {
      titulo: '3 · Ley de Lenz',
      texto: 'La corriente inducida (partículas sobre el cobre) circula en el sentido que <b>se opone a la disminución del flujo</b>: su campo propio (flecha violeta) apunta en el mismo sentido que el campo que se apaga, intentando mantenerlo.',
      camara: [[4, -8, 10], [0, 0, 0]], alEntrar: apagar,
    },
    {
      titulo: '4 · ¿Sigue circulando corriente sin campo?',
      texto: () => `Con $R\\neq0$ no: la corriente se extingue con la constante $L/R=${tex((conf.L * 1e-6) / conf.R * 1e3, 3)}$ ms. En una espira <b>superconductora</b> ($R=0$) el flujo total se conserva, $LI+\\pi a^2B=\\pi a^2B_0$, y la corriente queda circulando para siempre: $$I_\\infty=\\frac{\\pi a^2B_0}{L}=${texSI((area() * conf.B0) / Lh(), 'A', 4)}$$ Así funcionan los imanes superconductores de la resonancia magnética.`,
      camara: vistaE, alEntrar: () => { sSup.fijar(true); apagar(); },
    },
    {
      titulo: 'Verificación independiente',
      texto: 'El simulador no usa la fórmula para mover la corriente: integra la ecuación diferencial con Runge–Kutta de 4.º orden (50 subpasos por cuadro). La curva numérica cae sobre la analítica y el error está en la pestaña Cuaderno.',
      camara: vistaE, alEntrar: () => { sSup.fijar(false); apagar(); ctx.panel.mostrarHoja('cuaderno'); },
    },
  ] : null;

  return {
    pasos,
    actualizar(dt) {
      // la animación muestra ≈ 8 τ en 6 s reales
      const escala = (8 * tauS()) / 6;
      if (est.activo && dt > 0 && est.t < 12 * Math.max(tauS(), Lh() / Math.max(Rv(), 1e-9)) && est.t < 0.5) paso(dt * escala);
      const B = est.activo || est.t > 0 ? conf.B0 * Math.exp(-est.t / tauS()) : conf.B0;
      // flechas del campo externo
      const pos = [], vec = [];
      for (let x = -9; x <= 9; x += 2) for (let y = -9; y <= 9; y += 2) { if (x * x + y * y > 100) continue; pos.push(x, y, -3); vec.push(0, 0, B); }
      flechas.actualizar(pos, vec, { longitud: 6, vmin: conf.B0 / 1000, vmax: conf.B0, modo: 'lineal' });
      const Ipico = Math.max(...sA.datos.map((d) => Math.abs(d[1])), 1e-12);
      corr.actualizar(dt, (est.I / Ipico) * 10);
      const Bind = (MU0 * est.I) / (2 * conf.a * CM);
      flechaInd.fijar(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 1), Math.abs(est.I) > 1e-9 ? 1 + 4 * Math.min(1, Math.abs(est.I) / Ipico) : 0);
      void Bind;
      lec.fijar('t', est.t); lec.fijar('B', B); lec.fijar('eps', est.activo || est.t > 0 ? fem(est.t) : 0);
      lec.fijar('I', est.I); lec.fijar('Ia', Ianal(est.t)); lec.fijar('LR', Rv() > 0 ? Lh() / Rv() : Infinity);
      gB.serie('B(t)', sB.datos, { color: '#38bdf8' });
      gI.serie('I(t) numérica (RK4)', sI.datos, { color: '#fbbf24' });
      gI.serie('I(t) analítica', sA.datos, { color: '#ffffff', estilo: 'discontinua', ancho: 1.4 });
      hud.tiempo(est.activo ? `t = ${fmtSI(est.t, 's', 3)}   ·   cámara lenta (8τ ≈ 6 s)` : 'Pulsa «Apagar el campo» para empezar');

      const A = area() * conf.B0;
      cuaderno.mostrar([
        {
          titulo: 'Datos y fem inducida',
          datos: [`a=${tex(conf.a * CM, 3)}\\,\\mathrm{m}`, `R=${tex(Rv(), 3)}\\,\\Omega`, `L=${tex(Lh(), 3)}\\,\\mathrm{H}`, `B_0=${tex(conf.B0, 3)}\\,\\mathrm{T}`, `\\tau=${tex(tauS(), 3)}\\,\\mathrm{s}`],
          formula: 'B=B_0e^{-t/\\tau}\\;\\Rightarrow\\;\\varepsilon=-\\frac{d\\Phi}{dt}=\\frac{\\pi a^2B_0}{\\tau}e^{-t/\\tau}',
          reemplazo: `\\varepsilon(0)=\\frac{\\pi(${tex(conf.a * CM, 3)})^2(${tex(conf.B0, 3)})}{${tex(tauS(), 3)}}`,
          resultado: `\\varepsilon(0)=${texSI(A / tauS(), 'V', 4)}`,
        },
        {
          titulo: 'Ecuación del circuito y solución',
          formula: Rv() === 0
            ? 'L\\frac{dI}{dt}=\\frac{\\pi a^2B_0}{\\tau}e^{-t/\\tau}\\;\\Rightarrow\\;I(t)=\\frac{\\pi a^2B_0}{L}\\left(1-e^{-t/\\tau}\\right)'
            : 'L\\frac{dI}{dt}+RI=\\frac{\\pi a^2B_0}{\\tau}e^{-t/\\tau}\\;\\Rightarrow\\;I(t)=\\frac{\\pi a^2B_0}{R\\tau-L}\\left(e^{-t/\\tau}-e^{-Rt/L}\\right)',
          resultado: `I(${texSI(est.t, 's', 3)})=${texSI(Ianal(est.t), 'A', 4)}`,
          verif: est.t > 0 ? { etiqueta: 'Verificación: integración RK4 vs solución analítica', sim: est.I, teo: Ianal(est.t), unidad: 'A', tolerancia: 0.5 } : undefined,
        },
        {
          titulo: '¿Cuándo sigue circulando corriente?',
          texto: Rv() === 0
            ? 'Con $R=0$ (superconductor) la corriente tiende a $I_\\infty=\\pi a^2B_0/L$ y <b>circula indefinidamente</b>: la espira conserva el flujo que tenía.'
            : `Si $L/R\\gg\\tau$ la corriente decae lentamente como $I\\approx\\frac{\\pi a^2B_0}{L}e^{-Rt/L}$ y sigue circulando mucho después de apagado el campo. Ahora $L/R=${tex(Lh() / Rv(), 3)}\\,\\mathrm{s}$ y $\\tau=${tex(tauS(), 3)}\\,\\mathrm{s}$.`,
          resultado: Rv() === 0 ? `I_\\infty=${texSI(A / Lh(), 'A', 4)}` : undefined,
        },
      ]);
    },
  };
}

// ═══════════════════════ Generador de corriente alterna ═══════════════════════
function crearGenerador(ctx) {
  const { raiz, panel, hud } = ctx;
  ctx.enfocar([12, -16, 9], [0, 0, 0]);
  hud.leyenda([{ color: '#38bdf8', texto: 'Campo B uniforme' }, { color: '#fbbf24', texto: 'Corriente inducida' }, { color: '#5eead4', texto: 'Normal de la espira' }]);
  const conf = { B: 0.2, N: 50, ancho: 6, alto: 8, f: 1, escalaT: 1 };
  const est = { t: 0, th: 0 };
  const serie = new SerieTiempo(600), serieN = new SerieTiempo(600);
  const flechas = new CampoFlechas(400, { color: 0x38bdf8 });
  const espira = new THREE.Group();
  const matCobre = materiales.cobre();
  const normal = new Flecha(0x5eead4, 1.2);
  const corr = new FlujoParticulas(400, { tam: 1.1, escala: 240 });
  espira.add(corr);
  raiz.add(flechas.malla, espira, normal);
  // polos del imán (visual)
  const matN = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 }), matS = new THREE.MeshStandardMaterial({ color: 0x9aa6b8, roughness: 0.5 });
  const polo1 = new THREE.Mesh(new THREE.BoxGeometry(2, 12, 12), matN); polo1.position.x = -10;
  const polo2 = new THREE.Mesh(new THREE.BoxGeometry(2, 12, 12), matS); polo2.position.x = 10;
  raiz.add(polo1, polo2);

  function construir() {
    for (const c of [...espira.children]) if (c !== corr) { c.geometry.dispose(); espira.remove(c); }
    const a = conf.ancho / 2, b = conf.alto / 2;
    const pts = [0, -a, -b, 0, a, -b, 0, a, b, 0, -a, b, 0, -a, -b];
    espira.add(crearTubo(pts, 0.14, matCobre, { segmentos: 200 }));
    corr.fijarCaminos([{ puntos: pts, magnitudes: [], motivo: 'cerrada' }], { densidad: 1.6, colorFn: colorCorriente });
    const pos = [], vec = [];
    for (let y = -5; y <= 5; y += 2.5) for (let z = -5; z <= 5; z += 2.5) for (let x = -8; x <= 8; x += 4) { pos.push(x, y, z); vec.push(conf.B, 0, 0); }
    flechas.actualizar(pos, vec, { longitud: 2.2, vmin: 1e-4, vmax: 1, modo: 'fija' });
  }
  const sP = panel.seccion('Generador');
  sP.deslizador({ etiqueta: 'Campo B', min: 0.01, max: 1.5, valor: conf.B, log: true, unidad: 'T', alCambiar: (v) => { conf.B = v; construir(); } });
  sP.deslizador({ etiqueta: 'Vueltas N', min: 1, max: 500, paso: 1, valor: conf.N, log: true, alCambiar: (v) => { conf.N = Math.round(v); } });
  sP.deslizador({ etiqueta: 'Frecuencia de giro f', min: 0.1, max: 60, valor: conf.f, log: true, unidad: 'Hz', alCambiar: (v) => { conf.f = v; } });
  sP.deslizador({ etiqueta: 'Velocidad de la simulación', min: 0.005, max: 1, valor: 1, log: true, formato: (v) => `×${fmt(v, 2)}`, alCambiar: (v) => { conf.escalaT = v; } });
  const lec = sP.lecturas([{ id: 'th', etiqueta: 'Ángulo θ', unidad: '°', si: false }, { id: 'phi', etiqueta: 'Flujo Φ = BA cos θ', unidad: 'Wb' }, { id: 'eps', etiqueta: 'fem ε', unidad: 'V' }, { id: 'max', etiqueta: 'fem máxima NBAω', unidad: 'V' }]);
  const g = panel.seccion('Gráfica').grafica({ alto: 150, ejeX: { etiqueta: 't [s]' }, ejeY: { etiqueta: 'ε', unidad: 'V' }, simetricaY: true });
  const cuaderno = panel.seccion('Cálculo (cuaderno)').cuaderno();
  construir();
  return {
    actualizar(dt) {
      const w = 2 * Math.PI * conf.f;
      const A = conf.ancho * conf.alto * CM * CM;
      const h = dt * conf.escalaT;
      const thAnt = est.th;
      est.t += h; est.th = w * est.t;
      espira.rotation.z = est.th;
      const n = new THREE.Vector3(Math.cos(est.th), Math.sin(est.th), 0);
      normal.fijar(new THREE.Vector3(0, 0, 0), n, 3.5);
      const phi = conf.B * A * Math.cos(est.th);
      const eps = conf.N * conf.B * A * w * Math.sin(est.th);
      // verificación por diferencias finitas de −N dΦ/dt
      const epsNum = h > 0 ? (-conf.N * (conf.B * A * Math.cos(est.th) - conf.B * A * Math.cos(thAnt))) / h : eps;
      if (h > 0) { serie.agregar(est.t, eps); serieN.agregar(est.t, epsNum); }
      corr.actualizar(dt, (eps / (conf.N * conf.B * A * w)) * 9);
      lec.fijar('th', ((est.th * 180) / Math.PI) % 360); lec.fijar('phi', phi); lec.fijar('eps', eps); lec.fijar('max', conf.N * conf.B * A * w);
      g.serie('ε(t) = NBAω sen ωt', serie.datos, { color: '#fbbf24' });
      hud.tiempo(textoTiempo(est.t, conf.escalaT));
      cuaderno.mostrar([{
        titulo: 'fem de un generador',
        datos: [`N=${conf.N}`, `B=${tex(conf.B, 3)}\\,\\mathrm{T}`, `A=${tex(A, 3)}\\,\\mathrm{m^2}`, `\\omega=2\\pi f=${tex(w, 4)}\\,\\mathrm{rad/s}`],
        formula: '\\Phi=BA\\cos\\omega t\\;\\Rightarrow\\;\\varepsilon=-N\\frac{d\\Phi}{dt}=NBA\\omega\\,\\mathrm{sen}\\,\\omega t',
        reemplazo: `\\varepsilon_{max}=(${conf.N})(${tex(conf.B, 3)})(${tex(A, 3)})(${tex(w, 4)})`,
        resultado: `\\varepsilon_{max}=${texSI(conf.N * conf.B * A * w, 'V', 4)},\\quad \\varepsilon_{ef}=${texSI((conf.N * conf.B * A * w) / Math.SQRT2, 'V', 4)}`,
        verif: Math.abs(eps) > 1e-6 * conf.N * conf.B * A * w ? { etiqueta: 'Verificación: −N ΔΦ/Δt (diferencias finitas)', sim: epsNum, teo: (conf.N * conf.B * A * w) * Math.sin((est.th + thAnt) / 2), unidad: 'V', tolerancia: 1 } : undefined,
      }]);
    },
  };
}
