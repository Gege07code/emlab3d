// Plano de corte: mapa de color de V o de |E| con isolíneas, en un plano xy, xz o yz.
import { vecCm, largo, P_POS, P_LARGO, suma } from './comun.js';

export default {
  tipo: 'corte', prefijo: 'K', nombre: 'Plano de corte (mapa)', comando: 'Corte', vista: true,
  props: [
    { clave: 'plano', etiqueta: 'Orientación', clase: 'orientacion', opciones: [{ valor: 'xy', texto: 'Horizontal (xy)' }, { valor: 'xz', texto: 'Vertical (xz)' }, { valor: 'yz', texto: 'Vertical (yz)' }] },
    { clave: 'magnitud', etiqueta: 'Magnitud', clase: 'magnitud', opciones: [{ valor: 'V', texto: 'Potencial V' }, { valor: 'E', texto: 'Campo |E|' }, { valor: 'B', texto: 'Campo |B|' }] },
    P_LARGO('tam', 'Tamaño', 60),
    P_POS('c', 'Centro'),
  ],
  defecto: () => ({ plano: 'xy', magnitud: 'V', tam: 0.24, c: [0, 0, 0] }),
  resumen: (o) => `${o.props.magnitud === 'V' ? 'V' : `|${o.props.magnitud}|`} en el plano ${o.props.plano}, ${largo(o.props.tam)} de lado, centro ${vecCm(o.props.c)}`,
  posicion: (o) => o.props.c,
  desplazar: (o, d) => ({ c: suma(o.props.c, d) }),
};
