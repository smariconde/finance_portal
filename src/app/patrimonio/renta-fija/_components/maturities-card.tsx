"use client";

import { useState } from "react";

import { Segmented } from "@/app/_components/segmented";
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
import { formatCalendarDate } from "@/modules/valuation/domain/display-format";
import type { Maturity } from "@/server/wealth/flows";

import { CLASS_LABEL } from "../../_components/wealth-labels";
import { usd } from "./flow-labels";

type Order = "maturity" | "issuer" | "sector";
const UNKNOWN = {
  issuer: "Emisor no informado",
  sector: "Sector no informado",
};

/** Cuándo vence cada emisión, agrupada por quién la debe o en qué trabaja. */
export function MaturitiesCard({
  rows,
}: {
  readonly rows: readonly Maturity[];
}) {
  const [order, setOrder] = useState<Order>("maturity");
  const groupOf = (row: Maturity) =>
    order === "maturity" ? "" : (row[order] ?? UNKNOWN[order]);
  const groups = new Map<string, Maturity[]>();
  for (const row of [...rows].sort(
    (a, b) =>
      groupOf(a).localeCompare(groupOf(b), "es") ||
      (a.maturityDate ?? "9").localeCompare(b.maturityDate ?? "9") ||
      a.symbol.localeCompare(b.symbol),
  )) {
    groups.set(groupOf(row), [...(groups.get(groupOf(row)) ?? []), row]);
  }
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b">
        <CardTitle as="h2">Vencimientos</CardTitle>
        <Segmented
          label="Agrupar"
          value={order}
          onChange={setOrder}
          options={[
            { value: "maturity", label: "Fecha" },
            { value: "issuer", label: "Emisor" },
            { value: "sector", label: "Sector" },
          ]}
        />
      </CardHeader>
      <CardContent>
        <Table containerLabel="Vencimientos">
          <TableCaption className="sr-only">
            Vencimiento y valor de cada emisión en cartera
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Emisión</TableHead>
              <TableHead scope="col">Vence</TableHead>
              <TableHead scope="col" className="text-right">
                Valor
              </TableHead>
            </TableRow>
          </TableHeader>
          {[...groups].map(([name, list]) => (
            <TableBody key={name}>
              {name === "" ? null : (
                <TableRow>
                  <th
                    scope="rowgroup"
                    colSpan={3}
                    className="bg-muted/50 px-2 py-1.5 text-left text-xs font-medium"
                  >
                    {name}
                  </th>
                </TableRow>
              )}
              {list.map((row) => (
                <TableRow key={`${row.assetClass}:${row.symbol}`}>
                  <th
                    scope="row"
                    className="px-2 py-2 text-left font-medium whitespace-normal"
                  >
                    {row.symbol}
                    <span className="block text-xs font-normal text-muted-foreground">
                      {[
                        CLASS_LABEL[row.assetClass],
                        order === "issuer" ? null : row.issuer,
                        order === "sector" ? null : row.sector,
                      ]
                        .filter((part) => part !== null)
                        .join(" · ")}
                    </span>
                  </th>
                  <TableCell className="numeric">
                    {row.maturityDate === null
                      ? "No informado"
                      : formatCalendarDate(row.maturityDate)}
                  </TableCell>
                  <TableCell className="numeric text-right">
                    {row.valueUsd === null ? "Sin dólar" : usd(row.valueUsd)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          ))}
        </Table>
      </CardContent>
    </Card>
  );
}
