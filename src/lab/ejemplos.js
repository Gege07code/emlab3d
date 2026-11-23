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
  hilos: {
    texto: 'Dos hilos y Ampère',
    descripcion: 'Dos hilos paralelos con 6 A y −3 A. El lazo de Ampère Am1 rodea solo a H1: arrástralo para encerrar también a H2 (o a ninguno) y compara $\\oint \\vec B\\cdot d\\vec l$ con $\\mu_0 I_{enc}$. Las brújulas muestran cómo B rodea a cada hilo.',
    objetos: [
      { id: 'H1', tipo: 'hilo', visible: true, props: { I: 6, a: [-0.04, 0, -0.15], b: [-0.04, 0, 0.15] } },
      { id: 'H2', tipo: 'hilo', visible: true, props: { I: -3, a: [0.04, 0, -0.15], b: [0.04, 0, 0.15] } },
      { id: 'Am1', tipo: 'ampere', visible: true, props: { forma: 'circulo', R: 0.03, a: 0.06, b: 0.04, c: [-0.04, 0, 0.03], n: [0, 0, 1] } },
      { id: 'Bj1', tipo: 'brujula', visible: true, props: { rejilla: '9', tam: 0.2, p: [0, 0, -0.04] } },
    ],
  },
  solenoide: {
    texto: 'Solenoide y brújulas',
    descripcion: 'Un solenoide de 30 vueltas con 2 A. Dentro el campo es casi uniforme, $B\\approx\\mu_0 nI$; afuera se parece al de un imán de barra. La sonda P1 está en el centro y el lazo Am1 corta las vueltas de un lado: encierra $N I = 60$ A.',
    objetos: [
      { id: 'N1', tipo: 'solenoide', visible: true, props: { I: 2, N: 30, R: 0.02, L: 0.1, c: [0, 0, 0], n: [1, 0, 0] } },
      sonda('P1', [0, 0, 0]),
      { id: 'Am1', tipo: 'ampere', visible: true, props: { forma: 'rectangulo', R: 0.04, a: 0.03, b: 0.16, c: [0, 0.02, 0], n: [0, 0, 1] } },
      { id: 'Bj1', tipo: 'brujula', visible: true, props: { rejilla: '9', tam: 0.22, p: [0, 0, -0.04] } },
    ],
  },
  iman: {
    texto: 'Imán y brújulas',
    descripcion: 'Un imán de neodimio (Br = 1,2 T) con una rejilla de brújulas debajo. Arrastra el imán y mira cómo giran las agujas. El simulador lo trata como su corriente superficial equivalente $K = M = B_r/\\mu_0$.',
    objetos: [
      { id: 'Im1', tipo: 'iman', visible: true, props: { Br: 1.2, R: 0.01, L: 0.04, c: [0, 0, 0], n: [1, 0, 0] } },
      { id: 'Bj1', tipo: 'brujula', visible: true, props: { rejilla: '9', tam: 0.2, p: [0, 0, -0.03] } },
      sonda('P1', [0.04, 0, 0]),
    ],
  },
  imanEspira: {
    texto: 'Imán que atraviesa una espira',
    descripcion: 'Un imán oscila a lo largo del eje de una espira de 100 vueltas. Mira en la pestaña Gráficas cómo $\\Phi(t)$ sube y baja, y cómo $\\varepsilon=-d\\Phi/dt$ da dos pulsos de signo opuesto cada vez que el imán entra y sale. Las flechas amarillas muestran el sentido de la corriente inducida (ley de Lenz).',
    objetos: [
      { id: 'Im1', tipo: 'iman', visible: true, props: { Br: 1.2, R: 0.008, L: 0.04, c: [0, 0, 0], n: [0, 0, 1], movimiento: 'oscila', amplitud: 0.08, frec: 0.4 } },
      { id: 'F1', tipo: 'faraday', visible: true, props: { N: 100, R: 0.025, Rres: 2, girar: 'no', frec: 0.5, c: [0, 0, 0], n: [0, 0, 1] } },
    ],
  },
  generador: {
    texto: 'Generador: espira que gira',
    descripcion: 'Una espira de 50 vueltas gira a 1 Hz dentro de un solenoide largo (B casi uniforme). La FEM es senoidal, $\\varepsilon=NBA\\omega\\,\\mathrm{sen}\\,\\omega t$: así funciona un alternador.',
    objetos: [
      { id: 'N1', tipo: 'solenoide', visible: true, props: { I: 5, regimen: 'continua', frec: 0.5, N: 80, R: 0.05, L: 0.24, c: [0, 0, 0], n: [1, 0, 0] } },
      { id: 'F1', tipo: 'faraday', visible: true, props: { N: 50, R: 0.025, Rres: 1, girar: 'si', frec: 1, c: [0, 0, 0], n: [1, 0, 0] } },
      sonda('P1', [0.06, 0, 0.06]),
    ],
  },
  helice: {
    texto: 'Electrón en un solenoide',
    descripcion: 'Un electrón entra con velocidad oblicua en el campo casi uniforme de un solenoide: gira con radio $r=mv_\\perp/(|q|B)$ y avanza a lo largo del eje, describiendo una hélice. Pulsa «▶ Lanzar partículas» (panel Dinámica). El cuaderno comprueba que la energía se conserva (B no hace trabajo).',
    objetos: [
      { id: 'N1', tipo: 'solenoide', visible: true, props: { I: 8, regimen: 'continua', frec: 0.5, N: 40, R: 0.06, L: 0.3, c: [0, 0, 0], n: [1, 0, 0] } },
      { id: 'p1', tipo: 'particula', visible: true, props: { especie: 'electron', q: 10e-9, m: 1e-3, p: [-0.1, 0, 0], v: [1.5e6, 4e6, 0] } },
    ],
  },
  transformador: {
    texto: 'Transformador (corriente alterna)',
    descripcion: 'Un solenoide con corriente alterna de 0,5 Hz (primario) y una espira de 200 vueltas alrededor (secundario). La FEM del secundario es $\\varepsilon=-M\\,dI/dt$; el cuaderno calcula la inductancia mutua $M$ de dos formas (Neumann) y comprueba que $M_{12}=M_{21}$.',
    objetos: [
      { id: 'N1', tipo: 'solenoide', visible: true, props: { I: 3, regimen: 'alterna', frec: 0.5, N: 60, R: 0.02, L: 0.12, c: [0, 0, 0], n: [0, 0, 1] } },
      { id: 'F1', tipo: 'faraday', visible: true, props: { N: 200, R: 0.035, Rres: 5, girar: 'no', frec: 0.5, c: [0, 0, 0.02], n: [0, 0, 1] } },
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
