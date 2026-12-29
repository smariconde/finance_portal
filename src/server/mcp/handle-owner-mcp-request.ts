import "server-only";

import {
  createMcpHandler,
  hostHeaderValidationResponse,
} from "@modelcontextprotocol/server";

import {
  servesOwnerMcp,
  type ConfigHealth,
} from "@/modules/configuration/domain/config-health";
import type { NotebookStore } from "@/modules/assistant-notebook/application/notebook-store";
import {
  decideMcpTransfer,
  type McpTransferDecision,
} from "@/modules/database-transfer/domain/mcp-transfer-budget";
import type { SourceBudgetStore } from "@/modules/ingestion/application/source-budget-store";
import type { DealSettingsStore } from "@/modules/real-estate/application/deal-settings-store";
import type { ThesisStore } from "@/modules/real-estate/application/thesis-store";
import type { AssistantOrders } from "@/modules/owner-mcp/application/wealth-orders";
import type { RefreshResult } from "@/modules/owner-mcp/application/wealth-records";
import type { SourceRegistryEntry } from "@/modules/ingestion/domain/source-registry-entry";
import type { EngineWriter } from "@/modules/owner-mcp/application/mcp-engine";
import {
  MCP_TOKEN_QUERY_PARAMETER,
  resolveMcpAccess,
  type McpAccess,
} from "@/modules/owner-mcp/domain/mcp-access-token";

import type { TransferAttribution } from "@/server/db/transfer-meter";

import {
  createOwnerMcpServer,
  type OwnerMcpReaders,
  type ToolCallLog,
} from "./owner-mcp-server";

/**
 * La «fuente» que cuenta las llamadas del MCP en el presupuesto diario
 * (ADR 0020): no sale a la red, pero un loop del asistente no puede agotar la
 * Function ni la transferencia de Neon (`TM-10`), y el owner la frena con
 * `pnpm ingestion:sources --source portal-mcp --disable`.
 */
export const PORTAL_MCP_SOURCE_ID = "portal-mcp";
/** Las escrituras del MCP (`F14-05`): su propia cuota y su kill switch. */
export const PORTAL_MCP_WRITE_SOURCE_ID = "portal-mcp-write";

/** Un pedido JSON-RPC del asistente es chico; nada justifica más. */
const MAX_REQUEST_BODY_BYTES = 64 * 1024;

export type OwnerMcpRequestDependencies = {
  readonly health: ConfigHealth;
  /**
   * SHA-256 de cada token, o `null` si no hay uno válido: `full` abre todo,
   * `read` sólo lee y es el único que entra por la URL (`F14-09`).
   */
  readonly tokenDigests: {
    readonly full: Buffer | null;
    readonly read: Buffer | null;
  };
  readonly allowedHostnames: readonly string[];
  readonly budget: Pick<SourceBudgetStore, "consume">;
  /** Construye las lecturas sólo después de las dos puertas. */
  readonly readers: (health: ConfigHealth) => OwnerMcpReaders;
  /** Dónde se anota (`F14-05`); sin él el MCP sólo lee. */
  readonly notebook?: (
    health: ConfigHealth,
  ) => Pick<NotebookStore, "append"> | null;
  /** Dónde se guarda un cambio aprobado (`F14-06`); sin él, no hay cambios. */
  readonly propertyChanges?: (health: ConfigHealth) => {
    readonly settings: Pick<DealSettingsStore, "append">;
    readonly theses: Pick<ThesisStore, "append">;
  } | null;
  /**
   * Pone al día las cuentas de IOL (`F16-10`): abre la red, con
   * los cupos y el interruptor de IOL. Sólo con el token completo.
   */
  readonly refreshAccounts?: (
    health: ConfigHealth,
  ) => (() => Promise<RefreshResult>) | null;
  /** Las órdenes que se validan en IOL (`F16-13`). Sólo con el token completo. */
  readonly orders?: (health: ConfigHealth) => AssistantOrders | null;
  readonly registry: readonly SourceRegistryEntry[];
  readonly requestId: string;
  readonly now: () => number;
  readonly clock: () => string;
  readonly log: (entry: ToolCallLog | RequestLog) => void;
  /** Reparte los bytes leídos de la base (`transfer-meter`), si se miden. */
  readonly databaseTransfer?: TransferAttribution;
  /**
   * Lo que el MCP ya bajó hoy de la base (`mcp-transfer-budget-1.0.0`,
   * `F15-05`); sin él no hay tope de bytes, sólo el de pedidos.
   */
  readonly transferToday?: () => Promise<number>;
};

