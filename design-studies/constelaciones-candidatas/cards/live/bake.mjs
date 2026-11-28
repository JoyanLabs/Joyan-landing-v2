/**
 * bake.mjs — las láminas de la carta: el material es el de la vara
 *
 * El fondo de la carta viva se hornea con el material de la vara, leído en
 * lectura desde `design-studies/v1/hero-field.mjs`. La disposición del
 * 2026-11-26 quitó de aquí la receta propia —escena propia, escalera propia,
 * región del modelo, alfa en cuatro peldaños—: eran reglas que el motor de la
 * vara ya sabe aplicar y que aplicadas en casa fabricaron un material distinto
 * del aprobado. Queda una sola receta en el repo para el fondo de la carta.
 *
 * Lo importado, con su origen, todo en lectura:
 *   cielo      `material('dark', cols, rows, 5, baseTone con overscan)`   v1
 *   lavado     `material('dark', 480, 300, 3, baseTone + dynamic, alfa)`  v1
 *   estrellas  `material('dark', 480, 300, 3, polvo del modelo, alfa)`    v1
 *   emisión    `emissionPlanes('dark', seconds, dynamic)`                 v1
 *   12 Hz      `dynamicMaterial('dark')`: LUT por peldaño + bayer4        v1
 *   color base `HERO_BASES.dark`                                          v1
 * Con la retícula y el alfa de la vara, no una escalera del modelo:
 *   cielo      celda 5 sobre la ventana sobremuestreada (`overscan` 1,6)
 *   lavado     480 × 300 a celda 3, alpha = smoothstep(dynamic / 0,035)
 *   estrellas  480 × 300 a celda 3, alpha = smoothstep(polvo / 0,035) y `amount`
 *              recortado a la banda 3 de la escalera de la vara (ver `STARS`)
 *   enfocado   10 % hacia la luma, la mezcla de la LUT enfocada de v1
 *
 * Lo que sigue siendo del modelo aprobado es la INTERACCIÓN, no el material: la
 * viñeta conserva su forma y su hueco para el texto y sólo toma de la vara el
 * color del ground (2026-11-26: la paleta del catálogo deja de teñir el fondo).
 * Las hojas no reciben ningún filtro: `blurMaxPx` sigue siendo la cota de la que
 * ninguna capa horneada recibe filtro, porque el desenfoque del plano lejano es
 * CSS sobre la hoja vectorial y los campos están horneados.
 *
 * BAND_EVENT, apagado sobre el material importado. La luz que viaja por la
 * banda del modelo (camino a lo largo del lance, estela 0,11, σ 0,018) no tiene
 * anclaje en la banda del material importado: de las 61 muestras del camino, 21
 * caen sobre la banda de la vara —35 %—, y el 65 % restante encendería suelo
 * vacío. Se dice una vez por proceso en consola, con la medida, en vez de
 * quedar como un fantasma: la lámina importada no lleva ese evento y la página
 * no lo pinta. La luz que viaja por la FIGURA (la traza de `link-behaviours`)
 * es interacción aprobada y sigue intacta; y el material importado trae su
 * propia masa que recorre el ciclo —650 celdas por vuelta, 69 posiciones— que
 * miden los casos n y p.
 */

import {
  compensate, hashNoise, hexToRgb, luma, rasterize, sceneMetrics, stepFor, tone,
} from '../../../../scripts/scene-src/engine.mjs';
import { constellationLayers, figurePocket } from '../../../../scripts/scene-src/constellation.mjs';
import {
  EMISSIONS,
  HERO_BASES,
  dynamicMaterial as varaDynamicMaterial,
  emissionPlanes,
  material as varaMaterial,
} from '../../../v1/hero-field.mjs';
import { CYCLE_SECONDS, FRAMES, STILL_FRAME, stillSeconds } from './depth.mjs';

/** La emisión del material: la única que la carta viva conoce. */
export const VARA = 'dark';
const vara = EMISSIONS[VARA];
/** La escena del motor con la que la vara rasteriza su material. */
export const VARA_SCENE = vara.constelacion2Scene;
/** El color base del material importado. La paleta del catálogo no tiñe el fondo. */
export const VARA_BASE = HERO_BASES[VARA];
const VARA_GROUND_RGB = hexToRgb(VARA_SCENE.palette[VARA_SCENE.ground]).map((v) => Math.round(v * 255));
/** El tono del ground del material, para medir tinta relativa sobre el cielo. */
export const VARA_GROUND_TONE = tone(VARA_GROUND_RGB.map((v) => v / 255));
/** El umbral de aparición del lavado, el de la vara. Alfa continuo: no escalera. */
export const VARA_WASH_FLOOR = 0.035;
/** El sobremuestreo del cielo del material: el de la vara, que hornea su cielo a
 * `Math.ceil(width * 1.6 / 5)` y lo pinta de vuelta con `-width * .24` (v1.mjs:140). */
export const VARA_OVERSCAN = 1.6;
/** La retícula del lavado del material: la de la vara, en unidades de mundo. */
const WASH_WORLD = Object.freeze([480, 300]);

export const BAKE = Object.freeze({
  /** El cuadro del modelo y el del foco. */
  grid: Object.freeze([480, 300]),
  /** La celda del cielo del material: la `material` del motor de la vara. */
  skyCell: 5,
  /** El overscan del cielo del material, el de la vara. */
  overscan: VARA_OVERSCAN,
  /** El lavado: 480 × 300 celdas a celda 3 = 1 440 × 900 px, la
   * retícula del lavado de la vara y la de su emisión. Era la del modelo
   * (288 × 180 a celda 5) mientras el lavado era receta propia. */
  washGrid: Object.freeze([WASH_WORLD[0], WASH_WORLD[1]]),
  washCell: 3,
  /** La desaturación del lavado enfocado, la de la LUT enfocada de la vara. */
  desaturate: 0.1,
  /** La viñeta se pinta a un cuarto del cuadro, como la vara. */
  vignette: Object.freeze([360, 225]),
  /**
   * La cota de la que NINGUNA capa horneada recibe filtro. En la carta viva las
   * hojas no llevan ninguno: el desenfoque del plano lejano es CSS sobre la
   * hoja vectorial (`[data-plane="back"]`), y el cielo y el lavado llegan
   * horneados. El registro del cambio del campo del modelo lo dice con la medida
   * en la mano: un desenfoque vivo sobre una hoja de puntos es un `filter` por
   * fotograma y cuesta el doble que la emisión entera de 12 Hz.
   */
  blurMaxPx: 0.8,
});

