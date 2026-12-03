import { describe, expect, it } from "vitest";

import { saleObjectSignal, SALE_OBJECT_PHRASES } from "./sale-object";

const of = (...texts: (string | null)[]) => saleObjectSignal(texts);

describe("sale-object-1.0.0", () => {
  it("proposes a business goodwill sale from the description", () => {
    expect(
      of("Casa en Alta Córdoba", "Se vende FONDO DE COMERCIO de panadería"),
    ).toEqual({ reason: "business_goodwill", phrase: "fondo_de_comercio" });
    expect(of(null, "Valor llave y mercadería incluidos")?.phrase).toBe(
      "valor_llave",
    );
    expect(of("Venta de negocio en zona centro", null)?.phrase).toBe(
      "venta_de_negocio",
    );
    expect(of(null, "Negocio funcionando hace 12 años")?.phrase).toBe(
      "negocio_funcionando",
    );
  });

  it("does not read a turnkey or handed-over key as goodwill", () => {
    expect(of("Casa llave en mano", "Entrega de llaves inmediata")).toBeNull();
  });

  it("proposes a partial price when installments remain", () => {
    expect(of(null, "Departamento por plan, faltan 60 cuotas")).toEqual({
      reason: "partial_price",
      phrase: "cuotas_restantes",
    });
    expect(of(null, "Saldo de 48 cuotas en pesos")?.phrase).toBe(
      "cuotas_restantes",
    );
    expect(of(null, "Plan de ahorro con 30 cuotas pagas")?.phrase).toBe(
      "plan_de_ahorro",
    );
    expect(of(null, "Tiene 30 cuotas pagadas")?.phrase).toBe("cuotas_pagas");
  });

  it("leaves a development's down payment and installments alone", () => {
    expect(
      of(null, "Financiación: anticipo del 40% y 24 cuotas en dólares"),
    ).toBeNull();
  });

  it("proposes rights, bare ownership and fractional shares", () => {
    expect(of(null, "Cesión de boleto de compraventa")?.reason).toBe(
      "rights_transfer",
    );
    expect(of(null, "Venta de derechos y acciones")?.reason).toBe(
      "rights_transfer",
    );
    expect(of(null, "Se vende la nuda propiedad")?.reason).toBe(
      "bare_ownership",
    );
    expect(of(null, "Con reserva de usufructo vitalicio")?.reason).toBe(
      "bare_ownership",
    );
    expect(of(null, "Se vende cuotaparte")?.reason).toBe("fractional_share");
    expect(of(null, "Se vende el 50% indiviso")?.reason).toBe(
      "fractional_share",
    );
    expect(of(null, "Parte indivisa del inmueble")?.reason).toBe(
      "fractional_share",
    );
  });

  it("does not read possession rights as a rights transfer", () => {
    // La posesión es un rasgo legal (`listing-features`), no otro objeto.
    expect(of(null, "Venta de derechos posesorios")).toBeNull();
  });

  it("takes the first reason by precedence", () => {
    expect(
      of(null, "Cuotaparte del fondo de comercio y su valor llave")?.reason,
    ).toBe("business_goodwill");
  });

  it("proposes nothing without a phrase or without text", () => {
    expect(
      of("Casa 3 dormitorios", "Excelente estado, apto crédito"),
    ).toBeNull();
    expect(of(null, null)).toBeNull();
    expect(of()).toBeNull();
  });

  it("declares every phrase code once", () => {
    expect(new Set(SALE_OBJECT_PHRASES).size).toBe(SALE_OBJECT_PHRASES.length);
  });
});
