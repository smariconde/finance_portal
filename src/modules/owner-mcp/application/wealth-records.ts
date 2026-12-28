import type { SourceRegistryEntry } from "@/modules/ingestion/domain/source-registry-entry";

import { EngineError } from "../domain/engine-inputs";
import { gate } from "../domain/owner-assistant-rights";
import {
  IDLE_SOURCES,
  type WealthHolderAccess,
  type WealthReaders,
} from "./wealth-datasets";

/** La plata quieta y la puesta al día de las cuentas para el asistente (`F16-10`). */
export const HOLDER_PERMISSION_OFF = "holder_permission_off";

export type RefreshResult = {
  readonly state: "up_to_date" | "in_progress" | "busy" | "no_connection";
  /** Cuántas partes se leyeron en esta llamada. */
  readonly read: number;
  readonly failures: readonly {
    readonly part: string;
    readonly code: string | null;
  }[];
};

export const wealthUnavailable = () =>
  new EngineError({
    code: "wealth_unavailable",
    message: "Este portal no tiene el patrimonio familiar disponible.",
    fix: "Decí que el patrimonio no está disponible acá; el resto del portal responde igual.",
  });

export const hiddenHolders = (holders: readonly WealthHolderAccess[]) =>
  holders.flatMap(({ label, allowed }) => (allowed ? [] : [label]));

export async function idleCashRecord(
  readers: WealthReaders,
  registry: readonly SourceRegistryEntry[],
) {
  const [holders, idle] = await Promise.all([
    readers.holders(),
    readers.idleCash(),
  ]);
  const hidden = hiddenHolders(holders);
  return {
    ref: "wealth:cash",
    title: "Plata sin invertir",
    ...(hidden.length === 0
      ? {}
      : { hiddenHolders: hidden, hiddenReason: HOLDER_PERMISSION_OFF }),
    idleCash: gate([...IDLE_SOURCES], registry, () => ({
      term: idle.term,
      rows: idle.rows.map(({ name, currency, amount, readAt, exits }) => ({
        holder: name,
        currency,
        amount,
        readAt,
        exits,
      })),
      dollarFunds: idle.dollarFunds.map(({ fund, result }) => ({
        name: fund.name,
        kind: fund.kind,
        redemptionDays: fund.redemptionDays,
        annualCostPct: fund.annualCost,
        minimum: fund.minimum,
        annualReturnPct: result?.annual ?? null,
        from: result?.from ?? null,
        on: result?.on ?? null,
      })),
      howToRead:
        "amount es lo libre hoy que no hace falta para liquidar una compra. exits es lo que dejaría colocarlo durante term, ya sin costos: repo es una caución, fund un fondo de liquidez con rescate en el día, remunerated la cuenta remunerada. gap dice por qué falta un número. Vacío: ninguna cuenta llega al mínimo de una caución.",
    })),
  };
}
