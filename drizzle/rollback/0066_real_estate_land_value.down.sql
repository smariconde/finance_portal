-- Manual rollback of 0066. The land value lookups are public data that the
-- location refresh asks again on the next visit to /inmuebles (one IDECOR
-- request per point, under the source's daily budget), so dropping them loses
-- nothing that cannot be rebuilt.
BEGIN;
DROP TABLE "re_point_land_value_lookups";
COMMIT;
