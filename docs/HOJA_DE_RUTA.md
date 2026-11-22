# Hoja de ruta: de borrador v1 a versión final

**Fecha límite: martes 24/11/2026 (defensa).** Este documento analiza qué cubre el simulador del programa oficial y qué observaciones técnicas dejó el borrador. Las tareas concretas están en `../../02_Planificacion/Tareas_para_Code.md`.

## 1. Estado del borrador v1 (22/11/2026)

| Escena | Archivo | Ejercicios | Verificación independiente |
|---|---|---|---|
| Cargas y campo eléctrico | `electrostatica.js` | P1-1 | V por ∫E·dl (Simpson); trabajo P→B; conservación de energía (Verlet) |
| Ley de Gauss | `gauss.js` | P1-3, P1-4 | Coulomb directo con 8100 o 19 200 elementos dq |
| Precipitador electrostático | `precipitador.js` | P1-2 | V₀ por ∫E dr numérico |
| Campo de corrientes | `magnetostatica.js` | — | Biot–Savart frente a fórmulas de hilo, espira, solenoide y Helmholtz; fuerza entre hilos |
| Fuerza de Lorentz | `lorentz.js` | — | radio medido en la trayectoria frente a m v/(qB) |
| Circuitos magnéticos | `circuitos.js` | P2-1, P2-2, Parcial | método de nodos; trabajo virtual; toroide exacto frente a campo uniforme |
| Inducción de Faraday | `induccion.js` | P2-4 | balance de energía del imán; RK4 frente a la solución analítica RL; −NΔΦ/Δt |
| Energía y Poynting | `poynting.js` | P2-3 | ∮S·dA numérico frente a i²R |
| Ondas planas | `ondas.js` | P1-5 | promedio temporal numérico de S frente a la fórmula |
| TMS | `tms.js` | — | ∮E·dl frente a −dΦ/dt en un lazo sobre la corteza |

**Ejercicio que falta:** P2-5, la línea de transmisión de 500 kV.

## 2. Cobertura del programa oficial (ELT 220)

| Tema del programa | Cubierto | Falta |
|---|---|---|
| 1 · Introducción: Coulomb, campo, distribuciones continuas, líneas de flujo | Cargas puntuales, líneas, equipotenciales | Distribuciones continuas: anillo, línea finita, disco (ejemplo 2-5 del texto) |
| 2 · Ecuaciones de Maxwell: D, B, fuentes, potenciales | Gauss | Corriente de desplazamiento (capacitor cargándose) |
| 3 · Campos cuasiestáticos: dieléctricos, medios, corona, corrientes estacionarias | Corona, Biot–Savart | **Dieléctricos** (capacitor con dieléctrico, polarización); conductores con forma arbitraria (Laplace) |
| 4 · Materiales magnéticos: dia/para/ferro, histéresis, sensores, levitación | Circuitos magnéticos | **Ciclo de histéresis B–H**; sensor Hall; levitación magnética |
| 5 · Electrodinámica: inducción, Foucault, acoplamiento, energía, Poynting, líneas de transmisión | Inducción, RL, Poynting | **Líneas de transmisión (P2-5)**; corrientes de Foucault; inductancia mutua |
| 6 · Ondas: vacío, planas, superposición, plasma | Planas, superposición, medios con pérdidas | Reflexión y refracción (Ondas 2), guías de onda TE/TM (Ondas guiadas), plasma |
| 7 · Radiación: antenas, diagrama, potencia radiada | — | **Dipolo radiante y diagrama de radiación** |
| 8–9 · Bioelectromagnetismo y magnetoterapia | TMS | Magnetoterapia de baja frecuencia (PEMF) para comparar |

## 3. Prioridades

La lista operativa de tareas, con estados, orden y criterios de aceptación, está en **`../../02_Planificacion/Tareas_para_Code.md`**. Esta hoja solo resume el criterio:

- **P0 (para el martes):** puesta en marcha, datos del equipo y del P1-4, escena de línea de transmisión (P2-5), publicación con QR, modo presentación y grabación, rendimiento y celular.
- **P1 (superioridad clara):** dieléctricos, histéresis, reflexión y refracción, dipolo radiante, corrientes de Foucault, equipotenciales 3D y tutorial.
- **P2 (extras):** exportar datos, comparar configuraciones y accesibilidad.

## 4. Observaciones del borrador (para mejorar)

- **Precipitador:** la deriva usa la carga de saturación con el campo local, una aproximación. Se podría separar la zona de carga de la de colección.
- **TMS:** solo usa el campo primario −∂A/∂t, sin las cargas superficiales del tejido. El cerebro es una superficie con ruido, no un modelo anatómico.
- **Poynting:** las partículas de energía se ven como una nube; mejorarían como trazos radiales.
- **Imán y bobina:** las líneas del imán son fijas en su sistema de referencia, lo cual es correcto. Faltaría mostrar también las líneas del B inducido.
- **Gauss:** agregar el flujo numérico ∮E·dA sobre la superficie gaussiana.
- **Rendimiento con renderizado por software:** en navegador sin GPU baja a ~20 fps. Con GPU debería ir a 60 fps; hay que confirmarlo en la PC de George.