const clamp01 = (value) => (value < 0 ? 0 : value > 1 ? 1 : value);
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- las estrellas
/*
 * LA CAPA DE ESTRELLAS — el polvo del modelo, impreso con el material de la vara.
 *
 * La escena viva no tenía cielo de puntos: las láminas que salían de `bakeLayers`
 * eran el cielo y el lavado del material importado y la viñeta del modelo, y el
 * modelo SÍ producía una capa de estrellas (`constellationLayers().sky`, los tres
 * tiers `DUST` de `scripts/scene-src/constellation.mjs:137-139` con su bolsillo,
 * su anillo, su banda láctea y su clima) que la carta nunca consumía. Ésta es esa
 * capa, horneada por la misma puerta que hornea el cielo y el lavado —`material`
 * del motor de la vara—, así que sus peldaños, sus índices y su máscara NO son
 * una receta de acá: los decide el motor con la escalera de la vara.
 *
 * Lo importado, con su origen:
 *   la hoja      `material('dark', 480, 300, 3, polvo, true, alfa)`        v1
 *   el alfa      el mismo smoothstep del lavado sobre `VARA_WASH_FLOOR`    v1
 *   el titileo   la puerta y la amplitud de `twinkleTone` (0,25 · 0,35+0,9·tw),
 *                con ciclos ENTEROS por loop como la vara                  v1
 *   la retícula  la del lavado (480 × 300 a celda 3): una estrella es un punto
 *                de la misma retícula en la que está el lavado, no una rejilla
 *                propia
 *   la densidad  y el brillo son los del modelo: `density` 0,048, los tiers
 *                `DUST` y el `keep` de la atmósfera, leídos de
 *                `constellationLayers().sky`
 *
 * La hoja nace adentro de `bakeLayers` (`starsSheetAt`), con `steps`, `indices` e
 * `histogram` hechos por el motor — es lo que permite verificar que es del
 * material —, y el cuadro de 12 Hz (`dynamicStars`) es una prima de
 * `dynamicWash`: la misma puerta por celda, la misma `desplazarHoja` para la
 * ventana del espacio y el mismo worker. Ninguna tinta propia, ningún `filter`.
 */
// ------------------------------------------------------------------ el techo
/*
 * EL TECHO DE LA CAPA: la banda 3 de la escalera del material.
 *
 * La hoja la decide el motor, pero el `amount` que le da esta capa es el polvo
 * del modelo, y el polvo llega hasta 1,06: con ese nivel el motor pinta el
 * peldaño 4 — el disco inscrito, cobertura π/4, alfa 255 — sobre un cielo cuyo
 * lavado no pasa del peldaño 3 en la ventana de las estrellas. Ésa es la razón
 * por la que la capa se leía como confeti y no como puntos de retícula, y por la
 * que el caso `g` de `check-cards-live` perdió la nitidez del plano lejano: los
 * píxeles del peldaño 4 son los de mayor energía de alta frecuencia del cuadro y
 * el `blur(0,8px)` de la hoja vectorial no los toca (la capa es un canvas
 * horneado con `image-rendering: pixelated`), así que la varianza del laplaciano
 * del fondo subía hasta igualar la de la base.
 *
 * LA COTA NO ES UN NÚMERO DE ACÁ: es la escalera de la casa. `stepFor`
 * (`scripts/scene-src/engine.mjs:369-377`) toma el mayor `s` con
 * `level >= ladder[s]` y, si el nivel cae ENTRE `ladder[s]` y `ladder[s+1]`,
 * sube a `s+1` en las celdas cuya posición del bayer4 pasa el umbral. O sea: un
 * nivel de la banda del peldaño 3 ya pinta el peldaño 4 en las celdas más
 * favoritas del dither. El nivel más alto que NUNCA pinta el peldaño 4 es,
 * entonces, la cota superior de la banda 3: `ladder[3]`, con la convención de
 * índice del motor — cinco peldaños de cobertura (`LADDER`,
 * `scripts/scene-src/shapes.mjs:62`, normalizada por `rampLadder`), índices 0..4
 * y 0 = celda vacía —, la que `sceneMetrics` devuelve como `ladder`.
 *
 * De la cota al `amount` va un camino monótono y único: `amount` →
 * `EMISSIONS.dark.toneColor` → `tone` → nivel sobre la paleta del material, la
 * MISMA línea que `material` de la vara (`design-studies/v1/hero-field.mjs:114-116`).
 * Como es no-decreciente, el techo se busca por bisección sobre ese camino: no
 * hay coeficiente a mano ni ajuste a ojo, y el número queda determinado por la
 * escalera y la paleta de la vara.
 */

/** Los cinco peldaños de la escalera con la que el motor decide cada celda. */
const ESCALERA = sceneMetrics(VARA_SCENE).ladder;
/** El peldaño más alto que la capa de estrellas puede pintar. Es la regla de la
 * casa para esta capa: el polvo se imprime bajo el techo del lavado. */
const PELDANO_ESTRELLAS = 3;

/** Los tonos de la paleta del material, en la misma forma que usa `material`. */
const TONES_DEL_MATERIAL = VARA_SCENE.palette.map((stop) => tone(hexToRgb(stop)));
const NIVEL_MIN = Math.min(...TONES_DEL_MATERIAL);
const NIVEL_SPAN = Math.max(...TONES_DEL_MATERIAL) - NIVEL_MIN;

/**
 * El nivel que el motor va a convertir en peldaño para un `amount` de la capa:
 * el color que la vara da para ese amount y su tono normalizado contra la
 * paleta del material. Réplica exacta de las tres líneas que `material` de la
 * vara ejecuta por celda (`hero-field.mjs:114-116`) — por eso el techo buscado
 * acá es el peldaño que el motor va a elegir allá.
 */
function nivelDelMaterial(amount) {
  return (tone(vara.toneColor(amount)) - NIVEL_MIN) / NIVEL_SPAN;
}

/**
 * El `amount` más alto cuyo nivel sigue por debajo de la cota superior de la
 * banda del peldaño pedido. Bisección sobre un camino monótono
 * (`nivelDelMaterial`): 60 pasos doblan el intervalo y se devuelve el borde
 * inferior, el que SÍ satisface la cota. No depende de ningún calibrado.
 */
function amountDeLaBanda(peldano) {
  const cota = ESCALERA[peldano];
  if (!(cota > 0)) throw new Error(`amountDeLaBanda: la escalera del material no tiene peldaño ${peldano}`);
  let bajo = 0;
  let alto = 1;
  if (nivelDelMaterial(alto) < cota) return alto;
  for (let at = 0; at < 60; at += 1) {
    const medio = (bajo + alto) / 2;
    if (nivelDelMaterial(medio) < cota) bajo = medio; else alto = medio;
  }
  return bajo;
}

export const STARS = Object.freeze({
  /** La retícula: la del lavado. No es un parámetro. */
  cols: WASH_WORLD[0],
  rows: WASH_WORLD[1],
  cell: BAKE.washCell,
  /** El peldaño más alto que la capa pinta, por construcción: 3 de los cinco de
   * la escalera del motor. El polvo del modelo llega al 1,06, que es peldaño 4
   * (el disco inscrito, alfa 255): recortarlo a la banda 3 es lo que hace que la
   * capa se lea como puntos de retícula y no como confeti, y que el plano lejano
   * conserve la nitidez que mide el caso `g` de `check-cards-live`. De dónde sale
   * la cota: §EL TECHO DE LA CAPA, arriba. */
  peldano: PELDANO_ESTRELLAS,
  /** La puerta y la amplitud del titileo, las de `twinkleTone` de la vara. */
  puerta: 0.25,
  base: 0.35,
  ganancia: 0.9,
  /** Los ciclos por loop de cada estrella: 2..5, los de la vara. Enteros, para
   * que el cierre del loop sea el mismo instante y no un corte. */
  ciclos: Object.freeze([2, 5]),
  /** Las dos semillas del hash del motor: cadencia y fase de cada estrella. */
  semilla: 20261127,
});

