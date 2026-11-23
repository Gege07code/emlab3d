// Miniaturas 3D de las tarjetas de la portada: dipolo, imán que entra y sale de una bobina, y
// toroide con su flujo. Un solo WebGLRenderer fuera de pantalla dibuja las tres y copia cada
// cuadro a su <canvas> 2D (así no se abren tres contextos WebGL más). Cada miniatura se anima
// solo mientras el ratón está encima (o siempre, despacio, en pantallas táctiles sin «hover»).

import * as THREE from 'three';
import { campoE } from '../fisica/electrostatica.js';
import { trazarLinea, puntosFibonacci } from '../fisica/integradores.js';
import { crearConductor, unirConductores, campoB } from '../fisica/magnetostatica.js';
import { MU0 } from '../fisica/constantes.js';
import { FlujoParticulas } from './campos.js';
import { escalaLog } from './colores.js';
import { colorNum, tema } from '../nucleo/tema.js';
import { rampaE, rampaB } from '../escenas/comun.js';

const CM = 0.01;

/** Línea simple (1 px) con colores por vértice a partir de { puntos, magnitudes }. */
function linea(l, colorFn, opacidad = 0.9) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(l.puntos, 3));
  const n = l.puntos.length / 3, mg = l.magnitudes, col = [];
  for (let i = 0; i < n; i++) col.push(...colorFn(mg[Math.min(i, mg.length - 1)] ?? 1));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return new THREE.Line(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: opacidad }));
}
const mat = (hex, op = {}) => new THREE.MeshStandardMaterial({ color: colorNum(hex), roughness: 0.4, metalness: 0.15, ...op });

function escenaBase() {
  const escena = new THREE.Scene();
  escena.add(new THREE.HemisphereLight(0xffffff, tema.claro ? 0x9aa4b2 : 0x222831, 1.6));
  const sol = new THREE.DirectionalLight(0xffffff, 1.4);
  sol.position.set(3, -5, 8);
  escena.add(sol);
  return escena;
}

// ── 1 · dipolo: líneas de E entre +q y −q, partículas que siguen el campo ──
function miniDipolo() {
  const escena = escenaBase();
  const g = new THREE.Group();
  escena.add(g);
  const cargas = [{ x: -2.4 * CM, y: 0, z: 0, q: 3e-9 }, { x: 2.4 * CM, y: 0, z: 0, q: -3e-9 }];
  const campo = (x, y, z, out) => campoE(cargas, x * CM, y * CM, z * CM, out);
  const ls = puntosFibonacci(18).map((d) => trazarLinea(campo, [-2.4 + 0.35 * d[0], 0.35 * d[1], 0.35 * d[2]], 1, {
    paso: 0.08, maxPasos: 400, limite: 9, detener: (x, y, z) => Math.hypot(x - 2.4, y, z) < 0.3 }));
  for (const l of ls) g.add(linea(l, (m) => rampaE(escalaLog(m, 3e2, 3e5))));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 16), mat(0xd62839)).translateX(-2.4));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 16), mat(0x1c5fd4)).translateX(2.4));
  const flujo = new FlujoParticulas(500, { tam: 0.5, escala: 120 });
  flujo.fijarCaminos(ls, { densidad: 1.3, colorFn: (t) => rampaE(0.55 + 0.45 * t), vmin: 3e2, vmax: 3e5 });
  g.add(flujo);
  const camara = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  camara.position.set(1.5, -13, 5.5); camara.up.set(0, 0, 1); camara.lookAt(0, 0, 0);
  return {
    escena, camara,
    animar(dt) { g.rotation.x += dt * 0.6; flujo.actualizar(dt, 2.6); },
    inicial() { flujo.actualizar(0.01, 0); },
  };
}

