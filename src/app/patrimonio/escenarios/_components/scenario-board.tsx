"use client";

import { useId, useState } from "react";

import { InfoTip } from "@/app/_components/info-tip";
import { PercentChange } from "@/app/_components/price-change";
import { pnlTone } from "@/app/_components/trading-format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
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
import {
  formatAmount,
  formatSignedAmount,
} from "@/modules/valuation/domain/display-format";
import {
  inBounds,
  runScenario,
  SCENARIO_BOUNDS,
  SCENARIO_KEYS,
  scenarioPresets,
  type ScenarioBook,
  type ScenarioField,
  type ScenarioKey,
  type ScenarioLine,
  type ScenarioNumbers,
  type ScenarioResult,
  type Shocks,
} from "@/modules/wealth/domain/wealth-scenarios";

const LABEL: Record<ScenarioKey, string> = {
  us_rates: "Suben las tasas de EE. UU.",
  country_risk: "Sube el riesgo país",
  dollar: "Salta el dólar",
  equity: "Caen las acciones",
  oil: "Cae el petróleo",
  default: "Un emisor no paga",
};

const FIELDS: readonly {
  readonly key: ScenarioField;
  readonly label: string;
  readonly unit: "puntos" | "%";
}[] = [
  { key: "usRates", label: "Tasa de EE. UU.", unit: "puntos" },
  { key: "countryRisk", label: "Riesgo país", unit: "puntos" },
  { key: "noteSpread", label: "Spread de las ON", unit: "puntos" },
  { key: "oilSpread", label: "Extra a petroleras", unit: "puntos" },
  { key: "dollarRise", label: "Suba del dólar", unit: "%" },
  { key: "inflationPass", label: "Pasa a precios", unit: "%" },
  { key: "worldEquity", label: "CEDEAR", unit: "%" },
  { key: "localEquity", label: "Acciones locales", unit: "%" },
];
/** Lo que define a cada escenario; el resto se puede sumar. */
const OWN: Record<ScenarioKey, readonly ScenarioField[]> = {
  us_rates: ["usRates"],
  country_risk: ["countryRisk", "noteSpread"],
  dollar: ["dollarRise", "inflationPass"],
  equity: ["worldEquity", "localEquity"],
  oil: ["oilSpread"],
  default: [],
};

const fixed = (value: number, scale: number) =>
  (Number(value.toFixed(scale)) + 0).toFixed(scale);
const usd = (value: number) => formatAmount(fixed(value, 0), { scale: 0 });
const rate = (value: number) => formatAmount(fixed(value, 1), { scale: 1 });

/** Lo que se está escribiendo; el cálculo usa sólo los números que se entienden. */
type Draft = {
  readonly numbers: Readonly<Record<ScenarioField, string>>;
  readonly defaulted: string | null;
};
const draftOf = ({ defaulted, ...numbers }: Shocks): Draft => ({
  numbers: Object.fromEntries(
    Object.entries(numbers).map(([key, value]) => [key, String(value)]),
  ) as Record<ScenarioField, string>,
  defaulted,
});
const valueOf = (draft: Draft, field: ScenarioField): number | null => {
  const text = draft.numbers[field].trim();
  const value = Number(text);
  return text !== "" && inBounds(field, value) ? value : null;
};
const shocksOf = (draft: Draft, preset: Shocks): Shocks => ({
  ...(Object.fromEntries(
    (Object.keys(SCENARIO_BOUNDS) as ScenarioField[]).map((field) => [
      field,
      valueOf(draft, field) ?? preset[field],
    ]),
  ) as ScenarioNumbers),
  defaulted: draft.defaulted,
});

function NumberField({
  field,
  label,
  unit,
  draft,
  onChange,
}: {
  readonly field: ScenarioField;
  readonly label: string;
  readonly unit: string;
  readonly draft: Draft;
  readonly onChange: (field: ScenarioField, value: string) => void;
}) {
  const id = useId();
  const [min, max] = SCENARIO_BOUNDS[field];
  const wrong = valueOf(draft, field) === null;
  return (
    <div className="flex w-40 flex-col gap-1.5 text-sm">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <span className="flex items-center gap-1.5">
        <Input
          id={id}
          type="number"
          step="any"
          min={min}
          max={max}
          value={draft.numbers[field]}
          aria-invalid={wrong || undefined}
          aria-describedby={`${id}-unit`}
          onChange={(event) => onChange(field, event.target.value)}
          className="numeric w-20"
        />
        <span id={`${id}-unit`} className="text-xs text-muted-foreground">
          {wrong ? `De ${min} a ${max}` : unit}
        </span>
      </span>
    </div>
  );
}

