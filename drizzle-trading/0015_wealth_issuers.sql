CREATE TABLE "wealth_issuer_checks" (
	"cuit" varchar(11) PRIMARY KEY NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	"code" varchar(64),
	"misdated" integer NOT NULL,
	"parser_version" varchar(64) NOT NULL,
	CONSTRAINT "wealth_issuer_checks_shape_check" CHECK ("wealth_issuer_checks"."cuit" ~ '^[0-9]{11}$' and "wealth_issuer_checks"."misdated" >= 0)
);
--> statement-breakpoint
CREATE TABLE "wealth_issuer_ratings" (
	"cuit" varchar(11) NOT NULL,
	"on" date NOT NULL,
	"rating" varchar(16) NOT NULL,
	"outlook" varchar(40),
	"recorded_at" timestamp with time zone NOT NULL,
	"parser_version" varchar(64) NOT NULL,
	CONSTRAINT "wealth_issuer_ratings_pk" PRIMARY KEY("cuit","on")
);
--> statement-breakpoint
CREATE TABLE "wealth_issuer_statements" (
	"cuit" varchar(11) NOT NULL,
	"number" integer NOT NULL,
	"filing_id" uuid NOT NULL,
	"closed_on" date NOT NULL,
	"scope" varchar(16) NOT NULL,
	"annual" boolean NOT NULL,
	"unit" integer,
	"assets" numeric NOT NULL,
	"equity" numeric NOT NULL,
	"cash" numeric,
	"debt_short" numeric,
	"debt_long" numeric,
	"operating_result" numeric,
	"ebitda" numeric,
	"financial_costs" numeric,
	"recorded_at" timestamp with time zone NOT NULL,
	"parser_version" varchar(64) NOT NULL,
	CONSTRAINT "wealth_issuer_statements_pk" PRIMARY KEY("cuit","number"),
	CONSTRAINT "wealth_issuer_statements_shape_check" CHECK ("wealth_issuer_statements"."scope" in ('consolidated', 'individual') and ("wealth_issuer_statements"."unit" is null or "wealth_issuer_statements"."unit" in (1, 1000, 1000000)) and "wealth_issuer_statements"."assets" > 0 and ("wealth_issuer_statements"."financial_costs" is null or "wealth_issuer_statements"."financial_costs" >= 0))
);
--> statement-breakpoint
ALTER TABLE "wealth_sync_runs" DROP CONSTRAINT "wealth_sync_runs_part_check";--> statement-breakpoint
ALTER TABLE "wealth_sync_runs" ADD CONSTRAINT "wealth_sync_runs_part_check" CHECK ("wealth_sync_runs"."part" in ('account', 'history', 'movements', 'sheets', 'panel', 'funds', 'repos', 'issuers'));