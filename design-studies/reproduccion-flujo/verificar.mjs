#!/usr/bin/env node
/**
 * ETAPA 7 · VERIFICACIÓN — números y capturas, y la comparación con la vara
 * ============================================================================
 * 《docs/PROCESO-ESCENAS.md》, etapa 7: «la pieza → números y capturas → no-plana,
 * reproducibilidad byte a byte, comparación con la vara», y reglas 5 y 6: «dos
 * procesos separados, mismo PNG byte a byte» y «la comparación con la vara es
 * obligatoria … se compara al mismo tamaño».
 *
 * El documento no dice con qué corredor se hace nada de esto: el runner que
 * nombra (`scripts/checks/check-cards.mjs`, 57 casos) es el de la TARJETA, no el
 * de la escena viva (éste es `scripts/checks/check-cards-live.mjs`, que el
 * documento menciona una vez en la disposición pero no en la tabla de etapas), y
 * no nombra en absoluto `scripts/checks/check-escenas-variantes.mjs`, que es el
 * que vigila los espacios. Aquí se mide por cuenta propia, sin tocar ninguno.
 *
 *   timeout 180 node design-studies/reproduccion-flujo/verificar.mjs
 *
 * Produce:
 *   capturas/Boo-reposo-a.png, Boo-reposo-b.png   dos procesos separados (regla 5)
 *   capturas/comparacion-vara.png                 la pieza al lado de las seis
 *                                                 aprobadas, al mismo tamaño
 * y escribe `mediciones.json` con todas las cifras.
 */

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { EMISSIONS, material as varaMaterial } from '../v1/hero-field.mjs';
import { CARD, constellationFor } from '../constelaciones-candidatas/cards/data.mjs';
import { BAKE, bakeLayers, skyFrame } from '../constelaciones-candidatas/cards/live/bake.mjs';
import { ID, MI_ESPACIO } from './espacio.mjs';

const here = resolve(fileURLToPath(new URL('.', import.meta.url)));
const OUT = resolve(here, 'capturas');
const REJILLA_APROBADA = resolve(here, '..', 'constelaciones-candidatas', 'cards', 'capturas', 'espacios', 'rejilla-3x2.png');
const IDS_APROBADOS = ['Ori', 'Lyr', 'Cru', 'Sge', 'Cyg', 'Sco'];
const NOMBRES_APROBADOS = ['la ribera', 'la bóveda', 'el sur bajo', 'el tiro corto', 'la corriente', 'el polvo'];
const GAP = 2;

const LUMA = [0.2126, 0.7152, 0.0722];
const lumaAt = (pixels, at) => LUMA[0] * pixels[at] + LUMA[1] * pixels[at + 1] + LUMA[2] * pixels[at + 2];
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

function capturar(args) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, [resolve(here, 'capturar.mjs'), ...args], { cwd: resolve(here, '..', '..') });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (c) => { stdout += c; });
    child.stderr.on('data', (c) => { stderr += c; });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) return reject(new Error(`capturar.mjs ${args.join(' ')} salió con ${code}: ${(stderr || stdout).slice(-600)}`));
      const line = stdout.split('\n').filter((l) => l.startsWith('{')).pop();
      if (!line) return reject(new Error(`capturar.mjs ${args.join(' ')} no devolvió JSON`));
      resolvePromise(JSON.parse(line));
    });
  });
}

