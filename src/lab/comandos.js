// Barra de comandos del laboratorio (al estilo de GeoGebra en español).
//
//   q1 = Carga(2 nC; (1; 0; 0) cm)          crea (o nombra) un objeto
//   Segmento((-4; 0; 0); (4; 0; 0); 20 nC/m)
//   Anillo((0; 0; 0); 4 cm; 20 nC/m)        argumentos por posición…
//   Anillo(R = 3 cm; λ = 10 nC/m)           …o por nombre
//   Sonda((6; -3; 0))   Gauss(esfera; q1; 3 cm)   Gauss(cubo; (0; 0; 0); 10 cm)
//   q1.q = -2 nC        A1.R = 5 cm         cambia una propiedad
//   Mover(q1; (2; 0; 0))   Borrar(q1)   Deshacer()   Rehacer()   Nuevo()
//
// Reglas: los argumentos se separan con «;», el decimal puede ser coma o punto (2,5 = 2.5) y las
// coordenadas de un vector se separan con «;» (o con «, » seguida de espacio). Sin unidad se
// entienden cm (longitudes), nC (cargas) y nC/m (densidades). En lugar de un punto se puede
// escribir el nombre de un objeto (su posición).
// No depende del navegador: se prueba con Node (pruebas/comandos.test.mjs).

import { TIPOS } from './tipos/indice.js';

const normal = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// ───── Unidades ─────
const LONG = { m: 1, cm: 0.01, mm: 1e-3, km: 1e3, um: 1e-6, 'µm': 1e-6 };
const CARGA = { c: 1, mc: 1e-3, uc: 1e-6, 'µc': 1e-6, nc: 1e-9, pc: 1e-12 };
const CLASE_DE_UNIDAD = { cm: 'longitud', nC: 'carga', 'nC/m': 'densidad', 'nC/m²': 'densidadSup', A: 'corriente', T: 'campoB', '': 'numero' };
const CORRIENTE = { a: 1, ma: 1e-3, ka: 1e3 };
const CAMPO_B = { t: 1, mt: 1e-3, ut: 1e-6, 'µt': 1e-6, g: 1e-4 };

/** Convierte valor + unidad escrita a SI según la clase de magnitud esperada. */
function aSI(valor, unidad, clase) {
  const u = unidad.trim().replace(/\s+/g, '');
  const ul = u.toLowerCase();
  if (clase === 'numero') { if (u) throw new Error(`«${unidad}» sobra: aquí va un número sin unidad`); return valor; }
  if (clase === 'longitud') {
    if (!u) return valor * 0.01;
    if (ul in LONG) return valor * LONG[ul];
    throw new Error(`Unidad de longitud desconocida: «${unidad}» (usa m, cm o mm)`);
  }
  if (clase === 'carga') {
    if (!u) return valor * 1e-9;
    if (ul in CARGA) return valor * CARGA[ul];
    throw new Error(`Unidad de carga desconocida: «${unidad}» (usa C, µC, nC o pC)`);
  }
  if (clase === 'densidad') {
    if (!u) return valor * 1e-9;
    const [num, den] = ul.split('/');
    if (num in CARGA && den in LONG) return (valor * CARGA[num]) / LONG[den];
    throw new Error(`Unidad de densidad lineal desconocida: «${unidad}» (usa nC/m o µC/m)`);
  }
  if (clase === 'corriente') {
    if (!u) return valor;
    if (ul in CORRIENTE) return valor * CORRIENTE[ul];
    throw new Error(`Unidad de corriente desconocida: «${unidad}» (usa A, mA o kA)`);
  }
  if (clase === 'campoB') {
    if (!u) return valor;
    if (ul in CAMPO_B) return valor * CAMPO_B[ul];
    throw new Error(`Unidad de campo magnético desconocida: «${unidad}» (usa T o mT)`);
  }
  if (clase === 'entero') {
    if (u || !Number.isInteger(valor) || valor < 1) throw new Error(`Se esperaba un número entero positivo y se encontró «${String(valor).replace(".", ",")}${unidad ? ' ' + unidad : ''}»`);
    return valor;
  }
  if (clase === 'densidadSup') {
    if (!u) return valor * 1e-9;
    const [num, den = ''] = ul.split('/');
    const d = den.replace(/\^?2$|²$/, '');
    if (num in CARGA && d in LONG && d !== den) return (valor * CARGA[num]) / LONG[d] ** 2;
    throw new Error(`Unidad de densidad superficial desconocida: «${unidad}» (usa nC/m² o µC/m²)`);
  }
  throw new Error(`Clase de magnitud desconocida: ${clase}`);
}

