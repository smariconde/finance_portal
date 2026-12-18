import type {
  TransferAlert,
  TransferScope,
  TransferStore,
} from "../application/transfer-store";
import type { TransferDay } from "../domain/transfer-month";

/** Doble de prueba de `TransferStore`; ninguna raíz de composición lo arma. */
export function createInMemoryTransferStore(): TransferStore & {
  readonly alerts: Map<string, TransferAlert>;
} {
  const days = new Map<string, TransferDay & { scope: TransferScope }>();
  const alerts = new Map<string, TransferAlert>();
  const daysOf = (month: string, scope: TransferScope) =>
    [...days.values()]
      .filter((day) => day.scope === scope && day.day.startsWith(month))
      .sort((a, b) => a.day.localeCompare(b.day))
      .map(({ day, bytes, requests }) => ({ day, bytes, requests }));
  return {
    alerts,
    async add({ day, scope, bytes }) {
      const key = `${day}:${scope}`;
      const current = days.get(key);
      days.set(key, {
        day,
        scope,
        bytes: (current?.bytes ?? 0) + bytes,
        requests: (current?.requests ?? 0) + 1,
      });
      return daysOf(day.slice(0, 7), scope).reduce(
        (sum, row) => sum + row.bytes,
        0,
      );
    },
    async dayBytes(day, scope) {
      return days.get(`${day}:${scope}`)?.bytes ?? 0;
    },
    async firstDay(scope) {
      const first = [...days.values()]
        .filter((day) => day.scope === scope)
        .map((day) => day.day)
        .sort()[0];
      return first ?? null;
    },
    async readDays(month, scope) {
      return daysOf(month, scope);
    },
    async readAlerts(month) {
      return [...alerts.values()].filter((alert) => alert.month === month);
    },
    async claimAlert({ month, thresholdPct, monthBytes, at, retryAfterMs }) {
      const key = `${month}:${thresholdPct}`;
      const current = alerts.get(key);
      if (
        current !== undefined &&
        (current.status === "sent" ||
          Date.parse(current.recordedAt) + retryAfterMs > Date.parse(at))
      )
        return false;
      alerts.set(key, {
        month,
        thresholdPct,
        monthBytes,
        status: "claimed",
        failure: null,
        recordedAt: at,
      });
      return true;
    },
    async settleAlert({ month, thresholdPct, status, failure, at }) {
      const key = `${month}:${thresholdPct}`;
      const current = alerts.get(key);
      if (current === undefined) return;
      alerts.set(key, { ...current, status, failure, recordedAt: at });
    },
  };
}
