import { describe, expect, it } from "vitest";

import { subtractDays } from "@/modules/temporal/domain/calendar-date";

import type { IolAccountDay } from "./iol-account";
import {
  buildWealthReturns,
  measureReturns,
  moneyWeighted,
  possibleTransfers,
  priceLevels,
  wealthSeries,
  type HolderDays,
  type WealthReturns,
} from "./wealth-returns";

const START = "2025-01-01";
const on = (index: number) => subtractDays(START, -index);
const day = (
  index: number,
  value: number,
  more: Partial<IolAccountDay> = {},
): IolAccountDay => ({
  date: on(index),
  equityArs: String(value * 1000),
  equityMep: String(value),
  equityCcl: String(value),
  mep: "1000",
  ccl: "1000",
  depositsArs: "0",
  depositsUsd: "0",
  withdrawalsArs: "0",
  withdrawalsUsd: "0",
  pledged: false,
  ...more,
});
const holder = (
  days: readonly IolAccountDay[],
  holderId = "a",
): HolderDays => ({ holderId, days });
const build = (
  holders: readonly HolderDays[],
  more: Partial<Parameters<typeof buildWealthReturns>[0]> = {},
) =>
  buildWealthReturns({
    holders,
    currency: "USD",
    sp500: [],
    inflation: [],
    ...more,
  });
const returnsOf = (...input: Parameters<typeof build>): WealthReturns => {
  const result = build(...input);
  if (!result.ok) throw new Error(result.gap);
  return result.returns;
};
const cents = (value: number) => Math.round(value * 100) / 100;

/** La misma serie que se calculó fuera del código, con `Decimal` de Python. */
function goldenDays(): IolAccountDay[] {
  const flows: Record<number, number> = {
    0: 1000,
    90: 500,
    200: -300,
    310: 250,
  };
  const days: IolAccountDay[] = [];
  let value = 0;
  for (let index = 0; index <= 400; index += 1) {
    const flow = flows[index] ?? 0;
    if (index === 0) value = flow;
    else {
      // En centavos enteros, para que los dos lados den lo mismo.
      const before = Math.round((value + Math.max(flow, 0)) * 100);
      const after = Math.floor((before * (1995 + ((index * 7) % 13))) / 2000);
      value = (after - Math.max(-flow, 0) * 100) / 100;
    }
    days.push(
      day(index, value, {
        depositsUsd: String(Math.max(flow, 0)),
        withdrawalsUsd: String(Math.max(-flow, 0)),
      }),
    );
  }
  return days;
}

describe("los números calculados fuera del código", () => {
  const returns = returnsOf([holder(goldenDays())], {
    sp500: Array.from({ length: 401 }, (_, index) => ({
      on: on(index),
      value: String((1000 + index) / 10),
    })),
  });
  it("cuánto se puso y cuánto se ganó", () => {
    expect(returns).toMatchObject({
      contributed: "1450.00",
      value: "1730.03",
      gain: "280.03",
      days: 400,
    });
  });
  it("los dos rendimientos, del período y por año", () => {
    if (!returns.twr.ok || !returns.xirr.ok) throw new Error("sin tasa");
    expect(returns.twr.period).toBeCloseTo(0.21875227769593591, 10);
    expect(returns.twr.annual).toBeCloseTo(0.19783731838836505, 10);
    expect(returns.xirr.period).toBeCloseTo(0.21738288805272654, 10);
    expect(returns.xirr.annual).toBeCloseTo(0.1966091337303717, 10);
  });
  it("los mismos aportes en el S&P 500 y en dólares quietos", () => {
    expect(returns.references).toMatchObject([
      { key: "cash_usd", result: { value: "1450.00", difference: "280.03" } },
      { key: "sp500", result: { value: "1959.38", difference: "-229.35" } },
    ]);
  });
});

