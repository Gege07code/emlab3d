// Punto de entrada: menús, árbol de escenas, página de inicio, ayuda y rutas (#escena, #ej-p1-3).

import './vendor/fuentes.css';
import './vendor/katex.css';
import './estilos.css';
import { App } from './nucleo/app.js';
import { tema } from './nucleo/tema.js';
import { ESCENAS, GRUPOS, EJERCICIOS } from './escenas/indice.js';
import { AYUDA_COMANDOS } from './lab/comandos.js';
import { ICONOS, HERR } from './nucleo/iconos.js';
import { formula } from './nucleo/ui.js';

const $ = (s) => document.querySelector(s);
const escenasVisibles = ESCENAS.filter((e) => e.id !== 'inicio');
// el laboratorio libre es la sección principal; las demás escenas son «experimentos temáticos»
const laboratorio = ESCENAS.find((e) => e.id === 'lab');
const experimentos = escenasVisibles.filter((e) => e.grupo !== 'lab');
const laboratorios = escenasVisibles.filter((e) => e.grupo === 'lab');
const ejercicios = EJERCICIOS.filter((e) => ESCENAS.some((s) => s.id === e.escena));
const rutaEj = (e) => `ej-${e.id.toLowerCase()}`;
/** «Práctica 1 · Ej. 3: esfera con …» → «esfera con …» */
const tituloCortoEj = (e) => e.titulo.split(': ').slice(1).join(': ') || e.titulo;
const origenEj = (e) => e.titulo.split(': ')[0];

const INTEGRANTES = [
  'Chungara Yucra Jorge Luis',
  'Martínez Fernández Luis David',
  'Salgueiro Rocabado Marcelo Agustín',
  'Inca Tolaba Rodrigo Nelson',
];

const ATAJOS = [
  ['Espacio', 'Pausar o continuar la simulación'],
  ['R', 'Reiniciar la escena'],
  ['I · F · A · L', 'Vista isométrica, frontal (xz), superior (xy) y lateral (yz)'],
  ['C', 'Volver a la vista inicial de la escena'],
  ['O', 'Alternar proyección ortográfica y en perspectiva'],
  ['G', 'Guardar la vista 3D como imagen PNG'],
  ['E', 'Exportar los datos de las gráficas de la escena a CSV'],
  ['M', 'Regla: clic en dos puntos para medir la distancia'],
  ['N · B', 'Ejercicio guiado: siguiente y anterior paso'],
  ['P', 'Modo presentación (solo la escena, para la defensa y el video)'],
  ['V', 'Recorrido automático de cámara'],
  ['T', 'Cambiar entre tema claro y oscuro'],
  ['F1', 'Abrir esta ayuda'],
  ['Esc', 'Cerrar menús y diálogos'],
];

