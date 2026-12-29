import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  customType,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * Schema de la base de trading
 * ([ADR 0076](../../../../docs/architecture/adr/0076-schwab-read-only-account-trading-journal.md)).
 *
 * Vive aparte del de análisis (`src/server/db/schema.ts`) y migra a su propia
 * carpeta, `drizzle-trading/`, con `pnpm db:trading:generate`. Ninguna tabla
 * cruza las dos bases: cruzar una posición con su valuación se hace en la
 * aplicación.
 *
 * `F11-02` creó la base y el rol de runtime (migración `0000`); `F11-03` suma la
 * conexión con Schwab y el presupuesto de sus fuentes; `F11-05`, la cuenta, sus
 * transacciones y la sincronización (migración `0002`); `F11-07`, las
 * anotaciones del diario y los setups propios (migración `0003`) y la rutina
 * de cada sesión (migración `0004`); `F11-13`, las estrategias del screener
 * de Finviz (migración `0007`); `F16-02`, los titulares del patrimonio y su
 * conexión con IOL (migración `0009`, ADR 0093); `F16-03`, lo leído de cada
 * cuenta (migración `0010`); `F17-02`, los ahorros en Balanz (migración `0020`,
 * ADR 0094).
 */

function instant(name: string) {
  return timestamp(name, { withTimezone: true, mode: "date" });
}

const bytes = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

export const sourceStatus = pgEnum("source_status", ["enabled", "disabled"]);

/**
 * Consumo diario de las fuentes de Schwab (ADR 0020 y 0076). Es la misma tabla
 * que la de análisis, en esta base: el presupuesto de la cuenta no puede
 * depender de que la base de análisis responda.
 */
export const sourceBudgets = pgTable(
  "source_budgets",
  {
    sourceId: varchar("source_id", { length: 64 }).notNull(),
    usageOn: date("usage_on", { mode: "string" }).notNull(),
    requests: integer("requests").notNull(),
    firstRequestAt: instant("first_request_at").notNull(),
    lastRequestAt: instant("last_request_at").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.sourceId, table.usageOn],
      name: "source_budgets_pkey",
    }),
    check("source_budgets_requests_check", sql`${table.requests} >= 0`),
    check(
      "source_budgets_timeline_check",
      sql`${table.lastRequestAt} >= ${table.firstRequestAt}`,
    ),
  ],
);

/** Kill switch y tope bajado por el owner, append-only con `superseded_at`. */
export const sourceControls = pgTable(
  "source_controls",
  {
    controlId: uuid("control_id").primaryKey(),
    sourceId: varchar("source_id", { length: 64 }).notNull(),
    status: sourceStatus("status").notNull(),
    dailyRequestLimit: integer("daily_request_limit"),
    dailySpendLimitNanoUsd: bigint("daily_spend_limit_nano_usd", {
      mode: "number",
    }),
    reason: varchar("reason", { length: 240 }).notNull(),
    actor: varchar("actor", { length: 128 }).notNull(),
    recordedAt: instant("recorded_at").notNull(),
    supersededAt: instant("superseded_at"),
  },
  (table) => [
    uniqueIndex("source_controls_current_uidx")
      .on(table.sourceId)
      .where(sql`${table.supersededAt} is null`),
    index("source_controls_source_idx").on(table.sourceId, table.recordedAt),
    check(
      "source_controls_limit_check",
      sql`${table.dailyRequestLimit} is null or ${table.dailyRequestLimit} >= 0`,
    ),
    check(
      "source_controls_spend_limit_check",
      sql`${table.dailySpendLimitNanoUsd} is null or ${table.dailySpendLimitNanoUsd} >= 0`,
    ),
    check(
      "source_controls_timeline_check",
      sql`${table.supersededAt} is null or ${table.supersededAt} >= ${table.recordedAt}`,
    ),
    check(
      "source_controls_actor_check",
      sql`${table.actor} ~ '^[A-Za-z0-9._:@/-]{1,128}$'`,
    ),
  ],
);

/**
 * Un `state` de OAuth emitido por `connectSchwab` (ADR 0076, sección 6). Sólo su
 * SHA-256: el valor viaja en la cookie y en el query, nunca en la base. Se
 * consume una vez, dentro de su vida.
 */
export const schwabOAuthStates = pgTable(
  "schwab_oauth_states",
  {
    stateHash: bytes("state_hash").primaryKey(),
    createdAt: instant("created_at").notNull(),
    expiresAt: instant("expires_at").notNull(),
    consumedAt: instant("consumed_at"),
  },
  (table) => [
    check(
      "schwab_oauth_states_hash_check",
      sql`octet_length(${table.stateHash}) = 32`,
    ),
    check(
      "schwab_oauth_states_lifetime_check",
      sql`${table.expiresAt} > ${table.createdAt}`,
    ),
    check(
      "schwab_oauth_states_consumed_check",
      sql`${table.consumedAt} is null or ${table.consumedAt} >= ${table.createdAt}`,
    ),
    index("schwab_oauth_states_expires_idx").on(table.expiresAt),
  ],
);

/**
 * La conexión con Schwab: una sola fila, la del owner. Los tokens van en sobres
 * AES-256-GCM (`schwab-token-envelope-1.0.0`) y nunca en claro. El vencimiento
 * del refresh token se fija al autorizar y no se mueve al renovar
 * (`schwab-refresh-lifetime-1.0.0`).
 */
export const schwabConnections = pgTable(
  "schwab_connections",
  {
    connectionId: varchar("connection_id", { length: 16 }).primaryKey(),
    accessEnvelope: bytes("access_envelope").notNull(),
    accessExpiresAt: instant("access_expires_at").notNull(),
    refreshEnvelope: bytes("refresh_envelope").notNull(),
    authorizedAt: instant("authorized_at").notNull(),
    refreshExpiresAt: instant("refresh_expires_at").notNull(),
    envelopeVersion: varchar("envelope_version", { length: 64 }).notNull(),
    updatedAt: instant("updated_at").notNull(),
    /**
     * Reclamo de la renovación del access token, con vencimiento: quien lo toma
     * renueva y los demás esperan releyendo. No es un lock de transacción, que
     * retendría la única conexión del runtime mientras se llama a Schwab.
     */
    refreshClaimedUntil: instant("refresh_claimed_until"),
  },
  (table) => [
    check(
      "schwab_connections_owner_check",
      sql`${table.connectionId} = 'owner'`,
    ),
    check(
      "schwab_connections_refresh_lifetime_check",
      sql`${table.refreshExpiresAt} > ${table.authorizedAt}`,
    ),
    check(
      "schwab_connections_timeline_check",
      sql`${table.updatedAt} >= ${table.authorizedAt}`,
    ),
  ],
);

export const schwabConnectionEventKind = pgEnum(
  "schwab_connection_event_kind",
  [
    "connected",
    "access_refreshed",
    "refresh_failed",
    "exchange_failed",
    "callback_rejected",
    "disconnected",
  ],
);

/**
 * Log append-only de la conexión (`TM-16`): conectar, renovar, fallar y
 * desconectar, con un código cerrado y el `request_id` del pedido. Nunca un
 * token, un código de autorización ni un `state`.
 */
