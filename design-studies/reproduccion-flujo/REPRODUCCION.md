# REPRODUCCION · ¿alcanza `docs/PROCESO-ESCENAS.md`, solo, para reproducir la escena aprobada?

**Qué se probó.** `docs/PROCESO-ESCENAS.md` (corte 2026-11-26) leído como *única* instrucción, para producir
una escena viva de una constelación que no existe en el banco. **Es un test del documento, no de la escena**:
cada vez que el documento no alcanzaba, se anotó el hueco y se fue al código a buscar la regla.

**Qué se tocó.** Sólo `design-studies/reproduccion-flujo/**`. `docs/PROCESO-ESCENAS.md`,
`scripts/scene-src/**`, `design-studies/v1/**` y `design-studies/constelaciones-candidatas/**` fueron
**lectura exclusiva** (ninguno tiene un byte modificado: `git status --short` sobre este directorio es el
único cambio del árbol).

**Respuesta corta.** No alcanza. Se puede llegar a una escena que *es* la escena aprobada —misma importación
del material, mismas cinco capas, misma escalera de trazos, mismo foco— pero en el camino hay que abrir
**12 archivos del banco** para reglas que el documento no dice: **24 huecos**, de los cuales tres bloquean.

---

## 1 · La elección

**Constelación: `Boo` — Boötes, El Boyero.** 12 nodos, 13 segmentos, J2000, d3-celestial.

* **No está en el registro de espacios** (`cards/live/espacios.mjs` tiene Ori, Lyr, Cru, Sge, Cyg, Sco), así que
  la escena le hereda `ESPACIO_DEFECTO` —ventana 0,0 y `clima: null`— y abre con el encuadre de la vara.
* **≥ 6 nodos** (12). De las 88, **49** cumplen las dos condiciones; se eligió entre ellas.
* Criterio de elección (propio — el documento no da ninguno): figura legible y compacta (compara en densidad
  con Ori, 17 nodos, y con Sco, 14), entra entera en la ventana de la figura sin recortar, y reparte 4/4/4 en
  los tres planos, así que la verificación de la etapa 3 puede caer en cualquiera de los tratamientos.
* Verificación de la etapa 0 sin trampas: declarados `12/13` = derivados `12/13`, `validateCard` sin errores,
  ningún enlace fuera de los nodos, y los títulos de nodo son designaciones RA/Dec del dato
  (`evidencia/etapa-0-1.json`).

**El espacio declarado** — `design-studies/reproduccion-flujo/espacio.mjs`:

| campo | valor | cómo se decidió |
|---|---|---|
| nombre | **el surco** | el Boyero arrea el arado; la banda queda baja y a la izquierda, como tierra abierta. |
| ventana | `{ x: 124, y: -84 }` (unidades del mundo 480 × 300) | barrido de 16 ventanas con `medir-espacio.mjs`; elegida por **distancia de banda** y por campo, no por gusto. |
| clima | `#1B2118` (croma 9, media de canal 28, entra al 14 %) | tinte de tierra; pasa las cotas del registro. |

Por qué esa ventana y no otra (medido, no supuesto):

```
ventana 124,-84 · centro de banda (0,393 / 0,604) · la pareja registrada más lejana queda a 250 px (Lyr)
                · campo compuesto 4,56 % (acordado 4–6 %) · Δ del clima tomado solo 0,91 % (banda 0,2–6 %)
                · peldaños del cielo 0/1/2/3
```

Las seis ventanas registradas mueven la banda entre (0,385 / 0,193) y (0,708 / 0,579): la mía cae afuera de ese
enjambre. **Nota que el documento no permite deducir**: la predicción analítica de la banda desde `baseTone`
falla entre 86 y 558 px contra la lámina horneada (el pico de la región la pone el polvo disperso, no la
banda), así que la ventana **sólo se elige horneando y midiendo**.

## 2 · Cómo se reproduce

```bash
# servidor de estudios (puerto 4403; el documento no lo menciona nunca)
python3 -m http.server 4403 --bind 0.0.0.0 --directory .
# todo el flujo, en orden de etapas, ~27 s
timeout 180 node design-studies/reproduccion-flujo/producir.mjs Boo
```

Once scripts en este directorio; la evidencia cae en `evidencia/*.json` y las capturas en `capturas/`.
Corredores de la casa, sin tocar, siguen en verde con esto arriba:
`check-escenas-variantes` **11/11**, `check-cards-live` **26/26**.

---

## 3 · Etapa por etapa

«¿Alcanzó?» es la pregunta del test: **sí** = el documento solo alcanzaba para producir y verificar;
**no** = hubo que leer código. Abajo, en cada «no», el `path:line` de donde salió la regla.

