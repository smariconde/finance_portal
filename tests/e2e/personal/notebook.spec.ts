import { expect, test } from "@playwright/test";

import { ROUTES } from "../support/runtime";
import { withinMain } from "../support/streaming";

/**
 * El cuaderno del asistente (`F14-05`) en el runtime personal del gate: la
 * base apunta a un puerto cerrado, así que la página se niega con su estado
 * propio en vez de mostrar un cuaderno vacío, que parecería una respuesta.
 */
test.describe("cuaderno sin base", () => {
  test("dice que la base no respondió", async ({ page }) => {
    await page.goto(ROUTES.notebook);

    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Base personal no disponible",
      }),
    ).toBeVisible();
    await expect(
      withinMain(page).getByText(/El cuaderno necesita leer la base personal/u),
    ).toBeVisible();
  });
});
