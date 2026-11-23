// Arrastrar objetos 3D con el mouse o el dedo (raycasting sobre un plano de arrastre).

import * as THREE from 'three';

export class Interaccion {
  constructor(app) {
    this.app = app;
    this.objetos = [];
    this.ray = new THREE.Raycaster();
    this.puntero = new THREE.Vector2();
    this.plano = new THREE.Plane();
    this.arrastrando = null;
    this.desfase = new THREE.Vector3();
    this.alClicVacio = null;
    const lienzo = app.renderer.domElement;
    this._down = (e) => this.bajar(e);
    this._move = (e) => this.mover(e);
    this._up = (e) => this.subir(e);
    lienzo.addEventListener('pointerdown', this._down);
    window.addEventListener('pointermove', this._move);
    window.addEventListener('pointerup', this._up);
  }

  /**
   * Registra un objeto arrastrable. op:
   *   plano: 'xy' (horizontal a la altura del objeto) | 'xz' | 'yz' | 'camara'
   *   alArrastrar(p: Vector3), alIniciar(), alSoltar(), alClic()
   */
  agregar(obj, op = {}) { this.objetos.push({ obj, op }); }
  quitar(obj) { this.objetos = this.objetos.filter((o) => o.obj !== obj); }
  limpiar() { this.objetos = []; this.arrastrando = null; this.alClicVacio = null; this.sobre = null; }

  actualizarPuntero(e) {
    const r = this.app.renderer.domElement.getBoundingClientRect();
    this.puntero.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.puntero, this.app.camara);
  }

  buscar() {
    let mejor = null;
    for (const o of this.objetos) {
      if (!o.obj.visible) continue;
      const hits = this.ray.intersectObject(o.obj, true);
      const h = hits.find((x) => x.object.type !== 'Sprite');
      if (h && (!mejor || h.distance < mejor.h.distance)) mejor = { o, h };
    }
    return mejor;
  }

  bajar(e) {
    if (e.button !== 0 || this.app.regla?.activa) return; // con la regla activa no se arrastran objetos
    this.actualizarPuntero(e);
    const m = this.buscar();
    this.inicio = { x: e.clientX, y: e.clientY };
    if (!m) { this.clicVacio = true; return; }
    this.clicVacio = false;
    const { o, h } = m;
    const pos = new THREE.Vector3();
    o.obj.getWorldPosition(pos);
    const n = new THREE.Vector3();
    // el plano puede depender del evento (por ejemplo, Mayús = mover en vertical)
    const plano = typeof o.op.plano === 'function' ? o.op.plano(e) : o.op.plano;
    switch (plano ?? 'xy') {
      case 'xz': n.set(0, 1, 0); break;
      case 'yz': n.set(1, 0, 0); break;
      case 'camara': this.app.camara.getWorldDirection(n); break;
      case 'vertical': {
        // plano vertical que mira a la cámara: el objeto sube y baja siguiendo al puntero
        this.app.camara.getWorldDirection(n);
        n.z = 0;
        if (n.lengthSq() < 1e-6) n.set(0, 1, 0);
        n.normalize();
        break;
      }
      default: n.set(0, 0, 1);
    }
    this.plano.setFromNormalAndCoplanarPoint(n, pos);
    const p = new THREE.Vector3();
    if (!this.ray.ray.intersectPlane(this.plano, p)) p.copy(h.point);
    this.desfase.copy(pos).sub(p);
    this.arrastrando = o;
    this.movido = false;
    this.app.controles.enabled = false;
    this.app.renderer.domElement.style.cursor = 'grabbing';
    o.op.alIniciar?.();
    e.preventDefault();
  }

  mover(e) {
    if (!this.arrastrando) {
      if (e.target !== this.app.renderer.domElement || this.app.regla?.activa) return;
      this.actualizarPuntero(e);
      const m = this.objetos.length ? this.buscar() : null;
      this.app.renderer.domElement.style.cursor = m ? 'grab' : '';
      // resaltado: el objeto bajo el puntero recibe alPasar(true) y el anterior, alPasar(false)
      const nuevo = m?.o ?? null;
      if (nuevo !== this.sobre) { this.sobre?.op.alPasar?.(false); nuevo?.op.alPasar?.(true); this.sobre = nuevo; }
      return;
    }
    this.actualizarPuntero(e);
    const p = new THREE.Vector3();
    if (this.ray.ray.intersectPlane(this.plano, p)) {
      p.add(this.desfase);
      this.movido = true;
      this.arrastrando.op.alArrastrar?.(p);
    }
  }

  subir(e) {
    if (this.arrastrando) {
      const o = this.arrastrando;
      this.arrastrando = null;
      this.app.controles.enabled = true;
      this.app.renderer.domElement.style.cursor = '';
      if (!this.movido) o.op.alClic?.();
      o.op.alSoltar?.();
      return;
    }
    if (this.clicVacio && this.inicio && this.alClicVacio &&
        Math.hypot(e.clientX - this.inicio.x, e.clientY - this.inicio.y) < 4) {
      this.actualizarPuntero(e);
      const p = new THREE.Vector3();
      if (this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), p)) this.alClicVacio(p, e);
    }
    this.clicVacio = false;
  }
}
