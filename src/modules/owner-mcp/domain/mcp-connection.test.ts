import { describe, expect, it } from "vitest";

import { getConfigHealth } from "@/modules/configuration/domain/config-health";

import { mcpClientSnippets, mcpConnection } from "./mcp-connection";

const FULL = Buffer.alloc(32, 4).toString("base64url");
const READ = Buffer.alloc(32, 2).toString("base64url");
const BYPASS = "sentinel-vercel-bypass-value";

const PRODUCTION = {
  APP_MODE: "personal",
  APP_RUNTIME_ACCESS: "protected",
  DATABASE_URL: "postgres://pooled",
  VERCEL: "1",
  VERCEL_ENV: "production",
  VERCEL_PROJECT_PRODUCTION_URL: "portal.example.vercel.app",
  VERCEL_AUTOMATION_BYPASS_SECRET: BYPASS,
  MCP_ACCESS_TOKEN: FULL,
  MCP_READ_TOKEN: READ,
};

const LOCAL = {
  APP_MODE: "personal",
  APP_RUNTIME_ACCESS: "local",
  DATABASE_URL: "postgres://pooled",
  MCP_ACCESS_TOKEN: FULL,
};

const connectionOf = (
  environment: Record<string, string>,
  host: string | null = "evil.example",
) => mcpConnection(environment, getConfigHealth(environment), host);

describe("mcpConnection (`F14-09`)", () => {
  it("en Vercel usa el dominio de producción, nunca el Host del pedido", () => {
    const connection = connectionOf(PRODUCTION);

    expect(connection.endpoint).toBe("https://portal.example.vercel.app/mcp");
    expect(connection.behindVercel).toBe(true);
    expect(connection.tokens).toEqual([
      { access: "full", variable: "MCP_ACCESS_TOKEN", status: "ready" },
      { access: "read", variable: "MCP_READ_TOKEN", status: "ready" },
    ]);
  });

  it("fuera de Vercel sólo cree un Host local", () => {
    expect(connectionOf(LOCAL, "127.0.0.1:3120").endpoint).toBe(
      "http://127.0.0.1:3120/mcp",
    );
    expect(connectionOf(LOCAL, "localhost:3000").endpoint).toBe(
      "http://localhost:3000/mcp",
    );
    expect(connectionOf(LOCAL, "evil.example").endpoint).toBeNull();
    expect(connectionOf(LOCAL, null).endpoint).toBeNull();
  });

  it("cada token dice su estado; trabado o en Preview, ninguno abre", () => {
    expect(
      connectionOf(LOCAL, "127.0.0.1:3120").tokens.map((row) => row.status),
    ).toEqual(["ready", "disabled"]);
    expect(
      connectionOf({ ...LOCAL, MCP_READ_TOKEN: FULL }).tokens.map(
        (row) => row.status,
      ),
    ).toEqual(["ready", "degraded"]);
    expect(
      connectionOf({ ...LOCAL, MCP_READ_TOKEN: "corto" }).tokens.map(
        (row) => row.status,
      ),
    ).toEqual(["ready", "degraded"]);
    expect(
      connectionOf({ MCP_ACCESS_TOKEN: FULL, MCP_READ_TOKEN: READ }).tokens.map(
        (row) => row.status,
      ),
    ).toEqual(["disabled", "disabled"]);
    expect(
      connectionOf({ ...PRODUCTION, VERCEL_ENV: "preview" }).tokens.map(
        (row) => row.status,
      ),
    ).toEqual(["disabled", "disabled"]);
  });
});

describe("mcpClientSnippets", () => {
  it("ningún ejemplo trae un token ni el bypass, sólo huecos", () => {
    const connection = connectionOf(PRODUCTION);
    const text = JSON.stringify({
      connection,
      snippets: mcpClientSnippets(connection),
    });

    for (const secret of [FULL, READ, BYPASS]) {
      expect(text).not.toContain(secret);
    }
  });

  it("el completo sólo viaja por header; la URL de ChatGPT lleva el de lectura", () => {
    const snippets = mcpClientSnippets(connectionOf(PRODUCTION));
    const byId = Object.fromEntries(snippets.map((s) => [s.id, s]));

    expect(snippets.map((s) => [s.id, s.access])).toEqual([
      ["claude-code", "full"],
      ["xai", "read"],
      ["openai", "read"],
      ["chatgpt", "read"],
    ]);
    expect(byId["claude-code"]?.code).toContain(
      '--header "Authorization: Bearer $MCP_ACCESS_TOKEN"',
    );
    expect(byId["claude-code"]?.code).toContain("x-vercel-protection-bypass");
    expect(byId.chatgpt?.code).toBe(
      "https://portal.example.vercel.app/mcp?x-vercel-protection-bypass=<bypass de ChatGPT>&token=<MCP_READ_TOKEN>",
    );
    for (const id of ["xai", "openai", "chatgpt"]) {
      expect(byId[id]?.code).not.toContain("MCP_ACCESS_TOKEN");
    }
    expect(byId.xai?.code).toContain("extra_headers=");
    expect(JSON.parse(byId.openai?.code ?? "{}")).toMatchObject({
      type: "mcp",
      server_url: "https://portal.example.vercel.app/mcp",
    });
  });

  it("en local no pide bypass, y sin URL no hay ejemplos", () => {
    const local = mcpClientSnippets(connectionOf(LOCAL, "127.0.0.1:3120"));
    expect(local.every((s) => !s.code.includes("x-vercel"))).toBe(true);
    expect(mcpClientSnippets(connectionOf(LOCAL, null))).toEqual([]);
  });
});
