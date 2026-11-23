// Numeración de los ejercicios de la asignatura: Ejercicio 1 a 11, en el orden del cuaderno.
// Los códigos internos (P1-1 … P2-5, Parcial) solo sirven para que cada escena reconozca qué
// ejercicio le pidieron cargar; no se muestran en la interfaz. Sin dependencias: lo usan el
// núcleo (ui.js, app.js), el índice y main.js sin crear importaciones circulares.

export const NUM_EJ = {
  'P1-1': 1, 'P1-2': 2, 'P1-3': 3, 'P1-4': 4, 'P1-5': 5,
  'P2-1': 6, 'P2-2': 7, 'P2-3': 8, 'P2-4': 9, 'P2-5': 10, Parcial: 11,
};

/** 'P2-4' → 'Ejercicio 9' */
export const etiquetaEj = (id) => (NUM_EJ[id] ? `Ejercicio ${NUM_EJ[id]}` : id);
/** 'P2-4' → 'Ej. 9' (para chips y listas estrechas) */
export const cortoEj = (id) => (NUM_EJ[id] ? `Ej. ${NUM_EJ[id]}` : id);
