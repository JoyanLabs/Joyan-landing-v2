# Backlog de issues — Joyan landing

**Estado al 2026-11-03.** Actualizado sobre el plan del 2026-10-25 después del cambio de rumbo del 10-29
(lenguaje de la constelación primero). Cada issue se piensa como **una sesión de trabajo**. Un issue no se
cierra por "hecho": se cierra por **criterio de aceptación verificado**. Si la investigación cambia el
alcance, se reescribe el issue antes de seguir.

**Delegación a Angie:** issues marcados **[Angie]**. Ella trabaja con la skill `joyan-escenas` + la escena de
referencia (constelación volumétrica) + `docs/ESTETICA-CONSTELACION.md`. Sus dos tareas arrancan **después de
que I-16 valide la skill**.

---

## A · Fundaciones (bloquean el puerto a `src/`, sin fecha hoy)

### I-01 · Un solo dueño para la inversión y el bake — **abierta**
Hoy la regla de inversión vive en el módulo del estudio y el pipeline de bake/parche duplica `scene-runtime`
y `public-sequence` (y le falta `pagehide`). El póster horneado tiene que seguir siendo el LCP.
**Aceptación.** La regla de nivel vive en `scripts/scene-src` (testeable en Node); el bake/parche en un único
módulo de `src/lib`; cero copias. **Depende de.** nada. **Tamaño.** 1 PR mediana.

### I-02 · Revertir los campos prestados del motor — **CERRADA 2026-10-28 (WU108)**
`minTone` y `groundMode` revertidos; contrato de primitiva de suelo oscuro pineado en
`scripts/check-engine-surface.mjs` (5/5); diferencial contra HEAD 16/16 byte-idéntico. Evidencia:
`odd/tasks/puerto-v1-a-src.md` §Evidencia T1.

### I-03 · Contratos del sitio en el puerto — **abierta**
`WU20_BUILT_PAGES` (seis HTML exactos), `WU20_PAGE_CONTRACT` y `LANDING_FROZEN_HASHES` se mueven **en el mismo
commit y re-midiendo**, nunca en silencio. **Depende de.** I-01. **Tamaño.** 1 PR chica, re-pin ruidoso.

### I-04 · Presupuesto del puerto — **abierta**
~21,3 KiB de JS nuevo contra 13,5 KiB de holgura del pin; con el papel descartado, el chunk perezoso ya no es
necesario, pero el total sigue sin entrar. **Aceptación.** Delta medido bajo el tope **o** límite re-negociado
explícitamente. **Depende de.** I-01. **Tamaño.** 1 PR mediana.

---

## B · La escena del hero (lenguaje de la constelación)

### I-05 · Profundidad real por capas — **en gran parte cubierta; queda la medición de aceptación**
La constelación volumétrica entregó 3 planos con paralaje 0,18/0,52/1,00, escala compensada y profundidad de
campo real (cielo 6 px / lavado 2,5 px / figura 0 px), auditada por juez ciego. Queda el **A/B de legibilidad
del polvo** del criterio original (nodos por franja de profundidad; la capa lejana no baja del umbral).
**Tamaño.** 1 sesión de medición.

### I-06 · Resplandor de los nodos — **abierta**
Halo aditivo vs bloom vs caída exponencial; ninguna celda llega a tono 1; contraste ≥ 4,5:1 sobre la zona
iluminada. **Depende de.** I-05. **Tamaño.** 1 PR chica.

### I-07 · Apertura inmersiva — **abierta**
≤ 2 s, sin bloquear lectura; estado final correcto sin JS y con reduced-motion. **Depende de.** I-05.

### I-08 · Constelación sin JavaScript — **abierta**
Hornear la constelación (líneas + nodos) en el póster de build con las mismas coordenadas de la escena.
**Aceptación.** Con JS desactivado la figura está; el póster no duplica lógica.

### I-17 · Difuminado de capas al enfocar como sistema — **nueva, abierta**
La primera versión del difuminado fue lo que más gustó de la pieza; hay que volverlo parte del lenguaje
(`docs/ESTETICA-CONSTELACION.md` manda). Umbrales, curva y reduced-motion por documento.

### I-18 · Jueces sobre la constelación — **nueva, abierta (bloque A1 del plan de lenguaje)**
Dos jueces ciegos + hallazgos resueltos con medición. Aún no corridos sobre la pieza final.

### I-19 · Papel replanteado — **nueva, abierta**
La paleta clara/papel fue rechazada (manchas pardas) y el recorte del lavado dejó el campo de puntos de papel
casi invisible. El dial está en la amplitud del lavado (hoy 0,0298) y la densidad de tinta. **No es bloqueante**
del plan vigente: sólo si vuelve a pedirse un suelo claro.

