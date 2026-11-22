// Objetos 3D del laboratorio: cargas, flechas, bobinas, etiquetas y texturas.

import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { PALETA } from './colores.js';
import { tema, colorNum } from '../nucleo/tema.js';

let _halo = null;
/** Textura de halo radial (resplandor) generada en un canvas. */
export function texturaHalo() {
  if (_halo) return _halo;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.2, 'rgba(255,255,255,0.55)');
  gr.addColorStop(0.5, 'rgba(255,255,255,0.12)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  _halo = new THREE.CanvasTexture(c);
  _halo.colorSpace = THREE.SRGBColorSpace;
  return _halo;
}

const _texSigno = {};
function texturaSigno(signo) {
  if (_texSigno[signo]) return _texSigno[signo];
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.strokeStyle = 'white';
  g.lineWidth = 16;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(34, 64); g.lineTo(94, 64);
  if (signo === '+') { g.moveTo(64, 34); g.lineTo(64, 94); }
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  _texSigno[signo] = t;
  return t;
}

/** Resplandor (sprite) de un color: aditivo en el tema oscuro, sombra tenue en el claro. */
export function crearHalo(color, tam = 1, opacidad = 0.8) {
  const claro = tema.claro;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texturaHalo(), color: colorNum(color), transparent: true, opacity: claro ? opacidad * 0.22 : opacidad,
    blending: claro ? THREE.NormalBlending : THREE.AdditiveBlending, depthWrite: false,
  }));
  s.scale.setScalar(tam);
  return s;
}

/** Carga puntual visual: esfera brillante con signo y halo. */
export class CargaVisual extends THREE.Group {
  constructor(q, radio = 0.32) {
    super();
    this.radio = radio;
    this.geo = new THREE.SphereGeometry(radio, 40, 24);
    this.mat = new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.05, emissiveIntensity: 0.55 });
    this.esfera = new THREE.Mesh(this.geo, this.mat);
    this.add(this.esfera);
    this.halo = crearHalo(0xffffff, radio * 7, 0.55);
    this.add(this.halo);
    this.signo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texturaSigno('+'), depthTest: false, transparent: true }));
    this.signo.scale.setScalar(radio * 1.25);
    this.signo.renderOrder = 10;
    this.add(this.signo);
    this.fijarCarga(q);
  }
  fijarCarga(q) {
    this.q = q;
    const color = q >= 0 ? PALETA.pos : PALETA.neg;
    this.mat.color.set(color);
    this.mat.emissive.set(color);
    this.halo.material.color.set(color);
    this.signo.material.map = texturaSigno(q >= 0 ? '+' : '−');
    this.signo.material.needsUpdate = true;
    const s = 0.75 + 0.25 * Math.min(2, Math.sqrt(Math.abs(q)));
    this.esfera.scale.setScalar(s);
  }
  set seleccionada(v) {
    this.mat.emissiveIntensity = v ? 1.1 : 0.55;
    this.halo.material.opacity = (v ? 0.95 : 0.55) * (tema.claro ? 0.4 : 1);
  }
  dispose() { this.geo.dispose(); this.mat.dispose(); this.halo.material.dispose(); this.signo.material.dispose(); }
}

/** Flecha individual de longitud variable con punta de tamaño constante. */
export class Flecha extends THREE.Group {
  constructor(color = 0xffffff, grosor = 1) {
    super();
    color = colorNum(color);
    this.g = grosor;
    this.mat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.1, emissive: color, emissiveIntensity: 0.35 });
    this.geoAsta = new THREE.CylinderGeometry(0.035 * grosor, 0.035 * grosor, 1, 12);
    this.geoAsta.translate(0, 0.5, 0);
    this.geoPunta = new THREE.ConeGeometry(0.1 * grosor, 0.3 * grosor, 16);
    this.geoPunta.translate(0, 0.15 * grosor, 0);
    this.asta = new THREE.Mesh(this.geoAsta, this.mat);
    this.punta = new THREE.Mesh(this.geoPunta, this.mat);
    this.add(this.asta, this.punta);
  }
  fijar(origen, dir, largo) {
    if (origen) this.position.copy(origen);
    const m = Math.hypot(dir.x, dir.y, dir.z);
    if (!(m > 0) || !(largo > 1e-4)) { this.visible = false; return; }
    this.visible = true;
    this.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dir.x / m, dir.y / m, dir.z / m));
    const lp = Math.min(0.3 * this.g, largo * 0.45);
    this.asta.scale.set(1, Math.max(1e-4, largo - lp), 1);
    this.punta.position.y = largo - lp;
    this.punta.scale.setScalar(lp / (0.3 * this.g));
  }
  dispose() { this.mat.dispose(); this.geoAsta.dispose(); this.geoPunta.dispose(); }
}

/** Tubo a lo largo de una poligonal (para dibujar alambres y bobinas). */
export function crearTubo(puntos, radio, material, { cerrado = false, segmentos = null, radial = 10 } = {}) {
  const v = [];
  for (let i = 0; i < puntos.length; i += 3) v.push(new THREE.Vector3(puntos[i], puntos[i + 1], puntos[i + 2]));
  const curva = new THREE.CatmullRomCurve3(v, cerrado, 'centripetal');
  const geo = new THREE.TubeGeometry(curva, segmentos ?? Math.max(8, v.length * 2), radio, radial, cerrado);
  return new THREE.Mesh(geo, material);
}

export const materiales = {
  cobre: () => new THREE.MeshStandardMaterial({ color: PALETA.cobre, metalness: 0.85, roughness: 0.32 }),
  hierro: () => new THREE.MeshStandardMaterial({ color: 0x6b7686, metalness: 0.7, roughness: 0.5 }),
  vidrio: (color = 0x88aaff, op = 0.12) => new THREE.MeshPhysicalMaterial({
    color, transparent: true, opacity: op, roughness: 0.1, metalness: 0, depthWrite: false, side: THREE.DoubleSide,
  }),
  brillo: (color) => new THREE.MeshBasicMaterial({
    color: colorNum(color), transparent: true, opacity: 0.9, depthWrite: false,
    blending: tema.claro ? THREE.NormalBlending : THREE.AdditiveBlending,
  }),
};

/** Etiqueta HTML anclada a un punto 3D (se mantiene nítida a cualquier zoom). */
export function crearEtiqueta(texto, clase = '') {
  const div = document.createElement('div');
  div.className = `etiqueta3d ${clase}`;
  div.innerHTML = texto;
  const obj = new CSS2DObject(div);
  obj.center.set(0.5, 1.4);
  return obj;
}

/** Ejes coordenados con etiquetas (para escenas donde importa la orientación). */
export function crearEjes(largo = 3) {
  const g = new THREE.Group();
  const ejes = [
    [new THREE.Vector3(1, 0, 0), 0xf87171, 'x'],
    [new THREE.Vector3(0, 1, 0), 0x4ade80, 'y'],
    [new THREE.Vector3(0, 0, 1), 0x60a5fa, 'z'],
  ];
  for (const [d, c, t] of ejes) {
    const f = new Flecha(c, 0.6);
    f.fijar(new THREE.Vector3(), d, largo);
    g.add(f);
    const e = crearEtiqueta(t, 'eje');
    e.position.copy(d).multiplyScalar(largo + 0.25);
    g.add(e);
  }
  return g;
}
