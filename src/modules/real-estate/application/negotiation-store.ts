import type {
  NegotiationEntry,
  NegotiationEntryInput,
} from "../domain/negotiation-log";
import type { ListingRef } from "./listing-store";

/**
 * Dónde vive el registro de negociación (`re_negotiation`, `F13-09`). La
 * regla de cuándo una entrada no cambia nada es del dominio
 * (`isRedundantEntry`); una implementación lee el registro del aviso bajo un
 * lock, la aplica y escribe la entrada siguiente en la misma transacción.
 */
export type NegotiationStore = {
  /** El registro del aviso en orden de carga; `null` si el aviso no existe. */
  readonly readEntries: (
    ref: ListingRef,
  ) => Promise<readonly NegotiationEntry[] | null>;
  readonly append: (
    ref: ListingRef,
    entry: NegotiationEntryInput,
    recordedAt: string,
  ) => Promise<"recorded" | "unchanged" | "unknown_listing">;
};
