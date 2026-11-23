// Sonda: mide E, B y V en un punto (instrumento; no genera campo).
import { vecCm, P_POS, suma } from './comun.js';

export default {
  tipo: 'sonda', prefijo: 'P', nombre: 'Sonda E/B/V', comando: 'Sonda', instrumento: true,
  props: [P_POS()],
  defecto: () => ({ p: [0.06, -0.03, 0] }),
  resumen: (o) => `en ${vecCm(o.props.p)}`,
  posicion: (o) => o.props.p,
  desplazar: (o, d) => ({ p: suma(o.props.p, d) }),
};
