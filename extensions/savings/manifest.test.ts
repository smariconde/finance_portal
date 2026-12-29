import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { SAVINGS_EXTENSION_ID } from "../../src/modules/savings/domain/savings-reading";

import {
  BALANZ_READ_ROUTES,
  balanzPath,
  evolutionFrom,
  sessionAccountOf,
} from "./capture/balanz-routes";
import { isToriiBase, TORII_ORIGINS } from "./capture/torii";
import { BALANZ_MATCHES, SAVINGS_MANIFEST } from "./manifest";

describe("lo que la extensión de Ahorros puede hacer (ADR 0094)", () => {
  it("corre sólo en Balanz, tiene dos permisos y sólo llega a Torii", () => {
    expect(BALANZ_MATCHES).toEqual(["https://clientes.balanz.com/*"]);
    expect(SAVINGS_MANIFEST.permissions).toEqual(["storage", "alarms"]);
    expect(SAVINGS_MANIFEST.host_permissions).toEqual([...TORII_ORIGINS]);
    expect(JSON.stringify(SAVINGS_MANIFEST)).not.toContain("balanz.com");
  });

  it("la clave del manifest da el ID que exige el endpoint", () => {
    const id = createHash("sha256")
      .update(Buffer.from(SAVINGS_MANIFEST.key, "base64"))
      .digest("hex")
      .slice(0, 32)
      .replace(/[0-9a-f]/gu, (digit) =>
        String.fromCharCode(97 + Number.parseInt(digit, 16)),
      );
    expect(id).toBe(SAVINGS_EXTENSION_ID);
  });

  it("a Balanz le pide tres rutas, de consulta", () => {
    expect(BALANZ_READ_ROUTES).toEqual([
      "estadodecuenta",
      "evoluciondecartera",
      "movimientos",
    ]);
    const range = { from: "2026-10-01", to: "2026-12-29" };
    expect(balanzPath("900001", { kind: "portfolio", on: "2026-12-29" })).toBe(
      "/api/v1/estadodecuenta/900001?Fecha=20261229&ta=1&idMoneda=1",
    );
    expect(balanzPath("900001", { kind: "evolution", ...range })).toBe(
      "/api/v1/evoluciondecartera/900001?FechaDesde=20261001&FechaHasta=20261229&idMoneda=2&Tenencia=1&Eventos=1",
    );
    expect(balanzPath("900001", { kind: "movements", ...range })).toBe(
      "/api/v1/movimientos/900001?FechaDesde=20261001&FechaHasta=20261229&ic=0",
    );
    expect(() =>
      balanzPath("../orden", { kind: "portfolio", on: "2026-12-29" }),
    ).toThrow();
    expect(() =>
      balanzPath("900001", { kind: "movements", from: "hoy", to: "x&y=1" }),
    ).toThrow();
  });

  it.each([
    ["2026-12-29", "2024-01-29"],
    // Febrero no tiene 31: se usa su último día.
    ["2027-01-31", "2024-02-29"],
  ])("la evolución de %s se pide desde %s", (today, from) => {
    expect(evolutionFrom(today)).toBe(from);
  });

  it.each([
    ["GET", "/api/v1/rendimiento/900001?x=1", "900001"],
    ["get", "/api/v1/movimientos/900001", "900001"],
    ["POST", "/api/v1/movimientos/900001", null],
    ["GET", "/api/v1/auth/login", null],
    ["GET", "/api/v1/ordenes/900001", null],
    ["GET", "/api/v1/transferencias/900001", null],
    ["GET", "/api/v1/movimientos/900001/detalle", null],
  ])("%s %s → %s", (method, path, account) => {
    expect(
      sessionAccountOf(new URL(path, "https://clientes.balanz.com"), method),
    ).toBe(account);
  });

  it.each([
    ["https://finance-portal-flame.vercel.app", true],
    ["http://127.0.0.1:3000", true],
    ["http://localhost:3000/", true],
    ["https://finance-portal-flame.vercel.app/otra", false],
    ["https://finance-portal-flame.vercel.app.ejemplo.com", false],
    ["https://x@finance-portal-flame.vercel.app", false],
    ["https://ejemplo.com", false],
    ["nada", false],
  ])("dirección de Torii %s → %s", (value, accepted) => {
    expect(isToriiBase(value)).toBe(accepted);
  });
});