/**
 * El `amount` máximo de la capa: el resultado de la búsqueda monótona sobre el
 * camino de nivel del material, con la cota superior de la banda de
 * `STARS.peldano` (`ladder[3]` de la escalera de la vara). Es un número
 * DERIVADO — cambiar la paleta o la escalera de la vara lo cambia— y es el único
 * tope que se aplica a las estrellas: ninguna tinta, ninguna opacidad y ningún
 * peldaño propios.
 */
export const ESTRELLAS_TECHO = amountDeLaBanda(STARS.peldano);
/** Techo de corona y cúmulos (peldaño 2 de la escalera): atmósfera suave sin competir con nodos. */
const ESTRELLAS_TECHO_HALO = amountDeLaBanda(2);

const smoothstep = (e0, e1, v) => {
  const k = clamp01((v - e0) / (e1 - e0));
  return k * k * (3 - 2 * k);
};

function vnoiseEstrellas(x, y, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const s = (a, b) => hashNoise(a, b, seed);
  return (s(xi, yi) * (1 - u) + s(xi + 1, yi) * u) * (1 - v)
    + (s(xi, yi + 1) * (1 - u) + s(xi + 1, yi + 1) * u) * v;
}

function fbmEstrellas(x, y, seed) {
  return 0.55 * vnoiseEstrellas(x, y, seed)
    + 0.28 * vnoiseEstrellas(x * 2.1 + 7, y * 2.1 + 3, seed + 17)
    + 0.17 * vnoiseEstrellas(x * 4.3 + 13, y * 4.3 + 11, seed + 31);
}

/** Máscara declarativa de exclusión: protege copia, créditos, hint y atenúa el bolsillo. */
function mascaraEstrellas(u, v, pocket) {
  const copyBox = 1 - (1 - smoothstep(0.28, 0.38, u)) * (1 - smoothstep(0.38, 0.48, v));
  const creditBox = 1 - (1 - smoothstep(0.32, 0.42, u)) * smoothstep(0.74, 0.84, v);
  const hintBox = 1 - smoothstep(0.64, 0.74, u) * smoothstep(0.80, 0.90, v);
  const border = smoothstep(0.015, 0.055, u) * smoothstep(0.015, 0.055, 1 - u)
    * smoothstep(0.02, 0.07, v) * smoothstep(0.02, 0.07, 1 - v);
  const pd = Math.hypot((u - pocket.cx) / (pocket.rx * 1.15), (v - pocket.cy) / (pocket.ry * 1.15));
  return copyBox * creditBox * hintBox * border * (0.22 + 0.78 * smoothstep(0.55, 1.25, pd));
}

/** Tres cúmulos nebulosos periféricos (estilo 2b/2c de v1) desplazables por la ventana del espacio. */
const CUMULOS_ESTRELLAS = Object.freeze([
  Object.freeze({ u: 0.20, v: 0.67, ru: 0.125, rv: 0.095, amp: 0.20, seed: 9101 }),
  Object.freeze({ u: 0.79, v: 0.19, ru: 0.115, rv: 0.088, amp: 0.19, seed: 9203 }),
  Object.freeze({ u: 0.85, v: 0.72, ru: 0.100, rv: 0.080, amp: 0.16, seed: 9307 }),
]);

/** Genera el conjunto determinista de micro-emisiones (estrellas con caída continua + cruz axial). */
function crearCampoEstrellas(c) {
  const [cols, rows] = [STARS.cols, STARS.rows];
  const pocket = figurePocket(c);
  const gx = 8;
  const gy = 5;
  const cellW = cols / gx;
  const cellH = rows / gy;
  const seed = 20261128;
  const list = [];
  for (let iy = 0; iy < gy; iy += 1) {
    for (let ix = 0; ix < gx; ix += 1) {
      if (hashNoise(ix * 13 + 5, iy * 17 + 3, seed) < 0.34) continue;
      const cx = (ix + 0.18 + 0.64 * hashNoise(ix * 7 + 1, iy * 11 + 9, seed + 1)) * cellW;
      const cy = (iy + 0.18 + 0.64 * hashNoise(ix * 19 + 3, iy * 5 + 7, seed + 2)) * cellH;
      const mask = mascaraEstrellas(cx / cols, cy / rows, pocket);
      if (mask < 0.35) continue;
      const tier = hashNoise(ix * 23 + 2, iy * 29 + 4, seed + 3);
      const major = tier > 0.66;
      const sigma = major ? 3.0 + (tier - 0.66) * 3.8 : 1.7 + tier * 1.3;
      const amp = (major ? 0.50 : 0.34) * (0.88 + 0.20 * mask);
      const spike = major ? 3.4 + (tier - 0.66) * 4.5 : 0;
      const cycles = 1 + Math.floor(hashNoise(ix + 31, iy + 41, seed + 4) * 3);
      const phase = hashNoise(ix + 53, iy + 61, seed + 5) * TAU;
      list.push({ cx, cy, sigma, amp, major, spike, cycles, phase });
    }
  }
  // Eco de grafo en el cielo profundo: hasta 3 pares cercanos de estrellas principales
  // fuera de las zonas protegidas, unidos por filamentos dithered ultra-tenues.
  const mayores = list.filter((s) => s.major);
  const candidatos = [];
  for (let i = 0; i < mayores.length; i += 1) {
    for (let j = i + 1; j < mayores.length; j += 1) {
      const a = mayores[i];
      const b = mayores[j];
      const len = Math.hypot(b.cx - a.cx, b.cy - a.cy);
      if (len < 26 || len > 110) continue;
      const mx = (a.cx + b.cx) / 2;
      const my = (a.cy + b.cy) / 2;
      if (mascaraEstrellas(mx / cols, my / rows, pocket) < 0.42) continue;
      candidatos.push({ a, b, len, phase: (a.phase + b.phase) * 0.5 });
    }
  }
  candidatos.sort((p, q) => p.len - q.len);
  const pares = [];
  const usadas = new Set();
  for (const par of candidatos) {
    if (pares.length >= 3) break;
    if (usadas.has(par.a) || usadas.has(par.b)) continue;
    usadas.add(par.a);
    usadas.add(par.b);
    pares.push(par);
  }
  return { list, pares, pocket };
}

/**
 * Segundo evento viajero periférico (hermano de WANDER, sobre los cúmulos exteriores):
 * camino cerrado 2π-periódico en el ciclo de 12 s, con dirección analítica para la estela.
 */
function derivaExteriorEn(p) {
  const a = TAU * p;
  const u = 0.74 + 0.12 * Math.sin(a + 0.45) + 0.025 * Math.sin(2 * a + 1.8);
  const v = 0.24 + 0.08 * Math.cos(a + 0.45) + 0.018 * Math.sin(2 * a + 0.7);
  const du = (0.12 * Math.cos(a + 0.45) + 0.05 * Math.cos(2 * a + 1.8)) * STARS.cols;
  const dv = (-0.08 * Math.sin(a + 0.45) + 0.036 * Math.cos(2 * a + 0.7)) * STARS.rows;
  const speed = Math.hypot(du, dv) || 1;
  return { x: u * STARS.cols, y: v * STARS.rows, dx: du / speed, dy: dv / speed };
}

