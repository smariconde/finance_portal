"use client";

import { useId, useState, type KeyboardEvent } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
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
import { formatAmount } from "@/modules/valuation/domain/display-format";
import type { FlowBucket } from "@/modules/wealth/domain/fixed-income-flows";

import { quarterLabel, quarterTick, usd } from "./flow-labels";

const config = {
  interest: { label: "Renta", color: "var(--chart-1)" },
  amortization: { label: "Capital", color: "var(--chart-3)" },
} satisfies ChartConfig;

/** Lo fijo va lleno y lo estimado, rayado: no depende del color. */
const SERIES = [
  { id: "interest-fixed", certainty: "contractual", field: "interest" },
  { id: "interest-estimated", certainty: "estimated", field: "interest" },
  { id: "amortization-fixed", certainty: "contractual", field: "amortization" },
  {
    id: "amortization-estimated",
    certainty: "estimated",
    field: "amortization",
  },
] as const;
const NAME = {
  "interest-fixed": "Renta de importe fijo",
  "interest-estimated": "Renta estimada",
  "amortization-fixed": "Capital de importe fijo",
  "amortization-estimated": "Capital estimado",
} as const;

type Series = (typeof SERIES)[number];
const valueOf = (bucket: FlowBucket, { certainty, field }: Series) =>
  bucket[certainty][field];
const usedBy = (buckets: readonly FlowBucket[]) =>
  SERIES.filter((series) =>
    buckets.some((bucket) => Number(valueOf(bucket, series)) > 0),
  );

function Hatch({ id, color }: { readonly id: string; readonly color: string }) {
  return (
    <pattern
      id={id}
      width={6}
      height={6}
      patternUnits="userSpaceOnUse"
      patternTransform="rotate(45)"
    >
      <rect width={6} height={6} fill={color} fillOpacity={0.15} />
      <rect width={2.5} height={6} fill={color} />
    </pattern>
  );
}

