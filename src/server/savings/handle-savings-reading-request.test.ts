import { afterEach, describe, expect, it, vi } from "vitest";

import { getConfigHealth } from "@/modules/configuration/domain/config-health";
import type { SourceRequestVerdict } from "@/modules/ingestion/domain/source-budget";
import { parseMcpAccessToken } from "@/modules/owner-mcp/domain/mcp-access-token";
import { CAPTURE_EXTENSION_ORIGIN } from "@/modules/real-estate/domain/capture-request";
import { savingsAccountKey } from "@/modules/savings/domain/savings-account-key";
import { SAVINGS_HISTORY_VERSION } from "@/modules/savings/domain/savings-history";
import {
  SAVINGS_EXTENSION_ORIGIN,
  SAVINGS_READING_VERSION,
} from "@/modules/savings/domain/savings-reading";
import { createInMemorySavingsStore } from "@/modules/savings/infrastructure/in-memory-savings-store";
import {
  syntheticMovement,
  syntheticSavingsReading,
} from "@/modules/savings/infrastructure/synthetic-savings";

import {
  handleSavingsReadingRequest,
  SAVINGS_SOURCE_ID,
  type SavingsReadingDependencies,
} from "./handle-savings-reading-request";

const TOKEN = Buffer.alloc(32, 12).toString("base64url");
const ACCOUNT = "987654321";
const ENVIRONMENT = {
  APP_MODE: "personal",
  APP_RUNTIME_ACCESS: "local",
  DATABASE_URL: "postgres://u:p@analysis:5432/analysis",
  TRADING_DATABASE_URL: "postgres://u:p@trading:5432/trading",
  TRADING_SECRET_KEY: Buffer.alloc(32, 7).toString("base64"),
  SAVINGS_TOKEN: TOKEN,
};

function dependencies(overrides: Partial<SavingsReadingDependencies> = {}) {
  const logs: unknown[] = [];
  const store = createInMemorySavingsStore();
  const storeFactory = vi.fn(() => store);
  const consume = vi.fn(async (): Promise<SourceRequestVerdict> => ({
    status: "allowed",
    used: 1,
    remaining: 59,
  }));
  const token = parseMcpAccessToken(TOKEN);
  const deps: SavingsReadingDependencies = {
    health: getConfigHealth(ENVIRONMENT),
    tokenDigest: token.ok ? token.digest : null,
    budget: { consume },
    accountKeyOf: (account) => savingsAccountKey(Buffer.alloc(32, 1), account),
    store: storeFactory,
    requestId: "req-1",
    clock: () => "2026-12-29T20:01:00.000Z",
    log: (entry) => logs.push(entry),
    ...overrides,
  };
  return { deps, logs, store, storeFactory, consume };
}

