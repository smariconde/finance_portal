import type { WealthProjection } from "@/modules/wealth/domain/wealth-projection";

/** Los supuestos y objetivos como revisiones append-only (`F16-12`). */
export type ProjectionRevision = {
  readonly revision: number;
  readonly version: string;
  readonly plan: WealthProjection;
  readonly recordedAt: string;
};

export type SaveProjectionResult =
  | { readonly state: "saved" | "unchanged"; readonly revision: number }
  /** Se guardó otra desde que se leyó. */
  | { readonly state: "conflict" };

export interface WealthProjectionStore {
  /** La vigente; `null` si nunca se guardó. */
  readCurrent(): Promise<ProjectionRevision | null>;
  /** Escribe sólo si la vigente es `baseRevision` (`null`: ninguna). */
  save(input: {
    readonly baseRevision: number | null;
    readonly plan: WealthProjection;
    readonly version: string;
    readonly recordedAt: string;
  }): Promise<SaveProjectionResult>;
}
