import {
  createDecimalOperations,
  HUNDRED,
  sum,
  ZERO,
  type Dec,
} from "@/modules/numeric/domain/decimal-policy";
import { addCalendarYears } from "@/modules/temporal/domain/calendar-date";

import { competes, type CatalogRow } from "./fixed-income-catalog";
import type { OperatingCurrency } from "./wealth-holder";
import {
  isArgentine,
  isArgentineClass,
  PLAN_CLASSES,
  planClassOf,
  targetOf,
  type PlanClass,
  type WealthPolicy,
} from "./wealth-policy";
import type { WealthPortfolio } from "./wealth-portfolio";

/**
 * Objetivo contra realidad y a dónde va un aporte (`contribution-router-1.0.0`,
 * `F16-05`, ADR 0093 §6). Es determinístico: completa la reserva, después achica la
 * distancia más grande al objetivo, sin vender y sin pasar un límite. Lo que no
 * tiene lugar se dice; nunca se fuerza. No elige una ON ni mira rendimientos.
 */
export const CONTRIBUTION_ROUTER_VERSION = "contribution-router-1.0.0";

const { parseDecimal, divide, toFixedScale } = createDecimalOperations(
  (code, message) => new Error(`${code}: ${message}`),
);
const PATH = "contribution-router";
const parse = (value: string) => parseDecimal(value, PATH);
const cents = (value: Dec) => toFixedScale(value, 2, PATH);
const min = (a: Dec, b: Dec) => (a.lessThan(b) ? a : b);
const positive = (value: Dec) => (value.greaterThan(ZERO) ? value : ZERO);
const share = (value: Dec, whole: Dec) =>
  whole.greaterThan(ZERO)
    ? toFixedScale(divide(value, whole, PATH).times(HUNDRED), 1, PATH)
    : "0.0";
const portion = (percent: Dec, whole: Dec) =>
  divide(whole.times(percent), HUNDRED, PATH);

export type PlanBlock =
  /** Falta leer una cuenta: los porcentajes serían de otra cartera. */
  "partial" | "no_rate" | "no_reading";

export type PlanClassStatus = {
  readonly key: PlanClass;
  readonly targetPercent: string;
  readonly bandPoints: string | null;
  readonly percent: string;
  readonly valueUsd: string;
  /** `null` sin banda declarada. */
  readonly state: "below" | "within" | "above" | null;
};
export type PlanLimit = {
  readonly kind: "argentina" | "issuer" | "sector" | "reserve";
  /** El emisor o el sector más cargado. */
  readonly name: string | null;
  /** Porcentaje de la cartera; en la reserva, dólares. */
  readonly now: string;
  readonly limit: string;
  readonly broken: boolean;
};
export type PlanRung = {
  readonly fromYears: number;
  readonly untilYears: number;
  readonly valueUsd: string;
  readonly count: number;
};
export type PlanStatus = {
  readonly totalUsd: string;
  readonly classes: readonly PlanClassStatus[];
  /** Lo que no entra en ninguna clase del plan. */
  readonly outsideUsd: string;
  readonly limits: readonly PlanLimit[];
  readonly rungs: readonly PlanRung[];
  /** ON sin emisor, sector o vencimiento conocido: los límites no las ven. */
  readonly unknownNotes: readonly string[];
};

type Reading = {
  readonly total: Dec;
  readonly byClass: ReadonlyMap<PlanClass, Dec>;
  readonly outside: Dec;
  readonly argentina: Dec;
  readonly issuers: ReadonlyMap<string, Dec>;
  readonly sectors: ReadonlyMap<string, Dec>;
  readonly rungs: readonly { value: Dec; count: number }[];
  readonly unknownNotes: readonly string[];
};

function blockOf(portfolio: WealthPortfolio): PlanBlock | null {
  if (portfolio.partial) return "partial";
  if (portfolio.rate === null) return "no_rate";
  return portfolio.totalUsd === null ? "no_reading" : null;
}

/** En qué escalón vence: el primero que llega hasta esa fecha; `-1`, ninguno. */
const rungOf = (maturity: string, on: string, years: readonly number[]) =>
  maturity <= on
    ? -1
    : years.findIndex((year) => maturity <= addCalendarYears(on, year));

