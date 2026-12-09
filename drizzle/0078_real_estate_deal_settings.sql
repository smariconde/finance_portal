CREATE TABLE "re_deal_settings" (
	"revision" integer PRIMARY KEY NOT NULL,
	"rule_version" varchar(32) NOT NULL,
	"settings" jsonb NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	CONSTRAINT "re_deal_settings_revision_check" CHECK ("re_deal_settings"."revision" > 0),
	CONSTRAINT "re_deal_settings_settings_check" CHECK ("re_deal_settings"."settings" is not null and jsonb_typeof("re_deal_settings"."settings") = 'object')
);
