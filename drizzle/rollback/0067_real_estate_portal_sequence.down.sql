-- Manual rollback of 0067. The portal sequence is re-read from the next card
-- of each listing the sweep sees, so dropping the column loses only the clock
-- of the listings no card shows again.
BEGIN;
ALTER TABLE "re_listings" DROP CONSTRAINT "re_listings_portal_sequence_check";
ALTER TABLE "re_listings" DROP COLUMN "portal_sequence";
COMMIT;