### Etapa 0 · Sujeto — **no alcanzó**
Pide: id del catálogo (88, J2000) → lista de nodos y enlaces; verifica «conteo contra el dato; ningún trazo
inventado». Producido: `evidencia/etapa-0-1.json` (12/12 nodos, 13/13 segmentos, `validateCard` vacío).
Faltaba decir **dónde está el catálogo y qué lo convierte en figura**:

* `cards/data.mjs:46-50` el catálogo es `design-studies/constelaciones-candidatas/datos/catalogo-88.json`,
  leído por fetch bajo http y por `fs` bajo file.
* `cards/data.mjs:42` los nombres y glosas vienen de `datos/nombres-88.mjs` (anexo de Wikipedia que cita
  Comellas 1987), no del catálogo.
* `cards/data.mjs:101` «una coordenada distinta es un nodo» (clave a 4 decimales) — es lo que hace que el
  conteo cierre contra el dato; sin esa regla, 13 segmentos darían 14 nodos.

### Etapa 1 · Geometría — **no alcanzó**
Pide: encuadre, proyección, plano por nodo, magnitud; verifica «todos los nodos dentro del cuadro; la figura
se lee a 390». Producido: escala 3, offsets 0,0; 4/4/4 planos; 12/12 nodos dentro en reposo y 0 fuera con la
cámara de foco; peor enlace 48,7 px a 1440. Faltaban las cuatro reglas:

* proyección: gnomónica desde el centroide esférico — `cards/data.mjs:104` y `:119`.
* plano por nodo: **`i % 3`**, una capa de dibujo y no una distancia (`cards/data.mjs:214`); el plano de un
  enlace es el más lejano de sus extremos (`:231`).
* magnitud: grado del nodo + sacudida determinista del `hashNoise` del motor (`cards/data.mjs:208`).
* ventana de la figura (el bolsillo de la copia): `{0.50, 0.12, 0.96, 0.86}` (`cards/data.mjs:69`); el mundo es
  480 × 300 a 3 px por unidad (`cards/live/depth.mjs:29-32`), y ésa es **la unidad en la que se mide la
  ventana del espacio** — el documento habla de «ventana» sin decir en qué se mide.
* «se lee a 390»: **no existe en esta escena**. `cards/live/index.html:5` (y `cards/card.html:5`) declaran
  `width=1440`; no hay breakpoint. Medido: el viewport de 390 es byte a byte la esquina 0,0 del cuadro de
  1440 y el nodo más izquierdo está en x=796 px, o sea **ahí no hay figura**
  (`capturas/Boo-390-cuadro.png`). La lectura justa es el cuadro reducido: encogida a 390, la figura sobrevive
  (enlace más corto 13,2 px, núcleo más chico 2,27 px de diámetro, ningún enlace bajo el piso de percepción)
  — `evidencia/leer-a-390.json`, `capturas/Boo-390-reducida.png`.

### Etapa 2 · Capas — **no alcanzó**
Pide: cielo, lavado, figura (3 planos), viñeta, núcleos; «las cinco capas presentes; una ausente falla».
Producido: las cinco presentes, sin faltantes (`evidencia/etapa-2-3-4-5-6.json`), con su nombre si faltara
alguna. Lo que el documento no dice es **dónde se produce cada una en la escena viva**, y su propia tabla
(`docs/PROCESO-ESCENAS.md:75`) manda a `cards/field.mjs`, que la escena viva **no importa**:

* `cards/live/bake.mjs:349` `bakeLayers` produce cielo, lavado, lavado enfocado y viñeta (la viñeta sí sale de
  la receta del modelo, vía `constellationLayers`, con el ground del espacio: `:228` `tinteDe`).
* `cards/live/live.mjs:237-243` y `:300-305`: la figura y los núcleos los pinta el **SVG de la página**, no el
  motor — por eso la hoja horneada no puede contener la tinta de los nodos.
* Las celdas son regla, no detalle: cielo celda 5 con sobremuestreo 1,6, lavado 480 × 300 a celda 3
  (`cards/live/bake.mjs:69-90`).

### Etapa 3 · Isométrico — **no alcanzó, y es la etapa que miente**
Pide planos desplazados y escalados en Z con su sombra, pose por plano, foco que afirma; verifica «la
profundidad se ve sin animación; el plano enfocado se afirma». El documento da números: pila de 8 planos,
`(P+z)/P` con P = 6000, 1,00 / 0,84 / 0,62, 45,1 % de celdas y 11,5 % de píxeles, 72 px entre planos vecinos,
profundidad de campo quieta 2,6 / 1,1 / 0,45 px.

**Ninguno de esos números es de la escena aprobada.** Son de la **tarjeta**: `cards/isometric.mjs:46-110`
(perspective 6000, floor 0,84, far 0,62, zoom 1,09), y `live.mjs` no importa `isometric.mjs` nunca. La
profundidad de la escena viva es otra cosa y está en otro lado:

