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
  await expect(main.getByText("Actualizando")).toHaveCount(0);
});

test("el inicio lleva al patrimonio", async ({ page }) => {
  await page.goto(ROUTES.home);
  await expect(
    page
      .getByRole("region", { name: "Familia" })
      .getByRole("link", { name: /^Patrimonio /u }),
  ).toHaveAttribute("href", ROUTES.wealth);
});

test("el catálogo de renta fija dice que la base no respondió", async ({
  page,
}) => {
  await page.goto(ROUTES.fixedIncome);
  const main = withinMain(page);
  await expect(
    main.getByRole("heading", { level: 1, name: "Renta fija" }),
  ).toBeVisible();
  await expect(
    main.getByRole("heading", {
      level: 2,
      name: "Base de trading no disponible",
    }),
  ).toBeVisible();
  await expect(main.getByRole("table")).toHaveCount(0);
  await expect(
    main
      .getByRole("navigation", { name: "Vista" })
      .getByRole("link", { name: "Cartera" }),
  ).toHaveAttribute("href", ROUTES.wealth);
});

test("el plan dice que la base no respondió y no pide números", async ({
  page,
}) => {
  await page.goto(ROUTES.wealthPlan);
  const main = withinMain(page);
  await expect(
    main.getByRole("heading", { level: 1, name: "Plan" }),
  ).toBeVisible();
  await expect(
    main.getByRole("heading", {
      level: 2,
      name: "Base de trading no disponible",
    }),
  ).toBeVisible();
  await expect(main.getByRole("textbox")).toHaveCount(0);
});

test("los escenarios dicen que la base no respondió y no calculan nada", async ({
  page,
}) => {
  await page.goto(ROUTES.wealthScenarios);
  const main = withinMain(page);
  await expect(
    main.getByRole("heading", { level: 1, name: "Escenarios" }),
  ).toBeVisible();
  await expect(
    main.getByRole("heading", {
      level: 2,
      name: "Base de trading no disponible",
    }),
  ).toBeVisible();
  await expect(main.getByRole("spinbutton")).toHaveCount(0);
  await expect(main.getByRole("table")).toHaveCount(0);
});

test("la proyección dice que la base no respondió y no proyecta nada", async ({
  page,
}) => {
  await page.goto(ROUTES.wealthProjection);
  const main = withinMain(page);
  await expect(
    main.getByRole("heading", { level: 1, name: "Proyección" }),
  ).toBeVisible();
  await expect(
    main.getByRole("heading", {
      level: 2,
      name: "Base de trading no disponible",
    }),
  ).toBeVisible();
  await expect(main.getByRole("textbox")).toHaveCount(0);
  await expect(main.getByText("US$")).toHaveCount(0);
});

test("los cobros dicen que la base no respondió y no prometen nada", async ({
  page,
}) => {
  await page.goto(ROUTES.wealthFlows);
  const main = withinMain(page);
  await expect(
    main.getByRole("heading", { level: 1, name: "Renta fija" }),
  ).toBeVisible();
  await expect(
    main.getByRole("heading", {
      level: 2,
      name: "Base de trading no disponible",
    }),
  ).toBeVisible();
  await expect(main.getByText("US$")).toHaveCount(0);
  await expect(
    main
      .getByRole("navigation", { name: "Renta fija" })
      .getByRole("link", { name: "Catálogo" }),
  ).toHaveAttribute("href", ROUTES.fixedIncome);
});

test("los emisores dicen que la base no respondió y no inventan un dato", async ({
  page,
}) => {
  await page.goto(ROUTES.issuers);
  const main = withinMain(page);
  await expect(
    main.getByRole("heading", { level: 1, name: "Renta fija" }),
  ).toBeVisible();
  await expect(
    main.getByRole("heading", {
      level: 2,
      name: "Base de trading no disponible",
    }),
  ).toBeVisible();
  await expect(main.getByText("veces")).toHaveCount(0);
});
