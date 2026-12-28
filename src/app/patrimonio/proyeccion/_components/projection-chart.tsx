"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  XAxis,
  YAxis,
  type MouseHandlerDataParam,
} from "recharts";

import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ProjectionYear } from "@/modules/wealth/domain/wealth-projection";

import { axisAmount, CASE_LABEL, usd, yearsText } from "./projection-format";

const config = {
  range: { label: "De mal a bien", color: "var(--chart-1)" },
  mid: { label: CASE_LABEL.mid, color: "var(--chart-1)" },
  contributed: { label: "Lo puesto", color: "var(--chart-3)" },
} satisfies ChartConfig;

const describe = (row: ProjectionYear) =>
  `${row.year === 0 ? "Hoy" : `En ${yearsText(row.year)}`}: ${
    row.year === 0
      ? usd(row.mid)
      : `de ${usd(row.low)} a ${usd(row.high)}, puesto ${usd(row.contributed)}`
  }`;

/** El rango entre los tres casos y, debajo, lo que sale del bolsillo. */
export function ProjectionChart({
  years,
}: {
  readonly years: readonly ProjectionYear[];
}) {
  const last = years.length - 1;
  const [picked, setPicked] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const active = picked === null ? null : Math.min(picked, last);
  const rows = useMemo(
    () => years.map((row) => ({ ...row, range: [row.low, row.high] })),
    [years],
  );
  const track = (state: MouseHandlerDataParam) => {
    if (state.activeTooltipIndex == null) return;
    const index = Number(state.activeTooltipIndex);
    if (years[index] !== undefined) setPicked(index);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = {
      ArrowRight: Math.min(last, (active ?? last) + 1),
      ArrowLeft: Math.max(0, (active ?? last) - 1),
      Home: 0,
      End: last,
    }[event.key];
    if (event.key === "Escape") setPicked(null);
    else if (next !== undefined) {
      setPicked(next);
      setAnnouncement(describe(years[next]!));
    } else return;
    event.preventDefault();
  };

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ul
        aria-label="Referencias"
        className="flex flex-wrap gap-x-4 gap-y-1 text-xs"
      >
        <li className="flex items-center gap-1.5">
          <span
            className="size-3 rounded-[2px] border border-chart-1 bg-chart-1/20"
            aria-hidden="true"
          />
          De «si va mal» a «si va bien»
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 bg-chart-1" aria-hidden="true" />
          {CASE_LABEL.mid}
        </li>
        <li className="flex items-center gap-1.5">
          <span
            className="w-3 border-t-2 border-dashed border-chart-3"
            aria-hidden="true"
          />
          Lo de hoy más los aportes
        </li>
      </ul>
      <p className="numeric min-h-10 text-sm sm:min-h-5">
        {describe(years[active ?? last]!)}
      </p>
      <div
        role="group"
        tabIndex={0}
        aria-label="Rango de la proyección, año por año"
        aria-describedby="projection-chart-how"
        onKeyDown={onKeyDown}
        className="touch-pan-y rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span id="projection-chart-how" className="sr-only">
          Flechas izquierda y derecha para leer cada año.
        </span>
        <ChartContainer
          config={config}
          className="aspect-auto h-64 w-full"
          initialDimension={{ width: 480, height: 256 }}
        >
          <ComposedChart
            accessibilityLayer={false}
            data={rows}
            margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
            onMouseMove={track}
            onTouchMove={track}
            onTouchStart={track}
            onClick={track}
            onMouseLeave={() => setPicked(null)}
          >
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="year"
              tickLine={false}
              axisLine={false}
              tickMargin={6}
              minTickGap={24}
              tickFormatter={(year: number) =>
                year === 0 ? "Hoy" : String(year)
              }
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={76}
              domain={[0, "auto"]}
              tickFormatter={(value: number) => axisAmount(value)}
            />
            <Area
              type="linear"
              dataKey="range"
              stroke="var(--color-range)"
              strokeOpacity={0.5}
              fill="var(--color-range)"
              fillOpacity={0.18}
              isAnimationActive={false}
              activeDot={false}
            />
            <Line
              type="linear"
              dataKey="mid"
              stroke="var(--color-mid)"
              strokeWidth={2}
              dot={false}
              activeDot={false}
              isAnimationActive={false}
            />
            <Line
              type="linear"
              dataKey="contributed"
              stroke="var(--color-contributed)"
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={false}
              activeDot={false}
              isAnimationActive={false}
            />
            {active === null ? null : (
              <ReferenceLine
                x={years[active]!.year}
                stroke="var(--foreground)"
                strokeOpacity={0.4}
                strokeDasharray="3 3"
              />
            )}
          </ComposedChart>
        </ChartContainer>
      </div>
      <details>
        <summary className="w-fit cursor-pointer rounded-sm text-sm font-medium text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          Ver como tabla
        </summary>
        <Table containerLabel="La proyección año por año">
          <TableCaption className="sr-only">
            Año por año, en dólares de hoy
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Año</TableHead>
              <TableHead scope="col" className="text-right">
                Puesto
              </TableHead>
              {(["low", "mid", "high"] as const).map((key) => (
                <TableHead key={key} scope="col" className="text-right">
                  {CASE_LABEL[key]}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {years.map((row) => (
              <TableRow key={row.year}>
                <th
                  scope="row"
                  className="numeric px-2 py-2 text-left font-normal"
                >
                  {row.year === 0 ? "Hoy" : row.year}
                </th>
                {(["contributed", "low", "mid", "high"] as const).map((key) => (
                  <TableCell key={key} className="numeric text-right">
                    {usd(row[key])}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </details>
      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}
