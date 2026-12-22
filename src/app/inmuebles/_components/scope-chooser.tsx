"use client";

import { RotateCcw } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { RemodelScope } from "@/modules/real-estate/domain/deal-parameters";

import { EntryStatus, useEntry } from "./portfolio-controls";

/**
 * Las tres obras con lo que da cada una, como botones excluyentes (`F15-19`):
 * tocar una la fija para la casa y rehace las cuentas; «Automática» vuelve a la
 * del aviso o la visita. El contenido de cada botón llega armado del servidor.
 */
export function ScopeButtons({
  listing,
  labelledBy,
  active,
  chosen,
  options,
}: {
  readonly listing: string;
  readonly labelledBy: string;
  readonly active: RemodelScope;
  /** Si la vigente la eligió el owner, a mano o en una visita. */
  readonly chosen: boolean;
  readonly options: readonly {
    readonly scope: RemodelScope;
    readonly content: ReactNode;
  }[];
}) {
  const { pending, result, send } = useEntry();
  return (
    <>
      <div
        role="group"
        aria-labelledby={labelledBy}
        className="grid grid-cols-1 gap-1 rounded-lg bg-muted p-1 min-[26rem]:grid-cols-3"
      >
        {options.map(({ scope, content }) => (
          <button
            key={scope}
            type="button"
            aria-pressed={scope === active}
            disabled={pending}
            onClick={() => {
              if (scope !== active || !chosen)
                send({ kind: "scope", listing, chosenScope: scope });
            }}
            className={cn(
              "flex min-h-11 min-w-0 items-center justify-between gap-x-2 rounded-md border border-transparent px-2.5 py-1.5 text-left text-sm transition-[color,background-color,box-shadow] outline-none min-[26rem]:flex-col min-[26rem]:items-start hover:bg-background/60 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-progress motion-reduce:transition-none",
              scope === active &&
                "bg-background shadow-sm hover:bg-background dark:border-input dark:bg-input/30",
            )}
          >
            {content}
          </button>
        ))}
      </div>
      {chosen || (result !== null && result !== "recorded") ? (
        <div className="flex items-center gap-2">
          {chosen ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={pending}
              onClick={() =>
                send({ kind: "scope", listing, chosenScope: null })
              }
            >
              <RotateCcw aria-hidden="true" />
              Volver a la automática
            </Button>
          ) : null}
          <EntryStatus result={result} />
        </div>
      ) : null}
    </>
  );
}
