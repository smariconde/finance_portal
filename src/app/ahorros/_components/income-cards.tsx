import { InfoTip } from "@/app/_components/info-tip";
import { monthTitle } from "@/app/_components/market-format";
import {
  money,
  PAYMENT_GAP_LABEL,
  PAYS_LABEL,
} from "@/app/patrimonio/renta-fija/_components/flow-labels";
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
import type { SavingsCollected } from "@/modules/savings/domain/savings-operations";
import { formatCalendarDate } from "@/modules/valuation/domain/display-format";
import type { SavingsPayments } from "@/server/savings/savings-history";

const COLUMNS = [
  { key: "dividend", label: "Dividendos", currency: "USD" },
  { key: "interest", label: "Renta", currency: "USD" },
  { key: "amortization", label: "Capital", currency: "USD" },
  { key: "pesos", label: "En pesos", currency: "ARS" },
] as const;

/** Lo cobrado en los últimos doce meses. */
export function CollectedCard({
  collected,
}: {
  readonly collected: SavingsCollected;
}) {
  const { total } = collected;
  // Sólo lo que tuvo algo: un mes o una columna sin cobros no dice nada.
  const months = collected.months.filter((month) =>
    COLUMNS.some(({ key }) => Number(month[key]) !== 0),
  );
  const columns = COLUMNS.filter(({ key }) =>
    months.some((month) => Number(month[key]) !== 0),
  );
  const amount = (value: string, currency: string) =>
    Number(value) === 0 ? (
      <span className="text-muted-foreground">—</span>
    ) : (
      `${value.startsWith("-") ? "−" : ""}${money(currency, value.replace("-", ""))}`
    );
  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle as="h2" className="flex items-center gap-0.5">
          Cobrado en doce meses
          <InfoTip title="Cobrado en doce meses">
            <p>
              Lo que las inversiones pagaron en los últimos doce meses. Ya está
              dentro de lo ganado: no se suma otra vez.
            </p>
            <p>
              <strong>En pesos</strong> va lo cobrado en pesos menos los gastos
              e impuestos, que Balanz siempre descuenta en pesos: por eso suele
              ser negativo.
            </p>
            <p>
              <strong>Capital</strong> es plata prestada que volvió: no es
              ganancia.
            </p>
          </InfoTip>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {months.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nada en los últimos doce meses.
          </p>
        ) : (
          <Table containerLabel="Lo cobrado en los últimos doce meses">
            <TableCaption className="sr-only">
              Dividendos, renta y capital cobrados en cada mes
            </TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Mes</TableHead>
                {columns.map(({ key, label }) => (
                  <TableHead key={key} scope="col" className="text-right">
                    {label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {months.map((month) => (
                <TableRow key={month.key}>
                  <th
                    scope="row"
                    className="px-2 py-1.5 text-left font-normal first-letter:uppercase"
                  >
                    {monthTitle(month.key)}
                  </th>
                  {columns.map(({ key, currency }) => (
                    <TableCell key={key} className="numeric text-right">
                      {amount(month[key], currency)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
              <TableRow className="font-medium">
                <th scope="row" className="px-2 py-2 text-left font-medium">
                  Total
                </th>
                {columns.map(({ key, currency }) => (
                  <TableCell key={key} className="numeric text-right">
                    {amount(total[key], currency)}
                  </TableCell>
                ))}
              </TableRow>
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

const SHOWN = 8;

/** Los próximos pagos de los bonos y ON que hay hoy. */
export function UpcomingCard({
  payments: { payments, withoutPayments },
}: {
  readonly payments: SavingsPayments;
}) {
  const left = payments.length - SHOWN;
  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle as="h2" className="flex items-center gap-0.5">
          Por cobrar
          <InfoTip title="Por cobrar">
            <p>
              Lo que van a pagar los bonos y las ON que hay hoy, según la ficha
              de cada emisión, igual que en Patrimonio.
            </p>
            <p>Un dividendo no aparece: antes de cobrarlo nadie lo promete.</p>
          </InfoTip>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {payments.length === 0 ? null : (
          <Table containerLabel="Próximos pagos">
            <TableCaption className="sr-only">
              Próximos pagos de bonos y ON
            </TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Emisión</TableHead>
                <TableHead scope="col">Fecha</TableHead>
                <TableHead scope="col" className="text-right">
                  Importe
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payments.slice(0, SHOWN).map((row) => (
                <TableRow key={row.key}>
                  <th
                    scope="row"
                    className="px-2 py-2 text-left font-medium whitespace-normal"
                  >
                    {row.symbol}
                    <span className="block text-xs font-normal text-muted-foreground">
                      {PAYS_LABEL[row.pays]}
                      {row.certainty === "estimated" ? " · estimado" : null}
                    </span>
                  </th>
                  <TableCell className="numeric">
                    {formatCalendarDate(row.paysOn)}
                  </TableCell>
                  <TableCell className="numeric text-right">
                    {row.interest === null || row.amortization === null
                      ? "Falta el índice"
                      : money(
                          row.currency,
                          (
                            (Math.round(Number(row.interest) * 100) +
                              Math.round(Number(row.amortization) * 100)) /
                            100
                          ).toFixed(2),
                        )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {left > 0 ? (
          <p className="text-sm text-muted-foreground">
            {left === 1 ? "Y un pago más" : `Y ${String(left)} pagos más`},
            hasta el {formatCalendarDate(payments.at(-1)!.paysOn)}.
          </p>
        ) : null}
        {withoutPayments.map(({ symbol, gap }) => (
          <p key={symbol} className="text-sm text-warning">
            {symbol}: {PAYMENT_GAP_LABEL[gap]}.
          </p>
        ))}
      </CardContent>
    </Card>
  );
}
