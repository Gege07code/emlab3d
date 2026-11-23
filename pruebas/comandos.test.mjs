// Pruebas del documento del laboratorio: comandos, deshacer/rehacer y enlace compartible.
// Uso: node pruebas/comandos.test.mjs

import { Documento } from '../src/lab/documento.js';
import { ejecutarComando, leerEscalar } from '../src/lab/comandos.js';
import { aCodigo, desdeCodigo, aTexto, desdeTexto } from '../src/lab/serializar.js';

let fallas = 0;
function ok(nombre, condicion, detalle = '') {
  if (!condicion) fallas++;
  console.log(`${condicion ? '✓' : '✗'} ${nombre}${!condicion && detalle ? `  → ${detalle}` : ''}`);
}
const cerca = (a, b, rel = 1e-9) => Math.abs(a - b) <= rel * Math.max(Math.abs(a), Math.abs(b), 1e-30);
const vecCerca = (a, b) => a.every((v, i) => cerca(v, b[i]) || Math.abs(v - b[i]) < 1e-15);
function falla(nombre, fn, fragmento) {
  try { fn(); ok(nombre, false, 'no lanzó error'); } catch (e) { ok(nombre, e.message.includes(fragmento), e.message); }
}

// ── Números y unidades (coma o punto decimal) ──
ok('2,5 nC = 2.5 nC = 2,5e-9 C', cerca(leerEscalar('2,5 nC', 'carga'), 2.5e-9) && cerca(leerEscalar('2.5 nC', 'carga'), 2.5e-9) && cerca(leerEscalar('2,5e-9 C', 'carga'), 2.5e-9));
ok('Sin unidad: cm, nC y nC/m', cerca(leerEscalar('3', 'longitud'), 0.03) && cerca(leerEscalar('-4', 'carga'), -4e-9) && cerca(leerEscalar('20', 'densidad'), 20e-9));
ok('µC/m y uC/cm', cerca(leerEscalar('1 µC/m', 'densidad'), 1e-6) && cerca(leerEscalar('1 uC/cm', 'densidad'), 1e-4));
falla('Unidad equivocada da un error claro', () => leerEscalar('3 kg', 'carga'), 'Unidad de carga desconocida');

// ── Creación ──
const doc = new Documento();
let r = ejecutarComando(doc, 'q1 = Carga(2 nC; (1; 0; 0) cm)');
ok('q1 = Carga(2 nC; (1; 0; 0) cm)', r.id === 'q1' && cerca(doc.obtener('q1').props.q, 2e-9) && vecCerca(doc.obtener('q1').props.p, [0.01, 0, 0]));
r = ejecutarComando(doc, 'Carga(-1,5; (-2,5; 0; 1))');
ok('Nombre automático q2 y coma decimal', r.id === 'q2' && cerca(doc.obtener('q2').props.q, -1.5e-9) && vecCerca(doc.obtener('q2').props.p, [-0.025, 0, 0.01]));
r = ejecutarComando(doc, 'carga(1 nC; (1, 2, 3) mm)');
ok('Minúsculas y vector con «, » en mm', vecCerca(doc.obtener(r.id).props.p, [0.001, 0.002, 0.003]));
r = ejecutarComando(doc, 'Segmento((-4; 0; 0); (4; 0; 0); 20 nC/m)');
ok('Segmento con tres argumentos', r.id === 's1' && cerca(doc.obtener('s1').props.lambda, 20e-9));
r = ejecutarComando(doc, 'Anillo(R = 3 cm; λ = 10 nC/m)');
ok('Anillo con argumentos por nombre', cerca(doc.obtener(r.id).props.R, 0.03) && cerca(doc.obtener(r.id).props.lambda, 10e-9));
r = ejecutarComando(doc, 'Gauss(esfera; q1; 2,5 cm)');
ok('Gauss centrada en un objeto', vecCerca(doc.obtener(r.id).props.c, [0.01, 0, 0]) && cerca(doc.obtener(r.id).props.tam, 0.025));
falla('Nombre repetido', () => ejecutarComando(doc, 'q1 = Carga(1; (0; 0; 0))'), 'Ya existe');
falla('Comando desconocido', () => ejecutarComando(doc, 'Motor(1)'), 'Comando desconocido');
falla('Paréntesis sin cerrar', () => ejecutarComando(doc, 'Carga(1; (0; 0; 0)'), 'paréntesis');
falla('Punto con 2 coordenadas', () => ejecutarComando(doc, 'Sonda((1; 2))'), '3 coordenadas');

