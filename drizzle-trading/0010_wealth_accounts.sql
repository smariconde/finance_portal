CREATE TABLE "wealth_account_days" (
	"holder_id" uuid NOT NULL,
	"day" date NOT NULL,
	"equity_ars" numeric NOT NULL,
	"equity_mep" numeric NOT NULL,
	"equity_ccl" numeric NOT NULL,
	"mep" numeric NOT NULL,
	"ccl" numeric NOT NULL,
	"deposits_ars" numeric NOT NULL,
	"deposits_usd" numeric NOT NULL,
	"withdrawals_ars" numeric NOT NULL,
	"withdrawals_usd" numeric NOT NULL,
	"pledged" boolean NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	CONSTRAINT "wealth_account_days_pk" PRIMARY KEY("holder_id","day")
);
--> statement-breakpoint
CREATE TABLE "wealth_account_snapshots" (
	"holder_id" uuid NOT NULL,
	"captured_on" date NOT NULL,
	"captured_at" timestamp with time zone NOT NULL,
	"balances" jsonb NOT NULL,
	"positions" jsonb NOT NULL,
	"reported_positions_ars" numeric NOT NULL,
	"performance" jsonb,
	"parser_version" varchar(64) NOT NULL,
	CONSTRAINT "wealth_account_snapshots_pk" PRIMARY KEY("holder_id","captured_on"),
	CONSTRAINT "wealth_account_snapshots_shape_check" CHECK (jsonb_typeof("wealth_account_snapshots"."balances") = 'object' and jsonb_typeof("wealth_account_snapshots"."positions") = 'array')
);
--> statement-breakpoint
CREATE TABLE "wealth_account_sync" (
	"holder_id" uuid PRIMARY KEY NOT NULL,
	"claimed_until" timestamp with time zone,
	"movements_from" date,
	"movements_through" date,
	CONSTRAINT "wealth_account_sync_window_check" CHECK (("wealth_account_sync"."movements_from" is null) = ("wealth_account_sync"."movements_through" is null) and ("wealth_account_sync"."movements_from" is null or "wealth_account_sync"."movements_through" >= "wealth_account_sync"."movements_from"))
);
--> statement-breakpoint
CREATE TABLE "wealth_instrument_sheets" (
	"symbol" varchar(64) PRIMARY KEY NOT NULL,
	"sheet" jsonb,
	"checked_at" timestamp with time zone NOT NULL,
	"parser_version" varchar(64) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wealth_movements" (
	"revision_id" uuid PRIMARY KEY NOT NULL,
	"holder_id" uuid NOT NULL,
	"kind" varchar(16) NOT NULL,
	"external_id" varchar(64) NOT NULL,
	"revision" integer NOT NULL,
	"state" varchar(16) NOT NULL,
	"moved_on" date NOT NULL,
	"movement" jsonb NOT NULL,
	"content_hash" varchar(64) NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	"superseded_at" timestamp with time zone,
	CONSTRAINT "wealth_movements_kind_check" CHECK ("wealth_movements"."kind" in ('activity', 'operation')),
	CONSTRAINT "wealth_movements_state_check" CHECK ("wealth_movements"."state" in ('recorded', 'withdrawn')),
	CONSTRAINT "wealth_movements_revision_check" CHECK ("wealth_movements"."revision" >= 1),
	CONSTRAINT "wealth_movements_hash_check" CHECK ("wealth_movements"."content_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "wealth_movements_superseded_check" CHECK ("wealth_movements"."superseded_at" is null or "wealth_movements"."superseded_at" >= "wealth_movements"."recorded_at")
);
--> statement-breakpoint
CREATE TABLE "wealth_sync_runs" (
	"run_id" uuid PRIMARY KEY NOT NULL,
	"holder_id" uuid NOT NULL,
	"part" varchar(16) NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone NOT NULL,
	"requests" integer NOT NULL,
	"status" varchar(16) NOT NULL,
	"code" varchar(64),
	"parser_version" varchar(64) NOT NULL,
	CONSTRAINT "wealth_sync_runs_part_check" CHECK ("wealth_sync_runs"."part" in ('account', 'history', 'movements', 'sheets')),
	CONSTRAINT "wealth_sync_runs_status_check" CHECK ("wealth_sync_runs"."status" in ('succeeded', 'failed', 'quarantined')),
	CONSTRAINT "wealth_sync_runs_code_check" CHECK (("wealth_sync_runs"."status" = 'succeeded') = ("wealth_sync_runs"."code" is null) and ("wealth_sync_runs"."code" is null or "wealth_sync_runs"."code" ~ '^[a-z0-9_:.-]{1,64}$')),
	CONSTRAINT "wealth_sync_runs_timeline_check" CHECK ("wealth_sync_runs"."finished_at" >= "wealth_sync_runs"."started_at" and "wealth_sync_runs"."requests" >= 0)
);
--> statement-breakpoint
ALTER TABLE "wealth_account_days" ADD CONSTRAINT "wealth_account_days_holder_id_wealth_holders_holder_id_fk" FOREIGN KEY ("holder_id") REFERENCES "public"."wealth_holders"("holder_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wealth_account_snapshots" ADD CONSTRAINT "wealth_account_snapshots_holder_id_wealth_holders_holder_id_fk" FOREIGN KEY ("holder_id") REFERENCES "public"."wealth_holders"("holder_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wealth_account_sync" ADD CONSTRAINT "wealth_account_sync_holder_id_wealth_holders_holder_id_fk" FOREIGN KEY ("holder_id") REFERENCES "public"."wealth_holders"("holder_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wealth_movements" ADD CONSTRAINT "wealth_movements_holder_id_wealth_holders_holder_id_fk" FOREIGN KEY ("holder_id") REFERENCES "public"."wealth_holders"("holder_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wealth_sync_runs" ADD CONSTRAINT "wealth_sync_runs_holder_id_wealth_holders_holder_id_fk" FOREIGN KEY ("holder_id") REFERENCES "public"."wealth_holders"("holder_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "wealth_movements_revision_uidx" ON "wealth_movements" USING btree ("holder_id","kind","external_id","revision");--> statement-breakpoint
CREATE UNIQUE INDEX "wealth_movements_current_uidx" ON "wealth_movements" USING btree ("holder_id","kind","external_id") WHERE "wealth_movements"."superseded_at" is null;--> statement-breakpoint
CREATE INDEX "wealth_movements_moved_idx" ON "wealth_movements" USING btree ("holder_id","moved_on");--> statement-breakpoint
CREATE INDEX "wealth_sync_runs_latest_idx" ON "wealth_sync_runs" USING btree ("holder_id","part","finished_at");