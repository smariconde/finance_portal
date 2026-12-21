import { describe, expect, it } from "vitest";

import {
  AVM_PARAMETERS,
  closingPrices,
  fitAvm,
  foldOf,
  isLocationBiased,
  isMiscalibrated,
  nearestComparables,
  predictBand,
  predictLog,
  quantileSorted,
  readSegment,
  solveLinear,
  type AvmUnit,
} from "./avm-comparable";

/** Ruido determinista en [−a, a]. */
function noise(index: number, amplitude: number): number {
  const x = Math.sin(index * 12.9898) * 43758.5453;
  return (x - Math.floor(x) - 0.5) * 2 * amplitude;
}

const BARRIOS = ["centro", "norte", "sur", "cerro"] as const;
const BARRIO_EFFECT: Record<(typeof BARRIOS)[number], number> = {
  centro: 0.3,
  norte: 0,
  sur: -0.2,
  cerro: 0.5,
};

function unit(index: number, overrides: Partial<AvmUnit> = {}): AvmUnit {
  const barrio = BARRIOS[index % BARRIOS.length];
  const areaM2 = 40 + ((index * 37) % 160);
  const logPerM2 =
    Math.log(1500) -
    0.25 * Math.log(areaM2 / 80) +
    BARRIO_EFFECT[barrio] +
    noise(index, 0.15);
  const usdPerM2 = Math.exp(logPerM2);
  return {
    key: `remax-ar.u${String(index).padStart(3, "0")}`,
    propertyType: "apartment",
    usdPerM2,
    priceUsd: usdPerM2 * areaM2,
    areaM2,
    landAreaM2: null,
    rooms: 1 + (index % 4),
    bedrooms: null,
    bathrooms: index % 3 === 0 ? null : 1,
    parkingSpaces: null,
    ageYears: index % 5 === 0 ? null : (index * 7) % 40,
    floor: null,
    amenities: index % 2 === 0 ? ["balcony"] : [],
    condition: index % 7 === 0 ? "to_renovate" : "unknown",
    legalFlags: [],
    detailSeen: true,
    barrio,
    landValue: null,
    month: "2026-11",
    latitude: -31.4 + (index % 10) * 0.001,
    longitude: -64.18 + Math.floor(index / 10) * 0.001,
    ...overrides,
  };
}

const UNITS = Array.from({ length: 120 }, (_, index) => unit(index));
const WINDOW = {
  from: "2026-11-27T00:00:00.000Z",
  to: "2026-11-30T00:00:00.000Z",
};

