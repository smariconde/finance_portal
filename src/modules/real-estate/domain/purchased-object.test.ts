import { describe, expect, it } from "vitest";

import type { PropertyType } from "./listing-capture";
import type { LocationReading, ParcelStatus } from "./listing-location";
import {
  ownsWholeParcel,
  parcelRegime,
  purchasedObjectOf,
  type PurchasedObject,
} from "./purchased-object";

const NOMENCLATURE = "1101011718014018";

/** Sólo lo que la regla lee de una lectura de ubicación: la parcela. */
function located(status: ParcelStatus, state: string | null): LocationReading {
  return {
    parcel: {
      status,
      candidate: {
        nomenclature: NOMENCLATURE,
        landAreaM2: "271",
        state,
        parcelType: "URBANO",
      },
    },
  } as unknown as LocationReading;
}

const of = (propertyType: PropertyType, location: LocationReading | null) =>
  purchasedObjectOf({ propertyType, location });

const byType = (kind: PurchasedObject["kind"]) => ({
  kind,
  basis: "listing_type",
  parcel: null,
});
const byParcel = (kind: PurchasedObject["kind"], state: string) => ({
  kind,
  basis: "idecor_parcel",
  parcel: { nomenclature: NOMENCLATURE, state },
});

describe("purchased-object-1.0.0", () => {
  it("lee el régimen del estado de IDECOR y nada más", () => {
    expect(parcelRegime("EDIFICADO PH")).toBe("ph");
    expect(parcelRegime(" edificado  noph ")).toBe("not_ph");
    expect(parcelRegime("BALDIO")).toBe("not_ph");
    expect(parcelRegime("EN CONSTRUCCION")).toBeNull();
    expect(parcelRegime(null)).toBeNull();
  });

  it("una casa sobre su parcela afirmada se compra entera, o como unidad si es PH", () => {
    expect(of("house", located("matched", "EDIFICADO NoPH"))).toEqual(
      byParcel("whole_parcel", "EDIFICADO NoPH"),
    );
    expect(of("house", located("matched", "EDIFICADO PH"))).toEqual(
      byParcel("horizontal_property_unit", "EDIFICADO PH"),
    );
    expect(of("land", located("matched", "BALDIO"))).toEqual(
      byParcel("whole_parcel", "BALDIO"),
    );
  });

  it("un punto sin parcela afirmada no habla del aviso: manda el tipo", () => {
    // Por cuadra o pin compartido el punto cae en la parcela del vecino.
    for (const status of ["area_mismatch", "area_unverified"] as const) {
      expect(of("house", located(status, "EDIFICADO PH"))).toEqual(
        byType("whole_parcel"),
      );
      expect(of("ph", located(status, "EDIFICADO NoPH"))).toEqual(
        byType("horizontal_property_unit"),
      );
    }
    expect(of("house", null)).toEqual(byType("whole_parcel"));
    expect(of("land", null)).toEqual(byType("whole_parcel"));
    expect(of("ph", null)).toEqual(byType("horizontal_property_unit"));
  });

  it("un PH cuya parcela afirmada no es PH se compra entero", () => {
    expect(of("ph", located("matched", "EDIFICADO NoPH"))).toEqual(
      byParcel("whole_parcel", "EDIFICADO NoPH"),
    );
    expect(of("ph", located("matched", "EDIFICADO PH"))).toEqual(
      byParcel("horizontal_property_unit", "EDIFICADO PH"),
    );
  });

  it("un estado que no dice el régimen deja al tipo", () => {
    expect(of("ph", located("matched", null))).toEqual(
      byType("horizontal_property_unit"),
    );
    expect(of("house", located("matched", "OTRO"))).toEqual(
      byType("whole_parcel"),
    );
  });

  it("un departamento es una unidad, con evidencia sólo si el edificio es PH", () => {
    expect(of("apartment", located("building_parcel", "EDIFICADO PH"))).toEqual(
      byParcel("horizontal_property_unit", "EDIFICADO PH"),
    );
    expect(
      of("apartment", located("building_parcel", "EDIFICADO NoPH")),
    ).toEqual(byType("horizontal_property_unit"));
    expect(of("apartment", null)).toEqual(byType("horizontal_property_unit"));
  });

  it("una oficina o un local fuera de un edificio PH no se sabe", () => {
    expect(of("retail", located("building_parcel", "EDIFICADO PH"))).toEqual(
      byParcel("horizontal_property_unit", "EDIFICADO PH"),
    );
    for (const type of ["retail", "office"] as const) {
      expect(of(type, located("building_parcel", "EDIFICADO NoPH"))).toEqual({
        kind: "unknown",
        reason: "unit_or_parcel",
      });
      expect(of(type, null).kind).toBe("unknown");
    }
  });

  it("una cochera es una cochera", () => {
    expect(of("parking", located("building_parcel", "EDIFICADO PH"))).toEqual(
      byType("parking"),
    );
  });

  it("sólo la parcela entera admite desarrollar", () => {
    expect(ownsWholeParcel(of("house", null))).toBe(true);
    expect(ownsWholeParcel(of("ph", null))).toBe(false);
    expect(ownsWholeParcel(of("parking", null))).toBe(false);
    expect(ownsWholeParcel(of("office", null))).toBe(false);
  });
});
