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
 *   a qué distancia queda de las bandas ya registradas (dos espacios que
 *     ponen la banda en el mismo sitio no son dos espacios);
 *   · el campo del cuadro compuesto (4–6 % es la banda acordada del documento) y
 *     cuánto lo mueve el clima tomado solo.
 *
 * Y desde la corrección de la dirección (REPRODUCCION.md §6, veredicto sobre
 * «el surco»), tres cosas más que un número puede exigir y un ojo sólo confirmar:
 *
 *   EL TERCIO DERECHO TIENE QUE TENER CAMPO
 *     la versión rechazada tenía la figura entera flotando sobre negro: de
 *     x ≈ 72 % hacia la derecha no había campo. Se mide la TINTA del recorte
 *     x 70–95 % × y 12–86 % del cuadro sobre el FONDO COMPUESTO (cielo + lavado
 *     + viñeta sobre el ground, sin la figura: la figura no puede taparse el
 *     propio vacío), con la misma convención de tinta del recorte 2× de la casa
 *     (`max(0,(luma−13)/(255−13))`). La barra NO es un número inventado: es la
 *     que logra Ori, aprobada, en SU recorte equivalente, medida por el mismo
 *     instrumento en la misma corrida.
 *   LA BANDA TIENE QUE CRUZAR POR DETRÁS DE LA FIGURA
 *     «por detrás» es geométrico: el bolsillo de la copia queda a la izquierda
 *     y la figura vive en `FIGURA` de `cards/data.mjs` (x 0,50–0,96 · y 0,12–0,86).
 *     Se pide que el centro de la banda caiga dentro del bolsillo y que al menos
 *     la mitad de la región de banda esté dentro.
 *   LA BANDA NO PUEDE ESTAR FLACA EN SU PROPIO PICO
 *     el recorte 240 × 160 centrado en la banda, medido sobre la LÁMINA del cielo
 *     (lámina contra lámina, la convención de `cards/live/nebula-compare.mjs` y de
 *     `recorte-banda.mjs`), con la barra de Ori otra vez.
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
 *
 *   timeout 180 node design-studies/reproduccion-flujo/medir-espacio.mjs \
 *     --id Boo --clima '#1B2118' --grilla -140,-88,140,88,24 --sin-clima --compact
 *
 *   --grilla x0,y0,x1,y1,paso  barre el dominio de ventanas con ese paso (para
 *     criba; la decisión final se toma con `--candidatos` y el horneado exacto).
 *   --sin-clima              no hornea la variante sin clima (ahorra un horneado
 *     por candidata en la criba; el Δ del clima se mide en la final).
 *   --compact                no vuelca el JSON completo (sólo la tabla).
 *   --excluir id             ids del registro que no cuentan para la separación
 *     (por defecto el `--id` que se está midiendo: la ventana vieja del propio
 *     candidato no es una banda ajena que haya que esquivar).
 */

import { EMISSIONS } from '../v1/hero-field.mjs';
import { CARD, FIGURA, constellationFor } from '../constelaciones-candidatas/cards/data.mjs';
import { BAKE, bakeLayers, skyFrame, ventanaValida } from '../constelaciones-candidatas/cards/live/bake.mjs';
import { ESPACIOS, IDS_ESPACIOS } from '../constelaciones-candidatas/cards/live/espacios.mjs';

const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const at = argv.indexOf(`--${name}`);
  return at > -1 ? argv[at + 1] : fallback;
};
const has = (name) => argv.includes(`--${name}`);
const ID = flag('id', 'Boo');
const CLIMA = flag('clima', null);
const SIN_CLIMA = has('sin-clima');
const COMPACTO = has('compact');
const EXCLUIR = (flag('excluir', ID) || '').split(',').map((s) => s.trim()).filter(Boolean);
/** El paso con que se exige la separación de bandas y el que fija la fase del dither. */
const BANDA_MIN_PX = 48;
const CAMPO_MIN = 4;
const CAMPO_MAX = 6;
const CLIMA_MAX_DELTA = 6;
/** El recorte del tercio derecho que mató la versión actual, y el de banda de la casa. */
const TERCIO = Object.freeze({ x0: 0.70, x1: 0.95, y0: 0.12, y1: 0.86 });
const RECORTE_BANDA = Object.freeze({ width: 240, height: 160 });
/** Al menos la mitad de la región de banda tiene que caer en el bolsillo de la figura. */
const BANDA_DENTRO_MIN = 0.5;

