import { randomUUID } from "node:crypto";

import { DatabaseZap, TriangleAlert } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";

import { InfoTip } from "@/app/_components/info-tip";
import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
import { SectionNav } from "@/app/_components/section-nav";
import { StatTile } from "@/app/_components/stat-tile";
import { formatDateTime } from "@/app/_components/trading-format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  servesRealData,
  servesWealthAccounts,
} from "@/modules/configuration/domain/config-health";
import {
  formatAmount,
  formatCalendarDate,
  formatSignedAmount,
} from "@/modules/valuation/domain/display-format";
import type {
  AccountReading,
  WealthPortfolio,
} from "@/modules/wealth/domain/wealth-portfolio";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { safeErrorSummary } from "@/server/trading/safe-error";
import {
  loadWealthView,
  type WealthHolderReading,
  type WealthView,
} from "@/server/wealth/wealth-portfolio";

import { HoldingsTable } from "./_components/holdings-table";
import { WealthCuts } from "./_components/wealth-cuts";
import { PART_LABEL } from "./_components/wealth-labels";
import { WealthSync } from "./_components/wealth-sync";

export const metadata: Metadata = {
  title: "Patrimonio | Torii Financiero",
  description: "Las cuentas de IOL como una sola cartera, en dólar MEP.",
};

/** Ver [ADR 0005](../../../docs/architecture/adr/0005-request-time-runtime-boundary.md). */
export const instant = false;

const SETTINGS = "/configuracion/patrimonio" as Route;
const linkClass =
  "w-fit rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";
/** El ⓘ de un rótulo mide 24 px: así las cifras quedan a la misma altura. */
const TILE = "[&>span:first-child]:min-h-6";
const whole = (value: string) => formatAmount(value, { scale: 0 });
const inPesos = (value: string) => `$ ${whole(value)}`;

function Notice({
  title,
  icon,
  children,
}: {
  readonly title: string;
  readonly icon?: React.ReactNode;
  readonly children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2" className="flex items-center gap-2">
          {icon}
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm text-muted-foreground">
        {children}
      </CardContent>
    </Card>
  );
}

function RateTip({ portfolio }: { readonly portfolio: WealthPortfolio }) {
  return (
    <InfoTip title="Cómo se calcula el total">
      <p>
        Posiciones y saldos de la <strong>cuenta argentina</strong> de IOL,
        incluido lo que todavía liquida. Lo que haya en su cuenta de Estados
        Unidos no entra.
      </p>
      <p>
        IOL valúa en pesos. Se pasa a dólares con el <strong>MEP de IOL</strong>
        {portfolio.rate === null
          ? ", que todavía no se leyó."
          : `: $ ${formatAmount(portfolio.rate.value, { scale: 2 })}, del ${formatCalendarDate(portfolio.rate.on)}.`}
      </p>
    </InfoTip>
  );
}

function Totals({ portfolio }: { readonly portfolio: WealthPortfolio }) {
  const { cash, totalArs, totalUsd, partial, missing, rate } = portfolio;
  return (
    <>
      <StatTile
        size="lg"
        className={TILE}
        label={partial ? "Total parcial" : "Total"}
        labelAside={<RateTip portfolio={portfolio} />}
        value={totalUsd === null ? "—" : `US$ ${whole(totalUsd)}`}
        detail={
          totalArs === null
            ? rate === null
              ? "Falta el dólar MEP"
              : "Sin lectura"
            : inPesos(totalArs)
        }
        change={
          partial ? (
            <span className="inline-flex items-center gap-1 text-xs text-warning">
              <TriangleAlert className="size-3.5" aria-hidden="true" />
              Falta {missing.join(" y ")}
            </span>
          ) : undefined
        }
        footer={
          rate === null ? undefined : `MEP del ${formatCalendarDate(rate.on)}`
        }
      />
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
        detail={`${inPesos(cash.ars)} y US$ ${whole(cash.usd)}`}
      />
    </>
  );
}

const CONNECTION_TEXT: Partial<
  Record<WealthHolderReading["connection"], string>
> = {
  not_connected: "Conectar con IOL",
  expired: "Venció: reconectar",
  rejected: "IOL cortó el acceso: reconectar",
  expiring: "El acceso vence pronto",
};

