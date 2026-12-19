"use client";

import {
  CircleAlert,
  CircleCheck,
  KeyRound,
  RotateCcw,
  Scale,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import {
  createContext,
  use,
  useEffect,
  useId,
  useMemo,
  useState,
  useTransition,
  type ReactNode,
} from "react";

import { Fold } from "@/app/_components/fold";
import { InfoTip } from "@/app/_components/info-tip";
import {
  DEAL_KIND_LABELS,
  SCOPE_LABELS,
} from "@/app/inmuebles/_components/portfolio-labels";
import { DEAL_KIND_ICONS } from "@/app/inmuebles/_components/verdict-labels";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import {
  BUSINESS_KINDS,
  type BusinessKind,
} from "@/modules/real-estate/domain/deal-kinds";
import {
  REMODEL_SCOPES,
  type ParameterSource,
  type RemodelScope,
} from "@/modules/real-estate/domain/deal-parameters";
import {
  DEAL_PARAMETER_KEYS,
  DEAL_PARAMETER_SPECS,
  DEFAULT_DEAL_PARAMETERS,
  dealParameters,
  type DealParameterKey,
  type DealSettings,
  type DealSettingsDraft,
} from "@/modules/real-estate/domain/deal-settings";

import {
  previewDealSettings,
  saveDealSettings,
  type DealSettingsPreview,
  type DealSettingsSaveResult,
  type VerdictCounts,
} from "../actions";
import {
  parseSetting,
  SETTING_FIELDS,
  settingLabel,
  settingRange,
  settingText,
  UNIT_SUFFIX,
} from "./setting-fields";

/** Lo que hay escrito, tal cual: un número a medio escribir no se pierde. */
type Draft = {
  readonly texts: Readonly<Record<DealParameterKey, string>>;
  readonly iccMonth: string;
  readonly off: readonly BusinessKind[];
};

function draftOf(settings: DealSettings): Draft {
  const parameters = dealParameters(settings);
  return {
    texts: Object.fromEntries(
      DEAL_PARAMETER_KEYS.map((key) => [
        key,
        settingText(key, parameters[key]),
      ]),
    ) as Record<DealParameterKey, string>,
    iccMonth: parameters.iccMonth,
    off: settings.off,
  };
}

/** El pedido, o `null` si algún número no vale. */
function requestOf(draft: Draft): DealSettingsDraft | null {
  const values: Partial<Record<DealParameterKey, number>> = {};
  for (const key of DEAL_PARAMETER_KEYS) {
    const value = parseSetting(key, draft.texts[key]);
    if (value === null) return null;
    values[key] = value;
  }
  if (!/^\d{4}-\d{2}$/u.test(draft.iccMonth)) return null;
  return { values, iccMonth: draft.iccMonth, off: [...draft.off] };
}

function sameDraft(a: Draft, b: Draft): boolean {
  return (
    a.iccMonth === b.iccMonth &&
    BUSINESS_KINDS.every(
      (kind) => a.off.includes(kind) === b.off.includes(kind),
    ) &&
    DEAL_PARAMETER_KEYS.every(
      (key) =>
        a.texts[key] === b.texts[key] ||
        (parseSetting(key, a.texts[key]) !== null &&
          parseSetting(key, a.texts[key]) === parseSetting(key, b.texts[key])),
    )
  );
}

const PORTAL_DRAFT = draftOf({
  values: {},
  iccMonth: null,
  parkingRentOn: null,
  off: [],
});

const DraftContext = createContext<{
  readonly draft: Draft;
  readonly change: (change: Partial<Draft>) => void;
} | null>(null);

function useDraft() {
  const value = use(DraftContext);
  if (value === null) throw new Error("Draft context missing.");
  return {
    ...value,
    setText: (key: DealParameterKey, text: string) =>
      value.change({ texts: { ...value.draft.texts, [key]: text } }),
  };
}

const SAVE_COPY: Readonly<Record<DealSettingsSaveResult, string>> = {
  recorded: "Guardado",
  unchanged: "Sin cambios",
  conflict: "Otra pestaña guardó antes: revisá y guardá de nuevo",
  open_month: "El mes del ICC todavía no terminó",
  invalid: "Revisá los números",
  unavailable: "No se guardó",
};

/** Cuánto se espera sin teclear para contar de nuevo. */
const PREVIEW_DELAY_MS = 700;

/**
 * Los números de inmuebles (`F13-32`): arriba lo que decide, separado en
 * negocios y renta; abajo, plegadas, las cuentas. Mientras se edita dice
 * cuántas casas pasarían; nada rige hasta guardar.
 */
export function DealSettingsForm({
  settings,
  revision,
  arsPerUsd,
}: {
  readonly settings: DealSettings;
  readonly revision: number;
  /** El dólar del mes del ICC, para decir la obra en dólares. */
  readonly arsPerUsd: number | null;
}) {
  const stored = useMemo(() => draftOf(settings), [settings]);
  const [draft, setDraft] = useState(stored);
  const [saving, startSaving] = useTransition();
  const [result, setResult] = useState<DealSettingsSaveResult | null>(null);
  const request = useMemo(() => requestOf(draft), [draft]);
  const dirty = !sameDraft(draft, stored);

  const change = (part: Partial<Draft>) => {
    setResult(null);
    setDraft((current) => ({ ...current, ...part }));
  };

  function save() {
    if (request === null) return;
    startSaving(async () => {
      try {
        setResult(
          await saveDealSettings({ baseRevision: revision, ...request }),
        );
      } catch {
        setResult("unavailable");
      }
    });
  }

  return (
    <DraftContext value={{ draft, change }}>
      <form
        className="flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <div className="grid items-start gap-4 lg:grid-cols-3">
          <Panel icon={TrendingUp} title="Negocios">
            <SettingRow field="annualReturn" lead />
            <BusinessToggles />
            <SettingRow field="parkingYield" />
          </Panel>
          <Panel icon={KeyRound} title="Renta">
            <SettingRow field="rentYield" lead />
            <SettingRow field="rentOccupancy" />
            <SettingRow field="rentExpenses" />
          </Panel>
          <Panel icon={Scale} title="Para decidir">
            <SettingRow field="almostWithin" />
            <SettingRow field="worksOverrun" />
            <SettingRow field="newWorksOverrun" />
            <SettingRow field="closingDiscount" />
          </Panel>
        </div>

        <div className="flex flex-col gap-3">
          <Group title="Obra y remodelación">
            <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
              <ScopeMatrix arsPerUsd={arsPerUsd} />
              <div className="flex flex-col gap-3">
                <SettingRow field="iccArsPerM2" />
                <IccMonth />
                <SettingRow field="worksNew" />
                <SettingRow field="demolition" />
              </div>
            </div>
          </Group>
          <Group title="Comprar y vender">
            <Rows fields={["buyCost", "sellCost", "commission"]} />
          </Group>
          <Group title="Desarrollar y ampliar">
            <Rows
              fields={[
                "developMonths",
                "expandMonths",
                "sellable",
                "softCosts",
                "newPremium",
              ]}
            />
          </Group>
          <Group title="Playa de cocheras">
            <Rows
              fields={[
                "parkingRentArs",
                "parkingSpaceM2",
                "parkingOccupancy",
                "parkingExpenses",
                "parkingGround",
                "parkingGate",
                "parkingRoof",
              ]}
            />
          </Group>
        </div>

        <div
          className={cn(
            "flex flex-wrap items-center gap-x-6 gap-y-3",
            dirty &&
              "sticky bottom-0 z-20 -mx-4 border-t bg-background px-4 py-3 md:-mx-6 md:px-6",
          )}
        >
          {dirty && request !== null ? (
            <Preview request={request} />
          ) : (
            <p role="status" className="text-sm text-muted-foreground">
              {dirty
                ? "Hay un número fuera de rango"
                : result === "recorded" || result === "unchanged"
                  ? SAVE_COPY[result]
                  : null}
            </p>
          )}
          {dirty ? (
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <span role="status" className="text-sm text-negative">
                {result === null ? null : SAVE_COPY[result]}
              </span>
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => {
                  setResult(null);
                  setDraft(stored);
                }}
              >
                Descartar
              </Button>
              <Button type="submit" disabled={saving || request === null}>
                {saving ? <Spinner data-icon="inline-start" /> : null}
                Guardar
              </Button>
            </div>
          ) : sameDraft(stored, PORTAL_DRAFT) ? null : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="ml-auto"
              onClick={() => change(PORTAL_DRAFT)}
            >
              <RotateCcw aria-hidden="true" />
              Todo como venía
            </Button>
          )}
        </div>
      </form>
    </DraftContext>
  );
}