// ───── Análisis léxico mínimo ─────

/** Divide por «;» al nivel exterior (respetando paréntesis). */
function dividir(texto) {
  const partes = [];
  let nivel = 0, actual = '';
  for (const ch of texto) {
    if (ch === '(') nivel++;
    if (ch === ')') nivel--;
    if (nivel < 0) throw new Error('Hay un «)» de más');
    if (ch === ';' && nivel === 0) { partes.push(actual.trim()); actual = ''; } else actual += ch;
  }
  if (nivel !== 0) throw new Error('Falta cerrar un paréntesis');
  if (actual.trim() || partes.length) partes.push(actual.trim());
  return partes.filter((p, i) => p !== '' || i < partes.length - 1);
}

const RE_NUM = /^([+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][+-]?\d+)?)\s*(.*)$/;

/** Escalar con unidad opcional → SI. */
export function leerEscalar(texto, clase) {
  const m = RE_NUM.exec(texto.trim());
  if (!m) throw new Error(`Se esperaba un número y se encontró «${texto}»`);
  return aSI(Number(m[1].replace(',', '.')), m[2], clase);
}

/** Vector «(x; y; z) unidad» → SI. */
function leerVector(texto, clase) {
  const t = texto.trim();
  const cierre = t.lastIndexOf(')');
  if (t[0] !== '(' || cierre < 0) throw new Error(`Se esperaba un punto como (x; y; z) y se encontró «${texto}»`);
  const dentro = t.slice(1, cierre), unidad = t.slice(cierre + 1).trim();
  let comps = dentro.includes(';') ? dentro.split(';') : dentro.split(/,\s+/);
  comps = comps.map((c) => c.trim());
  if (comps.length !== 3) throw new Error(`Un punto necesita 3 coordenadas separadas con «;»: «${texto}»`);
  return comps.map((c) => {
    const m = RE_NUM.exec(c);
    if (!m) throw new Error(`Coordenada inválida: «${c}»`);
    return aSI(Number(m[1].replace(',', '.')), m[2] || unidad, clase);
  });
}

// ───── Comandos de creación: orden de los argumentos y clase de cada uno ─────
const ARGS = {
  carga: [['q', 'carga'], ['p', 'punto']],
  segmento: [['a', 'punto'], ['b', 'punto'], ['lambda', 'densidad']],
  anillo: [['c', 'punto'], ['R', 'longitud'], ['lambda', 'densidad'], ['n', 'direccion']],
  sonda: [['p', 'punto']],
  gaussiana: [['forma', 'forma'], ['c', 'punto'], ['tam', 'longitud']],
  disco: [['c', 'punto'], ['R', 'longitud'], ['sigma', 'densidadSup'], ['n', 'direccion']],
  plano: [['c', 'punto'], ['a', 'longitud'], ['b', 'longitud'], ['sigma', 'densidadSup'], ['n', 'direccion']],
  esfera: [['c', 'punto'], ['R', 'longitud'], ['Q', 'carga'], ['reparto', 'reparto']],
  cilindro: [['c', 'punto'], ['R', 'longitud'], ['L', 'longitud'], ['sigma', 'densidadSup'], ['n', 'direccion']],
  voltimetro: [['a', 'punto'], ['b', 'punto']],
  corte: [['plano', 'orientacion'], ['c', 'punto'], ['magnitud', 'magnitud'], ['tam', 'longitud']],
  hilo: [['a', 'punto'], ['b', 'punto'], ['I', 'corriente']],
  espira: [['c', 'punto'], ['R', 'longitud'], ['I', 'corriente'], ['n', 'direccion']],
  solenoide: [['c', 'punto'], ['R', 'longitud'], ['L', 'longitud'], ['N', 'entero'], ['I', 'corriente'], ['n', 'direccion']],
  iman: [['c', 'punto'], ['R', 'longitud'], ['L', 'longitud'], ['Br', 'campoB'], ['n', 'direccion']],
  brujula: [['p', 'punto'], ['rejilla', 'rejilla'], ['tam', 'longitud']],
  ampere: [['forma', 'formaLazo'], ['c', 'punto'], ['R', 'longitud'], ['n', 'direccion']],
  bobina: [['I', 'corriente']],
  faraday: [['c', 'punto'], ['R', 'longitud'], ['N', 'entero'], ['n', 'direccion']],
  particula: [['especie', 'especie'], ['p', 'punto'], ['v', 'velocidad']],
};
/** Valores permitidos de las propiedades que son opciones (sin tildes y en minúsculas). */
const OPCIONES = {
  forma: { esfera: 'esfera', cubo: 'cubo' },
  reparto: { superficie: 'superficie', superficial: 'superficie', cascaron: 'superficie', volumen: 'volumen', volumetrica: 'volumen' },
  orientacion: { xy: 'xy', xz: 'xz', yz: 'yz', horizontal: 'xy' },
  magnitud: { v: 'V', potencial: 'V', e: 'E', campo: 'E', '|e|': 'E', b: 'B', '|b|': 'B' },
  formaEspira: { circular: 'circular', circulo: 'circular', rectangular: 'rectangular', rectangulo: 'rectangular' },
  formaLazo: { circulo: 'circulo', circular: 'circulo', rectangulo: 'rectangulo', rectangular: 'rectangulo' },
  rejilla: { 1: '1', 5: '5', 9: '9', una: '1' },
  especie: { electron: 'electron', e: 'electron', proton: 'proton', p: 'proton', bolita: 'bolita' },
  regimen: { continua: 'continua', cc: 'continua', alterna: 'alterna', ca: 'alterna' },
  movimiento: { quieto: 'quieto', oscila: 'oscila' },
  girar: { no: 'no', si: 'si' },
};
const ALIAS = { λ: 'lambda', σ: 'sigma', pos: 'p', posicion: 'p', centro: 'c', r: 'R', radio: 'R', lado: 'tam', normal: 'n', eje: 'n', largo: 'L', ancho: 'a', alto: 'b', carga: 'Q' };
const COMANDO_A_TIPO = Object.fromEntries(Object.values(TIPOS).map((t) => [normal(t.comando), t.tipo]));
COMANDO_A_TIPO.linea = 'segmento';
COMANDO_A_TIPO.superficiegaussiana = 'gaussiana';
COMANDO_A_TIPO.mapa = 'corte';
COMANDO_A_TIPO.brujulas = 'brujula';
COMANDO_A_TIPO.lazo = 'ampere';

