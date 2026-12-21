import { existsSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { portalOfKey, shownPortals } from "./listing-portals";

describe("portales de una casa (F15-14)", () => {
  it("lee el portal de la clave, aunque el código tenga puntos", () => {
    expect(portalOfKey("remax-ar.213e427f")).toBe("remax-ar");
    expect(portalOfKey("lavoz-clasificados.12.3")).toBe("lavoz-clasificados");
    expect(portalOfKey("otro.1")).toBeNull();
    expect(portalOfKey("sin-punto")).toBeNull();
  });

  it("sin lista guardada muestra el portal de la clave", () => {
    expect(shownPortals("remax-ar.1", undefined)).toEqual(["remax-ar"]);
    expect(shownPortals("otro.1", undefined)).toEqual([]);
    expect(
      shownPortals("remax-ar.1", ["remax-ar", "lavoz-clasificados"]),
    ).toEqual(["remax-ar", "lavoz-clasificados"]);
  });

  it.each(["remax-ar", "lavoz-clasificados"])(
    "el portal que se barre, %s, tiene su ícono en el repo",
    (portal) => {
      expect(existsSync(`public/portals/${portal}.png`)).toBe(true);
    },
  );
});
