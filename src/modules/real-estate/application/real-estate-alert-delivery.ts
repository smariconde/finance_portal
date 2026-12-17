import { createHash } from "node:crypto";

import type { EgressFetch } from "@/modules/ingestion/application/egress-fetch";

import {
  alertMessage,
  baselineMessage,
  diffAlerts,
  REAL_ESTATE_ALERTS_VERSION,
  type AlertSnapshot,
  type AlertUnit,
} from "../domain/real-estate-alerts";
import type { EvaluationPayload } from "./real-estate-evaluation";

/**
 * El envío de las alertas de inmuebles (`F15-04`, ADR 0092). Corre después de
 * publicar una corrida de evaluación: arma el estado que se compara, lo compara
 * con la última base avisada y manda **un** mensaje por el bot del owner. Cada
 * corrida deja una fila en `re_alert_deliveries`, única por corrida, así un
 * worker que repite el paso no repite el mensaje.
 */
export const TELEGRAM_SOURCE_ID = "telegram-bot";
export const TELEGRAM_SEND_URL = "https://api.telegram.org/sendMessage";
export const TELEGRAM_CHAT_ID_VARIABLE = "TELEGRAM_CHAT_ID";

/** Un `chat_id` de Telegram: un entero, negativo en un grupo. */
const CHAT_ID_PATTERN = /^-?\d{1,20}$/u;

export function parseChatId(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return CHAT_ID_PATTERN.test(trimmed) ? trimmed : null;
}

/** Cómo terminó el paso de una corrida. */
export const ALERT_DELIVERY_STATUSES = [
  /** No había base: se guardó esta y se avisó que las alertas andan. */
  "baseline",
  /** Sin novedades: la base se mueve, no sale nada. */
  "empty",
  "sent",
  /** El envío falló o la fuente estaba frenada: la base no se mueve. */
  "failed",
] as const;
export type AlertDeliveryStatus = (typeof ALERT_DELIVERY_STATUSES)[number];

export type AlertDelivery = {
  readonly runId: string;
  readonly ruleVersion: typeof REAL_ESTATE_ALERTS_VERSION;
  readonly evaluatedAt: string;
  readonly status: AlertDeliveryStatus;
  /** La corrida con la que se comparó, o `null` si no había. */
  readonly baselineRunId: string | null;
  readonly lineCount: number;
  /** El estado de esta corrida: la próxima base si el paso no falló. */
  readonly snapshot: AlertSnapshot | null;
  /** SHA-256 del mensaje enviado; el texto no se guarda. */
  readonly messageSha256: string | null;
  /** Un código cerrado, nunca un mensaje del proveedor (`TM-02`). */
  readonly failure: string | null;
  readonly recordedAt: string;
};

export type AlertDeliveryStore = {
  /** La última fila que puede ser base: `baseline`, `empty` o `sent`. */
  readBaseline(): Promise<{
    readonly runId: string;
    readonly snapshot: AlertSnapshot;
  } | null>;
  /** Si esa corrida ya tiene su fila. */
  hasDelivery(runId: string): Promise<boolean>;
  /**
   * Guarda la fila; si ya había una para la corrida, no hace nada y devuelve
   * `false`. Borra el estado de las bases anteriores: sólo la última se lee.
   */
  record(delivery: AlertDelivery): Promise<boolean>;
};

const FOLLOWED_STAGES = new Set(["following", "visited", "negotiating"]);

/** Lo que se compara de una corrida: candidatos, seguidas y tesis. */
export function alertSnapshotOf(payload: EvaluationPayload): AlertSnapshot {
  const units: Record<string, AlertUnit> = {};
  const unitOfListing = new Map<string, string>();
  for (const unit of payload.units)
    for (const member of unit.display.members)
      unitOfListing.set(member, unit.unitKey);

  const followed = new Map<
    string,
    (typeof payload.today.portfolio.rows)[number]
  >();
  for (const row of payload.today.portfolio.rows) {
    if (!FOLLOWED_STAGES.has(row.stage)) continue;
    const unitKey = unitOfListing.get(row.key) ?? row.key;
    if (!followed.has(unitKey)) followed.set(unitKey, row);
  }

  for (const unit of payload.units) {
    const row = followed.get(unit.unitKey) ?? null;
    const candidate = unit.verdict === "passes" || unit.verdict === "almost";
    if (!candidate && row === null) continue;
    const best = unit.opportunity.bestUse?.best ?? null;
    const price =
      row?.price !== null && row?.price !== undefined
        ? { amount: Number(row.price.amount), currency: row.price.currency }
        : unit.opportunity.priceUsd === null
          ? null
          : { amount: unit.opportunity.priceUsd, currency: "USD" as const };
    units[unit.unitKey] = {
      key: unit.opportunity.key,
      propertyType: unit.opportunity.propertyType,
      barrio: unit.display.barrioName ?? unit.opportunity.barrio,
      address: unit.display.address,
      verdict: unit.verdict,
      bestKind: best === null || best.kind === "rent" ? null : best.kind,
      margin: best?.margin ?? null,
      price: price !== null && Number.isFinite(price.amount) ? price : null,
      followed: row !== null,
      removed: row?.alerts.some((alert) => alert.kind === "removed") ?? false,
    };
  }

  // Una seguida que ya no es mercado (dada de baja, excluida) no tiene fila de
  // unidad: entra con lo que dice la cartera.
  for (const [unitKey, row] of followed) {
    if (units[unitKey] !== undefined) continue;
    const amount = row.price === null ? NaN : Number(row.price.amount);
    units[unitKey] = {
      key: row.key,
      propertyType: row.propertyType,
      barrio: row.barrio,
      address: row.address,
      verdict: "none",
      bestKind: null,
      margin: null,
      price:
        row.price !== null && Number.isFinite(amount)
          ? { amount, currency: row.price.currency }
          : null,
      followed: true,
      removed:
        !row.active || row.alerts.some((alert) => alert.kind === "removed"),
    };
  }

  const theses: Record<string, AlertSnapshot["theses"][string]> = {};
  for (const reading of payload.today.theses) {
    const keys = [...reading.today.passes, ...reading.today.almost]
      .map((row) => row.unitKey)
      .filter((unitKey) => units[unitKey] !== undefined);
    theses[reading.thesis.thesisId] = {
      name: reading.thesis.name,
      units: [...new Set(keys)].sort(),
    };
  }

  return { version: REAL_ESTATE_ALERTS_VERSION, units, theses };
}