export const schwabConnectionEvents = pgTable(
  "schwab_connection_events",
  {
    eventId: uuid("event_id").primaryKey(),
    kind: schwabConnectionEventKind("kind").notNull(),
    code: varchar("code", { length: 64 }).notNull(),
    requestId: varchar("request_id", { length: 64 }),
    occurredAt: instant("occurred_at").notNull(),
    detail: text("detail"),
  },
  (table) => [
    index("schwab_connection_events_occurred_idx").on(table.occurredAt),
    check(
      "schwab_connection_events_code_check",
      sql`${table.code} ~ '^[a-z0-9_:.-]{1,64}$'`,
    ),
    check(
      "schwab_connection_events_detail_check",
      sql`${table.detail} is null or length(${table.detail}) <= 512`,
    ),
  ],
);

/**
 * Una cuenta Schwab por su HMAC (`schwab-account-key-1.0.0`): el número completo
 * nunca se guarda, sólo sus últimos cuatro dígitos para mostrarla.
 */
export const schwabAccounts = pgTable(
  "schwab_accounts",
  {
    accountKey: bytes("account_key").primaryKey(),
    lastFour: varchar("last_four", { length: 4 }).notNull(),
    firstSeenAt: instant("first_seen_at").notNull(),
    lastSeenAt: instant("last_seen_at").notNull(),
  },
  (table) => [
    check(
      "schwab_accounts_key_check",
      sql`octet_length(${table.accountKey}) = 32`,
    ),
    check(
      "schwab_accounts_last_four_check",
      sql`${table.lastFour} ~ '^[0-9]{4}$'`,
    ),
    check(
      "schwab_accounts_seen_check",
      sql`${table.lastSeenAt} >= ${table.firstSeenAt}`,
    ),
  ],
);

export const schwabTransactionState = pgEnum("schwab_transaction_state", [
  "recorded",
  "withdrawn",
]);

/**
 * Transacciones de Schwab normalizadas (`schwab-transactions-1.0.0`), como
 * cadena de revisiones append-only: una corrección es una revisión nueva y una
 * transacción que deja de venir queda `withdrawn`. Sólo se escribe
 * `superseded_at` de la revisión que se reemplaza. Sin payload crudo (`TM-15`).
 */
export const schwabTransactions = pgTable(
  "schwab_transactions",
  {
    revisionId: uuid("revision_id").primaryKey(),
    accountKey: bytes("account_key")
      .notNull()
      .references(() => schwabAccounts.accountKey),
    activityId: varchar("activity_id", { length: 32 }).notNull(),
    revision: integer("revision").notNull(),
    state: schwabTransactionState("state").notNull(),
    type: varchar("type", { length: 32 }).notNull(),
    status: varchar("status", { length: 32 }).notNull(),
    executedAt: instant("executed_at").notNull(),
    settledAt: instant("settled_at"),
    description: varchar("description", { length: 256 }),
    orderId: varchar("order_id", { length: 32 }),
    positionId: varchar("position_id", { length: 32 }),
    netAmount: numeric("net_amount", { mode: "string" }).notNull(),
    fees: numeric("fees", { mode: "string" }),
    instrumentId: varchar("instrument_id", { length: 32 }),
    symbol: varchar("symbol", { length: 64 }),
    assetType: varchar("asset_type", { length: 32 }),
    instrumentType: varchar("instrument_type", { length: 64 }),
    instrumentDescription: varchar("instrument_description", { length: 256 }),
    quantity: numeric("quantity", { mode: "string" }),
    price: numeric("price", { mode: "string" }),
    positionEffect: varchar("position_effect", { length: 16 }),
    contentHash: varchar("content_hash", { length: 64 }).notNull(),
    recordedAt: instant("recorded_at").notNull(),
    supersededAt: instant("superseded_at"),
  },
  (table) => [
    uniqueIndex("schwab_transactions_revision_uidx").on(
      table.accountKey,
      table.activityId,
      table.revision,
    ),
    uniqueIndex("schwab_transactions_current_uidx")
      .on(table.accountKey, table.activityId)
      .where(sql`${table.supersededAt} is null`),
    index("schwab_transactions_executed_idx").on(
      table.accountKey,
      table.executedAt,
    ),
    check("schwab_transactions_revision_check", sql`${table.revision} >= 1`),
    check(
      "schwab_transactions_activity_check",
      sql`${table.activityId} ~ '^[0-9]{1,32}$'`,
    ),
    check(
      "schwab_transactions_hash_check",
      sql`${table.contentHash} ~ '^[0-9a-f]{64}$'`,
    ),
    // Un TRADE lleva su instrumento entero; un movimiento de caja, ninguno.
    check(
      "schwab_transactions_instrument_check",
      sql`(${table.type} = 'TRADE') = (${table.instrumentId} is not null and ${table.symbol} is not null and ${table.assetType} is not null and ${table.quantity} is not null and ${table.fees} is not null)`,
    ),
    check(
      "schwab_transactions_superseded_check",
      sql`${table.supersededAt} is null or ${table.supersededAt} >= ${table.recordedAt}`,
    ),
  ],
);

export const schwabTransactionRunStatus = pgEnum(
  "schwab_transaction_run_status",
  ["succeeded", "failed", "quarantined"],
);

/** Log append-only de cada sincronización (`TM-16`): ventana, pedidos y conteos. */
export const schwabTransactionRuns = pgTable(
  "schwab_transaction_runs",
  {
    runId: uuid("run_id").primaryKey(),
    accountKey: bytes("account_key"),
    startedAt: instant("started_at").notNull(),
    finishedAt: instant("finished_at").notNull(),
    windowFrom: instant("window_from"),
    windowTo: instant("window_to"),
    requests: integer("requests").notNull(),
    status: schwabTransactionRunStatus("status").notNull(),
    code: varchar("code", { length: 64 }),
    inserted: integer("inserted").notNull(),
    revised: integer("revised").notNull(),
    withdrawn: integer("withdrawn").notNull(),
    unchanged: integer("unchanged").notNull(),
    parserVersion: varchar("parser_version", { length: 64 }).notNull(),
  },
  (table) => [
    foreignKey({
      name: "schwab_transaction_runs_account_fk",
      columns: [table.accountKey],
      foreignColumns: [schwabAccounts.accountKey],
    }),
    index("schwab_transaction_runs_finished_idx").on(table.finishedAt),
    check(
      "schwab_transaction_runs_counts_check",
      sql`${table.requests} >= 0 and ${table.inserted} >= 0 and ${table.revised} >= 0 and ${table.withdrawn} >= 0 and ${table.unchanged} >= 0`,
    ),
    check(
      "schwab_transaction_runs_code_check",
      sql`(${table.status} = 'succeeded') = (${table.code} is null) and (${table.code} is null or ${table.code} ~ '^[a-z0-9_:.-]{1,64}$')`,
    ),
    check(
      "schwab_transaction_runs_timeline_check",
      sql`${table.finishedAt} >= ${table.startedAt}`,
    ),
  ],
);

/**
 * Hasta dónde está verificada la historia de una cuenta y quién la está
 * sincronizando: un reclamo con vencimiento, no un lock que retendría la única
 * conexión del runtime mientras se llama a Schwab.
 */
