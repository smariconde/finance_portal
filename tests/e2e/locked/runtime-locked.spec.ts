import { expect, test } from "@playwright/test";

import { ROUTES, SENTINEL_VALUES } from "../support/runtime";
import { expectNoSecretLeaks } from "../support/secrets";
import { withinMain } from "../support/streaming";

/**
 * Runtime trabado (`F1-07`, `TM-01`, `TM-02`, `TM-04`).
 *
 * Este servidor corre **el mismo build** que el personal; sólo cambia su
 * entorno. Que responda una negativa es lo que prueba que la frontera vive en el
 * request y no en el artefacto
 * ([ADR 0005](../../../docs/architecture/adr/0005-request-time-runtime-boundary.md)).
 */
test.describe("negativa del runtime trabado", () => {
  test("niega la corrida de referencia en vez de servirla", async ({
    page,
  }) => {
    await page.goto(ROUTES.reference);

    await expect(
      page.getByRole("heading", { level: 1, name: "Runtime trabado" }),
    ).toBeVisible();
    await expect(
      page.getByText(
        /La corrida de referencia del motor no se sirve porque este entorno no pudo probar que es privado/,
      ),
    ).toBeVisible();
  });

  test("no filtra ningún dato de la corrida que el modo personal sí sirve", async ({
    page,
  }) => {
    const response = await page.goto(ROUTES.reference);
    const html = (await response?.text()) ?? "";

    // Un runtime trabado no tiene una versión reducida del producto: nada del
    // contenido de la corrida puede aparecer, ni siquiera en el payload RSC.
    for (const leaked of [
      "FixtureCo",
      "13,39",
      "13.38595823089633093010436561532236",
      "fb0277d0",
      "b0c831f0",
      "Sensibilidad",
      "Hecho reportado",
    ]) {
      expect(html, `filtró "${leaked}"`).not.toContain(leaked);
    }
  });

  test("niega la corrida por ticker y las matrices", async ({ page }) => {
    for (const [route, surface] of [
      [ROUTES.valuation, "La corrida por ticker"],
      [ROUTES.valuationResult, "El resultado de la valuación"],
      [ROUTES.sectors, "Las matrices por sector"],
      [ROUTES.sectorMatrix, "La matriz de riesgo sectorial"],
      [ROUTES.sectorDivergences, "La matriz de divergencias sectorial"],
      [ROUTES.argentina, "El tablero argentino"],
      [ROUTES.account, "La cuenta"],
      [ROUTES.plan, "El plan"],
      [ROUTES.finviz, "El screener"],
      [ROUTES.journal, "El diario"],
      [ROUTES.journalStats, "Las estadísticas del diario"],
      [ROUTES.journalTrade, "El diario"],
      [ROUTES.realEstate, "Los avisos inmobiliarios"],
      [ROUTES.realEstateToday, "La vista Hoy"],
      [ROUTES.realEstatePortfolio, "La cartera"],
      [ROUTES.realEstateMap, "El mapa de avisos"],
      [ROUTES.realEstateSettings, "Los números de inmuebles"],
      [ROUTES.transferSettings, "La transferencia"],
      [ROUTES.savings, "Los ahorros"],
      [ROUTES.savingsHistory, "La historia de los ahorros"],
      [ROUTES.wealth, "El patrimonio"],
      [ROUTES.wealthFlows, "La renta fija"],
      [ROUTES.wealthReturns, "El rendimiento"],
      [ROUTES.fixedIncome, "La renta fija"],
      [ROUTES.issuers, "La renta fija"],
      [ROUTES.wealthScenarios, "Los escenarios"],
      [ROUTES.wealthSettings, "El patrimonio"],
      [ROUTES.realEstateListing, "La ficha del aviso"],
      [ROUTES.notebook, "El cuaderno"],
    ] as const) {
      await page.goto(route);

      await expect(
        page.getByRole("heading", { level: 1, name: "Runtime trabado" }),
      ).toBeVisible();
      await expect(
        withinMain(page).getByText(new RegExp(`${surface} no se sirve porque`)),
      ).toBeVisible();
    }
  });

  test("el callback de Schwab no abre nada y no repite el input", async ({
    request,
  }) => {
    const response = await request.get(
      "/cuenta/schwab/callback?code=C0.sentinel-code&state=sentinel-state",
      { maxRedirects: 0 },
    );
    expect(response.status()).toBe(303);
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect(response.headers().location).toMatch(
      /\/cuenta\?schwab=unavailable$/u,
    );
  });

  test("niega la URL directa del CSV antes de leer fuentes", async ({
    request,
  }) => {
    const response = await request.get(`${ROUTES.sectorMatrix}/export`);
    expect(response.status()).toBe(403);
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect(await response.text()).toBe("Export no disponible.");
  });

  test("declara el modo trabado en el shell", async ({ page }) => {
    await page.goto(ROUTES.home);

    // El badge lleva un prefijo `sr-only` que nombra la dimensión, así que su
    // texto accesible completo es el que se afirma.
    await expect(page.getByText("Estado: Trabado")).toBeVisible();
  });

  test("sirve las lecciones, que son contenido, sin el historial del diario", async ({
    page,
  }) => {
    await page.goto(ROUTES.lessonSetup);

    await expect(
      page.getByRole("heading", { level: 1, name: "Breakout" }),
    ).toBeVisible();
    await expect(page.getByRole("list", { name: "Reglas" })).toBeVisible();
    // El historial sale de la base de trading: trabado, ni se lo menciona.
    await expect(
      page.getByRole("heading", { name: "Tu historial" }),
    ).toHaveCount(0);

    await page.goto(ROUTES.lessons);
    await expect(
      page.getByRole("columnheader", { name: "Trades" }),
    ).toHaveCount(0);
  });

  test("el calendario de la NYSE es código y se lee también trabado", async ({
    page,
  }) => {
    await page.goto(ROUTES.calendar);

    await expect(
      page.getByRole("heading", { level: 1, name: "Calendario" }),
    ).toBeVisible();
    await expect(
      page.getByRole("table", { name: /Horario regular de la bolsa/u }),
    ).toBeVisible();
  });

  test("mantiene el diagnóstico disponible, que es la salida del estado", async ({
    page,
  }) => {
    await page.goto(ROUTES.configuration);

    await expect(
      page.getByRole("heading", { level: 1, name: "Configuración" }),
    ).toBeVisible();
    await expect(page.getByText("locked")).toBeVisible();
  });

  test("nombra la configuración que falta, nunca su valor", async ({
    page,
  }) => {
    await page.goto(ROUTES.reference);

    await expect(
      page.getByText("Se muestran los nombres, nunca los valores."),
    ).toBeVisible();
    // `DATABASE_URL` se declara vacía en este servidor, así que el nombre es
    // legítimo y accionable.
    await expect(page.getByText("DATABASE_URL", { exact: true })).toBeVisible();
  });

  test("ningún valor de configuración aparece en el body ni en los headers", async ({
    page,
  }) => {
    for (const route of Object.values(ROUTES)) {
      const response = await page.goto(route);
      const html = (await response?.text()) ?? "";
      const headers = JSON.stringify(response?.headers() ?? {});

      for (const sentinel of SENTINEL_VALUES) {
        expect(html, `${route} filtró un centinela en el body`).not.toContain(
          sentinel,
        );
        expect(
          headers,
          `${route} filtró un centinela en un header`,
        ).not.toContain(sentinel);
      }

      // Los fragmentos de un connection string son lo que un leak parcial
      // dejaría escapar primero.
      expect(html).not.toContain("sentinel-direct-password");
      expect(html).not.toContain("postgresql://");
    }
  });

  test("ningún centinela aparece tampoco en el payload RSC ni en el export", async ({
    request,
  }) => {
    await expectNoSecretLeaks(request);
  });

  test("responde 404 con su propia superficie, también trabado", async ({
    page,
  }) => {
    const response = await page.goto(ROUTES.missing);

    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { level: 1, name: "Esa ruta no existe" }),
    ).toBeVisible();
  });

  test("conserva los headers de seguridad base", async ({ page }) => {
    const response = await page.goto(ROUTES.home);
    const headers = response?.headers() ?? {};

    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBeDefined();
    expect(headers["x-powered-by"]).toBeUndefined();
  });
});
