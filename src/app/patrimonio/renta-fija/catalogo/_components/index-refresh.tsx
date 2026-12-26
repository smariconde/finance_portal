"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { refreshArgentinaData } from "@/app/argentina/actions";

const POLL_MS = 10_000;
const MAX_POLLS = 18;

/**
 * Pide al BCRA los índices que faltan con el mismo paso que usa `/argentina`
 * (`F9-12`) y relee la página cuando llegan. Corre una vez por visita.
 */
export function IndexRefresh() {
  const router = useRouter();
  const [state, setState] = useState<"running" | "done">("running");
  useEffect(() => {
    let live = true;
    void (async () => {
      for (let poll = 0; poll < MAX_POLLS && live; poll += 1) {
        const result = await refreshArgentinaData({
          retryFailures: false,
        }).catch(() => null);
        if (!live) return;
        const bcra =
          result === null || result.state === "unavailable"
            ? undefined
            : result.freshness.find(
                (source) => source.sourceId === "bcra-monetarias-v4",
              );
        if (bcra?.state !== "pending") break;
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      }
      if (!live) return;
      setState("done");
      router.refresh();
    })();
    return () => {
      live = false;
    };
  }, [router]);
  return (
    <p role="status" className="text-sm text-muted-foreground">
      {state === "running"
        ? "Leyendo del BCRA los índices que faltan."
        : "Falta el CER, el dólar mayorista o la TAMAR: esas emisiones quedan sin rendimiento."}
    </p>
  );
}