/**
 * Evalúa el nodo de campo continuo `(x, y, t) → tono` de la capa de estrellas, cúmulos,
 * eco de grafo y deriva periférica (contrato del grafo declarativo). Cero `Math.random`.
 */
function evaluarCampoEstrellas(ctx, seconds, ventana, target = new Float32Array(STARS.cols * STARS.rows)) {
  const [cols, rows] = [STARS.cols, STARS.rows];
  const { list, pares, pocket } = ctx;
  target.fill(0);
  const pCiclo = ((seconds / CYCLE_SECONDS) % 1 + 1) % 1;
  for (let i = 0; i < list.length; i += 1) {
    const s = list[i];
    const sx = s.cx - ventana.x;
    const sy = s.cy - ventana.y;
    const breath = 0.50 + 0.50 * Math.sin(TAU * s.cycles * pCiclo + s.phase);
    const sigma = s.sigma * (0.88 + 0.20 * breath);
    const s2 = sigma * sigma;
    const peak = s.amp * (0.58 + 0.42 * breath);
    const spikeLen = s.spike > 0 ? s.spike * (0.78 + 0.34 * breath) : 0;
    const r = Math.ceil(Math.max(sigma * 3.1, spikeLen * 2.1));
    const x0 = Math.max(0, Math.floor(sx - r));
    const x1 = Math.min(cols - 1, Math.ceil(sx + r));
    const y0 = Math.max(0, Math.floor(sy - r));
    const y1 = Math.min(rows - 1, Math.ceil(sy + r));
    for (let y = y0; y <= y1; y += 1) {
      const dy = y - sy;
      const dy2 = dy * dy;
      for (let x = x0; x <= x1; x += 1) {
        const dx = x - sx;
        const d2 = dx * dx + dy2;
        if (d2 > r * r) continue;
        const env = 1 - smoothstep(r * r * 0.45, r * r, d2);
        const aura = peak * 0.56 * (1 / (1 + d2 / s2)) * env;
        const core = peak * 0.54 * Math.exp(-d2 / 1.9);
        let cross = 0;
        if (spikeLen > 0) {
          cross = peak * 0.42 * (
            Math.exp(-Math.abs(dx) / spikeLen) * Math.exp(-dy2 / 0.85)
            + Math.exp(-Math.abs(dy) / spikeLen) * Math.exp(-(dx * dx) / 0.85)
          ) * env;
        }
        const val = aura + core + cross;
        if (val > 0.012) {
          const at = y * cols + x;
          const cap = d2 <= 4.2 ? ESTRELLAS_TECHO : ESTRELLAS_TECHO_HALO;
          target[at] = Math.min(cap, target[at] + val);
        }
      }
    }
  }
  // Eco de grafo en el cielo profundo: filamentos tenues en peldaño 1 que respiran en fase
  const techoEco = ESTRELLAS_TECHO_HALO * 0.55;
  for (let i = 0; i < pares.length; i += 1) {
    const par = pares[i];
    const wave = 0.5 + 0.5 * Math.sin(TAU * pCiclo + par.phase);
    const gate = smoothstep(0.22, 0.92, wave);
    if (gate <= 0.02) continue;
    const ax = par.a.cx - ventana.x;
    const ay = par.a.cy - ventana.y;
    const bx = par.b.cx - ventana.x;
    const by = par.b.cy - ventana.y;
    const vx = bx - ax;
    const vy = by - ay;
    const len2 = vx * vx + vy * vy || 1;
    const pad = 3;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - pad));
    const x1 = Math.min(cols - 1, Math.ceil(Math.max(ax, bx) + pad));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - pad));
    const y1 = Math.min(rows - 1, Math.ceil(Math.max(ay, by) + pad));
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const t = ((x - ax) * vx + (y - ay) * vy) / len2;
        if (t <= 0.04 || t >= 0.96) continue;
        const px = ax + vx * t;
        const py = ay + vy * t;
        const dp2 = (x - px) ** 2 + (y - py) ** 2;
        if (dp2 > 9) continue;
        const taper = Math.sin(Math.PI * t) ** 0.7;
        const val = 0.16 * gate * taper * Math.exp(-dp2 / 1.45);
        if (val > 0.012) {
          const at = y * cols + x;
          target[at] = Math.min(techoEco, target[at] + val);
        }
      }
    }
  }
  const drift = 0.92 + 0.08 * Math.sin(TAU * pCiclo);
  for (const cum of CUMULOS_ESTRELLAS) {
    const cx = cum.u * cols - ventana.x;
    const cy = cum.v * rows - ventana.y;
    const rx = cum.ru * cols;
    const ry = cum.rv * rows;
    const x0 = Math.max(0, Math.floor(cx - rx * 2.2));
    const x1 = Math.min(cols - 1, Math.ceil(cx + rx * 2.2));
    const y0 = Math.max(0, Math.floor(cy - ry * 2.2));
    const y1 = Math.min(rows - 1, Math.ceil(cy + ry * 2.2));
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
        if (d > 2.2) continue;
        const m = mascaraEstrellas(x / cols, y / rows, pocket);
        if (m <= 0.02) continue;
        const cloud = fbmEstrellas((x + ventana.x) * 0.055, (y + ventana.y) * 0.055, cum.seed);
        const val = cum.amp * drift * m * Math.exp(-0.5 * d * d) * (0.35 + 0.9 * cloud);
        if (val > 0.012) {
          const at = y * cols + x;
          target[at] = Math.min(ESTRELLAS_TECHO_HALO, target[at] + val);
        }
      }
    }
  }
  // Segundo evento viajero periférico (hermano de WANDER) sobre el cuadrante exterior
  const ev = derivaExteriorEn(pCiclo);
  const hx = ev.x - ventana.x;
  const hy = ev.y - ventana.y;
  const evBreath = 0.62 + 0.38 * Math.sin(TAU * pCiclo + 0.9);
  const tailLen = 18;
  const tx = hx - ev.dx * tailLen;
  const ty = hy - ev.dy * tailLen;
  const padEv = 8;
  const ex0 = Math.max(0, Math.floor(Math.min(hx, tx) - padEv));
  const ex1 = Math.min(cols - 1, Math.ceil(Math.max(hx, tx) + padEv));
  const ey0 = Math.max(0, Math.floor(Math.min(hy, ty) - padEv));
  const ey1 = Math.min(rows - 1, Math.ceil(Math.max(hy, ty) + padEv));
  for (let y = ey0; y <= ey1; y += 1) {
    for (let x = ex0; x <= ex1; x += 1) {
      const rx = x - hx;
      const ry = y - hy;
      const along = -(rx * ev.dx + ry * ev.dy); // positivo detrás de la cabeza
      const perp = rx * -ev.dy + ry * ev.dx;
      const d2 = rx * rx + ry * ry;
      let val = 0;
      if (d2 < 36) val += 0.28 * evBreath * Math.exp(-d2 / 6.5);
      if (along >= 0 && along <= tailLen) {
        const w = 1.6 + 0.14 * along;
        val += 0.22 * evBreath * Math.exp(-along / 11) * Math.exp(-(perp * perp) / (2 * w * w));
      }
      if (val > 0.014) {
        const m = mascaraEstrellas(x / cols, y / rows, pocket);
        const scaled = val * m;
        if (scaled > 0.012) {
          const at = y * cols + x;
          target[at] = Math.min(ESTRELLAS_TECHO_HALO, target[at] + scaled);
        }
      }
    }
  }
  return target;
}

