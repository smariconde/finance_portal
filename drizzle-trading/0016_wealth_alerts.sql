CREATE TABLE "wealth_alerts" (
	"key_hash" varchar(64) PRIMARY KEY NOT NULL,
	"kind" varchar(16) NOT NULL,
	"notified_at" timestamp with time zone NOT NULL,
	CONSTRAINT "wealth_alerts_shape_check" CHECK ("wealth_alerts"."key_hash" ~ '^[0-9a-f]{64}$' and "wealth_alerts"."kind" in ('late_payment', 'limit', 'connection', 'idle_cash'))
);