// ── 2 · imán y bobina: el imán oscila a través de la bobina; la corriente inducida (puntos en el
//    alambre) cambia de sentido según el imán entre o salga (Lenz: su signo sigue a −dΦ/dt) ──
function miniBobina() {
  const escena = escenaBase();
  const g = new THREE.Group();
  escena.add(g);
  const R = 0.45, L = 2.6;
  // imán como corriente superficial equivalente (10 espiras), para trazar sus líneas de B
  const N = 10, I = (1.2 / MU0) * (L * CM / N), partes = [];
  for (let j = 0; j < N; j++) {
    const z = (-L / 2 + (L * (j + 0.5)) / N) * CM, pts = [];
    for (let k = 0; k < 24; k++) { const t = (2 * Math.PI * k) / 24; pts.push(R * CM * Math.cos(t), R * CM * Math.sin(t), z); }
    partes.push(crearConductor(Float64Array.from(pts), I, true));
  }
  const cond = unirConductores(partes);
  const campo = (x, y, z, out) => campoB(cond, x * CM, y * CM, z * CM, out);
  const iman = new THREE.Group();
  iman.add(new THREE.Mesh(new THREE.CylinderGeometry(R, R, L / 2, 24).rotateX(Math.PI / 2).translate(0, 0, L / 4), mat(0xdc2626)));
  iman.add(new THREE.Mesh(new THREE.CylinderGeometry(R, R, L / 2, 24).rotateX(Math.PI / 2).translate(0, 0, -L / 4), mat(0x2563eb)));
  for (const fi of [0, Math.PI / 2, Math.PI, 1.5 * Math.PI]) for (const r of [0.2, 0.36]) {
    const l = trazarLinea(campo, [r * Math.cos(fi), r * Math.sin(fi), 0], 1, { paso: 0.07, maxPasos: 600, limite: 8, cerrar: 0.1 });
    iman.add(linea(l, (m) => rampaB(escalaLog(m, 3e-4, 0.3)), 0.75));
  }
  g.add(iman);
  // bobina: hélice de cobre alrededor del eje z, centrada en z = −1,6
  const hel = [];
  const Rb = 1.05, vueltas = 7, alto = 1.5, zb = -1.6;
  for (let k = 0; k <= vueltas * 40; k++) {
    const t = (k / 40) * 2 * Math.PI;
    hel.push(new THREE.Vector3(Rb * Math.cos(t), Rb * Math.sin(t), zb - alto / 2 + (alto * k) / (vueltas * 40)));
  }
  const curva = new THREE.CatmullRomCurve3(hel);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curva, 420, 0.07, 8), mat(0xb45309, { metalness: 0.5, roughness: 0.35 })));
  const corriente = new FlujoParticulas(80, { tam: 0.5, escala: 120 });
  corriente.fijarCaminos([{ puntos: hel.flatMap((v) => [v.x, v.y, v.z]), magnitudes: hel.map(() => 1) }],
    { densidad: 1.6, colorFn: () => (tema.claro ? [0.85, 0.45, 0.05] : [1, 0.8, 0.35]), vmin: 0.5, vmax: 2 });
  g.add(corriente);
  const camara = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  camara.position.set(6.5, -10, 2.5); camara.up.set(0, 0, 1); camara.lookAt(0, 0, -0.6);
  let t = 0;
  const colocar = () => { iman.position.z = 0.4 + 1.9 * Math.sin(t * 2.2); };
  colocar();
  return {
    escena, camara,
    animar(dt) {
      t += dt; const z0 = iman.position.z; colocar();
      const v = (iman.position.z - z0) / Math.max(dt, 1e-3);
      // fem ∝ −dΦ/dt: con el polo norte abajo, Φ crece cuando el imán baja (v < 0)
      corriente.actualizar(dt, 4 * Math.sign(v) * Math.min(1, Math.abs(v) / 2) * Math.exp(-((iman.position.z - zb) ** 2) / 4));
      g.rotation.z += dt * 0.25;
    },
    inicial() { corriente.actualizar(0.01, 0); },
  };
}

