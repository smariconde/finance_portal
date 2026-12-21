import {
  developResidual,
  remodelCost,
  scopeOf,
  type DealContext,
} from "./deal-cases";
import { BREAKEVEN_KINDS, type BreakevenKind } from "./deal-breakeven";
import { expandParts } from "./deal-expand";
import type { RemodelScope } from "./deal-parameters";
import {
  atQuantile,
  maxPurchaseOf,
  type DealCases,
  type MaxPurchase,
} from "./deal-stress";
import {
  buyFactor,
  flipMonths,
  requiredGrowth,
  resaleValueAt,
  scheduledWorksDiscount,
  sellFactor,
  STRICT_VALUE,
  strictWorksFactorOf,
} from "./deal-settings";

/**
 * El desglose de un negocio (`deal-ledger-1.0.0`, `F15-15`): las cifras de
 * donde sale su precio máximo, en el escenario base (obra al costo) y en el
 * estricto (obra con su colchón), para que quien lo lee —el asistente del
 * owner— pueda rehacer la cuenta sin adivinar un factor. No decide nada: los
 * máximos salen de `maxPurchaseOf`, el mismo de `deal-stress`, y ninguna
 * fórmula se repite con otro número. Se calcula al publicar la evaluación y no
 * entra en ningún hash.
 *
 * Cada negocio que vende: lo invertido es la compra con sus gastos más la
 * obra; la venta se publica, se cierra con la baja de negociación y deja un
 * neto después de gastos y comisión; la ganancia es ese neto menos lo
 * invertido. Los que rentan dicen el alquiler bruto y el neto por año.
 */
export const DEAL_LEDGER_VERSION = "deal-ledger-1.0.0";

export type LedgerWork = {
  readonly item: "remodel" | "construction" | "demolition" | "parking_works";
  readonly usd: number;
};

export type LedgerSale = {
  readonly item: "home" | "home_as_is" | "new_units";
  /** A cuánto se publica. */
  readonly listUsd: number;
};

export type LedgerScenario = {
  /** Por cuánto se multiplica la obra: 1 en el base. */
  readonly worksFactor: number;
  /** El precio pedido con los gastos y la comisión de la compra. */
  readonly purchaseUsd: number;
  readonly works: readonly LedgerWork[];
  readonly worksUsd: number;
  /** Compra más obra: el capital, sin descontar. */
  readonly investedUsd: number;
  /** Los que venden. */
  readonly sale: {
    readonly items: readonly LedgerSale[];
    readonly listUsd: number;
    /** Después de la baja de negociación. */
    readonly closeUsd: number;
    /** Después de gastos y comisión de la venta. */
    readonly netUsd: number;
    readonly profitUsd: number;
    /** Ganancia sobre lo invertido, en todo el plazo. */
    readonly returnOnInvested: number;
  } | null;
  /** Los que rentan. */
  readonly rent: {
    readonly monthlyUsd: number;
    /** Plazas de una playa; 1 en lo demás. */
    readonly units: number;
    readonly grossYearUsd: number;
    readonly netYearUsd: number;
    readonly netYield: number;
  } | null;
  readonly maxPurchaseUsd: number;
};

export type DealLedger = {
  readonly kind: BreakevenKind;
  readonly caseVersion: string;
  /** El alcance de la obra de una vivienda; `null` donde no hay reforma. */
  readonly scope: RemodelScope | null;
  readonly factors: {
    readonly buy: number;
    readonly closingDiscount: number;
    readonly sell: number;
    /** Meses del negocio; `null` si renta. */
    readonly months: number | null;
    /** Cuánto tiene que crecer lo invertido en esos meses. */
    readonly requiredGrowth: number | null;
    /** Lo que vale hoy cada dólar de obra que se paga en su momento. */
    readonly worksDiscount: number | null;
    readonly occupancy: number | null;
    readonly expenses: number | null;
    /** La renta neta que se le pide. */
    readonly requiredYield: number | null;
  };
  readonly base: LedgerScenario;
  readonly strict: LedgerScenario;
};