---

## C · Estructura y escenas

### I-09 · Estructura de la página — **resuelta por decisión 10-29**
La página no tiene secciones hacia abajo: el hero es la página y se navega por nodos en planos de profundidad.
`odd/tasks/mapa-de-secciones.md` queda como referencia de método (arquitectura de credibilidad, marco SCOPE),
no como estructura obligatoria.

### I-10 · Arequipa: de mapa a constelación — **abierta · [Angie]**
Datos con **licencia escrita** (OSM/ODbL exige atribución y comparte; evaluar HOT/AGSL y
`microsoft/SouthAmericaBuildingFootprints`), recorte de la ciudad, cuántos edificios entran en 480×300, y de
contornos a puntos con el pipeline actual. **Aceptación.** CSV/GeoJSON reducido y versionado con su licencia,
y una escena que se lea como Arequipa y no como textura. **Arranca después de I-16.**

### I-11 · Contacto por interacción — **abierta**
La interacción no puede ser el único camino al contacto; foco de teclado y contraste intactos.
**Depende de.** I-09/I-10.

### I-20 · Serie de las cuatro escenas — **nueva, abierta · [Angie]**
`docs/ESCENAS-SERIE.md` convierte la pauta de dirección de arte en decisiones construibles: el nudo, la
máquina habitada, la llave, el registro. Regla que manda: **cada escena se entiende en tres segundos y sin una
sola palabra**. Campo por celda, densidad como única herramienta de jerarquía, ciclo propio por escena.
**Aceptación.** Cuatro escenas verificadas con la tabla de medición de la skill; una reunión de lectura en frío
por escena. **Arranca después de I-16.**

---

## D · Calidad, verificación y entrega

### I-12 · Sostener 60 fps, medido en la página — **abierta**
Tres ventanas dieron 52,8 / 59,8 / 54,1 fps con hueco de 267 ms (medición 10-25). La cadencia del blur mejoró
2,1× (18,1 ms medios en 1440 papel) pero el contrato de la página no se volvió a medir. **Aceptación.** Umbral
explícito cumplido en ambos viewports o un objetivo honesto declarado.

### I-13 · Verificador y gate — **abierta**
Ningún verificador debe depender de un tiempo fijo; hay un subconjunto rápido en `package.json` o CI.

### I-14 · Jueces sobre la página final — **abierta** (se cubre en parte con I-18 sobre la pieza)

### I-15 · Delegación a Angie — **preparada 11-03**
Repo commiteado y publicado, handoff al día, escena de referencia verificada (constelación volumétrica),
issues marcados. Lo que aún la bloquea: **I-16**.

### I-16 · Validar la skill `joyan-escenas` — **CERRADA 2026-11-03**
Validada en frío en dos corridas: la v1.0 falló en §2 (sin rama para campos procedurales — bloqueante real
verificado contra el motor) y la v1.1 enmendada permitió a un worker nuevo producir «El confín» completo con
la receta 2B. Tabla §4 verificada: determinismo byte-idéntico, coste mediana/p90 bajo 16,67 ms, saturación
0 % con controles, sin-JS con póster del mismo motor, legibilidad PASS por evaluador ciego (jd-judge-a).
Enmiendas v1.2 con los 10+7 huecos. Evidencia: `odd/tasks/i16-validacion-skill.md` y
`design-studies/visual-directions/skill-validation/`. **Las tareas de Angie quedan desbloqueadas.**

### I-21 · WU19 #7 — textura en zonas planas — **nueva, abierta, requiere decisión humana**
Pares planos 0,7760 (P3, documentado en `docs/AUDITORIA-ESCENAS.md`). Es dither del motor: tocarlo re-mide el
pin que WU104/WU108 cuidan. No se cierra por omisión.

## Bloque del motor (2026-11-26) — mejoras que pertenecen al repo del motor

Aprobado por la dirección sobre la escena viva validada (material de v1 + figura del catálogo). Son mejoras
de **capas y fondo**: el camino es la plantilla con variantes, no retoques de la escena aprobada.

### E-1 · Fondos con más carácter — **abierta**
Jugar con fondos distintos conservando el dithering: más de una familia de atmósfera (banda direccional,
nube, vacío con polvo). La receta del material no se reescribe; se varía encuadre y composición de capas.