* `cards/live/depth.mjs:32` `NODE_RATES` 0,78 / 0,89 / 1 (respuesta a la cámara, no altura);
* `cards/live/live.css:183-185` la escalera de tratamiento `focus` / `middle` / `back` con `saturate(0,42)` y
  `blur(0,8px)`;
* la selección a escala 1,12 (`live.css:197`), el zoom de foco 1,28 (`depth.mjs:47`).

Y la regla 2 («la profundidad se ve quieta», «el isométrico tiene que leerse en una captura, no sólo al
interactuar») **no se cumple en la escena viva en reposo**, medido:

```
reposo  far/mid/near: transform translate(0 0) scale(1) · filter saturate(1) blur(0px)   ← 0 px de separación
foco    near (sujeto) translate(0 0)     scale(1)      saturate(1)   blur(0px)
        mid           translate(9,56 4,12) scale(0,976) saturate(0,60) blur(0px)
        far (lejano)  translate(19,12 8,24) scale(0,952) saturate(0,42) blur(0,8px)
        cámara de la figura translate(-111,23 -47,94) scale(1,28) · el puntero no mueve nada (0,0000 %)
```

Es decir: siguiendo el documento al pie de la letra, la pieza en reposo es **coplanar** y la profundidad sólo
aparece al enfocar. Lo que sí se verifica es la otra mitad de la regla: entre reposo y foco cambian
**31,43 % de las celdas** y **17,65 % de los píxeles** (no es un isométrico que no cambia nada).

### Etapa 4 · Dither — **no alcanzó (y contradice al propio documento)**
Pide `renderFrame` + `rasterize` y «paleta de siete tonos». La escena viva **no usa `renderFrame`**: ditheriza
`material()` de la vara (`design-studies/v1/hero-field.mjs:106`, importado en `cards/live/bake.mjs:11-18`). Y
la «paleta de siete tonos» es la de la casa (`PALETA` en `cards/data.mjs:71`), que la disposición del 2026-11-26
del **mismo documento** sacó del fondo. Medido sobre la escena (`evidencia/etapa-2-3-4-5-6.json`):

```
cielo  : 8 tonos del histograma, 34 colores en el canvas, alfa opaco
lavado : 8 tonos, 52 colores, 32 valores de alfa distintos   ← alfa = fade continuo, no escalera
hojas  : cielo 461×288 celdas a 5 (canvas vivo 1613×1008), lavado 480×300 a 3 (canvas 1456×916)
```

Contra la vara, con mi instrumento: la escalera es **idéntica (0/1/2/3)** y mis 34 colores son **subconjunto de
los 37 que el material puede pintar** (`evidencia/etapa-7.json → materialEsElDeLaVara`). La etapa 4, tal como
está escrita, es infalsable: ninguna de sus dos comprobaciones existe en la escena.

### Etapa 5 · Enlaces — **alcanzó a medias**
Pide la escalera 0,8 / 1,1 / 1,5 px y pulso; «ningún enlace invisible». Producido y verificado en el DOM
pintado, con `vector-effect: non-scaling-stroke`, en reposo **y** enfocado: `[[0.8],[1.1],[1.5]]`, 13 trazos,
52 cópias de pulso. Faltaba decir **dónde vive la escalera** — no está en `cards/` sino en
`design-studies/v1/link-behaviours.mjs:177-179` (las cópias del pulso, `:111-123`)— y cómo se interpreta un
enlace apagado: la arista por la que corre la señal vale **exactamente cero** en los extremos del ciclo
(`cards/live/depth.mjs:236-242` `traceEdgeOf`), así que en cada cuadro hay un enlace con opacidad 0 y **no es
el mismo**; medido en seis cuadros del ciclo: apagados `[12] [12] [] [12] [12] [12]`, y **ningún enlace está
apagado siempre**. Nota de transparencia: en `?still=1` la señal que recorre la arista queda con opacidad 0
(sólo la pinta `eventFrame()`, que no corre sin rAF), o sea una captura estática no muestra la traza.

### Etapa 6 · Datos — **alcanzó**
Producido: `Boo` · Boötes · El Boyero · «12 nodos · 13 segmentos» · crédito
«figura y datos: d3-celestial (Olaf Frohn) · BSD-3-Clause · J2000» · ground `rgb(9, 14, 15)`. Coincide con el
dato, la atribución está y no hay promesa de producto (`sinPromesaDeProducto: true`). El documento nombra la
etapa pero no las fuentes: nombres en `datos/nombres-88.mjs` y el crédito escrito a mano en
`cards/live/index.html:51` (forma parte del cascarón, no del dato).

### Etapa 7 · Verificación — **no alcanzó**
Pide «números y capturas: no-plana, reproducibilidad byte a byte, comparación con la vara». Producido
(`evidencia/etapa-7.json`, `capturas/`):

