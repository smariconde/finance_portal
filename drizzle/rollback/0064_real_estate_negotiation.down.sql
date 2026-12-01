-- Manual rollback of 0064. The owner's negotiation log cannot be rebuilt from
-- any source: refuse while any entry exists, so a rollback never discards it
-- by accident.
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "re_negotiation") THEN
    RAISE EXCEPTION 'owner negotiation entries exist; export them deliberately before rolling back 0064';
  END IF;
END
$$;
DROP TABLE "re_negotiation";
COMMIT;