### E-2 · Capas y nebulosas adicionales — **abierta**
Añadir capas y nebulosas por espacio para dar profundidad y sensación de que cada constelación está en un
lugar distinto. Cada capa declara su velocidad de paralaje y cómo se desenfoca.

### E-3 · Efectos por espacio — **abierta**
El evento viajero demostró ser el instrumento del nudo. Faltan otros efectos con reglas propias (estela del
puntero, deriva lenta del campo cuando está ocioso) y su verificación de quietud.

### E-4 · Fuerza del clima — **abierta, decisión de dirección tomada, pendiente de ejecutar en el motor**
`CLIMA_MEZCLA = 0,14` (medido Δ 0,67–1,30 %) es muy discreto a simple vista. La dirección quiere leerlo de un
vistazo: llevarlo a ~0,22 y re-medir que el campo siga en 4–6 %. No se aplicó acá como cambio suelto — es
mejora del motor y se mide en su verificador.

### E-5 · Desenfoque por planos al enfocar — **abierta**
El blur por planos de v1 todavía no está integrado en la escena del catálogo. Es la próxima pieza de la
plantilla: el plano más lejano al nodo enfocado pierde nitidez, el del sujeto se afirma, `Escape` devuelve.

### E-6 · Salida a asset — **abierta**
El mismo campo debe producir PNG de alta para usar como asset, sin segunda receta. Un solo proceso, dos salidas.

### E-7 · El cometa de los enlaces: velocidad y fluidez — **abierta, pide la dirección 2026-11-26**
Texto de la dirección: «el cometa va muy rápido y no es fluido». El cometa es el sub-segmento que viaja por
cada arista (`cards/live/live.mjs:279`, `:432`, en fracciones 0..1 como en v1), con su respaldo oscuro y el
punto de paso. Hay que trabajar su cadencia, su curva y su fase por enlace — y probar variantes: más lento, con
arranque y frenado, desfasado entre enlaces para que no marchen todos a la vez, y opcionalmente sobre la capa
horneada en vez de SVG. Es un efecto, no un contrato: se puede reemplazar entero.

### E-8 · Nebulosas y capas de fondo con carácter — **abierta, refuerza E-1/E-2**
La dirección quiere nebulosas reales y más capas, con la condición innegociable de que salgan del **mismo
material cuantizado** (peldaños + bayer4), no de gradientes vectoriales ni `filter`. La capa de estrellas en
curso es el precedente de cómo se hace: la hoja nace en `bakeLayers` con `varaMaterial(...)` para que el
verificador pueda probar que es del material.

### E-9 · Dos casos de `check-cards-live` dependen del wall-clock y fallan con carga — **abierta, bloquea la CI del motor**
Medido el 2026-11-26 con la capa de estrellas en el árbol. El mismo árbol, cuatro corridas:

| corrida | carga | `reposo · emisión a 12 Hz` | `d · transición de foco` |
| --- | --- | --- | --- |
| worker, máquina libre | — | ok (9,0 Hz) | ok |
| cuatro verificadores a la vez | alta | **FALLA** (8,0 Hz, coste 36,8 ms) | ok |
| sola, carga 2,35 | media | ok (8,7 Hz, coste 27,3 ms) | **FALLA** (finale medido 0,499981 contra 0,5) |

Los dos casos miden cuadros reales de Chromium en tiempo real: el primero cuenta cuadros en una ventana de
3,0 s contra un intervalo declarado de 83,33 ms, y el segundo muestrea la opacidad computada al final de una
transición CSS de 1 200 ms. Con el host cargado, Chromium pierde cuadros y la muestra llega un pelín antes de
asentarse. No es un defecto de la escena: es un verificador que no distingue «el motor está lento» de «el host
está ocupado».

**Qué hay que hacer, y dónde importa:** en el repo del motor estos casos van a correr en CI, donde la carga es
aleatoria y el fallo se lee como regresión. Dos caminos, ambos legítimos, ninguno es mover el umbral:
(a) medir sobre un reloj controlado (`page.clock` / `--disable-frame-rate-limit` con pasos deterministas) para
que el caso mida la *lógica* de cadencia y no la suerte del host; (b) separar en dos casos lo que depende del
wall-clock de lo que depende de la declaración (`intervalo declarado 83,33 ms`, `duraciones 1200 ms`,
`61 keyframes`), que son los que no se mueven nunca.

**Mientras tanto:** el árbol se declara verde sólo con la máquina quieta y el verificador corriendo solo. Un
rojo de estos dos casos **no** se resuelve bajando el piso: se vuelve a correr sin carga y se reporta el número
con su carga (`/proc/loadavg`) al lado.
