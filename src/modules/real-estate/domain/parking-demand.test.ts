import { describe, expect, it } from "vitest";

import { syntheticApartments } from "../infrastructure/synthetic-location";
import type { GeoPoint } from "./geo-geometry";
import {
  apartmentBuildingsUrl,
  IdecorParseError,
  parseApartmentBuildings,
  withBox,
} from "./idecor-wfs";
import {
  apartmentCells,
  apartmentCellSchema,
  hasParkingDemand,
  parkingDemandAt,
  type ApartmentBuilding,
} from "./parking-demand";

const POINT: GeoPoint = { latitude: -31.42, longitude: -64.18 };
/** Un grado de latitud son 111,19 km con el radio que usa el haversine. */
const north = (meters: number, units: number): ApartmentBuilding => ({
  latitude: POINT.latitude + meters / 111_194.93,
  longitude: POINT.longitude,
  units,
});
const at = (buildings: readonly ApartmentBuilding[], point = POINT) =>
  parkingDemandAt(apartmentCells(buildings).map(withBox), point);

describe("parking-demand-1.0.0", () => {
  it("suma las unidades a 300 m, también cruzando el borde de una celda", () => {
    // El punto cae en la esquina de cuatro celdas: 100 m al sur es otra.
    expect(at([north(299, 100), north(-100, 200), north(301, 900)])).toEqual({
      units: 300,
      buildings: 2,
    });
  });

  it("sin edificios es cero, que no alcanza; el límite entra", () => {
    expect(at([])).toEqual({ units: 0, buildings: 0 });
    expect(hasParkingDemand({ units: 299, buildings: 5 })).toBe(false);
    expect(hasParkingDemand({ units: 300, buildings: 3 })).toBe(true);
    // Un complejo enorme en una sola parcela no es una zona de edificios.
    expect(hasParkingDemand({ units: 867, buildings: 2 })).toBe(false);
  });

  it("da lo mismo que recorrer todos los edificios", () => {
    // Una grilla determinista alrededor del punto, sobre varias celdas.
    const buildings = Array.from({ length: 400 }, (_, index) => ({
      latitude: POINT.latitude + ((index % 20) - 10) * 0.0013,
      longitude: POINT.longitude + (Math.floor(index / 20) - 10) * 0.0017,
      units: 8 + (index % 7),
    }));
    const cells = apartmentCells(buildings).map(withBox);
    expect(cells.length).toBeGreaterThan(4);
    for (const point of [
      POINT,
      { latitude: -31.4149, longitude: -64.1851 },
      { latitude: -31.4333, longitude: -64.1999 },
    ]) {
      const everywhere = buildings.reduce(
        (sum, building) => sum + at([building], point).units,
        0,
      );
      expect(parkingDemandAt(cells, point).units).toBe(everywhere);
    }
  });

  it("las celdas conservan cada edificio y pasan su esquema", () => {
    const cells = apartmentCells([north(0, 8), north(50, 9), north(5_000, 10)]);
    expect(cells).toHaveLength(2);
    for (const cell of cells)
      expect(apartmentCellSchema.parse(cell.properties)).toEqual(
        cell.properties,
      );
  });
});

describe("idecor-wfs-apartments-1.0.0", () => {
  const parse = (...args: Parameters<typeof syntheticApartments>) =>
    parseApartmentBuildings(syntheticApartments(...args)).flatMap(
      (cell) => cell.properties.buildings,
    );
  const codeOf = (body: string) => {
    try {
      parseApartmentBuildings(body);
    } catch (error) {
      return error instanceof IdecorParseError ? error.code : "other";
    }
    return null;
  };

  it("pide sólo un conteo, nunca la cuenta ni la valuación", () => {
    const query = new URL(apartmentBuildingsUrl()).searchParams;
    expect(query.get("propertyName")).toBe(
      "geom,Nomenclatura,Superficie_Tierra_Urbana,Cantidad_Cuentas",
    );
    expect(query.get("cql_filter")).toContain("Cantidad_Cuentas>=8");
  });

  it("lee el centro y las unidades de cada edificio", () => {
    expect(parse([{ units: 40 }])).toEqual([[-31.4205, -64.1855, 40]]);
  });

  it("deja afuera un barrio cerrado y una parcela sin tierra publicada", () => {
    expect(
      parse([
        { units: 10, landM2: 1_000 },
        { units: 10, landM2: 1_000.5 },
        { units: 10, landM2: 0 },
        { units: 10, landM2: null },
      ]),
    ).toHaveLength(1);
  });

  it("una parcela repetida cuenta una vez y sus unidades de 21 dígitos ninguna", () => {
    const nomenclature = "1101010409018034";
    expect(
      parse([
        { nomenclature, units: 60 },
        { nomenclature, units: 63 },
        { nomenclature: `${nomenclature}00001`, units: 9 },
      ]),
    ).toEqual([[-31.4205, -64.1855, 63]]);
  });

  it("rechaza por nombre lo que cambió de forma", () => {
    expect(codeOf(syntheticApartments([{ units: "40" }]))).toBe(
      "wfs_body_invalid",
    );
    expect(codeOf(syntheticApartments([{ units: 7 }]))).toBe(
      "wfs_body_invalid",
    );
    expect(codeOf(syntheticApartments([{ nomenclature: "12" }]))).toBe(
      "wfs_body_invalid",
    );
    expect(codeOf(syntheticApartments([]))).toBe("wfs_body_invalid");
    expect(
      codeOf(syntheticApartments().replaceAll("Cantidad_Cuentas", "cuentas")),
    ).toBe("wfs_columns_changed");
    expect(
      codeOf(
        syntheticApartments().replace('"numberMatched":1', '"numberMatched":2'),
      ),
    ).toBe("wfs_truncated");
  });
});
