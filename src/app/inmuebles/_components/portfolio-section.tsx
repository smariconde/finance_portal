import { InfoTip } from "@/app/_components/info-tip";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  LISTING_PORTFOLIO_VERSION,
  OWNER_REMODEL_SCOPE_VERSION,
  VISIT_REMODEL_SCOPE_VERSION,
  type PortfolioState,
  type VisitScope,
} from "@/modules/real-estate/domain/listing-portfolio";

import { StageChooser, VisitForm } from "./portfolio-controls";
import {
  HUMIDITY_LABELS,
  INSTALLATION_LABELS,
  NOISE_LABELS,
  ORIENTATION_LABELS,
  SCOPE_LABELS,
  SCOPE_REASON_LABELS,
  STRUCTURE_LABELS,
  severityTone,
} from "./portfolio-labels";

const longDate = (on: string) =>
  new Intl.DateTimeFormat("es-AR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${on}T00:00:00Z`));

const TONE_CLASS = {
  negative: "border-negative-border bg-negative-surface text-negative",
  warning: "border-warning-border bg-warning-surface text-warning",
  neutral: "",
} as const;

function Rubric({
  label,
  value,
  tone,
}: {
  readonly label: string;
  readonly value: string | null;
  readonly tone: keyof typeof TONE_CLASS;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd>
        {value === null ? (
          <span className="text-sm text-muted-foreground">—</span>
        ) : (
          <Badge variant="outline" className={cn(TONE_CLASS[tone])}>
            {value}
          </Badge>
        )}
      </dd>
    </div>
  );
}

function ScopeLine({ scope }: { readonly scope: VisitScope | null }) {
  if (scope === null) return null;
  return (
    <p className="text-sm">
      <span className="text-muted-foreground">Obra para los casos: </span>
      <span className="font-medium">{SCOPE_LABELS[scope.scope]}</span>
      <span className="text-muted-foreground">
        {" · "}
        {scope.basis === "owner"
          ? "la elegí yo"
          : scope.reasons
              .map((reason) => SCOPE_REASON_LABELS[reason])
              .join(", ")}
        {" · "}
        {"visitedOn" in scope ? (
          <>
            visita del{" "}
            <time dateTime={scope.visitedOn}>{longDate(scope.visitedOn)}</time>
          </>
        ) : (
          "sin visita"
        )}
      </span>
    </p>
  );
}

/**
 * La cartera y las visitas de un aviso (`F13-10`): la etapa en la que está
 * el owner (`listing-portfolio-1.0.0`), lo que vio en cada visita y el
 * alcance de obra que eso pide a los casos (`visit-remodel-scope-1.1.0`).
 */
export function PortfolioSection({
  listing,
  state,
  visitScope,
  today,
}: {
  readonly listing: string;
  readonly state: PortfolioState;
  /** Calculado sobre las visitas de toda la unidad, como los casos. */
  readonly visitScope: VisitScope | null;
  readonly today: string;
}) {
  return (
    <section aria-labelledby="portfolio-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2
          id="portfolio-title"
          className="flex items-center gap-0.5 text-lg font-semibold"
        >
          Cartera y visitas
          <InfoTip title="Cómo pesa una visita">
            <p>
              Estructura comprometida o humedad grave: obra a fondo. Fisuras,
              humedad leve o instalaciones viejas: reciclaje.
            </p>
            <p>
              Humedad, estructura e instalaciones sanas: terminaciones. Si falta
              mirar alguna, la visita sólo sube la obra del aviso.
            </p>
            <p>
              Orientación y ruido no mueven la obra. La obra elegida a mano, en
              la visita o arriba sin haber ido, pisa la regla.
            </p>
            <p className="numeric text-xs text-muted-foreground">
              {LISTING_PORTFOLIO_VERSION} · {VISIT_REMODEL_SCOPE_VERSION} ·{" "}
              {OWNER_REMODEL_SCOPE_VERSION}
            </p>
          </InfoTip>
        </h2>
        <StageChooser listing={listing} stage={state.stage} />
      </div>

      <ScopeLine scope={visitScope} />

      {state.visits.length === 0 ? null : (
        <ol aria-label="Visitas" className="flex flex-col divide-y">
          {state.visits.map((visit) => (
            <li
              key={visit.sequence}
              className="flex flex-col gap-2 py-3 first:pt-0"
            >
              <p className="numeric text-sm font-medium">
                <time dateTime={visit.visitedOn}>
                  {longDate(visit.visitedOn)}
                </time>
                {visit.chosenScope === null ? null : (
                  <span className="font-normal text-muted-foreground">
                    {" · obra elegida: "}
                    {SCOPE_LABELS[visit.chosenScope].toLowerCase()}
                  </span>
                )}
              </p>
              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                <Rubric
                  label="Humedad"
                  value={
                    visit.humidity === null
                      ? null
                      : HUMIDITY_LABELS[visit.humidity]
                  }
                  tone={severityTone(visit.humidity)}
                />
                <Rubric
                  label="Estructura"
                  value={
                    visit.structure === null
                      ? null
                      : STRUCTURE_LABELS[visit.structure]
                  }
                  tone={severityTone(visit.structure)}
                />
                <Rubric
                  label="Instalaciones"
                  value={
                    visit.installations === null
                      ? null
                      : INSTALLATION_LABELS[visit.installations]
                  }
                  tone={severityTone(visit.installations)}
                />
                <Rubric
                  label="Orientación"
                  value={
                    visit.orientation === null
                      ? null
                      : ORIENTATION_LABELS[visit.orientation]
                  }
                  tone="neutral"
                />
                <Rubric
                  label="Ruido"
                  value={
                    visit.noise === null ? null : NOISE_LABELS[visit.noise]
                  }
                  tone={severityTone(visit.noise)}
                />
              </dl>
              {visit.notes === null ? null : (
                <p className="max-w-prose text-sm whitespace-pre-line">
                  {visit.notes}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}

      <details className="group rounded-lg border px-3 py-2 open:pb-3">
        <summary className="cursor-pointer text-sm font-medium">
          Anotar una visita
        </summary>
        <div className="pt-3">
          <VisitForm listing={listing} today={today} />
        </div>
      </details>
    </section>
  );
}
