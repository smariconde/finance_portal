import {
  failure,
  type AccountParseResult,
} from "@/modules/account-security/domain/exact-response";
import {
  readXlsxSheets,
  type XlsxRow,
} from "@/modules/reference-data/domain/xlsx-sheet-reader";

/**
 * Los fondos de IOL en la planilla diaria de CAFCI (`cafci-daily-sheet-1.0.0`,
 * `F16-08`). La planilla trae 4.400 clases; se guardan sólo las declaradas acá.
 *
 * Un fondo que todavía no informó el último día sale sin variaciones: su fila vale
 * por la cuotaparte y la fecha, y el rendimiento lo da una lectura anterior.
 */
export const CAFCI_PARSER_VERSION = "cafci-daily-sheet-1.0.0";
export const CAFCI_URL = "https://api.pub.cafci.org.ar/pb_get";

/** Medida el 2026-12-26: 8,1 MB sin comprimir, justo sobre el tope del lector. */
const LIMITS = {
  maxPartBytes: 16 * 1024 * 1024,
  maxTotalBytes: 20 * 1024 * 1024,
};
const SHEET = "Sheet 1";

/**
 * Los que IOL ofrece para dejar plata quieta, por código de CAFCI. La clase sale
 * de la última letra del símbolo de IOL y se contrastó con las clases que publica
 * CAFCI. `ADCGLOA` queda afuera: su letra nombra una clase en pesos que cerró en
 * 2020, y no se sabe a cuál en dólares corresponde.
 */
export const IOL_FUNDS = [
  { code: "2565", iolSymbol: "ADRDOLA" },
  { code: "781", iolSymbol: "PRCPPEB" },
  { code: "5777", iolSymbol: "BAVPESA" },
  { code: "1531", iolSymbol: "ADCUSAD" },
  { code: "5100", iolSymbol: "IOLDOLD" },
  { code: "5780", iolSymbol: "BAVBALDA" },
] as const;

/** Qué es según CAFCI, no según la etiqueta de IOL. */
export type FundKind = "money_market" | "fixed_income" | "mixed" | "other";

export type FundQuote = {
  readonly code: string;
  readonly name: string;
  readonly kind: FundKind;
  readonly currency: "ARS" | "USD";
  /** La fecha de la cuotaparte. */
  readonly on: string;
  /** Mil cuotapartes. */
  readonly shareValue: string;
  /** Variación en % desde `monthFrom`; nulas si todavía no informó el último día. */
  readonly monthChange: string | null;
  readonly monthFrom: string | null;
  /** Días hábiles hasta cobrar un rescate. */
  readonly redemptionDays: number;
  /** Administración, depositaria y gastos, en % anual. Ya están en la cuotaparte. */
  readonly annualCost: string;
  /** Comisión de ingreso más la de rescate, en %. */
  readonly tradingCost: string;
  readonly rating: string | null;
  readonly minimum: string | null;
};

const HEADERS: Readonly<Record<string, string>> = {
  A: "Fondo",
  E: "Fecha",
  F: "Valor (mil cuotapartes)",
  J: "Variacion cuotaparte %",
  T: "Calificación",
  U: "Código CAFCI",
  AD: "Comision Ingreso",
  AE: "Honorarios Adm. SG",
  AF: "Honorarios Adm. SD",
  AG: "Gastos Ord Gestion",
  AH: "Comision Rescate",
  AK: "Moneda Fondo",
  AL: "Plazo Liq.",
  AR: "Mínimo de Inversión",
};

const text = (row: XlsxRow, column: string) =>
  row.cells.get(column)?.text.trim() ?? "";

/** `24/12/26` → `2026-12-24`. */
function dateOf(value: string): string | null {
  const parts = /^(\d{2})\/(\d{2})\/(\d{2})$/u.exec(value);
  if (parts === null) return null;
  const date = `20${parts[3]}-${parts[2]}-${parts[1]}`;
  const time = Date.parse(`${date}T00:00:00Z`);
  return !Number.isNaN(time) &&
    new Date(time).toISOString().slice(0, 10) === date
    ? date
    : null;
}

