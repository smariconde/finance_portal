-- Manual rollback of 0092. The terms are what a page said and the next capture
-- says again: dropping them loses nothing a sweep does not bring back.
BEGIN;
ALTER TABLE "re_listings" DROP CONSTRAINT "re_listings_rental_terms_check";
ALTER TABLE "re_listings" DROP COLUMN "rental_terms";
COMMIT;
