import { expect, test } from "@playwright/test";

import { ROUTES } from "../support/runtime";
import { withinMain } from "../support/streaming";

/**
 * El patrimonio (`F16-03`) en el runtime personal del gate: la base de trading
 * apunta a un puerto cerrado, así que no hay ni un total ni un cero.
 */
test("el patrimonio dice que la base no respondió y no inventa un total", async ({
  page,
}) => {
  await page.goto(ROUTES.wealth);
  const main = withinMain(page);

  await expect(
    main.getByRole("heading", { level: 1, name: "Patrimonio" }),
  ).toBeVisible();
  await expect(
    main.getByRole("heading", {
      level: 2,
      name: "Base de trading no disponible",
    }),
  ).toBeVisible();
  await expect(main.getByText("US$")).toHaveCount(0);
  await expect(main.getByText("Leyendo IOL")).toHaveCount(0);
});

test("el inicio lleva al patrimonio", async ({ page }) => {
  await page.goto(ROUTES.home);
  await expect(
    page
      .getByRole("region", { name: "Familia" })
      .getByRole("link", { name: /^Patrimonio /u }),
  ).toHaveAttribute("href", ROUTES.wealth);
});
