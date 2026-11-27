#!/usr/bin/env node
/**
 * MEDIDA DE LA CAPA DE ESTRELLAS — el instrumento de `starsSheetAt`.
 * ============================================================================
 * La carta viva hornea ahora una lámina de estrellas (`bake.mjs`: `starsSheetAt`
 * y `dynamicStars`). Este script no forma parte de la escena: mide lo que esa
 * capa es, para poder decirlo con números en vez de con prosa.
 *
 *   node design-studies/constelaciones-candidatas/cards/live/estrellas-medida.mjs Ori
 *   node .../estrellas-medida.mjs Ori --png /tmp/estrellas.png
 *
 * MIDE:
 *   · de dónde salen sus pasos: los colores de la hoja tienen que ser paradas de
 *     la paleta del material importado y los peldaños, de su escalera;
 *   · cuántas estrellas hay, cuántas titilan y qué alfas usa;
 *   · que el cuadro del worker de 12 Hz y la lámina horneada del MISMO instante
 *     son los mismos píxeles (la hoja y la animación no son dos recetas);
 *   · qué le cuesta al campo compuesto (la banda acordada de la casa es 4–6 %);
 *   · y, con `--png`, compone el cuadro para mirarlo.
 */

import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { CARD, constellationFor } from '../data.mjs';
import {
  BAKE, ESTRELLAS_TECHO, STARS, bakeLayers, dynamicStars, titileo, VARA_SCENE, skyFrame,
} from './bake.mjs';
import { stillSeconds } from './depth.mjs';
import { espacioPara } from './espacios.mjs';

const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const at = argv.indexOf(`--${name}`);
  return at > -1 ? argv[at + 1] : fallback;
};
const id = argv[0] && !argv[0].startsWith('--') ? argv[0] : 'Ori';
const png = flag('png', null);
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 16);
const c = constellationFor(id).constellation;
const espacio = espacioPara(id);
const [cols, rows] = BAKE.washGrid;
const cell = BAKE.washCell;
const PARADAS = VARA_SCENE.palette.map((hex) => {
  const n = (i) => parseInt(hex.slice(i, i + 2), 16);
  return `${n(1)},${n(3)},${n(5)}`;
});
const leaves = bakeLayers(c, { width: CARD.width, height: CARD.height, espacio });
const stars = leaves.stars;

// ------------------------------------------------------------------ la hoja
const alfas = new Set();
const colores = new Set();
const peldanos = new Set();
const histogram = stars.histogram.map((count, index) => [index, count]).filter(([, count]) => count);
let painted = 0;
let cells = 0;
let peakCell = 0;
for (let cy = 0; cy < stars.height / cell; cy += 1) {
  for (let cx = 0; cx < stars.width / cell; cx += 1) {
    const at = cy * (stars.width / cell) + cx;
    peldanos.add(stars.steps[at]);
    let lit = 0;
    let lumaSum = 0;
    for (let yy = 0; yy < cell; yy += 1) {
      for (let xx = 0; xx < cell; xx += 1) {
        const p = ((cy * cell + yy) * stars.width + cx * cell + xx) * 4;
        const a = stars.pixels[p + 3];
        alfas.add(a);
        if (a > 0) {
          lit += 1;
          lumaSum += 0.2126 * stars.pixels[p] + 0.7152 * stars.pixels[p + 1] + 0.0722 * stars.pixels[p + 2];
          colores.add(`${stars.pixels[p]},${stars.pixels[p + 1]},${stars.pixels[p + 2]}`);
        }
      }
    }
    if (lit) { cells += 1; painted += lit; }
    if (lit && lumaSum / lit > peakCell) peakCell = lumaSum / lit;
  }
}
const fuera = [...colores].filter((colour) => !PARADAS.includes(colour));
console.log(`estrellas ${id} · espacio ${espacio.nombre} ventana ${espacio.ventana.x},${espacio.ventana.y}`);
console.log(`  hoja ${stars.width}×${stars.height} a celda ${cell} · ${cells} celdas con estrella de ${cols * rows} `
  + `(${((cells / (cols * rows)) * 100).toFixed(2)} %) · ${painted} px pintados (${((painted / (stars.width * stars.height)) * 100).toFixed(2)} %)`);