function Panel({
  icon: Icon,
  title,
  children,
}: {
  readonly icon: LucideIcon;
  readonly title: string;
  readonly children: ReactNode;
}) {
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle as="h2" className="flex items-center gap-2">
          <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">{children}</CardContent>
    </Card>
  );
}

function Group({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}) {
  return <Fold summary={title}>{children}</Fold>;
}

function Rows({ fields }: { readonly fields: readonly DealParameterKey[] }) {
  return (
    <div className="grid gap-x-10 gap-y-3 md:grid-cols-2 xl:grid-cols-3">
      {fields.map((field) => (
        <SettingRow key={field} field={field} />
      ))}
    </div>
  );
}

function Source({ source }: { readonly source: ParameterSource }) {
  const links =
    source.kind === "published"
      ? [{ label: source.label, url: source.url }]
      : source.consulted;
  return (
    <>
      {source.kind === "published" ? null : <p>{source.rationale}</p>}
      {links.map(({ label, url }) => (
        <a
          key={url}
          href={url}
          target="_blank"
          rel="noreferrer noopener"
          className="underline underline-offset-4"
        >
          {label}
        </a>
      ))}
    </>
  );
}

function FieldInfo({
  field,
  title,
}: {
  readonly field: DealParameterKey;
  readonly title?: string;
}) {
  const { label, help } = SETTING_FIELDS[field];
  return (
    <InfoTip title={title ?? label}>
      <p className="text-foreground">{help}</p>
      <Source source={DEAL_PARAMETER_SPECS[field].source} />
    </InfoTip>
  );
}

