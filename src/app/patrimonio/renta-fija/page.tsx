import { randomUUID } from "node:crypto";

import type { Metadata, Route } from "next";
import Link from "next/link";

import { InfoTip } from "@/app/_components/info-tip";
import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
import { formatDateTime } from "@/app/_components/trading-format";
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
import type { FlowBucket } from "@/modules/wealth/domain/fixed-income-flows";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { safeErrorSummary } from "@/server/trading/safe-error";
import { loadFlowsView, type FlowsView } from "@/server/wealth/flows";

import { NoteGuideSection } from "../_components/note-guide";
import {
  DatabaseNotice,
  FixedIncomeNav,
  Notice,
  WealthNav,
} from "../_components/wealth-frame";
import { BLOCK_TEXT } from "../plan/_components/plan-labels";
import { FlowChart } from "./_components/flow-chart";
import {
  monthLabel,
  NO_INDEX,
  PAYMENT_GAP_LABEL,
  usd,
} from "./_components/flow-labels";
import { MaturitiesCard } from "./_components/maturities-card";
import { PaymentsCard } from "./_components/payments-card";

export const metadata: Metadata = {
  title: "Cobros de renta fija | Torii Financiero",
  description: "Qué falta cobrar, cuándo vence cada emisión y qué se cobró.",
};

/** Ver [ADR 0005](../../../../docs/architecture/adr/0005-request-time-runtime-boundary.md). */
export const instant = false;

const SETTINGS = "/configuracion/patrimonio" as Route;
const linkClass =
  "w-fit rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";

/** Los importes ya vienen en centavos: se suman enteros. */
const add = (...values: readonly string[]) =>
  (
    values.reduce(
      (total, value) => total + Math.round(Number(value) * 100),
      0,
    ) / 100
  ).toFixed(2);

function MonthsCard({ months }: { readonly months: readonly FlowBucket[] }) {
  const rows = months.map(({ key, contractual, estimated }) => ({
    key,
    interest: add(contractual.interest, estimated.interest),
    amortization: add(contractual.amortization, estimated.amortization),
    estimated:
      Number(estimated.interest) > 0 || Number(estimated.amortization) > 0,
  }));
  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle as="h2">Próximos 12 meses</CardTitle>
      </CardHeader>
      <CardContent>
        <Table containerLabel="Por cobrar en los próximos 12 meses">
          <TableCaption className="sr-only">
            Renta y capital por cobrar en cada mes, en dólares
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Mes</TableHead>
              <TableHead scope="col" className="text-right">
                Renta
              </TableHead>
              <TableHead scope="col" className="text-right">
                Capital
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.key}>
                <th
                  scope="row"
                  className="px-2 py-1.5 text-left font-normal first-letter:uppercase"
                >
                  {monthLabel(row.key)}
                  {row.estimated ? (
                    <span className="block text-xs text-muted-foreground">
                      en parte estimado
                    </span>
                  ) : null}
                </th>
                {[row.interest, row.amortization].map((value, index) => (
                  <TableCell key={index} className="numeric text-right">
                    {Number(value) === 0 ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      usd(value)
                    )}
                  </TableCell>
                ))}
              </TableRow>
            ))}
            <TableRow className="font-medium">
              <th scope="row" className="px-2 py-2 text-left font-medium">
                Total
              </th>
              <TableCell className="numeric text-right">
                {usd(add(...rows.map(({ interest }) => interest)))}
              </TableCell>
              <TableCell className="numeric text-right">
                {usd(add(...rows.map(({ amortization }) => amortization)))}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function Ladder({ ladder }: { readonly ladder: FlowsView["ladder"] }) {
  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle as="h2">Escalera de ON</CardTitle>
      </CardHeader>
      <CardContent>
        {ladder === null ? (
          <p className="text-sm text-muted-foreground">
            El plan no tiene escalones de vencimiento.{" "}
            <Link href="/patrimonio/plan" className={linkClass}>
              Abrir el plan
            </Link>
          </p>
        ) : "blocked" in ladder ? (
          <p className="text-sm text-muted-foreground">
            {BLOCK_TEXT[ladder.blocked]}
          </p>
        ) : (
          <NoteGuideSection guide={ladder} />
        )}
      </CardContent>
    </Card>
  );
}

