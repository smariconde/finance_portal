import { describe, expect, it } from "vitest";

import { barrioLabel } from "./listing-format";

describe("barrioLabel", () => {
  it("escribe el catálogo municipal como nombre propio", () => {
    expect(barrioLabel("GENERAL PAZ")).toBe("General Paz");
    expect(barrioLabel("CERRO DE LAS ROSAS")).toBe("Cerro de las Rosas");
    expect(barrioLabel("MANANTIALES II")).toBe("Manantiales II");
    expect(barrioLabel("LOS JACARANDAES")).toBe("Los Jacarandaes");
  });
});
