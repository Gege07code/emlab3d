// Panel lateral de controles. Cada escena describe sus controles de forma declarativa
// (deslizadores, interruptores, selectores, lecturas, cuaderno de cálculo y gráficas).

import katex from 'katex';
import { fmt, fmtSI, leerNumero, errorPct, usaEscala } from './formato.js';
import { Grafica } from './grafica.js';
import { etiquetaEj } from '../escenas/ejercicios.js';

const el = (tag, clase, html) => {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (html !== undefined) e.innerHTML = html;
  return e;
};

/** Renderiza LaTeX en línea dentro de un texto: "La carga $q$ vale..." */
export function textoConFormulas(texto) {
  return texto.replace(/\$\$([^$]+)\$\$|\$([^$]+)\$/g, (_, bloque, linea) => {
    try {
      return katex.renderToString(bloque ?? linea, { displayMode: !!bloque, throwOnError: false });
    } catch { return bloque ?? linea; }
  });
}

export function formula(texTexto, bloque = true) {
  return katex.renderToString(texTexto, { displayMode: bloque, throwOnError: false, strict: false });
}

let idSec = 0;

const PREFIJOS = { T: 1e12, G: 1e9, M: 1e6, k: 1e3, m: 1e-3, µ: 1e-6, u: 1e-6, n: 1e-9, p: 1e-12 };
/** Interpreta lo que escribe el usuario: "44,9 kV", "2e-3", "0,5". */
function interpretar(txt, unidad, si) {
  let s = String(txt).trim();
  if (unidad && s.endsWith(unidad)) s = s.slice(0, -unidad.length).trim();
  let f = 1;
  if (si) {
    const m = s.match(/^(.*?\d)\s*([TGMkmµunp])$/);
    if (m) { s = m[1]; f = PREFIJOS[m[2]]; }
  }
  return leerNumero(s) * f;
}

class Seccion {
  constructor(panel, titulo, { abierta = true, icono = '' } = {}) {
    this.panel = panel;
    this.raiz = el('section', 'sec' + (abierta ? ' abierta' : ''));
    const id = `sec-${++idSec}`;
    this.cabecera = el('button', 'sec-cab', `<span>${icono}${titulo}</span><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`);
    this.cabecera.setAttribute('aria-expanded', abierta);
    this.cabecera.setAttribute('aria-controls', id);
    this.cuerpo = el('div', 'sec-cuerpo');
    this.cuerpo.id = id;
    this.cabecera.addEventListener('click', () => {
      const ab = this.raiz.classList.toggle('abierta');
      this.cabecera.setAttribute('aria-expanded', ab);
    });
    this.raiz.append(this.cabecera, this.cuerpo);
    panel.hojas.parametros.appendChild(this.raiz);
  }

  /**
   * Deslizador con valor editable. op: etiqueta, min, max, paso, valor, unidad, log (escala log),
   * cifras, alCambiar(v), formato(v) → texto, si (usar prefijos SI en el valor mostrado).
   */
  deslizador(op) {
    const fila = el('div', 'ctrl');
    const cab = el('div', 'ctrl-cab');
    const lab = el('label', null, op.etiqueta);
    const caja = el('div', 'ctrl-valor');
    const entrada = el('input');
    entrada.type = 'text';
    entrada.inputMode = 'decimal';
    entrada.spellcheck = false;
    const uni = el('span', 'unidad', op.si ? '' : (op.unidad ?? ''));
    caja.append(entrada, uni);
    cab.append(lab, caja);
    const rango = el('input');
    rango.type = 'range';
    const N = 1000;
    rango.min = 0; rango.max = N; rango.step = 1;
    const id = `c${Math.random().toString(36).slice(2, 8)}`;
    rango.id = id; lab.htmlFor = id;
    fila.append(cab, rango);
    this.cuerpo.appendChild(fila);

    const aPos = (v) => op.log
      ? (N * Math.log(v / op.min)) / Math.log(op.max / op.min)
      : (N * (v - op.min)) / (op.max - op.min);
    const aVal = (p) => {
      let v = op.log ? op.min * (op.max / op.min) ** (p / N) : op.min + ((op.max - op.min) * p) / N;
      if (op.paso) v = Math.round(v / op.paso) * op.paso;
      return v;
    };
    const mostrar = (v) => {
      entrada.value = op.formato ? op.formato(v) : op.si ? fmtSI(v, op.unidad ?? '', op.cifras ?? 3) : fmt(v, op.cifras ?? 3);
      const pct = Math.max(0, Math.min(100, aPos(v) / N * 100));
      rango.style.setProperty('--pct', `${pct}%`);
    };
    const ctrl = {
      valor: op.valor,
      el: fila,
      fijar(v, emitir = true) {
        ctrl.valor = v;
        rango.value = aPos(v);
        mostrar(v);
        if (emitir) op.alCambiar?.(v);
      },
      habilitar(si) { rango.disabled = !si; entrada.disabled = !si; fila.classList.toggle('inactivo', !si); },
    };
    rango.addEventListener('input', () => ctrl.fijar(aVal(Number(rango.value))));
    entrada.addEventListener('change', () => {
      const v = interpretar(entrada.value, op.unidad, op.si);
      if (isFinite(v)) ctrl.fijar(Math.min(op.max, Math.max(op.min, v)));
      else mostrar(ctrl.valor);
    });
    entrada.addEventListener('focus', () => entrada.select());
    ctrl.fijar(op.valor, false);
    return ctrl;
  }

