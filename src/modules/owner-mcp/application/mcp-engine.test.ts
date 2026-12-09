import { beforeAll, describe, expect, it } from "vitest";

import type { SourceRegistryEntry } from "@/modules/ingestion/domain/source-registry-entry";
import { DEMO_SOURCE_REGISTRY } from "@/modules/ingestion/infrastructure/demo-source-registry";
import {
  syntheticPortal,
  type SyntheticPortal,
} from "@/modules/owner-mcp-evals/infrastructure/synthetic-portal";

import { EngineError } from "../domain/engine-inputs";
import { boundedJson } from "../domain/mcp-tool-catalog";
import { queryRequestSchema } from "../domain/query-data";
import { guideOf, guideTopics } from "./guides";
import { createMcpEngine, DATASETS } from "./mcp-engine";

let portal: SyntheticPortal;
beforeAll(async () => {
  portal = await syntheticPortal();
});

const engineOver = (
  registry: readonly SourceRegistryEntry[] = DEMO_SOURCE_REGISTRY,
) =>
  createMcpEngine({
    readers: {
      companies: portal.companies.list,
      valuation: portal.companies.get,
      properties: async () => ({
        now: portal.properties.now,
        opportunities: portal.properties.opportunities(),
        market: portal.properties.market,
        locations: portal.properties.locations,
        parameters: portal.properties.parameters,
      }),
    },
    registry,
  });

const query = (input: Record<string, unknown>) =>
  engineOver().query(queryRequestSchema.parse(input));

async function rejection(promise: Promise<unknown>): Promise<EngineError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof EngineError) return error;
    throw error;
  }
  throw new Error("expected a rejection");
}

