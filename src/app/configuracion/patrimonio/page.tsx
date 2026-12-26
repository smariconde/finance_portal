import { randomUUID } from "node:crypto";

import { DatabaseZap } from "lucide-react";
import type { Metadata } from "next";

import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
import { StatusMark } from "@/app/_components/status-mark";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  servesRealData,
  servesWealthAccounts,
  type ConfigHealth,
} from "@/modules/configuration/domain/config-health";
import type {
  WealthConnectionEvent,
  WealthConnectionEventKind,
} from "@/modules/wealth/application/wealth-holder-store";
import { iolConnectionStatus } from "@/modules/wealth/domain/iol-connection-status";
import { WEALTH_HOLDER_LIMIT } from "@/modules/wealth/domain/wealth-holder";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { getWealthHolderStore } from "@/server/persistence/trading/get-wealth-holder-store";
import { safeErrorSummary } from "@/server/trading/safe-error";

import { SettingsNav } from "../_components/settings-nav";
import { HolderList, type HolderView } from "./_components/holder-list";
import { returnMessage } from "./_components/holder-messages";

export const metadata: Metadata = {
  title: "Patrimonio | Configuración | Torii Financiero",
  description:
    "Los titulares del patrimonio y la conexión de sólo lectura de cada uno con IOL.",
};

/** Ver [ADR 0005](../../../../docs/architecture/adr/0005-request-time-runtime-boundary.md). */
export const instant = false;

const EVENT_LABEL: Record<WealthConnectionEventKind, string> = {
  connected: "Conexión",
  login_failed: "Ingreso fallido",
  access_refreshed: "Renovación",
  refresh_failed: "Renovación fallida",
  disconnected: "Desconexión",
  assistant_revoked: "Permiso del asistente apagado",
};

/** Un código que sólo repite el rótulo no se muestra. */
const CODE_LABEL: Record<string, string> = {
  assistant_on: "con asistente",
  assistant_off: "sin asistente",
  sheets: "renta fija",
  access_refreshed: "",
  disconnected: "",
  assistant_revoked: "",
};

function eventView(event: WealthConnectionEvent): HolderView["events"][number] {
  return {
    eventId: event.eventId,
    label: EVENT_LABEL[event.kind],
    code: CODE_LABEL[event.code] ?? event.code,
    occurredAt: event.occurredAt,
  };
}

async function readHolders(now: string): Promise<HolderView[]> {
  const store = getWealthHolderStore();
  const holders = await store.listHolders();
  return Promise.all(
    holders.map(async (holder) => ({
      holderId: holder.holderId,
      name: holder.name,
      currency: holder.currency,
      assistantAllowed: holder.assistantAllowed,
      status: iolConnectionStatus(holder.connections.mcp, now),
      authorizedAt: holder.connections.mcp?.authorizedAt ?? null,
      sheetsUntil:
        iolConnectionStatus(holder.connections.api, now) === "connected"
          ? (holder.connections.api?.refreshExpiresAt ?? null)
          : null,
      hasAccess:
        holder.connections.mcp !== null || holder.connections.api !== null,
      events: (await store.listEvents(holder.holderId, 10)).map(eventView),
    })),
  );
}

function Code({ children }: { children: React.ReactNode }) {
  return (
    <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
      {children}
    </code>
  );
}

function ConfigurationNeeded({ health }: { health: ConfigHealth }) {
  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle as="h2">Falta configuración</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-3">
          {health.items
            .filter((item) => item.id === "trading" || item.id === "wealth")
            .map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">{item.label}</span>
                <StatusMark status={item.status} />
                {item.missingVariables.map((name) => (
                  <Code key={name}>{name}</Code>
                ))}
              </li>
            ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/**
 * Los titulares del patrimonio (`F16-02`, ADR 0093). Lee sólo la base de las
 * cuentas y nunca habla con IOL: eso pasa al conectar. `iol` y `ref` son la vuelta
 * de la página de IOL.
 */
export default async function WealthSettingsPage({
  searchParams,
}: {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) {
    return <RuntimeLockedNotice health={health} surface="El patrimonio" />;
  }

  const { iol, ref } = await searchParams;
  const returned = returnMessage(iol, ref);

  let body: React.ReactNode;
  if (!servesWealthAccounts(health)) {
    body = <ConfigurationNeeded health={health} />;
  } else {
    let holders: HolderView[] | null = null;
    const reference = randomUUID();
    try {
      holders = await readHolders(new Date().toISOString());
    } catch (error) {
      console.error("wealth read failed", reference, safeErrorSummary(error));
    }
    body =
      holders === null ? (
        <Card>
          <CardHeader>
            <CardTitle as="h2" className="flex items-center gap-2">
              <DatabaseZap className="size-4 shrink-0" aria-hidden="true" />
              Base de trading no disponible
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Referencia <Code>{reference}</Code>
          </CardContent>
        </Card>
      ) : (
        <HolderList
          holders={holders}
          canAdd={holders.length < WEALTH_HOLDER_LIMIT}
        />
      );
  }

  return (
    <PageContainer>
      <PageHeader
        id="wealth-settings-title"
        title="Configuración"
        nav={<SettingsNav current="wealth" />}
      />
      {returned === null ? null : (
        <p
          role="status"
          className={
            returned.connected
              ? "text-sm text-positive"
              : "text-sm text-negative"
          }
        >
          {returned.text}
          {returned.reference === null ? null : (
            <>
              {" "}
              <Code>{returned.reference}</Code>
            </>
          )}
        </p>
      )}
      {body}
    </PageContainer>
  );
}
