/**
 * EL ESPACIO DE Boo — la declaración que el documento manda hacer y no dice cómo
 * ============================================================================
 * 《docs/PROCESO-ESCENAS.md》, §Validación de la dirección: la escena viva es una
 * PLANTILLA con variantes y «cada constelación viva en un espacio propio»; el
 * paso 1 del camino es la variante de fondo por espacio. §Paso 1 ejecutado
 * describe el registro como «ventana (dónde mira la hoja sobremuestreada del
 * material importado) y clima (tinte del ground al 14 %)».
 *
 * El documento NO dice: en qué unidades va la ventana, cuánto puede desplazarse
 * dentro del overscan, por qué los ejes son múltiplos de 4, qué cotas hacen que
 * un clima sea un tinte y no un color de la carta, ni con qué se elige el
 * encuadre. Esas cotas viven en el código (`cards/live/bake.mjs` y
 * `cards/live/espacios.mjs`), así que ESTE archivo no las inventa: las importa y
 * se valida contra ellas. La elección del valor concreto sí es propia y está
 * medida con `medir-espacio.mjs` (ver `REPRODUCCION.md`).
 *
 * Boo (Boötes, El Boyero) no está en el registro de los seis; la escena le hereda
 * `ESPACIO_DEFECTO` (ventana 0,0 y `clima: null`) hasta que alguien lo declara.
 * Como la superficie permitida de este experimento es sólo este directorio, la
 * declaración vive acá y la escena se le engancha por fuera (ver
 * `capturar.mjs` → `escena/espacios-shim.mjs`), no tocando el registro.
 */

import {
  CLIMA_CROMA_MAX, CLIMA_MEDIA_MAX, CLIMA_MEDIA_MIN, ESPACIO_DEFECTO, IDS_ESPACIOS, validarEspacio,
} from '../constelaciones-candidatas/cards/live/espacios.mjs?casa=1';
import { BAKE, CLIMA_MEZCLA, VENTANA_CELDAS, skyFrame } from '../constelaciones-candidatas/cards/live/bake.mjs';
import { CARD } from '../constelaciones-candidatas/cards/data.mjs';

/** El id al que le toca este espacio. */
export const ID = 'Boo';

/**
 * EL ESPACIO. Nombre, ventana y clima; nada más — la receta del material no se
 * toca (ni una capa nueva, ni un umbral, ni una parada de la paleta).
 *
 *   nombre   «el surco»: el Boyero arrea el arado y la banda queda baja y a la
 *            izquierda del cuadro, como una tierra abierta.
 *   ventana  124, -84 unidades del mundo (480 × 300, 3 px por unidad). Múltiplos
 *            de 4 celdas y dentro del ±límite del overscan (`skyFrame`).
 *   clima    #1B2118: verde-tierra oscuro, croma 9 y media de canal 28, dentro
 *            de las cotas del tinte. Entra al 14 % en el ground.
 */
export const MI_ESPACIO = Object.freeze({
  nombre: 'el surco',
  ventana: Object.freeze({ x: 124, y: -84 }),
  clima: '#1B2118',
});

/** La referencia medida de la ventana elegida, para poder rebatirla. */
export const MEDICION_ELECCION = Object.freeze({
  banda: Object.freeze({ u: 0.393, v: 0.604 }),
  bandaMasCercaRegistradaPx: 250,
  bandaMasCercaRegistradaId: 'Lyr',
  campoCompuestoPct: 4.56,
  deltaClimaPct: 0.91,
  peldanosCielo: '0/1/2/3',
  instrumento: 'medir-espacio.mjs (mismas convenciones que la casa: región al 50 % del pico, campo compuesto cielo+lavado+viñeta)',
});

/** El límite del que no puede salirse una ventana, leído del motor. */
export const LIMITE = skyFrame(CARD.width, CARD.height).ventanaLimite;

/** Todo lo roto que tiene este espacio, nombrado con los validadores de la casa. */
export function errores() {
  return validarEspacio(ID, MI_ESPACIO);
}

/** El espacio declarado + los seis registrados, para capturar la familia junta. */
export const ESPACIO_DE = Object.freeze({ [ID]: MI_ESPACIO, DEFECTO: ESPACIO_DEFECTO });

const rotos = errores();
if (rotos.length) {
  throw new Error(`espacio.mjs: el espacio de ${ID} no pasa los validadores de la casa — ${rotos.join(' | ')}`);
}
if (IDS_ESPACIOS.includes(ID)) {
  throw new Error(`espacio.mjs: ${ID} ya tiene espacio declarado en el registro de la casa; este experimento exige uno que no lo tenga`);
}

export { CLIMA_MEZCLA, VENTANA_CELDAS, BAKE, CLIMA_CROMA_MAX, CLIMA_MEDIA_MAX, CLIMA_MEDIA_MIN };
