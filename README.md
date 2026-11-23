# EMLab 3D · Laboratorio virtual de electromagnetismo

Simulador 3D interactivo de electromagnetismo, hecho como proyecto final de **ELT 220 Electromagnetismo** (Universidad San Francisco Xavier de Chuquisaca, gestión 2/2026).

Cada escena resuelve en tiempo real las leyes del curso (Coulomb, Gauss, Biot–Savart, Lorentz, Faraday, Poynting y las ondas planas). Además compara su resultado numérico con la solución analítica y con los ejercicios de las prácticas resueltos en el cuaderno.

**Página pública:** `https://gege07code.github.io/emlab3d/` (ver `docs/PUBLICACION.md`).

## Integrantes

- Chungara Yucra Jorge Luis
- Martínez Fernández Luis David
- Salgueiro Rocabado Marcelo Agustín
- Inca Tolaba Rodrigo Nelson

Docente: Ing. Alberto Flores Burgos.

## Escenas

| Escena | Tema del programa | Ejercicios |
|---|---|---|
| **Laboratorio libre · campos E y B** | 1–3 · El usuario arma su experimento: cargas y distribuciones, corrientes e imanes, sondas, brújulas, voltímetro, plano de corte, equipotenciales 3D y leyes vivas de Gauss y Ampère | — |
| **Laboratorio de ondas · FDTD 2D** | 6–7 · Maxwell en el tiempo (Yee) en la GPU: interferencia, difracción, refracción, guías, reflectores y antenas | — |
| Cargas y campo eléctrico | 1–3 · Coulomb, campo, potencial | P1-1 |
| Ley de Gauss | 2 · Distribuciones continuas | P1-3, P1-4 |
| Precipitador electrostático | 3 · Efecto corona | P1-2 |
| Campo de corrientes | 3 · Biot–Savart, Ampère | — |
| Fuerza de Lorentz | 3 · Partículas en E y B | — |
| Circuitos magnéticos | 4 · Materiales y circuitos magnéticos | P2-1, P2-2, 2.º parcial |
| Inducción de Faraday | 5 · Inducción, circuito RL | P2-4 |
| Energía y Poynting | 5 · Teorema de Poynting | P2-3 |
| Línea de transmisión | 5 · Líneas de transmisión (ondas en la línea, Ferranti, telegrafista) | P2-5 |
| Ondas planas | 6 · Ondas, superposición, medios con pérdidas | P1-5 |
| Estimulación magnética (TMS) | 8–9 · Bioelectromagnetismo y magnetoterapia | — |

## Uso

- **En línea:** abre el link de la página pública.
- **Sin internet:** abre `dist/index.html` con doble clic; es un solo archivo que lo contiene todo.

## Desarrollo

Requiere Node.js 18 o superior.

```bash
npm install
npm run dev      # servidor de desarrollo con recarga automática
npm run prueba   # pruebas numéricas del motor físico
npm run build    # genera dist/index.html
```

La arquitectura, las reglas de calidad y el estilo están en **`CLAUDE.md`**. Lo que falta está en **`docs/HOJA_DE_RUTA.md`** y los valores de referencia en **`docs/VERIFICACION.md`**.

## Tecnología

Three.js (WebGL) para el 3D, KaTeX para las fórmulas y Vite para compilar en un único HTML. El motor físico (`src/fisica/`) está escrito en JavaScript puro, en unidades SI y sin dependencias.