const usd = (value: number) => Math.round(value);
const ratio = (value: number) => Number(value.toFixed(6));

type Parts = {
  readonly works: readonly LedgerWork[];
  readonly sales?: readonly LedgerSale[];
  readonly rent?: {
    readonly monthlyUsd: number;
    readonly units: number;
    readonly netYearUsd: number;
  };
};

function scenarioOf(input: {
  readonly context: DealContext;
  readonly worksFactor: number;
  readonly parts: Parts;
  readonly maxPurchase: MaxPurchase;
}): LedgerScenario {
  const { context, worksFactor, parts } = input;
  const p = context.parameters;
  const purchase = context.priceUsd! * buyFactor(p);
  const works = parts.works.reduce((sum, work) => sum + work.usd, 0);
  const invested = purchase + works;
  const list = (parts.sales ?? []).reduce((sum, sale) => sum + sale.listUsd, 0);
  const close = list * (1 - p.closingDiscount);
  const net = close * sellFactor(p);
  return {
    worksFactor: ratio(worksFactor),
    purchaseUsd: usd(purchase),
    works: parts.works.map((work) => ({ ...work, usd: usd(work.usd) })),
    worksUsd: usd(works),
    investedUsd: usd(invested),
    sale:
      parts.sales === undefined
        ? null
        : {
            items: parts.sales.map((sale) => ({
              ...sale,
              listUsd: usd(sale.listUsd),
            })),
            listUsd: usd(list),
            closeUsd: usd(close),
            netUsd: usd(net),
            profitUsd: usd(net - invested),
            returnOnInvested: ratio((net - invested) / invested),
          },
    rent:
      parts.rent === undefined
        ? null
        : {
            monthlyUsd: usd(parts.rent.monthlyUsd),
            units: parts.rent.units,
            grossYearUsd: usd(parts.rent.monthlyUsd * 12 * parts.rent.units),
            netYearUsd: usd(parts.rent.netYearUsd),
            netYield: ratio(parts.rent.netYearUsd / invested),
          },
    maxPurchaseUsd: usd(
      input.maxPurchase({
        value: atQuantile(STRICT_VALUE),
        worksFactor,
        rentScale: 1,
      }),
    ),
  };
}

