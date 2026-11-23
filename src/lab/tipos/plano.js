// Plano rectangular finito con densidad superficial uniforme σ (segmentos exactos integrados).
import { vecCm, densidadSup, carga, largo, P_POS, P_SIGMA, P_NORMAL, P_LARGO, suma } from './comun.js';

export default {
  tipo: 'plano', prefijo: 'L', nombre: 'Plano de carga (rectángulo)', comando: 'Plano', fuente: true,
  props: [P_SIGMA, P_LARGO('a', 'Ancho a', 60), P_LARGO('b', 'Alto b', 60), P_POS('c', 'Centro'), P_NORMAL('Normal')],
  defecto: () => ({ sigma: 200e-9, a: 0.1, b: 0.1, c: [0, 0, 0], n: [0, 0, 1] }),
  fuentes: (o) => [{ tipo: 'plano', c: o.props.c, n: o.props.n, a: o.props.a, b: o.props.b, sigma: o.props.sigma }],
  resumen: (o) => `σ = ${densidadSup(o.props.sigma)}, ${largo(o.props.a)} × ${largo(o.props.b)}, centro ${vecCm(o.props.c)} (Q = ${carga(o.props.a * o.props.b * o.props.sigma)})`,
  posicion: (o) => o.props.c,
  desplazar: (o, d) => ({ c: suma(o.props.c, d) }),
};
