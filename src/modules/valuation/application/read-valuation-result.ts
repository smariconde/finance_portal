import { loadRunFx } from "./market-fx";
import { baseFiscalYearEndOf } from "../domain/valuation-input";
import { securityTickersAt } from "@/modules/identity/domain/resolve-identity";
import {
  cedearPesoValue,
  type CedearPesoValue,
} from "../domain/cedear-peso-value";
import type { CedearRegistryRepository } from "@/modules/cedears/application/cedear-registry-repository";
import { CEDEAR_DEPOSITARIES } from "@/modules/cedears/domain/cedear-depositaries";
import type { StoredCedearRegistry } from "@/modules/cedears/domain/plan-cedear-registry";
import {
  CEDEAR_ACCESS_RULE_VERSION,
  resolveCedearAccess,
} from "@/modules/cedears/domain/resolve-cedear-access";
import type {
  DepositaryProgram,
  IdentityGraph,
} from "@/modules/identity/domain/identity-graph";
import type { PointInTimeQuery } from "@/modules/temporal/domain/point-in-time-query";
import {
  isEffectiveAt,
  isKnownAt,
  type TemporalVersion,
} from "@/modules/temporal/domain/temporal-version";
import type { PriceRepository } from "@/modules/prices/application/price-repository";
import type { UniverseRepository } from "@/modules/universe/application/universe-repository";
import { SP500_INDEX_ID } from "@/modules/universe/application/live-universe-source";

import {
  cedearEquivalent,
  type CedearEquivalent,
} from "../domain/cedear-equivalent";
import {
  judgePlausibility,
  type DriverPlausibility,
  type StoredMarketExpectations,
} from "../domain/market-expectations";
import {
  compareWithMarketPrice,
  MARKET_PRICE_COMPARISON_VERSION,
  marketImpliedContext,
  marketImpliedExpectations,
  valuePerListedUnit,
  type MarketClose,
  type MarketImplied,
  type MarketImpliedContext,
  type MarketPriceComparison,
} from "../domain/market-implied";
import {
  valuationTickerSchema,
  type ValuationJob,
} from "../domain/valuation-job";
import {
  companyTrajectory,
  type CompanyTrajectory,
} from "../domain/company-trajectory";
import { valuationRunSchema, type ValuationRun } from "../domain/valuation-run";
import {
  excessReturnRunSchema,
  type ExcessReturnRun,
} from "../domain/excess-return-run";
import { divide, parseDecimal, ZERO } from "../domain/decimal-policy";
import {
  readAnnualFundamentals,
  type CompanyAssessmentDependencies,
} from "./assess-company";
import { issuerFactsAt } from "./issuer-facts";
import type { MarketExpectationsRepository } from "./market-expectations-repository";
import { readPeerContext } from "./read-peer-context";
import {
  profileOfFcffRun,
  profileOfFinancialRun,
} from "./build-company-profile";
import type { CompanyProfile } from "../domain/company-profile";
import {
  historicalPeBand,
  type HistoricalPeBand,
} from "../domain/historical-pe-band";
import { subtractDays } from "@/modules/temporal/domain/calendar-date";
import type { PeerContext } from "../domain/peer-context";
import type { ClassificationRepository } from "@/modules/classification/application/classification-repository";
import type { ValuationRunRepository } from "./valuation-run-repository";
import {
  VALUATION_HISTORY_LIMIT,
  type ValuationJobStore,
} from "./valuation-job-store";

/**
 * El resultado de un ticker sobre una empresa real (`F6-03`).
 *
 * La corrida que se muestra es la última que un job del ticker registró. Si un
 * job más nuevo terminó sin corrida —un hueco con nombre—, se dice al lado: la
 * corrida anterior no se oculta, pero tampoco se presenta como la vigente sin
 * aviso. Sólo lee: refrescar es volver a encolar (ADR 0047).
 *
 * La identidad se lee **al corte de la corrida**, con versiones cerradas
 * incluidas: un nombre o un ticker posterior no se cuela en el encabezado de
 * una corrida anterior (`TM-06`).
 */
export type ValuationResultSubject = {
  readonly legalName: string;
  readonly jurisdiction: string | null;
  readonly mic: string | null;
  readonly symbol: string | null;
  readonly cik: string | null;
};

