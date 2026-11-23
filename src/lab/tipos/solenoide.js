// Solenoide: hélice real de N vueltas (no una lámina ideal), cerrada por un tramo recto lateral.
import { vecCm, corriente, largo, P_POS, P_CORRIENTE, P_NORMAL, P_LARGO, suma } from './comun.js';

export default {
  tipo: 'solenoide', prefijo: 'N', nombre: 'Solenoide', comando: 'Solenoide', corriente: true, fuente: true,
  props: [P_CORRIENTE, { clave: 'N', etiqueta: 'Número de vueltas N', unidad: '', factor: 1, min: 1, max: 200, paso: 1 }, P_LARGO('R', 'Radio R'), P_LARGO('L', 'Largo L', 60), P_POS('c', 'Centro'), P_NORMAL('Eje'),
    { clave: 'regimen', etiqueta: 'Corriente', clase: 'regimen', opciones: [{ valor: 'continua', texto: 'Continua' }, { valor: 'alterna', texto: 'Alterna: I·sen(2πft)' }] },
    { clave: 'frec', etiqueta: 'Frecuencia (alterna)', unidad: 'Hz', factor: 1, min: 0.05, max: 5, paso: 0.05 },
  ],
  defecto: () => ({ I: 2, regimen: 'continua', frec: 0.5, N: 30, R: 0.02, L: 0.1, c: [0, 0, 0], n: [0, 0, 1] }),
  circuitos: (o) => [{ tipo: 'solenoide', c: o.props.c, n: o.props.n, R: o.props.R, L: o.props.L, N: Math.max(1, Math.round(o.props.N)), I: o.props.I }],
  resumen: (o) => `${Math.round(o.props.N)} vueltas, I = ${corriente(o.props.I)}, R = ${largo(o.props.R)}, L = ${largo(o.props.L)}, centro ${vecCm(o.props.c)}`,
  posicion: (o) => o.props.c,
  desplazar: (o, d) => ({ c: suma(o.props.c, d) }),
};
