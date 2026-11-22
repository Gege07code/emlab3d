// Escena 2 · Ley de Gauss en distribuciones con simetría esférica y cilíndrica.
// Se compara el campo de Gauss con el campo obtenido por COULOMB DIRECTO (suma de miles
// de elementos de carga dq = ρ dV), que es una verificación independiente de la ley.

import * as THREE from 'three';
import { distribuciones, campoEsferaCoulombDirecto, campoCilindroCoulombDirecto } from '../fisica/electrostatica.js';
import { EPS0 } from '../fisica/constantes.js';
import { CampoFlechas, materialPuntos } from '../visual/campos.js';
import { crearEtiqueta, materiales } from '../visual/objetos.js';
import { escalaLog } from '../visual/colores.js';
import { rampaE } from './comun.js';
import { tex, texSI, fmt } from '../nucleo/formato.js';
import { tema, colorNum } from '../nucleo/tema.js';

const CM = 0.01;
const LCIL = 9; // semilongitud visual del cilindro [cm]

const DEF = {
  uniforme: { texto: 'Esfera uniforme', geo: 'esfera' },
  parabolica: { texto: 'Esfera ρ₀(1 − r²/R²)', geo: 'esfera' },
  cilindro: { texto: 'Cilindro ρ = a·r', geo: 'cilindro' },
};

