-- Manual rollback of 0081. Who changed a deal setting or a thesis, and why,
-- cannot be rebuilt from any source: refuse while any revision was written by
-- the assistant, carries a reason or undoes another.
BEGIN;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "re_deal_settings"
    WHERE "author" <> 'owner' OR "reason" IS NOT NULL OR "basis" IS NOT NULL
      OR "undoes_revision" IS NOT NULL
  ) OR EXISTS (
    SELECT 1 FROM "re_theses"
    WHERE "author" <> 'owner' OR "reason" IS NOT NULL
      OR "undoes_revision" IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'change provenance exists; export it deliberately before rolling back 0081';
  END IF;
END
$$;
ALTER TABLE "re_theses" DROP CONSTRAINT "re_theses_undoes_check";
ALTER TABLE "re_theses" DROP CONSTRAINT "re_theses_reason_check";
ALTER TABLE "re_theses" DROP CONSTRAINT "re_theses_author_check";
ALTER TABLE "re_deal_settings" DROP CONSTRAINT "re_deal_settings_undoes_check";
ALTER TABLE "re_deal_settings" DROP CONSTRAINT "re_deal_settings_basis_check";
ALTER TABLE "re_deal_settings" DROP CONSTRAINT "re_deal_settings_reason_check";
ALTER TABLE "re_deal_settings" DROP CONSTRAINT "re_deal_settings_author_check";
ALTER TABLE "re_theses" DROP COLUMN "undoes_revision";
ALTER TABLE "re_theses" DROP COLUMN "reason";
ALTER TABLE "re_theses" DROP COLUMN "author";
ALTER TABLE "re_deal_settings" DROP COLUMN "undoes_revision";
ALTER TABLE "re_deal_settings" DROP COLUMN "basis";
ALTER TABLE "re_deal_settings" DROP COLUMN "reason";
ALTER TABLE "re_deal_settings" DROP COLUMN "author";
COMMIT;
