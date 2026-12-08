import { Badge } from "@/components/ui/badge";
import type { PortfolioAlert } from "@/modules/real-estate/application/portfolio-view";

import { PriceCutBadge, cutPercent } from "./price-cut-badge";

const shortDate = (on: string) =>
  new Intl.DateTimeFormat("es-AR", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${on.slice(0, 10)}T00:00:00Z`));

/** Lo que cambió en un aviso de la cartera (`portfolio-view-1.0.0`), como marca. */
export function PortfolioAlertBadge({
  alert,
}: {
  readonly alert: PortfolioAlert;
}) {
  switch (alert.kind) {
    case "removed":
      return (
        <Badge
          variant="outline"
          className="border-negative-border bg-negative-surface text-negative"
        >
          Dado de baja {shortDate(alert.at)}
        </Badge>
      );
    case "price_moved":
      return alert.fraction < 0 ? (
        <PriceCutBadge fraction={alert.fraction} />
      ) : (
        <Badge
          variant="outline"
          className="numeric border-warning-border bg-warning-surface text-warning"
        >
          Subió {cutPercent(alert.fraction)}
        </Badge>
      );
    case "relisted":
      return (
        <Badge variant="outline">
          Republicado{alert.count > 1 ? ` ×${alert.count}` : ""}
        </Badge>
      );
    case "not_seen":
      return (
        <Badge variant="outline" className="text-muted-foreground">
          No visto desde {shortDate(alert.since)}
        </Badge>
      );
  }
}
