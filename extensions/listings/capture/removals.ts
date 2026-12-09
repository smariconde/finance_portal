import {
  REMOVAL_REQUEST_VERSION,
  removalResponseSchema,
  type PortalRemoval,
} from "../../../src/modules/real-estate/domain/listing-removal-contract";
import { MAX_CAPTURES_PER_REQUEST } from "../../../src/modules/real-estate/domain/capture-request";

import {
  postToEndpoint,
  type CaptureSettings,
  type Fetch,
  type SendFailure,
} from "./queue";

/**
 * La cola de bajas (`F13-33`): los avisos cuya ficha el portal dijo que ya no
 * existe, hasta que el endpoint los acepta. Va aparte de las capturas para que
 * un pedido rechazado de un lado no se lleve lo del otro.
 */
export const MAX_QUEUED_REMOVALS = 500;

const keyOf = (removal: PortalRemoval) =>
  `${removal.source}\u0000${removal.canonicalUrl}`;

/** Una ficha caída vista dos veces antes de enviar queda una vez, la última. */
export function enqueueRemoval(
  queue: readonly PortalRemoval[],
  removal: PortalRemoval,
): readonly PortalRemoval[] {
  return [
    ...queue.filter((item) => keyOf(item) !== keyOf(removal)),
    removal,
  ].slice(-MAX_QUEUED_REMOVALS);
}

/** Saca de la cola lo ya resuelto; una más nueva de la misma ficha se queda. */
export function settleRemovals(
  queue: readonly PortalRemoval[],
  batch: readonly PortalRemoval[],
): readonly PortalRemoval[] {
  const done = new Set(batch.map((item) => `${keyOf(item)}${item.observedAt}`));
  return queue.filter((item) => !done.has(`${keyOf(item)}${item.observedAt}`));
}

export function nextRemovals(
  queue: readonly PortalRemoval[],
): readonly PortalRemoval[] {
  return queue.slice(0, MAX_CAPTURES_PER_REQUEST);
}

export type RemovalSendResult =
  | { readonly kind: "settled" }
  | { readonly kind: "batch_rejected" }
  | { readonly kind: "failed"; readonly failure: SendFailure };

/** Envía un lote de bajas. Nunca lanza. */
export async function sendRemovals(
  fetchFn: Fetch,
  settings: CaptureSettings | null,
  batch: readonly PortalRemoval[],
): Promise<RemovalSendResult> {
  if (batch.length === 0) return { kind: "settled" };
  const posted = await postToEndpoint(fetchFn, settings, {
    contract: REMOVAL_REQUEST_VERSION,
    removals: batch,
  });
  if (posted.kind === "failed") return posted;
  if (posted.kind === "batch_rejected") return { kind: "batch_rejected" };
  const parsed = removalResponseSchema.safeParse(posted.body);
  if (!parsed.success || parsed.data.results.length !== batch.length)
    return { kind: "failed", failure: "response_invalid" };
  return { kind: "settled" };
}
