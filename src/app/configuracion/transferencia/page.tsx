import { CircleCheck, Clock3, OctagonAlert, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";

import { DataUnavailableNotice } from "@/app/_components/data-unavailable-notice";
import { InfoTip } from "@/app/_components/info-tip";
import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
import { formatDateTime } from "@/app/_components/trading-format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { servesRealData } from "@/modules/configuration/domain/config-health";
import {
  MCP_DAILY_TRANSFER_BYTES,
  MCP_TRANSFER_BUDGET_VERSION,
} from "@/modules/database-transfer/domain/mcp-transfer-budget";
import {
  DATABASE_TRANSFER_MONTH_VERSION,
  TRANSFER_ALERT_THRESHOLDS,
} from "@/modules/database-transfer/domain/transfer-month";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import {
  readDatabaseTransfer,
  type DatabaseTransferReading,
} from "@/server/transfer/read-database-transfer";

import { SettingsNav } from "../_components/settings-nav";
import {
  dayScale,
  formatBytes,
  meterPct,
  transferPaceOf,
  type TransferPace,
} from "./_components/transfer-view";

export const metadata: Metadata = {
  title: "Transferencia | Configuración | Torii Financiero",
  description:
    "Lo que el portal bajó de la base este mes contra los 5 GB del plan free de Neon.",
};

/** Ver [ADR 0005](../../../../docs/architecture/adr/0005-request-time-runtime-boundary.md). */
export const instant = false;

const PACE: Record<
  TransferPace,
  { label: string; icon: typeof CircleCheck; text: string; fill: string }
> = {
  early: {
    label: "Sin ritmo todavía",
    icon: Clock3,
    text: "text-muted-foreground",
    fill: "bg-muted-foreground",
  },
  within_target: {
    label: "Dentro de la meta",
    icon: CircleCheck,
    text: "text-positive",
    fill: "bg-positive-fill",
  },
  over_target: {
    label: "Pasa la meta",
    icon: TriangleAlert,
    text: "text-warning",
    fill: "bg-warning-fill",
  },
  over_limit: {
    label: "Pasa el límite",
    icon: OctagonAlert,
    text: "text-negative",
    fill: "bg-negative-fill",
  },
};

const ALERT_STATUS: Record<string, string> = {
  sent: "Enviado",
  failed: "Falló",
  unconfigured: "Sin bot",
  claimed: "Enviando",
};

function monthLabel(month: string): string {
  const label = new Date(`${month}-15T12:00:00Z`).toLocaleDateString("es-AR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function shortDate(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
  });
}

function dayLabel(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("es-AR", {
    weekday: "short",
    day: "2-digit",
    timeZone: "UTC",
  });
}

/** Una marca vertical que cruza la barra del mes, con su rótulo debajo. */
function Tick({
  pct,
  label,
  align = "center",
}: {
  pct: number;
  label: string;
  align?: "center" | "end";
}) {
  return (
    <div
      className="absolute top-0 h-full"
      style={{ left: `${pct}%` }}
      aria-hidden="true"
    >
      <span className="absolute -top-1 left-0 h-7 w-px bg-foreground/70" />
      <span
        className={cn(
          "numeric absolute top-7 whitespace-nowrap text-xs text-muted-foreground",
          align === "center" ? "-translate-x-1/2" : "-translate-x-full",
        )}
      >
        {label}
      </span>
    </div>
  );
}

