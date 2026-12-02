import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { PortfolioAlert } from "@/modules/real-estate/application/portfolio-view";

const signedPercent = (fraction: number) =>
  `${fraction > 0 ? "+" : fraction < 0 ? "−" : ""}${new Intl.NumberFormat(
    "es-AR",
    { maximumFractionDigits: 1 },
  ).format(Math.abs(fraction) * 100)} %`;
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
      return (
        <Badge
          variant="outline"
          className={cn(
            "numeric",
            alert.fraction < 0
              ? "border-positive-border bg-positive-surface text-positive"
              : "border-warning-border bg-warning-surface text-warning",
          )}
        >
          {alert.fraction < 0 ? "Bajó" : "Subió"}{" "}
          {signedPercent(alert.fraction)}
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
