import "server-only";

import {
  iolConnectionStatus,
  type IolConnectionStatus,
} from "@/modules/wealth/domain/iol-connection-status";
import type { CedearCompany } from "@/modules/wealth/domain/cedear-company";
import type { IolDoor } from "@/modules/wealth/domain/iol-door";
import type { OperatingCurrency } from "@/modules/wealth/domain/wealth-holder";
import type { IolInstrumentSheet } from "@/modules/wealth/domain/iol-instrument-sheet";
import {
  WEALTH_PARTS,
  type WealthPart,
} from "@/modules/wealth/domain/wealth-freshness";
import {
  assetClassOf,
  isFixedIncome,
  issueSymbolOf,
} from "@/modules/wealth/domain/wealth-instrument";
import {
  buildWealthPortfolio,
  latestMepRate,
  type WealthPortfolio,
} from "@/modules/wealth/domain/wealth-portfolio";
import { getCedearCompanies } from "@/server/persistence/get-cedear-companies";
import { getWealthAccountStore } from "@/server/persistence/trading/get-wealth-account-store";
import { getWealthHolderStore } from "@/server/persistence/trading/get-wealth-holder-store";
import { safeErrorSummary } from "@/server/trading/safe-error";
import { iolRightsBlockedBy } from "@/server/wealth/iol-connection";

import { scopedHolders, type HolderScope } from "./holder-scope";

/** La base de análisis es otra: si tarda, la cartera sale sin ese cruce. */
const COMPANIES_DEADLINE_MS = 4_000;

export type WealthPartFailure = {
  readonly part: WealthPart;
  readonly code: string | null;
  readonly at: string;
};

export type WealthHolderReading = {
  readonly holderId: string;
  readonly name: string;
  readonly currency: OperatingCurrency;
  readonly connection: IolConnectionStatus;
  /** Con la sesión de la API abierta, para las fichas de renta fija. */
  readonly readsSheets: boolean;
  /** El último intento de una parte, sólo si falló. */
  readonly failures: readonly WealthPartFailure[];
};

export type WealthView = {
  readonly holders: readonly WealthHolderReading[];
  /** El titular elegido; `null` los suma a todos. */
  readonly selected: string | null;
  readonly portfolio: WealthPortfolio;
  /** `null`: la base de análisis no respondió. */
  readonly companies: readonly CedearCompany[] | null;
};

/** Qué cuentas se pueden leer, y con la sesión de quién pedir las fichas. */
export async function readableHolders(now: string): Promise<{
  readonly holderIds: readonly string[];
  readonly sheetsVia: string | null;
}> {
  const holders = await getWealthHolderStore().listHolders();
  const connected = (door: IolDoor) =>
    holders
      .filter(
        ({ connections }) =>
          iolConnectionStatus(connections[door], now) === "connected",
      )
      .map(({ holderId }) => holderId);
  return {
    holderIds: connected("mcp"),
    sheetsVia:
      iolRightsBlockedBy("api").length > 0
        ? null
        : (connected("api")[0] ?? null),
  };
}

/** También lo usa Ahorros: el sector es de la empresa, no de la cuenta. */
export async function companiesOf(
  symbols: readonly string[],
  now: string,
): Promise<readonly CedearCompany[] | null> {
  if (symbols.length === 0) return [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      getCedearCompanies(symbols, now),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), COMPANIES_DEADLINE_MS);
      }),
    ]);
  } catch (error) {
    console.error("wealth companies failed", safeErrorSummary(error));
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** La cartera guardada. No habla con IOL: eso lo pide la página después. */
export async function loadWealthView(
  requested: string | null,
  now: string,
  /** El plan no mira el sector de un CEDEAR: ahorra la base de análisis. */
  {
    withCompanies = true,
    scope = null,
  }: { readonly withCompanies?: boolean; readonly scope?: HolderScope } = {},
): Promise<WealthView> {
  const store = getWealthAccountStore();
  const holders = await scopedHolders(scope);
  const selected =
    holders.find((holder) => holder.holderId === requested)?.holderId ?? null;
  const states = await Promise.all(
    holders.map(async (holder) => ({
      holder,
      state: await store.readState(holder.holderId),
    })),
  );
  const shown = states.filter(
    ({ holder }) => selected === null || holder.holderId === selected,
  );

  const positions = shown.flatMap(
    ({ state }) => state.snapshot?.positions ?? [],
  );
  const symbolsOf = (
    keep: (position: (typeof positions)[number]) => boolean,
  ) => [...new Set(positions.filter(keep).map(issueSymbolOf))];
  const [sheets, companies] = await Promise.all([
    store.listSheets(
      symbolsOf((position) => isFixedIncome(assetClassOf(position))),
    ),
    withCompanies
      ? companiesOf(
          symbolsOf((position) => assetClassOf(position) === "cedear"),
          now,
        )
      : null,
  ]);

  return {
    holders: states.map(({ holder, state }) => ({
      holderId: holder.holderId,
      name: holder.name,
      currency: holder.currency,
      connection: iolConnectionStatus(holder.connections.mcp, now),
      readsSheets:
        iolConnectionStatus(holder.connections.api, now) === "connected",
      failures: WEALTH_PARTS.flatMap((part) => {
        const attempt = state.attempts[part];
        return attempt === undefined || attempt.status === "succeeded"
          ? []
          : [{ part, code: attempt.code, at: attempt.finishedAt }];
      }),
    })),
    selected,
    companies,
    portfolio: buildWealthPortfolio({
      accounts: shown.map(({ holder, state }) => ({
        holderId: holder.holderId,
        name: holder.name,
        snapshot: state.snapshot,
      })),
      sheets: new Map(
        sheets.flatMap(({ symbol, sheet }): [string, IolInstrumentSheet][] =>
          sheet === null ? [] : [[symbol, sheet]],
        ),
      ),
      // El mismo MEP con filtro o sin él: el de cualquiera de las cuentas.
      rate: latestMepRate(
        states.map(({ state }) =>
          state.lastDay === null
            ? null
            : { value: state.lastDay.mep, on: state.lastDay.date },
        ),
      ),
      companySectors: new Map(
        (companies ?? []).flatMap(({ symbol, sector }): [string, string][] =>
          sector === null ? [] : [[symbol, sector.label]],
        ),
      ),
    }),
  };
}
