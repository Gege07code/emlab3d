// Escena · Teorema de Poynting en un resistor cilíndrico (Práctica 2, Ej. 3).
// La energía no viaja "por dentro del cable": entra al resistor desde el espacio, por su
// superficie lateral, transportada por el vector de Poynting S = E × H.

import * as THREE from 'three';
import { MU0 } from '../fisica/constantes.js';
import { CampoFlechas } from '../visual/campos.js';
import { crearTubo, materiales, crearEtiqueta, crearHalo } from '../visual/objetos.js';
import { SerieTiempo } from '../nucleo/grafica.js';
import { tex, texSI, fmt, fmtSI } from '../nucleo/formato.js';
import { textoTiempo } from './comun.js';

const CM = 0.01;
const MATERIALES = {
  nicromo: { texto: 'Nicromo (σ = 6,7×10⁵ S/m)', s: 6.7e5 },
  grafito: { texto: 'Grafito (σ = 7×10⁴ S/m)', s: 7e4 },
  carbon: { texto: 'Película de carbón (σ = 3×10³ S/m)', s: 3e3 },
};

export default {
  id: 'poynting',
  grupo: 'dinamica',
  corto: 'Energía y Poynting',
  subtitulo: 'balance en un resistor',
  titulo: 'Teorema de Poynting: ¿por dónde entra la energía a un resistor?',
  tema: 'Tema 5 · Electrodinámica: energía electromagnética y teorema de Poynting',
  resumen: 'E a lo largo del resistor, H alrededor y S = E × H apuntando hacia adentro: la energía que se disipa como calor entra por la superficie lateral.',

  crear(ctx, op = {}) {
    const { raiz, panel, hud } = ctx;
    ctx.unidad('cm', 0.01);
    ctx.rejilla({ paso: 1, radio: 14, z: -6 });
    ctx.enfocar([9, -15, 6], [0, 0, 0]);
    hud.leyenda([
      { color: '#ff7a45', texto: 'Campo E (a lo largo)' }, { color: '#38bdf8', texto: 'Campo H (alrededor)' },
      { color: '#fbbf24', texto: 'Vector de Poynting S (entra)' },
    ]);
    if (op.ejercicio) {
      panel.enunciado({
        id: 'P2-3', titulo: 'Balance de energía en un resistor',
        texto: 'Analizar el balance de energía en un resistor cilíndrico de radio $a$ y longitud $L$, de conductividad $\\sigma$, por el que circula una corriente alterna de valor eficaz $I_{ef}$ y frecuencia muy baja.',
      });
    }
    const c = { a: 0.6, L: 8, mat: 'grafito', Ief: 2, f: 0.5 };  // cm, cm, -, A, Hz
    let t = 0;
    const serieP = new SerieTiempo(500), serieJ = new SerieTiempo(500);

    // ── Objetos ──
    const grupoR = new THREE.Group();
    const matR = new THREE.MeshStandardMaterial({ color: 0x3b3f46, roughness: 0.6, metalness: 0.1, emissive: 0xff5a1f, emissiveIntensity: 0 });
    const cuerpo = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 64, 1).rotateX(Math.PI / 2), matR);
    grupoR.add(cuerpo);
    const halo = crearHalo(0xff6a2a, 10, 0);
    grupoR.add(halo);
    const matCobre = materiales.cobre();
    const cables = new THREE.Group();
    raiz.add(grupoR, cables);
    const fE = new CampoFlechas(200, { color: 0xff7a45, grosor: 0.8 });
    const fH = new CampoFlechas(200, { color: 0x38bdf8, grosor: 0.8 });
    // flechas de S que fluyen hacia el resistor: RAYOS_Z niveles × RAYOS_TH direcciones × POR_RAYO flechas
    const RAYOS_Z = 6, RAYOS_TH = 14, POR_RAYO = 3;
    let faseS = 0;
    let signoU = 1;   // último sentido de la corriente (para dibujar la dirección cuando i ≈ 0)
    const fS = new CampoFlechas(RAYOS_Z * RAYOS_TH * POR_RAYO, { color: 0xfbbf24, grosor: 1.25 });
    raiz.add(fE.malla, fH.malla, fS.malla);
    const etI = crearEtiqueta('', 'tenue');
    raiz.add(etI);

    function construir() {
      cuerpo.scale.set(c.a, c.a, c.L);
      for (const o of [...cables.children]) { o.geometry.dispose(); cables.remove(o); }
      cables.add(crearTubo([0, 0, c.L / 2, 0, 0, c.L / 2 + 4, 0, 0, c.L / 2 + 7], 0.12, matCobre, { segmentos: 30 }));
      cables.add(crearTubo([0, 0, -c.L / 2, 0, 0, -c.L / 2 - 4, 0, 0, -c.L / 2 - 7], 0.12, matCobre, { segmentos: 30 }));
      etI.position.set(0, 0, c.L / 2 + 6);
    }

    // ── Panel ──
    const sP = panel.seccion('Resistor y corriente');
    const cambiar = (k) => (v) => { c[k] = v; construir(); serieP.limpiar(); serieJ.limpiar(); };
    sP.deslizador({ etiqueta: 'Radio a', min: 0.2, max: 2, paso: 0.05, valor: c.a, unidad: 'cm', alCambiar: cambiar('a') });
    sP.deslizador({ etiqueta: 'Longitud L', min: 2, max: 14, paso: 0.1, valor: c.L, unidad: 'cm', alCambiar: cambiar('L') });
    sP.selector({ etiqueta: 'Material', desplegable: true, opciones: Object.entries(MATERIALES).map(([valor, m]) => ({ valor, texto: m.texto })), valor: c.mat, alCambiar: cambiar('mat') });
    sP.deslizador({ etiqueta: 'Corriente eficaz I_ef', min: 0.1, max: 10, valor: c.Ief, log: true, unidad: 'A', alCambiar: cambiar('Ief') });
    sP.deslizador({ etiqueta: 'Frecuencia (muy baja)', min: 0.1, max: 2, paso: 0.05, valor: c.f, unidad: 'Hz', alCambiar: (v) => { c.f = v; } });
    const lec = sP.lecturas([
      { id: 'R', etiqueta: 'Resistencia R = L/(σπa²)', unidad: 'Ω' }, { id: 'i', etiqueta: 'Corriente i(t)', unidad: 'A', cero: 1e-9 },
      { id: 'E', etiqueta: 'E en la superficie', unidad: 'V/m', cero: 1e-9 }, { id: 'H', etiqueta: 'H en la superficie', unidad: 'A/m', cero: 1e-9 },
      { id: 'S', etiqueta: '|S| en la superficie', unidad: 'W/m²', cero: 1e-9 }, { id: 'Pin', etiqueta: 'Potencia que entra ∮S·dA', unidad: 'W', cero: 1e-9 },
      { id: 'PJ', etiqueta: 'Potencia disipada i²R', unidad: 'W', cero: 1e-9 }, { id: 'Pm', etiqueta: 'Potencia media I²ef R', unidad: 'W' },
    ]);
    const g = panel.seccion('Potencia en el tiempo').grafica({ alto: 150, ejeX: { etiqueta: 't [s]' }, ejeY: { etiqueta: 'P', unidad: 'W' } });
    const cuaderno = panel.seccion('Cálculo (cuaderno)').cuaderno();

    /** Flujo de S por toda la superficie cerrada (lateral + tapas), integrado numéricamente. */
    function potenciaEntrante(i) {
      const sigma = MATERIALES[c.mat].s, a = c.a * CM, L = c.L * CM;
      const nz = 40, nth = 72;
      let P = 0;
      for (let k = 0; k < nz; k++) {
        for (let j = 0; j < nth; j++) {
          const th = ((j + 0.5) * 2 * Math.PI) / nth;
          // campos en la superficie: E = J/σ ẑ, H = i r/(2πa²) φ̂ (Ampère dentro del conductor)
          const Ez = i / (sigma * Math.PI * a * a);
          const Hphi = (i * a) / (2 * Math.PI * a * a);
          const E = [0, 0, Ez];
          const H = [-Hphi * Math.sin(th), Hphi * Math.cos(th), 0];
          const S = [E[1] * H[2] - E[2] * H[1], E[2] * H[0] - E[0] * H[2], E[0] * H[1] - E[1] * H[0]];
          const n = [Math.cos(th), Math.sin(th), 0];
          const dA = a * ((2 * Math.PI) / nth) * (L / nz);
          P -= (S[0] * n[0] + S[1] * n[1] + S[2] * n[2]) * dA; // signo − : potencia que ENTRA
        }
      }
      // tapas: S = E × H es radial ⇒ S·ẑ = 0 (no entra energía por los extremos)
      return P;
    }

    construir();

    // ── Ejercicio guiado P2-3 ──
    const Rres = () => (c.L * CM) / (MATERIALES[c.mat].s * Math.PI * (c.a * CM) ** 2);
    const vistaP = [[9, -15, 6], [0, 0, 0]];
    const pasos = op.ejercicio ? [
      {
        titulo: 'El problema',
        texto: () => `Un resistor cilíndrico de radio $a=${tex(c.a, 3)}$ cm y longitud $L=${tex(c.L, 3)}$ cm (${MATERIALES[c.mat].texto}) conduce una corriente alterna de valor eficaz $I_{ef}=${tex(c.Ief, 3)}$ A y frecuencia muy baja. ¿Por dónde entra la energía que se convierte en calor?`,
        camara: vistaP,
      },
      {
        titulo: '1 · Campo eléctrico dentro del resistor',
        texto: () => `La corriente es uniforme: $J=\\dfrac{i}{\\pi a^2}$, y por la ley de Ohm $$\\vec E=\\frac{\\vec J}{\\sigma}=\\frac{i}{\\sigma\\pi a^2}\\,\\hat z$$ Son las flechas naranjas, a lo largo del resistor. Cambian de sentido con la corriente.`,
        camara: [[5, -9, 3], [0, 0, 0]],
      },
      {
        titulo: '2 · Campo magnético en la superficie',
        texto: () => 'Por la ley de Ampère sobre una circunferencia de radio $a$: $$H(2\\pi a)=i\\;\\Rightarrow\\;\\vec H=\\frac{i}{2\\pi a}\\,\\hat\\varphi$$ Son las flechas azules, que rodean al resistor.',
        camara: [[3, -6, 6], [0, 0, 1]],
      },
      {
        titulo: '3 · El vector de Poynting apunta hacia adentro',
        texto: () => `$\\vec S=\\vec E\\times\\vec H$ con $\\hat z\\times\\hat\\varphi=-\\hat r$: la energía <b>entra desde afuera, por la superficie lateral</b>, no viaja «por dentro del cable». Las flechas doradas fluyen hacia el resistor más rápido cuanto mayor es la potencia, y se detienen cuando $i=0$. $$|S|=EH=\\frac{i^2}{2\\sigma\\pi^2a^3}$$`,
        camara: [[12, -18, 10], [0, 0, 0]],
      },
      {
        titulo: '4 · Balance de energía',
        texto: () => `Integrando sobre la superficie lateral ($2\\pi aL$; por las tapas no entra nada): $$P=\\oint\\vec S\\cdot d\\vec A=\\frac{i^2}{2\\sigma\\pi^2a^3}(2\\pi aL)=i^2\\frac{L}{\\sigma\\pi a^2}=i^2R$$ Todo lo que entra se disipa como calor. En promedio: $\\langle P\\rangle=I_{ef}^2R=${texSI(c.Ief ** 2 * Rres(), 'W', 4)}$. Mira la gráfica de potencia en el tiempo.`,
        camara: vistaP, alEntrar: () => ctx.panel.mostrarHoja('graficas'),
      },
      {
        titulo: 'Verificación independiente',
        texto: 'El simulador no usa $i^2R$ para el flujo de energía: integra numéricamente $\\vec S\\cdot d\\vec A$ sobre 2880 elementos de la superficie, con los campos $\\vec E$ y $\\vec H$ en cada uno. El resultado coincide con $i^2R$ en todo instante (pestaña Cuaderno).',
        camara: vistaP, alEntrar: () => ctx.panel.mostrarHoja('cuaderno'),
      },
    ] : null;

    return {
      pasos,
      actualizar(dt) {
        t += dt;
        const sigma = MATERIALES[c.mat].s, a = c.a * CM, L = c.L * CM;
        const R = L / (sigma * Math.PI * a * a);
        const im = Math.SQRT2 * c.Ief;
        const i = im * Math.cos(2 * Math.PI * c.f * t);
        const Es = i / (sigma * Math.PI * a * a), Hs = i / (2 * Math.PI * a), Ss = Math.abs(Es * Hs);
        const Pin = potenciaEntrante(i), PJ = i * i * R;
        lec.fijar('R', R); lec.fijar('i', i); lec.fijar('E', Es); lec.fijar('H', Hs); lec.fijar('S', Ss);
        lec.fijar('Pin', Pin); lec.fijar('PJ', PJ); lec.fijar('Pm', c.Ief ** 2 * R);
        if (dt > 0) { serieP.agregar(t, Pin); serieJ.agregar(t, PJ); }
        g.serie('∮S·dA (entra)', serieP.datos, { color: '#fbbf24', ancho: 3 });
        g.serie('i²R (calor)', serieJ.datos, { color: '#ff7a45', estilo: 'discontinua', ancho: 1.6 });
        const casiCero = Math.abs(i / im) < 0.15;
        etI.element.textContent = `i(t) = ${fmtSI(i, 'A')}`;
        hud.tiempo(casiCero ? `${textoTiempo(t, 1)} · i ≈ 0: en este instante S ≈ 0 (flechas tenues: solo la dirección)` : textoTiempo(t, 1));

        // flechas sobre la superficie
        const u = i / im;                       // −1..1
        if (Math.abs(u) > 0.02) signoU = Math.sign(u);
        // Cuando i ≈ 0 los campos casi desaparecen. Para que la escena no quede vacía se dibuja
        // la forma de E y H con un largo mínimo y color tenue (el sentido es el de la última corriente).
        const uv = signoU * Math.max(Math.abs(u), 0.22);
        const pe = [], ve = [], ph = [], vh = [];
        const r = c.a + 0.05;
        for (let k = 0; k < 6; k++) {
          const z = -c.L / 2 + (c.L * (k + 0.5)) / 6;
          for (let j = 0; j < 10; j++) {
            const th = (2 * Math.PI * j) / 10 + k * 0.3;
            const x = r * Math.cos(th), y = r * Math.sin(th);
            pe.push(x * 1.05, y * 1.05, z); ve.push(0, 0, uv);
            ph.push(x * 1.25, y * 1.25, z + 0.3); vh.push(-Math.sin(th) * uv, Math.cos(th) * uv, 0);
          }
        }
        fE.actualizar(pe, ve, { longitud: 1.1, vmax: 1, modo: 'lineal' });
        fH.actualizar(ph, vh, { longitud: 1.0, vmax: 1, modo: 'lineal' });
        // calentamiento (potencia media) y brillo instantáneo
        matR.emissiveIntensity = 0.15 + 0.9 * u * u;
        halo.material.opacity = 0.35 * u * u;
        halo.scale.set(c.L * 1.6, c.L * 1.6, 1);
        // flujo de energía: flechas de S que avanzan radialmente hacia la superficie. Su avance
        // es proporcional a la potencia instantánea (∝ u²) y su intensidad decae como 1/r, igual
        // que |S| = E·H fuera del resistor (E tangencial continuo, H ∝ 1/r).
        faseS = (faseS + dt * 0.55 * u * u) % 1;
        const pf = [], vf = [];
        const r0 = c.a + 0.2, largoRayo = 3.4;
        for (let k = 0; k < RAYOS_Z; k++) {
          const z = -c.L / 2 + (c.L * (k + 0.5)) / RAYOS_Z;
          for (let j = 0; j < RAYOS_TH; j++) {
            const th = (2 * Math.PI * (j + 0.5 * (k % 2))) / RAYOS_TH;
            const cx = Math.cos(th), cy = Math.sin(th);
            for (let m = 0; m < POR_RAYO; m++) {
              const s = (faseS + m / POR_RAYO + j * 0.013) % 1;
              const r = r0 + largoRayo * (1 - s);
              // peso ∝ |S| (mínimo 0,05 para que la dirección siga visible, en tenue, cuando i ≈ 0)
              const w = Math.max(u * u, 0.05) * (r0 / r) * Math.min(1, s / 0.15);   // aparece suavemente al nacer
              pf.push(r * cx, r * cy, z); vf.push(-cx * w, -cy * w, 0);
            }
          }
        }
        fS.actualizar(pf, vf, { longitud: 0.75, vmin: 0.005, vmax: 1, modo: 'fija' });

        const Pmed = c.Ief ** 2 * R;
        cuaderno.mostrar([
          {
            titulo: 'Campos (frecuencia muy baja: J uniforme)',
            datos: [`a=${tex(a, 3)}\\,\\mathrm{m}`, `L=${tex(L, 3)}\\,\\mathrm{m}`, `\\sigma=${tex(sigma, 3)}\\,\\mathrm{S/m}`, `I_{ef}=${tex(c.Ief, 3)}\\,\\mathrm{A}`],
            formula: '\\vec E=\\frac{i}{\\sigma\\pi a^2}\\hat z,\\qquad \\vec H=\\frac{i\\,r}{2\\pi a^2}\\hat\\varphi,\\qquad \\vec S=\\vec E\\times\\vec H=-\\frac{i^2 r}{2\\sigma\\pi^2a^4}\\hat r',
            texto: 'El signo menos indica que $\\vec S$ apunta <b>hacia adentro</b> del resistor.',
          },
          {
            titulo: 'Potencia que entra por la superficie lateral',
            formula: 'P_{ent}=|\\vec S(a)|\\,(2\\pi aL)=i^2\\frac{L}{\\sigma\\pi a^2}=i^2R',
            reemplazo: `R=\\frac{${tex(L, 3)}}{(${tex(sigma, 3)})\\pi(${tex(a, 3)})^2}=${texSI(R, '\\Omega', 4)}`,
            resultado: `\\langle P\\rangle=I_{ef}^2R=(${tex(c.Ief, 3)})^2(${tex(R, 4)})=${texSI(Pmed, 'W', 4)}`,
            verif: Math.abs(i) > 1e-6 ? { etiqueta: 'Verificación: ∮S·dA numérico (2880 elementos) vs i²R', sim: Pin, teo: PJ, unidad: 'W', tolerancia: 0.1 } : undefined,
          },
          {
            titulo: 'Balance de energía',
            formula: '-\\oint\\vec S\\cdot d\\vec A=P_J+\\frac{dW_m}{dt},\\qquad W_m=\\frac{\\mu_0L}{16\\pi}i^2',
            texto: `A frecuencia muy baja $dW_m/dt\\approx0$: toda la energía que entra por la superficie se disipa como calor. Por las tapas no entra nada porque $\\vec S$ es radial. (Ahora $W_m=${tex((MU0 * L * i * i) / (16 * Math.PI), 3)}\\,\\mathrm{J}$.)`,
          },
        ]);
      },
    };
  },
};
