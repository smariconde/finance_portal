CREATE TABLE "wealth_connection_events" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"holder_id" uuid NOT NULL,
	"kind" varchar(24) NOT NULL,
	"code" varchar(64) NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	CONSTRAINT "wealth_connection_events_kind_check" CHECK ("wealth_connection_events"."kind" in ('connected', 'login_failed', 'access_refreshed', 'refresh_failed', 'disconnected', 'assistant_revoked')),
	CONSTRAINT "wealth_connection_events_code_check" CHECK ("wealth_connection_events"."code" ~ '^[a-z0-9_:.-]{1,64}$')
);
--> statement-breakpoint
CREATE TABLE "wealth_holder_deletions" (
	"deletion_id" uuid PRIMARY KEY NOT NULL,
	"deleted_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wealth_holders" (
	"holder_id" uuid PRIMARY KEY NOT NULL,
	"name" varchar(40) NOT NULL,
	"operating_currency" varchar(3) NOT NULL,
	"assistant_allowed" boolean NOT NULL,
	"account_key" "bytea",
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "wealth_holders_name_check" CHECK (char_length("wealth_holders"."name") between 1 and 40 and "wealth_holders"."name" = btrim("wealth_holders"."name")),
	CONSTRAINT "wealth_holders_currency_check" CHECK ("wealth_holders"."operating_currency" in ('ARS', 'USD')),
	CONSTRAINT "wealth_holders_account_check" CHECK ("wealth_holders"."account_key" is null or octet_length("wealth_holders"."account_key") = 32),
	CONSTRAINT "wealth_holders_assistant_check" CHECK (not "wealth_holders"."assistant_allowed" or "wealth_holders"."account_key" is not null),
	CONSTRAINT "wealth_holders_timeline_check" CHECK ("wealth_holders"."updated_at" >= "wealth_holders"."created_at")
);
--> statement-breakpoint
CREATE TABLE "wealth_iol_connections" (
	"holder_id" uuid PRIMARY KEY NOT NULL,
	"access_envelope" "bytea" NOT NULL,
	"access_expires_at" timestamp with time zone NOT NULL,
	"refresh_envelope" "bytea" NOT NULL,
	"refresh_expires_at" timestamp with time zone NOT NULL,
	"envelope_version" varchar(64) NOT NULL,
	"token_version" uuid NOT NULL,
	"authorized_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"refresh_claimed_until" timestamp with time zone,
	"rejected_at" timestamp with time zone,
	CONSTRAINT "wealth_iol_connections_lifetime_check" CHECK ("wealth_iol_connections"."refresh_expires_at" > "wealth_iol_connections"."authorized_at"),
	CONSTRAINT "wealth_iol_connections_timeline_check" CHECK ("wealth_iol_connections"."updated_at" >= "wealth_iol_connections"."authorized_at")
);
--> statement-breakpoint
ALTER TABLE "wealth_connection_events" ADD CONSTRAINT "wealth_connection_events_holder_id_wealth_holders_holder_id_fk" FOREIGN KEY ("holder_id") REFERENCES "public"."wealth_holders"("holder_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wealth_iol_connections" ADD CONSTRAINT "wealth_iol_connections_holder_id_wealth_holders_holder_id_fk" FOREIGN KEY ("holder_id") REFERENCES "public"."wealth_holders"("holder_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "wealth_connection_events_holder_idx" ON "wealth_connection_events" USING btree ("holder_id","occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "wealth_holders_name_uidx" ON "wealth_holders" USING btree (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "wealth_holders_account_uidx" ON "wealth_holders" USING btree ("account_key");