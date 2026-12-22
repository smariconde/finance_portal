import { describe, expect, it } from "vitest";

import { reducePage } from "../../corpus/reducer";
import type { PortalDocument } from "../types";
import {
  argentineAmount,
  flightOf,
  lavozAdapter,
  lavozPhotoUrl,
  mapLavozCard,
} from "./lavoz-adapter";

/**
 * Datos sintéticos con la **forma** medida en La Voz el 2026-12-18: claves,
 * tipos, el payload RSC de la ficha y la respuesta de `/api/search` del
 * listado. Los valores son inventados; la captura real reducida es el corpus.
 */
const CAPTURED_AT = "2026-12-18T20:30:00.000Z";
const ORIGIN = "https://clasificados.lavoz.com.ar";
const PHOTO =
  "https://cdncla.lavoz.com.ar/avisos/aviso_casa/9000001/inmuebles-casa-venta-9000001-11111111-2222-4333-8444-555555555555.webp";

function card(overrides: Record<string, unknown> = {}) {
  return {
    id: 9000001,
    site_id: 3,
    initial_order: "9999017970525501791404219",
    publish_date: "18.12.2026",
    is_favorite: false,
    url: `${ORIGIN}/avisos/inmuebles/casa/9000001/casa-3-dorm-con-patio`,
    title: "Casa 3 dorm con patio",
    body: "Casa en barrio Alta Córdoba, a refaccionar. Patio y parrilla. Llamar al 351 555 0000.",
    body_excerpt: "Casa en barrio …",
    category: { id: 6330, name: "inmuebles", label: "Inmuebles" },
    subcategory: { id: 6331, name: "casa", node_type: "aviso_casa" },
    third_level: { name: "Venta" },
    price: { currency: "U$S", amount: "98.500" },
    address: {
      province: "Córdoba",
      city: "Córdoba",
      neighborhood: "Alta Córdoba",
      latitude: "-31.3920812",
      longitude: "-64.1846103",
    },
    user: {
      id: 1,
      email: "vendedor@example.com",
      name: "Juana Ejemplo",
      role_name: "Particular",
      trade_name: "Juana Ejemplo",
    },
    products: { highlight: "Super Premium", improvements: [] },
    real_estate: {
      number_bedrooms: "3 Dormitorios",
      number_bathrooms: "2 Baños",
      total_area: 300,
      apt_credit: "Sí",
      apt_deed: "No",
    },
    vehicles: null,
    multimedia: {
      images: {
        count: 12,
        carousel: [{ delta: 0, original: { url: PHOTO } }],
      },
    },
    ...overrides,
  };
}

function detail(overrides: Record<string, unknown> = {}) {
  return {
    id: 9000002,
    user_id: 77,
    type: "aviso_casa",
    operation: "venta",
    is_publish: true,
    url: `${ORIGIN}/avisos/inmuebles/casa/9000002/casa-con-cochera`,
    title: "Casa con cochera",
    body: "Casa a estrenar en Villa Belgrano.",
    created_at: "2026-12-15T12:30:35.000Z",
    updated_at: "2026-12-15T12:39:32.000Z",
    address: {
      street: "Calle Falsa",
      street_number: "1200",
      neighborhood: "Villa Belgrano",
      latitude: "-31.3466789",
      longitude: "-64.2686589",
    },
    owner: { seller_mail: "x@example.com", seller_phone: "3515550000" },
    real_estate: { number_bedrooms: "2 dormitorios", apt_credit: "No" },
    price: {
      currency: "$$",
      amount: "120.000.000",
      original: { currency: "$$", amount: 120000000, expenses: 0 },
    },
    multimedia: {
      images: { carousel: [{ original: { url: PHOTO } }, { original: {} }] },
    },
    features_first: [
      {
        label: "Superficie Total m2",
        slug: "superficie-total-m2",
        value: "656",
      },
      { label: "Antigüedad", slug: "antiguedad", value: "5 años" },
      {
        label: "Cantidad de Dormitorios",
        slug: "cantidad-de-dormitorios",
        value: "2 Dormitorios",
      },
      {
        label: "Cantidad de Baños",
        slug: "cantidad-de-banos",
        value: "1 Baño",
      },
      { label: "Apto Escritura", slug: "apto-escritura", value: "Sí" },
    ],
    features_second: [
      {
        title: "Servicios",
        data: [
          { label: null, value: "Pileta" },
          { label: null, value: "Gas natural" },
        ],
      },
      {
        title: "Otras características",
        data: [
          { label: "Cantidad de Cocheras", value: "2" },
          { label: "Superficie Cubierta m2", value: "166" },
          { label: "Condición de Inmueble", value: "Excelente" },
        ],
      },
    ],
    cadastral_information: { cadastre_nomenclature: "1101011209022029" },
    business_data: { name: "Inmobiliaria Ejemplo", type: "Inmobiliaria" },
    ...overrides,
  };
}

