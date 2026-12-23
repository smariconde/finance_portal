import { z } from "zod";

import {
  failure,
  issuePath,
  readExactJson,
  type AccountParseResult,
} from "@/modules/account-security/domain/exact-response";

/**
 * El sobre `{ meta, data, error }` de la API de IOL (ADR 0093, `TM-05`). Cada
 * lectura exige los campos que usa, con su tipo; un campo de más se ignora y lo
 * que cambie el significado de un importe lo delata la conciliación. Una falla
 * dice el camino de claves, nunca un valor.
 */
export function parseIolData<T>(
  body: Uint8Array,
  schema: z.ZodType<T>,
): AccountParseResult<T> {
  const json = readExactJson(body);
  if (json === null || typeof json !== "object" || Array.isArray(json)) {
    return failure("not_json");
  }
  if (!("data" in json)) return failure("envelope_changed");
  const envelope = json as { data: unknown; error?: unknown };
  if (envelope.error !== undefined && envelope.error !== null) {
    return failure("error_envelope");
  }
  const parsed = schema.safeParse(envelope.data);
  return parsed.success
    ? { ok: true, value: parsed.data }
    : failure("schema_changed", issuePath(parsed.error, "data"));
}

/** IOL manda `2026-12-28` o `2026-12-28T00:00:00`: vale el día escrito. */
export const iolDateSchema = z.string().transform((value, context) => {
  const match =
    /^(\d{4}-\d{2}-\d{2})(?:T[\d:.]+(?:Z|[+-]\d{2}:\d{2})?)?$/u.exec(value);
  const date = match?.[1];
  if (
    date === undefined ||
    Number.isNaN(Date.parse(`${date}T00:00:00Z`)) ||
    new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date
  ) {
    context.addIssue({ code: "custom", message: "not a date" });
    return z.NEVER;
  }
  return date;
});

/** Texto de la fuente: recortado y sin controles. */
export const iolTextSchema = (max: number) =>
  z
    .string()
    .max(max * 4)
    .transform((value) =>
      value
        .normalize("NFC")
        .replace(/[\p{Cc}\p{Cf}]/gu, " ")
        .replace(/\s+/gu, " ")
        .trim()
        .slice(0, max),
    );
