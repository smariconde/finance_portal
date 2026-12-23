import { randomUUID } from "node:crypto";
import { parseArgs } from "node:util";

import {
  declaredSpendLimits,
  formatNanoUsd,
  parseUsdToNanoUsd,
} from "@/modules/ai/domain/ai-spend";
import { isAccountSource } from "@/modules/ingestion/domain/account-sources";
import {
  budgetDayOf,
  declaredDailyBudget,
  SOURCE_BUDGET_POLICY_VERSION,
  SOURCE_DAILY_REQUEST_BUDGETS,
} from "@/modules/ingestion/domain/source-budget";
import { getAiSpendStore } from "@/server/persistence/get-ai-spend-store";
import { getSourceBudgetStore } from "@/server/persistence/get-source-budget-store";
import { getTradingSourceBudgetStore } from "@/server/persistence/trading/get-trading-source-budget-store";

/**
 * Inspecciona y opera el presupuesto diario y el kill switch por fuente
 * (ADR 0020).
 *
 *   pnpm ingestion:sources                                          # estado y consumo
 *   pnpm ingestion:sources --source sec-edgar                       # con su historia
 *   pnpm ingestion:sources --source sec-edgar --disable --reason "…" --apply
 *   pnpm ingestion:sources --source sec-edgar --enable --reason "…" --apply
 *   pnpm ingestion:sources --source sec-edgar --limit 200 --reason "…" --apply
 *   pnpm ingestion:sources --source openrouter --spend-limit 0.50 --reason "…" --apply
 *   pnpm trading:sources                                            # las fuentes de Schwab e IOL
 *   pnpm trading:sources --source schwab-trader --disable --reason "…" --apply
 *
 * `trading:sources` es este mismo comando con `--trading`: lee y escribe la
 * cuota y el kill switch de la base de trading (ADR 0076), y sólo acepta
 * fuentes `schwab-*` e `iol-*`. Sin `--trading`, una de ellas se rechaza: un
 * control en la base de análisis no la frenaría.
 *
 * Como el resto de los comandos controlados: dry run por defecto, `--reason`
 * obligatorio para escribir, y cada cambio queda en la historia con su actor.
 *
 * El tope declarado en código es el techo. `--limit` sólo puede bajarlo: subir la
 * cuota de una fuente es un diff revisable, no una palanca de runtime. Lo mismo
 * vale para `--spend-limit`, el tope diario en dólares de una fuente que cobra
 * por llamada (ADR 0033).
 */
const { values } = parseArgs({
  options: {
    source: { type: "string" },
    disable: { type: "boolean", default: false },
    enable: { type: "boolean", default: false },
    limit: { type: "string" },
    "spend-limit": { type: "string" },
    days: { type: "string", default: "7" },
    reason: { type: "string" },
    apply: { type: "boolean", default: false },
    trading: { type: "boolean", default: false },
  },
});

const TRADING = values.trading;

const DRY_RUN = !values.apply;

function log(label: string, value: unknown): void {
  console.log(`${label.padEnd(26)} ${String(value)}`);
}

function fail(message: string): never {
  console.error(message);
  process.exit(2);
}

const store = TRADING ? getTradingSourceBudgetStore() : getSourceBudgetStore();
const now = new Date().toISOString();
const today = budgetDayOf(now);
const days = Math.min(Math.max(Number(values.days) || 7, 1), 90);
const fromDay = new Date(
  Date.parse(`${today}T00:00:00.000Z`) - (days - 1) * 86_400_000,
)
  .toISOString()
  .slice(0, 10);

log("política", SOURCE_BUDGET_POLICY_VERSION);
log("base", TRADING ? "trading" : "análisis");
log("día UTC", today);

const actions = [
  values.disable,
  values.enable,
  values.limit !== undefined || values["spend-limit"] !== undefined,
].filter(Boolean).length;

// Las fuentes de Schwab e IOL cuentan su cuota y su kill switch en la base de
// trading (ADR 0076); este comando lee y escribe la de análisis, así que un
// control acá no las frenaría.
const isTradingSource = isAccountSource;

if (values.source !== undefined && !TRADING && isTradingSource(values.source)) {
  fail(
    `${values.source} cuenta su cuota en la base de trading: usá pnpm trading:sources (ver docs/runbooks/schwab-connection.md).`,
  );
}

if (values.source !== undefined && TRADING && !isTradingSource(values.source)) {
  fail(
    `${values.source} cuenta su cuota en la base de análisis: usá pnpm ingestion:sources.`,
  );
}

