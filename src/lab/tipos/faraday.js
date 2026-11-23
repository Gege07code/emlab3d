// Espira de Faraday viva: mide Φ (por dos métodos) y la FEM inducida ε = −dΦ/dt mientras se la
// arrastra o gira, o mientras cambian los campos (imán que se mueve, corriente alterna).
import { vecCm, largo, P_POS, P_NORMAL, P_LARGO, suma } from './comun.js';
import { fmt } from '../../nucleo/formato.js';

export default {
  tipo: 'faraday', prefijo: 'F', nombre: 'Espira de Faraday', comando: 'Faraday', ley: true,
  props: [
    { clave: 'N', etiqueta: 'Número de vueltas N', unidad: '', factor: 1, min: 1, max: 500, paso: 1 },
    P_LARGO('R', 'Radio R'),
    { clave: 'Rres', etiqueta: 'Resistencia del circuito', unidad: 'Ω', factor: 1, min: 0.01, max: 1000, paso: 0.01 },
    { clave: 'girar', etiqueta: 'Movimiento', clase: 'girar', opciones: [{ valor: 'no', texto: 'Quieta (arrástrala)' }, { valor: 'si', texto: 'Gira sobre un diámetro' }] },
    { clave: 'frec', etiqueta: 'Frecuencia de giro', unidad: 'Hz', factor: 1, min: 0.05, max: 5, paso: 0.05 },
    P_POS('c', 'Centro'), P_NORMAL(),
  ],
  defecto: () => ({ N: 50, R: 0.03, Rres: 1, girar: 'no', frec: 0.5, c: [0, 0, 0.06], n: [0, 0, 1] }),
  espira: (o) => ({ c: o.props.c, n: o.props.n, R: o.props.R, N: Math.max(1, Math.round(o.props.N)) }),
  resumen: (o) => `${Math.round(o.props.N)} vueltas, R = ${largo(o.props.R)}, ${fmt(o.props.Rres, 3)} Ω, centro ${vecCm(o.props.c)}${o.props.girar === 'si' ? `, gira a ${fmt(o.props.frec, 3)} Hz` : ''}`,
  posicion: (o) => o.props.c,
  desplazar: (o, d) => ({ c: suma(o.props.c, d) }),
};
