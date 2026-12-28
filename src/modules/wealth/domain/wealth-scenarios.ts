/**
 * Qué pasa si (`wealth-scenarios-1.0.0`, `F16-11`, ADR 0093): la cartera guardada
 * con otros supuestos, en dólares MEP. No es un pronóstico ni dice qué tan probable
 * es cada escenario, y no se guarda.
 *
 * - Un bono en dólares se vuelve a descontar pago por pago: valor de hoy ×
 *   P(TIR + suba) ÷ P(TIR). La suba es la suma de lo que se declara, una vez cada
 *   cosa: tasa de Estados Unidos más el spread que le toca (riesgo país si es
 *   público, el de las ON si es privado, y el del petróleo encima si el emisor
 *   vive de él). El spread se mide sobre esa tasa: por eso se suman.
 * - Lo que está en pesos pierde lo que sube el dólar. El CER recupera la parte de la
 *   devaluación que se declara que pasa a precios; el dólar linked, toda.
 * - Las acciones son una caída declarada, en dólares: nunca una beta.
 * - Un default paga el recupero sobre lo que el emisor debe, no sobre el precio.
 *
 * Trabaja en `number`: es una estimación. Sin cambios, cada factor es exactamente 1.
 * No importa nada: la página la recalcula en el navegador.
 */
export const WEALTH_SCENARIOS_VERSION = "wealth-scenarios-1.0.0";

const LOWEST_YIELD = -0.9;

export type StillReason =
  /** Paga en dólares y su ficha no alcanza para una TIR. */
  "no_yield" | "unclassified";

export type Reaction =
  | { readonly kind: "dollars" }
  | { readonly kind: "pesos" }
  | { readonly kind: "cer" }
  | { readonly kind: "usd_linked" }
  | { readonly kind: "world_equity" }
  | { readonly kind: "local_equity" }
  | {
      readonly kind: "dollar_bond";
      readonly spread: "sovereign" | "corporate";
      readonly oil: boolean;
      /** TIR del precio de hoy, en porcentaje. */
      readonly tir: number;
      readonly flows: readonly {
        readonly years: number;
        readonly amount: number;
      }[];
    }
  | { readonly kind: "still"; readonly reason: StillReason };

export type ScenarioAsset = {
  readonly key: string;
  readonly symbol: string;
  readonly name: string;
  readonly valueUsd: number;
  readonly reaction: Reaction;
  /** Sólo de renta fija: quién debe. */
  readonly debtor: string | null;
  /** Capital más corridos, en dólares; `null` si no se puede calcular. */
  readonly claimUsd: number | null;
  /** Un fondo: se mueve con su moneda y nada más. */
  readonly currencyOnly: boolean;
};

export type ScenarioBook = {
  readonly totalUsd: number;
  readonly assets: readonly ScenarioAsset[];
  /** De mayor a menor tenencia. */
  readonly debtors: readonly {
    readonly name: string;
    readonly valueUsd: number;
    readonly public: boolean;
  }[];
};

/** Puntos y porcentajes, como se escriben: `5` son cinco puntos. */
export type ScenarioNumbers = {
  readonly usRates: number;
  readonly countryRisk: number;
  readonly noteSpread: number;
  readonly oilSpread: number;
  readonly dollarRise: number;
  readonly inflationPass: number;
  readonly worldEquity: number;
  readonly localEquity: number;
  readonly recovery: number;
};
export type ScenarioField = keyof ScenarioNumbers;
export type Shocks = ScenarioNumbers & { readonly defaulted: string | null };

export const SCENARIO_BOUNDS: Readonly<
  Record<ScenarioField, readonly [min: number, max: number]>
> = {
  usRates: [-5, 10],
  countryRisk: [-20, 50],
  noteSpread: [-10, 50],
  oilSpread: [-10, 50],
  dollarRise: [-50, 500],
  inflationPass: [0, 100],
  worldEquity: [-95, 200],
  localEquity: [-95, 200],
  recovery: [0, 100],
};

export const inBounds = (field: ScenarioField, value: number) =>
  Number.isFinite(value) &&
  value >= SCENARIO_BOUNDS[field][0] &&
  value <= SCENARIO_BOUNDS[field][1];

/** `inflationPass` y `recovery` no mueven nada solos: dicen cómo pega otro. */
const CALM: Shocks = {
  usRates: 0,
  countryRisk: 0,
  noteSpread: 0,
  oilSpread: 0,
  dollarRise: 0,
  inflationPass: 50,
  worldEquity: 0,
  localEquity: 0,
  recovery: 35,
  defaulted: null,
};

export const SCENARIO_KEYS = [
  "us_rates",
  "country_risk",
  "dollar",
  "equity",
  "oil",
  "default",
] as const;
export type ScenarioKey = (typeof SCENARIO_KEYS)[number];

/**
 * Los seis de entrada (`scenario-presets-1.0.0`). Son supuestos redondos para
 * probar la cartera, no una medición: cada uno se edita y se combina.
 */
