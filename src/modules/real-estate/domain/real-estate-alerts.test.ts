import { describe, expect, it } from "vitest";

import {
  ALERT_MESSAGE_MAX_CHARS,
  alertMessage,
  baselineMessage,
  diffAlerts,
  REAL_ESTATE_ALERTS_VERSION,
  type AlertSnapshot,
  type AlertUnit,
} from "./real-estate-alerts";

function unit(overrides: Partial<AlertUnit> = {}): AlertUnit {
  return {
    key: "remax-ar.uno",
    propertyType: "house",
    barrio: "Sintético Norte",
    address: "Calle 1 100",
    verdict: "passes",
    bestKind: "flip",
    margin: 0.12,
    price: { amount: 85_000, currency: "USD" },
    followed: false,
    removed: false,
    ...overrides,
  };
}

function snapshot(
  units: Record<string, AlertUnit>,
  theses: AlertSnapshot["theses"] = {},
): AlertSnapshot {
  return { version: REAL_ESTATE_ALERTS_VERSION, units, theses };
}

const CONTEXT = {
  baseUrl: "https://portal.example",
  evaluatedAt: "2026-12-17T13:42:00.000Z",
};

describe("diffAlerts", () => {
  it("dice lo que entra en «pasa» o «casi» y lo que sube de «casi» a «pasa»", () => {
    const before = snapshot({
      b: unit({ key: "remax-ar.b", verdict: "almost", margin: -0.05 }),
      c: unit({ key: "remax-ar.c", verdict: "passes" }),
    });
    const after = snapshot({
      a: unit({ key: "remax-ar.a", verdict: "almost", margin: -0.1 }),
      b: unit({ key: "remax-ar.b", verdict: "passes", margin: 0.02 }),
      c: unit({ key: "remax-ar.c", verdict: "passes" }),
    });

    const { lines } = diffAlerts(before, after);

    expect(lines.map((line) => [line.kind, line.unitKey])).toEqual([
      ["entered", "b"],
      ["entered", "a"],
    ]);
    expect(lines[0]).toMatchObject({ from: "almost" });
    expect(lines[1]).toMatchObject({ from: null });
  });

  it("no avisa lo que deja de pasar ni lo que baja de «pasa» a «casi»", () => {
    const before = snapshot({
      a: unit({ verdict: "passes" }),
      b: unit({ key: "remax-ar.b", verdict: "passes" }),
    });
    const after = snapshot({
      b: unit({ key: "remax-ar.b", verdict: "almost" }),
    });

    expect(diffAlerts(before, after).lines).toEqual([]);
  });

  it("avisa una baja de lo seguido o candidato en la misma moneda, nunca de otra", () => {
    const before = snapshot({
      seguida: unit({
        key: "remax-ar.s",
        verdict: "no",
        followed: true,
        price: { amount: 100_000, currency: "USD" },
      }),
      candidata: unit({
        key: "remax-ar.c",
        price: { amount: 90_000, currency: "USD" },
      }),
      pesos: unit({
        key: "remax-ar.p",
        followed: true,
        price: { amount: 100_000_000, currency: "ARS" },
      }),
    });
    const after = snapshot({
      seguida: unit({
        key: "remax-ar.s",
        verdict: "no",
        followed: true,
        price: { amount: 95_000, currency: "USD" },
      }),
      candidata: unit({
        key: "remax-ar.c",
        price: { amount: 81_000, currency: "USD" },
      }),
      pesos: unit({
        key: "remax-ar.p",
        followed: true,
        price: { amount: 90_000, currency: "USD" },
      }),
    });

    const { lines } = diffAlerts(before, after);

    expect(lines.map((line) => [line.kind, line.unitKey])).toEqual([
      ["price_cut", "candidata"],
      ["price_cut", "seguida"],
    ]);
    expect(lines[0]).toMatchObject({ from: 90_000, to: 81_000 });
  });

  it("avisa una vez lo seguido que se dio de baja", () => {
    const active = unit({ followed: true, verdict: "no" });
    const gone = unit({ followed: true, verdict: "none", removed: true });

    expect(
      diffAlerts(snapshot({ a: active }), snapshot({ a: gone })).lines,
    ).toEqual([{ kind: "gone", unitKey: "a", unit: gone }]);
    expect(
      diffAlerts(snapshot({ a: gone }), snapshot({ a: gone })).lines,
    ).toEqual([]);
  });

  it("lista lo nuevo de cada tesis aparte, y no repite lo que ya estaba", () => {
    const units = { a: unit(), b: unit({ key: "remax-ar.b" }) };
    const before = snapshot(units, {
      t1: { name: "Flips norte", units: ["a"] },
    });
    const after = snapshot(units, {
      t1: { name: "Flips norte", units: ["a", "b"] },
    });

    expect(
      diffAlerts(before, after).lines.map((line) => [line.kind, line.unitKey]),
    ).toEqual([["thesis", "b"]]);
  });

  it("repetir la misma corrida no dice nada", () => {
    const same = snapshot(
      { a: unit(), b: unit({ key: "remax-ar.b", followed: true }) },
      { t: { name: "T", units: ["a"] } },
    );

    expect(diffAlerts(same, same).lines).toEqual([]);
  });
});