/**
 * Acceso por CEDEAR a la security valuada (`F6-04`), al corte de la corrida.
 *
 * Sale del registro de `F7-03` y nunca entra al snapshot: el CEDEAR es otro
 * instrumento, y la valuación corre sobre la subyacente. Lleva lo que se
 * muestra —depositario, estado, ISIN, código de Caja, ratio y desde cuándo se
 * lo conoce— y ningún ID interno.
 */
export type ValuationResultCedearProgram = {
  readonly bymaSymbol: string | null;
  readonly pesos: CedearPesoValue;
  readonly depositaryName: string | null;
  readonly status: DepositaryProgram["status"];
  readonly investorScope: string | null;
  readonly cedearIsin: string | null;
  readonly cajaValoresCode: string | null;
  readonly programSeenAt: string;
  readonly ratio: {
    readonly depositaryUnits: string;
    readonly underlyingUnits: string;
    readonly availableAt: string;
  } | null;
  readonly equivalent: CedearEquivalent;
};

export type ValuationResultCedear = {
  readonly rule: typeof CEDEAR_ACCESS_RULE_VERSION;
} & (
  | {
      readonly status: "program";
      readonly programs: readonly ValuationResultCedearProgram[];
    }
  | {
      readonly status: "none_known";
      readonly reason: "no_program_recorded" | "not_effective_at_cutoff";
    }
);

/**
 * El precio contra el valor (`F6-09`, ADR 0048): el cierre crudo al `as_of`
 * de la corrida, lo que ese precio exige de cada driver y contra qué leerlo.
 * Sale de la serie guardada y de la propia corrida; nada entra al snapshot.
 */
export type ValuationResultMarket = {
  readonly comparison: MarketPriceComparison;
  readonly implied: MarketImplied;
  readonly context: MarketImpliedContext;
  /**
   * El último cierre guardado cuando es posterior al corte: la corrida no lo
   * vio, y compararlo con su valor mezclaría dos fechas. Se muestra al lado.
   */
  readonly latestClose: MarketClose | null;
  /**
   * La lectura de la IA sobre el 10-K del año base de la corrida (`F6-11`), y
   * dónde cae lo que exige el precio en sus escalas. `null` si nadie la pidió.
   */
  readonly reading: {
    readonly stored: StoredMarketExpectations;
    readonly plausibility: readonly DriverPlausibility[];
  } | null;
};

export type ValuationResultJob = {
  readonly knownAt: string;
  readonly finishedAt: string | null;
};

export type ValuationResultNewerGap = ValuationResultJob & {
  readonly gap: ValuationJob["gap"];
  readonly assetProfile: ValuationJob["assetProfile"];
  readonly unsupportedReason: ValuationJob["unsupportedReason"];
  readonly snapshotGap: ValuationJob["snapshotGap"];
  readonly reitAffoAccessionNumber: string | null;
  /** Por qué un ticker fuera del grafo no entró (`F6-33`). */
  readonly identityRefusal: ValuationJob["identityRefusal"];
  /** Qué bajó y auditó (`F6-05`): estados y códigos, sin IDs. */
  readonly dataStep: ValuationJob["dataStep"];
  /** Qué le preguntó a la IA (`F6-13`): estados y códigos, sin IDs. */
  readonly qualitativeStep: ValuationJob["qualitativeStep"];
};