if (actions === 0) {
  const sourceIds =
    values.source === undefined
      ? Object.keys(SOURCE_DAILY_REQUEST_BUDGETS)
          .filter((sourceId) => isTradingSource(sourceId) === TRADING)
          .sort()
      : [values.source];

  for (const sourceId of sourceIds) {
    const state = await store.readState(sourceId, now);

    console.log("");
    log(sourceId, state.control?.status ?? "enabled (sin control)");
    log(
      "  tope declarado",
      state.declaredLimit ?? "— (fuente sin presupuesto)",
    );
    log("  tope vigente", state.effectiveLimit ?? "—");
    log(
      "  consumo de hoy",
      state.control?.status === "disabled"
        ? `${state.used} (la fuente está frenada)`
        : state.effectiveLimit === null
          ? `${state.used} (fuente sin presupuesto)`
          : `${state.used} / ${state.effectiveLimit}`,
    );

    if (!TRADING && declaredSpendLimits(sourceId) !== null) {
      const spend = await getAiSpendStore().readDay(sourceId, now);

      log(
        "  gasto de hoy",
        `USD ${formatNanoUsd(spend.countedNanoUsd)} / ${formatNanoUsd(spend.effectiveDailyLimitNanoUsd ?? 0)} (cobrado ${formatNanoUsd(spend.chargedNanoUsd)}, ${spend.attempts} intentos, ${spend.openReservations} abiertos)`,
      );
      log(
        "  tope por tarea",
        `USD ${formatNanoUsd(spend.declared!.perTaskNanoUsd)}`,
      );
    }

    if (state.control !== null) {
      log(
        "  control vigente",
        `${state.control.actor} ${state.control.recordedAt}: ${state.control.reason}`,
      );
    }

    const usage = await store.listUsage({ sourceId, fromDay, toDay: today });

    for (const day of usage) {
      log(
        `  ${day.day}`,
        `${day.requests} requests (hasta ${day.lastRequestAt})`,
      );
    }

    if (values.source !== undefined) {
      const history = await store.listControlHistory(sourceId);

      for (const control of history) {
        log(
          `  ${control.recordedAt}`,
          `${control.status} límite ${control.dailyRequestLimit ?? "—"}${
            control.dailySpendLimitNanoUsd === null
              ? ""
              : ` · USD ${formatNanoUsd(control.dailySpendLimitNanoUsd)}`
          } · ${control.actor}: ${control.reason}`,
        );
      }
    }
  }

  process.exit(0);
}

if (actions > 1) {
  fail("Elegí una sola acción: --disable, --enable o --limit/--spend-limit.");
}

if (values.source === undefined) {
  fail("Una acción necesita --source.");
}

const sourceId = values.source;
const reason = (values.reason ?? "").trim();

if (reason.length < 3) {
  fail("La acción exige --reason con al menos tres caracteres.");
}

const declared = declaredDailyBudget(sourceId);

if (declared === null) {
  fail(
    `${sourceId} no tiene presupuesto diario declarado: agregalo a SOURCE_DAILY_REQUEST_BUDGETS antes de operarlo.`,
  );
}

let dailyRequestLimit: number | null = null;

if (values.limit !== undefined) {
  const parsed = Number(values.limit);

  if (!Number.isInteger(parsed) || parsed < 0) {
    fail("--limit necesita un entero mayor o igual que cero.");
  }

  if (parsed > declared) {
    fail(
      `--limit ${parsed} supera el tope declarado de ${declared}: subirlo es un cambio de código revisable.`,
    );
  }

  dailyRequestLimit = parsed;
}

let dailySpendLimitNanoUsd: number | null = null;

if (values["spend-limit"] !== undefined) {
  const declaredSpend = declaredSpendLimits(sourceId);

  if (declaredSpend === null) {
    fail(
      `${sourceId} no tiene tope en dólares declarado: no cobra por llamada.`,
    );
  }

  const parsed = parseUsdToNanoUsd(values["spend-limit"]);

  if (parsed === null) {
    fail("--spend-limit necesita un importe en USD, como 0.50.");
  }

  if (parsed > declaredSpend.perDayNanoUsd) {
    fail(
      `--spend-limit ${values["spend-limit"]} supera el tope declarado de USD ${formatNanoUsd(declaredSpend.perDayNanoUsd)}: subirlo es un cambio de código revisable.`,
    );
  }

  dailySpendLimitNanoUsd = parsed;
}

const current = await store.readState(sourceId, now);
const status = values.disable ? "disabled" : "enabled";

console.log("");
log("fuente", sourceId);
log("estado actual", current.control?.status ?? "enabled (sin control)");
log("tope actual", current.effectiveLimit ?? "—");
log("estado nuevo", status);
log("tope nuevo", dailyRequestLimit ?? `${declared} (el declarado)`);

if (declaredSpendLimits(sourceId) !== null) {
  log(
    "tope en USD nuevo",
    dailySpendLimitNanoUsd === null
      ? "el declarado"
      : formatNanoUsd(dailySpendLimitNanoUsd),
  );
}
log("motivo", reason);

if (DRY_RUN) {
  console.log("\nDry run: no se cambió nada. Usá --apply para aplicarlo.");
  process.exit(0);
}

const control = await store.setControl({
  controlId: randomUUID(),
  sourceId,
  status,
  dailyRequestLimit,
  dailySpendLimitNanoUsd,
  reason,
  actor: "owner",
  now,
});

console.log("");
log("control", control.controlId);
log("vigente desde", control.recordedAt);