| regla | medido | veredicto |
|---|---|---|
| 5 · dos procesos, mismo PNG | sha256 `2756ca984efe…` en **dos procesos separados**; las cuatro láminas idénticas | pasa |
| el espacio está en la escena | sin el espacio el PNG cambia (`c9c8c587…`) y la página reporta `declarado:false` | pasa |
| 2 · no plana (reposo ≠ foco) | 31,43 % celdas · 17,65 % píxeles | pasa (no es la cifra del documento: ésa es de la tarjeta) |
| 3 · campo no parejo | banda dentro 1,000 · fuera 0,103 · separación 9,7× (la vara, con el mismo instrumento: 1,000 / 0,117 / 8,5×) | pasa; el ≤0,10 del documento **no lo cumple ni la vara con mi instrumento** — el instrumento es de `check-escenas-variantes`/`check-cards-live`, que el documento no nombra |
| figura pintada sobre el fondo | 666 px de la tinta de nodos/enlaces (0,051 % del cuadro) | pasa |
| 6 · comparación con la vara | mi luminancia 5,15 % contra 4,91–5,26 % de las seis; centro de banda (0,331/0,311) dentro del rango de la familia (0,214–0,457 / 0,229–0,338) | pasa |

Faltaba el **corredor**: la tabla nombra `scripts/checks/check-cards.mjs` (`docs/PROCESO-ESCENAS.md:79`), que
es el de la **tarjeta** (57 casos). Los dos que vigilan esto no están nombrados en la tabla:
`scripts/checks/check-cards-live.mjs` (26 casos; aparece de refilón en `:152`) y
`scripts/checks/check-escenas-variantes.mjs` (11 casos; **no aparece nunca**), que es el que fija campo 4–6 %,
Δ del clima ≤ 6 %, separación de bandas ≥ 48 px y la escalera del material
(`scripts/checks/check-escenas-variantes.mjs:79-90`, `:112`, `:162`).

---

## 4 · HUECOS

Lo que el documento no dice y fue necesario para llegar. Gravedad: **bloqueante** (sin eso no se hace la
escena), **medio** (se hace pero a ciegas o mal verificado), **menor** (roce).

| # | hueco | dónde estaba la regla | gra |
|---|---|---|---|
| 1 | Dónde está el catálogo de las 88 y cómo se lee (file/http) | `cards/data.mjs:46-50` | bloqueante |
| 2 | De dónde salen nombre y glosa | `cards/data.mjs:42` → `datos/nombres-88.mjs` | medio |
| 3 | «Una coordenada distinta es un nodo» y deduplicado de segmentos (lo que hace cuadrar el conteo) | `cards/data.mjs:101` | bloqueante |
| 4 | La proyección (gnomónica desde el centroide esférico) | `cards/data.mjs:104`, `:119` | bloqueante |
| 5 | El reparto de planos (`i % 3`) y el plano del enlace | `cards/data.mjs:214`, `:231` | bloqueante |
| 6 | De qué sale la magnitud | `cards/data.mjs:208` | medio |
| 7 | La ventana de la figura (bolsillo de la copia) y el mundo 480×300 a 3 px/unidad — **la unidad de la ventana del espacio** | `cards/data.mjs:69`; `cards/live/depth.mjs:29-32` | bloqueante |
| 8 | Qué archivo hornea las cinco capas en la escena viva (la tabla manda a `field.mjs`, que la escena viva no usa) | `cards/live/bake.mjs:349`; `cards/live/live.mjs:237-243`, `:300-305` | bloqueante |
| 9 | Las celdas del dither (cielo 5 / overscan 1,6 / lavado 3 sobre 480×300) | `cards/live/bake.mjs:69-90` | medio |
| 10 | Que los números de la etapa 3 son de la **tarjeta**, no de la escena aprobada | `cards/isometric.mjs:46-110` vs `cards/live/depth.mjs:32` + `cards/live/live.css:183-185` | bloqueante |
| 11 | Que la regla 2 («profundidad quieta») no tiene implementación en reposo en la escena viva | medido en `evidencia/etapa-2-3-4-5-6.json` | bloqueante |
| 12 | La etapa 4 nombra `renderFrame` y «siete tonos», que la escena viva no usa (y el propio documento retiró) | `design-studies/v1/hero-field.mjs:106`; medido en `evidencia/etapa-2-3-4-5-6.json` | medio |
| 13 | Dónde vive la escalera de enlaces 0,8/1,1/1,5 y el pulso | `design-studies/v1/link-behaviours.mjs:177-179`, `:111-123` | medio |
| 14 | Por qué un enlace aparece con opacidad 0 (la arista de la traza vale cero en los extremos del ciclo) | `cards/live/depth.mjs:236-242` | medio |
| 15 | Cómo se **declara** un espacio para un id nuevo: el registro es `Object.freeze` y la escena lo resuelve al cargar, sin seam ni parámetro | `cards/live/espacios.mjs:68`; `cards/live/live.mjs:163` | bloqueante |
| 16 | En qué unidades va la ventana, sus límites (±140 / ±88) y por qué múltiplos de 4 celdas | `cards/live/bake.mjs:136`, `:147`, `:195` | bloqueante |
| 17 | Las cotas que hacen que un clima sea un tinte y no un color (croma ≤ 48, media 10–48) y cuánto pesa | `cards/live/espacios.mjs:58-60`, `:122`; `cards/live/bake.mjs:138` | medio |
| 18 | Con qué se **elige** la ventana: centro de banda (región al 50 % del pico), separación ≥ 48 px entre espacios, campo compuesto 4–6 %, Δ del clima ≤ 6 % | `scripts/checks/check-escenas-variantes.mjs:79-90`, `:112`, `:162` | bloqueante |
| 19 | Que la banda no se puede predecir en analítico y hay que hornear para elegirla (error medido 86–558 px) | `medir-espacio.mjs` (este estudio) | medio |
| 20 | El marco de la captura: viewport 1440 × 900, `deviceScaleFactor` 1, `?still=1`, cuadro 100 de 720, y los estados | `cards/live/capture.mjs:80-88`; `cards/live/depth.mjs:41-44` | bloqueante |
| 21 | La convención del recorte de dithering: 240 × 160, ×2 vecino más cercano, lámina contra lámina | `cards/live/nebula-compare.mjs:47`, `:705` | medio |
| 22 | Qué corredor ejecuta la etapa 7 de esta escena (la tabla nombra el de la tarjeta) y qué corredor vigila los espacios | `scripts/checks/check-cards-live.mjs`; `scripts/checks/check-escenas-variantes.mjs` | bloqueante |
| 23 | Con qué se compara («la vara» es una página hero, no un cuadro 1440 × 900; la vara de un espacio es la rejilla de los seis) y a qué tamaño | `cards/live/espacios-capturas.mjs:103-124`; `docs/PROCESO-ESCENAS.md` regla 6 | medio |
| 24 | El entorno: servidor de estudios en 4403 y la ruta absoluta de Playwright | `cards/live/espacios-capturas.mjs:20-21`; `cards/live/capture.mjs:29` | medio |

