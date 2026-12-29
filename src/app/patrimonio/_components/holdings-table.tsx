"use client";

import { ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { Fragment, useMemo, useState } from "react";

import {
  SortableTableHead,
  useTableSort,
} from "@/app/_components/data-table/sortable-table-head";
import {
  compareDecimalText,
  compareNullsLast,
} from "@/app/_components/data-table/table-sort";
import { InfoTip } from "@/app/_components/info-tip";
import { PercentChange } from "@/app/_components/price-change";
import { CompanyMark } from "@/app/_components/company-mark";
import { formatQuantity } from "@/app/_components/trading-format";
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
  formatSignedAmount,
} from "@/modules/valuation/domain/display-format";
import { companyLogoAssetUrl } from "@/modules/configuration/domain/company-logo";
import {
  holdingLogoTicker,
  type CedearCompany,
} from "@/modules/wealth/domain/cedear-company";
import { declaredEtf } from "@/modules/wealth/domain/wealth-instrument";
import type {
  Holding,
  HoldingResult,
  WealthPortfolio,
} from "@/modules/wealth/domain/wealth-portfolio";

import { CLASS_LABEL, exposureLabel } from "./wealth-labels";

type SortKey = "symbol" | "class" | "value" | "result" | "weight";

const linkClass =
  "rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";
const whole = (value: string) => formatAmount(value, { scale: 0 });

/** El porcentaje lleva el color y la flecha; los pesos van debajo, en gris. */
function Result({ result }: { readonly result: HoldingResult | null }) {
  return (
    <span className="inline-flex flex-col items-end">
      <PercentChange value={result?.percent} />
      {result === null ? null : (
        <span className="numeric text-xs text-muted-foreground">
          $ {formatSignedAmount(result.amountArs, { scale: 0 })}
        </span>
      )}
    </span>
  );
}

function compare(a: Holding, b: Holding, key: SortKey): number {
  switch (key) {
    case "symbol":
      return a.symbol.localeCompare(b.symbol);
    case "class":
      return CLASS_LABEL[a.assetClass].localeCompare(CLASS_LABEL[b.assetClass]);
    default:
      return compareDecimalText(a.valueArs, b.valueArs);
  }
}

