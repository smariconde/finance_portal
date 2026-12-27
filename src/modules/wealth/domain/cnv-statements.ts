import {
  failure,
  type AccountParseResult,
} from "@/modules/account-security/domain/exact-response";
import {
  createDecimalOperations,
  type Dec,
} from "@/modules/numeric/domain/decimal-policy";
import { calendarDaysBetween } from "@/modules/temporal/domain/calendar-date";

/**
 * Los balances que cada emisor presenta a la CNV (`cnv-statements-1.0.0`, `F16-06`).
 * El índice de la empresa lista las presentaciones; cada una trae sus cuentas
 * codificadas adentro de la página. Lo carga la empresa a mano, con errores medidos:
 * fechas que no son un cierre, unidades mal puestas y tres formas de escribir un
 * número. Entra sólo lo que cierra: activo = pasivo + patrimonio.
 *
 * Los índices que calcula la propia empresa no se usan: su «deuda / EBITDA» de
 * septiembre divide por nueve meses.
 */
export const CNV_PARSER_VERSION = "cnv-statements-1.0.0";

export const cnvIssuerUrl = (cuit: string) =>
  `https://www.cnv.gov.ar/SitioWeb/Empresas/Empresa/${cuit}`;
export const cnvFilingUrl = (id: string) =>
  `https://aif2.cnv.gov.ar/presentations/publicview/${id}`;

export type StatementScope = "consolidated" | "individual";

/** Una presentación en el índice. */
export type CnvFiling = {
  readonly id: string;
  /** Crece con cada presentación: la mayor de un cierre es la vigente. */
  readonly number: number;
  readonly closedOn: string;
  readonly scope: StatementScope;
  readonly annual: boolean;
};

export type CnvStatement = CnvFiling & {
  /** Pesos por unidad informada; `null` si lo que declaró no es creíble. */
  readonly unit: 1 | 1_000 | 1_000_000 | null;
  /** En la unidad del balance. */
  readonly assets: string;
  readonly equity: string;
  readonly cash: string | null;
  readonly debtShort: string | null;
  readonly debtLong: string | null;
  readonly operatingResult: string | null;
  /** El que informa la empresa: las amortizaciones del balance no están completas. */
  readonly ebitda: string | null;
  /** Costos financieros, en positivo. */
  readonly financialCosts: string | null;
};

const { parseDecimal, toFixedScale } = createDecimalOperations(
  (code, message) => new Error(`${code}: ${message}`),
);
const PATH = "cnv-statements";
const parse = (value: string) => parseDecimal(value, PATH);

const ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  nbsp: " ",
};
export function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/gu, " ")
    .replace(/&#(x?)([0-9a-f]{1,6});/giu, (_, hex: string, code: string) => {
      const point = Number.parseInt(code, hex === "" ? 10 : 16);
      return point <= 0x10ffff ? String.fromCodePoint(point) : " ";
    })
    .replace(
      /&([a-z]{2,4});/gu,
      (whole, name: string) => ENTITIES[name] ?? whole,
    )
    .replace(/\s+/gu, " ")
    .trim();
}

export function readHtml(body: Uint8Array): string | null {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(body);
  } catch {
    return null;
  }
}

/** Un balance cierra a fin de mes: otra fecha es un error de carga. */
function isMonthEnd(date: string): boolean {
  const time = Date.parse(`${date}T00:00:00Z`);
  return (
    !Number.isNaN(time) &&
    new Date(time).toISOString().slice(0, 10) === date &&
    new Date(time + 86_400_000).getUTCDate() === 1
  );
}

const TITLE =
  /^NORMA CONTABLE: NIIF - TIPO BALANCE: (CONSOLIDADO|INDIVIDUAL) - PERIODICIDAD: (\w+) - FECHA CIERRE: (\S+) - ESTADOS CONTABLES - NIIF$/iu;
const FILING_ID =
  /href="https:\/\/aif2\.cnv\.gov\.ar\/presentations\/publicview\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})"/u;

export type CnvIndex = {
  readonly filings: readonly CnvFiling[];
  /** Presentaciones con una fecha de cierre que no es un fin de mes. */
  readonly misdated: number;
};

