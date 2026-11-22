// Tema visual (claro u oscuro). La interfaz lo toma de las variables CSS; la escena 3D y las
// gráficas en canvas leen los colores de aquí al crearse. Al cambiar el tema se recarga la escena.

const CLAVE = 'emlab3d.tema';

function leerGuardado() {
  try { return localStorage.getItem(CLAVE); } catch { return null; }
}

const oyentes = new Set();

/**
 * Colores con significado que las escenas escriben en hexadecimal (pensados para fondo oscuro)
 * y la variable CSS que los reemplaza según el tema. Así el rojo de E, el azul de B, etc.,
 * tienen buen contraste en ambos temas sin tocar cada escena.
 */
const EQUIVALENCIAS = {
  '#ffffff': '--tinta', '#fff': '--tinta', '#e6edf5': '--tinta', '#e7edf5': '--tinta',
  '#5eead4': '--acento', '#2dd4bf': '--acento',
  '#ff7a45': '--e', '#38bdf8': '--b', '#fbbf24': '--s',
  '#ffd2bd': '--e-suave', '#7dd3fc': '--b-suave', '#fde68a': '--s',
  '#ff4d5e': '--pos', '#4d8bff': '--neg',
  '#34d399': '--ok', '#f87171': '--alerta',
};

export const tema = {
  actual: leerGuardado() === 'oscuro' ? 'oscuro' : 'claro',
  get claro() { return this.actual === 'claro'; },

  fijar(nombre) {
    this.actual = nombre === 'oscuro' ? 'oscuro' : 'claro';
    document.documentElement.dataset.tema = this.actual;
    try { localStorage.setItem(CLAVE, this.actual); } catch { /* sin almacenamiento */ }
    for (const f of oyentes) f(this.actual);
  },
  alternar() { this.fijar(this.claro ? 'oscuro' : 'claro'); },
  alCambiar(f) { oyentes.add(f); return () => oyentes.delete(f); },

  /** Valor de una variable CSS del tema actual (para canvas y Three.js). */
  css(nombre) {
    return getComputedStyle(document.documentElement).getPropertyValue(nombre).trim();
  },

  /** Traduce un color de la paleta original a su equivalente en el tema actual (texto CSS). */
  color(c) {
    if (typeof c !== 'string') return c;
    const v = EQUIVALENCIAS[c.toLowerCase()];
    return v ? this.css(v) || c : c;
  },
};

/** Igual que tema.color pero para colores numéricos de Three.js (0xff7a45). */
export function colorNum(n) {
  const hex = `#${n.toString(16).padStart(6, '0')}`;
  const v = EQUIVALENCIAS[hex];
  if (!v) return n;
  const c = tema.css(v);
  return c ? parseInt(c.slice(1), 16) : n;
}

document.documentElement.dataset.tema = tema.actual;
