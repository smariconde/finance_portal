import type {
  IolBalances,
  IolPosition,
} from "@/modules/wealth/domain/iol-account";
import type { AccountSnapshot } from "@/modules/wealth/domain/wealth-portfolio";

/** Cuentas y respuestas de IOL inventadas; nada sale de una cuenta real. */
const terms = (t0 = "0", t1 = "0") => ({ t0, t1, t2: "0", t3: "0" });
const balance = (t0: string, t1?: string) => ({
  totals: terms(t0, t1),
  available: terms(t0, t1),
  committed: terms(),
});
export const syntheticBalances = (ars: string, usd: string): IolBalances => ({
  ars: balance(ars),
  usd: balance(usd),
});

export function syntheticPosition(
  overrides: Partial<IolPosition> & { readonly symbol: string },
): IolPosition {
  return {
    name: `Instrumento ${overrides.symbol}`,
    type: "cedear",
    assetClass: "cedear",
    currency: "ARS",
    lotSize: "1",
    quantity: "1",
    price: "1000",
    totalCost: "900",
    unrealizedPl: "100",
    parentSymbol: null,
    maturityDate: null,
    ...overrides,
  };
}

export function syntheticSnapshot(
  overrides: Partial<AccountSnapshot> = {},
): AccountSnapshot {
  return {
    on: "2026-12-23",
    capturedAt: "2026-12-23T15:00:00.000Z",
    balances: syntheticBalances("0", "0"),
    positions: [],
    reportedPositionsArs: "0",
    performance: null,
    ...overrides,
  };
}

const encode = (data: string) =>
  new TextEncoder().encode(`{"meta":{},"data":${data},"error":null}`);

const TERMS = `{"t0":100.10,"t1":0,"t2":0,"t3":0}`;
const BALANCE = `{"totals":${TERMS},"available":${TERMS},"committed":${TERMS}}`;
const FLOW = `{"deposits":{"ars":0,"usd":0},"withdrawals":{"ars":0,"usd":0}}`;

/** Respuestas con la forma medida en `F16-01`, escritas a mano. */
export const syntheticIolBodies = {
  encode,
  balances: () => encode(`{"ars":${BALANCE},"usd":${BALANCE}}`),
  position: (
    symbol = "SPY",
    type = "cedear",
    extra = "",
  ) => `{"instrument":{"symbol":"${symbol}","name":"Instrumento ${symbol}","type":"${type}","asset_class":"${type}","currency":"ARS","lot_size":1},
    "quantity":10,"cost_basis":{"total_cost":900.05},"market_value":{"current_price":100.10},
    "profit_loss":{"unrealized_pl":100.95}${extra}}`,
  positions: (rows: readonly string[], total: string) =>
    encode(
      `{"total_market_value":${total},"currency":"ars","positions":[${rows.join(",")}],"positions_count":${rows.length}}`,
    ),
  performance: () =>
    encode(
      `{"status":"complete","currency":"ars","base_value":1000,"profit_loss":1.50,"cash_flow":${FLOW}}`,
    ),
  day: (date: string, mep = "1500.25") =>
    `{"date":"${date}","equity":{"ars":1000.10,"usd_mep":0.67,"usd_ccl":0.66},"exchange_rate":{"mep":${mep},"ccl":1520},"cash_flow":${FLOW},"has_pledged_collateral":false}`,
  history: (days: readonly string[]) =>
    encode(`{"status":"complete","history":[${days.join(",")}]}`),
  activity: (id: string, on: string, net = "-1000.55") =>
    `{"id":"${id}","ticket_id":"T${id}","activity_type":"compra","account_type":"ars","trade_date":"${on}","settlement_date":"${on}T00:00:00","qty":10,"price":100,"currency":"ars","net_amount":${net},"fees":{"commission":0.5,"vat":0.05,"other":0},"status":"liquidado"}`,
  operation: (id: string, on: string) =>
    `{"order_id":"${id}","ticket_id":"T${id}","order_date":"${on}","execution_date":null,"type":"compra","status":"terminada","symbol":"spy","description":"Compra","currency":"ars","executed":{"qty":10,"price":100,"amount":1000}}`,
  list: (rows: readonly string[]) => encode(`[${rows.join(",")}]`),
  sheet: (symbol: string, extra: Record<string, unknown> = {}) =>
    encode(
      JSON.stringify({
        symbol,
        subtype: "on",
        issuer: "Emisor Sintético SA",
        sector: "Petróleo y Gas",
        law: "ny",
        payment_currency: "USD",
        settlement_currency: "USD",
        bond_type: "hard_dolar",
        issue_date: "2025-01-15",
        maturity_date: "2030-01-15",
        rating: null,
        coupon_type: "fixed",
        coupon_frequency: "semi_annual",
        coupon_rate_percent: 0.08,
        day_count_convention: "30/360",
        payment_schedule: [
          {
            payment_date: "2030-01-15",
            amortization_percent: 100,
            coupon_rate_percent: 8,
          },
        ],
        ...extra,
      }),
    ),
};
