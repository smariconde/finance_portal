CREATE TABLE "read_checkpoints" (
	"source" varchar(80) PRIMARY KEY NOT NULL,
	"shape" char(64) NOT NULL,
	"row_count" integer NOT NULL,
	"payload_brotli" text NOT NULL,
	"saved_at" timestamp with time zone NOT NULL,
	CONSTRAINT "read_checkpoints_shape_check" CHECK ("read_checkpoints"."shape" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "read_checkpoints_row_count_check" CHECK ("read_checkpoints"."row_count" > 0)
);
