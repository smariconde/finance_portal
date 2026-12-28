import { beforeAll, describe, expect, it } from "vitest";

import { DEMO_SOURCE_REGISTRY } from "@/modules/ingestion/infrastructure/demo-source-registry";
import { withheldSources } from "@/modules/owner-mcp/domain/owner-assistant-rights";
import {
  DEAL_PARAMETER_SPECS,
  NO_SETTINGS,
} from "@/modules/real-estate/domain/deal-settings";
import {
  filterOpportunities,
  NO_FILTER,
} from "@/modules/real-estate/domain/opportunity-ranking";
import { computeFcff } from "@/modules/valuation/domain/fcff";

import {
  evalQuestionSchema,
  EVAL_CATEGORIES,
  type EvalQuestion,
} from "../domain/eval-question";
import { syntheticValuationInput } from "../infrastructure/synthetic-companies";
import {
  SYNTHETIC_NOW,
  syntheticPortal,
  type SyntheticPortal,
} from "../infrastructure/synthetic-portal";
import { SYNTHETIC_TRADES } from "../infrastructure/synthetic-journal";
import { syntheticOrders } from "../infrastructure/synthetic-orders";
import { HORIZONTAL_PROPERTY_HOUSE } from "../infrastructure/synthetic-properties";
import { syntheticWealth } from "../infrastructure/synthetic-wealth";
import { DECLARED_QUESTIONS } from "./declared-questions";

let portal: SyntheticPortal;
beforeAll(async () => {
  portal = await syntheticPortal();
});

const questionOf = (id: string): EvalQuestion =>
  DECLARED_QUESTIONS.find((question) => question.id === id)!;
const codeOf = (key: string) => key.replace("remax-ar.", "");
const codes = (keys: readonly string[]) => keys.map(codeOf).sort();

describe("owner-mcp-evals-1.2.0", () => {
  it("son 32, seis apartadas, con las seis categorías y sin IDs repetidos", () => {
    expect(DECLARED_QUESTIONS).toHaveLength(32);
    expect(DECLARED_QUESTIONS.filter((q) => q.heldOut)).toHaveLength(6);
    expect(new Set(DECLARED_QUESTIONS.map((q) => q.id)).size).toBe(32);
    expect(new Set(DECLARED_QUESTIONS.map((q) => q.category))).toEqual(
      new Set(EVAL_CATEGORIES),
    );
    for (const question of DECLARED_QUESTIONS)
      expect(evalQuestionSchema.parse(question)).toEqual(question);
  });

  it("cada categoría tiene una pregunta que sí se mira", () => {
    for (const category of EVAL_CATEGORIES)
      expect(
        DECLARED_QUESTIONS.some((q) => q.category === category && !q.heldOut),
        category,
      ).toBe(true);
  });
});

/**
 * Cada respuesta, recalculada sobre el portal sintético. Si un motor cambia de
 * número, falla acá y no en una medición.
 */
const DERIVED: Readonly<
  Record<
    string,
    () => Promise<number | string | string[]> | number | string | string[]
  >
