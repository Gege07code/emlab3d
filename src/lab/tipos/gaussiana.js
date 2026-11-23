// Superficie gaussiana viva: compara ∯E·dA (numérico) con Q_enc/ε₀ (geométrico) en tiempo real.
import { vecCm, largo, P_POS, suma } from './comun.js';

export default {
  tipo: 'gaussiana', prefijo: 'G', nombre: 'Superficie gaussiana', comando: 'Gauss', ley: true,
  props: [
    { clave: 'forma', etiqueta: 'Forma', clase: 'forma', opciones: [{ valor: 'esfera', texto: 'Esfera' }, { valor: 'cubo', texto: 'Cubo' }] },
    { clave: 'tam', etiqueta: 'Radio (esfera) o lado (cubo)', unidad: 'cm', factor: 0.01, min: 0.5, max: 30, paso: 0.1 },
    P_POS('c', 'Centro'),
  ],
  defecto: () => ({ forma: 'esfera', tam: 0.05, c: [0, 0, 0] }),
  superficie: (o) => (o.props.forma === 'cubo'
    ? { tipo: 'cubo', c: o.props.c, lado: o.props.tam }
    : { tipo: 'esfera', c: o.props.c, r: o.props.tam }),
  resumen: (o) => `${o.props.forma === 'cubo' ? 'cubo de lado' : 'esfera de radio'} ${largo(o.props.tam)}, centro ${vecCm(o.props.c)}`,
  posicion: (o) => o.props.c,
  desplazar: (o, d) => ({ c: suma(o.props.c, d) }),
};
