"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";

import { SectionNav } from "@/app/_components/section-nav";
import { Segmented } from "@/app/_components/segmented";
import { Notice } from "@/app/patrimonio/_components/wealth-frame";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatCalendarDate } from "@/modules/valuation/domain/display-format";
import {
  calendarYears,
  carryPeriod,
  datesFit,
  presetFits,
  readPeriod,
  RETURN_PRESETS,
  windowOf,
  withPeriod,
  type HistorySpan,
  type ReturnPreset,
  type ReturnsPeriod,
} from "@/modules/wealth/domain/returns-window";
import {
  measureReturns,
  type ReturnsSeries,
} from "@/modules/wealth/domain/wealth-returns";

import { ReturnsChart } from "./returns-chart";
import { ReturnsReferences, ReturnsSummary } from "./returns-panels";

const PRESET_LABEL: Record<ReturnPreset, string> = {
  "1m": "1M",
  "3m": "3M",
  "6m": "6M",
  anio: "Este año",
  "1a": "1A",
  todo: "Todo",
};

/** Next refleja el cambio en `useSearchParams` sin volver al servidor. */
function show(period: ReturnsPeriod) {
  const query = withPeriod(window.location.search, period);
  window.history.replaceState(
    null,
    "",
    `${window.location.pathname}${query === "" ? "" : `?${query}`}`,
  );
}

/** Desde y hasta, o un año entero. */
function DateRange({
  span,
  start,
  end,
}: {
  readonly span: HistorySpan;
  readonly start: string;
  readonly end: string;
}) {
  const [from, setFrom] = useState(start);
  const [to, setTo] = useState(end);
  const fits = datesFit(from, to, span);
  const change = (next: { from: string; to: string }) => {
    setFrom(next.from);
    setTo(next.to);
    // Mientras se escribe una fecha queda a medias: se aplica cuando sirve.
    if (datesFit(next.from, next.to, span)) show({ kind: "dates", ...next });
  };
  return (
    <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        Desde
        <Input
          type="date"
          value={from}
          min={span.first}
          max={span.last}
          aria-invalid={!fits}
          onChange={(event) => change({ from: event.target.value, to })}
          className="w-38 text-foreground"
        />
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        Hasta
        <Input
          type="date"
          value={to}
          min={span.first}
          max={span.last}
          aria-invalid={!fits}
          onChange={(event) => change({ from, to: event.target.value })}
          className="w-38 text-foreground"
        />
      </label>
      <div role="group" aria-label="Un año entero" className="flex flex-wrap">
        {calendarYears(span).map((row) => (
          <Button
            key={row.year}
            type="button"
            variant="ghost"
            aria-pressed={
              from === clampTo(row.from, span) && to === clampTo(row.to, span)
            }
            onClick={() =>
              change({
                from: clampTo(row.from, span),
                to: clampTo(row.to, span),
              })
            }
            className="numeric px-2 aria-pressed:bg-muted"
          >
            {row.year}
          </Button>
        ))}
      </div>
      {fits ? null : (
        <p role="alert" className="pb-1.5 text-sm text-destructive">
          {from > to && from !== "" && to !== ""
            ? "«Desde» tiene que ir antes que «Hasta»."
            : "Elegí dos fechas de la historia."}
        </p>
      )}
    </div>
  );
}
const clampTo = (day: string, { first, last }: HistorySpan) =>
  day < first ? first : day > last ? last : day;

/**
 * El rendimiento de un período (`F17-05`), para Patrimonio y Ahorros. Se mide acá, con
 * los días que ya trajo la página: cambiar el período no vuelve a leer la base.
 */
export function ReturnsWorkspace({
  series,
  source,
  aside,
}: {
  readonly series: ReturnsSeries;
  /** De quién es el valor diario. */
  readonly source: string;
  /** Va al lado de las alternativas. */
  readonly aside?: React.ReactNode;
}) {
  const query = useSearchParams();
  const span = useMemo(
    () => ({ first: series.days[0]!.date, last: series.days.at(-1)!.date }),
    [series],
  );
  const text = query.toString();
  const { period, partial, result } = useMemo(() => {
    const chosen = readPeriod(new URLSearchParams(text), span);
    const window = windowOf(chosen, span);
    return {
      period: chosen,
      partial: window !== null,
      result: measureReturns(series, window),
    };
  }, [series, span, text]);
  const [choosing, setChoosing] = useState(period.kind === "dates");
  const returns = result.ok ? result.returns : null;

  return (
    <>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Segmented<ReturnPreset | "fechas">
            label="Período"
            value={
              choosing || period.kind === "dates" ? "fechas" : period.preset
            }
            onChange={(next) => {
              setChoosing(next === "fechas");
              if (next !== "fechas") show({ kind: "preset", preset: next });
            }}
            options={[
              ...RETURN_PRESETS.map((preset) => ({
                value: preset,
                label: PRESET_LABEL[preset],
                ...(presetFits(preset, span)
                  ? {}
                  : { disabled: true, title: "La historia es más corta" }),
              })),
              { value: "fechas" as const, label: "Fechas" },
            ]}
          />
          {returns === null ? null : (
            <p aria-live="polite" className="text-sm text-muted-foreground">
              {partial
                ? `Del cierre del ${formatCalendarDate(returns.from)} al del ${formatCalendarDate(returns.to)}`
                : `Del ${formatCalendarDate(returns.from)} al ${formatCalendarDate(returns.to)}`}
              , según el valor diario de {source}
            </p>
          )}
        </div>
        {choosing ? (
          <DateRange
            span={span}
            start={
              period.kind === "dates"
                ? period.from
                : (returns?.from ?? span.first)
            }
            end={period.kind === "dates" ? period.to : span.last}
          />
        ) : null}
      </div>
      {returns === null ? (
        <Notice title="Nada para medir en esas fechas">
          <p>La cuenta no tuvo plata, o es un solo día.</p>
        </Notice>
      ) : (
        <>
          <ReturnsSummary
            returns={returns}
            partial={partial}
            past={returns.to < span.last}
          />
          <Card>
            <CardHeader className="border-b">
              <CardTitle as="h2">Lo que se puso y lo que vale</CardTitle>
            </CardHeader>
            <CardContent>
              <ReturnsChart
                key={`${returns.from}:${returns.to}:${returns.currency}`}
                points={returns.points}
                opened={Number(returns.opening) !== 0}
                currency={returns.currency}
              />
            </CardContent>
          </Card>
        </>
      )}
      {aside === undefined ? (
        returns === null ? null : (
          <ReturnsReferences returns={returns} />
        )
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          {returns === null ? null : <ReturnsReferences returns={returns} />}
          {aside}
        </div>
      )}
    </>
  );
}

/** Otra vista de lo mismo, sin perder el período elegido. */
export function ReturnsNav<K extends string>({
  items,
  ...rest
}: React.ComponentProps<typeof SectionNav<K>>) {
  const query = useSearchParams();
  return (
    <SectionNav
      {...rest}
      items={items.map((item) => ({
        ...item,
        href: carryPeriod(item.href, query),
      }))}
    />
  );
}
