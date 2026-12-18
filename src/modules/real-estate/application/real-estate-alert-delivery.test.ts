import { describe, expect, it, vi } from "vitest";

import type { EgressFetch } from "@/modules/ingestion/application/egress-fetch";
import { SourceRequestRefusedError } from "@/modules/ingestion/domain/source-budget";

import type { ListingVerdict } from "../domain/best-use-verdict";
import type { AlertSnapshot } from "../domain/real-estate-alerts";
import {
  alertSnapshotOf,
  deliverRealEstateAlerts,
  parseChatId,
  TELEGRAM_SEND_URL,
  type AlertDelivery,
  type AlertDeliveryStore,
} from "./real-estate-alert-delivery";
import type { EvaluationPayload } from "./real-estate-evaluation";

type UnitSpec = {
  readonly unitKey: string;
  readonly verdict: ListingVerdict;
  readonly priceUsd?: number;
  readonly margin?: number;
};

function payload(
  units: readonly UnitSpec[],
  options: {
    readonly portfolio?: readonly {
      readonly key: string;
      readonly stage: string;
      readonly amount: string;
      readonly removed?: boolean;
    }[];
    readonly theses?: readonly {
      readonly id: string;
      readonly name: string;
      readonly units: readonly string[];
    }[];
  } = {},
): EvaluationPayload {
  return {
    summary: {} as never,
    units: units.map((spec) => ({
      unitKey: spec.unitKey,
      verdict: spec.verdict,
      passingSince: null,
      display: {
        members: [`remax-ar.${spec.unitKey}`],
        address: `Calle ${spec.unitKey}`,
        barrioName: "Sintético Norte",
      },
      opportunity: {
        key: `remax-ar.${spec.unitKey}`,
        propertyType: "house",
        barrio: "sintetico norte",
        priceUsd: spec.priceUsd ?? 100_000,
        bestUse: {
          best: { kind: "flip", margin: spec.margin ?? 0.1 },
        },
      },
    })) as never,
    today: {
      theses: (options.theses ?? []).map((thesis) => ({
        thesis: { thesisId: thesis.id, name: thesis.name },
        today: {
          passes: thesis.units.map((unitKey) => ({ unitKey })),
          almost: [],
        },
      })),
      portfolio: {
        rows: (options.portfolio ?? []).map((row) => ({
          key: row.key,
          stage: row.stage,
          propertyType: "house",
          barrio: "Sintético Norte",
          address: "Seguida 1",
          active: !row.removed,
          price: { amount: row.amount, currency: "USD" },
          alerts: row.removed ? [{ kind: "removed", at: "2026-12-17" }] : [],
        })),
      },
    } as never,
  };
}

function memoryStore(): AlertDeliveryStore & { rows: AlertDelivery[] } {
  const rows: AlertDelivery[] = [];
  return {
    rows,
    async readBaseline() {
      for (let index = rows.length - 1; index >= 0; index -= 1) {
        const row = rows[index];
        if (row.status !== "failed" && row.snapshot !== null)
          return { runId: row.runId, snapshot: row.snapshot };
      }
      return null;
    },
    async hasDelivery(runId) {
      return rows.some((row) => row.runId === runId);
    },
    async record(delivery) {
      if (rows.some((row) => row.runId === delivery.runId)) return false;
      rows.push(delivery);
      return true;
    },
  };
}

function okFetch() {
  return vi.fn<EgressFetch>(async () => ({
    status: 200,
    body: new TextEncoder().encode('{"ok":true}'),
    byteLength: 11,
    fetchedAt: "2026-12-17T13:00:00.000Z",
  }));
}

function sent(fetch: ReturnType<typeof okFetch>, call = 0) {
  const request = fetch.mock.calls[call][0];
  return {
    request,
    body: JSON.parse(new TextDecoder().decode(request.body)) as {
      chat_id: string;
      text: string;
      parse_mode: string;
    },
  };
}

function deps(
  store: AlertDeliveryStore,
  fetch: EgressFetch,
  chatId: string | null = "424242",
) {
  return {
    store,
    fetch,
    chatId,
    baseUrl: "https://portal.example",
    now: () => "2026-12-17T13:00:00.000Z",
  };
}

const AT = "2026-12-17T13:00:00.000Z";

