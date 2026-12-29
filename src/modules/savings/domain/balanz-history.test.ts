import { describe, expect, it } from "vitest";

import {
  syntheticBalanzEvolution,
  syntheticBalanzMovements,
} from "../infrastructure/synthetic-savings";

import { parseBalanzEvolution, parseBalanzMovements } from "./balanz-history";

const AT = "2026-12-29T20:00:00.000Z";
const WINDOW = { capturedAt: AT, from: "2026-10-01", to: "2026-12-29" };

describe("parseBalanzEvolution", () => {
  it("cruza el valor de cada día con lo ganado, y deja en null lo que no vino", () => {
    const body = syntheticBalanzEvolution(
      [
        { on: "2026-12-24", value: 100, gain: 0 },
        { on: "2026-12-28", value: 101.25, gain: 1.25 },
      ],
      "2026-12-28",
    );
    expect(parseBalanzEvolution(body, AT)).toEqual({
      ok: true,
      value: {
        part: "evolution",
        capturedAt: AT,
        days: [
          { on: "2026-12-24", valueUsd: "100", gainUsd: null },
          { on: "2026-12-28", valueUsd: "101.25", gainUsd: "1.25" },
        ],
      },
    });
  });

  it("rechaza entero lo que no conoce y nombra el campo, no el valor", () => {
    expect(parseBalanzEvolution("<html>", AT)).toMatchObject({
      ok: false,
      code: "not_json",
    });
    const broken = parseBalanzEvolution(
      '{"tenencia":[{"Fecha":"2026-12-28","Tenencia":987654}],"rendimiento":[]}',
      AT,
    );
    expect(broken).toMatchObject({ ok: false, code: "schema_mismatch" });
    expect(JSON.stringify(broken)).not.toContain("987654");
    const day = '{"Fecha":"28/12/2026","RendimientoAbs":1}';
    expect(
      parseBalanzEvolution(
        `{"tenencia":[{"Fecha":"28/12/2026","Tenencia":1}],"rendimiento":[${day},${day}]}`,
        AT,
      ),
    ).toMatchObject({ ok: false, code: "repeated_day" });
  });
});

describe("parseBalanzMovements", () => {
  it("lee cada fila con su moneda y sus dos fechas", () => {
    const parsed = parseBalanzMovements(syntheticBalanzMovements(), WINDOW);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value).toMatchObject(WINDOW);
    expect(parsed.value.rows.length).toBeGreaterThan(0);
    for (const row of parsed.value.rows)
      expect(row.tradedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
  });

  it("una moneda que no se midió rechaza la respuesta", () => {
    const body = JSON.stringify({
      movimiento: [
        {
          Concertacion: "2026-12-15",
          Liquidacion: "2026-12-15T00:00:00",
          descripcion: "Boleto / 1 / COMPRA / 1 / SYNA / $",
          ticker: "SYNA",
          TipoInstrumento: "Cedears",
          cantidad: 1,
          precio: 10,
          idMoneda: 99,
          importe: -10,
        },
      ],
    });
    expect(parseBalanzMovements(body, WINDOW)).toMatchObject({
      ok: false,
      code: "unknown_currency",
    });
  });

  it("una ventana sin movimientos es una respuesta válida", () => {
    expect(parseBalanzMovements('{"movimiento":[]}', WINDOW)).toMatchObject({
      ok: true,
      value: { rows: [] },
    });
  });
});
