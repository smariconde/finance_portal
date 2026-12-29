import { describe, expect, it, vi } from "vitest";

import { SAVINGS_CHANNEL } from "./messages";
import { installPageSession, type SessionWindow } from "./page-session";

const ORIGIN = "https://clientes.balanz.com";
const SECRET = "Bearer credencial-inventada";

function page(answer: (url: URL) => Response = () => Response.json({ a: 1 })) {
  const calls: { url: URL; init: RequestInit | undefined }[] = [];
  const posted: unknown[] = [];
  const listeners: ((event: MessageEvent) => void)[] = [];
  let clock = 0;
  const target: SessionWindow = {
    location: { origin: ORIGIN, href: `${ORIGIN}/app/inicio` },
    fetch: vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        ORIGIN,
      );
      calls.push({ url, init });
      return answer(url);
    }),
    postMessage: (message, origin) => {
      expect(origin).toBe(ORIGIN);
      posted.push(message);
    },
    addEventListener: (_type, listener) => listeners.push(listener),
  };
  installPageSession(
    target,
    () => true,
    () => clock,
  );
  return {
    target,
    calls,
    posted,
    advance: (ms: number) => (clock += ms),
    ask: async (data: unknown) => {
      for (const listener of listeners) listener({ data } as MessageEvent);
      await new Promise((resolve) => setTimeout(resolve, 5));
    },
  };
}

const read = {
  channel: SAVINGS_CHANNEL,
  kind: "read",
  read: { kind: "portfolio", on: "2026-12-29" },
};
const query = (tab: ReturnType<typeof page>, path: string, init = {}) =>
  tab.target.fetch(path, { headers: { Authorization: SECRET }, ...init });

describe("installPageSession", () => {
  it("con una consulta de la página alcanza: pide la cartera con esa sesión", async () => {
    const tab = page();
    await query(tab, "/api/v1/rendimiento/900001", {
      headers: { Authorization: SECRET, Lang: "es", "X-Otro": "no" },
    });
    expect(tab.posted).toEqual([
      { channel: SAVINGS_CHANNEL, kind: "session_ready" },
    ]);
    await tab.ask(read);
    const own = tab.calls.at(-1)!;
    expect(own.url.href).toBe(
      `${ORIGIN}/api/v1/estadodecuenta/900001?Fecha=20261229&ta=1&idMoneda=1`,
    );
    expect(own.init).toMatchObject({
      method: "GET",
      headers: { authorization: SECRET, lang: "es" },
      redirect: "error",
    });
    expect(JSON.stringify(own.init?.headers)).not.toContain("otro");
    expect(tab.posted.at(-1)).toEqual({
      channel: SAVINGS_CHANNEL,
      kind: "answered",
      read: "portfolio",
      account: "900001",
      status: 200,
      body: '{"a":1}',
    });
  });

  it("los movimientos usan la misma sesión y contestan cuál consulta es", async () => {
    const tab = page();
    await query(tab, "/api/v1/rendimiento/900001");
    const range = { from: "2026-10-01", to: "2026-12-29" };
    await tab.ask({ ...read, read: { kind: "movements", ...range } });
    expect(tab.calls.at(-1)!.url.pathname).toBe("/api/v1/movimientos/900001");
    expect(tab.posted.at(-1)).toMatchObject({ read: "movements", status: 200 });
  });

  it("la credencial nunca sale en un mensaje", async () => {
    const tab = page();
    await query(tab, "/api/v1/rendimiento/900001");
    await tab.ask(read);
    expect(JSON.stringify(tab.posted)).not.toContain("credencial");
  });

  it("sin sesión, o con un mensaje que no es suyo, no pide nada", async () => {
    const tab = page();
    await tab.ask(read);
    await query(tab, "/api/v1/auth/login", { method: "POST" });
    await query(tab, "https://otro.ejemplo/api/v1/rendimiento/900001");
    await tab.target.fetch("/api/v1/rendimiento/900001");
    await tab.ask(read);
    await query(tab, "/api/v1/rendimiento/900001");
    const before = tab.calls.length;
    await tab.ask({ ...read, read: { kind: "portfolio", on: "../orden" } });
    await tab.ask({ ...read, read: { kind: "ordenes", on: "2026-12-29" } });
    await tab.ask({ ...read, path: "/api/v1/ordenes" });
    expect(tab.calls).toHaveLength(before);
  });

  it("una consulta que Balanz rechazó no abre la sesión", async () => {
    const tab = page(() => new Response(null, { status: 401 }));
    const response = await query(tab, "/api/v1/rendimiento/900001");
    expect(response.status).toBe(401);
    expect(tab.posted).toEqual([]);
  });

  it("avisa una vez por minuto", async () => {
    const tab = page();
    await query(tab, "/api/v1/rendimiento/900001");
    await query(tab, "/api/v1/boletos/900001");
    expect(tab.posted).toHaveLength(1);
    tab.advance(60_000);
    await query(tab, "/api/v1/boletos/900001");
    expect(tab.posted).toHaveLength(2);
  });

  it("un rechazo o un corte llegan con su código, sin cuerpo", async () => {
    let refuse = false;
    const tab = page((url) => {
      if (!refuse || !url.pathname.includes("estadodecuenta"))
        return Response.json({});
      return new Response("motivo", { status: 403 });
    });
    await query(tab, "/api/v1/rendimiento/900001");
    refuse = true;
    await tab.ask(read);
    expect(tab.posted.at(-1)).toMatchObject({ status: 403, body: "" });
  });

  it("a la página le llega su respuesta entera", async () => {
    const tab = page();
    const response = await query(tab, "/api/v1/estadodecuenta/900001");
    await expect(response.json()).resolves.toEqual({ a: 1 });
  });
});
