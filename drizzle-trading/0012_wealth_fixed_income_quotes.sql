CREATE TABLE "wealth_fixed_income_quotes" (
	"symbol" varchar(32) NOT NULL,
	"session" date NOT NULL,
	"panel" varchar(8) NOT NULL,
	"name" varchar(160) NOT NULL,
	"currency" varchar(16) NOT NULL,
	"last" numeric,
	"volume" numeric,
	"bid" numeric,
	"bid_size" numeric,
	"ask" numeric,
	"ask_size" numeric,
	"captured_at" timestamp with time zone NOT NULL,
	"parser_version" varchar(64) NOT NULL,
	CONSTRAINT "wealth_fixed_income_quotes_pk" PRIMARY KEY("session","symbol"),
	CONSTRAINT "wealth_fixed_income_quotes_panel_check" CHECK ("wealth_fixed_income_quotes"."panel" in ('notes', 'bonds', 'bills')),
	CONSTRAINT "wealth_fixed_income_quotes_price_check" CHECK (("wealth_fixed_income_quotes"."last" is null or "wealth_fixed_income_quotes"."last" > 0) and ("wealth_fixed_income_quotes"."bid" is null or "wealth_fixed_income_quotes"."bid" > 0) and ("wealth_fixed_income_quotes"."ask" is null or "wealth_fixed_income_quotes"."ask" > 0) and ("wealth_fixed_income_quotes"."volume" is null or "wealth_fixed_income_quotes"."volume" >= 0))
);
--> statement-breakpoint
ALTER TABLE "wealth_sync_runs" DROP CONSTRAINT "wealth_sync_runs_part_check";--> statement-breakpoint
ALTER TABLE "wealth_sync_runs" ADD CONSTRAINT "wealth_sync_runs_part_check" CHECK ("wealth_sync_runs"."part" in ('account', 'history', 'movements', 'sheets', 'panel'));