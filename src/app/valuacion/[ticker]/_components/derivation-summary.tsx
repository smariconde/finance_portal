import { InfoTip } from "@/app/_components/info-tip";
import { EvidenceKindMark } from "@/app/valuacion/_components/run/data-marks";
import { CodeValue } from "@/app/valuacion/_components/run/field";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  type ConsensusRevenue,
  type ConsensusRevenueReason,
} from "@/modules/valuation/domain/consensus-revenue-path";
import {
  DERIVED_EXPLICIT_YEARS,
  DERIVED_HOLD_YEARS,
  explainDerivation,
  type DerivationExplanation,
  type TerminalReturnBasis,
} from "@/modules/valuation/domain/derived-assumptions";
import {
  formatAmount,
  formatCalendarDate,
  displayMagnitude,
  formatCompactAmount,
  formatInMagnitude,
  formatPercent,
  formatUtcTimestamp,
} from "@/modules/valuation/domain/display-format";
import { financeDebtOf } from "@/modules/valuation/domain/captive-finance";
import type { ValuationRun } from "@/modules/valuation/domain/valuation-run";

import { BasePeriodLegs } from "./base-period";

import {
  ADJUSTMENT_TARGET_LABELS,
  adjustmentLabel,
  INTEREST_BASIS_LABELS,
  notAppliedReasonLabel,
} from "./labels";

const TERMINAL_RETURN_COPY: Record<TerminalReturnBasis, string> = {
  cost_of_capital:
    "igual al WACC terminal: el crecimiento a perpetuidad no crea valor",
  industry:
    "el ROC de su industria según Damodaran, menor que el ROIC propio: la ventaja se acerca a la de la industria",
  company:
    "su propio ROIC ajustado, menor que el de su industria: no se la supone mejor que hoy",
  cost_of_capital_floor:
    "igual al WACC terminal, porque ni la industria ni la empresa lo superan",
  no_industry_reference:
    "igual al WACC terminal, porque no hay ROC de la industria visible al corte",
  no_company_return:
    "igual al WACC terminal, porque el ROIC ajustado del año base no se pudo calcular",
};

const CONSENSUS_REASON_COPY: Record<ConsensusRevenueReason, string> = {
  no_consensus: "sin captura visible al corte",
  stale_consensus: "captura a más de 7 días del cierre",
  insufficient_horizons: "no publica dos ejercicios por delante",
  fiscal_year_gap: "no empieza en el ejercicio siguiente al último 10-K",
  revenue_incomplete: "falta el promedio, el mínimo o el máximo de ventas",
  non_positive_revenue: "ventas no positivas",
  currency_mismatch: "el consenso está en otra moneda que la corrida",
};

function percent(value: string): string {
  return formatPercent(value, { scale: 2 });
}

