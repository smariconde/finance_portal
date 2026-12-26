"use client";

import {
  AlertTriangle,
  CalendarCheck,
  CalendarClock,
  Check,
  CircleHelp,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";

import { InfoTip } from "@/app/_components/info-tip";
import { Segmented } from "@/app/_components/segmented";
import { Button } from "@/components/ui/button";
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
import { cn } from "@/lib/utils";
import { formatCalendarDate } from "@/modules/valuation/domain/display-format";
import {
  FLOW_HISTORY_DAYS,
  PAYMENT_GRACE_DAYS,
  type FixedIncomeFlows,
  type FlowPayment,
} from "@/modules/wealth/domain/fixed-income-flows";

import {
  KIND_LABEL,
  money,
  PAYS_LABEL,
  reuseText,
  STATE_LABEL,
} from "./flow-labels";

const SHOWN = 10;

type Row = {
  readonly key: string;
  readonly on: string;
  readonly symbol: string;
  readonly detail: string;
  readonly pays: string;
  readonly amount: string;
  readonly amountNote: string | null;
  readonly state: string;
  readonly stateNote: string | null;
  readonly Icon: LucideIcon;
  readonly tone: string;
};

/** Suma de dos importes ya redondeados a centavos. */
const cents = (value: string) => Math.round(Number(value) * 100);
const promised = (row: FlowPayment) =>
  row.interest === null || row.amortization === null
    ? null
    : money(
        row.currency,
        ((cents(row.interest) + cents(row.amortization)) / 100).toFixed(2),
      );

function paymentRow(row: FlowPayment): Row {
  const { collected } = row;
  const estimated = row.certainty === "estimated";
  const amount = promised(row);
  const base = {
    key: row.key,
    symbol: row.symbol,
    detail: `${row.issuer ?? "Emisor no informado"} · ${row.holder}`,
    pays: PAYS_LABEL[row.pays],
  };
  if (collected !== null) {
    return {
      ...base,
      on: collected.on,
      amount: money(collected.currency, collected.amount),
      amountNote:
        row.state === "partial" && amount !== null
          ? `Se esperaban ${amount}`
          : null,
      state: STATE_LABEL[row.state],
      stateNote:
        row.reuse === null ? null : reuseText(row.reuse, collected.currency),
      Icon: row.state === "partial" ? AlertTriangle : Check,
      tone: row.state === "partial" ? "text-warning" : "text-positive",
    };
  }
  const late = row.state === "late";
  return {
    ...base,
    on: row.paysOn,
    amount: amount ?? "Falta el índice",
    amountNote: null,
    state:
      row.state === "expected"
        ? estimated
          ? "Estimado"
          : "Fijo"
        : STATE_LABEL[row.state],
    stateNote: null,
    Icon: late
      ? AlertTriangle
      : row.state === "unverified"
        ? CircleHelp
        : estimated
          ? CalendarClock
          : CalendarCheck,
    tone: late
      ? "text-warning"
      : row.state === "expected" && !estimated
        ? ""
        : "text-muted-foreground",
  };
}

type View = "ahead" | "past";

export function PaymentsCard({ flows }: { readonly flows: FixedIncomeFlows }) {
  const [view, setView] = useState<View>("ahead");
  const [all, setAll] = useState(false);
  const open = flows.payments.filter(({ collected }) => collected === null);
  const rows: Row[] =
    view === "ahead"
      ? [
          // Lo que no llegó va primero, aunque su fecha ya pasó.
          ...open.filter(({ state }) => state !== "expected"),
          ...open.filter(({ state }) => state === "expected"),
        ].map(paymentRow)
      : [
          ...flows.payments
            .filter(({ collected }) => collected !== null)
            .map(paymentRow),
          ...flows.loose.map((row): Row => ({
            key: row.key,
            on: row.on,
            symbol: row.symbol,
            detail: row.holder,
            pays: KIND_LABEL[row.kind],
            amount: money(row.currency, row.amount),
            amountNote: null,
            state: STATE_LABEL.collected,
            stateNote:
              row.reuse === null ? null : reuseText(row.reuse, row.currency),
            Icon: Check,
            tone: "text-positive",
          })),
        ].sort((a, b) => b.on.localeCompare(a.on));
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b">
        <CardTitle as="h2" className="flex items-center gap-0.5">
          Pagos
          <InfoTip title="Pagos" wide>
            <p>
              <strong>Fijo</strong>: el importe está escrito en la emisión.{" "}
              <strong>Estimado</strong>: depende de un índice que todavía no se
              publicó; usa el último y no supone que suba.
            </p>
            <p>
              <strong>Demorado</strong>: pasaron más de {PAYMENT_GRACE_DAYS}{" "}
              días hábiles y el cobro no está en los movimientos de IOL.{" "}
              <strong>Sin confirmar</strong>: falta leer los movimientos, o esa
              emisión se operó justo antes del pago.
            </p>
            <p>
              Un dividendo aparece cuando se cobra: antes nadie lo promete. Los
              cobros son de los últimos {FLOW_HISTORY_DAYS} días.
            </p>
            <p>
              <strong>Reinvertido</strong> es una regla: una compra posterior en
              esa moneda usa primero lo cobrado.
            </p>
          </InfoTip>
        </CardTitle>
        <Segmented
          label="Qué pagos"
          value={view}
          onChange={(next) => {
            setView(next);
            setAll(false);
          }}
          options={[
            { value: "ahead", label: "Por cobrar" },
            { value: "past", label: "Cobrados" },
          ]}
        />
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {view === "ahead"
              ? "Nada por cobrar."
              : `Ningún cobro en los últimos ${FLOW_HISTORY_DAYS} días.`}
          </p>
        ) : (
          <Table containerLabel="Pagos">
            <TableCaption className="sr-only">
              {view === "ahead" ? "Pagos por cobrar" : "Cobros recibidos"}
            </TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Emisión</TableHead>
                <TableHead scope="col">Fecha</TableHead>
                <TableHead scope="col" className="hidden sm:table-cell">
                  Qué paga
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Importe
                </TableHead>
                <TableHead scope="col" className="hidden sm:table-cell">
                  Estado
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(all ? rows : rows.slice(0, SHOWN)).map((row) => {
                const state = (
                  <>
                    <span
                      className={cn("inline-flex items-center gap-1", row.tone)}
                    >
                      <row.Icon
                        aria-hidden="true"
                        className="size-3.5 shrink-0"
                      />
                      {row.state}
                    </span>
                    {row.stateNote === null ? null : (
                      <span className="block text-xs text-muted-foreground">
                        {row.stateNote}
                      </span>
                    )}
                  </>
                );
                return (
                  <TableRow key={row.key}>
                    <th
                      scope="row"
                      className="px-2 py-2 text-left font-medium whitespace-normal"
                    >
                      {row.symbol}
                      <span className="block text-xs font-normal text-muted-foreground">
                        {row.detail}
                      </span>
                      <span className="block text-xs font-normal sm:hidden">
                        {row.pays}
                      </span>
                      <span className="block text-xs font-normal sm:hidden">
                        {state}
                      </span>
                    </th>
                    <TableCell className="numeric">
                      {formatCalendarDate(row.on)}
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      {row.pays}
                    </TableCell>
                    <TableCell className="numeric text-right whitespace-normal">
                      {row.amount}
                      {row.amountNote === null ? null : (
                        <span className="block text-xs text-muted-foreground">
                          {row.amountNote}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      {state}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        {rows.length > SHOWN ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="self-start"
            aria-expanded={all}
            onClick={() => setAll((value) => !value)}
          >
            {all ? "Ver menos" : `Ver los ${rows.length}`}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
