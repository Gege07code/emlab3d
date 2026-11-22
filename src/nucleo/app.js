// Núcleo de la aplicación: render 3D, cámara, bucle de simulación y cambio de escenas.

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { materialesLinea } from '../visual/campos.js';
import { Panel } from './ui.js';
import { Interaccion } from './interaccion.js';
import { fmt } from './formato.js';

/** Relación ancho/alto del visor para la que están pensadas las vistas iniciales de las escenas. */
const ASPECTO_REFERENCIA = 0.95;

const VERT_REJILLA =`varying vec3 vPos; void main(){ vPos = (modelMatrix*vec4(position,1.0)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vPos,1.0);} `;
const FRAG_REJILLA = `
varying vec3 vPos; uniform float uPaso; uniform float uRadio; uniform vec3 uColor; uniform float uOpacidad;
float lin(vec2 c){ vec2 g = abs(fract(c-0.5)-0.5)/fwidth(c); return 1.0-min(min(g.x,g.y),1.0); }
void main(){
  float l1 = lin(vPos.xy/uPaso), l2 = lin(vPos.xy/(uPaso*5.0));
  float d = length(vPos.xy)/uRadio;
  float a = (l1*0.28 + l2*0.55) * (1.0 - smoothstep(0.35, 1.0, d));
  gl_FragColor = vec4(uColor, a*uOpacidad);
}`;

function spriteTexto(texto, color) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.font = '600 40px Inter, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(texto, 32, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false }));
}

export class App {
  constructor({ visor, lienzo, panel, hud, escenas }) {
    this.visor = visor;
    this.contenedor = lienzo;
    this.hudEl = hud;
    this.escenas = escenas;
    this.panel = new Panel(panel);
    this.pausado = false;
    this.velocidad = 1;
    this.instancia = null;
    this.definicion = null;

    // Render principal
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.autoClear = false;
    lienzo.appendChild(this.renderer.domElement);

    this.etiquetas = new CSS2DRenderer();
    this.etiquetas.domElement.className = 'capa-etiquetas';
    lienzo.appendChild(this.etiquetas.domElement);

    this.escena = new THREE.Scene();
    this.escena.background = new THREE.Color(0x070b12);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.escena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.escena.environmentIntensity = 0.55;

    this.camara = new THREE.PerspectiveCamera(42, 1, 0.01, 2000);
    this.camara.up.set(0, 0, 1);
    this.camara.position.set(9, -12, 8);
    this.controles = new OrbitControls(this.camara, this.renderer.domElement);
    this.controles.enableDamping = true;
    this.controles.dampingFactor = 0.08;
    this.controles.screenSpacePanning = true;

    this.escena.add(new THREE.HemisphereLight(0xcfe3ff, 0x141a24, 0.9));
    const sol = new THREE.DirectionalLight(0xffffff, 1.4);
    sol.position.set(6, -8, 12);
    this.escena.add(sol);
    const contra = new THREE.DirectionalLight(0x88aaff, 0.5);
    contra.position.set(-8, 6, -4);
    this.escena.add(contra);

    // Rejilla de referencia (plano z = 0) que se desvanece con la distancia
    this.rejilla = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({
        vertexShader: VERT_REJILLA, fragmentShader: FRAG_REJILLA, transparent: true, depthWrite: false,
        uniforms: { uPaso: { value: 1 }, uRadio: { value: 14 }, uColor: { value: new THREE.Color(0x5b6b80) }, uOpacidad: { value: 1 } },
        side: THREE.DoubleSide, extensions: { derivatives: true },
      }),
    );
    this.rejilla.renderOrder = -2;
    this.escena.add(this.rejilla);
    this.fijarRejilla({ paso: 1, radio: 14 });

    // Gizmo de ejes en la esquina
    this.escenaGizmo = new THREE.Scene();
    this.camGizmo = new THREE.PerspectiveCamera(40, 1, 0.1, 20);
    this.camGizmo.up.set(0, 0, 1);
    const colores = [['x', 0xf87171, [1, 0, 0]], ['y', 0x4ade80, [0, 1, 0]], ['z', 0x60a5fa, [0, 0, 1]]];
    for (const [t, c, d] of colores) {
      const dir = new THREE.Vector3(...d);
      const a = new THREE.ArrowHelper(dir, new THREE.Vector3(), 1, c, 0.28, 0.14);
      this.escenaGizmo.add(a);
      const s = spriteTexto(t, '#' + c.toString(16).padStart(6, '0'));
      s.position.copy(dir).multiplyScalar(1.38);
      s.scale.setScalar(0.5);
      this.escenaGizmo.add(s);
    }

    this.interaccion = new Interaccion(this);
    this.reloj = new THREE.Clock();
    this.t = 0;
    this.fps = 60;

