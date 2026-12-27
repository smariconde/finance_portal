import { CircleAlert } from "lucide-react";

import { formatDateTime } from "@/app/_components/trading-format";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  formatAmount,
  formatCalendarDate,
  formatCompactAmount,
} from "@/modules/valuation/domain/display-format";
import {
  cnvFilingUrl,
  cnvIssuerUrl,
} from "@/modules/wealth/domain/cnv-statements";
import { fixIssuerUrl } from "@/modules/wealth/domain/fix-rating";
import type {
  CreditGap,
  CreditPoint,
  Ratio,
} from "@/modules/wealth/domain/issuer-credit";
import type { IssuerView } from "@/server/wealth/issuers";

const GAP_LABEL: Record<CreditGap, string> = {
  not_reported: "Sin dato",
  negative_result: "EBITDA negativo",
  no_debt: "Sin deuda",
  no_costs: "Sin intereses",
  period_unknown: "Período sin identificar",
};
const linkClass =
  "w-fit rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";

const times = (value: string) => `${formatAmount(value, { scale: 1 })} veces`;
const percent = (value: string) => `${formatAmount(value, { scale: 0 })} %`;
const leverageText = (value: string) =>
  value.startsWith("-") ? "Más caja que deuda" : times(value);

export const periodLabel = ({ closedOn, months }: CreditPoint) =>
  months === 12
    ? `Año al ${formatCalendarDate(closedOn)}`
    : months === null
      ? `Al ${formatCalendarDate(closedOn)}`
      : `${months} meses al ${formatCalendarDate(closedOn)}`;

function Figure({
  label,
  ratio,
  format,
  note = null,
  warns = false,
}: {
  readonly label: string;
  readonly ratio: Ratio;
  readonly format: (value: string) => string;
  readonly note?: string | null;
  readonly warns?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      {ratio.value === null ? (
        <dd className="text-sm text-muted-foreground">
          {GAP_LABEL[ratio.gap]}
        </dd>
      ) : (
        <dd
          className={`font-medium tabular-nums ${note !== null && warns ? "text-warning" : ""}`}
        >
          {format(ratio.value)}
          {note === null ? null : (
            <span
              className={`block text-xs font-normal ${warns ? "" : "text-muted-foreground"}`}
            >
              {note}
            </span>
          )}
        </dd>
      )}
    </div>
  );
}

/** En una inmobiliaria el resultado sube y baja con la tasación. */
const REVALUED = "Incluye la revaluación de sus inmuebles";
const notesOf = (sector: string, { coverage }: CreditPoint) =>
  sector === "Inmobiliario"
    ? { leverage: REVALUED, coverage: REVALUED, warns: false }
    : {
        leverage: null,
        coverage:
          coverage.value !== null && Number(coverage.value) < 1
            ? "No alcanza a cubrirlos"
            : null,
        warns: true,
      };

function RatingFigure({ view }: { readonly view: IssuerView }) {
  const { rating, previousRating, issuer } = view;
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">Calificación FIX</dt>
      <dd className="flex flex-col gap-0.5">
        {rating === null ? (
          <span className="text-sm text-muted-foreground">
            {issuer.fix === null ? "FIX no la califica" : "Sin datos"}
          </span>
        ) : (
          <>
            <span className="font-medium">{rating.rating}</span>
            <span className="text-xs text-muted-foreground">
              {rating.outlook === null ? null : `${rating.outlook}, `}
              {formatCalendarDate(rating.on)}
            </span>
            {rating.expired ? (
              <span className="inline-flex items-center gap-1 text-xs text-warning">
                <CircleAlert className="size-3.5" aria-hidden="true" />
                Vencida: más de un año
              </span>
            ) : null}
            {previousRating === null ? null : (
              <span className="text-xs text-muted-foreground">
                Antes {previousRating.rating}
              </span>
            )}
          </>
        )}
      </dd>
    </div>
  );
}

function Cell({
  ratio,
  format,
}: {
  readonly ratio: Ratio;
  readonly format: (value: string) => string;
}) {
  return (
    <TableCell className="text-right whitespace-normal tabular-nums">
      {ratio.value === null ? (
        <span className="text-muted-foreground">{GAP_LABEL[ratio.gap]}</span>
      ) : (
        format(ratio.value)
      )}
    </TableCell>
  );
}

