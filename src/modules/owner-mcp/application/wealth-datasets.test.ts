import { beforeAll, describe, expect, it } from "vitest";

import { DEMO_SOURCE_REGISTRY } from "@/modules/ingestion/infrastructure/demo-source-registry";
import {
  SYNTHETIC_NOW,
  syntheticPortal,
  type SyntheticPortal,
} from "@/modules/owner-mcp-evals/infrastructure/synthetic-portal";
import { syntheticEngineReaders } from "@/modules/owner-mcp-evals/infrastructure/synthetic-readers";
import { syntheticWealth } from "@/modules/owner-mcp-evals/infrastructure/synthetic-wealth";

import { EngineError, simulateInputSchema } from "../domain/engine-inputs";
import { queryRequestSchema } from "../domain/query-data";
import { createMcpEngine } from "./mcp-engine";

let portal: SyntheticPortal;
beforeAll(async () => {
  portal = await syntheticPortal();
});

const engine = (allowed: readonly string[] | null = ["a", "b"]) =>
  createMcpEngine({
    readers: {
      ...syntheticEngineReaders(portal),
      wealth: allowed === null ? null : syntheticWealth(SYNTHETIC_NOW, allowed),
    },
    registry: DEMO_SOURCE_REGISTRY,
  });
const query = (input: object, allowed?: readonly string[] | null) =>
  engine(allowed).query(queryRequestSchema.parse(input));
const contribute = (contribution: object, allowed?: readonly string[]) =>
  engine(allowed).simulate(
    simulateInputSchema.parse({
      model: "contribution",
      scenarios: [{ contribution }],
    }),
  );
const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    if (error instanceof EngineError) return error.code;
    throw error;
  }
  return null;
};
const usd = { field: "currency", op: "eq", value: "USD" };

describe("el patrimonio para el asistente", () => {
  it("las posiciones suman lo mismo que la página", async () => {
    const result = await query({
      dataset: "wealth_positions",
      fields: ["valueUsd", "weightPct"],
    });
    const total = (index: number) =>
      result.rows.reduce((sum, row) => sum + Number(row[index]), 0);
    const { totalUsd } = await syntheticWealth(SYNTHETIC_NOW).portfolio();
    expect(total(0)).toBe(Number(totalUsd));
    expect(total(1)).toBeCloseTo(100, 1);
  });

  it("el rendimiento separa lo aportado de lo ganado, por titular y juntos", async () => {
    const result = await query({
      dataset: "wealth_returns",
      fields: ["holder", "contributed", "value", "gain"],
      filters: [usd],
    });
    expect(result.rows).toEqual([
      ["Juntos", "9300.00", "10000.00", "700.00"],
      ["Titular A", "5400.00", "6000.00", "600.00"],
      ["Titular B", "3900.00", "4000.00", "100.00"],
    ]);
  });

  it("sin moneda no mide: pesos y dólares no se mezclan", async () => {
    expect(await codeOf(query({ dataset: "wealth_returns" }))).not.toBeNull();
  });

  it("el aporte simulado sale del plan y dice que no se guardó", async () => {
    const text = JSON.stringify(
      await contribute({ amount: 2000, currency: "USD", source: "new" }),
    );
    expect(text).toContain('"stored":false');
    expect(text).toContain('"symbol":"SYNX","units":"200"');
  });

  it("ninguna respuesta lleva el identificador interno de un titular", async () => {
    const answers = [
      await query({ dataset: "wealth_positions" }),
      await query({ dataset: "wealth_flows" }),
      await query({ dataset: "wealth_returns", filters: [usd] }),
      await engine().record("wealth:plan", "summary"),
      await engine().record("wealth:cash", "summary"),
      await contribute({ amount: 2000, currency: "USD", source: "new" }),
    ];
    expect(JSON.stringify(answers)).not.toContain("holderId");
  });

  it("poner al día pasa lo que contesta la sincronización, y sin ella lo dice", async () => {
    const readers = syntheticEngineReaders(portal);
    const base = { readers, registry: DEMO_SOURCE_REGISTRY };
    const result = { state: "in_progress", read: 3, failures: [] } as const;
    expect(
      await createMcpEngine({
        ...base,
        refreshAccounts: async () => result,
      }).refreshAccounts(),
    ).toMatchObject(result);
    expect(await codeOf(createMcpEngine(base).refreshAccounts())).toBe(
      "wealth_unavailable",
    );
  });

  it("sin base de patrimonio lo dice, y el resto responde", async () => {
    expect(await codeOf(query({ dataset: "wealth_positions" }, null))).toBe(
      "wealth_unavailable",
    );
    expect((await query({ dataset: "companies" }, null)).rows).not.toEqual([]);
  });
});

describe("un titular que apagó su permiso", () => {
  const only = ["a"];

  it.each([
    ["wealth_positions", []],
    ["wealth_flows", []],
    ["wealth_returns", [usd]],
  ])("%s no trae lo suyo y lo nombra", async (dataset, filters) => {
    const result = await query({ dataset, filters }, only);
    const text = JSON.stringify(result);
    expect(result.rows.length).toBeGreaterThan(0);
    expect(text).toContain("holder_permission_off");
    // Ni sus instrumentos ni un total de los dos: se podría deducir por resta.
    expect(text).not.toMatch(/SYN2O|Juntos|10000\.00/u);
  });

  it("los pesos son sobre lo que se ve", async () => {
    const { rows } = await query(
      { dataset: "wealth_positions", fields: ["weightPct"] },
      only,
    );
    expect(rows.reduce((sum, [weight]) => sum + Number(weight), 0)).toBeCloseTo(
      100,
      1,
    );
  });

  it("el plan no dice cómo va y no se reparte ningún aporte", async () => {
    const plan = JSON.stringify(
      await engine(only).record("wealth:plan", "summary"),
    );
    expect(plan).toContain('"blocked":"holder_permission_off"');
    expect(plan).not.toMatch(/totalUsd|SYN2O|Emisor Sintético/u);
    expect(
      await codeOf(
        contribute({ amount: 2000, currency: "USD", source: "new" }, only),
      ),
    ).toBe("holder_permission_off");
  });

  it("la plata quieta es sólo la visible", async () => {
    const text = JSON.stringify(
      await engine(only).record("wealth:cash", "summary"),
    );
    expect(text).toContain('"hiddenHolders":["Titular B"]');
    expect(text).not.toContain('"holder":"Titular B"');
  });

  it("los bonos marcan como propios sólo los del titular visible", async () => {
    const { rows } = await query(
      { dataset: "bonds", fields: ["symbol", "held"] },
      only,
    );
    expect(rows).toEqual([
      ["SYN1O", true],
      ["SYN2O", false],
    ]);
  });
});
