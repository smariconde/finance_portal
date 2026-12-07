/**
 * Cuántas viviendas admite un lote según su zona (`unit-density-cordoba-1.0.0`,
 * `F13-23`), transcripto a mano de la Ord. 8256/86 como el ICC. El FOS, el FOT
 * y la altura dicen cuántos metros entran; el punto 4 de cada zona dice
 * cuántas unidades, y en las zonas de baja densidad manda ese.
 *
 * - **Base**: una unidad cada tantos m² de parcela; un decimal de 0,5 o más
 *   suma una (Art. 42), y toda parcela admite dos (Art. 26) salvo en L, M, N
 *   y N1.
 * - **Vivienda colectiva**: algunas zonas admiten más unidades a partir de una
 *   superficie de parcela.
 * - **Cloaca**: con factibilidad de conexión, varias zonas admiten más y el
 *   Art. 26 suma hasta 25 % con obras a cargo. Ninguna fuente guardada dice
 *   qué lote la tiene, así que no se supone: se nombra (`sewerMayRaise`).
 *   Medido el 2026-12-07, suponerla no cambia ningún veredicto.
 * - L, M, N y N1 admiten sólo una vivienda accesoria o rural: ahí no hay
 *   departamentos que vender (Art. 39).
 * - Lo que no se transcribió (otras ordenanzas, la zona I) es `not_read`:
 *   sin tope, nombrado.
 *
 * No se leen las parcelas frentistas a una calle con Patrón Id de la Ord. 8133
 * (admiten colectiva con menos terreno) ni los retiros.
 */
export const UNIT_DENSITY_VERSION = "unit-density-cordoba-1.0.0";

export const UNIT_DENSITY_SOURCE = {
  name: "Ord. 8256/86, texto actualizado",
  publisher: "Digesto de la Municipalidad de Córdoba",
  url: "https://static.cordoba.gov.ar/DigestoWeb/pdf/0c0c8b06-2a43-463d-bb81-f0e252b101b0/TEX_8256.pdf",
  documentDate: "2017-06-02",
  transcribedOn: "2026-12-07",
} as const;

type Density = {
  readonly m2PerUnit: number;
  readonly collective?: {
    readonly minLandM2: number;
    readonly m2PerUnit: number;
  };
  readonly sewerMayRaise?: true;
};

const DENSITIES: Readonly<Record<string, Density>> = {
  E: { m2PerUnit: 100, sewerMayRaise: true },
  F: { m2PerUnit: 250, collective: { minLandM2: 1_000, m2PerUnit: 180 } },
  F1: { m2PerUnit: 250, collective: { minLandM2: 2_500, m2PerUnit: 180 } },
  F2: { m2PerUnit: 250, collective: { minLandM2: 2_500, m2PerUnit: 180 } },
  F3: {
    m2PerUnit: 250,
    collective: { minLandM2: 2_500, m2PerUnit: 180 },
    sewerMayRaise: true,
  },
  F4: {
    m2PerUnit: 250,
    collective: { minLandM2: 2_500, m2PerUnit: 180 },
    sewerMayRaise: true,
  },
  F5: { m2PerUnit: 250, collective: { minLandM2: 800, m2PerUnit: 100 } },
  G1: { m2PerUnit: 100 },
  G2: { m2PerUnit: 100, sewerMayRaise: true },
  G3: { m2PerUnit: 100, sewerMayRaise: true },
  H1: { m2PerUnit: 100 },
  H2: { m2PerUnit: 100, sewerMayRaise: true },
  J1: { m2PerUnit: 450, collective: { minLandM2: 2_500, m2PerUnit: 300 } },
  J2: { m2PerUnit: 450, collective: { minLandM2: 0, m2PerUnit: 300 } },
  K: { m2PerUnit: 140 },
};
const NO_HOUSING: ReadonlySet<string> = new Set(["L", "M", "N", "N1"]);
/** Zonas cuyo texto no pone tope de unidades. */
const UNCAPPED: ReadonlySet<string> = new Set([
  "A",
  "A1",
  "B",
  "B1",
  "C1",
  "C2",
  "C3",
  "C4",
  "C5",
  "D",
  "APH1",
  "APH2",
]);
/** Art. 26: toda parcela admite dos. */
const MIN_UNITS = 2;

export type UnitLimit =
  | {
      readonly status: "capped";
      readonly maxUnits: number;
      /** Los m² de parcela por unidad que decidieron el tope. */
      readonly m2PerUnit: number;
      readonly sewerMayRaise: boolean;
    }
  | { readonly status: "no_housing" }
  | { readonly status: "uncapped" }
  | { readonly status: "not_read" };

/** La zona de un patrón de la 8256 («8256-F3» → «F3»). */
function zoneOf(pattern: string): string {
  return pattern
    .trim()
    .toUpperCase()
    .replace(/^8256\s*-\s*/u, "");
}

export function unitLimitOf(pattern: string, landAreaM2: number): UnitLimit {
  const zone = zoneOf(pattern);
  if (NO_HOUSING.has(zone)) return { status: "no_housing" };
  if (UNCAPPED.has(zone)) return { status: "uncapped" };
  const density = Object.hasOwn(DENSITIES, zone) ? DENSITIES[zone] : undefined;
  if (
    density === undefined ||
    !Number.isFinite(landAreaM2) ||
    !(landAreaM2 > 0)
  )
    return { status: "not_read" };
  const m2PerUnit =
    density.collective !== undefined &&
    landAreaM2 >= density.collective.minLandM2
      ? density.collective.m2PerUnit
      : density.m2PerUnit;
  return {
    status: "capped",
    maxUnits: Math.max(MIN_UNITS, Math.round(landAreaM2 / m2PerUnit)),
    m2PerUnit,
    sewerMayRaise: density.sewerMayRaise === true,
  };
}
