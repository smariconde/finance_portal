import { beforeAll, describe, expect, it } from "vitest";

import { DEMO_SOURCE_REGISTRY } from "@/modules/ingestion/infrastructure/demo-source-registry";
import {
  syntheticPortal,
  type SyntheticPortal,
} from "@/modules/owner-mcp-evals/infrastructure/synthetic-portal";
import { syntheticEngineReaders } from "@/modules/owner-mcp-evals/infrastructure/synthetic-readers";

import { EngineError } from "../domain/engine-inputs";
import { queryRequestSchema } from "../domain/query-data";
import { createMcpEngine, type EngineReaders } from "./mcp-engine";

let portal: SyntheticPortal;
beforeAll(async () => {
  portal = await syntheticPortal();
});

const engine = (savings: EngineReaders["savings"] = portal.savings) =>
  createMcpEngine({
    readers: { ...syntheticEngineReaders(portal), savings },
    registry: DEMO_SOURCE_REGISTRY,
  });
const query = (input: object = {}, savings?: EngineReaders["savings"]) =>
  engine(savings).query(
    queryRequestSchema.parse({ dataset: "savings_positions", ...input }),
  );

describe("los ahorros para el asistente", () => {
  it("las filas suman el total de la página, con los saldos", async () => {
    const result = await query({ fields: ["valueUsd", "weightPct"] });
    const total = (index: number) =>
      result.rows.reduce((sum, row) => sum + Number(row[index]), 0);
    const { portfolio } = (await portal.savings())!;
    expect(result.rows).toHaveLength(4);
    expect(total(0)).toBeCloseTo(Number(portfolio.totalUsd), 1);
    expect(total(1)).toBeCloseTo(100, 1);
  });

  it("dice de cuándo es la lectura y si coincide con Balanz", async () => {
    expect(await query()).toMatchObject({
      asOf: "2026-11-30",
      context: { matchesBroker: true, days: 1, stale: false },
    });
  });

  it("es otra cartera: ni un titular, ni una fila de la familiar", async () => {
    const mine = JSON.stringify(await query());
    expect(mine).not.toMatch(/holder|Titular/u);
    const family = JSON.stringify(
      await engine().query(
        queryRequestSchema.parse({ dataset: "wealth_positions" }),
      ),
    );
    expect(family).not.toContain("Balanz");
  });

  it("sin lecturas lo dice; sin base, también", async () => {
    expect(await query({}, async () => null)).toMatchObject({
      rows: [],
      context: { note: expect.stringContaining("ninguna lectura") },
    });
    const failure = await query({}, null).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(EngineError);
    expect((failure as EngineError).code).toBe("savings_unavailable");
    expect((await engine(null).overview()).areas.companies).toMatchObject({
      status: "available",
    });
  });

  describe("su historia", () => {
    const history = (
      input: object,
      savingsHistory: EngineReaders["savingsHistory"] = portal.savingsHistory,
    ) =>
      createMcpEngine({
        readers: { ...syntheticEngineReaders(portal), savingsHistory },
        registry: DEMO_SOURCE_REGISTRY,
      }).query(queryRequestSchema.parse(input));
    const cells = ({ columns, rows }: Awaited<ReturnType<typeof history>>) =>
      rows.map((row) =>
        Object.fromEntries(
          columns.map(({ name }, index) => [name, row[index]]),
        ),
      );

    it("el rendimiento es una fila en dólares, sin titular", async () => {
      const result = await history({ dataset: "savings_returns" });
      const { returns } = await portal.savingsHistory();
      expect(returns.ok).toBe(true);
      if (!returns.ok) return;
      expect(result.asOf).toBe(returns.returns.to);
      expect(cells(result)).toHaveLength(1);
      expect(
        Number(cells(result)[0]!["valueUsd"] ?? cells(result)[0]!["value"]),
      ).toBeCloseTo(Number(returns.returns.value), 1);
      expect(JSON.stringify(result)).not.toMatch(/holder|Titular/u);
    });

    it("los movimientos se filtran y se suman por moneda", async () => {
      const result = await history({
        dataset: "savings_movements",
        filters: [{ field: "kind", op: "in", value: ["dividend", "interest"] }],
      });
      expect(cells(result)).toMatchObject([
        { kind: "interest", symbol: "SYN30", currency: "USD" },
        { kind: "dividend", symbol: "SYNA", currency: "USD_7000" },
      ]);
      expect(result.context).toMatchObject({
        complete: true,
        units: { status: "matches" },
      });
    });

    it("sin movimientos leídos lo dice; sin base, también", async () => {
      const reading = await portal.savingsHistory();
      expect(
        await history({ dataset: "savings_movements" }, async () => ({
          ...reading,
          operations: [],
          coverage: null,
        })),
      ).toMatchObject({
        rows: [],
        context: { note: expect.stringContaining("ningún movimiento") },
      });
      for (const dataset of ["savings_returns", "savings_movements"])
        await expect(history({ dataset }, null)).rejects.toMatchObject({
          code: "savings_unavailable",
        });
    });
  });
});
