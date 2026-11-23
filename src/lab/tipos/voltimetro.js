// Voltímetro de dos puntas: V_AB = V(A) − V(B), verificado con −∫E·dl de A a B.
import { vecCm, P_POS, suma, medio } from './comun.js';

export default {
  tipo: 'voltimetro', prefijo: 'M', nombre: 'Voltímetro de dos puntas', comando: 'Voltimetro', instrumento: true,
  props: [P_POS('a', 'Punta A (+)'), P_POS('b', 'Punta B (−)')],
  defecto: () => ({ a: [-0.05, -0.05, 0], b: [0.05, -0.05, 0] }),
  resumen: (o) => `A ${vecCm(o.props.a)}, B ${vecCm(o.props.b)}`,
  posicion: (o) => medio(o.props.a, o.props.b),
  desplazar: (o, d) => ({ a: suma(o.props.a, d), b: suma(o.props.b, d) }),
};
