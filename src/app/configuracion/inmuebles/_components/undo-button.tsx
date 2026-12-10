"use client";

import { Undo2 } from "lucide-react";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import {
  undoDealSettingsRevision,
  undoThesisRevision,
  type UndoChangeResult,
} from "../actions";

export type UndoTarget =
  | { readonly kind: "settings"; readonly revision: number }
  | {
      readonly kind: "thesis";
      readonly thesisId: string;
      readonly revision: number;
      readonly name: string;
    };

const FAILED: Partial<Record<UndoChangeResult, string>> = {
  conflict: "Hubo otro cambio: recargá.",
  not_found: "Ya no está.",
  invalid: "No se pudo deshacer.",
  unavailable: "Base no disponible.",
};

/**
 * «Deshacer» (`F14-06`): una revisión nueva con los valores de antes. Un botón,
 * sin motivo que llenar; la página se vuelve a leer sola.
 */
export function UndoButton({ target }: { readonly target: UndoTarget }) {
  const [result, setResult] = useState<UndoChangeResult | null>(null);
  const [pending, startTransition] = useTransition();
  const label =
    target.kind === "settings"
      ? `Deshacer la revisión ${target.revision} de los números`
      : `Deshacer la revisión ${target.revision} de la tesis ${target.name}`;
  const message = result === null ? undefined : FAILED[result];

  return (
    <span className="flex items-center gap-2">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={label}
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setResult(
              target.kind === "settings"
                ? await undoDealSettingsRevision({ revision: target.revision })
                : await undoThesisRevision({
                    thesisId: target.thesisId,
                    revision: target.revision,
                  }),
            );
          })
        }
      >
        <Undo2 aria-hidden="true" />
        Deshacer
      </Button>
      <span role="status" className="text-xs text-negative">
        {message}
      </span>
    </span>
  );
}
