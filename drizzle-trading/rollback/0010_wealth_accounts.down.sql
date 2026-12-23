-- Manual rollback for drizzle-trading/0010_wealth_accounts.sql.
-- It drops everything read from the IOL accounts: daily snapshots, the equity
-- history, movements with their revisions, sync runs and instrument sheets. The
-- holders and their connections (0009) stay. IOL gives back about one year of
-- equity history, so older days are lost for good.
DROP TABLE IF EXISTS "wealth_instrument_sheets";--> statement-breakpoint
DROP TABLE IF EXISTS "wealth_sync_runs";--> statement-breakpoint
DROP TABLE IF EXISTS "wealth_account_sync";--> statement-breakpoint
DROP TABLE IF EXISTS "wealth_movements";--> statement-breakpoint
DROP TABLE IF EXISTS "wealth_account_days";--> statement-breakpoint
DROP TABLE IF EXISTS "wealth_account_snapshots";
--
-- To re-apply 0010 afterwards, delete its row from drizzle.__drizzle_migrations
-- (created_at = 1798039779599).
