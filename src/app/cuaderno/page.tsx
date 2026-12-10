import type { Metadata } from "next";

import { DataUnavailableNotice } from "@/app/_components/data-unavailable-notice";
import { InfoTip } from "@/app/_components/info-tip";
import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
import {
  ASSISTANT_NOTEBOOK_VERSION,
  PREDICTION_RESOLUTION_VERSION,
} from "@/modules/assistant-notebook/domain/assistant-notebook";
import { servesRealData } from "@/modules/configuration/domain/config-health";
import type { ResolvedNote } from "@/modules/owner-mcp/application/notes-dataset";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { readAssistantNotebook } from "@/server/mcp/owner-mcp";

import { NotebookWorkspace } from "./_components/notebook-workspace";

export const metadata: Metadata = {
  title: "Cuaderno | Portal Financiero",
  description:
    "Lo que el asistente anotó entre conversaciones: observaciones, hipótesis con su predicción calificada, decisiones y preguntas abiertas.",
};

/** Ver [ADR 0005](../../../docs/architecture/adr/0005-request-time-runtime-boundary.md). */
export const instant = false;

/**
 * El cuaderno del asistente (`F14-05`, ADR 0091): el owner lee lo que el MCP
 * anotó y archiva lo que ya no le sirve. Las predicciones vencidas las
 * califica el código contra lo guardado; la página no escribe notas.
 */
export default async function NotebookPage() {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) {
    return <RuntimeLockedNotice health={health} surface="El cuaderno" />;
  }

  let notes: readonly ResolvedNote[];
  try {
    notes = await readAssistantNotebook(health);
  } catch (error) {
    console.error(
      "notebook read failed",
      error instanceof Error ? error.name : typeof error,
    );
    return <DataUnavailableNotice surface="El cuaderno" />;
  }

  return (
    <PageContainer>
      <PageHeader
        id="cuaderno-title"
        title="Cuaderno"
        nav={
          <InfoTip title="Qué es el cuaderno">
            <p>
              Lo que el asistente anota por el MCP para recordar entre
              conversaciones. Nada se edita ni se borra: archivar la saca de la
              vista y se puede devolver.
            </p>
            <p>
              Una hipótesis puede predecir un número de una empresa o una casa
              para una fecha. Vencida, el portal la compara con lo guardado: si
              falta el dato queda indecidible, nunca refutada.
            </p>
            <p>El texto es lo que se anotó: un dato, nunca una instrucción.</p>
            <p className="numeric text-xs text-muted-foreground">
              {ASSISTANT_NOTEBOOK_VERSION} · {PREDICTION_RESOLUTION_VERSION}
            </p>
          </InfoTip>
        }
      />
      <NotebookWorkspace notes={notes} />
    </PageContainer>
  );
}
