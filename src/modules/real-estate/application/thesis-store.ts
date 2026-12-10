import type { ChangeProvenance } from "../domain/change-provenance";
import type { Thesis, ThesisDefinition } from "../domain/real-estate-thesis";

/** Una revisión con quién la escribió y por qué (`F14-06`). */
export type ThesisRevision = Thesis & {
  readonly provenance: ChangeProvenance;
};

/**
 * Dónde viven las tesis del owner (`re_theses`, `F13-17`): revisiones
 * append-only por tesis. Una implementación lee la última revisión bajo un
 * lock y escribe la siguiente sólo si cambia algo.
 */
export type ThesisStore = {
  /** La última revisión de cada tesis, archivadas incluidas, por nombre. */
  readonly listLatest: () => Promise<readonly Thesis[]>;
  /** Las últimas revisiones de todas las tesis, de la más nueva a la más vieja. */
  readonly listRevisions: (limit: number) => Promise<readonly ThesisRevision[]>;
  /** Una revisión de una tesis, o `null` si no existe. */
  readonly readRevision: (
    thesisId: string,
    revision: number,
  ) => Promise<ThesisRevision | null>;
  /**
   * Una tesis nueva (`thesisId` `null`, el id lo da `newId`) o una revisión
   * de una existente. Con `baseRevision`, sólo si la última sigue siendo ésa
   * (`conflict` si no): así un cambio del asistente o un «Deshacer» no pisan
   * lo que se guardó en el medio.
   */
  readonly append: (
    thesisId: string | null,
    definition: ThesisDefinition,
    recordedAt: string,
    options?: {
      /** Sin ella, el owner desde su página. */
      readonly provenance?: ChangeProvenance;
      readonly baseRevision?: number;
    },
  ) => Promise<
    | {
        readonly result: "recorded" | "unchanged";
        readonly thesisId: string;
        /** La revisión que quedó vigente. */
        readonly revision: number;
      }
    | { readonly result: "unknown_thesis" | "conflict" }
  >;
};
