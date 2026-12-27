import "server-only";

import { randomUUID } from "node:crypto";

import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lt,
  lte,
  or,
  sql,
} from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import type {
  WealthAccountState,
  WealthAccountStore,
  WealthSyncRun,
  WealthWrite,
} from "@/modules/wealth/application/wealth-account-store";
import { closedAt } from "@/modules/wealth/domain/byma-settlement";
import {
  CAFCI_PARSER_VERSION,
  type FundKind,
} from "@/modules/wealth/domain/cafci-funds";
import {
  CNV_PARSER_VERSION,
  type CnvStatement,
} from "@/modules/wealth/domain/cnv-statements";
import {
  FIX_PARSER_VERSION,
  type IssuerRating,
} from "@/modules/wealth/domain/fix-rating";
import type { FixedIncomePanel } from "@/modules/wealth/domain/fixed-income-catalog";
import type { CashCurrency } from "@/modules/wealth/domain/idle-cash";
import type { IolAccountDay } from "@/modules/wealth/domain/iol-account";
import {
  IOL_SHEET_PARSER_VERSION,
  type IolInstrumentSheet,
} from "@/modules/wealth/domain/iol-instrument-sheet";
import { IOL_PANEL_PARSER_VERSION } from "@/modules/wealth/domain/iol-panel";
import {
  IOL_MCP_PARSER_VERSION,
  IOL_MCP_REPO_PARSER_VERSION,
} from "@/modules/wealth/domain/iol-mcp";
import type {
  IolMovement,
  StoredMovement,
} from "@/modules/wealth/domain/iol-movements";
import type { WealthPart } from "@/modules/wealth/domain/wealth-freshness";
import type { HoldingSpan } from "@/modules/wealth/domain/holding-history";
import type { AccountSnapshot } from "@/modules/wealth/domain/wealth-portfolio";

import * as schema from "./schema";

type Database = PostgresJsDatabase<typeof schema>;
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

const snapshots = schema.wealthAccountSnapshots;
const days = schema.wealthAccountDays;
const movements = schema.wealthMovements;
const sync = schema.wealthAccountSync;
const runs = schema.wealthSyncRuns;
const sheets = schema.wealthInstrumentSheets;
const quotes = schema.wealthFixedIncomeQuotes;
const fundQuotes = schema.wealthFundQuotes;
const repoRates = schema.wealthRepoRates;
const issuerChecks = schema.wealthIssuerChecks;
const issuerStatements = schema.wealthIssuerStatements;
const issuerRatings = schema.wealthIssuerRatings;
/** Cambia si cambia cualquiera de los dos parsers: el emisor se vuelve a leer. */
const ISSUER_PARSERS = `${CNV_PARSER_VERSION}+${FIX_PARSER_VERSION}`;

/** La base de trading corre con una conexión: de a mil filas por sentencia. */
const BATCH = 500;
function batches<T>(rows: readonly T[]): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < rows.length; index += BATCH) {
    result.push(rows.slice(index, index + BATCH));
  }
  return result;
}

function toDay(row: typeof days.$inferSelect): IolAccountDay {
  return {
    date: row.day,
    equityArs: row.equityArs,
    equityMep: row.equityMep,
    equityCcl: row.equityCcl,
    mep: row.mep,
    ccl: row.ccl,
    depositsArs: row.depositsArs,
    depositsUsd: row.depositsUsd,
    withdrawalsArs: row.withdrawalsArs,
    withdrawalsUsd: row.withdrawalsUsd,
    pledged: row.pledged,
  };
}

function toSnapshot(row: typeof snapshots.$inferSelect): AccountSnapshot {
  return {
    on: row.capturedOn,
    capturedAt: row.capturedAt.toISOString(),
    balances: row.balances as AccountSnapshot["balances"],
    positions: row.positions as AccountSnapshot["positions"],
    reportedPositionsArs: row.reportedPositionsArs,
    performance: row.performance as AccountSnapshot["performance"],
  };
}

