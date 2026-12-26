"use client";

import { ArrowUp } from "lucide-react";
import {
  CartesianGrid,
  Scatter,
  ScatterChart,
  XAxis,
  YAxis,
  usePlotArea,
  useXAxisScale,
  useYAxisScale,
} from "recharts";

import { linearTicks } from "@/app/_components/chart-ticks";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { formatAmount } from "@/modules/valuation/domain/display-format";
import type {
  CatalogCurve,
  CatalogRow,
} from "@/modules/wealth/domain/fixed-income-catalog";

import { curveGapLabel } from "./catalog-labels";

const config = {
  issue: { label: "Emisión", color: "var(--muted-foreground)" },
  held: { label: "En cartera", color: "var(--chart-1)" },
  curve: { label: "Curva", color: "var(--chart-2)" },
} satisfies ChartConfig;

const RADIUS = 5;
type Point = {
  readonly row: CatalogRow;
  readonly x: number;
  readonly y: number;
};

/** Los decimales que la marca necesita, nunca de más. */
const tick = (value: number) =>
  formatAmount(value.toFixed(2), {
    scale: Number.isInteger(value) ? 0 : Number.isInteger(value * 10) ? 1 : 2,
  });

export const describeRow = (row: CatalogRow, measure: string) =>
  `${row.symbol}${row.issuer === null ? "" : `, ${row.issuer}`}: ${measure} ${formatAmount(row.reading!.tir, { scale: 2 })} %, duration ${formatAmount(row.reading!.modified, { scale: 2 })} años${row.curveGap === null ? "" : `, ${curveGapLabel(row)}`}${row.held ? ", en cartera" : ""}`;

type Box = readonly [x0: number, y0: number, x1: number, y1: number];
const overlaps = (a: Box, b: Box) =>
  a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/**
 * Qué puntos llevan su código escrito: el elegido y lo que ya se tiene siempre
 * prueban primero; los demás, sólo si entran sin tapar a otro.
 */
function placeLabels(
  marks: readonly {
    readonly symbol: string;
    readonly cx: number;
    readonly cy: number;
    readonly first: boolean;
    readonly active: boolean;
  }[],
  left: number,
  right: number,
) {
  const taken: Box[] = marks.map(({ cx, cy }) => [
    cx - RADIUS,
    cy - RADIUS,
    cx + RADIUS,
    cy + RADIUS,
  ]);
  const labels: { symbol: string; x: number; y: number; end: boolean }[] = [];
  for (const mark of [...marks].sort(
    (a, b) => Number(b.first) - Number(a.first),
  )) {
    const width = mark.symbol.length * 8.5;
    for (const end of [false, true]) {
      const x = mark.cx + (end ? -1 : 1) * (RADIUS + (mark.active ? 8 : 4));
      const box: Box = end
        ? [x - width, mark.cy - 7, x, mark.cy + 7]
        : [x, mark.cy - 7, x + width, mark.cy + 7];
      if (
        box[0] < left ||
        box[2] > right ||
        taken.some((other) => overlaps(box, other))
      ) {
        continue;
      }
      taken.push(box);
      labels.push({ symbol: mark.symbol, x, y: mark.cy, end });
      break;
    }
  }
  return labels;
}

/** La ley argentina va llena y la extranjera cortada, igual que en la leyenda. */
export const curveDash = (law: CatalogCurve["law"]) =>
  law === "foreign" ? "6 4" : undefined;

function Curves({ curves }: { readonly curves: readonly CatalogCurve[] }) {
  const x = useXAxisScale();
  const y = useYAxisScale();
  if (x === undefined || y === undefined) return null;
  return (
    <g aria-hidden="true" className="pointer-events-none">
      {curves.map((curve) => (
        <polyline
          key={curve.law ?? "all"}
          data-curve={curve.law ?? "all"}
          points={curve.points
            .map((point) => `${x(point.duration)},${y(point.tir)}`)
            .join(" ")}
          className="fill-none stroke-[var(--color-curve)]"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeDasharray={curveDash(curve.law)}
        />
      ))}
    </g>
  );
}

