-- Manual rollback for drizzle-trading/0012_wealth_fixed_income_quotes.sql.
-- It drops every stored fixed-income price: IOL does not publish that history,
-- so export the table first if it matters. The log of panel reads goes too,
-- because the old check does not admit that part.
DROP TABLE IF EXISTS "wealth_fixed_income_quotes";--> statement-breakpoint
DELETE FROM "wealth_sync_runs" WHERE "part" = 'panel';--> statement-breakpoint
ALTER TABLE "wealth_sync_runs" DROP CONSTRAINT "wealth_sync_runs_part_check";--> statement-breakpoint
ALTER TABLE "wealth_sync_runs" ADD CONSTRAINT "wealth_sync_runs_part_check" CHECK ("part" in ('account', 'history', 'movements', 'sheets'));
--
-- To re-apply 0012 afterwards, delete its row from drizzle.__drizzle_migrations
-- (created_at = 1798295897366).
