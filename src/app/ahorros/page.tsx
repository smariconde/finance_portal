import { randomUUID } from "node:crypto";

import { TriangleAlert } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";

import { InfoTip } from "@/app/_components/info-tip";
import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
import { ChangeIndicator, StatTile } from "@/app/_components/stat-tile";
import { formatDateTime } from "@/app/_components/trading-format";
import { HoldingsTable } from "@/app/patrimonio/_components/holdings-table";
import {
  DatabaseNotice,
  Notice,
} from "@/app/patrimonio/_components/wealth-frame";
import { WealthCuts } from "@/app/patrimonio/_components/wealth-cuts";
import {
  servesRealData,
  servesSavingsReading,
  servesTradingData,
} from "@/modules/configuration/domain/config-health";
import { buenosAiresDate } from "@/modules/macro-series/domain/bcra-fx-source";
import {
  SAVINGS_BROKER,
  savingsAge,
  type SavingsPortfolio,
} from "@/modules/savings/domain/savings-portfolio";
import type { SavingsCurrency } from "@/modules/savings/domain/savings-reading";
import {
  formatAmount,
  formatCalendarDate,
  formatSignedAmount,
} from "@/modules/valuation/domain/display-format";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import {
  loadSavingsView,
  type SavingsView,
} from "@/server/savings/savings-view";
import { safeErrorSummary } from "@/server/trading/safe-error";

export const metadata: Metadata = {
  title: "Ahorros | Torii Financiero",
  description: "La cuenta personal de Balanz, en dólar MEP.",
};

/** Ver [ADR 0005](../../../docs/architecture/adr/0005-request-time-runtime-boundary.md). */
export const instant = false;

const linkClass =
  "w-fit rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";
/** El ⓘ de un rótulo mide 24 px: así las cifras quedan a la misma altura. */
const TILE = "[&>span:first-child]:min-h-6";
const whole = (value: string) => formatAmount(value, { scale: 0 });

const CASH: Readonly<Record<SavingsCurrency, (amount: string) => string>> = {
  ARS: (amount) => `$ ${amount}`,
  USD: (amount) => `US$ ${amount}`,
  USD_CABLE: (amount) => `US$ ${amount} cable`,
};

function TotalTile({ savings }: { readonly savings: SavingsPortfolio }) {
  const { portfolio, dayChange } = savings;
  const { totalArs, totalUsd, rate } = portfolio;
  return (
    <StatTile
      size="lg"
      className={TILE}
      label="Total"
      labelAside={
        <InfoTip title="Cómo se calcula el total">
          <p>
            Tenencias y saldos de la cuenta, valuados en pesos por Balanz y
            pasados a dólares con <strong>su dólar MEP</strong>
            {rate === null
              ? "."
              : `: $ ${formatAmount(rate.value, { scale: 2 })}.`}
          </p>
          <p>
            Balanz cuenta el dólar cable uno a uno, así que su total en dólares
            puede diferir.
          </p>
          <p>
            La variación es la que informa Balanz contra el cierre anterior.
          </p>
        </InfoTip>
      }
      value={totalUsd === null ? "—" : `US$ ${whole(totalUsd)}`}
      change={
        dayChange === null ? undefined : (
          <ChangeIndicator
            amount={dayChange.amountArs}
            text={`${formatSignedAmount(dayChange.percent, { scale: 2 })} %`}
            polarity="higher_is_better"
            context="en el día, en pesos"
          />
        )
      }
      detail={totalArs === null ? undefined : `$ ${whole(totalArs)}`}
      footer={
        rate === null ? undefined : `MEP del ${formatCalendarDate(rate.on)}`
      }
    />
  );
}