console.log(`  peldaños de la escalera del material: ${[...peldanos].sort((a, b) => a - b).join(',')} · `
  + `histograma ${histogram.map(([i, n]) => `p${i}:${n}`).join(' ')}`);
console.log(`  ${colores.size} colores${fuera.length ? ` FUERA DEL MATERIAL: ${fuera.join(' | ')}` : ', TODOS paradas de la paleta del material'} · `
  + `${alfas.size} valores de alfa (${[...alfas].sort((a, b) => a - b).join(',')}) · luma máxima de una celda ${peakCell.toFixed(0)}/255`);
console.log(`  sha256 ${sha(stars.pixels)}… (dos procesos, el mismo)`);

// ------------------------------------------------- el titileo y su población
{
  const worker = dynamicStars(c, { ventana: espacio.ventana });
  const cuentas = [];
  for (let s = 0; s < 12; s += 1.5) {
    worker.update(s, false);
    let lit = 0;
    for (let at = 3; at < worker.pixels.length; at += 4) if (worker.pixels[at] > 0) lit += 1;
    cuentas.push(lit);
  }
  console.log(`  titileo: ${worker.estrellas} celdas con polvo · las que pintan en el ciclo van de `
    + `${Math.min(...cuentas)} a ${Math.max(...cuentas)} px (${((Math.min(...cuentas) / painted) * 100).toFixed(1)}–`
    + `${((Math.max(...cuentas) / painted) * 100).toFixed(1)} % de la hoja) · ciclos enteros por loop: `
    + `titileo(3,7,0)=${titileo(3, 7, 0).toFixed(4)} y titileo(3,7,12)=${titileo(3, 7, 12).toFixed(4)}`);
}

// ------------------------------- la hoja horneada y el cuadro del worker, iguales
const worker = dynamicStars(c, { cols, rows, cell, ventana: espacio.ventana }).update(stillSeconds(), false);
let distintos = 0;
let alphaMax = 0;
for (let at = 0; at < worker.pixels.length; at += 4) {
  const a = stars.pixels[at + 3];
  const b = worker.pixels[at + 3];
  if (a !== b) { alphaMax = Math.max(alphaMax, Math.abs(a - b)); distintos += 1; }
  if (a > 0 && (stars.pixels[at] !== worker.pixels[at] || stars.pixels[at + 1] !== worker.pixels[at + 1]
    || stars.pixels[at + 2] !== worker.pixels[at + 2])) distintos += 1;
}
console.log(`  la lámina horneada y el cuadro del worker en el mismo instante: ${distintos === 0 ? 'LOS MISMOS PÍXELES' : `${distintos} px distintos (alfa ±${alphaMax})`} `
  + `· hash hoja ${sha(stars.pixels)}… vs worker ${sha(worker.pixels)}… (los píxeles sin estrella llevan alfa 0 y su color es irrelevante)`);

