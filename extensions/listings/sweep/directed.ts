import type { RealEstatePortal } from "../../../src/modules/real-estate/domain/listing-capture";
import { sweepDirectivesSchema } from "../../../src/modules/real-estate/domain/sweep-directives-contract";
import {
  DIRECTIVES_ENDPOINT_PATH,
  isDeclaredEndpointBase,
} from "../capture/endpoint-origins";
import type { CaptureSettings, Fetch } from "../capture/queue";

export type DirectedResult =
  | { readonly kind: "served"; readonly urls: readonly string[] }
  | { readonly kind: "unavailable"; readonly reason: string };

/**
 * Pide al portal las fichas del día (`listing-sweep-directives-1.0.0`). Nunca
 * lanza: sin portal configurado, o si no responde, el barrido sigue con lo
 * suyo y el motivo queda nombrado.
 */
export async function fetchDirectedVisits(
  fetchFn: Fetch,
  settings: CaptureSettings | null,
  source: RealEstatePortal,
): Promise<DirectedResult> {
  if (
    settings === null ||
    settings.captureToken === "" ||
    !isDeclaredEndpointBase(settings.endpointBase)
  )
    return { kind: "unavailable", reason: "not_configured" };

  const url = new URL(DIRECTIVES_ENDPOINT_PATH, settings.endpointBase);
  url.searchParams.set("source", source);
  const headers: Record<string, string> = {
    Authorization: `Bearer ${settings.captureToken}`,
  };
  if (settings.vercelBypass !== "")
    headers["x-vercel-protection-bypass"] = settings.vercelBypass;

  let response: Response;
  try {
    response = await fetchFn(url.toString(), {
      method: "GET",
      headers,
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
    });
  } catch {
    return { kind: "unavailable", reason: "network_error" };
  }
  if (response.status !== 200)
    return { kind: "unavailable", reason: `status_${response.status}` };
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return { kind: "unavailable", reason: "response_invalid" };
  }
  const parsed = sweepDirectivesSchema.safeParse(body);
  if (!parsed.success || parsed.data.source !== source)
    return { kind: "unavailable", reason: "response_invalid" };
  return { kind: "served", urls: parsed.data.visits.map((visit) => visit.url) };
}