/** Los seis juntos: la barra vive en la celda, así la tabla es su equivalente. */
function Overview({
  rows,
  selected,
  onSelect,
}: {
  readonly rows: readonly {
    readonly key: ScenarioKey;
    readonly edited: boolean;
    readonly result: ScenarioResult;
  }[];
  readonly selected: ScenarioKey;
  readonly onSelect: (key: ScenarioKey) => void;
}) {
  const widest = Math.max(
    ...rows.map(({ result }) => Math.abs(result.changePercent)),
    0.01,
  );
  return (
    <Table containerLabel="Los seis escenarios">
      <TableCaption className="sr-only">
        Cuánto cambia la cartera en cada escenario, en porcentaje y en dólares
        MEP
      </TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col" className="pl-0">
            Escenario
          </TableHead>
          <TableHead scope="col" className="text-right">
            Cambio
          </TableHead>
          <TableHead scope="col" className="text-right">
            US$
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ key, edited, result }) => {
          const still = result.lines.length === 0;
          return (
            <TableRow
              key={key}
              data-state={key === selected ? "selected" : undefined}
            >
              <th
                scope="row"
                className="w-full min-w-36 py-2 pr-2 text-left font-normal whitespace-normal"
              >
                <button
                  type="button"
                  aria-pressed={key === selected}
                  onClick={() => onSelect(key)}
                  className={cn(
                    "min-h-6 rounded-sm text-left underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50",
                    key === selected && "font-medium text-primary",
                  )}
                >
                  {LABEL[key]}
                </button>
                {edited ? (
                  <span className="text-xs text-muted-foreground">
                    {" "}
                    · editado
                  </span>
                ) : null}
                <span
                  aria-hidden="true"
                  className="mt-1 block h-1.5 rounded-full bg-muted"
                >
                  <span
                    className={cn(
                      "block h-full rounded-full",
                      result.changePercent < 0
                        ? "bg-negative-fill"
                        : "bg-positive-fill",
                    )}
                    style={{
                      width: `${(Math.abs(result.changePercent) / widest) * 100}%`,
                    }}
                  />
                </span>
              </th>
              <TableCell className="text-right">
                {still ? (
                  <span className="text-muted-foreground">No la toca</span>
                ) : (
                  <PercentChange value={fixed(result.changePercent, 2)} />
                )}
              </TableCell>
              <TableCell className="numeric text-right">
                {still
                  ? "—"
                  : formatSignedAmount(fixed(result.changeUsd, 0), {
                      scale: 0,
                    })}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function detailOf(line: ScenarioLine): string {
  if (line.defaulted === "on_claim") return "Recupero sobre lo que debe";
  if (line.defaulted === "on_price") return "Recupero sobre su valor de hoy";
  return line.yields === null
    ? line.name
    : `Rinde ${rate(line.yields.from)} → ${rate(line.yields.to)} %`;
}

function Lines({ lines }: { readonly lines: readonly ScenarioLine[] }) {
  return (
    <Table containerLabel="Cambio por tenencia">
      <TableCaption className="sr-only">
        Cambio por tenencia, en dólares MEP, de lo que más pierde a lo que más
        gana
      </TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col" className="pl-0">
            Tenencia
          </TableHead>
          <TableHead scope="col" className="hidden text-right sm:table-cell">
            Hoy, US$
          </TableHead>
          <TableHead scope="col" className="hidden text-right sm:table-cell">
            Quedaría, US$
          </TableHead>
          <TableHead scope="col" className="text-right">
            Cambio, US$
          </TableHead>
          <TableHead scope="col" className="text-right">
            %
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {lines.map((line) => {
          const change = fixed(line.afterUsd - line.beforeUsd, 0);
          return (
            <TableRow key={line.key}>
              <th
                scope="row"
                className="py-2 pr-2 text-left font-medium whitespace-normal"
              >
                {line.symbol}
                <span className="block text-xs font-normal text-muted-foreground">
                  {detailOf(line)}
                </span>
              </th>
              <TableCell className="numeric hidden text-right sm:table-cell">
                {usd(line.beforeUsd)}
              </TableCell>
              <TableCell className="numeric hidden text-right sm:table-cell">
                {usd(line.afterUsd)}
              </TableCell>
              <TableCell
                className={cn(
                  "numeric text-right font-medium",
                  pnlTone(change),
                )}
              >
                {formatSignedAmount(change, { scale: 0 })}
              </TableCell>
              <TableCell className="numeric text-right">
                {formatSignedAmount(fixed(line.changePercent, 1), { scale: 1 })}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

/**
 * Los escenarios sobre la cartera guardada. Se recalcula acá al escribir: no viaja
 * ningún supuesto ni queda guardado.
 */
export function ScenarioBoard({ book }: { readonly book: ScenarioBook }) {
  const id = useId();
  const presets = scenarioPresets(book);
  const [selected, setSelected] = useState<ScenarioKey>("us_rates");
  const [drafts, setDrafts] = useState<
    Readonly<Partial<Record<ScenarioKey, Draft>>>
  >({});
  const rows = SCENARIO_KEYS.map((key) => {
    const draft = drafts[key];
    return {
      key,
      edited: draft !== undefined,
      result: runScenario(
        book,
        draft === undefined ? presets[key] : shocksOf(draft, presets[key]),
      ),
    };
  });
  const { result, edited } = rows.find(({ key }) => key === selected)!;
  const draft = drafts[selected] ?? draftOf(presets[selected]);
  const edit = (next: Draft) =>
    setDrafts((last) => ({ ...last, [selected]: next }));
  const setNumber = (field: ScenarioField, value: string) =>
    edit({ ...draft, numbers: { ...draft.numbers, [field]: value } });
  const own = FIELDS.filter(({ key }) => OWN[selected].includes(key));
  const others = FIELDS.filter(({ key }) => !OWN[selected].includes(key));
  const moved = new Set(result.lines.map(({ key }) => key));
  const still = book.assets.filter(
    ({ key, reaction }) => reaction.kind === "still" && !moved.has(key),
  );
  const funds = book.assets.filter(({ currencyOnly }) => currencyOnly);

  const debtorField =
    book.debtors.length === 0 ? (
      selected === "default" ? (
        <p className="text-sm text-muted-foreground">
          No hay bonos ni ON con un emisor conocido.
        </p>
      ) : null
    ) : (
      <>
        <div className="flex w-64 max-w-full flex-col gap-1.5 text-sm">
          <label htmlFor={`${id}-debtor`} className="font-medium">
            No paga
          </label>
          <NativeSelect
            id={`${id}-debtor`}
            value={draft.defaulted ?? ""}
            onChange={(event) =>
              edit({ ...draft, defaulted: event.target.value || null })
            }
          >
            <option value="">Nadie</option>
            {book.debtors.map((debtor) => (
              <option key={debtor.name} value={debtor.name}>
                {debtor.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <NumberField
          field="recovery"
          label="Recupero de la deuda"
          unit="%"
          draft={draft}
          onChange={setNumber}
        />
      </>
    );
  const numberFields = (fields: typeof FIELDS) =>
    fields.map(({ key, label, unit }) => (
      <NumberField
        key={key}
        field={key}
        label={label}
        unit={unit}
        draft={draft}
        onChange={setNumber}
      />
    ));

  return (
    <>
      <Card>
        <CardHeader className="border-b">
          <CardTitle as="h2" className="flex items-center gap-0.5">
            Qué pasa si…
            <InfoTip title="Cómo leerlo" wide>
              <p>
                Es la cartera de hoy con otros supuestos, en dólares MEP. Los
                números de entrada son redondos, para probar:{" "}
                <strong>no son un pronóstico</strong>.
              </p>
              <p>
                <strong>Bonos y ON en dólares</strong>: se descuenta de nuevo
                cada pago. La tasa y el spread se suman una sola vez.
              </p>
              <p>
                <strong>Pesos</strong>: pierden lo que sube el dólar. El CER
                recupera la parte que pasa a precios.
              </p>
              <p>
                <strong>Acciones</strong>: la caída es la que se escribe, en
                dólares. El petróleo mueve sólo las ON de petroleras.
              </p>
              <p>
                No se mueven las tasas en pesos, ni un escenario arrastra a
                otro: para juntarlos, usá «Combinar».
              </p>
            </InfoTip>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Overview rows={rows} selected={selected} onSelect={setSelected} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b">
          <CardTitle as="h2">{LABEL[selected]}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
              {selected === "default" ? debtorField : numberFields(own)}
              {edited ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setDrafts((last) => ({ ...last, [selected]: undefined }))
                  }
                >
                  Volver al original
                </Button>
              ) : null}
            </div>
            <details key={selected} className="text-sm">
              <summary className="w-fit cursor-pointer rounded-sm font-medium text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                Combinar con otro cambio
              </summary>
              <div className="flex flex-wrap items-end gap-x-4 gap-y-3 pt-3">
                {numberFields(others)}
                {selected === "default" ? null : debtorField}
              </div>
            </details>
          </div>

          <p
            role="status"
            className="flex flex-wrap items-baseline gap-x-3 gap-y-1"
          >
            <span className="numeric text-2xl font-semibold">
              US$ {usd(result.afterUsd)}
            </span>
            <PercentChange value={fixed(result.changePercent, 2)} />
            <span className="text-sm text-muted-foreground">
              Hoy US$ {usd(result.beforeUsd)}
            </span>
          </p>

          {result.lines.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nada de la cartera se mueve con esto.
            </p>
          ) : (
            <Lines lines={result.lines} />
          )}

          {still.length === 0 && funds.length === 0 ? null : (
            <ul className="flex flex-col gap-1 text-sm">
              {still.length === 0 ? null : (
                <li className="text-warning">
                  Quedan igual por falta de datos:{" "}
                  {still.map(({ symbol }) => symbol).join(", ")}.
                </li>
              )}
              {funds.length === 0 ? null : (
                <li className="text-muted-foreground">
                  Fondos, sólo se mueven con su moneda:{" "}
                  {funds.map(({ symbol }) => symbol).join(", ")}.
                </li>
              )}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}
