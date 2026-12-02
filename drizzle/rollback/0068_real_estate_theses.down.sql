-- Manual rollback of 0068. The owner's theses and discard reasons cannot be
-- rebuilt from any source: refuse while any exists, so a rollback never
-- discards them by accident.
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "re_theses") THEN
    RAISE EXCEPTION 'owner theses exist; export them deliberately before rolling back 0068';
  END IF;
  IF EXISTS (SELECT 1 FROM "re_portfolio" WHERE "discard_reason" IS NOT NULL) THEN
    RAISE EXCEPTION 'discard reasons exist; export them deliberately before rolling back 0068';
  END IF;
END
$$;
ALTER TABLE "re_portfolio" DROP CONSTRAINT "re_portfolio_discard_reason_check";
ALTER TABLE "re_portfolio" DROP COLUMN "discard_reason";
DROP TABLE "re_theses";
COMMIT;