**24 huecos.** Los tres más graves, en orden:

1. **#15 + #16 + #18** — *el paso 1 del camino recomendado es inalcanzable con el documento solo.* El
   documento manda «cada constelación viva en un espacio propio» y describe el espacio como «ventana y clima»,
   pero el registro es un objeto congelado que la escena resuelve al cargar
   (`cards/live/espacios.mjs:68`, `cards/live/live.mjs:163`): no hay forma de declarar un espacio nuevo sin
   editar el banco, y el documento no da unidades, límites, múltiplos de 4 ni instrumento de elección. Para
   este test hubo que **interceptar el módulo del registro** (`escena/espacios-shim.mjs` servido por
   `page.route`) y **escribir el instrumento** (`medir-espacio.mjs`).
2. **#10 + #11** — *la etapa 3 describe otra pieza.* Sus números (P=6000, 8 planos, 0,84/0,62, 45,1 %/11,5 %,
   72 px) son de `cards/isometric.mjs`, que `live.mjs` no importa; y su regla estrella («la profundidad se ve
   quieta») no se cumple en reposo en la escena que la dirección aprobó: medido, los tres planos comparten
   `translate(0 0) scale(1)` y `blur(0px)` hasta que se enfoca un nodo. Un lector del documento no puede saber
   qué está construyendo ni qué tiene que verificar.
3. **#22 + #23** — *la etapa 7 no tiene corredor ni vara.* La tabla manda a `check-cards.mjs` (la tarjeta);
   los verificadores reales de la escena viva y de los espacios no están nombrados, y las cotas que el
   documento cita (campo 4–6 %, banda ≥ 0,90 / fuera ≤ 0,10 / ≥ 3×, «al mismo tamaño») no son reproducibles
   sin el instrumento que vive en esos archivos: con mi instrumento, el «fuera ≤ 0,10» no lo cumple ni la vara
   (0,117).

---

## 5 · Qué viaja y qué no viaja

### Viaja (agnóstico del motor — sirve para la landing nueva tal cual)

* **La forma del proceso**: etapas con entrada / salida / verificación propia, y la exigencia de que *ninguna
  etapa se dibuja a mano*. Es la columna vertebral trasladable.
* **Las seis reglas como intención**, que son reglas de gusto verificable y no de rutas: cinco capas o no es
  escena (con el nombre del faltante); la profundidad se ve quieta; nada de campos parejos; el piso de
  percepción (un trazo bajo 1 px de dispositivo al tercio de su opacidad no está); reproducibilidad byte a
  byte entre dos procesos; la comparación contra una vara externa es obligatoria.
