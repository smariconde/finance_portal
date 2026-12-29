import { randomUUID } from "node:crypto";

import type { Metadata, Route } from "next";
import Link from "next/link";

import { InfoTip } from "@/app/_components/info-tip";
import { monthTitle } from "@/app/_components/market-format";
import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
import { SectionNav } from "@/app/_components/section-nav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  servesRealData,
  servesWealthAccounts,
} from "@/modules/configuration/domain/config-health";
import { formatCalendarDate } from "@/modules/valuation/domain/display-format";
import type { WealthIncome } from "@/modules/wealth/domain/wealth-income";
import type { ReturnCurrency } from "@/modules/wealth/domain/wealth-returns";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { safeErrorSummary } from "@/server/trading/safe-error";
import { loadReturnsView, type ReturnsView } from "@/server/wealth/returns";

import { DatabaseNotice, Notice, WealthNav } from "../_components/wealth-frame";
import { ReturnsChart } from "./_components/returns-chart";
import { money, RETURNS_GAP } from "./_components/returns-format";
import {
  ReturnsReferences,
  ReturnsSummary,
} from "./_components/returns-panels";

export const metadata: Metadata = {
  title: "Rendimiento | Torii Financiero",
  description: "Cuánto se puso en las cuentas de IOL y cuánto rindió.",
};

/** Ver [ADR 0005](../../../../docs/architecture/adr/0005-request-time-runtime-boundary.md). */
export const instant = false;

const SETTINGS = "/configuracion/patrimonio" as Route;
const linkClass =
  "w-fit rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";
const KINDS = [
  { key: "interest", label: "Renta" },
  { key: "dividend", label: "Dividendos" },
  { key: "amortization", label: "Capital" },
] as const;

