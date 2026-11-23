// Bobina dibujada a mano: poligonal cerrada que el usuario traza con el ratón (o el dedo).
import { corriente, P_CORRIENTE, suma, vecCm } from './comun.js';

const centroide = (pts) => [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length);

export default {
  tipo: 'bobina', prefijo: 'W', nombre: 'Bobina dibujada a mano', comando: 'Bobina', corriente: true, fuente: true,
  props: [P_CORRIENTE],
  defecto: () => ({ I: 5, puntos: [[0.04, 0, 0], [0, 0.04, 0], [-0.04, 0, 0], [0, -0.04, 0]] }),
  circuitos: (o) => [{ tipo: 'bobina', puntos: o.props.puntos, I: o.props.I }],
  resumen: (o) => `I = ${corriente(o.props.I)}, ${o.props.puntos.length} puntos, centro ${vecCm(centroide(o.props.puntos))}`,
  posicion: (o) => centroide(o.props.puntos),
  desplazar: (o, d) => ({ puntos: o.props.puntos.map((p) => suma(p, d)) }),
};
