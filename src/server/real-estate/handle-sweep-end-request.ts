import "server-only";

import type { LocatedEvaluationStatus } from "@/modules/real-estate/application/located-evaluation";
import { plain } from "@/server/extension/extension-gate";

import {
  admitExtensionRequest,
  type ExtensionGateDependencies,
} from "./handle-listing-capture-request";

export type SweepEndRequestDependencies = ExtensionGateDependencies & {
  /** Se llama sólo después de las puertas: un rechazo no abre la base. */
  readonly requestEvaluation: () => Promise<LocatedEvaluationStatus>;
  readonly requestId: string;
  readonly log: (entry: SweepEndLog) => void;
};

export type SweepEndLog = {
  readonly requestId: string;
  readonly event: "sweep_end_request";
  readonly status: number;
  readonly outcome: string;
};

/**
 * Si el cuerpo trae algún byte. En Vercel un `POST` sin cuerpo llega con un
 * `request.body` vacío pero no nulo (medido el 2026-12-19: cada aviso de la
 * extensión volvía `400`), así que se lee: a lo sumo el primer trozo.
 */
async function carriesBytes(
  body: ReadableStream<Uint8Array> | null,
): Promise<boolean> {
  if (body === null) return false;
  const reader = body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return false;
      if (value !== undefined && value.byteLength > 0) return true;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

/**
 * `POST /api/inmuebles/evaluacion` (`F15-04`, ADR 0092): la extensión avisa que
 * terminó su barrido y vació su cola, y el servidor encola la corrida de
 * evaluación sin esperar los 15 minutos sin avistajes; al publicarse, la
 * corrida manda las alertas. Las mismas puertas que la captura; sin cuerpo ni
 * query. Responde el estado de la evaluación, nunca un dato.
 */
export async function handleSweepEndRequest(
  request: Request,
  dependencies: SweepEndRequestDependencies,
): Promise<Response> {
  const finish = (response: Response, outcome: string) => {
    dependencies.log({
      requestId: dependencies.requestId,
      event: "sweep_end_request",
      status: response.status,
      outcome,
    });
    response.headers.set("X-Request-Id", dependencies.requestId);
    return response;
  };

  if (request.method !== "POST")
    return finish(
      plain(405, "Method not allowed.", { Allow: "POST" }),
      "method_not_allowed",
    );

  const denied = await admitExtensionRequest(request, dependencies, {
    beforeBudget: async () => {
      const url = new URL(request.url);
      const length = request.headers.get("content-length");
      if (
        url.search !== "" ||
        (length !== null && length !== "0") ||
        (await carriesBytes(request.body))
      )
        return {
          response: plain(400, "No body or query expected."),
          outcome: "request_invalid",
        };
      return null;
    },
  });
  if (denied !== null) return finish(denied.response, denied.outcome);

  let status: LocatedEvaluationStatus;
  try {
    status = await dependencies.requestEvaluation();
  } catch (error) {
    console.error(
      "sweep end evaluation failed",
      error instanceof Error ? error.name : typeof error,
    );
    return finish(plain(503, "Evaluation unavailable."), "evaluation_failed");
  }
  return finish(
    new Response(JSON.stringify({ state: status.state }), {
      status: 202,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "application/json; charset=utf-8",
      },
    }),
    status.state,
  );
}
