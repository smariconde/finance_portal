import type { SavingsPortfolioReading } from "../domain/savings-reading";

/** Una cartera inventada: ni los instrumentos ni los montos salen de una cuenta. */
export function syntheticSavingsReading(
  overrides: Partial<SavingsPortfolioReading> = {},
): SavingsPortfolioReading {
  return {
    capturedAt: "2026-12-29T20:00:00.000Z",
    on: "2026-12-29",
    totalArs: "4310001",
    previousTotalArs: "4300000",
    movementsArs: "0",
    mep: "1000",
    positions: [
      {
        type: "Cedears",
        ticker: "SYNA",
        name: "Sintética Uno",
        currency: "Pesos",
        quantity: "10",
        price: "200000",
        valueArs: "2000000",
        costArs: "1600000",
        unrealizedArs: "400000",
      },
      {
        type: "Bonos",
        ticker: "SYN30",
        name: "Bono Sintético 2030",
        currency: "Dólares",
        quantity: "1500",
        price: "800",
        valueArs: "1200000",
        costArs: "1250000",
        unrealizedArs: "-50000",
      },
    ],
    cash: [
      { currency: "ARS", amount: "10000.5", rateArs: "1" },
      { currency: "USD", amount: "1000", rateArs: "1000" },
      { currency: "USD_CABLE", amount: "100", rateArs: "1000" },
    ],
    ...overrides,
  };
}

type Json = Record<string, unknown>;

/** La respuesta de `estadodecuenta` con la forma medida en `F17-01`, inventada. */
export function syntheticBalanzPortfolio(overrides: Json = {}): string {
  const position = (row: Json) => ({
    idTipoInstrumento: 12,
    idMoneda: 1,
    Grilla: 1,
    Moneda: "Pesos",
    Disponible: 10,
    Garantias: 0,
    PPP: 160000,
    PorcTenencia: 46.4,
    PorcRendimiento: 25,
    TNA: "",
    Variacion: "1,00%",
    PrecioAnterior: 198000.5,
    FechaUltimoOperado: "16:59",
    DiasPromedioTenencia: 90,
    panel: 7,
    ...row,
  });
  const cash = (
    idMoneda: number,
    Moneda: string,
    DInm: number,
    rate: number,
  ) => ({
    idMoneda,
    Moneda,
    Simbolo: "$",
    DInm,
    D24: DInm,
    DFut: DInm,
    Cotizacion: rate,
  });
  return JSON.stringify({
    tenenciaAgrupada: [],
    tenencia: [
      position({
        Tipo: "Cedears",
        Ticker: "SYNA",
        Descripcion: "Sintética Uno",
        Cantidad: 10,
        Precio: 200000,
        ValorInicial: 1600000,
        ValorActual: 2000000,
        ValorActualPesos: 2000000,
        NoRealizado: 400000,
      }),
      position({
        Tipo: "Bonos",
        Ticker: "SYN30",
        Descripcion: "Bono Sintético 2030",
        Moneda: "Dólares",
        Cantidad: 1500,
        Precio: 800,
        ValorInicial: 1250000,
        ValorActual: 1200000,
        ValorActualPesos: 1200000,
        NoRealizado: -50000,
      }),
    ],
    liquidez: [
      cash(1, "Pesos", 10000.5, 1),
      cash(2, "Dólares", 1000, 1000),
      cash(4, "US Dollar (Cable)", 100, 1000),
    ],
    tenenciaActual: [
      {
        TotalPesos: 4310001,
        Total: 4310001,
        TotalAnterior: 4300000,
        Movimientos: 0,
        SimboloMoneda: "$",
        CotizacionMEP: 1000,
        CotizacionCCL: 1000,
      },
    ],
    ordenes: [],
    ...overrides,
  });
}
