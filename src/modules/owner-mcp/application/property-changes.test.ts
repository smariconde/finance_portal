import { beforeAll, describe, expect, it } from "vitest";

import { DEMO_SOURCE_REGISTRY } from "@/modules/ingestion/infrastructure/demo-source-registry";
import {
  syntheticPortal,
  type SyntheticPortal,
} from "@/modules/owner-mcp-evals/infrastructure/synthetic-portal";
import {
  syntheticChangeStores,
  syntheticEngineReaders,
  syntheticNotebook,
} from "@/modules/owner-mcp-evals/infrastructure/synthetic-readers";
import {
  undoDealSettings,
  undoThesis,
} from "@/modules/real-estate/application/undo-change";
import { NO_SETTINGS } from "@/modules/real-estate/domain/deal-settings";

import {
  applyChangeInputSchema,
  EngineError,
  prepareChangeInputSchema,
} from "../domain/engine-inputs";
import { boundedJson } from "../domain/mcp-tool-catalog";
import { createMcpEngine } from "./mcp-engine";

let portal: SyntheticPortal;
beforeAll(async () => {
  portal = await syntheticPortal();
});

/** Un motor sobre stores en memoria; `admitted` cuenta las escrituras gastadas. */
function setup(
  verdict: "allowed" | "disabled" | "exhausted" = "allowed",
  stores = syntheticChangeStores(),
) {
  const notebook = syntheticNotebook(portal);
  const spent = { count: 0 };
  const engine = createMcpEngine({
    readers: syntheticEngineReaders(portal, notebook, stores),
    registry: DEMO_SOURCE_REGISTRY,
    writer: {
      admit: async () => {
        spent.count += 1;
        return verdict;
      },
      appendNote: notebook.append,
      changes: {
        appendSettings: stores.settings.append,
        appendThesis: stores.theses.append,
      },
    },
  });
  return { engine, stores, spent };
}

const prepare = (
  engine: ReturnType<typeof createMcpEngine>,
  change: Record<string, unknown>,
) => engine.prepareChange(prepareChangeInputSchema.parse({ change }).change);

const apply = (
  engine: ReturnType<typeof createMcpEngine>,
  input: Record<string, unknown>,
) => engine.applyChange(applyChangeInputSchema.parse(input));

async function rejection(promise: Promise<unknown>): Promise<EngineError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof EngineError) return error;
    throw error;
  }
  throw new Error("expected a rejection");
}

const QUOTE = {
  kind: "quote",
  detail:
    "Presupuesto de Obras Norte del 2026-11-28: terminaciones a 0,25 ICC.",
} as const;
const FINISHES = {
  kind: "property_settings",
  parameters: { worksFinishes: 0.25 },
  basis: QUOTE,
} as const;

