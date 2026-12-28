import "server-only";

import {
  sessionOf,
  settlesOnFrom,
} from "@/modules/wealth/domain/byma-settlement";
import { scenarioBook } from "@/modules/wealth/domain/scenario-book";
import { isFixedIncome } from "@/modules/wealth/domain/wealth-instrument";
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

/** La cartera guardada para `F16-11`. No habla con IOL ni guarda nada. */
export async function loadScenarios(now: string): Promise<ScenariosView> {
  const { holders, portfolio } = await loadWealthView(null, now, {
    withCompanies: false,
  });
  const captures = portfolio.accounts
    .flatMap(({ capturedAt }) => (capturedAt === null ? [] : [capturedAt]))
    .sort();
  const latest = captures.at(-1);
  const sheets =
    latest === undefined
      ? []
      : await getWealthAccountStore().listSheets(
          portfolio.holdings
            .filter(({ assetClass }) => isFixedIncome(assetClass))
            .map(({ symbol }) => symbol),
        );
  return {
    hasHolders: holders.length > 0,
    capturedAt: captures[0] ?? null,
    missing: portfolio.missing,
    book:
      latest === undefined
        ? null
        : scenarioBook({
            portfolio,
            sheets: new Map(sheets.map(({ symbol, sheet }) => [symbol, sheet])),
            settlesOn: settlesOnFrom(sessionOf(latest)),
          }),
  };
}
