"use client";

import { Ban, Check, CircleAlert, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ExclusionState } from "@/modules/real-estate/domain/listing-exclusion";

import { recordListingExclusion, type ExclusionResult } from "../actions";
import {
  EXCLUSION_REASON_LABELS,
  SALE_OBJECT_PHRASE_LABELS,
} from "./exclusion-labels";

/**
 * Excluir o volver a incluir un aviso (`F13-26`): un botón, sin nada que
 * llenar (owner, 2026-12-03). Si la regla sospecha que no es una venta, lo
 * dice con su porqué y ofrece excluir o confirmar que sí lo es. Todo es una
 * revisión append-only; nada se borra.
 */
export function ExclusionControl({
  listing,
  state,
}: {
  readonly listing: string;
  readonly state: ExclusionState | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<ExclusionResult | null>(null);

  const send = (decision: "exclude" | "include") =>
    startTransition(async () => {
      const next = await recordListingExclusion({ listing, decision });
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
        aria-label="Excluido"
        className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-negative-border bg-negative-surface px-3 py-2 text-sm"
      >
        <Ban aria-hidden="true" className="size-4 shrink-0 text-negative" />
        <span className="font-medium text-negative">Excluido</span>
        <span className="text-xs text-muted-foreground">
          Fuera del modelo, los casos y el barrido
        </span>
        <div className="ml-auto flex items-center gap-2">
          {failed}
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => send("include")}
          >
            <Undo2 aria-hidden="true" />
            Volver a incluir
          </Button>
        </div>
      </section>
    );

  const proposal = state?.status === "proposed" ? state.proposal : null;

  return (
    <section
      aria-label="Exclusión"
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
        <Button
          size="sm"
          variant={proposal === null ? "outline" : "default"}
          disabled={pending}
          onClick={() => send("exclude")}
        >
          <Ban aria-hidden="true" />
          Excluir
        </Button>
        {proposal === null ? null : (
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => send("include")}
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
