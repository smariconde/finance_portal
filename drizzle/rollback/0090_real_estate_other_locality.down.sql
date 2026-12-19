-- Manual rollback of 0090. An «other locality» proposal is what a title said
-- and the next capture says again, but the old check cannot hold one: refuse
-- while any exists, so the rollback never deletes a rule row by accident.
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "re_listing_exclusions" WHERE "reason" = 'other_locality') THEN
    RAISE EXCEPTION 'other_locality proposals exist; remove them deliberately before rolling back 0090';
  END IF;
END
$$;
ALTER TABLE "re_listing_exclusions" DROP CONSTRAINT "re_listing_exclusions_kind_check";
ALTER TABLE "re_listing_exclusions" ADD CONSTRAINT "re_listing_exclusions_kind_check" CHECK (("re_listing_exclusions"."basis" = 'owner'
        and "re_listing_exclusions"."decision" in ('exclude', 'include')
        and "re_listing_exclusions"."reason" is null and "re_listing_exclusions"."phrase" is null
        and "re_listing_exclusions"."rule_version" is null)
      or ("re_listing_exclusions"."basis" = 'rule' and "re_listing_exclusions"."decision" = 'propose'
        and "re_listing_exclusions"."reason" is not null
        and "re_listing_exclusions"."reason" in ('business_goodwill', 'partial_price', 'rights_transfer', 'bare_ownership', 'fractional_share')
        and "re_listing_exclusions"."phrase" is not null and "re_listing_exclusions"."rule_version" is not null)
      or ("re_listing_exclusions"."basis" = 'rule' and "re_listing_exclusions"."decision" = 'clear'
        and "re_listing_exclusions"."reason" is null and "re_listing_exclusions"."phrase" is null
        and "re_listing_exclusions"."rule_version" is not null));
COMMIT;
