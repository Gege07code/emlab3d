// Carga puntual.
import { vecCm, carga, P_POS, P_CARGA, suma } from './comun.js';

export default {
  tipo: 'carga', prefijo: 'q', nombre: 'Carga puntual', comando: 'Carga', fuente: true,
  props: [P_CARGA, P_POS()],
  defecto: () => ({ q: 2e-9, p: [0, 0, 0] }),
  fuentes: (o) => [{ tipo: 'puntual', p: o.props.p, q: o.props.q }],
  resumen: (o) => `${carga(o.props.q)} en ${vecCm(o.props.p)}`,
  posicion: (o) => o.props.p,
  desplazar: (o, d) => ({ p: suma(o.props.p, d) }),
};
