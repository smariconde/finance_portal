import "server-only";

import { subtractDays } from "@/modules/temporal/domain/calendar-date";
import { filingsToKeep } from "@/modules/wealth/domain/cnv-statements";
import {
  DECLARED_ISSUERS,
  declaredIssuerOf,
  type DeclaredIssuer,
} from "@/modules/wealth/domain/declared-issuers";
import {
  ACTIVITY_DAYS,
  followedIssues,
  issueOfQuote,
} from "@/modules/wealth/domain/fixed-income-catalog";
import {
  ratingExpired,
  type IssuerRating,
} from "@/modules/wealth/domain/fix-rating";
import {
  creditHistory,
  type CreditPoint,
} from "@/modules/wealth/domain/issuer-credit";
import { buenosAiresDay } from "@/modules/wealth/domain/wealth-freshness";
import {
  assetClassOf,
  isFixedIncome,
  issueSymbolOf,
} from "@/modules/wealth/domain/wealth-instrument";
import { getWealthAccountStore } from "@/server/persistence/trading/get-wealth-account-store";
import { getWealthHolderStore } from "@/server/persistence/trading/get-wealth-holder-store";

import { readableHolders } from "./wealth-portfolio";

export type IssuerNote = {
  readonly symbol: string;
  readonly maturityDate: string | null;
};

export type IssuerView = {
  readonly issuer: DeclaredIssuer;
  /** Los otros declarados de su grupo. */
  readonly related: readonly string[];
  readonly held: boolean;
  /** `null` si todavía no se leyó. */
  readonly checkedAt: string | null;
  readonly code: string | null;
  readonly misdated: number;
  /** Del más nuevo al más viejo; vacío es «sin datos». */
  readonly points: readonly CreditPoint[];
  readonly rating: (IssuerRating & { readonly expired: boolean }) | null;
  readonly previousRating: IssuerRating | null;
  readonly notes: readonly IssuerNote[];
};

export type IssuersView = {
  readonly issuers: readonly IssuerView[];
  /** Emisores de ON del catálogo que Torii no sigue. */
  readonly unfollowed: readonly string[];
  readonly canRefresh: boolean;
  readonly failures: readonly {
    readonly holder: string;
    readonly code: string | null;
  }[];
};

/** Los emisores como deudores (`F16-06`), de lo guardado. */
export async function loadIssuersView(now: string): Promise<IssuersView> {
  const store = getWealthAccountStore();
  const today = buenosAiresDay(now);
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
  const [stored, board, readable] = await Promise.all([
    store.listIssuers(),
    store.readQuoteBoard(subtractDays(today, ACTIVITY_DAYS)),
    readableHolders(now),
  ]);
  const sheets = await store.listSheets([
    ...new Set([...followedIssues(board), ...held]),
  ]);

  // Un bono del Tesoro también tiene emisor, pero no es una empresa que falte seguir.
  const corporate = new Set(
    board.activity.flatMap((row) =>
      row.panel === "notes"
        ? (issueOfQuote({ symbol: row.symbol, currency: "USD" }, "notes") ?? [])
        : [],
    ),
  );
  const notes = new Map<string, IssuerNote[]>();
  const heldIssuers = new Set<string>();
  const unfollowed = new Set<string>();
  for (const { symbol, sheet } of sheets) {
    if (sheet === null || sheet.issuer === null) continue;
    const issuer = declaredIssuerOf(sheet.issuer);
    if (issuer === null) {
      if (corporate.has(symbol)) unfollowed.add(sheet.issuer);
      continue;
    }
    if (held.has(symbol)) heldIssuers.add(issuer.cuit);
    if (sheet.maturityDate !== null && sheet.maturityDate < today) continue;
    notes.set(issuer.cuit, [
      ...(notes.get(issuer.cuit) ?? []),
      { symbol, maturityDate: sheet.maturityDate },
    ]);
  }

  const byCuit = new Map(stored.map((row) => [row.check.cuit, row]));
  const issuers = DECLARED_ISSUERS.map((issuer): IssuerView => {
    const row = byCuit.get(issuer.cuit);
    // La serie guardada puede tener años que ya no entran o de otro alcance.
    const kept = new Set(
      filingsToKeep(row?.statements ?? []).map(({ number }) => number),
    );
    const rating = row?.ratings.at(-1) ?? null;
    return {
      issuer,
      related:
        issuer.group === null
          ? []
          : DECLARED_ISSUERS.filter(
              ({ cuit, group }) =>
                group?.name === issuer.group!.name && cuit !== issuer.cuit,
            ).map(({ name }) => name),
      held: heldIssuers.has(issuer.cuit),
      checkedAt: row?.check.checkedAt ?? null,
      code: row?.check.code ?? null,
      misdated: row?.check.misdated ?? 0,
      points: creditHistory(
        (row?.statements ?? []).filter(({ number }) => kept.has(number)),
      ),
      rating:
        rating === null
          ? null
          : { ...rating, expired: ratingExpired(rating, today) },
      previousRating:
        row?.ratings.findLast((other) => other.rating !== rating?.rating) ??
        null,
      notes: (notes.get(issuer.cuit) ?? []).sort((a, b) =>
        (a.maturityDate ?? "9").localeCompare(b.maturityDate ?? "9"),
      ),
    };
  });
  return {
    // Primero a quién ya se le prestó; después, lo que más opera.
    issuers: [
      ...issuers.filter((row) => row.held),
      ...issuers.filter((row) => !row.held),
    ],
    unfollowed: [...unfollowed].sort((a, b) => a.localeCompare(b, "es")),
    canRefresh: readable.holderIds.length > 0,
    failures: states.flatMap(({ holder, state }) => {
      const attempt = state.attempts.issuers;
      return attempt === undefined || attempt.status === "succeeded"
        ? []
        : [{ holder: holder.name, code: attempt.code }];
    }),
  };
}
