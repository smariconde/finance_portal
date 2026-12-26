"use client";

import { useId, useState, useTransition } from "react";

import { InfoTip } from "@/app/_components/info-tip";
import { formatDateTime } from "@/app/_components/trading-format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import type { PolicyRevision } from "@/modules/wealth/application/wealth-policy-store";
import {
  PLAN_CLASSES,
  type PlanClass,
  type PolicyForm,
  type WealthPolicy,
} from "@/modules/wealth/domain/wealth-policy";

import { savePolicy, undoPolicy, type PolicyActionResult } from "../actions";
import { FIELD_ERROR, PLAN_CLASS_LABEL } from "./plan-labels";

const shown = (value: string | null | undefined) =>
  (value ?? "").replace(".", ",");

function formOf(policy: WealthPolicy | null): PolicyForm {
  return {
    classes: PLAN_CLASSES.map((key) => {
      const row = policy?.classes.find((entry) => entry.key === key);
      return {
        key,
        targetPercent: shown(row?.targetPercent),
        bandPoints: shown(row?.bandPoints),
        instrument: row?.instrument ?? "",
      };
    }),
    reserveUsd: shown(policy?.reserveUsd),
    minimumUsd: shown(policy?.minimumUsd),
    issuerCapPercent: shown(policy?.issuerCapPercent),
    sectorCapPercent: shown(policy?.sectorCapPercent),
    argentinaCapPercent: shown(policy?.argentinaCapPercent),
    ladderYears: policy?.ladderYears.join(", ") ?? "",
  };
}

type LimitField = Exclude<keyof PolicyForm, "classes">;
const LIMITS: readonly {
  readonly key: LimitField;
  readonly label: string;
  readonly unit: string;
}[] = [
  { key: "reserveUsd", label: "Reserva", unit: "US$" },
  { key: "minimumUsd", label: "Mínimo por compra", unit: "US$" },
  { key: "argentinaCapPercent", label: "Tope de riesgo argentino", unit: "%" },
  { key: "issuerCapPercent", label: "Tope por emisor de ON", unit: "%" },
  { key: "sectorCapPercent", label: "Tope por sector de ON", unit: "%" },
  { key: "ladderYears", label: "Escalones de ON", unit: "años" },
];

function messageOf(result: PolicyActionResult): string | null {
  switch (result.state) {
    case "saved":
      return null;
    case "unchanged":
      return "No cambió nada.";
    case "conflict":
      return "Se guardó otra versión. Recargá la página.";
    case "invalid":
      return FIELD_ERROR[result.code] ?? "Hay un campo que no se entiende.";
    case "unavailable":
      return "La base no respondió.";
    case "error":
      return `No se pudo guardar. Referencia ${result.reference}`;
  }
}

function usePolicyAction() {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<PolicyActionResult | null>(null);
  return {
    pending,
    result,
    message: result === null ? null : messageOf(result),
    run(action: () => Promise<PolicyActionResult>, onSaved?: () => void) {
      startTransition(async () => {
        let next: PolicyActionResult;
        try {
          next = await action();
        } catch {
          next = { state: "unavailable" };
        }
        setResult(next);
        if (next.state === "saved") onSaved?.();
      });
    },
  };
}