export type ValuationResultReading =
  /** Ningún job del ticker terminó todavía. */
  | { readonly state: "not_requested"; readonly ticker: string }
  /** Hubo jobs, ninguno registró una corrida: el último dice por qué. */
  | {
      readonly state: "no_run";
      readonly ticker: string;
      readonly latest: ValuationResultNewerGap;
    }
  /** La corrida registrada no es FCFF: esta superficie no la lee. */
  | {
      readonly state: "unsupported_run";
      readonly ticker: string;
      readonly job: ValuationResultJob;
    }
  | {
      readonly state: "financial_run";
      readonly ticker: string;
      readonly run: ExcessReturnRun;
      readonly job: ValuationResultJob;
      readonly newerGap: ValuationResultNewerGap | null;
      readonly subject: ValuationResultSubject | null;
      /** El acceso por CEDEAR al corte, con su valor en USD y en pesos. */
      readonly cedear: ValuationResultCedear;
      readonly market: {
        readonly close: {
          readonly marketDate: string;
          readonly close: string;
          readonly currency: string;
        } | null;
        readonly comparable: boolean;
        readonly priceToValue: string | null;
        readonly reason:
          | "missing_close"
          | "currency_mismatch"
          | "split_after_share_basis"
          | "non_positive_value"
          | "non_positive_close"
          | null;
      };
      readonly profile: CompanyProfile;
      readonly trajectory: CompanyTrajectory | null;
    }
  | {
      readonly state: "run";
      readonly ticker: string;
      readonly run: ValuationRun;
      readonly job: ValuationResultJob;
      readonly newerGap: ValuationResultNewerGap | null;
      readonly subject: ValuationResultSubject | null;
      readonly cedear: ValuationResultCedear;
      readonly market: ValuationResultMarket;
      /**
       * Cómo venía la empresa (`F6-17`): la serie anual reportada al corte de
       * la corrida. `null` cuando la empresa no tiene fundamentals ingeridos.
       */
      readonly trajectory: CompanyTrajectory | null;
      /** La brecha frente a lo demás que se valuó (`F6-19`). */
      readonly peers: PeerContext;
      readonly profile: CompanyProfile;
      readonly peBand: HistoricalPeBand | null;
    };

export type ValuationResultDependencies = {
  readonly jobs: Pick<ValuationJobStore, "listCompletedByTicker">;
  readonly runs: Pick<
    ValuationRunRepository,
    "findById" | "listLatestInWindow"
  >;
  readonly classifications: Pick<
    ClassificationRepository,
    "loadClassifications"
  >;
  readonly universe: Pick<UniverseRepository, "loadState">;
  readonly cedears: Pick<CedearRegistryRepository, "loadRegistry">;
  readonly prices: Pick<
    PriceRepository,
    "loadSeries" | "loadEvents" | "loadBenchmarkSeries"
  >;
  readonly expectations: Pick<
    MarketExpectationsRepository,
    "acceptedForFiscalYear"
  >;
  /** Los lectores de la serie anual, con el CIK de cada sujeto del linaje. */
  readonly fundamentals: (
    cikOf: (legalEntityId: string) => string | null,
  ) => Pick<
    CompanyAssessmentDependencies,
    "readFundamentals" | "fiscalYearAnchors"
  >;
};

/** Ocho años de ruedas: más que eso, el corte es demasiado viejo para leer. */
const MARKET_CLOSES_LIMIT = 2_000;

/**
 * El precio al corte de la corrida y lo que exige. Se leen las ruedas desde
 * el `as_of` —la del corte y la última guardada— y los splits, que deciden si
 * precio y valor hablan de las mismas acciones.
 */
export async function marketAt(
  run: ValuationRun,
  dependencies: Pick<ValuationResultDependencies, "prices" | "expectations">,
): Promise<ValuationResultMarket> {
  const { prices } = dependencies;
  const securityId = run.subject.securityId;
  const [closes, events, stored, fx] = await Promise.all([
    prices.loadSeries({
      securityId,
      from: run.asOf,
      to: null,
      limit: MARKET_CLOSES_LIMIT,
    }),
    prices.loadEvents({ securityId }),
    dependencies.expectations.acceptedForFiscalYear(
      run.subject.legalEntityId,
      baseFiscalYearEndOf(run.input),
    ),
    loadRunFx(prices, run),
  ]);
  const readable = closes.map(({ marketDate, close, currency }) => ({
    marketDate,
    close,
    currency,
  }));
  const comparison = compareWithMarketPrice({
    run,
    closes: readable,
    events,
    fx,
  });
  const latest = readable.at(-1);
  const implied = marketImpliedExpectations({ run, comparison });
  const context = marketImpliedContext(run.input);

  return {
    comparison,
    implied,
    context,
    reading:
      stored?.record.reading == null
        ? null
        : {
            stored,
            plausibility: judgePlausibility({
              readings: stored.record.reading.drivers,
              implied: implied.status === "computed" ? implied.readings : [],
              context,
            }),
          },
    latestClose:
      latest === undefined || latest.marketDate <= run.asOf ? null : latest,
  };
}

function jobReading(job: ValuationJob): ValuationResultJob {
  return { knownAt: job.knownAt, finishedAt: job.finishedAt };
}

