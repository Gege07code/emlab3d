// Núcleo de la aplicación: render 3D, cámara, bucle de simulación y cambio de escenas.

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { materialesLinea } from '../visual/campos.js';
import { Panel } from './ui.js';
import { Interaccion } from './interaccion.js';
import { fmt } from './formato.js';
import { HERR } from './iconos.js';
import { descargarTexto } from './grafica.js';
import { Regla } from './regla.js';
import { textoConFormulas } from './ui.js';

/** Suavizado de las animaciones de cámara (acelera y frena). */
const suave = (s) => (s < 0.5 ? 4 * s * s * s : 1 - (-2 * s + 2) ** 3 / 2);
import { tema } from './tema.js';
import { etiquetaEj } from '../escenas/ejercicios.js';

/** Vistas estándar: dirección desde el objetivo hacia la cámara (z hacia arriba). */
const VISTAS = {
  iso: [0.55, -0.72, 0.42],
  frente: [0, -1, 0.0001],
  arriba: [0, -0.0001, 1],
  lado: [1, 0, 0.0001],
};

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
  constructor({ visor, lienzo, panel, hud, herramientas, estado, escenas }) {
    this.visor = visor;
    this.contenedor = lienzo;
    this.hudEl = hud;
    this.herrEl = herramientas;
    this.estadoEl = estado;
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
    this.escena.background = new THREE.Color(tema.css('--visor') || '#f3f5f8');
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.escena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.escena.environmentIntensity = 0.55;

    this.camPersp = new THREE.PerspectiveCamera(42, 1, 0.01, 2000);
    this.camPersp.up.set(0, 0, 1);
    this.camPersp.position.set(9, -12, 8);
    // Cámara ortográfica (sin perspectiva): las distancias se leen a escala en cualquier parte de la vista.
    this.camOrto = new THREE.OrthographicCamera(-1, 1, 1, -1, -2000, 2000);
    this.camOrto.up.set(0, 0, 1);
    this.esOrto = false;
    this.altoOrto = 10;
    this.camara = this.camPersp;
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
        uniforms: { uPaso: { value: 1 }, uRadio: { value: 14 }, uColor: { value: new THREE.Color(tema.css('--rejilla') || '#8d99a8') }, uOpacidad: { value: 1 } },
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
    this.regla = new Regla(this);
    this.tween = null;        // animación de cámara en curso
    this.recorrido = null;    // recorrido automático de cámara (para grabar el video)
    this.guia = null;         // ejercicio guiado en curso
    // cualquier gesto del usuario sobre la vista detiene el recorrido automático
    this.renderer.domElement.addEventListener('pointerdown', () => { if (this.recorrido) this.alternarRecorrido(false); });
    this.renderer.domElement.addEventListener('wheel', () => { if (this.recorrido) this.alternarRecorrido(false); }, { passive: true });
    this.reloj = new THREE.Clock();
    this.t = 0;
    this.fps = 60;

    this.ro = new ResizeObserver(() => this.redimensionar());
    this.ro.observe(lienzo);
    this.redimensionar();
    this.construirHud();
    this.construirHerramientas();
    this.construirEstado();
    this.renderer.setAnimationLoop(() => this.cuadro());
    window.addEventListener('keydown', (e) => this.atajo(e));
    tema.alCambiar(() => this.aplicarTema());
  }

  /** Atajos de teclado (la lista completa está en Ayuda → Atajos). */
  atajo(e) {
    if (e.target.closest('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.body.classList.contains('en-portada') && e.code !== 'KeyT' && e.code !== 'F1') return;
    const acciones = {
      Space: () => this.alternarPausa(),
      KeyR: () => this.recargar(),
      KeyC: () => this.centrar(),
      KeyI: () => this.vista('iso'),
      KeyF: () => this.vista('frente'),
      KeyA: () => this.vista('arriba'),
      KeyL: () => this.vista('lado'),
      KeyT: () => tema.alternar(),
      KeyG: () => this.capturar(),
      KeyE: () => this.exportarCSV(),
      KeyO: () => this.alternarOrto(),
      KeyM: () => this.alternarRegla(),
      KeyP: () => this.alternarPresentacion(),
      KeyV: () => this.alternarRecorrido(),
      KeyN: () => (this.guia ? this.pasoGuia(1) : this.iniciarGuia()),
      KeyB: () => this.guia && this.pasoGuia(-1),
      Escape: () => {
        if (this.guia) this.cerrarGuia();
        else if (document.body.classList.contains('presentacion')) this.alternarPresentacion(false);
        else if (this.regla.activa) this.alternarRegla(false);
      },
    };
    const f = acciones[e.code];
    if (f) { e.preventDefault(); f(); }
  }

  /** Cambia los colores del visor y recarga la escena para que sus materiales tomen el tema nuevo. */
  aplicarTema() {
    this.escena.background = new THREE.Color(tema.css('--visor'));
    this.rejilla.material.uniforms.uColor.value.set(tema.css('--rejilla'));
    const b = this.herrEl.querySelector('[data-a="tema"]');
    if (b) { b.innerHTML = tema.claro ? HERR.luna : HERR.sol; b.title = tema.claro ? 'Tema oscuro (T)' : 'Tema claro (T)'; }
    if (this.definicion) this.recargar();
  }

  construirHerramientas() {
    const b = (a, icono, titulo, clase = 'solo-escena') => `<button class="hb ${clase}" data-a="${a}" title="${titulo}" aria-label="${titulo}">${icono}</button>`;
    const sep = '<span class="hb-sep solo-escena"></span>';
    this.herrEl.innerHTML = [
      b('pausa', HERR.pausa, 'Pausar / continuar (barra espaciadora)'),
      b('reiniciar', HERR.reiniciar, 'Reiniciar la escena (R)'),
      sep,
      b('iso', HERR.iso, 'Vista isométrica (I)'),
      b('frente', HERR.frente, 'Vista frontal, plano xz (F)'),
      b('arriba', HERR.arriba, 'Vista superior, plano xy (A)'),
      b('lado', HERR.lado, 'Vista lateral, plano yz (L)'),
      b('centrar', HERR.centrar, 'Vista inicial de la escena (C)'),
      b('orto', HERR.orto, 'Proyección ortográfica / perspectiva (O)'),
      b('recorrido', HERR.recorrido, 'Recorrido automático de cámara (V)'),
      sep,
      b('regla', HERR.regla, 'Regla: medir distancias en la vista (M)'),
      b('guia', HERR.guia, 'Ejercicio guiado paso a paso (N)'),
      b('presentacion', HERR.presentacion, 'Modo presentación (P)'),
      sep,
      b('captura', HERR.captura, 'Guardar imagen PNG de la vista (G)'),
      b('csv', HERR.csv, 'Exportar los datos de las gráficas a CSV (E)'),
      b('pantalla', HERR.pantalla, 'Vista 3D a pantalla completa'),
      `<span class="hb-sep solo-escena"></span>`,
      b('tema', tema.claro ? HERR.luna : HERR.sol, tema.claro ? 'Tema oscuro (T)' : 'Tema claro (T)', ''),
      '<div class="ruta"></div>',
    ].join('');
    this.herrEl.addEventListener('click', (e) => {
      const bt = e.target.closest('button[data-a]');
      if (!bt) return;
      const a = bt.dataset.a;
      if (a === 'pausa') this.alternarPausa();
      else if (a === 'reiniciar') this.recargar();
      else if (a === 'centrar') this.centrar();
      else if (a === 'captura') this.capturar();
      else if (a === 'csv') this.exportarCSV();
      else if (a === 'orto') this.alternarOrto();
      else if (a === 'regla') this.alternarRegla();
      else if (a === 'recorrido') this.alternarRecorrido();
      else if (a === 'presentacion') this.alternarPresentacion();
      else if (a === 'guia') { if (this.guia) this.cerrarGuia(); else this.iniciarGuia(); }
      else if (a === 'tema') tema.alternar();
      else if (a === 'pantalla') this.pantallaCompleta();
      else if (VISTAS[a]) this.vista(a);
    });
  }

  construirEstado() {
    this.estadoEl.innerHTML = `
      <span class="e-item e-corre"><i class="e-punto"></i><span>En ejecución</span></span>
      <span class="e-item e-escena"></span>
      <span class="e-item e-sonda"></span>
      <span class="e-item e-verif"></span>
      <span class="e-item der e-unid">Unidades SI</span>
      <span class="e-item der e-fps"></span>`;
    this.panel.alVerificar((r) => {
      const el = this.estadoEl.querySelector('.e-verif');
      el.className = `e-item e-verif ${r ? (r.ok ? 'ok' : 'aviso') : ''}`;
      el.textContent = r ? `Verificación numérica: error ${r.texto}` : '';
    });
  }

  pantallaCompleta() {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else this.visor.requestFullscreen?.().catch(() => {});
  }

  /** Mensaje breve sobre la vista 3D. */
  aviso(txt) {
    const el = this.hudEl.querySelector('.hud-aviso');
    el.textContent = txt;
    el.classList.add('visible');
    clearTimeout(this._tAviso);
    this._tAviso = setTimeout(() => el.classList.remove('visible'), 1800);
  }

  /** Guarda la vista 3D actual como PNG (sin las etiquetas HTML superpuestas). */
  capturar() {
    if (!this.definicion) return;
    this.cuadro();
    const url = this.renderer.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    const fecha = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    a.download = `emlab3d_${this.definicion.id}_${fecha}.png`;
    a.href = url;
    a.click();
    this.aviso('Imagen guardada');
  }

  // ── Herramientas interactivas ─────────────────────────

  alternarRegla(forzar) {
    const on = this.regla.alternar(forzar);
    this.herrEl.querySelector('[data-a="regla"]')?.classList.toggle('activo', on);
    this.aviso(on ? 'Regla: haz clic en dos puntos para medir la distancia' : 'Regla desactivada');
  }

  /** Modo presentación: solo la escena a pantalla completa, para la defensa y para grabar. */
  alternarPresentacion(forzar) {
    const on = document.body.classList.toggle('presentacion', forzar ?? !document.body.classList.contains('presentacion'));
    this.herrEl.querySelector('[data-a="presentacion"]')?.classList.toggle('activo', on);
    if (on) this.aviso('Modo presentación · Esc para salir · V recorrido de cámara');
    requestAnimationFrame(() => this.redimensionar());
  }

  /** Recorrido automático alrededor de la escena (giro lento con cambios suaves de altura y distancia). */
  alternarRecorrido(forzar) {
    const on = forzar ?? !this.recorrido;
    if (on) {
      const s = new THREE.Spherical().setFromVector3(this.camara.position.clone().sub(this.controles.target));
      this.recorrido = { t: 0, theta0: s.theta, phi0: Math.min(Math.max(s.phi, 0.5), 1.25), r0: s.radius };
      this.tween = null;
    } else this.recorrido = null;
    this.herrEl.querySelector('[data-a="recorrido"]')?.classList.toggle('activo', on);
    if (on) this.aviso('Recorrido de cámara · toca la vista para detenerlo');
  }

  /** Lleva la cámara suavemente a una posición y un objetivo (unidades de escena). */
  irA(pos, objetivo, duracion = 1.2) {
    this.recorrido = null;
    this.tween = {
      t: 0, dur: duracion,
      p0: this.camara.position.clone(), p1: new THREE.Vector3(...pos),
      o0: this.controles.target.clone(), o1: new THREE.Vector3(...objetivo),
    };
  }

  animarCamara(dt) {
    const tanF = Math.tan(THREE.MathUtils.degToRad(this.camPersp.fov / 2));
    if (this.tween) {
      const w = this.tween;
      w.t = Math.min(w.dur, w.t + dt);
      const s = suave(w.t / w.dur);
      this.camara.position.lerpVectors(w.p0, w.p1, s);
      this.controles.target.lerpVectors(w.o0, w.o1, s);
      if (this.esOrto) { this.altoOrto = this.camara.position.distanceTo(this.controles.target) * tanF; this.camOrto.zoom = 1; this.actualizarOrto(); }
      if (w.t >= w.dur) this.tween = null;
    } else if (this.recorrido) {
      const r = this.recorrido;
      r.t += dt;
      const sph = new THREE.Spherical(
        r.r0 * (1 + 0.07 * Math.sin((r.t * 2 * Math.PI) / 11)),
        r.phi0 + 0.16 * Math.sin((r.t * 2 * Math.PI) / 14),
        r.theta0 + (r.t * 2 * Math.PI) / 28,
      );
      this.camara.position.copy(this.controles.target).add(new THREE.Vector3().setFromSpherical(sph));
    }
  }

  // ── Ejercicio guiado paso a paso ──────────────────────

  /**
   * Las escenas pueden devolver `pasos: [{ titulo, texto, camara: [pos, objetivo], alEntrar() }]`.
   * Cada paso mueve la cámara, ajusta la escena y muestra la explicación sobre la vista.
   */
  iniciarGuia() {
    const pasos = this.instancia?.pasos;
    if (!pasos?.length) { this.aviso('Esta escena no tiene ejercicio guiado'); return; }
    this.guia = { pasos, i: -1 };
    this.hudEl.querySelector('.hud-guia').hidden = false;
    this.herrEl.querySelector('[data-a="guia"]')?.classList.add('activo');
    this.pasoGuia(1);
  }

  pasoGuia(delta) {
    const g = this.guia;
    if (!g) return;
    // un paso con tarea no deja avanzar hasta que la escena comprueba que se hizo
    const actual = g.pasos[g.i];
    if (delta > 0 && actual?.comprobar && !g.hecho) { this.aviso(`Primero: ${actual.tarea ?? 'haz lo que pide este paso'}`); return; }
    const i = Math.max(0, Math.min(g.pasos.length - 1, g.i + delta));
    if (i === g.i) return;
    g.i = i;
    const p = g.pasos[i];
    try { p.alEntrar?.(); } catch (e) { console.error(e); }
    if (p.camara) this.irA(p.camara[0], p.camara[1], p.duracion ?? 1.3);
    const el = this.hudEl.querySelector('.hud-guia');
    el.querySelector('.g-num').textContent = `${this.opciones?.ejercicio ? `${etiquetaEj(this.opciones.ejercicio)} · ` : ''}Paso ${i + 1} de ${g.pasos.length}`;
    // título y texto pueden ser funciones: así muestran los valores actuales de la escena
    el.querySelector('.g-tit').textContent = typeof p.titulo === 'function' ? p.titulo() : p.titulo;
    el.querySelector('.g-txt').innerHTML = textoConFormulas((typeof p.texto === 'function' ? p.texto() : p.texto) ?? '');
    el.querySelector('.g-prev').disabled = i === 0;
    el.querySelector('.g-sig').textContent = i === g.pasos.length - 1 ? 'Terminar' : 'Siguiente';
    el.querySelector('.g-barra i').style.width = `${((i + 1) / g.pasos.length) * 100}%`;
    g.hecho = !p.comprobar;
    this.mostrarTarea();
  }

  /** Muestra la tarea del paso actual: pendiente (☐) o hecha (✓); con la tarea pendiente no se avanza. */
  mostrarTarea() {
    const g = this.guia, el = this.hudEl.querySelector('.hud-guia');
    const p = g?.pasos[g.i], t = el.querySelector('.g-tarea');
    t.hidden = !p?.comprobar;
    if (!p?.comprobar) { el.querySelector('.g-sig').disabled = false; return; }
    t.classList.toggle('hecha', g.hecho);
    t.innerHTML = textoConFormulas(`${g.hecho ? '✓ ' : '☐ '}${g.hecho ? (p.logrado ?? 'Hecho.') : (p.tarea ?? '')}`);
    el.querySelector('.g-sig').disabled = !g.hecho;
  }

  /** Revisa (pocas veces por segundo) si ya se cumplió la tarea del paso actual. */
  revisarTarea(dt) {
    const g = this.guia;
    const p = g?.pasos[g.i];
    if (!p?.comprobar || g.hecho) return;
    g.tRevisar = (g.tRevisar ?? 0) + dt;
    if (g.tRevisar < 0.25) return;
    g.tRevisar = 0;
    let ok = false;
    try { ok = !!p.comprobar(); } catch (e) { console.error(e); }
    if (ok) { g.hecho = true; this.mostrarTarea(); }
  }

  cerrarGuia() {
    if (!this.guia) return;
    try { this.instancia?.alCerrarGuia?.(); } catch (e) { console.error(e); }
    this.guia = null;
    this.hudEl.querySelector('.hud-guia').hidden = true;
    this.herrEl.querySelector('[data-a="guia"]')?.classList.remove('activo');
  }

  /** Alterna entre proyección en perspectiva y ortográfica conservando el encuadre. */
  alternarOrto(forzar) {
    const orto = forzar ?? !this.esOrto;
    if (orto === this.esOrto) return;
    const t = this.controles.target;
    const tanF = Math.tan(THREE.MathUtils.degToRad(this.camPersp.fov / 2));
    if (orto) {
      this.altoOrto = this.camPersp.position.distanceTo(t) * tanF;
      this.camOrto.position.copy(this.camPersp.position);
      this.camOrto.quaternion.copy(this.camPersp.quaternion);
      this.camOrto.zoom = 1;
      this.camara = this.camOrto;
      this.actualizarOrto();
    } else {
      const d = this.altoOrto / this.camOrto.zoom / tanF;
      const dir = this.camOrto.position.clone().sub(t).normalize();
      this.camPersp.position.copy(t).addScaledVector(dir, d);
      this.camara = this.camPersp;
    }
    this.esOrto = orto;
    this.controles.object = this.camara;
    this.controles.update();
    const b = this.herrEl.querySelector('[data-a="orto"]');
    if (b) b.classList.toggle('activo', orto);
    this.aviso(orto ? 'Proyección ortográfica' : 'Proyección en perspectiva');
  }

  actualizarOrto() {
    const asp = (this.ancho || 1) / (this.alto || 1), h = this.altoOrto;
    Object.assign(this.camOrto, { left: -h * asp, right: h * asp, top: h, bottom: -h });
    this.camOrto.updateProjectionMatrix();
  }

  /**
   * Descarga en un CSV los datos de todas las gráficas de la escena (separador «;» y coma
   * decimal, como espera Excel en español).
   */
  exportarCSV() {
    if (!this.definicion) return;
    const graficas = this.panel.graficas.filter((g) => g.series.size);
    if (!graficas.length) { this.aviso('Esta escena no tiene gráficas'); return; }
    const partes = [`EMLab 3D;${this.definicion.titulo}${this.opciones?.ejercicio ? ` (${etiquetaEj(this.opciones.ejercicio)})` : ''}`,
      `Exportado;${new Date().toLocaleString('es-BO')}`, ''];
    for (const g of graficas) partes.push(g.csv(), '');
    descargarTexto(partes.join('\r\n'), `emlab3d_${this.definicion.id}_datos.csv`, 'text/csv');
    this.aviso(`${graficas.length} gráfica${graficas.length > 1 ? 's' : ''} exportada${graficas.length > 1 ? 's' : ''} a CSV`);
  }

  /** Coloca la cámara en una vista estándar, a la misma distancia del objetivo. */
  vista(nombre) {
    const d = this.camara.position.distanceTo(this.controles.target);
    const dir = new THREE.Vector3(...VISTAS[nombre]).normalize();
    this.camara.position.copy(this.controles.target).addScaledVector(dir, d);
    this.controles.update();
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
      <div class="hud-leyenda"></div>
      <div class="hud-tiempo"></div>
      <div class="hud-escala"><i></i><span></span></div>
      <div class="hud-bc" hidden><div class="bc-tit"></div><div class="bc-cuerpo"><canvas width="14" height="180"></canvas><div class="bc-marcas"></div></div></div>
      <div class="hud-aviso" role="status"></div>
      <div class="hud-titulo"><span class="ht-tema"></span><b class="ht-nombre"></b></div>
      <button class="hud-salir" title="Salir del modo presentación (Esc)">Salir de la presentación</button>
      <div class="hud-guia" hidden>
        <div class="g-barra"><i></i></div>
        <div class="g-cab"><span class="g-num"></span><button class="g-cerrar" title="Cerrar el ejercicio guiado (Esc)" aria-label="Cerrar">×</button></div>
        <div class="g-tit"></div>
        <div class="g-txt"></div>
        <div class="g-tarea" hidden></div>
        <div class="g-nav"><button class="boton g-prev">Anterior</button><button class="boton prim g-sig">Siguiente</button></div>
      </div>`;
    h.querySelector('.hud-salir').addEventListener('click', () => this.alternarPresentacion(false));
    h.querySelector('.g-cerrar').addEventListener('click', () => this.cerrarGuia());
    h.querySelector('.g-prev').addEventListener('click', () => this.pasoGuia(-1));
    h.querySelector('.g-sig').addEventListener('click', () => {
      if (this.guia && this.guia.i === this.guia.pasos.length - 1) this.cerrarGuia(); else this.pasoGuia(1);
    });
    this.hud = {
      /**
       * Barra de colores de un mapa. op: { titulo, mapa(t) → [r,g,b] con t ∈ [0,1] de abajo arriba,
       * marcas: [{ t, texto }] } (ver nucleo/barracolor.js). null la oculta.
       */
      barraColor: (op) => {
        const bc = h.querySelector('.hud-bc');
        bc.hidden = !op;
        if (!op) return;
        bc.querySelector('.bc-tit').innerHTML = op.titulo;
        const cv = bc.querySelector('canvas'), g = cv.getContext('2d');
        for (let y = 0; y < cv.height; y++) {
          const c = op.mapa(1 - y / (cv.height - 1));
          g.fillStyle = `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)})`;
          g.fillRect(0, y, cv.width, 1);
        }
        bc.querySelector('.bc-marcas').innerHTML = op.marcas
          .map((m) => `<span style="bottom:${(m.t * 100).toFixed(2)}%">${m.texto}</span>`).join('');
      },
      /** Lectura de la sonda en la barra de estado (texto) o null para quitarla. */
      sonda: (txt) => {
        const e = this.estadoEl.querySelector('.e-sonda');
        if (e && e.textContent !== (txt ?? '')) e.textContent = txt ?? '';
      },
      leyenda: (items) => {
        h.querySelector('.hud-leyenda').innerHTML = items.map((i) =>
          `<span><i style="background:${tema.color(i.color)}${i.linea ? ';height:3px' : ''}"></i>${i.texto}</span>`).join('');
      },
      tiempo: (txt) => { const e = h.querySelector('.hud-tiempo'); if (e.textContent !== txt) e.textContent = txt; },
    };
  }

  alternarPausa(v) {
    this.pausado = v ?? !this.pausado;
    const b = this.herrEl.querySelector('[data-a="pausa"]');
    if (b) { b.innerHTML = this.pausado ? HERR.play : HERR.pausa; b.classList.toggle('activo', this.pausado); }
    const e = this.estadoEl.querySelector('.e-corre');
    if (e) {
      e.querySelector('.e-punto').classList.toggle('pausa', this.pausado);
      e.querySelector('span').textContent = this.pausado ? 'En pausa' : 'En ejecución';
    }
  }

  /** Coloca la cámara (lo llaman las escenas al iniciar). */
  enfocar(pos, objetivo = [0, 0, 0]) {
    this.vistaInicial = { pos: [...pos], objetivo: [...objetivo] };
    this.centrar();
  }
  centrar() {
    if (!this.vistaInicial) return;
    this.controles.enableRotate = true;
    // Las vistas iniciales están pensadas para un visor casi cuadrado. En un visor más angosto
    // (celular en vertical) el campo de visión horizontal se reduce: la cámara se aleja en
    // proporción para que no se corten los extremos de la escena.
    const asp = this.camPersp.aspect || 1;
    const alejar = asp < ASPECTO_REFERENCIA ? Math.min(1.9, ASPECTO_REFERENCIA / asp) : 1;
    const [ox, oy, oz] = this.vistaInicial.objetivo;
    const [px, py, pz] = this.vistaInicial.pos;
    this.camara.position.set(ox + (px - ox) * alejar, oy + (py - oy) * alejar, oz + (pz - oz) * alejar);
    this.controles.target.set(ox, oy, oz);
    if (this.esOrto) {
      this.altoOrto = this.camara.position.distanceTo(this.controles.target) * Math.tan(THREE.MathUtils.degToRad(this.camPersp.fov / 2));
      this.camOrto.zoom = 1;
      this.actualizarOrto();
    }
    this.controles.update();
  }

  redimensionar() {
    const w = this.contenedor.clientWidth, h = this.contenedor.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.etiquetas.setSize(w, h);
    this.camPersp.aspect = w / h;
    this.camPersp.updateProjectionMatrix();
    for (const m of materialesLinea) m.resolution.set(w, h);
    this.ancho = w; this.alto = h;
    this.actualizarOrto();
  }

  /** Destruye la escena actual liberando la memoria de la GPU. */
  descargar() {
    this.cerrarGuia();
    this.regla.limpiar();
    this.recorrido = null;
    this.tween = null;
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
    this.hud.barraColor(null);
    this.hud.sonda(null);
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
    this.panel.titulo(def.tema, def.titulo);
    this.alCargar?.(def, opciones);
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
    this.panel.organizar();
    this.hudEl.querySelector('.ht-tema').textContent = def.tema ?? '';
    this.hudEl.querySelector('.ht-nombre').textContent = `${def.titulo}${opciones.ejercicio ? ` · ${etiquetaEj(opciones.ejercicio)}` : ''}`;
    // ejercicio guiado: botón en la barra y en el recuadro del enunciado
    const hayGuia = !!this.instancia?.pasos?.length;
    const bg = this.herrEl.querySelector('[data-a="guia"]');
    if (bg) bg.hidden = !hayGuia;
    const enun = this.panel.hojas.parametros.querySelector('.enunciado');
    if (enun && hayGuia) {
      const bt = document.createElement('button');
      bt.className = 'boton prim enun-guia';
      bt.innerHTML = `${HERR.guia}Resolver paso a paso en 3D`;
      bt.addEventListener('click', () => this.iniciarGuia());
      enun.appendChild(bt);
    }
    if (opciones.guia && hayGuia) setTimeout(() => this.iniciarGuia(), 600);
    this.reloj.getDelta();
  }

  recargar() { if (this.definicion) this.cargar(this.definicion.id, this.opciones); }

  actualizarEscala() {
    const el = this.hudEl.querySelector('.hud-escala');
    el.hidden = !this.factorEscala;
    if (!this.ancho || this.vistaInicial === undefined || !this.factorEscala) return;
    const d = this.camara.position.distanceTo(this.controles.target);
    const unidadesPorPx = this.esOrto
      ? (2 * this.altoOrto) / this.camOrto.zoom / this.alto
      : (2 * d * Math.tan(THREE.MathUtils.degToRad(this.camPersp.fov / 2))) / this.alto;
    // trabajamos en metros para elegir una longitud "redonda"
    const m = unidadesPorPx * 90 * this.factorEscala;
    const mag = 10 ** Math.floor(Math.log10(m));
    const pasoM = [1, 2, 5, 10].map((f) => f * mag).reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a));
    const px = pasoM / this.factorEscala / unidadesPorPx;
    el.querySelector('i').style.width = `${px.toFixed(0)}px`;
    const txt = pasoM >= 1000 ? `${fmt(pasoM / 1000, 2)} km` : pasoM >= 1 ? `${fmt(pasoM, 2)} m` : pasoM >= 0.01 ? `${fmt(pasoM * 100, 2)} cm` : `${fmt(pasoM * 1000, 2)} mm`;
    el.querySelector('span').textContent = txt;
  }

  cuadro() {
    const dt = Math.min(this.reloj.getDelta(), 1 / 20);
    if (this.guia) this.revisarTarea(dt || 1 / 60);
    this.fps = this.fps * 0.95 + (dt > 0 ? 1 / dt : 60) * 0.05;
    if (this.instancia?.actualizar) {
      try { this.instancia.actualizar(this.pausado ? 0 : dt, this.pausado); } catch (e) { console.error(e); this.instancia.actualizar = null; }
    }
    this.animarCamara(dt);
    this.controles.update();
    this.actualizarEscala();
    if ((this._nCuadro = (this._nCuadro ?? 0) + 1) % 30 === 0) {
      const f = this.estadoEl.querySelector('.e-fps');
      if (f) f.textContent = `${Math.round(this.fps)} fps`;
    }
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
