import "server-only";

import {
  buildSavingsPortfolio,
  type SavingsPortfolio,
} from "@/modules/savings/domain/savings-portfolio";
import type { SavingsPortfolioReading } from "@/modules/savings/domain/savings-reading";
import type { CedearCompany } from "@/modules/wealth/domain/cedear-company";
import type { IolInstrumentSheet } from "@/modules/wealth/domain/iol-instrument-sheet";
import type { Holding } from "@/modules/wealth/domain/wealth-portfolio";
import { isFixedIncome } from "@/modules/wealth/domain/wealth-instrument";
import { getSavingsStore } from "@/server/persistence/trading/get-savings-store";
import { getWealthAccountStore } from "@/server/persistence/trading/get-wealth-account-store";
import { safeErrorSummary } from "@/server/trading/safe-error";
import { companiesOf } from "@/server/wealth/wealth-portfolio";

export type SavingsView = {
  readonly savings: SavingsPortfolio;
  /** `null`: la base de análisis no respondió. */
  readonly companies: readonly CedearCompany[] | null;
};

/** Las fichas son un agregado: sin ellas falta un corte, no la cartera. */
export async function sheetsOf(
  symbols: readonly string[],
): Promise<ReadonlyMap<string, IolInstrumentSheet>> {
  if (symbols.length === 0) return new Map();
  try {
    const rows = await getWealthAccountStore().listSheets(symbols);
    return new Map(
      rows.flatMap(({ symbol, sheet }): [string, IolInstrumentSheet][] =>
        sheet === null ? [] : [[symbol, sheet]],
      ),
    );
  } catch (error) {
    console.error("savings sheets failed", safeErrorSummary(error));
    return new Map();
  }
}

/**
 * La última lectura de Balanz como cartera (`F17-02`, ADR 0094). `null`: todavía no
 * llegó ninguna. No abre la red: la lectura la manda la extensión.
 */
export async function loadSavingsView(
  now: string,
): Promise<SavingsView | null> {
  const reading: SavingsPortfolioReading | null =
    await getSavingsStore().latest();
  if (reading === null) return null;

  const bare = buildSavingsPortfolio({ reading, sheets: new Map() });
  const symbolsOf = (keep: (holding: Holding) => boolean) =>
    bare.portfolio.holdings.filter(keep).map(({ symbol }) => symbol);
  const [sheets, companies] = await Promise.all([
    sheetsOf(symbolsOf((holding) => isFixedIncome(holding.assetClass))),
    companiesOf(
      symbolsOf((holding) => holding.assetClass === "cedear"),
      now,
    ),
  ]);
  return {
    companies,
    savings: buildSavingsPortfolio({
      reading,
      sheets,
      companySectors: new Map(
        (companies ?? []).flatMap(({ symbol, sector }): [string, string][] =>
          sector === null ? [] : [[symbol, sector.label]],
        ),
      ),
    }),
  };
}
