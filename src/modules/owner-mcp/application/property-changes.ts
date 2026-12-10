import { computeContentHash } from "@/modules/ingestion/domain/content-hash";
import type { SourceRegistryEntry } from "@/modules/ingestion/domain/source-registry-entry";
import type { DealSettingsRevision } from "@/modules/real-estate/application/deal-settings-store";
import {
  CHANGE_PROVENANCE_VERSION,
  CHANGE_REASON_LIMIT,
  plainText,
  settingsBasisSchema,
  SETTINGS_BASIS_KINDS,
  SETTINGS_BASIS_LABELS,
  type SettingsBasis,
} from "@/modules/real-estate/domain/change-provenance";
import { BUSINESS_KINDS } from "@/modules/real-estate/domain/deal-kinds";
import { SETTING_FIELDS } from "@/modules/real-estate/domain/deal-setting-fields";
import {
  DEAL_PARAMETER_KEYS,
  DEAL_PARAMETER_SPECS,
  DEAL_SETTINGS_VERSION,
  dealParameters,
  dealSettingsDraftSchema,
  NO_SETTINGS,
  sameSettings,
  settingsFromDraft,
  type DealParameterKey,
  type DealSettings,
} from "@/modules/real-estate/domain/deal-settings";
import {
  DEFAULT_ALMOST_WITHIN,
  definitionOf,
  REAL_ESTATE_THESIS_VERSION,
  sameDefinition,
  thesisRequestSchema,
  type Thesis,
  type ThesisDefinition,
} from "@/modules/real-estate/domain/real-estate-thesis";

import { EngineError, type ChangeInput } from "../domain/engine-inputs";
import { gate } from "../domain/owner-assistant-rights";
import { PROPERTY_SOURCES, type PropertiesReading } from "./properties-dataset";
import {
  propertyListEffect,
  shownParameter,
  storedParameter,
} from "./simulation";

/**
 * Cambios con vista previa y aprobación (`property-change-1.0.0`, `F14-06`,
 * ADR 0091 sección 7):
 *
 * 1. `prepare_change` valida el cambio con el schema de su página, calcula el
 *    antes y el después y su efecto sobre las listas, y devuelve la revisión
 *    sobre la que se calculó y un hash de todo eso.
 * 2. `apply_change` recibe el cambio entero, el motivo, la revisión y el hash;
 *    el servidor vuelve a preparar con lo guardado **ahora** y guarda sólo si
 *    sale el mismo hash. Una vista previa vieja o un cambio distinto del
 *    mostrado no se guardan.
 *
 * El hash no es un secreto: no prueba que el owner vio nada —eso lo hace el
 * permiso que Claude Code pide en cada `apply_change`—, prueba que lo que se
 * guarda es exactamente lo que se mostró, sobre lo mismo que se mostró.
 */
export const PROPERTY_CHANGE_VERSION = "property-change-1.0.0";

/** Lo guardado contra lo que se prepara un cambio. */
export type ChangeState = {
  readonly settings: DealSettingsRevision | null;
  readonly theses: readonly Thesis[];
  /** Las claves de barrio de la capa de la Municipalidad. */
  readonly barrios: ReadonlySet<string>;
  /** Hoy en Buenos Aires: decide si el mes del ICC ya terminó. */
  readonly today: string;
};

/** Lo que se escribe si el owner aprueba. */
export type ChangeWrite =
  | {
      readonly kind: "property_settings";
      readonly baseRevision: number;
      readonly settings: DealSettings;
      readonly basis: SettingsBasis;
    }
  | {
      readonly kind: "property_thesis";
      readonly thesisId: string | null;
      readonly baseRevision: number;
      readonly definition: ThesisDefinition;
    };

export type PreparedChange = {
  readonly revision: string;
  readonly previewHash: string;
  readonly diff: readonly {
    readonly field: string;
    readonly label: string;
    readonly from: unknown;
    readonly to: unknown;
  }[];
  readonly write: ChangeWrite;
};

const reject = (
  code: string,
  message: string,
  fix: string,
  valid: readonly string[] = [],
) => new EngineError({ code, message, fix, valid });

// ── Números ─────────────────────────────────────────────────────────────────

