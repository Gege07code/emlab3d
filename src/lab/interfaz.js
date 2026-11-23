// Interfaz del laboratorio libre (DOM, sin Three.js):
//   · panel de objetos (vista algebraica, como GeoGebra): visibilidad, nombre y valor de cada objeto;
//   · editor de propiedades del objeto seleccionado (con unidades y coma decimal);
//   · paleta para insertar objetos y barra de comandos, sobre el visor.
// Todo cambio se hace a través del Documento, así que se puede deshacer.

import { TIPOS } from './tipos/indice.js';
import { ejecutarComando, AYUDA_COMANDOS } from './comandos.js';
import { fmt, leerNumero } from '../nucleo/formato.js';
import { tema } from '../nucleo/tema.js';

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Color de la muestra de cada objeto en la lista (según su tipo y el signo de su carga). */
function colorMuestra(o) {
  if (o.tipo === 'carga') return tema.color(o.props.q >= 0 ? '#ff4d5e' : '#4d8bff');
  if (o.tipo === 'segmento' || o.tipo === 'anillo') return tema.color(o.props.lambda >= 0 ? '#ff4d5e' : '#4d8bff');
  if (o.tipo === 'gaussiana') return tema.color('#5eead4');
  return tema.css('--tinta-2');
}

const GRUPOS = [
  ['Fuentes', (d) => d.fuente],
  ['Instrumentos', (d) => d.instrumento],
  ['Leyes vivas', (d) => d.ley],
];

/** Panel de objetos: una fila por objeto, agrupadas. */
export function crearListaObjetos(contenedor, doc, { alSeleccionar }) {
  contenedor.classList.add('lab-lista');
  let seleccion = null;
  function dibujar() {
    if (!doc.objetos.length) {
      contenedor.innerHTML = '<p class="lab-vacio">Sin objetos. Inserta uno con la paleta del visor o escribe un comando, por ejemplo <code>Carga(2 nC; (0; 0; 0))</code>.</p>';
      return;
    }
    let h = '';
    for (const [titulo, filtro] of GRUPOS) {
      const lista = doc.objetos.filter((o) => filtro(TIPOS[o.tipo]));
      if (!lista.length) continue;
      h += `<div class="lab-grupo">${titulo}</div>`;
      h += lista.map((o) => `<div class="lab-obj${o.id === seleccion ? ' sel' : ''}${o.visible ? '' : ' oculto'}" data-id="${esc(o.id)}">
        <input type="checkbox" class="lab-vis" title="Mostrar u ocultar" ${o.visible ? 'checked' : ''}>
        <span class="lab-muestra" style="background:${colorMuestra(o)}"></span>
        <span class="lab-txt"><b>${esc(o.id)}</b> <span class="lab-tipo">${TIPOS[o.tipo].nombre}</span><br><span class="lab-res">${esc(TIPOS[o.tipo].resumen(o))}</span></span>
        <button class="lab-borrar" title="Borrar (Supr)" aria-label="Borrar ${esc(o.id)}">×</button></div>`).join('');
    }
    contenedor.innerHTML = h;
  }
  contenedor.addEventListener('click', (e) => {
    const fila = e.target.closest('.lab-obj');
    if (!fila) return;
    const id = fila.dataset.id;
    if (e.target.classList.contains('lab-vis')) { doc.modificar(id, { visible: e.target.checked }); return; }
    if (e.target.classList.contains('lab-borrar')) { doc.quitar(id); return; }
    alSeleccionar(id);
  });
  return {
    dibujar,
    seleccionar(id) { seleccion = id; dibujar(); },
  };
}

