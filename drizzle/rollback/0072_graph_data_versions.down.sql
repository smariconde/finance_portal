-- Manual rollback of 0072 (F10-13, ADR 0090): the read cache misses for the
-- identity graph until the triggers exist again; no data is lost.
BEGIN;
DROP TRIGGER IF EXISTS "legal_entity_versions_data_version" ON "public"."legal_entity_versions";
DROP TRIGGER IF EXISTS "security_versions_data_version" ON "public"."security_versions";
DROP TRIGGER IF EXISTS "listing_versions_data_version" ON "public"."listing_versions";
DROP TRIGGER IF EXISTS "listing_symbols_data_version" ON "public"."listing_symbols";
DROP TRIGGER IF EXISTS "identifier_assignments_data_version" ON "public"."identifier_assignments";
DROP TRIGGER IF EXISTS "index_memberships_data_version" ON "public"."index_memberships";
DROP TRIGGER IF EXISTS "depositary_program_versions_data_version" ON "public"."depositary_program_versions";
DROP TRIGGER IF EXISTS "depositary_ratios_data_version" ON "public"."depositary_ratios";
DROP TRIGGER IF EXISTS "classification_assignments_data_version" ON "public"."classification_assignments";
COMMIT;
