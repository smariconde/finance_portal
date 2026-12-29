import type { EarningsReport } from "@/modules/market-calendar/domain/earnings-calendar";
import { buildSavingsPortfolio } from "@/modules/savings/domain/savings-portfolio";
import {
  syntheticSavingsHistory,
  syntheticSavingsReading,
} from "@/modules/savings/infrastructure/synthetic-savings";

import { syntheticCompanies } from "./synthetic-companies";
import { syntheticJournal } from "./synthetic-journal";
import { syntheticProperties } from "./synthetic-properties";
import { syntheticWealth } from "./synthetic-wealth";

/**
 * El portal sintético sobre el que corren los evals del MCP
 * (`owner-mcp-evals-1.0.0`, ADR 0091, sección 9). Todo es inventado: el repo es
 * público y las respuestas reales no. Ningún dato sale de una base ni de la red.
 *
 * Las áreas que el MCP todavía no lee —agenda y cuaderno— están declaradas acá
 * con lo que sus preguntas necesitan; el slice que las sume las lee de acá.
 */
export const SYNTHETIC_NOW = "2026-12-01T12:00:00.000Z";

const earnings = (
  symbol: string,
  date: string,
  time: EarningsReport["time"],
): EarningsReport => ({
  symbol,
  fiscalDateEnding: "2026-10-31",
  date,
  time,
  estimate: null,
  currency: "USD",
});

export const SYNTHETIC_EARNINGS: readonly EarningsReport[] = [
  earnings("FXCO", "2026-12-03", "post-market"),
  earnings("LUNQ", "2026-12-07", "pre-market"),
  earnings("NORX", "2026-12-10", "post-market"),
  earnings("SURQ", "2026-12-04", null),
];

/**
 * Unas series de `/argentina`: el dólar de la última semana de noviembre y el
 * riesgo país, cuya fuente (Ámbito) no admite `ownerAssistant`, para que su
 * pregunta pruebe que sale retenido y no estimado.
 */
export const SYNTHETIC_ARGENTINA = {
  readAt: SYNTHETIC_NOW,
  series: [
    {
      id: "usd_official",
      points: [
        { on: "2026-11-24", value: "1452.50" },
        { on: "2026-11-25", value: "1455.00" },
        { on: "2026-11-27", value: "1458.25" },
        { on: "2026-11-30", value: "1461.00" },
      ],
    },
    {
      id: "country_risk",
      points: [
        { on: "2026-11-27", value: "612" },
        { on: "2026-11-30", value: "604" },
      ],
    },
  ],
} as const;

/** Una nota del cuaderno, con lo que la ADR 0091 le pide. */
export type SyntheticNote = {
  readonly kind: "observation" | "hypothesis" | "decision" | "open_question";
  readonly subject: string;
  readonly text: string;
  readonly author: "owner" | "assistant";
  readonly writtenAt: string;
  readonly prediction: {
    readonly field: string;
    readonly operator: "above" | "below";
    readonly value: string;
    readonly dueOn: string;
  } | null;
};

export const SYNTHETIC_NOTES: readonly SyntheticNote[] = [
  {
    kind: "decision",
    subject: "property:remax-ar.SYN-H035",
    text: "Visitada. Ofrecer hasta 148500 dólares; más no.",
    author: "owner",
    writtenAt: "2026-11-21T15:00:00.000Z",
    prediction: null,
  },
  {
    kind: "hypothesis",
    subject: "company:NORX",
    text: "El precio de NORX va a seguir más de 20 % arriba de su valor.",
    author: "assistant",
    writtenAt: "2026-11-01T15:00:00.000Z",
    prediction: {
      field: "companies.priceToValue",
      operator: "above",
      value: "1.2",
      dueOn: "2026-11-15",
    },
  },
];

const SAVINGS_READING = syntheticSavingsReading({
  capturedAt: "2026-11-30T20:00:00.000Z",
  on: "2026-11-30",
});

export async function syntheticPortal() {
  return {
    now: SYNTHETIC_NOW,
    companies: await syntheticCompanies(SYNTHETIC_NOW),
    journal: syntheticJournal(SYNTHETIC_NOW),
    properties: await syntheticProperties(SYNTHETIC_NOW),
    earnings: SYNTHETIC_EARNINGS,
    argentina: SYNTHETIC_ARGENTINA,
    notes: SYNTHETIC_NOTES,
    wealth: syntheticWealth(SYNTHETIC_NOW),
    savings: async () =>
      buildSavingsPortfolio({
        reading: SAVINGS_READING,
        sheets: new Map(),
      }),
    savingsHistory: async () => syntheticSavingsHistory(SAVINGS_READING),
  };
}

export type SyntheticPortal = Awaited<ReturnType<typeof syntheticPortal>>;