// ------------------------------------------------------------ el campo compuesto
const frame = skyFrame(CARD.width, CARD.height);
const raw = (s) => sharp(Buffer.from(s.pixels.buffer, s.pixels.byteOffset, s.pixels.length), {
  raw: { width: s.width, height: s.height, channels: 4 },
});
const crop = {
  pixels: new Uint8ClampedArray(frame.recorte.width * frame.recorte.height * 4),
  width: frame.recorte.width,
  height: frame.recorte.height,
};
for (let y = 0; y < crop.height; y += 1) {
  const from = ((frame.recorte.top + y) * leaves.sky.width + frame.recorte.left) * 4;
  crop.pixels.set(leaves.sky.pixels.subarray(from, from + crop.width * 4), y * crop.width * 4);
}
const [gr, gg, gb] = leaves.sky.base;
const vignette = await raw(leaves.vignette).resize({ width: CARD.width, height: CARD.height, kernel: 'lanczos3' }).png().toBuffer();
async function campo({ withStars = true, seconds = null } = {}) {
  const hoja = seconds === null ? stars : dynamicStars(c, { ventana: espacio.ventana }).update(seconds, false);
  const parts = [
    { input: await raw(crop).png().toBuffer(), left: 0, top: 0 },
  ];
  if (withStars) parts.push({ input: await raw(hoja).png().toBuffer(), left: 0, top: 0 });
  parts.push({ input: await raw(leaves.wash).png().toBuffer(), left: 0, top: 0 });
  parts.push({ input: vignette, left: 0, top: 0 });
  const { data, info } = await sharp({
    create: { width: CARD.width, height: CARD.height, channels: 4, background: { r: gr, g: gg, b: gb, alpha: 1 } },
  }).composite(parts).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let total = 0;
  for (let at = 0; at < data.length; at += info.channels) {
    total += 0.2126 * data[at] + 0.7152 * data[at + 1] + 0.0722 * data[at + 2];
  }
  if (png && withStars && seconds === null) {
    await sharp({ create: { width: CARD.width, height: CARD.height, channels: 4, background: { r: gr, g: gg, b: gb, alpha: 1 } } })
      .composite(parts).png().toFile(png);
  }
  return (total / (info.width * info.height) / 255) * 100;
}
const sin = await campo({ withStars: false });
const con = await campo({ withStars: true });
const ciclo = [];
for (let s = 0; s < 12; s += 1.5) ciclo.push(await campo({ seconds: s }));
console.log(`  campo compuesto (cielo + lavado + estrellas + viñeta): ${sin.toFixed(3)} % sin la capa → `
  + `${con.toFixed(3)} % con ella (+${(con - sin).toFixed(3)} pts) · banda acordada de la casa 4–6 % · `
  + `en el ciclo ${Math.min(...ciclo).toFixed(3)}–${Math.max(...ciclo).toFixed(3)} %`);

// ---------------------------------------------------------------- el veredicto
/*
 * La regla que este instrumento vigila, y por la que no es un informe cosmético:
 * la capa ENTERA queda contenida en el peldaño que declara `STARS.peldano` (3 de
 * los cinco de la escalera del motor) y todo píxel pintado es una parada de la
 * paleta del material. El peldaño 4 sobre el cielo de la carta era confeti — y le
 * costaba al plano lejano la nitidez que mide el caso `g` de `check-cards-live`,
 * porque el `blur(0,8px)` de la hoja vectorial no alcanza a un canvas horneado.
 * Y la capa sigue las otras dos reglas de la casa: sale del modelo (los tiers
 * `DUST` de `constellationLayers().sky`, sin `Math.random` ni dither propio) y
 * deja el campo compuesto en la banda acordada de 4–6 %.
 */
const motivos = [];
const peldanosFuera = [...peldanos].filter((step) => step > STARS.peldano).sort((a, b) => a - b);
if (peldanosFuera.length) motivos.push(`pinta peldaños por encima de la banda ${STARS.peldano}: ${peldanosFuera.join(',')}`);
if (fuera.length) motivos.push(`colores fuera de la paleta del material: ${fuera.join(' | ')}`);
if (!(ESTRELLAS_TECHO > 0 && ESTRELLAS_TECHO < 1)) motivos.push(`techo de amount fuera de rango: ${ESTRELLAS_TECHO}`);
if (!(con >= 4 && con <= 6)) motivos.push(`el campo compuesto sale de la banda 4–6 %: ${con.toFixed(3)} %`);
if (!(painted > 0 && cells > 0)) motivos.push('la capa no pinta nada');
console.log(`  veredicto: ${motivos.length ? `FALLA — ${motivos.join(' · ')}`
  : `OK · capa contenida en el peldaño ${STARS.peldano} (peldaños ${[...peldanos].sort((a, b) => a - b).join(',')}) · `
    + `${colores.size} colores, todos paradas del material · techo amount ${ESTRELLAS_TECHO.toFixed(6)} · `
    + `campo ${con.toFixed(3)} % en la banda`}`);
if (motivos.length) process.exitCode = 1;