/** Canónico: sin ceros de más ni signo en un cero. */
function decimalOf(value: string): string | null {
  const parts = /^(-?)(\d{1,18})(?:\.(\d{1,8}))?$/u.exec(value);
  if (parts === null) return null;
  const whole = parts[2]!.replace(/^0+(?=\d)/u, "");
  const fraction = (parts[3] ?? "").replace(/0+$/u, "");
  const digits = fraction === "" ? whole : `${whole}.${fraction}`;
  return digits === "0" ? "0" : `${parts[1]}${digits}`;
}

function kindOf(section: string): FundKind {
  if (section.startsWith("Mercado de Dinero ")) return "money_market";
  if (section.startsWith("Renta Fija ")) return "fixed_income";
  return section.startsWith("Renta Mixta ") ? "mixed" : "other";
}

/** Suma exacta de porcentajes de hasta 8 decimales. */
function addPercents(values: readonly string[]): string {
  const total = values.reduce((sum, value) => {
    const [whole, fraction = ""] = value.split(".");
    return sum + BigInt(`${whole}${fraction.padEnd(8, "0")}`);
  }, BigInt(0));
  const digits = total.toString().padStart(9, "0");
  return decimalOf(`${digits.slice(0, -8)}.${digits.slice(-8)}`)!;
}

export function parseCafciFunds(
  body: Uint8Array,
): AccountParseResult<readonly FundQuote[]> {
  const read = readXlsxSheets(body, [SHEET], LIMITS);
  if (!read.ok) return failure("not_xlsx", read.code);
  const rows = read.sheets.get(SHEET)!;

  const top = rows.findIndex((row) => text(row, "A") === HEADERS.A);
  const header = rows[top];
  const dates = rows[top + 1];
  if (header === undefined || dates === undefined) {
    return failure("schema_changed", "header");
  }
  for (const [column, expected] of Object.entries(HEADERS)) {
    if (text(header, column) !== expected) {
      return failure("schema_changed", `header.${column}`);
    }
  }
  const monthFrom = dateOf(text(dates, "J"));
  if (monthFrom === null) return failure("schema_changed", "header.month");

  const declared = new Set<string>(IOL_FUNDS.map(({ code }) => code));
  const funds = new Map<string, FundQuote>();
  let section = "";
  for (const row of rows.slice(top + 2)) {
    const code = text(row, "U");
    if (code === "") {
      if (text(row, "A") !== "") section = text(row, "A");
      continue;
    }
    if (!declared.has(code)) continue;
    const bad = (column: string) =>
      failure("schema_changed", `fund_${code}.${column}`);
    if (funds.has(code)) return bad("repeated");

    const on = dateOf(text(row, "E"));
    if (on === null) return bad("date");
    const shareValue = decimalOf(text(row, "F"));
    if (shareValue === null || Number(shareValue) <= 0) return bad("value");
    const currency = text(row, "AK");
    if (currency !== "ARS" && currency !== "USD") return bad("currency");
    const month = text(row, "J");
    const monthChange = month === "" ? null : decimalOf(month);
    if (month !== "" && monthChange === null) return bad("month");
    const days = text(row, "AL");
    if (!/^\d{1,2}$/u.test(days)) return bad("redemption");
    const costs = ["AE", "AF", "AG", "AD", "AH"].map((column) =>
      decimalOf(text(row, column)),
    );
    if (costs.some((cost) => cost === null || cost.startsWith("-"))) {
      return bad("cost");
    }
    const minimum = text(row, "AR");
    funds.set(code, {
      code,
      name: text(row, "A").slice(0, 160),
      kind: kindOf(section),
      currency,
      on,
      shareValue,
      monthChange,
      monthFrom: monthChange === null ? null : monthFrom,
      redemptionDays: Number(days),
      annualCost: addPercents(costs.slice(0, 3) as string[]),
      tradingCost: addPercents(costs.slice(3) as string[]),
      rating: text(row, "T").slice(0, 32) || null,
      minimum: decimalOf(minimum),
    });
  }
  return funds.size === 0
    ? failure("schema_changed", "no_funds")
    : { ok: true, value: [...funds.values()] };
}
