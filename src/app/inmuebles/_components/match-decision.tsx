"use client";

import { Check, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { decideListingMatch, type MatchDecisionResult } from "../actions";

/**
 * «Es la misma» / «Es otra» sobre un candidato (`F13-05`). La decisión se
 * guarda como revisión del par y la página se vuelve a leer: el candidato
 * pasa a la unidad o desaparece.
 */
export function MatchDecision({
  a,
  b,
  label,
  linked = false,
}: {
  readonly a: string;
  readonly b: string;
  /** Ya es la misma casa: sólo se ofrece separarlos. */
  readonly linked?: boolean;
  /** Qué aviso se decide, para el nombre accesible de los botones. */
  readonly label: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<MatchDecisionResult | null>(null);

  const decide = (decision: "confirmed" | "dismissed") =>
    startTransition(async () => {
      const next = await decideListingMatch({ a, b, decision });
      setResult(next);
      if (next === "recorded" || next === "unchanged") router.refresh();
    });

  return (
    <div className="flex flex-wrap items-center gap-1.5 md:justify-end">
      {linked ? null : (
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => decide("confirmed")}
          aria-label={`Es la misma casa: ${label}`}
        >
          <Check aria-hidden="true" />
          Es la misma
        </Button>
      )}
      <Button
        size="sm"
        variant="ghost"
        disabled={pending}
        onClick={() => decide("dismissed")}
        aria-label={`Es otra casa: ${label}`}
      >
        <X aria-hidden="true" />
        Es otra
      </Button>
      <span role="status" className="text-xs text-negative">
        {result === "unavailable" || result === "unknown_listing"
          ? "No se guardó"
          : null}
      </span>
    </div>
  );
}
