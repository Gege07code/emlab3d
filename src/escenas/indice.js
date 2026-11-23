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

export const GRUPOS = [
  { id: 'lab', titulo: 'Laboratorio libre' },
  { id: 'electro', titulo: 'Electrostática' },
  { id: 'magneto', titulo: 'Magnetostática y materiales' },
  { id: 'dinamica', titulo: 'Electrodinámica' },
  { id: 'ondas', titulo: 'Ondas electromagnéticas' },
  { id: 'bio', titulo: 'Bioelectromagnetismo' },
];

export const ESCENAS = [inicio, laboratorio, ondasfdtd, electrostatica, gauss, precipitador, magnetostatica, lorentz, circuitos, induccion, poynting, lineas, ondas, tms];

/** Ejercicios de las prácticas y del parcial que el simulador puede cargar. */
export const EJERCICIOS = [
  { id: 'P1-1', escena: 'electrostatica', titulo: 'Práctica 1 · Ej. 1: de Maxwell a Coulomb, potencial y trabajo' },
  { id: 'P1-2', escena: 'precipitador', titulo: 'Práctica 1 · Ej. 2: precipitador electrostático' },
  { id: 'P1-3', escena: 'gauss', titulo: 'Práctica 1 · Ej. 3: esfera con ρ = ρ₀(1 − r²/R²)', opciones: { distribucion: 'parabolica' } },
  { id: 'P1-4', escena: 'gauss', titulo: 'Práctica 1 · Ej. 4: cilindro con ρ = r/a', opciones: { distribucion: 'cilindro' } },
  { id: 'P1-5', escena: 'ondas', titulo: 'Práctica 1 · Ej. 5: superposición de ondas y Poynting' },
  { id: 'P2-1', escena: 'circuitos', titulo: 'Práctica 2 · Ej. 1: núcleo de tres columnas', opciones: { modelo: 'nucleo' } },
  { id: 'P2-2', escena: 'circuitos', titulo: 'Práctica 2 · Ej. 2: electroimán de herradura', opciones: { modelo: 'electroiman' } },
  { id: 'P2-3', escena: 'poynting', titulo: 'Práctica 2 · Ej. 3: balance de energía en un resistor' },
  { id: 'P2-4', escena: 'induccion', titulo: 'Práctica 2 · Ej. 4: espira con campo que se apaga', opciones: { modo: 'espira' } },
  { id: 'P2-5', escena: 'lineas', titulo: 'Práctica 2 · Ej. 5: línea de transmisión de 500 kV' },
  { id: 'Parcial', escena: 'circuitos', titulo: '2.º parcial: reluctancia del toroide', opciones: { modelo: 'toroide' } },
];