* **La regla de reuso**: *el material de la vara se importa, no se rehace*; para una variante se sustituye
  **sólo la figura** y se hereda el resto. En la landing esto es literalmente la decisión a tomar con su
  sistema de partículas/fondo.
* **La contabilidad del proceso**: cada unidad anota cuánto duró y en qué se gastó; y la separación
  «mecanismo aprobado / material pendiente» (aprobar uno no aprueba el otro).
* **El inventario de magnitudes a registrar** — no sus valores: luminancia media del campo, centro de la banda
  como región al 50 % de su propio pico, peldaños usados, valores de alfa, % de celdas y de píxeles que cambian
  entre dos estados, separación mínima entre variantes, Δ del tinte tomado solo, hash por lámina y por
  proceso.
* **La disciplina de captura**: un solo instante canónico congelado, dos procesos separados, el mismo PNG; y
  «una captura que alguien mire» como verificación, no el pase de un chequeo.
* Las lecciones negativas («reconstruir en vez de importar», «haber implementado no es haber logrado»).

### No viaja (atado a este repo; hay que reescribirlo o sustituirlo)

* **Todas las rutas** de la tabla de etapas y de la sección de estado: `cards/data.mjs`, `cards/field.mjs`,
  `cards/isometric.mjs`, `cards/card.mjs`, `cards/live/bake.mjs`, `espacios.mjs`, `hero-field.mjs`,
  `link-behaviours.mjs` y los tres `scripts/checks/*`.
* **Todo número que dependa del material o del corredor**: pila de 8 planos y P = 6000; 1,00/0,84/0,62;
  45,1 %/11,5 %; 72/196 px; 2,6/1,1/0,45 px; 0,997/0,089; cuerpo 0,223 y nudo 0,587; huella 27,7 %; 26/26 y
  57 casos. Son *de esta* vara y *de este* corredor.
* **La paleta de siete tonos** (contradicha por el propio documento) y `renderFrame`/`rasterize` como
  instrumentos de la etapa 4.
* **El sujeto astronómico**: las 88, J2000, d3-celestial, la gnomónica, los 480 × 300 a 3 px, el 1440 × 900, el
  cuadro 100 de 720, el bayer4 y su múltiplo de 4.
* **El mecanismo de «espacios»** tal como está (registro congelado por id + `page` que lo resuelve al cargar) —
  la landing va a necesitar un seam de verdad, no un shim.
* El entorno: el servidor en 4403 y la ruta absoluta de Playwright del usuario.

**Consecuencia para la landing.** Lo que se puede llevar hoy es el *esqueleto* (etapas + reglas + contabilidad +
inventario de magnitudes), no el documento. Para que sea un harness hacen falta tres cosas que acá no existen:
un **registro de espacios editable** (con sus cotas visibles), un **instrumento nombrado** para cada verificación
(campo, banda, separación, no-plana, reproducibilidad), y una **tabla de etapas que apunte al artefacto que se
está produciendo** — no al hermano que se parece.

---

## 6 · Veredicto

**Limitación declarada.** Este modelo no recibe imágenes: `read` sobre los PNG devuelve
*«Current model does not support images»*. **No puedo dar el veredicto visual pidiendo que se mire la
rejilla**, y no lo voy a inventar. Lo que sigue es (a) lo que sí puedo afirmar con evidencia y (b) qué tiene
que mirar la dirección, con el nombre del archivo.

**Lo que puedo afirmar.** La escena reproducida **es la misma clase de objeto que la aprobada, por construcción
y por medida**: se horneó con el material de la vara (escalera de peldaños idéntica 0/1/2/3 y sus 34 colores
son subconjunto de los 37 del material), las cinco capas están, los trazos miden 0,8/1,1/1,5 px, el foco afirma
el plano del sujeto y desenfoca el lejano a 0,8 px, el puntero no mueve nada, dos procesos separados dan el
mismo PNG, y su luminancia (5,15 %) y su centro de banda (0,331/0,311) caen dentro del rango de las seis
aprobadas (4,91–5,26 % y 0,214–0,457 / 0,229–0,338).

**Mi lectura, en una línea (condicionada a la mirada de la dirección):** *todo lo que el número puede decir es
que «el surco» es un séptimo hermano de la rejilla, no una pieza prestada ni una parodia — pero hay dos cosas
que sólo se deciden a ojo, y una de ellas es la que cuatro veces rechazó la dirección.*

Qué mirar y en qué orden:

1. `design-studies/reproduccion-flujo/capturas/comparacion-vara.png` — mis siete tiles al mismo tamaño ( Ori,
   Lyr, Cru, Sge, Cyg, Sco y **Boo abajo a la derecha**), sacados de
   `design-studies/constelaciones-candidatas/cards/capturas/espacios/rejilla-3x2.png`. **La pregunta es si Boo
   desentona**: misma familia de puntos, misma banda con polvo, bolsillo de copia limpio.
