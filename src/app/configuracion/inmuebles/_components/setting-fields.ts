import {
  DEAL_KIND_LABELS,
  THESIS_DEAL_KIND_LABELS,
} from "@/app/inmuebles/_components/portfolio-labels";
import { PROPERTY_TYPE_LABELS } from "@/modules/real-estate/domain/listing-view";
import type { ThesisDefinition } from "@/modules/real-estate/domain/real-estate-thesis";
import { BUSINESS_KINDS } from "@/modules/real-estate/domain/deal-kinds";
import {
  SETTING_FIELDS,
  UNIT_SUFFIX,
  type SettingUnit,
} from "@/modules/real-estate/domain/deal-setting-fields";
import {
  DEAL_PARAMETER_KEYS,
  DEAL_PARAMETER_SPECS,
  dealParameters,
  type DealParameterKey,
  type DealSettings,
} from "@/modules/real-estate/domain/deal-settings";

export { SETTING_FIELDS, UNIT_SUFFIX, type SettingUnit };

const number = new Intl.NumberFormat("es-AR", {
  maximumFractionDigits: 4,
});

/** El número como se escribe en su campo, sin la unidad. */
export function settingText(key: DealParameterKey, value: number): string {
  return number.format(
    SETTING_FIELDS[key].unit === "percent"
      ? Number((value * 100).toFixed(4))
      : value,
  );
}

/** El mismo número para leer, con su unidad. */
export function settingLabel(key: DealParameterKey, value: number): string {
  return `${settingText(key, value)} ${UNIT_SUFFIX[SETTING_FIELDS[key].unit]}`;
}

/** «1.066.368,8», «3,5» o «3.5»: el punto separa miles sólo de a tres cifras. */
const THOUSANDS = /^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/u;
const PLAIN = /^\d+(?:[.,]\d+)?$/u;

/** Lo que el owner escribió, o `null` si no es un número dentro de su rango. */
export function parseSetting(
  key: DealParameterKey,
  text: string,
): number | null {
  const trimmed = text.trim();
  const normal = THOUSANDS.test(trimmed)
    ? trimmed.replaceAll(".", "").replace(",", ".")
    : PLAIN.test(trimmed)
      ? trimmed.replace(",", ".")
      : null;
  if (normal === null) return null;
  const written = Number(normal);
  const value =
    SETTING_FIELDS[key].unit === "percent"
      ? Number((written / 100).toFixed(6))
      : written;
  const { min, max } = DEAL_PARAMETER_SPECS[key];
  return value >= min && value <= max ? value : null;
}

export function settingRange(key: DealParameterKey): string {
  const { min, max } = DEAL_PARAMETER_SPECS[key];
  return `Entre ${settingText(key, min)} y ${settingLabel(key, max)}`;
}

export type SettingChange = {
  readonly label: string;
  readonly from: string;
  readonly to: string;
};

/** Qué cambió entre dos revisiones, para el historial. */
export function settingChanges(
  before: DealSettings,
  after: DealSettings,
): readonly SettingChange[] {
  const from = dealParameters(before);
  const to = dealParameters(after);
  const changes: SettingChange[] = DEAL_PARAMETER_KEYS.filter(
    (key) => from[key] !== to[key],
  ).map((key) => ({
    label: SETTING_FIELDS[key].label,
    from: settingLabel(key, from[key]),
    to: settingLabel(key, to[key]),
  }));
  if (from.iccMonth !== to.iccMonth)
    changes.push({
      label: "Mes del ICC",
      from: from.iccMonth,
      to: to.iccMonth,
    });
  const state = (on: boolean) => (on ? "sí" : "no");
  for (const kind of BUSINESS_KINDS) {
    const [was, is] = [from, to].map((p) => p.businesses.includes(kind));
    if (was !== is)
      changes.push({
        label: DEAL_KIND_LABELS[kind],
        from: state(was),
        to: state(is),
      });
  }
  return changes;
}

const usd = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

function thesisValue(key: keyof ThesisDefinition, value: unknown): string {
  switch (key) {
    case "dealKind":
      return THESIS_DEAL_KIND_LABELS[value as ThesisDefinition["dealKind"]];
    case "barrios":
      return (value as readonly string[]).join(", ");
    case "propertyTypes":
      return (value as ThesisDefinition["propertyTypes"])
        .map((type) => PROPERTY_TYPE_LABELS[type])
        .join(", ");
    case "priceMinUsd":
    case "priceMaxUsd":
      return value === null
        ? "sin límite"
        : `USD ${usd.format(value as number)}`;
    case "almostWithin":
      return `${number.format(Number(((value as number) * 100).toFixed(2)))} %`;
    case "includeNeighbors":
    case "archived":
      return value ? "sí" : "no";
    default:
      return String(value);
  }
}

const THESIS_FIELD_LABELS: Readonly<Record<keyof ThesisDefinition, string>> = {
  name: "Nombre",
  dealKind: "Caso",
  barrios: "Barrios",
  includeNeighbors: "Con vecinos",
  propertyTypes: "Tipos",
  priceMinUsd: "Desde",
  priceMaxUsd: "Hasta",
  almostWithin: "Casi pasa",
  archived: "Archivada",
};

/** Qué cambió entre dos revisiones de una tesis; sin la anterior, todo. */
export function thesisChanges(
  before: ThesisDefinition | null,
  after: ThesisDefinition,
): readonly SettingChange[] {
  return (Object.keys(THESIS_FIELD_LABELS) as (keyof ThesisDefinition)[])
    .filter(
      (key) =>
        before === null ||
        JSON.stringify(before[key]) !== JSON.stringify(after[key]),
    )
    .filter((key) => before !== null || key !== "archived" || after.archived)
    .map((key) => ({
      label: THESIS_FIELD_LABELS[key],
      from: before === null ? "—" : thesisValue(key, before[key]),
      to: thesisValue(key, after[key]),
    }));
}
