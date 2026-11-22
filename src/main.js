// Punto de entrada: arma la navegación, la portada y enruta a cada escena.

import './vendor/fuentes.css';
import './vendor/katex.css';
import './estilos.css';
import { App } from './nucleo/app.js';
import { ESCENAS, GRUPOS, EJERCICIOS } from './escenas/indice.js';
import { ICONOS } from './nucleo/iconos.js';
import { formula } from './nucleo/ui.js';

const $ = (s) => document.querySelector(s);

// ── Navegación lateral ───────────────────────────────────
function construirNav() {
  let h = `<div class="nav-grupo"><a href="#inicio" data-id="inicio">${ICONOS.inicio}<span>Inicio</span></a></div>`;
  for (const g of GRUPOS) {
    const items = ESCENAS.filter((e) => e.grupo === g.id);
    if (!items.length) continue;
    h += `<div class="nav-grupo"><h3>${g.titulo}</h3>`;
    for (const e of items) {
      h += `<a href="#${e.id}" data-id="${e.id}">${ICONOS[e.icono ?? e.id] ?? ''}<span>${e.corto}<small>${e.subtitulo}</small></span></a>`;
    }
    h += '</div>';
  }
  const ej = EJERCICIOS.filter((e) => ESCENAS.some((s) => s.id === e.escena));
  if (ej.length) {
    h += `<div class="nav-grupo"><h3>Ejercicios del semestre</h3><div class="ej">`;
    h += ej.map((e) => `<a href="#ej-${e.id.toLowerCase()}" data-id="ej-${e.id.toLowerCase()}" title="${e.titulo}">${e.id}</a>`).join('');
    h += '</div></div>';
  }
  $('.nav').innerHTML = h;
}

// ── Portada ──────────────────────────────────────────────
function construirPortada() {
  const ecs = [
    '\\nabla\\cdot\\vec E=\\dfrac{\\rho}{\\varepsilon_0}',
    '\\nabla\\cdot\\vec B=0',
    '\\nabla\\times\\vec E=-\\dfrac{\\partial\\vec B}{\\partial t}',
    '\\nabla\\times\\vec B=\\mu_0\\vec J+\\mu_0\\varepsilon_0\\dfrac{\\partial\\vec E}{\\partial t}',
  ];
  const tarjetas = ESCENAS.filter((e) => e.id !== 'inicio').map((e) => {
    const ej = EJERCICIOS.filter((x) => x.escena === e.id).map((x) => `<span class="chip">${x.id}</span>`).join('');
    return `<a class="tarjeta" href="#${e.id}">${ICONOS[e.icono ?? e.id] ?? ''}<b>${e.titulo}</b><span class="tt">${e.tema}</span><p>${e.resumen}</p><div class="chips">${ej}</div></a>`;
  }).join('');
  $('#portada').innerHTML = `
    <section class="portada-hero">
      <p class="sobre">Proyecto final · ELT 220 Electromagnetismo · USFX</p>
      <h2>Laboratorio virtual de electromagnetismo en 3D</h2>
      <p class="lead">Cada escena resuelve en tiempo real las leyes del curso (Coulomb, Gauss, Biot–Savart, Faraday y Poynting) y compara su resultado numérico con la solución analítica del cuaderno.</p>
      <div class="ecuaciones">${ecs.map((x) => `<span>${formula(x, false)}</span>`).join('')}</div>
      <div class="cta"><a class="btn-prim" href="#${ESCENAS.find((e) => e.id !== 'inicio')?.id}">Entrar al laboratorio</a><a class="btn-sec" href="#escenas">Ver todas las escenas</a></div>
    </section>
    <section class="portada-cuerpo">
      <h3 id="escenas">Escenas</h3>
      <div class="tarjetas">${tarjetas}</div>
      <div class="creditos">
        <div><b>Universidad</b>Universidad Mayor, Real y Pontificia de San Francisco Xavier de Chuquisaca</div>
        <div><b>Asignatura</b>ELT 220 Electromagnetismo · Gestión 2/2026</div>
        <div><b>Docente</b>Ing. Alberto Flores Burgos</div>
        <div><b>Integrantes</b>Chungara Yucra Jorge Luis<br>Martínez Fernández Luis David<br>Salgueiro Rocabado Marcelo Agustín<br>Inca Tolaba Rodrigo Nelson</div>
      </div>
    </section>`;
  $('#portada').querySelector('a[href="#escenas"]').addEventListener('click', (e) => {
    e.preventDefault();
    $('#escenas').scrollIntoView({ behavior: 'smooth' });
  });
}

construirNav();
construirPortada();

const app = new App({
  visor: $('#visor'), lienzo: $('#lienzo'), panel: $('#panel'), hud: $('#hud'), escenas: ESCENAS,
});
window.emlab = app; // útil para depurar desde la consola

function enrutar() {
  let id = location.hash.replace('#', '') || 'inicio';
  let opciones = {};
  if (id.startsWith('ej-')) {
    const ej = EJERCICIOS.find((e) => `ej-${e.id.toLowerCase()}` === id);
    if (ej) { opciones = { ejercicio: ej.id, ...ej.opciones }; }
    document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('activa', a.dataset.id === id));
    id = ej?.escena ?? 'inicio';
  } else {
    if (!ESCENAS.some((e) => e.id === id)) id = 'inicio';
    document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('activa', a.dataset.id === id));
  }
  document.body.classList.toggle('en-portada', id === 'inicio');
  document.body.classList.remove('menu-abierto');
  $('.btn-menu').setAttribute('aria-expanded', 'false');
  requestAnimationFrame(() => { app.redimensionar(); app.cargar(id, opciones); });
}
window.addEventListener('hashchange', enrutar);
enrutar();

$('.btn-menu').addEventListener('click', () => {
  const ab = document.body.classList.toggle('menu-abierto');
  $('.btn-menu').setAttribute('aria-expanded', ab);
});