/** Cuánto hay en cada cuenta, cuándo se leyó y si da lo mismo que IOL. */
function AccountTile({
  account,
  holder,
}: {
  readonly account: AccountReading;
  readonly holder: WealthHolderReading;
}) {
  const differs = [
    ["las posiciones", account.positionsCheck],
    ["el patrimonio", account.equityCheck],
  ] as const;
  const gaps = differs.filter(([, check]) => check.status === "differs");
  const text = CONNECTION_TEXT[holder.connection];
  return (
    <StatTile
      className={TILE}
      label={account.name}
      labelAside={
        gaps.length === 0 ? undefined : (
          <InfoTip title="No coincide con IOL">
            {gaps.map(([what, check]) => (
              <p key={what}>
                En {what}, Torii suma ${" "}
                {formatSignedAmount(check.differenceArs!)} respecto de lo que
                informa IOL.
              </p>
            ))}
          </InfoTip>
        )
      }
      value={
        account.totalUsd !== null
          ? `US$ ${whole(account.totalUsd)}`
          : account.totalArs !== null
            ? inPesos(account.totalArs)
            : "—"
      }
      detail={
        account.capturedAt === null ? (
          "Sin lectura"
        ) : gaps.length > 0 ? (
          <span className="text-warning">No coincide con IOL</span>
        ) : account.positionsCheck.status === "matches" ? (
          "Coincide con IOL"
        ) : undefined
      }
      change={
        text === undefined ? undefined : (
          <Link href={SETTINGS} className={`${linkClass} text-xs`}>
            {text}
          </Link>
        )
      }
      footer={
        account.capturedAt === null
          ? undefined
          : `Leída ${formatDateTime(account.capturedAt)}`
      }
    />
  );
}

function Portfolio({ view }: { readonly view: WealthView }) {
  const { portfolio, holders, companies } = view;
  const read = portfolio.accounts.some((row) => row.capturedAt !== null);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Totals portfolio={portfolio} />
        {portfolio.accounts.map((account) => (
          <AccountTile
            key={account.holderId}
            account={account}
            holder={holders.find(
              (holder) => holder.holderId === account.holderId,
            )!}
          />
        ))}
      </div>
      {!read ? null : portfolio.holdings.length === 0 ? (
        <Notice title="Sin tenencias">
          <p>IOL no informa ninguna posición en lo que se leyó.</p>
        </Notice>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <HoldingsTable
            holdings={portfolio.holdings}
            result={portfolio.result}
            companies={companies ?? []}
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

/**
 * Las cuentas de IOL como una cartera (`F16-03`, ADR 0093). El render lee sólo lo
 * guardado; lo que falta lo pide `WealthSync` cuando la página ya está a la vista.
 */
export default async function WealthPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) {
    return <RuntimeLockedNotice health={health} surface="El patrimonio" />;
  }

  let nav: React.ReactNode;
  let actions: React.ReactNode;
  let body: React.ReactNode;
  if (!servesWealthAccounts(health)) {
    body = (
      <Notice title="Falta configuración">
        <Link href={SETTINGS} className={linkClass}>
          Ver qué falta
        </Link>
      </Notice>
    );
  } else {
    const { titular } = await searchParams;
    let view: WealthView | null = null;
    const reference = randomUUID();
    try {
      view = await loadWealthView(
        typeof titular === "string" ? titular : null,
        new Date().toISOString(),
      );
    } catch (error) {
      console.error("wealth read failed", reference, safeErrorSummary(error));
    }
    if (view === null) {
      body = (
        <Notice
          title="Base de trading no disponible"
          icon={<DatabaseZap className="size-4 shrink-0" aria-hidden="true" />}
        >
          <p>
            Referencia{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
              {reference}
            </code>
          </p>
        </Notice>
      );
    } else if (view.holders.length === 0) {
      body = (
        <Notice title="Todavía no hay titulares">
          <p>Agregá a cada titular y conectá su cuenta de IOL.</p>
          <Link href={SETTINGS} className={linkClass}>
            Agregar un titular
          </Link>
        </Notice>
      );
    } else {
      const { holders } = view;
      nav =
        holders.length < 2 ? undefined : (
          <SectionNav
            label="Titular"
            current={view.selected ?? "all"}
            items={[
              { key: "all", label: "Todo", href: "/patrimonio" },
              ...holders.map((holder) => ({
                key: holder.holderId,
                label: holder.name,
                href: `/patrimonio?titular=${holder.holderId}`,
              })),
            ]}
          />
        );
      actions = holders.some(
        ({ connection }) =>
          connection === "connected" || connection === "expiring",
      ) ? (
        <WealthSync
          failures={holders.flatMap((holder) =>
            holder.failures.map((failure) => ({
              holder: holder.name,
              part: PART_LABEL[failure.part],
              code: failure.code,
            })),
          )}
        />
      ) : undefined;
      body = <Portfolio view={view} />;
    }
  }

  return (
    <PageContainer>
      <PageHeader
        id="wealth-title"
        title="Patrimonio"
        nav={nav}
        actions={actions}
      />
      {body}
    </PageContainer>
  );
}
