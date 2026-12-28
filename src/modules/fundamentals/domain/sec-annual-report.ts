import { z } from "zod";

import {
  correctSecAcceptance,
  readSecAcceptanceClock,
} from "./sec-acceptance-clock";

/**
 * El último 10-K conocido al corte (`F5-03`,
 * [ADR 0033](../../../../docs/architecture/adr/0033-ai-layer-industry-resolution.md),
 * decisión 6).
 *
 * Lee de `submissions` lo único que el parser de la ingesta no necesita: el
 * documento principal de cada presentación. Es un lector aparte a propósito —
 * igual que `readSecSic`— para no cambiar la versión de un parser cuyas
 * corridas ya están publicadas.
 *
 * Sólo cuenta el `10-K` original. Una enmienda `10-K/A` suele traer únicamente
 * la Parte III y no el Item 1, y un `10-KT` es un período de transición; los dos
 * se ignoran en vez de citarse como si describieran el negocio.
 *
 * `1.1.0` lee la aceptación con `sec-acceptance-clock-1.0.0` (ADR 0036): un
 * archivo con el offset de Nueva York aplicado dos veces se corrige antes de
 * comparar contra el corte, y uno cuyo reloj no se puede decidir no localiza
 * ningún 10-K.
 */
export const SEC_ANNUAL_REPORT_LOCATOR_VERSION =
  "sec-annual-report-locator-1.1.0";

const ANNUAL_REPORT_FORM = "10-K";
const ANNUAL_REPORT_FORMS: ReadonlySet<string> = new Set([ANNUAL_REPORT_FORM]);

/**
 * Los informes anuales que el localizador sabe leer (`F6-55`, ADR 0087). Un
 * emisor extranjero declarado presenta `20-F`; el original, nunca la enmienda.
 * Quien llama decide qué formulario corresponde al CIK: el localizador no
 * adivina por lo que encuentra.
 */
export type AnnualReportForm = "10-K" | "20-F";
const PERIODIC_REPORT_FORMS: ReadonlySet<string> = new Set([
  ANNUAL_REPORT_FORM,
  "10-Q",
]);

export type SecAnnualReport = {
  readonly cik: string;
  readonly accessionNumber: string;
  readonly acceptedAt: string;
  readonly reportDate: string | null;
  readonly primaryDocument: string;
  readonly url: string;
};

const columnsSchema = z.object({
  filings: z.object({
    recent: z.object({
      accessionNumber: z.array(z.unknown()),
      form: z.array(z.unknown()),
      acceptanceDateTime: z.array(z.unknown()),
      primaryDocument: z.array(z.unknown()),
      reportDate: z.array(z.unknown()).optional(),
    }),
  }),
});

const ACCESSION = /^[0-9]{10}-[0-9]{2}-[0-9]{6}$/u;
const ACCEPTANCE =
  /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{1,3})?Z$/u;
/**
 * Un nombre de archivo plano del índice de EDGAR. Sin barras ni `..`: el nombre
 * viene del payload y termina en una URL, así que no puede salir del directorio
 * de la presentación.
 */
const PRIMARY_DOCUMENT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}\.html?$/u;

export function buildAnnualReportUrl(
  cik: string,
  accessionNumber: string,
  primaryDocument: string,
): string {
  return `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${accessionNumber.replaceAll("-", "")}/${primaryDocument}`;
}

export type LocateAnnualReportResult =
  | { readonly status: "found"; readonly report: SecAnnualReport }
  | {
      readonly status: "not_found";
      readonly reason:
        | "columns_missing"
        | "acceptance_clock_undetermined"
        | "no_annual_report_known";
    };

/**
 * El `10-K` con la aceptación más reciente que no sea posterior al corte. La
 * aceptación es la disponibilidad (ADR 0010): un 10-K aceptado después del corte
 * no se veía todavía.
 */
export function locateLatestAnnualReport(
  payload: unknown,
  cik: string,
  knownAt: string,
  form: AnnualReportForm = ANNUAL_REPORT_FORM,
): LocateAnnualReportResult {
  return locateLatestReport(
    payload,
    cik,
    knownAt,
    form === ANNUAL_REPORT_FORM ? ANNUAL_REPORT_FORMS : new Set([form]),
  );
}

/**
 * El último `10-K` o `10-Q` original aceptado al corte
 * (`sec-periodic-report-locator-1.0.0`, `F6-32`): la carátula más reciente que
 * el corte deja ver, con la misma regla de aceptación que el 10-K.
 */
export const SEC_PERIODIC_REPORT_LOCATOR_VERSION =
  "sec-periodic-report-locator-1.0.0";

export function locateLatestPeriodicReport(
  payload: unknown,
  cik: string,
  knownAt: string,
  form: AnnualReportForm = ANNUAL_REPORT_FORM,
): LocateAnnualReportResult {
  // Un emisor extranjero no presenta 10-Q y sus 6-K no traen XBRL: su carátula
  // más reciente es la del informe anual (ADR 0087).
  return locateLatestReport(
    payload,
    cik,
    knownAt,
    form === ANNUAL_REPORT_FORM ? PERIODIC_REPORT_FORMS : new Set([form]),
  );
}

function locateLatestReport(
  payload: unknown,
  cik: string,
  knownAt: string,
  forms: ReadonlySet<string>,
): LocateAnnualReportResult {
  const parsed = columnsSchema.safeParse(payload);

  if (!parsed.success) {
    return { status: "not_found", reason: "columns_missing" };
  }

  const recent = parsed.data.filings.recent;
  const cutoff = Date.parse(knownAt);
  // El reloj se lee sobre todo el archivo, no sólo sobre los 10-K: son pocos
  // para decidir, y el error es del archivo entero.
  const acceptanceClock = readSecAcceptanceClock(
    recent.acceptanceDateTime.filter(
      (value): value is string =>
        typeof value === "string" &&
        ACCEPTANCE.test(value) &&
        !Number.isNaN(Date.parse(value)),
    ),
  );
  const { clock } = acceptanceClock;

  if (clock === "undetermined") {
    return { status: "not_found", reason: "acceptance_clock_undetermined" };
  }

  let latest: SecAnnualReport | null = null;

  for (let row = 0; row < recent.form.length; row += 1) {
    const form = recent.form[row];
    const accessionNumber = recent.accessionNumber[row];
    const rawAcceptance = recent.acceptanceDateTime[row];
    const primaryDocument = recent.primaryDocument[row];
    const reportDate = recent.reportDate?.[row];

    if (
      typeof form !== "string" ||
      !forms.has(form) ||
      typeof accessionNumber !== "string" ||
      !ACCESSION.test(accessionNumber) ||
      typeof rawAcceptance !== "string" ||
      !ACCEPTANCE.test(rawAcceptance) ||
      typeof primaryDocument !== "string" ||
      !PRIMARY_DOCUMENT.test(primaryDocument)
    ) {
      continue;
    }

    const acceptedAt = correctSecAcceptance(
      new Date(rawAcceptance).toISOString(),
      clock,
    );

    if (Date.parse(acceptedAt) > cutoff) {
      continue;
    }

    if (
      latest === null ||
      Date.parse(acceptedAt) > Date.parse(latest.acceptedAt)
    ) {
      latest = {
        cik,
        accessionNumber,
        acceptedAt,
        reportDate:
          typeof reportDate === "string" && reportDate.length > 0
            ? reportDate
            : null,
        primaryDocument,
        url: buildAnnualReportUrl(cik, accessionNumber, primaryDocument),
      };
    }
  }

  return latest === null
    ? { status: "not_found", reason: "no_annual_report_known" }
    : { status: "found", report: latest };
}
