/**
 * Qué es cada tenencia y de qué emisión (`wealth-instrument-1.1.0`, ADR 0093). Lo
 * que no se reconoce queda «sin clasificar» con el texto de IOL a la vista;
 * nunca se descarta ni cae en la clase más parecida.
 */
export const WEALTH_INSTRUMENT_VERSION = "wealth-instrument-1.1.0";

export const ASSET_CLASSES = [
  "cedear_etf",
  "cedear",
  "stock",
  "corporate_bond",
  "government_bond",
  "bill",
  "fund",
  "repo",
  "check",
  "option",
  "unclassified",
] as const;
export type AssetClass = (typeof ASSET_CLASSES)[number];

const FIXED_INCOME: ReadonlySet<AssetClass> = new Set([
  "corporate_bond",
  "government_bond",
  "bill",
]);
export const isFixedIncome = (assetClass: AssetClass) =>
  FIXED_INCOME.has(assetClass);

/** Sin acentos, minúsculas y `_` entre palabras: `Obligaciones Negociables` = `obligaciones_negociables`. */
function code(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "_")
    .replace(/^_|_$/gu, "");
}

const CLASS_BY_TYPE: Readonly<Record<string, AssetClass>> = {
  cedear: "cedear",
  cedears: "cedear",
  accion: "stock",
  acciones: "stock",
  stock: "stock",
  stocks: "stock",
  on: "corporate_bond",
  ons: "corporate_bond",
  obligacion_negociable: "corporate_bond",
  obligaciones_negociables: "corporate_bond",
  obl_neg: "corporate_bond",
  obl_pyme: "corporate_bond",
  bono: "government_bond",
  bonos: "government_bond",
  titulos_publicos: "government_bond",
  tit_publicos: "government_bond",
  government_bond: "government_bond",
  government_bonds: "government_bond",
  letra: "bill",
  letras: "bill",
  letter: "bill",
  letters: "bill",
  letra_nota: "bill",
  fci: "fund",
  fondo: "fund",
  fondos: "fund",
  fondo_comun_de_inversion: "fund",
  fondos_comunes_de_inversion: "fund",
  mutual_fund: "fund",
  fdos_inv: "fund",
  fondos_mutuos: "fund",
  caucion: "repo",
  cauciones: "repo",
  caucion_colocadora: "repo",
  caucion_pesos: "repo",
  caucion_dolares: "repo",
  collateral: "repo",
  collateral_usd: "repo",
  cheque: "check",
  cheques: "check",
  deferred_payment_check: "check",
  cheque_pago_diferido: "check",
  opcion: "option",
  opciones: "option",
  option: "option",
  options: "option",
};

export type DeclaredEtf = {
  readonly symbol: string;
  readonly name: string;
  /** CEDEARs por cada unidad del ETF. */
  readonly cedearsPerShare: number;
  /** La serie de referencia que Torii ya guarda, si hay una. */
  readonly benchmarkId: "sp500-total-return" | null;
};

/**
 * CEDEAR de ETF (`declared-etf-cedears-1.0.0`): los diez primeros programas de la
 * tabla «CEDEAR de ETF» de Caja de Valores, leída el 2026-12-23. No pasan por el
 * registro de la ADR 0027, que exige un subyacente en el grafo, y no constituyen
 * una empresa.
 */
export const DECLARED_ETFS_VERSION = "declared-etf-cedears-1.0.0";
export const DECLARED_ETFS_READ_ON = "2026-12-23";

const etf = (
  symbol: string,
  name: string,
  cedearsPerShare: number,
  benchmarkId: DeclaredEtf["benchmarkId"] = null,
): DeclaredEtf => ({ symbol, name, cedearsPerShare, benchmarkId });

export const DECLARED_ETFS: readonly DeclaredEtf[] = [
  etf("SPY", "SPDR S&P 500", 60, "sp500-total-return"),
  etf("QQQ", "Invesco QQQ Trust", 20),
  etf("IWM", "iShares Russell 2000", 10),
  etf("EEM", "iShares MSCI Emerging Markets", 5),
  etf("XLF", "Financial Select Sector SPDR", 2),
  etf("XLE", "Energy Select Sector SPDR", 2),
  etf("DIA", "SPDR Dow Jones Industrial", 20),
  etf("EWZ", "iShares MSCI Brazil", 2),
  etf("ARKK", "ARK Innovation", 10),
  etf("GLD", "SPDR Gold Trust", 50),
];
const ETF_BY_SYMBOL = new Map(DECLARED_ETFS.map((row) => [row.symbol, row]));
export const declaredEtf = (symbol: string) =>
  ETF_BY_SYMBOL.get(symbol) ?? null;

type Classifiable = {
  readonly symbol: string;
  readonly type: string;
  readonly assetClass: string;
  readonly currency: string;
  readonly parentSymbol: string | null;
};

const baseClassOf = (position: Classifiable): AssetClass =>
  CLASS_BY_TYPE[code(position.type)] ??
  CLASS_BY_TYPE[code(position.assetClass)] ??
  "unclassified";

/**
 * La emisión de una especie (`iol-species-1.0.0`). `AL30`, `AL30D` y `AL30C` son
 * el mismo bono, y `YMCXO`, `YMCXD` y `YMCXC` la misma ON. La letra final sólo
 * se saca si IOL dice que esa especie cotiza en dólares: `GLD` cotiza en pesos y
 * es un ticker entero. Una letra del Tesoro abrevia su código en dólares de otra
 * manera, así que ahí la especie queda como vino.
 */