describe("casos raros", () => {
  it("sin historia, con un solo día, con un día que falta o sin plata, lo dice", () => {
    const gap = (holders: HolderDays[]) => {
      const result = build(holders);
      return result.ok ? null : result.gap;
    };
    expect(gap([])).toBe("no_history");
    expect(gap([holder([day(0, 1)]), holder([], "b")])).toBe("no_history");
    expect(gap([holder([day(0, 1)])])).toBe("too_short");
    expect(gap([holder([day(0, 1), day(2, 1)])])).toBe("missing_day");
    expect(gap([holder([day(0, 0), day(1, 0)])])).toBe("no_money");
    expect(
      gap([holder([day(0, 1), day(1, 2, { mep: "0", depositsArs: "1000" })])]),
    ).toBe("mep_missing");
  });

  it("el primer ingreso no es ganancia y su primer día sí cuenta", () => {
    const returns = returnsOf([
      holder([
        day(0, 0),
        day(1, 0),
        day(2, 99, { depositsUsd: "100" }),
        day(3, 99),
      ]),
    ]);
    expect(returns).toMatchObject({
      from: on(2),
      opening: "0.00",
      contributed: "100.00",
      gain: "-1.00",
    });
    expect(returns.twr).toMatchObject({ ok: true, annual: null });
    expect(returns.twr.ok && returns.twr.period).toBeCloseTo(-0.01, 12);
  });

  it("lo que ya había al empezar no se cuenta como ganado", () => {
    expect(returnsOf([holder([day(0, 500), day(1, 510)])])).toMatchObject({
      opening: "500.00",
      deposits: "0.00",
      gain: "10.00",
    });
  });

  it("un valor que aparece sin ingreso no es un rendimiento infinito", () => {
    const returns = returnsOf([
      holder([
        day(0, 100),
        day(1, 0, { withdrawalsUsd: "100" }),
        day(2, 0),
        day(3, 50),
      ]),
    ]);
    expect(returns.twr).toEqual({ ok: false, gap: "value_without_deposit" });
  });

  it("retirar todo y volver a poner no rompe la cadena", () => {
    const { twr } = returnsOf([
      holder([
        day(0, 100),
        day(1, 0, { withdrawalsUsd: "110" }),
        day(2, 0),
        day(3, 220, { depositsUsd: "200" }),
      ]),
    ]);
    expect(twr.ok && twr.period).toBeCloseTo(0.21, 12);
  });

  it("no anualiza antes de un año", () => {
    const run = (days: number) =>
      returnsOf([
        holder(
          Array.from({ length: days + 1 }, (_, index) =>
            day(index, index === days ? 110 : 100),
          ),
        ),
      ]);
    expect(run(364).twr).toMatchObject({ annual: null });
    expect(run(364).xirr).toMatchObject({ annual: null });
    const year = run(365);
    expect(year.twr.ok && year.twr.annual).toBeCloseTo(0.1, 10);
    expect(year.xirr.ok && year.xirr.annual).toBeCloseTo(0.1, 10);
  });

  it("sin raíz o con más de una no elige una tasa", () => {
    expect(moneyWeighted([{ day: 0, amount: 100 }], 0, 10)).toEqual({
      ok: false,
      gap: "no_root",
    });
    expect(moneyWeighted([], 0, 10)).toEqual({ ok: false, gap: "no_root" });
    // 100·x² − 250·x + 154 = 0 tiene dos raíces: x = 1,1 y x = 1,4.
    expect(
      moneyWeighted(
        [
          { day: 0, amount: 100 },
          { day: 5, amount: -250 },
        ],
        -154,
        10,
      ),
    ).toEqual({ ok: false, gap: "multiple_roots" });
  });

  it("en pesos usa el valor en pesos y pasa los dólares al MEP del día", () => {
    const returns = returnsOf(
      [
        holder([
          day(0, 100),
          day(1, 160, { mep: "1200", equityArs: "192000", depositsUsd: "50" }),
        ]),
      ],
      { currency: "ARS" },
    );
    expect(returns).toMatchObject({
      deposits: "60000.00",
      value: "192000.00",
      gain: "32000.00",
    });
    // US$ 100 + US$ 50 quietos, al dólar de hoy.
    expect(returns.references[0]).toMatchObject({
      result: { value: "180000.00" },
    });
  });
});

describe("un traspaso entre las dos cuentas", () => {
  const sent = [
    day(0, 1000),
    day(1, 700, { withdrawalsUsd: "310" }),
    day(2, 710),
  ];
  const received = [
    day(0, 500),
    day(1, 812, { depositsUsd: "310" }),
    day(2, 805),
  ];
  const still = (days: readonly IolAccountDay[], delta: number) =>
    days.map((row, index) => ({
      ...row,
      equityMep: String(Number(row.equityMep) + (index === 0 ? 0 : delta)),
      depositsUsd: "0",
      withdrawalsUsd: "0",
    }));

  it("el mismo día no cambia ningún resultado", () => {
    expect(returnsOf([holder(sent), holder(received, "b")])).toEqual(
      returnsOf([holder(still(sent, 310)), holder(still(received, -310), "b")]),
    );
  });
  it("no cambia nada para montos y valores al azar", () => {
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let round = 0; round < 60; round += 1) {
      const [a, b] = [[] as IolAccountDay[], [] as IolAccountDay[]];
      const [c, d] = [[] as IolAccountDay[], [] as IolAccountDay[]];
      let moved = 0;
      for (let index = 0; index < 12; index += 1) {
        const amount =
          index > 0 && random() < 0.4 ? Math.floor(random() * 90) : 0;
        const [x, y] = [1000 + random() * 50, 5000 + random() * 50].map(cents);
        moved += amount;
        c.push(day(index, x!));
        d.push(day(index, y!));
        a.push(day(index, cents(x! + moved), { depositsUsd: String(amount) }));
        b.push(
          day(index, cents(y! - moved), { withdrawalsUsd: String(amount) }),
        );
      }
      expect(returnsOf([holder(a), holder(b, "b")])).toEqual(
        returnsOf([holder(c), holder(d, "b")]),
      );
    }
  });
  it("si llega otro día se avisa, y un monto distinto no", () => {
    const late = [
      day(0, 500),
      day(1, 500),
      day(2, 810, { depositsUsd: "310" }),
    ];
    expect(possibleTransfers([holder(sent), holder(late, "b")])).toEqual([
      { from: "a", to: "b", leftOn: on(1), arrivedOn: on(2) },
    ]);
    expect(
      possibleTransfers([
        holder(sent),
        holder([day(2, 1, { depositsUsd: "311" })], "b"),
      ]),
    ).toEqual([]);
  });
});