describe("alertMessage", () => {
  it("sin novedades no hay mensaje", () => {
    expect(alertMessage({ lines: [] }, CONTEXT)).toBeNull();
  });

  it("escribe cada línea con ícono, cifra y enlace a la ficha, en hora de Buenos Aires", () => {
    const after = snapshot({
      a: unit({ address: "Av. <Colón> & 1" }),
      b: unit({
        key: "remax-ar.b",
        verdict: "almost",
        bestKind: "develop",
        margin: -0.08,
        price: { amount: 120_000, currency: "USD" },
      }),
    });
    const text = alertMessage(diffAlerts(snapshot({}), after), CONTEXT)!;

    expect(text).toBe(
      [
        '🏠 <a href="https://portal.example/inmuebles">Inmuebles</a> · 17/12 10:42',
        [
          "<b>✅ Pasan (1)</b>",
          '• Flip · margen +12 % · US$ 85.000 · <a href="https://portal.example/inmuebles/remax-ar.uno">Av. &lt;Colón&gt; &amp; 1, Sintético Norte</a>',
        ].join("\n"),
        [
          "<b>🟡 Casi (1)</b>",
          '• Desarrollo · margen −8 % · US$ 120.000 · <a href="https://portal.example/inmuebles/remax-ar.b">Calle 1 100, Sintético Norte</a>',
        ].join("\n"),
      ].join("\n\n"),
    );
  });

  it("escribe una baja con su cifra de antes y de ahora, y sin enlaces fuera de Production", () => {
    const before = snapshot({ a: unit({ followed: true }) });
    const after = snapshot({
      a: unit({ followed: true, price: { amount: 80_000, currency: "USD" } }),
    });
    const text = alertMessage(diffAlerts(before, after), {
      ...CONTEXT,
      baseUrl: null,
    })!;

    expect(text).toContain("<b>📉 Bajaron (1)</b>");
    expect(text).toContain(
      "• US$ 85.000 → US$ 80.000 (−6 %) · la seguís · Calle 1 100, Sintético Norte",
    );
    expect(text).not.toContain("<a ");
  });

  it("no pasa del tope: muestra menos líneas y dice cuántas quedaron afuera", () => {
    const units: Record<string, AlertUnit> = {};
    for (let index = 0; index < 120; index += 1)
      units[`u${index}`] = unit({
        key: `remax-ar.${"x".repeat(40)}${index}`,
        address: `Una dirección bastante larga número ${index}`,
      });
    const text = alertMessage(
      diffAlerts(snapshot({}), snapshot(units)),
      CONTEXT,
    )!;

    expect(text.length).toBeLessThanOrEqual(ALERT_MESSAGE_MAX_CHARS);
    expect(text).toContain("<b>✅ Pasan (120)</b>");
    expect(text).toMatch(/… y \d+ más/u);
    // Ninguna línea queda cortada: cada enlace abre y cierra.
    expect(text.split("<a ").length).toBe(text.split("</a>").length);
  });
});

describe("baselineMessage", () => {
  it("confirma que las alertas andan con los conteos, sin listar nada", () => {
    const text = baselineMessage(
      snapshot({
        a: unit(),
        b: unit({ key: "remax-ar.b", verdict: "almost" }),
        c: unit({ key: "remax-ar.c", verdict: "no", followed: true }),
      }),
      CONTEXT,
    );

    expect(text).toContain("✅ 1 pasan · 🟡 1 casi · 👁 1 seguidas");
    expect(text).not.toContain("remax-ar.");
  });
});
