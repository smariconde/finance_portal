import { describe, expect, it, vi } from "vitest";

import { SAVINGS_MEASURE_MANIFEST } from "../manifest";
import {
  installMeasure,
  listenMeasure,
  type MeasuredResponse,
  type MeasuredWindow,
} from "./page-responses";

const ORIGIN = "https://clientes.balanz.com";
const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json" },
  });

/** Un XHR de mentira: `finish` hace llegar la respuesta. */
class FakeXhr {
  status = 200;
  responseType: XMLHttpRequestResponseType = "";
  responseText = "";
  response: unknown = null;
  opened: unknown[][] = [];
  private readonly loads: (() => void)[] = [];
  open(...args: unknown[]) {
    this.opened.push(args);
  }
  addEventListener(_type: string, listener: () => void) {
    this.loads.push(listener);
  }
  getResponseHeader() {
    return "application/json";
  }
  finish(body: unknown) {
    this.responseText = JSON.stringify(body);
    for (const load of this.loads) load();
  }
}

function setup(answer: (url: string) => Response = () => json({})) {
  class Xhr extends FakeXhr {}
  // Cada prueba envuelve su propio prototipo.
  Xhr.prototype.open = function (this: FakeXhr, ...args: unknown[]) {
    this.opened.push(args);
  };
  const listeners: ((event: MessageEvent) => void)[] = [];
  const request = vi.fn(async (input: RequestInfo | URL) =>
    answer(String(input)),
  );
  const target: MeasuredWindow = {
    fetch: request,
    XMLHttpRequest: Xhr,
    location: { origin: ORIGIN, href: `${ORIGIN}/app/mi-cartera` },
    postMessage: (message) => {
      for (const listener of listeners)
        listener({ data: message } as MessageEvent);
    },
    addEventListener: (_type, listener) => {
      listeners.push(listener);
    },
  };
  installMeasure(target);
  const into: MeasuredResponse[] = [];
  listenMeasure(target, () => true, into);
  return { target, Xhr, into, request };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("la escucha de la página de Balanz", () => {
  it("lee la cartera que llega por XHR y deja pasar los argumentos", () => {
    const { Xhr, into } = setup();
    const xhr = new Xhr();
    xhr.open("GET", "/api/v1/estadodecuenta/900001?ta=1", true);
    xhr.finish({ tenencia: [{ Ticker: "AL35", Cantidad: 10 }] });
    expect(xhr.opened).toEqual([
      ["GET", "/api/v1/estadodecuenta/900001?ta=1", true],
    ]);
    expect(into).toMatchObject([
      {
        via: "xhr",
        kind: "values",
        path: "/api/v1/estadodecuenta/#?ta=1",
        data: { tenencia: [{ Ticker: "AL35", Cantidad: 10 }] },
      },
    ]);
  });

  it("lee la que llega por fetch y la página recibe la suya intacta", async () => {
    const { target, into, request } = setup(() => json({ Total: 5 }));
    const response = await target.fetch("/api/v1/estadodecuenta/900001");
    expect(await response.json()).toEqual({ Total: 5 });
    await flush();
    expect(into).toMatchObject([{ via: "fetch", data: { Total: 5 } }]);
    // Ningún pedido propio.
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("del ingreso no queda nada, por ninguna de las dos vías", async () => {
    const { target, Xhr, into } = setup(() => json({ AccessToken: "secreto" }));
    const xhr = new Xhr();
    xhr.open("POST", "/api/v1/auth/login");
    const read = vi.fn(() => "secreto");
    Object.defineProperty(xhr, "responseText", { get: read, set: () => {} });
    xhr.finish({ AccessToken: "secreto" });
    await target.fetch("/api/v1/auth/init");
    await flush();
    expect(into).toEqual([]);
    expect(read).not.toHaveBeenCalled();
  });

  it("un archivo se anota sin leerlo y una consulta repetida deja la última", async () => {
    let total = 1;
    const { target, into } = setup((url) =>
      url.includes("excel")
        ? new Response("PK", { headers: { "content-type": "application/zip" } })
        : json({ Total: total }),
    );
    await target.fetch("/api/v1/resultados/excel");
    await target.fetch("/api/v1/estadodecuenta/900001");
    total = 2;
    await target.fetch("/api/v1/estadodecuenta/900001");
    await flush();
    expect(into).toHaveLength(2);
    expect(into[0]).toMatchObject({
      kind: "unread",
      note: "no es texto: application/zip",
      data: null,
    });
    expect(into[1]).toMatchObject({ data: { Total: 2 } });
  });

  it("no pide permisos ni tiene adónde mandar datos", () => {
    expect(SAVINGS_MEASURE_MANIFEST.permissions).toEqual([]);
    expect(SAVINGS_MEASURE_MANIFEST.host_permissions).toEqual([]);
    expect(
      SAVINGS_MEASURE_MANIFEST.content_security_policy.extension_pages,
    ).toContain("connect-src 'none'");
  });
});