// ── Menús ────────────────────────────────────────────────
function construirMenus() {
  const item = (texto, { href, accion, atajo, marcado } = {}) => href
    ? `<a class="m-item" role="menuitem" href="${href}">${texto}${atajo ? `<span class="m-atajo">${atajo}</span>` : ''}</a>`
    : `<button class="m-item${marcado ? ' marcado' : ''}" role="menuitem" data-accion="${accion}">${texto}${atajo ? `<span class="m-atajo">${atajo}</span>` : ''}</button>`;
  const sep = '<div class="m-sep"></div>';
  const escenas = `<div class="m-tit">Laboratorio libre</div>${item('Campos E y B (cargas, corrientes, imanes y leyes vivas)', { href: '#lab' })}${item('Ondas (FDTD): Maxwell en el tiempo', { href: '#ondas2d' })}` + GRUPOS.map((g) => {
    const items = experimentos.filter((e) => e.grupo === g.id);
    return items.length ? `<div class="m-tit">${g.titulo}</div>${items.map((e) => item(e.corto, { href: `#${e.id}` })).join('')}` : '';
  }).join('');
  const menus = [
    ['Archivo', [
      item('Página de inicio', { href: '#inicio' }),
      sep,
      item('Guardar imagen de la vista', { accion: 'captura', atajo: 'G' }),
      item('Exportar datos de las gráficas (CSV)', { accion: 'csv', atajo: 'E' }),
    ].join('')],
    ['Ver', [
      item('Vista isométrica', { accion: 'iso', atajo: 'I' }),
      item('Vista frontal (xz)', { accion: 'frente', atajo: 'F' }),
      item('Vista superior (xy)', { accion: 'arriba', atajo: 'A' }),
      item('Vista lateral (yz)', { accion: 'lado', atajo: 'L' }),
      item('Vista inicial', { accion: 'centrar', atajo: 'C' }),
      item('Proyección ortográfica / perspectiva', { accion: 'orto', atajo: 'O' }),
      sep,
      item('Tema claro', { accion: 'tema-claro', marcado: tema.claro }),
      item('Tema oscuro', { accion: 'tema-oscuro', marcado: !tema.claro, atajo: 'T' }),
      sep,
      item('Modo presentación', { accion: 'presentacion', atajo: 'P' }),
      item('Recorrido automático de cámara', { accion: 'recorrido', atajo: 'V' }),
      item('Vista 3D a pantalla completa', { accion: 'pantalla' }),
    ].join('')],
    ['Herramientas', [
      item('Regla: medir distancias', { accion: 'regla', atajo: 'M' }),
      item('Ejercicio guiado paso a paso', { accion: 'guia', atajo: 'N' }),
      sep,
      item('Guardar imagen de la vista', { accion: 'captura', atajo: 'G' }),
      item('Exportar datos de las gráficas (CSV)', { accion: 'csv', atajo: 'E' }),
    ].join('')],
    ['Simulación', [
      item('Pausar / continuar', { accion: 'pausa', atajo: 'Espacio' }),
      item('Reiniciar la escena', { accion: 'reiniciar', atajo: 'R' }),
    ].join('')],
    ['Escenas', escenas],
    ['Ejercicios', ejercicios.map((e) => item(`<code style="font:600 12px var(--mono);min-width:52px">${e.id}</code>${tituloCortoEj(e)}`, { href: `#${rutaEj(e)}` })).join(''), 'm-movil'],
    ['Ayuda', [
      item('Atajos de teclado', { accion: 'ayuda', atajo: 'F1' }),
      item('Acerca de EMLab 3D', { accion: 'acerca' }),
    ].join(''), 'm-movil'],
  ];
  $('.menus').innerHTML = menus.map(([t, h, clase = '']) =>
    `<div class="m-raiz ${clase}"><button class="m-btn" aria-haspopup="true" aria-expanded="false">${t}</button><div class="m-lista" role="menu">${h}</div></div>`).join('');

  const cerrar = () => document.querySelectorAll('.m-raiz.abierto').forEach((m) => {
    m.classList.remove('abierto'); m.querySelector('.m-btn').setAttribute('aria-expanded', 'false');
  });
  const abrir = (m) => { cerrar(); m.classList.add('abierto'); m.querySelector('.m-btn').setAttribute('aria-expanded', 'true'); };
  $('.menus').addEventListener('click', (e) => {
    const btn = e.target.closest('.m-btn');
    if (btn) {
      const m = btn.parentElement;
      if (m.classList.contains('abierto')) cerrar(); else abrir(m);
      return;
    }
    const it = e.target.closest('.m-item');
    if (!it) return;
    cerrar();
    if (it.dataset.accion) ejecutar(it.dataset.accion);
  });
  $('.menus').addEventListener('mouseover', (e) => {
    const m = e.target.closest('.m-raiz');
    if (m && document.querySelector('.m-raiz.abierto') && !m.classList.contains('abierto')) abrir(m);
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('.menus')) cerrar(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { cerrar(); cerrarDialogo(); } });
}

