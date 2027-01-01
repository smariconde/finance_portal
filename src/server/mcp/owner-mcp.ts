import "server-only";

import { randomUUID } from "node:crypto";

import { localhostAllowedHostnames } from "@modelcontextprotocol/server";
import { after } from "next/server";

import {
  servesTradingData,
  servesWealthAccounts,
  type ConfigHealth,
} from "@/modules/configuration/domain/config-health";
import { DEMO_SOURCE_REGISTRY } from "@/modules/ingestion/infrastructure/demo-source-registry";
import { parseMcpTokens } from "@/modules/owner-mcp/domain/mcp-access-token";
import {
  readValuationResultForRequest,
  readValuedCompaniesForRequest,
} from "@/server/jobs/valuation-job";
import { loadArgentinaDashboard } from "@/modules/argentina-dashboard/application/load-argentina-dashboard";
import {
  loadSectorRiskMatrix,
  SectorRiskMatrixError,
} from "@/modules/metrics/application/load-sector-risk-matrix";
import { argentinaSeriesOf } from "@/modules/owner-mcp/application/argentina-series-dataset";
import { narrowArgentinaSources } from "@/modules/owner-mcp/application/argentina-series-sources";
import type {
  AgendaPublication,
  CalendarEventsReading,
} from "@/modules/owner-mcp/application/calendar-events-dataset";
import { createMcpEngine } from "@/modules/owner-mcp/application/mcp-engine";
import { loadBarrioCatalog } from "@/modules/real-estate/application/barrio-neighbors";
import type { ListingDeals } from "@/modules/real-estate/application/listing-deals";
import {
  evidenceRentals,
  unitAliases,
  unitEvidenceOf,
} from "@/modules/real-estate/application/unit-evidence";
import { readThesesToday } from "@/modules/real-estate/application/listing-theses";
import type { ResolvedNote } from "@/modules/owner-mcp/application/notes-dataset";
import {
  propertiesTableOf,
  readableAssistantRows,
  type PropertiesModel,
  type PropertiesTable,
} from "@/modules/owner-mcp/application/properties-dataset";
import {
  displaysByKey,
  opportunityReadingOf,
  unitDisplayOf,
} from "@/modules/real-estate/application/real-estate-evaluation";
import {
  dealParameters,
  NO_SETTINGS,
} from "@/modules/real-estate/domain/deal-settings";
import { transferDayOf } from "@/modules/database-transfer/domain/transfer-month";
import { getEvaluationStore } from "@/server/persistence/get-evaluation-store";
import { getTransferStore } from "@/server/persistence/get-transfer-store";
import { afterResponse } from "@/server/transfer/after-response";
import { recordDatabaseTransfer } from "@/server/transfer/record-database-transfer";
import {
  createTransferAttribution,
  runtimeDatabaseBytesRead,
} from "@/server/db/transfer-meter";
import { loadStoredSectorDivergenceMatrix } from "@/server/divergences/load-sector-fiscal-endpoints";
import { getAdrPairRepository } from "@/server/persistence/get-adr-pair-repository";
import { getArgentinaIndicatorRepository } from "@/server/persistence/get-argentina-indicator-repository";
import { getCedearRegistryRepository } from "@/server/persistence/get-cedear-registry-repository";
import { getClassificationRepository } from "@/server/persistence/get-classification-repository";
import { getMacroSeriesRepository } from "@/server/persistence/get-macro-series-repository";
import { getPriceRepository } from "@/server/persistence/get-price-repository";
import { getUniverseRepository } from "@/server/persistence/get-universe-repository";
import { readEarningsCalendar } from "@/server/persistence/read-earnings-calendar";
import {
  readArgentinaCalendar,
  readUnitedStatesCalendar,
  type EconomicAgendaRow,
} from "@/server/persistence/read-economic-calendar";
import { getPreMarketStore } from "@/server/persistence/trading/get-pre-market-store";
import { getNotebookStore } from "@/server/persistence/get-notebook-store";
import { getDealSettingsStore } from "@/server/persistence/get-deal-settings-store";
import { getListingStore } from "@/server/persistence/get-listing-store";
import { getLocationStore } from "@/server/persistence/get-location-store";
import { getThesisStore } from "@/server/persistence/get-thesis-store";
import { requestEvaluation } from "@/server/jobs/real-estate-evaluation";
import { getSourceBudgetStore } from "@/server/persistence/get-source-budget-store";
import {
  loadRealEstate,
  opportunitiesOf,
} from "@/server/real-estate/load-real-estate";
import { readTradeEntry } from "@/server/trading/trade-entry";
import { loadJournalState, readJournal } from "@/server/trading/transactions";
import { measureReturns } from "@/modules/wealth/domain/wealth-returns";
import { loadSavingsHistory } from "@/server/savings/savings-history";
import { loadSavingsView } from "@/server/savings/savings-view";
import { deliverWealthAlerts } from "@/server/wealth/alerts";
import { assistantWealthReaders } from "@/server/wealth/assistant";
import { assistantOrders } from "@/server/wealth/orders";
import { refreshForAssistant } from "@/server/wealth/refresh";

