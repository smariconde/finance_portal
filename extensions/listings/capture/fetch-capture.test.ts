import { describe, expect, it, vi } from "vitest";

import {
  FETCH_CAPTURE_CHANNEL,
  MAX_CAPTURED_RESPONSES,
  installFetchCapture,
  listenFetchCapture,
  type CaptureWindow,
} from "./fetch-capture";
import type { FetchedResponse } from "../portals/types";

const ORIGIN = "https://clasificados.lavoz.com.ar";

/** Una ventana de mentira: `fetch` contesta lo que se le diga, sin red. */
function fakeWindow(answer: (url: string) => Response) {
  const listeners: ((event: MessageEvent) => void)[] = [];
  const posted: unknown[] = [];
  const target: CaptureWindow = {
    fetch: vi.fn(async (input: RequestInfo | URL) =>
      answer(typeof input === "string" ? input : input.toString()),
    ),
    location: { origin: ORIGIN, href: `${ORIGIN}/inmuebles/casas?page=1` },
    postMessage: (message) => {
      posted.push(message);
      for (const listener of listeners)
        listener({ data: message } as MessageEvent);
    },
    addEventListener: (_type, listener) => {
      listeners.push(listener);
    },
  };
  return { target, posted };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("fetch-capture-1.0.0", () => {
  it("guarda una copia de las rutas declaradas y la página recibe su respuesta intacta", async () => {
    const { target } = fakeWindow(
      (url) => new Response(url.includes("/api/search") ? '{"ok":1}' : "x"),
    );
    installFetchCapture(target, ["/api/search"]);
    const response = await target.fetch("/api/search?page=1");
    expect(await response.text()).toBe('{"ok":1}');
    await target.fetch(`${ORIGIN}/api/auth/me`);
    await target.fetch("https://otro.example/api/search");
    await flush();

    const into: FetchedResponse[] = [];
    listenFetchCapture(target, () => true, into);
    expect(into).toEqual([
      { url: `${ORIGIN}/api/search?page=1`, body: '{"ok":1}' },
    ]);
  });

  it("una respuesta fallida no se guarda y el tope descarta la más vieja", async () => {
    let status = 500;
    const { target } = fakeWindow(() => new Response("{}", { status }));
    installFetchCapture(target, ["/api/search"]);
    await target.fetch("/api/search?page=0");
    status = 200;
    for (let page = 1; page <= MAX_CAPTURED_RESPONSES + 1; page += 1)
      await target.fetch(`/api/search?page=${page}`);
    await flush();
    const into: FetchedResponse[] = [];
    listenFetchCapture(target, () => true, into);
    expect(
      into.map((item) => new URL(item.url).searchParams.get("page")),
    ).toEqual(["2", "3", "4", "5"]);
  });

  it("el content script ignora mensajes de otra ventana o con otra forma", () => {
    const { target } = fakeWindow(() => new Response("{}"));
    const into: FetchedResponse[] = [];
    listenFetchCapture(target, (event) => event.data?.trusted === true, into);
    target.postMessage(
      {
        channel: FETCH_CAPTURE_CHANNEL,
        kind: "responses",
        responses: [{ url: "x", body: "y" }],
      },
      ORIGIN,
    );
    expect(into).toEqual([]);
    const accepting: FetchedResponse[] = [];
    listenFetchCapture(target, () => true, accepting);
    target.postMessage(
      { channel: FETCH_CAPTURE_CHANNEL, kind: "responses", responses: "no" },
      ORIGIN,
    );
    target.postMessage(
      {
        channel: "otro",
        kind: "responses",
        responses: [{ url: "x", body: "y" }],
      },
      ORIGIN,
    );
    expect(accepting).toEqual([]);
  });
});