/** Lo que se le mide a cada cuadro, con el mismo instrumento para todos. */
async function firmar(pngPath) {
  const bytes = await readFile(pngPath);
  const { data, info } = await sharp(pngPath).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  let sum = 0;
  let peak = 0;
  const luma = new Float64Array(width * height);
  for (let at = 0, i = 0; at < data.length; at += info.channels, i += 1) {
    const l = LUMA[0] * data[at] + LUMA[1] * data[at + 1] + LUMA[2] * data[at + 2];
    luma[i] = l;
    sum += l;
    if (l > peak) peak = l;
  }
  // Centro de la banda: región al 50 % del pico (la convención de la casa).
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      if (luma[y * width + x] < peak * 0.5) continue;
      sx += x;
      sy += y;
      n += 1;
    }
  }
  return {
    archivo: pngPath,
    bytes: bytes.length,
    sha256: sha(bytes),
    tamano: [width, height],
    luminanciaMediaPct: +((sum / (width * height) / 255) * 100).toFixed(2),
    pico: Math.round(peak),
    centroBanda: n ? { u: +(sx / n / width).toFixed(3), v: +(sy / n / height).toFixed(3) } : null,
  };
}

/** Dos cuadros: cuántas celdas y cuántos píxeles cambian. Es la lectura de
 * «un isométrico que no cambia nada ahora falla el chequeo». */
async function diferencia(a, b, celda = 3) {
  const A = await sharp(a).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const B = await sharp(b).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  if (A.info.width !== B.info.width || A.info.height !== B.info.height) throw new Error('los dos cuadros no tienen el mismo tamaño');
  const { width, height } = A.info;
  let pixelsChanged = 0;
  const cells = new Map();
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * A.info.channels;
      const d = Math.abs(A.data[at] - B.data[at]) + Math.abs(A.data[at + 1] - B.data[at + 1]) + Math.abs(A.data[at + 2] - B.data[at + 2]);
      if (d <= 6) continue;
      pixelsChanged += 1;
      const key = `${Math.floor(x / celda)},${Math.floor(y / celda)}`;
      cells.set(key, (cells.get(key) || 0) + 1);
    }
  }
  const totalCeldas = (width / celda) * (height / celda);
  return {
    pixelesPct: +((pixelsChanged / (width * height)) * 100).toFixed(2),
    celdasPct: +((cells.size / totalCeldas) * 100).toFixed(2),
    celdasConTinta: cells.size,
    totalCeldas,
  };
}

const informe = { id: ID, espacio: MI_ESPACIO, etapa7: {} };

// ── regla 5 · dos procesos separados, el mismo PNG ----------------------------------
const scratch = await mkdtemp(join(tmpdir(), 'reproduccion-flujo-'));
const tesura = await mkdtemp(join(tmpdir(), 'reproduccion-flujo-vara-'));
try {
  const a = await capturar(['--state', 'reposo', '--out', join(scratch, 'reposo-a.png')]);
  const b = await capturar(['--state', 'reposo', '--out', join(scratch, 'reposo-b.png')]);
  const firmaA = await firmar(join(scratch, 'reposo-a.png'));
  const firmaB = await firmar(join(scratch, 'reposo-b.png'));
  informe.etapa7.reproducibilidad = {
    procesos: 2,
    shaA: firmaA.sha256,
    shaB: firmaB.sha256,
    byteAByte: firmaA.sha256 === firmaB.sha256,
    hojasIdenticas: JSON.stringify(a.live.hashes) === JSON.stringify(b.live.hashes),
    hojas: a.live.hashes,
    espacioReportado: a.live.espacio,
  };
  // Un espacio que no cambiara el PNG no estaría en la escena: «byte a byte» sólo
  // prueba algo si el otro cuadro sí cambia.
  const sinEspacio = await capturar(['--state', 'reposo', '--sin-espacio', '--out', join(scratch, 'reposo-casa.png')]);
  informe.etapa7.conYSinEspacio = {
    conEspacio: (await firmar(join(scratch, 'reposo-a.png'))).sha256,
    sinEspacio: sinEspacio.sha256,
    contrafactual: 'el mismo id sin su entrada en el registro (hereda ESPACIO_DEFECTO, el encuadre de la vara)',
    distintos: (await firmar(join(scratch, 'reposo-a.png'))).sha256 !== sinEspacio.sha256,
    espacioHeredado: sinEspacio.live.espacio,
  };
} finally {
  await rm(scratch, { recursive: true, force: true });
}