export const schwabTransactionSync = pgTable(
  "schwab_transaction_sync",
  {
    accountKey: bytes("account_key").primaryKey(),
    historyFrom: instant("history_from"),
    checkedThrough: instant("checked_through"),
    claimedUntil: instant("claimed_until"),
  },
  (table) => [
    foreignKey({
      name: "schwab_transaction_sync_account_fk",
      columns: [table.accountKey],
      foreignColumns: [schwabAccounts.accountKey],
    }),
    check(
      "schwab_transaction_sync_window_check",
      sql`(${table.historyFrom} is null) = (${table.checkedThrough} is null) and (${table.checkedThrough} is null or ${table.checkedThrough} >= ${table.historyFrom})`,
    ),
  ],
);

/**
 * Setups propios del owner (`trading-setups-1.0.0`, `F11-07`). Los declarados
 * viven en el código; acá sólo los `own-*`, que nunca pisan uno declarado.
 */
export const tradingSetups = pgTable(
  "trading_setups",
  {
    code: varchar("code", { length: 48 }).primaryKey(),
    label: varchar("label", { length: 40 }).notNull(),
    createdAt: instant("created_at").notNull(),
  },
  (table) => [
    check(
      "trading_setups_code_check",
      sql`${table.code} ~ '^own-[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$'`,
    ),
    check(
      "trading_setups_label_check",
      sql`char_length(${table.label}) between 2 and 40`,
    ),
  ],
);

export const tradeAdherenceMark = pgEnum("trade_adherence_mark", [
  "kept",
  "broken",
]);

export const tradeReviewStatus = pgEnum("trade_review_status", [
  "pending",
  "reviewed",
]);

/**
 * Anotaciones del diario por trade (`trade-annotation-1.0.0`, `F11-07`), como
 * revisiones append-only: sólo se escribe `superseded_at` de la que se
 * reemplaza. El trade es su clave estable de Schwab (`schwab:<instrumentId>:
 * <fillId>`), nunca un ticker. Las notas son texto plano (`TM-12`).
 */
export const tradeAnnotations = pgTable(
  "trade_annotations",
  {
    revisionId: uuid("revision_id").primaryKey(),
    accountKey: bytes("account_key").notNull(),
    tradeKey: varchar("trade_key", { length: 80 }).notNull(),
    revision: integer("revision").notNull(),
    version: varchar("version", { length: 64 }).notNull(),
    setupCode: varchar("setup_code", { length: 48 }),
    planEntry: numeric("plan_entry", { mode: "string" }),
    planStop: numeric("plan_stop", { mode: "string" }),
    planTarget: numeric("plan_target", { mode: "string" }),
    planQuantity: numeric("plan_quantity", { mode: "string" }),
    adherenceEntry: tradeAdherenceMark("adherence_entry"),
    adherenceStop: tradeAdherenceMark("adherence_stop"),
    adherenceTarget: tradeAdherenceMark("adherence_target"),
    adherenceSize: tradeAdherenceMark("adherence_size"),
    emotion: varchar("emotion", { length: 16 }),
    review: tradeReviewStatus("review").notNull(),
    notes: text("notes").notNull(),
    recordedAt: instant("recorded_at").notNull(),
    supersededAt: instant("superseded_at"),
  },
  (table) => [
    foreignKey({
      name: "trade_annotations_account_fk",
      columns: [table.accountKey],
      foreignColumns: [schwabAccounts.accountKey],
    }),
    uniqueIndex("trade_annotations_revision_uidx").on(
      table.accountKey,
      table.tradeKey,
      table.revision,
    ),
    uniqueIndex("trade_annotations_current_uidx")
      .on(table.accountKey, table.tradeKey)
      .where(sql`${table.supersededAt} is null`),
    check("trade_annotations_revision_check", sql`${table.revision} >= 1`),
    check(
      "trade_annotations_trade_key_check",
      sql`${table.tradeKey} ~ '^schwab:[0-9]{1,32}:[0-9]{1,32}(:before)?$'`,
    ),
    check(
      "trade_annotations_setup_check",
      sql`${table.setupCode} is null or ${table.setupCode} ~ '^([a-z][a-z0-9_]{1,40}|own-[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?)$'`,
    ),
    check(
      "trade_annotations_plan_check",
      sql`(${table.planEntry} is null or ${table.planEntry} > 0) and (${table.planStop} is null or ${table.planStop} > 0) and (${table.planTarget} is null or ${table.planTarget} > 0) and (${table.planQuantity} is null or ${table.planQuantity} > 0)`,
    ),
    check(
      "trade_annotations_emotion_check",
      sql`${table.emotion} is null or ${table.emotion} in ('calm', 'focused', 'confident', 'anxious', 'fomo', 'revenge', 'tired', 'bored')`,
    ),
    check(
      "trade_annotations_notes_check",
      sql`char_length(${table.notes}) <= 4000`,
    ),
    check(
      "trade_annotations_superseded_check",
      sql`${table.supersededAt} is null or ${table.supersededAt} >= ${table.recordedAt}`,
    ),
  ],
);

export const routinePhase = pgEnum("routine_phase", ["pre_open", "close"]);

/**
 * Los ítems de la rutina que escribe el owner (`trading-routine-1.0.0`,
 * `F11-07`). Retirar uno sólo escribe `retired_at`: las sesiones que lo
 * tildaron lo siguen nombrando.
 */
export const routineItems = pgTable(
  "routine_items",
  {
    itemId: uuid("item_id").primaryKey(),
    phase: routinePhase("phase").notNull(),
    label: varchar("label", { length: 80 }).notNull(),
    createdAt: instant("created_at").notNull(),
    retiredAt: instant("retired_at"),
  },
  (table) => [
    index("routine_items_created_idx").on(table.createdAt),
    check(
      "routine_items_label_check",
      sql`char_length(${table.label}) between 2 and 80`,
    ),
    check(
      "routine_items_retired_check",
      sql`${table.retiredAt} is null or ${table.retiredAt} >= ${table.createdAt}`,
    ),
  ],
);

/**
 * La rutina de una sesión y fase como revisiones append-only: lo tildado (IDs
 * de `routine_items`) y una nota de texto plano (`TM-12`).
 */
export const sessionRoutines = pgTable(
  "session_routines",
  {
    revisionId: uuid("revision_id").primaryKey(),
    session: date("session", { mode: "string" }).notNull(),
    phase: routinePhase("phase").notNull(),
    revision: integer("revision").notNull(),
    version: varchar("version", { length: 64 }).notNull(),
    checked: uuid("checked").array().notNull(),
    note: text("note").notNull(),
    recordedAt: instant("recorded_at").notNull(),
    supersededAt: instant("superseded_at"),
  },
  (table) => [
    uniqueIndex("session_routines_revision_uidx").on(
      table.session,
      table.phase,
      table.revision,
    ),
    uniqueIndex("session_routines_current_uidx")
      .on(table.session, table.phase)
      .where(sql`${table.supersededAt} is null`),
    check("session_routines_revision_check", sql`${table.revision} >= 1`),
    check(
      "session_routines_checked_check",
      sql`cardinality(${table.checked}) <= 12`,
    ),
    check(
      "session_routines_note_check",
      sql`char_length(${table.note}) <= 2000`,
    ),
    check(
      "session_routines_superseded_check",
      sql`${table.supersededAt} is null or ${table.supersededAt} >= ${table.recordedAt}`,
    ),
  ],
);

/**
 * Las reglas propias del owner (`trading-rules-1.0.0`, `F11-09`) como
 * revisiones append-only de una sola fila vigente: el planner 2 % / 6 % y las
 * tres alertas del día. Un límite `null` apaga su regla; sin ninguna revisión
 * rigen los valores por defecto del dominio.
 */