/** El número de un campo, su error y volver al del portal si se cambió. */
function NumberInput({
  field,
  id,
  label,
  className,
  suffix = true,
}: {
  readonly field: DealParameterKey;
  readonly id: string;
  /** Sin rótulo a la vista, lo que lee un lector de pantalla. */
  readonly label?: string;
  readonly className?: string;
  readonly suffix?: boolean;
}) {
  const { draft, setText } = useDraft();
  const text = draft.texts[field];
  const invalid = parseSetting(field, text) === null;
  const unit = UNIT_SUFFIX[SETTING_FIELDS[field].unit];
  return (
    <span className={cn("relative block", className)}>
      <Input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        value={text}
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${id}-error` : undefined}
        onChange={(event) => setText(field, event.target.value)}
        className="numeric text-right"
        style={
          suffix ? { paddingRight: `${0.9 + unit.length * 0.5}rem` } : undefined
        }
      />
      {suffix ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-sm text-muted-foreground"
        >
          {unit}
        </span>
      ) : null}
    </span>
  );
}

/** Debajo del campo: fuera de rango, o volver al valor del portal. */
function FieldNote({
  field,
  id,
}: {
  readonly field: DealParameterKey;
  readonly id: string;
}) {
  const { draft, setText } = useDraft();
  const value = parseSetting(field, draft.texts[field]);
  if (value === null)
    return (
      <span id={`${id}-error`} className="numeric text-xs text-negative">
        {settingRange(field)}
      </span>
    );
  const portal = DEFAULT_DEAL_PARAMETERS[field];
  if (value === portal) return null;
  return (
    <button
      type="button"
      onClick={() => setText(field, settingText(field, portal))}
      className="numeric inline-flex w-fit items-center gap-1 rounded-sm text-xs text-info underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <RotateCcw aria-hidden="true" className="size-3" />
      <span className="sr-only">{SETTING_FIELDS[field].label}: volver a </span>
      {settingLabel(field, portal)}
    </button>
  );
}

function SettingRow({
  field,
  lead = false,
}: {
  readonly field: DealParameterKey;
  /** El número que manda en su grupo. */
  readonly lead?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-3">
      <div className={cn("flex min-w-0 flex-col", lead ? "pt-2" : "pt-1")}>
        <span className="flex items-center">
          <label htmlFor={id} className={cn("text-sm", lead && "font-medium")}>
            {SETTING_FIELDS[field].label}
          </label>
          <FieldInfo field={field} />
        </span>
        <FieldNote field={field} id={id} />
      </div>
      <NumberInput
        field={field}
        id={id}
        className={cn(
          "shrink-0",
          lead
            ? "w-28 [&_input]:h-10 [&_input]:text-lg [&_input]:font-semibold"
            : SETTING_FIELDS[field].unit === "arsPerM2"
              ? "w-40"
              : "w-34",
        )}
      />
    </div>
  );
}

/** Los negocios que se buscan: uno apagado no ordena ni decide. */
function BusinessToggles() {
  const { draft, change } = useDraft();
  return (
    <fieldset>
      <legend className="sr-only">Negocios que se buscan</legend>
      <div className="flex flex-wrap gap-2">
        {BUSINESS_KINDS.map((kind) => {
          const Icon = DEAL_KIND_ICONS[kind];
          const on = !draft.off.includes(kind);
          return (
            <label
              key={kind}
              className={cn(
                "flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-sm transition-colors select-none has-focus-visible:ring-3 has-focus-visible:ring-ring/50 motion-reduce:transition-none",
                on ? "bg-muted" : "text-muted-foreground line-through",
              )}
            >
              <input
                type="checkbox"
                checked={on}
                onChange={(event) =>
                  change({
                    off: event.target.checked
                      ? draft.off.filter((item) => item !== kind)
                      : [...draft.off, kind],
                  })
                }
                className="size-4 accent-primary outline-none"
              />
              <Icon aria-hidden="true" className="size-3.5" />
              {DEAL_KIND_LABELS[kind]}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Qué mes mide el ICC: con su dólar de cierre pasa a dólares. */
function IccMonth() {
  const { draft, change } = useDraft();
  const id = useId();
  const portal = DEFAULT_DEAL_PARAMETERS.iccMonth;
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col pt-1">
        <label htmlFor={id} className="text-sm">
          Mes del ICC
        </label>
        {draft.iccMonth === portal ? null : (
          <button
            type="button"
            onClick={() => change({ iccMonth: portal })}
            className="numeric inline-flex w-fit items-center gap-1 rounded-sm text-xs text-info underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <RotateCcw aria-hidden="true" className="size-3" />
            <span className="sr-only">Mes del ICC: volver a </span>
            {portal}
          </button>
        )}
      </div>
      <Input
        id={id}
        type="month"
        value={draft.iccMonth}
        onChange={(event) => change({ iccMonth: event.target.value })}
        className="numeric w-40 shrink-0"
      />
    </div>
  );
}

const SCOPE_FIELDS: Readonly<
  Record<
    RemodelScope,
    readonly [DealParameterKey, DealParameterKey, DealParameterKey]
  >
> = {
  finishes: ["worksFinishes", "liftFinishes", "monthsFinishes"],
  systems: ["worksSystems", "liftSystems", "monthsSystems"],
  full: ["worksFull", "liftFull", "monthsFull"],
};

const MATRIX_COLUMNS = ["Obra (× ICC)", "Suma (%)", "Meses"] as const;
const MATRIX_NAMES = [
  "Cuánto sale la obra",
  "Cuánto suma al vender",
  "Cuánto tarda",
] as const;

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

/** Las tres obras: cuánto salen, cuánto suman al vender y cuánto tardan. */
function ScopeMatrix({ arsPerUsd }: { readonly arsPerUsd: number | null }) {
  const id = useId();
  const { draft } = useDraft();
  const icc = parseSetting("iccArsPerM2", draft.texts.iccArsPerM2);
  const usdPerM2 = (field: DealParameterKey): string | null => {
    const times = parseSetting(field, draft.texts[field]);
    return times === null || icc === null || arsPerUsd === null
      ? null
      : `≈ ${integer.format((times * icc) / arsPerUsd)} USD/m²`;
  };
  return (
    <table className="h-fit w-full max-w-2xl table-fixed text-sm">
      <caption className="sr-only">Las tres obras de una remodelación</caption>
      <thead>
        <tr className="text-xs text-muted-foreground">
          <th scope="col" className="w-[28%] text-left font-normal">
            Remodelar
          </th>
          {MATRIX_COLUMNS.map((column, index) => (
            <th key={column} scope="col" className="pl-2 font-normal">
              <span className="flex items-center justify-end">
                {column}
                <FieldInfo
                  field={SCOPE_FIELDS.systems[index]}
                  title={MATRIX_NAMES[index]}
                />
              </span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {REMODEL_SCOPES.map((scope) => (
          <tr key={scope} className="align-top">
            <th scope="row" className="pt-3 text-left font-normal">
              {SCOPE_LABELS[scope]}
              <span className="numeric block text-xs text-muted-foreground">
                {usdPerM2(SCOPE_FIELDS[scope][0])}
              </span>
            </th>
            {SCOPE_FIELDS[scope].map((field) => {
              const cell = `${id}-${field}`;
              return (
                <td key={field} className="pt-2 pl-2">
                  <NumberInput
                    field={field}
                    id={cell}
                    label={SETTING_FIELDS[field].label}
                    suffix={false}
                  />
                  <span className="flex justify-end">
                    <FieldNote field={field} id={cell} />
                  </span>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Cuántas casas pasan y se negocian: hoy y con lo que hay escrito. */
function Preview({ request }: { readonly request: DealSettingsDraft }) {
  const key = JSON.stringify(request);
  const [answer, setAnswer] = useState<{
    readonly key: string;
    readonly preview: DealSettingsPreview;
  } | null>(null);

  useEffect(() => {
    let current = true;
    const timer = setTimeout(async () => {
      let preview: DealSettingsPreview;
      try {
        preview = await previewDealSettings(JSON.parse(key));
      } catch {
        preview = { state: "unavailable" };
      }
      if (current) setAnswer({ key, preview });
    }, PREVIEW_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [key]);

  const fresh = answer?.key === key;
  const preview = answer?.preview ?? null;
  return (
    <div
      role="status"
      aria-busy={!fresh}
      className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm"
    >
      {preview === null || preview.state !== "counted" ? (
        <span className="flex items-center gap-2 text-muted-foreground">
          {fresh ? null : <Spinner />}
          {!fresh
            ? "Contando…"
            : preview?.state === "open_month"
              ? SAVE_COPY.open_month
              : "No se pudo contar"}
        </span>
      ) : (
        <>
          <Counts
            label="Negocios"
            stale={!fresh}
            {...preview.readings.business}
          />
          <Counts label="Renta" stale={!fresh} {...preview.readings.rent} />
          {fresh ? null : <Spinner />}
        </>
      )}
    </div>
  );
}

function Counts({
  label,
  now,
  draft,
  stale,
}: {
  readonly label: string;
  readonly now: VerdictCounts;
  readonly draft: VerdictCounts;
  readonly stale: boolean;
}) {
  return (
    <span
      className={cn(
        "numeric flex items-center gap-x-3",
        stale && "text-muted-foreground",
      )}
    >
      <span className="font-medium">{label}</span>
      {(
        [
          ["passes", CircleCheck, "pasan", "text-positive"],
          ["almost", CircleAlert, "a negociar", "text-warning"],
        ] as const
      ).map(([verdict, Icon, name, tone]) => (
        <span key={verdict} className="flex items-center gap-1">
          <Icon aria-hidden="true" className={cn("size-4", tone)} />
          <span className="sr-only">{name}: </span>
          {now[verdict] === draft[verdict] ? null : (
            <span className="text-muted-foreground">
              {integer.format(now[verdict])} →
            </span>
          )}
          <span className="font-semibold">
            {integer.format(draft[verdict])}
          </span>
          <span aria-hidden="true" className="text-muted-foreground">
            {name}
          </span>
        </span>
      ))}
    </span>
  );
}
