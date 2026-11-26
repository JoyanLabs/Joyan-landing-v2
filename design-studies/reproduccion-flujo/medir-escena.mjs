#!/usr/bin/env node
/**
 * ETAPAS 2 · 3 · 5 · 6 — LAS CAPAS, EL ISOMÉTRICO, LOS ENLACES Y LOS DATOS
 * ============================================================================
 * Todo lo que estas cuatro etapas verifican, medido sobre la escena real con las
 * palabras del documento, y con un informe que NOMBRA la capa que falta:
 *
 *   2 Capas      «las cinco capas presentes; una ausente falla» → cielo, lavado,
 *                figura (3 planos), viñeta, núcleos.
 *   3 Isométrico «la profundidad se ve sin animación; el plano enfocado se
 *                afirma» → pose por plano en reposo y en foco, desenfoque del
 *                lejano, y que el puntero no mueva nada.
 *   5 Enlaces    «la escalera 0,8 / 1,1 / 1,5 px y pulso; ningún enlace
 *                invisible» → trazo efectivo por plano en el DOM pintado.
 *   6 Datos      «nombre, significado, conteos, atribución de la fuente» → el
 *                texto que la página imprimió, contra el dato del catálogo.
 *
 * El documento no dice DÓNDE se lee cada una de estas cosas en la escena viva:
 * las cinco capas no son cinco entradas de `bake.mjs` (la figura y los núcleos los
 * pinta el SVG de la página, no el motor) y la escalera de trazos vive en
 * `design-studies/v1/link-behaviours.mjs`, no en `cards/`. Ver REPRODUCCION.md.
 *
 *   timeout 90 node design-studies/reproduccion-flujo/medir-escena.mjs [id]
 */

import { chromium } from '/home/joshrm/.cache/joyan-motion/node_modules/playwright/index.mjs';
import { CARD, constellationFor } from '../constelaciones-candidatas/cards/data.mjs';

const here = new URL('.', import.meta.url).pathname;
const argv = process.argv.slice(2);
const ID = argv[0] && !argv[0].startsWith('--') ? argv[0] : 'Boo';
const BASE = 'http://127.0.0.1:4403/design-studies/constelaciones-candidatas/cards/live/index.html';
const data = constellationFor(ID);
const nodeTarget = data.constellation.nodes.findIndex((n) => n.plane === 'near');