  interruptor({ etiqueta, valor = false, alCambiar }) {
    const fila = el('label', 'ctrl interruptor');
    const t = el('span', null, etiqueta);
    const inp = el('input');
    inp.type = 'checkbox';
    inp.checked = valor;
    const sw = el('span', 'sw');
    fila.append(t, inp, sw);
    inp.addEventListener('change', () => alCambiar?.(inp.checked));
    this.cuerpo.appendChild(fila);
    return { get valor() { return inp.checked; }, fijar(v, emitir = true) { inp.checked = v; if (emitir) alCambiar?.(v); }, el: fila };
  }

  /** Selector segmentado (≤ 4 opciones) o desplegable. opciones: [{ valor, texto }] */
  selector({ etiqueta, opciones, valor, alCambiar, desplegable = false }) {
    const fila = el('div', 'ctrl');
    if (etiqueta) fila.appendChild(el('div', 'ctrl-cab', `<label>${etiqueta}</label>`));
    let actual = valor;
    const api = { el: fila, get valor() { return actual; } };
    if (!desplegable && opciones.length <= 4) {
      const grupo = el('div', 'segmentos');
      grupo.setAttribute('role', 'radiogroup');
      const botones = opciones.map((o) => {
        const b = el('button', 'seg', o.texto);
        b.type = 'button';
        b.setAttribute('role', 'radio');
        b.addEventListener('click', () => api.fijar(o.valor));
        grupo.appendChild(b);
        return [o.valor, b];
      });
      api.fijar = (v, emitir = true) => {
        actual = v;
        for (const [val, b] of botones) { b.classList.toggle('activo', val === v); b.setAttribute('aria-checked', val === v); }
        if (emitir) alCambiar?.(v);
      };
      fila.appendChild(grupo);
    } else {
      const sel = el('select', 'desplegable');
      for (const o of opciones) { const op = el('option', null, o.texto); op.value = o.valor; sel.appendChild(op); }
      sel.addEventListener('change', () => api.fijar(sel.value));
      api.fijar = (v, emitir = true) => { actual = v; sel.value = v; if (emitir) alCambiar?.(v); };
      fila.appendChild(sel);
    }
    api.fijar(valor, false);
    this.cuerpo.appendChild(fila);
    return api;
  }

  botones(lista) {
    const fila = el('div', 'botonera');
    const refs = lista.map((b) => {
      const bt = el('button', `btn ${b.tipo ?? ''}`, b.texto);
      bt.type = 'button';
      if (b.titulo) bt.title = b.titulo;
      bt.addEventListener('click', b.alHacerClic);
      fila.appendChild(bt);
      return bt;
    });
    this.cuerpo.appendChild(fila);
    return refs;
  }

  /** Lecturas en vivo. items: [{ id, etiqueta, unidad, si (prefijos), cifras }] */
  lecturas(items) {
    const caja = el('div', 'lecturas');
    const celdas = {};
    for (const it of items) {
      const f = el('div', 'lectura');
      f.innerHTML = `<span class="l-et">${it.etiqueta}</span><span class="l-val">—</span>`;
      celdas[it.id] = { val: f.querySelector('.l-val'), op: it, fila: f };
      caja.appendChild(f);
    }
    this.cuerpo.appendChild(caja);
    return {
      fijar(id, v, estado) {
        const c = celdas[id];
        if (!c) return;
        if (typeof v === 'number' && Math.abs(v) < (c.op.cero ?? 1e-15)) v = 0;
        const txt = typeof v === 'string' ? v
          : c.op.si === false ? `${fmt(v, c.op.cifras ?? 4)} ${c.op.unidad ?? ''}`
            : fmtSI(v, c.op.unidad ?? '', c.op.cifras ?? 4);
        if (c.val.textContent !== txt) c.val.textContent = txt;
        c.fila.dataset.estado = estado ?? '';
      },
      mostrar(id, si) { if (celdas[id]) celdas[id].fila.hidden = !si; },
    };
  }

