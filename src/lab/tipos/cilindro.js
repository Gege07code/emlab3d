// Cilindro finito con carga en su superficie lateral (densidad σ; anillos exactos integrados).
import { vecCm, densidadSup, carga, largo, P_POS, P_SIGMA, P_NORMAL, P_LARGO, suma } from './comun.js';

export default {
  tipo: 'cilindro', prefijo: 'C', nombre: 'Cilindro de carga (superficie lateral)', comando: 'Cilindro', fuente: true,
  props: [P_SIGMA, P_LARGO('R', 'Radio R'), P_LARGO('L', 'Largo L', 60), P_POS('c', 'Centro'), P_NORMAL('Eje')],
  defecto: () => ({ sigma: 200e-9, R: 0.02, L: 0.1, c: [0, 0, 0], n: [0, 0, 1] }),
  fuentes: (o) => [{ tipo: 'cilindro', c: o.props.c, n: o.props.n, R: o.props.R, L: o.props.L, sigma: o.props.sigma }],
  resumen: (o) => `σ = ${densidadSup(o.props.sigma)}, R = ${largo(o.props.R)}, L = ${largo(o.props.L)}, centro ${vecCm(o.props.c)} (Q = ${carga(2 * Math.PI * o.props.R * o.props.L * o.props.sigma)})`,
  posicion: (o) => o.props.c,
  desplazar: (o, d) => ({ c: suma(o.props.c, d) }),
};