function FlowTable({
  quarters,
  beyond,
  series,
}: {
  readonly quarters: readonly FlowBucket[];
  readonly beyond: FlowBucket | null;
  readonly series: readonly Series[];
}) {
  const rows = [
    ...quarters.map((bucket) => ({ bucket, name: quarterLabel(bucket.key) })),
    ...(beyond === null ? [] : [{ bucket: beyond, name: "Después" }]),
  ].filter(({ bucket }) =>
    series.some((one) => Number(valueOf(bucket, one)) > 0),
  );
  return (
    <Table containerLabel="Lo que falta cobrar por trimestre">
      <TableCaption className="sr-only">
        Lo que falta cobrar por trimestre, en dólares
      </TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Trimestre</TableHead>
          {series.map((one) => (
            <TableHead key={one.id} scope="col" className="text-right">
              {NAME[one.id]}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ bucket, name }) => (
          <TableRow key={bucket.key}>
            <th scope="row" className="px-2 py-2 text-left font-normal">
              {name}
            </th>
            {series.map((one) => (
              <TableCell key={one.id} className="numeric text-right">
                {usd(valueOf(bucket, one))}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** Lo que falta cobrar por trimestre: renta y capital, fijo y estimado. */
export function FlowChart({
  quarters,
  beyond,
}: {
  readonly quarters: readonly FlowBucket[];
  readonly beyond: FlowBucket | null;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/gu, "");
  const [active, setActive] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const series = usedBy(beyond === null ? quarters : [...quarters, beyond]);
  const shown = active === null ? undefined : quarters[active];
  const describe = (bucket: FlowBucket) => {
    const parts = series
      .filter((one) => Number(valueOf(bucket, one)) > 0)
      .map(
        (one) => `${NAME[one.id].toLowerCase()} ${usd(valueOf(bucket, one))}`,
      );
    return `${quarterLabel(bucket.key)}: ${parts.length === 0 ? "nada" : parts.join(", ")}`;
  };
  const track = (state: MouseHandlerDataParam) => {
    if (state.activeTooltipIndex == null) return;
    const index = Number(state.activeTooltipIndex);
    if (quarters[index] !== undefined) setActive(index);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const last = quarters.length - 1;
    const next = {
      ArrowRight: Math.min(last, (active ?? -1) + 1),
      ArrowLeft: Math.max(0, (active ?? 1) - 1),
      Home: 0,
      End: last,
    }[event.key];
    if (event.key === "Escape") setActive(null);
    else if (next !== undefined) {
      setActive(next);
      setAnnouncement(describe(quarters[next]!));
    } else return;
    event.preventDefault();
  };

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ul
        aria-label="Referencias"
        className="flex flex-wrap gap-x-4 gap-y-1 text-xs"
      >
        {series.map((one) => (
          <li key={one.id} className="flex items-center gap-1.5">
            <svg className="size-3" aria-hidden="true">
              <defs>
                <Hatch
                  id={`${id}-key-${one.id}`}
                  color={config[one.field].color}
                />
              </defs>
              <rect
                width={12}
                height={12}
                rx={2}
                fill={
                  one.certainty === "contractual"
                    ? config[one.field].color
                    : `url(#${id}-key-${one.id})`
                }
              />
            </svg>
            {NAME[one.id]}
          </li>
        ))}
      </ul>
      <p className="min-h-8 text-sm sm:min-h-5" aria-hidden="true">
        {shown === undefined ? (
          <span className="text-muted-foreground">
            Tocá una barra o usá las flechas.
          </span>
        ) : (
          <span className="numeric">{describe(shown)}</span>
        )}
      </p>
      <div
        role="group"
        tabIndex={0}
        aria-label="Lo que falta cobrar por trimestre, en dólares"
        aria-describedby={`${id}-how`}
        onKeyDown={onKeyDown}
        className="touch-pan-y rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span id={`${id}-how`} className="sr-only">
          Flechas izquierda y derecha para leer cada trimestre.
        </span>
        <ChartContainer
          config={config}
          className="aspect-auto h-60 w-full"
          initialDimension={{ width: 480, height: 240 }}
        >
          <BarChart
            accessibilityLayer={false}
            data={quarters.map((bucket) => ({
              key: bucket.key,
              ...Object.fromEntries(
                series.map((one) => [one.id, Number(valueOf(bucket, one))]),
              ),
            }))}
            margin={{ top: 8, right: 4, bottom: 0, left: 0 }}
            barCategoryGap="22%"
            onMouseMove={track}
            onTouchMove={track}
            onTouchStart={track}
            onClick={track}
            onMouseLeave={() => setActive(null)}
          >
            <defs>
              <Hatch id={`${id}-interest`} color="var(--color-interest)" />
              <Hatch
                id={`${id}-amortization`}
                color="var(--color-amortization)"
              />
            </defs>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="key"
              tickLine={false}
              axisLine={false}
              tickMargin={6}
              minTickGap={12}
              tickFormatter={quarterTick}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={56}
              tickFormatter={(value: number) =>
                formatAmount(value.toFixed(2), { scale: 0 })
              }
            />
            {shown === undefined ? null : (
              <ReferenceLine
                x={shown.key}
                stroke="var(--foreground)"
                strokeOpacity={0.08}
                strokeWidth={28}
              />
            )}
            {series.map((one) => (
              <Bar
                key={one.id}
                dataKey={one.id}
                stackId="flow"
                maxBarSize={48}
                fill={
                  one.certainty === "contractual"
                    ? `var(--color-${one.field})`
                    : `url(#${id}-${one.field})`
                }
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ChartContainer>
      </div>
      {beyond === null ? null : (
        <p className="text-sm text-muted-foreground">
          Después de esos trimestres:{" "}
          <span className="numeric">
            {series
              .filter((one) => Number(valueOf(beyond, one)) > 0)
              .map(
                (one) =>
                  `${NAME[one.id].toLowerCase()} ${usd(valueOf(beyond, one))}`,
              )
              .join(", ")}
          </span>
          .
        </p>
      )}
      <details>
        <summary className="w-fit cursor-pointer rounded-sm text-sm font-medium text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          Ver como tabla
        </summary>
        <FlowTable quarters={quarters} beyond={beyond} series={series} />
      </details>
      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}
