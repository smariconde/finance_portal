-- Manual rollback of 0089. It puts back the portal check without La Voz
-- (`lavoz-clasificados`, F13-04) and refuses while any listing of that portal
-- is stored: deleting them would lose their revisions, which the check of
-- 0060 never allowed. Archive or delete those listings first, on purpose.
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "re_listings" WHERE "source_id" = 'lavoz-clasificados') THEN
    RAISE EXCEPTION 'rollback of 0089 refused: lavoz-clasificados listings are stored';
  END IF;
END $$;
ALTER TABLE "re_listings" DROP CONSTRAINT "re_listings_source_check";
ALTER TABLE "re_listings" ADD CONSTRAINT "re_listings_source_check" CHECK ("re_listings"."source_id" in ('remax-ar', 'zonaprop', 'argenprop', 'mercadolibre-inmuebles'));
COMMIT;