import {
  handleOwnerMcpRequest,
  type OwnerMcpRequestDependencies,
} from "./handle-owner-mcp-request";
import type { OwnerMcpReaders } from "./owner-mcp-server";

/** Uno por proceso: las llamadas superpuestas se reparten lo leído. */
const databaseTransfer = createTransferAttribution(runtimeDatabaseBytesRead);

type Environment = Readonly<Record<string, string | undefined>>;

/**
 * Los `Host` que la ruta acepta. En Vercel, los dominios que el propio
 * deployment declara (producción, el del deployment y el de la rama); fuera,
 * sólo localhost. Nunca el del pedido: eso es lo que se valida.
 */
export function mcpAllowedHostnames(environment: Environment): string[] {
  if (environment.VERCEL !== "1") return localhostAllowedHostnames();

  return [
    environment.VERCEL_PROJECT_PRODUCTION_URL,
    environment.VERCEL_URL,
    environment.VERCEL_BRANCH_URL,
  ]
    .map((value) => value?.trim().toLowerCase() ?? "")
    .filter((value) => /^[a-z0-9.-]{1,253}$/u.test(value));
}

/**
 * Las casas en venta como las lee `/inmuebles`, sin visita previa: el MCP no
 * marca «nuevo desde tu visita». Desde `F15-03` salen de la última corrida de
 * evaluación —una consulta no relee el mercado— y preguntar es abrir la
 * superficie: si la corrida quedó atrás, se encola otra. Las filas vienen
 * armadas y comprimidas; `get_record` trae sólo la fila entera de esa casa.
 * Sin filas de la forma de hoy, la corrida entera; sin corrida, el modelo vivo.
 */
async function readProperties(): Promise<PropertiesTable> {
  await requestEvaluation("surface_open", (task) => afterResponse(task));
  const store = getEvaluationStore();
  const [stored, settings] = await Promise.all([
    store.readAssistantRows(),
    getDealSettingsStore().readLatest(),
  ]);
  const parameters = dealParameters(settings?.settings ?? NO_SETTINGS);
  if (stored !== null && readableAssistantRows(stored.assistantRows))
    return {
      now: stored.evaluatedAt,
      parameters,
      rows: stored.assistantRows.rows,
      record: async (key) => {
        const units = await store.readUnits(stored.runId, [key]);
        const unit = units.get(key);
        if (unit === undefined) return null;
        return {
          now: stored.evaluatedAt,
          opportunities: opportunityReadingOf(
            { summary: stored.summary, units: [unit] },
            null,
          ),
          displayOf: (other) => units.get(other)?.display ?? null,
          parameters,
        };
      },
      evidence: (key) => store.readEvidence(stored.runId, key),
      rentals: stored.assistantRows.rentals ?? [],
      aliases: stored.assistantRows.aliases ?? {},
    };
  const evaluation = await store.readLatest();
  if (evaluation === null)
    return propertiesTableOf(await readPropertiesModel());
  // Una corrida anterior a la evidencia: la lista sirve y la evidencia falta.
  const displays = displaysByKey(evaluation);
  return propertiesTableOf({
    now: evaluation.evaluatedAt,
    opportunities: opportunityReadingOf(evaluation, null),
    displayOf: (key) => displays.get(key) ?? null,
    aliases: unitAliases(displays.values()),
    parameters,
  });
}

/** Las casas con el modelo vivo: lo que `simulate` y `prepare_change` recalculan. */
async function readPropertiesModel(): Promise<PropertiesModel> {
  const data = await loadRealEstate(new Date().toISOString());
  const deals = new Map<string, ListingDeals>();
  const opportunities = opportunitiesOf(data, null, (key, own) =>
    deals.set(key, own),
  );
  const displays = [...deals.keys()].map((key) =>
    unitDisplayOf(key, data.market, data.locations),
  );
  return {
    now: data.now,
    opportunities,
    evidenceOf: (key) => {
      const own = deals.get(key);
      return own === undefined ? null : unitEvidenceOf(data, key, own);
    },
    rentals: evidenceRentals(data),
    aliases: unitAliases(displays),
    displayOf: (key) =>
      data.market.listings.has(key)
        ? unitDisplayOf(key, data.market, data.locations)
        : null,
    parameters: data.parameters,
    opportunitiesWith: (parameters) =>
      opportunitiesOf({ ...data, parameters }, null),
    thesisCounts: (definition) => {
      const [reading] = readThesesToday({
        ...data,
        theses: [
          {
            ...definition,
            archived: false,
            thesisId: "preview",
            revision: 0,
            recordedAt: data.now,
          },
        ],
      });
      return {
        matching: reading?.today.counts.matching ?? 0,
        passes: reading?.today.passes.length ?? 0,
        almost: reading?.today.almost.length ?? 0,
      };
    },
  };
}

