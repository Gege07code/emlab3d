// Web Worker del laboratorio: recibe { id, tarea, datos }, calcula y responde { id, resultado }.
// Se compila en formato clásico (vite.config.js → worker.format = 'iife'), el único que funciona
// también cuando el HTML se abre con doble clic (file://).

import { ejecutarTarea, transferibles } from './tareas.js';

self.onmessage = (e) => {
  const { id, tarea, datos } = e.data;
  try {
    const resultado = ejecutarTarea(tarea, datos);
    self.postMessage({ id, resultado }, transferibles(resultado));
  } catch (err) {
    self.postMessage({ id, error: err.message });
  }
};
