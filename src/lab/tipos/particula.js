// Partícula cargada que se lanza en el E y el B del experimento (integrador de Boris).
// Es una carga de PRUEBA: no se usa como fuente de los campos del experimento.
import { vecCm, P_POS, suma } from './comun.js';
import { fmtSI } from '../../nucleo/formato.js';
import { QE, ME, MP } from '../../fisica/constantes.js';

/** q [C] y m [kg] según la especie. */
export function cargaYMasa(o) {
  if (o.props.especie === 'electron') return { q: -QE, m: ME };
  if (o.props.especie === 'proton') return { q: QE, m: MP };
  return { q: o.props.q, m: o.props.m };
}

export default {
  tipo: 'particula', prefijo: 'p', nombre: 'Partícula cargada', comando: 'Particula', dinamica: true,
  props: [
    { clave: 'especie', etiqueta: 'Partícula', clase: 'especie', opciones: [{ valor: 'electron', texto: 'Electrón' }, { valor: 'proton', texto: 'Protón' }, { valor: 'bolita', texto: 'Bolita cargada (q y m a elección)' }] },
    { clave: 'q', etiqueta: 'Carga q (bolita)', unidad: 'nC', factor: 1e-9, min: -100, max: 100, paso: 0.1 },
    { clave: 'm', etiqueta: 'Masa m (bolita)', unidad: 'g', factor: 1e-3, min: 0.001, max: 100, paso: 0.001 },
    P_POS('p', 'Posición inicial'),
    { clave: 'v', etiqueta: 'Velocidad inicial', vector: true, unidad: 'm/s', factor: 1 },
  ],
  defecto: () => ({ especie: 'electron', q: 10e-9, m: 1e-3, p: [-0.06, 0, 0], v: [2e6, 0, 0] }),
  resumen: (o) => {
    const { q } = cargaYMasa(o);
    const v = Math.hypot(...o.props.v);
    return `${o.props.especie === 'electron' ? 'electrón' : o.props.especie === 'proton' ? 'protón' : `bolita de ${fmtSI(q, 'C', 3)}`} desde ${vecCm(o.props.p)}, v₀ = ${fmtSI(v, 'm/s', 3)}`;
  },
  posicion: (o) => o.props.p,
  desplazar: (o, d) => ({ p: suma(o.props.p, d) }),
};
