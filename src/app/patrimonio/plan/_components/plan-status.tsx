import { InfoTip } from "@/app/_components/info-tip";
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
import { formatAmount } from "@/modules/valuation/domain/display-format";
import type {
  PlanClassStatus,
  PlanLimit,
  PlanStatus,
} from "@/modules/wealth/domain/contribution-router";

import { LIMIT_LABEL, PLAN_CLASS_LABEL, rungLabel } from "./plan-labels";

const one = (value: string) => formatAmount(value, { scale: 1 });
const usd = (value: string) => `US$ ${formatAmount(value, { scale: 0 })}`;
const clamp = (value: string) => Math.min(100, Math.max(0, Number(value)));

const STATE = {
  below: { text: "Falta", tone: "text-warning" },
  within: { text: "En banda", tone: "text-muted-foreground" },
  above: { text: "Sobra", tone: "text-warning" },
} as const;

/** La barra es lo que hay; la raya, el objetivo. */
function Bar({ row }: { readonly row: PlanClassStatus }) {
  return (
    <span
      aria-hidden="true"
      className="relative mt-1.5 block h-1.5 rounded-full bg-muted"
    >
      <span
        className="block h-full rounded-full bg-primary"
        style={{ width: `${clamp(row.percent)}%` }}
      />
      <span
        className="absolute -top-1 h-3.5 w-0.5 rounded-full bg-foreground"
        style={{ left: `calc(${clamp(row.targetPercent)}% - 1px)` }}
      />
    </span>
  );
}

function Classes({ status }: { readonly status: PlanStatus }) {
  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle as="h2" className="flex items-center gap-0.5">
          Objetivo y realidad
          <InfoTip title="Objetivo y realidad">
            <p>
              La barra es lo que hay hoy y la raya, el objetivo. Los porcentajes
              son sobre las dos cuentas juntas, en dólar MEP.
            </p>
            <p>
              <strong>Liquidez</strong> es el saldo más los fondos y las
              cauciones.
            </p>
          </InfoTip>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Table containerLabel="Objetivo y realidad por clase">
          <TableCaption className="sr-only">
            Peso de cada clase hoy contra su objetivo
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col" className="pl-0">
                Clase
              </TableHead>
              <TableHead scope="col" className="text-right">
                Hoy
              </TableHead>
              <TableHead scope="col" className="text-right">
                Objetivo
              </TableHead>
              <TableHead
                scope="col"
                className="hidden text-right sm:table-cell"
              >
                Valor
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {status.classes.map((row) => (
              <TableRow key={row.key}>
                <th
                  scope="row"
                  className="w-full min-w-32 py-2.5 pr-3 text-left font-normal"
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="font-medium">
                      {PLAN_CLASS_LABEL[row.key]}
                    </span>
                    {row.state === null ? null : (
                      <span className={`text-xs ${STATE[row.state].tone}`}>
                        {STATE[row.state].text}
                      </span>
                    )}
                  </span>
                  <Bar row={row} />
                </th>
                <TableCell className="numeric text-right font-medium">
                  {one(row.percent)} %
                </TableCell>
                <TableCell className="numeric text-right">
                  {one(row.targetPercent)} %
                  {row.bandPoints === null ? null : (
                    <span className="block text-xs text-muted-foreground">
                      ± {one(row.bandPoints)}
                    </span>
                  )}
                </TableCell>
                <TableCell className="numeric hidden text-right sm:table-cell">
                  {usd(row.valueUsd)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {Number(status.outsideUsd) === 0 ? null : (
          <p className="text-sm text-muted-foreground">
            {usd(status.outsideUsd)} no entran en ninguna clase.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

const figure = (limit: PlanLimit, value: string) =>
  limit.kind === "reserve" ? usd(value) : `${one(value)} %`;

function Limits({ status }: { readonly status: PlanStatus }) {
  const { limits, rungs, unknownNotes } = status;
  if (limits.length === 0 && rungs.length === 0) return null;
  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle as="h2">
          {limits.length === 0 ? "Escalera de ON" : "Límites"}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        {limits.length === 0 ? null : (
          <dl className="divide-y">
            {limits.map((limit) => (
              <div
                key={limit.kind}
                className="flex items-baseline justify-between gap-4 py-2 first:pt-0"
              >
                <dt>
                  {LIMIT_LABEL[limit.kind]}
                  {limit.name === null ? null : (
                    <span className="block text-xs text-muted-foreground">
                      {limit.name}
                    </span>
                  )}
                </dt>
                <dd className="numeric shrink-0 text-right">
                  <span
                    className={limit.broken ? "font-medium text-warning" : ""}
                  >
                    {figure(limit, limit.now)}
                  </span>{" "}
                  <span className="text-muted-foreground">
                    {limit.kind === "reserve" ? "de" : "tope"}{" "}
                    {figure(limit, limit.limit)}
                  </span>
                  {limit.broken ? (
                    <span className="block text-xs text-warning">
                      {limit.kind === "reserve" ? "Incompleta" : "Pasado"}
                    </span>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {rungs.length === 0 ? null : (
          <div>
            {limits.length === 0 ? null : (
              <h3 className="mb-1 font-medium">Escalera de ON</h3>
            )}
            <dl className="divide-y">
              {rungs.map((rung) => (
                <div
                  key={rung.untilYears}
                  className="flex justify-between gap-4 py-2"
                >
                  <dt>{rungLabel(rung.fromYears, rung.untilYears)}</dt>
                  <dd className="numeric">
                    {rung.count === 0 ? "Vacío" : usd(rung.valueUsd)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}
        {unknownNotes.length === 0 ? null : (
          <p className="text-warning">
            Sin emisor, sector o vencimiento: {unknownNotes.join(", ")}. Estos
            límites no las cuentan.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export function PlanStatusCards({ status }: { readonly status: PlanStatus }) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <Classes status={status} />
      <Limits status={status} />
    </div>
  );
}