export const SPECIES_VERSION = "iol-species-1.0.0";

export function issueSymbolOf(position: Classifiable): string {
  if (position.parentSymbol !== null) return position.parentSymbol;
  const { symbol } = position;
  const assetClass = baseClassOf(position);
  const inPesos = /^(?:ars|ar\$|\$|pesos?|peso_argentino)$/iu.test(
    position.currency,
  );
  if (inPesos || symbol.length < 3 || !/[DC]$/u.test(symbol)) return symbol;
  switch (assetClass) {
    case "corporate_bond":
      return `${symbol.slice(0, -1)}O`;
    case "government_bond":
    case "cedear":
    case "stock":
      return symbol.slice(0, -1);
    default:
      return symbol;
  }
}

export function assetClassOf(position: Classifiable): AssetClass {
  const assetClass = baseClassOf(position);
  return assetClass === "cedear" &&
    declaredEtf(issueSymbolOf(position)) !== null
    ? "cedear_etf"
    : assetClass;
}

export type Exposure = "usd" | "ars" | "ars_cer" | "ars_usd_linked" | null;

/**
 * En qué paga el instrumento (`wealth-exposure-1.1.0`), que no es con qué se
 * compró. IOL escribe la moneda de cinco maneras y a veces la contradice con la
 * de liquidación o con el tipo de bono: ahí queda `null`, sin elegir una. El
 * CEDEAR paga lo que paga su subyacente, en dólares. Un bono del Tesoro en pesos
 * que IOL rotula «hard dólar» es en pesos si las dos monedas de su ficha lo dicen.
 */
export const EXPOSURE_VERSION = "wealth-exposure-1.1.0";

export function exposureOf(
  assetClass: AssetClass,
  tradingCurrency: string,
  sheet: {
    readonly paymentCurrency: string | null;
    readonly settlementCurrency: string | null;
    readonly bondType: string | null;
  } | null,
): Exposure {
  if (assetClass === "cedear" || assetClass === "cedear_etf") return "usd";
  if (assetClass === "stock") return "ars";
  if (!isFixedIncome(assetClass)) {
    return assetClass === "fund" || assetClass === "repo"
      ? currencyOf(tradingCurrency)
      : null;
  }
  if (sheet === null) return null;
  const pays = currencyOf(sheet.paymentCurrency);
  const settles = currencyOf(sheet.settlementCurrency);
  if (pays === null || (settles !== null && settles !== pays)) return null;
  switch (sheet.bondType) {
    case "hard_dolar":
      return pays === "usd" || settles === "ars" ? pays : null;
    case "cer":
      return pays === "ars" ? "ars_cer" : null;
    case "dolar_linked":
      return pays === "ars" ? "ars_usd_linked" : null;
    default:
      return pays;
  }
}

function currencyOf(text: string | null): "usd" | "ars" | null {
  switch (text?.trim().toUpperCase()) {
    case "USD":
    case "US$":
    case "U$S":
    case "MEP":
    case "CCL":
      return "usd";
    case "ARS":
    case "AR$":
    case "$":
      return "ars";
    default:
      return null;
  }
}

/**
 * Sectores de los emisores locales (`iol-sector-1.0.0`). La ficha de IOL trae
 * unas 45 etiquetas para una docena de sectores («real_estate», «inmuebles»,
 * «bienes_raices»). Una que no está acá no se adivina.
 */
export const LOCAL_SECTOR_VERSION = "iol-sector-1.0.0";

const SECTORS: Readonly<Record<string, readonly string[]>> = {
  "Petróleo y gas": [
    "petroleo_y_gas",
    "hidrocarburos",
    "petrolero",
    "energia_servicios_petroleros",
    "logistica_almacenamiento_de_hidrocarburos",
  ],
  Energía: [
    "energia",
    "energy",
    "energia_electrica",
    "energia_generacion",
    "energia_generacion_renovables",
    "energia_distribucion_electrica",
    "petroquimica_energia",
  ],
  "Transporte y distribución de gas": [
    "energia_transporte_de_gas",
    "distribucion_de_gas_natural",
  ],
  "Servicios públicos": ["servicios_publicos", "utilities"],
  Finanzas: ["servicios_financieros", "financiero_bancario"],
  "Agro y alimentos": [
    "agropecuario",
    "agroindustria",
    "agroindustrial",
    "alimentos",
    "alimentos_y_bebidas",
  ],
  Telecomunicaciones: ["telecomunicaciones", "telecomunicacion"],
  Infraestructura: [
    "infraestructura",
    "infraestructura_aeroportuaria",
    "construccion",
  ],
  Inmuebles: [
    "bienes_raices",
    "inmuebles",
    "real_estate",
    "real_estate_inmobiliario",
  ],
  Industria: [
    "maquinaria",
    "industrial",
    "industria_metalurgica_aluminio",
    "papel_y_forestal",
    "quimica",
  ],
  Consumo: ["consumo_masivo", "consumer_goods", "deporte_y_entretenimiento"],
  Minería: ["mineria"],
  Soberano: ["soberano"],
  "Provincias y municipios": ["provincial", "municipal"],
};
const SECTOR_BY_CODE = new Map(
  Object.entries(SECTORS).flatMap(([label, codes]) =>
    codes.map((value) => [value, label] as const),
  ),
);

export function localSectorOf(raw: string | null): string | null {
  return raw === null ? null : (SECTOR_BY_CODE.get(code(raw)) ?? null);
}
