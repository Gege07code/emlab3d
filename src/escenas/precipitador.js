// Escena · Precipitador electrostático y efecto corona (Práctica 1, Ej. 2).
// Alambre de radio Rc a potencial V0 dentro de un cilindro a tierra de radio Rp.
// Las partículas de humo se cargan en el campo y derivan hacia la pared (velocidad de Stokes).

import * as THREE from 'three';
import { EPS0 } from '../fisica/constantes.js';
import { materialPuntos } from '../visual/campos.js';
import { crearEtiqueta, crearHalo, materiales } from '../visual/objetos.js';
import { tex, texSI, fmt, fmtSI } from '../nucleo/formato.js';
import { fondoRgb, desvanecer } from '../visual/colores.js';
import { tema } from '../nucleo/tema.js';

const ESC = 10;            // 1 unidad de escena = 10 cm
const ALTO = 3;            // altura del precipitador [m]
const ETA_AIRE = 1.8e-5;   // viscosidad del aire [Pa·s]

export default {
  id: 'precipitador',
  grupo: 'electro',
  corto: 'Precipitador electrostático',
  subtitulo: 'efecto corona',
  titulo: 'Precipitador electrostático y efecto corona',
  tema: 'Tema 3 · Campos cuasiestáticos: campo en medios, efecto corona',
  resumen: 'Un alambre a alto voltaje ioniza el aire, carga el humo y lo arrastra a la pared. Voltaje de corona del Ejercicio 2 y eficiencia de captura según el tamaño de partícula.',

  crear(ctx, op = {}) {
    const { raiz, panel, hud } = ctx;
    ctx.unidad('cm', 0.1);
    ctx.rejilla({ paso: 1, radio: 22, z: -ALTO * 5 - 0.5 });
    ctx.enfocar([30, -48, 10], [0, 0, 0]);
    hud.leyenda([
      { color: '#a78bfa', texto: 'Corona (aire ionizado)' }, { color: '#9ca3af', texto: 'Humo sin carga' },
      { color: '#ff7a45', texto: 'Humo cargado' }, { color: '#5eead4', texto: 'Pared a tierra' },
    ]);
    if (op.ejercicio) {
      panel.enunciado({
        id: 'P1-2', titulo: 'Precipitador electrostático',
        texto: 'Cilindro metálico hueco de radio $R_p=100$ cm a tierra, con un alambre de radio $R_c=0{,}25$ cm en su eje a potencial $V_0$. ¿Qué diferencia de potencial se debe aplicar para que el campo ionice el aire en la superficie del alambre? Explicar el precipitador de humo y el pintado electrostático.',
        supuestos: 'Supuesto del cuaderno: rigidez dieléctrica del aire $E_c\\approx3\\times10^6$ V/m.',
      });
    }
    const c = { V0: 50e3, Rc: 0.25, Rp: 100, Ec: 3e6, dp: 2, u: 0.6, escalaT: 1 }; // V, cm, cm, V/m, µm, m/s

    // ── Geometría ──
    const H = ALTO * 100 / ESC;  // 30 unidades
    const cil = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, H, 72, 1, true).rotateX(Math.PI / 2), materiales.vidrio(0x5eead4, 0.08));
    const aros = new THREE.Group();
    for (const z of [-H / 2, H / 2]) {
      const a = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 120), new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.6 }));
      a.position.z = z; aros.add(a);
    }
    const alambre = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, H + 2, 16).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.2, emissive: 0x7c3aed, emissiveIntensity: 0 }));
    const corona = new THREE.Group();
    for (let k = 0; k < 18; k++) { const h = crearHalo(0x8b5cf6, 2, 0.4); h.position.z = -H / 2 + (H * (k + 0.5)) / 18; corona.add(h); }
    const etAl = crearEtiqueta('alambre de corona (radio ampliado, no a escala)', 'tenue'); etAl.position.set(0, 0, H / 2 + 1.6);
    const etV = crearEtiqueta('', ''); etV.position.set(0, 0, H / 2 + 0.6);
    raiz.add(cil, aros, alambre, corona, etAl, etV);
    // partículas de humo
    const NP = 2600;
    const geoP = new THREE.BufferGeometry();
    geoP.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NP * 3), 3));
    geoP.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NP * 3), 3));
    geoP.setAttribute('tam', new THREE.BufferAttribute(new Float32Array(NP).fill(0.9), 1));
    const humo = new THREE.Points(geoP, materialPuntos(220));
    humo.frustumCulled = false;
    raiz.add(humo);
    const part = [...Array(NP)].map(() => ({ r: 0, th: 0, z: 0, estado: 0 })); // 0 libre, 1 volando, 2 capturada
    // humo sin carga gris, con carga naranja, capturado pardo (más oscuros en el tema claro)
    const colorHumo = tema.claro
      ? { neutro: [0.38, 0.41, 0.46], cargado: [0.85, 0.3, 0.08], capturado: [0.45, 0.33, 0.22] }
      : { neutro: [0.62, 0.64, 0.68], cargado: [1, 0.48, 0.27], capturado: [0.55, 0.45, 0.35] };
    const fondo = fondoRgb();
    const cuenta = { entran: 0, capturadas: 0, salen: 0 };

    // ── Panel ──
    const sP = panel.seccion('Precipitador');
    const sV = sP.deslizador({ etiqueta: 'Voltaje del alambre V₀', min: 0, max: 90e3, paso: 100, valor: c.V0, unidad: 'V', si: true, alCambiar: (v) => { c.V0 = v; } });
    sP.deslizador({ etiqueta: 'Radio del alambre R_c', min: 0.05, max: 1, paso: 0.01, valor: c.Rc, unidad: 'cm', alCambiar: (v) => { c.Rc = v; } });
    sP.deslizador({ etiqueta: 'Radio del cilindro R_p', min: 20, max: 150, paso: 1, valor: c.Rp, unidad: 'cm', alCambiar: (v) => { c.Rp = v; } });
    sP.deslizador({ etiqueta: 'Rigidez dieléctrica E_c', min: 1e6, max: 5e6, paso: 1e4, valor: c.Ec, unidad: 'V/m', si: true, alCambiar: (v) => { c.Ec = v; } });
    sP.botones([{ texto: 'Poner V₀ de corona', tipo: 'prim', alHacerClic: () => sV.fijar(c.Ec * c.Rc * 0.01 * Math.log(c.Rp / c.Rc)) }, { texto: 'Reiniciar conteo', alHacerClic: () => { cuenta.entran = cuenta.capturadas = cuenta.salen = 0; } }]);
    const sH = panel.seccion('Humo');
    sH.deslizador({ etiqueta: 'Diámetro de partícula', min: 0.1, max: 20, valor: c.dp, log: true, unidad: 'µm', alCambiar: (v) => { c.dp = v; } });
    sH.deslizador({ etiqueta: 'Velocidad del gas', min: 0.1, max: 3, paso: 0.05, valor: c.u, unidad: 'm/s', alCambiar: (v) => { c.u = v; } });
    sH.deslizador({ etiqueta: 'Velocidad de la simulación', min: 0.25, max: 4, valor: 1, log: true, formato: (v) => `×${fmt(v, 2)}`, alCambiar: (v) => { c.escalaT = v; } });
    const lec = sH.lecturas([
      { id: 'Es', etiqueta: 'E en la superficie del alambre', unidad: 'V/m' },
      { id: 'cor', etiqueta: 'Corona' },
      { id: 'rc', etiqueta: 'Radio de la zona ionizada', unidad: 'm' },
      { id: 'w', etiqueta: 'Velocidad de deriva cerca de la pared', unidad: 'm/s' },
      { id: 'ef', etiqueta: 'Partículas capturadas', unidad: '%', si: false, cifras: 3 },
    ]);
    const g = panel.seccion('Campo E(r)').grafica({ alto: 150, ejeX: { etiqueta: 'r [cm]' }, ejeY: { etiqueta: 'E', unidad: 'V/m' } });
    const cuaderno = panel.seccion('Cálculo (cuaderno)').cuaderno();

    const Ln = () => Math.log(c.Rp / c.Rc);
    const E = (rcm) => c.V0 / (rcm * 0.01 * Ln());
    /** Velocidad de deriva (Stokes) con carga de saturación por campo: w = 2 ε0 a E_carga E / η. */
    const deriva = (rcm) => (c.V0 > 0 && E(c.Rc) >= c.Ec ? (2 * EPS0 * (c.dp * 0.5e-6) * E(rcm) * E(rcm)) / ETA_AIRE : 0);

    // ── Ejercicio guiado P1-2 ──
    const V0c = () => c.Ec * c.Rc * 0.01 * Ln();
    const vistaP = [[30, -48, 10], [0, 0, 0]];
    const pasos = op.ejercicio ? [
      {
        titulo: 'El problema',
        texto: () => `Un cilindro metálico de radio $R_p=${tex(c.Rp, 3)}$ cm, a tierra, tiene en su eje un alambre de radio $R_c=${tex(c.Rc, 3)}$ cm a potencial $V_0$. El humo sube por dentro con el gas. Con $V_0=20$ kV el aire no se ioniza: el humo (gris) sale sin cargarse.`,
        camara: vistaP, alEntrar: () => { sV.fijar(20e3); cuenta.entran = cuenta.capturadas = cuenta.salen = 0; },
      },
      {
        titulo: '1 · Campo entre el alambre y el cilindro',
        texto: () => `Por Gauss con simetría cilíndrica, $E=\\dfrac{\\lambda}{2\\pi\\varepsilon_0 r}$. Integrando de $R_c$ a $R_p$: $$V_0=\\frac{\\lambda}{2\\pi\\varepsilon_0}\\ln\\frac{R_p}{R_c}\\;\\Rightarrow\\;E(r)=\\frac{V_0}{r\\ln(R_p/R_c)}$$ El campo es máximo junto al alambre, donde $r$ es mínimo (gráfica $E(r)$).`,
        camara: [[8, -14, 13], [0, 0, 11]], alEntrar: () => ctx.panel.mostrarHoja('graficas'),
      },
      {
        titulo: '2 · Voltaje de corona',
        texto: () => `El aire se ioniza cuando el campo en la superficie del alambre alcanza la rigidez dieléctrica $E_c=3\\times10^6$ V/m: $$V_0=E_cR_c\\ln\\frac{R_p}{R_c}=(3\\times10^6)(${tex(c.Rc * 0.01, 3)})\\ln\\frac{${tex(c.Rp, 3)}}{${tex(c.Rc, 3)}}=${texSI(V0c(), 'V', 3)}$$ Ahora el alambre está a ese voltaje: aparece la corona (brillo violeta).`,
        camara: [[6, -10, 15], [0, 0, 12]], alEntrar: () => { ctx.panel.mostrarHoja('parametros'); sV.fijar(V0c() * 1.001); },
      },
      {
        titulo: '3 · El precipitador en acción',
        texto: () => `Los iones de la corona cargan las partículas de humo (naranja). El campo las empuja hacia la pared a tierra con una velocidad de deriva de Stokes $w=\\dfrac{2\\varepsilon_0 aE^2}{\\eta}$ y quedan atrapadas (pardas). Mira el porcentaje de partículas capturadas en «Humo».`,
        camara: vistaP, alEntrar: () => { sV.fijar(Math.max(c.V0, V0c() * 1.25)); cuenta.entran = cuenta.capturadas = cuenta.salen = 0; },
      },
      {
        titulo: '4 · Pintado electrostático',
        texto: 'Es el mismo principio: las gotas de pintura se cargan al salir de la pistola y la pieza metálica, a tierra, las atrae. Las líneas de campo llegan también a las caras ocultas, así que la pintura «envuelve» la pieza y se desperdicia mucho menos.',
        camara: [[20, -30, -6], [0, 0, -4]],
      },
      {
        titulo: 'Verificación independiente',
        texto: 'El cuaderno no usa la fórmula con logaritmo: integra numéricamente $\\int_{R_c}^{R_p}E\\,dr$ con la regla de Simpson (2000 pasos) y compara el resultado con $V_0$. El error es menor a 0,001 %.',
        camara: vistaP, alEntrar: () => ctx.panel.mostrarHoja('cuaderno'),
      },
    ] : null;

    return {
      pasos,
      actualizar(dt) {
        const h = dt * c.escalaT;
        const escR = c.Rp / ESC;
        cil.scale.set(escR, escR, 1);
        aros.children.forEach((a) => a.scale.set(escR, escR, 1));
        const Es = E(c.Rc), hayCorona = Es >= c.Ec && c.V0 > 0;
        const rCor = hayCorona ? c.V0 / (c.Ec * Ln()) : 0; // [m]
        corona.children.forEach((s, k) => {
          s.material.opacity = hayCorona ? 0.25 + 0.25 * Math.random() : 0;
          const tam = 1.2 + Math.min(4, (rCor * 100) / ESC) * 6;
          s.scale.set(tam, tam, 1);
          void k;
        });
        alambre.material.emissiveIntensity = hayCorona ? 0.8 : 0;
        etV.element.textContent = `V₀ = ${fmtSI(c.V0, 'V')}`;
        // humo: entra por abajo, sube con el gas y deriva radialmente si está cargado
        const pos = geoP.attributes.position.array, col = geoP.attributes.color.array;
        let nacer = Math.floor(h * 220 + Math.random());
        for (let k = 0; k < NP; k++) {
          const p = part[k];
          if (p.estado === 0 && nacer > 0) {
            nacer--; cuenta.entran++;
            p.estado = 1; p.r = Math.sqrt(Math.random()) * (c.Rp - 1); p.th = Math.random() * 2 * Math.PI; p.z = -H / 2;
          }
          if (p.estado === 1 && h > 0) {
            p.z += (c.u * h * 100) / ESC;
            const w = deriva(Math.max(p.r, c.Rc));
            p.r += w * h * 100;
            if (p.r >= c.Rp) { p.r = c.Rp; p.estado = 2; cuenta.capturadas++; p.vida = 4; }
            else if (p.z > H / 2) { p.estado = 0; cuenta.salen++; }
          }
          if (p.estado === 2 && h > 0) { p.vida -= h; if (p.vida <= 0) p.estado = 0; }
          const R = p.r / ESC;
          pos[k * 3] = R * Math.cos(p.th); pos[k * 3 + 1] = R * Math.sin(p.th); pos[k * 3 + 2] = p.estado ? p.z : -999;
          const cargada = hayCorona;
          const cc = p.estado === 2 ? colorHumo.capturado : cargada ? colorHumo.cargado : colorHumo.neutro;
          const v = p.estado === 2 ? Math.min(1, p.vida / 2) * 0.7 : 0.85;
          desvanecer(col, k, cc, v, fondo);
        }
        geoP.attributes.position.needsUpdate = true; geoP.attributes.color.needsUpdate = true;
        const tot = cuenta.capturadas + cuenta.salen;
        lec.fijar('Es', Es, hayCorona ? 'ok' : 'alerta');
        lec.fijar('cor', hayCorona ? 'Activa: el aire se ioniza' : 'Apagada: E < E_c', hayCorona ? 'ok' : 'alerta');
        lec.fijar('rc', rCor); lec.fijar('w', deriva(c.Rp));
        lec.fijar('ef', tot ? (100 * cuenta.capturadas) / tot : 0);
        hud.tiempo(`Gas a ${fmt(c.u, 2)} m/s · altura ${ALTO} m`);
        // gráfica E(r) en escala log de r
        const datos = [];
        for (let i = 0; i <= 200; i++) { const r = c.Rc * (c.Rp / c.Rc) ** (i / 200); datos.push([r, E(r)]); }
        g.serie('E(r) = V₀ / (r ln(Rp/Rc))', datos, { color: '#ff7a45' });
        g.lineaY(c.Ec, '#a78bfa', 'Ec: ruptura del aire');
        g.fijarRango([0, c.Rp], [0, Math.max(c.Ec * 1.3, Es * 1.05)]);

        // cuaderno + verificación: V0 por integración numérica de E (Simpson) entre Rc y Rp
        const Rc = c.Rc * 0.01, Rp = c.Rp * 0.01;
        const V0c = c.Ec * Rc * Math.log(Rp / Rc);
        const n = 2000; let sum = 0;
        const lam = 2 * Math.PI * EPS0 * c.Ec * Rc; // λ que produce Ec en la superficie
        const f = (r) => lam / (2 * Math.PI * EPS0 * r);
        const hh = (Rp - Rc) / n;
        for (let i = 0; i <= n; i++) { const w = i === 0 || i === n ? 1 : i % 2 ? 4 : 2; sum += w * f(Rc + i * hh); }
        const Vnum = (sum * hh) / 3;
        cuaderno.mostrar([
          {
            titulo: 'Campo de un cilindro coaxial (ley de Gauss)',
            formula: 'E(r)=\\frac{\\lambda}{2\\pi\\varepsilon_0 r}\\;\\Rightarrow\\;V_0=\\int_{R_c}^{R_p}E\\,dr=\\frac{\\lambda}{2\\pi\\varepsilon_0}\\ln\\frac{R_p}{R_c}',
            texto: 'El campo es máximo en la superficie del alambre ($E\\propto1/r$). Imponiendo $E(R_c)=E_c$ se obtiene $\\lambda=2\\pi\\varepsilon_0E_cR_c$:',
          },
          {
            titulo: 'Voltaje mínimo para el efecto corona',
            datos: [`R_p=${tex(Rp, 3)}\\,\\mathrm{m}`, `R_c=${tex(Rc, 3)}\\,\\mathrm{m}`, `E_c=${tex(c.Ec, 3)}\\,\\mathrm{V/m}`],
            formula: 'V_0=E_c\\,R_c\\,\\ln\\frac{R_p}{R_c}',
            reemplazo: `V_0=(${tex(c.Ec, 3)})(${tex(Rc, 3)})\\ln\\frac{${tex(Rp, 3)}}{${tex(Rc, 3)}}`,
            resultado: `V_0=${texSI(V0c, 'V', 4)}`,
            verif: { etiqueta: 'Verificación: ∫E dr numérico (Simpson, 2000 pasos)', sim: Vnum, teo: V0c, unidad: 'V', tolerancia: 0.1 },
          },
          {
            titulo: 'Funcionamiento',
            texto: 'El campo intenso cerca del alambre ioniza el aire (corona). Los iones cargan las partículas de humo y el campo radial las arrastra a la pared a tierra, donde se depositan. Las partículas grandes se cargan más y derivan más rápido: por eso la captura depende del diámetro. En el <b>pintado electrostático</b> la pintura se carga en la pistola y la pieza a tierra la atrae, cubriéndola de forma uniforme y con poco desperdicio.',
          },
        ]);
      },
    };
  },
};
