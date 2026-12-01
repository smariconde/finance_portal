-- Manual rollback of 0065. The owner's portfolio and visit notes cannot be
-- rebuilt from any source: refuse while any entry exists, so a rollback never
-- discards them by accident.
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "re_portfolio") THEN
    RAISE EXCEPTION 'owner portfolio entries exist; export them deliberately before rolling back 0065';
  END IF;
END
$$;
DROP TABLE "re_portfolio";
COMMIT;