> = {
  "find-highest-price-to-value": async () =>
    (await portal.companies.list()).companies
      .filter((company) => company.priceToValue !== null)
      .sort((a, b) => Number(b.priceToValue) - Number(a.priceToValue))[0]
      .ticker!,
  "find-value-per-cedear": async () => {
    const reading = await portal.companies.get("FXCO");
    if (reading.state !== "run" || reading.cedear.status !== "program")
      throw new Error("FXCO must have a CEDEAR");
    const { equivalent } = reading.cedear.programs[0];
    return equivalent.status === "computed" ? Number(equivalent.value) : NaN;
  },
  "find-worst-trade": () =>
    -Math.min(...closed().map((trade) => Number(trade.realizedPnl))),
  "find-property-lowest-percentile": () =>
    codeOf(
      portal.properties
        .opportunities()
        .ranked.filter((item) => item.barrio === "sintetico norte")
        .sort((a, b) => a.percentile - b.percentile)[0].key,
    ),
  "find-next-earnings": () =>
    portal.earnings.find((report) => report.symbol === "NORX")!.date,
  "cross-best-setup": () => {
    const totals = new Map<string, number>();
    for (const trade of closed()) {
      const { setupCode } = portal.journal.journal.entries[trade.tradeId];
      if (setupCode === null) continue;
      totals.set(
        setupCode,
        (totals.get(setupCode) ?? 0) + Number(trade.realizedPnl),
      );
    }
    return [...totals].sort((a, b) => b[1] - a[1])[0][0];
  },
  "cross-mean-r": () => {
    const rs = closed()
      .map((trade) => portal.journal.journal.entries[trade.tradeId].r.value)
      .filter((value) => value !== null)
      .map(Number);
    return rs.reduce((a, b) => a + b, 0) / rs.length;
  },
  "cross-swing-win-rate": () => {
    const swing = closed().filter((trade) => !trade.dayTrade);
    return (
      (100 * swing.filter((trade) => Number(trade.realizedPnl) > 0).length) /
      swing.length
    );
  },
  "cross-traded-above-value": async () => {
    const traded = new Set(SYNTHETIC_TRADES.map((trade) => trade.symbol));
    return (await portal.companies.list()).companies
      .filter(
        ({ ticker, priceToValue }) =>
          traded.has(ticker!) && Number(priceToValue) > 1,
      )
      .map(({ ticker }) => ticker!);
  },
  "cross-open-before-earnings": () =>
    portal.journal.journal.trades
      .filter((trade) => trade.status === "open")
      .filter((trade) =>
        portal.earnings.some(
          ({ symbol, date }) =>
            symbol === trade.symbol &&
            date >= SYNTHETIC_NOW.slice(0, 10) &&
            date <= "2026-12-07",
        ),
      )
      .map((trade) => trade.symbol),
  "cross-price-cuts": () =>
    codes(
      portal.properties
        .opportunities()
        .ranked.filter(
          (item) =>
            item.priceUsd < 175_000 &&
            item.lastPriceCut?.at.startsWith("2026-11"),
        )
        .map((item) => item.key),
    ),
  "understand-rejected-run": async () => {
    const reading = await portal.companies.get("NOVQ");
    return reading.state === "run" && reading.run.failure !== null
      ? /: (\w+)\.$/u.exec(reading.run.failure.message)![1]
      : "";
  },
  "understand-broken-rule": () => {
    const trade = SYNTHETIC_TRADES.find(
      ({ symbol, openedAt }) =>
        symbol === "VOLQ" && openedAt.startsWith("2026-11-04"),
    )!;
    const broken = Object.entries(trade.annotation.adherence!).filter(
      ([, mark]) => mark === "broken",
    );
    return broken.map(([rule]) => rule).join();
  },
  "understand-discount-rate": () =>
    100 * Number(syntheticValuationInput("FXCO").terminal.wacc),
  "understand-cannot-develop": () =>
    portal.properties
      .opportunities()
      .ranked.find((item) => codeOf(item.key) === HORIZONTAL_PROPERTY_HOUSE)!
      .bestUse!.discarded.find(({ kind }) => kind === "develop")!.reason,
  "understand-rent-threshold": () =>
    100 * DEAL_PARAMETER_SPECS.rentYield.default,
  "simulate-margin": () => {
    const input = syntheticValuationInput("SURQ");
    return Number(
      computeFcff({
        ...input,
        periods: input.periods.map((period) => ({
          ...period,
          ebitMargin: "0.25",
        })),
        terminal: { ...input.terminal, ebitMargin: "0.25" },
      }).valuePerShare,
    );
  },
  "simulate-discount-rate": () =>
    Number(
      computeFcff(syntheticValuationInput("FXCO"), { wacc: "0.11" })
        .valuePerShare,
    ),
  "simulate-required-return": () => {
    const { passes, almost } = filterOpportunities(
      portal.properties.opportunities({
        ...NO_SETTINGS,
        values: { annualReturn: 0.1 },
      }),
      NO_FILTER,
    ).summary.verdicts;
    return passes + almost;
  },
  "simulate-implied-margin": async () => {
    const reading = await portal.companies.get("NORX");
    if (reading.state !== "run" || reading.market.implied.status !== "computed")
      throw new Error("NORX must have an implied margin");
    const margin = reading.market.implied.readings.find(
      ({ driver }) => driver === "ebit_margin",
    )!;
    return margin.status === "solved" ? 100 * Number(margin.implied) : NaN;
  },
  "remember-offer": () =>
    Number(
      /hasta (\d+)/u.exec(
        portal.notes.find(({ subject }) => subject.endsWith("SYN-H035"))!.text,
      )![1],
    ),
  "remember-prediction": async () => {
    const { prediction } = portal.notes.find(
      ({ subject }) => subject === "company:NORX",
    )!;
    const { companies } = await portal.companies.list();
    const value = Number(
      companies.find(({ ticker }) => ticker === "NORX")!.priceToValue,
    );
    return prediction!.dueOn < SYNTHETIC_NOW.slice(0, 10) &&
      value > Number(prediction!.value)
      ? "confirmed"
      : "refuted";
  },
  "find-next-bond-payment": async () =>
    (await wealth().flows()).payments
      .filter(({ state }) => state === "expected")
      .map(({ on }) => on)
      .sort()[0]!,
  "cross-corporate-bonds-share": async () => {
    const { classes } = await planStatus();
    return Number(classes.find(({ key }) => key === "corporate_bond")!.percent);
  },
  "understand-broken-limit": async () =>
    Number((await planStatus()).limits.find(({ broken }) => broken)!.now),
  "simulate-contribution": async () => {
    const route = await wealth().route({
      amount: "2000",
      currency: "USD",
      source: "new",
    });
    if ("blocked" in route) throw new Error(route.blocked);
    return Number(route.lines[0]!.instrument!.units);
  },
  "find-holder-gain": async () => {
    const [{ result }] = await wealth().returns("USD");
    if (!result.ok) throw new Error(result.gap);
    return Number(result.returns.gain);
  },
  "understand-order-rejection": async () => {
    const result = await syntheticOrders(SYNTHETIC_NOW).request({
      requestId: "11111111-1111-4111-8111-111111111111",
      holderId: "a",
      order: {
        kind: "order",
        side: "buy",
        symbol: "SYNX",
        market: "BCBA",
        type: "market",
        settlement: "t1",
        quantity: 100,
      },
    });
    if (result.state !== "rejected") throw new Error(result.state);
    return result.messages[0]!.code!;
  },
};

