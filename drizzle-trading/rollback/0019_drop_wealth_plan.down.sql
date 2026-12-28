-- Manual rollback for drizzle-trading/0019_drop_wealth_plan.sql.
-- It recreates both tables empty, as 0013 and 0018 left them.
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

CREATE UNIQUE INDEX "wealth_policies_current_uidx" ON "wealth_policies" USING btree ((true)) WHERE "wealth_policies"."superseded_at" is null;
CREATE TABLE "wealth_projections" (
	"revision" integer PRIMARY KEY NOT NULL,
	"version" varchar(64) NOT NULL,
	"projection" jsonb NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	"superseded_at" timestamp with time zone,
	CONSTRAINT "wealth_projections_shape_check" CHECK ("wealth_projections"."revision" >= 1 and jsonb_typeof("wealth_projections"."projection") = 'object'),
	CONSTRAINT "wealth_projections_superseded_check" CHECK ("wealth_projections"."superseded_at" is null or "wealth_projections"."superseded_at" >= "wealth_projections"."recorded_at")
);

CREATE UNIQUE INDEX "wealth_projections_current_uidx" ON "wealth_projections" USING btree ((true)) WHERE "wealth_projections"."superseded_at" is null;
--
-- To re-apply 0019 afterwards, delete its row from drizzle.__drizzle_migrations
-- (created_at = 1798488053203).
