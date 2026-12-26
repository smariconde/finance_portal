CREATE TABLE "wealth_iol_authorizations" (
	"state_hash" "bytea" PRIMARY KEY NOT NULL,
	"holder_id" uuid NOT NULL,
	"client_id" varchar(128) NOT NULL,
	"verifier_envelope" "bytea" NOT NULL,
	"assistant_allowed" boolean NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "wealth_iol_authorizations_hash_check" CHECK (octet_length("wealth_iol_authorizations"."state_hash") = 32),
	CONSTRAINT "wealth_iol_authorizations_lifetime_check" CHECK ("wealth_iol_authorizations"."expires_at" > "wealth_iol_authorizations"."created_at")
);
--> statement-breakpoint
ALTER TABLE "wealth_holders" DROP CONSTRAINT "wealth_holders_assistant_check";--> statement-breakpoint
ALTER TABLE "wealth_iol_connections" DROP CONSTRAINT "wealth_iol_connections_lifetime_check";--> statement-breakpoint
ALTER TABLE "wealth_iol_connections" DROP CONSTRAINT "wealth_iol_connections_pkey";--> statement-breakpoint
-- Las filas que ya existen son de la API.
ALTER TABLE "wealth_iol_connections" ADD COLUMN "door" varchar(8) DEFAULT 'api' NOT NULL;--> statement-breakpoint
ALTER TABLE "wealth_iol_connections" ALTER COLUMN "door" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "wealth_iol_connections" ALTER COLUMN "refresh_expires_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "wealth_iol_connections" ADD CONSTRAINT "wealth_iol_connections_pk" PRIMARY KEY("holder_id","door");--> statement-breakpoint
ALTER TABLE "wealth_holders" ADD COLUMN "client_key" "bytea";--> statement-breakpoint
ALTER TABLE "wealth_iol_connections" ADD COLUMN "client_id" varchar(128);--> statement-breakpoint
ALTER TABLE "wealth_iol_authorizations" ADD CONSTRAINT "wealth_iol_authorizations_holder_id_wealth_holders_holder_id_fk" FOREIGN KEY ("holder_id") REFERENCES "public"."wealth_holders"("holder_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "wealth_holders_client_uidx" ON "wealth_holders" USING btree ("client_key");--> statement-breakpoint
ALTER TABLE "wealth_holders" ADD CONSTRAINT "wealth_holders_client_check" CHECK ("wealth_holders"."client_key" is null or octet_length("wealth_holders"."client_key") = 32);--> statement-breakpoint
ALTER TABLE "wealth_holders" ADD CONSTRAINT "wealth_holders_assistant_check" CHECK (not "wealth_holders"."assistant_allowed" or "wealth_holders"."account_key" is not null or "wealth_holders"."client_key" is not null);--> statement-breakpoint
ALTER TABLE "wealth_iol_connections" ADD CONSTRAINT "wealth_iol_connections_door_check" CHECK (("wealth_iol_connections"."door" = 'mcp' and "wealth_iol_connections"."client_id" is not null and "wealth_iol_connections"."refresh_expires_at" is null) or ("wealth_iol_connections"."door" = 'api' and "wealth_iol_connections"."client_id" is null and "wealth_iol_connections"."refresh_expires_at" is not null));--> statement-breakpoint
ALTER TABLE "wealth_iol_connections" ADD CONSTRAINT "wealth_iol_connections_lifetime_check" CHECK ("wealth_iol_connections"."refresh_expires_at" is null or "wealth_iol_connections"."refresh_expires_at" > "wealth_iol_connections"."authorized_at");