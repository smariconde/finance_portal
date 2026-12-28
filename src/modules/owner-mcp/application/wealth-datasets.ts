import type {
  Contribution,
  ContributionRoute,
  PlanBlock,
  PlanStatus,
  RouteBlock,
} from "@/modules/wealth/domain/contribution-router";
import {
  competes,
  FIXED_INCOME_FAMILIES,
  type FixedIncomeCatalog,
} from "@/modules/wealth/domain/fixed-income-catalog";
import type { FixedIncomeFlows } from "@/modules/wealth/domain/fixed-income-flows";
import type { IdleCash } from "@/modules/wealth/domain/idle-cash";
import type { IolConnectionStatus } from "@/modules/wealth/domain/iol-connection-status";
import { ASSET_CLASSES } from "@/modules/wealth/domain/wealth-instrument";
import type { WealthPolicy } from "@/modules/wealth/domain/wealth-policy";
import type { WealthPortfolio } from "@/modules/wealth/domain/wealth-portfolio";
import type {
  ReturnCurrency,
  WealthReturnsResult,
} from "@/modules/wealth/domain/wealth-returns";

import {
  datasetField,
  decimalCell,
  type DatasetSpec,
  type FieldSpec,
  type Row,
} from "../domain/dataset-catalog";

/**
 * El patrimonio familiar para el asistente (`F16-10`, ADR 0093): tenencias, cobros,
 * rendimiento y el catálogo de renta fija. Entra sólo quien prendió su permiso, como
 * «Titular A»: el nombre no sale. Lo de otro titular no se lee ni se suma, y todo
 * total dice de qué cuentas es.
 */
export type WealthHolderAccess = {
  /** `Titular A`: por orden de alta, con permiso o sin él. */
  readonly label: string;
  readonly allowed: boolean;
  readonly connection: IolConnectionStatus;
};

export type WealthReaders = {
  readonly holders: () => Promise<readonly WealthHolderAccess[]>;
  readonly portfolio: () => Promise<WealthPortfolio>;
  readonly flows: () => Promise<FixedIncomeFlows>;
  /** `holder` nulo es la suma de las cuentas visibles. */
  readonly returns: (currency: ReturnCurrency) => Promise<
    readonly {
      readonly holder: string | null;
      readonly result: WealthReturnsResult;
    }[]
  >;
  /** `null` si nunca se leyó un panel. */
  readonly bonds: () => Promise<FixedIncomeCatalog | null>;
  readonly idleCash: () => Promise<IdleCash>;
  /** `null` si los titulares no cargaron un plan. */
  readonly plan: () => Promise<{
    readonly revision: number;
    readonly recordedAt: string;
    readonly policy: WealthPolicy;
    readonly status: PlanStatus | { readonly blocked: PlanBlock };
  } | null>;
  readonly route: (
    contribution: Contribution,
  ) => Promise<
    ContributionRoute | { readonly blocked: RouteBlock | "no_policy" }
  >;
};

export const ACCOUNT_SOURCES = ["iol-mcp"] as const;
export const BOND_SOURCES = ["iol-api", "bcra-monetarias-v4"] as const;
export const FLOW_SOURCES = [...ACCOUNT_SOURCES, ...BOND_SOURCES] as const;
export const IDLE_SOURCES = ["iol-mcp", "cafci-planilla"] as const;
export const PLAN_SOURCES = ["iol-mcp", "iol-api"] as const;

type Extra = Partial<
  Pick<
    FieldSpec,
    "decimals" | "values" | "groupable" | "summable" | "kind" | "sources"
  >
>;
/** Los campos de un dataset comparten fuente; cada uno dice lo que cambia. */
const fieldsFrom =
  (sources: readonly string[]) =>
  (
    name: string,
    type: FieldSpec["type"],
    unit: string | null,
    description: string,
    extra: Extra = {},
  ): FieldSpec =>
    datasetField({
      name,
      type,
      unit,
      description,
      kind: "reported",
      sources,
      ...extra,
    });

