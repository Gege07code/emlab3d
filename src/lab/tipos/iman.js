// Imán cilíndrico de imanación uniforme: equivale a una corriente superficial K = M = Br/μ₀ en su
// cara lateral (fisica/corrientes3d.js). El polo norte está del lado al que apunta n.
import { vecCm, largo, P_POS, P_NORMAL, P_LARGO, suma } from './comun.js';
import { fmt } from '../../nucleo/formato.js';

export default {
  tipo: 'iman', prefijo: 'Im', nombre: 'Imán (cilíndrico)', comando: 'Iman', corriente: true, fuente: true,
  props: [{ clave: 'Br', etiqueta: 'Remanencia Br', unidad: 'T', factor: 1, min: 0.01, max: 1.5, paso: 0.01 }, P_LARGO('R', 'Radio R'), P_LARGO('L', 'Largo L'), P_POS('c', 'Centro'), P_NORMAL('Sentido S → N'),
    { clave: 'movimiento', etiqueta: 'Movimiento', clase: 'movimiento', opciones: [{ valor: 'quieto', texto: 'Quieto (arrástralo)' }, { valor: 'oscila', texto: 'Oscila a lo largo de su eje' }] },
    { clave: 'amplitud', etiqueta: 'Amplitud', unidad: 'cm', factor: 0.01, min: 0.5, max: 15, paso: 0.1 },
    { clave: 'frec', etiqueta: 'Frecuencia', unidad: 'Hz', factor: 1, min: 0.05, max: 3, paso: 0.05 },
  ],
  defecto: () => ({ movimiento: 'quieto', amplitud: 0.06, frec: 0.4, Br: 1.2, R: 0.01, L: 0.04, c: [0, 0, 0], n: [1, 0, 0] }),
  circuitos: (o) => [{ tipo: 'iman', c: o.props.c, n: o.props.n, R: o.props.R, L: o.props.L, Br: o.props.Br }],
  resumen: (o) => `Br = ${fmt(o.props.Br, 3)} T, R = ${largo(o.props.R)}, L = ${largo(o.props.L)}, centro ${vecCm(o.props.c)}`,
  posicion: (o) => o.props.c,
  desplazar: (o, d) => ({ c: suma(o.props.c, d) }),
};