function read(
  portfolio: WealthPortfolio,
  policy: WealthPolicy,
  on: string,
): Reading {
  const byClass = new Map<PlanClass, Dec>(
    PLAN_CLASSES.map((key) => [key, ZERO]),
  );
  const issuers = new Map<string, Dec>();
  const sectors = new Map<string, Dec>();
  const rungs = policy.ladderYears.map(() => ({ value: ZERO, count: 0 }));
  const unknown: string[] = [];
  let outside = ZERO;
  let argentina = ZERO;
  const add = <K>(map: Map<K, Dec>, key: K, value: Dec) =>
    map.set(key, (map.get(key) ?? ZERO).plus(value));
  add(byClass, "liquidity", parse(portfolio.cash.totalUsd ?? "0"));
  for (const holding of portfolio.holdings) {
    const value = parse(holding.valueUsd ?? "0");
    const key = planClassOf(holding.assetClass);
    if (key === null) outside = outside.plus(value);
    else add(byClass, key, value);
    if (isArgentine(holding.assetClass)) argentina = argentina.plus(value);
    if (holding.assetClass !== "corporate_bond") continue;
    const { issuer, sector, maturityDate } = holding;
    if (issuer !== null) add(issuers, issuer, value);
    if (sector !== null) add(sectors, sector, value);
    const rung =
      maturityDate === null
        ? undefined
        : rungs[rungOf(maturityDate, on, policy.ladderYears)];
    if (rung !== undefined) {
      rung.value = rung.value.plus(value);
      rung.count += 1;
    }
    if (
      (issuer === null && policy.issuerCapPercent !== null) ||
      (sector === null && policy.sectorCapPercent !== null) ||
      (maturityDate === null && rungs.length > 0)
    ) {
      unknown.push(holding.symbol);
    }
  }
  return {
    total: sum([...byClass.values(), outside]),
    byClass,
    outside,
    argentina,
    issuers,
    sectors,
    rungs,
    unknownNotes: unknown.sort(),
  };
}

export function readPlanStatus(input: {
  readonly portfolio: WealthPortfolio;
  readonly policy: WealthPolicy;
  readonly on: string;
}): { readonly blocked: PlanBlock } | PlanStatus {
  const { portfolio, policy, on } = input;
  const blocked = blockOf(portfolio);
  if (blocked !== null) return { blocked };
  const reading = read(portfolio, policy, on);
  const { total } = reading;
  const exact = (value: Dec) =>
    total.greaterThan(ZERO) ? divide(value, total, PATH).times(HUNDRED) : ZERO;
  const largest = (map: ReadonlyMap<string, Dec>) =>
    [...map].sort(
      ([a, x], [b, y]) => y.comparedTo(x) || a.localeCompare(b),
    )[0] ?? null;
  const cap = (
    kind: PlanLimit["kind"],
    limit: string | null,
    entry: readonly [string | null, Dec],
  ): PlanLimit[] =>
    limit === null
      ? []
      : [
          {
            kind,
            name: entry[0],
            now: share(entry[1], total),
            limit,
            broken: exact(entry[1]).greaterThan(parse(limit)),
          },
        ];
  const liquidity = reading.byClass.get("liquidity")!;
  return {
    totalUsd: cents(total),
    classes: PLAN_CLASSES.flatMap((key): PlanClassStatus[] => {
      const row = policy.classes.find((entry) => entry.key === key);
      const value = reading.byClass.get(key)!;
      if (row === undefined && value.isZero()) return [];
      const bandPoints = row?.bandPoints ?? null;
      const gap = exact(value).minus(targetOf(policy, key));
      return [
        {
          key,
          targetPercent: row?.targetPercent ?? "0",
          bandPoints,
          percent: share(value, total),
          valueUsd: cents(value),
          state:
            bandPoints === null || total.isZero()
              ? null
              : gap.abs().lessThanOrEqualTo(parse(bandPoints))
                ? "within"
                : gap.greaterThan(ZERO)
                  ? "above"
                  : "below",
        },
      ];
    }),
    outsideUsd: cents(reading.outside),
    limits: [
      ...(policy.reserveUsd === null
        ? []
        : [
            {
              kind: "reserve" as const,
              name: null,
              now: cents(liquidity),
              limit: policy.reserveUsd,
              broken: liquidity.lessThan(parse(policy.reserveUsd)),
            },
          ]),
      ...cap("argentina", policy.argentinaCapPercent, [
        null,
        reading.argentina,
      ]),
      ...cap(
        "issuer",
        policy.issuerCapPercent,
        largest(reading.issuers) ?? [null, ZERO],
      ),
      ...cap(
        "sector",
        policy.sectorCapPercent,
        largest(reading.sectors) ?? [null, ZERO],
      ),
    ],
    rungs: reading.rungs.map(({ value, count }, index) => ({
      fromYears: policy.ladderYears[index - 1] ?? 0,
      untilYears: policy.ladderYears[index]!,
      valueUsd: cents(value),
      count,
    })),
    unknownNotes: reading.unknownNotes,
  };
}

