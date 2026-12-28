import type { SourceRegistryEntry } from "@/modules/ingestion/domain/source-registry-entry";
import { BUSINESS_KINDS } from "@/modules/real-estate/domain/deal-kinds";
import { SETTING_FIELDS } from "@/modules/real-estate/domain/deal-setting-fields";
import {
  DEAL_PARAMETER_KEYS,
  DEAL_PARAMETER_SPECS,
  type DealParameterKey,
  type DealParameters,
} from "@/modules/real-estate/domain/deal-settings";
import {
  filterOpportunities,
  NO_FILTER,
  opportunityVerdict,
  OPPORTUNITY_READINGS,
  type OpportunityReading,
  type OpportunityReadingKind,
} from "@/modules/real-estate/domain/opportunity-ranking";
import type { ValuationResultReading } from "@/modules/valuation/application/read-valuation-result";
import {
  DRIVER_SCENARIO_VERSION,
  DRIVER_SENSITIVITY_VERSION,
  driverRange,
  driverSensitivity,
  refusedChanges,
  runDriverValues,
  simulableInput,
  simulateDrivers,
  VALUATION_DRIVERS,
  type DriverChanges,
  type DriverScenarioResult,
  type ValuationDriver,
} from "@/modules/valuation/domain/driver-scenario";

import {
  VALUATION_MARKET_SOURCES,
  VALUATION_RUN_SOURCES,
} from "../domain/mcp-tool-catalog";
import {
  EngineError,
  type SimulationModel,
  type SimulationScenario,
} from "../domain/engine-inputs";
import { gate } from "../domain/owner-assistant-rights";
import { companyRef, propertyRef } from "../domain/record-ref";
import { PROPERTY_SOURCES, type PropertiesModel } from "./properties-dataset";

/**
 * `simulate` y la vista `drivers` (`F14-04`, ADR 0091 sección 3): el motor de
 * la página con otros supuestos, sin escribir nada. Cada respuesta dice que es
 * una simulación y contra qué se compara: lo guardado, que sin cambios sale
 * idéntico.
 */
const SIMULATION_NOTICE =
  "Simulación: no es una corrida ni una configuración guardada, y no se guardó nada.";

/** El campo de entrada de cada driver. */
const DRIVER_FIELDS = {
  revenue_growth: "revenueGrowthPct",
  ebit_margin: "ebitMarginPct",
  terminal_return_on_capital: "terminalReturnOnCapitalPct",
  discount_rate: "discountRatePct",
} as const satisfies Record<ValuationDriver, keyof SimulationScenario>;

const PROPERTY_FIELDS = ["parameters", "off"] as const;
const CONTRIBUTION_FIELDS = ["contribution"] as const;
const FIELDS_OF: Record<
  SimulationModel,
  readonly (keyof SimulationScenario)[]
> = {
  valuation: Object.values(DRIVER_FIELDS),
  property: PROPERTY_FIELDS,
  contribution: CONTRIBUTION_FIELDS,
};
/** Cuántas casas que entran o salen se nombran por lectura. */
const LISTED_CHANGES = 20;

/** Un número del asistente como decimal canónico, con ocho decimales a lo sumo. */
export function decimalText(value: number): string {
  const text = value
    .toFixed(10)
    .replace(/(\.\d*?)0+$/u, "$1")
    .replace(/\.$/u, "");
  return text === "-0" ? "0" : text;
}

const asPercent = (fraction: string | null | undefined, decimals = 2) =>
  fraction === null || fraction === undefined
    ? null
    : (Number(fraction) * 100).toFixed(decimals);

const asMoney = (value: string | null | undefined, decimals = 2) =>
  value === null || value === undefined
    ? null
    : Number(value).toFixed(decimals);

