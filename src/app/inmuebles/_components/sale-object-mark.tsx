import { CircleAlert } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import type { ExclusionProposal } from "@/modules/real-estate/domain/listing-exclusion";

import { EXCLUSION_REASON_LABELS } from "./exclusion-labels";

/**
 * La regla cree que esto no es una venta de propiedad (`F13-26`): una marca
 * que lleva a la ficha, donde el owner la confirma o la descarta.
 */
export function SaleObjectMark({
  proposal,
  listing,
}: {
  readonly proposal: ExclusionProposal;
  readonly listing: string;
}) {
  return (
    <Badge
      variant="outline"
      className="border-warning-border bg-warning-surface text-warning"
      render={
        <Link
          href={`/inmuebles/${listing}` as Route}
          aria-label={`¿No es una venta? ${EXCLUSION_REASON_LABELS[proposal.reason]}: revisar en la ficha`}
        />
      }
    >
      <CircleAlert aria-hidden="true" />
      {`¿${EXCLUSION_REASON_LABELS[proposal.reason]}?`}
    </Badge>
  );
}
