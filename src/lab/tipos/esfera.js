// Esfera cargada: carga Q en su superficie (cascarón) o repartida en su volumen.
import { vecCm, carga, largo, P_POS, P_CARGA, P_LARGO, suma } from './comun.js';

export default {
  tipo: 'esfera', prefijo: 'E', nombre: 'Esfera de carga', comando: 'Esfera', fuente: true,
  props: [
    { ...P_CARGA, clave: 'Q', etiqueta: 'Carga total Q' },
    P_LARGO('R', 'Radio R'),
    { clave: 'reparto', etiqueta: 'Carga repartida en', clase: 'reparto', opciones: [{ valor: 'superficie', texto: 'la superficie (cascarón)' }, { valor: 'volumen', texto: 'el volumen (uniforme)' }] },
    P_POS('c', 'Centro'),
  ],
  defecto: () => ({ Q: 3e-9, R: 0.03, reparto: 'volumen', c: [0, 0, 0] }),
  fuentes: (o) => [{ tipo: 'esfera', c: o.props.c, R: o.props.R, Q: o.props.Q, volumen: o.props.reparto === 'volumen' }],
  resumen: (o) => `Q = ${carga(o.props.Q)} en ${o.props.reparto === 'volumen' ? 'el volumen' : 'la superficie'}, R = ${largo(o.props.R)}, centro ${vecCm(o.props.c)}`,
  posicion: (o) => o.props.c,
  desplazar: (o, d) => ({ c: suma(o.props.c, d) }),
};