const GROUP = { groupable: true } as const;
const AMOUNT = { decimals: 2, summable: true, kind: "computed" } as const;
const RATE = { decimals: 2, kind: "computed" } as const;

const position = fieldsFrom(ACCOUNT_SOURCES);
export const WEALTH_POSITIONS_DATASET: DatasetSpec = {
  name: "wealth_positions",
  rowIs: "lo que tiene un titular de un instrumento, o su saldo en una moneda",
  description:
    "La cartera familiar de /patrimonio en la última lectura de cada cuenta: tenencias y saldos (assetClass cash), en dólares MEP y en pesos. Sumar valueUsd da el total de las cuentas visibles. Los titulares sin permiso salen en withheldRows y no están en ninguna suma.",
  guide: "dataset:wealth_positions",
  defaultFields: [
    "holder",
    "symbol",
    "assetClass",
    "quantity",
    "valueUsd",
    "weightPct",
    "resultPct",
  ],
  requiredFilters: [],
  defaultOrder: { field: "valueUsd", direction: "desc" },
  fields: [
    position(
      "holder",
      "text",
      null,
      "Titular A, Titular B…: nunca un nombre.",
      {
        ...GROUP,
        kind: "computed",
      },
    ),
    position(
      "symbol",
      "text",
      null,
      "Símbolo en BYMA; ARS o USD en un saldo.",
      GROUP,
    ),
    position("name", "text", null, "Cómo lo llama IOL."),
    position("assetClass", "enum", null, "Qué es; cash es el saldo.", {
      ...GROUP,
      kind: "computed",
      values: [...ASSET_CLASSES, "cash"],
    }),
    position(
      "paysIn",
      "enum",
      null,
      "En qué paga el instrumento, que no es con qué se compró; null si no se sabe.",
      {
        ...GROUP,
        kind: "computed",
        values: ["usd", "ars", "ars_cer", "ars_usd_linked"],
      },
    ),
    position("issuer", "text", null, "Emisor de la renta fija.", {
      ...GROUP,
      sources: BOND_SOURCES,
    }),
    position("sector", "text", null, "Sector, si se conoce.", {
      ...GROUP,
      sources: BOND_SOURCES,
    }),
    position("maturityDate", "date", null, "Vencimiento de la renta fija."),
    position("quantity", "decimal", "unidades", "Cantidad o nominales.", {
      decimals: 2,
    }),
    position(
      "valueUsd",
      "decimal",
      "USD",
      "Valor en dólares MEP de IOL.",
      AMOUNT,
    ),
    position("valueArs", "decimal", "ARS", "Valor en pesos.", AMOUNT),
    position(
      "weightPct",
      "decimal",
      "%",
      "Parte del total de las cuentas visibles.",
      { ...AMOUNT },
    ),
    position(
      "resultArs",
      "decimal",
      "ARS",
      "Valor menos el costo que informa IOL, en pesos. No es el rendimiento; null sin costo.",
      AMOUNT,
    ),
    position("resultPct", "decimal", "%", "Lo mismo sobre el costo.", RATE),
    position("readAt", "text", null, "Cuándo se leyó esa cuenta (ISO)."),
  ],
};

