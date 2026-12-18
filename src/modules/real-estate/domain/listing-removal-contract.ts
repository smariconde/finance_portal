import { z } from "zod";

import { MAX_CAPTURES_PER_REQUEST } from "./capture-request";
import { REAL_ESTATE_PORTALS, REAL_ESTATE_PORTAL_IDS } from "./listing-capture";

/**
 * Qué manda la extensión cuando el portal contesta que un aviso ya no existe
 * (`F13-33`). Vive aparte de `listing-removal` porque la extensión lo empaqueta
 * con rutas relativas: no puede arrastrar un módulo que use el alias `@`.
 *
 * La página de un aviso caído no trae su identificador, sólo su dirección, así
 * que la baja viaja por la URL canónica.
 */

/** El pedido de bajas, por el mismo endpoint que las capturas. */
export const REMOVAL_REQUEST_VERSION = "listing-removal-request-1.0.0";

export const portalRemovalSchema = z
  .strictObject({
    source: z.enum(REAL_ESTATE_PORTAL_IDS),
    canonicalUrl: z.url({ protocol: /^https$/u }).max(512),
    /**
     * Lo que la extensión sabe leer de una ficha caída: el portal dice que no
     * existe (Remax, el `404` de La Voz) o la muestra finalizada (La Voz).
     */
    evidence: z.enum(["portal_not_found", "portal_finished"]),
    observedAt: z.iso.datetime(),
  })
  .refine((removal) => {
    const portal = REAL_ESTATE_PORTALS.find(
      (candidate) => candidate.sourceId === removal.source,
    );
    if (portal === undefined || !URL.canParse(removal.canonicalUrl))
      return false;
    const url = new URL(removal.canonicalUrl);
    return (
      (url.hostname === portal.hostSuffix ||
        url.hostname.endsWith(`.${portal.hostSuffix}`)) &&
      !/[?#@]/u.test(removal.canonicalUrl)
    );
  }, "url_outside_portal");

export type PortalRemoval = z.infer<typeof portalRemovalSchema>;

export const removalRequestSchema = z.strictObject({
  contract: z.literal(REMOVAL_REQUEST_VERSION),
  removals: z.array(portalRemovalSchema).min(1).max(MAX_CAPTURES_PER_REQUEST),
});

export const REMOVAL_OUTCOMES = [
  "removed",
  "already_removed",
  /** Se lo vio publicado después de la evidencia. */
  "out_of_order",
  "unknown_listing",
] as const;

export type RemovalOutcome = (typeof REMOVAL_OUTCOMES)[number];

export const removalResponseSchema = z.strictObject({
  contract: z.literal(REMOVAL_REQUEST_VERSION),
  results: z.array(z.strictObject({ outcome: z.enum(REMOVAL_OUTCOMES) })),
});

export type RemovalResponse = z.infer<typeof removalResponseSchema>;
