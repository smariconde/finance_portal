import type { AvmUnit } from "./avm-comparable";

/**
 * Un control del precio que no depende del modelo de comparables
 * (`land-value-plausibility-1.0.0`, `F15-01`). Quien compra una parcela
 * entera compra al menos su tierra; si el precio pedido es una fracción de lo
 * que el mercado paga por esa tierra, lo más probable es un aviso mal cargado
 * (pesos como dólares, otro inmueble, un terreno en m² que eran hectáreas).
 *
 * - **La relación mercado/VUT** se mide sobre los **terrenos en venta**: la
 *   mediana de `precio USD / (valor de la tierra $/m² × m² de terreno)`, con
 *   el índice de IDECOR del punto (`land-value-index-1.0.0`). Absorbe el tipo
 *   de cambio y lo que la valuación fiscal de 2025 queda atrás del mercado:
 *   nunca se pasa el índice a dólares. Con menos de `minLandListings`
 *   terrenos no hay relación y el control no decide.
 * - **La tierra de una casa** vale esa relación por su índice y su terreno.
 *   Pide menos de `floorFraction` de eso: «por debajo del valor de la
 *   tierra».
 *
 * Sólo para la parcela entera (`purchased-object-1.0.0`): una unidad de PH o
 * un departamento no compra el lote.
 *
 * Medido el 2026-12-11 sobre la réplica del 2026-12-09: 101 terrenos con
 * índice, relación mediana 0,000802 USD por peso de VUT; las casas sobre su
 * parcela piden al p05 0,83 veces su tierra y al p50 2,68 veces, los terrenos
 * al p05 0,27 veces la mediana. Un tercio deja 11 de 592 parcelas enteras.
 */
export const LAND_VALUE_PLAUSIBILITY_VERSION = "land-value-plausibility-1.0.0";

export const LAND_VALUE_PLAUSIBILITY_PARAMETERS = {
  minLandListings: 30,
  floorFraction: 1 / 3,
} as const;

export type MarketLandRatio =
  | {
      readonly status: "measured";
      /** USD de precio por peso de VUT × m², mediana de los terrenos. */
      readonly usdPerVutArs: number;
      readonly n: number;
    }
  | { readonly status: "insufficient"; readonly n: number };

/** El lote con que se compara: el terreno, o la superficie de un terreno. */
export function lotAreaOf(
  unit: Pick<AvmUnit, "propertyType" | "areaM2" | "landAreaM2">,
): number | null {
  const lot = unit.propertyType === "land" ? unit.areaM2 : unit.landAreaM2;
  return lot !== null && lot > 0 ? lot : null;
}

export function marketLandRatio(
  units: Iterable<
    Pick<
      AvmUnit,
      "propertyType" | "priceUsd" | "areaM2" | "landAreaM2" | "landValue"
    >
  >,
): MarketLandRatio {
  const ratios: number[] = [];
  for (const unit of units) {
    if (unit.propertyType !== "land") continue;
    const lot = lotAreaOf(unit);
    if (
      lot === null ||
      unit.landValue === null ||
      !(unit.landValue > 0) ||
      !(unit.priceUsd > 0)
    )
      continue;
    ratios.push(unit.priceUsd / (unit.landValue * lot));
  }
  if (ratios.length < LAND_VALUE_PLAUSIBILITY_PARAMETERS.minLandListings)
    return { status: "insufficient", n: ratios.length };
  ratios.sort((a, b) => a - b);
  const middle = Math.floor(ratios.length / 2);
  return {
    status: "measured",
    usdPerVutArs:
      ratios.length % 2 === 1
        ? ratios[middle]
        : (ratios[middle - 1] + ratios[middle]) / 2,
    n: ratios.length,
  };
}

export type LandValuePlausibility =
  | {
      readonly status: "measured";
      /** Lo que el mercado pagaría por su tierra, en dólares enteros. */
      readonly landUsd: number;
      /** Precio / tierra. */
      readonly ratio: number;
      readonly belowLand: boolean;
    }
  | {
      readonly status: "not_measured";
      readonly reason:
        | "not_whole_parcel"
        | "no_lot_area"
        | "no_land_value"
        | "no_market_ratio"
        | "no_price";
    };

export function landValuePlausibility(input: {
  readonly wholeParcel: boolean;
  readonly priceUsd: number | null;
  readonly lotAreaM2: number | null;
  /** $/m² de VUT alrededor del punto, o `null`. */
  readonly landValue: number | null;
  readonly market: MarketLandRatio;
}): LandValuePlausibility {
  const no = (
    reason: Extract<
      LandValuePlausibility,
      { status: "not_measured" }
    >["reason"],
  ) => ({ status: "not_measured", reason }) as const;
  if (!input.wholeParcel) return no("not_whole_parcel");
  if (input.priceUsd === null || !(input.priceUsd > 0)) return no("no_price");
  if (input.lotAreaM2 === null || !(input.lotAreaM2 > 0))
    return no("no_lot_area");
  if (input.landValue === null || !(input.landValue > 0))
    return no("no_land_value");
  if (input.market.status !== "measured") return no("no_market_ratio");
  const land = input.market.usdPerVutArs * input.landValue * input.lotAreaM2;
  const ratio = input.priceUsd / land;
  return {
    status: "measured",
    landUsd: Math.round(land),
    ratio,
    belowLand: ratio < LAND_VALUE_PLAUSIBILITY_PARAMETERS.floorFraction,
  };
}