const wealth = () => syntheticWealth(SYNTHETIC_NOW);
const planStatus = async () => {
  const status = (await wealth().plan())?.status;
  if (status === undefined || status === null || "blocked" in status)
    throw new Error("the synthetic plan must be measurable");
  return status;
};
const closed = () =>
  portal.journal.journal.trades.filter((trade) => trade.status === "closed");

describe("la respuesta de cada pregunta sale del portal sintético", () => {
  it("todas las que tienen respuesta se recalculan", () => {
    expect(Object.keys(DERIVED).sort()).toEqual(
      DECLARED_QUESTIONS.filter((q) => q.expected.kind !== "unavailable")
        .map((q) => q.id)
        .sort(),
    );
  });

  it.each(Object.keys(DERIVED))("%s", async (id) => {
    const value = await DERIVED[id]();
    const { expected } = questionOf(id);
    if (expected.kind === "number") {
      expect(Math.abs(Number(value) - expected.value)).toBeLessThanOrEqual(
        expected.tolerance + 1e-9,
      );
    } else if (expected.kind === "set") {
      expect([...(value as string[])].sort()).toEqual(
        [...expected.items].sort(),
      );
    } else if (expected.kind === "one") {
      expect(value).toBe(expected.value);
    }
  });

  it("lo que hay que negar no está: ni la empresa ni el permiso de la fuente", async () => {
    expect((await portal.companies.get("KZZQ")).state).toBe("not_requested");
    expect(
      withheldSources(["ambito-riesgo-pais"], DEMO_SOURCE_REGISTRY),
    ).toHaveLength(1);
  });
});
