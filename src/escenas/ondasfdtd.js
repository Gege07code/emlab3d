// Laboratorio de ondas · FDTD 2D (fase C del plan v4).
//
// Resuelve las ecuaciones de Maxwell en el tiempo con el método de Yee (modo TMz: Ez, Hx, Hy) en una
// rejilla de 256 × 256 celdas, en la GPU (visual/fdtd_gpu.js). Si el dispositivo no puede renderizar en
// texturas de punto flotante, corre la versión de referencia en CPU (fisica/fdtd2d.js) en 160 × 160.
// Ez se dibuja como una superficie que ondula. El usuario pone fuentes y pinta conductores,
// dieléctricos o absorbentes con el ratón; los ejemplos arman experimentos clásicos.
// Es 2D: equivale a un problema que no cambia en z (fuentes y obstáculos infinitamente largos en z).

import * as THREE from 'three';
import { FDTD2D, fuentePuntual, fuenteLinea } from '../fisica/fdtd2d.js';
import { FDTDGPU, gpuDisponible } from '../visual/fdtd_gpu.js';
import { glslMapas, mapaDivergente, mapaCalor } from '../visual/colores.js';
import { fmt, fmtSI, tex } from '../nucleo/formato.js';
import { tema } from '../nucleo/tema.js';
import { C as C0 } from '../fisica/constantes.js';
import { textoConFormulas } from '../nucleo/ui.js';

const LAMBDA = 20;             // celdas por longitud de onda (dispersión numérica < 0,5 %)
const ANCHO = 40;              // lado del dominio en unidades de escena

const VERT = /* glsl */`
uniform sampler2D uCampo;
uniform float uEscala, uAltura;
varying vec2 vUv;
varying float vEz;
void main() {
  vUv = uv;
  vec4 c = texture2D(uCampo, uv);
  vEz = clamp((c.r + c.g) / uEscala, -1.5, 1.5);
  vec3 p = position + vec3(0.0, 0.0, uAltura * clamp(vEz, -1.0, 1.0));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const frag = () => /* glsl */`
