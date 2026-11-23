// FDTD 2D (TMz) en la GPU: las MISMAS ecuaciones que fisica/fdtd2d.js, escritas como shaders de
// fragmento WebGL2. Cada celda de la rejilla es un píxel de una textura de punto flotante RGBA:
//   campo: R = Ezx, G = Ezy, B = Hx, A = Hy        material: R = εr, G = σ, B = conductor (0/1)
// Un paso de tiempo son dos pasadas («ping-pong» entre dos texturas): primero H, después E (con las
// fuentes). Una tercera pasada acumula la intensidad promedio ⟨Ez²⟩ (media móvil exponencial).
// La PML se calcula en el shader con el mismo perfil cúbico que la versión en CPU (σ en i y en i + ½).

import * as THREE from 'three';

const VERT = /* glsl */`
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const COMUN = /* glsl */`
precision highp float;
precision highp int;
uniform sampler2D uCampo;
uniform int uNx, uNy;
uniform float uS, uCapa, uSigmaMax;
out vec4 salida;
float sigmaPML(float x, float n) {
  float d = max(max(uCapa - x, x - (n - 1.0 - uCapa)), 0.0);
  return d > 0.0 ? uSigmaMax * pow(d / uCapa, 3.0) : 0.0;
}
vec4 campo(ivec2 p) { return texelFetch(uCampo, p, 0); }
`;

const FRAG_H = /* glsl */`${COMUN}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 c = campo(p);
  float hx = c.b, hy = c.a;
  if (p.x < uNx - 1 && p.y < uNy - 1) {
    float ez = c.r + c.g;
    vec4 cu = campo(p + ivec2(0, 1)), cr = campo(p + ivec2(1, 0));
    float dy = sigmaPML(float(p.y) + 0.5, float(uNy)) * uS * 0.5, dx = sigmaPML(float(p.x) + 0.5, float(uNx)) * uS * 0.5;
    hx = (1.0 - dy) / (1.0 + dy) * hx - uS / (1.0 + dy) * (cu.r + cu.g - ez);
    hy = (1.0 - dx) / (1.0 + dx) * hy + uS / (1.0 + dx) * (cr.r + cr.g - ez);
  }
  salida = vec4(c.r, c.g, hx, hy);
}`;

const FRAG_E = /* glsl */`${COMUN}
uniform sampler2D uMaterial;
uniform vec4 uFuentes[32];      // (i, j, valor, soloX)
uniform int uNumFuentes;
uniform vec4 uLineas[2];        // (i, j0, j1, valor): líneas de fuentes (onda plana en ±x)
uniform int uNumLineas;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 c = campo(p);
  if (p.x == 0 || p.y == 0 || p.x == uNx - 1 || p.y == uNy - 1) { salida = vec4(0.0, 0.0, c.b, c.a); return; }
  vec4 m = texelFetch(uMaterial, p, 0);
  float ezx = 0.0, ezy = 0.0;
  if (m.b < 0.5) {
    float e = m.r;
    float gx = (m.g + sigmaPML(float(p.x), float(uNx))) * uS / (2.0 * e);
    float gy = (m.g + sigmaPML(float(p.y), float(uNy))) * uS / (2.0 * e);
    float hyIzq = campo(p - ivec2(1, 0)).a, hxAbajo = campo(p - ivec2(0, 1)).b;
    ezx = (1.0 - gx) / (1.0 + gx) * c.r + (uS / e) / (1.0 + gx) * (c.a - hyIzq);
    ezy = (1.0 - gy) / (1.0 + gy) * c.g - (uS / e) / (1.0 + gy) * (c.b - hxAbajo);
    for (int k = 0; k < 32; k++) {
      if (k >= uNumFuentes) break;
      vec4 f = uFuentes[k];
      if (int(f.x) == p.x && int(f.y) == p.y) { float v = f.z * uS; ezx += (f.w > 0.5 ? 1.0 : 0.5) * v; ezy += (f.w > 0.5 ? 0.0 : 0.5) * v; }
    }
    for (int k = 0; k < 2; k++) {
      if (k >= uNumLineas) break;
      vec4 l = uLineas[k];
      if (int(l.x) == p.x && p.y >= int(l.y) && p.y <= int(l.z)) ezx += l.w * uS;
    }
  }
  salida = vec4(ezx, ezy, c.b, c.a);
}`;

const FRAG_I = /* glsl */`${COMUN}
uniform sampler2D uIntensidad;
uniform float uAlfa;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 c = campo(p);
  float ez = c.r + c.g;
  float i0 = texelFetch(uIntensidad, p, 0).r;
  salida = vec4(i0 + uAlfa * (ez * ez - i0), 0.0, 0.0, 1.0);
}`;

/** ¿El navegador puede renderizar en texturas de punto flotante (WebGL2 + EXT_color_buffer_float)? */
export function gpuDisponible(renderer) {
  return renderer.capabilities.isWebGL2 && !!renderer.extensions.get('EXT_color_buffer_float');
}

export class FDTDGPU {
  constructor(renderer, { nx = 256, ny = 256, S = 0.5, pml = 20 } = {}) {
    Object.assign(this, { renderer, nx, ny, S, pml, t: 0, pasos: 0 });
    const op = { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, stencilBuffer: false };
    this.rt = [new THREE.WebGLRenderTarget(nx, ny, op), new THREE.WebGLRenderTarget(nx, ny, op)];
    this.ri = [new THREE.WebGLRenderTarget(nx, ny, op), new THREE.WebGLRenderTarget(nx, ny, op)];
    this.actual = 0; this.actualI = 0;
    this.datosMaterial = new Float32Array(nx * ny * 4);
    for (let k = 0; k < nx * ny; k++) this.datosMaterial[k * 4] = 1;
    this.texMaterial = new THREE.DataTexture(this.datosMaterial, nx, ny, THREE.RGBAFormat, THREE.FloatType);
    this.texMaterial.needsUpdate = true;
    const comunes = { uCampo: { value: null }, uNx: { value: nx }, uNy: { value: ny }, uS: { value: S }, uCapa: { value: pml }, uSigmaMax: { value: 3.2 } };
    const mat = (frag, extra = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: frag, uniforms: { ...THREE.UniformsUtils.clone(comunes), ...extra } });
    this.matH = mat(FRAG_H);
    this.matE = mat(FRAG_E, {
      uMaterial: { value: this.texMaterial },
      uFuentes: { value: Array.from({ length: 32 }, () => new THREE.Vector4()) }, uNumFuentes: { value: 0 },
      uLineas: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uNumLineas: { value: 0 },
    });
    this.matI = mat(FRAG_I, { uIntensidad: { value: null }, uAlfa: { value: 0.01 } });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.escena = new THREE.Scene(); this.escena.add(this.quad);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.fuentes = [];
    this.limpiarCampos();
  }

  get texCampo() { return this.rt[this.actual].texture; }
  get texIntensidad() { return this.ri[this.actualI].texture; }

  pasada(material, destino) {
    this.quad.material = material;
    const previo = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(destino);
    this.renderer.render(this.escena, this.cam);
    this.renderer.setRenderTarget(previo);
  }

  limpiarCampos() {
    const previo = this.renderer.getRenderTarget(), color = new THREE.Color(), a = this.renderer.getClearAlpha();
    this.renderer.getClearColor(color);
    this.renderer.setClearColor(0x000000, 0);
    for (const rt of [...this.rt, ...this.ri]) { this.renderer.setRenderTarget(rt); this.renderer.clear(true, false, false); }
    this.renderer.setRenderTarget(previo);
    this.renderer.setClearColor(color, a);
    this.t = 0; this.pasos = 0;
  }

  /** Copia los materiales de un arreglo (εr, σ, conductor) a la textura. */
  fijarMateriales(epsr, sigma, pec) {
    const d = this.datosMaterial;
    for (let k = 0; k < this.nx * this.ny; k++) { d[k * 4] = epsr[k]; d[k * 4 + 1] = sigma[k]; d[k * 4 + 2] = pec[k]; }
    this.texMaterial.needsUpdate = true;
  }

  paso(valorFuente) {
    // H
    this.matH.uniforms.uCampo.value = this.rt[this.actual].texture;
    this.pasada(this.matH, this.rt[1 - this.actual]);
    this.actual = 1 - this.actual;
    // E y fuentes (evaluadas en el instante t + S, como en la versión en CPU)
    this.t += this.S; this.pasos++;
    const u = this.matE.uniforms;
    let nf = 0, nl = 0;
    for (const f of this.fuentes) {
      const v = valorFuente(f, this.t);
      if (f.linea) { if (nl < 2) u.uLineas.value[nl++].set(f.linea[0], f.linea[1], f.linea[2], v); continue; }
      for (const [i, j] of f.celdas) if (nf < 32) u.uFuentes.value[nf++].set(i, j, v, f.soloX ? 1 : 0);
    }
    u.uNumFuentes.value = nf; u.uNumLineas.value = nl;
    u.uCampo.value = this.rt[this.actual].texture;
    this.pasada(this.matE, this.rt[1 - this.actual]);
    this.actual = 1 - this.actual;
    // intensidad promedio
    this.matI.uniforms.uCampo.value = this.rt[this.actual].texture;
    this.matI.uniforms.uIntensidad.value = this.ri[this.actualI].texture;
    this.pasada(this.matI, this.ri[1 - this.actualI]);
    this.actualI = 1 - this.actualI;
  }

  /** Lee Ez (= Ezx + Ezy) de la GPU (para verificar contra la CPU). */
  leerEz() {
    const buf = new Float32Array(this.nx * this.ny * 4);
    this.renderer.readRenderTargetPixels(this.rt[this.actual], 0, 0, this.nx, this.ny, buf);
    const ez = new Float32Array(this.nx * this.ny);
    for (let k = 0; k < ez.length; k++) ez[k] = buf[k * 4] + buf[k * 4 + 1];
    return ez;
  }

  leerIntensidad() {
    const buf = new Float32Array(this.nx * this.ny * 4);
    this.renderer.readRenderTargetPixels(this.ri[this.actualI], 0, 0, this.nx, this.ny, buf);
    const I = new Float32Array(this.nx * this.ny);
    for (let k = 0; k < I.length; k++) I[k] = buf[k * 4];
    return I;
  }

  dispose() {
    for (const rt of [...this.rt, ...this.ri]) rt.dispose();
    this.texMaterial.dispose(); this.matH.dispose(); this.matE.dispose(); this.matI.dispose(); this.quad.geometry.dispose();
  }
}