export const tradingRiskSettings = pgTable(
  "trading_risk_settings",
  {
    revisionId: uuid("revision_id").primaryKey(),
    revision: integer("revision").notNull(),
    version: varchar("version", { length: 64 }).notNull(),
    riskPerTradePercent: numeric("risk_per_trade_percent", {
      mode: "string",
    }).notNull(),
    openRiskPercent: numeric("open_risk_percent", { mode: "string" }).notNull(),
    dailyLossPercent: numeric("daily_loss_percent", { mode: "string" }),
    maxTradesPerSession: integer("max_trades_per_session"),
    maxConsecutiveLosses: integer("max_consecutive_losses"),
    /** `trading-rules-2.0.0`; `null` en las revisiones de `1.0.0`. */
    swingAllocationPercent: numeric("swing_allocation_percent", {
      mode: "string",
    }),
    dayRiskPerTradePercent: numeric("day_risk_per_trade_percent", {
      mode: "string",
    }),
    recordedAt: instant("recorded_at").notNull(),
    supersededAt: instant("superseded_at"),
  },
  (table) => [
    uniqueIndex("trading_risk_settings_revision_uidx").on(table.revision),
    uniqueIndex("trading_risk_settings_current_uidx")
      .on(sql`(true)`)
      .where(sql`${table.supersededAt} is null`),
    check("trading_risk_settings_revision_check", sql`${table.revision} >= 1`),
    check(
      "trading_risk_settings_percent_check",
      sql`${table.riskPerTradePercent} > 0 and ${table.riskPerTradePercent} <= ${table.openRiskPercent} and ${table.openRiskPercent} <= 100 and (${table.dailyLossPercent} is null or (${table.dailyLossPercent} > 0 and ${table.dailyLossPercent} <= 100))`,
    ),
    check(
      "trading_risk_settings_count_check",
      sql`(${table.maxTradesPerSession} is null or ${table.maxTradesPerSession} between 1 and 20) and (${table.maxConsecutiveLosses} is null or ${table.maxConsecutiveLosses} between 1 and 20)`,
    ),
    check(
      "trading_risk_settings_books_check",
      sql`(${table.swingAllocationPercent} is null) = (${table.dayRiskPerTradePercent} is null) and (${table.swingAllocationPercent} is null or (${table.swingAllocationPercent} >= 0 and ${table.swingAllocationPercent} <= 100 and ${table.dayRiskPerTradePercent} > 0 and ${table.dayRiskPerTradePercent} <= 100 and (${table.dailyLossPercent} is null or ${table.dayRiskPerTradePercent} <= ${table.dailyLossPercent})))`,
    ),
    check(
      "trading_risk_settings_superseded_check",
      sql`${table.supersededAt} is null or ${table.supersededAt} >= ${table.recordedAt}`,
    ),
  ],
);

/** Una idea por ID opaco y cuenta. Cada edición es una revisión; el símbolo es
 * el que el owner planeó entonces, nunca la identidad del instrumento. */
export const preMarketIdeas = pgTable(
  "pre_market_ideas",
  {
    revisionId: uuid("revision_id").primaryKey(),
    ideaId: uuid("idea_id").notNull(),
    accountKey: bytes("account_key")
      .notNull()
      .references(() => schwabAccounts.accountKey),
    revision: integer("revision").notNull(),
    version: varchar("version", { length: 64 }).notNull(),
    formulaVersion: varchar("formula_version", { length: 64 }).notNull(),
    symbol: varchar("symbol", { length: 16 }).notNull(),
    setupCode: varchar("setup_code", { length: 48 }),
    entry: numeric("entry", { mode: "string" }).notNull(),
    quantity: numeric("quantity", { mode: "string" }).notNull(),
    manualStop: numeric("manual_stop", { mode: "string" }),
    manualTarget: numeric("manual_target", { mode: "string" }),
    stopMode: varchar("stop_mode", { length: 16 }).notNull(),
    targetMode: varchar("target_mode", { length: 16 }).notNull(),
    liquidationValue: numeric("liquidation_value", {
      mode: "string",
    }).notNull(),
    riskPercent: numeric("risk_percent", { mode: "string" }).notNull(),
    /** `pre-market-plan-1.1.0`; `null` en las revisiones anteriores: swing. */
    book: varchar("book", { length: 8 }),
    notes: text("notes").notNull(),
    status: varchar("status", { length: 16 }).notNull(),
    recordedAt: instant("recorded_at").notNull(),
    supersededAt: instant("superseded_at"),
  },
  (table) => [
    uniqueIndex("pre_market_ideas_revision_uidx").on(
      table.accountKey,
      table.ideaId,
      table.revision,
    ),
    uniqueIndex("pre_market_ideas_current_uidx")
      .on(table.accountKey, table.ideaId)
      .where(sql`${table.supersededAt} is null`),
    index("pre_market_ideas_symbol_idx").on(
      table.accountKey,
      table.symbol,
      table.recordedAt,
    ),
    check("pre_market_ideas_revision_check", sql`${table.revision} >= 1`),
    check(
      "pre_market_ideas_symbol_check",
      sql`${table.symbol} ~ '^[A-Z][A-Z0-9./-]{0,15}$'`,
    ),
    check(
      "pre_market_ideas_book_check",
      sql`${table.book} is null or ${table.book} in ('day', 'swing')`,
    ),
    check(
      "pre_market_ideas_values_check",
      sql`${table.entry} > 0 and ${table.quantity} > 0 and ${table.liquidationValue} > 0 and ${table.riskPercent} > 0 and ${table.riskPercent} <= 100`,
    ),
    check(
      "pre_market_ideas_modes_check",
      sql`${table.stopMode} in ('manual', 'automatic') and ${table.targetMode} in ('manual', 'one_to_two', 'one_to_three') and ${table.status} in ('active', 'archived')`,
    ),
    check(
      "pre_market_ideas_manual_check",
      sql`(${table.manualStop} is null or ${table.manualStop} > 0) and (${table.manualTarget} is null or ${table.manualTarget} > 0) and (${table.stopMode} <> 'manual' or ${table.manualStop} > 0) and (${table.targetMode} <> 'manual' or ${table.manualTarget} > 0)`,
    ),
    check(
      "pre_market_ideas_notes_check",
      sql`char_length(${table.notes}) <= 4000`,
    ),
    check(
      "pre_market_ideas_superseded_check",
      sql`${table.supersededAt} is null or ${table.supersededAt} >= ${table.recordedAt}`,
    ),
  ],
);

/** El vínculo nombra la revisión del plan anterior a la primera ejecución.
 * No mueve la fecha del plan ni copia el plan al diario. */
export const preMarketTradeLinks = pgTable(
  "pre_market_trade_links",
  {
    linkId: uuid("link_id").primaryKey(),
    accountKey: bytes("account_key")
      .notNull()
      .references(() => schwabAccounts.accountKey),
    ideaId: uuid("idea_id").notNull(),
    planRevisionId: uuid("plan_revision_id")
      .notNull()
      .references(() => preMarketIdeas.revisionId),
    tradeKey: varchar("trade_key", { length: 80 }).notNull(),
    openedAt: instant("opened_at").notNull(),
    linkedAt: instant("linked_at").notNull(),
  },
  (table) => [
    uniqueIndex("pre_market_trade_links_idea_uidx").on(
      table.accountKey,
      table.ideaId,
    ),
    uniqueIndex("pre_market_trade_links_trade_uidx").on(
      table.accountKey,
      table.tradeKey,
    ),
    check(
      "pre_market_trade_links_trade_key_check",
      sql`${table.tradeKey} ~ '^schwab:[0-9]{1,32}:[0-9]{1,32}(:before)?$'`,
    ),
    check(
      "pre_market_trade_links_timeline_check",
      sql`${table.linkedAt} >= ${table.openedAt}`,
    ),
  ],
);

