CREATE TABLE "database_transfer_alerts" (
	"month" char(7) NOT NULL,
	"threshold_pct" smallint NOT NULL,
	"month_bytes" bigint NOT NULL,
	"status" varchar(16) NOT NULL,
	"failure" varchar(64),
	"recorded_at" timestamp with time zone NOT NULL,
	CONSTRAINT "database_transfer_alerts_month_threshold_pct_pk" PRIMARY KEY("month","threshold_pct"),
	CONSTRAINT "database_transfer_alerts_month_check" CHECK ("database_transfer_alerts"."month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "database_transfer_alerts_threshold_check" CHECK ("database_transfer_alerts"."threshold_pct" is not null and "database_transfer_alerts"."threshold_pct" in (70, 90)),
	CONSTRAINT "database_transfer_alerts_bytes_check" CHECK ("database_transfer_alerts"."month_bytes" >= 0),
	CONSTRAINT "database_transfer_alerts_status_check" CHECK ("database_transfer_alerts"."status" is not null and "database_transfer_alerts"."status" in ('claimed', 'sent', 'failed', 'unconfigured')),
	CONSTRAINT "database_transfer_alerts_failure_check" CHECK (("database_transfer_alerts"."status" = 'failed') = ("database_transfer_alerts"."failure" is not null))
);
--> statement-breakpoint
CREATE TABLE "database_transfer_days" (
	"day" date NOT NULL,
	"scope" varchar(16) NOT NULL,
	"bytes" bigint NOT NULL,
	"requests" integer NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "database_transfer_days_day_scope_pk" PRIMARY KEY("day","scope"),
	CONSTRAINT "database_transfer_days_scope_check" CHECK ("database_transfer_days"."scope" is not null and "database_transfer_days"."scope" in ('runtime', 'mcp')),
	CONSTRAINT "database_transfer_days_bytes_check" CHECK ("database_transfer_days"."bytes" >= 0),
	CONSTRAINT "database_transfer_days_requests_check" CHECK ("database_transfer_days"."requests" >= 0)
);