const parseVentanas = (texto) => texto.split(';').map((pair) => pair.trim()).filter(Boolean)
  .map((pair) => {
    const [x, y] = pair.split(',').map(Number);
    return { x, y };
  });

let CANDIDATOS = parseVentanas(flag('candidatos', '') || '');
const GRILLA = flag('grilla', null);
if (GRILLA) {
  const [x0, y0, x1, y1, paso] = GRILLA.split(',').map(Number);
  for (let x = x0; x <= x1; x += paso) {
    for (let y = y0; y <= y1; y += paso) CANDIDATOS.push({ x, y });
  }
}

const LUMA = [0.2126, 0.7152, 0.0722];
const lumaAt = (pixels, at) => LUMA[0] * pixels[at] + LUMA[1] * pixels[at + 1] + LUMA[2] * pixels[at + 2];
/** La tinta de la casa para un recorte: luma sobre el suelo, sin negativos. */
const tintaDe = (luma) => Math.max(0, (luma - 13) / (255 - 13));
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
 * fracciones del cuadro. La misma convención que la casa usa para la banda.
 * `region` devuelve además el mapa de qué celdas están en la banda, para poder
 * preguntar SI ESA REGIÓN CRUZA el bolsillo de la figura. */
function centroBandaDe(valores, width, height, step = 3) {
  let peak = 0;
  for (let at = 0; at < valores.length; at += step) peak = Math.max(peak, valores[at]);
  let sx = 0;
  let sy = 0;
  let n = 0;
  const enBanda = new Uint8Array(valores.length);
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      if (valores[y * width + x] < peak * 0.5) continue;
      enBanda[y * width + x] = 1;
      sx += x;
      sy += y;
      n += 1;
    }
  }
  if (!n) throw new Error('centroBanda: ninguna celda al 50 % del pico');
  return { u: sx / n / width, v: sy / n / height, cells: n, peak, enBanda, grid: [width, height] };
}

/** Qué parte de la región de banda cae dentro del bolsillo de la FIGURA. La
 * región viene en la retícula en que se midió la lámina (`banda.grid`), así que
 * el bolsillo se lleva a esa misma retícula: comparar fracciones contra índices
 * es la forma fácil de que «detrás de la figura» salga siempre falso. */
function bandaTrasFigura(banda) {
  const { enBanda, grid } = banda;
  const [w, h] = grid;
  const x0 = Math.floor(FIGURA.x0 * w);
  const x1 = Math.min(w - 1, Math.ceil(FIGURA.x1 * w) - 1);
  const y0 = Math.floor(FIGURA.y0 * h);
  const y1 = Math.min(h - 1, Math.ceil(FIGURA.y1 * h) - 1);
  let dentro = 0;
  let total = 0;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (!enBanda[y * w + x]) continue;
      total += 1;
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1) dentro += 1;
    }
  }
  const centroDentro = banda.u >= FIGURA.x0 && banda.u <= FIGURA.x1 && banda.v >= FIGURA.y0 && banda.v <= FIGURA.y1;
  const proporcion = total ? dentro / total : 0;
  return {
    bolsillo: [FIGURA.x0, FIGURA.y0, FIGURA.x1, FIGURA.y1],
    dentro: +proporcion.toFixed(3),
    centroDentro,
    pasa: centroDentro && proporcion >= BANDA_DENTRO_MIN,
  };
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

/** El recorte 240 × 160 centrado en la banda, sobre la LÁMINA del cielo: lámina
 * contra lámina, como `recorte-banda.mjs` y `cards/live/nebula-compare.mjs`. */
