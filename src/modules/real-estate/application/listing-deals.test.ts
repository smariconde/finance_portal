import { describe, expect, it } from "vitest";

import { DECLARED_ICC_CORDOBA } from "../domain/deal-parameters";
import { iccInUsd } from "./listing-deals";

describe("iccInUsd", () => {
  it("convierte el ICC declarado al mayorista del cierre de su mes", () => {
    const icc = iccInUsd([
      { on: "2026-10-29", arsPerUsd: 1500 },
      { on: "2026-10-30", arsPerUsd: 1537.3487 },
      { on: "2026-11-02", arsPerUsd: 1544.6507 },
    ]);
    expect(icc).toEqual({
      month: DECLARED_ICC_CORDOBA.month,
      usdPerM2: Number(DECLARED_ICC_CORDOBA.arsPerM2) / 1537.3487,
      rateOn: "2026-10-30",
      arsPerUsd: 1537.3487,
    });
    expect(Math.round(icc!.usdPerM2)).toBe(694);
  });

  it("sin tipo de cambio dentro de los siete días no convierte", () => {
    expect(iccInUsd([])).toBeNull();
    expect(iccInUsd([{ on: "2026-10-20", arsPerUsd: 1500 }])).toBeNull();
  });
});
