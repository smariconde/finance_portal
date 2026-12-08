import {
  createDecimalOperations,
  type Dec,
  ONE,
} from "@/modules/numeric/domain/decimal-policy";

import type {
  ListingCurrency,
  Operation,
  PropertyType,
  RealEstatePortal,
} from "./listing-capture";
import type { ListingAge } from "./listing-age";
import type { ListingRevision } from "./listing-revisions";

/**
 * Las señales de historial de una unidad (`listing-price-history-1.0.0`,
 * `docs/real-estate/market-model.md` §6). Una unidad es uno o más avisos de
 * la misma casa (`listing-units-1.0.0`).
 *
 * - **Días publicado** desde el primer avistaje de cualquiera de sus avisos
 *   hasta hoy o, si todos se dieron de baja, hasta la última baja. Es una
 *   cota inferior: el barrido no sabe desde cuándo estaba publicado antes de
 *   verlo, y Remax no publica la fecha (`publishedAt` es `null`). Un aviso
 *   que se vio en el primer barrido del portal lo dice
 *   (`seenSinceCoverageStart`): sus días publicados son «al menos».
 * - **Bajas** dentro de la cadena de cada aviso, en la misma moneda; y una
 *   **republicación** de la misma agencia que vuelve más barata cuenta como
 *   baja. Dos agencias con precios distintos al mismo tiempo no son una baja:
 *   son dispersión (`duplicateSpread`).
 * - **Baja acumulada** `(inicial − actual) / inicial` en la moneda del precio
 *   actual: el inicial es el primer precio publicado en esa moneda.
 * - **Republicaciones**: avisos de la misma agencia en el mismo portal después
 *   del primero.
 * - **Dispersión** `(máx − mín) / mín` entre los precios actuales de los avisos
 *   activos en la misma moneda, con dos o más.
 * - **No visto desde**: la unidad sigue activa pero ningún aviso se vio en los
 *   últimos siete días. No es una baja.
 *
 * `1.1.0` (`F13-11`) suma el instante de la última baja
 * —dentro de una cadena o por republicación más barata—, para marcar lo que
 * bajó desde la visita anterior; el resto sale igual que en `1.0.0`.
 *
 * `1.2.0` (`F13-16`) cuenta los días publicados desde el alta de
 * `listing-age-1.0.0` cuando el aviso trae su número: `listedSince` es la
 * cota superior del alta de la unidad (la de su aviso más viejo) y
 * `daysListedAtMost` sale de la inferior, `null` si alguno de sus avisos no
 * tiene. Sin edad, `listedSince` es el primer avistaje, como en `1.1.0`.
 *
 * `1.3.0` (`F13-29`): una **baja** es de al menos 1 % (`MIN_PRICE_CUT`) —la
 * primera que vio el barrido fue de un dólar— y la última queda entera
 * (`lastPriceCut`: de cuánto a cuánto y cuándo), porque es lo que se muestra.
 * Un cambio menor sigue siendo un cambio de precio (`lastPriceChangeAt`).
 */
export const LISTING_PRICE_HISTORY_VERSION = "listing-price-history-1.3.0";

/** La fracción desde la que una rebaja es una baja y no un retoque. */
export const MIN_PRICE_CUT = "0.01";

export const NOT_SEEN_AFTER_DAYS = 7;

const DAY_MS = 86_400_000;

const decimals = createDecimalOperations(
  (code, message) => new Error(`${code}: ${message}`),
);

export type UnitMember = {
  readonly key: string;
  readonly source: RealEstatePortal;
  readonly firstSeenAt: string;
  readonly lastSeenAt: string;
  /** La cadena completa, de la primera revisión a la última. */
  readonly revisions: readonly ListingRevision[];
  /** Su alta según `listing-age-1.0.0`, si se calculó. */
  readonly age?: ListingAge;
};

export type PricePoint = {
  readonly amount: string;
  readonly currency: ListingCurrency;
};

/** Una baja: de cuánto a cuánto, en la misma moneda, y cuándo se vio. */
export type PriceCut = {
  readonly from: PricePoint;
  readonly to: PricePoint;
  /** Fracción positiva: `(from − to) / from`. */
  readonly fraction: string;
  readonly at: string;
};

