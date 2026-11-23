// «Abrir en el laboratorio»: convierte el experimento de una escena temática en un documento del
// laboratorio libre y lo abre (con el mismo mecanismo que un enlace compartido, #lab=…).

import { Documento } from './documento.js';
import { aCodigo } from './serializar.js';

/** objetos: lista de objetos del documento (en SI). */
export async function abrirEnLaboratorio(objetos) {
  const doc = new Documento();
  doc.objetos = Documento.validar({ formato: 'emlab3d-lab', objetos });
  location.hash = `lab=${await aCodigo(doc)}`;
}
