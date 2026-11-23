// Página de inicio (versión 4.3): la escena ocupa toda la pantalla y se puede tocar ahí mismo.
// Cuatro casos que se turnan cada pocos segundos (o con los botones de la portada):
//   · dipolo: se arrastran las cargas y las líneas de E se vuelven a integrar (RK4) en vivo;
//   · imán con brújulas: se arrastra el imán y cada aguja se alinea con B (Biot–Savart);
//   · espira con corriente: se arrastra la espira; las brújulas responden igual;
//   · onda plana: E y B perpendiculares que avanzan a lo largo de x.
// Al entrar a cada caso, las líneas se dibujan solas desde las fuentes (3,5 s la primera vez);
// un clic salta la animación. La portada (HTML) habla con la escena por eventos del documento:
//   'portada:caso' (detail: id) → cambiar de caso;  la escena avisa con 'portada:estado'.

import * as THREE from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { campoE } from '../fisica/electrostatica.js';
import { trazarLinea, puntosFibonacci } from '../fisica/integradores.js';
import { crearConductor, unirConductores, campoB } from '../fisica/magnetostatica.js';
import { MU0 } from '../fisica/constantes.js';
import { nuevoMaterialLinea, FlujoParticulas, geometriaFlecha } from '../visual/campos.js';
import { CargaVisual, crearTubo } from '../visual/objetos.js';
import { escalaLog } from '../visual/colores.js';
import { colorNum } from '../nucleo/tema.js';
import { rampaE, rampaB } from './comun.js';

const CM = 0.01;
export const CASOS = [
  { id: 'dipolo', nombre: 'Dipolo', nota: 'Arrastra las cargas: las líneas de E se recalculan al instante.' },
  { id: 'iman', nombre: 'Imán y brújulas', nota: 'Arrastra el imán: cada brújula se alinea con el campo B que siente.' },
  { id: 'espira', nombre: 'Espira con corriente', nota: 'Arrastra la espira: B se calcula con Biot–Savart en cada brújula.' },
  { id: 'onda', nombre: 'Onda plana', nota: 'E ⊥ B, en fase, avanzando en x (B dibujado como c·B, cámara lenta).' },
];
const DURACION = 13;        // segundos que dura cada caso si nadie lo toca
const INTRO_1 = 3.5, INTRO = 1.6;

/** Líneas gruesas que crecen desde su origen: los tramos se ordenan por fracción de longitud. */
class LineasQueCrecen extends LineSegments2 {
  constructor(ancho = 2) {
    super(new LineSegmentsGeometry(), nuevoMaterialLinea({ linewidth: ancho, vertexColors: true, transparent: true, opacity: 0.95, worldUnits: false }));
    this.frustumCulled = false;
    this.claves = new Float32Array(0);
  }
  fijar(lineas, colorFn) {
    const tramos = [];
    for (const l of lineas) {
      const p = l.puntos, m = l.magnitudes, n = p.length / 3;
      for (let i = 0; i < n - 1; i++) tramos.push([i / (n - 1), i, p, m]);
    }
    tramos.sort((a, b) => a[0] - b[0]);
    const pos = new Float32Array(Math.max(1, tramos.length) * 6), col = new Float32Array(pos.length);
    this.claves = new Float32Array(tramos.length);
    tramos.forEach(([f, i, p, m], k) => {
      pos.set([p[i * 3], p[i * 3 + 1], p[i * 3 + 2], p[i * 3 + 3], p[i * 3 + 4], p[i * 3 + 5]], k * 6);
      const c0 = colorFn(m[i] ?? m[m.length - 1]), c1 = colorFn(m[i + 1] ?? m[m.length - 1]);
      col.set([...c0, ...c1], k * 6);
      this.claves[k] = f;
    });
    this.geometry.dispose();
    this.geometry = new LineSegmentsGeometry();
    this.geometry.setPositions(pos);
    this.geometry.setColors(col);
    this.mostrar(1);
  }
  /** f ∈ [0, 1]: fracción de cada línea que se ve. */
  mostrar(f) {
    let lo = 0, hi = this.claves.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (this.claves[m] <= f) lo = m + 1; else hi = m; }
    this.geometry.instanceCount = lo;
  }
  dispose() { this.geometry.dispose(); this.material.dispose(); }
}