function ejecutar(accion) {
  if (accion === 'tema-claro') tema.fijar('claro');
  else if (accion === 'tema-oscuro') tema.fijar('oscuro');
  else if (accion === 'ayuda') abrirDialogo('ayuda');
  else if (accion === 'acerca') abrirDialogo('acerca');
  else if (accion === 'pausa') app.alternarPausa();
  else if (accion === 'reiniciar') app.recargar();
  else if (accion === 'centrar') app.centrar();
  else if (accion === 'captura') app.capturar();
  else if (accion === 'csv') app.exportarCSV();
  else if (accion === 'orto') app.alternarOrto();
  else if (accion === 'regla') app.alternarRegla();
  else if (accion === 'guia') (app.guia ? app.cerrarGuia() : app.iniciarGuia());
  else if (accion === 'presentacion') app.alternarPresentacion();
  else if (accion === 'recorrido') app.alternarRecorrido();
  else if (accion === 'pantalla') app.pantallaCompleta();
  else app.vista(accion);
}

// ── Árbol de escenas ─────────────────────────────────────
function construirArbol() {
  let h = `<a class="a-item" href="#inicio" data-id="inicio" style="padding-left:12px">${ICONOS.inicio}Página de inicio</a>`;
  h += `<div class="a-tit">1 · Laboratorio libre</div>${laboratorios.map((e) => `<a class="a-item a-lab" href="#${e.id}" data-id="${e.id}" title="${e.titulo}">${ICONOS[e.icono ?? e.id] ?? ''}${e.corto}</a>`).join('')}`;
  h += `<div class="a-sep"></div><div class="a-tit">2 · Experimentos temáticos</div>`;
  for (const g of GRUPOS) {
    const items = experimentos.filter((e) => e.grupo === g.id);
    if (!items.length) continue;
    h += `<details class="a-grupo" open><summary>${g.titulo}</summary>`;
    h += items.map((e) => `<a class="a-item" href="#${e.id}" data-id="${e.id}" title="${e.titulo}">${ICONOS[e.icono ?? e.id] ?? ''}${e.corto}</a>`).join('');
    h += '</details>';
  }
  h += `<div class="a-sep"></div><div class="a-tit">3 · Ejercicios de la materia</div>`;
  h += ejercicios.map((e) => `<a class="a-item a-ej" href="#${rutaEj(e)}" data-id="${rutaEj(e)}" title="${e.titulo}"><code>${e.id}</code><span>${tituloCortoEj(e)}</span></a>`).join('');
  $('.arbol').innerHTML = h;
  $('.btn-arbol').innerHTML = HERR.menu;
  $('.btn-arbol').addEventListener('click', () => {
    const ab = document.body.classList.toggle('arbol-abierto');
    $('.btn-arbol').setAttribute('aria-expanded', ab);
  });
}

