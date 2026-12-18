import "server-only";

import type { TransferAlert } from "@/modules/database-transfer/application/transfer-store";
import {
  readTransferMonth,
  transferDayOf,
  transferMonthOf,
  type TransferMonthReading,
} from "@/modules/database-transfer/domain/transfer-month";
import { getTransferStore } from "@/server/persistence/get-transfer-store";

export type DatabaseTransferReading = {
  readonly month: TransferMonthReading;
  readonly mcpTodayBytes: number;
  readonly alerts: readonly TransferAlert[];
};

/** Lo de `/configuracion/transferencia` (`F15-05`): cuatro consultas chicas. */
export async function readDatabaseTransfer(
  now: string,
): Promise<DatabaseTransferReading> {
  const store = getTransferStore();
  const month = transferMonthOf(now);
  const [days, firstCountedDay, mcpTodayBytes, alerts] = await Promise.all([
    store.readDays(month, "runtime"),
    store.firstDay("runtime"),
    store.dayBytes(transferDayOf(now), "mcp"),
    store.readAlerts(month),
  ]);
  return {
    month: readTransferMonth({ now, days, firstCountedDay }),
    mcpTodayBytes,
    alerts,
  };
}
