import type { PriceEvent } from "@/modules/prices/domain/daily-close";
import type { CedearRatio } from "@/modules/cedears/domain/cedear-claim";
import { divide, formatDecimal, parseDecimal, ZERO } from "./decimal-policy";
import {
  valuePerListedUnit,
  type MarketClose,
  type MarketPriceComparison,
} from "./market-implied";

export const CEDEAR_PESO_VALUE_VERSION = "cedear-peso-value-1.0.0";
/**
 * `1.1.0` (`F6-55`, ADR 0087): una corrida en EUR comparada con su cierre en
 * USD (`market-price-comparison-1.1.0`). El CCL implícito sale del cierre
 * **listado** en dólares, y el valor por acción pasa a dólares con el mismo
 * cambio del día antes de multiplicarse por él. Con un ADS (`F6-58`) pasa también
 * por la razón del programa: el subyacente del CEDEAR es el ADS. Sin conversión,
 * `1.0.0`.
 */
export const CONVERTED_CEDEAR_PESO_VALUE_VERSION = "cedear-peso-value-1.1.0";
export type CedearPesoUnavailable =
  | "no_byma_symbol"
  | "no_ratio"
  | "invalid_ratio"
  | "no_cedear_close_at_as_of"
  | "underlying_not_comparable"
  | "currency_mismatch"
  | "non_positive_close"
  | "invalid_number"
  | "ratio_after_price_date"
  | "split_after_ratio_basis";
export type CedearPesoValue = {
  readonly version:
    | typeof CEDEAR_PESO_VALUE_VERSION
    | typeof CONVERTED_CEDEAR_PESO_VALUE_VERSION;
} & (
  | {
      readonly status: "computed";
      readonly price: MarketClose;
      readonly underlyingPrice: MarketClose;
      readonly implicitCcl: string;
      readonly valueArs: string;
    }
  | { readonly status: "unavailable"; readonly reason: CedearPesoUnavailable }
);

/** Same-day raw closes. A conversion of the USD value, not a new valuation. */
export function cedearPesoValue(input: {
  readonly asOf: string;
  readonly symbol: string | null;
  readonly ratio: CedearRatio | null;
  readonly ratioKnownOn: string | null;
  readonly events: readonly Pick<PriceEvent, "eventType" | "effectiveOn">[];
  readonly comparison: MarketPriceComparison;
  readonly closes: readonly MarketClose[];
}): CedearPesoValue {
  const unavailable = (reason: CedearPesoUnavailable): CedearPesoValue => ({
    status: "unavailable",
    version: CEDEAR_PESO_VALUE_VERSION,
    reason,
  });
  if (input.symbol === null) return unavailable("no_byma_symbol");
  if (input.ratio === null) return unavailable("no_ratio");
  if (input.ratioKnownOn === null || input.ratioKnownOn > input.asOf)
    return unavailable("ratio_after_price_date");
  if (
    input.events.some(
      (event) =>
        event.eventType === "split" &&
        event.effectiveOn >= input.ratioKnownOn! &&
        event.effectiveOn <= input.asOf,
    )
  )
    return unavailable("split_after_ratio_basis");
  if (input.comparison.status !== "compared")
    return unavailable("underlying_not_comparable");
  const storedPrice = input.closes.find((row) => row.marketDate === input.asOf);
  if (storedPrice === undefined) return unavailable("no_cedear_close_at_as_of");
  const price: MarketClose = {
    marketDate: storedPrice.marketDate,
    close: storedPrice.close,
    currency: storedPrice.currency,
  };
  const conversion = input.comparison.conversion;
  const underlying = conversion?.listed ?? input.comparison.price;
  if (price.currency !== "ARS" || underlying.currency !== "USD")
    return unavailable("currency_mismatch");
  if (underlying.marketDate !== input.asOf)
    return unavailable("underlying_not_comparable");
  try {
    const depositary = parseDecimal(
      input.ratio.depositaryUnits,
      "depositaryUnits",
    );
    const units = parseDecimal(input.ratio.underlyingUnits, "underlyingUnits");
    if (!depositary.gt(ZERO) || !units.gt(ZERO))
      return unavailable("invalid_ratio");
    const ars = parseDecimal(price.close, "cedearClose");
    const usd = parseDecimal(underlying.close, "underlyingClose");
    if (!ars.gt(ZERO) || !usd.gt(ZERO))
      return unavailable("non_positive_close");
    const ccl = divide(ars.times(depositary), usd.times(units), "implicitCcl");
    const valuePerShareUsd = parseDecimal(
      valuePerListedUnit(input.comparison.valuePerShare, conversion),
      "valuePerShare",
    );
    const value = divide(
      valuePerShareUsd.times(units),
      depositary,
      "cedearUsd",
    ).times(ccl);
    return {
      status: "computed",
      version:
        conversion === undefined
          ? CEDEAR_PESO_VALUE_VERSION
          : CONVERTED_CEDEAR_PESO_VALUE_VERSION,
      price,
      underlyingPrice: underlying,
      implicitCcl: formatDecimal(ccl, "implicitCcl"),
      valueArs: formatDecimal(value, "cedearValueArs"),
    };
  } catch {
    return unavailable("invalid_number");
  }
}
