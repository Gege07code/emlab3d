# Verificación: valores que el simulador debe reproducir

Fuente: dossier del proyecto (prácticas 1 y 2 y segundo parcial, resueltos en el cuaderno). `npm run prueba` comprueba automáticamente las filas marcadas con ✔.

| Ejercicio | Entradas | Resultado esperado | Prueba automática |
|---|---|---|---|
| P1-1 Coulomb, potencial y trabajo | q en el origen, q₀ = 1 nC | W = q₀(V_A − V_B) igual a q₀∫E·dl | ✔ `fisica.test.mjs` |
| P1-2 Precipitador | R_p = 1 m, R_c = 2,5 mm, E_c = 3×10⁶ V/m | V₀ = E_c R_c ln(R_p/R_c) = **44,9 kV** | en la escena (Simpson) |
| P1-3 Esfera ρ₀(1 − r²/R²) | ρ₀, R | Q = 8πρ₀R³/15; E y V por regiones; E(R) = 2ρ₀R/(15ε₀) | ✔ Coulomb directo |
| P1-4 Cilindro ρ = r/a | a [m⁴/C], R, h, V(0) = 0 | Q = 2πhr³/(3a); E máximo en r = R, igual a R²/(3aε₀); V(R) = −R³/(9aε₀) | ✔ superposición de hilos y `fisica.test.mjs` |
| P1-5 Dos ondas | E₁₀, E₂₀, φ, sentido | I = (E₁₀² + E₂₀² + 2E₁₀E₂₀ cos φ)/(2μ₀c); en sentidos opuestos I = (E₁₀² − E₂₀²)/(2μ₀c) | en la escena (promedio temporal) |
| P2-1 Núcleo de 3 columnas | N = 375, i = 2 A, μr = 1300, prof. 15 cm, l_g = 0,5 mm, +5 % | Φ₁ = **11,37 mWb**, Φ₂ = **7,42 mWb**, Φ₃ = **3,95 mWb**; B₁ = 0,842 T, B₂ = 0,330 T, B₃ = 0,293 T | ✔ `circuitos.test.mjs` |
| P2-2 Electroimán | m = 1360 kg, S = 0,0108 m², a = 17 cm, l₁ = 32 cm, l₂ = 22 cm, h = 9 mm, N = 220, μ1r = 1200, μ2r = 1030 | B = **1,246 T**, NI = **19 029 A·v**, I = **86,5 A** | ✔ `circuitos.test.mjs` |
| P2-3 Resistor | a, L, σ, I_ef | ⟨P⟩ = I_ef² L/(σπa²); ∮S·dA = i²R | en la escena |
| P2-4 Espira RL | a, R, L, B₀, τ | I(t) = πa²B₀/(Rτ − L)·(e^{−t/τ} − e^{−Rt/L}); con R = 0, I → πa²B₀/L | en la escena (RK4) |
| P2-5 Línea de transmisión | L = 0,97 mH/km, C = 0,0115 µF/km, 60 Hz, 300 km | γ = j·1,259×10⁻³ rad/km, Z_C = **290,4 Ω**, v = **2,994×10⁵ km/s**, λ = **4990 km**, βℓ = 0,378 rad = 21,6° | ✔ `lineas.test.mjs` (más escalera de secciones π y pulso del telegrafista) |
| Parcial · Toroide | a, b, μ | ℛ = 4(a + b)/(μ(b − a)²) | ✔ `circuitos.test.mjs` |

## Supuestos del cuaderno (conservarlos)

- P1-2: rigidez dieléctrica del aire E_c ≈ 3×10⁶ V/m.
- P2-1: longitudes medias entre centros de columnas y yugos; el sentido de los flujos no cambia los valores.
- P2-2: «1,36 T de peso» se lee como 1,36 toneladas; g = 9,81 m/s²; entrehierros con μ ≈ μ₀; la barra tiene la misma sección.
- Parcial: sección circular de diámetro b − a. Con sección rectangular de altura h: ℛ = π(a + b)/(μh(b − a)).

## Pruebas del motor (además de los ejercicios)

Hilo, espira, solenoide y Helmholtz frente a sus fórmulas; ∮A·dl frente a ∫B·dA; integrador de Boris (radio de giro y conservación de |v|). Todas tienen errores menores a 0,1 %.

## Laboratorio libre (fase A1a)

