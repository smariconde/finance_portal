import type { PlanLimit } from "./contribution-router";
import type { FlowPayment } from "./fixed-income-flows";
import type { IdleCash } from "./idle-cash";
import type { IolConnectionStatus } from "./iol-connection-status";
import { buenosAiresDay } from "./wealth-freshness";

/**
 * Qué avisar por Telegram de las cuentas (`wealth-alerts-1.0.0`, `F16-10`): un cobro
 * demorado, un tope pasado, una cuenta que hay que volver a conectar y, antes de días
 * sin rueda, que hay plata quieta. El mensaje no lleva montos, instrumentos ni
 * nombres. Cada hecho tiene una clave y se avisa una vez; un tope que sigue pasado,
 * una vez por mes.
 */
export const WEALTH_ALERTS_VERSION = "wealth-alerts-1.0.0";

/** Un viernes con lunes hábil ya son tres días sin rueda. */
const LONG_WAIT_DAYS = 3;

export const WEALTH_ALERT_KINDS = [
  "late_payment",
  "limit",
  "connection",
  "idle_cash",
] as const;
export type WealthAlertKind = (typeof WEALTH_ALERT_KINDS)[number];
export type WealthAlert = {
  /** Identifica el hecho; nunca sale en el mensaje. */
  readonly key: string;
  readonly kind: WealthAlertKind;
  readonly line: string;
};

const LIMIT_LINE: Record<Exclude<PlanLimit["kind"], "reserve">, string> = {
  argentina: "El riesgo argentino pasó el tope del plan.",
  issuer: "Un emisor pasó el tope del plan.",
  sector: "Un sector pasó el tope del plan.",
};

const LATE = "late";
const dayAndMonth = (date: string) => `${date.slice(8)}/${date.slice(5, 7)}`;

export function wealthAlerts(input: {
  readonly payments: readonly Pick<
    FlowPayment,
    "holderId" | "symbol" | "on" | "state"
  >[];
  readonly limits: readonly PlanLimit[];
  readonly accounts: readonly {
    readonly holderId: string;
    readonly connection: IolConnectionStatus;
    /** Cuándo se autorizó: reconectar y perderla otra vez es otro aviso. */
    readonly authorizedAt: string | null;
  }[];
  readonly idle: Pick<IdleCash, "term" | "rows">;
  readonly now: string;
}): readonly WealthAlert[] {
  const today = buenosAiresDay(input.now);
  const { term, rows } = input.idle;
  return [
    ...input.accounts.flatMap(
      ({ holderId, connection, authorizedAt }): WealthAlert[] =>
        connection === "expired" || connection === "rejected"
          ? [
              {
                kind: "connection",
                key: `connection:${holderId}:${authorizedAt}`,
                line: "Hay que volver a conectar una cuenta de IOL.",
              },
            ]
          : [],
    ),
    ...input.payments.flatMap(
      ({ holderId, symbol, on, state }): WealthAlert[] =>
        state === LATE
          ? [
              {
                kind: "late_payment",
                key: `late:${holderId}:${symbol}:${on}`,
                line: "Un cobro de renta fija está demorado.",
              },
            ]
          : [],
    ),
    ...input.limits.flatMap(({ kind, name, broken }): WealthAlert[] =>
      kind !== "reserve" && broken
        ? [
            {
              kind: "limit",
              key: `limit:${kind}:${name}:${today.slice(0, 7)}`,
              line: LIMIT_LINE[kind],
            },
          ]
        : [],
    ),
    ...(rows.length > 0 && term.from === today && term.days >= LONG_WAIT_DAYS
      ? [
          {
            kind: "idle_cash" as const,
            key: `idle:${term.until}`,
            line: `Hay plata sin invertir y el próximo día hábil es el ${dayAndMonth(term.until)}.`,
          },
        ]
      : []),
  ];
}

/** Un mensaje con lo nuevo; lo repetido va una vez, con cuántos son. */
export function wealthAlertMessage(
  alerts: readonly WealthAlert[],
  baseUrl: string | null,
): string {
  const counts = new Map<string, number>();
  for (const { line } of alerts) counts.set(line, (counts.get(line) ?? 0) + 1);
  return [
    "<b>Patrimonio</b>",
    ...[...counts].map(([line, count]) =>
      count === 1 ? `• ${line}` : `• ${line} (${count})`,
    ),
    ...(baseUrl === null
      ? []
      : [`<a href="${baseUrl}/patrimonio">Ver en Torii</a>`]),
  ].join("\n");
}
