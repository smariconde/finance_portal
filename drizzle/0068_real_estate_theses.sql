CREATE TABLE "re_theses" (
	"thesis_id" uuid NOT NULL,
	"revision" integer NOT NULL,
	"name" varchar(60) NOT NULL,
	"deal_kind" varchar(8) NOT NULL,
	"barrios" jsonb NOT NULL,
	"include_neighbors" boolean NOT NULL,
	"property_types" jsonb NOT NULL,
	"price_min_usd" integer,
	"price_max_usd" integer,
	"almost_within" numeric(3, 2) NOT NULL,
	"archived" boolean NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	CONSTRAINT "re_theses_thesis_id_revision_pk" PRIMARY KEY("thesis_id","revision"),
	CONSTRAINT "re_theses_revision_check" CHECK ("re_theses"."revision" > 0),
	CONSTRAINT "re_theses_name_check" CHECK ("re_theses"."name" is not null and length(btrim("re_theses"."name")) > 0),
	CONSTRAINT "re_theses_deal_kind_check" CHECK ("re_theses"."deal_kind" is not null and "re_theses"."deal_kind" in ('livein', 'flip', 'develop')),
	CONSTRAINT "re_theses_barrios_check" CHECK ("re_theses"."barrios" is not null and jsonb_typeof("re_theses"."barrios") = 'array'
        and jsonb_array_length("re_theses"."barrios") between 1 and 30),
	CONSTRAINT "re_theses_property_types_check" CHECK ("re_theses"."property_types" is not null and jsonb_typeof("re_theses"."property_types") = 'array'
        and jsonb_array_length("re_theses"."property_types") >= 1),
	CONSTRAINT "re_theses_price_check" CHECK (("re_theses"."price_min_usd" is null or "re_theses"."price_min_usd" > 0)
        and ("re_theses"."price_max_usd" is null or "re_theses"."price_max_usd" > 0)
        and ("re_theses"."price_min_usd" is null or "re_theses"."price_max_usd" is null
          or "re_theses"."price_min_usd" <= "re_theses"."price_max_usd")),
	CONSTRAINT "re_theses_almost_within_check" CHECK ("re_theses"."almost_within" is not null and "re_theses"."almost_within" between 0.01 and 0.5)
);
--> statement-breakpoint
ALTER TABLE "re_portfolio" ADD COLUMN "discard_reason" varchar(16);--> statement-breakpoint
ALTER TABLE "re_portfolio" ADD CONSTRAINT "re_portfolio_discard_reason_check" CHECK ("re_portfolio"."discard_reason" is null
        or ("re_portfolio"."kind" is not null and "re_portfolio"."kind" = 'stage'
          and "re_portfolio"."stage" is not null and "re_portfolio"."stage" = 'discarded'
          and "re_portfolio"."discard_reason" in ('price', 'location', 'condition', 'layout', 'size', 'other')));