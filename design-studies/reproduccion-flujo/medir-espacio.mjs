#!/usr/bin/env node
/**
 * ETLAPA 1 · MEDIR UN ESPACIO ANTES DE DECLARARLO
 * ============================================================================
 * 《docs/PROCESO-ESCENAS.md》 dice que un espacio es «ventana (dónde mira la hoja
 * sobremuestreada del material importado) y clima (tinte del ground al 14 %)» y
 * que hay que declarar uno por constelación, pero NO dice cómo se elige la
 * ventana ni con qué se comprueba. Este script es el instrumento que hace falta
 * para responder esa pregunta sin adivinar: para cada ventana candidate informa
 *
 *   · dónde cae el centro de la BANDA dentro del cuadro (región al 50 % de su
 *     propio pico, la convención que la casa usa para la banda);
 *   a qué distancia queda de las seis bandas ya registradas (dos espacios que
 *     ponen la banda en el mismo sitio no son dos espacios);
 *   · el campo del cuadro compuesto (4–6 % es la banda acordada del documento) y
 *     cuánto lo mueve el clima tomado solo.
 *
 * La elección se hace en dos tiempos, porque hornear es caro:
 *   1 PREDICCIÓN  el tono continuo de la vara (`baseTone`) sobre el dominio que
 *     el cuadro recorta de la hoja. Cien mil muestras en un segundo; sirve para
 *     descartar.
 *   2 HORNEADO    las candidatas finalistas se hornean de verdad con `bakeLayers`
 *     y se miden sobre la lámina del cielo recortada, que es lo que el cuadro
 *     pinta.
 *
 * Uso (desde la raíz del repo):
 *   timeout 180 node design-studies/reproduccion-flujo/medir-espacio.mjs \
 *     --id Boo --candidatos "-120,0;-80,40;0,-80" --clima '#1B2118'
 */

import { EMISSIONS } from '../v1/hero-field.mjs';
import { CARD, constellationFor } from '../constelaciones-candidatas/cards/data.mjs';
import { BAKE, bakeLayers, skyFrame } from '../constelaciones-candidatas/cards/live/bake.mjs';
import { ESPACIOS, IDS_ESPACIOS } from '../constelaciones-candidatas/cards/live/espacios.mjs';

const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const at = argv.indexOf(`--${name}`);
  return at > -1 ? argv[at + 1] : fallback;
};
const ID = flag('id', 'Boo');
const CLIMA = flag('clima', null);
const CANDIDATOS = (flag('candidatos', '') || '')
  .split(';')
  .map((pair) => pair.trim())
  .filter(Boolean)
  .map((pair) => {
    const [x, y] = pair.split(',').map(Number);
    return { x, y };
  });

const LUMA = [0.2126, 0.7152, 0.0722];
const lumaAt = (pixels, at) => LUMA[0] * pixels[at] + LUMA[1] * pixels[at + 1] + LUMA[2] * pixels[at + 2];
const frame = skyFrame(CARD.width, CARD.height);
const vara = EMISSIONS.dark;

// ------------------------------------------------------------------ el recorte
/* El recorte con el que el cuadro lee la hoja sobremuestreada (`skyFrame`), y el
 * dominio del mundo que corresponde a cada píxel de ese recorte. Es la aritmética
 * de `skySample` de `bake.mjs`, leída, no reescrita: aquí sólo se usa para
 * PREGUNTARLE al material dónde está su banda. */
function dominioMundo() {
  const { left, top, width, height } = frame.recorte;
  const cols = Math.ceil((CARD.width * BAKE.overscan) / BAKE.skyCell);
  const rows = Math.ceil((CARD.height * BAKE.overscan) / BAKE.skyCell);
  return (px, py, ventana) => [
    ((left + px) / cols * BAKE.overscan - 0.3) * BAKE.grid[0] + ventana.x,
    ((top + py) / rows * BAKE.overscan - 0.3) * BAKE.grid[1] + ventana.y,
  ];
}

/** El centro de la banda de una retícula de luma: región al 50 % del pico, en
 * fracciones del cuadro. La misma convención que la casa usa para su banda. */
function centroBandaDe(valores, width, height, step = 3) {
  let peak = 0;
  for (let at = 0; at < valores.length; at += step) peak = Math.max(peak, valores[at]);
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      if (valores[y * width + x] < peak * 0.5) continue;
      sx += x;
      sy += y;
      n += 1;
    }
  }
  if (!n) throw new Error('centroBanda: ninguna celda al 50 % del pico');
  return { u: sx / n / width, v: sy / n / height, cells: n, peak };
}

/** PREDICCIÓN: el tono continuo de la vara sobre el recorte, sin dither. */
function bandaPrevista(ventana) {
  const dominio = dominioMundo();
  const step = 4;
  const w = Math.floor(CARD.width / step);
  const h = Math.floor(CARD.height / step);
  const valores = new Float64Array(w * h);
  for (let j = 0; j < h; j += 1) {
    for (let i = 0; i < w; i += 1) {
      const [x, y] = dominio(i * step, j * step, ventana);
      valores[j * w + i] = vara.baseTone(x, y);
    }
  }
  return centroBandaDe(valores, w, h, 1);
}

/** La luma de la lámina del cielo recortada, en coordenadas del cuadro. */
function lumaCieloRecortada(sky) {
  const { left, top, width, height } = frame.recorte;
  if (left + width > sky.width || top + height > sky.height) {
    throw new Error(`el recorte ${left},${top} ${width}×${height} no cabe en la hoja ${sky.width}×${sky.height}`);
  }
  const step = 3;
  const w = Math.floor(width / step);
  const h = Math.floor(height / step);
  const valores = new Float64Array(w * h);
  for (let j = 0; j < h; j += 1) {
    for (let i = 0; i < w; i += 1) {
      valores[j * w + i] = lumaAt(sky.pixels, ((top + j * step) * sky.width + (left + i * step)) * 4);
    }
  }
  return { valores, w, h };
}

