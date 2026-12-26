"use client";

import { ChevronRight, TriangleAlert } from "lucide-react";
import { Fragment, useMemo, useState } from "react";

import {
  SortableTableHead,
  useTableSort,
} from "@/app/_components/data-table/sortable-table-head";
import { compareNullsLast } from "@/app/_components/data-table/table-sort";
import { InfoTip } from "@/app/_components/info-tip";
import { Segmented } from "@/app/_components/segmented";
import { Badge } from "@/components/ui/badge";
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
import { cn } from "@/lib/utils";
import {
  formatAmount,
  formatCalendarDate,
  formatCompactAmount,
} from "@/modules/valuation/domain/display-format";
import {
  competes,
  type CatalogFamily,
  type CatalogRow,
  type FixedIncomeFamily,
} from "@/modules/wealth/domain/fixed-income-catalog";

import {
  curveGapLabel,
  curveLabel,
  FAMILY,
  GAP_LABEL,
  ILLIQUID_LABEL,
  lawLabel,
  ratingLabel,
  REVIEW_LABEL,
} from "./catalog-labels";
import { curveDash, describeRow, YieldChart } from "./yield-chart";

type SortKey =
  "ranking" | "symbol" | "tir" | "curve" | "duration" | "maturity" | "amount";

const two = (value: string) => formatAmount(value, { scale: 2 });
const percent = (value: string) => `${two(value)} %`;

const sortValue = (row: CatalogRow, key: SortKey): number | string | null => {
  switch (key) {
    case "tir":
      return row.reading === null ? null : Number(row.reading.tir);
    case "curve":
      return row.curveGap;
    case "duration":
      return row.reading === null ? null : Number(row.reading.modified);
    case "maturity":
      return row.maturityDate;
    case "amount":
      return row.amount;
    default:
      return row.symbol;
  }
};

/** Con signo siempre: por encima o por debajo es lo que se compara. */
const signed = (value: number) => {
  const text = value.toFixed(2);
  return `${Number(text) > 0 ? "+" : ""}${two(Number(text) === 0 ? "0" : text)}`;
};

/** Lo que hay que saber antes de mirar el número. */
function Flag({ row }: { readonly row: CatalogRow }) {
  const text =
    row.reading === null
      ? row.gap === "no_price" || row.gap === "price_not_positive"
        ? "Sin precio"
        : "Sin rendimiento"
      : row.review !== null
        ? "Revisar"
        : row.illiquid !== null
          ? "Poco líquida"
          : null;
  if (text === null) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs",
        row.review === null ? "text-muted-foreground" : "text-warning",
      )}
    >
      {row.review === null ? null : (
        <TriangleAlert className="size-3" aria-hidden="true" />
      )}
      {text}
    </span>
  );
}

function Detail({
  row,
  currency,
  measure,
}: {
  readonly row: CatalogRow;
  readonly currency: string;
  readonly measure: string;
}) {
  const { reading } = row;
  const facts: readonly (readonly [string, string | null])[] = [
    ["Emisor", row.issuer ?? "No informado"],
    ["Sector", row.sector ?? "No informado"],
    ["Ley", lawLabel(row.law)],
    ["Calificación", ratingLabel(row.rating)],
    [
      `${measure} con comisión`,
      reading?.tirAfterFee
        ? `${percent(reading.tirAfterFee)}, con ${formatAmount(String(row.feePercent), { scale: 2 })} % al comprar`
        : null,
    ],
    [
      "TIR en pesos si la TAMAR no cambia",
      row.pesoYield === null ? null : percent(row.pesoYield),
    ],
    ["Contra la curva", curveGapLabel(row)],
    ["Paridad", reading === null ? null : percent(reading.parity)],
    [
      "Intereses corridos",
      reading === null ? null : `${currency} ${two(reading.accrued)}`,
    ],
    [
      "Puntas",
      `${row.bid === null ? "sin compra" : two(row.bid)} / ${row.ask === null ? "sin venta" : two(row.ask)}${row.spreadPercent === null ? "" : `, a ${formatAmount(row.spreadPercent.toFixed(2), { scale: 2 })} %`}`,
    ],
    [
      "Última operación",
      row.lastTradedOn === null
        ? "Ninguna en el último mes"
        : formatCalendarDate(row.lastTradedOn),
    ],
  ];
  const notes = [
    row.gap === null || row.gap === "no_price"
      ? null
      : `No tiene rendimiento: ${GAP_LABEL[row.gap]}.`,
    row.dual
      ? "Es un dual: al vencer paga esto o la TAMAR, lo que sea más. El rendimiento es lo mínimo que paga."
      : null,
    row.review === null ? null : REVIEW_LABEL[row.review],
    row.illiquid === null
      ? null
      : `${ILLIQUID_LABEL[row.illiquid]}: puede no conseguirse a este precio.`,
    row.paymentsFilled === 0
      ? null
      : `La ficha de IOL saltea ${row.paymentsFilled} ${row.paymentsFilled === 1 ? "pago" : "pagos"} de interés; acá están contados.`,
    row.couponCorrected
      ? "IOL carga este cupón por período en vez de por año y su TIR sale más baja. Acá está corregido."
      : null,
  ].filter((note) => note !== null);
  return (
    <div className="flex flex-col gap-3">
      {notes.map((note) => (
        <p key={note} className="max-w-prose">
          {note}
        </p>
      ))}
      <dl className="grid grid-cols-[fit-content(10rem)_minmax(0,1fr)] gap-x-4 gap-y-1 lg:grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)]">
        {facts.map(([label, value]) =>
          value === null ? null : (
            <Fragment key={label}>
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="numeric">{value}</dd>
            </Fragment>
          ),
        )}
      </dl>
    </div>
  );
}

