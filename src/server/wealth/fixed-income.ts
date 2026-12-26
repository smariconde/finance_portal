import "server-only";

import { subtractDays } from "@/modules/temporal/domain/calendar-date";
import {
  ACTIVITY_DAYS,
  buildFixedIncomeCatalog,
  followedIssues,
  type CatalogRow,
  type FixedIncomeCatalog,
} from "@/modules/wealth/domain/fixed-income-catalog";
import { iolConnectionStatus } from "@/modules/wealth/domain/iol-connection-status";
import { buenosAiresDay } from "@/modules/wealth/domain/wealth-freshness";
import {
  assetClassOf,
  isFixedIncome,
  issueSymbolOf,
} from "@/modules/wealth/domain/wealth-instrument";
import { getWealthAccountStore } from "@/server/persistence/trading/get-wealth-account-store";
import { getWealthHolderStore } from "@/server/persistence/trading/get-wealth-holder-store";

import { readBondIndexes } from "./bond-indexes";

export type FixedIncomeView = {
  /** `null` si nunca se leyó un panel. */
  readonly catalog: FixedIncomeCatalog | null;
  /** Alguien tiene abierta la sesión de la API: los precios se pueden pedir. */
  readonly canRefresh: boolean;
  readonly failures: readonly {
    readonly holder: string;
    readonly part: "panel" | "sheets";
    readonly code: string | null;
  }[];
};

/**
 * Las ON en dólares que compiten por TIR, para el plan (`F16-05`): no necesitan los
 * índices del BCRA. `null` si nunca se leyó un panel.
 */
export async function loadDollarNotes(
  now: string,
): Promise<readonly CatalogRow[] | null> {
  const store = getWealthAccountStore();
  const board = await store.readQuoteBoard(
    subtractDays(buenosAiresDay(now), ACTIVITY_DAYS),
  );
  if (board.quotes.length === 0) return null;
  const sheets = await store.listSheets(followedIssues(board));
  const catalog = buildFixedIncomeCatalog({
    board,
    sheets: new Map(sheets.map(({ symbol, sheet }) => [symbol, sheet])),
    held: new Set(),
    book: null,
  });
  return (
    catalog?.families.find(({ family }) => family === "notes_usd")?.rows ?? null
  );
}

/** El catálogo guardado (`F16-04`). No habla con IOL. */
export async function loadFixedIncomeView(
  now: string,
): Promise<FixedIncomeView> {
  const store = getWealthAccountStore();
  const holders = await getWealthHolderStore().listHolders();
  const states = await Promise.all(
    holders.map(async (holder) => ({
      holder,
      state: await store.readState(holder.holderId),
    })),
  );
  const held = new Set(
    states.flatMap(({ state }) =>
      (state.snapshot?.positions ?? [])
        .filter((position) => isFixedIncome(assetClassOf(position)))
        .map(issueSymbolOf),
    ),
  );
  const board = await store.readQuoteBoard(
    subtractDays(buenosAiresDay(now), ACTIVITY_DAYS),
  );
  const [sheets, book] = await Promise.all([
    store.listSheets([...new Set([...followedIssues(board), ...held])]),
    board.quotes.length === 0 ? null : readBondIndexes(now),
  ]);
  return {
    catalog: buildFixedIncomeCatalog({
      board,
      sheets: new Map(sheets.map(({ symbol, sheet }) => [symbol, sheet])),
      held,
      book,
    }),
    canRefresh: holders.some(
      ({ connections }) =>
        iolConnectionStatus(connections.api, now) === "connected",
    ),
    failures: states.flatMap(({ holder, state }) =>
      (["panel", "sheets"] as const).flatMap((part) => {
        const attempt = state.attempts[part];
        return attempt === undefined || attempt.status === "succeeded"
          ? []
          : [{ holder: holder.name, part, code: attempt.code }];
      }),
    ),
  };
}