export const CONTRIBUTION_SOURCES = ["new", "in_account"] as const;
export type Contribution = {
  readonly amount: string;
  readonly currency: OperatingCurrency;
  /** Un cobro ya está en el saldo: sumarlo de nuevo lo contaría dos veces. */
  readonly source: (typeof CONTRIBUTION_SOURCES)[number];
};

export type RouteLimit =
  "argentina" | "issuer_or_sector" | "no_candidates" | "minimum";

export type NoteCandidate = {
  readonly symbol: string;
  readonly issuer: string | null;
  readonly sector: string | null;
  readonly maturityDate: string;
  readonly tir: string;
  /** Cuánto más entra de ese emisor sin pasar un tope; `null` sin topes. */
  readonly roomUsd: string | null;
};
export type NoteGuide = {
  /** `null` si todavía no se leyó un catálogo de ON. */
  readonly rungs:
    | readonly {
        readonly fromYears: number | null;
        readonly untilYears: number | null;
        readonly heldUsd: string;
        /** El que menos tiene: ahí va primero. */
        readonly emptiest: boolean;
        readonly candidates: readonly NoteCandidate[];
      }[]
    | null;
  /** Emisiones comparables que un tope deja afuera. */
  readonly overLimit: number;
};

export type RouteLine = {
  readonly key: PlanClass;
  readonly amountUsd: string;
  /** Lo mismo en la moneda del aporte. */
  readonly amount: string;
  readonly reason: "reserve" | "distance" | "reserve_and_distance";
  readonly beforePercent: string;
  readonly afterPercent: string;
  readonly targetPercent: string;
  /** Sólo si la política lo declaró. */
  readonly instrument: {
    readonly symbol: string;
    /** Unidades enteras al último precio leído; `null` si no se tiene. */
    readonly units: string | null;
  } | null;
};
export type ContributionRoute = {
  readonly amountUsd: string;
  readonly totalAfterUsd: string;
  readonly rate: { readonly value: string; readonly on: string };
  /** Las cuentas que operan en esa moneda. */
  readonly accounts: readonly string[];
  readonly lines: readonly RouteLine[];
  readonly left: { readonly amountUsd: string; readonly amount: string } | null;
  readonly limits: readonly RouteLimit[];
  readonly notes: NoteGuide | null;
};
export type RouteBlock = PlanBlock | "no_account" | "not_enough_cash";

type Gaps = ReadonlyMap<PlanClass, Dec>;

/**
 * Reparte achicando siempre la distancia más grande, hasta igualarla con la que
 * sigue. Nadie recibe más que lo que le falta.
 */
function level(gaps: Gaps, budget: Dec): Map<PlanClass, Dec> {
  const sorted = [...gaps]
    .filter(([, gap]) => gap.greaterThan(ZERO))
    .sort(
      ([a, x], [b, y]) =>
        y.comparedTo(x) || PLAN_CLASSES.indexOf(a) - PLAN_CLASSES.indexOf(b),
    );
  if (sum(sorted.map(([, gap]) => gap)).lessThanOrEqualTo(budget)) {
    return new Map(sorted);
  }
  let water = ZERO;
  for (let count = 1; count <= sorted.length; count += 1) {
    const used = sum(sorted.slice(0, count).map(([, gap]) => gap));
    water = divide(used.minus(budget), parse(String(count)), PATH);
    const next = sorted[count]?.[1];
    if (next === undefined || water.greaterThanOrEqualTo(next)) break;
  }
  return new Map(
    sorted.flatMap(([key, gap]): [PlanClass, Dec][] => {
      const amount = gap.minus(water);
      return amount.greaterThan(ZERO) ? [[key, amount]] : [];
    }),
  );
}
const totalOf = (amounts: ReadonlyMap<PlanClass, Dec>) =>
  sum([...amounts.values()]);

