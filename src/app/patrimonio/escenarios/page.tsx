import { randomUUID } from "node:crypto";

import type { Metadata, Route } from "next";
import Link from "next/link";

import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
import { formatDateTime } from "@/app/_components/trading-format";
import {
  servesRealData,
  servesWealthAccounts,
} from "@/modules/configuration/domain/config-health";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { safeErrorSummary } from "@/server/trading/safe-error";
import { loadScenarios, type ScenariosView } from "@/server/wealth/scenarios";

import { DatabaseNotice, Notice, WealthNav } from "../_components/wealth-frame";
import { ScenarioBoard } from "./_components/scenario-board";

export const metadata: Metadata = {
  title: "Escenarios | Torii Financiero",
  description:
    "Qué le pasa a la cartera si cambian las tasas, el dólar o un emisor no paga.",
};

/** Ver [ADR 0005](../../../../docs/architecture/adr/0005-request-time-runtime-boundary.md). */
export const instant = false;

const SETTINGS = "/configuracion/patrimonio" as Route;
const linkClass =
  "w-fit rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";

function bodyOf(view: ScenariosView): React.ReactNode {
  if (!view.hasHolders) {
    return (
      <Notice title="Todavía no hay titulares">
        <Link href={SETTINGS} className={linkClass}>
          Agregar un titular
        </Link>
      </Notice>
    );
  }
  if (view.book === null) {
    return (
      <Notice title="Todavía no hay un total">
        <p>Falta leer las cuentas o el dólar MEP.</p>
        <Link href="/patrimonio" className={linkClass}>
          Abrir la cartera
        </Link>
      </Notice>
    );
  }
  return <ScenarioBoard book={view.book} />;
}

/**
 * Qué pasa si (`F16-11`, ADR 0093): la cartera guardada con otros supuestos. El
 * cálculo corre en el navegador; no pide nada a IOL ni guarda nada.
 */
export default async function WealthScenariosPage() {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) {
    return <RuntimeLockedNotice health={health} surface="Los escenarios" />;
  }

  let view: ScenariosView | null = null;
  let body: React.ReactNode;
  if (!servesWealthAccounts(health)) {
    body = (
      <Notice title="Falta configuración">
        <Link href={SETTINGS} className={linkClass}>
          Ver qué falta
        </Link>
      </Notice>
    );
  } else {
    const reference = randomUUID();
    try {
      view = await loadScenarios(new Date().toISOString());
    } catch (error) {
      console.error(
        "wealth scenarios read failed",
        reference,
        safeErrorSummary(error),
      );
    }
    body =
      view === null ? <DatabaseNotice reference={reference} /> : bodyOf(view);
  }

  return (
    <PageContainer>
      <PageHeader
        id="wealth-scenarios-title"
        title="Escenarios"
        nav={<WealthNav current="scenarios" />}
      >
        {view?.capturedAt ? (
          <p className="text-sm text-muted-foreground">
            Cuentas de IOL leídas {formatDateTime(view.capturedAt)}
            {view.missing.length === 0
              ? null
              : `. Falta la cuenta de ${view.missing.join(" y ")}`}
          </p>
        ) : null}
      </PageHeader>
      {body}
    </PageContainer>
  );
}