function CashTile({ savings }: { readonly savings: SavingsPortfolio }) {
  const { cash } = savings.portfolio;
  const held = savings.cash.filter(({ amount }) => Number(amount) !== 0);
  return (
    <StatTile
      size="lg"
      className={TILE}
      label="Sin invertir"
      value={cash.totalUsd === null ? "—" : `US$ ${whole(cash.totalUsd)}`}
      unit={
        cash.percent === null
          ? undefined
          : `${formatAmount(cash.percent, { scale: 1 })} %`
      }
      detail={
        held.length === 0
          ? "Sin saldos"
          : held
              .map(({ currency, amount }) => CASH[currency](whole(amount)))
              .join(" · ")
      }
    />
  );
}

function ReadingTile({
  savings,
  today,
}: {
  readonly savings: SavingsPortfolio;
  readonly today: string;
}) {
  const { days, stale } = savingsAge(savings.on, today);
  const { check } = savings;
  return (
    <StatTile
      size="lg"
      className={TILE}
      label="Última lectura"
      labelAside={
        <InfoTip title="Cómo se actualiza">
          <p>
            Sola, cada vez que entrás a Balanz con la extensión puesta. No hace
            falta abrir ninguna sección.
          </p>
          {check.status === "differs" ? (
            <p>
              Torii suma $ {formatSignedAmount(check.differenceArs!)} respecto
              del total que muestra Balanz.
            </p>
          ) : null}
        </InfoTip>
      }
      value={
        days === 0 ? "Hoy" : days === 1 ? "Ayer" : `Hace ${String(days)} días`
      }
      change={
        stale ? (
          <span className="inline-flex items-center gap-1 text-xs text-warning">
            <TriangleAlert className="size-3.5" aria-hidden="true" />
            Entrá a Balanz para actualizar
          </span>
        ) : undefined
      }
      detail={
        check.status === "matches" ? (
          "Coincide con Balanz"
        ) : (
          <span className="text-warning">No coincide con Balanz</span>
        )
      }
      footer={formatDateTime(savings.capturedAt)}
    />
  );
}

function Savings({
  view,
  today,
}: {
  readonly view: SavingsView;
  readonly today: string;
}) {
  const { savings, companies } = view;
  const { portfolio } = savings;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <TotalTile savings={savings} />
        <CashTile savings={savings} />
        <ReadingTile savings={savings} today={today} />
      </div>
      {portfolio.holdings.length === 0 ? (
        <Notice title="Sin tenencias">
          <p>Balanz no informa ninguna posición en la última lectura.</p>
        </Notice>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <HoldingsTable
            holdings={portfolio.holdings}
            result={portfolio.result}
            companies={companies ?? []}
            broker={SAVINGS_BROKER}
          />
          <WealthCuts
            cuts={portfolio.cuts}
            companiesUnavailable={companies === null}
          />
        </div>
      )}
    </>
  );
}

function MissingSetup() {
  return (
    <Notice title="Falta configuración">
      <Link href={"/configuracion" as Route} className={linkClass}>
        Ver qué falta
      </Link>
    </Notice>
  );
}

/**
 * Los ahorros personales en Balanz (`F17-02`, ADR 0094), aparte de Trading y de
 * Patrimonio. Lee la última foto que mandó la extensión; no pide nada.
 */
export default async function SavingsPage() {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) {
    return <RuntimeLockedNotice health={health} surface="Los ahorros" />;
  }

  const now = new Date().toISOString();
  const reference = randomUUID();
  const served = servesTradingData(health);
  let view: SavingsView | null = null;
  let failed = false;
  if (served) {
    try {
      view = await loadSavingsView(now);
    } catch (error) {
      console.error("savings read failed", reference, safeErrorSummary(error));
      failed = true;
    }
  }

  return (
    <PageContainer>
      <PageHeader id="savings-title" title="Ahorros" />
      {failed ? (
        <DatabaseNotice reference={reference} />
      ) : view !== null ? (
        <Savings view={view} today={buenosAiresDate(now)} />
      ) : !served || !servesSavingsReading(health) ? (
        <MissingSetup />
      ) : (
        <Notice title="Todavía no hay lecturas">
          <p>
            Entrá a Balanz en el navegador que tiene la extensión: la cartera
            llega sola.
          </p>
        </Notice>
      )}
    </PageContainer>
  );
}