function gapReading(job: ValuationJob): ValuationResultNewerGap {
  return {
    ...jobReading(job),
    gap: job.gap,
    assetProfile: job.assetProfile,
    unsupportedReason: job.unsupportedReason,
    snapshotGap: job.snapshotGap,
    reitAffoAccessionNumber: job.reitAffoAccessionNumber ?? null,
    identityRefusal: job.identityRefusal ?? null,
    dataStep: job.dataStep,
    qualitativeStep: job.qualitativeStep,
  };
}

function versionsAt<TVersion extends TemporalVersion>(
  versions: readonly TVersion[],
  query: PointInTimeQuery,
): TVersion[] {
  return versions.filter(
    (version) =>
      isEffectiveAt(version, query.effectiveAt) && isKnownAt(version, query),
  );
}

/** Lo del grafo que nombra a un sujeto; `IdentityGraph` lo cumple. */
export type SubjectGraph = Pick<
  IdentityGraph,
  "legalEntities" | "listings" | "listingSymbols" | "identifierAssignments"
>;

/** Nombre, mercado, símbolo y CIK del sujeto, al corte de la corrida. */
export function subjectAt(
  graph: SubjectGraph,
  run: Pick<ValuationRun, "subject" | "provenance">,
): ValuationResultSubject | null {
  const query = run.provenance.knowledge;
  const entity = versionsAt(graph.legalEntities, query).find(
    (candidate) => candidate.legalEntityId === run.subject.legalEntityId,
  );

  if (entity === undefined) {
    return null;
  }

  const listingId = run.subject.listingId;
  const listing =
    listingId === null
      ? undefined
      : versionsAt(graph.listings, query).find(
          (candidate) => candidate.listingId === listingId,
        );
  const symbol =
    listingId === null
      ? undefined
      : versionsAt(graph.listingSymbols, query).find(
          (candidate) =>
            candidate.listingId === listingId &&
            candidate.symbolType === "ticker",
        );
  const cik = versionsAt(graph.identifierAssignments, query).find(
    (assignment) =>
      assignment.subjectType === "legal_entity" &&
      assignment.subjectId === entity.legalEntityId &&
      assignment.identifierType === "cik",
  );

  return {
    legalName: entity.legalName,
    jurisdiction: entity.jurisdiction,
    mic: listing?.mic ?? null,
    symbol: symbol?.symbol ?? null,
    cik: cik?.identifierValue ?? null,
  };
}

/**
 * Lo que la lectura CEDEAR necesita de una corrida, sea FCFF o de exceso de
 * retorno (`F6-20`): el corte, la acción, la moneda y el valor por acción.
 */
export type CedearRunBasis = {
  readonly asOf: string;
  readonly currency: string;
  readonly securityId: string;
  readonly knowledge: PointInTimeQuery;
  readonly valuePerShare: string | null;
};

export function cedearBasisOfRun(run: ValuationRun): CedearRunBasis {
  return {
    asOf: run.asOf,
    currency: run.currency,
    securityId: run.subject.securityId,
    knowledge: run.provenance.knowledge,
    valuePerShare: run.result?.valuePerShare ?? null,
  };
}

/**
 * El acceso por CEDEAR al corte de la corrida: un ratio visto después del
 * corte no convierte el valor de una corrida anterior (`TM-06`).
 */
export function cedearAccessAt(
  graph: IdentityGraph,
  registry: StoredCedearRegistry,
  run: CedearRunBasis,
): ValuationResultCedear {
  const query = run.knowledge;
  const access = resolveCedearAccess(registry, run.securityId, query);

  if (access.status === "none_known") {
    return {
      rule: CEDEAR_ACCESS_RULE_VERSION,
      status: "none_known",
      reason: access.reason,
    };
  }

  const identifiers = versionsAt(graph.identifierAssignments, query);
  const identifierOf = (securityId: string, identifierType: string) =>
    identifiers.find(
      (assignment) =>
        assignment.subjectType === "security" &&
        assignment.subjectId === securityId &&
        assignment.identifierType === identifierType,
    )?.identifierValue ?? null;

  return {
    rule: CEDEAR_ACCESS_RULE_VERSION,
    status: "program",
    programs: access.programs.map(({ program, ratio }) => ({
      bymaSymbol: localSymbolAt(graph, program.depositarySecurityId, query),
      pesos: {
        status: "unavailable",
        version: "cedear-peso-value-1.0.0",
        reason: "no_cedear_close_at_as_of",
      },
      depositaryName:
        CEDEAR_DEPOSITARIES.find(
          (depositary) =>
            depositary.legalEntityId === program.depositaryLegalEntityId,
        )?.legalName ?? null,
      status: program.status,
      investorScope: program.investorScope,
      cedearIsin: identifierOf(program.depositarySecurityId, "isin"),
      cajaValoresCode: identifierOf(
        program.depositarySecurityId,
        "caja_valores_code",
      ),
      programSeenAt: program.availableAt,
      ratio:
        ratio === null
          ? null
          : {
              depositaryUnits: ratio.depositaryUnits,
              underlyingUnits: ratio.underlyingUnits,
              availableAt: ratio.availableAt,
            },
      equivalent: cedearEquivalent({
        valuePerShare: run.valuePerShare,
        currency: run.currency,
        ratio,
      }),
    })),
  };
}

