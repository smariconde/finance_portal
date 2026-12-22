-- Manual rollback of 0094. The buildings come whole from IDECOR in one request,
-- so dropping the stored releases loses nothing the next refresh does not bring
-- back; their ingestion runs stay. Deploy the previous build first: the new one
-- would download the layer again and fail the old check.
BEGIN;
DELETE FROM "re_geo_layer_features" WHERE "release_id" IN (
  SELECT "release_id" FROM "re_geo_layer_releases" WHERE "layer_id" = 'idecor.edificios-ph'
);
DELETE FROM "re_geo_layer_releases" WHERE "layer_id" = 'idecor.edificios-ph';
ALTER TABLE "re_geo_layer_releases" DROP CONSTRAINT "re_geo_layer_releases_layer_check";
ALTER TABLE "re_geo_layer_releases" ADD CONSTRAINT "re_geo_layer_releases_layer_check" CHECK ("re_geo_layer_releases"."layer_id" in ('idecor.cba-ordenanza-8256', 'cordoba.barrios'));
COMMIT;
