// Componentes visuales reutilizables para representar campos vectoriales y escalares.
//  · CampoFlechas   – rejilla de flechas 3D (InstancedMesh: miles de flechas en una sola llamada)
//  · LineasCampo    – líneas de campo gruesas con puntas de dirección
//  · MapaPlano      – plano con mapa de color e isolíneas (equipotenciales) calculado en GPU
//  · FlujoParticulas – partículas luminosas que fluyen a lo largo de las líneas de campo
//  · Estela         – rastro de una partícula en movimiento

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { glslMapas, escalaLog, hexARgb, fondoRgb } from './colores.js';
import { tema, colorNum } from '../nucleo/tema.js';

/** Mezcla un color [r,g,b] con el fondo del visor: f = 1 color pleno, f = 0 fondo. */
const haciaFondo = (c, f, fondo) => [fondo[0] + (c[0] - fondo[0]) * f, fondo[1] + (c[1] - fondo[1]) * f, fondo[2] + (c[2] - fondo[2]) * f];

/** Materiales de línea gruesa activos (necesitan conocer el tamaño del lienzo). */
export const materialesLinea = new Set();
export function nuevoMaterialLinea(op) {
  const m = new LineMaterial(op);
  m.resolution.set(window.innerWidth, window.innerHeight);
  materialesLinea.add(m);
  const d = m.dispose.bind(m);
  m.dispose = () => { materialesLinea.delete(m); d(); };
  return m;
}

const _q = new THREE.Quaternion();
const _y = new THREE.Vector3(0, 1, 0);
const _d = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _c = new THREE.Color();

/** Geometría de flecha unitaria a lo largo de +Y (de 0 a 1). */
export function geometriaFlecha(radioAsta = 0.035, radioPunta = 0.1, largoPunta = 0.32, seg = 10) {
  const asta = new THREE.CylinderGeometry(radioAsta, radioAsta, 1 - largoPunta, seg, 1);
  asta.translate(0, (1 - largoPunta) / 2, 0);
  const punta = new THREE.ConeGeometry(radioPunta, largoPunta, seg * 1.5, 1);
  punta.translate(0, 1 - largoPunta / 2, 0);
  return mergeGeometries([asta, punta]);
}

export class CampoFlechas {
  constructor(maxN, { color = 0xffffff, mapa = null, grosor = 1 } = {}) {
    this.geo = geometriaFlecha();
    this.mat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.1, emissive: 0x000000 });
    this.malla = new THREE.InstancedMesh(this.geo, this.mat, maxN);
    this.malla.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.malla.count = 0;
    this.malla.frustumCulled = false;
    this.color = hexARgb(colorNum(color));
    this.fondo = tema.claro ? fondoRgb() : [0, 0, 0];
    this.mapa = mapa;
    this.grosor = grosor;
    this.malla.setColorAt(0, _c.setRGB(1, 1, 1));
  }

  /**
   * posiciones/vectores: arreglos planos [x,y,z,...]. Opciones:
   *  longitud (unidades de escena), vmin, vmax (para la escala log), modo: 'fija' | 'log'
   */
  actualizar(pos, vec, { longitud = 0.6, vmin = 1, vmax = 1e6, modo = 'log' } = {}) {
    const n = Math.min(pos.length / 3, this.malla.instanceMatrix.count);
    let k = 0;
    for (let i = 0; i < n; i++) {
      const vx = vec[i * 3], vy = vec[i * 3 + 1], vz = vec[i * 3 + 2];
      const mag = Math.hypot(vx, vy, vz);
      if (!(mag > 0) || !isFinite(mag)) continue;
      const t = modo === 'lineal' ? Math.min(1, mag / vmax) : escalaLog(mag, vmin, vmax);
      if (t <= 0.001) continue;
      const largo = modo === 'fija' ? longitud : modo === 'lineal' ? longitud * Math.max(0.04, t) : longitud * (0.3 + 0.7 * t);
      _d.set(vx / mag, vy / mag, vz / mag);
      _q.setFromUnitVectors(_y, _d);
      const gr = modo === 'lineal' ? this.grosor * Math.min(largo, longitud * 0.5) : this.grosor * (0.6 + 0.4 * t) * largo;
      _s.set(gr, largo, gr);
      _p.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
      if (modo === 'fija') _p.addScaledVector(_d, -largo / 2);
      _m.compose(_p, _q, _s);
      this.malla.setMatrixAt(k, _m);
      if (this.mapa) {
        const c = this.mapa(t);
        _c.setRGB(c[0], c[1], c[2]);
      } else {
        const c = haciaFondo(this.color, 0.18 + 0.82 * t, this.fondo);
        _c.setRGB(c[0], c[1], c[2]);
      }
      this.malla.setColorAt(k, _c);
      k++;
    }
    this.malla.count = k;
    this.malla.instanceMatrix.needsUpdate = true;
    if (this.malla.instanceColor) this.malla.instanceColor.needsUpdate = true;
  }

  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

