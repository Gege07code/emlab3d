// Escena · Partículas cargadas en campos E y B (fuerza de Lorentz, integrador de Boris).
// Ciclotrón (hélice), selector de velocidades, espectrómetro de masas, deriva E×B y botella magnética.

import * as THREE from 'three';
import { crearConductor, unirConductores, campoB, puntosEspira } from '../fisica/magnetostatica.js';
import { QE, ME, MP } from '../fisica/constantes.js';
import { pasoBoris, trazarLinea } from '../fisica/integradores.js';
import { CampoFlechas, Estela, LineasCampo } from '../visual/campos.js';
import { Flecha, crearHalo, crearTubo, materiales, crearEtiqueta } from '../visual/objetos.js';
import { escalaLog } from '../visual/colores.js';
import { rampaB } from './comun.js';
import { tex, texSI, fmt, fmtSI } from '../nucleo/formato.js';

const CM = 0.01;
const UMA = 1.66053906660e-27;
const PARTICULAS = {
  electron: { texto: 'Electrón', q: -QE, m: ME, color: 0x60a5fa },
  proton: { texto: 'Protón', q: QE, m: MP, color: 0xff4d5e },
  alfa: { texto: 'Partícula alfa', q: 2 * QE, m: 4.001506 * UMA, color: 0xfbbf24 },
};
const MODOS = {
  ciclotron: 'Campo B uniforme (hélice)',
  selector: 'Selector de velocidades (E ⟂ B)',
  espectrometro: 'Espectrómetro de masas',
  deriva: 'Deriva E × B',
  botella: 'Botella magnética',
};

