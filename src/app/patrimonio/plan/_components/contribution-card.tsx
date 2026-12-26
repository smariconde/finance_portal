"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";

import { InfoTip } from "@/app/_components/info-tip";
import { Segmented } from "@/app/_components/segmented";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  formatAmount,
  formatCalendarDate,
} from "@/modules/valuation/domain/display-format";
import type {
  Contribution,
  ContributionRoute,
  NoteGuide,
  RouteLine,
} from "@/modules/wealth/domain/contribution-router";
import type { OperatingCurrency } from "@/modules/wealth/domain/wealth-holder";

import { routeNextContribution, type RouteActionResult } from "../actions";
import {
  BLOCK_TEXT,
  PLAN_CLASS_LABEL,
  ROUTE_LIMIT_TEXT,
  rungLabel,
} from "./plan-labels";

const SIGN: Record<OperatingCurrency, string> = { ARS: "$", USD: "US$" };
const money = (currency: OperatingCurrency, value: string) =>
  `${SIGN[currency]} ${formatAmount(value, { scale: currency === "ARS" ? 0 : 2 })}`;
const roomText = (value: string) => `US$ ${formatAmount(value, { scale: 0 })}`;
const SHOWN = 8;

/** Por qué va ahí. */
function why(line: RouteLine): string {
  if (line.reason === "reserve") return "Falta reserva";
  const points = Number(line.targetPercent) - Number(line.beforePercent);
  const distance = `A ${formatAmount(points.toFixed(1), { scale: 1 })} puntos del objetivo`;
  if (line.reason === "reserve_and_distance") return "Reserva y objetivo";
  return points > 0 ? distance : "Para seguir en el objetivo";
}

function whatToBuy(line: RouteLine): string {
  if (line.key === "liquidity") {
    return line.reason === "distance"
      ? "Queda como liquidez"
      : "Completa la reserva";
  }
  if (line.key === "corporate_bond") return "Ver las ON que pasan";
  if (line.instrument === null) return "Sin instrumento elegido";
  const { symbol, units } = line.instrument;
  return units === null
    ? symbol
    : units === "0"
      ? `${symbol}, no alcanza para una unidad`
      : `${symbol}, unas ${formatAmount(units, { scale: 0 })} unidades`;
}

