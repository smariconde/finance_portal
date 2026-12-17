import {
  EVALUATION_ENDPOINT_PATH,
  isDeclaredEndpointBase,
} from "./endpoint-origins";
import type { CaptureSettings, Fetch } from "./queue";

export type SweepEndResult =
  | { readonly kind: "accepted" }
  | { readonly kind: "failed"; readonly reason: string };

/**
 * Avisa al portal que el barrido terminó y la cola quedó vacía (`F15-04`, ADR
 * 0092): el portal evalúa el mercado sin esperar los 15 minutos quietos y, si
 * hay novedades, manda un mensaje al owner. Sin cuerpo; nunca lanza. Un fallo
 * deja el aviso pendiente para el próximo vaciado.
 */
export async function notifySweepEnd(
  fetchFn: Fetch,
  settings: CaptureSettings | null,
): Promise<SweepEndResult> {
  if (
    settings === null ||
    settings.captureToken === "" ||
    !isDeclaredEndpointBase(settings.endpointBase)
  )
    return { kind: "failed", reason: "not_configured" };

  const headers: Record<string, string> = {
    Authorization: `Bearer ${settings.captureToken}`,
  };
  if (settings.vercelBypass !== "")
    headers["x-vercel-protection-bypass"] = settings.vercelBypass;

  let response: Response;
  try {
    response = await fetchFn(
      new URL(EVALUATION_ENDPOINT_PATH, settings.endpointBase).toString(),
      {
        method: "POST",
        headers,
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
      },
    );
  } catch {
    return { kind: "failed", reason: "network_error" };
  }
  return response.status === 202
    ? { kind: "accepted" }
    : { kind: "failed", reason: `status_${response.status}` };
}
