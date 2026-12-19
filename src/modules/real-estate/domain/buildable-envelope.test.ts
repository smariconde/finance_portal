import { describe, expect, it } from "vitest";

import { buildableEnvelope, steppedPlates } from "./buildable-envelope";
import { declaredZoningProfileOf } from "./declared-zoning-profiles";

const variantsOf = (zone: string) =>
  declaredZoningProfileOf(`8256-${zone}`)!.variants;

describe("buildable-envelope-1.1.0: el perfil escalonado", () => {
  it("cada planta retirada cuenta lo que le queda sobre 20 m de fondo", () => {
    // D: cuatro plantas sobre la línea y la quinta a 3 m: 4 + 17/20.
    expect(steppedPlates(variantsOf("D")[0]!)).toEqual({
      floors: 5,
      plates: 4.85,
    });
    // C3: cuatro sobre la línea y dos a 6 m: 4 + 2 × 14/20.
    expect(steppedPlates(variantsOf("C3")[0]!)?.plates).toBeCloseTo(5.4, 12);
  });

  it("un retiro desde el eje de calle se cuenta desde la línea restando media calle", () => {
    // E: dos sobre la línea y dos a 12 m del eje, 4 m de la línea: 2 + 2 × 0,8.
    expect(steppedPlates(variantsOf("E")[0]!)?.plates).toBeCloseTo(3.6, 12);
    // A: tres y cinco más a 4 m de la línea.
    expect(steppedPlates(variantsOf("A")[0]!)?.plates).toBeCloseTo(7, 12);
  });

  it("el plano a 45° retira cada piso lo que su techo pasa la altura de la línea", () => {
    // C1 escalonada: techos a 14,7, 17,5, 20,3 y 23,1 m sobre una línea de 12.
    const stepped = steppedPlates(variantsOf("C1")[0]!)!;
    const expected =
      4 + (1 - 2.7 / 20) + (1 - 5.5 / 20) + (1 - 8.3 / 20) + (1 - 11.1 / 20);
    expect(stepped.plates).toBeCloseTo(expected, 12);
    // La otra variante, a elección, es la caja de ocho plantas.
    expect(steppedPlates(variantsOf("C1")[1]!)).toEqual({
      floors: 8,
      plates: 8,
    });
  });

  it("la torre de perímetro libre no se cuenta", () => {
    expect(steppedPlates(variantsOf("B")[1]!)).toBeNull();
  });

  const parameters = (fot: string | null) => ({
    fos: "0.5",
    fot,
    heightMaxM: "15",
    floorsMax: 5,
  });

  it("sin FOT manda la altura escalonada, y lo dice", () => {
    const envelope = buildableEnvelope({
      landAreaM2: "400",
      areaBasis: "parcel",
      parameters: parameters(null),
      profile: variantsOf("D"),
    });
    expect(envelope).toMatchObject({
      status: "computed",
      footprintMaxM2: "200.00",
      floors: 5,
      floorsBasis: "profile",
      heightBasis: "stepped_profile",
      heightBoundM2: "970.00",
      buildableM2: "970.00",
      binding: "height",
    });
  });

  it("con dos variantes vale la que deja más", () => {
    const envelope = buildableEnvelope({
      landAreaM2: "300",
      areaBasis: "parcel",
      parameters: parameters(null),
      profile: variantsOf("C1"),
    });
    // 0,5 × 300 × 8 plantas de la caja, no las 6,62 del escalonado.
    expect(envelope).toMatchObject({ buildableM2: "1200.00", floors: 8 });
  });

  it("el FOT sigue topeando", () => {
    const envelope = buildableEnvelope({
      landAreaM2: "400",
      areaBasis: "parcel",
      parameters: parameters("1.5"),
      profile: variantsOf("D"),
    });
    expect(envelope).toMatchObject({
      buildableM2: "600.00",
      binding: "fot",
      heightBoundM2: "970.00",
    });
  });

  it("sin perfil la envolvente es la de 1.0.0, sin el campo nuevo", () => {
    const envelope = buildableEnvelope({
      landAreaM2: "400",
      areaBasis: "parcel",
      parameters: parameters(null),
    });
    expect(envelope).toMatchObject({
      floorsBasis: "published",
      heightBoundM2: "1000.00",
    });
    expect(envelope).not.toHaveProperty("heightBasis");
  });
});
