import type { DealGap } from "../domain/deal-cases";
import {
  negotiationLeverage,
  type CurrentCase,
  type NegotiationLeverage,
} from "../domain/negotiation-leverage";
import {
  foldNegotiation,
  type FrozenCase,
  type NegotiationCase,
  type NegotiationEntry,
  type NegotiationOffer,
  type NegotiationState,
} from "../domain/negotiation-log";
import type { ListingDeals } from "./listing-deals";
import type { ListingMarketReading } from "./listing-market";
import {
  rateOn,
  type ListingValuationReading,
  type UsdArsRate,
} from "./listing-valuation";

/**
 * La negociación de un aviso (`F13-09`), armada al leer: el registro del
 * owner, el rango, la retirada y las palancas de su unidad. No abre red; la
 * única escritura es la de la Server Action que anota una entrada.
 */
export type ListingNegotiation = {
  readonly state: NegotiationState;
  readonly leverage: NegotiationLeverage;
  /** Cada oferta con su monto en dólares; una en pesos sin tipo de cambio es `null`. */
  readonly offers: readonly (NegotiationOffer & {
    readonly sequence: number;
    readonly usd: number | null;
    readonly rateOn: string | null;
  })[];
  /** Qué casos se pueden elegir hoy, con su precio máximo o por qué no. */
  readonly cases: readonly CaseOption[];
};

export type CaseOption =
  | {
      readonly dealCase: NegotiationCase;
      readonly status: "computed";
      readonly frozen: FrozenCase;
    }
  | {
      readonly dealCase: NegotiationCase;
      readonly status: "unavailable";
      readonly gaps: readonly DealGap[];
    };

const ORDER: readonly NegotiationCase[] = [
  "livein",
  "flip",
  "develop",
  "expand",
  "parking",
];

/** La cifra de un caso tal como se congelaría si el owner lo eligiera ahora. */
export function caseOption(
  deals: ListingDeals | null,
  dealCase: NegotiationCase,
): CaseOption {
  if (deals === null || deals.context.priceUsd === null)
    return { dealCase, status: "unavailable", gaps: ["no_price"] };
  const askingUsd = Math.round(deals.context.priceUsd);
  if (dealCase === "develop") {
    const result = deals.develop;
    if (result.status !== "computed")
      return { dealCase, status: "unavailable", gaps: result.gaps };
    return {
      dealCase,
      status: "computed",
      frozen: {
        dealCase,
        version: result.version,
        inputHash: result.inputHash,
        maxPurchaseUsd: result.maxOfferUsd,
        askingUsd,
      },
    };
  }
  const result =
    dealCase === "livein"
      ? deals.liveIn
      : dealCase === "expand"
        ? deals.expand
        : dealCase === "parking"
          ? deals.parking
          : deals.flip;
  if (result.status !== "computed")
    return { dealCase, status: "unavailable", gaps: result.gaps };
  return {
    dealCase,
    status: "computed",
    frozen: {
      dealCase,
      version: result.version,
      inputHash: result.inputHash,
      maxPurchaseUsd: result.maxPurchaseUsd,
      askingUsd,
    },
  };
}

export function readListingNegotiation(input: {
  readonly listingKey: string;
  readonly entries: readonly NegotiationEntry[];
  readonly market: ListingMarketReading | null;
  readonly valuation: ListingValuationReading | null;
  readonly deals: ListingDeals | null;
  readonly rates: readonly UsdArsRate[];
}): ListingNegotiation {
  const state = foldNegotiation(input.entries);
  const { market, valuation } = input;
  const unitId = market?.units.unitOf.get(input.listingKey) ?? null;
  const history =
    unitId === null ? null : (market!.histories.get(unitId) ?? null);
  const stale =
    unitId === null ? null : (market!.staleness.get(unitId) ?? null);

  const unit = valuation?.units.get(input.listingKey);
  const facts = market?.listings.get(input.listingKey)?.revisions.at(-1)?.facts;
  const segment =
    facts === undefined
      ? undefined
      : valuation?.segments.get(facts.propertyType);
  const reading =
    unit !== undefined && segment?.status === "published"
      ? segment.units.get(unit.key)
      : undefined;

  const cases = ORDER.map((dealCase) => caseOption(input.deals, dealCase));
  const chosen = state.chosenCase;
  const currentOption =
    chosen === null ? null : cases.find((c) => c.dealCase === chosen.dealCase)!;
  const currentCase: CurrentCase | null =
    currentOption === null
      ? null
      : currentOption.status === "computed"
        ? {
            dealCase: currentOption.dealCase,
            inputHash: currentOption.frozen.inputHash,
            maxPurchaseUsd: currentOption.frozen.maxPurchaseUsd,
          }
        : {
            dealCase: currentOption.dealCase,
            inputHash: null,
            maxPurchaseUsd: null,
          };

  const leverage = negotiationLeverage({
    askingUsd: unit?.priceUsd ?? null,
    band: reading?.bandTotal ?? null,
    percentile: reading?.percentile ?? null,
    history,
    staleness: stale,
    chosenCase: chosen,
    currentCase,
  });

  const offers = state.offers.map((offer) => {
    if (offer.currency === "USD")
      return {
        ...offer,
        usd: Math.round(Number(offer.amount)),
        rateOn: null,
      };
    const rate = rateOn(input.rates, offer.occurredOn);
    return {
      ...offer,
      usd:
        rate === null
          ? null
          : Math.round(Number(offer.amount) / rate.arsPerUsd),
      rateOn: rate?.on ?? null,
    };
  });

  return { state, leverage, offers, cases };
}