/** Clase de magnitud de una propiedad según su descriptor (unidad mostrada). */
function claseDeProp(desc) {
  if (desc.opciones) return desc.clase ?? 'forma';
  if (desc.vector) return desc.unidad === 'cm' ? 'punto' : 'direccion';
  return CLASE_DE_UNIDAD[desc.unidad] ?? 'numero';
}

function leerValor(texto, clase, doc) {
  const t = texto.trim();
  if (clase === 'punto') {
    if (t[0] !== '(') {
      const ref = doc.obtener(t);
      if (!ref) throw new Error(`No existe el objeto «${t}»`);
      return [...TIPOS[ref.tipo].posicion(ref)];
    }
    return leerVector(t, 'longitud');
  }
  if (clase === 'velocidad') {
    // (vx; vy; vz) en m/s, o un número (rapidez a lo largo de +x)
    if (t[0] === '(') return leerVector(t.replace(/\s*m\/s\s*$/, ''), 'numero');
    return [leerEscalar(t.replace(/\s*m\/s\s*$/, ''), 'numero'), 0, 0];
  }
  if (clase === 'direccion') {
    const v = leerVector(t, 'numero');
    if (Math.hypot(...v) === 0) throw new Error('La dirección no puede ser (0; 0; 0)');
    return v;
  }
  if (OPCIONES[clase]) {
    const f = OPCIONES[clase][normal(t)];
    if (!f) throw new Error(`Valor desconocido «${t}»: usa ${[...new Set(Object.values(OPCIONES[clase]))].join(' o ')}`);
    return f;
  }
  const v = leerEscalar(t, clase);
  if (clase === 'longitud' && v <= 0) throw new Error('Una longitud debe ser positiva');
  return v;
}

/** Asigna argumentos (posicionales o con nombre) a propiedades de un tipo. */
function leerArgumentos(tipo, args, doc) {
  const esquema = ARGS[tipo];
  const props = {};
  let pos = 0;
  for (const a of args) {
    const m = /^([A-Za-zλ][\wλ]*)\s*=\s*(.+)$/s.exec(a);
    if (m && !a.startsWith('(')) {
      let clave = m[1];
      clave = esquema.some(([k]) => k === clave) ? clave : ALIAS[clave] ?? ALIAS[normal(clave)] ?? clave;
      const e = esquema.find(([k]) => k === clave);
      if (!e) throw new Error(`«${m[1]}» no es un argumento de ${TIPOS[tipo].comando}`);
      props[clave] = leerValor(m[2], e[1], doc);
    } else {
      if (pos >= esquema.length) throw new Error(`${TIPOS[tipo].comando} recibe como máximo ${esquema.length} argumentos`);
      const [clave, clase] = esquema[pos++];
      props[clave] = leerValor(a, clase, doc);
    }
  }
  return props;
}

