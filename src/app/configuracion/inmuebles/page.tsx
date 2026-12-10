import { Bot, DatabaseZap, UserRound } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { Fold } from "@/app/_components/fold";
import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
import { formatDateTime } from "@/app/_components/trading-format";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { servesRealData } from "@/modules/configuration/domain/config-health";
import type { DealSettingsRevision } from "@/modules/real-estate/application/deal-settings-store";
import type { ThesisRevision } from "@/modules/real-estate/application/thesis-store";
import {
  SETTINGS_BASIS_LABELS,
  type ChangeProvenance,
} from "@/modules/real-estate/domain/change-provenance";
import { iccInUsd } from "@/modules/real-estate/application/listing-deals";
import {
  dealParameters,
  NO_SETTINGS,
} from "@/modules/real-estate/domain/deal-settings";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { getDealSettingsStore } from "@/server/persistence/get-deal-settings-store";
import { getThesisStore } from "@/server/persistence/get-thesis-store";
import { readUsdArsRates } from "@/server/real-estate/usd-ars-rates";

import { SettingsNav } from "../_components/settings-nav";
import { DealSettingsForm } from "./_components/deal-settings-form";
import {
  settingChanges,
  thesisChanges,
  type SettingChange,
} from "./_components/setting-fields";
import { UndoButton, type UndoTarget } from "./_components/undo-button";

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

/** Una revisión del historial: cuándo, qué cambió, quién y por qué. */
type HistoryEntry = {
  readonly key: string;
  readonly recordedAt: string;
  readonly title: string | null;
  readonly changes: readonly SettingChange[];
  readonly provenance: ChangeProvenance;
  /** Sólo la última de cada cosa se deshace. */
  readonly undo: UndoTarget | null;
};

async function thesisHistory(): Promise<readonly HistoryEntry[]> {
  const store = getThesisStore();
  const revisions = await store.listRevisions(HISTORY);
  const seen = new Set<string>();
  return Promise.all(
    revisions.map(async (revision: ThesisRevision) => {
      const latest = !seen.has(revision.thesisId);
      seen.add(revision.thesisId);
      const previous =
        revision.revision === 1
          ? null
          : (revisions.find(
              (other) =>
                other.thesisId === revision.thesisId &&
                other.revision === revision.revision - 1,
            ) ??
            (await store.readRevision(
              revision.thesisId,
              revision.revision - 1,
            )));
      return {
        key: `${revision.thesisId}:${revision.revision}`,
        recordedAt: revision.recordedAt,
        title:
          revision.revision === 1 ? `${revision.name} · nueva` : revision.name,
        changes: thesisChanges(previous, revision),
        provenance: revision.provenance,
        undo: latest
          ? {
              kind: "thesis",
              thesisId: revision.thesisId,
              revision: revision.revision,
              name: revision.name,
            }
          : null,
      } satisfies HistoryEntry;
    }),
  );
}

async function Settings() {
  let revisions: readonly DealSettingsRevision[];
  let theses: readonly HistoryEntry[];
  let icc;
  try {
    const [stored, rates, thesisEntries] = await Promise.all([
      // Una más: contra ella se lee qué cambió la última que se muestra.
      getDealSettingsStore().list(HISTORY + 1),
      readUsdArsRates(new Date().toISOString()),
      thesisHistory(),
    ]);
    revisions = stored;
    theses = thesisEntries;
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
        <Fold summary="Historial de los números">
          <History
            entries={revisions.slice(0, HISTORY).map((revision, index) => ({
              key: String(revision.revision),
              recordedAt: revision.recordedAt,
              title: null,
              changes: settingChanges(
                revisions[index + 1]?.settings ?? NO_SETTINGS,
                revision.settings,
              ),
              provenance: revision.provenance,
              undo:
                index === 0
                  ? { kind: "settings", revision: revision.revision }
                  : null,
            }))}
          />
        </Fold>
      )}
      {theses.length === 0 ? null : (
        <Fold summary="Historial de las tesis">
          <History entries={theses} />
        </Fold>
      )}
    </div>
  );
}

function Author({ provenance }: { readonly provenance: ChangeProvenance }) {
  const assistant = provenance.author === "assistant";
  const Icon = assistant ? Bot : UserRound;
  return (
    <Badge variant="outline" className="gap-1">
      <Icon aria-hidden="true" />
      {assistant ? "Asistente" : "Owner"}
    </Badge>
  );
}

/** Cada cambio con quién lo hizo y por qué (`change-provenance-1.0.0`). */
function History({ entries }: { readonly entries: readonly HistoryEntry[] }) {
  return (
    <ol className="flex flex-col divide-y text-sm">
      {entries.map((entry) => {
        const { provenance } = entry;
        return (
          <li
            key={entry.key}
            className="grid gap-x-4 gap-y-1 py-2 sm:grid-cols-[9rem_1fr_auto]"
          >
            <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-start">
              <time
                dateTime={entry.recordedAt}
                className="numeric text-muted-foreground"
              >
                {formatDateTime(entry.recordedAt)}
              </time>
              <Author provenance={provenance} />
            </div>
            <div className="flex min-w-0 flex-col gap-1">
              {entry.title === null ? null : (
                <span className="font-medium">{entry.title}</span>
              )}
              <ul className="numeric flex flex-wrap gap-x-4 gap-y-0.5">
                {entry.changes.map((change) => (
                  <li key={change.label}>
                    {change.label}{" "}
                    <span className="text-muted-foreground">
                      {change.from} →
                    </span>{" "}
                    {change.to}
                  </li>
                ))}
              </ul>
              {provenance.undoesRevision === null ? null : (
                <span className="text-muted-foreground">
                  Deshace la revisión {provenance.undoesRevision}
                </span>
              )}
              {provenance.reason === null ? null : (
                <p className="break-words">{provenance.reason}</p>
              )}
              {provenance.basis === null ? null : (
                <p className="break-words text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {SETTINGS_BASIS_LABELS[provenance.basis.kind]}
                  </span>{" "}
                  · {provenance.basis.detail}
                </p>
              )}
            </div>
            <div className="sm:justify-self-end">
              {entry.undo === null ? null : <UndoButton target={entry.undo} />}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
