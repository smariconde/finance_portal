import { describe, expect, it } from "vitest";

import { indexBook, type IndexPoint } from "./index-book";
import { tamarMargin } from "./tamar-margin";

const day = (from: string, offset: number) =>
  new Date(Date.parse(from) + offset * 86_400_000).toISOString().slice(0, 10);
const daily = (
  from: string,
  days: number,
  value: (index: number) => number,
  weekdaysOnly = true,
): IndexPoint[] =>
  Array.from({ length: days }, (_, index) => ({
    on: day(from, index),
    value: value(index),
  })).filter(
    ({ on }) => !weekdaysOnly || ![0, 6].includes(new Date(on).getUTCDay()),
  );

// Un feriado inventado: el 2026-12-08 no publicó mayorista.
const wholesale = daily("2026-06-01", 207, (index) => 1000 + index).filter(
  ({ on }) => on !== "2026-12-08",
);
const cer = daily("2026-06-01", 230, (index) => 100 + index, false);
const tamar = daily("2026-06-01", 206, () => 24);
const book = indexBook({ cer, wholesale, tamar });
const valueOn = (points: readonly IndexPoint[], on: string) =>
  points.find((point) => point.on === on)!.value;

describe("bond indexes", () => {
  it("counts business days over the published wholesale rate", () => {
    // El 24 publicó; el 25 es feriado. Tres hábiles antes del 28: 24, 23, 22.
    expect(wholesale.at(-1)!.on).toBe("2026-12-24");
    expect(book.wholesaleFor("2026-12-28")).toBe(
      valueOn(wholesale, "2026-12-22"),
    );
    // Diez antes del 28 saltean el feriado del 8 sólo si caen más atrás.
    expect(book.cerRatio("2026-07-01", "2026-12-28")).toBeCloseTo(
      valueOn(cer, "2026-12-11") / valueOn(cer, "2026-06-17"),
      12,
    );
    expect(book.cerRatio("2026-07-01", "2026-12-21")).toBeCloseTo(
      valueOn(cer, "2026-12-04") / valueOn(cer, "2026-06-17"),
      12,
    );
  });

  it("is null when the index does not reach, never another day's value", () => {
    expect(book.cerRatio("2026-06-03", "2026-12-28")).toBeNull();
    expect(book.wholesaleFor("2027-01-20")).toBeNull();
    const stale = indexBook({ cer: [], wholesale, tamar: tamar.slice(0, 50) });
    expect(stale.cerRatio("2026-07-01", "2026-12-28")).toBeNull();
    expect(stale.tamarFor("2026-07-01", "2026-12-28", "2027-06-30")).toBeNull();
    const empty = indexBook({ cer: [], wholesale: [], tamar: [] });
    expect(empty.wholesaleFor("2026-12-28")).toBeNull();
  });

  it("averages what already counts and keeps the latest rate ahead", () => {
    const rising = indexBook({
      cer,
      wholesale,
      tamar: tamar.map((point) =>
        point.on < "2026-12-01" ? point : { ...point, value: 30 },
      ),
    });
    const reading = rising.tamarFor("2026-07-01", "2026-12-28", "2027-12-30")!;
    expect(reading.latest).toBe(30);
    expect(reading.soFar).toBeGreaterThan(24);
    expect(reading.soFar).toBeLessThan(25);
    expect(reading.wholeLife).toBeGreaterThan(28);
    expect(reading.wholeLife).toBeLessThan(30);
  });
});

describe("margin over TAMAR", () => {
  const read = (margin: number, price?: number) => {
    const input = {
      issuedOn: "2026-07-01",
      settlesOn: "2026-12-28",
      maturesOn: "2027-12-30",
      margin,
      feePercent: 0.5,
      book,
    };
    const at = (value: number) => {
      const reading = tamarMargin({ ...input, price: value })!;
      if (!reading.result.ok) throw new Error(reading.result.gap);
      return { ...reading.result.value, pesoYield: reading.pesoYield };
    };
    return at(price ?? Number(at(100).technicalValue));
  };

  it("is near zero at par without a margin, and near the margin with one", () => {
    expect(Number(read(0).tir)).toBeCloseTo(0, 0);
    expect(Number(read(0).parity)).toBeCloseTo(100, 6);
    // Seis puntos de TNA son algo más en tasa efectiva sobre 1 + TAMAR.
    expect(Number(read(6).tir)).toBeGreaterThan(5);
    expect(Number(read(6).tir)).toBeLessThan(7);
  });

  it("falls as the price rises, and with the fee", () => {
    const cheap = read(6, 110);
    const dear = read(6, 125);
    expect(Number(cheap.tir)).toBeGreaterThan(Number(dear.tir));
    expect(Number(cheap.tirAfterFee)).toBeLessThan(Number(cheap.tir));
    expect(Number(cheap.pesoYield)).toBeGreaterThan(Number(cheap.tir));
  });

  it("refuses a price that is not positive", () => {
    expect(
      tamarMargin({
        issuedOn: "2026-07-01",
        settlesOn: "2026-12-28",
        maturesOn: "2027-12-30",
        margin: 0,
        price: 0,
        feePercent: 0,
        book,
      }),
    ).toMatchObject({ result: { ok: false, gap: "price_not_positive" } });
  });
});
