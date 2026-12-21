import { describe, expect, it } from "vitest";

import {
  implausibleRent,
  rentalKindOf,
  rentalTermsSignal,
} from "./rental-terms";

const said = (text: string) => rentalTermsSignal([text]);

describe("rental-terms-1.0.0", () => {
  it.each([
    "Alquiler dpto 1 dormitorio AMOBLADO Güemes",
    "alquiler-departamento-amoblad-1-dormitorio-centro",
    "Piso 18, 2 dorm, pileta, amueblado, opc cochera",
    "Semiamoblado, a metros del parque",
    "Se entrega con muebles",
    "Cocina amoblada. Se alquila totalmente amoblado",
  ])("amoblado: %s", (text) => expect(said(text)).toBe("furnished"));

  it.each([
    "Alquiler temporario en Nueva Córdoba",
    "Alquileres temporales, amoblado",
    "Valor $60.000 por noche",
    "Alquilo por día, ideal turistas",
    "Alquiler por temporada",
  ])("temporario: %s", (text) => expect(said(text)).toBe("temporary"));

  it.each(["Se alquila sin amoblar", "No amoblado", "Sin muebles"])(
    "sin muebles: %s",
    (text) => expect(said(text)).toBe("unfurnished"),
  );

  it.each([
    "Cocina amoblada, baño completo",
    "Cocina integrada y amoblada con barra",
    "Baño amueblado y placard amoblado",
    "Se alquila con o sin muebles",
    "No se acepta alquiler temporario",
    "Vigilancia 24 horas por día",
    "Departamento 1 dormitorio con balcón",
    "",
  ])("no dice: %s", (text) => expect(said(text)).toBeNull());

  it("un aviso completa al que calla, y sin ninguno es desconocido", () => {
    const url = (slug: string) => `https://www.remax.com.ar/listings/${slug}`;
    const listing = (
      slug: string,
      rentalTerms: Parameters<
        typeof rentalKindOf
      >[0][number]["rentalTerms"] = null,
    ) => ({ canonicalUrl: url(slug), rentalTerms });
    expect(rentalKindOf([listing("dpto-1-dorm")])).toBe("unknown");
    expect(
      rentalKindOf([listing("dpto-1-dorm"), listing("dpto-amoblado")]),
    ).toBe("furnished");
    expect(rentalKindOf([listing("dpto-amoblado", "temporary")])).toBe(
      "temporary",
    );
    expect(rentalKindOf([listing("dpto", "unfurnished")])).toBe("unfurnished");
  });

  it("nombra si lo imposible es el precio o la superficie", () => {
    const of = (monthlyUsd: number, areaM2: number) =>
      implausibleRent({ monthlyUsd, areaM2 });
    // Los tres casos reales.
    expect(of(280_000, 20)).toBe("implausible_rent");
    expect(of(370, 44_675)).toBe("implausible_area");
    expect(of(419, 74_221)).toBe("implausible_area");
    // Una noche sin decirlo: 40 dólares.
    expect(of(40, 35)).toBe("implausible_rent");
    // Los extremos reales y los bordes entran.
    expect(of(290, 17.84)).toBeNull();
    expect(of(618, 28)).toBeNull();
    expect(of(6_000, 780)).toBeNull();
    expect(of(100, 50)).toBeNull();
    expect(of(20_000, 400)).toBeNull();
    expect(of(150, 100)).toBeNull();
    expect(of(149, 100)).toBe("implausible_area");
  });
});
