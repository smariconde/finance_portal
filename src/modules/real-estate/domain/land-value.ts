import { z } from "zod";

/**
 * El valor de la tierra alrededor de un punto (`land-value-index-1.0.0`,
 * `F13-15`): la mediana de la valuación unitaria de la tierra urbana de IDECOR
 * (`idecor:valor_tierra_urbana_2025`, $/m²) de las parcelas que tocan una caja
 * de ~35 m alrededor del punto. Medido el 2026-12-01: entre 12 y 25 parcelas
 * por punto, 4–7 KB por pedido; una parcela de esquina vale más que las del
 * medio de la cuadra, así que la mediana es la de la cuadra.
 *
 * Es un índice de **ubicación**, en pesos de la valuación provincial de 2025:
 * no es un precio y nunca se pasa a dólares. Lo que el modelo compara son sus
 * cocientes (`log`), no su nivel. Una parcela sin valor (o con cero) no entra;
 * sin ninguna, el índice es `null` con su motivo.
 */
export const LAND_VALUE_INDEX_VERSION = "land-value-index-1.0.0";

/** La capa declarada: una valuación de otro año es otra versión del índice. */
export const LAND_VALUE_LAYER = "idecor:valor_tierra_urbana_2025";

/** Media caja alrededor del punto, en grados: ~33 m en latitud y longitud. */
export const LAND_VALUE_BOX = { latitude: 0.0003, longitude: 0.00035 } as const;

export type LandValueParcel = {
  /** Nomenclatura provincial de 16 dígitos. */
  readonly nomenclature: string;
  /** $/m² de tierra de la valuación, o `null` si la capa no lo publica. */
  readonly arsPerM2: number | null;
};

export const landValueParcelSchema: z.ZodType<LandValueParcel> = z.strictObject(
  {
    nomenclature: z.string().regex(/^\d{16}$/u),
    arsPerM2: z.number().finite().positive().nullable(),
  },
);

export type LandValueIndex =
  | {
      readonly status: "measured";
      /** Mediana de $/m² de las parcelas con valor. */
      readonly arsPerM2: number;
      /** Parcelas con valor que la sostienen. */
      readonly n: number;
    }
  | {
      readonly status: "unavailable";
      readonly reason: "no_parcels" | "no_values";
    };

/** Los valores de una consulta, sin sus parcelas: `null` es una sin valor. */
export const landValueAmountsSchema = z.array(
  z.number().finite().positive().nullable(),
);

/** Lo único de cada parcela que entra en el índice. */
export type LandValueAmount = Pick<LandValueParcel, "arsPerM2">;

export function landValueIndex(
  parcels: readonly LandValueAmount[],
): LandValueIndex {
  if (parcels.length === 0)
    return { status: "unavailable", reason: "no_parcels" };
  const values = parcels
    .map((parcel) => parcel.arsPerM2)
    .filter((value): value is number => value !== null && value > 0)
    .sort((a, b) => a - b);
  if (values.length === 0)
    return { status: "unavailable", reason: "no_values" };
  const middle = Math.floor(values.length / 2);
  return {
    status: "measured",
    arsPerM2:
      values.length % 2 === 1
        ? values[middle]
        : (values[middle - 1] + values[middle]) / 2,
    n: values.length,
  };
}

/** El índice de cada punto consultado, sólo los medidos. */
export function landValueIndexes(
  lookups: ReadonlyMap<string, readonly LandValueAmount[]>,
): Map<string, number> {
  const indexes = new Map<string, number>();
  for (const [pointKey, parcels] of lookups) {
    const index = landValueIndex(parcels);
    if (index.status === "measured") indexes.set(pointKey, index.arsPerM2);
  }
  return indexes;
}