// ── Página de inicio ─────────────────────────────────────
// Una sola pregunta con tres caminos (como la página de inicio de COMSOL o la pantalla de inicio de
// PhET). De fondo, la escena «inicio»: un dipolo con sus líneas de campo, calculado en vivo.
// «#temas» y «#ejercicios» muestran la lista correspondiente sobre el mismo fondo.
function construirInicio(vista = 'inicio') {
  const p = $('#portada');
  p.dataset.vista = vista;
  if (vista === 'temas') {
    const grupos = GRUPOS.filter((g) => g.id !== 'lab').map((g) => {
      const items = experimentos.filter((e) => e.grupo === g.id);
      if (!items.length) return '';
      return `<h3>${g.titulo}</h3><ul class="p-lista">${items.map((e) => {
        const ej = ejercicios.filter((x) => x.escena === e.id).map((x) => `<a class="p-cod" href="#${rutaEj(x)}">${x.id}</a>`).join('');
        return `<li><a class="p-nombre" href="#${e.id}">${e.corto}</a><span class="p-desc">${e.tema}</span>${ej ? `<span class="p-ejs">${ej}</span>` : ''}</li>`;
      }).join('')}</ul>`;
    }).join('');
    p.innerHTML = `<div class="p2"><a class="p-volver" href="#inicio">← Inicio</a>
      <h1>Ver un tema de la materia</h1>
      <p class="p-sub">Una escena armada por tema del programa de ELT 220. Cada una tiene sus controles, sus gráficas y el cálculo con el formato del cuaderno.</p>
      ${grupos}</div>`;
    return;
  }
  if (vista === 'ejercicios') {
    const orden = ['Práctica 1', 'Práctica 2', '2.º parcial'];
    const grupos = orden.map((o) => {
      const items = ejercicios.filter((e) => origenEj(e).startsWith(o.split(' ')[0] === '2.º' ? '2.º' : o));
      if (!items.length) return '';
      return `<h3>${o}</h3><ul class="p-lista">${items.map((e) => {
        const esc = ESCENAS.find((s) => s.id === e.escena);
        return `<li><a class="p-cod" href="#${rutaEj(e)}">${e.id}</a><a class="p-nombre" href="#${rutaEj(e)}">${tituloCortoEj(e)}</a><span class="p-desc">escena: ${esc?.corto ?? ''}</span></li>`;
      }).join('')}</ul>`;
    }).join('');
    p.innerHTML = `<div class="p2"><a class="p-volver" href="#inicio">← Inicio</a>
      <h1>Resolver un ejercicio</h1>
      <p class="p-sub">Los ejercicios de las prácticas y del parcial con los datos del cuaderno. En cada uno, el botón «Resolver paso a paso en 3D» (o la tecla N) recorre la solución.</p>
      ${grupos}</div>`;
    return;
  }
  p.innerHTML = `<div class="p1">
      <p class="p-sobre">ELT 220 Electromagnetismo · USFX · Gestión 2/2026</p>
      <h1>EMLab 3D</h1>
      <p class="p-lema">Laboratorio de electromagnetismo en 3D</p>
      <h2>¿Qué quieres hacer?</h2>
      <a class="opcion" href="#lab">
        <span class="op-tit">Experimentar libremente</span>
        <span class="op-txt">Pon cargas, corrientes e imanes donde quieras y mide E, B y V. Gauss, Ampère y Faraday se comprueban en vivo.</span>
      </a>
      <a class="opcion" href="#temas">
        <span class="op-tit">Ver un tema de la materia</span>
        <span class="op-txt">Una escena por tema del programa: Coulomb, Gauss, Biot–Savart, circuitos magnéticos, Faraday, Poynting, líneas, ondas y TMS.</span>
      </a>
      <a class="opcion" href="#ejercicios">
        <span class="op-tit">Resolver un ejercicio</span>
        <span class="op-txt">Los ${ejercicios.length} ejercicios de las prácticas 1 y 2 y del 2.º parcial, resueltos paso a paso en 3D.</span>
      </a>
      <p class="p-nota">¿Primera vez? En «Experimentar libremente» está <b>Aprende con el laboratorio</b>: tres actividades cortas que te dicen qué hacer y comprueban que lo hiciste.</p>
    </div>
    <footer class="p-pie">Proyecto final · Docente: Ing. Alberto Flores Burgos · ${INTEGRANTES.join(' · ')}</footer>`;
}

// ── Diálogos ─────────────────────────────────────────────
function construirDialogo() {
  const d = document.createElement('div');
  d.className = 'dialogo';
  d.innerHTML = '<div class="d-caja" role="dialog" aria-modal="true"><div class="d-cab"><span class="d-tit"></span><button aria-label="Cerrar">×</button></div><div class="d-cuerpo"></div></div>';
  document.body.appendChild(d);
  d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('.d-cab button')) cerrarDialogo(); });
}
function abrirDialogo(tipo) {
  const d = $('.dialogo');
  if (tipo === 'ayuda') {
    d.querySelector('.d-tit').textContent = 'Atajos de teclado';
    d.querySelector('.d-cuerpo').innerHTML = `<table class="tabla"><tbody>${ATAJOS.map(([k, t]) => `<tr><td style="width:120px">${k.split(' · ').map((x) => `<kbd>${x}</kbd>`).join(' ')}</td><td>${t}</td></tr>`).join('')}</tbody></table>
      <p style="margin-top:12px">Ratón: arrastrar para girar, botón derecho para desplazar y rueda para acercar. Los valores de los parámetros se pueden escribir directamente (por ejemplo «44,9 kV»).</p>
      <h3 style="margin:16px 0 6px;font-size:14px">Barra de comandos del laboratorio libre</h3>
      <p style="margin:0 0 6px;color:var(--tinta-2)">Argumentos separados con «;», coma o punto decimal. Sin unidad: cm, nC, nC/m, nC/m² y A. <kbd>Tab</kbd> completa; <kbd>↑</kbd> <kbd>↓</kbd> recorren el historial.</p>
      <table class="tabla"><tbody>${AYUDA_COMANDOS.map(([c, t]) => `<tr><td><code style="font:12px var(--mono)">${c}</code></td><td>${t}</td></tr>`).join('')}</tbody></table>`;
  } else {
    d.querySelector('.d-tit').textContent = 'Acerca de EMLab 3D';
    d.querySelector('.d-cuerpo').innerHTML = `<p><b>EMLab 3D</b> es el proyecto final de ELT 220 Electromagnetismo (USFX, gestión 2/2026), docente Ing. Alberto Flores Burgos.</p>
      <p>Integrantes: ${INTEGRANTES.join(', ')}.</p>
      <p>El motor físico está escrito en JavaScript en unidades SI y se prueba automáticamente contra las soluciones analíticas y los resultados del cuaderno del curso. La visualización usa Three.js (WebGL) y las fórmulas, KaTeX.</p>`;
  }
  d.classList.add('abierto');
  d.querySelector('.d-cab button').focus();
}
function cerrarDialogo() { $('.dialogo')?.classList.remove('abierto'); }

