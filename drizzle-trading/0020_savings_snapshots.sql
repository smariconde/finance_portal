CREATE TABLE "savings_snapshots" (
	"on" date PRIMARY KEY NOT NULL,
	"account_key" varchar(64) NOT NULL,
	"captured_at" timestamp with time zone NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	"reading" jsonb NOT NULL,
	CONSTRAINT "savings_snapshots_shape_check" CHECK ("savings_snapshots"."account_key" ~ '^[0-9a-f]{64}$' and jsonb_typeof("savings_snapshots"."reading") = 'object')
);