/**
 * El titileo periódico de la vara con ciclos ENTEROS por loop (2..5).
 * @returns {number} 0 (apagada) o el factor que multiplica el tono de la estrella
 */
export function titileo(x, y, seconds) {
  const cadencia = hashNoise(x + 3, y + 7, STARS.semilla);
  const fase = hashNoise(x + 11, y + 5, STARS.semilla + 1) * TAU;
  const [min, max] = STARS.ciclos;
  const ciclos = min + Math.floor(cadencia * (max - min + 1));
  const tw = 0.5 + 0.5 * Math.sin(TAU * ciclos * (seconds / CYCLE_SECONDS) + fase);
  return tw > STARS.puerta ? STARS.base + STARS.ganancia * tw : 0;
}

/** El alfa de una estrella: el mismo smoothstep continuo del lavado sobre `VARA_WASH_FLOOR`. */
function alfaEstrella(tono) {
  const a = Math.min(1, tono / VARA_WASH_FLOOR);
  return a * a * (3 - 2 * a);
}

/**
 * La hoja de estrellas + cúmulos del espacio, en un instante. La construye ENTERA
 * el motor (`varaMaterial`, la puerta con la que la vara hornea su cielo y su lavado).
 */
export function starsSheetAt(c, seconds = stillSeconds(), ventana = SIN_ESPACIO.ventana, ctx = crearCampoEstrellas(c)) {
  const [cols, rows] = [STARS.cols, STARS.rows];
  const field = evaluarCampoEstrellas(ctx, seconds, ventana);
  return varaMaterial(
    VARA, cols, rows, STARS.cell,
    (x, y) => {
      const e = field[y * cols + x];
      return e > 0 ? Math.min(ESTRELLAS_TECHO, vara.baseTone(x + ventana.x, y + ventana.y) + e) : 0;
    },
    true,
    (x, y) => {
      const e = field[y * cols + x];
      return e > 0 ? alfaEstrella(e) : 0;
    },
  );
}

/**
 * Las máscaras de cobertura de la escalera, rasterizadas por el motor a la celda pedida.
 */
function mascarasPeldano(cell, metrics) {
  const blancoYNegro = { palette: ['#000000', '#ffffff'], ground: 0 };
  return metrics.coverage.map((_, step) => rasterize(
    { cols: 1, rows: 1, steps: Uint8Array.of(step), indices: Uint8Array.of(1) }, blancoYNegro, cell,
  ));
}

/**
 * El cuadro de 12 Hz de la capa de estrellas + cúmulos: exactamente el mismo material
 * que `starsSheetAt` (cero píxeles distintos en el mismo instante y ventana).
 */
export function dynamicStars(c, options = {}) {
  const { ventana = SIN_ESPACIO.ventana, ...reticula } = options;
  const grid = { cols: STARS.cols, rows: STARS.rows, cell: STARS.cell, ...reticula };
  if (grid.cols !== STARS.cols || grid.rows !== STARS.rows || grid.cell !== STARS.cell) {
    throw new Error(
      `dynamicStars: la retícula de las estrellas es la del lavado (${STARS.cols} × ${STARS.rows} a celda ${STARS.cell}), no ${grid.cols} × ${grid.rows} a celda ${grid.cell}`,
    );
  }
  const errores = ventanaValida(ventana, { x: STARS.cols, y: STARS.rows });
  if (errores.length) throw new Error(`dynamicStars: ${errores.join(' | ')}`);
  const ctx = crearCampoEstrellas(c);
  const [cols, rows, cell] = [grid.cols, grid.rows, grid.cell];
  const width = cols * cell;
  const height = rows * cell;
  const metrics = sceneMetrics(VARA_SCENE);
  const inks = VARA_SCENE.palette.map((stop) => hexToRgb(stop).map((value) => Math.round(value * 255)));
  const inksFocadas = inks.map((ink) => {
    const l = ink[0] * 0.21 + ink[1] * 0.715 + ink[2] * 0.072;
    return ink.map((value) => Math.round(value * (1 - BAKE.desaturate) + l * BAKE.desaturate));
  });
  const masks = mascarasPeldano(cell, metrics);
  const ground = inks[VARA_SCENE.ground];
  const base = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) base[y * cols + x] = vara.baseTone(x + ventana.x, y + ventana.y);
  }
  const field = new Float32Array(cols * rows);
  const pixels = new Uint8ClampedArray(width * height * 4);
  return {
    pixels,
    width,
    height,
    cols,
    rows,
    cell,
    ventana: { ...ventana },
    estrellas: ctx.list.length,
    update(seconds, focused = false) {
      const tabla = focused ? inksFocadas : inks;
      for (let at = 0; at < pixels.length; at += 4) {
        pixels[at] = ground[0];
        pixels[at + 1] = ground[1];
        pixels[at + 2] = ground[2];
        pixels[at + 3] = 0;
      }
      evaluarCampoEstrellas(ctx, seconds, ventana, field);
      for (let at = 0; at < field.length; at += 1) {
        const e = field[at];
        if (!(e > 0)) continue;
        const x = at % cols;
        const y = (at - x) / cols;
        const amount = Math.min(ESTRELLAS_TECHO, base[at] + e);
        const color = vara.toneColor(amount);
        const step = stepFor(nivelDelMaterial(amount), x, y, 'bayer4');
        if (!step) continue;
        const ink = tabla[compensate(VARA_SCENE, color[0], color[1], color[2], step, metrics)];
        const mask = masks[step];
        const alpha = alfaEstrella(e);
        for (let yy = 0; yy < cell; yy += 1) {
          for (let xx = 0; xx < cell; xx += 1) {
            const p = ((y * cell + yy) * width + x * cell + xx) * 4;
            const m = mask[(yy * cell + xx) * 4];
            pixels[p] = ink[0];
            pixels[p + 1] = ink[1];
            pixels[p + 2] = ink[2];
            pixels[p + 3] = Math.round(m * alpha);
          }
        }
      }
      return this;
    },
  };
}

// ------------------------------------------------------------------ el espacio
/*
 * LA VENTANA Y EL CLIMA — la variante de fondo por espacio
 * (《docs/PROCESO-ESCENAS.md》, §Validación de la dirección, camino recomendado
 * paso 1: «la atmósfera importada acepta parámetros de encuadre sin reescribir
 * su receta»). Un ESPACIO son dos números y un color:
 *
 *   ventana  {x, y} en unidades del mundo (480 × 300). Desplaza de DÓNDE se
 *            muestrea la MISMA hoja: el cielo sigue siendo `baseTone` de la
 *            vara sobre el sobremuestreo 1,6 y el lavado sigue siendo la misma
 *            retícula 480 × 300 con la misma LUT; lo que cambia es la región de
 *            esa hoja que entra en el cuadro. La receta del material no se
 *            toca: no se añade una capa, no se cambia un umbral, no se reescribe
 *            una parada de la paleta.
 *   clima    un hex OSCURO que se mezcla con el ground. Es un tinte, no un color
 *            nuevo: entra por el ground de la viñeta y el de la página, a
 *            `CLIMA_MEZCLA`, y se mide (caso 3 de `check-escenas-variantes`).
 *
 * Los límites los fija la sangre que ya existe, no un número inventado:
 * `paintSky` recorta la hoja en `-width * .24` y el canvas del cielo es 112 %
 * del cuadro con `inset: -6 %`, así que el cuadro lee la hoja desde
 * `crop + bleed` y puede desplazarse hasta que ese recorte toque un borde.
 */