/** Lo que el paso necesita de afuera. */
export type AlertDeliveryDependencies = {
  readonly store: AlertDeliveryStore;
  /** El egress medido de `telegram-bot`: la puerta agrega el token. */
  readonly fetch: EgressFetch;
  /** `null` sin `TELEGRAM_CHAT_ID` o sin `TELEGRAM_BOT_TOKEN`: no se hace nada. */
  readonly chatId: string | null;
  readonly baseUrl: string | null;
  readonly now: () => string;
};

export type AlertDeliveryOutcome =
  | { readonly status: "unconfigured" }
  | { readonly status: "duplicate" }
  | {
      readonly status: AlertDeliveryStatus;
      readonly lineCount: number;
      readonly failure: string | null;
    };

/** El código de una falla de envío: el tipo del error o el estado HTTP. */
function failureOf(cause: unknown): string {
  if (cause instanceof Error) {
    const code = (cause as Error & { code?: unknown }).code;
    return typeof code === "string" && /^[a-z_]{1,64}$/u.test(code)
      ? code
      : cause.name;
  }
  return typeof cause;
}

async function send(
  text: string,
  dependencies: AlertDeliveryDependencies,
): Promise<string | null> {
  const body = new TextEncoder().encode(
    JSON.stringify({
      chat_id: dependencies.chatId,
      text,
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
    }),
  );
  try {
    const response = await dependencies.fetch({
      sourceId: TELEGRAM_SOURCE_ID,
      url: TELEGRAM_SEND_URL,
      method: "POST",
      body,
      contentType: "application/json",
    });
    return response.status === 200 ? null : `http_${response.status}`;
  } catch (cause) {
    return failureOf(cause);
  }
}

/**
 * El paso de una corrida. Nunca tira: una falla queda en la fila y la próxima
 * corrida vuelve a comparar contra la misma base.
 */
export async function deliverRealEstateAlerts(
  run: {
    readonly runId: string;
    readonly evaluatedAt: string;
    readonly payload: EvaluationPayload;
  },
  dependencies: AlertDeliveryDependencies,
): Promise<AlertDeliveryOutcome> {
  if (dependencies.chatId === null) return { status: "unconfigured" };
  const { store } = dependencies;
  if (await store.hasDelivery(run.runId)) return { status: "duplicate" };

  const snapshot = alertSnapshotOf(run.payload);
  const baseline = await store.readBaseline();
  const context = {
    baseUrl: dependencies.baseUrl,
    evaluatedAt: run.evaluatedAt,
  };
  const diff =
    baseline === null ? null : diffAlerts(baseline.snapshot, snapshot);
  const text =
    diff === null
      ? baselineMessage(snapshot, context)
      : alertMessage(diff, context);
  const lineCount = diff?.lines.length ?? 0;

  const failure = text === null ? null : await send(text, dependencies);
  const status: AlertDeliveryStatus =
    failure !== null
      ? "failed"
      : diff === null
        ? "baseline"
        : text === null
          ? "empty"
          : "sent";

  const recorded = await store.record({
    runId: run.runId,
    ruleVersion: REAL_ESTATE_ALERTS_VERSION,
    evaluatedAt: run.evaluatedAt,
    status,
    baselineRunId: baseline?.runId ?? null,
    lineCount,
    snapshot: status === "failed" ? null : snapshot,
    messageSha256:
      text === null || failure !== null
        ? null
        : createHash("sha256").update(text).digest("hex"),
    failure,
    recordedAt: dependencies.now(),
  });
  if (!recorded) return { status: "duplicate" };
  return { status, lineCount, failure };
}