export default {
  id: 'gauss',
  grupo: 'electro',
  corto: 'Ley de Gauss',
  subtitulo: 'esfera y cilindro',
  titulo: 'Ley de Gauss: distribuciones con simetría',
  tema: 'Tema 2 · Flujo eléctrico y distribuciones continuas',
  resumen: 'Superficie gaussiana que crece dentro y fuera de una esfera o un cilindro cargado. E(r) y V(r) por Gauss, comprobados con Coulomb directo.',

  crear(ctx, op = {}) {
    const { raiz, panel, hud } = ctx;
    ctx.unidad('cm', 0.01);
    ctx.rejilla({ paso: 1, radio: 18 });
    ctx.enfocar(op.distribucion === 'cilindro' ? [15, -24, 13] : [11, -18, 9], [0, 0, 0]);
    hud.leyenda([
      { color: '#ff7a45', texto: 'Carga (densidad ρ)' }, { color: '#5eead4', texto: 'Superficie gaussiana' },
      { color: '#ffd2bd', texto: 'Campo E sobre la superficie' },
    ]);

    const conf = {
      dist: op.distribucion ?? 'parabolica',
      rho0: 1,      // µC/m³
      a: 20,        // µC/m⁴ (para el cilindro, ρ = a·r)
      R: 5,         // cm
      r: 3,         // cm (radio gaussiano)
    };
    let modelo = null;
    let numericos = [];

    // ── Objetos 3D ───────────────────────────────────
    const NPUNTOS = 5000;
    const geoP = new THREE.BufferGeometry();
    geoP.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NPUNTOS * 3), 3));
    geoP.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NPUNTOS * 3), 3));
    geoP.setAttribute('tam', new THREE.BufferAttribute(new Float32Array(NPUNTOS).fill(0.55), 1));
    const nube = new THREE.Points(geoP, materialPuntos(260));
    nube.frustumCulled = false;
    const radios = new Float32Array(NPUNTOS);

    const matBorde = materiales.vidrio(0xff7a45, 0.07);
    const borde = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), matBorde);
    const matGauss = new THREE.MeshBasicMaterial({ color: colorNum(0x5eead4), transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false });
    const gauss = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), matGauss);
    const alambre = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(1, 24, 12)),
      new THREE.LineBasicMaterial({ color: colorNum(0x5eead4), transparent: true, opacity: 0.35 }));
    gauss.add(alambre);
    const flechas = new CampoFlechas(400, { color: 0xffd2bd, grosor: 0.8 });
    const etqR = crearEtiqueta('', 'tenue');
    const etqG = crearEtiqueta('', '');
    etqG.element.style.color = tema.color('#5eead4');
    raiz.add(nube, borde, gauss, flechas.malla, etqR, etqG);

    // ── Panel ────────────────────────────────────────
    const ENUN = {
      parabolica: {
        id: 'P1-3', titulo: 'Esfera con densidad no uniforme',
        texto: 'Una distribución esférica se extiende de $r=0$ a $r=R$ con $\\rho=\\rho_0\\left(1-\\frac{r^2}{R^2}\\right)$. Calcular: a) la carga total $Q$; b) el campo eléctrico en todo el espacio; c) el potencial eléctrico en todo el espacio.',
      },
      cilindro: {
        id: 'P1-4', titulo: 'Cilindro infinito con ρ = a·r',
        texto: 'Un cilindro infinito de radio $R$ con eje en $z$ tiene $\\rho(r)=a\\,r$ ($a>0$). a) Carga en un cilindro de radio $r$ y altura $h$; b) $\\vec E(r)$ en todo el espacio; c) $V(r)$ con referencia $V(0)=0$; d) graficar $|\\vec E(r)|$ y $V(r)$.',
      },
    };
    if (op.ejercicio && ENUN[conf.dist]) panel.enunciado(ENUN[conf.dist]);

    const sDist = panel.seccion('Distribución de carga');
    sDist.selector({ etiqueta: 'Tipo', opciones: Object.entries(DEF).map(([k, v]) => ({ valor: k, texto: v.texto })),
      valor: conf.dist, desplegable: true, alCambiar: (v) => { conf.dist = v; actualizarControles(); rehacer(true); } });
    const sRho = sDist.deslizador({ etiqueta: 'Densidad ρ₀', min: 0.1, max: 10, valor: conf.rho0, log: true, unidad: 'µC/m³', alCambiar: (v) => { conf.rho0 = v; rehacer(true); } });
    const sA = sDist.deslizador({ etiqueta: 'Constante a (ρ = a·r)', min: 1, max: 200, valor: conf.a, log: true, unidad: 'µC/m⁴', alCambiar: (v) => { conf.a = v; rehacer(true); } });
    sDist.deslizador({ etiqueta: 'Radio de la distribución R', min: 2, max: 8, paso: 0.1, valor: conf.R, unidad: 'cm', alCambiar: (v) => { conf.R = v; rehacer(true); } });
    const sG = panel.seccion('Superficie gaussiana');
    const sR = sG.deslizador({ etiqueta: 'Radio gaussiano r', min: 0.2, max: 16, paso: 0.05, valor: conf.r, unidad: 'cm', alCambiar: (v) => { conf.r = v; rehacer(false); } });
    sG.botones([
      { texto: 'r = R/2', alHacerClic: () => sR.fijar(conf.R / 2) },
      { texto: 'r = R', alHacerClic: () => sR.fijar(conf.R) },
      { texto: 'r = 2R', alHacerClic: () => sR.fijar(2 * conf.R) },
      { texto: 'Animar r', alHacerClic: () => { animando = !animando; } },
    ]);
    const lec = sG.lecturas([
      { id: 'q', etiqueta: 'Carga encerrada Q<sub>enc</sub>', unidad: 'C' },
      { id: 'phi', etiqueta: 'Flujo Φ = Q<sub>enc</sub>/ε₀', unidad: 'V·m' },
      { id: 'E', etiqueta: 'Campo E(r)', unidad: 'V/m' },
      { id: 'V', etiqueta: 'Potencial V(r)', unidad: 'V' },
    ]);
    const notaRef = sG.nota('');
    const sGraf = panel.seccion('Gráficas E(r) y V(r)');
    const gE = sGraf.grafica({ alto: 150, ejeX: { etiqueta: 'r [cm]' }, ejeY: { etiqueta: 'E', unidad: 'V/m' } });
    const gV = sGraf.grafica({ alto: 150, ejeX: { etiqueta: 'r [cm]' }, ejeY: { etiqueta: 'V', unidad: 'V' } });
    sGraf.nota('Línea: solución por la ley de Gauss. Puntos: campo calculado por Coulomb directo, sumando miles de elementos $dq=\\rho\\,dV$.');
    const sCalc = panel.seccion('Cálculo (cuaderno)');
    const cuaderno = sCalc.cuaderno();

    function actualizarControles() {
      const cil = DEF[conf.dist].geo === 'cilindro';
      sRho.el.hidden = cil;
      sA.el.hidden = !cil;
    }

    // ── Construcción ─────────────────────────────────
    function nuevoModelo() {
      const R = conf.R * CM;
      if (conf.dist === 'uniforme') return distribuciones.esferaUniforme(conf.rho0 * 1e-6, R);
      if (conf.dist === 'parabolica') return distribuciones.esferaParabolica(conf.rho0 * 1e-6, R);
      return distribuciones.cilindroLineal(conf.a * 1e-6, R);
    }

    function muestrear() {
      // muestreo por rechazo: puntos con densidad proporcional a ρ(r)
      const pos = geoP.attributes.position.array;
      const cil = modelo.geometria === 'cilindro';
      const R = conf.R;
      let rhoMax = 0;
      for (let i = 0; i <= 50; i++) rhoMax = Math.max(rhoMax, modelo.rho((i / 50) * R * CM));
      let k = 0, intentos = 0;
      while (k < NPUNTOS && intentos < NPUNTOS * 60) {
        intentos++;
        let x, y, z, r;
        if (cil) {
          x = (Math.random() * 2 - 1) * R; y = (Math.random() * 2 - 1) * R; z = (Math.random() * 2 - 1) * LCIL;
          r = Math.hypot(x, y);
        } else {
          x = (Math.random() * 2 - 1) * R; y = (Math.random() * 2 - 1) * R; z = (Math.random() * 2 - 1) * R;
          r = Math.hypot(x, y, z);
        }
        if (r > R) continue;
        if (Math.random() * rhoMax > modelo.rho(r * CM)) continue;
        pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
        radios[k] = r;
        k++;
      }
      geoP.setDrawRange(0, k);
      geoP.attributes.position.needsUpdate = true;
    }

    function colorearPuntos() {
      const col = geoP.attributes.color.array;
      const n = geoP.drawRange.count;
      const cil = modelo.geometria === 'cilindro';
      const pos = geoP.attributes.position.array;
      for (let k = 0; k < n; k++) {
        const dentro = radios[k] <= conf.r && (!cil || Math.abs(pos[k * 3 + 2]) <= altoCil() / 2);
        const c = dentro ? [1, 0.62, 0.35] : [0.45, 0.16, 0.09];
        col[k * 3] = c[0]; col[k * 3 + 1] = c[1]; col[k * 3 + 2] = c[2];
      }
      geoP.attributes.color.needsUpdate = true;
    }
    const altoCil = () => 8; // altura h de la superficie gaussiana cilíndrica [cm]

    function calcularNumericos() {
      const R = conf.R * CM;
      const cil = modelo.geometria === 'cilindro';
      numericos = [];
      const n = 14;
      for (let i = 1; i <= n; i++) {
        const r = ((i - 0.5) / n) * 3 * R;
        const E = cil ? campoCilindroCoulombDirecto(modelo.rho, R, r, 70, 100) : campoEsferaCoulombDirecto(modelo.rho, R, r, 60, 60);
        numericos.push([r / CM, E]);
      }
    }

    function rehacer(todo) {
      const cil = DEF[conf.dist].geo === 'cilindro';
      if (todo) {
        modelo = nuevoModelo();
        // geometrías
        borde.geometry.dispose();
        gauss.geometry.dispose();
        alambre.geometry.dispose();
        if (cil) {
          borde.geometry = new THREE.CylinderGeometry(1, 1, 2 * LCIL, 64, 1, true).rotateX(Math.PI / 2);
          borde.scale.set(conf.R, conf.R, 1);
          gauss.geometry = new THREE.CylinderGeometry(1, 1, 1, 48, 1, false).rotateX(Math.PI / 2);
          alambre.geometry = new THREE.WireframeGeometry(new THREE.CylinderGeometry(1, 1, 1, 24, 4, false).rotateX(Math.PI / 2));
        } else {
          borde.geometry = new THREE.SphereGeometry(1, 64, 32);
          borde.scale.setScalar(conf.R);
          gauss.geometry = new THREE.SphereGeometry(1, 48, 24);
          alambre.geometry = new THREE.WireframeGeometry(new THREE.SphereGeometry(1, 24, 12));
        }
        muestrear();
        calcularNumericos();
        // curvas analíticas
        const datosE = [], datosV = [];
        const rmax = 3 * conf.R;
        for (let i = 0; i <= 300; i++) {
          const r = (rmax * i) / 300;
          datosE.push([r, modelo.E(Math.max(r, 1e-6) * CM)]);
          datosV.push([r, modelo.V(Math.max(r, 1e-6) * CM)]);
        }
        gE.serie('Gauss (analítico)', datosE, { color: '#ff7a45' });
        gE.serie('Coulomb directo', numericos, { color: '#ffffff', estilo: 'puntos' });
        gV.serie('V(r)', datosV, { color: '#fbbf24' });
        sR.fijar(Math.min(conf.r, 16), false);
        notaRef.innerHTML = cil
          ? 'Referencia de potencial: <b>V(0) = 0</b> (en un cilindro infinito V no tiende a un valor finito en el infinito).'
          : 'Referencia de potencial: <b>V(∞) = 0</b>.';
      }
      // superficie gaussiana
      const r = conf.r;
      if (cil) gauss.scale.set(r, r, altoCil()); else gauss.scale.setScalar(r);
      colorearPuntos();
      // flechas de E sobre la superficie gaussiana
      const pos = [], vec = [];
      const Er = modelo.E(r * CM);
      if (cil) {
        for (let j = 0; j < 4; j++) {
          const z = -altoCil() / 2 + (altoCil() * (j + 0.5)) / 4;
          for (let k = 0; k < 14; k++) {
            const t = (2 * Math.PI * k) / 14 + j * 0.22;
            pos.push(r * Math.cos(t), r * Math.sin(t), z);
            vec.push(Er * Math.cos(t), Er * Math.sin(t), 0);
          }
        }
      } else {
        const n = 64, ga = Math.PI * (3 - Math.sqrt(5));
        for (let i = 0; i < n; i++) {
          const yy = 1 - (2 * (i + 0.5)) / n, rr = Math.sqrt(1 - yy * yy), t = ga * i;
          const d = [rr * Math.cos(t), rr * Math.sin(t), yy];
          pos.push(d[0] * r, d[1] * r, d[2] * r);
          vec.push(d[0] * Er, d[1] * Er, d[2] * Er);
        }
      }
      const Emax = Math.max(...numericos.map((p) => p[1]), modelo.E(conf.R * CM));
      flechas.actualizar(pos, vec, { longitud: 3, vmin: Emax / 300, vmax: Emax, modo: 'lineal' });
      etqR.position.set(0, -conf.R, cil ? LCIL : 0);
      etqR.element.textContent = `R = ${fmt(conf.R, 3)} cm`;
      etqG.position.set(r * 0.7, -r * 0.7, cil ? altoCil() / 2 : r * 0.1);
      etqG.element.textContent = `r = ${fmt(r, 3)} cm`;

      // lecturas
      const Qenc = cil ? modelo.Qenc(r * CM) * altoCil() * CM : modelo.Qenc(r * CM);
      lec.fijar('q', Qenc);
      lec.fijar('phi', Qenc / EPS0);
      lec.fijar('E', Er);
      lec.fijar('V', modelo.V(r * CM));
      gE.marcaX(r, '#5eead4');
      gV.marcaX(r, '#5eead4');
      escribirCuaderno(Qenc, Er);
    }

    function escribirCuaderno(Qenc, Er) {
      const R = conf.R * CM, r = conf.r * CM;
      const dentro = r <= R;
      const bl = [];
      const cil = DEF[conf.dist].geo === 'cilindro';
      const rho0 = conf.rho0 * 1e-6, a = conf.a * 1e-6;
      const Ed = cil ? campoCilindroCoulombDirecto(modelo.rho, R, r, 120, 160) : campoEsferaCoulombDirecto(modelo.rho, R, r, 90, 90);
      const datos = cil
        ? [`a=${tex(a, 3)}\\,\\mathrm{C/m^4}`, `R=${tex(R, 3)}\\,\\mathrm{m}`, `r=${tex(r, 3)}\\,\\mathrm{m}`, `h=${tex(altoCil() * CM, 2)}\\,\\mathrm{m}`]
        : [`\\rho_0=${tex(rho0, 3)}\\,\\mathrm{C/m^3}`, `R=${tex(R, 3)}\\,\\mathrm{m}`, `r=${tex(r, 3)}\\,\\mathrm{m}`];
      if (conf.dist === 'uniforme') {
        bl.push({ titulo: 'Carga total', datos, formula: 'Q=\\tfrac{4}{3}\\pi R^3\\rho_0', reemplazo: `Q=\\tfrac{4}{3}\\pi(${tex(R, 3)})^3(${tex(rho0, 3)})`, resultado: `Q=${texSI(modelo.Qtotal, 'C', 4)}` });
        bl.push({
          titulo: `Campo eléctrico (${dentro ? 'r < R' : 'r > R'})`,
          formula: dentro ? 'E=\\dfrac{\\rho_0\\,r}{3\\varepsilon_0}' : 'E=\\dfrac{1}{4\\pi\\varepsilon_0}\\dfrac{Q}{r^2}',
          reemplazo: dentro ? `E=\\dfrac{(${tex(rho0, 3)})(${tex(r, 3)})}{3(8{,}854\\times10^{-12})}` : `E=\\dfrac{(8{,}988\\times10^{9})(${tex(modelo.Qtotal, 3)})}{(${tex(r, 3)})^2}`,
          resultado: `E(r)=${texSI(Er, 'V/m', 4)}`,
          verif: { etiqueta: 'Verificación: Coulomb directo (8100 elementos dq)', sim: Ed, teo: Er, unidad: 'V/m', tolerancia: 1 },
        });
        bl.push({ titulo: 'Potencial', formula: dentro ? 'V=\\dfrac{\\rho_0}{6\\varepsilon_0}\\,(3R^2-r^2)' : 'V=\\dfrac{1}{4\\pi\\varepsilon_0}\\dfrac{Q}{r}', resultado: `V(r)=${texSI(modelo.V(r), 'V', 4)}` });
      } else if (conf.dist === 'parabolica') {
        bl.push({
          titulo: 'a) Carga total', datos,
          formula: 'Q=\\int_0^R \\rho_0\\left(1-\\frac{r^2}{R^2}\\right)4\\pi r^2\\,dr=\\frac{8\\pi\\rho_0R^3}{15}',
          reemplazo: `Q=\\frac{8\\pi(${tex(rho0, 3)})(${tex(R, 3)})^3}{15}`,
          resultado: `Q=${texSI(modelo.Qtotal, 'C', 4)}`,
        });
        bl.push({
          titulo: `b) Campo eléctrico (${dentro ? 'r < R' : 'r > R'})`,
          formula: dentro ? 'E=\\frac{\\rho_0}{\\varepsilon_0}\\left(\\frac{r}{3}-\\frac{r^3}{5R^2}\\right)' : 'E=\\frac{2\\rho_0R^3}{15\\,\\varepsilon_0\\,r^2}',
          reemplazo: dentro
            ? `E=\\frac{${tex(rho0, 3)}}{8{,}854\\times10^{-12}}\\left(\\frac{${tex(r, 3)}}{3}-\\frac{(${tex(r, 3)})^3}{5(${tex(R, 3)})^2}\\right)`
            : `E=\\frac{2(${tex(rho0, 3)})(${tex(R, 3)})^3}{15(8{,}854\\times10^{-12})(${tex(r, 3)})^2}`,
          resultado: `E(r)=${texSI(Er, 'V/m', 4)}`,
          verif: { etiqueta: 'Verificación: Coulomb directo (8100 elementos dq)', sim: Ed, teo: Er, unidad: 'V/m', tolerancia: 1 },
        });
        bl.push({
          titulo: 'c) Potencial (V(∞) = 0)',
          formula: dentro ? 'V=\\frac{\\rho_0}{\\varepsilon_0}\\left(\\frac{R^2}{4}-\\frac{r^2}{6}+\\frac{r^4}{20R^2}\\right)' : 'V=\\frac{2\\rho_0R^3}{15\\,\\varepsilon_0\\,r}',
          resultado: `V(r)=${texSI(modelo.V(r), 'V', 4)}`,
        });
      } else {
        bl.push({
          titulo: 'a) Carga en un cilindro de radio r y altura h', datos,
          formula: dentro ? 'Q=\\int_0^r a r\\,(2\\pi r h)\\,dr=\\frac{2\\pi a h\\,r^3}{3}' : 'Q=\\frac{2\\pi a h\\,R^3}{3}',
          reemplazo: `Q=\\frac{2\\pi(${tex(a, 3)})(${tex(altoCil() * CM, 2)})(${tex(dentro ? r : R, 3)})^3}{3}`,
          resultado: `Q=${texSI(Qenc, 'C', 4)}`,
        });
        bl.push({
          titulo: `b) Campo eléctrico (${dentro ? 'r < R' : 'r > R'})`,
          texto: 'Gauss en la cara lateral: $E\\,(2\\pi r h)=Q/\\varepsilon_0$ (las tapas no aportan flujo).',
          formula: dentro ? 'E=\\frac{a\\,r^2}{3\\varepsilon_0}' : 'E=\\frac{a\\,R^3}{3\\varepsilon_0\\,r}',
          reemplazo: dentro ? `E=\\frac{(${tex(a, 3)})(${tex(r, 3)})^2}{3(8{,}854\\times10^{-12})}` : `E=\\frac{(${tex(a, 3)})(${tex(R, 3)})^3}{3(8{,}854\\times10^{-12})(${tex(r, 3)})}`,
          resultado: `E(r)=${texSI(Er, 'V/m', 4)}`,
          verif: { etiqueta: 'Verificación: superposición de 19 200 hilos de carga', sim: Ed, teo: Er, unidad: 'V/m', tolerancia: 1.5 },
        });
        bl.push({
          titulo: 'c) Potencial con V(0) = 0',
          formula: dentro ? 'V=-\\int_0^r E\\,dr=-\\frac{a\\,r^3}{9\\varepsilon_0}' : 'V=-\\frac{aR^3}{9\\varepsilon_0}-\\frac{aR^3}{3\\varepsilon_0}\\ln\\frac{r}{R}',
          resultado: `V(r)=${texSI(modelo.V(r), 'V', 4)}`,
        });
      }
      cuaderno.mostrar(bl);
    }

    let animando = false, tAnim = 0;
    actualizarControles();
    rehacer(true);

    // ── Ejercicio guiado P1-3 ──
    let radioObjetivo = null;   // la superficie gaussiana crece o se achica suavemente hasta este radio
    const irRadio = (r) => { animando = false; radioObjetivo = r; };
    const cm = (r) => r * CM;
    const sm = (v, u) => texSI(v, u, 4);
    const rMax = () => conf.R * Math.sqrt(5 / 9);
    const vistaG = [[11, -18, 9], [0, 0, 0]];
    const pasos = op.ejercicio === 'P1-3' ? [
      {
        titulo: 'El problema',
        texto: () => `Una esfera de radio $R=${tex(conf.R, 3)}$ cm tiene carga con densidad $\\rho=\\rho_0\\left(1-\\frac{r^2}{R^2}\\right)$, $\\rho_0=${tex(conf.rho0, 3)}\\ \\mu\\mathrm{C/m^3}$. La nube de puntos es más densa en el centro porque ahí $\\rho$ es máxima, y se anula en la superficie. La esfera de malla es la <b>superficie gaussiana</b>, que vamos a mover.`,
        camara: vistaG, alEntrar: () => irRadio(conf.R * 0.6),
      },
      {
        titulo: 'a) Carga total',
        texto: () => `Se integra $\\rho$ en capas esféricas $dV=4\\pi r^2dr$: $$Q=\\int_0^R\\rho_0\\left(1-\\frac{r^2}{R^2}\\right)4\\pi r^2\\,dr=\\frac{8\\pi\\rho_0R^3}{15}=${sm(modelo.Qtotal, 'C')}$$ La superficie gaussiana ahora coincide con la esfera: encierra toda la carga.`,
        camara: [[9, -15, 8], [0, 0, 0]], alEntrar: () => irRadio(conf.R),
      },
      {
        titulo: 'b) Campo dentro de la esfera (r < R)',
        texto: () => `Con la superficie gaussiana en $r=R/2$ solo cuenta la carga interior: $$Q_{enc}=4\\pi\\rho_0\\left(\\frac{r^3}{3}-\\frac{r^5}{5R^2}\\right),\\qquad E=\\frac{\\rho_0}{\\varepsilon_0}\\left(\\frac{r}{3}-\\frac{r^3}{5R^2}\\right)=${sm(modelo.E(cm(conf.R / 2)), 'V/m')}$$ Las flechas sobre la superficie tienen ese largo: E es radial y igual en toda la esfera por simetría.`,
        camara: [[7, -11, 6], [0, 0, 0]], alEntrar: () => irRadio(conf.R / 2),
      },
      {
        titulo: '¿Dónde es máximo el campo?',
        texto: () => `$dE/dr=0 \\Rightarrow \\frac{1}{3}-\\frac{3r^2}{5R^2}=0 \\Rightarrow r=R\\sqrt{5/9}=${tex(rMax(), 3)}$ cm. Ahí $E_{max}=${sm(modelo.E(cm(rMax())), 'V/m')}$. A diferencia de la esfera uniforme, el máximo no está en la superficie, porque cerca del borde casi no hay carga.`,
        camara: [[8, -13, 7], [0, 0, 0]], alEntrar: () => irRadio(rMax()),
      },
      {
        titulo: 'b) Campo fuera de la esfera (r > R)',
        texto: () => `Para $r=2R$ la superficie encierra toda la carga, así que el campo es el de una carga puntual: $$E=\\frac{Q}{4\\pi\\varepsilon_0r^2}=${sm(modelo.E(cm(2 * conf.R)), 'V/m')}$$ Decae como $1/r^2$.`,
        camara: [[18, -28, 14], [0, 0, 0]], alEntrar: () => irRadio(2 * conf.R),
      },
      {
        titulo: 'c) Potencial',
        texto: () => `Con $V(\\infty)=0$: fuera, $V=\\frac{Q}{4\\pi\\varepsilon_0 r}$; dentro se integra $E$ desde $R$. En la superficie $V(R)=${sm(modelo.V(cm(conf.R)), 'V')}$ y en el centro $V(0)=${sm(modelo.V(1e-9), 'V')}$. Las curvas $E(r)$ y $V(r)$ están en la pestaña Gráficas (pasa el ratón para leer valores).`,
        camara: vistaG, alEntrar: () => { irRadio(conf.R); ctx.panel.mostrarHoja('graficas'); },
      },
      {
        titulo: 'Verificación independiente',
        texto: () => 'Los puntos de la gráfica de $E(r)$ no usan la ley de Gauss: suman el campo de Coulomb de miles de elementos $dq=\\rho\\,dV$ de la esfera. Caen sobre la curva de Gauss con un error menor al 0,1 %. El cálculo completo, con datos, fórmula y reemplazo, está en la pestaña Cuaderno.',
        camara: vistaG, alEntrar: () => { irRadio(conf.R * 1.5); ctx.panel.mostrarHoja('cuaderno'); },
      },
    ] : null;

    // ── Ejercicio guiado P1-4 (cilindro con ρ = a·r) ──
    const vistaC = [[15, -24, 13], [0, 0, 0]];
    const aSI = () => conf.a * 1e-6;
    const pasosCil = op.ejercicio === 'P1-4' ? [
      {
        titulo: 'El problema',
        texto: () => `Un cilindro infinito de radio $R=${tex(conf.R, 3)}$ cm tiene densidad $\\rho=a\\,r$ con $a=${tex(conf.a, 3)}\\ \\mu\\mathrm{C/m^4}$: es nula en el eje y máxima en la superficie (la nube de puntos es más densa hacia el borde). La superficie gaussiana es un cilindro coaxial de radio $r$ y altura $h$.`,
        camara: vistaC, alEntrar: () => irRadio(conf.R * 0.6),
      },
      {
        titulo: 'a) Carga dentro de un cilindro de radio r',
        texto: () => `Con capas cilíndricas $dV=2\\pi r'h\\,dr'$: $$Q=\\int_0^r a\\,r'\\,2\\pi r'h\\,dr'=\\frac{2\\pi a h r^3}{3}$$ La carga crece como $r^3$: los puntos iluminados son los que encierra la superficie gaussiana.`,
        camara: [[12, -19, 10], [0, 0, 0]], alEntrar: () => irRadio(conf.R / 2),
      },
      {
        titulo: 'b) Campo dentro (r < R)',
        texto: () => `Las tapas no aportan flujo ($\\vec E$ es radial); solo la cara lateral: $$E\\,(2\\pi r h)=\\frac{2\\pi a h r^3}{3\\varepsilon_0}\\;\\Rightarrow\\;E=\\frac{a\\,r^2}{3\\varepsilon_0}$$ En $r=R/2$: $E=${texSI(modelo.E(cm(conf.R / 2)), 'V/m', 4)}$.`,
        camara: [[12, -19, 10], [0, 0, 0]], alEntrar: () => irRadio(conf.R / 2),
      },
      {
        titulo: 'b) Campo fuera (r > R) y máximo',
        texto: () => `Fuera, la carga encerrada es la de todo el cilindro: $$E=\\frac{a R^3}{3\\varepsilon_0\\,r}$$ Decae como $1/r$, como el de un hilo. El máximo está en la superficie: $E(R)=\\frac{aR^2}{3\\varepsilon_0}=${texSI(modelo.E(cm(conf.R)), 'V/m', 4)}$.`,
        camara: [[20, -30, 15], [0, 0, 0]], alEntrar: () => irRadio(conf.R * 1.8),
      },
      {
        titulo: 'c) Potencial con V(0) = 0',
        texto: () => `En un cilindro infinito $V$ no tiende a cero en el infinito, por eso la referencia es el eje: $$V(r)=-\\int_0^r E\\,dr=-\\frac{a\\,r^3}{9\\varepsilon_0}\\;\\Rightarrow\\;V(R)=-\\frac{aR^3}{9\\varepsilon_0}=${texSI(modelo.V(cm(conf.R)), 'V', 4)}$$ Fuera: $V=V(R)-\\frac{aR^3}{3\\varepsilon_0}\\ln\\frac{r}{R}$. Las curvas están en la pestaña Gráficas.`,
        camara: vistaC, alEntrar: () => { irRadio(conf.R); ctx.panel.mostrarHoja('graficas'); },
      },
      {
        titulo: 'Verificación independiente',
        texto: 'Los puntos de la gráfica de $E(r)$ suman el campo de 19 200 hilos de carga paralelos que forman el cilindro (superposición, sin usar Gauss). Coinciden con la curva de Gauss; el error está en el cuaderno.',
        camara: vistaC, alEntrar: () => { irRadio(conf.R * 1.3); ctx.panel.mostrarHoja('cuaderno'); },
      },
    ] : null;
    void aSI;

    return {
      pasos: pasos ?? pasosCil,
      alCerrarGuia: () => { radioObjetivo = null; },
      actualizar(dt) {
        if (radioObjetivo !== null) {
          const h = dt || 1 / 60;
          const nr = conf.r + (radioObjetivo - conf.r) * Math.min(1, h * 4);
          sR.fijar(Math.abs(nr - radioObjetivo) < 0.01 ? radioObjetivo : nr);
          if (conf.r === radioObjetivo) radioObjetivo = null;
        }
        if (animando && dt > 0) {
          tAnim += dt;
          const rr = 0.3 + (2.6 * conf.R - 0.3) * (0.5 - 0.5 * Math.cos(tAnim * 0.6));
          sR.fijar(rr);
        }
        alambre.rotation.z += dt * 0.15;
      },
    };
  },
};
