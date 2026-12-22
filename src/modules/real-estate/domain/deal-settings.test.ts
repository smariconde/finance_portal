import { describe, expect, it } from "vitest";

import type { BuildableEnvelope } from "./buildable-envelope";
import type { DealContext } from "./deal-cases";
import { dealCases, dealStresses } from "./deal-cases.fixture";
import { BUSINESS_KINDS, DEAL_KINDS } from "./deal-kinds";
import { rentCase } from "./deal-rent";
import {
  DEAL_PARAMETER_KEYS,
  DEAL_PARAMETER_SPECS,
  dealParameters,
  dealSettingsDraftSchema,
  dealSettingsRequestSchema,
  DEFAULT_DEAL_PARAMETERS,
  NO_SETTINGS,
  readDealSettings,
  requiredGrowth,
  sameSettings,
  scheduledWorksDiscount,
  settingsFromDraft,
  strictWorksFactorOf,
  type DealParameterKey,
  type DealParameters,
} from "./deal-settings";

const TODAY = "2026-12-08";

describe("los valores del portal", () => {
  it.each(DEAL_PARAMETER_KEYS)("%s cae dentro de su rango", (key) => {
    const { default: value, min, max } = DEAL_PARAMETER_SPECS[key];
    expect(value).toBeGreaterThanOrEqual(min);
    expect(value).toBeLessThanOrEqual(max);
  });

  it("sin cambios rigen todos, con todos los negocios", () => {
    expect(dealParameters(NO_SETTINGS)).toEqual(DEFAULT_DEAL_PARAMETERS);
    expect(DEFAULT_DEAL_PARAMETERS.businesses).toEqual(BUSINESS_KINDS);
    // Lo que el owner espera de alquilar, aparte de un negocio.
    expect(DEFAULT_DEAL_PARAMETERS.rentYield).toBe(0.05);
    expect(DEFAULT_DEAL_PARAMETERS.annualReturn).toBe(0.15);
  });

  it("un cambio pisa sólo lo suyo", () => {
    expect(
      dealParameters({
        ...NO_SETTINGS,
        values: { rentYield: 0.06 },
        off: ["parking"],
      }),
    ).toEqual({
      ...DEFAULT_DEAL_PARAMETERS,
      rentYield: 0.06,
      businesses: ["flip", "develop", "expand"],
    });
  });
});

describe("settingsFromDraft", () => {
  const draft = (
    values: Partial<Record<DealParameterKey, number>>,
    rest: { iccMonth?: string | null; off?: ("flip" | "parking")[] } = {},
  ) =>
    dealSettingsDraftSchema.parse({ values, iccMonth: null, off: [], ...rest });

  it("guarda sólo lo que no es el valor del portal", () => {
    expect(
      settingsFromDraft(
        draft({ rentYield: 0.06, annualReturn: 0.15 }, { off: ["parking"] }),
        NO_SETTINGS,
        TODAY,
      ),
    ).toEqual({
      ...NO_SETTINGS,
      values: { rentYield: 0.06 },
      off: ["parking"],
    });
    const all = Object.fromEntries(
      DEAL_PARAMETER_KEYS.map((key) => [
        key,
        DEAL_PARAMETER_SPECS[key].default,
      ]),
    );
    expect(
      settingsFromDraft(
        draft(all, { iccMonth: DEFAULT_DEAL_PARAMETERS.iccMonth }),
        NO_SETTINGS,
        TODAY,
      ),
    ).toEqual(NO_SETTINGS);
  });

  it("el ICC viaja con su mes, y un mes que no terminó no tiene dólar", () => {
    expect(
      settingsFromDraft(draft({}, { iccMonth: "2026-11" }), NO_SETTINGS, TODAY),
    ).toMatchObject({
      iccMonth: "2026-11",
      values: { iccArsPerM2: DEFAULT_DEAL_PARAMETERS.iccArsPerM2 },
    });
    expect(
      settingsFromDraft(draft({ iccArsPerM2: 1_100_000 }), NO_SETTINGS, TODAY),
    ).toMatchObject({ iccMonth: DEFAULT_DEAL_PARAMETERS.iccMonth });
    for (const iccMonth of ["2026-12", "2027-01"])
      expect(
        settingsFromDraft(draft({}, { iccMonth }), NO_SETTINGS, TODAY),
      ).toBeNull();
  });

  it("el alquiler por plaza lleva el día en que se puso y lo conserva", () => {
    const first = settingsFromDraft(
      draft({ parkingRentArs: 120_000 }),
      NO_SETTINGS,
      TODAY,
    )!;
    expect(first.parkingRentOn).toBe(TODAY);
    expect(
      settingsFromDraft(
        draft({ parkingRentArs: 120_000, rentYield: 0.06 }),
        first,
        "2027-01-10",
      )!.parkingRentOn,
    ).toBe(TODAY);
    expect(
      settingsFromDraft(
        draft({ parkingRentArs: 130_000 }),
        first,
        "2027-01-10",
      )!.parkingRentOn,
    ).toBe("2027-01-10");
    expect(settingsFromDraft(draft({}), first, "2027-01-10")).toEqual(
      NO_SETTINGS,
    );
  });

  it("el esquema es cerrado: ni otra clave, ni fuera de rango, ni un no-número", () => {
    const base = { values: {}, iccMonth: null, off: [] };
    for (const input of [
      { ...base, values: { otra: 1 } },
      { ...base, values: { rentYield: 0 } },
      { ...base, values: { rentYield: 0.31 } },
      { ...base, values: { rentYield: Number.NaN } },
      { ...base, values: { rentYield: "0.05" } },
      { ...base, iccMonth: "2026-13" },
      { ...base, off: ["rent"] },
      { ...base, extra: true },
    ])
      expect(dealSettingsDraftSchema.safeParse(input).success).toBe(false);
    expect(dealSettingsRequestSchema.safeParse(base).success).toBe(false);
    expect(
      dealSettingsRequestSchema.safeParse({ baseRevision: 0, ...base }).success,
    ).toBe(true);
  });
});