/**
 * Las estrategias del screener de Finviz (`F11-13`) como revisiones
 * append-only. Guarda la consulta del link —vista, señal y `f` canónico— con
 * el catálogo que la validó; no hay URL ni datos de Finviz. No depende de la
 * cuenta: el screener existe aunque Schwab esté desconectado.
 */
export const finvizScreenerStrategies = pgTable(
  "finviz_screener_strategies",
  {
    revisionId: uuid("revision_id").primaryKey(),
    strategyId: uuid("strategy_id").notNull(),
    revision: integer("revision").notNull(),
    version: varchar("version", { length: 64 }).notNull(),
    catalogVersion: varchar("catalog_version", { length: 64 }).notNull(),
    name: varchar("name", { length: 80 }).notNull(),
    view: varchar("view", { length: 3 }).notNull(),
    signal: varchar("signal", { length: 48 }),
    filters: text("filters").notNull(),
    status: varchar("status", { length: 16 }).notNull(),
    recordedAt: instant("recorded_at").notNull(),
    supersededAt: instant("superseded_at"),
  },
  (table) => [
    uniqueIndex("finviz_screener_strategies_revision_uidx").on(
      table.strategyId,
      table.revision,
    ),
    uniqueIndex("finviz_screener_strategies_current_uidx")
      .on(table.strategyId)
      .where(sql`${table.supersededAt} is null`),
    uniqueIndex("finviz_screener_strategies_name_uidx")
      .on(sql`lower(${table.name})`)
      .where(sql`${table.supersededAt} is null and ${table.status} = 'active'`),
    check(
      "finviz_screener_strategies_revision_check",
      sql`${table.revision} >= 1`,
    ),
    check(
      "finviz_screener_strategies_name_check",
      sql`char_length(${table.name}) between 1 and 80 and ${table.name} = btrim(${table.name})`,
    ),
    check(
      "finviz_screener_strategies_query_check",
      sql`${table.view} ~ '^[0-9]{3}$' and (${table.signal} is null or ${table.signal} ~ '^[a-z][a-z0-9_]{1,47}$') and ${table.filters} ~ '^([a-z][a-z0-9_]*_[a-z0-9._-]+(,[a-z][a-z0-9_]*_[a-z0-9._-]+)*)?$' and char_length(${table.filters}) <= 4000`,
    ),
    check(
      "finviz_screener_strategies_status_check",
      sql`${table.status} in ('active', 'archived')`,
    ),
    check(
      "finviz_screener_strategies_superseded_check",
      sql`${table.supersededAt} is null or ${table.supersededAt} >= ${table.recordedAt}`,
    ),
  ],
);

/**
 * Patrimonio (`F16-02`, ADR 0093). Un titular es un dato, no un usuario: su
 * nombre, la moneda en la que opera y si dejó que el asistente lea lo suyo. La
 * cuenta de IOL se identifica por un HMAC (`iol-account-key-1.0.0`).
 */
export const wealthHolders = pgTable(
  "wealth_holders",
  {
    holderId: uuid("holder_id").primaryKey(),
    name: varchar("name", { length: 40 }).notNull(),
    operatingCurrency: varchar("operating_currency", { length: 3 }).notNull(),
    assistantAllowed: boolean("assistant_allowed").notNull(),
    /** Del usuario de la API. Nula hasta el primer ingreso; después no cambia. */
    accountKey: bytes("account_key"),
    /** Del número de cliente que informa el MCP (`iol-client-key-1.0.0`). */
    clientKey: bytes("client_key"),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("wealth_holders_name_uidx").on(sql`lower(${table.name})`),
    uniqueIndex("wealth_holders_account_uidx").on(table.accountKey),
    uniqueIndex("wealth_holders_client_uidx").on(table.clientKey),
    check(
      "wealth_holders_name_check",
      sql`char_length(${table.name}) between 1 and 40 and ${table.name} = btrim(${table.name})`,
    ),
    check(
      "wealth_holders_currency_check",
      sql`${table.operatingCurrency} in ('ARS', 'USD')`,
    ),
    check(
      "wealth_holders_account_check",
      sql`${table.accountKey} is null or octet_length(${table.accountKey}) = 32`,
    ),
    check(
      "wealth_holders_client_check",
      sql`${table.clientKey} is null or octet_length(${table.clientKey}) = 32`,
    ),
    // El permiso se da al conectar: sin cuenta no hay quien lo haya dado.
    check(
      "wealth_holders_assistant_check",
      sql`not ${table.assistantAllowed} or ${table.accountKey} is not null or ${table.clientKey} is not null`,
    ),
    check(
      "wealth_holders_timeline_check",
      sql`${table.updatedAt} >= ${table.createdAt}`,
    ),
  ],
);

/**
 * Las conexiones de un titular con IOL: una por puerta (`mcp` para la cuenta,
 * `api` para la renta fija), en sobres AES-256-GCM atados a él y a la puerta
 * (`iol-token-envelope-1.0.0`). Se van con el titular.
 */