/** Una fila por tenencia y titular, y una por cada saldo que no es cero. */
export function wealthPositionRows(portfolio: WealthPortfolio): Row[] {
  const mep = decimalCell(portfolio.rate?.value);
  const total = decimalCell(portfolio.totalUsd);
  const readAt = new Map(
    portfolio.accounts.map(({ holderId, capturedAt }) => [
      holderId,
      capturedAt,
    ]),
  );
  const valued = (ars: number | null, usd: number | null) => ({
    valueArs: ars,
    valueUsd: usd,
    weightPct:
      usd === null || total === null || total <= 0 ? null : (100 * usd) / total,
  });
  const positions = portfolio.holdings.flatMap((holding) =>
    holding.parts.map((part): Row => {
      const ars = Number(part.valueArs);
      return {
        holder: part.name,
        symbol: holding.symbol,
        name: holding.name,
        assetClass: holding.assetClass,
        paysIn: holding.exposure,
        issuer: holding.issuer,
        sector: holding.sector,
        maturityDate: holding.maturityDate,
        quantity: decimalCell(part.quantity),
        ...valued(ars, mep === null ? null : ars / mep),
        resultArs: decimalCell(part.result?.amountArs),
        resultPct: decimalCell(part.result?.percent),
        readAt: readAt.get(part.holderId) ?? null,
      };
    }),
  );
  const cash = portfolio.accounts.flatMap((account): Row[] =>
    (["USD", "ARS"] as const).flatMap((currency): Row[] => {
      const amount = decimalCell(
        currency === "USD" ? account.cashUsd : account.cashArs,
      );
      if (amount === null || amount === 0) return [];
      const ars =
        currency === "ARS" ? amount : mep === null ? null : amount * mep;
      const usd =
        currency === "USD" ? amount : mep === null ? null : amount / mep;
      return [
        {
          holder: account.name,
          symbol: currency,
          name: currency === "USD" ? "Saldo en dólares" : "Saldo en pesos",
          assetClass: "cash",
          paysIn: currency === "USD" ? "usd" : "ars",
          issuer: null,
          sector: null,
          maturityDate: null,
          quantity: amount,
          ...valued(ars, usd),
          resultArs: null,
          resultPct: null,
          readAt: account.capturedAt,
        },
      ];
    }),
  );
  return [...positions, ...cash];
}

const flow = fieldsFrom(FLOW_SOURCES);
export const WEALTH_FLOWS_DATASET: DatasetSpec = {
  name: "wealth_flows",
  rowIs: "un pago de renta fija prometido o cobrado, o un dividendo cobrado",
  description:
    "Los cobros de /patrimonio/renta-fija: lo que falta cobrar de lo que se tiene y lo de los últimos 120 días contra los movimientos de la cuenta. state: expected (falta), collected, partial, late (pasaron tres días hábiles sin verlo) o unverified (Torii no puede comprobarlo).",
  guide: "dataset:wealth_flows",
  defaultFields: [
    "paysOn",
    "holder",
    "symbol",
    "pays",
    "amount",
    "currency",
    "state",
    "certainty",
  ],
  requiredFilters: [],
  defaultOrder: { field: "paysOn", direction: "asc" },
  fields: [
    flow("holder", "text", null, "Titular A, Titular B…", {
      ...GROUP,
      kind: "computed",
    }),
    flow("symbol", "text", null, "La emisión.", GROUP),
    flow("issuer", "text", null, "Emisor.", GROUP),
    flow(
      "paysOn",
      "date",
      null,
      "El día hábil en que se acredita, o se acreditó.",
    ),
    flow(
      "pays",
      "enum",
      null,
      "Qué paga: renta, capital, las dos o un dividendo.",
      {
        ...GROUP,
        values: ["interest", "amortization", "both", "dividend"],
      },
    ),
    flow("currency", "enum", null, "Moneda del pago.", {
      ...GROUP,
      values: ["USD", "ARS"],
    }),
    flow("state", "enum", null, "En qué está.", {
      ...GROUP,
      kind: "computed",
      values: ["expected", "late", "collected", "partial", "unverified"],
    }),
    flow(
      "certainty",
      "enum",
      null,
      "contractual es fijo; estimated depende de un índice o del dólar de ese día; null en un cobro sin promesa.",
      { ...GROUP, kind: "computed", values: ["contractual", "estimated"] },
    ),
    flow(
      "interest",
      "decimal",
      "currency:currency",
      "Renta prometida.",
      AMOUNT,
    ),
    flow(
      "amortization",
      "decimal",
      "currency:currency",
      "Capital prometido.",
      AMOUNT,
    ),
    flow(
      "amount",
      "decimal",
      "currency:currency",
      "Renta más capital prometidos; en un dividendo, lo cobrado. null si falta el índice.",
      AMOUNT,
    ),
    flow("collectedOn", "date", null, "Cuándo entró en la cuenta."),
    flow("collectedAmount", "decimal", "currency:currency", "Lo que entró.", {
      decimals: 2,
      summable: true,
    }),
    flow(
      "idleAmount",
      "decimal",
      "currency:currency",
      "De lo cobrado, lo que sigue en la cuenta sin reinvertir.",
      AMOUNT,
    ),
  ],
};

