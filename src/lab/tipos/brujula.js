// Brújula: una aguja que gira (con amortiguamiento) hasta alinearse con B. Con «rejilla», muchas.
import { vecCm, largo, P_POS, P_LARGO, suma } from './comun.js';

export default {
  tipo: 'brujula', prefijo: 'Bj', nombre: 'Brújulas', comando: 'Brujula', instrumento: true,
  props: [
    { clave: 'rejilla', etiqueta: 'Cantidad', clase: 'rejilla', opciones: [{ valor: '1', texto: 'Una brújula' }, { valor: '5', texto: 'Rejilla 5 × 5' }, { valor: '9', texto: 'Rejilla 9 × 9' }] },
    P_LARGO('tam', 'Lado de la rejilla', 60),
    P_POS('p', 'Centro'),
  ],
  defecto: () => ({ rejilla: '1', tam: 0.16, p: [0.05, 0.03, 0] }),
  resumen: (o) => (o.props.rejilla === '1' ? `en ${vecCm(o.props.p)}` : `rejilla ${o.props.rejilla} × ${o.props.rejilla} de ${largo(o.props.tam)}, centro ${vecCm(o.props.p)}`),
  posicion: (o) => o.props.p,
  desplazar: (o, d) => ({ p: suma(o.props.p, d) }),
};
