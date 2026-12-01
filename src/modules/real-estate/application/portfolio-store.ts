import type {
  PortfolioEntry,
  PortfolioEntryInput,
} from "../domain/listing-portfolio";
import type { ListingRef } from "./listing-store";

/**
 * Dónde vive la cartera del owner (`re_portfolio`, `F13-10`). La regla de
 * cuándo una entrada no cambia nada es del dominio
 * (`isRedundantPortfolioEntry`); una implementación lee las entradas del
 * aviso bajo un lock, la aplica y escribe la siguiente en la misma
 * transacción.
 */
export type PortfolioStore = {
  /** Las entradas del aviso en orden de carga; `null` si el aviso no existe. */
  readonly readEntries: (
    ref: ListingRef,
  ) => Promise<readonly PortfolioEntry[] | null>;
  /** Todas las entradas, por clave de aviso (`portal.id`). */
  readonly listAll: () => Promise<
    ReadonlyMap<string, readonly PortfolioEntry[]>
  >;
  readonly append: (
    ref: ListingRef,
    entry: PortfolioEntryInput,
    recordedAt: string,
  ) => Promise<"recorded" | "unchanged" | "unknown_listing">;
};
