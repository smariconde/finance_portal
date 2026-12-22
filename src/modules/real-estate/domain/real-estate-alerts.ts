import type { BestUseKind } from "./best-use";
import { marginHeadline, type ListingVerdict } from "./best-use-verdict";
import type { ListingCurrency, PropertyType } from "./listing-capture";
import { PROPERTY_TYPE_LABELS } from "./listing-view";

/**
 * Lo que cambió entre dos corridas de evaluación, escrito como **un** mensaje
 * (`real-estate-alerts-1.0.0`, `F15-04`, ADR 0092). Se compara la corrida
 * nueva con la última que ya se avisó —no con la anterior—, así una corrida
 * cuyo envío falló no pierde lo suyo y repetir un barrido no repite nada: la
 * base se mueve sólo cuando el mensaje salió o no había nada que decir.
 *
 * Qué se dice, en este orden:
 * - lo que **entró** en «pasa» o en «casi» (también lo que subió de «casi» a
 *   «pasa»), con su negocio y hasta dónde cierra;
 * - lo que entró en cada **tesis** del owner;
 * - las **bajas de precio** de lo que el owner sigue y de los candidatos, en la
 *   misma moneda;
 * - lo que el owner **sigue y ya no está**.
 *
 * Nada más: lo que deja de pasar no se avisa (se ve al abrir la lista), y sin
 * novedades no hay mensaje.
 */
export const REAL_ESTATE_ALERTS_VERSION = "real-estate-alerts-1.0.0";

/** Lo que el aviso necesita de una casa: lo poco que la corrida guarda. */
export type AlertUnit = {
  /** El aviso principal: el enlace va a su ficha. */
  readonly key: string;
  readonly propertyType: PropertyType;
  readonly barrio: string | null;
  readonly address: string | null;
  readonly verdict: ListingVerdict;
  readonly bestKind: BestUseKind | null;
  /** `(máximo estricto − precio) / precio` del mejor negocio. */
  readonly margin: number | null;
  /** Precio pedido con su moneda, como lo publica el aviso. */
  readonly price: {
    readonly amount: number;
    readonly currency: ListingCurrency;
  } | null;
  /** El owner la sigue (cartera, sin descartes ni compradas). */
  readonly followed: boolean;
  /** La cartera dice que se dio de baja. */
  readonly removed: boolean;
};

export type AlertThesis = {
  readonly name: string;
  /** Las casas que pasan o casi pasan la tesis, por clave de unidad. */
  readonly units: readonly string[];
};

/** El estado que se compara: candidatos, seguidas y tesis. */
export type AlertSnapshot = {
  readonly version: typeof REAL_ESTATE_ALERTS_VERSION;
  readonly units: Readonly<Record<string, AlertUnit>>;
  readonly theses: Readonly<Record<string, AlertThesis>>;
};

export type AlertLine =
  | {
      readonly kind: "entered";
      readonly unitKey: string;
      readonly unit: AlertUnit;
      /** De dónde venía: `null` si no era candidata. */
      readonly from: "almost" | null;
    }
  | {
      readonly kind: "thesis";
      readonly thesisId: string;
      readonly thesis: string;
      readonly unitKey: string;
      readonly unit: AlertUnit;
    }
  | {
      readonly kind: "price_cut";
      readonly unitKey: string;
      readonly unit: AlertUnit;
      readonly from: number;
      readonly to: number;
    }
  | {
      readonly kind: "gone";
      readonly unitKey: string;
      readonly unit: AlertUnit;
    };

export type AlertDiff = {
  readonly lines: readonly AlertLine[];
};

function isCandidate(verdict: ListingVerdict): boolean {
  return verdict === "passes" || verdict === "almost";
}

function byMargin(
  a: { readonly unit: AlertUnit },
  b: { readonly unit: AlertUnit },
): number {
  return (b.unit.margin ?? -Infinity) - (a.unit.margin ?? -Infinity);
}