function localSymbolAt(
  graph: IdentityGraph,
  securityId: string,
  query: PointInTimeQuery,
): string | null {
  const ids = new Set(
    versionsAt(graph.listings, query)
      .filter(
        (row) =>
          row.securityId === securityId &&
          row.mic === "XBUE" &&
          row.quoteCurrency === "ARS" &&
          row.status === "active",
      )
      .map((row) => row.listingId),
  );
  const symbols = securityTickersAt(graph, securityId, query).filter((row) =>
    ids.has(row.listingId),
  );
  return symbols.length === 1 ? symbols[0]!.symbol : null;
}

export async function cedearMarketAt(
  graph: IdentityGraph,
  registry: StoredCedearRegistry,
  run: CedearRunBasis,
  comparison: MarketPriceComparison,
  prices: ValuationResultDependencies["prices"],
): Promise<ValuationResultCedear> {
  // Una corrida convertida (`F6-55`, `F6-58`): el valor por CEDEAR se lee en la
  // moneda y el instrumento del cierre listado, con lo que usó la comparación.
  const conversion =
    comparison.status === "compared" ? comparison.conversion : undefined;
  const cedear = cedearAccessAt(
    graph,
    registry,
    conversion === undefined || run.valuePerShare === null
      ? run
      : {
          ...run,
          currency: conversion.listed.currency,
          valuePerShare: valuePerListedUnit(run.valuePerShare, conversion),
        },
  );
  const access = resolveCedearAccess(registry, run.securityId, run.knowledge);
  const securityIds =
    access.status === "program"
      ? access.programs.map(({ program }) => program.depositarySecurityId)
      : [];
  if (cedear.status !== "program") return cedear;
  return {
    ...cedear,
    programs: await Promise.all(
      cedear.programs.map(async (program, index) => ({
        ...program,
        pesos: cedearPesoValue({
          asOf: run.asOf,
          symbol: program.bymaSymbol,
          ratio: program.ratio,
          ratioKnownOn: program.ratio?.availableAt.slice(0, 10) ?? null,
          events:
            program.bymaSymbol === null
              ? []
              : await prices.loadEvents({ securityId: securityIds[index]! }),
          comparison,
          closes:
            program.bymaSymbol === null
              ? []
              : await prices.loadSeries({
                  securityId: securityIds[index]!,
                  from: run.asOf,
                  to: run.asOf,
                  limit: 2,
                }),
        }),
      })),
    ),
  };
}

export type FinancialMarketReason =
  | "missing_close"
  | "currency_mismatch"
  | "split_after_share_basis"
  | "non_positive_value"
  | "non_positive_close";

/**
 * El precio contra el valor de una corrida de exceso de retorno (`F6-20`): el
 * cierre exacto del `as_of` y la misma base de acciones. La lee la página del
 * ticker y la lista de lo valuado en `/valuacion`, así que es una sola regla.
 */