export type UnitHistory = {
  readonly version: typeof LISTING_PRICE_HISTORY_VERSION;
  readonly operation: Operation;
  readonly propertyType: PropertyType;
  readonly firstSeenAt: string;
  /** Alta no después de: la de su aviso más viejo, o el primer avistaje. */
  readonly listedSince: string;
  /** Alta después de, o `null` si no hay cota para todos sus avisos. */
  readonly listedAfter: string | null;
  /** Días publicados al menos: desde `listedSince`. */
  readonly daysListed: number;
  /** Días publicados como mucho, o `null` sin cota inferior. */
  readonly daysListedAtMost: number | null;
  readonly seenSinceCoverageStart: boolean;
  readonly removed: boolean;
  readonly activeListings: number;
  /** El precio más bajo pedido hoy entre los avisos activos, o `null`. */
  readonly currentPrice: PricePoint | null;
  readonly initialPrice: PricePoint | null;
  readonly priceCutCount: number;
  /** Fracción positiva cuando bajó; `null` con su motivo. */
  readonly priceCutTotal: string | null;
  readonly priceCutTotalGap: "no_price" | null;
  readonly lastPriceChangeAt: string | null;
  /** La última baja, o `null` sin bajas. */
  readonly lastPriceCut: PriceCut | null;
  readonly relistCount: number;
  /** Agencias distintas que la publican hoy o la publicaron. */
  readonly agencies: number;
  readonly duplicateSpread: string | null;
  readonly lastSeenAt: string;
  readonly notSeenSince: string | null;
};

function publishedPrice(revision: ListingRevision): PricePoint | null {
  const { priceAmount, priceCurrency } = revision.facts;
  if (priceAmount === null || priceCurrency === null) return null;
  return { amount: priceAmount, currency: priceCurrency };
}

const dec = (value: string, path: string): Dec =>
  decimals.parseDecimal(value, path);

/** Lo que bajó de un precio al siguiente, o `null` si no llega a una baja. */
function cutFraction(from: PricePoint, to: PricePoint): string | null {
  const before = dec(from.amount, "from");
  const fraction = decimals.divide(
    before.minus(dec(to.amount, "to")),
    before,
    "cut",
  );
  return fraction.lessThan(dec(MIN_PRICE_CUT, "minCut"))
    ? null
    : decimals.formatDecimal(fraction, "cut");
}

function agencyKey(member: UnitMember): string {
  const agency = member.revisions.at(-1)?.facts.agency ?? null;
  return `${member.source}:${(agency ?? "").trim().toLowerCase()}`;
}

