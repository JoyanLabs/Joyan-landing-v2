# Motor de escenas — repo nuevo, paquete npm, TypeScript

**Feature:** `motor-repo-nuevo` · **Rama:** nueva repo `~/Proyectos/joyan-scenes` · **Abierta:** 2026-11-26
**Depende de:** la escena viva validada de este repo (material de v1 + figura del catálogo, aprobada por la dirección).
**Decisión registrada:** [ADR-0012 · El motor de escenas como paquete propio](https://github.com/JoyanLabs/joyan-bastion/blob/main/docs/adr/0012-motor-de-escenas-en-repo-propio.md) en `joyan-bastion` (estado `proposed` hasta su aprobación por PR).

## Specs

El pedido de la dirección, textual. Nada acá es interpretado ni agregado.

- **S1** — «vale si usaremos un repo nuevo para el motor, pero igual comentarte que quiero empezar desde cero
  de forma limpia la landing así que tendremos que hacer un nuevo repo para la landing y al final archivar este».
- **S2** — «sería interesante un paquete de npm, instalarlo yo instalo con pnpm».
- **S3** — «me dijiste que está todo en js pero también puede estar en typescript? me interesa eso por las
  mejoras de typescript».
- **S4** — «me interesa mejorar todo lo que mencionaste con respecto a cosas atadas como la identidad de joyan
  o las paletas para que sea fácil cambiar esas cosas o extenderlas etc etc, darle una buena arquitectura y
  para mejorarlo cada vez».
- **S5** — «la escena de design studies v1 es la del unicornio que me gustó mucho, esa la usaremos o podemos
  partir como ejemplo para la landing, no sé qué tan acoplado esté pero crearemos diferentes escenas y todo
  así que si me interesa como te dije una buena arquitectura para no estar acoplados y abstraer cosas».
- **S6** — «ya validamos cosas visuales y eso es lo importante del motor ahora podemos ir mejorando e iterando».
- **S7** — «los fondos podemos jugar con mejores fondos o añadir otras capas o nebulosas o muchas más cosas…
  darle diferente profundidad y sensación de que cada constelación se encuentra en un espacio diferente y no
  todos en el mismo».

### Derivados verificables (no son requisitos nuevos; son la prueba de los anteriores)

- **V1** (S3, S4): el núcleo del motor no menciona Joyan, ni tokens de la landing, ni `src/`, ni Astro. Un
  `grep` de `joyan|Joyan|joyan-page|joyan-marea|PAGE_PALETTE_ID` en el núcleo debe dar **cero**.
- **V2** (S3): `tsc --strict` sin errores, y los tipos públicos (paletas, escenas, capas, espacios) están
  exportados.
- **V3** (S6): **byte a byte**. Las hojas que produce el motor nuevo son idénticas a las del motor de este
  repo para la misma escena y semilla. Un cambio que mueva un píxel, falla.
- **V4** (S2, S1): un proyecto limpio nuevo instala el paquete con `pnpm add` y produce una escena visible.
  La prueba se hace en un directorio temporal, no dentro de este repo.
- **V5** (S4): definir una paleta nueva propia es un objeto con tipos correctos y una línea de registro. Se
  prueba creando una paleta que el motor nunca vio.
- **V6** (S5, S7): la vara vive como **fixture verificado** del motor (con su pin), no como referencia a
  `design-studies/` de una landing.

## Arquitectura

```
joyan-scenes/
├── src/
│   ├── core/        motor puro: composición, dither, planos, tiempo. Sin marca, sin DOM en el render.
│   ├── material/    la atmósfera: escalera, paradas, lavado, banda. La vara es un preset verificado.
│   ├── figures/     quién dibuja: constelación (catálogo), imagen→grafo, formas.
│   ├── layers/      capas y efectos: cada capa declara su paralaje y cómo se desenfoca (S7).
│   ├── palettes/    MECANISMO de paletas: definePalette(), registro, validación con errores nombrados.
│   ├── scenes/      el ensamblado: escena = material + figura + capas + paleta + espacio.
│   ├── bake/        Node-only: hojas, PNG, MP4. No importa DOM.
│   └── drivers/     dom.ts: rAF, canvas, DPR. Único lugar que toca el navegador.
├── presets/joyan/   la marca, AFUERA del núcleo (V1). Preset opcional.
├── fixtures/vara/   el material aprobado + su hash (V3, V6)
└── test/            golden tests por hash; umbrales de campo 4–6 %; retículas del material
```

**Reglas de arquitectura** (se verifican, no se piden por favor):

1. **El núcleo no conoce la marca.** Recibe un `MotionTheme` (paleta + acentos + nombre del espacio) por
   parámetro. Las paletas Joyan son un preset en `presets/joyan/` (V1, V5).
2. **El camino de render no toca el DOM.** `core/`, `material/`, `figures/`, `layers/` no mencionan
   `document`, `window` ni `requestAnimationFrame`. Sólo `drivers/dom.ts`. Así el mismo código hornea en Node
   y anima en el navegador (ésta es la causa raíz de los dobles resultados que tuvimos).
3. **Determinismo por contrato.** Toda escena se puede hornear dos veces y dar los mismos bytes. El hash es
   parte de la salida, no un extra de los tests.
4. **La vara es fixture.** `fixtures/vara/` guarda el material aprobado con su hash; el motor se verifica
   contra él sin importar nada de `design-studies/` (V6).
5. **Capas declarativas.** Una capa es un objeto (`velocidad`, `desenfoque`, `cópula con el foco`), no una
   rama de `if` en el renderizador. Agregar nebulosas o más capas no toca el núcleo (S7).
6. **Errores nombrados.** Configuración inválida tira un error que dice qué campo está mal y qué se esperaba.

## Tareas

| ID | Qué | Specs | Ruta | Commit |
|---|---|---|---|---|
| T1 | Andamiaje del repo: `git init`, `package.json` (`@joyanlabs/motion`), `tsconfig` estricto, pnpm, estructura de carpetas, `.gitignore`, CI que corre `tsc` y tests | S1 S2 S3 | padre | **hecho `6718c4d`** en `~/Proyectos/joyan-motion` |
| T2 | Portar `engine.mjs` + `shapes.mjs` + `overlays.mjs` a TS en `core/`, con los **golden tests por hash** puestos antes (RED) y en verde después | S3 S6 · V2 V3 | worker | `feat(core): port the compositor to TypeScript` |
| T3 | `material/`: la receta del material aprobado como preset, más `fixtures/vara/` con su pin | S5 S6 · V3 V6 | worker | `feat(material): the approved atmosphere as a verified preset` |
| T4 | `palettes/` + `presets/joyan/`: mecanismo tipado y la marca fuera del núcleo | S4 · V1 V5 | worker | `feat(palettes): typed palette registry, brand out of the core` |
| T5 | `figures/`: constelación desde catálogo + imagen→grafo, en TS | S5 S7 | worker | `feat(figures): catalogue and image-to-graph figures` |
| T6 | `layers/` + `scenes/`: capas declarativas con paralaje y desenfoque por foco | S7 | worker | `feat(layers): declarative layers with parallax and focus blur` |
| T7 | `bake/` Node-only (PNG de alta para assets) + `drivers/dom.ts` | S6 S7 · V3 | worker | `feat(bake): deterministic sheets and the DOM driver` |
| T8 | CI con Playwright como `devDependency` del repo (hoy vive en `~/.cache`, fuera de todo) y los checkers corriendo en CI | S2 | worker | `ci: run the engine checkers in the pipeline` |
| T9 | **Prueba de consumo real**: proyecto limpio fuera de ambos repos, `pnpm add`, escena visible + PNG de asset | S1 S2 · V4 | worker | `test: a clean project consumes the package` |
| T10 | Docs: README «cómo se hace una escena en 20 líneas», ADR de arquitectura, guía para agregar una paleta y una capa | S4 S5 | worker | `docs: how to build a scene` |
| T11 | Archivar este repo (decisión y acción de la dirección, no del agente) | S1 | humano | — |
| T12 | Efectos: cadencia y fluidez del cometa de los enlaces (más lento, con arranque y frenado, desfasado por enlace) | S7 | worker | `feat(layers): a comet that reads as motion` |
| T13 | Nebulosas y capas de fondo que nazcan del material cuantizado, no de gradientes ni `filter` | S7 | worker | `feat(material): nebulae from the same ladder` |

## Log
- **L5 (2026-11-26) — el ADR y el repo.** ADR-0012 aceptado en `joyan-bastion` (PR #49 mergeado; PR #50 vuelca el estado a `accepted`; `madr-lint` y `plan-doctor` en verde). Nombre elegido por la dirección: **`joyan-motion` / `@joyanlabs/motion`**. Nace `6718c4d` con las reglas 1 y 2 como chequeos (núcleo sin marca, sin DOM, sin `Math.random`) y `docs/PORT.md` fijando el orden y la puerta de cada módulo. `package.json` queda `private: true` y `UNLICENSED` hasta que la dirección elija licencia y publique.
- **L6 (2026-11-26) — la prueba de reproducción y lo que pidió la dirección.** El worker que siguió sólo el documento produjo Boo y registró **24 huecos**; el revisor con visión rechazó su primera ventana y la corrección salió de un barrido medido de 202 ventanas. La dirección pidió además **capa de estrellas con la estética del dithering** (en curso), **cometa más fluido** (T12) y **nebulosas** (T13).


- **L1** — Pedido original de esta etapa: «vale bien se vieron bien, los fondos podemos jugar con mejores
  fondos o añadir otras capas o nebulosas o muchas más cosas pero está muy bien, lo del clima también sí
  quiero que procedas con eso, pero más bien dejarlo como issues para el motor… quiero saber si este motor y
  estas mejoras o pruebas pueden ir a otro repo, quiero saber si el repo es algo que se puede usar en
  distintos frameworks… quiero crear otro repo para la página oficial de Joyan, no este donde colocaremos
  eso, quizás a este repo lo podamos cambiar de nombre y que aquí se gestione el motor y sus actualizaciones…
  quiero saber el estado actual de lo que estábamos definiendo sobre la reproducibilidad de esto si falta algo
  más por probar».
- **L2** — Decisiones de la dirección en la ronda de preguntas: repo nuevo para el motor **y** repo nuevo
  para la landing (éste se archiva al final); consumo por **paquete npm instalado con pnpm**; **TypeScript**
  sí; separar **identidad y paletas** para que sean fáciles de cambiar y extender; buena arquitectura y
  abstracciones para no estar acoplados; la escena v1 (el unicornio) se usa o se toma de ejemplo para la
  landing; lo visual ya está validado y eso es lo importante del motor.
- **L3** — Evidencia del mapeo del motor (worker explore `mwy0ji4m-1-k6kl`): los seis módulos de motor no
  importan nada de `node_modules`, Astro, React ni `src/`, y no tocan APIs de DOM en el camino de render (sólo
  los drivers en `src/lib/*.ts`). Lo que sí está atado: paletas de marca dentro de `image-pipeline.mjs`,
  `lab-palettes.mjs` / `local-inputs.mjs` / `scenes/joyan-night-coast.mjs` / `baked/*` dentro del directorio
  del motor, acoplamiento bidireccional con `design-studies/v1`, Playwright fuera del repo, y **CI no corre
  ninguno de los checkers del motor**.
- **L4** — La subida del clima a `CLIMA_MEZCLA 0,22` se **revirtió** en este repo y se registró como issue
  del motor (E-4) con su medición base (Δ 0,67–1,30 %). Las mejoras de fondos, capas, nebulosas, efectos,
  desenfoque por planos y salida a asset quedaron como **E-1…E-6** en `docs/ISSUES.md`.
