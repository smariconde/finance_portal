CREATE SEQUENCE "public"."data_version_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "data_versions" (
	"table_name" varchar(63) PRIMARY KEY NOT NULL,
	"version" bigint NOT NULL
);
--> statement-breakpoint
CREATE FUNCTION "public"."bump_data_version"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "public"."data_versions" ("table_name", "version")
  VALUES (TG_TABLE_NAME, nextval('"public"."data_version_seq"'))
  ON CONFLICT ("table_name") DO UPDATE SET "version" = excluded."version";
  RETURN NULL;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "security_prices_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."security_prices" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "benchmark_prices_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."benchmark_prices" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "price_events_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."price_events" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "adr_pair_closes_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."adr_pair_closes" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "macro_series_definitions_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."macro_series_definitions" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "macro_series_observations_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."macro_series_observations" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "argentina_indicator_definitions_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."argentina_indicator_definitions" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "argentina_indicator_observations_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."argentina_indicator_observations" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "valuation_runs_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."valuation_runs" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "re_listings_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."re_listings" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "re_listing_revisions_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."re_listing_revisions" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "re_listing_photo_fingerprints_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."re_listing_photo_fingerprints" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "re_listing_match_decisions_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."re_listing_match_decisions" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "re_listing_exclusions_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."re_listing_exclusions" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "re_listing_locations_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."re_listing_locations" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "re_address_geocodes_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."re_address_geocodes" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "re_point_parcel_lookups_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."re_point_parcel_lookups" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "re_point_land_value_lookups_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."re_point_land_value_lookups" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "re_zoning_queries_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."re_zoning_queries" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "re_geo_layer_releases_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."re_geo_layer_releases" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "re_geo_layer_features_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."re_geo_layer_features" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "re_portfolio_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."re_portfolio" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "re_negotiation_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."re_negotiation" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();--> statement-breakpoint
CREATE TRIGGER "re_theses_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."re_theses" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();
