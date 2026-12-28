/**
 * Las notas de un informe anual, leídas de los bloques de texto de su instance
 * XBRL (`F6-56`, ADR 0087).
 *
 * El 20-F de ASML es su informe anual integrado: un HTML que no entra en el
 * techo ni en el plazo de la puerta de salida, y sin encabezados «Item». El
 * mismo filing publica cada nota y cada tabla como un `…TextBlock` de
 * `us-gaap`, con el HTML original escapado adentro. Este lector los junta en
 * un documento que los recortadores de secciones ya saben leer.
 *
 * - Sólo `us-gaap`, por namespace y nunca por prefijo; un `DOCTYPE` rechaza.
 * - Sólo el orden del documento: nada se elige ni se resume acá.
 * - No hay descripción del negocio ni MD&A: XBRL sólo etiqueta los estados
 *   financieros. Una tarea que lea el Item 1 no lo encuentra, y lo dice.
 */
export const SEC_XBRL_TEXT_BLOCKS_VERSION = "sec-xbrl-text-blocks-1.0.0";

const US_GAAP_NAMESPACE_PREFIX = "http://fasb.org/us-gaap/";

const ENTITIES: Readonly<Record<string, string>> = {
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  amp: "&",
};

/** Un solo nivel: lo que queda escapado es del HTML, no del XML. */
function unescapeXml(text: string): string {
  return text.replace(
    /&(lt|gt|quot|apos|amp);/gu,
    (_, name: string) => ENTITIES[name]!,
  );
}

/** El documento con las notas, o `null` si el instance no trae ninguna. */
export function annualReportFromTextBlocks(xml: string): string | null {
  if (/<!DOCTYPE/iu.test(xml)) return null;

  const prefix = [
    ...xml.slice(0, 20_000).matchAll(/\sxmlns:([A-Za-z_][\w.-]*)="([^"]*)"/gu),
  ].find((match) => match[2]!.startsWith(US_GAAP_NAMESPACE_PREFIX))?.[1];

  if (prefix === undefined) return null;

  const name = prefix.replace(/[.]/gu, "\\.");
  const blocks = [
    ...xml.matchAll(
      new RegExp(
        `<${name}:([A-Za-z0-9]+TextBlock)\\b[^>]*>([^<]*)</${name}:\\1>`,
        "gu",
      ),
    ),
  ].map((match) => `<div>${unescapeXml(match[2]!)}</div>`);

  return blocks.length === 0
    ? null
    : `<html><body>${blocks.join("\n")}</body></html>`;
}
