"use client";

import { Ban, Check, CircleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";
import {
  EXCLUSION_REASONS,
  type ExclusionReason,
  type ExclusionState,
} from "@/modules/real-estate/domain/listing-exclusion";

import { recordListingExclusion, type ExclusionResult } from "../actions";
import {
  EXCLUSION_REASON_LABELS,
  SALE_OBJECT_PHRASE_LABELS,
} from "./exclusion-labels";

/**
 * «No es una venta» (`F13-26`): el owner saca un aviso del mercado —un fondo
 * de comercio publicado como casa, un plan con cuotas por pagar— o lo vuelve
 * a incluir. Una propuesta de la regla se confirma o se descarta con un
 * botón. Todo es una revisión append-only; nada se borra.
 */
export function ExclusionControl({
  listing,
  state,
}: {
  readonly listing: string;
  readonly state: ExclusionState | null;
}) {
  const router = useRouter();
  const selectId = useId();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<ExclusionResult | null>(null);
  // Sin propuesta, nada elegido: el control no afirma ningún motivo.
  const [reason, setReason] = useState<ExclusionReason | "">(
    state?.status === "proposed" ? state.proposal.reason : "",
  );

  const send = (
    input:
      | { readonly decision: "exclude"; readonly reason: ExclusionReason }
      | { readonly decision: "include" },
  ) =>
    startTransition(async () => {
      const next = await recordListingExclusion({ listing, ...input });
      setResult(next);
      if (next === "recorded" || next === "unchanged") router.refresh();
    });

  const failed = (
    <span role="status" className="text-xs text-negative">
      {result === "unavailable" || result === "unknown_listing"
        ? "No se guardó"
        : null}
    </span>
  );

  if (state?.status === "excluded")
    return (
      <section
        aria-label="Excluido del mercado"
        className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-negative-border bg-negative-surface px-3 py-2 text-sm"
      >
        <Ban aria-hidden="true" className="size-4 shrink-0 text-negative" />
        <span className="font-medium text-negative">No es una venta</span>
        <span>{EXCLUSION_REASON_LABELS[state.reason]}</span>
        <span className="text-xs text-muted-foreground">
          Fuera del modelo, los casos y el barrido
        </span>
        <div className="ml-auto flex items-center gap-2">
          {failed}
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => send({ decision: "include" })}
          >
            <Check aria-hidden="true" />
            Es una venta
          </Button>
        </div>
      </section>
    );

  const proposal = state?.status === "proposed" ? state.proposal : null;

  return (
    <section
      aria-label="Qué se vende"
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-2 text-sm",
        proposal !== null &&
          "rounded-lg border border-warning-border bg-warning-surface px-3 py-2",
      )}
    >
      {proposal === null ? null : (
        <>
          <CircleAlert
            aria-hidden="true"
            className="size-4 shrink-0 text-warning"
          />
          <span className="font-medium text-warning">
            ¿{EXCLUSION_REASON_LABELS[proposal.reason]}?
          </span>
          <span className="text-xs text-muted-foreground">
            La descripción dice{" "}
            {SALE_OBJECT_PHRASE_LABELS[proposal.phrase] ?? proposal.phrase}
          </span>
        </>
      )}
      <div
        className={cn(
          "flex flex-wrap items-center gap-2",
          proposal !== null && "ml-auto",
        )}
      >
        <label htmlFor={selectId} className="sr-only">
          Qué se vende en realidad
        </label>
        <NativeSelect
          id={selectId}
          value={reason}
          disabled={pending}
          wrapperClassName="w-auto"
          onChange={(event) => {
            const next = event.target.value;
            setReason(
              (EXCLUSION_REASONS as readonly string[]).includes(next)
                ? (next as ExclusionReason)
                : "",
            );
          }}
        >
          <option value="">¿Qué se vende?</option>
          {EXCLUSION_REASONS.map((value) => (
            <option key={value} value={value}>
              {EXCLUSION_REASON_LABELS[value]}
            </option>
          ))}
        </NativeSelect>
        <Button
          size="sm"
          variant={proposal === null ? "outline" : "default"}
          disabled={pending || reason === ""}
          onClick={() => {
            if (reason !== "") send({ decision: "exclude", reason });
          }}
        >
          <Ban aria-hidden="true" />
          No es una venta
        </Button>
        {proposal === null ? null : (
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => send({ decision: "include" })}
          >
            <Check aria-hidden="true" />
            Es una venta
          </Button>
        )}
        {failed}
      </div>
    </section>
  );
}
