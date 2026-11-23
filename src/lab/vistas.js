// Vistas 3D de los objetos del laboratorio (Three.js). Cada tipo tiene una función que crea su
// representación y la actualiza cuando cambian sus propiedades. Unidades de escena: 1 = 1 cm;
// el documento está en metros, así que aquí se multiplica por 100.
//
// Contrato: crearVista(obj) → { grupo, actualizar(obj, contexto), destruir(), seleccionar(bool) }
// `grupo` es lo que se arrastra; contexto = { fuentes, campo(x,y,z,out) } para las vistas que miden.

import * as THREE from 'three';
import { CargaVisual, Flecha, crearEtiqueta, crearTubo } from '../visual/objetos.js';
import { PALETA, mapaDivergente, escalaLogSigno } from '../visual/colores.js';
import { tema, colorNum } from '../nucleo/tema.js';
import { crearSonda } from '../escenas/comun.js';
import { MapaPlano, Estela } from '../visual/campos.js';
import { cargaYMasa } from './tipos/particula.js';
import { basePerpendicular } from '../fisica/cargas3d.js';
import { lazosDe } from '../fisica/corrientes3d.js';
import { TIPOS } from './tipos/indice.js';

const CM = 100;                      // metros → unidades de escena
const v3 = (p) => new THREE.Vector3(p[0] * CM, p[1] * CM, p[2] * CM);
const colorCarga = (q) => (q >= 0 ? PALETA.pos : PALETA.neg);

/** Material de selección (contorno) compartido. */
function contornoSeleccion(objeto3d) {
  const caja = new THREE.BoxHelper(objeto3d, colorNum(0x2563eb));
  caja.material.transparent = true;
  caja.material.opacity = 0.9;
  caja.material.depthTest = false;
  caja.renderOrder = 20;
  caja.visible = false;
  return caja;
}

/** Etiqueta con el nombre del objeto (q1, s1…). */
function etiquetaNombre(id) {
  const e = crearEtiqueta(id, 'tenue');
  e.center.set(-0.15, 1.1);
  return e;
}

// ───────────── Carga puntual ─────────────
function vistaCarga(obj) {
  const grupo = new THREE.Group();
  const cv = new CargaVisual(obj.props.q / 1e-9, 0.32);
  const et = etiquetaNombre(obj.id);
  et.position.set(0.3, 0, 0.3);
  grupo.add(cv, et);
  const sel = contornoSeleccion(cv.esfera);
  return {
    grupo, extra: [sel],
    actualizar(o) {
      cv.fijarCarga(o.props.q / 1e-9);
      grupo.position.copy(v3(o.props.p));
      sel.update();
    },
    seleccionar(s) { cv.seleccionada = s; sel.visible = s; sel.update(); },
    destruir() { cv.dispose(); et.element.remove(); },
  };
}

// ───────────── Segmento de carga ─────────────
function vistaSegmento(obj) {
  const grupo = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.1, emissiveIntensity: 0.35 });
  const geo = new THREE.CylinderGeometry(0.12, 0.12, 1, 20, 1);
  geo.translate(0, 0.5, 0);
  const tubo = new THREE.Mesh(geo, mat);
  const geoExt = new THREE.SphereGeometry(0.16, 16, 12);
  const ea = new THREE.Mesh(geoExt, mat), eb = new THREE.Mesh(geoExt, mat);
  const et = etiquetaNombre(obj.id);
  grupo.add(tubo, ea, eb, et);
  const sel = contornoSeleccion(tubo);
  return {
    grupo, extra: [sel],
    actualizar(o) {
      const a = v3(o.props.a), b = v3(o.props.b);
      const centro = a.clone().add(b).multiplyScalar(0.5);
      grupo.position.copy(centro);
      a.sub(centro); b.sub(centro);
      const d = b.clone().sub(a), L = Math.max(d.length(), 1e-6);
      tubo.position.copy(a);
      tubo.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      tubo.scale.set(1, L, 1);
      ea.position.copy(a); eb.position.copy(b);
      et.position.set(0, 0, 0.4);
      const c = colorCarga(o.props.lambda);
      mat.color.set(c); mat.emissive.set(c);
      sel.update();
    },
    seleccionar(s) { mat.emissiveIntensity = s ? 0.8 : 0.35; sel.visible = s; sel.update(); },
    destruir() { geo.dispose(); geoExt.dispose(); mat.dispose(); et.element.remove(); },
  };
}

// ───────────── Anillo de carga ─────────────
function vistaAnillo(obj) {
  const grupo = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.1, emissiveIntensity: 0.35 });
  let geo = null;
  const toro = new THREE.Mesh(undefined, mat);
  const et = etiquetaNombre(obj.id);
  grupo.add(toro, et);
  const sel = contornoSeleccion(toro);
  let Rprevio = -1;
  return {
    grupo, extra: [sel],
    actualizar(o) {
      const R = o.props.R * CM;
      if (R !== Rprevio) { geo?.dispose(); geo = new THREE.TorusGeometry(R, 0.12, 12, 96); toro.geometry = geo; Rprevio = R; }
      grupo.position.copy(v3(o.props.c));
      const n = new THREE.Vector3(...o.props.n).normalize();
      toro.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      et.position.copy(new THREE.Vector3(R, 0, 0).applyQuaternion(toro.quaternion)).add(new THREE.Vector3(0, 0, 0.3));
      const c = colorCarga(o.props.lambda);
      mat.color.set(c); mat.emissive.set(c);
      sel.update();
    },
    seleccionar(s) { mat.emissiveIntensity = s ? 0.8 : 0.35; sel.visible = s; sel.update(); },
    destruir() { geo?.dispose(); mat.dispose(); et.element.remove(); },
  };
}

