-- Manual rollback of 0069. A thesis revision that asks for the best use cannot
-- be told which case it would have been: refuse while any exists, so a
-- rollback never rewrites an owner's thesis by accident.
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "re_theses" WHERE "deal_kind" = 'best_use') THEN
    RAISE EXCEPTION 'best-use theses exist; archive or export them deliberately before rolling back 0069';
  END IF;
END
$$;
ALTER TABLE "re_theses" DROP CONSTRAINT "re_theses_deal_kind_check";
ALTER TABLE "re_theses" ADD CONSTRAINT "re_theses_deal_kind_check" CHECK ("re_theses"."deal_kind" is not null and "re_theses"."deal_kind" in ('livein', 'flip', 'develop'));
COMMIT;