export default {
  id: 'lorentz',
  grupo: 'magneto',
  corto: 'Fuerza de Lorentz',
  subtitulo: 'partículas en E y B',
  titulo: 'Partículas cargadas en campos eléctricos y magnéticos',
  tema: 'Tema 3 · Fuerza de Lorentz: F = q(E + v × B)',
  resumen: 'Hélices en un campo uniforme, selector de velocidades, espectrómetro de masas con isótopos, deriva E × B y una botella magnética como los cinturones de Van Allen.',

  crear(ctx, op = {}) {
    const { raiz, panel, hud } = ctx;
    ctx.unidad('cm', 0.01);
    ctx.rejilla({ paso: 1, radio: 16, z: -8 });
    const c = { modo: op.modo ?? 'ciclotron', part: 'proton', B: 0.01, v: 3e4, ang: 70, E: 300, iso: 'C' };
    const est = { p: null, t: 0, xs: [], ys: [] };

    // ── Objetos ──
    const flechasB = new CampoFlechas(500, { color: 0x38bdf8, grosor: 0.45 });
    const flechasE = new CampoFlechas(300, { color: 0xff7a45, grosor: 0.6 });
    const estela = new Estela(3000, 0xffffff);
    const estela2 = new Estela(3000, 0xffffff);
    const bola = new THREE.Group(), bola2 = new THREE.Group();
    const esf = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 16), new THREE.MeshStandardMaterial({ emissiveIntensity: 1 }));
    const esf2 = esf.clone(); esf2.material = esf.material.clone();
    const halo = crearHalo(0xffffff, 1.8, 0.8), halo2 = crearHalo(0xffffff, 1.8, 0.8);
    bola.add(esf, halo); bola2.add(esf2, halo2);
    const flechaV = new Flecha(0xffffff, 0.9);
    const flechaF = new Flecha(0xfde68a, 0.9);
    const extras = new THREE.Group();
    const lineasB = new LineasCampo({ ancho: 1.5, puntas: true, opacidad: 0.7 });
    raiz.add(flechasB.malla, flechasE.malla, estela, estela2, bola, bola2, flechaV, flechaF, extras, lineasB);
    let botella = null;

    // ── Panel ──
    const sM = panel.seccion('Experimento');
    sM.selector({ etiqueta: 'Configuración', desplegable: true, opciones: Object.entries(MODOS).map(([valor, texto]) => ({ valor, texto })), valor: c.modo, alCambiar: (v) => { c.modo = v; ajustarV(); preparar(); } });
    const sPart = sM.selector({ etiqueta: 'Partícula', opciones: Object.entries(PARTICULAS).map(([valor, p]) => ({ valor, texto: p.texto })), valor: c.part, alCambiar: (v) => { c.part = v; ajustarV(); reiniciar(); } });
    const sIso = sM.selector({ etiqueta: 'Iones (carga +e)', opciones: [{ valor: 'C', texto: '¹²C⁺ y ¹⁴C⁺' }, { valor: 'U', texto: '²³⁵U⁺ y ²³⁸U⁺' }], valor: c.iso, alCambiar: (v) => { c.iso = v; preparar(); } });
    const sB = sM.deslizador({ etiqueta: 'Campo magnético B', min: 1e-4, max: 1, valor: c.B, log: true, unidad: 'T', si: true, alCambiar: (v) => { c.B = v; preparar(false); } });
    const sV = sM.deslizador({ etiqueta: 'Rapidez inicial v', min: 1e2, max: 1e7, valor: c.v, log: true, unidad: 'm/s', si: true, alCambiar: (v) => { c.v = v; reiniciar(); } });
    const sAng = sM.deslizador({ etiqueta: 'Ángulo entre v y B', min: 5, max: 90, paso: 1, valor: c.ang, unidad: '°', alCambiar: (v) => { c.ang = v; reiniciar(); } });
    const sE = sM.deslizador({ etiqueta: 'Campo eléctrico E', min: 1, max: 1e5, valor: c.E, log: true, unidad: 'V/m', si: true, alCambiar: (v) => { c.E = v; preparar(false); } });
    const btn = sM.botones([{ texto: 'Lanzar de nuevo', tipo: 'prim', alHacerClic: () => reiniciar() }, { texto: 'v = E/B', alHacerClic: () => sV.fijar(c.E / c.B) }]);
    const lec = sM.lecturas([
      { id: 'r', etiqueta: 'Radio medido (simulación)', unidad: 'm' }, { id: 'rt', etiqueta: 'Radio teórico m v⊥/|q|B', unidad: 'm' },
      { id: 'T', etiqueta: 'Período 2πm/|q|B', unidad: 's' }, { id: 'paso', etiqueta: 'Paso de la hélice', unidad: 'm' },
      { id: 'vd', etiqueta: 'Velocidad de deriva E/B', unidad: 'm/s' }, { id: 'K', etiqueta: 'Energía cinética', unidad: 'eV' },
    ]);
    const cuaderno = panel.seccion('Cálculo (cuaderno)').cuaderno();

    const P = () => PARTICULAS[c.part];
    /** Ajusta la rapidez para que el radio de giro sea ≈ 3 cm con el campo actual. */
    function ajustarV() {
      if (c.modo !== 'ciclotron') return;
      const pp = P();
      const v = (0.03 * Math.abs(pp.q) * c.B) / (pp.m * Math.sin(THREE.MathUtils.degToRad(c.ang)));
      c.v = Math.min(1e7, Math.max(1e2, v));
      sV.fijar(c.v, false);
    }
    const iones = () => (c.iso === 'C' ? [{ m: 12 * UMA, t: '¹²C⁺' }, { m: 14.003242 * UMA, t: '¹⁴C⁺' }] : [{ m: 235.0439 * UMA, t: '²³⁵U⁺' }, { m: 238.0508 * UMA, t: '²³⁸U⁺' }]);

    function campos(x, y, z, E, B) {
      E[0] = E[1] = E[2] = 0; B[0] = B[1] = B[2] = 0;
      if (c.modo === 'ciclotron') B[2] = c.B;
      else if (c.modo === 'selector') { if (x > -0.06 && x < 0.06) { B[2] = c.B; E[1] = c.E; } }
      else if (c.modo === 'espectrometro') {
        if (x < -0.04 && Math.abs(y) < 0.03) { B[2] = c.B; E[1] = c.E; }  // selector entre las placas
        else if (x >= -0.04) B[2] = -c.B;                                  // cámara de deflexión
      }
      else if (c.modo === 'deriva') { B[2] = c.B; E[1] = c.E; }
      else if (c.modo === 'botella' && botella) campoB(botella, x, y, z, B);
    }

    function preparar(ajustar = true) {
      const m = c.modo;
      if (ajustar) {
        const fija = (ctrl, k, v) => { c[k] = v; ctrl.fijar(v, false); };
        if (m === 'espectrometro') { fija(sB, 'B', c.iso === 'C' ? 0.1 : 0.5); fija(sE, 'E', c.iso === 'C' ? 2000 : 5000); }
        else if (m === 'botella') { fija(sB, 'B', 0.01); fija(sV, 'v', 1e4); }
        else if (m === 'selector' || m === 'deriva') { fija(sB, 'B', 0.01); fija(sE, 'E', 300); if (m === 'selector') fija(sV, 'v', 3e4); }
      }
      sPart.el.hidden = m === 'espectrometro';
      sIso.el.hidden = m !== 'espectrometro';
      sAng.el.hidden = !(m === 'ciclotron' || m === 'botella');
      sV.el.hidden = m === 'espectrometro' || m === 'deriva';
      lec.mostrar('r', m === 'ciclotron');
      sE.el.hidden = !(m === 'selector' || m === 'espectrometro' || m === 'deriva');
      btn[1].hidden = !(m === 'selector' || m === 'espectrometro');
      for (const o of [...extras.children]) { o.geometry?.dispose(); extras.remove(o); }
      lineasB.visible = m === 'botella';
      botella = null;
      // flechas de los campos
      const pb = [], vb = [], pe = [], ve = [];
      const Et = [0, 0, 0], Bt = [0, 0, 0];
      if (m === 'botella') {
        const R = 0.05, d = 0.1, I = 4000 * (c.B / 0.01);
        botella = unirConductores([crearConductor(puntosEspira(R, -d, 72), I, true), crearConductor(puntosEspira(R, d, 72), I, true)]);
        const mat = materiales.cobre();
        for (const z of [-d, d]) { const p = Array.from(puntosEspira(R / CM, z / CM, 72)); extras.add(crearTubo([...p, p[0], p[1], p[2]], 0.35, mat, { segmentos: 200 })); }
        const lista = [];
        const campo = (x, y, z, o) => campoB(botella, x * CM, y * CM, z * CM, o);
        for (const r0 of [0.5, 1.5, 2.6, 3.6]) for (const a of [0, Math.PI]) {
          const p0 = [r0 * Math.cos(a), r0 * Math.sin(a), 0];
          const opT = { paso: 0.12, maxPasos: 600, limite: 16 };
          const i1 = trazarLinea(campo, p0, 1, opT), i2 = trazarLinea(campo, p0, -1, opT);
          const inv = []; for (let i = i2.puntos.length / 3 - 1; i >= 0; i--) inv.push(i2.puntos[i * 3], i2.puntos[i * 3 + 1], i2.puntos[i * 3 + 2]);
          lista.push({ puntos: inv.concat(i1.puntos.slice(3)), magnitudes: i2.magnitudes.slice().reverse().concat(i1.magnitudes) });
        }
        lineasB.fijar(lista, (mg) => rampaB(escalaLog(mg, c.B / 20, c.B * 3)), { cada: 3 });
      } else {
        for (let x = -12; x <= 12; x += 3) for (let y = -12; y <= 12; y += 3) for (const z of [-5, 5]) {
          campos(x * CM, y * CM, z * CM, Et, Bt);
          if (Bt[2]) { pb.push(x, y, z); vb.push(0, 0, Bt[2]); }
          if (Et[1] && z < 0) { pe.push(x + 1.2, y, 0); ve.push(0, Et[1], 0); }
        }
      }
      flechasB.actualizar(pb, vb, { longitud: 1.6, vmax: 1, vmin: 1e-9, modo: 'fija' });
      flechasE.actualizar(pe, ve, { longitud: 1.6, vmax: 1, vmin: 1e-9, modo: 'fija' });
      if (m === 'selector' || m === 'espectrometro') {
        const placa = new THREE.Mesh(new THREE.BoxGeometry(12, 0.25, 7), new THREE.MeshStandardMaterial({ color: 0x9aa6b8, metalness: 0.8, roughness: 0.3, transparent: true, opacity: 0.5 }));
        const placa2 = placa.clone();
        if (m === 'selector') { placa.position.set(0, -6, 0); placa2.position.set(0, 6, 0); }
        else { placa.position.set(-10, -3, 0); placa2.position.set(-10, 3, 0); placa.scale.x = placa2.scale.x = 0.6; }
        const e1 = crearEtiqueta('−', 'neg'), e2 = crearEtiqueta('+', 'pos');
        e1.position.copy(placa.position).add(new THREE.Vector3(0, 0, 4)); e2.position.copy(placa2.position).add(new THREE.Vector3(0, 0, 4));
        extras.add(placa, placa2, e1, e2);
        if (m === 'espectrometro') {
          const det = new THREE.Mesh(new THREE.BoxGeometry(0.3, 24, 7), new THREE.MeshStandardMaterial({ color: 0x5eead4, transparent: true, opacity: 0.25 }));
          det.position.set(-6.5, 12, 0); extras.add(det);
          const ed = crearEtiqueta('placa detectora', 'tenue'); ed.position.set(-6.5, 12, 4.5); extras.add(ed);
        }
      }
      ctx.enfocar(m === 'espectrometro' ? [2, -30, 26] : m === 'botella' ? [16, -20, 10] : [14, -22, 14], m === 'espectrometro' ? [0, 6, 0] : [0, 0, 0]);
      reiniciar();
    }

    function reiniciar() {
      const v = c.v, a = THREE.MathUtils.degToRad(c.ang);
      est.t = 0; est.xs = []; est.ys = []; est.vueltas = 0;
      estela.limpiar(); estela2.limpiar();
      const m = c.modo;
      if (m === 'espectrometro') {
        const io = iones();
        const vsel = c.E / c.B;
        est.p = { x: [-0.16, 0, 0], v: [vsel, 0, 0], q: QE, m: io[0].m };
        est.p2 = { x: [-0.16, 0, 0], v: [vsel, 0, 0], q: QE, m: io[1].m };
        esf.material.color.set(0xff4d5e); esf.material.emissive.set(0xff4d5e); halo.material.color.set(0xff4d5e);
        esf2.material.color.set(0xfbbf24); esf2.material.emissive.set(0xfbbf24); halo2.material.color.set(0xfbbf24);
        estela.rgb = [1, 0.3, 0.37]; estela2.rgb = [0.98, 0.75, 0.14];
        bola2.visible = estela2.visible = true;
      } else {
        const pp = P();
        let x0 = [0, 0, 0], v0 = [v * Math.sin(a), 0, v * Math.cos(a)];
        if (m === 'selector') { x0 = [-0.14, 0, 0]; v0 = [v, 0, 0]; }
        if (m === 'deriva') { x0 = [-0.1, 0, 0]; v0 = [0, 0, 0]; }
        if (m === 'ciclotron') { const r = (pp.m * v * Math.sin(a)) / (Math.abs(pp.q) * c.B); x0 = [0, -Math.sign(pp.q) * r, -0.07]; }
        if (m === 'botella') { x0 = [0.012, 0, 0]; v0 = [0, v * Math.sin(a), v * Math.cos(a)]; }
        est.p = { x: x0, v: v0, q: pp.q, m: pp.m };
        est.p2 = null;
        esf.material.color.set(pp.color); esf.material.emissive.set(pp.color); halo.material.color.set(pp.color);
        const col = new THREE.Color(pp.color); estela.rgb = [col.r, col.g, col.b];
        bola2.visible = estela2.visible = false;
      }
    }

    const Et = [0, 0, 0], Bt = [0, 0, 0];
    function avanzar(p, h) {
      campos(p.x[0], p.x[1], p.x[2], Et, Bt);
      pasoBoris(p, p.q / p.m, Et, Bt, h);
    }

    preparar();

    return {
      actualizar(dt) {
        const p = est.p;
        if (!p) return;
        const Bref = c.modo === 'botella' ? c.B * 0.6 : c.B;
        const T = (2 * Math.PI * p.m) / (Math.abs(p.q) * Bref);
        // ritmo visual: ≈ 0,6 vueltas por segundo; 60 subpasos por vuelta como mínimo
        const hVis = dt * 0.6 * T;
        const nsub = Math.max(1, Math.ceil((hVis / T) * 120));
        const h = hVis / nsub;
        const fuera = (q) => Math.abs(q.x[0]) > 0.2 || Math.abs(q.x[1]) > 0.3 || Math.abs(q.x[2]) > 0.25;
        if (dt > 0) {
          for (let k = 0; k < nsub; k++) {
            if (!fuera(p)) avanzar(p, h);
            if (est.p2 && !fuera(est.p2)) avanzar(est.p2, h);
            // detener en la placa detectora del espectrómetro
            if (c.modo === 'espectrometro') for (const q of [p, est.p2]) if (q.x[0] < -0.065 && q.v[0] < 0 && q.x[1] > 0.02) q.v = [0, 0, 0];
          }
          est.t += hVis;
          est.xs.push(p.x[0]); est.ys.push(p.x[1]);
          if (est.xs.length > 2000) { est.xs.shift(); est.ys.shift(); }
        }
        bola.position.set(p.x[0] / CM, p.x[1] / CM, p.x[2] / CM);
        if (dt > 0) estela.agregar(bola.position.x, bola.position.y, bola.position.z);
        if (est.p2) { bola2.position.set(est.p2.x[0] / CM, est.p2.x[1] / CM, est.p2.x[2] / CM); if (dt > 0) estela2.agregar(bola2.position.x, bola2.position.y, bola2.position.z); }
        const vmag = Math.hypot(...p.v);
        flechaV.fijar(bola.position, new THREE.Vector3(...p.v), vmag > 0 ? 2.2 : 0);
        campos(p.x[0], p.x[1], p.x[2], Et, Bt);
        const F = [p.q * (Et[0] + p.v[1] * Bt[2] - p.v[2] * Bt[1]), p.q * (Et[1] + p.v[2] * Bt[0] - p.v[0] * Bt[2]), p.q * (Et[2] + p.v[0] * Bt[1] - p.v[1] * Bt[0])];
        flechaF.fijar(bola.position, new THREE.Vector3(...F), Math.hypot(...F) > 0 ? 1.8 : 0);
        hud.tiempo(`t = ${fmtSI(est.t, 's', 3)}   ·   cámara lenta`);

        // mediciones
        const vperp = Math.hypot(p.v[0], p.v[1]), vpar = p.v[2];
        const rt = (p.m * vperp) / (Math.abs(p.q) * Bref);
        let rMed = NaN;
        if (est.xs.length > 50) {
          const xs = est.xs.slice(-400), ys = est.ys.slice(-400);
          rMed = (Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys)) / 4;
        }
        lec.fijar('r', c.modo === 'ciclotron' ? rMed : NaN); lec.fijar('rt', rt);
        lec.fijar('T', (2 * Math.PI * p.m) / (Math.abs(p.q) * Bref)); lec.fijar('paso', Math.abs(vpar) * T);
        lec.fijar('vd', c.E / c.B); lec.fijar('K', (0.5 * p.m * vmag * vmag) / QE);
        const bl = [{
          titulo: 'Fuerza de Lorentz',
          formula: '\\vec F=q\\left(\\vec E+\\vec v\\times\\vec B\\right)',
          texto: 'Se integra con el método de Boris, que conserva exactamente la energía en un campo magnético puro: la órbita no se abre ni se cierra artificialmente.',
        }];
        if (c.modo === 'ciclotron') {
          bl.push({
            titulo: 'Movimiento helicoidal',
            datos: [`m=${tex(p.m, 4)}\\,\\mathrm{kg}`, `|q|=${tex(Math.abs(p.q), 4)}\\,\\mathrm{C}`, `B=${tex(c.B, 3)}\\,\\mathrm{T}`, `v_\\perp=${tex(vperp, 3)}\\,\\mathrm{m/s}`],
            formula: 'r=\\frac{m\\,v_\\perp}{|q|B},\\qquad T=\\frac{2\\pi m}{|q|B},\\qquad p=v_\\parallel T',
            reemplazo: `r=\\frac{(${tex(p.m, 4)})(${tex(vperp, 3)})}{(${tex(Math.abs(p.q), 4)})(${tex(c.B, 3)})}`,
            resultado: `r=${texSI(rt, 'm', 4)}\\qquad T=${texSI(T, 's', 4)}`,
            verif: isFinite(rMed) ? { etiqueta: 'Verificación: radio medido en la trayectoria simulada', sim: rMed, teo: rt, unidad: 'm', tolerancia: 1 } : undefined,
          });
        } else if (c.modo === 'selector') {
          const desv = p.x[1];
          bl.push({
            titulo: 'Selector de velocidades',
            formula: 'qE=qvB\\;\\Rightarrow\\;v=\\frac{E}{B}',
            reemplazo: `v_{sel}=\\frac{${tex(c.E, 3)}}{${tex(c.B, 3)}}`,
            resultado: `v_{sel}=${texSI(c.E / c.B, 'm/s', 4)}\\;\\;(v=${texSI(c.v, 'm/s', 3)})`,
            texto: Math.abs(c.v - c.E / c.B) / (c.E / c.B) < 0.01 ? 'La partícula atraviesa <b>sin desviarse</b>: la fuerza eléctrica y la magnética se cancelan.' : `La partícula se desvía (${fmtSI(desv, 'm')} en y): solo pasa recta la que tiene $v=E/B$.`,
          });
        } else if (c.modo === 'espectrometro') {
          const io = iones();
          const vsel = c.E / c.B;
          const r1 = (io[0].m * vsel) / (QE * c.B), r2 = (io[1].m * vsel) / (QE * c.B);
          bl.push({
            titulo: 'Espectrómetro de masas',
            formula: 'r=\\frac{m\\,v}{qB},\\qquad v=\\frac{E}{B}\\;\\Rightarrow\\;r=\\frac{mE}{qB^2}',
            reemplazo: `\\Delta d=2(r_2-r_1)=\\frac{2E}{qB^2}(m_2-m_1)`,
            resultado: `r_1=${texSI(r1, 'm', 4)}\\;\\;r_2=${texSI(r2, 'm', 4)}\\;\\;\\Delta d=${texSI(2 * (r2 - r1), 'm', 3)}`,
            texto: `${io[0].t} (rojo) y ${io[1].t} (amarillo) salen del selector con la misma velocidad, pero el más pesado describe un semicírculo más grande. Así se separaron los isótopos de uranio y se data con carbono 14.`,
          });
        } else if (c.modo === 'deriva') {
          bl.push({
            titulo: 'Deriva E × B',
            formula: '\\vec v_d=\\frac{\\vec E\\times\\vec B}{B^2},\\qquad |v_d|=\\frac{E}{B}',
            resultado: `v_d=${texSI(c.E / c.B, 'm/s', 4)}`,
            texto: 'La partícula parte del reposo y describe una cicloide; en promedio avanza perpendicular a E y a B, sin importar su carga ni su masa.',
          });
        } else {
          bl.push({
            titulo: 'Botella magnética',
            formula: '\\mu=\\frac{m v_\\perp^2}{2B}=\\text{constante}\\;\\Rightarrow\\;\\text{rebota donde } B \\text{ crece}',
            texto: 'Al acercarse a una bobina el campo aumenta, $v_\\perp$ crece y $v_\\parallel$ disminuye hasta invertirse: la partícula queda atrapada. Es el mecanismo de los cinturones de Van Allen. Con ángulos pequeños escapa por el «cono de pérdida».',
          });
        }
        cuaderno.mostrar(bl);
      },
    };
  },
};
