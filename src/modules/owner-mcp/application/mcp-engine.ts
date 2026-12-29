import type { SectorDivergenceMatrix } from "@/modules/divergences/application/sector-divergence-matrix";
import type { SourceRegistryEntry } from "@/modules/ingestion/domain/source-registry-entry";
import type { SectorRiskMatrixReading } from "@/modules/metrics/application/load-sector-risk-matrix";
import { listSectors } from "@/modules/classification/domain/sector-taxonomy";
import { buenosAiresDate } from "@/modules/macro-series/domain/bcra-fx-source";
import type { DealSettingsStore } from "@/modules/real-estate/application/deal-settings-store";
import type { ThesisStore } from "@/modules/real-estate/application/thesis-store";
import type { ValuationResultReading } from "@/modules/valuation/application/read-valuation-result";
import type { ValuedCompaniesReading } from "@/modules/valuation/application/read-valued-companies";

import {
  listOrdersFor,
  requestOrderFor,
  type AssistantOrders,
} from "./wealth-orders";
import type { DatasetSpec, FieldSpec, Row } from "../domain/dataset-catalog";
import { OWNER_MCP_DATASETS_VERSION } from "../domain/dataset-catalog";
import {
  EngineError,
  SEARCH_KINDS,
  type ApplyChangeInput,
  type ChangeInput,
  type RecordView,
  type RequestOrderInput,
  type SimulateInput,
  type WriteNoteInput,
  type SearchKind,
} from "../domain/engine-inputs";
import { PORTAL_MCP_TOOLS_VERSION } from "../domain/mcp-tool-catalog";
import {
  OWNER_ASSISTANT_POLICY_VERSION,
  withheldSources,
  type WithheldSource,
} from "../domain/owner-assistant-rights";
import {
  checkQuery,
  foldText,
  runQuery,
  summaryLabel,
  type QueryFilter,
  type QueryRequest,
} from "../domain/query-data";
import { parseRecordRef, propertyRef } from "../domain/record-ref";
import {
  ARGENTINA_SERIES_DATASET,
  argentinaRows,
  readableArgentinaSeries,
  argentinaSeriesGuide,
  type ArgentinaSeriesReading,
} from "./argentina-series-dataset";
import {
  CALENDAR_EVENTS_DATASET,
  calendarRows,
  type CalendarEventsReading,
} from "./calendar-events-dataset";
import {
  COMPANIES_DATASET,
  companyRecord,
  companyRows,
} from "./companies-dataset";
import { guideIndex, guideOf, guideTopics } from "./guides";
import {
  changeEffect,
  CHANGE_VERSIONS,
  prepareChange as prepareStoredChange,
  reasonOf,
  type ChangeState,
} from "./property-changes";
import type {
  JournalProjectionInput,
  TradeProjectionInput,
} from "./journal-projection";
import {
  findProperty,
  PROPERTIES_DATASET,
  propertyDrivers,
  propertyRecord,
  type PropertiesModel,
  type PropertiesReading,
  type PropertiesTable,
} from "./properties-dataset";
import { addressScore, propertyUrlOf } from "../domain/property-search";
import {
  comparableRows,
  PROPERTY_COMPARABLES_DATASET,
} from "./property-comparables-dataset";
import {
  SECTOR_DIVERGENCE_DATASET,
  sectorDivergenceContext,
  sectorDivergenceRows,
} from "./sector-divergence-dataset";
import {
  SECTOR_RISK_DATASET,
  sectorRiskContext,
  sectorRiskRows,
} from "./sector-risk-dataset";
import {
  ASSISTANT_NOTEBOOK_VERSION,
  noteDraftSchema,
  type Note,
  type NoteDraft,
} from "@/modules/assistant-notebook/domain/assistant-notebook";

import {
  NOTES_DATASET,
  noteRecord,
  noteRows,
  predictionFieldProblem,
  resolveNotes,
} from "./notes-dataset";
import {
  companyDrivers,
  decimalText,
  simulateProperties,
  simulateValuation,
} from "./simulation";
import {
  TRADE_IDEAS_DATASET,
  tradeIdeaRows,
  type TradeIdeasReading,
} from "./trade-ideas-dataset";
import {
  TRADES_DATASET,
  tradeRecord,
  tradeRows,
  tradingStatsRecord,
} from "./trades-dataset";

import {
  SAVINGS_MOVEMENTS_DATASET,
  SAVINGS_POSITIONS_DATASET,
  SAVINGS_RETURNS_DATASET,
  savingsContext,
  savingsMovementContext,
  savingsMovementRows,
  savingsReturnRows,
  savingsRows,
  savingsUnavailable,
  type SavingsHistoryReader,
  type SavingsReader,
} from "./savings-dataset";
import {
  ACCOUNT_SOURCES,
  bondRows,
  BONDS_DATASET,
  WEALTH_DATASETS,
  WEALTH_FLOWS_DATASET,
  WEALTH_POSITIONS_DATASET,
  WEALTH_RETURNS_DATASET,
  wealthFlowRows,
  wealthPositionRows,
  wealthReturnRows,
  type WealthReaders,
} from "./wealth-datasets";
import {
  hiddenHolders,
  HOLDER_PERMISSION_OFF,
  idleCashRecord,
  wealthUnavailable,
  type RefreshResult,
} from "./wealth-records";

/**
 * El motor del MCP del owner (`portal-mcp-tools-2.0.0`, ADR 0091): lee con
 * las funciones de las páginas, una vez por pedido, y responde sobre el
 * catálogo. No escribe, no abre la red y no recalcula una corrida.
 */
export type EngineReaders = {
  readonly companies: () => Promise<ValuedCompaniesReading>;
  readonly valuation: (ticker: string) => Promise<ValuationResultReading>;
  readonly properties: () => Promise<PropertiesTable>;
  /**
   * Las casas con el modelo vivo (`F15-03`): sólo lo que recalcula —`simulate`
   * y el efecto de `prepare_change`— relee el mercado entero.
   */
  readonly propertiesModel: () => Promise<PropertiesModel>;
  /**
   * La clave del aviso guardado con alguna de esas URL canónicas (`F15-15`);
   * ausente donde no hay avisos. Nunca abre la URL.
   */
  readonly listingByUrl?: (urls: readonly string[]) => Promise<string | null>;
  /** `null` cuando el runtime no tiene la base de trading. */
  readonly journal: (() => Promise<JournalProjectionInput>) | null;
  readonly trade:
    ((ref: string) => Promise<TradeProjectionInput | null>) | null;
  readonly ideas: (() => Promise<TradeIdeasReading>) | null;
  /** `null` si no hay serie de referencia guardada. */
  readonly sectorRisk: (
    sector: string,
  ) => Promise<SectorRiskMatrixReading | null>;
  readonly sectorDivergence: (
    sector: string,
  ) => Promise<SectorDivergenceMatrix>;
  /** Sólo las series pedidas: cada una lee lo suyo (`F15-28`). */
  readonly argentina: (
    series: readonly string[],
  ) => Promise<ArgentinaSeriesReading>;
  readonly calendar: () => Promise<CalendarEventsReading>;
  /** El cuaderno (`F14-05`); `null` si el runtime no lo tiene. */
  readonly notebook: (() => Promise<readonly Note[]>) | null;
  /** El patrimonio familiar (`F16-10`); `null` donde el runtime no lo sirve. */
  readonly wealth: WealthReaders | null;
  /** Los ahorros personales (`F17-02`); `null` donde el runtime no los sirve. */
  readonly savings: SavingsReader | null;
  /** Su historia (`F17-03`); acompaña a `savings`. */
  readonly savingsHistory: SavingsHistoryReader | null;
  /** El instante del pedido: decide qué predicción venció. */
  readonly now: () => string;
  /**
   * Lo guardado contra lo que se prepara un cambio (`F14-06`): los números,
   * las tesis y las claves de barrio. Ausente, no hay cambios.
   */
  readonly propertyChanges?: (() => Promise<Omit<ChangeState, "today">>) | null;
};

