// Disco con densidad superficial uniforme σ (anillos exactos integrados en fisica/cargas3d.js).
import { vecCm, densidadSup, carga, largo, P_POS, P_SIGMA, P_NORMAL, P_LARGO, suma } from './comun.js';

export default {
  tipo: 'disco', prefijo: 'D', nombre: 'Disco de carga', comando: 'Disco', fuente: true,
  props: [P_SIGMA, P_LARGO('R', 'Radio R'), P_POS('c', 'Centro'), P_NORMAL()],
  defecto: () => ({ sigma: 200e-9, R: 0.04, c: [0, 0, 0], n: [0, 0, 1] }),
  fuentes: (o) => [{ tipo: 'disco', c: o.props.c, n: o.props.n, R: o.props.R, sigma: o.props.sigma }],
  resumen: (o) => `σ = ${densidadSup(o.props.sigma)}, R = ${largo(o.props.R)}, centro ${vecCm(o.props.c)} (Q = ${carga(Math.PI * o.props.R ** 2 * o.props.sigma)})`,
  posicion: (o) => o.props.c,
  desplazar: (o, d) => ({ c: suma(o.props.c, d) }),
};