const REGISTRO = new URL('espacios.mjs', BASE).pathname;
const SHIM = await (await import('node:fs/promises')).readFile(`${here}escena/espacios-shim.mjs`, 'utf8');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: CARD.width, height: CARD.height }, deviceScaleFactor: 1 });
const errores = [];
page.on('pageerror', (e) => errores.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
await page.route((u) => u.pathname === REGISTRO && u.search === '', (route) => route.fulfill({
  status: 200, contentType: 'text/javascript; charset=utf-8', body: SHIM,
}));
await page.goto(`${BASE}?id=${ID}&still=1`, { waitUntil: 'load' });
await page.waitForFunction(() => document.documentElement.dataset.ready === 'true', null, { timeout: 60000 });
await page.evaluate(() => document.fonts.ready);

// ── ETAPA 2 · las cinco capas ------------------------------------------------------
const capas = await page.evaluate(() => {
  const named = (selector) => document.querySelector(selector);
  const painted = (canvas) => {
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    if (!canvas.width || !canvas.height) return null;
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let sum = 0;
    for (let at = 0; at < data.length; at += 4) sum += 0.2126 * data[at] + 0.7152 * data[at + 1] + 0.0722 * data[at + 2];
    return { celdas: data.length / 4, lumaMedia: +(sum / (data.length / 4)).toFixed(2), vacia: sum === 0 };
  };
  const svg = (sel) => {
    const root = document.querySelector(sel);
    if (!root) return null;
    return {
      grupos: root.querySelectorAll('[data-node-plane]').length,
      estrellas: root.querySelectorAll('[data-star]').length,
      nucleos: root.querySelectorAll('circle.core').length,
      anillos: root.querySelectorAll('circle.ring').length,
      halos: root.querySelectorAll('circle.glow').length,
    };
  };
  return {
    cielo: { el: !!named('canvas.sky'), hoja: named('canvas.sky')?.width, pintura: painted(named('canvas.sky')), transform: getComputedStyle(named('.sky-camera')).transform },
    lavado: { el: !!named('canvas.wash'), hoja: named('canvas.wash')?.width, pintura: painted(named('canvas.wash')), transform: getComputedStyle(named('.wash-camera')).transform },
    figura: { el: !!named('svg.lines'), trazos: document.querySelectorAll('svg.lines .links .link').length, viewBox: named('svg.lines')?.getAttribute('viewBox') },
    vineta: { el: !!named('canvas.vignette'), hoja: named('canvas.vignette')?.width, pintura: painted(named('canvas.vignette')) },
    nucleos: svg('svg.node-controls'),
    copia: { el: !!named('.copy') },
  };
});
const cincoCapas = [['cielo', capas.cielo?.el && !capas.cielo?.pintura?.vacia],
  ['lavado', capas.lavado?.el && !capas.lavado?.pintura?.vacia],
  ['figura (3 planos)', capas.figura?.el && capas.nucleos?.grupos === 3 && capas.figura.trazos === data.counts.segments],
  ['viñeta', capas.vineta?.el && !capas.vineta?.pintura?.vacia],
  ['núcleos', (capas.nucleos?.nucleos || 0) === data.counts.nodes]];
const faltantes = cincoCapas.filter(([, ok]) => !ok).map(([nombre]) => nombre);

// ── ETAPA 3 · el isométrico ---------------------------------------------------------
// Primero los enlaces EN REPOSO: medidos ya enfocado, lo que se mide es la atenuación
// del foco (FOCUS_FADE) y no la escalera de la casa.
const planosDeEnlaces = data.links.map((link) => link.plane);
const enlacesReposo = await medirEnlaces(planosDeEnlaces);
const reposo = await page.evaluate(() => ({
  planes: window.__live.planes, transforms: window.__live.transforms, treatment: window.__live.treatment,
}));
// El puntero no mueve nada: se pone sobre un nodo y se vuelve a medir.
const [hx, hy] = await page.evaluate((i) => window.__live.nodes[i].screen, nodeTarget);
await page.mouse.move(hx, hy);
await page.evaluate(() => new Promise((d) => requestAnimationFrame(() => requestAnimationFrame(d))));
const conPuntero = await page.evaluate(() => ({
  planes: window.__live.planes, transforms: window.__live.transforms, hovered: window.__live.hovered,
}));
await page.mouse.move(4, 4);
await page.evaluate((index) => window.__live.seekFocus(index, 1), nodeTarget);
await page.evaluate(() => new Promise((d) => requestAnimationFrame(() => requestAnimationFrame(d))));
const foco = await page.evaluate(() => ({
  planes: window.__live.planes, transforms: window.__live.transforms, treatment: window.__live.treatment,
  focusNode: window.__live.focusNode, focusPlane: window.__live.focusPlane, settled: window.__live.settled,
  backPlane: window.__live.backPlane,
}));
const mismo = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// «Ningún enlace invisible» no se puede juzgar en un solo cuadro: la arista por la
// que corre la señal (`traceEdge`) vale EXACTAMENTE cero en los extremos del ciclo,
// así que en un instante siempre hay un enlace apagado. Se mide el ciclo entero y
// se pregunta si algún enlace se queda apagado siempre.
const ciclo = [];
for (const frame of [0, 60, 120, 180, 240, 300]) {
  await page.goto(`${BASE}?id=${ID}&still=1&frame=${frame}`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.ready === 'true', null, { timeout: 60000 });
  const lectura = await page.evaluate((planes) => {
    const trazo = [...document.querySelectorAll('svg.lines .links .link')];
    const porEnlace = trazo.map((el, index) => ({
      index, plane: planes[index], opacity: Number(el.getAttribute('opacity')),
      width: Number(el.getAttribute('stroke-width')),
    }));
    return {
      frame: window.__live.frameIndex,
      senal: { opacity: Number(document.querySelector('svg.lines .signal')?.getAttribute('opacity') || 0) },
      porEnlace,
      apagados: porEnlace.filter((l) => l.opacity <= 0.01).map((l) => l.index),
      bajoPisoDePercepcion: porEnlace.filter((l) => l.width < 1 && l.opacity < 1 / 3 && l.opacity > 0.01).map((l) => l.index),
    };
  }, planosDeEnlaces);
  ciclo.push(lectura);
}
const porEnlaceACiclo = planosDeEnlaces.map((plane, index) => ({
  index,
  plane,
  opacidades: ciclo.map((l) => l.porEnlace[index]?.opacity ?? null),
  maximo: Math.max(...ciclo.map((l) => l.porEnlace[index]?.opacity ?? 0)),
}));
// Vuelta al cuadro de la pieza para las mediciones que siguen.
await page.goto(`${BASE}?id=${ID}&still=1`, { waitUntil: 'load' });
await page.waitForFunction(() => document.documentElement.dataset.ready === 'true', null, { timeout: 60000 });
await page.evaluate((index) => window.__live.seekFocus(index, 1), nodeTarget);
await page.evaluate(() => new Promise((d) => requestAnimationFrame(() => requestAnimationFrame(d))));

// ── ETAPA 5 · la escalera de los enlaces -------------------------------------------
// El orden de los `path.link` del DOM es el orden del dato, así que el plano se le
// trae del dato y el trazo se mide en el DOM pintado.
async function medirEnlaces(planos) {
  return page.evaluate((planes) => {
    const trazo = [...document.querySelectorAll('svg.lines .links .link')];
    const porPlano = {};
    trazo.forEach((el, index) => {
      const plane = planes[index];
      const width = Number(el.getAttribute('stroke-width'));
      const opacity = Number(el.getAttribute('opacity'));
      const escalar = getComputedStyle(el).vectorEffect;
      (porPlano[plane] ||= []).push({ width, opacity, nonScaling: escalar === 'non-scaling-stroke' });
    });
    const resumen = {};
    for (const [plane, list] of Object.entries(porPlano)) {
      resumen[plane] = {
        trazos: list.length,
        anchoPx: [...new Set(list.map((l) => l.width))].sort((a, b) => a - b),
        opacidad: [...new Set(list.map((l) => +l.opacity.toFixed(3)))].sort((a, b) => a - b),
        // Regla 4: un trazo bajo 1 px de dispositivo al tercio de su opacidad no está.
        invisibles: list.filter((l) => l.width < 1 && l.opacity < 1 / 3).length,
        noEscalado: list.every((l) => l.nonScaling),
      };
    }
    return {
      porPlano: resumen,
      // La escalera que la etapa 5 promete: 0,8 / 1,1 / 1,5 px de lejos a cerca.
      escalera: ['far', 'mid', 'near'].map((p) => resumen[p]?.anchoPx ?? null),
      total: trazo.length,
      pulso: window.__live.links,
      senal: !!document.querySelector('svg.lines .signal'),
    };
  }, planos);
}
const enlacesFoco = await medirEnlaces(planosDeEnlaces);

// ── ETAPA 4 · el dithering ---------------------------------------------------------
// Lo que la etapa 4 dice («`renderFrame` + `rasterize`; paleta de siete tonos»)
// no es lo que la escena viva hace: el dither lo produce `material()` de la vara y
// la retícula la fija `BAKE`. Se mide lo que hay: peldaños usados, valores de alfa
// del lavado (la máscara de cobertura) y que la hoja llegue 1:1 al canvas.
const dither = await page.evaluate(() => {
  const leaf = (sel) => {
    const canvas = document.querySelector(sel);
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    const alfas = new Map();
    const colores = new Map();
    for (let at = 0; at < data.length; at += 4) {
      alfas.set(data[at + 3], (alfas.get(data[at + 3]) || 0) + 1);
      const rgb = `${data[at]},${data[at + 1]},${data[at + 2]}`;
      colores.set(rgb, (colores.get(rgb) || 0) + 1);
    }
    return {
      canvas: [canvas.width, canvas.height],
      alfasDistintos: [...alfas.keys()].sort((a, b) => a - b),
      coloresDistintos: colores.size,
      colorespintados: [...colores.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([rgb, n]) => ({ rgb, pct: +((n / (data.length / 4)) * 100).toFixed(2) })),
    };
  };
  return { cielo: leaf('canvas.sky'), lavado: leaf('canvas.wash'), hojas: window.__live.leaves() };
});

// ── ETAPA 6 · los datos -------------------------------------------------------------
const texto = await page.evaluate(() => ({
  abbr: document.getElementById('abbr')?.textContent?.trim(),
  name: document.getElementById('name')?.textContent?.trim(),
  meaning: document.getElementById('meaning')?.textContent?.trim(),
  counts: document.getElementById('counts')?.textContent?.trim(),
  credit: document.querySelector('.credit')?.textContent?.trim(),
  hint: document.getElementById('hint')?.textContent?.trim(),
  srOnly: document.getElementById('node-help')?.textContent?.trim(),
  ground: getComputedStyle(document.documentElement).getPropertyValue('--ground').trim(),
}));

await browser.close();

const informe = {
  id: ID,
  etapa2_capas: {
    capas: cincoCapas.map(([nombre, ok]) => `${nombre}: ${ok ? 'presente' : 'FALTA'}`),
    faltantes,
    detalle: capas,
    hojas: reposo.transforms && Object.keys(reposo.transforms).length,
  },
  etapa3_isometrico: {
    reposo: { planes: Object.fromEntries(Object.entries(reposo.planes).map(([k, v]) => [k, { treatment: v.treatment, transform: v.transform, filter: v.filter }])) },
    foco: {
      enfocado: foco.focusNode, planoSujeto: foco.focusPlane, settled: foco.settled, planoLejano: foco.backPlane,
      planes: Object.fromEntries(Object.entries(foco.planes).map(([k, v]) => [k, { treatment: v.treatment, transform: v.transform, filter: v.filter, opacity: v.opacity }])),
      camaras: { sky: foco.transforms.skyCamera, wash: foco.transforms.washCamera, figura: foco.transforms.figure },
    },
    punteroNoMueveNada: mismo(reposo.planes, conPuntero.planes) && mismo(reposo.transforms, conPuntero.transforms),
    hoveredSoloIlumina: conPuntero.hovered,
  },
  etapa4_dither: {
    celdaCielo: { celda: dither.hojas.sky.cell, overscan: dither.hojas.sky.overscan, hoja: [dither.hojas.sky.cols, dither.hojas.sky.rows] },
    celdaLavado: { celda: dither.hojas.wash.cell, hoja: [dither.hojas.wash.cols, dither.hojas.wash.rows] },
    hoja1a1: {
      canvasCielo: dither.cielo.canvas,
      hojaCieloEnPx: [dither.hojas.sky.cols * dither.hojas.sky.cell, dither.hojas.sky.rows * dither.hojas.sky.cell],
      canvasLavado: dither.lavado.canvas,
      hojaLavadoEnPx: [dither.hojas.wash.cols * dither.hojas.wash.cell, dither.hojas.wash.rows * dither.hojas.wash.cell],
    },
    alfasDelLavado: dither.lavado.alfasDistintos.length,
    alfasCielo: dither.cielo.alfasDistintos,
    tonosDelCielo: dither.hojas.sky.histogram.filter((c) => c > 0).length,
    tonosDelLavado: dither.hojas.wash.histogram.filter((c) => c > 0).length,
    celdasConPeldanoCielo: dither.hojas.sky.steps,
    celdasConPeldanoLavado: dither.hojas.wash.steps,
    coloresDistintosCielo: dither.cielo.coloresDistintos,
    coloresDistintosLavado: dither.lavado.coloresDistintos,
    muestraColoresCielo: dither.cielo.colorespintados,
    // La «paleta de siete tonos» de la etapa 4: el fondo NO usa la paleta de la
    // casa (siete paradas), usa la rampa del material importado.
    sieteTonosDeLaCasa: dither.cielo.coloresDistintos === 7,
  },
  etapa5_enlaces: {
    reposo: enlacesReposo,
    foco: enlacesFoco,
    ciclo: {
      cuadros: ciclo.map((l) => l.frame),
      // El enlace que la señal recorre vale cero en los extremos del ciclo: en cada
      // cuadro hay uno apagado, y no es el mismo.
      apagadosPorCuadro: ciclo.map((l) => l.apagados),
      senalPorCuadro: ciclo.map((l) => +l.senal.opacity.toFixed(3)),
      enlacesSiempreApagados: porEnlaceACiclo.filter((l) => l.maximo <= 0.01).map((l) => l.index),
      bajoPisoDePercepcion: porEnlaceACiclo.filter((l) => l.maximo > 0.01 && l.maximo < 1 / 3 && l.plane === 'far').map((l) => l.index),
      porEnlace: porEnlaceACiclo,
    },
  },
  etapa6_datos: {
    impreso: texto,
    esperado: { abbr: data.abbr, name: data.name, meaning: data.meaning, counts: `${data.counts.nodes} nodos · ${data.counts.segments} segmentos` },
    coincideConteo: texto.counts?.includes(String(data.counts.nodes)) && texto.counts?.includes(String(data.counts.segments)),
    atribucion: /d3-celestial/.test(texto.credit || '') && /BSD/.test(texto.credit || '') && /J2000/.test(texto.credit || ''),
    sinPromesaDeProducto: !/comprar|contratar|precio|landing|producto/i.test(`${texto.srOnly} ${texto.hint}`),
  },
  erroresDePagina: errores,
};
process.stdout.write(`${JSON.stringify(informe, null, 2)}\n`);
