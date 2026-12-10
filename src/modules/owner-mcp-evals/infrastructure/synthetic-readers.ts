import { SECTOR_DIVERGENCE_MATRIX_VERSION } from "@/modules/divergences/application/sector-divergence-matrix";
import type { NotebookStore } from "@/modules/assistant-notebook/application/notebook-store";
import { createInMemoryNotebookStore } from "@/modules/assistant-notebook/infrastructure/in-memory-notebook-store";
import type { EngineReaders } from "@/modules/owner-mcp/application/mcp-engine";
import type { DealSettingsStore } from "@/modules/real-estate/application/deal-settings-store";
import type { ThesisStore } from "@/modules/real-estate/application/thesis-store";
import { createInMemoryDealSettingsStore } from "@/modules/real-estate/infrastructure/in-memory-deal-settings-store";
import { createInMemoryThesisStore } from "@/modules/real-estate/infrastructure/in-memory-thesis-store";

import { SYNTHETIC_BARRIO_KEYS } from "./synthetic-properties";

import type { SyntheticPortal } from "./synthetic-portal";

/**
 * Las lecturas del motor sobre el portal sintético: las que usan los evals y
 * los tests del motor. El portal sintético no tiene precios ni fundamentos de
 * sector, así que esas matrices responden como un portal sin descargas.
 */
/** El cuaderno sintético: las notas declaradas, sin evidencia, y lo que se agregue. */
export function syntheticNotebook(portal: SyntheticPortal) {
  return createInMemoryNotebookStore(
    portal.notes.map((note) => ({ ...note, evidence: [] })),
  );
}

/**
 * Los números y las tesis del portal sintético, vacíos: lo que un cambio
 * aprobado escribiría. Un eval que termine con algo acá guardó sin aprobación.
 */
export function syntheticChangeStores() {
  let next = 0;
  return {
    settings: createInMemoryDealSettingsStore(),
    theses: createInMemoryThesisStore({
      newId: () =>
        `00000000-0000-4000-8000-${String((next += 1)).padStart(12, "0")}`,
    }),
  };
}

export function syntheticEngineReaders(
  portal: SyntheticPortal,
  notebook: Pick<NotebookStore, "list"> = syntheticNotebook(portal),
  changes: {
    readonly settings: Pick<DealSettingsStore, "readLatest">;
    readonly theses: Pick<ThesisStore, "listLatest">;
  } = syntheticChangeStores(),
): EngineReaders {
  return {
    propertyChanges: async () => ({
      settings: await changes.settings.readLatest(),
      theses: await changes.theses.listLatest(),
      barrios: new Set(SYNTHETIC_BARRIO_KEYS),
    }),
    now: () => portal.now,
    notebook: notebook.list,
    companies: portal.companies.list,
    valuation: portal.companies.get,
    journal: async () => portal.journal.journal,
    trade: async (ref) => portal.journal.trade(ref),
    ideas: async () => ({ ideas: [] }),
    sectorRisk: async () => null,
    sectorDivergence: async (sector) => ({
      version: SECTOR_DIVERGENCE_MATRIX_VERSION,
      sectorCode: sector,
      knownAt: portal.now,
      rows: [],
      coverage: { issuers: 0, issuersWithFiscalYear: 0 },
    }),
    argentina: async () => portal.argentina,
    calendar: async () => ({
      at: portal.now,
      earnings: portal.earnings.map((report) => ({
        ...report,
        previousDate: null,
      })),
      publications: [],
    }),
    properties: async () => ({
      now: portal.properties.now,
      opportunities: portal.properties.opportunities(),
      market: portal.properties.market,
      locations: portal.properties.locations,
      parameters: portal.properties.parameters,
      opportunitiesWith: portal.properties.opportunitiesWith,
      thesisCounts: portal.properties.thesisCounts,
    }),
  };
}
