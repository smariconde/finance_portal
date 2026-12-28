import type { SourceRegistryEntry } from "@/modules/ingestion/domain/source-registry-entry";
import {
  CONTRIBUTION_ROUTER_VERSION,
  type NoteGuide,
} from "@/modules/wealth/domain/contribution-router";

import { EngineError, type SimulationScenario } from "../domain/engine-inputs";
import { gate } from "../domain/owner-assistant-rights";
import {
  IDLE_SOURCES,
  PLAN_SOURCES,
  type WealthHolderAccess,
  type WealthReaders,
} from "./wealth-datasets";
import { decimalText, wrongFields } from "./simulation";

/**
 * El plan, la plata quieta y el reparto de un aporte para el asistente (`F16-10`).
 * El plan es de todos los titulares juntos: si uno apagó su permiso no se muestra
 * cómo va ni se reparte nada, porque el resultado dejaría deducir lo suyo.
 */
export const HOLDER_PERMISSION_OFF = "holder_permission_off";

export type RefreshResult = {
  readonly state: "up_to_date" | "in_progress" | "busy" | "no_connection";
  /** Cuántas partes se leyeron en esta llamada. */
  readonly read: number;
  readonly failures: readonly {
    readonly part: string;
    readonly code: string | null;
  }[];
};

export const wealthUnavailable = () =>
  new EngineError({
    code: "wealth_unavailable",
    message: "Este portal no tiene el patrimonio familiar disponible.",
    fix: "Decí que el patrimonio no está disponible acá; el resto del portal responde igual.",
  });

export const hiddenHolders = (holders: readonly WealthHolderAccess[]) =>
  holders.flatMap(({ label, allowed }) => (allowed ? [] : [label]));

export async function idleCashRecord(
  readers: WealthReaders,
  registry: readonly SourceRegistryEntry[],
) {
  const [holders, idle] = await Promise.all([
    readers.holders(),
    readers.idleCash(),
  ]);
  const hidden = hiddenHolders(holders);
  return {
    ref: "wealth:cash",
    title: "Plata sin invertir",
    ...(hidden.length === 0
      ? {}
      : { hiddenHolders: hidden, hiddenReason: HOLDER_PERMISSION_OFF }),
    idleCash: gate([...IDLE_SOURCES], registry, () => ({
      term: idle.term,
      rows: idle.rows.map(({ name, currency, amount, readAt, exits }) => ({
        holder: name,
        currency,
        amount,
        readAt,
        exits,
      })),
      dollarFunds: idle.dollarFunds.map(({ fund, result }) => ({
        name: fund.name,
        kind: fund.kind,
        redemptionDays: fund.redemptionDays,
        annualCostPct: fund.annualCost,
        minimum: fund.minimum,
        annualReturnPct: result?.annual ?? null,
        from: result?.from ?? null,
        on: result?.on ?? null,
      })),
      howToRead:
        "amount es lo libre hoy que no hace falta para liquidar una compra. exits es lo que dejaría colocarlo durante term, ya sin costos: repo es una caución, fund un fondo de liquidez con rescate en el día, remunerated la cuenta remunerada. gap dice por qué falta un número. Vacío: ninguna cuenta llega al mínimo de una caución.",
    })),
  };
}

export async function planRecord(
  readers: WealthReaders,
  registry: readonly SourceRegistryEntry[],
) {
  const holders = await readers.holders();
  const hidden = hiddenHolders(holders);
  const plan = await readers.plan();
  if (plan === null)
    throw new EngineError({
      code: "not_found",
      message: "Los titulares todavía no cargaron un plan.",
      fix: "Decí que falta cargar el plan en /patrimonio/plan; no propongas porcentajes como si fueran suyos.",
    });
  return {
    ref: "wealth:plan",
    title: "El plan de los titulares",
    revision: plan.revision,
    recordedAt: plan.recordedAt,
    policy: plan.policy,
    status:
      hidden.length > 0
        ? { blocked: HOLDER_PERMISSION_OFF, holders: hidden }
        : gate([...PLAN_SOURCES], registry, () => ({ ...plan.status })),
    howToRead:
      "policy son los números de los titulares, en % de la cartera o en dólares: Torii no sugiere ninguno. status dice cómo va cada clase, qué tope está pasado (broken) y cuánto hay en cada escalón de vencimientos; blocked dice por qué no se puede medir.",
  };
}

/** Las emisiones que se nombran por escalón: el resto se cuenta. */
const LISTED_NOTES = 10;
const guided = (notes: NoteGuide) => ({
  overLimit: notes.overLimit,
  rungs:
    notes.rungs?.map(({ candidates, ...rung }) => ({
      ...rung,
      candidateCount: candidates.length,
      candidates: candidates.slice(0, LISTED_NOTES),
    })) ?? null,
});

export async function simulateContributions(
  readers: WealthReaders,
  scenarios: readonly SimulationScenario[],
  registry: readonly SourceRegistryEntry[],
) {
  wrongFields(scenarios, "contribution");
  const contributions = scenarios.map(({ contribution }) => contribution);
  if (contributions.includes(undefined))
    throw new EngineError({
      code: "empty_scenario",
      message: "Cada escenario necesita su aporte en contribution.",
      fix: "Agregá contribution con amount, currency y source.",
    });
  const hidden = hiddenHolders(await readers.holders());
  if (hidden.length > 0)
    throw new EngineError({
      code: HOLDER_PERMISSION_OFF,
      message: `${hidden.join(", ")} no dio permiso al asistente, y el plan se mide con las cuentas de todos.`,
      fix: "Decí que no se puede repartir por eso; el permiso se prende al conectar la cuenta en Configuración → Patrimonio.",
    });
  const routes = await Promise.all(
    contributions.map((contribution) =>
      readers.route({
        ...contribution!,
        amount: decimalText(contribution!.amount),
      }),
    ),
  );
  return {
    simulation: {
      version: CONTRIBUTION_ROUTER_VERSION,
      notice: "Simulación: no se compró, no se movió ni se guardó nada.",
      stored: false,
    },
    contribution: gate([...PLAN_SOURCES], registry, () => ({
      scenarios: routes.map((route, index) => ({
        index,
        label: scenarios[index]!.label ?? null,
        ...contributions[index]!,
        ...("blocked" in route
          ? { status: "blocked", reason: route.blocked }
          : {
              status: "routed",
              ...route,
              notes: route.notes === null ? null : guided(route.notes),
            }),
      })),
    })),
  };
}