/** Editor de propiedades del objeto seleccionado. */
export function crearEditor(contenedor, doc) {
  contenedor.classList.add('lab-editor');
  let id = null;
  function campoNumero(clave, valor, factor, sufijo = '', i = null) {
    return `<input class="lab-num" data-clave="${clave}"${i !== null ? ` data-i="${i}"` : ''} value="${fmt(valor / factor, 6)}" inputmode="decimal" aria-label="${clave}${sufijo}">`;
  }
  function dibujar() {
    const o = id && doc.obtener(id);
    if (!o) { contenedor.innerHTML = '<p class="lab-vacio">Selecciona un objeto (clic en el visor o en la lista) para editar sus propiedades.</p>'; return; }
    const def = TIPOS[o.tipo];
    let h = `<div class="lab-ed-cab"><b>${esc(o.id)}</b> · ${def.nombre}</div>`;
    for (const p of def.props) {
      const v = o.props[p.clave];
      h += `<div class="lab-prop"><label>${p.etiqueta}</label><div class="lab-val">`;
      if (p.opciones) h += `<select data-clave="${p.clave}">${p.opciones.map((x) => `<option value="${x.valor}"${x.valor === v ? ' selected' : ''}>${x.texto}</option>`).join('')}</select>`;
      else if (p.vector) h += `<span class="lab-vec">(${[0, 1, 2].map((i) => campoNumero(p.clave, v[i], p.factor, ` ${'xyz'[i]}`, i)).join('; ')})</span>`;
      else h += campoNumero(p.clave, v, p.factor);
      h += `<span class="lab-uni">${p.unidad ?? ''}</span></div></div>`;
    }
    contenedor.innerHTML = h;
  }
  function aplicar(input) {
    const o = doc.obtener(id);
    if (!o) return;
    const clave = input.dataset.clave;
    const desc = TIPOS[o.tipo].props.find((p) => p.clave === clave);
    if (desc.opciones) { doc.modificar(id, { [clave]: input.value }); return; }
    const v = leerNumero(input.value);
    if (!isFinite(v)) { input.classList.add('mal'); return; }
    input.classList.remove('mal');
    let nuevo = v * desc.factor;
    if (desc.min !== undefined && !desc.vector) nuevo = Math.max(desc.min * desc.factor, Math.min(desc.max * desc.factor, nuevo));
    if (desc.vector) {
      const arr = [...o.props[clave]];
      arr[Number(input.dataset.i)] = nuevo;
      if (Math.hypot(...arr) === 0 && desc.unidad === '') { input.classList.add('mal'); return; }
      doc.modificar(id, { [clave]: arr });
    } else doc.modificar(id, { [clave]: nuevo });
  }
  contenedor.addEventListener('change', (e) => { if (e.target.matches('input, select')) aplicar(e.target); });
  contenedor.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input')) { aplicar(e.target); e.target.select(); } });
  return {
    mostrar(nuevoId) { id = nuevoId; dibujar(); },
    /** Refresca los valores si cambió el documento (sin perder el foco de un campo en edición). */
    refrescar() { if (!contenedor.contains(document.activeElement)) dibujar(); },
  };
}

