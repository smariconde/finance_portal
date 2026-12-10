import type {
  ConfigHealth,
  ConfigStatus,
} from "@/modules/configuration/domain/config-health";

import {
  MCP_ACCESS_TOKEN_VARIABLE,
  MCP_READ_TOKEN_VARIABLE,
  MCP_TOKEN_QUERY_PARAMETER,
  parseMcpTokens,
  type McpAccess,
} from "./mcp-access-token";

/**
 * Cómo se conecta un agente a `/mcp` (`mcp-connection-1.0.0`, `F14-09`): lo
 * que muestra la tarjeta «Conectar un agente» de `/configuracion`. Sólo
 * nombres y huecos: ningún valor de un token ni del bypass sale de acá.
 */
export const MCP_CONNECTION_VERSION = "mcp-connection-1.0.0";

type Environment = Readonly<Record<string, string | undefined>>;

export type McpTokenRow = {
  readonly access: McpAccess;
  readonly variable: string;
  readonly status: ConfigStatus;
};

export type McpConnection = {
  /** La URL de `/mcp`, o `null` si esta instancia no puede decirla. */
  readonly endpoint: string | null;
  /** En Vercel la protección pide un bypass por cliente. */
  readonly behindVercel: boolean;
  readonly tokens: readonly McpTokenRow[];
};

const HOSTNAME = /^[a-z0-9.-]{1,253}$/u;
const LOCAL_HOST = /^(localhost|127\.0\.0\.1)(:\d{1,5})?$/u;

/**
 * La conexión de esta instancia. En Vercel la URL es la del dominio de
 * producción que el propio deployment declara; fuera, sólo un `Host` local
 * —el del pedido no se cree en otro caso—. Cada token dice su estado: un
 * runtime trabado o Preview no abren ninguno.
 */
export function mcpConnection(
  environment: Environment,
  health: ConfigHealth,
  requestHost: string | null,
): McpConnection {
  const behindVercel = environment.VERCEL === "1";
  const production =
    environment.VERCEL_PROJECT_PRODUCTION_URL?.trim().toLowerCase() ?? "";
  const host = requestHost?.trim().toLowerCase() ?? "";
  const endpoint = behindVercel
    ? HOSTNAME.test(production)
      ? `https://${production}/mcp`
      : null
    : LOCAL_HOST.test(host)
      ? `http://${host}/mcp`
      : null;

  const open =
    health.mode === "personal" && environment.VERCEL_ENV !== "preview";
  const tokens = parseMcpTokens(environment);
  const statusOf = (
    resolution: (typeof tokens)["full"],
    clash: boolean,
  ): ConfigStatus => {
    if (!open) return "disabled";
    if (!resolution.ok) {
      return resolution.problem === "missing" ? "disabled" : "degraded";
    }
    return clash ? "degraded" : "ready";
  };

  return {
    endpoint,
    behindVercel,
    tokens: [
      {
        access: "full",
        variable: MCP_ACCESS_TOKEN_VARIABLE,
        status: statusOf(tokens.full, false),
      },
      {
        access: "read",
        variable: MCP_READ_TOKEN_VARIABLE,
        status: statusOf(tokens.read, tokens.identical),
      },
    ],
  };
}

export type McpClientSnippet = {
  readonly id: "claude-code" | "xai" | "openai" | "chatgpt";
  readonly label: string;
  /** El token que usa: el completo sólo viaja por header. */
  readonly access: McpAccess;
  readonly language: "shell" | "python" | "json" | "text";
  /** Pasos cortos antes del código, si el cliente es una app. */
  readonly steps: readonly string[];
  readonly code: string;
};

/**
 * Los ejemplos para copiar, con huecos `<…>` donde van los secretos. Los
 * nombres de los parámetros de xAI son los de `xai-sdk` 1.21.0
 * (`mcp(server_url, server_label, extra_headers)`).
 */
export function mcpClientSnippets(
  connection: Pick<McpConnection, "endpoint" | "behindVercel">,
): readonly McpClientSnippet[] {
  if (connection.endpoint === null) return [];
  const url = connection.endpoint;
  const vercel = connection.behindVercel;

  const claudeCode = [
    'read -rsp "Token MCP: " MCP_ACCESS_TOKEN; echo',
    ...(vercel ? ['read -rsp "Bypass Vercel: " MCP_VERCEL_BYPASS; echo'] : []),
    `claude mcp add --scope user --transport http portal ${url} \\`,
    vercel
      ? '  --header "Authorization: Bearer $MCP_ACCESS_TOKEN" \\'
      : '  --header "Authorization: Bearer $MCP_ACCESS_TOKEN"',
    ...(vercel
      ? ['  --header "x-vercel-protection-bypass: $MCP_VERCEL_BYPASS"']
      : []),
    vercel
      ? "unset MCP_ACCESS_TOKEN MCP_VERCEL_BYPASS"
      : "unset MCP_ACCESS_TOKEN",
  ].join("\n");

  const xai = [
    "import os",
    "from xai_sdk.tools import mcp",
    "",
    "portal = mcp(",
    `    server_url="${url}",`,
    '    server_label="portal",',
    "    extra_headers={",
    `        "Authorization": f"Bearer {os.environ['${MCP_READ_TOKEN_VARIABLE}']}",`,
    ...(vercel
      ? [
          '        "x-vercel-protection-bypass": os.environ["PORTAL_VERCEL_BYPASS"],',
        ]
      : []),
    "    },",
    ")",
  ].join("\n");

  const openai = JSON.stringify(
    {
      type: "mcp",
      server_label: "portal",
      server_url: url,
      headers: {
        Authorization: `Bearer <${MCP_READ_TOKEN_VARIABLE}>`,
        ...(vercel
          ? { "x-vercel-protection-bypass": "<bypass de este cliente>" }
          : {}),
      },
      require_approval: "never",
    },
    null,
    2,
  );

  const chatgptUrl = vercel
    ? `${url}?x-vercel-protection-bypass=<bypass de ChatGPT>&${MCP_TOKEN_QUERY_PARAMETER}=<${MCP_READ_TOKEN_VARIABLE}>`
    : `${url}?${MCP_TOKEN_QUERY_PARAMETER}=<${MCP_READ_TOKEN_VARIABLE}>`;

  return [
    {
      id: "claude-code",
      label: "Claude Code",
      access: "full",
      language: "shell",
      steps: [],
      code: claudeCode,
    },
    {
      id: "xai",
      label: "Bot con la API de xAI",
      access: "read",
      language: "python",
      steps: [],
      code: xai,
    },
    {
      id: "openai",
      label: "API de OpenAI u otro cliente con headers",
      access: "read",
      language: "json",
      steps: [],
      code: openai,
    },
    {
      id: "chatgpt",
      label: "ChatGPT",
      access: "read",
      language: "text",
      steps: [
        "Modo desarrollador → «Add custom MCP server».",
        "Authentication: «No authentication».",
        "URL: la de abajo, con cada hueco <…> completo.",
      ],
      code: chatgptUrl,
    },
  ];
}