export function wealthFlowRows(flows: FixedIncomeFlows): Row[] {
  const sum = (a: number | null, b: number | null) =>
    a === null || b === null ? null : a + b;
  return [
    ...flows.payments.map((row): Row => {
      const interest = decimalCell(row.interest);
      const amortization = decimalCell(row.amortization);
      return {
        holder: row.holder,
        symbol: row.symbol,
        issuer: row.issuer,
        paysOn: row.paysOn,
        pays: row.pays,
        currency: row.currency,
        state: row.state,
        certainty: row.certainty,
        interest,
        amortization,
        amount: sum(interest, amortization),
        collectedOn: row.collected?.on ?? null,
        collectedAmount: decimalCell(row.collected?.amount),
        idleAmount: decimalCell(row.reuse?.idle),
      };
    }),
    ...flows.loose.map((row): Row => ({
      holder: row.holder,
      symbol: row.symbol,
      issuer: null,
      paysOn: row.on,
      pays: row.kind,
      currency: row.currency,
      state: "collected",
      certainty: null,
      interest: null,
      amortization: null,
      amount: decimalCell(row.amount),
      collectedOn: row.on,
      collectedAmount: decimalCell(row.amount),
      idleAmount: decimalCell(row.reuse?.idle),
    })),
  ];
}

const returned = fieldsFrom(ACCOUNT_SOURCES);
export const TOGETHER = "Juntos";
export const WEALTH_RETURNS_DATASET: DatasetSpec = {
  name: "wealth_returns",
  rowIs: "cuánto se puso y cuánto rindió una cuenta, o las cuentas juntas",
  description:
    "El rendimiento de /patrimonio/rendimiento sobre el valor diario que publica IOL (un año a lo sumo). Se lee de a una moneda: filtro currency eq. holder «Juntos» sólo está si todos los titulares dieron permiso y son más de uno.",
  guide: "dataset:wealth_returns",
  defaultFields: [
    "holder",
    "from",
    "to",
    "contributed",
    "value",
    "gain",
    "twrPct",
    "xirrPct",
    "gap",
  ],
  requiredFilters: ["currency"],
  defaultOrder: { field: "holder", direction: "asc" },
  fields: [
    returned("holder", "text", null, "Titular A, Titular B… o Juntos.", {
      ...GROUP,
      kind: "computed",
    }),
    returned("currency", "enum", null, "En qué moneda se mide.", {
      values: ["USD", "ARS"],
    }),
    returned("from", "date", null, "Primer día medido."),
    returned("to", "date", null, "Último día medido."),
    returned("days", "integer", "días", "Cuántos días son.", {
      kind: "computed",
    }),
    returned(
      "opening",
      "decimal",
      "currency:currency",
      "Lo que había el primer día.",
      RATE,
    ),
    returned(
      "deposits",
      "decimal",
      "currency:currency",
      "Lo que entró después.",
      RATE,
    ),
    returned(
      "withdrawals",
      "decimal",
      "currency:currency",
      "Lo que salió.",
      RATE,
    ),
    returned(
      "contributed",
      "decimal",
      "currency:currency",
      "Lo que había más lo que entró menos lo que salió.",
      RATE,
    ),
    returned(
      "value",
      "decimal",
      "currency:currency",
      "Lo que vale el último día.",
      RATE,
    ),
    returned(
      "gain",
      "decimal",
      "currency:currency",
      "value menos contributed.",
      RATE,
    ),
    returned(
      "twrPct",
      "decimal",
      "%",
      "Rendimiento del período sin el efecto de los aportes.",
      RATE,
    ),
    returned(
      "xirrPct",
      "decimal",
      "%",
      "Rendimiento del período de la plata puesta, con sus fechas.",
      RATE,
    ),
    returned(
      "twrAnnualPct",
      "decimal",
      "%",
      "twrPct por año; null con menos de un año.",
      RATE,
    ),
    returned(
      "xirrAnnualPct",
      "decimal",
      "%",
      "xirrPct por año; null con menos de un año.",
      RATE,
    ),
    returned(
      "vsCash",
      "decimal",
      "currency:currency",
      "La cartera menos los mismos aportes guardados en dólares.",
      RATE,
    ),
    returned(
      "vsSp500",
      "decimal",
      "currency:currency",
      "La cartera menos los mismos aportes en el S&P 500 con dividendos.",
      { ...RATE, sources: ["iol-mcp", "yahoo-finance"] },
    ),
    returned(
      "vsInflation",
      "decimal",
      "currency:currency",
      "La cartera menos los mismos aportes ajustados por inflación argentina; sólo en ARS.",
      { ...RATE, sources: ["iol-mcp", "bcra-monetarias-v4"] },
    ),
    returned(
      "gap",
      "text",
      null,
      "Por qué no se puede medir; null si se pudo.",
      {
        kind: "computed",
      },
    ),
  ],
};