/** Cada punto es un control: se enfoca con Tab y dice todo en su nombre. */
function Points({
  points,
  measure,
  selected,
  onSelect,
}: {
  readonly points: readonly Point[];
  readonly measure: string;
  readonly selected: string | null;
  readonly onSelect: (symbol: string) => void;
}) {
  const x = useXAxisScale();
  const y = useYAxisScale();
  const plot = usePlotArea();
  if (x === undefined || y === undefined || plot === undefined) return null;
  const marks = points.map((point) => ({
    row: point.row,
    symbol: point.row.symbol,
    cx: x(point.x) ?? 0,
    cy: y(point.y) ?? 0,
    active: point.row.symbol === selected,
    first: point.row.held || point.row.symbol === selected,
  }));
  return (
    <g>
      {marks.map(({ row, cx, cy }) => {
        const active = row.symbol === selected;
        const select = () => onSelect(row.symbol);
        return (
          <g
            key={row.symbol}
            role="button"
            tabIndex={0}
            aria-label={describeRow(row, measure)}
            aria-pressed={active}
            className="cursor-pointer outline-none [&:focus-visible>.focus-ring]:opacity-100"
            onClick={select}
            onFocus={select}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                select();
              }
            }}
          >
            <circle cx={cx} cy={cy} r={12} className="fill-transparent" />
            {row.held ? (
              <rect
                x={cx - RADIUS}
                y={cy - RADIUS}
                width={RADIUS * 2}
                height={RADIUS * 2}
                rx={1.5}
                className="fill-[var(--color-held)] stroke-background"
              />
            ) : (
              <circle
                cx={cx}
                cy={cy}
                r={RADIUS - 0.5}
                className="fill-background stroke-[var(--color-issue)]"
                strokeWidth={1.75}
              />
            )}
            {active ? (
              <circle
                cx={cx}
                cy={cy}
                r={RADIUS + 4}
                className="fill-none stroke-primary"
                strokeWidth={2}
              />
            ) : null}
            <circle
              cx={cx}
              cy={cy}
              r={RADIUS + 7}
              className="focus-ring fill-none stroke-ring opacity-0"
              strokeWidth={2}
            />
          </g>
        );
      })}
      <g aria-hidden="true" className="pointer-events-none">
        {placeLabels(marks, plot.x, plot.x + plot.width).map((label) => (
          <text
            key={label.symbol}
            x={label.x}
            y={label.y}
            dy="0.35em"
            textAnchor={label.end ? "end" : "start"}
            // Un borde del color del fondo: la curva no tacha el código.
            stroke="var(--card)"
            strokeWidth={3}
            paintOrder="stroke"
            className={
              label.symbol === selected
                ? "fill-foreground text-xs font-semibold"
                : "fill-muted-foreground text-xs"
            }
          >
            {label.symbol}
          </text>
        ))}
      </g>
    </g>
  );
}

/** Cuánto rinde contra cuánto tarda en devolver la plata. Una familia por vez. */
export function YieldChart({
  rows,
  measure,
  curves,
  selected,
  onSelect,
  titleId,
}: {
  readonly rows: readonly CatalogRow[];
  readonly measure: string;
  readonly curves: readonly CatalogCurve[];
  readonly selected: string | null;
  readonly onSelect: (symbol: string) => void;
  readonly titleId: string;
}) {
  const points = rows.map((row) => ({
    row,
    x: Number(row.reading!.modified),
    y: Number(row.reading!.tir),
  }));
  const ys = [
    ...points.map((point) => point.y),
    ...curves.flatMap((curve) => curve.points.map((point) => point.tir)),
  ];
  const ticksX = linearTicks(0, Math.max(...points.map((point) => point.x)));
  const ticksY = linearTicks(Math.min(...ys), Math.max(...ys));
  return (
    <div>
      <p
        aria-hidden="true"
        className="mb-1 flex items-center gap-1 text-xs text-muted-foreground"
      >
        <ArrowUp className="size-3" />
        {measure} anual, %
      </p>
      <ChartContainer
        config={config}
        className="aspect-auto h-72 w-full md:h-96"
        role="group"
        aria-labelledby={titleId}
      >
        <ScatterChart
          accessibilityLayer={false}
          margin={{ top: 12, right: 20, bottom: 24, left: 0 }}
        >
          <CartesianGrid strokeDasharray="2 4" className="stroke-border" />
          <XAxis
            type="number"
            dataKey="x"
            domain={[ticksX[0]!, ticksX.at(-1)!]}
            ticks={ticksX}
            tickFormatter={tick}
            tickLine={false}
            className="numeric text-xs"
            label={{
              value: "Duration, años",
              position: "insideBottom",
              offset: -16,
              className: "fill-muted-foreground text-xs",
            }}
          />
          <YAxis
            type="number"
            dataKey="y"
            domain={[ticksY[0]!, ticksY.at(-1)!]}
            ticks={ticksY}
            tickFormatter={tick}
            tickLine={false}
            width={36}
            className="numeric text-xs"
          />
          {/* Registra los datos en los ejes; las marcas las dibuja la capa. */}
          <Scatter
            data={points}
            shape={() => <g />}
            isAnimationActive={false}
            legendType="none"
          />
          <Curves curves={curves} />
          <Points
            measure={measure}
            points={points}
            selected={selected}
            onSelect={onSelect}
          />
        </ScatterChart>
      </ChartContainer>
    </div>
  );
}
