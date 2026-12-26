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
import { loadPlanView, type PlanView } from "@/server/wealth/plan";

import { DatabaseNotice, Notice, WealthNav } from "../_components/wealth-frame";
import { ContributionCard } from "./_components/contribution-card";
import { BLOCK_TEXT } from "./_components/plan-labels";
import { PlanStatusCards } from "./_components/plan-status";
import { PolicyCard } from "./_components/policy-card";

export const metadata: Metadata = {
  title: "Plan de patrimonio | Torii Financiero",
  description: "El objetivo contra la realidad y a dónde va el próximo aporte.",
};

/** Ver [ADR 0005](../../../../docs/architecture/adr/0005-request-time-runtime-boundary.md). */
export const instant = false;

const SETTINGS = "/configuracion/patrimonio" as Route;
const linkClass =
  "w-fit rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";

function Plan({ view }: { readonly view: PlanView }) {
  const { status } = view;
  return (
    <>
      {status === null ? null : "blocked" in status ? (
        <Notice title="Todavía no se puede comparar">
          <p>
            {BLOCK_TEXT[status.blocked]}
            {view.missing.length === 0 ? null : ` ${view.missing.join(" y ")}.`}
          </p>
          <Link href="/patrimonio" className={linkClass}>
            Abrir la cartera
          </Link>
        </Notice>
      ) : (
        <>
          <ContributionCard currencies={view.currencies} />
          <PlanStatusCards status={status} />
        </>
      )}
      <PolicyCard revisions={view.revisions} />
    </>
  );
}

/**
 * El plan de los titulares (`F16-05`, ADR 0093 §6): lee lo guardado y reparte un
 * aporte. No pide nada a IOL ni envía órdenes.
 */
export default async function WealthPlanPage() {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) {
    return <RuntimeLockedNotice health={health} surface="El plan" />;
  }

  let view: PlanView | null = null;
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
      view = await loadPlanView(new Date().toISOString());
    } catch (error) {
      console.error(
        "wealth plan read failed",
        reference,
        safeErrorSummary(error),
      );
    }
    if (view === null) {
      body = <DatabaseNotice reference={reference} />;
    } else if (view.hasHolders) {
      body = <Plan view={view} />;
    } else {
      body = (
        <Notice title="Todavía no hay titulares">
          <Link href={SETTINGS} className={linkClass}>
            Agregar un titular
          </Link>
        </Notice>
      );
    }
  }

  return (
    <PageContainer>
      <PageHeader
        id="wealth-plan-title"
        title="Plan"
        nav={<WealthNav current="plan" />}
      >
        {view?.capturedAt ? (
          <p className="text-sm text-muted-foreground">
            Cuentas de IOL leídas {formatDateTime(view.capturedAt)}
          </p>
        ) : null}
      </PageHeader>
      {body}
    </PageContainer>
  );
}
