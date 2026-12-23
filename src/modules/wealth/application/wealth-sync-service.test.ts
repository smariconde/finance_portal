import { describe, expect, it } from "vitest";

import type { EgressFetch } from "@/modules/ingestion/application/egress-fetch";
import { createInMemoryWealthAccountStore } from "@/modules/wealth/infrastructure/in-memory-wealth-account-store";
import { syntheticIolBodies as bodies } from "@/modules/wealth/infrastructure/synthetic-iol-account";

import { stepWealthSync } from "./wealth-sync-service";

type Answer = { status: number; body?: Uint8Array };

function setup(
  override: (path: string, holder: string) => Answer | Error | null = () =>
    null,
) {
  const asked: { path: string; holder: string }[] = [];
  let clock = Date.parse("2026-12-23T15:00:00.000Z");
  const store = createInMemoryWealthAccountStore(["A", "B"]);
  const answer = (path: string): Answer => {
    if (path.startsWith("/accounts/AR/balances")) {
      return { status: 200, body: bodies.balances() };
    }
    if (path.startsWith("/accounts/AR/positions")) {
      return {
        status: 200,
        body: bodies.positions(
          [
            bodies.position(),
            bodies.position("YMCXO", "obligaciones_negociables"),
          ],
          "2002.00",
        ),
      };
    }
    if (path.startsWith("/accounts/AR/portfolio/performance")) {
      return { status: 200, body: bodies.performance() };
    }
    if (path.startsWith("/accounts/AR/portfolio/history")) {
      return { status: 200, body: bodies.history([bodies.day("2026-12-22")]) };
    }
    if (path.startsWith("/accounts/activities/operations")) {
      return {
        status: 200,
        body: bodies.list(
          path.includes("end_date=2026-12-23")
            ? [bodies.operation("1", "2026-12-20")]
            : [],
        ),
      };
    }
    if (path.startsWith("/accounts/activities")) {
      return {
        status: 200,
        body: bodies.list(
          path.includes("end_date=2026-12-23")
            ? [bodies.activity("1", "2026-12-20")]
            : [],
        ),
      };
    }
    return { status: 200, body: bodies.sheet("YMCXO") };
  };
  const egress = (async (request: {
    url: string;
    sourceId: string;
    credentialSubject?: string;
  }) => {
    const path = request.url.replace(
      "https://api.iolinversiones.com/broker",
      "",
    );
    expect(request.sourceId).toBe("iol-api");
    const holder = request.credentialSubject!;
    asked.push({ path, holder });
    const result = override(path, holder) ?? answer(path);
    if (result instanceof Error) throw result;
    return { status: result.status, body: result.body ?? new Uint8Array() };
  }) as unknown as EgressFetch;
  const now = () => new Date((clock += 1_000)).toISOString();
  const step = (retryBefore: string | null = null, holderIds = ["A", "B"]) =>
    stepWealthSync(
      { egress, store, now, sleep: async () => {} },
      { holderIds, retryBefore },
    );
  async function drain(retryBefore: string | null = null) {
    const steps: string[] = [];
    for (let index = 0; index < 30; index += 1) {
      const result = await step(retryBefore);
      if (result.state !== "stepped") return { steps, end: result.state };
      steps.push(
        `${result.holderId}:${result.part}:${result.code ?? result.outcome}`,
      );
    }
    throw new Error("The sync did not settle.");
  }
  return {
    asked,
    store,
    step,
    drain,
    now,
    wait: (minutes: number) => (clock += minutes * 60_000),
  };
}