function IssueTable({
  family,
  opened,
  onToggle,
}: {
  readonly family: CatalogFamily;
  readonly opened: string | null;
  readonly onToggle: (symbol: string) => void;
}) {
  const { currency, label, measure } = FAMILY[family.family];
  const [sort, onSort] = useTableSort<SortKey>(
    { key: "ranking", direction: "descending" },
    (key) =>
      key === "symbol" || key === "maturity" ? "ascending" : "descending",
  );
  const rows = useMemo(
    () =>
      // El orden del catálogo: lo que compite por TIR, después lo demás.
      sort.key === "ranking"
        ? family.rows
        : [...family.rows].sort((a, b) =>
            compareNullsLast(
              sortValue(a, sort.key),
              sortValue(b, sort.key),
              sort.direction,
              (x, y) => (x < y ? -1 : x > y ? 1 : 0),
            ),
          ),
    [family.rows, sort],
  );
  return (
    <Table containerLabel={label}>
      <TableCaption className="sr-only">
        {label}: rendimiento, plazo y precio de cada emisión
      </TableCaption>
      <TableHeader>
        <TableRow>
          <SortableTableHead
            sortKey="symbol"
            sort={sort}
            onSort={onSort}
            className="pl-4"
          >
            Emisión
          </SortableTableHead>
          <SortableTableHead
            sortKey="tir"
            sort={sort}
            onSort={onSort}
            align="right"
          >
            {measure}
          </SortableTableHead>
          <SortableTableHead
            sortKey="curve"
            sort={sort}
            onSort={onSort}
            align="right"
            className="max-lg:hidden"
          >
            Vs. curva
          </SortableTableHead>
          <SortableTableHead
            sortKey="duration"
            sort={sort}
            onSort={onSort}
            align="right"
            className="max-sm:hidden"
          >
            Duration
          </SortableTableHead>
          <TableHead scope="col" className="text-right max-sm:pr-4">
            Precio
          </TableHead>
          <SortableTableHead
            sortKey="amount"
            sort={sort}
            onSort={onSort}
            align="right"
            className="max-md:hidden"
          >
            Operado
          </SortableTableHead>
          <SortableTableHead
            sortKey="maturity"
            sort={sort}
            onSort={onSort}
            align="right"
            className="pr-4 max-sm:hidden"
          >
            Vence
          </SortableTableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => {
          const open = row.symbol === opened;
          const id = `emision-${row.symbol}`;
          return (
            <Fragment key={row.symbol}>
              <TableRow className={cn(open && "border-b-0")}>
                <th
                  scope="row"
                  className="py-2 pr-2 pl-4 text-left font-normal"
                >
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={open ? id : undefined}
                    onClick={() => onToggle(row.symbol)}
                    className="flex min-h-9 items-center gap-2 rounded-sm text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <ChevronRight
                      aria-hidden="true"
                      className={cn(
                        "size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none",
                        open && "rotate-90",
                      )}
                    />
                    <span className="flex min-w-0 flex-col">
                      <span className="flex items-center gap-2 font-medium">
                        {row.symbol}
                        {row.held ? (
                          <Badge variant="secondary">En cartera</Badge>
                        ) : null}
                        {row.dual ? (
                          <Badge variant="outline">Dual</Badge>
                        ) : null}
                      </span>
                      <span className="max-w-32 truncate text-xs text-muted-foreground sm:max-w-72">
                        {row.issuer ?? "Emisor no informado"}
                      </span>
                    </span>
                  </button>
                </th>
                <TableCell className="text-right">
                  <span className="inline-flex flex-col items-end">
                    <span className="numeric font-medium">
                      {row.reading === null ? "—" : percent(row.reading.tir)}
                    </span>
                    <Flag row={row} />
                  </span>
                </TableCell>
                <TableCell className="numeric text-right max-lg:hidden">
                  {row.curveGap === null ? "—" : signed(row.curveGap)}
                </TableCell>
                <TableCell className="numeric text-right max-sm:hidden">
                  {row.reading === null ? "—" : two(row.reading.modified)}
                </TableCell>
                <TableCell className="text-right max-sm:pr-4">
                  <span className="inline-flex flex-col items-end">
                    <span className="numeric">
                      {row.price === null
                        ? "—"
                        : `${currency} ${two(row.price)}`}
                    </span>
                    {row.priceBasis === null ? null : (
                      <span className="text-xs text-muted-foreground">
                        {row.priceBasis === "traded" ? "operado" : "piden"}
                      </span>
                    )}
                  </span>
                </TableCell>
                <TableCell className="numeric text-right max-md:hidden">
                  {row.amount === 0
                    ? "—"
                    : `${currency} ${formatCompactAmount(row.amount.toFixed(0))}`}
                </TableCell>
                <TableCell className="numeric pr-4 text-right max-sm:hidden">
                  {row.maturityDate === null
                    ? "—"
                    : formatCalendarDate(row.maturityDate)}
                </TableCell>
              </TableRow>
              {open ? (
                <TableRow id={id} className="bg-muted/40 hover:bg-muted/40">
                  <TableCell
                    colSpan={7}
                    className="px-4 py-3 whitespace-normal"
                  >
                    <Detail row={row} currency={currency} measure={measure} />
                  </TableCell>
                </TableRow>
              ) : null}
            </Fragment>
          );
        })}
      </TableBody>
    </Table>
  );
}

