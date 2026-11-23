// Experimentos de ejemplo para empezar (en SI). Cada uno es una lista de objetos del documento.

const q = (id, carga, p) => ({ id, tipo: 'carga', visible: true, props: { q: carga, p } });
const sonda = (id, p) => ({ id, tipo: 'sonda', visible: true, props: { p } });
const gauss = (id, forma, tam, c) => ({ id, tipo: 'gaussiana', visible: true, props: { forma, tam, c } });

export const EJEMPLOS = {
  dipolo: {
    texto: 'Dipolo',
    descripcion: 'Dos cargas iguales y opuestas. La superficie gaussiana encierra solo a q1: arrástrala para encerrar a las dos y ver que el flujo neto se anula.',
    objetos: [
      q('q1', 3e-9, [-0.03, 0, 0]), q('q2', -3e-9, [0.03, 0, 0]),
      sonda('P1', [0, -0.04, 0]),
      gauss('G1', 'esfera', 0.02, [-0.03, 0, 0]),
    ],
  },
  anillo: {
    texto: 'Anillo y carga en el eje',
    descripcion: 'Anillo con λ = 20 nC/m y una carga de prueba negativa sobre su eje. La sonda está en el eje: compara su lectura con E = kQz/(R² + z²)^{3/2}.',
    objetos: [
      { id: 'A1', tipo: 'anillo', visible: true, props: { lambda: 20e-9, R: 0.04, c: [0, 0, 0], n: [0, 0, 1] } },
      q('q1', -1e-9, [0, 0, 0.06]),
      sonda('P1', [0, 0, 0.03]),
      gauss('G1', 'cubo', 0.1, [0, 0, 0]),
    ],
  },
  cuadrupolo: {
    texto: 'Cuadrupolo',
    descripcion: 'Cuatro cargas alternadas: la carga total es cero y el campo lejano decae más rápido que el de un dipolo.',
    objetos: [
      q('q1', 2e-9, [-0.03, -0.03, 0]), q('q2', -2e-9, [0.03, -0.03, 0]),
      q('q3', 2e-9, [0.03, 0.03, 0]), q('q4', -2e-9, [-0.03, 0.03, 0]),
      sonda('P1', [0.07, 0, 0]),
    ],
  },
  linea: {
    texto: 'Línea de carga y carga puntual',
    descripcion: 'Un segmento de 12 cm con λ = 15 nC/m y una carga negativa. El cubo gaussiano corta la línea: Q_enc es solo el tramo que queda dentro.',
    objetos: [
      { id: 's1', tipo: 'segmento', visible: true, props: { lambda: 15e-9, a: [-0.06, 0, 0], b: [0.06, 0, 0] } },
      q('q1', -2e-9, [0, 0.05, 0.02]),
      gauss('G1', 'cubo', 0.06, [0.02, 0, 0]),
      sonda('P1', [0, -0.03, 0]),
    ],
  },
};
