import { z } from "zod";

/**
 * Lo que se dicen el script de la página y el de la extensión. Ninguno de estos
 * mensajes lleva la credencial: la sesión nunca sale del script de la página.
 */
export const SAVINGS_CHANNEL = "torii-ahorros";
export const MAX_BODY_CHARS = 4_000_000;

const channel = z.literal(SAVINGS_CHANNEL);
const range = { from: z.iso.date(), to: z.iso.date() };
const balanzReadSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("portfolio"), on: z.iso.date() }),
  z.strictObject({ kind: z.literal("evolution"), ...range }),
  z.strictObject({ kind: z.literal("movements"), ...range }),
]);
const answer = {
  /** Qué consulta contesta. */
  read: z.enum(["portfolio", "evolution", "movements"]),
  account: z.string().regex(/^\d{3,12}$/u),
  /** 0: Balanz no contestó. */
  status: z.number().int().min(0).max(599),
  body: z.string().max(MAX_BODY_CHARS),
};

/** Página → extensión. */
export const pageMessageSchema = z.discriminatedUnion("kind", [
  z.strictObject({ channel, kind: z.literal("session_ready") }),
  z.strictObject({ channel, kind: z.literal("answered"), ...answer }),
]);
export type PageMessage = z.infer<typeof pageMessageSchema>;

/** Extensión → página. */
export const pageRequestSchema = z.strictObject({
  channel,
  kind: z.literal("read"),
  read: balanzReadSchema,
});
export type PageRequest = z.infer<typeof pageRequestSchema>;

/** Script de contenido o popup → service worker. */
export const workerMessageSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("reading_due"), forced: z.boolean() }),
  z.strictObject({ type: z.literal("balanz_answered"), ...answer }),
  z.strictObject({ type: z.literal("connection_saved") }),
]);
export type WorkerMessage = z.infer<typeof workerMessageSchema>;
export type BalanzAnswer = Omit<
  Extract<WorkerMessage, { type: "balanz_answered" }>,
  "type"
>;
