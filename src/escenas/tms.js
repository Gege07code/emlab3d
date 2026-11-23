// Escena · Estimulación magnética transcraneal (EMT/TMS): bioelectromagnetismo y magnetoterapia.
// Un pulso de corriente de varios kA en una bobina sobre la cabeza produce un campo B de ~1 T que
// cambia en microsegundos; por la ley de Faraday induce en la corteza un campo E ≈ 100 V/m,
// suficiente para despolarizar neuronas.  E = −∂A/∂t, con A calculado por Biot–Savart.

import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { crearConductor, unirConductores, campoB, potencialA } from '../fisica/magnetostatica.js';
import { MU0 } from '../fisica/constantes.js';
import { trazarLinea } from '../fisica/integradores.js';
import { LineasCampo, materialPuntos } from '../visual/campos.js';
import { crearTubo, materiales, crearEtiqueta, crearHalo } from '../visual/objetos.js';
import { mapaCalor, escalaLog } from '../visual/colores.js';
import { marcasLineal } from '../nucleo/barracolor.js';
import { rampaB } from './comun.js';
import { SerieTiempo } from '../nucleo/grafica.js';
import { tex, texSI, fmt, fmtSI } from '../nucleo/formato.js';
import { tema } from '../nucleo/tema.js';

const CM = 0.01;
const R_CABEZA = 9.2;   // cuero cabelludo [cm]
const R_CORTEZA = 7.6;  // superficie de la corteza [cm]
const ESC_CABEZA = new THREE.Vector3(1, 1.14, 1); // forma ligeramente alargada (frente–nuca)

/** Ruido suave con ondas planas aleatorias (simula las circunvoluciones). */
function crearRuido(semilla = 7) {
  let s = semilla;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const ondas = [...Array(14)].map(() => {
    const t = rnd() * Math.PI * 2, u = rnd() * 2 - 1, k = 1.1 + rnd() * 1.1;
    const r = Math.sqrt(1 - u * u);
    return [r * Math.cos(t) * k, r * Math.sin(t) * k, u * k, rnd() * 6.28];
  });
  return (x, y, z) => {
    let v = 0;
    for (const [a, b, c, f] of ondas) v += Math.sin(a * x + b * y + c * z + f);
    return v / ondas.length;
  };
}

const PRESETS = {
  motora: { texto: 'Corteza motora (mano derecha)', th: 30, ph: 160, psi: 45 },
  prefrontal: { texto: 'Prefrontal izq. (depresión)', th: 48, ph: 120, psi: 0 },
  vertex: { texto: 'Vértex (centro)', th: 0, ph: 90, psi: 0 },
};

