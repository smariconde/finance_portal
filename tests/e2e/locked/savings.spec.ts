import { expect, test } from "@playwright/test";

import { SAVINGS_EXTENSION_ORIGIN } from "../../../src/modules/savings/domain/savings-reading";
import { SECRET_SENTINELS } from "../support/runtime";

test("la lectura de ahorros no existe en un runtime trabado, aun con el token", async ({
  request,
}) => {
  const response = await request.post("/api/ahorros/lectura", {
    data: {},
    headers: {
      origin: SAVINGS_EXTENSION_ORIGIN,
      authorization: `Bearer ${SECRET_SENTINELS.SAVINGS_TOKEN}`,
    },
  });
  expect(response.status()).toBe(404);
  expect(response.headers()["cache-control"]).toContain("no-store");
});
