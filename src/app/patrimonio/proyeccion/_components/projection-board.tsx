"use client";

import { Plus, X } from "lucide-react";
import { useId, useState, useTransition } from "react";

import { InfoTip } from "@/app/_components/info-tip";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { ProjectionRevision } from "@/modules/wealth/application/wealth-projection-store";
import type { ProjectionReferences } from "@/modules/wealth/domain/projection-references";
import {
  MAX_GOALS,
  parseProjection,
  PROJECTION_ASSETS,
  PROJECTION_CASES,
  projectWealth,
  sameProjection,
  type GoalKind,
  type GoalReading,
  type ProjectionAsset,
  type ProjectionCase,
  type ProjectionMix,
  type ProjectionResult,
  type WealthProjection,
} from "@/modules/wealth/domain/wealth-projection";

import { saveProjection, type SaveProjectionActionResult } from "../actions";
import { ProjectionChart } from "./projection-chart";
import {
  amount,
  CASE_LABEL,
  percent,
  PROBLEM_TEXT,
  referenceTexts,
  signedAmount,
  usd,
  yearsText,
} from "./projection-format";

const ASSET_LABEL: Record<ProjectionAsset, string> = {
  equity: "Acciones y CEDEAR",
  bonds: "ON, bonos y letras",
  liquidity: "Liquidez",
};
type Single =
  | "dividendPercent"
  | "inflationPercent"
  | "purchaseCostPercent"
  | "yearlyCostPercent";
const SINGLES: readonly { readonly key: Single; readonly label: string }[] = [
  { key: "dividendPercent", label: "Dividendos de las acciones" },
  { key: "inflationPercent", label: "Inflación de EE. UU." },
  { key: "purchaseCostPercent", label: "Costo de cada compra" },
  { key: "yearlyCostPercent", label: "Costo por año" },
];

type GoalDraft = {
  readonly id: number;
  readonly kind: GoalKind;
  readonly amountUsd: string;
  readonly years: string;
};
type Draft = Omit<WealthProjection, "goals"> & {
  readonly goals: readonly GoalDraft[];
};

const shown = (value: string | undefined) => (value ?? "").replace(".", ",");
function draftOf(plan: WealthProjection | null): Draft {
  const caseOf = (key: ProjectionCase) => ({
    equity: shown(plan?.cases[key].equity),
    bonds: shown(plan?.cases[key].bonds),
    liquidity: shown(plan?.cases[key].liquidity),
  });
  return {
    monthlyUsd: shown(plan?.monthlyUsd),
    years: plan?.years ?? "",
    cases: { low: caseOf("low"), mid: caseOf("mid"), high: caseOf("high") },
    dividendPercent: shown(plan?.dividendPercent),
    inflationPercent: shown(plan?.inflationPercent),
    purchaseCostPercent: shown(plan?.purchaseCostPercent),
    yearlyCostPercent: shown(plan?.yearlyCostPercent),
    goals: (plan?.goals ?? []).map((goal, id) => ({
      id,
      kind: goal.kind,
      amountUsd: shown(goal.amountUsd),
      years: goal.years,
    })),
  };
}

/** Un objetivo a medio escribir todavía no cuenta: el resto se sigue viendo. */
const written = (goal: GoalDraft) =>
  goal.amountUsd.trim() !== "" && goal.years.trim() !== "";
const parseDraft = (draft: Draft) =>
  parseProjection({
    ...draft,
    goals: draft.goals
      .filter(written)
      .map(({ kind, amountUsd, years }) => ({ kind, amountUsd, years })),
  });
const isBlank = (draft: Draft, field: string) => {
  const value = field
    .split(".")
    .reduce<unknown>(
      (node, key) => (node as Record<string, unknown> | undefined)?.[key],
      draft,
    );
  return typeof value === "string" && value.trim() === "";
};

function saveMessage(result: SaveProjectionActionResult): string | null {
  switch (result.state) {
    case "saved":
    case "unchanged":
      return null;
    case "conflict":
      return "Se guardó otra versión. Recargá la página.";
    case "invalid":
      return "Hay un número que no se entiende.";
    case "unavailable":
      return "La base no respondió.";
    case "error":
      return `No se pudo guardar. Referencia ${result.reference}`;
  }
}

/** En un teléfono, para que los tres casos entren sin desplazar. */
const SHORT_CASE: Record<ProjectionCase, string> = {
  low: "Mal",
  mid: "Medio",
  high: "Bien",
};