export function wrongFields(
  scenarios: readonly SimulationScenario[],
  model: SimulationModel,
): void {
  const fields = Object.entries(FIELDS_OF).flatMap(([other, own]) =>
    other === model ? [] : own,
  );
  const used = fields.filter((field) =>
    scenarios.some((scenario) => scenario[field] !== undefined),
  );
  if (used.length > 0)
    throw new EngineError({
      code: "wrong_model_fields",
      message: `${used.join(", ")} no se simulan con model ${model}.`,
      valid: FIELDS_OF[model],
      fix: "Usá los campos del modelo pedido; get_guide simulate:<model> los lista.",
    });
}

// ── Valuación ───────────────────────────────────────────────────────────────

type RunReading = Extract<ValuationResultReading, { state: "run" }>;

/** La corrida simulable o el rechazo que lo explica. */
function simulableRun(reading: ValuationResultReading) {
  if (reading.state === "not_requested")
    throw new EngineError({
      code: "not_found",
      message: `El portal no tiene una valuación de ${reading.ticker}.`,
      fix: "No hay dato: decilo así. search con kinds company lista las valuadas.",
    });
  if (reading.state !== "run")
    throw new EngineError({
      code: "model_not_simulable",
      message:
        reading.state === "financial_run"
          ? `${reading.ticker} se valúa con excess_return, que el simulador no recalcula.`
          : `${reading.ticker} no tiene una corrida FCFF registrada.`,
      valid: [
        "fcff_base",
        "normalized_fcff",
        "fcff_three_stage",
        "revenue_margin_survival",
      ],
      fix: "Decí que ese modelo no se simula; get_record muestra lo guardado.",
    });
  const input = simulableInput(reading.run);
  if (typeof input === "string")
    throw new EngineError({
      code: "model_not_simulable",
      message:
        input === "run_rejected"
          ? `La última corrida de ${reading.ticker} fue rechazada: no tiene valor que mover.`
          : `El motor de hoy no reproduce el valor guardado de ${reading.ticker}; simularla daría otra base.`,
      fix: "Decí que no se puede simular y por qué; get_record trae failure o las versiones.",
    });
  return { reading, input };
}

function changesOf(scenario: SimulationScenario): DriverChanges {
  return Object.fromEntries(
    VALUATION_DRIVERS.flatMap((driver) => {
      const value = scenario[DRIVER_FIELDS[driver]];
      return value === undefined ? [] : [[driver, decimalText(value / 100)]];
    }),
  );
}

function rangesOf(input: RunReading["run"]["input"]) {
  return Object.fromEntries(
    VALUATION_DRIVERS.map((driver) => {
      const { lower, upper } = driverRange(driver, input);
      return [
        DRIVER_FIELDS[driver],
        { from: asPercent(lower, 3), to: asPercent(upper, 3) },
      ];
    }),
  );
}