/**
 * Lo único que el motor escribe (`F14-05`): una nota del asistente, después
 * de la cuota `portal-mcp-write` y su kill switch.
 */
export type EngineWriter = {
  /** Gasta una escritura del día; se cuenta al intentar. */
  readonly admit: () => Promise<"allowed" | "disabled" | "exhausted">;
  readonly appendNote: (draft: NoteDraft, writtenAt: string) => Promise<Note>;
  /** Donde se guarda un cambio aprobado (`F14-06`); sin él, no se guarda. */
  readonly changes?: {
    readonly appendSettings: DealSettingsStore["append"];
    readonly appendThesis: ThesisStore["append"];
  } | null;
};

/** Lo que un dataset leyó para un pedido. */
type DatasetRead = {
  readonly rows: Row[];
  readonly asOf?: string | null;
  /** Lo que el dataset agrega y no es una fila (un ajuste, una cobertura). */
  readonly context?: object;
  /** Filas que no salen porque su fuente no lo admite, con el motivo. */
  readonly withheldRows?: readonly object[];
};

type Provider = {
  readonly spec: DatasetSpec;
  readonly read: (filters: readonly QueryFilter[]) => Promise<DatasetRead>;
};

export const DATASETS: readonly DatasetSpec[] = [
  COMPANIES_DATASET,
  PROPERTIES_DATASET,
  PROPERTY_COMPARABLES_DATASET,
  TRADES_DATASET,
  TRADE_IDEAS_DATASET,
  SECTOR_RISK_DATASET,
  SECTOR_DIVERGENCE_DATASET,
  ARGENTINA_SERIES_DATASET,
  CALENDAR_EVENTS_DATASET,
  NOTES_DATASET,
  ...WEALTH_DATASETS,
  SAVINGS_POSITIONS_DATASET,
  SAVINGS_RETURNS_DATASET,
  SAVINGS_MOVEMENTS_DATASET,
];

const envelope = {
  catalogVersion: PORTAL_MCP_TOOLS_VERSION,
  datasetsVersion: OWNER_MCP_DATASETS_VERSION,
  rightsPolicy: OWNER_ASSISTANT_POLICY_VERSION,
} as const;

function once<T>(read: () => Promise<T>): () => Promise<T> {
  let value: Promise<T> | null = null;
  return () => (value ??= read());
}

function memo<T>(
  read: (key: string) => Promise<T>,
): (key: string) => Promise<T> {
  const values = new Map<string, Promise<T>>();
  return (key) => {
    let value = values.get(key);
    if (value === undefined) values.set(key, (value = read(key)));
    return value;
  };
}

type WithheldField = {
  readonly field: string;
  readonly sources: readonly WithheldSource[];
};

/** Los campos de un dataset que una fuente no deja llegar al asistente. */
function withheldFields(
  dataset: DatasetSpec,
  registry: readonly SourceRegistryEntry[],
): WithheldField[] {
  return dataset.fields.flatMap((field: FieldSpec) => {
    const sources = withheldSources(field.sources, registry);
    return sources.length > 0 ? [{ field: field.name, sources }] : [];
  });
}

/** Los campos que un pedido nombra, en cualquier lugar. */
function namedFields(request: QueryRequest): string[] {
  return [
    ...(request.fields ?? []),
    ...request.filters.map((filter) => filter.field),
    ...request.groupBy,
    ...request.summaries.flatMap((summary) =>
      summary.field === undefined ? [] : [summary.field],
    ),
    ...(request.orderBy === undefined ? [] : [request.orderBy.field]),
  ];
}

const tradingUnavailable = () =>
  new EngineError({
    code: "trading_unavailable",
    message: "Este portal no tiene la base de trading conectada.",
    fix: "Decí que el diario no está disponible acá; el resto del portal responde igual.",
  });

/** El sector de un pedido: un filtro sector eq, el único alcance que se lee. */
function sectorOf(filters: readonly QueryFilter[]): string {
  const sector = filters.find(
    (filter) => filter.field === "sector" && filter.op === "eq",
  );
  if (sector === undefined || typeof sector.value !== "string")
    throw new EngineError({
      code: "missing_required_filter",
      message: "La matriz se lee de a un sector: filtro sector con eq.",
      valid: listSectors().map((item) => item.code),
      fix: 'Agregá {"field":"sector","op":"eq","value":"<código>"}.',
    });
  return sector.value;
}

/** Las series que un pedido nombra con eq o in; `null` si no las acota. */
function seriesOf(filters: readonly QueryFilter[]): Set<string> | null {
  const wanted = new Set<string>();
  for (const filter of filters) {
    if (filter.field !== "series") continue;
    if (filter.op === "eq" && typeof filter.value === "string")
      wanted.add(filter.value);
    else if (filter.op === "in" && Array.isArray(filter.value))
      for (const value of filter.value) wanted.add(String(value));
    else return null;
  }
  return wanted.size === 0 ? null : wanted;
}

