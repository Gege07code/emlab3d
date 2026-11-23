// Página de inicio: de fondo, un dipolo eléctrico con sus líneas de campo y partículas que las
// recorren (el sentido de E), girando despacio. La portada (HTML) va encima, a la izquierda.
// Es el mismo cálculo que en las escenas (Coulomb + RK4), no una animación pregrabada.

import * as THREE from 'three';
import { campoE } from '../fisica/electrostatica.js';
import { trazarLinea, puntosFibonacci } from '../fisica/integradores.js';
import { LineasCampo, FlujoParticulas } from '../visual/campos.js';
import { CargaVisual } from '../visual/objetos.js';
import { escalaLog } from '../visual/colores.js';
import { rampaE } from './comun.js';

const CM = 0.01;

export default {
  id: 'inicio',
  grupo: null,
  corto: 'Inicio', subtitulo: '', titulo: 'Inicio', tema: '', resumen: '',
  crear(ctx) {
    const { raiz } = ctx;
    ctx.rejilla({ visible: false });
    ctx.unidad('', 0);
    // el dipolo queda a la derecha de la pantalla; el texto de la portada, a la izquierda
    ctx.enfocar([3, -27, 8], [-9, 0, 0.5]);

    const cargas = [{ x: -3.2 * CM, y: 0, z: 0, q: 4e-9 }, { x: 3.2 * CM, y: 0, z: 0, q: -4e-9 }];
    const grupo = new THREE.Group();
    raiz.add(grupo);
    for (const c of cargas) {
      const v = new CargaVisual(c.q / 1e-9, 0.42);
      v.position.set(c.x / CM, 0, 0);
      grupo.add(v);
    }
    // líneas de campo: salen de la carga positiva, en 3D (semillas de Fibonacci)
    const campo = (x, y, z, out) => campoE(cargas, x * CM, y * CM, z * CM, out);
    const lineas = [];
    for (const d of puntosFibonacci(26)) {
      const p0 = [cargas[0].x / CM + 0.45 * d[0], 0.45 * d[1], 0.45 * d[2]];
      const l = trazarLinea(campo, p0, 1, {
        paso: 0.06, maxPasos: 600, limite: 11,
        detener: (x, y, z) => Math.hypot(x - cargas[1].x / CM, y, z) < 0.4,
      });
      lineas.push(l);
    }
    const vis = new LineasCampo({ ancho: 1.6, puntas: false, opacidad: 0.75 });
    vis.fijar(lineas, (m) => rampaE(escalaLog(m, 2e2, 2e5)), { cada: 3 });
    const flujo = new FlujoParticulas(1400, { tam: 1.2, escala: 240 });
    flujo.fijarCaminos(lineas, { densidad: 0.9, colorFn: (t) => rampaE(0.5 + 0.5 * t), vmin: 2e2, vmax: 2e5 });
    grupo.add(vis, flujo);

    return {
      actualizar(dt) {
        const h = dt || 1 / 60;
        grupo.rotation.x += h * 0.12;          // giro lento alrededor del eje del dipolo
        flujo.actualizar(h, 2.4);
      },
    };
  },
};