function prepareSettings(
  change: Extract<ChangeInput, { kind: "property_settings" }>,
  state: ChangeState,
): PreparedChange {
  if (
    change.parameters === undefined &&
    change.iccMonth === undefined &&
    change.off === undefined
  )
    throw reject(
      "empty_change",
      "El cambio no nombra ningún número, ni el mes del ICC, ni los negocios apagados.",
      "Poné en parameters las claves que cambian (get_guide property:parameters).",
    );
  // Antes que cualquier cuenta: bajar un número sin base fabrica negocios.
  if (change.basis === undefined)
    throw reject(
      "basis_required",
      "Cambiar un número de los negocios exige decir en qué se apoya. «Para que aparezcan más negocios» no es una base.",
      "Agregá basis con kind (un presupuesto, un alquiler publicado, una venta cerrada, un índice oficial o una preferencia que el owner dijo) y detail: de quién, de cuándo, cuánto. Si no hay base, no lo cambies: decíselo al owner.",
      SETTINGS_BASIS_KINDS,
    );
  const basis = settingsBasisSchema.safeParse(change.basis);
  if (!basis.success)
    throw reject(
      "invalid_basis",
      "El detalle de la base está vacío o trae caracteres de control.",
      "detail en texto plano: de quién, de cuándo y cuánto.",
    );

  const base = state.settings;
  const previous = base?.settings ?? NO_SETTINGS;
  const values: Partial<Record<DealParameterKey, number>> = {
    ...previous.values,
  };
  for (const key of DEAL_PARAMETER_KEYS) {
    const shown = change.parameters?.[key];
    if (shown === undefined) continue;
    if (shown === null) {
      delete values[key];
      continue;
    }
    const stored = storedParameter(key, shown);
    const { min, max } = DEAL_PARAMETER_SPECS[key];
    if (stored < min || stored > max)
      throw reject(
        "out_of_range",
        `${key} ${shown} está fuera de ${shownParameter(key, min)}–${shownParameter(key, max)}.`,
        "Los por cientos van en % (10 es 10 %); get_guide property:parameters trae cada rango.",
        [`${shownParameter(key, min)}–${shownParameter(key, max)}`],
      );
    values[key] = stored;
  }
  // La misma validación que la página (`TM-03`).
  const draft = dealSettingsDraftSchema.safeParse({
    values,
    iccMonth:
      change.iccMonth === undefined ? previous.iccMonth : change.iccMonth,
    off: change.off ?? previous.off,
  });
  if (!draft.success)
    throw reject(
      "invalid_change",
      "Los números no pasan la validación de Configuración.",
      "Revisá rangos y el mes del ICC en get_guide property:parameters.",
      draft.error.issues.map(
        (issue) => `${issue.path.join(".")}: ${issue.message}`,
      ),
    );
  const settings = settingsFromDraft(draft.data, previous, state.today);
  if (settings === null)
    throw reject(
      "open_month",
      "El mes del ICC todavía no terminó: no tiene dólar de cierre.",
      "Usá un mes que ya terminó.",
    );
  if (sameSettings(previous, settings))
    throw reject(
      "no_change",
      "Con esos valores la configuración queda igual que hoy.",
      "No hace falta guardar nada.",
    );

  const before = dealParameters(previous);
  const after = dealParameters(settings);
  const diff: PreparedChange["diff"][number][] = DEAL_PARAMETER_KEYS.filter(
    (key) => before[key] !== after[key],
  ).map((key) => ({
    field: key,
    label: SETTING_FIELDS[key].label,
    from: shownParameter(key, before[key]),
    to: shownParameter(key, after[key]),
  }));
  if (before.iccMonth !== after.iccMonth)
    diff.push({
      field: "iccMonth",
      label: "Mes del ICC",
      from: before.iccMonth,
      to: after.iccMonth,
    });
  const offBefore = BUSINESS_KINDS.filter(
    (kind) => !before.businesses.includes(kind),
  );
  const offAfter = BUSINESS_KINDS.filter(
    (kind) => !after.businesses.includes(kind),
  );
  if (offBefore.join() !== offAfter.join())
    diff.push({
      field: "off",
      label: "Negocios apagados",
      from: offBefore,
      to: offAfter,
    });

  const baseRevision = base?.revision ?? 0;
  return {
    revision: `settings:${baseRevision}`,
    previewHash: computeContentHash({
      version: PROPERTY_CHANGE_VERSION,
      kind: "property_settings",
      baseRevision,
      settings,
      basis: basis.data,
    }),
    diff,
    write: {
      kind: "property_settings",
      baseRevision,
      settings,
      basis: basis.data,
    },
  };
}

