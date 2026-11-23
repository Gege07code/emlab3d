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
function construirInicio() {
  const ecs = [
    '\\nabla\\cdot\\vec D=\\rho_v',
    '\\nabla\\cdot\\vec B=0',
    '\\nabla\\times\\vec E=-\\dfrac{\\partial\\vec B}{\\partial t}',
    '\\nabla\\times\\vec H=\\vec J+\\dfrac{\\partial\\vec D}{\\partial t}',
  ];
  const filasEscenas = experimentos.map((e) => {
    const ej = ejercicios.filter((x) => x.escena === e.id).map((x) => `<a href="#${rutaEj(x)}"><code>${x.id}</code></a>`).join(' ');
    return `<tr><td class="t-ico">${ICONOS[e.icono ?? e.id] ?? ''}</td><td><a href="#${e.id}">${e.corto}</a><br><span>${e.subtitulo}</span></td><td class="t-tema">${e.tema}</td><td>${ej || '—'}</td></tr>`;
  }).join('');
  const filasEj = ejercicios.map((e) => {
    const esc = ESCENAS.find((s) => s.id === e.escena);
    return `<tr><td><a href="#${rutaEj(e)}"><code>${e.id}</code></a></td><td>${tituloCortoEj(e)}<br><span style="color:var(--tinta-3);font-size:12px">${origenEj(e)}</span></td><td class="t-tema">${esc?.corto ?? ''}</td></tr>`;
  }).join('');
  $('#portada').innerHTML = `
    <div class="inicio">
      <div class="i-caja">
        <div class="i-cab">
          <p class="i-sobre">Proyecto final · ELT 220 Electromagnetismo · USFX · Gestión 2/2026</p>
          <h1>EMLab 3D · Laboratorio virtual de electromagnetismo</h1>
          <p>Laboratorio tridimensional de electromagnetismo en tres partes: un <b>laboratorio libre</b> donde armas tu propio experimento, <b>experimentos temáticos</b> de cada tema del curso y los <b>ejercicios de la materia</b> resueltos paso a paso. Todo se calcula en unidades SI y cada resultado se compara con una verificación numérica independiente.</p>
          <div class="i-acciones"><a class="boton prim" href="#lab">Abrir el laboratorio libre</a><a class="boton" href="#${experimentos[0].id}">Experimentos temáticos</a><a class="boton" href="#${rutaEj(ejercicios[0])}">Ejercicios de la materia</a></div>
        </div>
        <div class="i-sec"><h2>1 · Laboratorio libre</h2>
          <table class="tabla"><tbody><tr><td class="t-ico">${ICONOS.lab}</td><td><a href="#lab">Campos E y B</a><br><span>Cargas, líneas, anillos, discos, planos, esferas y cilindros de carga; hilos, espiras, solenoides, imanes y bobinas dibujadas a mano, todo arrastrable en 3D. Sondas, voltímetro, brújulas, plano de corte y equipotenciales 3D. Leyes vivas: Gauss (∯E·dA y ∯B·dA) y Ampère (∮B·dl). Barra de comandos, deshacer y rehacer, experimento compartible por enlace.</span></td></tr><tr><td class="t-ico">${ICONOS.ondas ?? ''}</td><td><a href="#ondas2d">Ondas (FDTD)</a><br><span>Ecuaciones de Maxwell resueltas en el tiempo en la GPU (método de Yee): fuentes, conductores y dieléctricos que se pintan con el ratón; doble rendija, refracción, guía de onda, reflector parabólico, jaula de Faraday y barrido de haz.</span></td></tr></tbody></table>
        </div>
        <div class="i-sec"><h2>2 · Experimentos temáticos (${experimentos.length})</h2>
          <table class="tabla"><thead><tr><th class="t-ico"></th><th>Escena</th><th class="t-tema">Tema del programa</th><th>Ejercicios</th></tr></thead><tbody>${filasEscenas}</tbody></table>
        </div>
        <div class="i-sec"><h2>3 · Ejercicios de la materia (${ejercicios.length})</h2>
          <table class="tabla"><thead><tr><th>Código</th><th>Ejercicio</th><th class="t-tema">Escena</th></tr></thead><tbody>${filasEj}</tbody></table>
        </div>
      </div>
      <aside class="i-caja i-lado">
        <div class="i-sec"><h2>Proyecto</h2><dl>
          <div><dt>Universidad</dt><dd>Universidad Mayor, Real y Pontificia de San Francisco Xavier de Chuquisaca</dd></div>
          <div><dt>Asignatura</dt><dd>ELT 220 Electromagnetismo</dd></div>
          <div><dt>Docente</dt><dd>Ing. Alberto Flores Burgos</dd></div>
          <div><dt>Integrantes</dt><dd>${INTEGRANTES.join('<br>')}</dd></div>
        </dl></div>
        <div class="i-sec"><h2>Ecuaciones de Maxwell</h2><div class="ecuaciones">${ecs.map((x) => `<div>${formula(x, false)}</div>`).join('')}</div></div>
        <div class="i-sec"><h2>Uso</h2><p style="margin:0;color:var(--tinta-2)">Arrastra con el ratón para girar la vista, con el botón derecho para desplazarla y usa la rueda para acercarte. Las cargas y la sonda se arrastran directamente. <kbd>F1</kbd> muestra los atajos de teclado.</p></div>
      </aside>
    </div>`;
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
  if (id.startsWith('lab=')) {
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
