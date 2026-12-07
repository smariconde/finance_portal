import type { DealGap, DevelopCase, FlipCase, LiveInCase } from "./deal-cases";
import type { ExpandCase } from "./deal-expand";
import type { ParkingCase } from "./deal-parking";
import type { PropertyType } from "./listing-capture";

/**
 * Todos los casos del mercado en una vista (`deals-summary-1.2.0`, `F13-08`):
 * cada caso ordenado por su cifra, para no abrir aviso por aviso.
 *
 * - **Vivir:** la diferencia del alcance sugerido sobre lo que cuesta comprarla
 *   terminada, de la más negativa (remodelar sale menos) a la más positiva.
 * - **Flip:** el margen anual, de mayor a menor; sin margen anual, al final.
 * - **Desarrollo:** la oferta máxima sobre el precio pedido, de mayor a menor.
 * - **Ampliar** (`1.1.0`, `F13-22`): el precio máximo sobre el pedido, igual.
 * - **Cochera** (`1.2.0`, `F13-24`): igual que ampliar.
 *
 * Un aviso que pide menos de la mitad del p25 de su banda suele ser un error
 * de carga y llenaría el principio de cada orden: queda afuera salvo que se
 * pida verlo, y se cuenta. Empates por clave. Ordena; no recomienda.
 */
export const DEALS_SUMMARY_VERSION = "deals-summary-1.2.0";

export const DEAL_KINDS = [
  "livein",
  "flip",
  "develop",
  "expand",
  "parking",
] as const;
export type DealKind = (typeof DEAL_KINDS)[number];

export type DealRow = {
  readonly key: string;
  readonly propertyType: PropertyType;
  readonly barrio: string | null;
  readonly priceUsd: number | null;
  readonly farBelowBand: boolean;
  readonly liveIn: LiveInCase;
  readonly flip: FlipCase;
  readonly develop: DevelopCase;
  readonly expand: ExpandCase;
  readonly parking: ParkingCase;
};

type Computed<T> = Extract<T, { status: "computed" }>;
type ComputedDeal = Computed<
  LiveInCase | FlipCase | DevelopCase | ExpandCase | ParkingCase
>;

export type RankedDeal<K extends DealKind> = {
  readonly row: DealRow;
  readonly result: K extends "livein"
    ? Computed<LiveInCase>
    : K extends "flip"
      ? Computed<FlipCase>
      : K extends "expand"
        ? Computed<ExpandCase>
        : K extends "parking"
          ? Computed<ParkingCase>
          : Computed<DevelopCase>;
  /** La cifra que ordena; `null` sólo en un flip sin margen anual. */
  readonly score: number | null;
};

export type DealSummary<K extends DealKind> = {
  readonly version: typeof DEALS_SUMMARY_VERSION;
  readonly kind: K;
  readonly ranked: readonly RankedDeal<K>[];
  /** Cuántos dan a favor: remodelar sale menos, ganancia, oferta ≥ precio. */
  readonly favorable: number;
  /** Calculados pero fuera del orden por precio a revisar. */
  readonly hiddenFarBelow: number;
  /** Lo que no se calculó, por motivo; `not_applicable` no se cuenta. */
  readonly gaps: Readonly<Partial<Record<DealGap, number>>>;
};

function resultOf(row: DealRow, kind: DealKind) {
  return kind === "livein"
    ? row.liveIn
    : kind === "flip"
      ? row.flip
      : kind === "expand"
        ? row.expand
        : kind === "parking"
          ? row.parking
          : row.develop;
}

function scoreOf(
  kind: DealKind,
  row: DealRow,
  result: ComputedDeal,
): number | null {
  if (kind === "livein") {
    const live = result as Computed<LiveInCase>;
    const scope = live.scopes.find((s) => s.scope === live.defaultScope)!;
    return scope.alternativeUsd > 0
      ? scope.differenceUsd / scope.alternativeUsd
      : null;
  }
  if (kind === "flip") return (result as Computed<FlipCase>).annualMargin;
  const price = row.priceUsd;
  if (kind === "expand" || kind === "parking")
    return price !== null && price > 0
      ? (result as Computed<ExpandCase | ParkingCase>).maxPurchaseUsd / price
      : null;
  return price !== null && price > 0
    ? (result as Computed<DevelopCase>).maxOfferUsd / price
    : null;
}

function isFavorable(
  kind: DealKind,
  row: DealRow,
  result: ComputedDeal,
): boolean {
  if (kind === "livein") {
    const live = result as Computed<LiveInCase>;
    return (
      live.scopes.find((s) => s.scope === live.defaultScope)!.differenceUsd < 0
    );
  }
  if (kind === "flip") return (result as Computed<FlipCase>).profitUsd > 0;
  if (kind === "expand" || kind === "parking")
    return (
      row.priceUsd !== null &&
      (result as Computed<ExpandCase | ParkingCase>).maxPurchaseUsd >=
        row.priceUsd
    );
  return (
    row.priceUsd !== null &&
    (result as Computed<DevelopCase>).maxOfferUsd >= row.priceUsd
  );
}

export function summarizeDeals<K extends DealKind>(input: {
  readonly kind: K;
  readonly rows: readonly DealRow[];
  readonly includeFarBelow: boolean;
}): DealSummary<K> {
  const { kind } = input;
  const ranked: RankedDeal<K>[] = [];
  const gaps: Partial<Record<DealGap, number>> = {};
  let favorable = 0;
  let hiddenFarBelow = 0;
  for (const row of input.rows) {
    const result = resultOf(row, kind);
    if (result.status === "unavailable") {
      for (const gap of result.gaps)
        if (gap !== "not_applicable" && gap !== "no_own_lot")
          gaps[gap] = (gaps[gap] ?? 0) + 1;
      continue;
    }
    if (row.farBelowBand && !input.includeFarBelow) {
      hiddenFarBelow += 1;
      continue;
    }
    if (isFavorable(kind, row, result)) favorable += 1;
    ranked.push({
      row,
      result: result as RankedDeal<K>["result"],
      score: scoreOf(kind, row, result),
    });
  }
  // Vivir: de la diferencia más negativa a la más positiva; los otros, al revés.
  const direction = kind === "livein" ? 1 : -1;
  ranked.sort((a, b) => {
    if (a.score === null || b.score === null) {
      if (a.score !== b.score) return a.score === null ? 1 : -1;
    } else if (a.score !== b.score) return direction * (a.score - b.score);
    return a.row.key < b.row.key ? -1 : a.row.key > b.row.key ? 1 : 0;
  });
  return {
    version: DEALS_SUMMARY_VERSION,
    kind,
    ranked,
    favorable,
    hiddenFarBelow,
    gaps,
  };
}