export const wealthIolConnections = pgTable(
  "wealth_iol_connections",
  {
    holderId: uuid("holder_id")
      .notNull()
      .references(() => wealthHolders.holderId, { onDelete: "cascade" }),
    door: varchar("door", { length: 8 }).notNull(),
    /** El cliente OAuth registrado al autorizar; sólo por el MCP. */
    clientId: varchar("client_id", { length: 128 }),
    accessEnvelope: bytes("access_envelope").notNull(),
    accessExpiresAt: instant("access_expires_at").notNull(),
    refreshEnvelope: bytes("refresh_envelope").notNull(),
    /** Nulo por el MCP: IOL no dice cuándo vence. */
    refreshExpiresAt: instant("refresh_expires_at"),
    envelopeVersion: varchar("envelope_version", { length: 64 }).notNull(),
    /** Cambia en cada escritura: IOL rota el refresh token en cada uso. */
    tokenVersion: uuid("token_version").notNull(),
    authorizedAt: instant("authorized_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
    refreshClaimedUntil: instant("refresh_claimed_until"),
    /** Desde cuándo IOL no acepta estos tokens; sólo un login lo limpia. */
    rejectedAt: instant("rejected_at"),
  },
  (table) => [
    primaryKey({
      name: "wealth_iol_connections_pk",
      columns: [table.holderId, table.door],
    }),
    check(
      "wealth_iol_connections_door_check",
      sql`(${table.door} = 'mcp' and ${table.clientId} is not null and ${table.refreshExpiresAt} is null) or (${table.door} = 'api' and ${table.clientId} is null and ${table.refreshExpiresAt} is not null)`,
    ),
    check(
      "wealth_iol_connections_lifetime_check",
      sql`${table.refreshExpiresAt} is null or ${table.refreshExpiresAt} > ${table.authorizedAt}`,
    ),
    check(
      "wealth_iol_connections_timeline_check",
      sql`${table.updatedAt} >= ${table.authorizedAt}`,
    ),
  ],
);

/**
 * Una autorización en curso en la página de IOL: diez minutos y un solo uso. El
 * `state` va por su SHA-256 y el verificador de PKCE, sellado.
 */
export const wealthIolAuthorizations = pgTable(
  "wealth_iol_authorizations",
  {
    stateHash: bytes("state_hash").primaryKey(),
    holderId: uuid("holder_id")
      .notNull()
      .references(() => wealthHolders.holderId, { onDelete: "cascade" }),
    clientId: varchar("client_id", { length: 128 }).notNull(),
    verifierEnvelope: bytes("verifier_envelope").notNull(),
    assistantAllowed: boolean("assistant_allowed").notNull(),
    createdAt: instant("created_at").notNull(),
    expiresAt: instant("expires_at").notNull(),
  },
  (table) => [
    check(
      "wealth_iol_authorizations_hash_check",
      sql`octet_length(${table.stateHash}) = 32`,
    ),
    check(
      "wealth_iol_authorizations_lifetime_check",
      sql`${table.expiresAt} > ${table.createdAt}`,
    ),
  ],
);

/** Registro de la conexión de cada titular (`TM-16`); se va con él. */
export const wealthConnectionEvents = pgTable(
  "wealth_connection_events",
  {
    eventId: uuid("event_id").primaryKey(),
    holderId: uuid("holder_id")
      .notNull()
      .references(() => wealthHolders.holderId, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 24 }).notNull(),
    code: varchar("code", { length: 64 }).notNull(),
    occurredAt: instant("occurred_at").notNull(),
  },
  (table) => [
    index("wealth_connection_events_holder_idx").on(
      table.holderId,
      table.occurredAt,
    ),
    check(
      "wealth_connection_events_kind_check",
      sql`${table.kind} in ('connected', 'login_failed', 'access_refreshed', 'refresh_failed', 'disconnected', 'assistant_revoked')`,
    ),
    check(
      "wealth_connection_events_code_check",
      sql`${table.code} ~ '^[a-z0-9_:.-]{1,64}$'`,
    ),
  ],
);

/**
 * Constancia de que un titular se borró. No dice de quién era: ni nombre, ni ID,
 * ni cuenta.
 */
export const wealthHolderDeletions = pgTable("wealth_holder_deletions", {
  deletionId: uuid("deletion_id").primaryKey(),
  deletedAt: instant("deleted_at").notNull(),
});

/**
 * La foto de una cuenta de IOL: una por titular y día (`F16-03`, ADR 0093). La
 * última del día reemplaza a la anterior. Lleva los datos ya leídos, nunca la
 * respuesta.
 */
export const wealthAccountSnapshots = pgTable(
  "wealth_account_snapshots",
  {
    holderId: uuid("holder_id")
      .notNull()
      .references(() => wealthHolders.holderId, { onDelete: "cascade" }),
    capturedOn: date("captured_on", { mode: "string" }).notNull(),
    capturedAt: instant("captured_at").notNull(),
    balances: jsonb("balances").notNull(),
    positions: jsonb("positions").notNull(),
    reportedPositionsArs: numeric("reported_positions_ars", {
      mode: "string",
    }).notNull(),
    performance: jsonb("performance"),
    parserVersion: varchar("parser_version", { length: 64 }).notNull(),
  },
  (table) => [
    primaryKey({
      name: "wealth_account_snapshots_pk",
      columns: [table.holderId, table.capturedOn],
    }),
    check(
      "wealth_account_snapshots_shape_check",
      sql`jsonb_typeof(${table.balances}) = 'object' and jsonb_typeof(${table.positions}) = 'array'`,
    ),
  ],
);

/** El patrimonio de cada día como lo publica IOL, con su MEP y sus aportes. */
export const wealthAccountDays = pgTable(
  "wealth_account_days",
  {
    holderId: uuid("holder_id")
      .notNull()
      .references(() => wealthHolders.holderId, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    equityArs: numeric("equity_ars", { mode: "string" }).notNull(),
    equityMep: numeric("equity_mep", { mode: "string" }).notNull(),
    equityCcl: numeric("equity_ccl", { mode: "string" }).notNull(),
    mep: numeric("mep", { mode: "string" }).notNull(),
    ccl: numeric("ccl", { mode: "string" }).notNull(),
    depositsArs: numeric("deposits_ars", { mode: "string" }).notNull(),
    depositsUsd: numeric("deposits_usd", { mode: "string" }).notNull(),
    withdrawalsArs: numeric("withdrawals_ars", { mode: "string" }).notNull(),
    withdrawalsUsd: numeric("withdrawals_usd", { mode: "string" }).notNull(),
    pledged: boolean("pledged").notNull(),
    recordedAt: instant("recorded_at").notNull(),
  },
  (table) => [
    primaryKey({
      name: "wealth_account_days_pk",
      columns: [table.holderId, table.day],
    }),
  ],
);

/** Movimientos y operaciones: cadenas de revisiones, nunca un cambio en el lugar. */
export const wealthMovements = pgTable(
  "wealth_movements",
  {
    revisionId: uuid("revision_id").primaryKey(),
    holderId: uuid("holder_id")
      .notNull()
      .references(() => wealthHolders.holderId, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 16 }).notNull(),
    externalId: varchar("external_id", { length: 64 }).notNull(),
    revision: integer("revision").notNull(),
    state: varchar("state", { length: 16 }).notNull(),
    movedOn: date("moved_on", { mode: "string" }).notNull(),
    movement: jsonb("movement").notNull(),
    contentHash: varchar("content_hash", { length: 64 }).notNull(),
    recordedAt: instant("recorded_at").notNull(),
    supersededAt: instant("superseded_at"),
  },
  (table) => [
    uniqueIndex("wealth_movements_revision_uidx").on(
      table.holderId,
      table.kind,
      table.externalId,
      table.revision,
    ),
    uniqueIndex("wealth_movements_current_uidx")
      .on(table.holderId, table.kind, table.externalId)
      .where(sql`${table.supersededAt} is null`),
    index("wealth_movements_moved_idx").on(table.holderId, table.movedOn),
    check(
      "wealth_movements_kind_check",
      sql`${table.kind} in ('activity', 'operation')`,
    ),
    check(
      "wealth_movements_state_check",
      sql`${table.state} in ('recorded', 'withdrawn')`,
    ),
    check("wealth_movements_revision_check", sql`${table.revision} >= 1`),
    check(
      "wealth_movements_hash_check",
      sql`${table.contentHash} ~ '^[0-9a-f]{64}$'`,
    ),
    check(
      "wealth_movements_superseded_check",
      sql`${table.supersededAt} is null or ${table.supersededAt} >= ${table.recordedAt}`,
    ),
  ],
);

/** Quién está leyendo cada cuenta y hasta dónde se verificaron sus movimientos. */
export const wealthAccountSync = pgTable(
  "wealth_account_sync",
  {
    holderId: uuid("holder_id")
      .primaryKey()
      .references(() => wealthHolders.holderId, { onDelete: "cascade" }),
    claimedUntil: instant("claimed_until"),
    movementsFrom: date("movements_from", { mode: "string" }),
    movementsThrough: date("movements_through", { mode: "string" }),
  },
  (table) => [
    check(
      "wealth_account_sync_window_check",
      sql`(${table.movementsFrom} is null) = (${table.movementsThrough} is null) and (${table.movementsFrom} is null or ${table.movementsThrough} >= ${table.movementsFrom})`,
    ),
  ],
);