export function financialMarketAt(
  run: ExcessReturnRun,
  closes: readonly {
    readonly marketDate: string;
    readonly close: string;
    readonly currency: string;
  }[],
  events: readonly {
    readonly eventType: string;
    readonly effectiveOn: string;
  }[],
): {
  readonly close: {
    readonly marketDate: string;
    readonly close: string;
    readonly currency: string;
  } | null;
  readonly value: string | null;
  readonly reason: FinancialMarketReason | null;
  readonly priceToValue: string | null;
  readonly comparison: MarketPriceComparison;
} {
  const close =
    closes[0] === undefined
      ? null
      : {
          marketDate: closes[0].marketDate,
          close: closes[0].close,
          currency: closes[0].currency,
        };
  const shareDate =
    run.input.employeeEquity?.sharesOutstanding.asOf ?? run.asOf;
  const split = events.some(
    (event) =>
      event.eventType === "split" &&
      event.effectiveOn > shareDate &&
      event.effectiveOn <= run.asOf,
  );
  const value = run.result?.base.valuePerShare ?? null;
  const reason =
    close === null
      ? ("missing_close" as const)
      : close.currency !== run.currency
        ? ("currency_mismatch" as const)
        : split
          ? ("split_after_share_basis" as const)
          : value === null ||
              !parseDecimal(value, "financial.valuePerShare").gt(ZERO)
            ? ("non_positive_value" as const)
            : !parseDecimal(close.close, "financial.close").gt(ZERO)
              ? ("non_positive_close" as const)
              : null;
  const priceToValue =
    reason === null && close !== null && value !== null
      ? divide(
          parseDecimal(close.close, "financial.close"),
          parseDecimal(value, "financial.valuePerShare"),
          "financial.priceToValue",
        )
      : null;
  // La misma comparación que lee el CEDEAR de una corrida FCFF, con las
  // reglas de esta rama: el cierre exacto del `as_of` y la misma base de
  // acciones. Sin ella no hay CCL implícito ni valor en pesos.
  const comparison: MarketPriceComparison =
    priceToValue !== null && close !== null && value !== null
      ? {
          status: "compared",
          version: MARKET_PRICE_COMPARISON_VERSION,
          price: close,
          valuePerShare: value,
          valueToPrice: divide(
            parseDecimal(value, "financial.valuePerShare"),
            parseDecimal(close.close, "financial.close"),
            "financial.valueToPrice",
          )
            .minus(1)
            .toString(),
          priceToValue: priceToValue.toString(),
        }
      : {
          status: "unavailable",
          version: MARKET_PRICE_COMPARISON_VERSION,
          reason:
            value === null
              ? "no_value_per_share"
              : reason === "missing_close" || reason === null
                ? "no_close_at_as_of"
                : reason,
          price: close,
        };

  return {
    close,
    value,
    reason,
    priceToValue: priceToValue?.toString() ?? null,
    comparison,
  };
}

