import {
  CONDITIONS,
  PROPERTY_TYPES,
} from "@/modules/real-estate/domain/listing-capture";
import type {
  EvidenceRental,
  UnitEvidence,
} from "@/modules/real-estate/application/unit-evidence";
import { RENTAL_TERMS } from "@/modules/real-estate/domain/rental-terms";
import { isPairArea } from "@/modules/real-estate/domain/zone-pairs";

import {
  datasetField,
  type DatasetSpec,
  type Row,
} from "../domain/dataset-catalog";
import { propertyRef } from "../domain/record-ref";

/**
 * El dataset `property_comparables` (`owner-mcp-datasets-1.2.0`, `F15-15`): con
 * qué se compara **una** casa, de a una. Separa lo que la ficha mezcla: los
 * parecidos más cercanos, el respaldo de su barrio y los que lo tocan, y el
 * resto de la muestra con que se ajustó el modelo. Nunca incluye a la propia
 * casa ni a otro aviso de ella: una fila es una casa. Desde `1.3.0` (`F15-16`)
 * los alquileres amoblados van en su grupo y cada alquiler dice cómo se alquila.
 * Desde `1.4.0` (`F15-17`) `isPair` dice cuáles son los pares de la zona.
 */
export const COMPARABLE_GROUPS = [
  "direct",
  "local",
  "model",
  "rental_local",
  "rental_model",
  "rental_furnished",
] as const;
export type ComparableGroup = (typeof COMPARABLE_GROUPS)[number];

const LISTING = ["remax-ar", "lavoz-clasificados"];
const BARRIO = ["cordoba-gobierno-abierto"];
const MODEL = ["remax-ar", "lavoz-clasificados", "bcra-monetarias-v4"];

export const PROPERTY_COMPARABLES_DATASET: DatasetSpec = {
  name: "property_comparables",
  rowIs:
    "una casa en venta o un alquiler con que se compara la casa subject, sin ella ni sus avisos repetidos",
  description:
    "Los comparables de una casa (filtro subject eq property:<ref>): direct, los ocho más cercanos con superficie ±30 %; local, los demás de su tipo en su barrio y los que lo tocan; model, el resto de la muestra del modelo de valor; rental_local, los alquileres parecidos que respaldan el suyo; rental_model, el resto de los alquileres del modelo; rental_furnished, los amoblados, que no entran en su renta.",
  guide: "dataset:property_comparables",
  defaultFields: [
    "group",
    "ref",
    "address",
    "barrioName",
    "priceUsd",
    "monthlyUsd",
    "areaM2",
    "usdPerM2",
    "rooms",
    "bedrooms",
    "condition",
    "distanceM",
  ],
  requiredFilters: ["subject"],
  defaultOrder: { field: "group", direction: "asc" },
  fields: [
    datasetField({
      name: "subject",
      type: "ref",
      description: "La casa que se compara; filtro obligatorio, con eq.",
      unit: null,
      kind: "reported",
      sources: LISTING,
    }),
    datasetField({
      name: "group",
      type: "enum",
      values: COMPARABLE_GROUPS,
      description:
        "El grupo más estrecho en que entra: direct, local, model, rental_local o rental_model; rental_furnished es un amoblado, fuera de la muestra. El respaldo local de la venta es direct o local con inZone; la muestra del modelo, los tres.",
      unit: null,
      kind: "computed",
      sources: MODEL,
      groupable: true,
    }),
    datasetField({
      name: "ref",
      type: "ref",
      description:
        "Referencia para get_record; null en un alquiler, que se abre con url.",
      unit: null,
      kind: "reported",
      sources: LISTING,
    }),
    datasetField({
      name: "url",
      type: "text",
      description:
        "Enlace de un alquiler; el de una venta está en get_record full.",
      unit: null,
      kind: "reported",
      sources: LISTING,
    }),
    datasetField({
      name: "address",
      type: "text",
      description: "Dirección publicada.",
      unit: null,
      kind: "reported",
      sources: LISTING,
    }),
    datasetField({
      name: "propertyType",
      type: "enum",
      values: PROPERTY_TYPES,
      description: "Tipo publicado.",
      unit: null,
      kind: "reported",
      sources: LISTING,
      groupable: true,
    }),
    datasetField({
      name: "barrioName",
      type: "text",
      description: "Barrio municipal.",
      unit: null,
      kind: "reported",
      sources: BARRIO,
      groupable: true,
    }),
    datasetField({
      name: "inZone",
      type: "boolean",
      description: "Está en el barrio de la casa o en uno que lo toca.",
      unit: null,
      kind: "computed",
      sources: BARRIO,
      groupable: true,
    }),
    datasetField({
      name: "priceUsd",
      type: "integer",
      description: "Precio de venta pedido; null en un alquiler.",
      unit: "USD",
      kind: "reported",
      sources: MODEL,
    }),
    datasetField({
      name: "monthlyUsd",
      type: "integer",
      description:
        "Alquiler mensual pedido, en dólares al mayorista; null en una venta.",
      unit: "USD/mes",
      kind: "reported",
      sources: MODEL,
    }),
    datasetField({
      name: "areaM2",
      type: "decimal",
      decimals: 0,
      description: "Superficie con que se compara.",
      unit: "m²",
      kind: "reported",
      sources: LISTING,
    }),
    datasetField({
      name: "usdPerM2",
      type: "decimal",
      decimals: 2,
      description: "Precio de venta o alquiler mensual por metro.",
      unit: "USD/m²",
      kind: "computed",
      sources: MODEL,
    }),
    datasetField({
      name: "rooms",
      type: "integer",
      description: "Ambientes publicados.",
      unit: null,
      kind: "reported",
      sources: LISTING,
      groupable: true,
    }),
    datasetField({
      name: "bedrooms",
      type: "integer",
      description: "Dormitorios publicados.",
      unit: null,
      kind: "reported",
      sources: LISTING,
      groupable: true,
    }),
    datasetField({
      name: "condition",
      type: "enum",
      values: CONDITIONS,
      description: "Estado publicado.",
      unit: null,
      kind: "reported",
      sources: LISTING,
      groupable: true,
    }),
    datasetField({
      name: "distanceM",
      type: "integer",
      description: "Metros entre pines; sólo en direct y si los dos ubican.",
      unit: "m",
      kind: "computed",
      sources: LISTING,
    }),
    datasetField({
      name: "differences",
      type: "text",
      description:
        "En qué difiere de la casa, separado por coma: rooms, bathrooms, condition, age, parking. Sólo en direct.",
      unit: null,
      kind: "computed",
      sources: LISTING,
    }),
    datasetField({
      name: "rentalKind",
      type: "enum",
      values: [...RENTAL_TERMS, "unknown"],
      description:
        "Cómo se alquila según el aviso; unknown si no lo dice, null en una venta. Un temporario no aparece: cobra por noche.",
      unit: null,
      kind: "reported",
      sources: LISTING,
      groupable: true,
    }),
    datasetField({
      name: "isPair",
      type: "boolean",
      description:
        "Es un par de la zona, los de pairsUsd: mismo tipo y dormitorios, superficie ±20 % e inZone. Null en un alquiler.",
      unit: null,
      kind: "computed",
      sources: [...LISTING, ...BARRIO],
      groupable: true,
    }),
    datasetField({
      name: "possibleDuplicate",
      type: "boolean",
      description:
        "Podría ser la misma casa publicada otra vez y nadie lo confirmó.",
      unit: null,
      kind: "computed",
      sources: LISTING,
      groupable: true,
    }),
    datasetField({
      name: "farBelowBand",
      type: "boolean",
      description:
        "Pide menos de la mitad de su p25: revisar ese precio antes de usarlo.",
      unit: null,
      kind: "computed",
      sources: MODEL,
      groupable: true,
    }),
  ],
};

