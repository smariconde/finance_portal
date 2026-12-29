import "server-only";

import type { SourceBudgetStore } from "@/modules/ingestion/application/source-budget-store";
import { bearerMatches } from "@/modules/owner-mcp/domain/mcp-access-token";

/**
 * Lo que comparten las direcciones que reciben a una extensión del owner: la de
 * inmuebles (ADR 0089) y la de Ahorros (ADR 0094). Cada una trae su `Origin`, su
 * token y su tope; ninguna abre la otra.
 */
export type ExtensionGate = {
  /** El runtime sirve datos y tiene lo que esta dirección necesita. */
  readonly served: boolean;
  /** SHA-256 del token, o `null` si no hay uno válido. */
  readonly tokenDigest: Buffer | null;
  readonly origin: string;
  /** La «fuente» que cuenta sus pedidos y tiene su kill switch (ADR 0020). */
  readonly sourceId: string;
  readonly budget: Pick<SourceBudgetStore, "consume">;
  readonly clock: () => string;
};

export function plain(status: number, body: string, headers: HeadersInit = {}) {
  return new Response(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
      ...headers,
    },
  });
}

/** El cuerpo como texto, o `null` si pasa el tope: se corta sin leer el resto. */
export async function readBody(
  request: Request,
  maxBytes: number,
): Promise<string | null> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > maxBytes) return null;
  const reader = request.body?.getReader();
  if (reader === undefined) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(
    Buffer.concat(chunks),
  );
}

export type Denied = { readonly response: Response; readonly outcome: string };

/**
 * Las puertas de un pedido de una extensión —capturas, lecturas y
 * pedidos del barrido—, en este orden: un runtime que no sirve datos o sin
 * token (`404`, sin abrir una base), el `Origin` exacto de la
 * extensión (`403`), el token en tiempo constante (`401`), lo propio del
 * pedido (`beforeBudget`) y el tope diario con su kill switch (`429`, o `503`
 * con `X-Capture-State: disabled`). `null` es pasar.
 */
export async function admitExtension(
  request: Request,
  dependencies: ExtensionGate,
  options: {
    readonly beforeBudget?: () => Promise<Denied | null>;
    /**
     * Chrome no manda `Origin` en un `GET` del service worker de la extensión
     * (medido el 2026-12-02: el barrido recibió 403). Para esos pedidos un
     * `Origin` ausente pasa y uno ajeno no; el bearer sigue siendo obligatorio,
     * y una página no puede ponerlo ni sacar el `Origin` de su `fetch`.
     */
    readonly originMayBeAbsent?: boolean;
  } = {},
): Promise<Denied | null> {
  if (!dependencies.served || dependencies.tokenDigest === null)
    return { response: plain(404, "Not found."), outcome: "not_served" };

  const origin = request.headers.get("origin");
  if (
    origin !== dependencies.origin &&
    !(origin === null && options.originMayBeAbsent === true)
  )
    return { response: plain(403, "Forbidden."), outcome: "origin_rejected" };

  if (
    !bearerMatches(
      request.headers.get("authorization"),
      dependencies.tokenDigest,
    )
  )
    return {
      response: plain(401, "Unauthorized.", { "WWW-Authenticate": "Bearer" }),
      outcome: "unauthorized",
    };

  const own = (await options.beforeBudget?.()) ?? null;
  if (own !== null) return own;

  let verdict: Awaited<ReturnType<typeof dependencies.budget.consume>>;
  try {
    verdict = await dependencies.budget.consume(
      dependencies.sourceId,
      dependencies.clock(),
    );
  } catch (error) {
    // Sin poder contar no se escribe: el tope es parte del contrato (`TM-10`).
    console.error(
      "extension budget unreadable",
      dependencies.sourceId,
      error instanceof Error ? error.name : typeof error,
    );
    return {
      response: plain(503, "Capture unavailable."),
      outcome: "budget_unreadable",
    };
  }
  if (verdict.status === "daily_budget_exhausted") {
    const seconds = Math.max(
      1,
      Math.ceil(
        (Date.parse(verdict.resumesAt) - Date.parse(dependencies.clock())) /
          1000,
      ),
    );
    return {
      response: plain(429, "Daily capture budget exhausted.", {
        "Retry-After": String(seconds),
      }),
      outcome: verdict.status,
    };
  }
  if (verdict.status !== "allowed") {
    // El encabezado distingue el kill switch de una caída: la extensión deja
    // de barrer por el día en vez de reintentar (`listing-sweep-1.0.0`).
    return {
      response: plain(503, "Capture disabled.", {
        "X-Capture-State": "disabled",
      }),
      outcome: verdict.status,
    };
  }
  return null;
}
