CREATE TABLE "re_alert_deliveries" (
	"run_id" uuid PRIMARY KEY NOT NULL,
	"rule_version" varchar(48) NOT NULL,
	"evaluated_at" timestamp with time zone NOT NULL,
	"status" varchar(16) NOT NULL,
	"baseline_run_id" uuid,
	"line_count" integer NOT NULL,
	"snapshot" jsonb,
	"message_sha256" "bytea",
	"failure" varchar(64),
	"recorded_at" timestamp with time zone NOT NULL,
	CONSTRAINT "re_alert_deliveries_status_check" CHECK ("re_alert_deliveries"."status" is not null and "re_alert_deliveries"."status" in ('baseline', 'empty', 'sent', 'failed')),
	CONSTRAINT "re_alert_deliveries_lines_check" CHECK ("re_alert_deliveries"."line_count" >= 0),
	CONSTRAINT "re_alert_deliveries_snapshot_check" CHECK ("re_alert_deliveries"."snapshot" is null or jsonb_typeof("re_alert_deliveries"."snapshot") = 'object'),
	CONSTRAINT "re_alert_deliveries_failure_check" CHECK (("re_alert_deliveries"."status" = 'failed') = ("re_alert_deliveries"."failure" is not null)),
	CONSTRAINT "re_alert_deliveries_failed_snapshot_check" CHECK ("re_alert_deliveries"."status" <> 'failed' or "re_alert_deliveries"."snapshot" is null),
	CONSTRAINT "re_alert_deliveries_message_check" CHECK (("re_alert_deliveries"."status" in ('baseline', 'sent')) = ("re_alert_deliveries"."message_sha256" is not null)),
	CONSTRAINT "re_alert_deliveries_hash_check" CHECK ("re_alert_deliveries"."message_sha256" is null or octet_length("re_alert_deliveries"."message_sha256") = 32),
	CONSTRAINT "re_alert_deliveries_baseline_check" CHECK ("re_alert_deliveries"."status" <> 'baseline' or "re_alert_deliveries"."baseline_run_id" is null)
);
--> statement-breakpoint
CREATE INDEX "re_alert_deliveries_recorded_idx" ON "re_alert_deliveries" USING btree ("recorded_at");