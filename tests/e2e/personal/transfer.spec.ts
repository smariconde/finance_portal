import { expect, test } from "@playwright/test";

import { ROUTES } from "../support/runtime";
import { withinMain } from "../support/streaming";

/**
 * La transferencia de la base (`F15-05`) en el runtime personal del gate: la
 * base apunta a un puerto cerrado, así que la página se niega en vez de
 * mostrar un mes en cero, que parecería una lectura.
 */
test.describe("transferencia sin base", () => {
  test("dice que la base no respondió", async ({ page }) => {
    await page.goto(ROUTES.transferSettings);

    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Base personal no disponible",
      }),
    ).toBeVisible();
    await expect(
      withinMain(page).getByText(
        /La transferencia necesita leer la base personal/u,
      ),
    ).toBeVisible();
  });
});