// ── A1b: distribuciones de superficie y volumen, voltímetro y plano de corte ──
ok('200 nC/m² = 2 µC/m² ÷ 10 = 0,02 nC/cm²', cerca(leerEscalar('200 nC/m²', 'densidadSup'), 2e-7) && cerca(leerEscalar('0,02 nC/cm2', 'densidadSup'), 2e-7) && cerca(leerEscalar('0.2 uC/m^2', 'densidadSup'), 2e-7));
r = ejecutarComando(doc, 'Disco((0; 0; -2); 4 cm; 300 nC/m²)');
ok('Disco con σ en nC/m²', cerca(doc.obtener(r.id).props.sigma, 3e-7) && cerca(doc.obtener(r.id).props.R, 0.04));
r = ejecutarComando(doc, 'Plano((0; 0; -5); 12; 8; -100; (0; 0; 1))');
ok('Plano con a, b, σ y normal', cerca(doc.obtener(r.id).props.a, 0.12) && cerca(doc.obtener(r.id).props.sigma, -1e-7));
r = ejecutarComando(doc, 'Esfera((3; 3; 0); 2 cm; 5 nC; superficie)');
ok('Esfera en la superficie', doc.obtener(r.id).props.reparto === 'superficie' && cerca(doc.obtener(r.id).props.Q, 5e-9));
r = ejecutarComando(doc, 'Cilindro((0; 0; 0); 2; 10; 150; (1; 0; 0))');
ok('Cilindro con L = 10 cm', cerca(doc.obtener(r.id).props.L, 0.1) && vecCerca(doc.obtener(r.id).props.n, [1, 0, 0]));
r = ejecutarComando(doc, 'Voltímetro(q1; (5; 0; 0))');
ok('Voltímetro con una punta en q1', vecCerca(doc.obtener(r.id).props.b, [0.05, 0, 0]));
r = ejecutarComando(doc, 'Corte(xz; (0; 0; 0); E)');
ok('Corte vertical de |E|', doc.obtener(r.id).props.plano === 'xz' && doc.obtener(r.id).props.magnitud === 'E');
ejecutarComando(doc, `${r.id}.magnitud = V`);
ok('Cambiar la magnitud del corte con un comando', doc.obtener(r.id).props.magnitud === 'V');
falla('Opción inválida da la lista de opciones', () => ejecutarComando(doc, 'Corte(diagonal)'), 'xy o xz o yz');
for (const id of doc.objetos.filter((o) => ['disco', 'plano', 'esfera', 'cilindro', 'voltimetro', 'corte'].includes(o.tipo)).map((o) => o.id)) doc.quitar(id);

// ── Propiedades, mover, borrar ──
ejecutarComando(doc, 'q1.q = -3 nC');
ok('q1.q = -3 nC', cerca(doc.obtener('q1').props.q, -3e-9));
ejecutarComando(doc, 'A1.R = 5');
ok('A1.R = 5 (cm por defecto)', cerca(doc.obtener('A1').props.R, 0.05));
ejecutarComando(doc, 'Mover(s1; (0; 0; 2))');
ok('Mover un segmento conserva su largo', vecCerca(doc.obtener('s1').props.a, [-0.04, 0, 0.02]) && vecCerca(doc.obtener('s1').props.b, [0.04, 0, 0.02]));
const nAntes = doc.objetos.length;
ejecutarComando(doc, 'Borrar(q2)');
ok('Borrar(q2)', doc.objetos.length === nAntes - 1 && !doc.obtener('q2'));

// ── Deshacer / rehacer ──
const instantanea = (d) => JSON.stringify(d.objetos);
const antes = instantanea(doc);
ejecutarComando(doc, 'Deshacer()');
ok('Deshacer devuelve q2', !!doc.obtener('q2'));
ejecutarComando(doc, 'Rehacer()');
ok('Rehacer lo vuelve a borrar', instantanea(doc) === antes);
// un arrastre (muchas modificaciones) se deshace en un solo paso
const p0 = [...doc.obtener('q1').props.p];
doc.iniciarGrupo('Arrastrar q1');
for (let i = 1; i <= 20; i++) doc.modificar('q1', { p: [p0[0] + i * 0.001, 0, 0] });
doc.cerrarGrupo();
const conArrastre = instantanea(doc);
doc.deshacer();
ok('Un arrastre se deshace de una sola vez', vecCerca(doc.obtener('q1').props.p, p0));
// deshacer todo deja el documento vacío
while (doc.deshacer());
ok('Deshacer todo deja el documento vacío', doc.objetos.length === 0);
while (doc.rehacer());
ok('Rehacer todo lo reconstruye igual (con el arrastre)', instantanea(doc) === conArrastre);
// un error a mitad de una operación compuesta no deja el documento a medias
const previo = instantanea(doc);
try { doc.ejecutar([{ tipo: 'quitar', id: 'q1' }, { tipo: 'quitar', id: 'noexiste' }]); } catch { /* esperado */ }
ok('Operación fallida no cambia el documento', instantanea(doc) === previo);

// ── Guardar y compartir ──
const texto = aTexto(doc);
const cargado = desdeTexto(texto);
ok('JSON: ida y vuelta', JSON.stringify(cargado.map((o) => o.id)) === JSON.stringify(doc.objetos.map((o) => o.id)) && cerca(cargado[0].props.q, doc.objetos[0].props.q, 1e-6));
const codigo = await aCodigo(doc);
const desdeURL = await desdeCodigo(codigo);
ok(`Enlace: ida y vuelta (${codigo.length} caracteres para ${doc.objetos.length} objetos)`, JSON.stringify(desdeURL) === JSON.stringify(cargado));
ok('El enlace es corto (< 600 caracteres)', codigo.length < 600, `${codigo.length}`);
falla('Archivo que no es un experimento', () => desdeTexto('{"a":1}'), 'no es un experimento');
const d2 = new Documento();
d2.reemplazar(desdeURL, 'Abrir');
ok('Abrir un experimento se deshace en un paso', d2.objetos.length === desdeURL.length && d2.deshacer() && d2.objetos.length === 0);

console.log(fallas ? `\n${fallas} prueba(s) fallaron` : '\nTodas las pruebas de comandos y documento pasaron');
process.exitCode = fallas ? 1 : 0;
