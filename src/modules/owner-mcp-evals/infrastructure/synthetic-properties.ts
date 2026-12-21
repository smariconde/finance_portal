import type { PropertiesModel } from "@/modules/owner-mcp/application/properties-dataset";
import { unitDisplayOf } from "@/modules/real-estate/application/real-estate-evaluation";
import { readThesesToday } from "@/modules/real-estate/application/listing-theses";
import type { ThesisDefinition } from "@/modules/real-estate/domain/real-estate-thesis";
import {
  readUnitDeals,
  type ListingDeals,
} from "@/modules/real-estate/application/listing-deals";
import {
  evidenceRentals,
  unitAliases,
  unitEvidenceOf,
} from "@/modules/real-estate/application/unit-evidence";
import { loadListingMarket } from "@/modules/real-estate/application/listing-market";
import { readListingOpportunities } from "@/modules/real-estate/application/listing-opportunities";
import { readListingValuation } from "@/modules/real-estate/application/listing-valuation";
import {
  dealParameters,
  NO_SETTINGS,
  type DealParameters,
  type DealSettings,
} from "@/modules/real-estate/domain/deal-settings";
import { parseListingCapture } from "@/modules/real-estate/domain/listing-capture";
import {
  LISTING_LOCATION_VERSION,
  type LocationReading,
} from "@/modules/real-estate/domain/listing-location";
import type { OpportunityReading } from "@/modules/real-estate/domain/opportunity-ranking";
import { createInMemoryListingStore } from "@/modules/real-estate/infrastructure/in-memory-listing-store";

/**
 * Las casas del portal sintético: 36 inventadas en tres barrios inventados, que
 * es lo mínimo para que el modelo de valor publique su banda (30). Las cuentas
 * —banda, negocio y veredicto— son las de la página.
 */
const BARRIOS = [
  { key: "sintetico norte", name: "Sintético Norte", usdPerM2: 2_400 },
  { key: "sintetico sur", name: "Sintético Sur", usdPerM2: 1_900 },
  { key: "sintetico este", name: "Sintético Este", usdPerM2: 1_500 },
] as const;

const HOUSES = 36;

/** Las claves de barrio del portal sintético: las que una tesis puede nombrar. */
export const SYNTHETIC_BARRIO_KEYS: readonly string[] = BARRIOS.map(
  (barrio) => barrio.key,
);

/** Lo que pide de más o de menos cada casa contra su barrio, sin azar. */
const ASKING = [
  1.08, 0.94, 1.15, 0.82, 1.02, 1.2, 0.97, 0.75, 1.06, 0.62, 1.12, 1,
] as const;

/** Las casas que bajaron de precio: la fecha y lo que pedían antes. */
const CUTS: Readonly<Record<number, { on: string; before: number }>> = {
  2: { on: "2026-11-12", before: 1.1 },
  7: { on: "2026-11-18", before: 1.05 },
  10: { on: "2026-10-20", before: 1.1 },
  13: { on: "2026-11-25", before: 1.08 },
  20: { on: "2026-11-05", before: 1.15 },
  29: { on: "2026-11-20", before: 1.12 },
};

/** La casa que es una unidad de propiedad horizontal según su parcela. */
export const HORIZONTAL_PROPERTY_HOUSE = "SYN-H005";

export const SYNTHETIC_RATES = [
  { on: "2026-10-30", arsPerUsd: 1_500 },
  { on: "2026-11-30", arsPerUsd: 1_550 },
];

const externalIdOf = (index: number) =>
  `SYN-H${String(index + 1).padStart(3, "0")}`;

function house(index: number) {
  const barrio = BARRIOS[index % BARRIOS.length];
  const covered = 80 + ((index * 37) % 120);
  const price =
    Math.round(
      (covered *
        barrio.usdPerM2 *
        ASKING[(index * 7 + Math.floor(index / 3)) % ASKING.length]) /
        500,
    ) * 500;
  return { barrio, covered, price, externalId: externalIdOf(index) };
}

function captureOf(index: number, price: number, capturedAt: string) {
  const { barrio, covered, externalId } = house(index);
  return {
    source: "remax-ar",
    externalId,
    canonicalUrl: `https://www.remax.com.ar/listings/${externalId.toLowerCase()}`,
    pageKind: "listing_detail",
    parseBasis: "embedded_state",
    operation: "sale",
    propertyType: "house",
    priceAmount: String(price),
    priceStatus: "published",
    priceCurrency: "USD",
    expensesAmount: null,
    expensesCurrency: null,
    coveredAreaM2: String(covered),
    totalAreaM2: String(covered + 30),
    landAreaM2: String(250 + ((index * 53) % 200)),
    rooms: 3 + (index % 4),
    bedrooms: 2 + (index % 3),
    bathrooms: 1 + (index % 2),
    parkingSpaces: index % 2,
    ageYears: 10 + ((index * 7) % 40),
    floor: null,
    amenities: [],
    condition: index % 3 === 0 ? "to_renovate" : "good",
    legalFlags: [],
    addressDeclared: null,
    neighborhood: barrio.name,
    latitude: null,
    longitude: null,
    agency: "Inmobiliaria Sintética",
    publishedAt: null,
    descriptionSimhash: null,
    photoDhashes: [],
    photoCount: 5,
    capturedAt,
  };
}

