// Guardar y compartir experimentos del laboratorio.
//   · Texto JSON versionado (archivo .json).
//   · Enlace: el JSON comprimido (deflate) y en base64url dentro de la URL: #lab=…
// Los números se redondean a 6 cifras significativas (más que la precisión de cualquier control)
// para que el enlace sea corto. Funciona en el navegador y en Node (CompressionStream es estándar).

import { Documento } from './documento.js';

const redondear = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? Number(v.toPrecision(6)) : 0;
  if (Array.isArray(v)) return v.map(redondear);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, redondear(x)]));
  return v;
};

/** Documento → texto JSON. */
export function aTexto(doc) { return JSON.stringify(redondear(doc.aDatos())); }

/** Texto JSON → lista de objetos validada (lanza un error con mensaje en español si no sirve). */
export function desdeTexto(texto) {
  let datos;
  try { datos = JSON.parse(texto); } catch { throw new Error('El texto no es JSON válido'); }
  return Documento.validar(datos);
}

const aBase64url = (bytes) => {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const desdeBase64url = (s) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};

async function transformar(bytes, flujo) {
  const s = new Blob([bytes]).stream().pipeThrough(flujo);
  return new Uint8Array(await new Response(s).arrayBuffer());
}

/** Documento → código para la URL (sin el «#lab=»). */
export async function aCodigo(doc) {
  const bytes = new TextEncoder().encode(aTexto(doc));
  if (typeof CompressionStream === 'undefined') return `j${aBase64url(bytes)}`;      // sin compresión
  return `z${aBase64url(await transformar(bytes, new CompressionStream('deflate-raw')))}`;
}

/** Código de la URL → lista de objetos validada. */
export async function desdeCodigo(codigo) {
  const tipo = codigo[0], cuerpo = codigo.slice(1);
  let bytes = desdeBase64url(cuerpo);
  if (tipo === 'z') bytes = await transformar(bytes, new DecompressionStream('deflate-raw'));
  else if (tipo !== 'j') throw new Error('Enlace de experimento no reconocido');
  return desdeTexto(new TextDecoder().decode(bytes));
}
