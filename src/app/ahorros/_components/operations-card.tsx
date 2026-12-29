"use client";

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
import type {
  SavingsOperation,
  UnitsCheck,
} from "@/modules/savings/domain/savings-operations";
import { formatCalendarDate } from "@/modules/valuation/domain/display-format";

import {
  costsText,
  FILTERS,
  KIND_LABEL,
  passes,
  signedAmount,
  unitsText,
  type OperationFilter,
} from "./operation-labels";

const SHOWN = 12;

/** Todo lo que pasó en la cuenta, lo último primero. */
export function OperationsCard({
  operations,
  units,
  pendingFrom,
}: {
  readonly operations: readonly SavingsOperation[];
  readonly units: UnitsCheck;
  /** Desde qué día se leyó, si todavía falta lo anterior. */
  readonly pendingFrom: string | null;
}) {
  const [filter, setFilter] = useState<OperationFilter>("all");
  const [all, setAll] = useState(false);
  const rows = operations.filter((row) => passes(row, filter));
  const unknown = operations.filter(({ kind }) => kind === "unknown").length;
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b">
        <CardTitle as="h2" className="flex items-center gap-0.5">
          Movimientos
          <InfoTip title="Movimientos">
            <p>
              Los de Balanz. Los gastos de una operación van en su mismo
              renglón: Balanz los descuenta aparte, siempre en pesos.
            </p>
            <p>
              Torii controla que lo comprado menos lo vendido dé{" "}
              <strong>lo que hay en la cartera</strong>.
            </p>
          </InfoTip>
        </CardTitle>
        <Segmented
          label="Qué movimientos"
          value={filter}
          onChange={(next) => {
            setFilter(next);
            setAll(false);
          }}
          options={FILTERS}
        />
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {pendingFrom === null ? null : (
          <p className="text-sm text-muted-foreground">
            Desde el {formatCalendarDate(pendingFrom)}. Lo anterior se lee solo,
            con Balanz abierto.
          </p>
        )}
        {units.status === "matches" ? (
          <p className="text-sm text-muted-foreground">
            Explican todas las tenencias de la cartera.
          </p>
        ) : units.status === "differs" ? (
          <p className="text-sm text-warning">
            No explican lo que hay de {units.tickers.join(", ")}.
          </p>
        ) : null}
        {unknown === 0 ? null : (
          <p className="text-sm text-warning">
            {unknown === 1
              ? "Uno no se reconoció y no está"
              : `${String(unknown)} no se reconocieron y no están`}{" "}
            en ninguna suma.
          </p>
        )}
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">Ninguno.</p>
        ) : (
          <Table containerLabel="Movimientos de la cuenta">
            <TableCaption className="sr-only">
              Movimientos de Balanz, del último al primero
            </TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Qué</TableHead>
                <TableHead scope="col" className="hidden sm:table-cell">
                  Fecha
                </TableHead>
                <TableHead
                  scope="col"
                  className="hidden text-right sm:table-cell"
                >
                  Cantidad
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Importe
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(all ? rows : rows.slice(0, SHOWN)).map((row) => {
                const quantity = unitsText(row);
                const costs = costsText(row);
                return (
                  <TableRow key={row.key}>
                    <th
                      scope="row"
                      className="px-2 py-2 text-left font-medium whitespace-normal"
                    >
                      {row.ticker ?? KIND_LABEL[row.kind]}
                      <span className="block text-xs font-normal text-muted-foreground">
                        {row.text ??
                          (row.ticker === null ? null : KIND_LABEL[row.kind])}
                      </span>
                      <span className="numeric block text-xs font-normal text-muted-foreground sm:hidden">
                        {formatCalendarDate(row.on)}
                        {quantity === null ? null : ` · ${quantity}`}
                      </span>
                    </th>
                    <TableCell className="numeric hidden sm:table-cell">
                      {formatCalendarDate(row.on)}
                    </TableCell>
                    <TableCell className="numeric hidden text-right sm:table-cell">
                      {quantity ?? "—"}
                    </TableCell>
                    <TableCell className="numeric text-right whitespace-normal">
                      {signedAmount(row)}
                      {costs === null ? null : (
                        <span className="block text-xs text-muted-foreground">
                          {costs}
                        </span>
                      )}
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
            {all ? "Ver menos" : `Ver los ${String(rows.length)}`}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
