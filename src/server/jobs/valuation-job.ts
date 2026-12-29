import type { IdentityGraph } from "@/modules/identity/domain/identity-graph";
import type { ValuationSubject } from "@/modules/valuation/domain/valuation-input";
import { declaredForeignFiler } from "@/modules/universe/domain/declared-foreign-filers";
import { readRiskFreeCurves } from "@/modules/reference-data/application/read-reference-dataset";
import { usMarketGraph } from "@/modules/identity/domain/us-market-graph";
import "server-only";

import { randomUUID } from "node:crypto";

import { SEC_SIC_TAXONOMY_ID } from "@/modules/classification/domain/sec-sic-classification";
import { COMPANY_FACTS_DATASET_ID } from "@/modules/fundamentals/application/ingest-company-facts";
import { SEC_SOURCE_ID } from "@/modules/fundamentals/application/live-company-facts-source";
import { SEC_CONCEPT_SELECTION_VERSION } from "@/modules/fundamentals/domain/sec-concept-selection";
import {
  resolveDepositaryRatio,
  resolveIdentity,
  resolveReportingIssuer,
  type IdentityResolution,
} from "@/modules/identity/domain/resolve-identity";
import { readReferenceDataset } from "@/modules/reference-data/application/read-reference-dataset";
import {
  DEFAULT_SOURCE_POLICY_VERSION,
  pointInTimeQuerySchema,
  type PointInTimeQuery,
} from "@/modules/temporal/domain/point-in-time-query";
import { SP500_INDEX_ID } from "@/modules/universe/application/live-universe-source";
import {
  assessCompany,
  seriesFact,
  type CompanyAssessment,
  type CompanyAssessmentRequest,
} from "@/modules/valuation/application/assess-company";
import { isExcessReturnProfile } from "@/modules/valuation/domain/asset-profile";
import { completenessCheck } from "@/modules/valuation/domain/completeness-profile";
import { DECLARED_INDUSTRY_ASSIGNMENTS } from "@/modules/valuation/application/declared-industry-assignments";
import { DECLARED_BUSINESS_MIXES } from "@/modules/valuation/application/declared-business-mixes";
import { DECLARED_OPERATIONS_MIXES } from "@/modules/valuation/application/declared-operations-mixes";
import { declaredReitPropertyBasis } from "@/modules/valuation/application/declared-reit-property-basis";
import { issuerFactsAt } from "@/modules/valuation/application/issuer-facts";
import {
  requestValuationJob,
  runValuationJob,
  type ValuationJobRequest,
  type ValuationJobRequestResult,
} from "@/modules/valuation/application/request-valuation-job";
import { readBusinessMix } from "@/modules/valuation/application/read-business-mix";
import { readOperationsMix } from "@/modules/valuation/application/read-operations-mix";
import {
  readValuedCompanies,
  type ValuedCompaniesReading,
} from "@/modules/valuation/application/read-valued-companies";
import {
  assembleValuationSnapshot,
  valuationDate,
  type ValuationSnapshotResult,
} from "@/modules/valuation/application/assemble-valuation-snapshot";
import { runValuation } from "@/modules/valuation/application/run-valuation";
import { runExcessReturn } from "@/modules/valuation/application/run-excess-return";
import {
  assembleFinancialSnapshot,
  type FinancialSnapshotResult,
} from "@/modules/valuation/application/assemble-financial-snapshot";
import {
  readValuationHistory,
  type ValuationHistoryView,
} from "@/modules/valuation/application/read-valuation-history";
import {
  readValuationResult,
  type ValuationResultReading,
} from "@/modules/valuation/application/read-valuation-result";
import {
  INDUSTRY_CAPITAL_DATASET,
  INDUSTRY_RETURNS_DATASET,
} from "@/modules/valuation/domain/derived-assumptions";
import { selectConsensusRevenue } from "@/modules/valuation/domain/consensus-revenue-path";
import { consecutiveRevenueHistory } from "@/modules/valuation/domain/derived-assumptions";
import { deriveGrowthTrajectory } from "@/modules/valuation/domain/derived-growth-trajectory";
import {
  GROWTH_MARGIN_DATASET,
  growthMarginAt,
} from "@/modules/valuation/domain/derived-growth-margin";
import { assembleGrowthSnapshot } from "@/modules/valuation/application/assemble-growth-snapshot";
import { deriveFinancialEquity } from "@/modules/valuation/domain/derived-financial-equity";
import { selectValuationMethod } from "@/modules/valuation/domain/method-selection";
import { deriveRigorLevel } from "@/modules/valuation/domain/rigor-level";
import {
  OPTIONS_OUTSTANDING_CONCEPT,
  OPTIONS_WEIGHTED_STRIKE_CONCEPT,
  SHARES_OUTSTANDING_CONCEPT,
  sharesOutstandingAt,
  UNVESTED_UNITS_CONCEPT,
} from "@/modules/valuation/domain/employee-equity-claim";
import { readLineageObservations } from "@/modules/corporate-actions/application/read-lineage-observations";
import { resolveReportingLineage } from "@/modules/corporate-actions/domain/reporting-lineage";
import { ensureValuationData } from "@/modules/valuation/application/ensure-valuation-data";
import {
  dataStepBlock,
  dataStepIngested,
  type ValuationDataStep,
} from "@/modules/valuation/domain/valuation-data-step";
import { PRICES_SOURCE_ID } from "@/modules/prices/application/live-price-source";
import { readRevenueConsensusAt } from "@/modules/consensus/application/read-revenue-consensus";
import {
  subtractCalendarYears,
  subtractDays,
} from "@/modules/temporal/domain/calendar-date";
import { getCedearRegistryRepository } from "@/server/persistence/get-cedear-registry-repository";
import { getConsensusRepository } from "@/server/persistence/get-consensus-repository";
import { getCorporateActionRepository } from "@/server/persistence/get-corporate-action-repository";
import { getEmployeeEquityRepository } from "@/server/persistence/get-employee-equity-repository";
import { getIngestionRunRepository } from "@/server/persistence/get-ingestion-run-repository";
import { getMarketExpectationsRepository } from "@/server/persistence/get-market-expectations-repository";
import { getObservationRepository } from "@/server/persistence/get-observation-repository";
import { getPriceRepository } from "@/server/persistence/get-price-repository";
import { getValuationRunRepository } from "@/server/persistence/get-valuation-run-repository";
import { getValuedCompaniesReaders } from "@/server/persistence/get-valued-companies-readers";
import {
  outcomeForAssessment,
  outcomeForDataStep,
  outcomeForConstitution,
  outcomeForIdentity,
  outcomeForQualitativeStep,
  valuationJobMethodSchema,
  type ValuationAssessmentReading,
  type ValuationJob,
  type ValuationJobOutcome,
  type ValuationSnapshotGap,
} from "@/modules/valuation/domain/valuation-job";
import {
  BETAS_DATASET,
  COUNTRY_RISK_DATASET,
  COUNTRY_RISK_REGIONS_DATASET,
  EV_SALES_DATASET,
  IMPLIED_ERP_DATASET,
  RATINGS_DATASET,
} from "@/modules/valuation/domain/cost-of-capital";
import { FAILURE_RATES_DATASET } from "@/modules/valuation/domain/failure-risk";
import { DAMODARAN_INDUSTRY_TAXONOMY } from "@/modules/valuation/domain/industry-mapping";
import {
  asksQualitativeDecisions,
  awaitsCycleHistory,
  qualitativeStepAccepted,
  type ValuationQualitativeStep,
} from "@/modules/valuation/domain/valuation-qualitative-step";
import { getClassificationRepository } from "@/server/persistence/get-classification-repository";
import { getIndustryResolutionRepository } from "@/server/persistence/get-industry-resolution-repository";
import { getBusinessMixRepository } from "@/server/persistence/get-business-mix-repository";
import { getOperationsMixRepository } from "@/server/persistence/get-operations-mix-repository";
import { getReferenceDatasetRepository } from "@/server/persistence/get-reference-dataset-repository";
import { getReitAffoRepository } from "@/server/persistence/get-reit-affo-repository";
import { getUniverseRepository } from "@/server/persistence/get-universe-repository";
import { getValuationJobStore } from "@/server/persistence/get-valuation-job-store";
import { createFundamentalReaders } from "@/server/valuation/fundamental-readers";

