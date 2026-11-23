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
  if (['disco', 'plano', 'cilindro'].includes(o.tipo)) return tema.color(o.props.sigma >= 0 ? '#ff4d5e' : '#4d8bff');
  if (o.tipo === 'esfera') return tema.color(o.props.Q >= 0 ? '#ff4d5e' : '#4d8bff');
  if (o.tipo === 'gaussiana') return tema.color('#5eead4');
  if (['hilo', 'espira', 'solenoide', 'bobina'].includes(o.tipo)) return '#b87333';
  if (o.tipo === 'iman') return '#dc2626';
  if (o.tipo === 'ampere') return '#16a34a';
  if (o.tipo === 'faraday') return '#0d9488';
  if (o.tipo === 'particula') return tema.color(o.props.especie === 'electron' || (o.props.especie === 'bolita' && o.props.q < 0) ? '#4d8bff' : '#ff4d5e');
  return tema.css('--tinta-2');
}

const GRUPOS = [
  ['Fuentes', (d) => d.fuente],
  ['Instrumentos', (d) => d.instrumento],
  ['Leyes vivas', (d) => d.ley],
  ['Visualización', (d) => d.vista],
  ['Dinámica', (d) => d.dinamica],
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
  const MENU = (texto, items) => `<div class="lab-menu"><button class="lab-b lab-desp" aria-haspopup="true">${texto} ▾</button><div class="lab-lista-m" hidden>${items.map(([a, t, d]) => `<button class="lab-mi" data-a="${a}"><b>${t}</b><span>${d}</span></button>`).join('')}</div></div>`;
  caja.innerHTML = `<div class="lab-paleta" role="toolbar" aria-label="Insertar objetos">
      ${B('carga+', '+q', 'Carga positiva (2 nC)')}${B('carga-', '−q', 'Carga negativa (−2 nC)')}
      ${MENU('Distribuciones', [['segmento', 'Línea de carga', 'segmento con λ uniforme'], ['anillo', 'Anillo', 'λ uniforme'], ['disco', 'Disco', 'σ uniforme'], ['plano', 'Plano', 'rectángulo con σ uniforme'], ['esfera', 'Esfera', 'Q en el volumen o la superficie'], ['cilindro', 'Cilindro', 'σ en la superficie lateral']])}
      ${MENU('Corrientes', [['hilo', 'Hilo recto', 'con corriente (vuelve lejos)'], ['espira', 'Espira', 'circular o rectangular'], ['solenoide', 'Solenoide', 'hélice de N vueltas'], ['iman', 'Imán', 'cilíndrico, Br = 1,2 T'], ['bobina-mano', 'Bobina a mano', 'dibújala con el ratón']])}
      ${MENU('Instrumentos', [['sonda', 'Sonda E/B/V', 'mide E, B y V en un punto'], ['brujula', 'Brújula', 'se orienta con B'], ['brujulas', 'Rejilla de brújulas', '9 × 9 en el piso'], ['voltimetro', 'Voltímetro', 'V_AB entre dos puntas'], ['corte', 'Plano de corte', 'mapa de V o |E| con isolíneas']])}
      ${MENU('Dinámica', [['particula-e', 'Electrón', 'se lanza con v₀ = 2×10⁶ m/s'], ['particula-p', 'Protón', 'se lanza con v₀ = 2×10⁵ m/s'], ['faraday', 'Espira de Faraday', 'mide Φ y ε = −dΦ/dt'], ['lanzar', '▶ Lanzar partículas', 'o detenerlas y volver a empezar']])}
      ${MENU('Leyes', [['gauss-esfera', 'Gauss: esfera', 'flujo frente a carga encerrada'], ['gauss-cubo', 'Gauss: cubo', 'flujo frente a carga encerrada'], ['ampere', 'Lazo de Ampère', 'circulación de B frente a corriente enlazada']])}
      <span class="lab-sep"></span>
      ${B('deshacer', '↶', 'Deshacer (Ctrl+Z)')}${B('rehacer', '↷', 'Rehacer (Ctrl+Y)')}
      <span class="lab-sep"></span>
      <button class="lab-b" data-a="comandos" title="Mostrar u ocultar la barra de comandos">Comandos</button>
      ${MENU('Archivo', [['compartir', 'Compartir', 'copia un enlace con este experimento'], ['guardar', 'Guardar', 'descarga un archivo .json'], ['abrir', 'Abrir', 'carga un archivo .json']])}
    </div>
    <form class="lab-cmd" autocomplete="off" hidden>
      <label for="lab-entrada">Entrada</label>
      <input id="lab-entrada" spellcheck="false" placeholder="Carga(2 nC; (3; 0; 0) cm)   ·   q1.q = -1 nC   ·   Gauss(esfera; q1; 2 cm)" aria-autocomplete="list">
      <button type="button" class="lab-b" data-a="ayuda" title="Comandos disponibles">?</button>
    </form>
    <div class="lab-sug" hidden role="listbox"></div>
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
  const extras = {};   // acciones que agrega la escena después (por ejemplo, dibujar una bobina)
  const cerrarMenus = () => caja.querySelectorAll('.lab-lista-m').forEach((l) => { l.hidden = true; });
  const fuera = (e) => { if (!e.target.closest('.lab-menu')) cerrarMenus(); };
  document.addEventListener('pointerdown', fuera);
  caja.addEventListener('click', (e) => {
    const d = e.target.closest('.lab-desp');
    if (d) { const l = d.nextElementSibling, abrir = l.hidden; cerrarMenus(); l.hidden = !abrir; return; }
    const b = e.target.closest('[data-a]');
    if (!b) return;
    cerrarMenus();
    const a = b.dataset.a;
    if (a === 'ayuda') { ayuda.hidden = !ayuda.hidden; return; }
    if (a === 'comandos') {
      const f = caja.querySelector('.lab-cmd');
      f.hidden = !f.hidden; b.classList.toggle('activo', !f.hidden);
      if (f.hidden) { ayuda.hidden = true; sug.hidden = true; } else entrada.focus();
      return;
    }
    if (acciones[a]) { acciones[a](); return; }
    if (extras[a]) { extras[a](); return; }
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
      disco: () => doc.crear('disco', { c: libre }),
      plano: () => doc.crear('plano', { c: [libre[0], libre[1], -0.04] }),
      esfera: () => doc.crear('esfera', { c: libre }),
      cilindro: () => doc.crear('cilindro', { c: libre }),
      voltimetro: () => doc.crear('voltimetro', { a: [libre[0] - 0.04, libre[1] - 0.04, 0], b: [libre[0] + 0.04, libre[1] - 0.04, 0] }),
      corte: () => doc.crear('corte', { c: [0, 0, 0] }),
      hilo: () => doc.crear('hilo', { a: [libre[0], libre[1], -0.15], b: [libre[0], libre[1], 0.15] }),
      espira: () => doc.crear('espira', { c: libre }),
      solenoide: () => doc.crear('solenoide', { c: libre }),
      iman: () => doc.crear('iman', { c: libre }),
      brujula: () => doc.crear('brujula', { p: [libre[0] + 0.04, libre[1], 0] }),
      brujulas: () => doc.crear('brujula', { rejilla: '9', tam: 0.2, p: [0, 0, 0] }),
      ampere: () => doc.crear('ampere', { c: libre }),
      'particula-e': () => doc.crear('particula', { especie: 'electron', p: [-0.08, libre[1], 0.01], v: [2e6, 0, 0] }),
      'particula-p': () => doc.crear('particula', { especie: 'proton', p: [-0.08, libre[1], 0.01], v: [2e5, 0, 0] }),
      faraday: () => doc.crear('faraday', { c: [libre[0], libre[1], 0.06] }),
    }[a];
    if (!crear) return;
    const o = crear();
    doc.agregar(o);
    aviso?.(`${o.id} creado · arrástralo en el visor (Mayús: en vertical)`);
    alCrear(o.id);
  });
  // ── Autocompletado: comandos y nombres de objetos; ayuda de la sintaxis del comando actual ──
  const sug = caja.querySelector('.lab-sug');
  const FIRMAS = Object.fromEntries(AYUDA_COMANDOS.map(([c, d]) => [c.split('(')[0].toLowerCase(), [c, d]]));
  const NOMBRES_CMD = [...Object.values(TIPOS).map((t) => t.comando), 'Mover', 'Borrar', 'Deshacer', 'Rehacer', 'Nuevo'];
  let opciones = [], elegida = -1;
  function sugerir() {
    const pos = entrada.selectionStart ?? entrada.value.length, antes = entrada.value.slice(0, pos);
    const palabra = (/[A-Za-zÁÉÍÓÚáéíóúñ_]\w*$/.exec(antes) ?? [''])[0];
    // ¿dentro de los paréntesis de qué comando estamos?
    let nivel = 0, func = null;
    for (let i = antes.length - 1; i >= 0; i--) {
      const ch = antes[i];
      if (ch === ')') nivel++;
      if (ch === '(') { if (nivel === 0) { func = (/([A-Za-zÁÉÍÓÚáéíóúñ]+)\s*$/.exec(antes.slice(0, i)) ?? [])[1]; break; } nivel--; }
    }
    const firma = func && FIRMAS[func.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()];
    opciones = [];
    if (palabra) {
      const p = palabra.toLowerCase();
      const cands = [...(func ? [] : NOMBRES_CMD.map((n) => ({ texto: n, tipo: 'comando' }))), ...doc.objetos.map((o) => ({ texto: o.id, tipo: TIPOS[o.tipo].nombre }))];
      opciones = cands.filter((c) => c.texto.toLowerCase().startsWith(p) && c.texto.toLowerCase() !== p).slice(0, 6);
    }
    elegida = opciones.length ? 0 : -1;
    let h = firma ? `<div class="lab-firma"><code>${esc(firma[0])}</code> ${esc(firma[1])}</div>` : '';
    h += opciones.map((o, i) => `<div class="lab-op${i === elegida ? ' sel' : ''}" data-i="${i}" role="option"><code>${esc(o.texto)}</code><span>${esc(o.tipo)}</span></div>`).join('');
    sug.innerHTML = h;
    sug.hidden = !h;
    sug.dataset.palabra = palabra;
  }
  function aceptar(i) {
    const o = opciones[i];
    if (!o) return false;
    const pos = entrada.selectionStart ?? entrada.value.length, palabra = sug.dataset.palabra ?? '';
    const esComando = o.tipo === 'comando';
    const nuevo = entrada.value.slice(0, pos - palabra.length) + o.texto + (esComando ? '(' : '') + entrada.value.slice(pos);
    entrada.value = nuevo;
    const cursor = pos - palabra.length + o.texto.length + (esComando ? 1 : 0);
    entrada.setSelectionRange(cursor, cursor);
    sugerir();
    return true;
  }
  entrada.addEventListener('input', sugerir);
  entrada.addEventListener('focus', sugerir);
  entrada.addEventListener('blur', () => setTimeout(() => { sug.hidden = true; }, 150));
  entrada.addEventListener('keydown', (e) => {
    if (sug.hidden || !opciones.length) return;
    if (e.key === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); aceptar(elegida); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); e.stopImmediatePropagation();
      elegida = (elegida + (e.key === 'ArrowDown' ? 1 : -1) + opciones.length) % opciones.length;
      sug.querySelectorAll('.lab-op').forEach((x, i) => x.classList.toggle('sel', i === elegida));
    }
  }, true);
  sug.addEventListener('pointerdown', (e) => { const op = e.target.closest('.lab-op'); if (op) { e.preventDefault(); aceptar(Number(op.dataset.i)); entrada.focus(); } });

  return {
    caja, mensaje,
    /** Registra una acción de la paleta que maneja la escena. */
    alAccion(nombre, fn) { extras[nombre] = fn; },
    /** Borra un mensaje de error pendiente (se llama con cada cambio del experimento). */
    limpiarError() { if (msg.classList.contains('error')) { msg.classList.remove('visible', 'error'); clearTimeout(tMsg); } },
    destruir() { clearTimeout(tMsg); document.removeEventListener('pointerdown', fuera); caja.remove(); },
  };
}
