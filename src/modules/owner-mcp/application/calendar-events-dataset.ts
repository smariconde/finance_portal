import type { SourceRegistryEntry } from "@/modules/ingestion/domain/source-registry-entry";
import { NYSE_CALENDAR } from "@/modules/market-calendar/domain/declared-market-sessions";
import type { EarningsReport } from "@/modules/market-calendar/domain/earnings-calendar";

import {
  datasetField as field,
  decimalCell,
  type DatasetSpec,
  type Row,
} from "../domain/dataset-catalog";
import {
  withheldSources,
  type WithheldSource,
} from "../domain/owner-assistant-rights";
import { companyRef } from "../domain/record-ref";

/**
 * El dataset `calendar_events`: la agenda de `/calendario`, una fila por
 * evento —earnings de Alpha Vantage, publicaciones de EE. UU. (FRED, FOMC) y
 * de Argentina (BCRA, INDEC, Hacienda) y los feriados y cierres tempranos de
 * la NYSE—, como se conocía al leer. Una fecha movida dice la anterior.
 */
export type AgendaPublication = {
  readonly region: "us" | "ar";
  readonly title: string;
  readonly date: string;
  /** Hora de Buenos Aires, `HH:MM`; `null` si la fuente no la da. */
  readonly time: string | null;
  readonly important: boolean;
  /** El nombre que muestra la página: «FRED · BLS», «INDEC», «BCRA». */
  readonly publisher: string;
  /** La fuente del registro, o `null` si la fecha está declarada en el repo. */
  readonly sourceId: string | null;
  readonly previousDate: string | null;
};

export type CalendarEventsReading = {
  readonly at: string;
  readonly earnings: readonly (EarningsReport & {
    readonly previousDate: string | null;
  })[];
  readonly publications: readonly AgendaPublication[];
};

const EARNINGS_SOURCE = "alpha-vantage";

export const CALENDAR_EVENTS_DATASET: DatasetSpec = {
  name: "calendar_events",
  rowIs: "un evento fechado de la agenda",
  description:
    "Earnings (Alpha Vantage), publicaciones macro de EE. UU. y Argentina, y feriados y cierres tempranos de la NYSE, como se conocían al leer. Se pide con un rango de date.",
  guide: "dataset:calendar_events",
  defaultFields: [
    "date",
    "time",
    "kind",
    "region",
    "title",
    "symbol",
    "important",
  ],
  requiredFilters: ["date"],
  defaultOrder: { field: "date", direction: "asc" },
  fields: [
    field({
      name: "date",
      type: "date",
      description:
        "Día del evento. Obligatorio un rango (gte/lte) o una fecha.",
      unit: null,
      kind: "reported",
      sources: [],
    }),
    field({
      name: "time",
      type: "text",
      description:
        "Earnings: pre-market o post-market (null si no se sabe). Macro: hora de Buenos Aires. Mercado: cierre de la sesión regular en Nueva York.",
      unit: null,
      kind: "reported",
      sources: [],
    }),
    field({
      name: "kind",
      type: "enum",
      values: ["earnings", "macro", "market"],
      description:
        "earnings: reporte de una empresa; macro: una publicación económica; market: feriado o cierre temprano de la NYSE.",
      unit: null,
      kind: "reported",
      sources: [],
      groupable: true,
    }),
    field({
      name: "region",
      type: "enum",
      values: ["us", "ar"],
      description: "EE. UU. o Argentina.",
      unit: null,
      kind: "reported",
      sources: [],
      groupable: true,
    }),
    field({
      name: "title",
      type: "text",
      description: "Qué se publica o qué pasa ese día.",
      unit: null,
      kind: "reported",
      sources: [],
    }),
    field({
      name: "symbol",
      type: "text",
      description: "Ticker que reporta; null fuera de earnings.",
      unit: null,
      kind: "reported",
      sources: [],
      groupable: true,
    }),
    field({
      name: "ref",
      type: "ref",
      description: "company:<ticker> en earnings; abre la valuación si la hay.",
      unit: null,
      kind: "reported",
      sources: [],
    }),
    field({
      name: "fiscalDateEnding",
      type: "date",
      description: "Cierre del trimestre que se reporta.",
      unit: null,
      kind: "reported",
      sources: [EARNINGS_SOURCE],
    }),
    field({
      name: "epsEstimate",
      type: "decimal",
      decimals: 2,
      description: "EPS estimado por el consenso de la fuente; null sin dato.",
      unit: "currency:currency",
      kind: "estimate",
      sources: [EARNINGS_SOURCE],
    }),
    field({
      name: "currency",
      type: "text",
      description: "Moneda del estimado.",
      unit: null,
      kind: "reported",
      sources: [EARNINGS_SOURCE],
    }),
    field({
      name: "important",
      type: "boolean",
      description: "Marcado como de alta importancia en la página.",
      unit: null,
      kind: "assumption",
      sources: [],
      groupable: true,
    }),
    field({
      name: "previousDate",
      type: "date",
      description: "La fecha anterior si la fuente la movió; null si no.",
      unit: null,
      kind: "reported",
      sources: [],
    }),
    field({
      name: "publisher",
      type: "text",
      description: "Quién publica la fecha.",
      unit: null,
      kind: "reported",
      sources: [],
      groupable: true,
    }),
  ],
};

/** Las filas que el asistente puede leer y las fuentes que se retienen. */
export function calendarRows(
  reading: CalendarEventsReading,
  registry: readonly SourceRegistryEntry[],
): { readonly rows: Row[]; readonly withheld: WithheldSource[] } {
  const rows: Row[] = [];
  const withheld = new Map<string, WithheldSource>();
  const readable = (sourceId: string | null) => {
    if (sourceId === null) return true;
    const blocked = withheldSources([sourceId], registry);
    for (const item of blocked) withheld.set(item.sourceId, item);
    return blocked.length === 0;
  };
  const empty = {
    symbol: null,
    ref: null,
    fiscalDateEnding: null,
    epsEstimate: null,
    currency: null,
  };

  if (readable(EARNINGS_SOURCE))
    for (const report of reading.earnings)
      rows.push({
        date: report.date,
        time: report.time,
        kind: "earnings",
        region: "us",
        title: `Earnings ${report.symbol}`,
        symbol: report.symbol,
        ref: companyRef(report.symbol),
        fiscalDateEnding: report.fiscalDateEnding,
        epsEstimate: decimalCell(report.estimate),
        currency: report.currency,
        important: false,
        previousDate: report.previousDate,
        publisher: "Alpha Vantage",
      });

  for (const publication of reading.publications)
    if (readable(publication.sourceId))
      rows.push({
        ...empty,
        date: publication.date,
        time: publication.time,
        kind: "macro",
        region: publication.region,
        title: publication.title,
        important: publication.important,
        previousDate: publication.previousDate,
        publisher: publication.publisher,
      });

  for (const holiday of NYSE_CALENDAR.holidays)
    rows.push({
      ...empty,
      date: holiday.date,
      time: null,
      kind: "market",
      region: "us",
      title: `NYSE cerrada: ${holiday.name}`,
      important: true,
      previousDate: null,
      publisher: "NYSE",
    });
  for (const early of NYSE_CALENDAR.earlyCloses)
    rows.push({
      ...empty,
      date: early.date,
      time: early.regularClose,
      kind: "market",
      region: "us",
      title: `NYSE cierra temprano: ${early.reason}`,
      important: true,
      previousDate: null,
      publisher: "NYSE",
    });

  return { rows, withheld: [...withheld.values()] };
}