function Editor({
  policy,
  revision,
  onClose,
}: {
  readonly policy: WealthPolicy | null;
  readonly revision: number | null;
  readonly onClose: (() => void) | null;
}) {
  const id = useId();
  const [form, setForm] = useState(() => formOf(policy));
  const [reason, setReason] = useState("");
  const { pending, result, message, run } = usePolicyAction();
  const wrong = result?.state === "invalid" ? result.field : null;
  const marks = (field: string) => ({
    "aria-invalid": wrong === field || undefined,
    "aria-describedby": wrong === field ? `${id}-status` : undefined,
  });
  const setClass = (
    key: PlanClass,
    field: "targetPercent" | "bandPoints" | "instrument",
    value: string,
  ) =>
    setForm((last) => ({
      ...last,
      classes: last.classes.map((row) =>
        row.key === key ? { ...row, [field]: value } : row,
      ),
    }));
  const total = form.classes.reduce(
    (sum, row) => sum + (Number(row.targetPercent.replace(",", ".")) || 0),
    0,
  );
  const complete = Math.abs(total - 100) < 0.001;

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        run(
          () => savePolicy({ baseRevision: revision, reason, form }),
          () => onClose?.(),
        );
      }}
    >
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <div role="group" aria-label="Clases" className="flex flex-col gap-2">
          <div
            aria-hidden="true"
            className="grid grid-cols-[minmax(0,1fr)_5rem_4rem_5.5rem] gap-2 text-xs text-muted-foreground sm:grid-cols-[minmax(0,1fr)_6rem_6rem_8rem]"
          >
            <span>Clase</span>
            <span>Objetivo %</span>
            <span>Banda ±</span>
            <span>Qué comprar</span>
          </div>
          {form.classes.map((row) => {
            const label = PLAN_CLASS_LABEL[row.key];
            const field = (name: string) => `classes.${row.key}.${name}`;
            return (
              <div
                key={row.key}
                className="grid grid-cols-[minmax(0,1fr)_5rem_4rem_5.5rem] items-center gap-2 text-sm sm:grid-cols-[minmax(0,1fr)_6rem_6rem_8rem]"
              >
                <span>{label}</span>
                <Input
                  aria-label={`${label}: objetivo en porcentaje`}
                  inputMode="decimal"
                  autoComplete="off"
                  className="numeric"
                  value={row.targetPercent}
                  onChange={(event) =>
                    setClass(row.key, "targetPercent", event.target.value)
                  }
                  {...marks(field("targetPercent"))}
                />
                <Input
                  aria-label={`${label}: banda en puntos`}
                  inputMode="decimal"
                  autoComplete="off"
                  className="numeric"
                  value={row.bandPoints}
                  onChange={(event) =>
                    setClass(row.key, "bandPoints", event.target.value)
                  }
                  {...marks(field("bandPoints"))}
                />
                {row.key === "corporate_bond" || row.key === "liquidity" ? (
                  <span className="text-xs text-muted-foreground">
                    {row.key === "liquidity" ? "—" : "Por escalón"}
                  </span>
                ) : (
                  <Input
                    aria-label={`${label}: código a comprar`}
                    autoComplete="off"
                    className="uppercase"
                    value={row.instrument}
                    onChange={(event) =>
                      setClass(row.key, "instrument", event.target.value)
                    }
                    {...marks(field("instrument"))}
                  />
                )}
              </div>
            );
          })}
          <p
            className={
              complete
                ? "text-sm text-muted-foreground"
                : "text-sm text-warning"
            }
          >
            Suma {total.toLocaleString("es-AR", { maximumFractionDigits: 2 })} %
          </p>
        </div>
        <div className="grid content-start gap-3 sm:grid-cols-2">
          {LIMITS.map(({ key, label, unit }) => (
            <label
              key={key}
              htmlFor={`${id}-${key}`}
              className="flex flex-col gap-1.5 text-sm"
            >
              <span>
                {label}{" "}
                <span className="text-xs text-muted-foreground">{unit}</span>
              </span>
              <Input
                id={`${id}-${key}`}
                inputMode={key === "ladderYears" ? "text" : "decimal"}
                autoComplete="off"
                className="numeric"
                value={form[key]}
                onChange={(event) =>
                  setForm((last) => ({ ...last, [key]: event.target.value }))
                }
                {...marks(key)}
              />
            </label>
          ))}
        </div>
      </div>
      <label
        htmlFor={`${id}-reason`}
        className="flex max-w-xl flex-col gap-1.5 text-sm"
      >
        Por qué
        <Input
          id={`${id}-reason`}
          autoComplete="off"
          maxLength={200}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          {...marks("reason")}
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? <Spinner data-icon="inline-start" /> : null}
          Guardar
        </Button>
        {onClose === null ? null : (
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={onClose}
          >
            Cancelar
          </Button>
        )}
        <p id={`${id}-status`} role="status" className="text-sm text-negative">
          {message}
        </p>
      </div>
    </form>
  );
}

function History({
  revisions,
}: {
  readonly revisions: readonly PolicyRevision[];
}) {
  const { pending, message, run } = usePolicyAction();
  return (
    <div className="flex flex-col gap-2">
      <ol className="divide-y text-sm">
        {revisions.map((row, index) => (
          <li
            key={row.revision}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2"
          >
            <span className="min-w-0 wrap-anywhere">{row.reason}</span>
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              {formatDateTime(row.recordedAt)}
              {index === 0 && revisions.length > 1 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  onClick={() =>
                    run(() => undoPolicy({ revision: row.revision }))
                  }
                >
                  Deshacer
                </Button>
              ) : null}
            </span>
          </li>
        ))}
      </ol>
      <p role="status" className="text-sm text-negative empty:hidden">
        {message}
      </p>
    </div>
  );
}

/** Los números del plan. Sin ninguno guardado, el formulario ya viene abierto. */
export function PolicyCard({
  revisions,
}: {
  readonly revisions: readonly PolicyRevision[];
}) {
  const current = revisions[0] ?? null;
  const [editing, setEditing] = useState(false);
  const open = editing || current === null;
  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2 border-b">
        <CardTitle as="h2" className="flex items-center gap-0.5">
          {current === null ? "Cargar el plan" : "Los números del plan"}
          <InfoTip title="Los números del plan">
            <p>
              Los ponen ustedes; Torii no sugiere ninguno. Un campo vacío es un
              límite que no existe.
            </p>
            <p>
              <strong>Riesgo argentino</strong> es todo menos los CEDEAR y el
              saldo. Un fondo cuenta entero: no se lee qué tiene adentro.
            </p>
            <p>
              Los topes son sobre toda la cartera. El de emisor y el de sector
              miran las ON; los bonos públicos se limitan con el objetivo de su
              clase.
            </p>
            <p>
              <strong>Escalones</strong>: hasta cuántos años llega cada uno. «2,
              4, 6» son tres.
            </p>
          </InfoTip>
        </CardTitle>
        {open ? null : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setEditing(true)}
          >
            Cambiar
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {open ? (
          <Editor
            key={current?.revision ?? 0}
            policy={current?.policy ?? null}
            revision={current?.revision ?? null}
            onClose={current === null ? null : () => setEditing(false)}
          />
        ) : (
          <History revisions={revisions} />
        )}
      </CardContent>
    </Card>
  );
}
