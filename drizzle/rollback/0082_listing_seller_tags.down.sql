-- Manual rollback of 0082. The seller tags are what a page said and the next
-- capture says again: dropping them loses nothing a sweep does not bring back.
BEGIN;
ALTER TABLE "re_listings" DROP CONSTRAINT "re_listings_seller_tags_check";
ALTER TABLE "re_listings" DROP COLUMN "seller_tags";
COMMIT;
