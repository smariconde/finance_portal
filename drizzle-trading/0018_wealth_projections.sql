CREATE TABLE "wealth_projections" (
	"revision" integer PRIMARY KEY NOT NULL,
	"version" varchar(64) NOT NULL,
	"projection" jsonb NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	"superseded_at" timestamp with time zone,
	CONSTRAINT "wealth_projections_shape_check" CHECK ("wealth_projections"."revision" >= 1 and jsonb_typeof("wealth_projections"."projection") = 'object'),
	CONSTRAINT "wealth_projections_superseded_check" CHECK ("wealth_projections"."superseded_at" is null or "wealth_projections"."superseded_at" >= "wealth_projections"."recorded_at")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "wealth_projections_current_uidx" ON "wealth_projections" USING btree ((true)) WHERE "wealth_projections"."superseded_at" is null;