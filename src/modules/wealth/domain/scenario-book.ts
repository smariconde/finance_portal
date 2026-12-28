import { calendarDaysBetween } from "@/modules/temporal/domain/calendar-date";

import { bondSchedule } from "./bond-schedule";
import { bondYield } from "./bond-yield";
import { declaredIssuerOf } from "./declared-issuers";
import { familyOf } from "./fixed-income-catalog";
import type { IolInstrumentSheet } from "./iol-instrument-sheet";
import { isFixedIncome } from "./wealth-instrument";
import type { Holding, WealthPortfolio } from "./wealth-portfolio";
import type { Reaction, ScenarioAsset, ScenarioBook } from "./wealth-scenarios";

/**
 * La cartera guardada, lista para `wealth-scenarios-1.0.0`: a qué reacciona cada
 * tenencia. La TIR sale del precio al que IOL la valúa, en dólares MEP, así que el
 * escenario parte del valor guardado y no de otra cotización.
 */
const OIL_SECTOR = "Petróleo y gas";

/**
 * Producen petróleo o le dan servicio (`oil-issuers-1.0.0`, por CUIT). IOL rotula
 * «Energía» a varios, igual que a una distribuidora eléctrica: con su etiqueta sola,
 * el petróleo no tocaría a los más grandes.
 */
export const OIL_ISSUERS_VERSION = "oil-issuers-1.0.0";
const OIL_ISSUERS: ReadonlySet<string> = new Set([
  "30546689979", // YPF
  "33515950899", // Vista
  "30592665472", // Tecpetrol
  "30526552659", // Pampa Energía
  "30678224010", // Pluspetrol
  "30654424698", // Pecom
  "30695542476", // Pan American Energy
  "30629827060", // Capex
  "30506733932", // CGC
]);

/**
 * TIR creíble, en porcentaje. Afuera está lo que vence en días, donde un centavo de
 * precio es una tasa enorme, o una ficha que no va con el precio: moverla unos puntos
 * daría un cambio inventado.
 */
const YIELD_RANGE = [-5, 100] as const;

type Reading = Pick<ScenarioAsset, "reaction" | "claimUsd">;
const still = (reason: "no_yield" | "unclassified"): Reading => ({
  reaction: { kind: "still", reason },
  claimUsd: null,
});
const moves = (kind: Exclude<Reaction["kind"], "dollar_bond" | "still">) => ({
  reaction: { kind },
  claimUsd: null,
});

function byExposure(holding: Holding): Reading {
  switch (holding.exposure) {
    case "usd":
      return isFixedIncome(holding.assetClass)
        ? still("no_yield")
        : moves("dollars");
    case "ars":
      return moves("pesos");
    case "ars_cer":
      return moves("cer");
    case "ars_usd_linked":
      return moves("usd_linked");
    case null:
      return still("unclassified");
  }
}

function dollarBond(
  holding: Holding,
  sheet: IolInstrumentSheet,
  settlesOn: string,
  oil: boolean,
): Reading {
  const quantity = Number(holding.quantity);
  const schedule = bondSchedule(sheet, settlesOn);
  if (!schedule.ok || !(quantity > 0)) return still("no_yield");
  const reading = bondYield({
    schedule,
    settlesOn,
    price: (Number(holding.valueUsd) / quantity) * 100,
  });
  if (!reading.ok) return still("no_yield");
  const tir = Number(reading.value.tir);
  // Lo que debe no depende del precio: vale también para un bono castigado.
  const claimUsd = (quantity * Number(reading.value.technicalValue)) / 100;
  if (tir < YIELD_RANGE[0] || tir > YIELD_RANGE[1]) {
    return { ...still("no_yield"), claimUsd };
  }
  return {
    reaction: {
      kind: "dollar_bond",
      spread:
        holding.assetClass === "corporate_bond" ? "corporate" : "sovereign",
      oil,
      tir,
      flows: schedule.flows.map((flow) => ({
        years: calendarDaysBetween(settlesOn, flow.on) / 365,
        amount: flow.interest + flow.amortization,
      })),
    },
    claimUsd,
  };
}

function readingOf(
  holding: Holding,
  sheet: IolInstrumentSheet | null,
  settlesOn: string,
): Reading {
  switch (holding.assetClass) {
    case "cedear":
    case "cedear_etf":
      return moves("world_equity");
    case "stock":
      return moves("local_equity");
    case "corporate_bond":
    case "government_bond":
    case "bill": {
      const family = sheet === null ? null : familyOf(sheet);
      if (sheet === null || family === null) return byExposure(holding);
      if (family === "cer" || family === "usd_linked") return moves(family);
      if (family === "fixed_ars" || family === "tamar") return moves("pesos");
      const issuer = declaredIssuerOf(holding.issuer);
      return dollarBond(
        holding,
        sheet,
        settlesOn,
        holding.assetClass === "corporate_bond" &&
          (holding.sector === OIL_SECTOR ||
            (issuer !== null && OIL_ISSUERS.has(issuer.cuit))),
      );
    }
    default:
      return byExposure(holding);
  }
}

/** `null` sin un dólar MEP o sin nada: no hay total contra el cual comparar. */
export function scenarioBook(input: {
  readonly portfolio: WealthPortfolio;
  readonly sheets: ReadonlyMap<string, IolInstrumentSheet | null>;
  readonly settlesOn: string;
}): ScenarioBook | null {
  const { portfolio, sheets, settlesOn } = input;
  const { rate, totalUsd, cash } = portfolio;
  if (rate === null || totalUsd === null || !(Number(totalUsd) > 0))
    return null;

  const asset = (
    symbol: string,
    name: string,
    valueUsd: number,
    kind: "dollars" | "pesos",
  ): ScenarioAsset => ({
    key: `cash:${kind}`,
    symbol,
    name,
    valueUsd,
    debtor: null,
    currencyOnly: false,
    ...moves(kind),
  });
  const debtors = new Map<string, { valueUsd: number; public: boolean }>();
  const assets = portfolio.holdings.map((holding): ScenarioAsset => {
    const valueUsd = Number(holding.valueUsd);
    const debtor =
      isFixedIncome(holding.assetClass) && holding.issuer !== null
        ? (declaredIssuerOf(holding.issuer)?.name ?? holding.issuer)
        : null;
    if (debtor !== null) {
      debtors.set(debtor, {
        valueUsd: (debtors.get(debtor)?.valueUsd ?? 0) + valueUsd,
        public: holding.assetClass !== "corporate_bond",
      });
    }
    return {
      key: `${holding.assetClass}:${holding.symbol}`,
      symbol: holding.symbol,
      name: holding.name,
      valueUsd,
      debtor,
      currencyOnly: holding.assetClass === "fund",
      ...readingOf(holding, sheets.get(holding.symbol) ?? null, settlesOn),
    };
  });
  return {
    totalUsd: Number(totalUsd),
    assets: [
      ...assets,
      asset(
        "Pesos",
        "Sin invertir",
        Number(cash.ars) / Number(rate.value),
        "pesos",
      ),
      asset("Dólares", "Sin invertir", Number(cash.usd), "dollars"),
    ].filter(({ valueUsd }) => valueUsd !== 0),
    debtors: [...debtors]
      .map(([name, row]) => ({ name, ...row }))
      .sort((a, b) => b.valueUsd - a.valueUsd || a.name.localeCompare(b.name)),
  };
}
