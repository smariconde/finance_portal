"use server";

import { revalidatePath } from "next/cache";
import { afterResponse } from "@/server/transfer/after-response";
import { z } from "zod";

import { servesRealData } from "@/modules/configuration/domain/config-health";
import {
  undoDealSettings,
  undoThesis,
  type UndoResult,
} from "@/modules/real-estate/application/undo-change";
import { buenosAiresDate } from "@/modules/macro-series/domain/bcra-fx-source";
import {
  dealParameters,
  dealSettingsDraftSchema,
  dealSettingsRequestSchema,
  NO_SETTINGS,
  settingsFromDraft,
  type DealParameters,
} from "@/modules/real-estate/domain/deal-settings";
import {
  filterOpportunities,
  NO_FILTER,
  OPPORTUNITY_READINGS,
  type OpportunityReadingKind,
} from "@/modules/real-estate/domain/opportunity-ranking";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { requestEvaluation } from "@/server/jobs/real-estate-evaluation";
import { getDealSettingsStore } from "@/server/persistence/get-deal-settings-store";
import { getThesisStore } from "@/server/persistence/get-thesis-store";
import {
  loadRealEstate,
  opportunitiesOf,
  type RealEstate,
} from "@/server/real-estate/load-real-estate";

export type DealSettingsSaveResult =
  | "recorded"
  | "unchanged"
  /** Otra pestaña guardó después de abrir ésta. */
  | "conflict"
  /** Un mes del ICC que todavía no terminó no tiene dólar de cierre. */
  | "open_month"
  | "invalid"
  | "unavailable";

/**
 * Guarda los números con que se calculan los negocios (`F13-32`,
 * `deal-settings-1.0.0`). Se trata como un endpoint público (`TM-03`): el modo
 * se resuelve en el pedido, la entrada es un esquema cerrado con cada número en
 * su rango y lo que se guarda lo arma el servidor. Escribe una revisión
 * append-only, no abre red y no devuelve ningún mensaje de error.
 */
export async function saveDealSettings(
  input: unknown,
): Promise<DealSettingsSaveResult> {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) return "unavailable";

  const request = dealSettingsRequestSchema.safeParse(input);
  if (!request.success) return "invalid";
  const { baseRevision, ...draft } = request.data;

  try {
    const store = getDealSettingsStore();
    const now = new Date().toISOString();
    const latest = await store.readLatest();
    const settings = settingsFromDraft(
      draft,
      latest?.settings ?? NO_SETTINGS,
      buenosAiresDate(now),
    );
    if (settings === null) return "open_month";
    const result = await store.append(baseRevision, settings, now);
    if (result === "recorded") {
      revalidatePath("/inmuebles", "layout");
      revalidatePath("/configuracion/inmuebles");
      // Los números mueven cada veredicto: otra corrida enseguida (`F15-03`).
      await requestEvaluation("owner_change", (task) => afterResponse(task));
    }
    return result;
  } catch (error) {
    // Sólo el tipo: el mensaje puede traer host, puerto o SQL (`TM-02`).
    console.error(
      "deal settings save failed",
      error instanceof Error ? error.name : typeof error,
    );
    return "unavailable";
  }
}

/** Cuántas casas pasan y cuántas se negocian. */
export type VerdictCounts = {
  readonly passes: number;
  readonly almost: number;
};

export type DealSettingsPreview =
  | {
      readonly state: "counted";
      readonly readings: Readonly<
        Record<
          OpportunityReadingKind,
          { readonly now: VerdictCounts; readonly draft: VerdictCounts }
        >
      >;
    }
  | { readonly state: "open_month" | "unavailable" };

function countsOf(
  data: RealEstate,
  parameters: DealParameters,
): Record<OpportunityReadingKind, VerdictCounts> {
  const opportunities = opportunitiesOf({ ...data, parameters }, null);
  return Object.fromEntries(
    OPPORTUNITY_READINGS.map((reading) => {
      const { passes, almost } = filterOpportunities(opportunities, {
        ...NO_FILTER,
        reading,
      }).summary.verdicts;
      return [reading, { passes, almost }];
    }),
  ) as Record<OpportunityReadingKind, VerdictCounts>;
}

