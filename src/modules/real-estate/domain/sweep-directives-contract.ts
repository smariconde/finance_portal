import { z } from "zod";

import { REAL_ESTATE_PORTAL_IDS } from "./listing-capture";

/**
 * El contrato de lo que el portal le pide al barrido (`F13-16`), compartido
 * por el servidor y la extensión; la regla que lo arma está en
 * `sweep-directives.ts`. Sólo depende de `zod` y del contrato de captura,
 * porque la extensión lo importa por ruta relativa.
 */
export const SWEEP_DIRECTIVES_VERSION = "listing-sweep-directives-1.0.0";

export const MAX_DIRECTED_VISITS = 10;

export const DIRECTED_REASONS = [
  "portfolio",
  "candidate_without_detail",
] as const;
export type DirectedReason = (typeof DIRECTED_REASONS)[number];

export type DirectedVisit = {
  readonly url: string;
  readonly reason: DirectedReason;
};

export const sweepDirectivesSchema = z.strictObject({
  contract: z.literal(SWEEP_DIRECTIVES_VERSION),
  source: z.enum(REAL_ESTATE_PORTAL_IDS),
  visits: z
    .array(
      z.strictObject({
        url: z.url({ protocol: /^https$/u }).max(512),
        reason: z.enum(DIRECTED_REASONS),
      }),
    )
    .max(MAX_DIRECTED_VISITS),
});

export type SweepDirectives = z.infer<typeof sweepDirectivesSchema>;
