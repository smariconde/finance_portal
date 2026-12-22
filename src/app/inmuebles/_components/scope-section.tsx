import { cn } from "@/lib/utils";
import type { ScopeOutcome } from "@/modules/real-estate/application/listing-deals";
import { stressVerdict } from "@/modules/real-estate/domain/best-use-verdict";
import { scopeOf } from "@/modules/real-estate/domain/deal-cases";
import type { DealContext } from "@/modules/real-estate/domain/deal-cases";

import { SCOPE_LABELS } from "./portfolio-labels";
import { ScopeButtons } from "./scope-chooser";
import { VERDICT_STYLE } from "./verdict-card";
import { stressHeadline } from "./verdict-labels";

/** De dónde sale la obra vigente, y si de ella depende el veredicto. */
export function scopeNote(
  context: Pick<DealContext, "condition" | "visitScope">,
  outcomes: readonly ScopeOutcome[],
): string {
  const { basis } = scopeOf(context);
  if (basis === "owner") return "elegida a mano";
  if (basis === "visit_rule") return "por la visita";
  if (context.condition !== "unknown") return "según el aviso";
  const verdicts = new Set(
    outcomes.map(({ flip }) => (flip === null ? null : stressVerdict(flip))),
  );
  return verdicts.size > 1
    ? "el aviso no publica el estado, y de eso depende"
    : "el aviso no publica el estado";
}

/**
 * Qué da remodelar y vender con cada obra, y cuál se usa (`F15-19`). Un aviso sin
 * estado publicado supone la más barata: acá se ven las tres a la vez y el owner
 * elige sin tener que haber ido.
 */
export function ScopeSection({
  listing,
  context,
  outcomes,
}: {
  readonly listing: string;
  readonly context: DealContext;
  readonly outcomes: readonly ScopeOutcome[];
}) {
  if (outcomes.length === 0) return null;
  const { scope, basis } = scopeOf(context);
  return (
    <div className="flex flex-col gap-1.5 border-t pt-4">
      <h2 id="scope-title" className="text-sm font-medium">
        Remodelar y vender, según la obra
        <span className="font-normal text-muted-foreground">
          {" · "}
          {scopeNote(context, outcomes)}
        </span>
      </h2>
      <ScopeButtons
        listing={listing}
        labelledBy="scope-title"
        active={scope}
        chosen={basis === "owner"}
        options={outcomes.map((outcome) => ({
          scope: outcome.scope,
          content: <Outcome outcome={outcome} />,
        }))}
      />
    </div>
  );
}

function Outcome({ outcome }: { readonly outcome: ScopeOutcome }) {
  const { flip } = outcome;
  const label = (
    <span className="font-medium">{SCOPE_LABELS[outcome.scope]}</span>
  );
  if (flip === null)
    return (
      <>
        {label}
        <span className="text-xs text-muted-foreground">Sin cuenta</span>
      </>
    );
  const {
    icon: Icon,
    label: verdict,
    text,
  } = VERDICT_STYLE[stressVerdict(flip)];
  return (
    <>
      {label}
      <span
        className={cn(
          "numeric flex items-center gap-1 text-xs whitespace-nowrap",
          text,
        )}
      >
        <Icon role="img" aria-label={verdict} className="size-3.5" />
        {stressHeadline(flip)}
      </span>
    </>
  );
}
