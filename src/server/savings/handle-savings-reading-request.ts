import "server-only";

import { z } from "zod";

import {
  servesSavingsReading,
  type ConfigHealth,
} from "@/modules/configuration/domain/config-health";
import type { SavingsStore } from "@/modules/savings/application/savings-store";
import {
  SAVINGS_HISTORY_VERSION,
  savingsHistoryRequestSchema,
  type SavingsHistoryOutcome,
  type SavingsHistoryResponse,
} from "@/modules/savings/domain/savings-history";
import {
  SAVINGS_EXTENSION_ORIGIN,
  SAVINGS_READING_VERSION,
  savingsReadingRequestSchema,
  type SavingsOutcome,
  type SavingsResponse,
} from "@/modules/savings/domain/savings-reading";
import { savingsDaysOf } from "@/modules/savings/domain/savings-returns";
import { buenosAiresDay } from "@/modules/wealth/domain/wealth-freshness";
import {
  admitExtension,
  plain,
  readBody,
  type ExtensionGate,
} from "@/server/extension/extension-gate";

/** Cuenta cada lectura que llega y es su interruptor (ADR 0020 y 0094). */
export const SAVINGS_SOURCE_ID = "balanz-ahorros";

/** Quinientas tenencias, o más de diez años de cierres, entran con holgura. */
const MAX_REQUEST_BODY_BYTES = 512 * 1024;
/** Lo que se tolera de un reloj adelantado en la computadora del owner. */
const CLOCK_SKEW_MS = 5 * 60_000;

export type SavingsReadingDependencies = Pick<
  ExtensionGate,
  "tokenDigest" | "budget" | "clock"
> & {
  readonly health: ConfigHealth;
  /** El HMAC de la cuenta. Se llama sólo después de las puertas. */
  readonly accountKeyOf: (account: string) => string;
  readonly store: () => SavingsStore;
  readonly requestId: string;
  readonly log: (entry: SavingsReadingLog) => void;
};

export type SavingsReadingLog = {
  readonly requestId: string;
  readonly event: "savings_reading_request";
  readonly status: number;
  readonly outcome: string;
};

/** Una cuenta distinta es un conflicto con lo guardado; lo demás se aceptó. */
const STATUS: Readonly<Record<SavingsOutcome | SavingsHistoryOutcome, number>> =
  {
    recorded: 200,
    unchanged: 200,
    older: 200,
    mass_change: 422,
    other_account: 409,
  };

const requestSchema = z.discriminatedUnion("contract", [
  savingsReadingRequestSchema,
  savingsHistoryRequestSchema,
]);

/** Lo leído es de hasta el día de la captura, en Buenos Aires. */
function datesFit({
  contract,
  reading,
}: z.infer<typeof requestSchema>): boolean {
  const on = buenosAiresDay(reading.capturedAt);
  if (contract === SAVINGS_READING_VERSION) return reading.on === on;
  return reading.part === "movements"
    ? reading.to <= on
    : reading.days.at(-1)!.on <= on;
}

/**
 * `POST /api/ahorros/lectura` (ADR 0094, Decisión 8): la cartera de Balanz que leyó la
 * extensión, o una parte de su historia (`F17-03`). Pasa por las puertas de toda extensión del owner y por un contrato
 * cerrado; lo que no encaja se rechaza entero y lo guardado queda. El registro dice
 * el resultado, nunca un monto ni la cuenta (`TM-16`).
 */
export async function handleSavingsReadingRequest(
  request: Request,
  dependencies: SavingsReadingDependencies,
): Promise<Response> {
  const finish = (response: Response, outcome: string) => {
    dependencies.log({
      requestId: dependencies.requestId,
      event: "savings_reading_request",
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

  let text: string | null = null;
  const denied = await admitExtension(
    request,
    {
      served: servesSavingsReading(dependencies.health),
      tokenDigest: dependencies.tokenDigest,
      origin: SAVINGS_EXTENSION_ORIGIN,
      sourceId: SAVINGS_SOURCE_ID,
      budget: dependencies.budget,
      clock: dependencies.clock,
    },
    {
      beforeBudget: async () => {
        const contentType = request.headers.get("content-type") ?? "";
        if (!/^application\/json(\s*;|$)/iu.test(contentType))
          return {
            response: plain(415, "Unsupported media type."),
            outcome: "media_type",
          };
        text = await readBody(request, MAX_REQUEST_BODY_BYTES);
        return text === null
          ? {
              response: plain(413, "Payload too large."),
              outcome: "too_large",
            }
          : null;
      },
    },
  );
  if (denied !== null) return finish(denied.response, denied.outcome);

  let json: unknown;
  try {
    json = JSON.parse(text ?? "");
  } catch {
    return finish(plain(400, "Body is not JSON."), "not_json");
  }
  const parsed = requestSchema.safeParse(json);
  if (!parsed.success)
    return finish(
      plain(400, "Request does not match the reading contract."),
      "request_invalid",
    );

  const { account, contract, reading } = parsed.data;
  const recordedAt = dependencies.clock();
  // Una lectura fechada en el futuro taparía a todas las que vienen después.
  if (
    Date.parse(reading.capturedAt) > Date.parse(recordedAt) + CLOCK_SKEW_MS ||
    !datesFit(parsed.data)
  )
    return finish(plain(400, "The reading date is not valid."), "date_invalid");

  let outcome: SavingsOutcome | SavingsHistoryOutcome;
  try {
    const store = dependencies.store();
    const accountKey = dependencies.accountKeyOf(account);
    outcome =
      contract === SAVINGS_READING_VERSION
        ? await store.record({ accountKey, reading, recordedAt })
        : reading.part === "movements"
          ? await store.recordMovements({
              accountKey,
              window: reading,
              recordedAt,
            })
          : await store.recordDays({
              accountKey,
              days: savingsDaysOf(
                reading.days,
                buenosAiresDay(reading.capturedAt),
              ),
              recordedAt,
            });
  } catch (error) {
    console.error(
      "savings store failed",
      error instanceof Error ? error.name : typeof error,
    );
    return finish(plain(503, "Reading unavailable."), "store_failed");
  }

  const body = { contract, outcome } as
    SavingsResponse | SavingsHistoryResponse;
  return finish(
    new Response(JSON.stringify(body), {
      status: STATUS[outcome],
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "application/json; charset=utf-8",
      },
    }),
    contract === SAVINGS_HISTORY_VERSION
      ? `${reading.part}_${outcome}`
      : outcome,
  );
}
