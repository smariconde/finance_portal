import { describe, expect, it } from "vitest";

import { savingsReadingRequestSchema } from "../../../src/modules/savings/domain/savings-reading";
import { syntheticBalanzPortfolio } from "../../../src/modules/savings/infrastructure/synthetic-savings";

import type { ToriiSettings } from "./torii";
import { createSavingsWorker, EMPTY_STATE, type SavingsState } from "./worker";

const HOUR = 60 * 60_000;
const SETTINGS: ToriiSettings = {
  endpointBase: "http://127.0.0.1:3000",
  token: "clave-de-prueba",
  vercelBypass: "",
};

function setup(
  respond: () => Response = () =>
    Response.json({ contract: "savings-reading-1.0.0", outcome: "recorded" }),
  settings: ToriiSettings | null = SETTINGS,
) {
  let state: SavingsState = EMPTY_STATE;
  let at = Date.parse("2026-12-29T15:00:00.000Z");
  const sent: { url: string; init: RequestInit }[] = [];
  const context = { respond };
  const worker = createSavingsWorker({
    loadState: async () => state,
    saveState: async (next) => void (state = next),
    loadSettings: async () => settings,
    fetch: (async (url: string, init: RequestInit) => {
      sent.push({ url, init });
      return context.respond();
    }) as typeof fetch,
    now: () => new Date(at),
  });
  return {
    worker,
    sent,
    context,
    state: () => state,
    advance: (ms: number) => (at += ms),
    read: (status = 200, body = syntheticBalanzPortfolio()) =>
      worker.portfolioRead({ account: "900001", status, body }),
  };
}

describe("createSavingsWorker", () => {
  it("lee, manda el contrato cerrado y no vuelve a leer en una hora", async () => {
    const { worker, sent, state, advance, read } = setup();
    expect(await worker.readingDue(false)).toEqual({ on: "2026-12-29" });
    await read();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.url).toBe("http://127.0.0.1:3000/api/ahorros/lectura");
    const body = savingsReadingRequestSchema.parse(
      JSON.parse(sent[0]!.init.body as string),
    );
    expect(body.reading.on).toBe("2026-12-29");
    expect(state()).toMatchObject({ pending: null, failure: null });
    expect(await worker.readingDue(false)).toBeNull();
    advance(HOUR);
    expect(await worker.readingDue(false)).not.toBeNull();
  });

  it("dos pestañas a la vez piden una sola lectura", async () => {
    const { worker } = setup();
    const both = await Promise.all([
      worker.readingDue(false),
      worker.readingDue(false),
    ]);
    expect(both.filter((due) => due !== null)).toHaveLength(1);
  });

  it("fecha la lectura con el día en que se pidió, no con el de la respuesta", async () => {
    const { worker, state, advance, read, context } = setup();
    context.respond = () => new Response(null, { status: 503 });
    advance(12 * HOUR - 1_000);
    const due = await worker.readingDue(false);
    advance(5_000);
    await read();
    expect(state().pending?.reading.on).toBe(due!.on);
  });

  it("sin conexión con Torii no le pide nada a Balanz", async () => {
    const { worker } = setup(undefined, null);
    expect(await worker.readingDue(false)).toBeNull();
    expect(await worker.readingDue(true)).toBeNull();
  });

  it("si Balanz dice que no, espera seis horas aunque se toque el botón", async () => {
    const { worker, state, sent, advance, read } = setup();
    await worker.readingDue(false);
    await read(403, "");
    expect(state().failure?.code).toBe("balanz_refused");
    advance(5 * HOUR);
    expect(await worker.readingDue(true)).toBeNull();
    advance(HOUR);
    expect(await worker.readingDue(false)).not.toBeNull();
    expect(sent).toHaveLength(0);
  });

  it.each([
    [401, "session_expired"],
    [0, "balanz_unavailable"],
    [500, "balanz_unavailable"],
  ])(
    "un %i espera media hora, salvo que el owner lo pida",
    async (status, code) => {
      const { worker, state, advance, read } = setup();
      await worker.readingDue(false);
      await read(status, "");
      expect(state().failure?.code).toBe(code);
      advance(5 * 60_000);
      expect(await worker.readingDue(false)).toBeNull();
      expect(await worker.readingDue(true)).not.toBeNull();
    },
  );

  it("una respuesta que cambió nombra el campo y no manda nada", async () => {
    const { worker, state, sent, read } = setup();
    await worker.readingDue(false);
    await read(200, syntheticBalanzPortfolio({ liquidez: "otra cosa" }));
    expect(state().failure).toMatchObject({
      code: "not_readable",
      detail: "schema_mismatch · liquidez",
    });
    expect(state().pending).toBeNull();
    expect(sent).toHaveLength(0);
  });

  it("una respuesta que nadie pidió no se mira", async () => {
    const { state, sent, read } = setup();
    await read();
    expect(state()).toEqual(EMPTY_STATE);
    expect(sent).toHaveLength(0);
  });

  it("si Torii no contesta, la lectura queda y se manda después", async () => {
    const { worker, state, context, read } = setup(
      () => new Response(null, { status: 503 }),
    );
    await worker.readingDue(false);
    await read();
    expect(state().failure?.code).toBe("server_unavailable");
    expect(state().pending).not.toBeNull();
    context.respond = () =>
      Response.json({ contract: "savings-reading-1.0.0", outcome: "recorded" });
    await worker.sendPending();
    expect(state()).toMatchObject({ pending: null, failure: null });
  });

  it.each([
    [400, "reading_rejected"],
    [409, "other_account"],
  ])("un %i de Torii no se reintenta", async (status, code) => {
    const { worker, state, sent, read } = setup(
      () => new Response(null, { status }),
    );
    await worker.readingDue(false);
    await read();
    expect(state()).toMatchObject({ pending: null, failure: { code } });
    await worker.sendPending();
    expect(sent).toHaveLength(1);
  });

  it.each([
    [401, null, "unauthorized"],
    [404, null, "not_served"],
    [429, null, "budget_exhausted"],
    [503, "disabled", "disabled"],
    [200, null, "response_invalid"],
  ])(
    "Torii %i (%s) → %s, y la lectura se guarda",
    async (status, header, code) => {
      const { worker, state, read } = setup(
        () =>
          new Response("{}", {
            status,
            headers: header === null ? {} : { "x-capture-state": header },
          }),
      );
      await worker.readingDue(false);
      await read();
      expect(state().failure?.code).toBe(code);
      expect(state().pending).not.toBeNull();
    },
  );
});
