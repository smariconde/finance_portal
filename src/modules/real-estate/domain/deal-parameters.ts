/**
 * Los parámetros de los casos de inversión (`F13-08`, modelo §10), cada uno
 * con su fuente y su fecha, o marcado como supuesto del proyecto cuando no hay
 * una fuente que lo fije. El owner puede discutir cualquiera: un cambio es una
 * versión nueva, nunca un número que se mueve solo.
 *
 * Sin impuestos, tasas ni indexación (owner, ADR 0089). Todo en dólares.
 */
export const DEAL_PARAMETERS_VERSION = "deal-parameters-cordoba-1.0.0";

export type ParameterSource =
  | {
      readonly kind: "published";
      readonly label: string;
      readonly url: string;
      /** Cuándo se leyó la fuente. */
      readonly accessedOn: string;
    }
  | {
      /** Sin fuente que fije el número: un supuesto con su razón. */
      readonly kind: "assumption";
      readonly rationale: string;
      /** Lo que se consultó para elegirlo, aunque no lo fije. */
      readonly consulted: readonly {
        readonly label: string;
        readonly url: string;
      }[];
    };

/** `transaction-costs-cordoba-1.0.0`: porcentajes sobre el precio (§10). */
export const TRANSACTION_COSTS = {
  version: "transaction-costs-cordoba-1.0.0",
  /** Sellos, escribano y certificados del comprador. */
  buyCostPct: 0.035,
  /** Sellos y certificados del vendedor. */
  sellCostPct: 0.0175,
  /** Comisión inmobiliaria, por lado. */
  commissionPct: 0.035,
  source: {
    kind: "assumption",
    rationale:
      "Punto medio de los rangos medidos en 2026 para Córdoba (compra 3–4 %, venta 1–2,5 %, comisión 3–4 % por lado), fijados en el modelo de mercado antes de este slice.",
    consulted: [],
  },
} as const satisfies { source: ParameterSource } & Record<string, unknown>;

/**
 * El Índice del Costo de la Construcción de Córdoba (ICC-Cba): el costo de una
 * vivienda social tipo de 50,25 m², sin terreno ni infraestructura. Se
 * transcribe a mano cada mes (owner, 2026-11-30): sin fuente automática.
 */
export const DECLARED_ICC_CORDOBA = {
  version: "declared-icc-cordoba-1.0.0",
  /** El mes que mide el índice. */
  month: "2026-10",
  arsPerM2: "1066368.8",
  source: {
    kind: "published",
    label:
      "Dirección General de Estadística y Censos de Córdoba, ICC-Cba de octubre de 2026 (prensa del Gobierno de Córdoba)",
    url: "https://prensa.cba.gov.ar/en-octubre-el-costo-de-la-construccion-en-cordoba-aumento-23/",
    accessedOn: "2026-11-30",
  },
} as const satisfies { source: ParameterSource } & Record<string, unknown>;

export const REMODEL_SCOPES = ["finishes", "systems", "full"] as const;
export type RemodelScope = (typeof REMODEL_SCOPES)[number];

/**
 * `remodel-scope-1.0.0`: el costo de obra por m² cubierto como múltiplo del
 * ICC-Cba en dólares (≈ USD 694/m² en octubre de 2026). No hay una fuente que
 * fije la relación entre reformar y construir; los múltiplos se eligieron
 * contra los rangos publicados en 2026 y quedan como supuestos.
 */
export const REMODEL_SCOPE = {
  version: "remodel-scope-1.0.0",
  multipliers: {
    /** Pisos, pintura, aberturas y terminaciones; sin tocar instalaciones. */
    finishes: 0.45,
    /** Reciclaje con instalaciones nuevas (eléctrica, sanitaria, gas), cocina y baño. */
    systems: 0.75,
    /** A fondo: todo lo anterior más cubiertas, estructura menor y redistribución. */
    full: 1,
  } satisfies Record<RemodelScope, number>,
  /** Obra nueva de calidad media para el desarrollo. */
  newBuildMultiplier: 1.4,
  /** Sensibilidad de la obra: ±25 %. */
  sensitivity: 0.25,
  source: {
    kind: "assumption",
    rationale:
      "El ICC-Cba mide vivienda social; reformas integrales en 2026 van de USD 350 a 1.200/m² en CABA según el nivel, y construir en Córdoba capital de USD 700 a 1.300/m². Los múltiplos dejan la reforma básica cerca de USD 310/m², el reciclaje con instalaciones cerca de 520, a fondo cerca de 690 y la obra nueva cerca de 970.",
    consulted: [
      {
        label: "IA Espacio, reforma integral en Buenos Aires, precios 2026",
        url: "https://iaespacio.com/blog/precio-reforma-integral-buenos-aires/",
      },
      {
        label: "Hacé Cuentas, costo del m² de construcción en Córdoba",
        url: "https://hacecuentas.com/argentina/cordoba/calculadora-costo-m2-construccion-argentina",
      },
    ],
  },
} as const satisfies { source: ParameterSource } & Record<string, unknown>;

