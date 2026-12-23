"use client";

import { CircleAlert, CircleCheck, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";

import { InfoTip } from "@/app/_components/info-tip";
import { Button } from "@/components/ui/button";

import { syncWealth, type SyncWealthResult } from "../actions";
import { failureText } from "./wealth-labels";

const BUSY_RETRY_MS = 3_000;
/** Cuatro titulares con todo por traer entran de sobra; esto corta un bucle. */
const MAX_STEPS = 80;

export type SyncFailure = {
  readonly holder: string;
  readonly part: string;
  readonly code: string | null;
};

/**
 * Trae de IOL lo que falta, de a una parte, y relee la página después de cada
 * una (`F16-03`). Una falla queda escrita con su motivo; no se repite sola.
 */
export function WealthSync({
  failures,
}: {
  readonly failures: readonly SyncFailure[];
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<"running" | "done" | "error">("running");
  const [, startTransition] = useTransition();
  const generation = useRef(0);
  const serverTime = useRef<string | null>(null);

  const drain = useCallback(
    async (
      retryBefore: string | null,
      current: () => boolean,
    ): Promise<"done" | "error"> => {
      for (let step = 0; step < MAX_STEPS && current(); step += 1) {
        let result: SyncWealthResult;
        try {
          result = await syncWealth({ retryBefore });
        } catch {
          return "error";
        }
        if (!("at" in result)) return "error";
        serverTime.current = result.at;
        if (result.state === "fresh" || !current()) break;
        if (result.state === "busy") {
          await new Promise((resolve) => setTimeout(resolve, BUSY_RETRY_MS));
        }
        if (current()) startTransition(() => router.refresh());
      }
      return "done";
    },
    [router],
  );

  const run = useCallback(
    (retryBefore: string | null) => {
      const mine = ++generation.current;
      const current = () => generation.current === mine;
      void drain(retryBefore, current).then((next) => {
        if (current()) setPhase(next);
      });
    },
    [drain],
  );

  useEffect(() => {
    run(null);
    return () => {
      generation.current += 1;
    };
  }, [run]);

  if (phase === "running") {
    return (
      <span
        role="status"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground"
      >
        <RefreshCw
          className="size-4 motion-safe:animate-spin"
          aria-hidden="true"
        />
        Leyendo IOL
      </span>
    );
  }

  if (phase === "done" && failures.length === 0) {
    return (
      <span
        role="status"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground"
      >
        <CircleCheck className="size-4 text-positive" aria-hidden="true" />
        Al día
      </span>
    );
  }

  return (
    <span role="status" className="inline-flex items-center gap-1 text-sm">
      <CircleAlert className="size-4 text-warning" aria-hidden="true" />
      <span className="text-warning">
        {phase === "error" ? "Sin actualizar" : "Falta una parte"}
      </span>
      <InfoTip title="Qué no se pudo leer">
        {phase === "error" ? (
          <p>Torii no pudo empezar la lectura. Lo guardado sigue a la vista.</p>
        ) : (
          failures.map((failure) => (
            <p key={`${failure.holder}:${failure.part}`}>
              <strong>
                {failure.holder}, {failure.part}.
              </strong>{" "}
              {failureText(failure.code)}{" "}
              {failure.code === null ? null : (
                <code className="font-mono text-xs break-all">
                  {failure.code}
                </code>
              )}
            </p>
          ))
        )}
      </InfoTip>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="ml-1"
        onClick={() => {
          setPhase("running");
          run(serverTime.current);
        }}
      >
        Reintentar
      </Button>
    </span>
  );
}