function MonthMeter({ reading }: { reading: DatabaseTransferReading }) {
  const { month } = reading;
  const pace = PACE[transferPaceOf(month)];
  const Icon = pace.icon;
  const used = meterPct(month.usedBytes, month.limitBytes);
  const projected =
    month.projectedBytes === null
      ? used
      : meterPct(month.projectedBytes, month.limitBytes);

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle as="h2">{monthLabel(month.month)}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6 pt-1">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <p className="numeric text-3xl font-semibold tracking-tight">
            {formatBytes(month.usedBytes)}
            <span className="text-base font-normal text-muted-foreground">
              {" "}
              de {formatBytes(month.limitBytes)}
              {month.wholeMonth
                ? null
                : ` · contado desde el ${shortDate(month.countedFrom)}`}
            </span>
          </p>
          <p
            className={cn(
              "inline-flex items-center gap-1.5 text-sm font-medium",
              pace.text,
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            {pace.label}
          </p>
        </div>

        <div className="relative mb-8">
          <div
            className="relative h-5 overflow-hidden rounded-sm bg-muted"
            role="img"
            aria-label={`Usado ${formatBytes(month.usedBytes)}${
              month.projectedBytes === null
                ? ""
                : `, ritmo de un mes ${formatBytes(month.projectedBytes)}`
            } de ${formatBytes(month.limitBytes)}`}
          >
            <div
              className={cn("absolute inset-y-0 left-0 opacity-35", pace.fill)}
              style={{ width: `${projected}%` }}
            />
            <div
              className={cn("absolute inset-y-0 left-0", pace.fill)}
              style={{ width: `${used}%` }}
            />
          </div>
          <Tick
            pct={70}
            label={`meta ${formatBytes(month.targetBytes)}`}
            align="end"
          />
          <Tick pct={90} label={formatBytes((month.limitBytes * 90) / 100)} />
        </div>

        <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs text-muted-foreground">
              {month.wholeMonth ? "Proyección a fin de mes" : "Ritmo de un mes"}
            </dt>
            <dd className={cn("numeric text-lg font-medium", pace.text)}>
              {month.projectedBytes === null
                ? "—"
                : formatBytes(month.projectedBytes)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Promedio por día</dt>
            <dd className="numeric text-lg font-medium">
              {month.elapsedDays < 0.25
                ? "—"
                : formatBytes(month.usedBytes / month.elapsedDays)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">MCP hoy</dt>
            <dd className="numeric text-lg font-medium">
              {formatBytes(reading.mcpTodayBytes)}
              <span className="text-sm font-normal text-muted-foreground">
                {" "}
                de {formatBytes(MCP_DAILY_TRANSFER_BYTES)}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Avisos</dt>
            <dd className="space-y-0.5 text-sm">
              {TRANSFER_ALERT_THRESHOLDS.map((threshold) => {
                const alert = reading.alerts.find(
                  (candidate) => candidate.thresholdPct === threshold,
                );
                return (
                  <p key={threshold} className="numeric">
                    <span className="font-medium">{threshold} %</span>{" "}
                    <span className="text-muted-foreground">
                      {alert === undefined
                        ? "—"
                        : `${ALERT_STATUS[alert.status] ?? alert.status} · ${formatDateTime(alert.recordedAt)}`}
                    </span>
                  </p>
                );
              })}
            </dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}

function DaysTable({ reading }: { reading: DatabaseTransferReading }) {
  const { month } = reading;
  const scale = dayScale(month);
  const pct = (bytes: number) => (bytes / scale.maxBytes) * 100;
  const counted = month.days.filter((day) => day.bytes !== null).reverse();
  const uncounted = month.days.filter((day) => day.bytes === null);

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle as="h2">Por día</CardTitle>
      </CardHeader>
      <CardContent className="px-0">
        <Table containerLabel="Transferencia por día, tabla desplazable">
          <TableHeader>
            <TableRow>
              <TableHead>Día (UTC)</TableHead>
              <TableHead className="text-right">Bajado</TableHead>
              <TableHead className="text-right">Respuestas</TableHead>
              <TableHead className="w-[50%] min-w-40">
                <span className="inline-flex items-center gap-3 text-xs font-normal text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-3 w-px bg-foreground/60" />
                    ritmo de la meta
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-3 w-px border-l border-dashed border-negative" />
                    ritmo del límite
                  </span>
                </span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {counted.map((day) => {
              if (day.bytes === null) return null;
              const over = day.bytes > scale.limitPerDay;
              const aboveTarget = day.bytes > scale.targetPerDay;
              return (
                <TableRow key={day.day}>
                  <TableCell className="numeric capitalize">
                    {dayLabel(day.day)}
                  </TableCell>
                  <TableCell
                    className={cn(
                      "numeric text-right",
                      over && "font-medium text-negative",
                    )}
                  >
                    {over ? (
                      <OctagonAlert
                        className="mr-1 inline size-3.5 align-[-2px]"
                        aria-label="Sobre el ritmo del límite"
                      />
                    ) : null}
                    {formatBytes(day.bytes)}
                  </TableCell>
                  <TableCell className="numeric text-right text-muted-foreground">
                    {(day.requests ?? 0).toLocaleString("es-AR")}
                  </TableCell>
                  <TableCell className="w-[50%] min-w-40">
                    <div className="relative h-3" aria-hidden="true">
                      <div
                        className={cn(
                          "absolute inset-y-0 left-0 rounded-[2px]",
                          over
                            ? "bg-negative-fill"
                            : aboveTarget
                              ? "bg-warning-fill"
                              : "bg-muted-foreground/70",
                        )}
                        style={{ width: `${pct(day.bytes)}%` }}
                      />
                      <span
                        className="absolute -inset-y-1 w-px bg-foreground/60"
                        style={{ left: `${pct(scale.targetPerDay)}%` }}
                      />
                      <span
                        className="absolute -inset-y-1 w-px border-l border-dashed border-negative"
                        style={{ left: `${pct(scale.limitPerDay)}%` }}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
            {uncounted.length === 0 ? null : (
              <TableRow className="text-muted-foreground">
                <TableCell className="numeric">
                  {shortDate(uncounted[0]!.day)} –{" "}
                  {shortDate(uncounted[uncounted.length - 1]!.day)}
                </TableCell>
                <TableCell className="text-right">—</TableCell>
                <TableCell className="text-right">—</TableCell>
                <TableCell className="text-xs">Sin contador</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

/**
 * La transferencia de la base en el mes (`F15-05`, ADR 0090): lo usado contra
 * los 5 GB del plan free, la meta de 3,5 GB para volver a él, el MCP de hoy
 * contra su tope y los avisos. Lee tres consultas chicas y nunca escribe.
 */
export default async function TransferPage() {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) {
    return <RuntimeLockedNotice health={health} surface="La transferencia" />;
  }

  let reading: DatabaseTransferReading;
  try {
    reading = await readDatabaseTransfer(new Date().toISOString());
  } catch (error) {
    console.error(
      "transfer read failed",
      error instanceof Error ? error.name : typeof error,
    );
    return <DataUnavailableNotice surface="La transferencia" />;
  }

  return (
    <PageContainer>
      <PageHeader
        id="transfer-title"
        title="Configuración"
        nav={
          <div className="flex items-center gap-2">
            <SettingsNav current="transfer" />
            <InfoTip title="Qué se cuenta">
              <p>
                Lo que el portal bajó de la base por día UTC, medido en el
                socket después de cada respuesta. Neon factura el mes calendario
                UTC y suspende la base al pasar 5 GB.
              </p>
              <p>
                No entran los comandos corridos a mano contra Neon: su consola
                puede marcar más.
              </p>
              <p>
                El MCP se corta al llegar a su tope del día; el resto del portal
                sigue. Al 70 % y al 90 % del mes llega un aviso por Telegram.
              </p>
              <p className="numeric text-xs text-muted-foreground">
                {DATABASE_TRANSFER_MONTH_VERSION} ·{" "}
                {MCP_TRANSFER_BUDGET_VERSION}
              </p>
            </InfoTip>
          </div>
        }
      />
      <MonthMeter reading={reading} />
      <DaysTable reading={reading} />
    </PageContainer>
  );
}
