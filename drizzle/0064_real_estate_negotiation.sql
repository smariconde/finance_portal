CREATE TABLE "re_negotiation" (
	"listing_id" uuid NOT NULL,
	"sequence" integer NOT NULL,
	"kind" varchar(8) NOT NULL,
	"occurred_on" date,
	"party" varchar(8),
	"amount" numeric(14, 2),
	"currency" char(3),
	"conditions" varchar(280),
	"outcome" varchar(16),
	"deal_case" varchar(8),
	"case_version" varchar(32),
	"case_input_hash" char(64),
	"case_max_purchase_usd" integer,
	"case_asking_usd" integer,
	"recorded_at" timestamp with time zone NOT NULL,
	CONSTRAINT "re_negotiation_listing_id_sequence_pk" PRIMARY KEY("listing_id","sequence"),
	CONSTRAINT "re_negotiation_sequence_check" CHECK ("re_negotiation"."sequence" > 0),
	CONSTRAINT "re_negotiation_kind_check" CHECK (("re_negotiation"."kind" = 'offer'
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
        and "re_negotiation"."deal_case" in ('livein', 'flip', 'develop')
        and "re_negotiation"."case_version" is not null
        and "re_negotiation"."case_input_hash" is not null
        and "re_negotiation"."case_input_hash" ~ '^[0-9a-f]{64}$'
        and "re_negotiation"."case_max_purchase_usd" is not null
        and "re_negotiation"."case_asking_usd" is not null and "re_negotiation"."case_asking_usd" > 0
        and "re_negotiation"."occurred_on" is null and "re_negotiation"."party" is null
        and "re_negotiation"."amount" is null and "re_negotiation"."currency" is null
        and "re_negotiation"."conditions" is null and "re_negotiation"."outcome" is null))
);
--> statement-breakpoint
ALTER TABLE "re_negotiation" ADD CONSTRAINT "re_negotiation_listing_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."re_listings"("listing_id") ON DELETE no action ON UPDATE no action;