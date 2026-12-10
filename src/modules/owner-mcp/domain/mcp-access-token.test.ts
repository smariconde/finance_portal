import { describe, expect, it } from "vitest";

import {
  bearerMatches,
  parseMcpAccessToken,
  parseMcpTokens,
  resolveMcpAccess,
} from "./mcp-access-token";

const TOKEN = Buffer.alloc(32, 9).toString("base64url");

describe("parseMcpAccessToken", () => {
  it("acepta 32 bytes o más en base64url canónico", () => {
    expect(parseMcpAccessToken(TOKEN)).toMatchObject({ ok: true });
    expect(
      parseMcpAccessToken(Buffer.alloc(48, 1).toString("base64url")),
    ).toMatchObject({ ok: true });
  });

  it("distingue la falta de un valor inválido", () => {
    expect(parseMcpAccessToken(undefined)).toEqual({
      ok: false,
      problem: "missing",
    });
    expect(parseMcpAccessToken("  ")).toEqual({
      ok: false,
      problem: "missing",
    });
    for (const value of [
      Buffer.alloc(31, 1).toString("base64url"),
      Buffer.alloc(32, 1).toString("base64"),
      `${TOKEN}=`,
      "correct horse battery staple correct horse battery",
    ]) {
      expect(parseMcpAccessToken(value)).toEqual({
        ok: false,
        problem: "invalid",
      });
    }
  });
});

describe("bearerMatches", () => {
  const resolution = parseMcpAccessToken(TOKEN);
  if (!resolution.ok) throw new Error("fixture token must parse");
  const digest = resolution.digest;

  it("compara el token del header Bearer", () => {
    expect(bearerMatches(`Bearer ${TOKEN}`, digest)).toBe(true);
  });

  it("rechaza otro token, otro esquema o la falta del header", () => {
    expect(bearerMatches(`Bearer ${TOKEN.slice(1)}x`, digest)).toBe(false);
    expect(bearerMatches(`Basic ${TOKEN}`, digest)).toBe(false);
    expect(bearerMatches(TOKEN, digest)).toBe(false);
    expect(bearerMatches(`Bearer  ${TOKEN}`, digest)).toBe(false);
    expect(bearerMatches(null, digest)).toBe(false);
    expect(bearerMatches("", digest)).toBe(false);
  });
});

describe("resolveMcpAccess (`F14-09`)", () => {
  const READ = Buffer.alloc(32, 3).toString("base64url");
  const digestOf = (value: string) => {
    const parsed = parseMcpAccessToken(value);
    if (!parsed.ok) throw new Error("fixture token must parse");
    return parsed.digest;
  };
  const both = { full: digestOf(TOKEN), read: digestOf(READ) };
  const by = (authorization: string | null, queryToken: string | null) =>
    resolveMcpAccess({ authorization, queryToken }, both);

  it("el header decide: completo, lectura u otro", () => {
    expect(by(`Bearer ${TOKEN}`, null)).toBe("full");
    expect(by(`Bearer ${READ}`, null)).toBe("read");
    expect(by("Bearer otro", null)).toBeNull();
    // Un header malo nunca cae a la URL.
    expect(by("Bearer otro", READ)).toBeNull();
    // Con header, la URL no suma nada.
    expect(by(`Bearer ${READ}`, TOKEN)).toBe("read");
  });

  it("la URL sólo abre el de lectura", () => {
    expect(by(null, READ)).toBe("read");
    expect(by(null, TOKEN)).toBeNull();
    expect(by(null, "")).toBeNull();
    expect(by(null, `${READ}x`)).toBeNull();
    expect(by(null, "a".repeat(5_000))).toBeNull();
    expect(by(null, null)).toBeNull();
  });

  it("un token sin configurar no coincide con nada", () => {
    expect(
      resolveMcpAccess(
        { authorization: null, queryToken: READ },
        { full: both.full, read: null },
      ),
    ).toBeNull();
    expect(
      resolveMcpAccess(
        { authorization: `Bearer ${TOKEN}`, queryToken: null },
        { full: null, read: both.read },
      ),
    ).toBeNull();
  });
});

describe("parseMcpTokens", () => {
  it("marca dos tokens iguales", () => {
    expect(
      parseMcpTokens({ MCP_ACCESS_TOKEN: TOKEN, MCP_READ_TOKEN: TOKEN })
        .identical,
    ).toBe(true);
    expect(
      parseMcpTokens({
        MCP_ACCESS_TOKEN: TOKEN,
        MCP_READ_TOKEN: Buffer.alloc(32, 1).toString("base64url"),
      }).identical,
    ).toBe(false);
    expect(parseMcpTokens({ MCP_ACCESS_TOKEN: TOKEN }).identical).toBe(false);
  });
});
