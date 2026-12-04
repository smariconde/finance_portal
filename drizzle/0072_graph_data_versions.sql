-- F10-13 (ADR 0090): the identity graph and classifications join data_versions.
CREATE TRIGGER "legal_entity_versions_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."legal_entity_versions" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "security_versions_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."security_versions" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "listing_versions_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."listing_versions" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "listing_symbols_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."listing_symbols" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "identifier_assignments_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."identifier_assignments" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "index_memberships_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."index_memberships" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "depositary_program_versions_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."depositary_program_versions" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "depositary_ratios_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."depositary_ratios" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "classification_assignments_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "public"."classification_assignments" FOR EACH STATEMENT EXECUTE FUNCTION "public"."bump_data_version"();