// ── regla 2 y etapa 3 · la profundidad se ve quieta; reposo ≠ foco ------------------
const reposo = resolve(OUT, `${ID}-reposo.png`);
const foco = resolve(OUT, `${ID}-foco.png`);
const evidenciaFoco = await readFile(resolve(here, 'evidencia', 'captura-foco.json'), 'utf8')
  .then((texto) => JSON.parse(texto))
  .catch(() => null);
informe.etapa7.noPlana = {
  reposoVsFoco: await diferencia(reposo, foco),
  nodoEnfocado: evidenciaFoco?.node,
  planoSujeto: evidenciaFoco?.live?.focusPlane,
  documento: { celdasPct: 45.1, pixelesPct: 11.5, origen: '《docs/PROCESO-ESCENAS.md》 §Medido en la etapa 3' },
};

// ── disposición T14 · el material es el de la vara ----------------------------------
// La hoja del cielo de MI espacio tiene que estar pintada con los colores y los
// peldaños del material de `design-studies/v1/hero-field.mjs`: el espacio desplaza
// de dónde se lee la hoja, no la reescribe.
const hojaMia = bakeLayers(constellationFor(ID).constellation, {
  width: CARD.width, height: CARD.height, espacio: MI_ESPACIO,
}).sky;
const colsVara = Math.ceil((CARD.width * BAKE.overscan) / BAKE.skyCell);
const rowsVara = Math.ceil((CARD.height * BAKE.overscan) / BAKE.skyCell);
// El UNIVERSO de colores del material: la misma `material()` de la vara sobre un
// dominio mucho más ancho que cualquier ventana posible (las seis registradas y la
// mía caben dentro). Comparar contra una sola hoja recortada sería comparar contra
// una región: qué peldaño cae en cada celda depende de la región, como reconoce
// `check-escenas-variantes` (COLORES_CIELO_TOL). El instrumento propio es el de la
// disposición T14: la escalera y el rango de colores del material.
const ANCHO = 1200;
const ALTO = 800;
const universo = varaMaterial('dark', ANCHO, ALTO, BAKE.skyCell,
  (x, y) => EMISSIONS.dark.baseTone(-300 + (x / ANCHO) * 1200, -200 + (y / ALTO) * 800));
const hojaVara = varaMaterial('dark', colsVara, rowsVara, BAKE.skyCell,
  (x, y) => EMISSIONS.dark.baseTone((x / colsVara * BAKE.overscan - 0.3) * BAKE.grid[0], (y / rowsVara * BAKE.overscan - 0.3) * BAKE.grid[1]));
const coloresDe = (sheet) => {
  const set = new Set();
  for (let at = 0; at < sheet.pixels.length; at += 4) set.add(`${sheet.pixels[at]},${sheet.pixels[at + 1]},${sheet.pixels[at + 2]}`);
  return set;
};
const coloresHojaMia = coloresDe(hojaMia);
const coloresUniverse = coloresDe(universo);
const fueraDelMaterial = [...coloresHojaMia].filter((c) => !coloresUniverse.has(c));
informe.etapa7.materialEsElDeLaVara = {
  peldanosMios: [...new Set(hojaMia.steps)].sort((a, b) => a - b),
  peldanosVara: [...new Set(hojaVara.steps)].sort((a, b) => a - b),
  escaleraIdentica: [...new Set(hojaMia.steps)].join() === [...new Set(hojaVara.steps)].join(),
  coloresMios: coloresHojaMia.size,
  coloresDelMaterial: coloresUniverse.size,
  coloresFueraDelMaterial: fueraDelMaterial,
  subconjuntoDelMaterial: fueraDelMaterial.length === 0,
  celdasRecortadas: skyFrame(CARD.width, CARD.height).recorte,
};

