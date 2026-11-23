// Utilidades compartidas por las definiciones de tipos de objeto (sin Three.js).
import { fmt, fmtSI } from '../../nucleo/formato.js';

/** Vector en cm con coma decimal: «(1; 0; 2,5) cm». */
export const vecCm = (p) => `(${p.map((v) => fmt(v * 100, 3)).join('; ')}) cm`;
export const carga = (q) => fmtSI(q, 'C', 3);
export const densidad = (l) => fmtSI(l, 'C/m', 3);
export const largo = (m) => (Math.abs(m) >= 1 ? `${fmt(m, 3)} m` : `${fmt(m * 100, 3)} cm`);
export const suma = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const resta = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const medio = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

// Descriptores de propiedades para el editor: factor = valor SI de una unidad mostrada.
export const P_POS = (clave = 'p', etiqueta = 'Posición') => ({ clave, etiqueta, vector: true, unidad: 'cm', factor: 0.01 });
export const P_CARGA = { clave: 'q', etiqueta: 'Carga q', unidad: 'nC', factor: 1e-9, min: -20, max: 20, paso: 0.1 };
export const P_LAMBDA = { clave: 'lambda', etiqueta: 'Densidad lineal λ', unidad: 'nC/m', factor: 1e-9, min: -200, max: 200, paso: 1 };
