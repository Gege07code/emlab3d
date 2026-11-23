// Anillo de carga uniforme (fórmula exacta con integrales elípticas en fisica/cargas3d.js).
import { vecCm, densidad, carga, largo, P_POS, P_LAMBDA, suma } from './comun.js';

export default {
  tipo: 'anillo', prefijo: 'A', nombre: 'Anillo de carga', comando: 'Anillo', fuente: true,
  props: [
    P_LAMBDA,
    { clave: 'R', etiqueta: 'Radio R', unidad: 'cm', factor: 0.01, min: 0.5, max: 20, paso: 0.1 },
    P_POS('c', 'Centro'),
    { clave: 'n', etiqueta: 'Normal (eje)', vector: true, unidad: '', factor: 1 },
  ],
  defecto: () => ({ lambda: 20e-9, R: 0.04, c: [0, 0, 0], n: [0, 0, 1] }),
  fuentes: (o) => [{ tipo: 'anillo', c: o.props.c, n: o.props.n, R: o.props.R, lambda: o.props.lambda }],
  resumen: (o) => `λ = ${densidad(o.props.lambda)}, R = ${largo(o.props.R)}, centro ${vecCm(o.props.c)} (Q = ${carga(2 * Math.PI * o.props.R * o.props.lambda)})`,
  posicion: (o) => o.props.c,
  desplazar: (o, d) => ({ c: suma(o.props.c, d) }),
};
