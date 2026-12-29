import { describe, expect, it } from "vitest";

import { savingsReadingRequestSchema } from "../../../src/modules/savings/domain/savings-reading";
import {
  savingsHistoryRequestSchema,
  type SavingsHistoryReading,
} from "../../../src/modules/savings/domain/savings-history";
import {
  syntheticBalanzEvolution,
  syntheticBalanzMovements,
  syntheticBalanzPortfolio,
} from "../../../src/modules/savings/infrastructure/synthetic-savings";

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
      worker.balanzAnswered({
        read: "portfolio",
        account: "900001",
        status,
        body,
      }),
  };
}

describe("createSavingsWorker", () => {
  it("lee, manda el contrato cerrado y no vuelve a leer en una hora", async () => {
    const { worker, sent, state, advance, read } = setup();
    expect(await worker.readingDue(false)).toEqual({
      kind: "portfolio",
      on: "2026-12-29",
    });
    await read();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.url).toBe("http://127.0.0.1:3000/api/ahorros/lectura");
    const body = savingsReadingRequestSchema.parse(
      JSON.parse(sent[0]!.init.body as string),
    );
    expect(body.reading.on).toBe("2026-12-29");
    expect(state()).toMatchObject({ pending: null, failure: null });
    // Lo que sigue es la historia, no otra vez la cartera.
    expect(await worker.readingDue(false)).toMatchObject({ kind: "evolution" });
    advance(HOUR);
    expect(await worker.readingDue(false)).toMatchObject({ kind: "portfolio" });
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
    expect(due).toEqual({ kind: "portfolio", on: "2026-12-29" });
    expect(state().pending?.reading).toMatchObject({ on: "2026-12-29" });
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

  /** Un Balanz y un Torii inventados: contesta lo que toque hasta que no falte nada. */
  function historySetup(opened: string) {
    const sent: SavingsHistoryReading[] = [];
    const run = setup();
    run.context.respond = () => {
      const body = JSON.parse(run.sent.at(-1)!.init.body as string) as {
        contract: string;
      };
      const history = savingsHistoryRequestSchema.safeParse(body);
      if (history.success) sent.push(history.data.reading);
      return Response.json({ contract: body.contract, outcome: "recorded" });
    };
    const bodies = {
      portfolio: () => syntheticBalanzPortfolio(),
      evolution: () =>
        syntheticBalanzEvolution([{ on: opened, value: 100, gain: 0 }]),
      movements: () => syntheticBalanzMovements(),
    };
    const step = async (status = 200) => {
      const read = await run.worker.readingDue(false);
      if (read !== null)
        await run.worker.balanzAnswered({
          read: read.kind,
          account: "900001",
          status,
          body: status === 200 ? bodies[read.kind]() : "",
        });
      return read;
    };
    const drain = async () => {
      const kinds: string[] = [];
      for (let read = await step(); read !== null; read = await step()) {
        kinds.push(read.kind);
        if (kinds.length > 40) throw new Error("no termina");
      }
      return kinds;
    };
    return { ...run, history: sent, step, drain, bodies };
  }

  it("la primera vez trae toda la historia, sin huecos y de a una", async () => {
    const run = historySetup("2026-05-20");
    expect(await run.drain()).toEqual([
      "portfolio",
      "evolution",
      ...Array<string>(3).fill("movements"),
    ]);
    const windows = run.history.flatMap((reading) =>
      reading.part === "movements" ? [[reading.from, reading.to]] : [],
    );
    expect(windows).toEqual([
      ["2026-10-01", "2026-12-29"],
      ["2026-07-03", "2026-09-30"],
      ["2026-05-13", "2026-07-02"],
    ]);
    // Una hora después, sólo la cartera.
    run.advance(HOUR);
    expect(await run.drain()).toEqual(["portfolio"]);
  });

  it("al otro día completa lo nuevo, y tras meses sin entrar no deja huecos", async () => {
    const run = historySetup("2026-11-01");
    await run.drain();
    run.history.length = 0;
    run.advance(24 * HOUR);
    expect(await run.drain()).toEqual(["portfolio", "evolution", "movements"]);
    expect(run.history.at(-1)).toMatchObject({
      from: "2026-12-15",
      to: "2026-12-30",
    });
    run.advance(120 * 24 * HOUR);
    run.history.length = 0;
    await run.drain();
    const windows = run.history.flatMap((reading) =>
      reading.part === "movements" ? [[reading.from, reading.to]] : [],
    );
    expect(windows).toEqual([
      ["2026-12-16", "2027-03-15"],
      ["2027-03-01", "2027-04-29"],
    ]);
  });

  it("si una parte de la historia falla, la cartera sigue", async () => {
    const run = historySetup("2026-11-01");
    await run.step();
    run.bodies.evolution = () => "{}";
    await run.step();
    expect(run.state().failure).toMatchObject({
      code: "not_readable",
      detail: "schema_mismatch · tenencia",
    });
    expect(await run.step()).toBeNull();
    run.advance(HOUR);
    expect(await run.step()).toMatchObject({ kind: "portfolio" });
    expect(await run.step()).toBeNull();
    run.advance(6 * HOUR);
    await run.step();
    expect(await run.step()).toMatchObject({ kind: "evolution" });
  });

  it("un rechazo en la historia también frena a la cartera", async () => {
    const run = historySetup("2026-11-01");
    await run.step();
    await run.step(403);
    run.advance(2 * HOUR);
    expect(await run.worker.readingDue(false)).toBeNull();
    expect(await run.worker.readingDue(true)).toBeNull();
  });

  it("lo que Torii no recibió no avanza: se vuelve a mandar antes de seguir", async () => {
    const run = historySetup("2026-11-01");
    await run.step();
    const respond = run.context.respond;
    run.context.respond = () => new Response(null, { status: 503 });
    await run.step();
    expect(run.state().history.evolutionOn).toBeNull();
    expect(await run.step()).toBeNull();
    run.context.respond = respond;
    await run.worker.sendPending();
    expect(run.state().history.evolutionOn).toBe("2026-12-29");
    expect(await run.step()).toMatchObject({ kind: "movements" });
  });

  it("una historia que Torii no acepta no se insiste en seis horas", async () => {
    const run = historySetup("2026-11-01");
    await run.step();
    run.context.respond = () => new Response(null, { status: 422 });
    await run.step();
    expect(run.state()).toMatchObject({
      pending: null,
      failure: { code: "mass_change" },
    });
    expect(await run.step()).toBeNull();
  });

  it("guardar la conexión vuelve a traer la historia entera", async () => {
    const run = historySetup("2026-11-01");
    await run.drain();
    await run.worker.connectionSaved();
    expect(await run.drain()).toEqual(["evolution", "movements"]);
  });

  it("el estado de la versión anterior sigue sirviendo", async () => {
    const run = setup();
    await run.worker.readingDue(false);
    // `attempt` de la 1.0.0: sin decir qué se pidió.
    Object.assign(run.state(), {
      attempt: { at: "2026-12-29T15:00:00.000Z", on: "2026-12-29" },
    });
    await run.read();
    expect(run.sent).toHaveLength(0);
    run.advance(60_000);
    expect(await run.worker.readingDue(false)).toMatchObject({
      kind: "portfolio",
    });
  });
});
