import { expect, test } from "@playwright/test";

import { CAPTURE_EXTENSION_ORIGIN } from "../../../src/modules/real-estate/domain/capture-request";
import { SECRET_SENTINELS } from "../support/runtime";

test("los pedidos del barrido no existen en un runtime trabado, aun con el token", async ({
  request,
}) => {
  const response = await request.get("/api/inmuebles/barrido?source=remax-ar", {
    headers: {
      origin: CAPTURE_EXTENSION_ORIGIN,
      authorization: `Bearer ${SECRET_SENTINELS.CAPTURE_TOKEN}`,
    },
  });

  expect(response.status()).toBe(404);
  expect(response.headers()["cache-control"]).toContain("no-store");
});
