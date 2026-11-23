// Registro de tipos de objeto del laboratorio. Cada tipo es un archivo que declara sus propiedades
// (con unidad y rango), su física (qué fuentes aporta, en SI) y su texto en el panel de objetos.
// Su vista 3D está aparte, en lab/vistas.js, para que esta parte se pueda probar con Node.
// Para agregar un objeto nuevo basta un archivo nuevo y una línea aquí.

import carga from './carga.js';
import segmento from './segmento.js';
import anillo from './anillo.js';
import sonda from './sonda.js';
import gaussiana from './gaussiana.js';
import disco from './disco.js';
import plano from './plano.js';
import esfera from './esfera.js';
import cilindro from './cilindro.js';
import voltimetro from './voltimetro.js';
import corte from './corte.js';
import hilo from './hilo.js';
import espira from './espira.js';
import solenoide from './solenoide.js';
import bobina from './bobina.js';
import iman from './iman.js';
import brujula from './brujula.js';
import ampere from './ampere.js';
import faraday from './faraday.js';
import particula from './particula.js';

export const TIPOS = Object.fromEntries([carga, segmento, anillo, disco, plano, esfera, cilindro, sonda, voltimetro, gaussiana, corte, hilo, espira, solenoide, bobina, iman, brujula, ampere, faraday, particula].map((t) => [t.tipo, t]));
