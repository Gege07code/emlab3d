// Regla (cinta métrica) para medir distancias en la vista 3D, como la cinta de los simuladores PhET.
// Con la herramienta activa, cada clic fija un extremo sobre el objeto que está bajo el cursor
// o, si no hay ninguno, sobre el plano de la rejilla. Dos clics muestran la distancia en
// unidades reales (la escena dice cuántos metros vale una unidad con ctx.unidad).

import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { fmt } from './formato.js';
import { tema } from './tema.js';

/** Longitud en metros con la unidad más legible: km, m, cm o mm. */
export function textoLongitud(m) {
  const a = Math.abs(m);
  if (a >= 1000) return `${fmt(m / 1000, 4)} km`;
  if (a >= 1) return `${fmt(m, 4)} m`;
  if (a >= 0.01) return `${fmt(m * 100, 4)} cm`;
  return `${fmt(m * 1000, 4)} mm`;
}

export class Regla {
  constructor(app) {
    this.app = app;
    this.activa = false;
    this.puntos = [];
    this.grupo = new THREE.Group();
    this.grupo.renderOrder = 20;
    app.escena.add(this.grupo);
    this.ray = new THREE.Raycaster();
    const lienzo = app.renderer.domElement;
    lienzo.addEventListener('pointerdown', (e) => { this.inicio = { x: e.clientX, y: e.clientY }; });
    lienzo.addEventListener('pointerup', (e) => {
      if (!this.activa || !this.inicio || e.button !== 0) return;
      if (Math.hypot(e.clientX - this.inicio.x, e.clientY - this.inicio.y) > 4) return; // fue un giro de cámara
      const p = this.puntoBajo(e);
      if (p) this.agregar(p);
    });
  }

  alternar(forzar) {
    this.activa = forzar ?? !this.activa;
    this.app.renderer.domElement.style.cursor = this.activa ? 'crosshair' : '';
    if (!this.activa) this.limpiar();
    return this.activa;
  }

  /** Punto 3D bajo el cursor: primero los objetos de la escena, si no el plano de la rejilla. */
  puntoBajo(e) {
    const r = this.app.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(v, this.app.camara);
    this.ray.params.Line.threshold = 0;
    this.ray.params.Points.threshold = 0;
    const hits = this.app.raiz ? this.ray.intersectObject(this.app.raiz, true) : [];
    const h = hits.find((x) => x.object.isMesh && x.object.visible && !x.object.material?.transparent);
    if (h) return h.point.clone();
    const plano = new THREE.Plane(new THREE.Vector3(0, 0, 1), -this.app.rejilla.position.z);
    const p = new THREE.Vector3();
    return this.ray.ray.intersectPlane(plano, p) ? p : null;
  }

  agregar(p) {
    if (this.puntos.length >= 2) this.limpiar();
    this.puntos.push(p);
    this.dibujar();
  }

  limpiar() {
    this.puntos = [];
    for (const o of [...this.grupo.children]) {
      if (o.element) o.element.remove();
      o.geometry?.dispose(); o.material?.dispose();
      this.grupo.remove(o);
    }
  }

  dibujar() {
    for (const o of [...this.grupo.children]) { if (o.element) o.element.remove(); o.geometry?.dispose(); o.material?.dispose(); this.grupo.remove(o); }
    const color = new THREE.Color(tema.css('--acento') || '#1f5fbf');
    const d = this.app.camara.position.distanceTo(this.app.controles.target);
    for (const p of this.puntos) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(d * 0.006, 16, 12), new THREE.MeshBasicMaterial({ color, depthTest: false }));
      m.position.copy(p); m.renderOrder = 20;
      this.grupo.add(m);
    }
    if (this.puntos.length < 2) return;
    const [a, b] = this.puntos;
    const linea = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]),
      new THREE.LineDashedMaterial({ color, dashSize: d * 0.012, gapSize: d * 0.008, depthTest: false }));
    linea.computeLineDistances(); linea.renderOrder = 20;
    this.grupo.add(linea);
    const f = this.app.factorEscala || 0.01;
    const dd = b.clone().sub(a);
    const div = document.createElement('div');
    div.className = 'etiqueta3d regla-et';
    div.innerHTML = `<b>${textoLongitud(dd.length() * f)}</b><br><span>Δx ${textoLongitud(dd.x * f)} · Δy ${textoLongitud(dd.y * f)} · Δz ${textoLongitud(dd.z * f)}</span>`;
    const et = new CSS2DObject(div);
    et.position.copy(a).add(b).multiplyScalar(0.5);
    et.center.set(0.5, 1.3);
    this.grupo.add(et);
  }
}
