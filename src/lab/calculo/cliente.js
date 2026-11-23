// Cliente del cálculo en segundo plano. Cada pedido tiene una «clave» (por ejemplo 'lineas'):
// si llega un pedido nuevo con la misma clave antes de que termine el anterior, el resultado
// viejo se descarta (al arrastrar una carga solo importa la última posición).
// Si el navegador no permite Web Workers, las mismas tareas corren en el hilo principal.

import Trabajador from './trabajador.js?worker&inline';
import { ejecutarTarea } from './tareas.js';

export class Calculador {
  constructor() {
    this.pendientes = new Map();   // id → { resolver, rechazar, clave, tarea, datos }
    this.ultimo = new Map();       // clave → último id pedido
    this.siguiente = 1;
    this.enSegundoPlano = false;
    try {
      this.trabajador = new Trabajador();
      this.trabajador.onmessage = (e) => this.recibir(e.data);
      this.trabajador.onerror = (e) => {
        console.warn('Web Worker no disponible; se calcula en el hilo principal.', e.message ?? '');
        this.trabajador = null;
        this.enSegundoPlano = false;
        for (const [id, p] of this.pendientes) this.local(id, p);
      };
      this.enSegundoPlano = true;
    } catch {
      this.trabajador = null;
    }
  }

  /** Pide una tarea. Se resuelve con el resultado, o con null si quedó obsoleta. */
  pedir(clave, tarea, datos) {
    const id = this.siguiente++;
    this.ultimo.set(clave, id);
    return new Promise((resolver, rechazar) => {
      const p = { resolver, rechazar, clave, tarea, datos };
      this.pendientes.set(id, p);
      if (this.trabajador) this.trabajador.postMessage({ id, tarea, datos });
      else setTimeout(() => this.local(id, p), 0);
    });
  }

  local(id, p) {
    try { this.recibir({ id, resultado: ejecutarTarea(p.tarea, p.datos) }); } catch (e) { this.recibir({ id, error: e.message }); }
  }

  recibir({ id, resultado, error }) {
    const p = this.pendientes.get(id);
    if (!p) return;
    this.pendientes.delete(id);
    if (this.ultimo.get(p.clave) !== id) { p.resolver(null); return; }   // obsoleto
    if (error) p.rechazar(new Error(error)); else p.resolver(resultado);
  }

  destruir() { this.trabajador?.terminate(); this.pendientes.clear(); }
}
