import { describe, expect, it } from "vitest";

import {
  comparePendingDetails,
  pendingDetailReader,
  type UnsizedUnit,
} from "./pending-details";

const peer = (priceUsd: number, barrio = "a", bedrooms: number | null = 2) => ({
  propertyType: "house" as const,
  bedrooms,
  barrio,
  priceUsd,
});

const unit = (over: Partial<UnsizedUnit> = {}): UnsizedUnit => ({
  key: "lavoz-clasificados.1",
  propertyType: "house",
  priceUsd: 60_000,
  bedrooms: 2,
  barrio: "a",
  detailSeen: false,
  ...over,
});

const NEIGHBORS = new Map([["a", ["b"]]]);

describe("pending-details-1.0.0", () => {
  const read = pendingDetailReader(
    [
      peer(80_000),
      peer(90_000),
      peer(100_000, "b"),
      peer(110_000, "b"),
      peer(120_000, "b"),
      // Otro barrio que no toca, otros dormitorios y sin dormitorios: no son pares.
      peer(10_000, "c"),
      peer(10_000, "a", 3),
      peer(10_000, "a", null),
    ],
    NEIGHBORS,
  );

  it("compara con la mediana de lo que piden las parecidas de la zona", () => {
    expect(read(unit())).toEqual({ medianUsd: 100_000, peers: 5, gap: -0.4 });
  });

  it("con menos de cinco, sin barrio o sin dormitorios no compara", () => {
    expect(read(unit({ barrio: "b" }))).toEqual({
      medianUsd: null,
      peers: 3,
      gap: null,
    });
    expect(read(unit({ barrio: null })).gap).toBeNull();
    expect(read(unit({ bedrooms: null })).gap).toBeNull();
    expect(read(unit({ priceUsd: null }))).toEqual({
      medianUsd: 100_000,
      peers: 5,
      gap: null,
    });
  });

  it("ordena lo que menos pide primero y lo increíble al final", () => {
    const item = (key: string, gap: number | null) => ({
      key,
      pendingDetail: { medianUsd: gap === null ? null : 1, peers: 5, gap },
    });
    expect(
      [
        item("increible", -0.95),
        item("sin-pares", null),
        item("cara", 0.5),
        item("barata", -0.4),
        item("borde", -0.7),
      ]
        .sort(comparePendingDetails)
        .map(({ key }) => key),
    ).toEqual(["borde", "barata", "cara", "sin-pares", "increible"]);
  });
});