export function simulateValuation(
  reading: ValuationResultReading,
  scenarios: readonly SimulationScenario[],
  registry: readonly SourceRegistryEntry[],
) {
  wrongFields(scenarios, "valuation");
  const { reading: run, input } = simulableRun(reading);
  const empty = scenarios.findIndex((scenario) =>
    VALUATION_DRIVERS.every(
      (driver) => scenario[DRIVER_FIELDS[driver]] === undefined,
    ),
  );
  if (empty >= 0)
    throw new EngineError({
      code: "empty_scenario",
      message: `El escenario ${empty + 1} no mueve ningún supuesto.`,
      valid: Object.values(DRIVER_FIELDS),
      fix: "Cada escenario mueve al menos un driver; lo guardado ya viene en run.",
    });
  const changes = scenarios.map(changesOf);
  const refused = changes.flatMap((change, index) =>
    refusedChanges(input, change).map((refusal) => ({ index, refusal })),
  );
  if (refused.length > 0) {
    const { index, refusal } = refused[0]!;
    throw new EngineError({
      code:
        refusal.kind === "out_of_range"
          ? "out_of_range"
          : "driver_not_applicable",
      message:
        refusal.kind === "out_of_range"
          ? `Escenario ${index + 1}: ${DRIVER_FIELDS[refusal.driver]} ${asPercent(refusal.value, 3)} está fuera de ${asPercent(refusal.lower, 3)}–${asPercent(refusal.upper, 3)} %.`
          : `Escenario ${index + 1}: esta corrida no tiene la forma de crecimiento derivada, así que revenueGrowthPct no se aplica.`,
      valid:
        refusal.kind === "out_of_range"
          ? [`${asPercent(refusal.lower, 3)}–${asPercent(refusal.upper, 3)}`]
          : VALUATION_DRIVERS.filter(
              (driver) => driver !== "revenue_growth",
            ).map((driver) => DRIVER_FIELDS[driver]),
      fix: "Los valores van en por ciento (25 es 25 %) y dentro del rango de get_record view drivers.",
    });
  }

  const results = changes.map((change) => simulateDrivers(input, change));
  const stored = run.run.result!.valuePerShare;
  const { comparison } = run.market;
  const runValues = runDriverValues(input);

  const valuation = gate([...VALUATION_RUN_SOURCES], registry, () => ({
    run: {
      status: run.run.status,
      method: run.run.method,
      asOf: run.run.asOf,
      currency: run.run.currency,
      valuePerShare: asMoney(stored),
      ...Object.fromEntries(
        VALUATION_DRIVERS.map((driver) => [
          DRIVER_FIELDS[driver],
          asPercent(runValues[driver], 3),
        ]),
      ),
    },
    ranges: rangesOf(input),
    scenarios: scenarios.map((scenario, index) =>
      scenarioOutcome(scenario, index, results[index]!, stored),
    ),
  }));
  const market = gate([...VALUATION_MARKET_SOURCES], registry, () =>
    comparison.status === "compared"
      ? {
          close: asMoney(comparison.price.close),
          closeDate: comparison.price.marketDate,
          runPriceToValue: asMoney(comparison.priceToValue, 3),
          scenarioPriceToValue: results.map((result) =>
            result.status === "computed" && Number(result.valuePerShare) > 0
              ? (
                  (Number(comparison.priceToValue) * Number(stored)) /
                  Number(result.valuePerShare)
                ).toFixed(3)
              : null,
          ),
        }
      : { reason: comparison.reason },
  );

  return {
    simulation: {
      version: DRIVER_SCENARIO_VERSION,
      notice: SIMULATION_NOTICE,
      stored: false,
    },
    ref: companyRef(run.ticker),
    valuation,
    market,
  };
}

function scenarioOutcome(
  scenario: SimulationScenario,
  index: number,
  result: DriverScenarioResult,
  stored: string,
) {
  const moved = Object.fromEntries(
    VALUATION_DRIVERS.flatMap((driver) => {
      const value = scenario[DRIVER_FIELDS[driver]];
      return value === undefined ? [] : [[DRIVER_FIELDS[driver], value]];
    }),
  );
  const base = { label: scenario.label ?? `escenario ${index + 1}`, ...moved };
  if (result.status === "rejected")
    return {
      ...base,
      status: "rejected",
      reason: result.code,
      message: result.message,
    };
  return {
    ...base,
    status: "computed",
    valuePerShare: asMoney(result.valuePerShare),
    changeVsRunPct:
      Number(stored) === 0
        ? null
        : ((Number(result.valuePerShare) / Number(stored) - 1) * 100).toFixed(
            2,
          ),
    terminalValueSharePct: asPercent(result.terminalValueShare),
  };
}

