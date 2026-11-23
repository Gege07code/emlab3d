// Laboratorio libre · electrostática (fase A1a del plan v4).
//
// El usuario arma su propio experimento: inserta cargas, líneas y anillos de carga, sondas y
// superficies gaussianas, los arrastra en 3D, edita sus propiedades o escribe comandos.
// Arquitectura (ver CLAUDE.md, «Laboratorio libre»):
//   lab/documento.js   el experimento como datos (SI) con deshacer/rehacer
//   lab/tipos/         qué es cada objeto (propiedades y física)
//   lab/vistas.js      cómo se dibuja cada objeto
//   lab/interfaz.js    panel de objetos, editor, paleta y barra de comandos
//   lab/calculo/       líneas de campo y ley de Gauss en un Web Worker
//   fisica/cargas3d.js, fisica/leyes.js   la física (probada con Node)
// Esta escena solo conecta las piezas: escucha al documento y actualiza vistas, cálculo y panel.

import { Documento } from '../lab/documento.js';
import { TIPOS } from '../lab/tipos/indice.js';
import { VISTAS } from '../lab/vistas.js';
import { crearListaObjetos, crearEditor, crearBarras } from '../lab/interfaz.js';
import { EJEMPLOS } from '../lab/ejemplos.js';
import { aCodigo, desdeCodigo, aTexto, desdeTexto } from '../lab/serializar.js';
import { Calculador } from '../lab/calculo/cliente.js';
import { campoFuentes, potencialFuentes, cargaFuente } from '../fisica/cargas3d.js';
import { dentro } from '../fisica/leyes.js';
import { EPS0 } from '../fisica/constantes.js';
import { LineasCampo } from '../visual/campos.js';
import { escalaLog } from '../visual/colores.js';
import { rampaE } from './comun.js';
import { fmtSI, fmt, tex, texSI } from '../nucleo/formato.js';
import { descargarTexto } from '../nucleo/grafica.js';
import { textoConFormulas } from '../nucleo/ui.js';
import { K } from '../fisica/constantes.js';

const CM = 100;                       // metros → unidades de escena (cm)

/** Redondea a 0,01 mm las coordenadas que cambian al arrastrar (2,5 cm y no 2,500013 cm). */
function redondearPosiciones(cambios) {
  const r = (x) => Math.round(x * 1e5) / 1e5 || 0;   // || 0 evita «−0»
  return Object.fromEntries(Object.entries(cambios).map(([k, v]) => [k, Array.isArray(v) ? v.map(r) : v]));
}
const CLAVE_LOCAL = 'emlab3d.lab';    // copia del último experimento en este navegador
const SUAV = 0.002;                   // suavizado [m] para dibujar cerca de las cargas

