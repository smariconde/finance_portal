import "server-only";

import { REAL_ESTATE_PORTAL_IDS } from "@/modules/real-estate/domain/listing-capture";
import type { SweepDirectives } from "@/modules/real-estate/domain/sweep-directives";
import type { RealEstatePortal } from "@/modules/real-estate/domain/listing-capture";
import { plain } from "@/server/extension/extension-gate";

import {
  admitExtensionRequest,
  type ExtensionGateDependencies,
} from "./handle-listing-capture-request";

export type SweepDirectivesRequestDependencies = ExtensionGateDependencies & {
  /** Se construye sólo después de las puertas: un rechazo no abre la base. */
  readonly directives: (source: RealEstatePortal) => Promise<SweepDirectives>;
  readonly requestId: string;
  readonly log: (entry: SweepDirectivesLog) => void;
};

export type SweepDirectivesLog = {
  readonly requestId: string;
  readonly event: "sweep_directives_request";
  readonly status: number;
  readonly outcome: string;
  readonly visits?: number;
};

/**
 * `GET /api/inmuebles/barrido?source=<portal>` (`F13-16`): las fichas que el
 * portal le pide al barrido de hoy (`listing-sweep-directives-1.0.0`). Las
 * mismas puertas que la captura —modo, `Origin` de la extensión, token y el
 * tope diario de `inmuebles-captura`, que cuenta este pedido como uno más—;
 * sólo lee. La respuesta trae URLs canónicas de avisos ya guardados, nunca
 * contacto ni precios.
 */
export async function handleSweepDirectivesRequest(
  request: Request,
  dependencies: SweepDirectivesRequestDependencies,
): Promise<Response> {
  const finish = (response: Response, outcome: string, visits?: number) => {
    dependencies.log({
      requestId: dependencies.requestId,
      event: "sweep_directives_request",
      status: response.status,
      outcome,
      ...(visits === undefined ? {} : { visits }),
    });
    response.headers.set("X-Request-Id", dependencies.requestId);
    return response;
  };

  if (request.method !== "GET")
    return finish(
      plain(405, "Method not allowed.", { Allow: "GET" }),
      "method_not_allowed",
    );

  let source: RealEstatePortal | null = null;
  const denied = await admitExtensionRequest(request, dependencies, {
    originMayBeAbsent: true,
    beforeBudget: async () => {
      const url = new URL(request.url);
      const keys = [...url.searchParams.keys()];
      const value = url.searchParams.get("source");
      if (
        keys.length !== 1 ||
        value === null ||
        !(REAL_ESTATE_PORTAL_IDS as readonly string[]).includes(value)
      )
        return {
          response: plain(400, "Unknown source."),
          outcome: "source_invalid",
        };
      source = value as RealEstatePortal;
      return null;
    },
  });
  if (denied !== null) return finish(denied.response, denied.outcome);

  let body: SweepDirectives;
  try {
    body = await dependencies.directives(source!);
  } catch (error) {
    // Sólo el tipo: el mensaje puede traer host, puerto o SQL (`TM-02`).
    console.error(
      "sweep directives failed",
      error instanceof Error ? error.name : typeof error,
    );
    return finish(plain(503, "Directives unavailable."), "read_failed");
  }
  return finish(
    new Response(JSON.stringify(body), {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "application/json; charset=utf-8",
      },
    }),
    "served",
    body.visits.length,
  );
}