/** Las novedades de `current` contra la última base avisada. */
export function diffAlerts(
  baseline: AlertSnapshot,
  current: AlertSnapshot,
): AlertDiff {
  const entered: Extract<AlertLine, { kind: "entered" }>[] = [];
  const cuts: Extract<AlertLine, { kind: "price_cut" }>[] = [];
  const gone: Extract<AlertLine, { kind: "gone" }>[] = [];
  const thesis: Extract<AlertLine, { kind: "thesis" }>[] = [];

  for (const [unitKey, unit] of Object.entries(current.units)) {
    const before = baseline.units[unitKey] ?? null;

    if (
      isCandidate(unit.verdict) &&
      !unit.removed &&
      (before === null ||
        !isCandidate(before.verdict) ||
        (before.verdict === "almost" && unit.verdict === "passes"))
    )
      entered.push({
        kind: "entered",
        unitKey,
        unit,
        from: before?.verdict === "almost" ? "almost" : null,
      });

    if (
      before !== null &&
      (unit.followed || isCandidate(unit.verdict)) &&
      !unit.removed &&
      unit.price !== null &&
      before.price !== null &&
      unit.price.currency === before.price.currency &&
      unit.price.amount < before.price.amount
    )
      cuts.push({
        kind: "price_cut",
        unitKey,
        unit,
        from: before.price.amount,
        to: unit.price.amount,
      });

    if (unit.followed && unit.removed && before !== null && !before.removed)
      gone.push({ kind: "gone", unitKey, unit });
  }

  for (const [thesisId, reading] of Object.entries(current.theses)) {
    const before = new Set(baseline.theses[thesisId]?.units ?? []);
    for (const unitKey of reading.units) {
      const unit = current.units[unitKey];
      if (before.has(unitKey) || unit === undefined || unit.removed) continue;
      thesis.push({
        kind: "thesis",
        thesisId,
        thesis: reading.name,
        unitKey,
        unit,
      });
    }
  }

  entered.sort(
    (a, b) =>
      Number(b.unit.verdict === "passes") -
        Number(a.unit.verdict === "passes") || byMargin(a, b),
  );
  thesis.sort(
    (a, b) => a.thesis.localeCompare(b.thesis, "es") || byMargin(a, b),
  );
  cuts.sort((a, b) => a.to / a.from - b.to / b.from);

  return { lines: [...entered, ...thesis, ...cuts, ...gone] };
}

/** Lo que el mensaje necesita además de las líneas. */
export type AlertMessageContext = {
  /** `https://…` de Production, o `null`: sin él las líneas no llevan enlace. */
  readonly baseUrl: string | null;
  /** El corte de la corrida, para el encabezado. */
  readonly evaluatedAt: string;
};

/** Los nombres de los negocios como los dice la tarjeta. */
const KIND_LABELS: Readonly<Record<BestUseKind, string>> = {
  flip: "Flip",
  develop: "Desarrollo",
  expand: "Ampliar",
  parking: "Playa",
};

/** Telegram corta en 4.096 caracteres; se deja aire para el cierre. */
export const ALERT_MESSAGE_MAX_CHARS = 3800;
/** Líneas por sección antes de «y N más». */
export const ALERT_SECTION_MAX_LINES = 8;

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

function money(amount: number, currency: ListingCurrency): string {
  return `${currency === "USD" ? "US$" : "$"} ${integer.format(amount)}`;
}

function percent(fraction: number): string {
  return `${fraction > 0 ? "+" : fraction < 0 ? "−" : ""}${integer.format(Math.abs(fraction) * 100)} %`;
}

