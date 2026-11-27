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
 * Boo (Boötes, El Boyero) nació fuera del registro: la escena le heredaba
 * `ESPACIO_DEFECTO` (ventana 0,0 y `clima: null`) y no había forma de que abriera
 * con el suyo. La declaración del espacio viajó al registro de la casa
 * (`cards/live/espacios.mjs`, entrada `Boo`) cuando el veredicto de la dirección
 * aprobó el mecanismo, así que ESTE archivo es hoy el ESPEJO medido de esa
 * entrada: si el registro y el estudio discrepan, el módulo lanza. El shim
 * (`escena/espacios-shim.mjs`) sigue siendo la forma de enganchar un espacio sin
 * tocar la casa —es lo que dejó registrado el hueco #15 del informe—, y
 * `escena/espacios-sin-espacio.mjs` es el espejo inverso: el encuadre de la vara
 * para el mismo id, que es lo que hay que comparar contra «mi espacio» para que
 * la prueba de que el espacio está en la escena signifique algo.
 */

import {
  CLIMA_CROMA_MAX, CLIMA_MEDIA_MAX, CLIMA_MEDIA_MIN, ESPACIOS, ESPACIO_DEFECTO, IDS_ESPACIOS, validarEspacio,
} from '../constelaciones-candidatas/cards/live/espacios.mjs?casa=1';
import { BAKE, CLIMA_MEZCLA, VENTANA_CELDAS, skyFrame } from '../constelaciones-candidatas/cards/live/bake.mjs';
import { CARD } from '../constelaciones-candidatas/cards/data.mjs';

/** El id al que le toca este espacio. */
export const ID = 'Boo';

/**
 * EL ESPACIO. Nombre, ventana y clima; nada más — la receta del material no se
 * toca (ni una capa nueva, ni un umbral, ni una parada de la paleta).
 *
 *   nombre   «el surco»: el Boyero arrea el arado y la banda entra desde la
 *            derecha, cruzando por detrás de la figura.
 *   ventana  -132, 0 unidades del mundo (480 × 300, 3 px por unidad). Múltiplos
 *            de 4 celdas y dentro del ±límite del overscan (`skyFrame`), con
 *            margen: el límite es ±140 y esta ventana no lo toca.
 *   clima    #1B2118: verde-tierra oscuro, croma 9 y media de canal 28, dentro
 *            de las cotas del tinte. Entra al 14 % en el ground. La dirección
 *            mandó no tocarlo («no tocar el clima ni el material»).
 *
 * La ventana es la CORREGIDA tras el veredicto §6: la primera, 124,-84, dejó el
 * tercio derecho del cuadro muerto y la banda flaca en su propio pico.
 */
export const MI_ESPACIO = Object.freeze({
  nombre: 'el surco',
  ventana: Object.freeze({ x: -132, y: 0 }),
  clima: '#1B2118',
});

/** La ventana rechazada por la dirección, para que la corrección se pueda rebatir. */
export const VENTANA_RECHAZADA = Object.freeze({ x: 124, y: -84 });

/** La referencia medida de la ventana elegida, para poder rebatirla. */
export const MEDICION_ELECCION = Object.freeze({
  banda: Object.freeze({ u: 0.737, v: 0.432 }),
  bandaDentroDeLaFigura: 0.89,
  bandaMasCercaRegistradaPx: 139,
  bandaMasCercaRegistradaId: 'Sco',
  tercioDerechoTintaPct: 1.58,
  barraTercioDerechoPct: 1.09,
  recorteBandaTintaPct: 5.88,
  barraRecorteBandaPct: 5.34,
  campoCompuestoPct: 4.49,
  deltaClimaPct: 0.93,
  peldanosCielo: '0/1/2/3',
  barrido: Object.freeze({ ventanas: 202, dominio: '±140 × ±88', pasos: 'criba a 24 · refinamiento a 8 · 6 finalistas' }),
  instrumento: 'medir-espacio.mjs (mismas convenciones que la casa: región al 50 % del pico, campo compuesto cielo+lavado+viñeta, tinta del recorte 240 × 160 lámina contra lámina). Las barras son lo que logra Ori en el MISMO recorte, medido en la misma corrida.',
});

/** El límite del que no puede salirse una ventana, leído del motor. */
export const LIMITE = skyFrame(CARD.width, CARD.height).ventanaLimite;

/** Todo lo roto que tiene este espacio, nombrado con los validadores de la casa. */
export function errores() {
  return validarEspacio(ID, MI_ESPACIO);
}

/** El espacio declarado + los registrados en la casa, para capturar la familia junta. */
export const ESPACIO_DE = Object.freeze({ [ID]: MI_ESPACIO, DEFECTO: ESPACIO_DEFECTO });

const rotos = errores();
if (rotos.length) {
  throw new Error(`espacio.mjs: el espacio de ${ID} no pasa los validadores de la casa — ${rotos.join(' | ')}`);
}
// El registro de la casa YA tiene la entrada de este id (la declaración viajó allá
// tras el veredicto). El espejo no puede discrepar: si el registro mueve la ventana
// o el clima y este archivo no, las capturas del estudio mostrarían otra escena.
if (IDS_ESPACIOS.includes(ID)) {
  const deLaCasa = ESPACIOS[ID];
  const misma = deLaCasa.ventana.x === MI_ESPACIO.ventana.x
    && deLaCasa.ventana.y === MI_ESPACIO.ventana.y
    && deLaCasa.clima === MI_ESPACIO.clima
    && deLaCasa.nombre === MI_ESPACIO.nombre;
  if (!misma) {
    throw new Error(`espacio.mjs: ${ID} está declarado en la casa como ${deLaCasa.nombre} `
      + `ventana ${deLaCasa.ventana.x},${deLaCasa.ventana.y} clima ${deLaCasa.clima} y este estudio dice `
      + `${MI_ESPACIO.nombre} ventana ${MI_ESPACIO.ventana.x},${MI_ESPACIO.ventana.y} clima ${MI_ESPACIO.clima}; `
      + 'el espejo del estudio y el registro no pueden discrepar');
  }
}

export { CLIMA_MEZCLA, VENTANA_CELDAS, BAKE, CLIMA_CROMA_MAX, CLIMA_MEDIA_MAX, CLIMA_MEDIA_MIN };
