CREATE TABLE "wealth_policies" (
	"revision" integer PRIMARY KEY NOT NULL,
	"version" varchar(64) NOT NULL,
	"policy" jsonb NOT NULL,
	"reason" varchar(200) NOT NULL,
	"undoes" integer,
	"recorded_at" timestamp with time zone NOT NULL,
	"superseded_at" timestamp with time zone,
	CONSTRAINT "wealth_policies_revision_check" CHECK ("wealth_policies"."revision" >= 1 and ("wealth_policies"."undoes" is null or "wealth_policies"."undoes" = "wealth_policies"."revision" - 1)),
	CONSTRAINT "wealth_policies_shape_check" CHECK (jsonb_typeof("wealth_policies"."policy") = 'object' and length(btrim("wealth_policies"."reason")) >= 3),
	CONSTRAINT "wealth_policies_superseded_check" CHECK ("wealth_policies"."superseded_at" is null or "wealth_policies"."superseded_at" >= "wealth_policies"."recorded_at")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "wealth_policies_current_uidx" ON "wealth_policies" USING btree ((true)) WHERE "wealth_policies"."superseded_at" is null;