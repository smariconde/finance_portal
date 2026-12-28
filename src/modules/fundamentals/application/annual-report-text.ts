import { declaredForeignFiler } from "@/modules/universe/domain/declared-foreign-filers";

import {
  buildAnnualReportUrl,
  type SecAnnualReport,
} from "../domain/sec-annual-report";
import { annualReportFromTextBlocks } from "../domain/sec-xbrl-text-blocks";

/**
 * El documento de donde se leen las notas de un informe anual: su HTML, o el
 * instance XBRL si la declaración del emisor lo dice (`F6-56`). La evidencia
 * guarda esta URL, que es la que de verdad se leyó.
 */
export function annualReportTextUrl(
  report: Pick<
    SecAnnualReport,
    "cik" | "accessionNumber" | "primaryDocument" | "url"
  >,
): string {
  return declaredForeignFiler(report.cik)?.annualReportText ===
    "xbrl_text_blocks"
    ? buildAnnualReportUrl(
        report.cik,
        report.accessionNumber,
        report.primaryDocument.replace(/\.html?$/u, "_htm.xml"),
      )
    : report.url;
}

/** Las notas como HTML; un instance sin bloques de texto es un documento vacío. */
export async function loadAnnualReportText(
  report: Pick<
    SecAnnualReport,
    "cik" | "accessionNumber" | "primaryDocument" | "url"
  >,
  fetchText: (url: string, accept: string) => Promise<string>,
): Promise<string> {
  const url = annualReportTextUrl(report);

  return url === report.url
    ? fetchText(url, "text/html")
    : (annualReportFromTextBlocks(await fetchText(url, "application/xml")) ??
        "");
}
