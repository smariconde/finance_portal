-- Manual rollback of 0077. The photo URL is re-read from the next page of each
-- listing the sweep sees, so dropping the column loses no owner data.
BEGIN;
ALTER TABLE "re_listings" DROP CONSTRAINT "re_listings_cover_photo_check";
ALTER TABLE "re_listings" DROP COLUMN "cover_photo_url";
COMMIT;
