// Portada: un dipolo eléctrico real (campo calculado con Coulomb) girando lentamente detrás del título.

import { campoE } from '../fisica/electrostatica.js';
import { trazarLinea, puntosFibonacci } from '../fisica/integradores.js';
import { LineasCampo, FlujoParticulas } from '../visual/campos.js';
import { CargaVisual } from '../visual/objetos.js';
import { escalaLog } from '../visual/colores.js';
import { rampaE } from './comun.js';

export default {
  id: 'inicio',
  grupo: null,
  corto: 'Inicio', subtitulo: '', titulo: 'Inicio', tema: '', resumen: '',
  crear(ctx) {
    const { raiz, controles } = ctx;
    ctx.rejilla({ paso: 1, radio: 12 });
    const ancho = ctx.app.ancho || 1000;
    // desplazar el objetivo para que el dipolo quede a la derecha del texto
    const desp = ancho > 780 ? -4.6 : 0;
    ctx.enfocar([desp + 6, -15, 7.5], [desp, 0, 1]);
    controles.autoRotate = true;
    controles.autoRotateSpeed = 0.55;

    const cargas = [{ x: -0.03, y: 0, z: 0.01, q: 6e-9 }, { x: 0.03, y: 0, z: 0.01, q: -6e-9 }];
    const a = new CargaVisual(1, 0.34); a.position.set(-3, 0, 1);
    const b = new CargaVisual(-1, 0.34); b.position.set(3, 0, 1);
    raiz.add(a, b);

    const campo = (x, y, z, o) => campoE(cargas, x * 0.01, y * 0.01, z * 0.01, o);
    const lista = puntosFibonacci(30).map((d) => trazarLinea(campo, [-3 + d[0] * 0.4, d[1] * 0.4, 1 + d[2] * 0.4], 1, {
      paso: 0.08, maxPasos: 900, limite: 14, detener: (x, y, z) => (x - 3) ** 2 + y * y + (z - 1) ** 2 < 0.15,
    }));
    const lineas = new LineasCampo({ ancho: 1.8, puntas: false, opacidad: 0.8 });
    lineas.fijar(lista, (m) => rampaE(0.15 + 0.85 * escalaLog(m, 3e2, 3e5)));
    const flujo = new FlujoParticulas(1400, { tam: 1.2, escala: 260 });
    flujo.fijarCaminos(lista, { densidad: 1.6, colorFn: (t) => rampaE(0.5 + 0.5 * t), vmin: 3e2, vmax: 3e5 });
    raiz.add(lineas, flujo);

    return {
      actualizar(dt) { flujo.actualizar(dt, 3); },
      destruir() { controles.autoRotate = false; },
    };
  },
};