export function unitHistory(input: {
  readonly members: readonly UnitMember[];
  readonly now: string;
  /** El primer avistaje de cualquier aviso del portal: el inicio del barrido. */
  readonly coverageStart: string;
}): UnitHistory {
  const members = [...input.members].sort(
    (x, y) => Date.parse(x.firstSeenAt) - Date.parse(y.firstSeenAt),
  );
  if (members.length === 0) throw new Error("unit_without_listings");

  const firstSeenAt = members[0].firstSeenAt;
  const latestOf = (member: UnitMember) => member.revisions.at(-1)!;
  const active = members.filter(
    (member) => latestOf(member).status === "active",
  );
  const removed = active.length === 0;
  const end = removed
    ? Math.max(
        ...members.map((member) => Date.parse(latestOf(member).observedAt)),
      )
    : Date.parse(input.now);
  const listedSince = members
    .map((member) => member.age?.createdOnOrBefore ?? member.firstSeenAt)
    .reduce((a, b) => (Date.parse(b) < Date.parse(a) ? b : a));
  const afters = members.map((member) => member.age?.createdAfter ?? null);
  const listedAfter = afters.some((after) => after === null)
    ? null
    : (afters as string[]).reduce((a, b) =>
        Date.parse(b) < Date.parse(a) ? b : a,
      );
  const daysListed = Math.max(
    0,
    Math.floor((end - Date.parse(listedSince)) / DAY_MS),
  );
  const daysListedAtMost =
    listedAfter === null
      ? null
      : Math.max(
          daysListed,
          Math.ceil((end - Date.parse(listedAfter)) / DAY_MS),
        );

  // Bajas dentro de cada cadena, en la misma moneda.
  let priceCutCount = 0;
  let lastPriceChangeAt: string | null = null;
  const cuts: PriceCut[] = [];
  const noteCut = (from: PricePoint, to: PricePoint, at: string) => {
    const fraction = cutFraction(from, to);
    if (fraction === null) return;
    priceCutCount += 1;
    cuts.push({ from, to, fraction, at });
  };
  for (const member of members) {
    let previous: PricePoint | null = null;
    for (const revision of member.revisions) {
      const price = publishedPrice(revision);
      if (price === null) continue;
      if (previous !== null && previous.currency === price.currency) {
        const change = dec(price.amount, "price").comparedTo(
          dec(previous.amount, "previous"),
        );
        if (change !== 0) {
          if (
            lastPriceChangeAt === null ||
            Date.parse(revision.observedAt) > Date.parse(lastPriceChangeAt)
          )
            lastPriceChangeAt = revision.observedAt;
          if (change < 0) noteCut(previous, price, revision.observedAt);
        }
      }
      previous = price;
    }
  }

  // Republicaciones: la misma agencia en el mismo portal, después del primero.
  let relistCount = 0;
  const byAgency = new Map<string, UnitMember[]>();
  for (const member of members) {
    const key = agencyKey(member);
    const list = byAgency.get(key);
    if (list === undefined) byAgency.set(key, [member]);
    else list.push(member);
  }
  for (const group of byAgency.values()) {
    for (let index = 1; index < group.length; index += 1) {
      relistCount += 1;
      const before = [...group[index - 1].revisions]
        .reverse()
        .map(publishedPrice)
        .find((price) => price !== null);
      const after = group[index].revisions
        .map(publishedPrice)
        .find((price) => price !== null);
      if (
        before !== undefined &&
        after !== undefined &&
        before !== null &&
        after !== null &&
        before.currency === after.currency &&
        dec(after.amount, "relist").lessThan(dec(before.amount, "before"))
      ) {
        const at = group[index].firstSeenAt;
        noteCut(before, after, at);
        if (
          lastPriceChangeAt === null ||
          Date.parse(at) > Date.parse(lastPriceChangeAt)
        )
          lastPriceChangeAt = at;
      }
    }
  }

  const lastPriceCut =
    cuts.length === 0
      ? null
      : cuts.reduce((a, b) => (Date.parse(b.at) > Date.parse(a.at) ? b : a));

  // Precio actual: el más bajo entre los activos; sin activos, el último visto.
  const currentCandidates = (removed ? members : active)
    .map((member) => publishedPrice(latestOf(member)))
    .filter((price): price is PricePoint => price !== null);
  const mostRecent = [...members]
    .map(latestOf)
    .sort((x, y) => Date.parse(y.observedAt) - Date.parse(x.observedAt))
    .map(publishedPrice)
    .find((price) => price !== null);
  const currency = mostRecent?.currency ?? null;
  const sameCurrency = currentCandidates.filter(
    (price) => price.currency === currency,
  );
  const currentPrice =
    sameCurrency.length === 0
      ? null
      : sameCurrency.reduce((low, price) =>
          dec(price.amount, "p").lessThan(dec(low.amount, "low")) ? price : low,
        );

  let initialPrice: PricePoint | null = null;
  let initialAt = Number.POSITIVE_INFINITY;
  for (const member of members) {
    for (const revision of member.revisions) {
      const price = publishedPrice(revision);
      if (price === null || price.currency !== currency) continue;
      const at = Date.parse(revision.observedAt);
      if (at < initialAt) {
        initialAt = at;
        initialPrice = price;
      }
    }
  }

  let priceCutTotal: string | null = null;
  if (currentPrice !== null && initialPrice !== null) {
    const ratio = decimals.divide(
      dec(currentPrice.amount, "current"),
      dec(initialPrice.amount, "initial"),
      "priceCutTotal",
    );
    priceCutTotal = decimals.formatDecimal(ONE.minus(ratio), "priceCutTotal");
  }

  const activePrices = active
    .map((member) => publishedPrice(latestOf(member)))
    .filter(
      (price): price is PricePoint =>
        price !== null && price.currency === currency,
    );
  let duplicateSpread: string | null = null;
  if (activePrices.length >= 2) {
    const amounts = activePrices.map((price) => dec(price.amount, "spread"));
    const low = amounts.reduce((a, b) => (b.lessThan(a) ? b : a));
    const high = amounts.reduce((a, b) => (b.greaterThan(a) ? b : a));
    duplicateSpread = decimals.formatDecimal(
      decimals.divide(high.minus(low), low, "duplicateSpread"),
      "duplicateSpread",
    );
  }

  const lastSeenAt = members
    .map((member) => member.lastSeenAt)
    .reduce((a, b) => (Date.parse(b) > Date.parse(a) ? b : a));
  const notSeenSince =
    !removed &&
    Date.parse(input.now) - Date.parse(lastSeenAt) >
      NOT_SEEN_AFTER_DAYS * DAY_MS
      ? lastSeenAt
      : null;

  const first = latestOf(members[0]).facts;
  return {
    version: LISTING_PRICE_HISTORY_VERSION,
    operation: first.operation,
    propertyType: first.propertyType,
    firstSeenAt,
    listedSince,
    listedAfter,
    daysListed,
    daysListedAtMost,
    seenSinceCoverageStart:
      Date.parse(firstSeenAt) - Date.parse(input.coverageStart) < DAY_MS,
    removed,
    activeListings: active.length,
    currentPrice,
    initialPrice,
    priceCutCount,
    priceCutTotal,
    priceCutTotalGap: priceCutTotal === null ? "no_price" : null,
    lastPriceChangeAt,
    lastPriceCut,
    relistCount,
    agencies: byAgency.size,
    duplicateSpread,
    lastSeenAt,
    notSeenSince,
  };
}

