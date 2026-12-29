import { InMemoryClassificationRepository } from "@/modules/classification/infrastructure/in-memory-classification-repository";
import {
  DEMO_IDENTITY_GRAPH,
  DEMO_IDENTITY_IDS,
} from "@/modules/identity/infrastructure/demo-identity-fixtures";
import { InMemoryPriceRepository } from "@/modules/prices/infrastructure/in-memory-price-repository";
import {
  readValuationResult,
  type ValuationResultReading,
} from "@/modules/valuation/application/read-valuation-result";
import {
  readValuedCompanies,
  type ValuedCompaniesReading,
} from "@/modules/valuation/application/read-valued-companies";
import { runValuation } from "@/modules/valuation/application/run-valuation";
import type { ValuationInput } from "@/modules/valuation/domain/valuation-input";
import {
  outcomeForAssessment,
  queueValuationJob,
} from "@/modules/valuation/domain/valuation-job";
import {
  DEMO_VALUATION_AS_OF,
  DEMO_VALUATION_INPUT,
} from "@/modules/valuation/infrastructure/demo-valuation-fixtures";
import { createInMemoryMarketExpectationsRepository } from "@/modules/valuation/infrastructure/in-memory-market-expectations-repository";
import { createInMemoryValuationJobStore } from "@/modules/valuation/infrastructure/in-memory-valuation-job-store";
import { createInMemoryValuationRunRepository } from "@/modules/valuation/infrastructure/in-memory-valuation-run-repository";

const decimal = (value: number) => String(Number(value.toFixed(6)));

/**
 * Las empresas del portal sintético de los evals: inventadas, valuadas con el
 * motor real. Cada una es `FixtureCo` con otros supuestos, así que pasan o
 * fallan los mismos controles que una corrida de verdad.
 */
type SyntheticCompany = {
  readonly ticker: string;
  readonly legalName: string;
  /** Se suma al crecimiento de cada período. */
  readonly growthShift: number;
  readonly ebitMargin: string;
  readonly returnOnCapital: string;
  readonly terminalGrowth: string;
  /** El cierre crudo del día de la corrida; `null` si no se guardó. */
  readonly close: string | null;
  readonly scenarios: boolean;
};

const NAMED_COMPANIES: readonly SyntheticCompany[] = [
  {
    ticker: "FXCO",
    legalName: "FixtureCo Global Inc.",
    growthShift: 0,
    ebitMargin: "0.18",
    returnOnCapital: "0.12",
    terminalGrowth: "0.02",
    close: "14",
    scenarios: true,
  },
  {
    ticker: "NORX",
    legalName: "Norte Sintético Corp.",
    growthShift: 0.04,
    ebitMargin: "0.25",
    returnOnCapital: "0.2",
    terminalGrowth: "0.02",
    close: "31",
    scenarios: false,
  },
  {
    ticker: "SURQ",
    legalName: "Sur Sintético Inc.",
    growthShift: 0.1,
    ebitMargin: "0.3",
    returnOnCapital: "0.25",
    terminalGrowth: "0.025",
    close: "27",
    scenarios: false,
  },
  {
    ticker: "LUNQ",
    legalName: "Luna Sintética Holdings",
    growthShift: -0.03,
    ebitMargin: "0.1",
    returnOnCapital: "0.09",
    terminalGrowth: "0.02",
    close: "11.5",
    scenarios: false,
  },
  {
    // Crece a perpetuidad más que la libre de riesgo: el motor la rechaza.
    ticker: "NOVQ",
    legalName: "Nova Sintética Ltd.",
    growthShift: 0,
    ebitMargin: "0.18",
    returnOnCapital: "0.12",
    terminalGrowth: "0.05",
    close: "22",
    scenarios: false,
  },
];

/** Cuántas empresas tenía valuadas el owner al escribir las preguntas. */
const COMPANIES = 21;

/** Las demás, para que la lista pese lo que pesa la real. */
const FILLER_COMPANIES: readonly SyntheticCompany[] = Array.from(
  { length: COMPANIES - NAMED_COMPANIES.length },
  (_, index) => ({
    ticker: `QZ${String.fromCharCode(65 + index)}`,
    legalName: `Empresa Sintética ${index + 1}`,
    growthShift: 0.01 * (index % 5),
    ebitMargin: decimal(0.15 + 0.01 * (index % 10)),
    returnOnCapital: "0.15",
    terminalGrowth: "0.02",
    close: decimal(9 + ((index * 7) % 13)),
    scenarios: false,
  }),
);

export const SYNTHETIC_COMPANIES: readonly SyntheticCompany[] = [
  ...NAMED_COMPANIES,
  ...FILLER_COMPANIES,
];

const id = (block: string, index: number) =>
  `5e${block}0000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`;

type SyntheticSubject = ValuationInput["subject"];

function subjectOf(index: number): SyntheticSubject {
  return index === 0
    ? DEMO_VALUATION_INPUT.subject
    : {
        legalEntityId: id("a1", index),
        securityId: id("b1", index),
        listingId: id("c1", index),
        depositaryProgramId: null,
      };
}

