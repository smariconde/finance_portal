import type { SourceRegistryEntry } from "@/modules/ingestion/domain/source-registry-entry";
import type { ValuationResultReading } from "@/modules/valuation/application/read-valuation-result";
import type { ValuedCompaniesReading } from "@/modules/valuation/application/read-valued-companies";

import type { DatasetSpec, FieldSpec, Row } from "../domain/dataset-catalog";
import { OWNER_MCP_DATASETS_VERSION } from "../domain/dataset-catalog";
import {
  EngineError,
  SEARCH_KINDS,
  type RecordView,
  type SearchKind,
} from "../domain/engine-inputs";
import { PORTAL_MCP_TOOLS_VERSION } from "../domain/mcp-tool-catalog";
import {
  OWNER_ASSISTANT_POLICY_VERSION,
  withheldSources,
  type WithheldSource,
} from "../domain/owner-assistant-rights";
import {
  foldText,
  runQuery,
  summaryLabel,
  type QueryRequest,
} from "../domain/query-data";
import { parseRecordRef } from "../domain/record-ref";
import {
  COMPANIES_DATASET,
  companyRecord,
  companyRows,
} from "./companies-dataset";
import { guideIndex, guideOf, guideTopics } from "./guides";
import {
  findProperty,
  PROPERTIES_DATASET,
  propertyRecord,
  propertyRows,
  type PropertiesReading,
} from "./properties-dataset";

/**
 * El motor del MCP del owner (`portal-mcp-tools-2.0.0`, ADR 0091): lee con
 * las funciones de las páginas, una vez por pedido, y responde sobre el
 * catálogo. No escribe, no abre la red y no recalcula una corrida.
 */
export type EngineReaders = {
  readonly companies: () => Promise<ValuedCompaniesReading>;
  readonly valuation: (ticker: string) => Promise<ValuationResultReading>;
  readonly properties: () => Promise<PropertiesReading>;
};

export const DATASETS: readonly DatasetSpec[] = [
  COMPANIES_DATASET,
  PROPERTIES_DATASET,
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

function datasetNamed(name: string): DatasetSpec {
  const dataset = DATASETS.find((candidate) => candidate.name === name);
  if (dataset === undefined)
    throw new EngineError({
      code: "unknown_dataset",
      message: `No hay un dataset ${name}.`,
      valid: DATASETS.map((item) => item.name),
      fix: "Usá uno de los datasets de valid; sus campos están en get_guide dataset:<nombre>.",
    });
  return dataset;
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

export function createMcpEngine(input: {
  readonly readers: EngineReaders;
  readonly registry: readonly SourceRegistryEntry[];
}) {
  const { registry } = input;
  const companies = once(input.readers.companies);
  const properties = once(input.readers.properties);

  const rowsOf = async (dataset: DatasetSpec): Promise<Row[]> =>
    dataset.name === COMPANIES_DATASET.name
      ? companyRows(await companies())
      : propertyRows(await properties());

  async function overview() {
    const area = async <T>(read: () => Promise<T>) => {
      try {
        return await read();
      } catch (error) {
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
      const rows = propertyRows(reading);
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

    return {
      ...envelope,
      areas: { companies: companyArea, properties: propertyArea },
      datasets: DATASETS.map((dataset) => ({
        name: dataset.name,
        rowIs: dataset.rowIs,
        guide: dataset.guide,
        requiredFilters: dataset.requiredFilters,
        withheld: withheldFields(dataset, registry),
      })),
      guides: guideTopics(DATASETS),
      alsoAvailable: [
        "list_trades y get_trade: el diario de trading (hasta que entre su dataset).",
      ],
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
    const found = guideOf(topic, { datasets: DATASETS, parameters });
    if (found === null)
      throw new EngineError({
        code: "unknown_topic",
        message: `No hay una guía ${topic}.`,
        valid: guideTopics(DATASETS),
        fix: "Pedí get_guide sin topic para la lista con qué responde cada una.",
      });
    return {
      ...envelope,
      ...(topic === "property:parameters" && parameters === null
        ? { warnings: ["parameters_unread: se muestran los del portal"] }
        : {}),
      guide: found,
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
      else
        for (const row of propertyRows(await properties())) {
          const score = scoreOf([
            row.code as string,
            row.barrioName as string | null,
            row.barrio as string | null,
          ]);
          if (score > 0)
            hits.push({
              ref: String(row.ref),
              kind: "property",
              label: `${row.code} · ${row.propertyType} · ${row.barrioName ?? row.barrio ?? "sin barrio"}`,
              detail:
                row.priceUsd === null
                  ? null
                  : `USD ${row.priceUsd} · ${row.verdict ?? "sin veredicto"}`,
              score: score === 50 ? 40 : score,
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
      hint:
        ordered.length === 0
          ? "Sin resultados: probá con menos texto, el ticker o el código, o query_data con contains."
          : "Abrí una ref con get_record; una guía con get_guide.",
    };
  }

  async function query(request: QueryRequest) {
    const dataset = datasetNamed(request.dataset);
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
    const outcome = runQuery(dataset, await rowsOf(dataset), effective);
    if (!outcome.ok)
      throw new EngineError({
        code: outcome.error.code,
        message: outcome.error.message,
        valid: outcome.error.valid,
        fix:
          outcome.error.code === "cursor_stale" ||
          outcome.error.code === "cursor_invalid"
            ? "Repetí el pedido sin cursor."
            : `Corregí ${outcome.error.field ?? "el pedido"} con un valor de valid; los campos están en get_guide ${dataset.guide}.`,
      });
    const asOf =
      dataset.name === PROPERTIES_DATASET.name
        ? (await properties()).now
        : null;
    return {
      ...envelope,
      ...outcome.result,
      ...(asOf === null ? {} : { asOf }),
      summaryLabels: request.summaries.map(summaryLabel),
      withheld,
    };
  }

  async function record(ref: string, view: RecordView) {
    const parsed = parseRecordRef(ref);
    if (parsed === null)
      throw new EngineError({
        code: "invalid_ref",
        message: `${ref} no es una referencia que el portal sepa abrir.`,
        valid: ["company:<ticker>", "property:<portal>.<código>"],
        fix: "Buscala con search o query_data, que devuelven ref.",
      });
    if (parsed.kind === "company") {
      const reading = await input.readers.valuation(parsed.ticker);
      if (reading.state === "not_requested")
        throw new EngineError({
          code: "not_found",
          message: `El portal no tiene una valuación de ${parsed.ticker}.`,
          fix: "No hay dato: decilo así. search con kinds company lista las valuadas.",
        });
      return { ...envelope, ...companyRecord(reading, view, registry) };
    }
    const reading = await properties();
    const item = findProperty(reading, parsed.key);
    if (item === null)
      throw new EngineError({
        code: "not_found",
        message: `El portal no tiene en venta ${parsed.key}.`,
        fix: "Puede haberse vendido o no ser una venta; buscá por código con search.",
      });
    return { ...envelope, ...propertyRecord(reading, item, view, registry) };
  }

  return { overview, guide, search, query, record };
}

export type McpEngine = ReturnType<typeof createMcpEngine>;