export class LineasCampo extends THREE.Group {
  constructor({ ancho = 2.2, opacidad = 0.95, puntas = true, colorPunta = null } = {}) {
    super();
    this.mat = nuevoMaterialLinea({ linewidth: ancho, vertexColors: true, transparent: true, opacity: opacidad, worldUnits: false });
    this.geo = new LineSegmentsGeometry();
    this.lineas = new LineSegments2(this.geo, this.mat);
    this.lineas.frustumCulled = false;
    this.add(this.lineas);
    this.conPuntas = puntas;
    this.colorPunta = colorPunta == null ? null : colorNum(colorPunta);
    this.geoPunta = new THREE.ConeGeometry(0.06, 0.2, 12);
    this.geoPunta.translate(0, 0.0, 0);
    this.matPunta = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.1 });
    this.puntas = new THREE.InstancedMesh(this.geoPunta, this.matPunta, 4000);
    this.puntas.count = 0;
    this.puntas.frustumCulled = false;
    this.add(this.puntas);
    this.datos = [];
  }

  /**
   * lineas: [{ puntos: [x,y,z,...], magnitudes: [...] }]
   * colorFn(magnitud) → [r,g,b];  cada: separación entre puntas (unidades de escena)
   */
  fijar(lineas, colorFn, { cada = 1.5, tamPunta = 1 } = {}) {
    this.datos = lineas;
    let nseg = 0;
    for (const l of lineas) nseg += Math.max(0, l.puntos.length / 3 - 1);
    const pos = new Float32Array(Math.max(1, nseg) * 6);
    const col = new Float32Array(Math.max(1, nseg) * 6);
    let k = 0, np = 0;
    for (const l of lineas) {
      const p = l.puntos, mg = l.magnitudes;
      const n = p.length / 3;
      let acumulado = cada * 0.5;
      for (let i = 0; i < n - 1; i++) {
        const c0 = colorFn(mg[i] ?? mg[mg.length - 1]);
        const c1 = colorFn(mg[i + 1] ?? mg[mg.length - 1]);
        pos.set([p[i * 3], p[i * 3 + 1], p[i * 3 + 2], p[i * 3 + 3], p[i * 3 + 4], p[i * 3 + 5]], k * 6);
        col.set([c0[0], c0[1], c0[2], c1[0], c1[1], c1[2]], k * 6);
        k++;
        const dx = p[i * 3 + 3] - p[i * 3], dy = p[i * 3 + 4] - p[i * 3 + 1], dz = p[i * 3 + 5] - p[i * 3 + 2];
        const ds = Math.hypot(dx, dy, dz);
        acumulado += ds;
        if (this.conPuntas && acumulado >= cada && np < this.puntas.instanceMatrix.count && i > 2 && i < n - 3) {
          acumulado = 0;
          _d.set(dx / ds, dy / ds, dz / ds);
          _q.setFromUnitVectors(_y, _d);
          _p.set(p[i * 3 + 3], p[i * 3 + 4], p[i * 3 + 5]);
          _s.setScalar(tamPunta);
          _m.compose(_p, _q, _s);
          this.puntas.setMatrixAt(np, _m);
          const cp = this.colorPunta ? hexARgb(this.colorPunta) : c1;
          this.puntas.setColorAt(np, _c.setRGB(cp[0], cp[1], cp[2]));
          np++;
        }
      }
    }
    this.geo.dispose();
    this.geo = new LineSegmentsGeometry();
    this.geo.setPositions(pos.subarray(0, Math.max(1, k) * 6));
    this.geo.setColors(col.subarray(0, Math.max(1, k) * 6));
    this.lineas.geometry = this.geo;
    this.lineas.visible = k > 0;
    this.puntas.count = np;
    this.puntas.instanceMatrix.needsUpdate = true;
    if (this.puntas.instanceColor) this.puntas.instanceColor.needsUpdate = true;
  }

  dispose() {
    this.geo.dispose(); this.mat.dispose(); this.geoPunta.dispose(); this.matPunta.dispose();
  }
}