/** El snapshot de una empresa, para el motor o para simular sobre él. */
export function syntheticValuationInput(ticker: string): ValuationInput {
  const index = SYNTHETIC_COMPANIES.findIndex(
    (company) => company.ticker === ticker,
  );
  const company = SYNTHETIC_COMPANIES[index];
  if (company === undefined) throw new Error(`Unknown synthetic ${ticker}.`);
  return {
    ...DEMO_VALUATION_INPUT,
    subject: subjectOf(index),
    periods: DEMO_VALUATION_INPUT.periods.map((period) => ({
      ...period,
      revenueGrowth: decimal(
        Number(period.revenueGrowth) + company.growthShift,
      ),
      ebitMargin: company.ebitMargin,
    })),
    terminal: {
      ...DEMO_VALUATION_INPUT.terminal,
      growth: company.terminalGrowth,
      ebitMargin: company.ebitMargin,
      returnOnCapital: company.returnOnCapital,
    },
    scenarios: company.scenarios ? DEMO_VALUATION_INPUT.scenarios : null,
  };
}

/** El grafo de la demo más un emisor, una acción y un símbolo por empresa. */
function syntheticGraph() {
  const { fixtureCoEntity, fixtureCoClassA, fixtureCoXnasListing } =
    DEMO_IDENTITY_IDS;
  const entity = DEMO_IDENTITY_GRAPH.legalEntities.find(
    (row) => row.legalEntityId === fixtureCoEntity,
  )!;
  const security = DEMO_IDENTITY_GRAPH.securities.find(
    (row) => row.securityId === fixtureCoClassA,
  )!;
  const listing = DEMO_IDENTITY_GRAPH.listings.find(
    (row) => row.listingId === fixtureCoXnasListing,
  )!;
  const symbol = DEMO_IDENTITY_GRAPH.listingSymbols.find(
    (row) => row.symbol === "FXCO",
  )!;
  const extra = SYNTHETIC_COMPANIES.map((company, index) => ({
    company,
    index,
    subject: subjectOf(index),
  })).slice(1);

  return {
    ...DEMO_IDENTITY_GRAPH,
    legalEntities: [
      ...DEMO_IDENTITY_GRAPH.legalEntities,
      ...extra.map(({ company, subject }) => ({
        ...entity,
        legalEntityId: subject.legalEntityId,
        legalName: company.legalName,
      })),
    ],
    securities: [
      ...DEMO_IDENTITY_GRAPH.securities,
      ...extra.map(({ subject }) => ({
        ...security,
        securityId: subject.securityId,
        issuerLegalEntityId: subject.legalEntityId,
      })),
    ],
    listings: [
      ...DEMO_IDENTITY_GRAPH.listings,
      ...extra.map(({ subject }) => ({
        ...listing,
        listingId: subject.listingId!,
        securityId: subject.securityId,
      })),
    ],
    listingSymbols: [
      ...DEMO_IDENTITY_GRAPH.listingSymbols,
      ...extra.map(({ company, index, subject }) => ({
        ...symbol,
        listingSymbolId: id("d1", index),
        listingId: subject.listingId!,
        symbol: company.ticker,
      })),
    ],
  };
}

export type SyntheticCompanies = {
  readonly list: () => Promise<ValuedCompaniesReading>;
  readonly get: (ticker: string) => Promise<ValuationResultReading>;
};

export async function syntheticCompanies(
  now: string,
): Promise<SyntheticCompanies> {
  const jobs = createInMemoryValuationJobStore();
  const runs = createInMemoryValuationRunRepository();
  const prices = new InMemoryPriceRepository();
  const graph = syntheticGraph();

  for (const [index, company] of SYNTHETIC_COMPANIES.entries()) {
    const at = `2025-07-20T12:00:${String(index).padStart(2, "0")}.000Z`;
    const run = await runs.record(
      runValuation(syntheticValuationInput(company.ticker), {
        now: () => at,
        newValuationRunId: () => id("e1", index),
      }),
    );
    if (company.close !== null)
      await prices.writeSeries(
        [
          {
            securityId: run.subject.securityId,
            marketDate: DEMO_VALUATION_AS_OF,
            close: company.close,
            currency: "USD",
          },
        ],
        [],
      );
    const job = queueValuationJob({
      jobId: id("f1", index),
      ticker: company.ticker,
      knownAt: at,
      createdAt: at,
    });
    const claimToken = id("f2", index);
    await jobs.insert(job);
    await jobs.claim({
      jobId: job.jobId,
      startedAt: at,
      claimToken,
      staleBefore: at,
    });
    await jobs.finish({
      jobId: job.jobId,
      claimToken,
      finishedAt: at,
      outcome: outcomeForAssessment(
        {
          legalEntityId: run.subject.legalEntityId,
          securityId: run.subject.securityId,
          listingId: run.subject.listingId,
          cik: "0000999901",
          hasAnnualFundamentals: true,
          methodStatus: "selected",
          assetProfile: "non_financial_mature",
          method: "fcff_base",
          rigor: "standard",
          unsupportedReason: null,
        },
        { valuationRunId: run.valuationRunId, runStatus: run.status },
      ),
    });
  }

  const universe = { loadState: async () => ({ graph, memberships: [] }) };

  return {
    list: () =>
      readValuedCompanies(
        { today: now.slice(0, 10) },
        { runs, subjects: async () => graph, prices },
      ),
    get: (ticker) =>
      readValuationResult(
        { ticker },
        {
          jobs,
          runs,
          universe,
          classifications: new InMemoryClassificationRepository(),
          cedears: {
            loadRegistry: async () => ({
              programs: graph.depositaryPrograms,
              ratios: graph.depositaryRatios,
            }),
          },
          prices,
          expectations: createInMemoryMarketExpectationsRepository(),
          fundamentals: () => ({
            readFundamentals: async () => [],
            fiscalYearAnchors: async () => [],
          }),
        },
      ),
  };
}
