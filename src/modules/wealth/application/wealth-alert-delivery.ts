import { createHash } from "node:crypto";

import {
  wealthAlertMessage,
  type WealthAlert,
  type WealthAlertKind,
} from "@/modules/wealth/domain/wealth-alerts";

/** Lo ya avisado: sólo un hash y su clase, así borrar a un titular no deja rastro. */
export interface WealthAlertStore {
  /** Anota los que faltaban y devuelve ésos; dos procesos no toman el mismo. */
  claim(
    alerts: readonly {
      readonly keyHash: string;
      readonly kind: WealthAlertKind;
    }[],
    now: string,
  ): Promise<readonly string[]>;
  /** El mensaje no salió: se vuelven a avisar. */
  release(keyHashes: readonly string[]): Promise<void>;
}

export type WealthAlertOutcome = {
  readonly status: "nothing_new" | "sent" | "failed";
  readonly count: number;
  readonly failure: string | null;
};

/** Manda un solo mensaje con lo que todavía no se avisó. */
export async function deliverNewWealthAlerts(
  alerts: readonly WealthAlert[],
  dependencies: {
    readonly store: WealthAlertStore;
    /** `null` si salió; si no, el código de la falla. */
    readonly send: (text: string) => Promise<string | null>;
    readonly baseUrl: string | null;
    readonly now: string;
  },
): Promise<WealthAlertOutcome> {
  const byHash = new Map(
    alerts.map((alert) => [
      createHash("sha256").update(alert.key).digest("hex"),
      alert,
    ]),
  );
  const claimed =
    byHash.size === 0
      ? []
      : await dependencies.store.claim(
          [...byHash].map(([keyHash, { kind }]) => ({ keyHash, kind })),
          dependencies.now,
        );
  if (claimed.length === 0) {
    return { status: "nothing_new", count: 0, failure: null };
  }
  const taken = new Set(claimed);
  const failure = await dependencies.send(
    wealthAlertMessage(
      [...byHash].flatMap(([hash, alert]) => (taken.has(hash) ? [alert] : [])),
      dependencies.baseUrl,
    ),
  );
  if (failure !== null) await dependencies.store.release(claimed);
  return {
    status: failure === null ? "sent" : "failed",
    count: claimed.length,
    failure,
  };
}