/** Lo guardado contra lo que se prepara un cambio (`F14-06`). */
async function readChangeState() {
  const [settings, theses, catalog] = await Promise.all([
    getDealSettingsStore().readLatest(),
    getThesisStore().listLatest(),
    loadBarrioCatalog(getLocationStore()),
  ]);
  return {
    settings,
    theses,
    barrios: new Set(catalog.map((entry) => entry.barrioKey)),
  };
}

/** La matriz de `/sectores/[sector]`; `null` sin serie de referencia. */
async function readSectorRisk(sector: string) {
  try {
    return await loadSectorRiskMatrix(
      { sectorCode: sector, asOf: null },
      {
        universe: getUniverseRepository(),
        classifications: getClassificationRepository(),
        prices: getPriceRepository(),
        cedears: getCedearRegistryRepository(),
        today: () => new Date().toISOString().slice(0, 10),
      },
    );
  } catch (error) {
    if (
      error instanceof SectorRiskMatrixError &&
      error.code === "no_reference_series"
    )
      return null;
    throw error;
  }
}

async function readArgentina(series: readonly string[]) {
  const readAt = new Date().toISOString();
  return argentinaSeriesOf(
    await loadArgentinaDashboard(
      narrowArgentinaSources(
        {
          indicators: getArgentinaIndicatorRepository(),
          macro: getMacroSeriesRepository(),
          adrPairs: getAdrPairRepository(),
          now: () => readAt,
        },
        series,
      ),
    ),
  );
}

/** La fuente del registro de una fila de la agenda; `null` si es declarada. */
function agendaSourceOf(row: EconomicAgendaRow): string | null {
  if (row.source.startsWith("FRED")) return "fred";
  if (row.source === "BCRA") return "bcra-calendario-informes";
  return null;
}

function publicationOf(
  region: AgendaPublication["region"],
  row: EconomicAgendaRow,
): AgendaPublication {
  return {
    region,
    title: row.title,
    date: row.date,
    time: row.time,
    important: row.important,
    publisher: row.source,
    sourceId: agendaSourceOf(row),
    previousDate: row.previousDate,
  };
}

/** La agenda de `/calendario`, como la ve el owner con datos reales. */
async function readCalendar(): Promise<CalendarEventsReading> {
  const at = new Date().toISOString();
  const [earnings, unitedStates, argentina] = await Promise.all([
    readEarningsCalendar(at, { includeMarket: true }),
    readUnitedStatesCalendar(at, true),
    readArgentinaCalendar(at, true),
  ]);
  return {
    at,
    earnings: earnings.reports,
    publications: [
      ...unitedStates.map((row) => publicationOf("us", row)),
      ...argentina.map((row) => publicationOf("ar", row)),
    ],
  };
}

/** Las ideas de `/plan`, sin la clave de la cuenta. */
async function readIdeas() {
  const state = await loadJournalState();
  return {
    ideas:
      state.account === null
        ? []
        : await getPreMarketStore().listCurrent(state.account.accountKey),
  };
}

/**
 * Las lecturas de las páginas. El diario, un trade y el plan sólo con la base
 * de trading: sin ella, sus datasets lo dicen y el resto sirve igual.
 */
