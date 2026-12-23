import {
  developCase,
  flipCase,
  liveInCase,
  type DealContext,
} from "./deal-cases";
import { expandCase } from "./deal-expand";
import { DEAL_KINDS, type DealKind } from "./deal-kinds";
import { parkingCase, type ParkingMarket } from "./deal-parking";
import { rentCase, type RentMarket } from "./deal-rent";
import { dealStress, type DealCases, type DealStress } from "./deal-stress";

/** Todos los casos de un contexto, para los tests que leen más de uno. */
export const TEST_RENT: RentMarket = {
  monthlyUsd: { p25: 500, p50: 600, p75: 700 },
  basis: "listings",
  n: 83,
  peers: 5,
};
export const TEST_NO_RENT: RentMarket = { ...TEST_RENT, peers: 0 };
const NO_PARKING: ParkingMarket = {
  rent: null,
  demand: null,
  roofRequired: false,
};

export function dealCases(
  context: DealContext,
  options: {
    readonly rent?: RentMarket;
    readonly parking?: ParkingMarket;
    readonly houseFactor?: number;
  } = {},
): DealCases {
  return {
    livein: liveInCase(context),
    flip: flipCase(context),
    rent: rentCase(context, options.rent ?? TEST_RENT),
    develop: developCase(context),
    expand: expandCase(context, options.houseFactor),
    parking: parkingCase(context, options.parking ?? NO_PARKING),
  };
}

export function dealStresses(
  context: DealContext,
  cases: DealCases,
): Record<DealKind, DealStress> {
  return Object.fromEntries(
    DEAL_KINDS.map((kind) => [kind, dealStress({ kind, context, cases })]),
  ) as Record<DealKind, DealStress>;
}