/** Las filas de comparables de una casa sobre las de `properties`. */
export function comparableRows(input: {
  /** La fila de la casa en `properties`. */
  readonly subject: Row;
  readonly evidence: UnitEvidence;
  readonly rows: readonly Row[];
  readonly rentals: readonly EvidenceRental[];
}): Row[] {
  const { subject, evidence } = input;
  const zone = new Set(evidence.comparables.zone);
  const direct = new Map(
    evidence.comparables.direct.map((peer) => [propertyRef(peer.key), peer]),
  );
  const own = new Set(evidence.listings.map((listing) => listing.key));
  const duplicates = new Set(evidence.possibleDuplicates);
  const localRentals = new Set(evidence.comparables.rentals);
  const inZone = (barrio: unknown) =>
    typeof barrio === "string" && zone.has(barrio);
  // `pairsCount` es null en lo que no tiene pares: ni vivienda, ni sin barrio.
  const isPair = (row: Row) =>
    subject.pairsCount !== null &&
    row.bedrooms === subject.bedrooms &&
    inZone(row.barrio) &&
    isPairArea(Number(subject.areaM2), Number(row.areaM2));
  const homes = input.rows
    .filter(
      (row) =>
        row.ref !== subject.ref &&
        row.propertyType === subject.propertyType &&
        // Con precio, superficie y tipo de cambio: lo que entra al modelo.
        row.ranked === true,
    )
    .map((row): Row => {
      const peer = direct.get(String(row.ref));
      return {
        subject: subject.ref,
        group:
          peer !== undefined
            ? "direct"
            : inZone(row.barrio)
              ? "local"
              : "model",
        ref: row.ref,
        url: null,
        address: row.address,
        propertyType: row.propertyType,
        barrioName: row.barrioName,
        inZone: inZone(row.barrio),
        priceUsd: row.priceUsd,
        monthlyUsd: null,
        areaM2: row.areaM2,
        usdPerM2: row.usdPerM2,
        rooms: row.rooms,
        bedrooms: row.bedrooms,
        condition: row.condition,
        distanceM: peer?.distanceM ?? null,
        differences:
          peer === undefined || peer.differences.length === 0
            ? null
            : peer.differences.join(","),
        rentalKind: null,
        isPair: isPair(row),
        possibleDuplicate: duplicates.has(
          String(row.ref).slice(propertyRef("").length),
        ),
        farBelowBand: row.farBelowBand,
      };
    });
  if (evidence.rentModel === null) return homes;
  const rentals = input.rentals
    .filter((rental) => !own.has(rental.key))
    .map((rental): Row => ({
      subject: subject.ref,
      group:
        rental.kind === "furnished"
          ? "rental_furnished"
          : localRentals.has(rental.key)
            ? "rental_local"
            : "rental_model",
      ref: null,
      url: rental.url,
      address: rental.address,
      propertyType: rental.propertyType,
      barrioName: rental.barrioName,
      inZone: inZone(rental.barrio),
      priceUsd: null,
      monthlyUsd: rental.monthlyUsd,
      areaM2: rental.areaM2,
      usdPerM2: rental.monthlyUsd / rental.areaM2,
      rooms: rental.rooms,
      bedrooms: rental.bedrooms,
      condition: rental.condition,
      distanceM: null,
      differences: null,
      rentalKind: rental.kind,
      isPair: null,
      possibleDuplicate: duplicates.has(rental.key),
      farBelowBand: null,
    }));
  return [...homes, ...rentals];
}