/** Una fila por emisión; al abrirla, cuánto tiene cada titular y qué es. */
export function HoldingsTable({
  holdings,
  result,
  companies,
  broker = "IOL",
}: {
  readonly holdings: readonly Holding[];
  readonly result: WealthPortfolio["result"];
  readonly companies: readonly CedearCompany[];
  /** De quién son el costo y el tipo de cada instrumento. */
  readonly broker?: string;
}) {
  const [sort, onSort] = useTableSort<SortKey>(
    { key: "value", direction: "descending" },
    (key) => (key === "symbol" || key === "class" ? "ascending" : "descending"),
  );
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const rows = useMemo(
    () =>
      [...holdings].sort((a, b) =>
        sort.key === "result"
          ? compareNullsLast(a.result, b.result, sort.direction, (x, y) =>
              compareDecimalText(x.percent, y.percent),
            )
          : compareNullsLast(a, b, sort.direction, (x, y) =>
              compare(x, y, sort.key),
            ),
      ),
    [holdings, sort],
  );
  const companyOf = new Map(companies.map((row) => [row.symbol, row]));

  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b">
        <CardTitle as="h2">
          Tenencias{" "}
          <span className="numeric font-normal text-muted-foreground">
            {holdings.length}
          </span>
        </CardTitle>
        <div className="flex items-center gap-1.5 text-sm">
          <span className="text-muted-foreground">Resultado</span>
          <PercentChange value={result.total?.percent} />
          {result.total === null ? null : (
            <span className="numeric text-muted-foreground">
              $ {formatSignedAmount(result.total.amountArs, { scale: 0 })}
            </span>
          )}
          <InfoTip title="Cómo se mide el resultado">
            <p>
              Lo que vale hoy menos lo que costó, <strong>en pesos</strong>, con
              el costo que informa {broker}.
            </p>
            <p>
              No descuenta la suba del dólar ni la inflación, y no suma
              dividendos ni cupones cobrados.
            </p>
            {result.withoutCost.length === 0 ? null : (
              <p>Sin costo informado: {result.withoutCost.join(", ")}.</p>
            )}
          </InfoTip>
        </div>
      </CardHeader>
      <CardContent className="px-0">
        <Table containerLabel="Tenencias">
          <TableCaption className="sr-only">
            Tenencias de las cuentas, una fila por emisión, en dólares MEP y en
            pesos
          </TableCaption>
          <TableHeader>
            <TableRow>
              <SortableTableHead
                sortKey="symbol"
                sort={sort}
                onSort={onSort}
                className="pl-4"
              >
                Instrumento
              </SortableTableHead>
              <SortableTableHead
                sortKey="class"
                sort={sort}
                onSort={onSort}
                className="max-[1400px]:hidden"
              >
                Clase
              </SortableTableHead>
              <TableHead scope="col" className="text-right max-md:hidden">
                Cantidad
              </TableHead>
              <SortableTableHead
                sortKey="value"
                sort={sort}
                onSort={onSort}
                align="right"
              >
                Valor
              </SortableTableHead>
              <SortableTableHead
                sortKey="result"
                sort={sort}
                onSort={onSort}
                align="right"
                className="max-sm:pr-4"
              >
                Resultado
              </SortableTableHead>
              <SortableTableHead
                sortKey="weight"
                sort={sort}
                onSort={onSort}
                align="right"
                className="pr-4 max-sm:hidden"
              >
                Peso
              </SortableTableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((holding) => {
              const key = `${holding.assetClass}:${holding.symbol}`;
              const id = `tenencia-${key.replace(/[^a-zA-Z0-9]/gu, "-")}`;
              const open = opened.has(key);
              const company = companyOf.get(holding.symbol) ?? null;
              const logoTicker = holdingLogoTicker(holding, company);
              return (
                <Fragment key={key}>
                  <TableRow className={cn(open && "border-b-0")}>
                    <th
                      scope="row"
                      className="py-2 pr-2 pl-4 text-left font-normal"
                    >
                      <button
                        type="button"
                        aria-expanded={open}
                        aria-controls={open ? id : undefined}
                        onClick={() =>
                          setOpened((current) => {
                            const next = new Set(current);
                            if (!next.delete(key)) next.add(key);
                            return next;
                          })
                        }
                        className="flex min-h-9 items-center gap-2 rounded-sm text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                      >
                        <ChevronRight
                          aria-hidden="true"
                          className={cn(
                            "size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none",
                            open && "rotate-90",
                          )}
                        />
                        <CompanyMark
                          ticker={holding.symbol}
                          name={null}
                          logoUrl={
                            logoTicker === null
                              ? null
                              : companyLogoAssetUrl(logoTicker)
                          }
                          size="sm"
                        />
                        <span className="flex min-w-0 flex-col">
                          <span className="font-medium">{holding.symbol}</span>
                          <span className="max-w-24 truncate text-xs text-muted-foreground sm:max-w-56">
                            {holding.name}
                          </span>
                          <span className="text-xs text-muted-foreground min-[1400px]:hidden">
                            {CLASS_LABEL[holding.assetClass]}
                          </span>
                        </span>
                      </button>
                    </th>
                    <TableCell className="whitespace-normal max-[1400px]:hidden">
                      {CLASS_LABEL[holding.assetClass]}
                    </TableCell>
                    <TableCell className="numeric text-right max-md:hidden">
                      {formatQuantity(holding.quantity)}
                    </TableCell>
                    <TableCell className="numeric text-right font-medium">
                      <span className="block">
                        {holding.valueUsd === null
                          ? "—"
                          : `US$ ${whole(holding.valueUsd)}`}
                      </span>
                      <span className="block text-xs font-normal text-muted-foreground">
                        $ {whole(holding.valueArs)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right max-sm:pr-4">
                      <Result result={holding.result} />
                    </TableCell>
                    <TableCell className="numeric pr-4 text-right max-sm:hidden">
                      {holding.weightPercent === null
                        ? "—"
                        : `${formatAmount(holding.weightPercent, { scale: 1 })} %`}
                    </TableCell>
                  </TableRow>
                  {open ? (
                    <TableRow id={id} className="bg-muted/40 hover:bg-muted/40">
                      <TableCell
                        colSpan={6}
                        className="px-4 py-3 whitespace-normal"
                      >
                        <HoldingDetail
                          holding={holding}
                          company={company}
                          broker={broker}
                        />
                      </TableCell>
                    </TableRow>
                  ) : null}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function HoldingDetail({
  holding,
  company,
  broker,
}: {
  readonly holding: Holding;
  readonly company: CedearCompany | null;
  readonly broker: string;
}) {
  const etf =
    holding.assetClass === "cedear_etf" ? declaredEtf(holding.symbol) : null;
  const facts: readonly (readonly [string, string | null])[] = [
    ["Paga en", exposureLabel(holding.exposure)],
    [
      "Emisor",
      holding.assetClass === "cedear" || holding.assetClass === "stock"
        ? null
        : holding.issuer,
    ],
    ["Sector", holding.sector],
    [
      "Vence",
      holding.maturityDate === null
        ? null
        : formatCalendarDate(holding.maturityDate),
    ],
    [
      "Ratio",
      etf === null ? null : `${etf.cedearsPerShare} CEDEARs por cuota del ETF`,
    ],
    [
      "Referencia",
      etf?.benchmarkId === "sp500-total-return"
        ? "S&P 500 con dividendos"
        : null,
    ],
    [
      `En ${broker}`,
      holding.assetClass === "unclassified"
        ? holding.sourceType || "sin tipo"
        : null,
    ],
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <ul className="flex flex-col gap-2">
        {holding.parts.map((part) => (
          <li
            key={part.holderId}
            className="flex flex-wrap items-baseline justify-between gap-x-4"
          >
            <span className="font-medium">{part.name}</span>
            <span className="numeric text-muted-foreground">
              {formatQuantity(part.quantity)} {part.species.join(" + ")} · ${" "}
              {whole(part.valueArs)}{" "}
              <PercentChange
                value={part.result?.percent}
                className="align-bottom"
              />
            </span>
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-2">
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
          {facts.map(([label, value]) =>
            value === null ? null : (
              <Fragment key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd>{value}</dd>
              </Fragment>
            ),
          )}
        </dl>
        {company === null ? null : (
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            <Link
              href={`/valuacion/${company.ticker}` as Route}
              className={linkClass}
            >
              {company.valued
                ? `Valuación de ${company.ticker}`
                : `Valuar ${company.ticker}`}
            </Link>
            {company.sector === null ? null : (
              <Link
                href={`/sectores/${company.sector.code}` as Route}
                className={linkClass}
              >
                Matriz de {company.sector.label}
              </Link>
            )}
          </p>
        )}
      </div>
    </div>
  );
}