function recorteDeBanda(sky, banda) {
  const { width: W, height: H } = RECORTE_BANDA;
  const centro = { x: Math.round(banda.u * CARD.width), y: Math.round(banda.v * CARD.height) };
  const left = Math.max(0, Math.min(CARD.width - W, centro.x - W / 2));
  const top = Math.max(0, Math.min(CARD.height - H, centro.y - H / 2));
  const colores = new Map();
  let tintaSum = 0;
  for (let row = 0; row < H; row += 1) {
    for (let col = 0; col < W; col += 1) {
      const at = ((frame.recorte.top + top + row) * sky.width + (frame.recorte.left + left + col)) * 4;
      const rgb = `${sky.pixels[at]},${sky.pixels[at + 1]},${sky.pixels[at + 2]}`;
      colores.set(rgb, (colores.get(rgb) || 0) + 1);
      tintaSum += tintaDe(lumaAt(sky.pixels, at));
    }
  }
  return {
    left, top, ...RECORTE_BANDA,
    tintaPct: +((tintaSum / (W * H)) * 100).toFixed(2),
    coloresDistintos: colores.size,
  };
}

/** El campo del cuadro compuesto (cielo + lavado + viñeta sobre el ground), sin
 * la figura: lo que el espacio cambia. Mismo orden de pintado que la página.
 * En la misma pasada mide el RECORTE DEL TERCIO DERECHO, que es la pregunta que
 * la dirección hizo: «de x ≈ 72 % hacia la derecha no hay campo». */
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
  const [dx0, dx1] = [Math.round(TERCIO.x0 * info.width), Math.round(TERCIO.x1 * info.width)];
  const [dy0, dy1] = [Math.round(TERCIO.y0 * info.height), Math.round(TERCIO.y1 * info.height)];
  let sum = 0;
  let red = 0;
  let blue = 0;
  let tercioSum = 0;
  let tercioN = 0;
  let tercioTinta = 0;
  for (let y = 0; y < info.height; y += 1) {
    const enTercio = y >= dy0 && y < dy1;
    for (let x = 0; x < info.width; x += 1) {
      const at = (y * info.width + x) * info.channels;
      const l = lumaAt(data, at);
      sum += l;
      red += data[at];
      blue += data[at + 2];
      if (enTercio && x >= dx0 && x < dx1) {
        tercioN += 1;
        tercioSum += l;
        tercioTinta += tintaDe(l);
      }
    }
  }
  const n = info.width * info.height;
  return {
    meanPct: (sum / n / 255) * 100,
    sesgoRojoAzul: (red - blue) / n,
    tercioDerecho: {
      recorte: [dx0, dy0, dx1 - dx0, dy1 - dy0],
      tintaPct: tercioN ? +((tercioTinta / tercioN) * 100).toFixed(2) : 0,
      meanPct: tercioN ? +((tercioSum / tercioN / 255) * 100).toFixed(2) : 0,
    },
  };
}

/** Lo que mide una ventana: banda prevista, banda horneada, campo. */
async function medir(ventana, clima, catalogue) {
  const espacio = { nombre: 'candidata', ventana, clima };
  const leaves = bakeLayers(catalogue, { width: CARD.width, height: CARD.height, espacio });
  const { valores, w, h } = lumaCieloRecortada(leaves.sky);
  const banda = centroBandaDe(valores, w, h, 1);
  const campo = await campoCompuesto(leaves);
  const sinClima = clima === null || SIN_CLIMA
    ? null
    : await campoCompuesto(bakeLayers(catalogue, {
      width: CARD.width, height: CARD.height, espacio: { ...espacio, clima: null },
    }));
  return {
    ventana,
    clima,
    bandaPrevista: { u: +bandaPrevista(ventana).u.toFixed(3), v: +bandaPrevista(ventana).v.toFixed(3) },
    banda: { u: +banda.u.toFixed(3), v: +banda.v.toFixed(3), celdas: banda.cells },
    bandaTrasFigura: bandaTrasFigura(banda),
    recorteBanda: recorteDeBanda(leaves.sky, banda),
    tercioDerecho: campo.tercioDerecho,
    campoPct: +campo.meanPct.toFixed(2),
    gridBanda: [w, h],
    deltaClimaPct: sinClima ? +((campo.meanPct / sinClima.meanPct - 1) * 100).toFixed(2) : null,
    peldanosCielo: [...new Set(leaves.sky.steps)].sort((a, b) => a - b).join('/'),
  };
}