import { createValuationDataDependencies } from "./valuation-data";
import { runQualitativeStep } from "./valuation-qualitative";
import type { CaptiveFinanceUnavailableReason } from "@/modules/valuation/domain/captive-finance";
import { readCaptiveFinanceFiling } from "./captive-finance-filing";
import { readFinancialFiling } from "./financial-filing";
import { readCoverShareClasses } from "./cover-share-classes-filing";
import { readDilutedSharesFiling } from "./diluted-shares-filing";
import { readNoncontrollingInterestFiling } from "./noncontrolling-interest-filing";
import { constituteFollowedFiler } from "./followed-filer-constitution";
import { readGrowthTaxFiling } from "./growth-tax-filing";
import { runReitAffoStep } from "./reit-affo-step";

/**
 * Raíz de composición de la corrida por ticker (`F6-01`,
 * [ADR 0045](../../../docs/architecture/adr/0045-ticker-valuation-job.md)).
 *
 * La acción ya verificó el modo. Estos getters igual lanzan
 * `RuntimeLockedError` en un runtime trabado, así que saltarse la guarda no abre
 * una base.
 *
 * Desde `F6-05` ([ADR 0051](../../../docs/architecture/adr/0051-on-demand-valuation-data.md))
 * el worker baja lo que falta —ventana de la SEC, SIC, precio— y audita el
 * sujeto antes de valuar. Si bajó algo, corre a continuación el job que lo
 * sigue con un corte nuevo.
 *
 * Desde `F6-13` ([ADR 0052](../../../docs/architecture/adr/0052-qualitative-decisions-in-valuation-job.md))
 * pregunta a la IA lo cualitativo que falta —industria ambigua, opciones de
 * empleados, mix de operaciones— con las tareas y los topes de sus comandos.
 * Una decisión aceptada también se continúa con un corte nuevo.
 */
let activeWorker: Promise<void> | null = null;

const now = () => new Date().toISOString();
const newId = () => randomUUID();

export async function requestValuationForRequest(
  input: ValuationJobRequest,
): Promise<ValuationJobRequestResult> {
  return requestValuationJob(input, {
    store: getValuationJobStore(),
    now,
    newId,
  });
}

/** El historial del ticker (`F6-02`): sólo lee jobs y corridas. */
export async function readValuationHistoryForRequest(
  ticker: string,
): Promise<ValuationHistoryView> {
  return readValuationHistory(
    { ticker },
    { jobs: getValuationJobStore(), runs: getValuationRunRepository() },
  );
}

/**
 * La última corrida registrada del ticker, para la página del resultado
 * (`F6-03`). Sólo lee jobs, corridas, el grafo de identidad y la serie de
 * precios guardada (`F6-09`).
 */
export async function readValuationResultForRequest(
  ticker: string,
): Promise<ValuationResultReading> {
  return readValuationResult(
    { ticker },
    {
      jobs: getValuationJobStore(),
      runs: getValuationRunRepository(),
      classifications: getClassificationRepository(),
      universe: getUniverseRepository(),
      cedears: getCedearRegistryRepository(),
      prices: getPriceRepository(),
      expectations: getMarketExpectationsRepository(),
      fundamentals: createFundamentalReaders,
    },
  );
}

/**
 * La lista de lo valuado para `/valuacion`: la última corrida de cada empresa
 * y su cierre al día de esa corrida. Sólo lee corridas, el grafo y precios.
 */
export async function readValuedCompaniesForRequest(): Promise<ValuedCompaniesReading> {
  return readValuedCompanies(
    { today: new Date().toISOString().slice(0, 10) },
    {
      runs: getValuationRunRepository(),
      ...getValuedCompaniesReaders(),
    },
  );
}

/** Arranca el worker si este proceso no tiene uno. No espera su fin. */
export function startValuationWorker(jobId: string): Promise<void> {
  if (activeWorker !== null) {
    return activeWorker;
  }

  activeWorker = runWorker(jobId)
    .catch((error: unknown) => {
      console.error(
        "valuation job failed",
        error instanceof Error ? error.name : typeof error,
      );
    })
    .finally(() => {
      activeWorker = null;
    });

  return activeWorker;
}

