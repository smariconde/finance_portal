/**
 * Contrato del harness E2E (`F1-07`,
 * [ADR 0006](../../../docs/architecture/adr/0006-e2e-accessibility-harness.md)).
 *
 * Los dos servidores corren **el mismo build**. Lo único que los distingue es el
 * entorno del proceso, que es exactamente lo que la
 * [ADR 0005](../../../docs/architecture/adr/0005-request-time-runtime-boundary.md)
 * hizo decisivo: si el artefacto todavía horneara el modo, ambos puertos
 * responderían lo mismo y este gate no probaría nada.
 */
export const PERSONAL_PORT = 3110;
export const LOCKED_PORT = 3111;

export const PERSONAL_BASE_URL = `http://127.0.0.1:${PERSONAL_PORT}`;
export const LOCKED_BASE_URL = `http://127.0.0.1:${LOCKED_PORT}`;

/**
 * Valores centinela para `TM-02`.
 *
 * Se inyectan en **ambos** servidores. Ninguno puede aparecer en un body, en un
 * header ni en el payload RSC. Son sintéticos y no corresponden a ninguna
 * credencial real: el repositorio es público y nunca recibe una.
 */
export const SECRET_SENTINELS = {
  LOGO_DEV_PUBLISHABLE_KEY: "pk_SentinelLogoKeyMustStayServer123",
  SEC_USER_AGENT: "sentinel-sec-user-agent-must-not-leak",
  ALPACA_API_KEY_ID: "sentinel-alpaca-key-id-must-not-leak",
  ALPACA_API_SECRET_KEY: "sentinel-alpaca-secret-must-not-leak",
  OPENROUTER_API_KEY: "sentinel-openrouter-key-must-not-leak",
  TAVILY_API_KEY: "sentinel-tavily-key-must-not-leak",
  INDEC_API_TOKEN: "sentinel-indec-token-must-not-leak",
  ALPHA_VANTAGE_API_KEY: "sentinel-alpha-vantage-key-must-not-leak",
  FRED_API_KEY: "sentinel-fred-key-must-not-leak",
  CRON_SECRET: "sentinel-cron-secret-must-not-leak",
  DATABASE_DIRECT_URL:
    "postgresql://sentinel-direct-user:sentinel-direct-password@127.0.0.1:1/sentinel",
  // La base de trading (ADR 0076). La pooled es una URL válida a propósito: el
  // servidor personal la ve configurada y lista, y como apunta a un puerto
  // cerrado, una superficie que la abriera fallaría en vez de pasar.
  TRADING_DATABASE_URL:
    "postgresql://sentinel-trading-user:sentinel-trading-password@127.0.0.1:1/sentinel-trading",
  TRADING_DATABASE_DIRECT_URL:
    "postgresql://sentinel-trading-direct-user:sentinel-trading-direct-password@127.0.0.1:1/sentinel-trading",
  // La app de Schwab y la clave del módulo (ADR 0076). Tienen la forma válida
  // para que el health las vea listas y `/cuenta` llegue a leer su base.
  SCHWAB_APP_KEY: "SentinelSchwabAppKeyMustNotLeak0",
  SCHWAB_APP_SECRET: "SentinelSchwabSecretNoLeak",
  // base64 de "sentinel-trading-secret-key-32b!"
  TRADING_SECRET_KEY: "c2VudGluZWwtdHJhZGluZy1zZWNyZXQta2V5LTMyYiE=",
  // El token del MCP del owner (ADR 0078), con forma válida para que la ruta
  // exista en el servidor personal. base64url de "sentinel-mcp-access-token-32by!!".
  MCP_ACCESS_TOKEN: "c2VudGluZWwtbWNwLWFjY2Vzcy10b2tlbi0zMmJ5ISE",
  // El token de lectura (`F14-09`), distinto del completo.
  // base64url de "sentinel-mcp-read-token-32bytes!".
  MCP_READ_TOKEN: "c2VudGluZWwtbWNwLXJlYWQtdG9rZW4tMzJieXRlcyE",
  // El token de la captura de inmuebles (ADR 0089), con forma válida.
  // base64url de "sentinel-capture-token-32bytes!!".
  CAPTURE_TOKEN: "c2VudGluZWwtY2FwdHVyZS10b2tlbi0zMmJ5dGVzISE",
  // El de la lectura de Ahorros (ADR 0094): "sentinel-savings-token-32bytes!!".
  SAVINGS_TOKEN: "c2VudGluZWwtc2F2aW5ncy10b2tlbi0zMmJ5dGVzISE",
} as const;

export const SENTINEL_VALUES = Object.values(SECRET_SENTINELS);

