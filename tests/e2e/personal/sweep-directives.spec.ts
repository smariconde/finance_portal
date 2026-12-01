import { expect, test } from "@playwright/test";

import { CAPTURE_EXTENSION_ORIGIN } from "../../../src/modules/real-estate/domain/capture-request";
import { SECRET_SENTINELS, SENTINEL_VALUES } from "../support/runtime";

/**
 * Los pedidos del barrido (`F13-16`) tienen las puertas de la captura: GET,
 * el origen de la extensión y su token. Con todo correcto, la cuota vive en
 * una base que este gate no tiene: `503` sin detalles.
 */
test("los pedidos del barrido exigen GET, el origen de la extensión y su token, y no filtran la base", async ({
  request,
}) => {
  const path = "/api/inmuebles/barrido?source=remax-ar";
  const auth = { authorization: `Bearer ${SECRET_SENTINELS.CAPTURE_TOKEN}` };

  const post = await request.post(path, {
    headers: { origin: CAPTURE_EXTENSION_ORIGIN, ...auth },
  });
  expect(post.status()).toBe(405);
  expect(post.headers()["allow"]).toBe("GET");

  const page = await request.get(path, {
    headers: { origin: "https://evil.example", ...auth },
  });
  expect(page.status()).toBe(403);

  const anonymous = await request.get(path, {
    headers: { origin: CAPTURE_EXTENSION_ORIGIN },
  });
  expect(anonymous.status()).toBe(401);

  const extension = await request.get(path, {
    headers: { origin: CAPTURE_EXTENSION_ORIGIN, ...auth },
  });
  expect(extension.status()).toBe(503);
  expect(extension.headers()["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/u);

  for (const response of [post, page, anonymous, extension]) {
    const body = await response.text();
    const headers = JSON.stringify(response.headers());
    for (const sentinel of SENTINEL_VALUES) {
      expect(body).not.toContain(sentinel);
      expect(headers).not.toContain(sentinel);
    }
  }
});