/** `get_record company:<ticker>` con view `drivers`. */
export function companyDrivers(
  reading: ValuationResultReading,
  registry: readonly SourceRegistryEntry[],
) {
  const { reading: run, input } = simulableRun(reading);
  return {
    ref: companyRef(run.ticker),
    view: "drivers",
    simulation: {
      version: DRIVER_SENSITIVITY_VERSION,
      notice: SIMULATION_NOTICE,
      stored: false,
    },
    drivers: gate([...VALUATION_RUN_SOURCES], registry, () => ({
      currency: run.run.currency,
      valuePerShare: asMoney(run.run.result!.valuePerShare),
      readings: driverSensitivity(input)
        .map((item) => {
          const point = (side: typeof item.up) =>
            side.status === "computed"
              ? asMoney(side.valuePerShare)
              : `unavailable:${side.reason}`;
          const down =
            item.down.status === "computed"
              ? Number(item.down.valuePerShare)
              : null;
          const up =
            item.up.status === "computed"
              ? Number(item.up.valuePerShare)
              : null;
          return {
            driver: DRIVER_FIELDS[item.driver],
            runPct: asPercent(item.runValue, 3),
            stepPct: asPercent(item.step, 2),
            valueAtDown: point(item.down),
            valueAtUp: point(item.up),
            ...driverRange(item.driver, input),
            swing: down === null || up === null ? null : Math.abs(up - down),
          };
        })
        .map(({ lower, upper, swing, ...item }) => ({
          ...item,
          rangePct: { from: asPercent(lower, 3), to: asPercent(upper, 3) },
          swingPerShare: swing === null ? null : swing.toFixed(2),
        })),
      howToRead:
        "Cada driver se mueve solo, un paso abajo y arriba de lo que supuso la corrida; swingPerShare es la distancia entre los dos valores. Para combinar supuestos, simulate.",
    })),
  };
}

// ── Inmuebles ───────────────────────────────────────────────────────────────

const toStored = (key: DealParameterKey, value: number) =>
  SETTING_FIELDS[key].unit === "percent" ? value / 100 : value;
const toShown = (key: DealParameterKey, value: number) =>
  SETTING_FIELDS[key].unit === "percent"
    ? Number((value * 100).toFixed(6))
    : value;

function parametersOf(
  current: DealParameters,
  scenario: SimulationScenario,
  index: number,
): DealParameters {
  const values: Partial<Record<DealParameterKey, number>> = {};
  for (const key of DEAL_PARAMETER_KEYS) {
    const shown = scenario.parameters?.[key];
    if (shown === undefined) continue;
    const stored = toStored(key, shown);
    const { min, max } = DEAL_PARAMETER_SPECS[key];
    if (stored < min || stored > max)
      throw new EngineError({
        code: "out_of_range",
        message: `Escenario ${index + 1}: ${key} ${shown} está fuera de ${toShown(key, min)}–${toShown(key, max)}.`,
        valid: [`${toShown(key, min)}–${toShown(key, max)}`],
        fix: "Los por cientos van en % (10 es 10 %); get_guide property:parameters trae cada rango.",
      });
    values[key] = stored;
  }
  return {
    ...current,
    ...values,
    businesses:
      scenario.off === undefined
        ? current.businesses
        : BUSINESS_KINDS.filter((kind) => !scenario.off!.includes(kind)),
  };
}

type Verdicts = ReadonlyMap<string, string>;

/** Las casas que pasan o casi pasan en una lectura, con su veredicto. */
function closingIn(
  opportunities: OpportunityReading,
  reading: OpportunityReadingKind,
): {
  readonly counts: { passes: number; almost: number };
  readonly verdicts: Verdicts;
} {
  const filtered = filterOpportunities(opportunities, {
    ...NO_FILTER,
    reading,
  });
  const verdicts = new Map<string, string>();
  for (const item of filtered.ranked) {
    const verdict = opportunityVerdict(item);
    if (verdict === "passes" || verdict === "almost")
      verdicts.set(item.key, verdict);
  }
  const { passes, almost } = filtered.summary.verdicts;
  return { counts: { passes, almost }, verdicts };
}

function moves(before: Verdicts, after: Verdicts) {
  const entered = [...after]
    .filter(([key]) => !before.has(key))
    .map(([key, verdict]) => ({ ref: propertyRef(key), verdict }));
  const left = [...before]
    .filter(([key]) => !after.has(key))
    .map(([key, verdict]) => ({
      ref: propertyRef(key),
      verdictBefore: verdict,
    }));
  const changed = [...after]
    .filter(([key, verdict]) => before.has(key) && before.get(key) !== verdict)
    .map(([key, verdict]) => ({
      ref: propertyRef(key),
      from: before.get(key)!,
      to: verdict,
    }));
  return {
    enteredCount: entered.length,
    leftCount: left.length,
    changedCount: changed.length,
    entered: entered.slice(0, LISTED_CHANGES),
    left: left.slice(0, LISTED_CHANGES),
    changed: changed.slice(0, LISTED_CHANGES),
  };
}

