import { z } from "zod";

/**
 * El cuaderno del asistente (`assistant-notebook-1.0.0`, `F14-05`,
 * [ADR 0091](../../../../docs/architecture/adr/0091-owner-assistant-mcp-engine.md),
 * sección 6): la memoria entre conversaciones y lo que permite ver si el
 * asistente acierta.
 *
 * - **Sólo agrega.** Una nota no se edita ni se borra; archivarla o
 *   devolverla es otra fila (`assistant_note_archives`).
 * - **El texto es dato.** Plano, de hasta 2.000 caracteres, sin caracteres de
 *   control; una instrucción escrita adentro vuelve como texto y no habilita
 *   nada (`TM-09`).
 * - **Una hipótesis puede predecir.** Un campo numérico del catálogo del
 *   sujeto, una condición y una fecha. Vencida, **el código** la compara con lo
 *   guardado (`prediction-resolution-1.0.0`): el asistente no se califica solo.
 */
export const ASSISTANT_NOTEBOOK_VERSION = "assistant-notebook-1.0.0";
export const PREDICTION_RESOLUTION_VERSION = "prediction-resolution-1.0.0";

export const NOTE_KINDS = [
  "observation",
  "hypothesis",
  "decision",
  "open_question",
] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

export const NOTE_AUTHORS = ["owner", "assistant"] as const;
export type NoteAuthor = (typeof NOTE_AUTHORS)[number];

export const PREDICTION_OPERATORS = ["above", "below"] as const;
export type PredictionOperator = (typeof PREDICTION_OPERATORS)[number];

export const NOTE_TEXT_LIMIT = 2_000;
export const NOTE_EVIDENCE_LIMIT = 10;

/** Una referencia del catálogo o un tema libre en minúsculas. */
const SUBJECT =
  /^(?:company:[A-Z][A-Z0-9.-]{0,15}|property:[a-z0-9-]{2,30}\.[A-Za-z0-9_-]{1,80}|trade:[0-9]{1,32}-[0-9]{1,32}(?:-b)?|topic:[a-z0-9][a-z0-9-]{0,59})$/u;
const DECIMAL = /^-?\d{1,15}(?:\.\d{1,10})?$/u;
// Controles salvo el salto de línea y el tab: el texto se muestra tal cual.
const CONTROL = /[\u0000-\u0008\u000B-\u001F\u007F‪-‮⁦-⁩]/u;

export const noteSubjectSchema = z
  .string()
  .trim()
  .regex(SUBJECT)
  .describe(
    "Sobre qué: company:<TICKER>, property:<portal>.<código>, trade:<ref> o topic:<tema-en-minúsculas>.",
  );

const plainText = (limit: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(limit)
    .refine(
      (text) => !CONTROL.test(text),
      "Texto plano, sin caracteres de control.",
    );

export const noteEvidenceSchema = z.strictObject({
  ref: noteSubjectSchema,
  field: z
    .string()
    .regex(/^[a-zA-Z][a-zA-Z0-9]{0,40}$/u)
    .optional(),
  value: plainText(80),
  asOf: z.iso.date(),
});
export type NoteEvidence = z.output<typeof noteEvidenceSchema>;

export const notePredictionSchema = z.strictObject({
  /** `<dataset>.<campo>`, del dataset del sujeto. */
  field: z.string().regex(/^[a-z_]{1,30}\.[a-zA-Z][a-zA-Z0-9]{0,40}$/u),
  operator: z.enum(PREDICTION_OPERATORS),
  value: z.string().regex(DECIMAL),
  dueOn: z.iso.date(),
});
export type NotePrediction = z.output<typeof notePredictionSchema>;

/** Lo que se guarda de una nota, antes de su número. */
export const noteDraftSchema = z
  .strictObject({
    kind: z.enum(NOTE_KINDS),
    subject: noteSubjectSchema,
    text: plainText(NOTE_TEXT_LIMIT),
    evidence: z.array(noteEvidenceSchema).max(NOTE_EVIDENCE_LIMIT),
    author: z.enum(NOTE_AUTHORS),
    prediction: notePredictionSchema.nullable(),
  })
  .refine(
    (note) => note.prediction === null || note.kind === "hypothesis",
    "Sólo una hipótesis predice.",
  );
export type NoteDraft = z.output<typeof noteDraftSchema>;

export type Note = NoteDraft & {
  /** El número de la nota en el cuaderno: 1, 2, 3… */
  readonly number: number;
  readonly writtenAt: string;
  readonly archived: boolean;
};

export function noteRef(number: number): string {
  return `note:${number}`;
}

/** El dataset del catálogo que tiene una fila por sujeto de ese tipo. */
export function datasetOfSubject(subject: string): string | null {
  if (subject.startsWith("company:")) return "companies";
  if (subject.startsWith("property:")) return "properties";
  return null;
}

export type PredictionResolution =
  | { readonly status: "pending"; readonly dueOn: string }
  | {
      readonly status: "confirmed" | "refuted";
      readonly observed: number;
      readonly evaluatedOn: string;
    }
  | {
      readonly status: "undecidable";
      readonly reason: "subject_not_stored" | "value_missing";
      readonly evaluatedOn: string;
    };

/**
 * Una predicción vencida contra lo guardado hoy: el día de vencimiento todavía
 * no la resuelve. `above` y `below` son estrictos; un valor que falta o un
 * sujeto que ya no está la dejan `undecidable`, nunca refutada.
 */
export function resolvePrediction(
  prediction: NotePrediction,
  observed: number | null | undefined,
  today: string,
): PredictionResolution {
  if (today <= prediction.dueOn)
    return { status: "pending", dueOn: prediction.dueOn };
  if (observed === undefined)
    return {
      status: "undecidable",
      reason: "subject_not_stored",
      evaluatedOn: today,
    };
  if (observed === null || !Number.isFinite(observed))
    return {
      status: "undecidable",
      reason: "value_missing",
      evaluatedOn: today,
    };
  const target = Number(prediction.value);
  const holds =
    prediction.operator === "above" ? observed > target : observed < target;
  return {
    status: holds ? "confirmed" : "refuted",
    observed,
    evaluatedOn: today,
  };
}