// ───────────── Sonda E/V ─────────────
function vistaSonda(obj) {
  const grupo = new THREE.Group();
  const cuerpo = crearSonda(0xffffff, 0.2);
  const flecha = new Flecha(0xff7a45, 1.1);
  const flechaB = new Flecha(0x38bdf8, 1.1);     // B (lo pone la escena cuando llega del Worker)
  flechaB.visible = false;
  const et = etiquetaNombre(obj.id);
  et.position.set(0.3, 0, 0.35);
  grupo.add(cuerpo, flecha, flechaB, et);
  const sel = contornoSeleccion(cuerpo);
  const E = [0, 0, 0];
  return {
    grupo, extra: [sel],
    actualizar(o, ctx) {
      grupo.position.copy(v3(o.props.p));
      if (ctx) {
        ctx.campo(o.props.p[0], o.props.p[1], o.props.p[2], E);
        const m = Math.hypot(...E);
        // largo de la flecha: escala logarítmica entre 10 V/m y 1 MV/m (1 a 4 cm)
        const largo = m > 0 ? 1 + 3 * Math.min(1, Math.max(0, Math.log10(m / 10) / 5)) : 0;
        flecha.fijar(null, { x: E[0], y: E[1], z: E[2] }, largo);
      }
      sel.update();
    },
    /** Flecha de B: escala logarítmica entre 1 µT y 1 T (1 a 4 cm). */
    fijarB(B) {
      const m = Math.hypot(...B);
      const largo = m > 1e-9 ? 1 + 3 * Math.min(1, Math.max(0, Math.log10(m / 1e-6) / 6)) : 0;
      flechaB.fijar(null, { x: B[0], y: B[1], z: B[2] }, largo);
    },
    seleccionar(s) { sel.visible = s; sel.update(); },
    destruir() { flecha.dispose(); flechaB.dispose(); et.element.remove(); cuerpo.traverse((h) => { h.geometry?.dispose(); h.material?.dispose(); }); },
  };
}

// ───────────── Superficie gaussiana ─────────────
/** Meridianos y paralelos de una esfera (más limpio que el alambre de triángulos). */
function mallaEsfera(r, meridianos = 12, paralelos = 7, n = 64) {
  const v = [];
  for (let m = 0; m < meridianos; m++) {
    const f = (2 * Math.PI * m) / meridianos;
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * i) / n, b = (Math.PI * (i + 1)) / n;
      v.push(r * Math.sin(a) * Math.cos(f), r * Math.sin(a) * Math.sin(f), r * Math.cos(a), r * Math.sin(b) * Math.cos(f), r * Math.sin(b) * Math.sin(f), r * Math.cos(b));
    }
  }
  for (let k = 1; k <= paralelos; k++) {
    const t = (Math.PI * k) / (paralelos + 1), z = r * Math.cos(t), rr = r * Math.sin(t);
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * i) / n, b = (2 * Math.PI * (i + 1)) / n;
      v.push(rr * Math.cos(a), rr * Math.sin(a), z, rr * Math.cos(b), rr * Math.sin(b), z);
    }
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
}