/**
 * Un job que continúa a otro nunca baja nada —salvo el que sigue a una
 * constitución (`F6-33`), que es el primero que ve a la empresa—, y uno que
 * sigue a una decisión de la IA ya la ve: la cadena es de cuatro
 * —constituir, bajar, decidir, valuar—. Cada tarea guarda una respuesta por
 * 10-K, así que una quinta no tendría qué preguntar.
 */
const MAX_CHAINED_JOBS = 4;

async function runWorker(jobId: string): Promise<void> {
  let next: string | null = jobId;

  for (let index = 0; next !== null && index < MAX_CHAINED_JOBS; index += 1) {
    const result = await runValuationJob(next, {
      store: getValuationJobStore(),
      now,
      newId,
      assess: assessValuationJob,
      startHeartbeat: (beat, intervalMs) => {
        const timer = setInterval(() => void beat(), intervalMs);
        timer.unref();
        return () => clearInterval(timer);
      },
    });

    if (result.status === "failed") {
      console.error("valuation job failed", result.errorName);
    }

    next = result.followUpJobId;
  }
}

async function assessValuationJob(
  job: ValuationJob,
): Promise<ValuationJobOutcome> {
  const prepared = await prepareValuationRun(job, {
    downloadData: true,
    askAi: true,
    constituteMissing: job.followsJobId === null,
    followsConstitution: await followsConstitution(job),
  });

  if (prepared.kind === "outcome") {
    return prepared.outcome;
  }

  if (prepared.snapshot.status === "not_assembled") {
    return outcomeForAssessment(
      prepared.reading,
      {
        gap: prepared.snapshot.gap,
        reitAffoAccessionNumber:
          "reitAffoAccessionNumber" in prepared.snapshot
            ? prepared.snapshot.reitAffoAccessionNumber
            : null,
      },
      prepared.dataStep,
      prepared.qualitativeStep,
    );
  }

  const run =
    prepared.snapshot.input.method === "excess_return"
      ? runExcessReturn(prepared.snapshot.input, {
          now,
          newValuationRunId: newId,
        })
      : runValuation(prepared.snapshot.input, {
          now,
          newValuationRunId: newId,
        });
  // Idempotente por clave de replay: el mismo snapshot devuelve la corrida
  // que ya estaba, sin duplicarla.
  const recorded = await getValuationRunRepository().record(run);

  return outcomeForAssessment(
    prepared.reading,
    {
      valuationRunId: recorded.valuationRunId,
      runStatus: recorded.status,
    },
    prepared.dataStep,
    prepared.qualitativeStep,
  );
}

/** El job que éste continúa constituyó al emisor (`F6-33`). */
async function followsConstitution(job: ValuationJob): Promise<boolean> {
  if (job.followsJobId === null) {
    return false;
  }

  const recent = await getValuationJobStore().listCompletedByTicker(
    job.ticker,
    MAX_CHAINED_JOBS,
  );

  return recent.some(
    (previous) =>
      previous.jobId === job.followsJobId &&
      previous.gap === "identity_constituted",
  );
}

export type PreparedValuationRun =
  | { readonly kind: "outcome"; readonly outcome: ValuationJobOutcome }
  | {
      readonly kind: "snapshot";
      readonly reading: ValuationAssessmentReading;
      readonly snapshot:
        | ValuationSnapshotResult
        | FinancialSnapshotResult
        | {
            readonly status: "not_assembled";
            readonly gap: ValuationSnapshotGap;
            readonly reitAffoAccessionNumber: string | null;
          };
      /** `null` si no se pidió el paso de datos. */
      readonly dataStep: ValuationDataStep | null;
      /** `null` si no se le preguntó nada a la IA (`F6-13`). */
      readonly qualitativeStep: ValuationQualitativeStep | null;
    };

/**
 * El programa `adr` del instrumento valuado y su razón al corte. El programa y
 * la razón se constituyen en la misma transacción: que falte la segunda es un
 * grafo roto, no un dato ausente que haya que nombrar.
 */
function depositarySubjectOf(
  graph: IdentityGraph,
  resolution: IdentityResolution,
  query: PointInTimeQuery,
): {
  readonly depositaryProgramId: string | null;
  readonly depositaryRatio?: ValuationSubject["depositaryRatio"];
} {
  const programId = resolution.depositaryProgramId;
  if (programId === null) return { depositaryProgramId: null };
  const ratio = resolveDepositaryRatio(graph, programId, query);
  if (ratio === null) {
    throw new Error(`depositary program ${programId} has no ratio at cutoff`);
  }

  return {
    depositaryProgramId: programId,
    depositaryRatio: {
      depositaryRatioId: ratio.depositaryRatioId,
      depositaryUnits: ratio.depositaryUnits,
      underlyingUnits: ratio.underlyingUnits,
      sourceDocumentId: ratio.sourceDocumentId,
    },
  };
}

/**
 * Resuelve, evalúa y arma el snapshot (`F6-07`). El worker corre el motor y
 * registra la corrida; un script de medición puede llamar a esto sin tocar
 * `valuation_runs`.
 *
 * Con `downloadData` (`F6-05`) baja lo que falta y audita el sujeto antes de
 * armar el snapshot; eso sí escribe, en las tablas de ingesta. Sin la opción
 * no publica fundamentals; las notas fiscal y financiera todavía pueden
 * requerir una lectura SEC por el egress medido.
 *
 * Con `askAi` (`F6-13`) y un método FCFF —`fcff_base`; desde `F6-18`,
 * `normalized_fcff`; desde el fix de `F6-21`, pérdidas y alto crecimiento que
 * sólo esperan insumos (`asksQualitativeDecisions`)—, pregunta a la IA lo
 * cualitativo que falta antes de armar el snapshot; eso escribe en las tablas
 * de cada tarea y gasta. Sólo corre detrás del paso de datos: una tarea sobre
 * una ventana que no pasó la auditoría preguntaría sobre datos rotos.
 */
