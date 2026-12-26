import { describe, expect, it } from "vitest";

import {
  cafciFund,
  cafciHeader,
  syntheticCafciSheet,
} from "@/modules/wealth/infrastructure/synthetic-cafci-sheet";

import { parseCafciFunds } from "./cafci-funds";

const MONEY = "Mercado de Dinero Peso Argentina";

describe("CAFCI daily sheet", () => {
  it("keeps the declared funds with what CAFCI says they are", () => {
    const parsed = parseCafciFunds(
      syntheticCafciSheet({
        [MONEY]: [cafciFund("2565"), cafciFund("9999", { E: "roto" })],
        "Renta Mixta Dolar Estadounidense": [
          cafciFund("5780", { AK: "USD", AL: "1", J: "", T: "", AD: "0.5" }),
        ],
      }),
    );
    expect(parsed).toEqual({
      ok: true,
      value: [
        {
          code: "2565",
          name: "Fondo 2565 - Clase A",
          kind: "money_market",
          currency: "ARS",
          on: "2026-12-24",
          shareValue: "20063.87",
          monthChange: "1.346",
          monthFrom: "2026-11-30",
          redemptionDays: 0,
          annualCost: "2.961",
          tradingCost: "0",
          rating: "AAf.ar",
          minimum: "1",
        },
        expect.objectContaining({
          code: "5780",
          kind: "mixed",
          currency: "USD",
          monthChange: null,
          monthFrom: null,
          redemptionDays: 1,
          tradingCost: "0.5",
          rating: null,
        }),
      ],
    });
  });

  it("keeps a fall as a fall", () => {
    const parsed = parseCafciFunds(
      syntheticCafciSheet({ [MONEY]: [cafciFund("2565", { J: "-0.250" })] }),
    );
    expect(parsed.ok && parsed.value[0]!.monthChange).toBe("-0.25");
  });

  it("names what changed instead of reading around it", () => {
    const code = (funds: Parameters<typeof syntheticCafciSheet>[0]) => {
      const parsed = parseCafciFunds(syntheticCafciSheet(funds));
      return parsed.ok ? "ok" : `${parsed.code}:${parsed.path}`;
    };
    for (const [change, path] of [
      [{ E: "31/02/26" }, "date"],
      [{ F: "0.000" }, "value"],
      [{ F: "1.984,56" }, "value"],
      [{ AK: "USB" }, "currency"],
      [{ J: "n/d" }, "month"],
      [{ AL: "" }, "redemption"],
      [{ AE: "" }, "cost"],
    ] as const) {
      expect(code({ [MONEY]: [cafciFund("2565", change)] })).toBe(
        `schema_changed:fund_2565.${path}`,
      );
    }
    expect(code({ [MONEY]: [cafciFund("2565"), cafciFund("2565")] })).toBe(
      "schema_changed:fund_2565.repeated",
    );
    expect(code({ [MONEY]: [cafciFund("9999")] })).toBe(
      "schema_changed:no_funds",
    );
  });

  it("refuses a moved column and a body that is not a workbook", () => {
    expect(
      parseCafciFunds(
        syntheticCafciSheet(
          { [MONEY]: [cafciFund("2565")] },
          { ...cafciHeader, AL: "Otra cosa" },
        ),
      ),
    ).toMatchObject({ code: "schema_changed", path: "header.AL" });
    expect(parseCafciFunds(new TextEncoder().encode("<html>"))).toMatchObject({
      code: "not_xlsx",
    });
  });
});
