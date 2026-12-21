import type {
  ListingStore,
  StoredListingHistory,
  StoredMatchDecision,
} from "../application/listing-store";
import {
  ownerEntryChanges,
  planRuleEntry,
  type LatestExclusionEntries,
} from "../domain/listing-exclusion";
import { planOwnerStatus, planPortalRemoval } from "../domain/listing-removal";
import type { SellerTag } from "../domain/listing-capture";
import {
  nextRentalTerms,
  nextSellerTags,
  planListingCapture,
  planPhotoFingerprint,
  type StoredListing,
} from "../domain/listing-revisions";
import type { RentalTerms } from "../domain/rental-terms";

/** Doble de prueba de `ListingStore`: ninguna raíz de composición lo construye. */
export function createInMemoryListingStore(): ListingStore & {
  readonly snapshot: () => readonly StoredListingHistory[];
} {
  const listings = new Map<string, StoredListingHistory>();
  const fingerprints = new Map<string, readonly string[]>();
  const sequences = new Map<string, number>();
  const decisions = new Map<string, StoredMatchDecision>();
  const exclusions = new Map<string, LatestExclusionEntries>();
  const photos = new Map<string, string>();
  const sellerTags = new Map<string, readonly SellerTag[]>();
  const rentalTerms = new Map<string, RentalTerms | null>();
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
        if (capture.coverPhotoUrl !== undefined)
          photos.set(key, capture.coverPhotoUrl);
        const tags = nextSellerTags(sellerTags.get(key) ?? null, capture);
        if (tags !== null) sellerTags.set(key, tags);
        rentalTerms.set(
          key,
          nextRentalTerms(rentalTerms.get(key) ?? null, capture),
        );
        const fingerprint = planPhotoFingerprint(
          fingerprints.get(key) ?? null,
          capture,
        );
        if (fingerprint !== null) fingerprints.set(key, fingerprint);
        // La propuesta de la regla (`F13-26`).
        const latest = exclusions.get(key) ?? { owner: null, rule: null };
        const rule = planRuleEntry(
          latest.rule,
          capture.saleObject,
          capture.capturedAt,
        );
        if (rule !== null) exclusions.set(key, { ...latest, rule });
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
    async applyRemoval(removal) {
      let outcome: Awaited<ReturnType<ListingStore["applyRemoval"]>> =
        "unknown_listing";
      for (const [key, history] of listings) {
        if (
          history.source !== removal.source ||
          history.canonicalUrl !== removal.canonicalUrl
        )
          continue;
        const plan = planPortalRemoval(latestOf(history), removal);
        if (plan.outcome === "removed")
          listings.set(key, {
            ...history,
            revisions: [...history.revisions, plan.revision],
          });
        if (outcome !== "removed") outcome = plan.outcome;
      }
      return outcome;
    },
    async recordOwnerStatus({ listing, status, decidedAt }) {
      const key = keyOf(listing.source, listing.externalId);
      const history = listings.get(key);
      if (history === undefined) return "unknown_listing";
      const revision = planOwnerStatus(latestOf(history), status, decidedAt);
      if (revision === null) return "unchanged";
      listings.set(key, {
        ...history,
        revisions: [...history.revisions, revision],
      });
      return "recorded";
    },
    async readListing(source, externalId) {
      return listings.get(keyOf(source, externalId)) ?? null;
    },
    async findByUrl(canonicalUrls) {
      const found = [...listings.values()].find((history) =>
        canonicalUrls.includes(history.canonicalUrl),
      );
      return found === undefined
        ? null
        : { source: found.source, externalId: found.externalId };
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
          coverPhotoUrl: photos.get(key) ?? null,
          sellerTags: sellerTags.get(key) ?? null,
          rentalTerms: rentalTerms.get(key) ?? null,
        })),
        decisions: [...decisions.values()],
        exclusions: [...exclusions.entries()].map(([key, latest]) => {
          const history = listings.get(key)!;
          return {
            listing: { source: history.source, externalId: history.externalId },
            latest,
          };
        }),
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
    async recordExclusion({ listing, entry }) {
      const key = keyOf(listing.source, listing.externalId);
      if (!listings.has(key)) return "unknown_listing";
      const latest = exclusions.get(key) ?? { owner: null, rule: null };
      if (!ownerEntryChanges(latest.owner, entry)) return "unchanged";
      exclusions.set(key, { ...latest, owner: entry });
      return "recorded";
    },
    snapshot: () => [...listings.values()],
  };
}