export type RequestLog = {
  readonly requestId: string;
  readonly event: "mcp_request";
  readonly status: number;
  readonly outcome: string;
  /** El permiso con que entró, una vez pasada la puerta del token. */
  readonly access?: McpAccess;
  readonly durationMs: number;
};

function plain(status: number, body: string, headers: HeadersInit = {}) {
  return new Response(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
      ...headers,
    },
  });
}

/**
 * La ruta `/mcp` (ADR 0078, secciones 4 y 5), en este orden:
 *
 * 1. sólo `POST`;
 * 2. un runtime que no sirve datos o sin token responde `404`, sin abrir una
 *    base (`TM-01`) —la ruta no existe para él—;
 * 3. un header `Origin` es un navegador: `403` (CSRF, DNS rebinding);
 * 4. `Host` fuera de la lista: `403`;
 * 5. sin un token: `401`, comparado en tiempo constante. El completo sólo
 *    por header; el de lectura por header o por `?token=` (`F14-09`), y con
 *    él no se registran las herramientas que escriben;
 * 6. el tope de bytes del día (`mcp-transfer-budget-1.0.0`): `429` con
 *    `transfer_budget_exhausted`, y el resto del portal sigue sirviendo;
 * 7. el tope diario y el kill switch de `portal-mcp`;
 * 8. el SDK, sin estado: un servidor por pedido.
 *
 * Toda respuesta lleva el `X-Request-Id` y nunca un detalle interno.
 */