/** Brújula: aguja roja (norte) y gris que gira con amortiguamiento hasta alinearse con B en su plano. */
function crearBrujula(largo, plano) {
  const g = new THREE.Group();
  const matN = new THREE.MeshStandardMaterial({ color: colorNum(0xdc2626), roughness: 0.4 });
  const matS = new THREE.MeshStandardMaterial({ color: colorNum(0x94a3b8), roughness: 0.4 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(largo * 0.55, largo * 0.55, 0.05, 28),
    new THREE.MeshStandardMaterial({ color: colorNum(0x64748b), roughness: 0.7, transparent: true, opacity: 0.35 }));
  const aguja = new THREE.Group();
  aguja.add(new THREE.Mesh(new THREE.ConeGeometry(largo * 0.12, largo / 2, 10).translate(0, largo / 4, 0), matN));
  aguja.add(new THREE.Mesh(new THREE.ConeGeometry(largo * 0.12, largo / 2, 10).rotateZ(Math.PI).translate(0, -largo / 4, 0), matS));
  // plano 'xy': base horizontal y la aguja gira alrededor de z;  'xz': base vertical (mira a la cámara)
  if (plano === 'xy') base.rotation.x = Math.PI / 2;
  g.add(base, aguja);
  g.userData = { aguja, plano, ang: Math.random() * 6, w: 0 };
  return g;
}
/** Gira la aguja hacia el ángulo de B (oscilador amortiguado: se nota que «busca» el campo). */
function girarBrujula(b, B, dt) {
  const u = b.userData;
  const objetivo = u.plano === 'xy' ? Math.atan2(-B[0], B[1]) : Math.atan2(-B[0], B[2]);
  let d = objetivo - u.ang;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  u.w += (40 * d - 7 * u.w) * dt;
  u.ang += u.w * dt;
  if (u.plano === 'xy') u.aguja.rotation.z = u.ang;
  else { u.aguja.rotation.set(Math.PI / 2, 0, 0); u.aguja.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), -u.ang); }
}

