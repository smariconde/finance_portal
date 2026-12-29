import { expect, test } from "@playwright/test";

import {
  SAVINGS_EXTENSION_ORIGIN,
  SAVINGS_READING_VERSION,
} from "../../../src/modules/savings/domain/savings-reading";
import { syntheticSavingsReading } from "../../../src/modules/savings/infrastructure/synthetic-savings";
import { ROUTES, SECRET_SENTINELS, SENTINEL_VALUES } from "../support/runtime";
import { withinMain } from "../support/streaming";

/**
 * Los ahorros (`F17-02` y `F17-03`) en el runtime personal del gate: la base de las cuentas apunta
 * a un puerto cerrado, así que no hay ni un total ni un cero.
 */
for (const [route, title] of [
  [ROUTES.savings, "Ahorros"],
  [ROUTES.savingsHistory, "Historia"],
] as const)
  test(`${route} dice que la base no respondió y no inventa un número`, async ({
    page,
  }) => {
    await page.goto(route);
    const main = withinMain(page);
    await expect(
      main.getByRole("heading", { level: 1, name: title }),
    ).toBeVisible();
    await expect(
      main.getByRole("heading", {
        level: 2,
        name: "Base de trading no disponible",
      }),
    ).toBeVisible();
    await expect(main.getByText("US$")).toHaveCount(0);
  });

test("el inicio lleva a los ahorros, aparte de la familia", async ({
  page,
}) => {
  await page.goto(ROUTES.home);
  await expect(
    page
      .getByRole("region", { name: "Personal" })
      .getByRole("link", { name: /^Ahorros /u }),
  ).toHaveAttribute("href", ROUTES.savings);
});

test("la lectura exige POST, su extensión y su token, y no filtra la base", async ({
  request,
}) => {
  const path = "/api/ahorros/lectura";
  const origin = SAVINGS_EXTENSION_ORIGIN;
  const send = (headers: Record<string, string>) =>
    request.post(path, {
      data: {
        contract: SAVINGS_READING_VERSION,
        account: "900001",
        reading: syntheticSavingsReading(),
      },
      headers,
    });
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

  const get = await request.get(path);
  const page = await send({
    origin: "https://clientes.balanz.com",
    ...bearer(SECRET_SENTINELS.SAVINGS_TOKEN),
  });
  const anonymous = await send({ origin });
  const otherToken = await send({
    origin,
    ...bearer(SECRET_SENTINELS.CAPTURE_TOKEN),
  });
  const extension = await send({
    origin,
    ...bearer(SECRET_SENTINELS.SAVINGS_TOKEN),
  });
  expect(
    [get, page, anonymous, otherToken, extension].map((r) => r.status()),
  ).toEqual([405, 403, 401, 401, 503]);

  for (const response of [get, page, anonymous, otherToken, extension]) {
    const text = `${await response.text()}${JSON.stringify(response.headers())}`;
    for (const sentinel of SENTINEL_VALUES)
      expect(text).not.toContain(sentinel);
  }
});
