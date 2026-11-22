// Gráficas 2D en canvas, ligeras y nítidas (alta densidad de píxeles), con ejes "bonitos".

import { fmt, fmtSI } from './formato.js';

/** Valor con prefijo SI y 4 cifras para el recuadro del cursor. */
const fmtSIg = (v, u) => fmtSI(v, u, 4);
import { tema } from './tema.js';

/** Descarga un texto como archivo (con BOM para que Excel lea bien las tildes). */
export function descargarTexto(texto, nombre, tipo = 'text/plain') {
  const url = URL.createObjectURL(new Blob(['﻿' + texto], { type: `${tipo};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url; a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Número para CSV en formato boliviano: coma decimal, 8 cifras significativas. */
const numCsv = (v) => (Number.isInteger(v) ? String(v) : Number(v.toPrecision(8)).toString()).replace('.', ',');

function pasoBonito(rango, objetivo = 5) {
  const crudo = rango / objetivo;
  const mag = 10 ** Math.floor(Math.log10(crudo));
  const n = crudo / mag;
  const f = n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10;
  return f * mag;
}

export class Grafica {
  /**
   * opciones: alto, ejeX:{etiqueta}, ejeY:{etiqueta}, x:[min,max] fijo, y:[min,max] fijo,
   * simetricaY: el rango Y se hace simétrico respecto de 0
   */
  constructor(contenedor, op = {}) {
    this.op = op;
    this.raiz = document.createElement('div');
    this.raiz.className = 'grafica';
    this.lienzo = document.createElement('canvas');
    this.lienzo.style.height = `${op.alto ?? 170}px`;
    this.raiz.appendChild(this.lienzo);
    const bCsv = document.createElement('button');
    bCsv.className = 'g-csv';
    bCsv.type = 'button';
    bCsv.textContent = 'CSV';
    bCsv.title = 'Descargar los datos de esta gráfica (CSV)';
    bCsv.addEventListener('click', () => {
      const nombre = (op.ejeY?.etiqueta ?? 'grafica').normalize('NFD').replace(/[^\w]+/g, '_').replace(/^_|_$/g, '') || 'grafica';
      descargarTexto(this.csv(), `emlab3d_${nombre}.csv`, 'text/csv');
    });
    this.raiz.appendChild(bCsv);
    if (op.leyenda !== false) {
      this.leyenda = document.createElement('div');
      this.leyenda.className = 'grafica-leyenda';
      this.raiz.appendChild(this.leyenda);
    }
    contenedor.appendChild(this.raiz);
    this.series = new Map();
    this.marcas = [];
    this.lineasH = [];
    this.pendiente = false;
    this.cursor = null;          // posición del cursor de lectura (px dentro del lienzo) o null
    this.ro = new ResizeObserver(() => this.dibujar());
    this.ro.observe(this.lienzo);
    // cursor de lectura: al pasar el ratón (o tocar) se leen los valores de cada serie
    const mover = (e) => {
      const r = this.lienzo.getBoundingClientRect();
      this.cursor = { x: e.clientX - r.left, y: e.clientY - r.top };
      this.pedirDibujo();
    };
    this.lienzo.addEventListener('pointermove', mover);
    this.lienzo.addEventListener('pointerdown', mover);
    this.lienzo.addEventListener('pointerleave', () => { this.cursor = null; this.pedirDibujo(); });
    this.lienzo.style.cursor = 'crosshair';
    this.lienzo.style.touchAction = 'pan-y';
  }

  /** datos: arreglo de [x, y]. estilo: 'linea' | 'puntos' | 'discontinua' | 'area' */
  serie(nombre, datos, { color = '#e6edf5', estilo = 'linea', ancho = 2 } = {}) {
    this.series.set(nombre, { datos, color: tema.color(color), estilo, ancho });
    this.pedirDibujo();
    return this;
  }
  quitarSerie(nombre) { this.series.delete(nombre); this.pedirDibujo(); }
  limpiar() { this.series.clear(); this.marcas = []; this.lineasH = []; this.pedirDibujo(); }
  /** Línea vertical de referencia (por ejemplo, la posición actual). */
  marcaX(x, color = '#5eead4', texto = '') { this.marcas = [{ x, color: tema.color(color), texto }]; this.pedirDibujo(); }
  /** Línea horizontal de referencia (por ejemplo, un umbral). */
  lineaY(y, color = '#f87171', texto = '') { this.lineasH = [{ y, color: tema.color(color), texto }]; this.pedirDibujo(); }
  fijarRango(x, y) { if (x) this.op.x = x; if (y) this.op.y = y; this.pedirDibujo(); }

  pedirDibujo() {
    if (this.pendiente) return;
    this.pendiente = true;
    requestAnimationFrame(() => { this.pendiente = false; this.dibujar(); });
  }

  dibujar() {
    const c = this.lienzo;
    const w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    // rango automático
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const s of this.series.values()) {
      for (const [x, y] of s.datos) {
        if (!isFinite(x) || !isFinite(y)) continue;
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    for (const l of this.lineasH) { y0 = Math.min(y0, l.y); y1 = Math.max(y1, l.y); }
    if (this.op.x) [x0, x1] = this.op.x;
    if (this.op.y) [y0, y1] = this.op.y;
    if (!isFinite(x0)) { x0 = 0; x1 = 1; }
    if (!isFinite(y0)) { y0 = 0; y1 = 1; }
    if (!this.op.y) {
      if (this.op.incluirCero !== false) { y0 = Math.min(y0, 0); y1 = Math.max(y1, 0); }
      if (this.op.simetricaY) { const m = Math.max(Math.abs(y0), Math.abs(y1)); y0 = -m; y1 = m; }
      const pad = (y1 - y0) * 0.08 || 1;
      if (y1 !== 0 || y0 === 0) y1 += pad;
      if (y0 < 0) y0 -= pad;
    }
    if (x1 === x0) x1 = x0 + 1;
    if (y1 === y0) y1 = y0 + 1;

    // prefijo SI automático para el eje Y (p. ej. T → mT) cuando se indica la unidad
    let fy = 1, prefY = '';
    if (this.op.ejeY?.unidad) {
      const m = Math.max(Math.abs(y0), Math.abs(y1));
      const e3 = m > 0 ? Math.floor(Math.log10(m) / 3) * 3 : 0;
      const P = { 12: 'T', 9: 'G', 6: 'M', 3: 'k', 0: '', '-3': 'm', '-6': 'µ', '-9': 'n', '-12': 'p', '-15': 'f' };
      if (P[e3] !== undefined) { fy = 10 ** e3; prefY = P[e3]; }
    }
    const izq = 48, der = 10, arr = 10, aba = 28;
    const pw = w - izq - der, ph = h - arr - aba;
    const X = (x) => izq + ((x - x0) / (x1 - x0)) * pw;
    const Y = (y) => arr + (1 - (y - y0) / (y1 - y0)) * ph;

    // cuadrícula y ejes
    const cTexto = tema.css('--tinta-3') || '#737e8c', cEtiq = tema.css('--tinta-2') || '#475263';
    const cRejilla = tema.css('--borde') || '#d3d8df', cCero = tema.css('--borde-2') || '#b9c0ca';
    const fuente = tema.css('--sans') || 'system-ui, sans-serif';
    g.font = `11px ${fuente}`;
    g.textBaseline = 'middle';
    g.strokeStyle = cRejilla;
    g.fillStyle = cTexto;
    g.lineWidth = 1;
    const px = pasoBonito(x1 - x0, Math.max(2, Math.floor(pw / 70)));
    const py = pasoBonito(y1 - y0, Math.max(2, Math.floor(ph / 34)));
    g.textAlign = 'center';
    for (let x = Math.ceil(x0 / px) * px; x <= x1 + px * 1e-6; x += px) {
      g.beginPath(); g.moveTo(X(x), arr); g.lineTo(X(x), arr + ph); g.stroke();
      g.fillText(fmt(Math.abs(x) < px * 1e-6 ? 0 : x, 3), X(x), h - aba + 13);
    }
    g.textAlign = 'right';
    for (let y = Math.ceil(y0 / py) * py; y <= y1 + py * 1e-6; y += py) {
      g.beginPath(); g.moveTo(izq, Y(y)); g.lineTo(izq + pw, Y(y)); g.stroke();
      g.fillText(fmt(Math.abs(y) < py * 1e-6 ? 0 : y / fy, 3), izq - 6, Y(y));
    }
    if (y0 < 0 && y1 > 0) {
      g.strokeStyle = cCero;
      g.beginPath(); g.moveTo(izq, Y(0)); g.lineTo(izq + pw, Y(0)); g.stroke();
    }
    // etiquetas de ejes
    g.fillStyle = cEtiq;
    g.font = `11px ${fuente}`;
    if (this.op.ejeX?.etiqueta) { g.textAlign = 'right'; g.fillText(this.op.ejeX.etiqueta, izq + pw, h - 6); }
    if (this.op.ejeY?.etiqueta) { g.textAlign = 'left'; g.fillText(this.op.ejeY.unidad !== undefined ? `${this.op.ejeY.etiqueta} [${prefY}${this.op.ejeY.unidad}]` : this.op.ejeY.etiqueta, izq + 4, arr + 7); }

    // recorte del área de trazado
    g.save();
    g.beginPath(); g.rect(izq, arr, pw, ph); g.clip();
    for (const l of this.lineasH) {
      g.strokeStyle = l.color; g.setLineDash([5, 4]); g.lineWidth = 1.3;
      g.beginPath(); g.moveTo(izq, Y(l.y)); g.lineTo(izq + pw, Y(l.y)); g.stroke();
      g.setLineDash([]);
      if (l.texto) { g.fillStyle = l.color; g.textAlign = 'right'; g.fillText(l.texto, izq + pw - 4, Y(l.y) - 8); }
    }
    for (const s of this.series.values()) {
      g.strokeStyle = s.color; g.fillStyle = s.color; g.lineWidth = s.ancho;
      if (s.estilo === 'puntos') {
        for (const [x, y] of s.datos) {
          if (!isFinite(y)) continue;
          g.beginPath(); g.arc(X(x), Y(y), 3.2, 0, Math.PI * 2); g.fill();
        }
        continue;
      }
      g.setLineDash(s.estilo === 'discontinua' ? [6, 4] : []);
      g.beginPath();
      let primero = true;
      for (const [x, y] of s.datos) {
        if (!isFinite(y)) { primero = true; continue; }
        if (primero) { g.moveTo(X(x), Y(y)); primero = false; } else g.lineTo(X(x), Y(y));
      }
      g.stroke();
      if (s.estilo === 'area' && s.datos.length) {
        g.lineTo(X(s.datos[s.datos.length - 1][0]), Y(Math.max(y0, 0)));
        g.lineTo(X(s.datos[0][0]), Y(Math.max(y0, 0)));
        g.globalAlpha = 0.12; g.fill(); g.globalAlpha = 1;
      }
      g.setLineDash([]);
    }
    for (const m of this.marcas) {
      g.strokeStyle = m.color; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(X(m.x), arr); g.lineTo(X(m.x), arr + ph); g.stroke();
    }
    g.restore();

    // cursor de lectura: línea vertical, punto sobre cada serie y recuadro con los valores
    if (this.cursor && this.cursor.x >= izq && this.cursor.x <= izq + pw) {
      const xc = x0 + ((this.cursor.x - izq) / pw) * (x1 - x0);
      const lect = [];
      for (const [nombre, s] of this.series) {
        if (nombre.startsWith('_') || !s.datos.length) continue;
        let mejor = null, dm = Infinity;
        for (const p of s.datos) {
          if (!isFinite(p[1])) continue;
          const d = Math.abs(p[0] - xc);
          if (d < dm) { dm = d; mejor = p; }
        }
        if (mejor && dm <= (x1 - x0) * 0.04) lect.push({ nombre, color: s.color, x: mejor[0], y: mejor[1] });
      }
      g.strokeStyle = cEtiq; g.lineWidth = 1; g.setLineDash([3, 3]);
      g.beginPath(); g.moveTo(this.cursor.x, arr); g.lineTo(this.cursor.x, arr + ph); g.stroke();
      g.setLineDash([]);
      for (const l of lect) {
        g.fillStyle = l.color; g.strokeStyle = tema.css('--sup') || '#fff'; g.lineWidth = 1.5;
        g.beginPath(); g.arc(X(l.x), Y(l.y), 3.6, 0, Math.PI * 2); g.fill(); g.stroke();
      }
      const uy = this.op.ejeY?.unidad;
      const x0l = lect[0]?.x ?? xc;
      const lineas = [`${this.op.ejeX?.etiqueta ?? 'x'} = ${fmt(x0l, 4)}`,
        ...lect.map((l) => `${l.nombre}${Math.abs(l.x - x0l) > (x1 - x0) * 1e-3 ? ` (en ${fmt(l.x, 3)})` : ''}: ${uy !== undefined ? fmtSIg(l.y, uy) : fmt(l.y, 4)}`)];
      g.font = `11px ${fuente}`;
      const anchoT = Math.max(...lineas.map((t) => g.measureText(t).width)) + 14;
      const altoT = lineas.length * 14 + 8;
      let bx = this.cursor.x + 10;
      if (bx + anchoT > w - 4) bx = this.cursor.x - anchoT - 10;
      const by = arr + 4;
      g.fillStyle = tema.css('--sup') || '#fff'; g.strokeStyle = tema.css('--borde-2') || '#999'; g.lineWidth = 1;
      g.fillRect(bx, by, anchoT, altoT); g.strokeRect(bx + 0.5, by + 0.5, anchoT - 1, altoT - 1);
      g.textAlign = 'left'; g.textBaseline = 'middle';
      lineas.forEach((t, i) => {
        g.fillStyle = i === 0 ? cEtiq : (lect[i - 1]?.color ?? cEtiq);
        g.fillText(t, bx + 7, by + 11 + i * 14);
      });
    }

    if (this.leyenda) {
      const html = [...this.series.entries()]
        .filter(([n]) => !n.startsWith('_'))
        .map(([n, s]) => `<span><i style="background:${s.color};${s.estilo === 'discontinua' ? 'height:2px;border-top:2px dashed ' + s.color + ';background:none' : ''}${s.estilo === 'puntos' ? ';border-radius:50%;width:8px;height:8px' : ''}"></i>${n}</span>`)
        .join('');
      if (html !== this._leyendaHtml) { this.leyenda.innerHTML = html; this._leyendaHtml = html; }
    }
  }

  /** Datos de la gráfica en CSV (formato largo: serie; x; y). */
  csv() {
    const ex = this.op.ejeX?.etiqueta ?? 'x';
    const ey = this.op.ejeY?.etiqueta ?? 'y';
    const uy = this.op.ejeY?.unidad !== undefined ? ` [${this.op.ejeY.unidad}]` : '';
    const filas = [`Gráfica;${ey}${uy} en función de ${ex}`, `Serie;${ex};${ey}${uy}`];
    for (const [nombre, s] of this.series) {
      if (nombre.startsWith('_')) continue;
      for (const [x, y] of s.datos) if (isFinite(x) && isFinite(y)) filas.push(`${nombre};${numCsv(x)};${numCsv(y)}`);
    }
    return filas.join('\r\n');
  }

  destruir() { this.ro.disconnect(); this.raiz.remove(); }
}

/** Serie temporal con capacidad fija (para gráficas en tiempo real). */
export class SerieTiempo {
  constructor(cap = 600) { this.cap = cap; this.datos = []; }
  agregar(t, v) { this.datos.push([t, v]); if (this.datos.length > this.cap) this.datos.shift(); }
  limpiar() { this.datos = []; }
}
