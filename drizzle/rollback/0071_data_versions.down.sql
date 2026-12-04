-- Manual rollback of 0071 (F10-10, ADR 0090). data_versions only says when
-- each table last changed; nothing reads it as data, so dropping it loses no
-- fact: the read cache of F10-11 simply misses until it exists again.
BEGIN;
DROP TRIGGER IF EXISTS "security_prices_data_version" ON "public"."security_prices";
DROP TRIGGER IF EXISTS "benchmark_prices_data_version" ON "public"."benchmark_prices";
DROP TRIGGER IF EXISTS "price_events_data_version" ON "public"."price_events";
DROP TRIGGER IF EXISTS "adr_pair_closes_data_version" ON "public"."adr_pair_closes";
DROP TRIGGER IF EXISTS "macro_series_definitions_data_version" ON "public"."macro_series_definitions";
DROP TRIGGER IF EXISTS "macro_series_observations_data_version" ON "public"."macro_series_observations";
DROP TRIGGER IF EXISTS "argentina_indicator_definitions_data_version" ON "public"."argentina_indicator_definitions";
DROP TRIGGER IF EXISTS "argentina_indicator_observations_data_version" ON "public"."argentina_indicator_observations";
DROP TRIGGER IF EXISTS "valuation_runs_data_version" ON "public"."valuation_runs";
DROP TRIGGER IF EXISTS "re_listings_data_version" ON "public"."re_listings";
DROP TRIGGER IF EXISTS "re_listing_revisions_data_version" ON "public"."re_listing_revisions";
DROP TRIGGER IF EXISTS "re_listing_photo_fingerprints_data_version" ON "public"."re_listing_photo_fingerprints";
DROP TRIGGER IF EXISTS "re_listing_match_decisions_data_version" ON "public"."re_listing_match_decisions";
DROP TRIGGER IF EXISTS "re_listing_exclusions_data_version" ON "public"."re_listing_exclusions";
DROP TRIGGER IF EXISTS "re_listing_locations_data_version" ON "public"."re_listing_locations";
DROP TRIGGER IF EXISTS "re_address_geocodes_data_version" ON "public"."re_address_geocodes";
DROP TRIGGER IF EXISTS "re_point_parcel_lookups_data_version" ON "public"."re_point_parcel_lookups";
DROP TRIGGER IF EXISTS "re_point_land_value_lookups_data_version" ON "public"."re_point_land_value_lookups";
DROP TRIGGER IF EXISTS "re_zoning_queries_data_version" ON "public"."re_zoning_queries";
DROP TRIGGER IF EXISTS "re_geo_layer_releases_data_version" ON "public"."re_geo_layer_releases";
DROP TRIGGER IF EXISTS "re_geo_layer_features_data_version" ON "public"."re_geo_layer_features";
DROP TRIGGER IF EXISTS "re_portfolio_data_version" ON "public"."re_portfolio";
DROP TRIGGER IF EXISTS "re_negotiation_data_version" ON "public"."re_negotiation";
DROP TRIGGER IF EXISTS "re_theses_data_version" ON "public"."re_theses";
DROP FUNCTION IF EXISTS "public"."bump_data_version"();
DROP TABLE IF EXISTS "data_versions";
DROP SEQUENCE IF EXISTS "public"."data_version_seq";
COMMIT;