function guideNotes(input: {
  readonly rows: readonly CatalogRow[] | null;
  readonly reading: Reading;
  readonly policy: WealthPolicy;
  readonly on: string;
  readonly after: Dec;
}): { readonly guide: NoteGuide; readonly capacity: Dec | null } {
  const { rows, reading, policy, on, after } = input;
  if (rows === null) {
    return { guide: { rungs: null, overLimit: 0 }, capacity: null };
  }
  const { issuerCapPercent, sectorCapPercent, ladderYears } = policy;
  const roomIn = (
    cap: string | null,
    held: ReadonlyMap<string, Dec>,
    name: string | null,
  ): Dec | null =>
    cap === null
      ? null
      : name === null
        ? ZERO // Sin el dato no se puede decir que entra.
        : positive(portion(parse(cap), after).minus(held.get(name) ?? ZERO));
  const least = parse(policy.minimumUsd ?? "0.01");
  const passing: { rung: number; row: CatalogRow; room: Dec | null }[] = [];
  const issuerRooms = new Map<string, { sector: string | null; room: Dec }>();
  let overLimit = 0;
  for (const row of rows) {
    if (!competes(row) || row.maturityDate === null) continue;
    const rung =
      ladderYears.length === 0 ? 0 : rungOf(row.maturityDate, on, ladderYears);
    if (rung === -1) continue;
    const byIssuer = roomIn(issuerCapPercent, reading.issuers, row.issuer);
    const bySector = roomIn(sectorCapPercent, reading.sectors, row.sector);
    const room =
      byIssuer === null
        ? bySector
        : bySector === null
          ? byIssuer
          : min(byIssuer, bySector);
    if (room !== null && room.lessThan(least)) {
      overLimit += 1;
      continue;
    }
    passing.push({ rung, row, room });
    if (room !== null) {
      issuerRooms.set(row.issuer ?? row.symbol, { sector: row.sector, room });
    }
  }
  let capacity: Dec | null = null;
  if (passing.length === 0) capacity = ZERO;
  else if (issuerCapPercent !== null || sectorCapPercent !== null) {
    const bySector = new Map<string, Dec>();
    for (const { sector, room } of issuerRooms.values()) {
      const key = sector ?? "";
      bySector.set(key, (bySector.get(key) ?? ZERO).plus(room));
    }
    capacity = sum(
      [...bySector].map(([sector, rooms]) => {
        const room = roomIn(sectorCapPercent, reading.sectors, sector);
        return room === null ? rooms : min(rooms, room);
      }),
    );
  }
  const candidatesOf = (rung: number): NoteCandidate[] =>
    passing
      .filter((entry) => entry.rung === rung)
      .map(({ row, room }) => ({
        symbol: row.symbol,
        issuer: row.issuer,
        sector: row.sector,
        maturityDate: row.maturityDate!,
        tir: row.reading!.tir,
        roomUsd: room === null ? null : cents(room),
      }))
      // Por vencimiento, nunca por rendimiento.
      .sort(
        (a, b) =>
          a.maturityDate.localeCompare(b.maturityDate) ||
          a.symbol.localeCompare(b.symbol),
      );
  const emptiest = reading.rungs.reduce(
    (best, rung, index) =>
      rung.value.lessThan(reading.rungs[best]!.value) ? index : best,
    0,
  );
  return {
    capacity,
    guide: {
      overLimit,
      rungs:
        ladderYears.length === 0
          ? [
              {
                fromYears: null,
                untilYears: null,
                heldUsd: cents(reading.byClass.get("corporate_bond")!),
                emptiest: false,
                candidates: candidatesOf(0),
              },
            ]
          : reading.rungs.map(({ value }, index) => ({
              fromYears: ladderYears[index - 1] ?? 0,
              untilYears: ladderYears[index]!,
              heldUsd: cents(value),
              emptiest: index === emptiest,
              candidates: candidatesOf(index),
            })),
    },
  };
}