describe("wealth sync", () => {
  it("reads both accounts first, then the rest, and then nothing", async () => {
    const { drain, asked } = setup();
    expect(await drain()).toEqual({
      steps: [
        "A:account:succeeded",
        "B:account:succeeded",
        "A:history:succeeded",
        "B:history:succeeded",
        "A:movements:succeeded",
        "B:movements:succeeded",
        // La ficha no es de nadie: la segunda cuenta ya la encuentra.
        "A:sheets:succeeded",
      ],
      end: "fresh",
    });
    const before = asked.length;
    expect((await drain()).steps).toEqual([]);
    expect(asked).toHaveLength(before);
  });

  it("keeps each request with its holder's credential", async () => {
    const { step, asked } = setup();
    await step(null, ["B"]);
    expect(new Set(asked.map((row) => row.holder))).toEqual(new Set(["B"]));
  });

  it("walks the movements back until a year is empty", async () => {
    const { drain, store, asked } = setup();
    await drain();
    expect(await store.readMovementWindow("A")).toEqual({
      historyFrom: "2024-12-24",
      checkedThrough: "2026-12-23",
    });
    expect(await store.listMovements("A", "2000-01-01")).toHaveLength(2);
    expect(
      asked.filter(
        (row) => row.holder === "A" && row.path.includes("/operations"),
      ),
    ).toHaveLength(2);
  });

  it("asks the daily history up to yesterday, the last closed day", async () => {
    const { drain, asked } = setup();
    await drain();
    expect(
      asked
        .filter((row) => row.holder === "A" && row.path.includes("/history"))
        .map((row) => row.path),
    ).toEqual([
      "/accounts/AR/portfolio/history?start_date=2025-12-24&end_date=2026-12-22",
    ]);
  });

  it("names the parameter IOL refused, never its message", async () => {
    const message = JSON.stringify({ errors: { From: ["texto de IOL"] } });
    const { drain } = setup((path) =>
      path.includes("/portfolio/history")
        ? {
            status: 400,
            body: new TextEncoder().encode(
              JSON.stringify({ data: null, error: { message } }),
            ),
          }
        : null,
    );
    expect((await drain()).steps).toContain("A:history:http_400:from");
  });

  it("starts the history where IOL stops giving it", async () => {
    const { drain, store } = setup((path) =>
      path.startsWith("/accounts/activities?") &&
      !path.includes("end_date=2026-12-23")
        ? { status: 400 }
        : null,
    );
    await drain();
    expect((await store.readMovementWindow("A"))?.historyFrom).toBe(
      "2025-12-24",
    );
  });

  it("isolates a failure, waits, and retries once when asked", async () => {
    let down = true;
    const { drain, store, now } = setup((path, holder) =>
      down && holder === "A" && path.includes("/balances")
        ? { status: 500 }
        : null,
    );
    const first = await drain();
    expect(first.steps[0]).toBe("A:account:http_500");
    expect(first.steps).toContain("B:account:succeeded");
    expect((await store.readState("A")).snapshot).toBeNull();
    expect((await drain()).steps).toEqual([]);
    // Pedirlo de nuevo no repite la misma falla sin fin.
    expect((await drain(now())).steps).toEqual(["A:account:http_500"]);
    down = false;
    expect((await drain(now())).steps[0]).toBe("A:account:succeeded");
  });

  it("logs the key path of a changed shape and the code of the door", async () => {
    const changed = setup((path) =>
      path.includes("/balances")
        ? { status: 200, body: bodies.encode(`{"ars":{}}`) }
        : null,
    );
    expect((await changed.drain()).steps[0]).toMatch(
      /^A:account:schema_changed:data\.ars/u,
    );
    const blocked = setup(() =>
      Object.assign(new Error("secret detail"), { code: "source_disabled" }),
    );
    expect((await blocked.drain()).steps[0]).toBe("A:account:source_disabled");
  });

  it("reads the account even if IOL has no result for the day", async () => {
    const { drain, store } = setup((path) =>
      path.includes("/performance") ? { status: 404 } : null,
    );
    await drain();
    const { snapshot } = await store.readState("A");
    expect(snapshot?.positions).toHaveLength(2);
    expect(snapshot?.performance).toBeNull();
  });

  it("stores an account whose movements share an ID and then finds no news", async () => {
    const rows = [
      bodies.activity("7", "2026-12-20"),
      bodies.activity("7", "2026-12-20", "-1"),
      bodies.activity("7", "2026-06-01"),
    ];
    const { drain, store, wait } = setup((path) =>
      path.startsWith("/accounts/activities?") &&
      path.includes("end_date=2026-12-23")
        ? {
            status: 200,
            // La segunda lectura sólo cubre los últimos 21 días.
            body: bodies.list(
              path.includes("start_date=2025") ? rows : rows.slice(0, 2),
            ),
          }
        : null,
    );
    expect((await drain()).steps).toContain("A:movements:succeeded");
    const first = (await store.listMovements("A", "2000-01-01")).filter(
      (row) => row.movement.kind === "activity",
    );
    expect(first).toHaveLength(3);
    wait(61);
    await drain();
    expect(
      (await store.listMovements("A", "2000-01-01")).filter(
        (row) => row.movement.kind === "activity",
      ),
    ).toEqual(first);
  });

  it("does not write when many movements vanish", async () => {
    const many = Array.from({ length: 20 }, (_, index) =>
      bodies.activity(String(index), "2026-12-20"),
    );
    let rows = many;
    const { drain, store, wait } = setup((path) =>
      path.startsWith("/accounts/activities?") &&
      path.includes("end_date=2026-12-23")
        ? { status: 200, body: bodies.list(rows) }
        : null,
    );
    await drain();
    rows = many.slice(0, 5);
    wait(61);
    expect((await drain()).steps).toContain("A:movements:mass_change_guard");
    expect(
      (await store.listMovements("A", "2000-01-01")).every(
        (row) => row.state === "recorded",
      ),
    ).toBe(true);
  });

  it("notes a missing sheet and keeps the good ones beside a bad one", async () => {
    const missing = setup((path) =>
      path.startsWith("/assets/") ? { status: 404 } : null,
    );
    await missing.drain();
    expect(await missing.store.listSheets(["YMCXO"])).toMatchObject([
      { sheet: null },
    ]);
    const bad = setup((path) =>
      path.startsWith("/assets/")
        ? { status: 200, body: bodies.encode(`{"symbol":"OTRO"}`) }
        : null,
    );
    expect((await bad.drain()).steps.join()).toMatch(/sheets:schema_changed/u);
  });
});
