#!/usr/bin/env node
/**
 * CAPTURA DE LA ESCENA REPRODUCIDA — un estado, un PNG, con el navegador real
 * ============================================================================
 * 《docs/PROCESO-ESCENAS.md》, etapa 7: «la pieza → números y capturas». El
 * documento dice que hay que capturar y comparar, pero NO dice con qué, a qué
 * tamaño, en qué instante, ni qué estados. Las capturas de la escena aprobada
 * salen de `cards/live/capture.mjs` con `?id=<id>&still=1` (reloj congelado en el
 * cuadro 100 de 720, viewport 1440 × 900, `deviceScaleFactor` 1). Este script es
 * el de este estudio: mismo marco, mismo instante, y una sola diferencia
 * necesaria — el registro de espacios se sirve desde `escena/espacios-shim.mjs`
 * para que Boo abra con su espacio sin tocar el de la casa.
 *
 *   timeout 90 node design-studies/reproduccion-flujo/capturar.mjs \
 *     --state reposo --out design-studies/reproduccion-flujo/capturas/Boo-reposo.png
 *
 *   --state    reposo | mitad | foco        (los tres de la casa)
 *   --node     índice del nodo a enfocar (defecto: el primer nodo del plano near,
 *              la misma regla que usa `cards/live/capture.mjs`)
 *   --id       el id del catálogo (defecto Boo)
 *   --no-shim  abre la escena con el registro de la casa tal cual (hoy eso YA no
 *              es «sin espacio»: la casa tiene la entrada de este id)
 *   --sin-espacio   abre el mismo id con el registro de la casa MENOS su entrada,
 *              o sea heredando `ESPACIO_DEFECTO`: el contrafáctico honesto
 *   --width    ancho del viewport; 1440 es la pieza. 390 sirve para la verificación
 *              «la figura se lee a 390» de la etapa 1.
 *   --downscale  reduce el PNG a este ancho con el navegador ya a 1440 (la otra
 *              lectura de «a 390»: qué sobrevive al encoger el cuadro)
 *
 * Imprime una línea JSON con sha256 y la evidencia que reporta la propia escena
 * (`window.__live`): espacio horneado, láminas, planos, enlaces, estado.
 */

import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '/home/joshrm/.cache/joyan-motion/node_modules/playwright/index.mjs';
import { CARD, constellationFor } from '../constelaciones-candidatas/cards/data.mjs';

const here = resolve(fileURLToPath(new URL('.', import.meta.url)));
const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const at = argv.indexOf(`--${name}`);
  return at > -1 ? argv[at + 1] : fallback;
};
const has = (name) => argv.includes(`--${name}`);
const ID = flag('id', 'Boo');
const state = flag('state', 'reposo');
if (!['reposo', 'mitad', 'foco'].includes(state)) {
  process.stderr.write('--state tiene que ser reposo | mitad | foco\n');
  process.exit(2);
}
const out = resolve(flag('out', resolve(here, 'capturas', `${ID}-${state}.png`)));
const base = flag('base', 'http://127.0.0.1:4403/design-studies/constelaciones-candidatas/cards/live/index.html');
const viewportWidth = Number(flag('width', CARD.width));
const downscale = flag('downscale', null);
const useShim = !has('no-shim');
const SIN_ESPACIO = has('sin-espacio');
/** Qué módulo hace de `espacios.mjs`: el espejo del estudio, el espejo sin la
 * entrada de este id, o el registro real de la casa. */
const MODULO_REGISTRO = useShim ? (SIN_ESPACIO ? 'espacios-sin-espacio.mjs' : 'espacios-shim.mjs') : null;

const data = constellationFor(ID);
const counted = data.constellation.nodes.length;
const node = flag('node', null) !== null
  ? Number(flag('node', null))
  : (() => {
    const near = data.constellation.nodes.findIndex((entry) => entry.plane === 'near');
    return near >= 0 ? near : 0;
  })();
if (!Number.isInteger(node) || node < 0 || node >= counted) {
  process.stderr.write(`--node tiene que ser un índice de nodo (0..${counted - 1})\n`);
  process.exit(2);
}

// La URL del registro que la página va a pedir es la de su propio directorio;
// el módulo que la sustituye es el de este estudio.
const REGISTRO = new URL('espacios.mjs', base).pathname;
const SHIM = MODULO_REGISTRO
  ? await (await import('node:fs/promises')).readFile(resolve(here, 'escena', MODULO_REGISTRO), 'utf8')
  : null;

const started = Date.now();
const errors = [];
const browser = await chromium.launch();
let summary;
try {
  const page = await browser.newPage({
    viewport: { width: viewportWidth, height: Math.round((viewportWidth * CARD.height) / CARD.width) },
    deviceScaleFactor: 1,
  });
  const DEBUG = has('debug');
  const say = (line) => { if (DEBUG) process.stderr.write(`${line}\n`); };
  page.on('pageerror', (error) => { errors.push(String(error)); say(`pageerror: ${error}`); });
  page.on('console', (message) => { if (message.type() === 'error') { errors.push(message.text()); say(`console: ${message.text()}`); } });
  page.on('requestfailed', (request) => { errors.push(`${request.url()}: ${request.failure()?.errorText}`); say(`requestfailed: ${request.url()} ${request.failure()?.errorText}`); });
  page.on('request', (request) => { if (request.url().includes('espacios.mjs')) say(`ruta: ${request.url()}`); });
  if (useShim) {
    await page.route((url) => url.pathname === REGISTRO && url.search === '', (route) => route.fulfill({
      status: 200,
      contentType: 'text/javascript; charset=utf-8',
      body: SHIM,
    }));
  }

  await page.goto(`${base}?id=${encodeURIComponent(ID)}&still=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.ready === 'true', null, { timeout: 60000 });
  await page.evaluate(() => document.fonts.ready);

  if (state === 'foco') await page.evaluate((index) => window.__live.seekFocus(index, 1), node);
  else if (state === 'mitad') await page.evaluate((index) => window.__live.seekFocus(index, 0.5), node);
  await page.evaluate(() => new Promise((done) => {
    requestAnimationFrame(() => requestAnimationFrame(done));
  }));

  const live = await page.evaluate(async () => {
    const api = window.__live;
    return {
      state: api.state,
      focusNode: api.focusNode,
      focusPlane: api.focusPlane,
      settled: api.settled,
      still: api.still,
      stillFrame: api.stillFrame,
      treatment: api.treatment,
      backPlane: api.backPlane,
      espacio: api.espacio,
      leaves: api.leaves(),
      hashes: await api.hashLeaves(),
      planes: api.planes,
      transforms: api.transforms,
      geometry: api.geometry,
      links: api.links,
      nodes: api.nodes,
    };
  });
  const png = await page.screenshot({ type: 'png', caret: 'hide' });
  if (errors.length) throw new Error(`errores en la página: ${errors.join(' | ')}`);

  let bytes = png;
  if (downscale !== null) {
    const { default: sharp } = await import('sharp');
    bytes = await sharp(png).resize({ width: Number(downscale), kernel: 'lanczos3' }).png().toBuffer();
  }
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, bytes);
  summary = {
    id: ID,
    state,
    node,
    shim: MODULO_REGISTRO,
    sinEspacio: SIN_ESPACIO,
    out,
    viewport: [viewportWidth, Math.round((viewportWidth * CARD.height) / CARD.width)],
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    wallMs: Date.now() - started,
    live,
  };
} finally {
  await browser.close();
}
process.stdout.write(`${JSON.stringify(summary)}\n`);
