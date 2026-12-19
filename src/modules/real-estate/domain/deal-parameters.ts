/**
 * Los parámetros de los casos de inversión (`F13-08`, modelo §10), cada uno
 * con su fuente y su fecha, o marcado como supuesto del proyecto cuando no hay
 * una fuente que lo fije. El owner puede discutir cualquiera: un cambio es una
 * versión nueva, nunca un número que se mueve solo.
 *
 * `2.0.0` (`F13-30`, 2026-12-08): la obra cuesta lo que publican los
 * presupuestos de reforma, la venta reconoce lo que esa obra agrega, el plazo
 * depende del alcance y alquilar entra como negocio. Con `1.0.0` una casa sin
 * estado publicado pagaba ~520 USD/m² de reciclaje y se vendía al p50 de su
 * banda, como si no se hubiera hecho nada: de 947 viviendas pasaban 2.
 *
 * Desde `F13-32` son los **valores del portal**: el owner los cambia en
 * Configuración y una cuenta lee siempre los suyos (`deal-settings-1.0.0`),
 * nunca esta tabla.
 *
 * Sin impuestos, tasas ni indexación (owner, ADR 0089). Todo en dólares.
 */
export const DEAL_PARAMETERS_VERSION = "deal-parameters-cordoba-2.0.0";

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
 * `remodel-scope-2.0.0`: el costo de obra por m² cubierto como múltiplo del
 * ICC-Cba en dólares (≈ USD 694/m² en octubre de 2026). Los múltiplos salen de
 * los rangos publicados para reformas y quedan como supuestos.
 */
export const REMODEL_SCOPE = {
  version: "remodel-scope-2.0.0",
  multipliers: {
    /** Lavado de cara: pintura, pisos y arreglos; ≈ 139 USD/m². */
    finishes: 0.2,
    /** Cocina y baños nuevos con sus instalaciones; ≈ 312 USD/m². */
    systems: 0.45,
    /** Integral: todas las instalaciones, cubiertas y redistribución; ≈ 520 USD/m². */
    full: 0.75,
  } satisfies Record<RemodelScope, number>,
  /** Obra nueva de calidad media para el desarrollo. */
  newBuildMultiplier: 1.4,
  source: {
    kind: "assumption",
    rationale:
      "Una guía de CABA publica la reforma cosmética a 50–100 USD/m², la media a 100–220 y la integral a 220–400; las cámaras del rubro, a 250–300, 350–400 y 450–550. Se toma un punto entre las dos, por metro cubierto de toda la casa; no hay una fuente de Córdoba.",
    consulted: [
      {
        label: "RE/MAX Premium, flipping en CABA, 2026",
        url: "https://remax-premium.com.ar/blog/flipping-inmobiliario-en-caba/",
      },
      {
        label:
          "Informe Construcción, cuánto cuesta reformar (CAFI y CIRE), octubre de 2026",
        url: "https://www.informeconstruccion.com/amp/noticias/2026/10/29/9690-flipping-inmobiliario-cuanto-cuesta-reformar-un-departamento-y-que-arreglos-pueden-generar-mayor-ganancia",
      },
      {
        label: "Hacé Cuentas, costo del m² de construcción en Córdoba",
        url: "https://hacecuentas.com/argentina/cordoba/calculadora-costo-m2-construccion-argentina",
      },
    ],
  },
} as const satisfies { source: ParameterSource } & Record<string, unknown>;

/**
 * `resale-value-1.0.0`: a cuánto se vende la casa con la obra hecha. Parte del
 * valor de las parecidas (su banda) y suma lo que agrega cada alcance, con el
 * p75 de la banda como techo. Reemplaza a `finished-value-1.0.0`, que vendía
 * cualquier obra al p75.
 */
