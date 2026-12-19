import { describe, expect, it } from "vitest";

import {
  declaredZoningProfileOf,
  declaredZoningProfiles,
  ZONING_GRAPHICS_BASE,
  zoningGraphicUrlOf,
} from "./declared-zoning-profiles";
import { zoningProfileOf } from "./zoning-profile";
import type { ZoningParameters, ZoningReading } from "./zoning-resolution";

const reading = (
  pattern: string,
  parameters: Partial<ZoningParameters> = {},
): ZoningReading => ({
  confidence: "official_map",
  pattern,
  zone: null,
  character: null,
  ordinance: "Ord. 8256/86",
  parameters: {
    fos: "0.7",
    fot: "1",
    heightMaxM: "10.5",
    floorsMax: 3,
    ...parameters,
  },
  missing: [],
  evidence: "IDECOR CBA_Ordenanza_8256.1",
  observedAt: "2026-12-19T12:00:00.000Z",
});

/**
 * Lo que publica la capa 8256 guardada para cada zona con gráfico (altura y
 * plantas, PB incluida), medido el 2026-12-19: el gráfico transcripto tiene
 * que llegar a la misma altura en alguna de sus variantes.
 */
const LAYER = {
  A: [23.5, 8],
  A1: [15, 5],
  APH1: [15, 5],
  APH2: [5.5, 2],
  B: [23.5, 8],
  C1: [23.5, 8],
  C2: [23.5, 8],
  C3: [18, 6],
  C4: [21, 7],
  C5: [18, 6],
  D: [15, 5],
  E: [12, 4],
} as const;

describe("zoning-profiles-8256-1.0.0", () => {
  it("transcribe exactamente las zonas con gráfico de la 8256", () => {
    expect(
      declaredZoningProfiles()
        .map(([zone]) => zone)
        .sort(),
    ).toEqual(Object.keys(LAYER).sort());
  });

  it.each(Object.entries(LAYER))(
    "%s llega a la altura y las plantas que publica la capa",
    (zone, [height, floors]) => {
      const profile = declaredZoningProfileOf(`8256-${zone}`)!;
      expect(
        profile.variants.some((variant) => {
          const top = variant.tiers.at(-1)!;
          return top.heightM === height && top.floors === floors;
        }),
      ).toBe(true);
    },
  );

  it("cada variante sube y retrocede, nunca al revés", () => {
    for (const [, profile] of declaredZoningProfiles())
      for (const variant of profile.variants) {
        expect(variant.tiers[0]!.setbackM).toBe(0);
        for (let i = 1; i < variant.tiers.length; i++) {
          expect(variant.tiers[i]!.heightM).toBeGreaterThan(
            variant.tiers[i - 1]!.heightM,
          );
          expect(variant.tiers[i]!.floors).toBeGreaterThan(
            variant.tiers[i - 1]!.floors,
          );
        }
      }
  });

  it("enlaza el PDF de IDECOR, transcripto o no", () => {
    expect(zoningGraphicUrlOf("8256-D")).toBe(
      `${ZONING_GRAPHICS_BASE}G23_ZonaD.pdf`,
    );
    expect(zoningGraphicUrlOf("8057-PERFIL VII")).toBe(
      `${ZONING_GRAPHICS_BASE}PERFIL_VII.pdf`,
    );
    expect(zoningGraphicUrlOf("10006-EÑ")).toBe(
      `${ZONING_GRAPHICS_BASE}Area_Especial_Duarte_Quiros.pdf`,
    );
    // Un patrón con varios gráficos o ninguno no se enlaza.
    expect(zoningGraphicUrlOf("8057-AREA ESPECIAL")).toBeNull();
    expect(zoningGraphicUrlOf("8256-G1")).toBeNull();
  });
});

describe("zoning-profile-1.0.0", () => {
  it("una zona con gráfico es escalonada y concuerda con la capa", () => {
    const profile = zoningProfileOf(
      reading("8256-D", { fot: "2.5", heightMaxM: "15", floorsMax: 5 }),
    );
    expect(profile).toMatchObject({
      status: "stepped",
      graphic: 23,
      agreesWithLayer: true,
    });
  });

  it("marca cuando la capa publica otra altura que el gráfico", () => {
    const profile = zoningProfileOf(
      reading("8256-D", { heightMaxM: "18", floorsMax: 6 }),
    );
    expect(profile).toMatchObject({
      status: "stepped",
      agreesWithLayer: false,
    });
  });

  it("una residencial es una caja con el retiro de su calle", () => {
    expect(zoningProfileOf(reading("8256-G1"))).toMatchObject({
      status: "box",
      heightM: 10.5,
      floors: 3,
      floorsBasis: "published",
      graphic: "none",
      frontSetback: "by_street",
      officialUrl: null,
    });
  });

  it("sin pisos publicados los saca de la altura", () => {
    expect(
      zoningProfileOf(reading("8256-G1", { floorsMax: null })),
    ).toMatchObject({ status: "box", floors: 3, floorsBasis: "from_height" });
  });

  it("un perfil de la 8057 se dibuja como caja y enlaza su PDF", () => {
    expect(
      zoningProfileOf(
        reading("8057-PERFIL VII", { heightMaxM: "38.5", floorsMax: 13 }),
      ),
    ).toMatchObject({
      status: "box",
      graphic: "not_transcribed",
      officialUrl: `${ZONING_GRAPHICS_BASE}PERFIL_VII.pdf`,
    });
  });

  it("sin altura publicada (industrial, convenio) no hay perfil", () => {
    expect(
      zoningProfileOf(reading("8256-L", { heightMaxM: "0", floorsMax: null })),
    ).toMatchObject({ status: "unavailable", reason: "height_not_published" });
    expect(
      zoningProfileOf(
        reading("12077-CONVENIO URBANISTICO", {
          heightMaxM: null,
          floorsMax: null,
        }),
      ),
    ).toMatchObject({ status: "unavailable", reason: "height_not_published" });
  });

  it("sin zona no hay perfil", () => {
    expect(
      zoningProfileOf({
        confidence: "unknown",
        reason: "shared_pin",
        candidates: [],
      }),
    ).toEqual({
      status: "unavailable",
      reason: "zoning_unknown",
      officialUrl: null,
    });
  });
});