function vistaGaussiana(obj) {
  const grupo = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: tema.claro ? 0.42 : 0.35, side: THREE.DoubleSide, depthWrite: false });
  const matMalla = new THREE.LineBasicMaterial({ color: colorNum(0x2563eb), transparent: true, opacity: 0.3 });
  const sup = new THREE.Mesh(undefined, mat);
  const malla = new THREE.LineSegments(undefined, matMalla);
  const et = etiquetaNombre(obj.id);
  // la superficie no intercepta el ratón (así se pueden arrastrar las cargas que encierra);
  // se toma de la manija del centro
  sup.raycast = () => {}; malla.raycast = () => {};
  const matManija = new THREE.MeshStandardMaterial({ color: colorNum(0x2563eb), emissive: colorNum(0x2563eb), emissiveIntensity: 0.3, roughness: 0.4 });
  const geoManija = new THREE.OctahedronGeometry(0.3);
  const manija = new THREE.Mesh(geoManija, matManija);
  grupo.add(sup, malla, manija, et);
  const sel = contornoSeleccion(sup);
  let clave = '';
  const E = [0, 0, 0], P = new THREE.Vector3(), N = new THREE.Vector3();
  const desfase = new THREE.Vector3();
  return {
    grupo, extra: [sel], arrastre: manija, desfase,
    actualizar(o, ctx) {
      const t = o.props.tam * CM, forma = o.props.forma;
      if (`${forma}:${t}` !== clave) {
        sup.geometry?.dispose(); malla.geometry?.dispose();
        const g = forma === 'cubo' ? new THREE.BoxGeometry(t, t, t, 8, 8, 8) : new THREE.SphereGeometry(t, 36, 24);
        g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
        sup.geometry = g;
        malla.geometry = forma === 'cubo' ? new THREE.EdgesGeometry(new THREE.BoxGeometry(t, t, t)) : mallaEsfera(t);
        clave = `${forma}:${t}`;
      }
      grupo.position.copy(v3(o.props.c));
      // la manija va arriba de la superficie (en el centro quedaría tapada por una carga)
      const arriba = forma === 'cubo' ? t / 2 : t;
      manija.position.set(0, 0, arriba + 0.45);
      desfase.set(0, 0, arriba + 0.45);
      et.position.set(0.5, 0, arriba + 0.6);
      sel.update();
    },
    /** Vértices (en metros) y normales de la malla, para que el Worker calcule E·n en cada uno. */
    muestras() {
      const pos = sup.geometry.attributes.position, nor = sup.geometry.attributes.normal;
      const P3 = new Float32Array(pos.count * 3), N3 = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        P3[i * 3] = (pos.getX(i) + grupo.position.x) / CM; P3[i * 3 + 1] = (pos.getY(i) + grupo.position.y) / CM; P3[i * 3 + 2] = (pos.getZ(i) + grupo.position.z) / CM;
        N3[i * 3] = nor.getX(i); N3[i * 3 + 1] = nor.getY(i); N3[i * 3 + 2] = nor.getZ(i);
      }
      return { pos: P3, nor: N3 };
    },
    /** Colorea cada vértice según el flujo local E·n (rojo: sale; azul: entra). */
    colorear(valores) {
      const col = sup.geometry.attributes.color;
      if (!col || valores.length !== col.count) return;
      let max = 0;
      for (const v of valores) max = Math.max(max, Math.abs(v));
      for (let i = 0; i < col.count; i++) {
        const c = mapaDivergente(max > 0 ? escalaLogSigno(valores[i], max * 1e-3, max) : 0);
        col.setXYZ(i, c[0], c[1], c[2]);
      }
      col.needsUpdate = true;
    },
    // la caja de selección no se usa aquí (rodearía toda la superficie): se resaltan la malla y la manija
    seleccionar(s) { matMalla.opacity = s ? 0.75 : 0.3; matManija.emissiveIntensity = s ? 0.9 : 0.3; manija.scale.setScalar(s ? 1.3 : 1); },
    destruir() { sup.geometry?.dispose(); malla.geometry?.dispose(); mat.dispose(); matMalla.dispose(); geoManija.dispose(); matManija.dispose(); et.element.remove(); },
  };
}


// ───────────── Distribuciones de superficie y volumen (A1b) ─────────────
/** Orienta un objeto para que su eje local z apunte según n (y su x según u, si se pide). */
function orientar(obj, n, conBase = false) {
  if (conBase) {
    const b = basePerpendicular(n);
    obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...b.u), new THREE.Vector3(...b.v), new THREE.Vector3(...b.n)));
  } else obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...n).normalize());
}

/** Fábrica común: una malla translúcida coloreada por el signo de la carga, con contorno. */
function vistaDistribucion(obj, { geometria, signo, colocar, opacidad = 0.55, manija = false }) {
  const grupo = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0, transparent: true, opacity: opacidad, side: THREE.DoubleSide, depthWrite: false, emissiveIntensity: 0.25 });
  const matBorde = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.8 });
  const malla = new THREE.Mesh(undefined, mat), borde = new THREE.LineSegments(undefined, matBorde);
  const et = etiquetaNombre(obj.id);
  malla.add(borde);
  grupo.add(malla, et);
  const sel = contornoSeleccion(malla);
  let clave = '';
  // las superficies que encierran a otros objetos (esfera, cilindro) se toman de una manija arriba,
  // para que se puedan arrastrar las cargas que tienen adentro
  let mano = null, geoMano = null;
  const desfase = new THREE.Vector3();
  if (manija) {
    malla.raycast = () => {}; borde.raycast = () => {};
    geoMano = new THREE.OctahedronGeometry(0.3);
    mano = new THREE.Mesh(geoMano, mat);
    grupo.add(mano);
  }
  return {
    grupo, extra: [sel], arrastre: mano ?? undefined, desfase: mano ? desfase : undefined,
    actualizar(o) {
      const { geo, k } = geometria(o);
      if (k !== clave) {
        malla.geometry?.dispose(); borde.geometry?.dispose();
        malla.geometry = geo; borde.geometry = new THREE.EdgesGeometry(geo, 25); clave = k;
      } else geo.dispose();
      colocar(o, grupo, malla, et);
      if (mano) {
        malla.geometry.computeBoundingSphere();
        desfase.set(0, 0, malla.geometry.boundingSphere.radius + 0.45);
        mano.position.copy(desfase);
      }
      const c = colorCarga(signo(o));
      mat.color.set(c); mat.emissive.set(c); matBorde.color.set(c);
      sel.update();
    },
    seleccionar(s) { mat.emissiveIntensity = s ? 0.7 : 0.25; sel.visible = s; sel.update(); },
    destruir() { malla.geometry?.dispose(); borde.geometry?.dispose(); geoMano?.dispose(); mat.dispose(); matBorde.dispose(); et.element.remove(); },
  };
}

