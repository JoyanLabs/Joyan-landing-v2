#!/usr/bin/env node
/**
 * PRODUCIR LA ESCENA — el flujo del documento, en orden, con su evidencia
 * ============================================================================
 * Una sola entrada para que otra persona haga la misma escena dos veces:
 *
 *   timeout 300 node design-studies/reproduccion-flujo/producir.mjs [id]
 *
 * Etapas de 《docs/PROCESO-ESCENAS.md》 y qué se corre en cada una:
 *
 *   0 Sujeto + 1 Geometría   etapa-01-figura.mjs        → evidencia/etapa-0-1.json
 *   (1) elección del espacio medir-espacio.mjs (a mano, una vez) → evidencia/medicion-espacio.txt
 *   2 Capas · 3 Isométrico
 *     4 Dither · 5 Enlaces
 *     6 Datos                medir-escena.mjs           → evidencia/etapa-2-3-4-5-6.json
 *   capturas de etapa 7      capturar.mjs × 5           → capturas/Boo-*.png
 *     4 recorte 2×           recorte-banda.mjs          → capturas/Boo-banda-2x.png
 *   7 Verificación           verificar.mjs              → evidencia/etapa-7.json
 *                                                  + capturas/comparacion-vara.png
 */

import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = resolve(fileURLToPath(new URL('.', import.meta.url)));
const id = process.argv[2] || 'Boo';
const EVIDENCIA = resolve(here, 'evidencia');
const CAPTURAS = resolve(here, 'capturas');
await mkdir(EVIDENCIA, { recursive: true });
await mkdir(CAPTURAS, { recursive: true });

function correr(script, args = []) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, [resolve(here, script), ...args], { cwd: resolve(here, '..', '..') });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (c) => { stdout += c; });
    child.stderr.on('data', (c) => { stderr += c; });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) return reject(new Error(`${script} ${args.join(' ')} salió con ${code}\n${stderr.slice(-1500)}`));
      resolvePromise({ stdout, stderr });
    });
  });
}

/** El JSON de un script: puede venir mezclado con el aviso que `bake.mjs` suelta
 * por consola al cargarse, así que se corta desde la primera línea que abre llave. */
function extraerJSON(stdout) {
  const lineas = stdout.split('\n');
  const desde = lineas.findIndex((linea) => linea.startsWith('{'));
  if (desde < 0) throw new Error(`el script no devolvió JSON: ${stdout.slice(0, 300)}`);
  return JSON.parse(lineas.slice(desde).join('\n'));
}

const CAPTURAS_APROBADAS = resolve(here, '..', 'constelaciones-candidatas', 'cards', 'capturas', 'espacios');

const pasos = [];
async function paso(nombre, script, args, archivo) {
  const started = Date.now();
  const { stdout } = await correr(script, args);
  const texto = stdout.trim();
  if (archivo.endsWith('.json')) {
    await writeFile(resolve(EVIDENCIA, archivo), `${JSON.stringify(extraerJSON(stdout), null, 2)}\n`);
  } else {
    await writeFile(resolve(EVIDENCIA, archivo), `${texto}\n`);
  }
  pasos.push({ paso: nombre, script, args, archivo, segundos: +((Date.now() - started) / 1000).toFixed(1) });
  console.log(`· ${nombre} → ${archivo} (${pasos.at(-1).segundos}s)`);
}

await paso('0 Sujeto + 1 Geometría', 'etapa-01-figura.mjs', [id], 'etapa-0-1.json');
await paso('2 Capas · 3 Isométrico · 4 Dither · 5 Enlaces · 6 Datos', 'medir-escena.mjs', [id], 'etapa-2-3-4-5-6.json');
await paso('captura reposo', 'capturar.mjs', ['--state', 'reposo', '--out', resolve(CAPTURAS, `${id}-reposo.png`)], 'captura-reposo.json');
await paso('captura mitad', 'capturar.mjs', ['--state', 'mitad', '--out', resolve(CAPTURAS, `${id}-mitad.png`)], 'captura-mitad.json');
await paso('captura foco', 'capturar.mjs', ['--state', 'foco', '--out', resolve(CAPTURAS, `${id}-foco.png`)], 'captura-foco.json');
await paso('captura 390 (cuadro estrecho)', 'capturar.mjs', ['--state', 'reposo', '--width', '390', '--out', resolve(CAPTURAS, `${id}-390-cuadro.png`)], 'captura-390-cuadro.json');
await paso('captura 390 (reducida)', 'capturar.mjs', ['--state', 'reposo', '--downscale', '390', '--out', resolve(CAPTURAS, `${id}-390-reducida.png`)], 'captura-390-reducida.json');
await paso('4 recorte 2× de la banda (y el mismo recorte en Ori, aprobada)', 'recorte-banda.mjs', [
  '--out', resolve(CAPTURAS, `${id}-banda-2x.png`),
  '--contra', 'Ori',
  '--captura-contra', resolve(CAPTURAS_APROBADAS, '01-Ori-la-ribera.png'),
  '--out-contra', resolve(CAPTURAS, 'banda-2x-comparacion.png'),
], 'recorte-banda.json');
await paso('1 · la figura se lee a 390', 'leer-a-390.mjs', [], 'leer-a-390.json');
await paso('7 Verificación', 'verificar.mjs', [], 'etapa-7.json');

await writeFile(resolve(EVIDENCIA, 'pasos.json'), `${JSON.stringify({ id, pasos }, null, 2)}\n`);
console.log(`\nfluido · ${pasos.length} pasos · ${pasos.reduce((s, p) => s + p.segundos, 0).toFixed(1)} s`);
