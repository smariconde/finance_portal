import { randomUUID } from "node:crypto";

import type { Metadata } from "next";

import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
import {
  DatabaseNotice,
  Notice,
} from "@/app/patrimonio/_components/wealth-frame";
import { ReturnsChart } from "@/app/patrimonio/rendimiento/_components/returns-chart";
import { RETURNS_GAP } from "@/app/patrimonio/rendimiento/_components/returns-format";
import {
  ReturnsReferences,
  ReturnsSummary,
} from "@/app/patrimonio/rendimiento/_components/returns-panels";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  servesRealData,
  servesSavingsReading,
  servesTradingData,
} from "@/modules/configuration/domain/config-health";
import { formatCalendarDate } from "@/modules/valuation/domain/display-format";
import type { ReturnsGap } from "@/modules/wealth/domain/wealth-returns";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import {
  loadSavingsHistory,
  type SavingsHistoryView,
} from "@/server/savings/savings-history";
import { safeErrorSummary } from "@/server/trading/safe-error";

import { MissingSetup, NoReadings, SavingsNav } from "../_components/frame";
import { CollectedCard, UpcomingCard } from "../_components/income-cards";
import { OperationsCard } from "../_components/operations-card";

export const metadata: Metadata = {
  title: "Historia de los ahorros | Torii Financiero",
  description: "Cuánto se puso en la cuenta de Balanz y cuánto rindió.",
};

/** Ver [ADR 0005](../../../../docs/architecture/adr/0005-request-time-runtime-boundary.md). */
export const instant = false;

const GAP: Record<ReturnsGap, string> = {
  ...RETURNS_GAP,
  no_history:
    "Todavía no llegó el valor de cada día. Se lee solo, con Balanz abierto.",
  too_short: "Hace falta más de un día de historia.",
  missing_day: "A la historia de Balanz le faltan días en el medio.",
  no_money: "En lo que se leyó, la cuenta nunca tuvo plata.",
};

function History({ view }: { readonly view: SavingsHistoryView }) {
  const { returns: result, coverage, payments } = view;
  return (
    <>
      {result.ok ? (
        <>
          <ReturnsSummary returns={result.returns} />
          <Card>
            <CardHeader className="border-b">
              <CardTitle as="h2">Lo que se puso y lo que vale</CardTitle>
            </CardHeader>
            <CardContent>
              <ReturnsChart points={result.returns.points} currency="USD" />
            </CardContent>
          </Card>
          <ReturnsReferences returns={result.returns} />
        </>
      ) : (
        <Notice title="Todavía no se puede calcular">
          <p>{GAP[result.gap]}</p>
        </Notice>
      )}
      {coverage === null ? null : (
        <>
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <CollectedCard collected={view.collected} />
            {payments === null ? null : <UpcomingCard payments={payments} />}
          </div>
          <OperationsCard
            operations={view.operations}
            units={view.units}
            pendingFrom={view.complete ? null : coverage.from}
          />
        </>
      )}
    </>
  );
}

/** Cuánto se puso, cuánto rindió y qué pasó en la cuenta (`F17-03`, ADR 0094). */
export default async function SavingsHistoryPage() {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) {
    return (
      <RuntimeLockedNotice
        health={health}
        surface="La historia de los ahorros"
      />
    );
  }

  const reference = randomUUID();
  const served = servesTradingData(health);
  let view: SavingsHistoryView | null = null;
  let failed = false;
  if (served) {
    try {
      view = await loadSavingsHistory(new Date().toISOString());
    } catch (error) {
      console.error(
        "savings history read failed",
        reference,
        safeErrorSummary(error),
      );
      failed = true;
    }
  }
  const empty =
    view !== null &&
    view.coverage === null &&
    !view.returns.ok &&
    view.returns.gap === "no_history";
  const period = view?.returns.ok ? view.returns.returns : null;

  return (
    <PageContainer>
      <PageHeader
        id="savings-history-title"
        title="Historia"
        nav={<SavingsNav current="history" />}
      >
        {period === null ? null : (
          <p className="text-sm text-muted-foreground">
            Del {formatCalendarDate(period.from)} al{" "}
            {formatCalendarDate(period.to)}, en dólares, según el valor diario
            de Balanz
          </p>
        )}
      </PageHeader>
      {failed ? (
        <DatabaseNotice reference={reference} />
      ) : view !== null && !empty ? (
        <History view={view} />
      ) : !served || !servesSavingsReading(health) ? (
        <MissingSetup />
      ) : (
        <NoReadings />
      )}
    </PageContainer>
  );
}