describe("readDealSettings", () => {
  it("lo guardado vuelve igual", () => {
    const stored = {
      values: { rentYield: 0.06, iccArsPerM2: 1_100_000 },
      iccMonth: "2026-11",
      parkingRentOn: null,
      off: ["parking" as const],
    };
    expect(sameSettings(readDealSettings(stored), stored)).toBe(true);
  });

  it("lo que hoy no vale se ignora y rige el portal", () => {
    expect(
      readDealSettings({
        values: { rentYield: 9, retirado: 1, buyCost: 0.04 },
        iccMonth: "noviembre",
        parkingRentOn: 3,
        off: ["rent", "flip"],
      }),
    ).toEqual({
      values: { buyCost: 0.04 },
      iccMonth: null,
      parkingRentOn: null,
      off: ["flip"],
    });
    expect(readDealSettings(null)).toEqual(NO_SETTINGS);
  });
});

/**
 * Lo que sostiene a una negociación congelada: si un número del owner mueve
 * la cuenta de un caso, mueve su hash, y si no la mueve lo deja quieto.
 */
describe("los hashes siguen a los números que mueven cada caso", () => {
  const ENVELOPE: BuildableEnvelope = {
    status: "computed",
    areaBasis: "parcel",
    landAreaM2: "500.00",
    footprintMaxM2: "350.00",
    fot: "1.5",
    fotMaxM2: "750.00",
    floors: 3,
    floorsBasis: "published",
    heightBoundM2: "1050.00",
    buildableM2: "750.00",
    binding: "fot",
    sensitivity: [],
  };
  const house = (parameters: DealParameters): DealContext => ({
    listingKey: "remax-ar.a",
    parameters,
    propertyType: "house",
    purchasedObject: {
      kind: "whole_parcel",
      basis: "listing_type",
      parcel: null,
    },
    condition: "to_renovate",
    priceUsd: 100_000,
    coveredAreaM2: 150,
    icc: {
      month: "2026-10",
      usdPerM2: 700,
      rateOn: "2026-10-30",
      arsPerUsd: 1500,
    },
    // Ancha: ninguna suba choca con el p75.
    band: { p25: 100_000, p50: 120_000, p75: 400_000, areaM2: 150 },
    newApartmentPerM2: { p25: 2_600, p50: 3_200, p75: 3_800 },
    apartmentPeers: 12,
    envelope: ENVELOPE,
    barrioIncidence: null,
    located: true,
  });
  const read = (parameters: DealParameters) => {
    const context = house(parameters);
    const cases = dealCases(context, {
      parking: {
        rent: {
          basis: "declared",
          n: null,
          usdPerMonth: { p25: 40, p50: 60, p75: 80 },
        },
        demand: { units: 300, buildings: 9 },
        roofRequired: true,
      },
    });
    const stresses = dealStresses(context, cases);
    return Object.fromEntries(
      DEAL_KINDS.map((kind) => {
        const result = cases[kind];
        const stress = stresses[kind];
        if (result.status !== "computed" || stress.status !== "computed")
          throw new Error(`${kind} no se calculó`);
        const { inputHash, ...figures } = result;
        const { strict, scenarios, rentYield } = stress;
        return [
          kind,
          {
            inputHash,
            output: JSON.stringify([figures, strict, scenarios, rentYield]),
          },
        ];
      }),
    );
  };
  const base = read(DEFAULT_DEAL_PARAMETERS);
  const moved = (key: DealParameterKey): number => {
    const { default: value, min, max } = DEAL_PARAMETER_SPECS[key];
    return (
      value + (max - value > value - min ? 1 : -1) * Math.min(value, 1) * 0.1
    );
  };

  it.each(DEAL_PARAMETER_KEYS)("%s", (key) => {
    const changed = read({ ...DEFAULT_DEAL_PARAMETERS, [key]: moved(key) });
    const hashedIn: readonly string[] = DEAL_PARAMETER_SPECS[key].hashedIn;
    for (const kind of DEAL_KINDS) {
      const sameHash = changed[kind].inputHash === base[kind].inputHash;
      expect(sameHash, `${key} en ${kind}`).toBe(!hashedIn.includes(kind));
      if (sameHash)
        expect(changed[kind].output, `${key} en ${kind}`).toBe(
          base[kind].output,
        );
    }
  });

  it("una cochera en alquiler lee la ocupación y los gastos de la playa", () => {
    const space = (parameters: DealParameters) => {
      const result = rentCase(
        { ...house(parameters), propertyType: "parking" },
        {
          monthlyUsd: { p25: 50, p50: 70, p75: 90 },
          basis: "declared",
          n: null,
          peers: 3,
        },
      );
      if (result.status !== "computed") throw new Error(result.gaps.join());
      return result;
    };
    const before = space(DEFAULT_DEAL_PARAMETERS);
    for (const change of [
      { parkingOccupancy: 0.8 },
      { parkingExpenses: 0.3 },
    ]) {
      const after = space({ ...DEFAULT_DEAL_PARAMETERS, ...change });
      expect(after.netYield).not.toBe(before.netYield);
      expect(after.inputHash).not.toBe(before.inputHash);
    }
  });
});

