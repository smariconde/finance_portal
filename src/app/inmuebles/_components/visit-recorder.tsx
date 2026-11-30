"use client";

import { useEffect } from "react";

import { recordRealEstateVisit } from "../actions";

/**
 * Anota la vista una vez mostrada la página (ADR 0079): el render sólo lee la
 * visita anterior. Vuelve a anotar con cada lectura nueva —después de que la
 * ubicación trae datos—, así lo ya visto en esta sesión no es nuevo la próxima.
 */
export function VisitRecorder({ readAt }: { readonly readAt: string }) {
  useEffect(() => {
    void recordRealEstateVisit().catch(() => undefined);
  }, [readAt]);
  return null;
}
