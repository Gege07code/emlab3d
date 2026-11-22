// Utilidades compartidas por las escenas.

import * as THREE from 'three';
import { crearHalo } from '../visual/objetos.js';

const mezcla = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rampa3 = (c0, c1, c2) => (t) => (t < 0.5 ? mezcla(c0, c1, t * 2) : mezcla(c1, c2, (t - 0.5) * 2));

/** Rampa de color del campo eléctrico (débil → fuerte). */
export const rampaE = rampa3([0.32, 0.1, 0.07], [1.0, 0.45, 0.24], [1.0, 0.9, 0.72]);
/** Rampa de color del campo magnético. */
export const rampaB = rampa3([0.05, 0.16, 0.3], [0.22, 0.72, 0.97], [0.86, 0.97, 1.0]);
/** Rampa de color de energía (Poynting). */
export const rampaS = rampa3([0.3, 0.2, 0.02], [0.98, 0.75, 0.14], [1.0, 0.96, 0.78]);

/** Sonda de medición: esfera blanca pequeña con anillo y halo. */
export function crearSonda(color = 0xffffff, radio = 0.18) {
  const g = new THREE.Group();
  const esfera = new THREE.Mesh(
    new THREE.SphereGeometry(radio, 24, 16),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, roughness: 0.3 }),
  );
  const anillo = new THREE.Mesh(
    new THREE.TorusGeometry(radio * 1.9, radio * 0.16, 8, 40),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8 }),
  );
  g.add(esfera, anillo, crearHalo(color, radio * 6, 0.35));
  g.userData.anillo = anillo;
  return g;
}

/** Limita la frecuencia con que se ejecuta una función costosa (como máximo una vez por cuadro). */
export function porCuadro(fn) {
  let pendiente = false;
  return (...args) => {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => { pendiente = false; fn(...args); });
  };
}

/** Texto del reloj de simulación. */
export function textoTiempo(t, escala, unidad = 's') {
  const f = (v) => v.toFixed(v < 10 ? 2 : 1).replace('.', ',');
  return `t = ${f(t)} ${unidad}${escala && escala !== 1 ? `   ·   cámara ${escala > 1 ? 'rápida' : 'lenta'} ×${String(escala).replace('.', ',')}` : ''}`;
}

/** Disco translúcido con borde (para superficies de Gauss, espiras, etc.). */
export function crearAnilloSuperficie(radio, color, opacidad = 0.12) {
  const g = new THREE.Group();
  const disco = new THREE.Mesh(
    new THREE.CircleGeometry(radio, 64),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacidad, side: THREE.DoubleSide, depthWrite: false }),
  );
  const borde = new THREE.Mesh(
    new THREE.TorusGeometry(radio, 0.02, 6, 96),
    new THREE.MeshBasicMaterial({ color }),
  );
  g.add(disco, borde);
  return g;
}