const VERT_MAPA = /* glsl */`
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;

const fragMapa = () => /* glsl */`
uniform sampler2D uDatos;
uniform int uTipo;        // 0: magnitud (inferno), 1: con signo (divergente), 2: magnitud (glaciar)
uniform float uNiveles;   // número de isolíneas
uniform float uIso;       // intensidad de isolíneas
uniform float uOpacidad;
uniform float uColor;     // 1: mostrar mapa de color, 0: solo isolíneas
varying vec2 vUv;
${glslMapas()}
void main(){
  float v = texture2D(uDatos, vUv).r;
  vec3 col; float a;
  if (uTipo == 1) { col = divergente01((v + 1.0) * 0.5); a = 0.06 + 0.6 * smoothstep(0.08, 1.0, abs(v)); }
  else if (uTipo == 2) { col = glaciar(v); a = 0.15 + 0.85 * smoothstep(0.0, 0.6, v); }
  else { col = inferno(v); a = 0.15 + 0.85 * smoothstep(0.0, 0.6, v); }
  a *= uColor;
  // isolíneas: anti-aliasing con derivadas de pantalla
  float x = v * uNiveles;
  float f = abs(fract(x - 0.5) - 0.5) / max(fwidth(x), 1e-4);
  float linea = (1.0 - clamp(f - 0.3, 0.0, 1.0)) * uIso;
  vec3 colLinea = ${tema.claro
    ? 'uTipo == 1 ? (v > 0.0 ? vec3(0.55, 0.08, 0.1) : vec3(0.05, 0.2, 0.55)) : vec3(0.2, 0.24, 0.3)'
    : 'uTipo == 1 ? (v > 0.0 ? vec3(1.0, 0.82, 0.78) : vec3(0.8, 0.9, 1.0)) : vec3(1.0)'};
  col = mix(col, colLinea, linea * 0.85);
  a = max(a, linea * 0.9);
  // borde suave del plano
  float borde = 1.0 - smoothstep(0.36, 0.5, length(vUv - 0.5));
  gl_FragColor = vec4(col, a * uOpacidad * borde);
}`;

export class MapaPlano extends THREE.Mesh {
  constructor({ ancho = 10, alto = 10, res = 192, tipo = 0, niveles = 12, opacidad = 0.85 } = {}) {
    const datos = new Uint16Array(res * res);
    const textura = new THREE.DataTexture(datos, res, res, THREE.RedFormat, THREE.HalfFloatType);
    textura.minFilter = THREE.LinearFilter;
    textura.magFilter = THREE.LinearFilter;
    textura.needsUpdate = true;
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT_MAPA, fragmentShader: fragMapa(),
      uniforms: {
        uDatos: { value: textura }, uTipo: { value: tipo }, uNiveles: { value: niveles },
        uIso: { value: 1 }, uOpacidad: { value: opacidad }, uColor: { value: 1 },
      },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    super(new THREE.PlaneGeometry(ancho, alto), mat);
    this.res = res; this.datos = datos; this.textura = textura;
    this.renderOrder = -1;
  }

  /** fn(u, v) → valor normalizado (0..1 magnitud, −1..1 con signo), con u,v ∈ [0,1]. */
  actualizar(fn) {
    const n = this.res;
    for (let j = 0; j < n; j++) {
      const v = j / (n - 1);
      for (let i = 0; i < n; i++) {
        const val = fn(i / (n - 1), v);
        this.datos[j * n + i] = THREE.DataUtils.toHalfFloat(isFinite(val) ? Math.max(-1, Math.min(1, val)) : 0);
      }
    }
    this.textura.needsUpdate = true;
  }

  set niveles(n) { this.material.uniforms.uNiveles.value = n; }
  set isolineas(on) { this.material.uniforms.uIso.value = on ? 1 : 0; }
  set colorVisible(on) { this.material.uniforms.uColor.value = on ? 1 : 0; }
  set opacidad(o) { this.material.uniforms.uOpacidad.value = o; }

  dispose() { this.geometry.dispose(); this.material.dispose(); this.textura.dispose(); }
}

const VERT_PUNTOS = /* glsl */`
attribute vec3 color;
attribute float tam;
varying vec3 vColor;
uniform float uEscala;
void main(){
  vColor = color;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = tam * uEscala / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
// Fondo oscuro: puntos luminosos que se suman (brillo). Fondo claro: puntos opacos con borde suave.
const FRAG_PUNTOS = /* glsl */`
varying vec3 vColor;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  float a = smoothstep(0.5, 0.0, d);
  a = a * a;
  gl_FragColor = vec4(vColor * (0.6 + 0.8 * a), a);
}`;
const FRAG_PUNTOS_CLARO = /* glsl */`
varying vec3 vColor;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = 1.0 - smoothstep(0.28, 0.5, d);
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor, a);
}`;

/** Material de puntos: aditivo en el tema oscuro, normal en el claro. */
export function materialPuntos(escala = 300) {
  const claro = tema.claro;
  return new THREE.ShaderMaterial({
    vertexShader: VERT_PUNTOS, fragmentShader: claro ? FRAG_PUNTOS_CLARO : FRAG_PUNTOS,
    uniforms: { uEscala: { value: claro ? escala * 0.55 : escala } },
    transparent: true, depthWrite: false, blending: claro ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
}

export class FlujoParticulas extends THREE.Points {
  constructor(max = 2500, { tam = 1, escala = 300 } = {}) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(max * 3), 3));
    geo.setAttribute('tam', new THREE.BufferAttribute(new Float32Array(max).fill(tam), 1));
    super(geo, materialPuntos(escala));
    this.max = max;
    this.frustumCulled = false;
    this.caminos = [];
    this.part = [];
    this.fondo = tema.claro ? fondoRgb() : [0, 0, 0];
    geo.setDrawRange(0, 0);
  }

  /**
   * lineas: [{ puntos, magnitudes }]; densidad: partículas por unidad de longitud.
   * colorFn(t) para t ∈ [0,1] (intensidad relativa); vmin/vmax para la escala log.
   */
  fijarCaminos(lineas, { densidad = 2, colorFn = () => [1, 1, 1], vmin = 1, vmax = 1e6, cerradas = false } = {}) {
    this.caminos = [];
    this.part = [];
    this.colorFn = colorFn;
    for (const l of lineas) {
      const p = l.puntos; const n = p.length / 3;
      if (n < 3) continue;
      const acum = new Float32Array(n);
      for (let i = 1; i < n; i++) {
        acum[i] = acum[i - 1] + Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 1] - p[i * 3 - 2], p[i * 3 + 2] - p[i * 3 - 1]);
      }
      const t = (l.magnitudes || []).map((m) => escalaLog(m, vmin, vmax));
      this.caminos.push({ p, acum, largo: acum[n - 1], t, cerrada: l.motivo === 'cerrada' || cerradas });
    }
    for (let c = 0; c < this.caminos.length; c++) {
      const cam = this.caminos[c];
      const cant = Math.max(1, Math.round(cam.largo * densidad));
      for (let k = 0; k < cant && this.part.length < this.max; k++) {
        this.part.push({ c, s: Math.random() * cam.largo, f: 0.75 + Math.random() * 0.5 });
      }
    }
    this.geometry.setDrawRange(0, this.part.length);
  }

  actualizar(dt, velocidad = 1) {
    const pos = this.geometry.attributes.position.array;
    const col = this.geometry.attributes.color.array;
    for (let k = 0; k < this.part.length; k++) {
      const pa = this.part[k];
      const cam = this.caminos[pa.c];
      // búsqueda binaria del tramo
      let lo = 0, hi = cam.acum.length - 1;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cam.acum[mid] <= pa.s) lo = mid; else hi = mid; }
      const ds = cam.acum[hi] - cam.acum[lo] || 1;
      const u = (pa.s - cam.acum[lo]) / ds;
      const p = cam.p;
      pos[k * 3] = p[lo * 3] + (p[hi * 3] - p[lo * 3]) * u;
      pos[k * 3 + 1] = p[lo * 3 + 1] + (p[hi * 3 + 1] - p[lo * 3 + 1]) * u;
      pos[k * 3 + 2] = p[lo * 3 + 2] + (p[hi * 3 + 2] - p[lo * 3 + 2]) * u;
      const t = cam.t.length ? cam.t[lo] : 1;
      const c = this.colorFn(t);
      // desvanecer cerca de los extremos de líneas abiertas
      let fade = 1;
      if (!cam.cerrada) fade = Math.min(1, pa.s / 0.4, (cam.largo - pa.s) / 0.4);
      const fo = this.fondo;
      col[k * 3] = fo[0] + (c[0] - fo[0]) * fade; col[k * 3 + 1] = fo[1] + (c[1] - fo[1]) * fade; col[k * 3 + 2] = fo[2] + (c[2] - fo[2]) * fade;
      // velocidad proporcional a la intensidad del campo (más rápido donde el campo es fuerte)
      pa.s += dt * velocidad * pa.f * (0.25 + 1.5 * t);
      if (pa.s >= cam.largo) pa.s = cam.cerrada ? pa.s - cam.largo : 0;
      if (pa.s < 0) pa.s += cam.largo;
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
  }

  dispose() { this.geometry.dispose(); this.material.dispose(); }
}

