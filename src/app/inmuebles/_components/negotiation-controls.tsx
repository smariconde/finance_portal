"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { Segmented } from "@/app/_components/segmented";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";
import type { CaseOption } from "@/modules/real-estate/application/listing-negotiation";
import {
  CONDITIONS_MAX_LENGTH,
  type NegotiationCase,
  type NegotiationOutcome,
  type NegotiationParty,
} from "@/modules/real-estate/domain/negotiation-log";

import {
  recordNegotiationEntry,
  type NegotiationEntryResult,
} from "../actions";
import { OUTCOME_LABELS, money, typedAmount } from "./negotiation-labels";
import { DEAL_KIND_LABELS } from "./portfolio-labels";

const RESULT_COPY: Partial<Record<NegotiationEntryResult, string>> = {
  unchanged: "Sin cambios",
  case_unavailable: "Ese caso no se puede calcular hoy",
  future_date: "La fecha es posterior a hoy",
  unknown_listing: "No se guardó",
  unavailable: "No se guardó",
};

function useEntry() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<NegotiationEntryResult | null>(null);
  const send = (input: Record<string, unknown>, onRecorded?: () => void) =>
    startTransition(async () => {
      const next = await recordNegotiationEntry(input);
      setResult(next);
      if (next === "recorded") {
        onRecorded?.();
        router.refresh();
      }
    });
  return { pending, result, send };
}

function Status({
  result,
}: {
  readonly result: NegotiationEntryResult | null;
}) {
  const copy = result === null ? null : (RESULT_COPY[result] ?? null);
  return (
    <span
      role="status"
      className={cn(
        "text-xs",
        result === "unchanged" ? "text-muted-foreground" : "text-negative",
      )}
    >
      {copy}
    </span>
  );
}

/** Elegir el caso congela su precio máximo: la retirada se mide contra él. */
export function CaseChooser({
  listing,
  cases,
  chosen,
}: {
  readonly listing: string;
  readonly cases: readonly CaseOption[];
  readonly chosen: NegotiationCase | null;
}) {
  const { pending, result, send } = useEntry();
  return (
    <div className="flex flex-col gap-1.5">
      <div
        role="group"
        aria-label="Caso con el que se negocia"
        className="flex flex-wrap gap-2"
      >
        {cases.map((option) => {
          const active = option.dealCase === chosen;
          return (
            <Button
              key={option.dealCase}
              type="button"
              size="sm"
              variant={active ? "secondary" : "outline"}
              aria-pressed={active}
              disabled={pending || option.status !== "computed"}
              onClick={() =>
                send({ kind: "case", listing, dealCase: option.dealCase })
              }
              className="h-auto flex-col items-start gap-0 py-1.5"
            >
              <span>{DEAL_KIND_LABELS[option.dealCase]}</span>
              <span className="numeric text-xs font-normal text-muted-foreground">
                {option.status === "computed"
                  ? `hasta ${money(option.frozen.maxPurchaseUsd)}`
                  : "sin calcular"}
              </span>
            </Button>
          );
        })}
      </div>
      <Status result={result} />
    </div>
  );
}

export function OutcomeChooser({
  listing,
  status,
  today,
}: {
  readonly listing: string;
  readonly status: NegotiationOutcome;
  readonly today: string;
}) {
  const { pending, result, send } = useEntry();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented
        label="Estado de la negociación"
        value={status}
        options={(Object.keys(OUTCOME_LABELS) as NegotiationOutcome[]).map(
          (value) => ({
            value,
            label: OUTCOME_LABELS[value],
            disabled: pending,
          }),
        )}
        onChange={(outcome) =>
          send({ kind: "outcome", listing, outcome, occurredOn: today })
        }
      />
      <Status result={result} />
    </div>
  );
}

/** Una oferta del owner o una contraoferta del vendedor, como la anota el owner. */
export function OfferForm({
  listing,
  today,
}: {
  readonly listing: string;
  readonly today: string;
}) {
  const id = useId();
  const { pending, result, send } = useEntry();
  const [party, setParty] = useState<NegotiationParty>("owner");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<"USD" | "ARS">("USD");
  const [occurredOn, setOccurredOn] = useState(today);
  const [conditions, setConditions] = useState("");
  const canonical = typedAmount(amount);

  return (
    <form
      aria-label="Anotar una oferta"
      className="grid grid-cols-2 gap-3 sm:grid-cols-[auto_minmax(8rem,1fr)_6rem_10rem] sm:items-end"
      onSubmit={(event) => {
        event.preventDefault();
        send(
          {
            kind: "offer",
            listing,
            party,
            amount: canonical ?? "",
            currency,
            occurredOn,
            conditions,
          },
          () => {
            setAmount("");
            setConditions("");
          },
        );
      }}
    >
      <div className="col-span-2 flex flex-col gap-1 sm:col-span-1">
        <span aria-hidden="true" className="text-xs font-medium">
          Quién
        </span>
        <Segmented
          label="Quién ofrece"
          value={party}
          options={[
            { value: "owner", label: "Mi oferta" },
            { value: "seller", label: "Contraoferta" },
          ]}
          onChange={setParty}
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-amount`} className="text-xs font-medium">
          Monto
        </label>
        <Input
          id={`${id}-amount`}
          inputMode="decimal"
          autoComplete="off"
          required
          placeholder="95.000"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          className="numeric"
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-currency`} className="text-xs font-medium">
          Moneda
        </label>
        <NativeSelect
          id={`${id}-currency`}
          value={currency}
          onChange={(event) =>
            setCurrency(event.target.value === "ARS" ? "ARS" : "USD")
          }
        >
          <option value="USD">USD</option>
          <option value="ARS">ARS</option>
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-date`} className="text-xs font-medium">
          Fecha
        </label>
        <Input
          id={`${id}-date`}
          type="date"
          required
          max={today}
          value={occurredOn}
          onChange={(event) => setOccurredOn(event.target.value)}
          className="numeric"
        />
      </div>
      <div className="col-span-2 flex flex-col gap-1 sm:col-span-3">
        <label htmlFor={`${id}-conditions`} className="text-xs font-medium">
          Condiciones
        </label>
        <Input
          id={`${id}-conditions`}
          maxLength={CONDITIONS_MAX_LENGTH}
          autoComplete="off"
          placeholder="Contado, posesión a 60 días"
          value={conditions}
          onChange={(event) => setConditions(event.target.value)}
        />
      </div>
      <div className="col-span-2 flex items-center gap-2 sm:col-span-1">
        <Button type="submit" disabled={pending || canonical === null}>
          <Plus aria-hidden="true" />
          Anotar
        </Button>
        <Status result={result} />
      </div>
    </form>
  );
}