describe("avm-comparable-1.3.0", () => {
  it("resuelve un sistema lineal y nombra uno singular", () => {
    expect(
      solveLinear(
        [
          [2, 1],
          [1, 3],
        ],
        [3, 5],
      ).map((x) => +x.toFixed(10)),
    ).toEqual([0.8, 1.4]);
    expect(() =>
      solveLinear(
        [
          [1, 2],
          [2, 4],
        ],
        [1, 2],
      ),
    ).toThrow("singular_system");
  });

  it("calcula cuantiles por interpolación lineal", () => {
    expect(quantileSorted([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantileSorted([1, 2, 3, 4], 0.25)).toBe(1.75);
    expect(quantileSorted([7], 0.75)).toBe(7);
    expect(() => quantileSorted([], 0.5)).toThrow("empty_quantile");
  });

  it("reparte en grupos fijos, sin reloj ni azar", () => {
    expect(foldOf("remax-ar.u001")).toBe(foldOf("remax-ar.u001"));
    const folds = new Set(UNITS.map((u) => foldOf(u.key)));
    expect(folds.size).toBe(AVM_PARAMETERS.folds);
  });

  it("recupera el efecto de barrio, contraído hacia la ciudad", () => {
    const model = fitAvm(UNITS);
    const effect = (b: string) => model.barrios.get(b)!.effect;
    expect(effect("cerro")).toBeGreaterThan(effect("centro"));
    expect(effect("centro")).toBeGreaterThan(effect("norte"));
    expect(effect("norte")).toBeGreaterThan(effect("sur"));
    // 30 avisos por barrio: la mitad del efecto, contraído.
    expect(model.barrios.get("cerro")!.n).toBe(30);
    expect(effect("cerro") - effect("sur")).toBeLessThan(0.7);
  });

  it("un atributo que falta toma la media del segmento, nunca cero", () => {
    const model = fitAvm(UNITS);
    const base = unit(3, { ageYears: null });
    const zero = unit(3, { ageYears: 0 });
    expect(predictLog(model, base)).not.toBe(predictLog(model, zero));
    expect(Number.isFinite(predictLog(model, unit(3, { barrio: null })))).toBe(
      true,
    );
  });

  it("publica una banda fuera de muestra calibrada", () => {
    const segment = readSegment({
      propertyType: "apartment",
      units: UNITS,
      window: WINDOW,
    });
    if (segment.status !== "published") throw new Error("refused");
    expect(segment.n).toBe(120);
    expect(segment.surfaceBasis).toBe("covered");
    expect(segment.validation.method).toBe("out_of_sample_folds");
    expect(Math.abs(segment.validation.coverage - 0.5)).toBeLessThanOrEqual(
      0.1,
    );
    expect(segment.validation.miscalibrated).toBe(false);
    expect(segment.validation.medianAbsError).toBeLessThan(0.15);
    for (const reading of segment.units.values()) {
      expect(reading.bandPerM2.p25).toBeLessThanOrEqual(reading.bandPerM2.p50);
      expect(reading.bandPerM2.p50).toBeLessThanOrEqual(reading.bandPerM2.p75);
      expect(reading.percentile).toBeGreaterThanOrEqual(0);
      expect(reading.percentile).toBeLessThanOrEqual(100);
      expect(Number.isInteger(reading.bandTotal.p50)).toBe(true);
    }
  });

  it("un aviso muy por debajo de lo esperado cae en un percentil bajo", () => {
    const cheap = unit(500, {
      barrio: "cerro",
      usdPerM2: 600,
      priceUsd: 600 * 80,
      areaM2: 80,
    });
    const segment = readSegment({
      propertyType: "apartment",
      units: [...UNITS, cheap],
      window: WINDOW,
    });
    if (segment.status !== "published") throw new Error("refused");
    expect(segment.units.get(cheap.key)!.percentile).toBeLessThan(5);
  });

  it("es determinista: el orden de entrada no cambia nada", () => {
    const a = readSegment({
      propertyType: "apartment",
      units: UNITS,
      window: WINDOW,
    });
    const b = readSegment({
      propertyType: "apartment",
      units: [...UNITS].reverse(),
      window: WINDOW,
    });
    if (a.status !== "published" || b.status !== "published")
      throw new Error("published");
    // El modelo lleva las funciones de su diseño: se compara lo que predice.
    const { model: modelA, ...restA } = a;
    const { model: modelB, ...restB } = b;
    expect(restB).toEqual(restA);
    for (const unit of UNITS.slice(0, 10))
      expect(predictBand(b, unit)).toEqual(predictBand(a, unit));
    expect(modelB.beta).toEqual(modelA.beta);
  });

  it("con vecinos, un barrio sin avisos toma el efecto de los que lo tocan", () => {
    const neighbors = new Map([
      ["centro", ["nuevo"]],
      ["nuevo", ["centro", "cerro"]],
      ["cerro", ["nuevo"]],
    ]);
    const model = fitAvm(UNITS, neighbors);
    const nuevo = model.barrios.get("nuevo")!;
    expect(nuevo.n).toBe(0);
    // Centro y cerro están arriba de la media de la ciudad: el barrio sin
    // avisos también, contraído hacia la ciudad por el n de sus vecinos.
    expect(nuevo.effect).toBeGreaterThan(0.1);
    expect(nuevo.effect).toBeGreaterThan(model.barrios.get("sur")!.effect);
    // Sin vecinos no hay efecto para un barrio sin avisos.
    expect(fitAvm(UNITS).barrios.has("nuevo")).toBe(false);
  });

  it("el segmento se queda con la contracción que menos erró fuera de muestra", () => {
    const neighbors = new Map([
      ["centro", ["norte"]],
      ["norte", ["centro", "sur"]],
      ["sur", ["norte"]],
    ]);
    const chosen = readSegment({
      propertyType: "apartment",
      units: UNITS,
      window: WINDOW,
      neighbors,
    });
    const city = readSegment({
      propertyType: "apartment",
      units: UNITS,
      window: WINDOW,
    });
    if (chosen.status !== "published" || city.status !== "published")
      throw new Error("published");
    expect(city.barrioPrior).toBe("city");
    expect(chosen.validation.medianAbsError).toBeLessThanOrEqual(
      city.validation.medianAbsError,
    );
    if (chosen.barrioPrior === "city") expect(chosen).toEqual(city);
  });

  it("predice la banda de una casa hipotética con el modelo entero", () => {
    const segment = readSegment({
      propertyType: "apartment",
      units: UNITS,
      window: WINDOW,
    });
    if (segment.status !== "published") throw new Error("published");
    const subject = UNITS[0];
    const band = predictBand(segment, subject);
    expect(band.perM2.p25).toBeLessThan(band.perM2.p50);
    expect(band.perM2.p50).toBeLessThan(band.perM2.p75);
    expect(band.total.p50).toBe(
      Math.round(
        Math.exp(
          predictLog(segment.model, subject) + segment.residualQuantiles.p50,
        ) * subject.areaM2,
      ),
    );
    // Terminada vale más que a reciclar en un modelo que aprendió el estado.
    const renovated = predictBand(segment, { ...subject, condition: "good" });
    const toRenovate = predictBand(segment, {
      ...subject,
      condition: "to_renovate",
    });
    expect(renovated.perM2.p50).not.toBe(toRenovate.perM2.p50);
  });

  it("lo que sólo dice la ficha entra con la ficha de la mitad del segmento (1.3.0)", () => {
    const seen = (share: number) =>
      UNITS.map((item, index) => ({
        ...item,
        detailSeen: index < UNITS.length * share,
      }));
    const namesOf = (units: readonly AvmUnit[]) =>
      fitAvm(units).design.specs.map((spec) => spec.name);
    expect(namesOf(seen(0.49))).not.toContain("condition_to_renovate");
    expect(namesOf(seen(0.49))).not.toContain("age");
    expect(namesOf(seen(0.5))).toContain("condition_to_renovate");
    // Sin la ficha, el estado no mueve el precio de referencia.
    const model = fitAvm(seen(0.49));
    expect(predictLog(model, { ...UNITS[0], condition: "good" })).toBe(
      predictLog(model, { ...UNITS[0], condition: "to_renovate" }),
    );
    // Un aviso sin ficha queda en la media, no «falta»: da igual qué publique.
    const half = fitAvm(seen(0.5));
    const unseen = { ...UNITS[0], detailSeen: false };
    expect(predictLog(half, { ...unseen, condition: "good" })).toBe(
      predictLog(half, { ...unseen, condition: "to_renovate" }),
    );
  });

  it("un segmento de varios tipos lleva el tipo como atributo (1.3.0)", () => {
    const mixed = UNITS.map((item, index) =>
      index % 3 === 0
        ? {
            ...item,
            propertyType: "house" as const,
            usdPerM2: item.usdPerM2 * 0.6,
            priceUsd: item.priceUsd * 0.6,
          }
        : item,
    );
    const model = fitAvm(mixed);
    const house = { ...UNITS[1], propertyType: "house" as const };
    expect(predictLog(model, house)).toBeLessThan(
      predictLog(model, UNITS[1]) - 0.3,
    );
  });

  it("niega la banda con menos de 30 unidades y dice cuántas faltan", () => {
    expect(
      readSegment({
        propertyType: "ph",
        units: UNITS.slice(0, 28),
        window: WINDOW,
      }),
    ).toEqual({
      status: "comparable_band_unavailable",
      version: "avm-comparable-1.3.0",
      propertyType: "ph",
      n: 28,
      missing: 2,
    });
  });

  it("mal calibrada: la cobertura a más de 10 puntos del 50 %", () => {
    expect(isMiscalibrated(0.5)).toBe(false);
    expect(isMiscalibrated(0.4)).toBe(false);
    expect(isMiscalibrated(0.6)).toBe(false);
    expect(isMiscalibrated(0.399)).toBe(true);
    expect(isMiscalibrated(0.601)).toBe(true);
    expect(isMiscalibrated(1)).toBe(true);
  });

  it("elige ocho comparables cercanos con superficie de ±30 %", () => {
    const subject = UNITS[0];
    const comps = nearestComparables(subject, UNITS);
    expect(comps.length).toBeLessThanOrEqual(8);
    for (const comp of comps) {
      const peer = UNITS.find((u) => u.key === comp.key)!;
      expect(Math.abs(peer.areaM2 - subject.areaM2)).toBeLessThanOrEqual(
        0.3 * subject.areaM2,
      );
      expect(comp.key).not.toBe(subject.key);
    }
    const distances = comps.map((c) => c.distanceM!);
    expect([...distances].sort((a, b) => a - b)).toEqual(distances);
  });

  it("sin pin, los comparables del mismo barrio van primero", () => {
    const subject = unit(0, { latitude: null, longitude: null });
    const comps = nearestComparables(subject, UNITS);
    expect(comps[0].distanceM).toBeNull();
    expect(comps[0].sameBarrio).toBe(true);
  });

  it("descuento de cierre: 0, 5 y 10 %", () => {
    expect(closingPrices(100_000)).toEqual([
      { discount: 0, priceUsd: 100_000 },
      { discount: 0.05, priceUsd: 95_000 },
      { discount: 0.1, priceUsd: 90_000 },
    ]);
  });
});

describe("avm-comparable-1.2.0 (F13-15)", () => {
  /**
   * Un mercado donde el precio sigue al valor de la tierra dentro de cada
   * barrio: un barrio solo no alcanza a explicarlo, la tierra sí.
   */
  const LAND = Array.from({ length: 150 }, (_, index) => {
    const landValue = 50_000 * Math.exp((index % 15) / 5);
    const base = unit(index);
    const usdPerM2 =
      base.usdPerM2 *
      Math.pow(landValue / 150_000, 0.6) *
      Math.exp(noise(index + 7, 0.05));
    return { ...base, landValue, usdPerM2, priceUsd: usdPerM2 * base.areaM2 };
  });

  const published = (units: readonly AvmUnit[]) => {
    const segment = readSegment({
      propertyType: "apartment",
      units,
      window: WINDOW,
    });
    if (segment.status !== "published") throw new Error(segment.status);
    return segment;
  };

  it("el valor de la tierra entra como atributo y baja el error fuera de muestra", () => {
    const withLand = published(LAND);
    const without = published(LAND.map((u) => ({ ...u, landValue: null })));
    expect(withLand.validation.medianAbsError).toBeLessThan(
      without.validation.medianAbsError / 2,
    );
    // Más tierra, más caro: el modelo lo recupera para un aviso hipotético.
    const cheap = predictLog(withLand.model, { ...LAND[0], landValue: 60_000 });
    const dear = predictLog(withLand.model, { ...LAND[0], landValue: 600_000 });
    expect(dear).toBeGreaterThan(cheap);
  });

  it("un valor de la tierra que falta toma la media, nunca cero", () => {
    const segment = published(LAND);
    const missing = predictLog(segment.model, { ...LAND[3], landValue: null });
    expect(Number.isFinite(missing)).toBe(true);
    expect(missing).not.toBe(
      predictLog(segment.model, { ...LAND[3], landValue: 1 }),
    );
  });

  it("elige k de la grilla por el menor error y lo publica", () => {
    const segment = published(UNITS);
    expect(AVM_PARAMETERS.barrioShrinkGrid).toContain(segment.barrioShrinkK);
    // 30 avisos por barrio con efectos fuertes: contraer poco erra menos.
    expect(segment.barrioShrinkK).toBeLessThan(30);
    const strict = fitAvm(UNITS, undefined, 30);
    const loose = fitAvm(UNITS, undefined, 1);
    expect(loose.barrios.get("cerro")!.effect).toBeGreaterThan(
      strict.barrios.get("cerro")!.effect,
    );
  });

  it("mide el sesgo por tercil de la tierra con 90 avisos o más", () => {
    const bias = published(LAND).validation.locationBias;
    if (bias.status !== "measured") throw new Error(bias.status);
    expect(bias.terciles.map((t) => t.n)).toEqual([50, 50, 50]);
    expect(bias.terciles[0].fromLandValue).toBeLessThan(
      bias.terciles[2].fromLandValue,
    );
    expect(bias.biased).toBe(
      bias.terciles.some((t) => isLocationBiased(t.belowP25)),
    );
    expect(published(UNITS).validation.locationBias).toEqual({
      status: "insufficient",
      withLandValue: 0,
    });
  });

  it("sesgada: un tercil a más de 10 puntos del 25 % debajo del p25", () => {
    expect(isLocationBiased(0.25)).toBe(false);
    expect(isLocationBiased(0.15)).toBe(false);
    expect(isLocationBiased(0.35)).toBe(false);
    expect(isLocationBiased(0.149)).toBe(true);
    expect(isLocationBiased(0.351)).toBe(true);
  });
});