// ── regla 3 · el campo no puede ser parejo ------------------------------------------
// «banda llena ≥ 0,90 · fuera limpio ≤ 0,10 · separación ≥ 3× · y un campo uniforme
// falla con su nombre» (《docs/PROCESO-ESCENAS.md》, §Umbrales rebasados). Se mide
// sobre el fondo compuesto (cielo + lavado + viñeta), sin la figura ni la copia, con
// la región de la banda al 50 % de su propio pico.
async function estructuraDelCampo(leaves) {
  const [gr, gg, gb] = leaves.sky.base;
  const { left, top, width, height } = skyFrame(CARD.width, CARD.height).recorte;
  const crop = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const from = ((top + y) * leaves.sky.width + left) * 4;
    crop.set(leaves.sky.pixels.subarray(from, from + width * 4), y * width * 4);
  }
  const raw = (source, w, h) => sharp(Buffer.from(source.buffer, source.byteOffset, source.length), {
    raw: { width: w, height: h, channels: 4 },
  });
  const vignette = await raw(leaves.vignette.pixels, leaves.vignette.width, leaves.vignette.height)
    .resize({ width: CARD.width, height: CARD.height, kernel: 'lanczos3' }).png().toBuffer();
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
  const ground = LUMA[0] * gr + LUMA[1] * gg + LUMA[2] * gb;
  // La región de la banda, sobre la lámina del cielo recortada.
  let pico = 0;
  for (let at = 0; at < crop.length; at += 4) pico = Math.max(pico, lumaAt(crop, at));
  let dentro = 0;
  let dentroPintado = 0;
  let fuera = 0;
  let fueraPintado = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const enBanda = lumaAt(crop, (y * width + x) * 4) >= pico * 0.5;
      const pintada = lumaAt(data, (y * width + x) * info.channels) > ground + 1.5;
      if (enBanda) { dentro += 1; dentroPintado += pintada ? 1 : 0; } else { fuera += 1; fueraPintado += pintada ? 1 : 0; }
    }
  }
  const adentro = dentroPintado / dentro;
  const afuera = fueraPintado / fuera;
  return {
    bandaAdentro: +adentro.toFixed(3),
    campoAfuera: +afuera.toFixed(3),
    separacion: +(afuera > 0 ? adentro / afuera : Infinity).toFixed(1),
    // Las cotas las pone el documento; un campo parejo tiene que fallar con su nombre.
    pasaBanda: adentro >= 0.90,
    pasaFuera: afuera <= 0.10,
    pasaSeparacion: adentro / afuera >= 3,
    campoUniforme: adentro / afuera < 3,
  };
}
informe.etapa7.estructuraDelCampo = {
  instrumento: 'propio (región de banda = lámina del cielo al 50 % de su pico; pintada = luma > ground + 1,5 sobre el fondo compuesto)',
  reproducida: await estructuraDelCampo(bakeLayers(constellationFor(ID).constellation, {
    width: CARD.width, height: CARD.height, espacio: MI_ESPACIO,
  })),
  // La vara, medida con el MISMO instrumento (regla 6): sin esto el 0,10 del
  // documento no es comparable, porque la vara deja 0,243 de polvo fuera de su
  // banda con el instrumento de la casa.
  encuadreDeLaVara: await estructuraDelCampo(bakeLayers(constellationFor(ID).constellation, {
    width: CARD.width, height: CARD.height,
  })),
};

// ── la figura pintada sobre el fondo (lo que un ojo mira primero) -------------------
const tinta = await (async () => {
  const { data, info } = await sharp(reposo).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const esperada = [0xe7, 0xf2, 0xec]; // la tinta de los nodos y los enlaces
  let nodos = 0;
  for (let at = 0; at < data.length; at += info.channels) {
    if (data[at] === esperada[0] && data[at + 1] === esperada[1] && data[at + 2] === esperada[2]) nodos += 1;
  }
  return { pixelesDeTintaDeLaFigura: nodos, pctDelCuadro: +((nodos / (info.width * info.height)) * 100).toFixed(3) };
})();
informe.etapa7.figuraPintada = tinta;

