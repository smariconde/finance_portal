-- Manual rollback of 0073 (F10-14, ADR 0090): the read cache misses for the
-- calendar until the trigger exists again; no data is lost.
BEGIN;
DROP TRIGGER IF EXISTS "calendar_event_revisions_data_version" ON "public"."calendar_event_revisions";
COMMIT;
