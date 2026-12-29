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

import { linearTicks } from "@/app/_components/chart-ticks";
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

import {
  axisAmount,
  dateTicks,
  gainOf,
  money,
  signedMoney,
  tablePoints,
} from "./returns-format";

const config = {
  contributed: { label: "Lo que se puso", color: "var(--chart-3)" },
  value: { label: "Lo que vale", color: "var(--chart-1)" },
} satisfies ChartConfig;

/** Con el mínimo por debajo de esta parte del máximo, el eje parte de cero. */
const FROM_ZERO_BELOW = 0.5;

/**
 * Lo puesto y lo que vale: la franja entre las dos líneas es lo ganado. Como se lee la
 * distancia y no la altura, un período corto puede acercar el eje.
 */
export function ReturnsChart({
  points,
  opened,
  currency,
}: {
  readonly points: readonly ReturnPoint[];
  /** Ya había plata al empezar: lo puesto la incluye. */
  readonly opened: boolean;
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
        gain: [Number(contributed), Number(value)],
      })),
    [points],
  );
  const { ticks, format } = useMemo(
    () => dateTicks(points.map(({ on }) => on)),
    [points],
  );
  const scale = useMemo(() => {
    const all = rows.flatMap(({ gain }) => gain);
    const [low, high] = [Math.min(...all), Math.max(...all)];
    return linearTicks(
      low >= 0 && low < high * FROM_ZERO_BELOW ? 0 : low,
      high,
    );
  }, [rows]);
  const putLabel = opened ? "Lo que había y se puso" : "Lo que se puso";
  const shown = points[active ?? points.length - 1]!;
  const describe = (point: ReturnPoint) =>
    `${formatCalendarDate(point.on)}: vale ${money(currency, point.value)}, ${opened ? "había y se puso" : "puesto"} ${money(currency, point.contributed)}, ${signedMoney(currency, gainOf(point))}`;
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
          <span className="h-0.5 w-3 bg-chart-3" aria-hidden="true" />
          {putLabel}
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 bg-chart-1" aria-hidden="true" />
          Lo que vale
        </li>
        <li className="flex items-center gap-1.5">
          <span
            className="size-3 rounded-[2px] bg-chart-1/20"
            aria-hidden="true"
          />
          La diferencia
        </li>
      </ul>
      <p className="numeric min-h-10 text-sm sm:min-h-5">{describe(shown)}</p>
      <div
        role="group"
        tabIndex={0}
        aria-label={`${putLabel} y lo que vale, día por día`}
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
          className="aspect-auto h-72 w-full"
          initialDimension={{ width: 480, height: 288 }}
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
              ticks={[...ticks]}
              interval="preserveStart"
              minTickGap={16}
              tickFormatter={format}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={76}
              domain={[scale[0]!, scale.at(-1)!]}
              ticks={scale}
              tickFormatter={(value: number) => axisAmount(value)}
            />
            <Area
              type="linear"
              dataKey="gain"
              stroke="none"
              fill="var(--color-value)"
              fillOpacity={0.16}
              isAnimationActive={false}
              activeDot={false}
            />
            <Line
              type="linear"
              dataKey="contributed"
              stroke="var(--color-contributed)"
              strokeWidth={2}
              dot={false}
              activeDot={false}
              isAnimationActive={false}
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
        <Table containerLabel="Lo puesto y lo que vale en el período">
          <TableCaption className="sr-only">
            Al cierre de cada mes, o de cada semana si el período es corto
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Día</TableHead>
              <TableHead scope="col" className="text-right">
                {opened ? "Había y se puso" : "Puesto"}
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
            {tablePoints(points).map((point) => (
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
