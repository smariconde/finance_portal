"use client";

import Link from "next/link";
import { useState } from "react";

import { InfoTip } from "@/app/_components/info-tip";
import { Segmented } from "@/app/_components/segmented";
import { Button } from "@/components/ui/button";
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
import {
  formatAmount,
  formatCalendarDate,
} from "@/modules/valuation/domain/display-format";
import type { NoteGuide } from "@/modules/wealth/domain/contribution-router";

import { rungLabel } from "../plan/_components/plan-labels";

const roomText = (value: string) => `US$ ${formatAmount(value, { scale: 0 })}`;
const SHOWN = 8;

/** Qué tiene cada escalón y qué ON del catálogo lo llenan; no elige una. */
export function NoteGuideSection({
  guide,
  className,
}: {
  readonly guide: NoteGuide;
  readonly className?: string;
}) {
  const rungs = guide.rungs ?? [];
  const [chosen, setChosen] = useState(() =>
    Math.max(
      0,
      rungs.findIndex(({ emptiest }) => emptiest),
    ),
  );
  const [all, setAll] = useState(false);
  const rung = rungs[chosen];
  if (rung === undefined) {
    return (
      <p className="text-sm text-muted-foreground">
        Todavía no hay precios de ON.{" "}
        <Link
          href="/patrimonio/renta-fija/catalogo"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Abrir Renta fija
        </Link>
      </p>
    );
  }
  const { candidates } = rung;
  return (
    <section
      aria-labelledby="note-guide"
      className={cn("flex flex-col gap-3", className)}
    >
      <h3
        id="note-guide"
        className="flex items-center gap-0.5 text-sm font-medium"
      >
        ON que pasan los límites
        <InfoTip title="ON que pasan los límites">
          <p>
            Operan seguido, tienen las puntas cerca y no superan un tope por
            emisor o sector. Van por vencimiento: Torii no elige una.
          </p>
          <p>
            <strong>Entra hasta</strong> es cuánto más se puede comprar de ese
            emisor sin pasar el tope.
          </p>
        </InfoTip>
      </h3>
      {rungs.length < 2 ? null : (
        <Segmented
          label="Escalón"
          value={String(chosen)}
          onChange={(next) => {
            setChosen(Number(next));
            setAll(false);
          }}
          options={rungs.map((option, index) => ({
            value: String(index),
            label: rungLabel(option.fromYears, option.untilYears),
          }))}
        />
      )}
      <p className="text-sm text-muted-foreground">
        {Number(rung.heldUsd) === 0
          ? "Todavía no hay ninguna."
          : `Hay ${roomText(rung.heldUsd)}${rung.emptiest ? ": es el escalón más vacío" : ""}.`}
        {guide.overLimit === 0
          ? null
          : ` ${guide.overLimit} ${guide.overLimit === 1 ? "emisión queda" : "emisiones quedan"} afuera por los topes.`}
      </p>
      {candidates.length === 0 ? (
        <p className="text-sm">Ninguna pasa en este escalón.</p>
      ) : (
        <Table containerLabel="ON que pasan los límites">
          <TableCaption className="sr-only">
            ON que pasan los límites del plan, por vencimiento
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Emisión</TableHead>
              <TableHead scope="col" className="hidden sm:table-cell">
                Sector
              </TableHead>
              <TableHead scope="col" className="text-right">
                Vence
              </TableHead>
              <TableHead scope="col" className="text-right">
                TIR
              </TableHead>
              <TableHead
                scope="col"
                className="hidden text-right sm:table-cell"
              >
                Entra hasta
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(all ? candidates : candidates.slice(0, SHOWN)).map((row) => (
              <TableRow key={row.symbol}>
                <th
                  scope="row"
                  className="px-2 py-2 text-left font-medium whitespace-normal"
                >
                  {row.symbol}
                  <span className="block text-xs font-normal text-muted-foreground">
                    {row.issuer ?? "Emisor no informado"}
                  </span>
                  <span className="numeric block text-xs font-normal sm:hidden">
                    {row.roomUsd === null
                      ? "Sin tope"
                      : `Entra hasta ${roomText(row.roomUsd)}`}
                  </span>
                </th>
                <TableCell className="hidden sm:table-cell">
                  {row.sector ?? "No informado"}
                </TableCell>
                <TableCell className="numeric text-right">
                  {formatCalendarDate(row.maturityDate)}
                </TableCell>
                <TableCell className="numeric text-right">
                  {formatAmount(row.tir, { scale: 2 })} %
                </TableCell>
                <TableCell className="numeric hidden text-right sm:table-cell">
                  {row.roomUsd === null ? "Sin tope" : roomText(row.roomUsd)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {candidates.length > SHOWN ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          aria-expanded={all}
          onClick={() => setAll((value) => !value)}
        >
          {all ? "Ver menos" : `Ver las ${candidates.length}`}
        </Button>
      ) : null}
    </section>
  );
}
