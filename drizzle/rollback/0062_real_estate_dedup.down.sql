-- Manual rollback of 0062. Photo fingerprints come back with the next sweep,
-- but the owner's decisions on candidate pairs cannot be rebuilt: refuse while
-- any decision exists, so a rollback never discards them by accident.
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "re_listing_match_decisions") THEN
    RAISE EXCEPTION 'owner match decisions exist; export them deliberately before rolling back 0062';
  END IF;
END
$$;
DROP TABLE "re_listing_match_decisions";
DROP TABLE "re_listing_photo_fingerprints";
COMMIT;
