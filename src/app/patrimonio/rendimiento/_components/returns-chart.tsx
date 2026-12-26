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
import { formatCalendarDate } from "@/modules/valuation/domain/display-format";
import type {
  ReturnCurrency,
  ReturnPoint,
} from "@/modules/wealth/domain/wealth-returns";

import { axisAmount, gainOf, money, signedMoney } from "./returns-format";

const config = {
  contributed: { label: "Lo que se puso", color: "var(--chart-3)" },
  value: { label: "Lo que vale", color: "var(--chart-1)" },
} satisfies ChartConfig;

/** El último día de cada mes, y el último de todos. */
const monthEnds = (points: readonly ReturnPoint[]) =>
  points.filter(
    ({ on }, index) => points[index + 1]?.on.slice(0, 7) !== on.slice(0, 7),
  );

/** Lo puesto debajo y lo que vale encima: la distancia es lo ganado. */
export function ReturnsChart({
  points,
  currency,
}: {
  readonly points: readonly ReturnPoint[];
  readonly currency: ReturnCurrency;
}) {
  const [active, setActive] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const rows = useMemo(
    () =>
      points.map(({ on, contributed, value }) => ({
        on,
        contributed: Number(contributed),
        value: Number(value),
      })),
    [points],
  );
  const shown = points[active ?? points.length - 1]!;
  const describe = (point: ReturnPoint) =>
    `${formatCalendarDate(point.on)}: puesto ${money(currency, point.contributed)}, vale ${money(currency, point.value)}, ${signedMoney(currency, gainOf(point))}`;
  const track = (state: MouseHandlerDataParam) => {
    if (state.activeTooltipIndex == null) return;
    const index = Number(state.activeTooltipIndex);
    if (points[index] !== undefined) setActive(index);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const last = points.length - 1;
    const step = event.shiftKey ? 30 : 1;
    const next = {
      ArrowRight: Math.min(last, (active ?? last) + step),
      ArrowLeft: Math.max(0, (active ?? last) - step),
      Home: 0,
      End: last,
    }[event.key];
    if (event.key === "Escape") setActive(null);
    else if (next !== undefined) {
      setActive(next);
      setAnnouncement(describe(points[next]!));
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
            className="size-3 rounded-[2px] border border-chart-3 bg-chart-3/25"
            aria-hidden="true"
          />
          Lo que se puso
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 bg-chart-1" aria-hidden="true" />
          Lo que vale
        </li>
      </ul>
      <p className="numeric min-h-10 text-sm sm:min-h-5">{describe(shown)}</p>
      <div
        role="group"
        tabIndex={0}
        aria-label="Lo que se puso y lo que vale, día por día"
        aria-describedby="returns-chart-how"
        onKeyDown={onKeyDown}
        className="touch-pan-y rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span id="returns-chart-how" className="sr-only">
          Flechas izquierda y derecha para leer cada día; con Mayúsculas, de a
          treinta.
        </span>
        <ChartContainer
          config={config}
          className="aspect-auto h-64 w-full"
          initialDimension={{ width: 480, height: 256 }}
        >
          <ComposedChart
            accessibilityLayer={false}
            data={rows}
            margin={{ top: 8, right: 4, bottom: 0, left: 0 }}
            onMouseMove={track}
            onTouchMove={track}
            onTouchStart={track}
            onClick={track}
            onMouseLeave={() => setActive(null)}
          >
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="on"
              tickLine={false}
              axisLine={false}
              tickMargin={6}
              minTickGap={48}
              tickFormatter={(on: string) =>
                `${on.slice(5, 7)}/${on.slice(2, 4)}`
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
              type="stepAfter"
              dataKey="contributed"
              stroke="var(--color-contributed)"
              fill="var(--color-contributed)"
              fillOpacity={0.2}
              strokeWidth={1.5}
              isAnimationActive={false}
              activeDot={false}
            />
            <Line
              type="linear"
              dataKey="value"
              stroke="var(--color-value)"
              strokeWidth={2}
              dot={false}
              activeDot={false}
              isAnimationActive={false}
            />
            {active === null ? null : (
              <ReferenceLine
                x={shown.on}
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
        <Table containerLabel="Lo puesto y lo que vale al cierre de cada mes">
          <TableCaption className="sr-only">
            Al último día de cada mes
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Día</TableHead>
              <TableHead scope="col" className="text-right">
                Puesto
              </TableHead>
              <TableHead scope="col" className="text-right">
                Vale
              </TableHead>
              <TableHead scope="col" className="text-right">
                Ganado
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {monthEnds(points).map((point) => (
              <TableRow key={point.on}>
                <th
                  scope="row"
                  className="numeric px-2 py-2 text-left font-normal"
                >
                  {formatCalendarDate(point.on)}
                </th>
                <TableCell className="numeric text-right">
                  {money(currency, point.contributed)}
                </TableCell>
                <TableCell className="numeric text-right">
                  {money(currency, point.value)}
                </TableCell>
                <TableCell className="numeric text-right">
                  {signedMoney(currency, gainOf(point))}
                </TableCell>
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