const body = (
  reading: unknown = syntheticSavingsReading(),
  account = ACCOUNT,
) => ({
  contract: SAVINGS_READING_VERSION,
  account,
  reading,
});
const post = (
  payload: unknown,
  headers: Record<string, string> = {},
): Request =>
  new Request("https://portal.example/api/ahorros/lectura", {
    method: "POST",
    headers: {
      origin: SAVINGS_EXTENSION_ORIGIN,
      "content-type": "application/json",
      authorization: `Bearer ${TOKEN}`,
      ...headers,
    },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("POST /api/ahorros/lectura", () => {
  it("guarda la lectura y recibirla dos veces no cambia nada", async () => {
    const { deps, store, consume, logs } = dependencies();
    const first = await handleSavingsReadingRequest(post(body()), deps);
    expect(first.status).toBe(200);
    expect(first.headers.get("cache-control")).toBe("no-store");
    expect(await first.json()).toEqual({
      contract: SAVINGS_READING_VERSION,
      outcome: "recorded",
    });
    expect(consume).toHaveBeenCalledWith(
      SAVINGS_SOURCE_ID,
      "2026-12-29T20:01:00.000Z",
    );
    const again = await handleSavingsReadingRequest(post(body()), deps);
    expect(await again.json()).toMatchObject({ outcome: "unchanged" });
    expect(await store.latest()).toEqual(syntheticSavingsReading());
    // El registro no dice cuánto hay ni de quién es.
    expect(JSON.stringify(logs)).not.toMatch(/987654321|4310001|SYNA/u);
  });

  it("otra cuenta se rechaza y lo anterior queda", async () => {
    const { deps, store } = dependencies();
    await handleSavingsReadingRequest(post(body()), deps);
    const other = await handleSavingsReadingRequest(
      post(
        body(
          syntheticSavingsReading({ capturedAt: "2026-12-29T20:00:30.000Z" }),
          "111222333",
        ),
      ),
      deps,
    );
    expect(other.status).toBe(409);
    expect(await other.json()).toMatchObject({ outcome: "other_account" });
    expect(await store.latest()).toEqual(syntheticSavingsReading());
  });

  it("lo que no encaja con el contrato se rechaza entero, sin abrir la base", async () => {
    const reading = syntheticSavingsReading();
    const invalid: readonly unknown[] = [
      "no es json",
      {},
      { ...body(), extra: 1 },
      body({ ...reading, extra: 1 }),
      body({ ...reading, totalArs: 4310001 }),
      body({ ...reading, mep: "0" }),
      body({ ...reading, cash: [...reading.cash, reading.cash[0]] }),
      body(reading, "no-es-una-cuenta"),
      // Un reloj adelantado taparía las lecturas que vienen después.
      body({
        ...reading,
        on: "2026-12-30",
        capturedAt: "2026-12-30T20:00:00Z",
      }),
      // El día tiene que ser el de la captura en Buenos Aires.
      body({ ...reading, on: "2026-12-28" }),
    ];
    for (const payload of invalid) {
      const { deps, storeFactory } = dependencies();
      const response = await handleSavingsReadingRequest(post(payload), deps);
      expect(response.status, JSON.stringify(payload).slice(0, 60)).toBe(400);
      expect(storeFactory).not.toHaveBeenCalled();
    }
  });

  const capturedAt = "2026-12-29T20:00:00.000Z";
  const history = (reading: unknown, account = ACCOUNT) => ({
    contract: SAVINGS_HISTORY_VERSION,
    account,
    reading,
  });
  const evolution = (...days: readonly [string, string, string | null][]) => ({
    part: "evolution",
    capturedAt,
    days: days.map(([on, valueUsd, gainUsd]) => ({ on, valueUsd, gainUsd })),
  });
  const movements = (rows: unknown[], from = "2026-10-01") => ({
    part: "movements",
    capturedAt,
    from,
    to: "2026-12-29",
    rows,
  });

  it("guarda los días cerrados y los movimientos una sola vez", async () => {
    const { deps, store, logs } = dependencies();
    const send = async (reading: unknown) => {
      const response = await handleSavingsReadingRequest(
        post(history(reading)),
        deps,
      );
      expect(response.status).toBe(200);
      return ((await response.json()) as { outcome: string }).outcome;
    };
    const days = evolution(
      ["2026-12-24", "1000", "0"],
      ["2026-12-28", "1010", "10"],
      ["2026-12-29", "7777", "10"],
    );
    expect(await send(days)).toBe("recorded");
    expect(await send(days)).toBe("unchanged");
    const rows = [syntheticMovement(), syntheticMovement()];
    expect(await send(movements(rows))).toBe("recorded");
    expect(await send(movements(rows))).toBe("unchanged");
    const stored = await store.readHistory();
    expect(stored.days.map(({ on, netUsd }) => [on, netUsd])).toEqual([
      ["2026-12-24", "1000"],
      ["2026-12-28", "0"],
    ]);
    expect(stored.movements).toHaveLength(2);
    expect(logs).toContainEqual(
      expect.objectContaining({ outcome: "movements_recorded" }),
    );
    expect(JSON.stringify(logs)).not.toMatch(/987654321|160000|SYNA/u);
  });

  it("una ventana cortada responde 422 y otra cuenta 409, sin borrar nada", async () => {
    const { deps, store } = dependencies();
    const rows = [1, 2, 3, 4].map((ticket) =>
      syntheticMovement({
        text: `Boleto / ${String(ticket)} / COMPRA / 1 / SYNA / $`,
      }),
    );
    await handleSavingsReadingRequest(post(history(movements(rows))), deps);
    const cut = await handleSavingsReadingRequest(
      post(history(movements([]))),
      deps,
    );
    expect(cut.status).toBe(422);
    expect(await cut.json()).toMatchObject({ outcome: "mass_change" });
    const other = await handleSavingsReadingRequest(
      post(history(movements([]), "111222333")),
      deps,
    );
    expect(other.status).toBe(409);
    expect((await store.readHistory()).movements).toHaveLength(4);
  });

  it("una historia que no encaja no abre la base", async () => {
    for (const reading of [
      evolution(),
      evolution(["2026-12-30", "1", "0"]),
      evolution(["2026-12-28", "1", "0"], ["2026-12-24", "1", "0"]),
      movements([], "2026-09-30"),
      movements([], "2026-12-30"),
      movements([{ ...syntheticMovement(), extra: 1 }]),
      { ...movements([]), to: "2026-12-30" },
      { ...movements([]), part: "ordenes" },
    ]) {
      const { deps, storeFactory } = dependencies();
      const response = await handleSavingsReadingRequest(
        post(history(reading)),
        deps,
      );
      expect(response.status, JSON.stringify(reading).slice(0, 80)).toBe(400);
      expect(storeFactory).not.toHaveBeenCalled();
    }
  });

  it("cada puerta responde antes de contar o abrir la base", async () => {
    const cases: readonly [Request, number][] = [
      [new Request("https://portal.example/api/ahorros/lectura"), 405],
      [post(body(), { origin: "https://clientes.balanz.com" }), 403],
      [post(body(), { origin: CAPTURE_EXTENSION_ORIGIN }), 403],
      [post(body(), { authorization: "Bearer otro" }), 401],
      [post(body(), { "content-type": "text/plain" }), 415],
      [post("x".repeat(512 * 1024 + 1)), 413],
    ];
    for (const [request, status] of cases) {
      const { deps, consume, storeFactory } = dependencies();
      const response = await handleSavingsReadingRequest(request, deps);
      expect(response.status).toBe(status);
      expect(consume).not.toHaveBeenCalled();
      expect(storeFactory).not.toHaveBeenCalled();
    }
  });

  it("sin configuración o trabado, la dirección no existe", async () => {
    for (const change of [
      { APP_MODE: "locked" },
      { SAVINGS_TOKEN: "" },
      { TRADING_SECRET_KEY: "" },
      { TRADING_DATABASE_URL: "" },
    ]) {
      const { deps, consume } = dependencies({
        health: getConfigHealth({ ...ENVIRONMENT, ...change }),
      });
      const response = await handleSavingsReadingRequest(post(body()), deps);
      expect(response.status).toBe(404);
      expect(consume).not.toHaveBeenCalled();
    }
  });

  it("el tope y el interruptor frenan antes de guardar", async () => {
    const verdicts: readonly [SourceRequestVerdict, number][] = [
      [
        {
          status: "daily_budget_exhausted",
          used: 60,
          limit: 60,
          resumesAt: "2026-12-30T00:00:00.000Z",
        } as SourceRequestVerdict,
        429,
      ],
      [{ status: "source_disabled", reason: "pausa" }, 503],
    ];
    for (const [verdict, status] of verdicts) {
      const { deps, storeFactory } = dependencies({
        budget: { consume: async () => verdict },
      });
      const response = await handleSavingsReadingRequest(post(body()), deps);
      expect(response.status).toBe(status);
      expect(storeFactory).not.toHaveBeenCalled();
    }
  });

  it("si la base falla no muestra detalles", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { deps } = dependencies({
      store: () => {
        throw new Error("postgres://secreto");
      },
    });
    const response = await handleSavingsReadingRequest(post(body()), deps);
    expect(response.status).toBe(503);
    expect(await response.text()).toBe("Reading unavailable.");
  });
});