function CaseHeads() {
  return PROJECTION_CASES.map((key) => (
    <TableHead key={key} scope="col" className="text-right max-sm:px-1.5">
      <span className="sm:hidden">{SHORT_CASE[key]}</span>
      <span className="max-sm:hidden">{CASE_LABEL[key]}</span>
    </TableHead>
  ));
}

function CaseRow({
  label,
  strong = false,
  read,
}: {
  readonly label: React.ReactNode;
  readonly strong?: boolean;
  readonly read: (key: ProjectionCase) => string;
}) {
  return (
    <TableRow>
      <th
        scope="row"
        className={cn(
          "py-2 pr-2 text-left whitespace-normal",
          strong ? "font-medium" : "font-normal",
        )}
      >
        {label}
      </th>
      {PROJECTION_CASES.map((key) => (
        <TableCell
          key={key}
          className={cn(
            "numeric text-right max-sm:px-1.5",
            strong && "font-medium",
          )}
        >
          {read(key)}
        </TableCell>
      ))}
    </TableRow>
  );
}

function Outcome({ result }: { readonly result: ProjectionResult }) {
  const { cases, startUsd, contributions, years } = result;
  return (
    <>
      <p role="status" className="flex flex-col gap-1">
        <span className="text-sm text-muted-foreground">
          Si pasa esto, en {yearsText(years.length - 1)} habría
        </span>
        <span className="numeric text-2xl font-semibold">
          {usd(cases.low.value)} a {usd(cases.high.value)}
        </span>
        <span className="text-sm text-muted-foreground">En dólares de hoy</span>
      </p>
      <ProjectionChart years={years} />
      <Table containerLabel="De qué está hecho cada caso">
        <TableCaption className="sr-only">
          Lo de hoy, los aportes y el rendimiento en cada caso, en dólares de
          hoy
        </TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className="pl-0 whitespace-normal">
              De qué está hecho, US$
            </TableHead>
            <CaseHeads />
          </TableRow>
        </TableHeader>
        <TableBody>
          <CaseRow label="Lo que hay hoy" read={() => amount(startUsd)} />
          <CaseRow label="Aportes" read={() => signedAmount(contributions)} />
          <CaseRow
            label="Rendimiento acumulado"
            read={(key) => signedAmount(cases[key].earned)}
          />
          <CaseRow
            strong
            label="Total"
            read={(key) => amount(cases[key].value)}
          />
          <CaseRow
            label={
              <span className="text-muted-foreground">
                Costos ya descontados
              </span>
            }
            read={(key) => amount(cases[key].costs)}
          />
        </TableBody>
      </Table>
    </>
  );
}

function Reuse({ result }: { readonly result: ProjectionResult }) {
  const { cases, years } = result;
  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle as="h2" className="flex items-center gap-0.5">
          Reinvertir o gastar los cobros
          <InfoTip title="Qué compara">
            <p>
              Los cobros son los dividendos y todo lo que rinden la renta fija y
              la liquidez. Los aportes siguen igual en los dos casos.
            </p>
            <p>
              Si se gasta todo, la renta fija devuelve el mismo capital y la
              inflación lo achica.
            </p>
          </InfoTip>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Table containerLabel="Reinvertir o gastar los cobros">
          <TableCaption className="sr-only">
            Lo que habría en {yearsText(years.length - 1)} reinvirtiendo o
            gastando los cobros, en dólares de hoy
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col" className="pl-0 whitespace-normal">
                En {yearsText(years.length - 1)}, US$
              </TableHead>
              <CaseHeads />
            </TableRow>
          </TableHeader>
          <TableBody>
            <CaseRow
              strong
              label="Reinvirtiendo, habría"
              read={(key) => amount(cases[key].value)}
            />
            <CaseRow
              strong
              label="Gastándolos, habría"
              read={(key) => amount(cases[key].spending.value)}
            />
            <CaseRow
              label="Gastado en el camino"
              read={(key) => amount(cases[key].spending.spent)}
            />
            <CaseRow
              label="Cobros del último mes"
              read={(key) => amount(cases[key].spending.lastMonth)}
            />
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function GoalCase({
  label,
  kind,
  reading,
}: {
  readonly label: string;
  readonly kind: GoalKind;
  readonly reading: GoalReading;
}) {
  const { missingMonthly: missing, requiredMonthly: required } = reading;
  const reached = missing !== null && Math.round(missing) === 0;
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm">
        <span
          className={cn(
            "font-medium",
            reached ? "text-positive" : missing === null && "text-warning",
          )}
        >
          {missing === null
            ? "Ningún aporte alcanza"
            : reached
              ? "Alcanza"
              : `Faltan ${usd(missing)} por mes`}
        </span>
        <span className="numeric block text-xs text-muted-foreground">
          {missing === null
            ? "No le gana a la inflación"
            : `${reached ? "Con" : "En total,"} ${usd(required!)} por mes. Con el aporte de ahora llega a ${usd(reading.reaches)}${kind === "monthly_income" ? " por mes" : ""}`}
        </span>
      </dd>
    </div>
  );
}