export async function readValuationResult(
  input: { readonly ticker: string },
  dependencies: ValuationResultDependencies,
): Promise<ValuationResultReading> {
  const ticker = valuationTickerSchema.parse(input.ticker);
  const jobs = await dependencies.jobs.listCompletedByTicker(
    ticker,
    VALUATION_HISTORY_LIMIT,
  );
  const latest = jobs[0];

  if (latest === undefined) {
    return { state: "not_requested", ticker };
  }

  const recordedIndex = jobs.findIndex((job) => job.valuationRunId !== null);

  if (recordedIndex < 0) {
    return { state: "no_run", ticker, latest: gapReading(latest) };
  }

  const recordedJob = jobs[recordedIndex]!;
  const stored = await dependencies.runs.findById(recordedJob.valuationRunId!);
  if (stored === null) {
    // El job apunta a una corrida que la FK garantiza; si no está, no se
    // inventa otra.
    throw new Error("The recorded valuation run is missing.");
  }

  const financial = excessReturnRunSchema.safeParse(stored);
  if (financial.success) {
    const run = financial.data;
    const [state, registry, closes, events] = await Promise.all([
      dependencies.universe.loadState({
        indexId: SP500_INDEX_ID,
        versions: "all",
        limit: 50_000,
      }),
      dependencies.cedears.loadRegistry({}),
      dependencies.prices.loadSeries({
        securityId: run.subject.securityId,
        from: run.asOf,
        to: run.asOf,
        limit: 1,
      }),
      dependencies.prices.loadEvents({ securityId: run.subject.securityId }),
    ]);
    const { close, reason, priceToValue, comparison, value } =
      financialMarketAt(run, closes, events);
    const { series } = await readAnnualFundamentals(
      run.subject.legalEntityId,
      run.provenance.knowledge,
      dependencies.fundamentals(
        (subjectId) =>
          issuerFactsAt(state.graph, subjectId, null, run.provenance.knowledge)
            .cik,
      ),
    );
    return {
      state: "financial_run",
      ticker,
      run,
      job: jobReading(recordedJob),
      newerGap: recordedIndex === 0 ? null : gapReading(latest),
      subject: subjectAt(state.graph, run),
      cedear: await cedearMarketAt(
        state.graph,
        registry,
        {
          asOf: run.asOf,
          currency: run.currency,
          securityId: run.subject.securityId,
          knowledge: run.provenance.knowledge,
          valuePerShare: value,
        },
        comparison,
        dependencies.prices,
      ),
      market: {
        close,
        comparable: reason === null,
        reason,
        priceToValue,
      },
      profile: profileOfFinancialRun(run, series, close, reason === null),
      trajectory: series === null ? null : companyTrajectory(series),
    };
  }

  // El job por ticker registra `fcff_base` y, desde `F6-18`, `normalized_fcff`,
  // que comparten el resultado FCFF; un motor que no lo comparte no se lee acá.
  const parsed = valuationRunSchema.safeParse(stored);

  if (!parsed.success) {
    return { state: "unsupported_run", ticker, job: jobReading(recordedJob) };
  }

  const run = parsed.data;
  const [state, registry, market] = await Promise.all([
    dependencies.universe.loadState({
      indexId: SP500_INDEX_ID,
      versions: "all",
      limit: 50_000,
    }),
    dependencies.cedears.loadRegistry({}),
    marketAt(run, dependencies),
  ]);

  // La misma serie que leyó la evaluación de la corrida, al mismo corte: una
  // publicación posterior no puede aparecer en la historia.
  const knowledge = run.provenance.knowledge;
  const { series } = await readAnnualFundamentals(
    run.subject.legalEntityId,
    knowledge,
    dependencies.fundamentals(
      (subjectId) => issuerFactsAt(state.graph, subjectId, null, knowledge).cik,
    ),
  );
  const peBand =
    run.assetProfile !== "non_financial_mature" || series === null
      ? null
      : await (async () => {
          const first = series.fiscalYears
            .filter((year) => year.fiscalYearEnd <= run.asOf)
            .slice(0, 5)
            .at(-1);
          if (first === undefined) return null;
          const commonShareClasses = new Set(
            versionsAt(state.graph.securities, knowledge)
              .filter(
                (security) =>
                  security.issuerLegalEntityId === run.subject.legalEntityId &&
                  security.securityType === "common_equity",
              )
              .map((security) => security.securityId),
          ).size;
          // El cierre de un ADS no es por acción: sin llevarlo a la acción
          // subyacente el múltiplo histórico no se puede probar.
          if (
            commonShareClasses !== 1 ||
            run.subject.depositaryRatio !== undefined
          ) {
            return historicalPeBand({
              series,
              closes: [],
              events: [],
              asOf: run.asOf,
              knownAt: knowledge.knownAt ?? knowledge.effectiveAt,
              currency: run.currency,
              commonShareClasses,
            });
          }
          const [closes, events] = await Promise.all([
            dependencies.prices.loadSeries({
              securityId: run.subject.securityId,
              from: subtractDays(first.fiscalYearEnd, 7),
              to: run.asOf,
              limit: 2_500,
            }),
            dependencies.prices.loadEvents({
              securityId: run.subject.securityId,
            }),
          ]);
          return historicalPeBand({
            series,
            closes,
            events,
            asOf: run.asOf,
            knownAt: knowledge.knownAt ?? knowledge.effectiveAt,
            currency: run.currency,
            commonShareClasses,
          });
        })();

  return {
    state: "run",
    ticker,
    run,
    job: jobReading(recordedJob),
    newerGap: recordedIndex === 0 ? null : gapReading(latest),
    subject: subjectAt(state.graph, run),
    cedear: await cedearMarketAt(
      state.graph,
      registry,
      cedearBasisOfRun(run),
      market.comparison,
      dependencies.prices,
    ),
    market,
    trajectory: series === null ? null : companyTrajectory(series),
    profile: profileOfFcffRun(run, series, market.comparison),
    peBand,
    peers: await readPeerContext(
      {
        run,
        series,
        comparison: market.comparison,
        graph: state.graph,
        subjectOf: (peerRun) => subjectAt(state.graph, peerRun),
      },
      dependencies,
    ),
  };
}
