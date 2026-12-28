import {
  egressAllowlistEntrySchema,
  type EgressAllowlistEntry,
} from "./egress-policy";

/**
 * Allowlist de egress del proyecto: los únicos destinos a los que este runtime
 * puede abrir un socket.
 *
 * Está vacía salvo por lo que un slice entregado necesita. Agregar una fuente es
 * agregar una fila acá **y** una rights row aprobada en el registro de fuentes;
 * ninguna de las dos alcanza sola. Una fuente que no está acá no se alcanza aunque
 * sus derechos estén aprobados, y una que está acá no se ingiere si sus derechos
 * no lo están.
 *
 * Los prefijos de path son parte del control, no una comodidad. `data.sec.gov` y
 * `www.sec.gov` no sirven los mismos recursos, y acotar el path evita que un bug
 * de construcción de URL termine paseando por el sitio entero de la SEC.
 */
export const EGRESS_ALLOWLIST_VERSION = "egress-allowlist-1.10.0";

const ENTRIES: readonly EgressAllowlistEntry[] = Object.freeze([
  egressAllowlistEntrySchema.parse({
    sourceId: "logo-dev",
    refererOriginVariable: "LOGO_DEV_REFERER",
    origins: [{ host: "img.logo.dev", pathPrefixes: ["/ticker/"] }],
    identification: "project",
    maxResponseBytes: 256 * 1024,
    deadlineMs: 8_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "sec-edgar",
    origins: [
      {
        host: "data.sec.gov",
        pathPrefixes: [
          "/api/xbrl/companyconcept/",
          "/api/xbrl/companyfacts/",
          "/api/xbrl/frames/",
          "/submissions/",
        ],
      },
      {
        host: "www.sec.gov",
        pathPrefixes: [
          "/files/company_tickers.json",
          "/files/company_tickers_exchange.json",
          // Los documentos de una presentación, para leer las secciones
          // dirigidas de un 10-K (`F5-03`, ADR 0033). El nombre del documento
          // viene de `submissions` y el localizador lo exige plano, sin barras.
          "/Archives/edgar/data/",
        ],
      },
    ],
    // `companyfacts` de un emisor grande son varios MB de JSON sin comprimir. El
    // techo deja pasar el más grande esperado y corta bastante antes de que una
    // respuesta inesperada pueda consumir la memoria del runtime.
    maxResponseBytes: 32 * 1024 * 1024,
    deadlineMs: 30_000,
    // `www.sec.gov` puede redirigir un archivo estático; `data.sec.gov` no
    // redirige. Dos saltos cubren el caso real y cortan una cadena.
    maxRedirects: 2,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "datahub-sp500-pddl",
    origins: [
      {
        host: "raw.githubusercontent.com",
        // Sólo este dataset. `raw.githubusercontent.com` sirve el contenido de
        // todo GitHub, así que el prefijo es lo único que separa "un archivo
        // versionado del paquete PDDL" de "cualquier archivo de cualquier repo".
        pathPrefixes: ["/datasets/s-and-p-500-companies/"],
      },
      {
        // El pin exige resolver a qué commit corresponde la versión vigente, y
        // eso sólo lo dice la API. Es el mismo paquete y por eso comparte fuente
        // en vez de inventar una: lo que cambia es el host que sirve su
        // metadata, que es exactamente lo que esta lista empareja.
        host: "api.github.com",
        pathPrefixes: ["/repos/datasets/s-and-p-500-companies/commits"],
      },
    ],
    // El CSV de constituyentes son decenas de KB; el techo deja margen para que
    // crezca y corta mucho antes de que un archivo equivocado sea un problema.
    maxResponseBytes: 4 * 1024 * 1024,
    deadlineMs: 30_000,
    // El host sirve el archivo directo. Un redirect acá sería una señal, no un
    // caso a seguir.
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "yahoo-finance",
    origins: [
      {
        host: "query1.finance.yahoo.com",
        // Sólo el chart de un símbolo. El host sirve muchos otros endpoints
        // —quotes, search, screeners— y el prefijo es lo único que separa "la
        // serie diaria de una security" de "el resto de la API no contractual".
        pathPrefixes: ["/v8/finance/chart/"],
      },
    ],
    // Cinco años de cierres diarios con eventos son ~140 KB por security. El
    // techo deja margen para un símbolo con más historia y corta mucho antes de
    // que una respuesta inesperada sea un problema.
    maxResponseBytes: 8 * 1024 * 1024,
    deadlineMs: 30_000,
    // El endpoint responde directo. Un redirect acá sería una señal, no un caso
    // a seguir: puede ser la pantalla de consentimiento que Yahoo interpone.
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "comafi-cedear",
    origins: [
      {
        host: "www.comafi.com.ar",
        // Registro JSON y una planilla fija sólo para símbolos locales (ADR 0056).
        // No se abre el resto del sitio ni la banca electrónica.
        pathPrefixes: [
          "/custodiaglobal/json/apps/getproducts.aspx",
          "/custodiaglobal/Multimedios/otros/14779.xlsx",
        ],
      },
    ],
    // El registro entero son ~350 KB de JSON. El techo deja margen para que
    // crezca y corta mucho antes de que una respuesta inesperada sea un problema.
    maxResponseBytes: 4 * 1024 * 1024,
    deadlineMs: 30_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "caja-valores-cedear",
    origins: [
      {
        host: "cajadevalores.com.ar",
        // Sólo la página de CEDEAR, que el servidor entrega con la tabla
        // renderizada. El resto del sitio —trámites, portal de inversores— no
        // tiene nada que este registro necesite.
        pathPrefixes: ["/Servicios/Cedears"],
      },
    ],
    // La página son ~65 KB de HTML.
    maxResponseBytes: 2 * 1024 * 1024,
    deadlineMs: 30_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "bcra-itcrm-xlsx",
    origins: [
      {
        host: "www.bcra.gob.ar",
        pathPrefixes: [
          "/archivos/Pdfs/PublicacionesEstadisticas/itcrm-serie.xlsx",
        ],
      },
    ],
    identification: "project",
    maxResponseBytes: 8 * 1024 * 1024,
    deadlineMs: 30_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "bcra-rem-release",
    origins: [
      {
        host: "www.bcra.gob.ar",
        pathPrefixes: [
          "/publicaciones/relevamiento-de-expectativas-de-mercado-rem-octubre-de-2026/",
          "/archivos/Pdfs/PublicacionesEstadisticas/informes/relevamiento-expectativas-mercado-tablas-2026-10.xlsx",
        ],
      },
    ],
    identification: "project",
    maxResponseBytes: 2 * 1024 * 1024,
    deadlineMs: 30_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "bcra-monetarias-v4",
    origins: [
      {
        host: "api.bcra.gob.ar",
        // Sólo Estadísticas Monetarias v4. El host sirve también la Central de
        // Deudores y los cheques denunciados, que este portal no usa, y las
        // versiones deprecadas (ADR 0065).
        pathPrefixes: [
          "/estadisticas/v4.0/monetarias",
          "/estadisticas/v4.0/Metodologia",
        ],
      },
    ],
    // Se identifica como el proyecto: el contacto del owner es de la SEC.
    identification: "project",
    // La página más grande, la primera del catálogo, son ~350 KB.
    maxResponseBytes: 2 * 1024 * 1024,
    deadlineMs: 30_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "bcra-cambiarias-v1",
    origins: [
      {
        host: "api.bcra.gob.ar",
        // Sólo Estadísticas Cambiarias v1: el maestro de monedas y sus
        // cotizaciones (ADR 0067). El resto del host queda cerrado.
        pathPrefixes: [
          "/estadisticascambiarias/v1.0/Maestros/Divisas",
          "/estadisticascambiarias/v1.0/Cotizaciones/",
        ],
      },
    ],
    identification: "project",
    // Una página de 1.000 días de una moneda son ~140 KB.
    maxResponseBytes: 1024 * 1024,
    deadlineMs: 30_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "argentina-series-tiempo",
    origins: [
      {
        host: "apis.datos.gob.ar",
        pathPrefixes: ["/series/api/series/"],
      },
    ],
    identification: "project",
    maxResponseBytes: 2 * 1024 * 1024,
    deadlineMs: 30_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "indec-api",
    origins: [
      {
        host: "api.indec.gob.ar",
        // Servicios de datos declarados de `F9-04` y `F9-08`. El catálogo, el
        // login y el OpenAPI del portal quedan fuera: el token sirve para leer
        // datos. Cada servicio nuevo es una fila más, con su slice.
        pathPrefixes: [
          "/v1/estimador-mensual-de-actividad-economica-nivel-general",
          "/v1/estimador-mensual-de-actividad-economica-sectores",
          "/v1/ipc_nacional",
          "/v1/valorizacion_canastas_cba_cbt",
          "/v1/ipi_manufacturero",
          "/v1/ipi_minero",
          "/v1/sipm_precios_mayoristas",
          "/v1/icc_precios_construccion",
          "/v1/indice_salarios",
        ],
      },
    ],
    identification: "project",
    // JWT del owner (12 meses de vida); lo agrega la puerta, nunca el adaptador.
    credential: {
      variable: "INDEC_API_TOKEN",
      header: "authorization",
      scheme: "Bearer",
    },
    // Una página son a lo sumo 1.000 filas de unas pocas columnas.
    maxResponseBytes: 2 * 1024 * 1024,
    deadlineMs: 30_000,
    maxRedirects: 0,
  }),
  // Consenso y calendario de resultados (ADR 0083 y 0088). La puerta agrega apikey.
  egressAllowlistEntrySchema.parse({
    sourceId: "alpha-vantage",
    origins: [{ host: "www.alphavantage.co", pathPrefixes: ["/query"] }],
    identification: "project",
    credential: {
      kind: "env_query",
      variable: "ALPHA_VANTAGE_API_KEY",
      parameter: "apikey",
    },
    // 42 filas pesaron ~42 KB el 2026-11-18.
    maxResponseBytes: 512 * 1024,
    deadlineMs: 30_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "fred",
    origins: [
      { host: "api.stlouisfed.org", pathPrefixes: ["/fred/releases/dates"] },
    ],
    identification: "project",
    credential: {
      kind: "env_query",
      variable: "FRED_API_KEY",
      parameter: "api_key",
    },
    maxResponseBytes: 512 * 1024,
    deadlineMs: 15_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "bcra-calendario-informes",
    origins: [
      { host: "www.bcra.gob.ar", pathPrefixes: ["/calendario-de-informes/"] },
    ],
    identification: "project",
    maxResponseBytes: 256 * 1024,
    deadlineMs: 15_000,
    maxRedirects: 0,
  }),
  // Tasa libre de riesgo en EUR (ADR 0087): el
  // rendimiento par a 10 años de la curva AAA; y en DKK, el bono danés a 10 años
  // (`F6-58`). El resto del portal de datos
  // queda cerrado.
  egressAllowlistEntrySchema.parse({
    sourceId: "ecb-data-portal",
    origins: [
      {
        host: "data-api.ecb.europa.eu",
        pathPrefixes: [
          "/service/data/YC/B.U2.EUR.4F.G_N_A.SV_C_YM.PY_10Y",
          "/service/data/IRS/M.DK.L.L40.CI.0000.DKK.N.Z",
        ],
      },
    ],
    identification: "project",
    // Diez días hábiles pesaron 1 KB el 2026-11-25.
    maxResponseBytes: 256 * 1024,
    deadlineMs: 30_000,
    maxRedirects: 0,
  }),
  // Riesgo país (ADR 0080): el histórico y la cotización tienen cuotas propias.
  egressAllowlistEntrySchema.parse({
    sourceId: "ambito-riesgo-pais",
    origins: [
      {
        host: "mercados.ambito.com",
        pathPrefixes: ["/riesgopais/historico-general/"],
      },
    ],
    identification: "project",
    // 7.206 cierres desde 1998 pesaron 176 KB el 2026-11-17.
    maxResponseBytes: 2 * 1024 * 1024,
    deadlineMs: 30_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "ambito-riesgo-pais-cotizacion",
    origins: [
      {
        host: "mercados.ambito.com",
        pathPrefixes: [],
        exactPaths: ["/riesgopais/variacion"],
      },
    ],
    identification: "project",
    maxResponseBytes: 4 * 1024,
    deadlineMs: 5_000,
    maxRedirects: 0,
  }),
  // Soja (ADR 0071): un recurso por fuente. Cada host sirve mucho más —el
  // sitio de la Bolsa, el home banking del BNA, el resto de los reportes del
  // Ministerio— y nada de eso se alcanza.
  egressAllowlistEntrySchema.parse({
    sourceId: "bcr-cac-pizarra",
    origins: [
      {
        host: "www.cac.bcr.com.ar",
        pathPrefixes: ["/es/api/prices/987/export"],
      },
    ],
    identification: "project",
    // La planilla con 27 años de pizarra pesa ~160 KB.
    maxResponseBytes: 4 * 1024 * 1024,
    // El servidor tarda ~15 s en armarla.
    deadlineMs: 60_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "bna-fx",
    origins: [
      {
        host: "www.bna.com.ar",
        pathPrefixes: ["/Cotizador/DescargarPorFecha"],
      },
    ],
    identification: "project",
    // Veinticinco años de una moneda son ~250 KB.
    maxResponseBytes: 2 * 1024 * 1024,
    deadlineMs: 30_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "magyp-estimaciones",
    origins: [
      {
        host: "datosestimaciones.magyp.gob.ar",
        pathPrefixes: ["/reportes.php"],
      },
    ],
    // Un formulario: cultivo, variables y rango. Sin credencial.
    method: "POST",
    identification: "project",
    maxRequestBytes: 4 * 1024,
    maxResponseBytes: 1024 * 1024,
    deadlineMs: 30_000,
    maxRedirects: 0,
  }),
  // Ubicación de los avisos (`F13-06`, ADR 0089, Decisión 6). Georef por
  // lotes (`POST`, hasta 1.000 direcciones), el WFS de IDECOR (la capa 8256
  // entera y una parcela por punto) y el KMZ de barrios de la Municipalidad.
  egressAllowlistEntrySchema.parse({
    sourceId: "georef-ar",
    origins: [
      {
        host: "apis.datos.gob.ar",
        pathPrefixes: [],
        exactPaths: ["/georef/api/direcciones"],
      },
    ],
    method: "POST",
    identification: "project",
    // 1.000 direcciones son ~80 KB de JSON.
    maxRequestBytes: 256 * 1024,
    // La medición: 364 direcciones respondieron 237 KB.
    maxResponseBytes: 2 * 1024 * 1024,
    deadlineMs: 30_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "idecor-geoserver",
    origins: [
      {
        host: "idecor-ws.mapascordoba.gob.ar",
        // Un prefijo y no un path exacto: el WFS se consulta por query string.
        // El resto del GeoServer (WMS, otros workspaces, la consola) queda fuera.
        pathPrefixes: ["/geoserver/idecor/wfs"],
      },
    ],
    identification: "project",
    // La 8256 entera pesó 2,4 MB el 2026-11-28; una parcela, 1,6 KB.
    maxResponseBytes: 12 * 1024 * 1024,
    deadlineMs: 60_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "cordoba-gobierno-abierto",
    origins: [
      {
        host: "gobiernoabierto.cordoba.gob.ar",
        pathPrefixes: [],
        exactPaths: ["/datos/recurso/18854/Barrio_1.kmz"],
      },
    ],
    identification: "project",
    // El KMZ pesó 524 KB.
    maxResponseBytes: 4 * 1024 * 1024,
    deadlineMs: 30_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "magyp-datos-abiertos",
    origins: [
      {
        host: "datos.magyp.gob.ar",
        pathPrefixes: [
          "/dataset/8ae4865f-d2f2-45a2-9343-7a4a12728a90/resource/3bfe4630-91e2-46cd-82ad-cf8dc94d3dfb/download/",
        ],
      },
    ],
    identification: "project",
    maxResponseBytes: 1024 * 1024,
    deadlineMs: 30_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "damodaran-current-data",
    origins: [
      {
        host: "pages.stern.nyu.edu",
        // Los nueve archivos, uno por uno: el host sirve el sitio entero de NYU
        // Stern y los directorios `datafile/` y `pc/datasets/` cientos de tablas
        // que este portal no usa. Un archivo nuevo es un diff revisable, no un
        // comodín (ADR 0032). El libro del riesgo país cambia de nombre con
        // cada actualización y su pin vive en `damodaran-datasets.ts` (ADR 0034).
        pathPrefixes: [
          "/~adamodar/New_Home_Page/datafile/Betas.html",
          "/~adamodar/pc/datasets/ctrypremJuly26.xlsx",
          "/~adamodar/pc/fcffsimpleginzu.xlsx",
          "/~adamodar/New_Home_Page/datafile/histimpl.html",
          "/~adamodar/New_Home_Page/datafile/ratings.html",
          "/~adamodar/New_Home_Page/datafile/EVA.html",
          "/~adamodar/New_Home_Page/datafile/margin.html",
          "/~adamodar/New_Home_Page/datafile/capex.html",
          "/~adamodar/New_Home_Page/datafile/psdata.html",
        ],
      },
    ],
    // La página más grande, la de betas, son ~460 KB de HTML exportado por Excel.
    maxResponseBytes: 4 * 1024 * 1024,
    deadlineMs: 30_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "openrouter",
    origins: [
      {
        host: "openrouter.ai",
        // Sólo el chat. El modelo no tiene herramientas y no puede pedir una
        // URL: lo que lee es lo que el proyecto le manda (ADR 0033).
        pathPrefixes: ["/api/v1/chat/completions"],
      },
    ],
    method: "POST",
    identification: "project",
    credential: {
      variable: "OPENROUTER_API_KEY",
      header: "authorization",
      scheme: "Bearer",
    },
    // Una resolución con evidencia son ~25.000 tokens de entrada, unos 100 KB.
    // El techo deja el doble y es también el que acota el peor caso del gasto:
    // un byte nunca es menos que un token.
    maxRequestBytes: 256 * 1024,
    // La respuesta es un JSON chico con un schema cerrado.
    maxResponseBytes: 1024 * 1024,
    // Un modelo con 25.000 tokens de entrada puede tardar decenas de segundos
    // en contestar; más que esto ya es una falla que sube de escalón.
    deadlineMs: 90_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "tavily",
    origins: [{ host: "api.tavily.com", pathPrefixes: ["/search"] }],
    method: "POST",
    identification: "project",
    credential: {
      variable: "TAVILY_API_KEY",
      header: "authorization",
      scheme: "Bearer",
    },
    // La consulta es el nombre de la empresa y las industrias candidatas.
    maxRequestBytes: 8 * 1024,
    // Hasta cinco resultados con su extracto.
    maxResponseBytes: 512 * 1024,
    deadlineMs: 30_000,
    maxRedirects: 0,
  }),
  // Alertas al owner por su bot de Telegram (ADR 0092): un solo método, a un
  // solo recurso. La puerta antepone `/bot<token>` después de autorizar
  // `/sendMessage`; el `chat_id` viaja en el cuerpo.
  egressAllowlistEntrySchema.parse({
    sourceId: "telegram-bot",
    origins: [
      {
        host: "api.telegram.org",
        pathPrefixes: [],
        exactPaths: ["/sendMessage"],
      },
    ],
    method: "POST",
    identification: "project",
    credential: {
      kind: "env_path",
      variable: "TELEGRAM_BOT_TOKEN",
      segmentPrefix: "bot",
    },
    // Un mensaje son a lo sumo 4.096 caracteres, que en UTF-8 y JSON no pasan
    // de 16 KB.
    maxRequestBytes: 16 * 1024,
    // La respuesta repite el mensaje enviado.
    maxResponseBytes: 64 * 1024,
    deadlineMs: 15_000,
    maxRedirects: 0,
  }),
  // Schwab (ADR 0076): lectura de la cuenta, nunca órdenes. Tres fuentes en el
  // mismo host y un solo `POST`, el del token. Ninguna entrada admite escribir
  // sobre `/trader/v1/`: una orden necesitaría `POST`, `PUT` o `DELETE` ahí, y
  // la puerta rechaza cualquier método que no sea el de la fuente. La app de
  // Schwab, además, tiene Order Limit 0.
  egressAllowlistEntrySchema.parse({
    sourceId: "schwab-oauth",
    origins: [{ host: "api.schwabapi.com", pathPrefixes: ["/v1/oauth/token"] }],
    method: "POST",
    identification: "project",
    // La app se autentica con Basic; la puerta lo arma desde las dos variables.
    credential: {
      kind: "env_basic",
      userVariable: "SCHWAB_APP_KEY",
      passwordVariable: "SCHWAB_APP_SECRET",
      header: "authorization",
      scheme: "Basic",
    },
    // El formulario lleva el código o el refresh token: unos cientos de bytes.
    maxRequestBytes: 4 * 1024,
    maxResponseBytes: 64 * 1024,
    deadlineMs: 15_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "schwab-trader",
    origins: [
      { host: "api.schwabapi.com", pathPrefixes: ["/trader/v1/accounts"] },
    ],
    identification: "project",
    credential: {
      kind: "provided_bearer",
      provider: "schwab-access-token",
      header: "authorization",
      scheme: "Bearer",
    },
    // Posiciones, saldos u órdenes de una cuenta; las transacciones de un rango.
    maxResponseBytes: 4 * 1024 * 1024,
    deadlineMs: 15_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "schwab-marketdata",
    origins: [
      {
        host: "api.schwabapi.com",
        pathPrefixes: [
          "/marketdata/v1/quotes",
          "/marketdata/v1/pricehistory",
          "/marketdata/v1/markets",
        ],
      },
    ],
    identification: "project",
    credential: {
      kind: "provided_bearer",
      provider: "schwab-access-token",
      header: "authorization",
      scheme: "Bearer",
    },
    maxResponseBytes: 4 * 1024 * 1024,
    deadlineMs: 15_000,
    maxRedirects: 0,
  }),
  // La API de IOL (ADR 0093), para la renta fija. No ofrece un token de sólo
  // lectura —el mismo puede operar—, así que el límite es éste: un solo `POST`,
  // el del token y por ruta exacta, y `GET` en dos prefijos sin cuentas.
  // Una orden necesitaría `POST` o `DELETE` fuera de ahí.
  egressAllowlistEntrySchema.parse({
    sourceId: "iol-oauth",
    origins: [
      {
        host: "api.iolinversiones.com",
        pathPrefixes: [],
        exactPaths: ["/auth/token"],
      },
    ],
    method: "POST",
    identification: "project",
    // Usuario y contraseña, o un refresh token.
    maxRequestBytes: 8 * 1024,
    maxResponseBytes: 64 * 1024,
    deadlineMs: 15_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "iol-api",
    origins: [
      {
        host: "api.iolinversiones.com",
        pathPrefixes: ["/broker/assets/", "/broker/market-data/"],
      },
    ],
    identification: "project",
    credential: {
      kind: "provided_bearer",
      provider: "iol-access-token",
      subject: "required",
      header: "authorization",
      scheme: "Bearer",
    },
    // El panel de obligaciones negociables trae más de mil símbolos.
    maxResponseBytes: 8 * 1024 * 1024,
    deadlineMs: 15_000,
    maxRedirects: 0,
  }),
  // El MCP de IOL va con el acceso que cada titular autoriza en su página. Todo va por `POST /`: la lista de herramientas es el control.
  egressAllowlistEntrySchema.parse({
    sourceId: "iol-mcp-oauth",
    origins: [
      {
        host: "mcp.invertironline.com",
        pathPrefixes: [],
        exactPaths: ["/register", "/token"],
      },
    ],
    method: "POST",
    identification: "project",
    maxRequestBytes: 8 * 1024,
    maxResponseBytes: 64 * 1024,
    deadlineMs: 15_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "iol-mcp",
    origins: [
      {
        host: "mcp.invertironline.com",
        pathPrefixes: [],
        exactPaths: ["/"],
      },
    ],
    method: "POST",
    identification: "project",
    credential: {
      kind: "provided_bearer",
      provider: "iol-mcp-access-token",
      subject: "required",
      header: "authorization",
      scheme: "Bearer",
    },
    mcp: {
      tools: [
        "get_access_mode",
        "get_portfolio",
        "get_aum_evolution",
        "get_activities",
        "get_caucion_rate",
      ],
      protocolVersion: "2025-06-18",
    },
    maxRequestBytes: 4 * 1024,
    // Años de movimientos vienen en una sola respuesta.
    maxResponseBytes: 16 * 1024 * 1024,
    deadlineMs: 30_000,
    maxRedirects: 0,
  }),
  // Las órdenes que pide el agente del owner (`F16-13`): sólo las que **validan**. IOL
  // responde un enlace y la orden la confirma el titular en su página. Ninguna
  // herramienta que ejecute entra acá.
  egressAllowlistEntrySchema.parse({
    sourceId: "iol-mcp-orders",
    origins: [
      {
        host: "mcp.invertironline.com",
        pathPrefixes: [],
        exactPaths: ["/"],
      },
    ],
    method: "POST",
    identification: "project",
    credential: {
      kind: "provided_bearer",
      provider: "iol-mcp-access-token",
      subject: "required",
      header: "authorization",
      scheme: "Bearer",
    },
    mcp: {
      tools: [
        "validate_order",
        "validate_caucion",
        "validate_fci_subscription",
        "validate_fci_redemption",
      ],
      protocolVersion: "2025-06-18",
    },
    maxRequestBytes: 4 * 1024,
    maxResponseBytes: 256 * 1024,
    deadlineMs: 20_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "cafci-planilla",
    origins: [
      {
        host: "api.pub.cafci.org.ar",
        pathPrefixes: [],
        exactPaths: ["/pb_get"],
      },
    ],
    identification: "project",
    // 904 KB el 2026-12-26.
    maxResponseBytes: 4 * 1024 * 1024,
    deadlineMs: 30_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "cnv-emisoras",
    origins: [
      {
        host: "www.cnv.gov.ar",
        pathPrefixes: ["/SitioWeb/Empresas/Empresa/"],
      },
      {
        host: "aif2.cnv.gov.ar",
        pathPrefixes: ["/presentations/publicview/"],
      },
    ],
    identification: "project",
    // El índice de YPF pesa 6,7 MB: trae todo lo que presentó.
    maxResponseBytes: 16 * 1024 * 1024,
    deadlineMs: 30_000,
    maxRedirects: 0,
  }),
  egressAllowlistEntrySchema.parse({
    sourceId: "fix-scr",
    origins: [
      {
        // La empresa va en la consulta, que una ruta exacta no admite.
        host: "www.fixscr.com",
        pathPrefixes: ["/emisor/view"],
      },
    ],
    identification: "project",
    maxResponseBytes: 2 * 1024 * 1024,
    deadlineMs: 30_000,
    maxRedirects: 0,
  }),
]);

const BY_SOURCE_ID: ReadonlyMap<string, EgressAllowlistEntry> = new Map(
  ENTRIES.map((entry) => [entry.sourceId, entry]),
);

/** Devuelve `null` cuando la fuente no está en la allowlist: no hay default. */
export function findEgressAllowlistEntry(
  sourceId: string,
): EgressAllowlistEntry | null {
  return BY_SOURCE_ID.get(sourceId) ?? null;
}

export function listEgressAllowlistEntries(): readonly EgressAllowlistEntry[] {
  return ENTRIES;
}
