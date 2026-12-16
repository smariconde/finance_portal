ALTER TYPE "public"."ingestion_job_kind" ADD VALUE 'real_estate_evaluation';--> statement-breakpoint
CREATE TABLE "re_evaluation_runs" (
	"run_id" uuid PRIMARY KEY NOT NULL,
	"ingestion_run_id" uuid NOT NULL,
	"rule_version" varchar(48) NOT NULL,
	"evaluated_at" timestamp with time zone NOT NULL,
	"published_at" timestamp with time zone NOT NULL,
	"content_hash" varchar(64) NOT NULL,
	"input_versions" jsonb NOT NULL,
	"summary" jsonb NOT NULL,
	"unit_count" integer NOT NULL,
	CONSTRAINT "re_evaluation_runs_hash_check" CHECK ("re_evaluation_runs"."content_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "re_evaluation_runs_versions_check" CHECK (jsonb_typeof("re_evaluation_runs"."input_versions") = 'object'),
	CONSTRAINT "re_evaluation_runs_summary_check" CHECK (jsonb_typeof("re_evaluation_runs"."summary") = 'object'),
	CONSTRAINT "re_evaluation_runs_count_check" CHECK ("re_evaluation_runs"."unit_count" >= 0),
	CONSTRAINT "re_evaluation_runs_timeline_check" CHECK ("re_evaluation_runs"."published_at" >= "re_evaluation_runs"."evaluated_at")
);
--> statement-breakpoint
CREATE TABLE "re_unit_evaluations" (
	"run_id" uuid NOT NULL,
	"unit_key" varchar(96) NOT NULL,
	"listing_key" varchar(96) NOT NULL,
	"ordinal" integer NOT NULL,
	"verdict" varchar(8) NOT NULL,
	"best_kind" varchar(8),
	"margin" double precision,
	"price_usd" integer,
	"passing_since" timestamp with time zone,
	"reading" jsonb NOT NULL,
	CONSTRAINT "re_unit_evaluations_run_id_unit_key_pk" PRIMARY KEY("run_id","unit_key"),
	CONSTRAINT "re_unit_evaluations_verdict_check" CHECK ("re_unit_evaluations"."verdict" is not null and "re_unit_evaluations"."verdict" in ('passes', 'almost', 'no', 'none', 'review')),
	CONSTRAINT "re_unit_evaluations_ordinal_check" CHECK ("re_unit_evaluations"."ordinal" >= 0),
	CONSTRAINT "re_unit_evaluations_passing_check" CHECK ("re_unit_evaluations"."passing_since" is null or "re_unit_evaluations"."verdict" = 'passes'),
	CONSTRAINT "re_unit_evaluations_reading_check" CHECK (jsonb_typeof("re_unit_evaluations"."reading") = 'object')
);
--> statement-breakpoint
ALTER TABLE "re_evaluation_runs" ADD CONSTRAINT "re_evaluation_runs_ingestion_run_id_ingestion_runs_run_id_fk" FOREIGN KEY ("ingestion_run_id") REFERENCES "public"."ingestion_runs"("run_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "re_unit_evaluations" ADD CONSTRAINT "re_unit_evaluations_run_fk" FOREIGN KEY ("run_id") REFERENCES "public"."re_evaluation_runs"("run_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "re_evaluation_runs_published_idx" ON "re_evaluation_runs" USING btree ("published_at");--> statement-breakpoint
CREATE TRIGGER "re_evaluation_runs_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."re_evaluation_runs" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "re_unit_evaluations_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."re_unit_evaluations" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "re_deal_settings_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."re_deal_settings" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();