/** Paleta para insertar objetos + barra de comandos, dentro del visor. */
export function crearBarras(hud, doc, { alCrear, acciones, aviso }) {
  const caja = document.createElement('div');
  caja.className = 'lab-barras';
  const B = (accion, texto, titulo) => `<button class="lab-b" data-a="${accion}" title="${titulo}">${texto}</button>`;
  caja.innerHTML = `<div class="lab-paleta" role="toolbar" aria-label="Insertar objetos">
      <span class="lab-pt">Insertar</span>
      ${B('carga+', '+q', 'Carga positiva (2 nC)')}${B('carga-', '−q', 'Carga negativa (−2 nC)')}
      ${B('segmento', 'Línea', 'Línea de carga (segmento)')}${B('anillo', 'Anillo', 'Anillo de carga')}
      <span class="lab-sep"></span>
      ${B('sonda', 'Sonda', 'Sonda: mide E y V')}${B('gauss-esfera', 'Gauss ○', 'Superficie gaussiana esférica')}${B('gauss-cubo', 'Gauss □', 'Superficie gaussiana cúbica')}
      <span class="lab-sep"></span>
      ${B('deshacer', '↶', 'Deshacer (Ctrl+Z)')}${B('rehacer', '↷', 'Rehacer (Ctrl+Y)')}
      ${B('compartir', 'Compartir', 'Copiar un enlace con este experimento')}${B('guardar', 'Guardar', 'Guardar el experimento en un archivo')}${B('abrir', 'Abrir', 'Abrir un experimento guardado')}
    </div>
    <form class="lab-cmd" autocomplete="off">
      <label for="lab-entrada">Entrada</label>
      <input id="lab-entrada" spellcheck="false" placeholder="Carga(2 nC; (3; 0; 0) cm)   ·   q1.q = -1 nC   ·   Gauss(esfera; q1; 2 cm)">
      <button type="button" class="lab-b" data-a="ayuda" title="Comandos disponibles">?</button>
    </form>
    <div class="lab-msg" role="status"></div>
    <div class="lab-ayuda" hidden><b>Comandos</b> (argumentos separados con «;», coma o punto decimal; sin unidad: cm, nC y nC/m)
      <table>${AYUDA_COMANDOS.map(([c, d]) => `<tr><td><code>${esc(c)}</code></td><td>${esc(d)}</td></tr>`).join('')}</table></div>`;
  hud.appendChild(caja);
  const entrada = caja.querySelector('input'), msg = caja.querySelector('.lab-msg'), ayuda = caja.querySelector('.lab-ayuda');
  const historial = [];
  let posHist = 0, tMsg = null;
  const mensaje = (t, error = false) => {
    msg.textContent = t; msg.classList.toggle('error', error); msg.classList.add('visible');
    clearTimeout(tMsg); tMsg = setTimeout(() => msg.classList.remove('visible'), error ? 6000 : 2500);
  };
  caja.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const t = entrada.value;
    try {
      const r = ejecutarComando(doc, t);
      historial.push(t); posHist = historial.length;
      entrada.value = '';
      mensaje(r.mensaje);
      if (r.id) alCrear(r.id);
    } catch (err) { mensaje(err.message, true); }
  });
  entrada.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' && posHist > 0) { entrada.value = historial[--posHist]; e.preventDefault(); }
    if (e.key === 'ArrowDown') { posHist = Math.min(historial.length, posHist + 1); entrada.value = historial[posHist] ?? ''; e.preventDefault(); }
    if (e.key === 'Escape') entrada.blur();
  });
  caja.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a;
    if (a === 'ayuda') { ayuda.hidden = !ayuda.hidden; return; }
    if (acciones[a]) { acciones[a](); return; }
    // inserción: el objeto nuevo aparece cerca del centro, desplazado para no tapar a otro
    const n = doc.objetos.length;
    const libre = [((n % 5) - 2) * 0.02, -0.03 + Math.floor(n / 5) * 0.02, 0];
    const crear = {
      'carga+': () => doc.crear('carga', { q: 2e-9, p: libre }),
      'carga-': () => doc.crear('carga', { q: -2e-9, p: libre }),
      segmento: () => doc.crear('segmento', { a: [libre[0] - 0.04, libre[1], 0], b: [libre[0] + 0.04, libre[1], 0] }),
      anillo: () => doc.crear('anillo', { c: libre }),
      sonda: () => doc.crear('sonda', { p: [libre[0] + 0.03, libre[1] - 0.03, 0] }),
      'gauss-esfera': () => doc.crear('gaussiana', { forma: 'esfera', c: libre }),
      'gauss-cubo': () => doc.crear('gaussiana', { forma: 'cubo', tam: 0.08, c: libre }),
    }[a];
    if (!crear) return;
    const o = crear();
    doc.agregar(o);
    aviso?.(`${o.id} creado · arrástralo en el visor (Mayús: en vertical)`);
    alCrear(o.id);
  });
  return {
    caja, mensaje,
    /** Borra un mensaje de error pendiente (se llama con cada cambio del experimento). */
    limpiarError() { if (msg.classList.contains('error')) { msg.classList.remove('visible', 'error'); clearTimeout(tMsg); } },
    destruir() { clearTimeout(tMsg); caja.remove(); },
  };
}
