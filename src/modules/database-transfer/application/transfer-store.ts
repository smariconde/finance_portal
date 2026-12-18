import type {
  TransferAlertThreshold,
  TransferDay,
} from "../domain/transfer-month";

/** Qué cuenta una fila de `database_transfer_days`. */
export type TransferScope = "runtime" | "mcp";

export type TransferAlertStatus =
  "claimed" | "sent" | "failed" | "unconfigured";

export type TransferAlert = {
  readonly month: string;
  readonly thresholdPct: TransferAlertThreshold;
  readonly monthBytes: number;
  readonly status: TransferAlertStatus;
  readonly failure: string | null;
  readonly recordedAt: string;
};

/**
 * Dónde se cuenta la transferencia (`F15-05`). Cada operación es una consulta
 * chica: se escribe después de cada respuesta que leyó de la base, y lo que
 * se baja para contar también es transferencia.
 */
export type TransferStore = {
  /** Suma al día y devuelve lo que va del mes en ese `scope`. */
  add(input: {
    readonly day: string;
    readonly scope: TransferScope;
    readonly bytes: number;
    readonly at: string;
  }): Promise<number>;
  /** Lo de ese día y `scope`, cero sin fila. */
  dayBytes(day: string, scope: TransferScope): Promise<number>;
  /** El primer día que el contador registró en ese `scope`; `null` si nunca. */
  firstDay(scope: TransferScope): Promise<string | null>;
  /** Los días del mes (`aaaa-mm`) en ese `scope`. */
  readDays(
    month: string,
    scope: TransferScope,
  ): Promise<readonly TransferDay[]>;
  readAlerts(month: string): Promise<readonly TransferAlert[]>;
  /**
   * Reclama el aviso del mes y umbral. `true` si es la primera vez, o si el
   * anterior falló, quedó sin bot o quedó reclamado sin terminar hace más de
   * `retryAfterMs`; dos procesos que cruzan juntos reclaman uno solo.
   */
  claimAlert(input: {
    readonly month: string;
    readonly thresholdPct: TransferAlertThreshold;
    readonly monthBytes: number;
    readonly at: string;
    readonly retryAfterMs: number;
  }): Promise<boolean>;
  settleAlert(input: {
    readonly month: string;
    readonly thresholdPct: TransferAlertThreshold;
    readonly status: Exclude<TransferAlertStatus, "claimed">;
    readonly failure: string | null;
    readonly at: string;
  }): Promise<void>;
};
