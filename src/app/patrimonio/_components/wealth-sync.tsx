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
 * Trae lo que falta, de a una parte, y relee la página después de cada
 * una (`F16-03`). Con las cuentas al día sigue con los emisores, que tardan
 * minutos y no cambian la cartera: lo dice aparte. Una falla queda escrita con su
 * motivo; no se repite sola.
 */
export function WealthSync({
  failures,
}: {
  readonly failures: readonly SyncFailure[];
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<"running" | "issuers" | "done" | "error">(
    "running",
  );
  const [, startTransition] = useTransition();
  const generation = useRef(0);
  const serverTime = useRef<string | null>(null);

  const drain = useCallback(
    async (
      input: { readonly retryBefore: string | null; readonly issuers: boolean },
      current: () => boolean,
    ): Promise<"done" | "error"> => {
      let changed = false;
      for (let step = 0; step < MAX_STEPS && current(); step += 1) {
        let result: SyncWealthResult;
        try {
          result = await syncWealth(input);
        } catch {
          return "error";
        }
        if (!("at" in result)) return "error";
        serverTime.current = result.at;
        if (result.state === "fresh" || !current()) break;
        if (result.state === "busy") {
          await new Promise((resolve) => setTimeout(resolve, BUSY_RETRY_MS));
        }
        changed = true;
        // Releer la página por cada emisor sería leer todo 25 veces.
        if (current() && !input.issuers) {
          startTransition(() => router.refresh());
        }
      }
      if (changed && current() && input.issuers) {
        startTransition(() => router.refresh());
      }
      return "done";
    },
    [router],
  );

  const run = useCallback(
    (retryBefore: string | null) => {
      const mine = ++generation.current;
      const current = () => generation.current === mine;
      void (async () => {
        const accounts = await drain({ retryBefore, issuers: false }, current);
        if (accounts === "done" && current()) {
          setPhase("issuers");
          // Si se corta, sigue en la próxima visita: las cuentas ya están.
          await drain({ retryBefore, issuers: true }, current);
          if (current()) setPhase("done");
        } else if (current()) setPhase(accounts);
      })();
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
        Actualizando
      </span>
    );
  }

  if (phase !== "error" && failures.length === 0) {
    return (
      <span
        role="status"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground"
      >
        <CircleCheck className="size-4 text-positive" aria-hidden="true" />
        Al día
        {phase === "issuers" ? (
          <InfoTip title="Leyendo emisores">
            <p>
              Tus cuentas ya están al día. Con la página abierta, Torii lee los
              balances y calificaciones de las empresas que emiten ON. La
              primera vez tarda unos diez minutos; después, una vez por semana.
            </p>
          </InfoTip>
        ) : null}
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
