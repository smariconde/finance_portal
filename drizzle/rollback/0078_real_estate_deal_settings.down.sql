-- Manual rollback of 0078. The owner's real estate settings cannot be rebuilt
-- from any source: refuse while any exists.
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "re_deal_settings") THEN
    RAISE EXCEPTION 'owner deal settings exist; export them deliberately before rolling back 0078';
  END IF;
END
$$;
DROP TABLE "re_deal_settings";
COMMIT;
