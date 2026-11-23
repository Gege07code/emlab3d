// Hilo recto con corriente. Es parte de un circuito CERRADO: vuelve por un tramo lejano (a 1 m),
// porque la ley de Ampère solo vale para corrientes que se cierran.
import { vecCm, corriente, P_POS, P_CORRIENTE, suma, medio } from './comun.js';

export default {
  tipo: 'hilo', prefijo: 'H', nombre: 'Hilo recto (circuito cerrado)', comando: 'Hilo', corriente: true, fuente: true,
  props: [P_CORRIENTE, P_POS('a', 'Extremo A'), P_POS('b', 'Extremo B')],
  defecto: () => ({ I: 5, a: [0, 0, -0.15], b: [0, 0, 0.15] }),
  circuitos: (o) => [{ tipo: 'hilo', a: o.props.a, b: o.props.b, I: o.props.I, retorno: 1 }],
  resumen: (o) => `I = ${corriente(o.props.I)} de ${vecCm(o.props.a)} a ${vecCm(o.props.b)} (vuelve a 1 m)`,
  posicion: (o) => medio(o.props.a, o.props.b),
  desplazar: (o, d) => ({ a: suma(o.props.a, d), b: suma(o.props.b, d) }),
};