describe("build-schedule-cordoba-1.0.0", () => {
  const p = DEFAULT_DEAL_PARAMETERS;

  it("es el promedio de descontar cada mes de obra, entre el 20 y el 80 % del plazo", () => {
    // Suma de Riemann fina contra la fórmula cerrada.
    const steps = 18_000;
    let sum = 0;
    for (let i = 0; i < steps; i += 1)
      sum += 1 / requiredGrowth(6 + (18 * (i + 0.5)) / steps, p);
    expect(scheduledWorksDiscount(30, p)).toBeCloseTo(sum / steps, 9);
    expect(scheduledWorksDiscount(30, p)).toBeCloseTo(0.841245, 6);
  });

  it("queda entre descontar al principio y al final de la obra", () => {
    const value = scheduledWorksDiscount(30, p);
    expect(value).toBeLessThan(1 / requiredGrowth(6, p));
    expect(value).toBeGreaterThan(1 / requiredGrowth(24, p));
  });

  it("sin retorno exigido un dólar de obra vale un dólar", () => {
    expect(scheduledWorksDiscount(30, { ...p, annualReturn: 0 })).toBe(1);
  });

  it("un plazo más largo corre la obra con él", () => {
    expect(scheduledWorksDiscount(60, p)).toBeLessThan(
      scheduledWorksDiscount(30, p),
    );
  });

  it("la obra nueva y la reforma tienen su propio colchón", () => {
    expect(strictWorksFactorOf("develop", p)).toBe(1.1);
    expect(strictWorksFactorOf("expand", p)).toBe(1.1);
    expect(strictWorksFactorOf("flip", p)).toBe(1.25);
    expect(strictWorksFactorOf("parking", p)).toBe(1.25);
  });
});