| Qué | Método independiente | Resultado | Prueba automática |
|---|---|---|---|
| E y V de un segmento finito (fórmula cerrada) | Suma de 40 000 cargas puntuales; hilo de 1 km frente a 2kλ/ρ | error < 10⁻⁷ % | ✔ `laboratorio.test.mjs` |
| E y V de un anillo (integrales elípticas por AGM) | Suma de 40 000 cargas; fórmula del eje kQz/(R² + z²)^{3/2} | error < 10⁻¹² % | ✔ `laboratorio.test.mjs` |
| Ley de Gauss viva (esfera y cubo) | Flujo por cuadratura de Gauss–Legendre **adaptativa** (refina sola cerca de donde una línea o un anillo cruzan la superficie) frente a Q_enc/ε₀ con Q_enc calculada por geometría (arco exacto del anillo, recorte de segmentos) | sin cruces: error < 10⁻¹⁰ %; con líneas o anillos que cruzan la superficie: < 0,003 % (caso de la revisión, G2: 1×10⁻⁵ %). Si una fuente toca la superficie sin cruzarla (tangente o carga sobre ella), el cuaderno lo avisa y no compara | ✔ `laboratorio.test.mjs` |
| Disco, plano rectangular y cilindro (A1b) | Suma de 250 000 cargas puntuales; disco en el eje σ/2ε₀(1 − z/√(z² + R²)); rectángulo exacto (σ/πε₀)·arctan(AB/(h√(A² + B² + h²))); cilindro de 20 m frente a λ/(2πε₀r) | error < 10⁻³ % | ✔ `laboratorio.test.mjs` |
| Esfera (superficie o volumen) | Ley de Gauss (kQ/r², kQr/R³, V(0) = 3kQ/2R) y discretización | exacta | ✔ `laboratorio.test.mjs` |
| Gauss con distribuciones (A1b) | Q_enc por geometría exacta: arcos de anillo dentro de un cubo, casquete y lente esféricos, recorte del rectángulo contra el cubo | placa del capacitor en un cubo: 7×10⁻¹⁰ %; esfera de volumen en un cubo: 4×10⁻⁴ %; láminas inclinadas que cruzan la superficie: ~0,04 % (E·n salta en σ/ε₀; tolerancia 0,5 %) | ✔ `laboratorio.test.mjs` |
| Circuitos cerrados (A2): hilo, espira, solenoide, bobina | Biot–Savart exacto por tramos frente a μ₀I/2πd, la espira en el eje y el solenoide finito | error < 0,1 % | ✔ `magnetismo.test.mjs` |
| Imán cilíndrico (corriente superficial K = Br/μ₀) | Fórmula del eje de un imán cilíndrico y campo de dipolo lejano | error < 0,3 % (40 espiras equivalentes) | ✔ `magnetismo.test.mjs` |
| Ley de Ampère viva | ∮B·dl por cuadratura adaptativa frente a μ₀I_enc con I_enc contada por geometría (tramos que cruzan la superficie del lazo) | error < 10⁻⁷ % (hilo a 1 mm del borde: 3×10⁻⁸ %; solenoide e imán: < 10⁻¹² %) | ✔ `magnetismo.test.mjs` |
| Ley de Gauss del magnetismo | ∯B·dA numérico frente a 0, con referencia ∯\|B·n\| dA | < 0,02 % de la referencia | en la escena |
| Flujo por una espira (fase B) | N∮A·dl (Stokes) frente a N∬B·dA, con la cuadratura del disco partida donde los conductores cruzan su plano | < 10⁻¹² % sin cruces; imán dentro: 0,009 %; alambres que atraviesan el disco: < 1 % | ✔ `induccion.test.mjs` |
| Inductancia mutua | Neumann frente a la fórmula de Maxwell para dos espiras coaxiales; reciprocidad M₁₂ = M₂₁ | 7×10⁻⁵ % (Maxwell); 0,01–0,04 % (reciprocidad) | ✔ `induccion.test.mjs` |
| FEM de una espira que gira | −dΦ/dt frente a NBAω sen ωt dentro de un solenoide largo | 0,2 % (el campo no es perfectamente uniforme) | ✔ `induccion.test.mjs` |
| Partículas (Boris) | Radio de ciclotrón mv/(qB) en un solenoide; |v| constante en B puro; energía de dos protones que se repelen | 0,004 %; 10⁻¹³ %; 0,006 % | ✔ `induccion.test.mjs` |
| FDTD 2D (fase C): velocidad | Pulso plano: tiempo entre dos sondas | c exacta (resolución de medio paso) | ✔ `ondas.test.mjs` |
| FDTD: capa absorbente PML | Onda plana a incidencia normal y pulso de una fuente puntual | \|Γ\| = 5×10⁻⁶; energía que queda < 10⁻⁸ % | ✔ `ondas.test.mjs` |
| FDTD: reflexión y transmisión | Conductor Γ = −1; dieléctrico n = 2: Γ = −1/3, τ = 2/3, R + T = 1 (por energía, insensible a la dispersión) | 0,08 %; < 1 % (dispersión numérica dentro del dieléctrico) | ✔ `ondas.test.mjs` |
| FDTD en la GPU | Misma simulación en la GPU (shaders) y en la CPU (la versión probada) | máx \|ΔEz\| ≈ 5×10⁻⁸ en 65 536 celdas | en la escena |
| Doble rendija | Primer máximo lateral en ⟨Ez²⟩ frente a L·tan(arcsen λ/d) | ~2 % (pantalla a 6,6 λ: campo cercano) | en la escena |
| Voltímetro de dos puntas | V(A) − V(B) frente a −∫E·dl (Gauss–Legendre, 200 nodos) | error < 0,001 % | en la escena |
| Sonda E/V | E = −∇V por diferencias centradas del potencial | error < 0,001 % | en la escena |
| Documento, comandos y enlace | Deshacer/rehacer, ida y vuelta JSON y URL, analizador con coma decimal y unidades | 29 casos | ✔ `comandos.test.mjs` |