const RE_ID = /^[A-Za-zÁÉÍÓÚáéíóúñÑ][\wÁÉÍÓÚáéíóúñÑ]*$/;

/**
 * Ejecuta una línea de la barra de comandos sobre el documento.
 * Devuelve { mensaje, id? } o lanza un Error con un mensaje en español.
 */
export function ejecutarComando(doc, linea) {
  const texto = linea.trim();
  if (!texto) throw new Error('Escribe un comando, por ejemplo: Carga(2 nC; (1; 0; 0) cm)');

  // a) propiedad: q1.q = -2 nC
  let m = /^([A-Za-z]\w*)\.([A-Za-zλ]\w*)\s*=\s*(.+)$/s.exec(texto);
  if (m) {
    const obj = doc.obtener(m[1]);
    if (!obj) throw new Error(`No existe el objeto «${m[1]}»`);
    const clave = TIPOS[obj.tipo].props.some((p) => p.clave === m[2]) ? m[2] : ALIAS[m[2]] ?? ALIAS[normal(m[2])] ?? m[2];
    const desc = TIPOS[obj.tipo].props.find((p) => p.clave === clave);
    if (!desc) throw new Error(`${m[1]} no tiene la propiedad «${m[2]}» (tiene: ${TIPOS[obj.tipo].props.map((p) => p.clave).join(', ')})`);
    const v = leerValor(m[3], claseDeProp(desc), doc);
    doc.modificar(obj.id, { [clave]: v });
    return { mensaje: `${obj.id}.${clave} actualizado`, id: obj.id };
  }

  // b) asignación opcional + llamada: [nombre =] Funcion(args)
  m = /^(?:([^\s=()]+)\s*=\s*)?([A-Za-zÁÉÍÓÚáéíóúñÑ]+)\s*\((.*)\)\s*$/s.exec(texto);
  if (!m) throw new Error('No entendí el comando. Ejemplos: Carga(2 nC; (1; 0; 0) cm) · q1.q = -3 nC · Borrar(q1)');
  const [, nombre, funcion, interior] = m;
  const f = normal(funcion);
  const args = interior.trim() ? dividir(interior) : [];

  if (f === 'borrar' || f === 'eliminar') {
    if (args.length !== 1) throw new Error('Uso: Borrar(nombre)');
    if (!doc.obtener(args[0])) throw new Error(`No existe el objeto «${args[0]}»`);
    doc.quitar(args[0]);
    return { mensaje: `${args[0]} borrado` };
  }
  if (f === 'mover') {
    if (args.length !== 2) throw new Error('Uso: Mover(nombre; (x; y; z))');
    const obj = doc.obtener(args[0]);
    if (!obj) throw new Error(`No existe el objeto «${args[0]}»`);
    const def = TIPOS[obj.tipo];
    const destino = leerValor(args[1], 'punto', doc), origen = def.posicion(obj);
    doc.modificar(obj.id, def.desplazar(obj, destino.map((v, i) => v - origen[i])));
    return { mensaje: `${obj.id} movido`, id: obj.id };
  }
  if (f === 'deshacer') return { mensaje: doc.deshacer() ? 'Deshecho' : 'No hay nada que deshacer' };
  if (f === 'rehacer') return { mensaje: doc.rehacer() ? 'Rehecho' : 'No hay nada que rehacer' };
  if (f === 'nuevo' || f === 'limpiar') { doc.reemplazar([], 'Nuevo'); return { mensaje: 'Experimento vacío' }; }

  const tipo = COMANDO_A_TIPO[f];
  if (!tipo) throw new Error(`Comando desconocido «${funcion}». Disponibles: ${Object.values(TIPOS).map((t) => t.comando).join(', ')}, Mover, Borrar, Deshacer, Rehacer, Nuevo`);
  if (nombre !== undefined) {
    if (!RE_ID.test(nombre)) throw new Error(`Nombre inválido «${nombre}»: usa letras y números, empezando con letra`);
    if (doc.obtener(nombre)) throw new Error(`Ya existe un objeto llamado ${nombre}`);
  }
  // la bobina recibe una lista de puntos (al menos 3) y, al final, la corriente
  if (tipo === 'bobina') {
    const puntos = args.filter((a) => a.trim().startsWith('(')).map((a) => leerValor(a, 'punto', doc));
    const resto = args.filter((a) => !a.trim().startsWith('('));
    if (puntos.length < 3) throw new Error('Una bobina necesita al menos 3 puntos: Bobina((x; y; z); (x; y; z); (x; y; z); I)');
    const obj = doc.crear('bobina', { puntos, ...(resto.length ? { I: leerValor(resto[0], 'corriente', doc) } : {}) }, nombre ?? null);
    doc.agregar(obj);
    return { mensaje: `${obj.id} creado`, id: obj.id };
  }
  const obj = doc.crear(tipo, leerArgumentos(tipo, args, doc), nombre ?? null);
  doc.agregar(obj);
  return { mensaje: `${obj.id} creado`, id: obj.id };
}

