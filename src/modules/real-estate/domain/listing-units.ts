import type { DedupMatch } from "./listing-dedup";

/**
 * Qué avisos son la misma unidad (`listing-units-1.0.0`). Una unidad es un
 * componente conexo de los vínculos que valen:
 *
 * - un par **afirmado** por `listing-dedup-1.0.0`, salvo que el owner lo haya
 *   descartado;
 * - un par que el owner **confirmó**, sea cual sea el puntaje de hoy.
 *
 * Un candidato sin decisión no une nada: queda a la vista en la ficha para
 * que el owner lo decida, y nunca entra en un cálculo. Una decisión del owner
 * vale sobre el par que nombra; si dos avisos que él separó quedan unidos por
 * un tercero, la unidad lo dice (`dismissedInside`).
 *
 * Se calcula al leer: no hay identidad de unidad guardada que pueda quedar
 * vieja cuando llega una huella nueva. La unidad se nombra por su aviso de
 * clave menor, que es estable mientras el componente no cambie.
 */
export const LISTING_UNITS_VERSION = "listing-units-1.0.0";

export type MatchDecision = "confirmed" | "dismissed";

export type OwnerMatchDecision = {
  /** Claves ordenadas: `a < b`. */
  readonly a: string;
  readonly b: string;
  readonly decision: MatchDecision;
  readonly decidedAt: string;
};

export type LinkBasis = "dedup_affirmed" | "owner_confirmed";

export type UnitLink = {
  readonly a: string;
  readonly b: string;
  readonly basis: LinkBasis;
  readonly score: number | null;
};

export type PendingCandidate = {
  readonly a: string;
  readonly b: string;
  readonly match: DedupMatch;
};

export type ListingUnits = {
  /** El aviso que nombra la unidad de cada aviso. */
  readonly unitOf: ReadonlyMap<string, string>;
  /** Los avisos de cada unidad, ordenados por clave. */
  readonly members: ReadonlyMap<string, readonly string[]>;
  readonly links: readonly UnitLink[];
  /** Candidatos sin decisión del owner, entre avisos de unidades distintas. */
  readonly pending: readonly PendingCandidate[];
  /** Pares que el owner descartó y que igual quedaron en la misma unidad. */
  readonly dismissedInside: readonly { a: string; b: string }[];
};

export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** Ordena el par para guardarlo: `a < b`. */
export function orderedPair(
  a: string,
  b: string,
): { readonly a: string; readonly b: string } {
  return a < b ? { a, b } : { a: b, b: a };
}

export function listingUnits(input: {
  readonly keys: readonly string[];
  readonly matches: readonly DedupMatch[];
  /** La última decisión del owner por par. */
  readonly decisions: readonly OwnerMatchDecision[];
}): ListingUnits {
  const known = new Set(input.keys);
  const parent = new Map<string, string>();
  for (const key of input.keys) parent.set(key, key);
  const find = (key: string): string => {
    let root = key;
    while (parent.get(root) !== root) root = parent.get(root)!;
    let node = key;
    while (node !== root) {
      const next = parent.get(node)!;
      parent.set(node, root);
      node = next;
    }
    return root;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) return;
    if (ra < rb) parent.set(rb, ra);
    else parent.set(ra, rb);
  };

  const decisions = new Map<string, OwnerMatchDecision>();
  for (const decision of input.decisions) {
    if (!known.has(decision.a) || !known.has(decision.b)) continue;
    decisions.set(pairKey(decision.a, decision.b), decision);
  }

  const links: UnitLink[] = [];
  const candidates: PendingCandidate[] = [];
  for (const match of input.matches) {
    if (!known.has(match.a) || !known.has(match.b)) continue;
    const decision = decisions.get(pairKey(match.a, match.b));
    if (decision?.decision === "dismissed") continue;
    if (decision?.decision === "confirmed") continue; // abajo, con su base
    if (match.verdict === "affirmed") {
      links.push({
        a: match.a,
        b: match.b,
        basis: "dedup_affirmed",
        score: match.score,
      });
    } else {
      candidates.push({ a: match.a, b: match.b, match });
    }
  }
  const scores = new Map(
    input.matches.map((match) => [pairKey(match.a, match.b), match.score]),
  );
  for (const decision of decisions.values()) {
    if (decision.decision !== "confirmed") continue;
    links.push({
      a: decision.a,
      b: decision.b,
      basis: "owner_confirmed",
      score: scores.get(pairKey(decision.a, decision.b)) ?? null,
    });
  }

  for (const link of links) union(link.a, link.b);

  const members = new Map<string, string[]>();
  const unitOf = new Map<string, string>();
  for (const key of [...input.keys].sort()) {
    const root = find(key);
    unitOf.set(key, root);
    const list = members.get(root);
    if (list === undefined) members.set(root, [key]);
    else list.push(key);
  }

  const dismissedInside = [...decisions.values()]
    .filter(
      (decision) =>
        decision.decision === "dismissed" &&
        find(decision.a) === find(decision.b),
    )
    .map(({ a, b }) => ({ a, b }));

  return {
    unitOf,
    members,
    links,
    pending: candidates.filter(
      (candidate) => find(candidate.a) !== find(candidate.b),
    ),
    dismissedInside,
  };
}
