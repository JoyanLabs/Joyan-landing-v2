#!/usr/bin/env node
/**
 * ETAPA 1 · «LA FIGURA SE LEE A 390» — la verificación que el documento manda
 * ============================================================================
 * 《docs/PROCESO-ESCENAS.md》, etapa 1: verificación «todos los nodos dentro del
 * cuadro; la figura se lee a 390». El documento no dice qué es «leerse», a qué
 * altura es 390, ni dónde se comprueba. Se prueban las dos lecturas posibles:
 *
 *   A) el CUADRO ESTRECHO: la pieza abierta en un viewport de 390 px de ancho
 *      (`capturas/Boo-390-cuadro.png`). Si la página fuese responsiva, la figura
 *      tendría que aparecer entera.
 *   B) la PIEZA REDUCIDA: el cuadro de 1440 × 900 encogido a 390 px de ancho
 *      (`capturas/Boo-390-reducida.png`), que es lo que ve alguien con la página
 *      escalada. Aquí sí se puede preguntar si la figura sobrevive.
 *
 * Además mide el peor enlace y el núcleo más chico a 390 px de ancho, en px de
 * dispositivo, contra la regla 4 del documento (un trazo bajo un píxel de
 * dispositivo al tercio de su opacidad no está).
 *
 *   timeout 90 node design-studies/reproduccion-flujo/leer-a-390.mjs
 */

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { CARD, constellationFor } from '../constelaciones-candidatas/cards/data.mjs';
import { figureTransform } from '../constelaciones-candidatas/cards/live/depth.mjs';
import { ID } from './espacio.mjs';

const here = resolve(fileURLToPath(new URL('.', import.meta.url)));
const data = constellationFor(ID);
const f = figureTransform(CARD.width, CARD.height);
const screen = data.constellation.nodes.map((n) => [f.x + n.x * CARD.cols * f.scale, f.y + n.y * CARD.rows * f.scale]);

// A) ¿el cuadro estrecho es una escena o un recorte del cuadro de 1440?
const rutas = {
  estrecho: resolve(here, 'capturas', `${ID}-390-cuadro.png`),
  reposo: resolve(here, 'capturas', `${ID}-reposo.png`),
  reducida: resolve(here, 'capturas', `${ID}-390-reducida.png`),
};
const [estrecho, reposo] = await Promise.all([readFile(rutas.estrecho), readFile(rutas.reposo)]);

const dimsEstrecho = await sharp(estrecho).metadata();
const recorteBase = await sharp(reposo).extract({ left: 0, top: 0, width: dimsEstrecho.width, height: dimsEstrecho.height })
  .removeAlpha().raw().toBuffer();
const bytesEstrecho = await sharp(estrecho).removeAlpha().raw().toBuffer();
const identicoAlRecorte = Buffer.compare(recorteBase, bytesEstrecho) === 0;

/** Dónde está la tinta de la figura (el x de los nodos) y cuánta luz hay a la
 * izquierda de ese x: si el cuadro estrecho no tiene figura, no hay nada. */
const minXnodo = Math.min(...screen.map(([x]) => x));
async function lumaRegión(ruta, region) {
  const { data, info } = await sharp(ruta).extract(region).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let sum = 0;
  let maxima = 0;
  for (let at = 0; at < data.length; at += info.channels) {
    const l = 0.2126 * data[at] + 0.7152 * data[at + 1] + 0.0722 * data[at + 2];
    sum += l;
    if (l > maxima) maxima = l;
  }
  return { mediaPct: +((sum / (info.width * info.height) / 255) * 100).toFixed(2), maximo: Math.round(maxima) };
}
const izquierdaEstrecho = await lumaRegión(rutas.estrecho, { left: 0, top: 0, width: dimsEstrecho.width, height: dimsEstrecho.height });
const izquierdaCuadro = await lumaRegión(rutas.reposo, { left: 0, top: 0, width: dimsEstrecho.width, height: dimsEstrecho.height });

// B) qué sobrevive al reducir: longitudes y núcleos a 390 px de ancho.
const escala390 = 390 / CARD.width;
const enlaces = data.links.map((l, index) => {
  const [ax, ay] = screen[l.a];
  const [bx, by] = screen[l.b];
  return { index, plane: l.plane, px: Math.hypot(bx - ax, by - ay) * escala390 };
}).sort((a, b) => a.px - b.px);
const nucleos = data.constellation.nodes.map((n, index) => ({
  index, big: n.magnitude >= 0.85,
  diametroPx: (n.magnitude >= 0.85 ? 1.7 : 1.4) * 2 * (CARD.width / CARD.cols) * escala390,
}));

process.stdout.write(`${JSON.stringify({
  id: ID,
  lecturaA_cuadroEstrecho: {
    archivo: rutas.estrecho,
    tamano: [dimsEstrecho.width, dimsEstrecho.height],
    // Si el PNG del viewport de 390 es byte a byte el recorte 0,0 del cuadro de
    // 1440, la página NO se reacomodó: sólo se ve una esquina.
    esExactamenteUnaEsquinaDelCuadro: identicoAlRecorte,
    lumaMediaCuadroEstrecho: izquierdaEstrecho,
    lumaMismaRegionEnElCuadro: izquierdaCuadro,
    minXDeUnNodoEnPx: Math.round(minXnodo),
    veredicto: identicoAlRecorte && minXnodo > dimsEstrecho.width
      ? 'la escena viva no tiene cuadro de 390: abre a 1440 y el viewport estrecho recorta una esquina sin figura'
      : 'el cuadro estrecho muestra algo más que una esquina; hay que mirarlo',
  },
  lecturaB_reducida: {
    archivo: rutas.reducida,
    enlaceMasCorto: { index: enlaces[0].index, plano: enlaces[0].plane, px: +enlaces[0].px.toFixed(2) },
    enlaceMasLargo: { index: enlaces.at(-1).index, plano: enlaces.at(-1).plane, px: +enlaces.at(-1).px.toFixed(2) },
    nucleoMasChico: { ...nucleos.sort((a, b) => a.diametroPx - b.diametroPx)[0], diametroPx: +Math.min(...nucleos.map((n) => n.diametroPx)).toFixed(2) },
    // Regla 4 con la opacidad de la escalera de enlaces (0,55 / 0,75 / 1).
    enlacesBajoPiso: enlaces.filter((e) => e.px < 1).length,
    enlaces390: enlaces.map((e) => +e.px.toFixed(1)),
  },
}, null, 2)}\n`);
