import { describe, expect, it } from "vitest";

import {
  clearedHref,
  effectiveSort,
  fixedParams,
  opportunityHref,
  parseOpportunityQuery,
} from "./opportunity-query";

const BARRIOS = new Set(["nueva-cordoba", "general-paz"]);

describe("parseOpportunityQuery", () => {
  it("lee filtros, negocio, foco, orden y la lista entera", () => {
    const query = parseOpportunityQuery(
      {
        tipo: "house",
        negocio: "flip",
        barrio: "general-paz",
        desde: "50000",
        hasta: "150000",
        foco: "price_cut",
        orden: "precio-asc",
        ver: "todos",
      },
      BARRIOS,
    );
    expect(query).toEqual({
      view: "cards",
      filter: {
        reading: "business",
        propertyType: "house",
        business: "flip",
        barrios: ["general-paz"],
        portal: null,
        ownerDirect: false,
        minBedrooms: null,
        minAreaM2: null,
        maxAreaM2: null,
        minUsd: 50_000,
        maxUsd: 150_000,
        locationTier: null,
        focus: "price_cut",
      },
      sort: { key: "precio", direction: "asc" },
      showAll: true,
      review: false,
    });
    expect(opportunityHref(query)).toBe(
      "/inmuebles?tipo=house&negocio=flip&barrio=general-paz&desde=50000&hasta=150000&foco=price_cut&orden=precio-asc&ver=todos",
    );
    expect(
      opportunityHref(query, { focus: null, sort: null, showAll: false }),
    ).toBe(
      "/inmuebles?tipo=house&negocio=flip&barrio=general-paz&desde=50000&hasta=150000",
    );
    expect(clearedHref(query)).toBe(
      "/inmuebles?foco=price_cut&orden=precio-asc",
    );
  });

  it("las tres vistas conservan la misma búsqueda", () => {
    const cards = parseOpportunityQuery({ tipo: "land" }, BARRIOS);
    expect(opportunityHref(cards, { view: "table" })).toBe(
      "/inmuebles?vista=tabla&tipo=land",
    );
    expect(opportunityHref(cards, { view: "map" })).toBe(
      "/inmuebles/mapa?tipo=land",
    );
    const table = parseOpportunityQuery(
      { vista: "tabla", orden: "baja-desc" },
      BARRIOS,
    );
    expect(table.view).toBe("table");
    expect(fixedParams(table)).toEqual([
      ["vista", "tabla"],
      ["orden", "baja-desc"],
    ]);
    const map = parseOpportunityQuery({ vista: "tabla" }, BARRIOS, "map");
    expect(map.view).toBe("map");
    expect(opportunityHref(map, { view: "cards" })).toBe("/inmuebles");
  });

  it("ordena por margen y, en «Bajaron», por lo último que bajó", () => {
    expect(effectiveSort(parseOpportunityQuery({}, BARRIOS))).toEqual({
      key: "margen",
      direction: "desc",
    });
    expect(
      effectiveSort(parseOpportunityQuery({ foco: "price_cut" }, BARRIOS)),
    ).toEqual({ key: "fecha", direction: "desc" });
    expect(
      effectiveSort(
        parseOpportunityQuery({ foco: "price_cut", orden: "m2-asc" }, BARRIOS),
      ),
    ).toEqual({ key: "m2", direction: "asc" });
  });

  it("Renta manda por lo que rinde y cambiar de lectura suelta lo de la otra", () => {
    const business = parseOpportunityQuery(
      {
        tipo: "apartment",
        negocio: "flip",
        foco: "best_use_none",
        orden: "margen-desc",
        ver: "todos",
        hasta: "90000",
      },
      BARRIOS,
    );
    const href = opportunityHref(business, { reading: "rent" });
    expect(href).toBe("/inmuebles?lectura=renta&tipo=apartment&hasta=90000");
    const rent = parseOpportunityQuery(
      { lectura: "renta", tipo: "apartment", hasta: "90000", negocio: "flip" },
      BARRIOS,
    );
    expect(rent.filter).toMatchObject({ reading: "rent", business: null });
    expect(effectiveSort(rent)).toEqual({ key: "renta", direction: "desc" });
    expect(opportunityHref(rent, { view: "map" })).toBe(
      "/inmuebles/mapa?lectura=renta&tipo=apartment&hasta=90000",
    );
    // El formulario y «Limpiar» se quedan en Renta.
    expect(fixedParams(rent)).toEqual([
      ["lectura", "renta"],
      ["tipo", "apartment"],
    ]);
    expect(clearedHref(rent)).toBe("/inmuebles?lectura=renta");
    expect(opportunityHref(rent, { reading: "business" })).toBe(
      "/inmuebles?tipo=apartment&hasta=90000",
    );
  });

  it("incluye los precios a revisar sólo con revisar=1 y lo conserva en los enlaces", () => {
    expect(parseOpportunityQuery({}, BARRIOS).review).toBe(false);
    expect(parseOpportunityQuery({ revisar: "si" }, BARRIOS).review).toBe(
      false,
    );
    const query = parseOpportunityQuery(
      { revisar: "1", foco: "appeared" },
      BARRIOS,
    );
    expect(query.review).toBe(true);
    expect(opportunityHref(query, { focus: null })).toBe(
      "/inmuebles?revisar=1",
    );
    expect(opportunityHref(query, { review: false })).toBe(
      "/inmuebles?foco=appeared",
    );
  });

  it("suma barrios, portal, dueño, dormitorios y superficie, y saca uno sin tocar el resto", () => {
    const query = parseOpportunityQuery(
      {
        barrio: ["general-paz", "nueva-cordoba", "general-paz", ""],
        portal: "lavoz-clasificados",
        dueno: "1",
        dormitorios: "2",
        m2desde: "80",
        m2hasta: "40",
      },
      BARRIOS,
    );
    expect(query.filter).toMatchObject({
      barrios: ["general-paz", "nueva-cordoba"],
      portal: "lavoz-clasificados",
      ownerDirect: true,
      minBedrooms: 2,
      minAreaM2: 80,
      maxAreaM2: null,
    });
    expect(
      opportunityHref(query, { filter: { barrios: ["nueva-cordoba"] } }),
    ).toBe(
      "/inmuebles?portal=lavoz-clasificados&barrio=nueva-cordoba&dueno=1&dormitorios=2&m2desde=80",
    );
    // El formulario lleva escondidos los barrios elegidos: el select suma otro.
    expect(fixedParams(query)).toEqual([
      ["portal", "lavoz-clasificados"],
      ["barrio", "general-paz"],
      ["barrio", "nueva-cordoba"],
    ]);
    expect(clearedHref(query)).toBe("/inmuebles");
  });

  it("ignora lo que no valida, un barrio desconocido y un techo bajo el piso", () => {
    const query = parseOpportunityQuery(
      {
        tipo: "castle",
        negocio: "livein",
        barrio: "atlantida",
        desde: "100000",
        hasta: "5000",
        foco: "<script>",
        orden: "precio-up",
        vista: "lista",
        ver: ["todos", "no"],
      },
      BARRIOS,
    );
    expect(query.view).toBe("cards");
    expect(query.sort).toBeNull();
    expect(query.filter).toEqual({
      reading: "business",
      propertyType: null,
      business: null,
      barrios: [],
      portal: null,
      ownerDirect: false,
      minBedrooms: null,
      minAreaM2: null,
      maxAreaM2: null,
      minUsd: 100_000,
      maxUsd: null,
      locationTier: null,
      focus: null,
    });
    expect(query.showAll).toBe(true);
    expect(parseOpportunityQuery({ desde: "-1" }, BARRIOS).filter.minUsd).toBe(
      null,
    );
    expect(opportunityHref(parseOpportunityQuery({}, BARRIOS))).toBe(
      "/inmuebles",
    );
  });
});