/** La regla `2.0.0`: tendencia, ventanas, ROIC terminal y escenarios. */
function RuleV2({
  run,
  explanation,
}: {
  run: ValuationRun;
  explanation: DerivationExplanation;
}) {
  const first = run.input.periods[0]!;
  const second = run.input.periods[1]!;
  const industry = explanation.industryReturn;
  const consensusUsed = explanation.consensus?.status === "used";

  return (
    <>
      {consensusUsed ? (
        <li>
          Crecimiento de ventas de{" "}
          <span className="numeric font-medium text-foreground">
            {percent(first.revenueGrowth)}
          </span>{" "}
          y{" "}
          <span className="numeric font-medium text-foreground">
            {percent(second.revenueGrowth)}
          </span>{" "}
          en los años 1 y 2: el consenso de analistas. Desde el año 3, la
          tendencia log-lineal de la tabla (
          <span className="numeric">{percent(explanation.trend)}</span>) hasta
          el año {DERIVED_HOLD_YEARS}, y después converge a la libre de riesgo (
          <span className="numeric font-medium text-foreground">
            {percent(run.input.terminal.growth)}
          </span>
          ).
        </li>
      ) : (
        <li>
          Crecimiento de ventas de{" "}
          <span className="numeric font-medium text-foreground">
            {percent(first.revenueGrowth)}
          </span>
          : la tendencia log-lineal de los ejercicios de la tabla, que usa todos
          los años y no sólo las puntas
          {explanation.windows.length === 0
            ? ""
            : ` (entre puntas: ${explanation.windows
                .map(
                  (window) =>
                    `${percent(window.cagr)} en ${window.years} ${window.years === 1 ? "año" : "años"}`,
                )
                .join(", ")})`}
          . Se sostiene {DERIVED_HOLD_YEARS} años y converge a la libre de
          riesgo, que es también el crecimiento terminal (
          <span className="numeric font-medium text-foreground">
            {percent(run.input.terminal.growth)}
          </span>
          ).
        </li>
      )}
      {explanation.industrySalesToCapital === null ? (
        <li>
          Margen EBIT ajustado y sales-to-capital del ejercicio base, iguales en
          los {DERIVED_EXPLICIT_YEARS} años.
        </li>
      ) : (
        <li>
          Margen EBIT ajustado del ejercicio base y sales-to-capital de la
          industria,{" "}
          <span className="numeric font-medium text-foreground">
            {explanation.industrySalesToCapital.value}
          </span>{" "}
          (
          {explanation.industrySalesToCapital.publishedLabel ??
            "release sin fecha publicada"}
          {" · "}
          <CodeValue>{explanation.industrySalesToCapital.rowKey}</CodeValue>),
          porque la caja supera al capital invertido de la empresa; iguales en
          los {DERIVED_EXPLICIT_YEARS} años.
        </li>
      )}
      <li>
        Tasa impositiva aplicada que converge a la marginal, y WACC que converge
        al terminal, en los años {DERIVED_HOLD_YEARS + 1} a{" "}
        {DERIVED_EXPLICIT_YEARS}.
      </li>
      <li>
        ROIC terminal de{" "}
        <span className="numeric font-medium text-foreground">
          {percent(run.input.terminal.returnOnCapital)}
        </span>
        : {TERMINAL_RETURN_COPY[explanation.terminalReturnBasis]}.{" "}
        {industry === null ? null : (
          <>
            Industria <span className="numeric">{percent(industry.value)}</span>{" "}
            ({industry.publishedLabel ?? "release sin fecha publicada"}
            {" · "}
            <CodeValue>{industry.rowKey}</CodeValue>)
          </>
        )}
        {explanation.baseReturn === null ? null : (
          <>
            {industry === null ? "" : ", "}empresa{" "}
            <span className="numeric">{percent(explanation.baseReturn)}</span>,
            WACC terminal{" "}
            <span className="numeric">{percent(run.input.terminal.wacc)}</span>.
          </>
        )}
      </li>
      <li>
        {run.input.scenarios === null
          ? "Sin escenarios: bear o bull no cambiarían ningún supuesto respecto de la base."
          : consensusUsed
            ? "Bear y bull llevan los años 1 y 2 al mínimo y al máximo de los analistas, y el ROIC terminal al WACC (sin ventaja) o al propio de la empresa (ventaja intacta)."
            : "Bear y bull salen de lo medido: el crecimiento más bajo y más alto entre la tendencia y las ventanas, y el ROIC terminal en el WACC (sin ventaja) o en el propio de la empresa (ventaja intacta)."}
      </li>
    </>
  );
}

/**
 * Cómo salieron los supuestos (`F6-07`, `derived-assumptions-1.0.0` y
 * `2.0.0` desde `F6-10`) y qué
 * ajustes llevaron el ejercicio base de reportado a ajustado (`F4-03`).
 *
 * Nada acá recalcula: el crecimiento inicial es el del primer período de la
 * corrida y la historia es la que el snapshot congeló.
 * `assumptions_derived_recomputed` y `normalization_recomputed` ya los
 * reconstruyeron al correr.
 */
