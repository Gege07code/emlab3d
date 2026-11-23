// Espira con corriente, circular o rectangular.
import { vecCm, corriente, largo, P_POS, P_CORRIENTE, P_NORMAL, P_LARGO, suma } from './comun.js';

export default {
  tipo: 'espira', prefijo: 'S', nombre: 'Espira con corriente', comando: 'Espira', corriente: true, fuente: true,
  props: [
    P_CORRIENTE,
    { clave: 'forma', etiqueta: 'Forma', clase: 'formaEspira', opciones: [{ valor: 'circular', texto: 'Circular' }, { valor: 'rectangular', texto: 'Rectangular' }] },
    P_LARGO('R', 'Radio R (circular)'), P_LARGO('a', 'Ancho a (rectangular)'), P_LARGO('b', 'Alto b (rectangular)'),
    { clave: 'regimen', etiqueta: 'Corriente', clase: 'regimen', opciones: [{ valor: 'continua', texto: 'Continua' }, { valor: 'alterna', texto: 'Alterna: I·sen(2πft)' }] },
    { clave: 'frec', etiqueta: 'Frecuencia (alterna)', unidad: 'Hz', factor: 1, min: 0.05, max: 5, paso: 0.05 },
    P_POS('c', 'Centro'), P_NORMAL(),
  ],
  defecto: () => ({ I: 5, regimen: 'continua', frec: 0.5, forma: 'circular', R: 0.04, a: 0.08, b: 0.05, c: [0, 0, 0], n: [0, 0, 1] }),
  circuitos: (o) => [o.props.forma === 'rectangular'
    ? { tipo: 'espiraRect', c: o.props.c, n: o.props.n, a: o.props.a, b: o.props.b, I: o.props.I }
    : { tipo: 'espira', c: o.props.c, n: o.props.n, R: o.props.R, I: o.props.I }],
  resumen: (o) => `I = ${corriente(o.props.I)}, ${o.props.forma === 'rectangular' ? `${largo(o.props.a)} × ${largo(o.props.b)}` : `R = ${largo(o.props.R)}`}, centro ${vecCm(o.props.c)}`,
  posicion: (o) => o.props.c,
  desplazar: (o, d) => ({ c: suma(o.props.c, d) }),
};