describe("real-estate-alerts-1.0.0: el envío", () => {
  it("sin chat_id no hace nada ni toca la base", async () => {
    const store = memoryStore();
    const fetch = okFetch();
    const outcome = await deliverRealEstateAlerts(
      { runId: "r1", evaluatedAt: AT, payload: payload([]) },
      deps(store, fetch, null),
    );
    expect(outcome).toEqual({ status: "unconfigured" });
    expect(fetch).not.toHaveBeenCalled();
    expect(store.rows).toEqual([]);
  });

  it("la primera corrida guarda la base y avisa que anda, sin listar el mercado", async () => {
    const store = memoryStore();
    const fetch = okFetch();
    const outcome = await deliverRealEstateAlerts(
      {
        runId: "r1",
        evaluatedAt: AT,
        payload: payload([
          { unitKey: "a", verdict: "passes" },
          { unitKey: "b", verdict: "no" },
        ]),
      },
      deps(store, fetch),
    );

    expect(outcome).toEqual({
      status: "baseline",
      lineCount: 0,
      failure: null,
    });
    const { request, body } = sent(fetch);
    expect(request).toMatchObject({
      sourceId: "telegram-bot",
      url: TELEGRAM_SEND_URL,
      method: "POST",
      contentType: "application/json",
    });
    expect(body).toMatchObject({ chat_id: "424242", parse_mode: "HTML" });
    expect(body.text).toContain("✅ 1 pasan");
    expect(store.rows[0]).toMatchObject({
      status: "baseline",
      baselineRunId: null,
    });
    expect(store.rows[0].messageSha256).toMatch(/^[0-9a-f]{64}$/u);
    // Sólo candidatos y seguidas: lo que no pasa no se guarda.
    expect(Object.keys(store.rows[0].snapshot!.units)).toEqual(["a"]);
  });

  it("manda un solo mensaje por corrida con novedades, y nada sin novedades", async () => {
    const store = memoryStore();
    const fetch = okFetch();
    const run = (runId: string, units: readonly UnitSpec[]) =>
      deliverRealEstateAlerts(
        { runId, evaluatedAt: AT, payload: payload(units) },
        deps(store, fetch),
      );

    await run("r1", [{ unitKey: "a", verdict: "passes" }]);
    const second = await run("r2", [
      { unitKey: "a", verdict: "passes" },
      { unitKey: "b", verdict: "almost", margin: -0.05 },
      { unitKey: "c", verdict: "passes" },
    ]);
    const third = await run("r3", [
      { unitKey: "a", verdict: "passes" },
      { unitKey: "b", verdict: "almost", margin: -0.05 },
      { unitKey: "c", verdict: "passes" },
    ]);

    expect(second).toEqual({ status: "sent", lineCount: 2, failure: null });
    expect(third).toEqual({ status: "empty", lineCount: 0, failure: null });
    expect(fetch).toHaveBeenCalledTimes(2);
    const { body } = sent(fetch, 1);
    expect(body.text).toContain("<b>✅ Pasan (1)</b>");
    expect(body.text).toContain("<b>🟡 Casi (1)</b>");
    expect(body.text).toContain("https://portal.example/inmuebles/remax-ar.c");
  });

  it("repetir el paso de una corrida no repite el mensaje", async () => {
    const store = memoryStore();
    const fetch = okFetch();
    const run = {
      runId: "r1",
      evaluatedAt: AT,
      payload: payload([{ unitKey: "a", verdict: "passes" }]),
    };
    await deliverRealEstateAlerts(run, deps(store, fetch));
    const again = await deliverRealEstateAlerts(run, deps(store, fetch));

    expect(again).toEqual({ status: "duplicate" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("un envío que falla no mueve la base: la próxima corrida dice lo de las dos", async () => {
    const store = memoryStore();
    const fetch = okFetch();
    await deliverRealEstateAlerts(
      { runId: "r1", evaluatedAt: AT, payload: payload([]) },
      deps(store, fetch),
    );
    fetch.mockImplementationOnce(async () => {
      throw new SourceRequestRefusedError("telegram-bot", {
        status: "source_disabled",
      } as never);
    });

    const failed = await deliverRealEstateAlerts(
      {
        runId: "r2",
        evaluatedAt: AT,
        payload: payload([{ unitKey: "a", verdict: "passes" }]),
      },
      deps(store, fetch),
    );
    const next = await deliverRealEstateAlerts(
      {
        runId: "r3",
        evaluatedAt: AT,
        payload: payload([
          { unitKey: "a", verdict: "passes" },
          { unitKey: "b", verdict: "passes" },
        ]),
      },
      deps(store, fetch),
    );

    expect(failed).toEqual({
      status: "failed",
      lineCount: 1,
      failure: "source_disabled",
    });
    expect(store.rows[1]).toMatchObject({
      status: "failed",
      snapshot: null,
      messageSha256: null,
    });
    expect(next).toEqual({ status: "sent", lineCount: 2, failure: null });
    expect(store.rows[2].baselineRunId).toBe("r1");
  });

  it("una respuesta que no es 200 es una falla con su estado, nunca su texto", async () => {
    const store = memoryStore();
    const fetch = okFetch();
    fetch.mockImplementationOnce(async () => ({
      status: 401,
      body: new TextEncoder().encode('{"description":"Unauthorized"}'),
      byteLength: 30,
      fetchedAt: AT,
    }));
    const outcome = await deliverRealEstateAlerts(
      { runId: "r1", evaluatedAt: AT, payload: payload([]) },
      deps(store, fetch),
    );
    expect(outcome).toEqual({
      status: "failed",
      lineCount: 0,
      failure: "http_401",
    });
  });
});

describe("alertSnapshotOf", () => {
  it("guarda candidatos, seguidas (también dadas de baja) y las casas de cada tesis", () => {
    const snapshot: AlertSnapshot = alertSnapshotOf(
      payload(
        [
          { unitKey: "a", verdict: "passes" },
          { unitKey: "b", verdict: "no" },
          { unitKey: "c", verdict: "review" },
        ],
        {
          portfolio: [
            { key: "remax-ar.b", stage: "following", amount: "95000" },
            {
              key: "remax-ar.d",
              stage: "visited",
              amount: "70000",
              removed: true,
            },
            { key: "remax-ar.c", stage: "discarded", amount: "1" },
          ],
          theses: [{ id: "t1", name: "Norte", units: ["a", "zz"] }],
        },
      ),
    );

    expect(Object.keys(snapshot.units).sort()).toEqual([
      "a",
      "b",
      "remax-ar.d",
    ]);
    expect(snapshot.units.b).toMatchObject({
      followed: true,
      price: { amount: 95_000, currency: "USD" },
    });
    expect(snapshot.units["remax-ar.d"]).toMatchObject({
      followed: true,
      removed: true,
      verdict: "none",
    });
    expect(snapshot.theses).toEqual({ t1: { name: "Norte", units: ["a"] } });
  });
});

describe("parseChatId", () => {
  it("acepta un entero, negativo en un grupo, y nada más", () => {
    expect(parseChatId(" 424242 ")).toBe("424242");
    expect(parseChatId("-100123")).toBe("-100123");
    expect(parseChatId("@canal")).toBeNull();
    expect(parseChatId(undefined)).toBeNull();
  });
});