const vistaDisco = (obj) => vistaDistribucion(obj, {
  geometria: (o) => ({ geo: new THREE.CylinderGeometry(o.props.R * CM, o.props.R * CM, 0.08, 64, 1).rotateX(Math.PI / 2), k: `${o.props.R}` }),
  signo: (o) => o.props.sigma,
  colocar: (o, g, m, et) => { g.position.copy(v3(o.props.c)); orientar(m, o.props.n); et.position.set(0, 0, 0.4); },
});
const vistaPlano = (obj) => vistaDistribucion(obj, {
  geometria: (o) => ({ geo: new THREE.BoxGeometry(o.props.a * CM, o.props.b * CM, 0.08), k: `${o.props.a}:${o.props.b}` }),
  signo: (o) => o.props.sigma,
  colocar: (o, g, m, et) => { g.position.copy(v3(o.props.c)); orientar(m, o.props.n, true); et.position.set(0, 0, 0.4); },
  opacidad: 0.4,
});
const vistaEsfera = (obj) => vistaDistribucion(obj, {
  geometria: (o) => ({ geo: new THREE.SphereGeometry(o.props.R * CM, 48, 24), k: `${o.props.R}` }),
  signo: (o) => o.props.Q,
  colocar: (o, g, m, et) => { g.position.copy(v3(o.props.c)); m.material.opacity = o.props.reparto === 'volumen' ? 0.6 : 0.25; et.position.set(0.4, 0, o.props.R * CM + 0.6); },
  manija: true,
});
const vistaCilindro = (obj) => vistaDistribucion(obj, {
  geometria: (o) => ({ geo: new THREE.CylinderGeometry(o.props.R * CM, o.props.R * CM, o.props.L * CM, 48, 1, true).rotateX(Math.PI / 2), k: `${o.props.R}:${o.props.L}` }),
  signo: (o) => o.props.sigma,
  colocar: (o, g, m, et) => { g.position.copy(v3(o.props.c)); orientar(m, o.props.n); et.position.set(0.4, 0, o.props.R * CM + 0.6); },
  opacidad: 0.4,
  manija: true,
});

// ───────────── Voltímetro de dos puntas ─────────────
function vistaVoltimetro(obj) {
  const grupo = new THREE.Group();
  const pa = crearSonda(0xff4d5e, 0.17), pb = crearSonda(0x4d8bff, 0.17);
  const matLinea = new THREE.LineDashedMaterial({ color: colorNum(0xe6edf5), dashSize: 0.35, gapSize: 0.2 });
  const linea = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]), matLinea);
  linea.raycast = () => {};
  const et = crearEtiqueta('', '');
  const ea = crearEtiqueta('A', 'tenue'), eb = crearEtiqueta('B', 'tenue');
  pa.add(ea); pb.add(eb);
  grupo.add(pa, pb, linea, et);
  return {
    grupo, extra: [],
    puntas: [{ obj: pa, clave: 'a' }, { obj: pb, clave: 'b' }],
    actualizar(o) {
      // el grupo queda en el origen; cada punta va en su posición
      pa.position.copy(v3(o.props.a)); pb.position.copy(v3(o.props.b));
      linea.geometry.setFromPoints([pa.position, pb.position]);
      linea.computeLineDistances();
      et.position.copy(pa.position).add(pb.position).multiplyScalar(0.5).add(new THREE.Vector3(0, 0, 0.5));
    },
    /** Texto de la lectura (lo pone la escena con V_AB). */
    lectura(t) { et.element.textContent = `${obj.id}: ${t}`; },
    seleccionar(s) { matLinea.color.set(colorNum(s ? 0x2563eb : 0xe6edf5)); },
    destruir() { linea.geometry.dispose(); matLinea.dispose(); et.element.remove(); ea.element.remove(); eb.element.remove(); },
  };
}

// ───────────── Plano de corte (mapa de V o |E|) ─────────────
/** Ejes del plano (u, v) y su normal, en el orden en que el Worker recorre la rejilla. */
export const EJES_CORTE = {
  xy: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  xz: [[1, 0, 0], [0, 0, 1], [0, -1, 0]],
  yz: [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
};
export const RES_CORTE = 160;

function vistaCorte(obj) {
  const grupo = new THREE.Group();
  let mapa = null, clave = '';
  const matMarco = new THREE.LineBasicMaterial({ color: colorNum(0x2563eb), transparent: true, opacity: 0.5 });
  const marco = new THREE.LineSegments(undefined, matMarco);
  const matManija = new THREE.MeshStandardMaterial({ color: colorNum(0x2563eb), emissive: colorNum(0x2563eb), emissiveIntensity: 0.3 });
  const geoManija = new THREE.BoxGeometry(0.45, 0.45, 0.45);
  const manija = new THREE.Mesh(geoManija, matManija);
  const et = etiquetaNombre(obj.id);
  grupo.add(marco, manija, et);
  const desfase = new THREE.Vector3();
  return {
    grupo, extra: [], arrastre: manija, desfase,
    actualizar(o) {
      const t = o.props.tam * CM, tipo = o.props.magnitud === 'V' ? 1 : 0;
      const k = `${t}:${tipo}`;
      if (k !== clave) {
        if (mapa) { grupo.remove(mapa); mapa.dispose(); }
        mapa = new MapaPlano({ ancho: t, alto: t, res: RES_CORTE, tipo, niveles: 14, opacidad: 0.92 });
        mapa.raycast = () => {};
        grupo.add(mapa);
        marco.geometry?.dispose();
        marco.geometry = new THREE.EdgesGeometry(new THREE.PlaneGeometry(t, t));
        clave = k;
      }
      const [eu, ev, en] = EJES_CORTE[o.props.plano].map((e) => new THREE.Vector3(...e));
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(eu, ev, en));
      mapa.quaternion.copy(q); marco.quaternion.copy(q);
      grupo.position.copy(v3(o.props.c));
      // manija en el borde derecho del plano (en el centro la taparía una carga)
      desfase.copy(eu).multiplyScalar(t / 2 + 0.5);
      manija.position.copy(desfase);
      et.position.copy(desfase).add(new THREE.Vector3(0, 0, 0.5));
    },
    /** Valores normalizados (−1..1 con signo o 0..1) en el orden de la rejilla del Worker. */
    fijarDatos(valores) {
      if (!mapa) return;
      const n = RES_CORTE;
      mapa.actualizar((u, v) => valores[Math.round(v * (n - 1)) * n + Math.round(u * (n - 1))]);
    },
    seleccionar(s) { matMarco.opacity = s ? 1 : 0.5; manija.scale.setScalar(s ? 1.3 : 1); },
    destruir() { mapa?.dispose(); marco.geometry?.dispose(); matMarco.dispose(); geoManija.dispose(); matManija.dispose(); et.element.remove(); },
  };
}


