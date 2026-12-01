import type {
  ListingStore,
  StoredListingHistory,
  StoredMatchDecision,
} from "../application/listing-store";
import {
  planListingCapture,
  planPhotoFingerprint,
  type StoredListing,
} from "../domain/listing-revisions";

/** Doble de prueba de `ListingStore`: ninguna raíz de composición lo construye. */
export function createInMemoryListingStore(): ListingStore & {
  readonly snapshot: () => readonly StoredListingHistory[];
} {
  const listings = new Map<string, StoredListingHistory>();
  const fingerprints = new Map<string, readonly string[]>();
  const sequences = new Map<string, number>();
  const decisions = new Map<string, StoredMatchDecision>();
  const keyOf = (source: string, externalId: string) =>
    `${source}\u0000${externalId}`;

  const latestOf = (history: StoredListingHistory): StoredListing => ({
    source: history.source,
    externalId: history.externalId,
    canonicalUrl: history.canonicalUrl,
    firstSeenAt: history.firstSeenAt,
    lastSeenAt: history.lastSeenAt,
    latest: history.revisions[history.revisions.length - 1],
  });

  return {
    async applyCapture(capture) {
      const key = keyOf(capture.source, capture.externalId);
      const current = listings.get(key);
      const plan = planListingCapture({
        existing: current === undefined ? null : latestOf(current),
        capture,
      });
      // El número de alta se escribe una vez (`F13-16`).
      if (capture.portalSequence != null && !sequences.has(key))
        sequences.set(key, capture.portalSequence);
      if (plan.kind !== "out_of_order") {
        const fingerprint = planPhotoFingerprint(
          fingerprints.get(key) ?? null,
          capture,
        );
        if (fingerprint !== null) fingerprints.set(key, fingerprint);
      }
      switch (plan.kind) {
        case "new_listing":
          listings.set(key, { ...plan.listing, revisions: [plan.revision] });
          break;
        case "revision":
          listings.set(key, {
            ...current!,
            canonicalUrl: plan.canonicalUrl,
            lastSeenAt: plan.lastSeenAt,
            revisions: [...current!.revisions, plan.revision],
          });
          break;
        case "seen":
          listings.set(key, {
            ...current!,
            canonicalUrl: plan.canonicalUrl,
            lastSeenAt: plan.lastSeenAt,
          });
          break;
        case "out_of_order":
          listings.set(key, { ...current!, firstSeenAt: plan.firstSeenAt });
          break;
      }
      return plan.kind;
    },
    async readListing(source, externalId) {
      return listings.get(keyOf(source, externalId)) ?? null;
    },
    async listRecent(limit) {
      return [...listings.values()]
        .sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt))
        .slice(0, limit)
        .map(latestOf);
    },
    async readMarket() {
      return {
        listings: [...listings.entries()].map(([key, history]) => ({
          ...history,
          photoDhashes: fingerprints.get(key) ?? [],
          portalSequence: sequences.get(key) ?? null,
        })),
        decisions: [...decisions.values()],
      };
    },
    async recordMatchDecision({ a, b, decision, decidedAt }) {
      const keyA = keyOf(a.source, a.externalId);
      const keyB = keyOf(b.source, b.externalId);
      if (!listings.has(keyA) || !listings.has(keyB) || keyA === keyB)
        return "unknown_listing";
      const [first, second] = keyA < keyB ? [a, b] : [b, a];
      const pair = [keyA, keyB].sort().join("|");
      if (decisions.get(pair)?.decision === decision) return "unchanged";
      decisions.set(pair, { a: first, b: second, decision, decidedAt });
      return "recorded";
    },
    snapshot: () => [...listings.values()],
  };
}
