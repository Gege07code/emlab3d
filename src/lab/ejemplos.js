// Experimentos de ejemplo para empezar (en SI). Cada uno es una lista de objetos del documento.

const q = (id, carga, p) => ({ id, tipo: 'carga', visible: true, props: { q: carga, p } });
const sonda = (id, p) => ({ id, tipo: 'sonda', visible: true, props: { p } });
const gauss = (id, forma, tam, c) => ({ id, tipo: 'gaussiana', visible: true, props: { forma, tam, c } });

export const EJEMPLOS = {
  dipolo: {
    texto: 'Dipolo',
    descripcion: 'Dos cargas iguales y opuestas. La superficie gaussiana G1 encierra solo a q1: agrándala (radio 6 cm) o arrástrala por su manija hasta encerrar a las dos y verás que el flujo neto se anula.',
    objetos: [
      q('q1', 3e-9, [-0.03, 0, 0]), q('q2', -3e-9, [0.03, 0, 0]),
      sonda('P1', [0, -0.04, 0]),
      gauss('G1', 'esfera', 0.02, [-0.03, 0, 0]),
    ],
  },
  anillo: {
    texto: 'Anillo y carga en el eje',
    descripcion: 'Anillo con λ = 20 nC/m y una carga negativa q1 sobre su eje. La sonda P1 mide el campo TOTAL (anillo + q1). El cuaderno compara aparte el campo del anillo solo con la fórmula del eje $E=\\dfrac{kQz}{(R^2+z^2)^{3/2}}$; para que la sonda marque solo el anillo, oculta q1 con su casilla.',
    objetos: [
      { id: 'A1', tipo: 'anillo', visible: true, props: { lambda: 20e-9, R: 0.04, c: [0, 0, 0], n: [0, 0, 1] } },
      q('q1', -1e-9, [0, 0, 0.06]),
      sonda('P1', [0, 0, 0.03]),
      gauss('G1', 'cubo', 0.1, [0, 0, 0]),
    ],
  },
  capacitor: {
    texto: 'Capacitor de placas',
    descripcion: 'Dos placas de 12 cm × 12 cm con ±300 nC/m², separadas 4 cm. El plano de corte muestra V entre las placas y el voltímetro mide la diferencia de potencial; el capacitor ideal (placas infinitas) daría $V=\\sigma d/\\varepsilon_0\\approx 1{,}29\\ \\mathrm{kV}$ entre las puntas (3,8 cm). Con placas de 12 cm separadas 4 cm el efecto de borde es grande: se mide cerca de un 30 % menos. Agranda las placas (a = b = 40 cm) y el valor se acerca al ideal.',
    objetos: [
      { id: 'L1', tipo: 'plano', visible: true, props: { sigma: 300e-9, a: 0.12, b: 0.12, c: [0, 0, 0.02], n: [0, 0, 1] } },
      { id: 'L2', tipo: 'plano', visible: true, props: { sigma: -300e-9, a: 0.12, b: 0.12, c: [0, 0, -0.02], n: [0, 0, 1] } },
      { id: 'M1', tipo: 'voltimetro', visible: true, props: { a: [0, 0, 0.019], b: [0, 0, -0.019] } },
      { id: 'K1', tipo: 'corte', visible: true, props: { plano: 'xz', magnitud: 'V', tam: 0.2, c: [0, 0, 0] } },
      gauss('G1', 'cubo', 0.04, [0.02, 0.02, 0.02]),
    ],
  },
  cascaron: {
    texto: 'Esfera dentro de un cascarón',
    descripcion: 'Una esfera con +4 nC en su volumen dentro de un cascarón con −4 nC. Fuera del cascarón E = 0 (la carga total es cero); entre los dos, E = kQ/r². Mueve la superficie gaussiana G1 entre ellos y afuera.',
    objetos: [
      { id: 'E1', tipo: 'esfera', visible: true, props: { Q: 4e-9, R: 0.02, reparto: 'volumen', c: [0, 0, 0] } },
      { id: 'E2', tipo: 'esfera', visible: true, props: { Q: -4e-9, R: 0.06, reparto: 'superficie', c: [0, 0, 0] } },
      gauss('G1', 'esfera', 0.04, [0, 0, 0]),
      sonda('P1', [0.04, 0, 0]),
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
    descripcion: 'Un segmento de 12 cm con λ = 15 nC/m y una carga negativa. El cubo gaussiano corta la línea: $Q_{enc}$ es solo el tramo que queda dentro.',
    objetos: [
      { id: 's1', tipo: 'segmento', visible: true, props: { lambda: 15e-9, a: [-0.06, 0, 0], b: [0.06, 0, 0] } },
      q('q1', -2e-9, [0, 0.05, 0.02]),
      gauss('G1', 'cubo', 0.06, [0.02, 0, 0]),
      sonda('P1', [0, -0.03, 0]),
    ],
  },
};
