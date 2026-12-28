import { describe, expect, it } from "vitest";

import {
  cnvFilingUrl,
  cnvIssuerUrl,
} from "@/modules/wealth/domain/cnv-statements";
import { DECLARED_ISSUERS } from "@/modules/wealth/domain/declared-issuers";
import { fixIssuerUrl } from "@/modules/wealth/domain/fix-rating";
import { filingId } from "@/modules/wealth/infrastructure/synthetic-issuer-pages";
import {
  IOL_MCP_TOOLS,
  mcpBody,
  mcpCallBody,
} from "@/modules/wealth/domain/iol-mcp";
import { IOL_ORDER_TOOLS } from "@/modules/wealth/domain/iol-orders";

import { DEMO_SOURCE_REGISTRY } from "@/modules/ingestion/infrastructure/demo-source-registry";
import { DAMODARAN_COUNTRY_RISK_WORKBOOK } from "@/modules/reference-data/domain/damodaran-datasets";
import {
  findEgressAllowlistEntry,
  listEgressAllowlistEntries,
} from "@/server/egress/egress-allowlist";
import {
  authorizeEgressUrl,
  isAllowedMcpCall,
} from "@/server/egress/egress-policy";

describe("egress allowlist", () => {
  it("holds only sources that a delivered slice needs", () => {
    // La allowlist no se escribe por adelantado. Cada fila de más es un destino
    // alcanzable que ningún test ejercita.
    expect(listEgressAllowlistEntries().map((entry) => entry.sourceId)).toEqual(
      [
        "logo-dev",
        "sec-edgar",
        "datahub-sp500-pddl",
        "yahoo-finance",
        "comafi-cedear",
        "caja-valores-cedear",
        "bcra-itcrm-xlsx",
        "bcra-rem-release",
        "bcra-monetarias-v4",
        "bcra-cambiarias-v1",
        "argentina-series-tiempo",
        "indec-api",
        "alpha-vantage",
        "fred",
        "bcra-calendario-informes",
        "ecb-data-portal",
        "ambito-riesgo-pais",
        "ambito-riesgo-pais-cotizacion",
        "bcr-cac-pizarra",
        "bna-fx",
        "magyp-estimaciones",
        "georef-ar",
        "idecor-geoserver",
        "cordoba-gobierno-abierto",
        "magyp-datos-abiertos",
        "damodaran-current-data",
        "openrouter",
        "tavily",
        "telegram-bot",
        "schwab-oauth",
        "schwab-trader",
        "schwab-marketdata",
        "iol-oauth",
        "iol-api",
        "iol-mcp-oauth",
        "iol-mcp",
        "iol-mcp-orders",
        "cafci-planilla",
        "cnv-emisoras",
        "fix-scr",
      ],
    );
  });

  describe("IOL (ADR 0093): reading the accounts, never trading", () => {
    const iol = listEgressAllowlistEntries().filter((entry) =>
      entry.origins.some((origin) =>
        origin.host.endsWith("iolinversiones.com"),
      ),
    );

    it("has one POST, to the exact token path, and nothing else that writes", () => {
      expect(iol.map((entry) => [entry.sourceId, entry.method])).toEqual([
        ["iol-oauth", "POST"],
        ["iol-api", "GET"],
      ]);
      expect(iol[0]!.origins).toEqual([
        {
          host: "api.iolinversiones.com",
          pathPrefixes: [],
          exactPaths: ["/auth/token"],
        },
      ]);
      expect(iol[1]!.maxRequestBytes).toBe(0);
    });

    it("reaches no trading path from either source", () => {
      for (const path of [
        "/broker/orders",
        "/broker/orders/buy",
        "/broker/trading/orders",
        "/broker/funds/subscribe",
        "/broker/accounts/../orders",
        "/broker/accounts/%2e%2e/orders",
        "/broker/accounts/AR/balances",
        "/auth/token/other",
        "/auth/token?x=1",
        "/api/v2/operar/Comprar",
      ]) {
        for (const entry of iol) {
          expect(
            authorizeEgressUrl(`https://api.iolinversiones.com${path}`, entry)
              .allowed,
            `${entry.sourceId} ${path}`,
          ).toBe(false);
        }
      }
    });

    it("always needs to know whose token it is", () => {
      expect(iol[0]!.credential).toBeNull();
      expect(iol[1]!.credential).toMatchObject({
        kind: "provided_bearer",
        provider: "iol-access-token",
        subject: "required",
      });
    });
  });

  describe("IOL MCP (ADR 0093): five read tools and nothing else", () => {
    const mcp = findEgressAllowlistEntry("iol-mcp")!;
    const call = (value: unknown) =>
      isAllowedMcpCall(
        new TextEncoder().encode(
          typeof value === "string" ? value : JSON.stringify(value),
        ),
        mcp.mcp!,
      );
    const request = (name: string) => ({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name, arguments: {} },
    });

    it("lists exactly the tools the portal calls", () => {
      expect(mcp.mcp!.tools).toEqual([...IOL_MCP_TOOLS]);
      for (const tool of IOL_MCP_TOOLS) {
        expect(isAllowedMcpCall(mcpCallBody(tool), mcp.mcp!)).toBe(true);
      }
    });

    it("refuses any other tool, method, batch or ambiguous body", () => {
      const good = JSON.stringify(request("get_portfolio"));
      for (const body of [
        request("place_order"),
        request("set_access_mode"),
        request("GET_PORTFOLIO"),
        { ...request("get_portfolio"), method: "tools/list" },
        { ...request("get_portfolio"), method: "initialize" },
        { ...request("get_portfolio"), extra: 1 },
        [request("get_portfolio")],
        [request("get_portfolio"), request("place_order")],
        // La misma clave dos veces: cada lector podría elegir una distinta.
        good.replace(`"name":`, `"name":"place_order","name":`),
        good.replace(`"method":`, `"method":"tools/list","method":`),
        `${good} `,
        "",
        "null",
      ]) {
        expect(call(body), JSON.stringify(body)).toBe(false);
      }
    });

    it("lets the orders source validate, and never execute, cancel or accept", () => {
      const orders = findEgressAllowlistEntry("iol-mcp-orders")!;
      expect(orders.mcp!.tools).toEqual([...IOL_ORDER_TOOLS]);
      for (const tool of IOL_ORDER_TOOLS) {
        expect(isAllowedMcpCall(mcpBody(tool, {}), orders.mcp!)).toBe(true);
        // Las lecturas no pueden pedir órdenes ni al revés.
        expect(isAllowedMcpCall(mcpBody(tool, {}), mcp.mcp!)).toBe(false);
      }
      for (const tool of [
        ...IOL_MCP_TOOLS,
        "place_order",
        "place_caucion",
        "subscribe_fci",
        "redeem_fci",
        "cancel_order",
        "create_stop_loss_or_take_profit",
        "accept_ddjj",
        "update_access_mode",
      ])
        expect(isAllowedMcpCall(mcpBody(tool, {}), orders.mcp!), tool).toBe(
          false,
        );
      expect(orders.origins).toEqual(mcp.origins);
      expect(orders.credential).toEqual(mcp.credential);
    });

    it("reaches three exact resources, each holder with their own token", () => {
      const oauth = findEgressAllowlistEntry("iol-mcp-oauth")!;
      const allowed = (entry: typeof mcp, path: string) =>
        authorizeEgressUrl(`https://mcp.invertironline.com${path}`, entry)
          .allowed;
      expect(allowed(mcp, "/")).toBe(true);
      expect(allowed(oauth, "/register")).toBe(true);
      expect(allowed(oauth, "/token")).toBe(true);
      for (const path of ["/token", "/register", "/mcp", "/?x=1", "/authorize"])
        expect(allowed(mcp, path), path).toBe(false);
      for (const path of ["/", "/authorize", "/token?x=1", "/token/x"])
        expect(allowed(oauth, path), path).toBe(false);
      expect(mcp.credential).toMatchObject({
        kind: "provided_bearer",
        provider: "iol-mcp-access-token",
        subject: "required",
      });
    });
  });

  describe("Schwab (ADR 0076): reading the account, never orders", () => {
    const schwab = listEgressAllowlistEntries().filter((entry) =>
      entry.origins.some((origin) => origin.host === "api.schwabapi.com"),
    );

    it("is exactly the three declared sources", () => {
      expect(schwab.map((entry) => entry.sourceId)).toEqual([
        "schwab-oauth",
        "schwab-trader",
        "schwab-marketdata",
      ]);
    });

    it("has no write path: the only POST on the host is the token endpoint", () => {
      // Gate de la Fase 11. Una orden es POST, PUT o DELETE sobre
      // /trader/v1/accounts/{hash}/orders; la puerta sólo admite el método de
      // la fuente y ninguna fuente que no sea GET llega a /trader/.
      for (const entry of schwab) {
        if (entry.method === "GET") {
          expect(entry.maxRequestBytes).toBe(0);
          continue;
        }
        expect(entry.sourceId).toBe("schwab-oauth");
        expect(entry.origins).toEqual([
          { host: "api.schwabapi.com", pathPrefixes: ["/v1/oauth/token"] },
        ]);
      }

      const orders = "https://api.schwabapi.com/trader/v1/accounts/HASH/orders";
      expect(
        authorizeEgressUrl(orders, findEgressAllowlistEntry("schwab-oauth")!)
          .allowed,
      ).toBe(false);
      expect(
        schwab.filter(
          (entry) =>
            entry.method !== "GET" && authorizeEgressUrl(orders, entry).allowed,
        ),
      ).toEqual([]);
    });

    it("never follows a redirect and never reaches another host or the login", () => {
      for (const entry of schwab) {
        expect(entry.maxRedirects).toBe(0);
        expect(entry.identification).toBe("project");
        for (const url of [
          "https://api.schwabapi.com/v1/oauth/authorize",
          "https://api.schwabapi.com/trader/v1/userPreference",
          "https://api.schwabapi.com/marketdata/v1/chains",
          "https://developer.schwab.com/dashboard/apps",
        ]) {
          expect(authorizeEgressUrl(url, entry).allowed).toBe(false);
        }
      }
    });

    it("authenticates the app with Basic and the account with a provided bearer", () => {
      expect(findEgressAllowlistEntry("schwab-oauth")!.credential).toEqual({
        kind: "env_basic",
        userVariable: "SCHWAB_APP_KEY",
        passwordVariable: "SCHWAB_APP_SECRET",
        header: "authorization",
        scheme: "Basic",
      });
      for (const sourceId of ["schwab-trader", "schwab-marketdata"]) {
        expect(findEgressAllowlistEntry(sourceId)!.credential).toEqual({
          kind: "provided_bearer",
          provider: "schwab-access-token",
          header: "authorization",
          scheme: "Bearer",
        });
      }
    });

    it("records rights accepted by the owner and never granted", () => {
      // El acuerdo de la API no se leyó: `owner_accepted`, nunca `allowed`, y
      // sólo para leer la cuenta propia (ADR 0076). Lo demás queda cerrado.
      for (const sourceId of [
        "schwab-oauth",
        "schwab-trader",
        "schwab-marketdata",
        "iol-oauth",
        "iol-api",
        "iol-mcp-oauth",
        "iol-mcp",
        "iol-mcp-orders",
      ]) {
        const entry = DEMO_SOURCE_REGISTRY.find(
          (candidate) => candidate.sourceId === sourceId,
        );
        expect(entry?.approvalStatus).toBe("approved_personal");
        expect(entry?.rights).toEqual({
          personalUse: "owner_accepted",
          automatedAccess: "owner_accepted",
          rawStorage: "restricted",
          normalizedStorage: "owner_accepted",
          derivedStorage: "owner_accepted",
          publicDisplay: "restricted",
          export: "restricted",
          aiTransfer: "restricted",
          // ADR 0078: el asistente del owner lee sus transacciones guardadas.
          ownerAssistant: "owner_accepted",
        });
      }
    });

    it("reaches the account, quotes, candles and market hours", () => {
      for (const [sourceId, url] of [
        ["schwab-oauth", "https://api.schwabapi.com/v1/oauth/token"],
        [
          "schwab-trader",
          "https://api.schwabapi.com/trader/v1/accounts/accountNumbers",
        ],
        [
          "schwab-trader",
          "https://api.schwabapi.com/trader/v1/accounts/HASH/transactions?types=TRADE",
        ],
        [
          "schwab-marketdata",
          "https://api.schwabapi.com/marketdata/v1/quotes?symbols=AAPL",
        ],
        [
          "schwab-marketdata",
          "https://api.schwabapi.com/marketdata/v1/pricehistory?symbol=AAPL",
        ],
        [
          "schwab-marketdata",
          "https://api.schwabapi.com/marketdata/v1/markets?markets=equity",
        ],
      ] as const) {
        expect(
          authorizeEgressUrl(url, findEgressAllowlistEntry(sourceId)!).allowed,
          `${sourceId} ${url}`,
        ).toBe(true);
      }
    });
  });

  it("opens only the official ITCRM workbook on the BCRA site", () => {
    const source = findEgressAllowlistEntry("bcra-itcrm-xlsx")!;
    expect(
      authorizeEgressUrl(
        "https://www.bcra.gob.ar/archivos/Pdfs/PublicacionesEstadisticas/itcrm-serie.xlsx",
        source,
      ).allowed,
    ).toBe(true);
    expect(
      authorizeEgressUrl(
        "https://www.bcra.gob.ar/archivos/Pdfs/PublicacionesEstadisticas/otra-serie.xlsx",
        source,
      ).allowed,
    ).toBe(false);
  });

  it("limits REM egress to the verified October page and workbook", () => {
    const source = findEgressAllowlistEntry("bcra-rem-release")!;
    expect(source.maxRedirects).toBe(0);
    for (const url of [
      "https://www.bcra.gob.ar/publicaciones/relevamiento-de-expectativas-de-mercado-rem-octubre-de-2026/",
      "https://www.bcra.gob.ar/archivos/Pdfs/PublicacionesEstadisticas/informes/relevamiento-expectativas-mercado-tablas-2026-10.xlsx",
    ])
      expect(authorizeEgressUrl(url, source).allowed).toBe(true);
    expect(
      authorizeEgressUrl(
        "https://www.bcra.gob.ar/archivos/Pdfs/PublicacionesEstadisticas/informes/relevamiento-expectativas-mercado-tablas-2026-09.xlsx",
        source,
      ).allowed,
    ).toBe(false);
  });

  it("limits Argentina Series access to the series endpoint", () => {
    const series = findEgressAllowlistEntry("argentina-series-tiempo")!;
    expect(series.method).toBe("GET");
    expect(series.maxRedirects).toBe(0);
    expect(
      authorizeEgressUrl(
        "https://apis.datos.gob.ar/series/api/series/?ids=74.3_IET_0_M_16&start=0&limit=1000",
        series,
      ).allowed,
    ).toBe(true);
    expect(
      authorizeEgressUrl(
        "https://apis.datos.gob.ar/series/api/search/?q=fiscal",
        series,
      ).allowed,
    ).toBe(false);
    expect(
      authorizeEgressUrl(
        "https://datos.gob.ar/series/api/series/?ids=74.3_IET_0_M_16",
        series,
      ).allowed,
    ).toBe(false);
  });

  it("opens only the currency master and quotes of Estadísticas Cambiarias", () => {
    // ADR 0067: un prefijo por recurso; las cotizaciones por fecha quedan fuera.
    const fx = findEgressAllowlistEntry("bcra-cambiarias-v1")!;

    expect(fx.identification).toBe("project");
    expect(fx.credential).toBeNull();
    expect(fx.maxRedirects).toBe(0);

    for (const url of [
      "https://api.bcra.gob.ar/estadisticascambiarias/v1.0/Maestros/Divisas",
      "https://api.bcra.gob.ar/estadisticascambiarias/v1.0/Cotizaciones/USD?fechadesde=1992-01-02&fechahasta=2026-11-02&limit=1000&offset=0",
    ]) {
      expect(authorizeEgressUrl(url, fx).allowed).toBe(true);
    }

    for (const url of [
      "https://api.bcra.gob.ar/estadisticascambiarias/v1.0/Cotizaciones?fecha=2026-10-30",
      "https://api.bcra.gob.ar/estadisticas/v4.0/monetarias",
      "https://api.bcra.gob.ar/CentralDeDeudores/v1.0/Deudas/20123456789",
    ]) {
      expect(authorizeEgressUrl(url, fx).allowed).toBe(false);
    }
  });

  it("opens only Estadísticas Monetarias v4 on the BCRA host, as the project", () => {
    // ADR 0065: el mismo host sirve otras APIs y las versiones deprecadas.
    const bcra = findEgressAllowlistEntry("bcra-monetarias-v4")!;

    expect(bcra.method).toBe("GET");
    expect(bcra.identification).toBe("project");
    expect(bcra.credential).toBeNull();
    expect(bcra.maxRedirects).toBe(0);

    for (const url of [
      "https://api.bcra.gob.ar/estadisticas/v4.0/monetarias?offset=0&limit=1000",
      "https://api.bcra.gob.ar/estadisticas/v4.0/Metodologia?offset=0&limit=250",
      "https://api.bcra.gob.ar/estadisticas/v4.0/monetarias/30?offset=0&limit=3000",
    ]) {
      expect(authorizeEgressUrl(url, bcra).allowed).toBe(true);
    }

    for (const url of [
      "https://api.bcra.gob.ar/estadisticas/v3.0/monetarias",
      "https://api.bcra.gob.ar/CentralDeDeudores/v1.0/Deudas/20123456789",
      "https://www.bcra.gob.ar/aviso-legal/",
    ]) {
      expect(authorizeEgressUrl(url, bcra).allowed).toBe(false);
    }
  });

  it("reaches the model and the search engine only by POST, with a credential the door adds", () => {
    // ADR 0033: un endpoint exacto por fuente, sin redirects, y la credencial
    // declarada por nombre de variable. El valor no vive en la allowlist.
    const openrouter = findEgressAllowlistEntry("openrouter")!;
    const tavily = findEgressAllowlistEntry("tavily")!;

    for (const entry of [openrouter, tavily]) {
      expect(entry.method).toBe("POST");
      expect(entry.identification).toBe("project");
      expect(entry.maxRedirects).toBe(0);
      expect(entry.credential).toMatchObject({ header: "authorization" });
    }

    expect(openrouter.credential).toMatchObject({
      kind: "env_bearer",
      variable: "OPENROUTER_API_KEY",
    });
    expect(tavily.credential).toMatchObject({
      kind: "env_bearer",
      variable: "TAVILY_API_KEY",
    });
    expect(
      authorizeEgressUrl(
        "https://openrouter.ai/api/v1/chat/completions",
        openrouter,
      ).allowed,
    ).toBe(true);
    expect(
      authorizeEgressUrl("https://api.tavily.com/search", tavily).allowed,
    ).toBe(true);

    for (const url of [
      "https://openrouter.ai/api/v1/models",
      "https://openrouter.ai/api/v1/keys",
      "https://openrouter.ai/api/v1/credits",
    ]) {
      expect(authorizeEgressUrl(url, openrouter).allowed).toBe(false);
    }

    for (const url of [
      "https://api.tavily.com/extract",
      "https://api.tavily.com/crawl",
    ]) {
      expect(authorizeEgressUrl(url, tavily).allowed).toBe(false);
    }
  });

  it("reaches the owner's Telegram bot only at sendMessage, with the token in the path the door adds", () => {
    // ADR 0092: un recurso exacto, sin query ni redirects; la ruta que el
    // adaptador pide no lleva el token, que antepone la puerta.
    const telegram = findEgressAllowlistEntry("telegram-bot")!;
    expect(telegram.method).toBe("POST");
    expect(telegram.identification).toBe("project");
    expect(telegram.maxRedirects).toBe(0);
    expect(telegram.credential).toEqual({
      kind: "env_path",
      variable: "TELEGRAM_BOT_TOKEN",
      segmentPrefix: "bot",
    });
    expect(
      authorizeEgressUrl("https://api.telegram.org/sendMessage", telegram)
        .allowed,
    ).toBe(true);
    for (const url of [
      "https://api.telegram.org/getUpdates",
      "https://api.telegram.org/bot123:abc/sendMessage",
      "https://api.telegram.org/sendMessage?chat_id=1",
      "https://api.telegram.org/sendMessage/x",
      "https://telegram.org/sendMessage",
    ]) {
      expect(authorizeEgressUrl(url, telegram).allowed).toBe(false);
    }
  });

  it("keeps every data source on GET, with a credential only where the source demands one", () => {
    for (const entry of listEgressAllowlistEntries()) {
      if (
        entry.sourceId === "openrouter" ||
        entry.sourceId === "tavily" ||
        entry.sourceId === "telegram-bot" ||
        entry.sourceId === "iol-api" ||
        entry.sourceId === "iol-mcp" ||
        entry.sourceId === "iol-mcp-orders" ||
        entry.sourceId.startsWith("schwab-")
      ) {
        continue;
      }
      // Estimaciones Agrícolas answers a form, not a URL (ADR 0071); Georef
      // normalizes addresses in batches of up to 1,000 (`F13-06`); IOL's token
      // endpoint takes its credentials in the body (ADR 0093).
      if (
        entry.sourceId === "magyp-estimaciones" ||
        entry.sourceId === "georef-ar" ||
        entry.sourceId === "iol-oauth" ||
        entry.sourceId === "iol-mcp-oauth"
      ) {
        expect(entry.method).toBe("POST");
        expect(entry.credential).toBeNull();
        expect(entry.maxRedirects).toBe(0);
        continue;
      }

      expect(entry.method).toBe("GET");
      expect(entry.maxRequestBytes).toBe(0);
      if (entry.sourceId === "indec-api") {
        expect(entry.credential).toMatchObject({
          kind: "env_bearer",
          variable: "INDEC_API_TOKEN",
        });
      } else if (entry.sourceId === "fred") {
        expect(entry.credential).toEqual({
          kind: "env_query",
          variable: "FRED_API_KEY",
          parameter: "api_key",
        });
        expect(entry.maxRedirects).toBe(0);
        expect(
          authorizeEgressUrl(
            "https://api.stlouisfed.org/fred/releases/dates?file_type=json",
            entry,
          ).allowed,
        ).toBe(true);
        expect(
          authorizeEgressUrl(
            "https://api.stlouisfed.org/fred/series/observations",
            entry,
          ).allowed,
        ).toBe(false);
      } else if (entry.sourceId === "alpha-vantage") {
        // ADR 0083: the key only travels as a query parameter the door adds.
        expect(entry.credential).toEqual({
          kind: "env_query",
          variable: "ALPHA_VANTAGE_API_KEY",
          parameter: "apikey",
        });
        expect(entry.maxRedirects).toBe(0);
        expect(
          authorizeEgressUrl(
            "https://www.alphavantage.co/query?function=EARNINGS_ESTIMATES&symbol=AAPL",
            entry,
          ).allowed,
        ).toBe(true);
        expect(
          authorizeEgressUrl(
            "https://www.alphavantage.co/documentation/",
            entry,
          ).allowed,
        ).toBe(false);
      } else {
        expect(entry.credential).toBeNull();
      }
    }
  });

  it("reaches only the location resources of `F13-06`", () => {
    const cases: readonly (readonly [string, string, readonly string[]])[] = [
      [
        "georef-ar",
        "https://apis.datos.gob.ar/georef/api/direcciones",
        [
          "https://apis.datos.gob.ar/georef/api/provincias",
          "https://apis.datos.gob.ar/georef/api/direcciones?direccion=x",
          "https://apis.datos.gob.ar/series/api/series",
        ],
      ],
      [
        "idecor-geoserver",
        "https://idecor-ws.mapascordoba.gob.ar/geoserver/idecor/wfs?service=WFS&request=GetFeature&typeNames=idecor:parcelas",
        [
          "https://idecor-ws.mapascordoba.gob.ar/geoserver/idecor/wms?service=WMS",
          "https://idecor-ws.mapascordoba.gob.ar/geoserver/web/",
          "https://idecor-ws.mapascordoba.gob.ar/geoserver/ows?service=WFS",
        ],
      ],
      [
        "cordoba-gobierno-abierto",
        "https://gobiernoabierto.cordoba.gob.ar/datos/recurso/18854/Barrio_1.kmz",
        [
          "https://gobiernoabierto.cordoba.gob.ar/datos/recurso/17613/Barrio.kml",
          "https://gobiernoabierto.cordoba.gob.ar/api/datos-abiertos/dato/118/version-dato",
        ],
      ],
    ];
    for (const [sourceId, allowed, refused] of cases) {
      const entry = findEgressAllowlistEntry(sourceId)!;
      expect(entry.identification).toBe("project");
      expect(entry.maxRedirects).toBe(0);
      expect(authorizeEgressUrl(allowed, entry).allowed).toBe(true);
      for (const url of refused) {
        expect(authorizeEgressUrl(url, entry).allowed).toBe(false);
      }
    }
    expect(findEgressAllowlistEntry("georef-ar")!.method).toBe("POST");
  });

  it("reaches only the one resource each soy source publishes", () => {
    // ADR 0071: each host serves far more than the series the portal reads.
    const cases: readonly (readonly [string, string, readonly string[]])[] = [
      [
        "bcr-cac-pizarra",
        "https://www.cac.bcr.com.ar/es/api/prices/987/export?product=13&type=pizarra&date_start=2000-01-01&date_end=2026-11-04&period=day",
        [
          "https://www.cac.bcr.com.ar/es/precios-de-pizarra/consultas",
          "https://www.bcr.com.ar/es/mercados",
        ],
      ],
      [
        "bna-fx",
        "https://www.bna.com.ar/Cotizador/DescargarPorFecha?idMonedaDescarga=55&fechaDesde=01%2F01%2F2000&fechaHasta=04%2F11%2F2026&id=monedas",
        [
          "https://www.bna.com.ar/Personas",
          "https://www.bna.com.ar/Cotizador/MonedasHistorico",
        ],
      ],
      [
        "magyp-estimaciones",
        "https://datosestimaciones.magyp.gob.ar/reportes.php?reporte=Estimaciones",
        ["https://datosestimaciones.magyp.gob.ar/ajax/getProvincias.php"],
      ],
      [
        "magyp-datos-abiertos",
        "https://datos.magyp.gob.ar/dataset/8ae4865f-d2f2-45a2-9343-7a4a12728a90/resource/3bfe4630-91e2-46cd-82ad-cf8dc94d3dfb/download/soja-serie-1941-2024-anual.csv",
        ["https://datos.magyp.gob.ar/api/3/action/package_show?id=soja"],
      ],
    ];
    for (const [sourceId, allowed, refused] of cases) {
      const entry = findEgressAllowlistEntry(sourceId)!;
      expect(entry.identification).toBe("project");
      expect(authorizeEgressUrl(allowed, entry).allowed).toBe(true);
      for (const url of refused) {
        expect(authorizeEgressUrl(url, entry).allowed).toBe(false);
      }
    }
  });

  it("reaches only Ámbito's history of country risk closes", () => {
    // ADR 0080: the day's value moves during the session and stays out.
    const entry = findEgressAllowlistEntry("ambito-riesgo-pais")!;
    expect(entry.identification).toBe("project");
    expect(entry.method).toBe("GET");
    expect(entry.credential).toBeNull();
    expect(
      authorizeEgressUrl(
        "https://mercados.ambito.com/riesgopais/historico-general/1990-01-01/2026-11-17",
        entry,
      ).allowed,
    ).toBe(true);
    for (const refused of [
      "https://mercados.ambito.com/riesgopais/variacion",
      "https://mercados.ambito.com/dolar/oficial/historico-general/2026-01-01/2026-11-17",
      "https://www.ambito.com/contenidos/riesgo-pais.html",
    ]) {
      expect(authorizeEgressUrl(refused, entry).allowed).toBe(false);
    }
  });

  it("allows only the fixed Ámbito quote endpoint, with no search or redirects", () => {
    const source = findEgressAllowlistEntry("ambito-riesgo-pais-cotizacion")!;
    const url = "https://mercados.ambito.com/riesgopais/variacion";
    expect(source).toMatchObject({
      maxRedirects: 0,
      deadlineMs: 5_000,
      maxResponseBytes: 4 * 1024,
    });
    expect(authorizeEgressUrl(url, source).allowed).toBe(true);
    for (const refused of [
      `${url}/historico`,
      `${url}-otra`,
      `${url}?fecha=2026-11-26`,
      "https://mercados.ambito.com/riesgopais/historico-general/2026-11-26/2026-11-27",
    ]) {
      expect(authorizeEgressUrl(refused, source).allowed).toBe(false);
    }
  });

  it("reads the declared INDEC services with the owner's token and nothing else on that host", () => {
    // ADR 0069: el token del INDEC sale sólo hacia sus servicios de datos; el
    // portal, su login y el catálogo no se alcanzan.
    const indec = findEgressAllowlistEntry("indec-api")!;
    expect(indec.identification).toBe("project");
    expect(indec.maxRedirects).toBe(0);
    expect(
      authorizeEgressUrl(
        "https://api.indec.gob.ar/v1/estimador-mensual-de-actividad-economica-nivel-general?limit=1000&offset=0",
        indec,
      ).allowed,
    ).toBe(true);
    for (const service of [
      "ipc_nacional",
      "valorizacion_canastas_cba_cbt",
      "ipi_manufacturero",
      "ipi_minero",
      "sipm_precios_mayoristas",
      "icc_precios_construccion",
      "indice_salarios",
    ]) {
      expect(
        authorizeEgressUrl(
          `https://api.indec.gob.ar/v1/${service}?limit=1000&offset=0`,
          indec,
        ).allowed,
      ).toBe(true);
    }
    for (const url of [
      "https://api.indec.gob.ar/api/datasets",
      "https://api.indec.gob.ar/api/auth/me",
      "https://api.indec.gob.ar/v1/ipi_pesquero",
      "https://www.indec.gob.ar/v1/comercio_exterior_exportacion_bienes",
    ]) {
      expect(authorizeEgressUrl(url, indec).allowed).toBe(false);
    }
  });

  it("reaches the nine Damodaran files one by one, never the whole site", () => {
    const entry = findEgressAllowlistEntry("damodaran-current-data");

    expect(entry?.origins).toEqual([
      {
        host: "pages.stern.nyu.edu",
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
    ]);
    expect(entry?.maxRedirects).toBe(0);
    // El pin del libro vive con los datasets: la allowlist abre esa ruta y
    // ninguna otra del directorio (ADR 0034).
    expect(entry?.origins[0]?.pathPrefixes).toContain(
      new URL(DAMODARAN_COUNTRY_RISK_WORKBOOK.url).pathname,
    );
  });

  it("returns null for a source that is not listed, with no default", () => {
    expect(findEgressAllowlistEntry("alpaca-market-data")).toBeNull();
    expect(findEgressAllowlistEntry("")).toBeNull();
  });

  it("names every allowlisted source in the source registry too", () => {
    // Las dos listas responden preguntas distintas —a dónde se puede abrir un
    // socket, y de qué se tiene derecho a ingerir— pero una fuente que sólo
    // existe en una de las dos es un descuido en cualquiera de los dos sentidos.
    const registered = new Set(
      DEMO_SOURCE_REGISTRY.map((entry) => entry.sourceId),
    );

    for (const entry of listEgressAllowlistEntries()) {
      expect(registered).toContain(entry.sourceId);
    }
  });

  it("carries no rights information, so being listed cannot express permission", () => {
    // El punto de tener dos controles es que ninguno pueda cubrir al otro, y acá
    // eso es estructural: una entrada de allowlist no tiene dónde escribir un
    // derecho. Responde "¿a dónde se puede abrir un socket?" y nada más.
    for (const entry of listEgressAllowlistEntries()) {
      expect(Object.keys(entry).sort()).toEqual([
        "credential",
        "deadlineMs",
        "identification",
        "maxRedirects",
        "maxRequestBytes",
        "maxResponseBytes",
        ...(["iol-mcp", "iol-mcp-orders"].includes(entry.sourceId)
          ? ["mcp"]
          : []),
        "method",
        "origins",
        ...(entry.sourceId === "logo-dev" ? ["refererOriginVariable"] : []),
        "sourceId",
      ]);
    }
  });

  it("leaves an approved source unreachable when it is not listed", () => {
    // El recíproco del caso anterior: `alpaca-market-data` está registrada y aun
    // así no se alcanza, porque la aprobación de derechos no agrega destinos.
    const registered = DEMO_SOURCE_REGISTRY.map((entry) => entry.sourceId);

    expect(registered).toContain("alpaca-market-data");
    expect(findEgressAllowlistEntry("alpaca-market-data")).toBeNull();
  });

  it("records that both allowlisted sources passed the owner's rights review", () => {
    // Aprobadas el 2026-09-05. Se afirma acá para que quitarle los derechos a una
    // fuente y dejarla alcanzable sea un cambio visible y no una omisión.
    for (const sourceId of ["sec-edgar", "datahub-sp500-pddl"]) {
      const entry = DEMO_SOURCE_REGISTRY.find(
        (candidate) => candidate.sourceId === sourceId,
      );

      expect(entry?.approvalStatus).toBe("approved_personal");
      expect(entry?.rights.automatedAccess).toBe("allowed");
      expect(entry?.rightsReviewedAt).not.toBeNull();
    }
  });

  it("keeps each source's raw storage right at whatever was actually reviewed", () => {
    // El gate pide sólo lo que el adaptador usa, así que una fila se revisa de
    // nuevo recién cuando algo necesita un derecho que decía `unknown`. Las dos
    // fuentes alcanzables divergen justo ahí, y la divergencia se afirma para que
    // conceder un derecho por arrastre no pase inadvertido.
    const findRights = (sourceId: string) =>
      DEMO_SOURCE_REGISTRY.find((entry) => entry.sourceId === sourceId)?.rights;

    // ADR 0023: los extractos congelados obligaron a contestar por `sec-edgar`.
    expect(findRights("sec-edgar")?.rawStorage).toBe("allowed");
    expect(findRights("sec-edgar")?.publicDisplay).toBe("allowed");
    // ADR 0033: mandar un extracto a un modelo es copiarlo, y la SEC autoriza
    // copiar con cita. Se contestó cuando apareció el receptor.
    expect(findRights("sec-edgar")?.aiTransfer).toBe("allowed");

    // El universo se persiste normalizado y derivado; nadie guardó su payload.
    expect(findRights("datahub-sp500-pddl")?.rawStorage).toBe("unknown");
  });

  it("records that Yahoo was accepted by the owner and never granted", () => {
    // Es la distinción que la ADR 0026 agregó al vocabulario, y se afirma acá
    // para que nadie la borre "simplificando" a `allowed`: `allowed` significa
    // que una fuente primaria cubre el uso, y Yahoo no cubre ninguno.
    const entry = DEMO_SOURCE_REGISTRY.find(
      (candidate) => candidate.sourceId === "yahoo-finance",
    );

    expect(entry?.approvalStatus).toBe("approved_personal");
    expect(entry?.rights.personalUse).toBe("owner_accepted");
    expect(entry?.rights.automatedAccess).toBe("owner_accepted");
    expect(entry?.rights.normalizedStorage).toBe("owner_accepted");
    // Ninguno de estos es `allowed`: nadie los concedió.
    expect(entry?.rights.automatedAccess).not.toBe("allowed");
    // Y una decisión del owner no alcanza para una superficie pública.
    expect(entry?.rights.publicDisplay).toBe("restricted");
    expect(entry?.rights.rawStorage).toBe("restricted");
  });

  it("records that both CEDEAR issuers were accepted by the owner and never granted", () => {
    // ADR 0027. Comafi prohíbe almacenar por escrito y Caja de Valores no
    // publica términos: ninguno concede, así que ninguno puede decir `allowed`.
    for (const sourceId of ["comafi-cedear", "caja-valores-cedear"]) {
      const entry = DEMO_SOURCE_REGISTRY.find(
        (candidate) => candidate.sourceId === sourceId,
      );

      expect(entry?.approvalStatus).toBe("approved_personal");
      expect(entry?.rights.automatedAccess).toBe("owner_accepted");
      expect(entry?.rights.normalizedStorage).toBe("owner_accepted");
      expect(entry?.rights.rawStorage).toBe("restricted");
      expect(entry?.rights.publicDisplay).toBe("restricted");
    }
  });

  it("authorizes the declared CEDEAR publications and no neighboring paths", () => {
    const comafi = findEgressAllowlistEntry("comafi-cedear")!;
    const caja = findEgressAllowlistEntry("caja-valores-cedear")!;

    expect(
      authorizeEgressUrl(
        "https://www.comafi.com.ar/custodiaglobal/json/apps/getproducts.aspx",
        comafi,
      ).allowed,
    ).toBe(true);
    expect(
      authorizeEgressUrl("https://cajadevalores.com.ar/Servicios/Cedears", caja)
        .allowed,
    ).toBe(true);

    expect(
      authorizeEgressUrl(
        "https://www.comafi.com.ar/custodiaglobal/Multimedios/otros/14779.xlsx",
        comafi,
      ).allowed,
    ).toBe(true);
    for (const url of [
      "https://www.comafi.com.ar/custodiaglobal/json/apps/getfiles.aspx?Category=1",
      "https://www.comafi.com.ar/custodiaglobal/Multimedios/otros/99999.xlsx",
      "https://hb.comafi.com.ar/",
    ]) {
      expect(authorizeEgressUrl(url, comafi).allowed).toBe(false);
    }

    for (const url of [
      "https://cajadevalores.com.ar/Tramites/Index",
      "https://inversores.cajadevalores.com.ar/",
    ]) {
      expect(authorizeEgressUrl(url, caja).allowed).toBe(false);
    }
  });

  it("authorizes one Yahoo chart path and nothing else on that host", () => {
    const entry = findEgressAllowlistEntry("yahoo-finance");

    expect(entry).not.toBeNull();
    expect(
      authorizeEgressUrl(
        "https://query1.finance.yahoo.com/v8/finance/chart/AAPL?range=5y&interval=1d",
        entry!,
      ).allowed,
    ).toBe(true);

    for (const url of [
      "https://query1.finance.yahoo.com/v7/finance/quote?symbols=AAPL",
      "https://query1.finance.yahoo.com/v1/finance/search?q=apple",
      "https://query2.finance.yahoo.com/v8/finance/chart/AAPL",
      "https://finance.yahoo.com/quote/AAPL",
    ]) {
      expect(authorizeEgressUrl(url, entry!).allowed).toBe(false);
    }
  });

  it("reaches the page of every declared issuer and nothing else of those sites", () => {
    const allowed = (sourceId: string, url: string) =>
      authorizeEgressUrl(url, findEgressAllowlistEntry(sourceId)!).allowed;
    for (const { cuit, fix } of DECLARED_ISSUERS) {
      expect(allowed("cnv-emisoras", cnvIssuerUrl(cuit))).toBe(true);
      if (fix !== null) {
        expect(allowed("fix-scr", fixIssuerUrl(fix.id)), fix.name).toBe(true);
      }
    }
    expect(allowed("cnv-emisoras", cnvFilingUrl(filingId(1)))).toBe(true);
    expect(allowed("cnv-emisoras", "https://www.cnv.gov.ar/SitioWeb/")).toBe(
      false,
    );
    expect(allowed("fix-scr", "https://www.fixscr.com/site/login")).toBe(false);
  });

  it("authorizes the SEC endpoints that Phase 2 needs", () => {
    const entry = findEgressAllowlistEntry("sec-edgar");

    expect(entry).not.toBeNull();

    for (const url of [
      "https://data.sec.gov/api/xbrl/companyfacts/CIK0000320193.json",
      "https://data.sec.gov/api/xbrl/companyconcept/CIK0000320193/us-gaap/Revenues.json",
      "https://data.sec.gov/api/xbrl/frames/us-gaap/Revenues/USD/CY2024Q1I.json",
      "https://data.sec.gov/submissions/CIK0000320193.json",
      "https://www.sec.gov/files/company_tickers.json",
      "https://www.sec.gov/files/company_tickers_exchange.json",
      // F5-03: el documento principal de un 10-K.
      "https://www.sec.gov/Archives/edgar/data/320193/000032019325000079/aapl-20250927.htm",
    ]) {
      expect(authorizeEgressUrl(url, entry!).allowed).toBe(true);
    }
  });

  it("leaves the rest of the SEC site unreachable", () => {
    const entry = findEgressAllowlistEntry("sec-edgar")!;

    for (const url of [
      "https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany",
      "https://www.sec.gov/Archives/edgar/daily-index/2026/QTR3/",
      "https://www.sec.gov/Archives/edgar/full-index/company.idx",
      "https://efts.sec.gov/LATEST/search-index?q=test",
      "https://data.sec.gov/api/xbrl/",
    ]) {
      expect(authorizeEgressUrl(url, entry).allowed).toBe(false);
    }
  });
});
