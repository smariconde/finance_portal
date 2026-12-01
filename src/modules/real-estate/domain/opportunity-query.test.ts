import { describe, expect, it } from "vitest";

import { opportunityHref, parseOpportunityQuery } from "./opportunity-query";

const BARRIOS = new Set(["nueva-cordoba", "general-paz"]);

describe("parseOpportunityQuery", () => {
  it("lee tipo, barrio, rango, foco y la lista entera", () => {
    const query = parseOpportunityQuery(
      {
        tipo: "house",
        barrio: "general-paz",
        desde: "50000",
        hasta: "150000",
        foco: "price_cut",
        ver: "todos",
      },
      BARRIOS,
    );
    expect(query).toEqual({
      filter: {
        propertyType: "house",
        barrio: "general-paz",
        minUsd: 50_000,
        maxUsd: 150_000,
        focus: "price_cut",
      },
      showAll: true,
      review: false,
    });
    expect(opportunityHref(query, {})).toBe(
      "/inmuebles?tipo=house&barrio=general-paz&desde=50000&hasta=150000&foco=price_cut&ver=todos",
    );
    expect(opportunityHref(query, { focus: null, showAll: false })).toBe(
      "/inmuebles?tipo=house&barrio=general-paz&desde=50000&hasta=150000",
    );
  });

  it("incluye los precios a revisar sólo con revisar=1 y lo conserva en los enlaces", () => {
    expect(parseOpportunityQuery({}, BARRIOS).review).toBe(false);
    expect(parseOpportunityQuery({ revisar: "si" }, BARRIOS).review).toBe(
      false,
    );
    const query = parseOpportunityQuery(
      { revisar: "1", foco: "below_p25" },
      BARRIOS,
    );
    expect(query.review).toBe(true);
    expect(opportunityHref(query, { focus: null })).toBe(
      "/inmuebles?revisar=1",
    );
    expect(opportunityHref(query, { review: false })).toBe(
      "/inmuebles?foco=below_p25",
    );
  });

  it("ignora lo que no valida, un barrio desconocido y un techo bajo el piso", () => {
    const query = parseOpportunityQuery(
      {
        tipo: "castle",
        barrio: "atlantida",
        desde: "100000",
        hasta: "5000",
        foco: "<script>",
        ver: ["todos", "no"],
      },
      BARRIOS,
    );
    expect(query.filter).toEqual({
      propertyType: null,
      barrio: null,
      minUsd: 100_000,
      maxUsd: null,
      focus: null,
    });
    expect(query.showAll).toBe(true);
    expect(parseOpportunityQuery({ desde: "-1" }, BARRIOS).filter.minUsd).toBe(
      null,
    );
    expect(opportunityHref(parseOpportunityQuery({}, BARRIOS), {})).toBe(
      "/inmuebles",
    );
  });
});