/** Log append-only de cada lectura de IOL (`TM-16`); se va con el titular. */
export const wealthSyncRuns = pgTable(
  "wealth_sync_runs",
  {
    runId: uuid("run_id").primaryKey(),
    holderId: uuid("holder_id")
      .notNull()
      .references(() => wealthHolders.holderId, { onDelete: "cascade" }),
    part: varchar("part", { length: 16 }).notNull(),
    startedAt: instant("started_at").notNull(),
    finishedAt: instant("finished_at").notNull(),
    requests: integer("requests").notNull(),
    status: varchar("status", { length: 16 }).notNull(),
    code: varchar("code", { length: 64 }),
    parserVersion: varchar("parser_version", { length: 64 }).notNull(),
  },
  (table) => [
    index("wealth_sync_runs_latest_idx").on(
      table.holderId,
      table.part,
      table.finishedAt,
    ),
    check(
      "wealth_sync_runs_part_check",
      sql`${table.part} in ('account', 'history', 'movements', 'sheets', 'panel', 'funds', 'repos', 'issuers')`,
    ),
    check(
      "wealth_sync_runs_status_check",
      sql`${table.status} in ('succeeded', 'failed', 'quarantined')`,
    ),
    check(
      "wealth_sync_runs_code_check",
      sql`(${table.status} = 'succeeded') = (${table.code} is null) and (${table.code} is null or ${table.code} ~ '^[a-z0-9_:.-]{1,64}$')`,
    ),
    check(
      "wealth_sync_runs_timeline_check",
      sql`${table.finishedAt} >= ${table.startedAt} and ${table.requests} >= 0`,
    ),
  ],
);

/**
 * La ficha de cada emisión de renta fija. Es dato de mercado: no dice quién la
 * tiene, así que no se borra con un titular.
 */
export const wealthInstrumentSheets = pgTable("wealth_instrument_sheets", {
  symbol: varchar("symbol", { length: 64 }).primaryKey(),
  /** Nula si IOL no publica ficha. */
  sheet: jsonb("sheet"),
  checkedAt: instant("checked_at").notNull(),
  parserVersion: varchar("parser_version", { length: 64 }).notNull(),
});

/**
 * El panel de renta fija de IOL, una fila por especie y rueda (`F16-04`). Durante
 * la rueda se pisa; una lectura posterior al cierre queda fija. No dice quién tiene nada, así que no se borra con un titular.
 */
export const wealthFixedIncomeQuotes = pgTable(
  "wealth_fixed_income_quotes",
  {
    symbol: varchar("symbol", { length: 32 }).notNull(),
    session: date("session", { mode: "string" }).notNull(),
    panel: varchar("panel", { length: 8 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    currency: varchar("currency", { length: 16 }).notNull(),
    last: numeric("last", { mode: "string" }),
    /** Nominales operados en la rueda. */
    volume: numeric("volume", { mode: "string" }),
    bid: numeric("bid", { mode: "string" }),
    bidSize: numeric("bid_size", { mode: "string" }),
    ask: numeric("ask", { mode: "string" }),
    askSize: numeric("ask_size", { mode: "string" }),
    capturedAt: instant("captured_at").notNull(),
    parserVersion: varchar("parser_version", { length: 64 }).notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.session, table.symbol],
      name: "wealth_fixed_income_quotes_pk",
    }),
    check(
      "wealth_fixed_income_quotes_panel_check",
      sql`${table.panel} in ('notes', 'bonds', 'bills')`,
    ),
    check(
      "wealth_fixed_income_quotes_price_check",
      sql`(${table.last} is null or ${table.last} > 0) and (${table.bid} is null or ${table.bid} > 0) and (${table.ask} is null or ${table.ask} > 0) and (${table.volume} is null or ${table.volume} >= 0)`,
    ),
  ],
);

/**
 * Los fondos de IOL en la planilla de CAFCI (`cafci-daily-sheet-1.0.0`, `F16-08`):
 * una fila por clase y día. Es un dato del mercado, no de un titular.
 */
export const wealthFundQuotes = pgTable(
  "wealth_fund_quotes",
  {
    code: varchar("code", { length: 8 }).notNull(),
    on: date("on", { mode: "string" }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    kind: varchar("kind", { length: 16 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    shareValue: numeric("share_value", { mode: "string" }).notNull(),
    monthChange: numeric("month_change", { mode: "string" }),
    monthFrom: date("month_from", { mode: "string" }),
    redemptionDays: integer("redemption_days").notNull(),
    annualCost: numeric("annual_cost", { mode: "string" }).notNull(),
    tradingCost: numeric("trading_cost", { mode: "string" }).notNull(),
    rating: varchar("rating", { length: 32 }),
    minimum: numeric("minimum", { mode: "string" }),
    capturedAt: instant("captured_at").notNull(),
    parserVersion: varchar("parser_version", { length: 64 }).notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.code, table.on],
      name: "wealth_fund_quotes_pk",
    }),
    check(
      "wealth_fund_quotes_kind_check",
      sql`${table.kind} in ('money_market', 'fixed_income', 'mixed', 'other') and ${table.currency} in ('ARS', 'USD')`,
    ),
    check(
      "wealth_fund_quotes_value_check",
      sql`${table.shareValue} > 0 and ${table.redemptionDays} >= 0 and ${table.annualCost} >= 0 and ${table.tradingCost} >= 0 and (${table.monthChange} is null) = (${table.monthFrom} is null)`,
    ),
  ],
);

/** La última tasa colocadora leída para cada vencimiento (`F16-08`). */
export const wealthRepoRates = pgTable(
  "wealth_repo_rates",
  {
    currency: varchar("currency", { length: 3 }).notNull(),
    dueOn: date("due_on", { mode: "string" }).notNull(),
    days: integer("days").notNull(),
    /** TNA en %; nula si IOL no la informó. */
    rate: numeric("rate", { mode: "string" }),
    capturedAt: instant("captured_at").notNull(),
    parserVersion: varchar("parser_version", { length: 64 }).notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.currency, table.dueOn],
      name: "wealth_repo_rates_pk",
    }),
    check(
      "wealth_repo_rates_value_check",
      sql`${table.currency} in ('ARS', 'USD') and ${table.days} > 0 and (${table.rate} is null or ${table.rate} > 0)`,
    ),
  ],
);

/** La última lectura de cada emisor declarado (`F16-06`): tampoco es de nadie. */
export const wealthIssuerChecks = pgTable(
  "wealth_issuer_checks",
  {
    cuit: varchar("cuit", { length: 11 }).primaryKey(),
    checkedAt: instant("checked_at").notNull(),
    code: varchar("code", { length: 64 }),
    misdated: integer("misdated").notNull(),
    parserVersion: varchar("parser_version", { length: 64 }).notNull(),
  },
  (table) => [
    check(
      "wealth_issuer_checks_shape_check",
      sql`${table.cuit} ~ '^[0-9]{11}$' and ${table.misdated} >= 0`,
    ),
  ],
);