/** Qué escalón está vacío y qué emisiones lo llenan, sin un aporte de por medio. */
export function readNoteLadder(input: {
  readonly portfolio: WealthPortfolio;
  readonly policy: WealthPolicy;
  readonly notes: readonly CatalogRow[] | null;
  readonly on: string;
}): { readonly blocked: PlanBlock } | NoteGuide {
  const { portfolio, policy, notes, on } = input;
  const blocked = blockOf(portfolio);
  if (blocked !== null) return { blocked };
  const reading = read(portfolio, policy, on);
  return guideNotes({ rows: notes, reading, policy, on, after: reading.total })
    .guide;
}

export function routeContribution(input: {
  readonly portfolio: WealthPortfolio;
  readonly policy: WealthPolicy;
  readonly holders: readonly {
    readonly holderId: string;
    readonly name: string;
    readonly currency: OperatingCurrency;
  }[];
  /** Las ON en dólares del catálogo; `null` si nunca se leyó. */
  readonly notes: readonly CatalogRow[] | null;
  readonly contribution: Contribution;
  readonly on: string;
}): { readonly blocked: RouteBlock } | ContributionRoute {
  const { portfolio, policy, contribution, on } = input;
  const blocked = blockOf(portfolio);
  if (blocked !== null) return { blocked };
  const amount = parse(contribution.amount);
  const inAccount = contribution.source === "in_account";
  let accounts = input.holders.filter(
    ({ currency }) => currency === contribution.currency,
  );
  if (accounts.length === 0) return { blocked: "no_account" };
  if (inAccount) {
    accounts = accounts.filter(({ holderId }) => {
      const reading = portfolio.accounts.find(
        (account) => account.holderId === holderId,
      );
      const cash =
        contribution.currency === "ARS" ? reading?.cashArs : reading?.cashUsd;
      return parse(cash ?? "0").greaterThanOrEqualTo(amount);
    });
    if (accounts.length === 0) return { blocked: "not_enough_cash" };
  }
  const rate = portfolio.rate!;
  const perUsd = contribution.currency === "USD" ? null : parse(rate.value);
  const budget = perUsd === null ? amount : divide(amount, perUsd, PATH);
  const toCurrency = (usd: Dec) => (perUsd === null ? usd : usd.times(perUsd));
  const toUsd = (value: Dec) =>
    perUsd === null ? value : divide(value, perUsd, PATH);

  const reading = read(portfolio, policy, on);
  const after = inAccount ? reading.total : reading.total.plus(budget);
  const current = new Map(reading.byClass);
  if (inAccount) {
    current.set("liquidity", current.get("liquidity")!.minus(budget));
  }
  const limits = new Set<RouteLimit>();
  const reserve =
    policy.reserveUsd === null
      ? ZERO
      : min(
          budget,
          positive(parse(policy.reserveUsd).minus(current.get("liquidity")!)),
        );
  const rest = budget.minus(reserve);
  const gaps = new Map(
    PLAN_CLASSES.map((key): [PlanClass, Dec] => {
      const held = current.get(key)!.plus(key === "liquidity" ? reserve : ZERO);
      return [key, positive(portion(targetOf(policy, key), after).minus(held))];
    }),
  );
  const { guide, capacity } = guideNotes({
    rows: input.notes,
    reading,
    policy,
    on,
    after,
  });
  const argentinaRoom =
    policy.argentinaCapPercent === null
      ? null
      : positive(
          portion(parse(policy.argentinaCapPercent), after).minus(
            reading.argentina,
          ),
        );

  const without = (from: Gaps, drop: (key: PlanClass) => boolean): Gaps =>
    new Map([...from].filter(([key]) => !drop(key)));
  /** Nivela y, si las ON no tienen dónde ir, pasa lo que sobra a las demás. */
  const fill = (from: Gaps, money: Dec): Map<PlanClass, Dec> => {
    const amounts = level(from, money);
    const notes = amounts.get("corporate_bond");
    if (
      capacity === null ||
      notes === undefined ||
      notes.lessThanOrEqualTo(capacity)
    ) {
      return amounts;
    }
    limits.add(
      capacity.isZero() && guide.overLimit === 0
        ? "no_candidates"
        : "issuer_or_sector",
    );
    const others = level(
      without(from, (key) => key === "corporate_bond"),
      money.minus(capacity),
    );
    if (capacity.greaterThan(ZERO)) others.set("corporate_bond", capacity);
    return others;
  };
  const allocate = (from: Gaps): Map<PlanClass, Dec> => {
    const amounts = fill(from, rest);
    const local = without(from, (key) => !isArgentineClass(key));
    const exposed = sum(
      [...amounts].flatMap(([key, value]) =>
        isArgentineClass(key) ? [value] : [],
      ),
    );
    if (argentinaRoom === null || exposed.lessThanOrEqualTo(argentinaRoom)) {
      return amounts;
    }
    limits.add("argentina");
    const inside = fill(local, argentinaRoom);
    return new Map([
      ...inside,
      ...level(without(from, isArgentineClass), rest.minus(totalOf(inside))),
    ]);
  };

  // Una compra por debajo del mínimo no se hace: su plata va a las otras clases.
  const least = parse(policy.minimumUsd ?? "0");
  let open: Gaps = gaps;
  let amounts = allocate(open);
  for (;;) {
    const small = [...amounts]
      .filter(([key, value]) => key !== "liquidity" && value.lessThan(least))
      .sort(
        ([a, x], [b, y]) =>
          x.comparedTo(y) || PLAN_CLASSES.indexOf(b) - PLAN_CLASSES.indexOf(a),
      )[0];
    if (small === undefined) break;
    limits.add("minimum");
    open = without(open, (key) => key === small[0]);
    amounts = allocate(open);
  }

  if (reserve.greaterThan(ZERO)) {
    amounts.set("liquidity", (amounts.get("liquidity") ?? ZERO).plus(reserve));
  }
  // Se redondea en la moneda del aporte y hacia abajo, para que sume lo que se
  // escribió; el centavo que queda va a la línea más grande.
  const floor = (value: Dec) => value.times(HUNDRED).floor().div(HUNDRED);
  const rounded = new Map(
    [...amounts].map(([key, value]): [PlanClass, Dec] => [
      key,
      floor(toCurrency(value)),
    ]),
  );
  const left = floor(
    positive(toCurrency(budget.minus(totalOf(amounts)))).plus(
      parse("0.000001"),
    ),
  );
  const loose = amount.minus(left).minus(totalOf(rounded));
  const biggest = [...rounded].sort(([, x], [, y]) => y.comparedTo(x))[0];
  if (biggest !== undefined) rounded.set(biggest[0], biggest[1].plus(loose));

  const lines = PLAN_CLASSES.flatMap((key): RouteLine[] => {
    const money = rounded.get(key);
    if (money === undefined || !money.greaterThan(ZERO)) return [];
    const value = toUsd(money);
    const declared = policy.classes.find((row) => row.key === key);
    const symbol = declared?.instrument ?? null;
    const held =
      symbol === null
        ? undefined
        : portfolio.holdings.find(
            (row) =>
              row.symbol === symbol && planClassOf(row.assetClass) === key,
          );
    const unit =
      held === undefined || held.valueUsd === null || Number(held.quantity) <= 0
        ? null
        : divide(parse(held.valueUsd), parse(held.quantity), PATH);
    const before = current.get(key)!;
    return [
      {
        key,
        amountUsd: cents(value),
        amount: cents(money),
        reason:
          key !== "liquidity" || reserve.isZero()
            ? "distance"
            : value.minus(reserve).greaterThan(parse("0.01"))
              ? "reserve_and_distance"
              : "reserve",
        beforePercent: share(reading.byClass.get(key)!, reading.total),
        afterPercent: share(before.plus(value), after),
        targetPercent: declared?.targetPercent ?? "0",
        instrument:
          symbol === null
            ? null
            : {
                symbol,
                units:
                  unit === null || !unit.greaterThan(ZERO)
                    ? null
                    : toFixedScale(divide(value, unit, PATH).floor(), 0, PATH),
              },
      },
    ];
  });
  return {
    amountUsd: cents(budget),
    totalAfterUsd: cents(after),
    rate,
    accounts: accounts.map(({ name }) => name),
    lines,
    left: left.greaterThan(ZERO)
      ? { amountUsd: cents(toUsd(left)), amount: cents(left) }
      : null,
    limits: [...limits],
    notes:
      lines.some(({ key }) => key === "corporate_bond") ||
      limits.has("issuer_or_sector") ||
      limits.has("no_candidates")
        ? guide
        : null,
  };
}
