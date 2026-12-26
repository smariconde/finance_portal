-- Manual rollback for drizzle-trading/0011_wealth_iol_doors.sql.
-- It drops every MCP connection and pending authorization: each holder has to
-- connect again. The accounts read so far (0010) stay. A holder who only
-- connected through the MCP loses the assistant permission, which the old check
-- ties to the API account.
DROP TABLE IF EXISTS "wealth_iol_authorizations";--> statement-breakpoint
DELETE FROM "wealth_iol_connections" WHERE "door" = 'mcp';--> statement-breakpoint
ALTER TABLE "wealth_iol_connections" DROP CONSTRAINT "wealth_iol_connections_door_check";--> statement-breakpoint
ALTER TABLE "wealth_iol_connections" DROP CONSTRAINT "wealth_iol_connections_lifetime_check";--> statement-breakpoint
ALTER TABLE "wealth_iol_connections" DROP CONSTRAINT "wealth_iol_connections_pk";--> statement-breakpoint
ALTER TABLE "wealth_iol_connections" DROP COLUMN "door";--> statement-breakpoint
ALTER TABLE "wealth_iol_connections" DROP COLUMN "client_id";--> statement-breakpoint
ALTER TABLE "wealth_iol_connections" ALTER COLUMN "refresh_expires_at" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "wealth_iol_connections" ADD CONSTRAINT "wealth_iol_connections_pkey" PRIMARY KEY ("holder_id");--> statement-breakpoint
ALTER TABLE "wealth_iol_connections" ADD CONSTRAINT "wealth_iol_connections_lifetime_check" CHECK ("refresh_expires_at" > "authorized_at");--> statement-breakpoint
UPDATE "wealth_holders" SET "assistant_allowed" = false WHERE "account_key" IS NULL;--> statement-breakpoint
ALTER TABLE "wealth_holders" DROP CONSTRAINT "wealth_holders_assistant_check";--> statement-breakpoint
ALTER TABLE "wealth_holders" DROP CONSTRAINT "wealth_holders_client_check";--> statement-breakpoint
DROP INDEX IF EXISTS "wealth_holders_client_uidx";--> statement-breakpoint
ALTER TABLE "wealth_holders" DROP COLUMN "client_key";--> statement-breakpoint
ALTER TABLE "wealth_holders" ADD CONSTRAINT "wealth_holders_assistant_check" CHECK (not "assistant_allowed" or "account_key" is not null);
--
-- To re-apply 0011 afterwards, delete its row from drizzle.__drizzle_migrations
-- (created_at = 1798244012942).
