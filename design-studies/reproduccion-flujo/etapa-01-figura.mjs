#!/usr/bin/env node
/**
 * ETAPA 0 · SUJETO   +   ETAPA 1 · GEOMETRÍA
 * ============================================================================
 * 《docs/PROCESO-ESCENAS.md》, tabla de etapas:
 *
 *   0 Sujeto     entrada: id del catálogo (88, J2000)   salida: nodos y enlaces
 *                verificación: «conteo contra el dato; ningún trazo inventado»
 *   1 Geometría  entrada: nodos y enlaces + ventana    salida: encuadre,
 *                proyección, plano por nodo, magnitud
 *                verificación: «todos los nodos dentro del cuadro; la figura se
 *                lee a 390»
 *
 * El documento no dice DÓNDE está el catálogo, con qué proyección se pasa de
 * RA/Dec al cuadro, cómo se reparte el plano de cada nodo, de qué sale la
 * magnitud, ni qué significa «dentro del cuadro» ni «se lee a 390». Nada de eso
 * se reimplementa acá: se llama a la derivación que ya existe
 * (`cards/data.mjs`) y se MIDEN sus salidas con las palabras del documento.
 *
 * Uso: timeout 180 node design-studies/reproduccion-flujo/etapa-01-figura.mjs [id]
 */

import { CARD, FIGURA, constellationFor, validateCard } from '../constelaciones-candidatas/cards/data.mjs';
import { destination, figureTransform, groupOf, rateOf } from '../constelaciones-candidatas/cards/live/depth.mjs';

const id = process.argv[2] || 'Boo';
const data = constellationFor(id);
const nodes = data.constellation.nodes;
const links = data.links;

// ── ETAPA 0 · conteo contra el dato -------------------------------------------------
const etapa0 = {
  id,
  abbr: data.abbr,
  nombre: data.name,
  glosa: data.meaning,
  declarados: data.declared,
  derivados: data.counts,
  coincide: data.counts.nodes === data.declared.nodes && data.counts.segments === data.declared.segments,
  validateCard: validateCard(data.constellation),
  // «ningún trazo inventado»: cada enlace une dos nodos del dato y cada nodo
  // aparece en el dato con esa misma coordenada.
  enlacesEntreNodos: links.every((l) => Number.isInteger(l.a) && Number.isInteger(l.b)
    && l.a >= 0 && l.b >= 0 && l.a < nodes.length && l.b < nodes.length && l.a !== l.b),
  // «ningún trazo inventado» también vale para el texto: el título de un nodo es
  // su designación RA/Dec del dato, no un nombre de estrella escrito a mano.
  designacionesRADec: nodes.every((n) => /^RA \d+h \d+m · .*[+\-−]\d+°/.test(n.content.title)),
};

// ── ETAPA 1 · el encuadre y los planos ---------------------------------------------
const f = figureTransform(CARD.width, CARD.height);
const screen = nodes.map((n) => [f.x + n.x * CARD.cols * f.scale, f.y + n.y * CARD.rows * f.scale]);
const dentro = ([x, y]) => x >= 0 && y >= 0 && x <= CARD.width && y <= CARD.height;
const vecinos = nodes.map(() => new Set());
links.forEach((l) => { vecinos[l.a].add(l.b); vecinos[l.b].add(l.a); });

// Reposo y foco: la regla de la casa es que ningún nodo de ningún plano salga del
// marco TAMPOCO cuando la cámara se mueve (`destination` de depth.mjs).
const enReposo = screen.every(dentro);
const foco = nodes.map((node, index) => {
  const group = [...groupOf(index, vecinos.map((s) => [...s]))];
  const cam = destination(index, nodes.map((n) => ({ ...n, world: [n.x * CARD.cols, n.y * CARD.rows] })), new Set(group), CARD.width, CARD.height);
  const pos = nodes.map((n) => {
    const r = rateOf(n.plane);
    const z = 1 + (cam.zoom - 1) * r;
    return [(f.x + n.x * CARD.cols * f.scale) * z + cam.x * r, (f.y + n.y * CARD.rows * f.scale) * z + cam.y * r];
  });
  return { nodo: index, plano: node.plane, fuera: pos.filter(([x, y]) => !dentro([x, y])).length };
});
const enFoco = foco.filter((entry) => entry.fuera > 0);

// Las longitudes que la figura deja, en px de dispositivo, a 1440 y a 390.
const longitudes = (escala) => links.map((l) => {
  const [ax, ay] = screen[l.a];
  const [bx, by] = screen[l.b];
  return Math.hypot(bx - ax, by - ay) * escala;
});
const px1440 = longitudes(1);
const px390 = longitudes(390 / CARD.width);
const etapa1 = {
  mundo: '480 × 300 unidades, 3 px por unidad',
  encuadre: { escala: +f.scale.toFixed(4), offsetX: f.x, offsetY: f.y },
  ventanaFigura: FIGURA,
  planos: nodes.map((n, i) => ({ i, plano: n.plane, mag: +n.magnitude.toFixed(3), px: screen[i].map((v) => Math.round(v)) })),
  conteoPlanos: nodes.reduce((acc, n) => ({ ...acc, [n.plane]: (acc[n.plane] || 0) + 1 }), {}),
  todosDentroReposo: enReposo,
  nodosFueraEnFoco: enFoco,
  enlaceMasCorto: { px1440: +Math.min(...px1440).toFixed(1), px390: +Math.min(...px390).toFixed(1) },
  enlaceMasLargo: { px1440: +Math.max(...px1440).toFixed(1), px390: +Math.max(...px390).toFixed(1) },
  // Un trazo por debajo de 1 px de dispositivo al tercio de su opacidad no está
  // (regla 4 del documento): se reporta el peor enlace de cada escala.
  peorEnlace390: px390.map((v, i) => ({ i, px: +v.toFixed(2) })).sort((a, b) => a.px - b.px)[0],
};

process.stdout.write(`${JSON.stringify({ id, etapa0, etapa1 }, null, 2)}\n`);
