CREATE TABLE "re_point_land_value_lookups" (
	"point_key" varchar(32) NOT NULL,
	"revision" integer NOT NULL,
	"run_id" uuid NOT NULL,
	"layer" varchar(64) NOT NULL,
	"parcels" jsonb NOT NULL,
	"observed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "re_point_land_value_lookups_point_key_revision_pk" PRIMARY KEY("point_key","revision"),
	CONSTRAINT "re_point_land_value_lookups_revision_check" CHECK ("re_point_land_value_lookups"."revision" > 0),
	CONSTRAINT "re_point_land_value_lookups_key_check" CHECK ("re_point_land_value_lookups"."point_key" ~ '^-?[0-9]{1,3}[.][0-9]{7},-?[0-9]{1,3}[.][0-9]{7}$'),
	CONSTRAINT "re_point_land_value_lookups_layer_check" CHECK ("re_point_land_value_lookups"."layer" ~ '^idecor:valor_tierra_urbana_[0-9]{4}$'),
	CONSTRAINT "re_point_land_value_lookups_json_check" CHECK (jsonb_typeof("re_point_land_value_lookups"."parcels") = 'array')
);
--> statement-breakpoint
ALTER TABLE "re_point_land_value_lookups" ADD CONSTRAINT "re_point_land_value_lookups_run_fk" FOREIGN KEY ("run_id") REFERENCES "public"."ingestion_runs"("run_id") ON DELETE no action ON UPDATE no action;