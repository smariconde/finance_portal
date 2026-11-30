CREATE TABLE "re_listing_match_decisions" (
	"listing_a" uuid NOT NULL,
	"listing_b" uuid NOT NULL,
	"revision" integer NOT NULL,
	"decision" varchar(16) NOT NULL,
	"decided_at" timestamp with time zone NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	CONSTRAINT "re_listing_match_decisions_listing_a_listing_b_revision_pk" PRIMARY KEY("listing_a","listing_b","revision"),
	CONSTRAINT "re_listing_match_decisions_order_check" CHECK ("re_listing_match_decisions"."listing_a" < "re_listing_match_decisions"."listing_b"),
	CONSTRAINT "re_listing_match_decisions_revision_check" CHECK ("re_listing_match_decisions"."revision" > 0),
	CONSTRAINT "re_listing_match_decisions_decision_check" CHECK ("re_listing_match_decisions"."decision" in ('confirmed', 'dismissed'))
);
--> statement-breakpoint
CREATE TABLE "re_listing_photo_fingerprints" (
	"listing_id" uuid NOT NULL,
	"revision" integer NOT NULL,
	"dhash_version" varchar(32) NOT NULL,
	"photo_dhashes" char(16)[] NOT NULL,
	"observed_at" timestamp with time zone NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	CONSTRAINT "re_listing_photo_fingerprints_listing_id_revision_pk" PRIMARY KEY("listing_id","revision"),
	CONSTRAINT "re_listing_photo_fingerprints_revision_check" CHECK ("re_listing_photo_fingerprints"."revision" > 0),
	CONSTRAINT "re_listing_photo_fingerprints_hashes_check" CHECK (cardinality("re_listing_photo_fingerprints"."photo_dhashes") between 1 and 5 and array_to_string("re_listing_photo_fingerprints"."photo_dhashes", '') ~ '^[0-9a-f]+$')
);
--> statement-breakpoint
ALTER TABLE "re_listing_match_decisions" ADD CONSTRAINT "re_listing_match_decisions_a_fk" FOREIGN KEY ("listing_a") REFERENCES "public"."re_listings"("listing_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "re_listing_match_decisions" ADD CONSTRAINT "re_listing_match_decisions_b_fk" FOREIGN KEY ("listing_b") REFERENCES "public"."re_listings"("listing_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "re_listing_photo_fingerprints" ADD CONSTRAINT "re_listing_photo_fingerprints_listing_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."re_listings"("listing_id") ON DELETE no action ON UPDATE no action;