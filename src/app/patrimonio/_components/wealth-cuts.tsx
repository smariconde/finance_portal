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
  CutKey,
  CutSlice,
} from "@/modules/wealth/domain/wealth-portfolio";
import { formatAmount } from "@/modules/valuation/domain/display-format";

import { sliceLabel } from "./wealth-labels";

const CUTS = [
  { value: "class", label: "Clase" },
  { value: "currency", label: "Moneda" },
  { value: "sector", label: "Sector" },
  { value: "issuer", label: "Emisor" },
] as const;
const SHOWN = 8;

/**
 * Cómo se reparte la cartera. La barra vive en la celda, así la tabla es su
 * propio equivalente accesible; todos los cortes suman lo mismo, con lo que está
 * sin invertir y lo que no se pudo clasificar a la vista.
 */
export function WealthCuts({
  cuts,
  companiesUnavailable,
}: {
  readonly cuts: Readonly<Record<CutKey, readonly CutSlice[]>>;
  readonly companiesUnavailable: boolean;
}) {
  const [cut, setCut] = useState<CutKey>("class");
  const [all, setAll] = useState(false);
  const slices = cuts[cut];
  const shown = all ? slices : slices.slice(0, SHOWN);
  const label = CUTS.find((option) => option.value === cut)!.label;

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle as="h2" className="flex items-center gap-0.5">
          Cómo se reparte
          <InfoTip title="Cómo se reparte">
            <p>
              <strong>Moneda</strong> es en qué paga el instrumento, no con qué
              se compró: un CEDEAR comprado en pesos cuenta como dólares.
            </p>
            <p>
              <strong>Sector</strong>: un ETF o un fondo es «Diversificado». Las
              ON usan el sector de la ficha de IOL y los CEDEAR, el de su
              empresa.
            </p>
            <p>
              <strong>Sin clasificar</strong> es lo que la fuente no dice o
              contradice. No se reparte entre los demás.
            </p>
          </InfoTip>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Segmented
          label="Corte"
          options={CUTS}
          value={cut}
          onChange={(next) => {
            setCut(next);
            setAll(false);
          }}
        />
        {cut === "sector" && companiesUnavailable ? (
          <p className="text-xs text-warning">
            Falta el sector de los CEDEAR: la base de análisis no respondió.
          </p>
        ) : null}
        {slices.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Sin un total no hay porcentajes.
          </p>
        ) : (
          <Table containerLabel={`Reparto por ${label.toLowerCase()}`}>
            <TableCaption className="sr-only">
              Reparto por {label.toLowerCase()}, en porcentaje del total y en
              dólares MEP
            </TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="pl-0">
                  {label}
                </TableHead>
                <TableHead scope="col" className="text-right">
                  %
                </TableHead>
                <TableHead scope="col" className="text-right">
                  US$
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((slice) => (
                <TableRow key={slice.key}>
                  <th
                    scope="row"
                    className="w-full min-w-28 py-2 pr-2 text-left font-normal whitespace-normal"
                  >
                    {sliceLabel(cut, slice.key)}
                    <span
                      aria-hidden="true"
                      className="mt-1 block h-1.5 rounded-full bg-muted"
                    >
                      <span
                        className="block h-full rounded-full bg-primary"
                        style={{
                          width: `${Math.min(100, Math.max(0, Number(slice.percent)))}%`,
                        }}
                      />
                    </span>
                  </th>
                  <TableCell className="numeric text-right">
                    {formatAmount(slice.percent, { scale: 1 })}
                  </TableCell>
                  <TableCell className="numeric text-right">
                    {slice.valueUsd === null
                      ? "—"
                      : formatAmount(slice.valueUsd, { scale: 0 })}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {slices.length > SHOWN ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="self-start"
            aria-expanded={all}
            onClick={() => setAll((value) => !value)}
          >
            {all ? "Ver menos" : `Ver los ${slices.length}`}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