  /**
   * Cuaderno de cálculo (formato de cuaderno: datos, fórmula, reemplazo, resultado).
   * bloques: [{ titulo, datos: [tex], formula: tex, reemplazo: tex, resultado: tex,
   *             verif: { etiqueta, sim, teo, unidad, tolerancia,
   *                      escala?, escalaNombre?          referencia del error cuando teo ≈ 0
   *                      tipo?: 'modelo', etiquetaSim?, etiquetaTeo?   comparación entre modelos } }]
   */
  cuaderno() {
    const caja = el('div', 'cuaderno');
    this.cuerpo.appendChild(caja);
    const panel = this.panel;
    let ultimo = '';
    let tUltimo = 0, pendiente = null, temporizador = null;
    const api = {
      el: caja,
      /** Muestra los bloques; como mucho 5 veces por segundo (KaTeX es costoso). */
      mostrar(bloques) {
        const ahora = performance.now();
        if (ahora - tUltimo < 200) {
          pendiente = bloques;
          if (!temporizador) temporizador = setTimeout(() => { temporizador = null; if (pendiente) api.mostrar(pendiente); }, 200 - (ahora - tUltimo));
          return;
        }
        pendiente = null;
        const clave = JSON.stringify(bloques);
        if (clave === ultimo) return;
        ultimo = clave;
        tUltimo = ahora;
        let peor = null;
        caja.innerHTML = bloques.map((b) => {
          let h = '<div class="cq-bloque">';
          if (b.titulo) h += `<div class="cq-tit">${b.titulo}</div>`;
          if (b.texto) h += `<p class="cq-txt">${textoConFormulas(b.texto)}</p>`;
          if (b.datos?.length) h += `<div class="cq-datos">${b.datos.map((d) => `<span>${formula(d, false)}</span>`).join('')}</div>`;
          if (b.formula) h += `<div class="cq-f">${formula(b.formula)}</div>`;
          if (b.reemplazo) h += `<div class="cq-r">${formula(b.reemplazo)}</div>`;
          if (b.resultado) h += `<div class="cq-res">${formula(b.resultado)}</div>`;
          if (b.verif) {
            const e = errorPct(b.verif.sim, b.verif.teo, b.verif.escala);
            // tipo 'modelo': compara dos modelos físicos; su diferencia es informativa, no un error.
            const esModelo = b.verif.tipo === 'modelo';
            const ok = esModelo || e < (b.verif.tolerancia ?? 1);
            const porEscala = usaEscala(b.verif.teo, b.verif.escala);
            if (!esModelo && isFinite(e) && (!peor || e > peor.e)) peor = { e, ok };
            h += `<div class="cq-verif ${ok ? 'ok' : 'aviso'}">
              <span class="cq-v-et">${b.verif.etiqueta ?? 'Verificación numérica'}</span>
              <span>${b.verif.etiquetaSim ?? 'Simulación'} <b>${fmtSI(b.verif.sim, b.verif.unidad ?? '', 5)}</b></span>
              <span>${b.verif.etiquetaTeo ?? 'Teoría'} <b>${fmtSI(b.verif.teo, b.verif.unidad ?? '', 5)}</b></span>
              <span class="cq-err">${esModelo ? 'diferencia' : 'error'} ${e < 1e-3 ? '< 0,001' : fmt(e, 2)} %${porEscala ? ` de ${b.verif.escalaNombre ?? 'la escala'}` : ''}</span></div>`;
          }
          return h + '</div>';
        }).join('');
        panel.notificarVerif(peor && { ok: peor.ok, e: peor.e, texto: `${peor.e < 1e-3 ? '< 0,001' : fmt(peor.e, 2)} %` });
      },
    };
    return api;
  }

  grafica(op = {}) { const g = new Grafica(this.cuerpo, op); this.panel.graficas.push(g); return g; }

  nota(html, clase = '') {
    const p = el('div', `nota ${clase}`, textoConFormulas(html));
    this.cuerpo.appendChild(p);
    return p;
  }

  html(contenido) {
    const d = el('div', 'libre', contenido);
    this.cuerpo.appendChild(d);
    return d;
  }
}

const HOJAS = [
  { id: 'parametros', texto: 'Parámetros' },
  { id: 'graficas', texto: 'Gráficas' },
  { id: 'cuaderno', texto: 'Cuaderno' },
];

/**
 * Panel derecho: cabecera con el nombre de la escena y tres pestañas (Parámetros, Gráficas y
 * Cuaderno). Las escenas crean sus secciones como siempre; al terminar, `organizar()` lleva
 * cada gráfica y cada cuaderno a su pestaña.
 */
