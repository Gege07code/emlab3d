// Segmento recto con densidad lineal de carga uniforme λ (fórmula cerrada en fisica/cargas3d.js).
import { vecCm, densidad, carga, P_POS, P_LAMBDA, suma, resta, medio } from './comun.js';

export default {
  tipo: 'segmento', prefijo: 's', nombre: 'Línea de carga (segmento)', comando: 'Segmento', fuente: true,
  props: [P_LAMBDA, P_POS('a', 'Extremo A'), P_POS('b', 'Extremo B')],
  defecto: () => ({ lambda: 20e-9, a: [-0.04, 0, 0], b: [0.04, 0, 0] }),
  fuentes: (o) => [{ tipo: 'segmento', a: o.props.a, b: o.props.b, lambda: o.props.lambda }],
  resumen: (o) => {
    const L = Math.hypot(...resta(o.props.b, o.props.a));
    return `λ = ${densidad(o.props.lambda)}, de ${vecCm(o.props.a)} a ${vecCm(o.props.b)} (Q = ${carga(o.props.lambda * L)})`;
  },
  posicion: (o) => medio(o.props.a, o.props.b),
  desplazar: (o, d) => ({ a: suma(o.props.a, d), b: suma(o.props.b, d) }),
};
