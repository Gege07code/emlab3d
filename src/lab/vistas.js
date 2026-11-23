// Vistas 3D de los objetos del laboratorio (Three.js). Cada tipo tiene una función que crea su
// representación y la actualiza cuando cambian sus propiedades. Unidades de escena: 1 = 1 cm;
// el documento está en metros, así que aquí se multiplica por 100.
//
// Contrato: crearVista(obj) → { grupo, actualizar(obj, contexto), destruir(), seleccionar(bool) }
// `grupo` es lo que se arrastra; contexto = { fuentes, campo(x,y,z,out) } para las vistas que miden.

import * as THREE from 'three';
import { CargaVisual, Flecha, crearEtiqueta } from '../visual/objetos.js';
import { PALETA, mapaDivergente, escalaLogSigno } from '../visual/colores.js';
import { tema, colorNum } from '../nucleo/tema.js';
import { crearSonda } from '../escenas/comun.js';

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
  const et = etiquetaNombre(obj.id);
  et.position.set(0.3, 0, 0.35);
  grupo.add(cuerpo, flecha, et);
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
    seleccionar(s) { sel.visible = s; sel.update(); },
    destruir() { flecha.dispose(); et.element.remove(); cuerpo.traverse((h) => { h.geometry?.dispose(); h.material?.dispose(); }); },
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
        const g = forma === 'cubo' ? new THREE.BoxGeometry(t, t, t, 12, 12, 12) : new THREE.SphereGeometry(t, 48, 32);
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
      // color de cada vértice según el flujo local E·n (rojo: sale; azul: entra)
      if (ctx) {
        const pos = sup.geometry.attributes.position, nor = sup.geometry.attributes.normal, col = sup.geometry.attributes.color;
        const valores = new Float32Array(pos.count);
        let max = 0;
        for (let i = 0; i < pos.count; i++) {
          P.fromBufferAttribute(pos, i).add(grupo.position).multiplyScalar(1 / CM);
          N.fromBufferAttribute(nor, i);
          ctx.campo(P.x, P.y, P.z, E);
          valores[i] = E[0] * N.x + E[1] * N.y + E[2] * N.z;
          max = Math.max(max, Math.abs(valores[i]));
        }
        for (let i = 0; i < pos.count; i++) {
          const c = mapaDivergente(max > 0 ? escalaLogSigno(valores[i], max * 1e-3, max) : 0);
          col.setXYZ(i, c[0], c[1], c[2]);
        }
        col.needsUpdate = true;
      }
      sel.update();
    },
    // la caja de selección no se usa aquí (rodearía toda la superficie): se resaltan la malla y la manija
    seleccionar(s) { matMalla.opacity = s ? 0.75 : 0.3; matManija.emissiveIntensity = s ? 0.9 : 0.3; manija.scale.setScalar(s ? 1.3 : 1); },
    destruir() { sup.geometry?.dispose(); malla.geometry?.dispose(); mat.dispose(); matMalla.dispose(); geoManija.dispose(); matManija.dispose(); et.element.remove(); },
  };
}

export const VISTAS = { carga: vistaCarga, segmento: vistaSegmento, anillo: vistaAnillo, sonda: vistaSonda, gaussiana: vistaGaussiana };