export default {
  id: 'inicio',
  grupo: null,
  corto: 'Inicio', subtitulo: '', titulo: 'Inicio', tema: '', resumen: '',
  crear(ctx) {
    const { raiz } = ctx;
    ctx.rejilla({ visible: false });
    ctx.unidad('', 0);
    const movil = window.matchMedia?.('(max-width: 820px)').matches;
    // en la computadora la escena queda en el centro, entre el título y las tarjetas; en el celular,
    // en la franja de arriba (centrar() aleja la cámara hasta 1,9 veces en un visor angosto)
    if (movil) ctx.enfocar([2, -21, -1], [0, -1, -5]);
    else ctx.enfocar([4, -26, 7.5], [0.5, 0, -1.6]);

    const VISTAS = movil
      ? { iman: [[2, -14, 11], [0, -2, -3.5]] }
      : { iman: [[3, -18, 19], [0.5, -1.2, -2]] };
    const VISTA_BASE = movil ? [[2, -21, -1], [0, -1, -5]] : [[4, -26, 7.5], [0.5, 0, -1.6]];
    let yaHubo = false;
    let caso = null, idCaso = '', tCaso = 0, tIntro = 0, durIntro = INTRO_1, ultimaMano = -99, reloj = 0;
    const grupo = new THREE.Group();
    raiz.add(grupo);

    const avisar = () => document.dispatchEvent(new CustomEvent('portada:estado', {
      detail: { id: idCaso, progreso: Math.min(1, tCaso / DURACION), intro: tIntro < durIntro },
    }));
    const tocar = () => { ultimaMano = reloj; tCaso = 0; };

    // ───────── dipolo ─────────
    function casoDipolo() {
      const g = new THREE.Group();
      const cargas = [{ x: -3.2 * CM, y: 0, z: 0, q: 4e-9 }, { x: 3.2 * CM, y: 0, z: 0, q: -4e-9 }];
      const lineas = new LineasQueCrecen(2);
      const flujo = new FlujoParticulas(1500, { tam: 1.2, escala: 240 });
      g.add(lineas, flujo);
      let sucio = true, arrastrando = false;
      const campo = (x, y, z, out) => campoE(cargas, x * CM, y * CM, z * CM, out);
      const trazar = () => {
        const [p, n] = cargas[0].q > 0 ? cargas : [cargas[1], cargas[0]];
        const l = [];
        for (const d of puntosFibonacci(26)) {
          l.push(trazarLinea(campo, [p.x / CM + 0.45 * d[0], p.y / CM + 0.45 * d[1], 0.45 * d[2]], 1, {
            paso: 0.07, maxPasos: 500, limite: 14,
            detener: (x, y, z) => Math.hypot(x - n.x / CM, y - n.y / CM, z) < 0.4,
          }));
        }
        lineas.fijar(l, (m) => rampaE(escalaLog(m, 2e2, 2e5)));
        if (!arrastrando) flujo.fijarCaminos(l, { densidad: 0.9, colorFn: (t) => rampaE(0.5 + 0.5 * t), vmin: 2e2, vmax: 2e5 });
        flujo.visible = !arrastrando;
        sucio = false;
      };
      for (const c of cargas) {
        const v = new CargaVisual(c.q / 1e-9, 0.45);
        v.position.set(c.x / CM, 0, 0);
        g.add(v);
        ctx.interaccion.agregar(v, {
          plano: 'xy',
          alIniciar: () => { arrastrando = true; tocar(); },
          alArrastrar: (p) => {
            c.x = THREE.MathUtils.clamp(p.x, -9, 9) * CM; c.y = THREE.MathUtils.clamp(p.y, -6, 6) * CM;
            v.position.set(c.x / CM, c.y / CM, 0); sucio = true; tocar();
          },
          alSoltar: () => { arrastrando = false; sucio = true; },
        });
      }
      trazar();
      return {
        g, lineas,
        actualizar(dt, listo) { if (sucio) trazar(); if (listo && !arrastrando) flujo.actualizar(dt, 2.4); flujo.visible = listo && !arrastrando; },
      };
    }

    // ───────── imán con brújulas ─────────
    // Imán cilíndrico a lo largo de x (Br = 1,2 T): corriente superficial equivalente K = Br/μ₀ en
    // 12 espiras de 32 tramos (Biot–Savart exacto por tramos). Las líneas viajan con el imán.
    function conductorIman(R, L, Br) {
      const N = 12, m = 32, I = (Br / MU0) * (L / N), partes = [];
      for (let j = 0; j < N; j++) {
        const x = -L / 2 + (L * (j + 0.5)) / N, pts = [];
        for (let k = 0; k < m; k++) { const t = (2 * Math.PI * k) / m; pts.push(x, R * Math.cos(t), R * Math.sin(t)); }
        partes.push(crearConductor(Float64Array.from(pts), I, true));
      }
      return unirConductores(partes);
    }
    function brujulas(g, posiciones, plano) {
      return posiciones.map(([x, y, z]) => { const b = crearBrujula(1.1, plano); b.position.set(x, y, z); g.add(b); return b; });
    }
    function casoIman() {
      const g = new THREE.Group();
      const R = 0.7, L = 4.4;
      const cond = conductorIman(R * CM, L * CM, 1.2);
      const movil = new THREE.Group();
      const matN = new THREE.MeshStandardMaterial({ color: colorNum(0xdc2626), roughness: 0.45 });
      const matS = new THREE.MeshStandardMaterial({ color: colorNum(0x2563eb), roughness: 0.45 });
      const n = new THREE.Mesh(new THREE.CylinderGeometry(R, R, L / 2, 36).rotateZ(Math.PI / 2).translate(L / 4, 0, 0), matN);
      const s = new THREE.Mesh(new THREE.CylinderGeometry(R, R, L / 2, 36).rotateZ(Math.PI / 2).translate(-L / 4, 0, 0), matS);
      const lineas = new LineasQueCrecen(1.8);
      const flujo = new FlujoParticulas(1200, { tam: 1.1, escala: 240 });
      movil.add(n, s, lineas, flujo);
      g.add(movil);
      const campo = (x, y, z, out) => campoB(cond, x * CM, y * CM, z * CM, out);
      const l = [];
      // semillas en el plano medio, dentro del imán: cada línea sale por N, rodea y vuelve por S
      for (let a = 0; a < 6; a++) for (const r of [0.25, 0.5]) {
        const t = (a / 6) * 2 * Math.PI + r;
        l.push(trazarLinea(campo, [0, r * Math.cos(t), r * Math.sin(t)], 1, { paso: 0.08, maxPasos: 900, limite: 16, cerrar: 0.12 }));
      }
      lineas.fijar(l, (m) => rampaB(escalaLog(m, 2e-4, 0.3)));
      flujo.fijarCaminos(l, { densidad: 0.8, colorFn: (t) => rampaB(0.5 + 0.5 * t), vmin: 2e-4, vmax: 0.3, cerradas: true });
      const pos = [];
      for (let k = 0; k < 12; k++) { const t = (k / 12) * 2 * Math.PI; pos.push([6.2 * Math.cos(t), 4.4 * Math.sin(t), 0]); }
      for (const x of [-9, 9]) pos.push([x, 0, 0]);
      const bs = brujulas(g, pos, 'xy');
      ctx.interaccion.agregar(movil, {
        plano: 'xy', alIniciar: tocar,
        alArrastrar: (p) => { movil.position.set(THREE.MathUtils.clamp(p.x, -9, 9), THREE.MathUtils.clamp(p.y, -6, 6), 0); tocar(); },
      });
      const B = [0, 0, 0];
      return {
        g, lineas,
        actualizar(dt, listo) {
          for (const b of bs) {
            campo(b.position.x - movil.position.x, b.position.y - movil.position.y, b.position.z, B);
            girarBrujula(b, B, Math.min(dt, 1 / 30));
          }
          flujo.visible = listo; if (listo) flujo.actualizar(dt, 2);
        },
      };
    }

    // ───────── espira con corriente ─────────
    function casoEspira() {
      const g = new THREE.Group();
      const R = 3, I = 40;
      const pts = [];
      for (let k = 0; k < 64; k++) { const t = (k / 64) * 2 * Math.PI; pts.push(R * Math.cos(t) * CM, R * Math.sin(t) * CM, 0); }
      const cond = crearConductor(Float64Array.from(pts), I, true);
      const movil = new THREE.Group();
      const anillo = new THREE.Mesh(new THREE.TorusGeometry(R, 0.16, 14, 90), new THREE.MeshStandardMaterial({ color: colorNum(0xb45309), roughness: 0.35, metalness: 0.5 }));
      const lineas = new LineasQueCrecen(1.8);
      const flujo = new FlujoParticulas(1200, { tam: 1.1, escala: 240 });
      // la corriente: puntos que recorren el anillo en el sentido de I
      const camI = [];
      for (let k = 0; k <= 96; k++) { const t = (k / 96) * 2 * Math.PI; camI.push(R * Math.cos(t), R * Math.sin(t), 0); }
      const corriente = new FlujoParticulas(60, { tam: 1.3, escala: 240 });
      corriente.fijarCaminos([{ puntos: camI, magnitudes: camI.map(() => 1) }], { densidad: 3, colorFn: () => [0.98, 0.75, 0.3], vmin: 0.5, vmax: 2, cerradas: true });
      movil.add(anillo, lineas, flujo, corriente);
      g.add(movil);
      const campo = (x, y, z, out) => campoB(cond, x * CM, y * CM, z * CM, out);
      const l = [];
      for (const fi of [0, Math.PI / 3, (2 * Math.PI) / 3]) for (const r of [0.6, 1.4, 2.2, 2.7]) for (const sg of [1, -1]) {
        l.push(trazarLinea(campo, [sg * r * Math.cos(fi), sg * r * Math.sin(fi), 0], 1, { paso: 0.08, maxPasos: 900, limite: 16, cerrar: 0.12 }));
      }
      lineas.fijar(l, (m) => rampaB(escalaLog(m, 2e-5, 2e-3)));
      flujo.fijarCaminos(l, { densidad: 0.7, colorFn: (t) => rampaB(0.5 + 0.5 * t), vmin: 2e-5, vmax: 2e-3, cerradas: true });
      // brújulas en el plano vertical y = 0 (de frente a la cámara)
      const pos = [];
      for (const x of [-8, -5, 5, 8]) for (const z of [-3.5, 0, 3.5]) pos.push([x, 0, z]);
      for (const z of [-5.5, 5.5]) pos.push([0, 0, z]);
      const bs = brujulas(g, pos, 'xz');
      ctx.interaccion.agregar(movil, {
        plano: 'xz', alIniciar: tocar,
        alArrastrar: (p) => { movil.position.set(THREE.MathUtils.clamp(p.x, -7, 7), 0, THREE.MathUtils.clamp(p.z, -5, 5)); tocar(); },
      });
      const B = [0, 0, 0];
      return {
        g, lineas,
        actualizar(dt, listo) {
          for (const b of bs) {
            campo(b.position.x - movil.position.x, b.position.y - movil.position.y, b.position.z - movil.position.z, B);
            girarBrujula(b, B, Math.min(dt, 1 / 30));
          }
          corriente.actualizar(dt, 3);
          flujo.visible = listo; if (listo) flujo.actualizar(dt, 2);
        },
      };
    }

    // ───────── onda plana ─────────
    // E = E₀ cos(kx − ωt) ẑ,  B = (E₀/c) cos(kx − ωt) ŷ, en el vacío. Escala: λ = 8 cm, un período
    // dura 2,5 s en pantalla (cámara lenta enorme: la onda real a esa λ tiene f = 3,75 GHz).
    function casoOnda() {
      const g = new THREE.Group();
      const n = 48, x0 = -12, dx = 24 / (n - 1), lam = 8, T = 2.5, E0 = 3.2;
      const geo = geometriaFlecha(0.05, 0.16, 0.42);
      const matE = new THREE.MeshStandardMaterial({ color: colorNum(0xff7a45), roughness: 0.5 });
      const matB = new THREE.MeshStandardMaterial({ color: colorNum(0x38bdf8), roughness: 0.5 });
      const fE = new THREE.InstancedMesh(geo, matE, n), fB = new THREE.InstancedMesh(geo, matB, n);
      fE.frustumCulled = fB.frustumCulled = false;
      const eje = crearTubo([x0 - 1, 0, 0, -x0 + 1, 0, 0], 0.03, new THREE.MeshStandardMaterial({ color: colorNum(0x64748b) }));
      // envolventes: la curva que forman las puntas de E (naranja) y de B (azul)
      const lE = new LineasQueCrecen(2), lB = new LineasQueCrecen(2);
      g.add(fE, fB, eje, lE, lB);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
      const arriba = new THREE.Vector3(0, 1, 0), dz = new THREE.Vector3(0, 0, 1), dy = new THREE.Vector3(0, 1, 0);
      const colorE = rampaE(0.85), colorB = rampaB(0.85);
      let t = 0;
      const curvas = () => {
        const kE = [], kB = [], mg = [];
        for (let i = 0; i <= 160; i++) {
          const x = x0 + (24 * i) / 160, c = Math.cos((2 * Math.PI * x) / lam - (2 * Math.PI * t) / T);
          kE.push(x, 0, E0 * c); kB.push(x, E0 * c, 0); mg.push(1);
        }
        return [{ puntos: kE, magnitudes: mg }, { puntos: kB, magnitudes: mg }];
      };
      const dibujar = (frac) => {
        const visibles = Math.round(n * frac);
        for (let i = 0; i < n; i++) {
          const x = x0 + i * dx, c = Math.cos((2 * Math.PI * x) / lam - (2 * Math.PI * t) / T);
          const largo = Math.abs(E0 * c) < 0.05 ? 0.0001 : E0 * c;
          for (const [mesh, d] of [[fE, dz], [fB, dy]]) {
            p.set(x, 0, 0);
            q.setFromUnitVectors(arriba, largo > 0 ? d : d.clone().negate());
            s.set(1, Math.abs(largo), 1);
            if (i >= visibles) s.set(0, 0, 0);
            m.compose(p, q, s);
            mesh.setMatrixAt(i, m);
          }
        }
        fE.instanceMatrix.needsUpdate = fB.instanceMatrix.needsUpdate = true;
        const [cE, cB] = curvas();
        lE.fijar([cE], () => colorE); lB.fijar([cB], () => colorB);
        lE.mostrar(frac); lB.mostrar(frac);
      };
      dibujar(0);
      return {
        g, lineas: null,
        mostrar: (f) => dibujar(f),
        actualizar(dt, listo) { if (listo) { t += dt; dibujar(1); } },
      };
    }

    const FABRICAS = { dipolo: casoDipolo, iman: casoIman, espira: casoEspira, onda: casoOnda };

    function cambiar(id) {
      if (caso) {
        ctx.interaccion.limpiar();
        caso.g.traverse((o) => { o.geometry?.dispose?.(); if (o.material && !Array.isArray(o.material)) o.material.dispose?.(); });
        grupo.remove(caso.g);
      }
      idCaso = id;
      caso = FABRICAS[id]();
      grupo.add(caso.g);
      tCaso = 0; tIntro = 0;
      const [pc, oc] = VISTAS[id] ?? VISTA_BASE;
      if (yaHubo) {
        // misma regla que App.centrar(): en un visor angosto la cámara se aleja hasta 1,9 veces
        const asp = ctx.app.camPersp.aspect || 1, k = asp < 0.95 ? Math.min(1.9, 0.95 / asp) : 1;
        ctx.app.vistaInicial = { pos: [...pc], objetivo: [...oc] };
        ctx.app.irA(pc.map((v, i) => oc[i] + (v - oc[i]) * k), oc, 1);
      }
      yaHubo = true;
      (caso.mostrar ?? ((f) => caso.lineas.mostrar(f)))(0);
      avisar();
    }

    const alPedirCaso = (e) => { durIntro = INTRO; cambiar(e.detail); ultimaMano = reloj; };
    const saltar = () => { if (tIntro < durIntro) tIntro = durIntro; };
    document.addEventListener('portada:caso', alPedirCaso);
    document.addEventListener('portada:saltar', saltar);
    const lienzo = ctx.app?.renderer?.domElement ?? document.querySelector('#lienzo canvas');
    lienzo?.addEventListener('pointerdown', saltar);

    cambiar('dipolo');

    return {
      actualizar(dt) {
        const h = Math.min(dt || 1 / 60, 0.05);
        reloj += h;
        if (tIntro < durIntro) {
          tIntro += h;
          const f = Math.min(1, tIntro / durIntro);
          const s = 1 - (1 - f) ** 3;              // empieza rápido y frena al final
          (caso.mostrar ?? ((x) => caso.lineas.mostrar(x)))(s);
          caso.actualizar(h, false);
          avisar();
          return;
        }
        caso.actualizar(h, true);
        // cambio automático de caso, salvo que alguien esté tocando la escena
        if (reloj - ultimaMano > 6) tCaso += h;
        if (tCaso >= DURACION) {
          const i = CASOS.findIndex((c) => c.id === idCaso);
          durIntro = INTRO;
          cambiar(CASOS[(i + 1) % CASOS.length].id);
        }
        avisar();
      },
      destruir() {
        document.removeEventListener('portada:caso', alPedirCaso);
        document.removeEventListener('portada:saltar', saltar);
        lienzo?.removeEventListener('pointerdown', saltar);
      },
    };
  },
};