// ── Arranque ─────────────────────────────────────────────
construirMenus();
construirArbol();
construirInicio();
construirDialogo();

const app = new App({
  visor: $('#visor'), lienzo: $('#lienzo'), panel: $('#panel'), hud: $('#hud'),
  herramientas: $('.herramientas'), estado: $('.estado'), escenas: ESCENAS,
});
window.emlab = app; // útil para depurar desde la consola

app.alCargar = (def, opciones) => {
  const grupo = GRUPOS.find((g) => g.id === def.grupo);
  const ej = opciones.ejercicio;
  $('.ruta').innerHTML = def.id === 'inicio' ? '' : `${grupo?.titulo ?? ''}${HERR.flecha}<b>${def.corto}</b>${ej ? `${HERR.flecha}<b>${ej}</b>` : ''}`;
  $('.e-escena').textContent = def.id === 'inicio' ? '' : `${def.grupo === 'lab' ? 'Laboratorio libre · ' : ''}${def.corto}${ej ? ` · ejercicio ${ej}` : ''}`;
};

tema.alCambiar(() => {
  document.querySelectorAll('[data-accion="tema-claro"]').forEach((b) => b.classList.toggle('marcado', tema.claro));
  document.querySelectorAll('[data-accion="tema-oscuro"]').forEach((b) => b.classList.toggle('marcado', !tema.claro));
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'F1') { e.preventDefault(); abrirDialogo('ayuda'); }
});

function enrutar() {
  let id = location.hash.replace('#', '') || 'inicio';
  let opciones = {};
  const marcar = (clave) => document.querySelectorAll('.arbol .a-item').forEach((a) => a.classList.toggle('activa', a.dataset.id === clave));
  // páginas de la portada: la pregunta inicial, la lista de temas y la de ejercicios
  if (id === 'inicio' || id === 'temas' || id === 'ejercicios') { construirInicio(id); marcar(id); id = 'inicio'; }
  else if (id.startsWith('lab=')) {
    // enlace compartido: #lab=<experimento comprimido>
    opciones = { codigo: id.slice(4) };
    id = 'lab';
    marcar(id);
  } else if (id.startsWith('ej-')) {
    const ej = EJERCICIOS.find((e) => rutaEj(e) === id);
    if (ej) opciones = { ejercicio: ej.id, ...ej.opciones };
    marcar(id);
    id = ej?.escena ?? 'inicio';
  } else {
    if (!ESCENAS.some((e) => e.id === id)) id = 'inicio';
    marcar(id);
  }
  document.body.classList.toggle('en-portada', id === 'inicio');
  document.body.classList.remove('arbol-abierto');
  $('.btn-arbol').setAttribute('aria-expanded', 'false');
  requestAnimationFrame(() => { app.redimensionar(); app.cargar(id, opciones); });
}
window.addEventListener('hashchange', enrutar);
enrutar();