/** El campo del cuadro compuesto (cielo + lavado + viñeta sobre el ground), sin
 * la figura: lo que el espacio cambia. Mismo orden de pintado que la página. */
async function campoCompuesto(leaves) {
  const { default: sharp } = await import('sharp');
  const [gr, gg, gb] = leaves.sky.base;
  const { left, top, width, height } = frame.recorte;
  const crop = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const from = ((top + y) * leaves.sky.width + left) * 4;
    crop.set(leaves.sky.pixels.subarray(from, from + width * 4), y * width * 4);
  }
  const raw = (source, w, h) => sharp(Buffer.from(source.buffer, source.byteOffset, source.length), {
    raw: { width: w, height: h, channels: 4 },
  });
  const vignette = await raw(leaves.vignette.pixels, leaves.vignette.width, leaves.vignette.height)
    .resize({ width: CARD.width, height: CARD.height, kernel: 'lanczos3' })
    .png()
    .toBuffer();
  const { data, info } = await sharp({
    create: { width: CARD.width, height: CARD.height, channels: 4, background: { r: gr, g: gg, b: gb, alpha: 1 } },
  })
    .composite([
      { input: await raw(crop, width, height).png().toBuffer(), left: 0, top: 0 },
      { input: await raw(leaves.wash.pixels, leaves.wash.width, leaves.wash.height).png().toBuffer(), left: 0, top: 0 },
      { input: vignette, left: 0, top: 0 },
    ])
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let sum = 0;
  let red = 0;
  let blue = 0;
  for (let at = 0; at < data.length; at += info.channels) {
    sum += lumaAt(data, at);
    red += data[at];
    blue += data[at + 2];
  }
  const n = info.width * info.height;
  return { meanPct: (sum / n / 255) * 100, sesgoRojoAzul: (red - blue) / n };
}

/** Lo que mide una ventana: banda prevista, banda horneada, campo. */
async function medir(ventana, clima, catalogue) {
  const espacio = { nombre: 'candidata', ventana, clima };
  const leaves = bakeLayers(catalogue, { width: CARD.width, height: CARD.height, espacio });
  const { valores, w, h } = lumaCieloRecortada(leaves.sky);
  const banda = centroBandaDe(valores, w, h, 1);
  const campo = await campoCompuesto(leaves);
  const sinClima = clima === null ? campo : await campoCompuesto(bakeLayers(catalogue, {
    width: CARD.width, height: CARD.height, espacio: { ...espacio, clima: null },
  }));
  return {
    ventana,
    clima,
    bandaPrevista: { u: +bandaPrevista(ventana).u.toFixed(3), v: +bandaPrevista(ventana).v.toFixed(3) },
    banda: { u: +banda.u.toFixed(3), v: +banda.v.toFixed(3), celdas: banda.cells },
    campoPct: +campo.meanPct.toFixed(2),
    deltaClimaPct: +((campo.meanPct / sinClima.meanPct - 1) * 100).toFixed(2),
    peldanosCielo: [...new Set(leaves.sky.steps)].sort((a, b) => a - b).join('/'),
  };
}

const distance = (a, b) => Math.hypot((a.u - b.u) * CARD.width, (a.v - b.v) * CARD.height);

const catalogue = constellationFor(ID).constellation;
console.log(`## referencia · los seis espacios registrados (${IDS_ESPACIOS.join(', ')})`);
const registradas = [];
for (const id of IDS_ESPACIOS) {
  const m = await medir(ESPACIOS[id].ventana, ESPACIOS[id].clima, catalogue);
  registradas.push({ id, ...m });
  console.log(`  ${id.padEnd(4)} ${ESPACIOS[id].nombre.padEnd(14)} ventana ${String(ESPACIOS[id].ventana.x).padStart(4)},${String(ESPACIOS[id].ventana.y).padStart(4)}`
    + ` · banda (${m.banda.u.toFixed(3)}, ${m.banda.v.toFixed(3)}) · campo ${m.campoPct.toFixed(2)} % · Δ clima ${m.deltaClimaPct.toFixed(2)} %`);
}

console.log(`\n## candidatas para ${ID}`);
const filas = [];
for (const ventana of CANDIDATOS) {
  const m = await medir(ventana, CLIMA, catalogue);
  // La predicción sirve para ver si el instrumento de bolsillo habría bastado.
  m.errorPrediccionPx = Math.round(distance(m.bandaPrevista, m.banda));
  m.minRegistrada = Math.min(...registradas.map((r) => Math.round(distance(m.banda, r.banda))));
  m.minRegistradaId = registradas
    .map((r) => ({ id: r.id, d: distance(m.banda, r.banda) }))
    .sort((a, b) => a.d - b.d)[0].id;
  filas.push(m);
  console.log(`  ventana ${String(ventana.x).padStart(4)},${String(ventana.y).padStart(4)}`
    + ` · banda (${m.banda.u.toFixed(3)}, ${m.banda.v.toFixed(3)}) · predicción ±${m.errorPrediccionPx} px`
    + ` · más cerca de ${m.minRegistradaId} a ${m.minRegistrada} px · campo ${m.campoPct.toFixed(2)} % · Δ clima ${m.deltaClimaPct.toFixed(2)} %`
    + ` · peldaños ${m.peldanosCielo}`);
}
process.stdout.write(`${JSON.stringify({ id: ID, clima: CLIMA, registradas, candidatas: filas }, null, 2)}\n`);