/** Demolición, USD por m² cubierto demolido, con retiro de escombros. */
export const DEMOLITION = {
  version: "demolition-cordoba-1.0.0",
  usdPerM2: 30,
  source: {
    kind: "assumption",
    rationale:
      "Ninguna fuente de 2026 da un precio por m² para Córdoba. La UTN publica en abril de 2026 la demolición completa de una vivienda de 60–100 m² como un global de $315.905 sin volquetes, unos USD 3/m²; el supuesto suma el retiro y queda chico frente a la obra, así que mueve poco el caso.",
    consulted: [
      {
        label: "UTN Villa María, precios de referencia, abril de 2026",
        url: "https://frvt.utn.edu.ar/wp-content/uploads/2026/06/UTN-187-PR-ABRIL-2026.pdf",
      },
    ],
  },
} as const satisfies { source: ParameterSource } & Record<string, unknown>;

/** El desarrollo: cuánto se vende de lo construido y qué gana el desarrollador. */
export const DEVELOPMENT = {
  version: "development-cordoba-1.0.0",
  /** Superficie vendible sobre construida: ~20 % es circulación y comunes. */
  sellableEfficiency: 0.8,
  /** Margen del desarrollador sobre el costo, como divisor del residual. */
  developerMargin: 0.2,
  /**
   * Costos blandos sobre la obra: honorarios, permisos y derechos,
   * comercialización (owner, 2026-11-30, con la incidencia medida).
   */
  softCostPct: 0.15,
  /**
   * El lote más grande que se lee como un edificio (`F13-14`): medido sobre
   * Production, hasta 2.500 m² la oferta máxima mediana es 0,97–1,54× lo que
   * piden y arriba salta a 16× y más (9 lotes periurbanos de hasta 92.000 m²,
   * donde el FOT sobre todo el terreno da miles de m² que nadie absorbe). Un
   * lote así es un loteo, otro caso, y se nombra.
   */
  maxLotM2: 2500,
  /** El departamento tipo que se vende: dos ambientes de 60 m², a estrenar. */
  typicalUnit: { areaM2: 60, rooms: 2, bathrooms: 1 },
  /**
   * Departamentos en venta en el barrio y los que lo tocan para suponer que
   * ahí se venden departamentos nuevos (`deal-develop-1.2.0`, `F13-15`):
   * medido el 2026-12-01, 306 de 459 lotes estaban en barrios sin un solo
   * departamento publicado y el caso los vendía igual a 1.500–1.800 USD/m².
   * Con menos se nombra `no_apartment_market`; tres es el mismo mínimo de
   * pares que la mediana del barrio (`opportunity-ranking`).
   */
  minApartmentPeers: 3,
  source: {
    kind: "assumption",
    rationale:
      "Las guías de incidencia ponen la circulación y los comunes cerca del 20 % de los m² de un proyecto, y el margen objetivo del desarrollador entre 15 y 25 % (otra fuente, 20–35 %); se toma 20 %. Sin costos blandos el lote se llevaba el 26 % del valor de venta contra el 16 % que piden los 370 lotes de Production (2026-11-30); con 15 % de honorarios, permisos y comercialización sobre la obra queda cerca del 18 %, dentro del 12–20 % de las guías.",
    consulted: [
      {
        label: "Somos Inmobiliarios, incidencia de terreno",
        url: "https://somosinmobiliarios.com/blog/incidencia-de-terreno/",
      },
      {
        label: "Factibilidades, incidencia de un terreno",
        url: "https://www.factibilidades.com/blog/incidencia-que-es",
      },
    ],
  },
} as const satisfies { source: ParameterSource } & Record<string, unknown>;

/** Remodelar y revender: cuánto dura la obra y la venta. */
export const FLIP = {
  version: "flip-cordoba-1.0.0",
  months: 6,
  /** Sensibilidad de los meses: ±50 %. */
  monthsSensitivity: 0.5,
  source: {
    kind: "assumption",
    rationale:
      "Seis meses entre compra, obra y venta; la sensibilidad muestra tres y nueve. Sin costo de tenencia: sin impuestos ni tasas (owner).",
    consulted: [],
  },
} as const satisfies { source: ParameterSource } & Record<string, unknown>;

/**
 * `finished-value-1.0.0`: lo que pediría la misma casa terminada. El AVM
 * aprendió el estado de 44 avisos y en casas da terminada ÷ a reciclar =
 * 2,57×, un artefacto; hasta tener 30 avisos por estado, una casa recién
 * terminada pide como el cuartil alto de las parecidas: el p75 de su propia
 * banda (owner, 2026-11-30). La cifra al p50 se muestra al lado.
 */
export const FINISHED_VALUE = {
  version: "finished-value-1.0.0",
  quantile: "p75",
  source: {
    kind: "assumption",
    rationale:
      "Decisión del owner del 2026-11-30 con la tabla medida: el contrafactual del modelo con estado «bueno» no es confiable con 44 avisos de estado conocido.",
    consulted: [],
  },
} as const satisfies { source: ParameterSource } & Record<string, unknown>;

