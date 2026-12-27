import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  movementHash,
  type IolMovement,
  type StoredMovement,
} from "@/modules/wealth/domain/iol-movements";
import type { StoredQuote } from "@/modules/wealth/domain/fixed-income-catalog";
import type { IolAccountDay } from "@/modules/wealth/domain/iol-account";
import type { WealthPart } from "@/modules/wealth/domain/wealth-freshness";
import {
  syntheticPosition,
  syntheticSnapshot,
} from "@/modules/wealth/infrastructure/synthetic-iol-account";

import type {
  WealthAccountStore,
  WealthSyncRun,
  WealthWrite,
} from "./wealth-account-store";

/** Contrato de las cuentas leídas, contra el doble en memoria y PostgreSQL. */
const T0 = "2026-12-23T15:00:00.000Z";
const UNTIL = "2026-12-23T15:02:00.000Z";
const T1 = "2026-12-23T15:00:10.000Z";
const LATER = "2026-12-23T15:03:00.000Z";
const LATER_UNTIL = "2026-12-23T15:05:00.000Z";

export const wealthRun = (
  part: WealthPart,
  overrides: Partial<WealthSyncRun> = {},
): WealthSyncRun => ({
  runId: randomUUID(),
  part,
  startedAt: T0,
  finishedAt: T1,
  requests: 1,
  status: "succeeded",
  code: null,
  parserVersion: "test-1.0.0",
  ...overrides,
});

const day = (date: string, mep = "1500.25"): IolAccountDay => ({
  date,
  equityArs: "1000.10",
  equityMep: "0.67",
  equityCcl: "0.66",
  mep,
  ccl: "1520",
  depositsArs: "0",
  depositsUsd: "0",
  withdrawalsArs: "0",
  withdrawalsUsd: "0",
  pledged: false,
});

const movement = (id: string, on = "2026-12-20", amount = "-10.50") => {
  const row: IolMovement = {
    kind: "activity",
    externalId: id,
    ticketId: null,
    on,
    settlesOn: null,
    type: "compra",
    status: "liquidado",
    currency: "ARS",
    accountType: "ars",
    symbol: null,
    description: null,
    quantity: "1",
    price: "10.50",
    amount,
    fees: { commission: "0", vat: "0", other: "0" },
  };
  return row;
};
const stored = (
  row: IolMovement,
  revision = 1,
  state: StoredMovement["state"] = "recorded",
): StoredMovement => ({
  movement: row,
  revision,
  state,
  contentHash: movementHash(row),
});

const quote = (
  symbol: string,
  overrides: Partial<StoredQuote> = {},
): StoredQuote => ({
  symbol,
  name: "Emisión sintética",
  currency: "USD",
  last: "101.5",
  volume: "2000",
  bid: { price: "101.25", size: "10" },
  ask: null,
  panel: "notes",
  session: "2026-12-23",
  capturedAt: T0,
  ...overrides,
});

const snapshot = syntheticSnapshot({
  capturedAt: T0,
  positions: [syntheticPosition({ symbol: "SPY" })],
  reportedPositionsArs: "1000.10",
});

/** Una corrida buena de cada parte. */
export async function writeEveryPart(
  store: WealthAccountStore,
  holderId: string,
): Promise<void> {
  for (const write of [
    { part: "account", snapshot },
    { part: "history", days: [day("2026-12-21"), day("2026-12-22")] },
    {
      part: "movements",
      revisions: [stored(movement("1"))],
      historyFrom: "2025-12-24",
      checkedThrough: "2026-12-23",
    },
    {
      part: "sheets",
      sheets: [{ symbol: "AL30", sheet: null, checkedAt: T0, outdated: false }],
    },
  ] as const) {
    expect(await store.claim(holderId, T0, UNTIL)).toBe(true);
    expect(
      await store.complete(holderId, UNTIL, wealthRun(write.part), write),
    ).toBe(true);
  }
}

