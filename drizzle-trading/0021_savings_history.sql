CREATE TABLE "savings_days" (
	"on" date PRIMARY KEY NOT NULL,
	"value_usd" numeric NOT NULL,
	"net_usd" numeric,
	"recorded_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "savings_history" (
	"account_key" varchar(64) PRIMARY KEY NOT NULL,
	"movements_from" date,
	"movements_to" date,
	"movements_read_at" timestamp with time zone,
	CONSTRAINT "savings_history_shape_check" CHECK ("savings_history"."account_key" ~ '^[0-9a-f]{64}$' and ("savings_history"."movements_from" is null) = ("savings_history"."movements_to" is null) and ("savings_history"."movements_from" is null) = ("savings_history"."movements_read_at" is null) and ("savings_history"."movements_from" is null or "savings_history"."movements_from" <= "savings_history"."movements_to"))
);
--> statement-breakpoint
CREATE TABLE "savings_movements" (
	"key" varchar(64) PRIMARY KEY NOT NULL,
	"traded_on" date NOT NULL,
	"movement" jsonb NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	"withdrawn_at" timestamp with time zone,
	CONSTRAINT "savings_movements_shape_check" CHECK ("savings_movements"."key" ~ '^[0-9a-f]{64}$' and jsonb_typeof("savings_movements"."movement") = 'object')
);
