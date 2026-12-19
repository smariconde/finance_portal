ALTER TABLE "re_listing_exclusions" DROP CONSTRAINT "re_listing_exclusions_kind_check";--> statement-breakpoint
ALTER TABLE "re_listing_exclusions" ADD CONSTRAINT "re_listing_exclusions_kind_check" CHECK (("re_listing_exclusions"."basis" = 'owner'
        and "re_listing_exclusions"."decision" in ('exclude', 'include')
        and "re_listing_exclusions"."reason" is null and "re_listing_exclusions"."phrase" is null
        and "re_listing_exclusions"."rule_version" is null)
      or ("re_listing_exclusions"."basis" = 'rule' and "re_listing_exclusions"."decision" = 'propose'
        and "re_listing_exclusions"."reason" is not null
        and "re_listing_exclusions"."reason" in ('business_goodwill', 'partial_price', 'rights_transfer', 'bare_ownership', 'fractional_share', 'other_locality')
        and "re_listing_exclusions"."phrase" is not null and "re_listing_exclusions"."rule_version" is not null)
      or ("re_listing_exclusions"."basis" = 'rule' and "re_listing_exclusions"."decision" = 'clear'
        and "re_listing_exclusions"."reason" is null and "re_listing_exclusions"."phrase" is null
        and "re_listing_exclusions"."rule_version" is not null));