/**
 * Apunta a un puerto donde no escucha nada, a propósito.
 *
 * `personal` exige una `DATABASE_URL` pooled para existir, pero ninguna
 * superficie de este slice consulta la base. Si alguna empezara a hacerlo, el
 * request fallaría en vez de pasar silenciosamente, así que "esta página no abre
 * PostgreSQL" queda como aserción del gate y no como afirmación de la
 * documentación.
 */
export const UNREACHABLE_DATABASE_URL =
  "postgresql://e2e:e2e@127.0.0.1:1/e2e-must-not-be-opened";

const SHARED_ENVIRONMENT = {
  NODE_ENV: "production",
  // Sin esto el servidor de Next reporta uso por red y el gate dejaría de poder
  // afirmar que no hay egress.
  NEXT_TELEMETRY_DISABLED: "1",
  ...SECRET_SENTINELS,
} as const;

/**
 * `@next/env` no pisa una variable que ya existe en `process.env`, así que estos
 * valores ganan sobre el `.env.local` del owner. La cadena vacía cuenta como
 * declarada y `hasValue()` la lee como ausente, que es la forma de *quitar* una
 * variable sin depender de que el archivo no exista.
 */
export const PERSONAL_ENVIRONMENT: Record<string, string> = {
  ...SHARED_ENVIRONMENT,
  APP_MODE: "personal",
  APP_RUNTIME_ACCESS: "local",
  DATABASE_URL: UNREACHABLE_DATABASE_URL,
  SCHWAB_CALLBACK_URL: "https://127.0.0.1:3443/cuenta/schwab/callback",
  VERCEL: "",
  VERCEL_ENV: "",
};

export const LOCKED_ENVIRONMENT: Record<string, string> = {
  ...SHARED_ENVIRONMENT,
  APP_MODE: "locked",
  APP_RUNTIME_ACCESS: "public",
  DATABASE_URL: "",
  VERCEL: "",
  VERCEL_ENV: "",
};

export const DESKTOP_VIEWPORT = { width: 1440, height: 900 } as const;
export const MOBILE_VIEWPORT = { width: 390, height: 844 } as const;

/** Las rutas que el portal sirve hoy, más la 404. */
export const ROUTES = {
  home: "/",
  calendar: "/calendario",
  notebook: "/cuaderno",
  configuration: "/configuracion",
  realEstateSettings: "/configuracion/inmuebles",
  wealthSettings: "/configuracion/patrimonio",
  transferSettings: "/configuracion/transferencia",
  reference: "/valuacion/referencia",
  valuation: "/valuacion",
  valuationResult: "/valuacion/AAPL",
  sectors: "/sectores",
  sectorMatrix: "/sectores/communication-services",
  sectorDivergences: "/sectores/communication-services/divergencias",
  argentina: "/argentina",
  savings: "/ahorros",
  savingsHistory: "/ahorros/historia",
  wealth: "/patrimonio",
  wealthFlows: "/patrimonio/renta-fija",
  wealthReturns: "/patrimonio/rendimiento",
  fixedIncome: "/patrimonio/renta-fija/catalogo",
  issuers: "/patrimonio/renta-fija/emisores",
  wealthScenarios: "/patrimonio/escenarios",
  account: "/cuenta",
  plan: "/plan",
  finviz: "/plan/finviz",
  journal: "/diario",
  journalStats: "/diario/estadisticas",
  // Dos IDs de Schwab inventados: con la base cerrada nunca llega a buscarlo.
  journalTrade: "/diario/3001-41",
  lessons: "/lecciones",
  lessonSetup: "/lecciones/breakout",
  lessonConcept: "/lecciones/rsi-y-macd",
  realEstate: "/inmuebles",
  realEstateToday: "/inmuebles/hoy",
  realEstatePortfolio: "/inmuebles/cartera",
  realEstateMap: "/inmuebles/mapa",
  // Un uuid inventado: con la base cerrada nunca llega a buscarlo.
  realEstateListing: "/inmuebles/remax-ar.00000000-0000-4000-8000-000000000000",
  missing: "/ruta-que-no-existe",
} as const;

/**
 * Lo que un servidor entrega por cada ruta, en las tres formas en que un valor
 * podría salir: el HTML, los headers y el payload RSC de una navegación del
 * cliente (`F5-02`, `TM-02`). La ruta de export entra aunque no sea una página:
 * su respuesta de error también es una salida.
 */
export const LEAK_SURFACES = [
  ...Object.values(ROUTES),
  "/sectores/communication-services/export",
  // El callback de Schwab con un código y un `state` inventados: su
  // redirección tampoco puede citar nada (ADR 0076).
  "/cuenta/schwab/callback?code=C0.sentinel-code&state=sentinel-state",
] as const;