/** Rastro (estela) de una partícula, con desvanecimiento. */
export class Estela extends THREE.Line {
  constructor(max = 600, color = 0xffffff) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(max * 3), 3));
    const mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: tema.claro ? THREE.NormalBlending : THREE.AdditiveBlending, depthWrite: false });
    super(geo, mat);
    this.max = max; this.n = 0; this.rgb = hexARgb(colorNum(color));
    this.fondo = tema.claro ? fondoRgb() : [0, 0, 0];
    this.frustumCulled = false;
    geo.setDrawRange(0, 0);
  }
  limpiar() { this.n = 0; this.geometry.setDrawRange(0, 0); }
  agregar(x, y, z) {
    const pos = this.geometry.attributes.position.array;
    if (this.n >= this.max) { pos.copyWithin(0, 3); this.n = this.max - 1; }
    pos[this.n * 3] = x; pos[this.n * 3 + 1] = y; pos[this.n * 3 + 2] = z;
    this.n++;
    const col = this.geometry.attributes.color.array;
    for (let i = 0; i < this.n; i++) {
      const f = (i / this.n) ** 1.5, fo = this.fondo, c = this.rgb;
      col[i * 3] = fo[0] + (c[0] - fo[0]) * f; col[i * 3 + 1] = fo[1] + (c[1] - fo[1]) * f; col[i * 3 + 2] = fo[2] + (c[2] - fo[2]) * f;
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
    this.geometry.setDrawRange(0, this.n);
  }
  dispose() { this.geometry.dispose(); this.material.dispose(); }
}
