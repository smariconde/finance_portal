"use client";

import { Bookmark, MapPin, X } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";
import {
  DISCARD_REASONS,
  type DiscardReason,
  type PortfolioStage,
} from "@/modules/real-estate/domain/listing-portfolio";

import { recordPortfolioEntry, type PortfolioEntryResult } from "../actions";
import { DISCARD_LABELS, STAGE_LABELS } from "./portfolio-labels";

/**
 * Triage en la fila de «Hoy» (`F13-17`): seguir, descartar con motivo o ir a
 * anotar la visita en la ficha. Escribe con la misma acción de la cartera.
 */
export function ThesisRowActions({
  listing,
  stage,
}: {
  readonly listing: string;
  readonly stage: Exclude<PortfolioStage, "discarded"> | null;
}) {
  const router = useRouter();
  const id = useId();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<PortfolioEntryResult | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const [reason, setReason] = useState<DiscardReason>("price");

  const send = (input: Record<string, unknown>) =>
    startTransition(async () => {
      const next = await recordPortfolioEntry(input);
      setResult(next);
      if (next === "recorded") {
        setDiscarding(false);
        router.refresh();
      }
    });

  const failed = result !== null && result !== "recorded";
  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      {discarding ? (
        <>
          <label htmlFor={`${id}-reason`} className="sr-only">
            Motivo del descarte
          </label>
          <NativeSelect
            id={`${id}-reason`}
            value={reason}
            onChange={(event) => setReason(event.target.value as DiscardReason)}
            className="h-8 w-36"
          >
            {DISCARD_REASONS.map((value) => (
              <option key={value} value={value}>
                {DISCARD_LABELS[value]}
              </option>
            ))}
          </NativeSelect>
          <Button
            type="button"
            size="sm"
            disabled={pending}
            onClick={() =>
              send({
                kind: "stage",
                listing,
                stage: "discarded",
                discardReason: reason,
              })
            }
          >
            Descartar
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label="Cancelar el descarte"
            disabled={pending}
            onClick={() => setDiscarding(false)}
          >
            <X aria-hidden="true" />
          </Button>
        </>
      ) : (
        <>
          {stage === null ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() =>
                send({ kind: "stage", listing, stage: "following" })
              }
            >
              <Bookmark aria-hidden="true" />
              Seguir
            </Button>
          ) : (
            <span className="px-1 text-xs font-medium text-muted-foreground">
              {STAGE_LABELS[stage]}
            </span>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => setDiscarding(true)}
          >
            Descartar
          </Button>
          <Link
            href={`/inmuebles/${listing}#portfolio-title` as Route}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            <MapPin aria-hidden="true" />
            Visitar
          </Link>
        </>
      )}
      <span role="status" className="text-xs text-negative">
        {failed
          ? result === "unchanged"
            ? "Sin cambios"
            : "No se guardó"
          : null}
      </span>
    </div>
  );
}
