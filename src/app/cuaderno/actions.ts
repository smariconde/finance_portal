"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { servesRealData } from "@/modules/configuration/domain/config-health";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { getNotebookStore } from "@/server/persistence/get-notebook-store";

const archiveSchema = z
  .object({
    note: z.number().int().positive().max(2_147_483_647),
    archived: z.boolean(),
  })
  .strict();

export type ArchiveResult =
  "recorded" | "unchanged" | "not_found" | "unavailable";

/**
 * Archivar o devolver una nota del cuaderno (`F14-05`). Entrada cerrada: el
 * número y un booleano; el instante es del servidor. Es otra fila en
 * `assistant_note_archives`: la nota no se edita ni se borra, y no abre red.
 */
export async function setNoteArchived(input: unknown): Promise<ArchiveResult> {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) return "unavailable";

  const request = archiveSchema.safeParse(input);
  if (!request.success) return "unavailable";

  try {
    const result = await getNotebookStore().setArchived(
      request.data.note,
      request.data.archived,
      new Date().toISOString(),
    );
    if (result === "recorded") revalidatePath("/cuaderno");
    return result;
  } catch (error) {
    console.error(
      "notebook archive failed",
      error instanceof Error ? error.name : typeof error,
    );
    return "unavailable";
  }
}