uniform sampler2D uMaterial, uIntensidad;
uniform float uModo, uEscalaI;
varying vec2 vUv;
varying float vEz;
${glslMapas()}
void main() {
  vec3 col = uModo < 0.5 ? divergente01((clamp(vEz, -1.0, 1.0) + 1.0) * 0.5) : inferno(sqrt(clamp(texture2D(uIntensidad, vUv).r / uEscalaI, 0.0, 1.0)));
  vec4 m = texture2D(uMaterial, vUv);
  if (m.b > 0.5) col = ${tema.claro ? 'vec3(0.28, 0.31, 0.36)' : 'vec3(0.55, 0.58, 0.62)'};            // conductor
  else if (m.r > 1.01) col = mix(col, vec3(0.15, 0.55, 0.35), clamp((m.r - 1.0) / 10.0, 0.15, 0.45)); // dieléctrico
  else if (m.g > 0.0) col = mix(col, vec3(0.45, 0.32, 0.2), 0.35);                                    // absorbente
  // sombreado por la pendiente (se aprecia el relieve sin luces)
  float s = clamp(1.0 + 6.0 * (dFdx(vEz) - dFdy(vEz)), 0.75, 1.15);
  gl_FragColor = vec4(col * s, 1.0);
}`;

export default {
  id: 'ondas2d',
  grupo: 'lab',
  icono: 'ondas',
  corto: 'Ondas (FDTD)',
  subtitulo: 'ecuaciones de Maxwell en el tiempo',
  titulo: 'Laboratorio de ondas · FDTD 2D',
  tema: 'Laboratorio libre · ondas electromagnéticas resueltas con FDTD (Yee)',
  resumen: 'Ecuaciones de Maxwell resueltas en el tiempo en la GPU: fuentes, conductores y dieléctricos que se pintan con el ratón. Doble rendija, refracción, guías, reflectores, jaula de Faraday y barrido de haz.',

  crear(ctx) {
    const { raiz, panel, hud, app } = ctx;
    ctx.rejilla({ paso: 1, radio: 20, visible: false });
    ctx.enfocar([0, -34, 30], [0, 2, 0]);
    hud.leyenda([
      { color: '#ff4d5e', texto: 'Ez > 0' }, { color: '#4d8bff', texto: 'Ez < 0' },
      { color: '#475569', texto: 'Conductor' }, { color: '#16a34a', texto: 'Dieléctrico' },
    ]);

    // ── Resolvedor: GPU si se puede, CPU si no ──
    const usaGPU = gpuDisponible(app.renderer);
    const nx = usaGPU ? 256 : 160, ny = nx;
    const cpu = new FDTD2D({ nx, ny, S: 0.5, pml: 20 });         // materiales y fuentes viven aquí siempre
    const gpu = usaGPU ? new FDTDGPU(app.renderer, { nx, ny, S: 0.5, pml: 20 }) : null;
    const conf = { frecGHz: 10, pasosPorCuadro: 6, altura: 2.2, modo: 0, herramienta: 'vista', epsr: 4, pincel: 2, fase: 0, forma: 'seno' };
    const celda = () => C0 / (conf.frecGHz * 1e9) / LAMBDA;      // tamaño de la celda [m]
    const actualizarUnidad = () => ctx.unidad('cm', (celda() * (nx - 1)) / ANCHO);
    actualizarUnidad();

    // textura de campo para el modo CPU
    const datosCPU = usaGPU ? null : new Float32Array(nx * ny * 4);
    const texCPU = usaGPU ? null : new THREE.DataTexture(datosCPU, nx, ny, THREE.RGBAFormat, THREE.FloatType);
    const texMatCPU = new THREE.DataTexture(new Float32Array(nx * ny * 4), nx, ny, THREE.RGBAFormat, THREE.FloatType);
    const subirMateriales = () => {
      if (gpu) gpu.fijarMateriales(cpu.epsr, cpu.sigma, cpu.pec);
      const d = texMatCPU.image.data;
      for (let k = 0; k < nx * ny; k++) { d[k * 4] = cpu.epsr[k]; d[k * 4 + 1] = cpu.sigma[k]; d[k * 4 + 2] = cpu.pec[k]; }
      texMatCPU.needsUpdate = true;
    };

    // ── Superficie que ondula ──
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: frag(), side: THREE.DoubleSide,
      uniforms: {
        uCampo: { value: gpu ? gpu.texCampo : texCPU }, uMaterial: { value: texMatCPU }, uIntensidad: { value: gpu ? gpu.texIntensidad : texCPU },
        uEscala: { value: 0.05 }, uAltura: { value: conf.altura }, uModo: { value: 0 }, uEscalaI: { value: 1e-3 },
      },
    });
    const superficie = new THREE.Mesh(new THREE.PlaneGeometry(ANCHO, ANCHO, nx - 1, ny - 1), mat);
    raiz.add(superficie);
    const marco = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(ANCHO, ANCHO)), new THREE.LineBasicMaterial({ color: tema.claro ? 0x94a3b8 : 0x475569 }));
    raiz.add(marco);
    const marcaSonda = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12), new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xfbbf24, emissiveIntensity: 0.5 }));
    raiz.add(marcaSonda);
    const marcasFuente = new THREE.Group();
    raiz.add(marcasFuente);

    const aCelda = (x, y) => [Math.round(((x + ANCHO / 2) / ANCHO) * (nx - 1)), Math.round(((y + ANCHO / 2) / ANCHO) * (ny - 1))];
    const aEscena = (i, j) => [(i / (nx - 1)) * ANCHO - ANCHO / 2, (j / (ny - 1)) * ANCHO - ANCHO / 2];
    let sonda = [Math.round(nx * 0.75), ny >> 1];
    const serieSonda = [];

    function dibujarFuentes() {
      for (const h of [...marcasFuente.children]) { h.geometry.dispose(); marcasFuente.remove(h); }
      for (const f of cpu.fuentes) {
        const celdas = f.celdas.length > 40 ? f.celdas.filter((_, k) => k % 6 === 0) : f.celdas;
        for (const [i, j] of celdas) {
          const m = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.6, 10).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xfbbf24, emissiveIntensity: 0.6 }));
          const [x, y] = aEscena(i, j); m.position.set(x, y, 0);
          marcasFuente.add(m);
        }
      }
      const [x, y] = aEscena(...sonda); marcaSonda.position.set(x, y, 0.6);
    }

    function reiniciar() {
      cpu.limpiarCampos(); gpu?.limpiarCampos();
      gpu && (gpu.fuentes = cpu.fuentes);
      serieSonda.length = 0;
      dibujarFuentes();
      verifGPU = null; franjas = null;
    }

    // ── Panel ──
    const sF = panel.seccion('Fuentes');
    sF.deslizador({ etiqueta: 'Frecuencia', min: 1, max: 40, paso: 0.5, valor: conf.frecGHz, unidad: 'GHz', alCambiar: (v) => { conf.frecGHz = v; actualizarUnidad(); actualizarCuaderno(); } });
    sF.nota(`La rejilla tiene ${LAMBDA} celdas por longitud de onda: al cambiar la frecuencia cambia el tamaño físico de la celda (la escala), no el dibujo.`);
    sF.selector({ etiqueta: 'Forma de la señal', opciones: [{ valor: 'seno', texto: 'Continua (senoide)' }, { valor: 'pulso', texto: 'Pulso' }], valor: 'seno', alCambiar: (v) => { conf.forma = v; for (const f of cpu.fuentes) f.forma = v; reiniciar(); } });
    const ctlFase = sF.deslizador({ etiqueta: 'Desfase entre fuentes vecinas (arreglo)', min: -180, max: 180, paso: 1, valor: 0, unidad: '°', alCambiar: (v) => { conf.fase = v; aplicarFases(); actualizarCuaderno(); } });
    sF.botones([{ texto: 'Reiniciar los campos', alHacerClic: () => reiniciar() }, { texto: 'Quitar las fuentes', alHacerClic: () => { cpu.fuentes = []; reiniciar(); } }]);
    const sM = panel.seccion('Pintar materiales');
    sM.nota('Elige una herramienta en la barra del visor y arrastra sobre la superficie. Con «Mover vista» se gira la cámara.');
    sM.deslizador({ etiqueta: 'Permitividad del dieléctrico εr', min: 1.5, max: 12, paso: 0.5, valor: conf.epsr, alCambiar: (v) => { conf.epsr = v; } });
    sM.deslizador({ etiqueta: 'Radio del pincel', min: 1, max: 8, paso: 1, valor: conf.pincel, unidad: 'celdas', alCambiar: (v) => { conf.pincel = v; } });
    sM.botones([{ texto: 'Borrar todos los materiales', alHacerClic: () => { cpu.epsr.fill(1); cpu.sigma.fill(0); cpu.pec.fill(0); subirMateriales(); } }]);
    const sV = panel.seccion('Vista');
    sV.selector({ etiqueta: 'Mostrar', opciones: [{ valor: 0, texto: 'Campo Ez instantáneo' }, { valor: 1, texto: 'Intensidad promedio ⟨Ez²⟩' }], valor: 0, alCambiar: (v) => { conf.modo = Number(v); mat.uniforms.uModo.value = conf.modo; barra(); } });
    sV.deslizador({ etiqueta: 'Altura del relieve', min: 0, max: 6, paso: 0.1, valor: conf.altura, alCambiar: (v) => { mat.uniforms.uAltura.value = v; } });
    sV.deslizador({ etiqueta: 'Velocidad (pasos por cuadro)', min: 1, max: 20, paso: 1, valor: conf.pasosPorCuadro, alCambiar: (v) => { conf.pasosPorCuadro = v; } });
    const sE = panel.seccion('Ejemplos');
    const notaEj = sE.nota('');
    const gSonda = panel.seccion('Sonda: Ez(t) en el punto amarillo').grafica({ alto: 140, ejeX: { etiqueta: 't [ns]' }, ejeY: { etiqueta: 'Ez', unidad: 'u.a.' }, simetricaY: true });
    panel.seccion('Modelo', { abierta: false }).nota(`Método FDTD de Yee en 2D (modo TMz), ${usaGPU ? 'en la GPU (WebGL2, texturas de punto flotante)' : 'en la CPU (este dispositivo no permite texturas de punto flotante)'}, ${nx} × ${ny} celdas, número de Courant S = 0,5 y capa absorbente PML de Berenger de 20 celdas en los bordes. Es exacto para geometrías que no cambian en z: una «fuente puntual» es en realidad una línea de corriente infinita y una rendija es una ranura infinitamente larga. Unidades en la rejilla: c = 1; las magnitudes se muestran en unidades arbitrarias (u.a.).`);
    const cuaderno = panel.seccion('Cálculo (cuaderno)').cuaderno();

    // ── Herramientas sobre el visor ──
    const barraH = document.createElement('div');
    barraH.className = 'lab-barras';
    const HERRAS = [['vista', 'Mover vista'], ['fuente', 'Fuente'], ['conductor', 'Conductor'], ['dielectrico', 'Dieléctrico'], ['absorbente', 'Absorbente'], ['borrar', 'Borrar'], ['sonda', 'Sonda']];
    barraH.innerHTML = `<div class="lab-paleta" role="toolbar">${HERRAS.map(([h, t]) => `<button class="lab-b${h === 'vista' ? ' activo' : ''}" data-h="${h}">${t}</button>`).join('')}</div>`;
    app.hudEl.appendChild(barraH);
    barraH.addEventListener('click', (e) => {
      const b = e.target.closest('[data-h]');
      if (!b) return;
      conf.herramienta = b.dataset.h;
      barraH.querySelectorAll('[data-h]').forEach((x) => x.classList.toggle('activo', x === b));
      app.controles.enabled = conf.herramienta === 'vista';
      app.renderer.domElement.style.cursor = conf.herramienta === 'vista' ? '' : 'crosshair';
    });

    const rayo = new THREE.Raycaster(), ndc = new THREE.Vector2(), plano = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const lienzo = app.renderer.domElement;
    let pintando = false;
    function celdaBajoPuntero(e) {
      const r = lienzo.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      rayo.setFromCamera(ndc, app.camara);
      const p = new THREE.Vector3();
      if (!rayo.ray.intersectPlane(plano, p)) return null;
      const [i, j] = aCelda(p.x, p.y);
      return i > 0 && j > 0 && i < nx - 1 && j < ny - 1 ? [i, j] : null;
    }
    function pintar(c) {
      const [i0, j0] = c, r = conf.pincel;
      for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) {
        if (i < 1 || j < 1 || i >= nx - 1 || j >= ny - 1 || (i - i0) ** 2 + (j - j0) ** 2 > r * r + 0.5) continue;
        const k = j * nx + i;
        if (conf.herramienta === 'conductor') { cpu.pec[k] = 1; }
        else if (conf.herramienta === 'dielectrico') { cpu.pec[k] = 0; cpu.epsr[k] = conf.epsr; cpu.sigma[k] = 0; }
        else if (conf.herramienta === 'absorbente') { cpu.pec[k] = 0; cpu.epsr[k] = 1; cpu.sigma[k] = 0.4; }
        else if (conf.herramienta === 'borrar') { cpu.pec[k] = 0; cpu.epsr[k] = 1; cpu.sigma[k] = 0; }
      }
      subirMateriales();
    }
    const alBajar = (e) => {
      if (conf.herramienta === 'vista' || e.button !== 0) return;
      const c = celdaBajoPuntero(e);
      if (!c) return;
      e.preventDefault(); e.stopPropagation();
      if (conf.herramienta === 'fuente') {
        if (cpu.fuentes.reduce((n, f) => n + f.celdas.length, 0) >= 32) { app.aviso('Como mucho 32 fuentes puntuales'); return; }
        cpu.fuentes.push(fuentePuntual(c[0], c[1], { frec: 1 / LAMBDA, amplitud: 1, forma: conf.forma }));
        aplicarFases(); dibujarFuentes(); return;
      }
      if (conf.herramienta === 'sonda') { sonda = c; serieSonda.length = 0; dibujarFuentes(); return; }
      pintando = true; pintar(c); lienzo.setPointerCapture(e.pointerId);
    };
    const alMover = (e) => { if (pintando) { const c = celdaBajoPuntero(e); if (c) pintar(c); } };
    const alSubir = () => { pintando = false; };
    lienzo.addEventListener('pointerdown', alBajar, true);
    lienzo.addEventListener('pointermove', alMover);
    lienzo.addEventListener('pointerup', alSubir);

    /** Desfase progresivo entre fuentes puntuales vecinas (para dirigir el haz de un arreglo). */
    function aplicarFases() {
      const fp = cpu.fuentes.filter((f) => !f.soloX);
      fp.forEach((f, k) => { f.fase = (k * conf.fase * Math.PI) / 180; });
    }

    // ── Ejemplos ──
    const centro = nx >> 1;
    const pared = (i0, i1, j0, j1) => { for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cpu.pec[j * nx + i] = 1; };
    const EJEMPLOS = {
      puntual: ['Fuente puntual', 'Una fuente que oscila irradia ondas circulares (cilíndricas, porque el problema es 2D). La amplitud baja como $1/\\sqrt{r}$.', () => {
        cpu.fuentes.push(fuentePuntual(centro, centro, { frec: 1 / LAMBDA }));
      }],
      dos: ['Dos fuentes: interferencia', 'Dos fuentes en fase separadas 3λ. Donde las ondas llegan en fase se refuerzan; donde llegan en contrafase se anulan (líneas nodales). Cambia el desfase y mira cómo se mueven.', () => {
        cpu.fuentes.push(fuentePuntual(centro, centro - 30, { frec: 1 / LAMBDA }), fuentePuntual(centro, centro + 30, { frec: 1 / LAMBDA }));
      }],
      rendija: ['Doble rendija', 'Una onda plana llega a una pared conductora con dos rendijas separadas d = 4λ. Detrás se forman franjas de interferencia: máximos en $\\mathrm{sen}\\,\\theta_m = m\\lambda/d$. El cuaderno mide las franjas en la intensidad promedio y las compara con la teoría.', () => {
        const ip = Math.round(nx * 0.3);
        pared(ip, ip + 2, 1, ny - 2);
        const d = 4 * LAMBDA, a = LAMBDA / 2;
        for (const s of [-1, 1]) for (let j = Math.round(centro + (s * d) / 2 - a / 2); j <= Math.round(centro + (s * d) / 2 + a / 2); j++) for (let i = ip; i <= ip + 2; i++) cpu.pec[j * nx + i] = 0;
        cpu.fuentes.push(fuenteLinea(30, 1, ny - 2, { frec: 1 / LAMBDA }));
        conf.rendija = { ip, d, L: Math.round(nx * 0.82) - ip };
      }],
      refraccion: ['Reflexión y refracción', 'Una onda plana incide a 30° sobre un vidrio de εr = 4 (n = 2). Ley de Snell: $\\mathrm{sen}\\,\\theta_t = \\mathrm{sen}\\,\\theta_i / n$ → θt = 14,5°. Parte de la onda se refleja (Fresnel).', () => {
        const ang = (30 * Math.PI) / 180;
        for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
          // interfaz que pasa por el centro con normal a 30° de x
          if ((i - centro) * Math.cos(ang) + (j - centro) * Math.sin(ang) > 0) cpu.epsr[j * nx + i] = 4;
        }
        cpu.fuentes.push(fuenteLinea(30, 1, ny - 2, { frec: 1 / LAMBDA }));
      }],
      guia: ['Guía de onda', 'Dos placas conductoras separadas 1,5λ guían la onda: solo se propagan los modos con $\\lambda < 2a/m$. Fuera de la guía la onda sale como de una bocina.', () => {
        const a = Math.round(1.5 * LAMBDA);
        pared(40, Math.round(nx * 0.6), centro - a / 2 - 2, centro - a / 2);
        pared(40, Math.round(nx * 0.6), centro + a / 2, centro + a / 2 + 2);
        cpu.fuentes.push(fuentePuntual(48, centro + 3, { frec: 1 / LAMBDA }));
      }],
      parabolico: ['Reflector parabólico', 'Una fuente en el foco de un reflector parabólico conductor: la onda sale casi plana (así funcionan las antenas de plato).', () => {
        const f = 25, i0 = 50;
        for (let j = 20; j < ny - 20; j++) {
          const y = j - centro, x = i0 + (y * y) / (4 * f);
          if (x > nx * 0.55) continue;
          pared(Math.round(x), Math.round(x) + 2, j, j);
        }
        cpu.fuentes.push(fuentePuntual(i0 + f, centro, { frec: 1 / LAMBDA }));
      }],
      jaula: ['Jaula de Faraday', 'Un anillo conductor cerrado: la onda de afuera no entra (el campo adentro queda en cero). Abre una rendija con «Borrar» y mira cómo entra.', () => {
        const R = 32, c0 = Math.round(nx * 0.62);
        for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const r = Math.hypot(i - c0, j - centro); if (r >= R && r <= R + 2) cpu.pec[j * nx + i] = 1; }
        cpu.fuentes.push(fuentePuntual(Math.round(nx * 0.25), centro, { frec: 1 / LAMBDA }));
      }],
      arreglo: ['Arreglo de antenas: barrido de haz', 'Ocho fuentes separadas λ/2 forman un haz. Con un desfase φ entre vecinas el haz gira: $\\mathrm{sen}\\,\\theta = \\varphi\\lambda/(2\\pi d)$. Mueve el deslizador «Desfase entre fuentes vecinas».', () => {
        for (let k = 0; k < 8; k++) cpu.fuentes.push(fuentePuntual(50, centro + (k - 3.5) * (LAMBDA / 2), { frec: 1 / LAMBDA }));
        ctlFase.fijar(45, false); conf.fase = 45;
      }],
    };
    let ejemploActual = 'puntual';
    function abrirEjemplo(clave) {
      ejemploActual = clave;
      cpu.fuentes = []; cpu.epsr.fill(1); cpu.sigma.fill(0); cpu.pec.fill(0); conf.rendija = null;
      if (clave !== 'arreglo') { ctlFase.fijar(0, false); conf.fase = 0; }
      EJEMPLOS[clave][2]();
      for (const f of cpu.fuentes) f.forma = conf.forma;
      aplicarFases();
      sonda = clave === 'rendija' ? [Math.round(nx * 0.82), centro] : [Math.round(nx * 0.75), centro];
      subirMateriales(); reiniciar();
      notaEj.innerHTML = textoConFormulas(EJEMPLOS[clave][1]);
      actualizarCuaderno();
      setTimeout(() => compararGPU(), 300);   // cada experimento se comprueba contra la CPU
    }
    sE.botones(Object.entries(EJEMPLOS).map(([k, [t]]) => ({ texto: t, alHacerClic: () => abrirEjemplo(k) })));

    // ── Verificaciones ──
    let verifGPU = null, franjas = null;
    /** Corre la versión en CPU con los mismos materiales y fuentes y compara Ez con la GPU. */
    function compararGPU(pasos = 160) {
      if (!gpu) return;
      const ref = new FDTD2D({ nx, ny, S: 0.5, pml: 20 });
      ref.epsr.set(cpu.epsr); ref.sigma.set(cpu.sigma); ref.pec.set(cpu.pec); ref.fuentes = cpu.fuentes;
      gpu.limpiarCampos();
      for (let n = 0; n < pasos; n++) { gpu.paso(FDTD2D.valorFuente); ref.paso(); }
      const ez = gpu.leerEz();
      let dif = 0, max = 0;
      for (let k = 0; k < ez.length; k++) { const v = ref.Ezx[k] + ref.Ezy[k]; dif = Math.max(dif, Math.abs(ez[k] - v)); max = Math.max(max, Math.abs(v)); }
      verifGPU = { dif, max, pasos };
      actualizarCuaderno();
    }
    /** Doble rendija: busca los máximos de ⟨Ez²⟩ en la columna de la pantalla y los compara con λL/d. */
    function medirFranjas() {
      if (!conf.rendija || !gpu) return;
      const I = gpu.leerIntensidad(), { ip, d, L } = conf.rendija, col = ip + L;
      const perfil = []; for (let j = 0; j < ny; j++) perfil.push(I[j * nx + col]);
      const picos = [];
      for (let j = 25; j < ny - 25; j++) if (perfil[j] > perfil[j - 1] && perfil[j] >= perfil[j + 1] && perfil[j] > 0.15 * Math.max(...perfil)) picos.push(j);
      const mejor = picos.reduce((a, j) => (Math.abs(j - centro) < Math.abs(a - centro) ? j : a), picos[0] ?? centro);
      const vecinos = picos.filter((j) => j !== mejor).sort((a, b) => Math.abs(a - mejor) - Math.abs(b - mejor));
      if (!vecinos.length) return;
      const y1 = Math.abs(vecinos[0] - mejor);
      const yTeo = L * Math.tan(Math.asin(LAMBDA / d));
      franjas = { y1, yTeo, L, d, picos: picos.length };
      actualizarCuaderno();
    }

    function actualizarCuaderno() {
      const h = celda(), lam = LAMBDA * h;
      const bloques = [{
        titulo: 'Escala física',
        datos: [`f=${tex(conf.frecGHz, 3)}\\,\\mathrm{GHz}`, `\\lambda=c/f=${tex(lam * 100, 4)}\\,\\mathrm{cm}`],
        formula: `\\Delta x=\\lambda/${LAMBDA}=${tex(h * 1000, 4)}\\,\\mathrm{mm},\\qquad \\Delta t=S\\,\\Delta x/c=${tex((0.5 * h / C0) * 1e12, 4)}\\,\\mathrm{ps}`,
        texto: `Dominio de ${tex((nx * h) * 100, 3)} cm de lado. La condición de estabilidad de Courant en 2D exige $S=c\\Delta t/\\Delta x<1/\\sqrt2$; se usa S = 0,5.`,
      }];
      if (verifGPU) {
        bloques.push({
          titulo: 'GPU frente a CPU',
          texto: `El mismo experimento corrido ${verifGPU.pasos} pasos en la GPU (shaders) y en la versión de referencia en JavaScript (la que se prueba con Node). Diferencia máxima de Ez en las ${nx * ny} celdas:`,
          resultado: `\\max|E_z^{GPU}-E_z^{CPU}|=${tex(verifGPU.dif, 3)}`,
          verif: { etiqueta: 'Verificación: Ez de la GPU frente a la CPU (misma física, dos implementaciones)', sim: verifGPU.max + verifGPU.dif, teo: verifGPU.max, unidad: '', tolerancia: 0.1, escala: verifGPU.max, escalaNombre: 'max|Ez|' },
        });
      }
      if (ejemploActual === 'rendija' && franjas) {
        bloques.push({
          titulo: 'Doble rendija: separación de las franjas',
          datos: [`d=${franjas.d}\\ \\text{celdas}=4\\lambda`, `L=${franjas.L}\\ \\text{celdas}`],
          formula: 'y_1=L\\tan\\theta_1,\\qquad \\mathrm{sen}\\,\\theta_1=\\lambda/d',
          resultado: `y_1^{teo}=${tex(franjas.yTeo, 3)}\\ \\text{celdas}`,
          verif: { etiqueta: 'Verificación: primer máximo lateral medido en ⟨Ez²⟩ (pantalla a la distancia L) frente a la teoría', sim: franjas.y1, teo: franjas.yTeo, unidad: 'celdas', tolerancia: 6 },
        });
      }
      if (ejemploActual === 'arreglo') {
        const s = (conf.fase / 360) * LAMBDA / (LAMBDA / 2);
        bloques.push({
          titulo: 'Arreglo de 8 antenas: dirección del haz',
          formula: '\\mathrm{sen}\\,\\theta=\\dfrac{\\varphi\\,\\lambda}{2\\pi d},\\quad d=\\lambda/2',
          resultado: Math.abs(s) <= 1 ? `\\theta=${tex((Math.asin(s) * 180) / Math.PI, 3)}^{\\circ}` : '\\text{sin haz principal (}|\\mathrm{sen}\\,\\theta|>1\\text{)}',
        });
      }
      if (ejemploActual === 'refraccion') {
        bloques.push({ titulo: 'Ley de Snell', formula: 'n_1\\,\\mathrm{sen}\\,\\theta_i=n_2\\,\\mathrm{sen}\\,\\theta_t', reemplazo: '\\mathrm{sen}\\,\\theta_t=\\dfrac{1\\cdot\\mathrm{sen}\\,30^{\\circ}}{2}', resultado: '\\theta_t=14{,}48^{\\circ}', texto: 'Mide el ángulo de los frentes de onda dentro del vidrio con la regla (tecla M) o con la vista superior (A). Γ a incidencia normal sería (1 − 2)/(1 + 2) = −1/3 (probado en pruebas/ondas.test.mjs).' });
      }
      cuaderno.mostrar(bloques);
    }

    function barra() {
      hud.barraColor(conf.modo === 0
        ? { titulo: 'Ez (relativo al máximo)', mapa: (t) => mapaDivergente(2 * t - 1), marcas: [-1, -0.5, 0, 0.5, 1].map((v) => ({ t: (v + 1) / 2, texto: fmt(v, 2) })) }
        : { titulo: '⟨Ez²⟩ (relativa)', mapa: (t) => mapaCalor(Math.sqrt(t)), marcas: [0, 0.25, 0.5, 0.75, 1].map((v) => ({ t: v, texto: fmt(v, 2) })) });
    }
    barra();

    // escala automática del color: percentil 99 de |Ez| en el interior (se mide cada segundo)
    let tEscala = 0, tVerif = 0, tFranjas = 0;
    function autoEscala() {
      let ez;
      if (gpu) ez = gpu.leerEz(); else { ez = new Float32Array(nx * ny); for (let k = 0; k < ez.length; k++) ez[k] = cpu.Ezx[k] + cpu.Ezy[k]; }
      const vals = [];
      for (let j = 25; j < ny - 25; j += 3) for (let i = 25; i < nx - 25; i += 3) vals.push(Math.abs(ez[j * nx + i]));
      vals.sort((a, b) => a - b);
      const p = vals[Math.floor(vals.length * 0.99)] || 0.05;
      mat.uniforms.uEscala.value = mat.uniforms.uEscala.value * 0.6 + Math.max(p, 1e-4) * 0.4;
      if (gpu) {
        const I = gpu.leerIntensidad(); const iv = [];
        for (let j = 25; j < ny - 25; j += 3) for (let i = 25; i < nx - 25; i += 3) iv.push(I[j * nx + i]);
        iv.sort((a, b) => a - b);
        mat.uniforms.uEscalaI.value = Math.max(iv[Math.floor(iv.length * 0.99)] || 1e-6, 1e-8);
      }
    }

    abrirEjemplo('puntual');

    const tutorial = [
      {
        titulo: 'Laboratorio de ondas: Maxwell en el tiempo',
        texto: 'Aquí las ecuaciones de Maxwell se resuelven paso a paso en el tiempo (método FDTD de Yee) en la tarjeta gráfica. La superficie muestra $E_z$: rojo positivo, azul negativo. Avanza con <kbd>N</kbd>.',
        camara: [[0, -34, 30], [0, 2, 0]], alEntrar: () => abrirEjemplo('puntual'),
      },
      {
        titulo: '1 · Doble rendija',
        texto: 'Una onda plana atraviesa dos rendijas: detrás aparecen franjas de interferencia. En «Vista → Intensidad promedio» se ven las franjas; el cuaderno las mide y las compara con $\\mathrm{sen}\\,\\theta=\\lambda/d$.',
        camara: [[0, -30, 34], [4, 2, 0]], alEntrar: () => abrirEjemplo('rendija'),
      },
      {
        titulo: '2 · Pinta tu propio experimento',
        texto: 'Con la barra del visor eliges una herramienta: <b>Fuente</b> (clic), <b>Conductor</b>, <b>Dieléctrico</b> o <b>Absorbente</b> (arrastra para pintar) y <b>Sonda</b>. «Mover vista» vuelve a girar la cámara.',
        camara: [[0, -6, 46], [0, 0, 0]], alEntrar: () => abrirEjemplo('jaula'),
      },
      {
        titulo: '3 · Antenas que dirigen el haz',
        texto: 'Ocho fuentes con un desfase entre vecinas forman un haz que gira: mueve «Desfase entre fuentes vecinas». Cada experimento se comprueba contra la versión en CPU (cuaderno).',
        camara: [[0, -34, 30], [0, 2, 0]], alEntrar: () => abrirEjemplo('arreglo'),
      },
    ];
    try {
      if (!localStorage.getItem('emlab3d.tutorial.ondas')) {
        localStorage.setItem('emlab3d.tutorial.ondas', '1');
        setTimeout(() => { if (app.definicion?.id === 'ondas2d' && !app.guia) app.iniciarGuia(); }, 1200);
      }
    } catch { /* sin almacenamiento */ }

    return {
      pasos: tutorial,
      solver: { cpu, gpu, compararGPU, medirFranjas },
      actualizar(dt) {
        if (!dt) return;
        for (let n = 0; n < conf.pasosPorCuadro; n++) {
          if (gpu) gpu.paso(FDTD2D.valorFuente); else cpu.paso();
        }
        if (gpu) { mat.uniforms.uCampo.value = gpu.texCampo; mat.uniforms.uIntensidad.value = gpu.texIntensidad; }
        else {
          for (let k = 0; k < nx * ny; k++) { datosCPU[k * 4] = cpu.Ezx[k] + cpu.Ezy[k]; datosCPU[k * 4 + 1] = 0; }
          texCPU.needsUpdate = true;
        }
        tEscala += dt; tVerif += dt; tFranjas += dt;
        if (tEscala > 0.5) {
          tEscala = 0; autoEscala();
          // sonda: se lee el valor en su celda (una lectura cada medio segundo con la GPU)
          const ez = gpu ? gpu.leerEz() : null;
          const v = gpu ? ez[sonda[1] * nx + sonda[0]] : cpu.Ez(...sonda);
          const t = ((gpu ? gpu.t : cpu.t) * celda()) / C0 * 1e9;
          serieSonda.push([t, v]);
          if (serieSonda.length > 300) serieSonda.shift();
          gSonda.serie('Ez', serieSonda, { color: '#fbbf24' });
        }
        if (ejemploActual === 'rendija' && tFranjas > 3) { tFranjas = 0; medirFranjas(); }
        hud.tiempo(`t = ${fmtSI(((gpu ? gpu.t : cpu.t) * celda()) / C0, 's', 3)}   ·   ${fmt(conf.pasosPorCuadro, 2)} pasos por cuadro   ·   ${usaGPU ? 'GPU' : 'CPU'}`);
        void tVerif;
      },
      destruir() {
        lienzo.removeEventListener('pointerdown', alBajar, true);
        lienzo.removeEventListener('pointermove', alMover);
        lienzo.removeEventListener('pointerup', alSubir);
        app.controles.enabled = true; lienzo.style.cursor = '';
        barraH.remove();
        gpu?.dispose(); texCPU?.dispose(); texMatCPU.dispose();
      },
    };
  },
};