function Income({
  income,
  currency,
}: {
  readonly income: WealthIncome;
  readonly currency: ReturnCurrency;
}) {
  const amount = (value: string) =>
    Number(value) === 0 ? (
      <span className="text-muted-foreground">—</span>
    ) : (
      money(currency, value)
    );
  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle as="h2" className="flex items-center gap-0.5">
          Cobrado por mes
          <InfoTip title="Cobrado por mes">
            <p>
              Lo que las inversiones pagaron, al MEP de cada día. Ya está dentro
              de lo ganado: no se suma otra vez.
            </p>
            <p>
              <strong>Capital</strong> es plata prestada que volvió: no es
              ganancia.
            </p>
          </InfoTip>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <Table containerLabel="Lo cobrado en los últimos doce meses">
          <TableCaption className="sr-only">
            Renta, dividendos y capital cobrados en cada mes
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Mes</TableHead>
              {KINDS.map(({ key, label }) => (
                <TableHead key={key} scope="col" className="text-right">
                  {label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {[...income.months].reverse().map((month) => (
              <TableRow key={month.key}>
                <th
                  scope="row"
                  className="px-2 py-1.5 text-left font-normal first-letter:uppercase"
                >
                  {monthTitle(month.key)}
                </th>
                {KINDS.map(({ key }) => (
                  <TableCell key={key} className="numeric text-right">
                    {amount(month[key])}
                  </TableCell>
                ))}
              </TableRow>
            ))}
            <TableRow className="font-medium">
              <th scope="row" className="px-2 py-2 text-left font-medium">
                Total
              </th>
              {KINDS.map(({ key }) => (
                <TableCell key={key} className="numeric text-right">
                  {amount(income.total[key])}
                </TableCell>
              ))}
            </TableRow>
          </TableBody>
        </Table>
        {income.withoutRate === 0 ? null : (
          <p className="text-sm text-warning">
            {income.withoutRate === 1
              ? "Un cobro no está sumado"
              : `${income.withoutRate} cobros no están sumados`}
            : falta el dólar de ese día.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function Returns({ view }: { readonly view: ReturnsView }) {
  const { result, income, currency, transfers } = view;
  return (
    <>
      {transfers.map((row) => (
        <p
          key={`${row.from}:${row.leftOn}:${row.arrivedOn}`}
          className="text-sm text-warning"
        >
          El {formatCalendarDate(row.leftOn)} salió plata de {row.from} y el{" "}
          {formatCalendarDate(row.arrivedOn)} entró lo mismo en {row.to}. Si fue
          un traspaso, en esos días el rendimiento de las dos juntas queda un
          poco corrido.
        </p>
      ))}
      {result.ok ? (
        <>
          <ReturnsSummary returns={result.returns} />
          <Card>
            <CardHeader className="border-b">
              <CardTitle as="h2">Lo que se puso y lo que vale</CardTitle>
            </CardHeader>
            <CardContent>
              <ReturnsChart
                points={result.returns.points}
                currency={currency}
              />
            </CardContent>
          </Card>
        </>
      ) : (
        <Notice title="Todavía no se puede calcular">
          <p>{RETURNS_GAP[result.gap]}</p>
        </Notice>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {result.ok ? <ReturnsReferences returns={result.returns} /> : null}
        <Income income={income} currency={currency} />
      </div>
    </>
  );
}

const href = (holder: string | null, currency: ReturnCurrency) => {
  const query = new URLSearchParams();
  if (holder !== null) query.set("titular", holder);
  if (currency === "ARS") query.set("moneda", "pesos");
  const text = query.toString();
  return `/patrimonio/rendimiento${text === "" ? "" : `?${text}`}`;
};

/** Cuánto se puso y cuánto rindió (`F16-09`, ADR 0093). Lee sólo lo guardado. */
export default async function WealthReturnsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) {
    return <RuntimeLockedNotice health={health} surface="El rendimiento" />;
  }

  let view: ReturnsView | null = null;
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
    const { titular, moneda } = await searchParams;
    const reference = randomUUID();
    try {
      view = await loadReturnsView(
        typeof titular === "string" ? titular : null,
        moneda === "pesos" ? "ARS" : "USD",
        new Date().toISOString(),
      );
    } catch (error) {
      console.error(
        "wealth returns read failed",
        reference,
        safeErrorSummary(error),
      );
    }
    if (view === null) {
      body = <DatabaseNotice reference={reference} />;
    } else if (view.holders.length > 0) {
      body = <Returns view={view} />;
    } else {
      body = (
        <Notice title="Todavía no hay titulares">
          <Link href={SETTINGS} className={linkClass}>
            Agregar un titular
          </Link>
        </Notice>
      );
    }
  }

  const period = view?.result.ok ? view.result.returns : null;
  return (
    <PageContainer>
      <PageHeader
        id="wealth-returns-title"
        title="Rendimiento"
        nav={
          <>
            <WealthNav current="returns" />
            {view === null || view.holders.length < 2 ? null : (
              <SectionNav
                label="Titular"
                current={view.selected ?? "all"}
                items={[
                  {
                    key: "all",
                    label: "Todo",
                    href: href(null, view.currency),
                  },
                  ...view.holders.map(({ holderId, name }) => ({
                    key: holderId,
                    label: name,
                    href: href(holderId, view.currency),
                  })),
                ]}
              />
            )}
            {view === null || view.holders.length === 0 ? null : (
              <SectionNav
                label="Moneda"
                current={view.currency}
                items={[
                  {
                    key: "USD",
                    label: "Dólares",
                    href: href(view.selected, "USD"),
                  },
                  {
                    key: "ARS",
                    label: "Pesos",
                    href: href(view.selected, "ARS"),
                  },
                ]}
              />
            )}
          </>
        }
      >
        {period === null ? null : (
          <p className="text-sm text-muted-foreground">
            Del {formatCalendarDate(period.from)} al{" "}
            {formatCalendarDate(period.to)}, según el valor diario de IOL
          </p>
        )}
      </PageHeader>
      {body}
    </PageContainer>
  );
}
