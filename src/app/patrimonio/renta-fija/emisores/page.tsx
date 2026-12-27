import { randomUUID } from "node:crypto";

import type { Metadata, Route } from "next";
import Link from "next/link";

import { InfoTip } from "@/app/_components/info-tip";
import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
import {
  servesRealData,
  servesWealthAccounts,
} from "@/modules/configuration/domain/config-health";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { safeErrorSummary } from "@/server/trading/safe-error";
import { loadIssuersView, type IssuersView } from "@/server/wealth/issuers";

import {
  DatabaseNotice,
  FixedIncomeNav,
  Notice,
  WealthNav,
} from "../../_components/wealth-frame";
import { PART_LABEL } from "../../_components/wealth-labels";
import { WealthSync } from "../../_components/wealth-sync";
import { IssuerList } from "./_components/issuer-list";

export const metadata: Metadata = {
  title: "Emisores | Torii Financiero",
  description: "Cuánto debe cada empresa que emite y con qué lo paga.",
};

/** Ver [ADR 0005](../../../../../docs/architecture/adr/0005-request-time-runtime-boundary.md). */
export const instant = false;

const SETTINGS = "/configuracion/patrimonio" as Route;
const linkClass =
  "w-fit rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";

function Provenance({ view }: { readonly view: IssuersView }) {
  return (
    <div className="flex flex-wrap items-center gap-x-1 text-sm text-muted-foreground">
      <span>Balances de la CNV y calificaciones de FIX SCR</span>
      <InfoTip title="Cómo leer un emisor" wide>
        <p>
          <strong>Deuda neta / EBITDA</strong>: cuántos años de resultado haría
          falta para pagar la deuda, descontada la caja. Más bajo es más
          liviano. El EBITDA es el que informa la empresa; «sin dato» es que no
          lo informó o cargó dos distintos.
        </p>
        <p>
          <strong>Cubre intereses</strong>: cuántas veces el resultado operativo
          paga los costos financieros. Esos costos pueden incluir diferencias de
          cambio, así que la cobertura real puede ser mejor.
        </p>
        <p>
          <strong>Calificación</strong>: es de la empresa y en escala argentina.
          Una emisión puede tener otra. Se marca vencida al año.
        </p>
        <p>
          Cada relación sale de un solo balance: los pesos de dos fechas no se
          pueden sumar. Torii no pone un puntaje propio.
        </p>
        {view.unfollowed.length === 0 ? null : (
          <p>
            Sin datos, porque son bancos o todavía no se siguen:{" "}
            {view.unfollowed.join(", ")}.
          </p>
        )}
      </InfoTip>
    </div>
  );
}

/** Los emisores como deudores (`F16-06`, ADR 0093). El render lee sólo lo guardado. */
export default async function IssuersPage() {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) {
    return <RuntimeLockedNotice health={health} surface="La renta fija" />;
  }

  let view: IssuersView | null = null;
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
      view = await loadIssuersView(new Date().toISOString());
    } catch (error) {
      console.error("issuers read failed", reference, safeErrorSummary(error));
    }
    body =
      view === null ? (
        <DatabaseNotice reference={reference} />
      ) : (
        <IssuerList issuers={view.issuers} />
      );
  }

  return (
    <PageContainer>
      <PageHeader
        id="issuers-title"
        title="Renta fija"
        nav={
          <>
            <WealthNav current="fixed-income" />
            <FixedIncomeNav current="issuers" />
          </>
        }
        actions={
          view?.canRefresh ? (
            <WealthSync
              failures={view.failures.map((failure) => ({
                ...failure,
                part: PART_LABEL.issuers,
              }))}
            />
          ) : undefined
        }
      >
        {view === null ? null : <Provenance view={view} />}
      </PageHeader>
      {body}
    </PageContainer>
  );
}
