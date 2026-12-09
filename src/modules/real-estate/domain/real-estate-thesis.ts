import { z } from "zod";

import { DEAL_KINDS } from "./deal-kinds";
import { VERDICT_TERMS } from "./deal-parameters";
import { PROPERTY_TYPES, type PropertyType } from "./listing-capture";

/**
 * Una tesis del owner (`real-estate-thesis-1.0.0`, `F13-17`): qué busca, dicho
 * una vez, para que «Hoy» le muestre sólo eso. Un caso de `F13-08`, los
 * barrios (con o sin los que los tocan), los tipos, un rango de precio en
 * dólares y el umbral de «casi pasa»: la baja que el owner está dispuesto a
 * pedir, como fracción del precio.
 *
 * Vive en `re_theses` como revisiones append-only por tesis: editar es una
 * revisión nueva, archivar también; nada se borra.
 *
 * Desde `1.1.0` (`F13-20`, migración `0069`) una tesis puede pedir «el mejor
 * uso» (`best_use`) en lugar de un caso: entra la unidad con el negocio que
 * más deja (`best-use-1.0.0`). Una revisión `1.0.0` se lee igual. `1.2.0`
 * (`F13-22`, migración `0074`) suma ampliar y `1.3.0` (`F13-24`, `0075`)
 * cochera.
 */
export const REAL_ESTATE_THESIS_VERSION = "real-estate-thesis-1.3.0";

/** Los casos de `F13-08` y el mejor uso de `F13-20`. */
export const THESIS_DEAL_KINDS = [...DEAL_KINDS, "best_use"] as const;
export type ThesisDealKind = (typeof THESIS_DEAL_KINDS)[number];

export const THESIS_NAME_MAX_LENGTH = 60;
export const THESIS_MAX_BARRIOS = 30;
/** El umbral por defecto de «casi pasa»: hasta un 15 % de baja. */
export const DEFAULT_ALMOST_WITHIN: number = VERDICT_TERMS.almostWithin;

export type ThesisDefinition = {
  readonly name: string;
  readonly dealKind: ThesisDealKind;
  /** Claves de barrio de la capa de la Municipalidad (`cordoba-barrios`). */
  readonly barrios: readonly string[];
  /** También los barrios que tocan a esos (`barrio-adjacency-1.0.0`). */
  readonly includeNeighbors: boolean;
  readonly propertyTypes: readonly PropertyType[];
  /** Dólares enteros; `null` sin límite. */
  readonly priceMinUsd: number | null;
  readonly priceMaxUsd: number | null;
  /** Baja máxima, como fracción del precio, para «casi pasa». */
  readonly almostWithin: number;
  readonly archived: boolean;
};

export type Thesis = ThesisDefinition & {
  readonly thesisId: string;
  readonly revision: number;
  readonly recordedAt: string;
};

const usd = z.number().int().min(1).max(100_000_000).nullable();

const name = z
  .string()
  .max(THESIS_NAME_MAX_LENGTH)
  .refine((value) => !/[\u0000-\u001f\u007f]/u.test(value), "control_char")
  .transform((value) => value.trim().replace(/\s+/gu, " "))
  .refine((value) => value.length > 0, "empty_name");

/** Lo que la Server Action acepta: cerrado; el id lo da el servidor. */
export const thesisRequestSchema = z
  .object({
    thesisId: z.string().uuid().nullable(),
    name,
    dealKind: z.enum(THESIS_DEAL_KINDS),
    barrios: z
      .array(z.string().regex(/^[a-z0-9/ ]{1,64}$/u))
      .min(1)
      .max(THESIS_MAX_BARRIOS),
    includeNeighbors: z.boolean(),
    propertyTypes: z
      .array(z.enum(PROPERTY_TYPES))
      .min(1)
      .max(PROPERTY_TYPES.length),
    priceMinUsd: usd,
    priceMaxUsd: usd,
    almostWithin: z.number().min(0.01).max(0.5),
    archived: z.boolean(),
  })
  .strict()
  .refine(
    (value) =>
      value.priceMinUsd === null ||
      value.priceMaxUsd === null ||
      value.priceMinUsd <= value.priceMaxUsd,
    { message: "price_range_inverted", path: ["priceMaxUsd"] },
  )
  .transform((value) => ({
    ...value,
    barrios: [...new Set(value.barrios)].sort(),
    propertyTypes: PROPERTY_TYPES.filter((type) =>
      value.propertyTypes.includes(type),
    ),
    // Dos decimales de fracción: un punto porcentual entero.
    almostWithin: Math.round(value.almostWithin * 100) / 100,
  }));

export type ThesisRequest = z.output<typeof thesisRequestSchema>;

/** Sólo los campos de la definición, en un orden fijo. */
export function definitionOf(source: ThesisDefinition): ThesisDefinition {
  return {
    name: source.name,
    dealKind: source.dealKind,
    barrios: source.barrios,
    includeNeighbors: source.includeNeighbors,
    propertyTypes: source.propertyTypes,
    priceMinUsd: source.priceMinUsd,
    priceMaxUsd: source.priceMaxUsd,
    almostWithin: source.almostWithin,
    archived: source.archived,
  };
}

/** `true` si la revisión no cambiaría nada. */
export function sameDefinition(
  a: ThesisDefinition,
  b: ThesisDefinition,
): boolean {
  return JSON.stringify(definitionOf(a)) === JSON.stringify(definitionOf(b));
}

/** Los barrios que cubre la tesis, con sus vecinos si los pide. */
export function thesisBarrios(
  thesis: ThesisDefinition,
  neighbors: ReadonlyMap<string, readonly string[]>,
): ReadonlySet<string> {
  const barrios = new Set(thesis.barrios);
  if (thesis.includeNeighbors)
    for (const barrio of thesis.barrios)
      for (const neighbor of neighbors.get(barrio) ?? []) barrios.add(neighbor);
  return barrios;
}

/** Si una unidad entra en la tesis: tipo, barrio y precio en dólares. */
export function thesisMatches(
  thesis: ThesisDefinition,
  barrios: ReadonlySet<string>,
  unit: {
    readonly propertyType: PropertyType;
    readonly barrio: string | null;
    readonly priceUsd: number | null;
  },
): boolean {
  if (!thesis.propertyTypes.includes(unit.propertyType)) return false;
  if (unit.barrio === null || !barrios.has(unit.barrio)) return false;
  if (unit.priceUsd === null) return false;
  if (thesis.priceMinUsd !== null && unit.priceUsd < thesis.priceMinUsd)
    return false;
  if (thesis.priceMaxUsd !== null && unit.priceUsd > thesis.priceMaxUsd)
    return false;
  return true;
}

/**
 * La primera tesis del owner (`F13-12`): casas y PH en venta para vivir en
 * Juniors, General Paz y Rogelio Martínez. Es una propuesta que el formulario
 * ofrece cuando no hay ninguna; no se guarda sola.
 */
export const FIRST_THESIS_PROPOSAL: ThesisDefinition = {
  name: "Casa para vivir",
  dealKind: "livein",
  barrios: ["general paz", "juniors", "rogelio martinez"],
  includeNeighbors: false,
  propertyTypes: ["house", "ph"],
  priceMinUsd: null,
  priceMaxUsd: null,
  almostWithin: DEFAULT_ALMOST_WITHIN,
  archived: false,
};

export type { DealKind } from "./deal-kinds";