export async function prepareValuationRun(
  job: Pick<ValuationJob, "ticker" | "knownAt"> & {
    readonly followsJobId?: string | null;
  },
  options: {
    readonly downloadData?: boolean;
    readonly askAi?: boolean;
    /**
     * Constituye en `owner-followed` un ticker que el grafo no tiene (`F6-33`,
     * ADR 0084). Sólo un job pedido por el owner, nunca uno que sigue a otro.
     */
    readonly constituteMissing?: boolean;
    /** Sigue a una constitución: puede bajar aunque continúe a otro job. */
    readonly followsConstitution?: boolean;
  } = {},
): Promise<PreparedValuationRun> {
  const query = pointInTimeQuerySchema.parse({
    effectiveAt: job.knownAt,
    knownAt: job.knownAt,
    revisionPolicy: "as_known",
    adjustmentPolicy: "as_known",
    knowledgeBasis: "public_availability",
    sourcePolicyVersion: DEFAULT_SOURCE_POLICY_VERSION,
  });
  const state = await getUniverseRepository().loadState({
    indexId: SP500_INDEX_ID,
    versions: "all",
    limit: 50_000,
  });
  // Un ADS se valúa con los estados del emisor de la acción que representa y
  // con el precio del recibo (`reporting-issuer-1.0.0`, `F6-58`).
  const resolution = resolveReportingIssuer(
    state.graph,
    resolveIdentity(usMarketGraph(state.graph), { symbol: job.ticker }, query),
    query,
  );

  if (resolution.status !== "resolved" || resolution.legalEntityId === null) {
    if (
      resolution.status === "not_found" &&
      options.constituteMissing === true &&
      options.downloadData === true
    ) {
      const constitution = await constituteFollowedFiler(job.ticker);

      return {
        kind: "outcome",
        outcome:
          constitution.status === "constituted"
            ? outcomeForConstitution()
            : outcomeForIdentity("not_found", constitution.reason),
      };
    }

    return {
      kind: "outcome",
      outcome: outcomeForIdentity(
        resolution.status === "resolved" ? "not_found" : resolution.status,
      ),
    };
  }

  const legalEntityId = resolution.legalEntityId;
  const facts = issuerFactsAt(
    state.graph,
    legalEntityId,
    resolution.listingId,
    query,
  );

  if (facts.cik === null) {
    return {
      kind: "outcome",
      outcome: outcomeForAssessment({
        legalEntityId,
        securityId: resolution.securityId,
        listingId: resolution.listingId,
        cik: null,
        hasAnnualFundamentals: false,
        methodStatus: "unsupported_method",
        assetProfile: null,
        method: null,
        rigor: null,
        unsupportedReason: "missing_required_input",
      }),
    };
  }

  const cik = facts.cik;
  let assessmentRequest: CompanyAssessmentRequest = {
    legalEntityId,
    query,
    fundamentalsSourceId: SEC_SOURCE_ID,
    cik,
    industryDeclarations: DECLARED_INDUSTRY_ASSIGNMENTS,
    listingCountry: facts.listingCountry,
  };
  let assessment = await assessCompany(
    assessmentRequest,
    await assessmentReaders(cik, query, state.graph),
  );
  const financialProfile = isExcessReturnProfile(
    assessment.selection.assetProfile,
  );
  const readingOf = (
    evaluated: CompanyAssessment,
  ): ValuationAssessmentReading => {
    const isSelected = evaluated.selection.status === "selected";
    return {
      legalEntityId,
      securityId: resolution.securityId,
      listingId: resolution.listingId,
      cik,
      hasAnnualFundamentals: evaluated.fundamentals.series !== null,
      methodStatus: evaluated.selection.status,
      assetProfile: evaluated.selection.assetProfile,
      method: isSelected
        ? valuationJobMethodSchema.parse(evaluated.selection.recommendedMethod)
        : null,
      rigor: isSelected ? evaluated.rigor.level : null,
      unsupportedReason: isSelected
        ? null
        : (evaluated.selection.unsupportedReasons[0] ?? null),
    };
  };
  let selected = assessment.selection.status === "selected";
  let reading: ValuationAssessmentReading = readingOf(assessment);

  let dataStep: ValuationDataStep | null = null;
  const lineage = resolveReportingLineage(
    await getCorporateActionRepository().listRelationships(),
    legalEntityId,
    query,
  );
  const subjectIds = lineage.segments.map((segment) => segment.legalEntityId);
  const lineageCiks = [
    cik,
    ...subjectIds
      .slice(1)
      .map(
        (subjectId) => issuerFactsAt(state.graph, subjectId, null, query).cik,
      )
      .filter(
        (predecessorCik): predecessorCik is string => predecessorCik !== null,
      ),
  ];

  if (options.downloadData === true) {
    dataStep = await ensureValuationData(
      {
        legalEntityId,
        cik,
        securityId: resolution.securityId,
        lineageCiks,
        lineageSubjectIds: subjectIds,
        needsFundamentals: !reading.hasAnnualFundamentals,
        fundamentalsOutdated:
          reading.hasAnnualFundamentals &&
          (await storedSelectionVersion(cik)) !== SEC_CONCEPT_SELECTION_VERSION,
        needsSic: assessment.sic === null,
        mayDownload:
          (job.followsJobId ?? null) === null ||
          options.followsConstitution === true,
        reportingCurrency: declaredForeignFiler(cik)?.reportingCurrency ?? null,
      },
      createValuationDataDependencies(state.graph),
    );

    const subject = {
      legalEntityId,
      securityId: resolution.securityId,
      listingId: resolution.listingId,
    };
    const block = dataStepBlock(dataStep);

    if (block !== null) {
      return {
        kind: "outcome",
        outcome: outcomeForDataStep(subject, block, dataStep),
      };
    }

    if (dataStep.audit?.status === "failed") {
      return {
        kind: "outcome",
        outcome: outcomeForDataStep(
          subject,
          "point_in_time_audit_failed",
          dataStep,
        ),
      };
    }

    if (dataStepIngested(dataStep)) {
      return {
        kind: "outcome",
        outcome: outcomeForDataStep(subject, "data_ingested", dataStep),
      };
    }
  }

  // Acciones diluidas sólo por clase o sólo básicas (`F6-49`): si es lo único
  // que le falta al año base, el instance del 10-K de ese ejercicio dice qué
  // conteo usa el propio EPS diluido, y la evaluación se rehace con él.
  const sharesBase = assessment.fundamentals.series?.fiscalYears[0];
  const structural = completenessCheck(
    assessment.completeness,
    "structural_inputs",
  );
  if (
    sharesBase !== undefined &&
    !financialProfile &&
    assessment.selection.assetProfile !== "reit" &&
    structural.missing.length === 1 &&
    structural.missing[0] === "diluted_shares"
  ) {
    const shares = await readDilutedSharesFiling({
      ciks: lineageCiks,
      knownAt: job.knownAt,
      fiscalYearEnd: sharesBase.fiscalYearEnd,
    });
    if (shares?.status === "reconciled") {
      assessmentRequest = {
        ...assessmentRequest,
        dilutedShares: shares.reconciled,
      };
      assessment = await assessCompany(
        assessmentRequest,
        await assessmentReaders(cik, query, state.graph),
      );
      selected = assessment.selection.status === "selected";
      reading = readingOf(assessment);
    }
  }

  // Una financiera cautiva declarada (`F6-23`, ADR 0082): la apertura sale del
  // instance del 10-K del ejercicio base, y la evaluación se rehace con ella.
  // Sin apertura etiquetada no hay nada que leer.
  const captiveBase = assessment.fundamentals.series?.fiscalYears[0];
  if (
    assessment.captiveFinance != null &&
    assessment.captiveFinance.declaration.segments !== null &&
    captiveBase !== undefined
  ) {
    assessment = await assessCompany(
      {
        ...assessmentRequest,
        captiveFinanceFiling: await readCaptiveFinanceFiling({
          cik,
          knownAt: job.knownAt,
          fiscalYearEnd: captiveBase.fiscalYearEnd,
        }),
      },
      await assessmentReaders(cik, query, state.graph),
    );
    selected = assessment.selection.status === "selected";
    reading = readingOf(assessment);
  }

  if (
    assessment.selection.assetProfile === "reit" &&
    reading.hasAnnualFundamentals
  ) {
    const selection = selectValuationMethod({
      legalEntityId,
      knowledge: query,
      evidence: [...assessment.evidence],
      fcffInputsComplete: false,
      reitMissingInputs: [],
    });
    if (selection.status === "selected") {
      assessment = {
        ...assessment,
        selection,
        rigor: deriveRigorLevel(selection, assessment.completeness),
      };
      reading = {
        ...reading,
        methodStatus: "selected",
        method: "affo_nav",
        rigor: assessment.rigor.level,
        unsupportedReason: null,
      };
      const base = assessment.fundamentals.series?.fiscalYears[0];
      const declaration =
        base === undefined
          ? null
          : declaredReitPropertyBasis(cik, base.fiscalYearEnd);
      let gap: ValuationSnapshotGap;
      let reitAffoAccessionNumber: string | null = null;
      if (declaration === null || base === undefined) {
        gap = "reit_property_basis_unavailable";
      } else if (base.items.common_net_income === undefined) {
        gap = "reit_affo_anchor_unavailable";
      } else if (options.askAi !== true) {
        const accepted = await getReitAffoRepository().acceptedAsKnown(
          legalEntityId,
          job.knownAt,
        );
        if (
          accepted?.proposal.fiscalYearEnd === base.fiscalYearEnd &&
          accepted.proposal.accessionNumber === declaration.accessionNumber
        )
          reitAffoAccessionNumber = accepted.proposal.accessionNumber;
        gap =
          accepted === null ||
          accepted.proposal.fiscalYearEnd !== base.fiscalYearEnd ||
          accepted.proposal.accessionNumber !== declaration.accessionNumber
            ? "reit_affo_unaccepted"
            : "reit_nav_inputs_unavailable";
      } else {
        const result = await runReitAffoStep({
          legalEntityId,
          cik,
          companyName: declaration.cik,
          fiscalYearEnd: base.fiscalYearEnd,
          propertyBasis: declaration.propertyBasis,
          propertyBasisSourceDocumentId: declaration.accessionNumber,
          propertyBasisQuote: declaration.quote,
          commonIncome: seriesFact(base.items.common_net_income, SEC_SOURCE_ID),
          query,
          apply: true,
          again: false,
        });
        if (result.status === "asked") {
          reitAffoAccessionNumber = result.stored.proposal.accessionNumber;
          gap =
            result.stored.proposal.outcome === "accepted"
              ? "reit_nav_inputs_unavailable"
              : "reit_affo_unaccepted";
        } else if (result.reason === "xbrl_anchor_missing") {
          gap = "reit_affo_anchor_unavailable";
        } else if (result.reason === "property_basis_unsupported") {
          gap = "reit_property_basis_unavailable";
        } else if (result.reason === "already_asked") {
          reitAffoAccessionNumber = result.accessionNumber;
          gap =
            result.previous?.proposal.outcome === "accepted"
              ? "reit_nav_inputs_unavailable"
              : "reit_affo_unaccepted";
        } else if (
          result.reason === "annual_report_missing" ||
          result.reason === "filing_year_mismatch"
        ) {
          gap = "reit_affo_filing_unavailable";
        } else {
          reitAffoAccessionNumber = result.accessionNumber;
          gap = "reit_affo_reconciliation_missing";
        }
      }
      return {
        kind: "snapshot",
        reading,
        snapshot: {
          status: "not_assembled",
          gap,
          reitAffoAccessionNumber,
        },
        dataStep,
        qualitativeStep: null,
      };
    }
  }

  const financialYears = assessment.fundamentals.series?.fiscalYears;
  const excessReturnProfile = assessment.selection.assetProfile;
  const financialFiling =
    isExcessReturnProfile(excessReturnProfile) &&
    financialYears?.[0] !== undefined &&
    financialYears[1] !== undefined
      ? await readFinancialFiling({
          cik,
          knownAt: job.knownAt,
          fiscalYearEnd: financialYears[0].fiscalYearEnd,
          priorFiscalYearEnd: financialYears[1].fiscalYearEnd,
          assetProfile: excessReturnProfile,
        })
      : null;
  if (financialProfile && financialFiling !== null) {
    const financialEquity = deriveFinancialEquity(
      assessment.fundamentals.series,
      (item) => seriesFact(item, SEC_SOURCE_ID),
      financialFiling,
    );
    const selection = selectValuationMethod({
      legalEntityId,
      knowledge: query,
      evidence: [...assessment.evidence],
      fcffInputsComplete: false,
      excessReturnMissingInputs: [
        ...(financialEquity.status === "ready"
          ? []
          : ["common_book_equity", "roe"]),
        ...(assessment.financialRisk?.status === "ready"
          ? []
          : ["cost_of_equity"]),
      ],
    });
    assessment = {
      ...assessment,
      financialEquity,
      selection,
      rigor: deriveRigorLevel(selection, assessment.completeness),
    };
    selected = selection.status === "selected";
    reading = {
      ...reading,
      methodStatus: selection.status,
      method: selected
        ? valuationJobMethodSchema.parse(selection.recommendedMethod)
        : null,
      rigor: selected ? assessment.rigor.level : null,
      unsupportedReason: selected
        ? null
        : (selection.unsupportedReasons[0] ?? null),
    };
  }

  const awaitsCycle = awaitsCycleHistory(assessment.selection);
  const awaitsGrowth =
    assessment.selection.recommendedMethod === "fcff_three_stage" ||
    assessment.selection.recommendedMethod === "revenue_margin_survival";

  if (
    (!selected && !awaitsCycle && !awaitsGrowth) ||
    !reading.hasAnnualFundamentals
  ) {
    return {
      kind: "outcome",
      outcome: outcomeForAssessment(reading, undefined, dataStep),
    };
  }

  const securityId = resolution.securityId;
  const employeeEquityRepository = getEmployeeEquityRepository();
  let qualitativeStep: ValuationQualitativeStep | null = null;

  // Sin apertura, la deuda sería la consolidada o ninguna: se nombra antes de
  // gastar en la IA.
  const captiveGap = captiveFinanceGapOf(assessment);
  if (selected && captiveGap !== null) {
    return {
      kind: "snapshot",
      reading,
      dataStep,
      qualitativeStep,
      snapshot: { status: "not_assembled", gap: captiveGap },
    };
  }

  if (
    options.askAi === true &&
    dataStep !== null &&
    asksQualitativeDecisions(assessment.selection)
  ) {
    const needs = {
      industry: assessment.industry.status === "ambiguous",
      employeeEquity:
        (await employeeEquityRepository.acceptedAsKnown(
          legalEntityId,
          job.knownAt,
        )) === null,
      operationsMix:
        !financialProfile &&
        assessment.qualitativeDecisions.operationsMix === null,
      // Una mezcla de una sola industria no entra al snapshot: la tarea lo
      // sabe por `already_asked` y no vuelve a gastar (`F6-48`).
      businessMix:
        !financialProfile &&
        assessment.qualitativeDecisions.businessMix === undefined,
    };

    if (
      needs.industry ||
      needs.employeeEquity ||
      needs.operationsMix ||
      needs.businessMix
    ) {
      qualitativeStep = await runQualitativeStep({
        graph: state.graph,
        legalEntityId,
        cik,
        annualReportCiks: lineageCiks,
        query,
        needs,
      });

      const outcome = qualitativeStepOutcome(
        { legalEntityId, securityId, listingId: resolution.listingId },
        dataStep,
        qualitativeStep,
      );

      if (outcome !== null) {
        return { kind: "outcome", outcome };
      }
    }
  }

  if (
    awaitsGrowth &&
    assessment.capitalization !== null &&
    assessment.normalization !== null &&
    assessment.costOfCapital.status === "computed"
  ) {
    const selection = selectValuationMethod({
      legalEntityId,
      knowledge: query,
      evidence: [...assessment.evidence],
      fcffInputsComplete: true,
      growthFcffMissingInputs: [],
    });
    if (selection.status === "selected") {
      assessment = {
        ...assessment,
        selection,
        rigor: deriveRigorLevel(selection, assessment.completeness),
      };
      selected = true;
      reading = {
        ...reading,
        methodStatus: "selected",
        method: valuationJobMethodSchema.parse(selection.recommendedMethod),
        rigor: assessment.rigor.level,
        unsupportedReason: null,
      };
    }
  }

  // Una cíclica que esperaba lo cualitativo y no obtuvo nada nuevo sigue sin
  // método: termina con el motivo del selector, como antes de `F6-18`.
  if (!selected) {
    return {
      kind: "outcome",
      outcome: outcomeForAssessment(reading, undefined, dataStep),
    };
  }

  const lateCaptiveGap = captiveFinanceGapOf(assessment);
  if (lateCaptiveGap !== null) {
    return {
      kind: "snapshot",
      reading,
      dataStep,
      qualitativeStep,
      snapshot: { status: "not_assembled", gap: lateCaptiveGap },
    };
  }

  const [
    employeeEquity,
    shareCounts,
    prices,
    industryReturns,
    industryCapital,
    consensus,
  ] = await Promise.all([
    employeeEquityRepository.acceptedAsKnown(legalEntityId, job.knownAt),
    readShareCounts(legalEntityId, query),
    securityId === null
      ? Promise.resolve({ closes: [], events: [] })
      : readPrices(securityId, job.knownAt),
    readReferenceDataset(
      INDUSTRY_RETURNS_DATASET,
      query,
      getReferenceDatasetRepository(),
    ),
    readReferenceDataset(
      INDUSTRY_CAPITAL_DATASET,
      query,
      getReferenceDatasetRepository(),
    ),
    // El consenso de ventas vigente al corte (`F6-39`, ADR 0085).
    securityId === null
      ? Promise.resolve(undefined)
      : readRevenueConsensusAt(
          { securityId, knownAt: job.knownAt },
          getConsensusRepository(),
        ),
  ]);

  // La fuente no dice su moneda: la de un 20-F se declara (`F6-59`).
  const consensusCurrency = declaredForeignFiler(cik)?.consensusCurrency;

  // Varias clases en la carátula (`F6-32`): sin un conteo sin dimensiones
  // visible al corte, se suman las clases del último 10-Q o 10-K.
  const coverCounts = shareCounts.filter(
    (fact) => fact.concept === SHARES_OUTSTANDING_CONCEPT,
  );
  const coverClasses =
    sharesOutstandingAt(coverCounts, {
      asOf: job.knownAt.slice(0, 10),
      knownAt: job.knownAt,
    }) === null
      ? await readCoverShareClasses({ cik, knownAt: job.knownAt })
      : null;

  // Patrimonio publicado sólo con los no controlantes adentro (`F6-49`): el
  // estado de patrimonio del filing de ese cierre dice si son cero.
  const normalizedBalance = assessment.normalization?.facts.balance ?? null;
  const noncontrollingInterest =
    assessment.normalization?.investedCapital.status === "resolved" &&
    assessment.normalization.investedCapital.minorityInterestBasis ===
      "included_in_equity" &&
    normalizedBalance !== null &&
    normalizedBalance.minorityInterest === null &&
    normalizedBalance.equity !== null
      ? await readNoncontrollingInterestFiling({
          cik,
          knownAt: job.knownAt,
          asOf: normalizedBalance.equity.asOf,
        })
      : null;

  const snapshotRequest = {
    subject: {
      legalEntityId,
      securityId,
      listingId: resolution.listingId,
      ...depositarySubjectOf(state.graph, resolution, query),
    },
    noncontrollingInterest,
    query,
    assessment,
    fundamentalsSourceId: SEC_SOURCE_ID,
    employeeEquity,
    shareCounts:
      coverClasses?.status === "summed"
        ? [...coverCounts, coverClasses.observation]
        : coverCounts,
    employeeOptionFacts: shareCounts.filter(
      (fact) => fact.concept !== SHARES_OUTSTANDING_CONCEPT,
    ),
    prices: { sourceId: PRICES_SOURCE_ID, ...prices },
    industryReturns,
    industryCapital,
    ...(consensus === undefined
      ? {}
      : { consensus: { ...consensus, currency: consensusCurrency } }),
  };

  if (awaitsGrowth) {
    const series = assessment.fundamentals.series;
    const base = series?.fiscalYears[0];
    if (
      base?.items.revenue === undefined ||
      assessment.costOfCapital.status !== "computed"
    )
      return {
        kind: "snapshot",
        reading,
        dataStep,
        qualitativeStep,
        snapshot: {
          status: "not_assembled",
          gap: "growth_revenue_history_unavailable",
        },
      };
    const history = consecutiveRevenueHistory(
      series!.fiscalYears.flatMap((year) =>
        year.items.revenue === undefined
          ? []
          : [
              {
                fiscalYearEnd: year.fiscalYearEnd,
                value: year.items.revenue.value,
              },
            ],
      ),
      base.fiscalYearEnd,
    );
    const trajectory = deriveGrowthTrajectory(
      history,
      assessment.costOfCapital.costOfCapital.derived.riskFree,
      consensus === undefined
        ? undefined
        : selectConsensusRevenue({
            years: consensus.years,
            capturedAt: consensus.capturedAt,
            historyEnd: base.fiscalYearEnd,
            baseAsOf: base.fiscalYearEnd,
            asOf: valuationDate(prices.closes, job.knownAt),
            currency: assessment.costOfCapital.costOfCapital.currency,
            consensusCurrency,
          }),
    );
    if (trajectory.status !== "ready")
      return {
        kind: "snapshot",
        reading,
        dataStep,
        qualitativeStep,
        snapshot: {
          status: "not_assembled",
          gap: "growth_revenue_history_unavailable",
        },
      };
    const marginReading = await readReferenceDataset(
      GROWTH_MARGIN_DATASET,
      query,
      getReferenceDatasetRepository(),
    );
    const margin = growthMarginAt(
      marginReading,
      assessment.costOfCapital.costOfCapital.industryKey,
      query,
    );
    if (margin.status !== "ready")
      return {
        kind: "snapshot",
        reading,
        dataStep,
        qualitativeStep,
        snapshot: { status: "not_assembled", gap: "growth_margin_unavailable" },
      };
    const tax = await readGrowthTaxFiling({
      cik,
      knownAt: job.knownAt,
      fiscalYearEnd: base.fiscalYearEnd,
    });
    if (tax.status !== "ready") {
      const gap =
        tax.reason === "jurisdictions_not_reconciled"
          ? "growth_tax_jurisdictions_not_reconciled"
          : tax.reason === "tax_pool_not_reconciled"
            ? "growth_tax_pool_not_reconciled"
            : "growth_tax_note_missing";
      return {
        kind: "snapshot",
        reading,
        dataStep,
        qualitativeStep,
        snapshot: { status: "not_assembled", gap },
      };
    }
    const foundation = assembleValuationSnapshot({
      ...snapshotRequest,
      growthFoundation: true,
    });
    if (foundation.status !== "assembled")
      return {
        kind: "snapshot",
        reading,
        dataStep,
        qualitativeStep,
        snapshot: foundation,
      };
    const growth = assembleGrowthSnapshot({
      foundation: foundation.input,
      evidence: assessment.evidence,
      trajectory: trajectory.trajectory,
      margin: margin.reference,
      lossCarryforward: tax.evidence.lossCarryforward,
      lossOffsetLimit: tax.evidence.lossOffsetLimit,
      lossPolicyRationale: tax.evidence.lossPolicyRationale,
      financingRationale:
        "El screening supone financiación suficiente para cubrir el FCFF negativo máximo; las condiciones de emisión y la dilución son desconocidas y requieren revisión.",
      employeeEquityAvailableAt:
        foundation.input.employeeEquity.sharesOutstanding.availableAt,
    });
    return {
      kind: "snapshot",
      reading,
      dataStep,
      qualitativeStep,
      snapshot:
        growth === null
          ? { status: "not_assembled", gap: "method_not_derived" }
          : { status: "assembled", input: growth },
    };
  }

  return {
    kind: "snapshot",
    reading,
    dataStep,
    qualitativeStep,
    snapshot:
      assessment.selection.recommendedMethod === "excess_return"
        ? assembleFinancialSnapshot({
            ...snapshotRequest,
            filing: financialFiling,
          })
        : assembleValuationSnapshot(snapshotRequest),
  };
}

