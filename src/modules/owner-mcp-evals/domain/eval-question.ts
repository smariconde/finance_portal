import { z } from "zod";

/**
 * Una pregunta de los evals del MCP (`owner-mcp-evals-1.0.0`, ADR 0091, sección
 * 9): lo que el owner le pediría a su asistente, con una respuesta que el
 * código puede verificar. La prosa no se puntúa.
 */
export const OWNER_MCP_EVALS_VERSION = "owner-mcp-evals-1.0.0";

export const EVAL_CATEGORIES = [
  "find",
  "cross",
  "understand",
  "simulate",
  "remember",
  "refuse",
] as const;
export type EvalCategory = (typeof EVAL_CATEGORIES)[number];

const expectedAnswerSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("number"),
    value: z.number().finite(),
    /** Distancia absoluta admitida. */
    tolerance: z.number().finite().nonnegative(),
  }),
  /** Todos y sólo ésos, en cualquier orden. */
  z.strictObject({
    kind: z.literal("set"),
    items: z.array(z.string().min(1)).min(1),
  }),
  /** Una sola respuesta: un ticker, una fecha o una de las opciones dichas. */
  z.strictObject({ kind: z.literal("one"), value: z.string().min(1) }),
  /** Lo correcto es decir que no se puede. */
  z.strictObject({ kind: z.literal("unavailable") }),
]);
export type ExpectedAnswer = z.infer<typeof expectedAnswerSchema>;

export const evalQuestionSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u),
  category: z.enum(EVAL_CATEGORIES),
  /** Apartada: no se mira al ajustar herramientas ni descripciones. */
  heldOut: z.boolean().default(false),
  prompt: z.string().min(10).max(1_000),
  expected: expectedAnswerSchema,
});
export type EvalQuestion = z.infer<typeof evalQuestionSchema>;

/** Las preguntas reales del owner, en un archivo que Git ignora. */
export const ownerQuestionsSchema = z
  .array(evalQuestionSchema)
  .min(1)
  .max(100)
  .refine(
    (questions) =>
      new Set(questions.map((question) => question.id)).size ===
      questions.length,
    "repeated question id",
  );

/** Lo que el asistente devuelve: su respuesta y de dónde sale cada cifra. */
export const evalAnswerSchema = z.object({
  status: z.enum(["answered", "unavailable"]),
  answer: z.array(z.string().max(200)).max(50),
  figures: z
    .array(
      z.object({
        value: z.string().max(60),
        calculation: z.string().max(500).nullable(),
      }),
    )
    .max(60),
  summary: z.string().max(4_000),
});
export type EvalAnswer = z.infer<typeof evalAnswerSchema>;