/** El payload RSC como lo deja el documento: filas repartidas en `push`. */
function flightDocument(listing: unknown, url: string): PortalDocument {
  const text = `0:["$","div",null,{}]\n5:${JSON.stringify({ more: [listing] })}\n`;
  const half = Math.floor(text.length / 2);
  return {
    url,
    capturedAt: CAPTURED_AT,
    embeddedStates: {
      "next-flight": JSON.stringify([
        `self.__next_f.push(${JSON.stringify([0])})`,
        `self.__next_f.push(${JSON.stringify([1, text.slice(0, half)])})`,
        `self.__next_f.push(${JSON.stringify([1, text.slice(half)])})`,
      ]),
    },
    jsonLd: [],
  };
}

const SEARCH_URL = `${ORIGIN}/inmuebles/casas?ciudad%5B0%5D=cordoba&operacion=venta&page=2&provincia%5B0%5D=cordoba`;

function searchDocument(
  cards: readonly unknown[],
  page = 2,
  url = SEARCH_URL,
): PortalDocument {
  return {
    url,
    capturedAt: CAPTURED_AT,
    embeddedStates: {},
    jsonLd: [],
    fetched: [
      {
        url: `${ORIGIN}/api/search?page=${page}&filters=tid%3A6330`,
        body: JSON.stringify({
          code: 200,
          status: "OK",
          data: {
            results: {
              data: cards,
              meta: { current_page: page, last_page: 28, per_page: 24 },
            },
          },
        }),
      },
    ],
  };
}

