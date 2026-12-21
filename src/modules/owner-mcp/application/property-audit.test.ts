import { beforeAll, describe, expect, it } from "vitest";

import { DEMO_SOURCE_REGISTRY } from "@/modules/ingestion/infrastructure/demo-source-registry";
import {
  syntheticPortal,
  type SyntheticPortal,
} from "@/modules/owner-mcp-evals/infrastructure/synthetic-portal";
import { syntheticEngineReaders } from "@/modules/owner-mcp-evals/infrastructure/synthetic-readers";
import type { UnitEvidence } from "@/modules/real-estate/application/unit-evidence";

import { EngineError } from "../domain/engine-inputs";
import { boundedJson } from "../domain/mcp-tool-catalog";
import { queryRequestSchema } from "../domain/query-data";
import { createMcpEngine } from "./mcp-engine";
import { propertiesTableOf, type PropertiesTable } from "./properties-dataset";
import { comparableRows } from "./property-comparables-dataset";

/** Encontrar y auditar una casa (`F15-15`). */
let portal: SyntheticPortal;
let table: PropertiesTable;
beforeAll(async () => {
  portal = await syntheticPortal();
  table = propertiesTableOf(portal.properties.model);
});

const KEY = "remax-ar.SYN-H001";
const REF = `property:${KEY}`;

const engineWith = (change: (table: PropertiesTable) => PropertiesTable) =>
  createMcpEngine({
    readers: {
      ...syntheticEngineReaders(portal),
      properties: async () => change(table),
    },
    registry: DEMO_SOURCE_REGISTRY,
  });
const engine = () => engineWith((own) => own);

const find = (
  text: string,
  change: (table: PropertiesTable) => PropertiesTable = (own) => own,
) =>
  engineWith(change).search({
    text,
    kinds: ["property"],
    limit: 10,
  } as never);

const comparables = (extra: Record<string, unknown> = {}) =>
  queryRequestSchema.parse({
    dataset: "property_comparables",
    filters: [{ field: "subject", op: "eq", value: REF }],
    limit: 200,
    ...extra,
  });

async function rejection(promise: Promise<unknown>): Promise<EngineError> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  if (error instanceof EngineError) return error;
  throw new Error("expected a rejection");
}

describe("search de una casa", () => {
  it("por dirección", async () => {
    const result = await find("santa rosa 2500", (own) => ({
      ...own,
      rows: own.rows.map((row) =>
        row.ref === REF ? { ...row, address: "Santa Rosa al 2500" } : row,
      ),
    }));
    expect(result.rows.map((row) => row[0])).toEqual([REF]);
    expect(result.rows[0][2]).toContain("Santa Rosa al 2500");
  });

  it("por el enlace del aviso", async () => {
    const result = await find(
      "https://remax.com.ar/listings/syn-h001/?utm_source=x",
    );
    expect(result.rows.map((row) => row[0])).toEqual([REF]);
  });

  it("un aviso repetido lleva a su casa, en search y en get_record", async () => {
    const aliased = (own: PropertiesTable) => ({
      ...own,
      aliases: { "lavoz-clasificados.77": KEY },
    });
    for (const text of [
      "https://clasificados.lavoz.com.ar/avisos/inmuebles/casa/77/x",
      "77",
    ])
      expect((await find(text, aliased)).rows[0]?.[0]).toBe(REF);
    const record = (await engineWith(aliased).record(
      "property:lavoz-clasificados.77",
      "summary",
    )) as { ref: string };
    expect(record.ref).toBe(REF);
  });

  it("dice por qué un enlace no encontró nada", async () => {
    expect(
      (await find("https://www.remax.com.ar/listings/nadie")).unavailable,
    ).toEqual(["property: url_not_stored"]);
    expect(
      (await find("https://casas.example/propiedades/x.html")).unavailable,
    ).toEqual(["property: portal_not_captured (casas.example)"]);
    expect(
      (
        await find("https://www.remax.com.ar/listings/syn-h001", (own) => ({
          ...own,
          rows: own.rows.filter((row) => row.ref !== REF),
        }))
      ).unavailable,
    ).toEqual(["property: stored_but_not_for_sale"]);
  });
});

describe("get_record de una casa", () => {
  const record = async (view: "summary" | "full" | "evidence") =>
    (await engine().record(REF, view)) as never as {
      warnings: string[];
      data: Record<string, never>;
    };

  it("full trae enlace, precio, historial y nada de la descripción", async () => {
    const text = JSON.stringify(await record("full"));
    expect(text).toContain("https://www.remax.com.ar/listings/syn-h001");
    expect(text).toContain('"possibleDuplicates":[]');
    expect(text).not.toMatch(/"(?:description|photos?|coverPhotoUrl)"/u);
  });

  it("evidence trae el modelo, el dólar y el desglose, dentro del tope", async () => {
    const result = await record("evidence");
    const { text } = boundedJson(result);
    expect(text.length).toBeLessThan(40_000);
    expect(text).toContain("unit-evidence-1.1.0");
    expect(text).toContain('"ledgers":[{"kind":"flip"');
    expect(text).toContain('"requiredGrowth"');
    expect(text).toContain('"medianAbsErrorPct"');
    expect(result.warnings).not.toContain("evidence_not_published");
  });

  it("una corrida sin evidencia lo dice y no completa nada", async () => {
    const old = engineWith((own) => ({ ...own, evidence: async () => null }));
    const result = (await old.record(REF, "evidence")) as {
      warnings: string[];
    };
    expect(result.warnings).toContain("evidence_not_published");
    expect(JSON.stringify(result)).not.toContain("ledgers");
    const summary = (await old.record(REF, "summary")) as {
      warnings: string[];
    };
    expect(summary.warnings).not.toContain("evidence_not_published");
    expect((await rejection(old.query(comparables()))).code).toBe(
      "evidence_not_published",
    );
  });
});

