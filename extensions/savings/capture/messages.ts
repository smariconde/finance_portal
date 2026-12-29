import { z } from "zod";

/**
 * Lo que se dicen el script de la página y el de la extensión. Ninguno de estos
 * mensajes lleva la credencial: la sesión nunca sale del script de la página.
 */
export const SAVINGS_CHANNEL = "torii-ahorros";
export const MAX_BODY_CHARS = 4_000_000;

const channel = z.literal(SAVINGS_CHANNEL);
/** Página → extensión. */
export const pageMessageSchema = z.discriminatedUnion("kind", [
  z.strictObject({ channel, kind: z.literal("session_ready") }),
  z.strictObject({
    channel,
    kind: z.literal("portfolio"),
    account: z.string().regex(/^\d{3,12}$/u),
    /** 0: Balanz no contestó. */
    status: z.number().int().min(0).max(599),
    body: z.string().max(MAX_BODY_CHARS),
  }),
]);
export type PageMessage = z.infer<typeof pageMessageSchema>;

/** Extensión → página. */
export const pageRequestSchema = z.strictObject({
  channel,
  kind: z.literal("read_portfolio"),
  on: z.iso.date(),
});
export type PageRequest = z.infer<typeof pageRequestSchema>;

/** Script de contenido o popup → service worker. */
export const workerMessageSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("reading_due"), forced: z.boolean() }),
  z.strictObject({
    type: z.literal("portfolio_read"),
    account: z.string(),
    status: z.number(),
    body: z.string(),
  }),
  z.strictObject({ type: z.literal("send_pending") }),
]);
export type WorkerMessage = z.infer<typeof workerMessageSchema>;

/** Lo que el service worker contesta a `reading_due`: el día a pedir, o nada. */
export type ReadingDue = { readonly on: string } | null;
