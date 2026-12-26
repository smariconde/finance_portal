CREATE TABLE "wealth_fund_quotes" (
	"code" varchar(8) NOT NULL,
	"on" date NOT NULL,
	"name" varchar(160) NOT NULL,
	"kind" varchar(16) NOT NULL,
	"currency" varchar(3) NOT NULL,
	"share_value" numeric NOT NULL,
	"month_change" numeric,
	"month_from" date,
	"redemption_days" integer NOT NULL,
	"annual_cost" numeric NOT NULL,
	"trading_cost" numeric NOT NULL,
	"rating" varchar(32),
	"minimum" numeric,
	"captured_at" timestamp with time zone NOT NULL,
	"parser_version" varchar(64) NOT NULL,
	CONSTRAINT "wealth_fund_quotes_pk" PRIMARY KEY("code","on"),
	CONSTRAINT "wealth_fund_quotes_kind_check" CHECK ("wealth_fund_quotes"."kind" in ('money_market', 'fixed_income', 'mixed', 'other') and "wealth_fund_quotes"."currency" in ('ARS', 'USD')),
	CONSTRAINT "wealth_fund_quotes_value_check" CHECK ("wealth_fund_quotes"."share_value" > 0 and "wealth_fund_quotes"."redemption_days" >= 0 and "wealth_fund_quotes"."annual_cost" >= 0 and "wealth_fund_quotes"."trading_cost" >= 0 and ("wealth_fund_quotes"."month_change" is null) = ("wealth_fund_quotes"."month_from" is null))
);
--> statement-breakpoint
CREATE TABLE "wealth_repo_rates" (
	"currency" varchar(3) NOT NULL,
	"due_on" date NOT NULL,
	"days" integer NOT NULL,
	"rate" numeric,
	"captured_at" timestamp with time zone NOT NULL,
	"parser_version" varchar(64) NOT NULL,
	CONSTRAINT "wealth_repo_rates_pk" PRIMARY KEY("currency","due_on"),
	CONSTRAINT "wealth_repo_rates_value_check" CHECK ("wealth_repo_rates"."currency" in ('ARS', 'USD') and "wealth_repo_rates"."days" > 0 and ("wealth_repo_rates"."rate" is null or "wealth_repo_rates"."rate" > 0))
);
--> statement-breakpoint
ALTER TABLE "wealth_sync_runs" DROP CONSTRAINT "wealth_sync_runs_part_check";--> statement-breakpoint
ALTER TABLE "wealth_sync_runs" ADD CONSTRAINT "wealth_sync_runs_part_check" CHECK ("wealth_sync_runs"."part" in ('account', 'history', 'movements', 'sheets', 'panel', 'funds', 'repos'));