function pageReaders(health: ConfigHealth): OwnerMcpReaders {
  const trading = servesTradingData(health);

  return {
    now: () => new Date().toISOString(),
    notebook: () => getNotebookStore().list(),
    propertyChanges: readChangeState,
    companies: readValuedCompaniesForRequest,
    valuation: readValuationResultForRequest,
    properties: readProperties,
    propertiesModel: readPropertiesModel,
    listingByUrl: async (urls) => {
      const found = await getListingStore().findByUrl(urls);
      return found === null ? null : `${found.source}.${found.externalId}`;
    },
    sectorRisk: readSectorRisk,
    sectorDivergence: async (sector) =>
      (await loadStoredSectorDivergenceMatrix(sector)).matrix,
    argentina: readArgentina,
    calendar: readCalendar,
    wealth: servesWealthAccounts(health) ? assistantWealthReaders() : null,
    savings: trading
      ? async () => {
          const view = await loadSavingsView(new Date().toISOString());
          return view?.savings ?? null;
        }
      : null,
    savingsHistory: trading
      ? async () => {
          const { series, ...history } = await loadSavingsHistory(
            new Date().toISOString(),
          );
          return {
            ...history,
            returns: series.ok ? measureReturns(series.series) : series,
          };
        }
      : null,
    ideas: trading ? readIdeas : null,
    journal: trading
      ? async () => {
          const reading = await readJournal();
          return {
            account: reading.account,
            trades: reading.trades,
            summary: reading.summary,
            entries: reading.entries,
            lastSyncAt: reading.lastRun?.finishedAt ?? null,
            historyFrom: reading.historyFrom,
            unread: reading.unread,
          };
        }
      : null,
    trade: trading
      ? async (ref) => {
          const reading = await readTradeEntry(ref);
          if (reading === null) return null;
          const plan = reading.linkedPlan;
          return {
            lastFour: reading.lastFour,
            ref: reading.ref,
            trade: reading.trade,
            annotation: reading.annotation,
            linkedPlan:
              plan === null
                ? null
                : {
                    symbol: plan.idea.symbol,
                    setupCode: plan.idea.setupCode,
                    entry: plan.idea.entry,
                    stop: plan.stop,
                    target: plan.target,
                    quantity: plan.idea.quantity,
                    notes: plan.idea.notes,
                  },
            risk: reading.risk,
            r: reading.r,
            rewardRisk: reading.rewardRisk,
            unread: reading.unread,
          };
        }
      : null,
  };
}

/**
 * `/cuaderno` (`F14-05`): las notas con sus predicciones vencidas resueltas por
 * el mismo motor que las sirve al MCP, así la página y el asistente leen la
 * misma calificación. Sólo lee lo guardado.
 */
export function readAssistantNotebook(
  health: ConfigHealth,
): Promise<readonly ResolvedNote[]> {
  return createMcpEngine({
    readers: pageReaders(health),
    registry: DEMO_SOURCE_REGISTRY,
  }).notes();
}

/**
 * Un registro por línea, sin argumentos ni respuesta (`TM-16`). Lo que una
 * herramienta bajó de la base se suma al día del MCP (`F15-05`), después de
 * responder.
 */
function logLine(entry: object) {
  console.info(JSON.stringify({ scope: "owner-mcp", ...entry }));
  const dbBytes = (entry as { dbBytes?: unknown }).dbBytes;
  if (typeof dbBytes === "number" && dbBytes > 0)
    after(() => recordDatabaseTransfer("mcp", dbBytes));
}

/** La raíz de composición de `/mcp`: el health ya se resolvió en el request. */
export function serveOwnerMcp(
  request: Request,
  health: ConfigHealth,
): Promise<Response> {
  const tokens = parseMcpTokens(process.env);
  const dependencies: OwnerMcpRequestDependencies = {
    health,
    // Dos tokens iguales dejan el health `degraded` y la ruta en `404`; aun
    // así, el de lectura no se usa para que nunca abra lo del completo.
    tokenDigests: {
      full: tokens.full.ok ? tokens.full.digest : null,
      read: tokens.read.ok && !tokens.identical ? tokens.read.digest : null,
    },
    allowedHostnames: mcpAllowedHostnames(process.env),
    budget: {
      consume: (sourceId, now) => getSourceBudgetStore().consume(sourceId, now),
    },
    readers: pageReaders,
    notebook: () => getNotebookStore(),
    propertyChanges: () => {
      // Un cambio guardado mueve los veredictos: otra corrida de evaluación
      // enseguida, después de responder (`F15-03`).
      const reevaluate = () =>
        requestEvaluation("owner_change", (task) => afterResponse(task));
      const settings = getDealSettingsStore();
      const theses = getThesisStore();
      return {
        settings: {
          ...settings,
          append: async (...args: Parameters<typeof settings.append>) => {
            const result = await settings.append(...args);
            if (result === "recorded") await reevaluate();
            return result;
          },
        },
        theses: {
          ...theses,
          append: async (...args: Parameters<typeof theses.append>) => {
            const saved = await theses.append(...args);
            if (saved.result === "recorded") await reevaluate();
            return saved;
          },
        },
      };
    },
    refreshAccounts: () =>
      servesWealthAccounts(health)
        ? async () => {
            const result = await refreshForAssistant();
            if (result.state !== "in_progress" && result.state !== "busy")
              afterResponse(() => deliverWealthAlerts());
            return result;
          }
        : null,
    orders: () => (servesWealthAccounts(health) ? assistantOrders() : null),
    registry: DEMO_SOURCE_REGISTRY,
    requestId: randomUUID(),
    now: () => performance.now(),
    clock: () => new Date().toISOString(),
    log: logLine,
    databaseTransfer,
    transferToday: () =>
      getTransferStore().dayBytes(
        transferDayOf(new Date().toISOString()),
        "mcp",
      ),
  };

  return handleOwnerMcpRequest(request, dependencies);
}