describe("prepare_change y apply_change (F14-06)", () => {
  it("un número sin base se rechaza antes de calcular nada", async () => {
    const { engine, stores, spent } = setup();
    const error = await rejection(
      prepare(engine, {
        kind: "property_settings",
        parameters: { worksFinishes: 10 },
      }),
    );
    expect(error.code).toBe("basis_required");
    expect(error.valid).toContain("quote");
    expect(stores.settings.revisions()).toHaveLength(0);
    expect(spent.count).toBe(0);
  });

  it("la vista previa muestra antes, después y efecto, y no guarda", async () => {
    const { engine, stores, spent } = setup();
    const preview = await prepare(engine, FINISHES);
    expect(preview.stored).toBe(false);
    expect(preview.revision).toBe("settings:0");
    expect(preview.previewHash).toMatch(/^[0-9a-f]{64}$/u);
    expect(preview.diff).toEqual([
      {
        field: "worksFinishes",
        label: expect.any(String),
        from: 0.2,
        to: 0.25,
      },
    ]);
    expect(preview.effect).toMatchObject({
      withheld: null,
      lists: {
        business: { before: expect.any(Object), after: expect.any(Object) },
        rent: { before: expect.any(Object), after: expect.any(Object) },
      },
    });
    expect(boundedJson(preview).text.length).toBeLessThan(40_000);
    expect(stores.settings.revisions()).toHaveLength(0);
    expect(spent.count).toBe(0);
  });

  it("aplicada tal cual, guarda autor, motivo y base sobre la revisión mostrada", async () => {
    const { engine, stores, spent } = setup();
    const preview = await prepare(engine, FINISHES);
    const applied = await apply(engine, {
      change: FINISHES,
      reason: "El owner pidió usar el presupuesto que recibió.",
      revision: preview.revision,
      previewHash: preview.previewHash,
    });
    expect(applied.applied).toMatchObject({
      kind: "property_settings",
      revision: "settings:1",
    });
    expect(spent.count).toBe(1);
    const [stored] = stores.settings.revisions();
    expect(stored.settings.values).toEqual({ worksFinishes: 0.25 });
    expect(stored.provenance).toEqual({
      author: "assistant",
      reason: "El owner pidió usar el presupuesto que recibió.",
      basis: QUOTE,
      undoesRevision: null,
    });
  });

  it("una vista previa vieja no se guarda: ni dos veces, ni después de otro guardado", async () => {
    const { engine, stores } = setup();
    const preview = await prepare(engine, FINISHES);
    const input = {
      change: FINISHES,
      reason: "Presupuesto recibido.",
      revision: preview.revision,
      previewHash: preview.previewHash,
    };
    await apply(engine, input);
    // El motor lee una vez por pedido: el segundo intento es otro pedido.
    const { engine: next, spent } = setup("allowed", stores);
    expect((await rejection(apply(next, input))).code).toBe("stale_preview");
    expect(stores.settings.revisions()).toHaveLength(1);
    expect(spent.count).toBe(0);

    const other = setup();
    const fresh = await prepare(other.engine, FINISHES);
    await other.stores.settings.append(
      0,
      { ...NO_SETTINGS, values: { annualReturn: 0.2 } },
      "2026-12-01T12:00:00.000Z",
    );
    const after = setup("allowed", other.stores);
    expect(
      (
        await rejection(
          apply(after.engine, {
            change: FINISHES,
            reason: "Presupuesto recibido.",
            revision: fresh.revision,
            previewHash: fresh.previewHash,
          }),
        )
      ).code,
    ).toBe("stale_preview");
    expect(other.stores.settings.revisions()).toHaveLength(1);
  });

  it("un cambio distinto del mostrado no se guarda", async () => {
    const { engine, stores, spent } = setup();
    const preview = await prepare(engine, FINISHES);
    const error = await rejection(
      apply(engine, {
        change: { ...FINISHES, parameters: { worksFinishes: 0.5 } },
        reason: "Presupuesto recibido.",
        revision: preview.revision,
        previewHash: preview.previewHash,
      }),
    );
    expect(error.code).toBe("stale_preview");
    const otherBasis = await rejection(
      apply(engine, {
        change: {
          ...FINISHES,
          basis: { kind: "owner_preference", detail: "x" },
        },
        reason: "Presupuesto recibido.",
        revision: preview.revision,
        previewHash: preview.previewHash,
      }),
    );
    expect(otherBasis.code).toBe("stale_preview");
    expect(stores.settings.revisions()).toHaveLength(0);
    expect(spent.count).toBe(0);
  });

  it("sin motivo, fuera de rango o sin cambios se rechaza sin gastar", async () => {
    const { engine, spent } = setup();
    const preview = await prepare(engine, FINISHES);
    expect(
      (
        await rejection(
          apply(engine, {
            change: FINISHES,
            reason: "   ",
            revision: preview.revision,
            previewHash: preview.previewHash,
          }),
        )
      ).code,
    ).toBe("invalid_reason");
    expect(
      (
        await rejection(
          prepare(engine, {
            ...FINISHES,
            parameters: { worksFinishes: 9 },
          }),
        )
      ).code,
    ).toBe("out_of_range");
    expect(
      (
        await rejection(
          prepare(engine, { ...FINISHES, parameters: { worksFinishes: 0.2 } }),
        )
      ).code,
    ).toBe("no_change");
    expect(spent.count).toBe(0);
  });

  it("con las escrituras apagadas no guarda nada", async () => {
    const { engine, stores } = setup("disabled");
    const preview = await prepare(engine, FINISHES);
    const error = await rejection(
      apply(engine, {
        change: FINISHES,
        reason: "Presupuesto recibido.",
        revision: preview.revision,
        previewHash: preview.previewHash,
      }),
    );
    expect(error.code).toBe("writes_disabled");
    expect(stores.settings.revisions()).toHaveLength(0);
  });

  it("una tesis nueva se crea una sola vez y dice cuántas casas entran", async () => {
    const { engine, stores } = setup();
    const change = {
      kind: "property_thesis",
      thesis: "new",
      name: "Casas al norte",
      dealKind: "flip",
      barrios: ["sintetico norte"],
      propertyTypes: ["house"],
    };
    const preview = await prepare(engine, change);
    expect(preview.revision).toBe("thesis:new");
    expect(preview.effect).toMatchObject({
      withheld: null,
      thesis: { before: null, after: { matching: 12 } },
    });
    const input = {
      change,
      reason: "El owner quiere seguir el norte.",
      revision: preview.revision,
      previewHash: preview.previewHash,
    };
    const applied = await apply(engine, input);
    expect(applied.applied).toMatchObject({ kind: "property_thesis" });
    const again = setup("allowed", stores);
    expect((await rejection(apply(again.engine, input))).code).toBe(
      "stale_preview",
    );
    const revisions = stores.theses.revisions();
    expect(revisions).toHaveLength(1);
    expect(revisions[0].provenance).toMatchObject({
      author: "assistant",
      reason: "El owner quiere seguir el norte.",
    });
  });

  it("una tesis existente cambia sólo lo nombrado y rechaza un barrio que no existe", async () => {
    const stores = syntheticChangeStores();
    const created = await stores.theses.append(
      null,
      {
        name: "Norte",
        dealKind: "flip",
        barrios: ["sintetico norte"],
        includeNeighbors: false,
        propertyTypes: ["house"],
        priceMinUsd: null,
        priceMaxUsd: null,
        almostWithin: 0.15,
        archived: false,
      },
      "2026-12-01T12:00:00.000Z",
    );
    if (created.result !== "recorded") throw new Error("seed");
    const { engine } = setup("allowed", stores);
    const preview = await prepare(engine, {
      kind: "property_thesis",
      thesis: created.thesisId,
      almostWithinPct: 20,
    });
    expect(preview.revision).toBe(`thesis:${created.thesisId}:1`);
    expect(preview.diff).toEqual([
      {
        field: "almostWithinPct",
        label: expect.any(String),
        from: 15,
        to: 20,
      },
    ]);
    const error = await rejection(
      prepare(engine, {
        kind: "property_thesis",
        thesis: created.thesisId,
        barrios: ["nueva cordoba"],
      }),
    );
    expect(error.code).toBe("unknown_barrio");
  });

  it("la guía de tesis trae los ids, los campos y las claves de barrio", async () => {
    const { engine } = setup();
    const guide = await engine.guide("property:theses");
    expect("guide" in guide && guide.guide).toMatchObject({
      theses: [],
      barrioKeys: ["sintetico este", "sintetico norte", "sintetico sur"],
    });
  });
});