describe("portal-mcp-tools-2.0.0 sobre el portal sintético", () => {
  it("companies trae la misma cifra que la lista de /valuacion", async () => {
    const { companies } = await portal.companies.list();
    const result = await query({
      dataset: "companies",
      fields: ["ticker", "valuePerShare", "priceToValue"],
      limit: 200,
    });
    for (const company of companies) {
      const row = result.rows.find((line) => line[0] === company.ticker)!;
      expect(row[1]).toBe(
        company.valuePerShare === null
          ? null
          : Number(company.valuePerShare).toFixed(2),
      );
      expect(row[2]).toBe(
        company.priceToValue === null
          ? null
          : Number(company.priceToValue).toFixed(3),
      );
    }
  });

  it("encuentra la casa más abajo en su banda de un barrio por su nombre", async () => {
    const result = await query({
      dataset: "properties",
      fields: ["code", "percentile"],
      filters: [{ field: "barrioName", op: "eq", value: "Sintetico Norte" }],
      orderBy: { field: "percentile", direction: "asc" },
      limit: 1,
    });
    expect(result.rows[0][0]).toBe("SYN-H031");
  });

  it("cruza precio y bajas de noviembre como la lista de /inmuebles", async () => {
    const result = await query({
      dataset: "properties",
      fields: ["code"],
      filters: [
        { field: "priceUsd", op: "lt", value: 175_000 },
        { field: "lastPriceCutAt", op: "starts_with", value: "2026-11" },
      ],
      limit: 50,
    });
    expect(result.rows.flat().sort()).toEqual([
      "SYN-H008",
      "SYN-H014",
      "SYN-H021",
    ]);
  });

  it("cuenta veredictos agrupando y los resúmenes dicen cuántos faltan", async () => {
    const result = await query({
      dataset: "properties",
      groupBy: ["verdict"],
      summaries: [{ fn: "median", field: "bestMarginPct" }],
    });
    const total = result.rows.reduce((sum, row) => sum + Number(row[1]), 0);
    expect(total).toBe(36);
    const reading = portal.properties.opportunities();
    expect(total).toBe(reading.ranked.length + reading.unranked.length);
  });

  it("la ficha full de una empresa trae la tasa con que se descontó", async () => {
    const record = (await engineOver().record("company:FXCO", "full")) as {
      assumptions: { withheld: null; terminal: { waccPct: string } };
    };
    expect(record.assumptions.terminal.waccPct).toBe("9.00");
  });

  it("la ficha full de una casa dice por qué no se desarrolla", async () => {
    const record = (await engineOver().record(
      "property:remax-ar.SYN-H005",
      "full",
    )) as unknown as {
      data: { discarded: { kind: string; reason: string }[] };
    };
    expect(record.data.discarded).toContainEqual({
      kind: "develop",
      reason: "horizontal_property_unit",
    });
  });

  it("la guía de los números dice la renta que se pide", async () => {
    const guide = (await engineOver().guide(
      "property:parameters",
    )) as unknown as {
      guide: { parameters: { key: string; value: string }[] };
    };
    expect(
      guide.guide.parameters.find((item) => item.key === "rentYield")?.value,
    ).toBe("5 %");
  });

  it("search pasa de un nombre a la referencia", async () => {
    const found = await engineOver().search({ text: "fxco", limit: 5 });
    expect(found.rows[0]).toEqual([
      "company:FXCO",
      "company",
      expect.stringContaining("FXCO"),
      expect.any(String),
    ]);
    const houses = await engineOver().search({
      text: "Sintético Sur",
      kinds: ["property"],
      limit: 20,
    });
    expect(houses.total).toBe(12);
  });

  it("lo que no está se dice, con lo que sí vale y qué pedir", async () => {
    const engine = engineOver();
    expect(
      await rejection(engine.record("company:KZZQ", "summary")),
    ).toMatchObject({
      code: "not_found",
    });
    expect(await rejection(engine.record("nada", "summary"))).toMatchObject({
      code: "invalid_ref",
      valid: ["company:<ticker>", "property:<portal>.<código>"],
    });
    const unknown = await rejection(
      engine.query(queryRequestSchema.parse({ dataset: "riesgo_pais" })),
    );
    expect(unknown.valid).toEqual(["companies", "properties"]);
    const field = await rejection(
      engine.query(
        queryRequestSchema.parse({ dataset: "companies", fields: ["wacc"] }),
      ),
    );
    expect(field.code).toBe("unknown_field");
    expect(field.fix).toContain("dataset:companies");
    expect(await rejection(engine.guide("nada"))).toMatchObject({
      code: "unknown_topic",
    });
  });

  it("un campo de una fuente que no permite al asistente sale retenido", async () => {
    const registry = DEMO_SOURCE_REGISTRY.map((entry) =>
      entry.sourceId === "yahoo-finance"
        ? {
            ...entry,
            rights: { ...entry.rights, ownerAssistant: "restricted" as const },
          }
        : entry,
    );
    const engine = engineOver(registry);
    const result = await engine.query(
      queryRequestSchema.parse({ dataset: "companies" }),
    );
    expect(result.columns.map((column) => column.name)).not.toContain("close");
    expect(result.withheld.map((item) => item.field)).toContain("close");
    expect(
      await rejection(
        engine.query(
          queryRequestSchema.parse({
            dataset: "companies",
            fields: ["priceToValue"],
          }),
        ),
      ),
    ).toMatchObject({ code: "withheld" });
  });

  it("todo cabe en 40.000 caracteres o se rechaza con su tamaño", async () => {
    const engine = engineOver();
    for (const value of [
      await engine.overview(),
      await engine.guide(undefined),
      await engine.guide("dataset:properties"),
      await engine.query(
        queryRequestSchema.parse({
          dataset: "properties",
          fields: DATASETS[1].fields.map((field) => field.name).slice(0, 20),
          limit: 200,
        }),
      ),
      await engine.record("company:FXCO", "evidence"),
      await engine.record("property:remax-ar.SYN-H001", "evidence"),
    ])
      expect(() => boundedJson(value)).not.toThrow();
  });

  it("hay una guía por dataset, y el panorama las nombra", async () => {
    const topics = guideTopics(DATASETS);
    for (const dataset of DATASETS) {
      expect(topics).toContain(dataset.guide);
      expect(
        guideOf(dataset.guide, { datasets: DATASETS, parameters: null }),
      ).not.toBeNull();
    }
    const overview = await engineOver().overview();
    expect(overview.guides).toEqual(topics);
    expect(overview.areas.companies).toMatchObject({
      status: "available",
      rows: 21,
    });
    expect(overview.areas.properties).toMatchObject({
      status: "available",
      rows: 36,
    });
  });

  it("un área que no se lee no tumba el panorama", async () => {
    const engine = createMcpEngine({
      readers: {
        companies: portal.companies.list,
        valuation: portal.companies.get,
        properties: async () => {
          throw new Error("postgres://secret@host");
        },
      },
      registry: DEMO_SOURCE_REGISTRY,
    });
    const overview = await engine.overview();
    expect(overview.areas.properties).toEqual({
      status: "unavailable",
      reason: "read_failed",
    });
    expect(JSON.stringify(overview)).not.toContain("secret");
  });
});