export function DerivationSummary({ run }: { run: ValuationRun }) {
  const derivation = run.input.derivedAssumptions;
  const first = run.input.periods[0];
  const ledger = run.input.normalization.ledger;
  const explanation =
    derivation === undefined
      ? null
      : explainDerivation({
          derivation,
          normalization: run.input.normalization,
          costOfCapital: run.input.costOfCapital,
        });

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle as="h2">De dónde salen los supuestos</CardTitle>
        <CardDescription>
          {derivation === undefined
            ? "El ejercicio base se ajustó con un libro donde cada ajuste dice si se aplicó y por qué."
            : "Ningún supuesto de esta corrida lo escribió una persona: una regla versionada los derivó de lo guardado, y el ejercicio base se ajustó con un libro donde cada ajuste dice si se aplicó y por qué."}
        </CardDescription>
      </CardHeader>

      {derivation === undefined || first === undefined ? (
        <CardContent className="text-sm text-muted-foreground">
          El snapshot no congela una derivación: sus supuestos son los
          declarados en la tabla de supuestos.
        </CardContent>
      ) : (
        <CardContent className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-medium">La regla</h3>
              <EvidenceKindMark kind="derived_by_rule" />
            </div>
            {run.input.cycleNormalization === undefined ? null : (
              <p className="text-sm">
                En esta corrida de ciclo,{" "}
                <CodeValue>derived-cycle-1.0.0</CodeValue> reemplaza tres cosas
                de la regla de abajo: las ventas crecen a la tasa terminal desde
                el año 1, el margen converge al promedio de{" "}
                {run.input.cycleNormalization.history.length} ejercicios en{" "}
                {run.input.cycleNormalization.convergenceYears} años, y bear y
                bull llevan el margen al peor y al mejor del ciclo medido.
              </p>
            )}
            <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted-foreground">
              {explanation !== null ? (
                <RuleV2 run={run} explanation={explanation} />
              ) : (
                <>
                  <li>
                    Crecimiento de ventas de{" "}
                    <span className="numeric font-medium text-foreground">
                      {formatPercent(first.revenueGrowth, { scale: 2 })}
                    </span>
                    : el CAGR de los {derivation.revenueHistory.length}{" "}
                    ejercicios consecutivos de la tabla, sostenido{" "}
                    {DERIVED_HOLD_YEARS} años y convergente después a la libre
                    de riesgo, que es también el crecimiento terminal (
                    <span className="numeric font-medium text-foreground">
                      {formatPercent(run.input.terminal.growth, { scale: 2 })}
                    </span>
                    ).
                  </li>
                  <li>
                    Margen EBIT ajustado y sales-to-capital del ejercicio base,
                    iguales en los {DERIVED_EXPLICIT_YEARS} años.
                  </li>
                  <li>
                    Tasa impositiva aplicada que converge a la marginal, y WACC
                    que converge al terminal, en los años{" "}
                    {DERIVED_HOLD_YEARS + 1} a {DERIVED_EXPLICIT_YEARS}.
                  </li>
                  <li>
                    ROIC terminal igual al WACC terminal: el crecimiento a
                    perpetuidad no crea valor. Sin escenarios bear ni bull.
                  </li>
                </>
              )}
            </ul>
            <p className="text-xs text-muted-foreground">
              <CodeValue>{derivation.version}</CodeValue>
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-medium">Ventas que congeló</h3>
              <EvidenceKindMark kind="reported_fact" />
            </div>
            <Table containerLabel="Historia de ventas de la derivación, tabla desplazable">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Cierre del ejercicio</TableHead>
                  <TableHead scope="col" className="text-right">
                    Ventas ({run.currency})
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {derivation.revenueHistory.map((year, index) => (
                  <TableRow key={year.fiscalYearEnd}>
                    <TableHead scope="row" className="font-medium">
                      <time className="numeric" dateTime={year.fiscalYearEnd}>
                        {formatCalendarDate(year.fiscalYearEnd)}
                      </time>
                      {index === 0 ? (
                        <span className="ml-2 text-xs font-normal text-muted-foreground">
                          {run.input.basePeriod?.basis === "ttm"
                            ? "último 10-K"
                            : "año base"}
                        </span>
                      ) : null}
                    </TableHead>
                    <TableCell className="numeric text-right">
                      {formatAmount(year.value)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {explanation?.consensus == null ? null : (
              <ConsensusBlock
                consensus={explanation.consensus}
                currency={run.currency}
              />
            )}
          </div>
        </CardContent>
      )}

      <CardContent className="border-t px-0 pt-(--card-spacing)">
        <BasePeriodLegs
          basePeriod={run.input.basePeriod}
          currency={run.currency}
        />
        <div className="flex flex-col gap-1 px-(--card-spacing) pb-3">
          <h3 className="text-sm font-medium">
            Libro de ajustes del ejercicio base
          </h3>
          <p className="text-xs text-muted-foreground">
            De reportado a ajustado. Un ajuste no aplicado queda en el libro con
            su motivo; un monto que no se reportó no se cuenta como cero.{" "}
            <CodeValue>{run.input.normalization.version}</CodeValue>
          </p>
          <BaseYearBasis run={run} />
        </div>
        <Table containerLabel="Libro de ajustes del ejercicio base, tabla desplazable">
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Ajuste</TableHead>
              <TableHead scope="col">Sobre</TableHead>
              <TableHead scope="col">Estado</TableHead>
              <TableHead scope="col" className="text-right">
                Monto ({run.currency})
              </TableHead>
              <TableHead scope="col">Regla</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {ledger.map((entry, index) => (
              <TableRow key={`${entry.id}-${entry.target}-${index}`}>
                <TableHead scope="row" className="font-medium">
                  {adjustmentLabel(entry.id)}
                </TableHead>
                <TableCell>
                  {ADJUSTMENT_TARGET_LABELS[entry.target] ?? entry.target}
                </TableCell>
                <TableCell className="whitespace-normal">
                  {entry.status === "applied" ? (
                    "Aplicado"
                  ) : (
                    <span className="text-muted-foreground">
                      No aplicado:{" "}
                      {entry.reason === null
                        ? "sin motivo"
                        : notAppliedReasonLabel(entry.reason)}
                    </span>
                  )}
                </TableCell>
                <TableCell className="numeric text-right">
                  {entry.amount === null ? (
                    <span className="text-muted-foreground">No reportado</span>
                  ) : (
                    formatAmount(entry.amount)
                  )}
                </TableCell>
                <TableCell>
                  <CodeValue>{entry.rule}</CodeValue>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

/**
 * Lo que el ejercicio base no publicó y una regla resolvió (`F6-15`): el EBIT
 * desde el resultado antes de impuestos y la deuda con evidencia. Sin ninguno,
 * nada: la corrida leyó lo publicado.
 */
function BaseYearBasis({ run }: { run: ValuationRun }) {
  const derivation = run.input.capitalization.ebitDerivation;
  const { debt } = run.input.normalization;
  const evidence = run.input.normalization.facts.zeroDebtEvidence;
  const debtLine =
    debt.status === "resolved" && debt.recipe === "noncurrent_only"
      ? "Deuda: sólo la no corriente. La empresa no publica porción corriente, y se toma como cero."
      : debt.status === "resolved" &&
          debt.recipe === "noncurrent_plus_short_term"
        ? "Deuda: la no corriente más los préstamos de corto plazo, su única deuda corriente publicada. La suma coincide con el total de deuda que publica la empresa."
        : evidence === undefined
          ? null
          : debt.status === "zero_with_evidence"
            ? "Deuda: cero. En los cinco ejercicios no hay préstamos ni vencimientos de deuda publicados, y los intereses son nulos o caben en la banda más alta de la tabla de ratings."
            : debt.status === "resolved" &&
                debt.recipe === "finance_leases_only"
              ? "Deuda: sólo los arrendamientos financieros. En los cinco ejercicios no hay préstamos ni vencimientos de deuda publicados."
              : null;

  // La financiera cautiva (`F6-23`, ADR 0082): la deuda es la industrial.
  const captive = run.input.normalization.facts.captiveFinance;
  const financeDebt = captive === undefined ? null : financeDebtOf(captive);

  if (derivation === undefined && debtLine === null && captive === undefined) {
    return null;
  }

  return (
    <ul className="mt-1 flex list-disc flex-col gap-1 pl-5 text-xs text-muted-foreground">
      {derivation === undefined ? null : (
        <li>
          EBIT: la empresa no publica resultado operativo, así que es el
          resultado antes de impuestos más los intereses (
          {INTEREST_BASIS_LABELS[derivation.interest.basis] ??
            derivation.interest.basis}
          ). <CodeValue>{derivation.version}</CodeValue>
        </li>
      )}
      {debtLine === null || evidence === undefined ? null : (
        <li>
          {debtLine} <CodeValue>{evidence.version}</CodeValue>
        </li>
      )}
      {captive === undefined ? null : (
        <li>
          Deuda: sólo la industrial. La de {captive.financeArm}
          {financeDebt?.status === "resolved"
            ? ` (${formatCompactAmount(financeDebt.total)})`
            : ""}{" "}
          no se resta: su interés ya está en el EBIT y su caja cuenta como
          excedente. <CodeValue>{captive.version}</CodeValue>
        </li>
      )}
    </ul>
  );
}

/**
 * El consenso que `derived-assumptions-3.0.0` congeló (`F6-39`, ADR 0085):
 * los dos ejercicios con su rango y la captura que los fecha, o el motivo por
 * el que la corrida siguió con la historia.
 */
export function ConsensusBlock({
  consensus,
  currency,
  path = "base",
}: {
  consensus: ConsensusRevenue;
  currency: string;
  /** El camino que lo usa: en crecimiento no hay TTM ni bear y bull. */
  path?: "base" | "growth";
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-medium">Consenso de analistas</h3>
        {consensus.status === "used" ? (
          <EvidenceKindMark kind="reference_data" />
        ) : null}
        <InfoTip title="Cómo entra el consenso">
          <p>
            El promedio de ventas de los analistas para los dos ejercicios
            siguientes al último informe anual fija los años 1 y 2.{" "}
            {path === "growth"
              ? "El año 3 sostiene la tasa del 2, con techo de 30 %, y desde ahí converge al terminal."
              : "Con un año base TTM, el crecimiento sale del nivel del consenso al cierre de cada período, no de aplicar la tasa del ejercicio. El mínimo y el máximo son bear y bull."}
          </p>
          <p>
            Sin una captura de los 7 días previos al cierre, o si el consenso no
            empieza en el ejercicio siguiente al último informe, la corrida
            sigue con la historia y dice por qué.
          </p>
        </InfoTip>
      </div>
      {consensus.status === "not_used" ? (
        <p className="text-sm text-muted-foreground">
          No se usó: {CONSENSUS_REASON_COPY[consensus.reason]}.
        </p>
      ) : (
        <ConsensusTable consensus={consensus} currency={currency} />
      )}
    </div>
  );
}

function ConsensusTable({
  consensus,
  currency,
}: {
  consensus: Extract<ConsensusRevenue, { status: "used" }>;
  currency: string;
}) {
  const years = [consensus.fy1, consensus.fy2];
  // Una sola magnitud para promedio y rango: se comparan en la misma unidad.
  const magnitude = displayMagnitude(years.map((year) => year.revenueHigh));
  const amount = (value: string) =>
    formatInMagnitude(value, magnitude, { scale: 1 });
  const unit =
    magnitude.unit === null ? currency : `${magnitude.unit} de ${currency}`;

  return (
    <>
      <Table containerLabel="Consenso de ventas de los analistas, tabla desplazable">
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Ejercicio</TableHead>
            <TableHead scope="col" className="text-right">
              Promedio
            </TableHead>
            <TableHead scope="col" className="text-right">
              Mín – máx
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {years.map((year, index) => (
            <TableRow key={year.periodEnd}>
              <TableHead scope="row" className="font-medium">
                <time className="numeric" dateTime={year.periodEnd}>
                  {formatCalendarDate(year.periodEnd)}
                </time>
                <span className="block text-xs font-normal text-muted-foreground">
                  FY{index + 1}
                  {year.analystCount === null
                    ? null
                    : ` · ${year.analystCount} analistas`}
                </span>
              </TableHead>
              <TableCell className="numeric text-right">
                {amount(year.revenueAverage)}
              </TableCell>
              <TableCell className="numeric text-right text-muted-foreground">
                {amount(year.revenueLow)}–{amount(year.revenueHigh)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="text-xs text-muted-foreground">
        Ventas en {unit} · Alpha Vantage · capturado{" "}
        <time dateTime={consensus.capturedAt}>
          {formatUtcTimestamp(consensus.capturedAt)}
        </time>{" "}
        · <CodeValue>{consensus.rule}</CodeValue>
      </p>
    </>
  );
}