export class Panel {
  constructor(raiz) {
    this.raiz = raiz;
    this.graficas = [];
    this.oyentesVerif = new Set();
    raiz.innerHTML = `<div class="p-cab"><div class="p-tema"></div><h1 class="p-titulo"></h1></div>
      <div class="p-pestanas" role="tablist">${HOJAS.map((h) => `<button class="p-pest" role="tab" data-hoja="${h.id}">${h.texto}<span class="insignia" hidden></span></button>`).join('')}</div>
      <div class="p-contenido">${HOJAS.map((h) => `<div class="p-hoja" role="tabpanel" data-hoja="${h.id}"></div>`).join('')}</div>`;
    this.hojas = Object.fromEntries(HOJAS.map((h) => [h.id, raiz.querySelector(`.p-hoja[data-hoja="${h.id}"]`)]));
    this.contenido = raiz.querySelector('.p-contenido');
    this.cuerpo = this.hojas.parametros;
    this.activa = 'parametros';
    raiz.querySelector('.p-pestanas').addEventListener('click', (e) => {
      const b = e.target.closest('.p-pest');
      if (b) this.mostrarHoja(b.dataset.hoja);
    });
    this.mostrarHoja('parametros');
  }

  titulo(tema, nombre) {
    this.raiz.querySelector('.p-tema').textContent = tema ?? '';
    this.raiz.querySelector('.p-titulo').textContent = nombre ?? '';
  }

  mostrarHoja(id) {
    if (!this.hojas[id]) return;
    this.activa = id;
    for (const [h, el2] of Object.entries(this.hojas)) el2.hidden = h !== id;
    this.raiz.querySelectorAll('.p-pest').forEach((b) => {
      b.classList.toggle('activa', b.dataset.hoja === id);
      b.setAttribute('aria-selected', b.dataset.hoja === id);
    });
    this.contenido.scrollTop = 0;
  }

  limpiar() {
    for (const g of this.graficas) g.destruir();
    this.graficas = [];
    for (const h of Object.values(this.hojas)) h.innerHTML = '';
    this.verifs = new Map();
    this.notificarVerif(null);
  }

  /** Reparte las secciones en las pestañas y oculta las pestañas vacías. */
  organizar() {
    const param = this.hojas.parametros;
    for (const sec of [...param.querySelectorAll(':scope > .sec')]) {
      const cuerpo = sec.querySelector('.sec-cuerpo');
      if (cuerpo.querySelector('.cuaderno')) { this.hojas.cuaderno.appendChild(sec); continue; }
      const graficas = [...cuerpo.querySelectorAll(':scope > .grafica')];
      if (!graficas.length) continue;
      const otros = [...cuerpo.children].filter((c) => !c.classList.contains('grafica'));
      if (!otros.length) { this.hojas.graficas.appendChild(sec); continue; }
      const titulo = sec.querySelector('.sec-cab span')?.textContent ?? 'Gráfica';
      const nueva = new Seccion(this, titulo);
      this.hojas.graficas.appendChild(nueva.raiz);
      for (const g of graficas) nueva.cuerpo.appendChild(g);
    }
    for (const h of HOJAS) {
      const vacia = !this.hojas[h.id].children.length;
      this.raiz.querySelector(`.p-pest[data-hoja="${h.id}"]`).hidden = vacia;
    }
    // cada escena se abre en Parámetros (ahí están el enunciado y los controles)
    this.mostrarHoja('parametros');
  }

  /** El cuaderno informa el resultado de sus verificaciones; se muestra en la pestaña y en la barra de estado. */
  notificarVerif(res) {
    const ins = this.raiz.querySelector('.p-pest[data-hoja="cuaderno"] .insignia');
    if (ins) {
      ins.hidden = !res;
      if (res) { ins.textContent = res.texto; ins.classList.toggle('aviso', !res.ok); }
    }
    for (const f of this.oyentesVerif) f(res);
  }
  alVerificar(f) { this.oyentesVerif.add(f); }

  seccion(titulo, op) { return new Seccion(this, titulo, op); }

  /** Recuadro de enunciado de ejercicio (al tope del panel). */
  enunciado({ id, titulo, texto, supuestos }) {
    const d = el('div', 'enunciado');
    d.innerHTML = `<div class="enun-cab"><span class="chip">${etiquetaEj(id)}</span><b>${titulo}</b></div>
      <p>${textoConFormulas(texto)}</p>${supuestos ? `<p class="enun-sup">${textoConFormulas(supuestos)}</p>` : ''}`;
    this.hojas.parametros.prepend(d);
    return d;
  }
}
