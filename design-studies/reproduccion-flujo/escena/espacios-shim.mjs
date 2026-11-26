/**
 * EL SHIM DEL REGISTRO — cómo se le engancha un espacio nuevo SIN tocar la casa
 * ============================================================================
 * 《docs/PROCESO-ESCENAS.md》 manda «declarar un espacio propio» por constelación
 * pero no dice por dónde entra: el registro real (`cards/live/espacios.mjs`) es
 * un objeto `Object.freeze` elegido a mano y `live.mjs` lo resuelve al cargar
 * (`const espacio = espacioPara(id)`), sin parámetro de URL ni seam. Con un id no
 * registrado la escena hereda `ESPACIO_DEFECTO` (ventana 0,0, `clima: null`) y no
 * hay forma de que abra con el suyo.
 *
 * Como la superficie permitida de este experimento es sólo
 * `design-studies/reproduccion-flujo/**`, el registro no se edita: este archivo
 * ES el módulo que la página carga en lugar de `espacios.mjs`, servido por
 * `capturar.mjs` con `page.route()` sobre esa URL. Todo lo demás de la escena es
 * el original: la página real, el CSS real, `live.mjs` real, el material real.
 *
 * Las rutas son relativas PORQUE el módulo se resuelve desde la URL que ocupa
 * (`.../cards/live/espacios.mjs`): `./espacios.mjs?fuente=casa` vuelve al
 * registro verdadero (la ruta sólo intercepta la URL sin query) y
 * `../../../reproduccion-flujo/espacio.mjs` es la declaración de este estudio.
 *
 * Las exportaciones que `live.mjs` pide son `espacioPara` y `tieneEspacio`; se
 * reexporta el registro entero además, para que cualquier otro consumidor de la
 * casa reciba lo mismo con el séptimo espacio añadido.
 */

export * from './espacios.mjs?fuente=casa';

import * as CASA from './espacios.mjs?fuente=casa';
import { ID as ID_NUEVO, MI_ESPACIO } from '../../../reproduccion-flujo/espacio.mjs';

export const ESPACIOS = Object.freeze({ ...CASA.ESPACIOS, [ID_NUEVO]: MI_ESPACIO });
export const IDS_ESPACIOS = Object.freeze([...CASA.IDS_ESPACIOS, ID_NUEVO]);
export const ESPACIO_DEFECTO = CASA.ESPACIO_DEFECTO;

export function espacioPara(id) {
  return ESPACIOS[id] ?? ESPACIO_DEFECTO;
}

export const tieneEspacio = (id) => Object.prototype.hasOwnProperty.call(ESPACIOS, id);