export default {
  id: 'lab',
  grupo: 'lab',
  icono: 'lab',
  corto: 'Electrostática',
  subtitulo: 'arma tu propio experimento',
  titulo: 'Laboratorio libre · electrostática',
  tema: 'Laboratorio libre · cargas, distribuciones, instrumentos y ley de Gauss viva',
  resumen: 'Inserta cargas, líneas y anillos de carga, sondas y superficies gaussianas; arrástralos en 3D o escribe comandos. La ley de Gauss se comprueba en vivo.',

  crear(ctx, op = {}) {
    const { raiz, panel, hud, app } = ctx;
    ctx.unidad('cm', 0.01);
    ctx.rejilla({ paso: 1, radio: 20 });
    ctx.enfocar([16, -27, 17], [0, 0, 0]);
    hud.leyenda([
      { color: '#ff4d5e', texto: 'Carga positiva' }, { color: '#4d8bff', texto: 'Carga negativa' },
      { color: '#ff7a45', texto: 'Líneas de E (más intensas: |E| mayor)' },
      { color: '#2563eb', texto: 'Gauss: rojo = E sale, azul = E entra' },
    ]);

    const doc = new Documento();
    const calc = new Calculador();
    const conf = { lineas: true, densidad: 6, nombres: true };
    let seleccion = null;
    let gaussRes = new Map();         // id → { flujo, qenc, teorico } (llega del Worker)

    // ── Panel ──
    const sObj = panel.seccion('Objetos');
    const lista = crearListaObjetos(sObj.html(''), doc, { alSeleccionar: (id) => seleccionar(id) });
    sObj.nota('Arrastra los objetos en el visor (con <kbd>Mayús</kbd>, en vertical). <kbd>Supr</kbd> borra el seleccionado; <kbd>Ctrl+Z</kbd> y <kbd>Ctrl+Y</kbd> deshacen y rehacen.');
    const sProp = panel.seccion('Propiedades');
    const editor = crearEditor(sProp.html(''), doc);
    const sMed = panel.seccion('Mediciones');
    const med = sMed.html('');
    const sEj = panel.seccion('Ejemplos para empezar');
    sEj.botones(Object.entries(EJEMPLOS).map(([k, e]) => ({ texto: e.texto, alHacerClic: () => abrirEjemplo(k) })));
    const notaEj = sEj.nota('');
    const sVis = panel.seccion('Vista');
    sVis.interruptor({ etiqueta: 'Líneas de campo E', valor: conf.lineas, alCambiar: (v) => { conf.lineas = v; lineas.visible = v; if (v) pedirLineas(); } });
    sVis.deslizador({ etiqueta: 'Líneas por nC (regla de Faraday)', min: 2, max: 14, paso: 1, valor: conf.densidad, alCambiar: (v) => { conf.densidad = v; pedirLineas(); } });
    sVis.interruptor({ etiqueta: 'Nombres de los objetos', valor: conf.nombres, alCambiar: (v) => { conf.nombres = v; sincronizar(); } });
    panel.seccion('Modelo', { abierta: false }).nota('Cargas fijas en el vacío, con fórmulas cerradas exactas: Coulomb para las cargas puntuales, integración analítica para el segmento e integrales elípticas para el anillo. No hay conductores: sus cargas no se redistribuyen. Las líneas de campo siguen la regla de Faraday: su número es proporcional a la carga de cada fuente.');
    const cuaderno = panel.seccion('Cálculo (cuaderno)').cuaderno();

    // ── 3D ──
    const lineas = new LineasCampo({ ancho: 2, puntas: true });
    raiz.add(lineas);
    const vistas = new Map();         // id → vista

    function agregarVista(o) {
      const v = VISTAS[o.tipo](o);
      v.tipo = o.tipo;
      raiz.add(v.grupo, ...(v.extra ?? []));
      ctx.interaccion.agregar(v.arrastre ?? v.grupo, {
        plano: (e) => (e.shiftKey ? 'vertical' : 'xy'),
        alIniciar: () => { seleccionar(o.id); doc.iniciarGrupo(`Mover ${o.id}`); },
        alArrastrar: (p) => {
          const obj = doc.obtener(o.id);
          if (!obj) return;
          const def = TIPOS[obj.tipo], pos = def.posicion(obj);
          const lim = 0.25;
          const d0 = v.desfase ?? { x: 0, y: 0, z: 0 };      // la manija puede no estar en el centro
          const destino = [(p.x - d0.x) / CM, (p.y - d0.y) / CM, (p.z - d0.z) / CM].map((x) => Math.max(-lim, Math.min(lim, x)));
          doc.modificar(o.id, redondearPosiciones(def.desplazar(obj, destino.map((x, i) => x - pos[i]))));
        },
        alSoltar: () => doc.cerrarGrupo(),
        alClic: () => seleccionar(o.id),
      });
      vistas.set(o.id, v);
      return v;
    }

    function quitarVista(id) {
      const v = vistas.get(id);
      ctx.interaccion.quitar(v.arrastre ?? v.grupo);
      raiz.remove(v.grupo, ...(v.extra ?? []));
      v.destruir();
      vistas.delete(id);
    }

    /** Pone las vistas 3D al día con el documento (crea, borra y actualiza). */
    function sincronizar() {
      for (const [id, v] of vistas) { const o = doc.obtener(id); if (!o || o.tipo !== v.tipo) quitarVista(id); }
      const fuentes = doc.fuentes();
      const contexto = { fuentes, campo: (x, y, z, out) => campoFuentes(fuentes, x, y, z, out, SUAV) };
      for (const o of doc.objetos) {
        const v = vistas.get(o.id) ?? agregarVista(o);
        v.grupo.visible = o.visible;
        v.grupo.traverse((h) => { if (h.isCSS2DObject) h.visible = o.visible && conf.nombres; });
        v.actualizar(o, contexto);
        v.seleccionar(o.id === seleccion);
      }
    }

    function seleccionar(id) {
      seleccion = id && doc.obtener(id) ? id : null;
      for (const [vid, v] of vistas) v.seleccionar(vid === seleccion);
      lista.seleccionar(seleccion);
      editor.mostrar(seleccion);
      actualizarMediciones();
    }
    ctx.interaccion.alClicVacio = () => seleccionar(null);

    // ── Cálculo en segundo plano (un pedido en curso por tipo; si llegan más, solo el último) ──
    function enSerie(clave, tarea, datosFn, alRecibir) {
      let enCurso = false, pendiente = false;
      const pedir = () => {
        if (enCurso) { pendiente = true; return; }
        enCurso = true; pendiente = false;
        calc.pedir(clave, tarea, datosFn())
          .then((r) => { if (r) alRecibir(r); })
          .catch((e) => console.error(e))
          .finally(() => { enCurso = false; if (pendiente) pedir(); });
      };
      return pedir;
    }

    const pedirLineas = enSerie('lineas', 'lineas',
      () => ({ fuentes: doc.fuentes(), opciones: { lineasPorNC: conf.densidad, limite: 0.3, maxLineas: 220 } }),
      (r) => {
        if (!conf.lineas) return;
        const P = r.puntos;
        for (let i = 0; i < P.length; i++) P[i] *= CM;
        const l = [];
        for (let i = 0; i < r.cortes.length - 1; i++) {
          const a = r.cortes[i], b = r.cortes[i + 1];
          l.push({ puntos: P.subarray(a * 3, b * 3), magnitudes: r.magnitudes.subarray(a, b) });
        }
        lineas.fijar(l, (m) => rampaE(escalaLog(m, 3e2, 3e5)), { cada: 2.4, tamPunta: 1.1 });
      });

    const pedirGauss = enSerie('gauss', 'gauss',
      () => ({
        fuentes: doc.fuentes(), res: 96,
        superficies: doc.objetos.filter((o) => o.tipo === 'gaussiana' && o.visible).map((o) => ({ id: o.id, sup: TIPOS.gaussiana.superficie(o) })),
      }),
      (r) => { gaussRes = new Map(r.map((x) => [x.id, x])); actualizarMediciones(); });

    // ── Mediciones y cuaderno ──
    const E = [0, 0, 0];
    function medirSonda(o, fuentes) {
      const [x, y, z] = o.props.p;
      campoFuentes(fuentes, x, y, z, E);
      const V = potencialFuentes(fuentes, x, y, z);
      // verificación independiente: E = −∇V por diferencias centradas del potencial
      const h = 1e-5;
      const g = [0, 1, 2].map((k) => {
        const a = [x, y, z], b = [x, y, z];
        a[k] += h; b[k] -= h;
        return -(potencialFuentes(fuentes, ...a) - potencialFuentes(fuentes, ...b)) / (2 * h);
      });
      return { E: [...E], mag: Math.hypot(...E), V, gradMag: Math.hypot(...g) };
    }

    function actualizarMediciones() {
      const fuentes = doc.fuentes();
      const sumaQ = fuentes.reduce((s, f) => s + Math.abs(cargaFuente(f)), 0);
      const sondas = doc.objetos.filter((o) => o.tipo === 'sonda' && o.visible);
      const superficies = doc.objetos.filter((o) => o.tipo === 'gaussiana' && o.visible);
      let h = '';
      const bloques = [];
      for (const o of sondas) {
        const m = medirSonda(o, fuentes);
        h += `<div class="lab-med"><b>${o.id}</b><span>|E| = ${fmtSI(m.mag, 'V/m', 4)}</span><span>V = ${fmtSI(m.V, 'V', 4)}</span>
          <span class="lab-med-sub">E = (${m.E.map((v) => fmt(v, 3)).join('; ')}) V/m</span></div>`;
        bloques.push({
          titulo: `Sonda ${o.id}: superposición`,
          datos: [`P=(${o.props.p.map((v) => tex(v, 3)).join(';\\ ')})\\,\\mathrm{m}`, `\\text{${fuentes.length} fuente(s)}`],
          formula: '\\vec E(P)=\\sum_i \\vec E_i(P),\\qquad V(P)=\\sum_i V_i(P)',
          resultado: `|\\vec E|=${texSI(m.mag, 'V/m', 4)},\\qquad V=${texSI(m.V, 'V', 4)}`,
          verif: m.mag > 0 ? { etiqueta: 'Verificación: |E| = |−∇V| por diferencias finitas del potencial', sim: m.gradMag, teo: m.mag, unidad: 'V/m', tolerancia: 0.1 } : undefined,
        });
        // si la sonda está en el eje de un anillo, se compara el campo del anillo SOLO con la fórmula del eje
        for (const f of fuentes.filter((x) => x.tipo === 'anillo')) {
          const nn = Math.hypot(...f.n), n = f.n.map((v) => v / nn);
          const w = [0, 1, 2].map((k) => o.props.p[k] - f.c[k]);
          const z = w[0] * n[0] + w[1] * n[1] + w[2] * n[2];
          const rho = Math.hypot(w[0] - z * n[0], w[1] - z * n[1], w[2] - z * n[2]);
          if (rho > 1e-6) continue;
          const Q = cargaFuente(f), Ea = campoFuentes([f], ...o.props.p);
          const Ez = Ea[0] * n[0] + Ea[1] * n[1] + Ea[2] * n[2];
          const Eeje = (K * Q * z) / (f.R * f.R + z * z) ** 1.5;
          bloques.push({
            titulo: `Sonda ${o.id} en el eje del anillo ${f.id} (campo del anillo solo)`,
            texto: fuentes.length > 1 ? `La sonda mide el campo total; aquí se aísla el aporte de ${f.id}. Para que la lectura de la sonda coincida, oculta las demás fuentes.` : '',
            datos: [`Q=${texSI(Q, 'C', 4)}`, `R=${tex(f.R, 3)}\\,\\mathrm{m}`, `z=${tex(z, 3)}\\,\\mathrm{m}`],
            formula: 'E_z=\\dfrac{kQz}{(R^2+z^2)^{3/2}}',
            reemplazo: `E_z=\\dfrac{(8{,}988\\times10^{9})(${tex(Q, 4)})(${tex(z, 3)})}{((${tex(f.R, 3)})^2+(${tex(z, 3)})^2)^{3/2}}`,
            resultado: `E_z=${texSI(Eeje, 'V/m', 4)}`,
            verif: Math.abs(Eeje) > 0 ? { etiqueta: `Verificación: campo de ${f.id} con integrales elípticas (fórmula general, fuera del eje también) frente a la fórmula del eje`, sim: Ez, teo: Eeje, unidad: 'V/m', tolerancia: 0.01 } : undefined,
          });
        }
      }
      for (const o of superficies) {
        const r = gaussRes.get(o.id);
        const sup = TIPOS.gaussiana.superficie(o);
        const puntuales = doc.objetos.filter((x) => x.visible && x.tipo === 'carga');
        const adentro = puntuales.filter((x) => dentro(sup, x.props.p)).map((x) => x.id);
        // fuentes que tocan la superficie sin atravesarla (o cargas sobre ella): ahí el campo es infinito
        const enBorde = [...new Set((r?.tocan ?? []).map((i) => fuentes[i]?.id).filter(Boolean))];
        if (!r) { h += `<div class="lab-med"><b>${o.id}</b><span>calculando…</span></div>`; continue; }
        h += `<div class="lab-med"><b>${o.id}</b><span>Φ = ${fmtSI(r.flujo, 'V·m', 4)}</span><span>Q<sub>enc</sub> = ${fmtSI(r.qenc, 'C', 4)}</span>
          <span class="lab-med-sub">Q<sub>enc</sub>/ε₀ = ${fmtSI(r.teorico, 'V·m', 4)}</span></div>`;
        bloques.push({
          titulo: `Ley de Gauss en ${o.id} (${o.props.forma})`,
          texto: `Carga encerrada calculada por <b>geometría</b> (qué parte de cada fuente queda dentro)${adentro.length ? `; cargas puntuales dentro: ${adentro.join(', ')}` : ''}. El flujo se integra <b>numéricamente</b> sobre la superficie con el campo de todas las fuentes, también las de afuera, con una cuadratura adaptativa que concentra los puntos donde una línea o un anillo de carga atraviesa la superficie.`,
          datos: [`Q_{enc}=${texSI(r.qenc, 'C', 4)}`, `\\varepsilon_0=8{,}854\\times10^{-12}\\,\\mathrm{F/m}`],
          formula: '\\oint_S \\vec E\\cdot d\\vec A=\\dfrac{Q_{enc}}{\\varepsilon_0}',
          reemplazo: `\\dfrac{Q_{enc}}{\\varepsilon_0}=\\dfrac{${tex(r.qenc, 4)}}{8{,}854\\times10^{-12}}=${texSI(r.teorico, '\\mathrm{V\\cdot m}', 4)}`,
          resultado: `\\Phi=${texSI(r.flujo, '\\mathrm{V\\cdot m}', 4)}`,
          ...(enBorde.length ? { texto: `<b>${enBorde.join(', ')} toca la superficie sin atravesarla</b> (una carga sobre ella o una línea tangente). Ahí el campo es infinito y la ley de Gauss no se puede comprobar: no está definido si esa carga está dentro o fuera. Mueve el objeto o la superficie.` } : {}),
          verif: enBorde.length ? undefined : {
            etiqueta: `Verificación: flujo por cuadratura adaptativa de Gauss–Legendre (${fmt(r.evals, 3)} evaluaciones) frente a Q_enc/ε₀`,
            sim: r.flujo, teo: r.teorico, unidad: 'V·m', tolerancia: 0.01,
            escala: sumaQ / EPS0, escalaNombre: 'Σ|Q|/ε₀',
          },
        });
      }
      if (!h) h = '<p class="lab-vacio">Agrega una sonda o una superficie gaussiana para medir.</p>';
      med.innerHTML = h;
      cuaderno.mostrar(bloques.length ? bloques : [{ titulo: 'Sin mediciones', texto: 'El cuaderno muestra el cálculo de cada sonda (superposición) y de cada superficie gaussiana (flujo frente a carga encerrada).' }]);
      const s = (seleccion && doc.obtener(seleccion)?.tipo === 'sonda') ? doc.obtener(seleccion) : sondas[0];
      if (s) {
        const m = medirSonda(s, fuentes);
        hud.sonda(`Sonda ${s.id} (${s.props.p.map((v) => fmt(v * 100, 3)).join('; ')}) cm  ·  |E| = ${fmtSI(m.mag, 'V/m', 4)}  ·  V = ${fmtSI(m.V, 'V', 4)}`);
      } else hud.sonda('');
    }

    // ── Guardar, compartir y abrir ──
    let tGuardar = null;
    async function guardarEstado() {
      const codigo = await aCodigo(doc);
      if (app.definicion?.id === 'lab') history.replaceState(null, '', `#lab=${codigo}`);
      try { localStorage.setItem(CLAVE_LOCAL, aTexto(doc)); } catch { /* sin almacenamiento */ }
    }
    const archivo = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
    archivo.addEventListener('change', async () => {
      const f = archivo.files[0];
      if (!f) return;
      try { doc.reemplazar(desdeTexto(await f.text()), `Abrir ${f.name}`); seleccionar(null); app.aviso(`Abierto: ${f.name}`); } catch (e) { barras.mensaje(e.message, true); }
      archivo.value = '';
    });

    const barras = crearBarras(app.hudEl, doc, {
      alCrear: (id) => seleccionar(id),
      aviso: (t) => app.aviso(t),
      acciones: {
        deshacer: () => { if (!doc.deshacer()) app.aviso('No hay nada que deshacer'); },
        rehacer: () => { if (!doc.rehacer()) app.aviso('No hay nada que rehacer'); },
        guardar: () => descargarTexto(aTexto(doc), 'experimento.emlab.json', 'application/json'),
        abrir: () => archivo.click(),
        compartir: async () => {
          await guardarEstado();
          try { await navigator.clipboard.writeText(location.href); app.aviso('Enlace copiado: quien lo abra verá este mismo experimento'); } catch { app.aviso('Copia el enlace de la barra de direcciones'); }
        },
      },
    });

    function abrirEjemplo(clave) {
      const e = EJEMPLOS[clave];
      doc.reemplazar(Documento.validar({ formato: 'emlab3d-lab', objetos: e.objetos }), `Ejemplo: ${e.texto}`);
      notaEj.innerHTML = textoConFormulas(e.descripcion);
      barras.limpiarError();
      seleccionar(null);
    }

    // ── Reacción a los cambios del documento ──
    doc.alCambiar(() => {
      if (seleccion && !doc.obtener(seleccion)) seleccion = null;
      barras?.limpiarError();
      sincronizar();
      lista.seleccionar(seleccion);
      editor.refrescar();
      pedirLineas();
      pedirGauss();
      actualizarMediciones();
      clearTimeout(tGuardar);
      tGuardar = setTimeout(guardarEstado, 500);
    });

    // ── Teclado: deshacer, rehacer, borrar ──
    const teclas = (e) => {
      // en la barra de comandos vacía, Ctrl+Z también deshace el experimento
      const barraVacia = e.target.id === 'lab-entrada' && !e.target.value;
      if ((e.target.closest('input, select, textarea') && !barraVacia) || document.body.classList.contains('en-portada')) return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z' && !e.shiftKey) { e.preventDefault(); doc.deshacer(); }
      else if ((e.ctrlKey || e.metaKey) && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); doc.rehacer(); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && seleccion && !barraVacia) { e.preventDefault(); doc.quitar(seleccion); }
      else if (e.key === 'Escape' && seleccion) seleccionar(null);
    };
    window.addEventListener('keydown', teclas);

    // ── Experimento inicial: enlace compartido, último guardado o el dipolo ──
    function cargarInicial(objetos, descripcion) {
      doc.reemplazar(objetos, descripcion);
      doc.pilaDeshacer = []; doc.pilaRehacer = [];
    }
    let local = null;
    try { local = localStorage.getItem(CLAVE_LOCAL); } catch { /* sin almacenamiento */ }
    if (op.codigo) {
      desdeCodigo(op.codigo)
        .then((objs) => { cargarInicial(objs, 'Abrir enlace'); app.aviso('Experimento abierto desde el enlace'); })
        .catch(() => { app.aviso('El enlace no contiene un experimento válido'); cargarInicial(Documento.validar({ formato: 'emlab3d-lab', objetos: EJEMPLOS.dipolo.objetos }), 'Inicio'); });
    } else {
      try { cargarInicial(desdeTexto(local), 'Inicio'); } catch {
        cargarInicial(Documento.validar({ formato: 'emlab3d-lab', objetos: EJEMPLOS.dipolo.objetos }), 'Inicio');
        notaEj.innerHTML = textoConFormulas(EJEMPLOS.dipolo.descripcion);
      }
    }
    editor.mostrar(null);

    return {
      documento: doc,
      vistas,            // para depurar y para las pruebas automáticas
      destruir() {
        window.removeEventListener('keydown', teclas);
        clearTimeout(tGuardar);
        calc.destruir();
        barras.destruir();
        for (const id of [...vistas.keys()]) quitarVista(id);
        hud.sonda('');
      },
    };
  },
};
