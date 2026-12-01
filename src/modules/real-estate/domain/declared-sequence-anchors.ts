import type { SequenceAnchor } from "./listing-age";

/**
 * Anclas declaradas del número de alta de cada portal (`listing-age-1.0.0`,
 * `F13-16`): páginas archivadas que muestran hasta qué número se había llegado
 * en una fecha. Sólo acercan la cota superior del alta de los avisos más
 * viejos que el barrido; las del propio barrido salen de lo guardado.
 *
 * Vacía hasta medirlas: el archivo de 2021 de Remax trae los uuid, no el
 * número, que el portal empezó a publicar después.
 */
export const DECLARED_SEQUENCE_ANCHORS: readonly SequenceAnchor[] = [];