export function parseCnvIndex(
  body: Uint8Array,
  cuit: string,
): AccountParseResult<CnvIndex> {
  const html = readHtml(body);
  if (html === null) return failure("not_text");
  const dashed = `${cuit.slice(0, 2)}-${cuit.slice(2, 10)}-${cuit.slice(10)}`;
  if (!html.includes(dashed) && !html.includes(cuit)) {
    return failure("other_issuer");
  }
  const filings: CnvFiling[] = [];
  let misdated = 0;
  for (const row of html.split(/<tr[\s>]/u).slice(1)) {
    const cells = row.split(/<td[^>]*>/u).slice(1);
    const title = TITLE.exec(plainText(cells[2] ?? ""));
    if (title === null) continue;
    const number = plainText(cells[3] ?? "");
    const id = FILING_ID.exec(row)?.[1];
    if (id === undefined || !/^\d{1,9}$/u.test(number)) {
      return failure("schema_changed", "filing");
    }
    const closedOn = title[3]!;
    if (!isMonthEnd(closedOn)) {
      misdated += 1;
      continue;
    }
    filings.push({
      id,
      number: Number(number),
      closedOn,
      scope:
        title[1]!.toUpperCase() === "CONSOLIDADO"
          ? "consolidated"
          : "individual",
      annual: title[2] === "1" || title[2]!.toUpperCase() === "ANUAL",
    });
  }
  if (filings.length === 0 && html.includes("ESTADOS CONTABLES - NIIF")) {
    return failure("schema_changed", "titles");
  }
  return { ok: true, value: { filings, misdated } };
}

export const FISCAL_YEARS = 5;

/**
 * Los últimos cinco ejercicios y el último trimestre posterior. Un solo alcance
 * para toda la serie: si el último ejercicio es consolidado, un individual nunca
 * completa un año que falta.
 */
export function filingsToKeep(filings: readonly CnvFiling[]): CnvFiling[] {
  const latest = (rows: readonly CnvFiling[]) => {
    const byClose = new Map<string, CnvFiling>();
    for (const row of rows) {
      const other = byClose.get(row.closedOn);
      if (other === undefined || other.number < row.number) {
        byClose.set(row.closedOn, row);
      }
    }
    return [...byClose.values()].sort((a, b) =>
      b.closedOn.localeCompare(a.closedOn),
    );
  };
  const newest = latest(filings.filter(({ annual }) => annual))[0];
  if (newest === undefined) return [];
  const scope = filings.some(
    (row) =>
      row.closedOn === newest.closedOn &&
      row.annual &&
      row.scope === "consolidated",
  )
    ? "consolidated"
    : "individual";
  const rows = filings.filter((row) => row.scope === scope);
  const annual = latest(rows.filter((row) => row.annual)).slice(
    0,
    FISCAL_YEARS,
  );
  const interim = latest(rows.filter((row) => !row.annual))[0];
  return interim !== undefined && interim.closedOn > newest.closedOn
    ? [interim, ...annual]
    : annual;
}

const ACCOUNTS = {
  assets: "1999999",
  liabilities: "2399999",
  equity: "2299999",
  cash: "1122500",
  debtShort: "2322200",
  debtLong: "2312300",
  operatingResult: "3019999",
  ebitda: "8000004",
  financialCosts: "3021500",
} as const;

const USED: ReadonlySet<string> = new Set(Object.values(ACCOUNTS));

const UNITS: Readonly<Record<string, 1 | 1_000 | 1_000_000>> = {
  $: 1,
  "MILES DE $": 1_000,
  "MILLONES DE $": 1_000_000,
};
/**
 * Debajo de 10.000 millones de pesos de activo, la unidad está mal cargada: el
 * menor de los emisores declarados tiene cien veces más. Las relaciones no la usan.
 */
const MIN_ASSETS = 10_000_000_000;

/** `60239.00`, `9.500.420.188` o `(435.552.189)`; `-` es que no lo informó. */
function amountOf(raw: string, dotted: boolean): string | null | undefined {
  const text = raw.trim();
  if (text === "" || text === "-") return null;
  const wrapped = /^\((.+)\)$/u.exec(text);
  let digits = wrapped === null ? text : wrapped[1]!;
  if (dotted) {
    if (!/^-?\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?$/u.test(digits)) return undefined;
    digits = digits.replace(/\./gu, "").replace(",", ".");
  }
  // Tres decimales podrían ser miles: mejor nada que un número mil veces menor.
  if (!/^-?\d{1,18}(?:\.\d{1,2})?$/u.test(digits)) return undefined;
  if (wrapped !== null && digits.startsWith("-")) return undefined;
  const value = parse(digits.replace(/^(-?)0+(?=\d)/u, "$1"));
  return toFixedScale(wrapped === null ? value : value.neg(), 2, PATH);
}