// ───────────── A2: circuitos con corriente ─────────────
const matCobre = () => new THREE.MeshStandardMaterial({ color: colorNum(0xb87333), roughness: 0.35, metalness: 0.6, emissive: colorNum(0xb87333), emissiveIntensity: 0.05 });

/** Conductor dibujado como tubo a lo largo de sus lazos, con conos que muestran el sentido de I. */
function vistaCircuito(obj, { radio = 0.13, soloIda = false } = {}) {
  const grupo = new THREE.Group();
  const mat = matCobre();
  const matFlecha = new THREE.MeshStandardMaterial({ color: colorNum(0xfbbf24), emissive: colorNum(0xfbbf24), emissiveIntensity: 0.4 });
  const geoFlecha = new THREE.ConeGeometry(0.22, 0.55, 14);
  const matRetorno = new THREE.LineDashedMaterial({ color: colorNum(0xb87333), dashSize: 0.6, gapSize: 0.4, transparent: true, opacity: 0.5 });
  const contenido = new THREE.Group();
  const et = etiquetaNombre(obj.id);
  grupo.add(contenido, et);
  const sel = contornoSeleccion(contenido);
  let clave = '';
  return {
    grupo, extra: [sel],
    actualizar(o) {
      const def = TIPOS[o.tipo];
      const circ = def.circuitos(o);
      const k = JSON.stringify(circ.map((c) => ({ ...c, I: Math.sign(c.I ?? 1) })));   // con alterna solo cambia el signo
      if (k !== clave) {
        clave = k;
        for (const h of [...contenido.children]) { if (h.geometry && h.geometry !== geoFlecha) h.geometry.dispose(); contenido.remove(h); }
        const c0 = v3(def.posicion(o));
        grupo.position.copy(c0);
        for (const lazo of circ.flatMap(lazosDe)) {
          const p = lazo.puntos, n = p.length / 3;
          let pts = [];
          for (let i = 0; i < n; i++) pts.push(p[i * 3] * CM - c0.x, p[i * 3 + 1] * CM - c0.y, p[i * 3 + 2] * CM - c0.z);
          if (soloIda) {
            // hilo: tramo A→B macizo; el retorno lejano, punteado y tenue
            const ret = new THREE.Line(new THREE.BufferGeometry().setFromPoints([1, 2, 3, 0].map((i) => new THREE.Vector3(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]))), matRetorno);
            ret.computeLineDistances(); ret.raycast = () => {};
            contenido.add(ret);
            pts = pts.slice(0, 6);
            const tubo = new THREE.Mesh(new THREE.CylinderGeometry(radio, radio, 1, 16).translate(0, 0.5, 0), mat);
            const A = new THREE.Vector3(pts[0], pts[1], pts[2]), B = new THREE.Vector3(pts[3], pts[4], pts[5]);
            tubo.position.copy(A); tubo.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); tubo.scale.set(1, A.distanceTo(B), 1);
            contenido.add(tubo);
          } else {
            let cerrado = lazo.cerrado && n > 2;
            let n2 = n;
            if (o.tipo === 'solenoide') {
              // los dos últimos puntos son el retorno lejano: se dibuja punteado y la hélice queda abierta
              const idx = [n - 3, n - 2, n - 1, 0];
              const ret = new THREE.Line(new THREE.BufferGeometry().setFromPoints(idx.map((i) => new THREE.Vector3(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]))), matRetorno);
              ret.computeLineDistances(); ret.raycast = () => {};
              contenido.add(ret);
              pts = pts.slice(0, (n - 2) * 3); n2 = n - 2; cerrado = false;
            }
            if (n2 <= 6) {
              // poligonales cortas (rectángulos): un cilindro por tramo, así las esquinas quedan rectas
              for (let i = 0; i < (cerrado ? n2 : n2 - 1); i++) {
                const j = (i + 1) % n2;
                const A = new THREE.Vector3(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]), B = new THREE.Vector3(pts[j * 3], pts[j * 3 + 1], pts[j * 3 + 2]);
                const t = new THREE.Mesh(new THREE.CylinderGeometry(radio, radio, 1, 12).translate(0, 0.5, 0), mat);
                t.position.copy(A); t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); t.scale.set(1, A.distanceTo(B), 1);
                contenido.add(t);
              }
            } else contenido.add(crearTubo(pts, radio, mat, { cerrado, segmentos: Math.min(2000, n2 * 3) }));
          }
          // conos del sentido de la corriente (también en el imán: es su corriente superficial equivalente)
          if (o.tipo === 'iman') continue;
          const m = soloIda ? 2 : pts.length / 3;
          const marcas = soloIda ? [0.3, 0.7] : [0.12, 0.37, 0.62, 0.87];
          for (const fr of marcas) {
            const i = Math.min(m - 2, Math.floor(fr * (m - 1)));
            const A = new THREE.Vector3(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]);
            const B = soloIda ? new THREE.Vector3(pts[3], pts[4], pts[5]) : new THREE.Vector3(pts[(i + 1) * 3], pts[(i + 1) * 3 + 1], pts[(i + 1) * 3 + 2]);
            const dir = B.clone().sub(A).normalize().multiplyScalar(Math.sign(o.props.I || 1));
            const cono = new THREE.Mesh(geoFlecha, matFlecha);
            cono.position.copy(soloIda ? A.clone().lerp(new THREE.Vector3(pts[3], pts[4], pts[5]), fr) : A);
            cono.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
            contenido.add(cono);
          }
          if (soloIda) break;
        }
      }
      grupo.position.copy(v3(def.posicion(o)));
      et.position.set(0.5, 0, 0.6);
      sel.update();
    },
    seleccionar(s) { mat.emissiveIntensity = s ? 0.45 : 0.05; sel.visible = s; sel.update(); },
    destruir() { contenido.traverse((h) => { if (h.geometry && h.geometry !== geoFlecha) h.geometry.dispose(); }); geoFlecha.dispose(); mat.dispose(); matFlecha.dispose(); matRetorno.dispose(); et.element.remove(); },
  };
}

