import { subtractDays } from "@/modules/temporal/domain/calendar-date";

import type { SavingsMovement } from "../domain/savings-history";
import { checkUnits, savingsOperations } from "../domain/savings-operations";
import type { SavingsPortfolioReading } from "../domain/savings-reading";
import {
  buildSavingsReturns,
  type SavingsDay,
} from "../domain/savings-returns";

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

/** Una compra inventada, liquidada el mismo día. */
export function syntheticMovement(
  overrides: Partial<SavingsMovement> = {},
): SavingsMovement {
  const tradedOn = overrides.tradedOn ?? "2026-12-15";
  return {
    tradedOn,
    settledOn: tradedOn,
    text: "Boleto / 1001 / COMPRA / 1 / SYNA / $",
    ticker: "SYNA",
    instrumentType: "Cedears",
    quantity: "1",
    price: "160000",
    currency: "ARS",
    amount: "-160000",
    ...overrides,
  };
}

const slashed = (on: string) => on.split("-").reverse().join("/");

/**
 * La respuesta de `evoluciondecartera` con la forma medida en `F17-03`, inventada. Lo
 * ganado sólo viene desde `gainsFrom`, como cuando el rango no llega a la apertura.
 */
export function syntheticBalanzEvolution(
  days: readonly {
    readonly on: string;
    readonly value: number;
    readonly gain: number;
  }[],
  gainsFrom = "",
): string {
  return JSON.stringify({
    resumen: [],
    rendimiento: days
      .filter(({ on }) => on >= gainsFrom)
      .map(({ on, gain }) => ({
        Fecha: slashed(on),
        Rendimiento: 1.5,
        RendimientoAbs: gain,
      })),
    tenencia: days.map(({ on, value }) => ({
      Fecha: slashed(on),
      Tenencia: value,
      Dolares: 0,
      Pesos: 0,
      Acciones: value,
    })),
    eventos: [],
  });
}

/** La respuesta de `movimientos`: una compra en dólares, sus gastos y un aporte. */
export function syntheticBalanzMovements(on = "2026-12-15"): string {
  const row = (fields: Json) => ({
    Concertacion: on,
    Liquidacion: on,
    tipo: "Boleto",
    descripcionCorta: "Compraste SYNA",
    moneda: "Pesos",
    Simbolo: "$",
    reporte: "",
    codigo: "1",
    idIcono: 1,
    plazo: "24hs",
    ...fields,
  });
  const trade = {
    descripcion: "Boleto / 1001 / COMPRA / 1 / SYNA / usd",
    ticker: "SYNA",
    TipoInstrumento: "Cedears",
    cantidad: 10,
  };
  return JSON.stringify({
    movimiento: [
      row({ ...trade, precio: 150.25, idMoneda: 2, importe: -1502.5 }),
      row({ ...trade, precio: -1, idMoneda: 1, importe: -950.75 }),
      row({
        descripcion: "Recibo de Cobro / 2002",
        ticker: "",
        TipoInstrumento: "",
        cantidad: 0,
        precio: -1,
        idMoneda: 1,
        importe: 2000000,
      }),
    ],
  });
}

/**
 * Trece meses de historia inventada hasta la víspera de la lectura: un aporte al abrir,
 * otro a los seis meses, dos compras, un dividendo y un bono que paga renta. Explica
 * exactamente las tenencias de `syntheticSavingsReading`.
 */
export function syntheticSavingsHistory(
  reading: SavingsPortfolioReading = syntheticSavingsReading(),
) {
  const back = (days: number) => subtractDays(reading.on, days);
  const [opened, second] = [back(400), back(200)];
  const days: SavingsDay[] = [];
  let value = 0;
  for (let left = 400; left > 0; left -= 1) {
    const on = back(left);
    const weekday = new Date(`${on}T00:00:00Z`).getUTCDay();
    if (weekday % 6 === 0 && on !== opened && on !== second) continue;
    const net = on === opened ? 3000 : on === second ? 700 : 0;
    value = Math.round((value + net) * 100.05) / 100;
    days.push({ on, valueUsd: String(value), netUsd: String(net) });
  }
  const costs = { price: "-1", currency: "ARS" } as const;
  const deposit = {
    ticker: null,
    instrumentType: null,
    quantity: "0",
    ...costs,
  };
  const bond = {
    ticker: "SYN30",
    instrumentType: "Bonos",
    text: "Boleto / 1003 / COMPRA / 1 / SYN30 / usd",
    quantity: "1500",
  };
  const dividend = { text: "Dividendo en efectivo / SYNA", quantity: "0" };
  const movements: SavingsMovement[] = [
    syntheticMovement({
      ...deposit,
      tradedOn: opened,
      text: "Recibo de Cobro / 2001",
      amount: "3000000",
    }),
    syntheticMovement({ tradedOn: back(398), quantity: "10" }),
    syntheticMovement({
      ...deposit,
      tradedOn: second,
      text: "Recibo de Cobro / 2002",
      amount: "700000",
    }),
    syntheticMovement({
      ...bond,
      tradedOn: back(198),
      price: "0.8",
      currency: "USD",
      amount: "-1200",
    }),
    syntheticMovement({
      ...bond,
      ...costs,
      tradedOn: back(198),
      amount: "-900.5",
    }),
    syntheticMovement({
      ...dividend,
      tradedOn: back(40),
      price: "-1",
      currency: "USD_7000",
      amount: "12.5",
    }),
    syntheticMovement({
      ...dividend,
      ...costs,
      tradedOn: back(40),
      amount: "-310.25",
    }),
    syntheticMovement({
      tradedOn: back(20),
      ticker: "SYN30",
      instrumentType: "Bonos",
      text: "Renta / SYN30",
      quantity: "0",
      price: "-1",
      currency: "USD",
      amount: "30",
    }),
  ];
  const coverage = {
    from: back(407),
    to: reading.on,
    readAt: reading.capturedAt,
  };
  const operations = savingsOperations(movements);
  return {
    days,
    movements,
    returns: buildSavingsReturns({ days, sp500: [] }),
    operations,
    coverage,
    complete: true,
    units: checkUnits({ operations, coverage, openedOn: opened, reading }),
  };
}