function Flows({ view }: { readonly view: FlowsView }) {
  const { flows, maturities, rate } = view;
  const nothing =
    maturities.length === 0 &&
    flows.payments.length === 0 &&
    flows.loose.length === 0;
  return (
    <>
      {view.missing.length === 0 ? null : (
        <p className="text-sm text-warning">
          Falta leer una cuenta: {view.missing.join(" y ")}.
        </p>
      )}
      {nothing ? (
        <Notice title="Todavía no hay renta fija en las cuentas">
          <Link href="/patrimonio/renta-fija/catalogo" className={linkClass}>
            Ver el catálogo
          </Link>
        </Notice>
      ) : null}
      {flows.quarters.length === 0 ? null : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <Card>
            <CardHeader className="border-b">
              <CardTitle as="h2" className="flex items-center gap-0.5">
                Lo que falta cobrar
                <InfoTip title="Lo que falta cobrar">
                  <p>
                    Por trimestre y en dólares, si no se vende nada.{" "}
                    <strong>Capital</strong> es la plata prestada que vuelve: no
                    es ganancia.
                  </p>
                  <p>
                    <strong>Fijo</strong> es lo que paga en dólares una emisión.{" "}
                    <strong>Estimado</strong> es lo que ajusta por un índice y
                    todo lo que paga en pesos
                    {rate === null
                      ? ", que hoy no se puede pasar a dólares"
                      : `, al MEP del ${formatCalendarDate(rate.on)}`}
                    .
                  </p>
                </InfoTip>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <FlowChart quarters={flows.quarters} beyond={flows.beyond} />
            </CardContent>
          </Card>
          <MonthsCard months={flows.months} />
        </div>
      )}
      {flows.withoutPayments.length === 0 &&
      flows.withoutAmount.length === 0 ? null : (
        <Notice title="Lo que no está en la cuenta">
          <ul className="flex flex-col gap-1">
            {flows.withoutPayments.map(({ symbol, gap }) => (
              <li key={symbol}>
                <span className="font-medium text-foreground">{symbol}</span>:{" "}
                {PAYMENT_GAP_LABEL[gap]}.
              </li>
            ))}
            {flows.withoutAmount.map((symbol) => (
              <li key={symbol}>
                <span className="font-medium text-foreground">{symbol}</span>:{" "}
                {NO_INDEX}. Se sabe la fecha, no el importe.
              </li>
            ))}
          </ul>
        </Notice>
      )}
      {flows.payments.length === 0 && flows.loose.length === 0 ? null : (
        <PaymentsCard flows={flows} />
      )}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {maturities.length === 0 ? null : <MaturitiesCard rows={maturities} />}
        <Ladder ladder={view.ladder} />
      </div>
    </>
  );
}

/**
 * Los cobros de renta fija (`F16-07`, ADR 0093): qué falta cobrar, qué llegó y qué
 * escalón está vacío. Lee sólo lo guardado.
 */
export default async function FixedIncomeFlowsPage() {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) {
    return <RuntimeLockedNotice health={health} surface="La renta fija" />;
  }

  let view: FlowsView | null = null;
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
    const reference = randomUUID();
    try {
      view = await loadFlowsView(new Date().toISOString());
    } catch (error) {
      console.error(
        "wealth flows read failed",
        reference,
        safeErrorSummary(error),
      );
    }
    if (view === null) {
      body = <DatabaseNotice reference={reference} />;
    } else if (view.hasHolders) {
      body = <Flows view={view} />;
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

  return (
    <PageContainer>
      <PageHeader
        id="fixed-income-flows-title"
        title="Renta fija"
        nav={
          <>
            <WealthNav current="fixed-income" />
            <FixedIncomeNav current="flows" />
          </>
        }
      >
        {view?.capturedAt ? (
          <p className="text-sm text-muted-foreground">
            Cuentas de IOL leídas {formatDateTime(view.capturedAt)}
          </p>
        ) : null}
      </PageHeader>
      {body}
    </PageContainer>
  );
}
