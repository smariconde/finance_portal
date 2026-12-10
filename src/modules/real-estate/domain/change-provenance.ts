import { z } from "zod";

/**
 * Quién cambió un número o una tesis de inmuebles y por qué
 * (`change-provenance-1.0.0`, `F14-06`, ADR 0091 sección 7).
 *
 * - **El owner** cambia desde su página con un botón: sin motivo que llenar.
 * - **El asistente** cambia sólo por `apply_change`, con el permiso del owner
 *   en cada llamada, y siempre dice por qué.
 * - **Un número** del asistente dice además en qué se apoya: un presupuesto,
 *   un alquiler publicado, una venta cerrada, un índice oficial o una
 *   preferencia del owner. Bajar el costo de obra «para que aparezcan más
 *   negocios» no es una base: así se fabrican negocios.
 * - **Deshacer** es otra revisión que vuelve a los valores de la anterior y
 *   nombra la que deshace; nada se borra.
 */
export const CHANGE_PROVENANCE_VERSION = "change-provenance-1.0.0";

export const CHANGE_AUTHORS = ["owner", "assistant"] as const;
export type ChangeAuthor = (typeof CHANGE_AUTHORS)[number];

export const SETTINGS_BASIS_KINDS = [
  "quote",
  "published_rent",
  "closed_sale",
  "official_index",
  "owner_preference",
] as const;
export type SettingsBasisKind = (typeof SETTINGS_BASIS_KINDS)[number];

export const SETTINGS_BASIS_LABELS: Readonly<
  Record<SettingsBasisKind, string>
> = {
  quote: "Presupuesto",
  published_rent: "Alquiler publicado",
  closed_sale: "Venta cerrada",
  official_index: "Índice oficial",
  owner_preference: "Preferencia del owner",
};

export const CHANGE_REASON_LIMIT = 500;
export const BASIS_DETAIL_LIMIT = 300;

const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u;

/** Texto plano de una línea o un párrafo: sin caracteres de control. */
export const plainText = (limit: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(limit)
    .refine((value) => !CONTROL.test(value), "control_char");

export const settingsBasisSchema = z.strictObject({
  kind: z.enum(SETTINGS_BASIS_KINDS),
  detail: plainText(BASIS_DETAIL_LIMIT),
});
export type SettingsBasis = z.output<typeof settingsBasisSchema>;

export type ChangeProvenance = {
  readonly author: ChangeAuthor;
  /** Obligatorio para el asistente. */
  readonly reason: string | null;
  /** En qué se apoya un número del asistente; `null` en una tesis. */
  readonly basis: SettingsBasis | null;
  /** La revisión que ésta deshace. */
  readonly undoesRevision: number | null;
};

/** Lo que guarda la página del owner: él mismo, sin motivo. */
export const OWNER_EDIT: ChangeProvenance = {
  author: "owner",
  reason: null,
  basis: null,
  undoesRevision: null,
};

/** Un «Deshacer» del owner sobre una revisión. */
export const ownerUndo = (revision: number): ChangeProvenance => ({
  ...OWNER_EDIT,
  undoesRevision: revision,
});

/** Lo guardado, leído con las reglas de hoy; lo que no se lee es del owner. */
export function readProvenance(row: {
  readonly author: string;
  readonly reason: string | null;
  readonly basis?: unknown;
  readonly undoesRevision: number | null;
}): ChangeProvenance {
  const basis = settingsBasisSchema.safeParse(row.basis);
  return {
    author: row.author === "assistant" ? "assistant" : "owner",
    reason: row.reason,
    basis: basis.success ? basis.data : null,
    undoesRevision: row.undoesRevision,
  };
}
