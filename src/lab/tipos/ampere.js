// Lazo de Ampère vivo: compara ∮B·dl (numérico) con μ₀·I_enc (I_enc contada por geometría).
import { vecCm, largo, P_POS, P_NORMAL, P_LARGO, suma } from './comun.js';

export default {
  tipo: 'ampere', prefijo: 'Am', nombre: 'Lazo de Ampère', comando: 'Ampere', ley: true,
  props: [
    { clave: 'forma', etiqueta: 'Forma', clase: 'formaLazo', opciones: [{ valor: 'circulo', texto: 'Círculo' }, { valor: 'rectangulo', texto: 'Rectángulo' }] },
    P_LARGO('R', 'Radio (círculo)'), P_LARGO('a', 'Ancho (rectángulo)'), P_LARGO('b', 'Alto (rectángulo)'),
    P_POS('c', 'Centro'), P_NORMAL('Normal (sentido de recorrido)'),
  ],
  defecto: () => ({ forma: 'circulo', R: 0.04, a: 0.06, b: 0.04, c: [0, 0, 0], n: [0, 0, 1] }),
  lazo: (o) => (o.props.forma === 'rectangulo'
    ? { tipo: 'rectangulo', c: o.props.c, n: o.props.n, a: o.props.a, b: o.props.b }
    : { tipo: 'circulo', c: o.props.c, n: o.props.n, R: o.props.R }),
  resumen: (o) => `${o.props.forma === 'rectangulo' ? `rectángulo ${largo(o.props.a)} × ${largo(o.props.b)}` : `círculo de radio ${largo(o.props.R)}`}, centro ${vecCm(o.props.c)}`,
  posicion: (o) => o.props.c,
  desplazar: (o, d) => ({ c: suma(o.props.c, d) }),
};
