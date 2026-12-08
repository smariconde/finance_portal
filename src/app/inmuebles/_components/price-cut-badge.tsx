import { TrendingDown } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { PriceCut } from "@/modules/real-estate/domain/listing-price-history";

const day = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "numeric",
  timeZone: "America/Argentina/Buenos_Aires",
});

const decimal = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });

/** «8 %» o «2,5 %»: una baja chica no se redondea a otra. */
export const cutPercent = (fraction: string | number): string => {
  const points = Math.abs(Number(fraction)) * 100;
  return `${decimal.format(points >= 10 ? Math.round(points) : points)} %`;
};

/** «3/12», en Buenos Aires. */
export const cutDay = (at: string): string => day.format(new Date(at));

/** La última baja de un aviso, igual en toda la sección. */
export function PriceCutBadge({
  fraction,
  at,
}: {
  readonly fraction: PriceCut["fraction"] | number;
  /** Cuándo se vio; sin fecha, sólo cuánto. */
  readonly at?: string;
}) {
  return (
    <Badge
      variant="outline"
      className="numeric border-info-border bg-info-surface text-info"
    >
      <TrendingDown aria-hidden="true" />
      Bajó {cutPercent(fraction)}
      {at === undefined ? null : <> · {cutDay(at)}</>}
    </Badge>
  );
}