export function simulateProperties(
  reading: PropertiesModel,
  scenarios: readonly SimulationScenario[],
  registry: readonly SourceRegistryEntry[],
) {
  wrongFields(scenarios, "property");
  const empty = scenarios.findIndex(
    (scenario) =>
      scenario.off === undefined &&
      Object.values(scenario.parameters ?? {}).every(
        (value) => value === undefined,
      ),
  );
  if (empty >= 0)
    throw new EngineError({
      code: "empty_scenario",
      message: `El escenario ${empty + 1} no cambia ningún número.`,
      valid: [...PROPERTY_FIELDS],
      fix: "Cada escenario cambia al menos un número de parameters u off; lo de hoy ya viene en current.",
    });
  const parameters = scenarios.map((scenario, index) =>
    parametersOf(reading.parameters, scenario, index),
  );

  return {
    simulation: {
      version: DRIVER_SCENARIO_VERSION,
      notice: SIMULATION_NOTICE,
      stored: false,
    },
    asOf: reading.now,
    properties: gate([...PROPERTY_SOURCES], registry, () => {
      const now = Object.fromEntries(
        OPPORTUNITY_READINGS.map((kind) => [
          kind,
          closingIn(reading.opportunities, kind),
        ]),
      ) as Record<OpportunityReadingKind, ReturnType<typeof closingIn>>;
      return {
        current: Object.fromEntries(
          OPPORTUNITY_READINGS.map((kind) => [kind, now[kind].counts]),
        ),
        scenarios: scenarios.map((scenario, index) => {
          const simulated = reading.opportunitiesWith(parameters[index]!);
          return {
            label: scenario.label ?? `escenario ${index + 1}`,
            changes: DEAL_PARAMETER_KEYS.flatMap((key) =>
              scenario.parameters?.[key] === undefined
                ? []
                : [
                    {
                      key,
                      from: toShown(key, reading.parameters[key]),
                      to: scenario.parameters[key],
                      unit: SETTING_FIELDS[key].unit,
                    },
                  ],
            ),
            ...(scenario.off === undefined ? {} : { off: scenario.off }),
            ...Object.fromEntries(
              OPPORTUNITY_READINGS.map((kind) => {
                const after = closingIn(simulated, kind);
                return [
                  kind,
                  {
                    ...after.counts,
                    ...moves(now[kind].verdicts, after.verdicts),
                  },
                ];
              }),
            ),
          };
        }),
        howToRead:
          "business y rent son las listas Negocios y Renta de /inmuebles: passes y almost cuentan como el preview de Configuración; entered y left nombran las casas que pasan o casi pasan con el escenario y no hoy, y al revés.",
      };
    }),
  };
}

/**
 * Qué le pasa a las listas Negocios y Renta con otros números: hoy y después,
 * con las casas que entran, salen o cambian. Lo usan `simulate` y la vista
 * previa de `prepare_change` (`F14-06`), con la misma cuenta.
 */
export function propertyListEffect(
  reading: PropertiesModel,
  parameters: DealParameters,
) {
  const simulated = reading.opportunitiesWith(parameters);
  return Object.fromEntries(
    OPPORTUNITY_READINGS.map((kind) => {
      const before = closingIn(reading.opportunities, kind);
      const after = closingIn(simulated, kind);
      return [
        kind,
        {
          before: before.counts,
          after: after.counts,
          ...moves(before.verdicts, after.verdicts),
        },
      ];
    }),
  ) as Record<
    OpportunityReadingKind,
    {
      readonly before: { passes: number; almost: number };
      readonly after: { passes: number; almost: number };
    } & ReturnType<typeof moves>
  >;
}

export { toShown as shownParameter, toStored as storedParameter };
