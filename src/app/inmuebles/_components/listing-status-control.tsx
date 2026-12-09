"use client";

import { EyeOff, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import type { RemovalEvidence } from "@/modules/real-estate/domain/listing-revisions";

import { recordListingStatus, type ListingStatusResult } from "../actions";

const day = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "short",
  timeZone: "America/Argentina/Buenos_Aires",
});

/**
 * El owner entró al portal y el aviso ya no está (`F13-33`): un botón, y otro
 * para deshacerlo. Dado de baja, dice desde cuándo y quién lo dijo; si el
 * barrido lo vuelve a ver publicado, regresa solo.
 */
export function ListingStatusControl({
  listing,
  portal,
  removal,
}: {
  readonly listing: string;
  readonly portal: string;
  /** La baja vigente, o `null` si sigue publicado. */
  readonly removal: {
    readonly at: string;
    readonly evidence: RemovalEvidence | null;
  } | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<ListingStatusResult | null>(null);

  const send = (status: "removed" | "active") =>
    startTransition(async () => {
      const next = await recordListingStatus({ listing, status });
      setResult(next);
      if (next === "recorded" || next === "unchanged") router.refresh();
    });

  const failed = (
    <span role="status" className="text-xs text-negative empty:hidden">
      {result === "unavailable" || result === "unknown_listing"
        ? "No se guardó"
        : null}
    </span>
  );

  if (removal === null)
    return (
      <div className="flex items-center gap-2">
        {failed}
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => send("removed")}
        >
          <EyeOff aria-hidden="true" />
          Ya no está
        </Button>
      </div>
    );

  return (
    <section
      aria-label="Dado de baja"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border bg-muted px-3 py-2 text-sm"
    >
      <EyeOff aria-hidden="true" className="size-4 shrink-0" />
      <span className="font-medium">Ya no está publicado</span>
      <span className="text-xs text-muted-foreground">
        {removal.evidence === "owner_declared"
          ? "Lo marcaste"
          : `Lo dice ${portal}`}{" "}
        · <time dateTime={removal.at}>{day.format(new Date(removal.at))}</time>
      </span>
      <div className="ml-auto flex items-center gap-2">
        {failed}
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => send("active")}
        >
          <Undo2 aria-hidden="true" />
          Sigue publicado
        </Button>
      </div>
    </section>
  );
}
