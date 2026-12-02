import type { Thesis, ThesisDefinition } from "../domain/real-estate-thesis";

/**
 * Dónde viven las tesis del owner (`re_theses`, `F13-17`): revisiones
 * append-only por tesis. Una implementación lee la última revisión bajo un
 * lock y escribe la siguiente sólo si cambia algo.
 */
export type ThesisStore = {
  /** La última revisión de cada tesis, archivadas incluidas, por nombre. */
  readonly listLatest: () => Promise<readonly Thesis[]>;
  /**
   * Una tesis nueva (`thesisId` `null`, el id lo da `newId`) o una revisión
   * de una existente.
   */
  readonly append: (
    thesisId: string | null,
    definition: ThesisDefinition,
    recordedAt: string,
  ) => Promise<
    | {
        readonly result: "recorded" | "unchanged";
        readonly thesisId: string;
      }
    | { readonly result: "unknown_thesis" }
  >;
};
