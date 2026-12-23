import { expect, test } from "@playwright/test";

import { ROUTES } from "../support/runtime";

/**
 * Los titulares del patrimonio (`F16-02`) en el runtime personal del gate: la
 * base de trading apunta a un puerto cerrado, así que la página lo dice en vez
 * de ofrecer un alta que no se guardaría. Nunca se habla con IOL.
 */
test("el patrimonio dice que la base no respondió y no pide credenciales", async ({
  page,
}) => {
  await page.goto(ROUTES.wealthSettings);

  await expect(
    page.getByRole("heading", { level: 1, name: "Configuración" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: "Base de trading no disponible",
    }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Secciones de configuración" })
      .getByRole("link", { name: "Patrimonio" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: /titular/iu })).toHaveCount(0);
});
