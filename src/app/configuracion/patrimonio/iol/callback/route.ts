import "server-only";

import { randomUUID } from "node:crypto";

import { cookies } from "next/headers";

import { servesWealthAccounts } from "@/modules/configuration/domain/config-health";
import { completeIolAuthorization } from "@/modules/wealth/application/iol-connection-service";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { safeErrorSummary } from "@/server/trading/safe-error";
import {
  getIolConnectionDependencies,
  iolCallbackUrl,
} from "@/server/wealth/iol-connection";

import { IOL_STATE_COOKIE, IOL_STATE_COOKIE_OPTIONS } from "../../iol-cookie";

/**
 * Vuelta de IOL con el código de autorización (ADR 0093, enmienda del
 * 2026-12-25). Redirige a los titulares con un resultado de un conjunto cerrado;
 * nunca devuelve ni loguea el código, el `state` ni un token.
 */
export async function GET(request: Request): Promise<Response> {
  const reference = randomUUID();
  const jar = await cookies();
  const cookieState = jar.get(IOL_STATE_COOKIE)?.value ?? null;
  // El `state` sirve una sola vez, salga como salga.
  jar.set(IOL_STATE_COOKIE, "", { ...IOL_STATE_COOKIE_OPTIONS, maxAge: 0 });

  const back = (outcome: string) =>
    new Response(null, {
      status: 303,
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
        "X-Request-Id": reference,
        // Relativa: no repite un host que venga en el pedido.
        Location: `/configuracion/patrimonio?${new URLSearchParams(
          outcome === "connected"
            ? { iol: outcome }
            : { iol: outcome, ref: reference },
        ).toString()}`,
      },
    });

  const health = await getRequestConfigHealth();
  const callbackUrl = iolCallbackUrl(request.headers.get("host"));
  if (!servesWealthAccounts(health) || callbackUrl === null) {
    return back("unavailable");
  }

  const query = new URL(request.url).searchParams;
  try {
    const outcome = await completeIolAuthorization(
      getIolConnectionDependencies(),
      {
        code: query.get("code"),
        error: query.get("error"),
        state: query.get("state"),
        cookieState,
        callbackUrl,
      },
    );
    console.info("iol callback", reference, outcome);
    return back(outcome);
  } catch (error) {
    console.error("iol callback failed", reference, safeErrorSummary(error));
    return back("error");
  }
}
