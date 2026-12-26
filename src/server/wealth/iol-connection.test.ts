import { describe, expect, it } from "vitest";

import { iolCallbackUrl, iolRightsBlockedBy } from "./iol-connection";

const PATH = "/configuracion/patrimonio/iol/callback";

describe("iolCallbackUrl", () => {
  it("returns only to a host this deployment declares", () => {
    const vercel = {
      VERCEL: "1",
      VERCEL_PROJECT_PRODUCTION_URL: "torii.example",
      VERCEL_URL: "torii-abc.example",
    };
    expect(iolCallbackUrl("torii.example", vercel)).toBe(
      `https://torii.example${PATH}`,
    );
    for (const host of [
      null,
      "",
      "evil.example",
      "torii.example:8443",
      "torii.example@evil.example",
      "torii.example/evil",
      "127.0.0.1:3443",
    ]) {
      expect(iolCallbackUrl(host, vercel), String(host)).toBeNull();
    }
  });

  it("allows only this machine outside Vercel, over https", () => {
    expect(iolCallbackUrl("127.0.0.1:3443", {})).toBe(
      `https://127.0.0.1:3443${PATH}`,
    );
    expect(iolCallbackUrl("torii.example", {})).toBeNull();
  });
});

it("has the rights for both doors", () => {
  expect(iolRightsBlockedBy("mcp")).toEqual([]);
  expect(iolRightsBlockedBy("api")).toEqual([]);
});