const distance = (a, b) => Math.hypot((a.u - b.u) * CARD.width, (a.v - b.v) * CARD.height);

const catalogue = constellationFor(ID).constellation;
const IDS_REFERENCIA = IDS_ESPACIOS.filter((id) => !EXCLUIR.includes(id));
console.log(`## referencia · los ${IDS_REFERENCIA.length} espacios registrados (${IDS_REFERENCIA.join(', ')})`
  + (EXCLUIR.length ? ` · se excluye de la separación: ${EXCLUIR.join(', ')}` : ''));
console.log(`   barra de campo en el tercio derecho y de tinta de banda: LO QUE LOGRA Ori en el mismo recorte, medido acá`);
const registradas = [];
for (const id of IDS_REFERENCIA) {
  const m = await medir(ESPACIOS[id].ventana, ESPACIOS[id].clima, catalogue);
  registradas.push({ id, ...m });
  console.log(`  ${id.padEnd(4)} ${ESPACIOS[id].nombre.padEnd(14)} ventana ${String(ESPACIOS[id].ventana.x).padStart(4)},${String(ESPACIOS[id].ventana.y).padStart(4)}`
    + ` · banda (${m.banda.u.toFixed(3)}, ${m.banda.v.toFixed(3)}) · trasFigura ${m.bandaTrasFigura.dentro.toFixed(2)}${m.bandaTrasFigura.centroDentro ? '*' : ' '}`
    + ` · tercio der. tinta ${m.tercioDerecho.tintaPct.toFixed(2)} % · banda 240×160 tinta ${m.recorteBanda.tintaPct.toFixed(2)} %`
    + ` · campo ${m.campoPct.toFixed(2)} % · Δ clima ${m.deltaClimaPct === null ? '—' : `${m.deltaClimaPct.toFixed(2)} %`}`);
}
const ori = registradas.find((r) => r.id === 'Ori') ?? registradas[0];
const BARRA_TERCIO = ori.tercioDerecho.tintaPct;
const BARRA_BANDA = ori.recorteBanda.tintaPct;
console.log(`\n   barra (Ori, ${ESPACIOS[ori.id].nombre}, ventana ${ori.ventana.x},${ori.ventana.y}): tercio derecho ${BARRA_TERCIO.toFixed(2)} % · recorte de banda ${BARRA_BANDA.toFixed(2)} %`);
console.log(`   la figura vive en FIGURA x ${FIGURA.x0}–${FIGURA.x1} · y ${FIGURA.y0}–${FIGURA.y1} (cards/data.mjs): «detrás de la figura» es eso, no un gusto`);

