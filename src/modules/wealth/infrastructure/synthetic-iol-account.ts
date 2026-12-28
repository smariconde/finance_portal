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

/** Respuestas de la API con la forma medida en `F16-01`, escritas a mano. */
export const syntheticIolBodies = {
  encode,
  panel: (rows: readonly ReturnType<typeof syntheticPanelRow>[]) =>
    encode(JSON.stringify(rows)),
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
            payment_number: 1,
            payment_date: "2030-01-15",
            amortization_percent: 100,
            coupon_rate_percent: 8,
          },
        ],
        ...extra,
      }),
    ),
};

/** Una fila del panel, con la forma medida en `F16-01`. */
export const syntheticPanelRow = (
  symbol: string,
  {
    currency = "ARS",
    last = 100,
    volume = 1000,
    bid = 99.5,
    ask = 100,
  }: {
    readonly currency?: string;
    readonly last?: number;
    readonly volume?: number;
    readonly bid?: number;
    readonly ask?: number;
  } = {},
) => ({
  instrument: { symbol, name: `Emisión ${symbol}`, market: "BCBA", currency },
  quotes: { last, volume },
  book: { bid: { price: bid, size: 10 }, ask: { price: ask, size: 10 } },
});

const tool = (content: string) =>
  new TextEncoder().encode(
    `{"jsonrpc":"2.0","id":1,"result":{"content":[],"structuredContent":${content},"isError":false}}`,
  );

/** Las mismas cuentas inventadas, con la forma del MCP medida en `F16-01`. */
export const syntheticMcpBodies = {
  tool,
  mode: (mode = "read_only") =>
    tool(`{"mode":"${mode}","saved_mode":"${mode}"}`),
  /** Las dos respuestas de `validate_order` medidas en `F16-13`. */
  orderLink: (link: string, expiresAt: string) =>
    tool(
      `{"result":{"status":"requires_confirmation","confirmation_url":"${link}","expires_at":"${expiresAt}","expires_in":"3 minutes","warnings":[]}}`,
    ),
  orderRejected: (code: string, message: string) =>
    tool(
      `{"result":{"status":"rejected","messages":[{"code":"${code}","message":"${message}"}]}}`,
    ),
  position: (
    symbol = "SPY",
    type = "CEDEARS",
    gain: string | null = "100.95",
  ) =>
    `{"quantity":10,"lot_price":100.10,"asset":{"symbol":"${symbol}","description":"Instrumento ${symbol}","market":"BCBA","type":"${type}","currency":"ars","units_per_lot":1},"average_entry_lot_price":90.005,"valuation":1001.00,"valuation_status":"ok","gain_amount":${gain},"parent_asset":null,"due_date":null}`,
  portfolio: (rows: readonly string[], total: string) =>
    tool(
      `{"country":"un texto","currency":"ARS","exchange_rate":null,"portfolio_valuation":${total},"total_valuation":${total},"balances":{"arg_ars":${BALANCE},"arg_usd":${BALANCE},"eeuu_usd":${BALANCE}},"positions":[${rows.join(",")}]}`,
    ),
  day: (date: string, { ars = "1000.10", client = 900001 } = {}) =>
    `{"client_id":${client},"date":"${date}","valuation_ars":${ars},"valuation_mep":0.67,"valuation_ccl":0.66,"exchange_rate_mep":1500.25,"exchange_rate_ccl":1520,"daily_deposit_ars":0,"daily_deposit_usd":0,"daily_withdrawal_ars":0,"daily_withdrawal_usd":0,"has_caution_tomadora":false}`,
  history: (days: readonly string[]) =>
    tool(`{"snapshots":[${days.join(",")}],"missing_dates":[],"status":"ok"}`),
  movement: (id: string, on: string, amount = "-1000.55") =>
    `{"movement_account_id":${id},"ticket_id":"T${id}","account_type":"ars","movement_type_name":"compra","trade_date":"${on}","settlement_date":"${on}","asset_quantity":10,"currency_short":"AR$","asset_price":100,"amount":${amount},"status":"liquidado"}`,
  operation: (id: string, on: string) =>
    `{"symbol":"spy","quantity":10,"amount":1000,"price":100,"currency":"ARS","market":"BCBA","term":"t1","transaction_id":${id},"order_date":"${on}","type":"compra","status":"terminada","description":"Compra","asset_type":"CEDEARS"}`,
  repo: (days: number, dueOn: string, rate: string | null = "22.5") =>
    tool(
      `{"days":${days},"due_date":"${dueOn}T00:00:00","rate":${rate},"min_amount":100000}`,
    ),
  activities: (movements: readonly string[], operations: readonly string[]) =>
    tool(
      `{"movements":[${movements.join(",")}],"operations":[${operations.join(",")}]}`,
    ),
};