/**
 * Los balances de la CNV (`cnv-statements-1.0.0`), en la unidad en que los presentó
 * el emisor. Una rectificación es otra fila: vale la de número más alto.
 */
export const wealthIssuerStatements = pgTable(
  "wealth_issuer_statements",
  {
    cuit: varchar("cuit", { length: 11 }).notNull(),
    number: integer("number").notNull(),
    filingId: uuid("filing_id").notNull(),
    closedOn: date("closed_on", { mode: "string" }).notNull(),
    scope: varchar("scope", { length: 16 }).notNull(),
    annual: boolean("annual").notNull(),
    /** Pesos por unidad; nula si la que declaró no es creíble. */
    unit: integer("unit"),
    assets: numeric("assets", { mode: "string" }).notNull(),
    equity: numeric("equity", { mode: "string" }).notNull(),
    cash: numeric("cash", { mode: "string" }),
    debtShort: numeric("debt_short", { mode: "string" }),
    debtLong: numeric("debt_long", { mode: "string" }),
    operatingResult: numeric("operating_result", { mode: "string" }),
    ebitda: numeric("ebitda", { mode: "string" }),
    financialCosts: numeric("financial_costs", { mode: "string" }),
    recordedAt: instant("recorded_at").notNull(),
    parserVersion: varchar("parser_version", { length: 64 }).notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.cuit, table.number],
      name: "wealth_issuer_statements_pk",
    }),
    check(
      "wealth_issuer_statements_shape_check",
      sql`${table.scope} in ('consolidated', 'individual') and (${table.unit} is null or ${table.unit} in (1, 1000, 1000000)) and ${table.assets} > 0 and (${table.financialCosts} is null or ${table.financialCosts} >= 0)`,
    ),
  ],
);

/** Cada calificación de emisor leída en FIX (`fix-rating-1.0.0`), por su fecha. */
export const wealthIssuerRatings = pgTable(
  "wealth_issuer_ratings",
  {
    cuit: varchar("cuit", { length: 11 }).notNull(),
    on: date("on", { mode: "string" }).notNull(),
    rating: varchar("rating", { length: 16 }).notNull(),
    outlook: varchar("outlook", { length: 40 }),
    recordedAt: instant("recorded_at").notNull(),
    parserVersion: varchar("parser_version", { length: 64 }).notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.cuit, table.on],
      name: "wealth_issuer_ratings_pk",
    }),
  ],
);

/** Lo que ya se avisó por Telegram (`F16-10`): el hecho va como hash. */
export const wealthAlerts = pgTable(
  "wealth_alerts",
  {
    keyHash: varchar("key_hash", { length: 64 }).primaryKey(),
    kind: varchar("kind", { length: 16 }).notNull(),
    notifiedAt: instant("notified_at").notNull(),
  },
  (table) => [
    check(
      "wealth_alerts_shape_check",
      sql`${table.keyHash} ~ '^[0-9a-f]{64}$' and ${table.kind} in ('late_payment', 'limit', 'connection', 'idle_cash')`,
    ),
  ],
);

/**
 * Lo que el agente del owner pidió validar en IOL (`F16-13`). Se anota antes de
 * llamar y se cierra una vez; el enlace de confirmación nunca se guarda.
 */
export const wealthOrderRequests = pgTable(
  "wealth_order_requests",
  {
    requestId: uuid("request_id").primaryKey(),
    holderId: uuid("holder_id")
      .notNull()
      .references(() => wealthHolders.holderId, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 20 }).notNull(),
    payload: jsonb("payload").notNull(),
    status: varchar("status", { length: 20 }).notNull(),
    code: varchar("code", { length: 64 }),
    requestedAt: instant("requested_at").notNull(),
    answeredAt: instant("answered_at"),
    linkExpiresAt: instant("link_expires_at"),
  },
  (table) => [
    index("wealth_order_requests_holder_idx").on(
      table.holderId,
      table.requestedAt,
    ),
    check(
      "wealth_order_requests_kind_check",
      sql`${table.kind} in ('order', 'repo', 'fund_subscription', 'fund_redemption') and jsonb_typeof(${table.payload}) = 'object'`,
    ),
    check(
      "wealth_order_requests_status_check",
      sql`${table.status} in ('asked', 'link_sent', 'rejected', 'needs_declaration', 'failed') and (${table.status} = 'asked') = (${table.answeredAt} is null) and (${table.status} = 'link_sent') = (${table.linkExpiresAt} is not null) and (${table.status} <> 'failed' or ${table.code} is not null)`,
    ),
    check(
      "wealth_order_requests_timeline_check",
      sql`${table.answeredAt} is null or ${table.answeredAt} >= ${table.requestedAt}`,
    ),
  ],
);

/**
 * Ahorros personales en Balanz (`F17-02`, ADR 0094): la última lectura de cada día.
 * Aparte de las cuentas de IOL y de Schwab; la cuenta es un HMAC, nunca su número.
 */
export const savingsSnapshots = pgTable(
  "savings_snapshots",
  {
    on: date("on").primaryKey(),
    accountKey: varchar("account_key", { length: 64 }).notNull(),
    capturedAt: instant("captured_at").notNull(),
    recordedAt: instant("recorded_at").notNull(),
    reading: jsonb("reading").notNull(),
  },
  (table) => [
    check(
      "savings_snapshots_shape_check",
      sql`${table.accountKey} ~ '^[0-9a-f]{64}$' and jsonb_typeof(${table.reading}) = 'object'`,
    ),
  ],
);

/**
 * El valor de cada cierre de la cuenta de Balanz y lo que entró menos lo que salió ese
 * día, en dólares (`F17-03`, ADR 0094). `net_usd` nulo: no se pudo saber.
 */
export const savingsDays = pgTable("savings_days", {
  on: date("on").primaryKey(),
  valueUsd: numeric("value_usd").notNull(),
  netUsd: numeric("net_usd"),
  recordedAt: instant("recorded_at").notNull(),
});

/** Cada movimiento de Balanz una sola vez; uno que dejó de venir queda retirado. */
export const savingsMovements = pgTable(
  "savings_movements",
  {
    /** SHA-256 de su contenido y su orden entre los iguales. */
    key: varchar("key", { length: 64 }).primaryKey(),
    tradedOn: date("traded_on").notNull(),
    movement: jsonb("movement").notNull(),
    recordedAt: instant("recorded_at").notNull(),
    withdrawnAt: instant("withdrawn_at"),
  },
  (table) => [
    check(
      "savings_movements_shape_check",
      sql`${table.key} ~ '^[0-9a-f]{64}$' and jsonb_typeof(${table.movement}) = 'object'`,
    ),
  ],
);

/** De qué cuenta es la historia y qué días de movimientos se leyeron. Una sola fila. */
export const savingsHistory = pgTable(
  "savings_history",
  {
    accountKey: varchar("account_key", { length: 64 }).primaryKey(),
    movementsFrom: date("movements_from"),
    movementsTo: date("movements_to"),
    movementsReadAt: instant("movements_read_at"),
  },
  (table) => [
    check(
      "savings_history_shape_check",
      sql`${table.accountKey} ~ '^[0-9a-f]{64}$' and (${table.movementsFrom} is null) = (${table.movementsTo} is null) and (${table.movementsFrom} is null) = (${table.movementsReadAt} is null) and (${table.movementsFrom} is null or ${table.movementsFrom} <= ${table.movementsTo})`,
    ),
  ],
);
