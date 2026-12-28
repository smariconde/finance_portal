import { InfoTip } from "@/app/_components/info-tip";
import { pnlTone } from "@/app/_components/trading-format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  formatAmount,
  formatCalendarDate,
  formatSignedAmount,
} from "@/modules/valuation/domain/display-format";
import type { FundKind } from "@/modules/wealth/domain/cafci-funds";
import {
  REPO_TARIFF,
  type CashCurrency,
  type ExitGap,
  type FundReading,
  type IdleCash,
  type IdleExit,
} from "@/modules/wealth/domain/idle-cash";

const SYMBOL: Record<CashCurrency, string> = { ARS: "$", USD: "US$" };
const EXIT_LABEL: Record<IdleExit["kind"], string> = {
  repo: "Caución",
  fund: "Fondo de liquidez",
  remunerated: "Cuenta remunerada",
};
const GAP_TEXT: Record<ExitGap, string> = {
  not_asked: "Se lee con la rueda abierta, de 11 a 17",
  no_rate: "IOL no informó la tasa",
  stale_rate: "La última tasa leída es vieja",
  rate_not_published: "IOL no publica cuánto paga",
  no_fund: "Sin dato de un fondo de rescate en el día",
  no_return: "Falta historia para estimarlo",
};
const KIND_LABEL: Record<FundKind, string> = {
  money_market: "Liquidez",
  fixed_income: "Renta fija",
  mixed: "Renta mixta",
  other: "Otro",
};

const percent = (value: string) => `${formatAmount(value, { scale: 2 })} %`;
const days = (count: number) => (count === 1 ? "1 día" : `${count} días`);

function Exit({
  exit,
  currency,
}: {
  readonly exit: IdleExit;
  readonly currency: CashCurrency;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{EXIT_LABEL[exit.kind]}</dt>
      <dd className="flex flex-col gap-0.5">
        {exit.net === null ? (
          <span className="text-sm text-muted-foreground">
            {GAP_TEXT[exit.gap!]}
          </span>
        ) : (
          <>
            <span
              className={`font-medium tabular-nums ${pnlTone(exit.net) ?? ""}`}
            >
              {SYMBOL[currency]}
              {"\u00a0"}
              {formatSignedAmount(exit.net)}
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {percent(exit.netAnnual!)} anual neto
              {exit.grossAnnual === null
                ? null
                : `, de ${percent(exit.grossAnnual)}`}
            </span>
          </>
        )}
        {exit.name === null ? null : (
          <span className="text-xs text-muted-foreground">{exit.name}</span>
        )}
        {exit.on === null ? null : (
          <span className="text-xs text-muted-foreground">
            Dato del {formatCalendarDate(exit.on)}
          </span>
        )}
      </dd>
    </div>
  );
}

function DollarFunds({ funds }: { readonly funds: readonly FundReading[] }) {
  return (
    <details className="border-t pt-4">
      <summary className="w-fit cursor-pointer rounded-sm text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        Fondos en dólares para la reserva
      </summary>
      <Table className="mt-3">
        <TableHeader>
          <TableRow>
            <TableHead>Fondo</TableHead>
            <TableHead>Qué es</TableHead>
            <TableHead className="text-right">Rindió</TableHead>
            <TableHead className="text-right">Rescate</TableHead>
            <TableHead className="text-right">Costo anual</TableHead>
            <TableHead>Calificación</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {funds.map(({ fund, result }) => (
            <TableRow key={fund.code}>
              <TableCell className="min-w-48 whitespace-normal">
                {fund.name}
              </TableCell>
              <TableCell>{KIND_LABEL[fund.kind]}</TableCell>
              <TableCell className="text-right tabular-nums">
                {result === null ? "—" : percent(result.annual)}
              </TableCell>
              <TableCell className="text-right">
                {fund.redemptionDays === 0
                  ? "En el día"
                  : fund.redemptionDays === 1
                    ? "1 día hábil"
                    : `${fund.redemptionDays} días hábiles`}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {percent(fund.annualCost)}
              </TableCell>
              <TableCell>{fund.rating ?? "Sin calificar"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="mt-3 text-sm text-muted-foreground">
        Fuente: planilla diaria de CAFCI. El rendimiento es el del último mes
        llevado a un año, ya sin el costo del fondo, y no asegura el próximo.
      </p>
    </details>
  );
}

/** Cuánta plata está quieta, hasta cuándo y qué dejaría (`F16-08`). */
export function IdleCashCard({ idle }: { readonly idle: IdleCash }) {
  const { term, rows, dollarFunds } = idle;
  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle as="h2" className="flex items-center gap-0.5">
          Plata quieta
          <InfoTip title="Cómo se calcula">
            <p>
              <strong>Libre</strong> es lo que IOL da por disponible después de
              pagar las compras que todavía liquidan.
            </p>
            <p>
              <strong>Caución</strong>: la tasa menos la comisión de IOL (
              {percent(REPO_TARIFF.annualCommission.ARS)} anual en pesos,{" "}
              {percent(REPO_TARIFF.annualCommission.USD)} en dólares), el
              derecho de mercado y el IVA. Tarifario del{" "}
              {formatCalendarDate(REPO_TARIFF.readOn)}.
            </p>
            <p>
              <strong>Fondo de liquidez</strong>: sólo fondos de mercado de
              dinero que devuelven la plata en el día. Se estima con lo que
              rindió en el último mes.
            </p>
            <p>Torii sólo informa: no coloca nada.</p>
          </InfoTip>
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Qué dejaría en {days(term.days)}: del {formatCalendarDate(term.from)}{" "}
          al {formatCalendarDate(term.until)}
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <ul className="flex flex-col divide-y">
          {rows.map((row) => (
            <li
              key={`${row.holderId}:${row.currency}`}
              className="grid gap-x-6 gap-y-3 py-4 first:pt-0 last:pb-0 md:grid-cols-[minmax(0,1fr)_minmax(0,3fr)]"
            >
              <div className="flex flex-col gap-0.5">
                <span className="text-xs text-muted-foreground">
                  {row.name}, libre
                </span>
                <span className="text-lg font-semibold tabular-nums">
                  {SYMBOL[row.currency]}
                  {"\u00a0"}
                  {formatAmount(row.amount, { scale: 0 })}
                </span>
              </div>
              <dl className="grid gap-4 sm:grid-cols-3">
                {row.exits.map((exit) => (
                  <Exit key={exit.kind} exit={exit} currency={row.currency} />
                ))}
              </dl>
            </li>
          ))}
        </ul>
        {dollarFunds.length === 0 ? null : <DollarFunds funds={dollarFunds} />}
      </CardContent>
    </Card>
  );
}