// ── Tesis ───────────────────────────────────────────────────────────────────

const THESIS_LABELS: Readonly<Record<keyof ThesisDefinition, string>> = {
  name: "Nombre",
  dealKind: "Caso",
  barrios: "Barrios",
  includeNeighbors: "Con barrios vecinos",
  propertyTypes: "Tipos",
  priceMinUsd: "Precio mínimo (USD)",
  priceMaxUsd: "Precio máximo (USD)",
  almostWithin: "Casi pasa hasta (%)",
  archived: "Archivada",
};

const shownThesisValue = (key: keyof ThesisDefinition, value: unknown) =>
  key === "almostWithin" ? Number(((value as number) * 100).toFixed(2)) : value;

function prepareThesis(
  change: Extract<ChangeInput, { kind: "property_thesis" }>,
  state: ChangeState,
): PreparedChange {
  const existing =
    change.thesis === "new"
      ? null
      : (state.theses.find((thesis) => thesis.thesisId === change.thesis) ??
        null);
  if (change.thesis !== "new" && existing === null)
    throw reject(
      "not_found",
      `No hay una tesis ${change.thesis}.`,
      "Usá thesis new para crear una, o un id de get_guide property:theses.",
      state.theses.map((thesis) => thesis.thesisId),
    );
  if (existing === null) {
    const missing = (
      ["name", "dealKind", "barrios", "propertyTypes"] as const
    ).filter((key) => change[key] === undefined);
    if (missing.length > 0)
      throw reject(
        "missing_fields",
        `Una tesis nueva necesita ${missing.join(", ")}.`,
        "Completá los campos; el resto tiene un valor por defecto (sin vecinos, sin rango de precio, casi pasa 15 %).",
        missing,
      );
  }
  const from: ThesisDefinition | null =
    existing === null ? null : definitionOf(existing);
  const parsed = thesisRequestSchema.safeParse({
    thesisId: existing?.thesisId ?? null,
    name: change.name ?? from?.name,
    dealKind: change.dealKind ?? from?.dealKind,
    barrios: change.barrios ?? from?.barrios,
    includeNeighbors:
      change.includeNeighbors ?? from?.includeNeighbors ?? false,
    propertyTypes: change.propertyTypes ?? from?.propertyTypes,
    priceMinUsd:
      change.priceMinUsd === undefined
        ? (from?.priceMinUsd ?? null)
        : change.priceMinUsd,
    priceMaxUsd:
      change.priceMaxUsd === undefined
        ? (from?.priceMaxUsd ?? null)
        : change.priceMaxUsd,
    almostWithin:
      change.almostWithinPct === undefined
        ? (from?.almostWithin ?? DEFAULT_ALMOST_WITHIN)
        : change.almostWithinPct / 100,
    archived: change.archived ?? from?.archived ?? false,
  });
  if (!parsed.success)
    throw reject(
      "invalid_change",
      "La tesis no pasa la validación de su página.",
      "Revisá nombre, barrios (1 a 30), tipos, el rango de precio y casi pasa (1 a 50 %).",
      parsed.error.issues.map(
        (issue) => `${issue.path.join(".") || "tesis"}: ${issue.message}`,
      ),
    );
  const unknown = parsed.data.barrios.filter(
    (barrio) => !state.barrios.has(barrio),
  );
  if (unknown.length > 0)
    throw reject(
      "unknown_barrio",
      `La capa de barrios no tiene ${unknown.join(", ")}.`,
      "Usá las claves de la capa, en minúsculas y sin tildes: get_guide property:theses las trae todas.",
      [...state.barrios]
        .filter((key) =>
          unknown.some((name) => key.startsWith(name.slice(0, 3))),
        )
        .slice(0, 20),
    );
  const definition = definitionOf(parsed.data);
  if (from !== null && sameDefinition(from, definition))
    throw reject(
      "no_change",
      "Con esos valores la tesis queda igual que hoy.",
      "No hace falta guardar nada.",
    );

  const keys = Object.keys(THESIS_LABELS) as (keyof ThesisDefinition)[];
  const diff = keys
    .filter(
      (key) =>
        from === null ||
        JSON.stringify(from[key]) !== JSON.stringify(definition[key]),
    )
    .map((key) => ({
      field: key === "almostWithin" ? "almostWithinPct" : key,
      label: THESIS_LABELS[key],
      from: from === null ? null : shownThesisValue(key, from[key]),
      to: shownThesisValue(key, definition[key]),
    }));
  const baseRevision = existing?.revision ?? 0;
  return {
    revision:
      existing === null
        ? "thesis:new"
        : `thesis:${existing.thesisId}:${existing.revision}`,
    previewHash: computeContentHash({
      version: PROPERTY_CHANGE_VERSION,
      kind: "property_thesis",
      thesisId: existing?.thesisId ?? null,
      baseRevision,
      definition,
      // Una tesis nueva se prepara contra las que hay: aplicada una vez, la
      // misma vista previa ya no corresponde y no se crea dos veces.
      theses:
        existing === null
          ? state.theses
              .map((thesis) => `${thesis.thesisId}:${thesis.revision}`)
              .sort()
          : null,
    }),
    diff,
    write: {
      kind: "property_thesis",
      thesisId: existing?.thesisId ?? null,
      baseRevision,
      definition,
    },
  };
}

