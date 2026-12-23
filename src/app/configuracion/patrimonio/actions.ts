"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { servesWealthAccounts } from "@/modules/configuration/domain/config-health";
import {
  connectIolHolder,
  disconnectIolHolder,
  revokeHolderAssistant,
  type IolLoginOutcome,
} from "@/modules/wealth/application/iol-connection-service";
import { iolCredentialsSchema } from "@/modules/wealth/domain/iol-auth";
import {
  holderFieldsSchema,
  holderIdSchema,
} from "@/modules/wealth/domain/wealth-holder";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { getWealthHolderStore } from "@/server/persistence/trading/get-wealth-holder-store";
import { safeErrorSummary } from "@/server/trading/safe-error";
import { getIolConnectionDependencies } from "@/server/wealth/iol-connection";

/**
 * Titulares del patrimonio (`F16-02`, ADR 0093). Cada acción se trata como un
 * endpoint público (`TM-03`): el modo se resuelve en el pedido, la entrada es un
 * esquema cerrado y vuelve un código. Un log lleva una referencia y el tipo del
 * error, nunca la entrada: una de ellas trae una contraseña (`TM-02`).
 */
const PAGE = "/configuracion/patrimonio";

export type WealthActionFailure =
  | { readonly state: "invalid" | "unavailable" }
  | { readonly state: "error"; readonly reference: string };

async function guarded<Schema extends z.ZodType, Result>(
  label: string,
  schema: Schema,
  input: unknown,
  run: (request: z.infer<Schema>) => Promise<Result>,
): Promise<Result | WealthActionFailure> {
  const health = await getRequestConfigHealth();
  if (!servesWealthAccounts(health)) return { state: "unavailable" };
  const request = schema.safeParse(input);
  if (!request.success) return { state: "invalid" };
  try {
    const result = await run(request.data);
    revalidatePath(PAGE);
    return result;
  } catch (error) {
    const reference = randomUUID();
    console.error(`${label} failed`, reference, safeErrorSummary(error));
    return { state: "error", reference };
  }
}

const saveHolderSchema = holderFieldsSchema.extend({
  /** `null` crea un titular nuevo. */
  holderId: holderIdSchema.nullable(),
});

export type SaveHolderResult =
  | { readonly state: "saved" }
  | { readonly state: "duplicate_name" | "limit" | "not_found" }
  | WealthActionFailure;

export async function saveHolder(input: unknown): Promise<SaveHolderResult> {
  return guarded(
    "wealth holder save",
    saveHolderSchema,
    input,
    async ({ holderId, ...fields }) => {
      const store = getWealthHolderStore();
      const now = new Date().toISOString();
      const state =
        holderId === null
          ? await store.createHolder({
              ...fields,
              holderId: randomUUID(),
              now,
            })
          : await store.updateHolder({ ...fields, holderId, now });
      return state === "saved" ? { state } : { state };
    },
  );
}

const connectHolderSchema = iolCredentialsSchema.extend({
  holderId: holderIdSchema,
  assistantAllowed: z.boolean(),
});

export type ConnectHolderResult = IolLoginOutcome | WealthActionFailure;

/** Cambia el usuario y la contraseña por tokens; ninguno de los dos se guarda. */
export async function connectHolder(
  input: unknown,
): Promise<ConnectHolderResult> {
  return guarded("iol login", connectHolderSchema, input, (request) =>
    connectIolHolder(getIolConnectionDependencies(), request),
  );
}

const holderOnlySchema = z.object({ holderId: holderIdSchema }).strict();

export type HolderActionResult =
  | { readonly state: "done" }
  | { readonly state: "not_found" }
  | WealthActionFailure;

const doneOr = (done: boolean): HolderActionResult =>
  done ? { state: "done" } : { state: "not_found" };

export async function disconnectHolder(
  input: unknown,
): Promise<HolderActionResult> {
  return guarded(
    "iol disconnect",
    holderOnlySchema,
    input,
    async ({ holderId }) =>
      doneOr(
        await disconnectIolHolder(getIolConnectionDependencies(), holderId),
      ),
  );
}

/** Sólo apaga: prenderlo es parte de conectar, con la contraseña del titular. */
export async function revokeAssistant(
  input: unknown,
): Promise<HolderActionResult> {
  return guarded(
    "wealth assistant revoke",
    holderOnlySchema,
    input,
    async ({ holderId }) =>
      doneOr(
        await revokeHolderAssistant(getIolConnectionDependencies(), holderId),
      ),
  );
}

export async function deleteHolder(
  input: unknown,
): Promise<HolderActionResult> {
  return guarded(
    "wealth holder delete",
    holderOnlySchema,
    input,
    async ({ holderId }) =>
      doneOr(
        await getWealthHolderStore().deleteHolder(holderId, {
          deletionId: randomUUID(),
          now: new Date().toISOString(),
        }),
      ),
  );
}
