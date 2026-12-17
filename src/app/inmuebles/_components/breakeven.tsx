import { Check, Infinity as Always, X } from "lucide-react";

import { cn } from "@/lib/utils";
import type {
  Breakeven,
  BreakevenVariable,
  DealBreakeven,
} from "@/modules/real-estate/domain/deal-breakeven";

/**
 * Qué tiene que salir bien (`deal-breakeven-1.0.0`, `F15-02`): la franja de la
 * tarjeta y la tabla de la ficha. Cada variable se mueve sola, con las demás
 * en el escenario estricto; el veredicto sigue siendo el del estricto.
 */

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat("es-AR", {
  maximumFractionDigits: 1,
});

/** Por debajo de esta holgura, el negocio depende de que esa variable salga. */
export const TIGHT_SLACK = 0.1;
/** Hasta dónde llega la barra de holgura. */
const SLACK_SCALE = 0.4;

export const BREAKEVEN_LABELS: Readonly<Record<BreakevenVariable, string>> = {
  sale_percentile: "Venta",
  works_overrun: "Obra",
  months: "Plazo",
  rent: "Alquiler",
  occupancy: "Ocupación",
};

/** El valor de una variable en sus unidades: p47, +29 %, 8,7 meses. */
export function breakevenValue(
  variable: BreakevenVariable,
  value: number,
): string {
  switch (variable) {
    case "sale_percentile":
      return `p${integer.format(Math.round(value))}`;
    case "works_overrun":
      return `+${integer.format(Math.round(value * 100))} %`;
    case "months":
      return `${oneDecimal.format(value)} meses`;
    case "rent":
      return `USD ${integer.format(value)}/mes`;
    case "occupancy":
      return `${integer.format(Math.round(value * 100))} %`;
  }
}

/** «hasta +29 %» o «desde p47»: el lado del quiebre en que todavía cierra. */
function edge(entry: Breakeven): string {
  const value = breakevenValue(entry.variable, entry.breakeven!);
  return entry.direction === "lower_helps"
    ? `hasta ${value}`
    : `desde ${value}`;
}

const percent = (value: number) =>
  `${integer.format(Math.round(value * 100))} %`;

/** Una holgura: pasado el 100 % la cifra exacta no dice nada más. */
const slackText = (value: number) => (value > 1 ? "> 100 %" : percent(value));

/** Las que deciden: dentro del rango, de menos a más holgura. */
export function decisiveBreakevens(
  breakeven: DealBreakeven | null | undefined,
  limit: number,
): readonly Breakeven[] {
  if (breakeven == null || breakeven.status !== "computed") return [];
  return breakeven.variables
    .filter((entry) => entry.status === "breaks_at")
    .slice(0, limit);
}

/**
 * La holgura como barra, de 0 a 40 % con una marca en el 10 %: lo que sobra
 * si cierra, lo que falta si no. Las cifras van escritas al lado.
 */
function SlackBar({
  slack,
  closes,
}: {
  readonly slack: number;
  readonly closes: boolean;
}) {
  const width = Math.min(1, slack / SLACK_SCALE) * 100;
  const tight = slack < TIGHT_SLACK;
  return (
    <span aria-hidden="true" className="relative block h-1.5 w-14 shrink-0">
      <span className="absolute inset-0 rounded-full bg-muted" />
      <span
        className={cn(
          "absolute inset-y-0 left-0 rounded-full",
          !closes
            ? "bg-negative-fill/70"
            : tight
              ? "bg-warning-fill"
              : "bg-positive-fill",
        )}
        style={{ width: `${Math.max(width, 4)}%` }}
      />
      <span
        className="absolute -inset-y-0.5 w-px bg-foreground/50"
        style={{ left: `${(TIGHT_SLACK / SLACK_SCALE) * 100}%` }}
      />
    </span>
  );
}

/**
 * En la tarjeta: las una o dos variables que deciden el mejor negocio, cada
 * una con su quiebre y su holgura.
 */
export function BreakevenStrip({
  breakeven,
}: {
  readonly breakeven: DealBreakeven | null | undefined;
}) {
  const shown = decisiveBreakevens(breakeven, 2);
  if (shown.length === 0 || breakeven?.status !== "computed") return null;
  const { closes } = breakeven;
  return (
    <dl
      aria-label={
        closes ? "Qué tiene que salir bien" : "Qué tendría que mejorar"
      }
      className="flex flex-col gap-1 text-xs"
    >
      {shown.map((entry) => (
        <div key={entry.variable} className="flex items-center gap-2">
          <dt className="w-16 shrink-0 text-muted-foreground">
            {BREAKEVEN_LABELS[entry.variable]}
          </dt>
          <SlackBar slack={entry.slack!} closes={closes} />
          <dd className="numeric min-w-0 truncate">
            {edge(entry)}
            <span className="text-muted-foreground">
              {" · "}
              {closes ? "holgura" : "falta"} {slackText(entry.slack!)}
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function StatusCell({
  entry,
  closes,
}: {
  readonly entry: Breakeven;
  readonly closes: boolean;
}) {
  if (entry.status === "always_closes")
    return (
      <span className="inline-flex items-center gap-1 text-positive">
        <Always aria-hidden="true" className="size-3.5" />
        Cierra en todo el rango
      </span>
    );
  if (entry.status === "never_closes")
    return (
      <span className="inline-flex items-center gap-1 text-muted-foreground">
        <X aria-hidden="true" className="size-3.5" />
        No cierra en el rango
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1">
      {closes ? (
        <Check aria-hidden="true" className="size-3.5 text-positive" />
      ) : null}
      {edge(entry)}
    </span>
  );
}

/** En la ficha: todas las variables de un negocio, de la que menos holgura tiene. */
export function BreakevenTable({
  breakeven,
}: {
  readonly breakeven: DealBreakeven | null | undefined;
}) {
  if (breakeven == null || breakeven.status !== "computed") return null;
  const { closes, variables } = breakeven;
  if (variables.length === 0) return null;
  return (
    <table className="numeric w-full text-sm">
      <caption className="pb-1 text-left text-xs text-muted-foreground">
        {closes ? "Qué tiene que salir bien" : "Qué tendría que mejorar"} · una
        variable por vez, lo demás en el estricto
      </caption>
      <thead>
        <tr className="text-xs text-muted-foreground">
          <th scope="col" className="py-1 text-left font-normal">
            Variable
          </th>
          <th scope="col" className="py-1 text-right font-normal">
            Estricto
          </th>
          <th scope="col" className="py-1 pl-3 text-left font-normal">
            {closes ? "Cierra" : "Cerraría"}
          </th>
          <th scope="col" className="py-1 text-right font-normal">
            {closes ? "Holgura" : "Falta"}
          </th>
        </tr>
      </thead>
      <tbody className="divide-y">
        {variables.map((entry) => (
          <tr key={entry.variable}>
            <th scope="row" className="py-1.5 text-left font-normal">
              {BREAKEVEN_LABELS[entry.variable]}
            </th>
            <td className="py-1.5 text-right text-muted-foreground">
              {breakevenValue(entry.variable, entry.strictValue)}
            </td>
            <td className="py-1.5 pl-3">
              <StatusCell entry={entry} closes={closes} />
            </td>
            <td
              className={cn(
                "py-1.5 text-right",
                entry.slack !== null &&
                  closes &&
                  entry.slack < TIGHT_SLACK &&
                  "font-medium text-warning",
              )}
            >
              {entry.slack === null ? "—" : slackText(entry.slack)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