export function createMcpEngine(input: {
  readonly readers: EngineReaders;
  readonly registry: readonly SourceRegistryEntry[];
  /** Sin él, el MCP sólo lee. */
  readonly writer?: EngineWriter | null;
  /** Pide a IOL lo que falta (`F16-10`); sólo con el token completo. */
  readonly refreshAccounts?: (() => Promise<RefreshResult>) | null;
  /** Valida órdenes en IOL (`F16-13`); sólo con el token completo. */
  readonly orders?: AssistantOrders | null;
}) {
  const { registry, readers } = input;
  const writer = input.writer ?? null;
  const notebook = readers.notebook === null ? null : once(readers.notebook);
  const today = () => readers.now().slice(0, 10);
  const companies = once(readers.companies);
  const properties = once(readers.properties);
  const propertiesModel = once(readers.propertiesModel);
  const journal = readers.journal === null ? null : once(readers.journal);
  const ideas = readers.ideas === null ? null : once(readers.ideas);
  const sectorRisk = memo(readers.sectorRisk);
  const sectorDivergence = memo(readers.sectorDivergence);
  const argentina = memo((series) =>
    readers.argentina(series === "" ? [] : series.split(",")),
  );
  const calendar = once(readers.calendar);
  const changeState =
    readers.propertyChanges === undefined || readers.propertyChanges === null
      ? null
      : once(readers.propertyChanges);

  const requireJournal = () => {
    if (journal === null) throw tradingUnavailable();
    return journal();
  };

  const wealth = readers.wealth;
  const requireWealth = () => {
    if (wealth === null) throw wealthUnavailable();
    return wealth;
  };
  const accountHolders = once(async () => requireWealth().holders());
  const portfolio = once(async () => requireWealth().portfolio());
  const savings = once(async () => {
    if (readers.savings === null) throw savingsUnavailable();
    return readers.savings();
  });
  const savingsHistory = once(async () => {
    if (readers.savingsHistory === null) throw savingsUnavailable();
    return readers.savingsHistory();
  });
  /** Los titulares sin permiso, como filas que existen y no salen. */
  const withheldHolders = async () =>
    hiddenHolders(await accountHolders()).map((holder) => ({
      holder,
      reason: HOLDER_PERMISSION_OFF,
    }));

  const providers: readonly Provider[] = [
    {
      spec: COMPANIES_DATASET,
      read: async () => ({ rows: companyRows(await companies()) }),
    },
    {
      spec: PROPERTIES_DATASET,
      read: async () => {
        const table = await properties();
        return { rows: [...table.rows], asOf: table.now };
      },
    },
    {
      spec: PROPERTY_COMPARABLES_DATASET,
      read: async (filters) => {
        const { table, key, row } = await subjectOf(filters);
        const evidence = await table.evidence(key);
        if (evidence === null) throw evidenceNotPublished();
        return {
          rows: comparableRows({
            subject: row,
            evidence,
            rows: table.rows,
            rentals: table.rentals,
          }),
          asOf: table.now,
          context: {
            subject: row.ref,
            saleSample: evidence.saleModel?.n ?? null,
            rentSample: evidence.rentModel?.n ?? null,
            note: "Son precios pedidos, no ventas cerradas. La casa y sus avisos repetidos no están; possibleDuplicate marca una que podría ser la misma.",
          },
        };
      },
    },
    {
      spec: TRADES_DATASET,
      read: async () => {
        const reading = await requireJournal();
        return {
          rows: tradeRows(reading),
          asOf: reading.lastSyncAt,
          context: {
            account: reading.account,
            historyFrom: reading.historyFrom,
            unread: reading.unread,
          },
        };
      },
    },
    {
      spec: TRADE_IDEAS_DATASET,
      read: async () => {
        if (ideas === null) throw tradingUnavailable();
        return { rows: tradeIdeaRows(await ideas()) };
      },
    },
    {
      spec: SECTOR_RISK_DATASET,
      read: async (filters) => {
        const sector = sectorOf(filters);
        const reading = await sectorRisk(sector);
        if (reading === null)
          throw new EngineError({
            code: "no_reference_series",
            message:
              "No hay serie de referencia (^SP500TR) guardada: sin ella no hay matriz.",
            fix: "Decí que la matriz no está disponible; se arma al abrir /sectores en el portal.",
          });
        return {
          rows: sectorRiskRows(reading),
          asOf: reading.matrix.asOf,
          context: sectorRiskContext(reading),
        };
      },
    },
    {
      spec: SECTOR_DIVERGENCE_DATASET,
      read: async (filters) => {
        const matrix = await sectorDivergence(sectorOf(filters));
        return {
          rows: sectorDivergenceRows(matrix),
          asOf: matrix.knownAt,
          context: sectorDivergenceContext(matrix),
        };
      },
    },
    {
      spec: ARGENTINA_SERIES_DATASET,
      read: async (filters) => {
        const wanted = seriesOf(filters);
        const reading = await argentina(
          readableArgentinaSeries(wanted, registry).join(","),
        );
        const { rows, withheld } = argentinaRows(reading, wanted, registry);
        return { rows, asOf: reading.readAt, withheldRows: withheld };
      },
    },
    {
      spec: CALENDAR_EVENTS_DATASET,
      read: async () => {
        const reading = await calendar();
        const { rows, withheld } = calendarRows(reading, registry);
        return {
          rows,
          asOf: reading.at,
          withheldRows: withheld.map((source) => ({ sources: [source] })),
        };
      },
    },
    {
      spec: NOTES_DATASET,
      read: async () => ({
        rows: noteRows(await resolvedNotes()),
        asOf: readers.now(),
      }),
    },
    {
      spec: SAVINGS_POSITIONS_DATASET,
      read: async () => {
        const reading = await savings();
        return {
          rows: savingsRows(reading),
          asOf: reading?.on ?? null,
          context: savingsContext(reading, readers.now()),
        };
      },
    },
    {
      spec: SAVINGS_RETURNS_DATASET,
      read: async () => {
        const reading = await savingsHistory();
        return {
          rows: savingsReturnRows(reading),
          asOf: reading.returns.ok ? reading.returns.returns.to : null,
        };
      },
    },
    {
      spec: SAVINGS_MOVEMENTS_DATASET,
      read: async () => {
        const reading = await savingsHistory();
        return {
          rows: savingsMovementRows(reading),
          asOf: reading.coverage?.to ?? null,
          context: savingsMovementContext(reading),
        };
      },
    },
    {
      spec: WEALTH_POSITIONS_DATASET,
      read: async () => {
        const [reading, withheldRows] = await Promise.all([
          portfolio(),
          withheldHolders(),
        ]);
        return {
          rows: wealthPositionRows(reading),
          withheldRows,
          context: {
            mep: reading.rate,
            unread: reading.missing,
            accounts: reading.accounts.map(({ name, capturedAt }) => ({
              holder: name,
              readAt: capturedAt,
            })),
          },
        };
      },
    },
    {
      spec: WEALTH_FLOWS_DATASET,
      read: async () => {
        const [reading, withheldRows] = await Promise.all([
          requireWealth().flows(),
          withheldHolders(),
        ]);
        return {
          rows: wealthFlowRows(reading),
          asOf: reading.on,
          withheldRows,
          context: { withoutPayments: reading.withoutPayments },
        };
      },
    },
    {
      spec: WEALTH_RETURNS_DATASET,
      read: async (filters) => {
        const currency = filters.find(
          ({ field, op }) => field === "currency" && op === "eq",
        )?.value;
        if (currency !== "USD" && currency !== "ARS")
          throw new EngineError({
            code: "missing_required_filter",
            message: "El rendimiento se lee de a una moneda.",
            valid: ["USD", "ARS"],
            fix: 'Agregá {"field":"currency","op":"eq","value":"USD"}.',
          });
        const [readings, withheldRows] = await Promise.all([
          requireWealth().returns(currency),
          withheldHolders(),
        ]);
        return {
          // Con alguien afuera, «Juntos» no sería la familia: no sale.
          rows: wealthReturnRows(
            currency,
            readings.filter(
              ({ holder }) => holder !== null || withheldRows.length === 0,
            ),
          ),
          withheldRows,
        };
      },
    },
    {
      spec: BONDS_DATASET,
      read: async () => {
        const catalog = await requireWealth().bonds();
        return {
          rows: bondRows(catalog),
          asOf: catalog?.session ?? null,
          context: {
            settlesOn: catalog?.settlesOn ?? null,
            indexMissing: catalog?.indexMissing ?? false,
            note:
              catalog === null
                ? "Todavía no se leyó un panel de precios: se carga al conectar la renta fija en Configuración → Patrimonio."
                : "Son precios de esa rueda, no de ahora.",
          },
        };
      },
    },
  ];

  /** La clave de la casa de un aviso: la suya, o la de su aviso principal. */
  const homeKey = (table: PropertiesTable, key: string) =>
    Object.hasOwn(table.aliases, key) ? table.aliases[key] : key;

  const evidenceNotPublished = () =>
    new EngineError({
      code: "evidence_not_published",
      message:
        "La última evaluación es anterior a esta función y no guardó la evidencia de cada casa.",
      fix: "Se rehace sola al consultar inmuebles: repetí el pedido en un par de minutos.",
    });

  /** La casa que nombra el filtro `subject` de un pedido de comparables. */
  async function subjectOf(filters: readonly QueryFilter[]) {
    const filter = filters.find(
      (item) => item.field === "subject" && item.op === "eq",
    );
    const parsed =
      typeof filter?.value === "string" ? parseRecordRef(filter.value) : null;
    if (parsed === null || parsed.kind !== "property")
      throw new EngineError({
        code: "missing_required_filter",
        message:
          "Los comparables se leen de a una casa: filtro subject con eq.",
        valid: ["property:<portal>.<código>"],
        fix: 'Agregá {"field":"subject","op":"eq","value":"property:<portal>.<código>"}.',
      });
    const table = await properties();
    const key = homeKey(table, parsed.key);
    const row = table.rows.find((item) => item.ref === propertyRef(key));
    if (row === undefined)
      throw new EngineError({
        code: "not_found",
        message: `El portal no tiene en venta ${parsed.key}.`,
        fix: "Buscala con search por dirección, código o enlace.",
      });
    if (key !== parsed.key)
      throw new EngineError({
        code: "duplicate_listing",
        message: `${parsed.key} es otro aviso de la casa ${key}.`,
        valid: [propertyRef(key)],
        fix: `Repetí el pedido con subject ${propertyRef(key)}.`,
      });
    return { table, key, row };
  }

  const notebookUnavailable = () =>
    new EngineError({
      code: "notebook_unavailable",
      message: "Este portal no tiene el cuaderno disponible.",
      fix: "Decí que el cuaderno no está disponible acá; el resto del portal responde igual.",
    });

  /** Las notas con sus predicciones vencidas resueltas contra lo guardado. */
  async function resolvedNotes() {
    if (notebook === null) throw notebookUnavailable();
    return resolveNotes(
      await notebook(),
      async (dataset) => (await providerOf(dataset).read([])).rows,
      today(),
    );
  }

  function providerOf(name: string): Provider {
    const provider = providers.find((item) => item.spec.name === name);
    if (provider === undefined)
      throw new EngineError({
        code: "unknown_dataset",
        message: `No hay un dataset ${name}.`,
        valid: DATASETS.map((item) => item.name),
        fix: "Usá uno de los datasets de valid; sus campos están en get_guide dataset:<nombre>.",
      });
    return provider;
  }

  async function overview() {
    const area = async <T>(read: () => Promise<T>) => {
      try {
        return await read();
      } catch (error) {
        if (error instanceof EngineError)
          return { status: "unavailable" as const, reason: error.code };
        console.error(
          "mcp overview area failed",
          error instanceof Error ? error.name : typeof error,
        );
        return { status: "unavailable" as const, reason: "read_failed" };
      }
    };

    const companyArea = await area(async () => {
      const rows = companyRows(await companies());
      const count = (predicate: (row: Row) => boolean) =>
        rows.filter(predicate).length;
      return {
        status: "available" as const,
        dataset: "companies",
        rows: rows.length,
        latestAsOf:
          rows
            .map((row) => String(row.asOf))
            .sort()
            .at(-1) ?? null,
        toReview: {
          rejected: count((row) => row.status === "rejected"),
          requiresReview: count((row) => row.requiresReview === true),
          experimental: count((row) => row.experimental === true),
          withoutPriceComparison: count((row) => row.priceToValue === null),
        },
      };
    });
    const propertyArea = await area(async () => {
      const reading = await properties();
      const { rows } = reading;
      const verdicts = Object.fromEntries(
        ["passes", "almost", "no", "none"].map((verdict) => [
          verdict,
          rows.filter((row) => row.verdict === verdict).length,
        ]),
      );
      const weekAgo = new Date(Date.parse(reading.now) - 7 * 86_400_000)
        .toISOString()
        .slice(0, 10);
      return {
        status: "available" as const,
        dataset: "properties",
        asOf: reading.now,
        rows: rows.length,
        withBand: rows.filter((row) => row.ranked === true).length,
        verdicts,
        priceCutsLast7Days: rows.filter(
          (row) =>
            row.lastPriceCutAt !== null &&
            String(row.lastPriceCutAt) >= weekAgo,
        ).length,
      };
    });
    const tradingArea = await area(async () => {
      const reading = await requireJournal();
      const rows = tradeRows(reading);
      return {
        status: "available" as const,
        dataset: "trades",
        lastSyncAt: reading.lastSyncAt,
        historyFrom: reading.historyFrom,
        closed: rows.filter((row) => row.status === "closed").length,
        open: rows
          .filter((row) => row.status === "open")
          .map((row) => row.symbol),
        withoutStop: rows.filter((row) => row.rReason === "no_planned_stop")
          .length,
        statsRecord: "stats:trading",
      };
    });
    const calendarArea = await area(async () => {
      const reading = await calendar();
      const today = reading.at.slice(0, 10);
      const inWeek = new Date(Date.parse(reading.at) + 7 * 86_400_000)
        .toISOString()
        .slice(0, 10);
      const rows = calendarRows(reading, registry).rows.filter(
        (row) => String(row.date) >= today && String(row.date) <= inWeek,
      );
      return {
        status: "available" as const,
        dataset: "calendar_events",
        nextSevenDays: {
          from: today,
          to: inWeek,
          earnings: rows.filter((row) => row.kind === "earnings").length,
          macroImportant: rows.filter(
            (row) => row.kind === "macro" && row.important === true,
          ).length,
          market: rows.filter((row) => row.kind === "market").length,
        },
      };
    });

    const notebookArea = await area(async () => {
      const notes = await resolvedNotes();
      const active = notes.filter((note) => !note.archived);
      return {
        status: "available" as const,
        dataset: "notes",
        rows: notes.length,
        active: active.length,
        openQuestions: active.filter((note) => note.kind === "open_question")
          .length,
        pendingPredictions: active.filter(
          (note) => note.resolution?.status === "pending",
        ).length,
        duePredictions: active
          .filter(
            (note) =>
              note.resolution !== null && note.resolution.status !== "pending",
          )
          .slice(0, 10)
          .map((note) => ({
            ref: `note:${note.number}`,
            subject: note.subject,
            resolution: note.resolution!.status,
          })),
      };
    });

    const wealthArea = await area(async () => {
      const holders = await accountHolders();
      const reading = await portfolio();
      return {
        status: "available" as const,
        datasets: WEALTH_DATASETS.map(({ name }) => name),
        records: ["wealth:cash"],
        holders: holders.map(({ label, allowed, connection }) =>
          allowed
            ? {
                holder: label,
                connection,
                readAt:
                  reading.accounts.find(({ name }) => name === label)
                    ?.capturedAt ?? null,
              }
            : { holder: label, withheld: HOLDER_PERMISSION_OFF },
        ),
        note: "Los titulares salen como Titular A, B…; nunca pidas ni supongas un nombre.",
      };
    });

    const savingsArea = await area(async () => {
      const reading = await savings();
      return {
        status: "available" as const,
        datasets: [
          SAVINGS_POSITIONS_DATASET.name,
          SAVINGS_RETURNS_DATASET.name,
          SAVINGS_MOVEMENTS_DATASET.name,
        ],
        ...savingsContext(reading, readers.now()),
      };
    });

    return {
      ...envelope,
      areas: {
        companies: companyArea,
        properties: propertyArea,
        trading: tradingArea,
        calendar: calendarArea,
        notebook: notebookArea,
        wealth: wealthArea,
        savings: savingsArea,
        sectors: {
          status: "on_request" as const,
          datasets: ["sector_risk", "sector_divergence"],
          sectors: listSectors(),
          note: "Se leen de a un sector, con filtro sector eq.",
        },
        argentina: {
          status: "on_request" as const,
          dataset: "argentina_series",
          note: "Se lee con series y un rango de date; la lista está en get_guide dataset:argentina_series.",
        },
      },
      datasets: DATASETS.map((dataset) => ({
        name: dataset.name,
        rowIs: dataset.rowIs,
        guide: dataset.guide,
        requiredFilters: dataset.requiredFilters,
        withheld: withheldFields(dataset, registry),
      })),
      guides: guideTopics(DATASETS),
      nextSteps: [
        "get_guide dataset:<nombre> para los campos antes de query_data.",
        "search para pasar de un nombre a una referencia.",
      ],
    };
  }

  async function guide(topic: string | undefined) {
    if (topic === undefined)
      return { ...envelope, topics: guideIndex(DATASETS) };
    let parameters: PropertiesReading["parameters"] | null = null;
    if (topic === "property:parameters") {
      try {
        parameters = (await properties()).parameters;
      } catch {
        parameters = null;
      }
    }
    let theses: { theses: ChangeState["theses"]; barrios: string[] } | null =
      null;
    if (topic === "property:theses" && changeState !== null) {
      try {
        const state = await changeState();
        theses = { theses: state.theses, barrios: [...state.barrios].sort() };
      } catch {
        theses = null;
      }
    }
    const found = guideOf(topic, { datasets: DATASETS, parameters, theses });
    if (found === null)
      throw new EngineError({
        code: "unknown_topic",
        message: `No hay una guía ${topic}.`,
        valid: guideTopics(DATASETS),
        fix: "Pedí get_guide sin topic para la lista con qué responde cada una.",
      });
    const extra =
      topic === ARGENTINA_SERIES_DATASET.guide
        ? { series: argentinaSeriesGuide(registry) }
        : topic === SECTOR_RISK_DATASET.guide ||
            topic === SECTOR_DIVERGENCE_DATASET.guide
          ? { sectors: listSectors() }
          : {};
    return {
      ...envelope,
      ...(topic === "property:parameters" && parameters === null
        ? { warnings: ["parameters_unread: se muestran los del portal"] }
        : {}),
      ...(topic === "property:theses" && theses === null
        ? { warnings: ["theses_unread: no se pudieron leer las tesis"] }
        : {}),
      guide: { ...found, ...extra },
    };
  }

  /**
   * La casa de un enlace o de un código de aviso repetido. Un aviso guardado
   * que no está en venta se dice; un portal que el owner no captura, también.
   */
  async function linkedHome(table: PropertiesTable, text: string) {
    const refOf = (key: string) => {
      const ref = propertyRef(homeKey(table, key));
      return table.rows.some((row) => row.ref === ref) ? ref : null;
    };
    const url = propertyUrlOf(text);
    if (url === null) {
      const code = text.trim();
      const alias = Object.keys(table.aliases).find(
        (key) => key === code || key.slice(key.indexOf(".") + 1) === code,
      );
      return { ref: alias === undefined ? null : refOf(alias), note: null };
    }
    if (url.kind === "unknown_portal")
      return { ref: null, note: `portal_not_captured (${url.host})` };
    const key =
      url.kind === "key"
        ? url.key
        : ((await readers.listingByUrl?.(url.urls)) ?? null);
    if (key === null) return { ref: null, note: "url_not_stored" };
    const ref = refOf(key);
    return {
      ref,
      note:
        ref !== null
          ? null
          : url.kind === "key"
            ? "url_not_for_sale_or_not_stored"
            : "stored_but_not_for_sale",
    };
  }

  async function search(request: {
    readonly text: string;
    readonly kinds?: readonly SearchKind[];
    readonly limit: number;
  }) {
    const needle = foldText(request.text);
    const kinds = new Set(request.kinds ?? SEARCH_KINDS);
    type Hit = {
      readonly ref: string;
      readonly kind: SearchKind;
      readonly label: string;
      readonly detail: string | null;
      readonly score: number;
    };
    const hits: Hit[] = [];
    const scoreOf = (values: readonly (string | null)[]) => {
      let best = 0;
      for (const value of values) {
        if (value === null) continue;
        const folded = foldText(value);
        if (folded === needle) best = Math.max(best, 100);
        else if (folded.startsWith(needle)) best = Math.max(best, 80);
        else if (folded.includes(needle)) best = Math.max(best, 50);
      }
      return best;
    };
    const withheld: WithheldField[] = [];
    const unavailable: string[] = [];

    if (kinds.has("company")) {
      for (const row of companyRows(await companies())) {
        const score = scoreOf([
          row.ticker as string,
          row.legalName as string | null,
        ]);
        if (score > 0)
          hits.push({
            ref: String(row.ref),
            kind: "company",
            label: `${row.ticker} · ${row.legalName ?? ""}`.trim(),
            detail: `${row.method} · ${row.status} · ${row.asOf}`,
            score,
          });
      }
    }
    if (kinds.has("property")) {
      const blocked = withheldSources(
        PROPERTIES_DATASET.fields[0].sources,
        registry,
      );
      if (blocked.length > 0)
        withheld.push({ field: "properties", sources: blocked });
      else {
        const table = await properties();
        const found = await linkedHome(table, request.text);
        if (found.note !== null) unavailable.push(`property: ${found.note}`);
        for (const row of table.rows) {
          const named = scoreOf([
            row.code as string,
            row.barrioName as string | null,
            row.barrio as string | null,
          ]);
          const score = Math.max(
            row.ref === found.ref ? 100 : 0,
            named === 50 ? 40 : named,
            addressScore(
              request.text,
              row.address as string | null,
              row.barrioName as string | null,
            ),
          );
          if (score > 0)
            hits.push({
              ref: String(row.ref),
              kind: "property",
              label: [
                row.address ?? row.code,
                row.propertyType,
                row.barrioName ?? row.barrio ?? "sin barrio",
              ].join(" · "),
              detail:
                [
                  row.priceUsd === null ? null : `USD ${row.priceUsd}`,
                  row.areaM2 === null ? null : `${row.areaM2} m²`,
                  row.bedrooms === null ? null : `${row.bedrooms} dorm.`,
                  row.verdict ?? "sin veredicto",
                ]
                  .filter((part) => part !== null)
                  .join(" · ") || null,
              score,
            });
        }
      }
    }
    if (kinds.has("trade")) {
      if (journal === null) unavailable.push("trade: trading_unavailable");
      else
        for (const row of tradeRows(await journal())) {
          const score = scoreOf([row.symbol as string]);
          if (score > 0 && row.ref !== null)
            hits.push({
              ref: String(row.ref),
              kind: "trade",
              label: `${row.symbol} · ${row.openedOn} · ${row.book}`,
              detail: `${row.status}${row.realizedPnl === null ? "" : ` · ${Number(row.realizedPnl).toFixed(2)} ${row.currency}`}`,
              score: Math.min(score, 70),
            });
        }
    }
    if (kinds.has("note")) {
      if (notebook === null) unavailable.push("note: notebook_unavailable");
      else
        for (const note of await notebook()) {
          const score = scoreOf([note.subject, note.text]);
          if (score > 0)
            hits.push({
              ref: `note:${note.number}`,
              kind: "note",
              label: `note:${note.number} · ${note.kind} · ${note.subject}`,
              detail: note.text.slice(0, 160),
              score: Math.min(score, 75),
            });
        }
    }
    if (kinds.has("guide")) {
      for (const entry of guideIndex(DATASETS)) {
        const score = scoreOf([entry.topic, entry.title, entry.answers]);
        if (score > 0)
          hits.push({
            ref: `guide:${entry.topic}`,
            kind: "guide",
            label: entry.title,
            detail: entry.answers,
            score: Math.min(score, 60),
          });
      }
    }

    const ordered = hits
      .map((hit, index) => ({ hit, index }))
      .sort((a, b) => b.hit.score - a.hit.score || a.index - b.index)
      .map(({ hit }) => hit);
    return {
      ...envelope,
      text: request.text,
      total: ordered.length,
      columns: ["ref", "kind", "label", "detail"],
      rows: ordered
        .slice(0, request.limit)
        .map((hit) => [hit.ref, hit.kind, hit.label, hit.detail]),
      withheld,
      ...(unavailable.length > 0 ? { unavailable } : {}),
      hint:
        ordered.length === 0
          ? "Sin resultados: probá con menos texto, el ticker o el código, o query_data con contains."
          : "Abrí una ref con get_record; una guía con get_guide.",
    };
  }

  async function query(request: QueryRequest) {
    const provider = providerOf(request.dataset);
    const dataset = provider.spec;
    const withheld = withheldFields(dataset, registry);
    const blocked = new Set(withheld.map((item) => item.field));
    const used = namedFields(request)
      .map((name) =>
        name.includes("(") ? name.slice(name.indexOf("(") + 1, -1) : name,
      )
      .filter((name) => blocked.has(name));
    if (used.length > 0)
      throw new EngineError({
        code: "withheld",
        message: `${[...new Set(used)].join(", ")} no llega al asistente por los derechos de su fuente.`,
        valid: dataset.fields
          .map((field) => field.name)
          .filter((name) => !blocked.has(name)),
        fix: "Pedí sin esos campos; el motivo está en withheld de get_overview.",
      });

    const effective: QueryRequest =
      request.fields === undefined && blocked.size > 0
        ? {
            ...request,
            fields: dataset.defaultFields.filter((name) => !blocked.has(name)),
          }
        : request;
    const fixOf = (code: string, field: string | null) =>
      code === "cursor_stale" || code === "cursor_invalid"
        ? "Repetí el pedido sin cursor."
        : code === "missing_required_filter"
          ? `Agregá el filtro que falta; los valores están en get_guide ${dataset.guide}.`
          : `Corregí ${field ?? "el pedido"} con un valor de valid; los campos están en get_guide ${dataset.guide}.`;

    // Validar antes de leer: un sector o una serie cuestan transferencia.
    const invalid = checkQuery(dataset, effective);
    if (invalid !== null)
      throw new EngineError({
        code: invalid.code,
        message: invalid.message,
        valid: invalid.valid,
        fix: fixOf(invalid.code, invalid.field),
      });

    const read = await provider.read(effective.filters);
    const outcome = runQuery(dataset, read.rows, effective);
    if (!outcome.ok)
      throw new EngineError({
        code: outcome.error.code,
        message: outcome.error.message,
        valid: outcome.error.valid,
        fix: fixOf(outcome.error.code, outcome.error.field),
      });
    return {
      ...envelope,
      ...outcome.result,
      ...(read.asOf === undefined || read.asOf === null
        ? {}
        : { asOf: read.asOf }),
      ...(read.context === undefined ? {} : { context: read.context }),
      summaryLabels: request.summaries.map(summaryLabel),
      withheld,
      ...(read.withheldRows !== undefined && read.withheldRows.length > 0
        ? {
            withheldRows: read.withheldRows,
            withheldNote:
              "Esas filas existen en el portal pero no pueden llegar al asistente, por su fuente o porque el titular no dio permiso (reason): decilo así, sin estimarlas ni completar un total.",
          }
        : {}),
    };
  }

  async function record(ref: string, view: RecordView) {
    const parsed = parseRecordRef(ref);
    if (parsed === null)
      throw new EngineError({
        code: "invalid_ref",
        message: `${ref} no es una referencia que el portal sepa abrir.`,
        valid: [
          "company:<ticker>",
          "property:<portal>.<código>",
          "trade:<ref>",
          "stats:trading",
          "note:<número>",
          "wealth:cash",
        ],
        fix: "Buscala con search o query_data, que devuelven ref.",
      });
    if (
      view === "drivers" &&
      parsed.kind !== "company" &&
      parsed.kind !== "property"
    )
      throw new EngineError({
        code: "view_not_applicable",
        message: "La vista drivers es de una valuación o de una casa.",
        valid: ["summary", "full", "evidence"],
        fix: "Pedí drivers sobre company:<ticker> o property:<portal>.<código>.",
      });
    switch (parsed.kind) {
      case "company": {
        const reading = await readers.valuation(parsed.ticker);
        if (reading.state === "not_requested")
          throw new EngineError({
            code: "not_found",
            message: `El portal no tiene una valuación de ${parsed.ticker}.`,
            fix: "No hay dato: decilo así. search con kinds company lista las valuadas.",
          });
        if (view === "drivers")
          return { ...envelope, ...companyDrivers(reading, registry) };
        return { ...envelope, ...companyRecord(reading, view, registry) };
      }
      case "property": {
        const table = await properties();
        const key = homeKey(table, parsed.key);
        const reading = await table.record(key);
        const item = reading === null ? null : findProperty(reading, key);
        if (reading === null || item === null)
          throw new EngineError({
            code: "not_found",
            message: `El portal no tiene en venta ${parsed.key}.`,
            fix: "Puede haberse vendido o no ser una venta; buscá por dirección, código o enlace con search.",
          });
        if (view === "drivers")
          return { ...envelope, ...propertyDrivers(reading, item, registry) };
        return {
          ...envelope,
          ...propertyRecord(
            reading,
            item,
            view,
            registry,
            view === "summary" ? null : await table.evidence(key),
          ),
        };
      }
      case "trade": {
        if (readers.trade === null) throw tradingUnavailable();
        const reading = await readers.trade(parsed.ref);
        if (reading === null)
          throw new EngineError({
            code: "not_found",
            message: `El diario no tiene el trade ${parsed.ref}.`,
            fix: "Buscalo con query_data sobre trades (filtro symbol), que devuelve ref.",
          });
        return { ...envelope, ...tradeRecord(reading, registry) };
      }
      case "note": {
        const note = (await resolvedNotes()).find(
          (item) => item.number === parsed.number,
        );
        if (note === undefined)
          throw new EngineError({
            code: "not_found",
            message: `El cuaderno no tiene la nota ${parsed.number}.`,
            fix: "Buscala con search kinds note o query_data sobre notes.",
          });
        return { ...envelope, ...noteRecord(note) };
      }
      case "wealth":
        return {
          ...envelope,
          ...(await idleCashRecord(requireWealth(), registry)),
        };
      case "stats":
        return {
          ...envelope,
          ...tradingStatsRecord(await requireJournal(), registry),
        };
    }
  }

  /**
   * `simulate` (`F14-04`): el motor de la página con otros supuestos. Lee lo
   * mismo que get_record o query_data y no escribe.
   */
  async function simulate(request: SimulateInput) {
    if (request.model === "valuation") {
      const parsed =
        request.ref === undefined ? null : parseRecordRef(request.ref);
      if (parsed === null || parsed.kind !== "company")
        throw new EngineError({
          code: "invalid_ref",
          message: "Una simulación de valuación necesita ref company:<ticker>.",
          valid: ["company:<ticker>"],
          fix: "Buscá la empresa con search y pasá su ref.",
        });
      return {
        ...envelope,
        ...simulateValuation(
          await readers.valuation(parsed.ticker),
          request.scenarios,
          registry,
        ),
      };
    }
    if (request.ref !== undefined)
      throw new EngineError({
        code: "invalid_ref",
        message: "Sólo una simulación de valuación lleva ref.",
        fix: "Sacá ref y repetí el pedido.",
      });
    return {
      ...envelope,
      ...simulateProperties(
        await propertiesModel(),
        request.scenarios,
        registry,
      ),
    };
  }

  /**
   * `refresh_accounts` (`F16-10`): pide a IOL lo que la página pediría al abrirse.
   * Sólo lee las cuentas; cada cuánto lo decide la frescura del portal.
   */
  async function refreshAccounts() {
    const refresh = input.refreshAccounts ?? null;
    if (refresh === null) throw wealthUnavailable();
    const withheld = withheldSources(ACCOUNT_SOURCES, registry);
    if (withheld.length > 0) return { ...envelope, withheld };
    const result = await refresh();
    return {
      ...envelope,
      ...result,
      nextStep: {
        up_to_date:
          "Listo: consultá los datasets. Lo que figura en failures quedó con la lectura anterior.",
        in_progress: "Quedan partes por leer: volvé a llamar refresh_accounts.",
        busy: "Otra lectura está en curso: esperá un minuto y volvé a llamar.",
        no_connection:
          "Ninguna cuenta está conectada: decile al owner que la conecte en Configuración → Patrimonio.",
      }[result.state],
    };
  }

  const orderSources = () =>
    withheldSources([...ACCOUNT_SOURCES, "iol-mcp-orders"], registry);

  /** `request_order` (`F16-13`): valida en IOL y devuelve el enlace; no manda nada. */
  async function requestOrder(request: RequestOrderInput) {
    const withheld = orderSources();
    return withheld.length > 0
      ? { ...envelope, withheld }
      : {
          ...envelope,
          ...(await requestOrderFor(input.orders ?? null, request)),
        };
  }

  /** `list_orders` (`F16-13`): lo pedido y lo que IOL tiene cargado. */
  async function listOrders(holder: string) {
    const withheld = orderSources();
    return withheld.length > 0
      ? { ...envelope, withheld }
      : { ...envelope, ...(await listOrdersFor(input.orders ?? null, holder)) };
  }

  /**
   * `write_note` (`F14-05`): agrega una nota del asistente. Valida antes de
   * gastar la cuota; nunca edita ni borra.
   */
  async function writeNote(request: WriteNoteInput) {
    if (writer === null || notebook === null) throw notebookUnavailable();
    const prediction =
      request.prediction === undefined
        ? null
        : {
            field: request.prediction.field,
            operator: request.prediction.operator,
            value: decimalText(request.prediction.value),
            dueOn: request.prediction.dueOn,
          };
    if (prediction !== null) {
      if (request.kind !== "hypothesis")
        throw new EngineError({
          code: "prediction_needs_hypothesis",
          message: "Sólo una hipótesis lleva predicción.",
          valid: ["hypothesis"],
          fix: "Escribila como kind hypothesis o sacá prediction.",
        });
      const problem = predictionFieldProblem(
        request.subject,
        prediction.field,
        DATASETS,
      );
      if (problem !== null)
        throw new EngineError({
          code: "invalid_prediction",
          message: problem,
          fix: "Elegí un campo numérico del dataset del sujeto.",
        });
      if (prediction.dueOn <= today())
        throw new EngineError({
          code: "invalid_prediction",
          message: `La predicción vence el ${prediction.dueOn}: tiene que ser después de hoy (${today()}).`,
          fix: "Poné una fecha futura en dueOn.",
        });
    }
    const draft = noteDraftSchema.safeParse({
      kind: request.kind,
      subject: request.subject,
      text: request.text,
      evidence: request.evidence,
      author: "assistant",
      prediction,
    });
    if (!draft.success)
      throw new EngineError({
        code: "invalid_note",
        message: "La nota no cumple el formato del cuaderno.",
        valid: draft.error.issues.map(
          (issue) => `${issue.path.join(".") || "nota"}: ${issue.message}`,
        ),
        fix: "Texto plano sin caracteres de control; sujeto y evidencia como referencias.",
      });

    const verdict = await writer.admit();
    if (verdict !== "allowed")
      throw new EngineError({
        code:
          verdict === "disabled" ? "writes_disabled" : "write_budget_exhausted",
        message:
          verdict === "disabled"
            ? "El owner apagó las escrituras del MCP: hoy sólo lee."
            : "Se usaron las escrituras del día del MCP.",
        fix: "No se anotó nada: decilo y seguí respondiendo sin anotar.",
      });
    const note = await writer.appendNote(draft.data, readers.now());
    return {
      ...envelope,
      notebookVersion: ASSISTANT_NOTEBOOK_VERSION,
      written: noteRecord({
        ...note,
        resolution:
          note.prediction === null
            ? null
            : { status: "pending", dueOn: note.prediction.dueOn },
      }),
      notice: "Anotado en el cuaderno; el owner lo lee y archiva en /cuaderno.",
    };
  }

  const changesUnavailable = () =>
    new EngineError({
      code: "changes_unavailable",
      message: "Este portal no acepta cambios por el MCP.",
      fix: "Decile al owner que lo cambie en /configuracion/inmuebles o en /inmuebles/hoy.",
    });

  /** Lo guardado ahora, con el día de Buenos Aires del pedido. */
  async function currentChangeState(): Promise<ChangeState> {
    if (changeState === null) throw changesUnavailable();
    return { ...(await changeState()), today: buenosAiresDate(readers.now()) };
  }

  /**
   * `prepare_change` (`F14-06`): valida y calcula, no guarda. Devuelve lo que
   * `apply_change` tiene que recibir para guardar exactamente esto.
   */
  async function prepareChange(change: ChangeInput) {
    const state = await currentChangeState();
    const prepared = prepareStoredChange(change, state);
    return {
      ...envelope,
      versions: CHANGE_VERSIONS,
      stored: false,
      change,
      revision: prepared.revision,
      previewHash: prepared.previewHash,
      diff: prepared.diff,
      effect: changeEffect(prepared, state, await propertiesModel(), registry),
      nextStep:
        "Mostrale al owner diff y effect. Si lo aprueba, apply_change con este mismo change, reason, revision y previewHash; Claude Code le va a pedir permiso. Sin el owner, no lo apliques.",
    };
  }

  /**
   * `apply_change` (`F14-06`): vuelve a preparar contra lo guardado ahora y
   * guarda sólo si sale la misma vista previa. Valida antes de gastar la cuota.
   */
  async function applyChange(request: ApplyChangeInput) {
    const sink = writer?.changes ?? null;
    if (writer === null || sink === null) throw changesUnavailable();
    const reason = reasonOf(request.reason);
    const state = await currentChangeState();
    const stale = () =>
      new EngineError({
        code: "stale_preview",
        message:
          "La vista previa ya no corresponde: cambió lo guardado o el cambio no es el que se mostró. No se guardó nada.",
        fix: "Volvé a llamar prepare_change, mostrale al owner el resultado y aplicá ése.",
      });
    let prepared;
    try {
      prepared = prepareStoredChange(request.change, state);
    } catch (error) {
      if (error instanceof EngineError && error.code === "no_change")
        throw stale();
      throw error;
    }
    if (
      prepared.revision !== request.revision ||
      prepared.previewHash !== request.previewHash
    )
      throw stale();

    const verdict = await writer.admit();
    if (verdict !== "allowed")
      throw new EngineError({
        code:
          verdict === "disabled" ? "writes_disabled" : "write_budget_exhausted",
        message:
          verdict === "disabled"
            ? "El owner apagó las escrituras del MCP: hoy sólo lee."
            : "Se usaron las escrituras del día del MCP.",
        fix: "No se guardó nada: decilo y dejá la propuesta para que el owner la haga en su página.",
      });

    const at = readers.now();
    const { write } = prepared;
    if (write.kind === "property_settings") {
      const result = await sink.appendSettings(
        write.baseRevision,
        write.settings,
        at,
        {
          author: "assistant",
          reason,
          basis: write.basis,
          undoesRevision: null,
        },
      );
      if (result !== "recorded") throw stale();
      return {
        ...envelope,
        versions: CHANGE_VERSIONS,
        applied: {
          kind: write.kind,
          revision: `settings:${write.baseRevision + 1}`,
          diff: prepared.diff,
        },
        undo: "El owner lo deshace con «Deshacer» en /configuracion/inmuebles, o se prepara otro cambio con los valores de antes.",
      };
    }
    const result = await sink.appendThesis(
      write.thesisId,
      write.definition,
      at,
      {
        provenance: {
          author: "assistant",
          reason,
          basis: null,
          undoesRevision: null,
        },
        baseRevision: write.baseRevision,
      },
    );
    if (result.result !== "recorded") throw stale();
    return {
      ...envelope,
      versions: CHANGE_VERSIONS,
      applied: {
        kind: write.kind,
        thesis: result.thesisId,
        revision: `thesis:${result.thesisId}:${result.revision}`,
        diff: prepared.diff,
      },
      undo: "El owner lo deshace con «Deshacer» en /configuracion/inmuebles, o se prepara otro cambio con los valores de antes.",
    };
  }

  return {
    overview,
    guide,
    search,
    query,
    record,
    simulate,
    refreshAccounts,
    requestOrder,
    listOrders,
    writeNote,
    prepareChange,
    applyChange,
    /** Para `/cuaderno`: las notas con sus predicciones vencidas resueltas. */
    notes: resolvedNotes,
  };
}

export type McpEngine = ReturnType<typeof createMcpEngine>;
