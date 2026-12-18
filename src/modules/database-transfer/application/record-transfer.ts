import {
  thresholdsReached,
  transferAlertMessage,
  transferDayOf,
  transferMonthOf,
  type TransferAlertThreshold,
} from "../domain/transfer-month";
import type { TransferScope, TransferStore } from "./transfer-store";

/** Un aviso que falló o quedó sin bot se reintenta, a lo sumo, cada hora. */
export const TRANSFER_ALERT_RETRY_MS = 3_600_000;

export type TransferRecorderDependencies = {
  readonly store: TransferStore;
  /** Manda el texto; `null` si salió, si no la falla. `null` sin bot. */
  readonly send: ((text: string) => Promise<string | null>) | null;
  readonly now: () => string;
};

/**
 * Lo que un proceso ya sabe de los avisos, para no preguntar en cada
 * respuesta: el instante desde el que vale volver a reclamar cada uno.
 */
export type TransferAlertMemo = Map<string, number>;

export type RecordTransferOutcome = {
  readonly monthBytes: number;
  readonly alerts: readonly {
    readonly thresholdPct: TransferAlertThreshold;
    readonly status: "sent" | "failed" | "unconfigured";
  }[];
};

/**
 * Suma `bytes` al día y, en `runtime`, avisa una vez por mes al cruzar el
 * 70 % y el 90 % del plan free (`database-transfer-month-1.0.0`).
 */
export async function recordTransfer(
  input: { readonly scope: TransferScope; readonly bytes: number },
  dependencies: TransferRecorderDependencies,
  memo: TransferAlertMemo,
): Promise<RecordTransferOutcome> {
  const at = dependencies.now();
  const monthBytes = await dependencies.store.add({
    day: transferDayOf(at),
    scope: input.scope,
    bytes: input.bytes,
    at,
  });
  if (input.scope !== "runtime") return { monthBytes, alerts: [] };

  const month = transferMonthOf(at);
  const alerts: RecordTransferOutcome["alerts"][number][] = [];
  for (const thresholdPct of thresholdsReached(monthBytes)) {
    const key = `${month}:${thresholdPct}`;
    const atMs = Date.parse(at);
    if ((memo.get(key) ?? 0) > atMs) continue;
    const claimed = await dependencies.store.claimAlert({
      month,
      thresholdPct,
      monthBytes,
      at,
      retryAfterMs: TRANSFER_ALERT_RETRY_MS,
    });
    if (!claimed) {
      memo.set(key, atMs + TRANSFER_ALERT_RETRY_MS);
      continue;
    }
    const failure =
      dependencies.send === null
        ? null
        : await dependencies.send(
            transferAlertMessage({
              threshold: thresholdPct,
              month,
              monthBytes,
            }),
          );
    const status =
      dependencies.send === null
        ? "unconfigured"
        : failure === null
          ? "sent"
          : "failed";
    await dependencies.store.settleAlert({
      month,
      thresholdPct,
      status,
      failure,
      at: dependencies.now(),
    });
    memo.set(
      key,
      status === "sent"
        ? Number.POSITIVE_INFINITY
        : atMs + TRANSFER_ALERT_RETRY_MS,
    );
    alerts.push({ thresholdPct, status });
  }
  return { monthBytes, alerts };
}