function History({ view }: { readonly view: IssuerView }) {
  const { issuer, points, notes } = view;
  return (
    <details>
      <summary className="w-fit cursor-pointer rounded-sm text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        Evolución y vencimientos
        <span className="sr-only"> de {issuer.name}</span>
      </summary>
      <div className="mt-3 flex flex-col gap-3">
        {points.length === 0 ? null : (
          <Table containerLabel={`Evolución de ${issuer.name}`}>
            <TableCaption className="sr-only">
              Deuda y capacidad de pago de {issuer.name} en cada balance
            </TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Balance</TableHead>
                <TableHead scope="col" className="text-right">
                  Deuda neta / EBITDA
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Cubre intereses
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Deuda a un año
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Caja / deuda a un año
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {points.map((point) => (
                <TableRow key={point.closedOn}>
                  <th
                    scope="row"
                    className="px-2 py-1.5 text-left font-normal whitespace-nowrap"
                  >
                    <a
                      href={cnvFilingUrl(point.filingId)}
                      target="_blank"
                      rel="noreferrer"
                      className={linkClass}
                    >
                      {periodLabel(point)}
                    </a>
                  </th>
                  <Cell ratio={point.leverage} format={leverageText} />
                  <Cell ratio={point.coverage} format={times} />
                  <Cell ratio={point.dueWithinYear} format={percent} />
                  <Cell ratio={point.cashOverDue} format={times} />
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <p className="text-sm">
          {notes.length === 0
            ? "Ninguna de sus obligaciones está en el catálogo."
            : `Sus obligaciones del catálogo: ${notes
                .map(({ symbol, maturityDate }) =>
                  maturityDate === null
                    ? symbol
                    : `${symbol} (${formatCalendarDate(maturityDate)})`,
                )
                .join(", ")}.`}
        </p>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <a
            href={cnvIssuerUrl(issuer.cuit)}
            target="_blank"
            rel="noreferrer"
            className={linkClass}
          >
            Presentaciones en la CNV
          </a>
          {issuer.fix === null ? null : (
            <a
              href={fixIssuerUrl(issuer.fix.id)}
              target="_blank"
              rel="noreferrer"
              className={linkClass}
            >
              Página en FIX
            </a>
          )}
          {issuer.group === null ? null : (
            <a
              href={issuer.group.url}
              target="_blank"
              rel="noreferrer"
              className={linkClass}
            >
              Fuente del grupo
            </a>
          )}
        </p>
        <p className="text-xs text-muted-foreground">
          Sector según {issuer.sectorSource}.
          {issuer.group === null ? null : ` Grupo: ${issuer.group.source}.`}
          {view.checkedAt === null
            ? null
            : ` Leído el ${formatDateTime(view.checkedAt)}.`}
        </p>
      </div>
    </details>
  );
}

function Problem({ view }: { readonly view: IssuerView }) {
  const texts = [
    view.checkedAt === null
      ? "Todavía no se leyó."
      : view.points.length === 0
        ? "Sin datos: no hay un balance que se pueda leer."
        : null,
    view.misdated > 0
      ? `Presentó ${view.misdated === 1 ? "un balance" : `${view.misdated} balances`} con la fecha de cierre mal cargada: puede faltar un período.`
      : null,
  ].filter((text) => text !== null);
  return texts.length === 0 && view.code === null ? null : (
    <p className="text-sm text-muted-foreground">
      {texts.join(" ")}
      {view.code === null ? null : (
        <>
          {" "}
          Algo no se pudo leer; se vuelve a pedir mañana.{" "}
          <code className="font-mono text-xs break-all">{view.code}</code>
        </>
      )}
    </p>
  );
}

/** A quién se le presta (`F16-06`): relaciones con su fuente, nunca un puntaje. */
export function IssuerList({
  issuers,
}: {
  readonly issuers: readonly IssuerView[];
}) {
  return (
    <Card>
      <CardContent>
        <ul className="flex flex-col divide-y">
          {issuers.map((view) => {
            const { issuer, points, related } = view;
            const latest = points[0];
            const flags =
              latest === undefined ? null : notesOf(issuer.sector, latest);
            return (
              <li
                key={issuer.cuit}
                className="flex flex-col gap-3 py-5 first:pt-0 last:pb-0"
              >
                <div className="flex flex-col gap-0.5">
                  <h2 className="flex flex-wrap items-center gap-2 font-semibold">
                    {issuer.name}
                    {view.held ? (
                      <Badge variant="secondary">En cartera</Badge>
                    ) : null}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {issuer.sector}
                    {issuer.group === null
                      ? null
                      : `. Grupo ${issuer.group.name}, con ${related.join(" y ")}`}
                  </p>
                </div>
                <dl className="grid grid-cols-2 gap-x-6 gap-y-3 md:grid-cols-4">
                  <RatingFigure view={view} />
                  {latest === undefined ? null : (
                    <>
                      <Figure
                        label="Deuda neta / EBITDA"
                        ratio={latest.leverage}
                        format={leverageText}
                        note={flags?.leverage}
                      />
                      <Figure
                        label="Cubre intereses"
                        ratio={latest.coverage}
                        format={times}
                        note={flags?.coverage}
                        warns={flags?.warns}
                      />
                      <Figure
                        label="Deuda que vence en un año"
                        ratio={latest.dueWithinYear}
                        format={percent}
                      />
                    </>
                  )}
                </dl>
                {latest === undefined ? null : (
                  <p className="text-xs text-muted-foreground">
                    {periodLabel(latest)}
                    {latest.months !== null &&
                    latest.months < 12 &&
                    latest.leverage.value !== null
                      ? ", con el EBITDA llevado a un año"
                      : null}
                    {latest.netDebtArs === null
                      ? null
                      : latest.netDebtArs.startsWith("-")
                        ? `. Caja neta: $ ${formatCompactAmount(latest.netDebtArs.slice(1))}`
                        : `. Deuda neta: $ ${formatCompactAmount(latest.netDebtArs)}`}
                  </p>
                )}
                <Problem view={view} />
                <History view={view} />
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
