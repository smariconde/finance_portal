import { DatabaseZap } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { Fold } from "@/app/_components/fold";
import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
import { formatDateTime } from "@/app/_components/trading-format";
import { Skeleton } from "@/components/ui/skeleton";
import { servesRealData } from "@/modules/configuration/domain/config-health";
import type { DealSettingsRevision } from "@/modules/real-estate/application/deal-settings-store";
import { iccInUsd } from "@/modules/real-estate/application/listing-deals";
import {
  dealParameters,
  NO_SETTINGS,
} from "@/modules/real-estate/domain/deal-settings";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { getDealSettingsStore } from "@/server/persistence/get-deal-settings-store";
import { readUsdArsRates } from "@/server/real-estate/usd-ars-rates";

import { SettingsNav } from "../_components/settings-nav";
import { DealSettingsForm } from "./_components/deal-settings-form";
import { settingChanges } from "./_components/setting-fields";

export const metadata: Metadata = {
  title: "Inmuebles | Configuración | Portal Financiero",
  description:
    "Los números con que se calculan los negocios y el alquiler de un inmueble.",
};

/** Ver [ADR 0005](../../../../docs/architecture/adr/0005-request-time-runtime-boundary.md). */
export const instant = false;

/** Cambios del historial. */
const HISTORY = 20;

/**
 * Con qué números se calculan los inmuebles (`F13-32`): lo que se le pide a un
 * negocio, por un lado, y a un alquiler, por el otro, y las cuentas de cada
 * uno. Abrir sólo lee lo guardado.
 */
export default async function RealEstateSettingsPage() {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) {
    return (
      <RuntimeLockedNotice health={health} surface="Los números de inmuebles" />
    );
  }
  return (
    <PageContainer>
      <PageHeader
        id="real-estate-settings-title"
        title="Configuración"
        nav={<SettingsNav current="real-estate" />}
      />
      <Suspense
        fallback={
          <div
            role="status"
            aria-label="Cargando los números"
            className="grid gap-4 lg:grid-cols-3"
          >
            {["a", "b", "c"].map((key) => (
              <Skeleton key={key} className="h-56 rounded-xl" />
            ))}
          </div>
        }
      >
        <Settings />
      </Suspense>
    </PageContainer>
  );
}

async function Settings() {
  let revisions: readonly DealSettingsRevision[];
  let icc;
  try {
    const [stored, rates] = await Promise.all([
      // Una más: contra ella se lee qué cambió la última que se muestra.
      getDealSettingsStore().list(HISTORY + 1),
      readUsdArsRates(new Date().toISOString()),
    ]);
    revisions = stored;
    icc = iccInUsd(rates, dealParameters(stored[0]?.settings ?? NO_SETTINGS));
  } catch (error) {
    // Sólo el tipo: el mensaje puede traer host, puerto o SQL (`TM-02`).
    console.error(
      "deal settings read failed",
      error instanceof Error ? error.name : typeof error,
    );
    return (
      <p
        role="status"
        className="flex items-center gap-2 text-sm text-muted-foreground"
      >
        <DatabaseZap aria-hidden="true" className="size-4 shrink-0" />
        Números no disponibles: la base personal no respondió.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <DealSettingsForm
        settings={revisions[0]?.settings ?? NO_SETTINGS}
        revision={revisions[0]?.revision ?? 0}
        arsPerUsd={icc?.arsPerUsd ?? null}
      />
      {revisions.length === 0 ? null : (
        <Fold summary="Historial">
          <ol className="flex flex-col gap-2 text-sm">
            {revisions.slice(0, HISTORY).map((revision, index) => (
              <li
                key={revision.revision}
                className="grid gap-x-4 gap-y-0.5 sm:grid-cols-[9rem_1fr]"
              >
                <time
                  dateTime={revision.recordedAt}
                  className="numeric text-muted-foreground"
                >
                  {formatDateTime(revision.recordedAt)}
                </time>
                <ul className="numeric flex flex-wrap gap-x-4 gap-y-0.5">
                  {settingChanges(
                    revisions[index + 1]?.settings ?? NO_SETTINGS,
                    revision.settings,
                  ).map((change) => (
                    <li key={change.label}>
                      {change.label}{" "}
                      <span className="text-muted-foreground">
                        {change.from} →
                      </span>{" "}
                      {change.to}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </Fold>
      )}
    </div>
  );
}