const runValues = (holderId: string, run: WealthSyncRun) => ({
  runId: run.runId,
  holderId,
  part: run.part,
  startedAt: new Date(run.startedAt),
  finishedAt: new Date(run.finishedAt),
  requests: run.requests,
  status: run.status,
  code: run.code,
  parserVersion: run.parserVersion,
});

class ClaimLost extends Error {}

/**
 * Lo leído de cada cuenta de IOL en la base de las cuentas (`F16-03`). El reclamo
 * es una sentencia condicionada y la escritura, una transacción corta que nunca
 * llama a IOL.
 */
export function createPostgresWealthAccountStore(
  database: Database,
): WealthAccountStore {
  const write = async (
    tx: Transaction,
    holderId: string,
    at: Date,
    data: WealthWrite,
  ): Promise<void> => {
    switch (data.part) {
      case "account": {
        const { snapshot } = data;
        const values = {
          capturedAt: new Date(snapshot.capturedAt),
          balances: snapshot.balances,
          positions: snapshot.positions,
          reportedPositionsArs: snapshot.reportedPositionsArs,
          performance: snapshot.performance,
          parserVersion: IOL_MCP_PARSER_VERSION,
        };
        await tx
          .insert(snapshots)
          .values({ holderId, capturedOn: snapshot.on, ...values })
          .onConflictDoUpdate({
            target: [snapshots.holderId, snapshots.capturedOn],
            set: values,
          });
        return;
      }
      case "history":
        for (const rows of batches(data.days)) {
          await tx
            .insert(days)
            .values(
              rows.map(({ date: day, ...row }) => ({
                holderId,
                day,
                ...row,
                recordedAt: at,
              })),
            )
            .onConflictDoUpdate({
              target: [days.holderId, days.day],
              set: {
                equityArs: sql`excluded.equity_ars`,
                equityMep: sql`excluded.equity_mep`,
                equityCcl: sql`excluded.equity_ccl`,
                mep: sql`excluded.mep`,
                ccl: sql`excluded.ccl`,
                depositsArs: sql`excluded.deposits_ars`,
                depositsUsd: sql`excluded.deposits_usd`,
                withdrawalsArs: sql`excluded.withdrawals_ars`,
                withdrawalsUsd: sql`excluded.withdrawals_usd`,
                pledged: sql`excluded.pledged`,
                recordedAt: at,
              },
            });
        }
        return;
      case "movements": {
        for (const { movement, revision } of data.revisions) {
          if (revision === 1) continue;
          const superseded = await tx
            .update(movements)
            .set({ supersededAt: at })
            .where(
              and(
                eq(movements.holderId, holderId),
                eq(movements.kind, movement.kind),
                eq(movements.externalId, movement.externalId),
                eq(movements.revision, revision - 1),
                isNull(movements.supersededAt),
              ),
            )
            .returning({ id: movements.revisionId });
          if (superseded.length !== 1) {
            throw new Error("A revision must follow the current one.");
          }
        }
        for (const rows of batches(data.revisions)) {
          await tx.insert(movements).values(
            rows.map((row) => ({
              revisionId: randomUUID(),
              holderId,
              kind: row.movement.kind,
              externalId: row.movement.externalId,
              revision: row.revision,
              state: row.state,
              movedOn: row.movement.on,
              movement: row.movement,
              contentHash: row.contentHash,
              recordedAt: at,
              supersededAt: null,
            })),
          );
        }
        await tx
          .update(sync)
          .set({
            movementsFrom: data.historyFrom,
            movementsThrough: data.checkedThrough,
          })
          .where(eq(sync.holderId, holderId));
        return;
      }
      case "sheets":
        for (const row of data.sheets) {
          const values = {
            sheet: row.sheet,
            checkedAt: new Date(row.checkedAt),
            parserVersion: IOL_SHEET_PARSER_VERSION,
          };
          await tx
            .insert(sheets)
            .values({ symbol: row.symbol, ...values })
            .onConflictDoUpdate({ target: sheets.symbol, set: values });
        }
        return;
      case "panel":
        for (const rows of batches(data.quotes)) {
          const { session } = rows[0]!;
          await tx
            .insert(quotes)
            .values(
              rows.map(({ bid, ask, capturedAt, ...row }) => ({
                ...row,
                bid: bid?.price ?? null,
                bidSize: bid?.size ?? null,
                ask: ask?.price ?? null,
                askSize: ask?.size ?? null,
                capturedAt: new Date(capturedAt),
                parserVersion: IOL_PANEL_PARSER_VERSION,
              })),
            )
            .onConflictDoUpdate({
              target: [quotes.session, quotes.symbol],
              set: {
                panel: sql`excluded.panel`,
                name: sql`excluded.name`,
                currency: sql`excluded.currency`,
                last: sql`excluded.last`,
                volume: sql`excluded.volume`,
                bid: sql`excluded.bid`,
                bidSize: sql`excluded.bid_size`,
                ask: sql`excluded.ask`,
                askSize: sql`excluded.ask_size`,
                capturedAt: sql`excluded.captured_at`,
                parserVersion: sql`excluded.parser_version`,
              },
              // Un precio de cierre no se pisa: el fin de semana IOL ya no lo trae.
              setWhere: lt(quotes.capturedAt, new Date(closedAt(session))),
            });
        }
        return;
      case "funds":
        if (data.funds.length === 0) return;
        await tx
          .insert(fundQuotes)
          .values(
            data.funds.map((fund) => ({
              ...fund,
              capturedAt: at,
              parserVersion: CAFCI_PARSER_VERSION,
            })),
          )
          .onConflictDoUpdate({
            target: [fundQuotes.code, fundQuotes.on],
            set: {
              name: sql`excluded.name`,
              kind: sql`excluded.kind`,
              currency: sql`excluded.currency`,
              shareValue: sql`excluded.share_value`,
              // La planilla del día siguiente repite la cuotaparte sin variación.
              monthChange: sql`coalesce(excluded.month_change, ${fundQuotes.monthChange})`,
              monthFrom: sql`coalesce(excluded.month_from, ${fundQuotes.monthFrom})`,
              redemptionDays: sql`excluded.redemption_days`,
              annualCost: sql`excluded.annual_cost`,
              tradingCost: sql`excluded.trading_cost`,
              rating: sql`excluded.rating`,
              minimum: sql`excluded.minimum`,
              capturedAt: sql`excluded.captured_at`,
              parserVersion: sql`excluded.parser_version`,
            },
          });
        return;
      case "repos": {
        if (data.rates.length === 0) return;
        await tx
          .insert(repoRates)
          .values(
            data.rates.map((row) => ({
              ...row,
              capturedAt: new Date(row.capturedAt),
              parserVersion: IOL_MCP_REPO_PARSER_VERSION,
            })),
          )
          .onConflictDoUpdate({
            target: [repoRates.currency, repoRates.dueOn],
            set: {
              days: sql`excluded.days`,
              rate: sql`excluded.rate`,
              capturedAt: sql`excluded.captured_at`,
              parserVersion: sql`excluded.parser_version`,
            },
            // Una lectura sin tasa no borra la última que hubo.
            setWhere: sql`excluded.rate is not null or ${repoRates.rate} is null`,
          });
        return;
      }
      case "issuers": {
        const { cuit, checkedAt, code, misdated } = data.check;
        const checked = {
          checkedAt: new Date(checkedAt),
          code,
          misdated,
          parserVersion: ISSUER_PARSERS,
        };
        await tx
          .insert(issuerChecks)
          .values({ cuit, ...checked })
          .onConflictDoUpdate({ target: issuerChecks.cuit, set: checked });
        for (const { id, ...statement } of data.statements) {
          const values = {
            ...statement,
            filingId: id,
            recordedAt: at,
            parserVersion: CNV_PARSER_VERSION,
          };
          await tx
            .insert(issuerStatements)
            .values({ cuit, ...values })
            .onConflictDoUpdate({
              target: [issuerStatements.cuit, issuerStatements.number],
              set: values,
            });
        }
        if (data.rating !== null) {
          const values = {
            ...data.rating,
            recordedAt: at,
            parserVersion: FIX_PARSER_VERSION,
          };
          await tx
            .insert(issuerRatings)
            .values({ cuit, ...values })
            .onConflictDoUpdate({
              target: [issuerRatings.cuit, issuerRatings.on],
              set: values,
            });
        }
      }
    }
  };

  return {
    async listIssuers() {
      const checks = await database
        .select()
        .from(issuerChecks)
        .orderBy(asc(issuerChecks.cuit));
      const statementRows = await database
        .selectDistinctOn([issuerStatements.cuit, issuerStatements.closedOn])
        .from(issuerStatements)
        .orderBy(
          asc(issuerStatements.cuit),
          asc(issuerStatements.closedOn),
          desc(issuerStatements.number),
        );
      const ratingRows = await database
        .select()
        .from(issuerRatings)
        .orderBy(asc(issuerRatings.cuit), asc(issuerRatings.on));
      return checks.map((row) => ({
        check: {
          cuit: row.cuit,
          checkedAt: row.checkedAt.toISOString(),
          code: row.code,
          misdated: row.misdated,
          outdated: row.parserVersion !== ISSUER_PARSERS,
        },
        statements: statementRows
          .filter(({ cuit }) => cuit === row.cuit)
          .map((item): CnvStatement => ({
            id: item.filingId,
            number: item.number,
            closedOn: item.closedOn,
            scope: item.scope as CnvStatement["scope"],
            annual: item.annual,
            unit: item.unit as CnvStatement["unit"],
            assets: item.assets,
            equity: item.equity,
            cash: item.cash,
            debtShort: item.debtShort,
            debtLong: item.debtLong,
            operatingResult: item.operatingResult,
            ebitda: item.ebitda,
            financialCosts: item.financialCosts,
          })),
        ratings: ratingRows
          .filter(({ cuit }) => cuit === row.cuit)
          .map(({ on, rating, outlook }): IssuerRating => ({
            on,
            rating,
            outlook,
          })),
      }));
    },
    async listFundQuotes(from) {
      const rows = await database
        .select()
        .from(fundQuotes)
        .where(gte(fundQuotes.on, from))
        .orderBy(asc(fundQuotes.code), asc(fundQuotes.on));
      return rows.map((row) => ({
        code: row.code,
        name: row.name,
        kind: row.kind as FundKind,
        currency: row.currency as CashCurrency,
        on: row.on,
        shareValue: row.shareValue,
        monthChange: row.monthChange,
        monthFrom: row.monthFrom,
        redemptionDays: row.redemptionDays,
        annualCost: row.annualCost,
        tradingCost: row.tradingCost,
        rating: row.rating,
        minimum: row.minimum,
      }));
    },
    async listRepoRates(from) {
      const rows = await database
        .select()
        .from(repoRates)
        .where(gte(repoRates.dueOn, from))
        .orderBy(asc(repoRates.currency), asc(repoRates.dueOn));
      return rows.map((row) => ({
        currency: row.currency as CashCurrency,
        days: row.days,
        dueOn: row.dueOn,
        rate: row.rate,
        capturedAt: row.capturedAt.toISOString(),
      }));
    },
    async readState(holderId): Promise<WealthAccountState> {
      const [snapshot] = await database
        .select()
        .from(snapshots)
        .where(eq(snapshots.holderId, holderId))
        .orderBy(desc(snapshots.capturedOn))
        .limit(1);
      const [lastDay] = await database
        .select()
        .from(days)
        .where(eq(days.holderId, holderId))
        .orderBy(desc(days.day))
        .limit(1);
      const attempts = await database
        .selectDistinctOn([runs.part], {
          part: runs.part,
          status: runs.status,
          finishedAt: runs.finishedAt,
          code: runs.code,
        })
        .from(runs)
        .where(eq(runs.holderId, holderId))
        .orderBy(runs.part, desc(runs.finishedAt));
      return {
        snapshot: snapshot ? toSnapshot(snapshot) : null,
        lastDay: lastDay ? toDay(lastDay) : null,
        attempts: Object.fromEntries(
          attempts.map((row) => [
            row.part as WealthPart,
            {
              status: row.status as WealthSyncRun["status"],
              finishedAt: row.finishedAt.toISOString(),
              code: row.code,
            },
          ]),
        ),
      };
    },
    async listDays(holderId) {
      const rows = await database
        .select()
        .from(days)
        .where(eq(days.holderId, holderId))
        .orderBy(asc(days.day));
      return rows.map(toDay);
    },
    async claim(holderId, now, until) {
      // `insert … select`: un titular borrado no deja una fila huérfana.
      const rows = await database
        .insert(sync)
        .select(
          database
            .select({
              holderId: schema.wealthHolders.holderId,
              claimedUntil: sql<Date>`${until}::timestamptz`.as(
                "claimed_until",
              ),
              movementsFrom: sql<string | null>`null::date`.as(
                "movements_from",
              ),
              movementsThrough: sql<string | null>`null::date`.as(
                "movements_through",
              ),
            })
            .from(schema.wealthHolders)
            .where(eq(schema.wealthHolders.holderId, holderId)),
        )
        .onConflictDoUpdate({
          target: sync.holderId,
          set: { claimedUntil: new Date(until) },
          setWhere: or(
            isNull(sync.claimedUntil),
            lte(sync.claimedUntil, new Date(now)),
          ),
        })
        .returning({ holderId: sync.holderId });
      return rows.length === 1;
    },
    async complete(holderId, claimedUntil, run, data) {
      try {
        await database.transaction(async (tx) => {
          const released = await tx
            .update(sync)
            .set({ claimedUntil: null })
            .where(
              and(
                eq(sync.holderId, holderId),
                eq(sync.claimedUntil, new Date(claimedUntil)),
              ),
            )
            .returning({ holderId: sync.holderId });
          if (released.length !== 1) throw new ClaimLost();
          await write(tx, holderId, new Date(run.finishedAt), data);
          await tx.insert(runs).values(runValues(holderId, run));
        });
      } catch (error) {
        if (error instanceof ClaimLost) return false;
        throw error;
      }
      return true;
    },
    async fail(holderId, claimedUntil, run) {
      await database.transaction(async (tx) => {
        const [holder] = await tx
          .select({ holderId: schema.wealthHolders.holderId })
          .from(schema.wealthHolders)
          .where(eq(schema.wealthHolders.holderId, holderId))
          .for("key share");
        // Lo borraron mientras se leía: no queda a quién registrarle nada.
        if (holder === undefined) return;
        await tx.insert(runs).values(runValues(holderId, run));
        await tx
          .update(sync)
          .set({ claimedUntil: null })
          .where(
            and(
              eq(sync.holderId, holderId),
              eq(sync.claimedUntil, new Date(claimedUntil)),
            ),
          );
      });
    },
    async readMovementWindow(holderId) {
      const [row] = await database
        .select({ from: sync.movementsFrom, through: sync.movementsThrough })
        .from(sync)
        .where(eq(sync.holderId, holderId));
      return row?.from && row.through
        ? { historyFrom: row.from, checkedThrough: row.through }
        : null;
    },
    async readHoldingHistory(holderId, from) {
      const taken = await database
        .select({ on: snapshots.capturedOn })
        .from(snapshots)
        .where(
          and(
            eq(snapshots.holderId, holderId),
            gte(snapshots.capturedOn, from),
          ),
        )
        .orderBy(snapshots.capturedOn);
      // Los tramos se arman en la base: una foto por día pesa mucho más.
      const spans = await database.execute<HoldingSpan>(sql`
        with photo as (
          select ${snapshots.capturedOn} as day, ${snapshots.positions} as positions,
            row_number() over (order by ${snapshots.capturedOn}) as n
          from ${snapshots}
          where ${snapshots.holderId} = ${holderId} and ${snapshots.capturedOn} >= ${from}
        ), held as (
          select photo.n, photo.day, p->>'symbol' as symbol,
            trim_scale(sum((p->>'quantity')::numeric)) as quantity,
            (array_agg(p))[1] as p
          from photo, jsonb_array_elements(photo.positions) as p
          group by photo.n, photo.day, p->>'symbol'
        ), runs as (
          select *, n - row_number() over (partition by symbol, quantity order by n) as run
          from held
        )
        select symbol, quantity::text as quantity,
          (array_agg(p->>'type' order by n))[1] as "type",
          (array_agg(p->>'assetClass' order by n))[1] as "assetClass",
          (array_agg(p->>'currency' order by n))[1] as "currency",
          (array_agg(p->>'parentSymbol' order by n))[1] as "parentSymbol",
          min(day)::text as "from", max(day)::text as "to"
        from runs group by symbol, quantity, run
        order by min(day), symbol collate "C"`);
      return { days: taken.map(({ on }) => on), spans: [...spans] };
    },
    async listMovements(holderId, from): Promise<StoredMovement[]> {
      const rows = await database
        .select({
          movement: movements.movement,
          revision: movements.revision,
          state: movements.state,
          contentHash: movements.contentHash,
        })
        .from(movements)
        .where(
          and(
            eq(movements.holderId, holderId),
            isNull(movements.supersededAt),
            gte(movements.movedOn, from),
          ),
        )
        .orderBy(
          asc(movements.movedOn),
          asc(movements.kind),
          asc(movements.externalId),
        );
      return rows.map((row) => ({
        movement: row.movement as IolMovement,
        revision: row.revision,
        state: row.state as StoredMovement["state"],
        contentHash: row.contentHash,
      }));
    },
    async listSheets(symbols) {
      if (symbols.length === 0) return [];
      const rows = await database
        .select()
        .from(sheets)
        .where(inArray(sheets.symbol, [...symbols]));
      return rows.map((row) => ({
        symbol: row.symbol,
        sheet: row.sheet as IolInstrumentSheet | null,
        checkedAt: row.checkedAt.toISOString(),
        outdated: row.parserVersion !== IOL_SHEET_PARSER_VERSION,
      }));
    },
    async readQuoteBoard(from) {
      const rows = await database
        .select()
        .from(quotes)
        .where(eq(quotes.session, sql`(select max(session) from ${quotes})`))
        .orderBy(asc(quotes.symbol));
      const activity = await database
        .select({
          symbol: quotes.symbol,
          panel: sql<FixedIncomePanel>`max(${quotes.panel})`,
          amount: sql<number>`sum(${quotes.last} * ${quotes.volume} / 100)::float8`,
          lastTradedOn: sql<string>`max(${quotes.session})::text`,
        })
        .from(quotes)
        .where(
          and(
            gte(quotes.session, from),
            sql`${quotes.last} * ${quotes.volume} > 0`,
          ),
        )
        .groupBy(quotes.symbol)
        .orderBy(asc(quotes.symbol));
      const side = (price: string | null, size: string | null) =>
        price === null ? null : { price, size };
      return {
        quotes: rows.map((row) => ({
          symbol: row.symbol,
          name: row.name,
          currency: row.currency,
          last: row.last,
          volume: row.volume,
          bid: side(row.bid, row.bidSize),
          ask: side(row.ask, row.askSize),
          panel: row.panel as FixedIncomePanel,
          session: row.session,
          capturedAt: row.capturedAt.toISOString(),
        })),
        activity,
      };
    },
  };
}