/** La sangre con la que v1 pinta su hoja del cielo (`-width * .24`, v1.mjs:140). */
export const SANGRE_HOJA = 0.24;
/** El canvas del cielo es 112 % del cuadro (`.sky { width/height: 112% }`). */
export const CUADRO_VIVO = 1.12;
/** Y está desplazado un 6 % (`inset: -6 %`), que es la sangre del canvas. */
export const SANGRE_CANVAS = 0.06;
/**
 * La ventana se mide en múltiplos de 4 CELDAS del lavado. No es un capricho de
 * retícula: el paso del bayer4 depende de `(x % 4, y % 4)`, así que un
 * desplazamiento que no sea entero de 4 pondría la lámina horneada y el cuadro
 * del worker de 12 Hz en fases distintas del dither, y el caso i de
 * `check-cards-live` las compara píxel a píxel.
 */
export const VENTANA_CELDAS = 4;
/** Lo que pesa el clima sobre el ground. Es un tinte: 14 % hacia el clima. */
export const CLIMA_MEZCLA = 0.14;

/**
 * La geometría del cuadro sobre la hoja sobremuestreada: el tamaño de la hoja,
 * el del canvas vivo, el recorte con el que el CUADRO lee la hoja y cuánto
 * puede desplazarse ese recorte sin salirse de ella. Es la aritmética de
 * `paintSky`, en un solo sitio para que la página, el registro de espacios y el
 * chequeo no puedan discrepar.
 */
export function skyFrame(width, height) {
  const cell = BAKE.skyCell;
  const sheet = [
    Math.ceil((width * BAKE.overscan) / cell) * cell,
    Math.ceil((height * BAKE.overscan) / cell) * cell,
  ];
  const canvas = [Math.round(width * CUADRO_VIVO), Math.round(height * CUADRO_VIVO)];
  const crop = [Math.round(width * SANGRE_HOJA), Math.round(height * SANGRE_HOJA)];
  const bleed = [Math.round(width * SANGRE_CANVAS), Math.round(height * SANGRE_CANVAS)];
  const recorte = Object.freeze({ left: crop[0] + bleed[0], top: crop[1] + bleed[1], width, height });
  // La holgura de un eje es el mínimo entre lo que sobra por el lado negativo
  // del recorte y lo que sobra por el positivo; en píxeles de la hoja. A
  // unidades del mundo se lleva con el paso real de la hoja (overscan × mundo
  // / ancho de la hoja), que es ~1/3 pero no es exactamente 1/3 porque el
  // número de celdas se redondea hacia arriba.
  const holgura = [
    Math.min(recorte.left, sheet[0] - recorte.left - width),
    Math.min(recorte.top, sheet[1] - recorte.top - height),
  ];
  const eje = (px, world, sheetPx) => Math.floor((px * BAKE.overscan * world) / sheetPx / VENTANA_CELDAS) * VENTANA_CELDAS;
  return Object.freeze({
    sheet: Object.freeze(sheet),
    canvas: Object.freeze(canvas),
    crop: Object.freeze(crop),
    bleed: Object.freeze(bleed),
    recorte,
    ventanaLimite: Object.freeze({
      x: eje(holgura[0], BAKE.grid[0], sheet[0]),
      y: eje(holgura[1], BAKE.grid[1], sheet[1]),
    }),
  });
}

/**
 * El espacio de quien no declara ninguno: el encuadre con el que la escena se
 * horneaba hasta hoy. No es un séptimo espacio del registro —es la ABSENCIA de
 * espacio, y está elegido para que una hoja sin espacio sea byte a byte la de
 * siempre.
 */
export const SIN_ESPACIO = Object.freeze({
  nombre: 'el encuadre de la vara',
  ventana: Object.freeze({ x: 0, y: 0 }),
  clima: null,
});

/** Los errores de una ventana, NOMBRADOS campo por campo. Devuelve la lista en
 * vez de lanzar: el registro quiere poder nombrar todo lo roto de un espacio de
 * una vez. `limite` es `{x, y}` en unidades del mundo (`skyFrame().ventanaLimite`). */
export function ventanaValida(ventana, limite) {
  if (!ventana || !Number.isFinite(ventana.x) || !Number.isFinite(ventana.y)) {
    return ['ventana: tiene que ser {x, y} numérico, en unidades del mundo (480 × 300)'];
  }
  const errores = [];
  for (const eje of ['x', 'y']) {
    const value = ventana[eje];
    if (!Number.isInteger(value)) {
      errores.push(`ventana.${eje}: ${value} no es entero; la ventana se mide en celdas del lavado`);
    } else if (Math.abs(value) > Math.abs(limite[eje])) {
      errores.push(`ventana.${eje}: ${value} se sale del overscan ${BAKE.overscan} — el recorte del cuadro `
        + `sólo puede desplazarse ±${limite[eje]} unidades del mundo dentro de la hoja`);
    } else if (value % VENTANA_CELDAS !== 0) {
      errores.push(`ventana.${eje}: ${value} no es múltiplo de ${VENTANA_CELDAS} celdas; la lámina horneada y la `
        + 'emisión viva caerían en fases distintas del bayer4');
    }
  }
  return errores;
}

/** La ventana validada o un error que dice el campo, el valor y la cota. */
export function ventanaDe(ventana, limite) {
  const errores = ventanaValida(ventana, limite);
  if (errores.length) throw new Error(errores.join(' | '));
  return { x: ventana.x, y: ventana.y };
}

/**
 * El ground del espacio: el del material mezclado con el clima. Con `clima: null`
 * devuelve EXACTAMENTE el ground de la vara, que es lo que hace que un espacio no
 * declarado sea la escena de siempre.
 * @returns {{clima:string|null, rgb:number[], tone:number, mezcla:number}}
 */
export function tinteDe(espacio = SIN_ESPACIO) {
  const clima = espacio?.clima ?? null;
  if (clima === null) {
    return { clima: null, rgb: [...VARA_GROUND_RGB], tone: VARA_GROUND_TONE, mezcla: 0 };
  }
  const rgb = hexToRgb(clima).map((value) => Math.round(value * 255));
  const tintado = VARA_GROUND_RGB.map((value, i) => Math.round(value * (1 - CLIMA_MEZCLA) + rgb[i] * CLIMA_MEZCLA));
  return { clima, rgb: tintado, tone: tone(tintado.map((value) => value / 255)), mezcla: CLIMA_MEZCLA };
}

/** El instante de la pieza en el ciclo propio de la constelación: el cuadro 100
 * del registro de la vara, llevado al ciclo declarado por el modelo. */
export function stillIndex(c) {
  return Math.round((STILL_FRAME / FRAMES) * c.cycle.frames);
}

/** Lectura bilineal de una retícula de tonos (0..1), con clamp en los bordes.
 * La usa la viñeta del modelo, que sigue muestreada de la capa del modelo. */