export function parseCnvStatement(
  body: Uint8Array,
  filing: CnvFiling,
): AccountParseResult<CnvStatement> {
  const html = readHtml(body);
  if (html === null) return failure("not_text");
  if (!html.includes(`var presentationIdGlobal = '${filing.number}'`)) {
    return failure("other_filing");
  }
  const model = /var presentation ='(<modeloDatos>[^']*<\/modeloDatos>)'/u.exec(
    html,
  )?.[1];
  if (model === undefined) return failure("schema_changed", "model");
  const field = (id: string) =>
    plainText(
      new RegExp(`<propiedad id="${id}"[^>]*>([^<]*)<`, "u").exec(model)?.[1] ??
        "",
    );
  if (field("FechaCierre").slice(0, 10) !== filing.closedOn) {
    return failure("closing_date_differs");
  }
  if (field("NormasContablesAplicadas") !== "NIIF") {
    return failure("schema_changed", "standard");
  }

  const raw = new Map<string, string>();
  let twoEbitdas = false;
  const rows =
    /<fila [^>]*><propiedad id="Nro"[^>]*>(\d{7})<\/propiedad><propiedad id="Rubro"[^>]*>[^<]*<\/propiedad><propiedad id="Monto"[^>]*>([^<]*)<\/propiedad><\/fila>/gu;
  for (const [, code, amount] of model.matchAll(rows)) {
    // Hay grillas cargadas dos veces: valen si lo que se usa coincide.
    const other = raw.get(code!)?.trim();
    const value = amount!.trim();
    if (value === "" || value === "-") continue;
    if (other !== undefined && other !== value) {
      if (code === ACCOUNTS.ebitda) twoEbitdas = true;
      else if (USED.has(code!)) {
        return failure("schema_changed", `account_${code}`);
      }
      continue;
    }
    raw.set(code!, value);
  }
  if (raw.size === 0) return failure("schema_changed", "accounts");
  // Sólo por las cuentas que se usan: otra puede estar escrita distinto.
  const dotted = [...USED].some((code) =>
    /\d\.\d{3}\.\d{3}/u.test(raw.get(code) ?? ""),
  );
  const read = {} as Record<keyof typeof ACCOUNTS, string | null>;
  for (const key of Object.keys(ACCOUNTS) as (keyof typeof ACCOUNTS)[]) {
    const value = amountOf(raw.get(ACCOUNTS[key]) ?? "-", dotted);
    if (value === undefined) {
      return failure("schema_changed", `account_${ACCOUNTS[key]}`);
    }
    read[key] = value;
  }
  const { assets, liabilities, equity } = read;
  if (assets === null || liabilities === null || equity === null) {
    return failure("totals_missing");
  }
  const total: Dec = parse(assets);
  // Una unidad de redondeo por cada total.
  if (
    !total.gt(0) ||
    total.minus(parse(liabilities)).minus(parse(equity)).abs().gt(2)
  ) {
    return failure("does_not_balance");
  }
  const declared = UNITS[field("UnidadMedida").toUpperCase()];
  if (declared === undefined) return failure("schema_changed", "unit");

  const operating = read.operatingResult;
  const ebitda = read.ebitda;
  return {
    ok: true,
    value: {
      ...filing,
      unit: total.times(declared).lt(MIN_ASSETS) ? null : declared,
      assets,
      equity,
      cash: read.cash,
      debtShort: read.debtShort,
      debtLong: read.debtLong,
      operatingResult: operating,
      // Sumar amortizaciones nunca baja el resultado: si baja, el campo está mal.
      ebitda:
        ebitda === null ||
        twoEbitdas ||
        (operating !== null && parse(ebitda).lt(parse(operating)))
          ? null
          : ebitda,
      // Unas empresas lo informan negativo y otras positivo.
      financialCosts:
        read.financialCosts === null
          ? null
          : toFixedScale(parse(read.financialCosts).abs(), 2, PATH),
    },
  };
}

/** Meses del período desde un cierre anual, aunque sea de años antes. */
export function interimMonths(
  yearEnd: string,
  closedOn: string,
): 3 | 6 | 9 | null {
  const months =
    Math.round(calendarDaysBetween(yearEnd, closedOn) / 30.44) % 12;
  return months === 3 || months === 6 || months === 9 ? months : null;
}