export async function handleOwnerMcpRequest(
  request: Request,
  dependencies: OwnerMcpRequestDependencies,
): Promise<Response> {
  const startedAt = dependencies.now();
  let access: McpAccess | null = null;
  const finish = (response: Response, outcome: string) => {
    dependencies.log({
      requestId: dependencies.requestId,
      event: "mcp_request",
      status: response.status,
      outcome,
      ...(access === null ? {} : { access }),
      durationMs: Math.max(0, Math.round(dependencies.now() - startedAt)),
    });
    response.headers.set("X-Request-Id", dependencies.requestId);
    return response;
  };

  if (request.method !== "POST") {
    return finish(
      plain(405, "Method not allowed.", { Allow: "POST" }),
      "method_not_allowed",
    );
  }

  if (
    !servesOwnerMcp(dependencies.health) ||
    (dependencies.tokenDigests.full === null &&
      dependencies.tokenDigests.read === null)
  ) {
    return finish(plain(404, "Not found."), "not_served");
  }

  if (request.headers.has("origin")) {
    return finish(plain(403, "Forbidden."), "origin_present");
  }

  const hostRejection = hostHeaderValidationResponse(request, [
    ...dependencies.allowedHostnames,
  ]);
  if (hostRejection !== undefined) {
    return finish(plain(403, "Forbidden."), "host_rejected");
  }

  access = resolveMcpAccess(
    {
      authorization: request.headers.get("authorization"),
      queryToken: new URL(request.url).searchParams.get(
        MCP_TOKEN_QUERY_PARAMETER,
      ),
    },
    dependencies.tokenDigests,
  );
  if (access === null) {
    return finish(
      plain(401, "Unauthorized.", { "WWW-Authenticate": "Bearer" }),
      "unauthorized",
    );
  }

  if (dependencies.transferToday !== undefined) {
    let transfer: McpTransferDecision;
    try {
      transfer = decideMcpTransfer(await dependencies.transferToday());
    } catch (error) {
      console.error(
        "mcp transfer unreadable",
        error instanceof Error ? error.name : typeof error,
      );
      return finish(plain(503, "MCP unavailable."), "transfer_unreadable");
    }
    if (!transfer.allowed) {
      const midnight = new Date(dependencies.clock());
      midnight.setUTCHours(24, 0, 0, 0);
      return finish(
        plain(429, "Daily MCP database transfer exhausted.", {
          "Retry-After": String(
            Math.max(
              1,
              Math.ceil(
                (midnight.getTime() - Date.parse(dependencies.clock())) / 1000,
              ),
            ),
          ),
        }),
        transfer.reason,
      );
    }
  }

  let verdict: Awaited<ReturnType<typeof dependencies.budget.consume>>;
  try {
    verdict = await dependencies.budget.consume(
      PORTAL_MCP_SOURCE_ID,
      dependencies.clock(),
    );
  } catch (error) {
    // Sin poder contar no se sirve: el tope es parte del contrato (`TM-10`).
    // Sólo el tipo: el mensaje puede traer host, puerto o SQL (`TM-02`).
    console.error(
      "mcp budget unreadable",
      error instanceof Error ? error.name : typeof error,
    );
    return finish(plain(503, "MCP unavailable."), "budget_unreadable");
  }
  if (verdict.status === "daily_budget_exhausted") {
    return finish(
      plain(429, "Daily MCP budget exhausted.", {
        "Retry-After": String(
          Math.max(
            1,
            Math.ceil(
              (Date.parse(verdict.resumesAt) -
                Date.parse(dependencies.clock())) /
                1000,
            ),
          ),
        ),
      }),
      verdict.status,
    );
  }
  if (verdict.status !== "allowed") {
    return finish(plain(503, "MCP disabled."), verdict.status);
  }

  const readers = dependencies.readers(dependencies.health);
  // Con el token de lectura no se construye nada que escriba.
  const notebook =
    access === "full"
      ? (dependencies.notebook?.(dependencies.health) ?? null)
      : null;
  const changes =
    access === "full"
      ? (dependencies.propertyChanges?.(dependencies.health) ?? null)
      : null;
  const servedAccess: McpAccess = access;
  const writer: EngineWriter | null =
    notebook === null
      ? null
      : {
          admit: async () => {
            const write = await dependencies.budget.consume(
              PORTAL_MCP_WRITE_SOURCE_ID,
              dependencies.clock(),
            );
            return write.status === "allowed"
              ? "allowed"
              : write.status === "daily_budget_exhausted"
                ? "exhausted"
                : "disabled";
          },
          appendNote: notebook.append,
          changes:
            changes === null
              ? null
              : {
                  appendSettings: changes.settings.append,
                  appendThesis: changes.theses.append,
                },
        };
  const handler = createMcpHandler(
    () =>
      createOwnerMcpServer({
        access: servedAccess,
        readers,
        writer,
        refreshAccounts:
          servedAccess === "full"
            ? (dependencies.refreshAccounts?.(dependencies.health) ?? null)
            : null,
        orders:
          servedAccess === "full"
            ? (dependencies.orders?.(dependencies.health) ?? null)
            : null,
        registry: dependencies.registry,
        requestId: dependencies.requestId,
        now: dependencies.now,
        log: dependencies.log,
        databaseTransfer: dependencies.databaseTransfer,
      }),
    {
      legacy: "stateless",
      maxRequestBodySize: MAX_REQUEST_BODY_BYTES,
      onerror: (error) => console.error("mcp transport error", error.name),
    },
  );

  try {
    const response = await handler.fetch(request);
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", "no-store");
    return finish(
      new Response(response.body, { status: response.status, headers }),
      "served",
    );
  } finally {
    await handler.close();
  }
}
