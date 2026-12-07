import { CircleAlert, CircleCheck, CircleMinus, CircleX } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type {
  BestUse,
  BestUseDiscardReason,
  BestUseKind,
  BestUseOption,
} from "@/modules/real-estate/domain/best-use";
import { DEFAULT_ALMOST_WITHIN } from "@/modules/real-estate/domain/real-estate-thesis";

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

export const BEST_USE_KIND_LABELS: Readonly<Record<BestUseKind, string>> = {
  flip: "Flip",
  develop: "Desarrollo",
};

/** El motivo de un negocio descartado, en pocas palabras. */
export const BEST_USE_REASON_LABELS: Readonly<
  Record<BestUseDiscardReason, string>
> = {
  no_price: "sin precio",
  no_covered_area: "sin superficie cubierta",
  fx_unavailable: "sin tipo de cambio",
  finished_band_unavailable: "sin banda de su tipo",
  new_band_unavailable: "sin banda de deptos",
  no_apartment_market: "sin deptos en la zona",
  horizontal_property_unit: "unidad en PH",
  no_own_lot: "sin lote propio",
  no_location: "sin ubicación",
  lot_too_large: "lote de loteo",
  land_area_missing: "sin superficie de terreno",
  zoning_unknown: "zona desconocida",
  fos_not_published: "zona sin FOS",
  fot_and_height_not_published: "zona sin FOT ni altura",
  not_applicable: "no aplica",
  case_unavailable: "sin caso",
  value_quantiles_missing: "sin banda propia",
};

/**
 * El margen con su signo escrito: el color nunca va solo. Desde −100 % el
 * precio máximo es cero o menos: ninguna baja lo cierra.
 */
export function marginText(margin: number): string {
  if (margin <= -1) return "no cierra";
  const points = Math.round(margin * 100);
  return `${points > 0 ? "+" : points < 0 ? "−" : ""}${integer.format(Math.abs(points))} %`;
}

type Verdict = "passes" | "almost" | "no" | "none";

export function verdictOf(
  use: BestUse,
  almostWithin: number = DEFAULT_ALMOST_WITHIN,
): Verdict {
  const best = use.best;
  if (best === null) return "none";
  if (best.stress.passes) return "passes";
  return best.stress.requiredDrop <= almostWithin ? "almost" : "no";
}

const VERDICT_STYLE: Readonly<
  Record<Verdict, { label: string; icon: typeof CircleCheck; tone: string }>
> = {
  passes: {
    label: "Pasa",
    icon: CircleCheck,
    tone: "border-positive-border bg-positive-surface text-positive",
  },
  almost: {
    label: "Casi",
    icon: CircleAlert,
    tone: "border-warning-border bg-warning-surface text-warning",
  },
  no: { label: "No", icon: CircleX, tone: "text-muted-foreground" },
  none: {
    label: "Sin negocio",
    icon: CircleMinus,
    tone: "text-muted-foreground",
  },
};

function optionText(option: BestUseOption): string {
  return `${BEST_USE_KIND_LABELS[option.kind]} ${marginText(option.margin)}`;
}

/**
 * El mejor uso de una unidad de un vistazo (`best-use-1.0.0`, `deal-stress-2.0.0`): veredicto con
 * ícono y color, el negocio y su margen sobre el precio en el escenario
 * estricto; debajo, el segundo o por qué no hay otro.
 */
export function BestUseVerdict({
  use,
  almostWithin,
  className,
}: {
  readonly use: BestUse;
  readonly almostWithin?: number;
  readonly className?: string;
}) {
  const verdict = verdictOf(use, almostWithin);
  const { label, icon: Icon, tone } = VERDICT_STYLE[verdict];
  const detail =
    use.second !== null
      ? `2.º ${optionText(use.second)}`
      : use.discarded
          .map(
            (discard) =>
              `${BEST_USE_KIND_LABELS[discard.kind]}: ${BEST_USE_REASON_LABELS[discard.reason]}`,
          )
          .join(" · ");
  return (
    <span className={cn("flex min-w-0 flex-col gap-0.5", className)}>
      <span className="flex flex-wrap items-center gap-1.5">
        <Badge variant="outline" className={cn("gap-1", tone)}>
          <Icon aria-hidden="true" className="size-3.5" />
          {label}
        </Badge>
        {use.best === null ? null : (
          <span className="numeric text-sm font-medium">
            {optionText(use.best)}
          </span>
        )}
        <span className="sr-only">
          {" "}
          sobre el precio, con la terminada al p50, la obra 25 % más cara y 15 %
          anual exigido
        </span>
      </span>
      {detail === "" ? null : (
        <span className="numeric truncate text-xs text-muted-foreground">
          {detail}
        </span>
      )}
    </span>
  );
}
