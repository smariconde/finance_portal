import { describe, expect, it, vi } from "vitest";

import {
  annualReportTextUrl,
  loadAnnualReportText,
} from "../application/annual-report-text";
import { extractGeographicRevenue } from "./sec-10k-geographic-revenue";
import { annualReportFromTextBlocks } from "./sec-xbrl-text-blocks";

const escapeXml = (html: string) =>
  html.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const TABLE = `<p>Total net sales by geographic region were as follows:</p><table>
<tr><td>Japan</td><td>1,420.9</td></tr><tr><td>South Korea</td><td>8,159.6</td></tr>
<tr><td>Taiwan</td><td>8,337.9</td></tr><tr><td>China</td><td>9,519.7</td></tr>
<tr><td>R&amp;D sites</td><td>1,000.0</td></tr><tr><td>United States</td><td>4,089.1</td></tr></table>`;

function instance(blocks: string, head = ""): string {
  return `<?xml version="1.0"?>${head}<xbrl xmlns="http://www.xbrl.org/2003/instance" xmlns:gaap="http://fasb.org/us-gaap/2025" xmlns:own="http://www.example.com/2025">${blocks}</xbrl>`;
}

const ASML = {
  cik: "0000937966",
  accessionNumber: "0001628280-26-011378",
  primaryDocument: "asml-20251231.htm",
  url: "https://www.sec.gov/Archives/edgar/data/937966/000162828026011378/asml-20251231.htm",
};

describe("las notas desde los bloques de texto del instance (F6-56)", () => {
  it("reconstruye la tabla que el recortador de ingresos por país ya sabe leer", () => {
    const html = annualReportFromTextBlocks(
      instance(
        `<gaap:SegmentReportingTextBlock contextRef="c-1" id="f-1">${escapeXml(TABLE)}</gaap:SegmentReportingTextBlock>`,
      ),
    );

    expect(html).toContain("<td>South Korea</td><td>8,159.6</td>");
    // Un solo nivel de escape: el `&amp;` del HTML sigue siendo del HTML.
    expect(html).toContain("R&amp;D sites");
    expect(extractGeographicRevenue(html!)?.section.text).toContain(
      "China 9,519.7",
    );
  });

  it("lee por namespace, sólo us-gaap y sólo bloques de texto", () => {
    expect(
      annualReportFromTextBlocks(
        instance(
          `<own:MarketTextBlock contextRef="c-1">&lt;p&gt;own&lt;/p&gt;</own:MarketTextBlock><gaap:Assets contextRef="c-1">1</gaap:Assets>`,
        ),
      ),
    ).toBeNull();
  });

  it("rechaza un DOCTYPE y un documento sin us-gaap", () => {
    const block = `<gaap:DebtTextBlock contextRef="c-1">x</gaap:DebtTextBlock>`;

    expect(annualReportFromTextBlocks(instance(block))).not.toBeNull();
    expect(
      annualReportFromTextBlocks(instance(block, "<!DOCTYPE xbrl>")),
    ).toBeNull();
    expect(annualReportFromTextBlocks("<html></html>")).toBeNull();
  });

  it("baja el instance sólo del emisor que lo declara y cita esa URL", async () => {
    const fetchText = vi.fn(async () =>
      instance(`<gaap:DebtTextBlock contextRef="c-1">x</gaap:DebtTextBlock>`),
    );
    const url = ASML.url.replace(".htm", "_htm.xml");

    expect(annualReportTextUrl(ASML)).toBe(url);
    expect(await loadAnnualReportText(ASML, fetchText)).toContain(
      "<div>x</div>",
    );
    expect(fetchText).toHaveBeenLastCalledWith(url, "application/xml");

    const domestic = { ...ASML, cik: "0000320193" };
    await loadAnnualReportText(domestic, fetchText);
    expect(fetchText).toHaveBeenLastCalledWith(ASML.url, "text/html");
  });
});
