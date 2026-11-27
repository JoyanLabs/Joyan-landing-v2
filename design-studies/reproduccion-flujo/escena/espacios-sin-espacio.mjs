/**
 * EL SHIM SIN ESPACIO — el contrafáctico que hace falta para medir el espacio
 * ============================================================================
 * `capturar.mjs` engancha el espacio de este estudio con `espacios-shim.mjs`.
 * Para que la prueba «el espacio está en la escena» signifique algo hace falta el
 * otro lado: el MISMO id abierto SIN espacio declarado, o sea heredando
 * `ESPACIO_DEFECTO` (ventana 0,0 y `clima: null`), que es el encuadre de la vara.
 *
 * Desde que la entrada `Boo` viajó al registro de la casa, `--no-shim` ya no sirve
 * para eso: la casa contesta con el espacio declarado y los dos cuadros salen
 * idénticos, lo que leería «el espacio no cambia el PNG» siendo falso. Este módulo
 * quita el id del registro (y de `IDS_ESPACIOS`) sin tocar nada más, así que la
 * escena abre con el encuadre de siempre y la comparación es contra eso.
 *
 * Las rutas son relativas PORQUE el módulo se resuelve desde la URL que ocupa
 * (`.../cards/live/espacios.mjs`): `./espacios.mjs?fuente=casa` es el registro
 * verdadero (la interceptación sólo cubre la URL sin query).
 */

export * from './espacios.mjs?fuente=casa';

import * as CASA from './espacios.mjs?fuente=casa';
import { ID as ID_QUE_SE_QUITA } from '../../../reproduccion-flujo/espacio.mjs';

export const ESPACIOS = Object.freeze(
  Object.fromEntries(Object.entries(CASA.ESPACIOS).filter(([id]) => id !== ID_QUE_SE_QUITA)),
);
export const IDS_ESPACIOS = Object.freeze(CASA.IDS_ESPACIOS.filter((id) => id !== ID_QUE_SE_QUITA));
export const ESPACIO_DEFECTO = CASA.ESPACIO_DEFECTO;

export function espacioPara(id) {
  return ESPACIOS[id] ?? ESPACIO_DEFECTO;
}

export const tieneEspacio = (id) => Object.prototype.hasOwnProperty.call(ESPACIOS, id);
