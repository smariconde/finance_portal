"use client";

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
  RouteLine,
} from "@/modules/wealth/domain/contribution-router";
import type { OperatingCurrency } from "@/modules/wealth/domain/wealth-holder";

import { NoteGuideSection } from "../../_components/note-guide";
import { routeNextContribution, type RouteActionResult } from "../actions";
import { BLOCK_TEXT, PLAN_CLASS_LABEL, ROUTE_LIMIT_TEXT } from "./plan-labels";

const SIGN: Record<OperatingCurrency, string> = { ARS: "$", USD: "US$" };
const money = (currency: OperatingCurrency, value: string) =>
  `${SIGN[currency]} ${formatAmount(value, { scale: currency === "ARS" ? 0 : 2 })}`;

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
              <NoteGuideSection
                key={answer.key}
                guide={route.notes}
                className="border-t pt-4"
              />
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