const CAPTIVE_FINANCE_GAPS = {
  split_not_tagged: "captive_finance_not_tagged",
  filing_unavailable: "captive_finance_filing_unavailable",
  industrial_debt_unresolved: "captive_finance_debt_unresolved",
  industrial_interest_missing: "captive_finance_interest_missing",
  ebit_derived_from_pretax: "captive_finance_ebit_derived",
} as const satisfies Record<
  CaptiveFinanceUnavailableReason,
  ValuationSnapshotGap
>;

/** El gap de una financiera cautiva sin apertura, o `null` (`F6-23`). */
function captiveFinanceGapOf(
  assessment: CompanyAssessment,
): ValuationSnapshotGap | null {
  return assessment.captiveFinance?.status === "unavailable"
    ? CAPTIVE_FINANCE_GAPS[assessment.captiveFinance.reason]
    : null;
}

/**
 * Una cíclica sin historia de ciclo puede estar esperando lo cualitativo: la
 * historia necesita el costo de capital, y éste la industria que resuelve la
 * IA (`F6-18`). Si sólo falta `cycle_margins`, el paso cualitativo corre.
 */

/**
 * Una decisión aceptada se publica después del corte de este job: otro, con
 * corte nuevo, valúa con ella. Sin ninguna, el job sigue al snapshot, que
 * nombra lo que faltó.
 */