export function describeWealthAccountStoreContract(
  label: string,
  createStore: (
    holderIds: readonly string[],
  ) => WealthAccountStore | Promise<WealthAccountStore>,
): void {
  describe(`wealth account store contract (${label})`, () => {
    async function setup() {
      const [a, b] = [randomUUID(), randomUUID()];
      return { a, b, store: await createStore([a, b]) };
    }

    it("starts empty", async () => {
      const { a, store } = await setup();
      expect(await store.readState(a)).toEqual({
        snapshot: null,
        lastDay: null,
        attempts: {},
      });
      expect(await store.readMovementWindow(a)).toBeNull();
      expect(await store.listMovements(a, "2000-01-01")).toEqual([]);
    });

    it("lists the days of one holder in order", async () => {
      const { a, b, store } = await setup();
      await writeEveryPart(store, a);
      expect((await store.listDays(a)).map(({ date }) => date)).toEqual([
        "2026-12-21",
        "2026-12-22",
      ]);
      expect((await store.listDays(a))[0]).toEqual(day("2026-12-21"));
      expect(await store.listDays(b)).toEqual([]);
    });

    it("reads what was held as spans of the same quantity", async () => {
      const { a, b, store } = await setup();
      const photo = async (on: string, held: Record<string, string>) => {
        const write = {
          part: "account",
          snapshot: syntheticSnapshot({
            on,
            capturedAt: T0,
            positions: Object.entries(held).flatMap(([symbol, quantity]) =>
              // La misma especie en dos filas es una sola tenencia.
              quantity
                .split("+")
                .map((part) => syntheticPosition({ symbol, quantity: part })),
            ),
          }),
        } as const;
        expect(await store.claim(a, T0, UNTIL)).toBe(true);
        expect(
          await store.complete(a, UNTIL, wealthRun("account"), write),
        ).toBe(true);
      };
      await photo("2026-12-01", { OLD1O: "5" });
      await photo("2026-12-10", { FIX1O: "100", FIX2O: "1.50" });
      await photo("2026-12-11", { FIX1O: "60+40", FIX2O: "2" });
      await photo("2026-12-14", { FIX1O: "100", FIX2O: "1.5" });
      await photo("2026-12-15", { FIX2O: "1.5" });
      await photo("2026-12-16", { FIX1O: "100" });

      const history = await store.readHoldingHistory(a, "2026-12-10");
      expect(history.days).toEqual([
        "2026-12-10",
        "2026-12-11",
        "2026-12-14",
        "2026-12-15",
        "2026-12-16",
      ]);
      expect(
        history.spans.map((row) => [
          row.symbol,
          row.quantity,
          row.from,
          row.to,
        ]),
      ).toEqual([
        ["FIX1O", "100", "2026-12-10", "2026-12-14"],
        ["FIX2O", "1.5", "2026-12-10", "2026-12-10"],
        ["FIX2O", "2", "2026-12-11", "2026-12-11"],
        ["FIX2O", "1.5", "2026-12-14", "2026-12-15"],
        ["FIX1O", "100", "2026-12-16", "2026-12-16"],
      ]);
      expect(history.spans[0]).toMatchObject({
        type: "cedear",
        assetClass: "cedear",
        currency: "ARS",
        parentSymbol: null,
      });
      expect(await store.readHoldingHistory(b, "2026-12-10")).toEqual({
        days: [],
        spans: [],
      });
    });

    it("reads back every part, exact, only for its holder", async () => {
      const { a, b, store } = await setup();
      await writeEveryPart(store, a);
      const state = await store.readState(a);
      expect(state.snapshot).toEqual(snapshot);
      expect(state.lastDay).toEqual(day("2026-12-22"));
      expect(state.attempts.movements).toEqual({
        status: "succeeded",
        finishedAt: T1,
        code: null,
      });
      expect(await store.readMovementWindow(a)).toEqual({
        historyFrom: "2025-12-24",
        checkedThrough: "2026-12-23",
      });
      expect(await store.listSheets(["AL30", "GD30"])).toEqual([
        { symbol: "AL30", sheet: null, checkedAt: T0, outdated: false },
      ]);
      expect((await store.readState(b)).snapshot).toBeNull();
      expect(await store.listMovements(b, "2000-01-01")).toEqual([]);
    });

    it("lets one reader in until the claim expires", async () => {
      const { a, b, store } = await setup();
      expect(await store.claim(a, T0, UNTIL)).toBe(true);
      expect(await store.claim(a, T1, LATER_UNTIL)).toBe(false);
      expect(await store.claim(b, T1, LATER_UNTIL)).toBe(true);
      expect(await store.claim(a, LATER, LATER_UNTIL)).toBe(true);
      // El primero vuelve tarde: no escribe nada.
      expect(
        await store.complete(a, UNTIL, wealthRun("account"), {
          part: "account",
          snapshot,
        }),
      ).toBe(false);
      expect(await store.readState(a)).toEqual({
        snapshot: null,
        lastDay: null,
        attempts: {},
      });
    });

    it("keeps one snapshot per day and answers with the latest", async () => {
      const { a, store } = await setup();
      for (const row of [
        snapshot,
        { ...snapshot, capturedAt: T1, reportedPositionsArs: "2000" },
        { ...snapshot, on: "2026-12-22", reportedPositionsArs: "1" },
      ]) {
        await store.claim(a, T0, UNTIL);
        await store.complete(a, UNTIL, wealthRun("account"), {
          part: "account",
          snapshot: row,
        });
      }
      const state = await store.readState(a);
      expect(state.snapshot?.on).toBe("2026-12-23");
      expect(state.snapshot?.reportedPositionsArs).toBe("2000");
    });

    it("replaces a day IOL restated", async () => {
      const { a, store } = await setup();
      for (const mep of ["1500.25", "1510.10"]) {
        await store.claim(a, T0, UNTIL);
        await store.complete(a, UNTIL, wealthRun("history"), {
          part: "history",
          days: [day("2026-12-22", mep)],
        });
      }
      expect((await store.readState(a)).lastDay?.mep).toBe("1510.10");
    });

    it("appends revisions and lists only the current one", async () => {
      const { a, store } = await setup();
      const write = async (revisions: readonly StoredMovement[]) => {
        await store.claim(a, T0, UNTIL);
        await store.complete(a, UNTIL, wealthRun("movements"), {
          part: "movements",
          revisions,
          historyFrom: "2025-12-24",
          checkedThrough: "2026-12-23",
        });
      };
      await write([
        stored(movement("1")),
        stored(movement("2", "2026-12-21")),
        stored(movement("old", "2026-01-05")),
      ]);
      await write([
        stored(movement("1", "2026-12-20", "-11"), 2),
        stored(movement("2", "2026-12-21"), 2, "withdrawn"),
      ]);
      const rows = await store.listMovements(a, "2026-12-01");
      expect(
        rows.map((row) => [
          row.movement.externalId,
          row.revision,
          row.state,
          row.movement.amount,
        ]),
      ).toEqual([
        ["1", 2, "recorded", "-11"],
        ["2", 2, "withdrawn", "-10.50"],
      ]);
    });

    it("keeps the last panel of a session until it closes", async () => {
      const { a, store } = await setup();
      const write = async (quotes: readonly StoredQuote[]) => {
        await store.claim(a, T0, UNTIL);
        expect(
          await store.complete(a, UNTIL, wealthRun("panel"), {
            part: "panel",
            quotes,
          }),
        ).toBe(true);
      };
      expect(await store.readQuoteBoard("2000-01-01")).toEqual({
        quotes: [],
        activity: [],
      });
      const before = { session: "2026-12-22" };
      await write([
        quote("AAA1D", { ...before, last: "100", volume: "1000" }),
        quote("GONED", before),
      ]);
      await write([
        quote("AAA1D", { last: "90" }),
        quote("BBB2D", { last: null, volume: "0" }),
      ]);
      const closing = quote("AAA1D", {
        capturedAt: "2026-12-23T21:00:00.000Z",
      });
      await write([closing]);
      await write([
        quote("AAA1D", {
          last: null,
          volume: "0",
          capturedAt: "2026-12-26T15:00:00.000Z",
        }),
      ]);
      const board = await store.readQuoteBoard("2026-12-01");
      expect(board.quotes).toEqual([
        closing,
        quote("BBB2D", { last: null, volume: "0" }),
      ]);
      expect(board.activity).toEqual([
        {
          symbol: "AAA1D",
          panel: "notes",
          amount: 3030,
          lastTradedOn: "2026-12-23",
        },
        {
          symbol: "GONED",
          panel: "notes",
          amount: 2030,
          lastTradedOn: "2026-12-22",
        },
      ]);
      expect((await store.readQuoteBoard("2026-12-23")).activity).toMatchObject(
        [{ symbol: "AAA1D", amount: 2030 }],
      );
    });

    it("keeps a fund's published change and the last known repo rate", async () => {
      const { a, store } = await setup();
      const write = async (data: WealthWrite) => {
        await store.claim(a, T0, UNTIL);
        expect(await store.complete(a, UNTIL, wealthRun(data.part), data)).toBe(
          true,
        );
      };
      const fund = {
        code: "2565",
        name: "Fondo Sintético",
        kind: "money_market",
        currency: "ARS",
        on: "2026-12-23",
        shareValue: "20063.872",
        monthChange: "1.255",
        monthFrom: "2026-11-30",
        redemptionDays: 0,
        annualCost: "2.961",
        tradingCost: "0",
        rating: "AAf.ar",
        minimum: "1",
      } as const;
      const rate = {
        currency: "ARS",
        days: 5,
        dueOn: "2026-12-28",
        rate: "22.5",
        capturedAt: T0,
      } as const;
      await write({ part: "funds", funds: [fund] });
      // Al día siguiente la planilla repite la fila sin variaciones.
      await write({
        part: "funds",
        funds: [
          { ...fund, monthChange: null, monthFrom: null, rating: null },
          { ...fund, code: "1531", monthChange: null, monthFrom: null },
        ],
      });
      expect(await store.listFundQuotes("2026-12-23")).toEqual([
        { ...fund, code: "1531", monthChange: null, monthFrom: null },
        { ...fund, rating: null },
      ]);
      expect(await store.listFundQuotes("2026-12-24")).toEqual([]);

      const usd = { ...rate, currency: "USD", rate: null } as const;
      await write({ part: "repos", rates: [rate, usd] });
      await write({
        part: "repos",
        rates: [{ ...rate, rate: null, capturedAt: T1 }],
      });
      expect(await store.listRepoRates("2026-12-28")).toEqual([rate, usd]);
      expect(await store.listRepoRates("2026-12-29")).toEqual([]);
    });

    it("keeps the latest filing of each close and every rating of an issuer", async () => {
      const { a, store } = await setup();
      const write = async (data: WealthWrite) => {
        await store.claim(a, T0, UNTIL);
        expect(await store.complete(a, UNTIL, wealthRun(data.part), data)).toBe(
          true,
        );
      };
      const statement = {
        id: "00000000-0000-4000-8000-000000000001",
        number: 1,
        closedOn: "2025-12-31",
        scope: "consolidated",
        annual: true,
        unit: 1_000_000,
        assets: "50000.00",
        equity: "20000.00",
        cash: "100.00",
        debtShort: "200.00",
        debtLong: "800.00",
        operatingResult: "240.00",
        ebitda: null,
        financialCosts: "100.00",
      } as const;
      const fixed = {
        ...statement,
        id: "00000000-0000-4000-8000-000000000003",
        number: 3,
        cash: "110.00",
      };
      const older = { ...statement, number: 2, closedOn: "2024-12-31" };
      const rating = {
        on: "2026-07-01",
        rating: "AA(arg)",
        outlook: "Perspectiva Estable",
      };
      const check = {
        cuit: "30546689979",
        checkedAt: T0,
        code: "http_503",
        misdated: 1,
      };
      await write({
        part: "issuers",
        check,
        statements: [statement, older],
        rating,
      });
      await write({
        part: "issuers",
        check: { ...check, checkedAt: T1, code: null },
        statements: [fixed],
        rating: { ...rating, on: "2026-12-01", rating: "AA-(arg)" },
      });
      // Una lectura sin nada nuevo no borra lo que había.
      await write({
        part: "issuers",
        check: { ...check, checkedAt: T1, code: null },
        statements: [],
        rating: null,
      });
      expect(await store.listIssuers()).toEqual([
        {
          check: { ...check, checkedAt: T1, code: null, outdated: false },
          statements: [older, fixed],
          ratings: [
            rating,
            { ...rating, on: "2026-12-01", rating: "AA-(arg)" },
          ],
        },
      ]);
    });

    it("logs a failure, releases the claim and keeps the data", async () => {
      const { a, store } = await setup();
      await writeEveryPart(store, a);
      await store.claim(a, LATER, LATER_UNTIL);
      await store.fail(
        a,
        LATER_UNTIL,
        wealthRun("account", {
          startedAt: LATER,
          finishedAt: LATER,
          status: "failed",
          code: "schema_changed:data.ars",
        }),
      );
      const state = await store.readState(a);
      expect(state.attempts.account).toEqual({
        status: "failed",
        finishedAt: LATER,
        code: "schema_changed:data.ars",
      });
      expect(state.snapshot).toEqual(snapshot);
      expect(await store.claim(a, LATER, LATER_UNTIL)).toBe(true);
    });
  });
}