/** El desglose de un negocio calculado, o `null` sin caso o sin precio. */
export function dealLedger(
  kind: BreakevenKind,
  context: DealContext,
  cases: DealCases,
): DealLedger | null {
  const maxPurchase = maxPurchaseOf(kind, context, cases);
  if (maxPurchase === null || context.priceUsd === null) return null;
  const p = context.parameters;
  const base = {
    buy: ratio(buyFactor(p)),
    closingDiscount: p.closingDiscount,
    sell: ratio(sellFactor(p)),
    months: null,
    requiredGrowth: null,
    worksDiscount: null,
    occupancy: null,
    expenses: null,
    requiredYield: null,
  } satisfies DealLedger["factors"];
  const assemble = (
    header: Pick<DealLedger, "caseVersion" | "scope"> & {
      readonly factors?: Partial<DealLedger["factors"]>;
    },
    partsAt: (worksFactor: number) => Parts,
  ): DealLedger => {
    const at = (worksFactor: number) =>
      scenarioOf({
        context,
        worksFactor,
        parts: partsAt(worksFactor),
        maxPurchase,
      });
    return {
      kind,
      caseVersion: header.caseVersion,
      scope: header.scope,
      factors: { ...base, ...header.factors },
      base: at(1),
      strict: at(strictWorksFactorOf(kind, p)),
    };
  };
  const sells = (months: number, paidAlong: boolean) => ({
    months,
    requiredGrowth: ratio(requiredGrowth(months, p)),
    worksDiscount: paidAlong ? ratio(scheduledWorksDiscount(months, p)) : null,
  });

  switch (kind) {
    case "flip": {
      const result = cases.flip;
      if (result.status !== "computed") return null;
      const { scope } = scopeOf(context);
      return assemble(
        {
          caseVersion: result.version,
          scope,
          factors: sells(flipMonths(scope, p), false),
        },
        (factor) => ({
          works: [
            { item: "remodel", usd: remodelCost(context, scope) * factor },
          ],
          sales: [
            {
              item: "home",
              listUsd: resaleValueAt(
                context.band!,
                context.band![STRICT_VALUE],
                scope,
                p,
              ),
            },
          ],
        }),
      );
    }
    case "rent": {
      const result = cases.rent;
      if (result.status !== "computed") return null;
      return assemble(
        {
          caseVersion: result.version,
          scope: result.scope,
          factors: {
            occupancy: result.occupancy,
            expenses: result.expensesPct,
            requiredYield: p.rentYield,
          },
        },
        (factor) => ({
          works:
            result.scope === null
              ? []
              : [{ item: "remodel", usd: result.worksUsd * factor }],
          rent: {
            monthlyUsd: result.market.monthlyUsd[STRICT_VALUE],
            units: 1,
            netYearUsd: result.netYearUsd[STRICT_VALUE],
          },
        }),
      );
    }
    case "develop": {
      const result = cases.develop;
      if (result.status !== "computed") return null;
      const perM2 = context.newApartmentPerM2![STRICT_VALUE];
      return assemble(
        {
          caseVersion: result.version,
          scope: null,
          factors: sells(p.developMonths, true),
        },
        (factor) => {
          const { construction, demolition } = developResidual(
            context,
            result.buildableM2,
            perM2,
            factor,
          );
          return {
            works: [
              { item: "demolition", usd: demolition },
              { item: "construction", usd: construction - demolition },
            ],
            sales: [
              {
                item: "new_units",
                listUsd: result.buildableM2 * p.sellable * perM2,
              },
            ],
          };
        },
      );
    }
    case "expand": {
      const result = cases.expand;
      if (result.status !== "computed") return null;
      const perM2 = context.newApartmentPerM2![STRICT_VALUE];
      return assemble(
        {
          caseVersion: result.version,
          scope: null,
          factors: sells(p.expandMonths, true),
        },
        (factor) => ({
          works: [
            {
              item: "construction",
              usd: expandParts(context, result.plan.newM2, perM2, factor)
                .construction,
            },
          ],
          sales: [
            {
              item: "home_as_is",
              listUsd:
                Math.min(context.priceUsd!, context.band!.p50) *
                result.houseFactor,
            },
            { item: "new_units", listUsd: result.plan.newM2 * perM2 },
          ],
        }),
      );
    }
    case "parking": {
      const result = cases.parking;
      if (result.status !== "computed") return null;
      return assemble(
        {
          caseVersion: result.version,
          scope: null,
          factors: {
            occupancy: p.parkingOccupancy,
            expenses: p.parkingExpenses,
            requiredYield: p.parkingYield,
          },
        },
        (factor) => ({
          works: [
            { item: "demolition", usd: result.demolitionUsd * factor },
            {
              item: "parking_works",
              usd: (result.capexUsd - result.demolitionUsd) * factor,
            },
          ],
          rent: {
            monthlyUsd: result.rent.usdPerMonth[STRICT_VALUE],
            units: result.spaces,
            netYearUsd: result.netYearUsd[STRICT_VALUE],
          },
        }),
      );
    }
  }
}

/** El desglose de cada negocio calculado de una casa. */
export function dealLedgers(
  context: DealContext,
  cases: DealCases,
): readonly DealLedger[] {
  return BREAKEVEN_KINDS.flatMap((kind) => {
    const ledger = dealLedger(kind, context, cases);
    return ledger === null ? [] : [ledger];
  });
}
