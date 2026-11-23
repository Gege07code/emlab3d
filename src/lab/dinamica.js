// Dinámica del laboratorio (fase B): lo que cambia con el tiempo, separado del documento.
//
// El documento guarda el experimento «quieto». Esta capa le aplica el tiempo:
//   · corriente alterna I(t) = I·sen(2πft) en espiras y solenoides;
//   · imán que oscila a lo largo de su eje y espira de Faraday que gira sobre un diámetro;
//   · flujo Φ(t) en cada espira de Faraday (∮A·dl) y FEM ε = −dΦ/dt;
//   · partículas cargadas integradas con Boris, con cámara lenta automática.
// No toca el documento (así deshacer y el enlace guardan el experimento, no un instante).
// Sin DOM ni Three.js: la escena lee el estado y lo dibuja.

import { TIPOS } from './tipos/indice.js';
import { cargaYMasa } from './tipos/particula.js';
import { conductorDe } from '../fisica/corrientes3d.js';
import { flujoPorA, pasoParticulas, energiaParticulas, tiempoCaracteristico } from '../fisica/induccion3d.js';
import { basePerpendicular } from '../fisica/cargas3d.js';

const copia = (o) => JSON.parse(JSON.stringify(o));

export class Dinamica {
  constructor(doc) {
    this.doc = doc;
    this.t = 0;                         // tiempo real del experimento [s]
    this.faraday = new Map();           // id → { phi, fem, serie: [[t, Φ, ε]] }
    this.particulas = null;             // estado de las partículas lanzadas (o null)
    this.tp = 0;                        // tiempo simulado de las partículas [s]
    this.escala = 1;                    // segundos simulados por segundo real
    this.interactuan = false;
    this.energia = { inicial: 0, actual: 0, serie: [] };
  }

  /** ¿Algo del experimento cambia solo con el tiempo? */
  get animado() {
    return this.doc.objetos.some((o) => o.visible && (
      (o.props.regimen === 'alterna') || (o.tipo === 'iman' && o.props.movimiento === 'oscila') || (o.tipo === 'faraday' && o.props.girar === 'si')));
  }

  /** Copia del objeto en el instante actual (posición, orientación o corriente animadas). */
  enInstante(o) {
    const w = 2 * Math.PI * (o.props.frec ?? 0), t = this.t;
    if (o.props.regimen === 'alterna') { const c = copia(o); c.props.I = o.props.I * Math.sin(w * t); return c; }
    if (o.tipo === 'iman' && o.props.movimiento === 'oscila') {
      const c = copia(o), nn = Math.hypot(...o.props.n), s = o.props.amplitud * Math.sin(w * t);
      c.props.c = o.props.c.map((x, k) => x + (s * o.props.n[k]) / nn);
      return c;
    }
    if (o.tipo === 'faraday' && o.props.girar === 'si') {
      // gira alrededor de un diámetro (el eje u de su base): la normal recorre el plano (n, v)
      const c = copia(o), { n: e, v } = basePerpendicular(o.props.n), a = w * t;
      c.props.n = [0, 1, 2].map((k) => Math.cos(a) * e[k] + Math.sin(a) * v[k]);
      return c;
    }
    return o;
  }

  /** Circuitos en el instante actual. */
  circuitos() {
    const out = [];
    for (const o of this.doc.objetos) {
      const def = TIPOS[o.tipo];
      if (o.visible && def.circuitos) out.push(...def.circuitos(this.enInstante(o)).map((c) => ({ ...c, id: o.id })));
    }
    return out;
  }

  /**
   * Avanza dt segundos reales: mide Φ y ε en cada espira de Faraday y mueve las partículas.
   * `cond` (opcional) es el conductor del instante, o una función que lo arma (se llama tras avanzar el reloj).
   */
  avanzar(dt, cond = null) {
    if (dt > 0) this.t += dt;
    // el conductor se arma DESPUÉS de avanzar el reloj (con alterna o un imán que se mueve, cambia)
    cond = typeof cond === 'function' ? cond() : (cond ?? conductorDe(this.circuitos()));
    // ── espiras de Faraday ──
    const vivas = new Set();
    for (const o of this.doc.objetos) {
      if (o.tipo !== 'faraday' || !o.visible) continue;
      vivas.add(o.id);
      const esp = TIPOS.faraday.espira(this.enInstante(o));
      const phi = flujoPorA(cond, esp, 96);
      let r = this.faraday.get(o.id);
      if (!r) { r = { phi, fem: 0, serie: [] }; this.faraday.set(o.id, r); }
      if (dt > 0) {
        // ε = −dΦ/dt por diferencia hacia atrás, suavizada (al arrastrar con el ratón el paso es irregular)
        const fem = -(phi - r.phi) / dt;
        r.fem = r.fem + (fem - r.fem) * Math.min(1, dt * 20);
        r.serie.push([this.t, phi, r.fem]);
        if (r.serie.length > 900) r.serie.shift();
      }
      r.phi = phi;
      r.corriente = r.fem / (o.props.Rres || 1);
    }
    for (const id of [...this.faraday.keys()]) if (!vivas.has(id)) this.faraday.delete(id);
    // ── partículas ──
    if (this.particulas && dt > 0) this.moverParticulas(dt, cond);
  }

  /** Lanza las partículas del documento desde su posición y velocidad iniciales. */
  lanzar(cond = conductorDe(this.circuitos())) {
    const ext = { fuentes: this.doc.fuentes(), cond };
    this.particulas = this.doc.objetos.filter((o) => o.tipo === 'particula' && o.visible).map((o) => {
      const { q, m } = cargaYMasa(o);
      return { id: o.id, x: [...o.props.p], v: [...o.props.v], q, m, fuera: false, estela: [] };
    });
    if (!this.particulas.length) { this.particulas = null; return false; }
    // cámara lenta automática: el fenómeno más rápido dura ~2 s en pantalla
    this.tau = Math.min(...this.particulas.map((p) => tiempoCaracteristico(p, ext)));
    this.escala = this.tau / 2;
    this.tp = 0;
    const e = energiaParticulas(this.particulas, ext, { interactuan: this.interactuan });
    this.energia = { inicial: e.total, actual: e.total, Ec: e.Ec, serie: [[0, e.total, e.Ec]] };
    return true;
  }

  detener() { this.particulas = null; }

  moverParticulas(dt, cond) {
    const ext = { fuentes: this.doc.fuentes(), cond };
    const activas = this.particulas.filter((p) => !p.fuera);
    if (!activas.length) return;
    // paso de integración: 1/150 del tiempo característico; como mucho 60 pasos por cuadro
    const h = this.tau / 150;
    const total = Math.min(this.escala * dt, 60 * h);
    const n = Math.max(1, Math.ceil(total / h));
    for (let i = 0; i < n; i++) pasoParticulas(activas, ext, total / n, { interactuan: this.interactuan });
    this.tp += total;
    for (const p of activas) {
      if (Math.max(Math.abs(p.x[0]), Math.abs(p.x[1]), Math.abs(p.x[2])) > 0.3 || !isFinite(p.x[0])) p.fuera = true;
      p.estela.push([...p.x]);
      if (p.estela.length > 600) p.estela.shift();
    }
    const e = energiaParticulas(this.particulas, ext, { interactuan: this.interactuan });   // las que salieron quedan quietas
    this.energia.actual = e.total; this.energia.Ec = e.Ec;
    this.energia.serie.push([this.tp, e.total, e.Ec]);
    if (this.energia.serie.length > 900) this.energia.serie.shift();
  }
}