// ── 3 · toroide: núcleo, devanado y el flujo que circula por dentro (B azul) ──
function miniToroide() {
  const escena = escenaBase();
  const g = new THREE.Group();
  escena.add(g);
  const Rm = 2.4, r = 0.75;
  g.add(new THREE.Mesh(new THREE.TorusGeometry(Rm, r, 24, 72), mat(0x64748b, { transparent: true, opacity: 0.28, roughness: 0.6 })));
  // devanado: hélice que rodea el núcleo (N = 36 vueltas)
  const pts = [], Nv = 36, porV = 24;
  for (let k = 0; k <= Nv * porV; k++) {
    const u = (k / (Nv * porV)) * 2 * Math.PI, v = (k / porV) * 2 * Math.PI, rr = r * 1.08;
    pts.push(new THREE.Vector3((Rm + rr * Math.cos(v)) * Math.cos(u), (Rm + rr * Math.cos(v)) * Math.sin(u), rr * Math.sin(v)));
  }
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 1400, 0.045, 6, true), mat(0xb45309, { metalness: 0.5, roughness: 0.35 })));
  // flujo: circunferencias dentro del núcleo; B ∝ 1/ρ (más intenso por dentro)
  const caminos = [];
  for (const [rho, z] of [[Rm - 0.4, 0], [Rm, 0], [Rm + 0.4, 0], [Rm, 0.4], [Rm, -0.4]]) {
    const p = [], m = [];
    for (let k = 0; k <= 120; k++) { const u = (k / 120) * 2 * Math.PI; p.push(rho * Math.cos(u), rho * Math.sin(u), z); m.push(1 / rho); }
    caminos.push({ puntos: p, magnitudes: m });
    g.add(linea(caminos.at(-1), () => rampaB(0.75), 0.6));
  }
  const flujo = new FlujoParticulas(300, { tam: 0.55, escala: 120 });
  flujo.fijarCaminos(caminos, { densidad: 2.2, colorFn: (t) => rampaB(0.55 + 0.45 * t), vmin: 1 / (Rm + 0.5), vmax: 1 / (Rm - 0.5), cerradas: true });
  g.add(flujo);
  const camara = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  camara.position.set(0, -9.5, 6.5); camara.up.set(0, 0, 1); camara.lookAt(0, 0, -0.2);
  return {
    escena, camara,
    animar(dt) { g.rotation.z += dt * 0.5; flujo.actualizar(dt, 2.2); },
    inicial() { flujo.actualizar(0.01, 0); },
  };
}

const FABRICAS = [miniDipolo, miniBobina, miniToroide];

/**
 * lienzos: tres <canvas>; disparadores: los elementos que activan cada animación al pasar el ratón
 * (la tarjeta completa). Devuelve { destruir() }.
 */
export function crearMiniaturas(lienzos, disparadores) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch { return { destruir() {} }; }
  renderer.setPixelRatio(1);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const minis = FABRICAS.map((f, i) => ({ ...f(), lienzo: lienzos[i], ctx2d: lienzos[i].getContext('2d'), activa: false }));
  const tactil = window.matchMedia?.('(hover: none)').matches;

  let vivo = true;
  const dibujar = (m) => {
    if (!vivo) return;
    const w = Math.max(1, Math.round(m.lienzo.clientWidth * dpr)), h = Math.max(1, Math.round(m.lienzo.clientHeight * dpr));
    if (m.lienzo.width !== w || m.lienzo.height !== h) { m.lienzo.width = w; m.lienzo.height = h; }
    renderer.setSize(w, h, false);
    m.camara.aspect = w / h; m.camara.updateProjectionMatrix();
    renderer.setClearColor(0x000000, 0);
    renderer.render(m.escena, m.camara);
    m.ctx2d.clearRect(0, 0, w, h);
    m.ctx2d.drawImage(renderer.domElement, 0, 0);
  };
  for (const m of minis) { m.inicial(); }
  // primer cuadro cuando el diseño ya tiene tamaño
  requestAnimationFrame(() => minis.forEach(dibujar));

  const oyentes = [];
  disparadores.forEach((el, i) => {
    const on = () => { minis[i].activa = true; }, off = () => { minis[i].activa = false; };
    for (const [ev, f] of [['pointerenter', on], ['pointerleave', off], ['focusin', on], ['focusout', off]]) { el.addEventListener(ev, f); oyentes.push([el, ev, f]); }
  });

  let antes = performance.now(), acum = 0;
  const bucle = (ahora) => {
    if (!vivo) return;
    requestAnimationFrame(bucle);
    const dt = Math.min(0.05, (ahora - antes) / 1000); antes = ahora;
    if (!document.body.classList.contains('en-portada') || document.hidden) return;
    if (tactil) {
      // sin ratón: todas se mueven, despacio y a 30 cuadros por segundo
      acum += dt; if (acum < 1 / 30) return;
      for (const m of minis) { m.animar(acum * 0.6); dibujar(m); }
      acum = 0;
      return;
    }
    for (const m of minis) if (m.activa) { m.animar(dt); dibujar(m); }
  };
  requestAnimationFrame(bucle);
  const alRedimensionar = () => minis.forEach(dibujar);
  window.addEventListener('resize', alRedimensionar);

  return {
    destruir() {
      vivo = false;
      window.removeEventListener('resize', alRedimensionar);
      for (const [el, ev, f] of oyentes) el.removeEventListener(ev, f);
      for (const m of minis) m.escena.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
      renderer.dispose();
      renderer.forceContextLoss?.();
    },
  };
}