/** `dd/mm hh:mm` en Buenos Aires (UTC−3 todo el año). */
function stamp(instant: string): string {
  const local = new Date(Date.parse(instant) - 3 * 60 * 60 * 1000);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(local.getUTCDate())}/${pad(local.getUTCMonth() + 1)} ${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}`;
}

function place(unit: AlertUnit, context: AlertMessageContext): string {
  const label = escapeHtml(
    [unit.address, unit.barrio].filter((part) => part !== null).join(", ") ||
      PROPERTY_TYPE_LABELS[unit.propertyType],
  );
  if (context.baseUrl === null) return label;
  const href = `${context.baseUrl}/inmuebles/${encodeURIComponent(unit.key)}`;
  return `<a href="${escapeHtml(href)}">${label}</a>`;
}

function business(unit: AlertUnit): string {
  const kind = unit.bestKind === null ? null : KIND_LABELS[unit.bestKind];
  const margin =
    unit.margin === null ? null : marginHeadline(unit.margin).toLowerCase();
  return [kind, margin].filter((part) => part !== null).join(" · ");
}

function priceText(unit: AlertUnit): string | null {
  return unit.price === null
    ? null
    : money(unit.price.amount, unit.price.currency);
}

function lineText(line: AlertLine, context: AlertMessageContext): string {
  const where = place(line.unit, context);
  switch (line.kind) {
    case "entered":
    case "thesis":
      return [business(line.unit), priceText(line.unit), where]
        .filter((part) => part !== null && part.length > 0)
        .join(" · ");
    case "price_cut":
      return [
        `${money(line.from, line.unit.price!.currency)} → ${money(line.to, line.unit.price!.currency)} (${percent(line.to / line.from - 1)})`,
        line.unit.followed ? "la seguís" : null,
        where,
      ]
        .filter((part) => part !== null)
        .join(" · ");
    case "gone":
      return where;
  }
}

type Section = { readonly title: string; readonly lines: readonly string[] };

function sectionsOf(
  diff: AlertDiff,
  context: AlertMessageContext,
): readonly Section[] {
  const sections: Section[] = [];
  const of = <K extends AlertLine["kind"]>(kind: K) =>
    diff.lines.filter(
      (line): line is Extract<AlertLine, { kind: K }> => line.kind === kind,
    );

  const entered = of("entered");
  const passes = entered.filter((line) => line.unit.verdict === "passes");
  const almost = entered.filter((line) => line.unit.verdict === "almost");
  if (passes.length > 0)
    sections.push({
      title: `✅ Pasan (${passes.length})`,
      lines: passes.map(
        (line) =>
          `${line.from === "almost" ? "⬆️ " : ""}${lineText(line, context)}`,
      ),
    });
  if (almost.length > 0)
    sections.push({
      title: `🟡 Casi (${almost.length})`,
      lines: almost.map((line) => lineText(line, context)),
    });

  const theses = new Map<string, Extract<AlertLine, { kind: "thesis" }>[]>();
  for (const line of of("thesis"))
    theses.set(line.thesisId, [...(theses.get(line.thesisId) ?? []), line]);
  for (const lines of theses.values())
    sections.push({
      title: `📌 ${escapeHtml(lines[0].thesis)} (${lines.length})`,
      lines: lines.map((line) => lineText(line, context)),
    });

  const cuts = of("price_cut");
  if (cuts.length > 0)
    sections.push({
      title: `📉 Bajaron (${cuts.length})`,
      lines: cuts.map((line) => lineText(line, context)),
    });

  const gone = of("gone");
  if (gone.length > 0)
    sections.push({
      title: `🚫 Ya no están (${gone.length})`,
      lines: gone.map((line) => lineText(line, context)),
    });

  return sections;
}

function render(
  header: string,
  sections: readonly Section[],
  perSection: number,
): string {
  return [
    header,
    ...sections.map((section) => {
      const shown = section.lines.slice(0, perSection);
      const rest = section.lines.length - shown.length;
      return [
        `<b>${section.title}</b>`,
        ...shown.map((line) => `• ${line}`),
        ...(rest > 0 ? [`… y ${rest} más`] : []),
      ].join("\n");
    }),
  ].join("\n\n");
}

/**
 * El mensaje en HTML de Telegram, o `null` sin novedades. Nunca pasa de
 * `ALERT_MESSAGE_MAX_CHARS`: si no entra, cada sección muestra menos líneas y
 * dice cuántas quedaron afuera; nunca corta una línea por la mitad.
 */
export function alertMessage(
  diff: AlertDiff,
  context: AlertMessageContext,
): string | null {
  if (diff.lines.length === 0) return null;
  const sections = sectionsOf(diff, context);
  const list =
    context.baseUrl === null
      ? "🏠 Inmuebles"
      : `🏠 <a href="${escapeHtml(`${context.baseUrl}/inmuebles`)}">Inmuebles</a>`;
  const header = `${list} · ${stamp(context.evaluatedAt)}`;
  for (
    let perSection = ALERT_SECTION_MAX_LINES;
    perSection >= 0;
    perSection -= 1
  ) {
    const text = render(header, sections, perSection);
    if (text.length <= ALERT_MESSAGE_MAX_CHARS) return text;
  }
  // Sólo títulos y todavía no entra: demasiadas tesis. Se corta por sección.
  const titles: string[] = [header];
  for (const section of sections) {
    const next = [...titles, `<b>${section.title}</b>`].join("\n\n");
    if (next.length > ALERT_MESSAGE_MAX_CHARS - 40) break;
    titles.push(`<b>${section.title}</b>`);
  }
  return [...titles, "… y más en el portal"].join("\n\n");
}

/**
 * El primer mensaje, cuando todavía no hay base: no lista nada (sería la
 * lista entera), dice cuántas pasan y casi pasan para confirmar que llega.
 */
export function baselineMessage(
  snapshot: AlertSnapshot,
  context: AlertMessageContext,
): string {
  const units = Object.values(snapshot.units);
  const passes = units.filter((unit) => unit.verdict === "passes").length;
  const almost = units.filter((unit) => unit.verdict === "almost").length;
  const followed = units.filter((unit) => unit.followed).length;
  const list =
    context.baseUrl === null
      ? "🏠 Inmuebles"
      : `🏠 <a href="${escapeHtml(`${context.baseUrl}/inmuebles`)}">Inmuebles</a>`;
  return [
    `${list} · ${stamp(context.evaluatedAt)}`,
    "Alertas activas. Desde el próximo barrido llega lo que cambie.",
    `✅ ${passes} pasan · 🟡 ${almost} casi · 👁 ${followed} seguidas`,
  ].join("\n");
}