export default {
  id: 'tms',
  grupo: 'bio',
  corto: 'Estimulación magnética',
  subtitulo: 'TMS · magnetoterapia',
  titulo: 'Estimulación magnética transcraneal (TMS)',
  tema: 'Temas 8–9 · Bioelectromagnetismo y magnetoterapia',
  resumen: 'Una bobina sobre la cabeza induce corrientes en el cerebro por la ley de Faraday. Mapa del campo E en la corteza, bobina circular vs en ocho y zona estimulada.',

  crear(ctx) {
    const { raiz, panel, hud } = ctx;
    ctx.unidad('cm', 0.01);
    ctx.rejilla({ paso: 1, radio: 16, z: -11 });
    ctx.enfocar([-17, -25, 23], [0, 0, 2.5]);
    hud.leyenda([
      { color: '#fbbf24', texto: '|E| inducido en la corteza' }, { color: '#c87533', texto: 'Bobina' },
      { color: '#38bdf8', texto: 'Campo B', linea: true }, { color: '#ffffff', texto: 'Neuronas estimuladas' },
    ]);
    // barra de colores de la corteza: misma regla que colorear() (lineal hasta 300 V/m sobre el tono base)
    const baseCorteza = [0.2, 0.15, 0.17];
    hud.barraColor({
      titulo: '|E| inducido (pico)',
      mapa: (t) => { const cc = mapaCalor(0.08 + 0.92 * t), m = Math.min(1, t * 1.4); return baseCorteza.map((b, i) => b * (1 - m) + cc[i] * m); },
      marcas: marcasLineal(0, 300, 'V/m', 4),
    });
    const c = { tipo: 'ocho', I0: 5, f: 3.2, th: 30, ph: 160, psi: 45, Eth: 100, N: 10, lineas: true }; // kA, kHz, grados, V/m
    const est = { t: 0, disparo: false };
    const sI = new SerieTiempo(800), sE = new SerieTiempo(800);

    // ── Cabeza y corteza ──
    const cabeza = new THREE.Mesh(new THREE.SphereGeometry(R_CABEZA, 64, 48),
      new THREE.MeshPhysicalMaterial({ color: 0xe8c4a8, transparent: true, opacity: 0.13, roughness: 0.5, depthWrite: false, side: THREE.DoubleSide }));
    cabeza.scale.copy(ESC_CABEZA);
    const ruido = crearRuido();
    let geoC = new THREE.IcosahedronGeometry(1, 44);
    geoC.deleteAttribute('normal'); geoC.deleteAttribute('uv');
    geoC = mergeVertices(geoC);
    const pc = geoC.attributes.position;
    const normalesR = new Float32Array(pc.count * 3);
    for (let i = 0; i < pc.count; i++) {
      const x = pc.getX(i), y = pc.getY(i), z = pc.getZ(i);
      const n = Math.hypot(x, y, z);
      const ux = x / n, uy = y / n, uz = z / n;
      normalesR.set([ux, uy, uz], i * 3);
      // circunvoluciones: crestas suaves (giros) separadas por surcos estrechos
      const nr = ruido(ux * 9, uy * 9, uz * 9) * 3.2;
      const surco = Math.exp(-nr * nr * 6);
      let r = R_CORTEZA * (1 - 0.045 * surco);
      r -= 0.55 * Math.exp(-(((ux * R_CORTEZA) / 0.45) ** 2)) * (uz > -0.2 ? 1 : 0); // cisura longitudinal
      if (uz < -0.55) r *= 0.94 + 0.06 * (1 + uz) / 0.45; // base aplanada
      pc.setXYZ(i, ux * r * ESC_CABEZA.x * 0.98, uy * r * ESC_CABEZA.y * 0.98, uz * r * ESC_CABEZA.z * 0.92);
    }
    geoC.computeVertexNormals();
    geoC.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pc.count * 3), 3));
    const corteza = new THREE.Mesh(geoC, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0, emissive: 0xffffff, emissiveIntensity: 0, envMapIntensity: 0.3 }));
    // el brillo del mapa se controla con los colores de vértice (emisivo con mapa)
    corteza.material.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance = vColor.rgb * 0.55;');
    };
    raiz.add(cabeza, corteza);
    const Evert = new Float32Array(pc.count);

    // neuronas estimuladas (destellos)
    const NN = 500;
    const geoN = new THREE.BufferGeometry();
    geoN.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NN * 3), 3));
    geoN.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NN * 3), 3));
    geoN.setAttribute('tam', new THREE.BufferAttribute(new Float32Array(NN).fill(1.3), 1));
    const neuronas = new THREE.Points(geoN, materialPuntos(260));
    neuronas.frustumCulled = false;
    raiz.add(neuronas);
    let activas = [];

    // bobina
    const grupoBob = new THREE.Group();
    const carcasa = new THREE.Group();
    raiz.add(grupoBob, carcasa);
    const lineasB = new LineasCampo({ ancho: 1.5, puntas: true, opacidad: 0.7 });
    raiz.add(lineasB);
    const marcaObj = crearHalo(0x5eead4, 1.6, 0.9);
    const etObj = crearEtiqueta('objetivo', 'tenue');
    raiz.add(marcaObj, etObj);
    let cond = null, base = null;

    // ── Panel ──
    const sB = panel.seccion('Bobina y pulso');
    sB.selector({ etiqueta: 'Tipo de bobina', opciones: [{ valor: 'ocho', texto: 'En ocho (focal)' }, { valor: 'circular', texto: 'Circular' }], valor: c.tipo, alCambiar: (v) => { c.tipo = v; construir(); } });
    sB.selector({ etiqueta: 'Zona del cerebro', desplegable: true, opciones: Object.entries(PRESETS).map(([valor, p]) => ({ valor, texto: p.texto })), valor: 'motora',
      alCambiar: (v) => { const p = PRESETS[v]; sTh.fijar(p.th, false); sPh.fijar(p.ph, false); sPsi.fijar(p.psi, false); Object.assign(c, { th: p.th, ph: p.ph, psi: p.psi }); construir(); } });
    const sTh = sB.deslizador({ etiqueta: 'Ángulo desde el vértice θ', min: 0, max: 80, paso: 1, valor: c.th, unidad: '°', alCambiar: (v) => { c.th = v; construir(); } });
    const sPh = sB.deslizador({ etiqueta: 'Azimut φ', min: 0, max: 360, paso: 1, valor: c.ph, unidad: '°', alCambiar: (v) => { c.ph = v; construir(); } });
    const sPsi = sB.deslizador({ etiqueta: 'Giro de la bobina ψ', min: 0, max: 180, paso: 1, valor: c.psi, unidad: '°', alCambiar: (v) => { c.psi = v; construir(); } });
    sB.deslizador({ etiqueta: 'Corriente pico I₀', min: 1, max: 8, paso: 0.1, valor: c.I0, unidad: 'kA', alCambiar: (v) => { c.I0 = v; colorear(); } });
    sB.deslizador({ etiqueta: 'Frecuencia del pulso', min: 1, max: 10, paso: 0.1, valor: c.f, unidad: 'kHz', alCambiar: (v) => { c.f = v; colorear(); } });
    sB.deslizador({ etiqueta: 'Umbral neuronal E_umbral', min: 50, max: 200, paso: 1, valor: c.Eth, unidad: 'V/m', alCambiar: (v) => { c.Eth = v; colorear(); } });
    sB.interruptor({ etiqueta: 'Líneas de campo B', valor: true, alCambiar: (v) => { c.lineas = v; lineasB.visible = v; } });
    sB.botones([{ texto: 'Disparar pulso', tipo: 'prim', alHacerClic: () => { est.t = 0; est.disparo = true; sI.limpiar(); sE.limpiar(); } }]);
    const lec = sB.lecturas([
      { id: 'B', etiqueta: 'B en el centro de un ala (pico)', unidad: 'T' },
      { id: 'dI', etiqueta: 'dI/dt máximo', unidad: 'A/s' },
      { id: 'Eo', etiqueta: 'E en el objetivo (pico)', unidad: 'V/m' },
      { id: 'Em', etiqueta: 'E máximo en la corteza', unidad: 'V/m' },
      { id: 'A', etiqueta: 'Área sobre el umbral', unidad: 'cm²', si: false, cifras: 3 },
    ]);
    const g = panel.seccion('Pulso').grafica({ alto: 140, ejeX: { etiqueta: 't [µs]' }, ejeY: { etiqueta: 'E objetivo', unidad: 'V/m' }, simetricaY: true });
    const cuaderno = panel.seccion('Cálculo (cuaderno)').cuaderno();
    panel.seccion('Modelo y aplicaciones', { abierta: false }).nota('Modelo de primer orden: campo primario $\\vec E=-\\partial\\vec A/\\partial t$ en una cabeza esférica; se desprecia la carga que se acumula en las interfaces de tejido. La TMS está aprobada para depresión resistente (corteza prefrontal izquierda) y se usa para mapear la corteza motora. En <b>magnetoterapia</b> de baja frecuencia los campos son de milliteslas, unas mil veces menores, y no llegan a estimular neuronas.', 'caja');

    // ── Física de la bobina ──
    function marcoBobina() {
      const th = THREE.MathUtils.degToRad(c.th), ph = THREE.MathUtils.degToRad(c.ph), psi = THREE.MathUtils.degToRad(c.psi);
      const n = new THREE.Vector3(Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th));
      // punto de la superficie de la cabeza en esa dirección (cabeza elipsoidal)
      const dirE = n.clone().divide(ESC_CABEZA).normalize();
      const rr = 1 / Math.sqrt((dirE.x / ESC_CABEZA.x) ** 2 + (dirE.y / ESC_CABEZA.y) ** 2 + (dirE.z / ESC_CABEZA.z) ** 2);
      void rr;
      const k = 1 / Math.sqrt((n.x / ESC_CABEZA.x) ** 2 + (n.y / ESC_CABEZA.y) ** 2 + (n.z / ESC_CABEZA.z) ** 2);
      const sup = n.clone().multiplyScalar(R_CABEZA * k);
      // plano de los devanados: la cara inferior de la carcasa (espesor 1,1 cm) apoya en el cuero cabelludo
      const centro = sup.clone().addScaledVector(n, 0.6);
      const ref = Math.abs(n.z) < 0.95 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
      const u0 = new THREE.Vector3().crossVectors(ref, n).normalize();
      const v0 = new THREE.Vector3().crossVectors(n, u0).normalize();
      const u = u0.clone().multiplyScalar(Math.cos(psi)).addScaledVector(v0, Math.sin(psi));
      const v = new THREE.Vector3().crossVectors(n, u);
      return { n, centro, u, v, sup };
    }

    function construir() {
      base = marcoBobina();
      const { centro, u, v, n } = base;
      for (const o of [...grupoBob.children, ...carcasa.children]) { o.traverse((h) => h.geometry?.dispose()); o.parent.remove(o); }
      const lazos = c.tipo === 'ocho' ? [{ d: 3.7, R: 3.5, s: 1 }, { d: -3.7, R: 3.5, s: -1 }] : [{ d: 0, R: 4.5, s: 1 }];
      const partes = [];
      const matCobre = materiales.cobre();
      for (const L of lazos) {
        const ptsCm = [], ptsM = [];
        const nseg = 64;
        for (let k = 0; k < nseg; k++) {
          const a = (2 * Math.PI * k) / nseg * L.s;
          const p = centro.clone().addScaledVector(u, L.d + L.R * Math.cos(a)).addScaledVector(v, L.R * Math.sin(a));
          ptsCm.push(p.x, p.y, p.z); ptsM.push(p.x * CM, p.y * CM, p.z * CM);
        }
        partes.push(crearConductor(new Float64Array(ptsM), c.N, true)); // N vueltas: corriente efectiva N·I por amperio
        grupoBob.add(crearTubo([...ptsCm, ptsCm[0], ptsCm[1], ptsCm[2]], 0.35, matCobre, { segmentos: 200 }));
      }
      // carcasa plástica de la bobina: un disco por cada ala (en ocho, dos discos unidos, como las
      // bobinas reales), translúcida y con contorno, para que se lea como la caja que envuelve el cobre
      const matCarcasa = new THREE.MeshStandardMaterial({ color: tema.claro ? 0xe2e8f0 : 0x334155, transparent: true, opacity: tema.claro ? 0.45 : 0.3, roughness: 0.5, depthWrite: false });
      const matContorno = new THREE.LineBasicMaterial({ color: tema.claro ? 0x64748b : 0x94a3b8, transparent: true, opacity: 0.8 });
      const giro = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(u, v, n));
      for (const L of lazos) {
        const geo = new THREE.CylinderGeometry(L.R + 1, L.R + 1, 1.1, 64).rotateX(Math.PI / 2);
        const disco = new THREE.Mesh(geo, matCarcasa);
        disco.position.copy(centro).addScaledVector(u, L.d);
        disco.quaternion.copy(giro);
        const contorno = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), matContorno);
        disco.add(contorno);
        carcasa.add(disco);
      }
      cond = unirConductores(partes);
      // punto objetivo: proyección radial sobre la corteza
      const objetivo = base.n.clone().multiplyScalar(R_CORTEZA * 0.98).multiply(new THREE.Vector3(ESC_CABEZA.x, ESC_CABEZA.y, ESC_CABEZA.z * 0.94));
      base.objetivo = objetivo;
      marcaObj.position.copy(objetivo);
      etObj.position.copy(objetivo).addScaledVector(base.n, 0.6);
      calcularCampo();
      trazarB();
      colorear();
    }

    const Atmp = [0, 0, 0];
    /** |E_tangencial| por unidad de dI/dt en cada vértice de la corteza [V/m por A/s]. */
    function calcularCampo() {
      for (let i = 0; i < pc.count; i++) {
        potencialA(cond, pc.getX(i) * CM, pc.getY(i) * CM, pc.getZ(i) * CM, Atmp);
        const nx = normalesR[i * 3], ny = normalesR[i * 3 + 1], nz = normalesR[i * 3 + 2];
        const an = Atmp[0] * nx + Atmp[1] * ny + Atmp[2] * nz;
        Evert[i] = Math.hypot(Atmp[0] - an * nx, Atmp[1] - an * ny, Atmp[2] - an * nz);
      }
    }

    function trazarB() {
      const { centro, u, v, n } = base;
      const campo = (x, y, z, o) => campoB(cond, x * CM, y * CM, z * CM, o);
      const lista = [];
      const sem = c.tipo === 'ocho' ? [[0, 0], [0, 1.2], [0, -1.2], [3.7, 0], [-3.7, 0], [3.7, 1.8], [-3.7, -1.8]] : [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5], [2.8, 0], [-2.8, 0]];
      for (const [a, b] of sem) {
        const p0 = centro.clone().addScaledVector(u, a).addScaledVector(v, b).addScaledVector(n, 0);
        const opT = { paso: 0.15, maxPasos: 500, limite: 22, cerrar: 0.3 };
        const ida = trazarLinea(campo, [p0.x, p0.y, p0.z], 1, opT);
        const vuelta = ida.motivo === 'cerrada' ? null : trazarLinea(campo, [p0.x, p0.y, p0.z], -1, opT);
        if (!vuelta) { lista.push(ida); continue; }
        const inv = []; for (let i = vuelta.puntos.length / 3 - 1; i >= 0; i--) inv.push(vuelta.puntos[i * 3], vuelta.puntos[i * 3 + 1], vuelta.puntos[i * 3 + 2]);
        lista.push({ puntos: inv.concat(ida.puntos.slice(3)), magnitudes: vuelta.magnitudes.slice().reverse().concat(ida.magnitudes) });
      }
      lineasB.fijar(lista, (m) => rampaB(escalaLog(m, 2e-5, 2e-3)), { cada: 3, tamPunta: 1.4 });
    }

    const w = () => 2 * Math.PI * c.f * 1e3;
    const tau = () => 1.6 / (c.f * 1e3);                 // amortiguamiento del pulso
    const Ipulso = (t) => c.I0 * 1e3 * Math.sin(w() * t) * Math.exp(-t / tau());
    const dIpulso = (t) => c.I0 * 1e3 * Math.exp(-t / tau()) * (w() * Math.cos(w() * t) - Math.sin(w() * t) / tau());
    const dImax = () => c.I0 * 1e3 * w();

    let Emax = 0, areaUmbral = 0, Eobj = 0;
    function colorear(factor = 1) {
      const col = geoC.attributes.color.array;
      const k = dImax();
      Emax = 0; areaUmbral = 0;
      for (let i = 0; i < pc.count; i++) Emax = Math.max(Emax, Evert[i] * k);
      // área sobre el umbral (cada vértice representa ≈ 4πR²/Nvértices)
      const dA = (4 * Math.PI * R_CORTEZA ** 2 * 1.1) / pc.count;
      activas = [];
      for (let i = 0; i < pc.count; i++) {
        const E = Evert[i] * k;
        if (E >= c.Eth) { areaUmbral += dA; activas.push(i); }
        const tt = Math.min(1, E / 300) * factor;
        let cc = mapaCalor(0.08 + 0.92 * tt);
        if (E >= c.Eth && factor > 0.2) cc = [Math.min(1, cc[0] + 0.2), Math.min(1, cc[1] + 0.2), Math.min(1, cc[2] + 0.25)];
        // base gris rosada de la corteza
        const b = baseCorteza;
        const m = Math.min(1, tt * 1.4);
        col[i * 3] = b[0] * (1 - m) + cc[0] * m; col[i * 3 + 1] = b[1] * (1 - m) + cc[1] * m; col[i * 3 + 2] = b[2] * (1 - m) + cc[2] * m;
      }
      geoC.attributes.color.needsUpdate = true;
      potencialA(cond, base.objetivo.x * CM, base.objetivo.y * CM, base.objetivo.z * CM, Atmp);
      const nn = base.n;
      const an = Atmp[0] * nn.x + Atmp[1] * nn.y + Atmp[2] * nn.z;
      Eobj = Math.hypot(Atmp[0] - an * nn.x, Atmp[1] - an * nn.y, Atmp[2] - an * nn.z) * k;
      const Bc = [0, 0, 0];
      const pB = c.tipo === 'ocho' ? base.centro.clone().addScaledVector(base.u, 3.7) : base.centro;
      campoB(cond, pB.x * CM, pB.y * CM, pB.z * CM, Bc);
      lec.fijar('B', Math.hypot(...Bc) * c.I0 * 1e3);
      lec.fijar('dI', k); lec.fijar('Eo', Eobj, Eobj >= c.Eth ? 'ok' : 'alerta'); lec.fijar('Em', Emax);
      lec.fijar('A', areaUmbral);
      escribirCuaderno(Bc);
    }

    function escribirCuaderno(Bc) {
      // Verificación de la ley de Faraday en un lazo pequeño (radio 1 cm) tangente a la corteza en el objetivo:
      // ∮E·dl con E = −(dI/dt)·A  vs  −d/dt ∫B·dA con B por Biot–Savart
      const { n, u, v } = base, o = base.objetivo, rl = 1;
      const k = dImax();
      let circ = 0;
      const nl = 120;
      const A0 = [0, 0, 0];
      for (let i = 0; i < nl; i++) {
        const a = (2 * Math.PI * (i + 0.5)) / nl;
        const p = o.clone().addScaledVector(u, rl * Math.cos(a)).addScaledVector(v, rl * Math.sin(a));
        potencialA(cond, p.x * CM, p.y * CM, p.z * CM, A0);
        const dl = u.clone().multiplyScalar(-Math.sin(a)).addScaledVector(v, Math.cos(a)).multiplyScalar(((2 * Math.PI) / nl) * rl * CM);
        circ += -(A0[0] * dl.x + A0[1] * dl.y + A0[2] * dl.z) * k;
      }
      let flujo = 0;
      const nr = 40, nt = 48, B0 = [0, 0, 0];
      for (let i = 0; i < nr; i++) {
        const r = ((i + 0.5) * rl) / nr;
        for (let j = 0; j < nt; j++) {
          const a = (2 * Math.PI * j) / nt;
          const p = o.clone().addScaledVector(u, r * Math.cos(a)).addScaledVector(v, r * Math.sin(a));
          campoB(cond, p.x * CM, p.y * CM, p.z * CM, B0);
          flujo += (B0[0] * n.x + B0[1] * n.y + B0[2] * n.z) * r * (rl / nr) * ((2 * Math.PI) / nt) * CM * CM;
        }
      }
      const femFaraday = -flujo * k;
      cuaderno.mostrar([
        {
          titulo: 'Ley de Faraday en el tejido',
          formula: '\\nabla\\times\\vec E=-\\frac{\\partial\\vec B}{\\partial t}\\;\\Rightarrow\\;\\vec E=-\\frac{\\partial\\vec A}{\\partial t}=-\\frac{dI}{dt}\\,\\frac{\\mu_0N}{4\\pi}\\oint\\frac{d\\vec l^{\\,\\prime}}{|\\vec r-\\vec r^{\\,\\prime}|}',
          datos: [`N=${c.N}`, `I_0=${tex(c.I0 * 1e3, 3)}\\,\\mathrm{A}`, `f=${tex(c.f * 1e3, 3)}\\,\\mathrm{Hz}`],
          reemplazo: `\\left(\\frac{dI}{dt}\\right)_{max}=I_0\\,\\omega=(${tex(c.I0 * 1e3, 3)})(2\\pi\\cdot${tex(c.f * 1e3, 3)})=${tex(k, 3)}\\,\\mathrm{A/s}`,
          resultado: `E_{objetivo}=${tex(Eobj, 4)}\\,\\mathrm{V/m}\\quad (${Eobj >= c.Eth ? '\\ge' : '<'}\\ E_{umbral})`,
        },
        {
          titulo: 'Comprobación: ∮E·dl = −dΦ/dt en un lazo de 1 cm sobre la corteza',
          texto: 'La circulación usa $\\vec E=-\\dot I\\,\\vec A$; el flujo usa $\\vec B$ de Biot–Savart integrado sobre el disco. Son cálculos independientes que deben coincidir.',
          resultado: `\\oint\\vec E\\cdot d\\vec l=${texSI(circ, 'V', 4)}`,
          verif: { etiqueta: 'Verificación: ley de Faraday (Stokes) en el tejido', sim: circ, teo: femFaraday, unidad: 'V', tolerancia: 1 },
        },
        {
          titulo: 'Campo en la bobina',
          resultado: `B_{centro}=${texSI(Math.hypot(...Bc) * c.I0 * 1e3, 'T', 3)}`,
          texto: 'Del orden de 1 T, comparable al imán de un resonador, pero solo durante unos cientos de microsegundos.',
        },
      ]);
    }

    construir();
    let tDest = 0;
    return {
      actualizar(dt) {
        const T = (1 / (c.f * 1e3)) * 1.25;
        if (est.disparo && dt > 0) {
          est.t += dt * (T / 2.4); // el pulso (≈ 0,3 ms) se muestra en 2,4 s
          const f = Math.abs(dIpulso(est.t)) / dImax();
          colorear(f);
          sI.agregar(est.t * 1e6, Eobj * dIpulso(est.t) / dImax() * -1);
          g.serie('E en el objetivo', sI.datos, { color: '#fde68a' });
          g.lineaY(c.Eth, '#5eead4', 'umbral');
          lineasB.children[0].material.opacity = 0.25 + 0.75 * Math.abs(Ipulso(est.t)) / (c.I0 * 1e3);
          if (est.t > T) { est.disparo = false; colorear(1); }
          hud.tiempo(`t = ${fmt(est.t * 1e6, 3)} µs   ·   cámara superlenta (×${fmt(2.4 / T, 2)})`);
          // destellos de neuronas cuando |E| supera el umbral
          tDest += dt;
          const pos = geoN.attributes.position.array, col = geoN.attributes.color.array;
          for (let k = 0; k < NN; k++) {
            if (activas.length && f > 0.6 && Math.random() < 0.3) {
              const i = activas[(Math.random() * activas.length) | 0];
              pos.set([pc.getX(i) * 1.01, pc.getY(i) * 1.01, pc.getZ(i) * 1.01], k * 3);
              const b = 0.6 + 0.4 * Math.random();
              col.set([b, b, b], k * 3);
            } else { col[k * 3] *= 0.85; col[k * 3 + 1] *= 0.85; col[k * 3 + 2] *= 0.85; }
          }
          geoN.attributes.position.needsUpdate = true; geoN.attributes.color.needsUpdate = true;
        } else if (!est.disparo) {
          hud.tiempo('Mapa de |E| inducido en el pico del pulso · pulsa «Disparar pulso»');
        }
        marcaObj.material.opacity = 0.5 + 0.4 * Math.sin(performance.now() / 300);
      },
    };
  },
};
