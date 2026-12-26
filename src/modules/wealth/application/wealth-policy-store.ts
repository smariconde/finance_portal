import type { WealthPolicy } from "@/modules/wealth/domain/wealth-policy";

/** La política como revisiones append-only, cada una con su motivo (`F16-05`). */
export type PolicyRevision = {
  readonly revision: number;
  readonly version: string;
  readonly policy: WealthPolicy;
  readonly reason: string;
  /** La revisión que ésta deshace. */
  readonly undoes: number | null;
  readonly recordedAt: string;
};

export type SavePolicyResult =
  | { readonly state: "saved" | "unchanged"; readonly revision: number }
  /** Se guardó otra desde que se leyó. */
  | { readonly state: "conflict" };

export const POLICY_HISTORY = 20;

export interface WealthPolicyStore {
  /** Las últimas revisiones, la vigente primero; vacío si nunca se guardó. */
  listRevisions(): Promise<readonly PolicyRevision[]>;
  /** Escribe sólo si la vigente es `baseRevision` (`null`: ninguna). */
  save(input: {
    readonly baseRevision: number | null;
    readonly policy: WealthPolicy;
    readonly version: string;
    readonly reason: string;
    readonly recordedAt: string;
  }): Promise<SavePolicyResult>;
  /** Vuelve a la anterior con otra revisión. La primera no se deshace. */
  undo(input: {
    readonly revision: number;
    readonly version: string;
    readonly recordedAt: string;
  }): Promise<SavePolicyResult>;
}
