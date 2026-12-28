import { describe, expect, it, vi } from "vitest";

import { createInMemoryWealthAlertStore } from "../infrastructure/in-memory-wealth-alert-store";
import { wealthAlerts, type WealthAlert } from "../domain/wealth-alerts";
import { deliverNewWealthAlerts } from "./wealth-alert-delivery";

// Un viernes a la mañana en Buenos Aires.
const NOW = "2026-12-18T14:00:00.000Z";

type Input = Parameters<typeof wealthAlerts>[0];
const alertsOf = (overrides: Partial<Input> = {}) =>
  wealthAlerts({
    payments: [],
    limits: [],
    accounts: [],
    idle: {
      term: { from: "2026-12-18", until: "2026-12-21", days: 3 },
      rows: [],
    },
    now: NOW,
    ...overrides,
  });
const kinds = (alerts: readonly WealthAlert[]) =>
  alerts.map(({ kind }) => kind);

const everything: Partial<Input> = {
  payments: [
    { holderId: "h-secreto", symbol: "BONOX", on: "2026-12-10", state: "late" },
    { holderId: "h-secreto", symbol: "BONOZ", on: "2026-12-11", state: "late" },
    {
      holderId: "h-secreto",
      symbol: "BONOY",
      on: "2027-01-10",
      state: "expected",
    },
  ],
  limits: [
    {
      kind: "issuer",
      name: "Emisor Secreto",
      now: "31.4",
      limit: "25",
      broken: true,
    },
    { kind: "argentina", name: null, now: "10.0", limit: "25", broken: false },
    { kind: "reserve", name: null, now: "777", limit: "9999", broken: true },
  ] as Input["limits"],
  accounts: [
    {
      holderId: "h-secreto",
      connection: "expired",
      authorizedAt: "2026-12-01T00:00:00.000Z",
    },
    {
      holderId: "h-otro",
      connection: "connected",
      authorizedAt: "2026-12-01T00:00:00.000Z",
    },
  ],
  idle: {
    term: { from: "2026-12-18", until: "2026-12-21", days: 3 },
    rows: [{ amount: "123456.78" }] as unknown as Input["idle"]["rows"],
  },
};

describe("wealth-alerts-1.0.0", () => {
  it("avisa el cobro demorado, el tope pasado, la cuenta a reconectar y la plata quieta", () => {
    expect(alertsOf()).toEqual([]);
    expect(kinds(alertsOf(everything))).toEqual([
      "connection",
      "late_payment",
      "late_payment",
      "limit",
      "idle_cash",
    ]);
  });

  it("la plata quieta sólo antes de tres días o más sin rueda, y ese mismo día", () => {
    const rows = everything.idle!.rows;
    const idle = (from: string, until: string, days: number) =>
      kinds(alertsOf({ idle: { term: { from, until, days }, rows } }));
    expect(idle("2026-12-18", "2026-12-21", 3)).toEqual(["idle_cash"]);
    expect(idle("2026-12-18", "2026-12-19", 1)).toEqual([]);
    expect(idle("2026-12-21", "2026-12-28", 7)).toEqual([]);
  });

  it("un tope que sigue pasado se avisa una vez por mes", () => {
    const { limits } = everything;
    const key = (now: string) => alertsOf({ limits, now })[0]!.key;
    expect(key("2026-12-28T14:00:00.000Z")).toBe(key(NOW));
    expect(key("2027-01-04T14:00:00.000Z")).not.toBe(key(NOW));
  });
});

describe("el envío", () => {
  const setup = (failure: string | null = null) => {
    const send = vi.fn(async (text: string) => (void text, failure));
    return {
      send,
      dependencies: {
        store: createInMemoryWealthAlertStore(),
        send,
        baseUrl: "https://torii.example",
        now: NOW,
      },
    };
  };

  it("manda un solo mensaje, sin montos, instrumentos ni nombres", async () => {
    const { send, dependencies } = setup();
    const outcome = await deliverNewWealthAlerts(
      alertsOf(everything),
      dependencies,
    );
    expect(outcome).toEqual({ status: "sent", count: 5, failure: null });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0]).toBe(
      [
        "<b>Patrimonio</b>",
        "• Hay que volver a conectar una cuenta de IOL.",
        "• Un cobro de renta fija está demorado. (2)",
        "• Un emisor pasó el tope del plan.",
        "• Hay plata sin invertir y el próximo día hábil es el 21/12.",
        '<a href="https://torii.example/patrimonio">Ver en Torii</a>',
      ].join("\n"),
    );
  });

  it("no repite lo avisado, y sin novedades no manda nada", async () => {
    const { send, dependencies } = setup();
    await deliverNewWealthAlerts(alertsOf(everything), dependencies);
    expect(
      (await deliverNewWealthAlerts(alertsOf(everything), dependencies)).status,
    ).toBe("nothing_new");
    expect((await deliverNewWealthAlerts([], dependencies)).status).toBe(
      "nothing_new",
    );
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("si Telegram falla, la próxima vez lo intenta de nuevo", async () => {
    const { dependencies } = setup("http_500");
    expect(
      await deliverNewWealthAlerts(alertsOf(everything), dependencies),
    ).toEqual({ status: "failed", count: 5, failure: "http_500" });
    expect(
      (
        await deliverNewWealthAlerts(alertsOf(everything), {
          ...dependencies,
          send: async () => null,
        })
      ).status,
    ).toBe("sent");
  });
});