/** El descuento de cierre por defecto, dentro de la sensibilidad 0/5/10 %. */
export const DEFAULT_CLOSING_DISCOUNT = 0.05;

/**
 * `business-terms-cordoba-1.0.0` (`F13-27`, owner 2026-12-07 con la tabla
 * medida): la base común de los negocios. El escenario estricto de
 * `deal-stress-2.0.0` pide a flip y a desarrollo el mismo retorno anual en
 * dólares sobre todo lo invertido, durante el plazo de cada uno: remodelar y
 * revender en `FLIP.months`, desarrollar en `developMonths`.
 */
export const BUSINESS_TERMS = {
  version: "business-terms-cordoba-1.0.0",
  requiredAnnualReturn: 0.15,
  /** De la compra del lote a vender lo construido: permisos, obra y venta. */
  developMonths: 30,
  source: {
    kind: "assumption",
    rationale:
      "Decisión del owner del 2026-12-07 con la tabla de 994 unidades: 15 % anual en dólares a los dos negocios (con 10 % pasaban 15, con 20 % ningún desarrollo), y 30 meses para desarrollar —unos 6 de permisos, 18 de obra y 6 de venta—. Antes el desarrollo descontaba el 20 % del desarrollador sólo sobre el lote y sin plazo, y el flip exigía ganancia cero.",
    consulted: [],
  },
} as const satisfies { source: ParameterSource } & Record<string, unknown>;

/**
 * `expansion-cordoba-1.0.0` (`F13-22`, owner 2026-12-07): unidades nuevas en
 * el patio de una casa que queda en pie.
 */
export const EXPANSION = {
  version: "expansion-cordoba-1.0.0",
  /** Planta baja y un piso, con escalera. */
  maxFloors: 2,
  /** De la compra a vender la casa y las unidades. */
  months: 18,
  source: {
    kind: "assumption",
    rationale:
      "Decisión del owner del 2026-12-07: sólo en el patio, planta baja y un piso con escalera, las unidades que entren en el terreno; la casa se vende como está. 18 meses: más que los 6 de remodelar y revender y menos que los 30 de un edificio, sin una fuente que lo fije.",
    consulted: [],
  },
} as const satisfies { source: ParameterSource } & Record<string, unknown>;

/**
 * `parking-cordoba-1.0.0` (`F13-24`, owner 2026-12-07): una playa de cocheras
 * mensuales sobre el lote. El alquiler se declara a mano, como el ICC, hasta
 * que haya `minRentListings` avisos propios.
 */
export const PARKING = {
  version: "parking-cordoba-1.0.0",
  /** Pesos por plaza y por mes: bajo, medio y alto. */
  rentArsPerMonth: { p25: 70_000, p50: 100_000, p75: 130_000 },
  rentDeclaredOn: "2026-12-07",
  minRentListings: 30,
  /** Con circulación y maniobra; el box mide 12,5 m². */
  m2PerSpace: 25,
  boxM2: 12.5,
  minSpaces: 10,
  /** Cocheras en venta cerca para suponer que ahí se alquilan. */
  minPeers: 3,
  occupancy: 0.85,
  occupancySteps: [0.7, 0.85, 1],
  expensesPct: 0.25,
  /** Piso, cerco e iluminación, sobre todo el lote. */
  groundUsdPerM2: 15,
  gateUsd: 3_000,
  roofUsdPerM2: 70,
  source: {
    kind: "assumption",
    rationale:
      "Decisión del owner del 2026-12-07: $100.000 por plaza, entre 70 y 130 mil, y descubierta salvo en el Centro. Los avisos que resume una búsqueda van de $70.000 a $140.000 y hay uno solo guardado ($180.000, Centro). Plazas, ocupación, gastos y obra son supuestos sin una fuente de Córdoba que los fije.",
    consulted: [
      {
        label: "Zonaprop, cocheras en alquiler en Córdoba Capital",
        url: "https://www.zonaprop.com.ar/cocheras-alquiler-cordoba-cb.html",
      },
      {
        label: "Ord. 12625, régimen de estacionamiento",
        url: "https://static.cordoba.gov.ar/DigestoWeb/pdf/6d7ef0a5-d636-46f7-b926-c076cef202fc/TEX_12625.pdf",
      },
      {
        label: "Fábricas de Galpones, precio de tinglados",
        url: "https://fabricasdegalpones.com.ar/construir-tinglado-o-galpon-precio-2025/",
      },
    ],
  },
} as const satisfies { source: ParameterSource } & Record<string, unknown>;

/**
 * El escenario estricto de `deal-stress`: el valor al p50 y la obra un 25 %
 * más cara.
 */
export const STRICT_SCENARIO = { value: "p50", worksFactor: 1.25 } as const;

/** Cuánto tiene que crecer lo invertido en `months` al retorno exigido. */
export function requiredGrowth(months: number): number {
  return (1 + BUSINESS_TERMS.requiredAnnualReturn) ** (months / 12);
}
