import "server-only";

import { readReferenceDataset } from "@/modules/reference-data/application/read-reference-dataset";
import { subtractDays } from "@/modules/temporal/domain/calendar-date";
import { pointInTimeQuerySchema } from "@/modules/temporal/domain/point-in-time-query";
import { IMPLIED_ERP_DATASET } from "@/modules/valuation/domain/cost-of-capital";
import type { ProjectionRevision } from "@/modules/wealth/application/wealth-projection-store";
import { idleCash } from "@/modules/wealth/domain/idle-cash";
import {
  annualizedLevels,
  dollarFundRange,
  expectedEquity,
  heldBondYield,
  medianNoteYield,
  type ProjectionReferences,
} from "@/modules/wealth/domain/projection-references";
import { buenosAiresDay } from "@/modules/wealth/domain/wealth-freshness";
import {
  projectionMix,
  type ProjectionMix,
} from "@/modules/wealth/domain/wealth-projection";
import { getReferenceDatasetRepository } from "@/server/persistence/get-reference-dataset-repository";
import { getWealthAccountStore } from "@/server/persistence/trading/get-wealth-account-store";
import { getWealthPolicyStore } from "@/server/persistence/trading/get-wealth-policy-store";
import { getWealthProjectionStore } from "@/server/persistence/trading/get-wealth-projection-store";
import { safeErrorSummary } from "@/server/trading/safe-error";

import { loadDollarNotes } from "./fixed-income";
import { readSp500 } from "./returns";
import { readScenarioBook } from "./scenarios";
import { loadWealthView } from "./wealth-portfolio";

/** Más atrás que cualquier cierre guardado del índice. */
const SINCE = "1988-01-01";
const FUND_DAYS = 60;

export type ProjectionView = {
  readonly hasHolders: boolean;
  /** La lectura más vieja de las cuentas. */
  readonly capturedAt: string | null;
  readonly missing: readonly string[];
  /** `null` sin cartera, sin dólar MEP o si falta leer una cuenta. */
  readonly start: {
    readonly totalUsd: number;
    readonly mix: ProjectionMix;
  } | null;
  readonly saved: ProjectionRevision | null;
  readonly references: ProjectionReferences;
};

/** Una referencia que no se puede leer falta; no tapa la proyección. */
async function orNull<T>(
  name: string,
  read: () => Promise<T | null>,
): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    console.error(`wealth ${name} read failed`, safeErrorSummary(error));
    return null;
  }
}

/** Lo guardado para proyectar (`F16-12`). No habla con IOL ni escribe. */
export async function loadProjection(now: string): Promise<ProjectionView> {
  const today = buenosAiresDay(now);
  const [{ holders, portfolio }, [policy], saved] = await Promise.all([
    loadWealthView(null, now, { withCompanies: false }),
    getWealthPolicyStore().listRevisions(),
    getWealthProjectionStore().readCurrent(),
  ]);
  const [sp500, erp, book, notes, funds] = await Promise.all([
    readSp500(SINCE, today),
    orNull("implied erp", async () => {
      const reading = await readReferenceDataset(
        IMPLIED_ERP_DATASET,
        pointInTimeQuerySchema.parse({
          effectiveAt: now,
          knownAt: now,
          revisionPolicy: "as_known",
          knowledgeBasis: "public_availability",
          sourcePolicyVersion: "source-policy-1.0.0",
        }),
        getReferenceDatasetRepository(),
      );
      return reading === null ? null : expectedEquity(reading.rows);
    }),
    orNull("held bonds", () => readScenarioBook(portfolio)),
    orNull("dollar notes", () => loadDollarNotes(now)),
    orNull("dollar funds", async () =>
      dollarFundRange(
        idleCash({
          accounts: [],
          funds: await getWealthAccountStore().listFundQuotes(
            subtractDays(today, FUND_DAYS),
          ),
          rates: [],
          now,
        }).dollarFunds,
      ),
    ),
  ]);
  const captures = portfolio.accounts
    .flatMap(({ capturedAt }) => (capturedAt === null ? [] : [capturedAt]))
    .sort();
  const total = Number(portfolio.totalUsd ?? 0);
  const mix = projectionMix(portfolio, policy?.policy ?? null);
  return {
    hasHolders: holders.length > 0,
    capturedAt: captures[0] ?? null,
    missing: portfolio.missing,
    start:
      portfolio.totalUsd === null || portfolio.partial || mix === null
        ? null
        : { totalUsd: total, mix },
    saved,
    references: {
      sp500: annualizedLevels(sp500),
      expectedEquity: erp,
      heldBonds: heldBondYield(book),
      dollarNotes: medianNoteYield(notes),
      dollarFunds: funds,
    },
  };
}
