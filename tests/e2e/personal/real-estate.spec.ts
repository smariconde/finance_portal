import { expect, test } from "@playwright/test";

import { ROUTES } from "../support/runtime";
import { withinMain } from "../support/streaming";

/**
 * Los avisos inmobiliarios (`F13-02`) sin base: la lista dice que la base no
 * respondió debajo de su título, y un aviso mal escrito es la ruta
 * inexistente sin tocar la base.
 */
test("la lista de avisos dice que la base no respondió", async ({ page }) => {
  await page.goto(ROUTES.realEstate);

  await expect(
    page.getByRole("heading", { level: 1, name: "Inmuebles" }),
  ).toBeVisible();
  await expect(
    withinMain(page).getByText(
      "Avisos no disponibles: la base personal no respondió.",
    ),
  ).toBeVisible();
});

test("«Hoy» dice que la base no respondió y marca su ruta hermana", async ({
  page,
}) => {
  await page.goto(ROUTES.realEstateToday);

  await expect(
    page.getByRole("heading", { level: 1, name: "Inmuebles" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Secciones de inmuebles" })
      .getByRole("link", { name: "Hoy" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    withinMain(page).getByText(
      "Avisos no disponibles: la base personal no respondió.",
    ),
  ).toBeVisible();
});

test("la cartera dice que la base no respondió y marca su ruta hermana", async ({
  page,
}) => {
  await page.goto(ROUTES.realEstatePortfolio);

  await expect(
    page.getByRole("heading", { level: 1, name: "Inmuebles" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Secciones de inmuebles" })
      .getByRole("link", { name: "Cartera" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    withinMain(page).getByText(
      "Avisos no disponibles: la base personal no respondió.",
    ),
  ).toBeVisible();
});

test("el mapa dice que la base no respondió y es parte de Oportunidades", async ({
  page,
}) => {
  await page.goto(ROUTES.realEstateMap);

  await expect(
    page
      .getByRole("navigation", { name: "Secciones de inmuebles" })
      .getByRole("link", { name: "Oportunidades" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    withinMain(page).getByText(
      "Avisos no disponibles: la base personal no respondió.",
    ),
  ).toBeVisible();
});

test("un aviso de un portal que no existe es la ruta inexistente", async ({
  page,
}) => {
  await page.goto("/inmuebles/otro-portal.123");

  await expect(
    page.getByRole("heading", { level: 1, name: "Esa ruta no existe" }),
  ).toBeVisible();
});

test("los números de inmuebles dicen que la base no respondió, dentro de Configuración", async ({
  page,
}) => {
  await page.goto(ROUTES.realEstateSettings);

  await expect(
    page.getByRole("heading", { level: 1, name: "Configuración" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Secciones de configuración" })
      .getByRole("link", { name: "Inmuebles" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    withinMain(page).getByText(
      "Números no disponibles: la base personal no respondió.",
    ),
  ).toBeVisible();
});
