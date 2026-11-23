// Registro de tipos de objeto del laboratorio. Cada tipo es un archivo que declara sus propiedades
// (con unidad y rango), su física (qué fuentes aporta, en SI) y su texto en el panel de objetos.
// Su vista 3D está aparte, en lab/vistas.js, para que esta parte se pueda probar con Node.
// Para agregar un objeto nuevo basta un archivo nuevo y una línea aquí.

import carga from './carga.js';
import segmento from './segmento.js';
import anillo from './anillo.js';
import sonda from './sonda.js';
import gaussiana from './gaussiana.js';

export const TIPOS = Object.fromEntries([carga, segmento, anillo, sonda, gaussiana].map((t) => [t.tipo, t]));
