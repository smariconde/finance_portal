import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  holders: [] as object[],
  scopes: [] as (ReadonlyMap<string, string> | null)[],
}));

vi.mock("@/server/persistence/trading/get-wealth-holder-store", () => ({
  getWealthHolderStore: () => ({ listHolders: async () => state.holders }),
}));
vi.mock("./idle-cash", () => ({
  loadIdleCash: async (
    _selected: null,
    _now: string,
    scope: ReadonlyMap<string, string> | null,
  ) => void state.scopes.push(scope),
}));
vi.mock("./fixed-income", () => ({ loadFixedIncomeView: vi.fn() }));
vi.mock("./flows", () => ({ loadScopedFlows: vi.fn() }));
vi.mock("./plan", () => ({ loadPlanView: vi.fn(), routeStored: vi.fn() }));
vi.mock("./returns", () => ({ loadScopedReturns: vi.fn() }));
vi.mock("./wealth-portfolio", () => ({ loadWealthView: vi.fn() }));

import { assistantWealthReaders } from "./assistant";
import { scopedHolders } from "./holder-scope";

const holder = (holderId: string, name: string, assistantAllowed: boolean) => ({
  holderId,
  name,
  assistantAllowed,
  connections: { mcp: null, api: null },
});

beforeEach(() => {
  state.scopes = [];
  state.holders = [
    holder("id-uno", "Nombre Inventado", false),
    holder("id-dos", "Otra Persona", true),
  ];
});

describe("el alcance del asistente", () => {
  it("nombra a los titulares por orden de alta y nunca con su nombre", async () => {
    const holders = await assistantWealthReaders().holders();
    expect(holders.map(({ label, allowed }) => [label, allowed])).toEqual([
      ["Titular A", false],
      ["Titular B", true],
    ]);
    expect(JSON.stringify(holders)).not.toMatch(/Inventado|Persona|id-/u);
  });

  it("sólo pasa a las lecturas a quien dio permiso", async () => {
    await assistantWealthReaders().idleCash();
    expect(state.scopes).toEqual([new Map([["id-dos", "Titular B"]])]);
    expect(
      (await scopedHolders(state.scopes[0]!)).map(({ name }) => name),
    ).toEqual(["Titular B"]);
  });

  it("sin nadie con permiso el alcance es vacío, nunca todos", async () => {
    state.holders = [holder("id-uno", "Nombre Inventado", false)];
    await assistantWealthReaders().idleCash();
    expect(state.scopes).toEqual([new Map()]);
    expect(await scopedHolders(state.scopes[0]!)).toEqual([]);
  });
});