/** Valida y calcula un cambio contra lo guardado; no escribe. */
export function prepareChange(
  change: ChangeInput,
  state: ChangeState,
): PreparedChange {
  return change.kind === "property_settings"
    ? prepareSettings(change, state)
    : prepareThesis(change, state);
}

/** Cuántas casas entran en una tesis, pasan y casi pasan. */
export type ThesisCounts = {
  readonly matching: number;
  readonly passes: number;
  readonly almost: number;
};

/** El efecto de un cambio preparado sobre lo que el owner mira. */
export function changeEffect(
  prepared: PreparedChange,
  state: ChangeState,
  properties: PropertiesReading,
  registry: readonly SourceRegistryEntry[],
) {
  const { write } = prepared;
  return gate([...PROPERTY_SOURCES], registry, () => {
    if (write.kind === "property_settings")
      return {
        lists: propertyListEffect(properties, dealParameters(write.settings)),
        howToRead:
          "business y rent son las listas Negocios y Renta de /inmuebles: before y after cuentan las que pasan y casi pasan; entered, left y changed nombran las casas que se mueven (hasta 20 de cada una).",
      };
    const counts = properties.thesisCounts;
    const before =
      write.thesisId === null
        ? null
        : (state.theses.find((thesis) => thesis.thesisId === write.thesisId) ??
          null);
    return {
      thesis:
        counts === undefined
          ? null
          : {
              before:
                before === null || before.archived ? null : counts(before),
              after: write.definition.archived
                ? null
                : counts(write.definition),
            },
      howToRead:
        "matching cuenta las casas que entran en la tesis; passes y almost, las que «Hoy» muestra. null: la tesis no existe o está archivada.",
    };
  });
}

/** El motivo del asistente: texto plano, obligatorio. */
export function reasonOf(reason: string): string {
  const parsed = plainText(CHANGE_REASON_LIMIT).safeParse(reason);
  if (!parsed.success)
    throw reject(
      "invalid_reason",
      "El motivo está vacío o trae caracteres de control.",
      "Escribí en una o dos frases por qué se hace el cambio.",
    );
  return parsed.data;
}

export const CHANGE_VERSIONS = {
  change: PROPERTY_CHANGE_VERSION,
  provenance: CHANGE_PROVENANCE_VERSION,
  settings: DEAL_SETTINGS_VERSION,
  thesis: REAL_ESTATE_THESIS_VERSION,
} as const;

/** Para la guía: las bases que valen y qué es cada una. */
export const BASIS_GUIDE = SETTINGS_BASIS_KINDS.map(
  (kind) => `${kind}: ${SETTINGS_BASIS_LABELS[kind]}`,
);