export const SCENARIO_PRESETS_VERSION = "scenario-presets-1.0.0";
export function scenarioPresets(
  book: ScenarioBook,
): Readonly<Record<ScenarioKey, Shocks>> {
  const largest =
    book.debtors.find((debtor) => !debtor.public) ?? book.debtors[0];
  return {
    us_rates: { ...CALM, usRates: 1 },
    country_risk: { ...CALM, countryRisk: 5, noteSpread: 2 },
    dollar: { ...CALM, dollarRise: 30 },
    equity: { ...CALM, worldEquity: -30, localEquity: -30 },
    oil: { ...CALM, oilSpread: 3 },
    default: { ...CALM, defaulted: largest?.name ?? null },
  };
}

export type ScenarioLine = {
  readonly key: string;
  readonly symbol: string;
  readonly name: string;
  readonly beforeUsd: number;
  readonly afterUsd: number;
  readonly changePercent: number;
  /** TIR antes y después, sólo si se volvió a descontar. */
  readonly yields: { readonly from: number; readonly to: number } | null;
  /** `on_price`: sin saber cuánto debe, el recupero va sobre el valor de hoy. */
  readonly defaulted: "on_claim" | "on_price" | null;
};

export type ScenarioResult = {
  readonly beforeUsd: number;
  readonly afterUsd: number;
  readonly changeUsd: number;
  readonly changePercent: number;
  /** De lo que más pierde a lo que más gana; sólo lo que se movió. */
  readonly lines: readonly ScenarioLine[];
};

const presentValue = (
  flows: readonly { readonly years: number; readonly amount: number }[],
  rate: number,
) =>
  flows.reduce(
    (total, flow) => total + flow.amount / (1 + rate) ** flow.years,
    0,
  );

/** Cuántos puntos sube la TIR de ese bono: cada cosa una sola vez. */
export function yieldShift(
  bond: Extract<Reaction, { kind: "dollar_bond" }>,
  shocks: Shocks,
): number {
  return (
    shocks.usRates +
    (bond.spread === "sovereign" ? shocks.countryRisk : shocks.noteSpread) +
    (bond.oil ? shocks.oilSpread : 0)
  );
}

function reprice(
  reaction: Reaction,
  shocks: Shocks,
): { readonly factor: number; readonly yields: ScenarioLine["yields"] } {
  const plain = (factor: number) => ({ factor, yields: null });
  const dollar = 1 + shocks.dollarRise / 100;
  switch (reaction.kind) {
    case "dollars":
    case "usd_linked":
    case "still":
      return plain(1);
    case "pesos":
      return plain(1 / dollar);
    case "cer":
      return plain(
        (1 + (shocks.dollarRise / 100) * (shocks.inflationPass / 100)) / dollar,
      );
    case "world_equity":
      return plain(1 + shocks.worldEquity / 100);
    case "local_equity":
      return plain(1 + shocks.localEquity / 100);
    case "dollar_bond": {
      const shift = yieldShift(reaction, shocks);
      if (shift === 0) return plain(1);
      const from = reaction.tir / 100;
      const to = Math.max(LOWEST_YIELD, from + shift / 100);
      return {
        factor:
          presentValue(reaction.flows, to) / presentValue(reaction.flows, from),
        yields: { from: reaction.tir, to: to * 100 },
      };
    }
  }
}

export function runScenario(
  book: ScenarioBook,
  shocks: Shocks,
): ScenarioResult {
  const lines = book.assets.flatMap((asset): ScenarioLine[] => {
    const inDefault =
      shocks.defaulted !== null && asset.debtor === shocks.defaulted;
    const { factor, yields } = inDefault
      ? { factor: 1, yields: null }
      : reprice(asset.reaction, shocks);
    const afterUsd = inDefault
      ? ((asset.claimUsd ?? asset.valueUsd) * shocks.recovery) / 100
      : asset.valueUsd * factor;
    if (afterUsd === asset.valueUsd) return [];
    return [
      {
        key: asset.key,
        symbol: asset.symbol,
        name: asset.name,
        beforeUsd: asset.valueUsd,
        afterUsd,
        changePercent:
          asset.valueUsd === 0 ? 0 : (afterUsd / asset.valueUsd - 1) * 100,
        yields,
        defaulted: !inDefault
          ? null
          : asset.claimUsd === null
            ? "on_price"
            : "on_claim",
      },
    ];
  });
  lines.sort(
    (a, b) =>
      a.afterUsd - a.beforeUsd - (b.afterUsd - b.beforeUsd) ||
      a.symbol.localeCompare(b.symbol),
  );
  const changeUsd = lines.reduce(
    (total, line) => total + line.afterUsd - line.beforeUsd,
    0,
  );
  return {
    beforeUsd: book.totalUsd,
    afterUsd: book.totalUsd + changeUsd,
    changeUsd,
    changePercent: book.totalUsd > 0 ? (changeUsd / book.totalUsd) * 100 : 0,
    lines,
  };
}