/**
 * Qué pasaría con esos números, antes de guardarlos: la misma cuenta de la
 * lista con los guardados y con los propuestos. La página la pide sólo después
 * de editar, nunca al abrir. Sólo lee; devuelve conteos.
 */
export async function previewDealSettings(
  input: unknown,
): Promise<DealSettingsPreview> {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) return { state: "unavailable" };

  const draft = dealSettingsDraftSchema.safeParse(input);
  if (!draft.success) return { state: "unavailable" };

  try {
    const now = new Date().toISOString();
    const latest = await getDealSettingsStore().readLatest();
    const settings = settingsFromDraft(
      draft.data,
      latest?.settings ?? NO_SETTINGS,
      buenosAiresDate(now),
    );
    if (settings === null) return { state: "open_month" };
    const data = await loadRealEstate(now);
    const stored = countsOf(data, data.parameters);
    const proposed = countsOf(data, dealParameters(settings));
    return {
      state: "counted",
      readings: {
        business: { now: stored.business, draft: proposed.business },
        rent: { now: stored.rent, draft: proposed.rent },
      },
    };
  } catch (error) {
    console.error(
      "deal settings preview failed",
      error instanceof Error ? error.name : typeof error,
    );
    return { state: "unavailable" };
  }
}

const undoSettingsSchema = z
  .object({ revision: z.number().int().positive().max(2_147_483_647) })
  .strict();
const undoThesisSchema = z
  .object({
    thesisId: z.uuid(),
    revision: z.number().int().positive().max(2_147_483_647),
  })
  .strict();

export type UndoChangeResult = UndoResult | "invalid" | "unavailable";

/**
 * «Deshacer» una revisión de los números (`F14-06`): escribe otra con los de
 * la anterior, que nombra la que deshace. Sólo la última; si otra pestaña o
 * el asistente guardaron en el medio, `conflict`. Entrada cerrada (`TM-03`).
 */
export async function undoDealSettingsRevision(
  input: unknown,
): Promise<UndoChangeResult> {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) return "unavailable";
  const request = undoSettingsSchema.safeParse(input);
  if (!request.success) return "invalid";
  try {
    const result = await undoDealSettings(
      getDealSettingsStore(),
      request.data.revision,
      new Date().toISOString(),
    );
    if (result === "recorded") {
      revalidatePath("/inmuebles", "layout");
      revalidatePath("/configuracion/inmuebles");
      // Los números mueven cada veredicto: otra corrida enseguida (`F15-03`).
      await requestEvaluation("owner_change", (task) => afterResponse(task));
    }
    return result;
  } catch (error) {
    console.error(
      "deal settings undo failed",
      error instanceof Error ? error.name : typeof error,
    );
    return "unavailable";
  }
}

/** «Deshacer» la última revisión de una tesis; la primera se archiva. */
export async function undoThesisRevision(
  input: unknown,
): Promise<UndoChangeResult> {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) return "unavailable";
  const request = undoThesisSchema.safeParse(input);
  if (!request.success) return "invalid";
  try {
    const result = await undoThesis(
      getThesisStore(),
      request.data.thesisId,
      request.data.revision,
      new Date().toISOString(),
    );
    if (result === "recorded") {
      revalidatePath("/inmuebles", "layout");
      revalidatePath("/configuracion/inmuebles");
      // Los números mueven cada veredicto: otra corrida enseguida (`F15-03`).
      await requestEvaluation("owner_change", (task) => afterResponse(task));
    }
    return result;
  } catch (error) {
    console.error(
      "thesis undo failed",
      error instanceof Error ? error.name : typeof error,
    );
    return "unavailable";
  }
}