    this.ro = new ResizeObserver(() => this.redimensionar());
    this.ro.observe(lienzo);
    this.redimensionar();
    this.construirHud();
    this.renderer.setAnimationLoop(() => this.cuadro());
    window.addEventListener('keydown', (e) => {
      if (e.target.closest('input, select, textarea')) return;
      if (e.code === 'Space') { e.preventDefault(); this.alternarPausa(); }
    });
  }

  fijarRejilla({ paso = 1, radio = 14, visible = true, z = 0 } = {}) {
    this.rejilla.visible = visible;
    this.rejilla.scale.set(radio * 2.2, radio * 2.2, 1);
    this.rejilla.position.z = z;
    this.rejilla.material.uniforms.uPaso.value = paso;
    this.rejilla.material.uniforms.uRadio.value = radio;
  }

  construirHud() {
    const h = this.hudEl;
    h.innerHTML = `
      <div class="hud-tit"><div class="hud-tema"></div><h1 class="hud-nombre"></h1></div>
      <div class="hud-barra" role="toolbar" aria-label="Controles de la simulación">
        <button class="hb" data-a="pausa" title="Pausa / continuar (barra espaciadora)" aria-label="Pausa"><svg viewBox="0 0 20 20"><path class="i-pausa" d="M6 4h3v12H6zM11 4h3v12h-3z"/><path class="i-play" d="M6 4l10 6-10 6z"/></svg></button>
        <button class="hb" data-a="reiniciar" title="Reiniciar escena" aria-label="Reiniciar"><svg viewBox="0 0 20 20"><path d="M4 10a6 6 0 1 0 2-4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M3 3v4h4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button class="hb" data-a="vista" title="Vista 2D desde arriba / 3D" aria-label="Cambiar vista"><span class="txt-vista">2D</span></button>
        <button class="hb" data-a="centrar" title="Volver a la vista inicial" aria-label="Centrar cámara"><svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="3" fill="currentColor"/><path d="M10 1v4M10 15v4M1 10h4M15 10h4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>
        <button class="hb" data-a="pantalla" title="Pantalla completa" aria-label="Pantalla completa"><svg viewBox="0 0 20 20"><path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>
      </div>
      <div class="hud-leyenda"></div>
      <div class="hud-tiempo"></div>
      <div class="hud-escala"><i></i><span></span></div>`;
    h.querySelector('.hud-barra').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const a = b.dataset.a;
      if (a === 'pausa') this.alternarPausa();
      if (a === 'reiniciar') this.recargar();
      if (a === 'vista') this.alternarVista();
      if (a === 'centrar') this.centrar();
      if (a === 'pantalla') {
        if (document.fullscreenElement) document.exitFullscreen?.();
        else this.visor.requestFullscreen?.().catch(() => {});
      }
    });
    this.hud = {
      leyenda: (items) => {
        h.querySelector('.hud-leyenda').innerHTML = items.map((i) =>
          `<span><i style="background:${i.color}${i.linea ? ';height:3px;border-radius:2px' : ''}"></i>${i.texto}</span>`).join('');
      },
      tiempo: (txt) => { const e = h.querySelector('.hud-tiempo'); if (e.textContent !== txt) e.textContent = txt; },
    };
  }

  alternarPausa(v) {
    this.pausado = v ?? !this.pausado;
    this.hudEl.querySelector('[data-a="pausa"]').classList.toggle('en-pausa', this.pausado);
  }

  alternarVista(forzar) {
    this.vista2D = forzar ?? !this.vista2D;
    this.hudEl.querySelector('.txt-vista').textContent = this.vista2D ? '3D' : '2D';
    const objetivo = this.controles.target;
    const d = this.camara.position.distanceTo(objetivo);
    if (this.vista2D) {
      this.camara.position.set(objetivo.x, objetivo.y - d * 0.0001, objetivo.z + d);
      this.controles.enableRotate = false;
    } else {
      this.controles.enableRotate = true;
      this.camara.position.copy(objetivo).add(new THREE.Vector3(0.45, -0.7, 0.55).normalize().multiplyScalar(d));
    }
  }

  /** Coloca la cámara (lo llaman las escenas al iniciar). */
  enfocar(pos, objetivo = [0, 0, 0]) {
    this.vistaInicial = { pos: [...pos], objetivo: [...objetivo] };
    this.centrar();
  }
  centrar() {
    if (!this.vistaInicial) return;
    this.vista2D = false;
    this.controles.enableRotate = true;
    this.hudEl.querySelector('.txt-vista').textContent = '2D';
    // Las vistas iniciales están pensadas para un visor casi cuadrado. En un visor más angosto
    // (celular en vertical) el campo de visión horizontal se reduce: la cámara se aleja en
    // proporción para que no se corten los extremos de la escena.
    const asp = this.camara.aspect || 1;
    const alejar = asp < ASPECTO_REFERENCIA ? Math.min(1.9, ASPECTO_REFERENCIA / asp) : 1;
    const [ox, oy, oz] = this.vistaInicial.objetivo;
    const [px, py, pz] = this.vistaInicial.pos;
    this.camara.position.set(ox + (px - ox) * alejar, oy + (py - oy) * alejar, oz + (pz - oz) * alejar);
    this.controles.target.set(ox, oy, oz);
    this.controles.update();
  }

  redimensionar() {
    const w = this.contenedor.clientWidth, h = this.contenedor.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.etiquetas.setSize(w, h);
    this.camara.aspect = w / h;
    this.camara.updateProjectionMatrix();
    for (const m of materialesLinea) m.resolution.set(w, h);
    this.ancho = w; this.alto = h;
  }

  /** Destruye la escena actual liberando la memoria de la GPU. */
  descargar() {
    if (this.instancia) { try { this.instancia.destruir?.(); } catch (e) { console.error(e); } }
    this.instancia = null;
    if (this.raiz) {
      this.raiz.traverse((o) => {
        if (o instanceof CSS2DObject) o.element.remove();
        if (o.dispose) { try { o.dispose(); } catch { /* */ } }
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
      });
      this.escena.remove(this.raiz);
    }
    this.interaccion.limpiar();
    this.panel.limpiar();
    this.hud.leyenda([]);
    this.hud.tiempo('');
  }

  cargar(id, opciones = {}) {
    const def = this.escenas.find((e) => e.id === id);
    if (!def) return;
    this.descargar();
    this.definicion = def;
    this.opciones = opciones;
    this.raiz = new THREE.Group();
    this.escena.add(this.raiz);
    this.fijarRejilla({ paso: 1, radio: 14 });
    this.unidadEscena = 'cm';
    this.factorEscala = 1;
    this.hudEl.querySelector('.hud-tema').textContent = def.tema;
    this.hudEl.querySelector('.hud-nombre').textContent = def.titulo;
    this.alternarPausa(false);
    this.t = 0;
    const ctx = {
      app: this, THREE, raiz: this.raiz, camara: this.camara, controles: this.controles,
      panel: this.panel, hud: this.hud, interaccion: this.interaccion,
      enfocar: (p, o) => this.enfocar(p, o),
      rejilla: (op) => this.fijarRejilla(op),
      /** nombre de la unidad de escena y su valor en metros, para la barra de escala */
      unidad: (nombre, metros = 0.01) => { this.unidadEscena = nombre; this.factorEscala = metros; },
    };
    try {
      this.instancia = def.crear(ctx, opciones) || {};
    } catch (e) {
      console.error(e);
      this.panel.seccion('Error').nota(`No se pudo cargar la escena: ${e.message}`);
    }
    this.reloj.getDelta();
  }

  recargar() { if (this.definicion) this.cargar(this.definicion.id, this.opciones); }

  actualizarEscala() {
    const el = this.hudEl.querySelector('.hud-escala');
    el.hidden = !this.factorEscala;
    if (!this.ancho || this.vistaInicial === undefined || !this.factorEscala) return;
    const d = this.camara.position.distanceTo(this.controles.target);
    const unidadesPorPx = (2 * d * Math.tan(THREE.MathUtils.degToRad(this.camara.fov / 2))) / this.alto;
    // trabajamos en metros para elegir una longitud "redonda"
    const m = unidadesPorPx * 90 * this.factorEscala;
    const mag = 10 ** Math.floor(Math.log10(m));
    const pasoM = [1, 2, 5, 10].map((f) => f * mag).reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a));
    const px = pasoM / this.factorEscala / unidadesPorPx;
    el.querySelector('i').style.width = `${px.toFixed(0)}px`;
    const txt = pasoM >= 1 ? `${fmt(pasoM, 2)} m` : pasoM >= 0.01 ? `${fmt(pasoM * 100, 2)} cm` : `${fmt(pasoM * 1000, 2)} mm`;
    el.querySelector('span').textContent = txt;
  }

  cuadro() {
    const dt = Math.min(this.reloj.getDelta(), 1 / 20);
    this.fps = this.fps * 0.95 + (dt > 0 ? 1 / dt : 60) * 0.05;
    if (this.instancia?.actualizar) {
      try { this.instancia.actualizar(this.pausado ? 0 : dt, this.pausado); } catch (e) { console.error(e); this.instancia.actualizar = null; }
    }
    this.controles.update();
    this.actualizarEscala();
    const r = this.renderer;
    r.setViewport(0, 0, this.ancho, this.alto);
    r.setScissorTest(false);
    r.clear();
    r.render(this.escena, this.camara);
    this.etiquetas.render(this.escena, this.camara);
    // gizmo de ejes (esquina inferior derecha)
    const g = 92;
    this.camGizmo.position.copy(this.camara.position).sub(this.controles.target).setLength(4.2);
    this.camGizmo.quaternion.copy(this.camara.quaternion);
    r.clearDepth();
    r.setScissorTest(true);
    r.setScissor(this.ancho - g - 8, 8, g, g);
    r.setViewport(this.ancho - g - 8, 8, g, g);
    r.render(this.escenaGizmo, this.camGizmo);
    r.setScissorTest(false);
  }
}