function Lines({
  route,
  currency,
}: {
  readonly route: ContributionRoute;
  readonly currency: OperatingCurrency;
}) {
  return (
    <Table containerLabel="Reparto del aporte">
      <TableCaption className="sr-only">
        Reparto del aporte por clase, con lo que pesa antes y después
      </TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Clase</TableHead>
          <TableHead scope="col" className="text-right">
            Monto
          </TableHead>
          <TableHead scope="col" className="text-right">
            Peso
          </TableHead>
          <TableHead scope="col" className="hidden text-right sm:table-cell">
            Objetivo
          </TableHead>
          <TableHead scope="col" className="hidden sm:table-cell">
            Qué comprar
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {route.lines.map((line) => (
          <TableRow key={line.key}>
            <th
              scope="row"
              className="px-2 py-2 text-left font-medium whitespace-normal"
            >
              {PLAN_CLASS_LABEL[line.key]}
              <span className="block text-xs font-normal text-muted-foreground">
                {why(line)}
              </span>
              <span className="block text-xs font-normal sm:hidden">
                {whatToBuy(line)}
              </span>
            </th>
            <TableCell className="numeric text-right font-medium">
              {money(currency, line.amount)}
              {currency === "ARS" ? (
                <span className="block text-xs font-normal text-muted-foreground">
                  {money("USD", line.amountUsd)}
                </span>
              ) : null}
            </TableCell>
            <TableCell className="numeric text-right">
              {formatAmount(line.beforePercent, { scale: 1 })} →{" "}
              {formatAmount(line.afterPercent, { scale: 1 })} %
            </TableCell>
            <TableCell className="numeric hidden text-right sm:table-cell">
              {formatAmount(line.targetPercent, { scale: 1 })} %
            </TableCell>
            <TableCell className="hidden sm:table-cell">
              {whatToBuy(line)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Notes({ guide }: { readonly guide: NoteGuide }) {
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
      aria-labelledby="plan-notes"
      className="flex flex-col gap-3 border-t pt-4"
    >
      <h3
        id="plan-notes"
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
          : `Hay ${money("USD", rung.heldUsd)}${rung.emptiest ? ": es el escalón más vacío" : ""}.`}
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

function failureOf(result: RouteActionResult): string | null {
  switch (result.state) {
    case "routed":
      return null;
    case "blocked":
      return BLOCK_TEXT[result.reason];
    case "invalid":
      return "Escribí un monto sin puntos de miles.";
    case "unavailable":
      return "Las cuentas no están disponibles.";
    case "error":
      return `No se pudo calcular. Referencia ${result.reference}`;
  }
}

/** «Vamos a aportar»: cuánto va a cada clase, en qué cuenta y por qué. */
export function ContributionCard({
  currencies,
}: {
  readonly currencies: readonly OperatingCurrency[];
}) {
  const id = useId();
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<OperatingCurrency>(
    currencies[0] ?? "USD",
  );
  const [source, setSource] = useState<Contribution["source"]>("new");
  const [answer, setAnswer] = useState<{
    readonly key: number;
    readonly currency: OperatingCurrency;
    readonly result: RouteActionResult;
  } | null>(null);
  const [pending, startTransition] = useTransition();
  const failure = answer === null ? null : failureOf(answer.result);
  const route = answer?.result.state === "routed" ? answer.result.route : null;

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle as="h2" className="flex items-center gap-0.5">
          Próximo aporte
          <InfoTip title="Cómo se reparte">
            <p>
              Primero completa la reserva. Después va a lo que está más lejos
              del objetivo, sin vender y sin pasar un tope.
            </p>
            <p>
              Un cupón o un dividendo cobrado{" "}
              <strong>ya está en la cuenta</strong>: elegí esa opción para no
              contarlo dos veces.
            </p>
            <p>
              No incluye comisiones. Torii no opera: la compra es de ustedes.
            </p>
          </InfoTip>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            startTransition(async () => {
              let result: RouteActionResult;
              try {
                result = await routeNextContribution({
                  amount,
                  currency,
                  source,
                });
              } catch {
                result = { state: "unavailable" };
              }
              setAnswer((last) => ({
                key: (last?.key ?? 0) + 1,
                currency,
                result,
              }));
            });
          }}
        >
          <label
            htmlFor={id}
            className="flex w-40 flex-col gap-1.5 text-sm font-medium"
          >
            Monto
            <Input
              id={id}
              inputMode="decimal"
              autoComplete="off"
              required
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              className="numeric"
            />
          </label>
          {currencies.length < 2 ? (
            <span className="pb-1.5 text-sm">{SIGN[currency]}</span>
          ) : (
            <Segmented
              label="Moneda"
              value={currency}
              onChange={setCurrency}
              options={currencies.map((value) => ({
                value,
                label: value === "ARS" ? "Pesos" : "Dólares",
              }))}
            />
          )}
          <Segmented
            label="Origen"
            value={source}
            onChange={setSource}
            options={[
              { value: "new", label: "Plata nueva" },
              { value: "in_account", label: "Ya está en la cuenta" },
            ]}
          />
          <Button type="submit" disabled={pending}>
            {pending ? <Spinner data-icon="inline-start" /> : null}
            Repartir
          </Button>
        </form>
        <p role="status" className="text-sm text-negative empty:hidden">
          {failure}
        </p>
        {route === null || answer === null ? null : (
          <div className="flex flex-col gap-4">
            <p className="text-sm">
              En la cuenta de{" "}
              <strong className="font-medium">
                {route.accounts.join(" o ")}
              </strong>
              {answer.currency === "ARS" ? (
                <span className="text-muted-foreground">
                  , a $ {formatAmount(route.rate.value, { scale: 2 })} por dólar
                  MEP del {formatCalendarDate(route.rate.on)}
                </span>
              ) : null}
            </p>
            {route.lines.length === 0 ? null : (
              <Lines route={route} currency={answer.currency} />
            )}
            {route.left === null && route.limits.length === 0 ? null : (
              <div className="text-sm">
                {route.left === null ? null : (
                  <p className="font-medium text-warning">
                    Quedan {money(answer.currency, route.left.amount)} sin
                    destino.
                  </p>
                )}
                <ul className="text-muted-foreground">
                  {route.limits.map((limit) => (
                    <li key={limit}>{ROUTE_LIMIT_TEXT[limit]}</li>
                  ))}
                </ul>
              </div>
            )}
            {route.notes === null ? null : (
              <Notes key={answer.key} guide={route.notes} />
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