function locationOf(index: number): LocationReading {
  const { barrio, externalId } = house(index);
  return {
    version: LISTING_LOCATION_VERSION,
    listingRevision: 1,
    precision: "portal_pin",
    point: {
      latitude: -31.4 - index * 0.002,
      longitude: -64.2 + (index % 3) * 0.03,
    },
    addressKind: "none",
    addressKey: null,
    geocode: null,
    pinAddressDistanceM: null,
    pinFarFromAddress: false,
    barrio: { name: barrio.name, barrioKey: barrio.key, official: true },
    barrioReason: null,
    parcel:
      externalId === HORIZONTAL_PROPERTY_HOUSE
        ? {
            status: "matched",
            candidate: {
              nomenclature: "1101010101001001",
              landAreaM2: "400",
              state: "EDIFICADO PH",
              parcelType: null,
            },
          }
        : { status: "no_parcel_at_point", candidate: null },
    zoning: { confidence: "unknown", reason: "outside_layer", candidates: [] },
    layers: { barrios: null, zoning: null },
  };
}

export async function syntheticProperties(now: string) {
  const store = createInMemoryListingStore();
  const apply = async (raw: unknown) => {
    const parsed = parseListingCapture(raw);
    if (!parsed.ok) throw new Error("a synthetic listing must parse");
    await store.applyCapture(parsed.capture, parsed.capture.capturedAt);
  };
  const locations = new Map<string, LocationReading>();

  for (let index = 0; index < HOUSES; index += 1) {
    const { price, externalId } = house(index);
    const cut = CUTS[index];
    const before =
      cut === undefined ? price : Math.round((price * cut.before) / 500) * 500;
    await apply(captureOf(index, before, "2026-10-01T13:00:00.000Z"));
    if (cut !== undefined)
      await apply(captureOf(index, price, `${cut.on}T13:00:00.000Z`));
    await apply(captureOf(index, price, "2026-11-30T13:00:00.000Z"));
    locations.set(`remax-ar.${externalId}`, locationOf(index));
  }

  const market = await loadListingMarket(store, now);
  const data = { now, market, locations, rates: SYNTHETIC_RATES };
  const valuation = readListingValuation(data);
  const opportunitiesWith = (parameters: DealParameters): OpportunityReading =>
    readListingOpportunities({
      ...data,
      valuation,
      baseline: null,
      unitDeals: readUnitDeals({ ...data, valuation, parameters }),
    });

  const thesisCounts = (definition: ThesisDefinition) => {
    const [reading] = readThesesToday({
      ...data,
      valuation,
      neighbors: new Map(),
      portfolio: new Map(),
      parameters: dealParameters(NO_SETTINGS),
      theses: [
        {
          ...definition,
          archived: false,
          thesisId: "preview",
          revision: 0,
          recordedAt: now,
        },
      ],
    });
    return {
      matching: reading?.today.counts.matching ?? 0,
      passes: reading?.today.passes.length ?? 0,
      almost: reading?.today.almost.length ?? 0,
    };
  };
  /** Lo que el MCP lee: la corrida y el modelo vivo dan lo mismo acá. */
  const parameters = dealParameters(NO_SETTINGS);
  const deals = new Map<string, ListingDeals>();
  readUnitDeals({ ...data, valuation, parameters }, (key, own) =>
    deals.set(key, own),
  );
  const model: PropertiesModel = {
    now,
    evidenceOf: (key) => {
      const own = deals.get(key);
      return own === undefined
        ? null
        : unitEvidenceOf({ ...data, valuation }, key, own);
    },
    rentals: evidenceRentals({ ...data, valuation }),
    aliases: unitAliases(
      [...deals.keys()].map((key) => unitDisplayOf(key, market, locations)),
    ),
    opportunities: opportunitiesWith(dealParameters(NO_SETTINGS)),
    displayOf: (key) =>
      market.listings.has(key) ? unitDisplayOf(key, market, locations) : null,
    parameters: dealParameters(NO_SETTINGS),
    opportunitiesWith,
    thesisCounts,
  };

  return {
    ...data,
    valuation,
    model,
    listingByUrl: async (urls: readonly string[]) => {
      const found = await store.findByUrl(urls);
      return found === null ? null : `${found.source}.${found.externalId}`;
    },
    /** Los números del portal, sin cambios del owner. */
    parameters: dealParameters(NO_SETTINGS),
    /** La lista de oportunidades con esos números, como Configuración la prueba. */
    opportunities: (settings: DealSettings = NO_SETTINGS): OpportunityReading =>
      opportunitiesWith(dealParameters(settings)),
    opportunitiesWith,
    /** Cuántas casas entran, pasan y casi pasan en una tesis, como «Hoy». */
    thesisCounts,
  };
}