const vistaHilo = (obj) => vistaCircuito(obj, { soloIda: true, radio: 0.16 });
const vistaEspira = (obj) => vistaCircuito(obj);
const vistaSolenoide = (obj) => vistaCircuito(obj, { radio: 0.09 });
const vistaBobina = (obj) => vistaCircuito(obj);

// ───────────── Imán: mitad norte (roja) y mitad sur (azul) ─────────────
function vistaIman(obj) {
  const grupo = new THREE.Group();
  const matN = new THREE.MeshStandardMaterial({ color: colorNum(0xdc2626), roughness: 0.4, metalness: 0.2 });
  const matS = new THREE.MeshStandardMaterial({ color: colorNum(0x2563eb), roughness: 0.4, metalness: 0.2 });
  const cuerpo = new THREE.Group();
  const norte = new THREE.Mesh(undefined, matN), sur = new THREE.Mesh(undefined, matS);
  const eN = crearEtiqueta('N', ''), eS = crearEtiqueta('S', '');
  cuerpo.add(norte, sur, eN, eS);
  const et = etiquetaNombre(obj.id);
  grupo.add(cuerpo, et);
  const sel = contornoSeleccion(cuerpo);
  let clave = '';
  return {
    grupo, extra: [sel],
    actualizar(o) {
      const R = o.props.R * CM, L = o.props.L * CM, k = `${R}:${L}`;
      if (k !== clave) {
        norte.geometry?.dispose(); sur.geometry?.dispose();
        norte.geometry = new THREE.CylinderGeometry(R, R, L / 2, 40).rotateX(Math.PI / 2).translate(0, 0, L / 4);
        sur.geometry = new THREE.CylinderGeometry(R, R, L / 2, 40).rotateX(Math.PI / 2).translate(0, 0, -L / 4);
        eN.position.set(0, 0, L / 2 + 0.5); eS.position.set(0, 0, -L / 2 - 0.5);
        clave = k;
      }
      grupo.position.copy(v3(o.props.c));
      orientar(cuerpo, o.props.n);
      et.position.set(0.5, 0, R + 0.6);
      sel.update();
    },
    seleccionar(s) { sel.visible = s; sel.update(); },
    destruir() { norte.geometry?.dispose(); sur.geometry?.dispose(); matN.dispose(); matS.dispose(); eN.element.remove(); eS.element.remove(); et.element.remove(); },
  };
}