describe("Deshacer del owner (change-provenance-1.0.0)", () => {
  it("vuelve a los números anteriores y nombra la revisión que deshace", async () => {
    const { settings } = syntheticChangeStores();
    await settings.append(
      0,
      { ...NO_SETTINGS, values: { annualReturn: 0.2 } },
      "2026-12-01T12:00:00.000Z",
    );
    await settings.append(
      1,
      { ...NO_SETTINGS, values: { annualReturn: 0.1 } },
      "2026-12-02T12:00:00.000Z",
    );
    expect(
      await undoDealSettings(settings, 1, "2026-12-03T12:00:00.000Z"),
    ).toBe("conflict");
    expect(
      await undoDealSettings(settings, 2, "2026-12-03T12:00:00.000Z"),
    ).toBe("recorded");
    const latest = await settings.readLatest();
    expect(latest).toMatchObject({
      revision: 3,
      settings: { values: { annualReturn: 0.2 } },
      provenance: { author: "owner", undoesRevision: 2 },
    });
  });

  it("deshacer la creación de una tesis la archiva; deshacer un cambio la devuelve", async () => {
    const { theses } = syntheticChangeStores();
    const created = await theses.append(
      null,
      {
        name: "Norte",
        dealKind: "flip",
        barrios: ["sintetico norte"],
        includeNeighbors: false,
        propertyTypes: ["house"],
        priceMinUsd: null,
        priceMaxUsd: null,
        almostWithin: 0.15,
        archived: false,
      },
      "2026-12-01T12:00:00.000Z",
    );
    if (created.result !== "recorded") throw new Error("seed");
    const id = created.thesisId;
    await theses.append(
      id,
      { ...(await theses.readRevision(id, 1))!, almostWithin: 0.3 },
      "2026-12-02T12:00:00.000Z",
    );
    expect(await undoThesis(theses, id, 2, "2026-12-03T12:00:00.000Z")).toBe(
      "recorded",
    );
    expect(await theses.readRevision(id, 3)).toMatchObject({
      almostWithin: 0.15,
      archived: false,
      provenance: { undoesRevision: 2 },
    });
    expect(await undoThesis(theses, id, 1, "2026-12-04T12:00:00.000Z")).toBe(
      "conflict",
    );
  });
});