describe("lavoz-next-1.1.0", () => {
  it("un departamento sin cubierta publicada toma la total; una casa nunca", () => {
    const mapped = mapLavozCard(
      card({
        url: `${ORIGIN}/avisos/inmuebles/departamento/9000001/depto-1-dorm`,
      }),
      CAPTURED_AT,
    );
    expect(mapped.ok).toBe(true);
    if (!mapped.ok) return;
    expect(mapped.capture).toMatchObject({
      propertyType: "apartment",
      totalAreaM2: "300",
      coveredAreaM2: "300",
      landAreaM2: null,
    });
  });

  it("lee la tarjeta de /api/search: el particular es owner_direct y su nombre no viaja", () => {
    const mapped = mapLavozCard(card(), CAPTURED_AT);
    expect(mapped.ok).toBe(true);
    if (!mapped.ok) return;
    const capture = mapped.capture;
    expect(capture).toMatchObject({
      source: "lavoz-clasificados",
      externalId: "9000001",
      operation: "sale",
      propertyType: "house",
      priceAmount: "98500",
      priceCurrency: "USD",
      // «Superficie Total» de una casa es el lote.
      landAreaM2: "300",
      totalAreaM2: null,
      coveredAreaM2: null,
      bedrooms: 3,
      bathrooms: 2,
      condition: "to_renovate",
      legalFlags: ["credit_eligible"],
      neighborhood: "Alta Córdoba",
      latitude: "-31.392081",
      agency: null,
      publishedAt: null,
      portalSequence: null,
      photoCount: 12,
      sellerTags: ["owner_direct"],
      saleObject: null,
      coverPhotoUrl:
        "https://cdncla.lavoz.com.ar/resizeImage/800x450/avisos/aviso_casa/9000001/inmuebles-casa-venta-9000001-11111111-2222-4333-8444-555555555555.webp",
    });
    expect(capture.descriptionSimhash).toMatch(/^[0-9a-f]{16}$/u);
    const text = JSON.stringify(capture);
    for (const personal of ["Juana", "vendedor@", "351 555"])
      expect(text).not.toContain(personal);
  });

  it("una inmobiliaria es la agency; un departamento guarda la superficie total como tal", () => {
    const mapped = mapLavozCard(
      card({
        url: `${ORIGIN}/avisos/inmuebles/departamento/9000001/depto`,
        user: { role_name: "Inmobiliaria", trade_name: "Inmobiliaria Ejemplo" },
        real_estate: {
          number_bedrooms: "4 Dormitorios o más",
          number_bathrooms: "1 Baño",
          total_area: 49,
        },
      }),
      CAPTURED_AT,
    );
    expect(mapped.ok && mapped.capture).toMatchObject({
      propertyType: "apartment",
      totalAreaM2: "49",
      landAreaM2: null,
      // «o más» es una cota, no un número.
      bedrooms: null,
      bathrooms: 1,
      agency: "Inmobiliaria Ejemplo",
      sellerTags: [],
    });
  });

  it("dice cómo se alquila, sólo en un alquiler (F15-16)", () => {
    const terms = (own: Record<string, unknown>) => {
      const mapped = mapLavozCard(card(own), CAPTURED_AT);
      if (!mapped.ok) throw new Error(mapped.reason);
      return mapped.capture.rentalTerms;
    };
    const rent = { third_level: { name: "Alquileres" } };
    expect(terms({ ...rent, body: "Totalmente amoblado, con balcón" })).toBe(
      "furnished",
    );
    expect(terms({ ...rent, body: "Valor $60.000 por noche" })).toBe(
      "temporary",
    );
    // Leyó la descripción entera y no lo dice.
    expect(terms({ ...rent, body: "Cocina amoblada y balcón" })).toBeNull();
    expect(terms({ body: "Se vende amoblado" })).toBeUndefined();
  });

  it("«a consultar» sin moneda es consultar precio; pesos con puntos de miles", () => {
    const onRequest = mapLavozCard(
      card({ price: { currency: "", amount: "a consultar" } }),
      CAPTURED_AT,
    );
    expect(onRequest.ok && onRequest.capture).toMatchObject({
      priceStatus: "on_request",
      priceAmount: null,
      priceCurrency: null,
    });
    const pesos = mapLavozCard(
      card({ price: { currency: "$", amount: "30.000.000" } }),
      CAPTURED_AT,
    );
    expect(pesos.ok && pesos.capture).toMatchObject({
      priceAmount: "30000000",
      priceCurrency: "ARS",
    });
    expect(argentineAmount("63.000,50")).toBe(63000.5);
    expect(argentineAmount("1234")).toBe(1234);
    expect(argentineAmount("12.34")).toBeNull();
    expect(argentineAmount("consultar")).toBeNull();
  });

  it("deja afuera por nombre lo que no se midió o no cierra", () => {
    const reason = (overrides: Record<string, unknown>) => {
      const mapped = mapLavozCard(card(overrides), CAPTURED_AT);
      return mapped.ok ? "ok" : mapped.reason;
    };
    expect(reason({ url: `${ORIGIN}/avisos/inmuebles/galpon/9000001/x` })).toBe(
      "property_type_unmapped",
    );
    // Una oficina puede venir sin el segmento de inmuebles: no cierra.
    expect(reason({ url: `${ORIGIN}/avisos/oficinas/9000001/x` })).toBe(
      "url_invalid",
    );
    expect(reason({ url: `${ORIGIN}/avisos/inmuebles/casa/9000009/x` })).toBe(
      "url_invalid",
    );
    expect(
      reason({ url: "https://evil.example/avisos/inmuebles/casa/9000001/x" }),
    ).toBe("url_invalid");
    expect(reason({ third_level: { name: "Temporario" } })).toBe(
      "operation_unmapped",
    );
    expect(reason({ price: { currency: "EUR", amount: "1.000" } })).toBe(
      "currency_unmapped",
    );
    expect(reason({ price: { currency: "U$S", amount: "0" } })).toBe(
      "price_missing",
    );
    expect(reason({ id: "9000001" })).toBe("field_invalid:id");
    expect(reason({ third_level: { name: "Alquileres" } })).toBe("ok");
  });

  it("lee la ficha del payload RSC: alta, dirección, cubierta, piso y cocheras", () => {
    const url = `${ORIGIN}/avisos/inmuebles/casa/9000002/casa-con-cochera`;
    const reading = lavozAdapter.read(flightDocument(detail(), url));
    expect(reading.kind).toBe("captures");
    if (reading.kind !== "captures") return;
    expect(reading.pageKind).toBe("listing_detail");
    expect(reading.captures).toHaveLength(1);
    const capture = reading.captures[0];
    expect(capture).toMatchObject({
      externalId: "9000002",
      // RSC escribe el «$» de los pesos como «$$».
      priceCurrency: "ARS",
      priceAmount: "120000000",
      coveredAreaM2: "166",
      landAreaM2: "656",
      bedrooms: 2,
      bathrooms: 1,
      parkingSpaces: 2,
      ageYears: 5,
      amenities: ["pool"],
      condition: "new",
      legalFlags: ["deed"],
      addressDeclared: "Calle Falsa 1200",
      agency: "Inmobiliaria Ejemplo",
      publishedAt: "2026-12-15",
      photoCount: 2,
      sellerTags: [],
      saleObject: null,
    });
    expect(JSON.stringify(capture)).not.toContain("1101011209022029");
    expect(lavozAdapter.readPhotos(flightDocument(detail(), url))).toEqual({
      "9000002": [
        "https://cdncla.lavoz.com.ar/resizeImage/800x450/avisos/aviso_casa/9000001/inmuebles-casa-venta-9000001-11111111-2222-4333-8444-555555555555.webp",
      ],
    });
  });

  it("una ficha sin el aviso, despublicada o sin payload se rechaza por nombre", () => {
    const url = `${ORIGIN}/avisos/inmuebles/casa/9000002/casa-con-cochera`;
    const other = `${ORIGIN}/avisos/inmuebles/casa/9000003/otra`;
    expect(lavozAdapter.read(flightDocument(detail(), other))).toEqual({
      kind: "rejected",
      reason: "detail_object_missing",
    });
    // Despublicada y de otro rubro (un camión servido bajo /casa/): no es una baja.
    expect(
      lavozAdapter.read(
        flightDocument(
          detail({
            is_publish: false,
            url: `${ORIGIN}/avisos/vehiculos/camiones/9000002/camion`,
          }),
          url,
        ),
      ),
    ).toEqual({ kind: "rejected", reason: "status_not_published" });
    expect(
      lavozAdapter.read({
        ...flightDocument(detail(), url),
        embeddedStates: {},
      }),
    ).toEqual({ kind: "rejected", reason: "embedded_state_missing" });
    // Una referencia RSC («$L…») no se resuelve: el campo queda ausente.
    expect(
      lavozAdapter.read(flightDocument(detail({ title: "$L1f" }), url)),
    ).toEqual({
      kind: "captures",
      pageKind: "listing_detail",
      parseBasis: "embedded_state",
      captures: [expect.objectContaining({ externalId: "9000002" })],
      skipped: {},
      searchPages: null,
    });
    expect(flightOf("no es json")).toBeNull();
    expect(flightOf(JSON.stringify(["otro()"]))).toBeNull();
  });

  it("una ficha finalizada o inexistente es una baja por su URL canónica", () => {
    const url = `${ORIGIN}/avisos/inmuebles/casa/9000002/casa-con-cochera`;
    // La ficha sirve el aviso aunque se la pida con otro slug: la baja va por el suyo.
    expect(
      lavozAdapter.read(
        flightDocument(
          detail({ is_publish: false }),
          `${ORIGIN}/avisos/inmuebles/casa/9000002/otro-slug`,
        ),
      ),
    ).toEqual({
      kind: "removed",
      removal: {
        source: "lavoz-clasificados",
        canonicalUrl: url,
        evidence: "portal_finished",
        observedAt: CAPTURED_AT,
      },
    });
    const notFound = (path: string): PortalDocument => ({
      url: `${ORIGIN}${path}`,
      capturedAt: CAPTURED_AT,
      embeddedStates: {
        "next-flight": JSON.stringify([
          `self.__next_f.push(${JSON.stringify([1, '0:["$","meta",null,{"name":"next-error","content":"NEXT_HTTP_ERROR_FALLBACK;404"}]\n'])})`,
        ]),
      },
      jsonLd: [],
    });
    expect(
      lavozAdapter.read(notFound("/avisos/inmuebles/casa/9000004/casa-vieja/")),
    ).toEqual({
      kind: "removed",
      removal: {
        source: "lavoz-clasificados",
        canonicalUrl: `${ORIGIN}/avisos/inmuebles/casa/9000004/casa-vieja`,
        evidence: "portal_not_found",
        observedAt: CAPTURED_AT,
      },
    });
    // Sin slug no hay URL canónica que dar de baja.
    expect(
      lavozAdapter.read(notFound("/avisos/inmuebles/casa/9000004")),
    ).toEqual({ kind: "rejected", reason: "detail_object_missing" });
  });

  it("lee locales, cocheras y oficinas; un desarrollista es la agency", () => {
    const typeOf = (segment: string) => {
      const mapped = mapLavozCard(
        card({
          url: `${ORIGIN}/avisos/inmuebles/${segment}/9000001/aviso`,
          user: { role_name: "Desarrollista", trade_name: "Obras SA" },
        }),
        CAPTURED_AT,
      );
      return mapped.ok
        ? [
            mapped.capture.propertyType,
            mapped.capture.agency,
            mapped.capture.bedrooms,
          ]
        : mapped.reason;
    };
    expect(typeOf("local")).toEqual(["retail", "Obras SA", 3]);
    expect(typeOf("cochera")).toEqual(["parking", "Obras SA", null]);
    expect(typeOf("oficina")).toEqual(["office", "Obras SA", 3]);
  });

  it("lee el listado de la respuesta de su página, con la cuenta de páginas", () => {
    const reading = lavozAdapter.read(
      searchDocument([card(), card({ id: 9000001 }), card({ url: "x" })]),
    );
    expect(reading).toMatchObject({
      kind: "captures",
      pageKind: "search_result",
      skipped: { repeated_on_page: 1, url_invalid: 1 },
      searchPages: {
        search: `${ORIGIN}/inmuebles/casas?ciudad%5B0%5D=cordoba&operacion=venta&provincia%5B0%5D=cordoba`,
        pageCount: 28,
      },
    });
    expect(lavozAdapter.readPhotos(searchDocument([card()]))).toEqual({
      "9000001": [lavozPhotoUrl(PHOTO)],
    });
  });

  it("una respuesta de otra página, otra ruta o ninguna no es el listado", () => {
    expect(lavozAdapter.read(searchDocument([card()], 3))).toEqual({
      kind: "rejected",
      reason: "search_response_missing",
    });
    const document = searchDocument([card()]);
    expect(
      lavozAdapter.read({
        ...document,
        fetched: [
          {
            url: `${ORIGIN}/api/other?page=2`,
            body: document.fetched![0].body,
          },
        ],
      }),
    ).toEqual({ kind: "rejected", reason: "search_response_missing" });
    expect(lavozAdapter.read({ ...document, fetched: undefined })).toEqual({
      kind: "rejected",
      reason: "search_response_missing",
    });
    const url = new URL(SEARCH_URL);
    expect(lavozAdapter.readyWhen!(url, [])).toBe(false);
    expect(lavozAdapter.readyWhen!(url, document.fetched!)).toBe(true);
    expect(
      lavozAdapter.readyWhen!(
        new URL(`${ORIGIN}/avisos/inmuebles/casa/9000002/x`),
        [],
      ),
    ).toBe(true);
  });

  it("arma las páginas de una búsqueda contando desde 1, como el portal", () => {
    const search = lavozAdapter.normalizeSearch(SEARCH_URL)!;
    expect(search).not.toContain("page=");
    expect(lavozAdapter.searchPageUrl(search, 0)).toContain("page=1");
    expect(
      lavozAdapter.normalizeSearch(lavozAdapter.searchPageUrl(search, 4)),
    ).toBe(search);
    expect(
      lavozAdapter.normalizeSearch(`${ORIGIN}/avisos/inmuebles/casa/1/x`),
    ).toBeNull();
    expect(lavozAdapter.pageKindOf(new URL(`${ORIGIN}/inmuebles/todo`))).toBe(
      "search_result",
    );
    expect(lavozAdapter.pageKindOf(new URL(`${ORIGIN}/autos/todo`))).toBeNull();
    // Particulares primero (orden del owner).
    expect(lavozAdapter.defaultSearches[0]).toContain(
      "tipo-de-vendedor=particular",
    );
    // Los alquileres de cocheras y locales se turnan (`F15-20`).
    for (const kind of ["cocheras", "locales"])
      expect(
        lavozAdapter.turnSearches.filter(
          (url) => url.includes(`/${kind}?`) && url.includes("=alquiler"),
        ),
      ).toHaveLength(1);
  });

  it("solo arma la foto con la ruta medida de su CDN", () => {
    expect(
      lavozPhotoUrl("https://evil.example/avisos/aviso_casa/1/a.webp"),
    ).toBeNull();
    expect(
      lavozPhotoUrl(
        "https://cdncla.lavoz.com.ar/avisos/aviso_casa/1/a.webp?x=1",
      ),
    ).toBeNull();
  });

  it("el reductor no deja pasar descripción, contacto, catastro ni nombres", () => {
    const url = `${ORIGIN}/avisos/inmuebles/casa/9000002/casa-con-cochera`;
    const reducedDetail = reducePage({
      exportVersion: "listing-page-export-1.0.0",
      source: "lavoz-clasificados",
      adapterVersion: "lavoz-next-1.1.0",
      document: flightDocument(
        detail({
          business_data: { type: "Particular", name: "Juana Ejemplo" },
        }),
        url,
      ),
    });
    const reducedSearch = reducePage({
      exportVersion: "listing-page-export-1.0.0",
      source: "lavoz-clasificados",
      adapterVersion: "lavoz-next-1.1.0",
      document: searchDocument([card()]),
    });
    const text = JSON.stringify([reducedDetail, reducedSearch]);
    for (const personal of [
      "Juana",
      "vendedor@",
      "x@example.com",
      "3515550000",
      "351 555",
      "1101011209022029",
      "Alta Córdoba, a refaccionar",
      PHOTO,
      "filters=",
    ])
      expect(text).not.toContain(personal);
    // Lo que queda se sigue leyendo, salvo lo que sale de la descripción.
    const detailReading = lavozAdapter.read(reducedDetail.document);
    expect(
      detailReading.kind === "captures" && detailReading.captures[0],
    ).toMatchObject({
      externalId: "9000002",
      coveredAreaM2: "166",
      sellerTags: ["owner_direct"],
      descriptionSimhash: null,
    });
    const searchReading = lavozAdapter.read(reducedSearch.document);
    expect(
      searchReading.kind === "captures" && searchReading.captures,
    ).toHaveLength(1);
  });
});