// ───────────── Brújulas: agujas que giran con amortiguamiento hasta alinearse con B ─────────────
function vistaBrujula(obj) {
  const grupo = new THREE.Group();
  const matRoja = new THREE.MeshStandardMaterial({ color: colorNum(0xdc2626), roughness: 0.4 });
  const matGris = new THREE.MeshStandardMaterial({ color: colorNum(0x94a3b8), roughness: 0.4 });
  const matBase = new THREE.MeshStandardMaterial({ color: colorNum(0x475569), roughness: 0.6, transparent: true, opacity: 0.6 });
  const agujas = [];
  const contenedor = new THREE.Group();
  const manija = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.12, 24).rotateX(Math.PI / 2), matBase);
  const et = etiquetaNombre(obj.id);
  grupo.add(contenedor, manija, et);
  let clave = '', puntos = [];
  const arriba = new THREE.Vector3(0, 1, 0);
  return {
    grupo, extra: [], arrastre: manija,
    actualizar(o) {
      const n = Number(o.props.rejilla), t = o.props.tam;
      const k = `${n}:${t}`;
      grupo.position.copy(v3(o.props.p));
      if (k !== clave) {
        clave = k;
        for (const a of agujas) { a.traverse((h) => h.geometry?.dispose()); contenedor.remove(a); }
        agujas.length = 0;
        const largo = n === 1 ? 1.6 : Math.min(1.6, (t * CM) / n * 0.75);
        const offs = [];
        if (n === 1) offs.push([0, 0]);
        else for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) offs.push([(i / (n - 1) - 0.5) * t, (j / (n - 1) - 0.5) * t]);
        for (const [dx, dy] of offs) {
          const g = new THREE.Group();
          const punta = new THREE.Mesh(new THREE.ConeGeometry(largo * 0.13, largo / 2, 10).translate(0, largo / 4, 0), matRoja);
          const cola = new THREE.Mesh(new THREE.ConeGeometry(largo * 0.13, largo / 2, 10).rotateZ(Math.PI).translate(0, -largo / 4, 0), matGris);
          g.add(punta, cola);
          g.position.set(dx * CM, dy * CM, 0);
          g.userData.objetivo = new THREE.Quaternion();
          contenedor.add(g); agujas.push(g);
        }
        puntos = offs;
        manija.visible = true;
        manija.position.set(0, 0, n === 1 ? -0.3 : 0);
      }
      et.position.set(0.5, 0, 0.8);
    },
    /** Posiciones (en metros) donde el Worker debe calcular B. */
    puntosMedicion(o) { return puntos.map(([dx, dy]) => [o.props.p[0] + dx, o.props.p[1] + dy, o.props.p[2]]); },
    /** Nuevos B: cada aguja tendrá que girar hasta alinearse (en 3D) con su B. */
    fijarB(lista) {
      lista.forEach((B, i) => {
        const a = agujas[i];
        if (!a) return;
        const m = Math.hypot(B[0], B[1], B[2]);
        if (m > 0) a.userData.objetivo.setFromUnitVectors(arriba, new THREE.Vector3(B[0] / m, B[1] / m, B[2] / m));
      });
    },
    /** Giro amortiguado (se llama en cada cuadro). */
    animar(dt) { const k = 1 - Math.exp(-dt * 5); for (const a of agujas) a.quaternion.slerp(a.userData.objetivo, k); },
    seleccionar(s) { matBase.opacity = s ? 1 : 0.6; },
    destruir() { for (const a of agujas) a.traverse((h) => h.geometry?.dispose()); manija.geometry.dispose(); matRoja.dispose(); matGris.dispose(); matBase.dispose(); et.element.remove(); },
  };
}

// ───────────── Lazo de Ampère ─────────────
function vistaAmpere(obj) {
  const grupo = new THREE.Group();
  const color = colorNum(0x16a34a);
  const mat = new THREE.LineBasicMaterial({ color });
  const linea = new THREE.LineLoop(undefined, mat);
  linea.raycast = () => {};
  const matF = new THREE.MeshBasicMaterial({ color });
  const geoF = new THREE.ConeGeometry(0.2, 0.5, 12);
  const flechas = [0, 1, 2, 3].map(() => new THREE.Mesh(geoF, matF));
  const manija = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.3 }));
  const disco = new THREE.Mesh(undefined, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }));
  disco.raycast = () => {};
  const et = crearEtiqueta('', '');
  grupo.add(linea, disco, ...flechas, manija, et);
  const desfase = new THREE.Vector3();
  return {
    grupo, extra: [], arrastre: manija, desfase,
    actualizar(o) {
      const b = basePerpendicular(o.props.n);
      const u = new THREE.Vector3(...b.u), v = new THREE.Vector3(...b.v);
      const pts = [];
      const dir = (s) => {
        if (o.props.forma === 'rectangulo') {
          const a = (o.props.a * CM) / 2, bb = (o.props.b * CM) / 2;
          const esq = [[-a, -bb], [a, -bb], [a, bb], [-a, bb]];
          const l = Math.min(3, Math.floor(s * 4)), t = s * 4 - l, P = esq[l], Q = esq[(l + 1) % 4];
          return u.clone().multiplyScalar(P[0] + t * (Q[0] - P[0])).add(v.clone().multiplyScalar(P[1] + t * (Q[1] - P[1])));
        }
        const R = o.props.R * CM, ang = 2 * Math.PI * s;
        return u.clone().multiplyScalar(R * Math.cos(ang)).add(v.clone().multiplyScalar(R * Math.sin(ang)));
      };
      for (let i = 0; i < 128; i++) pts.push(dir(i / 128));
      linea.geometry?.dispose();
      linea.geometry = new THREE.BufferGeometry().setFromPoints(pts);
      disco.geometry?.dispose();
      const dg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), ...pts, pts[0]]);
      dg.setIndex(pts.map((_, i) => [0, i + 1, i + 2]).flat());
      disco.geometry = dg;
      flechas.forEach((f, i) => {
        const s = (i + 0.4) / 4, P = dir(s), Q = dir(s + 0.01);
        f.position.copy(P); f.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), Q.sub(P).normalize());
      });
      grupo.position.copy(v3(o.props.c));
      desfase.copy(dir(0));
      manija.position.copy(desfase);
      et.position.copy(dir(0.25)).add(new THREE.Vector3(0, 0, 0.5));
    },
    lectura(t) { et.element.textContent = `${obj.id}: ${t}`; },
    seleccionar(s) { mat.linewidth = s ? 3 : 1; manija.scale.setScalar(s ? 1.3 : 1); },
    destruir() { linea.geometry?.dispose(); disco.geometry?.dispose(); geoF.dispose(); matF.dispose(); mat.dispose(); manija.geometry.dispose(); et.element.remove(); },
  };
}