// ── regla 6 · la comparación con la vara, al mismo tamaño ---------------------------
const rejilla = await sharp(REJILLA_APROBADA).metadata();
const cols = 3;
// Las filas no se fijan a mano: las fija la rejilla que `espacios-capturas.mjs`
// produjo con el registro entero. Con seis espacios eran dos; con el séptimo
// declarado en la casa son tres, y seguir exigiendo dos sería un examen del
// tamaño del archivo, no de la comparación.
const rows = Math.round((rejilla.height + GAP) / (CARD.height + GAP));
const esperado = { width: cols * CARD.width + (cols + 1) * GAP, height: rows * CARD.height + (rows + 1) * GAP };
if (rejilla.width !== esperado.width || rejilla.height !== esperado.height) {
  throw new Error(`${REJILLA_APROBADA} es ${rejilla.width}×${rejilla.height}, se esperaba ${esperado.width}×${esperado.height} `
    + `(${cols} columnas × ${rows} filas de ${CARD.width}×${CARD.height} con separador de ${GAP} px)`);
}
if (cols * rows < IDS_APROBADOS.length) {
  throw new Error(`la rejilla tiene ${cols * rows} casillas y hacen falta ${IDS_APROBADOS.length} para las aprobadas`);
}
const piezas = [];
for (let i = 0; i < IDS_APROBADOS.length; i += 1) {
  const col = i % cols;
  const row = Math.floor(i / cols);
  const tile = resolve(tesura, `tile-${i}.png`);
  await sharp(REJILLA_APROBADA)
    .extract({ left: GAP + col * (CARD.width + GAP), top: GAP + row * (CARD.height + GAP), width: CARD.width, height: CARD.height })
    .png()
    .toFile(tile);
  piezas.push({ id: IDS_APROBADOS[i], espacio: NOMBRES_APROBADOS[i], origen: 'aprobada', png: tile });
}
piezas.push({ id: ID, espacio: MI_ESPACIO.nombre, origen: 'reproducida', png: reposo });
const firmas = [];
for (const pieza of piezas) firmas.push({ ...pieza, ...(await firmar(pieza.png)) });
informe.etapa7.comparacionConLaVara = {
  cuadro: [CARD.width, CARD.height],
  origenRejilla: REJILLA_APROBADA,
  piezas: firmas.map(({ png, ...rest }) => rest),
};

// La montaña: las siete piezas al mismo tamaño, en una malla 4 × 2 (la mía al final).
const ESCALA = 0.5;
const tileW = Math.round(CARD.width * ESCALA);
const tileH = Math.round(CARD.height * ESCALA);
const mCols = 4;
const mRows = Math.ceil(firmas.length / mCols);
const composite = [];
for (let i = 0; i < firmas.length; i += 1) {
  const buffer = await sharp(firmas[i].png).resize({ width: tileW, height: tileH }).png().toBuffer();
  composite.push({
    input: buffer,
    left: GAP + (i % mCols) * (tileW + GAP),
    top: GAP + Math.floor(i / mCols) * (tileH + GAP),
  });
}
const montage = await sharp({
  create: { width: mCols * tileW + (mCols + 1) * GAP, height: mRows * tileH + (mRows + 1) * GAP, channels: 3, background: '#04070a' },
})
  .composite(composite)
  .png()
  .toBuffer();
const montagePath = resolve(OUT, 'comparacion-vara.png');
await writeFile(montagePath, montage);
informe.etapa7.montana = { archivo: montagePath, tiles: firmas.length, tamanoTile: [tileW, tileH], escala: ESCALA };

await writeFile(resolve(here, 'mediciones.json'), `${JSON.stringify(informe, null, 2)}\n`);
await rm(tesura, { recursive: true, force: true });
process.stdout.write(`${JSON.stringify(informe, null, 2)}\n`);