2. `design-studies/reproduccion-flujo/capturas/Boo-reposo.png` (1440 × 900) contra cualquiera de las seis de
   `cards/capturas/espacios/`. **Diferencia que yo sé que hay y que hay que juzgar**: mi banda está más flaca
   que la de la referencia — tinta 3,31 % en mi recorte de banda contra 5,24 % en el de Ori
   (`evidencia/recorte-banda.json`). Si a ojo la banda de Boo se lee *apagada* al lado de la de Ori o la de
   Sco, eso es exactamente el «no se parece a las capas de la v1» y hay que revisar la ventana, no el clima.
3. `design-studies/reproduccion-flujo/capturas/Boo-banda-2x.png` y `banda-2x-comparacion.png` (izquierda Boo,
   derecha Ori, misma lámina ×2 vecino más cercano): el peldañeado tiene que ser el mismo grano — puntos
   redondos de la retícula, no manchas ni cruces.
4. `design-studies/reproduccion-flujo/capturas/Boo-foco.png` y `Boo-mitad.png`: el plano del sujeto afirmado,
   el lejano con su velo, ningún plano oculto.
5. `design-studies/reproduccion-flujo/capturas/Boo-390-cuadro.png`: **acá sí hay un fallo visible y es del
   documento**: es una esquina del cuadro de 1440 sin figura. La etapa 1 manda verificar que «la figura se lee
   a 390» y esa verificación no existe en esta escena; la reducción honesta está en `Boo-390-reducida.png`.

**Dónde el documento falló como objeto bajo prueba** (que era la pregunta): un lector que lo siga al pie de la
letra construye la escena equivocada en dos puntos — la etapa 3 (números de la tarjeta y una regla de
profundidad que la escena aprobada no cumple en reposo) y la etapa 4 (una paleta que el propio documento
retiró)—, no puede declarar un espacio para una constelación nueva sin editar el banco, y no tiene cómo
ejecutar su propia etapa 7.

## 7 · Regenerar

```bash
timeout 180 node design-studies/reproduccion-flujo/producir.mjs Boo   # 10 pasos, ~26 s
timeout 180 node design-studies/reproduccion-flujo/medir-espacio.mjs --id Boo --clima '#1B2118' \
  --candidatos "-132,0;-140,0;-136,0;-128,0;-132,-16;-132,8"          # las finalistas de la corrección
timeout 180 node design-studies/reproduccion-flujo/medir-espacio.mjs --id Boo --clima '#1B2118' \
  --grilla -140,-88,140,88,24 --sin-clima --compact                   # la criba del dominio entero
```

`evidencia/` y `mediciones.json` son la salida de la última corrida; nada de esto toca los verificadores ni el
banco, y nada está commiteado.

---

## 8 · Corrección de la ventana tras el veredicto (2026-11-26)

El §6 dejó dos cosas para el ojo de la dirección y el ojo las rechazó: el **tercio derecho del cuadro estaba
muerto** (la figura entera flotaba sobre negro), la **banda estaba flaca en su propio pico**, y en foco la
cabeza del cometa se recortaba contra el borde superior. La recomendación fue mover la ventana y rehornear,
sin tocar el clima ni el material. Así se hizo.

**El instrumento tuvo que crecer para poder medir la queja.** `medir-espacio.mjs` ya decía dónde estaba la
banda, el campo y la separación; ahora dice además, sobre el mismo horneado y con la tinta de la casa
(`max(0,(luma−13)/(255−13))`):

* **campo del tercio derecho**: tinta del recorte x 70–95 % × y 12–86 % del cuadro sobre el **fondo compuesto**
  (la figura no puede taparse su propio vacío). La barra no es un número inventado: es **lo que logra Ori en el
  mismo recorte, medido en la misma corrida**;
* **banda detrás de la figura**: el bolsillo es `FIGURA` de `cards/data.mjs` (x 0,50–0,96 · y 0,12–0,86). Se pide
  el centro de la banda dentro y al menos la mitad de la región de banda dentro;
* **banda en su pico**: el recorte 240 × 160 centrado en la banda, medido sobre la **lámina** del cielo (lámina
  contra lámina, la convención de `cards/live/nebula-compare.mjs`), con la barra de Ori otra vez.

**Barrido, no gusto:** 202 ventanas del dominio completo (±140 × ±88 a paso 24, refinado a paso 8, seis
finalistas con el Δ del clima medido). El dominio derecho de la hoja (x ≥ 4) **no llega** a la barra de Ori en
ningún encuadre — ahí la vara no tiene masa que dar —; la familia que cumple está en x ≈ −140…−92. Elegida
**−132, 0**, que es la que queda más holgada de separación sin apoyarse en el límite del overscan.