export const RESALE_VALUE = {
  version: "resale-value-1.0.0",
  lift: { finishes: 0.04, systems: 0.15, full: 0.25 } satisfies Record<
    RemodelScope,
    number
  >,
  source: {
    kind: "assumption",
    rationale:
      "Una guía estima cuánto suma cada obra al precio —pintura y pisos 3–5 %, cocina 5–10 %, baño 5–10 %, integral 10–30 %— sin decir de dónde sale, y ninguna es de Córdoba. El techo del p75 evita vender más caro que las parecidas.",
    consulted: [
      {
        label: "Roomix, guía de costos para refaccionar, 2026",
        url: "https://roomix.ai/blog/refaccionar-departamento-guia-costos",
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
  version: "development-cordoba-1.1.0",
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
   * Lo que pide de más uno a estrenar sobre uno medio del barrio (`F13-30`,
   * supuesto). El modelo lo leía de 33 avisos con antigüedad y daba 50 %, un
   * artefacto: los cinco a estrenar guardados piden como el resto.
   */
  newPremium: 0.15,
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

/** Remodelar y revender: de la compra a la venta, según la obra. */
export const FLIP = {
  version: "flip-cordoba-2.0.0",
  months: { finishes: 6, systems: 8, full: 10 } satisfies Record<
    RemodelScope,
    number
  >,
  source: {
    kind: "assumption",
    rationale:
      "Seis meses con un lavado de cara y dos más por cada escalón de obra, sin una fuente que lo fije. Sin costo de tenencia: sin impuestos ni tasas (owner).",
    consulted: [],
  },
} as const satisfies { source: ParameterSource } & Record<string, unknown>;

/**
 * `rental-cordoba-1.1.0` (`F13-30`): comprar para alquilar. El alquiler sale
 * del modelo de los avisos de alquiler guardados; esto es lo que queda de él y
 * cuánto se le pide. `1.1.0` (`F13-32`, owner) pide lo que se espera de un
 * departamento alquilado, 5 % en vez de 8 %: alquilar dejó de competir con los
 * negocios y ya no los tapa.
 */
export const RENTAL = {
  version: "rental-cordoba-1.1.0",
  /** Un mes vacío por año. */
  occupancy: 0.92,
  /** Administración y arreglos del dueño, sobre lo cobrado. */
  expensesPct: 0.15,
  /** Renta neta anual sobre todo lo invertido. */
  requiredNetYield: 0.05,
  /** Avisos de alquiler parecidos en el barrio o los que lo tocan. */
  minPeers: 3,
  /** Un parecido mide entre la mitad y el doble. */
  peerAreaRange: { from: 0.5, to: 2 },
  source: {
    kind: "assumption",
    rationale:
      "5 % neto es lo que el owner espera de alquilar un departamento (2026-12-08). El Colegio de Corredores publica para Córdoba una renta de 5,2 % anual y los avisos guardados dan 5,3 % neta en la mediana. Ocupación y gastos, sin una fuente de Córdoba que los fije.",
    consulted: [
      {
        label: "CPI Córdoba, la renta inmobiliaria ronda el 5,2 % anual",
        url: "https://cpicordoba.org.ar/alquilar-se-lleva-mas-de-un-tercio-del-salario-y-la-renta-inmobiliaria-ronda-el-52-anual/",
      },
    ],
  },
} as const satisfies { source: ParameterSource } & Record<string, unknown>;

/** Lo que baja un precio pedido al cerrar, dentro de la sensibilidad 0/5/10 %. */
export const CLOSING_DISCOUNT = {
  fraction: 0.05,
  source: {
    kind: "assumption",
    rationale:
      "El punto medio de 0, 5 y 10 %: los avisos dicen lo que se pide, no a cuánto se cerró, y no hay una fuente de Córdoba que lo mida.",
    consulted: [],
  },
} as const satisfies { source: ParameterSource } & Record<string, unknown>;

/**
 * `business-terms-cordoba-1.0.0` (`F13-27`, owner 2026-12-07 con la tabla
 * medida): la base común de los negocios. El escenario estricto de
 * `deal-stress-2.0.0` pide a flip y a desarrollo el mismo retorno anual en
 * dólares sobre todo lo invertido, durante el plazo de cada uno: remodelar y
 * revender según su obra (`FLIP.months`), desarrollar en `developMonths`.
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
 * `build-schedule-cordoba-1.0.0` (`F15-13`): cuándo se paga la obra de los
 * negocios que construyen. El lote se compra el primer día y lo construido se
 * vende al final del plazo; la obra, con sus costos blandos, se paga pareja
 * entre `worksStart` y `worksEnd` del plazo. Antes (`deal-stress-3.x`) se
 * pagaba entera el primer día y se le pedía el retorno durante todo el plazo.
 * Como fracciones del plazo, un plazo que el owner cambia mueve la obra con él.
 */
export const BUILD_SCHEDULE = {
  version: "build-schedule-cordoba-1.0.0",
  /** Lo que llevan los permisos y el proyecto: 6 de 30 meses. */
  worksStart: 0.2,
  /** Donde termina la obra y empieza la venta: 24 de 30 meses. */
  worksEnd: 0.8,
  source: {
    kind: "assumption",
    rationale:
      "Los 30 meses de un desarrollo de `business-terms-cordoba-1.0.0` ya se declararon como unos 6 de permisos, 18 de obra y 6 de venta; ampliar usa las mismas fracciones de sus 18 meses. La obra se paga pareja en su tramo, sin curva S, y no se supone preventa: la descripción de los avisos no se guarda, así que no hay cómo medir un descuento de pozo (medido el 2026-12-19).",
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
  /** Renta anual sobre todo lo invertido: la de los demás negocios. */
  requiredYield: 0.15,
  /** Cocheras en venta cerca para suponer que ahí se alquilan. */
  minPeers: 3,
  occupancy: 0.85,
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

/** Cuándo un caso pasa o se negocia. */
export const VERDICT_TERMS = {
  version: "verdict-terms-1.1.0",
  /** Cuánto más cara sale una reforma en el escenario que decide. */
  worksOverrun: 0.25,
  /**
   * Cuánto más cara sale la obra nueva —desarrollar y ampliar— en el escenario
   * que decide (`verdict-terms-1.1.0`, `F15-13`): un edificio se presupuesta
   * con un índice conocido y no esconde lo que esconde una casa vieja.
   */
  newWorksOverrun: 0.1,
  /** La baja que el owner está dispuesto a pedir: hasta ahí se negocia. */
  almostWithin: 0.15,
  source: {
    kind: "assumption",
    rationale:
      "Decisiones del owner del 2026-12-02 con la tabla medida: un caso pasa si cierra con la obra 25 % más cara, y se negocia si cierra bajando hasta 15 %. El 2026-12-19 (`F15-13`) el owner separó la obra nueva: el CPAU estima las contingencias de construcción en 5 % y pide subirlo en refacciones, y las calculadoras de costo suman 10–15 % de imprevistos; se toma 10 % para obra nueva y las reformas quedan en 25 %.",
    consulted: [
      {
        label:
          "CPAU, Manual de ejercicio profesional, anexo A-409 (cómputo y presupuesto)",
        url: "https://mepau.cpau.org/Media/Default/pdf/anexos/A-409.pdf",
      },
      {
        label: "Hacé Cuentas, cuánto cuesta terminar una obra",
        url: "https://hacecuentas.com/decidir/cuanto-cuesta-terminar-mi-obra",
      },
    ],
  },
} as const satisfies { source: ParameterSource } & Record<string, unknown>;