describe("las referencias", () => {
  const days = Array.from({ length: 70 }, (_, index) => day(index, 100));

  it("la inflación llega hasta el último mes publicado", () => {
    const { references } = returnsOf([holder(days)], {
      currency: "ARS",
      inflation: [
        { on: "2025-01-31", value: "2" },
        { on: "2025-02-28", value: "10" },
      ],
    });
    expect(references.at(-1)).toEqual({
      key: "inflation",
      result: {
        ok: true,
        on: "2025-02-28",
        value: "110000.00",
        portfolio: "100000.00",
        difference: "-10000.00",
      },
    });
  });
  it("el S&P 500 llega hasta su último cierre guardado", () => {
    const levels = Array.from({ length: 31 }, (_, index) => ({
      on: on(index),
      value: String(100 + index),
    }));
    const { references } = returnsOf([holder(days)], { sp500: levels });
    // Un cierre vale hasta una semana después.
    expect(references[1]!.result).toMatchObject({
      on: on(37),
      value: "130.00",
    });
  });
  it("un mes que falta no se salta", () => {
    expect([
      ...priceLevels([
        { on: "2025-01-31", value: "2" },
        { on: "2025-03-31", value: "3" },
      ]).keys(),
    ]).toEqual(["2025-03"]);
  });
  it("sin nivel o sin plata para el retiro, lo dice", () => {
    const old = [{ on: subtractDays(START, 8), value: "100" }];
    expect(returnsOf([holder(days)], { sp500: old }).references[1]).toEqual({
      key: "sp500",
      result: { ok: false, gap: "no_level" },
    });
    const lucky = [
      day(0, 100),
      day(1, 200),
      day(2, 50, { withdrawalsUsd: "150" }),
    ];
    expect(returnsOf([holder(lucky)]).references[0]).toEqual({
      key: "cash_usd",
      result: { ok: false, gap: "overdrawn" },
    });
  });
});

describe("measureReturns", () => {
  const sp500 = Array.from({ length: 401 }, (_, index) => ({
    on: on(index),
    value: String(100 + index),
  }));
  const input = {
    holders: [holder(goldenDays())],
    currency: "USD",
    sp500,
    inflation: [],
  } as const;
  const built = wealthSeries(input);
  if (!built.ok) throw new Error(built.gap);
  const { series } = built;
  const window = (base: number, to: number) => {
    const result = measureReturns(series, { base: on(base), to: on(to) });
    if (!result.ok) throw new Error(result.gap);
    return result.returns;
  };

  it("sin ventana da exactamente lo mismo que toda la historia", () => {
    expect(measureReturns(series)).toEqual(buildWealthReturns(input));
  });

  it("dos ventanas seguidas encadenan el rendimiento y suman la ganancia", () => {
    const [first, second, both] = [
      window(20, 150),
      window(150, 400),
      window(20, 400),
    ];
    const growth = ({ twr }: WealthReturns) =>
      twr.ok ? 1 + twr.period : Number.NaN;
    expect(growth(first) * growth(second)).toBeCloseTo(growth(both), 12);
    expect(cents(Number(first.gain) + Number(second.gain))).toBe(
      Number(both.gain),
    );
    expect(second.opening).toBe(first.value);
  });

  it("lo que había es el punto de partida, y el aporte de ese día ya está adentro", () => {
    // El día 90 entran 500: están en el cierre que se toma como base.
    const after = window(90, 120);
    expect(after.deposits).toBe("0.00");
    expect(Number(after.opening)).toBeGreaterThan(1400);
    const { opening, deposits, withdrawals, gain, value } = window(89, 250);
    expect(deposits).toBe("500.00");
    expect(withdrawals).toBe("300.00");
    expect(
      cents(
        Number(opening) + Number(deposits) - Number(withdrawals) + Number(gain),
      ),
    ).toBe(Number(value));
  });

  it("las alternativas parten de lo mismo, el mismo día", () => {
    const returns = window(100, 150);
    const reference = returns.references.find(({ key }) => key === "sp500");
    expect(reference?.result).toMatchObject({ ok: true, on: on(150) });
    if (reference?.result.ok)
      expect(Number(reference.result.value)).toBeCloseTo(
        (Number(returns.opening) * 250) / 200,
        1,
      );
  });

  it("un solo día, o sin plata, no se mide", () => {
    expect(measureReturns(series, { base: on(5), to: on(5) })).toEqual({
      ok: false,
      gap: "too_short",
    });
    expect(
      measureReturns(
        {
          ...series,
          days: series.days.map((row) => ({ ...row, value: "0", net: "0" })),
        },
        { base: on(5), to: on(9) },
      ),
    ).toEqual({ ok: false, gap: "no_money" });
  });
});