export function toneAt(grid, x, y, cols, rows) {
  const sx = x < 0 ? 0 : x > cols - 1 ? cols - 1 : x;
  const sy = y < 0 ? 0 : y > rows - 1 ? rows - 1 : y;
  const x0 = Math.floor(sx);
  const y0 = Math.floor(sy);
  const x1 = Math.min(cols - 1, x0 + 1);
  const y1 = Math.min(rows - 1, y0 + 1);
  const tx = sx - x0;
  const ty = sy - y0;
  const top = grid[y0 * cols + x0] * (1 - tx) + grid[y0 * cols + x1] * tx;
  const bottom = grid[y1 * cols + x0] * (1 - tx) + grid[y1 * cols + x1] * tx;
  return top * (1 - ty) + bottom * ty;
}

/**
 * La emisión del material en un instante: el `dynamic` de la vara, en unidades
 * de campo, sobre la retícula del lavado. `emissionPlanes` lo devuelve limpio de
 * halo —el halo es del nodo— y con las tasas de plano ya aplicadas.
 * @param {number} [seconds] el instante del ciclo
 * @returns {Float32Array} dynamic[y * 480 + x]
 */
export function varaField(seconds = stillSeconds()) {
  return emissionPlanes(VARA, seconds, new Float32Array(WASH_WORLD[0] * WASH_WORLD[1]));
}

/** La muestra del cielo del material: el tono base de la vara sobre la ventana
 * sobremuestreada, con el mismo muestreo que hace la vara sobre su propia hoja. */
function skySample(x, y, cols, rows, ventana) {
  return vara.baseTone(
    (x / cols * BAKE.overscan - 0.3) * WASH_WORLD[0] + ventana.x,
    (y / rows * BAKE.overscan - 0.3) * WASH_WORLD[1] + ventana.y,
  );
}

/**
 * La hoja del cielo del material, en un instante. El cielo de la vara no depende
 * del tiempo; se hornea una vez por proceso y por cuadro.
 *
 * La `ventana` no añade ninguna receta: desplaza de DÓNDE se lee `baseTone` de la
 * vara dentro del mismo sobremuestreo. Con `{x: 0, y: 0}` es la hoja de siempre,
 * byte a byte.
 */
export function skySheetAt(width, height, ventana = SIN_ESPACIO.ventana) {
  const cols = Math.ceil((width * BAKE.overscan) / BAKE.skyCell);
  const rows = Math.ceil((height * BAKE.overscan) / BAKE.skyCell);
  return varaMaterial(VARA, cols, rows, BAKE.skyCell, (x, y) => skySample(x, y, cols, rows, ventana));
}

/**
 * La hoja del lavado del material en un instante: `material` del motor de la
 * vara sobre 480 × 300 a celda 3, transparente. La muestra es el TONO que el
 * motor convierte en peldaño —el tono base más la emisión—, y el alfa es el
 * smoothstep continuo de la vara sobre la emisión: ninguna celda se decide en
 * una escalera, pero el peldaño de cada una lo siguen decidiendo el nivel, el
 * bayer4 y la máscara de cobertura.
 * Lo que la `ventana` desplaza es el PUNTO DE LECTURA de la misma retícula: la
 * celda (x, y) del lavado toma el tono y la emisión de la celda (x+dx, y+dy) del
 * campo de la vara. Fuera del campo no hay nada que pintar: alfa 0.
 *
 * @param {number} [seconds] el instante del ciclo
 * @param {Float32Array} [dynamic] la emisión ya calculada, para no calcularla dos veces
 * @param {{x:number, y:number}} [ventana] el desplazamiento de lectura, en celdas
 */
export function washSheetAt(seconds = stillSeconds(), dynamic = varaField(seconds), ventana = SIN_ESPACIO.ventana) {
  const [cols, rows] = BAKE.washGrid;
  const emision = (x, y) => {
    const sx = x + ventana.x;
    const sy = y + ventana.y;
    if (sx < 0 || sy < 0 || sx >= cols || sy >= rows) return 0;
    return dynamic[sy * cols + sx];
  };
  return varaMaterial(
    VARA, cols, rows, BAKE.washCell,
    (x, y) => vara.baseTone(x + ventana.x, y + ventana.y) + emision(x, y),
    true,
    (x, y) => {
      const a = Math.min(1, emision(x, y) / VARA_WASH_FLOOR);
      return a * a * (3 - 2 * a);
    },
  );
}

/** Desatura un 10 % hacia la luma, la mezcla de la `focusedLut` de la vara: la
 * misma luma (0,21 / 0,715 / 0,072) y la misma mezcla que hace ella. */
function desaturated(sheet) {
  const pixels = sheet.pixels.slice();
  for (let i = 0; i < pixels.length; i += 4) {
    const lumaValue = pixels[i] * 0.21 + pixels[i + 1] * 0.715 + pixels[i + 2] * 0.072;
    for (let k = 0; k < 3; k++) pixels[i + k] = Math.round(pixels[i + k] * (1 - BAKE.desaturate) + lumaValue * BAKE.desaturate);
  }
  return { ...sheet, pixels };
}

/**
 * Hornea las hojas de la escena —cielo, lavado y lavado enfocado— más la viñeta.
 * Son las hojas de la vara; la viñeta es la capa aprobada del modelo con el
 * color del ground de la vara.
 * @param {object} c la constelación del catálogo (sólo su viñeta; el fondo ya no
 *   sale de su paleta — disposición del 2026-11-26)
 * @param {{width:number, height:number, espacio?:object}} frame el cuadro de la
 *   pieza y, si lo hay, el ESPACIO: su ventana desplaza el encuadre del cielo y
 *   del lavado; su clima tiñe el ground. Sin espacio es la escena de siempre.
 */
export function bakeLayers(c, { width, height, espacio = SIN_ESPACIO } = {}) {
  const [cols, rows] = BAKE.grid;
  const frame = skyFrame(width, height);
  const ventana = ventanaDe(espacio?.ventana ?? SIN_ESPACIO.ventana, frame.ventanaLimite);
  const tinte = tinteDe(espacio);
  const layers = constellationLayers(c, { cols, rows, index: stillIndex(c) });
  const seconds = stillSeconds();
  const sky = skySheetAt(width, height, ventana);
  const wash = washSheetAt(seconds, undefined, ventana);
  // La capa de estrellas + cúmulos, en la misma retícula que el lavado (campo continuo,
  // contrato del grafo declarativo): la hoja la hornea el motor.
  const stars = starsSheetAt(c, seconds, ventana);
  return {
    sky: { ...sky, transparent: false, base: VARA_GROUND_RGB, ground: VARA_GROUND_TONE },
    wash: { ...wash, transparent: true, base: VARA_GROUND_RGB, ground: VARA_GROUND_TONE },
    focusedWash: { ...desaturated(wash), transparent: true, base: VARA_GROUND_RGB, ground: VARA_GROUND_TONE },
    stars: { ...stars, transparent: true, base: VARA_GROUND_RGB, ground: VARA_GROUND_TONE },
    focusedStars: { ...desaturated(stars), transparent: true, base: VARA_GROUND_RGB, ground: VARA_GROUND_TONE },
    vignette: bakeVignette(layers.vignette, cols, rows, tinte.rgb),
    /** El ground que se pinta en este espacio: el del material teñido por el
     * clima. `base`/`ground` de las hojas siguen siendo la referencia del
     * material, que es lo que miden `sheetStats` y el runner. */
    tinte,
    espacio: {
      nombre: espacio?.nombre ?? SIN_ESPACIO.nombre,
      ventana: { ...ventana },
      clima: tinte.clima,
      mezcla: tinte.mezcla,
      limite: { ...frame.ventanaLimite },
    },
  };
}