export function wealthReturnRows(
  currency: ReturnCurrency,
  readings: Awaited<ReturnType<WealthReaders["returns"]>>,
): Row[] {
  return readings.map(({ holder, result }): Row => {
    const read = result.ok ? result.returns : null;
    const percent = (value: number | null | undefined) =>
      value === null || value === undefined ? null : value * 100;
    const versus = (key: "cash_usd" | "sp500" | "inflation") => {
      const reference = read?.references.find((row) => row.key === key);
      return reference?.result.ok === true
        ? decimalCell(reference.result.difference)
        : null;
    };
    return {
      holder: holder ?? TOGETHER,
      currency,
      from: read?.from ?? null,
      to: read?.to ?? null,
      days: read?.days ?? null,
      opening: decimalCell(read?.opening),
      deposits: decimalCell(read?.deposits),
      withdrawals: decimalCell(read?.withdrawals),
      contributed: decimalCell(read?.contributed),
      value: decimalCell(read?.value),
      gain: decimalCell(read?.gain),
      twrPct: read?.twr.ok === true ? percent(read.twr.period) : null,
      xirrPct: read?.xirr.ok === true ? percent(read.xirr.period) : null,
      twrAnnualPct: read?.twr.ok === true ? percent(read.twr.annual) : null,
      xirrAnnualPct: read?.xirr.ok === true ? percent(read.xirr.annual) : null,
      vsCash: versus("cash_usd"),
      vsSp500: versus("sp500"),
      vsInflation: versus("inflation"),
      gap: result.ok
        ? result.returns.twr.ok
          ? null
          : result.returns.twr.gap
        : result.gap,
    };
  });
}