// ───────────── B: espira de Faraday (con la corriente inducida y su sentido, ley de Lenz) ─────────────
function vistaFaraday(obj) {
  const grupo = new THREE.Group();
  const color = colorNum(0x0d9488);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.4, emissive: colorNum(0xfbbf24), emissiveIntensity: 0 });
  const giro = new THREE.Group();
  const matF = new THREE.MeshStandardMaterial({ color: colorNum(0xfbbf24), emissive: colorNum(0xfbbf24), emissiveIntensity: 0.5 });
  const geoF = new THREE.ConeGeometry(0.22, 0.55, 12);
  const flechas = [0, 1, 2, 3].map(() => new THREE.Mesh(geoF, matF));
  const disco = new THREE.Mesh(undefined, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }));
  disco.raycast = () => {};
  let toro = null, Rprev = -1;
  const manija = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.3 }));
  const et = crearEtiqueta('', '');
  giro.add(disco, ...flechas);
  grupo.add(giro, manija, et);
  const desfase = new THREE.Vector3();
  let R = 1, signo = 0;
  return {
    grupo, extra: [], arrastre: manija, desfase,
    actualizar(o) {
      R = o.props.R * CM;
      if (R !== Rprev) {
        if (toro) { giro.remove(toro); toro.geometry.dispose(); }
        toro = new THREE.Mesh(new THREE.TorusGeometry(R, 0.16, 10, 96), mat);
        giro.add(toro);
        disco.geometry?.dispose(); disco.geometry = new THREE.CircleGeometry(R, 64);
        Rprev = R;
      }
      grupo.position.copy(v3(o.props.c));
      orientar(giro, o.props.n);
      // la manija queda en un punto fijo del borde (no gira con la espira)
      const b = basePerpendicular(o.props.n);
      desfase.set(b.u[0], b.u[1], b.u[2]).multiplyScalar(R);
      manija.position.copy(desfase);
      et.position.copy(desfase).add(new THREE.Vector3(0, 0, 0.6));
      this.colocarFlechas();
    },
    colocarFlechas() {
      flechas.forEach((f, i) => {
        const a = (2 * Math.PI * (i + 0.25)) / 4;
        f.position.set(R * Math.cos(a), R * Math.sin(a), 0);
        const t = new THREE.Vector3(-Math.sin(a), Math.cos(a), 0).multiplyScalar(signo >= 0 ? 1 : -1);
        f.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), t);
        f.visible = signo !== 0;
      });
    },
    /** Corriente inducida: brillo según |i| y flechas en su sentido (positivo: regla de la mano derecha con n). */
    fijarCorriente(i, imax, texto) {
      const s = Math.abs(i) > imax * 1e-3 ? Math.sign(i) : 0;
      if (s !== signo) { signo = s; this.colocarFlechas(); }
      mat.emissiveIntensity = imax > 0 ? Math.min(1, Math.abs(i) / imax) * 0.9 : 0;
      et.element.textContent = `${obj.id}: ${texto}`;
    },
    seleccionar(s) { manija.scale.setScalar(s ? 1.3 : 1); },
    destruir() { toro?.geometry.dispose(); disco.geometry?.dispose(); geoF.dispose(); matF.dispose(); mat.dispose(); manija.geometry.dispose(); et.element.remove(); },
  };
}

// ───────────── B: partícula cargada con su estela ─────────────
function vistaParticula(obj) {
  const grupo = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.3, emissiveIntensity: 0.5 });
  const bola = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 14), mat);
  const inicio = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.36, 24), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.6 }));
  const flechaV = new Flecha(0x16a34a, 0.8);
  const et = etiquetaNombre(obj.id);
  et.position.set(0.3, 0, 0.35);
  grupo.add(inicio, flechaV, et);
  const estela = new Estela(600, 0xfbbf24);
  const movil = new THREE.Group();
  movil.add(bola);
  return {
    grupo, extra: [estela, movil],
    actualizar(o) {
      const { q } = cargaYMasa(o);
      const c = colorCarga(q);
      mat.color.set(c); mat.emissive.set(c); inicio.material.color.set(c);
      grupo.position.copy(v3(o.props.p));
      const v = o.props.v, m = Math.hypot(...v);
      flechaV.fijar(null, { x: v[0], y: v[1], z: v[2] }, m > 0 ? 2 : 0);
      if (!this.enVuelo) { movil.position.copy(grupo.position); estela.limpiar(); }
    },
    /** Posición actual (m) y estela, cuando las partículas están en vuelo. */
    fijarEstado(x, puntos) {
      this.enVuelo = true;
      movil.position.set(x[0] * CM, x[1] * CM, x[2] * CM);
      estela.limpiar();
      for (const p of puntos) estela.agregar(p[0] * CM, p[1] * CM, p[2] * CM);
    },
    reiniciar(o) { this.enVuelo = false; this.actualizar(o); },
    seleccionar(s) { mat.emissiveIntensity = s ? 1 : 0.5; },
    destruir() { bola.geometry.dispose(); mat.dispose(); inicio.geometry.dispose(); inicio.material.dispose(); flechaV.dispose(); estela.dispose(); et.element.remove(); },
  };
}

export const VISTAS = {
  faraday: vistaFaraday, particula: vistaParticula,
  hilo: vistaHilo, espira: vistaEspira, solenoide: vistaSolenoide, bobina: vistaBobina, iman: vistaIman, brujula: vistaBrujula, ampere: vistaAmpere,
  carga: vistaCarga, segmento: vistaSegmento, anillo: vistaAnillo, sonda: vistaSonda, gaussiana: vistaGaussiana,
  disco: vistaDisco, plano: vistaPlano, esfera: vistaEsfera, cilindro: vistaCilindro, voltimetro: vistaVoltimetro, corte: vistaCorte,
};