function qualitativeStepOutcome(
  subject: Parameters<typeof outcomeForQualitativeStep>[0],
  dataStep: ValuationDataStep,
  step: ValuationQualitativeStep,
): ValuationJobOutcome | null {
  return qualitativeStepAccepted(step)
    ? outcomeForQualitativeStep(subject, dataStep, step)
    : null;
}

/**
 * La selección de conceptos con que se bajó la ventana guardada del CIK
 * (`F6-14`). `null` si nunca se ancló una corrida.
 */
async function storedSelectionVersion(cik: string): Promise<string | null> {
  const run = await getIngestionRunRepository().findLatestAnchored(
    SEC_SOURCE_ID,
    COMPANY_FACTS_DATASET_ID,
    cik,
  );

  return run?.selectionVersion ?? null;
}

/**
 * Las acciones de la carátula y, desde `F6-16`, las opciones, su strike y las
 * unidades no consolidadas del XBRL, al corte y por el linaje del emisor.
 */
async function readShareCounts(legalEntityId: string, query: PointInTimeQuery) {
  const selection = await readLineageObservations(
    {
      legalEntityId,
      metricIds: [
        SHARES_OUTSTANDING_CONCEPT,
        OPTIONS_OUTSTANDING_CONCEPT,
        OPTIONS_WEIGHTED_STRIKE_CONCEPT,
        UNVESTED_UNITS_CONCEPT,
      ],
    },
    query,
    {
      corporateActions: getCorporateActionRepository(),
      observations: getObservationRepository(),
    },
  );

  // Un valor nulo no es un conteo: queda afuera y, sin otro, el snapshot lo
  // nombra.
  return selection.rows.flatMap((row) =>
    row.value === null
      ? []
      : [
          {
            concept: row.observation.concept,
            asOf: row.observation.asOf,
            availableAt: row.observation.availableAt,
            value: row.value,
            observationId: row.observation.observationId,
            sourceDocumentId: row.observation.sourceDocumentId,
          },
        ],
  );
}

