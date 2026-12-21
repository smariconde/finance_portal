import { describe, expect, it } from "vitest";

import { addressScore, propertyUrlOf } from "./property-search";

const score = (
  query: string,
  address: string | null,
  barrio = "Alto Alberdi",
) => addressScore(query, address, barrio);

describe("addressScore", () => {
  it.each([
    "Santa Rosa 2500",
    "santa rosa al 2500",
    "Calle Santa Rosa N° 2.500",
    "Santa Rosa 2500, Alto Alberdi",
  ])("encuentra «Santa Rosa al 2500» con «%s»", (query) => {
    expect(score(query, "Santa Rosa al 2500")).toBe(95);
  });

  it("ordena: la misma altura, la calle sola, la cuadra, un aviso sin altura", () => {
    expect(score("Santa Rosa", "Santa Rosa al 2500")).toBe(70);
    expect(score("Santa Rosa 2534", "Santa Rosa al 2500")).toBe(60);
    expect(score("Santa Rosa 2500", "Santa Rosa")).toBe(45);
  });

  it("otra altura u otra calle no es la casa", () => {
    expect(score("Santa Rosa 1200", "Santa Rosa al 2500")).toBe(0);
    expect(score("Santa Fe 2500", "Santa Rosa al 2500")).toBe(0);
    expect(score("Santa Rosa 2500", null)).toBe(0);
  });

  it("un número corto es parte del nombre de la calle", () => {
    expect(score("27 de Abril 850", "27 de Abril 850")).toBe(95);
    expect(score("9 de Julio 850", "27 de Abril 850")).toBe(0);
  });

  it("el barrio solo o un número solo no son una dirección", () => {
    expect(score("Alto Alberdi", "Santa Rosa al 2500")).toBe(0);
    expect(score("2500", "Santa Rosa al 2500")).toBe(0);
  });
});

describe("propertyUrlOf", () => {
  it("La Voz: el número de la ruta, sin mirar parámetros", () => {
    expect(
      propertyUrlOf(
        "https://clasificados.lavoz.com.ar/avisos/inmuebles/departamento/5123456/lindo?utm_source=x#fotos",
      ),
    ).toEqual({ kind: "key", key: "lavoz-clasificados.5123456" });
  });

  it("RE/MAX: la URL canónica con y sin www", () => {
    expect(
      propertyUrlOf("www.remax.com.ar/listings/venta-depto/?utm=1"),
    ).toEqual({
      kind: "urls",
      urls: [
        "https://www.remax.com.ar/listings/venta-depto",
        "https://remax.com.ar/listings/venta-depto",
      ],
    });
  });

  it("un portal que no se captura se nombra, y lo que no es enlace no lo es", () => {
    expect(propertyUrlOf("https://remax.com.ar.evil.example/x")).toEqual({
      kind: "unknown_portal",
      host: "remax.com.ar.evil.example",
    });
    expect(propertyUrlOf("Santa Rosa 2500")).toBeNull();
    expect(propertyUrlOf("SYN-H001")).toBeNull();
    expect(propertyUrlOf("javascript:alert(1)")).toBeNull();
  });
});
