ALTER TABLE "re_deal_settings" ADD COLUMN "author" varchar(9) DEFAULT 'owner' NOT NULL;--> statement-breakpoint
ALTER TABLE "re_deal_settings" ADD COLUMN "reason" varchar(500);--> statement-breakpoint
ALTER TABLE "re_deal_settings" ADD COLUMN "basis" jsonb;--> statement-breakpoint
ALTER TABLE "re_deal_settings" ADD COLUMN "undoes_revision" integer;--> statement-breakpoint
ALTER TABLE "re_theses" ADD COLUMN "author" varchar(9) DEFAULT 'owner' NOT NULL;--> statement-breakpoint
ALTER TABLE "re_theses" ADD COLUMN "reason" varchar(500);--> statement-breakpoint
ALTER TABLE "re_theses" ADD COLUMN "undoes_revision" integer;--> statement-breakpoint
ALTER TABLE "re_deal_settings" ADD CONSTRAINT "re_deal_settings_author_check" CHECK ("re_deal_settings"."author" is not null and "re_deal_settings"."author" in ('owner', 'assistant')
        and ("re_deal_settings"."author" = 'owner'
          or ("re_deal_settings"."reason" is not null and "re_deal_settings"."basis" is not null)));--> statement-breakpoint
ALTER TABLE "re_deal_settings" ADD CONSTRAINT "re_deal_settings_reason_check" CHECK ("re_deal_settings"."reason" is null or length(btrim("re_deal_settings"."reason")) > 0);--> statement-breakpoint
ALTER TABLE "re_deal_settings" ADD CONSTRAINT "re_deal_settings_basis_check" CHECK ("re_deal_settings"."basis" is null
        or (jsonb_typeof("re_deal_settings"."basis") = 'object'
          and "re_deal_settings"."basis" ->> 'kind' is not null
          and "re_deal_settings"."basis" ->> 'kind' in ('quote', 'published_rent', 'closed_sale', 'official_index', 'owner_preference')
          and length(btrim(coalesce("re_deal_settings"."basis" ->> 'detail', ''))) > 0));--> statement-breakpoint
ALTER TABLE "re_deal_settings" ADD CONSTRAINT "re_deal_settings_undoes_check" CHECK ("re_deal_settings"."undoes_revision" is null
        or ("re_deal_settings"."undoes_revision" > 0 and "re_deal_settings"."undoes_revision" < "re_deal_settings"."revision"));--> statement-breakpoint
ALTER TABLE "re_theses" ADD CONSTRAINT "re_theses_author_check" CHECK ("re_theses"."author" is not null and "re_theses"."author" in ('owner', 'assistant')
        and ("re_theses"."author" = 'owner' or "re_theses"."reason" is not null));--> statement-breakpoint
ALTER TABLE "re_theses" ADD CONSTRAINT "re_theses_reason_check" CHECK ("re_theses"."reason" is null or length(btrim("re_theses"."reason")) > 0);--> statement-breakpoint
ALTER TABLE "re_theses" ADD CONSTRAINT "re_theses_undoes_check" CHECK ("re_theses"."undoes_revision" is null
        or ("re_theses"."undoes_revision" > 0 and "re_theses"."undoes_revision" < "re_theses"."revision"));