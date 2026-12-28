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
import {
  loadProjection,
  type ProjectionView,
} from "@/server/wealth/projection";

import { DatabaseNotice, Notice, WealthNav } from "../_components/wealth-frame";
import { ProjectionBoard } from "./_components/projection-board";

export const metadata: Metadata = {
  title: "Proyección | Torii Financiero",
  description:
    "A dónde llega la cartera con los aportes y supuestos que ustedes declaran.",
};

/** Ver [ADR 0005](../../../../docs/architecture/adr/0005-request-time-runtime-boundary.md). */
export const instant = false;

const SETTINGS = "/configuracion/patrimonio" as Route;
const linkClass =
  "w-fit rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";

function bodyOf(view: ProjectionView): React.ReactNode {
  if (!view.hasHolders) {
    return (
      <Notice title="Todavía no hay titulares">
        <Link href={SETTINGS} className={linkClass}>
          Agregar un titular
        </Link>
      </Notice>
    );
  }
  if (view.start === null) {
    return (
      <Notice title="Todavía no hay un total">
        <p>Falta leer las cuentas o el dólar MEP.</p>
        <Link href="/patrimonio" className={linkClass}>
          Abrir la cartera
        </Link>
      </Notice>
    );
  }
  return (
    <ProjectionBoard
      key={view.saved?.revision ?? 0}
      start={view.start}
      saved={view.saved}
      references={view.references}
    />
  );
}

/**
 * A dónde llegamos (`F16-12`, ADR 0093): lo guardado más un aporte por mes, con los
 * rendimientos que declaran los titulares. El cálculo corre en el navegador.
 */
export default async function WealthProjectionPage() {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) {
    return <RuntimeLockedNotice health={health} surface="La proyección" />;
  }

  let view: ProjectionView | null = null;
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
      view = await loadProjection(new Date().toISOString());
    } catch (error) {
      console.error(
        "wealth projection read failed",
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
        id="wealth-projection-title"
        title="Proyección"
        nav={<WealthNav current="projection" />}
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