console.log(`\n## candidatas para ${ID}`);
const filas = [];
for (const ventana of CANDIDATOS) {
  const erroresVentana = ventanaValida(ventana, frame.ventanaLimite);
  const m = await medir(ventana, CLIMA, catalogue);
  // La predicción sirve para ver si el instrumento de bolsillo habría bastado.
  m.errorPrediccionPx = Math.round(distance(m.bandaPrevista, m.banda));
  m.minRegistrada = Math.min(...registradas.map((r) => Math.round(distance(m.banda, r.banda))));
  m.minRegistradaId = registradas
    .map((r) => ({ id: r.id, d: distance(m.banda, r.banda) }))
    .sort((a, b) => a.d - b.d)[0].id;
  // Los cinco criterios, EN EL ORDEN en que los pidió la dirección. El primero es
  // el que mató la versión actual y el único que no se puede suponer.
  m.criterios = {
    c1campoDerecho: m.tercioDerecho.tintaPct >= BARRA_TERCIO,
    c1bandaDetras: m.bandaTrasFigura.pasa,
    c2campo: m.campoPct >= CAMPO_MIN && m.campoPct <= CAMPO_MAX,
    c3separacion: m.minRegistrada >= BANDA_MIN_PX,
    c4clima: m.deltaClimaPct === null || Math.abs(m.deltaClimaPct) <= CLIMA_MAX_DELTA,
    c5ventana: erroresVentana.length === 0,
  };
  m.criterios.pasaTodo = Object.values(m.criterios).every(Boolean);
  m.criterios.pasaEnOrden = m.criterios.c1campoDerecho && m.criterios.c1bandaDetras
    && m.criterios.c2campo && m.criterios.c3separacion && m.criterios.c4clima && m.criterios.c5ventana;
  m.erroresVentana = erroresVentana;
  filas.push(m);
  console.log(`  ventana ${String(ventana.x).padStart(4)},${String(ventana.y).padStart(4)}`
    + ` · banda (${m.banda.u.toFixed(3)}, ${m.banda.v.toFixed(3)}) · predicción ±${m.errorPrediccionPx} px`
    + ` · más cerca de ${m.minRegistradaId} a ${String(m.minRegistrada).padStart(3)} px`
    + ` · trasFigura ${m.bandaTrasFigura.dentro.toFixed(2)}${m.bandaTrasFigura.centroDentro ? '*' : ' '}`
    + ` · tercio der. ${m.tercioDerecho.tintaPct.toFixed(2)} %${m.criterios.c1campoDerecho ? '✓' : '✗'}`
    + ` · banda ${m.recorteBanda.tintaPct.toFixed(2)} %${m.recorteBanda.tintaPct >= BARRA_BANDA ? '✓' : '·'}`
    + ` · campo ${m.campoPct.toFixed(2)} % · Δ ${m.deltaClimaPct === null ? '—' : `${m.deltaClimaPct.toFixed(2)} %`}`
    + ` · ${m.criterios.pasaEnOrden ? 'PASA TODO' : Object.entries(m.criterios).filter(([, v]) => v === false).map(([k]) => k).join(' ')}`);
}

if (filas.length) {
  const ranking = filas
    .map((f) => ({
      ventana: f.ventana,
      pasaTodo: f.criterios.pasaEnOrden,
      criterio1: f.criterios.c1campoDerecho && f.criterios.c1bandaDetras,
      tercioPct: f.tercioDerecho.tintaPct,
      bandaPct: f.recorteBanda.tintaPct,
      campoPct: f.campoPct,
      separacionPx: f.minRegistrada,
      deltaClimaPct: f.deltaClimaPct,
    }))
    .sort((a, b) => (Number(b.pasaTodo) - Number(a.pasaTodo))
      || (Number(b.criterio1) - Number(a.criterio1))
      || (b.tercioPct - a.tercioPct));
  console.log('\n## ranking (criterio 1 primero, luego campo en el tercio derecho)');
  for (const r of ranking.slice(0, 12)) {
    console.log(`  ${r.pasaTodo ? 'TODO ' : '     '}C1:${r.criterio1 ? 'sí' : 'no'} · ${String(r.ventana.x).padStart(4)},${String(r.ventana.y).padStart(4)}`
      + ` · tercio ${r.tercioPct.toFixed(2)} % · banda ${r.bandaPct.toFixed(2)} % · campo ${r.campoPct.toFixed(2)} % · sep ${r.separacionPx} px · Δ ${r.deltaClimaPct ?? '—'}`);
  }
}

if (!COMPACTO) {
  process.stdout.write(`${JSON.stringify({
    id: ID,
    clima: CLIMA,
    barra: {
      id: ori.id, ventana: ori.ventana, tercioDerechoPct: BARRA_TERCIO, recorteBandaPct: BARRA_BANDA,
      instrumento: 'tinta de la casa max(0,(luma-13)/(255-13)) sobre el fondo compuesto; recorte de banda sobre la lámina',
      tercioRecorte: TERCIO,
      bolsilloFigura: FIGURA,
      cotas: { campo: [CAMPO_MIN, CAMPO_MAX], separacionPx: BANDA_MIN_PX, deltaClimaPct: CLIMA_MAX_DELTA, bandaDentroMin: BANDA_DENTRO_MIN },
    },
    registradas,
    candidatas: filas,
  }, null, 2)}\n`);
}
