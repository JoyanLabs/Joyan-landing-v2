#!/usr/bin/env node
/**
 * ETAPA 4 · EL RECORTE 2× DE LA BANDA (ver el dithering)
 * ============================================================================
 * 《docs/PROCESO-ESCENAS.md》, etapa 4: «el campo compuesto → peldaños e índices
 * por celda → `renderFrame` + `rasterize`; paleta de siete tonos». La etapa 7
 * pide capturas. El documento NO dice qué recorte hay que mirar para ver el
 * dithering, a qué aumento, con qué resampling, ni cómo se elige la ventana. Los
 * tres números del recorte (240 × 160, ×2, vecino más cercano) y la convención de
 * la ventana (la región al 50 % de su propio pico) están en
 * `cards/live/nebula-compare.mjs`, no en el documento: se toman de ahí.
 *
 *   timeout 90 node design-studies/reproduccion-flujo/recorte-banda.mjs \
 *     [--captura capturas/Boo-reposo.png] [--out capturas/Boo-banda-2x.png]
 *
 * La ventana se calcula sobre la lámina del cielo horneada con EL espacio (lo que
 * el cuadro pinta de la hoja), y el recorte se saca de la captura real, para que
 * lo que se mire sea la escena terminada y no una lámina suelta.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { CARD, constellationFor } from '../constelaciones-candidatas/cards/data.mjs';
import { bakeLayers, skyFrame } from '../constelaciones-candidatas/cards/live/bake.mjs';
import { espacioPara } from '../constelaciones-candidatas/cards/live/espacios.mjs?casa=1';
import { ID, MI_ESPACIO } from './espacio.mjs';

const here = resolve(fileURLToPath(new URL('.', import.meta.url)));
const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const at = argv.indexOf(`--${name}`);
  return at > -1 ? argv[at + 1] : fallback;
};
const CAPTURA = resolve(flag('captura', resolve(here, 'capturas', `${ID}-reposo.png`)));
const OUT = resolve(flag('out', resolve(here, 'capturas', `${ID}-banda-2x.png`)));
const ANCHO = Number(flag('ancho', 240));
const ALTO = Number(flag('alto', 160));
const ZOOM = Number(flag('zoom', 2));
const ALTERNO_ID = flag('contra', null);
const ALTERNO_PNG = flag('captura-contra', null);
const SALIDA_COMPARACION = flag('out-contra', resolve(here, 'capturas', 'banda-2x-comparacion.png'));

const GAP = 2;
const LUMA = [0.2126, 0.7152, 0.0722];
const lumaAt = (p, at) => LUMA[0] * p[at] + LUMA[1] * p[at + 1] + LUMA[2] * p[at + 2];
const frame = skyFrame(CARD.width, CARD.height);

// 1 · la banda del espacio: región al 50 % del pico, sobre la lámina recortada.
function centroDeBanda(sky) {
  const { left, top, width, height } = frame.recorte;
  const step = 2;
  let peak = 0;
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      peak = Math.max(peak, lumaAt(sky.pixels, ((top + y) * sky.width + (left + x)) * 4));
    }
  }
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      if (lumaAt(sky.pixels, ((top + y) * sky.width + (left + x)) * 4) < peak * 0.5) continue;
      sx += x;
      sy += y;
      n += 1;
    }
  }
  if (!n) throw new Error('la lámina del cielo no tiene ninguna celda al 50 % de su pico');
  return { x: Math.round(sx / n), y: Math.round(sy / n) };
}
const leaves = bakeLayers(constellationFor(ID).constellation, {
  width: CARD.width, height: CARD.height, espacio: MI_ESPACIO,
});
const centro = centroDeBanda(leaves.sky);
const recorte = {
  left: Math.max(0, Math.min(CARD.width - ANCHO, centro.x - ANCHO / 2)),
  top: Math.max(0, Math.min(CARD.height - ALTO, centro.y - ALTO / 2)),
};

// 2 · el recorte, ampliado ×2 con vecino más cercano (el del instrumento de la casa).
const png = await readFile(CAPTURA);
const info = await sharp(png).metadata();
if (info.width !== CARD.width || info.height !== CARD.height) {
  throw new Error(`${CAPTURA} es ${info.width}×${info.height}, se esperaba ${CARD.width}×${CARD.height}`);
}
const buffer = await sharp(png)
  .extract({ ...recorte, width: ANCHO, height: ALTO })
  .resize({ width: ANCHO * ZOOM, height: ALTO * ZOOM, kernel: 'nearest' })
  .png()
  .toBuffer();
await mkdir(dirname(OUT), { recursive: true });
await writeFile(OUT, buffer);

// 3 · qué hay en el recorte: los peldaños que realmente se ven y su tinta.
const { data, info: cropInfo } = await sharp(png)
  .extract({ ...recorte, width: ANCHO, height: ALTO })
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const colores = new Map();
let ink = 0;
for (let at = 0; at < data.length; at += cropInfo.channels) {
  const key = `${data[at]},${data[at + 1]},${data[at + 2]}`;
  colores.set(key, (colores.get(key) || 0) + 1);
  ink += Math.max(0, (lumaAt(data, at) - 13) / (255 - 13));
}
const losMasFrecuentes = [...colores.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
const resumen = {
  captura: CAPTURA,
  out: OUT,
  espacio: { id: ID, nombre: MI_ESPACIO.nombre, ventana: MI_ESPACIO.ventana },
  bandaCentroCuadro: centro,
  recorte: { ...recorte, width: ANCHO, height: ALTO, zoom: ZOOM },
  coloresDistintos: colores.size,
  coloresMasFrecuentes: losMasFrecuentes.map(([rgb, count]) => ({ rgb, pct: +((count / (ANCHO * ALTO)) * 100).toFixed(2) })),
  tintaPct: +((ink / (ANCHO * ALTO)) * 100).toFixed(2),
  peldanosCielo: [...new Set(leaves.sky.steps)].sort((a, b) => a - b).join('/'),
};

// 4 · el mismo recorte en una escena APROBADA, para que el dithering se pueda
// comparar a ojo sin cambiar de aumento ni de ventana.
if (ALTERNO_ID && ALTERNO_PNG) {
  const alterno = bakeLayers(constellationFor(ALTERNO_ID).constellation, {
    width: CARD.width, height: CARD.height, espacio: espacioPara(ALTERNO_ID),
  });
  const centroAlterno = centroDeBanda(alterno.sky);
  const recorteAlterno = {
    left: Math.max(0, Math.min(CARD.width - ANCHO, centroAlterno.x - ANCHO / 2)),
    top: Math.max(0, Math.min(CARD.height - ALTO, centroAlterno.y - ALTO / 2)),
  };
  // Los dos recortes se sacan de las LÁMINAS del cielo, no de la captura: en la
  // captura el recorte puede caer sobre la figura o sobre la copia y entonces las
  // dos mitades no estarían mostrando la misma cosa. Es la convención de
  // `cards/live/nebula-compare.mjs` (comparar lámina contra lámina, misma ventana).
  const hojaComoPng = async (sheet) => {
    const { default: sharpLib } = await import('sharp');
    return sharpLib(Buffer.from(sheet.pixels.buffer, sheet.pixels.byteOffset, sheet.pixels.length), {
      raw: { width: sheet.width, height: sheet.height, channels: 4 },
    }).png().toBuffer();
  };
  const enHoja = (r) => ({ left: frame.recorte.left + r.left, top: frame.recorte.top + r.top });
  const [mio, delOtro] = await Promise.all([
    sharp(await hojaComoPng(leaves.sky)).extract({ ...enHoja(recorte), width: ANCHO, height: ALTO })
      .resize({ width: ANCHO * ZOOM, height: ALTO * ZOOM, kernel: 'nearest' }).png().toBuffer(),
    sharp(await hojaComoPng(alterno.sky)).extract({ ...enHoja(recorteAlterno), width: ANCHO, height: ALTO })
      .resize({ width: ANCHO * ZOOM, height: ALTO * ZOOM, kernel: 'nearest' }).png().toBuffer(),
  ]);
  // Las mismas cifras en los dos recortes: mirar sin números es una opinión.
  async function estadisticosDeHoja(sheet, r) {
    const at0 = ((frame.recorte.top + r.top) * sheet.width + (frame.recorte.left + r.left)) * 4;
    const colores = new Map();
    let tintaSum = 0;
    for (let row = 0; row < ALTO; row += 1) {
      for (let col = 0; col < ANCHO; col += 1) {
        const at = at0 + (row * sheet.width + col) * 4;
        const rgb = `${sheet.pixels[at]},${sheet.pixels[at + 1]},${sheet.pixels[at + 2]}`;
        colores.set(rgb, (colores.get(rgb) || 0) + 1);
        tintaSum += Math.max(0, (lumaAt(sheet.pixels, at) - 13) / (255 - 13));
      }
    }
    return {
      coloresDistintos: colores.size,
      tintaPct: +((tintaSum / (ANCHO * ALTO)) * 100).toFixed(2),
      masFrecuente: [...colores.entries()].sort((a, b) => b[1] - a[1])[0]?.[0],
    };
  }
  const junta = await sharp({
    create: { width: ANCHO * ZOOM * 2 + GAP, height: ALTO * ZOOM, channels: 3, background: '#04070a' },
  })
    .composite([
      { input: mio, left: 0, top: 0 },
      { input: delOtro, left: ANCHO * ZOOM + GAP, top: 0 },
    ])
    .png()
    .toBuffer();
  await mkdir(dirname(SALIDA_COMPARACION), { recursive: true });
  await writeFile(SALIDA_COMPARACION, junta);
  resumen.comparacion = {
    archivo: SALIDA_COMPARACION,
    izquierda: `${ID} · ${MI_ESPACIO.nombre} · ventana ${MI_ESPACIO.ventana.x},${MI_ESPACIO.ventana.y} · recorte ${recorte.left},${recorte.top}`,
    derecha: `${ALTERNO_ID} · ${espacioPara(ALTERNO_ID).nombre} · ventana ${espacioPara(ALTERNO_ID).ventana.x},${espacioPara(ALTERNO_ID).ventana.y} · recorte ${recorteAlterno.left},${recorteAlterno.top}`,
    capturaDerecha: ALTERNO_PNG,
    estadisticosIzquierda: await estadisticosDeHoja(leaves.sky, recorte),
    estadisticosDerecha: await estadisticosDeHoja(alterno.sky, recorteAlterno),
    peldanosAlterno: [...new Set(alterno.sky.steps)].sort((a, b) => a - b).join('/'),
  };
}

process.stdout.write(`${JSON.stringify(resumen, null, 2)}\n`);
