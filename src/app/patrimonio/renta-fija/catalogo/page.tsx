import { randomUUID } from "node:crypto";

import type { Metadata, Route } from "next";
import Link from "next/link";

import { InfoTip } from "@/app/_components/info-tip";
import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
import { formatDateTime } from "@/app/_components/trading-format";
import { buttonVariants } from "@/components/ui/button";
import {
  servesRealData,
  servesWealthAccounts,
} from "@/modules/configuration/domain/config-health";
import { formatCalendarDate } from "@/modules/valuation/domain/display-format";
import type { FixedIncomeCatalog } from "@/modules/wealth/domain/fixed-income-catalog";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { safeErrorSummary } from "@/server/trading/safe-error";
import {
  loadFixedIncomeView,
  type FixedIncomeView,
} from "@/server/wealth/fixed-income";

import {
  DatabaseNotice,
  FixedIncomeNav,
  Notice,
  WealthNav,
} from "../../_components/wealth-frame";
import { PART_LABEL } from "../../_components/wealth-labels";
import { WealthSync } from "../../_components/wealth-sync";
import { CatalogWorkspace } from "./_components/catalog-workspace";
import { IndexRefresh } from "./_components/index-refresh";

export const metadata: Metadata = {
  title: "Renta fija | Torii Financiero",
  description: "Obligaciones negociables, bonos y letras con su rendimiento.",
};

/** Ver [ADR 0005](../../../../../docs/architecture/adr/0005-request-time-runtime-boundary.md). */
export const instant = false;

const SETTINGS = "/configuracion/patrimonio" as Route;
const linkClass =
  "w-fit rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";

/** De cuándo son los precios y qué quedó afuera. */
function Provenance({ catalog }: { readonly catalog: FixedIncomeCatalog }) {
  return (
    <div className="flex flex-wrap items-center gap-x-1 text-sm text-muted-foreground">
      <span>
        Rueda del {formatCalendarDate(catalog.session)}, precios de IOL leídos
        el {formatDateTime(catalog.capturedAt)}
      </span>
      <InfoTip title="Qué entra en el catálogo" wide>
        <p>
          Lo que <strong>más opera</strong> en el último mes, más lo que ya
          tienen las cuentas. Los precios son por cada 100 nominales y una
          compra de esa rueda liquida el {formatCalendarDate(catalog.settlesOn)}
          .
        </p>
        {catalog.withoutSheet.length === 0 ? null : (
          <p>
            Operan y IOL no publica su ficha:{" "}
            <span className="break-words">
              {catalog.withoutSheet.join(", ")}
            </span>
            .
          </p>
        )}
        {catalog.pending === 0 ? null : (
          <p>Fichas que todavía no se pidieron: {catalog.pending}.</p>
        )}
      </InfoTip>
    </div>
  );
}

function bodyOf(view: FixedIncomeView) {
  if (view.catalog !== null) {
    return (
      <>
        {view.catalog.indexMissing ? <IndexRefresh /> : null}
        <CatalogWorkspace families={view.catalog.families} />
      </>
    );
  }
  return (
    <Notice title="Todavía no hay precios">
      <p>
        {view.canRefresh
          ? "Se están leyendo ahora."
          : "Los precios se leen con una sesión de renta fija de IOL, que dura 20 minutos."}
      </p>
      {view.canRefresh ? null : (
        <Link href={SETTINGS} className={linkClass}>
          Abrir una sesión
        </Link>
      )}
    </Notice>
  );
}

/**
 * El catálogo de renta fija (`F16-04`, ADR 0093). El render lee sólo lo guardado;
 * los precios los pide `WealthSync` si alguien abrió la sesión de la API.
 */
export default async function FixedIncomePage() {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) {
    return <RuntimeLockedNotice health={health} surface="La renta fija" />;
  }

  let view: FixedIncomeView | null = null;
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
      view = await loadFixedIncomeView(new Date().toISOString());
      body = bodyOf(view);
    } catch (error) {
      console.error(
        "fixed income read failed",
        reference,
        safeErrorSummary(error),
      );
      body = <DatabaseNotice reference={reference} />;
    }
  }

  return (
    <PageContainer>
      <PageHeader
        id="fixed-income-title"
        title="Renta fija"
        nav={
          <>
            <WealthNav current="fixed-income" />
            <FixedIncomeNav current="catalog" />
          </>
        }
        actions={
          view === null ? undefined : view.canRefresh ? (
            <WealthSync
              failures={view.failures.map((failure) => ({
                ...failure,
                part: PART_LABEL[failure.part],
              }))}
            />
          ) : view.catalog === null ? undefined : (
            <Link
              href={SETTINGS}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Actualizar precios
            </Link>
          )
        }
      >
        {view?.catalog ? <Provenance catalog={view.catalog} /> : null}
      </PageHeader>
      {body}
    </PageContainer>
  );
}