/** Una familia por vez: un dólar y un peso nunca comparten eje. */
export function CatalogWorkspace({
  families,
}: {
  readonly families: readonly CatalogFamily[];
}) {
  const [key, setKey] = useState<FixedIncomeFamily>("notes_usd");
  const [selected, setSelected] = useState<string | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const family = families.find((row) => row.family === key)!;
  const { measure, meaning } = FAMILY[key];
  const comparable = family.rows.filter(competes);
  const left = family.rows.length - comparable.length;
  const chosen = comparable.find((row) => row.symbol === selected) ?? null;
  return (
    <div className="flex flex-col gap-6">
      <Segmented
        label="Familia"
        value={key}
        onChange={(next) => {
          setKey(next);
          setSelected(null);
          setOpened(null);
        }}
        options={families.map((row) => ({
          value: row.family,
          label: FAMILY[row.family].label,
        }))}
      />
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b">
          <CardTitle as="h2" id="yield-title">
            Rendimiento y plazo
          </CardTitle>
          <span className="flex items-center gap-1 text-sm text-muted-foreground">
            {family.medianYield === null ? null : (
              <span>
                Mediana{" "}
                <span className="numeric text-foreground">
                  {percent(family.medianYield.toFixed(4))}
                </span>
              </span>
            )}
            <InfoTip title="Cómo leerlo">
              <p>
                <strong>{measure}</strong>: {meaning}
              </p>
              <p>
                <strong>Duration</strong>: en cuántos años vuelve la plata, en
                promedio. Con 3, si la tasa sube un punto el precio baja cerca
                de 3 %.
              </p>
              <p>
                <strong>Curva</strong>: lo que rinde lo parecido a cada plazo.
                Si está por encima, el mercado le pide más que a las demás; por
                debajo, menos.
              </p>
              <p>
                Más rendimiento con el mismo plazo es más riesgo, no una mejor
                compra.
              </p>
            </InfoTip>
          </span>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {comparable.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Ninguna emisión tiene hoy un precio comparable.
            </p>
          ) : (
            <>
              <p className="min-h-5 text-sm" aria-hidden="true">
                {chosen === null ? (
                  <span className="text-muted-foreground">
                    Elegí un punto para ver qué es.
                  </span>
                ) : (
                  describeRow(chosen, measure)
                )}
              </p>
              <YieldChart
                rows={comparable}
                measure={measure}
                curves={family.curves}
                selected={selected}
                onSelect={setSelected}
                titleId="yield-title"
              />
              <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="size-2.5 rounded-[2px] bg-chart-1"
                  />
                  En cartera
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="size-2.5 rounded-full border-2 border-muted-foreground"
                  />
                  Las demás
                </span>
                {family.curves.map(({ law }) => (
                  <span
                    key={law ?? "all"}
                    className="inline-flex items-center gap-1.5"
                  >
                    <svg aria-hidden="true" className="h-2 w-6">
                      <line
                        x1="0"
                        x2="24"
                        y1="4"
                        y2="4"
                        className="stroke-chart-2"
                        strokeWidth={2}
                        strokeDasharray={curveDash(law)}
                      />
                    </svg>
                    {curveLabel(law)}
                  </span>
                ))}
                {left === 0 ? null : (
                  <span>
                    {left} sin dibujar, por poca liquidez, dato dudoso o falta
                    de rendimiento. Están en la tabla.
                  </span>
                )}
              </p>
            </>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="border-b">
          <CardTitle as="h2">
            Emisiones{" "}
            <span className="numeric font-normal text-muted-foreground">
              {family.rows.length}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="px-0">
          {family.rows.length === 0 ? (
            <p className="px-4 text-sm text-muted-foreground">
              Todavía no se leyó ninguna.
            </p>
          ) : (
            <IssueTable
              key={key}
              family={family}
              opened={opened}
              onToggle={(symbol) =>
                setOpened((current) => (current === symbol ? null : symbol))
              }
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
