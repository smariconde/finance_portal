import { describe, expect, it } from "vitest";

import {
  syntheticBalanzPortfolio,
  syntheticSavingsReading,
} from "../infrastructure/synthetic-savings";

import { parseBalanzPortfolio } from "./balanz-portfolio";

const TAKEN = { capturedAt: "2026-12-29T20:00:00.000Z", on: "2026-12-29" };
const base = () => JSON.parse(syntheticBalanzPortfolio());
const read = (body: unknown) =>
  parseBalanzPortfolio(
    typeof body === "string" ? body : JSON.stringify(body),
    TAKEN,
  );

describe("parseBalanzPortfolio", () => {
  it("reduce la respuesta a lo que se guarda", () => {
    expect(read(syntheticBalanzPortfolio())).toEqual({
      ok: true,
      value: syntheticSavingsReading(),
    });
  });

  it("lee cada número de su texto, sin pasar por un double", () => {
    const body = syntheticBalanzPortfolio().replace(
      `"TotalPesos":4310001`,
      `"TotalPesos":90071992547409.931234`,
    );
    const result = read(body);
    expect(result.ok && result.value.totalArs).toBe("90071992547409.931234");
  });

  it("nombra el campo que falta o cambió, nunca su valor", () => {
    const missing = base();
    delete missing.tenencia[1].ValorInicial;
    expect(read(missing)).toEqual({
      ok: false,
      code: "schema_mismatch",
      path: "tenencia[1].ValorInicial",
    });
    const text = base();
    text.tenenciaActual[0].TotalPesos = "un texto privado";
    expect(read(text)).toEqual({
      ok: false,
      code: "schema_mismatch",
      path: "tenenciaActual[0].TotalPesos",
    });
  });

  it("rechaza lo que no es la cartera en pesos", () => {
    expect(read("<html>").ok).toBe(false);
    expect(read("<html>")).toMatchObject({ code: "not_json" });
    const dollars = base();
    dollars.tenencia[0].idMoneda = 2;
    expect(read(dollars)).toMatchObject({ code: "not_in_pesos" });
    expect(read({ ...base(), liquidez: [] })).toMatchObject({
      code: "cash_missing",
    });
    const rate = base();
    rate.tenenciaActual[0].CotizacionMEP = 0;
    expect(read(rate)).toMatchObject({ code: "reading_invalid", path: "mep" });
  });

  it("un saldo en una moneda desconocida frena la lectura; en cero, no", () => {
    const other = base();
    other.liquidez.push({ idMoneda: 9, DInm: 0, Cotizacion: 1200 });
    expect(read(other).ok).toBe(true);
    other.liquidez[3].DInm = 5;
    expect(read(other)).toMatchObject({ code: "unknown_currency" });
  });

  it("una cuenta sin tenencias es una lectura válida", () => {
    const empty = read({ ...base(), tenencia: [] });
    expect(empty.ok && empty.value.positions).toEqual([]);
  });
});
