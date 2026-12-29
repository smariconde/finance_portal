import { describe, expect, it } from "vitest";

import {
  ACCOUNT,
  PERSONAL,
  accountTokensOf,
  maskedPath,
  readModeOf,
  shapeOf,
  withoutPersonal,
} from "./reduce";

const at = (path: string) => new URL(path, "https://clientes.balanz.com");

describe("balanz-measure-1.0.0", () => {
  it("el ingreso, la sesión y la persona no se leen", () => {
    for (const path of [
      "/api/v1/auth/init?avoidAuthRedirect=true",
      "/api/v1/auth/login",
      "/api/v1/logout",
      "/api/v1/avatar/avt_1.jpg",
      "/api/v1/persona/1",
      "/api/v1/cuentasbancarias/1",
      // Aunque la ruta también nombre algo de cartera.
      "/api/v1/usuario/cartera",
    ])
      expect(readModeOf(at(path)), path).toBe("ignored");
    expect(
      readModeOf(new URL("https://otro.example/api/v1/estadodecuenta/1")),
    ).toBe("ignored");
    expect(
      readModeOf(new URL("https://nobalanz.com/api/v1/estadodecuenta/1")),
    ).toBe("ignored");
  });

  it("la cartera guarda valores y lo demás sólo su forma", () => {
    expect(readModeOf(at("/api/v1/estadodecuenta/900001?ta=1"))).toBe("values");
    expect(readModeOf(at("/api/v1/bonos/flujoproyectado/900001"))).toBe(
      "values",
    );
    expect(readModeOf(at("/api/v1/cotizaciones/acciones"))).toBe("shape");
  });

  it("la ruta queda sin la cuenta ni valores largos", () => {
    const url = at(
      "/api/v1/estadodecuenta/900001?Fecha=20251229&ta=1&ref=ABC-900001",
    );
    expect(maskedPath(url)).toBe(
      "/api/v1/estadodecuenta/#?Fecha=20251229&ta=1&ref=#",
    );
    expect(accountTokensOf(url)).toEqual(["900001"]);
  });

  it("los valores quedan sin campos personales, mails, CUIT ni cuenta", () => {
    const reduced = withoutPersonal(
      {
        Nombre: "Persona Inventada",
        idCuenta: 900001,
        email: null,
        tenencia: [
          {
            Ticker: "AL35",
            Cantidad: 10,
            Precio: 1145.6,
            Descripcion: "BONO, cuenta 900001, a@b.com, 20-00000000-1",
          },
        ],
        ref: 900001,
        "900001": { Total: 0 },
      },
      ["900001"],
    );
    expect(reduced).toEqual({
      Nombre: PERSONAL,
      idCuenta: PERSONAL,
      email: null,
      tenencia: [
        {
          Ticker: "AL35",
          Cantidad: 10,
          Precio: 1145.6,
          Descripcion: `BONO, cuenta ${ACCOUNT}, ${PERSONAL}, ${PERSONAL}`,
        },
      ],
      ref: ACCOUNT,
      [ACCOUNT]: { Total: 0 },
    });
  });

  it("la forma no lleva ningún valor", () => {
    expect(
      shapeOf({
        saldo: 1234.5,
        fecha: "29/12/2025",
        tasa: "7,45%",
        texto: "algo privado",
        vacio: null,
        filas: [{ monto: 99 }, { monto: 100 }],
        "900001": true,
      }),
    ).toEqual({
      saldo: "número",
      fecha: "texto: fecha",
      tasa: "texto: número",
      texto: "texto",
      vacio: "null",
      filas: { filas: 2, fila: { monto: "número" } },
      "#": "boolean",
    });
  });
});