const bond = fieldsFrom(["iol-api"]);
export const BONDS_DATASET: DatasetSpec = {
  name: "bonds",
  rowIs: "una emisión de renta fija que Torii sigue",
  description:
    "El catálogo de /patrimonio/renta-fija/catalogo en la última rueda guardada: ON, bonos y letras con su rendimiento. Las seis familias no se comparan entre sí: en cer, yieldPct es real; en tamar es un margen sobre la tasa; en usd_linked y las dos en dólares, en dólares; en fixed_ars, en pesos.",
  guide: "dataset:bonds",
  defaultFields: [
    "symbol",
    "family",
    "issuer",
    "maturityDate",
    "price",
    "yieldPct",
    "yieldAfterFeePct",
    "durationYears",
    "comparable",
    "held",
  ],
  requiredFilters: [],
  defaultOrder: { field: "maturityDate", direction: "asc" },
  fields: [
    bond("symbol", "text", null, "La emisión.", GROUP),
    bond("species", "text", null, "La especie cuyo precio se mira."),
    bond("family", "enum", null, "Con qué se compara.", {
      ...GROUP,
      kind: "computed",
      values: FIXED_INCOME_FAMILIES,
    }),
    bond("issuer", "text", null, "Emisor.", GROUP),
    bond("sector", "text", null, "Sector del emisor.", GROUP),
    bond("law", "text", null, "Ley: local, ny…", GROUP),
    bond(
      "rating",
      "text",
      null,
      "Calificación que muestra IOL; puede ser vieja.",
    ),
    bond("maturityDate", "date", null, "Vencimiento."),
    bond("price", "decimal", "por 100 nominales", "Precio en su moneda.", {
      decimals: 2,
    }),
    bond("priceBasis", "enum", null, "traded: operado; ask: lo que piden.", {
      ...GROUP,
      values: ["traded", "ask"],
    }),
    bond("spreadPct", "decimal", "%", "Distancia entre puntas.", RATE),
    bond("yieldPct", "decimal", "%", "TIR anual, en la medida de su familia.", {
      ...RATE,
      sources: BOND_SOURCES,
    }),
    bond(
      "yieldAfterFeePct",
      "decimal",
      "%",
      "Lo mismo pagando la comisión de compra.",
      {
        ...RATE,
        sources: BOND_SOURCES,
      },
    ),
    bond("durationYears", "decimal", "años", "Duration modificada.", {
      ...RATE,
      sources: BOND_SOURCES,
    }),
    bond(
      "curveGapPct",
      "decimal",
      "puntos",
      "TIR por encima de la curva de su grupo.",
      {
        ...RATE,
        sources: BOND_SOURCES,
      },
    ),
    bond("lastTradedOn", "date", null, "Último día que operó."),
    bond(
      "comparable",
      "boolean",
      null,
      "Se puede comprar hoy a ese precio y no hay nada raro que revisar.",
      { ...GROUP, kind: "computed" },
    ),
    bond(
      "notComparable",
      "text",
      null,
      "Por qué no: poca operación, puntas, un rendimiento fuera de lo normal o un dato que falta.",
      {
        ...GROUP,
        kind: "computed",
      },
    ),
    bond("held", "boolean", null, "Lo tiene alguna cuenta visible.", {
      ...GROUP,
      sources: [...ACCOUNT_SOURCES, "iol-api"],
    }),
  ],
};

export function bondRows(catalog: FixedIncomeCatalog | null): Row[] {
  return (catalog?.families ?? []).flatMap(({ family, rows }) =>
    rows.map((row): Row => ({
      symbol: row.symbol,
      species: row.species,
      family,
      issuer: row.issuer,
      sector: row.sector,
      law: row.law,
      rating: row.rating,
      maturityDate: row.maturityDate,
      price: decimalCell(row.price),
      priceBasis: row.priceBasis,
      spreadPct: row.spreadPercent,
      yieldPct: decimalCell(row.reading?.tir),
      yieldAfterFeePct: decimalCell(row.reading?.tirAfterFee),
      durationYears: decimalCell(row.reading?.modified),
      curveGapPct: row.curveGap,
      lastTradedOn: row.lastTradedOn,
      comparable: competes(row),
      notComparable: row.gap ?? row.illiquid ?? row.review,
      held: row.held,
    })),
  );
}

export const WEALTH_DATASETS: readonly DatasetSpec[] = [
  WEALTH_POSITIONS_DATASET,
  WEALTH_FLOWS_DATASET,
  WEALTH_RETURNS_DATASET,
  BONDS_DATASET,
];
