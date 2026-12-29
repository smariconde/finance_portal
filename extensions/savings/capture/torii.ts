import {
  SAVINGS_HISTORY_VERSION,
  savingsHistoryResponseSchema,
  type SavingsHistoryOutcome,
  type SavingsHistoryRequest,
} from "../../../src/modules/savings/domain/savings-history";
import {
  savingsResponseSchema,
  type SavingsOutcome,
  type SavingsReadingRequest,
} from "../../../src/modules/savings/domain/savings-reading";

/** Lo que se manda: la cartera, o una parte de la historia. */
export type ToriiRequest = SavingsReadingRequest | SavingsHistoryRequest;

/**
 * Los únicos lugares a los que la extensión puede mandar una lectura: el portal en
 * Production y el servidor local. El popup sólo acepta uno de estos orígenes.
 */
export const TORII_ORIGINS = [
  "https://finance-portal-flame.vercel.app/*",
  "http://127.0.0.1/*",
  "http://localhost/*",
] as const;
export const SAVINGS_ENDPOINT_PATH = "/api/ahorros/lectura";

export type ToriiSettings = {
  readonly endpointBase: string;
  readonly token: string;
  /** Vacío fuera de Vercel. */
  readonly vercelBypass: string;
};

/** Un origen declarado, sin ruta, consulta ni credenciales. */
export function isToriiBase(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  if (url.href !== `${url.origin}/` || value.includes("@")) return false;
  return TORII_ORIGINS.some((pattern) => {
    const declared = new URL(pattern.slice(0, -2));
    return (
      url.protocol === declared.protocol &&
      url.hostname === declared.hostname &&
      (declared.protocol !== "https:" || url.port === "")
    );
  });
}

export function isConfigured(
  settings: ToriiSettings | null,
): settings is ToriiSettings {
  return (
    settings !== null &&
    settings.token !== "" &&
    isToriiBase(settings.endpointBase)
  );
}

export type SendFailure =
  | "unauthorized"
  | "not_served"
  | "budget_exhausted"
  | "disabled"
  | "server_unavailable"
  | "network_error"
  | "response_invalid"
  /** No se reintentan: volver a mandar lo mismo daría lo mismo. */
  | "reading_rejected"
  | "mass_change"
  | "other_account";

export const FINAL_FAILURES: ReadonlySet<SendFailure> = new Set([
  "reading_rejected",
  "mass_change",
  "other_account",
]);

export type SendResult =
  | {
      readonly kind: "sent";
      readonly outcome: SavingsOutcome | SavingsHistoryOutcome;
    }
  | { readonly kind: "failed"; readonly failure: SendFailure };

const failed = (failure: SendFailure): SendResult => ({
  kind: "failed",
  failure,
});

/** Nunca lanza: todo termina en un resultado con nombre. */
export async function sendReading(
  fetchFn: typeof fetch,
  settings: ToriiSettings,
  request: ToriiRequest,
): Promise<SendResult> {
  let response: Response;
  try {
    response = await fetchFn(
      new URL(SAVINGS_ENDPOINT_PATH, settings.endpointBase).toString(),
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${settings.token}`,
          "Content-Type": "application/json",
          ...(settings.vercelBypass === ""
            ? {}
            : { "x-vercel-protection-bypass": settings.vercelBypass }),
        },
        body: JSON.stringify(request),
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
      },
    );
  } catch {
    return failed("network_error");
  }
  const { status } = response;
  if (status === 401 || status === 403) return failed("unauthorized");
  if (status === 404) return failed("not_served");
  if (status === 409) return failed("other_account");
  if (status === 422) return failed("mass_change");
  if (status === 429) return failed("budget_exhausted");
  if (status === 503 && response.headers.get("x-capture-state") === "disabled")
    return failed("disabled");
  if (status >= 500) return failed("server_unavailable");
  if ([400, 413, 415].includes(status)) return failed("reading_rejected");
  if (status !== 200) return failed("response_invalid");
  try {
    const answer: unknown = await response.json();
    const body =
      request.contract === SAVINGS_HISTORY_VERSION
        ? savingsHistoryResponseSchema.parse(answer)
        : savingsResponseSchema.parse(answer);
    return { kind: "sent", outcome: body.outcome };
  } catch {
    return failed("response_invalid");
  }
}
