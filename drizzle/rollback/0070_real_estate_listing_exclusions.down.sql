-- Manual rollback of 0070. The owner's exclusions cannot be rebuilt from any
-- source (the rule's proposals come back with the next sweep): refuse while
-- any owner decision exists, so a rollback never brings excluded listings
-- back into the model by accident.
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "re_listing_exclusions" WHERE "basis" = 'owner') THEN
    RAISE EXCEPTION 'owner listing exclusions exist; export them deliberately before rolling back 0070';
  END IF;
END
$$;
DROP TABLE "re_listing_exclusions";
COMMIT;
