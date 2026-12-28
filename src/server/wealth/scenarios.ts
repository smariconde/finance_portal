import "server-only";

import {
  sessionOf,
  settlesOnFrom,
} from "@/modules/wealth/domain/byma-settlement";
import { scenarioBook } from "@/modules/wealth/domain/scenario-book";
import { isFixedIncome } from "@/modules/wealth/domain/wealth-instrument";
import type { WealthPortfolio } from "@/modules/wealth/domain/wealth-portfolio";
import type { ScenarioBook } from "@/modules/wealth/domain/wealth-scenarios";
import { getWealthAccountStore } from "@/server/persistence/trading/get-wealth-account-store";

import { loadWealthView } from "./wealth-portfolio";

export type ScenariosView = {
  readonly hasHolders: boolean;
  /** La lectura más vieja de las cuentas. */
  readonly capturedAt: string | null;
  readonly missing: readonly string[];
  /** `null` sin cartera o sin dólar MEP. */
  readonly book: ScenarioBook | null;
};

/** A qué reacciona cada tenencia; `null` sin cuentas leídas o sin dólar MEP. */
export async function readScenarioBook(
  portfolio: WealthPortfolio,
): Promise<ScenarioBook | null> {
  const latest = portfolio.accounts
    .flatMap(({ capturedAt }) => (capturedAt === null ? [] : [capturedAt]))
    .sort()
    .at(-1);
  if (latest === undefined) return null;
  const sheets = await getWealthAccountStore().listSheets(
    portfolio.holdings
      .filter(({ assetClass }) => isFixedIncome(assetClass))
      .map(({ symbol }) => symbol),
  );
  return scenarioBook({
    portfolio,
    sheets: new Map(sheets.map(({ symbol, sheet }) => [symbol, sheet])),
    settlesOn: settlesOnFrom(sessionOf(latest)),
  });
}

/** La cartera guardada para `F16-11`. No habla con IOL ni guarda nada. */
export async function loadScenarios(now: string): Promise<ScenariosView> {
  const { holders, portfolio } = await loadWealthView(null, now, {
    withCompanies: false,
  });
  const captures = portfolio.accounts
    .flatMap(({ capturedAt }) => (capturedAt === null ? [] : [capturedAt]))
    .sort();
  return {
    hasHolders: holders.length > 0,
    capturedAt: captures[0] ?? null,
    missing: portfolio.missing,
    book: await readScenarioBook(portfolio),
  };
}
