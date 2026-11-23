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
import { VISTAS, EJES_CORTE, RES_CORTE } from '../lab/vistas.js';
import { crearListaObjetos, crearEditor, crearBarras } from '../lab/interfaz.js';
import { EJEMPLOS } from '../lab/ejemplos.js';
import { aCodigo, desdeCodigo, aTexto, desdeTexto } from '../lab/serializar.js';
import { Calculador } from '../lab/calculo/cliente.js';
import { campoFuentes, potencialFuentes, cargaFuente } from '../fisica/cargas3d.js';
import { dentro } from '../fisica/leyes.js';
import { EPS0 } from '../fisica/constantes.js';
import { LineasCampo, FlujoParticulas } from '../visual/campos.js';
import * as THREE from 'three';
import { escalaLog, escalaLogSigno, mapaCalor, mapaDivergente } from '../visual/colores.js';
import { marcasLog, marcasLogSigno } from '../nucleo/barracolor.js';
import { rampaE, rampaB } from './comun.js';
import { MU0 } from '../fisica/constantes.js';
import { Dinamica } from '../lab/dinamica.js';
import { conductorDe } from '../fisica/corrientes3d.js';
import { flujoPorB, inductanciaMutua, alambresQueCruzan } from '../fisica/induccion3d.js';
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
  corto: 'Campos E y B',
  subtitulo: 'arma tu propio experimento',
  titulo: 'Laboratorio libre · campos eléctricos y magnéticos',
  tema: 'Laboratorio libre · cargas, corrientes, imanes, instrumentos y leyes vivas',
  resumen: 'Inserta cargas y distribuciones, hilos, espiras, solenoides, imanes, sondas, brújulas, voltímetros, superficies gaussianas y lazos de Ampère; arrástralos en 3D o escribe comandos. Las leyes de Gauss y de Ampère se comprueban en vivo.',

  crear(ctx, op = {}) {
    const { raiz, panel, hud, app } = ctx;
    ctx.unidad('cm', 0.01);
    ctx.rejilla({ paso: 1, radio: 20 });
    ctx.enfocar([16, -27, 17], [0, 0, 0]);
    hud.leyenda([
      { color: '#ff4d5e', texto: 'Carga positiva' }, { color: '#4d8bff', texto: 'Carga negativa' },
      { color: '#ff7a45', texto: 'Líneas de E (más intensas: |E| mayor)' },
      { color: '#38bdf8', texto: 'Líneas de B (corrientes e imanes)' },
      { color: '#2563eb', texto: 'Gauss: rojo = E sale, azul = E entra' },
    ]);

    const doc = new Documento();
    const din = new Dinamica(doc);      // lo que cambia con el tiempo (no se guarda en el documento)
    const calc = new Calculador();
    const conf = { lineas: true, densidad: 6, nombres: true, equipot: false, lineasB: true, densidadB: 8, flujo: true };
    let seleccion = null;
    let gaussRes = new Map();         // id → { flujo, qenc, teorico } (llega del Worker)

    // ── Panel ──
    const sAprende = panel.seccion('Aprende con el laboratorio');
    sAprende.nota('Actividades cortas: el recuadro te dice qué hacer y no avanza hasta que lo hagas.');
    sAprende.botones([
      { texto: 'Descubre la ley de Gauss', alHacerClic: () => empezarActividad('gauss') },
      { texto: 'Ley de Ampère con dos hilos', alHacerClic: () => empezarActividad('ampere') },
      { texto: 'Inducción: el imán y la espira', alHacerClic: () => empezarActividad('faraday') },
    ]);
    const sObj = panel.seccion('Objetos');
    const lista = crearListaObjetos(sObj.html(''), doc, { alSeleccionar: (id) => seleccionar(id) });
    sObj.nota('Clic en un objeto para ver y cambiar sus datos. <kbd>Supr</kbd> lo borra; <kbd>Ctrl+Z</kbd> deshace.');
    const sProp = panel.seccion('Propiedades');
    const editor = crearEditor(sProp.html(''), doc);
    const sMed = panel.seccion('Mediciones');
    const med = sMed.html('');
    const sDin = panel.seccion('Dinámica', { abierta: false });
    sDin.botones([
      { texto: '▶ Lanzar partículas', tipo: 'prim', alHacerClic: () => lanzar() },
      { texto: '■ Detener', alHacerClic: () => detenerParticulas() },
    ]);
    sDin.interruptor({ etiqueta: 'Las partículas interactúan entre sí (Coulomb)', valor: false, alCambiar: (v) => { din.interactuan = v; if (din.particulas) lanzar(); } });
    const notaDin = sDin.nota('Las espiras de Faraday miden Φ y ε = −dΦ/dt en tiempo real: arrástralas o haz que giren; con corriente alterna o un imán que oscila, el flujo cambia solo.');
    const gPhi = panel.seccion('Inducción: flujo Φ(t)').grafica({ alto: 140, ejeX: { etiqueta: 't [s]' }, ejeY: { etiqueta: 'Φ', unidad: 'Wb' } });
    const gFem = panel.seccion('Inducción: FEM ε(t) = −dΦ/dt').grafica({ alto: 140, ejeX: { etiqueta: 't [s]' }, ejeY: { etiqueta: 'ε', unidad: 'V' }, simetricaY: true });
    const gEn = panel.seccion('Energía de las partículas').grafica({ alto: 140, ejeX: { etiqueta: 't simulado [s]' }, ejeY: { etiqueta: 'E', unidad: 'J' } });
    const sEj = panel.seccion('Ejemplos');
    sEj.botones(Object.entries(EJEMPLOS).map(([k, e]) => ({ texto: e.texto, alHacerClic: () => abrirEjemplo(k) })));
    const notaEj = sEj.nota('');
    const sVis = panel.seccion('Vista', { abierta: false });
    sVis.interruptor({ etiqueta: 'Líneas de campo E', valor: conf.lineas, alCambiar: (v) => { conf.lineas = v; lineas.visible = v; if (v) pedirLineas(); } });
    sVis.deslizador({ etiqueta: 'Líneas por nC (regla de Faraday)', min: 2, max: 14, paso: 1, valor: conf.densidad, alCambiar: (v) => { conf.densidad = v; pedirLineas(); } });
    sVis.interruptor({ etiqueta: 'Líneas de campo B', valor: conf.lineasB, alCambiar: (v) => { conf.lineasB = v; lineasB.visible = v; if (v) pedirLineasB(); } });
    sVis.deslizador({ etiqueta: 'Líneas de B por circuito', min: 3, max: 16, paso: 1, valor: conf.densidadB, alCambiar: (v) => { conf.densidadB = v; pedirLineasB(); } });
    sVis.interruptor({ etiqueta: 'Partículas que recorren las líneas', valor: conf.flujo, alCambiar: (v) => { conf.flujo = v; } });
    sVis.interruptor({ etiqueta: 'Nombres de los objetos', valor: conf.nombres, alCambiar: (v) => { conf.nombres = v; sincronizar(); } });
    sVis.interruptor({ etiqueta: 'Superficies equipotenciales 3D', valor: conf.equipot, alCambiar: (v) => { conf.equipot = v; grupoEquipot.visible = v; if (v) pedirEquipot(); } });
    const notaEquipot = sVis.nota('');
    panel.seccion('Modelo', { abierta: false }).nota('Cargas fijas en el vacío, con fórmulas cerradas exactas: Coulomb para las cargas puntuales, integración analítica para el segmento e integrales elípticas para el anillo. No hay conductores: sus cargas no se redistribuyen. Las líneas de campo siguen la regla de Faraday: su número es proporcional a la carga de cada fuente.');
    const cuaderno = panel.seccion('Cálculo (cuaderno)').cuaderno();

    // ── 3D ──
    const lineas = new LineasCampo({ ancho: 2, puntas: true });
    // partículas que recorren las líneas en el sentido del campo (se ve hacia dónde apunta E o B)
    const flujoE = new FlujoParticulas(1600, { tam: 1, escala: 240 });
    const flujoB = new FlujoParticulas(1600, { tam: 1, escala: 240 });
    raiz.add(flujoE, flujoB);
    const lineasB = new LineasCampo({ ancho: 2, puntas: true });
    raiz.add(lineasB);
    raiz.add(lineas);
    const vistas = new Map();         // id → vista

    function agregarVista(o) {
      const v = VISTAS[o.tipo](o);
      v.tipo = o.tipo;
      raiz.add(v.grupo, ...(v.extra ?? []));
      for (const punta of v.puntas ?? []) {
        ctx.interaccion.agregar(punta.obj, {
          plano: (e) => (e.shiftKey ? 'vertical' : 'xy'),
          alIniciar: () => { seleccionar(o.id); doc.iniciarGrupo(`Mover ${o.id}.${punta.clave}`); },
          alArrastrar: (p) => {
            const lim = 0.25;
            doc.modificar(o.id, redondearPosiciones({ [punta.clave]: [p.x / CM, p.y / CM, p.z / CM].map((x) => Math.max(-lim, Math.min(lim, x))) }));
          },
          alSoltar: () => doc.cerrarGrupo(),
          alClic: () => seleccionar(o.id),
        });
      }
      if (!v.puntas) ctx.interaccion.agregar(v.arrastre ?? v.grupo, {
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
        alPasar: (s) => { const h = v.arrastre ?? v.grupo; h.scale.setScalar(s ? (v.arrastre ? 1.35 : 1.08) : 1); },
      });
      vistas.set(o.id, v);
      return v;
    }

    function quitarVista(id) {
      const v = vistas.get(id);
      ctx.interaccion.quitar(v.arrastre ?? v.grupo);
      for (const punta of v.puntas ?? []) ctx.interaccion.quitar(punta.obj);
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
      if (typeof mostrarPista === 'function') mostrarPista();
      if (escalasCorte?.size) mostrarBarra();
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
        flujoE.fijarCaminos(l, { densidad: 0.5, colorFn: (t) => rampaE(0.5 + 0.5 * t), vmin: 3e2, vmax: 3e5 });
      });

    const pedirLineasB = enSerie('lineasB', 'lineasB',
      () => ({ circuitos: din.circuitos(), opciones: { porCircuito: conf.densidadB, limite: 0.3 } }),
      (r) => {
        if (!conf.lineasB) return;
        const P = r.puntos;
        for (let i = 0; i < P.length; i++) P[i] *= CM;
        const l = [];
        for (let i = 0; i < r.cortes.length - 1; i++) l.push({ puntos: P.subarray(r.cortes[i] * 3, r.cortes[i + 1] * 3), magnitudes: r.magnitudes.subarray(r.cortes[i], r.cortes[i + 1]) });
        // escala de color: del percentil 10 al 95 de |B| a lo largo de las líneas
        const orden = Array.from(r.magnitudes).filter((x) => x > 0).sort((a, b) => a - b);
        const bmin = orden[Math.floor(orden.length * 0.1)] || 1e-7, bmax = orden[Math.floor(orden.length * 0.95)] || 1e-3;
        lineasB.fijar(l, (m) => rampaB(escalaLog(m, bmin, bmax)), { cada: 2.4, tamPunta: 1.1 });
        flujoB.fijarCaminos(l, { densidad: 0.5, colorFn: (t) => rampaB(0.5 + 0.5 * t), vmin: bmin, vmax: bmax, cerradas: true });
      });

    // mapas de los planos de corte: se normalizan con la misma escala que la barra de colores
    let escalasCorte = new Map();
    const pedirMapas = enSerie('mapas', 'mapas',
      () => ({
        fuentes: doc.fuentes(), circuitos: din.circuitos(),
        cortes: doc.objetos.filter((o) => o.tipo === 'corte' && o.visible).map((o) => {
          const [eu, ev] = EJES_CORTE[o.props.plano];
          return { id: o.id, c: o.props.c, eu, ev, tam: o.props.tam, res: RES_CORTE, magnitud: o.props.magnitud };
        }),
      }),
      (r) => {
        escalasCorte = new Map();
        for (const m of r) {
          const v = vistas.get(m.id), o = doc.obtener(m.id);
          if (!v || !o) continue;
          const vals = m.valores;
          const orden = Array.from(vals, Math.abs).sort((a, b) => a - b);
          const vmax = orden[Math.floor(orden.length * 0.98)] || 1;      // sin los picos junto a las cargas
          const norm = new Float32Array(vals.length);
          if (o.props.magnitud === 'V') for (let i = 0; i < vals.length; i++) norm[i] = escalaLogSigno(vals[i], vmax * 1e-3, vmax);
          else for (let i = 0; i < vals.length; i++) norm[i] = escalaLog(vals[i], vmax * 1e-3, vmax);
          v.fijarDatos(norm);
          escalasCorte.set(m.id, { vmax, magnitud: o.props.magnitud, plano: o.props.plano });
        }
        mostrarBarra();
      });

    /** Barra de colores del plano de corte seleccionado (o del primero). */
    function mostrarBarra() {
      const ids = [...escalasCorte.keys()];
      const id = ids.includes(seleccion) ? seleccion : ids[0];
      const e = id && escalasCorte.get(id);
      if (!e) { hud.barraColor(null); return; }
      hud.barraColor(e.magnitud === 'V'
        ? { titulo: `Potencial V (${id}, plano ${e.plano})`, mapa: (t) => mapaDivergente(2 * t - 1), marcas: marcasLogSigno(e.vmax * 1e-3, e.vmax, 'V') }
        : { titulo: `Campo |${e.magnitud}| (${id}, plano ${e.plano})`, mapa: (t) => mapaCalor(t), marcas: marcasLog(e.vmax * 1e-3, e.vmax, e.magnitud === 'B' ? 'T' : 'V/m') });
    }

    // superficies equipotenciales en una caja que contiene a todos los objetos
    const grupoEquipot = new THREE.Group();
    grupoEquipot.visible = conf.equipot;
    raiz.add(grupoEquipot);
    const pedirEquipot = enSerie('equipot', 'equipotenciales',
      () => {
        let m = 0.06;
        for (const o of doc.objetos) if (o.visible) m = Math.max(m, ...TIPOS[o.tipo].posicion(o).map(Math.abs));
        return { fuentes: doc.fuentes(), centro: [0, 0, 0], semilado: Math.min(0.2, m + 0.05), n: 40 };
      },
      (r) => {
        for (const h of [...grupoEquipot.children]) { h.geometry.dispose(); h.material.dispose(); grupoEquipot.remove(h); }
        if (!conf.equipot) return;
        const vmax = Math.max(...Array.from(r.niveles, Math.abs), 1e-30);
        r.niveles.forEach((nivel, l) => {
          const a = r.cortes[l], b = r.cortes[l + 1];
          if (b - a < 3) return;
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(r.posiciones.slice(a * 3, b * 3).map((x) => x * CM), 3));
          geo.computeVertexNormals();
          const c = mapaDivergente(escalaLogSigno(nivel, vmax * 0.05, vmax));
          const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(c[0], c[1], c[2]), transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false, roughness: 0.6 });
          grupoEquipot.add(new THREE.Mesh(geo, mat));
        });
        notaEquipot.innerHTML = `Superficies de V = ${Array.from(r.niveles, (v) => fmtSI(v, 'V', 2)).join(' · ')} (rojo: V &gt; 0; azul: V &lt; 0), calculadas con <i>marching tetrahedra</i> sobre una rejilla de 40³ puntos.`;
      });

    const pedirGauss = enSerie('gauss', 'gauss',
      () => ({
        fuentes: doc.fuentes(), circuitos: din.circuitos(), res: 96,
        superficies: doc.objetos.filter((o) => o.tipo === 'gaussiana' && o.visible).map((o) => ({ id: o.id, sup: TIPOS.gaussiana.superficie(o) })),
      }),
      (r) => { gaussRes = new Map(r.map((x) => [x.id, x])); actualizarMediciones(); });

    // ── Mediciones y cuaderno ──
    const E = [0, 0, 0];
    // resultados del Worker (sondas, voltímetros); se muestran cuando llegan
    let medidas = { sondas: new Map(), voltimetros: new Map(), lazos: new Map() };
    const pedirMedidas = enSerie('medir', 'medir',
      () => ({
        fuentes: doc.fuentes(),
        sondas: doc.objetos.filter((o) => o.tipo === 'sonda' && o.visible).map((o) => ({ id: o.id, p: o.props.p })),
        circuitos: din.circuitos(),
        brujulas: doc.objetos.filter((o) => o.tipo === 'brujula' && o.visible && vistas.get(o.id)).map((o) => ({ id: o.id, puntos: vistas.get(o.id).puntosMedicion(o) })),
        lazos: doc.objetos.filter((o) => o.tipo === 'ampere' && o.visible).map((o) => ({ id: o.id, lazo: TIPOS.ampere.lazo(o) })),
        voltimetros: doc.objetos.filter((o) => o.tipo === 'voltimetro' && o.visible).map((o) => ({ id: o.id, a: o.props.a, b: o.props.b })),
        superficies: doc.objetos.filter((o) => o.tipo === 'gaussiana' && o.visible && vistas.get(o.id)).map((o) => ({ id: o.id, ...vistas.get(o.id).muestras() })),
      }),
      (r) => {
        medidas = { sondas: new Map(r.sondas.map((x) => [x.id, x])), voltimetros: new Map(r.voltimetros.map((x) => [x.id, x])), lazos: new Map(r.lazos.map((x) => [x.id, x])) };
        for (const sup of r.superficies) vistas.get(sup.id)?.colorear(sup.valores);
        for (const b of r.brujulas) vistas.get(b.id)?.fijarB(b.B);
        for (const so of r.sondas) vistas.get(so.id)?.fijarB?.(so.B);
        actualizarMediciones();
      });

    function actualizarMediciones() {
      const fuentes = doc.fuentes();
      const sumaQ = fuentes.reduce((s, f) => s + Math.abs(cargaFuente(f)), 0);
      const sondas = doc.objetos.filter((o) => o.tipo === 'sonda' && o.visible);
      const superficies = doc.objetos.filter((o) => o.tipo === 'gaussiana' && o.visible);
      let h = '';
      const bloques = [];
      for (const o of sondas) {
        const m = medidas.sondas.get(o.id);
        if (!m) { h += `<div class="lab-med"><b>${o.id}</b><span>calculando…</span></div>`; continue; }
        h += `<div class="lab-med"><b>${o.id}</b><span>|E| = ${fmtSI(m.mag, 'V/m', 4)}</span><span>V = ${fmtSI(m.V, 'V', 4)}</span>
          <span class="lab-med-sub">E = (${m.E.map((v) => fmt(v, 3)).join('; ')}) V/m${m.magB > 0 ? ` · |B| = ${fmtSI(m.magB, 'T', 4)}` : ''}</span></div>`;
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
          texto: `Carga encerrada calculada por <b>geometría</b> (qué parte de cada fuente queda dentro)${adentro.length ? `; cargas puntuales dentro: ${adentro.join(', ')}` : ''}. El flujo se integra <b>numéricamente</b> sobre la superficie con el campo de todas las fuentes, también las de afuera, con una cuadratura adaptativa que concentra los puntos donde una línea o un anillo de carga atraviesa la superficie.${r?.cruzaLamina ? ' <b>Una lámina cargada atraviesa la superficie:</b> ahí E·n salta en σ/ε₀ y la cuadratura converge más lento (tolerancia 0,5 %).' : ''}`,
          datos: [`Q_{enc}=${texSI(r.qenc, 'C', 4)}`, `\\varepsilon_0=8{,}854\\times10^{-12}\\,\\mathrm{F/m}`],
          formula: '\\oint_S \\vec E\\cdot d\\vec A=\\dfrac{Q_{enc}}{\\varepsilon_0}',
          reemplazo: `\\dfrac{Q_{enc}}{\\varepsilon_0}=\\dfrac{${tex(r.qenc, 4)}}{8{,}854\\times10^{-12}}=${texSI(r.teorico, '\\mathrm{V\\cdot m}', 4)}`,
          resultado: `\\Phi=${texSI(r.flujo, '\\mathrm{V\\cdot m}', 4)}`,
          ...(enBorde.length ? { texto: `<b>${enBorde.join(', ')} toca la superficie sin atravesarla</b> (una carga sobre ella o una línea tangente). Ahí el campo es infinito y la ley de Gauss no se puede comprobar: no está definido si esa carga está dentro o fuera. Mueve el objeto o la superficie.` } : {}),
          verif: enBorde.length ? undefined : {
            etiqueta: `Verificación: flujo por cuadratura adaptativa de Gauss–Legendre (${fmt(r.evals, 3)} evaluaciones) frente a Q_enc/ε₀`,
            sim: r.flujo, teo: r.teorico, unidad: 'V·m', tolerancia: r.cruzaLamina ? 0.5 : 0.01,
            escala: sumaQ / EPS0, escalaNombre: 'Σ|Q|/ε₀',
          },
        });
      }
      for (const o of doc.objetos.filter((x) => x.tipo === 'voltimetro' && x.visible)) {
        const A = o.props.a, B = o.props.b;
        const mv = medidas.voltimetros.get(o.id);
        if (!mv) { h += `<div class="lab-med"><b>${o.id}</b><span>calculando…</span></div>`; continue; }
        const { Vab, VabInt } = mv, dl = [0, 1, 2].map((k) => A[k] - B[k]);
        vistas.get(o.id)?.lectura?.(`V_AB = ${fmtSI(Vab, 'V', 4)}`);
        h += `<div class="lab-med"><b>${o.id}</b><span>V<sub>AB</sub> = ${fmtSI(Vab, 'V', 4)}</span><span>|AB| = ${fmt(Math.hypot(...dl) * 100, 3)} cm</span>
          <span class="lab-med-sub">−∫E·dl de B a A = ${fmtSI(VabInt, 'V', 4)}</span></div>`;
        bloques.push({
          titulo: `Voltímetro ${o.id}: diferencia de potencial`,
          texto: 'El campo electrostático es conservativo: la diferencia de potencial no depende del camino. El simulador la calcula de dos formas independientes: restando los potenciales de las dos puntas y integrando el campo a lo largo de la recta que las une.',
          datos: [`A=(${A.map((v) => tex(v, 3)).join(';\\ ')})\\,\\mathrm{m}`, `B=(${B.map((v) => tex(v, 3)).join(';\\ ')})\\,\\mathrm{m}`],
          formula: 'V_{AB}=V(A)-V(B)=-\\int_B^A \\vec E\\cdot d\\vec l',
          resultado: `V_{AB}=${texSI(Vab, 'V', 4)}`,
          verif: Math.abs(Vab) > 1e-9 ? { etiqueta: 'Verificación: −∫E·dl por Gauss–Legendre (200 nodos) frente a V(A) − V(B)', sim: VabInt, teo: Vab, unidad: 'V', tolerancia: 0.1 } : undefined,
        });
      }
      for (const o of doc.objetos.filter((x) => x.tipo === 'ampere' && x.visible)) {
        const a = medidas.lazos.get(o.id);
        if (!a) { h += `<div class="lab-med"><b>${o.id}</b><span>calculando…</span></div>`; continue; }
        vistas.get(o.id)?.lectura?.(`∮B·dl = ${fmtSI(a.circulacion, 'T·m', 3)}`);
        h += `<div class="lab-med"><b>${o.id}</b><span>∮B·dl = ${fmtSI(a.circulacion, 'T·m', 4)}</span><span>I<sub>enc</sub> = ${fmtSI(a.Ienc, 'A', 4)}</span>
          <span class="lab-med-sub">μ₀I<sub>enc</sub> = ${fmtSI(a.teorico, 'T·m', 4)} · ${a.cruces} cruce(s) de conductores</span></div>`;
        const escala = MU0 * din.circuitos().reduce((t, c) => t + Math.abs(c.I ?? (c.Br ? (c.Br / MU0) * c.L : 0)), 0);
        bloques.push({
          titulo: `Ley de Ampère en ${o.id} (${o.props.forma})`,
          texto: a.rozan
            ? `<b>Un conductor pasa justo por el borde del lazo.</b> Ahí B es infinito y no está definido si la corriente está dentro o fuera: mueve el lazo.`
            : `La corriente enlazada se cuenta por <b>geometría</b>: ${a.cruces} tramo(s) de conductor atraviesan la superficie del lazo, cada uno con su signo (regla de la mano derecha con la normal del lazo). La circulación se integra <b>numéricamente</b> con el campo de Biot–Savart de todos los circuitos, también los de afuera. Un imán aporta su corriente superficial equivalente K = M.`,
          datos: [`I_{enc}=${texSI(a.Ienc, 'A', 4)}`, `\\mu_0=4\\pi\\times10^{-7}\\,\\mathrm{T\\,m/A}`],
          formula: '\\oint_C \\vec B\\cdot d\\vec l=\\mu_0 I_{enc}',
          reemplazo: `\\mu_0 I_{enc}=(4\\pi\\times10^{-7})(${tex(a.Ienc, 4)})=${texSI(a.teorico, '\\mathrm{T\\cdot m}', 4)}`,
          resultado: `\\oint_C \\vec B\\cdot d\\vec l=${texSI(a.circulacion, '\\mathrm{T\\cdot m}', 4)}`,
          verif: a.rozan ? undefined : { etiqueta: `Verificación: ∮B·dl por cuadratura adaptativa (${fmt(a.evals, 3)} evaluaciones) frente a μ₀ I_enc contada por geometría`, sim: a.circulacion, teo: a.teorico, unidad: 'T·m', tolerancia: 0.01, escala: escala || 1e-12, escalaNombre: 'μ₀Σ|I|' },
        });
      }
      // ── espiras de Faraday: Φ por dos métodos, ε, corriente inducida e inductancia mutua ──
      for (const o of doc.objetos.filter((x) => x.tipo === 'faraday' && x.visible)) {
        const f = din.faraday.get(o.id);
        if (!f) { h += `<div class="lab-med"><b>${o.id}</b><span>calculando…</span></div>`; continue; }
        const esp = TIPOS.faraday.espira(din.enInstante(o));
        const condAhora = conductorDe(din.circuitos());
        const phiB = flujoPorB(condAhora, esp, 16, 160);
        const pinchan = alambresQueCruzan(condAhora, esp);   // alambres que atraviesan el disco
        h += `<div class="lab-med"><b>${o.id}</b><span>Φ = ${fmtSI(f.phi, 'Wb', 4)}</span><span>ε = ${fmtSI(f.fem, 'V', 3)}</span>
          <span class="lab-med-sub">i = ε/R = ${fmtSI(f.corriente, 'A', 3)} · ${esp.N} vueltas</span></div>`;
        bloques.push({
          titulo: `Ley de Faraday en ${o.id}`,
          texto: `El flujo se calcula con el potencial vector, $\\Phi=N\\oint\\vec A\\cdot d\\vec l$ (teorema de Stokes), y se comprueba integrando $\\vec B\\cdot d\\vec A$ sobre el disco. La FEM es $-d\\Phi/dt$ medida entre cuadros. <b>Ley de Lenz:</b> las flechas amarillas muestran el sentido de la corriente inducida; su campo se opone al cambio del flujo${Math.abs(f.fem) > 0 ? (f.fem > 0 ? ' (ahora el flujo baja: la corriente lo refuerza)' : ' (ahora el flujo sube: la corriente lo frena)') : ''}.`,
          datos: [`N=${esp.N}`, `R=${tex(esp.R, 3)}\\,\\mathrm{m}`, `R_{circ}=${tex(o.props.Rres, 3)}\\,\\Omega`],
          formula: '\\varepsilon=-\\dfrac{d\\Phi}{dt},\\qquad i=\\dfrac{\\varepsilon}{R_{circ}}',
          resultado: `\\Phi=${texSI(f.phi, '\\mathrm{Wb}', 4)},\\quad \\varepsilon=${texSI(f.fem, 'V', 3)},\\quad i=${texSI(f.corriente, 'A', 3)}`,
          verif: Math.abs(phiB) > 1e-15 ? { etiqueta: `Verificación: Φ por N∮A·dl (Stokes) frente a N∬B·dA (cuadratura en el disco)${pinchan ? ` · ${pinchan} alambre(s) atraviesan el disco: ahí B ∝ 1/ρ y la cuadratura del disco converge lento (tolerancia 1 %)` : ''}`, sim: f.phi, teo: phiB, unidad: 'Wb', tolerancia: pinchan ? 1 : 0.2 } : undefined,
        });
        // inductancia mutua con cada circuito de corriente (Neumann), por los dos caminos
        for (const c of din.circuitos().filter((x) => x.tipo !== 'iman' && x.I)) {
          const clave = `${doc.version}:${o.id}:${c.id}`;
          let m = cacheM.get(clave);
          if (!m) { m = inductanciaMutua({ ...c, I: 1 }, esp); cacheM.set(clave, m); if (cacheM.size > 50) cacheM.delete(cacheM.keys().next().value); }
          bloques.push({
            titulo: `Inductancia mutua entre ${c.id} y ${o.id}`,
            texto: `$M=\\Phi_{${o.id}}/I_{${c.id}}$: flujo en la espira por cada amperio del circuito. Por la fórmula de Neumann también es el flujo en el circuito por cada amperio en la espira (reciprocidad).`,
            formula: 'M_{21}=\\dfrac{N_2\\oint \\vec A_1\\cdot d\\vec l_2}{I_1}=M_{12}',
            resultado: `M=${texSI(m.M21, 'H', 4)}`,
            verif: { etiqueta: 'Verificación: reciprocidad M₁₂ = M₂₁ (dos integrales de Neumann distintas)', sim: m.M12, teo: m.M21, unidad: 'H', tolerancia: 0.2 },
          });
        }
      }
      if (din.particulas) {
        const e = din.energia;
        const deriva = Math.abs(e.actual - e.inicial), ref = Math.max(Math.abs(e.inicial), Math.abs(e.Ec), 1e-40);
        h += `<div class="lab-med"><b>Part.</b><span>E = ${fmtSI(e.actual, 'J', 4)}</span><span>E<sub>c</sub> = ${fmtSI(e.Ec, 'J', 4)}</span>
          <span class="lab-med-sub">t simulado = ${fmtSI(din.tp, 's', 3)} · cámara lenta ×${fmt(1 / din.escala, 2)}</span></div>`;
        bloques.push({
          titulo: 'Partículas: conservación de la energía',
          texto: 'Integrador de Boris: el campo magnético solo gira la velocidad (no hace trabajo) y el eléctrico es conservativo, así que la energía cinética más la potencial debe mantenerse. La deriva mide la calidad de la integración.',
          formula: 'E=\\tfrac12 mv^2+qV(\\vec r)\\;(+\\,U_{mutua})=\\text{cte}',
          resultado: `E(t)=${texSI(e.actual, 'J', 5)}`,
          verif: { etiqueta: 'Verificación: energía ahora frente a la inicial', sim: e.actual, teo: e.inicial, unidad: 'J', tolerancia: 0.5, escala: ref, escalaNombre: 'max(|E|, Ec)' },
        });
      }
      // ley de Gauss magnética en cada superficie gaussiana: ∯B·dA = 0 (no hay monopolos)
      for (const o of superficies) {
        const r = gaussRes.get(o.id);
        if (!r || r.flujoB === undefined) continue;
        bloques.push({
          titulo: `Ley de Gauss del magnetismo en ${o.id}`,
          texto: 'Las líneas de B no empiezan ni terminan: todo el flujo magnético que entra en una superficie cerrada también sale. El simulador integra numéricamente B·n sobre la superficie y lo compara con el flujo que la atraviesa en total, ∯|B·n| dA.',
          formula: '\\oint_S \\vec B\\cdot d\\vec A=0',
          resultado: `\\oint_S \\vec B\\cdot d\\vec A=${texSI(r.flujoB, '\\mathrm{Wb}', 3)}\\quad(\\text{de }${texSI(r.flujoBabs, '\\mathrm{Wb}', 3)}\\text{ que la atraviesan})`,
          verif: { etiqueta: 'Verificación: flujo neto de B frente a cero (referencia: ∯|B·n| dA)', sim: r.flujoB, teo: 0, unidad: 'Wb', tolerancia: 0.1, escala: Math.max(r.flujoBabs, 1e-30), escalaNombre: '∯|B·n| dA' },
        });
      }
      if (!h) h = '<p class="lab-vacio">Agrega una sonda, un voltímetro, un lazo de Ampère o una superficie gaussiana para medir.</p>';
      med.innerHTML = h;
      cuaderno.mostrar(bloques.length ? bloques : [{ titulo: 'Sin mediciones', texto: 'El cuaderno muestra el cálculo de cada sonda (superposición) y de cada superficie gaussiana (flujo frente a carga encerrada).' }]);
      const s = (seleccion && doc.obtener(seleccion)?.tipo === 'sonda') ? doc.obtener(seleccion) : sondas[0];
      const ms = s && medidas.sondas.get(s.id);
      if (ms) {
        const m = ms;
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
      encuadrar();
    }
    /** Lleva la cámara (con una transición suave) a una vista que muestre todos los objetos. */
    function encuadrar() {
      let m = 0.04;
      for (const o of doc.objetos) if (o.visible) m = Math.max(m, ...TIPOS[o.tipo].posicion(o).map(Math.abs));
      const r = Math.min(0.25, m + 0.05) * CM;
      app.irA([0.55 * r, -1.75 * r, 1.15 * r], [0, 0, 0], 1.1);
    }

    // ── Reacción a los cambios del documento ──
    doc.alCambiar(() => {
      if (seleccion && !doc.obtener(seleccion)) seleccion = null;
      if (din.particulas) detenerParticulas();
      if (typeof mostrarPista === 'function') setTimeout(mostrarPista, 0);
      barras?.limpiarError();
      sincronizar();
      lista.seleccionar(seleccion);
      editor.refrescar();
      pedirLineas();
      pedirGauss();
      pedirMedidas();
      if (doc.circuitos().length) pedirLineasB(); else { lineasB.fijar([], () => [0, 0, 0]); flujoB.fijarCaminos([]); }
      if (doc.objetos.some((o) => o.tipo === 'corte')) pedirMapas(); else if (escalasCorte.size) { escalasCorte = new Map(); mostrarBarra(); }
      if (conf.equipot) pedirEquipot();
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
    setTimeout(() => mostrarPista(), 0);

    // ── Bobina dibujada a mano: se traza con el ratón (o el dedo) sobre el plano z = 0 ──
    const dibujo = { activo: false, puntos: [], linea: null };
    const planoDibujo = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), rayo = new THREE.Raycaster(), ndc = new THREE.Vector2();
    const lienzo = app.renderer.domElement;
    const puntoEn = (e) => {
      const r = lienzo.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      rayo.setFromCamera(ndc, app.camara);
      const p = new THREE.Vector3();
      return rayo.ray.intersectPlane(planoDibujo, p) ? p : null;
    };
    const alBajar = (e) => {
      if (!dibujo.activo) return;
      const p = puntoEn(e);
      if (!p) return;
      e.preventDefault(); e.stopPropagation();
      dibujo.puntos = [p];
      dibujo.linea = new THREE.Line(new THREE.BufferGeometry().setFromPoints([p, p]), new THREE.LineBasicMaterial({ color: 0xb87333 }));
      raiz.add(dibujo.linea);
      lienzo.setPointerCapture(e.pointerId);
    };
    const alMover = (e) => {
      if (!dibujo.activo || !dibujo.linea) return;
      const p = puntoEn(e);
      if (!p || p.distanceTo(dibujo.puntos[dibujo.puntos.length - 1]) < 0.3) return;     // un punto cada 3 mm
      dibujo.puntos.push(p);
      dibujo.linea.geometry.dispose();
      dibujo.linea.geometry = new THREE.BufferGeometry().setFromPoints(dibujo.puntos);
    };
    const alSubir = () => {
      if (!dibujo.activo || !dibujo.linea) return;
      raiz.remove(dibujo.linea); dibujo.linea.geometry.dispose(); dibujo.linea = null;
      terminarDibujo();
    };
    function terminarDibujo() {
      const pts = dibujo.puntos;
      dibujo.activo = false; app.controles.enabled = true; lienzo.style.cursor = '';
      if (pts.length < 8) { app.aviso('La bobina es muy corta: dibuja un trazo más largo'); return; }
      // se remuestrea a 64 puntos igualmente espaciados a lo largo del trazo (y se cierra)
      const cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
      const total = cum[cum.length - 1], res = [];
      for (let k = 0, j = 0; k < 64; k++) {
        const d = (total * k) / 64;
        while (j < cum.length - 2 && cum[j + 1] < d) j++;
        const t = (d - cum[j]) / Math.max(1e-9, cum[j + 1] - cum[j]);
        const p = pts[j].clone().lerp(pts[j + 1], t);
        res.push([p.x / CM, p.y / CM, p.z / CM].map((x) => Math.round(x * 1e5) / 1e5));
      }
      const o = doc.crear('bobina', { puntos: res, I: 5 });
      doc.agregar(o);
      seleccionar(o.id);
      app.aviso(`${o.id} creada: bobina cerrada de 64 puntos con I = 5 A`);
    }
    lienzo.addEventListener('pointerdown', alBajar, true);
    lienzo.addEventListener('pointermove', alMover);
    lienzo.addEventListener('pointerup', alSubir);
    barras.alAccion('lanzar', () => (din.particulas ? detenerParticulas() : lanzar()));
    barras.alAccion('bobina-mano', () => {
      dibujo.activo = true; app.controles.enabled = false; lienzo.style.cursor = 'crosshair';
      app.aviso('Dibuja la bobina sobre el piso (z = 0) manteniendo presionado; al soltar se cierra');
    });

    // ── Dinámica cuadro a cuadro ──
    let condCache = null, versionCond = -1, tRefresco = 0, tMedidas = 0;
    const cacheM = new Map();
    function lanzar() {
      for (const o of doc.objetos) if (o.tipo === 'particula') vistas.get(o.id)?.reiniciar(o);
      if (!din.lanzar(conductorDe(din.circuitos()))) { app.aviso('Agrega una partícula (menú Dinámica) para lanzarla'); return; }
      notaDin.textContent = `Partículas en vuelo · cámara lenta ×${fmt(1 / din.escala, 2)} (el fenómeno más rápido dura unos 2 s en pantalla).`;
      if (app.pausado) app.alternarPausa();
    }
    function detenerParticulas() {
      din.detener();
      for (const o of doc.objetos) if (o.tipo === 'particula') vistas.get(o.id)?.reiniciar(o);
    }
    function cuadroDinamico(dt) {
      const hayFaraday = doc.objetos.some((o) => o.tipo === 'faraday' && o.visible);
      const animado = din.animado;
      if (!hayFaraday && !din.particulas && !animado) { hud.tiempo(''); return; }
      let cond;
      if (animado) cond = () => conductorDe(din.circuitos());
      else { if (versionCond !== doc.version) { condCache = conductorDe(din.circuitos()); versionCond = doc.version; } cond = condCache; }
      din.avanzar(dt, cond);
      // objetos animados: su vista sigue al instante actual
      if (animado) for (const o of doc.objetos) { const a = din.enInstante(o); if (a !== o) vistas.get(o.id)?.actualizar(a); }
      // espiras de Faraday: corriente inducida (brillo y flechas de Lenz)
      let imax = 0;
      for (const r of din.faraday.values()) for (const [, , e] of r.serie) imax = Math.max(imax, Math.abs(e));
      for (const [id, r] of din.faraday) {
        const o = doc.obtener(id);
        vistas.get(id)?.fijarCorriente(r.corriente, imax / (o?.props.Rres || 1), `ε = ${fmtSI(r.fem, 'V', 3)}`);
      }
      // partículas en vuelo
      if (din.particulas) for (const p of din.particulas) vistas.get(p.id)?.fijarEstado(p.x, p.estela);
      hud.tiempo(`t = ${fmt(din.t, 3)} s${din.particulas ? `   ·   partículas: t = ${fmtSI(din.tp, 's', 3)} (cámara lenta ×${fmt(1 / din.escala, 2)})` : ''}`);
      tRefresco += dt; tMedidas += dt;
      if (tRefresco > 0.12) {
        tRefresco = 0;
        const sel = din.faraday.get(seleccion) ? seleccion : [...din.faraday.keys()][0];
        const r = sel && din.faraday.get(sel);
        if (r) {
          gPhi.serie(`Φ (${sel})`, r.serie.map(([t, phi]) => [t, phi]), { color: '#38bdf8' });
          gFem.serie(`ε (${sel})`, r.serie.map(([t, , e]) => [t, e]), { color: '#fbbf24' });
        }
        if (din.particulas) {
          gEn.serie('Energía total', din.energia.serie.map(([t, e]) => [t, e]), { color: '#16a34a' });
          gEn.serie('Cinética', din.energia.serie.map(([t, , c]) => [t, c]), { color: '#ff7a45', estilo: 'discontinua', ancho: 1.6 });
        }
      }
      if (tMedidas > 0.5) {
        tMedidas = 0;
        actualizarMediciones();
        if (animado) { if (conf.lineasB) pedirLineasB(); pedirMedidas(); }
      }
    }

    // ── Tutorial de primera visita (también con N o el botón de guía) ──
    const vistaTut = [[16, -27, 17], [0, 0, 0]];
    const tutorial = [
      {
        titulo: 'Laboratorio libre: arma tu propio experimento',
        texto: 'EMLab 3D tiene tres partes: este <b>laboratorio libre</b>, los <b>experimentos temáticos</b> de cada tema y los <b>ejercicios de la materia</b> resueltos paso a paso (en el árbol de la izquierda). Avanza con <kbd>N</kbd> o con la flecha; vuelve con <kbd>B</kbd>.',
        camara: vistaTut,
      },
      {
        titulo: '1 · Insertar objetos',
        texto: 'La barra del visor tiene <b>+q</b> y <b>−q</b> y los menús <b>Distribuciones</b>, <b>Corrientes</b>, <b>Instrumentos</b>, <b>Dinámica</b> y <b>Leyes</b>. Debajo está la <b>barra de comandos</b>: escribe por ejemplo <code>Carga(2 nC; (3; 0; 0) cm)</code> y pulsa Enter. Ahora abrimos el ejemplo del dipolo.',
        camara: vistaTut, alEntrar: () => abrirEjemplo('dipolo'),
      },
      {
        titulo: '2 · Mover y editar',
        texto: 'Arrastra cualquier objeto en el visor (con <kbd>Mayús</kbd>, en vertical). A la derecha está la <b>lista de objetos</b> (como en GeoGebra) y, al seleccionar uno, sus <b>propiedades</b> con unidades. Todo se deshace con <kbd>Ctrl+Z</kbd>.',
        camara: [[8, -20, 22], [0, 0, 0]],
      },
      {
        titulo: '3 · Ley de Gauss viva',
        texto: 'La superficie gaussiana G1 encerraba solo a q1: el flujo era $Q/\\varepsilon_0$. La agrandamos hasta encerrar las dos cargas: el flujo neto se anula. El cuaderno compara el flujo integrado con la carga encerrada calculada por geometría.',
        camara: vistaTut, alEntrar: () => { if (doc.obtener('G1')) doc.modificar('G1', { tam: 0.06, c: [0, 0, 0] }); ctx.panel.mostrarHoja('cuaderno'); },
      },
      {
        titulo: '4 · Corrientes y ley de Ampère',
        texto: 'Dos hilos con corriente, brújulas que se orientan con B y un lazo de Ampère: $\\oint\\vec B\\cdot d\\vec l=\\mu_0 I_{enc}$. Arrastra el lazo para encerrar uno, los dos o ningún hilo.',
        camara: [[12, -30, 22], [0, 0, 0]], alEntrar: () => { abrirEjemplo('hilos'); ctx.panel.mostrarHoja('cuaderno'); },
      },
      {
        titulo: '5 · Inducción de Faraday',
        texto: 'Un imán atraviesa una espira de 100 vueltas: en la pestaña Gráficas, $\\varepsilon=-d\\Phi/dt$ da dos pulsos de signo opuesto. Las flechas amarillas de la espira muestran el sentido de la corriente inducida (ley de Lenz).',
        camara: [[14, -24, 12], [0, 0, 0]], alEntrar: () => { abrirEjemplo('imanEspira'); ctx.panel.mostrarHoja('graficas'); },
      },
      {
        titulo: '6 · Guardar y compartir',
        texto: 'En <b>Archivo</b>: <b>Compartir</b> copia un enlace con el experimento (quien lo abre ve lo mismo), y <b>Guardar</b> o <b>Abrir</b> usan un archivo. En el árbol está también el <b>laboratorio de ondas</b> (FDTD). Cierra este tutorial con <kbd>Esc</kbd>.',
        camara: vistaTut, alEntrar: () => ctx.panel.mostrarHoja('parametros'),
      },
    ];

    // ── Indicación de una línea en el visor, según lo que esté seleccionado ──
    const pista = document.createElement('div');
    pista.className = 'lab-pista';
    app.hudEl.appendChild(pista);
    const PISTAS = {
      carga: 'Arrástrala (con Mayús, en vertical) y mira cómo cambian las líneas de campo. Su carga se cambia a la derecha, en Propiedades.',
      segmento: 'Arrastra la línea de carga; λ y sus extremos se cambian en Propiedades.',
      anillo: 'Arrastra el anillo; λ, R y su orientación se cambian en Propiedades.',
      disco: 'Arrastra el disco; σ, R y su orientación se cambian en Propiedades.',
      plano: 'Arrastra el plano; σ y su tamaño se cambian en Propiedades.',
      esfera: 'Arrástrala por la manija de arriba; Q y si está en la superficie o en el volumen, en Propiedades.',
      cilindro: 'Arrástralo por la manija de arriba; σ, R y L se cambian en Propiedades.',
      sonda: 'Arrastra la sonda: abajo, en la barra de estado, ves E, B y V en ese punto.',
      voltimetro: 'Arrastra cada punta: V_AB es el mismo por cualquier camino (el campo es conservativo).',
      gaussiana: 'Arrastra la superficie por su manija azul y mira el flujo en Mediciones: solo cuenta la carga de adentro.',
      corte: 'Arrastra el plano por su manija; en Propiedades eliges V, |E| o |B| y la orientación.',
      hilo: 'Cambia la corriente en Propiedades: las brújulas y las líneas de B responden.',
      espira: 'Cambia la corriente o ponla en alterna (Propiedades). Las líneas de B pasan por adentro.',
      solenoide: 'Adentro el campo es casi uniforme: B ≈ μ₀nI. Pon una sonda en el centro para medirlo.',
      bobina: 'Bobina dibujada a mano: arrástrala o cambia su corriente en Propiedades.',
      iman: 'Arrástralo cerca de las brújulas o a través de una espira de Faraday (pestaña Gráficas).',
      brujula: 'Las agujas apuntan como B (rojo = norte). Arrastra la rejilla por su base.',
      ampere: 'Arrastra el lazo por su manija verde y compara ∮B·dl con μ₀·I_enc en Mediciones.',
      faraday: 'Mueve la espira o el imán y mira ε = −dΦ/dt en la pestaña Gráficas.',
      particula: 'Pulsa «▶ Lanzar partículas» en el panel Dinámica para soltarla.',
    };
    function mostrarPista() {
      const o = seleccion && doc.obtener(seleccion);
      let t;
      if (app.guia) t = '';
      else if (o) t = `${o.id}: ${PISTAS[o.tipo] ?? ''}`;
      else if (doc.objetos.some((x) => x.tipo === 'carga' && x.props.q > 0)) t = 'Arrastra la carga roja y mira cómo cambia el campo. Clic en cualquier objeto para ver sus datos.';
      else if (doc.objetos.length) t = 'Arrastra los objetos con el ratón. Clic en cualquiera para ver sus datos a la derecha.';
      else t = 'El experimento está vacío: inserta algo con la barra de arriba o abre un ejemplo (panel derecho).';
      pista.textContent = t;
      pista.hidden = !t;
    }

    // ── Actividades guiadas: cada paso pide algo y comprueba que se hizo ──
    let actividad = null;
    const obj = (id) => doc.obtener(id);
    const adentroDe = (idSup, idCarga) => {
      const g = obj(idSup), q = obj(idCarga);
      return !!(g && q) && dentro(TIPOS.gaussiana.superficie(g), q.props.p);
    };
    const lazo = (id) => medidas.lazos.get(id);
    let femMax = 0, tPaso = 0;
    const ACTIVIDADES = {
      gauss: [
        {
          titulo: 'Descubre la ley de Gauss',
          texto: 'La esfera G1 es una superficie gaussiana: encierra a la carga q1 (+3 nC). En el panel derecho, Mediciones da el flujo $\\Phi=\\oint\\vec E\\cdot d\\vec A$ ≈ 339 V·m.',
          tarea: 'Arrastra la carga azul q2 (−3 nC) adentro de la esfera G1.',
          logrado: 'q2 quedó adentro: el flujo bajó a casi cero, porque $Q_{enc}=3-3=0$ nC.',
          comprobar: () => adentroDe('G1', 'q2') && adentroDe('G1', 'q1'),
          camara: [[10, -26, 18], [-1, 0, 0]], alEntrar: () => { abrirEjemplo('dipolo'); },
        },
        {
          titulo: 'Descubre la ley de Gauss',
          texto: 'El flujo es ~0 aunque E no es cero sobre la esfera: el flujo que sale (rojo) es igual al que entra (azul).',
          tarea: 'Selecciona G1 y, en Propiedades, pon su radio en 6 cm o más.',
          logrado: 'El flujo sigue en ~0: no depende del tamaño de la superficie.',
          comprobar: () => (obj('G1')?.props.tam ?? 0) >= 0.058,
        },
        {
          titulo: 'Descubre la ley de Gauss',
          texto: 'Ahora deja adentro solo a q2.',
          tarea: 'Arrastra la carga roja q1 fuera de la esfera.',
          logrado: 'Φ ≈ −339 V·m $=-3\\,\\mathrm{nC}/\\varepsilon_0$: solo cuenta q2. La carga de afuera no cambia el flujo neto.',
          comprobar: () => adentroDe('G1', 'q2') && !adentroDe('G1', 'q1'),
        },
        {
          titulo: 'Ley de Gauss: conclusión',
          texto: '$$\\oint_S\\vec E\\cdot d\\vec A=\\frac{Q_{enc}}{\\varepsilon_0}$$ El flujo depende solo de la carga encerrada: no de la forma ni del tamaño de la superficie, ni de las cargas de afuera. En la pestaña Cuaderno está la comprobación numérica (flujo integrado frente a carga encerrada).',
          alEntrar: () => ctx.panel.mostrarHoja('cuaderno'),
        },
      ],
      ampere: [
        {
          titulo: 'Ley de Ampère con dos hilos',
          texto: 'H1 lleva 6 A hacia arriba y H2, 3 A hacia abajo. El lazo verde Am1 rodea solo a H1: en Mediciones, $\\oint\\vec B\\cdot d\\vec l=\\mu_0(6\\,\\mathrm A)$.',
          tarea: 'Haz que Am1 rodee a los dos hilos: selecciónalo y pon su radio en 8 cm, y arrástralo por la manija verde hasta el centro.',
          logrado: '$I_{enc}=6-3=3$ A: H2 va en sentido contrario y resta.',
          comprobar: () => Math.abs((lazo('Am1')?.Ienc ?? 99) - 3) < 1e-6,
          camara: [[10, -32, 24], [0, 0, 0]], alEntrar: () => abrirEjemplo('hilos'),
        },
        {
          titulo: 'Ley de Ampère con dos hilos',
          texto: 'Ahora prueba un lazo que no encierre corriente.',
          tarea: 'Arrastra Am1 a un lugar donde no rodee a ningún hilo.',
          logrado: '$\\oint\\vec B\\cdot d\\vec l\\approx 0$, aunque B no es cero sobre el lazo: lo que suma en un lado se resta en el otro.',
          comprobar: () => { const l = lazo('Am1'); return !!l && l.cruces === 0; },
        },
        {
          titulo: 'Ley de Ampère con dos hilos',
          texto: 'Por último, el hilo con corriente hacia abajo.',
          tarea: 'Pon Am1 alrededor de H2 solamente.',
          logrado: 'Da $-\\mu_0(3\\,\\mathrm A)$: el signo sale del sentido de la corriente respecto de la normal del lazo (mano derecha).',
          comprobar: () => Math.abs((lazo('Am1')?.Ienc ?? 99) + 3) < 1e-6,
        },
        {
          titulo: 'Ley de Ampère: conclusión',
          texto: '$$\\oint_C\\vec B\\cdot d\\vec l=\\mu_0 I_{enc}$$ La circulación solo depende de la corriente que atraviesa el lazo, con su signo. En la pestaña Cuaderno, la circulación integrada se compara con $I_{enc}$ contada por geometría.',
          alEntrar: () => ctx.panel.mostrarHoja('cuaderno'),
        },
      ],
      faraday: [
        {
          titulo: 'Inducción: el imán y la espira',
          texto: 'El imán Im1 está quieto sobre una espira de 100 vueltas (F1): el flujo no cambia y $\\varepsilon=0$.',
          tarea: 'Mueve el imán: arrástralo de un lado a otro por encima de la espira (o con Mayús, hacia abajo, a través de ella).',
          logrado: 'Al moverlo, el flujo cambió y apareció una FEM. Mírala en la pestaña Gráficas.',
          comprobar: () => femMax > 5e-4,
          camara: [[12, -22, 14], [0, 0, 2]],
          alEntrar: () => {
            doc.reemplazar(Documento.validar({ formato: 'emlab3d-lab', objetos: [
              { id: 'Im1', tipo: 'iman', visible: true, props: { Br: 1.2, R: 0.008, L: 0.04, c: [0, 0, 0.08], n: [0, 0, -1], movimiento: 'quieto', amplitud: 0.08, frec: 0.4 } },
              { id: 'F1', tipo: 'faraday', visible: true, props: { N: 100, R: 0.025, Rres: 2, girar: 'no', frec: 0.5, c: [0, 0, 0], n: [0, 0, 1] } },
            ] }), 'Actividad: inducción');
            femMax = 0;
          },
        },
        {
          titulo: 'Inducción: el imán y la espira',
          texto: 'Ahora que se mueva solo.',
          tarea: 'Selecciona Im1 y, en Propiedades, cambia «Movimiento» a «Oscila a lo largo de su eje».',
          logrado: 'En Gráficas: cada vez que el imán pasa, ε da dos pulsos de signo opuesto (cuando entra y cuando sale).',
          comprobar: () => obj('Im1')?.props.movimiento === 'oscila',
          alEntrar: () => ctx.panel.mostrarHoja('parametros'),
        },
        {
          titulo: 'Inducción: el imán y la espira',
          texto: 'Mira las flechas amarillas de la espira: la corriente inducida cambia de sentido entre la entrada y la salida del imán. Su campo siempre se opone al cambio del flujo: es la <b>ley de Lenz</b>.',
          tarea: 'Mira la pestaña Gráficas unos segundos.',
          logrado: 'Listo.',
          comprobar: () => tPaso > 4,
          alEntrar: () => { tPaso = 0; ctx.panel.mostrarHoja('graficas'); },
        },
        {
          titulo: 'Ley de Faraday: conclusión',
          texto: '$$\\varepsilon=-N\\frac{d\\Phi}{dt}$$ La FEM no depende de cuánto flujo hay, sino de qué tan rápido cambia: con el imán quieto, ε = 0 aunque el flujo sea grande. Si aumentas la frecuencia del movimiento, los pulsos crecen.',
        },
      ],
    };
    function empezarActividad(nombre) {
      actividad = nombre;
      app.cerrarGuia();
      instancia.pasos = ACTIVIDADES[nombre];
      actividad = nombre;
      app.iniciarGuia();
      mostrarPista();
    }
    // seguimiento para las comprobaciones de la actividad de inducción
    const seguirActividad = (dt) => {
      if (actividad !== 'faraday') return;
      tPaso += dt;
      const f = din.faraday.get('F1');
      if (f) femMax = Math.max(femMax, Math.abs(f.fem));
    };

    const instancia = {
      pasos: tutorial,
      alCerrarGuia: () => { const habia = actividad; instancia.pasos = tutorial; actividad = null; mostrarPista(); if (habia) ctx.panel.mostrarHoja('parametros'); },
      documento: doc,
      dinamica: din,
      vistas,            // para depurar y para las pruebas automáticas
      actualizar(dt) {
        const h = dt || 1 / 60;
        for (const v of vistas.values()) v.animar?.(h);     // brújulas: giro amortiguado
        if (lineas.visible) flujoE.actualizar(h, 2.5); flujoE.visible = conf.lineas && conf.flujo;
        if (lineasB.visible) flujoB.actualizar(h, 2.5); flujoB.visible = conf.lineasB && conf.flujo;
        cuadroDinamico(dt);
        seguirActividad(dt || 1 / 60);
      },
      destruir() {
        lienzo.removeEventListener('pointerdown', alBajar, true);
        lienzo.removeEventListener('pointermove', alMover);
        lienzo.removeEventListener('pointerup', alSubir);
        app.controles.enabled = true;
        window.removeEventListener('keydown', teclas);
        clearTimeout(tGuardar);
        calc.destruir();
        barras.destruir();
        pista.remove();
        for (const id of [...vistas.keys()]) quitarVista(id);
        hud.sonda('');
      },
    };
    return instancia;
  },
};
