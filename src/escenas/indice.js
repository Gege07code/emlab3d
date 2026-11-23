// Registro de escenas, grupos temáticos y ejercicios del semestre.

import inicio from './inicio.js';
import electrostatica from './electrostatica.js';
import gauss from './gauss.js';
import magnetostatica from './magnetostatica.js';
import induccion from './induccion.js';
import ondas from './ondas.js';
import circuitos from './circuitos.js';
import poynting from './poynting.js';
import precipitador from './precipitador.js';
import tms from './tms.js';
import lorentz from './lorentz.js';
import lineas from './lineas.js';
import laboratorio from './laboratorio.js';
import ondasfdtd from './ondasfdtd.js';
import { NUM_EJ } from './ejercicios.js';

export const GRUPOS = [
  { id: 'lab', titulo: 'Laboratorio libre' },
  { id: 'electro', titulo: 'Electrostática' },
  { id: 'magneto', titulo: 'Magnetostática y materiales' },
  { id: 'dinamica', titulo: 'Electrodinámica' },
  { id: 'ondas', titulo: 'Ondas electromagnéticas' },
  { id: 'bio', titulo: 'Bioelectromagnetismo' },
];

export const ESCENAS = [inicio, laboratorio, ondasfdtd, electrostatica, gauss, precipitador, magnetostatica, lorentz, circuitos, induccion, poynting, lineas, ondas, tms];

/** Los 11 ejercicios de la asignatura que el simulador puede cargar (num = Ejercicio 1 … 11). */
export const EJERCICIOS = [
  { id: 'P1-1', escena: 'electrostatica', titulo: 'De Maxwell a Coulomb, potencial y trabajo' },
  { id: 'P1-2', escena: 'precipitador', titulo: 'Precipitador electrostático' },
  { id: 'P1-3', escena: 'gauss', titulo: 'Esfera con ρ = ρ₀(1 − r²/R²)', opciones: { distribucion: 'parabolica' } },
  { id: 'P1-4', escena: 'gauss', titulo: 'Cilindro con ρ = r/a', opciones: { distribucion: 'cilindro' } },
  { id: 'P1-5', escena: 'ondas', titulo: 'Superposición de ondas y Poynting' },
  { id: 'P2-1', escena: 'circuitos', titulo: 'Núcleo de tres columnas', opciones: { modelo: 'nucleo' } },
  { id: 'P2-2', escena: 'circuitos', titulo: 'Electroimán de herradura', opciones: { modelo: 'electroiman' } },
  { id: 'P2-3', escena: 'poynting', titulo: 'Balance de energía en un resistor' },
  { id: 'P2-4', escena: 'induccion', titulo: 'Espira con campo que se apaga', opciones: { modo: 'espira' } },
  { id: 'P2-5', escena: 'lineas', titulo: 'Línea de transmisión de 500 kV' },
  { id: 'Parcial', escena: 'circuitos', titulo: 'Reluctancia del toroide', opciones: { modelo: 'toroide' } },
].map((e) => ({ ...e, num: NUM_EJ[e.id] }));