/** Lista de comandos para la ayuda y el autocompletado. */
export const AYUDA_COMANDOS = [
  ['Carga(q; (x; y; z))', 'Carga puntual. Ej.: q1 = Carga(2 nC; (1; 0; 0) cm)'],
  ['Segmento(A; B; λ)', 'Línea de carga finita. Ej.: Segmento((-4; 0; 0); (4; 0; 0); 20 nC/m)'],
  ['Anillo(centro; R; λ; normal)', 'Anillo de carga. Ej.: Anillo((0; 0; 0); 4 cm; 20 nC/m; (0; 0; 1))'],
  ['Disco(centro; R; σ; normal)', 'Disco de carga. Ej.: Disco((0; 0; 0); 4 cm; 200 nC/m²)'],
  ['Plano(centro; a; b; σ; normal)', 'Rectángulo de carga a × b. Ej.: Plano((0; 0; -3); 10 cm; 10 cm; 200)'],
  ['Esfera(centro; R; Q; reparto)', 'Esfera con Q en su superficie o volumen. Ej.: Esfera((0; 0; 0); 3 cm; 5 nC; volumen)'],
  ['Cilindro(centro; R; L; σ; eje)', 'Superficie lateral cargada. Ej.: Cilindro((0; 0; 0); 2 cm; 10 cm; 200; (1; 0; 0))'],
  ['Hilo(A; B; I)', 'Hilo recto con corriente (vuelve lejos). Ej.: Hilo((0; 0; -15); (0; 0; 15); 5 A)'],
  ['Espira(centro; R; I; normal)', 'Espira circular. Ej.: Espira((0; 0; 0); 4 cm; 5 A; (0; 0; 1))'],
  ['Solenoide(centro; R; L; N; I; eje)', 'Hélice de N vueltas. Ej.: Solenoide((0; 0; 0); 2 cm; 10 cm; 30; 2 A)'],
  ['Iman(centro; R; L; Br; sentido)', 'Imán cilíndrico. Ej.: Iman((0; 0; 0); 1 cm; 4 cm; 1,2 T; (1; 0; 0))'],
  ['Bobina(P1; P2; P3…; I)', 'Poligonal cerrada (o dibújala con el ratón: Instrumentos → Bobina a mano)'],
  ['Brujula(P; rejilla; lado)', 'Brújula o rejilla de 5 × 5 o 9 × 9. Ej.: Brujula((0; 0; 0); 9; 20 cm)'],
  ['Ampere(forma; centro; R; normal)', 'Lazo de Ampère vivo. Ej.: Ampere(circulo; (0; 0; 0); 3 cm; (0; 0; 1))'],
  ['Faraday(centro; R; N; normal)', 'Espira de Faraday viva: mide Φ y ε = −dΦ/dt. Ej.: Faraday((0; 0; 6); 3 cm; 50)'],
  ['Particula(especie; P; v)', 'Partícula cargada (electrón, protón o bolita). Ej.: Particula(electron; (-6; 0; 0); (2e6; 0; 0))'],
  ['Sonda((x; y; z))', 'Mide E, B y V en un punto'],
  ['Voltimetro(A; B)', 'Mide V_A − V_B. Ej.: Voltimetro(q1; (5; 0; 0))'],
  ['Corte(xy|xz|yz; centro; V|E; tamaño)', 'Mapa de V o |E| en un plano. Ej.: Corte(xz; (0; 0; 0); E)'],
  ['Gauss(forma; centro; tamaño)', 'Superficie gaussiana viva. Ej.: Gauss(esfera; q1; 3 cm)'],
  ['nombre.propiedad = valor', 'Cambia una propiedad. Ej.: q1.q = -3 nC · A1.R = 5 cm'],
  ['Mover(nombre; (x; y; z))', 'Lleva un objeto a un punto'],
  ['Borrar(nombre)', 'Borra un objeto'],
  ['Deshacer() · Rehacer() · Nuevo()', 'También con Ctrl+Z y Ctrl+Y'],
];
