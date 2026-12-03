CREATE TABLE "re_listing_exclusions" (
	"listing_id" uuid NOT NULL,
	"revision" integer NOT NULL,
	"basis" varchar(8) NOT NULL,
	"decision" varchar(8) NOT NULL,
	"reason" varchar(24),
	"phrase" varchar(32),
	"rule_version" varchar(32),
	"decided_at" timestamp with time zone NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	CONSTRAINT "re_listing_exclusions_listing_id_revision_pk" PRIMARY KEY("listing_id","revision"),
	CONSTRAINT "re_listing_exclusions_revision_check" CHECK ("re_listing_exclusions"."revision" > 0),
	CONSTRAINT "re_listing_exclusions_kind_check" CHECK (("re_listing_exclusions"."basis" = 'owner' and "re_listing_exclusions"."decision" = 'exclude'
        and "re_listing_exclusions"."reason" is not null
        and "re_listing_exclusions"."reason" in ('business_goodwill', 'partial_price', 'rights_transfer', 'bare_ownership', 'fractional_share', 'other')
        and "re_listing_exclusions"."phrase" is null and "re_listing_exclusions"."rule_version" is null)
      or ("re_listing_exclusions"."basis" = 'owner' and "re_listing_exclusions"."decision" = 'include'
        and "re_listing_exclusions"."reason" is null and "re_listing_exclusions"."phrase" is null
        and "re_listing_exclusions"."rule_version" is null)
      or ("re_listing_exclusions"."basis" = 'rule' and "re_listing_exclusions"."decision" = 'propose'
        and "re_listing_exclusions"."reason" is not null
        and "re_listing_exclusions"."reason" in ('business_goodwill', 'partial_price', 'rights_transfer', 'bare_ownership', 'fractional_share')
        and "re_listing_exclusions"."phrase" is not null and "re_listing_exclusions"."rule_version" is not null)
      or ("re_listing_exclusions"."basis" = 'rule' and "re_listing_exclusions"."decision" = 'clear'
        and "re_listing_exclusions"."reason" is null and "re_listing_exclusions"."phrase" is null
        and "re_listing_exclusions"."rule_version" is not null))
);
--> statement-breakpoint
ALTER TABLE "re_listing_exclusions" ADD CONSTRAINT "re_listing_exclusions_listing_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."re_listings"("listing_id") ON DELETE no action ON UPDATE no action;