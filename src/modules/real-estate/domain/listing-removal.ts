import type { PortalRemoval } from "./listing-removal-contract";
import {
  ListingRevisionError,
  planListingRemoval,
  planListingRestore,
  type ListingRevision,
  type ListingStatus,
  type StoredListing,
} from "./listing-revisions";

/**
 * Las bajas (`F13-33`, `listing-removal-1.0.0`): qué hace con un aviso guardado
 * lo que el portal contesta de una ficha caída y lo que el owner dice con «Ya no
 * está». Una baja es una revisión más de la cadena, nunca un borrado, y se
 * deshace sola: volver a ver el aviso publicado lo reactiva.
 */
export const LISTING_REMOVAL_VERSION = "listing-removal-1.0.0";

/** Qué hace con un aviso guardado la baja que leyó la extensión. */
export function planPortalRemoval(
  existing: StoredListing,
  removal: PortalRemoval,
):
  | { readonly outcome: "removed"; readonly revision: ListingRevision }
  | { readonly outcome: "already_removed" | "out_of_order" } {
  try {
    return {
      outcome: "removed",
      revision: planListingRemoval({
        existing,
        evidence: removal.evidence,
        observedAt: removal.observedAt,
        pageKind: "listing_detail",
        parseBasis: "embedded_state",
      }),
    };
  } catch (error) {
    if (!(error instanceof ListingRevisionError)) throw error;
    return {
      outcome:
        error.code === "already_removed" ? "already_removed" : "out_of_order",
    };
  }
}

/**
 * Lo que el owner dice del aviso —ya no está, o sigue publicado—, o `null` si
 * ya estaba así. La página y la base de la lectura son las de la revisión
 * anterior: el owner no capturó nada.
 */
export function planOwnerStatus(
  existing: StoredListing,
  status: ListingStatus,
  decidedAt: string,
): ListingRevision | null {
  const { latest } = existing;
  if (latest.status === status) return null;
  return status === "active"
    ? planListingRestore(existing, decidedAt)
    : planListingRemoval({
        existing,
        evidence: "owner_declared",
        observedAt: decidedAt,
        pageKind: latest.pageKind,
        parseBasis: latest.parseBasis,
      });
}
