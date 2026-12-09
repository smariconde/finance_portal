-- Manual rollback of 0079. A removal the owner declared or the portal answered
-- has no place in the previous check: refuse while any exists.
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "re_listing_revisions" WHERE "removal_evidence" IN ('portal_not_found', 'owner_declared')) THEN
    RAISE EXCEPTION 'listing removals exist; export them deliberately before rolling back 0079';
  END IF;
END
$$;
ALTER TABLE "re_listing_revisions" DROP CONSTRAINT "re_listing_revisions_status_check";
ALTER TABLE "re_listing_revisions" ADD CONSTRAINT "re_listing_revisions_status_check" CHECK (("re_listing_revisions"."status" = 'active' and "re_listing_revisions"."removal_evidence" is null) or ("re_listing_revisions"."status" = 'removed' and "re_listing_revisions"."removal_evidence" is not null and "re_listing_revisions"."removal_evidence" in ('portal_finished', 'http_404')));
COMMIT;