describe("property_comparables", () => {
  it("separa directos, respaldo local y modelo, sin la propia casa", async () => {
    const result = await engine().query(
      comparables({ fields: ["group", "ref", "inZone"] }),
    );
    const evidence = (await table.evidence(KEY))!;
    const groups = result.rows.map((row) => String(row[0]));
    expect(groups).toEqual(
      [...groups].sort(
        (a, b) =>
          ["direct", "local", "model"].indexOf(a) -
          ["direct", "local", "model"].indexOf(b),
      ),
    );
    expect(groups.filter((group) => group === "direct")).toHaveLength(
      evidence.comparables.direct.length,
    );
    expect(result.rows.map((row) => row[1])).not.toContain(REF);
    // Cada casa una sola vez, y todas las de la muestra menos ella.
    expect(new Set(result.rows.map((row) => row[1])).size).toBe(35);
    expect(evidence.saleModel?.n).toBe(36);
    expect(
      result.rows.filter((row) => row[0] === "local").every((row) => row[2]),
    ).toBe(true);
  });

  it("isPair marca los pares que cuenta pairsCount", async () => {
    const zone = table.rows.filter(
      (row) => row.ranked === true && row.pairsCount !== null,
    );
    expect(zone.length).toBeGreaterThan(0);
    for (const subject of zone.slice(0, 12)) {
      const rows = comparableRows({
        subject,
        evidence: (await table.evidence(
          String(subject.ref).slice("property:".length),
        ))!,
        rows: table.rows,
        rentals: [],
      });
      expect(rows.filter((row) => row.isPair === true)).toHaveLength(
        Number(subject.pairsCount),
      );
    }
  });

  it("pide la casa y rechaza la que no existe o es un aviso repetido", async () => {
    expect(
      (
        await rejection(
          engine().query(
            queryRequestSchema.parse({ dataset: "property_comparables" }),
          ),
        )
      ).code,
    ).toBe("missing_required_filter");
    expect(
      (
        await rejection(
          engine().query(
            comparables({
              filters: [
                { field: "subject", op: "eq", value: "property:remax-ar.X" },
              ],
            }),
          ),
        )
      ).code,
    ).toBe("not_found");
    const aliased = engineWith((own) => ({
      ...own,
      aliases: { "remax-ar.OTRO": KEY },
    }));
    const error = await rejection(
      aliased.query(
        comparables({
          filters: [
            { field: "subject", op: "eq", value: "property:remax-ar.OTRO" },
          ],
        }),
      ),
    );
    expect(error).toMatchObject({ code: "duplicate_listing", valid: [REF] });
  });

  it("los alquileres van aparte, con su enlace y sin precio de venta", async () => {
    const evidence = (await table.evidence(KEY))!;
    const rental = (
      key: string,
      kind: "unknown" | "furnished" = "unknown",
    ) => ({
      key,
      kind,
      url: `https://www.remax.com.ar/listings/${key}`,
      address: null,
      propertyType: "house" as const,
      barrio: "sintetico norte",
      barrioName: "Sintético Norte",
      monthlyUsd: 500,
      areaM2: 100,
      rooms: 3,
      bedrooms: 2,
      condition: "good" as const,
    });
    const withRent: UnitEvidence = {
      ...evidence,
      possibleDuplicates: ["remax-ar.r2"],
      rentModel: {
        status: "unavailable",
        version: "x",
        n: 2,
        missing: 28,
        monthlyUsd: null,
        peers: 1,
        leftOut: {
          furnished: 1,
          temporary: 0,
          implausible_rent: 0,
          implausible_area: 0,
        },
      },
      comparables: { ...evidence.comparables, rentals: ["remax-ar.r1"] },
    };
    const rows = comparableRows({
      subject: table.rows.find((row) => row.ref === REF)!,
      evidence: withRent,
      rows: table.rows,
      rentals: [
        rental("remax-ar.r1"),
        rental("remax-ar.r2"),
        rental("remax-ar.r3", "furnished"),
        rental(KEY),
      ],
    }).filter((row) => String(row.group).startsWith("rental"));
    expect(
      rows.map((row) => [
        row.group,
        row.priceUsd,
        row.usdPerM2,
        row.possibleDuplicate,
        row.rentalKind,
      ]),
    ).toEqual([
      ["rental_local", null, 5, false, "unknown"],
      ["rental_model", null, 5, true, "unknown"],
      ["rental_furnished", null, 5, false, "furnished"],
    ]);
  });
});
