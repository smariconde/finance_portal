-- F10-14 (ADR 0090): the stored calendar joins data_versions.
CREATE TRIGGER "calendar_event_revisions_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."calendar_event_revisions" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();