/** La viñeta del modelo aprobado —su forma y su hueco para el texto— con el
 * color del ground del espacio: el de la capa base de la vara teñido por el
 * clima (`tinteDe`), como la hace ella. Sin clima es el ground del material. */
function bakeVignette(grid, cols, rows, ground = VARA_GROUND_RGB) {
  const [w, h] = BAKE.vignette;
  const pixels = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const at = (y * w + x) * 4;
      const value = toneAt(grid, (x / w) * cols, (y / h) * rows, cols, rows);
      pixels.set(ground, at);
      pixels[at + 3] = Math.round(clamp01(1 - value) * 255);
    }
  }
  return { pixels, width: w, height: h };
}

/**
 * Desplaza una hoja de `dynamicMaterial` ENTERA DE CELDAS, conservando el
 * relleno cuadrado de cada celda y dejando ceros donde el campo no llega. Es la
 * misma lectura `(x+dx, y+dy)` que hace `washSheetAt`, aplicada al cuadro del
 * worker: así la lámina horneada y la emisión de 12 Hz del mismo espacio son el
 * mismo material desplazado igual, y no dos implementaciones que puedan discrepar.
 */
function desplazarHoja(source, target, cols, rows, cell, dx, dy) {
  const block = cell * 4; // una celda, en una fila de píxeles
  const rowBytes = cols * cell * 4; // una fila de píxeles entera
  const x0 = Math.max(0, -dx);
  const x1 = Math.min(cols, cols - dx);
  target.fill(0);
  if (x1 <= x0) return target;
  // Se recorre por FILA DE CELDAS y, dentro de cada una, por sus `cell` filas de
  // píxeles: `rowBytes` es el paso de una fila de píxeles (ancho × 4), así que
  // recorrer `rows` escribiendo en `y * rowBytes` montaba la hoja sólo en el
  // tercio de arriba, y leer siempre `sy * cell * rowBytes` repetía la primera
  // fila de la celda origen en las tres de destino, que es como desalinear la
  // máscara del peldaño. Cada celda viaja entera: sus `cell` filas, en orden.
  for (let cy = 0; cy < rows; cy++) {
    const sy = cy + dy;
    if (sy < 0 || sy >= rows) continue;
    for (let k = 0; k < cell; k++) {
      const from = (sy * cell + k) * rowBytes;
      target.set(
        source.subarray(from + (x0 + dx) * block, from + (x1 + dx) * block),
        (cy * cell + k) * rowBytes + x0 * block,
      );
    }
  }
  return target;
}

/**
 * El material dinámico de la emisión de 12 Hz: la `dynamicMaterial` de la vara,
 * que es una LUT por peldaño (16 máscaras bayer4 × 2 048 niveles, más su copia
 * desaturada para el foco) y la máscara de cobertura del peldaño en el alfa. La
 * retícula es la del lavado; no es un parámetro: es la retícula de la vara.
 * Con `ventana` desplaza el cuadro que produce la LUT, celda a celda, por la
 * MISMA regla con la que `washSheetAt` hornea el lavado del espacio: el worker no
 * reimplementa el desplazamiento, lo recibe.
 *
 * @param {object} [_constellation] se ignora: el fondo no sale del catálogo
 * @param {{cols?:number, rows?:number, cell?:number, ventana?:{x:number,y:number}}} [options]
 *   la retícula pedida (por defecto, la de la vara) y la ventana del espacio
 */
export function dynamicWash(_constellation, options = {}) {
  const { ventana = SIN_ESPACIO.ventana, ...reticula } = options;
  const grid = { cols: BAKE.washGrid[0], rows: BAKE.washGrid[1], cell: BAKE.washCell, ...reticula };
  if (grid.cols !== WASH_WORLD[0] || grid.rows !== WASH_WORLD[1] || grid.cell !== BAKE.washCell) {
    throw new Error(
      `dynamicWash: la retícula del lavado es la de la vara (${WASH_WORLD[0]} × ${WASH_WORLD[1]} a celda ${BAKE.washCell}), no ${grid.cols} × ${grid.rows} a celda ${grid.cell}`,
    );
  }
  const [cols, rows] = WASH_WORLD;
  const errores = ventanaValida(ventana, { x: cols, y: rows });
  if (errores.length) throw new Error(`dynamicWash: ${errores.join(' | ')}`);
  const field = varaDynamicMaterial(VARA);
  const desplazada = ventana.x === 0 && ventana.y === 0 ? null : new Uint8ClampedArray(field.pixels.length);
  return {
    pixels: desplazada ?? field.pixels,
    width: field.width,
    height: field.height,
    cols,
    rows,
    cell: BAKE.washCell,
    ventana: { ...ventana },
    /** Alimenta la LUT con la emisión del instante. `focused` usa la copia
     * desaturada de la vara, que es el 10 % hacia la luma aprobado. */
    update(seconds, focused = false) {
      field.update(seconds, focused);
      if (desplazada) desplazarHoja(field.pixels, desplazada, cols, rows, BAKE.washCell, ventana.x, ventana.y);
      return this;
    },
  };
}

/** La estadística de una hoja para el informe de la captura. */
export function sheetStats(sheet) {
  const { width, height, pixels } = sheet;
  const transparent = sheet.transparent === true;
  let sum = 0;
  let painted = 0;
  let inkSum = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      const l = luma([pixels[at], pixels[at + 1], pixels[at + 2]]);
      sum += l;
      const a = transparent ? pixels[at + 3] / 255 : 1;
      if (a > 0.02) {
        painted += 1;
        inkSum += a * Math.max(0, (l - sheet.ground * 255) / (255 - sheet.ground * 255));
      }
    }
  }
  return {
    width,
    height,
    cell: transparent ? BAKE.washCell : BAKE.skyCell,
    meanPct: +((sum / (width * height) / 255) * 100).toFixed(3),
    paintedPct: +((painted / (width * height)) * 100).toFixed(3),
    inkPct: +((inkSum / (width * height)) * 100).toFixed(3),
  };
}

/** El anclaje de BAND_EVENT se dice una sola vez por proceso —el worker del
 * hornedo y la página lo cargan cada uno—, con la medida que lo justifica. */
const BAND_EVENT_LOG = 'bake: BAND_EVENT apagado sobre el material importado. '
  + 'El camino del evento del modelo (a lo largo del lance, estela 0,11, σ 0,018) '
  + 'sólo cae sobre la banda del material en 21 de 61 muestras (35 %): no tiene anclaje. '
  + 'La masa que viaja del material importado recorre 650 celdas por ciclo (69 posiciones) '
  + 'y la mide el caso n; la luz que viaja por la figura es la traza aprobada de link-behaviours.';
let bandEventLogged = false;
if (typeof console !== 'undefined' && !bandEventLogged) {
  bandEventLogged = true;
  console.info(BAND_EVENT_LOG);
}