/**
 * Aviso estancado: días publicado arriba del p75 de su segmento (operación ×
 * tipo, en la ciudad) y sin cambio de precio. Sin al menos 30 unidades
 * activas en el segmento, o con menos de 60 días de barrido, no hay p75 que
 * signifique algo y la señal es `null` con su motivo.
 */
export const STALE_MIN_UNITS = 30;
export const STALE_MIN_COVERAGE_DAYS = 60;

export type Staleness =
  | { readonly stale: boolean; readonly p75Days: number; readonly n: number }
  | {
      readonly stale: null;
      readonly reason: "coverage_too_short" | "segment_too_small";
      readonly n: number;
    };

export function staleness(input: {
  readonly units: readonly UnitHistory[];
  readonly now: string;
  readonly coverageStart: string;
}): (unit: UnitHistory) => Staleness {
  const coverageDays =
    (Date.parse(input.now) - Date.parse(input.coverageStart)) / DAY_MS;
  const bySegment = new Map<string, number[]>();
  for (const unit of input.units) {
    if (unit.removed) continue;
    const key = `${unit.operation}:${unit.propertyType}`;
    const list = bySegment.get(key);
    if (list === undefined) bySegment.set(key, [unit.daysListed]);
    else list.push(unit.daysListed);
  }
  const p75 = new Map<string, number>();
  for (const [key, days] of bySegment) {
    const sorted = [...days].sort((a, b) => a - b);
    // Percentil por rango más cercano: un día publicado de los observados.
    p75.set(key, sorted[Math.ceil(0.75 * sorted.length) - 1]);
  }
  return (unit) => {
    const key = `${unit.operation}:${unit.propertyType}`;
    const n = bySegment.get(key)?.length ?? 0;
    if (coverageDays < STALE_MIN_COVERAGE_DAYS)
      return { stale: null, reason: "coverage_too_short", n };
    if (n < STALE_MIN_UNITS)
      return { stale: null, reason: "segment_too_small", n };
    const p75Days = p75.get(key)!;
    return {
      stale:
        !unit.removed &&
        unit.daysListed > p75Days &&
        unit.lastPriceChangeAt === null,
      p75Days,
      n,
    };
  };
}