/**
 * Cinco años y medio de cierres hasta el día del corte —la volatilidad de las
 * opciones pide cinco— y los eventos de la security. Una serie cruda no
 * necesita otra cosa para no ver el futuro: lo posterior al `as_of` se filtra.
 */
async function readPrices(securityId: string, knownAt: string) {
  const prices = getPriceRepository();
  const to = knownAt.slice(0, 10);
  const [closes, events] = await Promise.all([
    prices.loadSeries({
      securityId,
      from: subtractDays(subtractCalendarYears(to, 5), 30),
      to,
      limit: 2_000,
    }),
    prices.loadEvents({ securityId }),
  ]);

  return {
    closes: closes.map((close) => ({
      marketDate: close.marketDate,
      close: close.close,
      currency: close.currency,
    })),
    events: events
      .filter((event) => event.effectiveOn <= to)
      .map((event) => ({
        eventType: event.eventType,
        effectiveOn: event.effectiveOn,
        value: event.value,
        currency: event.currency,
      })),
  };
}

async function assessmentReaders(
  cik: string,
  query: PointInTimeQuery,
  graph: Parameters<typeof issuerFactsAt>[0],
) {
  const classifications = getClassificationRepository();
  const industryResolutions = getIndustryResolutionRepository();
  const operationsMixes = getOperationsMixRepository();
  const businessMixes = getBusinessMixRepository();
  const referenceDatasets = getReferenceDatasetRepository();
  const stored = await classifications.loadClassifications({
    taxonomyId: SEC_SIC_TAXONOMY_ID,
    limit: 10_000,
  });

  return {
    loadSicAssertions: async (subjectId: string) =>
      stored.filter((classification) => classification.subjectId === subjectId),
    loadIndustryResolutions: (subjectId: string) =>
      industryResolutions.assertionsForSubject(subjectId),
    loadIndustryResolution: (resolutionId: string) =>
      industryResolutions.findResolution(resolutionId),
    ...createFundamentalReaders(
      (subjectId) => issuerFactsAt(graph, subjectId, null, query).cik,
    ),
    loadFailureRates: (pointInTime: PointInTimeQuery) =>
      readReferenceDataset(
        FAILURE_RATES_DATASET,
        pointInTime,
        referenceDatasets,
      ),
    costOfCapitalReadings: async (pointInTime: PointInTimeQuery) => {
      const [betas, countryRisk, impliedErp, ratings, regions, evToSales] =
        await Promise.all(
          [
            BETAS_DATASET,
            COUNTRY_RISK_DATASET,
            IMPLIED_ERP_DATASET,
            RATINGS_DATASET,
            COUNTRY_RISK_REGIONS_DATASET,
            EV_SALES_DATASET,
          ].map((datasetId) =>
            readReferenceDataset(datasetId, pointInTime, referenceDatasets),
          ),
        );

      return {
        betas: betas ?? null,
        countryRisk: countryRisk ?? null,
        impliedErp: impliedErp ?? null,
        ratings: ratings ?? null,
        regions: regions ?? null,
        evToSales: evToSales ?? null,
        riskFreeCurves: await readRiskFreeCurves(
          pointInTime,
          referenceDatasets,
        ),
      };
    },
    loadOperationsMix: (subjectId: string, pointInTime: PointInTimeQuery) =>
      readOperationsMix(
        {
          legalEntityId: subjectId,
          cik,
          query: pointInTime,
          declarations: DECLARED_OPERATIONS_MIXES,
        },
        operationsMixes,
      ),
    // La mezcla de negocios (`F6-48`): leerla no llama a un modelo.
    loadBusinessMix: (subjectId: string, pointInTime: PointInTimeQuery) =>
      readBusinessMix(
        {
          legalEntityId: subjectId,
          cik,
          query: pointInTime,
          declarations: DECLARED_BUSINESS_MIXES,
        },
        businessMixes,
      ),
    industryRelease: async (pointInTime: PointInTimeQuery) => {
      const reading = await readReferenceDataset(
        DAMODARAN_INDUSTRY_TAXONOMY,
        pointInTime,
        referenceDatasets,
      );

      return reading === null
        ? null
        : new Map(reading.rows.map((row) => [row.key, row.label]));
    },
  };
}
