-- Manual rollback of 0076. A negotiation or thesis that chose to rent cannot
-- be told which case it would have been: refuse while any exists, so a rollback
-- never rewrites an owner's decision by accident.
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "re_negotiation" WHERE "deal_case" = 'rent')
    OR EXISTS (SELECT 1 FROM "re_theses" WHERE "deal_kind" = 'rent') THEN
    RAISE EXCEPTION 'rent cases exist; archive or export them deliberately before rolling back 0076';
  END IF;
END
$$;
ALTER TABLE "re_negotiation" DROP CONSTRAINT "re_negotiation_kind_check";
ALTER TABLE "re_theses" DROP CONSTRAINT "re_theses_deal_kind_check";
ALTER TABLE "re_negotiation" ADD CONSTRAINT "re_negotiation_kind_check" CHECK (("re_negotiation"."kind" = 'offer'
        and "re_negotiation"."party" is not null and "re_negotiation"."party" in ('owner', 'seller')
        and "re_negotiation"."amount" is not null and "re_negotiation"."amount" > 0
        and "re_negotiation"."currency" is not null and "re_negotiation"."currency" in ('USD', 'ARS')
        and "re_negotiation"."occurred_on" is not null
        and "re_negotiation"."outcome" is null and "re_negotiation"."deal_case" is null
        and "re_negotiation"."case_version" is null and "re_negotiation"."case_input_hash" is null
        and "re_negotiation"."case_max_purchase_usd" is null and "re_negotiation"."case_asking_usd" is null)
      or ("re_negotiation"."kind" = 'outcome'
        and "re_negotiation"."outcome" is not null
        and "re_negotiation"."outcome" in ('open', 'accepted', 'rejected', 'withdrawn')
        and "re_negotiation"."occurred_on" is not null
        and "re_negotiation"."party" is null and "re_negotiation"."amount" is null
        and "re_negotiation"."currency" is null and "re_negotiation"."conditions" is null
        and "re_negotiation"."deal_case" is null and "re_negotiation"."case_version" is null
        and "re_negotiation"."case_input_hash" is null
        and "re_negotiation"."case_max_purchase_usd" is null and "re_negotiation"."case_asking_usd" is null)
      or ("re_negotiation"."kind" = 'case'
        and "re_negotiation"."deal_case" is not null
        and "re_negotiation"."deal_case" in ('livein', 'flip', 'develop', 'expand', 'parking')
        and "re_negotiation"."case_version" is not null
        and "re_negotiation"."case_input_hash" is not null
        and "re_negotiation"."case_input_hash" ~ '^[0-9a-f]{64}$'
        and "re_negotiation"."case_max_purchase_usd" is not null
        and "re_negotiation"."case_asking_usd" is not null and "re_negotiation"."case_asking_usd" > 0
        and "re_negotiation"."occurred_on" is null and "re_negotiation"."party" is null
        and "re_negotiation"."amount" is null and "re_negotiation"."currency" is null
        and "re_negotiation"."conditions" is null and "re_negotiation"."outcome" is null));
ALTER TABLE "re_theses" ADD CONSTRAINT "re_theses_deal_kind_check" CHECK ("re_theses"."deal_kind" is not null and "re_theses"."deal_kind" in ('livein', 'flip', 'develop', 'expand', 'parking', 'best_use'));
COMMIT;