| magnitud (mismo instrumento) | 124,−84 (rechazada) | **−132, 0 (registrada)** | barra: Ori en el mismo recorte |
|---|---|---|---|
| centro de banda | 0,393 / 0,604 · fuera del bolsillo | **0,737 / 0,432 · dentro** | 0,612 / 0,457 |
| región de banda detrás de la figura | 0,30 | **0,89** | 0,74 |
| tinta del tercio derecho (x 70–95 %) | 0,28 % | **1,58 %** | 1,09 % |
| tinta del recorte 240 × 160 de la banda (lámina) | 3,35 % | **5,88 %** | 5,34 % |
| campo compuesto | 4,56 % | **4,49 %** (el más bajo de los siete, dentro de 4–6) | 4,65 % |
| Δ del clima tomado solo | 0,91 % | **0,93 %** | 1,26 % |
| banda registrada más cercana | 250 px (Lyr) | **139 px (Sco)** · 137 px con el caso 2c de la casa | cota 48 px |
| peldaños del cielo | 0/1/2/3 | **0/1/2/3** | 0/1/2/3 |

Con el instrumento de la etapa 7, la estructura del campo de la escena corregida mide **banda dentro 1,000 ·
campo afuera 0,099 · separación 10,1×**, o sea más limpio que la vara con el mismo instrumento (1,000 / 0,117 /
8,5×), y `recorte-banda.mjs` sobre la captura devuelve **6,51 % de tinta contra 5,24 % de Ori** en su propio
recorte. Reproducibilidad byte a byte entre dos procesos: sigue. El contrafáctico (`--sin-espacio`, el mismo id
sin su entrada en el registro) da otro PNG, así que el espacio sigue estando en la escena.

**Veredicto visual del que escribe, que ahora sí recibe las imágenes.** Miradas contra las seis de
`cards/capturas/espacios/`: **el tercio derecho está vivo** —la banda entra desde la derecha, cruza por detrás
de la figura y sigue iluminada hasta el borde, con el bolón de polvo del extremo derecho—, y el grano es de la
misma familia que Ori y Sco: puntos de la retícula, mismo cian sobre el suelo, mismo peldañeado en el 2×.
Pasa como séptima. Lo que sigue distinto, y no es un defecto: la banda de Boo es una **cinta más angosta** que
la sábana de Ori o la mitad cargada de Sco, y el bolsillo izquierdo de la copia queda un poco más vacío (de ah
el 4,49 %, el más bajo de los siete).

**Lo que NO arregla mover la ventana: la cabeza recortada en foco.** Es forma de la figura y cámara de foco, no
encuadre del fondo, y está medido en los dos sentidos. La cámara de foco de `depth.mjs` aplica
`translate(−111,23 −47,94) scale(1,28)`; el nodo de la cabeza (índice 11, plano near) pasa de y = 128,0 px en
reposo a 74,0 en mitad y **20,0 en foco**, y su halo (círculo `glow`) queda con el borde superior del bounding
box en **−9,2 px**: el halo se recorta 9 px contra el borde (el núcleo y el anillo entran enteros). Abriendo el
mismo id **con** y **sin** espacio, las coordenadas de los doce nodos y el `transform` de la figura salen
**idénticas**, y `espacio` no entra en más sitio que `bakeLayers`, la ventana del lavado y el reporte
(`cards/live/live.mjs:163-188`). No se forzó: mover el fondo no mueve la figura. Si la dirección quiere que la
cabeza respire en foco, la palanca es la cámara de foco (`depth.mjs`) o el bolsillo de la figura
(`FIGURA.y0` en `cards/data.mjs`), y las dos son del banco, no de este estudio.

**Qué tocó esta corrección.** El registro de la casa (`cards/live/espacios.mjs`, entrada `Boo`: ventana nueva y
comentario de medición; el clima `#1B2118` y la receta del material, intactos) y cuatro archivos de este
directorio: `medir-espacio.mjs` (los tres criterios nuevos, `--grilla`, `--sin-clima`, `--compact`),
`espacio.mjs` (espejo de la entrada de la casa: ahora **lanza si el registro y el estudio discrepan**, antes
lanzaba si el id ya estaba declarado, que es justo lo que dejó de ser cierto cuando la declaración viajó),
`capturar.mjs` + `escena/espacios-sin-espacio.mjs` (el contrafáctico honesto: con la entrada en la casa,
`--no-shim` ya no significaba «sin espacio») y `verificar.mjs` (las filas de la rejilla las fija la rejilla:
con siete espacios son tres, no dos).

**Verificadores de la casa con esto arriba:** `check-escenas-variantes` **11/11** y `check-cards-live` **26/26**.
Los dos textos que aún dicen «seis» dentro de `scripts/checks/check-escenas-variantes.mjs` (el nombre del caso
2b y el detalle del caso 6) son prosa del informe, no cotas: no cambian ningún umbral y están fuera de la
superficie que esta corrección tenía permitida.
