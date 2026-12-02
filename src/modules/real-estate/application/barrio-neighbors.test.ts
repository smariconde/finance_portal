import { describe, expect, it } from "vitest";

import { displayBarrioName } from "./barrio-neighbors";

describe("displayBarrioName", () => {
  it("capitaliza cada palabra y deja los números romanos en mayúsculas", () => {
    expect(displayBarrioName("GENERAL PAZ")).toBe("General Paz");
    expect(displayBarrioName("MANANTIALES II")).toBe("Manantiales II");
    expect(displayBarrioName("VILLA CABRERA")).toBe("Villa Cabrera");
    expect(displayBarrioName("ALTO ALBERDI (ANEXO)")).toBe(
      "Alto Alberdi (Anexo)",
    );
    expect(displayBarrioName("ARGÜELLO")).toBe("Argüello");
  });
});