function Goals({
  goals,
  wrong,
  readings,
  onChange,
}: {
  readonly goals: readonly GoalDraft[];
  readonly wrong: (goal: GoalDraft, field: "amountUsd" | "years") => boolean;
  /** Por objetivo; falta en el que está a medio escribir. */
  readonly readings: ReadonlyMap<
    number,
    Readonly<Record<ProjectionCase, GoalReading>>
  >;
  readonly onChange: (goals: readonly GoalDraft[]) => void;
}) {
  const id = useId();
  const patch = (goal: GoalDraft, change: Partial<GoalDraft>) =>
    onChange(
      goals.map((row) => (row.id === goal.id ? { ...row, ...change } : row)),
    );
  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2 border-b">
        <CardTitle as="h2" className="flex items-center gap-0.5">
          Objetivos
          <InfoTip title="Cómo se mide">
            <p>
              <strong>Renta por mes</strong>: lo que se puede sacar cada mes sin
              que el capital pierda poder de compra. Todo en dólares de hoy.
            </p>
            <p>
              Lo que falta es aporte extra por mes, desde ahora y hasta esa
              fecha.
            </p>
          </InfoTip>
        </CardTitle>
        {goals.length >= MAX_GOALS ? null : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              onChange([
                ...goals,
                {
                  id: Math.max(-1, ...goals.map((goal) => goal.id)) + 1,
                  kind: "monthly_income",
                  amountUsd: "",
                  years: "",
                },
              ])
            }
          >
            <Plus data-icon="inline-start" aria-hidden="true" />
            Agregar
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {goals.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Todavía no hay ninguno. Por ejemplo, tal renta por mes en tantos
            años.
          </p>
        ) : (
          <ul className="flex flex-col divide-y">
            {goals.map((goal, index) => {
              const reading = readings.get(goal.id);
              const name = `Objetivo ${index + 1}`;
              return (
                <li
                  key={goal.id}
                  className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0"
                >
                  <div
                    role="group"
                    aria-label={name}
                    className="flex flex-wrap items-center gap-2 text-sm"
                  >
                    <div className="w-40">
                      <NativeSelect
                        aria-label={`${name}: qué`}
                        value={goal.kind}
                        onChange={(event) =>
                          patch(goal, { kind: event.target.value as GoalKind })
                        }
                      >
                        <option value="monthly_income">Renta por mes</option>
                        <option value="capital">Capital</option>
                      </NativeSelect>
                    </div>
                    <label htmlFor={`${id}-${goal.id}-amount`}>de US$</label>
                    <Input
                      id={`${id}-${goal.id}-amount`}
                      aria-label={`${name}: monto en dólares`}
                      inputMode="decimal"
                      autoComplete="off"
                      maxLength={12}
                      className="numeric w-28"
                      value={goal.amountUsd}
                      aria-invalid={wrong(goal, "amountUsd") || undefined}
                      onChange={(event) =>
                        patch(goal, { amountUsd: event.target.value })
                      }
                    />
                    <label htmlFor={`${id}-${goal.id}-years`}>en</label>
                    <Input
                      id={`${id}-${goal.id}-years`}
                      aria-label={`${name}: en cuántos años`}
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={2}
                      className="numeric w-14"
                      value={goal.years}
                      aria-invalid={wrong(goal, "years") || undefined}
                      onChange={(event) =>
                        patch(goal, { years: event.target.value })
                      }
                    />
                    <span>años</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Quitar el objetivo ${index + 1}`}
                      onClick={() =>
                        onChange(goals.filter((row) => row.id !== goal.id))
                      }
                    >
                      <X aria-hidden="true" />
                    </Button>
                  </div>
                  {reading === undefined ? null : (
                    <dl className="grid gap-3 sm:grid-cols-3">
                      {PROJECTION_CASES.map((key) => (
                        <GoalCase
                          key={key}
                          label={CASE_LABEL[key]}
                          kind={goal.kind}
                          reading={reading[key]}
                        />
                      ))}
                    </dl>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function Assumptions({
  draft,
  mix,
  references,
  wrong,
  onChange,
}: {
  readonly draft: Draft;
  readonly mix: ProjectionMix;
  readonly references: ProjectionReferences;
  readonly wrong: (field: string) => boolean;
  readonly onChange: (draft: Draft) => void;
}) {
  const id = useId();
  const texts = referenceTexts(references);
  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle as="h2" className="flex items-center gap-0.5">
          Supuestos, en % por año
          <InfoTip title="Qué poner" wide>
            <p>
              Los números los ponen ustedes; Torii no trae ninguno. Al lado está
              lo que se sabe hoy, como referencia: lo que pasó no dice lo que va
              a pasar.
            </p>
            <p>
              Lo que rinde cada clase va en dólares, <strong>antes</strong> de
              descontar la inflación, los costos y contando los dividendos.
            </p>
            <p>
              La cuenta supone que la cartera mantiene siempre el mismo reparto
              y que el aporte crece con la inflación de Estados Unidos. No
              cuenta impuestos.
            </p>
            <p>
              <strong>Costo de cada compra</strong> se paga en cada aporte y
              cada cobro reinvertido. Lo que se paga al recomprar lo que vence
              va en el costo por año.
            </p>
          </InfoTip>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <div
          role="group"
          aria-label="Lo que rinde cada clase"
          className="flex flex-col gap-4"
        >
          <div
            aria-hidden="true"
            className="hidden grid-cols-[minmax(0,1fr)_repeat(3,6.5rem)] gap-3 text-xs text-muted-foreground sm:grid"
          >
            <span>Cuánto rinde</span>
            {PROJECTION_CASES.map((key) => (
              <span key={key}>{CASE_LABEL[key]}</span>
            ))}
          </div>
          {PROJECTION_ASSETS.map((asset) => (
            <div
              key={asset}
              className="grid grid-cols-3 items-start gap-x-3 gap-y-2 text-sm sm:grid-cols-[minmax(0,1fr)_repeat(3,6.5rem)]"
            >
              <div className="col-span-3 sm:col-span-1">
                <span className="font-medium">{ASSET_LABEL[asset]}</span>{" "}
                <span className="numeric text-xs text-muted-foreground">
                  {percent(mix[asset] * 100, 0)} de la cartera
                </span>
                {texts[asset] === "" ? null : (
                  <p
                    id={`${id}-${asset}`}
                    className="text-xs text-pretty text-muted-foreground"
                  >
                    {texts[asset]}
                  </p>
                )}
              </div>
              {PROJECTION_CASES.map((key) => (
                <label key={key} className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground sm:sr-only">
                    {CASE_LABEL[key]}
                  </span>
                  <Input
                    aria-label={`${ASSET_LABEL[asset]}, ${CASE_LABEL[key].toLowerCase()}: % por año`}
                    aria-describedby={
                      texts[asset] === "" ? undefined : `${id}-${asset}`
                    }
                    aria-invalid={wrong(`cases.${key}.${asset}`) || undefined}
                    autoComplete="off"
                    maxLength={6}
                    className="numeric"
                    value={draft.cases[key][asset]}
                    onChange={(event) =>
                      onChange({
                        ...draft,
                        cases: {
                          ...draft.cases,
                          [key]: {
                            ...draft.cases[key],
                            [asset]: event.target.value,
                          },
                        },
                      })
                    }
                  />
                </label>
              ))}
            </div>
          ))}
          <p className="text-xs text-muted-foreground">
            {mix.basis === "plan"
              ? "El reparto es el objetivo del Plan."
              : "El reparto es el de hoy: todavía no hay un Plan cargado."}
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SINGLES.map(({ key, label }) => (
            <div key={key} className="flex flex-col gap-1.5 text-sm">
              <label htmlFor={`${id}-${key}`} className="font-medium">
                {label}
              </label>
              <Input
                id={`${id}-${key}`}
                inputMode="decimal"
                autoComplete="off"
                maxLength={6}
                className="numeric w-24"
                value={draft[key]}
                aria-invalid={wrong(key) || undefined}
                aria-describedby={
                  texts[key] === "" ? undefined : `${id}-${key}-reference`
                }
                onChange={(event) =>
                  onChange({ ...draft, [key]: event.target.value })
                }
              />
              {texts[key] === "" ? null : (
                <p
                  id={`${id}-${key}-reference`}
                  className="text-xs text-pretty text-muted-foreground"
                >
                  {texts[key]}
                </p>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * La proyección se recalcula acá al escribir. Los supuestos y objetivos quedan
 * guardados sólo con «Guardar».
 */
export function ProjectionBoard({
  start,
  saved,
  references,
}: {
  readonly start: { readonly totalUsd: number; readonly mix: ProjectionMix };
  readonly saved: ProjectionRevision | null;
  readonly references: ProjectionReferences;
}) {
  const id = useId();
  const [draft, setDraft] = useState(() => draftOf(saved?.plan ?? null));
  // Lo último que se entendió: mientras se escribe, el resultado no desaparece.
  const [plan, setPlan] = useState(saved?.plan ?? null);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const parsed = parseDraft(draft);
  // Los objetivos van por su lugar entre los completos, igual que al validar.
  const complete = draft.goals.filter(written);
  const read = { ...draft, goals: complete };
  const problems = parsed.ok
    ? []
    : parsed.problems.filter(({ field }) => !isBlank(read, field));
  const wrong = (field: string) => problems.some((row) => row.field === field);
  const change = (next: Draft) => {
    setDraft(next);
    setMessage(null);
    const understood = parseDraft(next);
    if (understood.ok) setPlan(understood.plan);
  };
  const result =
    plan === null
      ? null
      : projectWealth({ startUsd: start.totalUsd, mix: start.mix, plan });
  const dirty = parsed.ok
    ? saved === null || !sameProjection(saved.plan, parsed.plan)
    : saved !== null || problems.length > 0;
  const problemText =
    problems.length > 0
      ? (PROBLEM_TEXT[problems[0]!.code] ?? "Hay un número que no se entiende.")
      : parsed.ok
        ? null
        : "Falta completar un número.";

  const save = () => {
    if (!parsed.ok) return;
    startTransition(async () => {
      let next: SaveProjectionActionResult;
      try {
        next = await saveProjection({
          baseRevision: saved?.revision ?? null,
          plan: parsed.plan,
        });
      } catch {
        next = { state: "unavailable" };
      }
      setMessage(saveMessage(next));
    });
  };

  return (
    <>
      <Card>
        <CardHeader className="border-b">
          <CardTitle as="h2">A dónde llegamos</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <div className="flex flex-wrap gap-4 text-sm">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${id}-monthly`} className="font-medium">
                Aporte por mes, US$
              </label>
              <Input
                id={`${id}-monthly`}
                inputMode="decimal"
                autoComplete="off"
                maxLength={12}
                className="numeric w-36"
                value={draft.monthlyUsd}
                aria-invalid={wrong("monthlyUsd") || undefined}
                onChange={(event) =>
                  change({ ...draft, monthlyUsd: event.target.value })
                }
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${id}-years`} className="font-medium">
                Años
              </label>
              <Input
                id={`${id}-years`}
                inputMode="numeric"
                autoComplete="off"
                maxLength={2}
                className="numeric w-20"
                value={draft.years}
                aria-invalid={wrong("years") || undefined}
                onChange={(event) =>
                  change({ ...draft, years: event.target.value })
                }
              />
            </div>
          </div>
          {result === null ? (
            <p className="text-sm text-muted-foreground">
              Completá el aporte, los años y los supuestos de abajo para ver el
              rango.
            </p>
          ) : (
            <Outcome result={result} />
          )}
        </CardContent>
      </Card>

      {result === null ? null : (
        <>
          <Goals
            goals={draft.goals}
            wrong={(goal, field) =>
              wrong(`goals.${complete.indexOf(goal)}.${field}`)
            }
            readings={
              // Con un número a medio escribir, `plan` puede ser de otra lista.
              new Map(
                result.goals.length === complete.length
                  ? complete.map((goal, index) => [
                      goal.id,
                      result.goals[index]!,
                    ])
                  : [],
              )
            }
            onChange={(goals) => change({ ...draft, goals })}
          />
          <Reuse result={result} />
        </>
      )}

      <Assumptions
        draft={draft}
        mix={start.mix}
        references={references}
        wrong={wrong}
        onChange={change}
      />

      {dirty ? (
        <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-lg border bg-background p-3 shadow-md">
          <Button type="button" disabled={pending || !parsed.ok} onClick={save}>
            {pending ? <Spinner data-icon="inline-start" /> : null}
            Guardar
          </Button>
          {saved === null ? null : (
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={() => {
                setDraft(draftOf(saved.plan));
                setPlan(saved.plan);
                setMessage(null);
              }}
            >
              Descartar
            </Button>
          )}
          <p
            role="status"
            className={cn(
              "text-sm",
              message !== null || problems.length > 0
                ? "text-negative"
                : "text-muted-foreground",
            )}
          >
            {message ?? problemText ?? "Hay cambios sin guardar."}
          </p>
        </div>
      ) : null}
    </>
  );
}
