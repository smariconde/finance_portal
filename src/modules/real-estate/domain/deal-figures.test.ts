import { describe, expect, it } from "vitest";

import {
  annualReturn,
  baseFigures,
  dealFigures,
  returnOnInvested,
} from "./deal-figures";
import type { DealLedger, LedgerScenario } from "./deal-ledger";

const scenario = (overrides: Partial<LedgerScenario>): LedgerScenario => ({
  worksFactor: 1,
  purchaseUsd: 104_000,
  works: [],
  worksUsd: 20_000,
  investedUsd: 124_000,
  sale: null,
  rent: null,
  maxPurchaseUsd: 0,
  ...overrides,
});

const sale = (profitUsd: number) => ({
  items: [],
  listUsd: 0,
  closeUsd: 0,
  netUsd: 0,
  profitUsd,
  returnOnInvested: 0,
});

const ledger = (
  months: number | null,
  base: LedgerScenario,
  strict: LedgerScenario,
) => ({ factors: { months }, base, strict }) as unknown as DealLedger;

describe("dealFigures", () => {
  it("un negocio que vende dice capital, plazo y ganancia en el estricto", () => {
    const flip = ledger(
      6,
      scenario({ sale: sale(15_000) }),
      scenario({
        worksFactor: 1.25,
        investedUsd: 129_000,
        sale: sale(10_000),
      }),
    );
    expect(dealFigures(flip)).toEqual({
      investedUsd: 129_000,
      months: 6,
      profitUsd: 10_000,
    });
    expect(baseFigures(flip)).toMatchObject({ profitUsd: 15_000 });
  });

  it("uno que renta dice lo que queda por año, sin plazo ni ganancia", () => {
    const at = scenario({
      rent: {
        monthlyUsd: 500,
        units: 1,
        grossYearUsd: 6_000,
        netYearUsd: 4_960,
        netYield: 0.04,
      },
    });
    const figures = dealFigures(ledger(null, at, at))!;
    expect(figures).toEqual({ investedUsd: 124_000, netYearUsd: 4_960 });
    expect(returnOnInvested(figures)).toBeCloseTo(0.04, 10);
  });
});

describe("returnOnInvested y annualReturn", () => {
  it("una pérdida es negativa y sin capital no hay retorno", () => {
    const loss = { investedUsd: 100_000, months: 6, profitUsd: -5_000 };
    expect(returnOnInvested(loss)).toBeCloseTo(-0.05, 10);
    expect(returnOnInvested({ ...loss, investedUsd: 0 })).toBeNull();
  });

  it("lleva el retorno del plazo a doce meses", () => {
    expect(annualReturn(0.1, 6)).toBeCloseTo(0.21, 10);
    expect(annualReturn(0.1, 12)).toBeCloseTo(0.1, 10);
    expect(annualReturn(-1, 6)).toBeNull();
  });
});
